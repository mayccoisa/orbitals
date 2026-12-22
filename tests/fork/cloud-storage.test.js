'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCloudStorage, parseMods, parseMirror, groupSaves } = require('../../main/fork/cloud-storage');

const json = (status, data) => ({ status, body: Buffer.from(JSON.stringify(data)) });
const MODS = { jogos: [{ jogo: 'silksong', titulo: 'Hollow Knight: Silksong', enviadoEm: '2026-12-20T10:00:00Z', aparelhoNome: 'PC', mods: 3, bytes: 500 }], usados: 800, limiteTotal: 8000 };
const SAVES = { itens: [
  { pasta: 'Hollow Knight_ Silksong', aparelhoId: 'pc', aparelhoNome: 'PC', esteAparelho: true, arquivos: 2, bytes: 50, atualizadoEm: '2026-12-20T10:00:00Z' },
  { pasta: 'Hollow Knight: Silksong', aparelhoId: 'ally', aparelhoNome: 'ROG Ally', esteAparelho: false, arquivos: 1, bytes: 7, atualizadoEm: '2026-12-21T10:00:00Z' },
  { pasta: '_MemoryCard', aparelhoId: 'pc', aparelhoNome: 'PC', esteAparelho: true, arquivos: 4, bytes: 9, atualizadoEm: '2026-12-01T10:00:00Z' }], truncado: false };
const make = (answers, extra = {}) => createCloudStorage({ hasAccount: () => true, request: async p => { const a = answers[p.split('/').pop()]; if (a instanceof Error) throw a; return a; }, ...extra });

test('junta o mesmo jogo de dois aparelhos, do mais recente para o mais antigo', async () => {
  const r = await make({ mods: json(200, MODS), cofre: json(200, SAVES) }).get();
  assert.equal(r.account, true);
  assert.deepEqual([r.mods.used, r.mods.limit, r.mods.items[0].mods, r.mods.items[0].devices[0].name], [800, 8000, 3, 'PC']);
  assert.equal(r.saves.items.length, 2);
  const [game, card] = r.saves.items;
  assert.deepEqual([game.files, game.bytes, game.devices.map(d => d.name)], [3, 57, ['ROG Ally', 'PC']]);
  assert.equal(card.memoryCard, true);
  assert.equal(r.saves.bytes, 66);
  assert.equal(r.saves.onlyHere, false);
});

test('servidor sem a rota: mostra o que este aparelho enviou e avisa', async () => {
  const state = { 'Celeste/a/0.celeste': '10:1700000000', 'Celeste/1.celeste': '5:1700000100', '_MemoryCard/ps2/x.zip': '7:1700000000', solto: '1:1', 'Ruim/x': 'abc' };
  const r = await make({ mods: json(403, {}), cofre: json(404, {}) }, { readMirror: async () => state, getDeviceName: () => 'PC' }).get();
  assert.equal(r.saves.onlyHere, true);
  assert.deepEqual(r.saves.items.map(g => [g.title, g.files, g.bytes]), [['Celeste', 2, 15], ['Memory Card', 1, 7]]);
  assert.equal(r.mods.error, '', 'conta sem mods na nuvem não é falha');
});

test('uma parte que falha não derruba a outra, e o erro sai em português', async () => {
  const net = Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' });
  const r = await make({ mods: net, cofre: json(200, SAVES) }).get();
  assert.match(r.mods.error, /Sem conexão/);
  assert.equal(r.saves.items.length, 2);
  const bad = await make({ mods: { status: 200, body: Buffer.from('<html>') }, cofre: json(500, {}) }).get();
  assert.match(bad.mods.error, /problema/);
  assert.match(bad.saves.error, /problema/);
});

test('sem conta nada sai do PC, e resposta estranha não quebra', async () => {
  let calls = 0;
  const s = createCloudStorage({ hasAccount: () => false, request: async () => { calls++; } });
  assert.deepEqual(await s.get(), { account: false });
  assert.equal(calls, 0);
  assert.deepEqual(parseMods(null), { items: [], used: 0, limit: 0 });
  assert.deepEqual(parseMods({ jogos: [null, 5, { titulo: 'X', bytes: -1, mods: 'a' }] }).items.map(i => [i.title, i.bytes, i.mods]), [['X', 0, 0]]);
  assert.deepEqual(parseMirror(null, 'PC'), []);
  assert.deepEqual(groupSaves([]), []);
});
