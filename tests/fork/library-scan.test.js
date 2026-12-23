'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createLibraryScan, everyMs, cleanEvery } = require('../../main/fork/library-scan');
const { createLibraryChecks, snapshotShelves } = require('../../main/fork/library-checks');
const { createWeeklyCheck } = require('../../main/fork/local-check');
const UI = require('../../renderer/fork/library/library-scan');

const rom = (id, title) => ({ id, title, kind: 'rom', file: `X:\\${id}`, sizeBytes: id.length });
const ps2 = (...g) => ({ id: 'ps2', kind: 'console', name: 'PlayStation 2', games: g });
const pc = (...g) => ({ id: 'pc', kind: 'steam', name: 'PC', games: g });
const steam = n => ({ id: 'steam-' + n, title: 'S' + n, kind: 'steam', source: 'steam' });

function harness(o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-scan-'));
  const checks = createLibraryChecks({ dataDir: dir });
  const seen = [];
  const h = { shelves: [], conta: null, local: null, clock: 1e12, playing: false, changed: 0, checks, seen, end: async () => { await checks.flush(); fs.rmSync(dir, { recursive: true, force: true }); } };
  h.scan = createLibraryScan({
    systems: () => [{ id: 'ps2', name: 'PlayStation 2' }], hasSteam: () => true, hasLocal: () => true, checks,
    scanLibrary: async () => { h.scan.step({ id: 'ps2', name: 'PlayStation 2' }); const s = h.shelves.find(x => x.id === 'ps2'); if (s) h.scan.step({ id: 'ps2', name: 'PlayStation 2' }, s); return h.shelves; },
    steamAccount: async () => h.conta, localCheck: async () => h.local, isGameRunning: () => h.playing,
    onProgress: v => seen.push(v), onChanged: () => h.changed++, now: () => h.clock, ...o
  });
  h.run = async tipo => { h.clock += 6e5; return (await h.scan.start({ tipo })).entry; };
  return h;
}

test('varredura: novos, não encontrados, novos na conta e saldo saem da comparação com a anterior', async () => {
  const h = harness();
  try {
    h.shelves = [ps2(rom('a', 'Ico'), rom('bb', 'Okami')), pc(steam(1), { id: 'epic-1', title: 'RL', kind: 'steam', source: 'epic' })];
    h.conta = { steamId: '7656', notInstalled: [{ appid: 5, title: 'Hades' }] };
    h.local = { totalChecked: 3, fixed: [], moved: 0, gone: 0, novos: 0, achados: [] };
    const a = await h.run('auto');
    assert.equal(a.total, 7);
    assert.equal(a.saldo, undefined, 'a primeira não tem com o que comparar');
    assert.deepEqual(a.resumo, { novos: 0, naoEncontrados: 0, novosConta: 0, paraEscolher: 0, movidos: 0 });
    assert.equal(a.fontes.find(f => f.id === 'steam').naoInstalados, 1);
    assert.ok(a.fontes.some(f => f.id === 'loja:epic'));
    assert.equal(h.changed, 0, 'nada mudou: não relê a tela');

    h.shelves = [ps2(rom('a', 'Ico'), rom('ccc', 'Shadow'), rom('dddd', 'Rez')), pc(steam(1), h.shelves[1].games[1])];
    h.conta.notInstalled.push({ appid: 9, title: 'Celeste' });
    h.local = { totalChecked: 3, fixed: [], moved: 0, gone: 1, novos: 2, achados: ['Jogo A', 'Jogo B'] };
    const b = await h.run('auto');
    assert.deepEqual(b.resumo, { novos: 2, naoEncontrados: 2, novosConta: 1, paraEscolher: 2, movidos: 0 });
    assert.equal(b.saldo, 1);
    assert.deepEqual(b.fontes.find(f => f.id === 'steam').nomes.novosConta, ['Celeste']);
    assert.deepEqual(b.fontes.find(f => f.id === 'local').nomes.novos, ['Jogo A', 'Jogo B']);
    assert.equal(h.changed, 1);
    assert.equal((await h.checks.list()).length, 2, 'o histórico guarda as duas');
  } finally { await h.end(); }
});

test('varredura: jogo instalado e depois desinstalado não vira novo na conta; Steam fora do ar não apaga o que já se sabia', async () => {
  const h = harness();
  try {
    h.shelves = [pc(steam(1), steam(2))]; h.conta = { steamId: '1', notInstalled: [] };
    await h.run();
    h.shelves = [pc(steam(1))]; h.conta = { erro: true };
    assert.equal((await h.run()).fontes.find(f => f.id === 'steam').contaErro, true);
    h.conta = { steamId: '1', notInstalled: [{ appid: 2, title: 'S2' }] };
    assert.equal((await h.run()).resumo.novosConta, 0);
  } finally { await h.end(); }
});

test('varredura: duas seguidas em menos de 30 s ficam as duas no histórico', async () => {
  const h = harness();
  try {
    h.shelves = [ps2(rom('a', 'Ico'))];
    await h.scan.start(); h.clock += 1000;
    h.shelves = [ps2(rom('a', 'Ico'), rom('bb', 'Okami'))];
    await h.scan.start(); h.clock += 1000;
    await h.scan.start();
    assert.deepEqual((await h.checks.list()).map(e => e.saldo), [0, 1, undefined]);
  } finally { await h.end(); }
});

test('varredura: HD desligado não vira saldo negativo nem lista de não encontrados', async () => {
  const h = harness();
  try {
    h.shelves = [ps2(rom('a', 'Ico'), rom('bb', 'Okami')), pc(steam(1))];
    await h.run();
    h.shelves = [pc(steam(1))];
    const e = await h.run();
    assert.equal(e.saldo, 0);
    assert.equal(e.resumo.naoEncontrados, 0);
    assert.equal(e.fontes.find(f => f.id === 'emu:ps2').naoLida, true);
  } finally { await h.end(); }
});

test('varredura: andamento por fonte, uma por vez, nunca com jogo aberto; falha aparece e libera a próxima', async () => {
  const h = harness();
  try {
    h.shelves = [ps2(rom('a', 'Ico'))]; h.local = { totalChecked: 1, fixed: [] };
    const p = h.scan.start(), q = h.scan.start();
    assert.equal(p, q, 'pedida duas vezes, roda uma');
    await p;
    assert.ok(h.seen.some(v => v.running && v.fontes.find(f => f.id === 'emu:ps2').estado === 'lendo' && v.done === 0));
    const mid = h.seen.find(v => v.running && v.fontes.find(f => f.id === 'emu:ps2').estado === 'pronta');
    assert.equal(mid.fontes.find(f => f.id === 'emu:ps2').conferidos, 1, 'o número sai assim que o console termina');
    const last = h.seen.at(-1);
    assert.equal(last.running, false);
    assert.equal(last.done, last.total);
    h.playing = true;
    assert.deepEqual(await h.scan.start(), { ok: false, reason: 'game' });
    h.playing = false;
    const bad = harness({ scanLibrary: async () => { throw new Error('disco'); } });
    await assert.rejects(bad.scan.start(), /disco/);
    assert.equal(bad.scan.state().running, false);
    assert.equal(bad.scan.state().error, 'disco');
    await bad.end();
  } finally { await h.end(); }
});

test('varredura: sem Jogos Locais a data é gravada assim mesmo; com falha também conta como tentativa', async () => {
  let stamped = 0;
  const h = harness({ hasLocal: () => false, localCheck: async () => { stamped++; return null; } });
  try {
    h.shelves = [ps2(rom('a', 'Ico'))];
    const e = await h.run('auto');
    assert.equal(stamped, 1);
    assert.ok(!e.fontes.some(f => f.tipo === 'local'));
    assert.equal(h.scan.lastAt(), h.clock);
  } finally { await h.end(); }
  const bad = harness({ scanLibrary: async () => { throw new Error('x'); } });
  await assert.rejects(bad.scan.start());
  assert.equal(bad.scan.lastAt(), bad.clock, 'não tenta de novo em poucos minutos');
  await bad.end();
});

test('varredura: console desligado nas Configurações sai da conta, sem "não deu para ler"', async () => {
  let on = [{ id: 'ps2', name: 'PlayStation 2' }];
  const h = harness({ systems: () => on });
  try {
    h.shelves = [ps2(rom('a', 'Ico')), pc(steam(1))];
    await h.run();
    on = []; h.shelves = [pc(steam(1))];
    const e = await h.run();
    assert.ok(!e.fontes.some(f => f.id === 'emu:ps2'));
    assert.equal(e.total, 1);
  } finally { await h.end(); }
});

test('frequência: por conta, com só manual e toda abertura', () => {
  assert.equal(cleanEvery('__proto__'), undefined);
  assert.equal(everyMs('h6', 0, 0), 6 * 3600000);
  assert.equal(everyMs('lixo', 0, 0), 24 * 3600000);
  assert.equal(everyMs('abrir', 50, 100), 0);
  assert.equal(everyMs('abrir', 150, 100), Infinity, 'já varreu nesta abertura');
  let every = Infinity; const waits = [];
  const c = createWeeklyCheck({ getLast: () => 0, intervalMs: () => every, now: () => 1e12, setTimer: (f, ms) => { waits.push(ms); return 1; }, clearTimer() {}, run: async () => {} });
  c.start();
  assert.equal(c._dueIn(), Infinity, 'só manual nunca vence, nem sem varredura anterior');
  every = 1000; c.reschedule();
  assert.equal(c._dueIn(), 0);
  assert.equal(waits.length, 2);
  c.stop();
});

test('fontes: jogo adicionado à mão e local ficam fora da comparação', () => {
  const s = snapshotShelves([pc(steam(1), { id: 'custom-1', title: 'x', kind: 'steam', source: 'custom' }), { id: 'local', kind: 'steam', games: [{ id: 'local-1', source: 'local' }] }]);
  assert.deepEqual(Object.keys(s), ['steam']);
});

test('tela: textos do aviso e registro antigo sem resumo', () => {
  assert.equal(UI.pillText({ running: true, done: 2, total: 14, fontes: [{ nome: 'Steam', estado: 'lendo' }] }), 'Escaneando Steam (3 de 14)');
  assert.equal(UI.pillText({ running: false, fontes: [], result: { fontes: [] } }), 'Biblioteca em dia');
  assert.equal(UI.pillText({ running: false, fontes: [], result: { fontes: [{ tipo: 'emulador', novos: 1, sumidos: 2 }] } }), '1 novo · 2 não encontrados');
  assert.equal(UI.signed(-3), '−3');
});
