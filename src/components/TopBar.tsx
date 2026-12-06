import { FilePlus2, FileUp, FolderOpen } from 'lucide-react';
import type { AppTab } from '../types/pdf';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: AppTab;
  documentCount: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenFilesClick: () => void;
  onOpenMobileSidebar: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'viewer', label: 'Preglednik' },
  { id: 'creator', label: 'Kreator' },
  { id: 'converter', label: 'Pretvarač' },
  { id: 'merge', label: 'Spajanje' },
];

export function TopBar({
  activeTab,
  documentCount,
  onSelectTab,
  onOpenFilesClick,
  onOpenMobileSidebar,
}: TopBarProps) {
  return (
    <header className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="h-12 md:h-14 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2">
        {/* Lijevo: Izbornik biblioteke na mobitelu + Naziv */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Otvori moju biblioteku"
            className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
            <span>Moji PDF-ovi ({documentCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('viewer')}
            className="hidden sm:inline-block text-sm md:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 rounded"
          >
            Tinčekov-PDF
          </button>
        </div>

        {/* Sredina: Desktop navigacija */}
        <nav
          aria-label="Glavna navigacija"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-red-700 dark:bg-red-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Desno: Brze akcije */}
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => onSelectTab('creator')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
            <span>Novi</span>
          </button>
          <button
            type="button"
            onClick={onOpenFilesClick}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-white bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5 shrink-0" />
            <span>Otvori</span>
          </button>
        </div>
      </div>

      {/* Mobilna traka s 4 kartice */}
      <nav
        aria-label="Mobilna navigacija"
        className="md:hidden grid grid-cols-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-10 text-xs font-semibold transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-red-700 dark:text-red-400 bg-white dark:bg-slate-900'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-0.5 bg-red-700 dark:bg-red-500"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
