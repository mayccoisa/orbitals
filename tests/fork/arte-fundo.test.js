'use strict';
// [FORK] Arte de fundo do jogo ajustada à tela (dono, 22/12/2026): escolha da imagem e classificação pelo formato.
const test = require('node:test');
const assert = require('node:assert/strict');
const TAM = { 'pano.jpg': [1920, 620], 'capa.jpg': [600, 900], 'foto.jpg': [1920, 1080] };
global.Image = class { set src(u) { setImmediate(() => { const t = TAM[u]; if (!t) return this.onerror(); [this.naturalWidth, this.naturalHeight] = t; this.onload(); }); } };
const A = require('../../renderer/fork/util/arte-fundo.js');
const caixa = () => { const c = new Set(), v = {}; return { v, c, classList: { add: x => c.add(x), toggle: (x, on) => (on ? c.add(x) : c.delete(x)) }, style: { setProperty: (k, x) => { v[k] = x; } } }; };

test('imagem larga vem antes da capa; ícone do .exe não vira fundo', () => {
  assert.equal(A.melhor({ art: { hero: 'h', front: 'f' }, info: { bg: 'b' } }), 'h');
  assert.equal(A.melhor({ art: { front: 'f' }, info: { bg: 'b' } }), 'b');
  assert.equal(A.melhor({ art: { front: 'f' }, info: { shots: ['s'] } }), 's');
  assert.equal(A.melhor({ art: { front: 'f' } }), 'f');
  assert.equal(A.melhor({ art: { front: 'f', madeFromIcon: true } }, () => 'r'), 'r');
  assert.equal(A.melhor(null), '');
});

test('capa em pé é tratada como capa; panorama e foto, como paisagem', async () => {
  for (const [u, capa] of [['pano.jpg', false], ['foto.jpg', false], ['capa.jpg', true]]) {
    const el = caixa();
    assert.equal(await A.por(el, u), true);
    assert.equal(el.c.has('is-capa'), capa, u);
    assert.ok(Math.abs(Number(el.v['--arte-r']) - TAM[u][0] / TAM[u][1]) < 0.001);
  }
});

test('troca rápida de jogo: a imagem pedida antes não passa por cima da última', async () => {
  const el = caixa();
  const [a, b] = await Promise.all([A.por(el, 'novo-a.jpg'), A.por(el, 'novo-b.jpg')]);
  assert.deepEqual([a, b], [false, true]);
  assert.match(el.v['--arte'], /novo-b/);
  await A.por(el, '');
  assert.equal(el.v['--arte'], 'none');
});
