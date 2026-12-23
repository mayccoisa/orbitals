'use strict';
// Configurações, Recompilações: a mesma regra atende o Console e o Desktop (23/12/2026)
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../renderer/fork/recomp/recomp-setrows.js');
const t = (k, p = {}) => String(k && typeof k === 'object' ? (p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (_, x) => p[x]);
const rc = () => ({ launcher: { updates: 2 }, manual: [{ update: true }, { update: false }], updater: { status: { running: false }, config: { autoCompileAfterUpdate: true } } });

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

test('compilar depois de atualizar: inverte o valor gravado', async () => {
  const snap = { recomp: rc() }, pedidos = [];
  const f = { recompUpdateConfig: async p => { pedidos.push(p.autoCompileAfterUpdate); return p; } };
  await R.setCompile(f, snap, t); await R.setCompile(f, snap, t);
  assert.deepEqual(pedidos, [false, true]);
});
