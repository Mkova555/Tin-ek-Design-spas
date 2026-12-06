import { useCallback, useEffect, useRef, useState } from 'react';import { FileConverterWorkspace } from './components/FileConverterWorkspace';import { LibrarySidebar } from './components/LibrarySidebar';import { OfflineIndicator } from './components/OfflineIndicator';import { PdfCreatorWorkspace } from './components/PdfCreatorWorkspace';import { PdfMergeWorkspace } from './components/PdfMergeWorkspace';import { PdfViewerWorkspace } from './components/PdfViewerWorkspace';import { TopBar } from './components/TopBar';import type { AppTab, ConvertibleQueueItem, LibraryDocument, OpenHistoryEntry } from './types/pdf';import {
  appendOpenHistory,
  clearOpenHistory,
  deleteLibraryDocument,
  getOpenHistory,
  loadOrSeedLibrary,
  saveLibraryDocument,
  saveOpenHistory,
  updateLibraryDocumentMeta,
} from './utils/libraryDb';import { createStarterGuidePdf, getPdfPageCount } from './utils/pdfEngine';import {
  buildOcrFilename,
  buildSignedFilename,
  buildWatermarkedFilename,
  detectFileKind,
  sanitizePdfFilename,
} from './utils/pdfTextLayout';
const THEME_STORAGE_KEY = 'mojpdf_theme_dark';
export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('viewer');
  const [documents, setDocuments] = useState<LibraryDocument[]>([]);
  const [openHistory, setOpenHistory] = useState<OpenHistoryEntry[]>(() => getOpenHistory());
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [isLibraryReady, setIsLibraryReady] = useState(false);
  const [converterQueue, setConverterQueue] = useState<ConvertibleQueueItem[]>([]);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const globalFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    try {
      if (isDark) {
        root.classList.add('dark');
        localStorage.setItem(THEME_STORAGE_KEY, '1');
      } else {
        root.classList.remove('dark');
        localStorage.setItem(THEME_STORAGE_KEY, '0');
      }
    } catch {
      if (isDark) root.classList.add('dark');
      else root.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    let cancelled = false;
    loadOrSeedLibrary(createStarterGuidePdf, getPdfPageCount)
      .then((docs) => {
        if (cancelled) return;
        setDocuments(docs);
        if (docs.length > 0) {
          setActiveDocId((prev) => prev ?? docs[0].id);
          const existingHist = getOpenHistory();
          if (existingHist.length === 0) {
            setOpenHistory(appendOpenHistory(docs[0]));
          } else {
            setOpenHistory(existingHist);
          }
        }
        setIsLibraryReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setGlobalError(
          err instanceof Error ? err.message : 'Nije moguće učitati lokalnu biblioteku.'
        );
        setIsLibraryReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  const sortDocs = (list: LibraryDocument[]) =>
    [...list].sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt);

  const openDocumentInViewer = useCallback((doc: LibraryDocument) => {
    const openedAt = Date.now();
    setActiveDocId(doc.id);
    setActiveTab('viewer');
    setDocuments((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, lastOpenedAt: openedAt } : d))
    );
    void updateLibraryDocumentMeta(doc.id, { lastOpenedAt: openedAt });
    setOpenHistory(appendOpenHistory(doc));
  }, []);

  const handleSaveAndOpenPdf = useCallback(async (doc: LibraryDocument) => {
    const now = Date.now();
    const withOpened = { ...doc, lastOpenedAt: now };
    await saveLibraryDocument(withOpened);
    setDocuments((prev) => sortDocs([withOpened, ...prev.filter((d) => d.id !== doc.id)]));
    setActiveDocId(doc.id);
    setActiveTab('viewer');
    setOpenHistory(appendOpenHistory(withOpened));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') === '1') {
      window.history.replaceState({}, '', window.location.pathname);
      (async () => {
        try {
          const cache = await caches.open('shared-pdf-cache');
          const res = await cache.match('/shared-pdf-latest');
          if (!res) return;
          const rawName = res.headers.get('X-Filename');
          const filename = sanitizePdfFilename(
            rawName ? decodeURIComponent(rawName) : 'Podijeljeni-dokument.pdf'
          );
          const buffer = await res.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          await cache.delete('/shared-pdf-latest');
          const pageCount = await getPdfPageCount(bytes);
          const now = Date.now();
          await handleSaveAndOpenPdf({
            id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
            name: filename,
            bytes,
            pageCount,
            sizeBytes: bytes.byteLength,
            createdAt: now,
            updatedAt: now,
            lastOpenedAt: now,
            favorite: false,
            sourceType: 'uploaded',
          });
        } catch {
          setGlobalError('Nije moguće učitati podijeljeni PDF dokument.');
        }
      })();
    }
  }, [handleSaveAndOpenPdf]);

  const handleApplyWatermarkBytes = useCallback(
    async (sourceDoc: LibraryDocument, nextBytes: Uint8Array, saveAsCopy: boolean) => {
      const now = Date.now();
      if (saveAsCopy) {
        const copyDoc: LibraryDocument = {
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          name: buildWatermarkedFilename(sourceDoc.name),
          bytes: nextBytes,
          pageCount: sourceDoc.pageCount,
          sizeBytes: nextBytes.byteLength,
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: now,
          favorite: false,
          sourceType: sourceDoc.sourceType,
        };
        await saveLibraryDocument(copyDoc);
        setDocuments((prev) => sortDocs([copyDoc, ...prev]));
        setActiveDocId(copyDoc.id);
        setOpenHistory(appendOpenHistory(copyDoc));
      } else {
        const updatedDoc: LibraryDocument = {
          ...sourceDoc,
          bytes: nextBytes,
          sizeBytes: nextBytes.byteLength,
          updatedAt: now,
          lastOpenedAt: now,
        };
        await saveLibraryDocument(updatedDoc);
        setDocuments((prev) =>
          sortDocs(prev.map((d) => (d.id === sourceDoc.id ? updatedDoc : d)))
        );
      }
    },
    []
  );

  const handleApplySignatureBytes = useCallback(
    async (sourceDoc: LibraryDocument, nextBytes: Uint8Array, saveAsCopy: boolean) => {
      const now = Date.now();
      if (saveAsCopy) {
        const copyDoc: LibraryDocument = {
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          name: buildSignedFilename(sourceDoc.name),
          bytes: nextBytes,
          pageCount: sourceDoc.pageCount,
          sizeBytes: nextBytes.byteLength,
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: now,
          favorite: false,
          sourceType: sourceDoc.sourceType,
        };
        await saveLibraryDocument(copyDoc);
        setDocuments((prev) => sortDocs([copyDoc, ...prev]));
        setActiveDocId(copyDoc.id);
        setOpenHistory(appendOpenHistory(copyDoc));
      } else {
        const updatedDoc: LibraryDocument = {
          ...sourceDoc,
          bytes: nextBytes,
          sizeBytes: nextBytes.byteLength,
          updatedAt: now,
          lastOpenedAt: now,
        };
        await saveLibraryDocument(updatedDoc);
        setDocuments((prev) =>
          sortDocs(prev.map((d) => (d.id === sourceDoc.id ? updatedDoc : d)))
        );
      }
    },
    []
  );

  const handleSaveOcrPdfBytes = useCallback(
    async (sourceDoc: LibraryDocument, nextBytes: Uint8Array) => {
      const now = Date.now();
      const ocrDoc: LibraryDocument = {
        id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: buildOcrFilename(sourceDoc.name),
        bytes: nextBytes,
        pageCount: sourceDoc.pageCount,
        sizeBytes: nextBytes.byteLength,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
        favorite: false,
        sourceType: sourceDoc.sourceType,
      };
      await saveLibraryDocument(ocrDoc);
      setDocuments((prev) => sortDocs([ocrDoc, ...prev]));
      setActiveDocId(ocrDoc.id);
      setOpenHistory(appendOpenHistory(ocrDoc));
    },
    []
  );

  const addFilesToConverterQueue = useCallback((files: FileList | File[]) => {
    const newItems: ConvertibleQueueItem[] = [];
    for (const file of Array.from(files)) {
      const kind = detectFileKind(file.name, file.type);
      if (kind === 'pdf' || kind === 'unsupported') continue;
      const previewUrl = kind === 'image' ? URL.createObjectURL(file) : undefined;
      newItems.push({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name,
        sizeBytes: file.size,
        kind,
        previewUrl,
      });
    }
    if (newItems.length > 0) {
      setConverterQueue((prev) => [...prev, ...newItems]);
    }
  }, []);

  const handleIncomingFiles = useCallback(
    async (files: FileList | File[]) => {
      setGlobalError(null);
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      const pdfFiles: File[] = [];
      const convertibleFiles: File[] = [];
      const unsupportedNames: string[] = [];

      for (const file of fileArray) {
        const kind = detectFileKind(file.name, file.type);
        if (kind === 'pdf') pdfFiles.push(file);
        else if (kind === 'unsupported') unsupportedNames.push(file.name);
        else convertibleFiles.push(file);
      }

      if (unsupportedNames.length > 0) {
        setGlobalError(`Nepodržan format datoteke: ${unsupportedNames.join(', ')}`);
      }

      if (pdfFiles.length > 0) {
        let lastLoaded: LibraryDocument | null = null;
        for (const pdfFile of pdfFiles) {
          try {
            const bytes = new Uint8Array(await pdfFile.arrayBuffer());
            const pageCount = await getPdfPageCount(bytes);
            const now = Date.now();
            const doc: LibraryDocument = {
              id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
              name: sanitizePdfFilename(pdfFile.name),
              bytes,
              pageCount,
              sizeBytes: bytes.byteLength,
              createdAt: now,
              updatedAt: now,
              lastOpenedAt: now,
              favorite: false,
              sourceType: 'pdf',
            };
            await saveLibraryDocument(doc);
            lastLoaded = doc;
            setDocuments((prev) => sortDocs([doc, ...prev]));
          } catch {
            setGlobalError(`Datoteka "${pdfFile.name}" nije valjan PDF dokument.`);
          }
        }
        if (lastLoaded && convertibleFiles.length === 0) {
          setActiveDocId(lastLoaded.id);
          setActiveTab('viewer');
          setOpenHistory(appendOpenHistory(lastLoaded));
        }
      }

      if (convertibleFiles.length > 0) {
        addFilesToConverterQueue(convertibleFiles);
        setActiveTab('converter');
      }
    },
    [addFilesToConverterQueue]
  );

  const handleDownloadDocument = useCallback((doc: LibraryDocument) => {
    const blob = new Blob([doc.bytes as unknown as BlobPart], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = sanitizePdfFilename(doc.name);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const handleToggleFavorite = useCallback(async (doc: LibraryDocument) => {
    const nextFav = !doc.favorite;
    await updateLibraryDocumentMeta(doc.id, { favorite: nextFav });
    setDocuments((prev) =>
      sortDocs(prev.map((d) => (d.id === doc.id ? { ...d, favorite: nextFav } : d)))
    );
  }, []);

  const handleRenameDocument = useCallback(async (doc: LibraryDocument, nextRawName: string) => {
    const nextName = sanitizePdfFilename(nextRawName);
    const updatedAt = Date.now();
    await updateLibraryDocumentMeta(doc.id, { name: nextName, updatedAt });
    setDocuments((prev) =>
      sortDocs(prev.map((d) => (d.id === doc.id ? { ...d, name: nextName, updatedAt } : d)))
    );
    setOpenHistory((prev) => {
      const next = prev.map((h) => (h.docId === doc.id ? { ...h, name: nextName } : h));
      saveOpenHistory(next);
      return next;
    });
  }, []);

  const handleDeleteDocument = useCallback(
    async (doc: LibraryDocument) => {
      await deleteLibraryDocument(doc.id);
      setDocuments((prev) => {
        const remaining = prev.filter((d) => d.id !== doc.id);
        if (activeDocId === doc.id) {
          setActiveDocId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      setOpenHistory((prev) => {
        const next = prev.filter((h) => h.docId !== doc.id);
        saveOpenHistory(next);
        return next;
      });
    },
    [activeDocId]
  );

  const handleSelectHistoryEntry = useCallback(
    (entry: OpenHistoryEntry) => {
      const targetDoc = documents.find((d) => d.id === entry.docId);
      if (targetDoc) {
        openDocumentInViewer(targetDoc);
      } else {
        setGlobalError(`Dokument "${entry.name}" je ranije obrisan iz biblioteke.`);
      }
    },
    [documents, openDocumentInViewer]
  );

  const handleClearHistory = useCallback(() => {
    setOpenHistory(clearOpenHistory());
  }, []);

  const handleRestoreStarter = useCallback(async () => {
    try {
      const bytes = await createStarterGuidePdf();
      const pageCount = await getPdfPageCount(bytes);
      const now = Date.now();
      const doc: LibraryDocument = {
        id: 'starter-tincekov-pdf-prirucnik',
        name: 'Tinčekov_PDF_Priručnik.pdf',
        bytes,
        pageCount,
        sizeBytes: bytes.byteLength,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
        favorite: true,
        sourceType: 'created',
      };
      await saveLibraryDocument(doc);
      setDocuments((prev) => sortDocs([doc, ...prev.filter((d) => d.id !== doc.id)]));
      setActiveDocId(doc.id);
      setActiveTab('viewer');
      setOpenHistory(appendOpenHistory(doc));
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Nije moguće učitati početni priručnik.'
      );
    }
  }, []);

  const handleRemoveConverterItem = useCallback((id: string) => {
    setConverterQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const handleMoveConverterItem = useCallback((id: string, direction: -1 | 1) => {
    setConverterQueue((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  }, []);

  const handleClearConverterQueue = useCallback(() => {
    setConverterQueue((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      return [];
    });
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <input
        ref={globalFileInputRef}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.docx,.md,.markdown,.txt,.log,.csv,.json,.html,.htm"
        onChange={(e) => {
          if (e.target.files) {
            handleIncomingFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="sr-only"
      />

      <TopBar
        activeTab={activeTab}
        documentCount={documents.length}
        onSelectTab={setActiveTab}
        onOpenFilesClick={() => globalFileInputRef.current?.click()}
        onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
      />

      {globalError && (
        <div
          role="alert"
          className="px-4 py-2 bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900 text-xs font-medium text-red-800 dark:text-red-300 flex items-center justify-between gap-4"
        >
          <span>{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="underline shrink-0"
          >
            Zatvori
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex">
        <LibrarySidebar
          documents={documents}
          openHistory={openHistory}
          activeDocId={activeDocId}
          isLibraryReady={isLibraryReady}
          isDark={isDark}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onToggleTheme={() => setIsDark((d) => !d)}
          onSelectDocument={openDocumentInViewer}
          onSelectHistoryEntry={handleSelectHistoryEntry}
          onClearHistory={handleClearHistory}
          onDownloadDocument={handleDownloadDocument}
          onToggleFavorite={handleToggleFavorite}
          onRenameDocument={handleRenameDocument}
          onDeleteDocument={handleDeleteDocument}
          onRestoreStarter={() => void handleRestoreStarter()}
        />

        <main className="flex-1 min-w-0 h-full flex flex-col">
          {!isLibraryReady ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              Učitavanje lokalne biblioteke...
            </div>
          ) : activeTab === 'viewer' ? (
            <PdfViewerWorkspace
              key={activeDoc?.id ?? 'empty'}
              document={activeDoc}
              openHistory={openHistory}
              onSelectHistoryEntry={handleSelectHistoryEntry}
              onClearHistory={handleClearHistory}
              onOpenFilePicker={() => globalFileInputRef.current?.click()}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onGoToCreator={() => setActiveTab('creator')}
              onGoToConverter={() => setActiveTab('converter')}
              onDownloadDocument={handleDownloadDocument}
              onDropFiles={handleIncomingFiles}
              onWatermarkPdf={handleApplyWatermarkBytes}
              onSignPdf={handleApplySignatureBytes}
              onSaveOcrPdf={handleSaveOcrPdfBytes}
            />
          ) : activeTab === 'converter' ? (
            <FileConverterWorkspace
              queuedItems={converterQueue}
              onAddFiles={addFilesToConverterQueue}
              onRemoveItem={handleRemoveConverterItem}
              onMoveItem={handleMoveConverterItem}
              onClearQueue={handleClearConverterQueue}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onPdfCreated={handleSaveAndOpenPdf}
            />
          ) : activeTab === 'creator' ? (
            <PdfCreatorWorkspace
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onPdfCreated={handleSaveAndOpenPdf}
            />
          ) : (
            <PdfMergeWorkspace
              libraryDocuments={documents}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onPdfCreated={handleSaveAndOpenPdf}
            />
          )}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
