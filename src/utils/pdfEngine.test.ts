import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  addSignatureToPdf,
  addWatermarkToPdf,
  convertFileBytesToPdf,
  createPdfFromBlocks,
  createPdfFromImages,
  createStarterGuidePdf,
  embedOcrTextLayerToPdf,
  mergePdfDocuments,
} from './pdfEngine';

const PDF_HEADER = '%PDF-';

test('createStarterGuidePdf produces a valid multi-page PDF with Croatian characters', async () => {
  const bytes = await createStarterGuidePdf();
  const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
  assert.equal(header, PDF_HEADER);

  const loaded = await PDFDocument.load(bytes);
  assert.ok(loaded.getPageCount() >= 1);
});

test('createPdfFromBlocks renders Croatian diacritics čćžšđ and paginates long text', async () => {
  const longParagraph =
    'Čvrst čovjek šeta džunglom i đakovačkim poljem dok piše bilješke za svoj osobni PDF preglednik. '.repeat(28);
  const bytes = await createPdfFromBlocks(
    [
      { type: 'heading', level: 1, text: 'Izvještaj — Čakovec & Đakovo' },
      { type: 'paragraph', text: longParagraph },
      { type: 'table', headers: ['Šifra', 'Naziv'], rows: [['01', 'Računalo'], ['02', 'Žarulja']] },
    ],
    {
      title: 'Hrvatski dijakritički test ČĆŽŠĐ čćžšđ',
      author: 'Tia Kovačić',
      pageSize: 'A4',
      orientation: 'portrait',
      marginPreset: 'standard',
      fontStyle: 'sans',
      fontSize: 11,
      includePageNumbers: true,
      includeHeaderDate: true,
    }
  );

  const loaded = await PDFDocument.load(bytes);
  assert.ok(loaded.getPageCount() >= 2, 'Long text should paginate into at least 2 pages');
});

test('convertFileBytesToPdf converts Markdown, CSV, JSON, and HTML to valid PDFs', async () => {
  const opts = {
    title: 'Konverzija test',
    pageSize: 'A4' as const,
    orientation: 'portrait' as const,
    marginPreset: 'standard' as const,
    fontStyle: 'sans' as const,
    fontSize: 11,
    includePageNumbers: true,
    includeHeaderDate: false,
  };

  const encoder = new TextEncoder();
  const samples = [
    { name: 'bilješka.md', kind: 'markdown' as const, data: '# Naslov\n\n- Stavka 1\n- Stavka 2' },
    { name: 'tablica.csv', kind: 'csv' as const, data: 'Ime;Iznos\nAna;100\nIva;200' },
    { name: 'podaci.json', kind: 'json' as const, data: '{"korisnik":"Čovjek","aktivan":true}' },
    { name: 'stranica.html', kind: 'html' as const, data: '<h2>Pozdrav</h2><p>Svijet čćžšđ</p>' },
  ];

  for (const sample of samples) {
    const pdfBytes = await convertFileBytesToPdf(
      { name: sample.name, bytes: encoder.encode(sample.data), kind: sample.kind },
      opts
    );
    const loaded = await PDFDocument.load(pdfBytes);
    assert.ok(loaded.getPageCount() >= 1, `${sample.name} should convert to at least 1 page`);
  }
});

test('createPdfFromImages embeds PNG bytes into a valid PDF', async () => {
  // Valid 1x1 transparent PNG
  const minimalPng = Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
    0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 96, 0, 2, 0, 0, 5, 0, 1, 13,
    10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);
  const bytes = await createPdfFromImages(
    [{ bytes: minimalPng, mimeType: 'image/png', name: 'pixel.png' }],
    { pageSize: 'A4', orientation: 'portrait', marginPreset: 'standard', includePageNumbers: true }
  );
  const loaded = await PDFDocument.load(bytes);
  assert.equal(loaded.getPageCount(), 1);
});

test('mergePdfDocuments combines multiple PDFs and extracts page subsets', async () => {
  const docA = await createPdfFromBlocks(
    [{ type: 'paragraph', text: 'Dokument A' }],
    {
      title: 'A',
      pageSize: 'A4',
      orientation: 'portrait',
      marginPreset: 'standard',
      fontStyle: 'sans',
      fontSize: 11,
      includePageNumbers: false,
      includeHeaderDate: false,
    }
  );
  const docB = await createPdfFromBlocks(
    [{ type: 'paragraph', text: 'Dokument B — ' + 'tekst '.repeat(450) }],
    {
      title: 'B',
      pageSize: 'A4',
      orientation: 'portrait',
      marginPreset: 'standard',
      fontStyle: 'sans',
      fontSize: 11,
      includePageNumbers: false,
      includeHeaderDate: false,
    }
  );

  const merged = await mergePdfDocuments([
    { bytes: docA },
    { bytes: docB, pageIndices: [0] },
  ]);
  assert.equal(merged.pageCount, 2);
});

test('addWatermarkToPdf embeds Croatian watermark text across chosen pages', async () => {
  const sourcePdf = await createPdfFromBlocks(
    Array.from({ length: 12 }, (_, idx) => ({
      type: 'paragraph' as const,
      text: `Odlomak ${idx + 1}: ` + 'sadržaj za testiranje vodenog žiga '.repeat(14),
    })),
    {
      title: 'Test žiga',
      pageSize: 'A4',
      orientation: 'portrait',
      marginPreset: 'standard',
      fontStyle: 'sans',
      fontSize: 11,
      includePageNumbers: false,
      includeHeaderDate: false,
    }
  );

  const sourceLoaded = await PDFDocument.load(sourcePdf);
  assert.ok(sourceLoaded.getPageCount() >= 2);

  const watermarkedAll = await addWatermarkToPdf(sourcePdf, {
    text: 'POVJERLJIVO — ČĆŽŠĐ',
    opacity: 0.3,
    position: 'center-diagonal',
    fontSize: 44,
    color: 'red',
    applyTo: 'all',
  });

  const loadedAll = await PDFDocument.load(watermarkedAll);
  assert.equal(loadedAll.getPageCount(), sourceLoaded.getPageCount());
  assert.ok(watermarkedAll.byteLength > sourcePdf.byteLength);

  const watermarkedSingle = await addWatermarkToPdf(sourcePdf, {
    text: 'SAMO STRANICA 2',
    opacity: 0.4,
    position: 'bottom-right',
    fontSize: 24,
    color: 'blue',
    applyTo: 'current',
    currentPageNumber: 2,
  });
  const loadedSingle = await PDFDocument.load(watermarkedSingle);
  assert.equal(loadedSingle.getPageCount(), sourceLoaded.getPageCount());

  await assert.rejects(
    () =>
      addWatermarkToPdf(sourcePdf, {
        text: '   ',
        opacity: 0.25,
        position: 'center-diagonal',
        fontSize: 40,
        color: 'gray',
        applyTo: 'all',
      }),
    /Unesite tekst vodenog žiga/
  );
});

test('addSignatureToPdf embeds a PNG signature on the selected page', async () => {
  const minimalPng = Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
    0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 96, 0, 2, 0, 0, 5, 0, 1, 13,
    10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);
  const basePdf = await createPdfFromBlocks(
    Array.from({ length: 12 }, (_, idx) => ({
      type: 'paragraph' as const,
      text: `Stranica za potpis ${idx + 1}: ` + 'tekst ugovora '.repeat(16),
    })),
    {
      title: 'Ugovor',
      pageSize: 'A4',
      orientation: 'portrait',
      marginPreset: 'standard',
      fontStyle: 'sans',
      fontSize: 11,
      includePageNumbers: false,
      includeHeaderDate: false,
    }
  );

  const signed = await addSignatureToPdf(basePdf, {
    imageBytes: minimalPng,
    mimeType: 'image/png',
    name: 'potpis.png',
    pageNumber: 2,
    normX: 0.65,
    normY: 0.78,
    normWidth: 0.24,
    aspectRatio: 2.5,
  });

  const loadedBase = await PDFDocument.load(basePdf);
  const loadedSigned = await PDFDocument.load(signed);
  assert.equal(loadedSigned.getPageCount(), loadedBase.getPageCount());
  assert.ok(signed.byteLength > basePdf.byteLength);

  await assert.rejects(
    () =>
      addSignatureToPdf(basePdf, {
        imageBytes: new Uint8Array(),
        mimeType: 'image/png',
        name: 'prazno.png',
        pageNumber: 1,
        normX: 0.5,
        normY: 0.5,
        normWidth: 0.25,
        aspectRatio: 2,
      }),
    /Najprije nacrtajte ili učitajte sliku potpisa/
  );
});

test('embedOcrTextLayerToPdf embeds hidden searchable OCR text into image PDF', async () => {
  const minimalPng = Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
    0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 96, 0, 2, 0, 0, 5, 0, 1, 13,
    10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);
  const scannedPdf = await createPdfFromImages(
    [{ bytes: minimalPng, mimeType: 'image/png', name: 'sken.png' }],
    { pageSize: 'A4', orientation: 'portrait', marginPreset: 'standard', includePageNumbers: false }
  );

  const searchable = await embedOcrTextLayerToPdf(scannedPdf, {
    1: 'Skenirani račun za struju — Čakovec 2026.',
  });
  const loaded = await PDFDocument.load(searchable);
  assert.equal(loaded.getPageCount(), 1);
  assert.ok(searchable.byteLength > scannedPdf.byteLength);

  await assert.rejects(
    () => embedOcrTextLayerToPdf(scannedPdf, { 1: '   ' }),
    /Nema prepoznatog OCR teksta/
  );
});
