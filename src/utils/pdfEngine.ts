import fontkit from '@pdf-lib/fontkit';
import mammoth from 'mammoth';
import { PDFDocument, PDFFont, PDFPage, degrees, rgb } from 'pdf-lib';
import type {
  ContentBlock,
  ConvertibleKind,
  ImagePdfOptions,
  PdfCreationOptions,
  PdfFontStyle,
  SignaturePlacementOptions,
  WatermarkColor,
  WatermarkOptions,
} from '../types/pdf';
import {
  MARGIN_POINTS,
  computeSignaturePdfRect,
  computeWatermarkPlacements,
  formatCroatianDate,
  getPageDimensions,
  htmlToBlocks,
  markdownToBlocks,
  parseCsvRows,
  plainTextToBlocks,
  wrapTextLines,
} from './pdfTextLayout';

export interface FontBytesBundle {
  regular: Uint8Array;
  bold: Uint8Array;
  mono: Uint8Array;
}

export type FontLoader = (style: PdfFontStyle) => Promise<FontBytesBundle>;

const fontCache = new Map<string, Uint8Array>();

async function loadFontFile(fileName: string): Promise<Uint8Array> {
  const cached = fontCache.get(fileName);
  if (cached) return cached;

  if (typeof window !== 'undefined') {
    const embeddedMap = (
      window as unknown as { __TINCEKOV_EMBEDDED_FONTS__?: Record<string, string> }
    ).__TINCEKOV_EMBEDDED_FONTS__;
    const b64 = embeddedMap?.[fileName];
    if (b64) {
      const bin = atob(b64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        buf[i] = bin.charCodeAt(i);
      }
      fontCache.set(fileName, buf);
      return buf;
    }

    if (typeof fetch === 'function' && window.location.protocol !== 'file:') {
      const res = await fetch(`/fonts/${fileName}`);
      if (!res.ok) {
        throw new Error(`Nije moguće učitati font ${fileName} (${res.status}).`);
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      fontCache.set(fileName, buf);
      return buf;
    }
  }

  // Node.js fallback for deterministic unit tests
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const fullPath = path.resolve(process.cwd(), 'public', 'fonts', fileName);
  const buf = new Uint8Array(await fs.readFile(fullPath));
  fontCache.set(fileName, buf);
  return buf;
}

export const defaultFontLoader: FontLoader = async (style: PdfFontStyle) => {
  const mono = await loadFontFile('JetBrainsMono-Regular.ttf');
  if (style === 'serif') {
    const [regular, bold] = await Promise.all([
      loadFontFile('DejaVuSerif.ttf'),
      loadFontFile('DejaVuSerif-Bold.ttf'),
    ]);
    return { regular, bold, mono };
  }
  if (style === 'mono') {
    return { regular: mono, bold: mono, mono };
  }
  const [regular, bold] = await Promise.all([
    loadFontFile('DejaVuSans.ttf'),
    loadFontFile('DejaVuSans-Bold.ttf'),
  ]);
  return { regular, bold, mono };
};

interface RenderContext {
  pdfDoc: PDFDocument;
  page: PDFPage;
  pageWidth: number;
  pageHeight: number;
  margin: number;
  contentWidth: number;
  cursorY: number;
  regularFont: PDFFont;
  boldFont: PDFFont;
  monoFont: PDFFont;
  baseFontSize: number;
}

function addNewPage(ctx: RenderContext): void {
  ctx.page = ctx.pdfDoc.addPage([ctx.pageWidth, ctx.pageHeight]);
  ctx.cursorY = ctx.pageHeight - ctx.margin;
}

function ensureSpace(ctx: RenderContext, neededHeight: number): void {
  const bottomLimit = ctx.margin + 24;
  if (ctx.cursorY - neededHeight < bottomLimit) {
    addNewPage(ctx);
  }
}

function drawTextBlock(
  ctx: RenderContext,
  text: string,
  font: PDFFont,
  size: number,
  color = rgb(0.08, 0.1, 0.14),
  indent = 0,
  lineHeightMultiplier = 1.45
): void {
  const maxWidth = Math.max(80, ctx.contentWidth - indent);
  const lines = wrapTextLines(text, maxWidth, (s) => font.widthOfTextAtSize(s, size));
  const lineHeight = size * lineHeightMultiplier;

  for (const line of lines) {
    ensureSpace(ctx, lineHeight);
    if (line.length > 0) {
      ctx.page.drawText(line, {
        x: ctx.margin + indent,
        y: ctx.cursorY - size,
        size,
        font,
        color,
      });
    }
    ctx.cursorY -= lineHeight;
  }
}

function drawTableBlock(
  ctx: RenderContext,
  headers: string[],
  rows: string[][],
  font: PDFFont,
  boldFont: PDFFont,
  baseFontSize: number
): void {
  const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 1);
  const colWidth = ctx.contentWidth / colCount;
  const cellFontSize = Math.max(8.5, Math.min(10, baseFontSize - 1));
  const lineHeight = cellFontSize * 1.35;
  const cellPaddingX = 6;
  const cellPaddingY = 5;

  const renderRow = (cells: string[], isHeader: boolean, rowIndex: number) => {
    const cellFont = isHeader ? boldFont : font;
    const wrappedCells = Array.from({ length: colCount }, (_, idx) =>
      wrapTextLines(cells[idx] ?? '', Math.max(24, colWidth - cellPaddingX * 2), (s) =>
        cellFont.widthOfTextAtSize(s, cellFontSize)
      )
    );
    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowHeight = maxLines * lineHeight + cellPaddingY * 2;

    ensureSpace(ctx, rowHeight + 4);

    if (isHeader) {
      ctx.page.drawRectangle({
        x: ctx.margin,
        y: ctx.cursorY - rowHeight,
        width: ctx.contentWidth,
        height: rowHeight,
        color: rgb(0.11, 0.15, 0.22),
      });
    } else if (rowIndex % 2 === 1) {
      ctx.page.drawRectangle({
        x: ctx.margin,
        y: ctx.cursorY - rowHeight,
        width: ctx.contentWidth,
        height: rowHeight,
        color: rgb(0.96, 0.97, 0.98),
      });
    }

    // Subtle horizontal bottom border
    ctx.page.drawLine({
      start: { x: ctx.margin, y: ctx.cursorY - rowHeight },
      end: { x: ctx.margin + ctx.contentWidth, y: ctx.cursorY - rowHeight },
      thickness: 0.5,
      color: rgb(0.84, 0.87, 0.91),
    });

    for (let colIdx = 0; colIdx < colCount; colIdx++) {
      const lines = wrappedCells[colIdx];
      const cellX = ctx.margin + colIdx * colWidth + cellPaddingX;
      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const line = lines[lineIdx];
        if (!line) continue;
        ctx.page.drawText(line, {
          x: cellX,
          y: ctx.cursorY - cellPaddingY - cellFontSize - lineIdx * lineHeight + 2,
          size: cellFontSize,
          font: cellFont,
          color: isHeader ? rgb(1, 1, 1) : rgb(0.12, 0.15, 0.21),
        });
      }
    }

    ctx.cursorY -= rowHeight;
  };

  if (headers.length > 0) {
    renderRow(headers, true, 0);
  }
  rows.forEach((row, idx) => renderRow(row, false, idx));
  ctx.cursorY -= 10;
}

export async function createPdfFromBlocks(
  blocks: ContentBlock[],
  options: PdfCreationOptions,
  fontLoader: FontLoader = defaultFontLoader
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  if (options.title.trim()) {
    pdfDoc.setTitle(options.title.trim());
  }
  if (options.author?.trim()) {
    pdfDoc.setAuthor(options.author.trim());
  }
  pdfDoc.setCreator('Tinčekov-PDF');
  pdfDoc.setProducer('Tinčekov-PDF (Lokalni PDF generator)');

  const fonts = await fontLoader(options.fontStyle);
  const [regularFont, boldFont, monoFont] = await Promise.all([
    pdfDoc.embedFont(fonts.regular, { subset: true }),
    pdfDoc.embedFont(fonts.bold, { subset: true }),
    pdfDoc.embedFont(fonts.mono, { subset: true }),
  ]);

  const { width: pageWidth, height: pageHeight } = getPageDimensions(
    options.pageSize,
    options.orientation
  );
  const margin = MARGIN_POINTS[options.marginPreset];
  const contentWidth = pageWidth - margin * 2;

  const firstPage = pdfDoc.addPage([pageWidth, pageHeight]);
  const ctx: RenderContext = {
    pdfDoc,
    page: firstPage,
    pageWidth,
    pageHeight,
    margin,
    contentWidth,
    cursorY: pageHeight - margin,
    regularFont,
    boldFont,
    monoFont,
    baseFontSize: options.fontSize,
  };

  // Document header block
  const hasTitle = options.title.trim().length > 0;
  const metaParts: string[] = [];
  if (options.author?.trim()) metaParts.push(options.author.trim());
  if (options.includeHeaderDate) metaParts.push(formatCroatianDate(Date.now()));

  if (hasTitle || metaParts.length > 0) {
    if (hasTitle) {
      drawTextBlock(
        ctx,
        options.title.trim(),
        boldFont,
        Math.min(24, options.fontSize + 9),
        rgb(0.06, 0.09, 0.16),
        0,
        1.25
      );
      ctx.cursorY -= 4;
    }
    if (metaParts.length > 0) {
      drawTextBlock(
        ctx,
        metaParts.join('  ·  '),
        regularFont,
        9.5,
        rgb(0.39, 0.45, 0.55),
        0,
        1.3
      );
      ctx.cursorY -= 4;
    }
    ctx.page.drawLine({
      start: { x: margin, y: ctx.cursorY },
      end: { x: pageWidth - margin, y: ctx.cursorY },
      thickness: 0.75,
      color: rgb(0.85, 0.88, 0.92),
    });
    ctx.cursorY -= 16;
  }

  for (const block of blocks) {
    if (block.type === 'heading') {
      const headingSizes: Record<1 | 2 | 3, number> = {
        1: options.fontSize + 7,
        2: options.fontSize + 4,
        3: options.fontSize + 2,
      };
      ctx.cursorY -= 6;
      drawTextBlock(
        ctx,
        block.text,
        boldFont,
        headingSizes[block.level],
        rgb(0.06, 0.09, 0.16),
        0,
        1.3
      );
      ctx.cursorY -= 6;
    } else if (block.type === 'paragraph') {
      drawTextBlock(
        ctx,
        block.text,
        regularFont,
        options.fontSize,
        rgb(0.12, 0.16, 0.23),
        0,
        1.5
      );
      ctx.cursorY -= 8;
    } else if (block.type === 'list') {
      block.items.forEach((item, idx) => {
        const prefix = block.ordered ? `${idx + 1}.` : '•';
        const lineHeight = options.fontSize * 1.45;
        ensureSpace(ctx, lineHeight);
        ctx.page.drawText(prefix, {
          x: ctx.margin + 4,
          y: ctx.cursorY - options.fontSize,
          size: options.fontSize,
          font: boldFont,
          color: rgb(0.72, 0.11, 0.11),
        });
        drawTextBlock(
          ctx,
          item,
          regularFont,
          options.fontSize,
          rgb(0.12, 0.16, 0.23),
          18,
          1.45
        );
        ctx.cursorY -= 3;
      });
      ctx.cursorY -= 6;
    } else if (block.type === 'quote') {
      const quoteSize = Math.max(9.5, options.fontSize - 0.5);
      const quoteLines = wrapTextLines(
        block.text,
        ctx.contentWidth - 20,
        (s) => regularFont.widthOfTextAtSize(s, quoteSize)
      );
      const lineHeight = quoteSize * 1.45;
      const boxHeight = quoteLines.length * lineHeight + 12;
      ensureSpace(ctx, Math.min(boxHeight, 80));

      const startY = ctx.cursorY;
      drawTextBlock(
        ctx,
        block.text,
        regularFont,
        quoteSize,
        rgb(0.28, 0.33, 0.41),
        14,
        1.45
      );
      const endY = ctx.cursorY;
      // Subtle vertical line on the left inside the PDF quote block
      if (startY > endY) {
        ctx.page.drawLine({
          start: { x: ctx.margin + 4, y: startY - 2 },
          end: { x: ctx.margin + 4, y: endY + 4 },
          thickness: 1.5,
          color: rgb(0.75, 0.79, 0.85),
        });
      }
      ctx.cursorY -= 8;
    } else if (block.type === 'code') {
      const codeSize = Math.max(8.5, options.fontSize - 1.5);
      const lines = wrapTextLines(
        block.text,
        ctx.contentWidth - 20,
        (s) => monoFont.widthOfTextAtSize(s, codeSize)
      );
      const lineHeight = codeSize * 1.4;
      for (const line of lines) {
        ensureSpace(ctx, lineHeight + 6);
        ctx.page.drawRectangle({
          x: ctx.margin,
          y: ctx.cursorY - lineHeight - 2,
          width: ctx.contentWidth,
          height: lineHeight + 4,
          color: rgb(0.95, 0.96, 0.98),
        });
        if (line.length > 0) {
          ctx.page.drawText(line, {
            x: ctx.margin + 10,
            y: ctx.cursorY - codeSize - 2,
            size: codeSize,
            font: monoFont,
            color: rgb(0.15, 0.19, 0.27),
          });
        }
        ctx.cursorY -= lineHeight;
      }
      ctx.cursorY -= 10;
    } else if (block.type === 'table') {
      drawTableBlock(
        ctx,
        block.headers,
        block.rows,
        regularFont,
        boldFont,
        options.fontSize
      );
    } else if (block.type === 'hr') {
      ensureSpace(ctx, 16);
      ctx.cursorY -= 6;
      ctx.page.drawLine({
        start: { x: ctx.margin, y: ctx.cursorY },
        end: { x: ctx.pageWidth - ctx.margin, y: ctx.cursorY },
        thickness: 0.75,
        color: rgb(0.84, 0.87, 0.91),
      });
      ctx.cursorY -= 12;
    }
  }

  if (options.includePageNumbers) {
    const pages = pdfDoc.getPages();
    const total = pages.length;
    pages.forEach((page, idx) => {
      const label = `Stranica ${idx + 1} od ${total}`;
      const size = 9;
      const textWidth = regularFont.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: (pageWidth - textWidth) / 2,
        y: Math.max(18, margin * 0.45),
        size,
        font: regularFont,
        color: rgb(0.45, 0.51, 0.59),
      });
    });
  }

  return pdfDoc.save();
}

async function normalizeImageToPngOrJpg(
  bytes: Uint8Array,
  mimeType: string,
  name: string
): Promise<{ bytes: Uint8Array; kind: 'png' | 'jpg' }> {
  const lower = name.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (mime === 'image/png' || lower.endsWith('.png')) {
    return { bytes, kind: 'png' };
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg' || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return { bytes, kind: 'jpg' };
  }

  if (typeof document === 'undefined') {
    throw new Error(`Format slike ${name} zahtijeva preglednik za konverziju u PNG.`);
  }

  const blob = new Blob([bytes as unknown as BlobPart], { type: mimeType || 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Neuspjelo učitavanje slike ${name}.`));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) {
      throw new Error('Canvas 2D kontekst nije dostupan.');
    }
    ctx2d.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Neuspjela konverzija slike u PNG.'))), 'image/png');
    });
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), kind: 'png' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function createPdfFromImages(
  images: Array<{ bytes: Uint8Array; mimeType: string; name: string }>,
  options: ImagePdfOptions,
  fontLoader: FontLoader = defaultFontLoader
): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('Odaberite barem jednu sliku za pretvaranje u PDF.');
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('MojPDF Studio');

  let pageNumberFont: PDFFont | null = null;
  if (options.includePageNumbers && options.pageSize !== 'fit') {
    pdfDoc.registerFontkit(fontkit);
    const bundle = await fontLoader('sans');
    pageNumberFont = await pdfDoc.embedFont(bundle.regular, { subset: true });
  }

  const margin = MARGIN_POINTS[options.marginPreset];

  for (const imgItem of images) {
    const normalized = await normalizeImageToPngOrJpg(imgItem.bytes, imgItem.mimeType, imgItem.name);
    const embedded =
      normalized.kind === 'png'
        ? await pdfDoc.embedPng(normalized.bytes)
        : await pdfDoc.embedJpg(normalized.bytes);

    if (options.pageSize === 'fit') {
      const page = pdfDoc.addPage([embedded.width + margin * 2, embedded.height + margin * 2]);
      page.drawImage(embedded, {
        x: margin,
        y: margin,
        width: embedded.width,
        height: embedded.height,
      });
    } else {
      const { width: pageWidth, height: pageHeight } = getPageDimensions(
        options.pageSize,
        options.orientation
      );
      const page = pdfDoc.addPage([pageWidth, pageHeight]);
      const availWidth = pageWidth - margin * 2;
      const availHeight = pageHeight - margin * 2 - (options.includePageNumbers ? 16 : 0);
      const scale = Math.min(availWidth / embedded.width, availHeight / embedded.height);
      const drawWidth = embedded.width * scale;
      const drawHeight = embedded.height * scale;
      const x = (pageWidth - drawWidth) / 2;
      const y = (pageHeight - drawHeight) / 2 + (options.includePageNumbers ? 8 : 0);

      page.drawImage(embedded, {
        x,
        y,
        width: drawWidth,
        height: drawHeight,
      });
    }
  }

  if (pageNumberFont) {
    const pages = pdfDoc.getPages();
    const total = pages.length;
    pages.forEach((page, idx) => {
      const { width } = page.getSize();
      const label = `Stranica ${idx + 1} od ${total}`;
      const size = 9;
      const textWidth = pageNumberFont!.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: (width - textWidth) / 2,
        y: Math.max(16, margin * 0.4),
        size,
        font: pageNumberFont!,
        color: rgb(0.45, 0.51, 0.59),
      });
    });
  }

  return pdfDoc.save();
}

export async function convertFileBytesToPdf(
  item: { name: string; bytes: Uint8Array; mimeType?: string; kind: ConvertibleKind },
  options: PdfCreationOptions,
  fontLoader: FontLoader = defaultFontLoader
): Promise<Uint8Array> {
  if (item.kind === 'image') {
    return createPdfFromImages(
      [{ bytes: item.bytes, mimeType: item.mimeType ?? '', name: item.name }],
      {
        pageSize: options.pageSize,
        orientation: options.orientation,
        marginPreset: options.marginPreset,
        includePageNumbers: options.includePageNumbers,
      },
      fontLoader
    );
  }

  const decoder = new TextDecoder('utf-8');
  let blocks: ContentBlock[] = [];

  if (item.kind === 'docx') {
    const arrayBuffer = item.bytes.buffer.slice(
      item.bytes.byteOffset,
      item.bytes.byteOffset + item.bytes.byteLength
    ) as ArrayBuffer;
    const result = await mammoth.convertToHtml({ arrayBuffer });
    blocks = htmlToBlocks(result.value);
  } else if (item.kind === 'markdown') {
    const text = decoder.decode(item.bytes);
    blocks = markdownToBlocks(text);
  } else if (item.kind === 'html') {
    const html = decoder.decode(item.bytes);
    blocks = htmlToBlocks(html);
  } else if (item.kind === 'csv') {
    const csvText = decoder.decode(item.bytes);
    const rows = parseCsvRows(csvText);
    if (rows.length > 0) {
      const [headers, ...body] = rows;
      blocks = [{ type: 'table', headers, rows: body }];
    }
  } else if (item.kind === 'json') {
    const raw = decoder.decode(item.bytes);
    let formatted = raw;
    try {
      formatted = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      // Keep raw text if JSON is malformed
    }
    blocks = [{ type: 'code', text: formatted }];
  } else {
    const text = decoder.decode(item.bytes);
    blocks = plainTextToBlocks(text);
  }

  if (blocks.length === 0) {
    blocks = [{ type: 'paragraph', text: '(Prazna datoteka)' }];
  }

  return createPdfFromBlocks(blocks, options, fontLoader);
}

export async function mergePdfDocuments(
  inputs: Array<{ bytes: Uint8Array; pageIndices?: number[] }>
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (inputs.length === 0) {
    throw new Error('Odaberite barem jedan PDF dokument.');
  }

  const mergedPdf = await PDFDocument.create();
  mergedPdf.setCreator('MojPDF Studio');

  for (const input of inputs) {
    const srcDoc = await PDFDocument.load(input.bytes);
    const total = srcDoc.getPageCount();
    const indices =
      input.pageIndices && input.pageIndices.length > 0
        ? input.pageIndices
        : Array.from({ length: total }, (_, idx) => idx);

    const copiedPages = await mergedPdf.copyPages(srcDoc, indices);
    copiedPages.forEach((p) => mergedPdf.addPage(p));
  }

  const bytes = await mergedPdf.save();
  return { bytes, pageCount: mergedPdf.getPageCount() };
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

export async function createStarterGuidePdf(
  fontLoader: FontLoader = defaultFontLoader
): Promise<Uint8Array> {
  const blocks: ContentBlock[] = [
    {
      type: 'paragraph',
      text: 'Dobrodošli u Tinčekov-PDF — vaš osobni, potpuno lokalni alat za čitanje, stvaranje, pretvaranje i spajanje PDF dokumenata. Sve datoteke obrađuju se isključivo unutar vašeg preglednika i ne šalju se na vanjske poslužitelje.',
    },
    { type: 'heading', level: 2, text: '1. Što sve možete raditi u aplikaciji' },
    {
      type: 'list',
      ordered: false,
      items: [
        'Preglednik: Čitajte bilo koji PDF dokument uz brzu navigaciju po stranicama, minijature, rotaciju, zumiranje i pretragu teksta unutar dokumenta.',
        'Pretvarač u PDF: Pretvorite slike (PNG, JPG, WebP), Word dokumente (.docx), Markdown (.md), obične tekstualne datoteke (.txt), tablice (.csv), HTML i JSON u čiste PDF dokumente.',
        'PDF Kreator: Napišite ili zalijepite vlastiti tekst s podrškom za naslove, liste i tablice te jednim klikom generirajte gotov PDF.',
        'Spajanje i izdvajanje: Spojite više PDF datoteka u jednu cjelinu ili izdvojite samo željene stranice (npr. 1-3, 5).',
      ],
    },
    { type: 'heading', level: 2, text: '2. Podržani formati za pretvaranje' },
    {
      type: 'table',
      headers: ['Format', 'Ekstenzije', 'Način obrade'],
      rows: [
        ['Slike i skenovi', '.png, .jpg, .webp, .gif', 'Više slika u jedan višestranični PDF'],
        ['Word dokumenti', '.docx', 'Strukturirani prijenos naslova, odlomaka i tablica'],
        ['Tekst i bilješke', '.txt, .md, .html', 'Tipografski prijelom s punom podrškom za hrvatska slova'],
        ['Tablice i podaci', '.csv, .json', 'Automatsko oblikovanje tablica i koda'],
      ],
    },
    { type: 'heading', level: 2, text: '3. Provjera hrvatskih dijakritičkih znakova' },
    {
      type: 'quote',
      text: 'Čvrst čovjek šeta džunglom i đakovačkim poljem dok piše bilješke za svoj osobni PDF preglednik: Č, Ć, Ž, Š, Đ — č, ć, ž, š, đ.',
    },
    {
      type: 'paragraph',
      text: 'Svaki otvoreni, stvoreni ili pretvoreni PDF možete spremiti u svoju osobnu lokalnu biblioteku s lijeve strane ili odmah preuzeti na računalo.',
    },
  ];

  return createPdfFromBlocks(
    blocks,
    {
      title: 'Tinčekov-PDF — Osobni priručnik',
      author: 'Osobna biblioteka',
      pageSize: 'A4',
      orientation: 'portrait',
      marginPreset: 'standard',
      fontStyle: 'sans',
      fontSize: 11,
      includePageNumbers: true,
      includeHeaderDate: true,
    },
    fontLoader
  );
}

const WATERMARK_RGB: Record<WatermarkColor, ReturnType<typeof rgb>> = {
  gray: rgb(0.39, 0.45, 0.55),
  red: rgb(0.73, 0.11, 0.11),
  blue: rgb(0.11, 0.31, 0.65),
  black: rgb(0.08, 0.1, 0.14),
};

export async function addWatermarkToPdf(
  pdfBytes: Uint8Array,
  options: WatermarkOptions,
  fontLoader: FontLoader = defaultFontLoader
): Promise<Uint8Array> {
  const cleanText = options.text.trim();
  if (!cleanText) {
    throw new Error('Unesite tekst vodenog žiga.');
  }

  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const fonts = await fontLoader('sans');
  const watermarkFont = await pdfDoc.embedFont(fonts.bold, { subset: true });

  const opacity = Math.max(0.05, Math.min(1, options.opacity));
  const color = WATERMARK_RGB[options.color] ?? WATERMARK_RGB.gray;
  const pages = pdfDoc.getPages();
  const targetIndices =
    options.applyTo === 'current' && options.currentPageNumber
      ? [Math.max(0, Math.min(pages.length - 1, options.currentPageNumber - 1))]
      : pages.map((_, idx) => idx);

  for (const idx of targetIndices) {
    const page = pages[idx];
    if (!page) continue;
    const { width, height } = page.getSize();

    // Scale down font automatically if a single-line watermark would overflow narrow pages
    let fontSize = Math.max(12, Math.min(96, options.fontSize));
    if (options.position === 'tile') {
      fontSize = Math.min(fontSize, Math.max(16, Math.round(fontSize * 0.62)));
    }
    const maxLineSpan = options.position === 'tile' ? width * 0.42 : width * 0.88;
    let textWidth = watermarkFont.widthOfTextAtSize(cleanText, fontSize);
    if (textWidth > maxLineSpan && textWidth > 0) {
      fontSize = Math.max(11, Math.floor(fontSize * (maxLineSpan / textWidth)));
      textWidth = watermarkFont.widthOfTextAtSize(cleanText, fontSize);
    }

    const placements = computeWatermarkPlacements(
      options.position,
      width,
      height,
      textWidth,
      fontSize
    );

    for (const placement of placements) {
      page.drawText(cleanText, {
        x: placement.x,
        y: placement.y,
        size: fontSize,
        font: watermarkFont,
        color,
        opacity,
        rotate: degrees(placement.angleDeg),
      });
    }
  }

  return pdfDoc.save();
}

export async function addSignatureToPdf(
  pdfBytes: Uint8Array,
  options: SignaturePlacementOptions
): Promise<Uint8Array> {
  if (!options.imageBytes || options.imageBytes.byteLength === 0) {
    throw new Error('Najprije nacrtajte ili učitajte sliku potpisa.');
  }

  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    throw new Error('PDF dokument nema stranica za potpisivanje.');
  }

  const pageIdx = Math.max(0, Math.min(pages.length - 1, options.pageNumber - 1));
  const page = pages[pageIdx];
  const { width: pageWidth, height: pageHeight } = page.getSize();

  const normalized = await normalizeImageToPngOrJpg(
    options.imageBytes,
    options.mimeType,
    options.name
  );
  const embedded =
    normalized.kind === 'png'
      ? await pdfDoc.embedPng(normalized.bytes)
      : await pdfDoc.embedJpg(normalized.bytes);

  const naturalRatio =
    embedded.height > 0 ? embedded.width / embedded.height : options.aspectRatio;

  const rect = computeSignaturePdfRect(
    pageWidth,
    pageHeight,
    options.normX,
    options.normY,
    options.normWidth,
    naturalRatio
  );

  page.drawImage(embedded, {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  });

  return pdfDoc.save();
}

export async function embedOcrTextLayerToPdf(
  pdfBytes: Uint8Array,
  ocrTextsByPage: Record<number, string>,
  fontLoader: FontLoader = defaultFontLoader
): Promise<Uint8Array> {
  const entries = Object.entries(ocrTextsByPage)
    .map(([pageStr, text]) => ({ pageNumber: Number.parseInt(pageStr, 10), text: text.trim() }))
    .filter((entry) => Number.isFinite(entry.pageNumber) && entry.pageNumber >= 1 && entry.text.length > 0);

  if (entries.length === 0) {
    throw new Error('Nema prepoznatog OCR teksta za ugradnju u PDF.');
  }

  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const fonts = await fontLoader('sans');
  const embeddedFont = await pdfDoc.embedFont(fonts.regular, { subset: true });
  const pages = pdfDoc.getPages();

  const sanitizeOcrTextForFont = (raw: string): string => {
    const cleaned = raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ');
    let safe = '';
    for (const ch of cleaned) {
      if (ch === '\n') {
        safe += ch;
        continue;
      }
      try {
        embeddedFont.encodeText(ch);
        safe += ch;
      } catch {
        safe += ' ';
      }
    }
    return safe;
  };

  for (const { pageNumber, text } of entries) {
    const page = pages[pageNumber - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    const fontSize = 9;
    const margin = 24;
    const safeText = sanitizeOcrTextForFont(text);
    const lines = wrapTextLines(safeText, Math.max(120, width - margin * 2), (s) =>
      embeddedFont.widthOfTextAtSize(s, fontSize)
    );
    const lineStep = Math.max(9, (height - margin * 2) / Math.max(lines.length, 1));
    let cursorY = height - margin - fontSize;

    for (const line of lines) {
      if (!line) {
        cursorY -= lineStep;
        continue;
      }
      if (cursorY < margin) break;
      page.drawText(line, {
        x: margin,
        y: cursorY,
        size: fontSize,
        font: embeddedFont,
        color: rgb(0, 0, 0),
        opacity: 0,
      });
      cursorY -= lineStep;
    }
  }

  return pdfDoc.save();
}
