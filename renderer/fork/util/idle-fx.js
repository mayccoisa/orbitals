// [FORK] parado por IDLE_MS (PERF-PARADO-PLAN D1): .fk-idle-fx e .bs-still param halo e themefx.
(function () {
  'use strict';
  const IDLE_MS = 20000;
  const PAD_CHECK_MS = 1000;
  let timer = 0, lastPoke = 0, padSig = '', ownStill = false;
  const body = () => document.body;

  // só tira bs-still se foi este arquivo que pôs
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
    } else if (now - lastPoke < 250) return;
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
