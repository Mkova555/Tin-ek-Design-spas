import { OEM, createWorker } from 'tesseract.js';
import type { OcrLanguage, OcrPageResult } from '../types/pdf';
import type { PdfDocumentProxy } from './pdfViewerBridge';

export interface OcrProgressUpdate {
  pageNumber: number;
  totalPages: number;
  statusLabel: string;
  progressPercent: number;
}

function translateTesseractStatus(status: string): string {
  if (status.includes('loading tesseract core')) return 'Učitavam OCR jezgru...';
  if (status.includes('initializing tesseract')) return 'Pokrećem OCR sustav...';
  if (status.includes('loading language traineddata')) return 'Preuzimam jezični paket...';
  if (status.includes('initializing api')) return 'Pripremam prepoznavanje...';
  if (status.includes('recognizing text')) return 'Prepoznajem tekst...';
  return 'Obrada slike stranice...';
}

async function renderPdfPageForOcr(
  pdfDoc: PdfDocumentProxy,
  pageNumber: number,
  rotation = 0
): Promise<HTMLCanvasElement> {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 2.2, rotation });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas kontekst nije dostupan za OCR.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  return canvas;
}

export async function runPdfOcr(
  pdfDoc: PdfDocumentProxy,
  pageNumbers: number[],
  language: OcrLanguage,
  rotation: number,
  onProgress: (update: OcrProgressUpdate) => void,
  signal?: AbortSignal
): Promise<OcrPageResult[]> {
  if (pageNumbers.length === 0) return [];

  let activePage = pageNumbers[0];
  let activeIndex = 0;

  const worker = await createWorker(language, OEM.LSTM_ONLY, {
    logger: (msg) => {
      if (signal?.aborted) return;
      const pct = Math.round(
        ((activeIndex + (typeof msg.progress === 'number' ? msg.progress : 0)) /
          pageNumbers.length) *
          100
      );
      onProgress({
        pageNumber: activePage,
        totalPages: pageNumbers.length,
        statusLabel: translateTesseractStatus(msg.status || ''),
        progressPercent: Math.max(0, Math.min(99, pct)),
      });
    },
  });

  const results: OcrPageResult[] = [];
  try {
    for (let i = 0; i < pageNumbers.length; i++) {
      if (signal?.aborted) {
        throw new Error('OCR obrada je prekinuta.');
      }
      activeIndex = i;
      activePage = pageNumbers[i];

      onProgress({
        pageNumber: activePage,
        totalPages: pageNumbers.length,
        statusLabel: `Pripremam stranicu ${activePage}...`,
        progressPercent: Math.round((i / pageNumbers.length) * 100),
      });

      const canvas = await renderPdfPageForOcr(pdfDoc, activePage, rotation);
      if (signal?.aborted) {
        throw new Error('OCR obrada je prekinuta.');
      }

      const { data } = await worker.recognize(canvas);
      const cleanText = data.text.replace(/\r\n/g, '\n').trim();
      results.push({
        pageNumber: activePage,
        text: cleanText,
        confidence: Math.round(data.confidence ?? 0),
      });
    }

    onProgress({
      pageNumber: activePage,
      totalPages: pageNumbers.length,
      statusLabel: 'OCR dovršen.',
      progressPercent: 100,
    });

    return results;
  } finally {
    await worker.terminate();
  }
}
