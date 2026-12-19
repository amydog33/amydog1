import type { GeneratedFile, WarpConfig } from '../types/warp';
import {
  clientIdToReserved,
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

function resolveKey(config: WarpConfig): string {
  return config.privateKey.trim() || '<YOUR_PRIVATE_KEY>';
}

function resolveReserved(config: WarpConfig): [number, number, number] {
  const res = clientIdToReserved(config.clientId);
  return res.ok ? res.bytes : [0, 0, 0];
}

function formatEndpointHostPort(endpoint: string): { host: string; port: number } {
  const trimmed = endpoint.trim();
  const idx = trimmed.lastIndexOf(':');
  if (idx === -1) return { host: trimmed, port: 2408 };
  const host = trimmed.slice(0, idx).replace(/^\[/, '').replace(/\]$/, '');
  const port = Number(trimmed.slice(idx + 1)) || 2408;
  return { host, port };
}

function buildWgcfProfile(config: WarpConfig): string {
  const key = resolveKey(config);
  const allowedIps =
    config.backendMode === 'wgcf-v4'
      ? '0.0.0.0/0'
      : config.backendMode === 'wgcf-v6'
        ? '::/0'
        : '0.0.0.0/0, ::/0';

  const addresses = [config.wgIpv4.trim(), config.wgIpv6.trim()].filter(Boolean).join(', ');
  const policyLines =
    config.routingMode === 'policy-safe'
      ? [
          'Table = 51820',
          '# 策略路由：确保入站 SSH 与原公网回包不经过 WARP，避免 VPS 失联',
          `PostUp = ip -4 route add default dev ${config.interfaceName} table 51820 2>/dev/null || true`,
          `PostUp = ip -6 route add default dev ${config.interfaceName} table 51820 2>/dev/null || true`,
          `PostUp = ip -4 rule add fwmark 51820 table 51820 pref 32000 2>/dev/null || true`,
          `PostUp = ip -6 rule add fwmark 51820 table 51820 pref 32000 2>/dev/null || true`,
          `PostDown = ip -4 rule del fwmark 51820 table 51820 pref 32000 2>/dev/null || true`,
          `PostDown = ip -6 rule del fwmark 51820 table 51820 pref 32000 2>/dev/null || true`,
          `PostDown = ip -4 route del default dev ${config.interfaceName} table 51820 2>/dev/null || true`,
          `PostDown = ip -6 route del default dev ${config.interfaceName} table 51820 2>/dev/null || true`,
        ].join('\n')
      : '# 注意：global-table 会接管默认路由，请提前确认本地 IPv4/IPv6 例外规则';

  return `[Interface]
# 请在自己的 VPS 上本地执行 wgcf register && wgcf generate 替换下方密钥与地址
PrivateKey = ${key}
Address = ${addresses || '172.16.0.2/32'}
DNS = ${config.dnsServers.trim() || '1.1.1.1'}
MTU = ${config.mtu}
${policyLines}

[Peer]
PublicKey = ${config.peerPublicKey.trim()}
AllowedIPs = ${allowedIps}
Endpoint = ${config.endpoint.trim()}
PersistentKeepalive = ${config.keepalive}
`;
}

function buildWireproxyConfig(config: WarpConfig): string {
  const key = resolveKey(config);
  const ipv4Only = config.wgIpv4.trim();
  const ipv6Only = config.wgIpv6.trim();
  const addrLines = [ipv4Only, ipv6Only].filter(Boolean).map((a) => `Address = ${a}`).join('\n');

  const authBlock: string[] = [];
  if (config.proxyUsername.trim() && config.proxyPassword.trim()) {
    authBlock.push(`Username = ${config.proxyUsername.trim()}`);
    authBlock.push(`Password = ${config.proxyPassword.trim()}`);
  } else {
    authBlock.push('# 如需认证可取消注释：');
    authBlock.push('# Username = your_user');
    authBlock.push('# Password = your_strong_password');
  }

  const httpSection = config.enableHttpProxy
    ? `\n[http]
BindAddress = ${config.socksBindHost.trim()}:${config.httpPort}
${authBlock.join('\n')}
`
    : '';

  return `# wireproxy 本地用户态代理配置（默认仅监听 ${config.socksBindHost.trim()}，不改写系统路由表）
[Interface]
PrivateKey = ${key}
${addrLines || 'Address = 172.16.0.2/32'}
DNS = ${config.dnsServers.trim() || '1.1.1.1'}
MTU = ${config.mtu}

[Peer]
PublicKey = ${config.peerPublicKey.trim()}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = ${config.endpoint.trim()}
PersistentKeepalive = ${config.keepalive}

[Socks5]
BindAddress = ${config.socksBindHost.trim()}:${config.socksPort}
${authBlock.join('\n')}
${httpSection}`;
}

function buildXrayOutbound(config: WarpConfig): string {
  const key = resolveKey(config);
  const reserved = resolveReserved(config);
  const addresses = [config.wgIpv4.trim(), config.wgIpv6.trim()].filter(Boolean);

  const doc = {
    outbounds: [
      {
        tag: config.outboundTag.trim() || 'warp-out',
        protocol: 'wireguard',
        settings: {
          secretKey: key,
          address: addresses,
          peers: [
            {
              publicKey: config.peerPublicKey.trim(),
              allowedIPs: ['0.0.0.0/0', '::/0'],
              endpoint: config.endpoint.trim(),
              keepAlive: config.keepalive,
            },
          ],
          reserved,
          mtu: config.mtu,
          noKernelTun: true,
        },
      },
    ],
    routing: {
      domainStrategy: 'IPIfNonMatch',
      rules: [
        {
          type: 'field',
          outboundTag: config.outboundTag.trim() || 'warp-out',
          domain: [
            'geosite:openai',
            'geosite:netflix',
          ],
        },
      ],
    },
  };

  return JSON.stringify(doc, null, 2);
}

function buildSingboxOutbound(config: WarpConfig): string {
  const key = resolveKey(config);
  const reserved = resolveReserved(config);
  const addresses = [config.wgIpv4.trim(), config.wgIpv6.trim()].filter(Boolean);
  const { host, port } = formatEndpointHostPort(config.endpoint);
  const tag = config.outboundTag.trim() || 'warp-out';

  if (config.singboxSchema === 'endpoint-1.11') {
    const doc = {
      endpoints: [
        {
          type: 'wireguard',
          tag,
          system: false,
          address: addresses,
          private_key: key,
          mtu: config.mtu,
          peers: [
            {
              address: host,
              port,
              public_key: config.peerPublicKey.trim(),
              allowed_ips: ['0.0.0.0/0', '::/0'],
              reserved,
              persistent_keepalive_interval: config.keepalive,
            },
          ],
        },
      ],
      route: {
        rules: [
          {
            rule_set: ['geosite-openai', 'geosite-netflix'],
            outbound: tag,
          },
        ],
      },
    };
    return JSON.stringify(doc, null, 2);
  }

  const legacyDoc = {
    outbounds: [
      {
        type: 'wireguard',
        tag,
        server: host,
        server_port: port,
        local_address: addresses,
        private_key: key,
        peer_public_key: config.peerPublicKey.trim(),
        reserved,
        mtu: config.mtu,
      },
    ],
  };
  return JSON.stringify(legacyDoc, null, 2);
}

function buildWarpScript(config: WarpConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const wgcfVerNoV = config.wgcfVersion.trim().replace(/^v/, '');
  const wireproxyVerNoV = config.wireproxyVersion.trim().replace(/^v/, '');
  const alias = config.commandAlias.trim() || 'pwarp';
  const iface = config.interfaceName.trim() || 'warp0';

  return `#!/usr/bin/env bash
# Private WARP Manager - 完全自控的 Cloudflare WARP 管理脚本
# 仓库源: ${config.repoUrl.trim()}
# 分支/标签: ${config.repoBranch.trim()}
# 设计原则：严格 TLS 校验、固定上游版本、SHA-256 校验、零第三方作者域名

set -euo pipefail
IFS=$'\\n\\t'

# ---------- 用户自控配置区 ----------
readonly REPO_URL="${config.repoUrl.trim()}"
readonly REPO_RAW_BASE="${rawBase}"
readonly CMD_ALIAS="${alias}"
readonly WG_IFACE="${iface}"
readonly WGCF_VERSION="${config.wgcfVersion.trim()}"
readonly WGCF_VER_NUM="${wgcfVerNoV}"
readonly WIREPROXY_VERSION="${config.wireproxyVersion.trim()}"
readonly WIREPROXY_VER_NUM="${wireproxyVerNoV}"
readonly DEFAULT_ENDPOINT="${config.endpoint.trim()}"
readonly DEFAULT_MTU="${config.mtu}"
readonly DEFAULT_KEEPALIVE="${config.keepalive}"
readonly DEFAULT_DNS="${config.dnsServers.trim()}"
readonly SOCKS_BIND="${config.socksBindHost.trim()}:${config.socksPort}"
readonly HTTP_BIND="${config.socksBindHost.trim()}:${config.httpPort}"
readonly ENABLE_HTTP_PROXY="${config.enableHttpProxy ? '1' : '0'}"
readonly DEFAULT_BACKEND="${config.backendMode}"
readonly ROUTING_MODE="${config.routingMode}"

readonly APP_DIR="/etc/private-warp"
readonly BIN_DIR="/usr/local/bin"
readonly HASH_FILE="\${APP_DIR}/upstream-hashes.env"

# ---------- 输出辅助 ----------
c_info()  { printf '[INFO] %s\\n' "$*"; }
c_ok()    { printf '[OK]   %s\\n' "$*"; }
c_warn()  { printf '[WARN] %s\\n' "$*" >&2; }
c_err()   { printf '[ERR]  %s\\n' "$*" >&2; exit 1; }

require_root() {
  if [[ "\${EUID:-$(id -u)}" -ne 0 ]]; then
    c_err "请使用 root 或 sudo 运行此脚本。"
  fi
}

detect_arch() {
  local raw_arch
  raw_arch="$(uname -m)"
  case "\${raw_arch}" in
    x86_64|amd64) echo "amd64" ;;
    aarch64|arm64) echo "arm64" ;;
    armv7l) echo "armv7" ;;
    *) c_err "暂不支持的 CPU 架构: \${raw_arch}" ;;
  esac
}

# 严格 TLS 下载，严禁关闭证书校验或降级明文 HTTP
secure_fetch() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl --fail --silent --show-error --location \\
      --proto '=https' --tlsv1.2 \\
      --connect-timeout 15 --max-time 120 \\
      --output "\${dest}" "\${url}"
  elif command -v wget >/dev/null 2>&1; then
    wget --quiet --https-only --secure-protocol=TLSv1_2 \\
      --timeout=30 --output-document="\${dest}" "\${url}"
  else
    c_err "未找到 curl 或 wget，请先安装其中之一。"
  fi
}

verify_sha256() {
  local file="$1"
  local expected="$2"
  if [[ -z "\${expected}" || "\${expected}" == "TODO_"* ]]; then
    c_warn "未在 \${HASH_FILE} 中配置固定 SHA-256，跳过硬阻断校验。"
    c_warn "建议运行 scripts/update-upstream-hashes.sh 并提交到你的私有仓库。"
    return 0
  fi
  local actual
  actual="$(sha256sum "\${file}" | awk '{print $1}')"
  if [[ "\${actual}" != "\${expected}" ]]; then
    rm -f "\${file}"
    c_err "SHA-256 校验失败！文件已删除。期望: \${expected}，实际: \${actual}"
  fi
  c_ok "SHA-256 校验通过: \${actual:0:16}..."
}

load_pinned_hashes() {
  if [[ -f "\${HASH_FILE}" ]]; then
    # shellcheck source=/dev/null
    source "\${HASH_FILE}"
  fi
}

install_base_deps() {
  c_info "检查并安装基础依赖..."
  if command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \\
      curl ca-certificates iproute2 wireguard-tools jq tar gzip python3
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y curl ca-certificates iproute wireguard-tools jq tar gzip python3
  elif command -v yum >/dev/null 2>&1; then
    yum install -y curl ca-certificates iproute wireguard-tools jq tar gzip python3
  elif command -v apk >/dev/null 2>&1; then
    apk add --no-cache curl ca-certificates iproute2 wireguard-tools jq tar gzip python3
  else
    c_warn "未识别包管理器，请手动确保已安装 curl、iproute2、wireguard-tools、jq、python3。"
  fi
}

install_wgcf() {
  local arch url tmp expected
  arch="$(detect_arch)"
  load_pinned_hashes
  mkdir -p "\${APP_DIR}"
  url="https://github.com/ViRb3/wgcf/releases/download/\${WGCF_VERSION}/wgcf_\${WGCF_VER_NUM}_linux_\${arch}"
  tmp="$(mktemp)"
  c_info "正在从官方 GitHub Release 下载 wgcf \${WGCF_VERSION} (\${arch})..."
  secure_fetch "\${url}" "\${tmp}"

  local var_name="WGCF_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tmp}" "\${expected}"

  install -m 0755 "\${tmp}" "\${BIN_DIR}/wgcf"
  rm -f "\${tmp}"
  c_ok "已安装 wgcf: $("\${BIN_DIR}/wgcf" --version 2>/dev/null || echo "\${WGCF_VERSION}")"
}

install_wireproxy() {
  local arch url tmpdir tarfile expected
  arch="$(detect_arch)"
  load_pinned_hashes
  mkdir -p "\${APP_DIR}"
  url="https://github.com/windtf/wireproxy/releases/download/\${WIREPROXY_VERSION}/wireproxy_linux_\${arch}.tar.gz"
  tmpdir="$(mktemp -d)"
  tarfile="\${tmpdir}/wireproxy.tar.gz"
  c_info "正在从官方 GitHub Release 下载 wireproxy \${WIREPROXY_VERSION} (\${arch})..."
  secure_fetch "\${url}" "\${tarfile}"

  local var_name="WIREPROXY_SHA256_\${arch}"
  expected="\${!var_name:-}"
  verify_sha256 "\${tarfile}" "\${expected}"

  tar -xzf "\${tarfile}" -C "\${tmpdir}"
  install -m 0755 "\${tmpdir}/wireproxy" "\${BIN_DIR}/wireproxy"
  rm -rf "\${tmpdir}"
  c_ok "已安装 wireproxy: \${WIREPROXY_VERSION}"
}

register_warp_account() {
  mkdir -p "\${APP_DIR}"
  cd "\${APP_DIR}"
  if [[ -f "\${APP_DIR}/wgcf-account.toml" ]]; then
    c_warn "已存在 \${APP_DIR}/wgcf-account.toml。如需重新注册，请先手动备份并删除该文件。"
    return 0
  fi
  command -v wgcf >/dev/null 2>&1 || install_wgcf
  c_info "直接向 Cloudflare 官方 API 注册独立 WARP 账号（不经任何第三方中转）..."
  wgcf register --accept-tos
  chmod 600 "\${APP_DIR}/wgcf-account.toml"
  wgcf generate
  chmod 600 "\${APP_DIR}/wgcf-profile.conf"
  c_ok "已生成独立账户与配置：\${APP_DIR}/wgcf-profile.conf"
}

apply_warp_license() {
  read -r -p "请输入你的 Cloudflare WARP+ License Key: " license_key
  [[ -n "\${license_key}" ]] || c_err "License Key 不能为空。"
  [[ -f "\${APP_DIR}/wgcf-account.toml" ]] || c_err "请先执行账号注册。"
  cd "\${APP_DIR}"
  WGCF_LICENSE_KEY="\${license_key}" wgcf update
  wgcf generate
  chmod 600 "\${APP_DIR}/wgcf-profile.conf"
  c_ok "已更新为你的私有 WARP+ 许可并重新生成配置文件。"
}

extract_wg_field() {
  local field="$1"
  local file="\${APP_DIR}/wgcf-profile.conf"
  [[ -f "\${file}" ]] || c_err "未找到 \${file}，请先注册或导入配置。"
  awk -F'=' -v key="\${field}" '
    {
      lhs = $1
      gsub(/^[ \\t]+|[ \\t]+$/, "", lhs)
      if (lhs == key) {
        val = substr($0, index($0, "=") + 1)
        gsub(/^[ \\t]+|[ \\t]+$/, "", val)
        print val
      }
    }
  ' "\${file}"
}

write_wireproxy_service() {
  [[ -f "\${APP_DIR}/wgcf-profile.conf" ]] || register_warp_account
  local priv_key peer_pub addr_v4 addr_v6 http_block=""
  priv_key="$(extract_wg_field PrivateKey)"
  peer_pub="$(extract_wg_field PublicKey)"
  addr_v4="$(extract_wg_field Address | tr ',' '\\n' | tr -d ' ' | grep -E '^[0-9.]+/' | head -n1 || true)"
  addr_v6="$(extract_wg_field Address | tr ',' '\\n' | tr -d ' ' | grep -E ':' | head -n1 || true)"

  if [[ "\${ENABLE_HTTP_PROXY}" == "1" ]]; then
    http_block="
[http]
BindAddress = \${HTTP_BIND}"
  fi

  cat > "\${APP_DIR}/wireproxy.conf" <<EOF
[Interface]
PrivateKey = \${priv_key}
\${addr_v4:+Address = \${addr_v4}}
\${addr_v6:+Address = \${addr_v6}}
DNS = \${DEFAULT_DNS}
MTU = \${DEFAULT_MTU}

[Peer]
PublicKey = \${peer_pub}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = \${DEFAULT_ENDPOINT}
PersistentKeepalive = \${DEFAULT_KEEPALIVE}

[Socks5]
BindAddress = \${SOCKS_BIND}
\${http_block}
EOF
  chmod 600 "\${APP_DIR}/wireproxy.conf"

  if command -v systemctl >/dev/null 2>&1; then
    cat > /etc/systemd/system/private-warp-wireproxy.service <<EOF
[Unit]
Description=Private WARP WireProxy Local Proxy
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=\${BIN_DIR}/wireproxy -c \${APP_DIR}/wireproxy.conf
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadOnlyPaths=\${APP_DIR}

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload
    systemctl enable --now private-warp-wireproxy.service
    c_ok "wireproxy 已启动并监听 SOCKS5: \${SOCKS_BIND}"
  else
    c_warn "未检测到 systemd，请手动运行: \${BIN_DIR}/wireproxy -c \${APP_DIR}/wireproxy.conf"
  fi
}

setup_wg_interface() {
  local mode="\${1:-\${DEFAULT_BACKEND}}"
  [[ -f "\${APP_DIR}/wgcf-profile.conf" ]] || register_warp_account
  local priv_key peer_pub addr_all allowed_ips policy_block=""
  priv_key="$(extract_wg_field PrivateKey)"
  peer_pub="$(extract_wg_field PublicKey)"
  addr_all="$(extract_wg_field Address | tr '\\n' ',' | sed 's/,$//')"

  case "\${mode}" in
    wgcf-v4) allowed_ips="0.0.0.0/0" ;;
    wgcf-v6) allowed_ips="::/0" ;;
    *) allowed_ips="0.0.0.0/0, ::/0" ;;
  esac

  if [[ "\${ROUTING_MODE}" == "policy-safe" ]]; then
    policy_block="Table = 51820
PostUp = ip -4 route add default dev \${WG_IFACE} table 51820 2>/dev/null || true
PostUp = ip -6 route add default dev \${WG_IFACE} table 51820 2>/dev/null || true
PostUp = ip -4 rule add fwmark 51820 table 51820 pref 32000 2>/dev/null || true
PostUp = ip -6 rule add fwmark 51820 table 51820 pref 32000 2>/dev/null || true
PostDown = ip -4 rule del fwmark 51820 table 51820 pref 32000 2>/dev/null || true
PostDown = ip -6 rule del fwmark 51820 table 51820 pref 32000 2>/dev/null || true"
  fi

  mkdir -p /etc/wireguard
  cat > "/etc/wireguard/\${WG_IFACE}.conf" <<EOF
[Interface]
PrivateKey = \${priv_key}
Address = \${addr_all}
DNS = \${DEFAULT_DNS}
MTU = \${DEFAULT_MTU}
\${policy_block}

[Peer]
PublicKey = \${peer_pub}
AllowedIPs = \${allowed_ips}
Endpoint = \${DEFAULT_ENDPOINT}
PersistentKeepalive = \${DEFAULT_KEEPALIVE}
EOF
  chmod 600 "/etc/wireguard/\${WG_IFACE}.conf"

  if command -v systemctl >/dev/null 2>&1; then
    systemctl enable --now "wg-quick@\${WG_IFACE}"
  else
    wg-quick up "\${WG_IFACE}"
  fi
  c_ok "WireGuard 接口 \${WG_IFACE} 已启动（模式: \${mode}，路由: \${ROUTING_MODE}）。"
}

switch_stack_priority() {
  local target="$1"
  local gai="/etc/gai.conf"
  touch "\${gai}"
  sed -i '/^# private-warp-priority$/,/^# end-private-warp-priority$/d' "\${gai}"
  if [[ "\${target}" == "ipv4" ]]; then
    cat >> "\${gai}" <<EOF
# private-warp-priority
precedence ::ffff:0:0/96  100
# end-private-warp-priority
EOF
    c_ok "已设置 IPv4 优先出站。"
  elif [[ "\${target}" == "ipv6" ]]; then
    cat >> "\${gai}" <<EOF
# private-warp-priority
precedence ::/0  100
# end-private-warp-priority
EOF
    c_ok "已设置 IPv6 优先出站。"
  else
    c_ok "已恢复系统默认 IPv4/IPv6 优先级。"
  fi
}

export_reserved_and_json() {
  [[ -f "\${APP_DIR}/wgcf-account.toml" ]] || c_err "未找到 \${APP_DIR}/wgcf-account.toml，请先注册。"
  local priv_key peer_pub addr_v4 addr_v6 client_id reserved_json
  priv_key="$(extract_wg_field PrivateKey)"
  peer_pub="$(extract_wg_field PublicKey)"
  addr_v4="$(extract_wg_field Address | tr ',' '\\n' | tr -d ' ' | grep -E '^[0-9.]+/' | head -n1 || true)"
  addr_v6="$(extract_wg_field Address | tr ',' '\\n' | tr -d ' ' | grep -E ':' | head -n1 || true)"
  client_id="$(grep -E '^device_id|^client_id' "\${APP_DIR}/wgcf-account.toml" | head -n1 || true)"
  c_info "检测到本地账户信息（仅本地输出，绝不上传）：\${client_id:-无 client_id 字段}"

  reserved_json="[0, 0, 0]"
  if [[ -f "\${APP_DIR}/wgcf-account.toml" ]]; then
    read -r -p "如你有 Cloudflare API 返回的 Base64 client_id 可直接输入（留空填 0,0,0）: " user_cid
    if [[ -n "\${user_cid}" ]]; then
      reserved_json="$(python3 -c "import base64,json,sys; b=base64.b64decode(sys.argv[1]); print(json.dumps(list(b[:3])))" "\${user_cid}" 2>/dev/null || echo "[0, 0, 0]")"
    fi
  fi

  cat > "\${APP_DIR}/xray-warp-outbound.json" <<EOF
{
  "tag": "${config.outboundTag.trim() || 'warp-out'}",
  "protocol": "wireguard",
  "settings": {
    "secretKey": "\${priv_key}",
    "address": ["\${addr_v4:-172.16.0.2/32}"\${addr_v6:+, "\${addr_v6}"}],
    "peers": [
      {
        "publicKey": "\${peer_pub}",
        "allowedIPs": ["0.0.0.0/0", "::/0"],
        "endpoint": "\${DEFAULT_ENDPOINT}",
        "keepAlive": \${DEFAULT_KEEPALIVE}
      }
    ],
    "reserved": \${reserved_json},
    "mtu": \${DEFAULT_MTU},
    "noKernelTun": true
  }
}
EOF
  chmod 600 "\${APP_DIR}/xray-warp-outbound.json"
  c_ok "已导出 Xray 配置: \${APP_DIR}/xray-warp-outbound.json"
}

check_status() {
  echo "----------------------------------------"
  echo "Private WARP 状态检查"
  echo "----------------------------------------"
  if command -v systemctl >/dev/null 2>&1; then
    systemctl is-active --quiet private-warp-wireproxy.service && echo "wireproxy 服务: 运行中 (\${SOCKS_BIND})" || echo "wireproxy 服务: 未运行"
    systemctl is-active --quiet "wg-quick@\${WG_IFACE}" && echo "WireGuard 接口 \${WG_IFACE}: 运行中" || echo "WireGuard 接口 \${WG_IFACE}: 未运行"
  fi
  echo "直接出口 trace:"
  curl --fail --silent --max-time 6 https://www.cloudflare.com/cdn-cgi/trace | grep -E '^(ip|loc|warp|colo)=' || echo "  无法连接 Cloudflare trace"
  if ss -lnt 2>/dev/null | grep -q ":\${SOCKS_BIND##*:} "; then
    echo "通过 SOCKS5 (\${SOCKS_BIND}) 出口 trace:"
    curl --fail --silent --max-time 8 --socks5-hostname "\${SOCKS_BIND}" https://www.cloudflare.com/cdn-cgi/trace | grep -E '^(ip|loc|warp|colo)=' || echo "  SOCKS5 暂不可用"
  fi
  echo "----------------------------------------"
}

self_update_from_private_repo() {
  c_info "从你自控的私有仓库拉取脚本并校验 SHA-256..."
  local tmp_manifest tmp_script expected
  tmp_manifest="$(mktemp)"
  tmp_script="$(mktemp)"
  secure_fetch "\${REPO_RAW_BASE}/manifest.sha256" "\${tmp_manifest}"
  secure_fetch "\${REPO_RAW_BASE}/warp.sh" "\${tmp_script}"

  expected="$(grep -E '  warp\\.sh$' "\${tmp_manifest}" | awk '{print $1}' | head -n1 || true)"
  [[ -n "\${expected}" ]] || c_err "manifest.sha256 中未找到 warp.sh 校验值，已取消更新。"
  verify_sha256 "\${tmp_script}" "\${expected}"

  install -m 0755 "\${tmp_script}" "\${BIN_DIR}/\${CMD_ALIAS}"
  rm -f "\${tmp_manifest}" "\${tmp_script}"
  c_ok "已更新自控脚本到 \${BIN_DIR}/\${CMD_ALIAS}"
}

uninstall_all() {
  read -r -p "确认停止服务并移除 private-warp 配置？输入 yes 确认: " confirm
  [[ "\${confirm}" == "yes" ]] || { c_info "已取消卸载。"; return 0; }
  if command -v systemctl >/dev/null 2>&1; then
    systemctl disable --now private-warp-wireproxy.service 2>/dev/null || true
    rm -f /etc/systemd/system/private-warp-wireproxy.service
    systemctl disable --now "wg-quick@\${WG_IFACE}" 2>/dev/null || true
    systemctl daemon-reload
  else
    wg-quick down "\${WG_IFACE}" 2>/dev/null || true
  fi
  rm -f "/etc/wireguard/\${WG_IFACE}.conf"
  rm -rf "\${APP_DIR}"
  rm -f "\${BIN_DIR}/\${CMD_ALIAS}"
  c_ok "已安全清理全部服务与配置。"
}

install_shortcut() {
  if [[ -f "$0" && "$0" != "\${BIN_DIR}/\${CMD_ALIAS}" ]]; then
    install -m 0755 "$0" "\${BIN_DIR}/\${CMD_ALIAS}"
  fi
}

show_menu() {
  cat <<EOF
========================================
  Private WARP 管理工具 (\${CMD_ALIAS})
  自控仓库: \${REPO_URL}
========================================
  1) 安装依赖 + wgcf + wireproxy（固定版本）
  2) 向 Cloudflare 官方 API 注册独立 WARP 账号
  3) 部署 wireproxy 本地 SOCKS5 代理（推荐，不改路由）
  4) 部署 WireGuard 接口（\${WG_IFACE} - 双栈）
  5) 部署 WireGuard 接口（仅 IPv4 / 仅 IPv6）
  6) 升级/绑定自己的 WARP+ License Key
  7) 导出 Xray WireGuard 出站 JSON（本地生成）
  8) 切换系统 IPv4 / IPv6 出站优先级
  9) 查看当前运行状态与 Cloudflare Trace
 10) 从私有仓库校验 SHA-256 并自更新
 11) 安全卸载并恢复
  0) 退出
========================================
EOF
}

main() {
  require_root
  install_shortcut
  while true; do
    show_menu
    read -r -p "请选择操作 [0-11]: " choice
    case "\${choice}" in
      1) install_base_deps; install_wgcf; install_wireproxy ;;
      2) register_warp_account ;;
      3) command -v wireproxy >/dev/null 2>&1 || install_wireproxy; write_wireproxy_service ;;
      4) command -v wgcf >/dev/null 2>&1 || install_wgcf; setup_wg_interface "wgcf-dual" ;;
      5)
        read -r -p "输入模式 (v4 / v6): " sub
        if [[ "\${sub}" == "v4" ]]; then setup_wg_interface "wgcf-v4"; else setup_wg_interface "wgcf-v6"; fi
        ;;
      6) apply_warp_license ;;
      7) export_reserved_and_json ;;
      8)
        read -r -p "选择优先级 (ipv4 / ipv6 / keep): " prio
        switch_stack_priority "\${prio}"
        ;;
      9) check_status ;;
      10) self_update_from_private_repo ;;
      11) uninstall_all; exit 0 ;;
      0) exit 0 ;;
      *) c_warn "无效选项，请输入 0-11。" ;;
    esac
    echo
  done
}

main "$@"
`;
}

function buildUpdateHashesScript(config: WarpConfig): string {
  const wgcfVer = config.wgcfVersion.trim();
  const wgcfNum = wgcfVer.replace(/^v/, '');
  const wpVer = config.wireproxyVersion.trim();

  return `#!/usr/bin/env bash
# 在你可信的本地机器上运行此脚本，获取官方 Release 的真实 SHA-256 并写入 upstream-hashes.env
set -euo pipefail

WGCF_VERSION="${wgcfVer}"
WGCF_VER_NUM="${wgcfNum}"
WIREPROXY_VERSION="${wpVer}"
OUT_FILE="upstream-hashes.env"

calc_remote_sha() {
  local url="$1"
  curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "\${url}" \\
    | sha256sum | awk '{print $1}'
}

echo "# 由 scripts/update-upstream-hashes.sh 生成，请审查后提交到私有仓库" > "\${OUT_FILE}"
for arch in amd64 arm64; do
  wgcf_url="https://github.com/ViRb3/wgcf/releases/download/\${WGCF_VERSION}/wgcf_\${WGCF_VER_NUM}_linux_\${arch}"
  wp_url="https://github.com/windtf/wireproxy/releases/download/\${WIREPROXY_VERSION}/wireproxy_linux_\${arch}.tar.gz"
  echo "WGCF_SHA256_\${arch}=$(calc_remote_sha "\${wgcf_url}")" >> "\${OUT_FILE}"
  echo "WIREPROXY_SHA256_\${arch}=$(calc_remote_sha "\${wp_url}")" >> "\${OUT_FILE}"
done

echo "已写入 \${OUT_FILE}，请核对官方 Release 校验值后再推送。"
`;
}

function buildGithubWorkflow(): string {
  return `name: Verify Private WARP Repo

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
          shellcheck --severity=warning warp.sh scripts/update-upstream-hashes.sh

      - name: Validate JSON configs
        run: |
          jq empty xray-warp-outbound.json
          jq empty singbox-warp-outbound.json

      - name: Verify SHA-256 manifest
        run: |
          sha256sum -c manifest.sha256

      - name: Reject insecure TLS flags and external script mirrors
        run: |
          if grep -rnE '(--no-check-certificate|curl[[:space:]]+-[a-zA-Z]*k|http://)' warp.sh scripts/; then
            echo "发现不安全的 TLS 或明文 HTTP 下载参数，请修正后再合并。"
            exit 1
          fi
`;
}

function buildReadme(config: WarpConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = config.commandAlias.trim() || 'pwarp';

  return `# 私有自控 WARP 工具包

本仓库是完全由你自己控制的 Cloudflare WARP 部署脚本与配置集合，不依赖任何第三方个人脚本仓库、动态接口或闭源二进制。

## 文件清单

- \`warp.sh\`：交互式 Linux VPS 管理脚本（默认模式：\`${config.backendMode}\`，快捷命令：\`${alias}\`）
- \`wgcf-profile.conf\`：标准 WireGuard 配置模板（默认启用 \`${config.routingMode}\` 路由策略）
- \`wireproxy.conf\`：本地用户态 SOCKS5${config.enableHttpProxy ? ' / HTTP' : ''} 代理配置（默认绑定 \`${config.socksBindHost}:${config.socksPort}\`）
- \`xray-warp-outbound.json\`：Xray WireGuard 出站 JSON（含 \`reserved\` 与分流规则示例）
- \`singbox-warp-outbound.json\`：sing-box WireGuard 配置（格式：\`${config.singboxSchema}\`）
- \`scripts/update-upstream-hashes.sh\`：在本地计算官方 Release 真实 SHA-256 并生成 \`upstream-hashes.env\`
- \`manifest.sha256\`：本包全部文件的实时 SHA-256 校验清单
- \`.github/workflows/verify.yml\`：自动运行 ShellCheck、JSON 校验、SHA-256 校验与安全扫描

## 第一步：推送到你的私有仓库

\`\`\`bash
git init -b ${config.repoBranch.trim()}
chmod +x warp.sh scripts/update-upstream-hashes.sh
# 生成固定上游二进制哈希（可选但强烈推荐）
./scripts/update-upstream-hashes.sh
sha256sum warp.sh wgcf-profile.conf wireproxy.conf xray-warp-outbound.json singbox-warp-outbound.json scripts/update-upstream-hashes.sh .github/workflows/verify.yml README.md > manifest.sha256
git add .
git commit -m "init: self-controlled WARP toolkit"
git remote add origin ${config.repoUrl.trim()}.git
git push -u origin ${config.repoBranch.trim()}
\`\`\`

## 第二步：在 VPS 上安全安装（先审后跑）

推荐先下载并核对 \`manifest.sha256\`，再执行脚本（避免直接盲跑管道脚本）：

\`\`\`bash
mkdir -p ~/private-warp && cd ~/private-warp
# 如果是私有 GitHub 仓库，请通过环境变量传入 Fine-grained Token：-H "Authorization: Bearer <YOUR_TOKEN>"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o warp.sh "${rawBase}/warp.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o manifest.sha256 "${rawBase}/manifest.sha256"

# 核对哈希后执行
grep '  warp\\.sh$' manifest.sha256 | sha256sum -c -
sudo bash warp.sh
\`\`\`

安装完成后，终端直接输入 \`sudo ${alias}\` 即可再次打开菜单。

## 第三步：彻底脱离旧脚本

1. 在旧 VPS 上卸载或禁用原先由第三方脚本安装的服务与定时任务。
2. 在自己的 VPS 上执行 \`wgcf register\` 重新生成全新的独立私钥，切勿复用公开或他人共享的私钥 / \`reserved\`。
3. 将 GitHub 分支设为受保护分支，并定期用 Tag 或 Commit SHA 锁定 \`repoBranch\`。

## 当前默认参数

- wgcf 固定版本：\`${config.wgcfVersion}\`
- wireproxy 固定版本：\`${config.wireproxyVersion}\`
- WireGuard MTU：\`${config.mtu}\`
- 默认 Endpoint：\`${config.endpoint}\`
- SOCKS5 本地监听：\`${config.socksBindHost}:${config.socksPort}\`
`;
}

function buildManifest(files: GeneratedFile[], config: WarpConfig): string {
  const header = [
    '# Private WARP Toolkit Integrity Manifest (SHA-256)',
    `# Repository: ${config.repoUrl.trim()} (${config.repoBranch.trim()})`,
    `# Pinned wgcf: ${config.wgcfVersion.trim()} | Pinned wireproxy: ${config.wireproxyVersion.trim()}`,
    '',
  ];
  const entries = files.map((file) => `${file.sha256}  ${file.path}`);
  return [...header, ...entries].join('\n');
}

export function generateAllFiles(config: WarpConfig): GeneratedFile[] {
  const coreFiles: GeneratedFile[] = [
    makeFile(
      'warp.sh',
      'warp.sh',
      '核心脚本',
      'bash',
      '完整的交互式 VPS 管理脚本，使用严格 TLS 与 SHA-256 校验，无第三方域名。',
      buildWarpScript(config),
    ),
    makeFile(
      'scripts/update-upstream-hashes.sh',
      'update-upstream-hashes.sh',
      '核心脚本',
      'bash',
      '在本地可信环境获取官方 Release 的真实 SHA-256 校验值并固化。',
      buildUpdateHashesScript(config),
    ),
    makeFile(
      'wgcf-profile.conf',
      'wgcf-profile.conf',
      '客户端配置',
      'ini',
      '标准 WireGuard 配置模板，默认带防 SSH 失联策略路由。',
      buildWgcfProfile(config),
    ),
    makeFile(
      'wireproxy.conf',
      'wireproxy.conf',
      '客户端配置',
      'ini',
      '用户态 WireProxy SOCKS5/HTTP 代理配置，无需改动内核路由表。',
      buildWireproxyConfig(config),
    ),
    makeFile(
      'xray-warp-outbound.json',
      'xray-warp-outbound.json',
      '客户端配置',
      'json',
      'Xray WireGuard 出站 JSON 与分流示例，自动换算 reserved 字节。',
      buildXrayOutbound(config),
    ),
    makeFile(
      'singbox-warp-outbound.json',
      'singbox-warp-outbound.json',
      '客户端配置',
      'json',
      `sing-box WireGuard 配置（${config.singboxSchema === 'endpoint-1.11' ? '1.11+ endpoints 语法' : '旧版 outbounds 语法'}）。`,
      buildSingboxOutbound(config),
    ),
    makeFile(
      '.github/workflows/verify.yml',
      'verify.yml',
      '完整性与审计',
      'yaml',
      'GitHub Actions 自动审计：ShellCheck、JSON 校验、哈希检查与禁令扫描。',
      buildGithubWorkflow(),
    ),
    makeFile(
      'README.md',
      'README.md',
      '文档',
      'markdown',
      '私有仓库初始化、先审后跑部署与脱离第三方脚本的中文说明。',
      buildReadme(config),
    ),
  ];

  const manifestFile = makeFile(
    'manifest.sha256',
    'manifest.sha256',
    '完整性与审计',
    'text',
    '全部生成文件的真实 SHA-256 摘要，用于 VPS 拉取前完整性验证。',
    buildManifest(coreFiles, config),
  );

  return [...coreFiles, manifestFile];
}
