'use strict';
// [FORK] Abertura por plataforma: o console da plataforma aparece e o jogo entra na mídia dele, com a capa.
// Liga/desliga por ui.bootAnim (Configurações → Ao abrir o jogo). Desligado, `play()` devolve false e cada
// chamador segue no que fazia antes (Padrão: runSlide; Console: palco de carregamento de sempre). Nada deste
// arquivo é baixado com o flag desligado. Plano: docs/ABERTURA-PLATAFORMA-PLAN.md
//
(function (root) {
  const doc = root.document;
  if (!doc) return;

  // Plataforma → modelo fiel + gesto do drive + mídia (o que o jogo vem: DVD, cartucho, UMD, disquete).
  // Só entra aqui o que tem modelo desenhado; o resto cai na abertura de sempre.
  const PLATFORMS = {
    ps3: { skin: 'ps3', drive: 'slot', media: 'disc', mediaMm: 120 },
    ps4: { skin: 'ps4', drive: 'slot', media: 'disc', mediaMm: 120 },
    mastersystem: { skin: 'mastersystem', drive: 'slot', media: 'cart', mediaMm: 100 },
    xbox: { skin: 'xbox', drive: 'tray', media: 'disc', mediaMm: 120 },
    psx: { skin: 'psx', drive: 'top', media: 'disc', mediaMm: 120 },
    gba: { skin: 'gba', drive: 'slot', media: 'cart', mediaMm: 57.5 },
    psp: { skin: 'psp', drive: 'hatch', media: 'umd', mediaMm: 60 },
    sw: { skin: 'sw', drive: 'slot', media: 'cart', mediaMm: 31 },
    ps2: { skin: 'ps2', drive: 'tray', media: 'disc', mediaMm: 120 } // DVD de 120 mm, bandeja que sai pela frente
  };

  const STEP_MS = { power: 0, open: 460, rise: 820, seat: 1340, run: 1700 };
  const DRIVE_MS = { open: 320, rise: 900, seat: 1880, run: 2150 };

  let rootEl = null;    // #fkba-root (palco fixo)
  let stage = null;     // .fkba
  let dom = null;
  let timers = [];
  let active = false;
  let cutDone = false;
  let scene3d = null;

  const isReduced = () => {
    if (doc.body && doc.body.classList.contains('reduce-motion')) return true;
    if (doc.documentElement && doc.documentElement.dataset.reducedMotion === '1') return true;
    return false;
  };

  function flagOn() {
    try {
      const b = root.BS_FORK_BRIDGE;
      const c = b && typeof b.getConfig === 'function' ? b.getConfig() : null;
      return !!(c && c.ui && c.ui.bootAnim === true);
    } catch (e) {
      console.warn('[fork:boot-anim] flag:', e && e.message);
      return false;
    }
  }

  function clearTimers() {
    while (timers.length) clearTimeout(timers.pop());
  }

  function at(ms, fn) {
    timers.push(setTimeout(() => {
      if (!active) return;
      try { fn(); } catch (e) { console.warn('[fork:boot-anim] passo falhou:', e && e.message); }
    }, ms));
  }

  function sound(name) {
    const s = root.ORBITALS_MOTION_SOUND;
    if (!s || typeof s[name] !== 'function') return;
    if (rootEl?.parentNode !== doc.body && (name === 'playLaunchStart' || name === 'playLaunchReady')) return;
    try { s[name](); } catch (e) { console.warn('[fork:boot-anim] som ' + name + ':', e && e.message); }
  }

  // Mesma regra de console-launch.js (realArtOf): o ícone do .exe nunca é capa.
  function coverOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || '';
  }

  function cssColor(v, fallback) {
    return (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v)) ? v : fallback;
  }

  function shelfOf(g, shelf) {
    if (shelf && (shelf.id || shelf.name)) return shelf;
    return (g && g._realShelf) || {};
  }

  // Todas as lojas usam kind steam. Só a Steam nativa pode vir sem source.
  function pcSource(g) {
    if (g?.kind !== 'steam' || g.installed === false) return '';
    if (['steam', 'local', 'recomp'].includes(g.source)) return g.source;
    return !g.source && g.appid ? 'steam' : '';
  }

  function pcOptions(g, shelf, m) {
    const neighbors = new Set();
    if (m.pc === 'steam') {
      for (const item of (g._realShelf || shelf)?.games || []) {
        if (item === g || item?.id === g.id || pcSource(item) !== 'steam') continue;
        const url = coverOf(item);
        if (url && url !== m.cover) neighbors.add(url);
        if (neighbors.size === 6) break;
      }
    }
    const hero = g.art?.hero || g.info?.bg || g.info?.shots?.[0];
    return { ...m, hero, neighbors: [...neighbors] };
  }

  function buildModel(g, shelf) {
    const pc = pcSource(g);
    if (pc) return { pc, id: pc, known: true, skin: 'pc', drive: '', media: '',
      platName: (g._realShelf || shelf)?.name || 'PC', title: g.title || '', cover: coverOf(g) };
    const sh = shelfOf(g, shelf);
    const systemId = String((sh && sh.id) || '').toLowerCase();
    const id = systemId === "ps1" ? "psx" : systemId;
    const info = g?.kind !== 'steam' && Object.hasOwn(PLATFORMS,id) ? PLATFORMS[id] : null;
    const name = (sh && (sh.name || sh.title)) || (id ? id.toUpperCase() : '');
    return {
      id,
      known: !!info,
      skin: info ? info.skin : '',
      drive: info ? info.drive : '',
      media: info ? info.media : '',
      platName: name,
      title: (g && g.title) || '',
      cover: coverOf(g)
    };
  }

  function queryDom() {
    const q = sel => stage.querySelector(sel);
    return {
      consoleEl: q('.fkba-console'),
      led: q('.fkba-led'),
      tray: q('.fkba-tray'),
      trayWell: q('.fkba-tray-well'),
      media: q('.fkba-media'),
      disc: q('.fkba-disc'),
      discFace: q('.fkba-disc-face'),
      plat: q('.fkba-plat'),
      title: q('.fkba-title'),
      bar: q('.fkba-bar'),
      caseEl: q('.fkba-case'),
      caseLid: q('.fkba-case-lid'),
      canvas: q('.fkba-canvas')
    };
  }

  // Desenho estático em camadas. A névoa e as faces das torres se
  // dissolvem no horizonte sem manter outro ciclo de renderização.
  function drawSky(canvas) {
    const g = canvas.getContext('2d');
    if (!g) return;
    const polygon = (points, color) => {
      g.fillStyle = color;
      g.beginPath();
      for (const [x,y] of points) g.lineTo(x,y);
      g.closePath();
      g.fill();
    };
    let seed = 2000;
    const random = () => (seed = seed*16807 % 2147483647)/2147483647;
    for (let layer=0; layer<3; layer++) {
      for (let i=0; i<34; i++) {
        const x = random()*1640-20;
        const y = 540-random()*(130+layer*105);
        const w = (8+random()*22)*(1+layer*0.95);
        const h = w*0.23;
        const depth = 700;
        const a = (0.08+layer*0.07)*(0.55+random()*0.45);
        const side = g.createLinearGradient(0,y,0,depth);
        side.addColorStop(0,'rgba(115,177,255,'+a+')');
        side.addColorStop(1,'rgba(21,49,134,0)');
        polygon([[x-w,y],[x,y+h],[x,depth],[x-w,depth]],side);
        polygon([[x,y+h],[x+w,y],[x+w,depth],[x,depth]],'rgba(3,12,69,'+a+')');
        polygon([[x-w,y],[x,y-h],[x+w,y],[x,y+h]],'rgba(172,216,255,'+a+')');
      }
    }
    for (let i=0; i<140; i++) {
      const x = random()*1600, y = random()*610;
      g.fillStyle = 'rgba(177,219,255,'+(random()*0.55)+')';
      g.fillRect(x,y,1.6,1.6);
    }
    for (let i=0; i<8; i++) {
      const angle = 2*Math.PI*i/8;
      const x = 1260+130*Math.cos(angle), y = 212+67*Math.sin(angle)-32*Math.cos(angle);
      const r = 21+6*Math.sin(angle);
      const glow = g.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,'#f0fcff');
      glow.addColorStop(0.12,'#92eaff');
      glow.addColorStop(0.31,'#3697ff99');
      glow.addColorStop(1,'#2852ff00');
      g.fillStyle = glow;
      g.fillRect(x-r,y-r,r*2,r*2);
    }
  }

  function mount() {
    if (rootEl && rootEl.isConnected) { dom = dom || queryDom(); return stage; }
    if (!doc.body) return null;
    rootEl = doc.getElementById('fkba-root');
    if (!rootEl) {
      rootEl = doc.createElement('div');
      rootEl.id = 'fkba-root';
      rootEl.className = 'fkba-root';
      rootEl.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(rootEl);
    }
    stage = rootEl.querySelector('.fkba');
    if (stage) { dom = queryDom(); return stage; }

    stage = doc.createElement('div');
    stage.className = 'fkba';
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = `
      <div class="fkba-room"><canvas width="1600" height="900"></canvas></div>
      <canvas class="fkba-canvas"></canvas>
      <div class="fkba-spot"></div>
      <div class="fkba-floor"></div>
      <div class="fkba-stage">
        <div class="fkba-case" aria-hidden="true">
          <div class="fkba-case-back"></div>
          <div class="fkba-case-art"></div>
          <div class="fkba-case-lid"></div>
        </div>
        <div class="fkba-console">
          <div class="fkba-reflection"></div>
          <div class="fkba-shadow"></div>
          <div class="fkba-stand"></div>
          <div class="fkba-body">
            <div class="fkba-top"></div>
            <div class="fkba-side">
              <div class="fkba-grooves"></div>
              <span class="fkba-brand">PS2</span>
              <span class="fkba-sub">PlayStation 2</span>
              <span class="fkba-vent"></span>
              <span class="fkba-led"></span>
            </div>
            <div class="fkba-front">
              <div class="fkba-tray">
                <span class="fkba-tray-well"></span>
                <span class="fkba-tray-print"></span>
              </div>
            </div>
          </div>
        </div>
        <div class="fkba-media">
          <div class="fkba-disc">
            <div class="fkba-disc-face"></div>
            <div class="fkba-disc-hole"></div>
            <div class="fkba-disc-glint"></div>
          </div>
        </div>
      </div>
      <div class="fkba-meta">
        <span class="fkba-pill"><span class="fkba-plat"></span></span>
        <h1 class="fkba-title"></h1>
        <div class="fkba-bar"><i></i></div>
      </div>
    `;
    rootEl.appendChild(stage);
    dom = queryDom();
    return stage;
  }

  // Uma medição por abertura, com o console já no lugar e nada animando no compositor.
  // O alvo vem do CORPO do console (posição final), não do drive: o drive se move quando abre, e mediria
  // contra um lugar onde o disco nunca vai pousar. O ponto de partida vem da geometria do palco (33% / 64%,
  // os mesmos do CSS), não do retângulo da mídia: assim a conta não depende do passo em que a mídia está.
  const MEDIA_BASE = { x: .33, y: .64 };
  function measure() {
    if (!dom || !dom.consoleEl) return;
    const box = dom.consoleEl.getBoundingClientRect();
    const stageBox = stage.getBoundingClientRect();
    if (!box.width || !stageBox.width) return;
    // o PS2 fica em pé: a bandeja abre para a direita do corpo, então o alvo é fora da caixa
    const tx = box.right + box.width * .26;
    const ty = box.top + box.height * .5;
    const baseCx = stageBox.left + stageBox.width * MEDIA_BASE.x;
    const baseCy = stageBox.top + stageBox.height * MEDIA_BASE.y;
    stage.style.setProperty('--fkba-mx', Math.round(tx - baseCx) + 'px');
    stage.style.setProperty('--fkba-my', Math.round(ty - baseCy) + 'px');
    stage.style.setProperty('--fkba-ms', '.94');
    stage.classList.add('is-measured');
  }

  function setStep(n, duration = 0) {
    if (stage) stage.dataset.step = String(n);
    if (scene3d) {
      try { scene3d.setStep(n, duration); } catch (e) { console.warn('[fork:boot-anim] passo 3D:', e && e.message); }
    }
  }

  function dispose3d() {
    if (!scene3d) return;
    try { scene3d.dispose(); } catch (e) { console.warn('[fork:boot-anim] descarte 3D:', e && e.message); }
    scene3d = null;
    const fresh = dom.canvas.cloneNode(false);
    dom.canvas.replaceWith(fresh);
    dom.canvas = fresh;
    if (stage) stage.classList.remove('is-3d');
  }

  function hideStage() {
    if (stage) stage.classList.remove('is-on');
    if (rootEl) {
      timers.push(setTimeout(() => {
        if (active) return;
        dispose3d();
        if (rootEl) rootEl.classList.remove('is-live');
      }, 320));
    }
  }

  function cut() {
    if (!active || cutDone) return;
    cutDone = true;
    clearTimers();
    stage.classList.add('is-cut');
    setStep(5);
    timers.push(setTimeout(() => { if (active) { active = false; hideStage(); } }, 260));
  }

  function stop() {
    active = false;
    clearTimers();
    dispose3d();
    if (stage) stage.classList.remove('is-on', 'is-cut', 'is-measured', 'is-holding', 'no-cover');
    if (rootEl) { rootEl.classList.remove('is-live'); rootEl.style.display = 'none'; }
  }

  function play(game, shelf, done, hideAfter, rumbleFn, host) {
    if (!flagOn()) return false;
    const m = buildModel(game, shelf);
    if (!m.known) { stop(); return false; } // plataforma sem modelo fiel: a abertura de sempre continua valendo
    if (m.pc && (!root.FORK_BOOT_PC || isReduced() || doc.body.matches('.perf-low, .perf-handheld'))) {
      stop();
      return false;
    }
    if (!mount()) return false;
    stop();
    if (rootEl.parentNode !== (host || doc.body)) (host || doc.body).appendChild(rootEl);
    active = true;
    cutDone = false;
    rootEl.style.display = '';

    const sharedModel = m.skin !== 'ps2';
    if (stage.dataset.skin !== m.skin) {
      const sky = stage.querySelector('.fkba-room canvas');
      sky.getContext('2d').clearRect(0,0,sky.width,sky.height);
      if (sharedModel && !m.pc) root.FORK_BOOT_PORTABLE?.backdrop(sky,m.skin);
      else if (!m.pc) drawSky(sky);
    }
    stage.dataset.skin = m.skin;
    stage.dataset.drive = m.drive;
    stage.dataset.media = m.media;
    stage.dataset.step = '0';
    stage.classList.remove('is-on', 'is-cut', 'is-measured', 'is-holding');

    const style = (root.STYLE || {})[m.id] || {};
    const tint = Array.isArray(style.tint) ? style.tint : ['#243052', '#070a14'];
    stage.style.setProperty('--fkba-t0', cssColor(tint[0], '#243052'));
    stage.style.setProperty('--fkba-t1', cssColor(tint[1], '#070a14'));
    stage.style.setProperty('--fkba-acc', cssColor(style.glow, '#9db4ff'));
    stage.style.setProperty('--fkba-case', cssColor(style.caseColor, '#16161b'));

    dom.plat.textContent = [m.platName, shelfOf(game, shelf).emulatorName].filter(Boolean).join(' · ');
    dom.title.textContent = m.title;
    const art = m.cover ? `url("${m.cover}")` : '';
    dom.discFace.style.backgroundImage = art;
    dom.caseLid.style.backgroundImage = art;
    stage.classList.toggle('no-cover', !m.cover);

    const reduced = isReduced() || doc.body.matches('.perf-low, .perf-handheld');
    rootEl.classList.add('is-live');
    stage.classList.toggle('is-reduced', reduced);

    // a cena 3D: com ela, o palco em CSS sai de cena e só o texto continua no DOM
    try {
      if (!reduced && dom.canvas && root.FORK_BOOT_3D && root.FORK_BOOT_3D.available()) {
        stage.classList.add('is-3d');
        scene3d = root.FORK_BOOT_3D.create(dom.canvas, m.pc ? pcOptions(game, shelf, m) : { cover: m.cover, skin: m.skin });
      } else {
        stage.classList.remove('is-3d');
      }
    } catch (e) {
      scene3d = null;
      stage.classList.remove('is-3d');
      console.warn('[fork:boot-anim] cena 3D indisponível:', e && e.message);
    }

    if (m.pc) {
      if (!scene3d) { stop(); return false; }
      stage.classList.add('is-on');
      setStep(1, 5250);
      if (m.pc === 'local') at(760, () => sound('playPowerClick'));
      else at(m.pc === 'steam' ? 1180 : 680, () => sound('playMediaRise'));
      at(3650, () => sound('playLaunchReady'));
      return true;
    }

    const MS = sharedModel ? root.FORK_BOOT_PORTABLE?.timing[m.skin] : scene3d ? DRIVE_MS : STEP_MS;
    const closing = MS?.close || 600;
    void rootEl.offsetWidth;
    stage.classList.add('is-on');

    const rumble = (s, w, ms) => { if (typeof rumbleFn === 'function') { try { rumbleFn(s, w, ms); } catch (e) { console.warn('[fork:boot-anim] rumble:', e && e.message); } } };

    if (reduced || (sharedModel && !scene3d)) {
      setStep(5);
      return true;
    }
    at(0, () => { setStep(1); sound('playLaunchStart'); rumble(.45, .25, 90); });
    at(MS.open, () => { if (!scene3d) measure(); setStep(2, MS.rise - MS.open); sound(m.drive==='tray' ? 'playDriveOpen' : 'playMediaSeat'); rumble(.3, .2, 60); });
    at(MS.rise, () => { setStep(3, MS.seat - MS.rise); sound('playMediaRise'); });
    at(MS.seat, () => { setStep(4); sound('playMediaSeat'); rumble(.55, .4, 110); });
    at(MS.run, () => { setStep(5, closing); if (!scene3d) sound('playLaunchReady'); rumble(.25, .2, 60); });
    if (scene3d && MS.click) at(MS.run + MS.click, () => {
      sound('playPowerClick');
      rumble(.32,.16,55);
    });
    if (scene3d) at(MS.run + closing, () => sound('playLaunchReady'));
    // Rede de segurança: sem onRunReady (janela externa, jogo que demora), a cena fica de pé, sem animar nada.
    at(MS.run + Math.max(1200,closing), () => { if (stage) stage.classList.add('is-holding'); });

    void done;      // quem fecha a tela é o onRunReady (abaixo) ou o fim do jogo
    void hideAfter;
    return true;
  }

  const api = {
    play,
    cut,
    stop,
    enabled: flagOn,
    isActive: () => active,
    pcSource,
    playDesktop(game, shelf, host) {
      if (root.FORK_HUB?.getTheme() === 'console' || !pcSource(game)) return false;
      return play(game, shelf, null, false, null, host);
    },
    _model: buildModel,
    // passo manual, com a linha do tempo parada: usado pelos roteiros de verificação (scripts/regressao)
    _step: n => { clearTimers(); if (n >= 2) measure(); setStep(n); }
  };

  const wire = () => {
    const b = root.boxshelf;
    if (b) {
      if (typeof b.onRunReady === 'function') b.onRunReady(() => { if (active) cut(); });
      if (typeof b.onExited === 'function') b.onExited(() => { if (active) stop(); });
    }
    root.addEventListener('resize', () => { if (scene3d) { try { scene3d.resize(); } catch (e) { console.warn('[fork:boot-anim] resize 3D:', e && e.message); } } }, { passive: true });
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', wire, { once: true });
  else wire();

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_BOOT_ANIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
