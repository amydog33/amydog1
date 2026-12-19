import { Download, Terminal } from 'lucide-react';
import type { AppView } from '../types/netboxkit';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onDownloadZip: () => void;
  hasValidationErrors: boolean;
  fileCount: number;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'shortcut', label: '一键快捷站' },
  { id: 'workbench', label: '文件工作台' },
  { id: 'audit', label: '安全审计' },
  { id: 'guide', label: '部署指南' },
];

export function TopBar({
  activeView,
  onChangeView,
  onDownloadZip,
  hasValidationErrors,
  fileCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#22312b] bg-[#0e1613]/95 text-[#e8f0ec] backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onChangeView('shortcut');
          }}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-base font-bold tracking-tight text-[#e8f0ec]"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#10b981] text-[#05221a]">
            <Terminal className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>NetBoxKit</span>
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
                className={`relative shrink-0 whitespace-nowrap py-4 text-sm font-medium transition-colors ${
                  isActive
                    ? 'font-semibold text-[#6ee7b7]'
                    : 'text-[#8fa39a] hover:text-[#e8f0ec]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#10b981]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onDownloadZip}
            title={
              hasValidationErrors
                ? '存在参数校验提示，仍可下载并手动修正'
                : `打包下载全部 ${fileCount} 个文件`
            }
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#10b981] px-3 py-2 text-xs font-bold text-[#05221a] transition-colors hover:bg-[#34d399] sm:gap-2 sm:px-4"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">下载 ZIP</span>
            <span className="hidden sm:inline">下载全部 ZIP ({fileCount})</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="移动端主导航"
        className="flex border-t border-[#22312b] bg-[#0e1613] px-1 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex-1 whitespace-nowrap py-2.5 text-center text-[11px] font-medium transition-colors ${
                isActive
                  ? 'font-semibold text-[#6ee7b7]'
                  : 'text-[#8fa39a] hover:text-[#e8f0ec]'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#10b981]" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
