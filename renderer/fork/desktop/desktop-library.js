'use strict';
// [FORK] Biblioteca Desktop repaginada (alinhada ao Modo Console):
// Abas Plataformas (Grade / Vitrine), Coleções, Favoritos, Todos os jogos, Downloads e Repacks;
// cards 1:1 de plataformas com horas no ano à esquerda e contador de jogos à direita;
// grade 3:4 limpa com conquistas e ações rápidas no hover (Jogar e Favoritar).
// Carregada sob demanda pelo recomp-hub.js. Não carrega motor de foco do Console.
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => {
    if (root.FORK_I18N) return root.FORK_I18N.t(k, p);
    const raw = (k && typeof k === 'object') ? (p && Number(p.n) === 1 ? k.one : k.other) : k;
    return p ? String(raw || '').replace(/\{(\w+)\}/g, (m, x) => (p[x] != null ? p[x] : m)) : String(raw || '');
  };
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));
  const norm = s => (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.norm
    ? root.FORK_LAZY_COVERS.norm(s)
    : String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  const normAchKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

  const PLAT_VIEW_KEY = 'fk.desktop.platView';
  const GRID_VIEW_KEY = 'fk.desktop.gridView';
  const FLT = () => root.FORK_DESKTOP_LIBRARY_FILTERS || null;

  // ---- Funções puras (exportadas para tests/fork/desktop-library.test.js) ----

  function fmtYearHours(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '0 h';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    const dec = root.FORK_I18N && root.FORK_I18N.current && root.FORK_I18N.current() === 'en' ? '.' : ',';
    return `${h < 10 ? h.toFixed(1).replace('.', dec) : Math.round(h)} h`;
  }

  // Um campo das horas por biblioteca (yearSec ou totalSec), já somadas das sessões no manager
  function secondsBy(pStats, field) {
    return Object.fromEntries(Object.entries(pStats || {}).map(([id, v]) => [id, (v && v[field]) || 0]));
  }

  function orderDesktopPlatforms(platforms, secYear, totals) {
    const list = (Array.isArray(platforms) ? platforms : []).filter(p => p && p.id !== 'home' && p.id !== 'all' && !p.isVirtualAll && (Array.isArray(p.games) && (p.games.length > 0 || p.id === 'local' || p.id === 'web')));
    const sy = id => (secYear && secYear[id]) || 0;
    const tot = id => (totals && totals[id]) || 0;
    return list.slice().sort((a, b) => (!a.games.length) - (!b.games.length) || sy(b.id) - sy(a.id) || tot(b.id) - tot(a.id) || byName(a.name || a.id, b.name || b.id));
  }

  function filterAndSortEntries(entries, query, sortId, stats) {
    const q = norm(String(query || '').trim());
    const stMap = stats || {};
    let list = Array.isArray(entries) ? entries.slice() : [];
    if (q) list = list.filter(x => x && x.g && norm(x.g.title).includes(q));
    if (sortId === 'played') {
      list.sort((a, b) => ((stMap[b.g.id] && stMap[b.g.id].totalSec) || 0) - ((stMap[a.g.id] && stMap[a.g.id].totalSec) || 0) || byName(a.g.title, b.g.title));
    } else if (sortId === 'recent') {
      list.sort((a, b) => ((stMap[b.g.id] && stMap[b.g.id].lastMs) || 0) - ((stMap[a.g.id] && stMap[a.g.id].lastMs) || 0) || byName(a.g.title, b.g.title));
    } else {
      list.sort((a, b) => byName(a.g.title, b.g.title));
    }
    return list;
  }

  // ---- Ícones SVG canônicos (traço 1.9, zero emojis) ----
  const ICONS = {
    spines: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="4" width="4" height="16" rx="1"/></svg>',
    collections: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="2.5"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/><path d="M7.5 14.5l2.5-3 2.2 2.4 2.3-3.2"/></svg>',
    star: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
    starLine: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
    library: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/></svg>',
    download: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M5 19h14"/></svg>',
    music: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    box: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>',
    game: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7h11a4.5 4.5 0 0 1 4.4 3.6l.9 4.8a2.7 2.7 0 0 1-4.7 2.2L16 15.5H8l-2.1 2.1a2.7 2.7 0 0 1-4.7-2.2l.9-4.8A4.5 4.5 0 0 1 6.5 7z"/><path d="M8 10v3M6.5 11.5h3"/><circle cx="15.5" cy="10.8" r="0.9" fill="currentColor"/><circle cx="17.5" cy="12.2" r="0.9" fill="currentColor"/></svg>',
    clock: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    trophy: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>',
    showcase: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3 7v10M21 7v10"/></svg>',
    folder: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>',
    refresh: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
    plus: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    play: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>',
    back: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    search: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    chevL: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    chevR: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'
  };

  // ---- Estado e caches ----
  let st = null;
  let achCache = { data: null, at: 0, promise: null };
  let colCache = { items: [], suggestions: [], loaded: false, loading: false };
  let repackAllowed = false;
  let repackChecked = false;
  let coverWatch = null;
  let searchTimer = null;
  let vgrid = null;
  let docKeyHandler = null;
  let docClickHandler = null;

  const uiState = {
    subTab: 'spines',      // 'spines' | 'collections' | 'favorites' | 'all' | 'downloads' | 'repacks'
    platView: 'grid',      // 'grid' | 'showcase'
    gridView: 'grid',      // 'grid' | 'compact' | 'list'
    showcaseIdx: 0,
    drillColId: null,
    drawerOpen: false,
    openPop: '',           // '' | 'view' | 'actions'
    collapsed: {},
    filters: { sort: 'az', install: [], platforms: [], statuses: [], achievements: [], genres: [] }
  };

  function getSavedPlatView() {
    try { return root.localStorage && root.localStorage.getItem(PLAT_VIEW_KEY) === 'showcase' ? 'showcase' : 'grid'; } catch (_) { return 'grid'; }
  }
  function savePlatView(v) {
    try { if (root.localStorage) root.localStorage.setItem(PLAT_VIEW_KEY, v); } catch (_) {}
  }
  function getSavedGridView() {
    try {
      const v = root.localStorage && root.localStorage.getItem(GRID_VIEW_KEY);
      return v === 'compact' || v === 'list' ? v : 'grid';
    } catch (_) { return 'grid'; }
  }
  function saveGridView(v) {
    try { if (root.localStorage) root.localStorage.setItem(GRID_VIEW_KEY, v); } catch (_) {}
  }
  function resetFilters(defaultSort) {
    const f = FLT();
    uiState.filters = f ? f.createDefaultState() : { sort: 'az', install: [], platforms: [], statuses: [], achievements: [], genres: [] };
    if (defaultSort) uiState.filters.sort = defaultSort;
  }

  function forkApi() { return (root.boxshelf && root.boxshelf.fork) || null; }

  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || '';
  }

  function achFor(g) {
    const c = achCache.data;
    if (!g || !c) return null;
    const appId = g.appid || ((g.id || '').match(/steam[-_:](\d+)/i) || [])[1] || '';
    const hit = (c.byId && c.byId[g.id])
      || (appId && c.byAppId && c.byAppId[String(appId)])
      || (c.byTitle && c.byTitle[normAchKey(g.title)])
      || null;
    return hit && hit.total > 0 ? hit : null;
  }

  function paintAchBadges(container) {
    if (!container || !achCache.data || !st) return;
    container.querySelectorAll('.rc-card.fkdl-tile[data-gid]').forEach(card => {
      const badge = card.querySelector('.fkdl-ach');
      const item = st.byId && st.byId.get(card.dataset.gid);
      if (!badge || !item) return;
      const a = achFor(item.g);
      if (!a) { badge.innerHTML = ''; badge.classList.remove('is-done'); return; }
      badge.innerHTML = `${ICONS.trophy}<span>${a.earned}/${a.total}</span>`;
      badge.classList.toggle('is-done', a.earned >= a.total);
    });
  }

  function ensureAchMap() {
    const api = forkApi();
    if (!api || !api.achievementsSummaryMap) return;
    if (achCache.data && Date.now() - achCache.at < 30000) return;
    if (!achCache.promise || Date.now() - achCache.at >= 30000) {
      achCache.promise = Promise.resolve(api.achievementsSummaryMap()).then(res => {
        achCache.data = res || { byId: {}, byTitle: {} };
        achCache.at = Date.now();
        return achCache.data;
      }).catch(e => {
        console.warn('[fork:desktop-library] achievementsSummaryMap falhou:', e && e.message);
        achCache.data = { byId: {}, byTitle: {} };
        achCache.at = Date.now();
        return achCache.data;
      });
    }
    achCache.promise.then(() => { if (st && st.host && st.host.isConnected) paintAchBadges(st.host); });
  }

  function ensureCollections() {
    const api = forkApi();
    if (!api || !api.collectionsList || colCache.loading || colCache.loaded) return;
    colCache.loading = true;
    Promise.resolve(api.collectionsList()).then(res => {
      colCache.items = (res && Array.isArray(res.collections) ? res.collections : (Array.isArray(res) ? res : []));
      colCache.suggestions = (res && Array.isArray(res.suggestions) ? res.suggestions : []);
      colCache.loaded = true;
      colCache.loading = false;
      if (st && st.host && st.host.isConnected) render();
    }).catch(e => {
      console.warn('[fork:desktop-library] collectionsList falhou:', e && e.message);
      colCache.loading = false;
    });
  }

  function ensureRepackAccess() {
    if (repackChecked) return;
    const api = forkApi();
    if (!api || !api.repackAccess) { repackChecked = true; return; }
    repackChecked = true;
    Promise.resolve(api.repackAccess()).then(res => {
      const ok = !!(res && res.allowed);
      if (ok !== repackAllowed) {
        repackAllowed = ok;
        if (st && st.host && st.host.isConnected) render();
      }
    }).catch(e => { console.warn('[fork:desktop-library] repackAccess falhou:', e && e.message); });
  }

  function platLogoOf(p, g) {
    if (st && st.opts && st.opts.platLogoOf) return st.opts.platLogoOf(p, g);
    if (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo) return root.FORK_CONSOLE.platLogo(p, g);
    return '';
  }

  function metaOf(p) {
    const meta = (st && st.ctx && st.ctx.getPlatformMeta && st.ctx.getPlatformMeta()) || {};
    const id = p && p.id ? String(p.id).toLowerCase() : '';
    const ALIAS = { switch: 'sw', switch2: 'sw2', ps1: 'psx', gamecube: 'gc', genesis: 'megadrive', mame: 'arcade', xbox360: 'x360', uplay: 'ubisoft' };
    return meta[p.id] || meta[id] || (ALIAS[id] && meta[ALIAS[id]]) || {};
  }

  function platVisualHtml(p, m) {
    if (m.cardArt) {
      const fitCls = m.cardFit === 'contain' ? ' fit-contain' : '';
      return `<img class="fkdl-plat-art${fitCls}" src="${esc(m.cardArt)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`;
    }
    if (p.id === 'all' || p.isVirtualAll) {
      return `<span class="fkdl-plat-brand">
        <svg viewBox="0 0 88 88" width="54" height="54" fill="none" aria-hidden="true">
          <rect x="10" y="10" width="30" height="30" rx="8" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="3"/>
          <rect x="48" y="10" width="30" height="30" rx="8" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" stroke-width="3"/>
          <rect x="10" y="48" width="30" height="30" rx="8" fill="rgba(129,140,248,0.22)" stroke="#a5b4fc" stroke-width="3"/>
          <rect x="48" y="48" width="30" height="30" rx="8" fill="rgba(52,211,153,0.2)" stroke="#6ee7b7" stroke-width="3"/>
        </svg>
        <span class="fkdl-plat-subbadge">${t('TODA A BIBLIOTECA')}</span>
      </span>`;
    }
    if (p.id === 'local') {
      return `<span class="fkdl-plat-brand">
        <img class="fkdl-plat-logo fkdl-plat-logo-sq" src="${esc(platLogoOf(p))}" alt="" loading="lazy" decoding="async">
        <span class="fkdl-plat-subbadge">${esc(t('Jogos Locais').toUpperCase())}</span>
      </span>`;
    }
    const logo = platLogoOf(p);
    const sample = (p.games || []).find(g => g && realArtOf(g));
    const sampleUrl = sample ? realArtOf(sample) : '';
    const inkCls = m.logoDark && !sampleUrl ? ' dark-ink' : '';
    return `${sampleUrl ? `<img class="fkdl-plat-sample" src="${esc(sampleUrl)}" alt="" loading="lazy" decoding="async" onerror="this.remove()"><span class="fkdl-plat-scrim" aria-hidden="true"></span>` : ''}<span class="fkdl-plat-brand">
      ${logo ? `<img class="fkdl-plat-logo${inkCls}" src="${esc(logo)}" alt="" loading="lazy" decoding="async">` : `<span class="fkdl-plat-word">${esc(m.short || p.name || p.id)}</span>`}
      ${p.id === 'sw2' ? '<span class="fkdl-plat-subbadge">SWITCH 2</span>' : ''}
    </span>`;
  }

  function tabsBarHtml(favCount, allCount, rightHtml) {
    const tabs = [
      { id: 'spines', label: t('Plataformas'), icon: 'spines', cnt: 0 },
      { id: 'collections', label: t('Coleções'), icon: 'collections', cnt: colCache.items.length },
      { id: 'favorites', label: t('Favoritos'), icon: 'starLine', cnt: favCount },
      { id: 'all', label: t('Todos os jogos'), icon: 'library', cnt: allCount },
      { id: 'downloads', label: t('Downloads'), icon: 'download', cnt: 0 }
    ];
    if (repackAllowed) tabs.push({ id: 'repacks', label: 'Repacks', icon: 'box', cnt: 0 });

    let extra = rightHtml || '';
    if (uiState.subTab === 'spines') {
      extra += `
        <div class="fkdl-view-seg" role="group" aria-label="${t('Modo de visualização')}">
          <button type="button" class="fkdl-view-opt${uiState.platView === 'grid' ? ' sel' : ''}" data-fkdl-pview="grid" title="${t('Grade')}">${ICONS.library}<span>${t('Grade')}</span></button>
          <button type="button" class="fkdl-view-opt${uiState.platView === 'showcase' ? ' sel' : ''}" data-fkdl-pview="showcase" title="${t('Vitrine')}">${ICONS.showcase}<span>${t('Vitrine')}</span></button>
        </div>
        <button type="button" class="fkdl-btn" data-rc-rescan="1" title="${t('Escanear emuladores, lojas e jogos locais')}">${ICONS.refresh}<span>${t('Escanear agora')}</span></button>
        <button type="button" class="fkdl-btn is-ico" data-rc-scanlog="1" title="${t('Histórico de escaneamentos')}" aria-label="${t('Histórico de escaneamentos')}">${ICONS.clock}</button>
        <button type="button" class="fkdl-btn" data-open-local="1" title="${t('Jogos locais')}">${ICONS.folder}<span>${t('Jogos locais')}</span></button>
      `;
    }

    return `
      <div class="fkdl-tabs-bar">
        <nav class="fkdl-tabs" aria-label="${t('Visões da Biblioteca')}">
          ${tabs.map(tb => `
            <button type="button" class="fkdl-tab${uiState.subTab === tb.id ? ' sel' : ''}" data-fkdl-tab="${tb.id}">
              ${ICONS[tb.icon]}<span>${esc(tb.label)}</span>${tb.cnt ? `<span class="fkdl-tab-cnt">${tb.cnt}</span>` : ''}
            </button>
          `).join('')}
        </nav>
        ${extra ? `<div class="fkdl-tabs-extra">${extra}</div>` : ''}
      </div>
    `;
  }

  function gameTileHtml(x, showPlatChip, stats, favSet, gi, gameCfgMap) {
    const f = FLT();
    if (!f || !f.gameTileHtml) return '';
    const g = x.g;
    const stG = stats[g.id];
    const isNi = g.installed === false;
    const art = realArtOf(g);
    const fallback = (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.fallbackHtml)
      ? root.FORK_LAZY_COVERS.fallbackHtml(g.title, g)
      : `<div class="rh-cover-fb">${esc(g.title)}</div>`;
    return f.gameTileHtml({
      x,
      showPlatChip,
      stG,
      isFav: favSet.has(g.id),
      isNi,
      isRunning: !!(st.ctx && st.ctx.isGameRunning && st.ctx.isGameRunning(g.id)),
      art,
      fallback,
      platChip: showPlatChip && st.opts && st.opts.platChipHtml ? st.opts.platChipHtml(x) : '',
      a: achFor(g),
      hoursTxt: isNi ? t('Não instalado') : (stG && stG.totalSec ? fmtYearHours(stG.totalSec) : '- h'),
      gi,
      gameCfgMap,
      viewMode: uiState.gridView,
      ic: ICONS
    });
  }

  function renderPlatformsGrid(cards, allCount, pStats, gStats) {
    return `
      <div class="fkdl-plat-grid" role="list" aria-label="${t('Plataformas')}">
        ${cards.map(p => {
          const isAll = p.id === 'all' || p.isVirtualAll;
          const m = isAll ? { name: t('Toda a Biblioteca'), short: t('Tudo'), cardBg: 'linear-gradient(155deg, #0d9488 0%, #0f172a 58%, #1e1b4b 100%)' } : metaOf(p);
          const bg = m.cardBg || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';
          const cnt = isAll ? allCount : ((p.games && p.games.filter(g => g && g.kind !== 'random' && g.installed !== false).length) || 0);
          const hoursLabel = `${fmtYearHours((pStats[p.id] || {}).yearSec)} ${t('no ano')}`;
          const displayName = p.id === 'local' ? t('Jogos Locais') : (m.name || p.name || p.id);
          return `
            <button type="button" class="rcd-plat fkdl-spine" role="listitem" data-rcplat="${esc(p.id)}" aria-label="${esc(displayName)}, ${esc(hoursLabel)}, ${t({ one: '1 jogo', other: '{n} jogos' }, { n: cnt })}">
              <span class="fkdl-plat-cover" style="background:${esc(bg)}">
                ${platVisualHtml(p, m)}
              </span>
              <span class="fkdl-spine-meta">
                <span class="fkdl-spine-name">${esc(displayName)}</span>
                <span class="fkdl-spine-row">
                  <span class="fkdl-spine-sub">${ICONS.clock}<span>${esc(hoursLabel)}</span></span>
                  <span class="rcd-plat-count fkdl-spine-cnt" aria-hidden="true">${ICONS.game}<span>${cnt}</span></span>
                </span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderPlatformsShowcase(cards, allFlat, pStats, gStats) {
    if (!cards.length) return '';
    if (uiState.showcaseIdx >= cards.length) uiState.showcaseIdx = 0;
    const active = cards[uiState.showcaseIdx] || cards[0];
    const isAll = active.id === 'all' || active.isVirtualAll;
    const mAct = isAll ? { name: t('Toda a Biblioteca'), tagline: t('Catálogo Unificado · Todas as Plataformas'), cardBg: 'linear-gradient(155deg, #0d9488 0%, #0f172a 58%, #1e1b4b 100%)' } : metaOf(active);
    const platGames = (isAll ? allFlat.map(x => x.g) : (active.games || [])).filter(g => g && g.kind !== 'random' && g.installed !== false);
    const recent = platGames.slice().sort((a, b) => ((gStats[b.id] && gStats[b.id].lastMs) || 0) - ((gStats[a.id] && gStats[a.id].lastMs) || 0)).slice(0, 4);
    const { yearSec = 0, totalSec: secTotal = 0 } = pStats[active.id] || {};
    const displayName = active.id === 'local' ? t('Jogos Locais') : (mAct.name || active.name || active.id);

    return `
      <div class="fkdl-ps">
        <div class="fkdl-ps-strip-wrap">
          <button type="button" class="fkdl-ps-arrow left" data-fkdl-step="-1" aria-label="${t('Plataforma anterior')}">${ICONS.chevL}</button>
          <div class="fkdl-ps-strip" id="fkdlShowcaseStrip">
            ${cards.map((p, idx) => {
              const pAll = p.id === 'all' || p.isVirtualAll;
              const pm = pAll ? { name: t('Toda a Biblioteca'), cardBg: 'linear-gradient(155deg, #0d9488 0%, #0f172a 58%, #1e1b4b 100%)' } : metaOf(p);
              const pBg = pm.cardBg || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';
              const isAct = idx === uiState.showcaseIdx;
              return `
                <button type="button" class="fkdl-ps-card${isAct ? ' is-active' : ''}" data-fkdl-showidx="${idx}" data-rcplat-act="${esc(p.id)}">
                  <span class="fkdl-plat-cover" style="background:${esc(pBg)}">
                    ${platVisualHtml(p, pm)}
                    <span class="fkdl-ps-open-bar">${t('Abrir biblioteca')}</span>
                  </span>
                </button>
              `;
            }).join('')}
          </div>
          <button type="button" class="fkdl-ps-arrow right" data-fkdl-step="1" aria-label="${t('Próxima plataforma')}">${ICONS.chevR}</button>
        </div>

        <section class="fkdl-ps-panel">
          <div class="fkdl-ps-info">
            <span class="fkdl-ps-kicker">${esc(mAct.tagline || t('Biblioteca de jogos'))}</span>
            <h2 class="fkdl-ps-name">${esc(displayName)}</h2>
            <div class="fkdl-ps-stats">
              <span>${ICONS.game} ${t({ one: '1 jogo', other: '{n} jogos' }, { n: platGames.length })}</span>
              <span>${ICONS.clock} ${fmtYearHours(yearSec)} ${t('no ano')}</span>
              ${secTotal > 0 ? `<span>${fmtYearHours(secTotal)} ${t('no total')}</span>` : ''}
            </div>
            <div class="fkdl-ps-actions">
              <button type="button" class="fkdl-btn pri" data-rcplat="${esc(active.id)}">${ICONS.library}<span>${t('Abrir {nome}', { nome: displayName })}</span></button>
              ${active.id === 'local' ? `<button type="button" class="fkdl-btn" data-open-local="1">${ICONS.folder}<span>${t('Gerenciar pastas')}</span></button>` : active.id === 'web' ? `<button type="button" class="fkdl-btn" data-web-add="1">${ICONS.plus || ''}<span>${t('Adicionar jogo Web')}</span></button>` : ''}
            </div>
          </div>

          ${recent.length ? `
            <div class="fkdl-ps-recent">
              <span class="fkdl-ps-recent-lbl">${t('Últimos jogados')}</span>
              <div class="fkdl-ps-mini-row">
                ${recent.map(g => {
                  const u = realArtOf(g);
                  return `<button type="button" class="fkdl-ps-mini" data-fkdl-open-game="${esc(g.id)}" title="${esc(g.title)}">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : `<span class="rh-cover-fb">${esc(g.title)}</span>`}</button>`;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </section>
      </div>
    `;
  }

  function renderCollectionsTab(byId) {
    const items = colCache.items || [];
    if (!colCache.loaded && colCache.loading) {
      return `<div class="fkdl-empty"><h3>${t('Carregando coleções…')}</h3></div>`;
    }
    if (!items.length) {
      return `<div class="fkdl-empty">
        <h3>${t('Nenhuma coleção ainda')}</h3>
        <p>${t('Crie coleções personalizadas no Modo Console ou organize seus jogos por gênero e franquia.')}</p>
      </div>`;
    }
    return `
      <div class="fkdl-col-bar">
        <div>
          <h2>${t('Suas coleções')}</h2>
          <p class="fkdl-tnum">${t({ one: '1 coleção', other: '{n} coleções' }, { n: items.length })}</p>
        </div>
      </div>
      <div class="fkdl-col-grid">
        ${items.map(col => {
          const gameIds = Array.isArray(col.gameIds) ? col.gameIds : [];
          const games = gameIds.map(id => byId.get(id)).filter(Boolean);
          const coverImg = col.coverArt || col.presetArt || '';
          const fan = games.slice(0, 3).map((x, idx) => {
            const u = realArtOf(x.g);
            return `<span class="fkdl-col-fan-c c${idx}">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : ''}</span>`;
          }).join('');
          const kindLbl = col.kindLabel || (col.kind === 'franchise' ? t('Franquia') : col.kind === 'genre' ? t('Gênero') : t('Personalizada'));
          return `
            <button type="button" class="fkdl-col-card" data-fkdl-col="${esc(col.id)}">
              <span class="fkdl-col-cover" style="background:${esc(col.cardBg || 'linear-gradient(155deg, #1f2937 0%, #111318 100%)')}">
                ${coverImg ? `<img class="fkdl-col-img" src="${esc(coverImg)}" alt="" loading="lazy">` : `<span class="fkdl-col-fan">${fan}</span>`}
                <span class="fkdl-col-scrim" aria-hidden="true"></span>
                <span class="fkdl-col-pill">${esc(kindLbl)}</span>
              </span>
              <span class="fkdl-spine-meta">
                <span class="fkdl-spine-name">${esc(col.name)}</span>
                <span class="fkdl-spine-row">
                  <span class="fkdl-spine-sub">${esc(col.description || kindLbl)}</span>
                  <span class="fkdl-spine-cnt">${ICONS.game}<span>${games.length}</span></span>
                </span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  function actionsMenuHtml(filterSys, isAll, steamBusy) {
    const f = FLT();
    return f && f.actionsMenuHtml ? f.actionsMenuHtml(filterSys, isAll, steamBusy, ICONS) : '';
  }

  function prepareGameList({ entries, meta, search, defaultSort, defaultShowNotInstalled, showPlatforms, showInstall }) {
    const f = FLT();
    const stats = (st.ctx && st.ctx.getGameStats && st.ctx.getGameStats()) || {};
    const cfg = (st.ctx && st.ctx.getConfig && st.ctx.getConfig()) || {};
    const gameCfgMap = cfg.games || {};
    const favArr = (cfg.ui && cfg.ui.favorites) || [];
    const favSet = new Set(favArr);

    // mesmo jogo em duas lojas = um card, contado depois dos filtros (D9)
    const one = l => (st.ctx && st.ctx.oneCard ? st.ctx.oneCard(l, x => x.g) : l);
    if (!f) {
      const list = one(filterAndSortEntries(entries, search, uiState.filters.sort || defaultSort || 'az', stats));
      return { list, facets: {}, stats, favSet, gameCfgMap, filterCount: 0 };
    }
    const facets = f.buildFacets(entries, { meta, gameCfgMap, achFor });
    const list = one(f.applyFiltersAndSort(entries, uiState.filters, {
      query: search,
      stats,
      gameCfgMap,
      achFor,
      defaultShowNotInstalled
    }));
    const filterCount = f.countActiveFilters(uiState.filters);
    return { list, facets, stats, favSet, gameCfgMap, filterCount, showPlatforms, showInstall, defaultSort: defaultSort || 'az' };
  }

  function renderGameListBody(prepared, opts) {
    const f = FLT();
    const o = opts || {};
    const { list, facets, stats, favSet, gameCfgMap } = prepared;
    const useVgrid = !!(root.FORK_VGRID && list.length >= root.FORK_VGRID.MIN);
    st.activeList = list;
    st.activeListOpts = { showPlatChip: !!o.showPlatChip, stats, favSet, gameCfgMap, useVgrid, filterSys: o.filterSys || 'all' };
    const gridInner = useVgrid ? '' : list.map((x, idx) => gameTileHtml(x, o.showPlatChip, stats, favSet, idx, gameCfgMap)).join('');
    return f && f.listBodyHtml ? f.listBodyHtml({
      list, facets, filterState: uiState.filters, drawerOpen: uiState.drawerOpen, collapsed: uiState.collapsed,
      showPlatforms: prepared.showPlatforms, showInstall: prepared.showInstall, defaultSort: prepared.defaultSort,
      gridView: uiState.gridView, useVgrid, gridInner, search: o.search, filterCount: prepared.filterCount, web: o.filterSys === 'web'
    }) : '';
  }

  function render() {
    if (!st || !st.host || !st.ctx) return;
    if (vgrid) { vgrid.destroy(); vgrid = null; }
    const { host, ctx, hubState, opts } = st;
    const LJ = root.FORK_DESKTOP_LOJAS;
    const f = FLT();
    const rawAll = opts.allGamesFlat ? opts.allGamesFlat() : [];
    const fullAll = (LJ && LJ.fullFlat) ? LJ.fullFlat(ctx) : rawAll;
    const effectiveFilter = st.mode === 'library' ? (hubState.libFilterSys || 'all') : 'all';
    const defaultShowNi = !!(ctx.getShowNotInstalled && ctx.getShowNotInstalled(effectiveFilter));
    const allForLookup = fullAll.length >= rawAll.length ? fullAll : rawAll;
    st.byId = new Map(allForLookup.map(x => [x.g.id, x]));
    st.activeList = null;
    st.activeListOpts = null;

    const rawPlats = (ctx.getStorePlatformsFull ? ctx.getStorePlatformsFull() : (ctx.getShelves() || []).filter(s => s && s.id !== 'home' && s.games && s.games.length));
    const meta = (ctx.getPlatformMeta && ctx.getPlatformMeta()) || {};
    const pStats = (ctx.getPlatformStats && ctx.getPlatformStats()) || {};
    const gStats = (ctx.getGameStats && ctx.getGameStats()) || {};
    const plats = root.FORK_WEB_GAMES && !rawPlats.some(p => p && p.id === 'web') ? rawPlats.concat({ id: 'web', kind: 'steam', name: 'Web', games: [] }) : rawPlats; // o primeiro jogo Web entra por aqui
    const orderedPlats = orderDesktopPlatforms(plats, secondsBy(pStats, 'yearSec'), secondsBy(pStats, 'totalSec'));
    const platCards = [{ id: 'all', name: t('Toda a Biblioteca'), isVirtualAll: true }].concat(orderedPlats);

    ensureAchMap();
    ensureCollections();
    ensureRepackAccess();

    const favIds = new Set(((ctx.getConfig && ctx.getConfig().ui && ctx.getConfig().ui.favorites) || []));
    const favEntries = allForLookup.filter(x => favIds.has(x.g.id));
    const steamBusy = !!(root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.isLibraryRefreshing && root.FORK_STEAM_DOWNLOADS.isLibraryRefreshing());
    const search = hubState.libSearch || '';

    let html = '';
    let isShowcase = false;

    if (st.mode === 'library') {
      // Drill-down em plataforma específica (ou Toda a Biblioteca via clique no card 'all')
      const isAll = effectiveFilter === 'all';
      const activePlat = !isAll ? orderedPlats.find(s => s.id === effectiveFilter) : null;
      const activeTitle = activePlat ? ((meta[activePlat.id] && meta[activePlat.id].name) || activePlat.name) : t('Toda a Biblioteca');
      const activeLogo = activePlat ? platLogoOf(activePlat) : '';
      const entries = fullAll.filter(x => isAll || (x.platId || x.sh.id) === effectiveFilter);
      const prepared = prepareGameList({
        entries,
        meta,
        search,
        defaultSort: 'az',
        defaultShowNotInstalled: defaultShowNi,
        showPlatforms: isAll,
        showInstall: true
      });
      const countLabel = t({ one: '1 jogo', other: '{n} jogos' }, { n: prepared.list.length });
      const toolbarHtml = f ? f.toolbarControlsHtml({
        search,
        placeholder: t('Buscar em {lugar}', { lugar: activeTitle }),
        viewMode: uiState.gridView,
        filterCount: prepared.filterCount,
        viewOpen: uiState.openPop === 'view',
        coverSize: root.FORK_COVER_SIZE ? root.FORK_COVER_SIZE.get() : '',
        actionsOpen: uiState.openPop === 'actions',
        drawerOpen: uiState.drawerOpen,
        actionsHtml: actionsMenuHtml(effectiveFilter, isAll, steamBusy)
      }) : '';

      html = `
        <div class="fkdl-wrap">
          <div class="fkdl-drill-bar">
            <div class="fkdl-drill-left">
              <button type="button" class="fk-back" data-rcback="platforms" aria-label="${t('Voltar para a Biblioteca')}" title="${t('Voltar para a Biblioteca (Esc)')}">${ICONS.back}<span>${t('Voltar')}</span></button>
              <div class="fkdl-drill-id">
                ${activeLogo ? `<img class="fkdl-plat-head-logo" src="${esc(activeLogo)}" alt="">` : ''}
                <h1 class="fkdl-drill-title">${esc(activeTitle)}</h1>
                <span class="fkdl-drill-cnt fkdl-tnum">${esc(countLabel)}</span>
              </div>
            </div>
            ${toolbarHtml}
          </div>
          ${renderGameListBody(prepared, { showPlatChip: isAll, search, filterSys: effectiveFilter })}
        </div>
      `;
    } else if (uiState.drillColId) {
      const col = (colCache.items || []).find(c => c.id === uiState.drillColId);
      if (!col) { uiState.drillColId = null; render(); return; }
      const colEntries = (col.gameIds || []).map(id => st.byId.get(id)).filter(Boolean);
      const prepared = prepareGameList({
        entries: colEntries,
        meta,
        search,
        defaultSort: 'az',
        defaultShowNotInstalled: true,
        showPlatforms: true,
        showInstall: true
      });
      const countLabel = t({ one: '1 jogo', other: '{n} jogos' }, { n: prepared.list.length });
      const toolbarHtml = f ? f.toolbarControlsHtml({
        search,
        placeholder: t('Buscar em {lugar}', { lugar: col.name }),
        viewMode: uiState.gridView,
        filterCount: prepared.filterCount,
        viewOpen: uiState.openPop === 'view',
        coverSize: root.FORK_COVER_SIZE ? root.FORK_COVER_SIZE.get() : '',
        actionsOpen: false,
        drawerOpen: uiState.drawerOpen,
        actionsHtml: ''
      }) : '';

      html = `
        <div class="fkdl-wrap">
          <div class="fkdl-drill-bar">
            <div class="fkdl-drill-left">
              <button type="button" class="fk-back" data-rcback="platforms" aria-label="${t('Voltar para a Biblioteca')}" title="${t('Voltar para a Biblioteca (Esc)')}">${ICONS.back}<span>${t('Voltar')}</span></button>
              <div class="fkdl-drill-id">
                <h1 class="fkdl-drill-title">${esc(col.name)}</h1>
                <span class="fkdl-drill-cnt fkdl-tnum">${esc(countLabel)}</span>
              </div>
            </div>
            ${toolbarHtml}
          </div>
          ${renderGameListBody(prepared, { showPlatChip: true, search, filterSys: 'all' })}
        </div>
      `;
    } else {
      // Plataformas e Coleções: com texto na busca, os jogos da biblioteca inteira entram no lugar dos cartões
      const searchTab = uiState.subTab === 'spines' || uiState.subTab === 'collections';
      const finding = searchTab && !!search.trim();
      isShowcase = !finding && uiState.subTab === 'spines' && uiState.platView === 'showcase' && platCards.length > 0;
      const activeShow = isShowcase ? (platCards[uiState.showcaseIdx] || platCards[0]) : null;
      const showMeta = activeShow ? (activeShow.id === 'all' ? { cardBg: 'linear-gradient(155deg, #0d9488 0%, #0f172a 58%, #1e1b4b 100%)' } : metaOf(activeShow)) : null;
      const showSample = activeShow && !activeShow.isVirtualAll ? ((activeShow.games || []).find(g => g && realArtOf(g)) || null) : null;
      const bgHtml = isShowcase
        ? `<div class="fkdl-ps-bg" style="background:${esc((showMeta && showMeta.cardBg) || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)')}" aria-hidden="true">${showSample ? `<img class="fkdl-ps-bg-img" src="${esc(realArtOf(showSample))}" alt="">` : ''}<div class="fkdl-ps-bg-scrim"></div></div>`
        : '';

      let body = '';
      let rightBarHtml = searchTab && f ? f.searchPillHtml(search, t('Buscar jogo…')) : '';
      let visibleAllCount = rawAll.length;

      if (finding) {
        const prepared = prepareGameList({ entries: fullAll, meta, search, defaultSort: 'az', defaultShowNotInstalled: defaultShowNi, showPlatforms: true, showInstall: true });
        body = renderGameListBody(prepared, { showPlatChip: true, search, filterSys: 'all' });
      } else if (uiState.subTab === 'spines') {
        body = isShowcase
          ? renderPlatformsShowcase(platCards, rawAll, pStats, gStats)
          : renderPlatformsGrid(platCards, rawAll.length, pStats, gStats);
      } else if (uiState.subTab === 'collections') {
        body = renderCollectionsTab(st.byId);
      } else if (uiState.subTab === 'favorites') {
        const prepared = prepareGameList({
          entries: favEntries,
          meta,
          search,
          defaultSort: 'recent',
          defaultShowNotInstalled: true,
          showPlatforms: true,
          showInstall: true
        });
        rightBarHtml = f ? f.toolbarControlsHtml({
          search,
          placeholder: t('Buscar nos favoritos'),
          viewMode: uiState.gridView,
          filterCount: prepared.filterCount,
          viewOpen: uiState.openPop === 'view',
          coverSize: root.FORK_COVER_SIZE ? root.FORK_COVER_SIZE.get() : '',
          actionsOpen: false,
          drawerOpen: uiState.drawerOpen,
          actionsHtml: ''
        }) : '';
        body = renderGameListBody(prepared, { showPlatChip: true, search, filterSys: 'all' });
      } else if (uiState.subTab === 'all') {
        const prepared = prepareGameList({
          entries: fullAll,
          meta,
          search,
          defaultSort: 'az',
          defaultShowNotInstalled: defaultShowNi,
          showPlatforms: true,
          showInstall: true
        });
        visibleAllCount = prepared.list.length;
        rightBarHtml = f ? f.toolbarControlsHtml({
          search,
          placeholder: t('Buscar na biblioteca'),
          viewMode: uiState.gridView,
          filterCount: prepared.filterCount,
          viewOpen: uiState.openPop === 'view',
          coverSize: root.FORK_COVER_SIZE ? root.FORK_COVER_SIZE.get() : '',
          actionsOpen: uiState.openPop === 'actions',
          drawerOpen: uiState.drawerOpen,
          actionsHtml: actionsMenuHtml('all', true, steamBusy)
        }) : '';
        body = renderGameListBody(prepared, { showPlatChip: true, search, filterSys: 'all' });
      } else if (uiState.subTab === 'downloads') {
        body = '<div class="fkdl-dl-host"></div>';
      } else if (uiState.subTab === 'apps') {
        body = '<div class="fkdl-apps-host"></div>';
      } else if (uiState.subTab === 'repacks') {
        body = `<div class="fkdl-empty"><h3>Repacks</h3><p>${t('Abra a aba Repacks no Modo Console ou na Loja para explorar o catálogo completo.')}</p><button type="button" class="fkdl-btn pri" data-fkdl-open-store-repacks="1">${t('Abrir na Loja')}</button></div>`;
      }

      html = `
        <div class="fkdl-wrap${isShowcase ? ' is-showcase' : ''}">
          ${bgHtml}
          ${tabsBarHtml(favEntries.length, visibleAllCount, rightBarHtml)}
          ${body}
        </div>
      `;
    }

    const typing = document.activeElement && document.activeElement.id === 'rcLibSearch' && host.contains(document.activeElement) ? document.activeElement.selectionStart : -1;
    host.innerHTML = html;
    const field = typing >= 0 && host.querySelector('#rcLibSearch');
    if (field) { field.focus({ preventScroll: true }); field.setSelectionRange(typing, typing); }

    // Monta grade virtualizada quando houver 120+ itens (sem cortar em 240)
    const gridEl = host.querySelector('.fkdl-grid[data-fkdl-vgrid="1"]');
    if (gridEl && st.activeList && st.activeListOpts && st.activeListOpts.useVgrid && root.FORK_VGRID) {
      const list = st.activeList;
      const ao = st.activeListOpts;
      const scroller = host.closest('.rc-main') || host.parentElement || document.documentElement;
      const fillCovers = els => {
        if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.fill && ctx && ctx.getCoverUrl) {
          for (const el of els) {
            const item = st.byId && st.byId.get(el.dataset.gid);
            if (item && !realArtOf(item.g)) {
              const url = ctx.getCoverUrl(item.g);
              const art = el.querySelector('.rc-card-art');
              if (url && art && !art.querySelector('img')) {
                const fb = art.querySelector('.rh-cover-fb');
                if (fb) fb.remove();
                art.insertAdjacentHTML('afterbegin', `<img src="${esc(url)}" alt="" loading="lazy" decoding="async">`);
              }
            }
          }
        }
        if (achCache.data) {
          for (const el of els) {
            const badge = el.querySelector('.fkdl-ach');
            const item = st.byId && st.byId.get(el.dataset.gid);
            if (!badge || !item) continue;
            const a = achFor(item.g);
            if (a) {
              badge.innerHTML = `${ICONS.trophy}<span>${a.earned}/${a.total}</span>`;
              badge.classList.toggle('is-done', a.earned >= a.total);
            }
          }
        }
        if (LJ && LJ.decorateCards) LJ.decorateCards(els, ctx, ao.filterSys);
      };
      vgrid = root.FORK_VGRID.attach({
        grid: gridEl,
        scroller,
        count: list.length,
        tileHtml: i => gameTileHtml(list[i], ao.showPlatChip, ao.stats, ao.favSet, i, ao.gameCfgMap),
        onTiles: fillCovers
      });
    }

    // Monta Downloads Steam real se estiver na aba Downloads
    if (st.mode === 'platforms' && uiState.subTab === 'downloads') {
      const dlHost = host.querySelector('.fkdl-dl-host');
      if (dlHost && root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.mount) {
        root.FORK_STEAM_DOWNLOADS.mount(dlHost, { consoleMode: false });
      }
    }
    if (st.mode === 'platforms' && uiState.subTab === 'apps') {
      const appsHost = host.querySelector('.fkdl-apps-host');
      if (appsHost && root.FORK_MUSIC_HUB && root.FORK_MUSIC_HUB.mount) {
        root.FORK_MUSIC_HUB.mount(appsHost, { consoleMode: false, tab: uiState.appsTab || undefined });
      }
    }

    // Lazy covers (para grades pequenas / vitrine / coleções)
    if (coverWatch) coverWatch.stop();
    if (!vgrid && root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.watch) {
      coverWatch = root.FORK_LAZY_COVERS.watch(host, el => {
        const card = el.closest('.rc-card');
        const item = card && st.byId.get(card.dataset.gid);
        return item ? item.g : null;
      }, g => (g && ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : ''));
    }

    // Decoração de lojas (selos Novo / Não instalado) quando não virtualizado
    if (!vgrid && LJ && (st.mode === 'library' || uiState.subTab === 'all' || uiState.subTab === 'favorites' || uiState.drillColId)) {
      LJ.decorate(host, 'library', ctx, hubState);
    }

    bindEvents(host, platCards);
  }

  function bindEvents(host, platCards) {
    const { ctx, hubState, opts } = st;

    // Abas nível 2
    host.querySelectorAll('[data-fkdl-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (uiState.subTab === 'downloads' && root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.unmount) {
          root.FORK_STEAM_DOWNLOADS.unmount();
        }
        if (uiState.subTab === 'apps' && root.FORK_MUSIC_HUB && root.FORK_MUSIC_HUB.unmount) {
          root.FORK_MUSIC_HUB.unmount();
        }
        uiState.subTab = btn.dataset.fkdlTab;
        uiState.drillColId = null;
        uiState.drawerOpen = false;
        uiState.openPop = '';
        hubState.libSearch = '';
        resetFilters(uiState.subTab === 'favorites' ? 'recent' : 'az');
        render();
      });
    });

    // Alternância Grade / Vitrine
    host.querySelectorAll('[data-fkdl-pview]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.platView = btn.dataset.fkdlPview === 'showcase' ? 'showcase' : 'grid';
        savePlatView(uiState.platView);
        hubState.libSearch = '';
        render();
      });
    });

    // Cliques em plataformas (Grade ou botão Abrir na Vitrine)
    host.querySelectorAll('[data-rcplat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.rcplat || 'all';
        if (pid === 'all' && st.mode === 'platforms') {
          uiState.subTab = 'all';
          hubState.libFilterSys = 'all';
          hubState.libSearch = '';
          ctx && ctx.playSfx && ctx.playSfx('open');
          render();
          return;
        }
        hubState.libFilterSys = pid;
        hubState.libFromPlatforms = true;
        hubState.libSearch = '';
        hubState.tab = 'library';
        ctx && ctx.playSfx && ctx.playSfx('open');
        if (opts.onHubRerender) opts.onHubRerender();
      });
    });

    // Vitrine: clique em card (seleciona ou abre se já ativo) e setas
    host.querySelectorAll('[data-fkdl-showidx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.fkdlShowidx);
        if (idx === uiState.showcaseIdx) {
          const pid = btn.dataset.rcplatAct || 'all';
          if (pid === 'all') { uiState.subTab = 'all'; render(); }
          else {
            hubState.libFilterSys = pid;
            hubState.libFromPlatforms = true;
            hubState.libSearch = '';
            hubState.tab = 'library';
            if (opts.onHubRerender) opts.onHubRerender();
          }
        } else {
          uiState.showcaseIdx = idx;
          render();
        }
      });
    });
    host.querySelectorAll('[data-fkdl-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const step = Number(btn.dataset.fkdlStep);
        uiState.showcaseIdx = (uiState.showcaseIdx + step + platCards.length) % platCards.length;
        render();
      });
    });
    const activeShowCard = host.querySelector('.fkdl-ps-card.is-active');
    if (activeShowCard && activeShowCard.scrollIntoView) {
      activeShowCard.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });
    }
    const strip = host.querySelector('#fkdlShowcaseStrip');
    if (strip) {
      strip.addEventListener('wheel', e => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          strip.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    }

    // Mini-capas recentes na Vitrine
    host.querySelectorAll('[data-fkdl-open-game]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = st.byId && st.byId.get(btn.dataset.fkdlOpenGame);
        if (item && ctx.openDetails) ctx.openDetails(item.g, item.sh);
      });
    });

    // Coleções
    host.querySelectorAll('[data-fkdl-col]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.drillColId = btn.dataset.fkdlCol;
        uiState.drawerOpen = false;
        uiState.openPop = '';
        hubState.libSearch = '';
        resetFilters('az');
        render();
      });
    });

    // Voltar
    host.querySelectorAll('[data-rcback="platforms"]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.drawerOpen = false;
        uiState.openPop = '';
        resetFilters('az');
        if (uiState.drillColId) {
          uiState.drillColId = null;
          hubState.libSearch = '';
          ctx && ctx.playSfx && ctx.playSfx('back');
          render();
          return;
        }
        hubState.libFromPlatforms = false;
        hubState.tab = 'platforms';
        ctx && ctx.playSfx && ctx.playSfx('back');
        if (opts.onHubRerender) opts.onHubRerender();
      });
    });

    // Delegação na grade/lista (compatível com FORK_VGRID)
    const gridEl = host.querySelector('.fkdl-grid');
    if (gridEl) {
      gridEl.addEventListener('click', e => {
        const favBtn = e.target.closest('[data-fkdl-fav]');
        if (favBtn) {
          e.stopPropagation();
          const gid = favBtn.dataset.fkdlFav;
          if (ctx && ctx.toggleFavorite) {
            ctx.toggleFavorite(gid);
            render();
          }
          return;
        }
        const playBtn = e.target.closest('[data-fkdl-play]');
        if (playBtn) {
          e.stopPropagation();
          const item = st.byId && st.byId.get(playBtn.dataset.fkdlPlay);
          if (!item) return;
          if (item.g.installed === false) {
            if (ctx.installGame) ctx.installGame(item.g);
          } else if (ctx.launchGame) {
            ctx.launchGame(item.g, item.sh);
          }
          return;
        }
        const card = e.target.closest('.rc-card.fkdl-tile');
        if (card) {
          const item = st.byId && st.byId.get(card.dataset.gid);
          if (item && ctx.openDetails) ctx.openDetails(item.g, item.sh);
        }
      });
      gridEl.addEventListener('contextmenu', ev => {
        const card = ev.target.closest('.rc-card.fkdl-tile');
        if (!card) return;
        const item = st.byId && st.byId.get(card.dataset.gid);
        if (!item || !opts.openContextMenu) return;
        ev.preventDefault();
        ev.stopPropagation();
        opts.openContextMenu(item, ev.clientX, ev.clientY, render);
      });
    }

    // Helper para preservar scroll da gaveta ao mudar filtros
    const rerenderKeepDrawerScroll = () => {
      const drBody = host.querySelector('.fkdl-dr-body');
      const top = drBody ? drBody.scrollTop : 0;
      render();
      const nextBody = host.querySelector('.fkdl-dr-body');
      if (nextBody && top) nextBody.scrollTop = top;
    };

    // Popovers (Visualização e Ações)
    host.querySelectorAll('[data-fkdl-pop]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const kind = btn.dataset.fkdlPop;
        uiState.openPop = uiState.openPop === kind ? '' : kind;
        render();
      });
    });
    host.querySelectorAll('[data-fkdl-csize]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation(); // o menu fica aberto para comparar os tamanhos
        if (root.FORK_COVER_SIZE) root.FORK_COVER_SIZE.set(btn.dataset.fkdlCsize);
        const pad = btn.classList.contains('fk-pad-focus');
        render();
        const again = host.querySelector(`[data-fkdl-csize="${btn.dataset.fkdlCsize}"]`); // o menu foi redesenhado: o foco volta ao mesmo botão
        if (again) { again.focus({ preventScroll: true }); again.classList.toggle('fk-pad-focus', pad); }
      });
    });
    host.querySelectorAll('[data-fkdl-gview]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        uiState.gridView = btn.dataset.fkdlGview || 'grid';
        saveGridView(uiState.gridView);
        uiState.openPop = '';
        render();
      });
    });

    // Gaveta "Filtrar e ordenar"
    host.querySelectorAll('[data-fkdl-drawer-toggle]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        uiState.openPop = '';
        uiState.drawerOpen = !uiState.drawerOpen;
        render();
      });
    });
    host.querySelectorAll('[data-fkdl-drawer-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.drawerOpen = false;
        render();
      });
    });
    host.querySelectorAll('[data-fkdl-sec-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sec = btn.dataset.fkdlSecToggle;
        uiState.collapsed[sec] = !uiState.collapsed[sec];
        rerenderKeepDrawerScroll();
      });
    });
    host.querySelectorAll('[data-fkdl-sort]').forEach(inp => {
      inp.addEventListener('change', () => {
        uiState.filters.sort = inp.value || 'az';
        rerenderKeepDrawerScroll();
      });
    });
    host.querySelectorAll('[data-fkdl-fgroup]').forEach(inp => {
      inp.addEventListener('change', () => {
        const grp = inp.dataset.fkdlFgroup;
        const val = inp.value;
        if (!Array.isArray(uiState.filters[grp])) uiState.filters[grp] = [];
        const arr = uiState.filters[grp];
        const idx = arr.indexOf(val);
        if (inp.checked && idx < 0) arr.push(val);
        else if (!inp.checked && idx >= 0) arr.splice(idx, 1);
        rerenderKeepDrawerScroll();
      });
    });
    host.querySelectorAll('[data-fkdl-rm-group]').forEach(btn => {
      btn.addEventListener('click', () => {
        const grp = btn.dataset.fkdlRmGroup;
        const val = btn.dataset.fkdlRmId;
        if (Array.isArray(uiState.filters[grp])) {
          uiState.filters[grp] = uiState.filters[grp].filter(x => x !== val);
        }
        render();
      });
    });
    host.querySelectorAll('[data-fkdl-clear-all]').forEach(btn => {
      btn.addEventListener('click', () => {
        hubState.libSearch = '';
        resetFilters(uiState.subTab === 'favorites' && st.mode === 'platforms' && !uiState.drillColId ? 'recent' : 'az');
        rerenderKeepDrawerScroll();
      });
    });

    // Busca
    const searchInput = host.querySelector('#rcLibSearch');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        // a busca que começa numa aba sem gaveta não herda filtro deixado por outra tela
        if (!hubState.libSearch && st.mode === 'platforms' && !uiState.drillColId && (uiState.subTab === 'spines' || uiState.subTab === 'collections')) resetFilters('az');
        hubState.libSearch = searchInput.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          if (!host.isConnected) return;
          render();
        }, 180);
      });
    }

    // Botões de ação (local, refresh, steam)
    host.querySelectorAll('[data-open-local]').forEach(b => {
      b.addEventListener('click', () => {
        if (root.FORK_LOCAL_LIB && root.FORK_LOCAL_LIB.openModal) root.FORK_LOCAL_LIB.openModal('folders');
        else if (ctx && ctx.openTool) ctx.openTool('local');
      });
    });
    host.querySelectorAll('[data-web-add]').forEach(b => b.addEventListener('click', () => root.FORK_WEB_GAMES.add()));
    host.querySelectorAll('[data-local-quick]').forEach(b => {
      b.addEventListener('click', async () => {
        const act = b.getAttribute('data-local-quick');
        if (act === 'scan') {
          if (root.FORK_LOCAL_LIB && root.FORK_LOCAL_LIB.openModal) root.FORK_LOCAL_LIB.openModal('scan', { autoScan: true });
          return;
        }
        if (act === 'addExe') {
          const f = forkApi();
          if (!f || !f.localPickAndAddExe) return;
          const r = await f.localPickAndAddExe();
          if (r && r.ok) {
            if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.refreshLocalIcons) root.FORK_LAZY_COVERS.refreshLocalIcons();
            if (root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.rescanLibrary) await root.BS_FORK_BRIDGE.rescanLibrary();
            render();
          }
        }
      });
    });
    host.querySelectorAll('[data-rc-scanlog]').forEach(b => b.addEventListener('click', () => root.FORK_HUB && root.FORK_HUB.openTool('library-scan')));
    host.querySelectorAll('[data-emu-refresh], [data-rc-rescan]').forEach(b => {
      b.addEventListener('click', async () => {
        if (b.hasAttribute('data-rc-rescan') && root.FORK_HUB && root.FORK_HUB.scanLibrary) { root.FORK_HUB.scanLibrary(); return; } // VARREDURA-BIBLIOTECA D4
        b.disabled = true;
        b.classList.add('is-spinning');
        try {
          if (root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.rescanLibrary) await root.BS_FORK_BRIDGE.rescanLibrary();
          else if (root.boxshelf && root.boxshelf.scan) await root.boxshelf.scan();
          render();
        } catch (e) {
          console.warn('[fork:desktop-library] refresh falhou:', e && e.message);
        } finally {
          b.disabled = false;
          b.classList.remove('is-spinning');
        }
      });
    });
    host.querySelectorAll('[data-steam-act]').forEach(b => {
      b.addEventListener('click', async () => {
        const act = b.getAttribute('data-steam-act');
        if (act === 'downloads') {
          if (root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.openPage) root.FORK_STEAM_DOWNLOADS.openPage();
          return;
        }
        if (act === 'refresh') {
          b.disabled = true;
          b.classList.add('is-spinning');
          try {
            if (root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads) {
              await root.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads();
            } else if (root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.rescanLibrary) {
              await root.BS_FORK_BRIDGE.rescanLibrary();
            }
          } finally {
            render();
          }
        }
      });
    });
    host.querySelectorAll('[data-fkdl-open-store-repacks]').forEach(b => {
      b.addEventListener('click', () => {
        hubState.storeSubTab = 'repacks';
        hubState.tab = 'store';
        if (opts.onHubRerender) opts.onHubRerender();
      });
    });
  }

  function mount(host, ctx, opts) {
    unmount();
    uiState.platView = getSavedPlatView();
    uiState.gridView = getSavedGridView();
    uiState.openPop = '';
    uiState.drawerOpen = false;
    resetFilters('az');
    st = {
      host,
      ctx,
      mode: (opts && opts.mode) || 'platforms',
      hubState: (opts && opts.hubState) || {},
      opts: opts || {},
      byId: new Map()
    };
    if (typeof document !== 'undefined') {
      docClickHandler = e => {
        if (!uiState.openPop) return;
        if (e.target && e.target.closest && e.target.closest('.fkdl-pop-anchor')) return;
        uiState.openPop = '';
        render();
      };
      docKeyHandler = e => {
        if (e.key !== 'Escape') return;
        if (uiState.openPop) {
          e.stopPropagation();
          uiState.openPop = '';
          render();
        } else if (uiState.drawerOpen) {
          e.stopPropagation();
          uiState.drawerOpen = false;
          render();
        }
      };
      document.addEventListener('click', docClickHandler);
      document.addEventListener('keydown', docKeyHandler);
    }
    render();
  }

  function unmount() {
    clearTimeout(searchTimer);
    searchTimer = null;
    if (vgrid) { vgrid.destroy(); vgrid = null; }
    if (coverWatch) { coverWatch.stop(); coverWatch = null; }
    if (typeof document !== 'undefined') {
      if (docClickHandler) { document.removeEventListener('click', docClickHandler); docClickHandler = null; }
      if (docKeyHandler) { document.removeEventListener('keydown', docKeyHandler); docKeyHandler = null; }
    }
    if (uiState.subTab === 'downloads' && root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.unmount) {
      root.FORK_STEAM_DOWNLOADS.unmount();
    }
    if (uiState.subTab === 'apps' && root.FORK_MUSIC_HUB && root.FORK_MUSIC_HUB.unmount) {
      root.FORK_MUSIC_HUB.unmount();
    }
    st = null;
  }

  function openApps(opts = {}) {
    const sideBtn = document.querySelector('.rc-side [data-nav="apps"]');
    if (sideBtn) { sideBtn.click(); return; }
    uiState.subTab = 'apps';
    uiState.appsTab = (opts && opts.tab) || '';
    if (st) render();
  }

  const API = {
    mount,
    unmount,
    openApps,
    fmtYearHours,
    secondsBy,
    orderDesktopPlatforms,
    filterAndSortEntries
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.FORK_DESKTOP_LIBRARY = API;
})(typeof window !== 'undefined' ? window : globalThis);
