'use strict';
// [FORK] Layouts, ferramentas, seletor, modais e navegação por controle e teclado

window.FORK_HUB = (() => {
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : (p ? String(k).replace(/\{(\w+)\}/g, (m, x) => (p[x] != null ? p[x] : m)) : k);
  const LAYOUTS = [
    {
      id: 'recomp-hub',
      badge: 'Desktop',
      name: () => t('Menu lateral'),
      desc: () => t('Menu lateral limpo com Início, Plataformas, Capturas, Atividade, Loja, Notícias e Configurações (com Memory Card integrado).')
    },
    {
      id: 'shelf3d',
      badge: 'Extra',
      name: () => t('Prateleira 3D'),
      desc: () => t('Prateleira 3D de caixas físicas, com Museu e inspeção de manuais.')
    }
  ];

  const FOCUSABLE_SEL = 'button:not(:disabled), [data-lid], [data-plat], [data-game], [data-nidx], .rc-card, .fk-loc-card, input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)';

  let activeMode = 'shelf3d';
  // [FORK] tema: 'padrao' = Orbitals intocado; 'console' = casca Console sob demanda
  const THEMES = ['padrao', 'console'];
  let activeTheme = 'padrao';
  let consoleLoad = null;
  let themeSeq = 0; // só o último setTheme aplica a carga assíncrona
  const consoleHeld = { dir: '', since: 0, last: 0 };
  let switcherEl = null;
  let clockTimer = null;
  let padCooldownUntil = 0;
  let modalKeyShieldUntil = 0;
  let modalPtrShieldUntil = 0;
  let guideActive = false;
  let cache = {
    summary: null,
    platformStats: {},
    gameStats: {},
    platformMeta: {}
  };
  let padState = { h: 0, v: 0, hT: 0, vT: 0, btns: {} };
  let padRearm = true; // held buttons count as held next frame (pad())
  let hadPadAtRearm = false; // D2: modal opened with no pad yet
  const seenPads = new Set();
  const newlyConnectedPads = new Set();
  let lastPadT = -1e9;   // last time pad() ran: a gap means our button snapshot is stale
  let lastBusySentAt = 0;

  const padKeyOf = gp => String((gp && gp.index) || 0) + ':' + String((gp && gp.id) || '');
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('gamepadconnected', e => {
      const gp = e && e.gamepad;
      if (gp && !hadPadAtRearm) newlyConnectedPads.add(padKeyOf(gp));
    });
  }
  function hasConnectedPad() {
    if (seenPads.size > 0) return true;
    try {
      const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
      if (!list) return false;
      for (let i = 0; i < list.length; i++) if (list[i] && list[i].connected) return true;
    } catch { /* sem API de gamepad */ }
    return false;
  }
  function armPad() {
    padRearm = true;
    hadPadAtRearm = hasConnectedPad();
  }
  function touchUiBusy(now) {
    const t = now || performance.now();
    if (t - lastBusySentAt < 400) return;
    lastBusySentAt = t;
    try { if (window.boxshelf && typeof window.boxshelf.uiBusy === 'function') window.boxshelf.uiBusy(); }
    catch { /* ponte indisponível nos testes */ }
  }

  const hubEl = () => document.getElementById('forkHub');
  const bridge = () => window.BS_FORK_BRIDGE || null;
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;
  const isGuideBlocked = () => guideActive || !!(bridge() && bridge().isGuideBlocked && bridge().isGuideBlocked());

  function isEditableControl(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const t = String(el.type || 'text').toLowerCase();
      return t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'submit' && t !== 'reset';
    }
    return !!el.isContentEditable;
  }

  function syncPadState(gp, cooldownUntil) {
    if (gp) seenPads.add(padKeyOf(gp));
    if (gp && gp.buttons) {
      for (let i = 0; i < gp.buttons.length; i++) {
        padState.btns[i] = !!(gp.buttons[i] && gp.buttons[i].pressed);
      }
    }
    padState.h = 0;
    padState.v = 0;
    if (cooldownUntil) padCooldownUntil = Math.max(padCooldownUntil, cooldownUntil);
  }

  function setGuideActive(on) {
    guideActive = !!on;
    const now = performance.now();
    padState.h = 0;
    padState.v = 0;
    padCooldownUntil = Math.max(padCooldownUntil, now + (on ? 500 : 450));
    if (!on) {
      modalKeyShieldUntil = Math.max(modalKeyShieldUntil, now + 380);
      modalPtrShieldUntil = Math.max(modalPtrShieldUntil, now + 240);
    }
  }

  function getTopModal() {
    if (window.FORK_MODAL) return window.FORK_MODAL.top();
    const list = document.querySelectorAll('.fk-modal-backdrop');
    return list.length ? list[list.length - 1] : null;
  }

  function isOpen() {
    const el = hubEl();
    // com a escolha de build do jogo na tela, o hub (ainda visível por baixo) deixa o input para ela
    const hubOwns = !!(el && el.classList.contains('open')) && !buildPickerOn();
    return hubOwns
      || !!switcherEl
      || !!getTopModal();
  }

  // [FORK] Cobertura do Orbitals (TELAS-ANTIGAS-PLAN): fica por cima da estante 3D e da sala do upstream (z < 10) e
  // por baixo de #launch, .setup e .insert. Com o hub fechado no Console ou no Desktop, o que aparece atrás dessas
  // telas é o fundo do Orbitals. Só sai no tema Padrão com a Prateleira 3D, que é a própria estante.
  let coverReady = false; // até o init, fica ligada: a abertura nunca mostra o fundo antigo
  let wantTheme = '';     // tema pedido ao setTheme enquanto o Console ainda carrega
  function coverEl() {
    const found = document.getElementById('fkCover');
    if (found) return found;
    const app = document.getElementById('app');
    if (!app || typeof app.insertBefore !== 'function') return null;
    const c = document.createElement('div');
    c.id = 'fkCover';
    c.setAttribute('aria-hidden', 'true');
    const hub = hubEl();
    if (hub && hub.parentNode === app) app.insertBefore(c, hub);
    else app.appendChild(c);
    return c;
  }
  function coverOn() {
    if (!coverReady) return true;
    return (wantTheme || activeTheme) === 'console' || activeMode !== 'shelf3d';
  }
  function syncCover() {
    const c = coverEl();
    if (c) c.classList.toggle('off', !coverOn());
  }

  // [FORK] Abrir jogo: o hub fica na tela até a tela de abertura (#launch) aparecer e some junto com ela entrar.
  // Enquanto espera, o input fica travado; a escolha de build (Switch 2) recebe o input por cima do hub.
  const LAUNCH_POLL_MS = 50;
  const LAUNCH_WAIT_MS = 4000;   // sem tela de abertura nem escolha de build: o jogo não saiu, o hub volta
  const PICK_GRACE_MS = 300;     // a escolha de build fechou sem abrir o jogo (cancelada)
  const LATE_WATCH_MS = 60000;   // a tela de abertura que chega depois da volta ainda fecha o hub
  let launchHandoff = null;
  let launchLateUntil = 0;
  let launchObserver = null;
  function appEl() { return document.getElementById('app'); }
  // só a escolha de build visível (a que sai fica 260 ms no DOM sem .on); a capa (coverpick) usa a mesma classe
  function buildPickerOn() { return !!document.querySelector('.buildpick.on:not(.coverpick)'); }
  function toastSig() {
    const el = document.getElementById('toast');
    return el && el.classList.contains('on') ? String(el.textContent || '') : '';
  }
  function launchScreenOn() { const a = appEl(); return !!(a && a.classList.contains('launching')); }
  function hubFadeMs() { // #launch: 240 ms no Console, 0,6 s no upstream; sem animação com movimento reduzido ou desempenho baixo
    const b = document.body && document.body.classList;
    if (b && (b.contains('reduce-motion') || b.contains('perf-low') || b.contains('perf-handheld'))) return 0;
    return activeTheme === 'console' ? 260 : 620;
  }
  function shieldInput(ms) {
    const now = performance.now();
    padCooldownUntil = Math.max(padCooldownUntil, now + ms);
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, now + ms);
  }
  function endLaunchHandoff() {
    if (launchHandoff && launchHandoff.timer) clearTimeout(launchHandoff.timer);
    launchHandoff = null;
    const el = hubEl();
    if (el) { el.classList.remove('fk-hub-handoff'); el.classList.remove('fk-hub-leaving'); }
  }
  function fadeHubIntoLaunch() {
    const el = hubEl();
    if (!el || !el.classList.contains('open')) { endLaunchHandoff(); return; }
    if (launchHandoff && launchHandoff.timer) clearTimeout(launchHandoff.timer);
    if (!launchHandoff) launchHandoff = { start: performance.now(), pickerSeen: false, pickerGoneAt: 0, timer: 0 };
    launchHandoff.fading = true;
    el.classList.add('fk-hub-handoff');
    el.classList.add('fk-hub-leaving');
    shieldInput(hubFadeMs() + 120);
    launchHandoff.timer = setTimeout(() => { launchLateUntil = 0; closeVisualOnly(); }, hubFadeMs());
  }
  function watchLateLaunch() {
    if (launchObserver || typeof MutationObserver !== 'function') return;
    const a = appEl();
    if (!a || typeof a.addEventListener !== 'function') return;
    launchObserver = new MutationObserver(() => {
      if (!launchLateUntil || performance.now() > launchLateUntil) {
        launchLateUntil = 0;
        if (launchObserver) { launchObserver.disconnect(); launchObserver = null; }
        return;
      }
      if (launchHandoff && launchHandoff.fading) return;
      const el = hubEl();
      if (launchScreenOn() && el && el.classList.contains('open')) fadeHubIntoLaunch();
    });
    try { launchObserver.observe(a, { attributes: true, attributeFilter: ['class'] }); }
    catch (e) { console.warn('[fork:hub] observador da tela de abertura:', e.message); launchObserver = null; }
  }
  function launchStep() {
    const h = launchHandoff;
    if (!h) return;
    h.timer = 0;
    h.steps = (h.steps || 0) + 1;
    const now = Math.max(performance.now(), h.start + h.steps * LAUNCH_POLL_MS); // relógio parado não prende o laço
    if (launchScreenOn()) { fadeHubIntoLaunch(); return; }
    if (buildPickerOn()) {
      h.pickerSeen = true;
      h.pickerGoneAt = 0;
    } else {
      shieldInput(LAUNCH_POLL_MS * 4); // nada na frente: o input não vai para a estante escondida
      if (h.pickerSeen && !h.pickerGoneAt) h.pickerGoneAt = now;
      const cancelled = h.pickerSeen && now - h.pickerGoneAt >= PICK_GRACE_MS;
      const neverStarted = !h.pickerSeen && now - h.start >= LAUNCH_WAIT_MS;
      const refused = !h.pickerSeen && toastSig() !== h.toast && toastSig() !== ''; // ex.: .nup sem build, aviso do upstream
      if (cancelled || neverStarted || refused) { restoreHubAfterLaunch(); return; }
    }
    h.timer = setTimeout(launchStep, LAUNCH_POLL_MS);
  }
  // o jogo não saiu (cancelado, recusado, demorou): o hub volta, e a tela de abertura que chegar depois ainda o fecha
  function restoreHubAfterLaunch() {
    const late = launchLateUntil;
    onReturnFromGameOrPanel();
    launchLateUntil = late;
  }
  function closeHubForLaunch() {
    const el = hubEl();
    if (!el || !el.classList.contains('open')) { closeVisualOnly(); return; }
    endLaunchHandoff();
    launchHandoff = { start: performance.now(), pickerSeen: false, pickerGoneAt: 0, timer: 0, fading: false, toast: toastSig() };
    launchLateUntil = launchHandoff.start + LATE_WATCH_MS;
    el.classList.add('fk-hub-handoff');
    shieldInput(LAUNCH_POLL_MS * 4);
    watchLateLaunch();
    launchHandoff.timer = setTimeout(launchStep, 0);
  }

  // Foco espacial (modais e Recomp Hub)

  function getFocusable(container) {
    if (!container) return [];
    const nodes = [...container.querySelectorAll(FOCUSABLE_SEL)];
    return nodes.filter(el => {
      if (el.offsetParent === null) return false;
      if (el.closest && el.closest('.fk-loc-card-overlay')) return false;
      if (el.matches && el.matches('[data-atab], [data-dl-tab]') && el.closest('.fkc')) return false; // no Console, aba só troca por LT/RT ou clique
      const r = el.getBoundingClientRect();
      return r.width > 4 && r.height > 4;
    });
  }

  function setPadFocus(container, el) {
    if (!container || !el) return;
    container.querySelectorAll('.fk-pad-focus').forEach(n => n.classList.remove('fk-pad-focus'));
    el.classList.add('fk-pad-focus');
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: document.body.classList.contains('reduce-motion') ? 'auto' : 'smooth' });
    } catch { /* element left the DOM */ }
  }

  function ensureInitialFocus(container) {
    if (!container) return null;
    const existing = container.querySelector('.fk-pad-focus');
    if (existing && existing.offsetParent !== null) return existing;
    const items = getFocusable(container);
    if (!items.length) return null;
    const preferred =
      container.querySelector('.fk-layout-opt.active') ||
      container.querySelector('.fk-modal-body .fk-btn.primary') ||
      container.querySelector('.fk-modal-body button:not(:disabled)') ||
      container.querySelector('.rc-cta-primary') ||
      items[0];
    const target = items.includes(preferred) ? preferred : items[0];
    setPadFocus(container, target);
    return target;
  }

  function moveFocusIn(container, dir) {
    const items = getFocusable(container);
    if (!items.length) return false;
    let cur = container.querySelector('.fk-pad-focus');
    if (!cur || !items.includes(cur)) {
      ensureInitialFocus(container);
      return true;
    }

    const cr = cur.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;

    let best = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.top + r.height / 2;
      const dx = ex - cx;
      const dy = ey - cy;

      let primary = 0;
      let perp = 0;
      if (dir === 'right') { if (dx <= 6) continue; primary = dx; perp = Math.abs(dy); }
      else if (dir === 'left') { if (dx >= -6) continue; primary = -dx; perp = Math.abs(dy); }
      else if (dir === 'down') { if (dy <= 6) continue; primary = dy; perp = Math.abs(dx); }
      else if (dir === 'up') { if (dy >= -6) continue; primary = -dy; perp = Math.abs(dx); }

      const score = primary + perp * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (!best) {
      const idx = items.indexOf(cur);
      const step = (dir === 'right' || dir === 'down') ? 1 : -1;
      const nextIdx = idx + step;
      if (nextIdx >= 0 && nextIdx < items.length) best = items[nextIdx];
    }

    if (best && best !== cur) {
      setPadFocus(container, best);
      return true;
    }
    return false;
  }

  function activateFocused(container) {
    const cur = ensureInitialFocus(container);
    if (!cur) return false;
    if (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA' || cur.tagName === 'SELECT') {
      cur.focus();
      if (cur.type === 'checkbox') cur.click();
    } else {
      cur.click();
    }
    return true;
  }

  function scrollModalBy(modal, dy) {
    if (!modal || !dy) return;
    const body = modal.querySelector('.fk-modal-body');
    if (body) body.scrollTop += dy;
  }

  function closeModal(backdrop) {
    if (!backdrop) return;
    const now = performance.now();
    padCooldownUntil = Math.max(padCooldownUntil, now + 360);
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, now + 340);
    modalPtrShieldUntil = Math.max(modalPtrShieldUntil, now + 200);
    padState.h = 0;
    padState.v = 0;
    if (document.activeElement && backdrop.contains(document.activeElement) && document.activeElement.blur) {
      try { document.activeElement.blur(); } catch { /* nothing focused */ }
    }
    if (backdrop === switcherEl) {
      closeLayoutSwitcher();
    } else if (typeof backdrop._fkClose === 'function') {
      backdrop._fkClose();
    } else {
      backdrop.remove();
    }
    bridge() && bridge().playSfx && bridge().playSfx('back');
  }

  // Todo fechamento de modal arma o escudo de input e tira o foco velho
  function installModalIsolation() {
    if (!document.body || installModalIsolation._done) return;
    installModalIsolation._done = true;
    const mo = new MutationObserver(muts => {
      let addedModal = null;
      let removedModal = false;
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n && n.nodeType === 1 && n.classList && n.classList.contains('fk-modal-backdrop')) addedModal = n;
        }
        for (const n of m.removedNodes) {
          if (n && n.nodeType === 1 && n.classList && n.classList.contains('fk-modal-backdrop')) removedModal = true;
        }
      }
      const now = performance.now();
      if (addedModal || removedModal) {
        if (window.FORK_MODAL) window.FORK_MODAL.syncInert();
        armPad();
      }
      if (addedModal) {
        if (document.activeElement && !addedModal.contains(document.activeElement) && document.activeElement.blur) {
          try { document.activeElement.blur(); } catch { /* nothing focused */ }
        }
        padCooldownUntil = Math.max(padCooldownUntil, now + 240);
        padState.h = 0;
        padState.v = 0;
        ensureInitialFocus(addedModal);
      }
      if (removedModal) {
        if (document.activeElement && (!document.body.contains(document.activeElement) || document.activeElement.tagName === 'BUTTON') && document.activeElement.blur) {
          try { document.activeElement.blur(); } catch { /* nothing focused */ }
        }
        padCooldownUntil = Math.max(padCooldownUntil, now + 360);
        modalKeyShieldUntil = Math.max(modalKeyShieldUntil, now + 340);
        modalPtrShieldUntil = Math.max(modalPtrShieldUntil, now + 200);
        padState.h = 0;
        padState.v = 0;
        const nextTop = getTopModal();
        if (nextTop) ensureInitialFocus(nextTop);
      }
    });
    mo.observe(document.body, { childList: true });
  }
  if (document.body) installModalIsolation();
  else document.addEventListener('DOMContentLoaded', installModalIsolation, { once: true });

  // Guia ou modal aberto: rolagem e ponteiro não vazam para a tela de baixo
  document.addEventListener('wheel', e => {
    if (isGuideBlocked()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const top = getTopModal();
    if (!top) return;
    if (!top.contains(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const scrollable = e.target.closest && e.target.closest('.fk-modal-body, .fk-session-list');
    if (!scrollable) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { passive: false, capture: true });

  for (const ev of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu']) {
    document.addEventListener(ev, e => {
      if (isGuideBlocked() || performance.now() < modalPtrShieldUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const top = getTopModal();
      if (top && !top.contains(e.target)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  document.addEventListener('keyup', e => {
    if (isGuideBlocked() || performance.now() < modalKeyShieldUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const top = getTopModal();
    if (top) {
      const typing = isEditableControl(document.activeElement) && top.contains(document.activeElement);
      if (!typing && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  }, true);

  // Dados e contexto compartilhado

  async function refreshData() {
    const api = forkApi();
    if (!api) return;
    invalidateSplitPlatforms(); // a fresh read of the library (game edits keep the same list length)
    try {
      const [sum, pStats, gStats, pMeta] = await Promise.all([
        api.activitySummary(),
        api.activityByPlatform(),
        api.activityAllGames(),
        api.platformMetaGet()
      ]);
      cache.summary = sum || null;
      cache.gameStats = gStats || {};
      cache.platformStats = withStoreStats(pStats || {}, cache.gameStats);
      cache.platformMeta = (pMeta && pMeta.meta) || {};
    } catch (e) {
      console.warn('[fork:hub] activity refresh failed:', e);
    }
    if (activeMode !== 'shelf3d') renderActive();
  }

  // Horas por biblioteca, somadas das sessões. Cada jogo conta uma vez só: na estante em que ele está; se já saiu da
  // biblioteca, na loja ou no sistema da sessão. A sessão de PC é gravada como 'pc', por isso a loja vem do jogo.
  function withStoreStats(byPlatform, gameStats) {
    const shelves = buildSplitPlatforms().filter(b => b && b.id !== 'home' && !b.isVirtualAll);
    const home = new Map(), out = { ...byPlatform }, sums = {};
    const blank = id => ({ systemId: id, totalSec: 0, yearSec: 0, sessions: 0, gamesPlayed: 0, lastMs: 0, mostPlayed: null });
    for (const b of shelves) {
      sums[b.id] = blank(b.id);
      for (const g of b.games || []) if (g && !home.has(g.id)) home.set(g.id, b.id);
    }
    const all = blank('all');
    const add = (p, id, st) => {
      p.totalSec += st.totalSec || 0;
      p.yearSec += st.yearSec || 0;
      p.sessions += st.sessions || 0;
      p.lastMs = Math.max(p.lastMs, st.lastMs || 0);
      p.gamesPlayed++;
      if (!p.mostPlayed || (st.totalSec || 0) > p.mostPlayed.totalSec) p.mostPlayed = { id, systemId: p.systemId, title: st.title || '', totalSec: st.totalSec || 0, sessions: st.sessions || 0, lastMs: st.lastMs || 0 };
    };
    for (const id of Object.keys(gameStats || {})) {
      const st = gameStats[id];
      if (!st) continue;
      add(all, id, st);
      const gone = st.systemId === 'pc' ? (/^(steam|epic|gog|ubisoft|ea|battlenet|local)[-:]/.exec(id) || [])[1] : st.systemId;
      const p = sums[home.get(id) || gone];
      if (p) add(p, id, st);
    }
    return Object.assign(out, sums, { all });
  }

  // [perf] Roda a cada passo do D-pad: memoriza até as prateleiras mudarem
  let splitMemo = null;
  function shelvesSignature(raw) {
    const refs = [raw];
    let key = '';
    for (const sh of raw) {
      if (!sh) continue;
      refs.push(sh, sh.games);
      key += `${sh.id}:${Array.isArray(sh.games) ? sh.games.length : -1}|`;
    }
    return { refs, key };
  }
  function sameSignature(a, b) {
    if (!a || a.key !== b.key || a.refs.length !== b.refs.length) return false;
    for (let i = 0; i < a.refs.length; i++) if (a.refs[i] !== b.refs[i]) return false;
    return true;
  }
  function invalidateSplitPlatforms() { splitMemo = null; }
  // [FORK] IMPORTAR-LOJAS-PLAN D1: não instalados da Steam; regras em util/lojas-rules.js
  let lojasNI = null, lojasKey = null, lojasSt = null, lojasOwn = null, lojasOwnKey = null;
  const LR = () => window.FORK_LOJAS_RULES;
  function lojasChanged() { invalidateSplitPlatforms(); renderActive(); }
  function setLojasNI(st) {
    const n = st && st.notInstalled, k = Array.isArray(n) ? n.map(g => g.gameId).join() : null;
    if (k === null || k === lojasKey) return;
    lojasNI = n; lojasKey = k;
    if (LR()) lojasChanged();
  }
  // Epic e GOG (main/fork/lojas-contas.js): tudo o que a conta tem; a mesclagem tira o que já está instalado
  function setLojasContas(st) {
    const o = st && st.owned, k = o ? Object.keys(o).map(s => s + ':' + o[s].map(g => g.gameId).join()).join('|') : null;
    if (k === null || k === lojasOwnKey) return;
    lojasOwn = o; lojasOwnKey = k;
    if (LR()) lojasChanged();
  }
  function lojas() {
    if (!lojasSt && LR()) {
      lojasSt = LR().createStore(forkApi(), lojasChanged);
      if (lojasKey === null && forkApi().steamDownloadsState) forkApi().steamDownloadsState().then(setLojasNI, () => {});
      if (lojasOwnKey === null && forkApi().lojasState) forkApi().lojasState().then(setLojasContas, e => console.warn('[fork:lojas] contas não lidas:', e.message));
    }
    return lojasSt;
  }
  const lojasDo = (m, a, b) => { const st = lojas(); return st ? st[m](a, b) : null; };
  const installGame = g => pickStore(g, async c => {
    const r = LR() ? await LR().installGame(forkApi(), c ? c.game : g) : null;
    if (r && r.code) { // a loja não abriu: diz por quê
      if (!window.FORK_LOJAS_CONTAS) await loadScriptOnce('fork/util/lojas-contas.js', lcRef);
      if (bridge() && bridge().toast) bridge().toast(window.FORK_LOJAS_CONTAS.falha(r.code, LR().STORE_NAMES[r.store] || ''));
    }
    return r;
  });
  // [FORK] D9: mesmo jogo em duas lojas (util/mesmo-jogo.js)
  const MJ = () => window.FORK_MESMO_JOGO;
  const storeGroups = () => { buildSplitPlatforms(); return splitMemo.groups; };
  const gameStores = g => (g && storeGroups().get(g.id)) || null;
  // Só uma cópia, ou só uma instalada: then(cópia ou null) na hora. Várias: pergunta a loja antes; desistir não faz nada.
  function pickStore(game, then) {
    const c = MJ() ? MJ().choose(storeGroups(), game) : { go: null };
    if (!c.ask || !window.FORK_CONFIRM) return then(c.go || null);
    return window.FORK_CONFIRM.pick({
      title: c.install ? t('Instalar por qual loja?') : t('Jogar por qual loja?'), item: game.title,
      options: c.ask.map(x => ({ id: x.id, label: x.name }))
    }).then(id => { const x = c.ask.find(y => y.id === id); return x ? then(x) : null; });
  }
  function buildSplitPlatforms(full) {
    const raw = (bridge() && bridge().getShelves ? bridge().getShelves() : []) || [];
    const sig = shelvesSignature(raw);
    // a cópia principal de um jogo repetido depende de qual foi jogada por último: horas novas refazem a lista
    if (!splitMemo || !sameSignature(splitMemo.sig, sig) || splitMemo.mj !== !!MJ() || (splitMemo.groups.size && splitMemo.stats !== cache.gameStats)) {
      const { out: all, groups } = buildSplitPlatformsFrom(raw);
      lojasDo('scan', all);
      splitMemo = { sig, groups, mj: !!MJ(), stats: cache.gameStats, all, out: LR() ? LR().installedView(all) : all };
    }
    return full ? splitMemo.all : splitMemo.out;
  }
  function buildSplitPlatformsFrom(raw) {
    let out = [];
    const STORE_DEF = {
      steam: { id: 'steam', name: 'Steam' },
      epic: { id: 'epic', name: 'Epic Games' },
      gog: { id: 'gog', name: 'GOG Galaxy' },
      ubisoft: { id: 'ubisoft', name: 'Ubisoft Connect' },
      ea: { id: 'ea', name: 'EA App' },
      xbox: { id: 'xboxpc', name: 'Xbox / Game Pass' },
      battlenet: { id: 'battlenet', name: 'Battle.net' }
    };

    for (const sh of raw) {
      if (!sh || sh.id === 'home' || !Array.isArray(sh.games) || !sh.games.length) continue;
      if (sh.id === 'pc') {
        const buckets = new Map();
        for (const g of sh.games) {
          if (!g || g.kind === 'random') continue;
          const src = String(g.source || 'steam').toLowerCase();
          const def = STORE_DEF[src] || { id: 'steam', name: 'Steam' };
          if (!buckets.has(def.id)) {
            buckets.set(def.id, { id: def.id, kind: 'steam', name: def.name, games: [], _realShelf: sh });
          }
          buckets.get(def.id).games.push(g);
        }
        const order = ['steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'battlenet'];
        for (const k of order) {
          const b = buckets.get(k);
          if (b && b.games.length) out.push(b);
        }
        for (const [k, b] of buckets.entries()) {
          if (!order.includes(k) && b.games.length) out.push(b);
        }
      } else {
        out.push(sh);
      }
    }

    if (lojasNI && LR()) out = LR().mergeNotInstalled(out, lojasNI);
    if (lojasOwn && LR()) out = LR().mergeOwned(out, lojasOwn);
    const gs = cache.gameStats || {};
    const groups = MJ() ? MJ().groupStores(out, id => (gs[id] || {}).lastMs) : new Map();
    let allGames = [];
    const seenIds = new Set();
    for (const p of out) {
      const realShelf = p._realShelf || p;
      for (const g of p.games || []) {
        if (!g || g.kind === 'random' || seenIds.has(g.id)) continue;
        seenIds.add(g.id);
        // Invólucro do original: arte e título seguem vivos, sem capa velha na memória
        const w = Object.create(g);
        w._realShelf = realShelf;
        w._platId = p.id;
        w._platName = p.name || realShelf.name || p.id.toUpperCase();
        allGames.push(w);
      }
    }

    if (groups.size) allGames = MJ().oneCard(allGames, groups);
    if (allGames.length) {
      out.unshift({
        id: 'all',
        kind: 'all',
        name: t('Toda a Biblioteca'),
        games: allGames,
        isVirtualAll: true
      });
    }

    return { out, groups };
  }

  function openTool(toolId, opts = {}) {
    // [FORK] Tema Console: cada ferramenta abre a tela Console dela
    const con = window.FORK_CONSOLE;
    if (con && typeof con.isMounted === 'function' && con.isMounted() && !(opts && opts.gameId)) {
      if (toolId === 'captures' || toolId === 'activity') { con.openProfile(toolId); return; }
      if (toolId === 'store' && typeof con.openStore === 'function') { con.openStore(opts && opts.tab); return; }
      if (toolId === 'news' && typeof con.openNews === 'function') { con.openNews(); return; }
    }
    if (toolId === 'achievements' && window.FORK_ACHIEVEMENTS) { if (opts.gameId) window.FORK_ACHIEVEMENTS.openGame(opts.gameId); else if (activeMode === 'platform-hub') window.FORK_LAYOUT_PLATFORM_HUB.setMod('achievements'); else if (activeMode === 'recomp-hub') window.FORK_LAYOUT_RECOMP_HUB.setTab('achievements'); return; }
    const hubVisible = !!(hubEl() && hubEl().classList.contains('open'));
    if (toolId === 'activity') {
      if (activeMode === 'platform-hub' && hubVisible && window.FORK_LAYOUT_PLATFORM_HUB) {
        window.FORK_LAYOUT_PLATFORM_HUB.setMod('activity');
      } else if (activeMode === 'recomp-hub' && hubVisible && window.FORK_LAYOUT_RECOMP_HUB) {
        window.FORK_LAYOUT_RECOMP_HUB.setTab('activity');
      } else if (window.FORK_ACTIVITY) {
        window.FORK_ACTIVITY.open(opts);
      }
      return;
    }
    if (toolId === 'store') {
      if (activeMode === 'platform-hub' && hubVisible && window.FORK_LAYOUT_PLATFORM_HUB) {
        window.FORK_LAYOUT_PLATFORM_HUB.setMod('store', opts && opts.tab);
      } else if (activeMode === 'recomp-hub' && hubVisible && window.FORK_LAYOUT_RECOMP_HUB) {
        window.FORK_LAYOUT_RECOMP_HUB.setTab('store', opts && opts.tab);
      } else if (window.FORK_STORE && window.FORK_STORE.openModal) {
        window.FORK_STORE.openModal(opts && opts.tab);
      }
      return;
    }
    if (toolId === 'news') {
      if (activeMode === 'platform-hub' && hubVisible && window.FORK_LAYOUT_PLATFORM_HUB) {
        window.FORK_LAYOUT_PLATFORM_HUB.setMod('news');
      } else if (activeMode === 'recomp-hub' && hubVisible && window.FORK_LAYOUT_RECOMP_HUB) {
        window.FORK_LAYOUT_RECOMP_HUB.setTab('news');
      } else if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.openNewsModal) {
        window.FORK_LAYOUT_RECOMP_HUB.openNewsModal(makeContext());
      }
      return;
    }
    if (toolId === 'saves' || toolId === 'memcard') {
      if (bridge()) {
        closeVisualOnly();
        bridge().openSettings({ page: 'memcard' });
      } else if (window.FORK_MEMORY_CARD && window.FORK_MEMORY_CARD.openModal) {
        window.FORK_MEMORY_CARD.openModal();
      }
      return;
    }
    if (toolId === 'library' || toolId === 'all') {
      if (activeMode === 'recomp-hub' && window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.setTab) {
        if (!hubVisible) onReturnFromGameOrPanel();
        window.FORK_LAYOUT_RECOMP_HUB.setTab('library', 'all');
      } else if (activeMode === 'platform-hub' && window.FORK_LAYOUT_PLATFORM_HUB && window.FORK_LAYOUT_PLATFORM_HUB.openPlatform) {
        if (!hubVisible) onReturnFromGameOrPanel();
        window.FORK_LAYOUT_PLATFORM_HUB.openPlatform('all');
      } else if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) {
        window.FORK_LOCAL_LIB.openModal('library');
      }
      return;
    }
    if (toolId === 'captures') {
      if (activeMode === 'platform-hub' && hubVisible && window.FORK_LAYOUT_PLATFORM_HUB) {
        window.FORK_LAYOUT_PLATFORM_HUB.setMod('captures');
      } else if (activeMode === 'recomp-hub' && hubVisible && window.FORK_LAYOUT_RECOMP_HUB) {
        window.FORK_LAYOUT_RECOMP_HUB.setTab('captures');
      } else if (window.FORK_CAPTURES && window.FORK_CAPTURES.openModal) {
        window.FORK_CAPTURES.openModal();
      }
      return;
    }
    if (toolId === 'library-scan') { // [FORK] VARREDURA-BIBLIOTECA D2: andamento, resultado e histórico
      loadLibraryScan().then(m => m && m.open(opts || {}));
      return;
    }
    if (toolId === 'local-logs') {
      // [FORK] JOGOS-LOCAIS-SAUDE D8: aviso de jogos que saíram de emuladores/Steam abre os Logs da biblioteca
      if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('history');
      return;
    }
    if (toolId === 'steam-downloads') { // [FORK] aviso de atualização (Steam, recomp ou fan game) leva à aba Downloads
      if (window.FORK_CONSOLE_GAME && window.FORK_CONSOLE_GAME.close) window.FORK_CONSOLE_GAME.close(true);
      if (window.FORK_STEAM_DOWNLOADS) window.FORK_STEAM_DOWNLOADS.openPage({ tab: 'queue' });
      return;
    }
    if (toolId === 'fan-games') { // [FORK] docs/FAN-GAMES-PLAN.md D1: quais jogos mover; o visual é o da janela do escaneamento
      injectCssOnce('fork/library/library-scan.css');
      window.FORK_FAN_GAMES.open(opts || {});
      return;
    }
    if (toolId === 'local-fix') {
      // [FORK] JOGOS-LOCAIS-SAUDE D7: o aviso "jogos precisam de atenção" abre direto na lista de correções
      if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('repair');
      return;
    }
    if (toolId === 'local' || toolId === 'local-scan') {
      if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) {
        // [FORK] 'local-scan' (aviso de jogos novos): abre na lista já varrida
        window.FORK_LOCAL_LIB.openModal(toolId === 'local-scan' ? 'scan' : ((opts && opts.tab) || 'scan'), { autoScan: toolId === 'local-scan' });
      }
      return;
    }
    if (toolId === 'layouts') {
      openLayoutSwitcher();
      return;
    }
    if (toolId === 'settings') {
      if (bridge()) {
        closeVisualOnly();
        bridge().openSettings(opts);
      }
    }
  }

  const libScanRef = {};
  function loadLibraryScan() {
    injectCssOnce('fork/library/library-scan.css');
    return loadScriptOnce('fork/library/library-scan.js', libScanRef).then(() => window.FORK_LIBRARY_SCAN)
      .catch(e => { console.warn('[fork:library-scan] não carregou:', e && e.message); return null; });
  }
  // Varrer agora (D4): começa e deixa o aviso pequeno contar; pedida de novo no meio, abre a janela
  let scanAsked = false;
  function scanLibrary() {
    if (scanAsked) { openTool('library-scan'); return Promise.resolve(); }
    scanAsked = true;
    return loadLibraryScan().then(m => m && m.start()).finally(() => { scanAsked = false; });
  }

  function openGuide() {
    if (bridge() && bridge().openGuide) bridge().openGuide();
  }

  // [FORK] Aviso de BIOS ausente antes de abrir um jogo de console (evita entrar na abertura 3D para o emulador falhar)
  const biosCache = new Map();
  const biosIgnored = new Set();
  const BIOS_WAIT_MS = 3000; // emulador num HD ocupado: o jogo não espera a conferência, abre sem ela
  let biosAsking = false;
  async function checkMissingBios(game, shelf, proceed) {
    if (!game || game.kind !== 'rom' || !shelf || !shelf.id || biosIgnored.has(shelf.id)) { proceed(); return; }
    const bs = window.boxshelf;
    if (!bs || typeof bs.emuSetupStatus !== 'function') { proceed(); return; }
    let info = biosCache.get(shelf.id);
    if (info === undefined) {
      if (biosAsking) return; // segundo toque em Jogar enquanto confere: um jogo só
      biosAsking = true;
      let timer, unanswered = false;
      try {
        const st = await Promise.race([bs.emuSetupStatus(shelf.id), new Promise(r => { timer = setTimeout(() => r({ unanswered: true }), BIOS_WAIT_MS); })]);
        unanswered = !!(st && st.unanswered);
        const b = st && st.supported && st.bios;
        info = b ? { ok: !!b.ok, need: b.need, emu: st.name || '' } : { ok: true };
      } catch (e) {
        console.warn('[fork:bios] status:', e && e.message);
        info = { ok: true };
      } finally { clearTimeout(timer); biosAsking = false; }
      if (!unanswered) biosCache.set(shelf.id, info); // sem resposta não é "está tudo certo": confere de novo na próxima
    }
    if (!info || info.ok || info.need === 'opt' || !window.FORK_MODAL) { proceed(); return; }
    const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    const emuName = info.emu || shelf.emulatorName || t('O emulador');
    const platLabel = shelf.name || shelf.title || String(shelf.id).toUpperCase();
    const modal = window.FORK_MODAL.open({
      className: 'fk-bios-modal',
      ariaLabel: t('BIOS ausente para {emu}', { emu: emuName }),
      html: `<div class="fk-modal-card" style="max-width:540px">
        <div class="fk-mc-eyebrow">${esc(platLabel)}</div>
        <h2 style="margin:6px 0 10px">${esc(t('{emu} precisa de uma BIOS', { emu: emuName }))}</h2>
        <p style="margin:0 0 18px;opacity:.85;line-height:1.45">${esc(t('Jogos de {plat} não iniciam sem o arquivo de BIOS do seu console. Abra a pasta de BIOS ou as configurações do emulador para instalar.', { plat: platLabel }))}</p>
        <div class="fk-modal-actions" style="display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end">
          <button type="button" class="fk-btn" data-bios-act="anyway">${esc(t('Jogar mesmo assim'))}</button>
          <button type="button" class="fk-btn" data-bios-act="setup">${esc(t('Configurar emulador'))}</button>
          <button type="button" class="fk-btn primary" data-bios-act="folder">${esc(t('Abrir pasta da BIOS'))}</button>
        </div>
      </div>`
    });
    modal.querySelector('[data-bios-act="folder"]').addEventListener('click', () => {
      biosCache.delete(shelf.id);
      if (bs.openBiosFolder) bs.openBiosFolder(shelf.id).catch(e => console.warn('[fork:bios] openBiosFolder:', e && e.message));
      modal._fkClose();
    });
    modal.querySelector('[data-bios-act="setup"]').addEventListener('click', () => {
      biosCache.delete(shelf.id);
      modal._fkClose();
      if (bridge() && bridge().openSettings) bridge().openSettings({ page: shelf.id });
    });
    modal.querySelector('[data-bios-act="anyway"]').addEventListener('click', () => {
      biosIgnored.add(shelf.id);
      modal._fkClose();
      proceed();
    });
  }

  function launchById(gameId) {
    if (!gameId || !bridge() || !bridge().getShelves) return;
    for (const sh of bridge().getShelves() || []) {
      if (!sh || sh.id === 'home') continue;
      const g = (sh.games || []).find(x => x && x.id === gameId);
      if (g) {
        // Jogos Locais (JOGOS-LOCAIS-SAUDE D3): o atalho "play:" também confere o .exe antes
        const LL = window.FORK_LOCAL_LIB;
        if (blockRelaunch(g)) return; // D6: o jogo já está em sessão
        if (g.source === 'local' && LL && LL.guardLaunch && !LL.consumePass(g.id)) { LL.guardLaunch(g, () => launchById(gameId)); return; }
        checkMissingBios(g, sh, () => {
          closeHubForLaunch();
          bridge().launchGame(g, sh);
        });
        return;
      }
    }
  }

  // [FORK] No Modo Desktop o jogo abre na página nova; a ponte e o upstream perguntam aqui (routeDetails)
  // antes de abrir o Details. A reserva chama o Details com o desvio ligado, para não voltar ao roteamento.
  let upstreamDetailsBypass = false;
  function desktopOwnsDetails() {
    return activeTheme !== 'console' && !!(window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.openGame);
  }
  function upstreamDetails(game, shelf) {
    if (!bridge()) return;
    closeVisualOnly();
    upstreamDetailsBypass = true;
    try { bridge().openDetails(game, shelf); } finally { upstreamDetailsBypass = false; }
  }

  function makeContext() {
    return {
      getShelves: () => (bridge() && bridge().getShelves ? bridge().getShelves() : []),
      getStorePlatforms: () => buildSplitPlatforms(),
      getStorePlatformsFull: () => buildSplitPlatforms(true),
      installGame,
      pickStore,
      getGameStores: gameStores,
      oneCard: (list, gameOf) => (MJ() ? MJ().oneCard(list, storeGroups(), gameOf) : list),
      // a cópia instalada, quando a que foi aberta não está no disco
      installedCopy: g => { const l = g && g.installed === false && gameStores(g); return (l && l[0].installed && l[0]) || null; },
      getShowNotInstalled: id => !!lojasDo('getShow', id),
      setShowNotInstalled: (id, on) => lojasDo('setShow', id, on),
      isNewGame: g => !!lojasDo('isNew', g),
      markGameOpened: g => lojasDo('markOpened', g),
      getConfig: () => (bridge() && bridge().getConfig ? bridge().getConfig() : null),
      getCoverUrl: g => (bridge() && bridge().getCoverUrl ? bridge().getCoverUrl(g) : ''),
      getSummary: () => cache.summary,
      getPlatformStats: () => cache.platformStats,
      getGameStats: () => cache.gameStats,
      getPlatformMeta: () => cache.platformMeta,
      savePlatformMeta: async (systemId, patch) => {
        const api = forkApi();
        if (!api) return;
        const res = await api.platformMetaSave(systemId, patch);
        if (res && res.meta) cache.platformMeta = res.meta;
      },
      pickPlatformImage: async (systemId, slot) => {
        const api = forkApi();
        if (!api || !api.platformMetaPickImage) return false;
        const res = await api.platformMetaPickImage(systemId, slot);
        if (res && res.ok && res.meta) { cache.platformMeta = res.meta; return true; }
        return false;
      },
      clearPlatformImage: async (systemId, slot) => {
        const api = forkApi();
        if (!api || !api.platformMetaClearImage) return false;
        const res = await api.platformMetaClearImage(systemId, slot);
        if (res && res.ok && res.meta) { cache.platformMeta = res.meta; return true; }
        return false;
      },
      playSfx: name => bridge() && bridge().playSfx && bridge().playSfx(name),
      launchGame: (game, shelf, chosen, emu) => { // emu: { exe, nome } da setinha do Jogar
        const copies = chosen ? null : gameStores(game);
        if (copies && copies[0].installed) return pickStore(game, c => makeContext().launchGame(c.game, c.shelf, true));
        if (game && game.installed === false) return installGame(game);
        if (!bridge()) return;
        if (blockRelaunch(game)) return; // D6: o jogo já está em sessão
        // Jogos Locais (JOGOS-LOCAIS-SAUDE D3): confere o .exe antes; sumiu → oferece procurar em vez do erro
        const LL = window.FORK_LOCAL_LIB;
        if (game && game.source === 'local' && LL && LL.guardLaunch && !LL.consumePass(game.id)) {
          return LL.guardLaunch(game, () => makeContext().launchGame(game, shelf));
        }
        const proprio = (((bridge().getConfig && bridge().getConfig()) || {}).games || {})[game && game.id]; // emulador escolhido só para este jogo
        if (emu && (!emu.padrao || (proprio && proprio.emulator))) { closeHubForLaunch(); bridge().launchGame(game, shelf, emu); return; } // a conferência da BIOS é do emulador padrão
        checkMissingBios(game, shelf, () => {
          closeHubForLaunch();
          bridge().launchGame(game, shelf);
        });
      },
      openDetails: (game, shelf) => {
        if (!game) return;
        const own = makeContext().installedCopy(game);
        if (own) { game = own.game; shelf = own.shelf; }
        const realShelf = (game && game._realShelf) || (shelf && shelf._realShelf) || shelf;
        // Modo Desktop (D1, D11): jogo abre como página no menu lateral, sem gravar o layout
        if (activeTheme !== 'console' && window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.openGame) {
          bridge() && bridge().playSfx && bridge().playSfx('open');
          if (window.FORK_MODAL) window.FORK_MODAL.closeAll();
          // o menu lateral que recusa abrir (sem raiz, sem a página) também é falha: nunca fica sem nada na tela
          const openPage = () => {
            if (window.FORK_LAYOUT_RECOMP_HUB.openGame(game, realShelf) === false) throw new Error('o menu lateral recusou abrir o jogo');
          };
          loadDesktopGame().then(() => {
            if (activeTheme === 'console') return null; // trocou para o Console durante a carga
            if (activeMode === 'recomp-hub' && hubEl() && hubEl().classList.contains('open')) return openPage();
            // abre o jogo depois do único refreshData do setLayout
            return Promise.resolve(setLayout('recomp-hub', false)).then(() => {
              if (activeTheme === 'console') return;
              if (activeMode !== 'recomp-hub') throw new Error('o menu lateral não abriu');
              openPage();
            });
          }).catch(err => {
            console.error('[fork:desktop] a página nova do jogo não abriu; abrindo o Details antigo como último recurso:', err && err.message);
            upstreamDetails(game, realShelf);
          });
          return;
        }
        upstreamDetails(game, realShelf);
      },
      openSettings: opts => {
        if (activeTheme === 'console' && !(opts && (opts.forceUpstream || opts.page)) && window.FORK_CONSOLE_SETTINGS && window.FORK_CONSOLE_SETTINGS.open) {
          window.FORK_CONSOLE_SETTINGS.open(opts || {});
          return;
        }
        if (!bridge()) return;
        closeVisualOnly();
        bridge().openSettings(opts);
      },
      openMuseum: at => {
        if (!bridge() || !bridge().openMuseum) return;
        closeVisualOnly();
        bridge().openMuseum(at);
      },
      lib3dOn,
      setLayout: id => setLayout(id, true),
      toggleFavorite: gameId => bridge() && bridge().toggleFavorite && bridge().toggleFavorite(gameId),
      openGuide,
      openLayoutSwitcher,
      openTool,
      moveFocusIn
    };
  }

  function renderActive() {
    const el = hubEl();
    if (!el || !el.classList.contains('open')) return;
    if (activeTheme === 'console') {
      if (window.FORK_CONSOLE && !window.FORK_CONSOLE.isMounted()) window.FORK_CONSOLE.mount(el, makeContext());
      return;
    }
    if (window.FORK_DESKTOP_CSS) window.FORK_DESKTOP_CSS(); // CSS do Desktop repaginado sob demanda
    if (activeMode === 'platform-hub' && window.FORK_LAYOUT_PLATFORM_HUB) {
      if (window.FORK_LAYOUT_RECOMP_HUB) window.FORK_LAYOUT_RECOMP_HUB.unmount();
      window.FORK_LAYOUT_PLATFORM_HUB.mount(el, makeContext());
      return;
    }
    if (activeMode === 'recomp-hub' && window.FORK_LAYOUT_RECOMP_HUB) {
      if (window.FORK_LAYOUT_PLATFORM_HUB) window.FORK_LAYOUT_PLATFORM_HUB.unmount();
      window.FORK_LAYOUT_RECOMP_HUB.mount(el, makeContext());
    }
  }

  function closeVisualOnly() {
    endLaunchHandoff();
    const el = hubEl();
    if (el) el.classList.remove('open');
    if (window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted()) window.FORK_CONSOLE.unmount();
    if (window.FORK_LAYOUT_PLATFORM_HUB) window.FORK_LAYOUT_PLATFORM_HUB.unmount();
    if (window.FORK_LAYOUT_RECOMP_HUB) window.FORK_LAYOUT_RECOMP_HUB.unmount();
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  }

  function setLayout(id, persist = true) {
    if (id === 'platform-hub') id = 'recomp-hub'; // [FORK] o Hub no Topo saiu (dono, 30/11/2026): vira o menu lateral
    if (!LAYOUTS.some(l => l.id === id)) id = 'shelf3d';
    activeMode = id;
    syncCover();
    if (persist && bridge() && bridge().saveLayoutMode) {
      bridge().saveLayoutMode(id);
    }
    if ((wantTheme || activeTheme) === 'console') return; // o layout escolhido volta quando o tema Padrão voltar
    const el = hubEl();
    if (id === 'shelf3d') {
      closeVisualOnly();
      return;
    }
    if (el) {
      el.classList.add('open');
      el.setAttribute('aria-hidden', 'false');
    }
    const ready = refreshData().then(() => renderActive()); // [FORK] devolvida para quem precisa abrir algo no layout montado
    if (!clockTimer) {
      clockTimer = setInterval(() => {
        const c = el && el.querySelector('.fk-clock');
        if (c) c.textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      }, 15000);
    }
    return ready;
  }

  // Seletor de layout com prévia

  function previewMarkup(id) {
    if (id === 'platform-hub') {
      return `
        <div class="fk-lp fk-lp-plat" aria-hidden="true">
          <div class="fk-lp-hud">
            <span class="fk-lp-dot"></span>
            <span class="fk-lp-bar w40"></span>
            <span class="fk-lp-pills"><i></i><i></i><i></i></span>
          </div>
          <div class="fk-lp-tiles">
            <div class="fk-lp-tile" style="background:linear-gradient(150deg,#111827,#030712)"><span>PS2</span></div>
            <div class="fk-lp-tile sel" style="background:linear-gradient(150deg,#e60012,#99000c)"><span>NSW</span><em>${t('Iniciar')}</em></div>
            <div class="fk-lp-tile" style="background:linear-gradient(150deg,#0066cc,#002b6b)"><span>PS4</span></div>
            <div class="fk-lp-tile" style="background:linear-gradient(150deg,#1e3a8a,#0f172a)"><span>PC</span></div>
          </div>
          <div class="fk-lp-foot">
            <span class="fk-lp-bar w35 tall"></span>
            <span class="fk-lp-bar w65"></span>
          </div>
        </div>
      `;
    }
    if (id === 'recomp-hub') {
      return `
        <div class="fk-lp fk-lp-recomp" aria-hidden="true">
          <div class="fk-lp-rside">
            <span class="fk-lp-rlogo"></span>
            <span class="fk-lp-rnav on"></span>
            <span class="fk-lp-rnav"></span>
            <span class="fk-lp-rnav"></span>
            <span class="fk-lp-rnav"></span>
          </div>
          <div class="fk-lp-rmain">
            <div class="fk-lp-rhero">
              <div class="fk-lp-rhero-txt">
                <span class="fk-lp-bar w30 cyan"></span>
                <span class="fk-lp-bar w60 tall"></span>
                <span class="fk-lp-rcta"></span>
              </div>
              <div class="fk-lp-rcov"></div>
            </div>
            <div class="fk-lp-rrow">
              <i></i><i></i><i></i><i></i><i></i>
            </div>
          </div>
        </div>
      `;
    }
    return `
      <div class="fk-lp fk-lp-3d" aria-hidden="true">
        <div class="fk-lp-3dcases">
          <span class="c l2"></span>
          <span class="c l1"></span>
          <span class="c mid"></span>
          <span class="c r1"></span>
          <span class="c r2"></span>
        </div>
        <div class="fk-lp-3dplank"></div>
      </div>
    `;
  }

  function closeLayoutSwitcher() {
    if (switcherEl) { switcherEl.remove(); switcherEl = null; }
  }

  function openLayoutSwitcher() {
    if (switcherEl) return closeLayoutSwitcher();
    switcherEl = document.createElement('div');
    switcherEl.className = 'fk-modal-backdrop';
    switcherEl._fkClose = closeLayoutSwitcher;
    switcherEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    switcherEl.addEventListener('click', e => { if (e.target === switcherEl) closeLayoutSwitcher(); });
    // [FORK] sem Prateleira 3D aqui: o 3D é só da Biblioteca do Console
    switcherEl.innerHTML = `
      <div class="fk-modal wide" role="dialog" aria-modal="true" aria-label="${t('Escolher Layout')}">
        <div class="fk-modal-head">
          <div>
            <h2>${t('Escolher Layout Visual')}</h2>
            <div style="font-size:12.5px;color:#94a3b8;margin-top:3px">${t('Todas as ferramentas (Toda a Biblioteca, Atividade, Loja, Notícias e Memory Card em Configurações) ficam disponíveis em todos os layouts.')}</div>
          </div>
          <button type="button" class="fk-btn" data-sw="close">${t('Fechar (Esc / B)')}</button>
        </div>
        <div class="fk-modal-body">
          <div class="fk-layout-grid">
            ${LAYOUTS.filter(l => l.id !== 'shelf3d').map(l => `
              <button type="button" class="fk-layout-opt ${l.id === activeMode ? 'active' : ''}" data-lid="${l.id}">
                <div class="fk-layout-top">
                  <span class="fk-layout-badge">${l.badge}</span>
                  ${l.id === activeMode ? `<span class="fk-layout-cur">${t('Ativo agora')}</span>` : ''}
                </div>
                ${previewMarkup(l.id)}
                <b>${l.name()}</b>
                <p>${l.desc()}</p>
              </button>
            `).join('')}
          </div>
          <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;font-size:12px;color:#94a3b8;padding-top:4px">
            <span><span class="fk-hint-k">← →</span>${t('Escolher layout')}</span>
            <span><span class="fk-hint-k">Enter / A</span>${t('Aplicar')}</span>
            <span><span class="fk-hint-k">Esc / B</span>${t('Fechar')}</span>
          </div>
        </div>
      </div>
    `;
    switcherEl.querySelector('[data-sw="close"]').addEventListener('click', closeLayoutSwitcher);
    switcherEl.querySelectorAll('[data-lid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lid = btn.dataset.lid;
        closeLayoutSwitcher();
        setLayout(lid, true);
      });
    });
    document.body.appendChild(switcherEl);
    ensureInitialFocus(switcherEl);
  }

  function onLibraryUpdated() {
    refreshData().then(() => {
      if (activeTheme === 'console' && window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted()) window.FORK_CONSOLE.refreshLibrary();
    });
    if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.refreshInlineIfMounted) {
      window.FORK_LOCAL_LIB.refreshInlineIfMounted();
    }
  }

  function onReturnFromGameOrPanel() {
    biosCache.clear();
    endLaunchHandoff();
    launchLateUntil = 0; // voltou do jogo ou de um painel: nada de abertura atrasada para vigiar
    armPad();
    const now = performance.now();
    padCooldownUntil = Math.max(padCooldownUntil, now + 400);
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, now + 340);
    if (activeMode !== 'shelf3d' || activeTheme === 'console') {
      const el = hubEl();
      if (el) {
        const wasHidden = !el.classList.contains('open');
        el.classList.add('open');
        el.setAttribute('aria-hidden', 'false');
        if (!clockTimer) {
          clockTimer = setInterval(() => {
            const c = el && el.querySelector('.fk-clock');
            if (c) c.textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          }, 15000);
        }
        if (wasHidden) {
          renderActive();
          refreshData().then(() => renderActive());
        }
      }
    }
  }

  // Teclado: modal do topo, depois a tela ativa

  function key(e) {
    touchUiBusy();
    if (isGuideBlocked() || performance.now() < modalKeyShieldUntil) {
      e.preventDefault();
      return true;
    }
    if (consoleOwnsInput()) return consoleKey(e);

    const topModal = getTopModal();
    if (topModal) {
      const typing = isEditableControl(document.activeElement) && topModal.contains(document.activeElement);
      if (typing) {
        if (e.key === 'Escape') {
          document.activeElement.blur();
          e.preventDefault();
          return true;
        }
        return true;
      }

      if (e.repeat && !/^(Arrow|Page)/.test(e.key)) {
        e.preventDefault();
        return true;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (moveFocusIn(topModal, e.shiftKey ? 'up' : 'down')) bridge() && bridge().playSfx && bridge().playSfx('tick');
        return true;
      }

      if (e.key === 'Escape' || e.key === 'Backspace' || (topModal === switcherEl && (e.key === 'l' || e.key === 'L'))) {
        e.preventDefault();
        if (!(typeof topModal._fkHandleAction === 'function' && (e.key === 'Escape' || e.key === 'Backspace') && topModal._fkHandleAction('back'))) closeModal(topModal);
        return true;
      }
      const dirMap = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
      if (typeof topModal._fkHandleAction === 'function') {
        const customAct = dirMap[e.key] || (e.key === 'Enter' || e.key === ' ' ? 'ok' : e.key === 'PageUp' ? 'lb' : e.key === 'PageDown' ? 'rb' : '');
        if (customAct && topModal._fkHandleAction(customAct)) {
          e.preventDefault();
          return true;
        }
      }
      if (dirMap[e.key]) {
        e.preventDefault();
        if (moveFocusIn(topModal, dirMap[e.key])) bridge() && bridge().playSfx && bridge().playSfx('tick');
        return true;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activateFocused(topModal);
        return true;
      }
      if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        const cur = topModal.querySelector('.fk-pad-focus');
        if (cur && cur.classList.contains('fk-loc-card')) {
          const detBtn = cur.querySelector('[data-loc-details]');
          if (detBtn) detBtn.click();
        }
        return true;
      }
      if (e.key === 'PageDown') { e.preventDefault(); scrollModalBy(topModal, 260); return true; }
      if (e.key === 'PageUp') { e.preventDefault(); scrollModalBy(topModal, -260); return true; }
      e.preventDefault();
      return true;
    }

    const el = hubEl();
    if (!el || !el.classList.contains('open')) return false;

    const typing = isEditableControl(document.activeElement);
    if (typing) {
      if (e.key === 'Escape') {
        document.activeElement.blur();
        e.preventDefault();
        return true;
      }
      return true;
    }

    if (e.repeat && !/^(Arrow|Page)/.test(e.key)) {
      e.preventDefault();
      return true;
    }

    const k = e.key;
    if (k === 'Home' || k === 'F1' || (e.ctrlKey && (k === 'g' || k === 'G'))) { e.preventDefault(); openGuide(); return true; }
    if (k === 'l' || k === 'L') { e.preventDefault(); openLayoutSwitcher(); return true; }
    if (k === 's' || k === 'S') { e.preventDefault(); openTool('settings'); return true; }
    if (k === 'F11') { e.preventDefault(); if (window.boxshelf && window.boxshelf.toggleFullscreen) window.boxshelf.toggleFullscreen(); return true; }
    if (k === 'g' || k === 'G') { e.preventDefault(); if (activeMode === 'platform-hub') window.FORK_LAYOUT_PLATFORM_HUB.handleAction('activity'); else openTool('activity'); return true; }
    if (k === 'e' || k === 'E') {
      if (activeMode === 'platform-hub' && window.FORK_LAYOUT_PLATFORM_HUB.handleAction('edit')) { e.preventDefault(); return true; }
    }

    const map = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
      Enter: 'ok',
      ' ': 'ok',
      Escape: 'back',
      Backspace: 'back',
      i: 'x',
      I: 'x',
      PageUp: 'lb',
      PageDown: 'rb'
    };
    const act = map[k];
    if (act) {
      e.preventDefault();
      const mod = activeMode === 'platform-hub' ? window.FORK_LAYOUT_PLATFORM_HUB : activeMode === 'recomp-hub' ? window.FORK_LAYOUT_RECOMP_HUB : null;
      if (mod) mod.handleAction(act);
      return true;
    }
    return true;
  }

  // Controle: modal do topo, depois o layout ativo

  let startSelectHeldSince = 0; // [FORK] Start (9) + Select (8) segurando por 3s abre o Guia (ROG Ally)

  function pad(gp, t) {
    const B = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes || [];
    const cooling = t < padCooldownUntil || t < modalKeyShieldUntil;

    // Grava os botões já (sem borda velha). Segurado de outra tela só conta após soltar, menos pad recém-ligado (D2: Chromium só o expõe no 1º aperto)
    const pKey = padKeyOf(gp);
    const freshPad = !seenPads.has(pKey);
    if (freshPad) seenPads.add(pKey);
    const wakeFirstPress = (newlyConnectedPads.delete(pKey) || (freshPad && !getTopModal())) && !hadPadAtRearm;
    const stale = (padRearm || t - lastPadT > 2500) && !wakeFirstPress;
    padRearm = false;
    hadPadAtRearm = true;
    lastPadT = t;
    const wasDown = {};
    let anyInput = false;
    for (let i = 0; i < gp.buttons.length; i++) {
      const pressed = B(i);
      if (pressed) anyInput = true;
      // 8, 9 e 16 pulsam ao conectar (XInput/Steam): guarda também no freshPad
      const guardMenu = wakeFirstPress && (i === 8 || i === 9 || i === 16);
      wasDown[i] = (stale || guardMenu) ? pressed : !!padState.btns[i];
      padState.btns[i] = pressed;
    }
    if (!anyInput) {
      for (let i = 0; i < Math.min(4, ax.length); i++) if (Math.abs(ax[i] || 0) > 0.45) { anyInput = true; break; }
    }
    if (anyInput) touchUiBusy(t);
    if (stale || wakeFirstPress) { padState.h = 0; padState.v = 0; }

    if (isGuideBlocked()) {
      padState.h = 0;
      padState.v = 0;
      startSelectHeldSince = 0;
      padCooldownUntil = Math.max(padCooldownUntil, t + 280);
      return;
    }
    // [FORK] Start (9) + Select (8) segurando por 3s abre o Guia no Console e no Desktop
    if (B(8) && B(9)) {
      if (startSelectHeldSince === 0) startSelectHeldSince = t;
      else if (startSelectHeldSince > 0 && t - startSelectHeldSince >= 3000) {
        startSelectHeldSince = -1;
        openGuide();
        return;
      }
    } else {
      startSelectHeldSince = 0;
    }
    if (consoleOwnsInput()) { consolePad(gp, wasDown, cooling, t); return; }

    const edge = (i, fn) => {
      if (padState.btns[i] && !wasDown[i] && !cooling) fn();
    };

    const h = (B(15) || ax[0] > 0.55) ? 1 : (B(14) || ax[0] < -0.55) ? -1 : 0;
    const v = (B(13) || ax[1] > 0.58) ? 1 : (B(12) || ax[1] < -0.58) ? -1 : 0;
    const rx = Math.abs(ax[2] || 0) > 0.22 ? ax[2] : 0;
    const ry = Math.abs(ax[3] || 0) > 0.22 ? ax[3] : 0;

    const topModal = getTopModal();
    if (topModal) {
      const custom = typeof topModal._fkHandleAction === 'function' ? topModal._fkHandleAction : null;
      if (!custom) ensureInitialFocus(topModal);

      const handleDir = dir => {
        if (custom && custom(dir)) {
          bridge() && bridge().playSfx && bridge().playSfx('tick');
          return;
        }
        ensureInitialFocus(topModal);
        if (moveFocusIn(topModal, dir)) bridge() && bridge().playSfx && bridge().playSfx('tick');
      };

      if (!cooling) {
        if (h) {
          const dir = h > 0 ? 'right' : 'left';
          if (h !== padState.h) { padState.h = h; padState.hT = t + 230; handleDir(dir); }
          else if (t > padState.hT) { padState.hT = t + 115; handleDir(dir); }
        } else padState.h = 0;

        if (v) {
          const dir = v > 0 ? 'down' : 'up';
          if (v !== padState.v) { padState.v = v; padState.vT = t + 230; handleDir(dir); }
          else if (t > padState.vT) { padState.vT = t + 115; handleDir(dir); }
        } else padState.v = 0;

        if (ry) {
          if (!(custom && custom(ry > 0 ? 'scroll-down' : 'scroll-up'))) scrollModalBy(topModal, ry * 22);
        }
      }

      edge(0, () => {
        if (custom && custom('ok')) return;
        activateFocused(topModal);
      });
      edge(1, () => {
        if (custom && custom('back')) return;
        closeModal(topModal);
      });
      edge(2, () => {
        if (custom && custom('x')) return;
        const cur = topModal.querySelector('.fk-pad-focus');
        if (cur && cur.classList.contains('fk-loc-card')) {
          const detBtn = cur.querySelector('[data-loc-details]');
          if (detBtn) detBtn.click();
        }
      });
      edge(3, () => { if (custom) custom('y'); });
      edge(4, () => {
        if (custom && custom('lb')) return;
        scrollModalBy(topModal, -260);
      });
      edge(5, () => {
        if (custom && custom('rb')) return;
        scrollModalBy(topModal, 260);
      });
      edge(9, () => {
        if (custom && custom('back')) return;
        closeModal(topModal);
      });
      edge(16, () => openGuide());
      return;
    }

    const el = hubEl();
    if (!el || !el.classList.contains('open')) return;

    if (!cooling) {
      if (h) {
        if (h !== padState.h) { padState.h = h; padState.hT = t + 220; dispatchPad(h > 0 ? 'right' : 'left'); }
        else if (t > padState.hT) { padState.hT = t + 95; dispatchPad(h > 0 ? 'right' : 'left'); }
      } else padState.h = 0;

      if (v) {
        if (v !== padState.v) { padState.v = v; padState.vT = t + 220; dispatchPad(v > 0 ? 'down' : 'up'); }
        else if (t > padState.vT) { padState.vT = t + 95; dispatchPad(v > 0 ? 'down' : 'up'); }
      } else padState.v = 0;

      if (rx || ry) dispatchStick(rx, ry);
    }

    edge(0, () => dispatchPad('ok'));
    edge(1, () => dispatchPad('back'));
    edge(2, () => dispatchPad('x'));
    edge(3, () => dispatchPad('y'));
    edge(4, () => dispatchPad('lb'));
    edge(5, () => dispatchPad('rb'));
    edge(8, () => openLayoutSwitcher());
    edge(9, () => openTool('settings'));
    edge(16, () => openGuide());
  }

  function dispatchPad(act) {
    if (activeMode === 'platform-hub' && window.FORK_LAYOUT_PLATFORM_HUB) {
      window.FORK_LAYOUT_PLATFORM_HUB.handleAction(act);
    } else if (activeMode === 'recomp-hub' && window.FORK_LAYOUT_RECOMP_HUB) {
      window.FORK_LAYOUT_RECOMP_HUB.handleAction(act);
    }
  }

  function dispatchStick(rx, ry) {
    if (activeMode === 'platform-hub' && window.FORK_LAYOUT_PLATFORM_HUB && window.FORK_LAYOUT_PLATFORM_HUB.handleStick) {
      window.FORK_LAYOUT_PLATFORM_HUB.handleStick(rx, ry);
    } else if (activeMode === 'recomp-hub' && window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.handleStick) {
      window.FORK_LAYOUT_RECOMP_HUB.handleStick(rx, ry);
    }
  }

  function init(initialMode, initialTheme) {
    // recarga da janela (idioma) mantém o modo em uso; abrir o app de novo segue a regra de abertura (boot console ou ui.startModeFromDesktop; util/modo-sessao.js)
    const ms = window.FORK_MODO_SESSAO;
    if (ms) {
      const e = ms.escolher({ tema: initialTheme, layout: initialMode }, ms.ler(window.sessionStorage));
      initialTheme = e.tema; initialMode = e.layout;
      window.addEventListener('pagehide', () => ms.gravar(window.sessionStorage, activeTheme, activeMode));
    }
    const api = forkApi();
    if (api && api.onActivityChanged) {
      api.onActivityChanged(() => refreshData());
    }
    if (api && api.onSteamDownloadsChanged) api.onSteamDownloadsChanged(setLojasNI);
    if (api && api.onLojasChanged) api.onLojasChanged(setLojasContas);
    if (api && api.onAiAction) {
      api.onAiAction(ev => {
        if (!ev || typeof ev !== 'object') return;
        if (ev.type === 'launchGame' && ev.gameId) launchById(ev.gameId);
        else if (ev.type === 'switchMode' && ev.mode) setTheme(ev.mode === 'console' ? 'console' : 'padrao');
      });
    }
    if (window.FORK_NOTIFICATIONS) window.FORK_NOTIFICATIONS.mount();
    refreshData();
    coverReady = true;
    // abrindo no Console, o layout do Desktop só fica guardado: o menu lateral não pisca antes do Console
    if (initialTheme === 'console') wantTheme = 'console';
    if (initialMode && initialMode !== 'shelf3d') {
      setLayout(initialMode, false);
    }
    syncCover();
    if (initialTheme === 'console') setTheme('console', false);
    scheduleDeferredPolish();
  }

  let polishBooted = false;
  let luckyRef = { p: null };
  let bgActRef = { p: null };
  function injectCssOnce(href) {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.querySelector(`link[href="${href}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }
  function applyReducedMotion(on) {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.reducedMotion = on ? '1' : '0';
    }
  }
  async function ensureLuckyTheme() {
    await loadScriptOnce('fork/lucky-theme/lucky-theme.js', luckyRef).catch(() => {});
    return window.FORK_LUCKY_THEME || null;
  }
  function scheduleDeferredPolish() {
    if (polishBooted) return;
    polishBooted = true;
    const cfg = (bridge() && bridge().getConfig && bridge().getConfig()) || {};
    applyReducedMotion(!!(cfg.ui && cfg.ui.reducedMotion));
    setTimeout(() => {
      injectCssOnce('fork/theme/ui-polish.css');
      injectCssOnce('fork/activity/bg-activity.css');
      loadScriptOnce('fork/activity/bg-activity.js', bgActRef)
        .then(() => { if (window.FORK_BG_ACTIVITY) window.FORK_BG_ACTIVITY.init(); })
        .catch(() => {});
      ensureLuckyTheme()
        .then(lt => { if (lt && lt.init) lt.init(); })
        .catch(() => {});
      // [FORK] Abertura por plataforma: só com o flag ligado, e nunca dentro do boot
      if (cfg.ui && cfg.ui.bootAnim === true) preloadBootAnim();
    }, 650);
  }

  // [FORK] Tema Console: carga sob demanda e input em ações

  const CONSOLE_CSS = [
    'fork/util/arte-fundo.css',
    'fork/theme/console.css',
    'fork/theme/console-b.css',
    'fork/theme/console-collections.css',
    'fork/theme/console-repack.css',
    'fork/theme/console-launch.css',
    'fork/theme/console-game-overview.css',
    'fork/theme/console-manual.css',
    'fork/theme/console-mods.css',
    'fork/mods/mods-cloud.css',
    'fork/theme/console-store.css',
    'fork/theme/console-captures.css',
    'fork/theme/console-saves.css',
    'fork/cloud/cloud-storage.css',
    'fork/theme/console-settings.css',
    'fork/theme/console-friends.css',
    'fork/theme/console-apps.css'
  ];
  const CONSOLE_JS = [
    'fork/util/arte-fundo.js',
    'fork/theme/focus-engine.js',
    'fork/util/mesmo-jogo.js',
    'fork/util/lojas-rules.js',
    'fork/theme/console-home.js',
    'fork/theme/console-collections.js',
    'fork/theme/console-repack.js',
    'fork/theme/console-vgrid.js',
    'fork/theme/default-covers.js',
    'fork/theme/console-library.js',
    'fork/theme/game-status.js',
    'fork/theme/console-game.js',
    'fork/theme/console-game-trailer.js',
    'fork/theme/console-game-overview.js',
    'fork/theme/console-status-menu.js',
    'fork/theme/game-title-clean.js',
    'fork/theme/console-osk.js',
    'fork/theme/console-game-menu.js',
    'fork/theme/console-image-search.js',
    'fork/theme/console-manual.js',
    'fork/mods/mods-cloud-view.js',
    'fork/mods/mods-cloud-ui.js',
    'fork/theme/console-mods.js',
    'fork/theme/console-notifications.js',
    'fork/theme/console-friends.js',
    'fork/theme/console-search.js',
    'fork/theme/console-profile.js',
    'fork/theme/console-achievements.js',
    'fork/theme/console-captures.js',
    'fork/theme/console-saves.js',
    'fork/cloud/cloud-storage.js',
    'fork/theme/console-news.js',
    'fork/theme/console-store-page.js',
    'fork/theme/console-store.js',
    'fork/theme/console-launch.js',
    'fork/recomp/recomp-setrows.js',
    'fork/util/lojas-contas.js',
    'fork/theme/console-settings-paginas.js',
    'fork/theme/console-settings-native.js',
    'fork/theme/console-settings-ps5.js',
    'fork/theme/console-settings-rows.js',
    'fork/theme/console-settings.js',
    'fork/accounts/accounts-ui.js',
    'fork/theme/apps-rules.js',
    'fork/theme/files-rules.js',
    'fork/theme/console-files.js',
    'fork/theme/console-browser.js',
    'fork/theme/console-apps.js',
    'fork/theme/console.js'
  ];

  // DESKTOP-LANCAMENTO D2: no Desktop só a tela de início do Console é carregada (dois arquivos, uma vez)
  let launchUiLoad = null;
  function ensureLaunchUi() {
    if (window.FORK_CONSOLE_LAUNCH) { window.FORK_CONSOLE_LAUNCH.setLaunchActive(true); return Promise.resolve(true); }
    if (consoleLoad && !arguments[0]) return consoleLoad.then(() => ensureLaunchUi(true)).catch(() => false);
    if (!launchUiLoad) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'fork/theme/console-launch.css';
      document.head.appendChild(css);
      launchUiLoad = new Promise((resolve, reject) => {
        const js = document.createElement('script');
        js.src = 'fork/theme/console-launch.js';
        js.onload = () => resolve();
        js.onerror = () => reject(new Error('não carregou console-launch.js'));
        document.head.appendChild(js);
      }).catch(err => { launchUiLoad = null; console.warn('[fork:lancamento] tela de início não carregou:', err.message); throw err; });
    }
    return launchUiLoad.then(() => { if (window.FORK_CONSOLE_LAUNCH) window.FORK_CONSOLE_LAUNCH.setLaunchActive(true); return !!window.FORK_CONSOLE_LAUNCH; }).catch(() => false);
  }

  // DESKTOP-LANCAMENTO D3: todo jogo que começa passa pelo launchNow do upstream, que chama aqui. Um ponto só
  // para os dois modos e para todas as entradas (Jogar, duplo clique, Home, menu de contexto, retomar, atalho).
  // DESKTOP-LANCAMENTO D4: "Jogando agora". O jogo marcado aqui fica em sessão até o processo fechar (onExited),
  // até a volta sem processo monitorado (onWatchGaveUp, endLaunch de Steam ou erro). Sem polling: quem desenha
  // cartão ouve `fk:now-playing`, e um MutationObserver ligado só durante a sessão re-aplica o atributo quando a
  // lista é re-renderizada (Home, Biblioteca, nos dois modos). Cartão reconhecido: qualquer elemento com data-gid.
  const NP_CARDS = '.rc-card[data-gid], .fk-game-card[data-gid], .fkh-tile[data-gid], .fkl-tile[data-gid]';
  let npObserver = null;
  let npRaf = 0;
  window.FORK_NOW_PLAYING = null;
  function npHost(card) {
    return card.querySelector(':scope > .rc-card-art, :scope > .fk-game-cover, :scope > .fkl-cover') || card;
  }
  function npMark(card, on) {
    const has = card.hasAttribute('data-fk-playing');
    if (on === has) return;
    const host = npHost(card);
    if (on) {
      card.setAttribute('data-fk-playing', '');
      if (getComputedStyle(host).position === 'static') host.classList.add('fk-np-host');
      const veil = document.createElement('span');
      veil.className = 'fk-np-veil';
      veil.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'fk-np-label';
      label.textContent = t('Jogando agora');
      host.append(veil, label);
    } else {
      card.removeAttribute('data-fk-playing');
      host.classList.remove('fk-np-host');
      host.querySelectorAll(':scope > .fk-np-veil, :scope > .fk-np-label').forEach(n => n.remove());
    }
  }
  function applyNowPlaying() {
    npRaf = 0;
    const id = window.FORK_NOW_PLAYING;
    document.querySelectorAll(NP_CARDS).forEach(card => npMark(card, !!id && card.getAttribute('data-gid') === String(id)));
  }
  function setNowPlaying(id) {
    const next = id == null ? null : String(id);
    if (window.FORK_NOW_PLAYING === next) return;
    window.FORK_NOW_PLAYING = next;
    if (next && !npObserver) {
      npObserver = new MutationObserver(() => { if (!npRaf) npRaf = requestAnimationFrame(applyNowPlaying); });
      npObserver.observe(document.body, { childList: true, subtree: true });
    } else if (!next && npObserver) {
      npObserver.disconnect();
      npObserver = null;
    }
    applyNowPlaying();
    window.dispatchEvent(new CustomEvent('fk:now-playing', { detail: { id: next } }));
  }
  if (window.boxshelf) {
    if (typeof window.boxshelf.onExited === 'function') window.boxshelf.onExited(() => setNowPlaying(null));
    if (typeof window.boxshelf.onWatchGaveUp === 'function') window.boxshelf.onWatchGaveUp(() => setNowPlaying(null));
  }
  // endLaunch do upstream: a volta ao menu acontece depois do processo fechar ou quando não há processo a esperar.
  function onLaunchEnd() { setNowPlaying(null); }

  function onLaunchStart(game, shelf) {
    if (!game || game.kind === 'emulator') return;
    setNowPlaying(game.id);
    // A tela só era ligada na troca de tema para 'padrao'; o boot direto no Desktop não passa por lá e o jogo abria na
    // tela antiga (prova: fluxo-desk-lancamento-jogando, body sem fkcl-launch-on). Liga aqui, no ponto único.
    const begin = () => {
      try { window.FORK_CONSOLE_LAUNCH.begin(game, shelf, makeContext()); } catch (e) { console.warn('[fork:lancamento] begin:', e && e.message); }
    };
    if (window.FORK_CONSOLE_LAUNCH) { window.FORK_CONSOLE_LAUNCH.setLaunchActive(true); begin(); return; }
    ensureLaunchUi().then(ok => { if (ok && window.FORK_NOW_PLAYING === String(game.id)) begin(); });
  }

  // DESKTOP-LANCAMENTO D6 (decisão do dono, igual ao Playnite): a pessoa volta ao Orbitals com o jogo ainda aberto e vê o
  // MENU com o cartão do jogo marcado, não o overlay. Chamado pelo onRunAside(false) do upstream quando a janela tinha
  // saído da frente (o jogo estava de pé). O bringBack do fim do jogo também manda run:aside(false), logo antes do
  // run:exited: a espera curta deixa o onExited limpar o FORK_NOW_PLAYING primeiro, e aí nada acontece aqui.
  // Não chama o endLaunch do upstream: a sessão continua, e o fim do jogo segue pelo caminho de sempre.
  const BACK_WHILE_PLAYING_MS = 350;
  let backWhilePlayingT = 0;
  function onWindowBackWhilePlaying() {
    clearTimeout(backWhilePlayingT);
    backWhilePlayingT = setTimeout(() => {
      backWhilePlayingT = 0;
      const a = appEl();
      if (!window.FORK_NOW_PLAYING || !a || !a.classList.contains('launching') || a.classList.contains('returning')) return;
      if (window.FORK_CONSOLE_LAUNCH && window.FORK_CONSOLE_LAUNCH.hide) window.FORK_CONSOLE_LAUNCH.hide();
      a.classList.remove('launching');
      onReturnFromGameOrPanel();
      if (activeTheme === 'console' && window.FORK_CONSOLE && window.FORK_CONSOLE.goSection) {
        try { window.FORK_CONSOLE.goSection('home'); } catch (e) { console.warn('[fork:lancamento] Home do Console:', e && e.message); }
      }
      applyNowPlaying();
    }, BACK_WHILE_PLAYING_MS);
  }
  // Jogar no jogo que já está em sessão não lança de novo. Não há caminho no preload para trazer a janela do jogo para a
  // frente, então o aviso diz que ele já está aberto.
  function blockRelaunch(game) {
    if (!game || !window.FORK_NOW_PLAYING || String(game.id) !== window.FORK_NOW_PLAYING) return false;
    if (bridge() && bridge().toast) bridge().toast(t('Já está em execução'));
    return true;
  }

  function loadConsole() {
    if (window.FORK_CONSOLE && window.FORK_FOCUS) return Promise.resolve();
    if (consoleLoad) return consoleLoad;
    const addCss = href => new Promise((resolve, reject) => {
      const n = document.createElement('link');
      n.rel = 'stylesheet';
      n.href = href;
      n.onload = () => resolve();
      n.onerror = () => reject(new Error('não carregou ' + href));
      document.head.appendChild(n);
    });
    const addOrderedJs = src => new Promise((resolve, reject) => {
      const n = document.createElement('script');
      n.src = src;
      n.async = false; // busca todos em paralelo e executa na ordem exata de inserção
      n.onload = () => resolve();
      n.onerror = () => reject(new Error('não carregou ' + src));
      document.head.appendChild(n);
    });
    consoleLoad = addCss(CONSOLE_CSS[0]).then(() => Promise.all([
      addOrderedJs(CONSOLE_JS[0]),
      ...CONSOLE_CSS.slice(1).map(addCss),
      ...CONSOLE_JS.slice(1).map(addOrderedJs)
    ])).then(() => undefined).catch(err => {
      consoleLoad = null;
      console.warn('[fork:theme] tema Console não carregou:', err.message);
      throw err;
    });
    return consoleLoad;
  }

  // [FORK] Página do jogo do Desktop, carregada no primeiro jogo aberto
  let desktopGameLoad = null;
  function loadDesktopGame() {
    if (window.FORK_DESKTOP_GAME && window.FORK_DESKTOP_GAME_RULES && window.FORK_ACHIEVEMENT_RULES && window.FORK_DESKTOP_GAME_TABS && window.FORK_DESKTOP_GAME_MENU) return Promise.resolve();
    if (desktopGameLoad) return desktopGameLoad;
    const add = (tag, attrs) => new Promise((resolve, reject) => {
      const n = document.createElement(tag);
      Object.assign(n, attrs);
      n.onload = () => resolve();
      n.onerror = () => reject(new Error('não carregou ' + (attrs.src || attrs.href)));
      document.head.appendChild(n);
    });
    desktopGameLoad = add('link', { rel: 'stylesheet', href: 'fork/desktop/desktop-game.css' })
      .then(() => (window.FORK_ARTE ? null : add('link', { rel: 'stylesheet', href: 'fork/util/arte-fundo.css' }).then(() => add('script', { src: 'fork/util/arte-fundo.js' })))) // arte de fundo ajustada à tela
      .then(() => add('script', { src: 'fork/util/achievement-rules.js' }))
      .then(() => add('script', { src: 'fork/desktop/desktop-game-rules.js' }))
      .then(() => (MJ() ? null : add('script', { src: 'fork/util/mesmo-jogo.js' })))
      .then(() => (LR() ? null : add('script', { src: 'fork/util/lojas-rules.js' })))
      .then(() => (window.FORK_CONSOLE_MANUAL ? null : add('script', { src: 'fork/theme/console-manual.js' }))) // mergeManualSources e PDF
      .then(() => (window.FORK_CONSOLE_MODS ? null : add('script', { src: 'fork/theme/console-mods.js' }))) // conflictSummary
      .then(() => (window.FORK_MODS_CLOUD ? null : add('link', { rel: 'stylesheet', href: 'fork/mods/mods-cloud.css' }).then(() => add('script', { src: 'fork/mods/mods-cloud-view.js' })).then(() => add('script', { src: 'fork/mods/mods-cloud-ui.js' }))))
      .then(() => add('script', { src: 'fork/desktop/desktop-game-tabs.js' }))
      .then(() => add('script', { src: 'fork/desktop/desktop-game-menu.js' }))
      .then(() => add('script', { src: 'fork/desktop/desktop-game.js' }))
      .catch(err => { desktopGameLoad = null; console.warn('[fork:desktop] página do jogo não carregou:', err.message); throw err; });
    return desktopGameLoad;
  }

  function consoleOwnsInput() {
    return activeTheme === 'console' && !getTopModal() && !switcherEl && !!(window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted());
  }

  // Teclado no tema Console: Q/E = LB/RB, Z/C = LT/RT, V = View (Perfil), Home/G/F1/H/P = Guia, X e Y = X e Y.
  const CONSOLE_KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back',
    q: 'lb', e: 'rb', z: 'lt', c: 'rt', v: 'view', h: 'home', g: 'home', p: 'home', Home: 'home', F1: 'home', x: 'x', y: 'y', '/': 'search', r: 'rs', m: 'menu' };
  function consoleKey(e) {
    if (window.FORK_CONSOLE && window.FORK_CONSOLE.setInputMode) window.FORK_CONSOLE.setInputMode('keyboard');
    const typing = isEditableControl(document.activeElement);
    const searchMod = window.FORK_CONSOLE_SEARCH;
    const searchOpen = !!(searchMod && searchMod.isOpen && searchMod.isOpen());
    if (typing) {
      if (e.key === 'Escape') {
        document.activeElement.blur();
        e.preventDefault();
        return true;
      }
      if (e.key === 'ArrowDown' && document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('fkc-search-input')) {
        document.activeElement.blur();
        e.preventDefault();
        if (window.FORK_CONSOLE) window.FORK_CONSOLE.handle('rb');
        return true;
      }
      if (e.key === 'Home' || e.key === 'F1' || (e.ctrlKey && (e.key === 'g' || e.key === 'G'))) {
        e.preventDefault();
        if (!e.repeat) window.FORK_CONSOLE.handle('home');
        return true;
      }
      return true;
    }
    if (e.ctrlKey && (e.key === 'g' || e.key === 'G')) {
      e.preventDefault();
      if (!e.repeat) window.FORK_CONSOLE.handle('home');
      return true;
    }
    if (e.key === 'F11') {
      e.preventDefault();
      if (!e.repeat && window.boxshelf && window.boxshelf.toggleFullscreen) window.boxshelf.toggleFullscreen();
      return true;
    }
    if (searchOpen) {
      if ((e.ctrlKey && (e.key === 'f' || e.key === 'F')) || e.key === '/') {
        e.preventDefault();
        searchMod.focusInput();
        return true;
      }
      if (e.key === 'Home' || e.key === 'F1') {
        e.preventDefault();
        if (!e.repeat) window.FORK_CONSOLE.handle('home');
        return true;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!e.repeat) window.FORK_CONSOLE.handle('back');
        return true;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        searchMod.backspace();
        return true;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        searchMod.typeChar(e.key);
        return true;
      }
    }
    const storeMod = window.FORK_CONSOLE_STORE;
    const storeKbOpen = !!(storeMod && storeMod.isKeyboardOpen && storeMod.isKeyboardOpen());
    if (storeKbOpen) {
      if (e.key === 'Home' || e.key === 'F1') {
        e.preventDefault();
        if (!e.repeat) window.FORK_CONSOLE.handle('home');
        return true;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!e.repeat) window.FORK_CONSOLE.handle('back');
        return true;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        storeMod.backspace();
        return true;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (!storeMod.acceptsKey || storeMod.acceptsKey(e.key))) {
        e.preventDefault();
        storeMod.typeChar(e.key);
        return true;
      }
    }
    if (e.ctrlKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      if (!e.repeat) window.FORK_CONSOLE.handle('search');
      return true;
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const act = (!e.ctrlKey && !e.metaKey && !e.altKey) ? CONSOLE_KEYS[key] : null;
    if (!act) return true;
    e.preventDefault();
    if (e.repeat && !/^Arrow/.test(e.key)) return true;
    window.FORK_CONSOLE.handle(act);
    return true;
  }

  // Controle no tema Console: usa o mesmo instantâneo de bordas do pad() (padRearm, cooldown).
  const CONSOLE_BTNS = [[0, 'ok'], [1, 'back'], [2, 'x'], [3, 'y'], [4, 'lb'], [5, 'rb'], [6, 'lt'], [7, 'rt'], [8, 'view'], [9, 'menu'], [16, 'home']];
  function consolePad(gp, wasDown, cooling, t) {
    const B = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    // site aberto com o controle como mouse: os analógicos são do ponteiro (console-apps.js)
    const ax = window.FORK_CONSOLE_APPS && window.FORK_CONSOLE_APPS.mouseOn && window.FORK_CONSOLE_APPS.mouseOn() ? [] : gp.axes || [];
    if (cooling) { consoleHeld.dir = ''; return; }
    // Capas 3D: analógico direito gira só a caixa da frente
    if (Math.abs(ax[2] || 0) > 0.3 && window.FORK_LIB3D && window.FORK_LIB3D.spin) window.FORK_LIB3D.spin(ax[2] * 6);
    for (const [i, act] of CONSOLE_BTNS) {
      if (B(i) && !wasDown[i]) {
        if (window.FORK_CONSOLE && window.FORK_CONSOLE.setInputMode) window.FORK_CONSOLE.setInputMode('gamepad', gp && gp.id);
        window.FORK_CONSOLE.handle(act);
        return;
      }
    }
    const dir = (B(15) || ax[0] > 0.55) ? 'right' : (B(14) || ax[0] < -0.55) ? 'left' : (B(13) || ax[1] > 0.58) ? 'down' : (B(12) || ax[1] < -0.58) ? 'up' : '';
    if (!dir) { consoleHeld.dir = ''; return; }
    if (window.FORK_CONSOLE && window.FORK_CONSOLE.setInputMode) window.FORK_CONSOLE.setInputMode('gamepad', gp && gp.id);
    if (dir !== consoleHeld.dir) { consoleHeld.dir = dir; consoleHeld.since = t; consoleHeld.last = t; window.FORK_CONSOLE.handle(dir); return; }
    if (t - consoleHeld.since > 220 && t - consoleHeld.last > 85) { consoleHeld.last = t; window.FORK_CONSOLE.handle(dir); }
  }

  // [FORK] Capas 3D na Biblioteca (BIBLIOTECA-3D-PLAN): ui.lib3d; a vista é do console-library.js
  function lib3dOn() {
    const c = bridge() && bridge().getConfig && bridge().getConfig();
    return !(c && c.ui && c.ui.lib3d === false);
  }

  // [FORK] Fechar no Console: ir para o Desktop ou encerrar (padrão Console Obsidian)
  function confirmQuit() {
    if (!window.FORK_MODAL) {
      if (window.boxshelf && window.boxshelf.quit) window.boxshelf.quit('Fechar Orbitals');
      return null;
    }
    const icoDesktop = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>';
    const icoPower = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>';
    const icoChev = '<svg class="fk-mc-opt-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
    const back = window.FORK_MODAL.open({
      className: 'fk-mode-confirm',
      ariaLabel: 'Fechar o Orbitals?',
      html: `<div class="fk-mc fk-mc-power">
        <div class="fk-mc-head">
          <div class="fk-mc-badge">${icoPower}</div>
          <div class="fk-mc-head-copy">
            <div class="fk-mc-eyebrow">ORBITALS · ENERGIA E MODO</div>
            <h2>O que você quer fazer?</h2>
          </div>
        </div>
        <p class="fk-mc-lead">Volte para a janela do Windows ou encerre o Orbitals por completo.</p>
        <div class="fk-mc-list">
          <button type="button" class="fk-mc-opt" data-mq="desktop">
            <span class="fk-mc-opt-ico">${icoDesktop}</span>
            <span class="fk-mc-opt-copy">
              <strong>Ir para o Modo Desktop</strong>
              <small>Abre em janela com a barra de tarefas do Windows</small>
            </span>
            ${icoChev}
          </button>
          <button type="button" class="fk-mc-opt is-danger" data-mq="quit">
            <span class="fk-mc-opt-ico">${icoPower}</span>
            <span class="fk-mc-opt-copy">
              <strong>Encerrar o Orbitals</strong>
              <small>Fecha o aplicativo por completo</small>
            </span>
            ${icoChev}
          </button>
        </div>
        <div class="fk-mc-foot">
          <button type="button" class="fk-btn fk-mc-cancel" data-mq="cancel">Cancelar</button>
        </div>
      </div>`
    });
    back.querySelector('[data-mq="cancel"]').addEventListener('click', () => back._fkClose());
    back.querySelector('[data-mq="desktop"]').addEventListener('click', () => { back._fkClose(); setTheme('padrao'); });
    back.querySelector('[data-mq="quit"]').addEventListener('click', () => {
      back._fkClose();
      if (window.boxshelf && window.boxshelf.quit) window.boxshelf.quit('Encerrar escolhido pelo usuário');
    });
    padRearm = true;
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, performance.now() + 300);
    setPadFocus(back, back.querySelector('[data-mq="desktop"]'));
    return back;
  }

  // Desktop pelo Guia: confirma e sai da tela cheia (fork:mode:window)
  function confirmDesktop(then) {
    if (!window.FORK_MODAL) return setTheme('padrao');
    const icoConsole = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15.5 11.2h.01M17.5 13h.01"/></svg>';
    const icoDesktop = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>';
    const icoArrow = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    const back = window.FORK_MODAL.open({
      className: 'fk-mode-confirm',
      ariaLabel: t('Ir para o Modo Desktop?'),
      html: `<div class="fk-mc fk-mc-switch">
        <div class="fk-mc-head">
          <div class="fk-mc-badge">${icoDesktop}</div>
          <div class="fk-mc-head-copy">
            <div class="fk-mc-eyebrow">ORBITALS · MODO DE EXIBIÇÃO</div>
            <h2>${t('Ir para o Modo Desktop?')}</h2>
          </div>
        </div>
        <div class="fk-mc-flow" aria-hidden="true">
          <div class="fk-mc-node">
            <span class="fk-mc-node-ico">${icoConsole}</span>
            <strong>${t('Modo Console')}</strong>
            <small>${t('Tela cheia')}</small>
          </div>
          <span class="fk-mc-arrow">${icoArrow}</span>
          <div class="fk-mc-node is-target">
            <span class="fk-mc-node-ico">${icoDesktop}</span>
            <strong>${t('Modo Desktop')}</strong>
            <small>${t('Janela do Windows')}</small>
          </div>
        </div>
        <p class="fk-mc-hint">${t('Você pode voltar quando quiser: abra o Guia e escolha Modo Console.')}</p>
        <div class="fk-mc-actions">
          <button type="button" class="fk-btn" data-mc="stay">${t('Ficar no Console')}</button>
          <button type="button" class="fk-btn primary" data-mc="go">${t('Ir para o Desktop')}</button>
        </div>
      </div>`
    });
    back.querySelector('[data-mc="stay"]').addEventListener('click', () => back._fkClose());
    back.querySelector('[data-mc="go"]').addEventListener('click', () => { back._fkClose(); setTheme('padrao'); if (typeof then === 'function') then(); });
    padRearm = true;
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, performance.now() + 300);
    setPadFocus(back, back.querySelector('[data-mc="go"]'));
    return back;
  }

  // [FORK] O Console não carregou (TELAS-ANTIGAS-PLAN, decisão 3): aviso na tela do Orbitals, nunca a estante antiga.
  // "Tentar de novo" recarrega o tema; "Ir para o Desktop" (e fechar o aviso) abre o menu lateral do Desktop.
  function consoleLoadFailed(hubWasCleared) {
    // Só "Ir para o Desktop" grava o tema (decisão do dono, 06/12/2026): fechar o aviso leva ao Desktop nesta sessão e a próxima abertura tenta o Console de novo.
    const goDesktop = (save) => {
      wantTheme = 'padrao';
      if (save && bridge() && bridge().saveForkTheme) bridge().saveForkTheme('padrao');
      if (forkApi() && forkApi().modeWindow) forkApi().modeWindow('desktop').catch(e => console.warn('[fork:modo] janela:', e.message));
      if (window.FORK_DESKTOP_CSS) window.FORK_DESKTOP_CSS();
      const el = hubEl();
      const desktopOnScreen = activeMode === 'recomp-hub' && !hubWasCleared && el && el.classList.contains('open');
      if (!desktopOnScreen) setLayout('recomp-hub', activeMode !== 'recomp-hub');
      syncCover();
    };
    if (!window.FORK_MODAL) { goDesktop(); return null; }
    let chosen = false;
    const back = window.FORK_MODAL.open({
      className: 'fk-mode-confirm fk-console-failed',
      ariaLabel: t('Não deu para abrir o Console'),
      html: `<div class="fk-mc"><h2>${t('Não deu para abrir o Console')}</h2>
        <p>${t('Uma parte do Modo Console não carregou. Tente de novo ou siga no Modo Desktop.')}</p>
        <div class="fk-mc-actions"><button type="button" class="fk-btn" data-cf="desktop">${t('Ir para o Desktop')}</button>
        <button type="button" class="fk-btn primary" data-cf="retry">${t('Tentar de novo')}</button></div></div>`,
      onClose: () => { if (!chosen) goDesktop(); }
    });
    back.querySelector('[data-cf="retry"]').addEventListener('click', () => {
      chosen = true;
      back._fkClose();
      setTheme('console', false);
    });
    back.querySelector('[data-cf="desktop"]').addEventListener('click', () => {
      chosen = true;
      back._fkClose();
      goDesktop(true);
    });
    padRearm = true;
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, performance.now() + 300);
    setPadFocus(back, back.querySelector('[data-cf="retry"]'));
    return back;
  }

  // Troca de tema sem reiniciar o app. Padrão volta exatamente ao layout de antes.
  function setTheme(id, persist = true) {
    if (!THEMES.includes(id)) id = 'padrao';
    if (persist && bridge() && bridge().saveForkTheme) bridge().saveForkTheme(id);
    const seq = ++themeSeq; // um pedido novo cancela a carga do Console que ainda estiver a caminho
    wantTheme = id;
    if (window.FORK_CURSOR_AUTOHIDE_CTRL) window.FORK_CURSOR_AUTOHIDE_CTRL.setEnabled(id === 'console');
    syncCover();
    if (id === activeTheme) {
      if (id === 'padrao' && activeMode === 'shelf3d') closeVisualOnly(); // fecha o véu se o Console foi cancelado
      return Promise.resolve(id);
    }
    armPad();
    padCooldownUntil = Math.max(padCooldownUntil, performance.now() + 300);
    // [FORK] Troca entre Console e Desktop mantém o perfil ativo sem reabrir "Quem vai jogar?"
    if (persist) window.FORK_ACCOUNT_CHOSEN = true;
    // trocado pela pessoa (persist): Console em tela cheia, Desktop em janela com a barra do Windows
    if (persist && forkApi() && forkApi().modeWindow) forkApi().modeWindow(id === 'console' ? 'console' : 'desktop').catch(e => console.warn('[fork:modo] janela:', e.message));
    if (id === 'padrao') {
      activeTheme = 'padrao';
      if (window.FORK_DESKTOP_CSS) window.FORK_DESKTOP_CSS();
      if (persist && activeMode !== 'recomp-hub') setLayout('recomp-hub'); // o Desktop abre no menu lateral; a Prateleira 3D é extra
      if (window.FORK_CONSOLE_LAUNCH) window.FORK_CONSOLE_LAUNCH.setThemeActive(false);
      ensureLaunchUi(); // DESKTOP-LANCAMENTO D1/D2: a mesma tela de início do Console, também no Desktop
      if (window.FORK_IDLE_FX && window.FORK_IDLE_FX.syncCover) window.FORK_IDLE_FX.syncCover();
      if (window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted()) window.FORK_CONSOLE.unmount();
      if (window.FORK_DESKTOP_PROFILE && window.FORK_DESKTOP_PROFILE.refreshTop) {
        window.FORK_DESKTOP_PROFILE.refreshTop().then(() => { if (window.FORK_DESKTOP_PROFILE.paintTop) window.FORK_DESKTOP_PROFILE.paintTop(); }).catch(() => {});
      }
      const el = hubEl();
      if (activeMode === 'shelf3d') closeVisualOnly();
      else if (el) { el.classList.add('open'); renderActive(); }
      return Promise.resolve(id);
    }
    const stale = () => seq !== themeSeq;
    const el = hubEl();
    const openedForLoad = !!(el && !el.classList.contains('open'));
    if (el && openedForLoad) { el.innerHTML = ''; el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); } // cobre a prateleira 3D enquanto o tema Console carrega
    return loadConsole().then(() => {
      if (stale()) return activeTheme;
      activeTheme = 'console';
      if (window.FORK_CONSOLE_LAUNCH) window.FORK_CONSOLE_LAUNCH.setThemeActive(true);
      if (window.FORK_IDLE_FX && window.FORK_IDLE_FX.syncCover) window.FORK_IDLE_FX.syncCover();
      if (window.FORK_LAYOUT_PLATFORM_HUB) window.FORK_LAYOUT_PLATFORM_HUB.unmount();
      if (window.FORK_LAYOUT_RECOMP_HUB) window.FORK_LAYOUT_RECOMP_HUB.unmount();
      const curEl = hubEl();
      if (curEl) { curEl.innerHTML = ''; curEl.classList.add('open'); curEl.setAttribute('aria-hidden', 'false'); }
      return refreshData().then(() => { if (!stale()) renderActive(); return activeTheme; });
    }).catch(err => {
      console.warn('[fork:theme] o tema Console não carregou:', err.message);
      if (!stale() && activeTheme === 'padrao') consoleLoadFailed(openedForLoad); // aviso por cima do fundo do Orbitals
      return 'padrao';
    });
  }

  function preloadConsole() {
    return loadConsole().catch(err => {
      console.warn('[fork:theme] preload do tema Console:', err.message);
    });
  }

  // [FORK] Abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md): a cena só é buscada com o flag ligado,
  // e fora do boot (scheduleDeferredPolish). Flag desligado, nenhum byte é pedido.
  const bootAnimRef = { p: null };
  const bootAnim3dRef = { p: null };
  let bootAnimLoad = null;
  function preloadBootAnim() {
    if (window.FORK_BOOT_ANIM) return Promise.resolve(window.FORK_BOOT_ANIM);
    if (bootAnimLoad) return bootAnimLoad;
    injectCssOnce('fork/theme/console-boot-anim.css');
    // a cena 3D primeiro: o módulo da animação escolhe entre ela e o palco em CSS
    bootAnimLoad = Promise.all([
      loadScriptOnce('fork/theme/console-boot-3d.js', bootAnim3dRef),
      loadScriptOnce('fork/theme/console-boot-home.js', { p: null })
        .catch(err => console.warn('[fork:theme] consoles de mesa indisponíveis', err.message)),
      loadScriptOnce('fork/theme/console-boot-portable.js', { p: null })
        .catch(err => console.warn('[fork:theme] portáteis indisponíveis:', err.message))
    ])
      .catch(err => console.warn('[fork:theme] cena 3D da abertura não carregou:', err.message))
      .then(() => loadScriptOnce('fork/theme/console-boot-anim.js', bootAnimRef))
      .then(() => window.FORK_BOOT_ANIM || null)
      .catch(err => {
        bootAnimLoad = null;
        console.warn('[fork:theme] abertura por plataforma não carregou:', err.message);
        return null;
      });
    return bootAnimLoad;
  }

  function openProfile(tabId) {
    if (activeTheme === 'console') {
      onReturnFromGameOrPanel();
      if (window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted()) window.FORK_CONSOLE.openProfile(tabId);
      return;
    }
    // no tema Padrão, os acessos do Perfil abrem a tela que já existe para a aba pedida
    openTool(tabId === 'captures' ? 'captures' : 'achievements');
  }

  async function openSessionSummary(req = {}) {
    if (!req || typeof req !== 'object') return false;
    let data = req._hydrated ? req : null;
    const fApi = forkApi();
    if (!data && fApi && typeof fApi.activitySessionSummary === 'function') {
      try {
        data = await fApi.activitySessionSummary(req);
      } catch (e) {
        console.warn('[fork:hub] activitySessionSummary failed:', e.message);
      }
    }
    if (!data || typeof data !== 'object') {
      const sec = Math.max(0, Math.round(Number(req.durationSec) || 0));
      const m = Math.floor(sec / 60);
      const durText = (req.meta && req.meta.durationText) || (sec > 0 && sec < 60 ? '< 1m' : (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`));
      data = {
        gameId: req.gameId || '',
        title: req.title || t('Jogo'),
        platformLabel: (req.meta && req.meta.platformLabel) || '',
        startedAt: Number(req.startedAt) || 0,
        endedAt: Number(req.endedAt) || 0,
        durationText: durText,
        achievementsText: (req.meta && req.meta.achievementsText) || '—',
        capturesText: (req.meta && req.meta.capturesText) || '0',
        capturesCount: Number(req.meta && req.meta.capturesText) || 0,
        lastCaptureThumb: (req.meta && req.meta.lastCaptureThumb) || '',
        saveSynced: !!(req.meta && req.meta.saveSynced)
      };
    }
    if (req.fromGamePage) data = { ...data, hideOpenGame: true };
    if (activeTheme === 'console' && window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted && window.FORK_CONSOLE.isMounted() && typeof window.FORK_CONSOLE.openSessionSummary === 'function') {
      window.FORK_CONSOLE.openSessionSummary(data);
      return true;
    }
    if (window.FORK_NOTIFICATIONS && typeof window.FORK_NOTIFICATIONS.openSessionModal === 'function') {
      window.FORK_NOTIFICATIONS.openSessionModal(data);
      return true;
    }
    return false;
  }

  // [FORK] Onboarding: carrega só se houver o que mostrar; true = tomou a tela
  let onbLoad = null;
  function loadScriptOnce(src, ref) {
    if (ref.p) return ref.p;
    ref.p = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => { ref.p = null; no(new Error(src + ' não carregou')); };
      document.head.appendChild(s);
    });
    return ref.p;
  }
  const lcRef = { p: null }, chkRef = { p: null }, tipRef = { p: null }, gbRef = { p: null };
  async function startOnboarding() {
    const f = forkApi(), st = f && f.onboardingStatus ? await f.onboardingStatus() : null;
    if (!st || !st.show) return false;
    onbLoad = onbLoad || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'fork/onboarding/onboarding-ui.js'; s.onload = ok; s.onerror = () => { onbLoad = null; no(new Error('onboarding-ui.js não carregou')); }; document.head.appendChild(s); });
    await onbLoad;
    if (!window.FORK_LOJAS_CONTAS) await loadScriptOnce('fork/util/lojas-contas.js', lcRef).catch(e => console.warn('[fork:lojas]', e.message)); // sem ele o passo fica sem as lojas
    return window.FORK_ONBOARDING.open(st);
  }
  async function mountOnboardingChecklist(host, opts) {
    const f = forkApi();
    if (!host || !f || !f.onboardingStatus) return false;
    const st = await f.onboardingStatus().catch(() => null);
    if (!st || !st.checklistEligible || st.checklistDismissed) return false;
    await loadScriptOnce('fork/onboarding/onboarding-checklist.js', chkRef).catch(() => {});
    return window.FORK_ONBOARDING_CHECKLIST ? window.FORK_ONBOARDING_CHECKLIST.maybeMount(host, opts) : false;
  }
  async function openOnboardingChecklist(opts) {
    await loadScriptOnce('fork/onboarding/onboarding-checklist.js', chkRef).catch(() => {});
    return window.FORK_ONBOARDING_CHECKLIST ? window.FORK_ONBOARDING_CHECKLIST.openModal(opts) : null;
  }
  async function openGuideButtonModal(opts) {
    await loadScriptOnce('fork/onboarding/guide-button-modal.js', gbRef).catch(() => {});
    return window.FORK_GUIDE_BUTTON_MODAL ? window.FORK_GUIDE_BUTTON_MODAL.open(opts) : null;
  }
  async function mountOnboardingTip(host, area) {
    const f = forkApi();
    if (!host || !area || !f || !f.onboardingStatus) return false;
    const st = await f.onboardingStatus().catch(() => null);
    if (!st || !st.tipsEligible || (st.tipsSeen && st.tipsSeen[area])) return false;
    await loadScriptOnce('fork/onboarding/onboarding-tips.js', tipRef).catch(() => {});
    return window.FORK_ONBOARDING_TIPS ? window.FORK_ONBOARDING_TIPS.maybeMount(host, area) : false;
  }

  syncCover(); // a cobertura existe desde o primeiro quadro, antes do init

  return {
    LAYOUTS,
    startOnboarding,
    mountOnboardingChecklist,
    openOnboardingChecklist,
    openGuideButtonModal,
    mountOnboardingTip,
    applyReducedMotion,
    ensureLuckyTheme,
    init,
    isOpen,
    getLayout: () => activeMode,
    setLayout,
    THEMES,
    getTheme: () => activeTheme,
    setTheme,
    preloadConsole,
    preloadBootAnim,
    toggleTheme: then => (activeTheme === 'console' ? confirmDesktop(then) : setTheme('console')),
    confirmQuit,
    openProfile,
    openLayoutSwitcher,
    openGuide,
    launchById,
    onLaunchStart,
    onLaunchEnd,
    onWindowBackWhilePlaying,
    blockRelaunch,
    ensureLaunchUi,
    openTool,
    openGameById: (gameId, _tab) => {
      const shelves = (bridge() && bridge().getShelves ? bridge().getShelves() : []) || []; // [FORK] abrir jogo pela notificação
      for (const sh of shelves) {
        const found = ((sh && sh.games) || []).find(g => g && g.id === gameId);
        if (found) {
          if (activeTheme === 'console' && window.FORK_CONSOLE && window.FORK_CONSOLE.openGame) {
            window.FORK_CONSOLE.openGame(found, sh);
          } else {
            makeContext().openDetails(found, sh);
          }
          return true;
        }
      }
      return false;
    },
    openSection: sec => {
      if (activeTheme === 'console' && window.FORK_CONSOLE && window.FORK_CONSOLE.goSection) {
        window.FORK_CONSOLE.goSection(sec);
        return;
      }
      openTool(sec);
    },
    openSettings: opts => makeContext().openSettings(opts),
    openMuseum: at => makeContext().openMuseum(at),
    routeDetails: (game, shelf) => {
      if (upstreamDetailsBypass || !game || !desktopOwnsDetails()) return false;
      makeContext().openDetails(game, shelf);
      return true;
    },
    // [FORK] R1 da revisão da 1.28.0: o tour mostra o Details do upstream mesmo no Desktop. Ele pergunta se o Desktop é
    // dono dos detalhes e abre pelo mesmo desvio da reserva (upstreamDetails), que só vale durante a chamada.
    desktopOwnsDetails: () => desktopOwnsDetails(),
    withUpstreamDetails: fn => {
      const was = upstreamDetailsBypass;
      upstreamDetailsBypass = true;
      try { return fn(); } finally { upstreamDetailsBypass = was; }
    },
    openActivity: opts => openTool('activity', opts),
    scanLibrary,
    loadLibraryScan,
    openSessionSummary,
    onLibraryUpdated,
    onReturnFromGameOrPanel,
    ensureInitialFocus,
    syncPadState, isGuideBlocked,
    setGuideActive,
    key,
    pad
  };
})();
