'use strict';
// [FORK] Central de Notícias do tema Console em layout Master-Detail (referência Aniki ReMake).
// Lista à esquerda + leitura rica à direita com imagem hero, parágrafos completos e atalho para o jogo.
// Não registra keydown nem lê navigator.getGamepads: recebe ações do console.js via handleAction().
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const FILTERS = [
    { id: 'all', label: 'Todas', icon: 'news' },
    { id: 'mine', label: 'Meus jogos', icon: 'library' },
    { id: 'rss', label: 'Portais', icon: 'store' }
  ];

  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const normKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;

  function fmtDateTime(ms) {
    if (!ms) return '';
    try {
      return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return new Date(ms).toLocaleDateString('pt-BR');
    }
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
        const tk = normKey(g.title);
        if (tk && !byTitle.has(tk)) byTitle.set(tk, entry);
      }
    }
    return { byId, byTitle };
  }

  function matchLibraryGame(item, libIdx) {
    if (!item || !libIdx) return null;
    if (item.gameId && libIdx.byId.has(item.gameId)) return libIdx.byId.get(item.gameId);
    if (item.appid) {
      const hit = libIdx.byId.get(`pc:steam-${item.appid}`) || libIdx.byId.get(`steam-${item.appid}`);
      if (hit) return hit;
    }
    if (item.gameTitle) {
      const tk = normKey(item.gameTitle);
      if (tk && libIdx.byTitle.has(tk)) return libIdx.byTitle.get(tk);
    }
    return null;
  }

  function filterItems(allItems, filterId, libIdx) {
    const items = Array.isArray(allItems) ? allItems : [];
    const sorted = items.filter(x => x && x.title).slice().sort((a, b) => (Number(b.dateMs) || 0) - (Number(a.dateMs) || 0));
    if (filterId === 'mine') return sorted.filter(it => it.kind === 'game' || !!matchLibraryGame(it, libIdx));
    if (filterId === 'rss') return sorted.filter(it => it.kind === 'rss');
    return sorted;
  }

  let st = null;

  function tabsHtml() {
    const g = (root.FORK_CONSOLE && root.FORK_CONSOLE.glyph) || (k => `<span class="fkc-g fkc-g-trig" data-fkc-glyph="${k}">${k.toUpperCase()}</span>`);
    const lt = g('lt');
    const rt = g('rt');
    const tabs = FILTERS.map(t => `<button type="button" class="fkl-tab${st.filter === t.id ? ' sel' : ''}" data-ntab="${t.id}" data-fx data-fx-group="news-tabs" data-fx-id="ntab-${t.id}" data-fx-hints="ok:Filtrar;ltrt:Trocar filtro">${ico(t.icon)}<span>${esc(t.label)}</span></button>`).join('');
    return `<div class="fkn-top">
      <nav class="fkl-tabs fkn-tabs" aria-label="Filtro de notícias">${lt}${tabs}${rt}</nav>
      <button type="button" class="fkc-btn fkn-refresh" data-nrefresh data-fx data-fx-group="news-tabs" data-fx-id="n-refresh" data-fx-hints="ok:Atualizar notícias">${st.loading ? 'Atualizando…' : 'Atualizar'}</button>
    </div>`;
  }

  function detailHtml(item) {
    if (!item) {
      return `<div class="fkn-empty-detail">${ico('news')}<p>Selecione uma novidade à esquerda para ler os detalhes completos.</p></div>`;
    }
    const matched = matchLibraryGame(item, st.libIdx);
    const bodyText = String(item.body || item.summary || '').trim();
    const paras = bodyText
      ? bodyText.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
      : '<p>Leia a matéria completa no navegador pelo botão abaixo.</p>';
    const heroMedia = item.image
      ? `<div class="fkn-hero-media"><img src="${esc(item.image)}" alt="" decoding="async" onerror="this.parentElement.classList.add('no-img');this.remove()"></div>`
      : `<div class="fkn-hero-media no-img">${ico('news')}</div>`;
    const gameChip = item.gameTitle || (matched && matched.game && matched.game.title) || '';
    const dateStr = fmtDateTime(item.dateMs);

    return `${heroMedia}
      <div class="fkn-detail-head">
        <div class="fkn-detail-meta">
          ${gameChip ? `<span class="fkn-pill-game">${esc(gameChip)}</span>` : ''}
          <span class="fkn-source">${esc(item.source || 'Notícia')}</span>
          ${dateStr ? `<span class="fkn-date">${ico('calendar')}${esc(dateStr)}</span>` : ''}
        </div>
        <h1 class="fkn-detail-title">${esc(item.title)}</h1>
      </div>
      <div class="fkn-body" tabindex="-1" data-fx data-fx-group="news-detail" data-fx-id="n-body" data-fx-default data-fx-hints="left:Lista;back:Lista">${paras}</div>
      <div class="fkn-detail-actions">
        <button type="button" class="fkc-btn fkn-btn-primary" data-nopen data-fx data-fx-group="news-detail" data-fx-id="n-open" data-fx-hints="ok:Abrir no navegador;left:Lista;back:Lista">Ler matéria completa no navegador</button>
        ${matched ? `<button type="button" class="fkc-btn" data-ngame data-fx data-fx-group="news-detail" data-fx-id="n-game" data-fx-hints="ok:Ver perfil do jogo;left:Lista;back:Lista">Ver perfil do jogo</button>` : ''}
      </div>`;
  }

  function renderDetail(index) {
    if (!st || !st.host) return;
    const list = st.filtered;
    const safeIdx = list.length ? Math.max(0, Math.min(list.length - 1, Number(index) || 0)) : -1;
    st.sel = safeIdx;
    st.host.querySelectorAll('.fkn-item').forEach((el, idx) => el.classList.toggle('is-active', idx === safeIdx));

    const pane = st.host.querySelector('.fkn-detail');
    if (!pane) return;
    const item = safeIdx >= 0 ? list[safeIdx] : null;
    pane.innerHTML = detailHtml(item);
    pane.scrollTop = 0;

    const openBtn = pane.querySelector('[data-nopen]');
    if (openBtn && item && item.url) {
      openBtn.addEventListener('click', () => {
        if (root.boxshelf && root.boxshelf.openExternal) root.boxshelf.openExternal(item.url);
      });
    }
    const gameBtn = pane.querySelector('[data-ngame]');
    if (gameBtn && item) {
      const matched = matchLibraryGame(item, st.libIdx);
      if (matched && st.ctx && st.ctx.openDetails) {
        gameBtn.addEventListener('click', () => st.ctx.openDetails(matched.game, matched.shelf));
      }
    }
  }

  function renderAll(focusSelected = false) {
    if (!st || !st.host) return;
    st.filtered = filterItems(st.all, st.filter, st.libIdx);
    if (st.pendingKey && st.filtered.length) {
      const hitIdx = st.filtered.findIndex(it => it && (it.id === st.pendingKey || it.url === st.pendingKey || it.title === st.pendingKey));
      if (hitIdx >= 0) st.sel = hitIdx;
      st.pendingKey = '';
    } else if (!st.loading) {
      st.pendingKey = '';
    }
    if (st.sel >= st.filtered.length) st.sel = Math.max(0, st.filtered.length - 1);

    const masterHtml = st.filtered.length
      ? st.filtered.map((it, i) => {
          const dt = fmtDateTime(it.dateMs);
          const tag = it.gameTitle || it.source || '';
          return `<button type="button" class="fkn-item${i === st.sel ? ' is-active' : ''}" data-ni="${i}" data-fx data-fx-group="content" data-fx-id="news-${i}"${i === st.sel ? ' data-fx-default' : ''} data-fx-hints="ok:Ler matéria;right:Ler matéria;ltrt:Filtro;back:Barra">
            <span class="fkn-thumb">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ico('news')}</span>
            <span class="fkn-item-copy">
              <span class="fkn-item-meta">${esc(tag)}${dt ? ` · ${ico('calendar')}${esc(dt)}` : ''}</span>
              <span class="fkn-item-title">${esc(it.title)}</span>
            </span>
          </button>`;
        }).join('')
      : (st.loading ? '<div class="fkn-empty-list">Carregando notícias…</div>'
        : emptyUi({ icon: 'news', title: 'Nenhuma novidade', text: 'Nenhuma notícia encontrada neste filtro.', compact: true }, '<div class="fkn-empty-list">Nenhuma novidade encontrada neste filtro.</div>'));

    st.host.innerHTML = `<div class="fkn">
      ${tabsHtml()}
      <div class="fkn-split">
        <div class="fkn-master" role="listbox" aria-label="Lista de notícias">${masterHtml}</div>
        <article class="fkn-detail" aria-label="Conteúdo da notícia"></article>
      </div>
    </div>`;

    renderDetail(st.sel);

    st.host.querySelectorAll('[data-ntab]').forEach(b => b.addEventListener('click', () => {
      st.filter = b.getAttribute('data-ntab') || 'all';
      st.sel = 0;
      renderAll(true);
    }));
    const refBtn = st.host.querySelector('[data-nrefresh]');
    if (refBtn) refBtn.addEventListener('click', () => loadNews(true));

    st.host.querySelectorAll('.fkn-item').forEach(btn => {
      const idx = Number(btn.getAttribute('data-ni'));
      btn.addEventListener('focus', () => { if (st && st.sel !== idx) renderDetail(idx); });
      btn.addEventListener('click', () => {
        renderDetail(idx);
        if (st && st.engine) {
          const entered = st.engine.enterGroup('news-detail');
          if (!entered) {
            const firstAct = st.host.querySelector('.fkn-detail [data-nopen]');
            if (firstAct) st.engine.focus(firstAct);
          }
        }
      });
    });

    if (focusSelected && st.engine) {
      const target = st.host.querySelector(`.fkn-item[data-ni="${st.sel}"]`) || st.host.querySelector('[data-nrefresh]');
      if (target) st.engine.focus(target, 'restore');
    }
  }

  async function loadNews(force) {
    if (!st) return;
    const api = forkApi();
    if (!api || !api.newsGet) {
      st.loading = false;
      renderAll(false);
      return;
    }
    const token = st.token;
    st.loading = true;
    const refBtn = st.host.querySelector('[data-nrefresh]');
    if (refBtn) refBtn.textContent = 'Atualizando…';
    try {
      const res = await api.newsGet({ force: !!force });
      if (!st || st.token !== token) return;
      const hadPending = !!st.pendingKey;
      st.all = (res && res.items) || [];
      st.loading = false;
      renderAll(hadPending);
    } catch (e) {
      if (!st || st.token !== token) return;
      st.loading = false;
      renderAll(false);
    }
  }

  function mount(host, ctx, engine, initialItemKey = '') {
    unmount();
    const token = Symbol('news');
    st = {
      host, ctx, engine, token,
      libIdx: indexLibrary(ctx),
      all: [], filtered: [],
      filter: 'all',
      sel: 0,
      loading: true,
      pendingKey: initialItemKey || ''
    };
    renderAll(false);
    loadNews(false);
  }

  function unmount() {
    if (!st) return;
    st.token = null;
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  function handleAction(act, engine) {
    if (!st) return false;
    if (engine) st.engine = engine;
    if (act === 'lt' || act === 'rt') {
      const ids = FILTERS.map(t => t.id);
      const next = ids[(ids.indexOf(st.filter) + (act === 'rt' ? 1 : -1) + ids.length) % ids.length];
      st.filter = next;
      st.sel = 0;
      renderAll(true);
      return true;
    }
    const f = st.engine && st.engine.focused();
    const grp = f ? f.getAttribute('data-fx-group') : '';

    if (grp === 'news-detail') {
      const detailEl = st.host.querySelector('.fkn-detail');
      if (f && f.classList && f.classList.contains('fkn-body') && (act === 'down' || act === 'up') && detailEl) {
        const rem = act === 'down' ? detailEl.scrollHeight - detailEl.clientHeight - detailEl.scrollTop : detailEl.scrollTop;
        if (rem > 2) {
          detailEl.scrollTop += act === 'down' ? 120 : -120;
          return true;
        }
      }
      if (act === 'back' || act === 'left') {
        const active = st.host.querySelector(`.fkn-item[data-ni="${st.sel}"]`) || st.host.querySelector('.fkn-item');
        if (active && st.engine) st.engine.focus(active, 'restore');
        return true;
      }
      if (act === 'ok' && f) {
        f.click();
        return true;
      }
      if (st.engine) st.engine.handle(act);
      return true;
    }

    if (act === 'back') return 'bar';
    if (act === 'right' && grp === 'content' && st.filtered.length) {
      if (st.engine) {
        if (!st.engine.enterGroup('news-detail')) {
          const openBtn = st.host.querySelector('.fkn-detail [data-nopen]');
          if (openBtn) st.engine.focus(openBtn);
        }
      }
      return true;
    }
    if (act === 'ok') {
      if (f) f.click();
      return true;
    }
    const moved = st.engine ? st.engine.handle(act) : false;
    const now = st.engine && st.engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = { mount, unmount, handleAction, filterItems, matchLibraryGame, FILTERS, isMounted: () => !!st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_NEWS = api;
})(typeof window !== 'undefined' ? window : globalThis);
