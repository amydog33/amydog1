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
    const isArgoTarget = config.argoMode !== 'off' && config.argoTarget === 'vxpt';
    inbounds.push({
      tag: 'in-vxpt-xhttp',
      listen: isArgoTarget ? '127.0.0.1' : '0.0.0.0',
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
    const isArgoTarget = config.argoMode !== 'off' && config.argoTarget === 'vwpt';
    inbounds.push({
      tag: 'in-vwpt-ws',
      listen: isArgoTarget ? '127.0.0.1' : '0.0.0.0',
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
    const isArgoTarget = config.argoMode !== 'off' && config.argoTarget === 'vmpt';
    inbounds.push({
      type: 'vmess',
      tag: 'in-vmpt-ws',
      listen: isArgoTarget ? '127.0.0.1' : '::',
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
      users: [{ name: 'user', password: uuid }],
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
      mode: 'default',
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
      users: [{ name: 'user', password: uuid }],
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
  const customName = config.nodeName.trim();
  const nodeLabel = (fallbackTag: string) => customName || `node-${fallbackTag}`;
  const argoHost =
    config.argoMode === 'fixed'
      ? config.argoDomain.trim() || 'argo.example.com'
      : '<TRYCLOUDFLARE_DOMAIN>';

  const links: string[] = [];

  if (config.vlpt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.vlpt.port}?encryption=none&flow=xtls-rprx-vision&security=reality&sni=${reym}&fp=chrome&pbk=<REALITY_PUBLIC_KEY>&sid=${sid}&type=tcp#${encodeURIComponent(nodeLabel('vl-reality'))}`,
    );
  }
  if (config.xhpt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.xhpt.port}?encryption=none&security=reality&sni=${reym}&fp=chrome&pbk=<REALITY_PUBLIC_KEY>&sid=${sid}&type=xhttp&path=%2Fxhttp-reality&mode=auto#${encodeURIComponent(nodeLabel('xh-reality'))}`,
    );
  }
  if (config.vxpt.enabled) {
    const isArgoTarget = config.argoMode !== 'off' && config.argoTarget === 'vxpt';
    if (isArgoTarget) {
      links.push(
        `vless://${uuid}@${cfip}:443?encryption=none&security=tls&sni=${argoHost}&host=${argoHost}&type=xhttp&path=%2Fvless-xhttp&mode=auto#${encodeURIComponent(nodeLabel('vx-xhttp'))}`,
      );
    } else {
      links.push(
        `vless://${uuid}@${host}:${config.vxpt.port}?encryption=none&security=none&type=xhttp&path=%2Fvless-xhttp&mode=auto#${encodeURIComponent(nodeLabel('vx-xhttp'))}`,
      );
    }
  }
  if (config.vwpt.enabled) {
    const isArgoTarget = config.argoMode !== 'off' && config.argoTarget === 'vwpt';
    if (isArgoTarget) {
      links.push(
        `vless://${uuid}@${cfip}:443?encryption=none&security=tls&sni=${argoHost}&host=${argoHost}&type=ws&path=%2Fvless-ws#${encodeURIComponent(nodeLabel('vw-ws'))}`,
      );
    } else {
      links.push(
        `vless://${uuid}@${host}:${config.vwpt.port}?encryption=none&security=none&type=ws&path=%2Fvless-ws#${encodeURIComponent(nodeLabel('vw-ws'))}`,
      );
    }
  }
  if (config.xupt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.xupt.port}?encryption=none&security=tls&sni=${reym}&alpn=h3&allowInsecure=1&type=xhttp&path=%2Fxhttp-udp&mode=packet-up#${encodeURIComponent(nodeLabel('xu-udp'))}`,
    );
  }
  if (config.xcpt.enabled) {
    links.push(
      `vless://${uuid}@${host}:${config.xcpt.port}?encryption=none&security=tls&sni=${reym}&alpn=h3,h2&allowInsecure=1&type=xhttp&path=%2Fxhttp-both&mode=auto#${encodeURIComponent(nodeLabel('xc-tcp-udp'))}`,
    );
  }
  if (config.vmpt.enabled) {
    const isArgoTarget = config.argoMode !== 'off' && config.argoTarget === 'vmpt';
    const vmessObj = {
      v: '2',
      ps: nodeLabel('vm-ws'),
      add: isArgoTarget ? cfip : host,
      port: String(isArgoTarget ? 443 : config.vmpt.port),
      id: uuid,
      aid: '0',
      scy: 'auto',
      net: 'ws',
      type: 'none',
      host: isArgoTarget ? argoHost : host,
      path: '/vmess-ws',
      tls: isArgoTarget ? 'tls' : '',
      sni: isArgoTarget ? argoHost : '',
    };
    links.push(`vmess://${encodeBase64Utf8(JSON.stringify(vmessObj))}`);
  }
  if (config.hypt.enabled) {
    const mportNorm = config.hyjpt.trim().replace(/:/g, '-').replace(/[\s,]+/g, ',');
    const mport = mportNorm ? `&mport=${encodeURIComponent(mportNorm)}` : '';
    links.push(
      `hysteria2://${uuid}@${host}:${config.hypt.port}?insecure=1&sni=${reym}${mport}#${encodeURIComponent(nodeLabel('hy2'))}`,
    );
  }
  if (config.tupt.enabled) {
    links.push(
      `tuic://${uuid}:${uuid}@${host}:${config.tupt.port}?congestion_control=bbr&alpn=h3&sni=${reym}&allow_insecure=1#${encodeURIComponent(nodeLabel('tuic5'))}`,
    );
  }
  if (config.anpt.enabled) {
    links.push(
      `anytls://${uuid}@${host}:${config.anpt.port}?sni=${reym}&insecure=1#${encodeURIComponent(nodeLabel('anytls'))}`,
    );
  }
  if (config.snpt.enabled) {
    links.push(
      `snell://<SNELL_PSK>@${host}:${config.snpt.port}?version=6#${encodeURIComponent(nodeLabel('snell6'))}`,
    );
  }
  if (config.nvpt.enabled) {
    links.push(
      `naive+https://user:${uuid}@${host}:${config.nvpt.port}#${encodeURIComponent(nodeLabel('naive'))}`,
    );
  }
  if (config.arpt.enabled) {
    links.push(
      `anytls://${uuid}@${host}:${config.arpt.port}?security=reality&sni=${reym}&pbk=<REALITY_PUBLIC_KEY>&sid=${sid}#${encodeURIComponent(nodeLabel('any-reality'))}`,
    );
  }
  if (config.sspt.enabled) {
    const userInfo = encodeBase64Utf8('2022-blake3-aes-128-gcm:<SS2022_BASE64_16B_KEY>');
    links.push(`ss://${userInfo}@${host}:${config.sspt.port}#${encodeURIComponent(nodeLabel('ss2022'))}`);
  }
  if (config.sopt.enabled) {
    links.push(`socks5://127.0.0.1:${config.sopt.port}#${encodeURIComponent(nodeLabel('socks5-local'))}`);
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
# 完全自控版本，拉取并强校验 manifest.sha256 后执行自控仓库中的 netbox.sh
set -euo pipefail

export REPO_RAW_BASE="${rawBase}"
${extraEnv}

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "\${TMP_DIR}"' EXIT

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o "\${TMP_DIR}/netbox.sh" "\${REPO_RAW_BASE}/netbox.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o "\${TMP_DIR}/manifest.sha256" "\${REPO_RAW_BASE}/manifest.sha256"

EXPECTED_SHA="$(awk '$2 == "netbox.sh" {print $1; exit}' "\${TMP_DIR}/manifest.sha256")"
ACTUAL_SHA="$(sha256sum "\${TMP_DIR}/netbox.sh" | awk '{print $1}')"
if [[ -z "\${EXPECTED_SHA}" || "\${ACTUAL_SHA}" != "\${EXPECTED_SHA}" ]]; then
  echo "[错误] netbox.sh SHA-256 校验失败，拒绝执行！" >&2
  exit 1
fi

bash "\${TMP_DIR}/netbox.sh" install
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
export subid="\${subid:-${config.subId.trim()}}"
export subpt="\${subpt:-${config.subPort || 18080}}"

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o "\${APP_HOME}/netbox.sh" "${rawBase}/netbox.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o "\${APP_HOME}/manifest.sha256" "${rawBase}/manifest.sha256"

EXPECTED_SHA="$(awk '$2 == "netbox.sh" {print $1; exit}' "\${APP_HOME}/manifest.sha256")"
ACTUAL_SHA="$(sha256sum "\${APP_HOME}/netbox.sh" | awk '{print $1}')"
if [[ -z "\${EXPECTED_SHA}" || "\${ACTUAL_SHA}" != "\${EXPECTED_SHA}" ]]; then
  echo "[错误] netbox.sh SHA-256 校验失败，拒绝启动！" >&2
  exit 1
fi

chmod +x "\${APP_HOME}/netbox.sh"
exec bash "\${APP_HOME}/netbox.sh" install
`;
}

function buildDockerfile(config: NetBoxKitConfig): string {
  const xrayVer = config.xrayVersion.trim();
  const sbVer = config.singboxVersion.trim();
  const sbVerNum = sbVer.replace(/^v/, '');
  const cfVer = config.cloudflaredVersion.trim();

  return `# 完全自控的多核容器镜像（仅拉取官方 Release，严格 TLS 1.2+ 与上游 SHA-256 校验）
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
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
      -o /tmp/xray.zip.dgst "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${XRAY_ARCH}.zip.dgst"; \\
    XRAY_EXP="$(awk -F'= *' '/^SHA2-256=/{print $2; exit}' /tmp/xray.zip.dgst | tr -d '\\r ')"; \\
    XRAY_ACT="$(sha256sum /tmp/xray.zip | awk '{print $1}')"; \\
    [ -n "\${XRAY_EXP}" ] && [ "\${XRAY_ACT}" = "\${XRAY_EXP}" ]; \\
    unzip -q -o /tmp/xray.zip xray geoip.dat geosite.dat -d /usr/local/bin; \\
    rm -f /tmp/xray.zip /tmp/xray.zip.dgst; \\
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
      -o /tmp/sb.tar.gz "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/sing-box-\${SINGBOX_VER_NUM}-linux-\${SB_ARCH}.tar.gz"; \\
    if curl --fail --silent --location --proto '=https' --tlsv1.2 \\
      -o /tmp/sb.sums "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/checksums.txt" 2>/dev/null; then \\
      SB_EXP="$(awk -v f="sing-box-\${SINGBOX_VER_NUM}-linux-\${SB_ARCH}.tar.gz" '$2 == f {print $1; exit}' /tmp/sb.sums)"; \\
      [ -z "\${SB_EXP}" ] || [ "$(sha256sum /tmp/sb.tar.gz | awk '{print $1}')" = "\${SB_EXP}" ]; \\
      rm -f /tmp/sb.sums; \\
    fi; \\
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

# 兼容常见协议简写别名（如 vless/hy2/vmess/tuic/snell/anytls/naive/ss2022/socks5）
[[ -z "\${vlpt+1}" && -n "\${vless+1}" ]] && vlpt="\${vless}"
[[ -z "\${xhpt+1}" && -n "\${xhttp+1}" ]] && xhpt="\${xhttp}"
[[ -z "\${vwpt+1}" && -n "\${vlws+1}" ]] && vwpt="\${vlws}"
[[ -z "\${vmpt+1}" && -n "\${vmess+1}" ]] && vmpt="\${vmess}"
[[ -z "\${hypt+1}" && -n "\${hy2+1}" ]] && hypt="\${hy2}"
[[ -z "\${tupt+1}" && -n "\${tuic+1}" ]] && tupt="\${tuic}"
[[ -z "\${anpt+1}" && -n "\${anytls+1}" ]] && anpt="\${anytls}"
[[ -z "\${snpt+1}" && -n "\${snell+1}" ]] && snpt="\${snell}"
[[ -z "\${nvpt+1}" && -n "\${naive+1}" ]] && nvpt="\${naive}"
[[ -z "\${sspt+1}" && -n "\${ss2022+1}" ]] && sspt="\${ss2022}"
[[ -z "\${sopt+1}" && -n "\${socks5+1}" ]] && sopt="\${socks5}"
[[ -z "\${sopt+1}" && -n "\${socks+1}" ]] && sopt="\${socks}"
[[ -z "\${REYM}" && -n "\${sni:-}" ]] && REYM="\${sni}"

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
[[ -z "\${_RAW_HYPT_SET}" && -n "\${HYJPT}" ]] && _RAW_HYPT_SET="1"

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

# ---------- 终端彩色与状态高亮 ----------
if [[ -t 1 ]] || [[ -n "\${SSH_TTY:-}" ]] || [[ "\${TERM:-}" =~ ^(xterm|vt|screen|tmux|linux|rxvt) ]]; then
  C_RESET="\\033[0m"
  C_BOLD="\\033[1m"
  C_DIM="\\033[2m"
  C_RED="\\033[31m"
  C_GREEN="\\033[32m"
  C_YELLOW="\\033[33m"
  C_CYAN="\\033[36m"
else
  C_RESET=""
  C_BOLD=""
  C_DIM=""
  C_RED=""
  C_GREEN=""
  C_YELLOW=""
  C_CYAN=""
fi

USED_PORTS=" "
c_info() { printf "%b[信息]%b %s\\n" "\${C_CYAN}" "\${C_RESET}" "$*"; }
c_ok()   { printf "%b[成功]%b %s\\n" "\${C_GREEN}" "\${C_RESET}" "$*"; }
c_warn() { printf "%b[提示]%b %s\\n" "\${C_YELLOW}" "\${C_RESET}" "$*" >&2; }
c_err()  { printf "%b[错误]%b %s\\n" "\${C_RED}" "\${C_RESET}" "$*" >&2; exit 1; }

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
  if [[ -n "\${ARGO_DOMAIN}\${ARGO_TOKEN}" && "\${ARGO_MODE}" == "off" ]]; then
    ARGO_MODE="fixed"
  elif [[ ( "\${ARGO_TARGET}" == "vmpt" || "\${ARGO_TARGET}" == "vwpt" || "\${ARGO_TARGET}" == "vxpt" ) && "\${ARGO_MODE}" == "off" ]]; then
    ARGO_MODE="temp"
  fi
  [[ -z "\${ARGO_TARGET}" ]] && ARGO_TARGET="vmpt"
  if [[ "\${ARGO_MODE}" != "off" ]]; then
    case "\${ARGO_TARGET}" in
      vwpt) [[ -z "\${_RAW_VWPT_SET}" && -z "\${VWPT}" ]] && _RAW_VWPT_SET="1" ;;
      vxpt) [[ -z "\${_RAW_VXPT_SET}" && -z "\${VXPT}" ]] && _RAW_VXPT_SET="1" ;;
      *)    [[ -z "\${_RAW_VMPT_SET}" && -z "\${VMPT}" ]] && _RAW_VMPT_SET="1" ;;
    esac
  fi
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
  if ! [[ "\${SUB_PORT}" =~ ^[0-9]+$ ]] || (( SUB_PORT < 1 || SUB_PORT > 65535 )); then
    c_warn "订阅端口无效（\${SUB_PORT}），已重置为 18080。"
    SUB_PORT="18080"
  fi
  [[ "\${ARGO_PROTO}" == "quic" ]] || ARGO_PROTO="http2"
  REYM="\${REYM//[^a-zA-Z0-9.-]/}"
  STRICT_SHA256="\${STRICT_SHA256:-no}"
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
    if [[ "\${STRICT_SHA256:-no}" == "yes" ]]; then
      rm -f "\${file}"
      c_err "STRICT_SHA256=yes 已开启，但缺少 SHA-256 预期值，拒绝安装未经校验的二进制。"
    fi
    c_warn "未获取到固定 SHA-256 摘要，跳过硬阻断校验（可生成 upstream-hashes.env 启用）。"
    return 0
  fi
  local actual
  actual="$(sha256sum "\${file}" | awk '{print $1}')"
  if [[ "\${actual,,}" != "\${expected,,}" ]]; then
    rm -f "\${file}"
    c_err "SHA-256 校验失败！期望: \${expected}，实际: \${actual}"
  fi
  c_ok "SHA-256 校验通过: \${actual:0:16}..."
}

load_pinned_hashes() {
  local src_file="\${HASH_FILE}" tmp_hash=""
  if [[ ! -f "\${src_file}" && -n "\${REPO_RAW_BASE:-}" ]]; then
    tmp_hash="$(mktemp)"
    if secure_fetch "\${REPO_RAW_BASE}/upstream-hashes.env" "\${tmp_hash}" 2>/dev/null; then
      src_file="\${tmp_hash}"
    else
      rm -f "\${tmp_hash}"
      tmp_hash=""
    fi
  fi
  if [[ -f "\${src_file}" ]]; then
    local line key val
    while IFS= read -r line || [[ -n "\${line}" ]]; do
      [[ "\${line}" =~ ^[[:space:]]*# || -z "\${line// }" ]] && continue
      if [[ "\${line}" =~ ^([A-Z0-9_]+)=([a-fA-F0-9]{64})[[:space:]]*$ ]]; then
        key="\${BASH_REMATCH[1]}"
        val="\${BASH_REMATCH[2]}"
        printf -v "\${key}" '%s' "\${val}"
      fi
    done < "\${src_file}"
  fi
  [[ -n "\${tmp_hash}" ]] && rm -f "\${tmp_hash}" || true
}

install_deps() {
  local missing_pkgs=()
  local need_xray="no" need_sb="no" need_cert="no"
  [[ -n "\${VLPT}\${XHPT}\${VXPT}\${VWPT}\${XUPT}\${XCPT}" ]] && need_xray="yes"
  [[ -n "\${VMPT}\${HYPT}\${TUPT}\${ANPT}\${SNPT}\${NVPT}\${ARPT}\${SSPT}\${SOPT}" ]] && need_sb="yes"
  [[ -n "\${XUPT}\${XCPT}\${HYPT}\${TUPT}\${ANPT}\${NVPT}" ]] && need_cert="yes"

  if ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then
    missing_pkgs+=("curl" "ca-certificates")
  fi
  if [[ "\${need_sb}" == "yes" ]] && ! command -v tar >/dev/null 2>&1; then
    missing_pkgs+=("tar")
  fi
  if [[ "\${need_xray}" == "yes" ]]; then
    if ! command -v unzip >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1 && ! (command -v perl >/dev/null 2>&1 && command -v gzip >/dev/null 2>&1); then
      missing_pkgs+=("unzip")
    fi
  fi
  if [[ "\${need_cert}" == "yes" ]] && ! command -v openssl >/dev/null 2>&1; then
    missing_pkgs+=("openssl")
  fi

  if (( \${#missing_pkgs[@]} == 0 )); then
    c_ok "基础依赖已就绪，跳过系统软件源更新。"
    return 0
  fi

  c_info "检测到缺失依赖 (\${missing_pkgs[*]})，正在安装..."
  if command -v apt-get >/dev/null 2>&1; then
    # 优先直接用现有软件包索引安装，避免在低内存 VPS 上做无谓的 apt-get update。
    if ! DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \\
      -o Acquire::Languages=none "\${missing_pkgs[@]}"; then
      local mem_available_kb="0"
      if [[ -r /proc/meminfo ]]; then
        mem_available_kb="$(awk '/^MemAvailable:/ {print $2; exit}' /proc/meminfo)"
        mem_available_kb="\${mem_available_kb:-0}"
      fi
      if (( mem_available_kb > 0 && mem_available_kb < 153600 )); then
        c_err "可用内存仅 $((mem_available_kb / 1024)) MiB，已放弃 apt-get update 以免被系统 OOM 终止。请先添加 Swap 或手动安装: \${missing_pkgs[*]}"
      fi
      c_info "现有软件包索引无法完成安装，正在精简更新索引（已关闭多语言与差异索引）..."
      DEBIAN_FRONTEND=noninteractive apt-get update -y \\
        -o Acquire::Languages=none \\
        -o Acquire::PDiffs=false \\
        -o Acquire::GzipIndexes=true \\
        -o Acquire::Retries=1 || c_err "apt-get update 失败（可能内存不足被系统终止或软件源不可达），请先手动安装: \${missing_pkgs[*]}"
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
  elif command -v python3 >/dev/null 2>&1; then
    python3 - "\${zip_file}" "\${dest_dir}" <<'PYUNZIP'
import os, sys, zipfile
zf_path, out_dir = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(zf_path) as zf:
    for name in ("xray", "geoip.dat", "geosite.dat"):
        if name in zf.namelist():
            dst_path = os.path.join(out_dir, name)
            if os.path.exists(dst_path):
                try: os.remove(dst_path)
                except OSError: pass
            with zf.open(name) as src, open(dst_path, "wb") as dst:
                dst.write(src.read())
PYUNZIP
  elif command -v perl >/dev/null 2>&1 && command -v gzip >/dev/null 2>&1; then
    perl -e '
use strict;
my ($zip, $out) = @ARGV;
open my $fh, "<:raw", $zip or die $!;
local $/; my $data = <$fh>; close $fh;
my %want = map { $_ => 1 } qw(xray geoip.dat geosite.dat);
my $eocd = rindex($data, "PK" . pack("CC", 5, 6));
die "bad zip" if $eocd < 0;
my ($cd_size, $cd_off) = unpack("VV", substr($data, $eocd + 12, 8));
my $pos = $cd_off;
my $cd_sig = "PK" . pack("CC", 1, 2);
my $gz_hdr = pack("H*", "1f8b08000000000000ff");
while ($pos < $cd_off + $cd_size) {
    last if substr($data, $pos, 4) ne $cd_sig;
    my ($comp, $crc, $csize, $usize, $nlen, $elen, $clen, $lhoff) = unpack("v x4 VVV vvv x8 V", substr($data, $pos + 10, 36));
    my $name = substr($data, $pos + 46, $nlen);
    $pos += 46 + $nlen + $elen + $clen;
    next unless $want{$name};
    my ($lnlen, $lelen) = unpack("vv", substr($data, $lhoff + 26, 4));
    my $payload = substr($data, $lhoff + 30 + $lnlen + $lelen, $csize);
    my $dest = "$out/$name";
    unlink $dest if -e $dest;
    if ($comp == 0) {
        open my $of, ">:raw", $dest or die $!; print $of $payload; close $of;
    } elsif ($comp == 8) {
        open my $gf, ">:raw", "$dest.gz" or die $!;
        print $gf $gz_hdr . $payload;
        close $gf;
        unlink $dest if -e $dest;
        system("sh", "-c", q{gzip -dc < "$1" > "$2" 2>/dev/null}, "_", "$dest.gz", $dest);
        unlink "$dest.gz";
        die "size mismatch for $name" if (-s $dest || 0) != $usize;
    } else {
        die "unsupported compression $comp";
    }
}
' "\${zip_file}" "\${dest_dir}"
  elif command -v busybox >/dev/null 2>&1; then
    busybox unzip -oq "\${zip_file}" xray geoip.dat geosite.dat -d "\${dest_dir}"
  else
    c_err "未找到 unzip/perl/python3，无法解压 Xray 压缩包。"
  fi
}

install_xray() {
  local force="\${1:-}" arch x_arch tmp expected var_name dat
  if [[ "\${force}" != "force" && -x "\${BIN_DIR}/xray" ]] && "\${BIN_DIR}/xray" version 2>/dev/null | grep -qF "\${XRAY_VERSION#v}"; then
    c_info "Xray-core \${XRAY_VERSION} 已安装，跳过重复下载。"
    return 0
  fi
  if command -v systemctl >/dev/null 2>&1; then
    systemctl stop netboxkit-xray.service 2>/dev/null || true
  fi
  arch="$(detect_arch)"
  load_pinned_hashes
  [[ "\${arch}" == "amd64" ]] && x_arch="64" || x_arch="arm64-v8a"
  tmp="$(mktemp -d)"
  c_info "下载官方 Xray-core \${XRAY_VERSION} (\${x_arch})..."
  secure_fetch "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${x_arch}.zip" "\${tmp}/xray.zip"
  var_name="XRAY_SHA256_\${arch}"
  expected="\${!var_name:-}"
  if [[ -z "\${expected}" ]] && secure_fetch "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${x_arch}.zip.dgst" "\${tmp}/xray.zip.dgst" 2>/dev/null; then
    expected="$(awk -F'= *' '/^SHA2-256=/{print $2; exit}' "\${tmp}/xray.zip.dgst" | tr -d '\\r ')"
  fi
  verify_sha256 "\${tmp}/xray.zip" "\${expected}"
  mkdir -p "\${tmp}/unpacked"
  extract_xray_zip "\${tmp}/xray.zip" "\${tmp}/unpacked"
  if [[ -f "\${tmp}/unpacked/xray" ]]; then
    install -m 0755 "\${tmp}/unpacked/xray" "\${BIN_DIR}/xray"
  fi
  for dat in geoip.dat geosite.dat; do
    if [[ -f "\${tmp}/unpacked/\${dat}" ]]; then
      install -m 0644 "\${tmp}/unpacked/\${dat}" "\${BIN_DIR}/\${dat}"
    fi
  done
  rm -rf "\${tmp}"
  c_ok "Xray-core 安装完成"
}

install_singbox() {
  local force="\${1:-}" arch tmp expected var_name
  if [[ "\${force}" != "force" && -x "\${BIN_DIR}/sing-box" ]] && "\${BIN_DIR}/sing-box" version 2>/dev/null | grep -qF "\${SINGBOX_VER_NUM}"; then
    c_info "sing-box \${SINGBOX_VERSION} 已安装，跳过重复下载。"
    return 0
  fi
  if command -v systemctl >/dev/null 2>&1; then
    systemctl stop netboxkit-singbox.service 2>/dev/null || true
  fi
  arch="$(detect_arch)"
  load_pinned_hashes
  tmp="$(mktemp -d)"
  c_info "下载官方 sing-box \${SINGBOX_VERSION} (\${arch})..."
  secure_fetch "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/sing-box-\${SINGBOX_VER_NUM}-linux-\${arch}.tar.gz" "\${tmp}/sb.tar.gz"
  var_name="SINGBOX_SHA256_\${arch}"
  expected="\${!var_name:-}"
  if [[ -z "\${expected}" ]] && secure_fetch "https://github.com/SagerNet/sing-box/releases/download/\${SINGBOX_VERSION}/checksums.txt" "\${tmp}/checksums.txt" 2>/dev/null; then
    expected="$(awk -v f="sing-box-\${SINGBOX_VER_NUM}-linux-\${arch}.tar.gz" '$2 == f {print $1; exit}' "\${tmp}/checksums.txt")"
  fi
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
  if command -v systemctl >/dev/null 2>&1; then
    systemctl stop netboxkit-argo.service 2>/dev/null || true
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
  secure_fetch "https://github.com/ViRb3/wgcf/releases/download/\${WGCF_VERSION}/wgcf_\${WGCF_VER_NUM}_linux_\${arch}" "\${tmp}"
  var_name="WGCF_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}" "\${expected}"
  install -m 0755 "\${tmp}" "\${BIN_DIR}/wgcf"
  rm -f "\${tmp}"
  c_ok "wgcf 安装完成"
}

_rand_hex() {
  local bytes="$1"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "\${bytes}"
  elif command -v python3 >/dev/null 2>&1; then
    python3 -c "import secrets; print(secrets.token_hex(\${bytes}))"
  else
    od -An -tx1 -N "\${bytes}" /dev/urandom | tr -d ' \\n'
  fi
}

_read_kv_file() {
  local file="$1" key="$2"
  [[ -f "\${file}" ]] || return 0
  awk -F'=' -v k="\${key}" '$1 == k { val = $2; gsub(/^["\\x27]|["\\x27]$/, "", val); gsub(/\\r/, "", val); print val; exit }' "\${file}"
}

ensure_local_secrets() {
  mkdir -p "\${APP_DIR}/xray" "\${APP_DIR}/sing-box" "\${APP_DIR}/certs" "\${APP_DIR}/sub"
  chmod 700 "\${APP_DIR}"

  if [[ -z "\${UUID}" ]]; then
    if [[ -s "\${APP_DIR}/uuid" ]]; then
      UUID="$(cat "\${APP_DIR}/uuid")"
    elif [[ -x "\${BIN_DIR}/xray" ]]; then
      UUID="$("\${BIN_DIR}/xray" uuid)"
    elif [[ -r /proc/sys/kernel/random/uuid ]]; then
      UUID="$(cat /proc/sys/kernel/random/uuid)"
    elif command -v python3 >/dev/null 2>&1; then
      UUID="$(python3 -c 'import uuid; print(uuid.uuid4())')"
    else
      UUID="$(od -x /dev/urandom | head -1 | awk '{print $2$3"-"$4"-4"substr($5,2)"-"$6"-"$7$8$9}')"
    fi
    printf '%s' "\${UUID}" > "\${APP_DIR}/uuid"
    chmod 600 "\${APP_DIR}/uuid"
  fi

  if [[ -z "\${SUB_ID}" ]]; then
    if [[ -s "\${APP_DIR}/sub.id" ]]; then
      SUB_ID="$(cat "\${APP_DIR}/sub.id")"
    else
      SUB_ID="$(_rand_hex 12)"
      printf '%s' "\${SUB_ID}" > "\${APP_DIR}/sub.id"
      chmod 600 "\${APP_DIR}/sub.id"
    fi
  fi

  local REALITY_PRIVATE_KEY="" REALITY_PUBLIC_KEY="" REALITY_SHORT_ID=""
  if [[ -f "\${APP_DIR}/reality.env" ]]; then
    REALITY_PRIVATE_KEY="$(_read_kv_file "\${APP_DIR}/reality.env" "REALITY_PRIVATE_KEY")"
    REALITY_PUBLIC_KEY="$(_read_kv_file "\${APP_DIR}/reality.env" "REALITY_PUBLIC_KEY")"
    REALITY_SHORT_ID="$(_read_kv_file "\${APP_DIR}/reality.env" "REALITY_SHORT_ID")"
  fi
  [[ -z "\${REALITY_SHORT_ID}" ]] && REALITY_SHORT_ID="$(_rand_hex 4)"
  if [[ ( -z "\${REALITY_PRIVATE_KEY}" || -z "\${REALITY_PUBLIC_KEY}" ) && ( -x "\${BIN_DIR}/xray" || -x "\${BIN_DIR}/sing-box" ) ]]; then
    local keys="" priv="\${REALITY_PRIVATE_KEY}" pub="\${REALITY_PUBLIC_KEY}"
    if [[ -n "\${priv}" && -z "\${pub}" && -x "\${BIN_DIR}/xray" ]]; then
      keys="$("\${BIN_DIR}/xray" x25519 -i "\${priv}" 2>/dev/null || true)"
      pub="$(printf '%s\\n' "\${keys}" | tr -d '\\r' | awk '{l=tolower($0)} l ~ /(password|publickey|public[[:space:]]+key)[^:]*:/ {print $NF; exit}')"
    fi
    if [[ -z "\${priv}" || -z "\${pub}" ]]; then
      if [[ -x "\${BIN_DIR}/xray" ]]; then
        keys="$("\${BIN_DIR}/xray" x25519)"
      else
        keys="$("\${BIN_DIR}/sing-box" generate reality-keypair)"
      fi
      priv="$(printf '%s\\n' "\${keys}" | tr -d '\\r' | awk '{l=tolower($0)} l ~ /(privatekey|private[[:space:]]+key)[^:]*:/ {print $NF; exit}')"
      pub="$(printf '%s\\n' "\${keys}" | tr -d '\\r' | awk '{l=tolower($0)} l ~ /(password|publickey|public[[:space:]]+key)[^:]*:/ {print $NF; exit}')"
    fi
    cat > "\${APP_DIR}/reality.env" <<EOF
REALITY_PRIVATE_KEY="\${priv}"
REALITY_PUBLIC_KEY="\${pub}"
REALITY_SHORT_ID="\${REALITY_SHORT_ID}"
EOF
    chmod 600 "\${APP_DIR}/reality.env"
  elif [[ ! -f "\${APP_DIR}/reality.env" ]]; then
    cat > "\${APP_DIR}/reality.env" <<EOF
REALITY_PRIVATE_KEY=""
REALITY_PUBLIC_KEY=""
REALITY_SHORT_ID="\${REALITY_SHORT_ID}"
EOF
    chmod 600 "\${APP_DIR}/reality.env"
  fi

  if [[ -n "\${XUPT}\${XCPT}\${HYPT}\${TUPT}\${ANPT}\${NVPT}" && ( ! -f "\${APP_DIR}/certs/cert.pem" || ! -f "\${APP_DIR}/certs/private.key" ) ]]; then
    if command -v openssl >/dev/null 2>&1; then
      local cert_cn="\${REYM//[^a-zA-Z0-9.-]/}"
      [[ -z "\${cert_cn}" ]] && cert_cn="www.microsoft.com"
      openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \\
        -keyout "\${APP_DIR}/certs/private.key" \\
        -out "\${APP_DIR}/certs/cert.pem" \\
        -days 3650 -subj "/CN=\${cert_cn}" >/dev/null 2>&1
      chmod 600 "\${APP_DIR}/certs/private.key"
      chmod 644 "\${APP_DIR}/certs/cert.pem"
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

json_esc() {
  local s="$1"
  s=\${s//\\\\/\\\\\\\\}
  s=\${s//\\"/\\\\\\"}
  s=\${s//\$'\\r'/}
  s=\${s//\$'\\n'/\\\\n}
  s=\${s//\$'\\t'/\\\\t}
  printf '%s' "\${s}"
}

url_enc() {
  local LC_ALL=C str="$1" i len ch out=""
  len=\${#str}
  for (( i = 0; i < len; i++ )); do
    ch="\${str:i:1}"
    case "\${ch}" in
      [a-zA-Z0-9.~_-]) out+="\${ch}" ;;
      *) printf -v ch '%%%02X' "'\${ch}"; out+="\${ch}" ;;
    esac
  done
  printf '%s' "\${out}"
}

url_dec() {
  local s="\${1//+/ }"
  printf '%b' "\${s//%/\\\\x}" 2>/dev/null || printf '%s' "$1"
}

b64_enc() {
  printf '%s' "$1" | base64 -w 0 2>/dev/null || printf '%s' "$1" | base64 | tr -d '\\r\\n'
}

join_csv() {
  local sep="$1"; shift
  local out="" item
  for item in "$@"; do
    [[ -n "\${out}" ]] && out+="\${sep}"
    out+="\${item}"
  done
  printf '%s' "\${out}"
}

X_IN_COUNT=0
S_IN_COUNT=0

build_local_configs_and_links() {
  local REALITY_PRIVATE_KEY="" REALITY_PUBLIC_KEY="" REALITY_SHORT_ID=""
  REALITY_PRIVATE_KEY="$(_read_kv_file "\${APP_DIR}/reality.env" "REALITY_PRIVATE_KEY")"
  REALITY_PUBLIC_KEY="$(_read_kv_file "\${APP_DIR}/reality.env" "REALITY_PUBLIC_KEY")"
  REALITY_SHORT_ID="$(_read_kv_file "\${APP_DIR}/reality.env" "REALITY_SHORT_ID")"
  local ss_key="" snell_psk="" server_ip="" eff_reym="" eff_cfip="" eff_sid=""
  local eff_argo_domain="" eff_cf_host="" cert_pem="\${APP_DIR}/certs/cert.pem" cert_key="\${APP_DIR}/certs/private.key"
  [[ -f "\${APP_DIR}/ss2022.key" ]] && ss_key="$(cat "\${APP_DIR}/ss2022.key")"
  [[ -f "\${APP_DIR}/snell.psk" ]] && snell_psk="$(cat "\${APP_DIR}/snell.psk")"
  [[ -z "\${SUB_ID}" ]] && SUB_ID="$(_rand_hex 12)"
  [[ -z "\${SUB_PORT}" || "\${SUB_PORT}" == "0" ]] && SUB_PORT="18080"
  eff_reym="\${REYM:-www.microsoft.com}"
  eff_cfip="\${CFIP:-www.visa.com.sg}"
  eff_cf_host="\${CDNYM:-\${eff_cfip}}"
  eff_sid="\${SHORT_ID:-\${REALITY_SHORT_ID:-$(_rand_hex 4)}}"
  eff_argo_domain="\${ARGO_DOMAIN:-<TRYCLOUDFLARE_DOMAIN>}"

  _node_label() {
    local fallback="$1"
    if [[ -n "\${APP_NAME}" ]]; then
      printf '%s' "\${APP_NAME}"
    else
      printf 'node-%s' "\${fallback}"
    fi
  }

  if [[ -n "\${WARP_MODE}" && ! -f "\${APP_DIR}/wgcf-profile.conf" && -x "\${BIN_DIR}/wgcf" ]]; then
    c_info "未检测到 wgcf-profile.conf，正在为 WARP 本地注册独立免费账号..."
    (cd "\${APP_DIR}" && wgcf register --accept-tos >/dev/null 2>&1 && wgcf generate >/dev/null 2>&1 && chmod 600 wgcf-account.toml wgcf-profile.conf) || c_warn "WARP 自动注册失败，暂回退直连出站（可稍后重试）。"
  fi

  server_ip="$(curl --fail --silent --proto '=https' --tlsv1.2 --max-time 4 https://api.ipify.org 2>/dev/null || curl --fail --silent --proto '=https' --tlsv1.2 --max-time 4 https://ifconfig.me 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo '<SERVER_IP>')"

  local j_uuid j_reym j_sid j_rpriv j_cert j_key j_ss_key j_snell
  j_uuid="$(json_esc "\${UUID}")"
  j_reym="$(json_esc "\${eff_reym}")"
  j_sid="$(json_esc "\${eff_sid}")"
  j_rpriv="$(json_esc "\${REALITY_PRIVATE_KEY}")"
  j_cert="$(json_esc "\${cert_pem}")"
  j_key="$(json_esc "\${cert_key}")"
  j_ss_key="$(json_esc "\${ss_key}")"
  j_snell="$(json_esc "\${snell_psk:-\${UUID:0:24}}")"

  local x_in=() s_in=() links=()
  if [[ -n "\${VLPT}" ]]; then
    x_in+=("{\\"tag\\":\\"in-vlpt\\",\\"listen\\":\\"0.0.0.0\\",\\"port\\":\${VLPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\",\\"flow\\":\\"xtls-rprx-vision\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"tcp\\",\\"security\\":\\"reality\\",\\"realitySettings\\":{\\"show\\":false,\\"dest\\":\\"\${j_reym}:443\\",\\"xver\\":0,\\"serverNames\\":[\\"\${j_reym}\\"],\\"privateKey\\":\\"\${j_rpriv}\\",\\"shortIds\\":[\\"\${j_sid}\\"]}},\\"sniffing\\":{\\"enabled\\":true,\\"destOverride\\":[\\"http\\",\\"tls\\",\\"quic\\"]}}")
    links+=("vless://\${UUID}@\${server_ip}:\${VLPT}?encryption=none&flow=xtls-rprx-vision&security=reality&sni=\${eff_reym}&fp=chrome&pbk=\${REALITY_PUBLIC_KEY}&sid=\${eff_sid}&type=tcp#$(url_enc "$(_node_label 'vl-reality')")")
  fi
  if [[ -n "\${XHPT}" ]]; then
    x_in+=("{\\"tag\\":\\"in-xhpt\\",\\"listen\\":\\"0.0.0.0\\",\\"port\\":\${XHPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"xhttp\\",\\"xhttpSettings\\":{\\"path\\":\\"/xhttp-reality\\",\\"mode\\":\\"auto\\"},\\"security\\":\\"reality\\",\\"realitySettings\\":{\\"show\\":false,\\"dest\\":\\"\${j_reym}:443\\",\\"xver\\":0,\\"serverNames\\":[\\"\${j_reym}\\"],\\"privateKey\\":\\"\${j_rpriv}\\",\\"shortIds\\":[\\"\${j_sid}\\"]}},\\"sniffing\\":{\\"enabled\\":true,\\"destOverride\\":[\\"http\\",\\"tls\\",\\"quic\\"]}}")
    links+=("vless://\${UUID}@\${server_ip}:\${XHPT}?encryption=none&security=reality&sni=\${eff_reym}&fp=chrome&pbk=\${REALITY_PUBLIC_KEY}&sid=\${eff_sid}&type=xhttp&path=%2Fxhttp-reality&mode=auto#$(url_enc "$(_node_label 'xh-reality')")")
  fi
  if [[ -n "\${VXPT}" ]]; then
    if [[ "\${ARGO_MODE}" != "off" && "\${ARGO_TARGET}" == "vxpt" ]]; then
      x_in+=("{\\"tag\\":\\"in-vxpt\\",\\"listen\\":\\"127.0.0.1\\",\\"port\\":\${VXPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"xhttp\\",\\"xhttpSettings\\":{\\"path\\":\\"/vless-xhttp\\",\\"mode\\":\\"auto\\"},\\"security\\":\\"none\\"}}")
      links+=("vless://\${UUID}@\${eff_cf_host}:443?encryption=none&security=tls&sni=\${eff_argo_domain}&host=\${eff_argo_domain}&type=xhttp&path=%2Fvless-xhttp&mode=auto#$(url_enc "$(_node_label 'vx-xhttp')")")
    else
      x_in+=("{\\"tag\\":\\"in-vxpt\\",\\"listen\\":\\"0.0.0.0\\",\\"port\\":\${VXPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"xhttp\\",\\"xhttpSettings\\":{\\"path\\":\\"/vless-xhttp\\",\\"mode\\":\\"auto\\"},\\"security\\":\\"none\\"}}")
      links+=("vless://\${UUID}@\${server_ip}:\${VXPT}?encryption=none&security=none&type=xhttp&path=%2Fvless-xhttp&mode=auto#$(url_enc "$(_node_label 'vx-xhttp')")")
    fi
  fi
  if [[ -n "\${VWPT}" ]]; then
    if [[ "\${ARGO_MODE}" != "off" && "\${ARGO_TARGET}" == "vwpt" ]]; then
      x_in+=("{\\"tag\\":\\"in-vwpt\\",\\"listen\\":\\"127.0.0.1\\",\\"port\\":\${VWPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"ws\\",\\"wsSettings\\":{\\"path\\":\\"/vless-ws\\"},\\"security\\":\\"none\\"}}")
      links+=("vless://\${UUID}@\${eff_cf_host}:443?encryption=none&security=tls&sni=\${eff_argo_domain}&host=\${eff_argo_domain}&type=ws&path=%2Fvless-ws#$(url_enc "$(_node_label 'vw-ws')")")
    else
      x_in+=("{\\"tag\\":\\"in-vwpt\\",\\"listen\\":\\"0.0.0.0\\",\\"port\\":\${VWPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"ws\\",\\"wsSettings\\":{\\"path\\":\\"/vless-ws\\"},\\"security\\":\\"none\\"}}")
      links+=("vless://\${UUID}@\${server_ip}:\${VWPT}?encryption=none&security=none&type=ws&path=%2Fvless-ws#$(url_enc "$(_node_label 'vw-ws')")")
    fi
  fi
  if [[ -n "\${XUPT}" ]]; then
    x_in+=("{\\"tag\\":\\"in-xupt\\",\\"listen\\":\\"0.0.0.0\\",\\"port\\":\${XUPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"xhttp\\",\\"xhttpSettings\\":{\\"path\\":\\"/xhttp-udp\\",\\"mode\\":\\"packet-up\\"},\\"security\\":\\"tls\\",\\"tlsSettings\\":{\\"alpn\\":[\\"h3\\"],\\"certificates\\":[{\\"certificateFile\\":\\"\${j_cert}\\",\\"keyFile\\":\\"\${j_key}\\"}]}}}")
    links+=("vless://\${UUID}@\${server_ip}:\${XUPT}?encryption=none&security=tls&sni=\${eff_reym}&alpn=h3&allowInsecure=1&type=xhttp&path=%2Fxhttp-udp&mode=packet-up#$(url_enc "$(_node_label 'xu-udp')")")
  fi
  if [[ -n "\${XCPT}" ]]; then
    x_in+=("{\\"tag\\":\\"in-xcpt\\",\\"listen\\":\\"0.0.0.0\\",\\"port\\":\${XCPT},\\"protocol\\":\\"vless\\",\\"settings\\":{\\"clients\\":[{\\"id\\":\\"\${j_uuid}\\"}],\\"decryption\\":\\"none\\"},\\"streamSettings\\":{\\"network\\":\\"xhttp\\",\\"xhttpSettings\\":{\\"path\\":\\"/xhttp-both\\",\\"mode\\":\\"auto\\"},\\"security\\":\\"tls\\",\\"tlsSettings\\":{\\"alpn\\":[\\"h3\\",\\"h2\\",\\"http/1.1\\"],\\"certificates\\":[{\\"certificateFile\\":\\"\${j_cert}\\",\\"keyFile\\":\\"\${j_key}\\"}]}}}")
    links+=("vless://\${UUID}@\${server_ip}:\${XCPT}?encryption=none&security=tls&sni=\${eff_reym}&alpn=h3,h2&allowInsecure=1&type=xhttp&path=%2Fxhttp-both&mode=auto#$(url_enc "$(_node_label 'xc-tcp-udp')")")
  fi

  if [[ -n "\${VMPT}" ]]; then
    local vm_json=""
    if [[ "\${ARGO_MODE}" != "off" && "\${ARGO_TARGET}" == "vmpt" ]]; then
      s_in+=("{\\"type\\":\\"vmess\\",\\"tag\\":\\"in-vmpt\\",\\"listen\\":\\"127.0.0.1\\",\\"listen_port\\":\${VMPT},\\"users\\":[{\\"uuid\\":\\"\${j_uuid}\\",\\"alterId\\":0}],\\"transport\\":{\\"type\\":\\"ws\\",\\"path\\":\\"/vmess-ws\\"}}")
      vm_json="{\\"v\\":\\"2\\",\\"ps\\":\\"$(json_esc "$(_node_label 'vm-ws')")\\",\\"add\\":\\"$(json_esc "\${eff_cf_host}")\\",\\"port\\":\\"443\\",\\"id\\":\\"\${j_uuid}\\",\\"aid\\":\\"0\\",\\"scy\\":\\"auto\\",\\"net\\":\\"ws\\",\\"type\\":\\"none\\",\\"host\\":\\"$(json_esc "\${eff_argo_domain}")\\",\\"path\\":\\"/vmess-ws\\",\\"tls\\":\\"tls\\",\\"sni\\":\\"$(json_esc "\${eff_argo_domain}")\\"}"
      links+=("vmess://$(b64_enc "\${vm_json}")")
    else
      s_in+=("{\\"type\\":\\"vmess\\",\\"tag\\":\\"in-vmpt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${VMPT},\\"users\\":[{\\"uuid\\":\\"\${j_uuid}\\",\\"alterId\\":0}],\\"transport\\":{\\"type\\":\\"ws\\",\\"path\\":\\"/vmess-ws\\"}}")
      vm_json="{\\"v\\":\\"2\\",\\"ps\\":\\"$(json_esc "$(_node_label 'vm-ws')")\\",\\"add\\":\\"$(json_esc "\${server_ip}")\\",\\"port\\":\\"\${VMPT}\\",\\"id\\":\\"\${j_uuid}\\",\\"aid\\":\\"0\\",\\"scy\\":\\"auto\\",\\"net\\":\\"ws\\",\\"type\\":\\"none\\",\\"host\\":\\"$(json_esc "\${server_ip}")\\",\\"path\\":\\"/vmess-ws\\",\\"tls\\":\\"\\",\\"sni\\":\\"\\"}"
      links+=("vmess://$(b64_enc "\${vm_json}")")
    fi
  fi
  if [[ -n "\${HYPT}" ]]; then
    s_in+=("{\\"type\\":\\"hysteria2\\",\\"tag\\":\\"in-hypt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${HYPT},\\"users\\":[{\\"password\\":\\"\${j_uuid}\\"}],\\"tls\\":{\\"enabled\\":true,\\"server_name\\":\\"\${j_reym}\\",\\"alpn\\":[\\"h3\\"],\\"certificate_path\\":\\"\${j_cert}\\",\\"key_path\\":\\"\${j_key}\\"}}")
    local mp_q="" mport_norm=""
    if [[ -n "\${HYJPT}" ]]; then
      mport_norm="\${HYJPT//:/-}"
      mport_norm="\${mport_norm// /,}"
      mp_q="&mport=$(url_enc "\${mport_norm}")"
    fi
    links+=("hysteria2://\${UUID}@\${server_ip}:\${HYPT}?insecure=1&sni=\${eff_reym}\${mp_q}#$(url_enc "$(_node_label 'hy2')")")
  fi
  if [[ -n "\${TUPT}" ]]; then
    s_in+=("{\\"type\\":\\"tuic\\",\\"tag\\":\\"in-tupt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${TUPT},\\"users\\":[{\\"uuid\\":\\"\${j_uuid}\\",\\"password\\":\\"\${j_uuid}\\"}],\\"congestion_control\\":\\"bbr\\",\\"tls\\":{\\"enabled\\":true,\\"server_name\\":\\"\${j_reym}\\",\\"alpn\\":[\\"h3\\"],\\"certificate_path\\":\\"\${j_cert}\\",\\"key_path\\":\\"\${j_key}\\"}}")
    links+=("tuic://\${UUID}:\${UUID}@\${server_ip}:\${TUPT}?congestion_control=bbr&alpn=h3&sni=\${eff_reym}&allow_insecure=1#$(url_enc "$(_node_label 'tuic5')")")
  fi
  if [[ -n "\${ANPT}" ]]; then
    s_in+=("{\\"type\\":\\"anytls\\",\\"tag\\":\\"in-anpt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${ANPT},\\"users\\":[{\\"name\\":\\"user\\",\\"password\\":\\"\${j_uuid}\\"}],\\"tls\\":{\\"enabled\\":true,\\"server_name\\":\\"\${j_reym}\\",\\"certificate_path\\":\\"\${j_cert}\\",\\"key_path\\":\\"\${j_key}\\"}}")
    links+=("anytls://\${UUID}@\${server_ip}:\${ANPT}?sni=\${eff_reym}&insecure=1#$(url_enc "$(_node_label 'anytls')")")
  fi
  if [[ -n "\${SNPT}" ]]; then
    s_in+=("{\\"type\\":\\"snell\\",\\"tag\\":\\"in-snpt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${SNPT},\\"psk\\":\\"\${j_snell}\\",\\"version\\":6,\\"mode\\":\\"default\\"}")
    links+=("snell://\${snell_psk:-\${UUID:0:24}}@\${server_ip}:\${SNPT}?version=6#$(url_enc "$(_node_label 'snell6')")")
  fi
  if [[ -n "\${NVPT}" ]]; then
    s_in+=("{\\"type\\":\\"naive\\",\\"tag\\":\\"in-nvpt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${NVPT},\\"users\\":[{\\"username\\":\\"user\\",\\"password\\":\\"\${j_uuid}\\"}],\\"tls\\":{\\"enabled\\":true,\\"server_name\\":\\"\${j_reym}\\",\\"certificate_path\\":\\"\${j_cert}\\",\\"key_path\\":\\"\${j_key}\\"}}")
    links+=("naive+https://user:\${UUID}@\${server_ip}:\${NVPT}#$(url_enc "$(_node_label 'naive')")")
  fi
  if [[ -n "\${ARPT}" ]]; then
    s_in+=("{\\"type\\":\\"anytls\\",\\"tag\\":\\"in-arpt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${ARPT},\\"users\\":[{\\"name\\":\\"user\\",\\"password\\":\\"\${j_uuid}\\"}],\\"tls\\":{\\"enabled\\":true,\\"server_name\\":\\"\${j_reym}\\",\\"reality\\":{\\"enabled\\":true,\\"handshake\\":{\\"server\\":\\"\${j_reym}\\",\\"server_port\\":443},\\"private_key\\":\\"\${j_rpriv}\\",\\"short_id\\":[\\"\${j_sid}\\"]}}}")
    links+=("anytls://\${UUID}@\${server_ip}:\${ARPT}?security=reality&sni=\${eff_reym}&pbk=\${REALITY_PUBLIC_KEY}&sid=\${eff_sid}#$(url_enc "$(_node_label 'any-reality')")")
  fi
  if [[ -n "\${SSPT}" ]]; then
    s_in+=("{\\"type\\":\\"shadowsocks\\",\\"tag\\":\\"in-sspt\\",\\"listen\\":\\"::\\",\\"listen_port\\":\${SSPT},\\"method\\":\\"2022-blake3-aes-128-gcm\\",\\"password\\":\\"\${j_ss_key}\\"}")
    links+=("ss://$(b64_enc "2022-blake3-aes-128-gcm:\${ss_key}")@\${server_ip}:\${SSPT}#$(url_enc "$(_node_label 'ss2022')")")
  fi
  if [[ -n "\${SOPT}" ]]; then
    s_in+=("{\\"type\\":\\"socks\\",\\"tag\\":\\"in-sopt\\",\\"listen\\":\\"127.0.0.1\\",\\"listen_port\\":\${SOPT},\\"users\\":[]}")
    links+=("socks5://127.0.0.1:\${SOPT}#$(url_enc "$(_node_label 'socks5-local')")")
  fi

  X_IN_COUNT=\${#x_in[@]}
  S_IN_COUNT=\${#s_in[@]}

  local ds="AsIs"
  [[ "\${IPPZ}" == "4" || "\${IPPZ}" == "ipv4" ]] && ds="UseIPv4"
  [[ "\${IPPZ}" == "6" || "\${IPPZ}" == "ipv6" ]] && ds="UseIPv6"

  local xray_warp="" sb_warp="" wg_priv="" wg_pub="" wg_addrs_raw=""
  case "\${WARP_MODE}" in
    *x4*) xray_warp="4" ;; *x6*) xray_warp="6" ;; *x*) xray_warp="dual" ;;
  esac
  case "\${WARP_MODE}" in
    *s4*) sb_warp="4" ;; *s6*) sb_warp="6" ;; *s*) sb_warp="dual" ;;
  esac

  if [[ -n "\${WARP_MODE}" && -f "\${APP_DIR}/wgcf-profile.conf" ]]; then
    wg_priv="$(awk -F'= *' '/^PrivateKey[[:space:]]*=/{print $2;exit}' "\${APP_DIR}/wgcf-profile.conf" | tr -d '\\r')"
    wg_pub="$(awk -F'= *' '/^PublicKey[[:space:]]*=/{print $2;exit}' "\${APP_DIR}/wgcf-profile.conf" | tr -d '\\r')"
    wg_addrs_raw="$(awk -F'= *' '/^Address[[:space:]]*=/{print $2;exit}' "\${APP_DIR}/wgcf-profile.conf" | tr -d '\\r')"
  fi

  _pick_wg_addrs_json() {
    local stack="$1" all=() v4=() v6=() tok
    local IFS=','
    for tok in \${wg_addrs_raw}; do
      tok="\${tok#"\${tok%%[![:space:]]*}"}"
      tok="\${tok%"\${tok##*[![:space:]]}"}"
      [[ -z "\${tok}" ]] && continue
      all+=("\\"$(json_esc "\${tok}")\\"")
      if [[ "\${tok}" == *:* ]]; then v6+=("\\"$(json_esc "\${tok}")\\""); else v4+=("\\"$(json_esc "\${tok}")\\""); fi
    done
    if [[ "\${stack}" == "4" && \${#v4[@]} -gt 0 ]]; then join_csv "," "\${v4[@]}";
    elif [[ "\${stack}" == "6" && \${#v6[@]} -gt 0 ]]; then join_csv "," "\${v6[@]}";
    elif (( \${#all[@]} > 0 )); then join_csv "," "\${all[@]}"; fi
  }

  local x_out=("{\\"tag\\":\\"direct\\",\\"protocol\\":\\"freedom\\",\\"settings\\":{\\"domainStrategy\\":\\"\${ds}\\"}}" "{\\"tag\\":\\"block\\",\\"protocol\\":\\"blackhole\\"}")
  local x_rules=("{\\"type\\":\\"field\\",\\"ip\\":[\\"geoip:private\\"],\\"outboundTag\\":\\"block\\"}" "{\\"type\\":\\"field\\",\\"protocol\\":[\\"bittorrent\\"],\\"outboundTag\\":\\"block\\"}")
  if [[ -n "\${wg_priv}" && -n "\${xray_warp}" ]]; then
    x_out+=("{\\"tag\\":\\"warp-out\\",\\"protocol\\":\\"wireguard\\",\\"settings\\":{\\"secretKey\\":\\"$(json_esc "\${wg_priv}")\\",\\"address\\":[$(_pick_wg_addrs_json "\${xray_warp}")],\\"peers\\":[{\\"publicKey\\":\\"$(json_esc "\${wg_pub}")\\",\\"allowedIPs\\":[\\"0.0.0.0/0\\",\\"::/0\\"],\\"endpoint\\":\\"$(json_esc "\${WARP_ENDPOINT}")\\",\\"keepAlive\\":25}],\\"mtu\\":\${WARP_MTU},\\"noKernelTun\\":true}}")
    x_rules+=("{\\"type\\":\\"field\\",\\"network\\":\\"tcp,udp\\",\\"outboundTag\\":\\"warp-out\\"}")
  fi

  local s_rules=("{\\"action\\":\\"sniff\\"}" "{\\"ip_is_private\\":true,\\"action\\":\\"reject\\"}" "{\\"protocol\\":\\"bittorrent\\",\\"action\\":\\"reject\\"}")
  local s_eps="" s_final="direct"
  if [[ -n "\${wg_priv}" && -n "\${sb_warp}" ]]; then
    local ep_host="\${WARP_ENDPOINT%:*}" ep_port="\${WARP_ENDPOINT##*:}"
    ep_host="\${ep_host#[}"; ep_host="\${ep_host%]}"
    s_eps=",\\"endpoints\\":[{\\"type\\":\\"wireguard\\",\\"tag\\":\\"warp-ep\\",\\"system\\":false,\\"address\\":[$(_pick_wg_addrs_json "\${sb_warp}")],\\"private_key\\":\\"$(json_esc "\${wg_priv}")\\",\\"mtu\\":\${WARP_MTU},\\"peers\\":[{\\"address\\":\\"$(json_esc "\${ep_host}")\\",\\"port\\":\${ep_port},\\"public_key\\":\\"$(json_esc "\${wg_pub}")\\",\\"allowed_ips\\":[\\"0.0.0.0/0\\",\\"::/0\\"],\\"persistent_keepalive_interval\\":25}]}]"
    s_rules+=("{\\"network\\":[\\"tcp\\",\\"udp\\"],\\"outbound\\":\\"warp-ep\\"}")
    s_final="warp-ep"
  fi

  local x_in_json="" s_in_json=""
  (( \${#x_in[@]} > 0 )) && x_in_json="$(join_csv "," "\${x_in[@]}")"
  (( \${#s_in[@]} > 0 )) && s_in_json="$(join_csv "," "\${s_in[@]}")"

  mkdir -p "\${APP_DIR}/xray" "\${APP_DIR}/sing-box" "\${APP_DIR}/sub/\${SUB_ID}"
  printf '{"log":{"loglevel":"warning"},"inbounds":[%s],"outbounds":[%s],"routing":{"domainStrategy":"IPIfNonMatch","rules":[%s]}}\\n' \\
    "\${x_in_json}" "$(join_csv "," "\${x_out[@]}")" "$(join_csv "," "\${x_rules[@]}")" > "\${APP_DIR}/xray/config.json"

  printf '{"log":{"level":"warn","timestamp":true},"inbounds":[%s],"outbounds":[{"type":"direct","tag":"direct"}],"route":{"rules":[%s],"final":"%s"}%s}\\n' \\
    "\${s_in_json}" "$(join_csv "," "\${s_rules[@]}")" "\${s_final}" "\${s_eps}" > "\${APP_DIR}/sing-box/config.json"

  local plain="" ln
  if (( \${#links[@]} > 0 )); then
    for ln in "\${links[@]}"; do
      [[ -n "\${plain}" ]] && plain+=$'\\n'
      plain+="\${ln}"
    done
  fi
  printf '%s\\n' "\${plain}" > "\${APP_DIR}/sub-links.txt"
  if [[ -n "\${plain}" ]]; then
    printf '%s\\n' "$(b64_enc "\${plain}")" > "\${APP_DIR}/sub/\${SUB_ID}/sub"
  else
    printf '\\n' > "\${APP_DIR}/sub/\${SUB_ID}/sub"
  fi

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
  local hyjpt_spaced="\${HYJPT//,/ }"
  local tok start_p end_p
  for tok in \${hyjpt_spaced}; do
    if [[ "\${tok}" =~ ^([0-9]+)[-:]([0-9]+)$ ]]; then
      start_p="\${BASH_REMATCH[1]}"
      end_p="\${BASH_REMATCH[2]}"
      iptables -t nat -C PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
        iptables -t nat -A PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}"
      command -v ip6tables >/dev/null 2>&1 && {
        ip6tables -t nat -C PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
          ip6tables -t nat -A PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || true
      }
    elif [[ "\${tok}" =~ ^[0-9]+$ ]]; then
      iptables -t nat -C PREROUTING -p udp --dport "\${tok}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
        iptables -t nat -A PREROUTING -p udp --dport "\${tok}" -j REDIRECT --to-ports "\${HYPT}"
      command -v ip6tables >/dev/null 2>&1 && {
        ip6tables -t nat -C PREROUTING -p udp --dport "\${tok}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
          ip6tables -t nat -A PREROUTING -p udp --dport "\${tok}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || true
      }
    fi
  done
  c_ok "已配置 Hysteria2 端口跳跃: \${HYJPT} -> \${HYPT}"
}

_fw_allow_port() {
  local proto="$1" port_spec="$2"
  [[ -z "\${port_spec}" ]] && return 0
  local ipt_spec="\${port_spec//-/:}"
  if command -v iptables >/dev/null 2>&1; then
    iptables -C INPUT -p "\${proto}" --dport "\${ipt_spec}" -j ACCEPT 2>/dev/null || \\
      iptables -I INPUT 1 -p "\${proto}" --dport "\${ipt_spec}" -j ACCEPT 2>/dev/null || true
  fi
  if command -v ip6tables >/dev/null 2>&1; then
    ip6tables -C INPUT -p "\${proto}" --dport "\${ipt_spec}" -j ACCEPT 2>/dev/null || \\
      ip6tables -I INPUT 1 -p "\${proto}" --dport "\${ipt_spec}" -j ACCEPT 2>/dev/null || true
  fi
  if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi 'active'; then
    ufw allow "\${ipt_spec}/\${proto}" >/dev/null 2>&1 || true
  fi
  if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
    firewall-cmd --add-port="\${port_spec//:/-}/\${proto}" >/dev/null 2>&1 || true
  fi
}

open_firewall_if_requested() {
  if [[ "\${OPEN_ALL_PORTS}" == "yes" ]]; then
    c_warn "已开启 oap=yes，放行全部本机防火墙入站规则（注意生产安全）。"
    if command -v ufw >/dev/null 2>&1; then ufw disable >/dev/null 2>&1 || true; fi
    if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
      systemctl stop firewalld >/dev/null 2>&1 || true
    fi
    if command -v iptables >/dev/null 2>&1; then
      iptables -P INPUT ACCEPT 2>/dev/null || true
      iptables -P FORWARD ACCEPT 2>/dev/null || true
      iptables -F INPUT 2>/dev/null || true
      iptables -F FORWARD 2>/dev/null || true
    fi
    if command -v ip6tables >/dev/null 2>&1; then
      ip6tables -P INPUT ACCEPT 2>/dev/null || true
      ip6tables -P FORWARD ACCEPT 2>/dev/null || true
      ip6tables -F INPUT 2>/dev/null || true
      ip6tables -F FORWARD 2>/dev/null || true
    fi
    return 0
  fi

  local p opened=""
  local tcp_ports=("\${VLPT}" "\${XHPT}" "\${XCPT}" "\${ANPT}" "\${SNPT}" "\${NVPT}" "\${ARPT}" "\${SSPT}")
  [[ -n "\${VXPT}" && ( "\${ARGO_MODE}" == "off" || "\${ARGO_TARGET}" != "vxpt" ) ]] && tcp_ports+=("\${VXPT}")
  [[ -n "\${VWPT}" && ( "\${ARGO_MODE}" == "off" || "\${ARGO_TARGET}" != "vwpt" ) ]] && tcp_ports+=("\${VWPT}")
  [[ -n "\${VMPT}" && ( "\${ARGO_MODE}" == "off" || "\${ARGO_TARGET}" != "vmpt" ) ]] && tcp_ports+=("\${VMPT}")

  for p in "\${tcp_ports[@]}"; do
    [[ -n "\${p}" ]] && { _fw_allow_port tcp "\${p}"; opened="\${opened} \${p}/tcp"; }
  done
  for p in "\${XUPT}" "\${XCPT}" "\${HYPT}" "\${TUPT}" "\${NVPT}" "\${SSPT}"; do
    [[ -n "\${p}" ]] && { _fw_allow_port udp "\${p}"; opened="\${opened} \${p}/udp"; }
  done
  if [[ -n "\${HYPT}" && -n "\${HYJPT}" ]]; then
    local IFS=' '
    local hyjpt_spaced="\${HYJPT//,/ }"
    local tok
    for tok in \${hyjpt_spaced}; do
      if [[ "\${tok}" =~ ^[0-9]+([:-][0-9]+)?$ ]]; then
        _fw_allow_port udp "\${tok}"
        opened="\${opened} \${tok}/udp"
      fi
    done
  fi
  if [[ -n "\${opened}" ]]; then
    c_ok "已在本机防火墙自动放行端口:\${opened}"
  fi
}

install_services() {
  command -v systemctl >/dev/null 2>&1 || { c_warn "未检测到 systemd，请手动启动内核进程。"; return 0; }
  local py_bin bb_bin
  py_bin="$(command -v python3 || true)"
  bb_bin="$(command -v busybox || true)"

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
  if (( X_IN_COUNT > 0 )); then
    local xray_chk_msg=""
    if xray_chk_msg="$("\${BIN_DIR}/xray" run -test -c "\${APP_DIR}/xray/config.json" 2>&1)"; then
      c_ok "Xray 核心配置校验通过"
      systemctl enable netboxkit-xray.service >/dev/null 2>&1 || true
      systemctl restart netboxkit-xray.service
    else
      c_warn "Xray 配置校验未通过: \${xray_chk_msg}"
    fi
  else
    systemctl disable --now netboxkit-xray.service 2>/dev/null || true
    c_info "未启用任何 Xray 协议，跳过 netboxkit-xray 服务。"
  fi

  if (( S_IN_COUNT > 0 )); then
    local sb_chk_msg=""
    if sb_chk_msg="$("\${BIN_DIR}/sing-box" check -c "\${APP_DIR}/sing-box/config.json" 2>&1)"; then
      c_ok "sing-box 核心配置校验通过"
      systemctl enable netboxkit-singbox.service >/dev/null 2>&1 || true
      systemctl restart netboxkit-singbox.service
    else
      c_warn "sing-box 配置校验未通过: \${sb_chk_msg}"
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
ProtectSystem=strict
ReadOnlyPaths=\${APP_DIR}
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
      systemctl daemon-reload
      systemctl enable netboxkit-argo.service >/dev/null 2>&1 || true
      systemctl restart netboxkit-argo.service
      if [[ "\${ARGO_MODE}" == "temp" ]] && command -v journalctl >/dev/null 2>&1; then
        local try_host="" i
        for i in 1 2 3 4 5 6; do
          try_host="$(journalctl -u netboxkit-argo.service -n 40 --no-pager 2>/dev/null | grep -oE 'https://[a-z0-9-]+\\.trycloudflare\\.com' | tail -n1 || true)"
          try_host="\${try_host#https://}"
          [[ -n "\${try_host}" ]] && break
          sleep 1
        done
        if [[ -n "\${try_host}" ]]; then
          ARGO_DOMAIN="\${try_host}"
          c_ok "已获取 Argo 临时隧道域名: \${try_host}"
          if [[ -f "\${APP_DIR}/sub-links.txt" ]]; then
            local raw_links updated_links
            raw_links="$(cat "\${APP_DIR}/sub-links.txt")"
            updated_links="\${raw_links//<TRYCLOUDFLARE_DOMAIN>/\${try_host}}"
            printf '%s\\n' "\${updated_links}" > "\${APP_DIR}/sub-links.txt"
            printf '%s\\n' "$(b64_enc "\${updated_links}")" > "\${APP_DIR}/sub/\${SUB_ID}/sub"
          fi
        else
          c_warn "暂未捕获 TryCloudflare 域名，稍后可执行 journalctl -u netboxkit-argo -n 20 查看。"
        fi
      fi
    fi
  else
    systemctl disable --now netboxkit-argo.service 2>/dev/null || true
  fi

  if [[ "\${SUB_ENABLED}" == "yes" ]]; then
    local sub_cmd=""
    if [[ -n "\${py_bin}" ]]; then
      sub_cmd="\${py_bin} -m http.server \${SUB_PORT} --bind 127.0.0.1"
    elif [[ -n "\${bb_bin}" ]] && "\${bb_bin}" httpd --help >/dev/null 2>&1; then
      sub_cmd="\${bb_bin} httpd -f -p 127.0.0.1:\${SUB_PORT} -h \${APP_DIR}/sub"
    fi
    if [[ -z "\${sub_cmd}" ]]; then
      c_warn "未检测到 python3 或 busybox httpd，已生成静态订阅文件 \${APP_DIR}/sub/\${SUB_ID}/sub（跳过 HTTP 监听）。"
    else
      [[ -z "\${SUB_ID}" ]] && SUB_ID="$(_rand_hex 12)"
      [[ -z "\${SUB_PORT}" || "\${SUB_PORT}" == "0" ]] && SUB_PORT="18080"
      mkdir -p "\${APP_DIR}/sub/\${SUB_ID}"
      printf '<!doctype html><title></title>\\n' > "\${APP_DIR}/sub/index.html"
      printf '<!doctype html><title></title>\\n' > "\${APP_DIR}/sub/\${SUB_ID}/index.html"
      chmod 600 "\${APP_DIR}/sub/index.html" "\${APP_DIR}/sub/\${SUB_ID}/index.html" "\${APP_DIR}/sub/\${SUB_ID}/sub" 2>/dev/null || true
      cat > /etc/systemd/system/netboxkit-sub.service <<EOF
[Unit]
Description=NetBoxKit Local Subscription HTTP
After=network-online.target

[Service]
Type=simple
WorkingDirectory=\${APP_DIR}/sub
ExecStart=\${sub_cmd}
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=strict
ReadOnlyPaths=\${APP_DIR}/sub
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
      systemctl daemon-reload
      systemctl enable netboxkit-sub.service >/dev/null 2>&1 || true
      systemctl restart netboxkit-sub.service
      c_ok "本地订阅服务仅监听 127.0.0.1:\${SUB_PORT}/\${SUB_ID}/（已禁用目录索引）"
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

_format_warp_label() {
  case "\${WARP_MODE:-}" in
    s) echo "Sing-box WARP 双栈 / Xray 本地直连" ;;
    s4) echo "Sing-box WARP IPv4 / Xray 本地直连" ;;
    s6) echo "Sing-box WARP IPv6 / Xray 本地直连" ;;
    x) echo "Sing-box 本地直连 / Xray WARP 双栈" ;;
    x4) echo "Sing-box 本地直连 / Xray WARP IPv4" ;;
    x6) echo "Sing-box 本地直连 / Xray WARP IPv6" ;;
    sx) echo "双核均走 WARP 双栈 (IPv4 + IPv6)" ;;
    s4x4) echo "Sing-box WARP IPv4 / Xray WARP IPv4" ;;
    s6x6) echo "Sing-box WARP IPv6 / Xray WARP IPv6" ;;
    s4x6) echo "Sing-box WARP IPv4 / Xray WARP IPv6" ;;
    s6x4) echo "Sing-box WARP IPv6 / Xray WARP IPv4" ;;
    s4x) echo "Sing-box WARP IPv4 / Xray WARP 双栈" ;;
    s6x) echo "Sing-box WARP IPv6 / Xray WARP 双栈" ;;
    sx4) echo "Sing-box WARP 双栈 / Xray WARP IPv4" ;;
    sx6) echo "Sing-box WARP 双栈 / Xray WARP IPv6" ;;
    *) echo "直连模式 (服务器原生 IP 出站)" ;;
  esac
}

_print_service_status() {
  local svc="$1" label="$2" port_info="\${3:-}"
  if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files "\${svc}.service" >/dev/null 2>&1; then
    if systemctl is-active --quiet "\${svc}.service"; then
      printf "  %b●%b %-24s : %b[运行中]%b%s\\n" "\${C_GREEN}" "\${C_RESET}" "\${label}" "\${C_GREEN}" "\${C_RESET}" "\${port_info}"
    else
      printf "  %b○%b %-24s : %b[未运行]%b\\n" "\${C_DIM}" "\${C_RESET}" "\${label}" "\${C_DIM}" "\${C_RESET}"
    fi
  else
    printf "  %b○%b %-24s : %b[未启用]%b\\n" "\${C_DIM}" "\${C_RESET}" "\${label}" "\${C_DIM}" "\${C_RESET}"
  fi
}

_parse_and_print_node() {
  local idx="$1" link="$2"
  local scheme="" name="" detail="" host_port="" tag=""

  if [[ "\${link}" == vless://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="VLESS"
    if [[ "\${link}" == *"security=reality"* ]]; then
      local sni=""
      [[ "\${link}" =~ sni=([^&]+) ]] && sni="\${BASH_REMATCH[1]}"
      detail="Reality 伪装 (SNI: \${sni:-www.microsoft.com}) · flow: xtls-rprx-vision"
    elif [[ "\${link}" == *"security=tls"* ]]; then
      detail="TLS 传输"
    else
      detail="直连 / Argo 回源传输"
    fi
  elif [[ "\${link}" == hysteria2://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="Hysteria 2"
    detail="QUIC/UDP 高速传输 · BBR 拥塞控制"
  elif [[ "\${link}" == tuic://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="Tuic v5"
    detail="QUIC 协议 · BBR 拥塞控制"
  elif [[ "\${link}" == vmess://* ]]; then
    scheme="VMess"
    local vm_raw="\${link#vmess://}"
    local vm_dec=""
    local re_ps='"ps"[[:space:]]*:[[:space:]]*"([^"]+)"'
    local re_add='"add"[[:space:]]*:[[:space:]]*"([^"]+)"'
    local re_port='"port"[[:space:]]*:[[:space:]]*"?([0-9]+)"?'
    vm_dec="$(b64_dec "\${vm_raw}" 2>/dev/null || true)"
    if [[ -n "\${vm_dec}" ]]; then
      [[ "\${vm_dec}" =~ \${re_ps} ]] && name="\${BASH_REMATCH[1]}"
      local v_add="" v_port=""
      [[ "\${vm_dec}" =~ \${re_add} ]] && v_add="\${BASH_REMATCH[1]}"
      [[ "\${vm_dec}" =~ \${re_port} ]] && v_port="\${BASH_REMATCH[1]}"
      [[ -n "\${v_add}" && -n "\${v_port}" ]] && host_port="\${v_add}:\${v_port}"
      detail="WebSocket · 支持 CDN / Argo 回源"
    else
      name="VMess-WS 节点"
      detail="WebSocket · 支持 CDN / Argo 回源"
    fi
  elif [[ "\${link}" == ss://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="Shadowsocks-2022"
    detail="AEAD 2022 强加密直连 (blake3-aes-128-gcm)"
  elif [[ "\${link}" == snell://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="Snell v6"
    detail="极简高性能流代理协议"
  elif [[ "\${link}" == naive*://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="NaiveProxy"
    detail="Chrome 网络栈伪装 · 高强度抗审查"
  elif [[ "\${link}" == anytls://* ]]; then
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    local hp="\${link#*@}"
    host_port="\${hp%%\\?*}"
    scheme="AnyTLS"
    if [[ "\${link}" == *"security=reality"* ]]; then
      detail="Reality 伪装 · 原生 TLS 流量模拟"
    else
      detail="通用 TLS 隧道"
    fi
  else
    tag="\${link##*#}"
    name="$(url_dec "\${tag}")"
    scheme="\${link%%://*}"
    detail="标准代理协议"
  fi

  [[ -z "\${name}" ]] && name="节点 \${idx}"
  printf "%b[节点 %d] %s (%s)%b\\n" "\${C_BOLD}" "\${idx}" "\${name}" "\${scheme}" "\${C_RESET}"
  [[ -n "\${host_port}" ]] && printf "  ● 节点地址 : %s\\n" "\${host_port}"
  [[ -n "\${detail}" ]] && printf "  ● 协议特性 : %s\\n" "\${detail}"
  printf "  %s\\n\\n" "\${link}"
}

show_nodes_and_status() {
  printf "\\n%b================================================================%b\\n" "\${C_CYAN}" "\${C_RESET}"
  printf "%b%b              NetBoxKit 节点管理工作台 (命令: %s)%b\\n" "\${C_BOLD}" "\${C_GREEN}" "\${CMD_ALIAS}" "\${C_RESET}"
  printf "%b================================================================%b\\n" "\${C_CYAN}" "\${C_RESET}"

  printf "%b【核心服务运行状态】%b\\n" "\${C_BOLD}" "\${C_RESET}"
  _print_service_status "netboxkit-xray" "Xray-core 代理核心" ""
  _print_service_status "netboxkit-singbox" "sing-box 代理核心" ""
  _print_service_status "netboxkit-argo" "Cloudflare Argo 隧道" ""
  _print_service_status "netboxkit-sub" "本地聚合订阅服务" " (127.0.0.1:\${SUB_PORT:-18080})"

  printf "\\n%b【服务器网络与出口信息】%b\\n" "\${C_BOLD}" "\${C_RESET}"
  local trace_data="" tr_ip="" tr_loc="" tr_colo="" tr_warp=""
  trace_data="$(curl --fail --silent --proto '=https' --tlsv1.2 --max-time 5 https://www.cloudflare.com/cdn-cgi/trace 2>/dev/null || true)"
  if [[ -n "\${trace_data}" ]]; then
    tr_ip="$(printf '%s\n' "\${trace_data}" | awk -F'=' '$1=="ip"{print $2;exit}')"
    tr_loc="$(printf '%s\n' "\${trace_data}" | awk -F'=' '$1=="loc"{print $2;exit}')"
    tr_colo="$(printf '%s\n' "\${trace_data}" | awk -F'=' '$1=="colo"{print $2;exit}')"
    tr_warp="$(printf '%s\n' "\${trace_data}" | awk -F'=' '$1=="warp"{print $2;exit}')"
  fi
  local warp_status="直连模式（未开启 WARP）"
  if [[ "\${tr_warp}" == "on" || "\${tr_warp}" == "plus" ]]; then
    warp_status="已激活 WARP 出口 (\${tr_warp})"
  fi
  printf "  %b●%b 服务器公网 IP : %s\\n" "\${C_CYAN}" "\${C_RESET}" "\${tr_ip:-未知}"
  printf "  %b●%b 节点归属区域   : %s (Cloudflare 机房: %s)\\n" "\${C_CYAN}" "\${C_RESET}" "\${tr_loc:-未知}" "\${tr_colo:-未知}"
  printf "  %b●%b 出口链路组合   : %s\\n" "\${C_CYAN}" "\${C_RESET}" "$(_format_warp_label)"
  if [[ "\${tr_warp}" == "on" || "\${tr_warp}" == "plus" ]]; then
    printf "  %b●%b WARP 出口实测  : %b%s%b\\n" "\${C_CYAN}" "\${C_RESET}" "\${C_GREEN}" "\${warp_status}" "\${C_RESET}"
  fi

  local active_ports=()
  [[ -n "\${VLPT}" ]] && active_ports+=("\${VLPT}|TCP|VLESS-TCP-Reality")
  [[ -n "\${XHPT}" ]] && active_ports+=("\${XHPT}|TCP|VLESS-XHTTP-Reality")
  [[ -n "\${VXPT}" ]] && active_ports+=("\${VXPT}|TCP|VLESS-XHTTP")
  [[ -n "\${VWPT}" ]] && active_ports+=("\${VWPT}|TCP|VLESS-WS")
  [[ -n "\${XUPT}" ]] && active_ports+=("\${XUPT}|UDP|VLESS-XHTTP-UDP")
  [[ -n "\${XCPT}" ]] && active_ports+=("\${XCPT}|TCP+UDP|VLESS-XHTTP-Dual")
  [[ -n "\${VMPT}" ]] && active_ports+=("\${VMPT}|TCP|VMess-WS")
  [[ -n "\${HYPT}" ]] && active_ports+=("\${HYPT}|UDP|Hysteria2")
  [[ -n "\${TUPT}" ]] && active_ports+=("\${TUPT}|UDP|Tuic-v5")
  [[ -n "\${ANPT}" ]] && active_ports+=("\${ANPT}|TCP|AnyTLS")
  [[ -n "\${SNPT}" ]] && active_ports+=("\${SNPT}|TCP|Snell-v6")
  [[ -n "\${NVPT}" ]] && active_ports+=("\${NVPT}|TCP|Naiveproxy")
  [[ -n "\${ARPT}" ]] && active_ports+=("\${ARPT}|TCP|Any-Reality")
  [[ -n "\${SSPT}" ]] && active_ports+=("\${SSPT}|TCP|Shadowsocks-2022")
  [[ -n "\${SOPT}" ]] && active_ports+=("\${SOPT}|TCP|Socks5(回环)")

  if (( \${#active_ports[@]} > 0 )); then
    printf "\\n%b【本机端口监听与状态】%b\\n" "\${C_BOLD}" "\${C_RESET}"
    local port_item pt pr name is_on
    for port_item in "\${active_ports[@]}"; do
      IFS='|' read -r pt pr name <<< "\${port_item}"
      is_on="no"
      if command -v ss >/dev/null 2>&1; then
        if ss -tuln 2>/dev/null | grep -qE ":\${pt}([[:space:]]|\$)"; then
          is_on="yes"
        fi
      fi
      if [[ "\${is_on}" == "yes" ]]; then
        printf "  %b●%b 端口 %-5s (%-7s · %-22s) : %b正常监听中 [就绪]%b\\n" "\${C_GREEN}" "\${C_RESET}" "\${pt}" "\${pr}" "\${name}" "\${C_GREEN}" "\${C_RESET}"
      else
        printf "  %b○%b 端口 %-5s (%-7s · %-22s) : %b未在监听 [待检查]%b\\n" "\${C_YELLOW}" "\${C_RESET}" "\${pt}" "\${pr}" "\${name}" "\${C_YELLOW}" "\${C_RESET}"
      fi
    done
    printf "  %b[安全组提示]%b 若客户端无法连接，请确认云厂商控制台（如 Oracle Cloud VCN、阿里云、腾讯云等）安全组/防火墙已放行上述端口。\\n" "\${C_YELLOW}" "\${C_RESET}"
  fi

  printf "\\n%b----------------------------------------------------------------%b\\n" "\${C_CYAN}" "\${C_RESET}"
  printf "%b【已就绪节点与导入链接 (支持 v2rayN / Clash / Shadowrocket / sing-box)】%b\\n" "\${C_BOLD}" "\${C_RESET}"
  printf "%b----------------------------------------------------------------%b\\n" "\${C_CYAN}" "\${C_RESET}"

  if [[ -f "\${APP_DIR}/sub-links.txt" ]]; then
    local node_idx=0 raw_line
    while IFS= read -r raw_line || [[ -n "\${raw_line}" ]]; do
      [[ -z "\${raw_line}" ]] && continue
      node_idx=$((node_idx + 1))
      _parse_and_print_node "\${node_idx}" "\${raw_line}"
    done < "\${APP_DIR}/sub-links.txt"
    if (( node_idx == 0 )); then
      printf "  %b(当前未启用任何入站协议，无可用节点。)%b\\n\\n" "\${C_DIM}" "\${C_RESET}"
    fi
  else
    printf "  %b(暂无已保存节点，请先执行安装或重设参数)%b\\n\\n" "\${C_DIM}" "\${C_RESET}"
  fi

  if [[ "\${SUB_ENABLED}" == "yes" && -n "\${SUB_ID}" ]]; then
    printf "%b【本地回环聚合订阅地址】%b\\n" "\${C_BOLD}" "\${C_RESET}"
    printf "  ● 本机订阅 URL : %bhttp://127.0.0.1:%s/%s/sub%b\\n" "\${C_CYAN}" "\${SUB_PORT:-18080}" "\${SUB_ID}" "\${C_RESET}"
    printf "  ● 安全说明     : 为防止公网扫描探测，订阅服务仅监听 127.0.0.1 回环；可通过本机或 SSH 隧道转发至本地客户端拉取。\\n\\n"
  fi

  printf "%b================================================================%b\\n" "\${C_CYAN}" "\${C_RESET}"
  printf "%b【终端快捷管理】%b\\n" "\${C_BOLD}" "\${C_RESET}"
  printf "  输入 %b%s%b 打开菜单 | %b%s list%b 查看节点 | %b%s rep%b 更新参数 | %b%s res%b 重启服务\\n" \\
    "\${C_BOLD}" "\${CMD_ALIAS}" "\${C_RESET}" \\
    "\${C_BOLD}" "\${CMD_ALIAS}" "\${C_RESET}" \\
    "\${C_BOLD}" "\${CMD_ALIAS}" "\${C_RESET}" \\
    "\${C_BOLD}" "\${CMD_ALIAS}" "\${C_RESET}"
  printf "%b================================================================%b\\n" "\${C_CYAN}" "\${C_RESET}"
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
  local action="\${1:-install}"
  local installed="\${BIN_DIR}/\${CMD_ALIAS}"

  # 直接执行本地脚本文件时，把当前脚本自身安装为快捷命令（临时文件 + mv 原子替换）。
  if [[ -f "$0" && "$0" != "\${installed}" && "$0" != /dev/fd/* ]]; then
    local tmp_local="\${installed}.new.$$"
    if install -m 0755 "$0" "\${tmp_local}" && mv -f "\${tmp_local}" "\${installed}"; then
      return 0
    fi
    rm -f "\${tmp_local}"
    c_warn "快捷命令安装失败：无法写入 \${installed}（请检查 \${BIN_DIR} 写权限）"
    return 0
  fi

  # 通过 bash <(curl ...) 进程替换执行，或执行 install/rep 时，
  # 从仓库拉取最新版并核对 manifest.sha256 后原子替换已安装的快捷命令。
  # 修复旧版 /usr/local/bin/nbk 存在时永远不更新自己的问题。
  if [[ "$0" == /dev/fd/* || "\${action}" == "install" || "\${action}" == "rep" ]]; then
    [[ -n "\${REPO_RAW_BASE:-}" ]] || return 0
    local tmp_sc
    tmp_sc="$(mktemp -d)"
    if secure_fetch "\${REPO_RAW_BASE}/netbox.sh" "\${tmp_sc}/netbox.sh" 2>/dev/null && secure_fetch "\${REPO_RAW_BASE}/manifest.sha256" "\${tmp_sc}/manifest.sha256" 2>/dev/null; then
      local exp_sc act_sc cur_sc
      exp_sc="$(awk '$2 == "netbox.sh" {print $1; exit}' "\${tmp_sc}/manifest.sha256")"
      act_sc="$(sha256sum "\${tmp_sc}/netbox.sh" | awk '{print $1}')"
      if [[ -n "\${exp_sc}" && "\${act_sc}" == "\${exp_sc}" ]]; then
        cur_sc="$(sha256sum "\${installed}" 2>/dev/null | awk '{print $1}' || true)"
        if [[ "\${cur_sc}" != "\${act_sc}" ]]; then
          local tmp_sc_install="\${installed}.new.$$"
          if install -m 0755 "\${tmp_sc}/netbox.sh" "\${tmp_sc_install}" && mv -f "\${tmp_sc_install}" "\${installed}"; then
            c_ok "快捷命令已更新: \${installed}"
          else
            rm -f "\${tmp_sc_install}"
            c_warn "快捷命令更新失败：无法写入 \${installed}"
          fi
        fi
      else
        c_warn "快捷命令安装失败：netbox.sh SHA-256 与 manifest.sha256 不一致。"
      fi
    else
      c_warn "快捷命令安装失败：无法从仓库下载 netbox.sh 或 manifest.sha256。"
    fi
    rm -rf "\${tmp_sc}"
  fi
}

run_install_flow() {
  resolve_all_ports
  install_deps
  local need_xray="no" need_sb="no"
  [[ -n "\${VLPT}\${XHPT}\${VXPT}\${VWPT}\${XUPT}\${XCPT}" ]] && need_xray="yes"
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
\${C_CYAN}================================================================\${C_RESET}
\${C_BOLD}\${C_GREEN}              NetBoxKit 节点控制台 (\${CMD_ALIAS})\${C_RESET}
  自控仓库: \${C_CYAN}\${REPO_URL}\${C_RESET}
\${C_CYAN}================================================================\${C_RESET}
  \${C_BOLD}list\${C_RESET}) 查看节点列表与当前运行状态
  \${C_BOLD}rep\${C_RESET})  按当前环境变量调整配置并更新
  \${C_BOLD}res\${C_RESET})  重启所有已部署代理服务
  \${C_BOLD}upx\${C_RESET})  一键升级官方最新 Xray-core 内核
  \${C_BOLD}ups\${C_RESET})  一键升级官方最新 sing-box 内核
  \${C_BOLD}upa\${C_RESET})  一键升级官方最新 cloudflared 内核
  \${C_BOLD}del\${C_RESET})  安全停止并清理全部服务配置
  \${C_BOLD}1\${C_RESET})    一键完整重新安装
  \${C_BOLD}0\${C_RESET})    退出菜单
\${C_CYAN}================================================================\${C_RESET}
EOF
}

main() {
  require_root
  local action="\${1:-install}"
  install_shortcut "\${action}"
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

function resolvePagesUrl(repoUrl: string): string {
  const m = repoUrl.trim().replace(/\.git$/i, '').replace(/\/+$/, '').match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)$/i);
  if (!m) return `${repoUrl.trim().replace(/\/+$/, '')}/`;
  const owner = m[1].toLowerCase();
  const repo = m[2];
  if (repo.toLowerCase() === `${owner}.github.io`) {
    return `https://${owner}.github.io/`;
  }
  return `https://${owner}.github.io/${repo}/`;
}

function buildReadme(config: NetBoxKitConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const pagesUrl = resolvePagesUrl(config.repoUrl);
  const alias = config.commandAlias.trim() || 'nbk';
  const warpCombo = getWarpCombo(config.warpMode);

  const enabledList = ALL_PROTOCOL_KEYS.filter((k) => config[k].enabled).map(
    (k) => `- \`${k}\`：端口 \`${config[k].port}\``,
  );

  return `# NetBoxKit — 自控多核代理工具包

本仓库提供完整的多核代理与隧道部署套件（**6 种 Xray 协议 + 9 种 sing-box 协议 + 15 种 WARP 出站组合 + Cloudflare Argo 临时/固定隧道 + 本地订阅 + 独立一键快捷网站 \`index.html\`**），但所有仓库地址、更新源、Workers 与容器镜像均完全由你自己控制，零第三方作者依赖。

## 在线快捷面板

- 面板地址：\`${pagesUrl}\`
- 防扫描说明：已启用 \`robots.txt\`（\`Disallow: /\`）、\`.nojekyll\` 与 \`noindex, nofollow\` 元标签，且页面源码不含任何 VPS IP、UUID 或密钥。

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

将本仓库推送至 GitHub 后，在仓库 **Settings → Pages** 选择 \`main\` 分支根目录，即可通过上方 \`${pagesUrl}\` 发布属于你自己的 \`index.html\` 一键命令生成器快捷站。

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
    makeFile(
      'robots.txt',
      'robots.txt',
      '完整性与审计',
      'text',
      '禁止全部搜索引擎与公开爬虫抓取、收录本站点内容。',
      'User-agent: *\nDisallow: /\n',
    ),
    makeFile(
      '.nojekyll',
      '.nojekyll',
      '完整性与审计',
      'text',
      'GitHub Pages 静态直出标记文件（跳过 Jekyll 构建并避免目录泄露）。',
      '',
    ),
  ];

  const manifestFile = makeFile(
    'manifest.sha256',
    'manifest.sha256',
    '完整性与审计',
    'text',
    '全部 23 个仓库文件的真实 SHA-256 校验清单（由浏览器实时计算）。',
    buildManifest(coreFiles, config),
  );

  return [...coreFiles, manifestFile];
}
