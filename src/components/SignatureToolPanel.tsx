import { useEffect, useRef, useState } from 'react';
import { Eraser, ImageUp, PenTool, X } from 'lucide-react';
import type { SignatureDraft } from '../types/pdf';

interface SignatureToolPanelProps {
  numPages: number;
  targetPage: number;
  normWidth: number;
  signature: SignatureDraft | null;
  saveAsCopy: boolean;
  isApplying: boolean;
  error: string | null;
  onSelectTargetPage: (page: number) => void;
  onChangeNormWidth: (normWidth: number) => void;
  onQuickPosition: (preset: 'bottom-left' | 'center' | 'bottom-right') => void;
  onSignatureChange: (draft: SignatureDraft | null) => void;
  onChangeSaveAsCopy: (val: boolean) => void;
  onApplySignature: () => void;
  onClose: () => void;
}

type InkColor = '#0f172a' | '#1d4ed8' | '#b91c1c';

async function canvasToTrimmedSignatureDraft(
  canvas: HTMLCanvasElement,
  name: string
): Promise<SignatureDraft | null> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 10) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const pad = 10;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(24, sw);
  out.height = Math.max(16, sh);
  const outCtx = out.getContext('2d');
  if (!outCtx) return null;
  outCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);

  const dataUrl = out.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());

  return {
    dataUrl,
    bytes,
    mimeType: 'image/png',
    name,
    aspectRatio: out.width / out.height,
  };
}

async function processUploadedSignatureFile(
  file: File,
  removeWhiteBg: boolean
): Promise<SignatureDraft> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Nije moguće učitati odabranu sliku potpisa.'));
      el.src = url;
    });

    const w = img.naturalWidth || img.width;
    const h = img.height ? img.naturalHeight || img.height : 120;
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas kontekst nije dostupan.');
    ctx.drawImage(img, 0, 0, cw, ch);

    if (removeWhiteBg) {
      const imgData = ctx.getImageData(0, 0, cw, ch);
      const px = imgData.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        if (r > 228 && g > 228 && b > 228) {
          px[i + 3] = 0;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const trimmed = await canvasToTrimmedSignatureDraft(canvas, file.name);
    if (trimmed) return trimmed;

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Obrada slike potpisa nije uspjela.');
    return {
      dataUrl: canvas.toDataURL('image/png'),
      bytes: new Uint8Array(await blob.arrayBuffer()),
      mimeType: 'image/png',
      name: file.name,
      aspectRatio: cw / ch,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function SignatureToolPanel({
  numPages,
  targetPage,
  normWidth,
  signature,
  saveAsCopy,
  isApplying,
  error,
  onSelectTargetPage,
  onChangeNormWidth,
  onQuickPosition,
  onSignatureChange,
  onChangeSaveAsCopy,
  onApplySignature,
  onClose,
}: SignatureToolPanelProps) {
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const [inkColor, setInkColor] = useState<InkColor>('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [hasCanvasInk, setHasCanvasInk] = useState(false);

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.width = 680;
    canvas.height = 200;
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = strokeWidth * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, strokeWidth, 0, Math.PI * 2);
    ctx.fill();
    setHasCanvasInk(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;

    const pt = getCanvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const finishStroke = async () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    if (drawCanvasRef.current) {
      const draft = await canvasToTrimmedSignatureDraft(drawCanvasRef.current, 'potpis.png');
      onSignatureChange(draft);
    }
  };

  const handleClearPad = () => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasCanvasInk(false);
    onSignatureChange(null);
  };

  const handleUploadFile = async (file: File, stripWhite: boolean) => {
    setUploadError(null);
    try {
      const draft = await processUploadedSignatureFile(file, stripWhite);
      setUploadedFile(file);
      onSignatureChange(draft);
    } catch (err) {
      setUploadedFile(null);
      setUploadError(
        err instanceof Error ? err.message : 'Neuspješno učitavanje slike potpisa.'
      );
    }
  };

  const widthPct = Math.round(normWidth * 100);

  return (
    <section
      aria-label="Alat za potpisivanje PDF dokumenta"
      className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PenTool className="w-4 h-4 text-red-700 dark:text-red-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Potpisivanje PDF dokumenta
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setMode('draw')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                mode === 'draw'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Nacrtaj potpis
            </button>
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                mode === 'upload'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Učitaj sliku
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori alat za potpisivanje"
            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {(error || uploadError) && (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {error || uploadError}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Draw Pad or Image Upload */}
        <div className="lg:col-span-6 space-y-2">
          {mode === 'draw' ? (
            <>
              <div className="relative rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-white overflow-hidden">
                <canvas
                  ref={drawCanvasRef}
                  data-testid="signature-draw-canvas"
                  aria-label="Ploča za crtanje potpisa"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishStroke}
                  onPointerCancel={finishStroke}
                  className="w-full h-28 block touch-none cursor-crosshair"
                />
                {!hasCanvasInk && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                    Potpišite se ovdje mišem ili prstom...
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Boja:</span>
                  {(
                    [
                      { color: '#0f172a', label: 'Crna tinta', dot: 'bg-slate-900' },
                      { color: '#1d4ed8', label: 'Plava tinta', dot: 'bg-blue-700' },
                      { color: '#b91c1c', label: 'Crvena tinta', dot: 'bg-red-700' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.color}
                      type="button"
                      onClick={() => setInkColor(item.color)}
                      aria-label={item.label}
                      aria-pressed={inkColor === item.color}
                      className={`w-5 h-5 rounded-full ${item.dot} border-2 ${
                        inkColor === item.color
                          ? 'border-red-500 ring-2 ring-red-200 dark:ring-red-900'
                          : 'border-white dark:border-slate-800'
                      }`}
                    />
                  ))}

                  <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

                  <select
                    aria-label="Debljina linije potpisa"
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
                  >
                    <option value={2}>Tanko</option>
                    <option value={3}>Srednje</option>
                    <option value={5}>Debelo</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleClearPad}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Očisti ploču</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Odaberite sliku potpisa"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleUploadFile(file, removeWhiteBg);
                  }
                  e.target.value = '';
                }}
                className="sr-only"
              />

              <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors"
                >
                  <ImageUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Odaberi sliku potpisa</span>
                </button>

                {signature && uploadedFile ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={signature.dataUrl}
                      alt="Pregled učitanog potpisa"
                      className="h-9 max-w-[120px] object-contain bg-white border border-slate-200 rounded px-1.5 py-0.5"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-[160px]">
                      {uploadedFile.name}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Podržani formati: PNG, JPG, WebP
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeWhiteBg}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRemoveWhiteBg(checked);
                    if (uploadedFile) {
                      void handleUploadFile(uploadedFile, checked);
                    }
                  }}
                  className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                />
                <span>Ukloni bijelu pozadinu slike</span>
              </label>
            </div>
          )}
        </div>

        {/* Right: Target Page, Size, Quick Positions & Apply */}
        <div className="lg:col-span-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="signature-page-select"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Stranica za potpis
              </label>
              <select
                id="signature-page-select"
                value={targetPage}
                onChange={(e) => onSelectTargetPage(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                {Array.from({ length: numPages }, (_, idx) => idx + 1).map((p) => (
                  <option key={p} value={p}>
                    Stranica {p} od {numPages}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                <label htmlFor="signature-width-range">Veličina potpisa</label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {widthPct}%
                </span>
              </div>
              <input
                id="signature-width-range"
                type="range"
                min={12}
                max={55}
                step={2}
                value={widthPct}
                onChange={(e) => onChangeNormWidth(Number(e.target.value) / 100)}
                className="w-full accent-red-700 dark:accent-red-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
              Brzi položaj:
            </span>
            <button
              type="button"
              onClick={() => onQuickPosition('bottom-left')}
              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Dolje lijevo
            </button>
            <button
              type="button"
              onClick={() => onQuickPosition('center')}
              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Sredina
            </button>
            <button
              type="button"
              onClick={() => onQuickPosition('bottom-right')}
              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Dolje desno
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {signature
              ? 'Kliknite ili povucite okvir potpisa izravno na PDF stranici za precizno postavljanje.'
              : 'Nacrtajte potpis ili učitajte sliku da biste ga postavili na stranicu.'}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsCopy}
                onChange={(e) => onChangeSaveAsCopy(e.target.checked)}
                className="rounded border-slate-300 text-red-700 focus:ring-red-600"
              />
              <span>Spremi kao novu kopiju</span>
            </label>

            <button
              type="button"
              onClick={onApplySignature}
              disabled={!signature || isApplying}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-red-700 hover:bg-red-800 text-white transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isApplying ? 'Ugrađujem...' : 'Ugradi potpis u PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
