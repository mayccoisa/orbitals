'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '../../renderer/fork/util/lazy-3d.js'), 'utf8');

function boot(openInto = '') {
  const added = [], timers = [];
  const window = { boxshelf: { log() {}, getConfig: async () => ({ config: { ui: { openInto } } }) }, requestIdleCallback: f => f() };
  let paint = null;
  class PerformanceObserver { constructor(cb) { paint = () => cb({ getEntriesByName: () => [1] }); } observe() {} disconnect() {} }
  const document = { createElement: () => ({}), head: { appendChild: s => added.push(s) } };
  vm.runInNewContext(code, { window, document, performance, PerformanceObserver, console, setTimeout: (f, ms) => timers.push([f, ms]) });
  return { api: window.FORK_3D, added, timers, paint: () => paint() };
}
const settle = () => new Promise(r => setImmediate(r));

test('o bloco 3D só entra depois da 1ª pintura, na ordem, e uma vez', async () => {
  const b = boot();
  await settle();
  assert.equal(b.added.length, 0);
  assert.equal(b.api.pendente(), true);
  b.paint();
  b.timers.forEach(([f]) => f());
  assert.equal(b.added.length, 7);
  assert.equal(b.added[0].src, 'vendor/three.bundle.js');
  assert.equal(b.added[6].src, 'museum.js');
  assert.ok(b.added.every(s => s.async === false));
  b.added.forEach(s => s.onload());
  assert.equal(await b.api.load(), true);
  assert.equal(b.api.pendente(), false);
});

test('se um arquivo falhar, a nova tentativa pede só ele', async () => {
  const b = boot();
  const first = b.api.load();
  b.added.forEach((s, i) => (i === 3 ? s.onerror() : s.onload()));
  assert.equal(await first, false);
  assert.equal(b.api.pendente(), false, 'o aquecimento não fica esperando');
  const again = b.api.load();
  assert.deepEqual(b.added.slice(7).map(s => s.src), ['inspect3d.js']);
  b.added[7].onload();
  assert.equal(await again, true);
});

test('Abrir em Museu carrega já, sem esperar a pintura', async () => {
  const b = boot('museum');
  await settle();
  assert.equal(b.added.length, 7);
});
