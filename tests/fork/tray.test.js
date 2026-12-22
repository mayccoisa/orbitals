'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveCloseDecision } = require('../../main/fork/tray');

test('tray: resolveCloseDecision pergunta na primeira vez quando bandeja existe', () => {
  assert.equal(resolveCloseDecision(undefined, { isQuitting: false, hasTray: true }), 'ask');
  assert.equal(resolveCloseDecision('ask', { isQuitting: false, hasTray: true }), 'ask');
});

test('tray: resolveCloseDecision respeita preferência salva tray ou quit', () => {
  assert.equal(resolveCloseDecision('tray', { isQuitting: false, hasTray: true }), 'tray');
  assert.equal(resolveCloseDecision('quit', { isQuitting: false, hasTray: true }), 'quit');
});

test('tray: resolveCloseDecision libera encerramento imediato ao sair pela bandeja ou sem bandeja', () => {
  assert.equal(resolveCloseDecision('tray', { isQuitting: true, hasTray: true }), 'allow');
  assert.equal(resolveCloseDecision('ask', { isQuitting: true, hasTray: true }), 'allow');
  assert.equal(resolveCloseDecision('tray', { isQuitting: false, hasTray: false }), 'allow');
  assert.equal(resolveCloseDecision('ask', { isQuitting: false, hasTray: false }), 'allow');
});

test('tray: no boot em modo Console nunca esconde a janela (sem Explorer sobraria a tela preta)', () => {
  for (const a of ['tray', 'ask', undefined]) assert.equal(resolveCloseDecision(a, { hasTray: true, consoleBoot: true }), 'allow');
});
