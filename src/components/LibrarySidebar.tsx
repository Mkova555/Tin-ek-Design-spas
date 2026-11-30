import { useState } from 'react';
import {
  Archive,
  Check,
  Clock,
  Download,
  FileCode2,
  FileText,
  Moon,
  Pencil,
  Search,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { LibraryDocument, OpenHistoryEntry } from '../types/pdf';
import { formatBytes, formatCroatianDate, formatCroatianDateTime } from '../utils/pdfTextLayout';
import { downloadStaticFile, isPortableStandaloneMode } from '../utils/portableDownload';

interface LibrarySidebarProps {
  documents: LibraryDocument[];
  openHistory: OpenHistoryEntry[];
  activeDocId: string | null;
  isDark: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onToggleTheme: () => void;
  onSelectDocument: (doc: LibraryDocument) => void;
  onSelectHistoryEntry: (entry: OpenHistoryEntry) => void;
  onClearHistory: () => void;
  onDownloadDocument: (doc: LibraryDocument) => void;
  onToggleFavorite: (doc: LibraryDocument) => void;
  onRenameDocument: (doc: LibraryDocument, nextName: string) => void;
  onDeleteDocument: (doc: LibraryDocument) => void;
}

export function LibrarySidebar({
  documents,
  openHistory,
  activeDocId,
  isDark,
  isOpenMobile,
  onCloseMobile,
  onToggleTheme,
  onSelectDocument,
  onSelectHistoryEntry,
  onClearHistory,
  onDownloadDocument,
  onToggleFavorite,
  onRenameDocument,
  onDeleteDocument,
}: LibrarySidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'favorites' | 'history'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredDocs = documents.filter((doc) => {
    if (filterMode === 'favorites' && !doc.favorite) return false;
    if (!normalizedQuery) return true;
    return doc.name.toLowerCase().includes(normalizedQuery);
  });

  const filteredHistory = openHistory.filter((entry) => {
    if (!normalizedQuery) return true;
    return entry.name.toLowerCase().includes(normalizedQuery);
  });

  const startRename = (doc: LibraryDocument) => {
    setEditingId(doc.id);
    setDraftName(doc.name.replace(/\.pdf$/i, ''));
  };

  const commitRename = (doc: LibraryDocument) => {
    if (draftName.trim()) {
      onRenameDocument(doc, draftName.trim());
    }
    setEditingId(null);
  };

  const sidebarBody = (
    <aside
      aria-label="Moja biblioteka"
      className="w-[272px] h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Moja biblioteka
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {documents.length}
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Zatvori biblioteku"
              className="lg:hidden p-1.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pretraži dokumente..."
            aria-label="Pretraži dokumente u biblioteci"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              filterMode === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Svi ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('favorites')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              filterMode === 'favorites'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Favoriti ({documents.filter((d) => d.favorite).length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('history')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              filterMode === 'history'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Povijest ({openHistory.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
        {filterMode === 'history' ? (
          <>
            {openHistory.length > 0 && (
              <div className="px-3 py-2 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Nedavno otvoreno
                </span>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-[11px] font-medium text-red-700 dark:text-red-400 hover:underline"
                >
                  Očisti povijest
                </button>
              </div>
            )}

            {filteredHistory.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <Clock className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" aria-hidden="true" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {openHistory.length === 0
                    ? 'Povijest otvaranja je prazna.'
                    : 'Nema zapisa u povijesti za ovu pretragu.'}
                </p>
              </div>
            ) : (
              filteredHistory.map((entry) => {
                const isSelected = entry.docId === activeDocId;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      onSelectHistoryEntry(entry);
                      onCloseMobile();
                    }}
                    className={`w-full text-left p-3 transition-colors block ${
                      isSelected
                        ? 'bg-red-50/60 dark:bg-red-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold truncate ${
                        isSelected
                          ? 'text-red-800 dark:text-red-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {entry.name}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      {entry.pageCount} str. · Otvoreno {formatCroatianDateTime(entry.openedAt)}
                    </p>
                  </button>
                );
              })
            )}
          </>
        ) : filteredDocs.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <FileText className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" aria-hidden="true" />
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {documents.length === 0
                ? 'Vaša lokalna biblioteka je prazna.'
                : 'Nema dokumenata koji odgovaraju pretrazi.'}
            </p>
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isSelected = doc.id === activeDocId;
            const isEditing = editingId === doc.id;

            return (
              <div
                key={doc.id}
                className={`group p-3 transition-colors ${
                  isSelected
                    ? 'bg-red-50/60 dark:bg-red-950/20'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(doc);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      aria-label={`Novi naziv za ${doc.name}`}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(doc)}
                      aria-label={`Spremi naziv za ${doc.name}`}
                      className="p-1 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Odustani od preimenovanja"
                      className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDocument(doc);
                        onCloseMobile();
                      }}
                      className="w-full text-left block focus-visible:outline-2 focus-visible:outline-red-700 rounded"
                    >
                      <p
                        className={`text-xs font-semibold truncate ${
                          isSelected
                            ? 'text-red-800 dark:text-red-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {doc.name}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                        {doc.pageCount} str. · {formatBytes(doc.sizeBytes)} ·{' '}
                        {formatCroatianDate(doc.updatedAt)}
                      </p>
                    </button>

                    <div className="mt-2 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(doc)}
                        aria-label={
                          doc.favorite
                            ? `Ukloni iz favorita "${doc.name}"`
                            : `Označi kao favorit "${doc.name}"`
                        }
                        className={`p-1.5 rounded transition-colors ${
                          doc.favorite
                            ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${doc.favorite ? 'fill-amber-500' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => startRename(doc)}
                        aria-label={`Preimenuj "${doc.name}"`}
                        className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadDocument(doc)}
                        aria-label={`Preuzmi "${doc.name}"`}
                        className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc)}
                        aria-label={`Obriši "${doc.name}"`}
                        className="p-1.5 rounded text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800">
        {!isPortableStandaloneMode() && (
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 dark:border-slate-800/80 space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Preuzmi offline aplikaciju:
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <a
                href="/downloads/Tincekov-PDF-paket.zip"
                download="Tincekov-PDF-paket.zip"
                onClick={(e) => {
                  e.preventDefault();
                  void downloadStaticFile('/downloads/Tincekov-PDF-paket.zip', 'Tincekov-PDF-paket.zip');
                }}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md bg-red-700 hover:bg-red-800 text-white transition-colors"
              >
                <Archive className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>ZIP paket</span>
              </a>
              <a
                href="/downloads/Tincekov-PDF.html"
                download="Tincekov-PDF.html"
                onClick={(e) => {
                  e.preventDefault();
                  void downloadStaticFile('/downloads/Tincekov-PDF.html', 'Tincekov-PDF.html');
                }}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <FileCode2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>1 HTML</span>
              </a>
            </div>
          </div>
        )}
        <div className="p-3 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Lokalna pohrana preglednika
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Prebaci na svijetli način' : 'Prebaci na tamni način'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors shrink-0"
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Svijetlo</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tamno</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-full shrink-0">{sidebarBody}</div>
      {isOpenMobile && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
