import { marked } from 'marked';
import type {
  ContentBlock,
  ConvertibleKind,
  MarginPreset,
  PageOrientation,
  PageSizeKey,
  WatermarkPosition,
} from '../types/pdf';

export const PAGE_DIMENSIONS: Record<PageSizeKey, { width: number; height: number }> = {
  A4: { width: 595.28, height: 841.89 },
  Letter: { width: 612, height: 792 },
  Legal: { width: 612, height: 1008 },
};

export const MARGIN_POINTS: Record<MarginPreset, number> = {
  narrow: 36,
  standard: 54,
  wide: 72,
};

export function getPageDimensions(
  size: PageSizeKey,
  orientation: PageOrientation
): { width: number; height: number } {
  const base = PAGE_DIMENSIONS[size];
  return orientation === 'landscape'
    ? { width: base.height, height: base.width }
    : { width: base.width, height: base.height };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

export function formatCroatianDate(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}.`;
}

export function formatCroatianDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${formatCroatianDate(timestamp)} ${hh}:${min}`;
}

export function sanitizePdfFilename(rawName: string): string {
  const trimmed = rawName.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const base = trimmed.length > 0 ? trimmed : 'dokument';
  const withoutExt = base.replace(/\.(pdf|docx|txt|md|csv|json|html|htm|png|jpg|jpeg|webp|gif|bmp)$/i, '');
  const cleanBase = withoutExt.trim() || 'dokument';
  return `${cleanBase}.pdf`;
}

export function parsePageRange(
  input: string,
  totalPages: number
): { pages: number[]; error?: string } {
  const cleaned = input.trim();
  if (!cleaned) {
    return {
      pages: Array.from({ length: totalPages }, (_, idx) => idx),
    };
  }

  if (totalPages < 1) {
    return { pages: [], error: 'Dokument nema stranica.' };
  }

  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) {
    return { pages: [], error: 'Unesite važeći raspon stranica (npr. 1-3, 5).' };
  }

  const result: number[] = [];
  const seen = new Set<number>();

  for (const part of parts) {
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          pages: [],
          error: `Raspon ${start}-${end} je izvan granica dokumenta (1-${totalPages}).`,
        };
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        const zeroIdx = p - 1;
        if (!seen.has(zeroIdx)) {
          seen.add(zeroIdx);
          result.push(zeroIdx);
        }
      }
      continue;
    }

    if (/^\d+$/.test(part)) {
      const pageNum = Number.parseInt(part, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        return {
          pages: [],
          error: `Stranica ${pageNum} ne postoji (dokument ima ${totalPages} str.).`,
        };
      }
      const zeroIdx = pageNum - 1;
      if (!seen.has(zeroIdx)) {
        seen.add(zeroIdx);
        result.push(zeroIdx);
      }
      continue;
    }

    return {
      pages: [],
      error: `Neispravan format raspona "${part}". Koristite npr. "1-3, 5".`,
    };
  }

  return { pages: result };
}

export function detectFileKind(
  fileName: string,
  mimeType = ''
): ConvertibleKind | 'pdf' | 'unsupported' {
  const lower = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.bmp') ||
    mime.startsWith('image/')
  ) {
    return 'image';
  }
  if (
    lower.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || mime === 'text/markdown') {
    return 'markdown';
  }
  if (lower.endsWith('.csv') || mime === 'text/csv') return 'csv';
  if (lower.endsWith('.json') || mime === 'application/json') return 'json';
  if (lower.endsWith('.html') || lower.endsWith('.htm') || mime === 'text/html') {
    return 'html';
  }
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.log') ||
    lower.endsWith('.xml') ||
    lower.endsWith('.yaml') ||
    lower.endsWith('.yml') ||
    mime.startsWith('text/')
  ) {
    return 'text';
  }

  return 'unsupported';
}

export function parseCsvRows(csvText: string): string[][] {
  const normalized = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = normalized.split('\n')[0] ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number.parseInt(num, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/[ \t]+/g, ' ')
  ).trim();
}

export function htmlToBlocks(html: string): ContentBlock[] {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '');

  const blocks: ContentBlock[] = [];
  const tokenRegex = /<(h[1-6]|p|ul|ol|pre|blockquote|table|hr)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const gap = stripTags(cleaned.slice(lastIndex, match.index));
    if (gap) {
      blocks.push({ type: 'paragraph', text: gap });
    }
    lastIndex = match.index + match[0].length;

    const tag = (match[1] ?? 'hr').toLowerCase();
    const inner = match[2] ?? '';

    if (tag === 'hr') {
      blocks.push({ type: 'hr' });
    } else if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const levelNum = Number.parseInt(tag.slice(1), 10);
      const level = (levelNum <= 1 ? 1 : levelNum === 2 ? 2 : 3) as 1 | 2 | 3;
      const text = stripTags(inner);
      if (text) blocks.push({ type: 'heading', level, text });
    } else if (tag === 'p') {
      const text = stripTags(inner);
      if (text) blocks.push({ type: 'paragraph', text });
    } else if (tag === 'blockquote') {
      const text = stripTags(inner);
      if (text) blocks.push({ type: 'quote', text });
    } else if (tag === 'pre') {
      const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim();
      if (text) blocks.push({ type: 'code', text });
    } else if (tag === 'ul' || tag === 'ol') {
      const items: string[] = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const text = stripTags(liMatch[1]);
        if (text) items.push(text);
      }
      if (items.length > 0) {
        blocks.push({ type: 'list', ordered: tag === 'ol', items });
      }
    } else if (tag === 'table') {
      const tableRows: string[][] = [];
      const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let trMatch: RegExpExecArray | null;
      while ((trMatch = trRegex.exec(inner)) !== null) {
        const cells: string[] = [];
        const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(trMatch[1])) !== null) {
          cells.push(stripTags(cellMatch[2]));
        }
        if (cells.length > 0) tableRows.push(cells);
      }
      if (tableRows.length > 0) {
        const [headers, ...rows] = tableRows;
        blocks.push({ type: 'table', headers, rows });
      }
    }
  }

  const tail = stripTags(cleaned.slice(lastIndex));
  if (tail) {
    blocks.push({ type: 'paragraph', text: tail });
  }

  return blocks.length > 0 ? blocks : plainTextToBlocks(stripTags(cleaned));
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(`{1,3})([^`]+)\1/g, '$2')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .trim();
}

export function markdownToBlocks(md: string): ContentBlock[] {
  const tokens = marked.lexer(md);
  const blocks: ContentBlock[] = [];

  for (const token of tokens) {
    if (token.type === 'heading') {
      const level = (token.depth <= 1 ? 1 : token.depth === 2 ? 2 : 3) as 1 | 2 | 3;
      const text = cleanInlineMarkdown(token.text);
      if (text) blocks.push({ type: 'heading', level, text });
    } else if (token.type === 'paragraph') {
      const text = cleanInlineMarkdown(token.text);
      if (text) blocks.push({ type: 'paragraph', text });
    } else if (token.type === 'list') {
      const items = token.items
        .map((item: { text: string }) => cleanInlineMarkdown(item.text))
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({ type: 'list', ordered: Boolean(token.ordered), items });
      }
    } else if (token.type === 'code') {
      if (token.text.trim()) {
        blocks.push({ type: 'code', text: token.text });
      }
    } else if (token.type === 'blockquote') {
      const text = cleanInlineMarkdown(token.text);
      if (text) blocks.push({ type: 'quote', text });
    } else if (token.type === 'table') {
      const headers = token.header.map((h: { text: string }) => cleanInlineMarkdown(h.text));
      const rows = token.rows.map((row: Array<{ text: string }>) =>
        row.map((cell) => cleanInlineMarkdown(cell.text))
      );
      blocks.push({ type: 'table', headers, rows });
    } else if (token.type === 'hr') {
      blocks.push({ type: 'hr' });
    }
  }

  return blocks;
}

export function plainTextToBlocks(text: string): ContentBlock[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const paragraphs = normalized.split(/\n{2,}/);
  const blocks: ContentBlock[] = [];

  for (const rawPara of paragraphs) {
    const trimmed = rawPara.trim();
    if (!trimmed) continue;
    blocks.push({ type: 'paragraph', text: trimmed });
  }

  return blocks;
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  measureWidth: (str: string) => number
): string[] {
  if (!text) return [''];
  const paragraphs = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const allLines: string[] = [];

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      allLines.push('');
      continue;
    }

    const words = paragraph.split(/\s+/).filter(Boolean);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measureWidth(candidate) <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        allLines.push(currentLine);
        currentLine = '';
      }

      if (measureWidth(word) <= maxWidth) {
        currentLine = word;
      } else {
        // Split very long unspaced token (like a URL) character by character
        let chunk = '';
        for (const ch of word) {
          const nextChunk = chunk + ch;
          if (measureWidth(nextChunk) > maxWidth && chunk.length > 0) {
            allLines.push(chunk);
            chunk = ch;
          } else {
            chunk = nextChunk;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine) {
      allLines.push(currentLine);
    }
  }

  return allLines.length > 0 ? allLines : [''];
}

export interface WatermarkPlacement {
  x: number;
  y: number;
  angleDeg: number;
}

function centerRotatedTextAt(
  cx: number,
  cy: number,
  textWidth: number,
  textHeight: number,
  angleDeg: number
): WatermarkPlacement {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = (textWidth / 2) * Math.cos(rad) - (textHeight / 2) * Math.sin(rad);
  const dy = (textWidth / 2) * Math.sin(rad) + (textHeight / 2) * Math.cos(rad);
  return {
    x: cx - dx,
    y: cy - dy,
    angleDeg,
  };
}

export function computeWatermarkPlacements(
  position: WatermarkPosition,
  pageWidth: number,
  pageHeight: number,
  textWidth: number,
  fontSize: number,
  margin = 36
): WatermarkPlacement[] {
  const textHeight = fontSize * 0.72;

  switch (position) {
    case 'center-horizontal':
      return [centerRotatedTextAt(pageWidth / 2, pageHeight / 2, textWidth, textHeight, 0)];
    case 'top-left':
      return [{ x: margin, y: Math.max(margin, pageHeight - margin - textHeight), angleDeg: 0 }];
    case 'top-right':
      return [
        {
          x: Math.max(margin, pageWidth - margin - textWidth),
          y: Math.max(margin, pageHeight - margin - textHeight),
          angleDeg: 0,
        },
      ];
    case 'bottom-left':
      return [{ x: margin, y: margin, angleDeg: 0 }];
    case 'bottom-right':
      return [{ x: Math.max(margin, pageWidth - margin - textWidth), y: margin, angleDeg: 0 }];
    case 'tile': {
      const placements: WatermarkPlacement[] = [];
      for (let col = 0; col < 3; col++) {
        for (let row = 0; row < 3; row++) {
          const cx = ((col + 0.5) / 3) * pageWidth;
          const cy = ((row + 0.5) / 3) * pageHeight;
          placements.push(centerRotatedTextAt(cx, cy, textWidth, textHeight, 35));
        }
      }
      return placements;
    }
    case 'center-diagonal':
    default:
      return [centerRotatedTextAt(pageWidth / 2, pageHeight / 2, textWidth, textHeight, 45)];
  }
}

export function buildWatermarkedFilename(originalName: string): string {
  const base = sanitizePdfFilename(originalName).replace(/\.pdf$/i, '');
  const clean = base.replace(/_žig$/i, '');
  return `${clean}_žig.pdf`;
}

export function buildSignedFilename(originalName: string): string {
  const base = sanitizePdfFilename(originalName).replace(/\.pdf$/i, '');
  const clean = base.replace(/_potpisano$/i, '');
  return `${clean}_potpisano.pdf`;
}

export function computeSignaturePdfRect(
  pageWidth: number,
  pageHeight: number,
  normX: number,
  normY: number,
  normWidth: number,
  aspectRatio: number
): { x: number; y: number; width: number; height: number } {
  const clampedNormWidth = Math.max(0.06, Math.min(0.85, normWidth));
  const safeRatio = Number.isFinite(aspectRatio) && aspectRatio > 0.1 ? aspectRatio : 2.5;
  const width = pageWidth * clampedNormWidth;
  const height = Math.min(pageHeight * 0.85, width / safeRatio);

  const clampedNormX = Math.max(0, Math.min(1, normX));
  const clampedNormY = Math.max(0, Math.min(1, normY));

  const x = Math.max(0, Math.min(pageWidth - width, clampedNormX * pageWidth));
  const topOffset = clampedNormY * pageHeight;
  const y = Math.max(0, Math.min(pageHeight - height, pageHeight - topOffset - height));

  return { x, y, width, height };
}

export function buildOcrFilename(originalName: string): string {
  const base = sanitizePdfFilename(originalName).replace(/\.pdf$/i, '');
  const clean = base.replace(/_ocr$/i, '');
  return `${clean}_ocr.pdf`;
}

export function buildSearchMatchForPage(
  pageNumber: number,
  pageText: string,
  query: string,
  fromOcr = false
): { pageNumber: number; snippet: string; matchCount: number; fromOcr: boolean } | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized || !pageText) return null;

  const lower = pageText.toLowerCase();
  const firstIdx = lower.indexOf(normalized);
  if (firstIdx === -1) return null;

  let count = 0;
  let searchFrom = 0;
  while ((searchFrom = lower.indexOf(normalized, searchFrom)) !== -1) {
    count++;
    searchFrom += normalized.length;
  }

  const start = Math.max(0, firstIdx - 36);
  const end = Math.min(pageText.length, firstIdx + normalized.length + 54);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < pageText.length ? '…' : '';

  return {
    pageNumber,
    snippet: `${prefix}${pageText.slice(start, end)}${suffix}`,
    matchCount: count,
    fromOcr,
  };
}
