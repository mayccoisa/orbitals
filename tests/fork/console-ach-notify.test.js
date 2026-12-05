'use strict';
// [FORK] Regras da tela de notificações de conquista do console (docs/GUIA-NOTIFICACOES-PLAN.md, fatia 2).
const test = require('node:test');
const assert = require('node:assert/strict');
const { ROWS, stepValue, labelOf } = require('../../renderer/fork/theme/console-ach-notify.js');
const { cleanSettings } = require('../../main/fork/achievements.js');

const row = key => ROWS.find(r => r.key === key);

test('console-ach-notify: setas mudam o valor; range para nas pontas, lista dá a volta, toggle inverte', () => {
  const s = cleanSettings({});
  assert.equal(stepValue(row('toastSeconds'), { ...s, toastSeconds: 15 }, 1), 15);
  assert.equal(stepValue(row('toastSeconds'), { ...s, toastSeconds: 3 }, -1), 3);
  assert.equal(stepValue(row('toastStyle'), s, 1), 'xbox');
  assert.equal(stepValue(row('toastStyle'), s, -1), 'compact');
  assert.equal(stepValue(row('toastHeader'), s, 1), false);
  assert.equal(labelOf(row('toastRarityPos'), s), 'Troféu à direita');
  assert.equal(labelOf(row('toastVolume'), s), '70%');
});

test('console-ach-notify: toda linha grava uma chave que o cleanSettings aceita, e cor de destaque só no Xbox', () => {
  const s = cleanSettings({});
  for (const r of ROWS.filter(x => x.key)) {
    const next = stepValue(r, s, 1);
    const [a, b] = r.key.split('.');
    if (b) assert.equal(cleanSettings({ ...s, [a]: { [b]: next } })[a][b], next, r.key);
    else assert.deepEqual(cleanSettings({ ...s, [r.key]: next })[r.key], next, r.key);
  }
  assert.equal(row('toastAccent').when(s), false);
  assert.equal(row('toastAccent').when({ ...s, toastStyle: 'xbox' }), true);
});
