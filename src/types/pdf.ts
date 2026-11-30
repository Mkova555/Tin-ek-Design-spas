export type AppTab = 'viewer' | 'converter' | 'creator' | 'merge';

export type PageSizeKey = 'A4' | 'Letter' | 'Legal';

export type PageOrientation = 'portrait' | 'landscape';

export type MarginPreset = 'narrow' | 'standard' | 'wide';

export type PdfFontStyle = 'sans' | 'serif' | 'mono';

export type ConvertibleKind =
  | 'image'
  | 'docx'
  | 'markdown'
  | 'text'
  | 'csv'
  | 'json'
  | 'html';

export type DocumentSourceType = 'pdf' | 'converted' | 'created' | 'merged';

export interface PdfCreationOptions {
  title: string;
  author?: string;
  pageSize: PageSizeKey;
  orientation: PageOrientation;
  marginPreset: MarginPreset;
  fontStyle: PdfFontStyle;
  fontSize: number;
  includePageNumbers: boolean;
  includeHeaderDate: boolean;
}

export interface ImagePdfOptions {
  pageSize: PageSizeKey | 'fit';
  orientation: PageOrientation;
  marginPreset: MarginPreset;
  includePageNumbers: boolean;
}

export interface LibraryDocument {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  sizeBytes: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  favorite: boolean;
  sourceType: DocumentSourceType;
}

export interface OpenHistoryEntry {
  id: string;
  docId: string;
  name: string;
  pageCount: number;
  openedAt: number;
}

export interface ConvertibleQueueItem {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  kind: ConvertibleKind;
  previewUrl?: string;
}

export interface SearchMatch {
  pageNumber: number;
  snippet: string;
  matchCount: number;
  fromOcr?: boolean;
}

export type ContentBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'code'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' };

export type WatermarkPosition =
  | 'center-diagonal'
  | 'center-horizontal'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'tile';

export type WatermarkColor = 'gray' | 'red' | 'blue' | 'black';

export interface WatermarkOptions {
  text: string;
  opacity: number;
  position: WatermarkPosition;
  fontSize: number;
  color: WatermarkColor;
  applyTo: 'all' | 'current';
  currentPageNumber?: number;
}

export interface SignaturePlacementOptions {
  imageBytes: Uint8Array;
  mimeType: string;
  name: string;
  pageNumber: number;
  normX: number;
  normY: number;
  normWidth: number;
  aspectRatio: number;
}

export interface SignatureDraft {
  dataUrl: string;
  bytes: Uint8Array;
  mimeType: string;
  name: string;
  aspectRatio: number;
}

export type OcrLanguage = 'hrv+eng' | 'hrv' | 'eng';

export interface OcrPageResult {
  pageNumber: number;
  text: string;
  confidence: number;
}
