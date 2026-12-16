import { Download } from 'lucide-react';

export type StudioView = 'studio' | 'script' | 'projects' | 'plans' | 'admin';

interface TopBarProps {
  activeView: StudioView;
  isAdmin: boolean;
  onSelectView: (view: StudioView) => void;
  onOpenExport: () => void;
}

export function TopBar({ activeView, isAdmin, onSelectView, onOpenExport }: TopBarProps) {
  const navItems: { id: StudioView; label: string; shortLabel?: string }[] = [
    { id: 'studio', label: 'Studio' },
    { id: 'script', label: 'Script Import', shortLabel: 'Script' },
    { id: 'projects', label: 'Projects' },
    { id: 'plans', label: 'Plans' },
    ...(isAdmin ? [{ id: 'admin' as StudioView, label: 'Admin' }] : []),
  ];

  return (
    <header className="h-14 shrink-0 bg-[#101624]/95 backdrop-blur-xs border-b border-white/[0.08] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8 overflow-x-clip">
      {/* Zone 1: Single text brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('studio')}
        className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-50 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 rounded cursor-pointer"
      >
        <span className="sm:hidden">ToonCraft</span>
        <span className="hidden sm:inline">ToonCraft Studio</span>
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-7">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-14 inline-flex items-center text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer ${
                isActive ? 'text-slate-50' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {item.shortLabel ? (
                <>
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </>
              ) : (
                item.label
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 bottom-0 h-0.5 bg-amber-500 rounded-full"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action CTA */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          aria-label="Export Video"
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          <span className="sm:hidden">Export</span>
          <span className="hidden sm:inline">Export Video</span>
        </button>
      </div>
    </header>
  );
}
