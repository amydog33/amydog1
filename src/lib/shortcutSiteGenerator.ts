import {
  SINGBOX_PROTOCOLS,
  WARP_COMBO_OPTIONS,
  XRAY_PROTOCOLS,
  type ArgoSbxConfig,
} from '../types/argosbx.ts';
import { normalizeRepoRawBase } from './crypto.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 生成可独立部署到 GitHub Pages / Cloudflare Pages 的私有 ArgoSBX 快捷网站 index.html
 * 1:1 复刻交互式一键命令生成器布局，零第三方作者引用，强制 HTTPS TLS 1.2+
 */
export function buildStandaloneShortcutHtml(config: ArgoSbxConfig): string {
  const rawBase = normalizeRepoRawBase(config.repoUrl, config.repoBranch);
  const alias = escapeHtml(config.commandAlias.trim() || 'asbx');
  const repoUrl = escapeHtml(config.repoUrl.trim());
  const scriptUrl = escapeHtml(`${rawBase}/argosbx.sh`);

  const xrayRows = XRAY_PROTOCOLS.map(
    (p) => `          <label class="proto-row">
            <span class="proto-check">
              <input type="checkbox" data-proto="${p.key}"${config[p.key].enabled ? ' checked' : ''} />
              <span class="proto-name">${escapeHtml(p.label)}</span>
              <span class="tag">${p.key}</span>
            </span>
            <input type="text" class="input" data-port="${p.key}" value="${config[p.key].enabled ? config[p.key].port : ''}" placeholder="${escapeHtml(p.placeholder)}" />
          </label>`,
  ).join('\n');

  const sbRows = SINGBOX_PROTOCOLS.map(
    (p) => `          <label class="proto-row">
            <span class="proto-check">
              <input type="checkbox" data-proto="${p.key}"${config[p.key].enabled ? ' checked' : ''} />
              <span class="proto-name">${escapeHtml(p.label)}</span>
              <span class="tag">${p.key}</span>
            </span>
            <input type="text" class="input" data-port="${p.key}" value="${config[p.key].enabled ? config[p.key].port : ''}" placeholder="${escapeHtml(p.placeholder)}" />
          </label>`,
  ).join('\n');

  const warpOpts = WARP_COMBO_OPTIONS.map(
    (o) => `            <option value="${o.value}"${config.warpMode === o.value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`,
  ).join('\n');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>私域 ArgoSBX — 自控一键无交互命令生成器</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b1120;
      --card: #111827;
      --card-2: #0f172a;
      --border: #1e293b;
      --border-focus: #3b82f6;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 16px 40px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    .wrap { max-width: 1180px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 2px 6px; }
    .hero h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
    .hero p { margin: 4px 0 0; font-size: 12px; color: var(--muted); }
    .grid { display: grid; grid-template-columns: 1fr; gap: 16px; }
    @media (min-width: 960px) { .grid { grid-template-columns: 1.05fr 0.95fr; } }
    .stack { display: flex; flex-direction: column; gap: 16px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
    }
    .card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
    .card h2 { margin: 0; font-size: 15px; font-weight: 600; color: #f8fafc; }
    .sub-head { margin: 14px 0 8px; font-size: 13px; font-weight: 600; color: #cbd5e1; }
    .proto-list { display: flex; flex-direction: column; gap: 8px; }
    .proto-row { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 10px; align-items: center; }
    @media (max-width: 560px) { .proto-row { grid-template-columns: 1fr; } }
    .proto-check { display: flex; align-items: center; gap: 8px; min-width: 0; cursor: pointer; }
    .proto-name { font-size: 13px; color: #e2e8f0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tag {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      border: 1px solid #334155;
      background: #0f172a;
      color: #93c5fd;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      flex-shrink: 0;
    }
    .field-row { display: grid; grid-template-columns: 165px minmax(0, 1fr); gap: 10px; align-items: center; margin-bottom: 9px; }
    .field-row:last-child { margin-bottom: 0; }
    @media (max-width: 560px) { .field-row { grid-template-columns: 1fr; gap: 4px; } }
    .field-label { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #cbd5e1; }
    .input, .select, textarea {
      width: 100%;
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 10px;
      color: #f8fafc;
      font-size: 12.5px;
      outline: none;
    }
    .input:focus, .select:focus, textarea:focus { border-color: var(--border-focus); }
    input[type="checkbox"], input[type="radio"] { accent-color: var(--accent); }
    .quick-bar { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 7px 13px;
      border-radius: 8px;
      border: 1px solid #334155;
      background: #1e293b;
      color: #f1f5f9;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      transition: background .15s, border-color .15s;
    }
    .btn:hover { background: #334155; border-color: #475569; }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); }
    textarea {
      min-height: 112px;
      resize: vertical;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      line-height: 1.55;
      color: #dbeafe;
    }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
    .radios { display: flex; align-items: center; gap: 14px; font-size: 13px; }
    .radios label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
    .foot { font-size: 12px; color: var(--muted); display: flex; flex-direction: column; gap: 4px; }
    .foot a { color: #60a5fa; text-decoration: none; }
    .foot a:hover { text-decoration: underline; }
    .toast {
      position: fixed; right: 20px; bottom: 20px; padding: 9px 14px;
      background: #1e293b; border: 1px solid #3b82f6; border-radius: 8px;
      color: #f8fafc; font-size: 12.5px; opacity: 0; pointer-events: none; transition: opacity .2s;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div>
        <h1>私域 ArgoSBX 一键命令生成器</h1>
        <p>自控仓库：${repoUrl} · 强制 HTTPS TLS 1.2+ · 零第三方作者域名依赖</p>
      </div>
      <div class="tag">命令别名: ${alias}</div>
    </div>

    <div class="grid">
      <div class="card">
        <h2>Xray 可选协议：</h2>
        <div class="proto-list">
${xrayRows}
        </div>
        <div class="sub-head">Singbox 可选协议：</div>
        <div class="proto-list">
${sbRows}
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <h2>基础参数与 WARP 出站</h2>
          <div class="field-row">
            <span class="field-label">UUID 密码 <span class="tag">uuid</span></span>
            <input id="f-uuid" class="input" value="${escapeHtml(config.uuid)}" placeholder="留空则部署时在 VPS 本地随机生成" />
          </div>
          <div class="field-row">
            <span class="field-label">Reality 域名 <span class="tag">reym</span></span>
            <input id="f-reym" class="input" value="${escapeHtml(config.reym)}" placeholder="www.microsoft.com" />
          </div>
          <div class="field-row">
            <span class="field-label">Hysteria2 端口跳跃 <span class="tag">hyjpt</span></span>
            <input id="f-hyjpt" class="input" value="${escapeHtml(config.hyjpt)}" placeholder="支持多个范围端口与单端口混用（空格间隔）" />
          </div>
          <div class="field-row">
            <span class="field-label">CF 解析 IP 的域名 <span class="tag">cdnym</span></span>
            <input id="f-cdnym" class="input" value="${escapeHtml(config.cdnym)}" placeholder="Vmess-ws / Vless-xhttp-ws 回源 CDN 时可用" />
          </div>
          <div class="field-row">
            <span class="field-label">优选 IP / 域名 <span class="tag">cfip</span></span>
            <input id="f-cfip" class="input" value="${escapeHtml(config.cfip)}" placeholder="www.visa.com.sg" />
          </div>
          <div class="field-row">
            <span class="field-label">套 WARP-IP 出站 <span class="tag">warp</span></span>
            <select id="f-warp" class="select">
${warpOpts}
            </select>
          </div>
          <div class="field-row">
            <span class="field-label">IPv4/IPv6 配置导出 <span class="tag">ippz</span></span>
            <select id="f-ippz" class="select">
              <option value="auto"${config.ippz === 'auto' ? ' selected' : ''}>默认 自动</option>
              <option value="ipv4"${config.ippz === 'ipv4' ? ' selected' : ''}>优先 IPv4</option>
              <option value="ipv6"${config.ippz === 'ipv6' ? ' selected' : ''}>优先 IPv6</option>
            </select>
          </div>
          <div class="field-row">
            <span class="field-label">当前系统开放所有端口 <span class="tag">oap</span></span>
            <select id="f-oap" class="select">
              <option value="no"${!config.openAllPorts ? ' selected' : ''}>默认 关闭</option>
              <option value="yes"${config.openAllPorts ? ' selected' : ''}>开启（需注意防火墙安全）</option>
            </select>
          </div>
          <div class="field-row">
            <span class="field-label">导出节点名称前缀 <span class="tag">name</span></span>
            <input id="f-name" class="input" value="${escapeHtml(config.nodeName)}" placeholder="留空则默认协议名前缀" />
          </div>
        </div>

        <div class="card">
          <h2>Clash/Mihomo、Singbox、聚合单节点的订阅链接设置：</h2>
          <div class="field-row">
            <span class="field-label">启用订阅链接 <span class="tag">sub</span></span>
            <select id="f-sub" class="select">
              <option value="no"${!config.subEnabled ? ' selected' : ''}>默认 关闭（仅显示单节点分享链接）</option>
              <option value="yes"${config.subEnabled ? ' selected' : ''}>开启本地订阅（127.0.0.1 回环）</option>
            </select>
          </div>
          <div class="field-row">
            <span class="field-label">订阅链接密码 <span class="tag">subid</span></span>
            <input id="f-subid" class="input" value="${escapeHtml(config.subId)}" placeholder="留空则默认 UUID 路径密码" />
          </div>
          <div class="field-row">
            <span class="field-label">订阅链接端口 <span class="tag">subpt</span></span>
            <input id="f-subpt" class="input" value="${escapeHtml(String(config.subPort))}" placeholder="留空则随机端口" />
          </div>
        </div>

        <div class="card">
          <div class="card-head" style="margin-bottom:10px">
            <h2>Argo 临时/固定隧道 CDN：</h2>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:12px;color:var(--muted)">模式 <span class="tag">agqc</span></span>
              <select id="f-agqc" class="select" style="width:140px">
                <option value="http2"${config.argoProtocol === 'http2' ? ' selected' : ''}>TCP 模式(默认)</option>
                <option value="quic"${config.argoProtocol === 'quic' ? ' selected' : ''}>QUIC 模式</option>
              </select>
            </div>
          </div>
          <div class="field-row">
            <span class="field-label">启用 Argo 隧道开关 <span class="tag">argo</span></span>
            <select id="f-argo-mode" class="select">
              <option value="off"${config.argoMode === 'off' ? ' selected' : ''}>默认 关闭</option>
              <option value="temp"${config.argoMode === 'temp' ? ' selected' : ''}>临时隧道（TryCloudflare）</option>
              <option value="fixed"${config.argoMode === 'fixed' ? ' selected' : ''}>固定隧道（域名 + Token）</option>
            </select>
          </div>
          <div class="field-row">
            <span class="field-label">回源目标协议 <span class="tag">target</span></span>
            <select id="f-argo-target" class="select">
              <option value="vmpt"${config.argoTarget === 'vmpt' ? ' selected' : ''}>vmpt（VMess-WS）</option>
              <option value="vwpt"${config.argoTarget === 'vwpt' ? ' selected' : ''}>vwpt（VLESS-WS）</option>
              <option value="vxpt"${config.argoTarget === 'vxpt' ? ' selected' : ''}>vxpt（VLESS-XHTTP）</option>
            </select>
          </div>
          <div class="field-row">
            <span class="field-label">固定隧道 CF 域名 <span class="tag">agn</span></span>
            <input id="f-agn" class="input" value="${escapeHtml(config.argoDomain)}" placeholder="联网-Tunnels 已设置的子域名，留空则临时隧道" />
          </div>
          <div class="field-row">
            <span class="field-label">固定隧道 Token <span class="tag">agk</span></span>
            <input id="f-agk" class="input" value="" placeholder="建议在 SSH 中临时传入，切勿公开提交" />
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>如已安装脚本，可用以下快捷方式：</h2></div>
      <div class="quick-bar">
        <button class="btn" data-quick="list">节点显示命令：list</button>
        <button class="btn" data-quick="del">卸载脚本命令：del</button>
        <button class="btn" data-quick="upx">升级Xray内核：upx</button>
        <button class="btn" data-quick="ups">升级Singbox内核：ups</button>
        <button class="btn" data-quick="upa">升级Argo内核：upa</button>
        <button class="btn" data-quick="res">重启脚本命令：res</button>
        <button class="btn" data-quick="rep">调整并更新脚本（注：所有变量设置完成后再点击）：rep</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>复制下方命令到服务器 SSH 回车一次即可。建议保存该命令，后续可粘贴回这里直接修改配置。</h2></div>
      <div class="toolbar">
        <div class="radios">
          <span>命令类型选择：</span>
          <label><input type="radio" name="tool" value="curl"${config.commandTool === 'curl' ? ' checked' : ''} /> curl</label>
          <label><input type="radio" name="tool" value="wget"${config.commandTool === 'wget' ? ' checked' : ''} /> wget</label>
        </div>
      </div>
      <textarea id="cmd-out" spellcheck="false"></textarea>
      <div class="actions">
        <button id="btn-reset" class="btn">重置</button>
        <button id="btn-copy" class="btn btn-primary">复制</button>
      </div>
      <div class="foot" style="margin-top:12px">
        <div>私有仓库地址：<a href="${repoUrl}" target="_blank" rel="noopener noreferrer">${repoUrl}</a></div>
        <div>提示：在脚本下载前可先核对 <code>manifest.sha256</code>，所有内核仅从官方 Release 拉取。</div>
      </div>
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

      function buildCmd(suffix) {
        const vars = [];
        PROTO_KEYS.forEach((k) => {
          const chk = document.querySelector('[data-proto="' + k + '"]');
          const inp = document.querySelector('[data-port="' + k + '"]');
          if (chk && chk.checked) vars.push(k + '="' + (inp.value.trim() || '') + '"');
        });
        const g = (id) => document.getElementById(id).value.trim();
        if (g('f-uuid')) vars.push('uuid="' + g('f-uuid') + '"');
        if (g('f-reym') && g('f-reym') !== 'www.microsoft.com') vars.push('reym="' + g('f-reym') + '"');
        if (g('f-hyjpt')) vars.push('hyjpt="' + g('f-hyjpt') + '"');
        if (g('f-cdnym')) vars.push('cdnym="' + g('f-cdnym') + '"');
        if (g('f-cfip') && g('f-cfip') !== 'www.visa.com.sg') vars.push('cfip="' + g('f-cfip') + '"');
        if (g('f-warp')) vars.push('warp="' + g('f-warp') + '"');
        if (g('f-ippz') !== 'auto') vars.push('ippz="' + g('f-ippz') + '"');
        if (g('f-oap') === 'yes') vars.push('oap="yes"');
        if (g('f-name')) vars.push('name="' + g('f-name') + '"');
        if (g('f-sub') === 'yes') {
          vars.push('sub="yes"');
          if (g('f-subid')) vars.push('subid="' + g('f-subid') + '"');
          if (g('f-subpt')) vars.push('subpt="' + g('f-subpt') + '"');
        }
        const argoMode = g('f-argo-mode');
        if (argoMode !== 'off') {
          vars.push('argo="' + g('f-argo-target') + '"');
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

      function render() { out.value = buildCmd(''); }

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
          });
        }
        pairs.forEach(([k, v]) => {
          if (PROTO_KEYS.includes(k)) {
            document.querySelector('[data-proto="' + k + '"]').checked = true;
            document.querySelector('[data-port="' + k + '"]').value = v;
          } else if (document.getElementById('f-' + k)) {
            document.getElementById('f-' + k).value = v;
          } else if (k === 'name') {
            document.getElementById('f-name').value = v;
          } else if (k === 'argo_mode') {
            document.getElementById('f-argo-mode').value = v;
          } else if (k === 'argo' && ['vmpt','vwpt','vxpt'].includes(v)) {
            document.getElementById('f-argo-target').value = v;
          }
        });
        toast('已反向解析粘贴的命令参数');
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
        window.location.reload();
      });

      render();
    })();
  </script>
</body>
</html>
`;
}
