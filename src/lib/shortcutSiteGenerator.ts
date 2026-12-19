import {
  SINGBOX_PROTOCOLS,
  WARP_COMBO_OPTIONS,
  XRAY_PROTOCOLS,
  type NetBoxKitConfig,
} from '../types/netboxkit.ts';
import { normalizeRepoRawBase } from './crypto.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 生成可独立部署到 GitHub Pages / Cloudflare Pages 的 NetBoxKit 快捷网站 index.html
 * 采用深松石墨暗色画布 + 翡翠绿强调 + 侧边固定命令终端设计，默认全部留空/未勾选，强制 HTTPS TLS 1.2+
 */
export function buildStandaloneShortcutHtml(config: NetBoxKitConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = escapeHtml(config.commandAlias.trim() || 'nbk');
  const repoUrl = escapeHtml(config.repoUrl.trim());
  const scriptUrl = escapeHtml(`${rawBase}/netbox.sh`);

  const renderTile = (p: (typeof XRAY_PROTOCOLS)[number], engine: string) => `          <div class="tile${config[p.key].enabled ? ' is-on' : ''}" data-tile="${p.key}">
            <label class="tile-head">
              <input type="checkbox" data-proto="${p.key}"${config[p.key].enabled ? ' checked' : ''} />
              <span class="tile-meta">
                <span class="tile-name">${escapeHtml(p.label)}</span>
                <span class="tile-sub"><span class="key">${p.key}</span> · ${engine}</span>
              </span>
            </label>
            <div class="tile-port">
              <span>端口</span>
              <input type="text" class="port-in" data-port="${p.key}" value="${config[p.key].enabled && config[p.key].port > 0 ? config[p.key].port : ''}" placeholder="${escapeHtml(p.placeholder)}" />
            </div>
          </div>`;

  const xrayRows = XRAY_PROTOCOLS.map((p) => renderTile(p, 'Xray')).join('\n');
  const sbRows = SINGBOX_PROTOCOLS.map((p) => renderTile(p, 'sing-box')).join('\n');

  const warpOpts = WARP_COMBO_OPTIONS.map(
    (o) => `            <option value="${o.value}"${config.warpMode === o.value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`,
  ).join('\n');

  const argoTargetVal = config.argoMode === 'off' ? '' : config.argoTarget;
  const subPortVal = config.subPort > 0 ? String(config.subPort) : '';

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex" />
  <meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" />
  <title>NetBoxKit — 命令工作台</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b110f;
      --paper: #121a17;
      --paper-soft: #0c1311;
      --border: #22312b;
      --border-strong: #2c4038;
      --ink: #e8f0ec;
      --muted: #8fa39a;
      --accent: #10b981;
      --accent-hover: #059669;
      --accent-soft: #132620;
      --accent-border: rgba(16, 185, 129, 0.52);
      --console-bg: #0e1613;
      --console-well: #080d0b;
      --console-border: #243830;
      --console-ink: #e6efe9;
      --console-mint: #6ee7b7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 16px 48px;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    .wrap { max-width: 1340px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
    .hero {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      background: var(--paper); border: 1px solid var(--border); border-radius: 16px; padding: 16px 20px;
    }
    .brand { display: flex; align-items: center; gap: 10px; }
    .mark {
      width: 32px; height: 32px; border-radius: 9px; background: var(--accent); color: #05221a;
      display: inline-flex; align-items: center; justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 800; font-size: 14px;
    }
    .hero h1 { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -0.02em; color: var(--ink); }
    .hero p { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
    .hero-meta {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
      color: var(--console-mint); font-weight: 600; background: var(--accent-soft);
      border: 1px solid var(--accent-border); border-radius: 8px; padding: 5px 10px;
    }
    .layout { display: grid; grid-template-columns: 1fr; gap: 18px; }
    @media (min-width: 1024px) { .layout { grid-template-columns: minmax(0, 1fr) 400px; align-items: start; } }
    .left { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
    .card {
      background: var(--paper); border: 1px solid var(--border); border-radius: 16px; padding: 18px 20px;
    }
    .card h2 { margin: 0 0 4px; font-size: 15px; font-weight: 700; color: var(--ink); }
    .desc { margin: 0 0 14px; font-size: 12px; color: var(--muted); }
    .proto-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 600px) { .proto-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (min-width: 1240px) { .proto-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    .tile {
      border: 1px solid var(--border); background: var(--paper-soft); border-radius: 12px; padding: 11px 12px;
      transition: border-color .15s, background .15s;
    }
    .tile:hover { border-color: var(--border-strong); }
    .tile.is-on { border-color: var(--accent-border); background: var(--accent-soft); }
    .tile-head { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; }
    .tile-head input[type="checkbox"] { margin-top: 2px; accent-color: var(--accent); flex-shrink: 0; }
    .tile-meta { min-width: 0; }
    .tile-name { display: block; font-size: 12.5px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tile-sub { display: block; font-size: 10.5px; color: var(--muted); margin-top: 2px; }
    .key { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; color: var(--console-mint); }
    .tile-port { display: flex; align-items: center; gap: 6px; margin-top: 9px; font-size: 11px; color: var(--muted); }
    .tile-port > span { flex-shrink: 0; white-space: nowrap; }
    .port-in {
      width: 100%; padding: 5px 8px; border-radius: 7px; border: 1px solid var(--border-strong);
      background: var(--console-well); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--ink);
    }
    .port-in::placeholder, .input::placeholder, textarea::placeholder { color: #5f746b; }
    .port-in:focus, .input:focus, .select:focus { outline: none; border-color: var(--accent); }
    .fields-2 { display: grid; grid-template-columns: 1fr; gap: 12px; }
    @media (min-width: 640px) { .fields-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .span-2 { grid-column: 1 / -1; }
    .field label {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12px; font-weight: 500; color: #c7d6cf; margin-bottom: 4px;
    }
    .input, .select {
      width: 100%; background: var(--paper-soft); border: 1px solid var(--border-strong);
      border-radius: 8px; padding: 7px 10px; color: var(--ink); font-size: 12.5px;
    }
    .select option { background: var(--paper); color: var(--ink); }
    .sub-pair { display: grid; grid-template-columns: 1fr; gap: 18px; }
    @media (min-width: 720px) { .sub-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .console {
      background: var(--console-bg); border: 1px solid var(--console-border); border-radius: 16px;
      padding: 18px; color: var(--console-ink);
    }
    @media (min-width: 1024px) { .console { position: sticky; top: 20px; } }
    .console-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .console h2 { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--ink); }
    .radios {
      display: inline-flex; background: var(--console-well); border: 1px solid var(--console-border);
      border-radius: 7px; padding: 2px; gap: 2px;
    }
    .radios label {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
      padding: 3px 9px; border-radius: 5px; cursor: pointer; color: var(--muted);
    }
    .radios input { display: none; }
    .radios label:has(input:checked) { background: var(--accent); color: #05221a; font-weight: 700; }
    .console-desc { margin: 8px 0 12px; font-size: 11.5px; color: var(--muted); line-height: 1.5; }
    textarea {
      width: 100%; min-height: 138px; resize: vertical;
      background: var(--console-well); border: 1px solid var(--console-border); border-radius: 10px;
      padding: 11px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px; line-height: 1.55; color: var(--console-mint); outline: none;
    }
    textarea:focus { border-color: var(--accent); }
    .actions { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-top: 10px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 8px 14px; border-radius: 8px; border: 1px solid var(--console-border);
      background: #17231f; color: #dbe8e1; font-size: 12.5px; font-weight: 500; cursor: pointer;
      transition: background .15s, border-color .15s;
    }
    .btn:hover { background: #1f302a; border-color: #365047; }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #05221a; font-weight: 700; }
    .btn-primary:hover { background: #34d399; border-color: #34d399; color: #05221a; }
    .quick-wrap { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--console-border); }
    .quick-title { margin: 0 0 9px; font-size: 11.5px; font-weight: 600; color: #c5d6ce; }
    .quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .quick-btn {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 6px 9px; border-radius: 8px; border: 1px solid var(--console-border);
      background: #141f1b; color: #e1ece6; font-size: 11.5px; cursor: pointer; text-align: left;
      transition: background .15s, border-color .15s;
    }
    .quick-btn:hover { border-color: var(--accent-border); background: #1b2a24; }
    .quick-btn .code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; color: var(--console-mint); }
    .quick-btn.full { grid-column: 1 / -1; }
    .foot { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--console-border); font-size: 11px; color: var(--muted); display: flex; flex-direction: column; gap: 4px; }
    .foot a { color: var(--console-mint); text-decoration: none; word-break: break-all; }
    .foot a:hover { text-decoration: underline; }
    .foot code { color: #d1fae5; }
    .toast {
      position: fixed; right: 20px; bottom: 20px; padding: 9px 14px;
      background: var(--accent-soft); border: 1px solid var(--accent-border); border-radius: 8px;
      color: #d1fae5; font-size: 12.5px; opacity: 0; pointer-events: none; transition: opacity .2s;
      box-shadow: 0 10px 28px rgba(0, 0, 0, .45);
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div class="brand">
        <span class="mark">&gt;_</span>
        <div>
          <h1>NetBoxKit 命令工作台</h1>
          <p>单一公开 GitHub 仓库托管 · 强制 HTTPS TLS 1.2+ · 零第三方作者域名依赖</p>
        </div>
      </div>
      <div class="hero-meta">命令别名: ${alias}</div>
    </div>

    <div class="layout">
      <div class="left">
        <div class="card">
          <h2>代理协议矩阵（6 Xray + 9 sing-box）</h2>
          <p class="desc">默认全部留空未勾选；直接填端口即自动勾选（仅勾选留空则部署时自动分配随机端口）。</p>
          <div class="proto-grid">
${xrayRows}
${sbRows}
          </div>
        </div>

        <div class="card">
          <h2>核心参数与 15 种 WARP 出站组合</h2>
          <p class="desc">所有参数默认留空，按需填写；敏感参数建议留在命令行中临时传入。</p>
          <div class="fields-2">
            <div class="field span-2">
              <label for="f-uuid"><span>UUID 密码</span><span class="key">uuid</span></label>
              <input id="f-uuid" class="input" value="${escapeHtml(config.uuid)}" placeholder="留空则部署时在 VPS 本地随机生成" />
            </div>
            <div class="field">
              <label for="f-warp"><span>套 WARP-IP 出站</span><span class="key">warp</span></label>
              <select id="f-warp" class="select">
${warpOpts}
              </select>
            </div>
            <div class="field">
              <label for="f-name"><span>节点名称前缀</span><span class="key">name</span></label>
              <input id="f-name" class="input" value="${escapeHtml(config.nodeName)}" placeholder="留空则默认 node 前缀" />
            </div>
            <div class="field">
              <label for="f-reym"><span>Reality 伪装域名</span><span class="key">reym</span></label>
              <input id="f-reym" class="input" value="${escapeHtml(config.reym)}" placeholder="留空默认 www.microsoft.com" />
            </div>
            <div class="field">
              <label for="f-hyjpt"><span>Hysteria2 端口跳跃</span><span class="key">hyjpt</span></label>
              <input id="f-hyjpt" class="input" value="${escapeHtml(config.hyjpt)}" placeholder="例：24500:24550 25000（需勾选 hypt）" />
            </div>
            <div class="field">
              <label for="f-cdnym"><span>CF 解析 IP 的域名</span><span class="key">cdnym</span></label>
              <input id="f-cdnym" class="input" value="${escapeHtml(config.cdnym)}" placeholder="回源 CDN 时可选" />
            </div>
            <div class="field">
              <label for="f-cfip"><span>优选 IP / 域名</span><span class="key">cfip</span></label>
              <input id="f-cfip" class="input" value="${escapeHtml(config.cfip)}" placeholder="留空默认 www.visa.com.sg" />
            </div>
            <div class="field">
              <label for="f-ippz"><span>IPv4/IPv6 配置导出</span><span class="key">ippz</span></label>
              <select id="f-ippz" class="select">
                <option value="auto"${config.ippz === 'auto' ? ' selected' : ''}>默认 自动</option>
                <option value="ipv4"${config.ippz === 'ipv4' ? ' selected' : ''}>优先 IPv4</option>
                <option value="ipv6"${config.ippz === 'ipv6' ? ' selected' : ''}>优先 IPv6</option>
              </select>
            </div>
            <div class="field">
              <label for="f-oap"><span>开放所有系统端口</span><span class="key">oap</span></label>
              <select id="f-oap" class="select">
                <option value="no"${!config.openAllPorts ? ' selected' : ''}>默认 关闭</option>
                <option value="yes"${config.openAllPorts ? ' selected' : ''}>开启（注意防火墙安全）</option>
              </select>
            </div>
          </div>
        </div>

        <div class="sub-pair">
          <div class="card">
            <h2>聚合订阅链接</h2>
            <p class="desc">Clash / Mihomo / sing-box 本地回环订阅。</p>
            <div style="display:flex;flex-direction:column;gap:11px">
              <div class="field">
                <label for="f-sub"><span>启用订阅</span><span class="key">sub</span></label>
                <select id="f-sub" class="select">
                  <option value="no"${!config.subEnabled ? ' selected' : ''}>关闭（仅显示单节点分享链接）</option>
                  <option value="yes"${config.subEnabled ? ' selected' : ''}>开启本地订阅（127.0.0.1 回环）</option>
                </select>
              </div>
              <div class="field">
                <label for="f-subid"><span>订阅路径密码</span><span class="key">subid</span></label>
                <input id="f-subid" class="input" value="${escapeHtml(config.subId)}" placeholder="留空则默认 UUID" />
              </div>
              <div class="field">
                <label for="f-subpt"><span>订阅端口</span><span class="key">subpt</span></label>
                <input id="f-subpt" class="input" value="${escapeHtml(subPortVal)}" placeholder="留空默认 18080" />
              </div>
            </div>
          </div>

          <div class="card">
            <h2>Argo 临时 / 固定隧道</h2>
            <p class="desc">支持 TCP 与 QUIC 模式回源本地 WS/XHTTP。</p>
            <div style="display:flex;flex-direction:column;gap:11px">
              <div class="field">
                <label for="f-agqc"><span>传输模式</span><span class="key">agqc</span></label>
                <select id="f-agqc" class="select">
                  <option value="http2"${config.argoProtocol === 'http2' ? ' selected' : ''}>TCP 模式(默认)</option>
                  <option value="quic"${config.argoProtocol === 'quic' ? ' selected' : ''}>QUIC 模式</option>
                </select>
              </div>
              <div class="field">
                <label for="f-argo-mode"><span>隧道开关</span><span class="key">argo</span></label>
                <select id="f-argo-mode" class="select">
                  <option value="off"${config.argoMode === 'off' ? ' selected' : ''}>关闭</option>
                  <option value="temp"${config.argoMode === 'temp' ? ' selected' : ''}>临时隧道（TryCloudflare）</option>
                  <option value="fixed"${config.argoMode === 'fixed' ? ' selected' : ''}>固定隧道（域名 + Token）</option>
                </select>
              </div>
              <div class="field">
                <label for="f-argo-target"><span>回源协议</span><span class="key">target</span></label>
                <select id="f-argo-target" class="select">
                  <option value=""${argoTargetVal === '' ? ' selected' : ''}>请选择回源协议</option>
                  <option value="vmpt"${argoTargetVal === 'vmpt' ? ' selected' : ''}>vmpt（VMess-WS）</option>
                  <option value="vwpt"${argoTargetVal === 'vwpt' ? ' selected' : ''}>vwpt（VLESS-WS）</option>
                  <option value="vxpt"${argoTargetVal === 'vxpt' ? ' selected' : ''}>vxpt（VLESS-XHTTP）</option>
                </select>
              </div>
              <div class="field">
                <label for="f-agn"><span>固定隧道域名</span><span class="key">agn</span></label>
                <input id="f-agn" class="input" value="${escapeHtml(config.argoDomain)}" placeholder="Zero Trust 已绑定子域名" />
              </div>
              <div class="field">
                <label for="f-agk"><span>固定隧道 Token</span><span class="key">agk</span></label>
                <input id="f-agk" class="input" value="" placeholder="固定隧道必填，建议在 SSH 中临时传入" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside class="console">
        <div class="console-top">
          <h2>SSH 一键命令终端</h2>
          <div class="radios">
            <label><input type="radio" name="tool" value="curl"${config.commandTool === 'curl' ? ' checked' : ''} />curl</label>
            <label><input type="radio" name="tool" value="wget"${config.commandTool === 'wget' ? ' checked' : ''} />wget</label>
          </div>
        </div>
        <p class="console-desc">复制下方命令在服务器 SSH 回车一次即可；保存后粘贴回此处可自动回填全部参数。</p>
        <textarea id="cmd-out" spellcheck="false"></textarea>
        <div class="actions">
          <button id="btn-copy" class="btn btn-primary">复制命令</button>
          <button id="btn-reset" class="btn">重置</button>
        </div>

        <div class="quick-wrap">
          <p class="quick-title">已安装后的快捷管理命令</p>
          <div class="quick-grid">
            <button class="quick-btn" data-quick="list"><span>节点列表</span><span class="code">list</span></button>
            <button class="quick-btn" data-quick="del"><span>卸载清理</span><span class="code">del</span></button>
            <button class="quick-btn" data-quick="upx"><span>升级 Xray</span><span class="code">upx</span></button>
            <button class="quick-btn" data-quick="ups"><span>升级 sing-box</span><span class="code">ups</span></button>
            <button class="quick-btn" data-quick="upa"><span>升级 Argo</span><span class="code">upa</span></button>
            <button class="quick-btn" data-quick="res"><span>重启服务</span><span class="code">res</span></button>
            <button class="quick-btn full" data-quick="rep"><span>按当前变量重新应用并更新</span><span class="code">rep</span></button>
          </div>
        </div>

        <div class="foot">
          <div>GitHub 仓库：<a href="${repoUrl}" target="_blank" rel="noopener noreferrer">${repoUrl}</a></div>
          <div>运行前可先核对仓库内 <code>manifest.sha256</code>，全部内核均来自官方 Release。</div>
        </div>
      </aside>
    </div>
  </div>

  <div id="toast" class="toast"></div>
  <script>
    (function () {
      const SCRIPT_URL = ${JSON.stringify(scriptUrl)};
      const CMD_ALIAS = ${JSON.stringify(alias)};
      const PROTO_KEYS = ['vlpt','xhpt','vxpt','vwpt','xupt','xcpt','vmpt','hypt','tupt','anpt','snpt','nvpt','arpt','sspt','sopt'];
      const out = document.getElementById('cmd-out');
      const toastEl = document.getElementById('toast');
      let toastTimer;

      function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
      }

      function getTool() {
        const el = document.querySelector('input[name="tool"]:checked');
        return el ? el.value : 'curl';
      }

      function syncTiles() {
        PROTO_KEYS.forEach((k) => {
          const chk = document.querySelector('[data-proto="' + k + '"]');
          const tile = document.querySelector('[data-tile="' + k + '"]');
          if (chk && tile) tile.classList.toggle('is-on', chk.checked);
        });
      }

      function buildCmd(suffix) {
        const vars = [];
        PROTO_KEYS.forEach((k) => {
          const chk = document.querySelector('[data-proto="' + k + '"]');
          const inp = document.querySelector('[data-port="' + k + '"]');
          if (chk && chk.checked) vars.push(k + '="' + (inp.value.trim() || '') + '"');
        });
        const g = (id) => document.getElementById(id).value.trim();
        const hyChk = document.querySelector('[data-proto="hypt"]');
        if (g('f-uuid')) vars.push('uuid="' + g('f-uuid') + '"');
        if (g('f-reym')) vars.push('reym="' + g('f-reym') + '"');
        if (hyChk && hyChk.checked && g('f-hyjpt')) vars.push('hyjpt="' + g('f-hyjpt') + '"');
        if (g('f-cdnym')) vars.push('cdnym="' + g('f-cdnym') + '"');
        if (g('f-cfip')) vars.push('cfip="' + g('f-cfip') + '"');
        if (g('f-warp')) vars.push('warp="' + g('f-warp') + '"');
        if (g('f-ippz') && g('f-ippz') !== 'auto') vars.push('ippz="' + g('f-ippz') + '"');
        if (g('f-oap') === 'yes') vars.push('oap="yes"');
        if (g('f-name')) vars.push('name="' + g('f-name') + '"');
        if (g('f-sub') === 'yes') {
          vars.push('sub="yes"');
          if (g('f-subid')) vars.push('subid="' + g('f-subid') + '"');
          if (g('f-subpt')) vars.push('subpt="' + g('f-subpt') + '"');
        }
        const argoMode = g('f-argo-mode');
        if (argoMode && argoMode !== 'off') {
          vars.push('argo="' + (g('f-argo-target') || 'vmpt') + '"');
          vars.push('argo_mode="' + argoMode + '"');
          if (g('f-agqc') === 'quic') vars.push('agqc="quic"');
          if (argoMode === 'fixed') {
            if (g('f-agn')) vars.push('agn="' + g('f-agn') + '"');
            if (g('f-agk')) vars.push('agk="' + g('f-agk') + '"');
          }
        }
        const prefix = vars.length ? vars.join(' ') + ' ' : '';
        const tail = suffix ? ' ' + suffix : '';
        if (getTool() === 'wget') {
          return prefix + 'bash <(wget -qO- --https-only --secure-protocol=TLSv1_2 ' + SCRIPT_URL + ')' + tail;
        }
        return prefix + "bash <(curl -fsSL --proto '=https' --tlsv1.2 " + SCRIPT_URL + ')' + tail;
      }

      function render() { syncTiles(); out.value = buildCmd(''); }

      function parseBack(text) {
        const re = /\\b([a-zA-Z_][a-zA-Z0-9_]*)=(?:"([^"]*)"|'([^']*)'|([^\\s;|&)]+))/g;
        const pairs = [];
        let m;
        while ((m = re.exec(text)) !== null) pairs.push([m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '']);
        if (!pairs.length) return;
        const hasProto = pairs.some(([k]) => PROTO_KEYS.includes(k));
        if (hasProto) {
          PROTO_KEYS.forEach((k) => {
            document.querySelector('[data-proto="' + k + '"]').checked = false;
            document.querySelector('[data-port="' + k + '"]').value = '';
          });
        }
        pairs.forEach(([k, v]) => {
          if (PROTO_KEYS.includes(k)) {
            document.querySelector('[data-proto="' + k + '"]').checked = true;
            document.querySelector('[data-port="' + k + '"]').value = v;
          } else if (k === 'name') {
            document.getElementById('f-name').value = v;
          } else if (k === 'argo_mode') {
            document.getElementById('f-argo-mode').value = v || 'off';
          } else if (k === 'argo') {
            if (['vmpt','vwpt','vxpt'].includes(v)) {
              document.getElementById('f-argo-target').value = v;
              if (document.getElementById('f-argo-mode').value === 'off') {
                document.getElementById('f-argo-mode').value = 'temp';
              }
            } else if (!v || v === 'off' || v === 'no') {
              document.getElementById('f-argo-mode').value = 'off';
            }
          } else if (document.getElementById('f-' + k)) {
            document.getElementById('f-' + k).value = v;
          }
        });
        syncTiles();
        render();
        toast('已反向解析粘贴的命令参数');
      }

      document.querySelectorAll('[data-port]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const k = inp.getAttribute('data-port');
          const chk = document.querySelector('[data-proto="' + k + '"]');
          if (chk && inp.value.trim() !== '') chk.checked = true;
        });
      });

      const subPtEl = document.getElementById('f-subpt');
      if (subPtEl) {
        subPtEl.addEventListener('input', () => {
          if (subPtEl.value.trim() !== '') document.getElementById('f-sub').value = 'yes';
        });
      }

      document.querySelectorAll('input, select').forEach((el) => {
        if (el.id === 'cmd-out') return;
        el.addEventListener('change', render);
        el.addEventListener('input', render);
      });

      out.addEventListener('paste', () => {
        setTimeout(() => parseBack(out.value), 10);
      });

      document.querySelectorAll('[data-quick]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const act = btn.getAttribute('data-quick');
          const cmd = act === 'rep' ? buildCmd('rep') : CMD_ALIAS + ' ' + act;
          out.value = cmd;
          try { await navigator.clipboard.writeText(cmd); } catch {}
          toast('已复制快捷命令：' + (act === 'rep' ? 'rep 更新命令' : cmd));
        });
      });

      document.getElementById('btn-copy').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(out.value);
          toast('已复制一键 SSH 命令');
        } catch {
          out.select();
          document.execCommand('copy');
          toast('已复制一键 SSH 命令');
        }
      });

      document.getElementById('btn-reset').addEventListener('click', () => {
        PROTO_KEYS.forEach((k) => {
          document.querySelector('[data-proto="' + k + '"]').checked = false;
          document.querySelector('[data-port="' + k + '"]').value = '';
        });
        ['f-uuid','f-name','f-reym','f-hyjpt','f-cdnym','f-cfip','f-subid','f-subpt','f-agn','f-agk'].forEach((id) => {
          document.getElementById(id).value = '';
        });
        document.getElementById('f-warp').value = '';
        document.getElementById('f-ippz').value = 'auto';
        document.getElementById('f-oap').value = 'no';
        document.getElementById('f-sub').value = 'no';
        document.getElementById('f-agqc').value = 'http2';
        document.getElementById('f-argo-mode').value = 'off';
        document.getElementById('f-argo-target').value = '';
        render();
        toast('已清空全部参数');
      });

      render();
    })();
  </script>
</body>
</html>
`;
}
