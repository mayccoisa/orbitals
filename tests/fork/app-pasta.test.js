'use strict';
// [FORK] App em pasta (docs/APP-INSTALADO-PLAN.md, fatia 2): o atualizador do app instalado só aceita o pacote em
// pasta e troca os arquivos da pasta sem tocar em data\; o release só empacota a pasta do mesmo build.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = process.versions.electron ? require('original-fs') : require('node:fs'); // app.asar é arquivo, não pasta
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const { createAutoUpdaterManager } = require('../../main/fork/auto-updater');
const { createZipFromEntries, folderBuildEntries } = require('../../scripts/fork-release');

const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orb-pasta-test-'));

function siteServer(getManifest, files = {}) {
  const server = http.createServer((req, res) => {
    if (req.url === '/download/latest.json' && getManifest()) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(getManifest()));
      return;
    }
    const f = files[req.url];
    if (f) { res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(f.length) }); res.end(f); return; }
    res.writeHead(404); // GitHub de repositório privado, sem token
    res.end();
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

test('app em pasta: escolhe só o pacote -windows-pasta; o portátil continua com o -windows', async () => {
  const tmp = mkTemp();
  let manifest = null;
  const server = await siteServer(() => manifest);
  const base = `http://127.0.0.1:${server.address().port}`;
  const pkg = (arquivo, n) => ({ url: `${base}/download/${arquivo}`, arquivo, sha256: String(n).repeat(64), tamanho: 1000 });
  const mk = installKind => createAutoUpdaterManager({
    dataDir: path.join(tmp, installKind || 'portable', 'data'), appRoot: tmp, currentVersion: '1.28.0', isPackaged: true, installKind,
    apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
  });
  try {
    manifest = { versao: '1.29.0', windows: pkg('OrbitalsGame-1.29.0-windows.zip', 'a'), fonte: pkg('OrbitalsGame-1.29.0-source.zip', 'b'), pasta: pkg('OrbitalsGame-1.29.0-windows-pasta.zip', 'c') };
    const pasta = await mk('pasta').checkForUpdates({ force: true });
    assert.equal(pasta.assetName, 'OrbitalsGame-1.29.0-windows-pasta.zip');
    assert.equal(pasta.mode, 'pasta');
    const portable = await mk('').checkForUpdates({ force: true });
    assert.equal(portable.assetName, 'OrbitalsGame-1.29.0-windows.zip');
    assert.equal(portable.mode, 'portable');

    // release sem o pacote em pasta: o app instalado não cai no portátil (traria de volta a abertura lenta)
    manifest = { versao: '1.29.0', windows: pkg('OrbitalsGame-1.29.0-windows.zip', 'a'), fonte: pkg('OrbitalsGame-1.29.0-source.zip', 'b') };
    const sem = await mk('pasta').checkForUpdates({ force: true });
    assert.equal(sem.hasUpdate, true);
    assert.equal(sem.canAutoUpdate, false);
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('app em pasta: "pasta" pelo código é ignorado (modo código fica com o pacote-fonte)', () => {
  const tmp = mkTemp();
  try {
    const mgr = createAutoUpdaterManager({ dataDir: path.join(tmp, 'data'), appRoot: tmp, isPackaged: false, installKind: 'pasta', siteManifestUrl: '', spawnHelper: false });
    assert.equal(mgr.getState().mode, 'source');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('app em pasta: baixa, confere o SHA-256 e troca exe e resources sem tocar em data\\', async () => {
  const tmp = mkTemp();
  const appRoot = path.join(tmp, 'Orbitals Game');
  const dataDir = path.join(appRoot, 'data');
  const exe = path.join(appRoot, 'Orbitals Game.exe');
  fs.mkdirSync(path.join(appRoot, 'resources'), { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(exe, 'EXE-1.28.0');
  fs.writeFileSync(path.join(appRoot, 'resources', 'app.asar'), 'ASAR-1.28.0');
  fs.writeFileSync(path.join(dataDir, 'config.json'), JSON.stringify({ custom: true }));

  const src = path.join(tmp, 'build');
  fs.mkdirSync(path.join(src, 'resources'), { recursive: true });
  fs.mkdirSync(path.join(src, 'data'), { recursive: true });
  fs.writeFileSync(path.join(src, 'Orbitals Game.exe'), 'EXE-1.29.0');
  fs.writeFileSync(path.join(src, 'resources', 'app.asar'), 'ASAR-1.29.0');
  fs.writeFileSync(path.join(src, 'data', 'config.json'), '{"intruso":true}'); // nunca pode sobrescrever os dados
  const zipPath = path.join(tmp, 'OrbitalsGame-1.29.0-windows-pasta.zip');
  createZipFromEntries([
    { arcPath: 'OrbitalsGame/Orbitals Game.exe', fullPath: path.join(src, 'Orbitals Game.exe') },
    { arcPath: 'OrbitalsGame/resources/app.asar', fullPath: path.join(src, 'resources', 'app.asar') },
    { arcPath: 'OrbitalsGame/data/config.json', fullPath: path.join(src, 'data', 'config.json') }
  ], zipPath);
  const zip = fs.readFileSync(zipPath);
  const sha = crypto.createHash('sha256').update(zip).digest('hex');

  let manifest = null;
  const server = await siteServer(() => manifest, { '/download/OrbitalsGame-1.29.0-windows-pasta.zip': zip });
  const base = `http://127.0.0.1:${server.address().port}`;
  manifest = { versao: '1.29.0', pasta: { url: `${base}/download/OrbitalsGame-1.29.0-windows-pasta.zip`, arquivo: 'OrbitalsGame-1.29.0-windows-pasta.zip', sha256: sha, tamanho: zip.length } };
  try {
    const mgr = createAutoUpdaterManager({
      dataDir, appRoot, currentVersion: '1.28.0', isPackaged: true, installKind: 'pasta', execPath: exe, portableExe: '', argv: [exe],
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });
    const info = await mgr.checkForUpdates({ force: true });
    assert.equal(info.canAutoUpdate, true);
    const st = await mgr.downloadAndInstall();
    assert.equal(st.state, 'restarting');
    const ps = fs.readFileSync(st.helperScriptPath, 'utf8');
    assert.match(ps, /--type=crashpad-handler/, 'o app empacotado manda o próprio exe para a busca do vigia antigo');
    assert.ok(!ps.includes(path.join(dataDir, 'config.json')), 'data\\ fica fora da troca');

    if (process.platform === 'win32') {
      fs.writeFileSync(st.helperScriptPath, ps.replace(`Get-Process -Id ${process.pid}`, 'Get-Process -Id 0').replace(/Start-Process[^\r\n]+/g, 'Write-Log "relaunch-verified"'), 'utf8');
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', st.helperScriptPath], { windowsHide: true });
      assert.equal(fs.readFileSync(exe, 'utf8'), 'EXE-1.29.0');
      assert.equal(fs.readFileSync(path.join(appRoot, 'resources', 'app.asar'), 'utf8'), 'ASAR-1.29.0');
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8')), { custom: true });
    }
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('app em pasta: pacote sem o exe principal é recusado antes de mexer em qualquer arquivo', async () => {
  const tmp = mkTemp();
  const appRoot = path.join(tmp, 'Orbitals Game');
  const exe = path.join(appRoot, 'Orbitals Game.exe');
  fs.mkdirSync(path.join(appRoot, 'data'), { recursive: true });
  fs.writeFileSync(exe, 'EXE-1.28.0');
  const only = path.join(tmp, 'README.md');
  fs.writeFileSync(only, 'x'.repeat(200));
  const zipPath = path.join(tmp, 'p.zip');
  createZipFromEntries([{ arcPath: 'OrbitalsGame/README.md', fullPath: only }], zipPath);
  const zip = fs.readFileSync(zipPath);
  let manifest = null;
  const server = await siteServer(() => manifest, { '/download/OrbitalsGame-1.29.0-windows-pasta.zip': zip });
  const base = `http://127.0.0.1:${server.address().port}`;
  manifest = { versao: '1.29.0', pasta: { url: `${base}/download/OrbitalsGame-1.29.0-windows-pasta.zip`, arquivo: 'OrbitalsGame-1.29.0-windows-pasta.zip', sha256: crypto.createHash('sha256').update(zip).digest('hex'), tamanho: zip.length } };
  try {
    const mgr = createAutoUpdaterManager({
      dataDir: path.join(appRoot, 'data'), appRoot, currentVersion: '1.28.0', isPackaged: true, installKind: 'pasta', execPath: exe, portableExe: '',
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });
    await mgr.checkForUpdates({ force: true });
    await assert.rejects(() => mgr.downloadAndInstall(), /executável principal/);
    assert.equal(fs.readFileSync(exe, 'utf8'), 'EXE-1.28.0');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('release: o pacote em pasta só sai quando a versão dentro do app.asar é a da release', async () => {
  const asar = require('@electron/asar');
  const tmp = mkTemp();
  try {
    const dist = path.join(tmp, 'dist');
    const dir = path.join(dist, 'win-unpacked');
    const appSrc = path.join(tmp, 'appsrc');
    fs.mkdirSync(path.join(dir, 'resources'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'locales'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
    fs.mkdirSync(appSrc);
    fs.writeFileSync(path.join(appSrc, 'package.json'), JSON.stringify({ name: 'orbitals-game', version: '1.29.0' }));
    await asar.createPackage(appSrc, path.join(dir, 'resources', 'app.asar'));

    assert.equal(folderBuildEntries('1.29.0', dist), null, 'sem o exe não há pacote');
    fs.writeFileSync(path.join(dir, 'Orbitals Game.exe'), 'exe');
    fs.writeFileSync(path.join(dir, 'locales', 'pt-BR.pak'), 'pak');
    fs.writeFileSync(path.join(dir, 'data', 'config.json'), '{}');

    const entries = folderBuildEntries('1.29.0', dist);
    assert.deepEqual(entries.map(e => e.arcPath).sort(), ['OrbitalsGame/Orbitals Game.exe', 'OrbitalsGame/locales/pt-BR.pak', 'OrbitalsGame/resources/app.asar']);
    assert.throws(() => folderBuildEntries('1.30.0', dist), /refaça o build/, 'pasta de outro build aborta a release');
    fs.mkdirSync(path.join(dir, 'Custom themes'));
    assert.throws(() => folderBuildEntries('1.29.0', dist), /pasta inesperada/, 'pasta fora da lista do atualizador aborta a release');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('app em pasta: pacote que traz pasta fora do build (BIOS\, tools\) é recusado', async () => {
  const tmp = mkTemp();
  const appRoot = path.join(tmp, 'Orbitals Game');
  const exe = path.join(appRoot, 'Orbitals Game.exe');
  fs.mkdirSync(path.join(appRoot, 'BIOS'), { recursive: true });
  fs.writeFileSync(exe, 'EXE-1.28.0');
  fs.writeFileSync(path.join(appRoot, 'BIOS', 'scph1001.bin'), 'bios-do-usuario');
  const src = path.join(tmp, 'b');
  fs.mkdirSync(src);
  fs.writeFileSync(path.join(src, 'e.exe'), 'EXE-1.29.0');
  fs.writeFileSync(path.join(src, 'bios.bin'), 'x'.repeat(100));
  const zipPath = path.join(tmp, 'p.zip');
  createZipFromEntries([
    { arcPath: 'OrbitalsGame/Orbitals Game.exe', fullPath: path.join(src, 'e.exe') },
    { arcPath: 'OrbitalsGame/BIOS/scph1001.bin', fullPath: path.join(src, 'bios.bin') }
  ], zipPath);
  const zip = fs.readFileSync(zipPath);
  let manifest = null;
  const server = await siteServer(() => manifest, { '/download/OrbitalsGame-1.29.0-windows-pasta.zip': zip });
  const base = `http://127.0.0.1:${server.address().port}`;
  manifest = { versao: '1.29.0', pasta: { url: `${base}/download/OrbitalsGame-1.29.0-windows-pasta.zip`, arquivo: 'OrbitalsGame-1.29.0-windows-pasta.zip', sha256: crypto.createHash('sha256').update(zip).digest('hex'), tamanho: zip.length } };
  try {
    const mgr = createAutoUpdaterManager({
      dataDir: path.join(appRoot, 'data'), appRoot, currentVersion: '1.28.0', isPackaged: true, installKind: 'pasta', execPath: exe, portableExe: '',
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });
    await mgr.checkForUpdates({ force: true });
    await assert.rejects(() => mgr.downloadAndInstall(), /Arquivo inválido no pacote/);
    assert.equal(fs.readFileSync(path.join(appRoot, 'BIOS', 'scph1001.bin'), 'utf8'), 'bios-do-usuario');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
