import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  RotateCcw,
  Shuffle,
  Terminal,
} from 'lucide-react';
import {
  REALITY_SNI_PRESETS,
  SINGBOX_PROTOCOLS,
  WARP_COMBO_OPTIONS,
  XRAY_PROTOCOLS,
  type ArgoMode,
  type ArgoProtocol,
  type NetBoxKitConfig,
  type ArgoTarget,
  type ProtocolMeta,
  type StackPriority,
  type WarpComboMode,
} from '../types/netboxkit';
import {
  QUICK_ACTIONS,
  QUICK_PRESETS,
  buildOneClickCommand,
  buildQuickActionCommand,
  collectEnvAssignments,
  isPlaceholderRepoUrl,
  parseOneClickCommand,
  type QuickAction,
} from '../lib/commandBuilder';
import { findDuplicatePorts } from '../lib/crypto';

interface ShortcutSiteViewProps {
  config: NetBoxKitConfig;
  errors: Record<string, string>;
  onChange: <K extends keyof NetBoxKitConfig>(key: K, value: NetBoxKitConfig[K]) => void;
  onReplaceConfig: (next: NetBoxKitConfig) => void;
  onReset: () => void;
  onDownloadShortcutHtml: () => void;
  onInspectFile: (path: string) => void;
  onNotify: (msg: string) => void;
}

type ProtoFilter = 'all' | 'xray' | 'singbox';

const SHORT_QUICK_LABEL: Record<QuickAction, string> = {
  list: '节点列表',
  del: '卸载清理',
  upx: '升级 Xray',
  ups: '升级 sing-box',
  upa: '升级 Argo',
  res: '重启服务',
  rep: '按当前参数更新',
};

const inputCls =
  'w-full rounded-lg border border-[#2c4038] bg-[#0c1311] px-2.5 py-2 text-xs text-[#e8f0ec] placeholder:text-[#5f746b] transition-colors focus:border-[#10b981] focus:bg-[#080d0b] focus:outline-none';
const selectCls =
  'w-full rounded-lg border border-[#2c4038] bg-[#0c1311] px-2.5 py-2 text-xs text-[#e8f0ec] transition-colors focus:border-[#10b981] focus:bg-[#080d0b] focus:outline-none';
const keyCls =
  'font-mono text-[10px] font-semibold tracking-tight text-[#6ee7b7]';

function ProtocolTile({
  meta,
  engine,
  config,
  error,
  isDuplicate,
  onChange,
}: {
  meta: ProtocolMeta;
  engine: 'Xray' | 'sing-box';
  config: NetBoxKitConfig;
  error?: string;
  isDuplicate?: boolean;
  onChange: <K extends keyof NetBoxKitConfig>(key: K, value: NetBoxKitConfig[K]) => void;
}) {
  const toggle = config[meta.key];
  return (
    <div
      className={`rounded-xl border p-3 transition-all ${
        isDuplicate || error
          ? 'border-rose-500/65 bg-rose-950/25'
          : toggle.enabled
            ? 'border-[#10b981]/55 bg-[#132620]'
            : 'border-[#22312b] bg-[#0c1311] hover:border-[#2c4038]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={toggle.enabled}
            onChange={(e) => onChange(meta.key, { ...toggle, enabled: e.target.checked })}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#10b981]"
          />
          <span className="min-w-0">
            <span
              className={`block truncate text-[12.5px] font-semibold leading-tight ${
                toggle.enabled ? 'text-[#e8f0ec]' : 'text-[#c7d6cf]'
              }`}
            >
              {meta.label}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px]">
              <span className={keyCls}>{meta.key}</span>
              <span className="text-[#5f746b]">·</span>
              <span className="text-[#8fa39a]">{engine}</span>
              <span className="text-[#5f746b]">·</span>
              <span className="text-[#7e988d]">{meta.note}</span>
            </span>
          </span>
        </label>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="shrink-0 whitespace-nowrap text-[10.5px] text-[#8fa39a]">端口</span>
        <div className="relative flex-1">
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            aria-label={`${meta.label} 端口`}
            value={toggle.port > 0 ? toggle.port : ''}
            placeholder={meta.placeholder}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, '').slice(0, 5);
              const val = raw === '' ? 0 : Number(raw);
              onChange(meta.key, {
                ...toggle,
                enabled: raw !== '' ? true : toggle.enabled,
                port: Number.isFinite(val) ? val : 0,
              });
            }}
            className={`w-full rounded-md border px-2 py-1 pr-6 font-mono text-xs tabular-nums placeholder:text-[#5f746b] focus:border-[#10b981] focus:outline-none ${
              toggle.enabled
                ? 'border-[#10b981]/45 bg-[#080d0b] font-medium text-[#e8f0ec]'
                : 'border-[#2c4038] bg-[#080d0b] text-[#c7d6cf]'
            }`}
          />
          {toggle.port > 0 && (
            <button
              type="button"
              aria-label={`清空 ${meta.label} 端口`}
              title="清空端口并改为随机分配"
              onClick={() => onChange(meta.key, { ...toggle, port: 0 })}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded px-1 text-[11px] leading-none text-[#7b9288] transition-colors hover:text-[#e8f0ec]"
            >
              ×
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-[10.5px] text-rose-400">{error}</p>}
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
  const [protoFilter, setProtoFilter] = useState<ProtoFilter>('all');
  const reymInputRef = useRef<HTMLInputElement | null>(null);

  const trimmedReym = config.reym.trim();
  const reymSelectValue =
    trimmedReym === '' || trimmedReym === 'www.microsoft.com'
      ? ''
      : REALITY_SNI_PRESETS.some((p) => p.value === trimmedReym)
        ? trimmedReym
        : '__custom__';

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
    await handleCopyCommand(
      cmd,
      action === 'rep' ? '已生成并复制 rep 更新命令' : `已复制快捷命令：${cmd}`,
    );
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

  const activeXrayCount = XRAY_PROTOCOLS.filter((p) => config[p.key].enabled).length;
  const activeSingboxCount = SINGBOX_PROTOCOLS.filter((p) => config[p.key].enabled).length;
  const activeProtoCount = activeXrayCount + activeSingboxCount;
  const duplicatePorts = useMemo(() => new Set(findDuplicatePorts(config)), [config]);
  const envAssignments = useMemo(() => collectEnvAssignments(config), [config]);

  const handleClearProtocols = () => {
    const cleared = { ...config };
    for (const p of [...XRAY_PROTOCOLS, ...SINGBOX_PROTOCOLS]) {
      cleared[p.key] = { enabled: false, port: 0 };
    }
    onReplaceConfig(cleared);
    onNotify('已清空全部已选协议与端口');
  };

  const visibleProtocols = useMemo(() => {
    const xrayItems = XRAY_PROTOCOLS.map((meta) => ({ meta, engine: 'Xray' as const }));
    const sbItems = SINGBOX_PROTOCOLS.map((meta) => ({ meta, engine: 'sing-box' as const }));
    if (protoFilter === 'xray') return xrayItems;
    if (protoFilter === 'singbox') return sbItems;
    return [...xrayItems, ...sbItems];
  }, [protoFilter]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex-1 bg-[#0b110f] px-4 py-5 text-[#e8f0ec] sm:px-6 sm:py-6">
      <div className="mx-auto flex max-w-[1380px] flex-col gap-5">
        {/* Clean Editorial Studio Header & Single-Repo Mode Switch */}
        <section className="rounded-2xl border border-[#22312b] bg-[#121a17] px-5 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-[#e8f0ec] sm:text-xl">
                  NetBoxKit 命令工作台
                </h1>
                <span className="font-mono text-xs font-medium text-[#6ee7b7]">
                  {activeProtoCount}/15 协议已启用
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#8fa39a]">
                只需你自己的<strong className="text-[#d1fae5]">一个公开 GitHub 仓库</strong>，就能同时托管脚本与 GitHub Pages 快捷网页（也可先用当前站点直链测试）。零第三方作者域名依赖，HTTPS 下强制 TLS 1.2+。
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onInspectFile('index.html')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2c4038] bg-[#0c1311] px-3 py-1.5 text-xs font-medium text-[#d1e0d9] transition-colors hover:border-[#10b981]/50 hover:bg-[#132620]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>预览独立 index.html</span>
              </button>
              <button
                type="button"
                onClick={onDownloadShortcutHtml}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#10b981] bg-[#10b981] px-3.5 py-1.5 text-xs font-bold text-[#05221a] transition-colors hover:bg-[#34d399]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>下载快捷站 HTML</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-[#22312b] pt-3.5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-1.5">
              <div className="inline-flex w-fit rounded-lg border border-[#2c4038] bg-[#0c1311] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setHostMode('direct')}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    hostMode === 'direct'
                      ? 'bg-[#10b981] font-bold text-[#05221a]'
                      : 'text-[#8fa39a] hover:text-[#e8f0ec]'
                  }`}
                >
                  当前站点直链（免建库）
                </button>
                <button
                  type="button"
                  onClick={() => setHostMode('github')}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    hostMode === 'github'
                      ? 'bg-[#10b981] font-bold text-[#05221a]'
                      : 'text-[#8fa39a] hover:text-[#e8f0ec]'
                  }`}
                >
                  单一公开 GitHub 仓库
                </button>
              </div>
              <span className="text-[11px] text-[#8fa39a]">
                {hostMode === 'direct'
                  ? '本应用已内置 /netbox.sh 直链路由，脚本自包含且按命令行变量本地生成配置'
                  : '只建一个仓库放进 24 个文件，同时获得一键命令 + 你的专属快捷网页（已含防爬虫屏蔽）'}
              </span>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_120px_100px] lg:max-w-[680px]">
              <div>
                <label htmlFor="sc-repo-url" className="mb-1 block text-[11px] font-medium text-[#8fa39a]">
                  {hostMode === 'direct'
                    ? '当前站点直链地址（切换到右侧模式填你的 GitHub 仓库）'
                    : '你的 GitHub 仓库地址（公开库即可，脚本不含个人密钥）'}
                </label>
                <input
                  id="sc-repo-url"
                  type="url"
                  readOnly={hostMode === 'direct'}
                  value={hostMode === 'direct' ? `${currentOrigin}/netbox.sh` : config.repoUrl}
                  onChange={(e) => onChange('repoUrl', e.target.value)}
                  className={`${inputCls} font-mono ${hostMode === 'direct' ? 'border-[#10b981]/45 bg-[#132620] text-[#6ee7b7]' : ''}`}
                  placeholder="https://github.com/your-name/netboxkit"
                />
                {hostMode === 'github' && errors.repoUrl && (
                  <p className="mt-0.5 text-[11px] text-rose-400">{errors.repoUrl}</p>
                )}
              </div>
              <div>
                <label htmlFor="sc-repo-branch" className="mb-1 block text-[11px] font-medium text-[#8fa39a]">
                  分支 / Tag
                </label>
                <input
                  id="sc-repo-branch"
                  type="text"
                  readOnly={hostMode === 'direct'}
                  disabled={hostMode === 'direct'}
                  value={config.repoBranch}
                  onChange={(e) => onChange('repoBranch', e.target.value)}
                  className={`${inputCls} font-mono ${hostMode === 'direct' ? 'cursor-not-allowed opacity-50' : ''}`}
                />
              </div>
              <div>
                <label htmlFor="sc-alias" className="mb-1 block text-[11px] font-medium text-[#8fa39a]">
                  快捷命令名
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
          </div>
        </section>

        {/* Main Split Studio: Left Config Canvas + Right Sticky Obsidian Command Console */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px]">
          {/* Left Column */}
          <div className="flex min-w-0 flex-col gap-5">
            {/* Protocol Matrix Card */}
            <section className="rounded-2xl border border-[#22312b] bg-[#121a17] p-4 sm:p-5">
              <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#e8f0ec]">
                    代理协议矩阵
                  </h2>
                  <p className="mt-0.5 text-[11.5px] text-[#8fa39a]">
                    默认全部留空未勾选；直接填端口即自动勾选（仅勾选留空则部署时自动分配随机端口）。
                  </p>
                </div>

                <div className="inline-flex w-fit rounded-lg border border-[#2c4038] bg-[#0c1311] p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setProtoFilter('all')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      protoFilter === 'all'
                        ? 'bg-[#10b981] font-bold text-[#05221a]'
                        : 'text-[#8fa39a] hover:text-[#e8f0ec]'
                    }`}
                  >
                    全部 ({activeProtoCount}/15)
                  </button>
                  <button
                    type="button"
                    onClick={() => setProtoFilter('xray')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      protoFilter === 'xray'
                        ? 'bg-[#10b981] font-bold text-[#05221a]'
                        : 'text-[#8fa39a] hover:text-[#e8f0ec]'
                    }`}
                  >
                    Xray ({activeXrayCount}/6)
                  </button>
                  <button
                    type="button"
                    onClick={() => setProtoFilter('singbox')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      protoFilter === 'singbox'
                        ? 'bg-[#10b981] font-bold text-[#05221a]'
                        : 'text-[#8fa39a] hover:text-[#e8f0ec]'
                    }`}
                  >
                    sing-box ({activeSingboxCount}/9)
                  </button>
                </div>
              </div>

              <div className="mb-3.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#22312b] bg-[#0c1311] px-3 py-2">
                <span className="text-[11px] font-medium text-[#8fa39a]">快捷组合：</span>
                {QUICK_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.desc}
                    onClick={() => {
                      onReplaceConfig(preset.apply(config));
                      onNotify(`已应用组合：${preset.label}`);
                    }}
                    className="rounded-md border border-[#2c4038] bg-[#121a17] px-2.5 py-1 text-[11px] font-medium text-[#d1e0d9] transition-colors hover:border-[#10b981]/60 hover:bg-[#132620] hover:text-[#6ee7b7]"
                  >
                    {preset.label}
                  </button>
                ))}
                {activeProtoCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearProtocols}
                    className="ml-auto rounded-md border border-[#2c4038] bg-transparent px-2.5 py-1 text-[11px] text-[#8fa39a] transition-colors hover:border-rose-500/40 hover:text-rose-300"
                  >
                    清空已选 ({activeProtoCount})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {visibleProtocols.map(({ meta, engine }) => (
                  <ProtocolTile
                    key={meta.key}
                    meta={meta}
                    engine={engine}
                    config={config}
                    error={errors[meta.key]}
                    isDuplicate={
                      config[meta.key].enabled &&
                      config[meta.key].port > 0 &&
                      duplicatePorts.has(config[meta.key].port)
                    }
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

            {/* Core Parameters & 15 WARP Outbound Combos */}
            <section className="rounded-2xl border border-[#22312b] bg-[#121a17] p-4 sm:p-5">
              <div className="mb-3.5">
                <h2 className="text-sm font-bold text-[#e8f0ec]">核心参数与 15 种 WARP 出站组合</h2>
                <p className="mt-0.5 text-[11.5px] text-[#8fa39a]">
                  所有参数默认留空；UUID 留空时会在 VPS 本地自动生成。
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="sc-uuid" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>UUID 密码</span>
                    <span className={keyCls}>uuid</span>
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
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#2c4038] bg-[#0c1311] px-3 text-xs font-medium text-[#c7d6cf] transition-colors hover:border-[#10b981]/50 hover:bg-[#132620] hover:text-[#6ee7b7]"
                    >
                      <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">随机</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="sc-warp" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>套 WARP-IP 出站</span>
                    <span className={keyCls}>warp</span>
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

                <div>
                  <label htmlFor="sc-name" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>节点名称</span>
                    <span className={keyCls}>name</span>
                  </label>
                  <input
                    id="sc-name"
                    type="text"
                    value={config.nodeName}
                    onChange={(e) => onChange('nodeName', e.target.value)}
                    placeholder="输入则直接用作节点名（不加后缀）"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="sc-reym-preset" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>Reality 伪装域名</span>
                    <span className={keyCls}>reym</span>
                  </label>
                  <select
                    id="sc-reym-preset"
                    aria-label="Reality 伪装域名列表"
                    value={reymSelectValue}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      if (nextVal === '__custom__') {
                        window.setTimeout(() => reymInputRef.current?.focus(), 0);
                        return;
                      }
                      onChange('reym', nextVal);
                    }}
                    className={selectCls}
                  >
                    {REALITY_SNI_PRESETS.map((preset) => (
                      <option key={preset.value || 'default-ms'} value={preset.value}>
                        {preset.label}
                      </option>
                    ))}
                    <option value="__custom__">自定义域名（下方输入）</option>
                  </select>
                  <input
                    ref={reymInputRef}
                    id="sc-reym"
                    aria-label="自定义 Reality 伪装域名"
                    type="text"
                    value={config.reym}
                    onChange={(e) => onChange('reym', e.target.value)}
                    placeholder="留空默认 www.microsoft.com（或选上方列表）"
                    className={`${inputCls} mt-1.5 font-mono`}
                  />
                </div>

                <div>
                  <label htmlFor="sc-hyjpt" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>Hysteria2 端口跳跃</span>
                    <span className={keyCls}>hyjpt</span>
                  </label>
                  <input
                    id="sc-hyjpt"
                    type="text"
                    value={config.hyjpt}
                    onChange={(e) => {
                      const val = e.target.value;
                      onReplaceConfig({
                        ...config,
                        hyjpt: val,
                        hypt: val.trim() ? { ...config.hypt, enabled: true } : config.hypt,
                      });
                    }}
                    placeholder="例：24500-24550（填后自动勾选 hypt）"
                    className={`${inputCls} font-mono`}
                  />
                  {errors.hyjpt && <p className="mt-0.5 text-[11px] text-rose-400">{errors.hyjpt}</p>}
                </div>

                <div>
                  <label htmlFor="sc-cdnym" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>CF 解析 IP 的域名</span>
                    <span className={keyCls}>cdnym</span>
                  </label>
                  <input
                    id="sc-cdnym"
                    type="text"
                    value={config.cdnym}
                    onChange={(e) => onChange('cdnym', e.target.value)}
                    placeholder="回源 CDN 时可选"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label htmlFor="sc-cfip" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>CDN 优选 IP/域名</span>
                    <span className={keyCls}>cfip</span>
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

                <div>
                  <label htmlFor="sc-ippz" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>IPv4/IPv6 配置导出</span>
                    <span className={keyCls}>ippz</span>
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

                <div>
                  <label htmlFor="sc-oap" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                    <span>开放所有系统端口</span>
                    <span className={keyCls}>oap</span>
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
              </div>
            </section>

            {/* Side-by-side Subscription & Argo Tunnel Pair */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <section className="rounded-2xl border border-[#22312b] bg-[#121a17] p-4 sm:p-5">
                <h2 className="mb-3 text-sm font-bold text-[#e8f0ec]">聚合订阅链接</h2>
                <div className="space-y-3">
                  <div>
                    <label htmlFor="sc-sub" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>启用订阅</span>
                      <span className={keyCls}>sub</span>
                    </label>
                    <select
                      id="sc-sub"
                      value={config.subEnabled ? 'yes' : 'no'}
                      onChange={(e) => onChange('subEnabled', e.target.value === 'yes')}
                      className={selectCls}
                    >
                      <option value="no">关闭（仅显示单节点链接）</option>
                      <option value="yes">开启本地订阅（127.0.0.1 回环）</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sc-subid" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>订阅路径密码</span>
                      <span className={keyCls}>subid</span>
                    </label>
                    <input
                      id="sc-subid"
                      type="text"
                      value={config.subId}
                      onChange={(e) => {
                        const val = e.target.value;
                        onReplaceConfig({
                          ...config,
                          subId: val,
                          subEnabled: val.trim() ? true : config.subEnabled,
                        });
                      }}
                      placeholder="留空则默认 UUID"
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label htmlFor="sc-subpt" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>订阅端口</span>
                      <span className={keyCls}>subpt</span>
                    </label>
                    <input
                      id="sc-subpt"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={config.subPort > 0 ? config.subPort : ''}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '').slice(0, 5);
                        const port = raw === '' ? 0 : Number(raw) || 0;
                        onReplaceConfig({
                          ...config,
                          subPort: port,
                          subEnabled: raw !== '' ? true : config.subEnabled,
                        });
                      }}
                      placeholder="留空默认 18080"
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[#22312b] bg-[#121a17] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#e8f0ec]">Argo 隧道 CDN</h2>
                  <select
                    aria-label="Argo 传输协议模式"
                    value={config.argoProtocol}
                    onChange={(e) => onChange('argoProtocol', e.target.value as ArgoProtocol)}
                    className="rounded-md border border-[#2c4038] bg-[#0c1311] px-2 py-1 text-[11px] font-medium text-[#c7d6cf] focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="http2">TCP (agqc 默认)</option>
                    <option value="quic">QUIC 模式</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <div>
                    <label htmlFor="sc-argo" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>隧道模式</span>
                      <span className={keyCls}>argo</span>
                    </label>
                    <select
                      id="sc-argo"
                      value={config.argoMode}
                      onChange={(e) => {
                        const nextMode = e.target.value as ArgoMode;
                        const target = config.argoTarget;
                        onReplaceConfig({
                          ...config,
                          argoMode: nextMode,
                          [target]:
                            nextMode !== 'off'
                              ? { ...config[target], enabled: true }
                              : config[target],
                        });
                      }}
                      className={selectCls}
                    >
                      <option value="off">关闭</option>
                      <option value="temp">临时隧道（TryCloudflare）</option>
                      <option value="fixed">固定隧道（域名 + Token）</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sc-argo-target" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>回源目标协议</span>
                      <span className={keyCls}>target</span>
                    </label>
                    <select
                      id="sc-argo-target"
                      value={config.argoTarget}
                      onChange={(e) => {
                        const nextTarget = e.target.value as ArgoTarget;
                        onReplaceConfig({
                          ...config,
                          argoTarget: nextTarget,
                          [nextTarget]:
                            config.argoMode !== 'off'
                              ? { ...config[nextTarget], enabled: true }
                              : config[nextTarget],
                        });
                      }}
                      className={selectCls}
                    >
                      <option value="vmpt">vmpt（VMess-WS）</option>
                      <option value="vwpt">vwpt（VLESS-WS）</option>
                      <option value="vxpt">vxpt（VLESS-XHTTP）</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sc-agn" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>固定隧道域名</span>
                      <span className={keyCls}>agn</span>
                    </label>
                    <input
                      id="sc-agn"
                      type="text"
                      value={config.argoDomain}
                      onChange={(e) => {
                        const val = e.target.value;
                        const target = config.argoTarget;
                        onReplaceConfig({
                          ...config,
                          argoDomain: val,
                          argoMode: val.trim() ? 'fixed' : config.argoMode,
                          [target]: val.trim() ? { ...config[target], enabled: true } : config[target],
                        });
                      }}
                      placeholder="Zero Trust 已绑定子域名"
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label htmlFor="sc-agk" className="mb-1 flex items-center justify-between text-xs font-medium text-[#c7d6cf]">
                      <span>固定隧道 Token</span>
                      <span className={keyCls}>agk</span>
                    </label>
                    <input
                      id="sc-agk"
                      type="password"
                      value={config.argoToken}
                      onChange={(e) => {
                        const val = e.target.value;
                        const target = config.argoTarget;
                        onReplaceConfig({
                          ...config,
                          argoToken: val,
                          argoMode: val.trim() ? 'fixed' : config.argoMode,
                          [target]: val.trim() ? { ...config[target], enabled: true } : config[target],
                        });
                      }}
                      placeholder="建议仅在 SSH 中临时传入"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Right Sticky Pine-Graphite Live Command Console */}
          <aside className="lg:sticky lg:top-[4.75rem] lg:self-start">
            <section className="rounded-2xl border border-[#24342f] bg-[#151f1c] p-5 text-[#e6efe9] shadow-[0_10px_30px_rgba(21,31,28,0.14)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#0f766e]/30 text-[#6ee7b7]">
                    <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-semibold text-white">SSH 一键命令终端</h2>
                </div>

                <div className="inline-flex rounded-md border border-[#2b3f39] bg-[#0e1513] p-0.5 text-[11px]">
                  <label className={`cursor-pointer rounded px-2 py-0.5 font-mono transition-colors ${config.commandTool === 'curl' ? 'bg-[#0f766e] font-semibold text-white' : 'text-[#8ea39a] hover:text-white'}`}>
                    <input
                      type="radio"
                      name="sc-cmd-tool"
                      value="curl"
                      checked={config.commandTool === 'curl'}
                      onChange={() => onChange('commandTool', 'curl')}
                      className="sr-only"
                    />
                    curl
                  </label>
                  <label className={`cursor-pointer rounded px-2 py-0.5 font-mono transition-colors ${config.commandTool === 'wget' ? 'bg-[#0f766e] font-semibold text-white' : 'text-[#8ea39a] hover:text-white'}`}>
                    <input
                      type="radio"
                      name="sc-cmd-tool"
                      value="wget"
                      checked={config.commandTool === 'wget'}
                      onChange={() => onChange('commandTool', 'wget')}
                      className="sr-only"
                    />
                    wget
                  </label>
                </div>
              </div>

              <p className="mt-2 text-[11.5px] leading-relaxed text-[#9cb0a7]">
                复制下方命令在 VPS 回车一次即可；保存后粘回这里可自动反向解析全部参数。
              </p>

              {isPlaceholderRepo && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-950/50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-100"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-amber-200">
                      还是示例占位仓库地址，直接运行会返回 404
                    </p>
                    <p className="mt-0.5 text-amber-100/85">
                      先下载 ZIP 上传到你自己的<strong>单一公开 GitHub 仓库</strong>并替换顶部地址；或切回「当前站点直链」。
                    </p>
                  </div>
                </div>
              )}

              <textarea
                aria-label="一键 SSH 安装命令"
                value={cmdDraft}
                onChange={(e) => setCmdDraft(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted) {
                    window.setTimeout(() => handleCommandPaste(pasted), 0);
                  }
                }}
                spellCheck={false}
                rows={6}
                className="mt-3 w-full resize-y rounded-xl border border-[#2b3f39] bg-[#0d1412] p-3 font-mono text-[11.5px] leading-relaxed text-[#a7f3d0] focus:border-[#14b8a6] focus:outline-none"
              />

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8ea39a]">
                <span>
                  当前参数：<strong className="font-mono text-[#6ee7b7]">{envAssignments.length}</strong> 项
                  {activeProtoCount > 0 ? ` · ${activeProtoCount} 协议` : ' · 全默认留空'}
                </span>
                {envAssignments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleCopyCommand(envAssignments.join(' '), '已复制环境变量前缀')}
                    className="font-mono text-[11px] text-[#6ee7b7] hover:underline"
                  >
                    仅复制变量
                  </button>
                )}
              </div>

              <div className="mt-2.5 grid grid-cols-[1fr_auto_auto] gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyCommand()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#10b981] px-3.5 py-2 text-xs font-bold text-[#05221a] transition-colors hover:bg-[#34d399]"
                >
                  {copiedCmd ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>复制命令</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleCommandPaste(cmdDraft)}
                  className="rounded-lg border border-[#2f453e] bg-[#1b2925] px-3 py-2 text-xs font-medium text-[#d5e3dc] transition-colors hover:border-[#4c6f63] hover:text-white"
                >
                  反向解析
                </button>
                <button
                  type="button"
                  onClick={onReset}
                  title="重置全部参数"
                  aria-label="重置"
                  className="inline-flex items-center justify-center rounded-lg border border-[#2f453e] bg-transparent px-2.5 py-2 text-[#9cb0a7] transition-colors hover:bg-[#1b2925] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-5 border-t border-[#24342f] pt-4">
                <h3 className="mb-2.5 text-[11.5px] font-semibold tracking-wide text-[#c5d6ce]">
                  已安装后的快捷管理命令
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_ACTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      title={item.hint}
                      onClick={() => handleQuickAction(item.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border border-[#2b3f39] bg-[#192521] px-2.5 py-1.5 text-left text-[11.5px] transition-colors hover:border-[#14b8a6]/60 hover:bg-[#20302b] ${
                        item.id === 'rep' ? 'col-span-2' : ''
                      }`}
                    >
                      <span className="truncate font-medium text-[#e1ece6]">
                        {SHORT_QUICK_LABEL[item.id]}
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] text-[#6ee7b7]">
                        {item.id}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-1 border-t border-[#24342f] pt-3 text-[11px] leading-relaxed text-[#8ea39a]">
                <p className="truncate">
                  当前直链：
                  <span className="ml-1 font-mono text-[#a7f3d0]">
                    {hostMode === 'direct' ? `${currentOrigin}/netbox.sh` : config.repoUrl}
                  </span>
                </p>
                <p>
                  {hostMode === 'direct'
                    ? '外部 VPS 拉取预览地址若遇登录拦截，发布公开链接或切到「单一公开 GitHub 仓库」模式即可。'
                    : '把 ZIP 里的 24 个文件传到你的仓库并开启 GitHub Pages，即可同时托管一键脚本与快捷网页。'}
                </p>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
