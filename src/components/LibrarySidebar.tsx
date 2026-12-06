import { useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Moon,
  Pencil,
  Search,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';import type { LibraryDocument, OpenHistoryEntry } from '../types/pdf';import { formatBytes, formatCroatianDate, formatCroatianDateTime } from '../utils/pdfTextLayout';
interface LibrarySidebarProps {
  documents: LibraryDocument[];
  openHistory: OpenHistoryEntry[];
  activeDocId: string | null;
  isLibraryReady: boolean;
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
  onRestoreStarter: () => void;
}
export function LibrarySidebar({
  documents,
  openHistory,
  activeDocId,
  isLibraryReady,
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
  onRestoreStarter,
}: LibrarySidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'favorites' | 'history'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
      className="w-[290px] max-w-[85vw] h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Moji PDF dokumenti ({documents.length})
          </h2>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Zatvori biblioteku"
            className="lg:hidden p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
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
                : 'text-slate-600 dark:text-slate-400'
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
                : 'text-slate-600 dark:text-slate-400'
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
                : 'text-slate-600 dark:text-slate-400'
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
                  className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline"
                >
                  Očisti povijest
                </button>
              </div>
            )}

            {filteredHistory.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <Clock className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Povijest otvaranja je prazna.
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
                        ? 'bg-red-50/80 dark:bg-red-950/30'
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
                      {entry.pageCount} str. · {formatCroatianDateTime(entry.openedAt)}
                    </p>
                  </button>
                );
              })
            )}
          </>
        ) : !isLibraryReady ? (
          <div className="p-6 text-center space-y-2">
            <FileText className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700 animate-pulse" />
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Učitavanje arhive...
            </p>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="p-6 text-center space-y-3">
            <FileText className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {documents.length === 0
                ? 'Vaša lokalna arhiva dokumenata je prazna.'
                : 'Nema dokumenata koji odgovaraju pretrazi.'}
            </p>
            {documents.length === 0 && (
              <button
                type="button"
                onClick={onRestoreStarter}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Učitaj priručnik</span>
              </button>
            )}
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isSelected = doc.id === activeDocId;
            const isEditing = editingId === doc.id;
            const isConfirmingDelete = confirmDeleteId === doc.id;

            return (
              <div
                key={doc.id}
                className={`p-3 transition-colors ${
                  isSelected
                    ? 'bg-red-50/80 dark:bg-red-950/30 border-l-4 border-l-red-700'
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
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(doc)}
                      className="p-1.5 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 rounded"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1.5 text-slate-500 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : isConfirmingDelete ? (
                  <div className="space-y-2 bg-red-50 dark:bg-red-950/50 p-2 rounded-lg border border-red-200 dark:border-red-800">
                    <p className="text-xs font-medium text-red-900 dark:text-red-200">
                      Obrisati "{doc.name}"?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteDocument(doc);
                        }}
                        className="flex-1 py-1 px-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded"
                      >
                        Da, obriši
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="flex-1 py-1 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                      >
                        Odustani
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDocument(doc);
                        onCloseMobile();
                      }}
                      className="w-full text-left block rounded py-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-xs font-bold truncate ${
                            isSelected
                              ? 'text-red-800 dark:text-red-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {doc.name}
                        </p>
                        {isSelected && (
                          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200">
                            Otvoreno
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                        {doc.pageCount} str. · {formatBytes(doc.sizeBytes)} ·{' '}
                        {formatCroatianDate(doc.updatedAt)}
                      </p>
                    </button>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(doc)}
                          title="Favorit"
                          className={`p-1.5 rounded transition-colors ${
                            doc.favorite
                              ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/30'
                              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${doc.favorite ? 'fill-amber-500' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(doc)}
                          title="Preimenuj"
                          className="p-1.5 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadDocument(doc)}
                          title="Preuzmi"
                          className="p-1.5 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-red-700 dark:text-red-400 bg-red-50/70 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/60 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Obriši</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
          Lokalna PDF arhiva
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors shrink-0"
        >
          {isDark ? (
            <>
              <Sun className="w-3.5 h-3.5" />
              <span>Svijetlo</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" />
              <span>Tamno</span>
            </>
          )}
        </button>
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
