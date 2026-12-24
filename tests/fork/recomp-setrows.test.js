'use strict';
// Configurações, Recompilações: a mesma regra atende o Console e o Desktop (23/12/2026)
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../renderer/fork/recomp/recomp-setrows.js');
const t = (k, p = {}) => String(k && typeof k === 'object' ? (p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (_, x) => p[x]);
const rc = () => ({ launcher: { updates: 2 }, manual: [{ update: true }, { update: false }], updater: { status: { running: false } } });

test('conta launcher e pastas, e vira Cancelar enquanto atualiza', () => {
  assert.equal(R.view(rc(), false, t).sub, '3 recompilações com versão nova');
  assert.equal(R.view(rc(), false, t).btn, 'Atualizar');
  assert.equal(R.view(rc(), true, t).btn, 'Cancelar');
  assert.equal(R.view(null, false, t).sub, 'Nenhuma versão nova encontrada');
});

test('atualizar: roda, diz o resultado e relê o estado mesmo quando falha', async () => {
  const snap = { recomp: rc() }; let releu = 0, cancelou = 0;
  const f = { recompUpdateAll: async () => ({ updated: 2, failed: 1 }), recompUpdateCancel: async () => { cancelou++; }, recompState: async () => { releu++; return rc(); } };
  assert.equal(await R.updateAll(f, snap, false, fn => fn(), t), '2 recompilações atualizadas, 1 com erro.');
  f.recompUpdateAll = async () => { throw new Error('Feche o jogo'); };
  await assert.rejects(R.updateAll(f, snap, false, fn => fn(), t), /Feche o jogo/);
  assert.equal(releu, 2);
  await R.updateAll(f, snap, true, () => assert.fail('não pode começar outra'), t);
  assert.equal(cancelou, 1);
});

test('uma linha por jogo: chave para quem dá, Escolher para quem falta o arquivo, no fim da lista', async () => {
  const snap = { recomp: { rebuild: [{ id: 'rl-a', title: 'A', on: true, missing: [{ id: 'game', label: 'ISO' }] }, { id: 'rl-c', title: 'C', on: false, missing: [] }, { id: 'rl-b', title: 'B', on: true, stale: true, missing: [] }] } };
  const g = R.games(snap.recomp, t);
  assert.deepEqual(g.map(x => [x.id, x.need, x.on]), [['rl-b', '', true], ['rl-c', '', false], ['rl-a', 'game', true]]);
  assert.equal(g[2].sub, 'Falta: ISO');
  const pedidos = [];
  const f = { recompSetRebuild: async (id, on) => { pedidos.push([id, on]); return { id, on }; }, recompPickInput: async (id, i) => { pedidos.push([id, i]); return { ok: true }; }, recompState: async () => ({ rebuild: [] }) };
  await R.setGame(f, snap, 'rl-c', t); await R.setGame(f, snap, 'rl-c', t);
  assert.equal(await R.pickFile(f, snap, 'recompFile:rl-a:game', t), 'Arquivo guardado.');
  assert.deepEqual(pedidos, [['rl-c', true], ['rl-c', false], ['rl-a', 'game']]);
  assert.deepEqual(R.games(null, t), []);
});
