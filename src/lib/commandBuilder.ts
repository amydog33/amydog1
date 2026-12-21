import {
  ALL_PROTOCOL_KEYS,
  WARP_COMBO_OPTIONS,
  type NetBoxKitConfig,
  type ArgoTarget,
  type CommandTool,
  type ProtocolKey,
  type WarpComboMode,
} from '../types/netboxkit';
import { normalizeRepoRawBase, validatePort } from './crypto';

export type QuickAction = 'list' | 'del' | 'upx' | 'ups' | 'upa' | 'res' | 'rep';

export interface QuickActionMeta {
  id: QuickAction;
  label: string;
  hint: string;
}

export interface QuickPreset {
  id: 'direct-dual' | 'cdn-argo' | 'reality-suite' | 'xray-all';
  label: string;
  desc: string;
  apply: (base: NetBoxKitConfig) => NetBoxKitConfig;
}

export const QUICK_PRESETS: QuickPreset[] = [
  {
    id: 'direct-dual',
    label: '直连双拼 (Reality + HY2)',
    desc: '启用 xhpt + hypt（部署自动分配随机端口）',
    apply: (base) => ({
      ...base,
      xhpt: { ...base.xhpt, enabled: true },
      hypt: { ...base.hypt, enabled: true },
    }),
  },
  {
    id: 'cdn-argo',
    label: 'Argo 防失联 (VMess + 临时隧道)',
    desc: '启用 vmpt 并开启 Argo 临时隧道',
    apply: (base) => ({
      ...base,
      vmpt: { ...base.vmpt, enabled: true },
      argoMode: base.argoMode === 'off' ? 'temp' : base.argoMode,
      argoTarget: 'vmpt',
    }),
  },
  {
    id: 'reality-suite',
    label: '双核抗封锁 (VLESS + AnyTLS Reality)',
    desc: '启用 vlpt + xhpt + arpt',
    apply: (base) => ({
      ...base,
      vlpt: { ...base.vlpt, enabled: true },
      xhpt: { ...base.xhpt, enabled: true },
      arpt: { ...base.arpt, enabled: true },
    }),
  },
  {
    id: 'xray-all',
    label: '经典直连四件套',
    desc: '启用 vlpt + hypt + tupt + sspt',
    apply: (base) => ({
      ...base,
      vlpt: { ...base.vlpt, enabled: true },
      hypt: { ...base.hypt, enabled: true },
      tupt: { ...base.tupt, enabled: true },
      sspt: { ...base.sspt, enabled: true },
    }),
  },
];

export const QUICK_ACTIONS: QuickActionMeta[] = [
  { id: 'list', label: '节点显示命令：list', hint: '查看全部已部署节点与订阅链接' },
  { id: 'del', label: '卸载脚本命令：del', hint: '停止服务并清理全部配置' },
  { id: 'upx', label: '升级Xray内核：upx', hint: '拉取并校验 Xray-core 官方二进制' },
  { id: 'ups', label: '升级Singbox内核：ups', hint: '拉取并校验 sing-box 官方二进制' },
  { id: 'upa', label: '升级Argo内核：upa', hint: '拉取并校验 cloudflared 官方二进制' },
  { id: 'res', label: '重启脚本命令：res', hint: '重启全部 NetBoxKit 服务' },
  { id: 'rep', label: '调整并更新脚本（注：所有变量设置完成后再点击）：rep', hint: '按当前变量重新应用配置并重启' },
];

function quoteEnvVal(val: string): string {
  return val
    .replace(/[\r\n\0]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/`/g, '\\`');
}

export function collectEnvAssignments(config: NetBoxKitConfig): string[] {
  const vars: string[] = [];

  for (const key of ALL_PROTOCOL_KEYS) {
    if (config[key].enabled) {
      const portStr = validatePort(config[key].port) ? String(config[key].port) : '';
      vars.push(`${key}="${portStr}"`);
    }
  }

  if (config.uuid.trim()) vars.push(`uuid="${quoteEnvVal(config.uuid.trim())}"`);
  if (config.reym.trim()) {
    vars.push(`reym="${quoteEnvVal(config.reym.trim())}"`);
  }
  if (config.hypt.enabled && config.hyjpt.trim()) {
    vars.push(`hyjpt="${quoteEnvVal(config.hyjpt.trim())}"`);
  }
  if (config.cdnym.trim()) vars.push(`cdnym="${quoteEnvVal(config.cdnym.trim())}"`);
  if (config.cfip.trim()) {
    vars.push(`cfip="${quoteEnvVal(config.cfip.trim())}"`);
  }
  if (config.warpMode) vars.push(`warp="${quoteEnvVal(config.warpMode)}"`);
  if (config.ippz !== 'auto') vars.push(`ippz="${quoteEnvVal(config.ippz)}"`);
  if (config.openAllPorts) vars.push('oap="yes"');
  if (config.nodeName.trim()) {
    vars.push(`name="${quoteEnvVal(config.nodeName.trim())}"`);
  }

  if (config.subEnabled) {
    vars.push('sub="yes"');
    if (config.subId.trim()) vars.push(`subid="${quoteEnvVal(config.subId.trim())}"`);
    if (validatePort(config.subPort)) vars.push(`subpt="${config.subPort}"`);
  }

  if (config.argoMode !== 'off') {
    vars.push(`argo="${quoteEnvVal(config.argoTarget)}"`);
    vars.push(`argo_mode="${quoteEnvVal(config.argoMode)}"`);
    if (config.argoProtocol === 'quic') vars.push('agqc="quic"');
    if (config.argoMode === 'fixed') {
      if (config.argoDomain.trim()) vars.push(`agn="${quoteEnvVal(config.argoDomain.trim())}"`);
      if (config.argoToken.trim()) vars.push(`agk="${quoteEnvVal(config.argoToken.trim())}"`);
    }
  }

  return vars;
}

export function isPlaceholderRepoUrl(repoUrl: string): boolean {
  return /your-name\/private-netboxkit|example\.com/i.test(repoUrl.trim());
}

export function isGitHostUrl(repoUrl: string): boolean {
  try {
    const u = new URL(repoUrl.trim());
    return (
      u.hostname === 'github.com' ||
      u.hostname.includes('gitlab.com') ||
      /\/[^/]+\/[^/]+/.test(u.pathname)
    );
  } catch {
    return false;
  }
}

export function resolveScriptUrl(repoUrl: string, branch: string, directOrigin?: string): string {
  if (directOrigin) {
    return `${directOrigin.replace(/\/+$/, '')}/netbox.sh`;
  }
  const trimmed = repoUrl.trim().replace(/\/+$/, '');
  if (!isGitHostUrl(trimmed)) {
    return `${trimmed}/netbox.sh`;
  }
  return `${normalizeRepoRawBase(trimmed, branch)}/netbox.sh`;
}

export function buildOneClickCommand(
  config: NetBoxKitConfig,
  action: '' | 'rep' = '',
  directOrigin?: string,
): string {
  const scriptUrl = resolveScriptUrl(config.repoUrl, config.repoBranch, directOrigin);
  const vars = collectEnvAssignments(config);
  const prefix = vars.length > 0 ? `${vars.join(' ')} ` : '';
  const tail = action ? ` ${action}` : '';

  const isHttps = scriptUrl.startsWith('https://');
  if (config.commandTool === 'wget') {
    const tlsFlags = isHttps ? ' --https-only --secure-protocol=TLSv1_2' : '';
    return `${prefix}bash <(wget -qO-${tlsFlags} ${scriptUrl})${tail}`;
  }
  const tlsFlags = isHttps ? " --proto '=https' --tlsv1.2" : '';
  return `${prefix}bash <(curl -fsSL${tlsFlags} ${scriptUrl})${tail}`;
}

export function buildQuickActionCommand(
  config: NetBoxKitConfig,
  action: QuickAction,
  directOrigin?: string,
): string {
  if (action === 'rep') {
    return buildOneClickCommand(config, 'rep', directOrigin);
  }
  const alias = config.commandAlias.trim() || 'nbk';
  return `${alias} ${action}`;
}

const VALID_WARP_VALUES = new Set<string>(WARP_COMBO_OPTIONS.map((o) => o.value));

/**
 * 反向解析粘贴回来的 NetBoxKit 一键命令，直接回填表单变量
 */
export function parseOneClickCommand(rawInput: string, base: NetBoxKitConfig): {
  config: NetBoxKitConfig;
  matchedCount: number;
} {
  const text = rawInput.trim();
  if (!text) return { config: base, matchedCount: 0 };

  let matchedCount = 0;
  const next: NetBoxKitConfig = { ...base };

  // Reset all protocols first only if command contains at least one protocol assignment
  const pairs: Array<[string, string]> = [];
  const kvRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)=(?:"([^"]*)"|'([^']*)'|([^\s;|&)]+))/g;
  let m: RegExpExecArray | null;
  while ((m = kvRegex.exec(text)) !== null) {
    pairs.push([m[1], m[2] ?? m[3] ?? m[4] ?? '']);
  }

  const PROTOCOL_ALIASES: Record<string, ProtocolKey> = {
    vlpt: 'vlpt',
    vless: 'vlpt',
    vl_pt: 'vlpt',
    xhpt: 'xhpt',
    xhttp: 'xhpt',
    xh_pt: 'xhpt',
    vxpt: 'vxpt',
    vless_xhttp: 'vxpt',
    vwpt: 'vwpt',
    vlws: 'vwpt',
    vless_ws: 'vwpt',
    xupt: 'xupt',
    xcpt: 'xcpt',
    vmpt: 'vmpt',
    vmess: 'vmpt',
    vm_pt: 'vmpt',
    hypt: 'hypt',
    hy2: 'hypt',
    hysteria2: 'hypt',
    tupt: 'tupt',
    tuic: 'tupt',
    anpt: 'anpt',
    anytls: 'anpt',
    snpt: 'snpt',
    snell: 'snpt',
    nvpt: 'nvpt',
    naive: 'nvpt',
    arpt: 'arpt',
    any_reality: 'arpt',
    sspt: 'sspt',
    ss: 'sspt',
    ss2022: 'sspt',
    sopt: 'sopt',
    socks: 'sopt',
    socks5: 'sopt',
  };

  const resolveAliasKey = (k: string): ProtocolKey | undefined => PROTOCOL_ALIASES[k];

  const hasAnyProtocol = pairs.some(([k]) => Boolean(resolveAliasKey(k.toLowerCase())));
  if (hasAnyProtocol) {
    for (const k of ALL_PROTOCOL_KEYS) {
      next[k] = { ...next[k], enabled: false };
    }
  }

  for (const [rawKey, rawVal] of pairs) {
    const key = rawKey.toLowerCase();
    const val = rawVal.trim();
    const mappedProto = resolveAliasKey(key);

    if (mappedProto) {
      const num = Number(val);
      if (val && validatePort(num)) {
        next[mappedProto] = { enabled: true, port: num };
      } else {
        next[mappedProto] = { ...next[mappedProto], enabled: true };
      }
      matchedCount += 1;
      continue;
    }

    switch (key) {
      case 'uuid':
        next.uuid = val;
        matchedCount += 1;
        break;
      case 'reym':
      case 'ym_vl_re':
      case 'sni':
        if (val) {
          next.reym = val;
          matchedCount += 1;
        }
        break;
      case 'hyjpt':
        next.hyjpt = val;
        if (val) next.hypt = { ...next.hypt, enabled: true };
        matchedCount += 1;
        break;
      case 'cdnym':
        next.cdnym = val;
        matchedCount += 1;
        break;
      case 'cfip':
        next.cfip = val;
        matchedCount += 1;
        break;
      case 'name':
        next.nodeName = val;
        matchedCount += 1;
        break;
      case 'warp':
        if (VALID_WARP_VALUES.has(val)) {
          next.warpMode = val as WarpComboMode;
          matchedCount += 1;
        }
        break;
      case 'ippz':
        if (val === '4' || val === 'ipv4') {
          next.ippz = 'ipv4';
          matchedCount += 1;
        } else if (val === '6' || val === 'ipv6') {
          next.ippz = 'ipv6';
          matchedCount += 1;
        } else if (val === 'auto') {
          next.ippz = 'auto';
          matchedCount += 1;
        }
        break;
      case 'oap':
        next.openAllPorts = val === 'yes' || val === '1' || val === 'true';
        matchedCount += 1;
        break;
      case 'sub':
        next.subEnabled = val !== '' && val !== 'no' && val !== '0' && val !== 'false';
        matchedCount += 1;
        break;
      case 'subid':
        next.subId = val;
        matchedCount += 1;
        break;
      case 'subpt': {
        const sp = Number(val);
        if (validatePort(sp)) {
          next.subPort = sp;
          matchedCount += 1;
        }
        break;
      }
      case 'argo':
        if (val === 'vmpt' || val === 'vwpt' || val === 'vxpt') {
          next.argoTarget = val as ArgoTarget;
          if (next.argoMode === 'off') next.argoMode = 'temp';
          matchedCount += 1;
        } else if (!val || val === 'off' || val === 'no') {
          next.argoMode = 'off';
          matchedCount += 1;
        }
        break;
      case 'argo_mode':
        if (val === 'off' || val === 'temp' || val === 'fixed') {
          next.argoMode = val;
          matchedCount += 1;
        }
        break;
      case 'agqc':
        if (val === 'quic' || val === 'udp') {
          next.argoProtocol = 'quic';
          matchedCount += 1;
        } else {
          next.argoProtocol = 'http2';
          matchedCount += 1;
        }
        break;
      case 'agn':
        next.argoDomain = val;
        if (val) next.argoMode = 'fixed';
        matchedCount += 1;
        break;
      case 'agk':
        next.argoToken = val;
        if (val) next.argoMode = 'fixed';
        matchedCount += 1;
        break;
      default:
        break;
    }
  }

  // Detect curl vs wget
  if (/\bwget\b/.test(text)) {
    next.commandTool = 'wget' as CommandTool;
  } else if (/\bcurl\b/.test(text)) {
    next.commandTool = 'curl' as CommandTool;
  }

  // Detect custom github raw repo URL if user pastes their own
  const rawGhMatch = text.match(/https:\/\/raw\.githubusercontent\.com\/([^/\s]+)\/([^/\s]+)\/([^/\s]+)\/netbox\.sh/);
  if (rawGhMatch) {
    next.repoUrl = `https://github.com/${rawGhMatch[1]}/${rawGhMatch[2]}`;
    next.repoBranch = rawGhMatch[3];
    matchedCount += 1;
  }

  return { config: next, matchedCount };
}
