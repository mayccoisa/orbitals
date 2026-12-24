'use strict';
// [FORK] 23/12/2026: o app travou 26,7 s porque a conferência das pastas de Jogos Locais, refeita a cada minuto,
// perguntava ao Windows o caminho real de H:\ (HD parado) na thread principal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { dangerousRootReason } = require('../../main/fork/util/safe-path');
const { safeFolders } = require('../../main/fork/local-watch');

test('raiz de disco é recusada sem tocar no disco', { skip: process.platform !== 'win32' }, () => {
  const orig = fs.realpathSync.native, pedidos = [];
  fs.realpathSync.native = p => { pedidos.push(String(p)); return orig(p); };
  try {
    for (const raiz of ['H:\\', 'h:/', 'E:\\.', 'E:\\Jogos\\..']) assert.match(dangerousRootReason(raiz, { kind: 'save' }), /raiz de um disco/);
    assert.deepEqual(pedidos, []);
    dangerousRootReason('C:\\Pasta Que Nao Existe\\Jogos', { kind: 'save' });
    assert.ok(pedidos.length > 0, 'as outras pastas continuam resolvidas de verdade');
  } finally { fs.realpathSync.native = orig; }
});

test('cada pasta é conferida uma vez, e a lista nova entra', () => {
  let lista = ['H:\\', 'J:\\Jogos', ''];
  const conferidas = [], avisos = [];
  const get = safeFolders({ list: () => lista, reason: p => { conferidas.push(p); return p === 'H:\\' ? 'raiz' : ''; }, log: (...a) => avisos.push(a.join(' ')) });
  for (let i = 0; i < 5; i++) assert.deepEqual(get(), ['J:\\Jogos']);
  assert.deepEqual(conferidas, ['H:\\', 'J:\\Jogos']);
  assert.equal(avisos.length, 1);
  lista = ['J:\\Jogos', 'D:\\Novos'];
  assert.deepEqual(get(), ['J:\\Jogos', 'D:\\Novos']);
  assert.deepEqual(conferidas, ['H:\\', 'J:\\Jogos', 'D:\\Novos']);
});

test('prints: o disco acorda antes de a pasta ser conferida e vigiada, sem segurar quem abriu o jogo', async () => {
  const { createCaptureWatch } = require('../../main/fork/capture-watch');
  const ordem = []; let acordou, w;
  const espera = new Promise(r => { acordou = r; });
  w = createCaptureWatch({
    wake: () => { ordem.push('acordar'); return espera; }, isImage: () => true, onShot() {},
    getFolders: () => { ordem.push('conferir'); return ['H:\\Prints']; },
    watchImpl: () => { ordem.push('vigiar'); return { on() {}, close() {} }; }
  });
  w.sync(); w.sync();
  assert.deepEqual(ordem, ['acordar', 'acordar'], 'nada de disco antes de ele acordar');
  acordou(); await new Promise(r => setImmediate(r));
  assert.deepEqual(ordem, ['acordar', 'acordar', 'conferir', 'vigiar', 'conferir']);
  w.dispose();
  const tarde = createCaptureWatch({ wake: async () => {}, isImage: () => true, onShot() {}, getFolders: () => { throw new Error('conferiu depois de fechar'); } });
  tarde.sync(); tarde.dispose(); await new Promise(r => setImmediate(r));
});
