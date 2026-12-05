import { useState } from 'react';
import { Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isEmbedded, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result.prompted) {
        return;
      }
    }
    setShowGuide(true);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        aria-label="Instaliraj aplikaciju"
        className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 md:py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 ${
          isInstallable
            ? 'text-red-800 dark:text-red-200 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-950/80 border border-red-200 dark:border-red-800'
            : 'text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
        }`}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
        )}
        <span className="sm:hidden">Instaliraj</span>
        <span className="hidden sm:inline">Instaliraj aplikaciju</span>
      </button>

      {isInstallable && !bannerDismissed && (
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
              Instaliraj na mobitel, tablet ili računalo
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleInstallClick()}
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
                    Instaliraj Tinčekov-PDF kao aplikaciju
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Radi kao samostalna aplikacija na mobitelu, tabletu i računalu.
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

            {isEmbedded && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-2.5">
                <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                  Preglednik ne dopušta instalaciju unutar ugrađenog pregleda. Otvorite aplikaciju u novoj kartici i odmah će se pojaviti gumb za instalaciju.
                </p>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Otvori aplikaciju za instalaciju</span>
                </a>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4">
                <li>
                  Otvorite aplikaciju u <strong>Safari</strong> pregledniku na iPhoneu ili iPadu.
                </li>
                <li>
                  Dodirnite <strong>Dijeli (Share)</strong> na alatnoj traci i odaberite{' '}
                  <strong>Dodaj na početni zaslon</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4">
                <li>
                  Na <strong>mobitelu ili tabletu</strong> (Chrome / Edge): otvorite izbornik{' '}
                  <strong>⋮</strong> i odaberite <strong>Instaliraj aplikaciju</strong>.
                </li>
                <li>
                  Na <strong>laptopu ili računalu</strong> (Chrome / Edge): kliknite ikonu
                  instalacije u adresnoj traci preglednika ili gumb{' '}
                  <strong>Instaliraj aplikaciju</strong> čim se otvori u samostalnoj kartici.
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
