import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { buildOneClickCommand } from '../lib/commandBuilder';
import { normalizeRepoRawBase } from '../lib/crypto';
import type { ArgoSbxConfig } from '../types/argosbx';

interface DeployGuideViewProps {
  config: ArgoSbxConfig;
  onDownloadZip: () => void;
  onInspectFile: (path: string) => void;
}

function CommandBlock({
  id,
  label,
  code,
  copiedId,
  onCopy,
}: {
  id: string;
  label: string;
  code: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const isCopied = copiedId === id;
  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-slate-800 bg-[#0f172a]">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-4 py-2">
        <span className="text-xs font-medium text-slate-300">{label}</span>
        <button
          type="button"
          onClick={() => onCopy(id, code)}
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {isCopied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-400">已复制</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>复制命令</span>
            </>
          )}
        </button>
      </div>
      <pre className="code-scroll overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-6 text-slate-200">
        {code}
      </pre>
    </div>
  );
}

export function DeployGuideView({
  config,
  onDownloadZip,
  onInspectFile,
}: DeployGuideViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = config.commandAlias.trim() || 'asbx';
  const oneClickCmd = buildOneClickCommand(config);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  const pushCommands = `unzip private-argosbx-kit.zip -d private-argosbx
cd private-argosbx
chmod +x argosbx.sh scripts/update-upstream-hashes.sh

# 在可信本地机器计算四核官方 Release 的真实 SHA-256（可选但强烈推荐）
./scripts/update-upstream-hashes.sh

# 推送至你的私有仓库（自动触发 GitHub Actions 安全门禁）
git init -b ${config.repoBranch.trim() || 'main'}
git add .
git commit -m "init: self-controlled ArgoSBX toolkit"
git remote add origin ${config.repoUrl.trim()}.git
git push -u origin ${config.repoBranch.trim() || 'main'}`;

  const vpsInstallCommands = `# 方式 A：直接运行你私有仓库的一键无交互命令（强制 TLS 1.2+）
${oneClickCmd}

# 方式 B：先核对 manifest.sha256 再安装（推荐生产 VPS）
mkdir -p ~/private-argosbx && cd ~/private-argosbx
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o argosbx.sh "${rawBase}/argosbx.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o manifest.sha256 "${rawBase}/manifest.sha256"
grep '  argosbx\\.sh$' manifest.sha256 | sha256sum -c -
chmod +x argosbx.sh
sudo bash argosbx.sh install

# 安装完成后可用的 7 个快捷命令：
${alias} list   # 查看节点与运行状态
${alias} upx    # 升级 Xray-core
${alias} ups    # 升级 sing-box
${alias} upa    # 升级 cloudflared
${alias} res    # 重启全部服务
${alias} del    # 安全卸载`;

  const dockerCommands = `cd private-argosbx
cp env.example .env
# 编辑 .env 填入你的 Tunnel Token（如有），随后用官方镜像启动：
docker compose --env-file .env up -d
docker compose ps`;

  return (
    <div className="light-scroll flex-1 overflow-y-auto bg-slate-50 lg:h-[calc(100vh-3.5rem)]">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              私有化 ArgoSBX 部署指南
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              以下命令已按你的自控仓库 <span className="font-mono text-slate-900">{config.repoUrl}</span> 与当前启用协议实时生成。
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadZip}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>下载完整 ZIP 包</span>
          </button>
        </div>

        <ol className="mt-8 space-y-10 pb-12">
          <li>
            <h2 className="text-base font-semibold text-slate-900">
              01. 推送 22 个文件到你的私有仓库并托管快捷网站
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              仓库已包含独立快捷站 <button type="button" onClick={() => onInspectFile('index.html')} className="font-mono text-xs text-blue-700 hover:underline">index.html</button> 与自动化审计 <button type="button" onClick={() => onInspectFile('.github/workflows/verify.yml')} className="font-mono text-xs text-blue-700 hover:underline">verify.yml</button>。推送后可在 GitHub 仓库 <strong className="font-semibold text-slate-900">Settings → Pages</strong> 选择 <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs">main</code> 分支发布你的专属快捷网站。
            </p>
            <CommandBlock
              id="push"
              label="本地初始化并推送"
              code={pushCommands}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </li>

          <li>
            <h2 className="text-base font-semibold text-slate-900">
              02. VPS 部署：先核对 SHA-256 再安装
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              保留 <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs">argosbx</code> 风格的环境变量非交互体验，但 UUID、Reality x25519 密钥对、SS-2022 密钥和 EC 证书全部在你的 VPS 本地现场生成。
            </p>
            <CommandBlock
              id="vps"
              label="VPS 安全安装命令"
              code={vpsInstallCommands}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </li>

          <li>
            <h2 className="text-base font-semibold text-slate-900">
              03. Docker Compose 官方镜像部署
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              仅使用官方 <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs">ghcr.io/xtls/xray-core</code>、<code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs">ghcr.io/sagernet/sing-box</code> 与 <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs">cloudflare/cloudflared</code>，拒绝第三方打包镜像。
            </p>
            <CommandBlock
              id="docker"
              label="容器启动命令"
              code={dockerCommands}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </li>

          <li className="border-t border-slate-200 pt-6">
            <h2 className="text-base font-semibold text-slate-900">核心文件速查</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { path: 'index.html', desc: '可独立托管的私有 ArgoSBX 一键快捷网站' },
                { path: 'argosbx.sh', desc: '15 协议 / 15 种 WARP 组合 / 7 快捷命令主脚本' },
                { path: 'sap.sh', desc: 'PaaS 基础 Argo 隧道部署脚本' },
                { path: 'sapsbxh.sh', desc: '双核 + Argo + 订阅 PaaS 脚本' },
                { path: 'container/nodejs/start.sh', desc: 'Node.js 容器平台启动入口' },
                { path: '_worker.js', desc: 'Cloudflare Workers 自控反向代理模板' },
                { path: 'xray/config.json', desc: '6 个 Xray 协议与 WARP WireGuard 出站' },
                { path: 'sing-box/config.json', desc: '9 个 sing-box 协议与 WARP endpoint' },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onInspectFile(item.path)}
                  className="flex flex-col items-start rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30"
                >
                  <span className="font-mono text-xs font-semibold text-blue-700">{item.path}</span>
                  <span className="mt-1 text-xs text-slate-600">{item.desc}</span>
                </button>
              ))}
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
