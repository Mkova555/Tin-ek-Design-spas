import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PORTABLE_DIST = path.join(ROOT, 'dist-portable');
const PUBLIC_DOWNLOADS = path.join(ROOT, 'public', 'downloads');
const ARTIFACTS_DIR = path.join(ROOT, '.aistudio', 'artifacts');

console.log('1/4 Building portable IIFE bundle...');
execSync('npx vite build --config vite.portable.config.ts', {
  cwd: ROOT,
  stdio: 'inherit',
});

console.log('2/4 Reading assets, fonts, and PDF.js worker...');
const bundleJsPath = path.join(PORTABLE_DIST, 'bundle.js');
const bundleCssPath = path.join(PORTABLE_DIST, 'bundle.css');
const workerPath = path.join(ROOT, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');

const jsCode = fs.readFileSync(bundleJsPath, 'utf-8').replace(/<\/script/gi, '<\\/script');
const cssCode = fs.existsSync(bundleCssPath)
  ? fs.readFileSync(bundleCssPath, 'utf-8').replace(/<\/style/gi, '<\\/style')
  : '';
const workerB64 = fs.readFileSync(workerPath).toString('base64');

const fontFiles = [
  'DejaVuSans.ttf',
  'DejaVuSans-Bold.ttf',
  'DejaVuSerif.ttf',
  'DejaVuSerif-Bold.ttf',
  'JetBrainsMono-Regular.ttf',
];
const embeddedFonts = {};
for (const file of fontFiles) {
  embeddedFonts[file] = fs
    .readFileSync(path.join(ROOT, 'public', 'fonts', file))
    .toString('base64');
}

const iconSvgB64 = fs.readFileSync(path.join(ROOT, 'public', 'icon.svg')).toString('base64');

console.log('3/4 Assembling standalone Tincekov-PDF.html...');
const html = `<!doctype html>
<html lang="hr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Tinčekov-PDF — Osobni PDF preglednik i kreator</title>
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${iconSvgB64}" />
    <style>${cssCode}</style>
  </head>
  <body class="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased selection:bg-red-100 selection:text-red-900 dark:selection:bg-red-950 dark:selection:text-red-100">
    <div id="root"></div>
    <script>
      window.__TINCEKOV_PORTABLE__ = true;
      window.__TINCEKOV_PDF_WORKER_B64__ = ${JSON.stringify(workerB64)};
      window.__TINCEKOV_EMBEDDED_FONTS__ = ${JSON.stringify(embeddedFonts)};
    </script>
    <script>${jsCode}</script>
  </body>
</html>
`;

fs.mkdirSync(PUBLIC_DOWNLOADS, { recursive: true });
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

const portableHtmlPath = path.join(PORTABLE_DIST, 'Tincekov-PDF.html');
const readmePath = path.join(PORTABLE_DIST, 'PROCITAJ_ME.txt');
const readmeContent = `Tinčekov-PDF — Samostalna offline aplikacija
==========================================

Kako pokrenuti:
1. Raspakirajte ovu ZIP arhivu ili dvokliknite datoteku Tincekov-PDF.html.
2. Otvorit će se izravno u vašem pregledniku (Chrome, Edge, Firefox ili Safari) bez potrebe za internetom ili serverom.
3. Sve funkcije (čitanje PDF-a, pretvaranje datoteka u PDF, kreiranje, spajanje, rotacija, pretraga, vodeni žig, potpis i ispis) rade potpuno lokalno na vašem računalu ili mobitelu.
4. Napomena za OCR: prepoznavanje teksta (Tesseract.js) pri prvom pokretanju preuzima jezični model s interneta, a sve ostalo radi potpuno offline.
`;

fs.writeFileSync(portableHtmlPath, html, 'utf-8');
fs.writeFileSync(readmePath, readmeContent, 'utf-8');
fs.copyFileSync(portableHtmlPath, path.join(PUBLIC_DOWNLOADS, 'Tincekov-PDF.html'));
fs.copyFileSync(portableHtmlPath, path.join(ARTIFACTS_DIR, 'Tincekov-PDF.html'));

console.log('4/4 Packaging Tincekov-PDF-paket.zip...');
const zipTargetPublic = path.join(PUBLIC_DOWNLOADS, 'Tincekov-PDF-paket.zip');
const zipTargetArtifact = path.join(ARTIFACTS_DIR, 'Tincekov-PDF-paket.zip');

execFileSync(
  'python3',
  [
    '-c',
    "import sys, zipfile; z = zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED, compresslevel=6); z.write(sys.argv[2], 'Tincekov-PDF.html'); z.write(sys.argv[3], 'PROCITAJ_ME.txt'); z.close()",
    zipTargetPublic,
    portableHtmlPath,
    readmePath,
  ],
  { stdio: 'inherit' }
);
fs.copyFileSync(zipTargetPublic, zipTargetArtifact);

const htmlMb = (fs.statSync(portableHtmlPath).size / (1024 * 1024)).toFixed(2);
const zipMb = (fs.statSync(zipTargetPublic).size / (1024 * 1024)).toFixed(2);
console.log(`Done! Tincekov-PDF.html (${htmlMb} MB), Tincekov-PDF-paket.zip (${zipMb} MB)`);
