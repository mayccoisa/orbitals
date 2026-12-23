'use strict';
// [FORK] Busca global do tema Console (camada do motor de foco acionada por Y, Lupa, / ou Ctrl+F).
// Não registra keydown nem lê navigator.getGamepads: recebe ações do manager via focus-engine.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const MAX_RESULTS = 48;
  const RECENT_LIMIT = 18;
  const ROWS = [
    ['A', 'B', 'C', 'D', 'E', 'F'],
    ['G', 'H', 'I', 'J', 'K', 'L'],
    ['M', 'N', 'O', 'P', 'Q', 'R'],
    ['S', 'T', 'U', 'V', 'W', 'X'],
    ['Y', 'Z', '0', '1', '2', '3'],
    ['4', '5', '6', '7', '8', '9']
  ];

  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  // [FORK] CONSOLE-AJUSTES 4: capa do tile sem ícone do .exe e sem fundo escolhido (default-covers.js)
  const coverOf = (g, ctx) => (root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.coverOf(g, ctx) : realArtOf(g));
  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }

  function flattenShelves(shelves) {
    if (root.FORK_CONSOLE_HOME && root.FORK_CONSOLE_HOME.flattenShelves) return root.FORK_CONSOLE_HOME.flattenShelves(shelves);
    const seen = new Set();
    const out = [];
    for (const sh of shelves || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || seen.has(g.id)) continue;
        seen.add(g.id);
        out.push({ game: g, shelf: g._realShelf || sh });
      }
    }
    return out;
  }

  function lastPlayedMs(g, stats) {
    const st = stats && stats[g.id];
    return (st && Number(st.lastMs)) || (g.lastPlayed ? Number(g.lastPlayed) * 1000 : 0) || 0;
  }

  function fmtHours(sec) {
    if (root.FORK_CONSOLE_LIBRARY && root.FORK_CONSOLE_LIBRARY.fmtHours) return root.FORK_CONSOLE_LIBRARY.fmtHours(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    return `${h < 10 ? h.toFixed(1).replace('.', root.FORK_I18N && root.FORK_I18N.current() === 'en' ? '.' : ',') : Math.round(h)} h`;
  }

  // ---- lógica pura (testada em tests/fork/theme-console.test.js) ----
  function searchGames(entries, query, stats, favorites) {
    const list = Array.isArray(entries) ? entries : [];
    const nq = norm(query);
    if (!nq) {
      const favSet = new Set(Array.isArray(favorites) ? favorites : []);
      const seen = new Set();
      const recents = list
        .filter(e => e && e.game && lastPlayedMs(e.game, stats) > 0)
        .sort((a, b) => lastPlayedMs(b.game, stats) - lastPlayedMs(a.game, stats));
      const picked = [];
      for (const e of recents) {
        if (!seen.has(e.game.id)) { seen.add(e.game.id); picked.push(e); }
      }
      for (const favId of favorites || []) {
        if (seen.has(favId)) continue;
        const hit = list.find(e => e && e.game && e.game.id === favId);
        if (hit) { seen.add(favId); picked.push(hit); }
      }
      if (!picked.length) {
        const sorted = list.slice().sort((a, b) => byName(a.game.title, b.game.title));
        return { items: sorted.slice(0, RECENT_LIMIT), total: sorted.length, emptyQuery: true, favSet };
      }
      return { items: picked.slice(0, RECENT_LIMIT), total: picked.length, emptyQuery: true, favSet };
    }

    const compactQ = nq.replace(/ /g, '');
    const tokens = nq.split(' ').filter(Boolean);
    const matches = [];
    for (const e of list) {
      if (!e || !e.game) continue;
      const nt = norm(e.game.title);
      const compactT = nt.replace(/ /g, '');
      let rank = -1;
      if (nt === nq) rank = 0;
      else if (nt.startsWith(nq)) rank = 1;
      else if ((' ' + nt).includes(' ' + nq)) rank = 2;
      else if (compactQ && compactT.startsWith(compactQ)) rank = 2;
      else if (nt.includes(nq)) rank = 3;
      else if (compactQ && compactT.includes(compactQ)) rank = 3;
      else if (tokens.length > 1 && tokens.every(t => (' ' + nt).includes(' ' + t))) rank = 4;
      else if (tokens.length > 1 && tokens.every(t => nt.includes(t))) rank = 5;
      if (rank >= 0) matches.push({ e, rank });
    }
    matches.sort((a, b) => a.rank - b.rank || byName(a.e.game.title, b.e.game.title));
    return { items: matches.slice(0, MAX_RESULTS).map(x => x.e), total: matches.length, emptyQuery: false };
  }

  let st = null;
  let coverIo = null;

  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';

  function stopCovers() {
    if (coverIo) { coverIo.disconnect(); coverIo = null; }
  }

  function isOpen() {
    return !!(st && st.el && st.el.isConnected && !st.el.hidden);
  }

  function renderResults() {
    if (!isOpen()) return;
    stopCovers();
    const { ctx, entries, query } = st;
    const stats = (ctx && ctx.getGameStats && ctx.getGameStats()) || {};
    const cfg = (ctx && ctx.getConfig && ctx.getConfig()) || {};
    const favs = (cfg.ui && cfg.ui.favorites) || [];
    const res = searchGames(entries, query, stats, favs);
    st.results = res.items;

    const headTitle = st.el.querySelector('.fkc-search-res-title');
    if (headTitle) {
      if (res.emptyQuery) headTitle.textContent = t('Jogados recentemente e favoritos');
      else if (!res.total) headTitle.textContent = t('Nenhum resultado para "{q}"', { q: query.trim() });
      else if (res.total > res.items.length) headTitle.textContent = t('Mostrando {n} de {total} resultados', { n: res.items.length, total: res.total });
      else headTitle.textContent = t({ one: '1 resultado', other: '{n} resultados' }, { n: res.total });
    }

    const grid = st.el.querySelector('.fkc-search-grid');
    if (!grid) return;
    if (!st.results.length) {
      const q = query.trim();
      grid.innerHTML = emptyUi({ icon: 'search', title: q ? t('Nenhum resultado') : t('Nenhum jogo na biblioteca ainda'), text: q ? t('Nenhum jogo chamado "{q}" encontrado na biblioteca.', { q }) : t('Adicione jogos pelas Configurações.') },
        `<p class="fkc-search-empty">${esc(q ? t('Nenhum jogo chamado "{q}" encontrado na biblioteca.', { q }) : t('Nenhum jogo na biblioteca ainda.'))}</p>`);
      return;
    }

    grid.innerHTML = st.results.map((e, i) => {
      const g = e.game;
      const sh = e.shelf;
      const h = fmtHours(stats[g.id] && stats[g.id].totalSec);
      const logo = platLogoOf(sh, g);
      const cov = coverOf(g);
      return `<button type="button" class="fkl-tile" data-sgi="${i}" data-fx data-fx-group="search-results" data-fx-id="sres-${esc(g.id)}"
        data-fx-hints="ok:${t('Abrir jogo')};lb:${t('Teclado')};back:${t('Fechar')}" aria-label="${esc(g.title)}${h ? ', ' + esc(h) : ''}">
        <span class="fkl-cover">${root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) : `<span class="fkl-cover-fallback">${esc(g.title)}</span>`}${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : ''}</span>
        <span class="fkl-name">${esc(g.title)}</span>
        <span class="fkl-hours">${ico('clock')}${h ? esc(h) : '- h'}</span>
      </button>`;
    }).join('');

    grid.querySelectorAll('[data-sgi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = st && st.results[Number(btn.getAttribute('data-sgi'))];
        if (!entry) return;
        const targetCtx = st.ctx;
        close();
        if (targetCtx && targetCtx.openDetails) targetCtx.openDetails(entry.game, entry.shelf);
      });
    });

    if (ctx && ctx.getCoverUrl) {
      const need = [...grid.querySelectorAll('[data-sgi]')].filter(el => !el.querySelector('.fkl-cover-img'));
      if (need.length) {
        const fill = el => {
          const box = el.querySelector('.fkl-cover');
          if (!box || box.querySelector('.fkl-cover-img')) return;
          const entry = st && st.results[Number(el.getAttribute('data-sgi'))];
          const url = entry && entry.game && entry.game.kind !== 'steam' ? coverOf(entry.game, ctx) : ''; // [FORK] PC sem capa: nunca o ícone do .exe
          if (url) box.insertAdjacentHTML('afterbegin', `<img class="fkl-cover-img" src="${esc(url)}" alt="" decoding="async" onerror="this.remove()">`);
        };
        if (typeof IntersectionObserver === 'undefined') need.forEach(fill);
        else {
          coverIo = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { fill(e.target); coverIo.unobserve(e.target); } }), { root: st.el.querySelector('.fkc-search-main'), rootMargin: '300px' });
          need.forEach(el => coverIo.observe(el));
        }
      }
    }
  }

  function syncInput() {
    if (!isOpen()) return;
    const inp = st.el.querySelector('.fkc-search-input');
    if (inp && inp.value !== st.query) inp.value = st.query;
    const clr = st.el.querySelector('[data-sact="clear"]');
    if (clr) clr.hidden = !st.query;
  }

  function setQuery(q) {
    if (!isOpen()) return;
    st.query = String(q || '').slice(0, 60);
    syncInput();
    renderResults();
  }

  function typeChar(ch) {
    if (!isOpen() || ch == null) return false;
    const v = String(ch);
    if (!v) return false;
    if (v === ' ' && (!st.query || st.query.endsWith(' '))) return true;
    setQuery(st.query + v);
    return true;
  }

  function backspace() {
    if (!isOpen()) return false;
    if (!st.query) return true;
    setQuery(st.query.slice(0, -1));
    return true;
  }

  function focusInput() {
    if (!isOpen()) return false;
    const inp = st.el.querySelector('.fkc-search-input');
    if (inp) {
      try { inp.focus({ preventScroll: true }); } catch { inp.focus(); }
      return true;
    }
    return false;
  }

  function buildMarkup() {
    const letters = ROWS.map((row, ri) => row.map((ch, ci) =>
      `<button type="button" class="fkc-skey" data-skey="${ch}" data-fx data-fx-group="search-keys" data-fx-id="skey-${ch}"${ri === 0 && ci === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Digitar {ch}', { ch })};x:${t('Apagar')};y:${t('Espaço')};rb:${t('Resultados')};back:${t('Fechar')}">${ch}</button>`
    ).join('')).join('');
    const actionsRow = `
      <button type="button" class="fkc-skey fkc-skey-wide" data-skey=" " data-fx data-fx-group="search-keys" data-fx-id="skey-space" data-fx-hints="ok:${t('Espaço')};x:${t('Apagar')};rb:${t('Resultados')};back:${t('Fechar')}">${t('Espaço')}</button>
      <button type="button" class="fkc-skey fkc-skey-wide" data-skey="BACK" data-fx data-fx-group="search-keys" data-fx-id="skey-back" data-fx-hints="ok:${t('Apagar')};y:${t('Espaço')};rb:${t('Resultados')};back:${t('Fechar')}">${t('Apagar')}</button>
      <button type="button" class="fkc-skey fkc-skey-wide" data-skey="CLEAR" data-fx data-fx-group="search-keys" data-fx-id="skey-clear" data-fx-hints="ok:${t('Limpar busca')};rb:${t('Resultados')};back:${t('Fechar')}">${t('Limpar')}</button>
    `;
    return `
      <div class="fkc-search-backdrop" data-close-search></div>
      <div class="fkc-search-dialog" role="dialog" aria-modal="true" aria-label="${t('Buscar jogos')}">
        <aside class="fkc-search-side">
          <div class="fkc-search-head">
            <h2>${t('Buscar jogos')}</h2>
            <span class="fkc-search-count" aria-label="${t({ one: '1 jogo na biblioteca', other: '{n} jogos na biblioteca' }, { n: st.entries.length })}">${ico('game')}${st.entries.length}</span>
          </div>
          <div class="fkc-search-field">
            <input type="search" class="fkc-search-input" placeholder="${t('Digite o nome do jogo…')}" autocomplete="off" spellcheck="false" value="${esc(st.query)}">
            <button type="button" class="fkc-btn fkc-search-clear" data-sact="clear" hidden>${t('Limpar')}</button>
          </div>
          <div class="fkc-search-keys" role="group" aria-label="${t('Teclado de busca')}">${letters}${actionsRow}</div>
          <p class="fkc-search-tip">${t('Dica: use o controle para digitar ou digite direto pelo teclado.')}</p>
        </aside>
        <section class="fkc-search-main" aria-label="${t('Resultados da busca')}">
          <div class="fkc-search-res-head">
            <h3 class="fkc-search-res-title"></h3>
            <button type="button" class="fkc-btn" data-sact="close">${t('Fechar')}</button>
          </div>
          <div class="fkc-search-grid" role="list"></div>
        </section>
      </div>
    `;
  }

  function onAction(act, focused) {
    if (!isOpen()) return false;
    if (act === 'back') { close(); return true; }
    if (act === 'x') { backspace(); return true; }
    if (act === 'y') { typeChar(' '); return true; }
    if (act === 'rb') {
      if (st.engine) st.engine.enterGroup('search-results');
      return true;
    }
    if (act === 'lb') {
      if (st.engine) st.engine.enterGroup('search-keys');
      return true;
    }
    if (act === 'ok' && focused && focused.hasAttribute('data-skey')) {
      focused.click();
      return true;
    }
    return false;
  }

  function open(rootEl, ctx, engine, initialQuery = '') {
    if (!rootEl || !engine) return false;
    if (isOpen()) { close(); return false; }
    const shell = rootEl.querySelector('.fkc') || rootEl;
    const el = root.document.createElement('div');
    el.className = 'fkc-search-layer';
    el.setAttribute('data-fx-hints', `ok:${t('Selecionar')};x:${t('Apagar')};y:${t('Espaço')};rb:${t('Resultados')};back:${t('Fechar')}`);
    const flat = flattenShelves(ctx && ctx.getShelves ? ctx.getShelves() : []), entries = ctx && ctx.oneCard ? ctx.oneCard(flat, e => e.game) : flat;
    st = { rootEl, ctx, engine, el, entries, results: [], query: String(initialQuery || ''), opener: engine.focused ? engine.focused() : null };
    el.innerHTML = buildMarkup();
    shell.appendChild(el);

    const inp = el.querySelector('.fkc-search-input');
    inp.addEventListener('input', () => {
      if (!isOpen()) return;
      st.query = String(inp.value || '').slice(0, 60);
      const clr = el.querySelector('[data-sact="clear"]');
      if (clr) clr.hidden = !st.query;
      renderResults();
    });
    el.querySelector('[data-close-search]').addEventListener('click', close);
    el.querySelectorAll('[data-sact="close"]').forEach(b => b.addEventListener('click', close));
    el.querySelectorAll('[data-sact="clear"]').forEach(b => b.addEventListener('click', () => { setQuery(''); focusInput(); }));
    el.querySelectorAll('[data-skey]').forEach(btn => btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-skey');
      if (k === 'BACK') backspace();
      else if (k === 'CLEAR') setQuery('');
      else typeChar(k);
    }));

    engine.pushLayer(el, onAction, 'search');
    renderResults();
    const firstKey = el.querySelector('[data-skey="A"]');
    if (firstKey) engine.focus(firstKey, 'restore');
    return true;
  }

  function close() {
    if (!st) return;
    stopCovers();
    const { el, engine, opener, rootEl } = st;
    st = null;
    if (engine) {
      engine.popLayer(el);
      const fallback = rootEl && rootEl.querySelector('[data-tool="search"]');
      const target = (opener && opener.isConnected) ? opener : fallback;
      if (target) engine.focus(target, 'restore');
    }
    el.remove();
  }

  const api = { open, close, isOpen, typeChar, backspace, setQuery, focusInput, searchGames, flattenShelves };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_SEARCH = api;
})(typeof window !== 'undefined' ? window : globalThis);
