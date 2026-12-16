'use strict';

// [FORK] Eclipse. Todas as camadas usam apenas transform e opacity.
(() => {
  const DURATION = 3000;       // last keyframe (last letter) settles here; upstream fades the splash out after onDone
  const MAX_MS = 3300;         // upstream reveal fallback after { play } (read by the [FORK] hook in app.js)
  const SAFETY_MS = 8000;      // upstream "never stuck on the logo" cap from app start
  const FALLBACK_MS = 4500;    // finish even if { play } never arrives
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const STARS = 56;
  const COLORS = ['#57f9ce', '#b791ff', '#ff748c', '#ffedc8'];
  const LANDINGS = [642, 818, 1170, 1522];

  // A ponta do rastro coincide com a origem da camada.
  function comet(color, i) {
    return `<div class="orbitals-comet" data-trail="${i}" style="color:${color}">
      <svg viewBox="0 0 560 180" aria-hidden="true">
        <defs>
          <linearGradient id="trail${i}"><stop stop-color="currentColor" stop-opacity="0"/>
            <stop offset=".77" stop-color="currentColor" stop-opacity=".75"/><stop offset="1" stop-color="white"/></linearGradient>
          <radialGradient id="head${i}"><stop stop-color="white"/><stop offset=".15" stop-color="currentColor" stop-opacity=".8"/>
            <stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
        </defs>
        <g fill="url(#trail${i})">
          <path d="M0 0 Q218 150 500 146 Q235 155 0 0"/>
          <path d="M35 6 Q227 158 500 146 Q210 167 35 6" opacity=".35"/>
          <path d="M109 38 Q277 133 500 146 Q277 135 109 38" opacity=".6"/>
          <path d="M0 0 Q218 135 500 140 L500 153 Q225 169 0 0" opacity=".12"/>
        </g>
        <circle cx="500" cy="146" r="58" fill="url(#head${i})"/>
        <circle cx="500" cy="146" r="7" fill="white"/>
      </svg></div>`;
  }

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
          <div class="orbitals-eclipse"></div>
          <div class="orbitals-horizon"></div>
          <div class="orbitals-boot-stars" aria-hidden="true">${'<i></i>'.repeat(STARS)}</div>
          <div class="orbitals-boot-halo" aria-hidden="true"></div>
          <div class="orbitals-orbit orbitals-orbit-a"></div>
          <div class="orbitals-orbit orbitals-orbit-b"></div>
          ${symbol}
          ${mark ? COLORS.map(comet).join('') : ''}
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
    let adapter, stopMusic;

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
      if (typeof stopMusic === 'function') stopMusic();
      stopMusic = null;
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
      const snap = spring(0.68, 12);
      // A borda do eclipse recua e revela a órbita. A luz cruza a marca no acorde final.
      animate(q('.orbitals-eclipse'), [
        {opacity: 0, transform:'rotate(-45deg) scale(2.7)'},
        {opacity: 1, transform:'rotate(-12deg) scale(1.67)', offset:.27},
        {opacity: .85, transform:'rotate(33deg) scale(.95)', offset:.64},
        {opacity: 0, transform:'rotate(83deg) scale(.43)'}
      ], {duration:1150, easing:'cubic-bezier(.22,.41,.43,1)'});
      animate(q('.orbitals-horizon'), [
        {opacity:0, transform:'scale(.05,.2)'},
        {opacity:.94, transform:'scale(.67,1)',offset:.2},
        {opacity:.38, transform:'scale(1,.46)',offset:.56},
        {opacity:0, transform:'scale(1.26,.06)'}
      ], {delay:1380, duration:840});
      animate(intro, [
        {transform:'scale(1.24)'},
        {transform:'scale(1.08)',offset:.46},
        {transform:'scale(1.14)',offset:.55},
        {transform:'scale(1)',offset:1}
      ], {duration:2840, easing:'cubic-bezier(.32,.04,.5,1)'});

      animate(aurora, [
        { opacity: 0, transform: 'scale(.62) rotate(-25deg)' },
        { opacity: 1, transform: 'scale(1.22) rotate(-9deg)', offset: .54 },
        { opacity: .72, transform: 'scale(1) rotate(0deg)' }
      ], { duration: 2850 });
      qa('.orbitals-boot-stars i').forEach((el, i) => {
        const angle = i * 2.4, r = (104 + (i * 59 % 360)) * u;
        const position = k => `translate(${Math.cos(angle)*r*k}px,${Math.sin(angle)*r*k*.66}px) scale(${k*(.25+i%4*.15)})`;
        animate(el, [
          { opacity: 0, transform: position(.18) },
          { opacity: .72, transform: position(1), offset: .38 },
          { opacity: 0, transform: position(1.52) }
        ], { duration: 1150 + i%5*77, delay: 880 + i%7*69, easing: 'ease-out' });
      });

      ['a','b'].forEach((key, i) => {
        const tilt = i ? 28 : -32;
        animate(q('.orbitals-orbit-' + key), [
          { opacity:0, transform: `rotate(${tilt-34}deg) scale(1.26)` },
          { opacity:.84, transform: `rotate(${tilt-7}deg) scale(.87)`, offset:.49 },
          { opacity:0, transform: `rotate(${tilt}deg) scale(.28)` }
        ], {duration:1320,delay:i*135,easing:'ease-in-out'});
      });
      if (mark) {
        animate(layer('ring'), [
          { opacity: 0, transform: 'rotate(-12deg) scale(2.5)' },
          { opacity: .42, transform: 'rotate(-14deg) scale(1.64)', offset: .36 },
          { opacity: 1, transform: 'rotate(3deg) scale(.96)', offset: .79 },
          { opacity: 1, transform: 'rotate(0deg) scale(1)' }
        ], { duration: 1150, delay: 240, easing: 'ease-in-out' });
        animate(layer('plate'), [{ opacity: 0, transform: 'scale(.15)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 570, delay: 540, easing: OUT });

        ['top', 'right', 'bottom', 'left'].forEach((key, i) => {
          const [bx, by] = mark.buttonPos(key);
          const landing = LANDINGS[i], start = 95 + i * 66;
          const frames = [];
          for (let n=0; n<=42; n++) {
            const t=n/42, radius=405*Math.pow(1-t,1.58);
            const theta=(i-1)*Math.PI/2 - (1-t)*2.08;
            const x=(bx-mark.VB/2+radius*Math.cos(theta))*u;
            const y=(by-mark.VB/2+radius*Math.sin(theta))*u;
            const scale=1.08-.22*t-.64*Math.pow(t,6);
            const deg=theta*180/Math.PI+126+t*46;
            frames.push({opacity: Math.min(1, t*6), transform: `translate(${x}px,${y}px) rotate(${deg}deg) scale(${scale})`});
          }
          frames.push({ opacity:0, transform:frames[42].transform });
          animate(q('[data-trail="'+i+'"]'), frames, {duration: landing-start, delay:start});
          animate(layer('btn-'+key), [
            {opacity:0, transform:'scale(.08)'}, {opacity:1,transform:'scale(1)'}
          ], {delay:landing-55,duration:490,easing:snap});
        });
        animate(layer('dpad'), [
          { opacity: 0, transform: 'translate(-12%,8%) rotate(-55deg) scale(.3)' },
          { opacity: 1, transform: 'translate(0,0) rotate(0) scale(1)' }
        ], { duration: 510, delay: 1440, easing: snap });
        animate(shine, [{ transform: 'translateX(-130%)' }, { transform: 'translateX(130%)' }],
          { duration: 800, delay: 1640, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
      } else {
        animate(q('.orbitals-intro-static'), [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 700, delay: 300, easing: OUT });
      }
      animate(pulse, [{ transform: 'scale(1)' }, { transform: 'scale(1.045)', offset: 0.32 }, { transform: 'scale(1)' }],
        { duration: 520, delay: 1460, easing: 'cubic-bezier(0.33, 0, 0.2, 1)' });
      animate(halo, [
        { opacity: 0, transform: 'scale(0.62)' },
        { opacity: 0.85, transform: 'scale(0.8)', offset: 0.18 },
        { opacity: 0, transform: 'scale(1.8)' }
      ], { duration: 1000, delay: 1460, easing: OUT });

      // O nome aparece quando o símbolo abre espaço.
      animate(symbol, [{ transform: `translateX(${shift}px)` }, { transform: 'translateX(0)' }],
        { duration: 845, delay: 1640, easing: 'cubic-bezier(.52,.02,.16,1)' });
      qa('.orbitals-intro-ch').forEach((c, i) => {
        animate(c, [
          { opacity: 0, transform: 'translateX(-.15em) scale(.96)' },
          { opacity: 1, transform: 'translateX(0) scale(1)' }
        ], { duration: 570, delay: 1930 + i * 24, easing: OUT });
      });
      animate(game, [{ opacity: 0, transform: 'translateX(-0.6em)' }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: 540, delay: 2180, easing: OUT });
    }

    function play() {
      if (started || finished) return;
      started = true;
      clearTimeout(timer);
      const ui = window.BS_FORK_BRIDGE?.getConfig?.()?.ui;
      if (ui?.bootIntro === 'off' || reduced() || !intro || typeof intro.animate !== 'function') {
        finish();
        return;
      }

      if (typeof window.addEventListener === 'function') window.addEventListener('keydown', onSkip, true);
      if (typeof splash.addEventListener === 'function') splash.addEventListener('pointerdown', onSkip);

      try {
        splash.classList.add('orbitals-intro-playing');
        if (ui?.sound !== false && window.ORBITALS_MOTION_SOUND && typeof window.ORBITALS_MOTION_SOUND.playBoot === 'function') {
          stopMusic = window.ORBITALS_MOTION_SOUND.playBoot();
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
      // Perf.set e paintVol rodam juntos após a leitura da configuração. A biblioteca
      // pode levar mais tempo. O pedido posterior apenas conecta o fim à tela inicial.
      else if (!started && document.body.matches?.('.perf-high, .perf-balanced')) play();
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
    else window.ORBITALS_MOTION_SOUND?.prepareBoot?.();
  }

  window.ORBITALS_INTRO = Object.freeze({ start, maxMs: MAX_MS, safetyMs: SAFETY_MS });
  // Marca o boot do Orbitals antes do <body>: o brand.css esconde a cópia estática do splash do upstream até start()
  try { document.documentElement.classList.add('orbitals-boot'); } catch (e) { /* sem DOM (teste) */ }
})();
