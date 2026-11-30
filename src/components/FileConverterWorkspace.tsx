import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileUp,
  PanelLeft,
  Trash2,
} from 'lucide-react';
import type {
  ConvertibleKind,
  ConvertibleQueueItem,
  LibraryDocument,
  MarginPreset,
  PageOrientation,
  PageSizeKey,
  PdfFontStyle,
} from '../types/pdf';
import {
  convertFileBytesToPdf,
  createPdfFromImages,
  getPdfPageCount,
  mergePdfDocuments,
} from '../utils/pdfEngine';
import { detectFileKind, formatBytes, sanitizePdfFilename } from '../utils/pdfTextLayout';

interface FileConverterWorkspaceProps {
  queuedItems: ConvertibleQueueItem[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveItem: (id: string) => void;
  onMoveItem: (id: string, direction: -1 | 1) => void;
  onClearQueue: () => void;
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument) => Promise<void>;
}

const KIND_LABELS: Record<ConvertibleKind, string> = {
  image: 'Slika',
  docx: 'Word (.docx)',
  markdown: 'Markdown',
  text: 'Tekst',
  csv: 'Tablica (CSV)',
  json: 'JSON',
  html: 'HTML',
};

function KindIcon({ kind }: { kind: ConvertibleKind }) {
  if (kind === 'image') return <FileImage className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  if (kind === 'csv') return <FileSpreadsheet className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  if (kind === 'json' || kind === 'html')
    return <FileCode2 className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  return <FileText className="w-4 h-4 text-slate-500" aria-hidden="true" />;
}

export function FileConverterWorkspace({
  queuedItems,
  onAddFiles,
  onRemoveItem,
  onMoveItem,
  onClearQueue,
  onOpenMobileSidebar,
  onPdfCreated,
}: FileConverterWorkspaceProps) {
  const [combineIntoOne, setCombineIntoOne] = useState(true);
  const [outputName, setOutputName] = useState('Pretvoreni_dokument');
  const [pageSize, setPageSize] = useState<PageSizeKey | 'fit'>('A4');
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [marginPreset, setMarginPreset] = useState<MarginPreset>('standard');
  const [fontStyle, setFontStyle] = useState<PdfFontStyle>('sans');
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [includeHeaderDate, setIncludeHeaderDate] = useState(false);

  const [isConverting, setIsConverting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allAreImages = queuedItems.length > 0 && queuedItems.every((item) => item.kind === 'image');

  const handleFileSelection = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    const rejected: string[] = [];
    const accepted: File[] = [];

    Array.from(files).forEach((file) => {
      const kind = detectFileKind(file.name, file.type);
      if (kind === 'unsupported' || kind === 'pdf') {
        rejected.push(file.name);
      } else {
        accepted.push(file);
      }
    });

    if (accepted.length > 0) {
      onAddFiles(accepted);
      if (queuedItems.length === 0 && accepted.length === 1) {
        setOutputName(accepted[0].name.replace(/\.[^.]+$/, ''));
      }
    }

    if (rejected.length > 0) {
      setErrorMsg(
        `Sljedeće datoteke nisu podržane za pretvaranje u Pretvaraču (ili su već PDF): ${rejected.join(', ')}`
      );
    }
  };

  const handleConvert = async () => {
    if (queuedItems.length === 0) {
      setErrorMsg('Najprije dodajte barem jednu datoteku za pretvaranje.');
      return;
    }

    setErrorMsg(null);
    setIsConverting(true);

    try {
      const effectivePageSize: PageSizeKey = pageSize === 'fit' ? 'A4' : pageSize;

      if (combineIntoOne) {
        let finalBytes: Uint8Array;

        if (allAreImages) {
          const imageInputs = await Promise.all(
            queuedItems.map(async (item) => ({
              bytes: new Uint8Array(await item.file.arrayBuffer()),
              mimeType: item.file.type,
              name: item.name,
            }))
          );
          finalBytes = await createPdfFromImages(imageInputs, {
            pageSize,
            orientation,
            marginPreset,
            includePageNumbers,
          });
        } else {
          const pdfParts: Array<{ bytes: Uint8Array }> = [];
          for (const item of queuedItems) {
            const rawBytes = new Uint8Array(await item.file.arrayBuffer());
            const partBytes = await convertFileBytesToPdf(
              {
                name: item.name,
                bytes: rawBytes,
                mimeType: item.file.type,
                kind: item.kind,
              },
              {
                title: item.name.replace(/\.[^.]+$/, ''),
                pageSize: effectivePageSize,
                orientation,
                marginPreset,
                fontStyle,
                fontSize: 11,
                includePageNumbers: queuedItems.length === 1 ? includePageNumbers : false,
                includeHeaderDate,
              }
            );
            pdfParts.push({ bytes: partBytes });
          }

          if (pdfParts.length === 1) {
            finalBytes = pdfParts[0].bytes;
          } else {
            const merged = await mergePdfDocuments(pdfParts);
            finalBytes = merged.bytes;
          }
        }

        const pageCount = await getPdfPageCount(finalBytes);
        const now = Date.now();
        const fallbackTitle =
          queuedItems.length === 1
            ? queuedItems[0].name
            : outputName.trim() || 'Pretvoreni_dokument';
        const finalName = sanitizePdfFilename(outputName.trim() || fallbackTitle);

        await onPdfCreated({
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          name: finalName,
          bytes: finalBytes,
          pageCount,
          sizeBytes: finalBytes.byteLength,
          createdAt: now,
          updatedAt: now,
          favorite: false,
          sourceType: 'converted',
        });
      } else {
        let lastCreated: LibraryDocument | null = null;
        for (const item of queuedItems) {
          const rawBytes = new Uint8Array(await item.file.arrayBuffer());
          const pdfBytes = await convertFileBytesToPdf(
            {
              name: item.name,
              bytes: rawBytes,
              mimeType: item.file.type,
              kind: item.kind,
            },
            {
              title: item.name.replace(/\.[^.]+$/, ''),
              pageSize: effectivePageSize,
              orientation,
              marginPreset,
              fontStyle,
              fontSize: 11,
              includePageNumbers,
              includeHeaderDate,
            }
          );
          const pageCount = await getPdfPageCount(pdfBytes);
          const now = Date.now();
          const created: LibraryDocument = {
            id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
            name: sanitizePdfFilename(item.name),
            bytes: pdfBytes,
            pageCount,
            sizeBytes: pdfBytes.byteLength,
            createdAt: now,
            updatedAt: now,
            favorite: false,
            sourceType: 'converted',
          };
          lastCreated = created;
          await onPdfCreated(created);
        }
        void lastCreated;
      }

      onClearQueue();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Došlo je do pogreške pri pretvaranju datoteke.'
      );
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              aria-label="Otvori biblioteku dokumenata"
              className="lg:hidden mt-0.5 p-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <PanelLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Pretvarač datoteka u PDF
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Pretvorite slike (PNG, JPG, WebP), Word (.docx), Markdown (.md), tekst (.txt), CSV
                tablice, JSON ili HTML u čisti PDF — potpuno lokalno.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Dropzone & Queue */}
          <div className="lg:col-span-7 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                handleFileSelection(e.dataTransfer.files);
              }}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors bg-white dark:bg-slate-900 ${
                isDragOver
                  ? 'border-red-600 bg-red-50/40 dark:bg-red-950/20'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.docx,.md,.markdown,.txt,.log,.csv,.json,.html,.htm"
                onChange={(e) => {
                  handleFileSelection(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
                aria-label="Odaberi datoteke za pretvaranje u PDF"
              />
              <FileUp className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Povucite datoteke ovdje ili ih odaberite s računala
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Podržano: PNG · JPG · WebP · DOCX · MD · TXT · CSV · JSON · HTML
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-lg transition-colors"
              >
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dodaj datoteke</span>
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-800 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}

            {/* File Queue */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Redoslijed datoteka ({queuedItems.length})
                </h2>
                {queuedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearQueue}
                    className="text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400"
                  >
                    Očisti popis
                  </button>
                )}
              </div>

              {queuedItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Još nema dodanih datoteka. Dodajte slike ili dokumente iznad.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {queuedItems.map((item, idx) => (
                    <li key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.name}
                            className="w-9 h-9 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            <KindIcon kind={item.kind} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {KIND_LABELS[item.kind]} · {formatBytes(item.sizeBytes)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveItem(item.id, -1)}
                          disabled={idx === 0}
                          aria-label={`Pomakni gore "${item.name}"`}
                          className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveItem(item.id, 1)}
                          disabled={idx === queuedItems.length - 1}
                          aria-label={`Pomakni dolje "${item.name}"`}
                          className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Ukloni "${item.name}"`}
                          className="p-1.5 rounded text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right: Conversion Settings */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Postavke PDF izlaza
            </h2>

            {queuedItems.length > 1 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Način izlaza
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCombineIntoOne(true)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      combineIntoOne
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Jedan PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setCombineIntoOne(false)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      !combineIntoOne
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Zasebni PDF-ovi
                  </button>
                </div>
              </div>
            )}

            {combineIntoOne && (
              <div>
                <label
                  htmlFor="converter-output-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Naziv PDF datoteke
                </label>
                <input
                  id="converter-output-name"
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  placeholder="npr. Moj_dokument"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="converter-page-size"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Format papira
                </label>
                <select
                  id="converter-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as PageSizeKey | 'fit')}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="A4">A4 (standard)</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                  {allAreImages && <option value="fit">Prilagodi veličini slike</option>}
                </select>
              </div>

              <div>
                <label
                  htmlFor="converter-orientation"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Orijentacija
                </label>
                <select
                  id="converter-orientation"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                  disabled={pageSize === 'fit'}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-50"
                >
                  <option value="portrait">Okomito</option>
                  <option value="landscape">Vodoravno</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="converter-margins"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Margine
                </label>
                <select
                  id="converter-margins"
                  value={marginPreset}
                  onChange={(e) => setMarginPreset(e.target.value as MarginPreset)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="narrow">Uske</option>
                  <option value="standard">Standardne</option>
                  <option value="wide">Široke</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="converter-font"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Pismo (tekst)
                </label>
                <select
                  id="converter-font"
                  value={fontStyle}
                  onChange={(e) => setFontStyle(e.target.value as PdfFontStyle)}
                  disabled={allAreImages}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-50"
                >
                  <option value="sans">Sans (Čisto)</option>
                  <option value="serif">Serif (Knjižno)</option>
                  <option value="mono">Monospace</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePageNumbers}
                  onChange={(e) => setIncludePageNumbers(e.target.checked)}
                  className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                />
                <span>Dodaj brojeve stranica u podnožje</span>
              </label>

              {!allAreImages && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeHeaderDate}
                    onChange={(e) => setIncludeHeaderDate(e.target.checked)}
                    className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                  />
                  <span>Dodaj današnji datum u zaglavlje</span>
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={handleConvert}
              disabled={isConverting || queuedItems.length === 0}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              {isConverting ? 'Pretvaram u PDF...' : 'Pretvori u PDF i otvori'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
