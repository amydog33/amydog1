import test from 'node:test';
import assert from 'node:assert/strict';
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
import { DEFAULT_CONFIG } from '../types/argosbx';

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

test('generateAllFiles outputs full 13-file self-controlled ArgoSBX repo with zero third-party refs', () => {
  const cfg = {
    ...DEFAULT_CONFIG,
    repoUrl: 'https://github.com/myorg/my-argosbx',
    repoBranch: 'v1.0.0',
    commandAlias: 'mysbx',
    warpClientId: 'AQID',
    argoMode: 'fixed' as const,
    argoTarget: 'vwpt' as const,
    argoDomain: 'node.example.org',
    sspt: { enabled: true, port: 27443 },
  };
  const files = generateAllFiles(cfg);
  assert.equal(files.length, 13);

  const requiredPaths = [
    'argosbx.sh',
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
  ];
  for (const p of requiredPaths) {
    assert.ok(files.some((f) => f.path === p), `Missing ${p}`);
  }

  // Zero banned author references
  for (const file of files) {
    assert.equal(
      /yonggekkk|xijp\.eu\.org|rwkgyg/i.test(file.content),
      false,
      `Found banned third-party ref in ${file.path}`,
    );
  }

  // Validate generated Xray & sing-box JSON
  const xray = JSON.parse(files.find((f) => f.path === 'xray/config.json')!.content);
  assert.ok(xray.inbounds.some((i: { tag: string }) => i.tag === 'in-vlpt-reality'));
  assert.ok(xray.inbounds.some((i: { tag: string }) => i.tag === 'in-xhpt-xhttp-reality'));
  assert.ok(xray.inbounds.some((i: { tag: string }) => i.tag === 'in-vwpt-ws'));
  const warpOut = xray.outbounds.find((o: { tag: string }) => o.tag === 'warp-out');
  assert.deepEqual(warpOut.settings.reserved, [1, 2, 3]);

  const singbox = JSON.parse(files.find((f) => f.path === 'sing-box/config.json')!.content);
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-vmpt-ws'));
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-hypt-hy2'));
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-anpt-anytls'));
  assert.ok(singbox.inbounds.some((i: { tag: string }) => i.tag === 'in-sspt-2022'));
  assert.deepEqual(singbox.endpoints[0].peers[0].reserved, [1, 2, 3]);

  // Argo config targets vwpt port (8002) and custom domain
  const cf = files.find((f) => f.path === 'cloudflared/config.yml')!.content;
  assert.ok(cf.includes('hostname: node.example.org'));
  assert.ok(cf.includes('service: http://127.0.0.1:8002'));

  // Manifest contains exact SHA-256 of argosbx.sh & xray/config.json
  const sh = files.find((f) => f.path === 'argosbx.sh')!;
  const xFile = files.find((f) => f.path === 'xray/config.json')!;
  const manifest = files.find((f) => f.path === 'manifest.sha256')!.content;
  assert.ok(manifest.includes(`${sh.sha256}  argosbx.sh`));
  assert.ok(manifest.includes(`${xFile.sha256}  xray/config.json`));

  // Generated bash scripts pass CI grep guard inside verify.yml
  const ciPattern = /(--no-check-certificate|curl\s+-[a-zA-Z]*k|http:\/\/)/;
  for (const f of files.filter((x) => x.language === 'bash')) {
    // Allow only local loopback 127.0.0.1 inside cloudflared tunnel --url
    const withoutLoopback = f.content.replace(/http:\/\/127\.0\.0\.1:\$\{target_port\}/g, '');
    assert.equal(ciPattern.test(withoutLoopback), false, `CI regex would reject ${f.path}`);
  }
});

test('runSecurityAudit passes clean config and catches duplicate ports', () => {
  const cleanCfg = { ...DEFAULT_CONFIG, repoUrl: 'https://github.com/myorg/private-argosbx' };
  const cleanFiles = generateAllFiles(cleanCfg);
  const cleanAudit = runSecurityAudit(cleanCfg, cleanFiles);
  assert.equal(cleanAudit.filter((i) => i.status === 'fail').length, 0);

  const dupCfg = {
    ...cleanCfg,
    vlpt: { enabled: true, port: 443 },
    xhpt: { enabled: true, port: 443 },
  };
  assert.deepEqual(findDuplicatePorts(dupCfg), [443]);
  const dupAudit = runSecurityAudit(dupCfg, generateAllFiles(dupCfg));
  assert.equal(dupAudit.find((i) => i.id === 'port-conflict')!.status, 'fail');
});

test('validation helpers catch invalid UUID, port range, repo URL, and latest version', () => {
  assert.equal(validateUuid('11111111-2222-4333-8444-555555555555'), true);
  assert.equal(validateUuid('bad-uuid'), false);
  assert.equal(validatePortRange('24500-24550'), true);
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
    { path: 'argosbx.sh', content: '#!/usr/bin/env bash\n' },
    { path: 'xray/config.json', content: '{}\n' },
  ]);
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(zip.length - 12, true), 2);
});
