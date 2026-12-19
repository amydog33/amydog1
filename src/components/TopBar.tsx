import { Download } from 'lucide-react';
import type { AppView } from '../types/argosbx';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onDownloadZip: () => void;
  hasValidationErrors: boolean;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'workbench', label: '文件工作台' },
  { id: 'audit', label: '安全审计' },
  { id: 'guide', label: '部署指南' },
];

export function TopBar({
  activeView,
  onChangeView,
  onDownloadZip,
  hasValidationErrors,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onChangeView('workbench');
          }}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          私域 ArgoSBX
        </a>

        <nav aria-label="主导航" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadZip}
            title={hasValidationErrors ? '存在参数校验提示，仍可下载并手动修正' : '打包下载全部 13 个文件'}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 sm:gap-2 sm:px-4"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">下载 ZIP</span>
            <span className="hidden sm:inline">下载全部 ZIP</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row (keeps total sticky height <= 96px, under 15% of 844px) */}
      <nav
        aria-label="移动端主导航"
        className="flex border-t border-slate-100 bg-white px-2 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex-1 py-2.5 text-center text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute inset-x-4 bottom-0 h-0.5 bg-blue-700" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
