import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { normalizeRepoRawBase } from '../lib/crypto';
import type { WarpConfig } from '../types/warp';

interface DeployGuideViewProps {
  config: WarpConfig;
  onDownloadZip: () => void;
  onInspectFile: (path: string) => void;
}

interface CommandBlockProps {
  id: string;
  label: string;
  code: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

function CommandBlock({ id, label, code, copiedId, onCopy }: CommandBlockProps) {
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
  const alias = config.commandAlias.trim() || 'pwarp';

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const pushCommands = `unzip private-warp-kit.zip -d private-warp
cd private-warp
chmod +x warp.sh scripts/update-upstream-hashes.sh

# 可选：在可信本地机器计算官方二进制真实 SHA-256
./scripts/update-upstream-hashes.sh

# 重新计算 manifest.sha256 并推送到你的私有仓库
sha256sum warp.sh wgcf-profile.conf wireproxy.conf \\
  xray-warp-outbound.json singbox-warp-outbound.json \\
  scripts/update-upstream-hashes.sh .github/workflows/verify.yml README.md \\
  > manifest.sha256
git init -b ${config.repoBranch.trim() || 'main'}
git add .
git commit -m "init: self-controlled WARP toolkit"
git remote add origin ${config.repoUrl.trim()}.git
git push -u origin ${config.repoBranch.trim() || 'main'}`;

  const vpsInstallCommands = `mkdir -p ~/private-warp && cd ~/private-warp

# 1. 下载脚本与校验清单（如仓库为 Private，请加上 -H "Authorization: Bearer <TOKEN>"）
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o warp.sh "${rawBase}/warp.sh"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \\
  -o manifest.sha256 "${rawBase}/manifest.sha256"

# 2. 先核对 SHA-256，通过后再执行
grep '  warp\\.sh$' manifest.sha256 | sha256sum -c -
sudo bash warp.sh

# 后续可直接运行快捷命令进入管理菜单：
sudo ${alias}`;

  const cleanupCommands = `# 检查是否存在旧的第三方快捷命令或 systemd 服务
ls -la /usr/local/bin/ /etc/systemd/system/ | grep -i warp || true
crontab -l 2>/dev/null | grep -i warp || true

# 确认后手动停止旧服务并删除残留脚本文件
# 建议随后在 VPS 上重新运行 wgcf register 生成全新的独立私钥`;

  return (
    <div className="light-scroll flex-1 overflow-y-auto bg-slate-50 lg:h-[calc(100vh-3.5rem)]">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              私有化部署与迁移指南
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              以下命令已根据你在左侧填写的仓库地址 <span className="font-mono text-slate-900">{config.repoUrl}</span> 自动定制。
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
              01. 推送生成文件到你的私有仓库
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              在 GitHub、GitLab 或自建 Gitea 创建一个 <strong className="font-semibold text-slate-900">Private（私有）</strong> 仓库。解压下载的 ZIP 包后，在本地执行以下命令上传并启用 GitHub Actions 自动审计。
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
              02. 在 VPS 上先校验哈希再执行
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              摒弃盲跑 <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs">bash &lt;(curl ...)</code> 的习惯，改为先下载文件、校验 <button type="button" onClick={() => onInspectFile('manifest.sha256')} className="font-mono text-xs text-blue-700 hover:underline">manifest.sha256</button>，再以 <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs">sudo bash</code> 启动。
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
              03. 清理旧脚本并轮换为独立密钥
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              迁移完成后，排查并移除旧的第三方服务与定时任务。切勿将曾从外部接口获取的私钥或共享配置继续用于生产节点。
            </p>
            <CommandBlock
              id="cleanup"
              label="排查旧环境残留"
              code={cleanupCommands}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </li>

          <li className="border-t border-slate-200 pt-6">
            <h2 className="text-base font-semibold text-slate-900">
              关键文件速查
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { path: 'warp.sh', desc: '主交互管理脚本，替代第三方一键入口' },
                { path: 'wireproxy.conf', desc: `本地 SOCKS5 代理（${config.socksBindHost}:${config.socksPort}）` },
                { path: 'xray-warp-outbound.json', desc: 'Xray WireGuard 出站 JSON 与分流规则' },
                { path: 'singbox-warp-outbound.json', desc: `sing-box 配置（${config.singboxSchema}）` },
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
