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
  const winListeners = new Map();
  let nextTimer = 0;
  let canceled = 0;
  let disconnected = 0;
  let bootSoundCalls = 0;
  const element = { animate() {
    if (failAnimation) throw new Error('Animation unavailable');
    return { cancel() { canceled++; } };
  } };
  const splash = {
    innerHTML: 'BOXSHELF', isConnected: true,
    classList: { add: value => classes.add(value), contains: value => classes.has(value) },
    querySelector: () => element,
    querySelectorAll: () => [element, element, element, element],
    addEventListener() {},
    removeEventListener() {}
  };
  const sandbox = {
    URL, location: { pathname: '/renderer/index.html' },
    innerWidth: 1920,
    console: { warn() {} },
    ORBITALS_MOTION_SOUND: { playBoot() { bootSoundCalls++; } },
    addEventListener: (ev, fn) => { winListeners.set(ev, fn); },
    removeEventListener: (ev, fn) => { if (winListeners.get(ev) === fn) winListeners.delete(ev); },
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
  return {
    sandbox, splash, classes, timers, winListeners,
    canceled: () => canceled,
    disconnected: () => disconnected,
    bootSoundCalls: () => bootSoundCalls
  };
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
  assert.equal(state.bootSoundCalls(), 1, 'plays boot chime once');
  const timer = [...state.timers.values()][0];
  assert.ok(timer.delay < 2200, 'finishes before the upstream reveal timeout');
  timer.fn();
  timer.fn();
  assert.equal(calls, 1);
  assert.equal(state.canceled(), 12);
  assert.ok(state.disconnected() > 0);
  assert.equal(state.timers.size, 0);
  assert.equal(state.winListeners.size, 0, 'detaches skip key listener on finish');
});

test('Orbitals opening: pressing a key during boot skips cleanly and releases resources', () => {
  const state = boot();
  let calls = 0;
  state.sandbox.__splash.onDone = () => calls++;
  state.sandbox.__splash.worker.postMessage({ play: true });
  const keyHandler = state.winListeners.get('keydown');
  assert.equal(typeof keyHandler, 'function');
  keyHandler({ type: 'keydown', key: 'Enter' });
  assert.equal(calls, 1);
  assert.equal(state.timers.size, 0);
  assert.equal(state.winListeners.size, 0);
  assert.ok(state.classes.has('orbitals-intro-complete'));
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

test('Orbitals motion sound: respects localStorage toggle and muted volume button', () => {
  const store = new Map();
  let muted = false;
  const sandbox = {
    console: { warn() {} },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    document: {
      getElementById: id => {
        if (id === 'vol') return { classList: { contains: c => c === 'muted' && muted } };
        if (id === 'volRange') return { value: '0.7' };
        return null;
      }
    },
    setTimeout,
    clearTimeout
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('motion-sound.js'), sandbox);
  assert.equal(sandbox.ORBITALS_MOTION_SOUND.isEnabled(), true);
  sandbox.ORBITALS_MOTION_SOUND.setEnabled(false);
  assert.equal(sandbox.ORBITALS_MOTION_SOUND.isEnabled(), false);
  sandbox.ORBITALS_MOTION_SOUND.setEnabled(true);
  assert.equal(sandbox.ORBITALS_MOTION_SOUND.isEnabled(), true);
  muted = true;
  assert.equal(sandbox.ORBITALS_MOTION_SOUND.isEnabled(), false);
});

test('Orbitals symbol: mark.js draws the static logo from one geometry, flat version has no blur', () => {
  const mark = require('../../renderer/fork/brand/mark.js');
  const full = mark.pieces();
  assert.deepEqual(full.order.map(o => o.name), ['ring', 'plate', 'btn-top', 'btn-left', 'btn-right', 'btn-bottom', 'dpad']);
  for (const o of full.order) {
    assert.ok(o.origin.every(n => Number.isFinite(n) && n >= 0 && n <= mark.VB), `${o.name} origin inside the viewBox`);
  }
  const svg = mark.markSVG();
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 240 240"/);
  assert.ok(svg.includes('feGaussianBlur'));
  const flat = mark.markSVG({ flat: true });
  assert.ok(!flat.includes('feGaussianBlur') && !flat.includes('filter='), 'flat (<=32 px) has no shadow filter');
  const a = mark.markSVG(), b = mark.markSVG();
  assert.notEqual(a.match(/id="([^"]+)ring"/)[1], b.match(/id="([^"]+)ring"/)[1], 'each copy gets its own gradient ids');
  assert.ok(!mark.markSVG({ mono: '#fff' }).includes('url(#'), 'mono silhouette uses no gradients');
});

test('Orbitals symbol: committed svg matches the generator and the top mark uses it', () => {
  const mark = require('../../renderer/fork/brand/mark.js');
  const strip = s => s.replace(/\r\n/g, '\n').trim().replace(/\b(ca|om)\d+-/g, 'X-');
  assert.equal(strip(read('constelacao-aurora.svg')), strip(mark.markSVG({ idPrefix: 'ca' })),
    'rode scripts/fork/gerar-logo.js depois de mudar mark.js');
  assert.ok(read('brand.js').includes("'constelacao-aurora.svg'"));
});
