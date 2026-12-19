import {
  ALL_PROTOCOL_KEYS,
  getWarpCombo,
  type NetBoxKitConfig,
  type GeneratedFile,
} from '../types/netboxkit.ts';
import {
  clientIdToReserved,
  encodeBase64Utf8,
  normalizeRepoRawBase,
  sha256Hex,
  utf8ToBytes,
} from './crypto.ts';
import { buildStandaloneShortcutHtml } from './shortcutSiteGenerator.ts';

function countLines(text: string): number {
  if (!text) return 0;
  return text.split('\n').length;
}

function makeFile(
  path: string,
  displayName: string,
  group: GeneratedFile['group'],
  language: GeneratedFile['language'],
  description: string,
  content: string,
): GeneratedFile {
  const normalized = content.endsWith('\n') ? content : `${content}\n`;
  return {
    path,
    displayName,
    group,
    language,
    description,
    content: normalized,
    sha256: sha256Hex(normalized),
    lines: countLines(normalized),
    bytes: utf8ToBytes(normalized).length,
  };
}

function resolveUuid(config: NetBoxKitConfig): string {
  return config.uuid.trim() || '<YOUR_UUID>';
}

function resolveWarpKey(config: NetBoxKitConfig): string {
  return config.warpPrivateKey.trim() || '<YOUR_WARP_PRIVATE_KEY>';
}

function resolveReserved(config: NetBoxKitConfig): [number, number, number] {
  const res = clientIdToReserved(config.warpClientId);
  return res.ok ? res.bytes : [0, 0, 0];
}

function splitHostPort(endpoint: string): { host: string; port: number } {
  const trimmed = endpoint.trim();
  const idx = trimmed.lastIndexOf(':');
  if (idx === -1) return { host: trimmed, port: 2408 };
  const host = trimmed.slice(0, idx).replace(/^\[/, '').replace(/\]$/, '');
  const port = Number(trimmed.slice(idx + 1)) || 2408;
  return { host, port };
}

function getArgoTargetPort(config: NetBoxKitConfig): number {
  if (config.argoTarget === 'vwpt') return config.vwpt.port || 8002;
  if (config.argoTarget === 'vxpt') return config.vxpt.port || 8001;
  return config.vmpt.port || 8003;
}

function getArgoTargetPath(config: NetBoxKitConfig): string {
  if (config.argoTarget === 'vwpt') return '/vless-ws';
  if (config.argoTarget === 'vxpt') return '/vless-xhttp';
  return '/vmess-ws';
}

function selectWarpAddrs(config: NetBoxKitConfig, stack: 'dual' | 'v4' | 'v6'): string[] {
  const v4 = config.warpIpv4.trim();
  const v6 = config.warpIpv6.trim();
  if (stack === 'v4') return v4 ? [v4] : [];
  if (stack === 'v6') return v6 ? [v6] : [];
  return [v4, v6].filter(Boolean);
}

function buildXrayConfig(config: NetBoxKitConfig): string {
  const uuid = resolveUuid(config);
  const reym = config.reym.trim() || 'www.microsoft.com';
  const sid = config.shortId.trim() || 'a1b2c3d4';
  const reserved = resolveReserved(config);
  const warpCombo = getWarpCombo(config.warpMode);
  const warpAddrs = selectWarpAddrs(config, warpCombo.xrayWarp === 'none' ? 'dual' : warpCombo.xrayWarp);

  const inbounds: Record<string, unknown>[] = [];

  if (config.vlpt.enabled) {
    inbounds.push({
      tag: 'in-vlpt-reality',
      listen: '0.0.0.0',
      port: config.vlpt.port,
      protocol: 'vless',
      settings: {
        clients: [{ id: uuid, flow: 'xtls-rprx-vision' }],
        decryption: 'none',
      },
      streamSettings: {
        network: 'tcp',
        security: 'reality',
        realitySettings: {
          show: false,
          dest: `${reym}:443`,
          xver: 0,
          serverNames: [reym],
          privateKey: '<REALITY_PRIVATE_KEY>',
          shortIds: [sid],
        },
      },
      sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] },
    });
  }

  if (config.xhpt.enabled) {
    inbounds.push({
      tag: 'in-xhpt-xhttp-reality',
      listen: '0.0.0.0',
      port: config.xhpt.port,
      protocol: 'vless',
      settings: {
        clients: [{ id: uuid }],
        decryption: 'none',
      },
      streamSettings: {
        network: 'xhttp',
        xhttpSettings: { path: '/xhttp-reality', mode: 'auto' },
        security: 'reality',
        realitySettings: {
          show: false,
          dest: `${reym}:443`,
          xver: 0,
          serverNames: [reym],
          privateKey: '<REALITY_PRIVATE_KEY>',
          shortIds: [sid],
        },
      },
      sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] },
    });
  }

  if (config.vxpt.enabled) {
    inbounds.push({
      tag: 'in-vxpt-xhttp',
      listen: '127.0.0.1',
      port: config.vxpt.port,
      protocol: 'vless',
      settings: {
        clients: [{ id: uuid }],
        decryption: 'none',
      },
      streamSettings: {
        network: 'xhttp',
        xhttpSettings: { path: '/vless-xhttp', mode: 'auto' },
        security: 'none',
      },
    });
  }

  if (config.vwpt.enabled) {
    inbounds.push({
      tag: 'in-vwpt-ws',
      listen: '127.0.0.1',
      port: config.vwpt.port,
      protocol: 'vless',
      settings: {
        clients: [{ id: uuid }],
        decryption: 'none',
      },
      streamSettings: {
        network: 'ws',
        wsSettings: { path: '/vless-ws' },
        security: 'none',
      },
    });
  }

  if (config.xupt.enabled) {
    inbounds.push({
      tag: 'in-xupt-xhttp-udp',
      listen: '0.0.0.0',
      port: config.xupt.port,
      protocol: 'vless',
      settings: {
        clients: [{ id: uuid }],
        decryption: 'none',
      },
      streamSettings: {
        network: 'xhttp',
        xhttpSettings: { path: '/xhttp-udp', mode: 'packet-up' },
        security: 'tls',
        tlsSettings: {
          alpn: ['h3'],
          certificates: [
            {
              certificateFile: '/etc/netboxkit/certs/cert.pem',
              keyFile: '/etc/netboxkit/certs/private.key',
            },
          ],
        },
      },
    });
  }

  if (config.xcpt.enabled) {
    inbounds.push({
      tag: 'in-xcpt-xhttp-tcp-udp',
      listen: '0.0.0.0',
      port: config.xcpt.port,
      protocol: 'vless',
      settings: {
        clients: [{ id: uuid }],
        decryption: 'none',
      },
      streamSettings: {
        network: 'xhttp',
        xhttpSettings: { path: '/xhttp-both', mode: 'auto' },
        security: 'tls',
        tlsSettings: {
          alpn: ['h3', 'h2', 'http/1.1'],
          certificates: [
            {
              certificateFile: '/etc/netboxkit/certs/cert.pem',
              keyFile: '/etc/netboxkit/certs/private.key',
            },
          ],
        },
      },
    });
  }

  const outbounds: Record<string, unknown>[] = [
    {
      tag: 'direct',
      protocol: 'freedom',
      settings: {
        domainStrategy:
          config.ippz === 'ipv4'
            ? 'UseIPv4'
            : config.ippz === 'ipv6'
              ? 'UseIPv6'
              : 'AsIs',
      },
    },
    { tag: 'block', protocol: 'blackhole' },
  ];

  if (warpCombo.xrayWarp !== 'none') {
    outbounds.push({
      tag: 'warp-out',
      protocol: 'wireguard',
      settings: {
        secretKey: resolveWarpKey(config),
        address: warpAddrs,
        peers: [
          {
            publicKey: config.warpPeerPublicKey.trim(),
            allowedIPs: ['0.0.0.0/0', '::/0'],
            endpoint: config.warpEndpoint.trim(),
            keepAlive: 25,
          },
        ],
        reserved,
        mtu: config.warpMtu,
        noKernelTun: true,
      },
    });
  }

  const rules: Record<string, unknown>[] = [
    { type: 'field', ip: ['geoip:private'], outboundTag: 'block' },
    { type: 'field', protocol: ['bittorrent'], outboundTag: 'block' },
  ];

  if (warpCombo.xrayWarp !== 'none') {
    rules.push({
      type: 'field',
      network: 'tcp,udp',
      outboundTag: 'warp-out',
    });
  }

  const doc = {
    log: { loglevel: 'warning' },
    inbounds,
    outbounds,
    routing: {
      domainStrategy:
        warpCombo.xrayWarp === 'v4'
          ? 'ForceIPv4'
          : warpCombo.xrayWarp === 'v6'
            ? 'ForceIPv6'
            : 'IPIfNonMatch',
      rules,
    },
  };

  return JSON.stringify(doc, null, 2);
}

function buildSingboxConfig(config: NetBoxKitConfig): string {
  const uuid = resolveUuid(config);
  const reym = config.reym.trim() || 'www.microsoft.com';
  const sid = config.shortId.trim() || 'a1b2c3d4';
  const reserved = resolveReserved(config);
  const warpCombo = getWarpCombo(config.warpMode);
  const warpAddrs = selectWarpAddrs(config, warpCombo.sbWarp === 'none' ? 'dual' : warpCombo.sbWarp);
  const { host: warpHost, port: warpPort } = splitHostPort(config.warpEndpoint);

  const inbounds: Record<string, unknown>[] = [];

  if (config.vmpt.enabled) {
    inbounds.push({
      type: 'vmess',
      tag: 'in-vmpt-ws',
      listen: '127.0.0.1',
      listen_port: config.vmpt.port,
      users: [{ uuid, alterId: 0 }],
      transport: {
        type: 'ws',
        path: '/vmess-ws',
      },
    });
  }

  if (config.hypt.enabled) {
    inbounds.push({
      type: 'hysteria2',
      tag: 'in-hypt-hy2',
      listen: '::',
      listen_port: config.hypt.port,
      users: [{ password: uuid }],
      tls: {
        enabled: true,
        server_name: reym,
        alpn: ['h3'],
        certificate_path: '/etc/netboxkit/certs/cert.pem',
        key_path: '/etc/netboxkit/certs/private.key',
      },
    });
  }

  if (config.tupt.enabled) {
    inbounds.push({
      type: 'tuic',
      tag: 'in-tupt-tuic',
      listen: '::',
      listen_port: config.tupt.port,
      users: [{ uuid, password: uuid }],
      congestion_control: 'bbr',
      tls: {
        enabled: true,
        server_name: reym,
        alpn: ['h3'],
        certificate_path: '/etc/netboxkit/certs/cert.pem',
        key_path: '/etc/netboxkit/certs/private.key',
      },
    });
  }

  if (config.anpt.enabled) {
    inbounds.push({
      type: 'anytls',
      tag: 'in-anpt-anytls',
      listen: '::',
      listen_port: config.anpt.port,
      users: [{ password: uuid }],
      tls: {
        enabled: true,
        server_name: reym,
        certificate_path: '/etc/netboxkit/certs/cert.pem',
        key_path: '/etc/netboxkit/certs/private.key',
      },
    });
  }

  if (config.snpt.enabled) {
    inbounds.push({
      type: 'snell',
      tag: 'in-snpt-snell-v6',
      listen: '::',
      listen_port: config.snpt.port,
      psk: '<SNELL_PSK>',
      version: 6,
    });
  }

  if (config.nvpt.enabled) {
    inbounds.push({
      type: 'naive',
      tag: 'in-nvpt-naive',
      listen: '::',
      listen_port: config.nvpt.port,
      users: [{ username: 'user', password: uuid }],
      tls: {
        enabled: true,
        server_name: reym,
        certificate_path: '/etc/netboxkit/certs/cert.pem',
        key_path: '/etc/netboxkit/certs/private.key',
      },
    });
  }

  if (config.arpt.enabled) {
    inbounds.push({
      type: 'anytls',
      tag: 'in-arpt-any-reality',
      listen: '::',
      listen_port: config.arpt.port,
      users: [{ password: uuid }],
      tls: {
        enabled: true,
        server_name: reym,
        reality: {
          enabled: true,
          handshake: { server: reym, server_port: 443 },
          private_key: '<REALITY_PRIVATE_KEY>',
          short_id: [sid],
        },
      },
    });
  }

  if (config.sspt.enabled) {
    inbounds.push({
      type: 'shadowsocks',
      tag: 'in-sspt-2022',
      listen: '::',
      listen_port: config.sspt.port,
      method: '2022-blake3-aes-128-gcm',
      password: '<SS2022_BASE64_16B_KEY>',
    });
  }

  if (config.sopt.enabled) {
    inbounds.push({
      type: 'socks',
      tag: 'in-sopt-local',
      listen: '127.0.0.1',
      listen_port: config.sopt.port,
      users: [],
    });
  }

  const endpoints: Record<string, unknown>[] = [];
  if (warpCombo.sbWarp !== 'none') {
    endpoints.push({
      type: 'wireguard',
      tag: 'warp-ep',
      system: false,
      address: warpAddrs,
      private_key: resolveWarpKey(config),
      mtu: config.warpMtu,
      peers: [
        {
          address: warpHost,
          port: warpPort,
          public_key: config.warpPeerPublicKey.trim(),
          allowed_ips: ['0.0.0.0/0', '::/0'],
          reserved,
          persistent_keepalive_interval: 25,
        },
      ],
    });
  }

  const rules: Record<string, unknown>[] = [
    { action: 'sniff' },
    { ip_is_private: true, action: 'reject' },
    { protocol: 'bittorrent', action: 'reject' },
  ];

  if (warpCombo.sbWarp !== 'none') {
    rules.push({
      network: ['tcp', 'udp'],
      outbound: 'warp-ep',
    });
  }

  const doc: Record<string, unknown> = {
    log: { level: 'warn', timestamp: true },
    inbounds,
    outbounds: [{ type: 'direct', tag: 'direct' }],
    route: {
      rules,
      final: warpCombo.sbWarp !== 'none' ? 'warp-ep' : 'direct',
    },
  };

  if (endpoints.length > 0) {
    doc.endpoints = endpoints;
  }

  return JSON.stringify(doc, null, 2);
}

function buildCloudflaredConfig(config: NetBoxKitConfig): string {
  const targetPort = getArgoTargetPort(config);
  const targetPath = getArgoTargetPath(config);

  if (config.argoMode === 'off') {
    return `# Cloudflare Argo 隧道当前处于关闭状态（argoMode = off）
# 如需启用，请在快捷站或参数面板选择「临时隧道」或「固定隧道」。
`;
  }

  if (config.argoMode === 'temp') {
    return `# Cloudflare Argo 临时隧道运行参数（无需域名与 Token）
# netbox.sh 启动命令参考：
#   cloudflared tunnel --no-autoupdate --edge-ip-version auto \\
#     --protocol ${config.argoProtocol} \\
#     --url http://127.0.0.1:${targetPort}
#
# 目标本地回源协议: ${config.argoTarget} (路径 ${targetPath})
# 提示：临时隧道每次重启域名会变化，仅建议用于测试环境。
`;
  }

  return `# Cloudflare Argo 固定隧道配置（Zero Trust Dashboard Token）
# 目标入站: ${config.argoTarget} -> 127.0.0.1:${targetPort} (path: ${targetPath})
protocol: ${config.argoProtocol}
no-autoupdate: true
edge-ip-version: auto

ingress:
  - hostname: ${config.argoDomain.trim() || 'argo.example.com'}
    service: http://127.0.0.1:${targetPort}
    originRequest:
      noTLSVerify: false
      connectTimeout: 15s
  - service: http_status:404

# 使用 Token 启动时请通过环境变量传入，不要硬编码在仓库：
#   export TUNNEL_TOKEN="<YOUR_CLOUDFLARE_TUNNEL_TOKEN>"
#   cloudflared tunnel run --protocol ${config.argoProtocol}
`;
}

function buildEnvExample(config: NetBoxKitConfig): string {
  const lines = [
    '# NetBoxKit 环境变量配置（复制为 .env 后填入真实私密值，切勿提交真实 Token/密钥）',
    `name="${config.nodeName.trim() || 'private-vps'}"`,
    `uuid="${config.uuid.trim()}"`,
    `reym="${config.reym.trim()}"`,
    `cdnym="${config.cdnym.trim()}"`,
    `cfip="${config.cfip.trim()}"`,
    `ippz="${config.ippz}"`,
    `oap="${config.openAllPorts ? 'yes' : 'no'}"`,
    '',
    '# 固定上游官方版本（禁止使用 latest）',
    `XRAY_VERSION="${config.xrayVersion.trim()}"`,
    `SINGBOX_VERSION="${config.singboxVersion.trim()}"`,
    `CLOUDFLARED_VERSION="${config.cloudflaredVersion.trim()}"`,
    `WGCF_VERSION="${config.wgcfVersion.trim()}"`,
    '',
    '# Xray 核心协议端口（6 项，留空表示禁用）',
    `vlpt="${config.vlpt.enabled ? config.vlpt.port : ''}"`,
    `xhpt="${config.xhpt.enabled ? config.xhpt.port : ''}"`,
    `vxpt="${config.vxpt.enabled ? config.vxpt.port : ''}"`,
    `vwpt="${config.vwpt.enabled ? config.vwpt.port : ''}"`,
    `xupt="${config.xupt.enabled ? config.xupt.port : ''}"`,
    `xcpt="${config.xcpt.enabled ? config.xcpt.port : ''}"`,
    '',
    '# sing-box 核心协议端口（9 项，留空表示禁用）',
    `vmpt="${config.vmpt.enabled ? config.vmpt.port : ''}"`,
    `hypt="${config.hypt.enabled ? config.hypt.port : ''}"`,
    `hyjpt="${config.hypt.enabled ? config.hyjpt.trim() : ''}"`,
    `tupt="${config.tupt.enabled ? config.tupt.port : ''}"`,
    `anpt="${config.anpt.enabled ? config.anpt.port : ''}"`,
    `snpt="${config.snpt.enabled ? config.snpt.port : ''}"`,
    `nvpt="${config.nvpt.enabled ? config.nvpt.port : ''}"`,
    `arpt="${config.arpt.enabled ? config.arpt.port : ''}"`,
    `sspt="${config.sspt.enabled ? config.sspt.port : ''}"`,
    `sopt="${config.sopt.enabled ? config.sopt.port : ''}"`,
    '',
    '# 本地订阅服务（仅绑定 127.0.0.1 回环）',
    `sub="${config.subEnabled ? 'yes' : 'no'}"`,
    `subid="${config.subId.trim()}"`,
    `subpt="${config.subPort || 18080}"`,
    '',
    '# Cloudflare Argo 隧道',
    `argo="${config.argoMode === 'off' ? '' : config.argoTarget}"`,
    `argo_mode="${config.argoMode}"`,
    `agqc="${config.argoProtocol}"`,
    `agn="${config.argoMode === 'fixed' ? config.argoDomain.trim() : ''}"`,
    `agk="${config.argoToken.trim()}"`,
    '',
    '# WARP 出站组合（支持 "" 与 15 种组合：s/s4/s6/x/x4/x6/sx/s4x4/s6x6/s4x6/s6x4/s4x/s6x/sx4/sx6）',
    `warp="${config.warpMode}"`,
    `WARP_ENDPOINT="${config.warpEndpoint.trim()}"`,
    `WARP_MTU="${config.warpMtu}"`,
  ];
  return lines.join('\n');
}

function buildSubLinks(config: NetBoxKitConfig): { plain: string; base64: string } {
  const host = config.serverHost.trim() || '<SERVER_HOST>';
  const uuid = resolveUuid(config);
  const reym = config.reym.trim() || 'www.microsoft.com';
  const sid = config.shortId.trim() || 'a1b2c3d4';
  const cfip = config.cdnym.trim() || config.cfip.trim() || 'www.visa.com.sg';
  const prefix = config.nodeName.trim() || 'private-vps';
  const argoHost =
    config.argoMode === 'fixed'
      ? config.argoDomain.trim() || 'argo.example.com'
      : '<TRYCLOUDFLARE_DOMAIN>';

  const links: string[] = [];

  if (config.vlpt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.vlpt.port}?encryption=none&flow=xtls-rprx-vision&security=reality&sni=${reym}&fp=chrome&pbk=<REALITY_PUBLIC_KEY>&sid=${sid}&type=tcp#${encodeURIComponent(`${prefix}-vl-reality`)}`,
    );
  }
  if (config.xhpt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.xhpt.port}?encryption=none&security=reality&sni=${reym}&fp=chrome&pbk=<REALITY_PUBLIC_KEY>&sid=${sid}&type=xhttp&path=%2Fxhttp-reality&mode=auto#${encodeURIComponent(`${prefix}-xh-reality`)}`,
    );
  }
  if (config.vxpt.enabled) {
    const target = config.argoMode !== 'off' && config.argoTarget === 'vxpt' ? argoHost : host;
    const port = config.argoMode !== 'off' && config.argoTarget === 'vxpt' ? 443 : config.vxpt.port;
    links.push(
      `vless://${uuid}@${cfip}:${port}?encryption=none&security=tls&sni=${target}&host=${target}&type=xhttp&path=%2Fvless-xhttp&mode=auto#${encodeURIComponent(`${prefix}-vx-xhttp`)}`,
    );
  }
  if (config.vwpt.enabled) {
    const target = config.argoMode !== 'off' && config.argoTarget === 'vwpt' ? argoHost : host;
    const port = config.argoMode !== 'off' && config.argoTarget === 'vwpt' ? 443 : config.vwpt.port;
    links.push(
      `vless://${uuid}@${cfip}:${port}?encryption=none&security=tls&sni=${target}&host=${target}&type=ws&path=%2Fvless-ws#${encodeURIComponent(`${prefix}-vw-ws`)}`,
    );
  }
  if (config.xupt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.xupt.port}?encryption=none&security=tls&sni=${reym}&alpn=h3&type=xhttp&path=%2Fxhttp-udp&mode=packet-up#${encodeURIComponent(`${prefix}-xu-udp`)}`,
    );
  }
  if (config.xcpt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.xcpt.port}?encryption=none&security=tls&sni=${reym}&alpn=h3,h2&type=xhttp&path=%2Fxhttp-both&mode=auto#${encodeURIComponent(`${prefix}-xc-tcp-udp`)}`,
    );
  }
  if (config.vmpt.enabled) {
    const target = config.argoMode !== 'off' && config.argoTarget === 'vmpt' ? argoHost : host;
    const port = config.argoMode !== 'off' && config.argoTarget === 'vmpt' ? 443 : config.vmpt.port;
    const vmessObj = {
      v: '2',
      ps: `${prefix}-vm-ws`,
      add: cfip,
      port: String(port),
      id: uuid,
      aid: '0',
      scy: 'auto',
      net: 'ws',
      type: 'none',
      host: target,
      path: '/vmess-ws',
      tls: 'tls',
      sni: target,
    };
    links.push(`vmess://${encodeBase64Utf8(JSON.stringify(vmessObj))}`);
  }
  if (config.hypt.enabled) {
    const mport = config.hyjpt.trim() ? `&mport=${encodeURIComponent(config.hyjpt.trim())}` : '';
    links.push(
      `hysteria2://${uuid}@${host}:${config.hypt.port}?insecure=1&sni=${reym}${mport}#${encodeURIComponent(`${prefix}-hy2`)}`,
    );
  }
  if (config.tupt.enabled) {
    links.push(
      `tuic://${uuid}:${uuid}@${host}:${config.tupt.port}?congestion_control=bbr&alpn=h3&sni=${reym}&allow_insecure=1#${encodeURIComponent(`${prefix}-tuic5`)}`,
    );
  }
  if (config.anpt.enabled) {
    links.push(
      `anytls://${uuid}@${host}:${config.anpt.port}?sni=${reym}&insecure=1#${encodeURIComponent(`${prefix}-anytls`)}`,
    );
  }
  if (config.snpt.enabled) {
    links.push(
      `snell://<SNELL_PSK>@${host}:${config.snpt.port}?version=6#${encodeURIComponent(`${prefix}-snell6`)}`,
    );
  }
  if (config.nvpt.enabled) {
    links.push(
      `naive+https://user:${uuid}@${host}:${config.nvpt.port}#${encodeURIComponent(`${prefix}-naive`)}`,
    );
  }
  if (config.arpt.enabled) {
    links.push(
      `anytls://${uuid}@${host}:${config.arpt.port}?security=reality&sni=${reym}&pbk=<REALITY_PUBLIC_KEY>&sid=${sid}#${encodeURIComponent(`${prefix}-any-reality`)}`,
    );
  }
  if (config.sspt.enabled) {
    const userInfo = encodeBase64Utf8('2022-blake3-aes-128-gcm:<SS2022_BASE64_16B_KEY>');
    links.push(`ss://${userInfo}@${host}:${config.sspt.port}#${encodeURIComponent(`${prefix}-ss2022`)}`);
  }

  const plain = links.join('\n');
  return {
    plain: `# 客户端节点导入模板（部署脚本运行后将自动填入真实密钥、公钥与服务器 IP）\n${plain}\n\n# Base64 订阅内容预览（供 v2rayN / Shadowrocket / Mihomo / sing-box 订阅）\n# ${encodeBase64Utf8(plain)}\n`,
    base64: encodeBase64Utf8(plain),
  };
}

function buildWorkerJs(config: NetBoxKitConfig): string {
  const argoDomain = config.argoDomain.trim() || 'argo.example.com';
  return `// Cloudflare Workers 自控反代与订阅转发模板（_worker.js）
// NetBoxKit Workers 入口，仅指向你自己的自控域名

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const originHost = env.ORIGIN_HOST || '${argoDomain}';

    // WebSocket 流量代理回源到你的自控 Argo 域名或回源站
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const targetUrl = new URL(request.url);
      targetUrl.hostname = originHost;
      targetUrl.protocol = 'https:';
      return fetch(new Request(targetUrl, request));
    }

    // 健康检查页（不泄露真实配置与密钥）
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response('NetBoxKit Worker Ready', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    return new Response('Not Found', { status: 404 });
  },
};
`;
}

function buildPaaSScript(
  config: NetBoxKitConfig,
  filename: 'paas.sh' | 'paash.sh' | 'paasnb.sh' | 'paasnbh.sh',
  modeDesc: string,
  extraEnv: string,
): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  return `#!/usr/bin/env bash
# NetBoxKit - ${filename} (${modeDesc})
# 完全自控版本，仅拉取你私有仓库中的 netbox.sh
set -euo pipefail

export REPO_RAW_BASE="${rawBase}"
${extraEnv}

TMP_SCRIPT="$(mktemp)"
trap 'rm -f "\${TMP_SCRIPT}"' EXIT

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o "\${TMP_SCRIPT}" "\${REPO_RAW_BASE}/netbox.sh"

bash "\${TMP_SCRIPT}" install
`;
}

function buildContainerNodeStart(config: NetBoxKitConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  return `#!/usr/bin/env bash
# container/nodejs/start.sh — Node.js / PaaS 容器无交互启动脚本（自控版）
set -euo pipefail

APP_HOME="\${APP_HOME:-/tmp/netboxkit}"
mkdir -p "\${APP_HOME}"

export vmpt="\${vmpt:-${config.vmpt.port || 8003}}"
export argo="\${argo:-${config.argoTarget}}"
export argo_mode="\${argo_mode:-${config.argoMode === 'off' ? 'temp' : config.argoMode}}"
export agqc="\${agqc:-${config.argoProtocol}}"
export sub="\${sub:-${config.subEnabled ? 'yes' : 'no'}}"
export subid="\${subid:-${config.subId.trim() || 'sub'}}"
export subpt="\${subpt:-${config.subPort || 18080}}"

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o "\${APP_HOME}/netbox.sh" "${rawBase}/netbox.sh"

chmod +x "\${APP_HOME}/netbox.sh"
exec bash "\${APP_HOME}/netbox.sh" install
`;
}

function buildDockerfile(config: NetBoxKitConfig): string {
  const xrayVer = config.xrayVersion.trim();
  const sbVer = config.singboxVersion.trim();
  const sbVerNum = sbVer.replace(/^v/, '');
  const cfVer = config.cloudflaredVersion.trim();

  return `# 完全自控的多核容器镜像（仅拉取官方 Release，严格 TLS 校验）
FROM alpine:3.21

ARG TARGETARCH=amd64
ENV XRAY_VERSION="${xrayVer}" \\
    SINGBOX_VERSION="${sbVer}" \\
    SINGBOX_VER_NUM="${sbVerNum}" \\
    CLOUDFLARED_VERSION="${cfVer}"

RUN apk add --no-cache ca-certificates curl jq tar unzip tzdata \\
    && mkdir -p /usr/local/bin /etc/netboxkit/xray /etc/netboxkit/sing-box /etc/netboxkit/certs

RUN set -euo pipefail; \\
    case "\${TARGETARCH}" in \\
      amd64) XRAY_ARCH="64"; SB_ARCH="amd64"; CF_ARCH="amd64" ;; \\
      arm64) XRAY_ARCH="arm64-v8a"; SB_ARCH="arm64"; CF_ARCH="arm64" ;; \\
      *) echo "Unsupported arch: \${TARGETARCH}" >&2; exit 1 ;; \\
    esac; \\
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
      -o /tmp/xray.zip "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${XRAY_ARCH}.zip"; \\
    unzip -q -o /tmp/xray.zip xray geoip.dat geosite.dat -d /usr/local/bin; \\
    rm -f /tmp/xray.zip; \\
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
      -o /tmp/sb.tar.gz "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/sing-box-\${SINGBOX_VER_NUM}-linux-\${SB_ARCH}.tar.gz"; \\
    tar -xzf /tmp/sb.tar.gz -C /tmp; \\
    mv "/tmp/sing-box-\${SINGBOX_VER_NUM}-linux-\${SB_ARCH}/sing-box" /usr/local/bin/sing-box; \\
    rm -rf /tmp/sb.tar.gz /tmp/sing-box-*; \\
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
      -o /usr/local/bin/cloudflared "https://github.com/cloudflare/cloudflared/releases/download/\${CLOUDFLARED_VERSION}/cloudflared-linux-\${CF_ARCH}"; \\
    chmod +x /usr/local/bin/xray /usr/local/bin/sing-box /usr/local/bin/cloudflared

WORKDIR /etc/netboxkit
CMD ["sing-box", "version"]
`;
}

function buildDockerCompose(config: NetBoxKitConfig): string {
  const xrayPorts: string[] = [];
  if (config.vlpt.enabled) xrayPorts.push(`      - "${config.vlpt.port}:${config.vlpt.port}/tcp"`);
  if (config.xhpt.enabled) xrayPorts.push(`      - "${config.xhpt.port}:${config.xhpt.port}/tcp"`);
  if (config.xupt.enabled) xrayPorts.push(`      - "${config.xupt.port}:${config.xupt.port}/udp"`);
  if (config.xcpt.enabled) {
    xrayPorts.push(`      - "${config.xcpt.port}:${config.xcpt.port}/tcp"`);
    xrayPorts.push(`      - "${config.xcpt.port}:${config.xcpt.port}/udp"`);
  }

  const sbPorts: string[] = [];
  if (config.hypt.enabled) sbPorts.push(`      - "${config.hypt.port}:${config.hypt.port}/udp"`);
  if (config.tupt.enabled) sbPorts.push(`      - "${config.tupt.port}:${config.tupt.port}/udp"`);
  if (config.anpt.enabled) sbPorts.push(`      - "${config.anpt.port}:${config.anpt.port}/tcp"`);
  if (config.snpt.enabled) sbPorts.push(`      - "${config.snpt.port}:${config.snpt.port}/tcp"`);
  if (config.nvpt.enabled) sbPorts.push(`      - "${config.nvpt.port}:${config.nvpt.port}/tcp"`);
  if (config.arpt.enabled) sbPorts.push(`      - "${config.arpt.port}:${config.arpt.port}/tcp"`);
  if (config.sspt.enabled) {
    sbPorts.push(`      - "${config.sspt.port}:${config.sspt.port}/tcp"`);
    sbPorts.push(`      - "${config.sspt.port}:${config.sspt.port}/udp"`);
  }

  const cfService =
    config.argoMode === 'off'
      ? ''
      : `\n  cloudflared:
    image: cloudflare/cloudflared:${config.cloudflaredVersion.trim()}
    container_name: netboxkit-argo
    restart: unless-stopped
    network_mode: host
    read_only: true
    security_opt:
      - no-new-privileges:true
    environment:
      - TUNNEL_TOKEN=\${agk:-}
    command: ${
      config.argoMode === 'fixed'
        ? `tunnel run --no-autoupdate --protocol ${config.argoProtocol}`
        : `tunnel --no-autoupdate --protocol ${config.argoProtocol} --url http://127.0.0.1:${getArgoTargetPort(config)}`
    }
`;

  return `# 完全自控 Docker Compose（仅使用官方镜像 / 本地 Dockerfile 构建，拒绝第三方打包镜像）
services:
  xray:
    image: ghcr.io/xtls/xray-core:${config.xrayVersion.trim()}
    container_name: netboxkit-xray
    restart: unless-stopped
    read_only: true
    security_opt:
      - no-new-privileges:true
    network_mode: host
    volumes:
      - ./xray/config.json:/etc/xray/config.json:ro
    command: ["run", "-c", "/etc/xray/config.json"]
${xrayPorts.length ? `    # 启用端口:\n${xrayPorts.map((p) => `    #${p.trimStart()}`).join('\n')}` : ''}

  sing-box:
    image: ghcr.io/sagernet/sing-box:${config.singboxVersion.trim()}
    container_name: netboxkit-singbox
    restart: unless-stopped
    read_only: true
    security_opt:
      - no-new-privileges:true
    network_mode: host
    volumes:
      - ./sing-box/config.json:/etc/sing-box/config.json:ro
      - ./certs:/etc/netboxkit/certs:ro
    command: ["run", "-c", "/etc/sing-box/config.json"]
${sbPorts.length ? `    # 启用端口:\n${sbPorts.map((p) => `    #${p.trimStart()}`).join('\n')}` : ''}
${cfService}`;
}

function buildWgcfProfile(config: NetBoxKitConfig): string {
  return `[Interface]
# 请在自己 VPS 上本地执行 wgcf register && wgcf generate 获取独立私钥与地址
PrivateKey = ${resolveWarpKey(config)}
Address = ${[config.warpIpv4.trim(), config.warpIpv6.trim()].filter(Boolean).join(', ')}
DNS = 1.1.1.1, 2606:4700:4700::1111
MTU = ${config.warpMtu}

[Peer]
PublicKey = ${config.warpPeerPublicKey.trim()}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = ${config.warpEndpoint.trim()}
PersistentKeepalive = 25
`;
}

function buildNetBoxScript(config: NetBoxKitConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = config.commandAlias.trim() || 'nbk';
  const sbVerNum = config.singboxVersion.trim().replace(/^v/, '');
  const wgcfVerNum = config.wgcfVersion.trim().replace(/^v/, '');

  return `#!/usr/bin/env bash
# NetBoxKit - 自控 Xray + sing-box + Cloudflare Argo + 15种WARP组合脚本
# 自控仓库: ${config.repoUrl.trim()}
# 分支/标签: ${config.repoBranch.trim()}
# 支持快捷子命令: list | del | upx | ups | upa | res | rep | install | status
# 原则：严格 TLS 1.2+、固定官方 Release 版本、SHA-256 校验、零第三方个人域名

set -euo pipefail
IFS=$'\\n\\t'

# ---------- 默认变量（支持通过环境变量覆盖，与 netboxkit 一键命令开箱即用） ----------
readonly REPO_URL="${config.repoUrl.trim()}"
readonly REPO_RAW_BASE="\${REPO_RAW_BASE:-${rawBase}}"
readonly CMD_ALIAS="${alias}"

readonly XRAY_VERSION="\${XRAY_VERSION:-${config.xrayVersion.trim()}}"
readonly SINGBOX_VERSION="\${SINGBOX_VERSION:-${config.singboxVersion.trim()}}"
readonly SINGBOX_VER_NUM="\${SINGBOX_VERSION#v}"
readonly CLOUDFLARED_VERSION="\${CLOUDFLARED_VERSION:-${config.cloudflaredVersion.trim()}}"
readonly WGCF_VERSION="\${WGCF_VERSION:-${config.wgcfVersion.trim()}}"
readonly WGCF_VER_NUM="\${WGCF_VERSION#v}"

APP_NAME="\${name:-${config.nodeName.trim()}}"
UUID="\${uuid:-${config.uuid.trim()}}"
REYM="\${reym:-${config.reym.trim()}}"
SHORT_ID="\${short_id:-${config.shortId.trim()}}"
CDNYM="\${cdnym:-${config.cdnym.trim()}}"
CFIP="\${cfip:-${config.cfip.trim()}}"
IPPZ="\${ippz:-${config.ippz}}"
OPEN_ALL_PORTS="\${oap:-${config.openAllPorts ? 'yes' : 'no'}}"

# 记录哪些协议变量被显式传入（即使留空或为 0 也表示用户想启用并自动分配随机端口）
_RAW_VLPT_SET="\${vlpt+1}"; _RAW_XHPT_SET="\${xhpt+1}"; _RAW_VXPT_SET="\${vxpt+1}"
_RAW_VWPT_SET="\${vwpt+1}"; _RAW_XUPT_SET="\${xupt+1}"; _RAW_XCPT_SET="\${xcpt+1}"
_RAW_VMPT_SET="\${vmpt+1}"; _RAW_HYPT_SET="\${hypt+1}"; _RAW_TUPT_SET="\${tupt+1}"
_RAW_ANPT_SET="\${anpt+1}"; _RAW_SNPT_SET="\${snpt+1}"; _RAW_NVPT_SET="\${nvpt+1}"
_RAW_ARPT_SET="\${arpt+1}"; _RAW_SSPT_SET="\${sspt+1}"; _RAW_SOPT_SET="\${sopt+1}"

# Xray 协议端口（6 项，默认留空不启用）
VLPT="\${vlpt:-${config.vlpt.enabled && config.vlpt.port ? config.vlpt.port : ''}}"
XHPT="\${xhpt:-${config.xhpt.enabled && config.xhpt.port ? config.xhpt.port : ''}}"
VXPT="\${vxpt:-${config.vxpt.enabled && config.vxpt.port ? config.vxpt.port : ''}}"
VWPT="\${vwpt:-${config.vwpt.enabled && config.vwpt.port ? config.vwpt.port : ''}}"
XUPT="\${xupt:-${config.xupt.enabled && config.xupt.port ? config.xupt.port : ''}}"
XCPT="\${xcpt:-${config.xcpt.enabled && config.xcpt.port ? config.xcpt.port : ''}}"

# sing-box 协议端口（9 项，默认留空不启用）
VMPT="\${vmpt:-${config.vmpt.enabled && config.vmpt.port ? config.vmpt.port : ''}}"
HYPT="\${hypt:-${config.hypt.enabled && config.hypt.port ? config.hypt.port : ''}}"
HYJPT="\${hyjpt:-${config.hypt.enabled ? config.hyjpt.trim() : ''}}"
TUPT="\${tupt:-${config.tupt.enabled && config.tupt.port ? config.tupt.port : ''}}"
ANPT="\${anpt:-${config.anpt.enabled && config.anpt.port ? config.anpt.port : ''}}"
SNPT="\${snpt:-${config.snpt.enabled && config.snpt.port ? config.snpt.port : ''}}"
NVPT="\${nvpt:-${config.nvpt.enabled && config.nvpt.port ? config.nvpt.port : ''}}"
ARPT="\${arpt:-${config.arpt.enabled && config.arpt.port ? config.arpt.port : ''}}"
SSPT="\${sspt:-${config.sspt.enabled && config.sspt.port ? config.sspt.port : ''}}"
SOPT="\${sopt:-${config.sopt.enabled && config.sopt.port ? config.sopt.port : ''}}"

# Argo 隧道（默认关闭）
ARGO_MODE="\${argo_mode:-${config.argoMode}}"
ARGO_TARGET="\${argo:-${config.argoMode === 'off' ? '' : config.argoTarget}}"
ARGO_PROTO="\${agqc:-${config.argoProtocol}}"
ARGO_DOMAIN="\${agn:-${config.argoMode === 'fixed' ? config.argoDomain.trim() : ''}}"
ARGO_TOKEN="\${agk:-}"

# 订阅与 15 种 WARP 出站组合（默认关闭/本地直连）
SUB_ENABLED="\${sub:-${config.subEnabled ? 'yes' : 'no'}}"
SUB_ID="\${subid:-${config.subId.trim()}}"
SUB_PORT="\${subpt:-${config.subPort || ''}}"
WARP_MODE="\${warp:-${config.warpMode}}"
WARP_ENDPOINT="\${WARP_ENDPOINT:-${config.warpEndpoint.trim()}}"
WARP_MTU="\${WARP_MTU:-${config.warpMtu}}"

readonly APP_DIR="/etc/netboxkit"
readonly BIN_DIR="/usr/local/bin"
readonly HASH_FILE="\${APP_DIR}/upstream-hashes.env"

USED_PORTS=" "
c_info() { printf '[INFO] %s\\n' "$*"; }
c_ok()   { printf '[OK]   %s\\n' "$*"; }
c_warn() { printf '[WARN] %s\\n' "$*" >&2; }
c_err()  { printf '[ERR]  %s\\n' "$*" >&2; exit 1; }

pick_free_port() {
  local p try=0
  while (( try < 200 )); do
    try=$((try + 1))
    p=$((10000 + RANDOM % 50000))
    [[ "\${USED_PORTS}" == *" \${p} "* ]] && continue
    if command -v ss >/dev/null 2>&1; then
      ss -tuln 2>/dev/null | grep -qE ":\${p}([[:space:]]|\$)" && continue
    fi
    USED_PORTS="\${USED_PORTS}\${p} "
    printf '%s' "\${p}"
    return 0
  done
  printf '%s' "$((20000 + RANDOM % 30000))"
}

resolve_port_var() {
  local var_name="$1" is_set="$2" val="$3"
  if [[ -n "\${val}" && "\${val}" != "0" ]]; then
    if [[ "\${val}" =~ ^[0-9]+$ ]] && (( val >= 1 && val <= 65535 )); then
      USED_PORTS="\${USED_PORTS}\${val} "
      printf -v "\${var_name}" '%s' "\${val}"
      return 0
    fi
    c_warn "变量 \${var_name} 端口无效（\${val}），已自动改为随机端口。"
    printf -v "\${var_name}" '%s' "$(pick_free_port)"
    return 0
  fi
  if [[ -n "\${is_set}" ]]; then
    local rp
    rp="$(pick_free_port)"
    c_info "变量 \${var_name} 未指定端口，已自动分配随机端口: \${rp}"
    printf -v "\${var_name}" '%s' "\${rp}"
  else
    printf -v "\${var_name}" '%s' ""
  fi
}

resolve_all_ports() {
  resolve_port_var VLPT "\${_RAW_VLPT_SET}" "\${VLPT}"
  resolve_port_var XHPT "\${_RAW_XHPT_SET}" "\${XHPT}"
  resolve_port_var VXPT "\${_RAW_VXPT_SET}" "\${VXPT}"
  resolve_port_var VWPT "\${_RAW_VWPT_SET}" "\${VWPT}"
  resolve_port_var XUPT "\${_RAW_XUPT_SET}" "\${XUPT}"
  resolve_port_var XCPT "\${_RAW_XCPT_SET}" "\${XCPT}"
  resolve_port_var VMPT "\${_RAW_VMPT_SET}" "\${VMPT}"
  resolve_port_var HYPT "\${_RAW_HYPT_SET}" "\${HYPT}"
  resolve_port_var TUPT "\${_RAW_TUPT_SET}" "\${TUPT}"
  resolve_port_var ANPT "\${_RAW_ANPT_SET}" "\${ANPT}"
  resolve_port_var SNPT "\${_RAW_SNPT_SET}" "\${SNPT}"
  resolve_port_var NVPT "\${_RAW_NVPT_SET}" "\${NVPT}"
  resolve_port_var ARPT "\${_RAW_ARPT_SET}" "\${ARPT}"
  resolve_port_var SSPT "\${_RAW_SSPT_SET}" "\${SSPT}"
  resolve_port_var SOPT "\${_RAW_SOPT_SET}" "\${SOPT}"
  [[ -z "\${SUB_PORT}" || "\${SUB_PORT}" == "0" ]] && SUB_PORT="18080"
  [[ -z "\${ARGO_TARGET}" ]] && ARGO_TARGET="vmpt"
  if [[ -n "\${ARGO_DOMAIN}" && "\${ARGO_MODE}" == "off" ]]; then
    ARGO_MODE="fixed"
  fi
}

require_root() {
  [[ "\${EUID:-$(id -u)}" -eq 0 ]] || c_err "请使用 root 或 sudo 运行此脚本。"
}

detect_arch() {
  case "$(uname -m)" in
    x86_64|amd64) echo "amd64" ;;
    aarch64|arm64) echo "arm64" ;;
    *) c_err "暂不支持的架构: $(uname -m)" ;;
  esac
}

secure_fetch() {
  local url="$1" dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl --fail --silent --show-error --location \\
      --proto '=https' --tlsv1.2 \\
      --connect-timeout 15 --max-time 180 \\
      --output "\${dest}" "\${url}"
  elif command -v wget >/dev/null 2>&1; then
    wget --quiet --https-only --secure-protocol=TLSv1_2 \\
      --timeout=30 --output-document="\${dest}" "\${url}"
  else
    c_err "请先安装 curl 或 wget。"
  fi
}

verify_sha256() {
  local file="$1" expected="$2"
  if [[ -z "\${expected}" || "\${expected}" == "TODO_"* ]]; then
    c_warn "未在 \${HASH_FILE} 中锁定该文件 SHA-256，跳过硬阻断校验。"
    return 0
  fi
  local actual
  actual="$(sha256sum "\${file}" | awk '{print $1}')"
  if [[ "\${actual}" != "\${expected}" ]]; then
    rm -f "\${file}"
    c_err "SHA-256 校验失败！期望: \${expected}，实际: \${actual}"
  fi
  c_ok "SHA-256 校验通过: \${actual:0:16}..."
}

load_pinned_hashes() {
  if [[ -f "\${HASH_FILE}" ]]; then
    # shellcheck source=/dev/null
    source "\${HASH_FILE}"
  fi
}

install_deps() {
  local missing_pkgs=()
  local need_cert="no"
  [[ -n "\${XUPT}\${XCPT}\${HYPT}\${TUPT}\${ANPT}\${NVPT}" ]] && need_cert="yes"

  if ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then
    missing_pkgs+=("curl" "ca-certificates")
  fi
  command -v tar >/dev/null 2>&1 || missing_pkgs+=("tar")
  command -v python3 >/dev/null 2>&1 || missing_pkgs+=("python3")
  if [[ "\${need_cert}" == "yes" ]] && ! command -v openssl >/dev/null 2>&1; then
    missing_pkgs+=("openssl")
  fi

  if (( \${#missing_pkgs[@]} == 0 )); then
    c_ok "基础依赖已就绪，跳过系统软件源更新。"
    return 0
  fi

  c_info "检测到缺失依赖 (\${missing_pkgs[*]})，正在安装..."
  if command -v apt-get >/dev/null 2>&1; then
    if ! DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "\${missing_pkgs[@]}" >/dev/null 2>&1; then
      DEBIAN_FRONTEND=noninteractive apt-get update -y \\
        -o Acquire::Languages=none \\
        -o Acquire::PDiffs=false \\
        -o Acquire::GzipIndexes=true || c_err "apt-get update 失败（可能机器内存过低），请手动安装: \${missing_pkgs[*]}"
      DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \\
        -o Acquire::Languages=none "\${missing_pkgs[@]}"
    fi
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y "\${missing_pkgs[@]}"
  elif command -v yum >/dev/null 2>&1; then
    yum install -y "\${missing_pkgs[@]}"
  elif command -v apk >/dev/null 2>&1; then
    apk add --no-cache "\${missing_pkgs[@]}"
  else
    c_err "请先手动安装缺失依赖: \${missing_pkgs[*]}"
  fi
}

extract_xray_zip() {
  local zip_file="$1" dest_dir="$2"
  if command -v unzip >/dev/null 2>&1; then
    unzip -q -o "\${zip_file}" xray geoip.dat geosite.dat -d "\${dest_dir}"
  else
    python3 - "\${zip_file}" "\${dest_dir}" <<'PYUNZIP'
import os, sys, zipfile
zf_path, out_dir = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(zf_path) as zf:
    for name in ("xray", "geoip.dat", "geosite.dat"):
        if name in zf.namelist():
            with zf.open(name) as src, open(os.path.join(out_dir, name), "wb") as dst:
                dst.write(src.read())
PYUNZIP
  fi
}

install_xray() {
  local force="\${1:-}" arch x_arch tmp expected var_name
  if [[ "\${force}" != "force" && -x "\${BIN_DIR}/xray" ]] && "\${BIN_DIR}/xray" version 2>/dev/null | grep -qF "\${XRAY_VERSION#v}"; then
    c_info "Xray-core \${XRAY_VERSION} 已安装，跳过重复下载。"
    return 0
  fi
  arch="$(detect_arch)"
  load_pinned_hashes
  [[ "\${arch}" == "amd64" ]] && x_arch="64" || x_arch="arm64-v8a"
  tmp="$(mktemp -d)"
  c_info "下载官方 Xray-core \${XRAY_VERSION} (\${x_arch})..."
  secure_fetch "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${x_arch}.zip" "\${tmp}/xray.zip"
  var_name="XRAY_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}/xray.zip" "\${expected}"
  extract_xray_zip "\${tmp}/xray.zip" "\${BIN_DIR}"
  chmod 0755 "\${BIN_DIR}/xray"
  rm -rf "\${tmp}"
  c_ok "Xray-core 安装完成"
}

install_singbox() {
  local force="\${1:-}" arch tmp expected var_name
  if [[ "\${force}" != "force" && -x "\${BIN_DIR}/sing-box" ]] && "\${BIN_DIR}/sing-box" version 2>/dev/null | grep -qF "\${SINGBOX_VER_NUM}"; then
    c_info "sing-box \${SINGBOX_VERSION} 已安装，跳过重复下载。"
    return 0
  fi
  arch="$(detect_arch)"
  load_pinned_hashes
  tmp="$(mktemp -d)"
  c_info "下载官方 sing-box \${SINGBOX_VERSION} (\${arch})..."
  secure_fetch "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/sing-box-\${SINGBOX_VER_NUM}-linux-\${arch}.tar.gz" "\${tmp}/sb.tar.gz"
  var_name="SINGBOX_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}/sb.tar.gz" "\${expected}"
  tar -xzf "\${tmp}/sb.tar.gz" -C "\${tmp}"
  install -m 0755 "\${tmp}/sing-box-${sbVerNum}-linux-\${arch}/sing-box" "\${BIN_DIR}/sing-box" 2>/dev/null || \\
    install -m 0755 "\${tmp}/sing-box-\${SINGBOX_VER_NUM}-linux-\${arch}/sing-box" "\${BIN_DIR}/sing-box"
  rm -rf "\${tmp}"
  c_ok "sing-box 安装完成"
}

install_cloudflared() {
  local force="\${1:-}" arch tmp expected var_name
  if [[ "\${force}" != "force" && -x "\${BIN_DIR}/cloudflared" ]] && "\${BIN_DIR}/cloudflared" --version 2>/dev/null | grep -qF "\${CLOUDFLARED_VERSION}"; then
    c_info "cloudflared \${CLOUDFLARED_VERSION} 已安装，跳过重复下载。"
    return 0
  fi
  arch="$(detect_arch)"
  load_pinned_hashes
  tmp="$(mktemp)"
  c_info "下载官方 cloudflared \${CLOUDFLARED_VERSION} (\${arch})..."
  secure_fetch "https://github.com/cloudflare/cloudflared/releases/download/\${CLOUDFLARED_VERSION}/cloudflared-linux-\${arch}" "\${tmp}"
  var_name="CLOUDFLARED_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}" "\${expected}"
  install -m 0755 "\${tmp}" "\${BIN_DIR}/cloudflared"
  rm -f "\${tmp}"
  c_ok "cloudflared 安装完成"
}

install_wgcf() {
  local arch tmp expected var_name
  if [[ -x "\${BIN_DIR}/wgcf" ]]; then
    c_info "wgcf 已安装，跳过重复下载。"
    return 0
  fi
  arch="$(detect_arch)"
  load_pinned_hashes
  tmp="$(mktemp)"
  c_info "下载官方 wgcf \${WGCF_VERSION} (\${arch})..."
  secure_fetch "https://github.com/ViRb3/wgcf/releases/download/\${WGCF_VERSION}/wgcf_${wgcfVerNum}_linux_\${arch}" "\${tmp}"
  var_name="WGCF_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}" "\${expected}"
  install -m 0755 "\${tmp}" "\${BIN_DIR}/wgcf"
  rm -f "\${tmp}"
  c_ok "wgcf 安装完成"
}

ensure_local_secrets() {
  mkdir -p "\${APP_DIR}/xray" "\${APP_DIR}/sing-box" "\${APP_DIR}/certs" "\${APP_DIR}/sub"
  chmod 700 "\${APP_DIR}"

  if [[ -z "\${UUID}" ]]; then
    if [[ -f "\${APP_DIR}/uuid" ]]; then
      UUID="$(cat "\${APP_DIR}/uuid")"
    elif [[ -x "\${BIN_DIR}/xray" ]]; then
      UUID="$("\${BIN_DIR}/xray" uuid)"
      printf '%s' "\${UUID}" > "\${APP_DIR}/uuid"
      chmod 600 "\${APP_DIR}/uuid"
    else
      UUID="$(python3 -c 'import uuid; print(uuid.uuid4())')"
      printf '%s' "\${UUID}" > "\${APP_DIR}/uuid"
      chmod 600 "\${APP_DIR}/uuid"
    fi
  fi

  if [[ ! -f "\${APP_DIR}/reality.env" ]]; then
    local keys priv="" pub=""
    if [[ -x "\${BIN_DIR}/xray" ]]; then
      keys="$("\${BIN_DIR}/xray" x25519)"
      priv="$(printf '%s\\n' "\${keys}" | awk '/PrivateKey:|Private key:/ {print $NF}' | head -n1)"
      pub="$(printf '%s\\n' "\${keys}" | awk '/Password:|Public key:/ {print $NF}' | head -n1)"
    fi
    cat > "\${APP_DIR}/reality.env" <<EOF
REALITY_PRIVATE_KEY="\${priv}"
REALITY_PUBLIC_KEY="\${pub}"
EOF
    chmod 600 "\${APP_DIR}/reality.env"
  fi

  if [[ -n "\${XUPT}\${XCPT}\${HYPT}\${TUPT}\${ANPT}\${NVPT}" && ( ! -f "\${APP_DIR}/certs/cert.pem" || ! -f "\${APP_DIR}/certs/private.key" ) ]]; then
    if command -v openssl >/dev/null 2>&1; then
      local cert_cn="\${REYM:-www.microsoft.com}"
      openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \\
        -keyout "\${APP_DIR}/certs/private.key" \\
        -out "\${APP_DIR}/certs/cert.pem" \\
        -days 3650 -subj "/CN=\${cert_cn}" >/dev/null 2>&1
      chmod 600 "\${APP_DIR}/certs/private.key"
    else
      c_warn "未检测到 openssl，无法生成本地自签证书（TLS 类入站可能无法启动）。"
    fi
  fi

  if [[ -n "\${SSPT}" && ! -f "\${APP_DIR}/ss2022.key" ]]; then
    "\${BIN_DIR}/sing-box" generate rand --base64 16 > "\${APP_DIR}/ss2022.key"
    chmod 600 "\${APP_DIR}/ss2022.key"
  fi

  if [[ -n "\${SNPT}" && ! -f "\${APP_DIR}/snell.psk" ]]; then
    "\${BIN_DIR}/sing-box" generate rand --base64 24 > "\${APP_DIR}/snell.psk"
    chmod 600 "\${APP_DIR}/snell.psk"
  fi
}

build_local_configs_and_links() {
  # shellcheck source=/dev/null
  source "\${APP_DIR}/reality.env"
  local ss_key="" snell_psk="" server_ip="" eff_reym="" eff_name="" eff_cfip="" eff_sid=""
  [[ -f "\${APP_DIR}/ss2022.key" ]] && ss_key="$(cat "\${APP_DIR}/ss2022.key")"
  [[ -f "\${APP_DIR}/snell.psk" ]] && snell_psk="$(cat "\${APP_DIR}/snell.psk")"
  [[ -z "\${SUB_ID}" ]] && SUB_ID="\${UUID}"
  [[ -z "\${SUB_PORT}" || "\${SUB_PORT}" == "0" ]] && SUB_PORT="18080"
  eff_reym="\${REYM:-www.microsoft.com}"
  eff_name="\${APP_NAME:-node}"
  eff_cfip="\${CFIP:-www.visa.com.sg}"
  eff_sid="\${SHORT_ID:-a1b2c3d4}"

  if [[ -n "\${WARP_MODE}" && ! -f "\${APP_DIR}/wgcf-profile.conf" && -x "\${BIN_DIR}/wgcf" ]]; then
    c_info "未检测到 wgcf-profile.conf，正在为 WARP 本地注册独立免费账号..."
    (cd "\${APP_DIR}" && wgcf register --accept-tos >/dev/null 2>&1 && wgcf generate >/dev/null 2>&1 && chmod 600 wgcf-account.toml wgcf-profile.conf) || c_warn "WARP 自动注册失败，暂回退直连出站（可稍后重试）。"
  fi

  server_ip="$(curl --fail --silent --max-time 4 https://api.ipify.org 2>/dev/null || curl --fail --silent --max-time 4 https://ifconfig.me 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo '<SERVER_IP>')"

  mkdir -p "\${APP_DIR}/xray" "\${APP_DIR}/sing-box" "\${APP_DIR}/sub/\${SUB_ID}"
  APP_DIR="\${APP_DIR}" \\
  SERVER_IP="\${server_ip}" \\
  APP_NAME="\${eff_name}" \\
  UUID="\${UUID}" \\
  REYM="\${eff_reym}" \\
  SHORT_ID="\${eff_sid}" \\
  REALITY_PRIVATE_KEY="\${REALITY_PRIVATE_KEY}" \\
  REALITY_PUBLIC_KEY="\${REALITY_PUBLIC_KEY}" \\
  SS_KEY="\${ss_key}" \\
  SNELL_PSK="\${snell_psk}" \\
  CDNYM="\${CDNYM}" \\
  CFIP="\${eff_cfip}" \\
  IPPZ="\${IPPZ}" \\
  VLPT="\${VLPT}" XHPT="\${XHPT}" VXPT="\${VXPT}" VWPT="\${VWPT}" XUPT="\${XUPT}" XCPT="\${XCPT}" \\
  VMPT="\${VMPT}" HYPT="\${HYPT}" HYJPT="\${HYJPT}" TUPT="\${TUPT}" ANPT="\${ANPT}" SNPT="\${SNPT}" NVPT="\${NVPT}" ARPT="\${ARPT}" SSPT="\${SSPT}" SOPT="\${SOPT}" \\
  ARGO_MODE="\${ARGO_MODE}" ARGO_TARGET="\${ARGO_TARGET}" ARGO_DOMAIN="\${ARGO_DOMAIN}" \\
  WARP_MODE="\${WARP_MODE}" WARP_ENDPOINT="\${WARP_ENDPOINT}" WARP_MTU="\${WARP_MTU}" \\
  SUB_ID="\${SUB_ID}" \\
  python3 - <<'PYEOF'
import base64, json, os, re, urllib.parse

env = os.environ.get
app_dir = env("APP_DIR", "/etc/netboxkit")
uuid = env("UUID", "")
reym = env("REYM", "www.microsoft.com") or "www.microsoft.com"
sid = env("SHORT_ID", "a1b2c3d4") or "a1b2c3d4"
rpriv = env("REALITY_PRIVATE_KEY", "")
rpub = env("REALITY_PUBLIC_KEY", "")
ss_key = env("SS_KEY", "")
snell_psk = env("SNELL_PSK", "")
server_ip = env("SERVER_IP", "<SERVER_IP>") or "<SERVER_IP>"
name = env("APP_NAME", "node") or "node"
cfip = env("CDNYM", "") or env("CFIP", "www.visa.com.sg") or "www.visa.com.sg"
ippz = env("IPPZ", "auto")
argo_mode = env("ARGO_MODE", "off")
argo_target = env("ARGO_TARGET", "vmpt")
argo_domain = env("ARGO_DOMAIN", "") or "<TRYCLOUDFLARE_DOMAIN>"
warp_mode = env("WARP_MODE", "")
warp_ep = env("WARP_ENDPOINT", "engage.cloudflareclient.com:2408")
warp_mtu = int(env("WARP_MTU", "1280") or "1280")
sub_id = env("SUB_ID", uuid) or uuid or "sub"

def pnum(key):
    v = env(key, "").strip()
    return int(v) if v.isdigit() and 1 <= int(v) <= 65535 else 0

warp_cfg = None
wgcf_path = os.path.join(app_dir, "wgcf-profile.conf")
if warp_mode and os.path.isfile(wgcf_path):
    txt = open(wgcf_path, "r", encoding="utf-8", errors="ignore").read()
    m_priv = re.search(r"^PrivateKey\\s*=\\s*(.+)$", txt, re.M)
    m_addr = re.search(r"^Address\\s*=\\s*(.+)$", txt, re.M)
    m_pub = re.search(r"^PublicKey\\s*=\\s*(.+)$", txt, re.M)
    if m_priv and m_addr and m_pub:
        addrs = [a.strip() for a in m_addr.group(1).split(",") if a.strip()]
        warp_cfg = {"priv": m_priv.group(1).strip(), "addrs": addrs, "pub": m_pub.group(1).strip()}

def pick_addrs(addrs, stack):
    v4 = [a for a in addrs if "." in a]
    v6 = [a for a in addrs if ":" in a]
    if stack == "4": return v4 or addrs
    if stack == "6": return v6 or addrs
    return addrs

xray_warp = "4" if "x4" in warp_mode else ("6" if "x6" in warp_mode else ("dual" if "x" in warp_mode else ""))
sb_warp = "4" if "s4" in warp_mode else ("6" if "s6" in warp_mode else ("dual" if "s" in warp_mode else ""))

x_in = []
s_in = []
links = []
cert_pem = os.path.join(app_dir, "certs/cert.pem")
cert_key = os.path.join(app_dir, "certs/private.key")
enc_name = lambda s: urllib.parse.quote(s, safe="")

if pnum("VLPT"):
    p = pnum("VLPT")
    x_in.append({"tag":"in-vlpt","listen":"0.0.0.0","port":p,"protocol":"vless","settings":{"clients":[{"id":uuid,"flow":"xtls-rprx-vision"}],"decryption":"none"},"streamSettings":{"network":"tcp","security":"reality","realitySettings":{"show":False,"dest":f"{reym}:443","xver":0,"serverNames":[reym],"privateKey":rpriv,"shortIds":[sid]}},"sniffing":{"enabled":True,"destOverride":["http","tls","quic"]}})
    links.append(f"vless://{uuid}@{server_ip}:{p}?encryption=none&flow=xtls-rprx-vision&security=reality&sni={reym}&fp=chrome&pbk={rpub}&sid={sid}&type=tcp#{enc_name(name+'-vl-reality')}")

if pnum("XHPT"):
    p = pnum("XHPT")
    x_in.append({"tag":"in-xhpt","listen":"0.0.0.0","port":p,"protocol":"vless","settings":{"clients":[{"id":uuid}],"decryption":"none"},"streamSettings":{"network":"xhttp","xhttpSettings":{"path":"/xhttp-reality","mode":"auto"},"security":"reality","realitySettings":{"show":False,"dest":f"{reym}:443","xver":0,"serverNames":[reym],"privateKey":rpriv,"shortIds":[sid]}},"sniffing":{"enabled":True,"destOverride":["http","tls","quic"]}})
    links.append(f"vless://{uuid}@{server_ip}:{p}?encryption=none&security=reality&sni={reym}&fp=chrome&pbk={rpub}&sid={sid}&type=xhttp&path=%2Fxhttp-reality&mode=auto#{enc_name(name+'-xh-reality')}")

if pnum("VXPT"):
    p = pnum("VXPT")
    x_in.append({"tag":"in-vxpt","listen":"127.0.0.1","port":p,"protocol":"vless","settings":{"clients":[{"id":uuid}],"decryption":"none"},"streamSettings":{"network":"xhttp","xhttpSettings":{"path":"/vless-xhttp","mode":"auto"},"security":"none"}})
    host = argo_domain if (argo_mode != "off" and argo_target == "vxpt") else server_ip
    lp = 443 if (argo_mode != "off" and argo_target == "vxpt") else p
    links.append(f"vless://{uuid}@{cfip}:{lp}?encryption=none&security=tls&sni={host}&host={host}&type=xhttp&path=%2Fvless-xhttp&mode=auto#{enc_name(name+'-vx-xhttp')}")

if pnum("VWPT"):
    p = pnum("VWPT")
    x_in.append({"tag":"in-vwpt","listen":"127.0.0.1","port":p,"protocol":"vless","settings":{"clients":[{"id":uuid}],"decryption":"none"},"streamSettings":{"network":"ws","wsSettings":{"path":"/vless-ws"},"security":"none"}})
    host = argo_domain if (argo_mode != "off" and argo_target == "vwpt") else server_ip
    lp = 443 if (argo_mode != "off" and argo_target == "vwpt") else p
    links.append(f"vless://{uuid}@{cfip}:{lp}?encryption=none&security=tls&sni={host}&host={host}&type=ws&path=%2Fvless-ws#{enc_name(name+'-vw-ws')}")

if pnum("XUPT"):
    p = pnum("XUPT")
    x_in.append({"tag":"in-xupt","listen":"0.0.0.0","port":p,"protocol":"vless","settings":{"clients":[{"id":uuid}],"decryption":"none"},"streamSettings":{"network":"xhttp","xhttpSettings":{"path":"/xhttp-udp","mode":"packet-up"},"security":"tls","tlsSettings":{"alpn":["h3"],"certificates":[{"certificateFile":cert_pem,"keyFile":cert_key}]}}})
    links.append(f"vless://{uuid}@{server_ip}:{p}?encryption=none&security=tls&sni={reym}&alpn=h3&type=xhttp&path=%2Fxhttp-udp&mode=packet-up#{enc_name(name+'-xu-udp')}")

if pnum("XCPT"):
    p = pnum("XCPT")
    x_in.append({"tag":"in-xcpt","listen":"0.0.0.0","port":p,"protocol":"vless","settings":{"clients":[{"id":uuid}],"decryption":"none"},"streamSettings":{"network":"xhttp","xhttpSettings":{"path":"/xhttp-both","mode":"auto"},"security":"tls","tlsSettings":{"alpn":["h3","h2","http/1.1"],"certificates":[{"certificateFile":cert_pem,"keyFile":cert_key}]}}})
    links.append(f"vless://{uuid}@{server_ip}:{p}?encryption=none&security=tls&sni={reym}&alpn=h3,h2&type=xhttp&path=%2Fxhttp-both&mode=auto#{enc_name(name+'-xc-tcp-udp')}")

if pnum("VMPT"):
    p = pnum("VMPT")
    s_in.append({"type":"vmess","tag":"in-vmpt","listen":"127.0.0.1","listen_port":p,"users":[{"uuid":uuid,"alterId":0}],"transport":{"type":"ws","path":"/vmess-ws"}})
    host = argo_domain if (argo_mode != "off" and argo_target == "vmpt") else server_ip
    lp = 443 if (argo_mode != "off" and argo_target == "vmpt") else p
    vm = {"v":"2","ps":f"{name}-vm-ws","add":cfip,"port":str(lp),"id":uuid,"aid":"0","scy":"auto","net":"ws","type":"none","host":host,"path":"/vmess-ws","tls":"tls","sni":host}
    links.append("vmess://" + base64.b64encode(json.dumps(vm, separators=(",",":")).encode()).decode())

if pnum("HYPT"):
    p = pnum("HYPT")
    s_in.append({"type":"hysteria2","tag":"in-hypt","listen":"::","listen_port":p,"users":[{"password":uuid}],"tls":{"enabled":True,"server_name":reym,"alpn":["h3"],"certificate_path":cert_pem,"key_path":cert_key}})
    mp = env("HYJPT", "").strip()
    mport_q = f"&mport={urllib.parse.quote(mp, safe='')}" if mp else ""
    links.append(f"hysteria2://{uuid}@{server_ip}:{p}?insecure=1&sni={reym}{mport_q}#{enc_name(name+'-hy2')}")

if pnum("TUPT"):
    p = pnum("TUPT")
    s_in.append({"type":"tuic","tag":"in-tupt","listen":"::","listen_port":p,"users":[{"uuid":uuid,"password":uuid}],"congestion_control":"bbr","tls":{"enabled":True,"server_name":reym,"alpn":["h3"],"certificate_path":cert_pem,"key_path":cert_key}})
    links.append(f"tuic://{uuid}:{uuid}@{server_ip}:{p}?congestion_control=bbr&alpn=h3&sni={reym}&allow_insecure=1#{enc_name(name+'-tuic5')}")

if pnum("ANPT"):
    p = pnum("ANPT")
    s_in.append({"type":"anytls","tag":"in-anpt","listen":"::","listen_port":p,"users":[{"password":uuid}],"tls":{"enabled":True,"server_name":reym,"certificate_path":cert_pem,"key_path":cert_key}})
    links.append(f"anytls://{uuid}@{server_ip}:{p}?sni={reym}&insecure=1#{enc_name(name+'-anytls')}")

if pnum("SNPT"):
    p = pnum("SNPT")
    s_in.append({"type":"snell","tag":"in-snpt","listen":"::","listen_port":p,"psk":snell_psk or uuid[:24],"version":6})
    links.append(f"snell://{snell_psk or uuid[:24]}@{server_ip}:{p}?version=6#{enc_name(name+'-snell6')}")

if pnum("NVPT"):
    p = pnum("NVPT")
    s_in.append({"type":"naive","tag":"in-nvpt","listen":"::","listen_port":p,"users":[{"username":"user","password":uuid}],"tls":{"enabled":True,"server_name":reym,"certificate_path":cert_pem,"key_path":cert_key}})
    links.append(f"naive+https://user:{uuid}@{server_ip}:{p}#{enc_name(name+'-naive')}")

if pnum("ARPT"):
    p = pnum("ARPT")
    s_in.append({"type":"anytls","tag":"in-arpt","listen":"::","listen_port":p,"users":[{"password":uuid}],"tls":{"enabled":True,"server_name":reym,"reality":{"enabled":True,"handshake":{"server":reym,"server_port":443},"private_key":rpriv,"short_id":[sid]}}})
    links.append(f"anytls://{uuid}@{server_ip}:{p}?security=reality&sni={reym}&pbk={rpub}&sid={sid}#{enc_name(name+'-any-reality')}")

if pnum("SSPT"):
    p = pnum("SSPT")
    s_in.append({"type":"shadowsocks","tag":"in-sspt","listen":"::","listen_port":p,"method":"2022-blake3-aes-128-gcm","password":ss_key})
    ui = base64.b64encode(f"2022-blake3-aes-128-gcm:{ss_key}".encode()).decode()
    links.append(f"ss://{ui}@{server_ip}:{p}#{enc_name(name+'-ss2022')}")

if pnum("SOPT"):
    p = pnum("SOPT")
    s_in.append({"type":"socks","tag":"in-sopt","listen":"127.0.0.1","listen_port":p,"users":[]})

ds = "UseIPv4" if ippz in ("4","ipv4") else ("UseIPv6" if ippz in ("6","ipv6") else "AsIs")
x_out = [{"tag":"direct","protocol":"freedom","settings":{"domainStrategy":ds}},{"tag":"block","protocol":"blackhole"}]
x_rules = [{"type":"field","ip":["geoip:private"],"outboundTag":"block"},{"type":"field","protocol":["bittorrent"],"outboundTag":"block"}]
if warp_cfg and xray_warp:
    x_out.append({"tag":"warp-out","protocol":"wireguard","settings":{"secretKey":warp_cfg["priv"],"address":pick_addrs(warp_cfg["addrs"],xray_warp),"peers":[{"publicKey":warp_cfg["pub"],"allowedIPs":["0.0.0.0/0","::/0"],"endpoint":warp_ep,"keepAlive":25}],"mtu":warp_mtu,"noKernelTun":True}})
    x_rules.append({"type":"field","network":"tcp,udp","outboundTag":"warp-out"})

x_doc = {"log":{"loglevel":"warning"},"inbounds":x_in,"outbounds":x_out,"routing":{"domainStrategy":"IPIfNonMatch","rules":x_rules}}

s_rules = [{"action":"sniff"},{"ip_is_private":True,"action":"reject"},{"protocol":"bittorrent","action":"reject"}]
s_eps = []
if warp_cfg and sb_warp:
    ep_host, ep_port = warp_ep.rsplit(":", 1)
    s_eps.append({"type":"wireguard","tag":"warp-ep","system":False,"address":pick_addrs(warp_cfg["addrs"],sb_warp),"private_key":warp_cfg["priv"],"mtu":warp_mtu,"peers":[{"address":ep_host.strip("[]"),"port":int(ep_port),"public_key":warp_cfg["pub"],"allowed_ips":["0.0.0.0/0","::/0"],"persistent_keepalive_interval":25}]})
    s_rules.append({"network":["tcp","udp"],"outbound":"warp-ep"})

s_doc = {"log":{"level":"warn","timestamp":True},"inbounds":s_in,"outbounds":[{"type":"direct","tag":"direct"}],"route":{"rules":s_rules,"final":"warp-ep" if s_eps else "direct"}}
if s_eps:
    s_doc["endpoints"] = s_eps

open(os.path.join(app_dir, "xray/config.json"), "w", encoding="utf-8").write(json.dumps(x_doc, indent=2) + "\\n")
open(os.path.join(app_dir, "sing-box/config.json"), "w", encoding="utf-8").write(json.dumps(s_doc, indent=2) + "\\n")

plain = "\\n".join(links)
b64 = base64.b64encode(plain.encode()).decode() if plain else ""
open(os.path.join(app_dir, "sub-links.txt"), "w", encoding="utf-8").write(plain + "\\n")
sub_dir = os.path.join(app_dir, "sub", sub_id)
os.makedirs(sub_dir, exist_ok=True)
open(os.path.join(sub_dir, "sub"), "w", encoding="utf-8").write(b64 + "\\n")
PYEOF

  chmod 600 "\${APP_DIR}/xray/config.json" "\${APP_DIR}/sing-box/config.json" "\${APP_DIR}/sub-links.txt"
  c_ok "已在 VPS 本地动态生成 Xray / sing-box 配置与真实节点订阅"
}

setup_hy2_port_hopping() {
  if [[ -z "\${HYPT}" || -z "\${HYJPT}" ]]; then return 0; fi
  if ! command -v iptables >/dev/null 2>&1; then
    c_warn "未检测到 iptables，跳过 Hysteria2 端口跳跃规则。"
    return 0
  fi
  local IFS=' '
  local tok start_p end_p
  for tok in \${HYJPT}; do
    if [[ "\${tok}" =~ ^([0-9]+)[-:]([0-9]+)$ ]]; then
      start_p="\${BASH_REMATCH[1]}"
      end_p="\${BASH_REMATCH[2]}"
      iptables -t nat -C PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
        iptables -t nat -A PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}"
    elif [[ "\${tok}" =~ ^[0-9]+$ ]]; then
      iptables -t nat -C PREROUTING -p udp --dport "\${tok}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
        iptables -t nat -A PREROUTING -p udp --dport "\${tok}" -j REDIRECT --to-ports "\${HYPT}"
    fi
  done
  c_ok "已配置 Hysteria2 端口跳跃: \${HYJPT} -> \${HYPT}"
}

open_firewall_if_requested() {
  if [[ "\${OPEN_ALL_PORTS}" != "yes" ]]; then return 0; fi
  c_warn "已开启 oap=yes，尝试放行本机防火墙端口（生产环境建议仅放行所需端口）。"
  if command -v ufw >/dev/null 2>&1; then ufw disable >/dev/null 2>&1 || true; fi
  if command -v iptables >/dev/null 2>&1; then
    iptables -P INPUT ACCEPT 2>/dev/null || true
    iptables -P FORWARD ACCEPT 2>/dev/null || true
  fi
}

install_services() {
  command -v systemctl >/dev/null 2>&1 || { c_warn "未检测到 systemd，请手动启动内核进程。"; return 0; }
  local py_bin x_count s_count
  py_bin="$(command -v python3 || true)"
  x_count=0
  s_count=0
  if [[ -n "\${py_bin}" ]]; then
    x_count="$("\${py_bin}" -c 'import json,sys; print(len(json.load(open(sys.argv[1])).get("inbounds",[])))' "\${APP_DIR}/xray/config.json" 2>/dev/null || echo 0)"
    s_count="$("\${py_bin}" -c 'import json,sys; print(len(json.load(open(sys.argv[1])).get("inbounds",[])))' "\${APP_DIR}/sing-box/config.json" 2>/dev/null || echo 0)"
  fi

  cat > /etc/systemd/system/netboxkit-xray.service <<EOF
[Unit]
Description=NetBoxKit Xray-core
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=\${BIN_DIR}/xray run -c \${APP_DIR}/xray/config.json
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ReadOnlyPaths=\${APP_DIR}

[Install]
WantedBy=multi-user.target
EOF

  cat > /etc/systemd/system/netboxkit-singbox.service <<EOF
[Unit]
Description=NetBoxKit sing-box
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=\${BIN_DIR}/sing-box run -c \${APP_DIR}/sing-box/config.json
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ReadOnlyPaths=\${APP_DIR}

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  if (( x_count > 0 )); then
    if "\${BIN_DIR}/xray" run -test -c "\${APP_DIR}/xray/config.json"; then
      systemctl enable --now netboxkit-xray.service
    else
      c_warn "Xray 配置校验未通过，已跳过启动 netboxkit-xray 服务。"
    fi
  else
    systemctl disable --now netboxkit-xray.service 2>/dev/null || true
    c_info "未启用任何 Xray 协议，跳过 netboxkit-xray 服务。"
  fi

  if (( s_count > 0 )); then
    if "\${BIN_DIR}/sing-box" check -c "\${APP_DIR}/sing-box/config.json"; then
      systemctl enable --now netboxkit-singbox.service
    else
      c_warn "sing-box 配置校验未通过，已跳过启动 netboxkit-singbox 服务。"
    fi
  else
    systemctl disable --now netboxkit-singbox.service 2>/dev/null || true
    c_info "未启用任何 sing-box 协议，跳过 netboxkit-singbox 服务。"
  fi

  if [[ "\${ARGO_MODE}" != "off" ]]; then
    local target_port=""
    case "\${ARGO_TARGET}" in
      vwpt) target_port="\${VWPT}" ;;
      vxpt) target_port="\${VXPT}" ;;
      *)    target_port="\${VMPT}" ;;
    esac

    if [[ "\${ARGO_MODE}" == "fixed" && -z "\${ARGO_TOKEN}" ]]; then
      systemctl disable --now netboxkit-argo.service 2>/dev/null || true
      c_warn "未传入固定隧道 Token (agk)，已跳过 netboxkit-argo 启动（避免无效 Token 循环报错；传入 agk 后重跑 rep 即可启用）。"
    elif [[ "\${ARGO_MODE}" == "temp" && -z "\${target_port}" ]]; then
      systemctl disable --now netboxkit-argo.service 2>/dev/null || true
      c_warn "临时隧道回源目标 (\${ARGO_TARGET}) 未启用，已跳过 netboxkit-argo 启动（请同时勾选对应协议如 vmpt/vwpt/vxpt）。"
    else
      local cf_cmd="\${BIN_DIR}/cloudflared tunnel --no-autoupdate --protocol \${ARGO_PROTO} --url http://127.0.0.1:\${target_port}"
      local env_line=""
      if [[ "\${ARGO_MODE}" == "fixed" ]]; then
        printf 'TUNNEL_TOKEN=%s\\n' "\${ARGO_TOKEN}" > "\${APP_DIR}/argo.env"
        chmod 600 "\${APP_DIR}/argo.env"
        env_line="EnvironmentFile=\${APP_DIR}/argo.env"
        cf_cmd="\${BIN_DIR}/cloudflared tunnel run --no-autoupdate --protocol \${ARGO_PROTO}"
      fi

      cat > /etc/systemd/system/netboxkit-argo.service <<EOF
[Unit]
Description=NetBoxKit Cloudflare Tunnel
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
\${env_line}
ExecStart=\${cf_cmd}
Restart=on-failure
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF
      systemctl daemon-reload
      systemctl enable --now netboxkit-argo.service
    fi
  else
    systemctl disable --now netboxkit-argo.service 2>/dev/null || true
  fi

  if [[ "\${SUB_ENABLED}" == "yes" ]]; then
    if [[ -z "\${py_bin}" ]]; then
      c_warn "未找到 python3，跳过本地订阅 HTTP 服务。"
    else
      [[ -z "\${SUB_ID}" ]] && SUB_ID="\${UUID}"
      [[ -z "\${SUB_PORT}" || "\${SUB_PORT}" == "0" ]] && SUB_PORT="18080"
      cat > /etc/systemd/system/netboxkit-sub.service <<EOF
[Unit]
Description=NetBoxKit Local Subscription HTTP
After=network-online.target

[Service]
Type=simple
WorkingDirectory=\${APP_DIR}/sub
ExecStart=\${py_bin} -m http.server \${SUB_PORT} --bind 127.0.0.1
Restart=on-failure
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF
      mkdir -p "\${APP_DIR}/sub/\${SUB_ID}"
      systemctl daemon-reload
      systemctl enable --now netboxkit-sub.service
      c_ok "本地订阅服务仅监听 127.0.0.1:\${SUB_PORT}/\${SUB_ID}/"
    fi
  else
    systemctl disable --now netboxkit-sub.service 2>/dev/null || true
  fi
}

restart_services() {
  if command -v systemctl >/dev/null 2>&1; then
    for svc in netboxkit-xray netboxkit-singbox netboxkit-argo netboxkit-sub; do
      systemctl list-unit-files "\${svc}.service" >/dev/null 2>&1 && systemctl restart "\${svc}.service" 2>/dev/null || true
    done
    c_ok "已重启全部 NetBoxKit 服务"
  fi
}

show_nodes_and_status() {
  echo "========================================"
  echo "NetBoxKit 节点与状态 (\${CMD_ALIAS})"
  echo "WARP 组合: \${WARP_MODE:-local-direct}"
  echo "========================================"
  for svc in netboxkit-xray netboxkit-singbox netboxkit-argo netboxkit-sub; do
    if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files "\${svc}.service" >/dev/null 2>&1; then
      systemctl is-active --quiet "\${svc}.service" && echo "\${svc}: 运行中" || echo "\${svc}: 未运行"
    fi
  done
  if [[ -f "\${APP_DIR}/sub-links.txt" ]]; then
    echo "--- 节点模板 ---"
    cat "\${APP_DIR}/sub-links.txt"
  fi
  echo "--- 出口 Cloudflare Trace ---"
  curl --fail --silent --max-time 6 https://www.cloudflare.com/cdn-cgi/trace | grep -E '^(ip|loc|warp|colo)=' || true
  echo "========================================"
}

uninstall_all() {
  read -r -p "确认停止全部服务并删除 \${APP_DIR}？输入 yes 确认: " ok
  [[ "\${ok}" == "yes" ]] || { c_info "已取消卸载。"; return 0; }
  if command -v systemctl >/dev/null 2>&1; then
    for svc in netboxkit-xray netboxkit-singbox netboxkit-argo netboxkit-sub; do
      systemctl disable --now "\${svc}.service" 2>/dev/null || true
      rm -f "/etc/systemd/system/\${svc}.service"
    done
    systemctl daemon-reload
  fi
  rm -rf "\${APP_DIR}"
  rm -f "\${BIN_DIR}/\${CMD_ALIAS}"
  c_ok "已清理全部服务与配置。"
}

install_shortcut() {
  if [[ -f "$0" && "$0" != "\${BIN_DIR}/\${CMD_ALIAS}" && "$0" != /dev/fd/* ]]; then
    install -m 0755 "$0" "\${BIN_DIR}/\${CMD_ALIAS}"
  elif [[ ! -x "\${BIN_DIR}/\${CMD_ALIAS}" && -n "\${REPO_RAW_BASE:-}" ]]; then
    secure_fetch "\${REPO_RAW_BASE}/netbox.sh" "\${BIN_DIR}/\${CMD_ALIAS}" 2>/dev/null && chmod 0755 "\${BIN_DIR}/\${CMD_ALIAS}" || true
  fi
}

run_install_flow() {
  resolve_all_ports
  install_deps
  local need_xray="no" need_sb="no"
  [[ -n "\${VLPT}\${XHPT}\${VXPT}\${VWPT}\${XUPT}\${XCPT}\${ARPT}" ]] && need_xray="yes"
  [[ -n "\${VMPT}\${HYPT}\${TUPT}\${ANPT}\${SNPT}\${NVPT}\${ARPT}\${SSPT}\${SOPT}" ]] && need_sb="yes"
  [[ "\${need_xray}" == "yes" ]] && install_xray
  [[ "\${need_sb}" == "yes" ]] && install_singbox
  [[ "\${ARGO_MODE}" != "off" ]] && install_cloudflared
  [[ -n "\${WARP_MODE}" ]] && install_wgcf
  ensure_local_secrets
  build_local_configs_and_links
  open_firewall_if_requested
  setup_hy2_port_hopping
  install_services
  show_nodes_and_status
}

show_menu() {
  cat <<EOF
========================================
  NetBoxKit 管理台 (\${CMD_ALIAS})
  自控仓库: \${REPO_URL}
========================================
  list) 查看节点与服务状态
  upx)  升级 Xray-core 官方内核
  ups)  升级 sing-box 官方内核
  upa)  升级 cloudflared (Argo) 官方内核
  res)  重启全部服务
  rep)  按当前环境变量调整配置并更新
  del)  安全卸载并清理
  1)    一键完整安装
  0)    退出
========================================
EOF
}

main() {
  require_root
  install_shortcut
  local action="\${1:-install}"
  case "\${action}" in
    install|rep) run_install_flow; exit 0 ;;
    list|status) show_nodes_and_status; exit 0 ;;
    upx) install_xray force; restart_services; exit 0 ;;
    ups) install_singbox force; restart_services; exit 0 ;;
    upa) install_cloudflared force; restart_services; exit 0 ;;
    res) restart_services; exit 0 ;;
    del|uninstall) uninstall_all; exit 0 ;;
    menu) ;;
    *) c_warn "未知子命令: \${action}"; show_menu; exit 1 ;;
  esac

  while true; do
    show_menu
    read -r -p "请输入选项: " choice
    case "\${choice}" in
      1|rep) run_install_flow ;;
      list) show_nodes_and_status ;;
      upx) install_xray force; restart_services ;;
      ups) install_singbox force; restart_services ;;
      upa) install_cloudflared force; restart_services ;;
      res) restart_services ;;
      del) uninstall_all; exit 0 ;;
      0) exit 0 ;;
      *) c_warn "无效选项。" ;;
    esac
    echo
  done
}

main "$@"
`;
}

function buildUpdateHashesScript(config: NetBoxKitConfig): string {
  const sbNum = config.singboxVersion.trim().replace(/^v/, '');
  const wgcfNum = config.wgcfVersion.trim().replace(/^v/, '');
  return `#!/usr/bin/env bash
# 在可信本地环境计算官方 Release 的真实 SHA-256，生成 upstream-hashes.env
set -euo pipefail

XRAY_VERSION="${config.xrayVersion.trim()}"
SINGBOX_VERSION="${config.singboxVersion.trim()}"
SINGBOX_VER_NUM="${sbNum}"
CLOUDFLARED_VERSION="${config.cloudflaredVersion.trim()}"
WGCF_VERSION="${config.wgcfVersion.trim()}"
WGCF_VER_NUM="${wgcfNum}"
OUT_FILE="upstream-hashes.env"

calc_sha() {
  curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "$1" \\
    | sha256sum | awk '{print $1}'
}

echo "# 由 scripts/update-upstream-hashes.sh 生成，核对官方校验值后提交到私有仓库" > "\${OUT_FILE}"
for arch in amd64 arm64; do
  [[ "\${arch}" == "amd64" ]] && x_arch="64" || x_arch="arm64-v8a"
  echo "XRAY_SHA256_\${arch}=$(calc_sha "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${x_arch}.zip")" >> "\${OUT_FILE}"
  echo "SINGBOX_SHA256_\${arch}=$(calc_sha "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/sing-box-\${SINGBOX_VER_NUM}-linux-\${arch}.tar.gz")" >> "\${OUT_FILE}"
  echo "CLOUDFLARED_SHA256_\${arch}=$(calc_sha "https://github.com/cloudflare/cloudflared/releases/download/\${CLOUDFLARED_VERSION}/cloudflared-linux-\${arch}")" >> "\${OUT_FILE}"
  echo "WGCF_SHA256_\${arch}=$(calc_sha "https://github.com/ViRb3/wgcf/releases/download/\${WGCF_VERSION}/wgcf_\${WGCF_VER_NUM}_linux_\${arch}")" >> "\${OUT_FILE}"
done

echo "已生成 \${OUT_FILE}"
`;
}

function buildGithubWorkflow(): string {
  return `name: Verify NetBoxKit Repo

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

permissions:
  contents: read

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: ShellCheck scripts
        run: |
          shellcheck --severity=warning netbox.sh paas.sh paash.sh paasnb.sh paasnbh.sh container/nodejs/start.sh scripts/update-upstream-hashes.sh

      - name: Validate JSON configs
        run: |
          jq empty xray/config.json
          jq empty sing-box/config.json

      - name: Verify SHA-256 manifest
        run: |
          sha256sum -c manifest.sha256

      - name: Reject insecure TLS flags in scripts
        run: |
          if grep -rnE '(--no-check-certificate|curl[[:space:]]+-[a-zA-Z]*k|http://([^1]|1[^2]))' netbox.sh paas.sh paash.sh paasnb.sh paasnbh.sh container/ scripts/; then
            echo "发现不安全的 TLS 参数或明文 HTTP 下载，请修正。"
            exit 1
          fi
`;
}

function buildSapMarkdown(config: NetBoxKitConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  return `# SAP / PaaS 容器环境部署说明（自控版）

本文件对应 NetBoxKit 的容器 / PaaS 部署分支脚本，全部脚本均仅指向你自己的私有仓库 \`${config.repoUrl.trim()}\`。

## 脚本说明

- \`paas.sh\`：基础 Argo 临时隧道方案（适合无公网入站端口的容器）
- \`paash.sh\`：Argo + 扩展协议方案（Hysteria2 / AnyTLS 等）
- \`paasnb.sh\`：sing-box + Argo 组合方案
- \`paasnbh.sh\`：Xray + sing-box 双核 + Argo + 本地订阅方案
- \`container/nodejs/start.sh\`：Node.js 容器启动入口
- \`_worker.js\`：Cloudflare Workers 反向代理入口模板

## 快速启动

\`\`\`bash
bash <(curl -fsSL --proto '=https' --tlsv1.2 ${rawBase}/paasnbh.sh)
\`\`\`
`;
}

function buildLicense(): string {
  return `GNU GENERAL PUBLIC LICENSE
Version 3, 29 June 2007

Copyright (C) Free Software Foundation, Inc. <https://fsf.org/>
Everyone is permitted to copy and distribute verbatim copies of this license
document, but changing it is not allowed.

This private repository is maintained independently by its owner.
Full license text: https://www.gnu.org/licenses/gpl-3.0.txt
`;
}

function buildReadme(config: NetBoxKitConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = config.commandAlias.trim() || 'nbk';
  const warpCombo = getWarpCombo(config.warpMode);

  const enabledList = ALL_PROTOCOL_KEYS.filter((k) => config[k].enabled).map(
    (k) => `- \`${k}\`：端口 \`${config[k].port}\``,
  );

  return `# NetBoxKit — 自控多核代理工具包

本仓库提供完整的多核代理与隧道部署套件（**6 种 Xray 协议 + 9 种 sing-box 协议 + 15 种 WARP 出站组合 + Cloudflare Argo 临时/固定隧道 + 本地订阅 + 独立一键快捷网站 \`index.html\`**），但所有仓库地址、更新源、Workers 与容器镜像均完全由你自己控制，零第三方作者依赖。

## 当前配置摘要

${enabledList.length > 0 ? enabledList.join('\n') : '- 暂未启用入站协议'}
- Cloudflare Argo：\`${config.argoMode}\`（回源 \`${config.argoTarget}\` · 传输 \`${config.argoProtocol}\`）
- WARP 出站组合：\`${config.warpMode || 'local'}\`（${warpCombo.label}）
- 官方锁定版本：Xray \`${config.xrayVersion}\` · sing-box \`${config.singboxVersion}\` · cloudflared \`${config.cloudflaredVersion}\` · wgcf \`${config.wgcfVersion}\`

## 一键无交互部署（VPS）

\`\`\`bash
bash <(curl -fsSL --proto '=https' --tlsv1.2 ${rawBase}/netbox.sh)
\`\`\`

安装后可使用快捷管理命令：

\`\`\`bash
${alias} list   # 查看节点与运行状态
${alias} upx    # 升级 Xray-core 内核
${alias} ups    # 升级 sing-box 内核
${alias} upa    # 升级 cloudflared 内核
${alias} res    # 重启全部服务
${alias} del    # 安全卸载并清理
\`\`\`

## 托管你自己的独立一键快捷网站

将本仓库推送至 GitHub 后，在仓库 **Settings → Pages** 选择 \`main\` 分支根目录，即可发布属于你自己的 \`index.html\` 一键命令生成器快捷站（完全替代第三方网页生成器）。

## Docker Compose 部署

\`\`\`bash
cp env.example .env
docker compose --env-file .env up -d
\`\`\`
`;
}

function buildManifest(files: GeneratedFile[], config: NetBoxKitConfig): string {
  const header = [
    '# NetBoxKit Integrity Manifest (SHA-256)',
    `# Repository: ${config.repoUrl.trim()} (${config.repoBranch.trim()})`,
    '# Verify on VPS: sha256sum -c manifest.sha256',
    '',
  ];
  const entries = files.map((f) => `${f.sha256}  ${f.path}`);
  return `${header.join('\n')}${entries.join('\n')}\n`;
}

export function generateAllFiles(config: NetBoxKitConfig): GeneratedFile[] {
  const sub = buildSubLinks(config);

  const coreFiles: GeneratedFile[] = [
    makeFile(
      'index.html',
      'index.html',
      '快捷站与脚本',
      'html',
      '可独立部署到 GitHub Pages 的私有 NetBoxKit 一键命令快捷网站（含粘贴反向解析与 7 个快捷按钮）。',
      buildStandaloneShortcutHtml(config),
    ),
    makeFile(
      'netbox.sh',
      'netbox.sh',
      '快捷站与脚本',
      'bash',
      '主无交互/交互部署脚本：15 协议、15 种 WARP 组合、list/del/upx/ups/upa/res/rep 快捷命令与 SHA-256 校验。',
      buildNetBoxScript(config),
    ),
    makeFile(
      'scripts/update-upstream-hashes.sh',
      'update-upstream-hashes.sh',
      '快捷站与脚本',
      'bash',
      '在可信本地环境计算 Xray / sing-box / cloudflared / wgcf 官方 Release 的真实 SHA-256。',
      buildUpdateHashesScript(config),
    ),
    makeFile(
      'paas.sh',
      'paas.sh',
      'PaaS 与容器',
      'bash',
      'PaaS 基础 Argo 隧道部署脚本（仅拉取你的自控仓库）。',
      buildPaaSScript(config, 'paas.sh', 'PaaS 基础 Argo 模式', 'export argo_mode="temp"\nexport argo="vmpt"'),
    ),
    makeFile(
      'paash.sh',
      'paash.sh',
      'PaaS 与容器',
      'bash',
      'PaaS 多协议扩展部署脚本（含 Hysteria2 / AnyTLS 环境变量默认）。',
      buildPaaSScript(config, 'paash.sh', 'PaaS 扩展协议模式', `export hypt="\${hypt:-${config.hypt.port || 24443}}"\nexport anpt="\${anpt:-${config.anpt.port || 26443}}"\nexport argo_mode="temp"`),
    ),
    makeFile(
      'paasnb.sh',
      'paasnb.sh',
      'PaaS 与容器',
      'bash',
      'sing-box + Argo 容器环境启动脚本。',
      buildPaaSScript(config, 'paasnb.sh', 'sing-box + Argo 模式', `export vmpt="\${vmpt:-${config.vmpt.port || 8003}}"\nexport argo="\${argo:-vmpt}"\nexport argo_mode="temp"`),
    ),
    makeFile(
      'paasnbh.sh',
      'paasnbh.sh',
      'PaaS 与容器',
      'bash',
      'Xray + sing-box 双核 + Argo + 本地订阅组合部署脚本。',
      buildPaaSScript(config, 'paasnbh.sh', '双核 + Argo + 订阅模式', `export vmpt="\${vmpt:-${config.vmpt.port || 8003}}"\nexport vwpt="\${vwpt:-${config.vwpt.port || 8002}}"\nexport sub="\${sub:-yes}"\nexport argo_mode="temp"`),
    ),
    makeFile(
      'container/nodejs/start.sh',
      'container/nodejs/start.sh',
      'PaaS 与容器',
      'bash',
      'Node.js 容器平台一键启动入口脚本（零第三方作者引用）。',
      buildContainerNodeStart(config),
    ),
    makeFile(
      '_worker.js',
      '_worker.js',
      'PaaS 与容器',
      'javascript',
      'Cloudflare Workers WebSocket 反向代理模板（绑定你自己的 Argo 域名）。',
      buildWorkerJs(config),
    ),
    makeFile(
      'docker-compose.yml',
      'docker-compose.yml',
      'PaaS 与容器',
      'yaml',
      '基于官方 ghcr.io 镜像与 cloudflare/cloudflared 的只读强化 Compose 编排。',
      buildDockerCompose(config),
    ),
    makeFile(
      'Dockerfile',
      'Dockerfile',
      'PaaS 与容器',
      'dockerfile',
      '基于 Alpine 3.21 自建三核镜像，构建时强制 HTTPS TLS 1.2+ 拉取官方二进制。',
      buildDockerfile(config),
    ),
    makeFile(
      'xray/config.json',
      'xray/config.json',
      '内核与隧道配置',
      'json',
      'Xray-core 配置（覆盖全部 6 个可选协议与 WARP WireGuard 出站）。',
      buildXrayConfig(config),
    ),
    makeFile(
      'sing-box/config.json',
      'sing-box/config.json',
      '内核与隧道配置',
      'json',
      'sing-box 1.13 配置（覆盖全部 9 个可选协议与 WARP endpoint）。',
      buildSingboxConfig(config),
    ),
    makeFile(
      'cloudflared/config.yml',
      'cloudflared/config.yml',
      '内核与隧道配置',
      'yaml',
      'Cloudflare Argo 隧道配置（支持 off / temp / fixed 与 http2 / quic）。',
      buildCloudflaredConfig(config),
    ),
    makeFile(
      'wgcf-profile.conf',
      'wgcf-profile.conf',
      '内核与隧道配置',
      'ini',
      '标准 WireGuard 配置文件模板，填入 VPS 本地注册的独立私钥即可。',
      buildWgcfProfile(config),
    ),
    makeFile(
      'env.example',
      'env.example',
      '内核与隧道配置',
      'ini',
      '完整 15 协议与 15 种 WARP 组合的环境变量模板（无真实私钥/Token）。',
      buildEnvExample(config),
    ),
    makeFile(
      'sub-links.txt',
      'sub-links.txt',
      '内核与隧道配置',
      'text',
      '客户端导入 URI 模板与 Base64 聚合订阅预览。',
      sub.plain,
    ),
    makeFile(
      '.github/workflows/verify.yml',
      'verify.yml',
      '完整性与审计',
      'yaml',
      'GitHub Actions CI 安全门禁：ShellCheck、jq、SHA-256 校验与弱 TLS 禁令扫描。',
      buildGithubWorkflow(),
    ),
    makeFile(
      'PAAS.md',
      'PAAS.md',
      '文档',
      'markdown',
      'PaaS / 容器平台（paas.sh / paasnbh.sh）部署说明。',
      buildSapMarkdown(config),
    ),
    makeFile(
      'LICENSE',
      'LICENSE',
      '文档',
      'text',
      'GPL-3.0 开源许可证文件。',
      buildLicense(),
    ),
    makeFile(
      'README.md',
      'README.md',
      '文档',
      'markdown',
      '完整中文说明文档：一键部署、7 个快捷命令与 GitHub Pages 快捷站发布教程。',
      buildReadme(config),
    ),
  ];

  const manifestFile = makeFile(
    'manifest.sha256',
    'manifest.sha256',
    '完整性与审计',
    'text',
    '全部 21 个仓库文件的真实 SHA-256 校验清单（由浏览器实时计算）。',
    buildManifest(coreFiles, config),
  );

  return [...coreFiles, manifestFile];
}
