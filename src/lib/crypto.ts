import { ALL_PROTOCOL_KEYS, type NetBoxKitConfig } from '../types/netboxkit.ts';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? utf8ToBytes(input) : input;
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes, 0);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64Strict(input: string): Uint8Array | null {
  const cleaned = input.trim();
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) return null;
  const output: number[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(cleaned[i]);
    const c1 = BASE64_CHARS.indexOf(cleaned[i + 1]);
    const c2 = cleaned[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(cleaned[i + 2]);
    const c3 = cleaned[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(cleaned[i + 3]);
    if (c0 === -1 || c1 === -1) return null;
    if (cleaned[i + 2] !== '=' && c2 === -1) return null;
    if (cleaned[i + 3] !== '=' && c3 === -1) return null;
    output.push((c0 << 2) | (c1 >> 4));
    if (c2 !== -1) output.push(((c1 & 0x0f) << 4) | (c2 >> 2));
    if (c3 !== -1) output.push(((c2 & 0x03) << 6) | c3);
  }
  return new Uint8Array(output);
}

export function encodeBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    result += BASE64_CHARS[b0 >> 2];
    result += BASE64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)];
    result += i + 1 < bytes.length ? BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)] : '=';
    result += i + 2 < bytes.length ? BASE64_CHARS[b2 & 0x3f] : '=';
  }
  return result;
}

export function encodeBase64Utf8(text: string): string {
  return encodeBase64(utf8ToBytes(text));
}

export type ReservedResult =
  | { ok: true; bytes: [number, number, number]; isEmpty: boolean }
  | { ok: false; error: string };

export function clientIdToReserved(clientId: string): ReservedResult {
  const trimmed = clientId.trim();
  if (!trimmed) return { ok: true, bytes: [0, 0, 0], isEmpty: true };
  const bytes = decodeBase64Strict(trimmed);
  if (!bytes || bytes.length !== 3) {
    return {
      ok: false,
      error: 'client_id 必须是解码后恰好 3 字节的 Base64（例如 AQID）。',
    };
  }
  return { ok: true, bytes: [bytes[0], bytes[1], bytes[2]], isEmpty: false };
}

export function reservedToClientId(bytes: [number, number, number]): string {
  return encodeBase64(new Uint8Array([bytes[0] & 0xff, bytes[1] & 0xff, bytes[2] & 0xff]));
}

export function validateWireGuardKey(key: string): {
  ok: boolean;
  isPlaceholder: boolean;
  message: string;
} {
  const trimmed = key.trim();
  if (!trimmed) {
    return { ok: true, isPlaceholder: true, message: '留空输出占位符 <YOUR_WARP_PRIVATE_KEY>' };
  }
  const decoded = decodeBase64Strict(trimmed);
  if (!decoded || decoded.length !== 32 || trimmed.length !== 44) {
    return {
      ok: false,
      isPlaceholder: false,
      message: 'WireGuard 密钥必须是 44 位 Base64（32 字节）。',
    };
  }
  return { ok: true, isPlaceholder: false, message: '格式有效（32 字节）' };
}

export function normalizeRepoRawBase(repoUrl: string, branch: string): string {
  const cleaned = repoUrl.trim().replace(/\/+$/, '').replace(/\.git$/, '');
  const safeBranch = branch.trim() || 'main';
  try {
    const url = new URL(cleaned);
    if (url.hostname === 'github.com') {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        return `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/${safeBranch}`;
      }
    }
    if (url.hostname.includes('gitlab.com')) {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        return `https://gitlab.com/${parts.join('/')}/-/raw/${safeBranch}`;
      }
    }
    return `${cleaned}/raw/branch/${safeBranch}`;
  } catch {
    return `${cleaned}/${safeBranch}`;
  }
}

export function validatePort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function validateUuid(uuid: string): boolean {
  if (!uuid.trim()) return true;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid.trim());
}

export function validateShortId(sid: string): boolean {
  if (!sid.trim()) return true;
  return /^[0-9a-fA-F]{2,16}$/.test(sid.trim()) && sid.trim().length % 2 === 0;
}

export function validatePortRange(range: string): boolean {
  const trimmed = range.trim();
  if (!trimmed) return true;
  // Support single range (24500-24550 or 24500:24550) or space-separated mix (123:456 789)
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    const rangeMatch = tok.match(/^(\d{1,5})[-:](\d{1,5})$/);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      if (!validatePort(a) || !validatePort(b) || a >= b) return false;
      continue;
    }
    if (/^\d{1,5}$/.test(tok)) {
      if (!validatePort(Number(tok))) return false;
      continue;
    }
    return false;
  }
  return true;
}

export function findDuplicatePorts(config: NetBoxKitConfig): number[] {
  const active: number[] = [];
  for (const k of ALL_PROTOCOL_KEYS) {
    if (config[k].enabled && validatePort(config[k].port)) {
      active.push(config[k].port);
    }
  }
  if (config.subEnabled && validatePort(config.subPort)) {
    active.push(config.subPort);
  }
  const seen = new Set<number>();
  const dupes = new Set<number>();
  for (const p of active) {
    if (seen.has(p)) dupes.add(p);
    seen.add(p);
  }
  return Array.from(dupes);
}

export function validateConfig(config: NetBoxKitConfig): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!config.repoUrl.trim()) {
    errors.repoUrl = '请输入你自己的私有或自控 HTTPS 仓库地址。';
  } else {
    try {
      const u = new URL(config.repoUrl.trim());
      if (u.protocol !== 'https:') {
        errors.repoUrl = '为避免中间人篡改，仓库地址必须使用 https:// 协议。';
      }
    } catch {
      errors.repoUrl = '仓库地址格式无效，请输入完整的 https:// URL。';
    }
  }

  if (!config.repoBranch.trim() || /\s/.test(config.repoBranch.trim())) {
    errors.repoBranch = '分支/Tag/Commit 不能为空或含空格。';
  }

  if (!/^[a-zA-Z][a-zA-Z0-9_-]{1,20}$/.test(config.commandAlias.trim())) {
    errors.commandAlias = '命令别名需以字母开头（2–21 位字母/数字/_/-）。';
  }

  if (!validateUuid(config.uuid)) {
    errors.uuid = 'UUID 格式无效，请填写标准 36 位 UUID 或留空。';
  }

  if (!validateShortId(config.shortId)) {
    errors.shortId = 'shortId 需为偶数位十六进制字符（2–16 位，如 a1b2c3d4）。';
  }

  if (config.reym.trim() && !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(config.reym.trim())) {
    errors.reym = '请输入有效的 Reality 目标域名（例如 www.microsoft.com）。';
  }

  if (config.hyjpt.trim() && !validatePortRange(config.hyjpt)) {
    errors.hyjpt = '跳跃端口格式需为 起始-结束（如 24500-24550）。';
  }

  const versionRegex = /^v?\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/;
  if (!versionRegex.test(config.xrayVersion.trim())) {
    errors.xrayVersion = 'Xray 版本需为固定版本号（如 v26.10.31），禁止 latest。';
  }
  if (!versionRegex.test(config.singboxVersion.trim())) {
    errors.singboxVersion = 'sing-box 版本需为固定版本号（如 v1.13.0），禁止 latest。';
  }
  if (!/^\d{4}\.\d+\.\d+$/.test(config.cloudflaredVersion.trim())) {
    errors.cloudflaredVersion = 'cloudflared 版本需为固定年份标签（如 2026.9.3）。';
  }
  if (!versionRegex.test(config.wgcfVersion.trim())) {
    errors.wgcfVersion = 'wgcf 版本需为固定版本号（如 v2.2.32）。';
  }

  const dupes = findDuplicatePorts(config);
  if (dupes.length > 0) {
    errors.ports = `存在重复监听端口：${dupes.join(', ')}，请调整避免冲突。`;
  }

  for (const k of ALL_PROTOCOL_KEYS) {
    if (config[k].enabled && config[k].port !== 0 && !validatePort(config[k].port)) {
      errors[k] = `${k} 端口必须在 1–65535 之间（或留空随机）。`;
    }
  }

  if (config.subEnabled && config.subPort !== 0 && !validatePort(config.subPort)) {
    errors.subPort = '订阅服务端口必须在 1–65535 之间（或留空默认 18080）。';
  }

  if (config.argoMode === 'fixed' && !config.argoDomain.trim()) {
    errors.argoDomain = '固定 Argo 隧道需要填写绑定的 Cloudflare 域名（agn）。';
  }

  if (!Number.isInteger(config.warpMtu) || config.warpMtu < 1200 || config.warpMtu > 1500) {
    errors.warpMtu = 'MTU 必须在 1200–1500 之间（推荐 1280）。';
  }

  const reservedCheck = clientIdToReserved(config.warpClientId);
  if (!reservedCheck.ok) {
    errors.warpClientId = reservedCheck.error;
  }

  const keyCheck = validateWireGuardKey(config.warpPrivateKey);
  if (!keyCheck.ok) {
    errors.warpPrivateKey = keyCheck.message;
  }

  return errors;
}
