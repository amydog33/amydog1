import {
  REALITY_SNI_PRESETS,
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

  const renderTile = (p: (typeof XRAY_PROTOCOLS)[number], engine: 'xray' | 'singbox', engineLabel: string) => `          <div class="tile${config[p.key].enabled ? ' is-on' : ''}" data-tile="${p.key}" data-engine="${engine}">
            <label class="tile-head">
              <input type="checkbox" data-proto="${p.key}"${config[p.key].enabled ? ' checked' : ''} />
              <span class="tile-meta">
                <span class="tile-name">${escapeHtml(p.label)}</span>
                <span class="tile-sub"><span class="key">${p.key}</span> · ${engineLabel} · <span class="note">${escapeHtml(p.note)}</span></span>
              </span>
            </label>
            <div class="tile-port">
              <span>端口</span>
              <div class="port-wrap">
                <input type="text" inputmode="numeric" maxlength="5" class="port-in" data-port="${p.key}" value="${config[p.key].enabled && config[p.key].port > 0 ? config[p.key].port : ''}" placeholder="${escapeHtml(p.placeholder)}" />
                <button type="button" class="port-clear" data-clear="${p.key}" title="清空端口改为随机">×</button>
              </div>
            </div>
          </div>`;

  const xrayRows = XRAY_PROTOCOLS.map((p) => renderTile(p, 'xray', 'Xray')).join('\n');
  const sbRows = SINGBOX_PROTOCOLS.map((p) => renderTile(p, 'singbox', 'sing-box')).join('\n');

  const warpOpts = WARP_COMBO_OPTIONS.map(
    (o) => `            <option value="${o.value}"${config.warpMode === o.value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`,
  ).join('\n');

  const trimmedReym = config.reym.trim();
  const reymPresetVal =
    trimmedReym === '' || trimmedReym === 'www.microsoft.com'
      ? ''
      : REALITY_SNI_PRESETS.some((p) => p.value === trimmedReym)
        ? trimmedReym
        : '__custom__';
  const reymOpts = [
    ...REALITY_SNI_PRESETS.map(
      (o) => `                <option value="${escapeHtml(o.value)}"${reymPresetVal === o.value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`,
    ),
    `                <option value="__custom__"${reymPresetVal === '__custom__' ? ' selected' : ''}>自定义域名（下方输入）</option>`,
  ].join('\n');

  const argoTargetVal = config.argoMode === 'off' ? 'vmpt' : config.argoTarget;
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
      --danger-border: rgba(244, 63, 94, 0.65);
      --danger-bg: rgba(76, 5, 25, 0.35);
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
    @media (min-width: 1024px) { .layout { grid-template-columns: minmax(0, 1fr) 410px; align-items: start; } }
    .left { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
    .card {
      background: var(--paper); border: 1px solid var(--border); border-radius: 16px; padding: 18px 20px;
    }
    .card-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .card h2 { margin: 0 0 4px; font-size: 15px; font-weight: 700; color: var(--ink); }
    .desc { margin: 0; font-size: 12px; color: var(--muted); }
    .tabs {
      display: inline-flex; background: var(--paper-soft); border: 1px solid var(--border-strong);
      border-radius: 8px; padding: 2px; gap: 2px;
    }
    .tab-btn {
      border: 0; background: transparent; color: var(--muted); font-size: 11.5px; font-weight: 500;
      padding: 5px 10px; border-radius: 6px; cursor: pointer;
    }
    .tab-btn.active { background: var(--accent); color: #05221a; font-weight: 700; }
    .preset-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 12px;
      padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--paper-soft);
    }
    .preset-label { font-size: 11px; color: var(--muted); font-weight: 500; margin-right: 2px; }
    .preset-btn {
      border: 1px solid var(--border-strong); background: var(--paper); color: #d1e0d9;
      border-radius: 6px; padding: 4px 9px; font-size: 11px; font-weight: 500; cursor: pointer;
      transition: border-color .15s, background .15s, color .15s;
    }
    .preset-btn:hover { border-color: var(--accent-border); background: var(--accent-soft); color: var(--console-mint); }
    .preset-clear {
      margin-left: auto; border: 1px solid var(--border-strong); background: transparent; color: var(--muted);
      border-radius: 6px; padding: 4px 9px; font-size: 11px; cursor: pointer; display: none;
    }
    .preset-clear.show { display: inline-flex; }
    .preset-clear:hover { border-color: var(--danger-border); color: #fda4af; }
    .proto-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 600px) { .proto-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (min-width: 1240px) { .proto-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    .tile {
      border: 1px solid var(--border); background: var(--paper-soft); border-radius: 12px; padding: 11px 12px;
      transition: border-color .15s, background .15s;
    }
    .tile.hidden { display: none; }
    .tile:hover { border-color: var(--border-strong); }
    .tile.is-on { border-color: var(--accent-border); background: var(--accent-soft); }
    .tile.is-err { border-color: var(--danger-border); background: var(--danger-bg); }
    .tile-head { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; }
    .tile-head input[type="checkbox"] { margin-top: 2px; accent-color: var(--accent); flex-shrink: 0; }
    .tile-meta { min-width: 0; }
    .tile-name { display: block; font-size: 12.5px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tile-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 10.5px; color: var(--muted); margin-top: 2px; }
    .tile-sub .note { color: #7e988d; }
    .key { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; color: var(--console-mint); }
    .tile-port { display: flex; align-items: center; gap: 6px; margin-top: 9px; font-size: 11px; color: var(--muted); }
    .tile-port > span { flex-shrink: 0; white-space: nowrap; }
    .port-wrap { position: relative; flex: 1; }
    .port-in {
      width: 100%; padding: 5px 22px 5px 8px; border-radius: 7px; border: 1px solid var(--border-strong);
      background: var(--console-well); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--ink);
    }
    .port-clear {
      position: absolute; right: 5px; top: 50%; transform: translateY(-50%);
      border: 0; background: transparent; color: #7b9288; font-size: 13px; line-height: 1; cursor: pointer; display: none;
    }
    .port-wrap.has-val .port-clear { display: block; }
    .port-clear:hover { color: var(--ink); }
    .port-in::placeholder, .input::placeholder, textarea::placeholder { color: #5f746b; }
    .port-in:focus, .input:focus, .select:focus { outline: none; border-color: var(--accent); }
    .dup-warn {
      display: none; margin-top: 12px; padding: 8px 12px; border-radius: 8px;
      border: 1px solid var(--danger-border); background: var(--danger-bg); color: #fecdd3; font-size: 12px;
    }
    .dup-warn.show { display: block; }
    .fields-2 { display: grid; grid-template-columns: 1fr; gap: 12px; margin-top: 12px; }
    @media (min-width: 640px) { .fields-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .span-2 { grid-column: 1 / -1; }
    .field label {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12px; font-weight: 500; color: #c7d6cf; margin-bottom: 4px;
    }
    .in-row { display: flex; gap: 6px; }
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
    .console-desc { margin: 8px 0 10px; font-size: 11.5px; color: var(--muted); line-height: 1.5; }
    textarea {
      width: 100%; min-height: 138px; resize: vertical;
      background: var(--console-well); border: 1px solid var(--console-border); border-radius: 10px;
      padding: 11px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px; line-height: 1.55; color: var(--console-mint); outline: none;
    }
    textarea:focus { border-color: var(--accent); }
    .cmd-meta {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      margin-top: 8px; font-size: 11px; color: var(--muted);
    }
    .link-btn {
      border: 0; background: transparent; color: var(--console-mint); font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px; cursor: pointer; padding: 0; display: none;
    }
    .link-btn.show { display: inline; }
    .link-btn:hover { text-decoration: underline; }
    .actions { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; margin-top: 8px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 8px 12px; border-radius: 8px; border: 1px solid var(--console-border);
      background: #17231f; color: #dbe8e1; font-size: 12px; font-weight: 500; cursor: pointer;
      transition: background .15s, border-color .15s; white-space: nowrap;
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
          <p>单一公开 GitHub 仓库托管 · 15 协议全兼容 · 强制 HTTPS TLS 1.2+</p>
        </div>
      </div>
      <div class="hero-meta">命令别名: ${alias}</div>
    </div>

    <div class="layout">
      <div class="left">
        <div class="card">
          <div class="card-head">
            <div>
              <h2>代理协议矩阵（6 Xray + 9 sing-box）</h2>
              <p class="desc">默认全部留空未勾选；直接填端口即自动勾选（仅勾选留空则部署时自动分配随机端口）。</p>
            </div>
            <div class="tabs">
              <button type="button" class="tab-btn active" data-filter="all">全部 (<span id="cnt-all">0</span>/15)</button>
              <button type="button" class="tab-btn" data-filter="xray">Xray (<span id="cnt-xray">0</span>/6)</button>
              <button type="button" class="tab-btn" data-filter="singbox">sing-box (<span id="cnt-sb">0</span>/9)</button>
            </div>
          </div>

          <div class="preset-bar">
            <span class="preset-label">快捷组合：</span>
            <button type="button" class="preset-btn" data-preset="direct-dual">直连双拼 (Reality + HY2)</button>
            <button type="button" class="preset-btn" data-preset="cdn-argo">Argo 防失联 (VMess + 临时隧道)</button>
            <button type="button" class="preset-btn" data-preset="reality-suite">双核抗封锁 (VLESS + AnyTLS Reality)</button>
            <button type="button" class="preset-btn" data-preset="classic-quad">经典直连四件套</button>
            <button type="button" id="btn-clear-protos" class="preset-clear">清空已选</button>
          </div>

          <div class="proto-grid">
${xrayRows}
${sbRows}
          </div>
          <div id="dup-warn" class="dup-warn"></div>
        </div>

        <div class="card">
          <h2>核心参数与 15 种 WARP 出站组合</h2>
          <p class="desc">所有参数默认留空，按需填写；敏感参数建议留在命令行中临时传入。</p>
          <div class="fields-2">
            <div class="field span-2">
              <label for="f-uuid"><span>UUID 密码</span><span class="key">uuid</span></label>
              <div class="in-row">
                <input id="f-uuid" class="input" value="${escapeHtml(config.uuid)}" placeholder="留空则部署时在 VPS 本地随机生成" />
                <button type="button" id="btn-gen-uuid" class="btn">随机</button>
              </div>
            </div>
            <div class="field">
              <label for="f-warp"><span>套 WARP-IP 出站</span><span class="key">warp</span></label>
              <select id="f-warp" class="select">
${warpOpts}
              </select>
            </div>
            <div class="field">
              <label for="f-name"><span>节点名称</span><span class="key">name</span></label>
              <input id="f-name" class="input" value="${escapeHtml(config.nodeName)}" placeholder="输入则直接用作节点名（不加后缀）" />
            </div>
            <div class="field">
              <label for="f-reym-preset"><span>Reality 伪装域名</span><span class="key">reym</span></label>
              <select id="f-reym-preset" class="select" aria-label="Reality 伪装域名列表">
${reymOpts}
              </select>
              <input id="f-reym" class="input" style="margin-top:6px" value="${escapeHtml(config.reym)}" placeholder="留空默认 www.microsoft.com（或选上方列表）" aria-label="自定义 Reality 伪装域名" />
            </div>
            <div class="field">
              <label for="f-hyjpt"><span>Hysteria2 端口跳跃</span><span class="key">hyjpt</span></label>
              <input id="f-hyjpt" class="input" value="${escapeHtml(config.hyjpt)}" placeholder="例：24500-24550（填后自动勾选 hypt）" />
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
            <div style="display:flex;flex-direction:column;gap:11px;margin-top:12px">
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
                <input id="f-subpt" type="text" inputmode="numeric" maxlength="5" class="input" value="${escapeHtml(subPortVal)}" placeholder="留空默认 18080" />
              </div>
            </div>
          </div>

          <div class="card">
            <h2>Argo 临时 / 固定隧道</h2>
            <p class="desc">开启隧道时会自动勾选对应回源协议（TCP/QUIC）。</p>
            <div style="display:flex;flex-direction:column;gap:11px;margin-top:12px">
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
                <input id="f-agk" type="password" class="input" value="" placeholder="固定隧道必填，建议在 SSH 中临时传入" />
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
        <p class="console-desc">复制下方命令在服务器 SSH 回车一次即可；支持粘贴任意历史命令自动反向回填。</p>
        <textarea id="cmd-out" spellcheck="false"></textarea>
        <div class="cmd-meta">
          <span id="cmd-summary">当前参数：0 项 · 全默认留空</span>
          <button type="button" id="btn-copy-vars" class="link-btn">仅复制变量</button>
        </div>
        <div class="actions">
          <button id="btn-copy" class="btn btn-primary">复制命令</button>
          <button id="btn-parse" class="btn">反向解析</button>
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
      const XRAY_KEYS = ['vlpt','xhpt','vxpt','vwpt','xupt','xcpt'];
      const PROTO_ALIASES = {
        vlpt: 'vlpt', vless: 'vlpt', vl_pt: 'vlpt',
        xhpt: 'xhpt', xhttp: 'xhpt', xh_pt: 'xhpt',
        vxpt: 'vxpt', vless_xhttp: 'vxpt',
        vwpt: 'vwpt', vlws: 'vwpt', vless_ws: 'vwpt',
        xupt: 'xupt', xcpt: 'xcpt',
        vmpt: 'vmpt', vmess: 'vmpt', vm_pt: 'vmpt',
        hypt: 'hypt', hy2: 'hypt', hysteria2: 'hypt',
        tupt: 'tupt', tuic: 'tupt',
        anpt: 'anpt', anytls: 'anpt',
        snpt: 'snpt', snell: 'snpt',
        nvpt: 'nvpt', naive: 'nvpt',
        arpt: 'arpt', any_reality: 'arpt',
        sspt: 'sspt', ss: 'sspt', ss2022: 'sspt',
        sopt: 'sopt', socks: 'sopt', socks5: 'sopt'
      };
      const out = document.getElementById('cmd-out');
      const toastEl = document.getElementById('toast');
      const summaryEl = document.getElementById('cmd-summary');
      const copyVarsBtn = document.getElementById('btn-copy-vars');
      const clearProtosBtn = document.getElementById('btn-clear-protos');
      const dupWarnEl = document.getElementById('dup-warn');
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
        let allOn = 0, xrayOn = 0, sbOn = 0;
        const portMap = new Map();
        const dupPorts = new Set();

        PROTO_KEYS.forEach((k) => {
          const chk = document.querySelector('[data-proto="' + k + '"]');
          const inp = document.querySelector('[data-port="' + k + '"]');
          const wrap = inp ? inp.closest('.port-wrap') : null;
          if (wrap) wrap.classList.toggle('has-val', Boolean(inp.value.trim()));
          if (chk && chk.checked) {
            allOn += 1;
            if (XRAY_KEYS.includes(k)) xrayOn += 1; else sbOn += 1;
            const pv = inp.value.trim();
            if (pv) {
              const pn = Number(pv);
              if (Number.isInteger(pn) && pn >= 1 && pn <= 65535) {
                if (portMap.has(pn)) dupPorts.add(pn);
                portMap.set(pn, k);
              }
            }
          }
        });

        PROTO_KEYS.forEach((k) => {
          const chk = document.querySelector('[data-proto="' + k + '"]');
          const inp = document.querySelector('[data-port="' + k + '"]');
          const tile = document.querySelector('[data-tile="' + k + '"]');
          if (!chk || !tile) return;
          const pv = inp ? inp.value.trim() : '';
          const pn = Number(pv);
          const badRange = Boolean(pv) && (!Number.isInteger(pn) || pn < 1 || pn > 65535);
          const isDup = chk.checked && Boolean(pv) && dupPorts.has(pn);
          tile.classList.toggle('is-on', chk.checked && !badRange && !isDup);
          tile.classList.toggle('is-err', badRange || isDup);
        });

        document.getElementById('cnt-all').textContent = String(allOn);
        document.getElementById('cnt-xray').textContent = String(xrayOn);
        document.getElementById('cnt-sb').textContent = String(sbOn);
        clearProtosBtn.classList.toggle('show', allOn > 0);

        if (dupPorts.size > 0) {
          dupWarnEl.textContent = '检测到重复监听端口：' + Array.from(dupPorts).join(', ') + '，请调整避免冲突。';
          dupWarnEl.classList.add('show');
        } else {
          dupWarnEl.classList.remove('show');
        }
        return { allOn };
      }

      function escShell(s) {
        var bt = String.fromCharCode(96);
        return String(s)
          .replace(/[\\r\\n\\0]/g, '')
          .split('\\\\').join('\\\\\\\\')
          .split('"').join('\\\\"')
          .split('$').join('\\\\$')
          .split(bt).join('\\\\' + bt);
      }

      function collectVars() {
        const vars = [];
        PROTO_KEYS.forEach((k) => {
          const chk = document.querySelector('[data-proto="' + k + '"]');
          const inp = document.querySelector('[data-port="' + k + '"]');
          if (chk && chk.checked) vars.push(k + '="' + escShell(inp.value.trim() || '') + '"');
        });
        const g = (id) => document.getElementById(id).value.trim();
        const hyChk = document.querySelector('[data-proto="hypt"]');
        if (g('f-uuid')) vars.push('uuid="' + escShell(g('f-uuid')) + '"');
        if (g('f-reym')) vars.push('reym="' + escShell(g('f-reym')) + '"');
        if (hyChk && hyChk.checked && g('f-hyjpt')) vars.push('hyjpt="' + escShell(g('f-hyjpt')) + '"');
        if (g('f-cdnym')) vars.push('cdnym="' + escShell(g('f-cdnym')) + '"');
        if (g('f-cfip')) vars.push('cfip="' + escShell(g('f-cfip')) + '"');
        if (g('f-warp')) vars.push('warp="' + escShell(g('f-warp')) + '"');
        if (g('f-ippz') && g('f-ippz') !== 'auto') vars.push('ippz="' + escShell(g('f-ippz')) + '"');
        if (g('f-oap') === 'yes') vars.push('oap="yes"');
        if (g('f-name')) vars.push('name="' + escShell(g('f-name')) + '"');
        if (g('f-sub') === 'yes') {
          vars.push('sub="yes"');
          if (g('f-subid')) vars.push('subid="' + escShell(g('f-subid')) + '"');
          if (g('f-subpt')) vars.push('subpt="' + escShell(g('f-subpt')) + '"');
        }
        const argoMode = g('f-argo-mode');
        if (argoMode && argoMode !== 'off') {
          vars.push('argo="' + escShell(g('f-argo-target') || 'vmpt') + '"');
          vars.push('argo_mode="' + escShell(argoMode) + '"');
          if (g('f-agqc') === 'quic') vars.push('agqc="quic"');
          if (argoMode === 'fixed') {
            if (g('f-agn')) vars.push('agn="' + escShell(g('f-agn')) + '"');
            if (g('f-agk')) vars.push('agk="' + escShell(g('f-agk')) + '"');
          }
        }
        return vars;
      }

      function buildCmd(suffix) {
        const vars = collectVars();
        const prefix = vars.length ? vars.join(' ') + ' ' : '';
        const tail = suffix ? ' ' + suffix : '';
        if (getTool() === 'wget') {
          return prefix + 'bash <(wget -qO- --https-only --secure-protocol=TLSv1_2 ' + SCRIPT_URL + ')' + tail;
        }
        return prefix + "bash <(curl -fsSL --proto '=https' --tlsv1.2 " + SCRIPT_URL + ')' + tail;
      }

      function render() {
        const { allOn } = syncTiles();
        const vars = collectVars();
        out.value = buildCmd('');
        summaryEl.textContent = '当前参数：' + vars.length + ' 项' + (allOn > 0 ? ' · ' + allOn + ' 协议' : ' · 全默认留空');
        copyVarsBtn.classList.toggle('show', vars.length > 0);
      }

      function ensureArgoTargetChecked() {
        const mode = document.getElementById('f-argo-mode').value;
        const target = document.getElementById('f-argo-target').value || 'vmpt';
        if (mode !== 'off') {
          const chk = document.querySelector('[data-proto="' + target + '"]');
          if (chk) chk.checked = true;
        }
      }

      const REYM_PRESET_VALUES = ${JSON.stringify(REALITY_SNI_PRESETS.map((p) => p.value).filter(Boolean))};
      function syncReymSelect() {
        const inp = document.getElementById('f-reym');
        const sel = document.getElementById('f-reym-preset');
        if (!inp || !sel) return;
        const v = inp.value.trim();
        if (!v || v === 'www.microsoft.com') sel.value = '';
        else if (REYM_PRESET_VALUES.includes(v)) sel.value = v;
        else sel.value = '__custom__';
      }

      function parseBack(text) {
        const re = /\\b([a-zA-Z_][a-zA-Z0-9_]*)=(?:"([^"]*)"|'([^']*)'|([^\\s;|&)]+))/g;
        const pairs = [];
        let m;
        while ((m = re.exec(text)) !== null) pairs.push([m[1].toLowerCase(), (m[2] ?? m[3] ?? m[4] ?? '').trim()]);
        if (!pairs.length) return;
        const hasProto = pairs.some(([k]) => Boolean(PROTO_ALIASES[k]));
        if (hasProto) {
          PROTO_KEYS.forEach((k) => {
            document.querySelector('[data-proto="' + k + '"]').checked = false;
            document.querySelector('[data-port="' + k + '"]').value = '';
          });
        }
        pairs.forEach(([k, v]) => {
          const mapped = PROTO_ALIASES[k];
          if (mapped) {
            document.querySelector('[data-proto="' + mapped + '"]').checked = true;
            document.querySelector('[data-port="' + mapped + '"]').value = v;
          } else if (k === 'name') {
            document.getElementById('f-name').value = v;
          } else if (k === 'sni' || k === 'ym_vl_re') {
            if (v) document.getElementById('f-reym').value = v;
          } else if (k === 'hyjpt') {
            document.getElementById('f-hyjpt').value = v;
            if (v) document.querySelector('[data-proto="hypt"]').checked = true;
          } else if (k === 'sub') {
            document.getElementById('f-sub').value = (v && v !== 'no' && v !== '0' && v !== 'false') ? 'yes' : 'no';
          } else if (k === 'subid' || k === 'subpt') {
            document.getElementById('f-' + k).value = v;
            if (v) document.getElementById('f-sub').value = 'yes';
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
          } else if (k === 'agn' || k === 'agk') {
            document.getElementById('f-' + k).value = v;
            if (v) document.getElementById('f-argo-mode').value = 'fixed';
          } else if (document.getElementById('f-' + k)) {
            document.getElementById('f-' + k).value = v;
          }
        });
        syncReymSelect();
        ensureArgoTargetChecked();
        render();
        toast('已反向解析粘贴的命令参数');
      }

      document.querySelectorAll('[data-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const f = btn.getAttribute('data-filter');
          document.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b === btn));
          document.querySelectorAll('[data-tile]').forEach((t) => {
            t.classList.toggle('hidden', f !== 'all' && t.getAttribute('data-engine') !== f);
          });
        });
      });

      document.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = btn.getAttribute('data-preset');
          const enable = (keys) => keys.forEach((k) => { document.querySelector('[data-proto="' + k + '"]').checked = true; });
          if (p === 'direct-dual') enable(['xhpt', 'hypt']);
          else if (p === 'cdn-argo') {
            enable(['vmpt']);
            if (document.getElementById('f-argo-mode').value === 'off') document.getElementById('f-argo-mode').value = 'temp';
            document.getElementById('f-argo-target').value = 'vmpt';
          } else if (p === 'reality-suite') enable(['vlpt', 'xhpt', 'arpt']);
          else if (p === 'classic-quad') enable(['vlpt', 'hypt', 'tupt', 'sspt']);
          render();
          toast('已应用组合：' + btn.textContent.trim());
        });
      });

      clearProtosBtn.addEventListener('click', () => {
        PROTO_KEYS.forEach((k) => {
          document.querySelector('[data-proto="' + k + '"]').checked = false;
          document.querySelector('[data-port="' + k + '"]').value = '';
        });
        render();
        toast('已清空全部已选协议');
      });

      document.querySelectorAll('[data-clear]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          const k = btn.getAttribute('data-clear');
          const inp = document.querySelector('[data-port="' + k + '"]');
          if (inp) { inp.value = ''; render(); }
        });
      });

      document.querySelectorAll('[data-port]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const digits = inp.value.replace(/\\D/g, '').slice(0, 5);
          if (inp.value !== digits) inp.value = digits;
          const k = inp.getAttribute('data-port');
          const chk = document.querySelector('[data-proto="' + k + '"]');
          if (chk && digits !== '') chk.checked = true;
        });
      });

      document.getElementById('f-hyjpt').addEventListener('input', (e) => {
        if (e.target.value.trim()) document.querySelector('[data-proto="hypt"]').checked = true;
      });
      document.getElementById('f-subid').addEventListener('input', (e) => {
        if (e.target.value.trim()) document.getElementById('f-sub').value = 'yes';
      });
      document.getElementById('f-subpt').addEventListener('input', (e) => {
        const digits = e.target.value.replace(/\\D/g, '').slice(0, 5);
        if (e.target.value !== digits) e.target.value = digits;
        if (digits) document.getElementById('f-sub').value = 'yes';
      });
      document.getElementById('f-argo-mode').addEventListener('change', ensureArgoTargetChecked);
      document.getElementById('f-argo-target').addEventListener('change', ensureArgoTargetChecked);
      ['f-agn', 'f-agk'].forEach((id) => {
        document.getElementById(id).addEventListener('input', (e) => {
          if (e.target.value.trim()) {
            document.getElementById('f-argo-mode').value = 'fixed';
            ensureArgoTargetChecked();
          }
        });
      });

      document.getElementById('btn-gen-uuid').addEventListener('click', () => {
        const u = (crypto && crypto.randomUUID) ? crypto.randomUUID() : '11111111-2222-4333-8444-555555555555';
        document.getElementById('f-uuid').value = u;
        render();
        toast('已在本地生成随机 UUID');
      });

      document.getElementById('f-reym-preset').addEventListener('change', (e) => {
        const val = e.target.value;
        const inp = document.getElementById('f-reym');
        if (val === '__custom__') {
          if (inp) inp.focus();
          return;
        }
        if (inp) inp.value = val;
        render();
      });
      document.getElementById('f-reym').addEventListener('input', syncReymSelect);

      document.querySelectorAll('input, select').forEach((el) => {
        if (el.id === 'cmd-out' || el.id === 'f-reym-preset') return;
        el.addEventListener('change', render);
        el.addEventListener('input', render);
      });

      out.addEventListener('paste', () => { setTimeout(() => parseBack(out.value), 10); });
      document.getElementById('btn-parse').addEventListener('click', () => parseBack(out.value));

      document.querySelectorAll('[data-quick]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const act = btn.getAttribute('data-quick');
          const cmd = act === 'rep' ? buildCmd('rep') : CMD_ALIAS + ' ' + act;
          out.value = cmd;
          try { await navigator.clipboard.writeText(cmd); } catch {}
          toast('已复制快捷命令：' + (act === 'rep' ? 'rep 更新命令' : cmd));
        });
      });

      async function copyText(text, okMsg) {
        try {
          await navigator.clipboard.writeText(text);
          toast(okMsg);
        } catch {
          out.focus(); out.select();
          document.execCommand('copy');
          toast(okMsg);
        }
      }

      document.getElementById('btn-copy').addEventListener('click', () => copyText(out.value, '已复制一键 SSH 命令'));
      copyVarsBtn.addEventListener('click', () => copyText(collectVars().join(' '), '已复制环境变量前缀'));

      document.getElementById('btn-reset').addEventListener('click', () => {
        PROTO_KEYS.forEach((k) => {
          document.querySelector('[data-proto="' + k + '"]').checked = false;
          document.querySelector('[data-port="' + k + '"]').value = '';
        });
        ['f-uuid','f-name','f-reym','f-hyjpt','f-cdnym','f-cfip','f-subid','f-subpt','f-agn','f-agk'].forEach((id) => {
          document.getElementById(id).value = '';
        });
        document.getElementById('f-reym-preset').value = '';
        document.getElementById('f-warp').value = '';
        document.getElementById('f-ippz').value = 'auto';
        document.getElementById('f-oap').value = 'no';
        document.getElementById('f-sub').value = 'no';
        document.getElementById('f-agqc').value = 'http2';
        document.getElementById('f-argo-mode').value = 'off';
        document.getElementById('f-argo-target').value = 'vmpt';
        render();
        toast('已清空全部参数');
      });

      syncReymSelect();
      render();
    })();
  </script>
</body>
</html>
`;
}
