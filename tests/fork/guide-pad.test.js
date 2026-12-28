'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { decode } = require('../../main/fork/guide-pad');

test('Guia normaliza eixo vertical, gatilhos e botões por slot sem misturar a bateria', () => {
  const p = decode('2 4097 0 255 -32768 32767 0 0 2');
  assert.equal(p.slot, 2);
  assert.equal(p.battery, 2);
  assert.deepEqual(p.axes, [-1, -1, 0, -0]);
  assert.deepEqual(p.buttons.flatMap(({ value }, i) => value ? [i] : []), [0, 7, 12]);
  assert.equal(decode('2 12'), null);
  assert.equal(decode('6 0 0 0 0 0 0 0 0'), null);
});

test('Guia Controles (pads.js): não exibe nem permite configurar controle quando nenhum está conectado', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'guide', 'pads.js'), 'utf8');
  const win = {};
  const ctx = vm.createContext({
    window: win,
    navigator: { getGamepads: () => [] },
    document: { getElementById: () => ({ textContent: '' }) }
  });
  vm.runInContext(src, ctx);
  const rowsEmpty = [];
  const htmlEmpty = [];
  win.OrbitalsPads.rows(null, { addRow: r => rowsEmpty.push(r), htmlParts: htmlEmpty, sys: { pads: [] }, openSubView: () => {} });
  assert.equal(rowsEmpty.length, 0);
  assert.ok(htmlEmpty.join('').includes('Nenhum controle conectado'));

  // Com 1 controle conectado, só exibe esse controle
  const rowsOne = [];
  const htmlOne = [];
  win.OrbitalsPads.rows(null, {
    addRow: r => rowsOne.push(r),
    htmlParts: htmlOne,
    sys: { pads: [{ slot: 0, player: 1, name: 'XInput Controller (0)' }] },
    openSubView: () => {}
  });
  assert.equal(rowsOne.length, 1);
  assert.equal(rowsOne[0].id, 'player0');
  assert.equal(rowsOne[0].badge, 'Conectado');
});
