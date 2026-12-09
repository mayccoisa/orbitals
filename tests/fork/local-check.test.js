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

