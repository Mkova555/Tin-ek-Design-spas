import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FilePlus2,
  FileUp,
  ImageDown,
  LayoutGrid,
  PanelLeft,
  PenTool,
  Printer,
  RotateCcw,
  RotateCw,
  ScanText,
  Search,
  Stamp,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  LibraryDocument,
  OcrLanguage,
  OpenHistoryEntry,
  SearchMatch,
  SignatureDraft,
  WatermarkColor,
  WatermarkPosition,
} from '../types/pdf';
import { addSignatureToPdf, addWatermarkToPdf, embedOcrTextLayerToPdf } from '../utils/pdfEngine';
import { runPdfOcr } from '../utils/pdfOcr';
import { OcrToolPanel } from './OcrToolPanel';
import { SignatureToolPanel } from './SignatureToolPanel';
import {
  extractPageText,
  loadPdfDocument,
  renderPageThumbnailDataUrl,
  renderPdfPageToCanvas,
  searchPdfText,
  type PdfDocumentProxy,
} from '../utils/pdfViewerBridge';
import { formatBytes, formatCroatianDateTime } from '../utils/pdfTextLayout';

interface PdfViewerWorkspaceProps {
  document: LibraryDocument | null;
  openHistory: OpenHistoryEntry[];
  onSelectHistoryEntry: (entry: OpenHistoryEntry) => void;
  onClearHistory: () => void;
  onOpenFilePicker: () => void;
  onOpenMobileSidebar: () => void;
  onGoToCreator: () => void;
  onGoToConverter: () => void;
  onDownloadDocument: (doc: LibraryDocument) => void;
  onDropFiles: (files: FileList) => void;
  onWatermarkPdf: (
    doc: LibraryDocument,
    nextBytes: Uint8Array,
    saveAsCopy: boolean
  ) => Promise<void>;
  onSignPdf: (
    doc: LibraryDocument,
    nextBytes: Uint8Array,
    saveAsCopy: boolean
  ) => Promise<void>;
  onSaveOcrPdf: (doc: LibraryDocument, nextBytes: Uint8Array) => Promise<void>;
}

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 0.25;
const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];

export function PdfViewerWorkspace({
  document: activeDoc,
  openHistory,
  onSelectHistoryEntry,
  onClearHistory,
  onOpenFilePicker,
  onOpenMobileSidebar,
  onGoToCreator,
  onGoToConverter,
  onDownloadDocument,
  onDropFiles,
  onWatermarkPdf,
  onSignPdf,
  onSaveOcrPdf,
}: PdfViewerWorkspaceProps) {
  const [pdfProxy, setPdfProxy] = useState<PdfDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.1);
  const [rotation, setRotation] = useState(0);
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [showWatermarkPanel, setShowWatermarkPanel] = useState(false);
  const [showSignaturePanel, setShowSignaturePanel] = useState(false);
  const [showOcrPanel, setShowOcrPanel] = useState(false);
  const [ocrLanguage, setOcrLanguage] = useState<OcrLanguage>('hrv+eng');
  const [ocrScope, setOcrScope] = useState<'current' | 'all'>('current');
  const [isRunningOcr, setIsRunningOcr] = useState(false);
  const [ocrProgressPercent, setOcrProgressPercent] = useState(0);
  const [ocrStatusLabel, setOcrStatusLabel] = useState('');
  const [ocrTextsByDoc, setOcrTextsByDoc] = useState<Record<string, Record<number, string>>>({});
  const [ocrConfidenceByDoc, setOcrConfidenceByDoc] = useState<
    Record<string, Record<number, number>>
  >({});
  const [isSavingSearchablePdf, setIsSavingSearchablePdf] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const [signatureDraft, setSignatureDraft] = useState<SignatureDraft | null>(null);
  const [signatureTargetPage, setSignatureTargetPage] = useState(1);
  const [signatureNormX, setSignatureNormX] = useState(0.62);
  const [signatureNormY, setSignatureNormY] = useState(0.82);
  const [signatureNormWidth, setSignatureNormWidth] = useState(0.26);
  const [signatureSaveAsCopy, setSignatureSaveAsCopy] = useState(true);
  const [isApplyingSignature, setIsApplyingSignature] = useState(false);
  const [signatureError, setSignatureError] = useState<string | null>(null);

  const [watermarkText, setWatermarkText] = useState('POVJERLJIVO');
  const [watermarkOpacity, setWatermarkOpacity] = useState(25);
  const [watermarkPosition, setWatermarkPosition] =
    useState<WatermarkPosition>('center-diagonal');
  const [watermarkFontSize, setWatermarkFontSize] = useState(44);
  const [watermarkColor, setWatermarkColor] = useState<WatermarkColor>('red');
  const [watermarkScope, setWatermarkScope] = useState<'all' | 'current'>('all');
  const [watermarkSaveAsCopy, setWatermarkSaveAsCopy] = useState(true);
  const [isApplyingWatermark, setIsApplyingWatermark] = useState(false);
  const [watermarkError, setWatermarkError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const placementBoxRef = useRef<HTMLDivElement | null>(null);
  const sigDragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadedProxy: PdfDocumentProxy | null = null;

    if (!activeDoc) {
      setPdfProxy(null);
      setNumPages(0);
      setCurrentPage(1);
      setThumbnails({});
      setLoadError(null);
      setSearchMatches([]);
      setHasSearched(false);
      return;
    }

    setIsLoadingDoc(true);
    setLoadError(null);
    setThumbnails({});
    setSearchMatches([]);
    setActiveMatchIndex(0);
    setHasSearched(false);
    setRotation(0);
    setCurrentPage(1);
    setPageInput('1');

    loadPdfDocument(activeDoc.bytes)
      .then(async (proxy) => {
        if (cancelled) {
          void proxy.cleanup();
          return;
        }
        loadedProxy = proxy;
        if (stageRef.current && stageRef.current.clientWidth < 680) {
          try {
            const firstPage = await proxy.getPage(1);
            const vp = firstPage.getViewport({ scale: 1 });
            const avail = Math.max(260, stageRef.current.clientWidth - 32);
            const fitScale = Number(Math.max(0.45, Math.min(1.1, avail / vp.width)).toFixed(2));
            if (!cancelled) setScale(fitScale);
          } catch {
            // Keep default scale if measurement fails
          }
        }
        if (cancelled) return;
        setPdfProxy(proxy);
        setNumPages(proxy.numPages);
        setIsLoadingDoc(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'Nije moguće otvoriti PDF dokument.'
        );
        setIsLoadingDoc(false);
      });

    return () => {
      cancelled = true;
      if (loadedProxy) {
        void loadedProxy.cleanup();
      }
    };
  }, [activeDoc]);

  useEffect(() => {
    let cancelled = false;
    if (!pdfProxy || !canvasRef.current) return;

    renderPdfPageToCanvas(pdfProxy, currentPage, canvasRef.current, scale, rotation).catch(
      (err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Greška pri iscrtavanju stranice.');
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [pdfProxy, currentPage, scale, rotation]);

  useEffect(() => {
    let cancelled = false;
    if (!pdfProxy || !showThumbnails) return;

    const loadThumbs = async () => {
      const limit = Math.min(pdfProxy.numPages, 24);
      for (let p = 1; p <= limit; p++) {
        if (cancelled) break;
        const url = await renderPageThumbnailDataUrl(pdfProxy, p, 108, rotation);
        if (!cancelled && url) {
          setThumbnails((prev) => ({ ...prev, [p]: url }));
        }
      }
    };

    loadThumbs();
    return () => {
      cancelled = true;
    };
  }, [pdfProxy, showThumbnails, rotation]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const zoomIn = () => {
    setScale((prev) => Math.min(MAX_ZOOM, Number((prev + ZOOM_STEP).toFixed(2))));
  };

  const zoomOut = () => {
    setScale((prev) => Math.max(MIN_ZOOM, Number((prev - ZOOM_STEP).toFixed(2))));
  };

  const resetZoom = () => {
    setScale(1);
  };

  useEffect(() => {
    if (!pdfProxy) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pdfProxy]);

  const goToPage = (nextPage: number) => {
    if (numPages < 1) return;
    const clamped = Math.max(1, Math.min(numPages, nextPage));
    setCurrentPage(clamped);
  };

  const handleFitWidth = async () => {
    if (!pdfProxy || !stageRef.current) return;
    const page = await pdfProxy.getPage(currentPage);
    const baseViewport = page.getViewport({ scale: 1, rotation });
    const available = Math.max(280, stageRef.current.clientWidth - 64);
    const nextScale = Number((available / baseViewport.width).toFixed(2));
    setScale(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale)));
  };

  const handleFitPage = async () => {
    if (!pdfProxy || !stageRef.current) return;
    const page = await pdfProxy.getPage(currentPage);
    const baseViewport = page.getViewport({ scale: 1, rotation });
    const availWidth = Math.max(280, stageRef.current.clientWidth - 64);
    const availHeight = Math.max(280, stageRef.current.clientHeight - 64);
    const nextScale = Number(
      Math.min(availWidth / baseViewport.width, availHeight / baseViewport.height).toFixed(2)
    );
    setScale(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale)));
  };

  const activeOcrTexts = activeDoc ? ocrTextsByDoc[activeDoc.id] ?? {} : {};
  const activeOcrConfidence = activeDoc ? ocrConfidenceByDoc[activeDoc.id] ?? {} : {};

  const handleRunSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pdfProxy || isLoadingDoc || !searchQuery.trim()) {
      setSearchMatches([]);
      setHasSearched(false);
      setActiveMatchIndex(0);
      return;
    }
    setIsSearching(true);
    try {
      const results = await searchPdfText(pdfProxy, searchQuery, activeOcrTexts);
      setSearchMatches(results);
      setHasSearched(true);
      setActiveMatchIndex(0);
      if (results.length > 0) {
        goToPage(results[0].pageNumber);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const goToMatch = (nextIdx: number) => {
    if (searchMatches.length === 0) return;
    const wrapped = (nextIdx + searchMatches.length) % searchMatches.length;
    setActiveMatchIndex(wrapped);
    goToPage(searchMatches[wrapped].pageNumber);
  };

  const renderHighlightedSnippet = (snippet: string, query: string) => {
    const q = query.trim();
    if (!q) return snippet;
    const lowerSnippet = snippet.toLowerCase();
    const lowerQ = q.toLowerCase();
    const parts: Array<{ text: string; hit: boolean }> = [];
    let cursor = 0;
    let foundIdx = lowerSnippet.indexOf(lowerQ, cursor);

    while (foundIdx !== -1) {
      if (foundIdx > cursor) {
        parts.push({ text: snippet.slice(cursor, foundIdx), hit: false });
      }
      parts.push({ text: snippet.slice(foundIdx, foundIdx + q.length), hit: true });
      cursor = foundIdx + q.length;
      foundIdx = lowerSnippet.indexOf(lowerQ, cursor);
    }
    if (cursor < snippet.length) {
      parts.push({ text: snippet.slice(cursor), hit: false });
    }

    return parts.map((part, idx) =>
      part.hit ? (
        <mark
          key={idx}
          className="bg-amber-200 dark:bg-amber-800/80 text-slate-950 dark:text-white rounded-xs px-0.5"
        >
          {part.text}
        </mark>
      ) : (
        <span key={idx}>{part.text}</span>
      )
    );
  };

  const handleCopyPageText = async () => {
    if (!pdfProxy) return;
    try {
      const nativeText = await extractPageText(pdfProxy, currentPage);
      const ocrText = (activeOcrTexts[currentPage] ?? '').trim();
      const useOcrText = Boolean(ocrText) && (!nativeText || ocrText.length > nativeText.length);
      const textToCopy = useOcrText ? ocrText : nativeText;
      if (!textToCopy) {
        setNotice(
          'Ova stranica ne sadrži tekst. Pokrenite OCR u alatnoj traci za prepoznavanje.'
        );
        return;
      }
      await navigator.clipboard.writeText(textToCopy);
      setNotice(
        useOcrText
          ? `OCR tekst stranice ${currentPage} kopiran u međuspremnik.`
          : `Tekst stranice ${currentPage} kopiran u međuspremnik.`
      );
    } catch {
      setNotice('Kopiranje nije uspjelo u ovom pregledniku.');
    }
  };

  const handleStartOcr = async () => {
    if (!pdfProxy || !activeDoc || isRunningOcr) return;
    const docId = activeDoc.id;
    const pageNumbers =
      ocrScope === 'all'
        ? Array.from({ length: numPages }, (_, idx) => idx + 1)
        : [currentPage];

    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setOcrError(null);
    setIsRunningOcr(true);
    setOcrProgressPercent(0);
    setOcrStatusLabel('Pokrećem OCR...');

    try {
      const results = await runPdfOcr(
        pdfProxy,
        pageNumbers,
        ocrLanguage,
        rotation,
        (update) => {
          setOcrProgressPercent(update.progressPercent);
          setOcrStatusLabel(`${update.statusLabel} (str. ${update.pageNumber})`);
        },
        controller.signal
      );

      const nextDocMap = { ...(ocrTextsByDoc[docId] ?? {}) };
      for (const r of results) {
        nextDocMap[r.pageNumber] = r.text;
      }

      setOcrTextsByDoc((prev) => ({
        ...prev,
        [docId]: { ...(prev[docId] ?? {}), ...nextDocMap },
      }));
      setOcrConfidenceByDoc((prev) => {
        const nextConfMap = { ...(prev[docId] ?? {}) };
        for (const r of results) {
          nextConfMap[r.pageNumber] = r.confidence;
        }
        return { ...prev, [docId]: nextConfMap };
      });

      if (hasSearched && searchQuery.trim()) {
        const refreshedMatches = await searchPdfText(pdfProxy, searchQuery, nextDocMap);
        setSearchMatches(refreshedMatches);
        setActiveMatchIndex(0);
      }

      const nonEmptyPages = results.filter((r) => r.text.length > 0).length;
      setNotice(
        nonEmptyPages > 0
          ? `OCR dovršen (${nonEmptyPages} str.) — sada možete pretraživati i kopirati tekst.`
          : 'OCR nije pronašao čitljiv tekst na odabranim stranicama.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OCR obrada nije uspjela.';
      if (msg.includes('prekinuta')) {
        setNotice('OCR obrada prekinuta.');
      } else {
        setOcrError(msg);
      }
    } finally {
      ocrAbortRef.current = null;
      setIsRunningOcr(false);
    }
  };

  const handleSaveSearchableOcrPdf = async () => {
    if (!activeDoc || isSavingSearchablePdf) return;
    setOcrError(null);
    setIsSavingSearchablePdf(true);
    try {
      const nextBytes = await embedOcrTextLayerToPdf(activeDoc.bytes, activeOcrTexts);
      await onSaveOcrPdf(activeDoc, nextBytes);
      setShowOcrPanel(false);
      setNotice('Pretraživi PDF s OCR slojem spremljen u biblioteku.');
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : 'Spremanje pretraživog PDF-a nije uspjelo.'
      );
    } finally {
      setIsSavingSearchablePdf(false);
    }
  };

  const handleExportPagePng = () => {
    if (!canvasRef.current || !activeDoc) return;
    const link = window.document.createElement('a');
    const baseName = activeDoc.name.replace(/\.pdf$/i, '');
    link.download = `${baseName}_str_${currentPage}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
    setNotice(`Stranica ${currentPage} spremljena kao PNG.`);
  };

  const handlePrintPdf = async () => {
    if (!pdfProxy || !activeDoc || isPrinting) return;
    setIsPrinting(true);
    try {
      const pageImages: string[] = [];
      for (let p = 1; p <= pdfProxy.numPages; p++) {
        const page = await pdfProxy.getPage(p);
        const viewport = page.getViewport({ scale: 2, rotation });
        const printCanvas = window.document.createElement('canvas');
        printCanvas.width = Math.max(1, Math.floor(viewport.width));
        printCanvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = printCanvas.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvas: printCanvas, canvasContext: ctx, viewport }).promise;
        pageImages.push(printCanvas.toDataURL('image/png'));
      }

      if (printFrameRef.current) {
        printFrameRef.current.remove();
        printFrameRef.current = null;
      }

      const iframe = window.document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      window.document.body.appendChild(iframe);
      printFrameRef.current = iframe;

      const printDoc = iframe.contentDocument;
      if (!printDoc || !iframe.contentWindow) {
        throw new Error('Preglednik nije dopustio okvir za ispis.');
      }

      const safeTitle = activeDoc.name.replace(/[<>&"]/g, '');
      const pagesHtml = pageImages
        .map((src, idx) => `<div class="page"><img src="${src}" alt="Stranica ${idx + 1}" /></div>`)
        .join('');

      printDoc.open();
      printDoc.write(`<!doctype html><html><head><title>${safeTitle}</title><style>
        @page { margin: 0; }
        html, body { margin: 0; padding: 0; background: #fff; }
        .page { page-break-after: always; display: flex; justify-content: center; align-items: flex-start; }
        .page:last-child { page-break-after: auto; }
        img { display: block; width: 100%; height: auto; }
      </style></head><body>${pagesHtml}</body></html>`);
      printDoc.close();

      const imgs = Array.from(printDoc.images);
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.onload = () => resolve();
                img.onerror = () => resolve();
              })
        )
      );

      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setNotice(`Pripremljeno za ispis (${pdfProxy.numPages} str.).`);
    } catch {
      try {
        window.print();
      } catch {
        setNotice('Ispis nije podržan u ovom prikazu. Preuzmite PDF pa ga ispišite.');
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const handleApplyWatermark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || isApplyingWatermark) return;
    const trimmed = watermarkText.trim();
    if (!trimmed) {
      setWatermarkError('Unesite tekst vodenog žiga.');
      return;
    }

    setWatermarkError(null);
    setIsApplyingWatermark(true);
    try {
      const nextBytes = await addWatermarkToPdf(activeDoc.bytes, {
        text: trimmed,
        opacity: watermarkOpacity / 100,
        position: watermarkPosition,
        fontSize: watermarkFontSize,
        color: watermarkColor,
        applyTo: watermarkScope,
        currentPageNumber: currentPage,
      });
      await onWatermarkPdf(activeDoc, nextBytes, watermarkSaveAsCopy);
      setShowWatermarkPanel(false);
      setNotice(
        watermarkSaveAsCopy
          ? 'Vodeni žig dodan u novu kopiju dokumenta.'
          : 'Vodeni žig primijenjen na trenutni dokument.'
      );
    } catch (err) {
      setWatermarkError(
        err instanceof Error ? err.message : 'Dodavanje vodenog žiga nije uspjelo.'
      );
    } finally {
      setIsApplyingWatermark(false);
    }
  };

  const handleApplySignature = async () => {
    if (!activeDoc || !signatureDraft || isApplyingSignature) return;
    setSignatureError(null);
    setIsApplyingSignature(true);
    try {
      const nextBytes = await addSignatureToPdf(activeDoc.bytes, {
        imageBytes: signatureDraft.bytes,
        mimeType: signatureDraft.mimeType,
        name: signatureDraft.name,
        pageNumber: signatureTargetPage,
        normX: signatureNormX,
        normY: signatureNormY,
        normWidth: signatureNormWidth,
        aspectRatio: signatureDraft.aspectRatio,
      });
      await onSignPdf(activeDoc, nextBytes, signatureSaveAsCopy);
      setShowSignaturePanel(false);
      setNotice(
        signatureSaveAsCopy
          ? `Potpis ugrađen na ${signatureTargetPage}. stranicu u novoj kopiji.`
          : `Potpis ugrađen na ${signatureTargetPage}. stranicu dokumenta.`
      );
    } catch (err) {
      setSignatureError(
        err instanceof Error ? err.message : 'Ugradnja potpisa nije uspjela.'
      );
    } finally {
      setIsApplyingSignature(false);
    }
  };

  const handleQuickSignaturePosition = (preset: 'bottom-left' | 'center' | 'bottom-right') => {
    if (preset === 'bottom-left') {
      setSignatureNormX(0.08);
      setSignatureNormY(0.82);
    } else if (preset === 'center') {
      setSignatureNormX(Math.max(0, (1 - signatureNormWidth) / 2));
      setSignatureNormY(0.45);
    } else {
      setSignatureNormX(Math.max(0.05, 1 - signatureNormWidth - 0.08));
      setSignatureNormY(0.82);
    }
    window.requestAnimationFrame(() => {
      placementBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const updateSignaturePositionFromClientPoint = (
    clientX: number,
    clientY: number,
    useDragOffset: boolean
  ) => {
    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const offset = useDragOffset ? sigDragOffsetRef.current : null;
    const rawNormX = offset
      ? (clientX - rect.left - offset.dx) / rect.width
      : (clientX - rect.left) / rect.width - signatureNormWidth / 2;
    const estNormHeight = signatureDraft
      ? (signatureNormWidth * (rect.width / rect.height)) / Math.max(0.2, signatureDraft.aspectRatio)
      : 0.08;
    const rawNormY = offset
      ? (clientY - rect.top - offset.dy) / rect.height
      : (clientY - rect.top) / rect.height - estNormHeight / 2;

    setSignatureNormX(Math.max(0, Math.min(1 - signatureNormWidth, rawNormX)));
    setSignatureNormY(Math.max(0, Math.min(Math.max(0.05, 1 - estNormHeight), rawNormY)));
  };

  return (
    <div
      className="flex-1 min-w-0 h-full flex flex-col relative"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Reader Toolbar */}
      <div className="min-h-12 px-3 lg:px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Otvori biblioteku dokumenata"
            className="lg:hidden p-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <PanelLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          {activeDoc && (
            <>
              <button
                type="button"
                onClick={() => setShowThumbnails((prev) => !prev)}
                aria-label="Prikaži ili sakrij minijature stranica"
                aria-pressed={showThumbnails}
                className={`p-2 rounded-md transition-colors ${
                  showThumbnails
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="min-w-0 hidden sm:block">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[170px]">
                  {activeDoc.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {numPages || activeDoc.pageCount} str. · {formatBytes(activeDoc.sizeBytes)}
                </p>
              </div>
            </>
          )}
        </div>

        {activeDoc && numPages > 0 && (
          <>
            {/* Page Navigation + Zoom */}
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Prethodna stranica"
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number.parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) goToPage(parsed);
                }}
                className="flex items-center gap-1 text-xs font-mono tabular-nums whitespace-nowrap shrink-0"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = Number.parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed)) goToPage(parsed);
                    else setPageInput(String(currentPage));
                  }}
                  aria-label="Broj trenutne stranice"
                  className="w-9 text-center py-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
                <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  / {numPages}
                </span>
              </form>

              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                aria-label="Sljedeća stranica"
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" aria-hidden="true" />

              <button
                type="button"
                onClick={zoomOut}
                disabled={scale <= MIN_ZOOM}
                title="Smanji prikaz (Ctrl + -)"
                aria-label="Smanji prikaz"
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>

              <select
                aria-label="Razina uvećanja"
                value={ZOOM_PRESETS.includes(scale) ? String(scale) : 'custom'}
                onChange={(e) => {
                  if (e.target.value === 'fit-width') {
                    void handleFitWidth();
                  } else if (e.target.value === 'fit-page') {
                    void handleFitPage();
                  } else if (e.target.value !== 'custom') {
                    setScale(Number(e.target.value));
                  }
                }}
                className="px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
              >
                {!ZOOM_PRESETS.includes(scale) && (
                  <option value="custom">{Math.round(scale * 100)}%</option>
                )}
                {ZOOM_PRESETS.map((z) => (
                  <option key={z} value={String(z)}>
                    {Math.round(z * 100)}%
                  </option>
                ))}
                <option value="fit-width">Prilagodi širini</option>
                <option value="fit-page">Prilagodi stranici</option>
              </select>

              <button
                type="button"
                onClick={zoomIn}
                disabled={scale >= MAX_ZOOM}
                title="Povećaj prikaz (Ctrl + +)"
                aria-label="Povećaj prikaz"
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 270) % 360)}
                title="Rotiraj 90° ulijevo"
                aria-label="Rotiraj stranicu 90 stupnjeva ulijevo"
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotiraj 90° udesno"
                aria-label="Rotiraj stranicu 90 stupnjeva udesno"
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCw className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Utility Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const opening = !showOcrPanel;
                  setShowOcrPanel(opening);
                  if (opening) {
                    setShowSignaturePanel(false);
                    setShowWatermarkPanel(false);
                    setShowHistoryPanel(false);
                  }
                }}
                aria-label="OCR prepoznavanje teksta na skeniranim stranicama"
                aria-expanded={showOcrPanel}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  showOcrPanel
                    ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ScanText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>OCR</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const opening = !showSignaturePanel;
                  setShowSignaturePanel(opening);
                  if (opening) {
                    setSignatureTargetPage(currentPage);
                    setShowWatermarkPanel(false);
                    setShowHistoryPanel(false);
                    setShowOcrPanel(false);
                  }
                }}
                aria-label="Dodaj potpis na PDF dokument"
                aria-expanded={showSignaturePanel}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  showSignaturePanel
                    ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Potpis</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWatermarkPanel((prev) => !prev);
                  setShowHistoryPanel(false);
                  setShowSignaturePanel(false);
                  setShowOcrPanel(false);
                }}
                aria-label="Dodaj vodeni žig na PDF stranice"
                aria-expanded={showWatermarkPanel}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  showWatermarkPanel
                    ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Stamp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Vodeni žig</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowHistoryPanel((prev) => !prev);
                  setShowWatermarkPanel(false);
                  setShowSignaturePanel(false);
                  setShowOcrPanel(false);
                }}
                aria-label="Povijest otvaranja PDF dokumenata"
                aria-expanded={showHistoryPanel}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  showHistoryPanel
                    ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Povijest ({openHistory.length})</span>
              </button>

              <button
                type="button"
                onClick={handleCopyPageText}
                title="Kopiraj tekst trenutne stranice"
                aria-label="Kopiraj tekst trenutne stranice"
                className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">Kopiraj tekst</span>
              </button>

              <button
                type="button"
                onClick={handleExportPagePng}
                title="Spremi trenutnu stranicu kao PNG sliku"
                aria-label="Spremi trenutnu stranicu kao PNG sliku"
                className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ImageDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">PNG</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={isPrinting}
                aria-label={`Ispiši ${activeDoc.name}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isPrinting ? 'Pripremam...' : 'Ispiši'}</span>
              </button>

              <button
                type="button"
                onClick={() => onDownloadDocument(activeDoc)}
                aria-label={`Preuzmi ${activeDoc.name}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Preuzmi</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Always-Accessible In-Document Text Search Bar */}
      {activeDoc && numPages > 0 && (
        <div
          aria-label="Traka za pretraživanje teksta"
          className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 px-3 lg:px-4 py-2 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <form onSubmit={handleRunSearch} className="flex flex-1 min-w-[240px] max-w-2xl items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) {
                      setSearchMatches([]);
                      setHasSearched(false);
                    }
                  }}
                  placeholder="Pretraži tekst u ovom PDF dokumentu (Ctrl+F)..."
                  aria-label="Pojam za pretragu unutar PDF dokumenta"
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchMatches([]);
                      setHasSearched(false);
                      setActiveMatchIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Očisti pretragu"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={isSearching || isLoadingDoc || !searchQuery.trim()}
                className="px-3 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none"
              >
                {isSearching ? 'Tražim...' : 'Pronađi'}
              </button>
            </form>

            {searchMatches.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                <span className="text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Str. {activeMatchIndex + 1} / {searchMatches.length} (
                  {searchMatches.reduce((acc, m) => acc + m.matchCount, 0)}×)
                </span>
                <button
                  type="button"
                  onClick={() => goToMatch(activeMatchIndex - 1)}
                  aria-label="Prethodni rezultat pretrage"
                  className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => goToMatch(activeMatchIndex + 1)}
                  aria-label="Sljedeći rezultat pretrage"
                  className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {searchMatches.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {searchMatches.map((m, idx) => (
                <button
                  key={m.pageNumber}
                  type="button"
                  onClick={() => {
                    setActiveMatchIndex(idx);
                    goToPage(m.pageNumber);
                  }}
                  className={`text-left px-2.5 py-1.5 rounded border text-xs transition-colors max-w-xs ${
                    currentPage === m.pageNumber
                      ? 'bg-white dark:bg-slate-800 border-red-600 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <span className="font-semibold tabular-nums">
                    Str. {m.pageNumber} ({m.matchCount}×){m.fromOcr ? ' · OCR' : ''}
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {renderHighlightedSnippet(m.snippet, searchQuery)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {hasSearched && searchQuery.trim() && !isSearching && searchMatches.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nema rezultata za pojam &ldquo;{searchQuery}&rdquo; u ovom dokumentu.
            </p>
          )}
        </div>
      )}

      {/* Opening History Panel inside PdfViewerWorkspace */}
      {showHistoryPanel && (
        <div
          aria-label="Povijest otvaranja"
          className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Povijest otvaranja dokumenata
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {openHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline"
                >
                  Očisti povijest
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHistoryPanel(false)}
                aria-label="Zatvori povijest otvaranja"
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {openHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Povijest otvaranja je prazna.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
              {openHistory.slice(0, 12).map((entry) => {
                const isCurrent = activeDoc?.id === entry.docId;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      onSelectHistoryEntry(entry);
                      setShowHistoryPanel(false);
                    }}
                    className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                      isCurrent
                        ? 'border-red-600 bg-red-50/50 dark:bg-red-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {entry.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      {entry.pageCount} str. · {formatCroatianDateTime(entry.openedAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Watermark Tool Panel inside PdfViewerWorkspace */}
      {showWatermarkPanel && activeDoc && (
        <form
          onSubmit={handleApplyWatermark}
          aria-label="Alat za vodeni žig"
          className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Stamp className="w-4 h-4 text-red-700 dark:text-red-400" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Dodaj tekstualni vodeni žig na PDF
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowWatermarkPanel(false)}
              aria-label="Zatvori alat za vodeni žig"
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {watermarkError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {watermarkError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label
                htmlFor="watermark-text"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Tekst vodenog žiga
              </label>
              <input
                id="watermark-text"
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="npr. POVJERLJIVO, NACRT..."
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label
                htmlFor="watermark-position"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Pozicija žiga
              </label>
              <select
                id="watermark-position"
                value={watermarkPosition}
                onChange={(e) => setWatermarkPosition(e.target.value as WatermarkPosition)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                <option value="center-diagonal">Dijagonalno (sredina)</option>
                <option value="center-horizontal">Vodoravno (sredina)</option>
                <option value="top-left">Gore lijevo</option>
                <option value="top-right">Gore desno</option>
                <option value="bottom-left">Dolje lijevo</option>
                <option value="bottom-right">Dolje desno</option>
                <option value="tile">Ponavljanje (mreža)</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                <label htmlFor="watermark-opacity">Prozirnost</label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {watermarkOpacity}%
                </span>
              </div>
              <input
                id="watermark-opacity"
                type="range"
                min={10}
                max={90}
                step={5}
                value={watermarkOpacity}
                onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                className="w-full accent-red-700 dark:accent-red-500 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="watermark-size"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Veličina
                </label>
                <select
                  id="watermark-size"
                  value={watermarkFontSize}
                  onChange={(e) => setWatermarkFontSize(Number(e.target.value))}
                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                >
                  <option value={24}>24 pt</option>
                  <option value={32}>32 pt</option>
                  <option value={44}>44 pt</option>
                  <option value={56}>56 pt</option>
                  <option value={72}>72 pt</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="watermark-color"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Boja
                </label>
                <select
                  id="watermark-color"
                  value={watermarkColor}
                  onChange={(e) => setWatermarkColor(e.target.value as WatermarkColor)}
                  className="w-full px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                >
                  <option value="red">Crvena</option>
                  <option value="gray">Siva</option>
                  <option value="blue">Plava</option>
                  <option value="black">Tamna</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="watermark-scope"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Stranice
              </label>
              <select
                id="watermark-scope"
                value={watermarkScope}
                onChange={(e) => setWatermarkScope(e.target.value as 'all' | 'current')}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                <option value="all">Sve stranice ({numPages})</option>
                <option value="current">Samo {currentPage}. stranica</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={watermarkSaveAsCopy}
                onChange={(e) => setWatermarkSaveAsCopy(e.target.checked)}
                className="rounded border-slate-300 text-red-700 focus:ring-red-600"
              />
              <span>Spremi kao novu kopiju (zadrži izvorni dokument)</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowWatermarkPanel(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Odustani
              </button>
              <button
                type="submit"
                disabled={isApplyingWatermark || !watermarkText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-red-700 hover:bg-red-800 text-white transition-colors disabled:opacity-45 disabled:pointer-events-none"
              >
                <Stamp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isApplyingWatermark ? 'Dodajem žig...' : 'Primijeni vodeni žig'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Signature Tool Panel inside PdfViewerWorkspace */}
      {showSignaturePanel && activeDoc && numPages > 0 && (
        <SignatureToolPanel
          numPages={numPages}
          targetPage={signatureTargetPage}
          normWidth={signatureNormWidth}
          signature={signatureDraft}
          saveAsCopy={signatureSaveAsCopy}
          isApplying={isApplyingSignature}
          error={signatureError}
          onSelectTargetPage={(pageNum) => {
            setSignatureTargetPage(pageNum);
            goToPage(pageNum);
          }}
          onChangeNormWidth={setSignatureNormWidth}
          onQuickPosition={handleQuickSignaturePosition}
          onSignatureChange={setSignatureDraft}
          onChangeSaveAsCopy={setSignatureSaveAsCopy}
          onApplySignature={handleApplySignature}
          onClose={() => setShowSignaturePanel(false)}
        />
      )}

      {/* OCR Tool Panel inside PdfViewerWorkspace */}
      {showOcrPanel && activeDoc && numPages > 0 && (
        <OcrToolPanel
          numPages={numPages}
          currentPage={currentPage}
          language={ocrLanguage}
          scope={ocrScope}
          isRunning={isRunningOcr}
          progressPercent={ocrProgressPercent}
          statusLabel={ocrStatusLabel}
          ocrTexts={activeOcrTexts}
          ocrConfidence={activeOcrConfidence}
          isSavingSearchablePdf={isSavingSearchablePdf}
          error={ocrError}
          onChangeLanguage={setOcrLanguage}
          onChangeScope={setOcrScope}
          onStartOcr={() => void handleStartOcr()}
          onCancelOcr={() => ocrAbortRef.current?.abort()}
          onCopyOcrText={() => void handleCopyPageText()}
          onSaveSearchablePdf={() => void handleSaveSearchableOcrPdf()}
          onClose={() => setShowOcrPanel(false)}
        />
      )}

      {/* Main Content Area */}
      {!activeDoc ? (
        <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
          <div className="max-w-md w-full text-center space-y-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <div className="w-12 h-12 mx-auto rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center">
              <FileUp className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
                Otvorite PDF ili stvorite novi dokument
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Povucite PDF, Word (.docx), sliku ili tekstualnu datoteku ovdje — sve ostaje
                isključivo u vašem pregledniku.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenFilePicker}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors"
              >
                <FileUp className="w-4 h-4" aria-hidden="true" />
                <span>Otvori datoteku</span>
              </button>
              <button
                type="button"
                onClick={onGoToConverter}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                <span>Pretvori u PDF</span>
              </button>
              <button
                type="button"
                onClick={onGoToCreator}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                <span>Napiši novi PDF</span>
              </button>
            </div>

            {openHistory.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-left space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nedavno otvoreno
                </p>
                <div className="space-y-1.5">
                  {openHistory.slice(0, 4).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onSelectHistoryEntry(entry)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {entry.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {entry.pageCount} str. · {formatCroatianDateTime(entry.openedAt)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex">
          {/* Thumbnails Strip */}
          {showThumbnails && numPages > 0 && (
            <div
              aria-label="Minijature stranica"
              className="hidden md:flex flex-col w-36 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/60 overflow-y-auto p-3 gap-3"
            >
              {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => {
                const isActive = pageNum === currentPage;
                const thumbSrc = thumbnails[pageNum];
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => goToPage(pageNum)}
                    aria-label={`Idi na stranicu ${pageNum}`}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-lg border transition-colors ${
                      isActive
                        ? 'border-red-600 bg-white dark:bg-slate-900'
                        : 'border-transparent hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="w-24 aspect-[1/1.41] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded overflow-hidden flex items-center justify-center">
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={`Stranica ${pageNum}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs font-mono text-slate-400 tabular-nums">
                          {pageNum}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isActive
                          ? 'font-semibold text-red-700 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {pageNum}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* PDF Canvas Stage */}
          <div
            ref={stageRef}
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                if (e.deltaY < 0) zoomIn();
                else if (e.deltaY > 0) zoomOut();
              }
            }}
            className="flex-1 overflow-auto bg-slate-200/70 dark:bg-slate-950 p-4 sm:p-8"
          >
            {loadError ? (
              <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-red-700 dark:text-red-400">
                  Greška pri čitanju dokumenta
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{loadError}</p>
              </div>
            ) : isLoadingDoc || !pdfProxy ? (
              <div className="w-[540px] max-w-full mx-auto aspect-[1/1.41] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded animate-pulse flex items-center justify-center">
                <span className="text-xs text-slate-500">Učitavam PDF...</span>
              </div>
            ) : (
              <div
                ref={pageContainerRef}
                onClick={(e) => {
                  if (!showSignaturePanel || !signatureDraft || currentPage !== signatureTargetPage) {
                    return;
                  }
                  updateSignaturePositionFromClientPoint(e.clientX, e.clientY, false);
                }}
                className={`relative mx-auto w-fit bg-white shadow-sm border border-slate-300/80 dark:border-slate-800 ${
                  showSignaturePanel && signatureDraft && currentPage === signatureTargetPage
                    ? 'cursor-crosshair'
                    : ''
                }`}
              >
                <canvas
                  ref={canvasRef}
                  data-testid="pdf-page-canvas"
                  data-page={currentPage}
                  data-total-pages={numPages}
                  data-scale={scale.toFixed(2)}
                  data-rotation={rotation}
                  className="block"
                />

                {showSignaturePanel && signatureDraft && currentPage === signatureTargetPage && (
                  <div
                    ref={placementBoxRef}
                    role="region"
                    aria-label="Pozicija potpisa na stranici"
                    data-testid="signature-placement-box"
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const boxRect = e.currentTarget.getBoundingClientRect();
                      sigDragOffsetRef.current = {
                        dx: e.clientX - boxRect.left,
                        dy: e.clientY - boxRect.top,
                      };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (!sigDragOffsetRef.current) return;
                      updateSignaturePositionFromClientPoint(e.clientX, e.clientY, true);
                    }}
                    onPointerUp={(e) => {
                      sigDragOffsetRef.current = null;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }}
                    style={{
                      left: `${signatureNormX * 100}%`,
                      top: `${signatureNormY * 100}%`,
                      width: `${signatureNormWidth * 100}%`,
                    }}
                    className="absolute z-10 border-2 border-dashed border-red-600 bg-red-50/20 rounded cursor-move touch-none select-none p-1"
                  >
                    <img
                      src={signatureDraft.dataUrl}
                      alt="Pregled pozicije potpisa"
                      draggable={false}
                      className="w-full h-auto block pointer-events-none"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle Toast Notice */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-30 px-4 py-2.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg shadow-lg"
        >
          {notice}
        </div>
      )}

      {/* Drag & Drop Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 z-20 bg-red-950/20 backdrop-blur-[1px] border-2 border-dashed border-red-600 flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-slate-900 px-6 py-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            Ispustite datoteku za otvaranje ili pretvaranje u PDF
          </div>
        </div>
      )}
    </div>
  );
}
