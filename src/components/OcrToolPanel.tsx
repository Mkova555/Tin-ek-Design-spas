import { Copy, FileCheck2, ScanText, Square, X } from 'lucide-react';
import type { OcrLanguage } from '../types/pdf';

interface OcrToolPanelProps {
  numPages: number;
  currentPage: number;
  language: OcrLanguage;
  scope: 'current' | 'all';
  isRunning: boolean;
  progressPercent: number;
  statusLabel: string;
  ocrTexts: Record<number, string>;
  ocrConfidence: Record<number, number>;
  isSavingSearchablePdf: boolean;
  error: string | null;
  onChangeLanguage: (lang: OcrLanguage) => void;
  onChangeScope: (scope: 'current' | 'all') => void;
  onStartOcr: () => void;
  onCancelOcr: () => void;
  onCopyOcrText: () => void;
  onSaveSearchablePdf: () => void;
  onClose: () => void;
}

export function OcrToolPanel({
  numPages,
  currentPage,
  language,
  scope,
  isRunning,
  progressPercent,
  statusLabel,
  ocrTexts,
  ocrConfidence,
  isSavingSearchablePdf,
  error,
  onChangeLanguage,
  onChangeScope,
  onStartOcr,
  onCancelOcr,
  onCopyOcrText,
  onSaveSearchablePdf,
  onClose,
}: OcrToolPanelProps) {
  const recognizedPagesCount = Object.keys(ocrTexts).filter(
    (k) => (ocrTexts[Number(k)] ?? '').trim().length > 0
  ).length;
  const currentPageOcr = ocrTexts[currentPage] ?? '';
  const currentConfidence = ocrConfidence[currentPage];

  return (
    <section
      aria-label="OCR prepoznavanje teksta"
      className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ScanText className="w-4 h-4 text-red-700 dark:text-red-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            OCR — Prepoznavanje teksta (Tesseract.js)
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zatvori OCR alat"
          className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label
            htmlFor="ocr-language"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Jezik dokumenta
          </label>
          <select
            id="ocr-language"
            value={language}
            disabled={isRunning}
            onChange={(e) => onChangeLanguage(e.target.value as OcrLanguage)}
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            <option value="hrv+eng">Hrvatski + Engleski</option>
            <option value="hrv">Samo hrvatski</option>
            <option value="eng">Samo engleski</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="ocr-scope"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Stranice za OCR
          </label>
          <select
            id="ocr-scope"
            value={scope}
            disabled={isRunning}
            onChange={(e) => onChangeScope(e.target.value as 'current' | 'all')}
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            <option value="current">Trenutna stranica ({currentPage}.)</option>
            <option value="all">Sve stranice ({numPages})</option>
          </select>
        </div>

        <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2">
          {!isRunning ? (
            <button
              type="button"
              onClick={onStartOcr}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-red-700 hover:bg-red-800 text-white transition-colors"
            >
              <ScanText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pokreni OCR</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancelOcr}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-slate-800 hover:bg-slate-900 text-white transition-colors"
            >
              <Square className="w-3 h-3" aria-hidden="true" />
              <span>Prekini</span>
            </button>
          )}

          {recognizedPagesCount > 0 && !isRunning && (
            <button
              type="button"
              onClick={onSaveSearchablePdf}
              disabled={isSavingSearchablePdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>
                {isSavingSearchablePdf ? 'Spremam...' : 'Spremi kao pretraživi PDF'}
              </span>
            </button>
          )}
        </div>
      </div>

      {isRunning && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span>{statusLabel || 'Pokrećem OCR...'}</span>
            <span className="font-mono tabular-nums">{progressPercent}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-red-700 dark:bg-red-500 transition-all duration-200"
              style={{ width: `${Math.max(4, progressPercent)}%` }}
            />
          </div>
        </div>
      )}

      {currentPageOcr && (
        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Prepoznati tekst (str. {currentPage})
              {typeof currentConfidence === 'number' && currentConfidence > 0
                ? ` · pouzdanost ${currentConfidence}%`
                : ''}
            </span>
            <button
              type="button"
              onClick={onCopyOcrText}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>Kopiraj OCR tekst</span>
            </button>
          </div>
          <textarea
            readOnly
            rows={4}
            value={currentPageOcr}
            aria-label="Prepoznati OCR tekst trenutne stranice"
            className="w-full p-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:border-red-600"
          />
        </div>
      )}
    </section>
  );
}
