'use strict';
// O Guia aberto pelo atalho com um jogo que não foi o Orbitals que abriu: fica por cima do jogo e devolve o foco a ele.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { shouldOverlay, createGuideOverApp } = require('../../main/fork/guide-over-app.js');
const jogo = { hwnd: '4242', pid: 999999, shell: false, full: true, name: 'Ryujinx' };

test('decide por cima de quê: jogo sim, área de trabalho e o próprio Orbitals não', () => {
  assert.equal(shouldOverlay(jogo), true);
  assert.equal(shouldOverlay({ ...jogo, shell: true }), false);
  assert.equal(shouldOverlay({ ...jogo, pid: process.pid }), false);
  assert.equal(shouldOverlay({ ...jogo, hwnd: '0' }), false);
  assert.equal(shouldOverlay(null), false);
});

test('só jogo segura o Guia; navegador ou pasta na frente deixa o Orbitals voltar', () => {
  assert.equal(shouldOverlay({ ...jogo, full: false, name: 'chrome' }), false);
  assert.equal(shouldOverlay({ ...jogo, full: false }), true); // emulador em janela
  assert.equal(shouldOverlay({ ...jogo, name: 'QualquerJogo' }), true); // tela cheia
});

test('sem resposta do ajudante segue pelo caminho de sempre, e dois toques abrem uma vez', async () => {
  let n = 0, solta;
  const semAjudante = createGuideOverApp({ frontApp: async () => null, openOver: () => { n++; return true; } });
  assert.equal(await semAjudante(), false);
  const g = createGuideOverApp({ frontApp: () => new Promise(r => { solta = r; }), openOver: () => { n++; return true; } });
  const a = g(), b = g(); solta(jogo);
  assert.deepEqual(await Promise.all([a, b]), [true, true]);
  assert.equal(n, 1);
  assert.equal(await createGuideOverApp({ frontApp: async () => { throw new Error('x'); }, openOver: () => true })(), false);
});

test('Guia por cima do jogo: pega o foco ao abrir, devolve ao fechar e não chama o Orbitals', async () => {
  const load = Module._load, cmds = [], shelf = []; let fechou = 0;
  class Win { constructor() { this.v = false; this.webContents = { isLoading: () => false, send() {}, on() {}, once() {} }; } isDestroyed() { return false; } isVisible() { return this.v; } isFocused() { return !!global.__foco; } getBounds() { return { x: 0, y: 0, width: 100, height: 100 }; } setBounds() {}
    setIgnoreMouseEvents(x) { cmds.push('mouse ' + !x); } setFocusable(x) { cmds.push('focavel ' + x); } focus() { cmds.push('foco Guia'); } getNativeWindowHandle() { const b = Buffer.alloc(8); b.writeUInt32LE(7); return b; } loadFile() {} on() {} setAlwaysOnTop() {} showInactive() { this.v = true; } moveTop() {} hide() { this.v = false; } destroy() {} }
  Module._load = function (r) { return r === 'electron' ? { BrowserWindow: Win, screen: { getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 100, height: 100 } }) }, app: null } : load.apply(this, arguments); };
  const file = require.resolve('../../main/homemenu.js'); delete require.cache[file]; let home;
  try { home = require(file); } finally { Module._load = load; delete require.cache[file]; }
  home.init({ padwatch: { setMenu() {}, focusOnce: h => cmds.push('foco ' + h), front: () => cmds.push('FRONT') }, onShelf: a => shelf.push(a), onClosed: () => { fechou++; } });
  assert.equal(home.openShelf({}, '4242'), true);
  assert.ok(cmds.includes('foco Guia') && cmds.includes('foco 7'), cmds.join());
  cmds.length = 0; await new Promise(r => setTimeout(r, 550));
  assert.ok(cmds.includes('foco 7'), 'o Windows negou o foco: pede de novo');
  global.__foco = true; cmds.length = 0; await new Promise(r => setTimeout(r, 800)); delete global.__foco;
  assert.deepEqual(cmds, [], 'com o foco, não insiste');
  cmds.length = 0;
  await home.act('resume');
  assert.equal(home.isOpen(), false);
  assert.deepEqual(cmds, ['focavel false', 'mouse false', 'foco 4242']);
  assert.deepEqual([shelf, fechou], [[], 1]);
  home.openShelf({}, '4242'); await home.act('settings'); // uma ação do Orbitals continua levando a ele
  assert.deepEqual(shelf, ['settings']);
  cmds.length = 0; home.openShelf({}); await home.act('resume'); // na tela do Orbitals, como antes
  assert.deepEqual(shelf, ['settings', 'resume']);
  assert.ok(!cmds.includes('foco Guia'));
});
