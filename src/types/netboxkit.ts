export type ArgoMode = 'off' | 'temp' | 'fixed';
export type ArgoProtocol = 'http2' | 'quic';
export type ArgoTarget = 'vmpt' | 'vwpt' | 'vxpt';
export type StackPriority = 'auto' | 'ipv4' | 'ipv6';
export type CommandTool = 'curl' | 'wget';
export type FileLanguage =
  | 'bash'
  | 'json'
  | 'ini'
  | 'yaml'
  | 'markdown'
  | 'dockerfile'
  | 'html'
  | 'javascript'
  | 'text';
export type AppView = 'shortcut' | 'workbench' | 'audit' | 'guide';

/**
 * NetBoxKit 的 15 种 WARP 出站组合 + 默认服务器本地出站（""）
 * s = sing-box WARP双栈, s4 = IPv4, s6 = IPv6
 * x = Xray WARP双栈, x4 = IPv4, x6 = IPv6
 */
export type WarpComboMode =
  | ''
  | 's'
  | 's4'
  | 's6'
  | 'x'
  | 'x4'
  | 'x6'
  | 'sx'
  | 's4x4'
  | 's6x6'
  | 's4x6'
  | 's6x4'
  | 's4x'
  | 's6x'
  | 'sx4'
  | 'sx6';

export type ProtocolKey =
  | 'vlpt'
  | 'xhpt'
  | 'vxpt'
  | 'vwpt'
  | 'xupt'
  | 'xcpt'
  | 'vmpt'
  | 'hypt'
  | 'tupt'
  | 'anpt'
  | 'snpt'
  | 'nvpt'
  | 'arpt'
  | 'sspt'
  | 'sopt';

export interface ProtocolToggle {
  enabled: boolean;
  port: number;
}

export interface NetBoxKitConfig {
  /** 用户自己的私有/自控 GitHub / GitLab / Gitea HTTPS 仓库地址 */
  repoUrl: string;
  /** 建议锁定 Release Tag 或 40 位 Commit SHA */
  repoBranch: string;
  /** VPS 终端快捷管理命令 */
  commandAlias: string;
  /** 一键命令拉取工具 */
  commandTool: CommandTool;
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
  /** CF 解析 IP 的域名（cdnym） */
  cdnym: string;
  /** 出站 IP 栈优先级（ippz） */
  ippz: StackPriority;
  /** 当前系统开放所有端口（oap） */
  openAllPorts: boolean;
  /** 固定官方上游版本 */
  xrayVersion: string;
  singboxVersion: string;
  cloudflaredVersion: string;
  wgcfVersion: string;

  /** Xray 内核协议（6 个） */
  vlpt: ProtocolToggle; // Vless-tcp-reality-vision-enc
  xhpt: ProtocolToggle; // Vless-xhttp-reality-vision-enc
  vxpt: ProtocolToggle; // Vless-xhttp-vision-enc
  vwpt: ProtocolToggle; // Vless-ws-enc
  xupt: ProtocolToggle; // Vless-xhttp-tls-UDP
  xcpt: ProtocolToggle; // Vless-xhttp-tls-TCP/UDP

  /** sing-box 内核协议（9 个） */
  vmpt: ProtocolToggle; // Vmess-ws
  hypt: ProtocolToggle; // Hysteria2
  hyjpt: string; // Hysteria2 端口跳跃（支持范围与单端口混用，如 24500-24550）
  tupt: ProtocolToggle; // Tuic v5
  anpt: ProtocolToggle; // AnyTLS
  snpt: ProtocolToggle; // Snell-v6
  nvpt: ProtocolToggle; // Naiveproxy
  arpt: ProtocolToggle; // Any-reality
  sspt: ProtocolToggle; // Shadowsocks-2022
  sopt: ProtocolToggle; // Socks5（默认仅 127.0.0.1）

  /** Clash/Mihomo、Singbox、聚合单节点订阅设置 */
  subEnabled: boolean;
  subId: string;
  subPort: number;

  /** Cloudflare Argo 临时/固定隧道 CDN */
  argoMode: ArgoMode;
  argoProtocol: ArgoProtocol;
  argoTarget: ArgoTarget;
  argoDomain: string; // agn
  argoToken: string; // agk

  /** WARP 15 种出站组合 */
  warpMode: WarpComboMode;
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
  group: '快捷站与脚本' | 'PaaS 与容器' | '内核与隧道配置' | '完整性与审计' | '文档';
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
  config: NetBoxKitConfig;
}

export const CLOUDFLARE_WARP_PUBLIC_KEY = 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=';

export interface RealitySniPreset {
  value: string;
  label: string;
}

/**
 * Reality 伪装域名预设列表（默认留空即使用微软 www.microsoft.com；
 * 其余均筛选自支持 TLS 1.3 + HTTP/2 且相对小众、国际合规安全的企业/开源基础设施域名）
 */
export const REALITY_SNI_PRESETS: RealitySniPreset[] = [
  { value: '', label: '默认 · www.microsoft.com（微软）' },
  { value: 'www.cisco.com', label: 'www.cisco.com（思科企业网络）' },
  { value: 'www.oracle.com', label: 'www.oracle.com（甲骨文）' },
  { value: 'www.sap.com', label: 'www.sap.com（SAP 企业软件）' },
  { value: 'www.siemens.com', label: 'www.siemens.com（西门子工业）' },
  { value: 'www.jetbrains.com', label: 'www.jetbrains.com（JetBrains 开发）' },
  { value: 'www.qt.io', label: 'www.qt.io（Qt 跨平台框架）' },
  { value: 'www.canonical.com', label: 'www.canonical.com（Canonical / Ubuntu）' },
  { value: 'www.redhat.com', label: 'www.redhat.com（Red Hat 红帽）' },
  { value: 'www.unity.com', label: 'www.unity.com（Unity 引擎）' },
  { value: 'www.arduino.cc', label: 'www.arduino.cc（Arduino 开源硬件）' },
  { value: 'www.synology.com', label: 'www.synology.com（群晖 Synology）' },
  { value: 'www.asus.com', label: 'www.asus.com（华硕国际）' },
  { value: 'www.logitech.com', label: 'www.logitech.com（罗技国际）' },
];

export const DEFAULT_CONFIG: NetBoxKitConfig = {
  repoUrl: 'https://github.com/amydog33/amydog1',
  repoBranch: 'main',
  commandAlias: 'nbk',
  commandTool: 'curl',
  nodeName: '',
  serverHost: '',
  uuid: '',
  reym: '',
  shortId: '',
  cfip: '',
  cdnym: '',
  ippz: 'auto',
  openAllPorts: false,

  xrayVersion: 'v26.11.9',
  singboxVersion: 'v1.14.0',
  cloudflaredVersion: '2026.9.3',
  wgcfVersion: 'v2.2.32',

  // Xray (6)
  vlpt: { enabled: false, port: 0 },
  xhpt: { enabled: false, port: 0 },
  vxpt: { enabled: false, port: 0 },
  vwpt: { enabled: false, port: 0 },
  xupt: { enabled: false, port: 0 },
  xcpt: { enabled: false, port: 0 },

  // sing-box (9)
  vmpt: { enabled: false, port: 0 },
  hypt: { enabled: false, port: 0 },
  hyjpt: '',
  tupt: { enabled: false, port: 0 },
  anpt: { enabled: false, port: 0 },
  snpt: { enabled: false, port: 0 },
  nvpt: { enabled: false, port: 0 },
  arpt: { enabled: false, port: 0 },
  sspt: { enabled: false, port: 0 },
  sopt: { enabled: false, port: 0 },

  subEnabled: false,
  subId: '',
  subPort: 0,

  argoMode: 'off',
  argoProtocol: 'http2',
  argoTarget: 'vmpt',
  argoDomain: '',
  argoToken: '',

  warpMode: '',
  warpEndpoint: 'engage.cloudflareclient.com:2408',
  warpMtu: 1280,
  warpClientId: '',
  warpPrivateKey: '',
  warpIpv4: '172.16.0.2/32',
  warpIpv6: '2606:4700:110:8a36:xxxx:xxxx:xxxx:xxxx/128',
  warpPeerPublicKey: CLOUDFLARE_WARP_PUBLIC_KEY,
};

export interface ProtocolMeta {
  key: ProtocolKey;
  label: string;
  core: 'Xray' | 'sing-box';
  placeholder: string;
  note: string;
}

export const ALL_PROTOCOL_KEYS: ProtocolKey[] = [
  'vlpt',
  'xhpt',
  'vxpt',
  'vwpt',
  'xupt',
  'xcpt',
  'vmpt',
  'hypt',
  'tupt',
  'anpt',
  'snpt',
  'nvpt',
  'arpt',
  'sspt',
  'sopt',
];

export const XRAY_PROTOCOLS: ProtocolMeta[] = [
  { key: 'vlpt', label: 'Vless-tcp-reality-vision-enc', core: 'Xray', placeholder: '留空则随机端口', note: '直连推荐 · 免域名' },
  { key: 'xhpt', label: 'Vless-xhttp-reality-vision-enc', core: 'Xray', placeholder: '留空则随机端口', note: '抗干扰 · 免域名' },
  { key: 'vxpt', label: 'Vless-xhttp-vision-enc', core: 'Xray', placeholder: '留空则随机端口（直连或 Argo）', note: '直连 / Argo 回源' },
  { key: 'vwpt', label: 'Vless-ws-enc', core: 'Xray', placeholder: '留空则随机端口（直连或 Argo）', note: '直连 / Argo 回源' },
  { key: 'xupt', label: 'Vless-xhttp-tls-UDP', core: 'Xray', placeholder: '留空则随机端口', note: 'HTTP/3 UDP · 自签TLS' },
  { key: 'xcpt', label: 'Vless-xhttp-tls-TCP/UDP', core: 'Xray', placeholder: '留空则随机端口（443+域名可用）', note: '双传输 · 自签TLS' },
];

export const SINGBOX_PROTOCOLS: ProtocolMeta[] = [
  { key: 'vmpt', label: 'Vmess-ws', core: 'sing-box', placeholder: '留空则随机端口（直连或 Argo）', note: '直连 / Argo 推荐' },
  { key: 'hypt', label: 'Hysteria2', core: 'sing-box', placeholder: '留空则随机端口', note: 'UDP 高速 · 跳跃端口' },
  { key: 'tupt', label: 'Tuic', core: 'sing-box', placeholder: '留空则随机端口', note: 'QUIC · BBR' },
  { key: 'anpt', label: 'AnyTLS', core: 'sing-box', placeholder: '留空则随机端口', note: '轻量伪装 · TLS' },
  { key: 'snpt', label: 'Snell-v6', core: 'sing-box', placeholder: '留空则随机端口', note: 'Snell v6 原生入站' },
  { key: 'nvpt', label: 'Naiveproxy', core: 'sing-box', placeholder: '留空则随机端口（TCP+UDP）', note: 'HTTPS 伪装 · 自签/域名' },
  { key: 'arpt', label: 'Any-reality', core: 'sing-box', placeholder: '留空则随机端口', note: 'AnyTLS + Reality' },
  { key: 'sspt', label: 'Shadowsocks-2022', core: 'sing-box', placeholder: '留空则随机端口', note: 'AEAD-2022 · TCP+UDP' },
  { key: 'sopt', label: 'Socks5', core: 'sing-box', placeholder: '留空则随机端口（默认仅 127.0.0.1）', note: '仅 127.0.0.1 回环' },
];

export const PROTOCOL_CATALOG: ProtocolMeta[] = [...XRAY_PROTOCOLS, ...SINGBOX_PROTOCOLS];

export interface WarpComboOption {
  value: WarpComboMode;
  label: string;
  sbWarp: 'none' | 'dual' | 'v4' | 'v6';
  xrayWarp: 'none' | 'dual' | 'v4' | 'v6';
}

export const WARP_COMBO_OPTIONS: WarpComboOption[] = [
  { value: '', label: '默认 服务器本地IP出站', sbWarp: 'none', xrayWarp: 'none' },
  { value: 's', label: '1. Sing-box WARP 双栈 / Xray 本地', sbWarp: 'dual', xrayWarp: 'none' },
  { value: 's4', label: '2. Sing-box WARP IPv4 / Xray 本地', sbWarp: 'v4', xrayWarp: 'none' },
  { value: 's6', label: '3. Sing-box WARP IPv6 / Xray 本地', sbWarp: 'v6', xrayWarp: 'none' },
  { value: 'x', label: '4. Sing-box 本地 / Xray WARP 双栈', sbWarp: 'none', xrayWarp: 'dual' },
  { value: 'x4', label: '5. Sing-box 本地 / Xray WARP IPv4', sbWarp: 'none', xrayWarp: 'v4' },
  { value: 'x6', label: '6. Sing-box 本地 / Xray WARP IPv6', sbWarp: 'none', xrayWarp: 'v6' },
  { value: 'sx', label: '7. 双核均走 WARP 双栈 (IPv4+IPv6)', sbWarp: 'dual', xrayWarp: 'dual' },
  { value: 's4x4', label: '8. Sing-box IPv4 / Xray IPv4', sbWarp: 'v4', xrayWarp: 'v4' },
  { value: 's6x6', label: '9. Sing-box IPv6 / Xray IPv6', sbWarp: 'v6', xrayWarp: 'v6' },
  { value: 's4x6', label: '10. Sing-box IPv4 / Xray IPv6', sbWarp: 'v4', xrayWarp: 'v6' },
  { value: 's6x4', label: '11. Sing-box IPv6 / Xray IPv4', sbWarp: 'v6', xrayWarp: 'v4' },
  { value: 's4x', label: '12. Sing-box IPv4 / Xray 双栈', sbWarp: 'v4', xrayWarp: 'dual' },
  { value: 's6x', label: '13. Sing-box IPv6 / Xray 双栈', sbWarp: 'v6', xrayWarp: 'dual' },
  { value: 'sx4', label: '14. Sing-box 双栈 / Xray IPv4', sbWarp: 'dual', xrayWarp: 'v4' },
  { value: 'sx6', label: '15. Sing-box 双栈 / Xray IPv6', sbWarp: 'dual', xrayWarp: 'v6' },
];

export function getWarpCombo(mode: WarpComboMode): WarpComboOption {
  return WARP_COMBO_OPTIONS.find((o) => o.value === mode) ?? WARP_COMBO_OPTIONS[0];
}
