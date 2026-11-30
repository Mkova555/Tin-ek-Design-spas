import { useState } from 'react';
import { Archive, Download, FileCode2, Loader2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { downloadStaticFile, isPortableStandaloneMode } from '../utils/portableDownload';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isEmbedded, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [downloadingTarget, setDownloadingTarget] = useState<'zip' | 'html' | null>(null);

  if (isPortableStandaloneMode()) {
    return null;
  }

  const handleOpenModal = () => {
    setShowGuide(true);
  };

  const handleTriggerPwaInstall = async () => {
    const result = await install();
    if (result.prompted && result.accepted) {
      setShowGuide(false);
    }
  };

  const handleDownloadAsset = async (target: 'zip' | 'html') => {
    setDownloadingTarget(target);
    try {
      if (target === 'zip') {
        await downloadStaticFile('/downloads/Tincekov-PDF-paket.zip', 'Tincekov-PDF-paket.zip');
      } else {
        await downloadStaticFile('/downloads/Tincekov-PDF.html', 'Tincekov-PDF.html');
      }
    } finally {
      setDownloadingTarget(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpenModal}
        aria-label="Instaliraj aplikaciju ili preuzmi offline paket"
        className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 md:py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 text-red-800 dark:text-red-200 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-950/80 border border-red-200 dark:border-red-800"
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
        <span className="sm:hidden">Preuzmi</span>
        <span className="hidden sm:inline">Preuzmi / Instaliraj</span>
      </button>

      {isInstallable && !isInstalled && !bannerDismissed && (
        <div
          role="region"
          aria-label="Ponuda za instalaciju aplikacije"
          className="fixed bottom-4 right-4 z-40 max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 flex items-center gap-2.5"
        >
          <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Tinčekov-PDF
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Instaliraj aplikaciju ili preuzmi ZIP
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleTriggerPwaInstall()}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-red-700 hover:bg-red-800 text-white whitespace-nowrap shrink-0"
          >
            Instaliraj aplikaciju
          </button>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Sakrij ponudu za instalaciju"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="pwa-guide-title"
                    className="text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Preuzmi ili instaliraj Tinčekov-PDF
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Radi kao samostalna offline datoteka ili mobilna aplikacija.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Zatvori upute za instalaciju"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Preuzmi gotov offline paket (bez linka i servera):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href="/downloads/Tincekov-PDF-paket.zip"
                  download="Tincekov-PDF-paket.zip"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDownloadAsset('zip');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white transition-colors"
                >
                  {downloadingTarget === 'zip' ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{downloadingTarget === 'zip' ? 'Preuzimanje...' : 'Preuzmi ZIP paket'}</span>
                </a>
                <a
                  href="/downloads/Tincekov-PDF.html"
                  download="Tincekov-PDF.html"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDownloadAsset('html');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {downloadingTarget === 'html' ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{downloadingTarget === 'html' ? 'Preuzimanje...' : '1 HTML datoteka'}</span>
                </a>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Raspakirajte ZIP ili otvorite <span className="font-mono">Tincekov-PDF.html</span> u pregledniku na laptopu ili mobitelu.
              </p>
            </div>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void handleTriggerPwaInstall()}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Instaliraj aplikaciju na uređaj (PWA)</span>
              </button>
            )}

            {isEmbedded && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg p-3">
                Za instalaciju izravno na početni zaslon mobitela otvorite poveznicu u zasebnoj kartici Chromea ili Safarija ili preuzmite ZIP/HTML paket iznad.
              </p>
            )}

            {isIOS ? (
              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4">
                <li>
                  Otvorite ovu stranicu u <strong>Safari</strong> pregledniku na iPhoneu ili iPadu.
                </li>
                <li>
                  Dodirnite <strong>Dijeli (Share)</strong> i odaberite <strong>Dodaj na početni zaslon</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4">
                <li>
                  Na Androidu (Chrome/Edge): izbornik <strong>⋮</strong> → <strong>Instaliraj aplikaciju</strong>.
                </li>
                <li>
                  Na laptopu: kliknite ikonu instalacije u adresnoj traci ili preuzmite ZIP/HTML paket iznad.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 px-4 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-xs font-semibold transition-colors"
            >
              Zatvori
            </button>
          </div>
        </div>
      )}
    </>
  );
}
