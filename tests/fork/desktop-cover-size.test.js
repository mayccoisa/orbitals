'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SIZES, columnsFor } = require('../../renderer/fork/desktop/desktop-cover-size.js');

test('quantas capas cabem por linha sai da largura, sem faixa fixa', () => {
  assert.deepEqual([1280, 1366, 1920, 2560].map(w => columnsFor(w, 'm')), [5, 5, 8, 12]);
  assert.deepEqual(['p', 'm', 'g'].map(s => columnsFor(1920, s)), [10, 8, 6]);
  assert.equal(columnsFor(1920, 'inventado'), 8, 'tamanho desconhecido vale o médio');
});

test('a capa nunca fica menor que a mínima nem passa do dobro dela', () => {
  for (const size of Object.keys(SIZES)) for (let w = 1100; w <= 3000; w += 7) {
    const cols = columnsFor(w, size);
    const width = (w - 320 - (cols - 1) * 16) / cols;
    assert.ok(width >= SIZES[size] && width < SIZES[size] * 2, `${size} em ${w}: ${width}`);
  }
});

test('janela estreita ou larga demais respeita o piso e o teto', () => {
  assert.equal(columnsFor(400, 'g'), 3);
  assert.equal(columnsFor(7680, 'p'), 16);
  assert.equal(columnsFor(NaN, 'm'), 3);
});
