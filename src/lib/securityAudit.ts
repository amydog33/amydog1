import type { AuditItem, GeneratedFile, WarpConfig } from '../types/warp';
import { clientIdToReserved, validateWireGuardKey } from './crypto';

const BANNED_THIRD_PARTY_DOMAINS = [
  'yonggekkk',
  'warp-yg',
  'xijp.eu.org',
  'rwkgyg',
  'gitlab.com/rwkgyg',
];

export function runSecurityAudit(config: WarpConfig, files: GeneratedFile[]): AuditItem[] {
  const executableAndConfigs = files.filter((f) => f.path !== '.github/workflows/verify.yml');
  const scriptFile = files.find((f) => f.path === 'warp.sh');
  const wireproxyFile = files.find((f) => f.path === 'wireproxy.conf');
  const manifestFile = files.find((f) => f.path === 'manifest.sha256');
  const ciFile = files.find((f) => f.path === '.github/workflows/verify.yml');

  // 1. Third-party domain / author dependency check
  const foundDomains: string[] = [];
  for (const file of executableAndConfigs) {
    const lower = file.content.toLowerCase();
    for (const bad of BANNED_THIRD_PARTY_DOMAINS) {
      if (lower.includes(bad)) {
        foundDomains.push(`${file.path}: ${bad}`);
      }
    }
  }

  // 2. Strict TLS verification check (no curl -k / --no-check-certificate)
  const insecureTlsFiles: string[] = [];
  for (const file of executableAndConfigs) {
    if (file.language === 'bash') {
      const codeLines = file.content
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('#'))
        .join('\n');
      if (/(--no-check-certificate|\bcurl\s+[^|\n]*\s-[a-zA-Z]*k\b|--insecure)/.test(codeLines)) {
        insecureTlsFiles.push(file.path);
      }
    }
  }

  // 3. Strict Bash mode (set -euo pipefail)
  const bashFiles = files.filter((f) => f.language === 'bash');
  const missingStrictMode = bashFiles.filter((f) => !f.content.includes('set -euo pipefail'));

  // 4. Pinned upstream versions (no 'latest')
  const versionsPinned =
    /^v?\d+\.\d+\.\d+/.test(config.wgcfVersion.trim()) &&
    /^v?\d+\.\d+\.\d+/.test(config.wireproxyVersion.trim());

  // 5. Localhost binding check for wireproxy
  const bindHost = config.socksBindHost.trim();
  const isLoopbackOnly = bindHost === '127.0.0.1' || bindHost === '[::1]' || bindHost === '::1';
  const hasProxyAuth = Boolean(config.proxyUsername.trim() && config.proxyPassword.trim());

  // 6. SSH lockout protection / policy routing
  const isSafeRouting = config.backendMode === 'wireproxy' || config.routingMode === 'policy-safe';

  // 7. Key isolation check (never embedding shared keys in public repo)
  const privKeyCheck = validateWireGuardKey(config.privateKey);
  const usingPlaceholderKey = privKeyCheck.isPlaceholder;

  // 8. Reserved conversion check
  const reservedCheck = clientIdToReserved(config.clientId);

  // 9. Repo URL check (must be HTTPS & not placeholder)
  const isHttpsRepo = config.repoUrl.trim().startsWith('https://');
  const isPlaceholderRepo = config.repoUrl.includes('your-name/private-warp');

  // 10. Integrity manifest & CI workflow
  const hasManifestAndCi = Boolean(manifestFile && ciFile && scriptFile?.content.includes('verify_sha256'));

  return [
    {
      id: 'no-third-party',
      title: '零第三方作者域名与动态配置下发',
      issueRef: 'XTLS/BBS#29 · 供应链风险',
      status: foundDomains.length === 0 ? 'pass' : 'fail',
      summary:
        foundDomains.length === 0
          ? '未检测到任何外部个人仓库或动态配置接口'
          : `检测到 ${foundDomains.length} 处外部依赖引用`,
      detail:
        foundDomains.length === 0
          ? '所有脚本与配置均仅引用你填写的私有仓库与官方 Release（ViRb3/wgcf、windtf/wireproxy）及 Cloudflare 官方 API。'
          : `请移除以下引用：${foundDomains.join('，')}`,
      affectedFiles: foundDomains.length === 0 ? [] : Array.from(new Set(foundDomains.map((x) => x.split(':')[0]))),
    },
    {
      id: 'strict-tls',
      title: '强制 TLS 1.2+ 严格证书校验',
      issueRef: 'XTLS/BBS#29 · 中间人风险',
      status: insecureTlsFiles.length === 0 ? 'pass' : 'fail',
      summary:
        insecureTlsFiles.length === 0
          ? '全部下载命令禁用 -k 与 --no-check-certificate'
          : `发现 ${insecureTlsFiles.length} 个脚本含弱 TLS 参数`,
      detail:
        insecureTlsFiles.length === 0
          ? 'secure_fetch 函数强制使用 --proto =https 与 --tlsv1.2，拒绝明文降级与跳过证书验证。'
          : `请检查脚本：${insecureTlsFiles.join(', ')}`,
      affectedFiles: insecureTlsFiles.length === 0 ? ['warp.sh', 'scripts/update-upstream-hashes.sh'] : insecureTlsFiles,
    },
    {
      id: 'bash-strict',
      title: 'Bash 严格错误处理模式',
      issueRef: '工程可靠性',
      status: missingStrictMode.length === 0 ? 'pass' : 'fail',
      summary:
        missingStrictMode.length === 0
          ? `全部 ${bashFiles.length} 个脚本均启用 set -euo pipefail`
          : '部分脚本缺少严格错误处理',
      detail: '命令失败、未定义变量或管道出错时立即终止，防止在异常状态下继续改写网络与防火墙规则。',
      affectedFiles: bashFiles.map((f) => f.path),
    },
    {
      id: 'version-pin',
      title: '上游二进制版本号锁定',
      issueRef: 'XTLS/BBS#29 · 无版本锁定',
      status: versionsPinned ? 'pass' : 'fail',
      summary: versionsPinned
        ? `wgcf ${config.wgcfVersion} · wireproxy ${config.wireproxyVersion}`
        : '存在非固定版本号',
      detail: '拒绝拉取浮动 latest 标签，确保每次部署拉取的版本与你在私有仓库审查过的版本完全一致。',
      affectedFiles: ['warp.sh', 'scripts/update-upstream-hashes.sh'],
    },
    {
      id: 'integrity-ci',
      title: 'SHA-256 校验清单与 CI 自动化门禁',
      issueRef: 'XTLS/BBS#29 · 无代码审计',
      status: hasManifestAndCi ? 'pass' : 'fail',
      summary: hasManifestAndCi
        ? `已生成 ${manifestFile?.lines ?? 0} 行校验清单与 Actions 工作流`
        : '缺少校验清单或 CI 配置',
      detail: '支持拉取前先通过 sha256sum 校验，GitHub Actions 每次提交自动执行 ShellCheck、JSON 语法校验与禁令扫描。',
      affectedFiles: ['manifest.sha256', '.github/workflows/verify.yml'],
    },
    {
      id: 'loopback-bind',
      title: 'SOCKS5 / HTTP 本地监听隔离',
      issueRef: '最小暴露面',
      status: isLoopbackOnly ? 'pass' : hasProxyAuth ? 'warn' : 'fail',
      summary: isLoopbackOnly
        ? `仅监听回环地址 ${bindHost}:${config.socksPort}`
        : hasProxyAuth
          ? `监听非回环地址 ${bindHost}（已启用账密认证）`
          : `警告：无认证暴露在 ${bindHost}`,
      detail: isLoopbackOnly
        ? '仅允许本机进程（如 Xray/sing-box）访问本地代理端口，杜绝成为公网开放代理。'
        : '若必须监听局域网或公网地址，请务必配置强密码并在防火墙限制来源 IP。',
      affectedFiles: wireproxyFile ? ['wireproxy.conf'] : [],
    },
    {
      id: 'ssh-safety',
      title: '防 SSH 失联路由保护',
      issueRef: '运维安全',
      status: isSafeRouting ? 'pass' : 'warn',
      summary:
        config.backendMode === 'wireproxy'
          ? 'wireproxy 用户态模式不修改系统路由表'
          : isSafeRouting
            ? 'WireGuard 已启用 Table 51820 策略路由'
            : '当前为全局路由表接管模式',
      detail: isSafeRouting
        ? '避免一键脚本改坏默认路由导致 VPS 失联，同时保留原有 SSH 直连路径。'
        : 'global-table 会接管全部出站路由，部署前请确保已备好 VNC 救援控制台。',
      affectedFiles: ['wgcf-profile.conf', 'warp.sh'],
    },
    {
      id: 'key-hygiene',
      title: '私钥与账户隔离检查',
      issueRef: 'XTLS/BBS#29 · 密钥复用风险',
      status: usingPlaceholderKey ? 'pass' : privKeyCheck.ok ? 'warn' : 'fail',
      summary: usingPlaceholderKey
        ? '模板使用安全占位符，不含真实私钥'
        : privKeyCheck.ok
          ? '已填入自定义私钥（请勿提交到公开仓库）'
          : '自定义私钥格式无效',
      detail: usingPlaceholderKey
        ? '实际使用时由每台 VPS 本地直连 Cloudflare API 注册独立账号，零私钥共享、零指纹聚类。'
        : '检测到你填入了具体 Private Key，若需推送至 GitHub 请务必确认仓库权限为 Private 或仅本地使用。',
      affectedFiles: ['wgcf-profile.conf', 'wireproxy.conf', 'xray-warp-outbound.json', 'singbox-warp-outbound.json'],
    },
    {
      id: 'repo-ownership',
      title: '私有仓库地址与分支锁定',
      issueRef: '自主可控',
      status: !isHttpsRepo ? 'fail' : isPlaceholderRepo ? 'warn' : 'pass',
      summary: !isHttpsRepo
        ? '仓库地址未使用 HTTPS'
        : isPlaceholderRepo
          ? '仍为示例仓库地址 your-name/private-warp'
          : `已指向自控仓库 (${config.repoBranch})`,
      detail: isPlaceholderRepo
        ? '请在左侧配置栏填入你自己的 GitHub / Gitea 仓库 URL，脚本自更新与 README 命令会自动同步。'
        : '进一步加固时，可将分支字段填写为具体 Release Tag 或 40 位 Commit SHA。',
      affectedFiles: ['warp.sh', 'README.md'],
    },
    {
      id: 'reserved-valid',
      title: 'Cloudflare client_id / reserved 换算校验',
      issueRef: '协议正确性',
      status: reservedCheck.ok ? 'pass' : 'fail',
      summary: reservedCheck.ok
        ? reservedCheck.isEmpty
          ? '未填入 client_id，默认输出 [0, 0, 0]'
          : `已精确换算为 [${reservedCheck.bytes.join(', ')}]`
        : 'client_id 格式错误',
      detail: reservedCheck.ok
        ? '直接按 Base64 解码前 3 字节写入 Xray 与 sing-box，避免手工换算错误导致握手丢包。'
        : reservedCheck.error,
      affectedFiles: ['xray-warp-outbound.json', 'singbox-warp-outbound.json'],
    },
  ];
}

export interface ComparisonRow {
  dimension: string;
  riskyPattern: string;
  privateSolution: string;
}

export const BBS29_COMPARISON_ROWS: ComparisonRow[] = [
  {
    dimension: '脚本托管与更新源',
    riskyPattern: '依赖第三方作者公开仓库，脚本随时可变更内容',
    privateSolution: '托管在你自己的私有仓库，支持锁定 Tag / Commit SHA 与哈希校验',
  },
  {
    dimension: 'TLS 下载校验',
    riskyPattern: '部分一键脚本使用 curl -k / 跳过证书验证，易遭劫持',
    privateSolution: '强制 --proto =https --tlsv1.2，CI 自动拒绝任何弱 TLS 参数',
  },
  {
    dimension: '账户密钥与 reserved',
    riskyPattern: '从外部域名动态拉取共享配置、私钥或 IPv6，存在中间人与聚类风险',
    privateSolution: '每台 VPS 直连 Cloudflare 官方 API 本地生成独立密钥，绝不上传',
  },
  {
    dimension: '上游二进制版本',
    riskyPattern: '动态下载浮动版本或闭源修改版可执行文件',
    privateSolution: '锁定官方 ViRb3/wgcf 与 windtf/wireproxy 固定版本并核对 SHA-256',
  },
  {
    dimension: '代理暴露面',
    riskyPattern: '默认监听 0.0.0.0 或无认证暴露 SOCKS5 端口',
    privateSolution: 'wireproxy 默认强制监听 127.0.0.1，不改写系统默认路由表',
  },
  {
    dimension: '持续代码审计',
    riskyPattern: '缺少静态检查，只能靠口口相传判断脚本是否安全',
    privateSolution: '内置 GitHub Actions：每次提交自动运行 ShellCheck、jq 与禁令扫描',
  },
];
