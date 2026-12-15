'use strict';
// [FORK] Tema Console (fatia 3): Biblioteca em lombadas (D5, D7). A seção abre sempre na escolha de
// plataforma; A numa lombada abre a grade daquela plataforma; A num jogo abre o perfil do jogo
// (D11: nada aqui inicia jogo). Montada pela casca (console.js) na seção Biblioteca.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const DAY = 86400000;
  const WINDOW_DAYS = 30;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  // ---- partes puras (testadas em tests/fork/theme-console-library.test.js) ----

  // No PC: lojas separadas da estante pc e os jogos locais; o resto é emulador.
  function groupOf(p) {
    if (!p) return 'emu';
    const real = p._realShelf || p;
    if (p.kind === 'steam' || real.id === 'pc' || p.id === 'pc' || p.id === 'local') return 'pc';
    return 'emu';
  }

  // Segundos jogados por plataforma nos últimos 30 dias, a partir dos segundos por jogo.
  function platformSeconds(platforms, secByGame) {
    const out = {};
    for (const p of platforms || []) {
      let sum = 0;
      for (const g of (p && p.games) || []) sum += (g && secByGame && secByGame[g.id]) || 0;
      out[p.id] = sum;
    }
    return out;
  }

  // D5: Todos os jogos primeiro; depois No PC e Emuladores, cada grupo por horas nos últimos 30 dias,
  // desempate por horas totais e então pelo nome.
  function orderSpines(platforms, sec30, totals) {
    // Jogos Locais stays even with no game: it's where folders are added (D1)
    const list = (platforms || []).filter(p => p && Array.isArray(p.games) && (p.games.length || p.id === 'local'));
    const all = list.find(p => p.id === 'all' || p.isVirtualAll) || null;
    const rest = list.filter(p => p !== all);
    const s30 = id => (sec30 && sec30[id]) || 0;
    const tot = id => (totals && totals[id]) || 0;
    const cmp = (a, b) => s30(b.id) - s30(a.id) || tot(b.id) - tot(a.id) || byName(a.name || a.id, b.name || b.id);
    const groups = [];
    if (all) groups.push({ id: 'all', label: '', items: [all] });
    // (a Jogos Locais with no game yet goes last: it's an entry point, not a library)
    const pc = rest.filter(p => groupOf(p) === 'pc').sort((a, b) => (!a.games.length) - (!b.games.length) || cmp(a, b));
    const emu = rest.filter(p => groupOf(p) === 'emu').sort(cmp);
    if (pc.length) groups.push({ id: 'pc', label: t('No PC'), items: pc });
    if (emu.length) groups.push({ id: 'emu', label: t('Emuladores'), items: emu });
    return groups;
  }

  // Jogos jogados dentro da janela: só esses pedem a linha do tempo de 30 dias.
  function recentlyPlayed(games, stats, now) {
    const cut = (now || Date.now()) - WINDOW_DAYS * DAY;
    const seen = new Set();
    const out = [];
    for (const g of games || []) {
      const st = g && stats && stats[g.id];
      if (!st || (st.lastMs || 0) < cut || seen.has(g.id)) continue;
      seen.add(g.id);
      out.push(g.id);
    }
    return out;
  }

  function fmtHours(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    return `${h < 10 ? h.toFixed(1).replace('.', root.FORK_I18N && root.FORK_I18N.current() === 'en' ? '.' : ',') : Math.round(h)} h`;
  }

  const LIB_TABS = [
    { id: 'spines', label: t('Plataformas'), icon: 'spines' },
    { id: 'collections', label: t('Coleções'), icon: 'collections' },
    { id: 'favorites', label: t('Favoritos'), icon: 'star' },
    { id: 'all', label: t('Todos os jogos'), icon: 'library' }
  ];

  function visibleLibTabs(showRepacks) {
    const base = showRepacks ? [...LIB_TABS, { id: 'repacks', label: 'Repacks', icon: 'download' }] : [...LIB_TABS];
    return [...base, { id: 'downloads', label: 'Downloads', icon: 'download' }, { id: 'apps', label: 'Apps', icon: 'music' }];
  }
  const downloadsMod = () => root.FORK_STEAM_DOWNLOADS || null;
  const musicMod = () => root.FORK_MUSIC_HUB || null;

  const GRID_SORTS = [
    { id: 'name', label: t('Nome (A–Z)') },
    { id: 'recent', label: t('Última vez jogado') },
    { id: 'played', label: t('Mais tempo jogado') }
  ];

  function sortGridEntries(entries, sortId, stats) {
    const list = Array.isArray(entries) ? entries.slice() : [];
    const stMap = stats || {};
    if (sortId === 'recent') {
      return list.sort((a, b) => ((stMap[b.game.id] && stMap[b.game.id].lastMs) || 0) - ((stMap[a.game.id] && stMap[a.game.id].lastMs) || 0) || byName(a.game.title, b.game.title));
    }
    if (sortId === 'played') {
      return list.sort((a, b) => ((stMap[b.game.id] && stMap[b.game.id].totalSec) || 0) - ((stMap[a.game.id] && stMap[a.game.id].totalSec) || 0) || byName(a.game.title, b.game.title));
    }
    return list.sort((a, b) => byName(a.game.title, b.game.title));
  }

  // Jogos favoritados unicos na ordem em que foram marcados como favoritos.
  function favoriteGames(platforms, favorites) {
    const favOrder = Array.isArray(favorites) ? favorites : [];
    if (!favOrder.length) return [];
    const byId = new Map();
    for (const p of platforms || []) {
      if (!p || p.id === 'all' || p.isVirtualAll) continue;
      for (const g of p.games || []) {
        if (g && g.id && !byId.has(g.id)) {
          byId.set(g.id, { game: g, shelf: g._realShelf || p });
        }
      }
    }
    if (!byId.size) {
      const all = (platforms || []).find(p => p && (p.id === 'all' || p.isVirtualAll));
      for (const g of (all && all.games) || []) {
        if (g && g.id && !byId.has(g.id)) byId.set(g.id, { game: g, shelf: g._realShelf || all });
      }
    }
    const out = [];
    const seen = new Set();
    for (const id of favOrder) {
      if (seen.has(id)) continue;
      const hit = byId.get(id);
      if (hit) { seen.add(id); out.push(hit); }
    }
    return out;
  }

  // ---- tela ----
  let st = null;
  let lastRepacksVisible = false;
  let repackAccessInited = false;
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const colsMod = () => root.FORK_CONSOLE_COLLECTIONS || null;
  const repackMod = () => root.FORK_CONSOLE_REPACK || null;
  // Capas 3D (console-lib3d.js, docs/BIBLIOTECA-3D-PLAN.md): carregado no primeiro Y
  const L3 = () => root.FORK_LIB3D || null;
  const y3d = () => (st.ctx.lib3dOn && st.ctx.lib3dOn() && st.groups.length ? ';y:' + t('Ver em 3D') : '');
  let l3Load = null;
  // [FORK] Visualização alternativa "Vitrine" da aba Plataformas (console-plat-showcase.js), carregada sob demanda
  const PS = () => root.FORK_PLAT_SHOWCASE || null;
  let psLoad = null;
  const PLAT_VIEW_KEY = 'fk.platView';
  function getPlatView() {
    try { return root.localStorage && root.localStorage.getItem(PLAT_VIEW_KEY) === 'showcase' ? 'showcase' : 'grid'; } catch (_) { return 'grid'; }
  }
  function savePlatView(mode) {
    try { if (root.localStorage) root.localStorage.setItem(PLAT_VIEW_KEY, mode); } catch (_) {}
  }
  function ensureShowcaseAssets() {
    if (PS()) return Promise.resolve(PS());
    if (psLoad) return psLoad;
    if (typeof document === 'undefined' || !document.head) return Promise.resolve(null);
    if (!document.querySelector('link[href*="console-plat-showcase.css"]')) {
      const lk = document.createElement('link');
      lk.rel = 'stylesheet';
      lk.href = 'fork/theme/console-plat-showcase.css';
      document.head.appendChild(lk);
    }
    psLoad = new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = 'fork/theme/console-plat-showcase.js';
      sc.onload = () => ok(PS());
      sc.onerror = () => { psLoad = null; no(new Error('console-plat-showcase.js não carregou')); };
      document.head.appendChild(sc);
    });
    return psLoad;
  }
  const ICO_MUSEUM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M3 10h18M5 10v8M10 10v8M14 10v8M19 10v8M2 18h20M12 3l9 5H3l9-5z"/></svg>';
  const ICO_RESCAN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
  function museumBtnHtml(hasAuto) {
    return `<button type="button" class="fkc-btn fkl-museum-btn${hasAuto ? '' : ' is-auto'}" data-lib-rescan="1" data-fx data-fx-group="lib-tabs" data-fx-id="lib-rescan" data-fx-hints="ok:${t('Atualizar')};ltrt:${t('Trocar aba')};back:${t('Ir para a barra')}" title="${t('Varrer emuladores, lojas e jogos locais')}">${ICO_RESCAN}<span>${t('Atualizar')}</span></button>`
      + `<button type="button" class="fkc-btn fkl-museum-btn" data-lib-museum="1" data-fx data-fx-group="lib-tabs" data-fx-id="lib-museum" data-fx-hints="ok:Abrir Museu 3D;ltrt:Trocar aba;back:Ir para a barra" title="Abrir Museu 3D">${ICO_MUSEUM}<span>Museu</span></button>`;
  }
  function platViewBtnHtml() {
    const isShow = st && st.platView === 'showcase';
    // O X da Vitrine aparece só no rodapé (data-fx-hints), nunca dentro do botão
    const label = isShow ? t('Visão: Vitrine') : t('Visão: Grade');
    return `<button type="button" class="fkc-btn fkl-view-btn" data-plat-view-toggle="1" data-fx data-fx-group="lib-tabs" data-fx-id="plat-view-toggle" data-fx-hints="ok:${t('Alternar visualização')};x:${t('Alternar visualização')};ltrt:${t('Trocar aba')};back:${t('Ir para a barra')}" title="${t('Alternar visualização de plataformas')}"><span>${label}</span></button>`;
  }
  const VG = () => root.FORK_VGRID || null; // grade que desenha só as linhas na tela (console-vgrid.js)
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const META_ALIAS = { switch: 'sw', switch2: 'sw2', ps1: 'psx', gamecube: 'gc', genesis: 'megadrive', mame: 'arcade', xbox360: 'x360', uplay: 'ubisoft' };

  // [FORK] CONSOLE-AJUSTES 4: capa do tile (sem ícone do .exe e sem o fundo escolhido), regra em default-covers.js
  const DC = () => root.FORK_DEFAULT_COVERS || null;
  const coverOf = (g, ctx) => (DC() ? DC().coverOf(g, ctx) : realArtOf(g));
  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }

  function metaOf(p) {
    const meta = (st.ctx.getPlatformMeta && st.ctx.getPlatformMeta()) || {};
    const id = p && p.id ? String(p.id).toLowerCase() : '';
    return meta[p.id] || meta[id] || (META_ALIAS[id] && meta[META_ALIAS[id]]) || {};
  }

  function libTabCount(id) {
    if (!st) return 0;
    if (id === 'collections') return colsMod() ? colsMod().count() : 0;
    if (id === 'favorites') return st.favEntries ? st.favEntries.length : 0;
    if (id === 'all') {
      const all = st.platforms.find(p => p.id === 'all' || p.isVirtualAll);
      return all && all.games ? visibleOf(all, showNi(st.ctx, 'all')).length : 0;
    }
    if (id === 'repacks') return repackMod() ? repackMod().count() : 0;
    return 0;
  }

  function libTabBtnHtml(tb, activeId) {
    const cnt = libTabCount(tb.id);
    return `<button type="button" class="fkl-tab${activeId === tb.id ? ' sel' : ''}" data-ltab="${tb.id}" data-fx data-fx-group="lib-tabs" data-fx-id="ltab-${tb.id}" data-fx-hints="ok:${t('Abrir')};ltrt:${t('Trocar aba')}">${ico(tb.icon)}<span>${esc(tb.label)}</span>${cnt ? `<span class="fkl-tab-count">${cnt}</span>` : ''}</button>`;
  }

  function libTabsHtml(activeId, extra) {
    // [FORK] H12 (HOME-FOCO-NO-JOGO): glifo de botão só no rodapé de dicas, nunca nas abas
    const btns = visibleLibTabs(st && st.repacksVisible).map(t => libTabBtnHtml(t, activeId)).join('');
    return `<nav class="fkl-tabs" aria-label="${t('Visões da Biblioteca')}">${btns}${extra || ''}</nav>`;
  }

  // [FORK] Lojas (IMPORTAR-LOJAS-PLAN D1, D2, D16, D17): a biblioteca recebe também os jogos da conta ainda não
  // instalados (installed: false); a grade filtra pelo controle "Mostrar não instalados" de cada biblioteca.
  const LR = () => root.FORK_LOJAS_RULES || null;
  const isNi = g => !!(g && g.installed === false);
  const libIdOf = p => (p && (p.id === 'all' || p.isVirtualAll) ? 'all' : (p && p.id) || '');
  const hiddenOf = p => ((p && p.games) || []).reduce((n, g) => n + (isNi(g) && g.kind !== 'random' ? 1 : 0), 0);
  const showNi = (ctx, id) => !!(ctx && ctx.getShowNotInstalled && ctx.getShowNotInstalled(id));
  function visibleOf(p, show) {
    const games = (p && p.games) || [];
    return LR() ? LR().visibleGames(games, show) : (show ? games : games.filter(g => !isNi(g)));
  }
  // Menu (≡) liga e desliga os não instalados da biblioteca aberta; devolve o estado novo
  function menuToggle(ctx, id) {
    if (!ctx || !ctx.setShowNotInstalled || !id) return null;
    const on = !showNi(ctx, id);
    ctx.setShowNotInstalled(id, on);
    return on;
  }
  const ICO_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M5 19h14"/></svg>';
  // O glifo do Menu fica dentro do controle (rascunho orbitals-lojas, telas 4 e 10)
  function niBtnHtml(id, on, n, hintsTail, group) {
    return `<button type="button" class="fkc-btn fkl-ni-btn${on ? ' on' : ''}" data-lib-ni="${esc(id)}" aria-pressed="${on ? 'true' : 'false'}" data-fx data-fx-group="${group}" data-fx-id="lib-ni" data-fx-hints="ok:${on ? t('Esconder não instalados') : t('Mostrar não instalados')};menu:${t('Não instalados')};${hintsTail}"><span>${t('Mostrar não instalados')}</span><span class="fkl-ni-n">${n}</span></button>`;
  }
  // Contagem da lombada (D16): instalados de total; console de ROM, o total; e os novos (D17)
  function spineCount(p, ctx) {
    const R = LR();
    const c = R ? R.countLibrary(p.games) : { installed: p.games.length, total: p.games.length, hidden: 0 };
    const txt = R ? R.countLabel(c) : t({ one: '1 jogo', other: '{n} jogos' }, { n: c.total });
    const nN = ctx && ctx.isNewGame ? p.games.filter(g => g && g.kind !== 'random' && ctx.isNewGame(g)).length : 0;
    const nv = R && nN ? R.newLabel(nN) : '';
    return { c, txt: nv ? `${txt} · ${nv}` : txt };
  }

  function platformsOf(ctx) {
    if (ctx.getStorePlatformsFull) return ctx.getStorePlatformsFull() || [];
    if (ctx.getStorePlatforms) return ctx.getStorePlatforms() || [];
    return (ctx.getShelves() || []).filter(s => s && s.id !== 'home' && Array.isArray(s.games) && s.games.length);
  }

  function nameOf(p) {
    if (!p) return '';
    if (p.id === 'all' || p.isVirtualAll) return t('Todos os jogos');
    const meta = (st.ctx.getPlatformMeta && st.ctx.getPlatformMeta()) || {};
    return (meta[p.id] && meta[p.id].name) || p.name || String(p.id).toUpperCase();
  }

  // Busca as horas de 30 dias por jogo, só dos jogados na janela, sem IPC novo (activityTimeline).
  async function loadSec30(games, stats) {
    const api = forkApi();
    const ids = recentlyPlayed(games, stats, Date.now());
    const out = {};
    if (!api || !api.activityTimeline) return out;
    await Promise.all(ids.map(id => Promise.resolve(api.activityTimeline({ range: '30d', gameId: id }))
      .then(d => { out[id] = ((d && d.buckets) || []).reduce((n, b) => n + (b.totalSec || 0), 0); })
      .catch(err => { console.warn('[fork:console-library] linha do tempo falhou', id, err && err.message); })));
    return out;
  }

  function platCardVisual(p, m) {
    if (m.cardArt) {
      const fitCls = m.cardFit === 'contain' ? ' fit-contain' : '';
      return `<img class="fkl-plat-art${fitCls}" src="${esc(m.cardArt)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`;
    }
    if (p.id === 'all' || p.isVirtualAll) {
      return `<span class="fkl-plat-brand">
        <svg viewBox="0 0 88 88" width="58" height="58" fill="none" aria-hidden="true">
          <rect x="10" y="10" width="30" height="30" rx="8" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="3"/>
          <rect x="48" y="10" width="30" height="30" rx="8" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" stroke-width="3"/>
          <rect x="10" y="48" width="30" height="30" rx="8" fill="rgba(129,140,248,0.22)" stroke="#a5b4fc" stroke-width="3"/>
          <rect x="48" y="48" width="30" height="30" rx="8" fill="rgba(52,211,153,0.2)" stroke="#6ee7b7" stroke-width="3"/>
        </svg>
        <span class="fkl-plat-subbadge">${t('TODA A BIBLIOTECA')}</span>
      </span>`;
    }
    if (p.id === 'local') {
      return `<span class="fkl-plat-brand">
        <img class="fkl-plat-logo fkl-plat-logo-sq" src="${esc(platLogoOf(p))}" alt="" loading="lazy" decoding="async">
        <span class="fkl-plat-subbadge">${esc(t('Jogos Locais').toUpperCase())}</span>
      </span>`;
    }
    const logo = platLogoOf(p);
    const sample = (p.games || []).find(g => g && realArtOf(g));
    const sampleUrl = sample ? realArtOf(sample) : '';
    const inkCls = m.logoDark && !sampleUrl ? ' dark-ink' : '';
    return `${sampleUrl ? `<img class="fkl-plat-sample" src="${esc(sampleUrl)}" alt="" loading="lazy" decoding="async" onerror="this.remove()"><span class="fkl-plat-scrim" aria-hidden="true"></span>` : ''}<span class="fkl-plat-brand">
      ${logo ? `<img class="fkl-plat-logo${inkCls}" src="${esc(logo)}" alt="" loading="lazy" decoding="async">` : `<span class="fkl-plat-word">${esc(m.short || p.name || p.id)}</span>`}
      ${p.id === 'sw2' ? '<span class="fkl-plat-subbadge">SWITCH 2</span>' : ''}
    </span>`;
  }

  function spinesHtml() {
    if (!st.groups.length) {
      const settingsBtn = `<button type="button" class="fkc-btn" data-empty-settings data-fx data-fx-group="content" data-fx-id="lib-empty" data-fx-default data-fx-hints="ok:${t('Abrir Configurações')}">${t('Abrir Configurações')}</button>`;
      return emptyUi({ icon: 'game', title: t('Nenhum jogo na biblioteca ainda'), text: t('Adicione pastas de jogos e emuladores nas Configurações.'), action: settingsBtn },
        `<div class="fkl-empty"><p class="fkl-lead">${t('Nenhum jogo na biblioteca ainda.')}</p>${settingsBtn}</div>`);
    }
    const flat = [];
    let allItem = null;
    for (const gr of st.groups) {
      for (const p of (gr.items || [])) {
        if (p && (p.id === 'all' || p.isVirtualAll)) allItem = p;
        else if (p) flat.push(p);
      }
    }
    // an empty Jogos Locais goes after every platform with games: the first spine the pad reaches is a library
    const empty = flat.filter(p => !p.games.length);
    if (empty.length) { for (const p of empty) flat.splice(flat.indexOf(p), 1); flat.push(...empty); }
    if (allItem) flat.push(allItem);
    const defaultId = (flat[0] && flat[0].games.length && flat[0].id) || st.firstId || (flat[0] && flat[0].id);
    return `<div class="fkl-spines" role="list" aria-label="${t('Plataformas')}"><div class="fkl-group-row fkl-spines-unified">${flat.map(p => {
      const s30 = st.sec30[p.id] || 0;
      const sc = spineCount(p, st.ctx);
      const ariaSub = s30 ? t('{h} em 30 dias, {n}', { h: fmtHours(s30), n: sc.txt }) : sc.txt;
      const sub = s30 ? `${ico('clock')}${esc(t('{h} em 30 dias', { h: fmtHours(s30) }))}` : `${ico('game')}${esc(sc.txt)}`;
      const m = metaOf(p);
      const bg = m.cardBg || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';
      return `<button type="button" class="fkl-spine${p.id === 'all' ? ' fkl-spine-all' : ''}" role="listitem" data-plat="${esc(p.id)}"
        data-fx data-fx-group="content" data-fx-id="spine-${esc(p.id)}"${p.id === defaultId ? ' data-fx-default' : ''}
        data-fx-hints="ok:${t('Abrir')};x:${t('Vitrine')};ltrt:${t('Aba')};back:${t('Ir para a barra')}${y3d()}" aria-label="${esc(nameOf(p))}, ${esc(ariaSub)}">
        <span class="fkl-plat-cover" style="background:${esc(bg)}">${platCardVisual(p, m)}<span class="fkl-plat-count">${ico('game')}${sc.c.installed}</span></span>
        <span class="fkl-spine-meta"><span class="fkl-spine-name">${esc(nameOf(p))}</span><span class="fkl-spine-sub">${sub}</span></span>
      </button>`;
    }).join('')}</div></div>`;
  }

  const normAchKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  let achCache = null;
  let achCacheAt = 0;
  let achPromise = null;
  function achFor(g) {
    if (!g || !achCache) return null;
    const appId = g.appid || ((g.id || '').match(/steam[-_:](\d+)/i) || [])[1] || '';
    const hit = (achCache.byId && achCache.byId[g.id])
      || (appId && achCache.byAppId && achCache.byAppId[String(appId)])
      || (achCache.byTitle && achCache.byTitle[normAchKey(g.title)])
      || null;
    return hit && hit.total > 0 ? hit : null;
  }
  function paintAchBadges(rootEl) {
    if (!rootEl || !achCache || !st || !Array.isArray(st.games)) return;
    rootEl.querySelectorAll('[data-gi]').forEach(tile => {
      const g = st.games[Number(tile.getAttribute('data-gi'))];
      const badge = tile.querySelector('.fkl-ach-mini');
      if (!g || !badge) return;
      const a = achFor(g);
      if (!a) { badge.innerHTML = ''; badge.classList.remove('is-done'); return; }
      badge.innerHTML = `${ico('trophy')}<span>${a.earned}/${a.total}</span>`;
      badge.classList.toggle('is-done', a.earned >= a.total);
    });
  }
  function loadAchMap(token) {
    const api = root.boxshelf && root.boxshelf.fork;
    if (!api || !api.achievementsSummaryMap) return;
    if (achCache && Date.now() - achCacheAt < 30000) return;
    if (!st) return;
    st.achTimer = setTimeout(() => {
      if (!st || st.token !== token) return;
      st.achTimer = null;
      if (!achPromise || Date.now() - achCacheAt >= 30000) {
        achPromise = api.achievementsSummaryMap().then(res => {
          achCache = res || { byId: {}, byTitle: {} };
          achCacheAt = Date.now();
          return achCache;
        }).catch(() => { achCache = { byId: {}, byTitle: {} }; achCacheAt = Date.now(); return achCache; });
      }
      achPromise.then(() => {
        if (st && st.token === token && st.host) paintAchBadges(st.host);
      });
    }, 400);
  }

  function gridHtml(p, isFavView) {
    const stats = st.ctx.getGameStats() || {};
    const curSort = st.sort || 'name';
    const niN = isFavView ? 0 : hiddenOf(p);
    const niOn = niN > 0 && showNi(st.ctx, libIdOf(p));
    const mHint = niN > 0 ? ';menu:' + t('Não instalados') : '';
    const rawEntries = isFavView
      ? (st.favEntries || [])
      : visibleOf(p, niOn).filter(g => g && g.kind !== 'random').map(g => ({ game: g, shelf: g._realShelf || p }));
    const entries = (isFavView && curSort === 'name')
      ? rawEntries.slice()
      : sortGridEntries(rawEntries, curSort, stats);
    st.games = entries.map(e => e.game);
    st.gameShelves = entries.map(e => e.shelf);
    const sortObj = GRID_SORTS.find(s => s.id === curSort) || GRID_SORTS[0];
    const fl = L3() && L3().active(st) && entries.length > 0;
    const tileHtml = i => {
      const e = entries[i];
      const g = e.game;
      const sh = e.shelf || p;
      const h = fmtHours(stats[g.id] && stats[g.id].totalSec);
      const a = achFor(g);
      const logo = platLogoOf(sh, g);
      const ni = isNi(g);
      // D5 Jogos Locais
      const gone = !ni && !!g.uninstalled;
      const nv = !!(st.ctx.isNewGame && st.ctx.isNewGame(g));
      const chip = ni ? `<span class="fkl-ni-chip">${ICO_DL}${t('Não instalado')}</span>`
        : gone ? `<span class="fkl-ni-chip">${t('Desinstalado')}</span>`
        : logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : '';
      const cov = coverOf(g);
      const ic = !cov && root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.iconOf ? root.FORK_LAZY_COVERS.iconOf(g) : null;
      const fallbackInner = root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) : ic && ic.url
        ? `<span class="fk-cover-icon-card" style="--fk-icon-accent:${esc(ic.accent || '#1d3344')}"><img class="fk-cover-icon-img" src="${esc(ic.url)}" alt="" loading="lazy" decoding="async" onerror="this.remove()"><span class="fk-cover-icon-title">${esc(g.title)}</span></span>`
        : `<span class="fkl-cover-fallback">${esc(g.title)}</span>`;
      return `<button type="button" class="fkl-tile${ni || gone ? ' is-ni' : ''}${gone ? ' is-gone' : ''}" data-gi="${i}" data-gid="${esc(g.id)}" data-fx data-fx-group="content" data-fx-id="game-${esc(g.id)}"${i === 0 ? ' data-fx-default' : ''}
        data-fx-hints="ok:${t('Ver detalhes')};x:${t('Ordenar')}${mHint};back:${isFavView || p.id === 'all' ? t('Ir para a barra') : t('Plataformas')}${y3d()}" aria-label="${esc(g.title)}${ni ? ', ' + t('não instalado') : gone ? ', ' + t('desinstalado') : h ? ', ' + esc(h) : ''}${nv ? ', ' + t('novo') : ''}${a ? ', ' + t('{a} de {b} conquistas', { a: a.earned, b: a.total }) : ''}">
        <span class="fkl-cover">${fallbackInner}${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${chip}${nv ? `<span class="fkl-new">${t('Novo')}</span>` : ''}${root.FORK_STEAM_DOWNLOADS ? root.FORK_STEAM_DOWNLOADS.badgeHtml(g.id) : ''}${root.FORK_RECOMP ? root.FORK_RECOMP.badgeHtml(g) : ''}</span>
        <span class="fkl-name">${esc(g.title)}</span>
        <span class="fkl-tile-meta"><span class="fkl-hours">${ico('clock')}${ni ? t('Não instalado') : h ? esc(h) : '- h'}</span><span class="fkl-ach-mini${a && a.earned >= a.total ? ' is-done' : ''}">${a ? `${ico('trophy')}<span>${a.earned}/${a.total}</span>` : ''}</span></span>
      </button>`;
    };
    st.vgNeed = !fl && !!VG() && entries.length >= VG().MIN;
    st.tileHtml = tileHtml;
    const tiles = fl || st.vgNeed ? '' : entries.map((e, i) => tileHtml(i)).join('');
    const title = isFavView ? t('Favoritos') : nameOf(p);
    const platLogo = !isFavView && p.id !== 'all' ? platLogoOf(p) : '';
    const isLocal = !isFavView && p.id === 'local';
    const isSteam = !isFavView && p.id === 'steam';
    const steamBusy = !!(root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.isLibraryRefreshing && root.FORK_STEAM_DOWNLOADS.isLibraryRefreshing());
    // Só não instalados e o controle desligado: diz quantos estão escondidos (lojas-rules hiddenLabel)
    const allHidden = !entries.length && niN > 0 && !niOn;
    const emptyText = allHidden ? t('{x}. Mostre com o botão Menu.', { x: LR() ? LR().hiddenLabel(niN) : t({ one: '1 não instalado escondido', other: '{n} não instalados escondidos' }, { n: niN }) })
      : isFavView ? t('Nenhum jogo marcado como favorito ainda.')
      : isLocal ? t('Escolha as pastas onde ficam seus jogos de PC. O Orbitals procura os jogos nelas e avisa quando aparecer um novo.')
        : t('Nenhum jogo nesta plataforma.');
    // [FORK] Jogos Locais (D1): folders and "find new games" right in the platform
    const backHint = (isFavView || p.id === 'all' ? t('Ir para a barra') : t('Plataformas'));
    const hintTail = `${mHint.slice(1)}${mHint ? ';' : ''}back:${backHint}`;
    const ICO_REFRESH = ICO_RESCAN;
    const ICO_FOLDER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>';
    const ICO_DOWNLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M5 19h14"/></svg>';
    const localBtns = isLocal
      ? `<button type="button" class="fkc-btn fkc-ico-act" data-local-act="scan" data-fx data-fx-group="content" data-fx-id="local-scan" title="${t('Buscar novos jogos')}" aria-label="${t('Buscar novos jogos')}" data-fx-hints="ok:${t('Buscar novos jogos')};${hintTail}">${ICO_REFRESH}</button><button type="button" class="fkc-btn fkc-ico-act" data-local-act="folders" data-fx data-fx-group="content" data-fx-id="local-folders" title="${t('Pastas monitoradas')}" aria-label="${t('Pastas monitoradas')}" data-fx-hints="ok:${t('Pastas')};${hintTail}">${ICO_FOLDER}</button>`
      : '';
    const steamBtns = isSteam
      ? `<button type="button" class="fkc-btn fkc-ico-act${steamBusy ? ' is-spinning' : ''}" data-steam-act="refresh" data-fx data-fx-group="content" data-fx-id="steam-refresh"${steamBusy ? ' disabled' : ''} title="${t('Atualizar jogos da Steam')}" aria-label="${t('Atualizar jogos da Steam')}" data-fx-hints="ok:${t('Atualizar jogos')};${hintTail}">${ICO_REFRESH}</button><button type="button" class="fkc-btn fkc-ico-act" data-steam-act="downloads" data-fx data-fx-group="content" data-fx-id="steam-downloads" title="${t('Downloads Steam')}" aria-label="${t('Downloads Steam')}" data-fx-hints="ok:${t('Abrir Downloads Steam')};${hintTail}">${ICO_DOWNLOAD}</button>`
      : '';
    const isOtherPlat = !isLocal && !isSteam && !isFavView;
    const emuRefreshBtn = isOtherPlat
      ? `<button type="button" class="fkc-btn fkc-ico-act" data-emu-refresh="${esc(p.id)}" data-fx data-fx-group="content" data-fx-id="emu-refresh" title="${t('Atualizar jogos desta plataforma')}" aria-label="${t('Atualizar jogos desta plataforma')}" data-fx-hints="ok:${t('Atualizar jogos')};${hintTail}">${ICO_REFRESH}</button>`
      : '';
    const emptyAction = isLocal && !entries.length
      ? `<button type="button" class="fkc-btn" data-local-act="folders" data-fx data-fx-group="content" data-fx-id="local-add" data-fx-default data-fx-hints="ok:${t('Adicionar pasta')};back:${backHint}">${t('Adicionar pasta')}</button>`
      : '';
    const sortBtn = `<button type="button" class="fkc-btn fkl-sort-btn" data-lib-sort="1" data-fx data-fx-group="content" data-fx-id="lib-sort" data-fx-hints="ok:${t('Trocar ordenação')};x:${t('Ordenar')}${mHint};back:${backHint}" title="${t('Mudar ordenação (X)')}">${esc(t('Ordenar: {s}', { s: sortObj.label }))}</button>`;
    return `<div class="fkl-head">${platLogo ? `<img class="fkl-head-logo" src="${esc(platLogo)}" alt="">` : ''}<h1 class="fkl-title">${esc(title)}</h1><p class="fkl-count" aria-label="${t({ one: '1 jogo', other: '{n} jogos' }, { n: entries.length })}">${ico('game')}${entries.length}</p>${localBtns}${steamBtns}${emuRefreshBtn}${sortBtn}${niN > 0 && p.id !== 'all' ? niBtnHtml(libIdOf(p), niOn, niN, 'x:' + t('Ordenar') + ';back:' + backHint, 'content') : ''}</div>
      ${fl ? L3().html(st, backHint, title) : ''}<div class="fkl-grid" role="list" aria-label="${esc(t('Jogos de {title}', { title }))}"${fl ? ' hidden' : ''}>${tiles || fl || st.vgNeed ? tiles : emptyUi({ icon: isFavView ? 'heart' : 'game', title: isFavView ? t('Nenhum favorito ainda') : isLocal ? t('Nenhuma pasta de jogos ainda') : allHidden ? t('Nenhum jogo instalado') : t('Nenhum jogo aqui'), text: emptyText, action: emptyAction || undefined }, `<p class="fkl-lead">${emptyText}</p>${emptyAction}`)}</div>`;
  }

  // Capas geradas sob demanda só quando não há capa real prévia e o cartaz entra perto da tela.
  function fillCover(el) {
      const box = el.querySelector('.fkl-cover');
      if (!box || box.querySelector('.fkl-cover-img') || box.querySelector('.fk-cover-icon-card')) return;
      const g = st.games[Number(el.getAttribute('data-gi'))];
      const url = g && g.kind !== 'steam' ? coverOf(g, st.ctx) : ''; // [FORK] jogo de PC sem capa fica com a capa padrão, nunca o ícone do .exe
      if (url) box.insertAdjacentHTML('afterbegin', `<img class="fkl-cover-img" src="${esc(url)}" alt="" decoding="async" onerror="this.remove()">`);
  }
  function watchCovers() {
    if (st.io) { st.io.disconnect(); st.io = null; }
    if (st.vg) { st.vg.destroy(); st.vg = null; }
    const grid = st.host.querySelector('.fkl-grid');
    if (grid) grid.addEventListener('click', e => { const b = e.target.closest('[data-gi]'); if (b) openGame(Number(b.getAttribute('data-gi'))); });
    // muitos jogos: só as linhas na tela existem, e as capas entram com elas
    if (grid && st.vgNeed) {
      st.vg = VG().attach({ grid, scroller: st.host.querySelector('.fkl'), count: st.games.length, tileHtml: st.tileHtml,
        onTiles: els => { if (st.ctx.getCoverUrl) els.forEach(fillCover); },
        focusedIndex: () => { const f = st.engine && st.engine.focused(); return f && f.hasAttribute('data-gi') ? Number(f.getAttribute('data-gi')) : -1; } });
      return;
    }
    if (!grid || !st.ctx.getCoverUrl) return;
    const fill = fillCover;
    const need = [...grid.querySelectorAll('[data-gi]')].filter(el => !el.querySelector('.fkl-cover-img'));
    if (!need.length) return;
    if (typeof IntersectionObserver === 'undefined') { need.forEach(fill); return; }
    st.io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { fill(e.target); st.io.unobserve(e.target); } }), { root: st.host.querySelector('.fkl'), rootMargin: '400px' });
    need.forEach(el => st.io.observe(el));
  }

  function currentLibTab() {
    if (!st) return 'spines';
    if (st.view === 'collections') return 'collections';
    if (st.view === 'repacks') return 'repacks';
    if (st.view === 'downloads') return 'downloads';
    if (st.view === 'apps') return 'apps';
    if (st.view === 'favorites') return 'favorites';
    if (st.view === 'grid' && st.platId === 'all') return 'all';
    return 'spines';
  }

  function setLibTab(tabId) {
    if (!st) return;
    if (tabId !== 'downloads' && st.view === 'downloads' && downloadsMod() && downloadsMod().unmount) {
      downloadsMod().unmount();
    }
    if (tabId !== 'apps' && st.view === 'apps' && musicMod() && musicMod().unmount) {
      musicMod().unmount();
    }
    if (tabId !== 'collections' && colsMod() && colsMod().isDeep()) {
      st.view = 'spines';
      colsMod().backToOverview();
    }
    if (tabId === 'downloads') {
      st.view = 'downloads';
      st.platId = '';
      render();
      if (st.engine) st.engine.enterGroup('content');
      return;
    }
    if (tabId === 'apps') {
      st.view = 'apps';
      st.platId = '';
      render();
      if (st.engine) st.engine.enterGroup('content');
      return;
    }
    if (tabId === 'repacks' && st.repacksVisible && repackMod()) {
      ensureRepackSetup();
      st.view = 'repacks';
      st.platId = '';
      render();
      if (st.engine) st.engine.enterGroup('content');
      return;
    }
    if (tabId === 'collections') {
      st.view = 'collections';
      st.platId = '';
      if (colsMod() && colsMod().isDeep()) colsMod().backToOverview();
      else render();
      if (st.engine) st.engine.enterGroup('content');
      return;
    }
    if (tabId === 'favorites') {
      st.view = 'favorites';
      st.platId = '';
      render();
      if (st.engine) st.engine.enterGroup('content');
      return;
    }
    if (tabId === 'all') {
      const all = st.platforms.find(x => x.id === 'all' || x.isVirtualAll);
      if (all) {
        st.view = 'grid';
        st.platId = all.id;
        render();
        if (st.engine) st.engine.enterGroup('content');
        return;
      }
    }
    st.view = 'spines';
    st.platId = '';
    render();
    if (st.engine) st.engine.enterGroup('content');
  }

  function render() {
    const wrap = st.host.querySelector('.fkl');
    if (!wrap) return;
    const colDeep = st.view === 'collections' && colsMod() && colsMod().isDeep();
    const showTabs = (st.view !== 'grid' || st.platId === 'all') && !colDeep;
    const allP = st.view === 'grid' && st.platId === 'all' ? st.platforms.find(x => x.id === st.platId) : null;
    const allN = allP ? hiddenOf(allP) : 0;
    // [FORK] PR #1: a visão Vitrine vale nas lombadas; o filtro de não instalados, na grade de Todos; Museu 3D sempre acessível na Biblioteca
    const leftExtra = st.view === 'spines' && st.groups.length
      ? platViewBtnHtml()
      : (allN ? niBtnHtml('all', showNi(st.ctx, 'all'), allN, 'ltrt:Trocar aba;back:Ir para a barra', 'lib-tabs') : '');
    const extraTab = st.groups.length ? `${leftExtra}${museumBtnHtml(!!leftExtra)}` : leftExtra;
    const tabsBar = showTabs ? libTabsHtml(currentLibTab(), extraTab) : '';
    st.psCtrl = null;
    if (st.view === 'collections' && colsMod()) {
      if (st.io) { st.io.disconnect(); st.io = null; }
      wrap.innerHTML = colsMod().renderHtml(tabsBar);
      colsMod().bind(wrap);
    } else if (st.view === 'repacks' && st.repacksVisible && repackMod()) {
      if (st.io) { st.io.disconnect(); st.io = null; }
      if (st.vg) { st.vg.destroy(); st.vg = null; }
      wrap.innerHTML = repackMod().renderHtml(tabsBar);
      repackMod().bind(wrap);
    } else if (st.view === 'downloads') {
      if (st.io) { st.io.disconnect(); st.io = null; }
      if (st.vg) { st.vg.destroy(); st.vg = null; }
      wrap.innerHTML = tabsBar + '<div class="fkl-dl-host"></div>';
      const dlHost = wrap.querySelector('.fkl-dl-host');
      if (dlHost && downloadsMod() && downloadsMod().mount) {
        downloadsMod().mount(dlHost, { engine: st.engine, consoleMode: true, tab: st.dlTab });
      }
    } else if (st.view === 'apps') {
      if (st.io) { st.io.disconnect(); st.io = null; }
      if (st.vg) { st.vg.destroy(); st.vg = null; }
      wrap.innerHTML = tabsBar + '<div class="fkl-apps-host"></div>';
      const appsHost = wrap.querySelector('.fkl-apps-host');
      if (appsHost && musicMod() && musicMod().mount) {
        musicMod().mount(appsHost, { engine: st.engine, consoleMode: true, tab: st.appsTab });
      }
    } else if (st.view === 'favorites') {
      wrap.innerHTML = tabsBar + gridHtml({ id: 'favorites', games: [] }, true);
      watchCovers();
    } else if (st.view === 'grid') {
      const p = st.platforms.find(x => x.id === st.platId);
      if (!p) { st.view = 'spines'; return render(); }
      wrap.innerHTML = tabsBar + gridHtml(p, false);
      watchCovers();
    } else {
      if (st.io) { st.io.disconnect(); st.io = null; }
      const useShowcase = st.platView === 'showcase' && st.groups.length > 0;
      if (useShowcase && PS()) {
        const psOpts = {
          groups: st.groups,
          firstId: st.firstId,
          activeId: st.lastPlatId || st.firstId,
          stats: (st.ctx.getGameStats && st.ctx.getGameStats()) || {},
          sec30: st.sec30,
          ctx: st.ctx,
          engine: st.engine,
          metaOf,
          nameOf,
          fmtHours,
          coverOf: realArtOf,
          realArtOf,
          platCardVisual,
          spineCount: p => ({ c: { installed: (p.games || []).length }, txt: `${(p.games || []).length} ${(p.games || []).length === 1 ? 'jogo' : 'jogos'}` }),
          platLogoOf,
          ico,
          y3d: y3d(),
          openPlatform,
          openGameEntry: (g, sh) => { if (g && st && st.ctx && st.ctx.openDetails) st.ctx.openDetails(g, (g && g._realShelf) || (sh && (sh._realShelf || sh))); },
          onActiveChange: id => { if (st) st.lastPlatId = id; }
        };
        wrap.innerHTML = tabsBar + PS().renderHtml(psOpts);
        st.psCtrl = PS().bind(wrap, psOpts);
      } else {
        if (useShowcase && !PS()) {
          const tok = st.token;
          ensureShowcaseAssets().then(mod => {
            if (!st || st.token !== tok || !mod || st.view !== 'spines' || st.platView !== 'showcase') return;
            const inside = st.engine && st.engine.focused() && st.host && st.host.contains(st.engine.focused());
            render();
            if (inside && st.engine) {
              const el = st.host.querySelector(`[data-plat="${CSS.escape(st.lastPlatId || st.firstId || '')}"]`);
              if (el) st.engine.focus(el, 'restore'); else st.engine.enterGroup('content');
            }
          }).catch(e => console.warn('[fork:console-library] showcase load:', e && e.message));
        }
        wrap.innerHTML = tabsBar + spinesHtml();
        wrap.querySelectorAll('[data-plat]').forEach(b => b.addEventListener('click', () => openPlatform(b.getAttribute('data-plat'))));
        const es = wrap.querySelector('[data-empty-settings]');
        if (es) es.addEventListener('click', () => st.ctx.openSettings && st.ctx.openSettings({}));
      }
    }
    wrap.querySelectorAll('[data-ltab]').forEach(b => b.addEventListener('click', () => setLibTab(b.getAttribute('data-ltab'))));
    const niEl = wrap.querySelector('[data-lib-ni]');
    if (niEl) niEl.addEventListener('click', () => toggleNi());
    const pvEl = wrap.querySelector('[data-plat-view-toggle]');
    if (pvEl) pvEl.addEventListener('click', () => togglePlatView(true));
    const musEl = wrap.querySelector('[data-lib-museum]');
    if (musEl) musEl.addEventListener('click', () => {
      if (st && st.ctx && st.ctx.openMuseum) st.ctx.openMuseum(st.platId && st.platId !== 'all' ? st.platId : '');
    });
    const rescanEl = wrap.querySelector('[data-lib-rescan]');
    if (rescanEl) rescanEl.addEventListener('click', async () => {
      rescanEl.disabled = true; rescanEl.classList.add('is-spinning');
      try {
        if (root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.rescanLibrary) await root.BS_FORK_BRIDGE.rescanLibrary();
        else if (root.boxshelf && root.boxshelf.scan) await root.boxshelf.scan();
        if (st) { st.platforms = platformsOf(st.ctx); computeGroups(); render(); }
      } catch (e) { console.warn('[fork:console-library] rescan:', e && e.message); }
      finally { rescanEl.disabled = false; rescanEl.classList.remove('is-spinning'); }
    });
    const sortEl = wrap.querySelector('[data-lib-sort]');
    if (sortEl) sortEl.addEventListener('click', () => cycleSort(true));
    wrap.querySelectorAll('[data-local-act]').forEach(b => b.addEventListener('click', () => {
      const act = b.getAttribute('data-local-act');
      if (root.FORK_LOCAL_LIB && root.FORK_LOCAL_LIB.openModal) root.FORK_LOCAL_LIB.openModal(act, { autoScan: act === 'scan' });
    }));
    wrap.querySelectorAll('[data-emu-refresh]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      b.classList.add('is-spinning');
      try {
        if (root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.rescanLibrary) await root.BS_FORK_BRIDGE.rescanLibrary();
        else if (root.boxshelf && root.boxshelf.scan) await root.boxshelf.scan();
        if (st) {
          st.platforms = (st.ctx.getStorePlatformsFull ? st.ctx.getStorePlatformsFull() : (st.ctx.getShelves ? st.ctx.getShelves() : [])) || st.platforms;
          render();
        }
      } catch (e) {
        console.warn('[fork:console-library] emu refresh:', e && e.message);
      } finally {
        b.disabled = false;
        b.classList.remove('is-spinning');
      }
    }));
    wrap.querySelectorAll('[data-steam-act]').forEach(b => b.addEventListener('click', async () => {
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
          if (st) {
            st.platforms = (st.ctx && st.ctx.getPlatforms && st.ctx.getPlatforms()) || st.platforms;
            render();
            if (st.engine) {
              const target = st.host && st.host.querySelector('[data-fx-id="steam-refresh"]');
              if (target) st.engine.focus(target, 'restore');
            }
          }
        }
      }
    }));
    wrap.classList.toggle('fkl-is-grid', st.view === 'grid' || st.view === 'favorites' || st.view === 'collections' || st.view === 'repacks' || st.view === 'downloads');
    wrap.classList.toggle('fkl-is-showcase', st.view === 'spines' && st.platView === 'showcase' && !!PS() && st.groups.length > 0);
    if (L3()) L3().paint(st);
  }

  function togglePlatView(keepBtnFocus = false) {
    if (!st || st.view !== 'spines' || !st.groups.length) return;
    const f = st.engine && st.engine.focused && st.engine.focused();
    const curPlat = (f && f.getAttribute && f.getAttribute('data-plat')) || (st.psCtrl && st.psCtrl.getActiveId && st.psCtrl.getActiveId()) || st.lastPlatId || st.firstId;
    if (curPlat) st.lastPlatId = curPlat;
    const next = st.platView === 'showcase' ? 'grid' : 'showcase';
    st.platView = next;
    savePlatView(next);
    const finish = () => {
      if (!st || st.view !== 'spines') return;
      render();
      if (st.engine) {
        if (keepBtnFocus) {
          const btn = st.host && st.host.querySelector('[data-plat-view-toggle]');
          if (btn) { st.engine.focus(btn, 'restore'); return; }
        }
        const el = curPlat && st.host && st.host.querySelector(`[data-plat="${CSS.escape(curPlat)}"]`);
        if (el) st.engine.focus(el, 'restore');
        else st.engine.enterGroup('content');
      }
    };
    if (next === 'showcase' && !PS()) {
      const tok = st.token;
      ensureShowcaseAssets().then(() => { if (st && st.token === tok) finish(); })
        .catch(e => { console.warn('[fork:console-library] showcase toggle:', e && e.message); finish(); });
      return;
    }
    finish();
  }

  function cycleSort(keepSortFocus = false) {
    if (!st) return;
    const ids = GRID_SORTS.map(s => s.id);
    const i = ids.indexOf(st.sort || 'name');
    st.sort = ids[(i + 1) % ids.length];
    render();
    if (st.engine) {
      if (keepSortFocus) {
        const b = st.host && st.host.querySelector('[data-lib-sort]');
        if (b) { st.engine.focus(b, 'restore'); return; }
      }
      st.engine.enterGroup('content');
    }
  }

  // Menu ou clique no controle: troca e redesenha a grade (no Console o renderActive não remonta), com o foco no mesmo lugar
  function toggleNi() {
    if (!st || st.view !== 'grid') return false;
    const p = st.platforms.find(x => x.id === st.platId);
    if (!p || !hiddenOf(p)) return false;
    const f = st.engine && st.engine.focused();
    const fid = f && f.getAttribute ? f.getAttribute('data-fx-id') : '';
    if (menuToggle(st.ctx, libIdOf(p)) === null) return false;
    if (st.vg) { st.vg.destroy(); st.vg = null; }
    render();
    if (st.engine) {
      const el = fid && st.host.querySelector(`[data-fx-id="${CSS.escape(fid)}"]`);
      if (el) st.engine.focus(el, 'restore'); else st.engine.enterGroup('content');
    }
    return true;
  }

  function openGame(i) {
    const g = st && st.games[i];
    if (!g || !st.ctx.openDetails) return;
    const p = (st.gameShelves && st.gameShelves[i]) || st.platforms.find(x => x.id === st.platId);
    st.ctx.openDetails(g, (g && g._realShelf) || (p && (p._realShelf || p)));
  }

  function openPlatform(id) {
    st.view = 'grid';
    st.platId = id;
    render();
    if (st.engine) st.engine.enterGroup('content');
  }

  function backToSpines() {
    const id = st.platId;
    st.view = 'spines';
    render();
    const el = st.host.querySelector(`[data-plat="${CSS.escape(id || '')}"]`);
    if (st.engine) { if (el) st.engine.focus(el); else st.engine.enterGroup('content'); }
  }

  function computeGroups() {
    const ctx = st.ctx;
    const totals = {};
    const pStats = (ctx.getPlatformStats && ctx.getPlatformStats()) || {};
    for (const p of st.platforms) totals[p.id] = (pStats[p.id] && pStats[p.id].totalSec) || 0;
    st.sec30 = platformSeconds(st.platforms, st.secByGame);
    st.groups = orderSpines(st.platforms, st.sec30, totals);
    const first = st.groups[0] && st.groups[0].items[0];
    st.firstId = first ? first.id : '';
  }

  function ensureRepackSetup() {
    if (!st || st.repackReady || !repackMod()) return;
    st.repackReady = true;
    repackMod().setup({
      host: st.host,
      ctx: st.ctx,
      engine: st.engine,
      platforms: st.platforms,
      onRender: () => {
        if (!st) return;
        if (st.view === 'repacks') {
          const focusedId = st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-fx-id');
          render();
          if (st.engine && focusedId) {
            const target = st.host && [...st.host.querySelectorAll('[data-fx-id]')].find(el => el.getAttribute('data-fx-id') === focusedId);
            if (target) st.engine.focus(target, 'restore');
          }
        } else if (st.host) {
          const tabEl = st.host.querySelector('[data-ltab="repacks"]');
          if (tabEl) {
            const cnt = repackMod().count();
            let badge = tabEl.querySelector('.fkl-tab-count');
            if (cnt) {
              if (!badge) { badge = document.createElement('span'); badge.className = 'fkl-tab-count'; tabEl.appendChild(badge); }
              badge.textContent = String(cnt);
            } else if (badge) {
              badge.remove();
            }
          }
        }
      }
    });
  }

  function mount(host, ctx, engine) {
    unmount();
    const platforms = platformsOf(ctx);
    // [FORK] Jogos Locais (D1): the platform is offered before it has any game, so folders can be added from here
    if (root.FORK_LOCAL_LIB && !platforms.some(p => p && p.id === 'local')) platforms.push({ id: 'local', name: t('Jogos Locais'), games: [] });
    const cfg = ctx.getConfig && ctx.getConfig();
    const favs = (cfg && cfg.ui && cfg.ui.favorites) || [];
    st = { host, ctx, engine, view: 'spines', platId: '', platView: getPlatView(), lastPlatId: '', psCtrl: null, sort: 'name', games: [], gameShelves: [], platforms, favEntries: favoriteGames(platforms, favs), secByGame: {}, sec30: {}, groups: [], io: null, repacksVisible: lastRepacksVisible, repackReady: false, unsubRepack: null, token: {} };
    const token = st.token;
    loadAchMap(token);
    host.innerHTML = '<div class="fkl"></div>';
    if (root.FORK_HUB && root.FORK_HUB.mountOnboardingTip) root.FORK_HUB.mountOnboardingTip(host.firstElementChild, 'library');
    const applyRepackAccess = acc => {
      const vis = !!(acc && acc.visible);
      lastRepacksVisible = vis;
      if (!st || vis === st.repacksVisible) return;
      st.repacksVisible = vis;
      const wasRepacks = st.view === 'repacks';
      const focusedId = st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-fx-id');
      if (!vis && wasRepacks) {
        st.view = 'spines';
        st.platId = '';
        render();
        if (st.engine) st.engine.enterGroup('content');
        return;
      }
      const tabsNav = st.host && st.host.querySelector('.fkl-tabs');
      if (!tabsNav) return;
      const curBtn = tabsNav.querySelector('[data-ltab="repacks"]');
      if (vis && !curBtn) {
        const doc = st.host.ownerDocument;
        const tpl = doc.createElement('div');
        tpl.innerHTML = libTabBtnHtml({ id: 'repacks', label: 'Repacks', icon: 'download' }, currentLibTab());
        const btn = tpl.firstElementChild;
        if (btn) {
          btn.addEventListener('click', () => setLibTab('repacks'));
          const extraEl = tabsNav.querySelector(':scope > :not(.fkl-tab)');
          if (extraEl) tabsNav.insertBefore(btn, extraEl);
          else tabsNav.appendChild(btn);
        }
      } else if (!vis && curBtn) {
        curBtn.remove();
        if (focusedId === 'ltab-repacks' && st.engine) st.engine.enterGroup('content');
      }
    };
    const fApi = forkApi();
    if (!repackAccessInited && fApi) {
      repackAccessInited = true;
      if (fApi.repackAccess) {
        fApi.repackAccess().then(applyRepackAccess).catch(err => console.warn('[fork:console-library] repackAccess:', err && err.message));
      }
      if (fApi.onRepackAccessChanged) {
        fApi.onRepackAccessChanged(applyRepackAccess);
      }
    }
    if (colsMod()) {
      colsMod().setup({
        host,
        ctx,
        engine,
        platforms,
        onRender: () => {
          if (!st) return;
          if (st.view === 'collections') {
            const focusedId = st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-fx-id');
            render();
            if (st.engine && focusedId) {
              const target = st.host && [...st.host.querySelectorAll('[data-fx-id]')].find(el => el.getAttribute('data-fx-id') === focusedId);
              if (target) st.engine.focus(target, 'restore');
            }
          } else if (st.host) {
            const tabEl = st.host.querySelector('[data-ltab="collections"]');
            if (tabEl) {
              const cnt = colsMod() ? colsMod().count() : 0;
              let badge = tabEl.querySelector('.fkl-tab-count');
              if (cnt) {
                if (!badge) { badge = document.createElement('span'); badge.className = 'fkl-tab-count'; tabEl.appendChild(badge); }
                badge.textContent = String(cnt);
              } else if (badge) {
                badge.remove();
              }
            }
          }
        }
      });
    }
    computeGroups();
    render();
    // As horas de 30 dias chegam depois sem disputar o primeiro quadro da transição de seção.
    st.sec30Timer = setTimeout(() => {
      if (!st || st.token !== token) return;
      st.sec30Timer = null;
      const all = st.platforms.find(p => p.id === 'all') || { games: st.platforms.flatMap(p => p.games || []) };
      loadSec30(all.games, ctx.getGameStats() || {}).then(map => {
        if (!st || st.token !== token) return;
        st.secByGame = map;
        const focusedId = st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-plat');
        computeGroups();
        if (st.view !== 'spines') return;
        const inside = st.engine && st.engine.focused() && st.host.contains(st.engine.focused());
        render();
        if (inside) {
          const el = st.host.querySelector(`[data-plat="${CSS.escape(focusedId || st.firstId)}"]`);
          if (el) st.engine.focus(el, 'restore');
        }
      });
    }, 80);
  }

  function unmount() {
    if (!st) return;
    if (st.achTimer) { clearTimeout(st.achTimer); st.achTimer = null; }
    if (st.sec30Timer) { clearTimeout(st.sec30Timer); st.sec30Timer = null; }
    if (st.io) st.io.disconnect();
    if (st.vg) st.vg.destroy();
    if (st.unsubRepack) { st.unsubRepack(); st.unsubRepack = null; }
    if (colsMod()) colsMod().unmount();
    if (st.repackReady && repackMod()) repackMod().unmount();
    if (st.view === 'downloads' && downloadsMod() && downloadsMod().unmount) downloadsMod().unmount();
    if (st.view === 'apps' && musicMod() && musicMod().unmount) musicMod().unmount();
    st.token = null;
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  // Devolve true (usou), 'bar' (subir para a barra) ou false.
  function handleAction(act, engine) {
    if (!st) return false;
    if (engine) st.engine = engine;
    if (act === 'lt' || act === 'rt') {
      const ids = visibleLibTabs(st.repacksVisible).map(t => t.id);
      const cur = currentLibTab();
      const next = ids[(ids.indexOf(cur) + (act === 'rt' ? 1 : -1) + ids.length) % ids.length];
      setLibTab(next);
      return true;
    }
    if (st.view === 'collections' && colsMod()) {
      const f = st.engine && st.engine.focused();
      if (act === 'ok' && f && f.hasAttribute('data-ltab')) {
        setLibTab(f.getAttribute('data-ltab'));
        return true;
      }
      return colsMod().handleAction(act);
    }
    if (st.view === 'repacks' && st.repacksVisible && repackMod()) {
      const f = st.engine && st.engine.focused();
      if (act === 'ok' && f && f.hasAttribute('data-ltab')) {
        setLibTab(f.getAttribute('data-ltab'));
        return true;
      }
      return repackMod().handleAction(act);
    }
    if (st.view === 'downloads' && downloadsMod()) {
      const f = st.engine && st.engine.focused();
      if (act === 'ok' && f && f.hasAttribute('data-ltab')) {
        setLibTab(f.getAttribute('data-ltab'));
        return true;
      }
      if (act === 'back') return 'bar';
      const r = downloadsMod().handleAction ? downloadsMod().handleAction(act, st.engine) : false;
      if (r === 'bar') return 'bar';
      if (r) return true;
    }
    if (st.view === 'apps' && musicMod()) {
      const f = st.engine && st.engine.focused();
      if (act === 'ok' && f && f.hasAttribute('data-ltab')) {
        setLibTab(f.getAttribute('data-ltab'));
        return true;
      }
      const r = musicMod().handleAction ? musicMod().handleAction(act, st.engine) : false;
      if (r === 'bar') return 'bar';
      if (r) return true;
    }
    if (act === 'menu') { toggleNi(); return true; }
    if (L3() && L3().handle(st, act)) return true;
    if (act === 'x' && st.view === 'spines' && st.groups.length) {
      togglePlatView(false);
      return true;
    }
    if (act === 'x' && (st.view === 'grid' || st.view === 'favorites')) {
      cycleSort(false);
      return true;
    }
    if (st.view === 'spines' && st.psCtrl && st.psCtrl.handleAction(act, st.engine)) {
      return true;
    }
    if (act === 'back') {
      if (st.view === 'grid' && st.platId !== 'all') { backToSpines(); return true; }
      return 'bar';
    }
    if (act === 'ok') {
      const f = st.engine && st.engine.focused();
      if (f && f.hasAttribute('data-ltab')) { setLibTab(f.getAttribute('data-ltab')); return true; }
      if (f && f.hasAttribute('data-plat')) { openPlatform(f.getAttribute('data-plat')); return true; }
      if (f && f.hasAttribute('data-gi')) { openGame(Number(f.getAttribute('data-gi'))); return true; }
      if (f) f.click();
      return true;
    }
    const moved = st.engine ? st.engine.handle(act) : false;
    if (st.vg) st.vg.sync();
    if (st.view === 'spines' && st.psCtrl) st.psCtrl.syncFocus();
    // o foco espacial alcanca a barra: saiu da Biblioteca, a casca assume a zona da barra
    const now = st.engine && st.engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = {
    mount, unmount, openPlatform, handleAction, menuToggle, spineCount, groupOf, orderSpines, platformSeconds, recentlyPlayed, fmtHours, favoriteGames, LIB_TABS, visibleLibTabs, achFor,
    openCollection: id => {
      if (!st || !colsMod()) return;
      st.view = 'collections';
      st.platId = '';
      colsMod().openCollection(id);
    },
    openDownloads: req => {
      if (!st) return;
      st.dlTab = req && req.tab;
      setLibTab('downloads');
    },
    openApps: req => {
      if (!st) return;
      st.appsTab = req && req.tab;
      setLibTab('apps');
    },
    // Y na Biblioteca (console.js): false quando não cabe aqui, e o Y busca como em todo lugar
    toggle3d: () => {
      const f = st && st.engine && st.engine.focused();
      if (!st || !st.ctx.lib3dOn || !st.ctx.lib3dOn() || !st.groups.length) return false;
      if (!(st.view === 'grid' || st.view === 'favorites' || (st.view === 'spines' && f && f.hasAttribute('data-plat')))) return false;
      l3Load = l3Load || new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'fork/theme/console-lib3d.js'; sc.onload = ok; sc.onerror = () => { l3Load = null; no(new Error('console-lib3d.js não carregou')); }; document.head.appendChild(sc); });
      l3Load.then(() => { if (st) L3().toggle(st, { render, openPlatform, openGame, realArtOf, fmtHours, tile: i => (st.vg ? st.vg.tile(i) : st.host.querySelector(`[data-gi="${i}"]`)) }); }).catch(e => console.warn('[fork:lib3d]', e.message));
      return true;
    },
    isMounted: () => !!st,
    // [FORK] CONSOLE-AJUSTES 4: a biblioteca mudou (capa, ícone ou fundo escolhidos) com a grade de uma plataforma
    // aberta: redesenha com os jogos novos mantendo o foco e a rolagem
    refreshGrid: () => !!(st && st.view === 'grid' && st.host && DC() && DC().redraw(st, () => { st.platforms = platformsOf(st.ctx) || st.platforms; render(); })),
    getTab: () => currentLibTab(),
    isDeep: () => !!(st && ((st.view === 'grid' && st.platId !== 'all') || (st.view === 'collections' && colsMod() && colsMod().isDeep()))),
    backLabel: () => (st && st.view === 'collections' ? t('Coleções') : t('Plataformas'))
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_LIBRARY = api;
})(typeof window !== 'undefined' ? window : globalThis);
