import type { ArgoSbxConfig, GeneratedFile } from '../types/argosbx';
import {
  clientIdToReserved,
  encodeBase64Utf8,
  normalizeRepoRawBase,
  sha256Hex,
  utf8ToBytes,
} from './crypto';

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

function resolveUuid(config: ArgoSbxConfig): string {
  return config.uuid.trim() || '<YOUR_UUID>';
}

function resolveWarpKey(config: ArgoSbxConfig): string {
  return config.warpPrivateKey.trim() || '<YOUR_WARP_PRIVATE_KEY>';
}

function resolveReserved(config: ArgoSbxConfig): [number, number, number] {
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

function getArgoTargetPort(config: ArgoSbxConfig): number {
  if (config.argoTarget === 'vwpt') return config.vwpt.port;
  if (config.argoTarget === 'vxpt') return config.vxpt.port;
  return config.vmpt.port;
}

function getArgoTargetPath(config: ArgoSbxConfig): string {
  if (config.argoTarget === 'vwpt') return '/vless-ws';
  if (config.argoTarget === 'vxpt') return '/vless-xhttp';
  return '/vmess-ws';
}

function buildXrayConfig(config: ArgoSbxConfig): string {
  const uuid = resolveUuid(config);
  const reym = config.reym.trim() || 'www.microsoft.com';
  const sid = config.shortId.trim() || 'a1b2c3d4';
  const reserved = resolveReserved(config);
  const warpAddrs = [config.warpIpv4.trim(), config.warpIpv6.trim()].filter(Boolean);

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

  const useWarpInXray =
    config.warpMode === 'split-media' ||
    config.warpMode === 'all-xray' ||
    config.warpMode === 'all-both';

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

  if (useWarpInXray) {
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

  if (config.warpMode === 'split-media') {
    rules.push({
      type: 'field',
      domain: ['geosite:openai', 'geosite:netflix', 'geosite:anthropic'],
      outboundTag: 'warp-out',
    });
  } else if (config.warpMode === 'all-xray' || config.warpMode === 'all-both') {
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
      domainStrategy: 'IPIfNonMatch',
      rules,
    },
  };

  return JSON.stringify(doc, null, 2);
}

function buildSingboxConfig(config: ArgoSbxConfig): string {
  const uuid = resolveUuid(config);
  const reym = config.reym.trim() || 'www.microsoft.com';
  const reserved = resolveReserved(config);
  const warpAddrs = [config.warpIpv4.trim(), config.warpIpv6.trim()].filter(Boolean);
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
        certificate_path: '/etc/private-argosbx/certs/cert.pem',
        key_path: '/etc/private-argosbx/certs/private.key',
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
        certificate_path: '/etc/private-argosbx/certs/cert.pem',
        key_path: '/etc/private-argosbx/certs/private.key',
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
        certificate_path: '/etc/private-argosbx/certs/cert.pem',
        key_path: '/etc/private-argosbx/certs/private.key',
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

  const useWarpInSb =
    config.warpMode === 'split-media' ||
    config.warpMode === 'all-singbox' ||
    config.warpMode === 'all-both';

  const endpoints: Record<string, unknown>[] = [];
  if (useWarpInSb) {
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

  if (config.warpMode === 'split-media') {
    rules.push({
      domain_suffix: ['openai.com', 'chatgpt.com', 'anthropic.com', 'netflix.com'],
      outbound: 'warp-ep',
    });
  } else if (config.warpMode === 'all-singbox' || config.warpMode === 'all-both') {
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
      final: 'direct',
    },
  };

  if (endpoints.length > 0) {
    doc.endpoints = endpoints;
  }

  return JSON.stringify(doc, null, 2);
}

function buildCloudflaredConfig(config: ArgoSbxConfig): string {
  const targetPort = getArgoTargetPort(config);
  const targetPath = getArgoTargetPath(config);

  if (config.argoMode === 'off') {
    return `# Cloudflare Argo 隧道当前处于关闭状态（argoMode = off）
# 如需启用，请在左侧面板选择「临时隧道」或「固定隧道（Token）」。
`;
  }

  if (config.argoMode === 'temp') {
    return `# Cloudflare Argo 临时隧道运行参数（无需域名与 Token）
# argosbx.sh 启动命令参考：
#   cloudflared tunnel --no-autoupdate --edge-ip-version auto \\
#     --protocol ${config.argoProtocol} \\
#     --url http://127.0.0.1:${targetPort}
#
# 目标本地回源协议: ${config.argoTarget} (路径 ${targetPath})
# 提示：临时隧道每次重启域名会变化，仅建议用于测试环境。
`;
  }

  return `# Cloudflare Argo 固定隧道配置（Zero Trust Dashboard Token 或本地凭据）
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

function buildEnvExample(config: ArgoSbxConfig): string {
  const lines = [
    '# Private ArgoSBX 环境变量配置（复制为 .env 后填入真实私密值，切勿提交真实 Token/密钥）',
    `name="${config.nodeName.trim() || 'private-vps'}"`,
    `uuid="${config.uuid.trim()}"`,
    `reym="${config.reym.trim()}"`,
    `cfip="${config.cfip.trim()}"`,
    `ippz="${config.ippz}"`,
    '',
    '# 固定上游官方版本（禁止使用 latest）',
    `XRAY_VERSION="${config.xrayVersion.trim()}"`,
    `SINGBOX_VERSION="${config.singboxVersion.trim()}"`,
    `CLOUDFLARED_VERSION="${config.cloudflaredVersion.trim()}"`,
    `WGCF_VERSION="${config.wgcfVersion.trim()}"`,
    '',
    '# Xray 核心协议端口（留空表示禁用）',
    `vlpt="${config.vlpt.enabled ? config.vlpt.port : ''}"`,
    `xhpt="${config.xhpt.enabled ? config.xhpt.port : ''}"`,
    `vxpt="${config.vxpt.enabled ? config.vxpt.port : ''}"`,
    `vwpt="${config.vwpt.enabled ? config.vwpt.port : ''}"`,
    '',
    '# sing-box 核心协议端口（留空表示禁用）',
    `vmpt="${config.vmpt.enabled ? config.vmpt.port : ''}"`,
    `hypt="${config.hypt.enabled ? config.hypt.port : ''}"`,
    `hyjpt="${config.hypt.enabled ? config.hyjpt.trim() : ''}"`,
    `tupt="${config.tupt.enabled ? config.tupt.port : ''}"`,
    `anpt="${config.anpt.enabled ? config.anpt.port : ''}"`,
    `sspt="${config.sspt.enabled ? config.sspt.port : ''}"`,
    `sopt="${config.sopt.enabled ? config.sopt.port : ''}"`,
    '',
    '# 本地订阅服务',
    `sub="${config.subEnabled ? 'yes' : 'no'}"`,
    `subid="${config.subId.trim()}"`,
    `subpt="${config.subPort}"`,
    '',
    '# Cloudflare Argo 隧道',
    `argo="${config.argoMode === 'off' ? '' : config.argoTarget}"`,
    `argo_mode="${config.argoMode}"`,
    `agqc="${config.argoProtocol}"`,
    `agn="${config.argoMode === 'fixed' ? config.argoDomain.trim() : ''}"`,
    `agk="${config.argoToken.trim()}"`,
    '',
    '# WARP 出站分流',
    `warp="${config.warpMode}"`,
    `WARP_ENDPOINT="${config.warpEndpoint.trim()}"`,
    `WARP_MTU="${config.warpMtu}"`,
  ];
  return lines.join('\n');
}

function buildSubLinks(config: ArgoSbxConfig): { plain: string; base64: string } {
  const host = config.serverHost.trim() || '<SERVER_HOST>';
  const uuid = resolveUuid(config);
  const reym = config.reym.trim() || 'www.microsoft.com';
  const sid = config.shortId.trim() || 'a1b2c3d4';
  const cfip = config.cfip.trim() || 'www.visa.com.sg';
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
    const mport = config.hyjpt.trim() ? `&mport=${config.hyjpt.trim()}` : '';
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
  if (config.sspt.enabled) {
    const userInfo = encodeBase64Utf8('2022-blake3-aes-128-gcm:<SS2022_BASE64_16B_KEY>');
    links.push(`ss://${userInfo}@${host}:${config.sspt.port}#${encodeURIComponent(`${prefix}-ss2022`)}`);
  }

  const plain = links.join('\n');
  return {
    plain: `# 客户端节点导入模板（部署脚本运行后将自动填入真实密钥、公钥与服务器 IP）\n${plain}\n\n# Base64 订阅内容预览（将以上 URI 编码后供 v2rayN / Shadowrocket / Clash 订阅）\n# ${encodeBase64Utf8(plain)}\n`,
    base64: encodeBase64Utf8(plain),
  };
}

function buildDockerfile(config: ArgoSbxConfig): string {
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
    && mkdir -p /usr/local/bin /etc/private-argosbx/xray /etc/private-argosbx/sing-box /etc/private-argosbx/certs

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

WORKDIR /etc/private-argosbx
CMD ["sing-box", "version"]
`;
}

function buildDockerCompose(config: ArgoSbxConfig): string {
  const xrayPorts: string[] = [];
  if (config.vlpt.enabled) xrayPorts.push(`      - "${config.vlpt.port}:${config.vlpt.port}/tcp"`);
  if (config.xhpt.enabled) xrayPorts.push(`      - "${config.xhpt.port}:${config.xhpt.port}/tcp"`);

  const sbPorts: string[] = [];
  if (config.hypt.enabled) sbPorts.push(`      - "${config.hypt.port}:${config.hypt.port}/udp"`);
  if (config.tupt.enabled) sbPorts.push(`      - "${config.tupt.port}:${config.tupt.port}/udp"`);
  if (config.anpt.enabled) sbPorts.push(`      - "${config.anpt.port}:${config.anpt.port}/tcp"`);
  if (config.sspt.enabled) {
    sbPorts.push(`      - "${config.sspt.port}:${config.sspt.port}/tcp"`);
    sbPorts.push(`      - "${config.sspt.port}:${config.sspt.port}/udp"`);
  }

  const cfService =
    config.argoMode === 'off'
      ? ''
      : `\n  cloudflared:
    image: cloudflare/cloudflared:${config.cloudflaredVersion.trim()}
    container_name: private-argosbx-argo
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
    container_name: private-argosbx-xray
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
    container_name: private-argosbx-singbox
    restart: unless-stopped
    read_only: true
    security_opt:
      - no-new-privileges:true
    network_mode: host
    volumes:
      - ./sing-box/config.json:/etc/sing-box/config.json:ro
      - ./certs:/etc/private-argosbx/certs:ro
    command: ["run", "-c", "/etc/sing-box/config.json"]
${sbPorts.length ? `    # 启用端口:\n${sbPorts.map((p) => `    #${p.trimStart()}`).join('\n')}` : ''}
${cfService}`;
}

function buildWgcfProfile(config: ArgoSbxConfig): string {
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

function buildArgoSbxScript(config: ArgoSbxConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = config.commandAlias.trim() || 'asbx';
  const sbVerNum = config.singboxVersion.trim().replace(/^v/, '');
  const wgcfVerNum = config.wgcfVersion.trim().replace(/^v/, '');

  return `#!/usr/bin/env bash
# Private ArgoSBX - 完全自控的 Xray + sing-box + Cloudflare Argo + WARP 部署脚本
# 自控仓库: ${config.repoUrl.trim()}
# 分支/标签: ${config.repoBranch.trim()}
# 原则：严格 TLS 1.2+、固定官方 Release 版本、SHA-256 校验、零第三方个人域名

set -euo pipefail
IFS=$'\\n\\t'

# ---------- 默认变量（支持通过环境变量覆盖，与 argosbx 参数风格一致） ----------
readonly REPO_URL="${config.repoUrl.trim()}"
readonly REPO_RAW_BASE="${rawBase}"
readonly CMD_ALIAS="${alias}"

readonly XRAY_VERSION="\${XRAY_VERSION:-${config.xrayVersion.trim()}}"
readonly SINGBOX_VERSION="\${SINGBOX_VERSION:-${config.singboxVersion.trim()}}"
readonly SINGBOX_VER_NUM="\${SINGBOX_VERSION#v}"
readonly CLOUDFLARED_VERSION="\${CLOUDFLARED_VERSION:-${config.cloudflaredVersion.trim()}}"
readonly WGCF_VERSION="\${WGCF_VERSION:-${config.wgcfVersion.trim()}}"
readonly WGCF_VER_NUM="\${WGCF_VERSION#v}"

APP_NAME="\${name:-${config.nodeName.trim() || 'private-vps'}}"
UUID="\${uuid:-${config.uuid.trim()}}"
REYM="\${reym:-${config.reym.trim()}}"
SHORT_ID="\${short_id:-${config.shortId.trim() || 'a1b2c3d4'}}"
CFIP="\${cfip:-${config.cfip.trim()}}"
IPPZ="\${ippz:-${config.ippz}}"

# 协议端口开关（留空则不启用对应入站）
VLPT="\${vlpt:-${config.vlpt.enabled ? config.vlpt.port : ''}}"
XHPT="\${xhpt:-${config.xhpt.enabled ? config.xhpt.port : ''}}"
VXPT="\${vxpt:-${config.vxpt.enabled ? config.vxpt.port : ''}}"
VWPT="\${vwpt:-${config.vwpt.enabled ? config.vwpt.port : ''}}"
VMPT="\${vmpt:-${config.vmpt.enabled ? config.vmpt.port : ''}}"
HYPT="\${hypt:-${config.hypt.enabled ? config.hypt.port : ''}}"
HYJPT="\${hyjpt:-${config.hypt.enabled ? config.hyjpt.trim() : ''}}"
TUPT="\${tupt:-${config.tupt.enabled ? config.tupt.port : ''}}"
ANPT="\${anpt:-${config.anpt.enabled ? config.anpt.port : ''}}"
SSPT="\${sspt:-${config.sspt.enabled ? config.sspt.port : ''}}"
SOPT="\${sopt:-${config.sopt.enabled ? config.sopt.port : ''}}"

# Argo 隧道
ARGO_MODE="\${argo_mode:-${config.argoMode}}"
ARGO_TARGET="\${argo:-${config.argoTarget}}"
ARGO_PROTO="\${agqc:-${config.argoProtocol}}"
ARGO_DOMAIN="\${agn:-${config.argoMode === 'fixed' ? config.argoDomain.trim() : ''}}"
ARGO_TOKEN="\${agk:-}"

# 订阅与 WARP
SUB_ENABLED="\${sub:-${config.subEnabled ? 'yes' : 'no'}}"
SUB_ID="\${subid:-${config.subId.trim() || 'sub'}}"
SUB_PORT="\${subpt:-${config.subPort}}"
WARP_MODE="\${warp:-${config.warpMode}}"
WARP_ENDPOINT="\${WARP_ENDPOINT:-${config.warpEndpoint.trim()}}"
WARP_MTU="\${WARP_MTU:-${config.warpMtu}}"

readonly APP_DIR="/etc/private-argosbx"
readonly BIN_DIR="/usr/local/bin"
readonly HASH_FILE="\${APP_DIR}/upstream-hashes.env"

c_info() { printf '[INFO] %s\\n' "$*"; }
c_ok()   { printf '[OK]   %s\\n' "$*"; }
c_warn() { printf '[WARN] %s\\n' "$*" >&2; }
c_err()  { printf '[ERR]  %s\\n' "$*" >&2; exit 1; }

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

# 强制 HTTPS + TLS 1.2+，严禁禁用证书校验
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
  c_info "安装基础依赖..."
  if command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \\
      curl ca-certificates jq tar unzip openssl iproute2 python3
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y curl ca-certificates jq tar unzip openssl iproute python3
  elif command -v yum >/dev/null 2>&1; then
    yum install -y curl ca-certificates jq tar unzip openssl iproute python3
  elif command -v apk >/dev/null 2>&1; then
    apk add --no-cache curl ca-certificates jq tar unzip openssl iproute2 python3
  fi
}

install_xray() {
  local arch x_arch tmp expected var_name
  arch="$(detect_arch)"
  load_pinned_hashes
  [[ "\${arch}" == "amd64" ]] && x_arch="64" || x_arch="arm64-v8a"
  tmp="$(mktemp -d)"
  c_info "下载官方 Xray-core \${XRAY_VERSION} (\${x_arch})..."
  secure_fetch "https://github.com/XTLS/Xray-core/releases/download/\${XRAY_VERSION}/Xray-linux-\${x_arch}.zip" "\${tmp}/xray.zip"
  var_name="XRAY_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}/xray.zip" "\${expected}"
  unzip -q -o "\${tmp}/xray.zip" xray geoip.dat geosite.dat -d "\${BIN_DIR}"
  chmod 0755 "\${BIN_DIR}/xray"
  rm -rf "\${tmp}"
  c_ok "Xray-core 安装完成"
}

install_singbox() {
  local arch tmp expected var_name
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
  local arch tmp expected var_name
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
    else
      UUID="$("\${BIN_DIR}/xray" uuid)"
      printf '%s' "\${UUID}" > "\${APP_DIR}/uuid"
      chmod 600 "\${APP_DIR}/uuid"
    fi
  fi

  if [[ ! -f "\${APP_DIR}/reality.env" ]]; then
    local keys priv pub
    keys="$("\${BIN_DIR}/xray" x25519)"
    priv="$(printf '%s\\n' "\${keys}" | awk '/PrivateKey:|Private key:/ {print $NF}' | head -n1)"
    pub="$(printf '%s\\n' "\${keys}" | awk '/Password:|Public key:/ {print $NF}' | head -n1)"
    cat > "\${APP_DIR}/reality.env" <<EOF
REALITY_PRIVATE_KEY="\${priv}"
REALITY_PUBLIC_KEY="\${pub}"
EOF
    chmod 600 "\${APP_DIR}/reality.env"
  fi

  if [[ ! -f "\${APP_DIR}/certs/cert.pem" || ! -f "\${APP_DIR}/certs/private.key" ]]; then
    openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \\
      -keyout "\${APP_DIR}/certs/private.key" \\
      -out "\${APP_DIR}/certs/cert.pem" \\
      -days 3650 -subj "/CN=\${REYM}" >/dev/null 2>&1
    chmod 600 "\${APP_DIR}/certs/private.key"
  fi

  if [[ -n "\${SSPT}" && ! -f "\${APP_DIR}/ss2022.key" ]]; then
    "\${BIN_DIR}/sing-box" generate rand --base64 16 > "\${APP_DIR}/ss2022.key"
    chmod 600 "\${APP_DIR}/ss2022.key"
  fi
}

fetch_private_configs_and_patch() {
  # 从你自己的私有仓库拉取模板并校验 manifest.sha256
  local tmp_manifest tmp_x tmp_s
  tmp_manifest="$(mktemp)"
  tmp_x="$(mktemp)"
  tmp_s="$(mktemp)"
  secure_fetch "\${REPO_RAW_BASE}/manifest.sha256" "\${tmp_manifest}"
  secure_fetch "\${REPO_RAW_BASE}/xray/config.json" "\${tmp_x}"
  secure_fetch "\${REPO_RAW_BASE}/sing-box/config.json" "\${tmp_s}"

  verify_sha256 "\${tmp_x}" "$(grep -E '  xray/config\\.json$' "\${tmp_manifest}" | awk '{print $1}' | head -n1 || true)"
  verify_sha256 "\${tmp_s}" "$(grep -E '  sing-box/config\\.json$' "\${tmp_manifest}" | awk '{print $1}' | head -n1 || true)"

  # shellcheck source=/dev/null
  source "\${APP_DIR}/reality.env"
  local ss_key=""
  [[ -f "\${APP_DIR}/ss2022.key" ]] && ss_key="$(cat "\${APP_DIR}/ss2022.key")"

  sed -e "s|<YOUR_UUID>|\${UUID}|g" \\
      -e "s|<REALITY_PRIVATE_KEY>|\${REALITY_PRIVATE_KEY}|g" \\
      "\${tmp_x}" > "\${APP_DIR}/xray/config.json"

  sed -e "s|<YOUR_UUID>|\${UUID}|g" \\
      -e "s|<SS2022_BASE64_16B_KEY>|\${ss_key}|g" \\
      "\${tmp_s}" > "\${APP_DIR}/sing-box/config.json"

  chmod 600 "\${APP_DIR}/xray/config.json" "\${APP_DIR}/sing-box/config.json"
  rm -f "\${tmp_manifest}" "\${tmp_x}" "\${tmp_s}"
  c_ok "已写入本地 Xray 与 sing-box 配置"
}

setup_hy2_port_hopping() {
  if [[ -z "\${HYPT}" || -z "\${HYJPT}" ]]; then return 0; fi
  local start_p="\${HYJPT%-*}" end_p="\${HYJPT#*-}"
  if command -v iptables >/dev/null 2>&1; then
    iptables -t nat -C PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}" 2>/dev/null || \\
      iptables -t nat -A PREROUTING -p udp --dport "\${start_p}:\${end_p}" -j REDIRECT --to-ports "\${HYPT}"
    c_ok "已配置 Hysteria2 端口跳跃: \${start_p}-\${end_p} -> \${HYPT}"
  else
    c_warn "未检测到 iptables，跳过 Hysteria2 端口跳跃规则。"
  fi
}

install_services() {
  command -v systemctl >/dev/null 2>&1 || { c_warn "未检测到 systemd，请手动启动内核进程。"; return 0; }

  cat > /etc/systemd/system/private-argosbx-xray.service <<EOF
[Unit]
Description=Private ArgoSBX Xray-core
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

  cat > /etc/systemd/system/private-argosbx-singbox.service <<EOF
[Unit]
Description=Private ArgoSBX sing-box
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
  systemctl enable --now private-argosbx-xray.service private-argosbx-singbox.service

  if [[ "\${ARGO_MODE}" != "off" ]]; then
    local target_port="\${VMPT:-8003}"
    [[ "\${ARGO_TARGET}" == "vwpt" ]] && target_port="\${VWPT:-8002}"
    [[ "\${ARGO_TARGET}" == "vxpt" ]] && target_port="\${VXPT:-8001}"

    local cf_cmd="\${BIN_DIR}/cloudflared tunnel --no-autoupdate --protocol \${ARGO_PROTO} --url http://127.0.0.1:\${target_port}"
    local env_line=""
    if [[ "\${ARGO_MODE}" == "fixed" ]]; then
      [[ -n "\${ARGO_TOKEN}" ]] || c_warn "未设置环境变量 agk (TUNNEL_TOKEN)，固定隧道将无法连接。"
      printf 'TUNNEL_TOKEN=%s\\n' "\${ARGO_TOKEN}" > "\${APP_DIR}/argo.env"
      chmod 600 "\${APP_DIR}/argo.env"
      env_line="EnvironmentFile=\${APP_DIR}/argo.env"
      cf_cmd="\${BIN_DIR}/cloudflared tunnel run --no-autoupdate --protocol \${ARGO_PROTO}"
    fi

    cat > /etc/systemd/system/private-argosbx-argo.service <<EOF
[Unit]
Description=Private ArgoSBX Cloudflare Tunnel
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
    systemctl enable --now private-argosbx-argo.service
  fi

  if [[ "\${SUB_ENABLED}" == "yes" ]]; then
    cat > /etc/systemd/system/private-argosbx-sub.service <<EOF
[Unit]
Description=Private ArgoSBX Local Subscription HTTP
After=network-online.target

[Service]
Type=simple
WorkingDirectory=\${APP_DIR}/sub
ExecStart=/usr/bin/python3 -m http.server \${SUB_PORT} --bind 127.0.0.1
Restart=on-failure
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF
    mkdir -p "\${APP_DIR}/sub/\${SUB_ID}"
    systemctl daemon-reload
    systemctl enable --now private-argosbx-sub.service
    c_ok "本地订阅服务仅监听 127.0.0.1:\${SUB_PORT}/\${SUB_ID}/"
  fi
}

check_status() {
  echo "========================================"
  echo "Private ArgoSBX 运行状态 (\${CMD_ALIAS})"
  echo "========================================"
  for svc in private-argosbx-xray private-argosbx-singbox private-argosbx-argo private-argosbx-sub; do
    if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files "\${svc}.service" >/dev/null 2>&1; then
      systemctl is-active --quiet "\${svc}.service" && echo "\${svc}: 运行中" || echo "\${svc}: 未运行"
    fi
  done
  echo "出口 trace:"
  curl --fail --silent --max-time 6 https://www.cloudflare.com/cdn-cgi/trace | grep -E '^(ip|loc|warp|colo)=' || true
  echo "========================================"
}

uninstall_all() {
  read -r -p "确认停止全部服务并删除 \${APP_DIR}？输入 yes 确认: " ok
  [[ "\${ok}" == "yes" ]] || { c_info "已取消卸载。"; return 0; }
  if command -v systemctl >/dev/null 2>&1; then
    for svc in private-argosbx-xray private-argosbx-singbox private-argosbx-argo private-argosbx-sub; do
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
  if [[ -f "$0" && "$0" != "\${BIN_DIR}/\${CMD_ALIAS}" ]]; then
    install -m 0755 "$0" "\${BIN_DIR}/\${CMD_ALIAS}"
  fi
}

show_menu() {
  cat <<EOF
========================================
  Private ArgoSBX 管理台 (\${CMD_ALIAS})
  自控仓库: \${REPO_URL}
========================================
  1) 一键安装（依赖 + 三核 + 校验私有配置 + 启动服务）
  2) 仅更新官方二进制（Xray / sing-box / cloudflared）
  3) 本地注册独立 WARP 账号（wgcf）
  4) 配置 Hysteria2 端口跳跃规则（iptables）
  5) 查看服务状态与出口 Cloudflare Trace
  6) 安全卸载并清理
  0) 退出
========================================
EOF
}

main() {
  require_root
  install_shortcut
  local action="\${1:-menu}"
  case "\${action}" in
    install)
      install_deps; install_xray; install_singbox
      [[ "\${ARGO_MODE}" != "off" ]] && install_cloudflared
      [[ "\${WARP_MODE}" != "off" ]] && install_wgcf
      ensure_local_secrets; fetch_private_configs_and_patch
      setup_hy2_port_hopping; install_services; check_status
      exit 0
      ;;
    status) check_status; exit 0 ;;
    uninstall) uninstall_all; exit 0 ;;
  esac

  while true; do
    show_menu
    read -r -p "请选择 [0-6]: " choice
    case "\${choice}" in
      1)
        install_deps; install_xray; install_singbox
        [[ "\${ARGO_MODE}" != "off" ]] && install_cloudflared
        [[ "\${WARP_MODE}" != "off" ]] && install_wgcf
        ensure_local_secrets; fetch_private_configs_and_patch
        setup_hy2_port_hopping; install_services; check_status
        ;;
      2)
        install_xray; install_singbox
        [[ "\${ARGO_MODE}" != "off" ]] && install_cloudflared
        ;;
      3)
        command -v wgcf >/dev/null 2>&1 || install_wgcf
        mkdir -p "\${APP_DIR}" && cd "\${APP_DIR}"
        wgcf register --accept-tos && wgcf generate && chmod 600 wgcf-account.toml wgcf-profile.conf
        c_ok "已生成独立 WARP 配置：\${APP_DIR}/wgcf-profile.conf"
        ;;
      4) setup_hy2_port_hopping ;;
      5) check_status ;;
      6) uninstall_all; exit 0 ;;
      0) exit 0 ;;
      *) c_warn "无效选项。" ;;
    esac
    echo
  done
}

main "$@"
`;
}

function buildUpdateHashesScript(config: ArgoSbxConfig): string {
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
  return `name: Verify Private ArgoSBX Repo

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
          shellcheck --severity=warning argosbx.sh scripts/update-upstream-hashes.sh

      - name: Validate JSON configs
        run: |
          jq empty xray/config.json
          jq empty sing-box/config.json

      - name: Verify SHA-256 manifest
        run: |
          sha256sum -c manifest.sha256

      - name: Reject insecure TLS flags in scripts
        run: |
          if grep -rnE '(--no-check-certificate|curl[[:space:]]+-[a-zA-Z]*k|http://([^1]|1[^2]))' argosbx.sh scripts/; then
            echo "发现不安全的 TLS 参数或明文 HTTP 下载，请修正。"
            exit 1
          fi
`;
}

function buildReadme(config: ArgoSbxConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = config.commandAlias.trim() || 'asbx';

  const enabledList = [
    config.vlpt.enabled && `VLESS-TCP-Reality (\`${config.vlpt.port}\`)`,
    config.xhpt.enabled && `VLESS-XHTTP-Reality (\`${config.xhpt.port}\`)`,
    config.vxpt.enabled && `VLESS-XHTTP (\`${config.vxpt.port}\`)`,
    config.vwpt.enabled && `VLESS-WS (\`${config.vwpt.port}\`)`,
    config.vmpt.enabled && `VMess-WS (\`${config.vmpt.port}\`)`,
    config.hypt.enabled && `Hysteria2 (\`${config.hypt.port}\`)`,
    config.tupt.enabled && `TUIC v5 (\`${config.tupt.port}\`)`,
    config.anpt.enabled && `AnyTLS (\`${config.anpt.port}\`)`,
    config.sspt.enabled && `Shadowsocks-2022 (\`${config.sspt.port}\`)`,
    config.sopt.enabled && `SOCKS5 (\`127.0.0.1:${config.sopt.port}\`)`,
  ].filter(Boolean);

  return `# Private ArgoSBX — 完全自控多协议代理工具包

本仓库复刻 \`argosbx\` 的核心能力（**Xray-core + sing-box + Cloudflare Argo + 可选 WARP 出站 + 本地订阅**），但所有脚本、配置模板、更新源与校验清单均完全由你自己的私有仓库掌控，零第三方作者域名依赖。

## 当前已启用协议

${enabledList.length > 0 ? enabledList.map((x) => `- ${x}`).join('\n') : '- 暂未启用任何入站协议'}
- Cloudflare Argo：\`${config.argoMode}\`（回源 \`${config.argoTarget}\` · 传输 \`${config.argoProtocol}\`）
- WARP 分流：\`${config.warpMode}\`

## 官方锁定版本

- Xray-core：\`${config.xrayVersion}\`
- sing-box：\`${config.singboxVersion}\`
- cloudflared：\`${config.cloudflaredVersion}\`
- wgcf：\`${config.wgcfVersion}\`

## 部署方式一：VPS 直接运行（先校验 SHA-256）

\`\`\`bash
mkdir -p ~/private-argosbx && cd ~/private-argosbx
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o argosbx.sh "${rawBase}/argosbx.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o manifest.sha256 "${rawBase}/manifest.sha256"

grep '  argosbx\\.sh$' manifest.sha256 | sha256sum -c -
chmod +x argosbx.sh
# 非交互安装（可按需传入环境变量覆盖，例如 agk="你的隧道Token"）
sudo bash argosbx.sh install
# 安装后可用快捷命令管理：
sudo ${alias}
\`\`\`

## 部署方式二：Docker Compose

\`\`\`bash
cp env.example .env
# 编辑 .env 填入你的隧道 Token（如有），随后启动：
docker compose --env-file .env up -d
\`\`\`

## 校验与自动化审计

仓库内置 \`.github/workflows/verify.yml\`，每次推送自动运行 \`shellcheck\`、\`jq\` JSON 校验、\`sha256sum -c manifest.sha256\` 与弱 TLS 参数禁令扫描。
`;
}

function buildManifest(files: GeneratedFile[], config: ArgoSbxConfig): string {
  const header = [
    '# Private ArgoSBX Integrity Manifest (SHA-256)',
    `# Repository: ${config.repoUrl.trim()} (${config.repoBranch.trim()})`,
    `# Xray: ${config.xrayVersion} | sing-box: ${config.singboxVersion} | cloudflared: ${config.cloudflaredVersion} | wgcf: ${config.wgcfVersion}`,
    '',
  ];
  return [...header, ...files.map((f) => `${f.sha256}  ${f.path}`)].join('\n');
}

export function generateAllFiles(config: ArgoSbxConfig): GeneratedFile[] {
  const sub = buildSubLinks(config);

  const coreFiles: GeneratedFile[] = [
    makeFile(
      'argosbx.sh',
      'argosbx.sh',
      '核心脚本',
      'bash',
      '完全自控的主部署脚本：三核下载校验、本地生成密钥、systemd 管理、Argo 与端口跳跃。',
      buildArgoSbxScript(config),
    ),
    makeFile(
      'scripts/update-upstream-hashes.sh',
      'update-upstream-hashes.sh',
      '核心脚本',
      'bash',
      '在可信本地计算官方 Xray / sing-box / cloudflared / wgcf 的真实 SHA-256。',
      buildUpdateHashesScript(config),
    ),
    makeFile(
      'xray/config.json',
      'xray/config.json',
      '内核与隧道配置',
      'json',
      'Xray-core 完整配置：VLESS Reality / XHTTP / WS 与可选 WARP 分流。',
      buildXrayConfig(config),
    ),
    makeFile(
      'sing-box/config.json',
      'sing-box/config.json',
      '内核与隧道配置',
      'json',
      'sing-box 1.13 完整配置：VMess-WS / Hysteria2 / TUIC / AnyTLS / SS-2022 / SOCKS5。',
      buildSingboxConfig(config),
    ),
    makeFile(
      'cloudflared/config.yml',
      'cloudflared/config.yml',
      '内核与隧道配置',
      'yaml',
      `Cloudflare Argo 隧道配置（当前模式：${config.argoMode}，目标：${config.argoTarget}）。`,
      buildCloudflaredConfig(config),
    ),
    makeFile(
      'wgcf-profile.conf',
      'wgcf-profile.conf',
      '内核与隧道配置',
      'ini',
      '可选 WARP WireGuard 配置文件模板，供本地 wgcf 注册后替换密钥。',
      buildWgcfProfile(config),
    ),
    makeFile(
      'env.example',
      'env.example',
      '容器与订阅',
      'ini',
      '兼容 argosbx 风格的非交互环境变量模板（复制为 .env 使用）。',
      buildEnvExample(config),
    ),
    makeFile(
      'docker-compose.yml',
      'docker-compose.yml',
      '容器与订阅',
      'yaml',
      '使用官方 ghcr.io 镜像与 cloudflare/cloudflared 的只读加固 Compose 编排。',
      buildDockerCompose(config),
    ),
    makeFile(
      'Dockerfile',
      'Dockerfile',
      '容器与订阅',
      'dockerfile',
      '可选自建 Alpine 镜像，仅拉取官方 Release 固定版本二进制。',
      buildDockerfile(config),
    ),
    makeFile(
      'sub-links.txt',
      'sub-links.txt',
      '容器与订阅',
      'text',
      '根据当前启用协议自动生成的客户端 URI 模板与 Base64 订阅预览。',
      sub.plain,
    ),
    makeFile(
      '.github/workflows/verify.yml',
      'verify.yml',
      '完整性与审计',
      'yaml',
      'GitHub Actions 自动门禁：ShellCheck、JSON 校验、哈希核验与安全扫描。',
      buildGithubWorkflow(),
    ),
    makeFile(
      'README.md',
      'README.md',
      '文档',
      'markdown',
      '私有化部署、Docker Compose 启动与脱离第三方脚本的中文说明。',
      buildReadme(config),
    ),
  ];

  const manifestFile = makeFile(
    'manifest.sha256',
    'manifest.sha256',
    '完整性与审计',
    'text',
    '本包全部 12 个文件的真实 SHA-256 摘要，部署前强制校验防篡改。',
    buildManifest(coreFiles, config),
  );

  return [...coreFiles, manifestFile];
}
