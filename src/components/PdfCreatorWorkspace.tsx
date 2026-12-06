import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  FilePlus2,
  Heading1,
  Heading2,
  List,
  PanelLeft,
  PenLine,
  Plus,
  Quote,
  Table,
  Trash2,
  Type,
} from 'lucide-react';import type {
  LibraryDocument,
  MarginPreset,
  PageOrientation,
  PageSizeKey,
  PdfFontStyle,
} from '../types/pdf';import { createPdfFromBlocks, getPdfPageCount } from '../utils/pdfEngine';import { markdownToBlocks, sanitizePdfFilename } from '../utils/pdfTextLayout';
interface PdfCreatorWorkspaceProps {
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument) => Promise<void>;
}
type VisualBlock =
  | { id: string; type: 'h1'; text: string }
  | { id: string; type: 'h2'; text: string }
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'list'; items: string[] }
  | { id: string; type: 'quote'; text: string }
  | { id: string; type: 'table'; headers: string[]; rows: string[][] };
function uid(): string {
  return `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
function getInitialBlocks(templateId: string): VisualBlock[] {
  if (templateId === 'meeting') {
    return [
      { id: uid(), type: 'h2', text: 'Sudionici i dnevni red' },
      {
        id: uid(),
        type: 'paragraph',
        text: 'Sastanak održan radi pregleda plana rada i definiranja sljedećih koraka.',
      },
      {
        id: uid(),
        type: 'list',
        items: [
          'Pregled trenutnog statusa projekta',
          'Raspodjela zadataka po rokovima',
          'Dogovor za idući termin',
        ],
      },
      { id: uid(), type: 'h2', text: 'Tablica zadataka' },
      {
        id: uid(),
        type: 'table',
        headers: ['Zadatak', 'Odgovorna osoba', 'Rok'],
        rows: [
          ['Priprema ponude', 'Ana Kovačić', '10.12.2026.'],
          ['Završna provjera', 'Marko Horvat', '14.12.2026.'],
        ],
      },
    ];
  }
  if (templateId === 'blank') {
    return [{ id: uid(), type: 'paragraph', text: '' }];
  }
  return [
    { id: uid(), type: 'h2', text: 'Ključne točke' },
    {
      id: uid(),
      type: 'paragraph',
      text: 'Ovdje možete pisati svoje bilješke i uređivati ih vizualno bez ikakvih posebnih znakova.',
    },
    {
      id: uid(),
      type: 'list',
      items: ['Prvi zadatak za ovaj tjedan', 'Drugi zadatak i podsjetnik'],
    },
    {
      id: uid(),
      type: 'table',
      headers: ['Stavka', 'Opis / Iznos'],
      rows: [
        ['Primjer 1', 'Podatak A'],
        ['Primjer 2', 'Podatak B'],
      ],
    },
  ];
}
function blocksToMarkdown(blocks: VisualBlock[]): string {
  return blocks
    .map((b) => {
      if (b.type === 'h1') return b.text.trim() ? `# ${b.text.trim()}` : '';
      if (b.type === 'h2') return b.text.trim() ? `## ${b.text.trim()}` : '';
      if (b.type === 'paragraph') return b.text.trim();
      if (b.type === 'quote') return b.text.trim() ? `> ${b.text.trim()}` : '';
      if (b.type === 'list') {
        return b.items
          .filter((i) => i.trim())
          .map((i) => `- ${i.trim()}`)
          .join('\n');
      }
      if (b.type === 'table') {
        const cleanHeaders = b.headers.map((h) => h.trim() || 'Stupac');
        const headerLine = `| ${cleanHeaders.join(' | ')} |`;
        const sepLine = `| ${cleanHeaders.map(() => '---').join(' | ')} |`;
        const rowLines = b.rows.map((row) => {
          const cells = cleanHeaders.map((_, idx) => (row[idx] ?? '').trim() || ' ');
          return `| ${cells.join(' | ')} |`;
        });
        return [headerLine, sepLine, ...rowLines].join('\n');
      }
      return '';
    })
    .filter(Boolean)
    .join('\n\n');
}
export function PdfCreatorWorkspace({
  onOpenMobileSidebar,
  onPdfCreated,
}: PdfCreatorWorkspaceProps) {
  const [title, setTitle] = useState('Moj novi PDF dokument');
  const [author, setAuthor] = useState('');
  const [fileName, setFileName] = useState('Moj_novi_dokument');
  const [blocks, setBlocks] = useState<VisualBlock[]>(() => getInitialBlocks('notes'));
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');

  const [pageSize, setPageSize] = useState<PageSizeKey>('A4');
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [marginPreset, setMarginPreset] = useState<MarginPreset>('standard');
  const [fontStyle, setFontStyle] = useState<PdfFontStyle>('sans');
  const [fontSize, setFontSize] = useState(11);
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [includeHeaderDate, setIncludeHeaderDate] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const addBlock = (type: VisualBlock['type']) => {
    setViewMode('edit');
    setBlocks((prev) => {
      if (type === 'h1') return [...prev, { id: uid(), type: 'h1', text: '' }];
      if (type === 'h2') return [...prev, { id: uid(), type: 'h2', text: '' }];
      if (type === 'paragraph') return [...prev, { id: uid(), type: 'paragraph', text: '' }];
      if (type === 'quote') return [...prev, { id: uid(), type: 'quote', text: '' }];
      if (type === 'list') return [...prev, { id: uid(), type: 'list', items: [''] }];
      return [
        ...prev,
        {
          id: uid(),
          type: 'table',
          headers: ['Stupac 1', 'Stupac 2'],
          rows: [
            ['', ''],
            ['', ''],
          ],
        },
      ];
    });
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const handleGenerate = async () => {
    const generatedMarkdown = blocksToMarkdown(blocks);
    if (!title.trim() && !generatedMarkdown.trim()) {
      setErrorMsg('Unesite naslov ili barem jedan odlomak prije stvaranja PDF-a.');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const parsedBlocks = markdownToBlocks(generatedMarkdown);
      const pdfBytes = await createPdfFromBlocks(parsedBlocks, {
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
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-3 sm:p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Zaglavlje Kreatora + Predlošci */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              aria-label="Otvori biblioteku dokumenata"
              className="lg:hidden p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                PDF Kreator
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vizualno slaganje stranice i tablica bez kodiranja
              </p>
            </div>
          </div>

          {/* Prekidač Uređivanje / Pregled stranice */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewMode === 'edit'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <PenLine className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
              <span>Slaganje</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
              <span>Pregled PDF-a</span>
            </button>
          </div>
        </div>

        {/* Brzi predlošci */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0 mr-1">
            Predložak:
          </span>
          {[
            { id: 'notes', label: 'Osobne bilješke', title: 'Osobne bilješke' },
            { id: 'meeting', label: 'Zapisnik s tablicom', title: 'Zapisnik sa sastanka' },
            { id: 'blank', label: 'Prazan list', title: 'Novi dokument' },
          ].map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setTitle(tpl.title);
                setFileName(tpl.title);
                setBlocks(getInitialBlocks(tpl.id));
                setViewMode('edit');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 hover:border-red-400 transition-colors whitespace-nowrap shrink-0"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Glavni radni prostor (Slaganje ili Pregled) */}
          <div className="lg:col-span-8 space-y-4">
            {viewMode === 'edit' ? (
              <>
                {/* Naslov i Autor */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Glavni naslov na vrhu PDF-a
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Unesite naslov..."
                      className="w-full px-3 py-2 text-sm font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Autor (opcionalno)
                    </label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="Ime i prezime"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                    />
                  </div>
                </div>

                {/* Traka za dodavanje novih elemenata */}
                <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 shadow-xs">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2 px-1">
                    Dodaj novi element u dokument:
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    <button
                      type="button"
                      onClick={() => addBlock('h1')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Heading1 className="w-3.5 h-3.5" />
                      <span>Naslov</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('h2')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Heading2 className="w-3.5 h-3.5" />
                      <span>Podnaslov</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('paragraph')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Type className="w-3.5 h-3.5" />
                      <span>Tekst</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('table')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900 transition-colors"
                    >
                      <Table className="w-3.5 h-3.5" />
                      <span>Tablica</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('list')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>Lista</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('quote')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Quote className="w-3.5 h-3.5" />
                      <span>Napomena</span>
                    </button>
                  </div>
                </div>

                {/* Kartice blokova */}
                <div className="space-y-3">
                  {blocks.map((block, idx) => (
                    <div
                      key={block.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs space-y-2.5"
                    >
                      {/* Zaglavlje kartice bloka */}
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          {block.type === 'h1' && 'Veliki naslov'}
                          {block.type === 'h2' && 'Podnaslov'}
                          {block.type === 'paragraph' && 'Odlomak teksta'}
                          {block.type === 'list' && 'Popis s točkama'}
                          {block.type === 'quote' && 'Istaknuta napomena'}
                          {block.type === 'table' && 'Tablica'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, -1)}
                            disabled={idx === 0}
                            title="Pomakni gore"
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, 1)}
                            disabled={idx === blocks.length - 1}
                            title="Pomakni dolje"
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBlock(block.id)}
                            title="Ukloni blok"
                            className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Sadržaj ovisno o tipu bloka */}
                      {block.type === 'h1' && (
                        <input
                          type="text"
                          value={block.text}
                          onChange={(e) =>
                            setBlocks((prev) =>
                              prev.map((b) =>
                                b.id === block.id && b.type === 'h1'
                                  ? { ...b, text: e.target.value }
                                  : b
                              )
                            )
                          }
                          placeholder="Upišite veliki naslov..."
                          className="w-full px-3 py-2 text-base font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-red-600"
                        />
                      )}

                      {block.type === 'h2' && (
                        <input
                          type="text"
                          value={block.text}
                          onChange={(e) =>
                            setBlocks((prev) =>
                              prev.map((b) =>
                                b.id === block.id && b.type === 'h2'
                                  ? { ...b, text: e.target.value }
                                  : b
                              )
                            )
                          }
                          placeholder="Upišite podnaslov..."
                          className="w-full px-3 py-2 text-sm font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-red-600"
                        />
                      )}

                      {block.type === 'paragraph' && (
                        <textarea
                          rows={3}
                          value={block.text}
                          onChange={(e) =>
                            setBlocks((prev) =>
                              prev.map((b) =>
                                b.id === block.id && b.type === 'paragraph'
                                  ? { ...b, text: e.target.value }
                                  : b
                              )
                            )
                          }
                          placeholder="Upišite tekst odlomka..."
                          className="w-full px-3 py-2 text-sm leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                        />
                      )}

                      {block.type === 'quote' && (
                        <textarea
                          rows={2}
                          value={block.text}
                          onChange={(e) =>
                            setBlocks((prev) =>
                              prev.map((b) =>
                                b.id === block.id && b.type === 'quote'
                                  ? { ...b, text: e.target.value }
                                  : b
                              )
                            )
                          }
                          placeholder="Upišite važnu napomenu ili citat..."
                          className="w-full px-3 py-2 text-sm italic border-l-4 border-l-red-600 bg-red-50/40 dark:bg-red-950/20 border border-slate-200 dark:border-slate-700 rounded-r-lg text-slate-800 dark:text-slate-200 focus:outline-none"
                        />
                      )}

                      {block.type === 'list' && (
                        <div className="space-y-2">
                          {block.items.map((item, itemIdx) => (
                            <div key={itemIdx} className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                              <input
                                type="text"
                                value={item}
                                onChange={(e) =>
                                  setBlocks((prev) =>
                                    prev.map((b) => {
                                      if (b.id !== block.id || b.type !== 'list') return b;
                                      const nextItems = [...b.items];
                                      nextItems[itemIdx] = e.target.value;
                                      return { ...b, items: nextItems };
                                    })
                                  )
                                }
                                placeholder={`Stavka ${itemIdx + 1}...`}
                                className="flex-1 px-2.5 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                              />
                              {block.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBlocks((prev) =>
                                      prev.map((b) => {
                                        if (b.id !== block.id || b.type !== 'list') return b;
                                        return {
                                          ...b,
                                          items: b.items.filter((_, i) => i !== itemIdx),
                                        };
                                      })
                                    )
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setBlocks((prev) =>
                                prev.map((b) =>
                                  b.id === block.id && b.type === 'list'
                                    ? { ...b, items: [...b.items, ''] }
                                    : b
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Dodaj stavku</span>
                          </button>
                        </div>
                      )}

                      {block.type === 'table' && (
                        <div className="space-y-2.5">
                          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="bg-slate-100 dark:bg-slate-800">
                                  {block.headers.map((header, colIdx) => (
                                    <th
                                      key={colIdx}
                                      className="p-1.5 border-b border-r last:border-r-0 border-slate-200 dark:border-slate-700 min-w-[110px]"
                                    >
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="text"
                                          value={header}
                                          onChange={(e) =>
                                            setBlocks((prev) =>
                                              prev.map((b) => {
                                                if (b.id !== block.id || b.type !== 'table')
                                                  return b;
                                                const nextHeaders = [...b.headers];
                                                nextHeaders[colIdx] = e.target.value;
                                                return { ...b, headers: nextHeaders };
                                              })
                                            )
                                          }
                                          placeholder={`Stupac ${colIdx + 1}`}
                                          className="w-full px-1.5 py-1 font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-white focus:outline-none focus:border-red-600"
                                        />
                                        {block.headers.length > 1 && (
                                          <button
                                            type="button"
                                            title="Obriši stupac"
                                            onClick={() =>
                                              setBlocks((prev) =>
                                                prev.map((b) => {
                                                  if (b.id !== block.id || b.type !== 'table')
                                                    return b;
                                                  return {
                                                    ...b,
                                                    headers: b.headers.filter(
                                                      (_, i) => i !== colIdx
                                                    ),
                                                    rows: b.rows.map((r) =>
                                                      r.filter((_, i) => i !== colIdx)
                                                    ),
                                                  };
                                                })
                                              )
                                            }
                                            className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                                          >
                                            ×
                                          </button>
                                        )}
                                      </div>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {block.rows.map((row, rowIdx) => (
                                  <tr
                                    key={rowIdx}
                                    className="border-b last:border-b-0 border-slate-200 dark:border-slate-700"
                                  >
                                    {block.headers.map((_, colIdx) => (
                                      <td
                                        key={colIdx}
                                        className="p-1.5 border-r last:border-r-0 border-slate-200 dark:border-slate-700"
                                      >
                                        <input
                                          type="text"
                                          value={row[colIdx] ?? ''}
                                          onChange={(e) =>
                                            setBlocks((prev) =>
                                              prev.map((b) => {
                                                if (b.id !== block.id || b.type !== 'table')
                                                  return b;
                                                const nextRows = b.rows.map((r, rI) => {
                                                  if (rI !== rowIdx) return r;
                                                  const copy = [...r];
                                                  copy[colIdx] = e.target.value;
                                                  return copy;
                                                });
                                                return { ...b, rows: nextRows };
                                              })
                                            )
                                          }
                                          placeholder="..."
                                          className="w-full px-1.5 py-1 bg-slate-50 dark:bg-slate-950 border border-transparent focus:border-red-500 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                                        />
                                      </td>
                                    ))}
                                    {block.rows.length > 1 && (
                                      <td className="p-1 w-7 text-center">
                                        <button
                                          type="button"
                                          title="Obriši redak"
                                          onClick={() =>
                                            setBlocks((prev) =>
                                              prev.map((b) => {
                                                if (b.id !== block.id || b.type !== 'table')
                                                  return b;
                                                return {
                                                  ...b,
                                                  rows: b.rows.filter((_, i) => i !== rowIdx),
                                                };
                                              })
                                            )
                                          }
                                          className="text-slate-400 hover:text-red-600 p-1"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setBlocks((prev) =>
                                  prev.map((b) => {
                                    if (b.id !== block.id || b.type !== 'table') return b;
                                    return {
                                      ...b,
                                      rows: [...b.rows, b.headers.map(() => '')],
                                    };
                                  })
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Dodaj red</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBlocks((prev) =>
                                  prev.map((b) => {
                                    if (b.id !== block.id || b.type !== 'table') return b;
                                    return {
                                      ...b,
                                      headers: [...b.headers, `Stupac ${b.headers.length + 1}`],
                                      rows: b.rows.map((r) => [...r, '']),
                                    };
                                  })
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Dodaj stupac</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              /* Vizualni pregled papira uživo */
              <div className="bg-white text-slate-900 border border-slate-300 rounded-xl shadow-md p-6 sm:p-10 space-y-4 min-h-[480px]">
                <div className="border-b border-slate-200 pb-4 flex items-baseline justify-between gap-4">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {title.trim() || 'Bez naslova'}
                    </h2>
                    {author.trim() && (
                      <p className="text-xs text-slate-500 mt-1">Autor: {author.trim()}</p>
                    )}
                  </div>
                  {includeHeaderDate && (
                    <span className="text-xs text-slate-400 shrink-0">
                      {new Date().toLocaleDateString('hr-HR')}
                    </span>
                  )}
                </div>

                <div className="space-y-4 text-sm leading-relaxed">
                  {blocks.map((b) => {
                    if (b.type === 'h1') {
                      return (
                        <h3 key={b.id} className="text-lg font-bold text-slate-900 pt-2">
                          {b.text}
                        </h3>
                      );
                    }
                    if (b.type === 'h2') {
                      return (
                        <h4 key={b.id} className="text-base font-bold text-slate-800 pt-1">
                          {b.text}
                        </h4>
                      );
                    }
                    if (b.type === 'paragraph') {
                      return (
                        <p key={b.id} className="text-slate-700 whitespace-pre-line">
                          {b.text}
                        </p>
                      );
                    }
                    if (b.type === 'quote') {
                      return (
                        <blockquote
                          key={b.id}
                          className="border-l-4 border-red-600 pl-3 py-1 italic text-slate-600 bg-slate-50"
                        >
                          {b.text}
                        </blockquote>
                      );
                    }
                    if (b.type === 'list') {
                      return (
                        <ul key={b.id} className="list-disc pl-5 space-y-1 text-slate-700">
                          {b.items
                            .filter((i) => i.trim())
                            .map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                        </ul>
                      );
                    }
                    if (b.type === 'table') {
                      return (
                        <div key={b.id} className="overflow-x-auto pt-1">
                          <table className="w-full text-xs border-collapse border border-slate-300">
                            <thead>
                              <tr className="bg-slate-100">
                                {b.headers.map((h, i) => (
                                  <th
                                    key={i}
                                    className="border border-slate-300 px-3 py-2 text-left font-bold text-slate-900"
                                  >
                                    {h || `Stupac ${i + 1}`}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {b.rows.map((row, rI) => (
                                <tr key={rI} className="even:bg-slate-50/60">
                                  {b.headers.map((_, cI) => (
                                    <td
                                      key={cI}
                                      className="border border-slate-300 px-3 py-2 text-slate-700"
                                    >
                                      {row[cI] || ''}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-800 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}
          </div>

          {/* Postavke papira i spremanje */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Postavke papira i spremanje
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Naziv PDF datoteke
              </label>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Moj_dokument"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Format
                </label>
                <select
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
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Orijentacija
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="portrait">Okomito</option>
                  <option value="landscape">Vodoravno</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Font
                </label>
                <select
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
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Veličina teksta
                </label>
                <select
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value={10}>10 pt</option>
                  <option value={11}>11 pt</option>
                  <option value={12}>12 pt</option>
                  <option value={13}>13 pt</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Margine stranice
              </label>
              <select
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
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{isGenerating ? 'Generiram PDF...' : 'Spremi i otvori PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
