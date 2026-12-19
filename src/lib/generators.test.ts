import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clientIdToReserved,
  normalizeRepoRawBase,
  reservedToClientId,
  sha256Hex,
  validateConfig,
  validateWireGuardKey,
} from './crypto';
import { generateAllFiles } from './generators';
import { runSecurityAudit } from './securityAudit';
import { buildZipArchive, crc32 } from './zipBuilder';
import { DEFAULT_CONFIG } from '../types/warp';

test('sha256Hex matches known FIPS 180-4 test vectors', () => {
  assert.equal(
    sha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
  assert.equal(
    sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('clientIdToReserved and reservedToClientId round-trip cleanly', () => {
  const res = clientIdToReserved('AQID');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.bytes, [1, 2, 3]);
    assert.equal(reservedToClientId(res.bytes), 'AQID');
  }

  const empty = clientIdToReserved('');
  assert.equal(empty.ok, true);
  if (empty.ok) {
    assert.deepEqual(empty.bytes, [0, 0, 0]);
    assert.equal(empty.isEmpty, true);
  }

  const invalid = clientIdToReserved('not-valid');
  assert.equal(invalid.ok, false);
});

test('validateWireGuardKey detects placeholders and valid/invalid keys', () => {
  assert.equal(validateWireGuardKey('').isPlaceholder, true);
  assert.equal(validateWireGuardKey('bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=').ok, true);
  assert.equal(validateWireGuardKey('short-key').ok, false);
});

test('normalizeRepoRawBase converts GitHub, GitLab, and Gitea URLs', () => {
  assert.equal(
    normalizeRepoRawBase('https://github.com/alice/my-warp', 'v1.0.0'),
    'https://raw.githubusercontent.com/alice/my-warp/v1.0.0',
  );
  assert.equal(
    normalizeRepoRawBase('https://gitlab.com/alice/my-warp.git', 'main'),
    'https://gitlab.com/alice/my-warp/-/raw/main',
  );
  assert.equal(
    normalizeRepoRawBase('https://git.example.com/alice/my-warp', 'main'),
    'https://git.example.com/alice/my-warp/raw/branch/main',
  );
});

test('generateAllFiles produces complete private bundle with zero third-party domains and matching manifest hashes', () => {
  const cfg = {
    ...DEFAULT_CONFIG,
    repoUrl: 'https://github.com/alice/private-warp',
    repoBranch: 'v1.0.0',
    commandAlias: 'mywarp',
    clientId: 'AQID',
    singboxSchema: 'endpoint-1.11' as const,
  };
  const files = generateAllFiles(cfg);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('warp.sh'));
  assert.ok(paths.includes('wgcf-profile.conf'));
  assert.ok(paths.includes('wireproxy.conf'));
  assert.ok(paths.includes('xray-warp-outbound.json'));
  assert.ok(paths.includes('singbox-warp-outbound.json'));
  assert.ok(paths.includes('scripts/update-upstream-hashes.sh'));
  assert.ok(paths.includes('.github/workflows/verify.yml'));
  assert.ok(paths.includes('manifest.sha256'));
  assert.ok(paths.includes('README.md'));

  // No third-party author references anywhere
  for (const file of files) {
    assert.equal(/yonggekkk|warp-yg|xijp\.eu\.org|rwkgyg/i.test(file.content), false, `Found banned ref in ${file.path}`);
  }

  // Manifest contains exact SHA-256 of warp.sh
  const warpSh = files.find((f) => f.path === 'warp.sh')!;
  const manifest = files.find((f) => f.path === 'manifest.sha256')!;
  assert.ok(manifest.content.includes(`${warpSh.sha256}  warp.sh`));
  assert.ok(warpSh.content.includes('https://raw.githubusercontent.com/alice/private-warp/v1.0.0'));
  assert.ok(warpSh.content.includes('readonly CMD_ALIAS="mywarp"'));

  // Xray and sing-box JSON are valid and contain converted reserved [1, 2, 3]
  const xray = JSON.parse(files.find((f) => f.path === 'xray-warp-outbound.json')!.content);
  assert.deepEqual(xray.outbounds[0].settings.reserved, [1, 2, 3]);

  const singbox = JSON.parse(files.find((f) => f.path === 'singbox-warp-outbound.json')!.content);
  assert.deepEqual(singbox.endpoints[0].peers[0].reserved, [1, 2, 3]);
});

test('sing-box legacy outbound schema generates outbounds instead of endpoints', () => {
  const files = generateAllFiles({
    ...DEFAULT_CONFIG,
    singboxSchema: 'legacy-outbound',
    clientId: 'AAEC',
  });
  const singbox = JSON.parse(files.find((f) => f.path === 'singbox-warp-outbound.json')!.content);
  assert.ok(Array.isArray(singbox.outbounds));
  assert.deepEqual(singbox.outbounds[0].reserved, [0, 1, 2]);
});

test('runSecurityAudit flags wildcard bind without auth and passes secure defaults', () => {
  const secureCfg = { ...DEFAULT_CONFIG, repoUrl: 'https://github.com/alice/my-warp' };
  const secureFiles = generateAllFiles(secureCfg);
  const secureAudit = runSecurityAudit(secureCfg, secureFiles);
  const failed = secureAudit.filter((i) => i.status === 'fail');
  assert.equal(failed.length, 0, `Unexpected audit failures: ${failed.map((f) => f.id).join(', ')}`);

  // Ensure generated bash scripts also pass the exact regex inside .github/workflows/verify.yml
  const ciPattern = /(--no-check-certificate|curl\s+-[a-zA-Z]*k|http:\/\/)/;
  for (const f of secureFiles.filter((x) => x.language === 'bash')) {
    assert.equal(ciPattern.test(f.content), false, `CI regex would reject ${f.path}`);
  }

  const exposedCfg = { ...secureCfg, socksBindHost: '0.0.0.0', proxyUsername: '', proxyPassword: '' };
  const exposedFiles = generateAllFiles(exposedCfg);
  const exposedAudit = runSecurityAudit(exposedCfg, exposedFiles);
  const bindItem = exposedAudit.find((i) => i.id === 'loopback-bind')!;
  assert.equal(bindItem.status, 'fail');
});

test('validateConfig catches invalid ports, MTU, latest version, and non-https repo', () => {
  const errors = validateConfig({
    ...DEFAULT_CONFIG,
    repoUrl: 'http://example.com/repo',
    mtu: 900,
    socksPort: 99999,
    wgcfVersion: 'latest',
    clientId: 'bad',
  });
  assert.ok(errors.repoUrl);
  assert.ok(errors.mtu);
  assert.ok(errors.socksPort);
  assert.ok(errors.wgcfVersion);
  assert.ok(errors.clientId);
});

test('buildZipArchive produces valid ZIP signature and EOCD record', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);

  const archive = buildZipArchive([
    { path: 'warp.sh', content: '#!/usr/bin/env bash\necho ok\n' },
    { path: 'README.md', content: '# 你好世界\n' },
  ]);
  const view = new DataView(archive.buffer);
  // Local file header magic PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // EOCD magic PK\x05\x06 at end - 22
  assert.equal(view.getUint32(archive.length - 22, true), 0x06054b50);
  // Entry count = 2
  assert.equal(view.getUint16(archive.length - 12, true), 2);
});
