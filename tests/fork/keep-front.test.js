'use strict';
// [FORK] main/fork/keep-front.js: o comando vai para a Steam e o Orbitals continua na tela.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { keepFront, MAX_BACK } = require('../../main/fork/keep-front');

function janela(over = {}) {
  const w = Object.assign(new EventEmitter(), { top: false, foco: true, voltas: 0, isDestroyed: () => false, isFocused: () => w.foco, isAlwaysOnTop: () => w.top, setAlwaysOnTop: v => { w.top = v; }, moveTop() {}, focus: () => { w.voltas++; } }, over);
  return w;
}
const relogio = () => { const fila = []; return { fila, setTimer: (fn, ms) => { fila.push({ fn, ms }); return fila.length; }, clearTimer() {} }; };

test('segura por cima, volta o foco e solta no fim do prazo', () => {
  const w = janela(), r = relogio();
  keepFront(w, r);
  assert.equal(w.top, true);
  w.emit('blur'); r.fila[1].fn();
  assert.equal(w.voltas, 1);
  r.fila[0].fn();
  assert.deepEqual([w.top, w.listenerCount('blur')], [false, 0]);
});

test('quem sai de propósito só é puxado algumas vezes', () => {
  const w = janela(), r = relogio();
  keepFront(w, r);
  for (let i = 0; i < 10; i++) w.emit('blur');
  assert.equal(r.fila.length - 1, MAX_BACK);
});

test('sem foco, ou já por cima, não mexe no que encontrou', () => {
  const fora = janela({ foco: false });
  keepFront(fora, relogio())();
  assert.deepEqual([fora.top, fora.listenerCount('blur')], [false, 0]);
  const w = janela({ top: true }), solta = keepFront(w, relogio());
  solta();
  assert.equal(w.top, true);
});

test('jogo aberto logo depois: solta a tela em vez de puxar o foco dele', () => {
  const w = janela(), r = relogio();
  let jogando = false;
  keepFront(w, { ...r, busy: () => jogando });
  jogando = true;
  w.emit('blur'); r.fila[1].fn();
  assert.deepEqual([w.voltas, w.top, w.listenerCount('blur')], [0, false, 0]);
});
