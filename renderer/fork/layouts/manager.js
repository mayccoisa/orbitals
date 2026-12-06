'use strict';
// [FORK] Layout Manager — orchestrates custom layouts (Layout 1/2/3), original 3D shelf,
// unified tools across all layouts, side-by-side visual layout selector, universal modal
// gamepad/keyboard spatial navigation, and strict input/scroll isolation.

window.FORK_HUB = (() => {
  const LAYOUTS = [
    {
      id: 'recomp-hub',
      badge: 'Desktop',
      name: 'Menu lateral',
      desc: 'Menu lateral limpo com Início, Plataformas, Capturas, Atividade, Loja, Notícias e Configurações (com Memory Card integrado).'
    },
    {
      id: 'shelf3d',
      badge: 'Extra',
      name: 'Prateleira 3D',
      desc: 'Prateleira 3D de caixas físicas, com Museu e inspeção de manuais.'
    }
  ];

  const FOCUSABLE_SEL = 'button:not(:disabled), [data-lid], [data-plat], [data-game], [data-nidx], .rc-card, .fk-loc-card, input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)';

  let activeMode = 'shelf3d';
  // [FORK] tema (casca): 'padrao' = Orbitals de hoje, intocado; 'console' = casca e motor de foco do tema Console,
  // carregados sob demanda (renderer/fork/theme/). No Padrão nenhum arquivo do motor entra na página.
  const THEMES = ['padrao', 'console'];
  let activeTheme = 'padrao';
  let consoleLoad = null;
  let themeSeq = 0; // cada setTheme ganha um número; a carga assíncrona do Console só aplica se ainda for o último pedido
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
  let padRearm = true;   // next pad() frame: buttons already held count as held (no edge), see pad()
  let hadPadAtRearm = false; // false when a modal opened with no controller connected yet (D2: 1st press wakes & clicks)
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
    return !!(el && el.classList.contains('open'))
      || !!switcherEl
      || !!getTopModal();
  }

  // ---------- Universal Spatial Focus Navigation (for all modals & Recomp Hub) ----------

  function getFocusable(container) {
    if (!container) return [];
    const nodes = [...container.querySelectorAll(FOCUSABLE_SEL)];
    return nodes.filter(el => {
      if (el.offsetParent === null) return false;
      if (el.closest && el.closest('.fk-loc-card-overlay')) return false;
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

  // Watch modal mount/unmount so ANY modal close (even internal buttons) arms input shields & blurs stale DOM focus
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

  // Strict scroll & pointer isolation: when Guide or any modal is open, nothing leaks to screens underneath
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

  // ---------- Data Refresh & Shared Context ----------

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

  // Sessions are recorded per shelf (all PC games are 'pc'), but the hub shows one card per store
  // (Steam, Epic, GOG…): their numbers are summed here from the per-game totals.
  function withStoreStats(byPlatform, gameStats) {
    const out = { ...byPlatform };
    for (const b of buildSplitPlatforms()) {
      if (!b._realShelf && !b.isVirtualAll) continue;
      let totalSec = 0, sessions = 0, lastMs = 0, gamesPlayed = 0, best = null;
      for (const g of b.games) {
        const st = g && gameStats[g.id];
        if (!st) continue;
        totalSec += st.totalSec || 0;
        sessions += st.sessions || 0;
        if ((st.lastMs || 0) > lastMs) lastMs = st.lastMs;
        gamesPlayed++;
        if (!best || (st.totalSec || 0) > best.totalSec) best = { id: g.id, systemId: b.id, title: g.title, totalSec: st.totalSec || 0, sessions: st.sessions || 0, lastMs: st.lastMs || 0 };
      }
      out[b.id] = { systemId: b.id, totalSec, sessions, gamesPlayed, lastMs, mostPlayed: best };
    }
    return out;
  }

  // [perf] Called on every D-pad step (currentPlatform → getStorePlatforms). Rebuilding wrapped every game of the
  // library each time, so the list is kept until the shelves themselves change (array, game list or its length).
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
  let lojasNI = null, lojasKey = null, lojasSt = null;
  const LR = () => window.FORK_LOJAS_RULES;
  function lojasChanged() { invalidateSplitPlatforms(); renderActive(); }
  function setLojasNI(st) {
    const n = st && st.notInstalled, k = Array.isArray(n) ? n.map(g => g.gameId).join() : null;
    if (k === null || k === lojasKey) return;
    lojasNI = n; lojasKey = k;
    if (LR()) lojasChanged();
  }
  function lojas() {
    if (!lojasSt && LR()) {
      lojasSt = LR().createStore(forkApi(), lojasChanged);
      if (lojasKey === null && forkApi().steamDownloadsState) forkApi().steamDownloadsState().then(setLojasNI, () => {});
    }
    return lojasSt;
  }
  const lojasDo = (m, a, b) => { const st = lojas(); return st ? st[m](a, b) : null; };
  const installGame = g => LR() && LR().installGame(forkApi(), g);
  function buildSplitPlatforms(full) {
    const raw = (bridge() && bridge().getShelves ? bridge().getShelves() : []) || [];
    const sig = shelvesSignature(raw);
    if (!splitMemo || !sameSignature(splitMemo.sig, sig)) {
      const all = buildSplitPlatformsFrom(raw);
      lojasDo('scan', all);
      splitMemo = { sig, all, out: LR() ? LR().installedView(all) : all };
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
    const allGames = [];
    const seenIds = new Set();
    for (const p of out) {
      const realShelf = p._realShelf || p;
      for (const g of p.games || []) {
        if (!g || g.kind === 'random' || seenIds.has(g.id)) continue;
        seenIds.add(g.id);
        // Wrapper on the original object: reads (art, info, title) stay live when app.js fills them in later,
        // so the memoized list below never shows a stale cover.
        const w = Object.create(g);
        w._realShelf = realShelf;
        w._platId = p.id;
        w._platName = p.name || realShelf.name || p.id.toUpperCase();
        allGames.push(w);
      }
    }

    if (allGames.length) {
      out.unshift({
        id: 'all',
        kind: 'all',
        name: 'Toda a Biblioteca',
        games: allGames,
        isVirtualAll: true
      });
    }

    return out;
  }

  function openTool(toolId, opts = {}) {
    // [FORK] Console theme: one screen, one way in. The Guide and the quick menu opened the old windows
    // ("Capturas & Organizador") over the Console (28/11/2026); here each tool opens its Console screen.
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
    if (toolId === 'local' || toolId === 'local-scan') {
      if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) {
        // [FORK] 'local-scan' (the "new games in your folders" notification): opens on the list, already scanned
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

  function openGuide() {
    if (bridge() && bridge().openGuide) bridge().openGuide();
  }

  function launchById(gameId) {
    if (!gameId || !bridge() || !bridge().getShelves) return;
    for (const sh of bridge().getShelves() || []) {
      if (!sh || sh.id === 'home') continue;
      const g = (sh.games || []).find(x => x && x.id === gameId);
      if (g) {
        if (activeTheme === 'console' && window.FORK_CONSOLE_LAUNCH) window.FORK_CONSOLE_LAUNCH.begin(g, sh, makeContext());
        closeVisualOnly();
        bridge().launchGame(g, sh);
        return;
      }
    }
  }

  function makeContext() {
    return {
      getShelves: () => (bridge() && bridge().getShelves ? bridge().getShelves() : []),
      getStorePlatforms: () => buildSplitPlatforms(),
      getStorePlatformsFull: () => buildSplitPlatforms(true),
      installGame,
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
      launchGame: (game, shelf) => {
        if (game && game.installed === false) return installGame(game);
        if (!bridge()) return;
        if (activeTheme === 'console' && window.FORK_CONSOLE_LAUNCH) window.FORK_CONSOLE_LAUNCH.begin(game, shelf, makeContext());
        closeVisualOnly();
        bridge().launchGame(game, shelf);
      },
      openDetails: (game, shelf) => {
        if (!game) return;
        const realShelf = (game && game._realShelf) || (shelf && shelf._realShelf) || shelf;
        // Modo Desktop (PAGINA-JOGO-DESKTOP-PLAN D1, D11): todo jogo aberto vira a página do jogo dentro do menu lateral.
        // Da Prateleira 3D (extra do Desktop) o menu lateral volta sem gravar o layout. Sem a página, o Details do upstream.
        if (activeTheme !== 'console' && window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.openGame) {
          bridge() && bridge().playSfx && bridge().playSfx('open');
          if (window.FORK_MODAL) window.FORK_MODAL.closeAll();
          loadDesktopGame().then(() => {
            if (activeTheme === 'console') return null; // trocou para o Console durante a carga
            if (activeMode === 'recomp-hub' && hubEl() && hubEl().classList.contains('open')) return window.FORK_LAYOUT_RECOMP_HUB.openGame(game, realShelf);
            // monta o menu lateral sem gravar o layout e abre o jogo depois do único refreshData do setLayout
            return Promise.resolve(setLayout('recomp-hub', false)).then(() => {
              if (activeTheme !== 'console' && activeMode === 'recomp-hub') window.FORK_LAYOUT_RECOMP_HUB.openGame(game, realShelf);
            });
          }).catch(err => {
            console.warn('[fork:desktop] página do jogo indisponível, abrindo o Details:', err && err.message);
            if (!bridge()) return;
            closeVisualOnly();
            bridge().openDetails(game, realShelf);
          });
          return;
        }
        if (!bridge()) return;
        closeVisualOnly();
        bridge().openDetails(game, realShelf);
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
    if (persist && bridge() && bridge().saveLayoutMode) {
      bridge().saveLayoutMode(id);
    }
    if (activeTheme === 'console') return; // o layout escolhido volta quando o tema Padrão voltar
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

  // ---------- Side-by-Side Layout Switcher with Live Visual Previews ----------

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
            <div class="fk-lp-tile sel" style="background:linear-gradient(150deg,#e60012,#99000c)"><span>NSW</span><em>Iniciar</em></div>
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
    // [FORK] a Prateleira 3D não aparece aqui: o 3D fica só na Biblioteca do Console (dono, 01/12/2026)
    switcherEl.innerHTML = `
      <div class="fk-modal wide" role="dialog" aria-modal="true" aria-label="Escolher Layout">
        <div class="fk-modal-head">
          <div>
            <h2>Escolher Layout Visual</h2>
            <div style="font-size:12.5px;color:#94a3b8;margin-top:3px">Todas as ferramentas (Toda a Biblioteca, Atividade, Loja, Notícias e Memory Card em Configurações) ficam disponíveis em todos os layouts.</div>
          </div>
          <button type="button" class="fk-btn" data-sw="close">Fechar (Esc / B)</button>
        </div>
        <div class="fk-modal-body">
          <div class="fk-layout-grid">
            ${LAYOUTS.filter(l => l.id !== 'shelf3d').map(l => `
              <button type="button" class="fk-layout-opt ${l.id === activeMode ? 'active' : ''}" data-lid="${l.id}">
                <div class="fk-layout-top">
                  <span class="fk-layout-badge">${l.badge}</span>
                  ${l.id === activeMode ? '<span class="fk-layout-cur">Ativo agora</span>' : ''}
                </div>
                ${previewMarkup(l.id)}
                <b>${l.name}</b>
                <p>${l.desc}</p>
              </button>
            `).join('')}
          </div>
          <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;font-size:12px;color:#94a3b8;padding-top:4px">
            <span><span class="fk-hint-k">← →</span>Escolher layout</span>
            <span><span class="fk-hint-k">Enter / A</span>Aplicar</span>
            <span><span class="fk-hint-k">Esc / B</span>Fechar</span>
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

  // ---------- Keyboard Routing (Strict Top-Modal & Active-Screen Isolation) ----------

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

  // ---------- Gamepad Routing (Universal Modal Nav + Active Layout Isolation) ----------

  let startSelectHeldSince = 0; // [FORK] Start (9) + Select (8) segurando por 3s abre o Guia (ROG Ally)

  function pad(gp, t) {
    const B = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes || [];
    const cooling = t < padCooldownUntil || t < modalKeyShieldUntil;

    // Snapshot & commit ALL button states up-front so early returns NEVER leave stale button edges!
    // a layer just opened/closed, or we weren't polled (hub closed, window unfocused): what is held now
    // was pressed for the previous screen, so it only counts again after a release — EXCEPT when a brand-new
    // controller just woke up on a screen opened before any controller was connected (D2: Chromium only exposes
    // a newly turned-on pad on its first button press, so eating that press broke "Quem vai jogar?").
    const pKey = padKeyOf(gp);
    const freshPad = !seenPads.has(pKey);
    if (freshPad) seenPads.add(pKey);
    const wakeFirstPress = newlyConnectedPads.delete(pKey) && !hadPadAtRearm;
    const stale = (padRearm || t - lastPadT > 1000) && !wakeFirstPress;
    padRearm = false;
    hadPadAtRearm = true;
    lastPadT = t;
    const wasDown = {};
    let anyInput = false;
    for (let i = 0; i < gp.buttons.length; i++) {
      const pressed = B(i);
      if (pressed) anyInput = true;
      // Menu/Guide buttons (8, 9, 16) can pulse on XInput/Steam connect: keep them guarded on freshPad too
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
    const api = forkApi();
    if (api && api.onActivityChanged) {
      api.onActivityChanged(() => refreshData());
    }
    if (api && api.onSteamDownloadsChanged) api.onSteamDownloadsChanged(setLojasNI);
    if (window.FORK_NOTIFICATIONS) window.FORK_NOTIFICATIONS.mount();
    refreshData();
    if (initialMode && initialMode !== 'shelf3d') {
      setLayout(initialMode, false);
    }
    if (initialTheme === 'console') setTheme('console', false);
  }

  // ---------- [FORK] Tema Console: carga sob demanda e tradução de input em ações ----------

  const CONSOLE_CSS = [
    'fork/theme/console.css',
    'fork/theme/console-b.css',
    'fork/theme/console-collections.css',
    'fork/theme/console-repack.css',
    'fork/theme/console-launch.css',
    'fork/theme/console-game-overview.css',
    'fork/theme/console-manual.css',
    'fork/theme/console-mods.css',
    'fork/theme/console-store.css',
    'fork/theme/console-captures.css',
    'fork/theme/console-saves.css',
    'fork/theme/console-settings.css',
    'fork/theme/console-friends.css'
  ];
  const CONSOLE_JS = [
    'fork/theme/focus-engine.js',
    'fork/util/lojas-rules.js',
    'fork/theme/console-home.js',
    'fork/theme/console-collections.js',
    'fork/theme/console-repack.js',
    'fork/theme/console-vgrid.js',
    'fork/theme/default-covers.js',
    'fork/theme/console-library.js',
    'fork/theme/game-status.js',
    'fork/theme/console-game.js',
    'fork/theme/console-game-overview.js',
    'fork/theme/console-status-menu.js',
    'fork/theme/game-title-clean.js',
    'fork/theme/console-osk.js',
    'fork/theme/console-game-menu.js',
    'fork/theme/console-image-search.js',
    'fork/theme/console-manual.js',
    'fork/theme/console-mods.js',
    'fork/theme/console-notifications.js',
    'fork/theme/console-friends.js',
    'fork/theme/console-search.js',
    'fork/theme/console-profile.js',
    'fork/theme/console-achievements.js',
    'fork/theme/console-captures.js',
    'fork/theme/console-saves.js',
    'fork/theme/console-news.js',
    'fork/theme/console-store.js',
    'fork/theme/console-launch.js',
    'fork/theme/console-settings-native.js',
    'fork/theme/console-settings.js',
    'fork/accounts/accounts-ui.js',
    'fork/theme/console.js'
  ];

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

  // [FORK] Modo Desktop: página do jogo (PAGINA-JOGO-DESKTOP-PLAN), carregada na primeira vez que um jogo abre.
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
      .then(() => add('script', { src: 'fork/util/achievement-rules.js' }))
      .then(() => add('script', { src: 'fork/desktop/desktop-game-rules.js' }))
      .then(() => (LR() ? null : add('script', { src: 'fork/util/lojas-rules.js' })))
      .then(() => (window.FORK_CONSOLE_MANUAL ? null : add('script', { src: 'fork/theme/console-manual.js' }))) // mergeManualSources e PDF
      .then(() => (window.FORK_CONSOLE_MODS ? null : add('script', { src: 'fork/theme/console-mods.js' }))) // conflictSummary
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
    const ax = gp.axes || [];
    if (cooling) { consoleHeld.dir = ''; return; }
    // Capas 3D: o analógico direito gira a caixa da frente enquanto está inclinado (só ela; a fileira não se mexe)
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

  // [FORK] Capas 3D na Biblioteca (docs/BIBLIOTECA-3D-PLAN.md): liga e desliga em Configurações (ui.lib3d); a vista é do console-library.js
  function lib3dOn() {
    const c = bridge() && bridge().getConfig && bridge().getConfig();
    return !(c && c.ui && c.ui.lib3d === false);
  }

  // [FORK] Fechar no Modo Console: pergunta se quer ir para o Modo Desktop ou encerrar o Orbitals por completo
  function confirmQuit() {
    if (!window.FORK_MODAL) {
      if (window.boxshelf && window.boxshelf.quit) window.boxshelf.quit('Fechar Orbitals');
      return null;
    }
    const back = window.FORK_MODAL.open({
      className: 'fk-mode-confirm',
      ariaLabel: 'Fechar o Orbitals?',
      html: `<div class="fk-mc"><h2>O que você quer fazer?</h2>
        <p>Você pode ir para o <b>Modo Desktop</b> (janela com a barra do Windows) ou <b>encerrar o Orbitals</b> por completo.</p>
        <div class="fk-mc-actions">
          <button type="button" class="fk-btn" data-mq="cancel">Cancelar</button>
          <button type="button" class="fk-btn primary" data-mq="desktop">Ir para o Modo Desktop</button>
          <button type="button" class="fk-btn" data-mq="quit" style="border-color:rgba(248,113,113,0.45);color:#fca5a5">Encerrar o Orbitals</button>
        </div></div>`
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

  // Modo Desktop pelo Guia (dono, 01/12/2026): pede confirmação antes. Confirmado, o Orbitals sai da tela cheia e o Windows
  // volta com a Área de Trabalho e a barra de tarefas (fork:mode:window abre o Explorer, se o Iniciar como console o deixou fechado)
  function confirmDesktop() {
    if (!window.FORK_MODAL) return setTheme('padrao');
    const back = window.FORK_MODAL.open({
      className: 'fk-mode-confirm',
      ariaLabel: 'Ir para o Modo Desktop?',
      html: `<div class="fk-mc"><h2>Ir para o Modo Desktop?</h2>
        <p>O Orbitals sai da tela cheia e abre numa janela, com a Área de Trabalho e a barra de tarefas do Windows, para usar com mouse e teclado.</p>
        <p>Para voltar, abra o Guia e escolha Modo Console.</p>
        <div class="fk-mc-actions"><button type="button" class="fk-btn" data-mc="stay">Ficar no Console</button>
        <button type="button" class="fk-btn primary" data-mc="go">Ir para o Desktop</button></div></div>`
    });
    back.querySelector('[data-mc="stay"]').addEventListener('click', () => back._fkClose());
    back.querySelector('[data-mc="go"]').addEventListener('click', () => { back._fkClose(); setTheme('padrao'); });
    padRearm = true;
    modalKeyShieldUntil = Math.max(modalKeyShieldUntil, performance.now() + 300);
    setPadFocus(back, back.querySelector('[data-mc="go"]'));
    return back;
  }

  // Troca de tema sem reiniciar o app. Padrão volta exatamente ao layout de antes.
  function setTheme(id, persist = true) {
    if (!THEMES.includes(id)) id = 'padrao';
    if (persist && bridge() && bridge().saveForkTheme) bridge().saveForkTheme(id);
    const seq = ++themeSeq; // um pedido novo cancela a carga do Console que ainda estiver a caminho
    if (id === activeTheme) {
      if (id === 'padrao' && activeMode === 'shelf3d') closeVisualOnly(); // fecha o véu de carregamento se Console foi cancelado antes de terminar
      return Promise.resolve(id);
    }
    padRearm = true;
    padCooldownUntil = Math.max(padCooldownUntil, performance.now() + 300);
    // trocado pela pessoa (persist): Console em tela cheia, Desktop em janela com a barra do Windows
    if (persist && forkApi() && forkApi().modeWindow) forkApi().modeWindow(id === 'console' ? 'console' : 'desktop').catch(e => console.warn('[fork:modo] janela:', e.message));
    if (id === 'padrao') {
      activeTheme = 'padrao';
      if (window.FORK_DESKTOP_CSS) window.FORK_DESKTOP_CSS();
      if (persist && activeMode !== 'recomp-hub') setLayout('recomp-hub'); // o Desktop abre no menu lateral; a Prateleira 3D é extra
      if (window.FORK_CONSOLE_LAUNCH) window.FORK_CONSOLE_LAUNCH.setThemeActive(false);
      if (window.FORK_IDLE_FX && window.FORK_IDLE_FX.syncCover) window.FORK_IDLE_FX.syncCover();
      if (window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted()) window.FORK_CONSOLE.unmount();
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
      if (!stale() && openedForLoad && activeTheme === 'padrao' && activeMode === 'shelf3d') closeVisualOnly();
      console.warn('[fork:theme] mantendo o tema Padrão:', err.message);
      return 'padrao';
    });
  }

  function preloadConsole() {
    return loadConsole().catch(err => {
      console.warn('[fork:theme] preload do tema Console:', err.message);
    });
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
        title: req.title || 'Jogo',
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

  // [FORK] Onboarding: loads its screen only when there is one to show; true = it took the screen
  let onbLoad = null;
  async function startOnboarding() {
    const f = forkApi(), st = f && f.onboardingStatus ? await f.onboardingStatus() : null;
    if (!st || !st.show) return false;
    onbLoad = onbLoad || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'fork/onboarding/onboarding-ui.js'; s.onload = ok; s.onerror = () => { onbLoad = null; no(new Error('onboarding-ui.js não carregou')); }; document.head.appendChild(s); });
    await onbLoad;
    return window.FORK_ONBOARDING.open(st);
  }

  return {
    LAYOUTS,
    startOnboarding,
    init,
    isOpen,
    getLayout: () => activeMode,
    setLayout,
    THEMES,
    getTheme: () => activeTheme,
    setTheme,
    preloadConsole,
    toggleTheme: () => (activeTheme === 'console' ? confirmDesktop() : setTheme('console')),
    confirmQuit,
    openProfile,
    openLayoutSwitcher,
    openGuide,
    launchById,
    openTool,
    openGameById: (gameId, _tab) => {
      const shelves = (bridge() && bridge().getShelves ? bridge().getShelves() : []) || []; // [FORK] getShelves() não existia aqui: abrir jogo pela notificação dava ReferenceError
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
    openActivity: opts => openTool('activity', opts),
    openSessionSummary,
    onLibraryUpdated,
    onReturnFromGameOrPanel,
    ensureInitialFocus,
    syncPadState,
    setGuideActive,
    key,
    pad
  };
})();
