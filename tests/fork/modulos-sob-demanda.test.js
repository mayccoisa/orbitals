'use strict';
// [FORK] util/modulos-sob-demanda.js: Loja e Capturas saíram do boot (revisão técnica, fatia 4, 20/12/2026).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'util', 'modulos-sob-demanda.js'), 'utf8');

// document falso: appendChild de <script> "carrega" chamando o módulo falso registrado para o src
function montar(modulos, { falhar = new Set() } = {}) {
  const pedidos = [];
  const win = {};
  const document = {
    createElement: () => ({}),
    head: {
      appendChild(s) {
        pedidos.push(s.src);
        setImmediate(() => {
          if (falhar.has(s.src)) { falhar.delete(s.src); s.onerror(); return; }
          if (modulos[s.src]) modulos[s.src](win);
          s.onload();
        });
      }
    }
  };
  const avisos = [];
  vm.runInNewContext(SRC, { window: win, document, console: { warn: (...a) => avisos.push(a.join(' ')) }, Promise, Error });
  return { win, pedidos, avisos };
}

test('Loja e Capturas nascem como esboço e não carregam nada no boot', () => {
  const { win, pedidos } = montar({});
  assert.strictEqual(win.FORK_STORE.__esboco, true);
  assert.strictEqual(win.FORK_CAPTURES.__esboco, true);
  assert.strictEqual(typeof win.FORK_STORE.openModal, 'function');
  assert.strictEqual(typeof win.FORK_CAPTURES.renderInto, 'function');
  assert.deepStrictEqual(pedidos, []);
});

test('a primeira chamada carrega o arquivo e repassa os argumentos ao módulo real', async () => {
  const chamadas = [];
  const { win, pedidos } = montar({
    'fork/store/store-ui.js': w => { w.FORK_STORE = { openModal: tab => chamadas.push(['openModal', tab]), renderInto: (el, sub) => chamadas.push(['renderInto', el, sub]) }; }
  });
  const esboco = win.FORK_STORE;
  await Promise.all([esboco.openModal('wishlist'), esboco.renderInto('host', 'deals')]);
  assert.deepStrictEqual(pedidos, ['fork/store/store-ui.js'], 'duas chamadas juntas carregam o arquivo uma vez só');
  assert.deepStrictEqual(chamadas, [['openModal', 'wishlist'], ['renderInto', 'host', 'deals']]);
  assert.strictEqual(win.FORK_STORE.__esboco, undefined, 'o módulo real tomou o lugar do esboço');
  await esboco.openModal('x');
  assert.strictEqual(pedidos.length, 1, 'quem guardou o esboço segue usando o módulo já carregado');
});

test('fechar ou parar sem ter aberto não carrega nada', async () => {
  const { win, pedidos } = montar({});
  await win.FORK_STORE.closeModal();
  await win.FORK_STORE.refresh();
  await win.FORK_CAPTURES.closeModal();
  assert.deepStrictEqual(pedidos, []);
});

test('falha ao carregar avisa e a próxima chamada tenta de novo', async () => {
  const chamadas = [];
  const { win, pedidos, avisos } = montar({
    'fork/captures/captures-ui.js': w => { w.FORK_CAPTURES = { openModal: () => chamadas.push('aberto') }; }
  }, { falhar: new Set(['fork/captures/captures-ui.js']) });
  await win.FORK_CAPTURES.openModal();
  assert.strictEqual(chamadas.length, 0);
  assert.match(avisos[0], /FORK_CAPTURES\.openModal: fork\/captures\/captures-ui\.js não carregou/);
  await win.FORK_CAPTURES.openModal();
  assert.deepStrictEqual(chamadas, ['aberto']);
  assert.strictEqual(pedidos.length, 2);
});

test('o index.html não carrega mais Loja nem Capturas e carrega o esboço antes de quem os chama', () => {
  const html = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /store\/store-ui\.js|captures\/captures-ui\.js/);
  const pos = n => html.indexOf(n);
  assert.ok(pos('fork/util/modulos-sob-demanda.js') > 0);
  for (const quem of ['fork/layouts/manager.js', 'fork/layouts/recomp-hub.js']) assert.ok(pos('fork/util/modulos-sob-demanda.js') < pos(quem), quem);
});
