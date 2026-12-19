import type { WarpConfig } from '../types/warp';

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

/**
 * Pure TypeScript synchronous SHA-256 (FIPS 180-4).
 * Works identically in browser and Node.js test environments.
 */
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

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export type ReservedResult =
  | { ok: true; bytes: [number, number, number]; isEmpty: boolean }
  | { ok: false; error: string };

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64Strict(input: string): Uint8Array | null {
  const cleaned = input.trim();
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
    return null;
  }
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
    if (c2 !== -1) {
      output.push(((c1 & 0x0f) << 4) | (c2 >> 2));
    }
    if (c3 !== -1) {
      output.push(((c2 & 0x03) << 6) | c3);
    }
  }
  return new Uint8Array(output);
}

function encodeBase64(bytes: Uint8Array): string {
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

/**
 * Convert Cloudflare WARP Base64 client_id (3 bytes) to WireGuard reserved [r0, r1, r2].
 */
export function clientIdToReserved(clientId: string): ReservedResult {
  const trimmed = clientId.trim();
  if (!trimmed) {
    return { ok: true, bytes: [0, 0, 0], isEmpty: true };
  }
  const bytes = decodeBase64Strict(trimmed);
  if (!bytes || bytes.length !== 3) {
    return {
      ok: false,
      error: 'client_id 必须是解码后恰好 3 字节的标准 Base64 字符串（例如 AQID 或 bmXO）。',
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
    return { ok: true, isPlaceholder: true, message: '留空时输出安全占位符 <YOUR_PRIVATE_KEY>' };
  }
  const decoded = decodeBase64Strict(trimmed);
  if (!decoded || decoded.length !== 32 || trimmed.length !== 44) {
    return {
      ok: false,
      isPlaceholder: false,
      message: 'WireGuard 密钥必须是 44 位 Base64（解码后 32 字节）。',
    };
  }
  return { ok: true, isPlaceholder: false, message: '格式有效（32 字节 Curve25519 密钥）' };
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
    // Generic Gitea / Forgejo / self-hosted raw URL convention
    return `${cleaned}/raw/branch/${safeBranch}`;
  } catch {
    return `${cleaned}/${safeBranch}`;
  }
}

export function validateConfig(config: WarpConfig): Record<string, string> {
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

  if (!/^[a-zA-Z][a-zA-Z0-9_-]{1,20}$/.test(config.commandAlias.trim())) {
    errors.commandAlias = '命令别名需以字母开头，仅含字母/数字/下划线/短横线（2–21 位）。';
  }

  if (!/^[a-zA-Z0-9_-]{2,15}$/.test(config.interfaceName.trim())) {
    errors.interfaceName = '网卡名称仅限字母、数字、下划线、短横线（2–15 位）。';
  }

  if (!Number.isInteger(config.mtu) || config.mtu < 1200 || config.mtu > 1500) {
    errors.mtu = 'MTU 必须在 1200–1500 之间（WARP 推荐 1280）。';
  }

  if (!Number.isInteger(config.keepalive) || config.keepalive < 0 || config.keepalive > 300) {
    errors.keepalive = 'Keepalive 建议在 0–300 秒之间（通常为 25）。';
  }

  if (!Number.isInteger(config.socksPort) || config.socksPort < 1 || config.socksPort > 65535) {
    errors.socksPort = 'SOCKS5 端口必须在 1–65535 之间。';
  }

  if (config.enableHttpProxy) {
    if (!Number.isInteger(config.httpPort) || config.httpPort < 1 || config.httpPort > 65535) {
      errors.httpPort = 'HTTP 代理端口必须在 1–65535 之间。';
    } else if (config.httpPort === config.socksPort) {
      errors.httpPort = 'HTTP 代理端口不能与 SOCKS5 端口相同。';
    }
  }

  if (!config.endpoint.trim() || !/^(\[[0-9a-fA-F:]+\]|[a-zA-Z0-9.-]+):[0-9]{1,5}$/.test(config.endpoint.trim())) {
    errors.endpoint = 'Endpoint 格式需为 host:port 或 [ipv6]:port（如 engage.cloudflareclient.com:2408）。';
  } else {
    const portStr = config.endpoint.trim().slice(config.endpoint.trim().lastIndexOf(':') + 1);
    const portNum = Number(portStr);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      errors.endpoint = 'Endpoint 端口号必须在 1–65535 之间。';
    }
  }

  const keyCheck = validateWireGuardKey(config.privateKey);
  if (!keyCheck.ok) {
    errors.privateKey = keyCheck.message;
  }

  const peerCheck = validateWireGuardKey(config.peerPublicKey);
  if (!config.peerPublicKey.trim() || !peerCheck.ok) {
    errors.peerPublicKey = '请填写有效的 44 位 Base64 对端公钥。';
  }

  const reservedCheck = clientIdToReserved(config.clientId);
  if (!reservedCheck.ok) {
    errors.clientId = reservedCheck.error;
  }

  if (!/^v?\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/.test(config.wgcfVersion.trim())) {
    errors.wgcfVersion = 'wgcf 版本号需为固定语义版本（如 v2.2.32），禁止使用 latest。';
  }

  if (!/^v?\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/.test(config.wireproxyVersion.trim())) {
    errors.wireproxyVersion = 'wireproxy 版本号需为固定语义版本（如 v1.1.3），禁止使用 latest。';
  }

  if (!config.repoBranch.trim() || /\s/.test(config.repoBranch.trim())) {
    errors.repoBranch = '分支/Tag/Commit 标识不能为空或包含空格。';
  }

  return errors;
}
