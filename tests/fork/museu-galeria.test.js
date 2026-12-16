'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = { BS3D: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../renderer/fork/museum/gallery.js'), 'utf8'), { window });
const { display } = window.FORK_MUSEUM;

function fixture() {
  const pending = [], released = [];
  const api = {
    loadTex: url => url,
    whenLoaded: (url, ok, fail) => pending.push({ url, ok, fail }),
    unref: url => released.push(url),
    current: () => false
  };
  const games = ['a', 'a', 'b', 'c', 'd', 'e'].map(front => ({ _g: { art: { front } }, front: () => front }));
  games.unshift({ front: () => assert.fail('Não deve gerar capa para a moldura') });
  return { row: { games }, api, pending, released };
}

test('A exposição respeita o espaço livre, evita repetições e limita a carga por linha', () => {
  const { row, api, pending } = fixture();
  const seen = new Set();
  display(row, {}, 1, 1.5, seen, api);
  assert.equal(pending.length, 0);
  display(row, {}, 1, 10, seen, api);
  assert.deepEqual(pending.map(p => p.url), ['a', 'b', 'c', 'd']);
  display(row, {}, 1, 10, seen, api);
  assert.deepEqual(pending.map(p => p.url), ['a', 'b', 'c', 'd', 'e']);
});

test('A sala limita a exposição a 12 capas e libera cargas atrasadas ou com erro', () => {
  const { row, api, pending, released } = fixture();
  const seen = new Set(Array.from({ length: 10 }, (_, i) => String(i)));
  display(row, {}, 0, 6, seen, api);
  assert.equal(pending.length, 2);
  pending[0].ok();
  pending[1].fail();
  assert.deepEqual(released, ['a', 'b']);
});

const { bays } = window.FORK_MUSEUM;
const slots = n => Array.from({ length: n }, (_, i) => i);

test('Revistas e guias crescem de modo independente, com uma linha mínima e quatro capas por linha', () => {
  for (const n of [0, 1, 3, 4, 5, 8, 9, 12, 13, 16]) {
    const [mag, guide] = bays(slots(n), [], 4);
    assert.equal(mag.used, Math.max(1, Math.ceil(n / 4)));
    assert.equal(mag.first + mag.used, 4);
    assert.equal(guide.used, 1);
    assert.equal(guide.first, 3);
    assert.equal(guide.guide, true);
  }
});

test('O excedente abre outro módulo sem perder posições nem misturar categorias', () => {
  for (const lines of [1, 2, 4, 8]) {
    for (const cinema of [true, false]) {
      const modules = bays(slots(35), slots(17), lines, cinema ? Array.from({ length: 34 }, (_, i) => ({ type: i % 2 ? 'series' : 'movie' })) : []);
      for (const m of modules) {
        assert.ok(m.first >= 0 && m.first + m.used <= lines);
        assert.ok(m.per <= 4 && m.list.length <= m.used * m.per);
        if (m.shared) assert.equal(m.first + m.used, Math.ceil(lines / 2));
      }
      for (const guide of [false, true]) {
        const group = Array.from(modules).filter(m => m.guide === guide);
        assert.deepEqual(group.flatMap(m => m.list), slots(guide ? 17 : 35));
        assert.equal(group.filter(m => m.shared).length, cinema && lines > 1 ? 1 : 0);
      }
    }
  }
});

test('O cinema só reserva as linhas necessárias na categoria correspondente', () => {
  const [mag, guide] = bays([], [], 4, [{ type: 'series' }]);
  assert.equal(mag.top, null);
  assert.equal(mag.first, 3);
  assert.equal(guide.top, 3);
  assert.equal(guide.first, 2);
  const [film, other] = bays([], [], 4, slots(5).map(() => ({ type: 'movie' })));
  assert.equal(film.top, 2);
  assert.equal(other.top, null);
});

const { arrange, belongs } = window.FORK_MUSEUM;
test('Guias ficam acima das revistas na mesma largura e com seleção independente', () => {
  for (const [n, m] of [[6, 3], [0, 0], [3, 6], [8, 8]]) {
    const [base, upper] = arrange(bays(slots(n), slots(m), 4));
    assert.equal(upper.end, base.first);
    assert.equal(upper.per, base.per);
    assert.equal(upper.first + upper.used, base.first);
    const item = { mesh: { userData: { home: { x: 1 } } }, d: { kind: 'guide' } };
    assert.equal(belongs({ ...base, x0: 0, x1: 2 }, item), false);
    assert.equal(belongs({ ...upper, x0: 0, x1: 2 }, item), true);
  }
});

test('A coluna se divide se a altura for insuficiente ou houver séries sob os guias', () => {
  for (const modules of [bays([], [], 1), bays(slots(13), slots(3), 4), bays([], [], 4, [{ type: 'series' }])]) {
    assert.ok(!arrange(modules)[1].stacked);
  }
});
