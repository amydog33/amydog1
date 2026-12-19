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

export const QUICK_ACTIONS: QuickActionMeta[] = [
  { id: 'list', label: '节点显示命令：list', hint: '查看全部已部署节点与订阅链接' },
  { id: 'del', label: '卸载脚本命令：del', hint: '停止服务并清理全部配置' },
  { id: 'upx', label: '升级Xray内核：upx', hint: '拉取并校验 Xray-core 官方二进制' },
  { id: 'ups', label: '升级Singbox内核：ups', hint: '拉取并校验 sing-box 官方二进制' },
  { id: 'upa', label: '升级Argo内核：upa', hint: '拉取并校验 cloudflared 官方二进制' },
  { id: 'res', label: '重启脚本命令：res', hint: '重启全部 NetBoxKit 服务' },
  { id: 'rep', label: '调整并更新脚本（注：所有变量设置完成后再点击）：rep', hint: '按当前变量重新应用配置并重启' },
];

export function collectEnvAssignments(config: NetBoxKitConfig): string[] {
  const vars: string[] = [];

  for (const key of ALL_PROTOCOL_KEYS) {
    if (config[key].enabled) {
      vars.push(`${key}="${config[key].port}"`);
    }
  }

  if (config.uuid.trim()) vars.push(`uuid="${config.uuid.trim()}"`);
  if (config.reym.trim() && config.reym.trim() !== 'www.microsoft.com') {
    vars.push(`reym="${config.reym.trim()}"`);
  }
  if (config.hypt.enabled && config.hyjpt.trim()) {
    vars.push(`hyjpt="${config.hyjpt.trim()}"`);
  }
  if (config.cdnym.trim()) vars.push(`cdnym="${config.cdnym.trim()}"`);
  if (config.cfip.trim() && config.cfip.trim() !== 'www.visa.com.sg') {
    vars.push(`cfip="${config.cfip.trim()}"`);
  }
  if (config.warpMode) vars.push(`warp="${config.warpMode}"`);
  if (config.ippz !== 'auto') vars.push(`ippz="${config.ippz}"`);
  if (config.openAllPorts) vars.push('oap="yes"');
  if (config.nodeName.trim() && config.nodeName.trim() !== 'private-vps') {
    vars.push(`name="${config.nodeName.trim()}"`);
  }

  if (config.subEnabled) {
    vars.push('sub="yes"');
    if (config.subId.trim()) vars.push(`subid="${config.subId.trim()}"`);
    if (validatePort(config.subPort)) vars.push(`subpt="${config.subPort}"`);
  }

  if (config.argoMode !== 'off') {
    vars.push(`argo="${config.argoTarget}"`);
    vars.push(`argo_mode="${config.argoMode}"`);
    if (config.argoProtocol === 'quic') vars.push('agqc="quic"');
    if (config.argoMode === 'fixed') {
      if (config.argoDomain.trim()) vars.push(`agn="${config.argoDomain.trim()}"`);
      if (config.argoToken.trim()) vars.push(`agk="${config.argoToken.trim()}"`);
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

  const hasAnyProtocol = pairs.some(([k]) => (ALL_PROTOCOL_KEYS as string[]).includes(k));
  if (hasAnyProtocol) {
    for (const k of ALL_PROTOCOL_KEYS) {
      next[k] = { ...next[k], enabled: false };
    }
  }

  for (const [rawKey, rawVal] of pairs) {
    const key = rawKey.toLowerCase();
    const val = rawVal.trim();

    if ((ALL_PROTOCOL_KEYS as string[]).includes(key)) {
      const pKey = key as ProtocolKey;
      const num = Number(val);
      if (val && validatePort(num)) {
        next[pKey] = { enabled: true, port: num };
      } else {
        next[pKey] = { ...next[pKey], enabled: true };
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
        if (val) {
          next.reym = val;
          matchedCount += 1;
        }
        break;
      case 'hyjpt':
        next.hyjpt = val;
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
