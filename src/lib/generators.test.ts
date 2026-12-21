import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUICK_PRESETS,
  buildOneClickCommand,
  buildQuickActionCommand,
  parseOneClickCommand,
  resolveScriptUrl,
} from './commandBuilder';
import {
  clientIdToReserved,
  findDuplicatePorts,
  normalizeRepoRawBase,
  reservedToClientId,
  sha256Hex,
  validateConfig,
  validatePortRange,
  validateUuid,
} from './crypto';
import { generateAllFiles } from './generators';
import { runSecurityAudit } from './securityAudit';
import { buildZipArchive, crc32 } from './zipBuilder';
import { DEFAULT_CONFIG, REALITY_SNI_PRESETS, WARP_COMBO_OPTIONS } from '../types/netboxkit';

test('sha256Hex matches FIPS 180-4 vectors', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('clientIdToReserved round-trips cleanly', () => {
  const res = clientIdToReserved('AQID');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.bytes, [1, 2, 3]);
    assert.equal(reservedToClientId(res.bytes), 'AQID');
  }
  const aaec = clientIdToReserved('AAEC');
  assert.equal(aaec.ok, true);
  if (aaec.ok) assert.deepEqual(aaec.bytes, [0, 1, 2]);
  assert.equal(clientIdToReserved('bad').ok, false);
});

test('WARP_COMBO_OPTIONS exposes default + all 15 combinations', () => {
  assert.equal(WARP_COMBO_OPTIONS.length, 16);
  const values = new Set(WARP_COMBO_OPTIONS.map((o) => o.value));
  assert.equal(values.size, 16);
  assert.ok(values.has('sx'));
  assert.ok(values.has('s4x6'));
  assert.ok(values.has('sx6'));
});

test('one-click command builder and paste-back parser round-trip accurately', () => {
  const cfg = {
    ...DEFAULT_CONFIG,
    repoUrl: 'https://github.com/alice/my-netboxkit',
    repoBranch: 'v2.0.0',
    commandAlias: 'mysbx',
    commandTool: 'curl' as const,
    vlpt: { enabled: true, port: 443 },
    xhpt: { enabled: false, port: 8443 },
    hypt: { enabled: true, port: 24443 },
    hyjpt: '24500:24550 25000',
    snpt: { enabled: true, port: 27441 },
    warpMode: 's4x6' as const,
    argoMode: 'fixed' as const,
    argoProtocol: 'quic' as const,
    argoDomain: 'argo.alice.org',
  };

  const cmd = buildOneClickCommand(cfg);
  assert.ok(cmd.includes('vlpt="443"'));
  assert.ok(cmd.includes('snpt="27441"'));
  assert.ok(cmd.includes('warp="s4x6"'));
  assert.ok(cmd.includes('agqc="quic"'));
  assert.ok(cmd.includes("curl -fsSL --proto '=https' --tlsv1.2"));
  assert.ok(cmd.includes('https://raw.githubusercontent.com/alice/my-netboxkit/v2.0.0/netbox.sh'));
  assert.equal(/yonggekkk|xijp\.eu\.org|rwkgyg/i.test(cmd), false);

  assert.equal(buildQuickActionCommand(cfg, 'list'), 'mysbx list');
  assert.equal(buildQuickActionCommand(cfg, 'upx'), 'mysbx upx');
  assert.ok(buildQuickActionCommand(cfg, 'rep').endsWith(' rep'));

  const parsed = parseOneClickCommand(cmd, DEFAULT_CONFIG);
  assert.ok(parsed.matchedCount >= 6);
  assert.equal(parsed.config.vlpt.enabled, true);
  assert.equal(parsed.config.vlpt.port, 443);
  assert.equal(parsed.config.xhpt.enabled, false);
  assert.equal(parsed.config.snpt.enabled, true);
  assert.equal(parsed.config.warpMode, 's4x6');
  assert.equal(parsed.config.argoProtocol, 'quic');
  assert.equal(parsed.config.repoUrl, 'https://github.com/alice/my-netboxkit');
  assert.equal(parsed.config.repoBranch, 'v2.0.0');
});

test('generateAllFiles outputs full 24-file NetBoxKit repo with zero third-party refs', () => {
  const cfg = {
    ...DEFAULT_CONFIG,
    repoUrl: 'https://github.com/myorg/my-netboxkit',
    repoBranch: 'v1.0.0',
    commandAlias: 'mysbx',
    warpMode: 'sx' as const,
    warpClientId: 'AQID',
    argoMode: 'fixed' as const,
    argoTarget: 'vwpt' as const,
    argoDomain: 'node.example.org',
    xupt: { enabled: true, port: 8444 },
    xcpt: { enabled: true, port: 8445 },
    snpt: { enabled: true, port: 27441 },
    nvpt: { enabled: true, port: 27442 },
    arpt: { enabled: true, port: 27443 },
    sspt: { enabled: true, port: 27444 },
  };
  const files = generateAllFiles(cfg);
  assert.equal(files.length, 24);

  const requiredPaths = [
    'index.html',
    'netbox.sh',
    'paas.sh',
    'paash.sh',
    'paasnb.sh',
    'paasnbh.sh',
    'container/nodejs/start.sh',
    '_worker.js',
    'PAAS.md',
    'LICENSE',
    'scripts/update-upstream-hashes.sh',
    'xray/config.json',
    'sing-box/config.json',
    'cloudflared/config.yml',
    'wgcf-profile.conf',
    'env.example',
    'docker-compose.yml',
    'Dockerfile',
    'sub-links.txt',
    '.github/workflows/verify.yml',
    'manifest.sha256',
    'README.md',
    'robots.txt',
    '.nojekyll',
  ];
  for (const p of requiredPaths) {
    assert.ok(files.some((f) => f.path === p), `Missing ${p}`);
  }

  // Zero banned author references across all 22 files
  for (const file of files) {
    assert.equal(
      /yonggekkk|xijp\.eu\.org|rwkgyg/i.test(file.content),
      false,
      `Found banned third-party ref in ${file.path}`,
    );
  }

  // Standalone index.html points to self-controlled repo and includes all 7 quick buttons
  const shortcutHtml = files.find((f) => f.path === 'index.html')!.content;
  assert.ok(shortcutHtml.includes('https://github.com/myorg/my-netboxkit'));
  for (const q of ['list', 'del', 'upx', 'ups', 'upa', 'res', 'rep']) {
    assert.ok(shortcutHtml.includes(`data-quick="${q}"`), `Missing quick button ${q}`);
  }

  // Validate generated Xray & sing-box JSON (with all new protocols)
  const xray = JSON.parse(files.find((f) => f.path === 'xray/config.json')!.content);
  assert.ok(xray.inbounds.some((i: { tag: string }) => i.tag === 'in-xupt-xhttp-udp'));
  assert.ok(xray.inbounds.some((i: { tag: string }) => i.tag === 'in-xcpt-xhttp-tcp-udp'));
  assert.deepEqual(xray.outbounds.find((o: { tag: string }) => o.tag === 'warp-out').settings.reserved, [1, 2, 3]);

  const singbox = JSON.parse(files.find((f) => f.path === 'sing-box/config.json')!.content);
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-snpt-snell-v6'));
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-nvpt-naive'));
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-arpt-any-reality'));
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-sspt-2022'));
  assert.deepEqual(singbox.endpoints[0].peers[0].reserved, [1, 2, 3]);

  // Manifest contains exact SHA-256 of index.html & netbox.sh
  const sh = files.find((f) => f.path === 'netbox.sh')!;
  const html = files.find((f) => f.path === 'index.html')!;
  const manifest = files.find((f) => f.path === 'manifest.sha256')!.content;
  assert.ok(manifest.includes(`${sh.sha256}  netbox.sh`));
  assert.ok(manifest.includes(`${html.sha256}  index.html`));
});

test('runSecurityAudit passes clean config, warns on oap, and catches duplicate ports', () => {
  const cleanCfg = { ...DEFAULT_CONFIG, repoUrl: 'https://github.com/myorg/netboxkit' };
  const cleanAudit = runSecurityAudit(cleanCfg, generateAllFiles(cleanCfg));
  assert.equal(cleanAudit.filter((i) => i.status === 'fail').length, 0);

  const oapCfg = { ...cleanCfg, openAllPorts: true };
  const oapAudit = runSecurityAudit(oapCfg, generateAllFiles(oapCfg));
  assert.equal(oapAudit.find((i) => i.id === 'port-conflict')!.status, 'warn');

  const dupCfg = { ...cleanCfg, vlpt: { enabled: true, port: 443 }, xhpt: { enabled: true, port: 443 } };
  assert.deepEqual(findDuplicatePorts(dupCfg), [443]);
  const dupAudit = runSecurityAudit(dupCfg, generateAllFiles(dupCfg));
  assert.equal(dupAudit.find((i) => i.id === 'port-conflict')!.status, 'fail');
});

test('validation helpers support multi-range port hopping and reject invalid inputs', () => {
  assert.equal(validateUuid('11111111-2222-4333-8444-555555555555'), true);
  assert.equal(validateUuid('bad-uuid'), false);
  assert.equal(validatePortRange('24500-24550'), true);
  assert.equal(validatePortRange('123:456 789'), true);
  assert.equal(validatePortRange('24550-24500'), false);

  const errs = validateConfig({
    ...DEFAULT_CONFIG,
    repoUrl: 'http://insecure.example.com/repo',
    xrayVersion: 'latest',
    uuid: 'bad',
    hyjpt: '5000-4000',
  });
  assert.ok(errs.repoUrl);
  assert.ok(errs.xrayVersion);
  assert.ok(errs.uuid);
  assert.ok(errs.hyjpt);
});

test('normalizeRepoRawBase and buildZipArchive work cleanly', () => {
  assert.equal(
    normalizeRepoRawBase('https://github.com/a/b', 'main'),
    'https://raw.githubusercontent.com/a/b/main',
  );
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const zip = buildZipArchive([
    { path: 'index.html', content: '<!doctype html>\n' },
    { path: 'netbox.sh', content: '#!/usr/bin/env bash\n' },
  ]);
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(zip.length - 12, true), 2);
});

test('direct-origin mode serves self-contained netbox.sh with protocol-appropriate TLS flags', () => {
  assert.equal(
    resolveScriptUrl(DEFAULT_CONFIG.repoUrl, 'main', 'https://my-app.run.app/'),
    'https://my-app.run.app/netbox.sh',
  );
  const httpsCmd = buildOneClickCommand(DEFAULT_CONFIG, '', 'https://my-app.run.app');
  assert.ok(httpsCmd.includes("curl -fsSL --proto '=https' --tlsv1.2 https://my-app.run.app/netbox.sh"));
  const httpLocalCmd = buildOneClickCommand(DEFAULT_CONFIG, '', 'http://localhost:3000');
  assert.ok(httpLocalCmd.includes('curl -fsSL http://localhost:3000/netbox.sh'));
  assert.equal(httpLocalCmd.includes("--proto '=https'"), false);

  const sh = generateAllFiles(DEFAULT_CONFIG).find((f) => f.path === 'netbox.sh')!.content;
  assert.ok(sh.includes('build_local_configs_and_links'));
  assert.equal(sh.includes('fetch_private_configs_and_patch'), false);
});

test('DEFAULT_CONFIG starts completely blank and generated files use dark theme with hardened netbox.sh', () => {
  assert.equal(DEFAULT_CONFIG.nodeName, '');
  assert.equal(DEFAULT_CONFIG.reym, '');
  assert.equal(DEFAULT_CONFIG.cfip, '');
  assert.equal(DEFAULT_CONFIG.hyjpt, '');
  assert.equal(DEFAULT_CONFIG.subEnabled, false);
  assert.equal(DEFAULT_CONFIG.subId, '');
  assert.equal(DEFAULT_CONFIG.subPort, 0);
  assert.equal(DEFAULT_CONFIG.argoMode, 'off');
  assert.equal(DEFAULT_CONFIG.argoDomain, '');
  assert.equal(DEFAULT_CONFIG.warpMode, '');
  assert.equal(DEFAULT_CONFIG.vlpt.enabled, false);
  assert.equal(DEFAULT_CONFIG.vlpt.port, 0);

  const bareCmd = buildOneClickCommand(DEFAULT_CONFIG);
  assert.equal(
    bareCmd,
    "bash <(curl -fsSL --proto '=https' --tlsv1.2 https://raw.githubusercontent.com/amydog33/amydog1/main/netbox.sh)",
  );

  const files = generateAllFiles(DEFAULT_CONFIG);
  const html = files.find((f) => f.path === 'index.html')!.content;
  assert.ok(html.includes('color-scheme: dark;'));
  assert.ok(html.includes('--bg: #0b110f;'));
  assert.ok(html.includes('noindex, nofollow'));
  assert.ok(html.includes("document.querySelectorAll('[data-port]')"));
  assert.ok(html.includes('id="f-reym-preset"'));
  assert.equal(REALITY_SNI_PRESETS[0].value, '');
  assert.ok(REALITY_SNI_PRESETS[0].label.includes('www.microsoft.com'));
  assert.ok(REALITY_SNI_PRESETS.some((p) => p.value === 'www.cisco.com'));
  assert.ok(REALITY_SNI_PRESETS.some((p) => p.value === 'www.jetbrains.com'));
  assert.ok(html.includes('www.cisco.com'));
  assert.ok(html.includes('www.qt.io'));
  assert.equal(/\bchecked\s*\/>/.test(html.replace(/name="tool"[^>]*>/g, '')), false);
  const robots = files.find((f) => f.path === 'robots.txt')!.content;
  assert.ok(robots.includes('Disallow: /'));
  const readme = files.find((f) => f.path === 'README.md')!.content;
  assert.ok(readme.includes('https://amydog33.github.io/amydog1/'));

  const sh = files.find((f) => f.path === 'netbox.sh')!.content;
  assert.equal(sh.includes('vlpt:-443'), false);
  assert.equal(sh.includes('argo.example.com'), false);
  assert.equal(sh.includes('my-sub-token'), false);
  assert.equal(sh.includes('warp:-s'), false);
  assert.ok(sh.includes('resolve_all_ports'));
  assert.ok(sh.includes('pick_free_port'));
  assert.ok(sh.includes("local IFS=' '"));
  assert.ok(sh.includes('X_IN_COUNT'));
  assert.ok(sh.includes('未传入固定隧道 Token (agk)'));
  assert.ok(sh.includes('基础依赖已就绪，跳过系统软件源更新'));
  assert.ok(sh.includes('Acquire::Languages=none'));
  assert.ok(sh.includes('extract_xray_zip'));
  assert.ok(sh.includes('x25519 -i'));
  assert.ok(sh.includes('tolower($0)'));
  assert.ok(sh.includes('_fw_allow_port'));
  assert.ok(sh.includes('systemctl restart netboxkit-xray.service'));
  assert.ok(sh.includes('_node_label'));
  assert.equal(sh.includes('PYEOF'), false);

  // Custom nodeName must appear verbatim without protocol suffix in generated templates
  const namedFiles = generateAllFiles({
    ...DEFAULT_CONFIG,
    nodeName: '暴击团',
    xhpt: { enabled: true, port: 32312 },
    vmpt: { enabled: true, port: 8003 },
  });
  const namedLinks = namedFiles.find((f) => f.path === 'sub-links.txt')!.content;
  assert.ok(namedLinks.includes(`#${encodeURIComponent('暴击团')}\n`));
  assert.equal(namedLinks.includes('-xh-reality'), false);
  const vmessLine = namedLinks.split('\n').find((l) => l.startsWith('vmess://'))!;
  const vmObj = JSON.parse(Buffer.from(vmessLine.replace(/^vmess:\/\//, ''), 'base64').toString('utf8'));
  assert.equal(vmObj.ps, '暴击团');
});

test('command parser accepts mainstream protocol aliases and presets work cleanly', () => {
  const parsed = parseOneClickCommand(
    'vless="443" hy2="24443" hyjpt="24500-24550" vmess="8003" snell="27441" socks5="1080" sni="www.apple.com" bash <(curl -fsSL https://example.com/netbox.sh)',
    DEFAULT_CONFIG,
  );
  assert.equal(parsed.config.vlpt.enabled, true);
  assert.equal(parsed.config.vlpt.port, 443);
  assert.equal(parsed.config.hypt.enabled, true);
  assert.equal(parsed.config.hypt.port, 24443);
  assert.equal(parsed.config.hyjpt, '24500-24550');
  assert.equal(parsed.config.vmpt.enabled, true);
  assert.equal(parsed.config.snpt.enabled, true);
  assert.equal(parsed.config.sopt.enabled, true);
  assert.equal(parsed.config.reym, 'www.apple.com');

  const dual = QUICK_PRESETS.find((p) => p.id === 'direct-dual')!.apply(DEFAULT_CONFIG);
  assert.equal(dual.xhpt.enabled, true);
  assert.equal(dual.hypt.enabled, true);

  const argoPreset = QUICK_PRESETS.find((p) => p.id === 'cdn-argo')!.apply(DEFAULT_CONFIG);
  assert.equal(argoPreset.vmpt.enabled, true);
  assert.equal(argoPreset.argoMode, 'temp');
  assert.equal(argoPreset.argoTarget, 'vmpt');
});

test('direct mode binds 0.0.0.0/:: and generates compatible URIs for all 15 protocols', () => {
  assert.equal(DEFAULT_CONFIG.singboxVersion, 'v1.14.0');
  assert.equal(DEFAULT_CONFIG.xrayVersion, 'v26.11.9');

  const cfg = {
    ...DEFAULT_CONFIG,
    argoMode: 'off' as const,
    vxpt: { enabled: true, port: 8001 },
    vwpt: { enabled: true, port: 8002 },
    xupt: { enabled: true, port: 8444 },
    xcpt: { enabled: true, port: 8445 },
    vmpt: { enabled: true, port: 8003 },
    hypt: { enabled: true, port: 24443 },
    hyjpt: '24500:24550 25000',
    anpt: { enabled: true, port: 27440 },
    snpt: { enabled: true, port: 27441 },
    arpt: { enabled: true, port: 27443 },
    sopt: { enabled: true, port: 1080 },
  };
  const files = generateAllFiles(cfg);
  const xray = JSON.parse(files.find((f) => f.path === 'xray/config.json')!.content);
  assert.equal(xray.inbounds.find((i: { tag: string }) => i.tag === 'in-vxpt-xhttp').listen, '0.0.0.0');
  assert.equal(xray.inbounds.find((i: { tag: string }) => i.tag === 'in-vwpt-ws').listen, '0.0.0.0');

  const sb = JSON.parse(files.find((f) => f.path === 'sing-box/config.json')!.content);
  assert.equal(sb.inbounds.find((i: { tag: string }) => i.tag === 'in-vmpt-ws').listen, '::');
  assert.equal(sb.inbounds.find((i: { tag: string }) => i.tag === 'in-snpt-snell-v6').mode, 'default');
  assert.equal(sb.inbounds.find((i: { tag: string }) => i.tag === 'in-anpt-anytls').users[0].name, 'user');

  const links = files.find((f) => f.path === 'sub-links.txt')!.content;
  assert.ok(links.includes('security=none&type=xhttp'));
  assert.ok(links.includes('security=none&type=ws'));
  assert.ok(links.includes('allowInsecure=1'));
  assert.ok(links.includes('mport=24500-24550%2C25000'));
  assert.ok(links.includes('socks5://127.0.0.1:1080'));
});

test('security hardening enforces SHA-256 verification, per-VPS secret isolation, and shell escaping', () => {
  const escapedCmd = buildOneClickCommand({
    ...DEFAULT_CONFIG,
    nodeName: 'test"$(id)`whoami`',
    vlpt: { enabled: true, port: 443 },
  });
  assert.ok(escapedCmd.includes('name="test\\"\\$(id)\\`whoami\\`"'));

  const files = generateAllFiles(DEFAULT_CONFIG);
  const paas = files.find((f) => f.path === 'paas.sh')!.content;
  assert.ok(paas.includes('manifest.sha256'));
  assert.ok(paas.includes('sha256sum'));

  const nodeStart = files.find((f) => f.path === 'container/nodejs/start.sh')!.content;
  assert.ok(nodeStart.includes('manifest.sha256'));
  assert.ok(nodeStart.includes('sha256sum'));

  const dockerfile = files.find((f) => f.path === 'Dockerfile')!.content;
  assert.ok(dockerfile.includes('Xray-linux-${XRAY_ARCH}.zip.dgst'));
  assert.ok(dockerfile.includes('checksums.txt'));

  const sh = files.find((f) => f.path === 'netbox.sh')!.content;
  assert.ok(sh.includes('Xray-linux-${x_arch}.zip.dgst'));
  assert.ok(sh.includes('checksums.txt'));
  assert.ok(sh.includes('REALITY_SHORT_ID'));
  assert.ok(sh.includes('sub.id'));
  assert.ok(sh.includes('_read_kv_file'));
  assert.ok(sh.includes('<!doctype html><title></title>'));
  assert.equal(/curl\s+[^#\n]*\s-k(\s|$)/.test(sh), false);
  assert.equal(/\.bashrc|crontab|\/root\//.test(sh), false);
});
