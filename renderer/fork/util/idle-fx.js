// [FORK] Idle effects pause (docs/PERF-PARADO-PLAN.md, D1).
// The shelf's "breathing" selection halo (.sel-halo, upstream style.css) and the theme backdrop canvas
// (themefx.js) redraw the screen every frame forever: ~1 CPU core with the shelf left open on the TV. After
// IDLE_MS without any input, body gets .fk-idle-fx (fork.css pauses the halo) and .bs-still (themefx holds its
// frame); the first input (pad, keyboard, mouse, touch, wheel) resumes them. Input is observed without touching the upstream: DOM events, plus a 1 s snapshot of
// the controllers (the upstream reads pads with getGamepads, which fires no event).
(function () {
  'use strict';
  const IDLE_MS = 20000;
  const PAD_CHECK_MS = 1000;
  let timer = 0, lastPoke = 0, padSig = '', ownStill = false;
  const body = () => document.body;

  // The theme backdrop (upstream themefx.js) is a canvas drawn every frame while nothing "covers" it: ~0.5 to 1.2 of
  // a core with the shelf still. Its own pause list already holds body.bs-still (used by the smoothness test), and a
  // MutationObserver there restarts the loop when the class goes. bs-still is only removed if this file added it.
  const coveredByHub = () => {
    const b = body();
    if (!b) return false;
    if (b.classList.contains('fkc-console-theme')) return true;
    const hub = document.getElementById('forkHub');
    return !!(hub && hub.classList.contains('open'));
  };
  function syncCover() {
    const b = body(); if (!b) return;
    if (coveredByHub()) {
      if (!b.classList.contains('bs-still')) { b.classList.add('bs-still'); ownStill = true; }
    } else if (ownStill && !b.classList.contains('fk-idle-fx')) {
      b.classList.remove('bs-still');
      ownStill = false;
    }
  }
  function goIdle() {
    timer = 0;
    const b = body(); if (!b) return;
    b.classList.add('fk-idle-fx');
    if (!b.classList.contains('bs-still')) { b.classList.add('bs-still'); ownStill = true; }
  }
  function poke() {
    const now = performance.now();
    const b = body();
    if (b && b.classList.contains('fk-idle-fx')) {
      b.classList.remove('fk-idle-fx');
      if (ownStill && !coveredByHub()) { b.classList.remove('bs-still'); ownStill = false; }
    } else if (now - lastPoke < 250) return; // pointermove can fire hundreds of times a second
    if (coveredByHub() && b && !b.classList.contains('bs-still')) { b.classList.add('bs-still'); ownStill = true; }
    lastPoke = now;
    clearTimeout(timer);
    timer = setTimeout(goIdle, IDLE_MS);
  }

  function padSignature() {
    let s = '';
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) {
        if (!p) continue;
        for (const b of p.buttons) s += b.pressed ? '1' : '0';
        for (const a of p.axes) s += Math.abs(a) > 0.5 ? (a > 0 ? '+' : '-') : '0';
      }
    } catch (e) { console.warn('[fork:idle-fx] gamepad read failed:', e.message); }
    return s;
  }
  function checkPads() {
    const sig = padSignature();
    if (sig !== padSig) { if (padSig) poke(); padSig = sig; }
  }

  for (const ev of ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'])
    addEventListener(ev, poke, { capture: true, passive: true });
  setInterval(checkPads, PAD_CHECK_MS);
  poke();

  window.FORK_IDLE_FX = { poke, syncCover, isIdle: () => !!(body() && body().classList.contains('fk-idle-fx')), IDLE_MS };
})();
