'use strict';
// [FORK] Tema Console: tela de carregamento e inicialização do jogo adaptada à TV (capa plana 3:4,
// DOM persistente, barra via scaleX, micro-ícone orbital, entrada em cascata e feedback em PT-BR).
// Não registra keydown nem lê getGamepads.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // [FORK] idioma: util/i18n.js
  const isEn = () => !!(root.FORK_I18N && root.FORK_I18N.current() === 'en');
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }
  function fmtHours(sec) {
    if (root.FORK_CONSOLE_LIBRARY && root.FORK_CONSOLE_LIBRARY.fmtHours) return root.FORK_CONSOLE_LIBRARY.fmtHours(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    return `${h < 10 ? (isEn() ? h.toFixed(1) : h.toFixed(1).replace('.', ',')) : Math.round(h)} h`;
  }
  function translateLaunchStatus(rawText, platName) {
    const raw = String(rawText || '').trim();
    const via = platName || t('plataforma');
    if (!raw) return t('Preparando {via}...', { via });
    let m = raw.match(/^Starting through\s+(.+)$/i);
    if (m) return t('Acionando {via} e aguardando janela...', { via: m[1].trim() });
    m = raw.match(/^Starting from\s+(.+)$/i);
    if (m) return t('Iniciando via {via}...', { via: m[1].trim() });
    m = raw.match(/^Starting\s+(.+)$/i);
    if (m) return t('Iniciando {nome}...', { nome: m[1].trim() });
    if (/^Starting$/i.test(raw)) return t('Iniciando jogo...');
    if (/^Opening app$/i.test(raw)) return t('Abrindo aplicativo...');
    m = raw.match(/^Opening\s+(.+)$/i);
    if (m) return t('Abrindo {nome}...', { nome: m[1].trim() });
    m = raw.match(/^Running through\s+([^\.\n]+)/i);
    if (m) return t('Em execução via {via}. Pressione B ou Esc para voltar.', { via: m[1].trim() });
    if (/^Playing/i.test(raw)) {
      return t('Jogo em execução. Use o botão Guia para acessar o menu rápido.');
    }
    if (/^Couldn't start:/i.test(raw)) {
      return raw.replace(/^Couldn't start:/i, t('Não foi possível iniciar:'));
    }
    if (/closed right away/i.test(raw)) {
      return t('O emulador fechou logo após iniciar. Confira a configuração ou BIOS.');
    }
    if (/^(Press |Close the game)/i.test(raw)) {
      return t('Pressione B ou Esc para voltar para a biblioteca.');
    }
    return raw;
  }
  function computeStepState(phase, customPct) {
    const table = {
      prep: {
        pct: 24,
        badge: t('Iniciando jogo'),
        statusDefault: t('Preparando ambiente do jogo...'),
        steps: ['active', 'pending', 'pending']
      },
      platform: {
        pct: 62,
        badge: t('Iniciando jogo'),
        statusDefault: t('Acionando plataforma e carregando dados...'),
        steps: ['done', 'active', 'pending']
      },
      window: {
        pct: 86,
        badge: t('Abrindo janela'),
        statusDefault: t('Aguardando janela do jogo assumir a tela...'),
        steps: ['done', 'done', 'active']
      },
      ready: {
        pct: 100,
        badge: t('Janela pronta'),
        statusDefault: t('Tudo pronto, iniciando jogo...'),
        steps: ['done', 'done', 'done']
      },
      external: {
        pct: 100,
        badge: t('Em execução'),
        statusDefault: t('Jogo iniciado em janela externa.'),
        steps: ['done', 'done', 'done']
      },
      error: {
        pct: 100,
        badge: t('Não iniciou'),
        statusDefault: t('Não foi possível iniciar este jogo.'),
        steps: ['done', 'done', 'err']
      }
    };
    const row = table[phase] || table.prep;
    const pct = (typeof customPct === 'number' && Number.isFinite(customPct))
      ? Math.max(0, Math.min(100, Math.round(customPct)))
      : row.pct;
    const labels = [t('Ambiente pronto'), t('Plataforma acionada'), t('Janela do jogo')];
    return {
      pct,
      badge: row.badge,
      statusDefault: row.statusDefault,
      steps: labels.map((label, i) => ({ label, state: row.steps[i] }))
    };
  }
  function buildLaunchModel(game, shelf, stats) {
    const g = game || {};
    const sh = (g._realShelf || shelf) || {};
    const platName = sh.name || sh.title || (sh.id ? String(sh.id).toUpperCase() : '') || (g.source ? String(g.source).toUpperCase() : 'PC');
    const platLogo = (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo) ? root.FORK_CONSOLE.platLogo(sh, g) : '';
    const posterUrl = realArtOf(g);
    const a = g.art || {};
    const inf = g.info || {};
    const backdropUrl = a.hero || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || posterUrl || '';
    const sec = stats && g.id && stats[g.id] ? stats[g.id].totalSec : 0;
    const h = fmtHours(sec);
    return {
      title: g.title || t('Jogo'),
      platName,
      platLogo,
      posterUrl,
      backdropUrl,
      hoursLabel: h ? t('{h} jogadas', { h }) : ''
    };
  }
  function motionSound(fn) {
    const s = root.ORBITALS_MOTION_SOUND;
    if (s && typeof s[fn] === 'function') {
      try { s[fn](); } catch (e) { console.warn('[fork:launch] motionSound failed:', e.message); }
    }
  }
  let stageEl = null;
  let dom = null;
  let bound = false;
  let inRender = false;
  let timers = [];
  let enterRaf = 0;
  let observer = null;
  let playedReadySound = false;
  let playedErrorSound = false;
  let state = {
    model: buildLaunchModel(null, null, null),
    phase: 'prep',
    pct: 24,
    status: t('Preparando ambiente do jogo...'),
    note: '',
    cmd: '',
    error: false
  };
  function clearTimers() {
    while (timers.length) clearTimeout(timers.pop());
    if (enterRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(enterRaf);
      enterRaf = 0;
    }
  }
  function mountStage() {
    if (typeof document === 'undefined') return null;
    const host = document.getElementById('launch');
    if (!host) return null;
    if (stageEl && stageEl.isConnected && dom) return stageEl;
    stageEl = host.querySelector('.fkcl-stage');
    if (!stageEl) {
      stageEl = document.createElement('div');
      stageEl.className = 'fkcl-stage';
      stageEl.setAttribute('aria-live', 'polite');
      host.appendChild(stageEl);
    }
    stageEl.innerHTML = `
      <div class="fkcl-backdrop" aria-hidden="true">
        <img class="fkcl-backdrop-img" data-fkcl-backdrop src="" alt="">
      </div>
      <div class="fkcl-body">
        <div class="fkcl-main">
          <div class="fkcl-poster">
            <span class="fkcl-poster-fallback" data-fkcl-poster-fallback></span>
            <img class="fkcl-poster-img" data-fkcl-poster src="" alt="">
          </div>
          <div class="fkcl-info">
            <div class="fkcl-head-row fkcl-stagger fkcl-stagger-1">
              <span class="fkcl-plat-pill">
                <img data-fkcl-plat-logo src="" alt="" hidden>
                <span data-fkcl-plat-name></span>
              </span>
              <span class="fkcl-state-pill" data-fkcl-state-pill>
                <svg class="fkcl-orbit-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <ellipse cx="12" cy="12" rx="9" ry="5" transform="rotate(-32 12 12)" stroke="currentColor" stroke-width="1.8" opacity="0.45"/>
                  <g class="orb-sat"><circle cx="12" cy="3.5" r="2.3" fill="currentColor"/></g>
                  <circle cx="12" cy="12" r="2" fill="currentColor"/>
                </svg>
                <span data-fkcl-badge></span>
              </span>
              <span class="fkcl-hours-pill" data-fkcl-hours hidden></span>
            </div>
            <h1 class="fkcl-title fkcl-stagger fkcl-stagger-2" data-fkcl-title></h1>
            <div class="fkcl-panel fkcl-stagger fkcl-stagger-3">
              <div class="fkcl-status-row">
                <p class="fkcl-status" data-fkcl-status></p>
                <span class="fkcl-pct" data-fkcl-pct>24%</span>
              </div>
              <div class="fkcl-bar" role="progressbar" aria-valuenow="24" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(t('Inicialização do jogo'))}" data-fkcl-bar>
                <div class="fkcl-bar-fill" data-fkcl-bar-fill></div>
                <div class="fkcl-bar-shimmer" aria-hidden="true"></div>
              </div>
              <div class="fkcl-steps" data-fkcl-steps>
                <div class="fkcl-step" data-fkcl-step="0"><span class="fkcl-step-dot" aria-hidden="true"></span><span>${t('Ambiente pronto')}</span></div>
                <div class="fkcl-step" data-fkcl-step="1"><span class="fkcl-step-dot" aria-hidden="true"></span><span>${t('Plataforma acionada')}</span></div>
                <div class="fkcl-step" data-fkcl-step="2"><span class="fkcl-step-dot" aria-hidden="true"></span><span>${t('Janela do jogo')}</span></div>
              </div>
              <p class="fkcl-note" data-fkcl-note hidden></p>
              <p class="fkcl-cmd" data-fkcl-cmd hidden></p>
            </div>
          </div>
        </div>
      </div>
      <footer class="fkcl-foot" aria-label="${esc(t('Comandos da tela de carregamento'))}">
        <div class="fkcl-foot-hints">
          <button type="button" class="fkcl-cancel-btn" data-fkcl-cancel>
            <span class="fkc-g fkc-g-face fkc-g-b" aria-hidden="true">B</span>
            <span data-fkcl-cancel-label>${t('Cancelar ou voltar')}</span>
          </button>
          <span class="fkcl-hint">
            <span class="fkc-g fkc-g-ico fkc-g-home" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/></svg></span>
            <span>${t('Guia disponível durante o jogo')}</span>
          </span>
        </div>
      </footer>
    `;
    dom = {
      backdropImg: stageEl.querySelector('[data-fkcl-backdrop]'),
      posterImg: stageEl.querySelector('[data-fkcl-poster]'),
      posterFallback: stageEl.querySelector('[data-fkcl-poster-fallback]'),
      platLogo: stageEl.querySelector('[data-fkcl-plat-logo]'),
      platName: stageEl.querySelector('[data-fkcl-plat-name]'),
      statePill: stageEl.querySelector('[data-fkcl-state-pill]'),
      badge: stageEl.querySelector('[data-fkcl-badge]'),
      hours: stageEl.querySelector('[data-fkcl-hours]'),
      title: stageEl.querySelector('[data-fkcl-title]'),
      status: stageEl.querySelector('[data-fkcl-status]'),
      pct: stageEl.querySelector('[data-fkcl-pct]'),
      bar: stageEl.querySelector('[data-fkcl-bar]'),
      barFill: stageEl.querySelector('[data-fkcl-bar-fill]'),
      steps: [...stageEl.querySelectorAll('[data-fkcl-step]')],
      note: stageEl.querySelector('[data-fkcl-note]'),
      cmd: stageEl.querySelector('[data-fkcl-cmd]'),
      cancelBtn: stageEl.querySelector('[data-fkcl-cancel]'),
      cancelLabel: stageEl.querySelector('[data-fkcl-cancel-label]')
    };
    if (dom.backdropImg) dom.backdropImg.addEventListener('error', () => { dom.backdropImg.removeAttribute('src'); });
    if (dom.posterImg) dom.posterImg.addEventListener('error', () => { dom.posterImg.removeAttribute('src'); });
    if (dom.platLogo) dom.platLogo.addEventListener('error', () => { dom.platLogo.hidden = true; dom.platLogo.removeAttribute('src'); if (dom.platName) dom.platName.hidden = false; });
    if (dom.cancelBtn) {
      dom.cancelBtn.addEventListener('click', () => {
        if (state.error) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          return;
        }
        const api = root.boxshelf;
        if (api && typeof api.watchCancel === 'function') {
          Promise.resolve(api.watchCancel()).then(r => {
            if (r && r.cancelled) return;
            state.note = t('Feche a janela do jogo ou pressione B / Esc para voltar ao hub.');
            patchStage();
          }).catch(e => { console.warn('[fork:launch] watchCancel failed:', e.message); });
        }
      });
    }
    return stageEl;
  }
  function setImgSrc(img, url) {
    if (!img) return;
    const next = url || '';
    const cur = img.getAttribute('src') || '';
    if (next === cur) return;
    if (next) {
      img.hidden = false;
      img.setAttribute('src', next);
    } else {
      img.removeAttribute('src');
    }
  }
  function patchStage() {
    const el = mountStage();
    if (!el || !dom || inRender) return;
    inRender = true;
    try {
      const stepInfo = computeStepState(state.phase, state.pct);
      const m = state.model;
      const isErr = !!state.error;
      if ((isErr || state.phase === 'external') && root.FORK_BOOT_ANIM?.isActive()) root.FORK_BOOT_ANIM.stop();
      const isDone = stepInfo.pct >= 100 && !isErr;
      // Persistent media/model fields (only mutate when changed so animations never reset)
      setImgSrc(dom.backdropImg, m.backdropUrl);
      setImgSrc(dom.posterImg, m.posterUrl);
      if (dom.posterFallback.textContent !== m.title) dom.posterFallback.textContent = m.title;
      if (dom.title.textContent !== m.title) dom.title.textContent = m.title;
      if (dom.platName.textContent !== m.platName) dom.platName.textContent = m.platName;
      if (m.platLogo) {
        setImgSrc(dom.platLogo, m.platLogo);
        dom.platLogo.alt = m.platName || '';
        dom.platLogo.hidden = false;
        dom.platName.hidden = true;
      } else {
        dom.platLogo.hidden = true;
        dom.platLogo.removeAttribute('src');
        dom.platName.hidden = false;
      }
      if (m.hoursLabel) {
        dom.hours.textContent = m.hoursLabel;
        dom.hours.hidden = false;
      } else {
        dom.hours.hidden = true;
      }
      // Dynamic progress/status fields
      el.classList.toggle('is-err', isErr);
      el.classList.toggle('is-done', isDone);
      dom.statePill.classList.toggle('is-err', isErr);
      dom.barFill.classList.toggle('is-err', isErr);
      dom.barFill.classList.toggle('is-done', isDone);
      dom.badge.textContent = state.disc && state.phase === 'ready' ? t('Em execução') : stepInfo.badge;
      dom.status.textContent = state.status || stepInfo.statusDefault;
      dom.pct.textContent = `${stepInfo.pct}%`;
      dom.bar.setAttribute('aria-valuenow', String(stepInfo.pct));
      dom.barFill.style.transform = `scaleX(${Math.max(0.02, stepInfo.pct / 100)})`;
      const labels = state.disc ? [t('Preparação'), t('Emulador'), t('Jogo')] : null;
      const icons = root.FORK_CONSOLE?.ICONS;
      const symbols = labels && icons ? [icons.library,icons.external,icons.game] : null;
      dom.steps.forEach((stepEl, i) => {
        const s = stepInfo.steps[i];
        const marker = stepEl.firstElementChild;
        if (marker && stepEl.lastElementChild) {
          const symbol = symbols?.[i];
          if (!!symbol !== marker.classList.contains('fkcl-step-icon')) {
            marker.className = symbol ? 'fkcl-step-icon' : 'fkcl-step-dot';
            marker.innerHTML = symbol || '';
          }
          stepEl.lastElementChild.textContent = labels ? labels[i] : s.label;
        }
        stepEl.classList.remove('is-active', 'is-done', 'is-pending', 'is-err');
        if (s) stepEl.classList.add(`is-${s.state}`);
      });
      if (state.note) {
        dom.note.textContent = state.note;
        dom.note.classList.toggle('is-err', isErr);
        dom.note.hidden = false;
      } else {
        dom.note.hidden = true;
      }
      if (isErr && state.cmd) {
        dom.cmd.textContent = state.cmd;
        dom.cmd.hidden = false;
      } else {
        dom.cmd.hidden = true;
      }
      dom.cancelLabel.textContent = isErr ? t('Voltar para o hub') : t('Cancelar ou voltar');
    } finally {
      inRender = false;
    }
  }
  function triggerEntrance(immediate) {
    const el = mountStage();
    if (!el) return;
    if (immediate || typeof requestAnimationFrame !== 'function') {
      el.classList.add('is-entered');
      return;
    }
    el.classList.remove('is-entered');
    enterRaf = requestAnimationFrame(() => {
      enterRaf = requestAnimationFrame(() => {
        enterRaf = 0;
        if (stageEl) stageEl.classList.add('is-entered');
      });
    });
  }
  function syncFromUpstreamDom() {
    if (typeof document === 'undefined' || !document.body.classList.contains('fkcl-launch-on')) return;
    const launchEl = document.getElementById('launch');
    if (!launchEl) return;
    const lTitle = document.getElementById('lTitle');
    const lEmu = document.getElementById('lEmu');
    const lNote = document.getElementById('lNote');
    const lCmd = document.getElementById('lCmd');
    const lCover = document.getElementById('lCover');
    const lBg = document.getElementById('lBg');
    const lWord = document.getElementById('lWord');
    if (lTitle && lTitle.textContent && (!state.model.title || state.model.title === t('Jogo'))) {
      state.model.title = lTitle.textContent.trim();
    }
    if (lWord && lWord.textContent && state.model.platName === 'PC') {
      state.model.platName = lWord.textContent.trim();
    }
    if (lCover && lCover.getAttribute('src') && !state.model.posterUrl) {
      state.model.posterUrl = lCover.getAttribute('src');
    }
    if (lBg && lBg.getAttribute('src') && !state.model.backdropUrl) {
      state.model.backdropUrl = lBg.getAttribute('src');
    }
    if (lEmu && lEmu.textContent.trim()) {
      state.status = translateLaunchStatus(lEmu.textContent, state.model.platName);
    }
    const hasErr = launchEl.classList.contains('err');
    if (hasErr) {
      clearTimers();
      state.error = true;
      state.phase = 'error';
      state.pct = 100;
      if (!playedErrorSound) { playedErrorSound = true; motionSound('playLaunchError'); }
      if (lNote && lNote.textContent.trim()) state.note = translateLaunchStatus(lNote.textContent, state.model.platName);
      if (lCmd && lCmd.textContent.trim()) state.cmd = lCmd.textContent.trim();
    } else if (lNote && lNote.classList.contains('on') && lNote.textContent.trim()) {
      state.note = translateLaunchStatus(lNote.textContent, state.model.platName);
    }
    patchStage();
  }
  function bindUpstreamOnce() {
    if (bound || typeof document === 'undefined') return;
    bound = true;
    const api = root.boxshelf;
    if (api) {
      if (typeof api.onLaunchStatus === 'function') {
        api.onLaunchStatus(msg => {
          state.status = translateLaunchStatus(msg, state.model.platName);
          if (state.phase === 'prep') { state.phase = 'platform'; state.pct = Math.max(state.pct, 58); }
          patchStage();
        });
      }
      if (typeof api.onRunReady === 'function') {
        api.onRunReady(() => {
          clearTimers();
          state.phase = 'ready';
          state.pct = 100;
          state.status = state.disc ? t('Jogo em execução') : t('Tudo pronto, iniciando jogo...');
          if (!playedReadySound) { playedReadySound = true; motionSound('playLaunchReady'); }
          patchStage();
        });
      }
      if (typeof api.onWatchGaveUp === 'function') {
        api.onWatchGaveUp(() => {
          clearTimers();
          state.phase = 'external';
          state.pct = 100;
          state.status = t('Em execução via {via}.', { via: state.model.platName });
          state.note = t('Pressione B ou Esc se desejar voltar ao hub.');
          patchStage();
        });
      }
      if (typeof api.onExited === 'function') {
        api.onExited(info => {
          clearTimers();
          if (info && (info.code === -1 || info.quick)) {
            state.error = true;
            state.phase = 'error';
            state.pct = 100;
            if (!playedErrorSound) { playedErrorSound = true; motionSound('playLaunchError'); }
            state.status = translateLaunchStatus(info.error || t('O jogo fechou logo após iniciar.'), state.model.platName);
            state.note = t('Pressione B ou Esc para voltar.');
            patchStage();
          }
        });
      }
    }
    const launchEl = document.getElementById('launch');
    if (launchEl && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(records => {
        if (inRender) return;
        const fromUpstream = records.some(r => !stageEl || (r.target !== stageEl && !stageEl.contains(r.target)));
        if (fromUpstream) syncFromUpstreamDom();
      });
      observer.observe(launchEl, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true, characterData: true });
    }
  }
  // A tela de início vale nos dois modos (Desktop e Console): fkcl-launch-on liga só o visual dela;
  // fkc-console-theme continua sendo o tema Console inteiro.
  function setLaunchActive(on) {
    if (typeof document === 'undefined' || !document.body) return;
    document.body.classList.toggle('fkcl-launch-on', !!on);
    if (on) {
      mountStage();
      bindUpstreamOnce();
    }
  }
  function setThemeActive(on) {
    if (typeof document === 'undefined' || !document.body) return;
    document.body.classList.toggle('fkc-console-theme', !!on);
    if (on) setLaunchActive(true);
  }
  function begin(game, shelf, ctx) {
    // [FORK] abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md): a cena cobre a tela e costura no onRunReady.
    // Com o flag desligado play() devolve false e este palco é o de sempre.
    clearTimers();
    playedReadySound = false;
    playedErrorSound = false;
    const stats = (ctx && ctx.getGameStats && ctx.getGameStats()) || {};
    const m = buildLaunchModel(game, shelf, stats);
    if (!m.posterUrl && ctx && typeof ctx.getCoverUrl === 'function') {
      m.posterUrl = ctx.getCoverUrl(game) || '';
      if (!m.backdropUrl) m.backdropUrl = m.posterUrl;
    }
    state = {
      model: m,
      phase: 'prep',
      pct: 24,
      status: t('Preparando ambiente do jogo...'),
      note: '',
      cmd: '',
      error: false
    };
    // D1: begin liga só a tela de início; o tema Console inteiro (fkc-console-theme) é do modo, não da sessão
    setLaunchActive(true);
    state.disc = !!root.FORK_BOOT_ANIM?.play(game, shelf, null, false, null, stageEl);
    if (state.disc) state.status = t('Preparando o jogo...');
    patchStage();
    triggerEntrance(false);
    motionSound('playLaunchStart');
    timers.push(setTimeout(() => {
      if (state.error || state.phase !== 'prep') return;
      state.phase = 'platform';
      state.pct = 62;
      state.status = state.disc
        ? (emulator ? t('Abrindo {nome}...', { nome: emulator }) : t('Abrindo o emulador...'))
        : `Acionando ${m.platName}...`;
      patchStage();
    }, 420));
    timers.push(setTimeout(() => {
      if (state.error || (state.phase !== 'prep' && state.phase !== 'platform')) return;
      state.phase = 'window';
      state.pct = 86;
      state.status = state.disc ? t('Iniciando jogo...') : t('Aguardando janela do jogo assumir a tela...');
      patchStage();
    }, 1450));
  }
  // DESKTOP-LANCAMENTO D6: a pessoa voltou ao Orbitals com o jogo aberto; o overlay sai sem encerrar a sessão (sem end)
  function hide() {
    clearTimers();
    if (stageEl) stageEl.classList.remove('is-entered');
  }
  function renderPreview(opts) {
    const o = opts || {};
    clearTimers();
    playedReadySound = true;
    playedErrorSound = true;
    state = {
      model: buildLaunchModel(o.game, o.shelf, o.stats),
      phase: o.phase || 'window',
      pct: o.pct != null ? o.pct : 74,
      status: o.status || t('Acionando Steam e preparando tela cheia...'),
      note: o.note || '',
      cmd: o.cmd || '',
      error: !!o.error
    };
    setLaunchActive(true);
    patchStage();
    triggerEntrance(true);
  }
  const api = {
    setThemeActive,
    setLaunchActive,
    hide,
    begin,
    renderPreview,
    translateLaunchStatus,
    computeStepState,
    buildLaunchModel
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_LAUNCH = api;
})(typeof window !== 'undefined' ? window : globalThis);
