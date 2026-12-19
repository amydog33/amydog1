import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, ExternalLink, RotateCcw, Shuffle } from 'lucide-react';
import {
  SINGBOX_PROTOCOLS,
  WARP_COMBO_OPTIONS,
  XRAY_PROTOCOLS,
  type ArgoMode,
  type ArgoProtocol,
  type ArgoSbxConfig,
  type ArgoTarget,
  type ProtocolMeta,
  type StackPriority,
  type WarpComboMode,
} from '../types/argosbx';
import {
  QUICK_ACTIONS,
  buildOneClickCommand,
  buildQuickActionCommand,
  isPlaceholderRepoUrl,
  parseOneClickCommand,
  type QuickAction,
} from '../lib/commandBuilder';

interface ShortcutSiteViewProps {
  config: ArgoSbxConfig;
  errors: Record<string, string>;
  onChange: <K extends keyof ArgoSbxConfig>(key: K, value: ArgoSbxConfig[K]) => void;
  onReplaceConfig: (next: ArgoSbxConfig) => void;
  onReset: () => void;
  onDownloadShortcutHtml: () => void;
  onInspectFile: (path: string) => void;
  onNotify: (msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-700/80 bg-[#0b1220] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none';
const selectCls =
  'w-full rounded-lg border border-slate-700/80 bg-[#0b1220] px-2.5 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none';
const tagCls =
  'inline-flex shrink-0 items-center rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-blue-300';

function ProtocolRow({
  meta,
  config,
  error,
  onChange,
}: {
  meta: ProtocolMeta;
  config: ArgoSbxConfig;
  error?: string;
  onChange: <K extends keyof ArgoSbxConfig>(key: K, value: ArgoSbxConfig[K]) => void;
}) {
  const toggle = config[meta.key];
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sm:items-center sm:gap-2.5">
      <label className="flex min-w-0 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={toggle.enabled}
          onChange={(e) => onChange(meta.key, { ...toggle, enabled: e.target.checked })}
          className="h-3.5 w-3.5 shrink-0 accent-blue-500"
        />
        <span className="truncate text-[13px] font-medium text-slate-200">{meta.label}</span>
        <span className={tagCls}>{meta.key}</span>
      </label>
      <div>
        <input
          type="number"
          min={1}
          max={65535}
          aria-label={`${meta.label} 端口`}
          value={toggle.port}
          placeholder={meta.placeholder}
          onChange={(e) => {
            const val = Number(e.target.value);
            onChange(meta.key, {
              ...toggle,
              enabled: true,
              port: Number.isFinite(val) ? val : toggle.port,
            });
          }}
          className={`${inputCls} font-mono tabular-nums ${
            toggle.enabled ? 'border-slate-600 text-white' : 'text-slate-400 opacity-75'
          }`}
        />
        {error && <p className="mt-0.5 text-[11px] text-rose-400">{error}</p>}
      </div>
    </div>
  );
}

export function ShortcutSiteView({
  config,
  errors,
  onChange,
  onReplaceConfig,
  onReset,
  onDownloadShortcutHtml,
  onInspectFile,
  onNotify,
}: ShortcutSiteViewProps) {
  const [hostMode, setHostMode] = useState<'direct' | 'github'>(() =>
    isPlaceholderRepoUrl(config.repoUrl) ? 'direct' : 'github',
  );
  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://localhost:3000';
  const activeDirectOrigin = hostMode === 'direct' ? currentOrigin : undefined;

  const computedCmd = useMemo(
    () => buildOneClickCommand(config, '', activeDirectOrigin),
    [config, activeDirectOrigin],
  );
  const isPlaceholderRepo = hostMode === 'github' && isPlaceholderRepoUrl(config.repoUrl);
  const [cmdDraft, setCmdDraft] = useState(computedCmd);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setCmdDraft(computedCmd);
  }, [computedCmd]);

  const handleCopyCommand = async (text = cmdDraft, label = '已复制一键 SSH 命令') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(true);
      onNotify(label);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      onNotify('剪贴板受限，请全选文本框手动复制');
    }
  };

  const handleQuickAction = async (action: QuickAction) => {
    const cmd = buildQuickActionCommand(config, action, activeDirectOrigin);
    setCmdDraft(cmd);
    await handleCopyCommand(cmd, action === 'rep' ? '已生成并复制 rep 更新命令' : `已复制快捷命令：${cmd}`);
  };

  const handleCommandInput = (value: string) => {
    setCmdDraft(value);
  };

  const handleCommandPaste = (raw: string) => {
    const { config: parsed, matchedCount } = parseOneClickCommand(raw, config);
    if (matchedCount > 0) {
      onReplaceConfig(parsed);
      onNotify(`已从粘贴命令中回填 ${matchedCount} 项参数`);
    }
  };

  const handleGenerateUuid = () => {
    const nextUuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : '11111111-2222-4333-8444-555555555555';
    onChange('uuid', nextUuid);
    onNotify('已在本地生成随机 UUID');
  };

  const activeProtoCount = [...XRAY_PROTOCOLS, ...SINGBOX_PROTOCOLS].filter(
    (p) => config[p.key].enabled,
  ).length;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex-1 bg-[#0b1120] px-4 py-5 text-slate-100 sm:px-6">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4">
        {/* Top Self-Controlled Repo Header Bar */}
        <section className="rounded-xl border border-slate-800 bg-[#111827] px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  ArgoSBX 私有快捷站与一键命令生成器
                </h1>
                <span className="font-mono text-[11px] text-blue-300">
                  已选 {activeProtoCount}/15 协议
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                1:1 复刻官方快捷站交互，全部拉取链接指向你自己的私有仓库，强制 HTTPS TLS 1.2+，无第三方作者域名依赖。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onInspectFile('index.html')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>查看独立 index.html</span>
              </button>
              <button
                type="button"
                onClick={onDownloadShortcutHtml}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>下载快捷站 HTML</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/90 pt-3">
            <div className="inline-flex rounded-lg border border-slate-700/80 bg-[#0b1220] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setHostMode('direct')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  hostMode === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                当前站点直链（免上传一键运行）
              </button>
              <button
                type="button"
                onClick={() => setHostMode('github')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  hostMode === 'github'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                私有 GitHub 仓库
              </button>
            </div>
            <span className="text-[11px] text-slate-400">
              {hostMode === 'direct'
                ? '本服务已内置 /argosbx.sh 直链路由，脚本自包含且按命令行变量实时生成配置'
                : '推送全部 22 个文件到你自己的仓库后完全脱离任何外部站点'}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_140px_120px]">
            <div>
              <label htmlFor="sc-repo-url" className="mb-1 block text-[11px] font-medium text-slate-400">
                {hostMode === 'direct'
                  ? '当前站点直链脚本地址（切换右侧模式可改为你的私有 GitHub 仓库）'
                  : '自控仓库地址（生成的一键命令与独立快捷站将指向此仓库）'}
              </label>
              <input
                id="sc-repo-url"
                type="url"
                readOnly={hostMode === 'direct'}
                value={hostMode === 'direct' ? `${currentOrigin}/argosbx.sh` : config.repoUrl}
                onChange={(e) => onChange('repoUrl', e.target.value)}
                className={`${inputCls} font-mono ${hostMode === 'direct' ? 'text-blue-200 opacity-90' : ''}`}
                placeholder="https://github.com/your-name/private-argosbx"
              />
              {hostMode === 'github' && errors.repoUrl && (
                <p className="mt-0.5 text-[11px] text-rose-400">{errors.repoUrl}</p>
              )}
            </div>
            <div>
              <label htmlFor="sc-repo-branch" className="mb-1 block text-[11px] font-medium text-slate-400">
                分支 / Tag / SHA
              </label>
              <input
                id="sc-repo-branch"
                type="text"
                readOnly={hostMode === 'direct'}
                disabled={hostMode === 'direct'}
                value={config.repoBranch}
                onChange={(e) => onChange('repoBranch', e.target.value)}
                className={`${inputCls} font-mono ${hostMode === 'direct' ? 'opacity-50 cursor-not-allowed' : ''}`}
              />
            </div>
            <div>
              <label htmlFor="sc-alias" className="mb-1 block text-[11px] font-medium text-slate-400">
                终端快捷命令
              </label>
              <input
                id="sc-alias"
                type="text"
                value={config.commandAlias}
                onChange={(e) => onChange('commandAlias', e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
        </section>

        {/* Main 2-Column Generator Grid matching reference screenshot */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.08fr_0.92fr]">
          {/* Left Column: 6 Xray + 9 sing-box protocols */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold text-white">Xray 可选协议（6）：</h2>
            <div className="space-y-2.5">
              {XRAY_PROTOCOLS.map((meta) => (
                <ProtocolRow
                  key={meta.key}
                  meta={meta}
                  config={config}
                  error={errors[meta.key]}
                  onChange={onChange}
                />
              ))}
            </div>

            <div className="my-4 border-t border-slate-800" />

            <h2 className="mb-3 text-sm font-semibold text-white">Singbox 可选协议（9）：</h2>
            <div className="space-y-2.5">
              {SINGBOX_PROTOCOLS.map((meta) => (
                <ProtocolRow
                  key={meta.key}
                  meta={meta}
                  config={config}
                  error={errors[meta.key]}
                  onChange={onChange}
                />
              ))}
            </div>

            {errors.ports && (
              <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
                {errors.ports}
              </p>
            )}
          </section>

          {/* Right Column: 3 stacked cards */}
          <div className="flex flex-col gap-4">
            {/* Card 1: Routing / WARP 15 combos / Global vars */}
            <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-uuid" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>UUID 密码</span>
                    <span className={tagCls}>uuid</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="sc-uuid"
                      type="text"
                      value={config.uuid}
                      onChange={(e) => onChange('uuid', e.target.value)}
                      placeholder="留空则部署时在 VPS 本地生成"
                      className={`${inputCls} font-mono`}
                    />
                    <button
                      type="button"
                      onClick={handleGenerateUuid}
                      title="随机生成 UUID"
                      aria-label="随机生成 UUID"
                      className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-slate-200 transition-colors hover:bg-slate-700"
                    >
                      <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-reym" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>Reality 域名</span>
                    <span className={tagCls}>reym</span>
                  </label>
                  <input
                    id="sc-reym"
                    type="text"
                    value={config.reym}
                    onChange={(e) => onChange('reym', e.target.value)}
                    placeholder="www.microsoft.com"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-hyjpt" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>Hysteria2 端口跳跃</span>
                    <span className={tagCls}>hyjpt</span>
                  </label>
                  <div>
                    <input
                      id="sc-hyjpt"
                      type="text"
                      value={config.hyjpt}
                      onChange={(e) => onChange('hyjpt', e.target.value)}
                      placeholder="多个范围与单端口混用（空格间隔），例：24500:24550 25000"
                      className={`${inputCls} font-mono`}
                    />
                    {errors.hyjpt && <p className="mt-0.5 text-[11px] text-rose-400">{errors.hyjpt}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-cdnym" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>CF 解析 IP 的域名</span>
                    <span className={tagCls}>cdnym</span>
                  </label>
                  <input
                    id="sc-cdnym"
                    type="text"
                    value={config.cdnym}
                    onChange={(e) => onChange('cdnym', e.target.value)}
                    placeholder="Vmess-ws / Vless-xhttp-ws 回源 CDN 时可用"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-cfip" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>CDN 优选 IP/域名</span>
                    <span className={tagCls}>cfip</span>
                  </label>
                  <input
                    id="sc-cfip"
                    type="text"
                    value={config.cfip}
                    onChange={(e) => onChange('cfip', e.target.value)}
                    placeholder="www.visa.com.sg"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-warp" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>套 WARP-IP 出站</span>
                    <span className={tagCls}>warp</span>
                  </label>
                  <select
                    id="sc-warp"
                    value={config.warpMode}
                    onChange={(e) => onChange('warpMode', e.target.value as WarpComboMode)}
                    className={selectCls}
                  >
                    {WARP_COMBO_OPTIONS.map((opt) => (
                      <option key={opt.value || 'local'} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-ippz" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>IPv4/IPv6 配置导出</span>
                    <span className={tagCls}>ippz</span>
                  </label>
                  <select
                    id="sc-ippz"
                    value={config.ippz}
                    onChange={(e) => onChange('ippz', e.target.value as StackPriority)}
                    className={selectCls}
                  >
                    <option value="auto">默认 自动</option>
                    <option value="ipv4">优先 IPv4</option>
                    <option value="ipv6">优先 IPv6</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-oap" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>开放所有系统端口</span>
                    <span className={tagCls}>oap</span>
                  </label>
                  <select
                    id="sc-oap"
                    value={config.openAllPorts ? 'yes' : 'no'}
                    onChange={(e) => onChange('openAllPorts', e.target.value === 'yes')}
                    className={selectCls}
                  >
                    <option value="no">默认 关闭</option>
                    <option value="yes">开启（注意防火墙安全）</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-name" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>导出节点名称前缀</span>
                    <span className={tagCls}>name</span>
                  </label>
                  <input
                    id="sc-name"
                    type="text"
                    value={config.nodeName}
                    onChange={(e) => onChange('nodeName', e.target.value)}
                    placeholder="留空则默认协议名前缀"
                    className={inputCls}
                  />
                </div>
              </div>
            </section>

            {/* Card 2: Subscription settings */}
            <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-semibold text-white">
                Clash/Mihomo、Singbox、聚合单节点的订阅链接设置：
              </h2>
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-sub" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>启用订阅链接</span>
                    <span className={tagCls}>sub</span>
                  </label>
                  <select
                    id="sc-sub"
                    value={config.subEnabled ? 'yes' : 'no'}
                    onChange={(e) => onChange('subEnabled', e.target.value === 'yes')}
                    className={selectCls}
                  >
                    <option value="no">默认 关闭（仅显示单节点分享链接）</option>
                    <option value="yes">开启本地订阅（127.0.0.1 回环）</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-subid" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>订阅链接密码</span>
                    <span className={tagCls}>subid</span>
                  </label>
                  <input
                    id="sc-subid"
                    type="text"
                    value={config.subId}
                    onChange={(e) => onChange('subId', e.target.value)}
                    placeholder="留空则默认 UUID 路径密码"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-subpt" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>订阅链接端口</span>
                    <span className={tagCls}>subpt</span>
                  </label>
                  <input
                    id="sc-subpt"
                    type="number"
                    min={1}
                    max={65535}
                    value={config.subPort}
                    onChange={(e) => onChange('subPort', Number(e.target.value) || 18080)}
                    placeholder="留空则随机端口"
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </section>

            {/* Card 3: Argo Tunnel */}
            <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Argo 临时/固定隧道 CDN：</h2>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">
                    模式 <span className={tagCls}>agqc</span>
                  </span>
                  <select
                    aria-label="Argo 传输协议模式"
                    value={config.argoProtocol}
                    onChange={(e) => onChange('argoProtocol', e.target.value as ArgoProtocol)}
                    className="rounded-lg border border-slate-700 bg-[#0b1220] px-2.5 py-1 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="http2">TCP模式(默认)</option>
                    <option value="quic">QUIC模式</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-argo" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>启用 Argo 隧道开关</span>
                    <span className={tagCls}>argo</span>
                  </label>
                  <select
                    id="sc-argo"
                    value={config.argoMode}
                    onChange={(e) => onChange('argoMode', e.target.value as ArgoMode)}
                    className={selectCls}
                  >
                    <option value="off">默认 关闭</option>
                    <option value="temp">临时隧道（TryCloudflare）</option>
                    <option value="fixed">固定隧道（域名 + Token）</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-argo-target" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>回源目标协议</span>
                    <span className={tagCls}>target</span>
                  </label>
                  <select
                    id="sc-argo-target"
                    value={config.argoTarget}
                    onChange={(e) => onChange('argoTarget', e.target.value as ArgoTarget)}
                    className={selectCls}
                  >
                    <option value="vmpt">vmpt（VMess-WS）</option>
                    <option value="vwpt">vwpt（VLESS-WS）</option>
                    <option value="vxpt">vxpt（VLESS-XHTTP）</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-agn" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>固定隧道 CF 域名</span>
                    <span className={tagCls}>agn</span>
                  </label>
                  <input
                    id="sc-agn"
                    type="text"
                    value={config.argoDomain}
                    onChange={(e) => onChange('argoDomain', e.target.value)}
                    placeholder="Zero Trust Tunnels 已绑定的子域名，留空则临时隧道"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[155px_minmax(0,1fr)] sm:items-center sm:gap-2">
                  <label htmlFor="sc-agk" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <span>固定隧道 Token</span>
                    <span className={tagCls}>agk</span>
                  </label>
                  <input
                    id="sc-agk"
                    type="password"
                    value={config.argoToken}
                    onChange={(e) => onChange('argoToken', e.target.value)}
                    placeholder="建议在 SSH 中临时传入，切勿公开提交"
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Quick Actions Bar matching Screenshot 2 */}
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            如已安装脚本，可用以下快捷方式：
          </h2>
          <div className="flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.hint}
                onClick={() => handleQuickAction(item.id)}
                className="rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-blue-500/70 hover:bg-slate-700"
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* One-Click SSH Command Card matching Screenshot 2 */}
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            复制下方命令到服务器 SSH 回车一次即可。建议保存该命令，后续可粘贴回这里直接修改配置。
          </h2>

          {isPlaceholderRepo && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <div>
                <p className="font-semibold text-amber-300">
                  当前仍为示例占位仓库地址，直接运行会返回 404
                </p>
                <p className="mt-0.5 text-amber-100/90">
                  请先点击右上角「下载全部 ZIP (22)」，将文件推送到你自己的 GitHub 仓库（公开仓库或带 Token 访问），再把顶部仓库地址改为真实地址后再运行；若不想建仓库，也可将压缩包上传到 VPS 后本地解压执行{' '}
                  <code className="rounded bg-amber-900/50 px-1 py-0.5 font-mono text-[11px]">sudo bash argosbx.sh install</code>。
                </p>
              </div>
            </div>
          )}

          <div className="mb-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <span>命令类型选择：</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="radio"
                name="sc-cmd-tool"
                value="curl"
                checked={config.commandTool === 'curl'}
                onChange={() => onChange('commandTool', 'curl')}
                className="accent-blue-500"
              />
              <span className="font-mono">curl</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="radio"
                name="sc-cmd-tool"
                value="wget"
                checked={config.commandTool === 'wget'}
                onChange={() => onChange('commandTool', 'wget')}
                className="accent-blue-500"
              />
              <span className="font-mono">wget</span>
            </label>
          </div>

          <textarea
            aria-label="一键 SSH 安装命令"
            value={cmdDraft}
            onChange={(e) => handleCommandInput(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (pasted) {
                window.setTimeout(() => handleCommandPaste(pasted), 0);
              }
            }}
            spellCheck={false}
            rows={4}
            className="w-full resize-y rounded-lg border border-slate-700 bg-[#0b1220] p-3 font-mono text-xs leading-relaxed text-blue-200 focus:border-blue-500 focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>重置</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyCommand()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
            >
              {copiedCmd ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>复制</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleCommandPaste(cmdDraft)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <span>反向解析文本框参数</span>
            </button>
          </div>

          <div className="mt-4 space-y-1 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
            <p>
              当前脚本直链：
              <span className="ml-1 font-mono text-blue-300">
                {hostMode === 'direct' ? `${currentOrigin}/argosbx.sh` : config.repoUrl}
              </span>
            </p>
            <p>
              {hostMode === 'direct'
                ? '脚本已内置完整 Xray / sing-box / Argo / 15 种 WARP 组合配置生成逻辑，单条命令即可执行；若从外部 VPS 拉取本预览地址受登录鉴权拦截，请先发布应用获得公开链接，或切换至「私有 GitHub 仓库」模式。'
                : '完整套件包含 22 个文件（含独立 index.html、argosbx.sh、sap*.sh、_worker.js 与 manifest.sha256），可点击右上角「下载全部 ZIP」直接推送到你的私有仓库并开启 GitHub Pages。'}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
