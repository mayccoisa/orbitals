'use strict';
// JOGOS-LOCAIS-SAUDE fatia 4: conferência semanal (agendador) e autoCheck (corrige só o certo, avisa do resto).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createWeeklyCheck, WEEK_MS } = require('../../main/fork/local-check');
const { createLocalLibraryManager } = require('../../main/fork/local-library');

// relógio e timers falsos: tick() roda o timer pendente
function fakeClock(start = Date.UTC(2026, 11, 9)) {
  let now = start;
  let pending = null;
  return {
    now: () => now,
    advance: ms => { now += ms; },
    setTimer: (fn, ms) => { pending = { fn, ms }; return { unref() {} }; },
    clearTimer: () => { pending = null; },
    pending: () => pending,
    fire: async () => { const p = pending; pending = null; if (p) await p.fn(); }
  };
}

test('semanal: no boot só agenda; roda quando passou uma semana; nunca com jogo aberto', async () => {
  const c = fakeClock();
  let last = c.now() - WEEK_MS - 1; // última conferência há mais de uma semana
  let runs = 0;
  let gameOpen = true;
  const results = [];
  const w = createWeeklyCheck({
    getLast: () => last,
    run: async () => { runs++; last = c.now(); return { ok: true }; },
    onResult: r => results.push(r),
    isGameRunning: () => gameOpen,
    firstDelayMs: 180000, retryMs: 600000,
    now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer
  });
  w.start();
  assert.equal(runs, 0, 'nada no boot');
  assert.equal(c.pending().ms, 180000, 'primeiro olhar 3 min depois');

  await c.fire(); // jogo aberto: não roda, tenta de novo depois
  assert.equal(runs, 0);
  assert.equal(c.pending().ms, 600000);

  gameOpen = false;
  await c.fire();
  assert.equal(runs, 1);
  assert.equal(results.length, 1);
  assert.equal(c.pending().ms, WEEK_MS, 'a próxima é daqui a uma semana');

  await c.fire(); // disparou antes da hora (relógio não andou): só reagenda
  assert.equal(runs, 1);
  w.stop();
  assert.equal(c.pending(), null);
});

test('semanal: última conferência recente espera o que falta; falha não vira laço', async () => {
  const c = fakeClock();
  const w = createWeeklyCheck({
    getLast: () => c.now() - (WEEK_MS - 3600000), // falta 1 h
    run: async () => { throw new Error('boom'); },
    now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer
  });
  w.start();
  await c.fire();
  assert.equal(c.pending().ms, 3600000);

  let last = 0;
  const w2 = createWeeklyCheck({
    getLast: () => last,
    run: async () => { throw new Error('disco sumiu'); },
    retryMs: 600000, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, log: () => {}
  });
  w.stop();
  w2.start();
  await c.fire();
  assert.equal(c.pending().ms, 600000, 'falhou: tenta de novo em 10 min, não na hora');
  w2.stop();
});

const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orb-check-'));
function writeExe(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.alloc(bytes, 1));
}

test('autoCheck: corrige sozinho o certo, avisa do provável e do sumido, ignora o desinstalado e grava a data', async () => {
  const tmp = mkTemp();
  try {
    const lib = path.join(tmp, 'Jogos');
    writeExe(path.join(lib, 'Hollow Knight', 'hollow_knight.exe'), 300);
    writeExe(path.join(lib, 'Cuphead', 'Cuphead.exe'), 200);
    writeExe(path.join(lib, 'Ori', 'ori.exe'), 120);
    writeExe(path.join(lib, 'Hades', 'Hades.exe'), 90);
    const dataDir = path.join(tmp, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'local-library.json'), '{}'); // sem isso lê as pastas reais do Playnite
    const m = createLocalLibraryManager({ dataDir, log: () => {} });
    await m.addFolder(lib);
    await m.importGames((await m.scanNow()).found);
    await m.checkIntegrity(); // grava os tamanhos
    const id = async t => (await m.getSummaryState()).games.find(g => (g.nome || g.title || g.name) === t || /ori/i.test(String(g.exePath || '')) && t === 'Ori');
    assert.equal(m.lastCheckAt(), 0);

    fs.renameSync(path.join(lib, 'Hollow Knight'), path.join(lib, 'Hollow Knight GOTY')); // certo
    fs.rmSync(path.join(lib, 'Cuphead'), { recursive: true }); // sumiu
    const ori = await id('Ori');
    assert.ok(ori, 'Ori importado');
    await m.markUninstalled([ori.id]); // desinstalado (D5)
    // e o mesmo arquivo reaparece noutra pasta: a correção sozinha NÃO religa quem a pessoa marcou desinstalado
    fs.renameSync(path.join(lib, 'Ori'), path.join(lib, 'Ori DE'));

    const r = await m.autoCheck({ now: 12345 });
    assert.deepEqual(r.fixed.map(x => x.nome), ['Hollow Knight']);
    assert.equal(r.moved, 0);
    assert.equal(r.gone, 1, 'só o Cuphead');
    assert.equal(r.attentionIds.length, 1);
    assert.equal(m.lastCheckAt(), 12345);
    const oriNow = (await m.getSummaryState()).games.find(g => g.id === ori.id);
    assert.equal(oriNow.uninstalled, true, 'continua desinstalado');
    assert.ok(!/Ori DE/.test(oriNow.exePath), 'não foi religado');
    const hk = (await m.getSummaryState()).gamesCount;
    assert.equal(hk, 4, 'corrigir não duplica');
    const again = await m.autoCheck({ now: 99999 });
    assert.equal(again.fixed.length, 0, 'já corrigido não aparece de novo');

    // o arquivo guarda a data (P3)
    await m.flush();
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'local-library.json'), 'utf8'));
    assert.equal(saved.ultimaConferencia, 99999);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('aviso: [Corrigir] abre a lista de correções; o main avisa com a ação local-fix e liga/desliga o agendador', () => {
  const idx = fs.readFileSync(path.join(__dirname, '../../main/fork/index.js'), 'utf8');
  assert.match(idx, /action: \{ type: 'open-tool', tool: 'local-fix' \}/);
  assert.match(idx, /if \(localCheck\) localCheck\.start\(\)/);
  assert.match(idx, /quitStep\('dispose\.localCheck'/);
  const mgr = fs.readFileSync(path.join(__dirname, '../../renderer/fork/layouts/manager.js'), 'utf8');
  assert.match(mgr, /toolId === 'local-fix'[\s\S]{0,400}openModal\('repair'\)/);
});

// ── Fatias 5–7: Logs da biblioteca (D8) com emuladores e Steam (D9) ───────────────────────────────
const { createLibraryChecks, snapshotShelves, diffSnapshots } = require('../../main/fork/library-checks');

const shelvesOf = (ps2, steam) => [
  { id: 'ps2', kind: 'console', name: 'PlayStation 2', games: ps2.map(([id, file, size]) => ({ kind: 'rom', id, title: id.split(':')[1], file, sizeBytes: size })) },
  { id: 'pc', kind: 'steam', name: 'PC', games: steam.map(id => ({ id, title: id })).concat([{ id: 'epic:x', title: 'Epic', source: 'epic' }, { id: 'local-1', title: 'Local', source: 'local' }]) }
];

test('log: emulador mudou de lugar/sumiu/novo, Steam desinstalada fora do app, só fontes conferíveis', () => {
  const a = snapshotShelves(shelvesOf([['ps2:God of War', 'D:/roms/gow.iso', 4000], ['ps2:Okami', 'D:/roms/okami.iso', 3000], ['ps2:Ico', 'D:/roms/ico.iso', 2000]], ['steam:1', 'steam:2']));
  assert.deepEqual(Object.keys(a).sort(), ['emu:ps2', 'loja:epic', 'steam']);
  assert.equal(Object.keys(a.steam.jogos).length, 2, 'Epic e Jogos Locais não entram na Steam');
  const b = snapshotShelves(shelvesOf([['ps2:God of War 2', 'E:/ps2/gow.iso', 4000], ['ps2:Ico', 'D:/roms/ico.iso', 2000], ['ps2:Rez', 'D:/roms/rez.iso', 1000]], ['steam:1']));
  const { fontes } = diffSnapshots(a, b);
  const ps2 = fontes.find(f => f.id === 'emu:ps2');
  assert.equal(ps2.movidos, 1, 'mesmo arquivo e tamanho noutro caminho');
  assert.equal(ps2.sumidos, 1);
  assert.deepEqual(ps2.nomes.sumidos, ['Okami']);
  assert.equal(ps2.novos, 1);
  const st = fontes.find(f => f.id === 'steam');
  assert.equal(st.sumidos, 1);
  assert.equal(fontes[fontes.length - 1].tipo, 'steam', 'Steam por último');
});

test('log: fonte que não respondeu não vira "tudo sumiu" e guarda a foto antiga', () => {
  const a = snapshotShelves(shelvesOf([['ps2:Ico', 'D:/roms/ico.iso', 2000]], ['steam:1']));
  const off = snapshotShelves([{ id: 'ps2', kind: 'console', name: 'PlayStation 2', games: [] }]);
  const d = diffSnapshots(a, off);
  assert.ok(d.fontes.every(f => f.naoLida));
  assert.deepEqual(d.next, a);
  const back = diffSnapshots(d.next, a);
  assert.ok(back.fontes.every(f => !f.naoLida && f.sumidos === 0 && f.novos === 0));
});

test('log: grava por fonte, primeira conferência só conta, limita a 120 e limpa', async () => {
  const tmp = mkTemp();
  try {
    const lc = createLibraryChecks({ dataDir: tmp, log: () => {} });
    const sh = shelvesOf([['ps2:Ico', 'D:/roms/ico.iso', 2000]], ['steam:1']);
    const e1 = await lc.record({ tipo: 'semanal', at: 1, local: { totalChecked: 5, fixed: [{ id: 'a', nome: 'Celeste' }], moved: 0, gone: 1 }, shelves: sh });
    assert.deepEqual(e1.fontes.map(f => f.id), ['local', 'emu:ps2', 'loja:epic', 'steam']);
    assert.equal(e1.fontes[0].corrigidos, 1);
    assert.ok(e1.fontes[1].primeira && e1.fontes[1].novos === 0);
    for (let i = 2; i <= 130; i++) await lc.record({ tipo: 'semanal', at: i * 60000, local: { totalChecked: 1 } });
    await lc.flush();
    const again = createLibraryChecks({ dataDir: tmp, log: () => {} });
    const list = await again.list();
    assert.equal(list.length, 120);
    assert.equal(list[0].at, 130 * 60000);
    assert.ok(fs.existsSync(path.join(tmp, 'library-snapshot.json')));
    await again.clear();
    assert.equal((await again.list()).length, 0);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('log: IPC, ponte, rota local-logs e entrada em Configurações (P1)', () => {
  const rd = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
  const idx = rd('main/fork/index.js');
  for (const ch of ['checksList', 'checksClear', 'checksRecord']) {
    assert.ok(idx.includes(`handle('fork:local:${ch}'`), ch);
    assert.ok(rd('preload.js').includes(`'fork:local:${ch}'`), ch);
  }
  assert.match(idx, /libScan\.start\(\{ tipo: 'auto' \}\)/);
  assert.match(rd('renderer/fork/layouts/manager.js'), /toolId === 'local-logs'[\s\S]{0,300}openModal\('history'\)/);
  assert.match(rd('renderer/fork/theme/console-settings.js'), /rowId === 'openLibLogs' \? 'history'/);
  assert.match(rd('renderer/fork/desktop/desktop-settings-native.js'), /case 'openLibLogs': env\.openTool\('local-logs'\)/);
  const ui = rd('renderer/fork/local/local-ui.js');
  assert.match(ui, /await checkHealth\(\);\s*await recordManualCheck\(\);/);
});

test('log (revisão): queda grande é suspeita e não perde a foto; multi-disco muda de id mas é o mesmo jogo', () => {
  const many = Array.from({ length: 40 }, (_, i) => [`ps2:G${i}`, `D:/roms/g${i}.iso`, 0]);
  const a = snapshotShelves(shelvesOf(many, ['steam:1']));
  const b = snapshotShelves(shelvesOf(many.slice(0, 5), ['steam:1'])); // HD com 35 ROMs fora
  const d = diffSnapshots(a, b);
  const ps2 = d.fontes.find(f => f.id === 'emu:ps2');
  assert.equal(ps2.suspeita, true);
  assert.equal(Object.keys(d.next['emu:ps2'].jogos).length, 40, 'a foto guarda os que sumiram');
  const back = diffSnapshots(d.next, a).fontes.find(f => f.id === 'emu:ps2');
  assert.equal(back.novos, 0, 'HD voltou: nada aparece como novo');

  const x = snapshotShelves(shelvesOf([['ps2:D:/r/FF (Disc 1).iso', 'D:/r/FF (Disc 1).iso', 0]], []));
  x['emu:ps2'].jogos['ps2:D:/r/FF (Disc 1).iso'].t = 'Final Fantasy';
  const y = snapshotShelves(shelvesOf([['ps2:D:/r/FF (Disc 2).iso', 'D:/r/FF (Disc 2).iso', 0]], []));
  y['emu:ps2'].jogos['ps2:D:/r/FF (Disc 2).iso'].t = 'Final Fantasy';
  const m = diffSnapshots(x, y).fontes.find(f => f.id === 'emu:ps2');
  assert.deepEqual([m.movidos, m.sumidos, m.novos], [1, 0, 0]);
});

test('log (revisão): "Conferir agora" repetido em 30 s não vira outro registro; manuais não expulsam semanais', async () => {
  const tmp = mkTemp();
  try {
    const lc = createLibraryChecks({ dataDir: tmp, log: () => {} });
    await Promise.all([lc.list(), lc.record({ tipo: 'semanal', at: 1000, local: { totalChecked: 1 } })]); // carga única
    await lc.record({ at: 100000, local: { totalChecked: 1 } });
    await lc.record({ at: 110000, local: { totalChecked: 2 } });
    let list = await lc.list();
    assert.equal(list.length, 2);
    assert.equal(list[0].fontes[0].conferidos, 2);
    for (let i = 0; i < 60; i++) await lc.record({ at: 200000 + i * 60000, local: { totalChecked: 1 } });
    list = await lc.list();
    assert.equal(list.filter(e => e.tipo === 'manual').length, 40);
    assert.ok(list.some(e => e.tipo === 'semanal'), 'a semanal continua');
    await lc.flush();
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
