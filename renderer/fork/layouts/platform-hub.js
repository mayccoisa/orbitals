'use strict';
// [FORK] Layout 1 — Platform Hub (Carrossel de Plataformas -> Biblioteca da Plataforma)
// Persistent DOM architecture: zero DOM destruction on left/right/up/down navigation,
// GPU-composited 60fps sliding track, debounced 2-layer backdrop crossfade, and authentic brand logos.

window.FORK_LAYOUT_PLATFORM_HUB = (() => {
  const esc = window.FORK_ESC; // [FORK] util/esc.js, loaded first
  let searchTimer = null; // the grid is rebuilt once the user stops typing, not on every key
  const fmt = s => window.FORK_ACTIVITY ? window.FORK_ACTIVITY.fmtDuration(s) : `${Math.round((s || 0) / 60)} min`;

  const KNOWN_LOGOS = new Set([
    'pc', 'steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'battlenet',
    'ps5', 'ps4', 'ps3', 'ps2', 'psx', 'psp', 'sw', 'sw2',
    'x360', 'xbox', 'gc', 'wii', 'wiiu', 'n3ds', 'n64', 'gba',
    'gb', 'gbc', 'nds', 'snes', 'nes', 'mastersystem', 'megadrive',
    'dreamcast', 'saturn', 'arcade', 'media'
  ]);

  function hardwareFallbackSvg(id, accent) {
    const c = accent || '#3b82f6';
    if (id === 'all') {
      return `<svg viewBox="0 0 260 180" fill="none">
        <rect x="34" y="24" width="84" height="58" rx="12" fill="#0f172a" stroke="#2dd4bf" stroke-width="3.5"/>
        <rect x="132" y="24" width="94" height="58" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="3.5"/>
        <rect x="34" y="96" width="94" height="58" rx="12" fill="#0f172a" stroke="#818cf8" stroke-width="3.5"/>
        <rect x="142" y="96" width="84" height="58" rx="12" fill="#0f172a" stroke="#34d399" stroke-width="3.5"/>
        <circle cx="76" cy="53" r="14" fill="rgba(45,212,191,0.2)" stroke="#2dd4bf" stroke-width="2.5"/>
        <path d="M163 53h32M179 39v28" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
        <rect x="54" y="118" width="54" height="14" rx="7" fill="rgba(129,140,248,0.28)" stroke="#818cf8" stroke-width="2"/>
        <circle cx="184" cy="125" r="14" fill="rgba(52,211,153,0.22)" stroke="#34d399" stroke-width="2.5"/>
      </svg>`;
    }
    if (id === 'local') {
      return `<svg viewBox="0 0 260 180" fill="none">
        <rect x="44" y="24" width="172" height="132" rx="22" fill="#062c24" stroke="#10b981" stroke-width="4"/>
        <path d="M92 24h76v12a6 6 0 0 1-6 6H98a6 6 0 0 1-6-6V24z" fill="#34d399"/>
        <path d="M98 70h64c13 0 22 9 25 22l3 16c2 9-5 17-14 17-5 0-9-2-12-6l-6-8h-56l-6 8c-3 4-7 6-12 6-9 0-16-8-14-17l3-16c3-13 12-22 25-22z" fill="#ecfdf5"/>
        <path d="M98 87v14M91 94h14" stroke="#064e3b" stroke-width="5" stroke-linecap="round"/>
        <circle cx="156" cy="89" r="3.6" fill="#064e3b"/>
        <circle cx="164" cy="96" r="3.6" fill="#10b981"/>
        <circle cx="148" cy="96" r="3.6" fill="#0ea5e9"/>
        <circle cx="156" cy="103" r="3.6" fill="#064e3b"/>
        <rect x="96" y="138" width="68" height="6" rx="3" fill="#34d399"/>
      </svg>`;
    }
    if (id === 'pc') {
      return `<svg viewBox="0 0 260 180" fill="none">
        <rect x="24" y="24" width="132" height="86" rx="8" fill="#0f172a" stroke="#64748b" stroke-width="4"/>
        <rect x="32" y="32" width="116" height="70" rx="4" fill="${c}" opacity="0.26"/>
        <path d="M74 110h32l8 16H66z" fill="#475569"/>
        <rect x="52" y="126" width="76" height="6" rx="3" fill="#64748b"/>
        <rect x="172" y="18" width="66" height="122" rx="8" fill="#111827" stroke="#64748b" stroke-width="3.5"/>
        <circle cx="205" cy="52" r="15" stroke="${c}" stroke-width="3" fill="rgba(59,130,246,0.16)"/>
        <circle cx="205" cy="94" r="15" stroke="#a855f7" stroke-width="3" fill="rgba(168,85,247,0.16)"/>
        <rect x="44" y="144" width="112" height="14" rx="4" fill="#1e293b" stroke="#475569" stroke-width="2"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 260 180" fill="none">
      <rect x="36" y="48" width="188" height="76" rx="14" fill="#111827" stroke="${c}" stroke-width="3.5"/>
      <rect x="54" y="66" width="96" height="10" rx="5" fill="${c}" opacity="0.7"/>
      <circle cx="192" cy="86" r="14" fill="${c}" opacity="0.25" stroke="${c}" stroke-width="3"/>
      <rect x="78" y="132" width="104" height="10" rx="5" fill="#1f2937"/>
    </svg>`;
  }

  let root = null;
  let ctx = null;
  let dom = null; // persistent DOM refs
  let bgTimer = 0;
  let bgCurUrl = '';
  let bgSlot = 0; // alternates 0 (bgA) / 1 (bgB)
  let wheelLockAt = 0;
  let lastMoveAt = 0;
  let sideTimer = null; // [perf] side panel drawn when D-pad moves pause

  const MODS = [
    { id: 'home', label: 'Início', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>' },
    { id: 'platforms', label: 'Plataformas', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="2" y="6" width="20" height="12" rx="3"/><path d="M7 12h4M9 10v4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>' },
    { id: 'captures', label: 'Capturas', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>' },
    { id: 'activity', label: 'Atividade', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M4 19V5M4 19h16M8 15v-4M13 15V8M18 15v-6"/></svg>' },
    { id: 'achievements', label: 'Conquistas', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>' },
    { id: 'store', label: 'Loja', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>' },
    { id: 'news', label: 'Notícias', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M4 5h14v14H4z"/><path d="M18 9h2a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2h-1"/><path d="M8 9h6M8 13h6M8 17h4"/></svg>' },
    { id: 'settings', label: 'Configurações', action: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' }
  ];

  let state = {
    mod: 'home', // 'home' | 'platforms' | 'library' | 'captures' | 'activity' | 'store' | 'news' | 'saves'
    storeSubTab: '',
    level: 'platforms', // inside 'platforms' mod: 'platforms' | 'games'
    platIdx: 0,
    gameIdx: 0,
    search: '',
    sort: 'az',
    editorOpen: false,
    builtLevel: '',
    builtSig: '',
    gamesList: []
  };

  function getPlatforms() {
    if (ctx && ctx.getStorePlatforms) return ctx.getStorePlatforms();
    return (ctx.getShelves() || []).filter(s => s && s.id !== 'home' && Array.isArray(s.games) && s.games.length > 0);
  }

  function currentPlatform() {
    const list = getPlatforms();
    if (!list.length) return null;
    if (state.platIdx >= list.length) state.platIdx = list.length - 1;
    if (state.platIdx < 0) state.platIdx = 0;
    return list[state.platIdx];
  }

  function resolveLiveTitle(gameId, fallbackTitle) {
    for (const sh of (ctx.getShelves() || [])) {
      for (const g of sh.games || []) {
        if (g && g.id === gameId && g.title) return g.title;
      }
    }
    return fallbackTitle || gameId;
  }

  // [perf] Search ignores accents and case ("pokemon" finds "Pokémon"); titles normalized once (util/lazy-covers.js).
  const normTitle = s => window.FORK_LAZY_COVERS.norm(s);
  const titleCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
  const byTitle = (a, b) => titleCollator.compare(String(a.title || ''), String(b.title || ''));

  function filteredGames(shelf) {
    if (!shelf) return [];
    const stats = ctx.getGameStats() || {};
    const favs = new Set(((ctx.getConfig() && ctx.getConfig().ui && ctx.getConfig().ui.favorites) || []));
    const q = normTitle(state.search.trim());
    let list = q ? (shelf.games || []).filter(g => normTitle(g.title).includes(q)) : (shelf.games || []);
    if (state.sort === 'fav') list = list.filter(g => favs.has(g.id));
    const copy = list.slice();
    if (state.sort === 'played') {
      copy.sort((a, b) => ((stats[b.id] && stats[b.id].totalSec) || 0) - ((stats[a.id] && stats[a.id].totalSec) || 0) || byTitle(a, b));
    } else if (state.sort === 'recent') {
      copy.sort((a, b) => ((stats[b.id] && stats[b.id].lastMs) || 0) - ((stats[a.id] && stats[a.id].lastMs) || 0) || byTitle(a, b));
    } else {
      copy.sort(byTitle);
    }
    return copy;
  }

  // [perf] Grid covers: only art the game already has; placeholders drawn as cards come on screen (util/lazy-covers.js).
  const LAZY = window.FORK_LAZY_COVERS;
  const realArtOf = g => LAZY.realArtOf(g);
  let genWatch = null;
  function stopGenCovers() { if (genWatch) { genWatch.stop(); genWatch = null; } }
  function watchGenCovers() {
    stopGenCovers();
    if (!dom || !dom.gamesGrid || !ctx || !ctx.getCoverUrl) return;
    genWatch = LAZY.watch(dom.gamesGrid, el => { const card = el.closest('.fk-game-card'); return card ? state.gamesList[Number(card.dataset.gidx)] : null; }, g => (g ? ctx.getCoverUrl(g) : ''));
  }

  function coverOf(g) {
    if (!g) return '';
    if (ctx && ctx.getCoverUrl) return ctx.getCoverUrl(g) || '';
    return (g.art && (g.art.front || g.art.hero || (g.art.manual && g.art.manual[0]) || g.art.icon))
      || (g.info && (g.info.bg || (g.info.shots && g.info.shots[0]))) || '';
  }

  function pickBackdrop(shelf, game, meta) {
    if (game) {
      const u = (game.art && (game.art.hero || game.art.front)) || (game.info && (game.info.bg || (game.info.shots && game.info.shots[0]))) || coverOf(game);
      if (u) return u;
    }
    if (meta && meta.bgArt) return meta.bgArt;
    if (shelf && shelf.games && shelf.games.length) {
      const pStats = (ctx.getPlatformStats() || {})[shelf.id];
      const topId = pStats && pStats.mostPlayed && pStats.mostPlayed.id;
      const topGame = topId ? shelf.games.find(g => g.id === topId) : null;
      const sample = topGame || shelf.games.find(g => (g.info && g.info.bg) || (g.art && (g.art.hero || g.art.front))) || shelf.games[0];
      if (sample) return (sample.info && sample.info.bg) || (sample.art && (sample.art.hero || sample.art.front)) || coverOf(sample) || '';
    }
    return '';
  }

  // Smooth 2-layer debounced crossfade so rapid scrolling never stalls image decode
  function scheduleBackdrop(url, immediate = false) {
    clearTimeout(bgTimer);
    const apply = () => {
      if (!dom) return;
      if (url === bgCurUrl) return;
      bgCurUrl = url || '';
      const nextSlot = 1 - bgSlot;
      const nextImg = nextSlot === 0 ? dom.bgA : dom.bgB;
      const prevImg = bgSlot === 0 ? dom.bgA : dom.bgB;
      if (!bgCurUrl) {
        nextImg.classList.remove('show');
        prevImg.classList.remove('show');
        return;
      }
      bgSlot = nextSlot;
      nextImg.onload = () => {
        nextImg.classList.add('show');
        prevImg.classList.remove('show');
      };
      nextImg.src = bgCurUrl;
      if (nextImg.complete && nextImg.naturalWidth > 0) {
        nextImg.classList.add('show');
        prevImg.classList.remove('show');
      }
    };
    if (immediate) apply();
    else bgTimer = setTimeout(apply, 110);
  }

  let unsubUpdater = null;
  let repackVisible = false;
  let unsubRepackAccess = null;
  function applyRepackAccess(st) {
    repackVisible = !!(st && st.visible);
    const btn = dom && dom.content && dom.content.querySelector('#fkPlatRepacks');
    if (btn) btn.hidden = !repackVisible;
    if (!repackVisible && state.mod === 'repacks') setMod('platforms');
  }

  function ensureShell() {
    if (dom && root.contains(dom.top)) return;
    if (unsubUpdater) { unsubUpdater(); unsubUpdater = null; }
    bgCurUrl = '';
    root.innerHTML = `
      <div class="fk-bg">
        <img id="fkBgA" alt="">
        <img id="fkBgB" alt="">
        <div class="fk-bg-grad"></div>
      </div>
      <header class="fk-top" id="fkTop">
        <div class="fk-brand-mark" id="fkBrandHome" title="Voltar ao Início">
          ${window.ORBITALS_BRAND ? window.ORBITALS_BRAND.mark() : 'Orbitals'}
        </div>
        <nav class="fk-top-nav" id="fkTopNav" aria-label="Menu Principal">
          ${MODS.map(m => `<button type="button" class="fk-nav-tab ${state.mod === m.id ? 'active' : ''}" data-mod="${m.id}">${m.icon}<span>${m.label}</span></button>`).join('')}
        </nav>
        <div class="fk-top-right">
          ${window.FORK_NOTIFICATIONS ? window.FORK_NOTIFICATIONS.bellHtml('fk-pill fk-notif-btn') : ''}
          <button type="button" class="fk-pill" data-top="music" data-fk-music-btn title="Música · YouTube Music e Spotify">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            <span>Música</span>
          </button>
          <button type="button" class="fk-pill" data-top="steam-downloads" data-fk-steam-dl-btn title="Downloads e atualizações da Steam">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
            <span>Downloads</span>
            <span class="fk-notif-badge" data-fk-steam-dl-badge hidden>0</span>
          </button>
          <button type="button" class="fk-pill fk-ver-pill-btn" id="fkTopUpdateBtn" data-top="update" hidden title="Verificar atualizações do Orbitals Game">
            <svg id="fkTopUpdateIco" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 4v10m0 0-4-4m4 4 4-4M5 18h14"/></svg>
            <span id="fkTopUpdateTxt">v1.0.0</span>
          </button>
          <button type="button" class="fk-pill" data-top="guide" title="Abrir Guia Rápido: Bluetooth, Volume, FPS (Home)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>
            <span>Guia</span>
          </button>
          <button type="button" class="fk-pill" data-top="layouts" title="Trocar Layout (L)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>
            <span>Layouts</span>
          </button>
          <span class="fk-clock" id="fkClock"></span>
        </div>
      </header>
      <div id="fkContent" style="position:relative;z-index:2;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;overflow:hidden"></div>
    `;
    dom = {
      bgA: root.querySelector('#fkBgA'),
      bgB: root.querySelector('#fkBgB'),
      top: root.querySelector('#fkTop'),
      topNav: root.querySelector('#fkTopNav'),
      clock: root.querySelector('#fkClock'),
      content: root.querySelector('#fkContent')
    };

    root.querySelector('#fkBrandHome').addEventListener('click', () => setMod('home'));
    root.querySelectorAll('[data-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mod;
        if (id === 'settings') return ctx.openSettings();
        setMod(id);
      });
    });
    root.querySelectorAll('[data-top]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.top === 'layouts') ctx.openLayoutSwitcher();
        else if (btn.dataset.top === 'guide' && ctx.openGuide) ctx.openGuide();
        else if (btn.dataset.top === 'music') openMusic();
        else if (btn.dataset.top === 'steam-downloads') openDownloads();
        else if (btn.dataset.top === 'update' && window.FORK_UPDATER) {
          const cur = window.FORK_UPDATER.getState();
          window.FORK_UPDATER.openModal({ checkNow: !(cur && cur.hasUpdate) });
        }
      });
    });

    const syncUpdBtn = st => {
      const b = root && root.querySelector('#fkTopUpdateBtn');
      const t = root && root.querySelector('#fkTopUpdateTxt');
      const ico = root && root.querySelector('#fkTopUpdateIco');
      if (!b || !t) return;
      const hasUpd = !!(st && st.hasUpdate && st.latestVersion);
      const curVer = st && st.currentVersion ? String(st.currentVersion) : '';
      b.hidden = !hasUpd && !curVer;
      b.classList.toggle('fk-upd-pill-btn', hasUpd);
      b.classList.toggle('fk-ver-pill-btn', !hasUpd);
      if (ico) ico.style.display = hasUpd ? '' : 'none';
      if (hasUpd) {
        t.textContent = `Atualizar v${st.latestVersion}`;
        b.title = `Nova versão v${st.latestVersion} disponível — clique para ver as novidades`;
      } else if (curVer) {
        t.textContent = `v${curVer}`;
        b.title = `Orbitals Game v${curVer} — clique para verificar atualizações`;
      }
    };
    if (window.FORK_UPDATER) {
      syncUpdBtn(window.FORK_UPDATER.getState());
      unsubUpdater = window.FORK_UPDATER.onChange(syncUpdBtn);
    }
    if (window.FORK_STEAM_DOWNLOADS) {
      window.FORK_STEAM_DOWNLOADS.syncToolbarButtons();
    }
    if (window.FORK_MUSIC_HUB) {
      window.FORK_MUSIC_HUB.syncToolbarButtons();
    }

    // Smooth mouse-wheel horizontal browsing ONLY on Platform Carousel (never leaks to other modules/modals)
    root.addEventListener('wheel', e => {
      if (document.querySelector('.fk-modal-backdrop')) return;
      if (state.mod !== 'platforms' || state.level !== 'platforms' || state.editorOpen) return;
      e.stopPropagation();
      const now = performance.now();
      if (now - wheelLockAt < 110) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) > 12) {
        wheelLockAt = now;
        movePlatform(d > 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  function syncTopNav() {
    if (!dom || !dom.topNav) return;
    dom.topNav.querySelectorAll('[data-mod]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mod === state.mod);
    });
  }

  function shelfForGame(g, shelf) {
    return (g && g._realShelf) || (shelf && shelf._realShelf) || shelf;
  }

  function openPlatform(platId) {
    if (!ctx) return;
    const list = getPlatforms();
    const idx = list.findIndex(p => p && p.id === platId);
    state.mod = 'platforms';
    if (idx >= 0) {
      state.platIdx = idx;
      state.level = 'games';
      state.gameIdx = 0;
      state.search = '';
      state.builtSig = '';
    } else {
      state.level = 'platforms';
      state.builtSig = '';
    }
    ctx.playSfx && ctx.playSfx('open');
    syncTopNav();
    render();
  }

  function setMod(nextMod, subArg = '') {
    if (nextMod === 'settings') { ctx && ctx.openSettings && ctx.openSettings(); return; }
    if (nextMod === 'saves' || nextMod === 'memcard') { ctx && ctx.openTool && ctx.openTool('memcard'); return; }
    if (nextMod === 'library' || nextMod === 'all') { openPlatform('all'); return; }
    if (nextMod === 'local') {
      const list = getPlatforms();
      if (list.some(p => p && p.id === 'local')) openPlatform('local');
      else if (ctx && ctx.openTool) ctx.openTool('local', { tab: 'scan' });
      return;
    }
    if (nextMod === 'repacks') {
      if (!repackVisible) return;
      state.mod = 'repacks';
      state.builtSig = '';
      ctx && ctx.playSfx && ctx.playSfx('tick');
      syncTopNav();
      render();
      return;
    }
    if (!MODS.some(m => m.id === nextMod && !m.action)) return;
    if (nextMod === 'store' && subArg) state.storeSubTab = subArg;
    if (nextMod === state.mod && state.builtLevel && !subArg) {
      if (nextMod === 'platforms' && state.level === 'games') {
        backToPlatforms();
      }
      return;
    }
    state.mod = nextMod;
    if (nextMod === 'platforms') {
      state.level = 'platforms';
      state.builtSig = '';
    }
    ctx && ctx.playSfx && ctx.playSfx('tick');
    syncTopNav();
    render();
  }

  function updateTopBar() {
    if (!dom || !dom.clock) return;
    dom.clock.textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function openPlatformEditor(shelf) {
    state.editorOpen = true;
    const old = document.getElementById('fkPlatEditor');
    if (old) old.remove();

    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back.id = 'fkPlatEditor';

    const closeEd = () => { back.remove(); state.editorOpen = false; };
    back._fkClose = closeEd;
    back.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    back.addEventListener('click', e => { if (e.target === back) closeEd(); });

    const draw = () => {
      const metaAll = ctx.getPlatformMeta() || {};
      const meta = metaAll[shelf.id] || { name: shelf.name, description: '', accent: '#2563eb', cardFit: 'cover' };
      const slotCard = (slot, title, imgUrl) => `
        <div class="fk-art-slot">
          <div style="font-size:12px;font-weight:700;color:#e2e8f0">${title}</div>
          <div class="fk-art-preview">
            ${imgUrl ? `<img src="${esc(imgUrl)}" alt="">` : '<span>Logo oficial padrão</span>'}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="fk-btn primary small" data-pick="${slot}" style="flex:1">Escolher imagem…</button>
            ${imgUrl ? `<button type="button" class="fk-btn small" data-clear="${slot}">Padrão</button>` : ''}
          </div>
        </div>
      `;

      back.innerHTML = `
        <div class="fk-modal narrow" role="dialog" aria-modal="true">
          <div class="fk-modal-head">
            <h2>Personalizar plataforma · ${esc(meta.name)}</h2>
            <button type="button" class="fk-btn" data-ed="close">Fechar</button>
          </div>
          <div class="fk-modal-body">
            <div class="fk-art-slots">
              ${slotCard('card', 'Capa do console (Carrossel)', meta.cardArt)}
              ${slotCard('hardware', 'Hardware (Canto inferior)', meta.hardwareArt)}
              ${slotCard('bg', 'Papel de parede (Fundo)', meta.bgArt)}
            </div>

            <div style="display:grid;grid-template-columns:1fr 180px 140px;gap:12px">
              <div class="fk-field">
                <label>Nome exibido</label>
                <input id="fkEdName" type="text" value="${esc(meta.name)}">
              </div>
              <div class="fk-field">
                <label>Ajuste da capa</label>
                <select id="fkEdFit">
                  <option value="cover" ${meta.cardFit !== 'contain' ? 'selected' : ''}>Preencher quadrado</option>
                  <option value="contain" ${meta.cardFit === 'contain' ? 'selected' : ''}>Mostrar logo inteiro</option>
                </select>
              </div>
              <div class="fk-field">
                <label>Cor (Hex)</label>
                <input id="fkEdAccent" type="text" value="${esc(meta.accent || '#2563eb')}">
              </div>
            </div>

            <div class="fk-field">
              <label>Descrição em destaque</label>
              <textarea id="fkEdDesc">${esc(meta.description || '')}</textarea>
            </div>

            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <button type="button" class="fk-btn" data-ed="openArt">Abrir pasta platform-art</button>
              <div style="display:flex;gap:8px">
                <button type="button" class="fk-btn" data-ed="close">Cancelar</button>
                <button type="button" class="fk-btn primary" data-ed="save">Salvar alterações</button>
              </div>
            </div>
          </div>
        </div>
      `;

      back.querySelectorAll('[data-ed="close"]').forEach(b => b.addEventListener('click', closeEd));
      back.querySelector('[data-ed="openArt"]').addEventListener('click', () => {
        window.boxshelf && window.boxshelf.fork && window.boxshelf.fork.openPlatformArtDir();
      });
      back.querySelectorAll('[data-pick]').forEach(b => {
        b.addEventListener('click', async () => {
          const ok = await ctx.pickPlatformImage(shelf.id, b.dataset.pick);
          if (ok) { state.builtSig = ''; draw(); render(); }
        });
      });
      back.querySelectorAll('[data-clear]').forEach(b => {
        b.addEventListener('click', async () => {
          await ctx.clearPlatformImage(shelf.id, b.dataset.clear);
          state.builtSig = '';
          draw();
          render();
        });
      });
      back.querySelector('[data-ed="save"]').addEventListener('click', async () => {
        const patch = {
          name: back.querySelector('#fkEdName').value,
          description: back.querySelector('#fkEdDesc').value,
          accent: back.querySelector('#fkEdAccent').value,
          cardFit: back.querySelector('#fkEdFit').value
        };
        await ctx.savePlatformMeta(shelf.id, patch);
        state.builtSig = '';
        closeEd();
        render();
      });
    };

    draw();
    document.body.appendChild(back);
  }

  // ---------- LEVEL 1: Persistent Platform Carousel (ZERO DOM rebuild on move!) ----------

  function buildPlatformsDOM() {
    ensureShell();
    const platforms = getPlatforms();
    const metaAll = ctx.getPlatformMeta() || {};
    const sig = 'P|' + platforms.map(p => `${p.id}:${p.games.length}:${(metaAll[p.id] && metaAll[p.id].cardArt) || ''}:${(metaAll[p.id] && metaAll[p.id].name) || ''}:${(metaAll[p.id] && metaAll[p.id].cardFit) || ''}`).join('|');

    if (state.builtLevel === 'platforms' && state.builtSig === sig && dom.track) {
      syncPlatformSelection(false);
      return;
    }

    state.builtLevel = 'platforms';
    state.builtSig = sig;

    if (!platforms.length) {
      dom.content.innerHTML = `
        <div style="display:grid;place-items:center;flex:1;text-align:center;padding:30px">
          <div>
            <h1 style="font-size:30px;margin:0 0 10px">Carregando sua biblioteca…</h1>
            <p style="color:#94a3b8;margin:0 0 20px">Se nenhuma pasta estiver configurada, abra Config para conectar seus emuladores.</p>
            <button type="button" class="fk-btn primary" id="fkEmptySettings">Abrir Configurações</button>
          </div>
        </div>
      `;
      const b = dom.content.querySelector('#fkEmptySettings');
      if (b) b.addEventListener('click', () => ctx.openSettings());
      updateTopBar(null, ctx.getSummary() && ctx.getSummary().mostPlayed);
      return;
    }

    const cardsHtml = platforms.map((s, idx) => {
      const m = metaAll[s.id] || { name: s.name, short: s.name, accent: '#2563eb', cardBg: 'linear-gradient(160deg,#1e293b,#0f172a)', textLight: true };
      const fitCls = m.cardFit === 'contain' ? 'fit-contain' : '';
      let tileContent = '';
      if (m.cardArt) {
        tileContent = `<img class="fk-card-art ${fitCls}" src="${esc(m.cardArt)}" alt="${esc(m.name)}">`;
      } else if (KNOWN_LOGOS.has(s.id)) {
        const inkCls = m.logoDark ? 'dark-ink' : '';
        tileContent = `
          <div class="fk-brand-logo-wrap">
            <img class="fk-brand-logo ${inkCls}" src="fork/logos/${esc(s.id)}.png" alt="${esc(m.name)}">
            ${s.id === 'sw2' ? '<span class="fk-brand-subbadge">SWITCH 2</span>' : ''}
          </div>`;
      } else if (s.id === 'all') {
        tileContent = `
          <div class="fk-brand-logo-wrap">
            <svg viewBox="0 0 88 88" width="76" height="76" fill="none" aria-hidden="true">
              <rect x="10" y="10" width="30" height="30" rx="8" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="3"/>
              <rect x="48" y="10" width="30" height="30" rx="8" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" stroke-width="3"/>
              <rect x="10" y="48" width="30" height="30" rx="8" fill="rgba(129,140,248,0.22)" stroke="#a5b4fc" stroke-width="3"/>
              <rect x="48" y="48" width="30" height="30" rx="8" fill="rgba(52,211,153,0.2)" stroke="#6ee7b7" stroke-width="3"/>
            </svg>
            <span class="fk-brand-subbadge">TODA A BIBLIOTECA</span>
          </div>`;
      } else if (s.id === 'local') {
        tileContent = `
          <div class="fk-brand-logo-wrap">
            <img class="fk-brand-logo" src="fork/logos/local.svg" alt="Jogos Locais" style="width:76px;height:76px">
            <span class="fk-brand-subbadge">JOGOS LOCAIS</span>
          </div>`;
      } else {
        tileContent = `<div class="fk-brand-logo-wrap"><span style="font-size:26px;font-weight:800;color:${m.textLight === false ? '#111827' : '#fff'}">${esc(m.short || s.name)}</span></div>`;
      }
      return `
        <div class="fk-plat-card" data-pidx="${idx}" style="--fk-card-glow:${esc(m.accent || '#3b82f6')}66">
          <div class="fk-plat-frame">
            <div class="fk-plat-tile" style="background:${esc(m.cardBg || '#141923')}">
              ${tileContent}
              <span class="fk-plat-count-tag">${s.games.length}</span>
            </div>
          </div>
          <div class="fk-plat-start" data-start="${idx}">Iniciar</div>
        </div>
      `;
    }).join('');

    dom.content.innerHTML = `
      <main class="fk-stage">
        <section class="fk-carousel-wrap">
          <div class="fk-carousel-track" id="fkCarouselTrack">${cardsHtml}</div>
        </section>

        <section class="fk-plat-bottom">
          <div class="fk-plat-info">
            <div class="fk-plat-title-row">
              <h1 class="fk-plat-title" id="fkPlatTitle"></h1>
              <div class="fk-plat-stats" id="fkPlatStats"></div>
            </div>
            <p class="fk-plat-desc" id="fkPlatDesc"></p>
            <div class="fk-plat-actions">
              <button type="button" class="fk-btn primary" id="fkEnterPlatform">Iniciar · Abrir jogos</button>
              <button type="button" class="fk-btn" id="fkPlatEdit">Trocar capa / info (E)</button>
              <button type="button" class="fk-btn" id="fkPlatActivity">Estatísticas da plataforma</button>
              <button type="button" class="fk-btn" id="fkPlatLocalLib">Jogos Locais (Pastas / Scan)</button>
              <button type="button" class="fk-btn" id="fkPlatRepacks"${repackVisible ? '' : ' hidden'}>Repacks</button>
            </div>
          </div>
          <div class="fk-plat-hardware" id="fkPlatHardware"></div>
        </section>

        <footer class="fk-hints">
          <span><span class="fk-hint-k">← →</span>Trocar plataforma</span>
          <span><span class="fk-hint-k">Enter / A</span>Iniciar</span>
          <span><span class="fk-hint-k">LB / RB</span>Trocar módulo</span>
          <span><span class="fk-hint-k">E</span>Editar plataforma</span>
          <span><span class="fk-hint-k">Start</span>Config</span>
          <span><span class="fk-hint-k">Select / L</span>Layouts</span>
        </footer>
      </main>
    `;

    dom.track = dom.content.querySelector('#fkCarouselTrack');
    dom.platCards = [...dom.track.querySelectorAll('.fk-plat-card')];
    dom.platTitle = dom.content.querySelector('#fkPlatTitle');
    dom.platStats = dom.content.querySelector('#fkPlatStats');
    dom.platDesc = dom.content.querySelector('#fkPlatDesc');
    dom.platHardware = dom.content.querySelector('#fkPlatHardware');

    dom.platCards.forEach((card, idx) => {
      card.addEventListener('click', () => {
        if (idx === state.platIdx) enterPlatform();
        else {
          const prev = state.platIdx;
          state.platIdx = idx;
          ctx.playSfx('tick');
          syncPlatformSelection(true, prev);
        }
      });
    });

    dom.content.querySelector('#fkEnterPlatform').addEventListener('click', enterPlatform);
    dom.content.querySelector('#fkPlatActivity').addEventListener('click', () => {
      const sh = currentPlatform();
      window.FORK_ACTIVITY.open({ systemId: sh ? sh.id : '' });
    });
    dom.content.querySelector('#fkPlatEdit').addEventListener('click', () => {
      const sh = currentPlatform();
      if (sh) openPlatformEditor(sh);
    });
    const locBtn = dom.content.querySelector('#fkPlatLocalLib');
    if (locBtn) locBtn.addEventListener('click', () => ctx.openTool('local', { tab: 'scan' }));
    const repBtn = dom.content.querySelector('#fkPlatRepacks');
    if (repBtn) repBtn.addEventListener('click', () => setMod('repacks'));

    syncPlatformSelection(false);
  }

  function syncPlatformSelection(animate = true, prevIdx = -1) {
    const platforms = getPlatforms();
    const shelf = currentPlatform();
    if (!shelf || !dom || !dom.platCards) return;

    if (prevIdx >= 0 && dom.platCards[prevIdx]) {
      dom.platCards[prevIdx].classList.remove('selected');
    } else {
      dom.platCards.forEach(c => c.classList.remove('selected'));
    }
    const selCard = dom.platCards[state.platIdx];
    if (selCard) selCard.classList.add('selected');

    // Slide track with pure GPU translate3d — constant card stride = 212 + 16 = 228px
    if (dom.track && selCard) {
      if (!animate) dom.track.style.transition = 'none';
      const targetLeft = Math.max(84, Math.round(window.innerWidth * 0.14));
      const stride = 228;
      const offset = Math.max(0, state.platIdx * stride - targetLeft + Math.round(window.innerWidth * 0.12));
      dom.track.style.transform = `translate3d(${-offset}px, 0, 0)`;
      if (!animate) {
        void dom.track.offsetWidth;
        dom.track.style.transition = '';
      }
    }

    const metaAll = ctx.getPlatformMeta() || {};
    const curMeta = metaAll[shelf.id] || { name: shelf.name, short: shelf.name, description: `Jogos de ${shelf.name}`, accent: '#2563eb' };
    const pStats = (ctx.getPlatformStats() || {})[shelf.id] || null;
    const globalSummary = ctx.getSummary() || {};
    const topBanner = (pStats && pStats.mostPlayed) || globalSummary.mostPlayed || null;

    root.style.setProperty('--fk-accent', curMeta.accent || '#2563eb');
    root.style.setProperty('--fk-accent-soft', (curMeta.accent || '#2563eb') + '38');

    dom.platTitle.textContent = curMeta.name;
    dom.platDesc.textContent = curMeta.description || '';
    dom.platStats.innerHTML = `
      <span>${shelf.games.length} ${shelf.games.length === 1 ? 'jogo' : 'jogos'}</span>
      <span>${pStats && pStats.totalSec ? esc(fmt(pStats.totalSec)) + ' jogados' : 'Sem horas registradas'}</span>
      ${pStats && pStats.sessions ? `<span>${pStats.sessions} sessões</span>` : ''}
    `;
    dom.platHardware.innerHTML = curMeta.hardwareArt
      ? `<img src="${esc(curMeta.hardwareArt)}" alt="${esc(curMeta.name)}">`
      : hardwareFallbackSvg(shelf.id, curMeta.accent);

    updateTopBar(shelf, topBanner);
    scheduleBackdrop(pickBackdrop(shelf, null, curMeta), !animate);
  }

  // ---------- LEVEL 2: Persistent Platform Games Grid (ZERO DOM rebuild on move!) ----------

  function buildGamesDOM() {
    ensureShell();
    const shelf = currentPlatform();
    if (!shelf) { state.level = 'platforms'; return buildPlatformsDOM(); }

    const games = filteredGames(shelf);
    state.gamesList = games;
    if (state.gameIdx >= games.length) state.gameIdx = Math.max(0, games.length - 1);

    const stats = ctx.getGameStats() || {};
    const pStats = (ctx.getPlatformStats() || {})[shelf.id] || null;
    const metaAll = ctx.getPlatformMeta() || {};
    const curMeta = metaAll[shelf.id] || { name: shelf.name, short: shelf.name, accent: '#2563eb' };
    const favs = new Set(((ctx.getConfig() && ctx.getConfig().ui && ctx.getConfig().ui.favorites) || []));

    const sig = `G|${shelf.id}|${state.sort}|${state.search}|${games.length}|${Object.keys(stats).length}`;
    if (state.builtLevel === 'games' && state.builtSig === sig && dom.gamesGrid) {
      syncGameSelection(-1, state.gameIdx, false);
      return;
    }

    // [perf] Renderização incremental para grades grandes (3000+ jogos): pinta os primeiros 180 cards no
    // primeiro quadro e completa o restante em lotes via rAF sem travar a thread principal.
    state.gridRenderSeq = (state.gridRenderSeq || 0) + 1;
    const renderSeq = state.gridRenderSeq;
    const INITIAL_BATCH = 180;
    const CHUNK_SIZE = 700;
    const initialGames = games.length > INITIAL_BATCH ? games.slice(0, INITIAL_BATCH) : games;

    // [perf] Same platform already on screen (search typed, sort or stats changed): only the grid, the counter and the
    // sort pills change. The header, the search field (and its focus/caret) and the delegated listeners stay.
    const sameShell = state.builtLevel === 'games' && state.builtShelfId === shelf.id && dom.gamesGrid && dom.gamesGrid.isConnected;
    state.builtLevel = 'games';
    state.builtSig = sig;
    state.builtShelfId = shelf.id;
    const gridHtml = gameGridHtml(shelf, initialGames, stats, metaAll, favs, 0);
    const subHtml = `${games.length} de ${shelf.games.length} jogos ${pStats && pStats.totalSec ? '· ' + esc(fmt(pStats.totalSec)) + ' jogados' : ''}`;
    function scheduleRemainingChunks() {
      if (games.length <= INITIAL_BATCH) return;
      let offset = INITIAL_BATCH;
      const step = () => {
        if (state.gridRenderSeq !== renderSeq || !dom.gamesGrid || !dom.gamesGrid.isConnected) return;
        const slice = games.slice(offset, offset + CHUNK_SIZE);
        if (!slice.length) return;
        dom.gamesGrid.insertAdjacentHTML('beforeend', gameGridHtml(shelf, slice, stats, metaAll, favs, offset));
        offset += slice.length;
        dom.gameCards = [...dom.gamesGrid.querySelectorAll('.fk-game-card')];
        if (offset < games.length) requestAnimationFrame(step);
        else watchGenCovers();
      };
      requestAnimationFrame(step);
    }
    if (sameShell) {
      dom.gamesGrid.innerHTML = gridHtml;
      dom.gameCards = [...dom.gamesGrid.querySelectorAll('.fk-game-card')];
      dom.gridCols = 0;
      watchGenCovers();
      const sub = dom.content.querySelector('.fk-games-sub');
      if (sub) sub.innerHTML = subHtml;
      dom.content.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('active', b.dataset.sort === state.sort));
      dom.gamesGrid.scrollTop = 0;
      syncGameSelection(-1, state.gameIdx, false);
      scheduleRemainingChunks();
      return;
    }
    root.style.setProperty('--fk-accent', curMeta.accent || '#2563eb');
    root.style.setProperty('--fk-accent-soft', (curMeta.accent || '#2563eb') + '38');

    const preserveSearchFocus = document.activeElement && document.activeElement.id === 'fkSearchInput';
    const selStart = preserveSearchFocus ? document.activeElement.selectionStart : 0;

    dom.content.innerHTML = `
      <section class="fk-games-view">
        <div class="fk-games-head">
          <div class="fk-games-title-wrap">
            <button type="button" class="fk-btn" id="fkBackToPlats">← Plataformas (Esc)</button>
            <div>
              <h1 class="fk-games-title">${esc(curMeta.name)}</h1>
              <div class="fk-games-sub">${subHtml}</div>
            </div>
          </div>
          <div class="fk-games-tools">
            ${shelf.id === 'local' ? `<button type="button" class="fk-btn primary small" id="fkManageLocalBtn">📂 Pastas / Escanear HDs</button>` : ''}
            <input class="fk-search" id="fkSearchInput" type="search" placeholder="Buscar em ${esc(curMeta.name)}…" value="${esc(state.search)}">
            ${[['az', 'A–Z'], ['played', 'Mais jogados'], ['recent', 'Recentes'], ['fav', 'Favoritos']].map(([k, l]) =>
              `<button type="button" class="fk-sort-pill ${state.sort === k ? 'active' : ''}" data-sort="${k}">${l}</button>`
            ).join('')}
          </div>
        </div>

        <div class="fk-games-body">
          <div class="fk-games-grid" id="fkGamesGrid">${gridHtml}</div>
          <aside class="fk-side" id="fkSide"></aside>
        </div>

        <footer class="fk-hints" style="padding:0">
          <span><span class="fk-hint-k">Setas / D-Pad</span>Navegar</span>
          <span><span class="fk-hint-k">Enter / A</span>Abrir Perfil do Jogo</span>
          <span><span class="fk-hint-k">G / Y</span>Atividade do jogo</span>
          <span><span class="fk-hint-k">Esc / B</span>Voltar às plataformas</span>
        </footer>
      </section>
    `;

    dom.gamesGrid = dom.content.querySelector('#fkGamesGrid');
    dom.gameCards = [...dom.gamesGrid.querySelectorAll('.fk-game-card')];
    dom.gridCols = 0;
    dom.side = dom.content.querySelector('#fkSide');
    watchGenCovers();
    scheduleRemainingChunks();

    dom.content.querySelector('#fkBackToPlats').addEventListener('click', backToPlatforms);
    const manageLocBtn = dom.content.querySelector('#fkManageLocalBtn');
    if (manageLocBtn) {
      manageLocBtn.addEventListener('click', () => ctx.openTool('local', { tab: 'scan' }));
    }

    const searchEl = dom.content.querySelector('#fkSearchInput');
    if (searchEl) {
      if (preserveSearchFocus) {
        searchEl.focus();
        try { searchEl.setSelectionRange(selStart, selStart); } catch { /* not a text input */ }
      }
      searchEl.addEventListener('input', () => {
        state.search = searchEl.value;
        state.gameIdx = 0;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { if (dom) buildGamesDOM(); }, 200);
      });
    }

    dom.content.querySelectorAll('[data-sort]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.sort = btn.dataset.sort;
        state.gameIdx = 0;
        buildGamesDOM();
      });
    });

    // [perf] One pair of listeners on the grid instead of two per card (the grid is rebuilt on every search).
    const cardIdx = e => {
      const card = e.target && e.target.closest ? e.target.closest('.fk-game-card') : null;
      return card && dom.gamesGrid.contains(card) ? Number(card.dataset.gidx) : -1;
    };
    dom.gamesGrid.addEventListener('click', e => {
      const idx = cardIdx(e);
      if (idx < 0) return;
      if (idx === state.gameIdx && state.gamesList[idx]) {
        const g = state.gamesList[idx];
        ctx.openDetails(g, shelfForGame(g, shelf));
      } else {
        const prev = state.gameIdx;
        state.gameIdx = idx;
        ctx.playSfx('tick');
        syncGameSelection(prev, idx, true);
      }
    });
    dom.gamesGrid.addEventListener('dblclick', e => {
      const idx = cardIdx(e);
      const g = idx >= 0 ? state.gamesList[idx] : null;
      if (g) ctx.openDetails(g, shelfForGame(g, shelf));
    });

    syncGameSelection(-1, state.gameIdx, false);
  }

  function gameGridHtml(shelf, games, stats, metaAll, favs, startIdx = 0) {
    return games.length
      ? games.map((g, i) => {
          const idx = startIdx + i;
          const st = stats[g.id];
          const cov = realArtOf(g);
          const isFav = favs.has(g.id);
          const pShort = shelf.id === 'all' && g._platId
            ? ((metaAll[g._platId] && metaAll[g._platId].short) || g._platName || g._platId.toUpperCase())
            : '';
          return `
            <div class="fk-game-card" data-gidx="${idx}">
              <div class="fk-game-cover">
                ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : LAZY.fallbackHtml(g.title)}
                ${pShort ? `<span class="fk-game-plat-badge">${esc(pShort)}</span>` : ''}
                ${window.FORK_STEAM_DOWNLOADS ? window.FORK_STEAM_DOWNLOADS.badgeHtml(g.id) : ''}
                ${st && st.totalSec ? `<span class="fk-game-play-badge">${esc(fmt(st.totalSec))}</span>` : ''}
                ${isFav ? `<span class="fk-game-fav-badge">★</span>` : ''}
              </div>
              <div class="fk-game-label" title="${esc(g.title)}">${esc(g.title)}</div>
            </div>
          `;
        }).join('')
      : `<div style="grid-column:1/-1;padding:48px 16px;text-align:center;color:#94a3b8">Nenhum jogo encontrado com esse filtro.</div>`;
  }

  function syncGameSelection(prevIdx, nextIdx, animate = true) {
    const shelf = currentPlatform();
    if (!shelf || !dom || !dom.gameCards) return;

    if (prevIdx >= 0 && dom.gameCards[prevIdx]) {
      dom.gameCards[prevIdx].classList.remove('selected');
    } else {
      dom.gameCards.forEach(c => c.classList.remove('selected'));
    }

    const selCard = dom.gameCards[nextIdx];
    let fast = false;
    if (selCard) {
      selCard.classList.add('selected');
      const now = performance.now();
      fast = (now - lastMoveAt) < 130;
      lastMoveAt = now;
      selCard.scrollIntoView({ behavior: (!animate || fast) ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
    }

    // [perf] With the D-pad held, the card highlight moves at once but the side panel (big hero image, text, two
    // buttons), the top bar and the backdrop are drawn only when the moves pause, not on every step.
    clearTimeout(sideTimer);
    if (animate && fast) {
      sideTimer = setTimeout(() => {
        sideTimer = null;
        if (dom && dom.side && dom.side.isConnected && state.gameIdx === nextIdx) renderGameSide(nextIdx, animate);
      }, 120);
      return;
    }
    renderGameSide(nextIdx, animate);
  }

  function renderGameSide(nextIdx, animate) {
    const shelf = currentPlatform();
    if (!shelf || !dom || !dom.side) return;
    const selGame = state.gamesList[nextIdx] || null;
    const stats = ctx.getGameStats() || {};
    const pStats = (ctx.getPlatformStats() || {})[shelf.id] || null;
    const metaAll = ctx.getPlatformMeta() || {};
    const curMeta = metaAll[shelf.id] || { name: shelf.name, short: shelf.name };
    const topBanner = (pStats && pStats.mostPlayed) || (ctx.getSummary() && ctx.getSummary().mostPlayed) || null;

    updateTopBar(shelf, topBanner);

    if (!selGame) {
      dom.side.innerHTML = `<div style="color:#94a3b8;font-size:14px">Selecione um jogo para ver detalhes e tempo jogado.</div>`;
      return;
    }

    const selStat = stats[selGame.id];
    const selHero = (selGame.art && (selGame.art.hero || selGame.art.front)) || (selGame.info && (selGame.info.bg || (selGame.info.shots && selGame.info.shots[0]))) || coverOf(selGame);
    const selInfo = selGame.info || {};

    const selPlatformLabel = (shelf.id === 'all' && selGame._platId)
      ? ((metaAll[selGame._platId] && metaAll[selGame._platId].name) || selGame._platName || curMeta.short || shelf.name)
      : (curMeta.short || shelf.name);

    dom.side.innerHTML = `
      ${selHero ? `<div class="fk-side-hero"><img src="${esc(selHero)}" alt="" decoding="async"></div>` : ''}
      <h3>${esc(selGame.title)}</h3>
      <div class="fk-side-meta">
        <span>${esc(selPlatformLabel)}</span>
        ${selInfo.release ? `<span>${esc(String(selInfo.release).slice(0, 4))}</span>` : ''}
        ${selInfo.genres ? `<span>${esc(String(selInfo.genres).split(';')[0])}</span>` : ''}
      </div>
      <div class="fk-side-act-box">
        <div>Tempo jogado<b>${esc(selStat && selStat.totalSec ? fmt(selStat.totalSec) : '0 min')}</b></div>
        <div>Sessões<b>${selStat ? selStat.sessions : 0}</b></div>
        <div style="grid-column:1/-1;color:#cbd5e1">Última vez: ${esc(selStat && selStat.lastMs ? window.FORK_ACTIVITY.fmtDateTime(selStat.lastMs) : 'Nunca jogado')}</div>
      </div>
      ${selInfo.overview ? `<div class="fk-side-desc">${esc(selInfo.overview)}</div>` : ''}
      <div class="fk-side-actions">
        <button type="button" class="fk-btn primary" id="fkDetailsBtn" style="grid-column:1/-1">Ver Perfil do Jogo</button>
        <button type="button" class="fk-btn" id="fkGameActBtn" style="grid-column:1/-1">Atividade do jogo</button>
      </div>
    `;

    const realShelf = shelfForGame(selGame, shelf);
    dom.side.querySelector('#fkDetailsBtn').addEventListener('click', () => ctx.openDetails(selGame, realShelf));
    dom.side.querySelector('#fkGameActBtn').addEventListener('click', () => ctx.openTool('activity', { gameId: selGame.id, systemId: realShelf.id }));

    scheduleBackdrop(pickBackdrop(shelf, selGame, curMeta), !animate);
  }

  // ---------- Navigation ----------

  function enterPlatform() {
    const shelf = currentPlatform();
    if (!shelf) return;
    state.level = 'games';
    state.gameIdx = 0;
    state.search = '';
    state.builtSig = '';
    ctx.playSfx('open');
    buildGamesDOM();
  }

  function backToPlatforms() {
    state.level = 'platforms';
    state.search = '';
    state.builtSig = '';
    ctx.playSfx('back');
    buildPlatformsDOM();
  }

  function movePlatform(delta) {
    const list = getPlatforms();
    if (!list.length) return;
    const prev = state.platIdx;
    state.platIdx = ((state.platIdx + delta) % list.length + list.length) % list.length;
    ctx.playSfx('tick');
    syncPlatformSelection(true, prev);
  }

  function gridColumns() {
    if (!dom || !dom.gameCards || dom.gameCards.length < 2) return 1;
    // [perf] Counted once per grid (and again after a resize) instead of reading offsetTop on every D-pad step.
    if (dom.gridCols && dom.gridColsW === window.innerWidth) return dom.gridCols;
    const top0 = dom.gameCards[0].offsetTop;
    let cols = 0;
    for (const c of dom.gameCards) { if (c.offsetTop === top0) cols++; else break; }
    dom.gridCols = Math.max(1, cols);
    dom.gridColsW = window.innerWidth;
    return dom.gridCols;
  }

  function moveGame(dx, dy) {
    const len = state.gamesList.length;
    if (!len) return;
    const cols = gridColumns();
    const prev = state.gameIdx;
    const next = Math.max(0, Math.min(len - 1, prev + dx + dy * cols));
    if (next !== prev) {
      state.gameIdx = next;
      ctx.playSfx('tick');
      syncGameSelection(prev, next, true);
    }
  }

  function buildModuleDOM(modId) {
    if (window.FORK_ACHIEVEMENTS) window.FORK_ACHIEVEMENTS.stop();
    ensureShell();
    syncTopNav();
    state.builtLevel = 'mod:' + modId;
    state.builtSig = '';
    updateTopBar(null, ctx.getSummary() && ctx.getSummary().mostPlayed);
    scheduleBackdrop('', true);

    dom.content.innerHTML = `<main class="rc-main fk-mod-main" id="fkModMain"></main>`;
    const mainEl = dom.content.querySelector('#fkModMain');
    dom.modMain = mainEl;
    mainEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    if (modId === 'achievements' && window.FORK_ACHIEVEMENTS) {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      window.FORK_ACHIEVEMENTS.renderInto(mainEl);
    } else if (modId === 'local' && window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.renderInto) {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      window.FORK_LOCAL_LIB.renderInto(mainEl, ctx);
    } else if (modId === 'captures' && window.FORK_CAPTURES && window.FORK_CAPTURES.renderInto) {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      window.FORK_CAPTURES.renderInto(mainEl);
    } else if (modId === 'activity' && window.FORK_ACTIVITY && window.FORK_ACTIVITY.renderInto) {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      window.FORK_ACTIVITY.renderInto(mainEl, ctx);
    } else if (modId === 'repacks' && window.FORK_STORE && window.FORK_STORE.renderRepackInto) {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      window.FORK_STORE.renderRepackInto(mainEl, { onBack: () => setMod('platforms') });
    } else if (modId === 'store' && window.FORK_STORE && window.FORK_STORE.renderInto) {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      const sub = state.storeSubTab;
      state.storeSubTab = '';
      window.FORK_STORE.renderInto(mainEl, sub);
    } else if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.renderModuleInto) {
      window.FORK_LAYOUT_RECOMP_HUB.renderModuleInto(mainEl, modId, ctx, {
        onNavigateTab: next => setMod(next)
      });
    }
  }

  function openDownloads(opts = {}) {
    if (!root || !ctx) return;
    state.mod = 'downloads';
    state.downloadsTab = opts && opts.tab ? opts.tab : 'queue';
    state.builtLevel = '';
    state.builtSig = '';
    ctx && ctx.playSfx && ctx.playSfx('open');
    syncTopNav();
    render();
  }

  function openMusic(opts = {}) {
    if (!root || !ctx) return;
    state.mod = 'music';
    state.musicTab = opts && opts.tab ? opts.tab : 'ytmusic';
    state.builtLevel = '';
    state.builtSig = '';
    ctx && ctx.playSfx && ctx.playSfx('open');
    syncTopNav();
    render();
  }

  function render() {
    if (!root || !ctx) return;
    ensureShell();
    syncTopNav();
    if (state.mod !== 'downloads' && window.FORK_STEAM_DOWNLOADS) {
      window.FORK_STEAM_DOWNLOADS.unmount();
    }
    if (state.mod !== 'music' && window.FORK_MUSIC_HUB) {
      window.FORK_MUSIC_HUB.unmount();
    }
    if (state.mod === 'music') {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) {
        window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      }
      if (window.FORK_MUSIC_HUB && dom && dom.content) {
        window.FORK_MUSIC_HUB.mount(dom.content, { consoleMode: false, tab: state.musicTab || 'ytmusic' });
      }
      return;
    }
    if (state.mod === 'downloads') {
      if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) {
        window.FORK_LAYOUT_RECOMP_HUB.stopModules();
      }
      if (window.FORK_STEAM_DOWNLOADS && dom && dom.content) {
        window.FORK_STEAM_DOWNLOADS.mount(dom.content, { consoleMode: false, tab: state.downloadsTab || 'queue' });
      }
      return;
    }
    if (state.mod !== 'platforms') {
      buildModuleDOM(state.mod);
      return;
    }
    if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) {
      window.FORK_LAYOUT_RECOMP_HUB.stopModules();
    }
    if (state.level === 'games') buildGamesDOM();
    else buildPlatformsDOM();
  }

  function mount(container, context) {
    root = container;
    ctx = context;
    const fApi = window.boxshelf && window.boxshelf.fork;
    if (fApi && fApi.repackAccess) {
      fApi.repackAccess().then(applyRepackAccess).catch(e => console.warn('[fork:platform-hub] repackAccess:', e && e.message));
    }
    if (fApi && fApi.onRepackAccessChanged && !unsubRepackAccess) {
      unsubRepackAccess = fApi.onRepackAccessChanged(applyRepackAccess);
    }
    render();
  }

  function unmount() {
    clearTimeout(sideTimer); sideTimer = null;
    stopGenCovers();
    clearTimeout(bgTimer);
    clearTimeout(searchTimer);
    if (unsubUpdater) { unsubUpdater(); unsubUpdater = null; }
    if (unsubRepackAccess) { unsubRepackAccess(); unsubRepackAccess = null; }
    if (window.FORK_STEAM_DOWNLOADS) window.FORK_STEAM_DOWNLOADS.unmount();
    if (window.FORK_MUSIC_HUB) window.FORK_MUSIC_HUB.unmount();
    if (window.FORK_LAYOUT_RECOMP_HUB && window.FORK_LAYOUT_RECOMP_HUB.stopModules) {
      window.FORK_LAYOUT_RECOMP_HUB.stopModules();
    }
    state.editorOpen = false;
    state.builtLevel = '';
    state.builtSig = '';
    dom = null;
    const ed = document.getElementById('fkPlatEditor');
    if (ed) ed.remove();
  }

  function handleAction(action) {
    if (state.editorOpen) {
      if (action === 'back') {
        const ed = document.getElementById('fkPlatEditor');
        if (ed) ed.remove();
        state.editorOpen = false;
      }
      return true;
    }

    // LB / RB switches top header modules everywhere except inside Platform Games Grid
    const inGamesGrid = state.mod === 'platforms' && state.level === 'games';
    if (!inGamesGrid && (action === 'lb' || action === 'rb')) {
      const navMods = MODS.filter(m => !m.action);
      const i = navMods.findIndex(m => m.id === state.mod);
      const next = navMods[((i + (action === 'rb' ? 1 : -1)) + navMods.length) % navMods.length];
      setMod(next.id);
      return true;
    }

    // Non-platforms modules (Início, Biblioteca, Notícias, Save Vault)
    if (state.mod !== 'platforms') {
      if (action === 'y' || action === 'activity') {
        window.FORK_ACTIVITY && window.FORK_ACTIVITY.open();
        return true;
      }
      if (action === 'back' && state.mod !== 'home') {
        setMod(state.mod === 'repacks' ? 'platforms' : 'home');
        return true;
      }
      if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
        if (ctx && ctx.moveFocusIn && dom && dom.content) {
          const moved = ctx.moveFocusIn(root, action);
          if (moved) { ctx.playSfx && ctx.playSfx('tick'); return true; }
        }
        return false;
      }
      if (action === 'ok') {
        const cur = root && root.querySelector('.fk-pad-focus');
        if (cur && cur.offsetParent !== null) {
          if (cur.tagName === 'INPUT' || cur.tagName === 'SELECT' || cur.tagName === 'TEXTAREA') {
            cur.focus();
            if (cur.type === 'checkbox' || cur.type === 'radio') cur.click();
          } else {
            cur.click();
          }
          return true;
        }
        // Highlight primary action/card first instead of blind-launching an unfocused game
        if (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) {
          const targetHost = (dom && dom.modMain) || (dom && dom.content) || root;
          if (window.FORK_HUB.ensureInitialFocus(targetHost)) {
            ctx && ctx.playSfx && ctx.playSfx('tick');
            return true;
          }
        }
        return false;
      }
      if (action === 'x') {
        const cur = root && root.querySelector('.fk-pad-focus');
        if (cur && cur.classList.contains('fk-loc-card')) {
          const det = cur.querySelector('[data-loc-details]');
          if (det) { det.click(); return true; }
        }
        if (cur && cur.classList.contains('rc-card') && cur.dataset.gid) {
          const gid = cur.dataset.gid;
          for (const sh of (ctx.getShelves() || [])) {
            if (!sh || sh.id === 'all' || sh.id === 'home') continue;
            const g = (sh.games || []).find(x => x && x.id === gid);
            if (g) { ctx.openDetails(g, sh); return true; }
          }
        }
        const detBtn = root && root.querySelector('[data-hact="details"]');
        if (detBtn) { detBtn.click(); return true; }
      }
      return false;
    }

    // Platforms module (Level 1 Carousel -> Level 2 Games Grid)
    const shelf = currentPlatform();
    if (state.level === 'platforms') {
      if (action === 'left') { movePlatform(-1); return true; }
      if (action === 'right') { movePlatform(1); return true; }
      if (action === 'ok') { enterPlatform(); return true; }
      if (action === 'back') { setMod('home'); return true; }
      if (action === 'y' || action === 'activity') { window.FORK_ACTIVITY.open({ systemId: shelf ? shelf.id : '' }); return true; }
      if (action === 'edit' && shelf) { openPlatformEditor(shelf); return true; }
      return false;
    }

    const selGame = state.gamesList[state.gameIdx] || null;
    const realShelf = shelfForGame(selGame, shelf);
    if (action === 'left') { moveGame(-1, 0); return true; }
    if (action === 'right') { moveGame(1, 0); return true; }
    if (action === 'up') { moveGame(0, -1); return true; }
    if (action === 'down') { moveGame(0, 1); return true; }
    if (action === 'ok' && selGame) { ctx.openDetails(selGame, realShelf); return true; }
    if (action === 'back') { backToPlatforms(); return true; }
    if (action === 'x' && selGame) { ctx.openDetails(selGame, realShelf); return true; }
    if ((action === 'y' || action === 'activity') && selGame) { ctx.openTool('activity', { gameId: selGame.id, systemId: realShelf.id }); return true; }
    if (action === 'lb' || action === 'rb') {
      const order = ['az', 'played', 'recent', 'fav'];
      const i = order.indexOf(state.sort);
      state.sort = order[((i + (action === 'rb' ? 1 : -1)) + order.length) % order.length];
      state.gameIdx = 0;
      ctx.playSfx('tick');
      buildGamesDOM();
      return true;
    }
    return false;
  }

  function handleStick(rx, ry) {
    if (Math.abs(ry) <= 0.22) return;
    if (state.mod !== 'platforms' && dom && dom.modMain) {
      dom.modMain.scrollTop += ry * 24;
    } else if (state.mod === 'platforms' && state.level === 'games' && dom && dom.gamesGrid) {
      dom.gamesGrid.scrollTop += ry * 24;
    }
  }

  return { id: 'platform-hub', name: 'Hub Unificado (Início + Plataformas)', mount, unmount, render, setMod, openPlatform, openDownloads, openMusic, handleAction, handleStick };
})();
