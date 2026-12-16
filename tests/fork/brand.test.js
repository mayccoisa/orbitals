'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '../../renderer/fork/brand', file), 'utf8');

function boot({ off = false, reduced = false, failAnimation = false, withMark = true } = {}) {
  const classes = new Set();
  const timers = new Map();
  const winListeners = new Map();
  let nextTimer = 0;
  let canceled = 0;
  let animated = 0;
  let disconnected = 0;
  let bootSoundCalls = 0, stopped = 0, onChange;
  const element = { animate() {
    if (failAnimation) throw new Error('Animation unavailable');
    animated++;
    return { cancel() { canceled++; } };
  } };
  const splash = {
    innerHTML: 'BOXSHELF', isConnected: true,
    classList: { add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value) },
    querySelector: () => element,
    querySelectorAll: () => [element, element, element, element],
    addEventListener() {},
    removeEventListener() {}
  };
  const sandbox = {
    URL, location: { pathname: '/renderer/index.html' },
    innerWidth: 1920,
    console: { warn() {} },
    ORBITALS_MOTION_SOUND: { playBoot() { bootSoundCalls++; return () => stopped++; } },
    addEventListener: (ev, fn) => { winListeners.set(ev, fn); },
    removeEventListener: (ev, fn) => { if (winListeners.get(ev) === fn) winListeners.delete(ev); },
    document: {
      currentScript: { src: 'file:///app/renderer/fork/brand/brand.js' },
      documentElement: { classList: { contains: () => off } },
      body: { classList: { contains: () => false } },
      getElementById: () => splash
    },
    matchMedia: () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class { constructor(fn) { onChange = fn; } observe() {} disconnect() { disconnected++; } },
    setTimeout: (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id)
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('brand.js'), sandbox);
  if (withMark) vm.runInNewContext(read('mark.js'), sandbox);
  vm.runInNewContext(read('intro.js'), sandbox);
  sandbox.ORBITALS_INTRO.start();
  return {
    sandbox, splash, classes, timers, winListeners,
    canceled: () => canceled,
    animated: () => animated,
    disconnected: () => disconnected,
    preferences(ui) {
      sandbox.BS_FORK_BRIDGE = { getConfig: () => ({ ui }) };
      sandbox.document.body.matches = () => true;
      onChange();
    },
    stopped: () => stopped,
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

test('Orbitals opening: builds the symbol from mark.js layers and exposes the [FORK] reveal timings', () => {
  const state = boot();
  assert.ok(state.splash.innerHTML.includes('data-l="ring"'), 'ring layer');
  for (const k of ['plate', 'btn-top', 'btn-left', 'btn-right', 'btn-bottom', 'dpad']) assert.ok(state.splash.innerHTML.includes(`data-l="${k}"`), k);
  assert.ok(!state.splash.innerHTML.includes('<img'), 'no raster swap when mark.js is available');
  const intro = state.sandbox.ORBITALS_INTRO;
  assert.ok(intro.maxMs > 2960 && intro.maxMs <= 3500, 'upstream fallback just after the ~3 s piece');
  assert.ok(intro.safetyMs >= 6000, 'app-start safety leaves room for loading + 3 s');
  const app = fs.readFileSync(path.join(__dirname, '../../renderer/app.js'), 'utf8');
  assert.ok(app.includes('ORBITALS_INTRO.maxMs)||2200/*[FORK]*/'), 'app.js reveal fallback reads maxMs');
  assert.ok(app.includes('ORBITALS_INTRO.safetyMs)||5000/*[FORK]*/'), 'app.js safety reads safetyMs');
  const html = fs.readFileSync(path.join(__dirname, '../../renderer/index.html'), 'utf8');
  assert.ok(html.indexOf('fork/brand/mark.js') > 0 && html.indexOf('fork/brand/mark.js') < html.indexOf('fork/brand/intro.js'), 'mark.js loads before intro.js');
});

test('Orbitals opening: without mark.js it fades the static svg in and still completes', () => {
  const state = boot({ withMark: false });
  assert.ok(state.splash.innerHTML.includes('orbitals-intro-static'));
  assert.ok(state.splash.innerHTML.includes('constelacao-aurora.svg'));
  let calls = 0;
  state.sandbox.__splash.onDone = () => calls++;
  state.sandbox.__splash.worker.postMessage({ play: true });
  assert.ok(state.animated() > 0);
  [...state.timers.values()][0].fn();
  assert.equal(calls, 1);
  assert.ok(state.classes.has('orbitals-intro-complete') && !state.classes.has('orbitals-intro-playing'));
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
  assert.ok(timer.delay < state.sandbox.ORBITALS_INTRO.maxMs, 'finishes before the upstream reveal timeout');
  assert.ok(timer.delay >= 2800, 'about 3 s, as decided (D4)');
  timer.fn();
  timer.fn();
  assert.equal(calls, 1);
  assert.ok(state.animated() > 12);
  assert.equal(state.canceled(), state.animated(), 'every animation is cancelled on finish');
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

test('Eclipse começa com as preferências e entrega a tela mesmo quando a biblioteca chega depois', () => {
  const state = boot();
  state.preferences({ sound: true });
  assert.equal(state.bootSoundCalls(), 1);
  assert.equal((state.splash.innerHTML.match(/data-trail=/g) || []).length, 4);
  [...state.timers.values()][0].fn();
  assert.equal(state.stopped(), 1);
  let calls = 0;
  state.sandbox.__splash.onDone = () => calls++;
  state.sandbox.__splash.worker.postMessage({ play: true });
  assert.equal(calls, 1);
  assert.equal(state.bootSoundCalls(), 1);
});

test('Eclipse respeita som ou abertura desligados e interrompe a trilha ao pular', () => {
  for (const ui of [{ sound: false }, { bootIntro: 'off' }]) {
    const state = boot();
    state.preferences(ui);
    assert.equal(state.bootSoundCalls(), 0);
  }
  const state = boot();
  state.preferences({});
  state.winListeners.get('keydown')({ type: 'keydown', key: 'Enter' });
  state.sandbox.__splash.worker.terminate();
  assert.equal(state.stopped(), 1);
});

test('Eclipse usa a trilha local, respeita o volume e termina o fade sem reiniciar', () => {
  const tracks = [];
  let now = 0;
  const sandbox = {
    URL, console,
    performance: { now: () => now },
    setTimeout(fn, ms) { now += ms; fn(); },
    Audio: class {
      constructor(src) { this.src = src; tracks.push(this); }
      play() { this.paused = false; return Promise.resolve(); }
      pause() { this.paused = true; }
    },
    document: {
      currentScript: { src: 'file:///app/renderer/fork/brand/motion-sound.js' },
      getElementById: id => id === 'volRange' ? { value: '0.35' } : null
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('motion-sound.js'), sandbox);
  const sound = sandbox.ORBITALS_MOTION_SOUND;
  sound.prepareBoot();
  const stop = sound.playBoot();
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].src, 'file:///app/renderer/fork/brand/eclipse.ogg');
  assert.equal(tracks[0].volume, 0.35);
  assert.equal(tracks[0].paused, false);
  stop();
  stop();
  assert.equal(tracks[0].volume, 0);
  assert.equal(tracks[0].paused, true);
  assert.ok(now >= 60 && now < 100);
  assert.equal(fs.readFileSync(path.join(__dirname, '../../renderer/fork/brand/eclipse.ogg')).toString('ascii',0,4), 'OggS');
});

test('Eclipse é a abertura padrão sem configuração e com as transições já salvas', () => {
  for (const ui of [{}, { bootIntro: 'ripple' }, { bootIntro: 'fade' }]) {
    const state = boot();
    state.preferences(ui);
    assert.ok(state.splash.innerHTML.includes('class="orbitals-eclipse"'));
    assert.ok(state.classes.has('orbitals-intro-playing'));
    assert.equal(state.bootSoundCalls(), 1);
    state.sandbox.__splash.worker.terminate();
  }
});
