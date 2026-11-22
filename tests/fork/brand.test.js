'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '../../renderer/fork/brand', file), 'utf8');

function boot({ off = false, reduced = false, failAnimation = false } = {}) {
  const classes = new Set();
  const timers = new Map();
  let nextTimer = 0;
  let canceled = 0;
  let disconnected = 0;
  const element = { animate() {
    if (failAnimation) throw new Error('Animation unavailable');
    return { cancel() { canceled++; } };
  } };
  const splash = {
    innerHTML: 'BOXSHELF', isConnected: true,
    classList: { add: value => classes.add(value), contains: value => classes.has(value) },
    querySelector: () => element,
    querySelectorAll: () => [element, element, element, element]
  };
  const sandbox = {
    URL, location: { pathname: '/renderer/index.html' },
    console: { warn() {} },
    document: {
      currentScript: { src: 'file:///app/renderer/fork/brand/brand.js' },
      documentElement: { classList: { contains: () => off } },
      body: { classList: { contains: () => false } },
      getElementById: () => splash
    },
    matchMedia: () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class { observe() {} disconnect() { disconnected++; } },
    setTimeout: (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id)
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('brand.js'), sandbox);
  vm.runInNewContext(read('intro.js'), sandbox);
  sandbox.ORBITALS_INTRO.start();
  return { sandbox, splash, classes, timers, canceled: () => canceled, disconnected: () => disconnected };
}

test('Orbitals opening: disabled intro stays disabled; reduced motion completes the reveal handshake immediately', () => {
  const disabled = boot({ off: true });
  assert.equal(disabled.sandbox.__splash, undefined);
  assert.equal(disabled.timers.size, 0);
  const reduced = boot({ reduced: true });
  let calls = 0;
  reduced.sandbox.__splash.onDone = () => calls++;
  reduced.sandbox.__splash.worker.postMessage({ play: true });
  assert.equal(calls, 1);
  assert.equal(reduced.timers.size, 0);
  assert.ok(reduced.classes.has('orbitals-intro-complete'));
});

test('Orbitals opening: completes once within the upstream deadline and cancels all animation resources', () => {
  const state = boot();
  let calls = 0;
  state.sandbox.__splash.onDone = () => calls++;
  state.sandbox.__splash.worker.postMessage({ play: true });
  state.sandbox.__splash.worker.postMessage({ play: true });
  assert.equal(state.timers.size, 1, 'replaces the fallback timer when animation starts');
  const timer = [...state.timers.values()][0];
  assert.ok(timer.delay < 2200, 'finishes before the upstream reveal timeout');
  timer.fn();
  timer.fn();
  assert.equal(calls, 1);
  assert.equal(state.canceled(), 7);
  assert.ok(state.disconnected() > 0);
  assert.equal(state.timers.size, 0);
});

test('Orbitals opening: unavailable animation still reveals the app and leaves no timers running', () => {
  const state = boot({ failAnimation: true });
  let calls = 0;
  state.sandbox.__splash.onDone = () => calls++;
  state.sandbox.__splash.worker.postMessage({ play: true });
  assert.equal(calls, 1);
  assert.equal(state.timers.size, 0);
  assert.equal(state.sandbox.document.title, 'Orbitals Game');
  assert.equal(state.sandbox.document.documentElement.lang, 'pt-BR');
});
