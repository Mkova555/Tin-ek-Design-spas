import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOcrFilename,
  buildSearchMatchForPage,
  buildSignedFilename,
  buildWatermarkedFilename,
  computeSignaturePdfRect,
  computeWatermarkPlacements,
  detectFileKind,
  formatBytes,
  formatCroatianDate,
  formatCroatianDateTime,
  htmlToBlocks,
  markdownToBlocks,
  parseCsvRows,
  parsePageRange,
  sanitizePdfFilename,
  wrapTextLines,
} from './pdfTextLayout';

test('formatBytes formats bytes, KB and MB cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(150 * 1024), '150 KB');
  assert.equal(formatBytes(2.5 * 1024 * 1024), '2.50 MB');
});

test('formatCroatianDate and formatCroatianDateTime render Croatian date/time', () => {
  const ts = new Date(2026, 10, 27, 9, 5).getTime();
  assert.equal(formatCroatianDate(ts), '27.11.2026.');
  assert.equal(formatCroatianDateTime(ts), '27.11.2026. 09:05');
});

test('sanitizePdfFilename preserves Croatian diacritics and enforces .pdf extension', () => {
  assert.equal(sanitizePdfFilename('Moj Račun Ćevapi.docx'), 'Moj Račun Ćevapi.pdf');
  assert.equal(sanitizePdfFilename('  izvještaj/2026  '), 'izvještaj_2026.pdf');
  assert.equal(sanitizePdfFilename(''), 'dokument.pdf');
});

test('parsePageRange parses valid ranges and rejects out-of-bounds inputs', () => {
  assert.deepEqual(parsePageRange('', 4), { pages: [0, 1, 2, 3] });
  assert.deepEqual(parsePageRange('1-3, 5', 6), { pages: [0, 1, 2, 4] });
  assert.deepEqual(parsePageRange('4-2', 5), { pages: [3, 2, 1] });
  const invalid = parsePageRange('1, 9', 4);
  assert.equal(invalid.pages.length, 0);
  assert.ok(invalid.error?.includes('Stranica 9 ne postoji'));
});

test('detectFileKind identifies supported file formats', () => {
  assert.equal(detectFileKind('ugovor.pdf'), 'pdf');
  assert.equal(detectFileKind('slika.webp'), 'image');
  assert.equal(detectFileKind('dopis.docx'), 'docx');
  assert.equal(detectFileKind('bilješke.md'), 'markdown');
  assert.equal(detectFileKind('tablica.csv'), 'csv');
  assert.equal(detectFileKind('podaci.json'), 'json');
  assert.equal(detectFileKind('stranica.html'), 'html');
  assert.equal(detectFileKind('zapis.txt'), 'text');
  assert.equal(detectFileKind('program.exe'), 'unsupported');
});

test('parseCsvRows supports European semicolon and quoted commas', () => {
  const csv = 'Ime;Grad;Iznos\n"Ana, Kovačić";Zagreb;120,50\nMarko;Split;85,00';
  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], ['Ime', 'Grad', 'Iznos']);
  assert.deepEqual(rows[1], ['Ana, Kovačić', 'Zagreb', '120,50']);
});

test('markdownToBlocks extracts headings, lists, quotes, and tables', () => {
  const md = `# Naslov čćžšđ\n\nOdlomak teksta.\n\n- Prva stavka\n- Druga stavka\n\n> Važan citat\n\n| Stupac | Vrijednost |\n| --- | --- |\n| A | 10 |`;
  const blocks = markdownToBlocks(md);
  assert.equal(blocks[0]?.type, 'heading');
  assert.equal(blocks[1]?.type, 'paragraph');
  assert.equal(blocks[2]?.type, 'list');
  assert.equal(blocks[3]?.type, 'quote');
  assert.equal(blocks[4]?.type, 'table');
});

test('htmlToBlocks extracts structured HTML elements safely', () => {
  const html = '<h1>Glavni naslov</h1><p>Prvi odlomak &amp; test.</p><ul><li>Jedan</li><li>Dva</li></ul>';
  const blocks = htmlToBlocks(html);
  assert.deepEqual(blocks, [
    { type: 'heading', level: 1, text: 'Glavni naslov' },
    { type: 'paragraph', text: 'Prvi odlomak & test.' },
    { type: 'list', ordered: false, items: ['Jedan', 'Dva'] },
  ]);
});

test('wrapTextLines wraps long lines and breaks oversized tokens', () => {
  const lines = wrapTextLines('kratak tekst s dugačkim_neprekinutim_nizom_znakova', 15, (s) => s.length);
  assert.ok(lines.every((line) => line.length <= 15));
  assert.ok(lines.length >= 4);
});

test('computeWatermarkPlacements calculates centered, corner, and tiled positions', () => {
  const diag = computeWatermarkPlacements('center-diagonal', 600, 800, 200, 48);
  assert.equal(diag.length, 1);
  assert.equal(diag[0].angleDeg, 45);
  assert.ok(diag[0].x < 300 && diag[0].y < 400);

  const topRight = computeWatermarkPlacements('top-right', 600, 800, 120, 24, 36);
  assert.equal(topRight.length, 1);
  assert.equal(topRight[0].x, 600 - 36 - 120);
  assert.equal(topRight[0].angleDeg, 0);

  const tile = computeWatermarkPlacements('tile', 600, 800, 120, 24);
  assert.equal(tile.length, 9);
  assert.ok(tile.every((p) => p.angleDeg === 35));
});

test('buildWatermarkedFilename appends _žig without duplicating suffix', () => {
  assert.equal(buildWatermarkedFilename('Ugovor.pdf'), 'Ugovor_žig.pdf');
  assert.equal(buildWatermarkedFilename('Ugovor_žig.pdf'), 'Ugovor_žig.pdf');
});

test('buildSignedFilename appends _potpisano without duplicating suffix', () => {
  assert.equal(buildSignedFilename('Ugovor.pdf'), 'Ugovor_potpisano.pdf');
  assert.equal(buildSignedFilename('Ugovor_potpisano.pdf'), 'Ugovor_potpisano.pdf');
});

test('computeSignaturePdfRect flips Y axis and clamps coordinates inside page', () => {
  const bottomRight = computeSignaturePdfRect(600, 800, 0.9, 0.9, 0.25, 2.5);
  assert.equal(bottomRight.width, 150);
  assert.equal(bottomRight.height, 60);
  assert.equal(bottomRight.x, 450); // clamped to 600 - 150
  assert.ok(bottomRight.y >= 0 && bottomRight.y < 100);

  const topLeft = computeSignaturePdfRect(600, 800, 0, 0, 0.2, 2);
  assert.equal(topLeft.width, 120);
  assert.equal(topLeft.height, 60);
  assert.equal(topLeft.x, 0);
  assert.equal(topLeft.y, 800 - 60);
});

test('buildOcrFilename appends _ocr without duplicating suffix', () => {
  assert.equal(buildOcrFilename('Sken_računa.pdf'), 'Sken_računa_ocr.pdf');
  assert.equal(buildOcrFilename('Sken_računa_ocr.pdf'), 'Sken_računa_ocr.pdf');
});

test('buildSearchMatchForPage extracts snippet, matchCount, and fromOcr flag', () => {
  const match = buildSearchMatchForPage(
    2,
    'Račun za struju u Zagrebu iznosi 45 EUR. Račun je plaćen.',
    'račun',
    true
  );
  assert.ok(match);
  assert.equal(match.pageNumber, 2);
  assert.equal(match.matchCount, 2);
  assert.equal(match.fromOcr, true);
  assert.ok(match.snippet.includes('Račun'));

  assert.equal(buildSearchMatchForPage(1, 'Nema pojma', 'potpis', false), null);
});
