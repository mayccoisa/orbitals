'use strict';

// [FORK] Adapter for the existing reveal handshake. Nothing here controls loading progress.
(() => {
  function start() {
    const splash = document.getElementById('splash');
    if (!splash || document.documentElement.classList.contains('no-splash')) return;
    splash.classList.add('orbitals-splash');
    splash.innerHTML = `<div class="orbitals-intro"><div class="orbitals-intro-symbol"><i class="orb-button orb-top"></i><i class="orb-button orb-left"></i><i class="orb-button orb-right"></i><i class="orb-button orb-bottom"></i><img src="${window.ORBITALS_BRAND.symbolUrl}" alt="" decoding="async"></div><div class="orbitals-intro-name">Orbitals<span>Game</span></div></div>`;

    let animations = [];
    let finished = false;
    let started = false;
    let timer = null;
    let adapter;
    const symbol = splash.querySelector('.orbitals-intro-symbol');
    const name = splash.querySelector('.orbitals-intro-name');
    const art = splash.querySelector('img');
    const buttons = [...splash.querySelectorAll('.orb-button')];
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => mq.matches || document.body.classList.contains('reduce-motion');

    function cancel() {
      clearTimeout(timer);
      for (const animation of animations) animation.cancel();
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
      animations.push(el.animate(frames, { fill: 'both', easing: 'cubic-bezier(.2,.7,.2,1)', ...options }));
    }

    function play() {
      if (started || finished) return;
      started = true;
      clearTimeout(timer);
      if (reduced() || typeof symbol.animate !== 'function') { finish(); return; }
      try {
        const offsets = ['0,-65px', '-65px,0', '65px,0', '0,65px'];
        buttons.forEach((button, i) => {
          animate(button, [
            { opacity: 0, transform: `translate(${offsets[i]}) scale(.7)` },
            { opacity: 1, transform: 'translate(0,0) scale(1)', offset: .65 },
            { opacity: 0, transform: 'translate(0,0) scale(1)' }
          ], { duration: 1150, delay: i * 80 });
        });
        animate(art, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 550, delay: 850 });
        animate(symbol, [{ transform: 'translateX(85px)' }, { transform: 'translateX(0)' }], { duration: 500, delay: 1000 });
        animate(name, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 500, delay: 1250 });
        timer = setTimeout(finish, 1950);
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

    adapter = { ready: true, done: null, onDone: null, worker: { postMessage: message => {
      if (!message.play) return;
      if (finished) { if (adapter.onDone) adapter.onDone(adapter.done); }
      else play();
    }, terminate: cancel } };
    window.__splash = adapter;
    // Remain compatible with the upstream fail-safe even if the library never becomes ready.
    timer = setTimeout(finish, 4500);
    if (reduced()) finish();
  }

  window.ORBITALS_INTRO = Object.freeze({ start });
})();
