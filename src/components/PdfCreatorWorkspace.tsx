import { useRef, useState } from 'react';
import {
  FilePlus2,
  Heading1,
  Heading2,
  List,
  PanelLeft,
  Quote,
  Table,
} from 'lucide-react';
import type {
  LibraryDocument,
  MarginPreset,
  PageOrientation,
  PageSizeKey,
  PdfFontStyle,
} from '../types/pdf';
import { createPdfFromBlocks, getPdfPageCount } from '../utils/pdfEngine';
import { markdownToBlocks, sanitizePdfFilename } from '../utils/pdfTextLayout';

interface PdfCreatorWorkspaceProps {
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument) => Promise<void>;
}

const TEMPLATES: Array<{ id: string; label: string; title: string; body: string }> = [
  {
    id: 'notes',
    label: 'Osobne bilješke',
    title: 'Osobne bilješke',
    body: `## Ključne točke\n\nOvdje možete pisati svoje privatne bilješke s punom podrškom za hrvatske znakove (č, ć, ž, š, đ).\n\n- Prvi zadatak za ovaj tjedan\n- Drugi zadatak i podsjetnik\n- Pregled dokumentacije\n\n> Kratka napomena ili važan citat koji želite istaknuti u PDF-u.`,
  },
  {
    id: 'meeting',
    label: 'Zapisnik sa sastanka',
    title: 'Zapisnik sa sastanka',
    body: `## Sudionici i dnevni red\n\nSastanak održan radi pregleda plana rada i definiranja sljedećih koraka.\n\n1. Pregled trenutnog statusa projekta\n2. Raspodjela zadataka po rokovima\n3. Dogovor za idući termin\n\n## Tablica zadataka\n\n| Zadatak | Odgovorna osoba | Rok |\n| --- | --- | --- |\n| Priprema ponude | Ana Kovačić | 01.12.2026. |\n| Završna provjera | Marko Horvat | 04.12.2026. |`,
  },
  {
    id: 'blank',
    label: 'Prazan list',
    title: 'Novi dokument',
    body: '',
  },
];

export function PdfCreatorWorkspace({
  onOpenMobileSidebar,
  onPdfCreated,
}: PdfCreatorWorkspaceProps) {
  const [title, setTitle] = useState('Moj novi PDF dokument');
  const [author, setAuthor] = useState('');
  const [fileName, setFileName] = useState('Moj_novi_dokument');
  const [content, setContent] = useState(TEMPLATES[0].body);

  const [pageSize, setPageSize] = useState<PageSizeKey>('A4');
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [marginPreset, setMarginPreset] = useState<MarginPreset>('standard');
  const [fontStyle, setFontStyle] = useState<PdfFontStyle>('sans');
  const [fontSize, setFontSize] = useState(11);
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [includeHeaderDate, setIncludeHeaderDate] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}\n${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = content.slice(0, start);
    const after = content.slice(end);
    const next = `${before}${snippet}${after}`;
    setContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
  const charCount = content.length;

  const handleGenerate = async () => {
    if (!title.trim() && !content.trim()) {
      setErrorMsg('Unesite naslov ili sadržaj dokumenta prije stvaranja PDF-a.');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const blocks = markdownToBlocks(content);
      const pdfBytes = await createPdfFromBlocks(blocks, {
        title: title.trim(),
        author: author.trim() || undefined,
        pageSize,
        orientation,
        marginPreset,
        fontStyle,
        fontSize,
        includePageNumbers,
        includeHeaderDate,
      });

      const pageCount = await getPdfPageCount(pdfBytes);
      const now = Date.now();
      const finalName = sanitizePdfFilename(fileName.trim() || title.trim() || 'Novi_dokument');

      await onPdfCreated({
        id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: finalName,
        bytes: pdfBytes,
        pageCount,
        sizeBytes: pdfBytes.byteLength,
        createdAt: now,
        updatedAt: now,
        favorite: false,
        sourceType: 'created',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Pogreška pri stvaranju PDF dokumenta.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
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
                PDF Kreator
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Napišite vlastiti dokument, oblikujte naslove, liste i tablice te izvezite spreman
                PDF u osobnu biblioteku.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setTitle(tpl.title);
                  setFileName(tpl.title);
                  setContent(tpl.body);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 transition-colors whitespace-nowrap"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Editor Panel */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="creator-title"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Naslov dokumenta
                </label>
                <input
                  id="creator-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Unesite naslov..."
                  className="w-full px-3 py-2 text-sm font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label
                  htmlFor="creator-author"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Autor (opcionalno)
                </label>
                <input
                  id="creator-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Ime i prezime"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            {/* Formatting Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertSnippet('\n# Glavni naslov\n')}
                  aria-label="Umetni glavni naslov"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Heading1 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>H1</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n## Podnaslov\n')}
                  aria-label="Umetni podnaslov"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Heading2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>H2</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n- Stavka popisa\n')}
                  aria-label="Umetni listu"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lista</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n> Istaknuti citat ili napomena.\n')}
                  aria-label="Umetni citat"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Quote className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Citat</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet(
                      '\n| Stupac 1 | Stupac 2 |\n| --- | --- |\n| Podatak A | Podatak B |\n'
                    )
                  }
                  aria-label="Umetni tablicu"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Table className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tablica</span>
                </button>
              </div>

              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {wordCount} riječi · {charCount} znakova
              </span>
            </div>

            <div>
              <label htmlFor="creator-body" className="sr-only">
                Sadržaj dokumenta
              </label>
              <textarea
                ref={textareaRef}
                id="creator-body"
                rows={15}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Pišite tekst ili Markdown (# naslov, - lista, | tablica |)..."
                className="w-full p-3.5 text-sm leading-relaxed font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600 resize-y"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-800 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}
          </div>

          {/* Settings & Export Panel */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Izgled i izvoz PDF-a
            </h2>

            <div>
              <label
                htmlFor="creator-filename"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Naziv izlazne datoteke
              </label>
              <input
                id="creator-filename"
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Moj_dokument"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="creator-page-size"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Format
                </label>
                <select
                  id="creator-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as PageSizeKey)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="creator-orientation"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Orijentacija
                </label>
                <select
                  id="creator-orientation"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="portrait">Okomito</option>
                  <option value="landscape">Vodoravno</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="creator-font"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tipografija
                </label>
                <select
                  id="creator-font"
                  value={fontStyle}
                  onChange={(e) => setFontStyle(e.target.value as PdfFontStyle)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="sans">Sans (DejaVu)</option>
                  <option value="serif">Serif (DejaVu)</option>
                  <option value="mono">Monospace</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="creator-font-size"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Veličina teksta
                </label>
                <select
                  id="creator-font-size"
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value={10}>10 pt</option>
                  <option value={11}>11 pt</option>
                  <option value={12}>12 pt</option>
                  <option value={13}>13 pt</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="creator-margins"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Margine stranice
              </label>
              <select
                id="creator-margins"
                value={marginPreset}
                onChange={(e) => setMarginPreset(e.target.value as MarginPreset)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="narrow">Uske (12 mm)</option>
                <option value="standard">Standardne (19 mm)</option>
                <option value="wide">Široke (25 mm)</option>
              </select>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePageNumbers}
                  onChange={(e) => setIncludePageNumbers(e.target.checked)}
                  className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                />
                <span>Prikaži brojeve stranica</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeHeaderDate}
                  onChange={(e) => setIncludeHeaderDate(e.target.checked)}
                  className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                />
                <span>Dodaj današnji datum u zaglavlje</span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>{isGenerating ? 'Generiram PDF...' : 'Generiraj PDF i otvori'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
