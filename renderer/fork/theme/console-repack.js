'use strict';
// [FORK] Tema Console: aba privada Repacks na Biblioteca (docs/REPACKS-BIBLIOTECA-PLAN.md).
// Não registra keydown nem lê navigator.getGamepads: toda entrada vem do focus-engine.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // [FORK] idioma: util/i18n.js
  const loc = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const safeHttps = u => (/^https:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
  const safeImgUrl = u => (/^(?:https:|bsfile:)\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
  const coverCache = new Map();
  const coverQueue = [];
  let coverActive = 0;
  function requestLocalCover(url, cb) {
    const clean = safeHttps(url);
    if (!clean) return;
    if (coverCache.has(clean)) {
      const hit = coverCache.get(clean);
      if (hit) cb(hit);
      return;
    }
    const api = forkApi();
    if (!api || !api.repackCover) return;
    coverQueue.push({ url: clean, cb });
    drainCoverQueue();
  }
  function drainCoverQueue() {
    const api = forkApi();
    if (!api || !api.repackCover) return;
    while (coverActive < 4 && coverQueue.length) {
      const job = coverQueue.shift();
      if (coverCache.has(job.url)) {
        const hit = coverCache.get(job.url);
        if (hit) job.cb(hit);
        continue;
      }
      coverActive++;
      api.repackCover(job.url).then(res => {
        const loc = res && res.ok && safeImgUrl(res.localUrl) ? res.localUrl : '';
        coverCache.set(job.url, loc);
        if (loc) job.cb(loc);
      }).catch(err => {
        coverCache.set(job.url, '');
        console.warn('[fork:console-repack] capa:', err && err.message);
      }).finally(() => {
        coverActive--;
        drainCoverQueue();
      });
    }
  }
  function hydrateThumb(card) {
    if (!card || !card.isConnected) return;
    const thumb = card.querySelector('.fkr-thumb[data-rpcov]');
    if (!thumb || thumb.querySelector('img')) return;
    const url = thumb.getAttribute('data-rpcov');
    if (!url) return;
    requestLocalCover(url, localUrl => {
      if (!thumb.isConnected || thumb.querySelector('img')) return;
      const ph = thumb.querySelector('.fkr-ph');
      if (ph) ph.remove();
      thumb.insertAdjacentHTML('afterbegin', `<img src="${esc(localUrl)}" alt="" decoding="async" onerror="this.remove()">`);
    });
  }
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  const SORTS = [
    { id: 'editorial', label: t('Ordem do site') },
    { id: 'date', label: t('Mais recentes') },
    { id: 'size', label: t('Menor tamanho') },
    { id: 'name', label: t('Nome (A–Z)') }
  ];
  const ALPHA_ROWS = [
    ['A', 'B', 'C', 'D', 'E', 'F'], ['G', 'H', 'I', 'J', 'K', 'L'],
    ['M', 'N', 'O', 'P', 'Q', 'R'], ['S', 'T', 'U', 'V', 'W', 'X'],
    ['Y', 'Z', '0', '1', '2', '3'], ['4', '5', '6', '7', '8', '9']
  ];

  // ---- Partes puras (testadas em tests/fork/repacks-biblioteca.test.js) ----
  function normalizeTitleKey(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' e ')
      .replace(/[^a-z0-9]+/g, '');
  }

  function cleanRepackTitle(s) {
    return String(s || '')
      .replace(/\s*[–—|].*$/, '')
      .replace(/\s*\+\s*(?:all\s*dlcs?|dlcs?|bonus|ost|multi\d+).*$/i, '')
      .replace(/\s*[-_. ]+(?:v\d+(?:\.\d+)*|build\s*\d+|p2p|rune|tenoke|flt|codex|skidrow|elamigos|fitgirl|dodi).*$/i, '')
      .trim();
  }

  function indexLibraryTitles(platforms) {
    const set = new Set();
    for (const p of platforms || []) {
      if (!p || p.id === 'home' || p.id === 'all' || p.isVirtualAll) continue;
      for (const g of p.games || []) {
        if (!g || !g.title || g.kind === 'random') continue;
        const k1 = normalizeTitleKey(g.title);
        if (k1) set.add(k1);
        const k2 = normalizeTitleKey(cleanRepackTitle(g.title));
        if (k2) set.add(k2);
      }
    }
    return set;
  }

  function matchLibraryTitle(title, libSet) {
    if (!title || !libSet || !libSet.size) return false;
    const k1 = normalizeTitleKey(title);
    if (k1 && libSet.has(k1)) return true;
    const k2 = normalizeTitleKey(cleanRepackTitle(title));
    return !!(k2 && libSet.has(k2));
  }

  function filterAndSortRepacks(items, opts = {}) {
    const source = opts.source || 'all';
    const onlyTorrent = !!opts.onlyTorrent;
    const query = String(opts.query || '').trim().toLowerCase();
    const sort = opts.sort || 'editorial';

    let list = (Array.isArray(items) ? items : []).filter(x => x && x.kind !== 'digest' && x.kind !== 'upcoming');
    if (source !== 'all') list = list.filter(x => x.source === source);
    if (onlyTorrent) list = list.filter(x => Boolean(x.magnet || x.source === 'fitgirl'));
    if (query) {
      list = list.filter(x =>
        String(x.title || '').toLowerCase().includes(query) ||
        String(x.genres || '').toLowerCase().includes(query) ||
        String(x.companies || '').toLowerCase().includes(query)
      );
    }
    if (sort === 'date') {
      list = list.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    } else if (sort === 'size') {
      list = list.slice().sort((a, b) => (Number(a.repackBytes) || 9e15) - (Number(b.repackBytes) || 9e15));
    } else if (sort === 'name') {
      list = list.slice().sort((a, b) => byName(a.title, b.title));
    }
    return list;
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleDateString(loc(), { day: '2-digit', month: 'short', year: 'numeric' }); }
    catch { return ''; }
  }

  // ---- Estado ----
  let st = null;
  let layerEl = null;
  let layerMode = ''; // 'detail' | 'filter' | 'qbt'
  let layerOpener = null;
  let layerData = null;

  function setup(opts) {
    st = {
      host: opts.host,
      ctx: opts.ctx,
      engine: opts.engine,
      platforms: opts.platforms || [],
      libTitles: null,
      onRender: opts.onRender || (() => {}),
      source: 'all',
      onlyTorrent: false,
      query: '',
      sort: 'editorial',
      data: null,
      loading: false,
      loadingMore: false,
      statusMsg: '',
      moreMsg: '', // resposta do Carregar mais, ao lado do botão: no topo ninguém veria
      items: [],
      vg: null,
      token: {}
    };
  }

  function getLibTitles() {
    if (!st) return null;
    if (!st.libTitles) st.libTitles = indexLibraryTitles(st.platforms || []);
    return st.libTitles;
  }

  function unmount() {
    closeLayer(true);
    if (st && st.vg) { st.vg.destroy(); st.vg = null; }
    if (st && st.covIo) { st.covIo.disconnect(); st.covIo = null; }
    if (st) st.token = null;
    st = null;
  }

  function isLayerOpen() {
    return !!(layerEl && layerEl.isConnected && !layerEl.hidden);
  }

  function notifyRender(focusId) {
    if (!st) return;
    st.onRender();
    if (focusId && st.engine && st.host) {
      const target = st.host.querySelector(`[data-fx-id="${focusId}"]`);
      if (target) st.engine.focus(target, 'restore');
    }
  }

  async function ensureLoaded(force = false) {
    const api = forkApi();
    if (!st || !api || !api.repackFeed) return;
    if (st.loading) return;
    if (!force && st.data) return;
    const token = st.token;
    st.loading = true;
    if (force) st.statusMsg = '';
    notifyRender();
    try {
      const res = await api.repackFeed({ source: 'all', force });
      if (!st || st.token !== token) return;
      if (res && res.ok) st.data = res;
    } catch (err) {
      if (!st || st.token !== token) return;
      st.statusMsg = err && err.message ? err.message : t('Não foi possível carregar os lançamentos.');
    }
    if (!st || st.token !== token) return;
    st.loading = false;
    notifyRender();
  }

  // redesenha sem sair do lugar: a grade nova começa do topo e o foco ficaria fora da tela
  function renderNoLugar(focusId) {
    const antes = st.host && st.host.querySelector('.fkl');
    const topo = antes ? antes.scrollTop : 0;
    notifyRender(focusId);
    const sc = st.host && st.host.querySelector('.fkl');
    if (sc && topo) { sc.scrollTop = topo; if (st.vg) st.vg.sync(); }
  }

  function focarCartao(i) {
    if (i < 0 || !st.engine || !st.host) return;
    const card = st.vg ? st.vg.tile(i) : st.host.querySelector(`.fkr-card[data-rpidx="${i}"]`);
    if (card) st.engine.focus(card);
  }

  async function loadMore() {
    const api = forkApi();
    if (!st || !api || !api.repackLoadMore || st.loadingMore) return;
    const token = st.token;
    const jaTinha = new Set(st.items.map(it => it.id));
    st.loadingMore = true;
    st.moreMsg = '';
    renderNoLugar('rp-more');
    try {
      const res = await api.repackLoadMore({ source: st.source });
      if (!st || st.token !== token) return;
      if (res && res.ok) {
        st.data = res;
        st.moreMsg = res.addedCount > 0
          ? t({ one: '+1 lançamento carregado.', other: '+{n} lançamentos carregados.' }, { n: res.addedCount })
          : t('Nenhum título inédito adicional nas páginas seguintes.');
      }
    } catch (err) {
      if (!st || st.token !== token) return;
      st.moreMsg = err && err.message ? err.message : t('Falha ao carregar mais lançamentos.');
    }
    if (!st || st.token !== token) return;
    st.loadingMore = false;
    // no botão, o foco vai para o primeiro lançamento que chegou (o botão desceu junto com a lista);
    // quem já tinha saído dele enquanto carregava continua no mesmo cartão, que a grade nova pode não ter desenhado ainda
    const f = st.engine && st.engine.focused();
    const id = f ? f.getAttribute('data-fx-id') : 'rp-more';
    renderNoLugar(id === 'rp-more' ? id : null);
    focarCartao(st.items.findIndex(it => (id === 'rp-more' ? !jaTinha.has(it.id) : `rp-${it.id}` === id)));
  }

  function renderHtml(tabsBar) {
    if (!st) return tabsBar;
    const rd = st.data || { items: [], counts: { all: 0, fitgirl: 0, skidrow: 0 }, errors: {}, config: {} };
    const cfg = rd.config || {};
    const list = filterAndSortRepacks(rd.items, {
      source: st.source,
      onlyTorrent: st.onlyTorrent,
      query: st.query,
      sort: st.sort
    });
    st.items = list;
    const sortObj = SORTS.find(s => s.id === st.sort) || SORTS[0];
    const counts = rd.counts || { all: 0, fitgirl: 0, skidrow: 0 };

    const toolbar = `<div class="fkr-toolbar" role="toolbar" aria-label="${esc(t('Filtros de Repacks'))}">
      <div class="fkr-sources">
        ${[['all', t('Todos ({n})', { n: counts.all || 0 })], ['fitgirl', `FitGirl (${counts.fitgirl || 0})`], ['skidrow', `SkidRow (${counts.skidrow || 0})`]].map(([id, lbl]) =>
          `<button type="button" class="fkc-btn fkr-pill${st.source === id ? ' is-sel' : ''}" data-rpsrc="${id}" data-fx data-fx-group="content" data-fx-id="rp-src-${id}" data-fx-hints="ok:${t('Filtrar fonte')};x:${t('Ordenar')};ltrt:${t('Aba')};back:${t('Início')}">${esc(lbl)}</button>`
        ).join('')}
        <button type="button" class="fkc-btn fkr-pill${st.onlyTorrent ? ' is-sel' : ''}" data-rpact="torrent" data-fx data-fx-group="content" data-fx-id="rp-tor" data-fx-hints="ok:${t('Alternar Torrent')};x:${t('Ordenar')};ltrt:${t('Aba')};back:${t('Início')}">${t('Só Torrent')}</button>
      </div>
      <div class="fkr-tools">
        <button type="button" class="fkc-btn${st.query ? ' is-sel' : ''}" data-rpact="filter" data-fx data-fx-group="content" data-fx-id="rp-filter" data-fx-hints="ok:${t('Buscar')};ltrt:${t('Aba')};back:${t('Início')}">${ico('search')}<span>${st.query ? esc(t('Filtro: {busca}', { busca: st.query })) : t('Buscar')}</span></button>
        <button type="button" class="fkc-btn" data-rpact="sort" data-fx data-fx-group="content" data-fx-id="rp-sort" data-fx-hints="ok:${t('Trocar ordem')};x:${t('Ordenar')};ltrt:${t('Aba')};back:${t('Início')}">${esc(t('Ordem: {ordem}', { ordem: sortObj.label }))}</button>
        <button type="button" class="fkc-btn" data-rpact="qbt" data-fx data-fx-group="content" data-fx-id="rp-qbt" data-fx-hints="ok:${t('Configurar qBittorrent')};ltrt:${t('Aba')};back:${t('Início')}">qBittorrent${cfg.qbtEnabled ? ` · ${t('Ativo')}` : ''}</button>
        <button type="button" class="fkc-btn" data-rpact="refresh" data-fx data-fx-group="content" data-fx-id="rp-refresh"${st.loading ? ' disabled' : ''} data-fx-hints="ok:${t('Atualizar feed')};ltrt:${t('Aba')};back:${t('Início')}">${st.loading ? t('Atualizando…') : t('Atualizar')}</button>
      </div>
    </div>`;

    const statusHtml = st.statusMsg ? `<p class="fkr-status" role="status">${esc(st.statusMsg)}</p>` : '';

    const tileHtml = i => {
      const it = list[i];
      const isFg = it.source === 'fitgirl';
      const inLib = matchLibraryTitle(it.title, getLibTitles());
      const dt = fmtDateShort(it.date);
      const cov = safeHttps(it.cover);
      const cached = cov ? (coverCache.get(cov) || '') : '';
      return `<button type="button" class="fkr-card" data-rpidx="${i}" data-fx data-fx-group="content" data-fx-id="rp-${esc(it.id)}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Ver detalhes')};x:${t('Ordenar')};ltrt:${t('Aba')};back:${t('Início')}">
        <span class="fkr-thumb"${cov && !cached ? ` data-rpcov="${esc(cov)}"` : ''}>
          ${cached ? `<img src="${esc(cached)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : `<span class="fkr-ph">${isFg ? 'FitGirl' : 'SkidRow'}</span>`}
          <span class="fkr-badges">
            <span class="fkr-badge ${isFg ? 'is-fg' : 'is-sr'}">${isFg ? 'FitGirl' : 'SkidRow'}</span>
            ${it.magnet ? '<span class="fkr-badge is-mag">Magnet</span>' : ''}
            ${inLib ? `<span class="fkr-badge is-lib">${t('Na biblioteca')}</span>` : ''}
          </span>
        </span>
        <span class="fkr-title">${esc(it.title)}</span>
        <span class="fkr-meta"><span>${esc(it.repackSize || (isFg ? 'Repack' : 'Release'))}</span><span>${esc(dt)}</span></span>
      </button>`;
    };
    st.tileHtml = tileHtml;

    let bodyHtml = '';
    if (!list.length) {
      const act = st.query
        ? `<button type="button" class="fkc-btn" data-rpact="clearfilter" data-fx data-fx-group="content" data-fx-id="rp-clear" data-fx-default data-fx-hints="ok:${t('Limpar busca')};back:${t('Início')}">${t('Limpar busca')}</button>`
        : `<button type="button" class="fkc-btn" data-rpact="refresh" data-fx data-fx-group="content" data-fx-id="rp-empty-ref" data-fx-default data-fx-hints="ok:${t('Atualizar')};back:${t('Início')}">${st.loading ? t('Carregando…') : t('Atualizar lançamentos')}</button>`;
      bodyHtml = emptyUi({
        icon: 'download',
        title: st.loading ? t('Buscando lançamentos…') : t('Nenhum lançamento encontrado'),
        text: st.loading ? t('Consultando FitGirl Repacks e SkidRow Reloaded.') : t('Tente limpar a busca ou atualizar o feed.'),
        action: act
      }, `<p class="fkl-lead">${t('Nenhum lançamento encontrado.')}</p>${act}`);
    } else {
      const VG = root.FORK_VGRID;
      st.vgNeed = !!VG && list.length >= VG.MIN;
      const cardsHtml = st.vgNeed ? '' : list.map((_, i) => tileHtml(i)).join('');
      bodyHtml = `<div class="fkr-grid" role="list" aria-label="${esc(t('Lançamentos Repacks'))}">${cardsHtml}</div>
        <div class="fkr-more">${st.moreMsg ? `<p class="fkr-status" role="status">${esc(st.moreMsg)}</p>` : ''}<button type="button" class="fkc-btn" data-rpact="loadMore" data-fx data-fx-group="content" data-fx-id="rp-more"${st.loadingMore ? ' disabled' : ''} data-fx-hints="ok:${t('Carregar mais páginas')};back:${t('Início')}">${st.loadingMore ? t('Carregando…') : t('Carregar mais lançamentos')}</button></div>`;
    }

    return `${tabsBar}<div class="fkr-wrap">${toolbar}${statusHtml}${bodyHtml}</div>`;
  }

  function bind(wrap) {
    if (!st || !wrap) return;
    if (st.vg) { st.vg.destroy(); st.vg = null; }
    if (st.covIo) { st.covIo.disconnect(); st.covIo = null; }

    wrap.querySelectorAll('[data-rpsrc]').forEach(b => b.addEventListener('click', () => {
      st.source = b.getAttribute('data-rpsrc') || 'all';
      notifyRender(`rp-src-${st.source}`);
    }));

    wrap.querySelectorAll('[data-rpact]').forEach(b => b.addEventListener('click', () => {
      onToolAction(b.getAttribute('data-rpact'), b);
    }));

    const grid = wrap.querySelector('.fkr-grid');
    if (grid) {
      grid.addEventListener('click', ev => {
        const b = ev.target.closest('[data-rpidx]');
        if (!b || !st) return;
        const item = st.items[Number(b.getAttribute('data-rpidx'))];
        if (item) openDetailModal(item, b);
      });
      if (st.vgNeed && root.FORK_VGRID) {
        st.vg = root.FORK_VGRID.attach({
          grid,
          scroller: st.host.querySelector('.fkl'),
          count: st.items.length,
          attr: 'data-rpv',
          tileHtml: i => st.tileHtml(i).replace('<button type="button" class="fkr-card"', `<button type="button" class="fkr-card" data-rpv="${i}"`),
          onTiles: els => els.forEach(hydrateThumb),
          focusedIndex: () => {
            const f = st.engine && st.engine.focused();
            return f && f.hasAttribute('data-rpv') ? Number(f.getAttribute('data-rpv')) : -1;
          }
        });
      } else {
        const cards = [...grid.querySelectorAll('.fkr-card')];
        if (typeof IntersectionObserver !== 'undefined') {
          st.covIo = new IntersectionObserver(entries => entries.forEach(e => {
            if (e.isIntersecting) { hydrateThumb(e.target); st.covIo && st.covIo.unobserve(e.target); }
          }), { root: st.host.querySelector('.fkl'), rootMargin: '320px' });
          cards.forEach(c => st.covIo.observe(c));
        } else {
          cards.forEach(hydrateThumb);
        }
      }
    }

    if (!st.data && !st.loading) ensureLoaded(false);
  }

  function cycleSort(keepFocus) {
    if (!st) return;
    const ids = SORTS.map(s => s.id);
    st.sort = ids[(ids.indexOf(st.sort) + 1) % ids.length];
    notifyRender(keepFocus ? 'rp-sort' : null);
    if (!keepFocus && st.engine) st.engine.enterGroup('content');
  }

  function onToolAction(act, opener) {
    if (!st) return;
    if (act === 'torrent') { st.onlyTorrent = !st.onlyTorrent; notifyRender('rp-tor'); return; }
    if (act === 'sort') { cycleSort(true); return; }
    if (act === 'refresh') { ensureLoaded(true); return; }
    if (act === 'loadMore') { loadMore(); return; }
    if (act === 'clearfilter') { st.query = ''; notifyRender(); return; }
    if (act === 'filter') { openFilterModal(opener); return; }
    if (act === 'qbt') { openQbtModal(opener); }
  }

  // ---- Modais sobrepostos (focus-engine pushLayer) ----
  function ensureLayerRoot() {
    if (!st || !st.host) return null;
    const shell = st.host.closest('.fkc');
    if (!shell) return null;
    let el = shell.querySelector('.fkr-layer');
    if (!el) {
      el = root.document.createElement('div');
      el.className = 'fkr-layer';
      el.hidden = true;
      shell.appendChild(el);
    }
    return el;
  }

  function closeLayer(silent) {
    if (!layerEl) return;
    const el = layerEl;
    const prev = layerOpener;
    const eng = st && st.engine;
    layerEl = null;
    layerMode = '';
    layerOpener = null;
    layerData = null;
    el.hidden = true;
    el.innerHTML = '';
    if (eng) {
      eng.popLayer(el);
      if (prev && prev.isConnected) eng.focus(prev, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function paintDetailModal() {
    if (!isLayerOpen() || layerMode !== 'detail' || !layerData) return;
    const { item, loading, downloading, feedback, activeShot } = layerData;
    const isFg = item.source === 'fitgirl';
    const inLib = st && matchLibraryTitle(item.title, getLibTitles());
    const shots = Array.isArray(item.screenshots) ? item.screenshots.map(safeHttps).filter(Boolean) : [];
    const stageRaw = shots[activeShot] || safeHttps(item.cover);
    const stageImg = stageRaw ? (coverCache.get(stageRaw) || '') : '';
    if (stageRaw && !coverCache.has(stageRaw)) {
      requestLocalCover(stageRaw, () => { if (isLayerOpen() && layerMode === 'detail') paintDetailModal(); });
    }
    shots.slice(0, 6).forEach(s => {
      if (!coverCache.has(s)) requestLocalCover(s, () => { if (isLayerOpen() && layerMode === 'detail') paintDetailModal(); });
    });
    const extUrl = safeHttps(item.url);
    const facts = [];
    if (item.repackSize) facts.push(t('Repack: {v}', { v: item.repackSize }));
    if (item.originalSize) facts.push(t('Original: {v}', { v: item.originalSize }));
    if (item.genres) facts.push(t('Gêneros: {v}', { v: item.genres }));
    if (item.companies) facts.push(t('Estúdio: {v}', { v: item.companies }));
    if (item.languages) facts.push(t('Idiomas: {v}', { v: item.languages }));

    layerEl.innerHTML = `<div class="fkr-backdrop" data-fkr-close></div>
      <div class="fkr-dialog" role="dialog" aria-modal="true" aria-label="${esc(item.title)}">
        <div class="fkr-dialog-media">
          <div class="fkr-dialog-stage">${stageImg ? `<img src="${esc(stageImg)}" alt="${esc(item.title)}">` : ico('download')}</div>
          ${shots.length > 1 ? `<div class="fkr-dialog-shots">${shots.slice(0, 6).map((s, i) => { const loc = coverCache.get(s) || ''; return `<button type="button" class="fkr-shot${i === activeShot ? ' is-sel' : ''}" data-rshot="${i}" data-fx data-fx-group="rp-detail" data-fx-id="rd-shot-${i}" data-fx-hints="ok:${t('Ver captura')};back:${t('Fechar')}">${loc ? `<img src="${esc(loc)}" alt="" loading="lazy">` : ''}</button>`; }).join('')}</div>` : ''}
        </div>
        <div class="fkr-dialog-copy">
          <div class="fkr-dialog-pills">
            <span class="fkr-badge ${isFg ? 'is-fg' : 'is-sr'}">${isFg ? 'FitGirl Repacks' : 'SkidRow Reloaded'}</span>
            ${item.date ? `<span class="fkr-badge">${esc(fmtDateShort(item.date))}</span>` : ''}
            ${inLib ? `<span class="fkr-badge is-lib">${t('Na biblioteca')}</span>` : ''}
          </div>
          <h2 class="fkr-dialog-title">${esc(item.title)}</h2>
          ${facts.length ? `<p class="fkr-dialog-facts">${esc(facts.join(' · '))}</p>` : ''}
          <p class="fkr-dialog-desc">${esc(item.summary || (loading ? t('Carregando detalhes e capturas da página…') : t('Sem descrição resumida disponível.')))}</p>
          ${feedback ? `<p class="fkr-dialog-feedback" role="status">${esc(feedback)}</p>` : ''}
          <div class="fkr-dialog-actions">
            ${item.magnet ? `<button type="button" class="fkc-btn fkr-btn-primary" data-rpd="magnet"${downloading ? ' disabled' : ''} data-fx data-fx-group="rp-detail" data-fx-id="rd-mag" data-fx-default data-fx-hints="ok:${t('Enviar torrent')};back:${t('Fechar')}">${ico('download')}<span>${downloading ? t('Enviando…') : t('Baixar (Torrent / qBt)')}</span></button>` : ''}
            ${extUrl ? `<button type="button" class="fkc-btn" data-rpd="web" data-fx data-fx-group="rp-detail" data-fx-id="rd-web"${!item.magnet ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Abrir página')};back:${t('Fechar')}">${ico('external')}<span>${t('Abrir página')}</span></button>` : ''}
            <button type="button" class="fkc-btn" data-fkr-close data-fx data-fx-group="rp-detail" data-fx-id="rd-close" data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${t('Fechar')}</button>
          </div>
        </div>
      </div>`;

    layerEl.querySelectorAll('[data-fkr-close]').forEach(b => b.addEventListener('click', () => closeLayer()));
    layerEl.querySelectorAll('[data-rshot]').forEach(b => b.addEventListener('click', () => {
      if (!layerData) return;
      layerData.activeShot = Number(b.getAttribute('data-rshot')) || 0;
      paintDetailModal();
      const target = layerEl && layerEl.querySelector(`[data-fx-id="rd-shot-${layerData.activeShot}"]`);
      if (target && st && st.engine) st.engine.focus(target, 'restore');
    }));
    const magBtn = layerEl.querySelector('[data-rpd="magnet"]');
    if (magBtn) {
      magBtn.addEventListener('click', async () => {
        const api = forkApi();
        if (!api || !api.repackMagnet || !layerData || layerData.downloading) return;
        layerData.downloading = true;
        layerData.feedback = t('Enviando magnet…');
        paintDetailModal();
        try {
          const res = await api.repackMagnet({ magnet: layerData.item.magnet });
          if (layerData) layerData.feedback = (res && res.message) || t('Download iniciado!');
        } catch (err) {
          if (layerData) layerData.feedback = err && err.message ? err.message : t('Erro ao iniciar download.');
        }
        if (layerData) {
          layerData.downloading = false;
          paintDetailModal();
          const f = layerEl && layerEl.querySelector('[data-rpd="magnet"]');
          if (f && st && st.engine) st.engine.focus(f, 'restore');
        }
      });
    }
    const webBtn = layerEl.querySelector('[data-rpd="web"]');
    if (webBtn && extUrl) {
      webBtn.addEventListener('click', () => {
        if (root.boxshelf && root.boxshelf.openExternal) root.boxshelf.openExternal(extUrl);
      });
    }
    const def = layerEl.querySelector('[data-fx-default]') || layerEl.querySelector('[data-fkr-close]');
    if (def && st && st.engine) st.engine.focus(def, 'restore');
  }

  function openDetailModal(item, opener) {
    if (!st || !st.engine || !item) return;
    if (isLayerOpen()) closeLayer(true);
    const el = ensureLayerRoot();
    if (!el) return;
    layerEl = el;
    layerMode = 'detail';
    layerOpener = opener || st.engine.focused();
    layerData = { item: { ...item }, loading: true, downloading: false, feedback: '', activeShot: 0 };
    el.hidden = false;
    paintDetailModal();
    st.engine.pushLayer(el, act => {
      if (act === 'back') { closeLayer(); return true; }
      return false;
    }, 'repack-detail');

    const api = forkApi();
    if (api && api.repackDetail) {
      api.repackDetail({ id: item.id, url: item.url, source: item.source }).then(res => {
        if (!isLayerOpen() || layerMode !== 'detail' || !layerData || layerData.item.id !== item.id) return;
        layerData.loading = false;
        if (res && res.ok && res.item) {
          layerData.item = res.item;
          if (st && st.data && Array.isArray(st.data.items)) {
            st.data.items = st.data.items.map(it => (it.id === res.item.id ? res.item : it));
          }
        }
        paintDetailModal();
      }).catch(() => {
        if (!isLayerOpen() || layerMode !== 'detail' || !layerData) return;
        layerData.loading = false;
        paintDetailModal();
      });
    }
  }

  function paintFilterModal() {
    if (!isLayerOpen() || layerMode !== 'filter' || !layerData) return;
    const keysHtml = ALPHA_ROWS.flat().map((ch, i) =>
      `<button type="button" class="fkc-skey" data-rpk="${ch}" data-fx data-fx-group="rp-kb" data-fx-id="rpk-${ch}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Digitar {tecla}', { tecla: ch })};x:${t('Apagar')};y:${t('Espaço')};back:${t('Cancelar')}">${ch}</button>`
    ).join('');
    layerEl.innerHTML = `<div class="fkr-backdrop" data-fkr-close></div>
      <div class="fkr-kb-dialog" role="dialog" aria-modal="true" aria-label="${esc(t('Buscar em Repacks'))}">
        <h2 class="fkr-dialog-title">${t('Buscar em Repacks')}</h2>
        <input type="text" class="fkr-input" value="${esc(layerData.value)}" placeholder="${esc(t('Nome do jogo, gênero ou estúdio…'))}" autocomplete="off" spellcheck="false">
        <div class="fkc-search-keys" role="group" aria-label="${esc(t('Teclado'))}">${keysHtml}
          <button type="button" class="fkc-skey fkc-skey-wide" data-rpk=" " data-fx data-fx-group="rp-kb" data-fx-id="rpk-space" data-fx-hints="ok:${t('Espaço')}">${t('Espaço')}</button>
          <button type="button" class="fkc-skey fkc-skey-wide" data-rpk="BACK" data-fx data-fx-group="rp-kb" data-fx-id="rpk-back" data-fx-hints="ok:${t('Apagar')}">${t('Apagar')}</button>
          <button type="button" class="fkc-skey fkc-skey-wide" data-rpk="CLEAR" data-fx data-fx-group="rp-kb" data-fx-id="rpk-clear" data-fx-hints="ok:${t('Limpar')}">${t('Limpar')}</button>
        </div>
        <div class="fkr-dialog-actions">
          <button type="button" class="fkc-btn" data-fkr-close data-fx data-fx-group="rp-kb" data-fx-id="rpk-cancel" data-fx-hints="ok:${t('Cancelar')};back:${t('Cancelar')}">${t('Cancelar')}</button>
          <button type="button" class="fkc-btn fkr-btn-primary" data-rpk="APPLY" data-fx data-fx-group="rp-kb" data-fx-id="rpk-apply" data-fx-hints="ok:${t('Aplicar filtro')}">${t('Aplicar filtro')}</button>
        </div>
      </div>`;

    const inp = layerEl.querySelector('.fkr-input');
    if (inp) inp.addEventListener('input', () => {
      if (!layerData) return;
      layerData.value = inp.value.slice(0, 60);
    });
    layerEl.querySelectorAll('[data-fkr-close]').forEach(b => b.addEventListener('click', () => closeLayer()));
    layerEl.querySelectorAll('[data-rpk]').forEach(b => b.addEventListener('click', () => {
      if (!layerData) return;
      const k = b.getAttribute('data-rpk');
      if (k === 'APPLY') {
        st.query = layerData.value.trim();
        closeLayer(true);
        notifyRender('rp-filter');
        return;
      }
      if (k === 'BACK') layerData.value = layerData.value.slice(0, -1);
      else if (k === 'CLEAR') layerData.value = '';
      else if (!(k === ' ' && (!layerData.value || layerData.value.endsWith(' ')))) layerData.value = (layerData.value + k).slice(0, 60);
      if (inp) inp.value = layerData.value;
    }));
  }

  function openFilterModal(opener) {
    if (!st || !st.engine) return;
    if (isLayerOpen()) closeLayer(true);
    const el = ensureLayerRoot();
    if (!el) return;
    layerEl = el;
    layerMode = 'filter';
    layerOpener = opener || st.engine.focused();
    layerData = { value: String(st.query || '') };
    el.hidden = false;
    paintFilterModal();
    st.engine.pushLayer(el, act => {
      if (act === 'back') { closeLayer(); return true; }
      if (act === 'x' && layerData) {
        layerData.value = layerData.value.slice(0, -1);
        const inp = el.querySelector('.fkr-input');
        if (inp) inp.value = layerData.value;
        return true;
      }
      if (act === 'y' && layerData) {
        if (layerData.value && !layerData.value.endsWith(' ')) layerData.value = (layerData.value + ' ').slice(0, 60);
        const inp = el.querySelector('.fkr-input');
        if (inp) inp.value = layerData.value;
        return true;
      }
      return false;
    }, 'repack-filter');
    const def = el.querySelector('[data-fx-default]');
    if (def) st.engine.focus(def, 'restore');
  }

  function paintQbtModal() {
    if (!isLayerOpen() || layerMode !== 'qbt' || !layerData) return;
    const c = layerData.cfg;
    layerEl.innerHTML = `<div class="fkr-backdrop" data-fkr-close></div>
      <div class="fkr-kb-dialog" role="dialog" aria-modal="true" aria-label="${esc(t('Configurar qBittorrent'))}">
        <h2 class="fkr-dialog-title">qBittorrent Web UI</h2>
        <p class="fkr-dialog-facts">${t('Envie torrents direto para a fila do qBittorrent ou deixe desativado para usar o cliente magnet padrão do Windows.')}</p>
        <div class="fkr-qbt-fields">
          <button type="button" class="fkc-btn${c.qbtEnabled ? ' is-sel' : ''}" data-qbt="toggle" data-fx data-fx-group="rp-qbt" data-fx-id="qbt-toggle" data-fx-default data-fx-hints="ok:${t('Alternar envio direto')};back:${t('Fechar')}">${c.qbtEnabled ? t('Envio direto: ativado') : t('Envio direto: desativado')}</button>
          <label class="fkr-field"><span>${t('Endereço Web UI')}</span><input type="text" id="fkrQbtUrl" class="fkr-input" value="${esc(c.qbtUrl)}" data-fx data-fx-group="rp-qbt" data-fx-id="qbt-url"></label>
          <label class="fkr-field"><span>${t('Usuário')}</span><input type="text" id="fkrQbtUser" class="fkr-input" value="${esc(c.qbtUsername)}" data-fx data-fx-group="rp-qbt" data-fx-id="qbt-user"></label>
          <label class="fkr-field"><span>${t('Senha')}</span><input type="password" id="fkrQbtPass" class="fkr-input" value="${esc(c.qbtPassword)}" placeholder="${esc(c.hasQbtPassword ? t('Salva. Digite para trocar') : t('Senha do Web UI'))}" data-fx data-fx-group="rp-qbt" data-fx-id="qbt-pass"></label>
        </div>
        ${layerData.feedback ? `<p class="fkr-dialog-feedback" role="status">${esc(layerData.feedback)}</p>` : ''}
        <div class="fkr-dialog-actions">
          <button type="button" class="fkc-btn" data-qbt="test" data-fx data-fx-group="rp-qbt" data-fx-id="qbt-test" data-fx-hints="ok:${t('Testar conexão')};back:${t('Fechar')}">${t('Testar conexão')}</button>
          <button type="button" class="fkc-btn fkr-btn-primary" data-qbt="save" data-fx data-fx-group="rp-qbt" data-fx-id="qbt-save" data-fx-hints="ok:${t('Salvar configuração')};back:${t('Fechar')}">${t('Salvar')}</button>
          <button type="button" class="fkc-btn" data-fkr-close data-fx data-fx-group="rp-qbt" data-fx-id="qbt-close" data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${t('Fechar')}</button>
        </div>
      </div>`;

    const readInputs = () => {
      if (!layerData) return;
      const u = layerEl.querySelector('#fkrQbtUrl');
      const usr = layerEl.querySelector('#fkrQbtUser');
      const pw = layerEl.querySelector('#fkrQbtPass');
      if (u) layerData.cfg.qbtUrl = u.value.trim();
      if (usr) layerData.cfg.qbtUsername = usr.value.trim();
      if (pw) layerData.cfg.qbtPassword = pw.value;
    };

    layerEl.querySelectorAll('[data-fkr-close]').forEach(b => b.addEventListener('click', () => closeLayer()));
    layerEl.querySelector('[data-qbt="toggle"]').addEventListener('click', () => {
      readInputs();
      layerData.cfg.qbtEnabled = !layerData.cfg.qbtEnabled;
      paintQbtModal();
      const btn = layerEl && layerEl.querySelector('[data-qbt="toggle"]');
      if (btn && st && st.engine) st.engine.focus(btn, 'restore');
    });
    layerEl.querySelector('[data-qbt="test"]').addEventListener('click', async () => {
      const api = forkApi();
      if (!api || !api.repackTestQbt) return;
      readInputs();
      layerData.feedback = t('Testando conexão…');
      paintQbtModal();
      try {
        const res = await api.repackTestQbt({
          qbtUrl: layerData.cfg.qbtUrl,
          qbtUsername: layerData.cfg.qbtUsername,
          ...(layerData.cfg.qbtPassword ? { qbtPassword: layerData.cfg.qbtPassword } : {})
        });
        if (layerData) layerData.feedback = (res && res.message) || t('Conectado ao qBittorrent!');
      } catch (err) {
        if (layerData) layerData.feedback = err && err.message ? err.message : t('Falha na conexão.');
      }
      paintQbtModal();
      const btn = layerEl && layerEl.querySelector('[data-qbt="test"]');
      if (btn && st && st.engine) st.engine.focus(btn, 'restore');
    });
    layerEl.querySelector('[data-qbt="save"]').addEventListener('click', async () => {
      const api = forkApi();
      if (!api || !api.repackSaveConfig) return;
      readInputs();
      const patch = {
        qbtEnabled: !!layerData.cfg.qbtEnabled,
        qbtUrl: layerData.cfg.qbtUrl || 'http://127.0.0.1:8080',
        qbtUsername: layerData.cfg.qbtUsername || 'admin'
      };
      if (layerData.cfg.qbtPassword) patch.qbtPassword = layerData.cfg.qbtPassword;
      try {
        const res = await api.repackSaveConfig(patch);
        if (st && st.data && res && res.config) st.data.config = res.config;
        if (st) st.statusMsg = t('Configurações do qBittorrent salvas.');
        closeLayer(true);
        notifyRender('rp-qbt');
      } catch (err) {
        if (layerData) {
          layerData.feedback = err && err.message ? err.message : t('Erro ao salvar.');
          paintQbtModal();
        }
      }
    });
  }

  function openQbtModal(opener) {
    if (!st || !st.engine) return;
    if (isLayerOpen()) closeLayer(true);
    const el = ensureLayerRoot();
    if (!el) return;
    const cfg = (st.data && st.data.config) || {};
    layerEl = el;
    layerMode = 'qbt';
    layerOpener = opener || st.engine.focused();
    layerData = {
      cfg: {
        qbtEnabled: !!cfg.qbtEnabled,
        qbtUrl: cfg.qbtUrl || 'http://127.0.0.1:8080',
        qbtUsername: cfg.qbtUsername || 'admin',
        qbtPassword: '',
        hasQbtPassword: !!cfg.hasQbtPassword
      },
      feedback: ''
    };
    el.hidden = false;
    paintQbtModal();
    st.engine.pushLayer(el, act => {
      if (act === 'back') { closeLayer(); return true; }
      return false;
    }, 'repack-qbt');
    const def = el.querySelector('[data-fx-default]');
    if (def) st.engine.focus(def, 'restore');
  }

  function handleAction(act) {
    if (!st) return false;
    if (act === 'x') { cycleSort(false); return true; }
    if (act === 'back') return 'bar';
    if (act === 'ok') {
      const f = st.engine && st.engine.focused();
      if (f) f.click();
      return true;
    }
    const moved = st.engine ? st.engine.handle(act) : false;
    if (st.vg) st.vg.sync();
    const now = st.engine && st.engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = {
    setup,
    unmount,
    renderHtml,
    bind,
    handleAction,
    isDeep: () => false,
    count: () => (st && st.data && st.data.counts ? st.data.counts.all || 0 : 0),
    normalizeTitleKey,
    cleanRepackTitle,
    indexLibraryTitles,
    matchLibraryTitle,
    filterAndSortRepacks
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_REPACK = api;
})(typeof window !== 'undefined' ? window : globalThis);
