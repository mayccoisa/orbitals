'use strict';

// [FORK] Orbitals opening (CONSTELACAO-ABERTURA-PLAN, fatia 1): ~26 stars come out of the dark,
// thin lines join the near neighbours, the button and ring stars migrate and become the mark.js
// symbol, the rest fades, then the name appears letter by letter. The last frame is exactly the
// static logo, with no image swap and no position jump. Every animated node is an HTML layer
// animated only in transform/opacity (compositor), so a busy main thread during boot does not
// stutter it. Keeps the upstream reveal handshake (window.__splash) unchanged.
(() => {
  const DURATION = 3000;       // last keyframe settles here; upstream fades the splash out after onDone
  const MAX_MS = 3300;         // upstream reveal fallback after { play } (read by the [FORK] hook in app.js)
  const SAFETY_MS = 8000;      // upstream "never stuck on the logo" cap from app start
  const FALLBACK_MS = 4500;    // finish even if { play } never arrives
  const STARS = 26;            // 4 buttons + 11 ring + 11 ambient (same counts as the approved prototype)
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const EASE = 'cubic-bezier(0.55, 0, 0.35, 1)';
  const TRAVEL = 'cubic-bezier(0.5, 0, 0.75, 0.4)';

  // Deterministic scatter (same seed as the approved prototype) so the constellation is stable.
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Positions are in "S units" (fractions of the scatter box side), converted to px in choreograph
  // once the real symbol size is known. End positions are the mark's own geometry (VB -> S units),
  // so the migrating stars land exactly where the mark.js layers sit.
  function buildScene(mark) {
    const rng = mulberry32(20261212);
    const K = 0.62 / mark.VB; // symbol side = 0.62 * S = mark.VB units
    const half = mark.VB / 2;
    const btnAngle = { top: -Math.PI / 2, left: Math.PI, right: 0, bottom: Math.PI / 2 };
    const btnTone = { top: 'turquoise', left: 'cream', right: 'lavender', bottom: 'coral' };
    const stars = [];

    ['top', 'left', 'right', 'bottom'].forEach((k, bi) => {
      const a = btnAngle[k] + (rng() - 0.5) * 0.9;
      const r = 0.34 + rng() * 0.12;
      const bp = mark.buttonPos(k);
      stars.push({
        role: 'button', tone: btnTone[k], size: 5.5,
        x: Math.cos(a) * r, y: Math.sin(a) * r,
        ex: (bp[0] - half) * K, ey: (bp[1] - half) * K,
        delay: 1750 + bi * 45
      });
    });

    const ringIdx = [];
    for (let t = 210, ri = 0; t <= 510; t += 30, ri++) {
      const p = mark.orbitPoint(t);
      const ex = (p[0] - half) * K, ey = (p[1] - half) * K;
      const ja = rng() * Math.PI * 2, jr = 0.05 + rng() * 0.06;
      ringIdx.push(stars.length);
      stars.push({
        role: 'ring', tone: 'turquoise', size: 3.5,
        x: ex + Math.cos(ja) * jr, y: ey + Math.sin(ja) * jr,
        ex, ey, delay: 1750 + ri * 30
      });
    }

    const tones = ['turquoise', 'lavender', 'coral', 'cream'];
    const ambient = STARS - 4 - ringIdx.length;
    for (let i = 0; i < ambient; i++) {
      const aa = rng() * Math.PI * 2, ar = 0.06 + rng() * 0.40;
      stars.push({
        role: 'ambient', tone: tones[Math.floor(rng() * 4)], size: 2 + rng() * 2.6,
        x: Math.cos(aa) * ar, y: Math.sin(aa) * ar,
        ex: 0, ey: 0, delay: 1700
      });
    }

    // Near neighbours, few and sparse (degree <= 2, at most 11), then the ring chain.
    const edges = [];
    for (let a = 0; a < stars.length; a++) {
      for (let b = a + 1; b < stars.length; b++) {
        const dx = stars[a].x - stars[b].x, dy = stars[a].y - stars[b].y;
        edges.push([a, b, Math.hypot(dx, dy)]);
      }
    }
    edges.sort((x, y) => x[2] - y[2]);
    const deg = new Array(stars.length).fill(0);
    const web = [];
    for (const [i, j] of edges) {
      if (web.length >= 11) break;
      if (deg[i] >= 2 || deg[j] >= 2) continue;
      deg[i]++; deg[j]++; web.push([i, j]);
    }
    const lines = web.map(([i, j], k) => ({ i, j, role: 'web', delay: 620 + k * 45, fadeDelay: 1700 }));
    for (let k = 0; k < ringIdx.length - 1; k++) {
      lines.push({ i: ringIdx[k], j: ringIdx[k + 1], role: 'ring', delay: 700 + k * 30, fadeDelay: 2160 });
    }
    return { stars, lines };
  }

  function buildMarkup(mark, symbolUrl, scene) {
    const word = [...'Orbitals'].map(c => `<span class="orbitals-intro-ch">${c}</span>`).join('');
    let symbol;
    let constellation = '';
    if (mark && scene) {
      const pc = mark.pieces({ idPrefix: 'oi' });
      const layers = pc.order.map(o => {
        const ox = (o.origin[0] / mark.VB * 100).toFixed(2), oy = (o.origin[1] / mark.VB * 100).toFixed(2);
        return `<div class="orbitals-intro-layer" data-l="${o.name}" style="transform-origin:${ox}% ${oy}%">${mark.svg(pc[o.name], '')}</div>`;
      }).join('');
      // Gradients/filter defined once for all layers (ids must stay unique in the document)
      const defs = `<svg class="orbitals-intro-defs" width="0" height="0" aria-hidden="true">${pc.defs}</svg>`;
      symbol = `${defs}<div class="orbitals-intro-pulse">${layers}</div>`;
      const lineMarkup = scene.lines.map(l => (l.role === 'ring' ? '<i class="ring"></i>' : '<i></i>')).join('');
      const starMarkup = scene.stars.map(s => `<i class="tone-${s.tone}"></i>`).join('');
      constellation = `<div class="orbitals-boot-lines" aria-hidden="true">${lineMarkup}</div><div class="orbitals-boot-stars" aria-hidden="true">${starMarkup}</div>`;
    } else {
      symbol = `<div class="orbitals-intro-pulse"><img class="orbitals-intro-static" src="${symbolUrl}" alt="" decoding="async"></div>`;
    }
    return `
      <div class="orbitals-boot-aurora" aria-hidden="true"></div>
      <div class="orbitals-intro">
        <div class="orbitals-intro-symbol">
          ${constellation}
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
    const scene = mark ? buildScene(mark) : null;
    splash.innerHTML = buildMarkup(mark, symbolUrl, scene);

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
    const name = q('.orbitals-intro-name');
    const game = q('.orbitals-intro-game');
    const layer = n => q(`[data-l="${n}"]`);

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

    // Second phase on the same element: fill 'forwards' so the delayed animation does not hold its
    // first keyframe over the enter animation while it waits (WAAPI priority).
    function animateLater(el, frames, options) {
      if (!el || typeof el.animate !== 'function') return;
      animations.push(el.animate(frames, { fill: 'forwards', ...options }));
    }

    function choreograph() {
      const vw = window.innerWidth || 1920;
      const symW = (symbol && symbol.offsetWidth) || Math.round(vw * 0.17);
      const S = symW / 0.62; // scatter box; the symbol is 0.62 of it, as in the prototype
      const gap = Math.round(vw * 0.022);
      const shift = Math.round((((name && name.offsetWidth) || Math.round(vw * 0.2)) + gap) / 2);
      const px = v => Math.round(v * S);

      animate(aurora, [{ opacity: 0 }, { opacity: 0.72 }], { duration: 600, easing: 'ease-out' });

      if (mark && scene) {
        const starEls = qa('.orbitals-boot-stars i');
        const lineEls = qa('.orbitals-boot-lines i');
        const linePose = (ln, grow) => {
          const a = scene.stars[ln.i], b = scene.stars[ln.j];
          const ax = a.x * S, ay = a.y * S;
          const ang = Math.atan2(b.y * S - ay, b.x * S - ax);
          const len = Math.hypot(b.x * S - ax, b.y * S - ay);
          return `translate(${Math.round(ax)}px, ${Math.round(ay)}px) rotate(${ang}rad) scaleX(${grow ? len.toFixed(1) : '0'})`;
        };

        // Act 1: stars come out of the dark, then the thin lines join the near neighbours
        scene.stars.forEach((st, i) => {
          const el = starEls[i];
          if (!el) return;
          const s = st.size / 5;
          const x = px(st.x), y = px(st.y);
          animate(el, [
            { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${(0.5 * s).toFixed(3)})` },
            { opacity: 1, transform: `translate(${x}px, ${y}px) scale(${s.toFixed(3)})` }
          ], { duration: 420, delay: i * 28, easing: EASE });
        });
        scene.lines.forEach((ln, i) => {
          const el = lineEls[i];
          if (!el) return;
          animate(el, [
            { opacity: 0, transform: linePose(ln, false) },
            { opacity: 1, transform: linePose(ln, true) }
          ], { duration: 500, delay: ln.delay, easing: EASE });
        });

        // Act 2: the constellation locks in. Ambient fades, the button and ring stars migrate into
        // the symbol, the web thins out.
        scene.stars.forEach((st, i) => {
          const el = starEls[i];
          if (!el) return;
          const s = st.size / 5;
          const x = px(st.x), y = px(st.y);
          const rest = `translate(${x}px, ${y}px) scale(${s.toFixed(3)})`;
          if (st.role === 'ambient') {
            animateLater(el, [{ opacity: 1, transform: rest }, { opacity: 0, transform: rest }],
              { duration: 500, delay: 1700, easing: EASE });
          } else {
            const ex = px(st.ex), ey = px(st.ey);
            animateLater(el, [
              { opacity: 1, transform: rest },
              { opacity: 1, transform: `translate(${ex}px, ${ey}px) scale(${(s * 0.85).toFixed(3)})`, offset: 0.82 },
              { opacity: 0, transform: `translate(${ex}px, ${ey}px) scale(${(s * 0.6).toFixed(3)})` }
            ], { duration: st.role === 'button' ? 720 : 660, delay: st.delay, easing: TRAVEL });
          }
        });
        scene.lines.forEach((ln, i) => {
          const el = lineEls[i];
          if (!el) return;
          const rest = linePose(ln, true);
          animateLater(el, [{ opacity: 1, transform: rest }, { opacity: 0, transform: rest }],
            { duration: ln.role === 'ring' ? 360 : 450, delay: ln.fadeDelay, easing: EASE });
        });

        // Act 3: the symbol settles in from its own layers (the same geometry as the static logo)
        animate(layer('ring'), [
          { opacity: 0, transform: 'rotate(-8deg) scale(0.92)' },
          { opacity: 1, transform: 'rotate(0deg) scale(1)' }
        ], { duration: 500, delay: 1960, easing: OUT });
        animate(layer('plate'), [
          { opacity: 0, transform: 'scale(0.55)' },
          { opacity: 1, transform: 'scale(1)' }
        ], { duration: 480, delay: 2060, easing: OUT });
        ['top', 'right', 'bottom', 'left'].forEach((k, i) => {
          animate(layer('btn-' + k), [
            { opacity: 0, transform: 'scale(0.5)' },
            { opacity: 1, transform: 'scale(1)' }
          ], { duration: 300, delay: 2300 + i * 40, easing: OUT });
        });
        animate(layer('dpad'), [
          { opacity: 0, transform: 'scale(0.4) rotate(-40deg)' },
          { opacity: 1, transform: 'scale(1) rotate(0deg)' }
        ], { duration: 420, delay: 2360, easing: OUT });
      } else {
        animate(q('.orbitals-intro-static'), [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 700, delay: 300, easing: OUT });
      }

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
