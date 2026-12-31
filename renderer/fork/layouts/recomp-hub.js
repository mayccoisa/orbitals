'use strict';
// [FORK] Recomp Hub: Início, Notícias e Save Vault

window.FORK_LAYOUT_RECOMP_HUB = (() => {
  const esc = window.FORK_ESC; // [FORK] util/esc.js, loaded first
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const LAZY = window.FORK_LAZY_COVERS || {
    realArtOf: g => (g && g.art && (g.art.front || g.art.hero || (Array.isArray(g.art.manual) && g.art.manual[0]))) || '',
    fallbackHtml: t => `<div class="rh-cover-fb">${esc ? esc(t || '') : String(t || '')}</div>`,
    norm: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    watch: () => ({ stop() {}, disconnect() {} })
  }; // [perf] covers drawn on demand + accent-free search
  let coverWatch = null; // [perf] placeholder covers of the cards on screen
  let libSearchTimer = null; // the library is re-rendered once the user stops typing
  const fmt = s => window.FORK_ACTIVITY ? window.FORK_ACTIVITY.fmtDuration(s) : `${Math.round((s || 0) / 60)} min`;
  const fmtDt = ms => window.FORK_ACTIVITY ? window.FORK_ACTIVITY.fmtDateTime(ms) : '';

  const ICON_LAST_PLAYED = '<svg class="rc-meta-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>';
  const ICON_PLAYTIME = '<svg class="rc-meta-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9.5 2h5"/></svg>';

  function fmtRel(ms) {
    if (!ms) return t('Ainda não jogado');
    const diff = Date.now() - ms;
    const days = Math.floor(diff / 86400e3);
    if (days <= 0) return t('hoje');
    if (days === 1) return t('ontem');
    if (days < 7) return t('há {n} dias', { n: days });
    if (days < 14) return t('semana passada');
    if (days < 60) return t('há {n} sem.', { n: Math.floor(days / 7) });
    const months = Math.max(1, Math.floor(days / 30));
    return months < 12 ? t({ one: 'há 1 mês', other: 'há {n} meses' }, { n: months }) : t('há {n}a', { n: Math.floor(days / 365) });
  }

  function lastPlayedBadgeHtml(lastMs, totalSec, fallbackText) {
    if (lastMs) {
      const rel = esc(fmtRel(lastMs));
      const tot = totalSec ? `<span class="rc-meta-sep">·</span><span class="rc-meta-time" title="${t('Tempo total jogado')}">${esc(fmt(totalSec))}</span>` : '';
      return `<span class="rc-meta-last" title="${t('Última vez: {quando}', { quando: rel })}">${ICON_LAST_PLAYED}<span>${rel}</span></span>${tot}`;
    }
    if (totalSec) {
      return `<span class="rc-meta-last" title="${t('Tempo total jogado')}">${ICON_PLAYTIME}<span>${esc(fmt(totalSec))}</span></span>`;
    }
    return `<span>${esc(fallbackText || '')}</span>`;
  }

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n <= 0) return '0 MB';
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
    return `${(n / 1073741824).toFixed(2)} GB`;
  }

  let root = null;
  let ctx = null;
  let heroTimer = 0;
  let activeHostEl = null;
  let activeHostTab = '';
  let activeHostRerender = null;
  let activeHostNavTab = null;
  let newsCache = { loaded: false, loading: false, items: [], fetchedAt: 0, selKey: '', articles: new Map() };
  let vaultCache = {
    loaded: false,
    entries: [],
    external: [],
    trash: [],
    platformAuto: {},
    storage: { activeBytes: 0, trashBytes: 0, totalBytes: 0 },
    vaultRoot: '',
    statusMsg: '',
    search: '',
    filter: 'all',
    expanded: new Set(),
    schedule: { enabled: true, intervalMin: 60, includeDetected: true, lastRunAt: 0, lastResult: null, running: false },
    progress: null
  };
  let unsubSaveProgress = null;

  function applyVaultList(res) {
    if (!res || typeof res !== 'object') return;
    vaultCache.entries = res.entries || [];
    vaultCache.external = res.external || [];
    vaultCache.trash = res.trash || [];
    vaultCache.platformAuto = res.platformAuto || {};
    vaultCache.storage = res.storage || { activeBytes: 0, trashBytes: 0, totalBytes: 0 };
    if (res.vaultRoot !== undefined) vaultCache.vaultRoot = res.vaultRoot || '';
    vaultCache.loaded = true;
  }

  let state = {
    tab: 'home', // 'home' | 'platforms' | 'library' | 'news' | 'saves'
    heroIdx: 0,
    libFilterSys: 'all',
    libFromPlatforms: false,
    libSearch: '',
    libSort: 'az',
    newsFilter: 'all', // 'all' | 'game' | 'rss'
    game: null, // [FORK] { g, sh } da página do jogo aberta (aba 'game')
    gameFrom: null // [FORK] { tab, scroll } para o Voltar
  };

  function allGamesFlat() {
    const rawShelves = (ctx.getStorePlatforms ? ctx.getStorePlatforms() : (ctx.getShelves() || []));
    const shelves = (rawShelves || []).filter(s => s && s.id !== 'home' && s.id !== 'all' && Array.isArray(s.games));
    const meta = ctx.getPlatformMeta() || {};
    const seenIds = new Set();
    const out = [];
    for (const sh of shelves) {
      const m = meta[sh.id] || { name: sh.name, short: sh.name };
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || seenIds.has(g.id)) continue;
        seenIds.add(g.id);
        out.push({ g, sh: sh._realShelf || sh, platId: sh.id, sysName: m.name || sh.name, sysShort: m.short || sh.name });
      }
    }
    return out;
  }

  function pickHeroGames(all) {
    const stats = ctx.getGameStats() || {};
    const favs = new Set(((ctx.getConfig() && ctx.getConfig().ui && ctx.getConfig().ui.favorites) || []));
    const scored = all.map(item => {
      const { g } = item;
      const st = stats[g.id] || {};
      const hasHero = !!(g.art && (g.art.hero || g.art.front)) || !!(g.info && g.info.bg);
      const hasOverview = !!(g.info && g.info.overview);
      const score =
        (st.lastMs ? 5e11 + st.lastMs : 0) +
        (st.totalSec ? st.totalSec * 1e6 : 0) +
        (favs.has(g.id) ? 3e11 : 0) +
        (hasHero ? 1e10 : 0) +
        (hasOverview ? 5e9 : 0) +
        (Number(g.added) || 0);
      return { ...item, st, isFav: favs.has(g.id), score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 16); // [Desktop] uma linha: o CSS mostra as que cabem (--rcd-cover-cols, desktop-shell.css)
  }


  async function ensureNews(force = false) {
    const api = window.boxshelf && window.boxshelf.fork;
    if (!api || !api.newsGet) return;
    if (newsCache.loading) return;
    if (!force && newsCache.loaded) return;
    newsCache.loading = true;
    try {
      const res = await api.newsGet({ force });
      if (res && res.ok) {
        newsCache.items = res.items || [];
        newsCache.fetchedAt = res.fetchedAt || Date.now();
        newsCache.loaded = true;
      }
    } catch (e) { console.warn('[fork:hub] news load failed:', e); }
    newsCache.loading = false;
    if (activeHostRerender && activeHostEl && document.body.contains(activeHostEl)) activeHostRerender();
    else if (root && ctx) renderMain();
  }

  function ensureSaveProgressSub() {
    if (unsubSaveProgress) return;
    const api = window.boxshelf && window.boxshelf.fork;
    if (!api || typeof api.onSaveVaultProgress !== 'function') return;
    unsubSaveProgress = api.onSaveVaultProgress(ev => {
      if (!ev || typeof ev !== 'object') return;
      if (ev.running) {
        vaultCache.progress = {
          running: true,
          mode: ev.mode || 'single',
          current: Number(ev.current) || 0,
          total: Number(ev.total) || 0,
          pct: Number.isFinite(Number(ev.pct)) ? Math.max(0, Math.min(100, Math.round(Number(ev.pct)))) : 0,
          title: String(ev.title || '')
        };
        if (vaultCache.schedule) vaultCache.schedule.running = true;
      } else {
        vaultCache.progress = null;
        if (vaultCache.schedule) vaultCache.schedule.running = false;
        if (ev.mode === 'batch' && (state.tab === 'saves' || activeHostTab === 'saves')) {
          ensureVault(false).then(() => {
            if (activeHostRerender && activeHostTab === 'saves' && activeHostEl && document.body.contains(activeHostEl)) activeHostRerender();
            else if (state.tab === 'saves' && root && ctx) renderMain();
          });
          return;
        }
      }
      if (activeHostRerender && activeHostTab === 'saves' && activeHostEl && document.body.contains(activeHostEl)) activeHostRerender();
      else if (state.tab === 'saves' && root && ctx) renderMain();
    });
  }

  async function ensureVault(force = false) {
    ensureSaveProgressSub();
    const api = window.boxshelf && window.boxshelf.fork;
    if (!api || !api.saveVaultList) return;
    try {
      const [res, sched] = await Promise.all([
        api.saveVaultList({ force: !!force }),
        typeof api.saveVaultGetSchedule === 'function' ? api.saveVaultGetSchedule().catch(() => null) : Promise.resolve(null)
      ]);
      if (res) applyVaultList(res);
      if (sched && typeof sched === 'object') {
        vaultCache.schedule = sched;
      }
    } catch (e) { console.warn('[fork:hub] save vault load failed:', e); vaultCache.statusMsg = (e && e.message) || 'Falha ao carregar o Memory Card.'; }
  }



  function renderSidebar(all) {
    const navBtn = (id, label, iconSvg, badge = '') => {
      const tabNow = state.tab === 'game' && state.gameFrom ? state.gameFrom.tab : state.tab; // [FORK] página do jogo mantém a seção de origem acesa
      const isAct = tabNow === id || (id === 'platforms' && tabNow === 'library');
      return `
        <button type="button" class="rc-nav-item ${isAct ? 'active' : ''}" data-nav="${id}">
          ${iconSvg}<span>${label}</span>${badge ? `<span class="rc-nav-badge">${badge}</span>` : ''}
        </button>
      `;
    };

    const updSt = (window.FORK_UPDATER && window.FORK_UPDATER.getState()) || {};
    const curVer = updSt.currentVersion ? String(updSt.currentVersion) : '';
    const hasUpd = !!(updSt.hasUpdate && updSt.latestVersion);

    return `
      <aside class="rc-side">
        <div class="rc-brand" data-me>
          ${window.FORK_DESKTOP_PROFILE ? window.FORK_DESKTOP_PROFILE.topHtml(state.tab === 'profile') : `<button type="button" class="rc-me" data-nav="profile"><span class="rc-me-t"><span class="rc-me-n">${t('Perfil')}</span></span></button>`}
          ${window.FORK_NOTIFICATIONS ? window.FORK_NOTIFICATIONS.bellHtml('rc-notif-bell fk-notif-btn', false) : ''}
        </div>
        <nav class="rc-nav">
          ${navBtn('home', t('Início'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>')}
          ${navBtn('platforms', t('Biblioteca'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="2" y="6" width="20" height="12" rx="3"/><path d="M7 12h4M9 10v4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>')}
          ${navBtn('apps', t('Apps'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>')}
          ${navBtn('ai', t('Assistente IA'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 3l2.2 5.4L20 10.5l-5.8 2.1L12 18l-2.2-5.4L4 10.5l5.8-2.1L12 3z"/><path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z"/></svg>')}
          ${navBtn('captures', t('Capturas'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>')}
          ${navBtn('activity', t('Atividade'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M4 19V5M4 19h16M8 15v-4M13 15V8M18 15v-6"/></svg>')}
          ${navBtn('achievements', t('Conquistas'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>')}
          ${navBtn('store', t('Loja'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>')}
          ${navBtn('news', t('Notícias'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M4 5h14v14H4z"/><path d="M18 9h2a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2h-1"/><path d="M8 9h6M8 13h6M8 17h4"/></svg>', newsCache.items.length ? String(newsCache.items.length) : '')}
          ${navBtn('notes', t('Anotações'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>')}
          ${navBtn('saves', 'Memory Card', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4z"/><path d="M9 4v5h6V4"/><path d="M9 15h6"/></svg>')}
          ${navBtn('cloud', t('Nuvem'), '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18.1 10.8 3.9 3.9 0 0 1 17.5 18.5z"/></svg>')}
          <button type="button" class="rc-nav-item" data-nav="museum">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M5 10v8M10 10v8M14 10v8M19 10v8M2 18h20M12 3l9 5H3l9-5z"/></svg>
            <span>${t('Museu')}</span>
          </button>
        </nav>

        <div class="rc-side-lucky" data-lucky-slot></div>

        <div class="rc-side-foot">
          ${window.FORK_UPDATER && window.FORK_UPDATER.getState().hasUpdate ? `
            <button type="button" class="rc-nav-item fk-upd-side-btn" data-nav="update">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 4v10m0 0-4-4m4 4 4-4M5 18h14"/></svg>
              <span>${t('Atualizar v{v}', { v: esc(window.FORK_UPDATER.getState().latestVersion) })}</span>
            </button>
          ` : ''}
          <div class="rc-side-actions">
            <button type="button" class="rc-side-act-btn" data-nav="guide">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>
              <span>${t('Guia rápido')}</span>
            </button>
            <button type="button" class="rc-side-act-btn is-console" data-nav="console">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
              <span>${t('Modo Console')}</span>
            </button>
          </div>
          <button type="button" class="rc-nav-item ${state.tab === 'settings' ? 'active' : ''}" data-nav="settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            <span>${t('Configurações')}</span>
          </button>
          <div class="rc-side-ver">${window.ORBITALS_BRAND ? window.ORBITALS_BRAND.mark() : 'Orbitals'}${curVer ? `<button type="button" class="rc-ver-badge ${hasUpd ? 'has-upd' : ''}" data-nav="update" title="${hasUpd ? t('Nova versão v{v} disponível', { v: esc(updSt.latestVersion) }) : t('Orbitals Game v{v} · clique para verificar atualizações', { v: esc(curVer) })}">v${esc(curVer)}</button>` : ''}</div>
        </div>
      </aside>
    `;
  }

  let currentHeroList = [];

  function renderHeroHtml(heroList) {
    if (!heroList.length) return '';
    return `
      <section class="rc-row-sec rc-featured-sec" id="rcHero">
        <div class="rc-row-head">
          <h2>${t('Em destaque')}</h2>
        </div>
        <div class="rc-featured-grid">
          ${heroList.map(x => {
            const sub = x.st && (x.st.lastMs || x.st.totalSec)
              ? lastPlayedBadgeHtml(x.st.lastMs, x.st.totalSec, x.sysName)
              : `<span>${esc(x.sysName)}</span>`;
            return `
            <div class="rc-card" data-gid="${esc(x.g.id)}" data-sid="${esc(x.sh.id)}">
              <div class="rc-card-art">
                ${LAZY.realArtOf(x.g) ? `<img src="${esc(LAZY.realArtOf(x.g))}" alt="" loading="lazy" decoding="async">` : LAZY.fallbackHtml(x.g.title, x.g)}
                ${platChipHtml(x)}
              </div>
              <div class="rc-card-body">
                <div class="rc-card-title" title="${esc(x.g.title)}">${esc(x.g.title)}</div>
                <div class="rc-card-sub">${sub}</div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>
    `;
  }

  function updateHeroSlide() {
    const scope = (activeHostEl && document.body.contains(activeHostEl)) ? activeHostEl : root;
    const heroEl = scope && scope.querySelector('#rcHero');
    if (!heroEl || !currentHeroList.length) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = renderHeroHtml(currentHeroList);
    const nextHero = wrap.firstElementChild;
    heroEl.replaceWith(nextHero);
    bindHeroEvents(nextHero, activeHostRerender || render, activeHostNavTab);
  }

  function bindHeroEvents(heroEl, rerenderFn, onNavTab) {
    if (!heroEl || !currentHeroList.length) return;
    const h = currentHeroList[state.heroIdx];
    heroEl.querySelectorAll('[data-hdot]').forEach(b => {
      b.addEventListener('click', () => { state.heroIdx = Number(b.dataset.hdot); updateHeroSlide(); });
    });
    heroEl.querySelectorAll('[data-hstep]').forEach(b => {
      b.addEventListener('click', () => {
        const d = Number(b.dataset.hstep);
        state.heroIdx = ((state.heroIdx + d) % currentHeroList.length + currentHeroList.length) % currentHeroList.length;
        updateHeroSlide();
      });
    });
    heroEl.querySelectorAll('[data-hact]').forEach(b => {
      b.addEventListener('click', () => {
        if (b.dataset.hact === 'details') ctx.openDetails(h.g, h.sh);
      });
    });
  }

  function renderGameRowHtml(id, title, items, subHtmlFn, seeAllTab = 'library') {
    if (!items.length) return '';
    return `
      <section class="rc-row-sec" data-row="${id}">
        <div class="rc-row-head">
          <h2>${esc(title)}</h2>
          <div class="rc-row-ctrl">
            <button type="button" class="rc-link-btn" data-seeall="${seeAllTab}">${t('Ver tudo')}</button>
            <button type="button" class="rc-circle-btn" data-scroll="${id}" data-dir="-1" aria-label="${t('Rolar esquerda')}">‹</button>
            <button type="button" class="rc-circle-btn" data-scroll="${id}" data-dir="1" aria-label="${t('Rolar direita')}">›</button>
          </div>
        </div>
        <div class="rc-shelf-strip" id="rcStrip-${id}">
          ${items.map(x => `
            <div class="rc-card" data-gid="${esc(x.g.id)}" data-sid="${esc(x.sh.id)}">
              <div class="rc-card-art">
                ${LAZY.realArtOf(x.g) ? `<img src="${esc(LAZY.realArtOf(x.g))}" alt="" loading="lazy" decoding="async">` : LAZY.fallbackHtml(x.g.title, x.g)}
                ${platChipHtml(x)}
              </div>
              <div class="rc-card-body">
                <div class="rc-card-title" title="${esc(x.g.title)}">${esc(x.g.title)}</div>
                <div class="rc-card-sub">${subHtmlFn(x)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderHomeTab(all) {
    const stats = ctx.getGameStats() || {};
    const favs = new Set(((ctx.getConfig() && ctx.getConfig().ui && ctx.getConfig().ui.favorites) || []));

    currentHeroList = pickHeroGames(all);
    clearInterval(heroTimer);
    heroTimer = 0;

    const continueList = all
      .filter(x => stats[x.g.id] && (stats[x.g.id].lastMs || stats[x.g.id].totalSec))
      .sort((a, b) => (stats[b.g.id].lastMs || 0) - (stats[a.g.id].lastMs || 0))
      .slice(0, 18);

    const favList = all.filter(x => favs.has(x.g.id)).slice(0, 18);

    const recentList = all
      .slice()
      .sort((a, b) => (Number(b.g.added) || 0) - (Number(a.g.added) || 0))
      .slice(0, 18);

    const newsSlice = newsCache.items.slice(0, 6);

    return `
      ${renderHeroHtml(currentHeroList)}
      ${renderGameRowHtml('continue', t('Voltar a jogar'), continueList.length ? continueList : all.slice(0, 12), x => {
        const st = stats[x.g.id];
        return st ? lastPlayedBadgeHtml(st.lastMs, st.totalSec, x.sysName) : `<span>${esc(x.sysName)}</span>`;
      })}
      ${renderGameRowHtml('favs', t('Favoritos'), favList, x => {
        const st = stats[x.g.id];
        return st ? lastPlayedBadgeHtml(st.lastMs, st.totalSec, x.sysName) : `<span>${esc(x.sysName)}</span>`;
      })}
      ${renderGameRowHtml('recent', t('Adicionados recentemente'), recentList, x => {
        const st = stats[x.g.id];
        return st && st.lastMs ? lastPlayedBadgeHtml(st.lastMs, st.totalSec, x.sysName) : `<span>${esc(x.sysName)}</span>`;
      })}

      <section class="rc-row-sec">
        <div class="rc-row-head">
          <h2>${t('Notícias dos seus jogos & Games')}</h2>
          <div class="rc-row-ctrl">
            <button type="button" class="rc-link-btn" data-seeall="news">${t('Abrir central de notícias')}</button>
            <button type="button" class="fk-btn small" data-news-refresh="1">${t('Atualizar')}</button>
          </div>
        </div>
        ${newsSlice.length ? `
          <div class="rc-news-grid home-news-row">
            ${newsSlice.map((n, i) => `
              <article class="rc-news-card" data-nidx="${i}">
                <div class="rc-news-thumb">
                  ${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy">` : ''}
                  <span class="rc-news-tag">${esc(n.gameTitle || n.source)}</span>
                </div>
                <div class="rc-news-body">
                  <div class="rc-news-meta">${esc(n.source)} · ${esc(fmtDt(n.dateMs))}</div>
                  <div class="rc-news-title">${esc(n.title)}</div>
                  <div class="rc-news-desc">${esc(n.summary || '')}</div>
                </div>
              </article>
            `).join('')}
          </div>
        ` : `<div class="fk-info-banner">${newsCache.loading ? t('Buscando notícias da Steam e portais de games…') : t('Nenhuma notícia carregada ainda. Clique em Atualizar para buscar.')}</div>`}
      </section>
    `;
  }

  const PLAT_LOGO_MAP = {
    switch: 'sw.png', sw: 'sw.png', nintendo_switch: 'sw.png',
    switch2: 'sw2.png', sw2: 'sw2.png',
    ps1: 'psx.png', psx: 'psx.png', ps2: 'ps2.png', ps3: 'ps3.png', ps4: 'ps4.png', ps5: 'ps5.png', psp: 'psp.png',
    '3ds': 'n3ds.png', n3ds: 'n3ds.png', nds: 'nds.png', n64: 'n64.png', snes: 'snes.png', nes: 'nes.png',
    gba: 'gba.png', gbc: 'gbc.png', gb: 'gb.png', gc: 'gc.png', gamecube: 'gc.png', wii: 'wii.png', wiiu: 'wiiu.png',
    megadrive: 'megadrive.png', genesis: 'megadrive.png', mastersystem: 'mastersystem.png', saturn: 'saturn.png', dreamcast: 'dreamcast.png',
    arcade: 'arcade.png', mame: 'arcade.png', xbox: 'xbox.png', x360: 'x360.png', xbox360: 'x360.png', xboxpc: 'xboxpc.png',
    steam: 'steam.png', epic: 'epic.png', gog: 'gog.png', ea: 'ea.png', ubisoft: 'ubisoft.png', uplay: 'ubisoft.png', battlenet: 'battlenet.png',
    local: 'local.svg', fangames: 'fangames.svg', web: 'web.svg', recomp: 'recomp.svg', pc: 'pc.png', all: 'media.png'
  };
  function platLogoOf(idOrShelf, game) {
    if (window.FORK_CONSOLE && typeof window.FORK_CONSOLE.platLogo === 'function') {
      return window.FORK_CONSOLE.platLogo(idOrShelf, game);
    }
    const raw = (typeof idOrShelf === 'object' && idOrShelf) ? (idOrShelf.id || idOrShelf.kind || '') : String(idOrShelf || '');
    let k = raw.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if ((!k || k === 'pc' || k === 'all') && game && game.source !== 'emulator' && (game.source || game.kind === 'steam')) {
      let sk = String(game.source || 'steam').toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (sk === 'xbox') sk = 'xboxpc';
      if (PLAT_LOGO_MAP[sk]) k = sk;
    }
    return 'fork/logos/' + (PLAT_LOGO_MAP[k] || 'pc.png');
  }

  // [Desktop repaginado] Marca de plataforma: alfa do PNG vira máscara, cor do token.
  const PLAT_MARK_RATIO = new Map(); // src -> proporção (w/h) ou 'err'
  const ICO_GRID = '<svg class="rcd-plat-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
  const ICO_FOLDER_BTN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h7l2 2h9v11H3z"/></svg>';
  const ICO_BACK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
  // url() em custom property resolve pelo CSS que a consome: vai absoluta
  function absUrl(src) { try { return new URL(src, document.baseURI).href; } catch (_) { return src; } }
  function platKeyOf(shelf) {
    const raw = (typeof shelf === 'object' && shelf) ? (shelf.id || shelf.kind || '') : String(shelf || '');
    return raw.toLowerCase().replace(/[^a-z0-9_]/g, '');
  }
  function markSizeStyle(r) {
    return `--r:${r.toFixed(3)};--k:${Math.sqrt(3600 / r).toFixed(2)}`;
  }
  function platMarkHtml(shelf, shortName) {
    const k = platKeyOf(shelf);
    if (k === 'all') return ICO_GRID;
    const text = `<span class="rcd-plat-text">${esc(shortName || '')}</span>`;
    if (!PLAT_LOGO_MAP[k]) return text;
    const src = platLogoOf(shelf);
    const r = PLAT_MARK_RATIO.get(src);
    if (r === 'err') return text;
    const sized = typeof r === 'number';
    return `<span class="rcd-plat-mark${sized ? ' is-sized' : ''}" data-mark-src="${esc(src)}" data-short="${esc(shortName || '')}" style="--logo:url('${esc(absUrl(src))}');${sized ? markSizeStyle(r) : ''}" aria-hidden="true"></span>`;
  }
  function applyMark(el, r) {
    if (r === 'err') {
      const t = document.createElement('span');
      t.className = 'rcd-plat-text';
      t.textContent = el.dataset.short || '';
      el.replaceWith(t);
      return;
    }
    el.classList.add('is-sized');
    el.style.setProperty('--r', r.toFixed(3));
    el.style.setProperty('--k', Math.sqrt(3600 / r).toFixed(2));
  }
  function sizePlatMarks(root) {
    if (!root) return;
    root.querySelectorAll('.rcd-plat-mark:not(.is-sized)').forEach(el => {
      const src = el.dataset.markSrc;
      if (!src) return;
      const known = PLAT_MARK_RATIO.get(src);
      if (known !== undefined && typeof known !== 'object') { applyMark(el, known); return; }
      let pending = known;
      if (!pending) {
        const img = new Image();
        pending = img.decode ? (img.src = src, img.decode().then(() => img)) : new Promise((ok, no) => { img.onload = () => ok(img); img.onerror = no; img.src = src; });
        pending = pending.then(im => {
          const r = im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 'err';
          PLAT_MARK_RATIO.set(src, r); return r;
        }, () => { PLAT_MARK_RATIO.set(src, 'err'); return 'err'; });
        PLAT_MARK_RATIO.set(src, pending);
      }
      pending.then(r => { if (el.isConnected) applyMark(el, r); });
    });
  }

  function renderPlatformsTab(all) {
    const platforms = (ctx.getStorePlatformsFull ? ctx.getStorePlatformsFull() : (ctx.getShelves() || []).filter(s => s && s.id !== 'home' && s.games && s.games.length));
    const meta = ctx.getPlatformMeta() || {};
    const pStats = ctx.getPlatformStats() || {};
    const gStats = ctx.getGameStats() || {};
    const totalAllSec = all.reduce((acc, x) => acc + ((gStats[x.g.id] && gStats[x.g.id].totalSec) || 0), 0);
    const rest = platforms.filter(s => s && s.id !== 'all');
    const cards = [{ id: 'all', name: t('Toda a Biblioteca') }].concat(rest);
    const nPlat = rest.length;

    return `
      <div class="rcd-head">
        <div>
          <h1 class="rcd-title">${t('Biblioteca')}</h1>
          <p class="rcd-sub">${t({ one: '1 plataforma ativa', other: '{n} plataformas ativas' }, { n: nPlat })} · ${t({ one: '1 jogo na biblioteca', other: '{n} jogos na biblioteca' }, { n: all.length })}</p>
        </div>
        <span class="rcd-sp"></span>
        <button type="button" class="rcd-btn" data-rc-rescan="1" title="${t('Escanear emuladores, lojas e jogos locais')}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg><span>${t('Atualizar biblioteca')}</span></button>
        <button type="button" class="rcd-btn" data-open-local="1">${ICO_FOLDER_BTN}<span>${t('Gerenciar jogos locais')}</span></button>
      </div>

      <div class="rcd-plat-grid">
        ${cards.map(s => {
          const isAll = s.id === 'all';
          const m = isAll ? { name: t('Toda a Biblioteca'), short: t('Tudo') } : (meta[s.id] || { name: s.name, short: s.name });
          const cnt = isAll ? all.length : ((s.games && s.games.length) || 0);
          const sec = isAll
            ? totalAllSec
            : ((pStats[s.id] && pStats[s.id].totalSec) || (s.games || []).reduce((a, g) => a + ((g && gStats[g.id] && gStats[g.id].totalSec) || 0), 0));
          return `
            <button type="button" class="rcd-plat" data-rcplat="${esc(s.id)}">
              <span class="rcd-plat-art">${platMarkHtml(s, m.short || m.name || s.name)}</span>
              <span class="rcd-plat-info">
                <span class="rcd-plat-txt">
                  <span class="rcd-plat-name">${esc(s.id === 'local' ? t('Jogos Locais') : m.name || s.name)}</span>
                  <span class="rcd-plat-foot">${sec > 0 ? t('{tempo} jogados', { tempo: esc(fmt(sec)) }) : t('Abrir biblioteca')}</span>
                </span>
                <span class="rcd-plat-count">${cnt} ${cnt === 1 ? 'jogo' : 'jogos'}</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderLibraryTab(all) {
    const stats = ctx.getGameStats() || {};
    const shelves = (ctx.getStorePlatformsFull ? ctx.getStorePlatformsFull() : (ctx.getShelves() || []).filter(s => s && s.id !== 'home' && s.games && s.games.length)).filter(s => s && s.id !== 'all');
    const meta = ctx.getPlatformMeta() || {};
    const isAll = state.libFilterSys === 'all';
    const activePlat = !isAll ? shelves.find(s => s.id === state.libFilterSys) : null;
    const activeTitle = activePlat ? ((meta[activePlat.id] && meta[activePlat.id].name) || activePlat.name) : t('Toda a Biblioteca');
    const activeLogo = activePlat ? platLogoOf(activePlat) : platLogoOf('all');
    const q = LAZY.norm(state.libSearch.trim()); // [perf] sem acento nem caixa (util/lazy-covers.js)
    let list = all.filter(x => (isAll || (x.platId || x.sh.id) === state.libFilterSys) && (!q || LAZY.norm(x.g.title).includes(q)));
    if (state.libSort === 'played') list.sort((a, b) => ((stats[b.g.id] && stats[b.g.id].totalSec) || 0) - ((stats[a.g.id] && stats[a.g.id].totalSec) || 0));
    else if (state.libSort === 'recent') list.sort((a, b) => ((stats[b.g.id] && stats[b.g.id].lastMs) || 0) - ((stats[a.g.id] && stats[a.g.id].lastMs) || 0));
    else list.sort((a, b) => String(a.g.title).localeCompare(String(b.g.title), undefined, { sensitivity: 'base' }));

    const platCount = activePlat ? ((activePlat.games && activePlat.games.length) || list.length) : all.length;
    const countLabel = q ? `${list.length} de ${platCount} jogos` : `${list.length} ${list.length === 1 ? 'jogo' : 'jogos'}`;
    const steamBusy = !!(window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.isLibraryRefreshing && window.FORK_STEAM_DOWNLOADS.isLibraryRefreshing());
    const ICO_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
    const ICO_DOWNLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M5 19h14"/></svg>';
    const ICO_FOLDER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>';
    const ICO_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';

    return `
      <div class="rcd-lib-top">
        <button type="button" class="fk-back" data-rcback="platforms" aria-label="${t('Voltar para a Biblioteca')}" title="${t('Voltar para a Biblioteca (Esc)')}">${ICO_BACK}<span>${t('Voltar')}</span></button>
      </div>
      <div class="rcd-head rcd-lib-head">
        <div class="rc-lib-head-brand">
          ${activePlat && PLAT_LOGO_MAP[platKeyOf(activePlat)] && activeLogo ? `<span class="rcd-lib-mark" style="--logo:url('${esc(absUrl(activeLogo))}')" aria-hidden="true"></span>` : ''}
          <div>
            <h1 class="rcd-title">${esc(activeTitle)}</h1>
            <p class="rcd-sub" style="font-variant-numeric:tabular-nums">${esc(countLabel)}</p>
          </div>
        </div>
        <span class="rcd-sp"></span>
        <label class="rcd-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
          <input class="fk-search" id="rcLibSearch" type="search" aria-label="${esc(isAll ? t('Buscar na biblioteca') : t('Buscar em {lugar}', { lugar: activeTitle }))}" placeholder="${esc(isAll ? t('Buscar na biblioteca') : t('Buscar em {lugar}', { lugar: activeTitle }))}" value="${esc(state.libSearch)}">
        </label>
        <div class="rcd-seg" role="group" aria-label="${t('Ordenar jogos')}">
          ${[['az', t('A a Z')], ['played', t('Mais jogados')], ['recent', t('Recentes')]].map(([k, l]) =>
            `<button type="button" class="fk-sort-pill ${state.libSort === k ? 'active' : ''}" data-lsort="${k}" aria-pressed="${state.libSort === k}">${l}</button>`
          ).join('')}
        </div>
        <div class="rcd-ic-row">
          ${state.libFilterSys === 'steam' ? `
            <button type="button" class="fk-ico-btn${steamBusy ? ' is-spinning' : ''}" data-steam-act="refresh"${steamBusy ? ' disabled' : ''} title="${t('Atualizar jogos da Steam')}" aria-label="${t('Atualizar jogos da Steam')}">${ICO_REFRESH}</button>
            <button type="button" class="fk-ico-btn" data-steam-act="downloads" title="${t('Downloads Steam')}" aria-label="${t('Downloads Steam')}">${ICO_DOWNLOAD}</button>
          ` : isAll ? `
            <button type="button" class="fk-ico-btn" data-rc-rescan="1" title="${t('Atualizar toda a biblioteca (emuladores, lojas e locais)')}" aria-label="${t('Atualizar toda a biblioteca')}">${ICO_REFRESH}</button>
            <button type="button" class="fk-ico-btn" data-local-quick="addExe" title="${t('Adicionar jogo (.exe)')}" aria-label="${t('Adicionar jogo (.exe)')}">${ICO_PLUS}</button>
            <button type="button" class="fk-ico-btn" data-open-local="1" title="${t('Pastas e gestão de Jogos Locais')}" aria-label="${t('Pastas e gestão de Jogos Locais')}">${ICO_FOLDER}</button>
          ` : state.libFilterSys === 'local' ? `
            <button type="button" class="fk-ico-btn" data-local-quick="addExe" title="${t('Adicionar jogo (.exe)')}" aria-label="${t('Adicionar jogo (.exe)')}">${ICO_PLUS}</button>
            <button type="button" class="fk-ico-btn" data-local-quick="scan" title="${t('Buscar novos jogos locais')}" aria-label="${t('Buscar novos jogos locais')}">${ICO_REFRESH}</button>
            <button type="button" class="fk-ico-btn" data-open-local="1" title="${t('Pastas e gestão de Jogos Locais')}" aria-label="${t('Pastas e gestão de Jogos Locais')}">${ICO_FOLDER}</button>
          ` : `
            <button type="button" class="fk-ico-btn" data-emu-refresh="${esc(state.libFilterSys)}" title="${t('Atualizar jogos desta plataforma')}" aria-label="${t('Atualizar jogos desta plataforma')}">${ICO_REFRESH}</button>
          `}
        </div>
      </div>

      ${isAll ? `
        <div class="rcd-chips" role="group" aria-label="${t('Filtrar por plataforma')}">
          <button type="button" class="fk-sort-pill rcd-chip active" data-lsys="all" aria-pressed="true">Todas <span class="rcd-chip-n">${all.length}</span></button>
          ${shelves.map(s => `<button type="button" class="fk-sort-pill rcd-chip" data-lsys="${esc(s.id)}" aria-pressed="false">${esc(s.id === 'local' ? 'Locais' : ((meta[s.id] && meta[s.id].short) || s.name))} <span class="rcd-chip-n">${s.games.length}</span></button>`).join('')}
        </div>
      ` : ''}

      <div class="rcd-lib-grid">
        ${list.slice(0, 240).map(x => {
          const st = stats[x.g.id];
          return `
            <div class="rc-card" data-gid="${esc(x.g.id)}" data-sid="${esc(x.sh.id)}">
              <div class="rc-card-art">
                ${LAZY.realArtOf(x.g) ? `<img src="${esc(LAZY.realArtOf(x.g))}" alt="" loading="lazy" decoding="async">` : LAZY.fallbackHtml(x.g.title, x.g)}
                ${isAll ? platChipHtml(x) : ''}
                ${window.FORK_STEAM_DOWNLOADS ? window.FORK_STEAM_DOWNLOADS.badgeHtml(x.g.id) : ''}
                ${st && st.totalSec ? `<span class="fk-game-play-badge">${esc(fmt(st.totalSec))}</span>` : ''}
              </div>
              <div class="rc-card-body">
                <div class="rc-card-title" title="${esc(x.g.title)}">${esc(x.g.title)}</div>
                <div class="rc-card-sub">${st && (st.lastMs || st.totalSec) ? lastPlayedBadgeHtml(st.lastMs, 0, x.sysName) : `<span>${esc(x.sysName)}</span>`}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function libPlatTag(id, short) {
    if (id === 'local') return 'Local';
    return String(short || '').trim();
  }
  // [Desktop] Plataforma do card = ícone (logo como máscara clara), nome só no title/aria-label.
  function platChipHtml(x) {
    const pid = x.platId || (x.sh && x.sh.id) || '';
    const name = libPlatTag(pid, x.sysShort) || String(x.sysName || '');
    const src = platLogoOf(pid, x.g);
    return `<span class="rc-card-plat-chip" role="img" title="${esc(name)}" aria-label="${esc(name)}"><span class="rc-card-plat-ico" style="--logo:url('${esc(absUrl(src))}')"></span></span>`;
  }

  const newsKeyOf = n => (n ? String(n.id || n.url || n.title || '') : '');
  const canReadNews = n => !!(n && n.id && n.kind !== 'game' && /^https:/i.test(String(n.url || '')) && window.boxshelf && window.boxshelf.fork && window.boxshelf.fork.newsArticle);

  function renderNewsArticleBlocks(art) {
    const blocks = (art && Array.isArray(art.blocks) ? art.blocks : []).map(b => {
      if (b.t === 'img') return /^bsfile:/i.test(String(b.src || '')) ? `<figure class="rcd-nr-img"><img src="${esc(b.src)}" alt="${esc(b.alt || '')}" loading="lazy" decoding="async"></figure>` : '';
      if (b.t === 'h') return `<h3 class="rcd-nr-h">${esc(b.text)}</h3>`;
      if (b.t === 'li') return `<p class="rcd-nr-li">${esc(b.text)}</p>`;
      if (b.t === 'quote') return `<blockquote class="rcd-nr-q">${esc(b.text)}</blockquote>`;
      return `<p>${esc(b.text)}</p>`;
    }).join('');
    return `<p class="rcd-nr-src">${esc(t('Matéria completa de {site}, carregada só para esta leitura', { site: (art && art.site) || t('site') }))}</p>${blocks}`;
  }

  function renderNewsDetailHtml(sel) {
    if (!sel) return '';
    const key = newsKeyOf(sel);
    const loadedArt = newsCache.articles.get(key) || null;
    const bodyText = String(sel.body || sel.summary || '').trim();
    const bodyHtml = loadedArt
      ? renderNewsArticleBlocks(loadedArt)
      : (bodyText
        ? bodyText.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
        : `<p>${t('Leia a matéria completa no navegador pelo botão abaixo.')}</p>`);
    const showReadBtn = !loadedArt && canReadNews(sel);
    const chip = sel.gameTitle || sel.source || '';
    return `
      <article class="rcd-news-reader" data-nr-id="${esc(key)}">
        ${sel.image ? `<div class="rcd-nr-hero"><img src="${esc(sel.image)}" alt="" decoding="async" onerror="this.parentElement.remove()"></div>` : ''}
        <div class="rcd-nr-head">
          <div class="rcd-nr-meta">
            ${chip ? `<span class="rcd-nr-chip">${esc(chip)}</span>` : ''}
            <span>${esc(sel.source && sel.source !== chip ? (sel.dateMs ? sel.source + ' · ' + fmtDt(sel.dateMs) : sel.source) : (sel.dateMs ? fmtDt(sel.dateMs) : ''))}</span>
          </div>
          <h2 class="rcd-nr-title">${esc(sel.title)}</h2>
        </div>
        <div class="rcd-nr-body">${bodyHtml}</div>
        <div class="rcd-nr-actions">
          ${showReadBtn ? `<button type="button" class="rcd-nr-btn pri" data-nread="${esc(key)}">${t('Ler matéria completa')}</button>` : ''}
          ${sel.url ? `<button type="button" class="rcd-nr-btn${showReadBtn ? '' : ' pri'}" data-nopen="${esc(sel.url)}">${t('Abrir no navegador')}</button>` : ''}
        </div>
      </article>
    `;
  }

  function renderNewsTab() {
    const filtered = newsCache.items.filter(n => state.newsFilter === 'all' || n.kind === state.newsFilter);
    const sel = filtered.find(n => newsKeyOf(n) === newsCache.selKey) || filtered[0] || null;
    if (sel) newsCache.selKey = newsKeyOf(sel);
    return `
      <div class="rcd-head">
        <div>
          <h1 class="rcd-title">${t('Notícias')}</h1>
          <p class="rcd-sub">${t({ one: '1 notícia', other: '{n} notícias' }, { n: filtered.length })}${(srcs => srcs.length ? ' · ' + esc(srcs.slice(0, 3).join(', ')) : '')([...new Set(filtered.map(n => n.source).filter(Boolean))])}</p>
        </div>
        <span class="rcd-sp"></span>
        <div class="rcd-seg" role="group" aria-label="${t('Filtrar notícias')}">
          ${[['all', t('Todas')], ['game', t('Meus jogos (Steam)')], ['rss', t('Portais de games')]].map(([k, l]) =>
            `<button type="button" class="fk-sort-pill ${state.newsFilter === k ? 'active' : ''}" data-nfilt="${k}" aria-pressed="${state.newsFilter === k}">${l}</button>`
          ).join('')}
        </div>
        <button type="button" class="rcd-btn" data-news-refresh="1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>${t('Atualizar')}</button>
      </div>

      ${filtered.length ? `
        <div class="rcd-news-split">
          <div class="rcd-news-list" role="listbox" aria-label="${t('Notícias')}">
            ${filtered.map(n => {
              const idx = newsCache.items.indexOf(n);
              const active = sel && newsKeyOf(n) === newsKeyOf(sel);
              return `
                <button type="button" role="option" aria-selected="${active}" class="rcd-news-item${active ? ' is-active' : ''}" data-nidx="${idx}">
                  <span class="rcd-ni-thumb">
                    ${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy" decoding="async">` : ''}
                  </span>
                  <span class="rcd-ni-body">
                    <span class="rcd-ni-title">${esc(n.title)}</span>
                    <span class="rcd-ni-meta">${esc(n.source)}${n.dateMs ? ' · ' + esc(fmtDt(n.dateMs)) : ''}</span>
                  </span>
                </button>
              `;
            }).join('')}
          </div>
          ${renderNewsDetailHtml(sel)}
        </div>
      ` : `<div class="fk-info-banner">${newsCache.loading ? t('Carregando notícias…') : t('Nenhuma notícia encontrada para esse filtro.')}</div>`}
    `;
  }

  function renderSavesTab(all) {
    const { entries, external, statusMsg } = vaultCache;
    const byId = new Map();
    const byNorm = new Map();
    for (const x of all || []) {
      if (!x || !x.g) continue;
      if (!byId.has(x.g.id)) byId.set(x.g.id, x);
      const nk = LAZY.norm(x.g.title);
      if (nk && !byNorm.has(nk)) byNorm.set(nk, x);
    }
    const coverOfEntry = e => {
      const hit = byId.get(e.id) || byNorm.get(LAZY.norm(e.title));
      if (!hit || !hit.g) return '';
      return LAZY.realArtOf(hit.g) || (ctx && ctx.getCoverUrl ? ctx.getCoverUrl(hit.g) : '') || '';
    };

    const totalSnaps = entries.reduce((acc, e) => acc + ((e.snapshots && e.snapshots.length) || 0), 0);
    const totalBytes = entries.reduce((acc, e) => acc + (e.snapshots || []).reduce((s, sn) => s + (Number(sn.sizeBytes) || 0), 0), 0);
    const autoCount = entries.filter(e => e.autoBackup).length;

    const q = LAZY.norm((vaultCache.search || '').trim());
    const flt = vaultCache.filter || 'all';
    const filtered = entries.filter(e => {
      if (flt === 'snaps' && !(e.snapshots && e.snapshots.length)) return false;
      if (flt === 'auto' && !e.autoBackup) return false;
      if (flt === 'emu' && !(e.storeKind === 'emulator' || String(e.id || '').startsWith('emu:'))) return false;
      if (q && !LAZY.norm(`${e.title || ''} ${e.savePath || ''} ${e.systemId || ''}`).includes(q)) return false;
      return true;
    });

    const ICO_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    const ICO_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
    const ICO_DIR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>';
    const ICO_SAVE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v5h6V3M9 14h6"/></svg>';
    const ICO_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
    const ICO_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
    const ICO_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1h1V3H7v2h1a1 1 0 0 1 1 1z"/></svg>';
    const ICO_NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    const ICO_UNDO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>';

    const trashItems = Array.isArray(vaultCache.trash) ? vaultCache.trash : [];
    const platAutoMap = vaultCache.platformAuto || {};
    const storage = vaultCache.storage || { activeBytes: totalBytes, trashBytes: 0, totalBytes };
    const usedTotalBytes = storage.totalBytes || totalBytes || 0;
    const platMeta = (ctx && ctx.getPlatformMeta && ctx.getPlatformMeta()) || {};
    const platCounts = new Map();
    for (const e of entries) {
      const sys = String(e.systemId || 'pc').toLowerCase();
      platCounts.set(sys, (platCounts.get(sys) || 0) + 1);
    }
    const platList = Array.from(platCounts.entries()).map(([sys, count]) => ({
      sys,
      count,
      label: (platMeta[sys] && (platMeta[sys].short || platMeta[sys].name)) || sys.toUpperCase(),
      on: platAutoMap[sys] !== false
    })).sort((a, b) => a.label.localeCompare(b.label));

    const sched = vaultCache.schedule || { enabled: true, intervalMin: 60, lastRunAt: 0, running: false };
    const prog = vaultCache.progress && vaultCache.progress.running ? vaultCache.progress : null;
    const isRunning = !!(prog || sched.running);
    const intervalLabels = {
      15: t('15 min'),
      30: t('30 min'),
      60: t('1 hora'),
      180: t('3 horas'),
      360: t('6 horas'),
      720: t('12 horas'),
      1440: t('24 horas')
    };
    const intLabel = intervalLabels[sched.intervalMin] || t('1 hora');
    const lastRunTxt = sched.lastRunAt ? fmtDt(sched.lastRunAt) : t('ainda não executado');
    const schedSub = prog
      ? (prog.total > 0
          ? t('Salvando {jogo} ({done}/{total}) · {pct}%', { jogo: prog.title || '…', done: prog.current, total: prog.total, pct: prog.pct })
          : t('Fazendo backup em segundo plano…'))
      : (sched.enabled
          ? t('A cada {intervalo} · Última verificação: {quando}', { intervalo: intLabel, quando: lastRunTxt })
          : t('Pausado · backups recorrentes em segundo plano desativados'));

    return `
      <div class="rcd-sv-page">
        <div class="rcd-head">
          <div>
            <h1 class="rcd-title">Memory Card</h1>
            <p class="rcd-sub">${t({ one: '1 jogo no Memory Card', other: '{n} jogos no Memory Card' }, { n: entries.length })} · ${t({ one: '1 cópia', other: '{n} cópias' }, { n: totalSnaps })} · <span class="rcd-sv-usage">${t('Espaço usado: {tam}', { tam: fmtBytes(usedTotalBytes) })}${storage.trashBytes > 0 ? ' (' + t('{tam} na lixeira', { tam: fmtBytes(storage.trashBytes) }) + ')' : ''}</span>${autoCount ? ' · ' + t('{n} com auto-backup', { n: autoCount }) : ''}</p>
          </div>
          <span class="rcd-sp"></span>
          <button type="button" class="rcd-btn" id="rcSvScan" title="${t('Escanear pastas de saves e verificar novas cópias')}">${ICO_REFRESH}<span>${t('Escanear')}</span></button>
          <button type="button" class="rcd-btn" id="rcSvOpenRoot">${ICO_DIR}<span>${t('Abrir pasta')}</span></button>
          <button type="button" class="rcd-btn pri" id="rcSvAddGame">${ICO_PLUS}<span>${t('Vincular pasta')}</span></button>
        </div>

        <section class="rcd-sv-sched${isRunning ? ' is-running' : (sched.enabled ? ' is-on' : '')}" aria-label="${t('Backup automático recorrente')}">
          <div class="rcd-sv-sched-top">
            <div class="rcd-sv-sched-main">
              <div class="rcd-sv-sched-head">
                <span class="rcd-sv-sched-dot" aria-hidden="true"></span>
                <span class="rcd-sv-sched-title">${t('Backup automático em segundo plano')}</span>
                <span class="rcd-sv-tag">${isRunning ? t('Em andamento') : (sched.enabled ? t('Ativo') : t('Pausado'))}</span>
              </div>
              <div class="rcd-sv-sched-sub">${esc(schedSub)}</div>
              ${prog ? `<div class="rcd-sv-prog" role="progressbar" aria-valuenow="${prog.pct}" aria-valuemin="0" aria-valuemax="100"><span class="rcd-sv-prog-fill" style="width:${prog.pct}%"></span></div>` : ''}
            </div>
            <div class="rcd-sv-sched-acts">
              <button type="button" class="rcd-sv-toggle${sched.enabled ? ' is-on' : ''}" id="rcSvSchedToggle" aria-pressed="${!!sched.enabled}">
                <span class="rcd-sv-dot" aria-hidden="true"></span>
                <span>${sched.enabled ? t('Ativo') : t('Pausado')}</span>
              </button>
              <select id="rcSvSchedInt" class="rcd-sv-select" aria-label="${t('Recorrência do backup automático')}">
                ${[15, 30, 60, 180, 360, 720, 1440].map(m => `<option value="${m}"${Number(sched.intervalMin) === m ? ' selected' : ''}>${esc(intervalLabels[m])}</option>`).join('')}
              </select>
              <button type="button" class="rcd-sv-btn" id="rcSvRunBatch"${isRunning ? ' disabled' : ''}>${ICO_REFRESH}<span>${isRunning ? t('Salvando…') : t('Verificar agora')}</span></button>
            </div>
          </div>
          ${platList.length ? `
            <div class="rcd-sv-plats" aria-label="${t('Auto-backup por plataforma')}">
              <span class="rcd-sv-plats-lbl">${t('Por plataforma:')}</span>
              ${platList.map(p => `
                <button type="button" class="rcd-sv-plat-chip${p.on ? ' is-on' : ''}" data-sv-plat="${esc(p.sys)}" data-sv-plat-cur="${p.on ? '1' : '0'}" aria-pressed="${p.on}" title="${p.on ? t('Desativar auto-backup para {plat}', { plat: p.label }) : t('Ativar auto-backup para {plat}', { plat: p.label })}">
                  <span class="rcd-sv-dot" aria-hidden="true"></span>
                  <span>${esc(p.label)}</span>
                  <span class="rcd-sv-plat-cnt">${p.count}</span>
                </button>
              `).join('')}
            </div>
          ` : ''}
        </section>

        <div class="rcd-sv-bar">
          <div class="rcd-seg" role="group" aria-label="${t('Filtrar Memory Card')}">
            ${[
              ['all', t('Todos')],
              ['snaps', t('Com cópias')],
              ['auto', t('Auto-backup')],
              ['emu', t('Emuladores')],
              ['trash', trashItems.length ? `${t('Lixeira')} (${trashItems.length})` : t('Lixeira')]
            ].map(([k, l]) => `<button type="button" class="fk-sort-pill${flt === k ? ' active' : ''}" data-sv-filt="${k}" aria-pressed="${flt === k}">${l}</button>`).join('')}
          </div>
          <label class="rcd-sv-search">
            ${ICO_SEARCH}
            <input type="search" id="rcSvSearch" value="${esc(vaultCache.search || '')}" placeholder="${t('Buscar jogo ou emulador…')}" aria-label="${t('Buscar jogo ou emulador…')}">
          </label>
        </div>

        ${statusMsg ? `<div class="rcd-sv-notice" role="status">${esc(statusMsg)}</div>` : ''}

        ${flt === 'trash' ? `
          <div class="rcd-sv-trash-head">
            <span>${t('Os backups excluídos ficam guardados na lixeira por 30 dias antes de serem apagados definitivamente.')}</span>
            ${trashItems.length ? `<button type="button" class="rcd-sv-btn danger" id="rcSvEmptyTrash">${ICO_TRASH}<span>${t('Esvaziar lixeira')}</span></button>` : ''}
          </div>
          ${trashItems.length ? `
            <div class="rcd-sv-list">
              ${trashItems.map(it => `
                <section class="rcd-sv-card is-trash">
                  <div class="rcd-sv-snap">
                    <div class="rcd-sv-snap-main">
                      <div class="rcd-sv-title-row">
                        <span class="rcd-sv-snap-dt">${esc(it.title)}</span>
                        <span class="rcd-sv-tag">${t({ one: 'Expira em 1 dia', other: 'Expira em {n} dias' }, { n: it.daysLeft || 30 })}</span>
                      </div>
                      <span class="rcd-sv-snap-meta">${esc(fmtDt(it.createdAt))} · ${esc(it.file)} · ${esc(fmtBytes(it.sizeBytes))}${it.note ? ' · ' + esc(it.note) : ''}</span>
                    </div>
                    <div class="rcd-sv-snap-acts">
                      <button type="button" class="rcd-sv-btn" data-sv-trash-restore="${esc(it.id)}">${ICO_UNDO}<span>${t('Recuperar')}</span></button>
                      <button type="button" class="rcd-sv-ico-btn danger" data-sv-trash-purge="${esc(it.id)}" data-sv-trash-title="${esc(it.title)}" title="${t('Excluir definitivamente')}" aria-label="${t('Excluir definitivamente')}">${ICO_TRASH}</button>
                    </div>
                  </div>
                </section>
              `).join('')}
            </div>
          ` : `
            <div class="rcd-sv-empty">
              ${ICO_TRASH}
              <h3>${t('A lixeira está vazia')}</h3>
              <p>${t('Backups removidos ficam guardados aqui por 30 dias caso você precise recuperar.')}</p>
            </div>
          `}
        ` : filtered.length ? `
          <div class="rcd-sv-list">
            ${filtered.map(e => {
              const cov = coverOfEntry(e);
              const isEmu = e.storeKind === 'emulator' || String(e.id || '').startsWith('emu:');
              const snaps = Array.isArray(e.snapshots) ? e.snapshots : [];
              const expanded = vaultCache.expanded.has(e.id);
              const visibleSnaps = expanded ? snaps : snaps.slice(0, 3);
              const extraCount = snaps.length - visibleSnaps.length;
              return `
                <section class="rcd-sv-card">
                  <div class="rcd-sv-head">
                    <div class="rcd-sv-art${cov ? '' : ' is-ico'}">
                      ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : ICO_SAVE}
                    </div>
                    <div class="rcd-sv-info">
                      <div class="rcd-sv-title-row">
                        <h2 class="rcd-sv-name">${esc(e.title)}</h2>
                        ${isEmu ? `<span class="rcd-sv-tag">${t('Emulador')}</span>` : ''}
                        ${e.autoDetected ? `<span class="rcd-sv-tag">${t('Auto-detectado')}</span>` : ''}
                        <span class="rcd-sv-cnt">${t({ one: '1 cópia', other: '{n} cópias' }, { n: snaps.length })}</span>
                      </div>
                      <div class="rcd-sv-path" title="${esc(e.savePath || '')}">${esc(e.savePath || t('Detectada automaticamente'))}</div>
                    </div>
                    <div class="rcd-sv-acts">
                      <button type="button" class="rcd-sv-toggle${e.autoBackup ? ' is-on' : ''}" data-sv-auto="${esc(e.id)}" data-sv-cur="${e.autoBackup ? '1' : '0'}" aria-pressed="${!!e.autoBackup}" title="${t('Guardar cópia automaticamente no ciclo do Memory Card e ao fechar o jogo')}">
                        <span class="rcd-sv-dot" aria-hidden="true"></span>
                        <span>${t('Auto-backup')}</span>
                      </button>
                      <button type="button" class="rcd-sv-ico-btn" data-sv-open="${esc(e.savePath)}" title="${t('Abrir pasta')}" aria-label="${t('Abrir pasta')}">${ICO_DIR}</button>
                      <button type="button" class="rcd-sv-btn" data-sv-backup="${esc(e.id)}" title="${t('Criar cópia imediata fora do ciclo automático')}">${ICO_SAVE}<span>${t('Backup agora')}</span></button>
                    </div>
                  </div>

                  ${snaps.length ? `
                    <div class="rcd-sv-snaps">
                      ${visibleSnaps.map(sn => `
                        <div class="rcd-sv-snap${sn.pinned ? ' is-pinned' : ''}">
                          <div class="rcd-sv-snap-main">
                            <div class="rcd-sv-snap-top">
                              <span class="rcd-sv-snap-dt">${esc(fmtDt(sn.createdAt))}</span>
                              ${sn.pinned ? `<span class="rcd-sv-pin-badge">${ICO_PIN}<span>${t('Fixado')}</span></span>` : ''}
                              ${sn.note ? `<span class="rcd-sv-note-chip">${esc(sn.note)}</span>` : ''}
                            </div>
                            <span class="rcd-sv-snap-meta">${esc(sn.file)} · ${esc(fmtBytes(sn.sizeBytes))}</span>
                          </div>
                          <div class="rcd-sv-snap-acts">
                            ${!sn.readonlySlot ? `
                              <button type="button" class="rcd-sv-ico-btn${sn.pinned ? ' is-pin-on' : ''}" data-sv-pin="${esc(sn.path)}" data-sv-pin-cur="${sn.pinned ? '1' : '0'}" title="${sn.pinned ? t('Desfixar backup') : t('Fixar backup (protege contra exclusão)')}" aria-label="${sn.pinned ? t('Desfixar backup') : t('Fixar backup')}">${ICO_PIN}</button>
                              <button type="button" class="rcd-sv-ico-btn" data-sv-note="${esc(sn.path)}" data-sv-note-cur="${esc(sn.note || '')}" data-sv-note-title="${esc(e.title)}" title="${t('Adicionar ou editar comentário')}" aria-label="${t('Editar comentário')}">${ICO_NOTE}</button>
                            ` : ''}
                            <button type="button" class="rcd-sv-btn" data-sv-restore="${esc(e.id)}" data-sv-label="${esc(e.title)}" data-sv-zip="${esc(sn.path)}">${t('Restaurar')}</button>
                            ${!sn.readonlySlot ? `
                              <button type="button" class="rcd-sv-ico-btn danger${sn.pinned ? ' is-locked' : ''}" data-sv-del="${esc(sn.path)}" data-sv-del-id="${esc(e.id)}" data-sv-del-title="${esc(e.title)}" data-sv-del-sys="${esc(e.systemId || 'pc')}" data-sv-del-pinned="${sn.pinned ? '1' : '0'}" title="${sn.pinned ? t('Desfixe este backup antes de excluir') : t('Enviar para a lixeira (30 dias)')}" aria-label="${t('Excluir')}">${ICO_TRASH}</button>
                            ` : ''}
                          </div>
                        </div>
                      `).join('')}
                      ${extraCount > 0 ? `<button type="button" class="rcd-sv-more" data-sv-more="${esc(e.id)}">${t('Mostrar mais {n}', { n: extraCount })}</button>` : ''}
                    </div>
                  ` : `
                    <div class="rcd-sv-empty-row">${t('Nenhuma cópia salva ainda · será salvo automaticamente no próximo ciclo do Memory Card.')}</div>
                  `}
                </section>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="rcd-sv-empty">
            ${ICO_SAVE}
            <h3>${entries.length ? t('Nenhum save encontrado') : t('Seu Memory Card está vazio')}</h3>
            <p>${entries.length ? t('Tente limpar a busca ou trocar o filtro acima.') : t('Vincule a pasta de save de um jogo ou emulador para criar cópias seguras com 1 clique.')}</p>
            ${!entries.length ? `<button type="button" class="rcd-btn pri" id="rcSvAddGameEmpty">${ICO_PLUS}<span>${t('Vincular pasta')}</span></button>` : ''}
          </div>
        `}

        ${external.length ? `
          <div class="rcd-sv-ext-head">
            <h2>${t('Backups do RecompLauncher')}</h2>
            <span>${external.length}</span>
          </div>
          <div class="rcd-sv-list">
            ${external.map(e => `
              <section class="rcd-sv-card">
                <div class="rcd-sv-head">
                  <div class="rcd-sv-art is-ico">${ICO_SAVE}</div>
                  <div class="rcd-sv-info">
                    <div class="rcd-sv-title-row">
                      <h2 class="rcd-sv-name">${esc(e.title)}</h2>
                      <span class="rcd-sv-tag">RecompLauncher</span>
                      <span class="rcd-sv-tag">${t('Somente leitura')}</span>
                    </div>
                    <div class="rcd-sv-path" title="${esc(e.backupDir || '')}">${esc(e.backupDir || '')}</div>
                  </div>
                  <div class="rcd-sv-acts">
                    <button type="button" class="rcd-sv-btn" data-sv-open="${esc(e.backupDir)}">${ICO_DIR}<span>${t('Abrir backups')}</span></button>
                  </div>
                </div>
                ${(e.snapshots || []).length ? `
                  <div class="rcd-sv-snaps">
                    ${e.snapshots.slice(0, 4).map(sn => `
                      <div class="rcd-sv-snap">
                        <div class="rcd-sv-snap-main">
                          <span class="rcd-sv-snap-dt">${esc(fmtDt(sn.createdAt))}</span>
                          <span class="rcd-sv-snap-meta">${esc(sn.file)} · ${esc(fmtBytes(sn.sizeBytes))}</span>
                        </div>
                        <span class="rcd-sv-ro">${t('Somente leitura')}</span>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </section>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function openSaveNoteModal({ curNote = '', title = '' }, onSave) {
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back._fkClose = () => back.remove();
    back.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    back.addEventListener('click', e => { if (e.target === back) back.remove(); });
    back.innerHTML = `
      <div class="fk-modal narrow" role="dialog" aria-modal="true">
        <div class="fk-modal-head">
          <h2>${t('Comentário do backup')}</h2>
          <button type="button" class="fk-btn" data-snm="close">${t('Fechar')}</button>
        </div>
        <div class="fk-modal-body">
          <div class="fk-field">
            <label>${esc(title)}</label>
            <input id="rcSvNoteInput" type="text" maxlength="120" value="${esc(curNote)}" placeholder="${t('Ex.: Antes do chefe final, 100% coletáveis…')}">
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="fk-btn" data-snm="close">${t('Cancelar')}</button>
            <button type="button" class="rc-cta-primary" data-snm="save">${t('Salvar comentário')}</button>
          </div>
        </div>
      </div>
    `;
    const inp = back.querySelector('#rcSvNoteInput');
    back.querySelectorAll('[data-snm="close"]').forEach(b => b.addEventListener('click', () => back.remove()));
    const submit = async () => {
      const val = inp ? inp.value.trim().slice(0, 120) : '';
      back.remove();
      await onSave(val);
    };
    back.querySelector('[data-snm="save"]').addEventListener('click', submit);
    if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    document.body.appendChild(back);
    if (inp) { inp.focus(); inp.select(); }
  }

  function openDoubleConfirmDeleteModal({ title, step1Text, step2Text, finalLabel, primaryFinal = false }, onConfirm) {
    let step = 1;
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back._fkClose = () => back.remove();
    back.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    back.addEventListener('click', e => { if (e.target === back) back.remove(); });
    const draw = () => {
      back.innerHTML = `
        <div class="fk-modal narrow" role="dialog" aria-modal="true">
          <div class="fk-modal-head">
            <h2>${esc(title)}</h2>
            <span class="rcd-sv-tag">${t('Etapa {n} de 2', { n: step })}</span>
          </div>
          <div class="fk-modal-body">
            <p style="margin:0;font-size:13px;line-height:1.5;color:#cbd5e1">${esc(step === 1 ? step1Text : step2Text)}</p>
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px">
              <button type="button" class="fk-btn" data-dcd="cancel">${t('Cancelar')}</button>
              <button type="button" class="${step === 1 || primaryFinal ? 'rc-cta-primary' : 'fk-btn danger'}" data-dcd="next">${esc(step === 1 ? t('Continuar') : finalLabel)}</button>
            </div>
          </div>
        </div>
      `;
      back.querySelector('[data-dcd="cancel"]').addEventListener('click', () => back.remove());
      back.querySelector('[data-dcd="next"]').addEventListener('click', async () => {
        if (step === 1) {
          step = 2;
          draw();
          return;
        }
        back.remove();
        await onConfirm();
      });
    };
    draw();
    document.body.appendChild(back);
  }

  function openAddSaveModal(all, onSaved) {
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back._fkClose = () => back.remove();
    back.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    back.addEventListener('click', e => { if (e.target === back) back.remove(); });
    back.innerHTML = `
      <div class="fk-modal narrow" role="dialog" aria-modal="true">
        <div class="fk-modal-head">
          <h2>${t('Vincular pasta de save ao Memory Card')}</h2>
          <button type="button" class="fk-btn" data-asv="close">${t('Fechar')}</button>
        </div>
        <div class="fk-modal-body">
          <div class="fk-field">
            <label>${t('Nome do jogo ou perfil')}</label>
            <input id="rcSvTitle" type="text" placeholder="${t('Ex.: Elden Ring, Bloodborne, Astral Chain…')}">
          </div>
          <div class="fk-field">
            <label>${t('Ou escolher um jogo já na sua biblioteca')}</label>
            <select id="rcSvPickGame">
              <option value="">${t('— Personalizado —')}</option>
              ${all.slice(0, 300).map(x => `<option value="${esc(x.g.id)}" data-sys="${esc(x.sh.id)}" data-title="${esc(x.g.title)}">${esc(x.g.title)} (${esc(x.sysShort)})</option>`).join('')}
            </select>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#cbd5e1;cursor:pointer">
            <input id="rcSvAuto" type="checkbox" checked> ${t('Fazer backup automático ao fechar esse jogo')}
          </label>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="fk-btn" data-asv="close">${t('Cancelar')}</button>
            <button type="button" class="rc-cta-primary" data-asv="pick">${t('Escolher pasta de saves…')}</button>
          </div>
        </div>
      </div>
    `;
    const sel = back.querySelector('#rcSvPickGame');
    const inp = back.querySelector('#rcSvTitle');
    sel.addEventListener('change', () => {
      const opt = sel.options[sel.selectedIndex];
      if (opt && opt.dataset.title) inp.value = opt.dataset.title;
    });
    back.querySelectorAll('[data-asv="close"]').forEach(b => b.addEventListener('click', () => back.remove()));
    back.querySelector('[data-asv="pick"]').addEventListener('click', async () => {
      const opt = sel.options[sel.selectedIndex];
      const title = inp.value.trim() || (opt && opt.dataset.title) || t('Save Personalizado');
      const id = (opt && opt.value) || `custom-save:${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const systemId = (opt && opt.dataset.sys) || 'pc';
      const autoBackup = !!back.querySelector('#rcSvAuto').checked;
      const api = window.boxshelf && window.boxshelf.fork;
      if (!api || !api.saveVaultPickAndRegister) return;
      const res = await api.saveVaultPickAndRegister({ id, systemId, title, autoBackup });
      back.remove();
      if (res && res.ok && res.list) {
        vaultCache.entries = res.list.entries || [];
        vaultCache.external = res.list.external || [];
        vaultCache.statusMsg = `Pasta de save vinculada para "${title}"! Agora clique em "Criar backup agora".`;
        if (onSaved) onSaved();
        else renderMain();
      }
    });
    document.body.appendChild(back);
  }

  function bindNewsEvents(container, rerender) {
    container.querySelectorAll('[data-nidx]').forEach(card => {
      card.addEventListener('click', () => {
        const item = newsCache.items[Number(card.dataset.nidx)];
        if (!item) return;
        const listEl = container.querySelector('.rcd-news-list');
        const listScroll = listEl ? listEl.scrollTop : 0;
        newsCache.selKey = newsKeyOf(item);
        rerender();
        const nextList = container.querySelector('.rcd-news-list');
        if (nextList && listScroll) nextList.scrollTop = listScroll;
        const nextReader = container.querySelector('.rcd-news-reader');
        if (nextReader) nextReader.scrollTop = 0;
      });
    });

    const readBtn = container.querySelector('[data-nread]');
    if (readBtn) {
      readBtn.addEventListener('click', async () => {
        const key = readBtn.dataset.nread;
        const item = newsCache.items.find(n => newsKeyOf(n) === key);
        if (!item || !item.id || readBtn.disabled) return;
        const f = window.boxshelf && window.boxshelf.fork;
        if (!f || !f.newsArticle) return;
        readBtn.disabled = true;
        readBtn.textContent = t('Carregando matéria…');
        let r;
        try { r = await f.newsArticle(item.id); } catch (e) { r = { ok: false, error: t('Não foi possível carregar a matéria.') }; console.warn('[fork:hub] newsArticle:', e && e.message); }
        if (newsCache.selKey !== key) return;
        if (r && r.ok) {
          newsCache.articles.set(key, r);
          const listEl = container.querySelector('.rcd-news-list');
          const listScroll = listEl ? listEl.scrollTop : 0;
          rerender();
          const nextList = container.querySelector('.rcd-news-list');
          if (nextList && listScroll) nextList.scrollTop = listScroll;
          return;
        }
        readBtn.disabled = false;
        readBtn.textContent = t('Tentar de novo');
      });
    }

    const openBtn = container.querySelector('[data-nopen]');
    if (openBtn) {
      openBtn.addEventListener('click', () => {
        const url = openBtn.dataset.nopen;
        if (!url) return;
        if (window.boxshelf && window.boxshelf.fork && window.boxshelf.fork.openExternal) window.boxshelf.fork.openExternal(url);
        else window.open(url, '_blank', 'noopener');
      });
    }

    container.querySelectorAll('[data-news-refresh]').forEach(b => {
      b.addEventListener('click', async () => {
        await ensureNews(true);
        rerender();
      });
    });

    container.querySelectorAll('[data-nfilt]').forEach(b => {
      b.addEventListener('click', () => { state.newsFilter = b.dataset.nfilt; rerender(); });
    });
  }

  function bindSavesEvents(container, all, rerender) {
    const addSv = container.querySelector('#rcSvAddGame');
    if (addSv) addSv.addEventListener('click', () => openAddSaveModal(all, rerender));
    const addSvEmpty = container.querySelector('#rcSvAddGameEmpty');
    if (addSvEmpty) addSvEmpty.addEventListener('click', () => openAddSaveModal(all, rerender));
    const openSvRoot = container.querySelector('#rcSvOpenRoot');
    if (openSvRoot) openSvRoot.addEventListener('click', () => window.boxshelf.fork.saveVaultOpenPath(vaultCache.vaultRoot).catch(e => console.warn('[fork:hub] open vault folder failed:', e)));
    const scanSv = container.querySelector('#rcSvScan');
    if (scanSv) {
      scanSv.addEventListener('click', async () => {
        scanSv.disabled = true;
        vaultCache.statusMsg = t('Escaneando pastas de saves e verificando novas cópias…');
        rerender();
        await ensureVault(true);
        vaultCache.statusMsg = t('Escaneamento concluído: {n} entradas verificadas.', { n: vaultCache.entries.length });
        rerender();
      });
    }
    const schedToggle = container.querySelector('#rcSvSchedToggle');
    if (schedToggle) {
      schedToggle.addEventListener('click', async () => {
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.saveVaultSetSchedule) return;
        const next = !(vaultCache.schedule && vaultCache.schedule.enabled);
        const sched = await api.saveVaultSetSchedule({ enabled: next });
        if (sched) vaultCache.schedule = sched;
        rerender();
      });
    }
    const schedInt = container.querySelector('#rcSvSchedInt');
    if (schedInt) {
      schedInt.addEventListener('change', async () => {
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.saveVaultSetSchedule) return;
        const sched = await api.saveVaultSetSchedule({ intervalMin: Number(schedInt.value) || 60 });
        if (sched) vaultCache.schedule = sched;
        rerender();
      });
    }
    const runBatch = container.querySelector('#rcSvRunBatch');
    if (runBatch) {
      runBatch.addEventListener('click', async () => {
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.saveVaultRunAutoBatch) return;
        runBatch.disabled = true;
        vaultCache.statusMsg = t('Verificando saves alterados em segundo plano…');
        rerender();
        try {
          const res = await api.saveVaultRunAutoBatch({ force: false });
          if (res && res.list) applyVaultList(res.list);
          if (res && res.schedule) vaultCache.schedule = res.schedule;
          if (res && res.backedUp > 0) {
            vaultCache.statusMsg = t({ one: 'Backup automático concluído: 1 jogo salvo.', other: 'Backup automático concluído: {n} jogos salvos.' }, { n: res.backedUp });
          } else {
            vaultCache.statusMsg = t('Tudo atualizado · nenhum save foi alterado desde o último backup.');
          }
        } catch (err) {
          vaultCache.statusMsg = t('Erro no backup automático: {erro}', { erro: (err && err.message) || String(err) });
        }
        rerender();
      });
    }

    container.querySelectorAll('[data-sv-plat]').forEach(b => {
      b.addEventListener('click', async () => {
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.saveVaultTogglePlatformAuto) return;
        const next = b.dataset.svPlatCur !== '1';
        const res = await api.saveVaultTogglePlatformAuto(b.dataset.svPlat, next);
        if (res && res.list) applyVaultList(res.list);
        rerender();
      });
    });

    container.querySelectorAll('[data-sv-filt]').forEach(b => {
      b.addEventListener('click', () => { vaultCache.filter = b.dataset.svFilt || 'all'; rerender(); });
    });
    const svSearch = container.querySelector('#rcSvSearch');
    if (svSearch) {
      svSearch.addEventListener('input', () => {
        const pos = svSearch.selectionStart;
        vaultCache.search = svSearch.value;
        rerender();
        const next = container.querySelector('#rcSvSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }
    container.querySelectorAll('[data-sv-more]').forEach(b => {
      b.addEventListener('click', () => { vaultCache.expanded.add(b.dataset.svMore); rerender(); });
    });

    container.querySelectorAll('[data-sv-open]').forEach(b => {
      b.addEventListener('click', () => window.boxshelf.fork.saveVaultOpenPath(b.dataset.svOpen).catch(e => console.warn('[fork:hub] open backup folder failed:', e)));
    });
    container.querySelectorAll('[data-sv-backup]').forEach(b => {
      b.addEventListener('click', async () => {
        const entry = vaultCache.entries.find(e => e.id === b.dataset.svBackup);
        if (!entry) return;
        vaultCache.statusMsg = `Compactando backup de "${entry.title}"…`;
        rerender();
        try {
          const res = await window.boxshelf.fork.saveVaultBackup({
            id: entry.id, systemId: entry.systemId, title: entry.title, savePath: entry.savePath, note: 'Backup manual'
          });
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = `Backup criado com sucesso para "${entry.title}" (${res.snapshot ? res.snapshot.file : ''})!`;
        } catch (err) {
          vaultCache.statusMsg = `Erro ao criar backup: ${err.message || err}`;
        }
        rerender();
      });
    });
    container.querySelectorAll('[data-sv-auto]').forEach(b => {
      b.addEventListener('click', async () => {
        const next = b.dataset.svCur !== '1';
        const res = await window.boxshelf.fork.saveVaultToggleAuto(b.dataset.svAuto, next);
        if (res && res.list) applyVaultList(res.list);
        rerender();
      });
    });
    container.querySelectorAll('[data-sv-pin]').forEach(b => {
      b.addEventListener('click', async () => {
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.saveVaultUpdateMeta) return;
        const next = b.dataset.svPinCur !== '1';
        try {
          const res = await api.saveVaultUpdateMeta({ zipPath: b.dataset.svPin, pinned: next });
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = next ? t('Backup fixado · protegido contra exclusão.') : t('Backup desfixado.');
        } catch (err) {
          vaultCache.statusMsg = (err && err.message) || String(err);
        }
        rerender();
      });
    });
    container.querySelectorAll('[data-sv-note]').forEach(b => {
      b.addEventListener('click', () => {
        openSaveNoteModal({
          zipPath: b.dataset.svNote,
          curNote: b.dataset.svNoteCur || '',
          title: b.dataset.svNoteTitle || 'Memory Card'
        }, async note => {
          const api = window.boxshelf && window.boxshelf.fork;
          if (!api || !api.saveVaultUpdateMeta) return;
          const res = await api.saveVaultUpdateMeta({ zipPath: b.dataset.svNote, note });
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = note ? t('Comentário salvo no backup.') : t('Comentário removido.');
          rerender();
        });
      });
    });
    container.querySelectorAll('[data-sv-restore]').forEach(b => {
      b.addEventListener('click', async () => {
        if (!(await window.FORK_CONFIRM.restoreSave(b.dataset.svLabel || ''))) return;
        vaultCache.statusMsg = t('Criando auto-backup de segurança e restaurando snapshot…');
        rerender();
        try {
          const res = await window.boxshelf.fork.saveVaultRestore({ id: b.dataset.svRestore, zipPath: b.dataset.svZip });
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = `Save restaurado com sucesso (${res.restored})! Backup anterior preservado.`;
        } catch (err) {
          vaultCache.statusMsg = `Erro ao restaurar: ${err.message || err}`;
        }
        rerender();
      });
    });
    container.querySelectorAll('[data-sv-del]').forEach(b => {
      b.addEventListener('click', () => {
        if (b.dataset.svDelPinned === '1') {
          vaultCache.statusMsg = t('Este backup está fixado. Desfixe antes de excluir.');
          rerender();
          return;
        }
        openDoubleConfirmDeleteModal({
          title: t('Excluir backup de {jogo}?', { jogo: b.dataset.svDelTitle || 'Memory Card' }),
          step1Text: t('O arquivo será movido para a Lixeira do Memory Card e ficará disponível para recuperação por 30 dias.'),
          step2Text: t('Confirmação final: deseja realmente mover este backup para a Lixeira?'),
          finalLabel: t('Mover para a lixeira')
        }, async () => {
          try {
            const res = await window.boxshelf.fork.saveVaultDelete({
              zipPath: b.dataset.svDel,
              entryId: b.dataset.svDelId,
              title: b.dataset.svDelTitle,
              systemId: b.dataset.svDelSys
            });
            if (res && res.list) applyVaultList(res.list);
            vaultCache.statusMsg = t('Backup movido para a Lixeira (guardado por 30 dias).');
          } catch (err) {
            vaultCache.statusMsg = (err && err.message) || String(err);
          }
          rerender();
        });
      });
    });
    container.querySelectorAll('[data-sv-trash-restore]').forEach(b => {
      b.addEventListener('click', async () => {
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.saveVaultRestoreTrash) return;
        try {
          const res = await api.saveVaultRestoreTrash(b.dataset.svTrashRestore);
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = t('Backup recuperado da lixeira para o Memory Card.');
        } catch (err) {
          vaultCache.statusMsg = (err && err.message) || String(err);
        }
        rerender();
      });
    });
    container.querySelectorAll('[data-sv-trash-purge]').forEach(b => {
      b.addEventListener('click', () => {
        openDoubleConfirmDeleteModal({
          title: t('Apagar definitivamente backup de {jogo}?', { jogo: b.dataset.svTrashTitle || 'Memory Card' }),
          step1Text: t('Esta ação remove o arquivo .zip da lixeira e não pode ser desfeita.'),
          step2Text: t('Confirmação final: apagar permanentemente este backup?'),
          finalLabel: t('Apagar definitivamente')
        }, async () => {
          const api = window.boxshelf && window.boxshelf.fork;
          if (!api || !api.saveVaultPurgeTrash) return;
          const res = await api.saveVaultPurgeTrash(b.dataset.svTrashPurge);
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = t('Backup removido definitivamente.');
          rerender();
        });
      });
    });
    const emptyTrashBtn = container.querySelector('#rcSvEmptyTrash');
    if (emptyTrashBtn) {
      emptyTrashBtn.addEventListener('click', () => {
        openDoubleConfirmDeleteModal({
          title: t('Esvaziar lixeira do Memory Card?'),
          step1Text: t('Todos os backups na lixeira serão apagados permanentemente.'),
          step2Text: t('Confirmação final: deseja esvaziar toda a lixeira agora?'),
          finalLabel: t('Esvaziar lixeira')
        }, async () => {
          const api = window.boxshelf && window.boxshelf.fork;
          if (!api || !api.saveVaultEmptyTrash) return;
          const res = await api.saveVaultEmptyTrash();
          if (res && res.list) applyVaultList(res.list);
          vaultCache.statusMsg = t('Lixeira do Memory Card esvaziada.');
          rerender();
        });
      });
    }
  }

  function openNewsModal(extCtx) {
    if (extCtx) ctx = extCtx;
    const old = document.getElementById('fkNewsModal');
    if (old) old.remove();
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back.id = 'fkNewsModal';
    const closeM = () => back.remove();
    back._fkClose = closeM;
    back.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    back.addEventListener('click', e => { if (e.target === back) closeM(); });

    const draw = () => {
      back.innerHTML = `
        <div class="fk-modal" role="dialog" aria-modal="true" aria-label="${t('Notícias')}">
          <div class="fk-modal-head">
            <h2>${t('Notícias & Atualizações')}</h2>
            <button type="button" class="fk-btn" data-nm="close">${t('Fechar (Esc / B)')}</button>
          </div>
          <div class="fk-modal-body" id="fkNewsModalBody">
            ${renderNewsTab()}
          </div>
        </div>
      `;
      back.querySelector('[data-nm="close"]').addEventListener('click', closeM);
      bindNewsEvents(back.querySelector('#fkNewsModalBody'), draw);
    };
    draw();
    document.body.appendChild(back);
    if (!newsCache.loaded && !newsCache.loading) {
      ensureNews(false).then(() => { if (document.body.contains(back)) draw(); });
    }
  }

  function openSavesModal(extCtx) {
    if (extCtx) ctx = extCtx;
    if (ctx && ctx.openTool) {
      ctx.openTool('memcard');
      return;
    }
    if (window.FORK_MEMORY_CARD && window.FORK_MEMORY_CARD.openModal) {
      window.FORK_MEMORY_CARD.openModal();
    }
  }

  let desktopSettingsLoad = null;
  let desktopProfileLoad = null; // [FORK] perfil carrega na 1ª vez
  let desktopLibraryLoad = null; // [FORK] Biblioteca Desktop repaginada sob demanda
  function ensureDesktopLibraryLoaded() {
    if (window.FORK_DESKTOP_LIBRARY) return Promise.resolve(window.FORK_DESKTOP_LIBRARY);
    if (desktopLibraryLoad) return desktopLibraryLoad;
    const add = (tag, attrs) => new Promise((ok, no) => {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      n.onload = ok;
      n.onerror = () => no(new Error('Falha ao carregar ' + (attrs.src || attrs.href)));
      document.head.appendChild(n);
    });
    desktopLibraryLoad = add('link', { rel: 'stylesheet', href: 'fork/desktop/desktop-library.css' })
      .then(() => (window.FORK_VGRID ? null : add('script', { src: 'fork/theme/console-vgrid.js' })))
      .then(() => add('script', { src: 'fork/desktop/desktop-library-filters.js' }))
      .then(() => add('script', { src: 'fork/desktop/desktop-library.js' }))
      .then(() => window.FORK_DESKTOP_LIBRARY)
      .catch(e => { desktopLibraryLoad = null; console.warn('[fork:desktop-library] load failed:', e && e.message); throw e; });
    return desktopLibraryLoad;
  }
  function ensureDesktopProfile() {
    return desktopProfileLoad || (desktopProfileLoad = new Promise((ok, no) => {
      const n = document.createElement('script');
      n.src = 'fork/desktop/desktop-profile.js';
      n.onload = () => window.FORK_DESKTOP_PROFILE.ready(render).then(ok, no);
      n.onerror = () => { desktopProfileLoad = null; no(new Error('perfil')); };
      document.head.appendChild(n);
    }));
  }
  function ensureDesktopSettingsLoaded() {
    if (window.FORK_DESKTOP_SETTINGS) return Promise.resolve();
    if (desktopSettingsLoad) return desktopSettingsLoad;
    const add = (tag, attrs) => new Promise((ok, no) => {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      n.onload = ok;
      n.onerror = () => no(new Error('Falha ao carregar ' + (attrs.src || attrs.href)));
      document.head.appendChild(n);
    });
    desktopSettingsLoad = add('link', { rel: 'stylesheet', href: 'fork/desktop/desktop-settings.css' })
      .then(() => add('script', { src: 'fork/desktop/desktop-settings.js' }))
      .catch(e => { desktopSettingsLoad = null; console.warn('[fork:desktop-settings] load failed:', e.message); throw e; });
    return desktopSettingsLoad;
  }

  let cloudStorageLoad = null;
  function ensureCloudStorage() {
    if (window.FORK_CLOUD_STORAGE) return Promise.resolve(window.FORK_CLOUD_STORAGE);
    if (cloudStorageLoad) return cloudStorageLoad;
    const add = (tag, attrs) => new Promise((resolve, reject) => {
      const n = Object.assign(document.createElement(tag), attrs);
      n.onload = resolve;
      n.onerror = () => reject(new Error('não carregou ' + (attrs.src || attrs.href)));
      document.head.appendChild(n);
    });
    cloudStorageLoad = Promise.all([add('link', { rel: 'stylesheet', href: 'fork/cloud/cloud-storage.css' }), add('script', { src: 'fork/cloud/cloud-storage.js' })])
      .then(() => window.FORK_CLOUD_STORAGE).catch(e => { cloudStorageLoad = null; throw e; });
    return cloudStorageLoad;
  }

  let desktopAiLoad = null;
  function ensureDesktopAi() {
    if (window.FORK_DESKTOP_AI) return Promise.resolve(window.FORK_DESKTOP_AI);
    if (desktopAiLoad) return desktopAiLoad;
    const add = (tag, attrs) => new Promise((resolve, reject) => {
      const n = Object.assign(document.createElement(tag), attrs);
      n.onload = resolve;
      n.onerror = reject;
      document.head.appendChild(n);
    });
    const cssJob = document.querySelector('link[href="fork/desktop/desktop-ai.css"]')
      ? Promise.resolve()
      : add('link', { rel: 'stylesheet', href: 'fork/desktop/desktop-ai.css' });
    desktopAiLoad = cssJob
      .then(() => add('script', { src: 'fork/desktop/desktop-ai.js' }))
      .then(() => window.FORK_DESKTOP_AI)
      .catch(e => { desktopAiLoad = null; throw e; });
    return desktopAiLoad;
  }

  let desktopAppsLoad = null;
  function ensureDesktopApps() {
    if (window.FORK_DESKTOP_APPS && window.FORK_APPS_RULES) return Promise.resolve(window.FORK_DESKTOP_APPS);
    if (desktopAppsLoad) return desktopAppsLoad;
    const add = (tag, attrs) => new Promise((resolve, reject) => {
      const n = Object.assign(document.createElement(tag), attrs);
      n.onload = resolve;
      n.onerror = () => reject(new Error('não carregou ' + (attrs.src || attrs.href)));
      document.head.appendChild(n);
    });
    const jobs = [add('link', { rel: 'stylesheet', href: 'fork/desktop/desktop-apps.css' })];
    if (!window.FORK_APPS_RULES) jobs.push(add('script', { src: 'fork/theme/apps-rules.js' }));
    desktopAppsLoad = Promise.all(jobs)
      .then(() => add('script', { src: 'fork/desktop/desktop-apps.js' }))
      .then(() => window.FORK_DESKTOP_APPS)
      .catch(e => { desktopAppsLoad = null; throw e; });
    return desktopAppsLoad;
  }

  function renderInto(mainEl, tabName, rerender, onNavigateTab) {
    if (!mainEl || !ctx) return;
    if (window.FORK_DESKTOP_GAME) window.FORK_DESKTOP_GAME.unmount();
    if (window.FORK_DESKTOP_SETTINGS) window.FORK_DESKTOP_SETTINGS.unmount();
    if (window.FORK_DESKTOP_PROFILE) window.FORK_DESKTOP_PROFILE.unmount();
    if (window.FORK_DESKTOP_LIBRARY) window.FORK_DESKTOP_LIBRARY.unmount();
    if (tabName === 'apps' && window.FORK_DESKTOP_APPS && window.FORK_DESKTOP_APPS.isMountedIn && window.FORK_DESKTOP_APPS.isMountedIn(mainEl)) return;
    if (window.FORK_DESKTOP_APPS) window.FORK_DESKTOP_APPS.unmount(tabName === 'apps');
    if (tabName === 'ai' && window.FORK_DESKTOP_AI && window.FORK_DESKTOP_AI.isMountedIn && window.FORK_DESKTOP_AI.isMountedIn(mainEl)) return;
    if (window.FORK_DESKTOP_AI) window.FORK_DESKTOP_AI.unmount();
    if (window.FORK_CLOUD_STORAGE) window.FORK_CLOUD_STORAGE.unmount();
    if (tabName === 'ai') {
      mainEl.innerHTML = `<div style="padding:32px;color:#94a3b8;font-size:14px">${t('Carregando Assistente IA…')}</div>`;
      ensureDesktopAi().then(mod => {
        if (state.tab === 'ai' && mainEl.isConnected && mod) mod.mount(mainEl);
      }).catch(e => {
        console.warn('[fork:desktop-ai]', e);
        if (state.tab === 'ai' && mainEl.isConnected) mainEl.innerHTML = `<div style="padding:32px;color:#f87171;font-size:14px">${t('Não foi possível carregar o Assistente IA.')}</div>`;
      });
      return;
    }
    if (tabName === 'apps') {
      mainEl.innerHTML = `<div style="padding:32px;color:#94a3b8;font-size:14px">${t('Carregando Apps…')}</div>`;
      ensureDesktopApps().then(mod => {
        if (state.tab === 'apps' && mainEl.isConnected && mod) {
          mod.mount(mainEl, ctx, {
            onNavigate: tName => {
              if (typeof onNavigateTab === 'function') onNavigateTab(tName);
              else { const b = document.querySelector(`.rc-side [data-nav="${tName}"]`); if (b) b.click(); }
            }
          });
        }
      }).catch(e => console.warn('[fork:desktop-apps] load failed:', e.message));
      return;
    }
    if (tabName === 'profile') {
      mainEl.innerHTML = '';
      ensureDesktopProfile().then(p => { if (state.tab === 'profile' && mainEl.isConnected) p.mount(mainEl, ctx, render); }).catch(() => {});
      return;
    }
    if (tabName === 'settings') {
      mainEl.innerHTML = `<div style="padding:32px;color:#94a3b8;font-size:14px">${t('Carregando Configurações…')}</div>`;
      ensureDesktopSettingsLoaded().then(() => {
        if (state.tab === 'settings' && mainEl.isConnected && window.FORK_DESKTOP_SETTINGS) {
          window.FORK_DESKTOP_SETTINGS.mount(mainEl, ctx);
        }
      }).catch(() => {
        if (ctx && ctx.openSettings) ctx.openSettings();
      });
      return;
    }
    if (tabName === 'game' && state.game && window.FORK_DESKTOP_GAME) { // [FORK] página do jogo
      window.FORK_DESKTOP_GAME.mount(mainEl, ctx, { game: state.game.g, shelf: state.game.sh, onBack: closeGame });
      if (window.FORK_HUB && window.FORK_HUB.mountOnboardingTip) window.FORK_HUB.mountOnboardingTip(mainEl, 'guide');
      return;
    }
    if (window.FORK_ACHIEVEMENTS) window.FORK_ACHIEVEMENTS.stop();
    if (tabName === 'achievements' && window.FORK_ACHIEVEMENTS) {
      window.FORK_ACHIEVEMENTS.renderInto(mainEl);
      if (window.FORK_HUB && window.FORK_HUB.mountOnboardingTip) window.FORK_HUB.mountOnboardingTip(mainEl, 'achievements');
      return;
    }
    const LJ = window.FORK_DESKTOP_LOJAS; // não instalados das lojas (desktop/desktop-lojas.js)
    const all = tabName === 'library' && LJ ? LJ.libAll(ctx, state.libFilterSys, allGamesFlat()) : allGamesFlat();
    const byId = new Map(all.map(x => [x.g.id, x]));

    if (tabName === 'cloud') { // [FORK] Nuvem: mods e saves da conta (cloud/cloud-storage.js), sob demanda
      ensureCloudStorage().then(mod => {
        if (state.tab === 'cloud' && mainEl.isConnected) mod.mount(mainEl, ctx, { openGame: (g, sh) => ctx.openDetails(g, sh) });
      }).catch(e => console.warn('[fork:cloud-storage] load failed:', e.message));
      return;
    }
    if (tabName === 'local') {
      if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.renderInto) {
        window.FORK_LOCAL_LIB.renderInto(mainEl, ctx);
      }
      return;
    }
    if (tabName === 'captures') {
      if (window.FORK_CAPTURES && window.FORK_CAPTURES.renderInto) {
        // Capturas carrega sob demanda (util/modulos-sob-demanda.js): a dica entra depois do módulo desenhar, senão ele a apaga
        Promise.resolve(window.FORK_CAPTURES.renderInto(mainEl)).then(() => {
          if (mainEl.isConnected && window.FORK_HUB && window.FORK_HUB.mountOnboardingTip) window.FORK_HUB.mountOnboardingTip(mainEl, 'captures');
        });
      }
      return;
    }
    if (tabName === 'activity') {
      if (window.FORK_ACTIVITY && window.FORK_ACTIVITY.renderInto) {
        window.FORK_ACTIVITY.renderInto(mainEl, ctx);
      }
      return;
    }
    if (tabName === 'store') {
      if (window.FORK_STORE && window.FORK_STORE.renderInto) {
        const sub = state.storeSubTab;
        state.storeSubTab = '';
        window.FORK_STORE.renderInto(mainEl, sub);
      }
      return;
    }
    if (tabName === 'home') {
      mainEl.innerHTML = renderHomeTab(all);
      if (window.FORK_HUB && window.FORK_HUB.mountOnboardingChecklist) {
        window.FORK_HUB.mountOnboardingChecklist(mainEl, { openSettings: () => { state.tab = 'settings'; render(); } });
      }
    }
    else if (tabName === 'platforms' || tabName === 'library') {
      const mountDesktopLib = mod => {
        if (!mod || !mainEl.isConnected || state.tab !== tabName) return;
        mod.mount(mainEl, ctx, {
          mode: tabName,
          hubState: state,
          allGamesFlat,
          platLogoOf,
          platChipHtml,
          onHubRerender: render,
          openContextMenu: (item, x, y, onChanged) => {
            const scLoad = window.FORK_DESKTOP_CTX_MENU
              ? Promise.resolve(window.FORK_DESKTOP_CTX_MENU)
              : new Promise(resolve => {
                  const sc = document.createElement('script');
                  sc.src = 'fork/desktop/desktop-context-menu.js';
                  sc.onload = () => resolve(window.FORK_DESKTOP_CTX_MENU || null);
                  sc.onerror = () => resolve(null);
                  document.head.appendChild(sc);
                });
            scLoad.then(m => { if (m && m.open) m.open({ game: item.g, shelf: item.sh, ctx, x, y, onChanged }); });
          }
        });
        if (tabName === 'library' && window.FORK_HUB && window.FORK_HUB.mountOnboardingTip) {
          window.FORK_HUB.mountOnboardingTip(mainEl, 'library');
        }
      };
      if (window.FORK_DESKTOP_LIBRARY) {
        mountDesktopLib(window.FORK_DESKTOP_LIBRARY);
        return;
      }
      if (tabName === 'platforms') mainEl.innerHTML = renderPlatformsTab(all);
      else mainEl.innerHTML = renderLibraryTab(all);
      ensureDesktopLibraryLoaded().then(mountDesktopLib).catch(() => {});
    }
    else if (tabName === 'news') mainEl.innerHTML = renderNewsTab();
    else if (tabName === 'notes') {
      const mountNotes = mod => {
        if (!mod || !mainEl.isConnected || state.tab !== 'notes') return;
        mod.mount(mainEl, ctx, all);
      };
      if (window.FORK_DESKTOP_NOTES) {
        mountNotes(window.FORK_DESKTOP_NOTES);
        return;
      }
      mainEl.innerHTML = `<div class="fk-info-banner">${t('Carregando anotações…')}</div>`;
      new Promise(resolve => {
        const sc = document.createElement('script');
        sc.src = 'fork/desktop/desktop-notes.js';
        sc.onload = () => resolve(window.FORK_DESKTOP_NOTES || null);
        sc.onerror = () => resolve(null);
        document.head.appendChild(sc);
      }).then(mountNotes);
      return;
    }
    else if (tabName === 'saves') {
      mainEl.innerHTML = renderSavesTab(all);
      if (window.FORK_HUB && window.FORK_HUB.mountOnboardingTip) window.FORK_HUB.mountOnboardingTip(mainEl, 'memorycard');
    }

    if (coverWatch) coverWatch.stop();
    coverWatch = LAZY.watch(mainEl, el => {
      const card = el.closest('.rc-card');
      const item = card && byId.get(card.dataset.gid);
      return item ? item.g : null;
    }, g => (g && ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : ''));

    const heroEl = mainEl.querySelector('#rcHero');
    if (heroEl) bindHeroEvents(heroEl, rerender, onNavigateTab);

    sizePlatMarks(mainEl);
    if (LJ) LJ.decorate(mainEl, tabName, ctx, state);
    mainEl.querySelectorAll('[data-rcplat]').forEach(b => {
      b.addEventListener('click', () => {
        state.libFilterSys = b.dataset.rcplat || 'all';
        state.libFromPlatforms = true;
        state.libSearch = '';
        state.tab = 'library';
        ctx && ctx.playSfx && ctx.playSfx('open');
        render();
      });
    });

    mainEl.querySelectorAll('[data-rcback="platforms"]').forEach(b => {
      b.addEventListener('click', () => {
        state.libFromPlatforms = false;
        state.tab = 'platforms';
        ctx && ctx.playSfx && ctx.playSfx('back');
        render();
      });
    });

    mainEl.querySelectorAll('[data-seeall]').forEach(b => {
      b.addEventListener('click', () => {
        const dest = b.dataset.seeall;
        if (dest === 'library') {
          if (onNavigateTab) {
            onNavigateTab('library');
          } else {
            state.libFilterSys = 'all';
            state.libFromPlatforms = false;
            state.tab = 'library';
            render();
          }
          return;
        }
        if (onNavigateTab) onNavigateTab(dest);
        else { state.tab = dest; render(); }
      });
    });

    mainEl.querySelectorAll('[data-scroll]').forEach(b => {
      b.addEventListener('click', () => {
        const strip = mainEl.querySelector(`#rcStrip-${b.dataset.scroll}`);
        if (strip) {
          const step = Math.max(520, Math.round(strip.clientWidth * 0.98));
          strip.scrollBy({ left: Number(b.dataset.dir) * step, behavior: 'smooth' });
        }
      });
    });

    let ctxMenuLoad = null;
    const ensureCtxMenu = () => {
      if (window.FORK_DESKTOP_CTX_MENU) return Promise.resolve(window.FORK_DESKTOP_CTX_MENU);
      if (!ctxMenuLoad) ctxMenuLoad = new Promise(resolve => {
        const sc = document.createElement('script');
        sc.src = 'fork/desktop/desktop-context-menu.js';
        sc.onload = () => resolve(window.FORK_DESKTOP_CTX_MENU || null);
        sc.onerror = () => { ctxMenuLoad = null; resolve(null); };
        document.head.appendChild(sc);
      });
      return ctxMenuLoad;
    };

    mainEl.querySelectorAll('.rc-card').forEach(card => {
      card.addEventListener('click', () => {
        const item = byId.get(card.dataset.gid);
        if (item) ctx.openDetails(item.g, item.sh);
      });
      card.addEventListener('contextmenu', ev => {
        const item = byId.get(card.dataset.gid);
        if (!item) return;
        ev.preventDefault();
        ev.stopPropagation();
        const x = ev.clientX, y = ev.clientY;
        ensureCtxMenu().then(mod => {
          if (mod && mod.open) mod.open({ game: item.g, shelf: item.sh, ctx, x, y, onChanged: rerender });
        });
      });
    });

    bindNewsEvents(mainEl, rerender);

    const libSearch = mainEl.querySelector('#rcLibSearch');
    if (libSearch) {
      libSearch.addEventListener('input', () => {
        state.libSearch = libSearch.value;
        clearTimeout(libSearchTimer);
        libSearchTimer = setTimeout(() => {
          if (!mainEl.isConnected) return;
          const cur = mainEl.querySelector('#rcLibSearch');
          const pos = cur ? cur.selectionStart : state.libSearch.length;
          rerender();
          const next = mainEl.querySelector('#rcLibSearch');
          if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* not a text input */ } }
        }, 200);
      });
    }
    mainEl.querySelectorAll('[data-lsort]').forEach(b => {
      b.addEventListener('click', () => { state.libSort = b.dataset.lsort; rerender(); });
    });
    mainEl.querySelectorAll('[data-lsys]').forEach(b => {
      b.addEventListener('click', () => { state.libFilterSys = b.dataset.lsys; rerender(); });
    });
    mainEl.querySelectorAll('[data-open-local]').forEach(b => {
      b.addEventListener('click', () => {
        if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('folders');
        else if (ctx && ctx.openTool) ctx.openTool('local');
      });
    });
    mainEl.querySelectorAll('[data-local-quick]').forEach(b => {
      b.addEventListener('click', async () => {
        const act = b.getAttribute('data-local-quick');
        if (act === 'scan') {
          if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('scan', { autoScan: true });
          return;
        }
        if (act === 'addExe') {
          const f = window.boxshelf && window.boxshelf.fork;
          if (!f || !f.localPickAndAddExe) return;
          const r = await f.localPickAndAddExe();
          if (r && r.ok) {
            if (window.FORK_LAZY_COVERS && window.FORK_LAZY_COVERS.refreshLocalIcons) window.FORK_LAZY_COVERS.refreshLocalIcons();
            if (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.rescanLibrary) await window.BS_FORK_BRIDGE.rescanLibrary();
            rerender();
          }
        }
      });
    });
    mainEl.querySelectorAll('[data-emu-refresh], [data-rc-rescan]').forEach(b => {
      b.addEventListener('click', async () => {
        if (b.hasAttribute('data-rc-rescan') && window.FORK_HUB && window.FORK_HUB.scanLibrary) { window.FORK_HUB.scanLibrary(); return; } // VARREDURA-BIBLIOTECA D4
        b.disabled = true;
        b.classList.add('is-spinning');
        try {
          if (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.rescanLibrary) await window.BS_FORK_BRIDGE.rescanLibrary();
          else if (window.boxshelf && window.boxshelf.scan) await window.boxshelf.scan();
          rerender();
        } catch (e) {
          console.warn('[fork:recomp-hub] library refresh:', e && e.message);
        } finally {
          b.disabled = false;
          b.classList.remove('is-spinning');
        }
      });
    });
    mainEl.querySelectorAll('[data-steam-act]').forEach(b => {
      b.addEventListener('click', async () => {
        const act = b.getAttribute('data-steam-act');
        if (act === 'downloads') {
          if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.openPage) window.FORK_STEAM_DOWNLOADS.openPage();
          return;
        }
        if (act === 'refresh') {
          b.disabled = true;
          b.classList.add('is-spinning');
          try {
            if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads) {
              await window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads();
            } else if (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.rescanLibrary) {
              await window.BS_FORK_BRIDGE.rescanLibrary();
            }
          } finally {
            rerender();
          }
        }
      });
    });

    bindSavesEvents(mainEl, all, rerender);
  }

  // [FORK] Dado que chega redesenha a tela no meio da digitação: a busca da Biblioteca volta com o foco e o cursor.
  // Sem isso a letra seguinte vira atalho (G abre Atividade, L troca o layout).
  function keepSearchFocus(draw) {
    const el = document.activeElement;
    const pos = el && el.id === 'rcLibSearch' ? el.selectionStart : -1;
    draw();
    const next = pos >= 0 && document.getElementById('rcLibSearch');
    if (!next || next === document.activeElement) return;
    next.focus({ preventScroll: true });
    try { next.setSelectionRange(pos, pos); } catch (e) { console.warn('[fork:recomp-hub] cursor da busca:', e.message); }
  }

  function renderMain() { keepSearchFocus(drawMain); }
  function drawMain() {
    const mainEl = root && root.querySelector('#rcMain');
    if (!mainEl || !ctx) return;
    activeHostEl = null;
    activeHostTab = '';
    activeHostRerender = null;
    activeHostNavTab = null;
    renderInto(mainEl, state.tab, renderMain, null);
  }

  function renderModuleInto(container, tabName, extCtx, opts = {}) {
    if (extCtx) ctx = extCtx;
    activeHostEl = container;
    activeHostTab = tabName;
    activeHostNavTab = opts.onNavigateTab || null;
    const rerender = () => {
      if (!container || !document.body.contains(container)) return;
      renderInto(container, tabName, rerender, activeHostNavTab);
    };
    activeHostRerender = rerender;
    rerender();
    if (tabName === 'saves') ensureVault().then(() => rerender());
    if ((tabName === 'news' || tabName === 'home') && !newsCache.loaded && !newsCache.loading) ensureNews(false);
  }

  function stopModules() {
    if (unsubSaveProgress) { try { unsubSaveProgress(); } catch (_) {} unsubSaveProgress = null; }
    if (window.FORK_ACHIEVEMENTS) window.FORK_ACHIEVEMENTS.stop();
    if (window.FORK_DESKTOP_SETTINGS) window.FORK_DESKTOP_SETTINGS.unmount();
    if (window.FORK_DESKTOP_LIBRARY) window.FORK_DESKTOP_LIBRARY.unmount();
    if (window.FORK_DESKTOP_APPS) window.FORK_DESKTOP_APPS.unmount();
    if (window.FORK_DESKTOP_AI) window.FORK_DESKTOP_AI.unmount();
    clearInterval(heroTimer);
    heroTimer = 0;
    activeHostEl = null;
    activeHostTab = '';
    activeHostRerender = null;
    activeHostNavTab = null;
  }

  function render() {
    keepSearchFocus(drawAll);
    if (window.FORK_BG_ACTIVITY && window.FORK_BG_ACTIVITY.listTasks().length) window.FORK_BG_ACTIVITY.redraw();
  }
  function drawAll() {
    if (!root || !ctx) return;
    if (state.tab === 'apps' && window.FORK_DESKTOP_APPS && window.FORK_DESKTOP_APPS.hasActiveWeb && window.FORK_DESKTOP_APPS.hasActiveWeb()) return;
    const all = allGamesFlat();
    root.innerHTML = `
      <div class="rc-shell">
        ${renderSidebar(all)}
        <main class="rc-main" id="rcMain"></main>
      </div>
    `;
    if (window.FORK_NOTIFICATIONS && typeof window.FORK_NOTIFICATIONS.updateBadges === 'function') {
      window.FORK_NOTIFICATIONS.updateBadges();
    }
    if (window.FORK_LUCKY_THEME && typeof window.FORK_LUCKY_THEME.syncBadge === 'function') {
      window.FORK_LUCKY_THEME.syncBadge();
    }

    const shell = root.querySelector('.rc-shell');
    if (shell) shell.addEventListener('wheel', e => e.stopPropagation(), { passive: true });

    root.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const n = btn.dataset.nav;
        if (n === 'museum') {
          if (ctx && ctx.openMuseum) ctx.openMuseum();
          return;
        }
        if (n === 'platforms') {
          state.libFromPlatforms = false;
          state.tab = 'platforms';
          ctx && ctx.playSfx && ctx.playSfx('tick');
          render();
          return;
        }
        if (n === 'update') {
          if (window.FORK_UPDATER) {
            const cur = window.FORK_UPDATER.getState();
            window.FORK_UPDATER.openModal({ checkNow: !(cur && cur.hasUpdate) });
          }
          return;
        }
        if (n === 'guide') return ctx.openGuide && ctx.openGuide();
        if (n === 'layouts') return ctx.openLayoutSwitcher();
        if (n === 'console') {
          openDoubleConfirmDeleteModal({
            title: t('Entrar no Modo Console?'),
            step1Text: t('O Orbitals vai alternar para a interface de controle e TV em tela cheia.'),
            step2Text: t('Confirmação final: deseja ativar o Modo Console agora?'),
            finalLabel: t('Entrar no Modo Console'),
            primaryFinal: true
          }, () => {
            if (window.FORK_HUB) window.FORK_HUB.setTheme('console');
          });
          return;
        } // [FORK] Modo Desktop -> Console com dupla confirmação
        state.game = null; // [FORK] sair da página do jogo pelo menu
        state.gameFrom = null;
        state.tab = n;
        if (n === 'saves') await ensureVault();
        if (n === 'news' || n === 'home') ensureNews(false);
        render();
        if (window.FORK_DESKTOP_GAME) window.FORK_DESKTOP_GAME.forget();
      });
    });

    renderMain();
    if (!desktopProfileLoad) setTimeout(() => ensureDesktopProfile().catch(() => {}), 1200);
    if (!newsCache.loaded && !newsCache.loading) ensureNews(false);
  }

  // [FORK] Página do jogo (D1, D3): aba 'game'; Voltar devolve aba e rolagem
  function openGame(g, sh) {
    if (!g || !root || !window.FORK_DESKTOP_GAME) return false;
    const mainEl = root.querySelector('#rcMain');
    if (state.tab !== 'game') state.gameFrom = { tab: state.tab, scroll: mainEl ? mainEl.scrollTop : 0 };
    state.game = { g, sh };
    state.tab = 'game';
    window.FORK_DESKTOP_GAME.unmount(); // jogo aberto agora começa na Visão geral, no topo
    window.FORK_DESKTOP_GAME.forget();
    renderMain();
    if (mainEl && mainEl.isConnected) mainEl.scrollTop = 0;
    return true;
  }

  function closeGame() {
    const from = state.gameFrom || { tab: 'home', scroll: 0 };
    if (window.FORK_DESKTOP_GAME) { window.FORK_DESKTOP_GAME.unmount(); window.FORK_DESKTOP_GAME.forget(); }
    state.game = null;
    state.gameFrom = null;
    state.tab = from.tab || 'home';
    renderMain();
    const mainEl = root && root.querySelector('#rcMain');
    if (mainEl) {
      mainEl.scrollTop = from.scroll || 0;
      requestAnimationFrame(() => { if (mainEl.isConnected) mainEl.scrollTop = from.scroll || 0; });
    }
  }

  function setTab(tabId, subArg = '') {
    if (tabId !== 'game') { state.game = null; state.gameFrom = null; }
    state.tab = tabId;
    if (tabId === 'store' && subArg) state.storeSubTab = subArg;
    if (tabId === 'library' && subArg) {
      state.libFilterSys = subArg;
      state.libFromPlatforms = false;
    }
    if (tabId === 'saves') ensureVault().then(() => render());
    else if (tabId === 'news') { render(); ensureNews(false); }
    else render();
    if (tabId !== 'game' && window.FORK_DESKTOP_GAME) window.FORK_DESKTOP_GAME.forget(); // [FORK] solta o PDF do jogo que saiu
  }

  let unsubUpdater = null;

  // CSS do Desktop sob demanda: esconde o shell até carregar (até 400 ms)
  const DESKTOP_CSS = ['fork/layouts/desktop-shell.css', 'fork/layouts/desktop-pages.css', 'fork/desktop/desktop-extras.css', 'fork/desktop/desktop-lojas.css', 'fork/desktop/desktop-lojas.js', 'fork/desktop/desktop-cover-size.js'];
  let desktopCss = null;
  function ensureDesktopCss() {
    if (desktopCss) return desktopCss;
    desktopCss = Promise.all(DESKTOP_CSS.map(href => new Promise(resolve => {
      const js = href.endsWith('.js');
      if (document.querySelector(`[href="${href}"],[src="${href}"]`)) return resolve();
      const n = document.createElement(js ? 'script' : 'link');
      if (js) n.src = href; else { n.rel = 'stylesheet'; n.href = href; }
      n.onload = n.onerror = () => resolve();
      document.head.appendChild(n);
    })));
    return desktopCss;
  }
  window.FORK_DESKTOP_CSS = ensureDesktopCss;

  function mount(container, context) {
    root = container;
    ctx = context;
    if (!desktopCss && container.style) {
      container.style.visibility = 'hidden';
      const show = () => { container.style.visibility = ''; };
      Promise.race([ensureDesktopCss(), new Promise(r => setTimeout(r, 400))]).then(show);
    }
    ensureDesktopCss().then(() => window.FORK_DESKTOP_LOJAS && window.FORK_DESKTOP_LOJAS.ensure(ctx)).then(() => { if (root && root.isConnected) render(); });
    if (unsubUpdater) { unsubUpdater(); unsubUpdater = null; }
    let prevSig = '';
    if (window.FORK_UPDATER) {
      const s0 = window.FORK_UPDATER.getState();
      prevSig = `${s0.currentVersion || ''}:${s0.hasUpdate ? s0.latestVersion : ''}`;
      unsubUpdater = window.FORK_UPDATER.onChange(st => {
        const sig = `${st.currentVersion || ''}:${st.hasUpdate ? st.latestVersion : ''}`;
        if (sig !== prevSig && root && root.isConnected) {
          prevSig = sig;
          render();
        }
      });
    }
    render();
  }

  function unmount() {
    if (unsubUpdater) { unsubUpdater(); unsubUpdater = null; }
    if (coverWatch) { coverWatch.stop(); coverWatch = null; }
    if (window.FORK_DESKTOP_GAME) { window.FORK_DESKTOP_GAME.unmount(); window.FORK_DESKTOP_GAME.forget(); }
    stopModules();
  }

  function handleAction(action) {
    // [FORK] página do jogo decide primeiro (Esc/B voltam, LB/RB não trocam seção)
    if (state.tab === 'game' && window.FORK_DESKTOP_GAME && window.FORK_DESKTOP_GAME.isMounted() && window.FORK_DESKTOP_GAME.handleAction(action)) return true;
    const tabs = ['home', 'platforms', 'captures', 'activity', 'store', 'news'];
    if (action === 'lb' || action === 'rb') {
      const curTab = state.tab === 'library' ? 'platforms' : state.tab;
      const i = tabs.indexOf(curTab);
      setTab(tabs[((i + (action === 'rb' ? 1 : -1)) + tabs.length) % tabs.length]);
      ctx && ctx.playSfx && ctx.playSfx('tick');
      return true;
    }
    if (action === 'back') {
      if (state.tab === 'library' && state.libFromPlatforms) {
        state.libFromPlatforms = false;
        setTab('platforms');
        ctx && ctx.playSfx && ctx.playSfx('back');
        return true;
      }
      if (state.tab !== 'home') {
        setTab('home');
        ctx && ctx.playSfx && ctx.playSfx('back');
        return true;
      }
      return false;
    }
    if (action === 'y' || action === 'activity') {
      window.FORK_ACTIVITY && window.FORK_ACTIVITY.open();
      return true;
    }
    if (!root) return false;

    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      if (ctx && ctx.moveFocusIn) {
        const moved = ctx.moveFocusIn(root, action);
        if (moved) { ctx.playSfx && ctx.playSfx('tick'); return true; }
      }
      return false;
    }
    if (action === 'ok') {
      const cur = root.querySelector('.fk-pad-focus');
      if (cur && cur.offsetParent !== null) {
        if (cur.tagName === 'INPUT' || cur.tagName === 'SELECT' || cur.tagName === 'TEXTAREA') {
          cur.focus();
          if (cur.type === 'checkbox' || cur.type === 'radio') cur.click();
        } else {
          cur.click();
        }
        return true;
      }
      if (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) {
        const mainEl = root.querySelector('#rcMain') || root;
        if (window.FORK_HUB.ensureInitialFocus(mainEl)) {
          ctx && ctx.playSfx && ctx.playSfx('tick');
          return true;
        }
      }
      return false;
    }
    if (action === 'x') {
      const cur = root.querySelector('.fk-pad-focus');
      if (cur && cur.classList.contains('fk-loc-card')) {
        const det = cur.querySelector('[data-loc-details]');
        if (det) { det.click(); return true; }
      }
      if (cur && cur.classList.contains('rc-card') && cur.dataset.gid) {
        const all = allGamesFlat();
        const item = all.find(x => x.g.id === cur.dataset.gid);
        if (item) { ctx.openDetails(item.g, item.sh); return true; }
      }
      if (state.tab === 'home' && currentHeroList.length) {
        const h = currentHeroList[state.heroIdx];
        if (h) ctx.openDetails(h.g, h.sh);
        return true;
      }
    }
    return false;
  }

  function handleStick(rx, ry) {
    const mainEl = root && root.querySelector('#rcMain');
    if (mainEl && Math.abs(ry) > 0.22) {
      mainEl.scrollTop += ry * 24;
    }
  }

  return {
    id: 'recomp-hub',
    name: 'Início · Recomp Hub',
    mount,
    unmount,
    render,
    setTab,
    openGame,
    closeGame,
    renderModuleInto,
    stopModules,
    openNewsModal,
    openSavesModal,
    platLogoOf,
    handleAction,
    handleStick
  };
})();
