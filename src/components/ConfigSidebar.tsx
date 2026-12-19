import { useState } from 'react';
import { ChevronDown, ChevronRight, FolderHeart, RotateCcw } from 'lucide-react';
import {
  type BackendMode,
  type RoutingMode,
  type SavedProfile,
  type SingboxSchema,
  type StackPriority,
  type WarpConfig,
} from '../types/warp';
import { clientIdToReserved, validateWireGuardKey } from '../lib/crypto';

interface ConfigSidebarProps {
  config: WarpConfig;
  errors: Record<string, string>;
  onChange: <K extends keyof WarpConfig>(key: K, value: WarpConfig[K]) => void;
  onReset: () => void;
  savedProfiles: SavedProfile[];
  onOpenProfiles: () => void;
}

type SectionId = 'repo' | 'network' | 'keys' | 'clients';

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
    network: true,
    keys: true,
    clients: false,
  });

  const toggle = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const reservedResult = clientIdToReserved(config.clientId);
  const keyStatus = validateWireGuardKey(config.privateKey);

  const inputBase =
    'w-full rounded-md border bg-white px-3 py-1.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15';

  return (
    <aside
      aria-label="参数配置面板"
      className="light-scroll flex w-full flex-col border-b border-slate-200 bg-white lg:h-[calc(100vh-3.5rem)] lg:w-[340px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-[360px]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">私域生成参数</h2>
          <p className="text-xs text-slate-500">所有修改实时同步至右侧文件</p>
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

      {/* Section 1: 私有仓库与版本 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('repo')}
          aria-expanded={openSections.repo}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>1. 私有仓库与版本锁定</span>
          {openSections.repo ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </button>
        {openSections.repo && (
          <div className="space-y-3 px-4 pb-4">
            <div>
              <label htmlFor="cfg-repo-url" className="mb-1 block text-xs font-medium text-slate-700">
                你的私有/自控仓库地址
              </label>
              <input
                id="cfg-repo-url"
                type="url"
                value={config.repoUrl}
                onChange={(e) => onChange('repoUrl', e.target.value)}
                placeholder="https://github.com/your-name/private-warp"
                className={`${inputBase} font-mono text-xs ${errors.repoUrl ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.repoUrl && <p className="mt-1 text-xs text-red-600">{errors.repoUrl}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-branch" className="mb-1 block text-xs font-medium text-slate-700">
                  分支 / Tag / Commit
                </label>
                <input
                  id="cfg-branch"
                  type="text"
                  value={config.repoBranch}
                  onChange={(e) => onChange('repoBranch', e.target.value)}
                  placeholder="main"
                  className={`${inputBase} font-mono text-xs ${errors.repoBranch ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.repoBranch && <p className="mt-1 text-xs text-red-600">{errors.repoBranch}</p>}
              </div>

              <div>
                <label htmlFor="cfg-alias" className="mb-1 block text-xs font-medium text-slate-700">
                  终端快捷命令
                </label>
                <input
                  id="cfg-alias"
                  type="text"
                  value={config.commandAlias}
                  onChange={(e) => onChange('commandAlias', e.target.value)}
                  placeholder="pwarp"
                  className={`${inputBase} font-mono text-xs ${errors.commandAlias ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.commandAlias && <p className="mt-1 text-xs text-red-600">{errors.commandAlias}</p>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-wgcf-ver" className="mb-1 block text-xs font-medium text-slate-700">
                  wgcf 锁定版本
                </label>
                <input
                  id="cfg-wgcf-ver"
                  type="text"
                  value={config.wgcfVersion}
                  onChange={(e) => onChange('wgcfVersion', e.target.value)}
                  className={`${inputBase} font-mono text-xs tabular-nums ${errors.wgcfVersion ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.wgcfVersion && <p className="mt-1 text-xs text-red-600">{errors.wgcfVersion}</p>}
              </div>
              <div>
                <label htmlFor="cfg-wp-ver" className="mb-1 block text-xs font-medium text-slate-700">
                  wireproxy 锁定版本
                </label>
                <input
                  id="cfg-wp-ver"
                  type="text"
                  value={config.wireproxyVersion}
                  onChange={(e) => onChange('wireproxyVersion', e.target.value)}
                  className={`${inputBase} font-mono text-xs tabular-nums ${errors.wireproxyVersion ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.wireproxyVersion && <p className="mt-1 text-xs text-red-600">{errors.wireproxyVersion}</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: 代理与网络模式 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('network')}
          aria-expanded={openSections.network}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>2. 运行模式与网络参数</span>
          {openSections.network ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </button>
        {openSections.network && (
          <div className="space-y-3 px-4 pb-4">
            <div>
              <label htmlFor="cfg-backend" className="mb-1 block text-xs font-medium text-slate-700">
                默认后端模式
              </label>
              <select
                id="cfg-backend"
                value={config.backendMode}
                onChange={(e) => onChange('backendMode', e.target.value as BackendMode)}
                className={`${inputBase} border-slate-300`}
              >
                <option value="wireproxy">wireproxy 本地 SOCKS5 代理（推荐）</option>
                <option value="wgcf-dual">wgcf 双栈 WireGuard 接口</option>
                <option value="wgcf-v4">wgcf 仅 IPv4 出口</option>
                <option value="wgcf-v6">wgcf 仅 IPv6 出口</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-routing" className="mb-1 block text-xs font-medium text-slate-700">
                  路由保护策略
                </label>
                <select
                  id="cfg-routing"
                  value={config.routingMode}
                  onChange={(e) => onChange('routingMode', e.target.value as RoutingMode)}
                  className={`${inputBase} border-slate-300 text-xs`}
                >
                  <option value="policy-safe">策略路由防失联</option>
                  <option value="global-table">全局默认路由</option>
                </select>
              </div>
              <div>
                <label htmlFor="cfg-iface" className="mb-1 block text-xs font-medium text-slate-700">
                  网卡接口名
                </label>
                <input
                  id="cfg-iface"
                  type="text"
                  value={config.interfaceName}
                  onChange={(e) => onChange('interfaceName', e.target.value)}
                  className={`${inputBase} font-mono text-xs ${errors.interfaceName ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.interfaceName && <p className="mt-1 text-xs text-red-600">{errors.interfaceName}</p>}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="cfg-socks-host" className="mb-1 block text-xs font-medium text-slate-700">
                  SOCKS5 监听地址
                </label>
                <input
                  id="cfg-socks-host"
                  type="text"
                  value={config.socksBindHost}
                  onChange={(e) => onChange('socksBindHost', e.target.value)}
                  className={`${inputBase} font-mono text-xs border-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="cfg-socks-port" className="mb-1 block text-xs font-medium text-slate-700">
                  端口
                </label>
                <input
                  id="cfg-socks-port"
                  type="number"
                  value={config.socksPort}
                  onChange={(e) => onChange('socksPort', Number(e.target.value))}
                  className={`${inputBase} font-mono text-xs tabular-nums ${errors.socksPort ? 'border-red-500' : 'border-slate-300'}`}
                />
              </div>
            </div>
            {errors.socksPort && <p className="-mt-2 text-xs text-red-600">{errors.socksPort}</p>}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label htmlFor="cfg-enable-http" className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  id="cfg-enable-http"
                  type="checkbox"
                  checked={config.enableHttpProxy}
                  onChange={(e) => onChange('enableHttpProxy', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
                同时开启本地 HTTP 代理
              </label>
              {config.enableHttpProxy && (
                <input
                  id="cfg-http-port"
                  aria-label="HTTP 代理端口"
                  type="number"
                  value={config.httpPort}
                  onChange={(e) => onChange('httpPort', Number(e.target.value))}
                  className={`w-20 rounded-md border bg-white px-2 py-1 font-mono text-xs tabular-nums ${
                    errors.httpPort ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
              )}
            </div>
            {errors.httpPort && <p className="-mt-2 text-xs text-red-600">{errors.httpPort}</p>}

            <div>
              <label htmlFor="cfg-endpoint" className="mb-1 block text-xs font-medium text-slate-700">
                优选 Endpoint
              </label>
              <input
                id="cfg-endpoint"
                type="text"
                value={config.endpoint}
                onChange={(e) => onChange('endpoint', e.target.value)}
                className={`${inputBase} font-mono text-xs ${errors.endpoint ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.endpoint && <p className="mt-1 text-xs text-red-600">{errors.endpoint}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-mtu" className="mb-1 block text-xs font-medium text-slate-700">
                  MTU
                </label>
                <input
                  id="cfg-mtu"
                  type="number"
                  value={config.mtu}
                  onChange={(e) => onChange('mtu', Number(e.target.value))}
                  className={`${inputBase} font-mono text-xs tabular-nums ${errors.mtu ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.mtu && <p className="mt-1 text-xs text-red-600">{errors.mtu}</p>}
              </div>
              <div>
                <label htmlFor="cfg-keepalive" className="mb-1 block text-xs font-medium text-slate-700">
                  Keepalive (秒)
                </label>
                <input
                  id="cfg-keepalive"
                  type="number"
                  value={config.keepalive}
                  onChange={(e) => onChange('keepalive', Number(e.target.value))}
                  className={`${inputBase} font-mono text-xs tabular-nums ${errors.keepalive ? 'border-red-500' : 'border-slate-300'}`}
                />
                {errors.keepalive && <p className="mt-1 text-xs text-red-600">{errors.keepalive}</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: WireGuard 密钥与 client_id 换算 */}
      <div className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => toggle('keys')}
          aria-expanded={openSections.keys}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>3. 密钥与 Reserved 换算（仅本地）</span>
          {openSections.keys ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </button>
        {openSections.keys && (
          <div className="space-y-3 px-4 pb-4">
            <div>
              <label htmlFor="cfg-client-id" className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                <span>Cloudflare client_id (Base64)</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {reservedResult.ok
                    ? `[${reservedResult.bytes.join(', ')}]`
                    : '格式无效'}
                </span>
              </label>
              <input
                id="cfg-client-id"
                type="text"
                value={config.clientId}
                onChange={(e) => onChange('clientId', e.target.value)}
                placeholder="例如 AQID（留空输出 [0, 0, 0]）"
                className={`${inputBase} font-mono text-xs ${errors.clientId ? 'border-red-500' : 'border-slate-300'}`}
              />
              {errors.clientId ? (
                <p className="mt-1 text-xs text-red-600">{errors.clientId}</p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  纯浏览器本地解码，自动写入 Xray 与 sing-box 的 reserved 字段。
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cfg-privkey" className="mb-1 block text-xs font-medium text-slate-700">
                WireGuard Private Key（可选）
              </label>
              <input
                id="cfg-privkey"
                type="password"
                autoComplete="off"
                value={config.privateKey}
                onChange={(e) => onChange('privateKey', e.target.value)}
                placeholder="留空则输出 <YOUR_PRIVATE_KEY> 占位符"
                className={`${inputBase} font-mono text-xs ${errors.privateKey ? 'border-red-500' : 'border-slate-300'}`}
              />
              <p className={`mt-1 text-[11px] ${errors.privateKey ? 'text-red-600' : 'text-slate-500'}`}>
                {errors.privateKey || keyStatus.message}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Section 4: Xray / sing-box 输出选项 */}
      <div>
        <button
          type="button"
          onClick={() => toggle('clients')}
          aria-expanded={openSections.clients}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>4. Xray / sing-box 与进阶选项</span>
          {openSections.clients ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </button>
        {openSections.clients && (
          <div className="space-y-3 px-4 pb-5">
            <div>
              <label htmlFor="cfg-sb-schema" className="mb-1 block text-xs font-medium text-slate-700">
                sing-box 配置语法
              </label>
              <select
                id="cfg-sb-schema"
                value={config.singboxSchema}
                onChange={(e) => onChange('singboxSchema', e.target.value as SingboxSchema)}
                className={`${inputBase} border-slate-300 text-xs`}
              >
                <option value="endpoint-1.11">1.11+ endpoints 新语法</option>
                <option value="legacy-outbound">旧版 outbounds 语法</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-tag" className="mb-1 block text-xs font-medium text-slate-700">
                  出站 Tag
                </label>
                <input
                  id="cfg-tag"
                  type="text"
                  value={config.outboundTag}
                  onChange={(e) => onChange('outboundTag', e.target.value)}
                  className={`${inputBase} font-mono text-xs border-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="cfg-prio" className="mb-1 block text-xs font-medium text-slate-700">
                  系统栈优先级
                </label>
                <select
                  id="cfg-prio"
                  value={config.stackPriority}
                  onChange={(e) => onChange('stackPriority', e.target.value as StackPriority)}
                  className={`${inputBase} border-slate-300 text-xs`}
                >
                  <option value="keep">保持系统默认</option>
                  <option value="ipv4">IPv4 优先</option>
                  <option value="ipv6">IPv6 优先</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cfg-dns" className="mb-1 block text-xs font-medium text-slate-700">
                WireGuard DNS
              </label>
              <input
                id="cfg-dns"
                type="text"
                value={config.dnsServers}
                onChange={(e) => onChange('dnsServers', e.target.value)}
                className={`${inputBase} font-mono text-xs border-slate-300`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-proxy-user" className="mb-1 block text-xs font-medium text-slate-700">
                  代理用户名（可选）
                </label>
                <input
                  id="cfg-proxy-user"
                  type="text"
                  value={config.proxyUsername}
                  onChange={(e) => onChange('proxyUsername', e.target.value)}
                  className={`${inputBase} font-mono text-xs border-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="cfg-proxy-pass" className="mb-1 block text-xs font-medium text-slate-700">
                  代理密码（可选）
                </label>
                <input
                  id="cfg-proxy-pass"
                  type="password"
                  autoComplete="new-password"
                  value={config.proxyPassword}
                  onChange={(e) => onChange('proxyPassword', e.target.value)}
                  className={`${inputBase} font-mono text-xs border-slate-300`}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
