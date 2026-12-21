import { useState } from 'react';
import { ChevronDown, ChevronRight, Dices, FolderHeart, RotateCcw } from 'lucide-react';
import {
  PROTOCOL_CATALOG,
  REALITY_SNI_PRESETS,
  WARP_COMBO_OPTIONS,
  type ArgoMode,
  type ArgoProtocol,
  type NetBoxKitConfig,
  type ArgoTarget,
  type SavedProfile,
  type StackPriority,
  type WarpComboMode,
} from '../types/netboxkit';
import { clientIdToReserved, validateWireGuardKey } from '../lib/crypto';

interface ConfigSidebarProps {
  config: NetBoxKitConfig;
  errors: Record<string, string>;
  onChange: <K extends keyof NetBoxKitConfig>(key: K, value: NetBoxKitConfig[K]) => void;
  onReset: () => void;
  savedProfiles: SavedProfile[];
  onOpenProfiles: () => void;
}

type SectionId = 'repo' | 'protocols' | 'identity' | 'argo' | 'warp';

export function ConfigSidebar({
  config,
  errors,
  onChange,
  onReset,
  savedProfiles,
  onOpenProfiles,
}: ConfigSidebarProps) {
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    repo: true,
    protocols: true,
    identity: false,
    argo: true,
    warp: false,
  });

  const toggle = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleGenerateUuid = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      onChange('uuid', crypto.randomUUID());
    }
  };

  const reservedResult = clientIdToReserved(config.warpClientId);
  const keyStatus = validateWireGuardKey(config.warpPrivateKey);
  const enabledCount = PROTOCOL_CATALOG.filter((p) => config[p.key].enabled).length;

  const inputBase =
    'w-full rounded-md border bg-white px-2.5 py-1.5 text-xs text-slate-900 transition-colors placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15';

  return (
    <aside
      aria-label="参数配置面板"
      className="light-scroll flex w-full flex-col border-b border-slate-200 bg-white lg:h-[calc(100vh-3.5rem)] lg:w-[348px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-[372px]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">NetBoxKit 参数</h2>
          <p className="text-xs text-slate-500">已启用 {enabledCount}/{PROTOCOL_CATALOG.length} 协议 · 实时生成 24 个文件</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenProfiles}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <FolderHeart className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>方案 ({savedProfiles.length})</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="恢复默认参数"
            title="恢复默认参数"
            className="inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 1. 私有仓库与版本锁定 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('repo')}
          aria-expanded={openSections.repo}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>1. 私有仓库与四核版本锁定</span>
          {openSections.repo ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        {openSections.repo && (
          <div className="space-y-2.5 px-4 pb-4">
            <div>
              <label htmlFor="cfg-repo-url" className="mb-1 block text-xs font-medium text-slate-700">
                你的私有/自控仓库地址
              </label>
              <input
                id="cfg-repo-url"
                type="url"
                value={config.repoUrl}
                onChange={(e) => onChange('repoUrl', e.target.value)}
                className={`${inputBase} font-mono ${errors.repoUrl ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.repoUrl && <p className="mt-1 text-xs text-red-600">{errors.repoUrl}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="cfg-branch" className="mb-1 block text-xs font-medium text-slate-700">
                  分支 / Tag / SHA
                </label>
                <input
                  id="cfg-branch"
                  type="text"
                  value={config.repoBranch}
                  onChange={(e) => onChange('repoBranch', e.target.value)}
                  className={`${inputBase} font-mono ${errors.repoBranch ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
              <div>
                <label htmlFor="cfg-alias" className="mb-1 block text-xs font-medium text-slate-700">
                  快捷命令别名
                </label>
                <input
                  id="cfg-alias"
                  type="text"
                  value={config.commandAlias}
                  onChange={(e) => onChange('commandAlias', e.target.value)}
                  className={`${inputBase} font-mono ${errors.commandAlias ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="cfg-xray-ver" className="mb-1 block text-[11px] font-medium text-slate-600">
                  Xray-core
                </label>
                <input
                  id="cfg-xray-ver"
                  type="text"
                  value={config.xrayVersion}
                  onChange={(e) => onChange('xrayVersion', e.target.value)}
                  className={`${inputBase} font-mono tabular-nums ${errors.xrayVersion ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
              <div>
                <label htmlFor="cfg-sb-ver" className="mb-1 block text-[11px] font-medium text-slate-600">
                  sing-box
                </label>
                <input
                  id="cfg-sb-ver"
                  type="text"
                  value={config.singboxVersion}
                  onChange={(e) => onChange('singboxVersion', e.target.value)}
                  className={`${inputBase} font-mono tabular-nums ${errors.singboxVersion ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
              <div>
                <label htmlFor="cfg-cf-ver" className="mb-1 block text-[11px] font-medium text-slate-600">
                  cloudflared
                </label>
                <input
                  id="cfg-cf-ver"
                  type="text"
                  value={config.cloudflaredVersion}
                  onChange={(e) => onChange('cloudflaredVersion', e.target.value)}
                  className={`${inputBase} font-mono tabular-nums ${errors.cloudflaredVersion ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
              <div>
                <label htmlFor="cfg-wgcf-ver" className="mb-1 block text-[11px] font-medium text-slate-600">
                  wgcf
                </label>
                <input
                  id="cfg-wgcf-ver"
                  type="text"
                  value={config.wgcfVersion}
                  onChange={(e) => onChange('wgcfVersion', e.target.value)}
                  className={`${inputBase} font-mono tabular-nums ${errors.wgcfVersion ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
            </div>
            {(errors.xrayVersion || errors.singboxVersion || errors.cloudflaredVersion || errors.wgcfVersion) && (
              <p className="text-xs text-red-600">
                {errors.xrayVersion || errors.singboxVersion || errors.cloudflaredVersion || errors.wgcfVersion}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. 多协议矩阵与端口 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('protocols')}
          aria-expanded={openSections.protocols}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>2. 协议矩阵与端口（{enabledCount}/{PROTOCOL_CATALOG.length}）</span>
          {openSections.protocols ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        {openSections.protocols && (
          <div className="space-y-1.5 px-4 pb-4">
            {errors.ports && (
              <p className="mb-2 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                {errors.ports}
              </p>
            )}
            {PROTOCOL_CATALOG.map((proto) => {
              const val = config[proto.key];
              return (
                <div
                  key={proto.key}
                  className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 transition-colors ${
                    val.enabled ? 'border-slate-200 bg-slate-50/70' : 'border-transparent bg-white'
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={val.enabled}
                      onChange={(e) => onChange(proto.key, { ...val, enabled: e.target.checked })}
                      className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-blue-700"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-slate-900">
                        {proto.label}
                      </span>
                      <span className="block truncate text-[10px] text-slate-500">
                        {proto.core} · {proto.key} · {proto.note}
                      </span>
                    </span>
                  </label>
                  <input
                    aria-label={`${proto.label} 端口`}
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder={proto.placeholder}
                    value={val.port > 0 ? val.port : ''}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '').slice(0, 5);
                      const port = raw === '' ? 0 : Number(raw);
                      onChange(proto.key, {
                        ...val,
                        enabled: raw !== '' ? true : val.enabled,
                        port: Number.isFinite(port) ? port : 0,
                      });
                    }}
                    className={`w-[72px] shrink-0 rounded border px-2 py-1 font-mono text-xs tabular-nums ${
                      val.enabled
                        ? errors[proto.key]
                          ? 'border-red-500 bg-white text-slate-900'
                          : 'border-slate-300 bg-white text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  />
                </div>
              );
            })}

            {config.hypt.enabled && (
              <div className="pt-2">
                <label htmlFor="cfg-hyjpt" className="mb-1 block text-[11px] font-medium text-slate-700">
                  Hysteria2 端口跳跃区间（hyjpt，可选）
                </label>
                <input
                  id="cfg-hyjpt"
                  type="text"
                  value={config.hyjpt}
                  onChange={(e) => onChange('hyjpt', e.target.value)}
                  placeholder="24500-24550"
                  className={`${inputBase} font-mono tabular-nums ${errors.hyjpt ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.hyjpt && <p className="mt-1 text-xs text-red-600">{errors.hyjpt}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Cloudflare Argo 隧道 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('argo')}
          aria-expanded={openSections.argo}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>3. Cloudflare Argo 隧道</span>
          {openSections.argo ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        {openSections.argo && (
          <div className="space-y-2.5 px-4 pb-4">
            <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1">
              {(
                [
                  { id: 'off', label: '关闭' },
                  { id: 'temp', label: '临时隧道' },
                  { id: 'fixed', label: '固定隧道' },
                ] as { id: ArgoMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange('argoMode', m.id)}
                  className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    config.argoMode === m.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {config.argoMode !== 'off' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="cfg-argo-target" className="mb-1 block text-[11px] font-medium text-slate-700">
                      回源协议 (argo)
                    </label>
                    <select
                      id="cfg-argo-target"
                      value={config.argoTarget}
                      onChange={(e) => onChange('argoTarget', e.target.value as ArgoTarget)}
                      className={`${inputBase} border-slate-300`}
                    >
                      <option value="vmpt">vmpt (VMess-WS)</option>
                      <option value="vwpt">vwpt (VLESS-WS)</option>
                      <option value="vxpt">vxpt (VLESS-XHTTP)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cfg-argo-proto" className="mb-1 block text-[11px] font-medium text-slate-700">
                      隧道协议 (agqc)
                    </label>
                    <select
                      id="cfg-argo-proto"
                      value={config.argoProtocol}
                      onChange={(e) => onChange('argoProtocol', e.target.value as ArgoProtocol)}
                      className={`${inputBase} border-slate-300`}
                    >
                      <option value="http2">http2 (TCP)</option>
                      <option value="quic">quic (UDP)</option>
                    </select>
                  </div>
                </div>

                {config.argoMode === 'fixed' && (
                  <>
                    <div>
                      <label htmlFor="cfg-agn" className="mb-1 block text-[11px] font-medium text-slate-700">
                        Argo 固定域名 (agn)
                      </label>
                      <input
                        id="cfg-agn"
                        type="text"
                        value={config.argoDomain}
                        onChange={(e) => onChange('argoDomain', e.target.value)}
                        placeholder="argo.example.com"
                        className={`${inputBase} font-mono ${errors.argoDomain ? 'border-red-500' : 'border-slate-300'}`}
                      />
                      {errors.argoDomain && <p className="mt-1 text-xs text-red-600">{errors.argoDomain}</p>}
                    </div>
                    <div>
                      <label htmlFor="cfg-agk" className="mb-1 block text-[11px] font-medium text-slate-700">
                        Tunnel Token (agk，建议部署时通过 env 传入)
                      </label>
                      <input
                        id="cfg-agk"
                        type="password"
                        autoComplete="off"
                        value={config.argoToken}
                        onChange={(e) => onChange('argoToken', e.target.value)}
                        placeholder="留空不写入文件，避免泄露"
                        className={`${inputBase} font-mono border-slate-300`}
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* 4. 节点身份、伪装与订阅 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('identity')}
          aria-expanded={openSections.identity}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>4. 节点身份、Reality 与本地订阅</span>
          {openSections.identity ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        {openSections.identity && (
          <div className="space-y-2.5 px-4 pb-4">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="cfg-uuid" className="text-[11px] font-medium text-slate-700">
                  全局 UUID（留空部署时自动生成）
                </label>
                <button
                  type="button"
                  onClick={handleGenerateUuid}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                >
                  <Dices className="h-3 w-3" aria-hidden="true" />
                  随机生成
                </button>
              </div>
              <input
                id="cfg-uuid"
                type="text"
                value={config.uuid}
                onChange={(e) => onChange('uuid', e.target.value)}
                placeholder="<YOUR_UUID>"
                className={`${inputBase} font-mono ${errors.uuid ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.uuid && <p className="mt-1 text-xs text-red-600">{errors.uuid}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="cfg-reym-preset" className="mb-1 block text-[11px] font-medium text-slate-700">
                  Reality SNI (reym)
                </label>
                <select
                  id="cfg-reym-preset"
                  aria-label="Reality 伪装域名预设"
                  value={
                    config.reym.trim() === '' || config.reym.trim() === 'www.microsoft.com'
                      ? ''
                      : REALITY_SNI_PRESETS.some((p) => p.value === config.reym.trim())
                        ? config.reym.trim()
                        : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      onChange('reym', e.target.value);
                    }
                  }}
                  className={`${inputBase} mb-1.5 border-slate-300`}
                >
                  {REALITY_SNI_PRESETS.map((p) => (
                    <option key={p.value || 'default-ms'} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                  <option value="__custom__">自定义域名</option>
                </select>
                <input
                  id="cfg-reym"
                  type="text"
                  value={config.reym}
                  onChange={(e) => onChange('reym', e.target.value)}
                  placeholder="留空默认 www.microsoft.com"
                  className={`${inputBase} font-mono ${errors.reym ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
              <div>
                <label htmlFor="cfg-sid" className="mb-1 block text-[11px] font-medium text-slate-700">
                  shortId
                </label>
                <input
                  id="cfg-sid"
                  type="text"
                  value={config.shortId}
                  onChange={(e) => onChange('shortId', e.target.value)}
                  className={`${inputBase} font-mono ${errors.shortId ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="cfg-cfip" className="mb-1 block text-[11px] font-medium text-slate-700">
                  优选 CDN (cfip)
                </label>
                <input
                  id="cfg-cfip"
                  type="text"
                  value={config.cfip}
                  onChange={(e) => onChange('cfip', e.target.value)}
                  className={`${inputBase} font-mono border-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="cfg-ippz" className="mb-1 block text-[11px] font-medium text-slate-700">
                  出站栈 (ippz)
                </label>
                <select
                  id="cfg-ippz"
                  value={config.ippz}
                  onChange={(e) => onChange('ippz', e.target.value as StackPriority)}
                  className={`${inputBase} border-slate-300`}
                >
                  <option value="auto">auto</option>
                  <option value="ipv4">IPv4 优先</option>
                  <option value="ipv6">IPv6 优先</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="cfg-name" className="mb-1 block text-[11px] font-medium text-slate-700">
                  节点名称 (name)
                </label>
                <input
                  id="cfg-name"
                  type="text"
                  value={config.nodeName}
                  onChange={(e) => onChange('nodeName', e.target.value)}
                  className={`${inputBase} font-mono border-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="cfg-host" className="mb-1 block text-[11px] font-medium text-slate-700">
                  服务器 IP/域名（可选）
                </label>
                <input
                  id="cfg-host"
                  type="text"
                  value={config.serverHost}
                  onChange={(e) => onChange('serverHost', e.target.value)}
                  placeholder="<SERVER_HOST>"
                  className={`${inputBase} font-mono border-slate-300`}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={config.subEnabled}
                  onChange={(e) => onChange('subEnabled', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-700"
                />
                本地订阅 HTTP (127.0.0.1)
              </label>
              <input
                aria-label="订阅服务端口"
                type="text"
                inputMode="numeric"
                maxLength={5}
                placeholder="18080"
                value={config.subPort > 0 ? config.subPort : ''}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, '').slice(0, 5);
                  const p = raw === '' ? 0 : Number(raw) || 0;
                  onChange('subPort', p);
                  if (raw !== '' && !config.subEnabled) {
                    onChange('subEnabled', true);
                  }
                }}
                className="w-[72px] rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
        )}
      </div>

      {/* 5. WARP 出站分流 */}
      <div>
        <button
          type="button"
          onClick={() => toggle('warp')}
          aria-expanded={openSections.warp}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>5. WARP 出站分流与 Reserved 换算</span>
          {openSections.warp ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        {openSections.warp && (
          <div className="space-y-2.5 px-4 pb-5">
            <div>
              <label htmlFor="cfg-warp-mode" className="mb-1 block text-[11px] font-medium text-slate-700">
                WARP 出站组合 (warp)
              </label>
              <select
                id="cfg-warp-mode"
                value={config.warpMode}
                onChange={(e) => onChange('warpMode', e.target.value as WarpComboMode)}
                className={`${inputBase} border-slate-300`}
              >
                {WARP_COMBO_OPTIONS.map((opt) => (
                  <option key={opt.value || 'local'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cfg-warp-cid" className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-700">
                <span>Cloudflare client_id (Base64)</span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {reservedResult.ok ? `[${reservedResult.bytes.join(', ')}]` : '无效'}
                </span>
              </label>
              <input
                id="cfg-warp-cid"
                type="text"
                value={config.warpClientId}
                onChange={(e) => onChange('warpClientId', e.target.value)}
                placeholder="例如 AQID（留空输出 [0, 0, 0]）"
                className={`${inputBase} font-mono ${errors.warpClientId ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.warpClientId && <p className="mt-1 text-xs text-red-600">{errors.warpClientId}</p>}
            </div>

            <div>
              <label htmlFor="cfg-warp-key" className="mb-1 block text-[11px] font-medium text-slate-700">
                WARP Private Key（可选，留空输出占位符）
              </label>
              <input
                id="cfg-warp-key"
                type="password"
                autoComplete="off"
                value={config.warpPrivateKey}
                onChange={(e) => onChange('warpPrivateKey', e.target.value)}
                placeholder="<YOUR_WARP_PRIVATE_KEY>"
                className={`${inputBase} font-mono ${errors.warpPrivateKey ? 'border-red-500' : 'border-slate-300'}`}
              />
              <p className={`mt-1 text-[11px] ${errors.warpPrivateKey ? 'text-red-600' : 'text-slate-500'}`}>
                {errors.warpPrivateKey || keyStatus.message}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="cfg-warp-ep" className="mb-1 block text-[11px] font-medium text-slate-700">
                  Endpoint
                </label>
                <input
                  id="cfg-warp-ep"
                  type="text"
                  value={config.warpEndpoint}
                  onChange={(e) => onChange('warpEndpoint', e.target.value)}
                  className={`${inputBase} font-mono border-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="cfg-warp-mtu" className="mb-1 block text-[11px] font-medium text-slate-700">
                  MTU
                </label>
                <input
                  id="cfg-warp-mtu"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={config.warpMtu}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                    onChange('warpMtu', digits === '' ? 0 : Number(digits));
                  }}
                  className={`${inputBase} font-mono tabular-nums ${errors.warpMtu ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
