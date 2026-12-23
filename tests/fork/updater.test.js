'use strict';
// [FORK] End-to-end tests for Meu Hub release packaging, release-notes parser, SHA-256 verification,
// safety backup, and real Windows PowerShell atomic file swap (main/fork/auto-updater.js + scripts/fork-release.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const { createAutoUpdaterManager, compareSemver, parseReleaseNotes } = require('../../main/fork/auto-updater');
const { createZipFromEntries, extractChangelogSection } = require('../../scripts/fork-release');

const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-updater-test-'));

test('updater: semver comparison, changelog extraction, and release notes parser', () => {
  assert.ok(compareSemver('1.1.0', '1.0.0') > 0);
  assert.ok(compareSemver('1.0.1', '1.0.0') > 0);
  assert.ok(compareSemver('1.0.0', '1.0.0-beta.3') > 0);
  assert.equal(compareSemver('v1.0.0', '1.0.0'), 0);

  const parsed = parseReleaseNotes('## Meu Hub v1.1.0\n\n### Destaques\n- Novo modo turbo\n- Correção no Bluetooth\n');
  assert.equal(parsed.highlights.length, 2);
  assert.equal(parsed.sections[0].heading, 'Destaques');
  assert.deepEqual(parsed.sections[0].items, ['Novo modo turbo', 'Correção no Bluetooth']);

  const cl = extractChangelogSection('1.0.0');
  assert.match(cl, /Meu Hub v1\.0\.0/);
  assert.match(cl, /Destaques/);
  const currentPackage = require('../../package.json');
  assert.ok(extractChangelogSection(currentPackage.version).includes(`## ${currentPackage.productName} v${currentPackage.version}`));
});

test('updater: checks mayccoisa/orbitals release, verifies SHA-256, backs up data, and swaps files atomically', async () => {
  const tmp = mkTemp();
  const appRoot = path.join(tmp, 'app');
  const dataDir = path.join(appRoot, 'data');
  const buildSrc = path.join(tmp, 'release-src');
  const zipOut = path.join(tmp, 'MeuHub-1.1.0-source.zip');

  fs.mkdirSync(path.join(appRoot, 'main'), { recursive: true });
  fs.mkdirSync(path.join(appRoot, 'node_modules'), { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  // Existing v1.0.0 installation + user data that MUST survive untouched
  fs.writeFileSync(path.join(appRoot, 'package.json'), JSON.stringify({ name: 'boxshelf', version: '1.0.0' }));
  fs.writeFileSync(path.join(appRoot, 'main', 'feature.js'), 'module.exports = "v1.0.0";\n');
  fs.writeFileSync(path.join(appRoot, 'node_modules', 'keep.txt'), 'NODE_MODULES_UNTOUCHED');
  fs.writeFileSync(path.join(dataDir, 'config.json'), JSON.stringify({ theme: 'ember', custom: true }));

  // Build real v1.1.0 release zip
  fs.mkdirSync(path.join(buildSrc, 'main'), { recursive: true });
  fs.writeFileSync(path.join(buildSrc, 'package.json'), JSON.stringify({ name: 'boxshelf', version: '1.1.0' }));
  fs.writeFileSync(path.join(buildSrc, 'main', 'feature.js'), 'module.exports = "v1.1.0-updated";\n');
  createZipFromEntries([
    { arcPath: 'package.json', fullPath: path.join(buildSrc, 'package.json') },
    { arcPath: 'main/feature.js', fullPath: path.join(buildSrc, 'main', 'feature.js') }
  ], zipOut);

  const zipBytes = fs.readFileSync(zipOut);
  const realSha = crypto.createHash('sha256').update(zipBytes).digest('hex');
  let servedSums = `${realSha}  MeuHub-1.1.0-source.zip\n`;
  let bundleName = 'MeuHub-1.1.0-source.zip';

  const server = http.createServer((req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (req.url.startsWith('/repos/mayccoisa/orbitals/releases')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([
        {
          tag_name: 'v1.1.0',
          name: 'Meu Hub v1.1.0',
          draft: false,
          prerelease: false,
          published_at: '2026-11-21T15:00:00Z',
          html_url: 'https://github.com/mayccoisa/orbitals/releases/tag/v1.1.0',
          body: '### Novidades\n- Novo painel de atualização automática\n- Melhorias de velocidade\n',
          assets: [
            {
              id: 101,
              name: bundleName,
              size: zipBytes.length,
              state: 'uploaded',
              url: `${base}/download/source-redirect`,
              browser_download_url: `${base}/download/source-redirect`
            },
            {
              id: 102,
              name: 'SHA256SUMS.txt',
              size: Buffer.byteLength(servedSums),
              state: 'uploaded',
              url: `${base}/download/sums`,
              browser_download_url: `${base}/download/sums`
            }
          ]
        }
      ]));
      return;
    }
    if (req.url === '/download/source-redirect') {
      res.writeHead(302, { Location: `${base}/cdn/MeuHub-1.1.0-source.zip` });
      res.end();
      return;
    }
    if (req.url === '/cdn/MeuHub-1.1.0-source.zip') {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(zipBytes.length) });
      res.end(zipBytes);
      return;
    }
    if (req.url === '/download/sums') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(servedSums);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  try {
    const states = [];
    const markerFile = path.join(tmp, 'relaunched.txt');
    const mgr = createAutoUpdaterManager({
      dataDir,
      appRoot,
      currentVersion: '1.0.0',
      isPackaged: false,
      execPath: process.execPath,
      argv: [process.execPath, '.', '-e', `require("fs").writeFileSync(${JSON.stringify(markerFile)}, "OK")`],
      apiBaseUrl: `http://127.0.0.1:${port}`,
      siteManifestUrl: '',
      allowedHosts: ['127.0.0.1'],
      allowHttpForTests: true,
      spawnHelper: false,
      onStateChanged: s => states.push(s.state)
    });

    // 1. Check detects v1.1.0 and parses release notes
    const info = await mgr.checkForUpdates({ force: true });
    assert.equal(info.hasUpdate, true);
    assert.equal(info.latestVersion, '1.1.0');
    assert.equal(info.assetName, 'MeuHub-1.1.0-source.zip');
    assert.deepEqual(info.highlights, ['Novo painel de atualização automática', 'Melhorias de velocidade']);

    // Renamed bundles are recognized while existing MeuHub releases remain supported.
    bundleName = 'OrbitalsGame-1.1.0-source.zip';
    const renamed = await mgr.checkForUpdates({ force: true });
    assert.equal(renamed.assetName, bundleName);
    bundleName = 'MeuHub-1.1.0-source.zip';
    await mgr.checkForUpdates({ force: true });

    // 2. Tampered checksum MUST be refused before touching anything
    servedSums = `${'0'.repeat(64)}  MeuHub-1.1.0-source.zip\n`;
    await assert.rejects(() => mgr.downloadAndInstall(), /SHA-256/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8')).version, '1.0.0');

    // 2b. sem o hash publicado (SHA256SUMS sem o arquivo ou fora do ar), também recusa
    servedSums = `${realSha}  outro.zip\n`;
    await assert.rejects(() => mgr.downloadAndInstall(), /SHA-256/);

    // 3. Valid checksum downloads, backs up data, and generates working PowerShell swap script
    servedSums = `${realSha}  MeuHub-1.1.0-source.zip\n`;
    const finalSt = await mgr.downloadAndInstall();
    assert.equal(finalSt.state, 'restarting');
    assert.ok(finalSt.helperScriptPath && fs.existsSync(finalSt.helperScriptPath));

    if (process.platform === 'win32') {
      // Replace waitPid with 0 and Start-Process line with log so helper runs synchronously in unit test
      const rawPs = fs.readFileSync(finalSt.helperScriptPath, 'utf8')
        .replace(`Get-Process -Id ${process.pid}`, 'Get-Process -Id 0')
        .replace(/Start-Process[^\r\n]+/g, 'Write-Log "relaunch-verified"');
      fs.writeFileSync(finalSt.helperScriptPath, rawPs, 'utf8');

      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', finalSt.helperScriptPath], { windowsHide: true });

      assert.equal(JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8')).version, '1.1.0');
      assert.match(fs.readFileSync(path.join(appRoot, 'main', 'feature.js'), 'utf8'), /v1\.1\.0-updated/);
      assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8')).theme, 'ember', 'user data untouched');
      assert.equal(fs.readFileSync(path.join(appRoot, 'node_modules', 'keep.txt'), 'utf8'), 'NODE_MODULES_UNTOUCHED');

      const consumed = await mgr.consumeLastUpdateResult();
      assert.ok(consumed && consumed.ok === true);
      assert.equal(consumed.from, '1.0.0');
      assert.equal(consumed.to, '1.1.0');
    }
    } finally {
      server.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

test('updater: no GitHub access falls back to the site latest.json; the portable app only takes the windows package', async () => {
  const tmp = mkTemp();
  let manifest = null;
  const server = http.createServer((req, res) => {
    if (req.url === '/download/latest.json' && manifest) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(manifest));
      return;
    }
    res.writeHead(404); // GitHub API of a private repo, seen without a token
    res.end();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const pkg = (arquivo, n) => ({ url: `${base}/download/${arquivo}`, arquivo, sha256: String(n).repeat(64), tamanho: 1000 });
  try {
    const mgr = createAutoUpdaterManager({
      dataDir: path.join(tmp, 'data'),
      appRoot: tmp,
      currentVersion: '1.19.0',
      isPackaged: true,
      apiBaseUrl: base,
      siteManifestUrl: `${base}/download/latest.json`,
      allowedHosts: ['127.0.0.1'],
      allowHttpForTests: true,
      spawnHelper: false
    });

    manifest = { versao: '1.19.1', notas: '### Destaques\n- Guia pelo R3', windows: pkg('MeuHub-1.19.1-windows.zip', 'a'), fonte: pkg('MeuHub-1.19.1-source.zip', 'b') };
    const st = await mgr.checkForUpdates({ force: true });
    assert.equal(st.state, 'available');
    assert.equal(st.latestVersion, '1.19.1');
    assert.equal(st.assetName, 'MeuHub-1.19.1-windows.zip');
    assert.equal(st.canAutoUpdate, true);
    assert.deepEqual(st.highlights, ['Guia pelo R3']);

    // A release with only the source package is not offered as an automatic update to the portable app.
    manifest = { versao: '1.19.1', fonte: pkg('MeuHub-1.19.1-source.zip', 'b') };
    const onlySrc = await mgr.checkForUpdates({ force: true });
    assert.equal(onlySrc.canAutoUpdate, false);

    // A package on another host (even an allowed one, like github.com) is ignored: only the site itself counts.
    manifest = { versao: '1.19.1', windows: { ...pkg('MeuHub-1.19.1-windows.zip', 'a'), url: 'https://github.com/outro/repo/releases/download/v1.19.1/MeuHub-1.19.1-windows.zip' } };
    const foreign = await mgr.checkForUpdates({ force: true });
    assert.equal(foreign.canAutoUpdate, false);

    // The installed app only takes the folder package: listed by the site, it updates with GitHub closed (nightling.6, 23/12/2026:
    // the site did not list it, and the app said the version had no package). The site's manifest is written by orbitals-hub.
    const installed = createAutoUpdaterManager({
      dataDir: path.join(tmp, 'data-pasta'), appRoot: tmp, currentVersion: '1.19.0', isPackaged: true, installKind: 'pasta', apiBaseUrl: base,
      siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });
    manifest = { versao: '1.19.1', windows: pkg('OrbitalsGame-1.19.1-windows.zip', 'a'), fonte: pkg('OrbitalsGame-1.19.1-source.zip', 'b') };
    assert.equal((await installed.checkForUpdates({ force: true })).canAutoUpdate, false);
    manifest.pasta = pkg('OrbitalsGame-1.19.1-windows-pasta.zip', 'c');
    const inst = await installed.checkForUpdates({ force: true });
    assert.equal(inst.assetName, 'OrbitalsGame-1.19.1-windows-pasta.zip');
    assert.equal(inst.canAutoUpdate, true);

    // Site down: state is error, and hasUpdate is false (the screen shows it could not check, not "up to date").
    manifest = null;
    const down = await mgr.checkForUpdates({ force: true });
    assert.equal(down.state, 'error');
    assert.equal(down.hasUpdate, false);
    assert.match(down.error, /Não foi possível verificar/);
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Active game session marker protects live gameplay tracking from release auto-relaunch', () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-sess-'));
  try {
    const fork = require('../../main/fork');
    const { detectActiveGameSession } = require('../../scripts/fork-release');

    const fakeHandles = new Map();
    fork.init({
      app: { getPath: () => tmpData, getVersion: () => '1.2.0', isPackaged: false, quit: () => {} },
      handle: (ch, fn) => fakeHandles.set(ch, fn),
      shell: { openPath: async () => '', trashItem: async () => {}, showItemInFolder: () => {} },
      openDialog: async () => ({ canceled: true }),
      log: () => {},
      getWin: () => null,
      getCfg: () => ({}),
      getLastLib: () => [],
      loadHistory: () => ({}),
      fileUrl: p => 'bsfile://x/' + p,
      padwatch: {},
      homemenu: {},
      pcgames: {},
      invalidateRoots: () => {},
      onLocalLibraryChanged: () => {}
    });

    fork.onLibraryBuilt([
      { id: 'pc', name: 'Steam', games: [{ id: 'pc:steam_100', title: 'Dressmaker', source: 'steam' }] }
    ]);

    // Before starting a game: no active session
    assert.equal(detectActiveGameSession({ dataDir: tmpData, checkProcesses: false }).active, false);

    // Start game: active-session.json is written with current PID and blocks relaunch
    fork.onGameStart('pc:steam_100');
    const duringGame = detectActiveGameSession({ dataDir: tmpData, checkProcesses: false });
    assert.equal(duringGame.active, true);
    assert.equal(duringGame.title, 'Dressmaker');
    assert.equal(duringGame.hubPid, process.pid);

    // End game: active-session.json is cleared immediately so relaunch is safe again
    fork.onGameEnd();
    assert.equal(detectActiveGameSession({ dataDir: tmpData, checkProcesses: false }).active, false);

    // Undo path (e.g. cancelled launch) also clears active-session.json
    fork.onGameStart('pc:steam_100');
    assert.equal(detectActiveGameSession({ dataDir: tmpData, checkProcesses: false }).active, true);
    fork.onGameUndo();
    assert.equal(detectActiveGameSession({ dataDir: tmpData, checkProcesses: false }).active, false);

    fork.stop();
    fork.dispose();
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});
