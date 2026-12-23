'use strict';
// [FORK] Seção Loja do Tema Console (Promoções, Lista de desejos, Destaques e Em breve).
// Segue guia.md, D11 (abrir detalhes antes de navegar fora) e isolamento do focus-engine.
// Não registra keydown nem lê navigator.getGamepads: recebe ações do console.js via handleAction().
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)); // [FORK] idioma: util/i18n.js
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const safeUrl = u => (/^https:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
  const safeImg = u => (/^(https:\/\/(?:shared|cdn|store)\.(?:cloudflare|akamai|fastly)\.steamstatic\.com\/|bsfile:|fork\/)/i.test(String(u || '').trim()) ? String(u).trim() : '');

  const TABS = [
    { id: 'deals', label: t('Promoções'), icon: 'tag' },
    { id: 'wishlist', label: t('Lista de desejos'), icon: 'heart' },
    { id: 'featured', label: t('Destaques'), icon: 'spark' },
    { id: 'upcoming', label: t('Em breve'), icon: 'calendar' }
  ];
  const SORTS = [
    { id: 'discount', label: t('Maior desconto') },
    { id: 'price', label: t('Menor preço') },
    { id: 'name', label: 'A–Z' }
  ];
  const ALPHA_ROWS = [
    ['A', 'B', 'C', 'D', 'E', 'F'], ['G', 'H', 'I', 'J', 'K', 'L'],
    ['M', 'N', 'O', 'P', 'Q', 'R'], ['S', 'T', 'U', 'V', 'W', 'X'],
    ['Y', 'Z', '0', '1', '2', '3'], ['4', '5', '6', '7', '8', '9']
  ];
  const NUM_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

  // ---- Lógica pura (testada em tests/fork/theme-console-store.test.js) ----
  function parseSteamIdInput(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return '';
    const pm = txt.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
    if (pm) return pm[1];
    const m = txt.match(/\b(7656119\d{10})\b/);
    if (m) return m[1];
    return txt.replace(/\D+/g, '').slice(0, 20);
  }

  function buildTabItems(data, tabId) {
    const d = data || {};
    const out = [];
    const seen = new Set();
    const pushUnique = (item, forceWish) => {
      if (!item || !item.appid) return;
      const id = Number(item.appid);
      if (!Number.isFinite(id) || seen.has(id)) return;
      seen.add(id);
      out.push(forceWish ? { ...item, inWishlist: true } : item);
    };
    if (tabId === 'deals') {
      for (const x of d.wishlistDeals || []) if ((Number(x && x.discountPct) || 0) > 0) pushUnique(x, true);
      for (const x of d.featuredDeals || []) if ((Number(x && x.discountPct) || 0) > 0) pushUnique(x, false);
      return out;
    }
    if (tabId === 'wishlist') {
      for (const x of d.wishlist || []) pushUnique(x, true);
      return out;
    }
    if (tabId === 'featured') {
      for (const x of d.featuredDeals || []) pushUnique(x, false);
      return out;
    }
    if (tabId === 'upcoming') {
      for (const x of d.wishlistUpcoming || []) pushUnique(x, true);
      for (const x of d.featuredUpcoming || []) pushUnique(x, false);
      return out;
    }
    return out;
  }

  function sortStoreItems(items, sortId, tabId) {
    const list = Array.isArray(items) ? items.slice() : [];
    if (tabId === 'upcoming') {
      if (sortId === 'name') list.sort((a, b) => byName(a.name, b.name));
      return list;
    }
    if (sortId === 'price') {
      list.sort((a, b) => (Number(a.finalCents) || 9e9) - (Number(b.finalCents) || 9e9) || (Number(b.discountPct) || 0) - (Number(a.discountPct) || 0));
    } else if (sortId === 'name') {
      list.sort((a, b) => byName(a.name, b.name));
    } else {
      list.sort((a, b) => (Number(b.discountPct) || 0) - (Number(a.discountPct) || 0) || (Number(a.finalCents) || 9e9) - (Number(b.finalCents) || 9e9) || byName(a.name, b.name));
    }
    return list;
  }

  function indexLibrary(ctx) {
    const byId = new Map();
    const byTitle = new Map();
    for (const sh of (ctx && ctx.getShelves ? ctx.getShelves() : []) || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll) continue;
      for (const g of sh.games || []) {
        if (!g || !g.id || g.kind === 'random') continue;
        const entry = { game: g, shelf: g._realShelf || sh };
        if (!byId.has(g.id)) byId.set(g.id, entry);
        const tk = norm(g.title);
        if (tk && !byTitle.has(tk)) byTitle.set(tk, entry);
      }
    }
    return { byId, byTitle };
  }

  function matchLibraryByApp(item, libIdx) {
    if (!item || !libIdx) return null;
    if (item.appid) {
      const hit = libIdx.byId.get(`pc:steam-${item.appid}`) || libIdx.byId.get(`steam-${item.appid}`);
      if (hit) return hit;
    }
    if (item.name && libIdx.byTitle) {
      const tk = norm(item.name);
      if (tk && libIdx.byTitle.has(tk)) return libIdx.byTitle.get(tk);
    }
    return null;
  }

  let st = null;
  let layerEl = null;
  let layerMode = ''; // 'offer' | 'steamid' | 'filter'
  let layerOpener = null;
  let layerData = null;

  function isLayerOpen() {
    return !!(layerEl && layerEl.isConnected && !layerEl.hidden);
  }

  function isKeyboardOpen() {
    return isLayerOpen() && (layerMode === 'steamid' || layerMode === 'filter');
  }

  function acceptsKey(key) {
    if (!isKeyboardOpen()) return false;
    return layerMode === 'steamid' ? /^[0-9]$/.test(key) : /^[a-z0-9 ]$/i.test(key);
  }

  function sortLabel(id) {
    const hit = SORTS.find(s => s.id === id);
    return hit ? hit.label : t('Maior desconto');
  }

  function tabCounts(d) {
    return {
      deals: buildTabItems(d, 'deals').length,
      wishlist: buildTabItems(d, 'wishlist').length,
      featured: buildTabItems(d, 'featured').length,
      upcoming: buildTabItems(d, 'upcoming').length
    };
  }

  function filteredItems() {
    if (!st) return [];
    let list = buildTabItems(st.data, st.tab);
    const q = norm(st.query);
    if (q) list = list.filter(it => norm(it.name).includes(q));
    return sortStoreItems(list, st.sort, st.tab);
  }

  function splitFeaturedAndGrid(items, hasQuery) {
    const list = Array.isArray(items) ? items : [];
    // a grade leva todos (a lista de desejos chega a 240): acima de 120, só as linhas na tela existem (skill listas-grandes)
    if (hasQuery || !list.length) return { featured: [], grid: list.slice() };
    return { featured: list.slice(0, 3), grid: list.slice(3) };
  }

  function focusGridOrTop() {
    if (!st || !st.engine || !st.host) return;
    const t = st.host.querySelector('[data-fx-default]')
      || st.host.querySelector('.fks-card')
      || st.host.querySelector('.fks-empty [data-fx]')
      || st.host.querySelector(`[data-stab="${st.tab}"]`);
    if (t) st.engine.focus(t, 'restore');
  }

  function paint(focusId) {
    if (!st || !st.host) return;
    const d = st.data || {};
    const counts = tabCounts(d);
    const list = filteredItems();
    st.items = list;
    const split = splitFeaturedAndGrid(list, !!st.query);
    const topDeals = split.featured;
    const gridList = split.grid;
    const steamLogo = platLogoOf('steam');

    const tabsHtml = TABS.map(tb => `<button type="button" class="fkl-tab${st.tab === tb.id ? ' sel' : ''}" data-stab="${tb.id}" data-fx data-fx-tab data-fx-group="store-tabs" data-fx-id="stab-${tb.id}" data-fx-hints="ok:${t('Abrir aba')};ltrt:${t('Trocar aba')}">${ico(tb.icon)}<span>${esc(tb.label)}</span>${counts[tb.id] ? `<span class="fkl-tab-count">${counts[tb.id]}</span>` : ''}</button>`).join('');

    const actionsHtml = `<div class="fks-actions">
      <button type="button" class="fks-tool-btn${st.query ? ' is-active' : ''}" data-sact="filter" data-fx data-fx-group="store-tabs" data-fx-id="s-filter" data-fx-hints="ok:${t('Filtrar jogos')};ltrt:${t('Trocar aba')}">${ico('search') || ''}<span>${st.query ? t('Filtro: {q}', { q: esc(st.query) }) : t('Filtrar')}</span></button>
      ${st.tab !== 'upcoming' ? `<button type="button" class="fks-tool-btn" data-sact="sort" data-fx data-fx-group="store-tabs" data-fx-id="s-sort" data-fx-hints="ok:${t('Trocar ordem')};x:${t('Ordenar')}">${esc(sortLabel(st.sort))}</button>` : ''}
      <button type="button" class="fks-tool-btn" data-sact="steamid" data-fx data-fx-group="store-tabs" data-fx-id="s-steamid" data-fx-hints="ok:${t('Configurar Steam')}">${ico('user')}<span>${d.steamId ? esc(d.accountName || t('Steam conectada')) : t('Conectar Steam')}</span></button>
      <button type="button" class="fks-tool-btn" data-sact="refresh" data-fx data-fx-group="store-tabs" data-fx-id="s-refresh" data-fx-hints="ok:${t('Atualizar ofertas')}"${st.loading ? ' disabled' : ''}>${st.loading ? t('Atualizando…') : t('Atualizar')}</button>
    </div>`;

    const statusLine = st.statusMsg
      ? `<div class="fks-status" role="status"><span>${esc(st.statusMsg)}</span></div>`
      : (d.wishlistError && st.tab === 'wishlist'
        ? `<div class="fks-status"><span>${esc(t('Não foi possível ler a Lista de desejos ({erro}). Confira se o perfil Steam está público.', { erro: d.wishlistError }))}</span></div>`
        : '');

    let bodyHtml = '';
    if (!list.length) {
      if (st.loading) {
        bodyHtml = `<div class="fks-empty"><h2>${t('Carregando ofertas da Steam')}</h2><p>${t('Buscando preços em R$, promoções e lançamentos…')}</p></div>`;
      } else if (st.tab === 'wishlist' && !d.steamId) {
        const acts = `<div class="fks-empty-actions">
            <button type="button" class="fkc-btn fks-btn-primary" data-sact="autodetect" data-fx data-fx-group="content" data-fx-id="s-empty-detect" data-fx-default data-fx-hints="ok:${t('Detectar Steam')};back:${t('Início')}">${t('Detectar deste PC')}</button>
            <button type="button" class="fkc-btn" data-sact="steamid" data-fx data-fx-group="content" data-fx-id="s-empty-link" data-fx-hints="ok:${t('Digitar SteamID')};back:${t('Início')}">${t('Digitar SteamID64')}</button>
          </div>`;
        bodyHtml = emptyUi({ icon: 'heart', title: t('Conecte sua conta Steam para ver sua Lista de desejos'), text: t('Você pode detectar automaticamente a conta conectada neste PC ou digitar seu SteamID64 pelo controle.'), action: acts },
          `<div class="fks-empty"><h2>${t('Conecte sua conta Steam para ver sua Lista de desejos')}</h2>${acts}</div>`);
      } else {
        const act = st.query ? `<button type="button" class="fkc-btn fks-btn-primary" data-sact="clearfilter" data-fx data-fx-group="content" data-fx-id="s-empty-clear" data-fx-default data-fx-hints="ok:${t('Limpar filtro')};back:${t('Início')}">${t('Limpar filtro')}</button>` : `<button type="button" class="fkc-btn fks-btn-primary" data-sact="refresh" data-fx data-fx-group="content" data-fx-id="s-empty-ref" data-fx-default data-fx-hints="ok:${t('Atualizar')};back:${t('Início')}">${t('Atualizar ofertas')}</button>`;
        bodyHtml = emptyUi({ icon: 'store', title: t('Nenhum jogo encontrado nesta aba'), text: st.query ? t('Nenhum título corresponde ao filtro "{q}".', { q: st.query }) : t('Tente atualizar as ofertas ou conferir outra aba da Loja.'), action: act },
          `<div class="fks-empty"><h2>${t('Nenhum jogo encontrado nesta aba')}</h2>${act}</div>`);
      }
    } else {
      const featHtml = topDeals.length ? `<div class="fks-featured-row" role="list" aria-label="${t('Promoções principais')}">${topDeals.map((it, idx) => {
        const owned = !!matchLibraryByApp(it, st.libIdx);
        const featImg = safeImg(it.image);
        return `<button type="button" class="fks-feat-card" data-sidx="${idx}" data-fx data-fx-group="content" data-fx-id="sfeat-${it.appid}"${idx === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Ver oferta')};x:${t('Ordenar')};ltrt:${t('Aba')};back:${t('Início')}">
          <span class="fks-feat-media">
            ${featImg ? `<img src="${esc(featImg)}" alt="${esc(it.name)}" loading="eager" onerror="this.remove()">` : ico('store')}
            <span class="fks-feat-pills">
              ${st.tab === 'upcoming' ? '' : (steamLogo ? `<span class="fks-pill"><img class="fkc-plat-inline" src="${esc(steamLogo)}" alt="Steam"></span>` : '<span class="fks-pill">Steam</span>')}
              ${it.inWishlist ? `<span class="fks-pill is-sel">${ico('heart')}${t('Na sua lista')}</span>` : `<span class="fks-pill">${t('Destaque')}</span>`}
              ${owned ? `<span class="fks-pill">${ico('library')}${t('Na sua biblioteca')}</span>` : ''}
            </span>
          </span>
          <span class="fks-feat-body">
            <span class="fks-feat-title">${esc(it.name)}</span>
            <span class="fks-feat-price">
              ${it.isComingSoon
                ? `<span class="fks-card-rel">${ico('calendar')}${esc(it.releaseDateText || t('Em breve'))}</span><span class="fks-pill">${esc(it.releaseCountdown || t('Em breve'))}</span>`
                : `<span class="fks-feat-price-left">${it.discountPct > 0 ? `<span class="fks-off">-${Number(it.discountPct)}%</span>` : ''}${it.discountPct > 0 && it.originalPriceText ? `<span class="fks-price-old">${esc(it.originalPriceText)}</span>` : ''}</span><span class="fks-price-now">${esc(it.priceText || t('Ver na Steam'))}</span>`}
            </span>
          </span>
        </button>`;
      }).join('')}</div>` : '';

      const cardHtml = offset => {
        const it = gridList[offset];
        const idx = topDeals.length + offset;
        const imgUrl = safeImg(it.image);
        const owned = !!matchLibraryByApp(it, st.libIdx);
        const badges = [];
        if (it.inWishlist) badges.push(`<span class="fks-badge-dark">${ico('heart')}${t('Na lista')}</span>`);
        if (owned) badges.push(`<span class="fks-badge-dark">${ico('library')}${t('Na biblioteca')}</span>`);
        return `<button type="button" class="fks-card" data-sidx="${idx}" data-fx data-fx-group="content" data-fx-id="sitem-${it.appid}"${!topDeals.length && idx === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Ver oferta')};x:${t('Ordenar')};ltrt:${t('Aba')};back:${t('Início')}">
          <span class="fks-thumb">
            ${imgUrl ? `<img src="${esc(imgUrl)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ico('store')}
            ${badges.length ? `<span class="fks-thumb-badges">${badges.join('')}</span>` : ''}
          </span>
          <span class="fks-card-title">${esc(it.name)}</span>
          <span class="fks-card-foot">
            ${it.isComingSoon
              ? `<span class="fks-card-rel">${ico('calendar')}${esc(it.releaseDateText || t('Em breve'))}</span><span class="fks-badge-dark">${esc(it.releaseCountdown || t('Em breve'))}</span>`
              : `<span class="fks-card-prices">${it.discountPct > 0 ? `<span class="fks-off">-${Number(it.discountPct)}%</span>` : ''}${it.discountPct > 0 && it.originalPriceText ? `<span class="fks-price-old">${esc(it.originalPriceText)}</span>` : ''}</span><span class="fks-card-now">${esc(it.priceText || t('Ver na Steam'))}</span>`}
          </span>
        </button>`;
      };
      const VG = root.FORK_VGRID;
      st.svgNeed = !!VG && gridList.length >= VG.MIN;
      st.sCard = cardHtml;
      st.sCount = gridList.length;
      st.sBase = topDeals.length;
      const cardsHtml = st.svgNeed ? '' : gridList.map((_, offset) => cardHtml(offset)).join('');

      bodyHtml = `${featHtml}${gridList.length ? `<div class="fks-grid">${cardsHtml}</div>` : ''}`;
    }

    st.host.innerHTML = `<div class="fks">
      <div class="fks-top">
        <nav class="fkl-tabs fks-tabs" aria-label="${t('Abas da Loja')}">${tabsHtml}</nav>
        ${actionsHtml}
      </div>
      <div class="fks-scroll">${statusLine}${bodyHtml}</div>
    </div>`;

    st.host.querySelectorAll('[data-stab]').forEach(b => b.addEventListener('click', () => {
      st.tab = b.getAttribute('data-stab') || 'deals';
      paint(`stab-${st.tab}`);
    }));
    // um ouvinte só: com muitas ofertas os cartões entram e saem (console-vgrid.js)
    const fks = st.host.querySelector('.fks');
    if (fks) fks.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sidx]');
      const item = b && st && st.items[Number(b.getAttribute('data-sidx'))];
      if (item) openOfferModal(item, b);
    });
    if (st.svg) { st.svg.destroy(); st.svg = null; }
    const sgrid = st.host.querySelector('.fks-grid');
    if (sgrid && st.svgNeed) {
      // data-gv: a posição na grade (data-sidx soma os destaques de cima)
      st.svg = root.FORK_VGRID.attach({ grid: sgrid, scroller: st.host.querySelector('.fks-scroll'), count: st.sCount, attr: 'data-gv',
        tileHtml: i => st.sCard(i).replace('<button type="button" class="fks-card"', `<button type="button" class="fks-card" data-gv="${i}"`),
        focusedIndex: () => { const f = st.engine && st.engine.focused(); return f && f.hasAttribute('data-gv') ? Number(f.getAttribute('data-gv')) : -1; } });
    }
    st.host.querySelectorAll('[data-sact]').forEach(b => b.addEventListener('click', () => onToolAction(b.getAttribute('data-sact'), b)));

    if (focusId && st.engine) {
      const target = st.host.querySelector(`[data-fx-id="${focusId}"]`);
      if (target) st.engine.focus(target, 'restore');
      else focusGridOrTop();
    }
  }

  async function onToolAction(act, opener) {
    if (!st) return;
    if (act === 'refresh') { st.statusMsg = ''; loadStore(true); return; }
    if (act === 'sort') {
      const ids = SORTS.map(s => s.id);
      st.sort = ids[(ids.indexOf(st.sort) + 1) % ids.length];
      paint('s-sort');
      return;
    }
    if (act === 'clearfilter') { st.query = ''; paint(); focusGridOrTop(); return; }
    if (act === 'filter') { openPadModal('filter', opener); return; }
    if (act === 'steamid') { openPadModal('steamid', opener); return; }
    if (act === 'autodetect') {
      const api = forkApi();
      if (!api || !api.storeSetConfig) return;
      const res = await api.storeSetConfig({ autoDetect: true });
      if (res && res.config && res.config.detected && res.config.steamId) {
        st.statusMsg = t('Conta detectada: {conta}. Sincronizando…', { conta: res.config.accountName || res.config.steamId });
        loadStore(true);
      } else {
        st.statusMsg = t('Nenhuma conta Steam local encontrada. Digite o SteamID64 pelo botão ao lado.');
        paint();
      }
    }
  }

  function closeLayer() {
    if (!layerEl) return;
    const el = layerEl;
    const prev = layerOpener;
    const eng = st && st.engine;
    layerEl = null;
    layerMode = '';
    layerOpener = null;
    layerData = null;
    el.hidden = true;
    el.classList.remove('is-page');
    const view = el.querySelector('.fks-viewer');
    el.innerHTML = '';
    if (eng) {
      if (view) eng.popLayer(view);
      eng.popLayer(el);
      if (prev && prev.isConnected) eng.focus(prev, 'restore');
    }
  }

  function ensureLayerRoot() {
    if (!st || !st.host) return null;
    const shell = st.host.closest('.fkc');
    if (!shell) return null;
    let el = shell.querySelector('.fks-layer');
    if (!el) {
      el = document.createElement('div');
      el.className = 'fks-layer';
      el.hidden = true;
      shell.appendChild(el);
    }
    return el;
  }

  const ARROW = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const shotUrl = s => safeImg((s && (s.full || s.thumb)) || '');

  // Página do jogo na Loja (oferta ou lançamento), em tela cheia: a imagem escolhida é o fundo da página
  function paintOfferModal() {
    if (!isLayerOpen() || layerMode !== 'offer' || !layerData) return;
    const { item, detail, loading, shots, activeShot } = layerData;
    const matched = st ? matchLibraryByApp(item, st.libIdx) : null;
    const title = (detail && detail.name) || item.name || t('Oferta');
    const bgUrl = shotUrl(shots[activeShot]) || safeImg((detail && detail.headerImage) || item.image);
    const steamLogo = platLogoOf('steam');
    const soon = !!item.isComingSoon || !!(st && st.tab === 'upcoming');
    const disc = detail && detail.discountPct > 0 ? detail.discountPct : item.discountPct;
    const origPrice = (detail && detail.originalPriceText) || item.originalPriceText;
    const nowPrice = (detail && detail.priceText) || item.priceText || t('Ver na Steam');
    const desc = (detail && detail.shortDescription) || (loading ? t('Carregando sinopse e capturas da Steam…') : t('Abra na Steam para ver todos os detalhes desta página.'));
    const facts = [];
    if (detail && detail.developers && detail.developers.length) facts.push(t('Estúdio: {v}', { v: detail.developers.join(', ') }));
    if (detail && detail.genres && detail.genres.length) facts.push(t('Gêneros: {v}', { v: detail.genres.join(' · ') }));
    if (detail && detail.metacritic) facts.push(`Metacritic: ${detail.metacritic}`);
    const steamUrl = safeUrl(item.url) || (item.appid ? `https://store.steampowered.com/app/${item.appid}/` : '');
    const more = `${shots.length > 1 ? `lbrb:${t('Outra imagem')};` : ''}back:${t('Loja')}`;

    layerEl.innerHTML = `<div class="fks-page" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="fks-page-bg" aria-hidden="true">${bgUrl ? `<img src="${esc(bgUrl)}" alt="">` : ''}</div>
        <button type="button" class="fks-page-x" data-fks-close tabindex="-1" aria-label="${t('Voltar para a Loja')}">${ARROW('M6 6l12 12M18 6 6 18')}</button>
        <div class="fks-page-copy">
          <div class="fks-page-pills">
            ${soon ? '' : `<span class="fks-pill">${steamLogo ? `<img class="fkc-plat-inline" src="${esc(steamLogo)}" alt="${esc(t('Loja Steam'))}">` : esc(t('Loja Steam'))}</span>`}
            ${item.inWishlist ? `<span class="fks-pill is-sel">${ico('heart')}${t('Na lista de desejos')}</span>` : ''}
            ${matched ? `<span class="fks-pill">${ico('library')}${t('Na sua biblioteca')}</span>` : ''}
            ${detail && detail.controllerLabel ? `<span class="fks-pill">${ico('game')}${esc(detail.controllerLabel)}</span>` : ''}
          </div>
          <h2 class="fks-page-title">${esc(title)}</h2>
          <div class="fks-page-price">
            ${soon
              ? `${ico('calendar')}<span class="fks-price-now">${esc((detail && detail.releaseDateText) || item.releaseDateText || t('Em breve'))}</span>${item.releaseCountdown ? `<span class="fks-pill">${esc(item.releaseCountdown)}</span>` : ''}`
              : `${disc > 0 ? `<span class="fks-off">-${Number(disc)}%</span>` : ''}${disc > 0 && origPrice ? `<span class="fks-price-old">${esc(origPrice)}</span>` : ''}<span class="fks-price-now">${esc(nowPrice)}</span>`}
          </div>
          <p class="fks-page-desc">${esc(desc)}</p>
          ${facts.length ? `<div class="fks-page-facts">${facts.map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}
          <div class="fks-page-actions">
            ${steamUrl ? `<button type="button" class="fkc-btn fks-btn-primary" data-so="open" data-fx data-fx-group="store-offer" data-fx-id="so-open" data-fx-default data-fx-hints="ok:${t('Abrir na Steam')};${more}">${ico('external')}<span>${t('Abrir na Steam')}</span></button>` : ''}
            ${matched ? `<button type="button" class="fkc-btn" data-so="lib" data-fx data-fx-group="store-offer" data-fx-id="so-lib" data-fx-hints="ok:${t('Abrir na Biblioteca')};${more}">${ico('library')}<span>${t('Ver na Biblioteca')}</span></button>` : ''}
          </div>
        </div>
        ${shots.length ? `<div class="fks-page-shots">
          <span class="fks-page-count">${t('Imagem {n} de {total}', { n: activeShot + 1, total: shots.length })}</span>
          <div class="fks-page-strip">${shots.map((s, i) => `<button type="button" class="fks-shot-btn${i === activeShot ? ' sel' : ''}" data-sshot="${i}" data-fx data-fx-group="store-shots" data-fx-id="so-shot-${i}" aria-label="${t('Imagem {n} de {total}', { n: i + 1, total: shots.length })}" data-fx-hints="ok:${t('Tela cheia')};${more}"><img src="${esc(safeImg(s.thumb || s.full))}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>
        </div>` : ''}
      </div>`;

    layerEl.querySelectorAll('[data-fks-close]').forEach(b => b.addEventListener('click', closeLayer));
    layerEl.querySelectorAll('[data-sshot]').forEach(b => {
      const i = Number(b.getAttribute('data-sshot')) || 0;
      b.addEventListener('focus', () => showShot(i)); // andar pelas miniaturas já troca a imagem grande
      b.addEventListener('click', () => { showShot(i); openViewer(b); });
    });
    const openBtn = layerEl.querySelector('[data-so="open"]');
    if (openBtn && steamUrl) openBtn.addEventListener('click', () => {
      if (root.boxshelf && root.boxshelf.openExternal) root.boxshelf.openExternal(steamUrl);
    });
    const libBtn = layerEl.querySelector('[data-so="lib"]');
    if (libBtn && matched && st && st.ctx && st.ctx.openDetails) {
      libBtn.addEventListener('click', () => {
        const ctx = st.ctx;
        closeLayer();
        ctx.openDetails(matched.game, matched.shelf);
      });
    }
  }

  // Troca a imagem grande sem redesenhar a página (o foco e a rolagem das miniaturas ficam onde estão)
  function showShot(i) {
    if (!layerData || !layerEl || i === layerData.activeShot || !layerData.shots[i]) return;
    layerData.activeShot = i;
    const url = shotUrl(layerData.shots[i]);
    const n = t('Imagem {n} de {total}', { n: i + 1, total: layerData.shots.length });
    const bg = layerEl.querySelector('.fks-page-bg');
    if (bg && url) {
      const img = document.createElement('img');
      img.alt = '';
      img.onload = () => { if (layerData && layerData.activeShot === i && bg.isConnected) bg.replaceChildren(img); };
      img.src = url; // a anterior fica na tela até a nova chegar
    }
    const count = layerEl.querySelector('.fks-page-count');
    if (count) count.textContent = n;
    layerEl.querySelectorAll('[data-sshot]').forEach((b, k) => b.classList.toggle('sel', k === i));
    const view = layerEl.querySelector('.fks-viewer');
    if (view) {
      view.querySelector('.fkg-lb-img').src = url;
      view.querySelector('.fkg-lb-count').textContent = n;
    }
  }
  function stepShot(delta) {
    const n = layerData ? layerData.shots.length : 0;
    if (n < 2) return;
    showShot((layerData.activeShot + delta + n) % n);
    const b = layerEl.querySelector(`[data-sshot="${layerData.activeShot}"]`);
    if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // A na miniatura: só a imagem, com uma seta de cada lado (mesmo desenho das capturas do jogo)
  function openViewer() {
    if (!layerData || !st || !st.engine || layerEl.querySelector('.fks-viewer')) return;
    const { shots, activeShot } = layerData;
    const many = shots.length > 1;
    const v = document.createElement('div');
    v.className = 'fkg-lightbox fks-viewer';
    v.setAttribute('role', 'dialog');
    v.setAttribute('aria-modal', 'true');
    v.setAttribute('aria-label', t('Imagens do jogo'));
    v.setAttribute('data-fx-hints', `${many ? `lbrb:${t('Outra imagem')};` : ''}back:${t('Fechar')}`);
    v.innerHTML = `<div class="fkg-lb-backdrop"></div>
      <div class="fkg-lb-dialog">
        <header class="fkg-lb-head"><span class="fkg-lb-title">${esc((layerData.detail && layerData.detail.name) || layerData.item.name || '')}</span><span class="fkg-lb-count">${t('Imagem {n} de {total}', { n: activeShot + 1, total: shots.length })}</span></header>
        <div class="fkg-lb-main">
          ${many ? `<button type="button" class="fkg-lb-nav" data-v="-1" tabindex="-1" aria-label="${t('Anterior')}">${ARROW('m15 5-7 7 7 7')}</button>` : ''}
          <div class="fkg-lb-stage" tabindex="-1" data-fx data-fx-default data-fx-group="store-view" data-fx-id="sv-stage"><img class="fkg-lb-img" src="${esc(shotUrl(shots[activeShot]))}" alt=""></div>
          ${many ? `<button type="button" class="fkg-lb-nav" data-v="1" tabindex="-1" aria-label="${t('Próxima')}">${ARROW('m9 5 7 7-7 7')}</button>` : ''}
        </div>
      </div>`;
    const eng = st.engine;
    const close = () => {
      v.remove();
      eng.popLayer(v);
      const b = layerEl && layerData && layerEl.querySelector(`[data-sshot="${layerData.activeShot}"]`);
      if (b) eng.focus(b);
    };
    v.querySelector('.fkg-lb-backdrop').addEventListener('click', close);
    v.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => stepShot(Number(b.getAttribute('data-v')))));
    layerEl.appendChild(v);
    eng.pushLayer(v, act => {
      if (act === 'back') close();
      else if (act === 'left' || act === 'lb' || act === 'lt') stepShot(-1);
      else if (act === 'right' || act === 'rb' || act === 'rt') stepShot(1);
      return true;
    }, 'store-view');
    eng.focus(v.querySelector('.fkg-lb-stage'), 'restore');
  }

  function offerAction(act) {
    if (act === 'back') { closeLayer(); return true; }
    if (act === 'lb' || act === 'lt' || act === 'rb' || act === 'rt') {
      const f = st && st.engine.focused();
      stepShot(act[0] === 'r' ? 1 : -1);
      const b = f && f.hasAttribute('data-sshot') && layerEl.querySelector(`[data-sshot="${layerData.activeShot}"]`);
      if (b) st.engine.focus(b);
      return true;
    }
    return act === 'x' || act === 'y'; // atalhos da Loja de baixo não valem aqui
  }

  function openOfferModal(item, opener) {
    if (!st || !st.engine || !item) return;
    if (isLayerOpen()) closeLayer();
    const el = ensureLayerRoot();
    if (!el) return;
    layerEl = el;
    layerMode = 'offer';
    layerOpener = opener || st.engine.focused();
    const token = Symbol('offer');
    const pre = item.detail && typeof item.detail === 'object' ? item.detail : null;
    layerData = {
      token,
      item,
      detail: pre,
      loading: !pre,
      shots: pre && Array.isArray(pre.screenshots) ? pre.screenshots : [],
      activeShot: 0
    };
    el.hidden = false;
    paintOfferModal();
    el.classList.add('is-page');
    st.engine.pushLayer(el, offerAction, 'store-offer');
    const openDef = el.querySelector('[data-fx-default]');
    if (openDef) st.engine.focus(openDef, 'restore');

    const api = forkApi();
    if (!pre && api && api.storeDetail && item.appid) {
      api.storeDetail({ appid: item.appid }).then(res => {
        if (!isLayerOpen() || !layerData || layerData.token !== token) return;
        layerData.loading = false;
        if (res && res.ok && res.detail) {
          layerData.detail = res.detail;
          layerData.shots = Array.isArray(res.detail.screenshots) ? res.detail.screenshots : [];
        }
        const curId = st && st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-fx-id');
        paintOfferModal();
        const restore = curId ? el.querySelector(`[data-fx-id="${curId}"]`) : el.querySelector('[data-fx-default]');
        if (restore && st && st.engine) st.engine.focus(restore, 'restore');
      }).catch(() => {
        if (isLayerOpen() && layerData && layerData.token === token) { layerData.loading = false; paintOfferModal(); }
      });
    } else {
      layerData.loading = false;
      paintOfferModal();
    }
  }

  function paintPadModal() {
    if (!isLayerOpen() || !layerData || (layerMode !== 'steamid' && layerMode !== 'filter')) return;
    const isId = layerMode === 'steamid';
    const keysHtml = isId
      ? NUM_KEYS.map((ch, i) => `<button type="button" class="fkc-skey" data-pk="${ch}" data-fx data-fx-group="store-kb" data-fx-id="pk-${ch}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Digitar {ch}', { ch })};x:${t('Apagar')};back:${t('Cancelar')}">${ch}</button>`).join('')
      : ALPHA_ROWS.flat().map((ch, i) => `<button type="button" class="fkc-skey" data-pk="${ch}" data-fx data-fx-group="store-kb" data-fx-id="pk-${ch}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Digitar {ch}', { ch })};x:${t('Apagar')};y:${t('Espaço')};back:${t('Cancelar')}">${ch}</button>`).join('');

    const gridClass = isId ? 'fks-num-keys' : 'fkc-search-keys';
    const sub = isId
      ? t('Informe seu SteamID64 (17 dígitos; perfil e lista de desejos públicos) ou detecte a conta instalada neste PC.')
      : t('Digite pelo teclado na tela ou diretamente pelo teclado físico para filtrar os jogos desta aba.');

    layerEl.innerHTML = `<div class="fks-backdrop" data-fks-close></div>
      <div class="fks-pad-dialog" role="dialog" aria-modal="true" aria-label="${isId ? t('Vincular conta Steam') : t('Filtrar Loja')}">
        <div class="fks-pad-head">
          <h2>${isId ? t('Conta Steam') : t('Filtrar na Loja')}</h2>
        </div>
        <p class="fks-pad-sub">${sub}</p>
        <input type="text" class="fks-kb-input" value="${esc(layerData.value)}" placeholder="${isId ? t('Ex.: {id}', { id: '76561198000000000' }) : t('Nome do jogo…')}" autocomplete="off" spellcheck="false">
        <div class="${gridClass}" role="group" aria-label="${t('Teclado')}">${keysHtml}
          ${!isId ? `<button type="button" class="fkc-skey fkc-skey-wide" data-pk=" " data-fx data-fx-group="store-kb" data-fx-id="pk-space" data-fx-hints="ok:${t('Espaço')}">${t('Espaço')}</button>` : ''}
          <button type="button" class="fkc-skey${!isId ? ' fkc-skey-wide' : ''}" data-pk="BACK" data-fx data-fx-group="store-kb" data-fx-id="pk-back" data-fx-hints="ok:${t('Apagar')}">${t('Apagar')}</button>
          <button type="button" class="fkc-skey${!isId ? ' fkc-skey-wide' : ''}" data-pk="CLEAR" data-fx data-fx-group="store-kb" data-fx-id="pk-clear" data-fx-hints="ok:${t('Limpar')}">${t('Limpar')}</button>
        </div>
        <div class="fks-kb-actions">
          ${isId ? `<button type="button" class="fkc-btn" data-pact="detect" data-fx data-fx-group="store-kb" data-fx-id="pk-detect" data-fx-hints="ok:${t('Detectar deste PC')}">${t('Detectar deste PC')}</button>` : ''}
          ${isId && st && st.data && st.data.steamId ? `<button type="button" class="fkc-btn" data-pact="unlink" data-fx data-fx-group="store-kb" data-fx-id="pk-unlink" data-fx-hints="ok:${t('Desvincular')}">${t('Desvincular')}</button>` : ''}
          <button type="button" class="fkc-btn" data-fks-close data-fx data-fx-group="store-kb" data-fx-id="pk-cancel" data-fx-hints="ok:${t('Cancelar')};back:${t('Cancelar')}">${t('Cancelar')}</button>
          <button type="button" class="fkc-btn fks-btn-primary" data-pact="apply" data-fx data-fx-group="store-kb" data-fx-id="pk-apply" data-fx-hints="ok:${t('Confirmar')}">${isId ? t('Salvar e sincronizar') : t('Aplicar filtro')}</button>
        </div>
      </div>`;

    const inp = layerEl.querySelector('.fks-kb-input');
    if (inp) inp.addEventListener('input', () => {
      if (!layerData) return;
      layerData.value = isId ? inp.value.replace(/\D+/g, '').slice(0, 20) : inp.value.slice(0, 50);
      if (inp.value !== layerData.value) inp.value = layerData.value;
    });
    layerEl.querySelectorAll('[data-fks-close]').forEach(b => b.addEventListener('click', closeLayer));
    layerEl.querySelectorAll('[data-pk]').forEach(b => b.addEventListener('click', () => {
      const k = b.getAttribute('data-pk');
      if (k === 'BACK') backspace();
      else if (k === 'CLEAR') { layerData.value = ''; syncPadInput(); }
      else typeChar(k);
    }));
    layerEl.querySelectorAll('[data-pact]').forEach(b => b.addEventListener('click', () => commitPadAction(b.getAttribute('data-pact'))));
  }

  function syncPadInput() {
    if (!isKeyboardOpen() || !layerData) return;
    const inp = layerEl.querySelector('.fks-kb-input');
    if (inp && inp.value !== layerData.value) inp.value = layerData.value;
  }

  function typeChar(ch) {
    if (!isKeyboardOpen() || !layerData || ch == null) return false;
    const v = String(ch);
    if (layerMode === 'steamid') {
      if (!/^[0-9]$/.test(v)) return false;
      layerData.value = (layerData.value + v).slice(0, 20);
    } else {
      if (v === ' ' && (!layerData.value || layerData.value.endsWith(' '))) return true;
      layerData.value = (layerData.value + v).slice(0, 50);
    }
    syncPadInput();
    return true;
  }

  function backspace() {
    if (!isKeyboardOpen() || !layerData) return false;
    if (!layerData.value) return true;
    layerData.value = layerData.value.slice(0, -1);
    syncPadInput();
    return true;
  }

  async function commitPadAction(act) {
    if (!st || !layerData) return;
    if (layerMode === 'filter' && act === 'apply') {
      st.query = layerData.value.trim();
      closeLayer();
      paint();
      focusGridOrTop();
      return;
    }
    const api = forkApi();
    if (!api || !api.storeSetConfig) { closeLayer(); return; }
    if (act === 'apply') {
      const id = parseSteamIdInput(layerData.value);
      await api.storeSetConfig({ steamId: id });
      st.statusMsg = id ? t('SteamID salvo. Sincronizando Lista de desejos…') : t('Conta Steam desvinculada.');
      closeLayer();
      loadStore(true);
    } else if (act === 'detect') {
      const res = await api.storeSetConfig({ autoDetect: true });
      closeLayer();
      if (res && res.config && res.config.detected && res.config.steamId) {
        st.statusMsg = t('Conta detectada: {conta}. Sincronizando…', { conta: res.config.accountName || res.config.steamId });
        loadStore(true);
      } else {
        st.statusMsg = t('Nenhuma conta Steam local encontrada neste PC.');
        paint();
      }
    } else if (act === 'unlink') {
      await api.storeSetConfig({ steamId: '', accountName: '' });
      st.statusMsg = t('Conta Steam desvinculada.');
      closeLayer();
      loadStore(true);
    }
  }

  function openPadModal(mode, opener) {
    if (!st || !st.engine) return;
    if (isLayerOpen()) closeLayer();
    const el = ensureLayerRoot();
    if (!el) return;
    layerEl = el;
    layerMode = mode;
    layerOpener = opener || st.engine.focused();
    layerData = { value: mode === 'steamid' ? String((st.data && st.data.steamId) || '') : String(st.query || '') };
    el.hidden = false;
    paintPadModal();
    st.engine.pushLayer(el, act => {
      if (act === 'back') { closeLayer(); return true; }
      if (act === 'x') { backspace(); return true; }
      if (act === 'y' && mode === 'filter') { typeChar(' '); return true; }
      return false;
    }, `store-${mode}`);
    const def = el.querySelector('[data-fx-default]');
    if (def) st.engine.focus(def, 'restore');
  }

  async function loadStore(force) {
    if (!st) return;
    const api = forkApi();
    if (!api || !api.storeGet) { st.loading = false; paint(); return; }
    const token = st.token;
    st.loading = true;
    paint();
    try {
      const res = await api.storeGet({ force: !!force });
      if (!st || st.token !== token) return;
      if (res && res.ok) st.data = res;
      st.loading = false;
      paint();
      if (st.pendingItem && st.pendingItem.appid) {
        const hit = buildTabItems(st.data, st.tab).find(x => Number(x.appid) === Number(st.pendingItem.appid)) || st.pendingItem;
        st.pendingItem = null;
        openOfferModal(hit, st.host.querySelector(`[data-sidx="0"]`) || null);
      }
    } catch (e) {
      if (!st || st.token !== token) return;
      st.loading = false;
      st.statusMsg = t('Não foi possível atualizar a Loja: {erro}', { erro: (e && e.message) || e });
      paint();
    }
  }

  function mount(host, ctx, engine, req) {
    unmount();
    const validTab = req && req.tab && TABS.some(t => t.id === req.tab) ? req.tab : 'deals';
    st = {
      host, ctx, engine, token: Symbol('store'),
      libIdx: indexLibrary(ctx),
      tab: validTab, sort: 'discount', query: '',
      data: null, items: [], loading: true, statusMsg: '',
      pendingItem: (req && req.item) || null
    };
    paint();
    loadStore(false);
  }

  function unmount() {
    if (isLayerOpen()) closeLayer();
    if (!st) return;
    st.token = null;
    if (st.svg) st.svg.destroy();
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  function handleAction(act, engine) {
    if (!st) return false;
    if (engine) st.engine = engine;
    if (act === 'lt' || act === 'rt') {
      const ids = TABS.map(t => t.id);
      st.tab = ids[(ids.indexOf(st.tab) + (act === 'rt' ? 1 : -1) + ids.length) % ids.length];
      paint(`stab-${st.tab}`);
      return true;
    }
    if (act === 'x' && st.tab !== 'upcoming') {
      const ids = SORTS.map(s => s.id);
      const curId = st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-fx-id');
      st.sort = ids[(ids.indexOf(st.sort) + 1) % ids.length];
      paint(curId);
      return true;
    }
    if (act === 'back') return 'bar';
    const f = st.engine && st.engine.focused();
    if (act === 'ok') { if (f) f.click(); return true; }
    const moved = st.engine ? st.engine.handle(act) : false;
    if (st.svg) st.svg.sync();
    const now = st.engine && st.engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = {
    mount, unmount, handleAction, TABS, SORTS,
    buildTabItems, sortStoreItems, splitFeaturedAndGrid, matchLibraryByApp, parseSteamIdInput,
    isMounted: () => !!st,
    getTab: () => (st ? st.tab : 'deals'),
    isKeyboardOpen, acceptsKey, typeChar, backspace
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_STORE = api;
})(typeof window !== 'undefined' ? window : globalThis);
