'use strict';
// [FORK] Testes unitários da Fatia 3 — Central de Downloads & Atualizações da Steam.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  createSteamDownloadsManager,
  classifyStateFlags,
  parseContentLogSpeed,
  buildSteamUri
} = require('../../main/fork/steam-downloads');

test('classifyStateFlags interpreta corretamente flags da Steam e progresso', () => {
  assert.deepEqual(classifyStateFlags(4, 0, 0, 0, 0), { state: 'installed', progressPct: 100 });
  assert.deepEqual(classifyStateFlags(6, 0, 0, 0, 0), { state: 'update_required', progressPct: 0 });
  assert.deepEqual(classifyStateFlags(1026, 500, 1000, 0, 1000), { state: 'downloading', progressPct: 50 });
  assert.deepEqual(classifyStateFlags(1026, 1000, 1000, 250, 1000), { state: 'staging', progressPct: 25 });
  // números e nomes conferidos no content_log real (23/12/2026): 256 rodando, 512 pausado, 8 na fila, 2048 desinstalando
  assert.deepEqual(classifyStateFlags(258, 300, 1000, 0, 0), { state: 'downloading', progressPct: 30 });
  assert.equal(classifyStateFlags(518, 0, 110568096, 0, 0).state, 'paused'); // parado por falta de espaço: aparecia "Baixando"
  assert.equal(classifyStateFlags(518, 0, 110568096, 0, 0, true).state, 'paused');
  assert.equal(classifyStateFlags(1538, 300, 1000, 0, 0).state, 'paused');
  assert.equal(classifyStateFlags(14, 0, 5000, 0, 0).state, 'queued');
  assert.equal(classifyStateFlags(12, 0, 0, 0, 0).state, 'installed');
  assert.equal(classifyStateFlags(2052, 0, 0, 0, 0).state, 'uninstalled');
  assert.deepEqual(classifyStateFlags(1, 0, 0, 0, 0), { state: 'uninstalled', progressPct: 0 });
  // update queued/scheduled by the Steam (flags 6, bytes pending, nothing received, no downloading folder): pending, not downloading
  assert.equal(classifyStateFlags(6, 0, 3481352936, 0, 0).state, 'update_required');
  // the same update once bytes start arriving, or with its downloading folder, is a download
  assert.equal(classifyStateFlags(6, 1000, 3481352936, 0, 0).state, 'downloading');
  assert.equal(classifyStateFlags(6, 0, 3481352936, 0, 0, true).state, 'downloading');
});

test('parseContentLogSpeed extrai a última taxa em Mbps e converte para MB/s', () => {
  const sample = [
    '[2026-11-26 12:00:00] Current download rate: 80.000 Mbps',
    '[2026-11-26 12:00:05] Current download rate: 240.000 Mbps'
  ].join('\n');
  assert.deepEqual(parseContentLogSpeed(sample), { mbps: 240, mbPerSec: 30 });
  assert.deepEqual(parseContentLogSpeed('sem taxa aqui'), { mbps: 0, mbPerSec: 0 });
});

test('buildSteamUri aplica allowlist estrita de ações e AppID numérico', () => {
  assert.equal(buildSteamUri('install', '1245620'), 'steam://install/1245620');
  assert.equal(buildSteamUri('validate', '1245620'), 'steam://validate/1245620');
  assert.equal(buildSteamUri('uninstall', '1245620'), 'steam://uninstall/1245620');
  assert.equal(buildSteamUri('run', '1245620'), 'steam://run/1245620');
  assert.equal(buildSteamUri('openDownloads'), 'steam://open/downloads');

  assert.throws(() => buildSteamUri('exec', '1245620'), /não permitida/);
  assert.throws(() => buildSteamUri('install', '1245620;calc.exe'), /inválido/);
  assert.throws(() => buildSteamUri('install', ''), /inválido/);
});

test('steamDownloads manager lê manifests, velocidade, owned games e notifica conclusão', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-steam-dl-'));
  const steamDir = path.join(dir, 'Steam');
  const appsDir = path.join(steamDir, 'steamapps');
  const logsDir = path.join(steamDir, 'logs');
  const cfgDir = path.join(steamDir, 'config');
  fs.mkdirSync(appsDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });
  fs.mkdirSync(cfgDir, { recursive: true });

  fs.writeFileSync(path.join(cfgDir, 'loginusers.vdf'), `"users" { "76561198000000001" { "AccountName" "maycon" "PersonaName" "Maycon" "MostRecent" "1" "Timestamp" "1700000000" } }`, 'utf8');
  fs.writeFileSync(path.join(logsDir, 'content_log.txt'), '[2026-11-26] Current download rate: 160.000 Mbps\n', 'utf8');
  fs.writeFileSync(path.join(appsDir, 'appmanifest_1245620.acf'), `"AppState" { "appid" "1245620" "name" "ELDEN RING" "StateFlags" "1026" "BytesDownloaded" "4000" "BytesToDownload" "10000" "SizeOnDisk" "10000" }`, 'utf8');
  fs.writeFileSync(path.join(appsDir, 'appmanifest_1091500.acf'), `"AppState" { "appid" "1091500" "name" "Cyberpunk 2077" "StateFlags" "6" "SizeOnDisk" "70000" }`, 'utf8');

  const completed = [];
  const openedUris = [];
  const mgr = createSteamDownloadsManager({
    dataDir: path.join(dir, 'data'),
    getSteamPath: () => steamDir,
    openExternal: async u => { openedUris.push(u); },
    fetch: async () => ({
      ok: true,
      json: async () => ({
        response: {
          games: [
            { appid: 1245620, name: 'ELDEN RING', playtime_forever: 600 },
            { appid: 367520, name: 'Hollow Knight', playtime_forever: 1200 }
          ]
        }
      })
    }),
    onCompleted: it => completed.push(it)
  });

  try {
    const s1 = await mgr.refresh({ notify: false });
    assert.equal(s1.steamDetected, true);
    assert.equal(s1.active.length, 1);
    assert.equal(s1.active[0].title, 'ELDEN RING');
    assert.equal(s1.active[0].progressPct, 40);
    assert.equal(s1.updates.length, 1);
    assert.equal(s1.updates[0].title, 'Cyberpunk 2077');
    assert.equal(s1.speed.mbPerSec, 20);
    assert.equal(s1.totalAttention, 2);

    // Simula conclusão do download do Elden Ring
    fs.writeFileSync(path.join(appsDir, 'appmanifest_1245620.acf'), `"AppState" { "appid" "1245620" "name" "ELDEN RING" "StateFlags" "4" "BytesDownloaded" "10000" "BytesToDownload" "10000" "SizeOnDisk" "10000" }`, 'utf8');
    const s2 = await mgr.refresh({ notify: true });
    assert.equal(s2.active.length, 0);
    assert.equal(completed.length, 1);
    assert.equal(completed[0].appid, '1245620');

    // Sem API key -> retorna missing_api_key
    const noKey = await mgr.refreshOwned({ force: true });
    assert.equal(noKey.ok, false);
    assert.equal(noKey.reason, 'missing_api_key');

    // Configura API key e busca jogos não instalados
    await mgr.setConfig({ apiKey: 'FAKE_KEY_123' });
    const owned = await mgr.refreshOwned({ force: true });
    assert.equal(owned.ok, true);
    assert.equal(owned.state.notInstalled.length, 1);
    assert.equal(owned.state.notInstalled[0].appid, '367520');
    assert.equal(owned.state.notInstalled[0].title, 'Hollow Knight');

    // Dispara instalação via steam://
    await mgr.triggerAction({ action: 'install', appid: '367520' });
    assert.deepEqual(openedUris, ['steam://install/367520']);
  } finally {
    mgr.dispose();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('steamDownloads mantém barra de progresso durante escrita atômica vazia e pasta downloading/', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-steam-dl-resil-'));
  const steamDir = path.join(dir, 'Steam');
  const appsDir = path.join(steamDir, 'steamapps');
  const dlDir = path.join(appsDir, 'downloading', '570');
  fs.mkdirSync(dlDir, { recursive: true });

  fs.writeFileSync(path.join(appsDir, 'appmanifest_570.acf'), `"AppState" { "appid" "570" "name" "Dota 2" "StateFlags" "1026" "BytesDownloaded" "5500" "BytesToDownload" "10000" "SizeOnDisk" "10000" }`, 'utf8');

  const mgr = createSteamDownloadsManager({
    dataDir: path.join(dir, 'data'),
    getSteamPath: () => steamDir
  });

  try {
    const s1 = await mgr.refresh({ notify: false });
    assert.equal(s1.active.length, 1);
    assert.equal(s1.active[0].progressPct, 55);

    // Simula arquivo momentaneamente vazio durante rewrite atômico da Steam -> deve manter 55%
    fs.writeFileSync(path.join(appsDir, 'appmanifest_570.acf'), '', 'utf8');
    const s2 = await mgr.refresh({ notify: false });
    assert.equal(s2.active.length, 1);
    assert.equal(s2.active[0].appid, '570');
    assert.equal(s2.active[0].progressPct, 55);

    // Simula oscilação onde BytesToDownload zera mas pasta downloading/570 continua lá -> mantém ativo e 55%
    fs.writeFileSync(path.join(appsDir, 'appmanifest_570.acf'), `"AppState" { "appid" "570" "name" "Dota 2" "StateFlags" "6" "BytesDownloaded" "0" "BytesToDownload" "0" "SizeOnDisk" "10000" }`, 'utf8');
    const s3 = await mgr.refresh({ notify: false });
    assert.equal(s3.active.length, 1);
    assert.equal(s3.active[0].progressPct, 55);

    // Quando termina (StateFlags = 4 e 100%), mesmo se a pasta residual downloading/570 ainda existir, sai de active
    fs.writeFileSync(path.join(appsDir, 'appmanifest_570.acf'), `"AppState" { "appid" "570" "name" "Dota 2" "StateFlags" "4" "BytesDownloaded" "10000" "BytesToDownload" "10000" "SizeOnDisk" "10000" }`, 'utf8');
    const s4 = await mgr.refresh({ notify: false });
    assert.equal(s4.active.length, 0);
  } finally {
    mgr.dispose();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('botões Atualizar e Retomar da UI não disparam steam://run/ e abrem a fila da Steam', () => {
  const uiPath = path.join(__dirname, '..', '..', 'renderer', 'fork', 'downloads', 'steam-downloads-ui.js');
  const src = fs.readFileSync(uiPath, 'utf8');

  const resumeBtns = src.match(/<button\b[^>]*data-fx-id="\$\{id\}[^>]*>/g) || [];
  const updateBtns = src.match(/<button\b[^>]*data-fx-id="dl-upd-[^>]*>/g) || [];
  const validateBtns = src.match(/<button\b[^>]*data-fx-id="dl-val-[^>]*>/g) || [];

  assert.match(src, /id: 'dl-resume-'/); // a mesma linha serve para a fila e para os pausados
  assert.equal(resumeBtns.length, 1);
  assert.equal(updateBtns.length, 1);
  assert.equal(validateBtns.length, 1);

  assert.ok(resumeBtns[0].includes('data-dl-act="openDownloads"'));
  assert.ok(!resumeBtns[0].includes('data-dl-act="run"'));

  assert.ok(updateBtns[0].includes('data-dl-act="openDownloads"'));
  assert.ok(!updateBtns[0].includes('data-dl-act="run"'));

  assert.ok(validateBtns[0].includes('data-dl-act="validate"'));
  assert.equal(buildSteamUri('openDownloads'), 'steam://open/downloads');
});
