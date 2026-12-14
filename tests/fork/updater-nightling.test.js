'use strict';
// [FORK] Canal Nightling (docs/NIGHTLING-PLAN.md, fatia 1): flag `nightling` desligada por padrão, o antigo
// includePrereleases vira só compatibilidade, pré-lançamentos só entram com a flag ligada e o site passa a servir
// latest-nightling.json ao lado do latest.json.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createAutoUpdaterManager, compareSemver } = require('../../main/fork/auto-updater');

const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orb-nightling-test-'));

// Servidor GitHub fake: devolve uma lista fixa de releases para o endpoint da API.
function ghServer(releases) {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/repos/mayccoisa/orbitals/releases')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(releases));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

// Servidor do site fake: os manifestos entram por getters (dependem da porta do próprio servidor) e os pedidos são contados.
function siteServer(getStable, getNightling) {
  const hits = { stable: 0, nightling: 0 };
  const server = http.createServer((req, res) => {
    if (req.url === '/download/latest.json') {
      hits.stable++;
      const m = getStable && getStable();
      if (m) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(m)); return; }
      res.writeHead(404);
      res.end();
      return;
    }
    if (req.url === '/download/latest-nightling.json') {
      hits.nightling++;
      const m = getNightling && getNightling();
      if (m) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(m)); return; }
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, hits })));
}

test('nightling: config nova nasce desligada e o includePrereleases antigo não liga o canal', async () => {
  const tmp = mkTemp();
  try {
    const dataDir = path.join(tmp, 'data');
    fs.mkdirSync(dataDir, { recursive: true });

    let mgr = createAutoUpdaterManager({ dataDir, appRoot: tmp, currentVersion: '1.37.0', siteManifestUrl: '', spawnHelper: false });
    assert.equal(mgr.getConfig().nightling, false);
    assert.equal(mgr.getState().config.nightling, false);

    // Config antiga com includePrereleases:true NÃO migra para ligar o canal.
    fs.writeFileSync(path.join(dataDir, 'updater-config.json'), JSON.stringify({ includePrereleases: true }));
    mgr = createAutoUpdaterManager({ dataDir, appRoot: tmp, currentVersion: '1.37.0', siteManifestUrl: '', spawnHelper: false });
    assert.equal(mgr.getConfig().nightling, false, 'includePrereleases antigo não liga nightling');
    assert.equal(mgr.getConfig().includePrereleases, true, 'campo antigo continua lido por compatibilidade');

    // nightling:true explícito é honrado e o saveConfig grava/desliga.
    fs.writeFileSync(path.join(dataDir, 'updater-config.json'), JSON.stringify({ nightling: true }));
    mgr = createAutoUpdaterManager({ dataDir, appRoot: tmp, currentVersion: '1.37.0', siteManifestUrl: '', spawnHelper: false });
    assert.equal(mgr.getConfig().nightling, true);
    const off = await mgr.saveConfig({ nightling: false });
    assert.equal(off.nightling, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, 'updater-config.json'), 'utf8')).nightling, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('nightling: compareSemver ordena nightling.N abaixo da estável e o N numérico sobe certo', () => {
  assert.ok(compareSemver('1.38.0-nightling.2', '1.38.0-nightling.1') > 0);
  assert.ok(compareSemver('1.38.0-nightling.10', '1.38.0-nightling.2') > 0, 'N numérico, não alfabético');
  assert.ok(compareSemver('1.38.0', '1.38.0-nightling.2') > 0, 'estável substitui a Nightling de mesmo X.Y.Z');
  assert.ok(compareSemver('1.38.0-nightling.2', '1.38.0') < 0);
  assert.ok(compareSemver('1.38.0-nightling.2', '1.37.0') > 0, 'Nightling fica acima da estável anterior');
});

test('nightling: pré-lançamento ignorado com a flag desligada, aceito com a ligada', async () => {
  const tmp = mkTemp();
  const releases = [
    { tag_name: 'v1.38.0-nightling.1', name: 'Orbitals Game v1.38.0-nightling.1', draft: false, prerelease: true, published_at: '2026-12-12T00:00:00Z', html_url: 'https://github.com/mayccoisa/orbitals/releases/tag/v1.38.0-nightling.1', body: '### Nightling\n- Feature do dia', assets: [] },
    { tag_name: 'v1.38.0-nightling.2', name: 'Orbitals Game v1.38.0-nightling.2', draft: false, prerelease: false, published_at: '2026-12-12T01:00:00Z', html_url: 'https://github.com/mayccoisa/orbitals/releases/tag/v1.38.0-nightling.2', body: '### Nightling\n- Mais uma', assets: [] },
    { tag_name: 'v1.37.1', name: 'Orbitals Game v1.37.1', draft: false, prerelease: false, published_at: '2026-12-01T00:00:00Z', html_url: 'https://github.com/mayccoisa/orbitals/releases/tag/v1.37.1', body: '### Estável\n- Correção', assets: [] }
  ];
  const server = await ghServer(releases);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const mk = () => createAutoUpdaterManager({
      dataDir: path.join(tmp, 'data'), appRoot: tmp, currentVersion: '1.37.0', isPackaged: false,
      apiBaseUrl: base, siteManifestUrl: '', allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });

    // Flag desligada: só a estável 1.37.1; o sufixo de pré-versão também é recusado mesmo sem prerelease:true.
    const mgr = mk();
    const off = await mgr.checkForUpdates({ force: true });
    assert.equal(off.latestVersion, '1.37.1');
    assert.equal(off.hasUpdate, true);

    // Flag ligada: a maior vira a Nightling 1.38.0-nightling.2.
    await mgr.saveConfig({ nightling: true });
    const on = await mgr.checkForUpdates({ force: true });
    assert.equal(on.latestVersion, '1.38.0-nightling.2');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('nightling: site só pede o manifesto Nightling com a flag ligada e devolve a maior entre os canais', async () => {
  const tmp = mkTemp();
  let stable = null;
  let nightling = null;
  const { server, hits } = await siteServer(() => stable, () => nightling);
  const base = `http://127.0.0.1:${server.address().port}`;
  const pkg = (arquivo, n) => ({ url: `${base}/download/${arquivo}`, arquivo, sha256: String(n).repeat(64), tamanho: 1000 });
  stable = { versao: '1.37.0', notas: '### Estável\n- A', windows: pkg('OrbitalsGame-1.37.0-windows.zip', 'a') };
  nightling = { versao: '1.38.0-nightling.1', notas: '### Nightling\n- B', windows: pkg('OrbitalsGame-1.38.0-nightling.1-windows.zip', 'b') };
  try {
    const mk = () => createAutoUpdaterManager({
      dataDir: path.join(tmp, 'data'), appRoot: tmp, currentVersion: '1.36.0', isPackaged: true,
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });

    const off = await mk().checkForUpdates({ force: true });
    assert.equal(off.latestVersion, '1.37.0');
    assert.equal(hits.nightling, 0, 'flag desligada não pede o manifesto Nightling');

    const mgr = mk();
    await mgr.saveConfig({ nightling: true });
    const on = await mgr.checkForUpdates({ force: true });
    assert.equal(hits.nightling, 1, 'flag ligada pede o manifesto Nightling uma vez');
    assert.equal(on.latestVersion, '1.38.0-nightling.1', 'Nightling acima da estável anterior');
    assert.equal(on.canAutoUpdate, true);
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('nightling: falha (404) no manifesto Nightling não derruba a checagem estável', async () => {
  const tmp = mkTemp();
  let stable = null;
  const { server, hits } = await siteServer(() => stable, () => null);
  const base = `http://127.0.0.1:${server.address().port}`;
  const pkg = (arquivo, n) => ({ url: `${base}/download/${arquivo}`, arquivo, sha256: String(n).repeat(64), tamanho: 1000 });
  stable = { versao: '1.37.0', notas: '### Estável\n- A', windows: pkg('OrbitalsGame-1.37.0-windows.zip', 'a') };
  try {
    const dataDir = path.join(tmp, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'updater-config.json'), JSON.stringify({ nightling: true }));
    const mgr = createAutoUpdaterManager({
      dataDir, appRoot: tmp, currentVersion: '1.36.0', isPackaged: true,
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });
    const st = await mgr.checkForUpdates({ force: true });
    assert.equal(hits.nightling, 1);
    assert.equal(st.state, 'available', 'estável continua disponível mesmo sem o manifesto Nightling');
    assert.equal(st.latestVersion, '1.37.0');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('nightling: manifesto Nightling respeita origem e sha256 do próprio site', async () => {
  const tmp = mkTemp();
  let stable = null;
  let nightling = null;
  const { server } = await siteServer(() => stable, () => nightling);
  const base = `http://127.0.0.1:${server.address().port}`;
  const pkg = (arquivo, n) => ({ url: `${base}/download/${arquivo}`, arquivo, sha256: String(n).repeat(64), tamanho: 1000 });
  stable = { versao: '1.37.0', windows: pkg('OrbitalsGame-1.37.0-windows.zip', 'a') };
  try {
    const dataDir = path.join(tmp, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'updater-config.json'), JSON.stringify({ nightling: true }));

    const mk = () => createAutoUpdaterManager({
      dataDir, appRoot: tmp, currentVersion: '1.36.0', isPackaged: true,
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });

    // pacote em outro host (mesmo um permitido, como github.com): o asset Nightling não entra, a estável segue escolhida.
    nightling = { versao: '1.38.0-nightling.1', windows: { ...pkg('OrbitalsGame-1.38.0-nightling.1-windows.zip', 'b'), url: 'https://github.com/outro/repo/releases/download/x/OrbitalsGame-1.38.0-nightling.1-windows.zip' } };
    let st = await mk().checkForUpdates({ force: true });
    assert.equal(st.latestVersion, '1.37.0', 'pacote de outra origem não substitui a estável');

    // sha256 fora do formato (não são 64 hex): o asset Nightling também não entra.
    nightling = { versao: '1.38.0-nightling.1', windows: { ...pkg('OrbitalsGame-1.38.0-nightling.1-windows.zip', 'b'), sha256: 'zzz' } };
    st = await mk().checkForUpdates({ force: true });
    assert.equal(st.latestVersion, '1.37.0', 'sha256 inválido não substitui a estável');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('nightling: quem desliga a opção numa Nightling não volta para a estável menor', async () => {
  const tmp = mkTemp();
  let stable = null;
  const { server } = await siteServer(() => stable, () => null);
  const base = `http://127.0.0.1:${server.address().port}`;
  const pkg = (arquivo, n) => ({ url: `${base}/download/${arquivo}`, arquivo, sha256: String(n).repeat(64), tamanho: 1000 });
  stable = { versao: '1.37.0', windows: pkg('OrbitalsGame-1.37.0-windows.zip', 'a') };
  try {
    const dataDir = path.join(tmp, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    // Já numa Nightling, flag desligada: a estável 1.37.0 é menor, então não há update (fica onde está).
    fs.writeFileSync(path.join(dataDir, 'updater-config.json'), JSON.stringify({ nightling: false }));
    const mgr = createAutoUpdaterManager({
      dataDir, appRoot: tmp, currentVersion: '1.38.0-nightling.2', isPackaged: true,
      apiBaseUrl: base, siteManifestUrl: `${base}/download/latest.json`, allowedHosts: ['127.0.0.1'], allowHttpForTests: true, spawnHelper: false
    });
    const st = await mgr.checkForUpdates({ force: true });
    assert.equal(st.hasUpdate, false, 'não faz downgrade para a estável menor');
    assert.equal(st.latestVersion, '1.37.0');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
