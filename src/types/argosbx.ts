export type ArgoMode = 'off' | 'temp' | 'fixed';
export type ArgoProtocol = 'http2' | 'quic';
export type ArgoTarget = 'vmpt' | 'vwpt' | 'vxpt';
export type WarpRoutingMode = 'off' | 'split-media' | 'all-xray' | 'all-singbox' | 'all-both';
export type StackPriority = 'auto' | 'ipv4' | 'ipv6';
export type FileLanguage = 'bash' | 'json' | 'ini' | 'yaml' | 'markdown' | 'dockerfile' | 'text';
export type AppView = 'workbench' | 'audit' | 'guide';

export interface ProtocolToggle {
  enabled: boolean;
  port: number;
}

export interface ArgoSbxConfig {
  /** 用户自己的私有/自控 GitHub / GitLab / Gitea HTTPS 仓库地址 */
  repoUrl: string;
  /** 建议锁定 Release Tag 或 40 位 Commit SHA */
  repoBranch: string;
  /** VPS 终端快捷管理命令 */
  commandAlias: string;
  /** 节点名称前缀 */
  nodeName: string;
  /** 节点服务器地址（仅用于生成 URI 示例，留空输出 <SERVER_HOST>） */
  serverHost: string;
  /** 全局 UUID（留空输出 <YOUR_UUID> 或脚本部署时本地随机生成） */
  uuid: string;
  /** Reality 偷取目标域名（reym） */
  reym: string;
  /** Reality shortId（留空输出 8 位占位） */
  shortId: string;
  /** CDN 优选 IP 或域名（cfip） */
  cfip: string;
  /** 出站 IP 栈优先级 */
  ippz: StackPriority;
  /** 固定官方上游版本 */
  xrayVersion: string;
  singboxVersion: string;
  cloudflaredVersion: string;
  wgcfVersion: string;

  /** Xray 内核协议端口 */
  vlpt: ProtocolToggle; // VLESS-TCP-Reality
  xhpt: ProtocolToggle; // VLESS-XHTTP-Reality
  vxpt: ProtocolToggle; // VLESS-XHTTP (TLS/CDN/Argo)
  vwpt: ProtocolToggle; // VLESS-WS (CDN/Argo)

  /** sing-box 内核协议端口 */
  vmpt: ProtocolToggle; // VMess-WS (CDN/Argo)
  hypt: ProtocolToggle; // Hysteria2
  hyjpt: string; // Hysteria2 端口跳跃区间，例如 20000-20500
  tupt: ProtocolToggle; // TUIC v5
  anpt: ProtocolToggle; // AnyTLS
  sspt: ProtocolToggle; // Shadowsocks-2022
  sopt: ProtocolToggle; // SOCKS5（默认强制 127.0.0.1）

  /** 本地订阅输出 */
  subEnabled: boolean;
  subId: string;
  subPort: number;

  /** Cloudflare Argo 隧道 */
  argoMode: ArgoMode;
  argoProtocol: ArgoProtocol;
  argoTarget: ArgoTarget;
  argoDomain: string; // agn
  argoToken: string; // agk

  /** WARP 出站分流 */
  warpMode: WarpRoutingMode;
  warpEndpoint: string;
  warpMtu: number;
  warpClientId: string;
  warpPrivateKey: string;
  warpIpv4: string;
  warpIpv6: string;
  warpPeerPublicKey: string;
}

export interface GeneratedFile {
  path: string;
  displayName: string;
  group: '核心脚本' | '内核与隧道配置' | '容器与订阅' | '完整性与审计' | '文档';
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
  config: ArgoSbxConfig;
}

export const CLOUDFLARE_WARP_PUBLIC_KEY = 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=';

export const DEFAULT_CONFIG: ArgoSbxConfig = {
  repoUrl: 'https://github.com/your-name/private-argosbx',
  repoBranch: 'main',
  commandAlias: 'asbx',
  nodeName: 'private-vps',
  serverHost: '',
  uuid: '',
  reym: 'www.microsoft.com',
  shortId: 'a1b2c3d4',
  cfip: 'www.visa.com.sg',
  ippz: 'auto',

  xrayVersion: 'v26.10.31',
  singboxVersion: 'v1.13.0',
  cloudflaredVersion: '2026.9.3',
  wgcfVersion: 'v2.2.32',

  vlpt: { enabled: true, port: 443 },
  xhpt: { enabled: true, port: 8443 },
  vxpt: { enabled: false, port: 8001 },
  vwpt: { enabled: true, port: 8002 },

  vmpt: { enabled: true, port: 8003 },
  hypt: { enabled: true, port: 24443 },
  hyjpt: '24500-24550',
  tupt: { enabled: false, port: 25443 },
  anpt: { enabled: true, port: 26443 },
  sspt: { enabled: false, port: 27443 },
  sopt: { enabled: false, port: 40000 },

  subEnabled: true,
  subId: 'my-sub-token',
  subPort: 18080,

  argoMode: 'fixed',
  argoProtocol: 'http2',
  argoTarget: 'vmpt',
  argoDomain: 'argo.example.com',
  argoToken: '',

  warpMode: 'split-media',
  warpEndpoint: 'engage.cloudflareclient.com:2408',
  warpMtu: 1280,
  warpClientId: '',
  warpPrivateKey: '',
  warpIpv4: '172.16.0.2/32',
  warpIpv6: '2606:4700:110:8a36:xxxx:xxxx:xxxx:xxxx/128',
  warpPeerPublicKey: CLOUDFLARE_WARP_PUBLIC_KEY,
};

export interface ProtocolMeta {
  key: 'vlpt' | 'xhpt' | 'vxpt' | 'vwpt' | 'vmpt' | 'hypt' | 'tupt' | 'anpt' | 'sspt' | 'sopt';
  label: string;
  core: 'Xray' | 'sing-box';
  note: string;
}

export const PROTOCOL_CATALOG: ProtocolMeta[] = [
  { key: 'vlpt', label: 'VLESS-TCP-Reality', core: 'Xray', note: '直连推荐 · Vision' },
  { key: 'xhpt', label: 'VLESS-XHTTP-Reality', core: 'Xray', note: '抗干扰 · Reality' },
  { key: 'vxpt', label: 'VLESS-XHTTP', core: 'Xray', note: '可反代 / Argo' },
  { key: 'vwpt', label: 'VLESS-WS', core: 'Xray', note: '可反代 / Argo' },
  { key: 'vmpt', label: 'VMess-WS', core: 'sing-box', note: 'Argo 默认兼容性佳' },
  { key: 'hypt', label: 'Hysteria2', core: 'sing-box', note: 'UDP 高速 · 跳跃端口' },
  { key: 'tupt', label: 'TUIC v5', core: 'sing-box', note: 'QUIC · BBR' },
  { key: 'anpt', label: 'AnyTLS', core: 'sing-box', note: '轻量伪装 TLS' },
  { key: 'sspt', label: 'Shadowsocks-2022', core: 'sing-box', note: 'AEAD-2022' },
  { key: 'sopt', label: 'SOCKS5 本地', core: 'sing-box', note: '仅 127.0.0.1 回环' },
];
