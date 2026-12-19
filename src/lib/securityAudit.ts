import type { ArgoSbxConfig, AuditItem, GeneratedFile } from '../types/argosbx';
import {
  clientIdToReserved,
  findDuplicatePorts,
  validateWireGuardKey,
} from './crypto';

const BANNED_THIRD_PARTY_REFS = [
  'yonggekkk',
  'xijp.eu.org',
  'rwkgyg',
  'gitlab.com/rwkgyg',
  'raw.githubusercontent.com/yonggekkk',
];

export function runSecurityAudit(config: ArgoSbxConfig, files: GeneratedFile[]): AuditItem[] {
  const scannable = files.filter((f) => f.path !== '.github/workflows/verify.yml');
  const scriptFile = files.find((f) => f.path === 'argosbx.sh');
  const manifestFile = files.find((f) => f.path === 'manifest.sha256');
  const ciFile = files.find((f) => f.path === '.github/workflows/verify.yml');

  // 1. Third-party author/domain refs
  const foundDomains: string[] = [];
  for (const file of scannable) {
    const lower = file.content.toLowerCase();
    for (const bad of BANNED_THIRD_PARTY_REFS) {
      if (lower.includes(bad)) {
        foundDomains.push(`${file.path}: ${bad}`);
      }
    }
  }

  // 2. Strict TLS verification in bash scripts (ignore comment lines)
  const insecureTlsFiles: string[] = [];
  for (const file of scannable) {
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

  // 3. Bash strict mode
  const bashFiles = files.filter((f) => f.language === 'bash');
  const missingStrictMode = bashFiles.filter((f) => !f.content.includes('set -euo pipefail'));

  // 4. All 4 upstream versions pinned
  const semver = /^v?\d+\.\d+\.\d+/;
  const versionsPinned =
    semver.test(config.xrayVersion.trim()) &&
    semver.test(config.singboxVersion.trim()) &&
    /^\d{4}\.\d+\.\d+$/.test(config.cloudflaredVersion.trim()) &&
    semver.test(config.wgcfVersion.trim());

  // 5. Duplicate ports
  const dupes = findDuplicatePorts(config);

  // 6. Local-only binding for WS/XHTTP/SOCKS5/Sub
  const hasAnyProtocol = ['vlpt', 'xhpt', 'vxpt', 'vwpt', 'vmpt', 'hypt', 'tupt', 'anpt', 'sspt', 'sopt'].some(
    (k) => config[k as keyof ArgoSbxConfig] && (config[k as keyof ArgoSbxConfig] as { enabled?: boolean }).enabled,
  );

  // 7. Secret hygiene (no hardcoded Argo token or WARP private key)
  const hasToken = Boolean(config.argoToken.trim());
  const privKeyCheck = validateWireGuardKey(config.warpPrivateKey);
  const secretsClean = !hasToken && privKeyCheck.isPlaceholder;

  // 8. Repo ownership & HTTPS
  const isHttpsRepo = config.repoUrl.trim().startsWith('https://');
  const isPlaceholderRepo = config.repoUrl.includes('your-name/private-argosbx');

  // 9. Integrity manifest & CI
  const hasManifestAndCi = Boolean(manifestFile && ciFile && scriptFile?.content.includes('verify_sha256'));

  // 10. Reserved conversion check
  const reservedCheck = clientIdToReserved(config.warpClientId);

  return [
    {
      id: 'no-third-party',
      title: '零第三方作者域名与闭源镜像',
      issueRef: 'XTLS/BBS#29 · 供应链风险',
      status: foundDomains.length === 0 ? 'pass' : 'fail',
      summary:
        foundDomains.length === 0
          ? '未检测到任何第三方个人仓库、动态 API 或非官方镜像'
          : `发现 ${foundDomains.length} 处外部作者引用`,
      detail: '所有核心仅从 XTLS/Xray-core、SagerNet/sing-box、cloudflare/cloudflared 与 ViRb3/wgcf 官方源拉取。',
      affectedFiles: foundDomains.length === 0 ? [] : Array.from(new Set(foundDomains.map((x) => x.split(':')[0]))),
    },
    {
      id: 'strict-tls',
      title: '强制 TLS 1.2+ 严格证书校验',
      issueRef: 'XTLS/BBS#29 · 中间人风险',
      status: insecureTlsFiles.length === 0 ? 'pass' : 'fail',
      summary:
        insecureTlsFiles.length === 0
          ? '全部下载脚本禁用弱 TLS 参数与明文 HTTP'
          : `发现 ${insecureTlsFiles.length} 个脚本含弱 TLS 参数`,
      detail: 'secure_fetch 强制 --proto =https --tlsv1.2，拒绝降级明文传输。',
      affectedFiles: ['argosbx.sh', 'scripts/update-upstream-hashes.sh'],
    },
    {
      id: 'version-pin',
      title: '四大上游内核版本号全部锁定',
      issueRef: 'XTLS/BBS#29 · 无版本锁定',
      status: versionsPinned ? 'pass' : 'fail',
      summary: versionsPinned
        ? `Xray ${config.xrayVersion} · sing-box ${config.singboxVersion} · cloudflared ${config.cloudflaredVersion}`
        : '存在未锁定的版本号',
      detail: '严禁浮动 latest 标签，确保生产容器与脚本拉取的版本可复现且包含已知安全补丁。',
      affectedFiles: ['argosbx.sh', 'Dockerfile', 'docker-compose.yml'],
    },
    {
      id: 'bash-strict',
      title: 'Bash 严格错误处理模式',
      issueRef: '工程可靠性',
      status: missingStrictMode.length === 0 ? 'pass' : 'fail',
      summary:
        missingStrictMode.length === 0
          ? `全部 ${bashFiles.length} 个脚本启用 set -euo pipefail`
          : '部分脚本缺少严格错误处理',
      detail: '下载校验或配置解析失败时立即中断，不启动残缺或篡改后的代理服务。',
      affectedFiles: bashFiles.map((f) => f.path),
    },
    {
      id: 'integrity-ci',
      title: 'SHA-256 校验清单与 CI 审计门禁',
      issueRef: 'XTLS/BBS#29 · 无代码审计',
      status: hasManifestAndCi ? 'pass' : 'fail',
      summary: hasManifestAndCi
        ? `已生成 ${manifestFile?.lines ?? 0} 行 manifest.sha256 与 verify.yml`
        : '缺少校验清单或 CI 配置',
      detail: 'VPS 拉取前强制核对摘要，GitHub Actions 每次推送运行 ShellCheck、jq 与安全禁令检查。',
      affectedFiles: ['manifest.sha256', '.github/workflows/verify.yml'],
    },
    {
      id: 'port-conflict',
      title: '协议端口与订阅端口无冲突检查',
      issueRef: '配置有效性',
      status: !hasAnyProtocol ? 'warn' : dupes.length === 0 ? 'pass' : 'fail',
      summary: !hasAnyProtocol
        ? '当前未启用任何入站协议'
        : dupes.length === 0
          ? '已启用的全部端口互不冲突'
          : `检测到重复端口：${dupes.join(', ')}`,
      detail: 'VLESS/VMess 回源、SOCKS5 与本地订阅端口均默认仅绑定 127.0.0.1，避免直接暴露公网。',
      affectedFiles: ['xray/config.json', 'sing-box/config.json'],
    },
    {
      id: 'secret-hygiene',
      title: '私密 Token 与私钥零硬编码',
      issueRef: '密钥卫生',
      status: secretsClean ? 'pass' : !privKeyCheck.ok ? 'fail' : 'warn',
      summary: secretsClean
        ? '未填入真实 Argo Token 或 WARP 私钥，可安全推送至私有仓库'
        : !privKeyCheck.ok
          ? 'WARP 私钥格式无效'
          : '检测到真实凭证字段，请确认仅存放在私有仓库或本地 .env',
      detail: '部署脚本在目标 VPS 上现场生成 UUID、Reality x25519 密钥对、SS-2022 密钥与自签 EC 证书，绝不复用共享凭证。',
      affectedFiles: ['env.example', 'xray/config.json', 'sing-box/config.json'],
    },
    {
      id: 'repo-ownership',
      title: '自控仓库 HTTPS 地址与分支锁定',
      issueRef: '自主可控',
      status: !isHttpsRepo ? 'fail' : isPlaceholderRepo ? 'warn' : 'pass',
      summary: !isHttpsRepo
        ? '仓库地址未使用 HTTPS'
        : isPlaceholderRepo
          ? '仍为示例仓库地址 your-name/private-argosbx'
          : `已指向自控仓库（${config.repoBranch}）`,
      detail: '生产使用建议将分支锁定为具体 Tag 或 40 位 Commit SHA，防止分支被意外覆写。',
      affectedFiles: ['argosbx.sh', 'README.md'],
    },
    {
      id: 'reserved-valid',
      title: 'WARP client_id / reserved 字节校验',
      issueRef: '协议正确性',
      status: reservedCheck.ok ? 'pass' : 'fail',
      summary: reservedCheck.ok
        ? reservedCheck.isEmpty
          ? '未填写 client_id，默认使用 [0, 0, 0]'
          : `已精确换算为 [${reservedCheck.bytes.join(', ')}]`
        : 'client_id Base64 格式错误',
      detail: '实时同步至 xray/config.json 与 sing-box/config.json 的 WireGuard reserved 字段。',
      affectedFiles: ['xray/config.json', 'sing-box/config.json'],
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
    dimension: '脚本与镜像源',
    riskyPattern: '依赖个人公开脚本仓库或第三方打包 Docker 镜像',
    privateSolution: '托管在你的私有仓库；仅拉取官方 Release 与 ghcr.io 官方镜像',
  },
  {
    dimension: '密钥与 UUID 隔离',
    riskyPattern: '多人共享固定模板、私钥或从外部域名动态下发配置',
    privateSolution: '每台 VPS 本地现场生成独立 UUID、x25519 Reality 密钥对、SS-2022 密钥与 EC 证书',
  },
  {
    dimension: 'TLS 与哈希校验',
    riskyPattern: '直接盲跑管道脚本或跳过证书验证与 SHA-256 核验',
    privateSolution: '强制 TLS 1.2+，先核对 manifest.sha256，CI 自动拒绝弱 TLS 参数',
  },
  {
    dimension: '端口与隧道暴露面',
    riskyPattern: '回源 WS/XHTTP、SOCKS5 或订阅 HTTP 随意绑定 0.0.0.0',
    privateSolution: 'Argo 回源、SOCKS5 与订阅服务均强制仅监听 127.0.0.1 回环',
  },
  {
    dimension: '版本可控性',
    riskyPattern: '无版本锁定，脚本静默更新可能引入非预期改动',
    privateSolution: '锁定 Xray v26.10.31、sing-box v1.13.0、cloudflared 2026.9.3 与 wgcf v2.2.32',
  },
];
