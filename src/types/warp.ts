export type BackendMode = 'wireproxy' | 'wgcf-dual' | 'wgcf-v4' | 'wgcf-v6';
export type SingboxSchema = 'endpoint-1.11' | 'legacy-outbound';
export type StackPriority = 'keep' | 'ipv4' | 'ipv6';
export type RoutingMode = 'policy-safe' | 'global-table';
export type FileLanguage = 'bash' | 'json' | 'ini' | 'yaml' | 'markdown' | 'text';
export type AppView = 'workbench' | 'audit' | 'guide';

export interface WarpConfig {
  /** 用户自己的私有/自控 GitHub 或 Gitea 仓库地址，例如 https://github.com/myname/private-warp */
  repoUrl: string;
  /** 分支名，推荐锁定 tag 或 commit，默认 main */
  repoBranch: string;
  /** 终端快捷命令别名，例如 pwarp */
  commandAlias: string;
  /** 默认部署后端模式 */
  backendMode: BackendMode;
  /** WireGuard 虚拟网卡名称 */
  interfaceName: string;
  /** 默认首选 Endpoint */
  endpoint: string;
  /** MTU，WARP 推荐 1280 */
  mtu: number;
  /** Keepalive 间隔（秒） */
  keepalive: number;
  /** 默认 DNS 地址 */
  dnsServers: string;
  /** 本地 WireProxy SOCKS5 监听地址（默认强制 127.0.0.1 防止暴露公网） */
  socksBindHost: string;
  /** 本地 WireProxy SOCKS5 端口 */
  socksPort: number;
  /** 可选启用本地 HTTP 代理端口 */
  enableHttpProxy: boolean;
  /** HTTP 代理端口 */
  httpPort: number;
  /** 可选 SOCKS5 用户名 */
  proxyUsername: string;
  /** 可选 SOCKS5 密码 */
  proxyPassword: string;
  /** 是否使用策略路由防止 SSH 失联 */
  routingMode: RoutingMode;
  /** 系统 IPv4/IPv6 出站优先级 */
  stackPriority: StackPriority;
  /** 固定的 wgcf 官方发布版本 */
  wgcfVersion: string;
  /** 固定的 wireproxy 官方发布版本 */
  wireproxyVersion: string;
  /** sing-box 配置格式 */
  singboxSchema: SingboxSchema;
  /** Xray 出站 tag */
  outboundTag: string;
  /** 可选：自定义 WireGuard 私钥（留空则生成安全占位符） */
  privateKey: string;
  /** 可选：Cloudflare 分配的 IPv4 内网地址 */
  wgIpv4: string;
  /** 可选：Cloudflare 分配的 IPv6 内网地址 */
  wgIpv6: string;
  /** 可选：Cloudflare client_id (Base64)，用于自动换算 reserved 三字节数组 */
  clientId: string;
  /** Cloudflare 官方 WireGuard 公钥 */
  peerPublicKey: string;
}

export interface GeneratedFile {
  path: string;
  displayName: string;
  group: '核心脚本' | '客户端配置' | '完整性与审计' | '文档';
  language: FileLanguage;
  description: string;
  content: string;
  sha256: string;
  lines: number;
  bytes: number;
}

export type AuditSeverity = 'pass' | 'warn' | 'fail';

export interface AuditItem {
  id: string;
  title: string;
  issueRef: string;
  status: AuditSeverity;
  summary: string;
  detail: string;
  affectedFiles: string[];
}

export interface SavedProfile {
  id: string;
  name: string;
  updatedAt: string;
  config: WarpConfig;
}

export const CLOUDFLARE_WARP_PUBLIC_KEY = 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=';

export const DEFAULT_CONFIG: WarpConfig = {
  repoUrl: 'https://github.com/your-name/private-warp',
  repoBranch: 'main',
  commandAlias: 'pwarp',
  backendMode: 'wireproxy',
  interfaceName: 'warp0',
  endpoint: 'engage.cloudflareclient.com:2408',
  mtu: 1280,
  keepalive: 25,
  dnsServers: '1.1.1.1, 2606:4700:4700::1111',
  socksBindHost: '127.0.0.1',
  socksPort: 40000,
  enableHttpProxy: true,
  httpPort: 40001,
  proxyUsername: '',
  proxyPassword: '',
  routingMode: 'policy-safe',
  stackPriority: 'keep',
  wgcfVersion: 'v2.2.32',
  wireproxyVersion: 'v1.1.3',
  singboxSchema: 'endpoint-1.11',
  outboundTag: 'warp-out',
  privateKey: '',
  wgIpv4: '172.16.0.2/32',
  wgIpv6: '2606:4700:110:8a36:xxxx:xxxx:xxxx:xxxx/128',
  clientId: '',
  peerPublicKey: CLOUDFLARE_WARP_PUBLIC_KEY,
};
