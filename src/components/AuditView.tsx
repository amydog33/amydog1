import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { BBS29_COMPARISON_ROWS } from '../lib/securityAudit';
import type { AuditItem } from '../types/netboxkit';

interface AuditViewProps {
  items: AuditItem[];
  onInspectFile: (path: string) => void;
}

function getStatusMeta(status: AuditItem['status']) {
  if (status === 'pass') {
    return { label: '通过', Icon: CheckCircle2, textClass: 'text-emerald-700' };
  }
  if (status === 'warn') {
    return { label: '提示', Icon: AlertTriangle, textClass: 'text-amber-700' };
  }
  return { label: '需修正', Icon: XCircle, textClass: 'text-red-700' };
}

export function AuditView({ items, onInspectFile }: AuditViewProps) {
  const passCount = items.filter((i) => i.status === 'pass').length;
  const warnCount = items.filter((i) => i.status === 'warn').length;
  const failCount = items.filter((i) => i.status === 'fail').length;

  return (
    <div className="light-scroll flex-1 overflow-y-auto bg-slate-50 lg:h-[calc(100vh-3.5rem)]">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              静态安全审计
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              实时扫描当前生成的脚本与配置文件，逐项对照 XTLS/BBS#29 指出的第三方脚本风险。
            </p>
          </div>
          <div className="flex items-center gap-5 text-sm font-medium tabular-nums shrink-0">
            <span className="text-emerald-700">通过 {passCount}</span>
            <span className="text-amber-700">提示 {warnCount}</span>
            <span className="text-red-700">风险 {failCount}</span>
          </div>
        </div>

        {/* Live audit table */}
        <section aria-label="实时扫描结果" className="mt-8">
          <h2 className="text-base font-semibold text-slate-900">
            当前配置包扫描结果
          </h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="w-[84px] py-3 pl-4 pr-3 whitespace-nowrap">状态</th>
                  <th className="min-w-[230px] py-3 px-3">检查项</th>
                  <th className="py-3 px-3">结果说明</th>
                  <th className="w-[210px] py-3 pl-3 pr-4 text-right whitespace-nowrap">关联文件</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item) => {
                  const meta = getStatusMeta(item.status);
                  const Icon = meta.Icon;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 pl-4 pr-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-medium text-slate-900">{item.title}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{item.issueRef}</div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-sm text-slate-800">{item.summary}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-slate-500">
                          {item.detail}
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 pr-4 text-right">
                        {item.affectedFiles.length > 0 ? (
                          <div className="flex flex-col items-end gap-1">
                            {item.affectedFiles.slice(0, 2).map((path) => (
                              <button
                                key={path}
                                type="button"
                                onClick={() => onInspectFile(path)}
                                className="font-mono text-xs text-blue-700 hover:underline whitespace-nowrap"
                              >
                                {path}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">全部文件</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* XTLS/BBS#29 comparison matrix */}
        <section aria-label="与第三方一键脚本对比" className="mt-10 pb-8">
          <h2 className="text-base font-semibold text-slate-900">
            与社区争议脚本模式的隔离对比
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            所有生成文件均不请求外部个人域名、不复用共享私钥，并保留完整可审计的源码与 CI 门禁。
          </p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-4 pr-3 whitespace-nowrap">安全维度</th>
                  <th className="py-3 px-3">常见高风险做法（BBS#29 警示）</th>
                  <th className="py-3 pl-3 pr-4">本方案生成文件实现</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {BBS29_COMPARISON_ROWS.map((row) => (
                  <tr key={row.dimension} className="align-top">
                    <td className="py-3.5 pl-4 pr-3 font-medium text-slate-900 whitespace-nowrap">
                      {row.dimension}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600">{row.riskyPattern}</td>
                    <td className="py-3.5 pl-3 pr-4 text-slate-900">{row.privateSolution}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
