'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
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
