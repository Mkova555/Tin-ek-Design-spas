import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FilePlus, Layers, PanelLeft, Plus, Trash2 } from 'lucide-react';
import type { LibraryDocument } from '../types/pdf';
import { getPdfPageCount, mergePdfDocuments } from '../utils/pdfEngine';
import { formatBytes, parsePageRange, sanitizePdfFilename } from '../utils/pdfTextLayout';

interface MergeQueueItem {
  uid: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  sizeBytes: number;
  pageRangeInput: string;
}

interface PdfMergeWorkspaceProps {
  libraryDocuments: LibraryDocument[];
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument) => Promise<void>;
}

export function PdfMergeWorkspace({
  libraryDocuments,
  onOpenMobileSidebar,
  onPdfCreated,
}: PdfMergeWorkspaceProps) {
  const [queue, setQueue] = useState<MergeQueueItem[]>([]);
  const [outputName, setOutputName] = useState('Spojeni_dokument');
  const [isMerging, setIsMerging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addFromLibrary = (doc: LibraryDocument) => {
    setErrorMsg(null);
    setQueue((prev) => [
      ...prev,
      {
        uid: `${doc.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: doc.name,
        bytes: doc.bytes,
        pageCount: doc.pageCount,
        sizeBytes: doc.sizeBytes,
        pageRangeInput: '',
      },
    ]);
  };

  const handleUploadPdfs = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);

    const added: MergeQueueItem[] = [];
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        setErrorMsg(`Datoteka "${file.name}" nije PDF. Za druge formate koristite Pretvarač.`);
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pageCount = await getPdfPageCount(bytes);
        added.push({
          uid: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          bytes,
          pageCount,
          sizeBytes: bytes.byteLength,
          pageRangeInput: '',
        });
      } catch {
        setErrorMsg(`Nije moguće učitati PDF "${file.name}".`);
      }
    }

    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added]);
    }
  };

  const moveItem = (uid: string, direction: -1 | 1) => {
    setQueue((prev) => {
      const idx = prev.findIndex((item) => item.uid === uid);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const updateRange = (uid: string, value: string) => {
    setQueue((prev) =>
      prev.map((item) => (item.uid === uid ? { ...item, pageRangeInput: value } : item))
    );
  };

  const removeItem = (uid: string) => {
    setQueue((prev) => prev.filter((item) => item.uid !== uid));
  };

  const handleMerge = async () => {
    if (queue.length === 0) {
      setErrorMsg('Dodajte barem jedan PDF dokument za spajanje ili izdvajanje stranica.');
      return;
    }

    setErrorMsg(null);
    const prepared: Array<{ bytes: Uint8Array; pageIndices: number[] }> = [];

    for (const item of queue) {
      const parsed = parsePageRange(item.pageRangeInput, item.pageCount);
      if (parsed.error) {
        setErrorMsg(`${item.name}: ${parsed.error}`);
        return;
      }
      prepared.push({ bytes: item.bytes, pageIndices: parsed.pages });
    }

    setIsMerging(true);
    try {
      const { bytes, pageCount } = await mergePdfDocuments(prepared);
      const now = Date.now();
      const finalName = sanitizePdfFilename(outputName.trim() || 'Spojeni_dokument');

      await onPdfCreated({
        id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: finalName,
        bytes,
        pageCount,
        sizeBytes: bytes.byteLength,
        createdAt: now,
        updatedAt: now,
        favorite: false,
        sourceType: 'merged',
      });
      setQueue([]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Došlo je do pogreške pri spajanju PDF dokumenata.'
      );
    } finally {
      setIsMerging(false);
    }
  };

  const totalSelectedPages = queue.reduce((sum, item) => {
    const parsed = parsePageRange(item.pageRangeInput, item.pageCount);
    return sum + (parsed.error ? 0 : parsed.pages.length);
  }, 0);

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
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
              Spajanje i izdvajanje stranica
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Kombinirajte više PDF dokumenata u jedan ili izdvojite samo određene stranice (npr.
              1-3, 5).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Source Picker from Library + Disk */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                Dodaj iz moje biblioteke
              </h2>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  handleUploadPdfs(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
                aria-label="Dodaj PDF datoteke s računala"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
              >
                <FilePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>S računala</span>
              </button>
            </div>

            {libraryDocuments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                U biblioteci nema PDF dokumenata. Dodajte PDF s računala.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[380px] overflow-y-auto">
                {libraryDocuments.map((doc) => (
                  <li key={doc.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {doc.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {doc.pageCount} str. · {formatBytes(doc.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addFromLibrary(doc)}
                      aria-label={`Dodaj "${doc.name}" u redoslijed spajanja`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 rounded-md transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Dodaj</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Right: Merge Queue & Action */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Redoslijed za novi PDF ({queue.length})
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  Ukupno {totalSelectedPages} str.
                </span>
              </div>

              {queue.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Odaberite dokumente iz biblioteke s lijeve strane ili učitajte PDF s računala.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {queue.map((item, idx) => {
                    const rangeStatus = parsePageRange(item.pageRangeInput, item.pageCount);
                    return (
                      <li key={item.uid} className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {idx + 1}. {item.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {item.pageCount} str. · {formatBytes(item.sizeBytes)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveItem(item.uid, -1)}
                              disabled={idx === 0}
                              aria-label={`Pomakni gore "${item.name}"`}
                              className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(item.uid, 1)}
                              disabled={idx === queue.length - 1}
                              aria-label={`Pomakni dolje "${item.name}"`}
                              className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.uid)}
                              aria-label={`Ukloni "${item.name}" iz spajanja`}
                              className="p-1.5 rounded text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor={`range-${item.uid}`}
                            className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                          >
                            Raspon stranica (prazno = sve):
                          </label>
                          <input
                            id={`range-${item.uid}`}
                            type="text"
                            value={item.pageRangeInput}
                            onChange={(e) => updateRange(item.uid, e.target.value)}
                            placeholder={`1-${item.pageCount}`}
                            className="w-36 px-2.5 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                          />
                          {rangeStatus.error && (
                            <span className="text-[11px] text-red-700 dark:text-red-400">
                              {rangeStatus.error}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-800 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label
                  htmlFor="merge-output-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Naziv novog PDF-a
                </label>
                <input
                  id="merge-output-name"
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  placeholder="Spojeni_dokument"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                />
              </div>

              <button
                type="button"
                onClick={handleMerge}
                disabled={isMerging || queue.length === 0}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>{isMerging ? 'Spajam...' : 'Spoji u novi PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
