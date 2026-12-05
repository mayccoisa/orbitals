'use strict';

// [FORK] Orbitals opening (LOGO-INTRO-PLAN, fatia 2): the symbol from mark.js assembles itself in one
// continuous piece: the orbit spins into place, the buttons come in along it with a spring, the
// mark pulses, a light sweeps across it and the name appears letter by letter. Every animated node
// is an HTML layer animated only in transform/opacity (compositor), so a busy main thread during
// boot does not stutter it. Keeps the upstream reveal handshake (window.__splash) unchanged.
(() => {
  const DURATION = 3000;       // last keyframe (last letter) settles here; upstream fades the splash out after onDone
  const MAX_MS = 3300;         // upstream reveal fallback after { play } (read by the [FORK] hook in app.js)
  const SAFETY_MS = 8000;      // upstream "never stuck on the logo" cap from app start
  const FALLBACK_MS = 4500;    // finish even if { play } never arrives
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const BTN_FROM = { top: 285, right: 0, bottom: 95, left: 205 }; // orbit angle each button enters from
  const STARS = 26;

  // Damped spring sampled into a linear() easing (fallback: overshooting cubic-bezier).
  function spring(zeta, omega) {
    const fallback = 'cubic-bezier(0.34, 1.5, 0.64, 1)';
    try {
      if (!window.CSS || !CSS.supports('animation-timing-function', 'linear(0, 1)')) return fallback;
    } catch (e) { return fallback; }
    const wd = omega * Math.sqrt(1 - zeta * zeta), pts = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      pts.push(+(1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + (zeta * omega / wd) * Math.sin(wd * t))).toFixed(4));
    }
    pts[48] = 1;
    return `linear(${pts.join(', ')})`;
  }

  function buildMarkup(mark, symbolUrl) {
    const word = [...'Orbitals'].map(c => `<span class="orbitals-intro-ch">${c}</span>`).join('');
    let symbol;
    if (mark) {
      const pc = mark.pieces({ idPrefix: 'oi' });
      const layers = pc.order.map(o => {
        const ox = (o.origin[0] / mark.VB * 100).toFixed(2), oy = (o.origin[1] / mark.VB * 100).toFixed(2);
        return `<div class="orbitals-intro-layer" data-l="${o.name}" style="transform-origin:${ox}% ${oy}%">${mark.svg(pc[o.name], '')}</div>`;
      }).join('');
      // Gradients/filter defined once for all layers (ids must stay unique in the document)
      const defs = `<svg class="orbitals-intro-defs" width="0" height="0" aria-hidden="true">${pc.defs}</svg>`;
      symbol = `${defs}<div class="orbitals-intro-pulse">${layers}<div class="orbitals-intro-shine"><i></i></div></div>`;
    } else {
      symbol = `<div class="orbitals-intro-pulse"><img class="orbitals-intro-static" src="${symbolUrl}" alt="" decoding="async"></div>`;
    }
    return `
      <div class="orbitals-boot-aurora" aria-hidden="true"></div>
      <div class="orbitals-intro">
        <div class="orbitals-intro-symbol">
          <div class="orbitals-boot-stars" aria-hidden="true">${'<i></i>'.repeat(STARS)}</div>
          <div class="orbitals-boot-halo" aria-hidden="true"></div>
          ${symbol}
        </div>
        <div class="orbitals-intro-name"><span class="orbitals-intro-word">${word}</span><span class="orbitals-intro-game">Game</span></div>
      </div>`;
  }

  function start() {
    const splash = document.getElementById('splash');
    if (!splash || document.documentElement.classList.contains('no-splash')) return;
    splash.classList.add('orbitals-splash');

    const mark = window.ORBITALS_MARK || null;
    const symbolUrl = (window.ORBITALS_BRAND && window.ORBITALS_BRAND.symbolUrl) || 'fork/brand/constelacao-aurora.svg';
    splash.innerHTML = buildMarkup(mark, symbolUrl);

    let animations = [];
    let finished = false;
    let started = false;
    let timer = null;
    let adapter;

    const q = sel => splash.querySelector(sel);
    const qa = sel => Array.from(splash.querySelectorAll(sel) || []);
    const aurora = q('.orbitals-boot-aurora');
    const intro = q('.orbitals-intro');
    const symbol = q('.orbitals-intro-symbol');
    const pulse = q('.orbitals-intro-pulse');
    const halo = q('.orbitals-boot-halo');
    const shine = q('.orbitals-intro-shine i');
    const name = q('.orbitals-intro-name');
    const game = q('.orbitals-intro-game');
    const layer = n => q(`[data-l="${n}"]`);

    if (mark) {
      const shineBox = q('.orbitals-intro-shine');
      if (shineBox && shineBox.style) {
        const url = 'url("data:image/svg+xml,' + encodeURIComponent(mark.markSVG({ mono: '#fff', flat: true, idPrefix: 'oim' })) + '")';
        shineBox.style.maskImage = url;
        shineBox.style.webkitMaskImage = url;
      }
    }

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () =>
      mq.matches ||
      document.body.classList.contains('reduce-motion') ||
      document.body.classList.contains('perf-low') ||
      document.body.classList.contains('perf-handheld');

    function onSkip(e) {
      if (!started || finished) return;
      if (e && e.type === 'keydown' && (e.key === 'F11' || e.key === 'F12')) return;
      finish();
    }

    function detachSkip() {
      if (typeof window.removeEventListener === 'function') window.removeEventListener('keydown', onSkip, true);
      if (typeof splash.removeEventListener === 'function') splash.removeEventListener('pointerdown', onSkip);
    }

    function cancel() {
      clearTimeout(timer);
      detachSkip();
      for (const animation of animations) {
        try { animation.cancel(); } catch (e) { console.warn('[fork:brand] cancel failed:', e.message); }
      }
      animations = [];
      observer.disconnect();
      mq.removeEventListener('change', onMotionChange);
    }

    function finish() {
      if (finished) return;
      finished = true;
      splash.classList.add('orbitals-intro-complete');
      if (splash.classList.remove) splash.classList.remove('orbitals-intro-playing');
      cancel();
      adapter.done = { done: true };
      if (adapter.onDone) adapter.onDone(adapter.done);
    }

    function animate(el, frames, options) {
      if (!el || typeof el.animate !== 'function') return;
      animations.push(el.animate(frames, { fill: 'both', ...options }));
    }

    function choreograph() {
      const vw = window.innerWidth || 1920;
      const symW = (symbol && symbol.offsetWidth) || Math.round(vw * 0.17);
      const u = symW / (mark ? mark.VB : 240);
      const gap = Math.round(vw * 0.022);
      const shift = Math.round((((name && name.offsetWidth) || Math.round(vw * 0.2)) + gap) / 2);
      const springBtn = spring(0.5, 14);
      const springPad = spring(0.62, 12);

      // Ambient: aurora lights up, stars converge into the symbol (the "constellation")
      animate(aurora, [
        { opacity: 0, transform: `translateX(${shift}px) scale(0.78)` },
        { opacity: 1, transform: `translateX(${Math.round(shift / 2)}px) scale(1.04)`, offset: 0.55 },
        { opacity: 0.72, transform: 'translateX(0) scale(1)' }
      ], { duration: 2700, easing: OUT });
      qa('.orbitals-boot-stars i').forEach((s, i, all) => {
        const ang = (i / all.length) * Math.PI * 2 + (i % 3) * 0.4;
        const r = vw * (0.16 + ((i * 37) % 23) / 23 * 0.22);
        const x = Math.round(Math.cos(ang) * r), y = Math.round(Math.sin(ang) * r * 0.62);
        animate(s, [
          { opacity: 0, transform: `translate(${x}px, ${y}px) scale(0.6)` },
          { opacity: 1, transform: `translate(${Math.round(x * 0.92)}px, ${Math.round(y * 0.92)}px) scale(1)`, offset: 0.3 },
          { opacity: 0, transform: `translate(${Math.round(x * 0.08)}px, ${Math.round(y * 0.08)}px) scale(0.3)` }
        ], { duration: 1050, delay: 40 + (i % 7) * 35, easing: 'cubic-bezier(0.55, 0, 0.35, 1)' });
      });

      if (mark) {
        // Act 1: the orbit spins in and locks
        animate(layer('ring'), [
          { opacity: 0, transform: 'rotate(-150deg) scale(0.55)' },
          { opacity: 1, transform: 'rotate(5deg) scale(1.025)', offset: 0.66 },
          { opacity: 1, transform: 'rotate(0deg) scale(1)' }
        ], { duration: 1150, delay: 160, easing: OUT });
        animate(layer('plate'), [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 560, delay: 560, easing: OUT });

        // Act 2: buttons come in along the orbit, clockwise, with a spring
        ['top', 'right', 'bottom', 'left'].forEach((k, i) => {
          const [bx, by] = mark.buttonPos(k), [ox, oy] = mark.orbitPoint(BTN_FROM[k]);
          const dx = Math.round((ox - bx) * 1.35 * u), dy = Math.round((oy - by) * 1.35 * u);
          const delay = 640 + i * 115, el = layer('btn-' + k);
          animate(el, [{ transform: `translate(${dx}px, ${dy}px) scale(0.3)` }, { transform: 'translate(0, 0) scale(1)' }],
            { duration: 950, delay, easing: springBtn });
          animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay, easing: 'ease-out' });
        });
        animate(layer('dpad'), [
          { opacity: 0, transform: 'scale(0.15) rotate(-120deg)' },
          { opacity: 1, transform: 'scale(1) rotate(0deg)' }
        ], { duration: 900, delay: 1150, easing: springPad });

        // Act 3: lock-in pulse, halo and a light sweep
        animate(shine, [{ transform: 'translateX(-130%)' }, { transform: 'translateX(130%)' }],
          { duration: 800, delay: 1820, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
      } else {
        animate(q('.orbitals-intro-static'), [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 700, delay: 300, easing: OUT });
      }
      animate(pulse, [{ transform: 'scale(1)' }, { transform: 'scale(1.045)', offset: 0.32 }, { transform: 'scale(1)' }],
        { duration: 520, delay: 1700, easing: 'cubic-bezier(0.33, 0, 0.2, 1)' });
      animate(halo, [
        { opacity: 0, transform: 'scale(0.62)' },
        { opacity: 0.6, transform: 'scale(0.8)', offset: 0.18 },
        { opacity: 0, transform: 'scale(1.55)' }
      ], { duration: 1000, delay: 1700, easing: OUT });

      // Act 4: the mark makes room and the name appears letter by letter
      animate(symbol, [{ transform: `translateX(${shift}px)` }, { transform: 'translateX(0)' }],
        { duration: 800, delay: 1940, easing: OUT });
      qa('.orbitals-intro-ch').forEach((c, i) => {
        animate(c, [
          { opacity: 0, transform: 'translateY(0.42em) scale(0.96)' },
          { opacity: 1, transform: 'translateY(0) scale(1)' }
        ], { duration: 700, delay: 2060 + i * 30, easing: OUT });
      });
      animate(game, [{ opacity: 0, transform: 'translateX(-0.6em)' }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: 540, delay: 2420, easing: OUT });
    }

    function play() {
      if (started || finished) return;
      started = true;
      clearTimeout(timer);
      if (reduced() || !intro || typeof intro.animate !== 'function') {
        finish();
        return;
      }

      if (typeof window.addEventListener === 'function') window.addEventListener('keydown', onSkip, true);
      if (typeof splash.addEventListener === 'function') splash.addEventListener('pointerdown', onSkip);

      try {
        splash.classList.add('orbitals-intro-playing');
        if (window.ORBITALS_MOTION_SOUND && typeof window.ORBITALS_MOTION_SOUND.playBoot === 'function') {
          window.ORBITALS_MOTION_SOUND.playBoot();
        }
        choreograph();
        timer = setTimeout(finish, DURATION);
      } catch (error) {
        console.warn('[fork:brand] Animation unavailable:', error.message);
        finish();
      }
    }

    function onMotionChange() { if (reduced()) finish(); }
    const observer = new MutationObserver(() => {
      if (!splash.isConnected || splash.classList.contains('out')) cancel();
      else if (reduced()) finish();
    });
    observer.observe(document.body, { childList: true, attributes: true, subtree: false, attributeFilter: ['class'] });
    observer.observe(splash, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', onMotionChange);

    adapter = {
      ready: true,
      done: null,
      onDone: null,
      worker: {
        postMessage: message => {
          if (!message || !message.play) return;
          if (finished) {
            if (adapter.onDone) adapter.onDone(adapter.done);
          } else {
            play();
          }
        },
        terminate: cancel
      }
    };
    window.__splash = adapter;
    timer = setTimeout(finish, FALLBACK_MS);
    if (reduced()) finish();
  }

  window.ORBITALS_INTRO = Object.freeze({ start, maxMs: MAX_MS, safetyMs: SAFETY_MS });
  // Marca o boot do Orbitals antes do <body>: o brand.css esconde a cópia estática do splash do upstream até start()
  try { document.documentElement.classList.add('orbitals-boot'); } catch (e) { /* sem DOM (teste) */ }
})();
