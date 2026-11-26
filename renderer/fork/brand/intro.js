'use strict';

// [FORK] Constelação Aurora boot animation adapter for the upstream reveal handshake.
// Keeps 100% compatibility with window.__splash without touching upstream loading logic.
(() => {
  function start() {
    const splash = document.getElementById('splash');
    if (!splash || document.documentElement.classList.contains('no-splash')) return;
    splash.classList.add('orbitals-splash');

    const symbolUrl = (window.ORBITALS_BRAND && window.ORBITALS_BRAND.symbolUrl) || 'fork/brand/constelacao-aurora.png';
    splash.innerHTML = `
      <div class="orbitals-boot-aurora" aria-hidden="true"></div>
      <div class="orbitals-boot-pulse" aria-hidden="true"></div>
      <div class="orbitals-intro">
        <div class="orbitals-intro-symbol">
          <svg class="orbitals-boot-svg" viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <linearGradient id="orbBootRingGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#35d4b0"/>
                <stop offset="55%" stop-color="#56e8c7"/>
                <stop offset="100%" stop-color="#35d4b0" stop-opacity="0.35"/>
              </linearGradient>
            </defs>
            <g transform="rotate(-34 100 100)">
              <ellipse class="orb-svg-ring" cx="100" cy="100" rx="82" ry="42" fill="none" stroke="url(#orbBootRingGrad)" stroke-width="9" stroke-linecap="round" stroke-dasharray="405" stroke-dashoffset="405"/>
            </g>
            <g class="orb-svg-dpad" style="transform-origin: 48px 136px; opacity: 0;">
              <rect x="40" y="118" width="16" height="36" rx="4.5" fill="#f5f2ee"/>
              <rect x="30" y="128" width="36" height="16" rx="4.5" fill="#f5f2ee"/>
            </g>
            <circle class="orb-svg-btn orb-svg-top"    cx="100" cy="60"  r="22" fill="#35d4b0" style="opacity: 0;"/>
            <circle class="orb-svg-btn orb-svg-left"   cx="66"  cy="94"  r="22" fill="#f5f2ee" style="opacity: 0;"/>
            <circle class="orb-svg-btn orb-svg-right"  cx="134" cy="94"  r="22" fill="#8b7bef" style="opacity: 0;"/>
            <circle class="orb-svg-btn orb-svg-bottom" cx="100" cy="128" r="22" fill="#f16d83" style="opacity: 0;"/>
          </svg>
          <img src="${symbolUrl}" alt="" decoding="async">
        </div>
        <div class="orbitals-intro-name">Orbitals<span>Game</span></div>
      </div>
    `;

    let animations = [];
    let finished = false;
    let started = false;
    let timer = null;
    let adapter;

    const aurora = splash.querySelector('.orbitals-boot-aurora');
    const pulse = splash.querySelector('.orbitals-boot-pulse');
    const symbol = splash.querySelector('.orbitals-intro-symbol');
    const svg = splash.querySelector('.orbitals-boot-svg');
    const ring = splash.querySelector('.orb-svg-ring');
    const dpad = splash.querySelector('.orb-svg-dpad');
    const art = splash.querySelector('.orbitals-intro-symbol img');
    const name = splash.querySelector('.orbitals-intro-name');
    const btnSpecs = [
      { el: splash.querySelector('.orb-svg-top'),    from: 'translate(26px, -62px) scale(0.55)' },
      { el: splash.querySelector('.orb-svg-left'),   from: 'translate(-66px, -18px) scale(0.55)' },
      { el: splash.querySelector('.orb-svg-right'),  from: 'translate(66px, 20px) scale(0.55)' },
      { el: splash.querySelector('.orb-svg-bottom'), from: 'translate(-22px, 64px) scale(0.55)' }
    ];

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
      cancel();
      adapter.done = { done: true };
      if (adapter.onDone) adapter.onDone(adapter.done);
    }

    function animate(el, frames, options) {
      if (!el || typeof el.animate !== 'function') return;
      animations.push(el.animate(frames, { fill: 'both', ...options }));
    }

    function play() {
      if (started || finished) return;
      started = true;
      clearTimeout(timer);
      if (reduced() || !symbol || typeof symbol.animate !== 'function') {
        finish();
        return;
      }

      if (typeof window.addEventListener === 'function') window.addEventListener('keydown', onSkip, true);
      if (typeof splash.addEventListener === 'function') splash.addEventListener('pointerdown', onSkip);

      try {
        if (window.ORBITALS_MOTION_SOUND && typeof window.ORBITALS_MOTION_SOUND.playBoot === 'function') {
          window.ORBITALS_MOTION_SOUND.playBoot();
        }

        const shiftX = Math.max(56, Math.min(108, Math.round((window.innerWidth || 1920) * 0.08)));

        // Subtle Aurora ambient glow
        animate(aurora, [
          { opacity: 0, transform: 'scale(0.75)' },
          { opacity: 0.9, transform: 'scale(1.04)', offset: 0.6 },
          { opacity: 0.65, transform: 'scale(1)' }
        ], { duration: 1550, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

        // Act 1 (0–440ms): D-Pad ignites and launches the orbital ring arc
        animate(dpad, [
          { opacity: 0, transform: 'scale(0.55) rotate(-22deg)' },
          { opacity: 1, transform: 'scale(1.06) rotate(3deg)', offset: 0.72 },
          { opacity: 1, transform: 'scale(1) rotate(0deg)' }
        ], { duration: 400, delay: 30, easing: 'cubic-bezier(0.22, 1.28, 0.36, 1)' });

        animate(ring, [
          { strokeDashoffset: 405, opacity: 0.25 },
          { strokeDashoffset: 42, opacity: 1 }
        ], { duration: 640, delay: 95, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

        // Act 2 (340–1060ms): 4 tactile buttons enter on curved orbital offsets
        btnSpecs.forEach((spec, i) => {
          animate(spec.el, [
            { opacity: 0, transform: spec.from },
            { opacity: 1, transform: 'translate(0, 0) scale(1.07)', offset: 0.74 },
            { opacity: 1, transform: 'translate(0, 0) scale(1)' }
          ], {
            duration: 500,
            delay: 340 + i * 75,
            easing: 'cubic-bezier(0.22, 1.28, 0.36, 1)'
          });
        });

        // Lock-in peak: orbital pulse + morph to 3D tactile brand art
        animate(pulse, [
          { opacity: 0, transform: `translateX(${shiftX}px) scale(0.76)` },
          { opacity: 0.62, transform: `translateX(${shiftX}px) scale(1.02)`, offset: 0.35 },
          { opacity: 0, transform: `translateX(${shiftX}px) scale(1.36)` }
        ], { duration: 640, delay: 820, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

        animate(art, [
          { opacity: 0, transform: 'scale(0.96)' },
          { opacity: 1, transform: 'scale(1)' }
        ], { duration: 400, delay: 840, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

        animate(svg, [
          { opacity: 1 },
          { opacity: 0 }
        ], { duration: 320, delay: 960, easing: 'ease-out' });

        // Act 3 (1040–2000ms): symbol slides left + wordmark reveals cleanly by clip-path
        animate(symbol, [
          { transform: `translateX(${shiftX}px)` },
          { transform: 'translateX(0px)' }
        ], { duration: 500, delay: 1040, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

        animate(name, [
          { opacity: 0, clipPath: 'inset(0 100% 0 0)', transform: 'translateX(-14px)' },
          { opacity: 1, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(0px)' }
        ], { duration: 500, delay: 1160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

        // Completes cleanly inside the upstream 2200ms reveal window
        timer = setTimeout(finish, 2020);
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
    // Remain compatible with the upstream fail-safe even if the library never becomes ready.
    timer = setTimeout(finish, 4500);
    if (reduced()) finish();
  }

  window.ORBITALS_INTRO = Object.freeze({ start });
})();
