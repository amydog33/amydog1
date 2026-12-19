import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileBox,
  FileCode2,
  FileJson2,
  FileText,
  Globe,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import type { GeneratedFile } from '../types/netboxkit';
import { CodeViewer } from './CodeViewer';

interface FileWorkbenchProps {
  files: GeneratedFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  onDownloadFile: (file: GeneratedFile) => void;
  onCopyFile: (file: GeneratedFile) => Promise<boolean>;
  auditFailCount: number;
  auditWarnCount: number;
  onOpenAudit: () => void;
}

const GROUP_ORDER: GeneratedFile['group'][] = [
  '快捷站与脚本',
  'PaaS 与容器',
  '内核与隧道配置',
  '完整性与审计',
  '文档',
];

function getFileIcon(file: GeneratedFile) {
  switch (file.language) {
    case 'html':
      return Globe;
    case 'javascript':
      return FileCode2;
    case 'bash':
      return Terminal;
    case 'json':
      return FileJson2;
    case 'yaml':
      return ShieldCheck;
    case 'dockerfile':
      return FileBox;
    case 'ini':
      return FileCode2;
    default:
      return FileText;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function FileWorkbench({
  files,
  selectedPath,
  onSelectPath,
  onDownloadFile,
  onCopyFile,
  auditFailCount,
  auditWarnCount,
  onOpenAudit,
}: FileWorkbenchProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath],
  );

  const grouped = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: files.filter((f) => f.group === group),
    })).filter((g) => g.items.length > 0);
  }, [files]);

  const handleCopy = async () => {
    const ok = await onCopyFile(activeFile);
    if (ok) {
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-slate-50 lg:h-[calc(100vh-3.5rem)] lg:flex-row">
      {/* File explorer column */}
      <nav
        aria-label="生成文件列表"
        className="light-scroll flex w-full shrink-0 flex-col border-b border-slate-200 bg-slate-50 lg:w-[236px] lg:overflow-y-auto lg:border-b-0 lg:border-r"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <span className="text-xs font-semibold text-slate-800">仓库文件 ({files.length})</span>
          <button
            type="button"
            onClick={onOpenAudit}
            className={`text-xs font-medium underline-offset-2 hover:underline ${
              auditFailCount > 0
                ? 'text-red-700'
                : auditWarnCount > 0
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {auditFailCount > 0
              ? `${auditFailCount} 项风险`
              : auditWarnCount > 0
                ? `${auditWarnCount} 项提示`
                : '审计通过'}
          </button>
        </div>

        <div className="flex gap-1 overflow-x-auto px-2 py-2 lg:block lg:space-y-4 lg:overflow-x-visible lg:py-3">
          {grouped.map(({ group, items }) => (
            <div key={group} className="shrink-0 lg:shrink">
              <div className="hidden px-2 pb-1 text-[11px] font-semibold text-slate-400 lg:block">
                {group}
              </div>
              <ul className="flex gap-1 lg:block lg:space-y-0.5">
                {items.map((file) => {
                  const Icon = getFileIcon(file);
                  const isActive = activeFile.path === file.path;
                  return (
                    <li key={file.path}>
                      <button
                        type="button"
                        onClick={() => onSelectPath(file.path)}
                        aria-current={isActive ? 'true' : undefined}
                        className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-white font-semibold text-blue-700 shadow-xs ring-1 ring-slate-200'
                            : 'font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{file.displayName}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      {/* Main code preview area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white">
        {/* File header & metadata */}
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="truncate font-mono text-sm font-semibold text-slate-900">
                {activeFile.path}
              </h1>
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                <span>{activeFile.lines} 行</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(activeFile.bytes)}</span>
                <span aria-hidden="true">·</span>
                <span title={activeFile.sha256}>SHA-256 {activeFile.sha256.slice(0, 10)}</span>
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {activeFile.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="在当前文件中查找"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="查找文本..."
                className="w-36 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none sm:w-44"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清除搜索"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>复制内容</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onDownloadFile(activeFile)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>下载此文件</span>
            </button>
          </div>
        </div>

        {/* Code surface */}
        <div className="min-h-[460px] flex-1 overflow-hidden lg:min-h-0">
          <CodeViewer
            content={activeFile.content}
            language={activeFile.language}
            searchQuery={searchQuery}
          />
        </div>
      </div>
    </div>
  );
}
