import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { SearchMatch } from '../types/pdf';
import { buildSearchMatchForPage } from './pdfTextLayout';

function resolveWorkerSrc(): string {
  if (typeof window !== 'undefined') {
    const b64 = (window as unknown as { __TINCEKOV_PDF_WORKER_B64__?: string })
      .__TINCEKOV_PDF_WORKER_B64__;
    if (b64) {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
    }
  }
  return pdfWorkerUrl;
}

pdfjsLib.GlobalWorkerOptions.workerSrc = resolveWorkerSrc();

export type PdfDocumentProxy = pdfjsLib.PDFDocumentProxy;

export async function loadPdfDocument(bytes: Uint8Array): Promise<PdfDocumentProxy> {
  // Always clone bytes so PDF.js worker transfer never detaches caller's Uint8Array
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    useWorkerFetch: false,
  });
  return loadingTask.promise;
}

export async function renderPdfPageToCanvas(
  pdfDoc: PdfDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
  rotation = 0
): Promise<{ width: number; height: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale, rotation });
  const outputScale = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
  canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas 2D kontekst nije dostupan.');
  }

  context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  context.clearRect(0, 0, viewport.width, viewport.height);

  await page.render({
    canvas,
    canvasContext: context,
    viewport,
  }).promise;

  return { width: viewport.width, height: viewport.height };
}

export async function renderPageThumbnailDataUrl(
  pdfDoc: PdfDocumentProxy,
  pageNumber: number,
  targetWidth = 112,
  rotation = 0
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1, rotation });
  const scale = targetWidth / baseViewport.width;
  const viewport = page.getViewport({ scale, rotation });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d');
  if (!context) return '';

  await page.render({
    canvas,
    canvasContext: context,
    viewport,
  }).promise;

  return canvas.toDataURL('image/png');
}

export async function extractPageText(
  pdfDoc: PdfDocumentProxy,
  pageNumber: number
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber);
  const content = await page.getTextContent();
  return content.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchPdfText(
  pdfDoc: PdfDocumentProxy,
  query: string,
  ocrTextsByPage: Record<number, string> = {}
): Promise<SearchMatch[]> {
  if (!query.trim()) return [];

  const matches: SearchMatch[] = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const nativeText = await extractPageText(pdfDoc, p);
    const nativeMatch = buildSearchMatchForPage(p, nativeText, query, false);
    if (nativeMatch) {
      matches.push(nativeMatch);
      continue;
    }

    const ocrText = (ocrTextsByPage[p] ?? '').replace(/\s+/g, ' ').trim();
    if (ocrText) {
      const ocrMatch = buildSearchMatchForPage(p, ocrText, query, true);
      if (ocrMatch) {
        matches.push(ocrMatch);
      }
    }
  }

  return matches;
}
