'use strict';
// [FORK] Loja & Wishlist UI — Steam Wishlist Deals, Full Wishlist, Featured Specials & Coming Soon (BRL)

window.FORK_STORE = (() => {
  const esc = window.FORK_ESC; // [FORK] util/esc.js, loaded first
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;

  let state = {
    tab: 'deals', // 'deals' | 'wishlist' | 'featured' | 'upcoming'
    search: '',
    sort: 'discount', // 'discount' | 'price' | 'name'
    data: null,
    loading: false,
    editingId: false,
    statusMsg: ''
  };

  let hostEl = null;
  let modalEl = null;

  function openExternal(url) {
    if (window.boxshelf && window.boxshelf.openExternal && url) {
      window.boxshelf.openExternal(url);
    }
  }

  async function refresh(force = false) {
    const f = api();
    if (!f || !f.storeGet) return;
    state.loading = true;
    rerender();
    try {
      const res = await f.storeGet({ force });
      if (res && res.ok) state.data = res;
    } catch (err) {
      state.statusMsg = `Erro ao carregar loja: ${err.message || err}`;
    }
    state.loading = false;
    rerender();
  }

  function rerender() {
    if (modalEl && document.body.contains(modalEl)) {
      const b = modalEl.querySelector('#fkStoreModalBody');
      if (b) drawInto(b);
    }
    if (hostEl && document.body.contains(hostEl)) {
      drawInto(hostEl);
    }
  }

  function currentList() {
    const d = state.data || {};
    let list = [];
    if (state.tab === 'deals') list = (d.wishlistDeals || []).slice();
    else if (state.tab === 'wishlist') list = (d.wishlist || []).slice();
    else if (state.tab === 'featured') list = (d.featuredDeals || []).slice();
    else if (state.tab === 'upcoming') {
      const combined = [...(d.wishlistUpcoming || []), ...(d.featuredUpcoming || [])];
      const seen = new Set();
      list = combined.filter(x => { if (!x.appid || seen.has(x.appid)) return false; seen.add(x.appid); return true; });
    }

    const q = state.search.trim().toLowerCase();
    if (q) list = list.filter(x => String(x.name || '').toLowerCase().includes(q));

    if (state.tab !== 'upcoming') {
      if (state.sort === 'discount') list.sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0) || (a.finalCents || 9e9) - (b.finalCents || 9e9));
      else if (state.sort === 'price') list.sort((a, b) => (a.finalCents || 9e9) - (b.finalCents || 9e9));
      else list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
    }
    return list;
  }

  function renderCardHtml(it) {
    return `
      <button type="button" class="fk-store-card" data-surl="${esc(it.url)}">
        <div class="fk-store-thumb">
          <img src="${esc(it.image)}" alt="" loading="lazy" decoding="async">
          ${it.discountPct > 0 ? `<span class="fk-deal-badge">-${it.discountPct}%</span>` : ''}
          ${it.inWishlist ? `<span class="fk-wl-badge">Wishlist</span>` : ''}
        </div>
        <div class="fk-store-body">
          <div class="fk-store-title" title="${esc(it.name)}">${esc(it.name)}</div>
          <div class="fk-store-foot">
            ${it.isComingSoon
              ? `<span class="fk-rel-date">${esc(it.releaseDateText || 'Em breve')}</span><span class="fk-rel-chip">${esc(it.releaseCountdown || 'Em breve')}</span>`
              : `<div class="fk-price-row">
                  ${it.discountPct > 0 && it.originalPriceText ? `<span class="fk-price-orig">${esc(it.originalPriceText)}</span>` : ''}
                  <span class="fk-price-now">${esc(it.priceText || 'Ver na Steam')}</span>
                </div>`
            }
          </div>
        </div>
      </button>
    `;
  }

  function drawInto(container) {
    if (!container) return;
    const d = state.data || { wishlist: [], wishlistDeals: [], wishlistUpcoming: [], featuredDeals: [], featuredUpcoming: [], steamId: '', accountName: '' };
    const list = currentList();

    container.innerHTML = `
      <div class="rc-row-head" style="flex-wrap:wrap">
        <div>
          <h2 style="font-size:24px;margin:0">Loja · Promoções & Lista de Desejos</h2>
          <div style="font-size:12.5px;color:#94a3b8;margin-top:2px">
            ${d.steamId ? `Conta Steam conectada: <b style="color:#e2e8f0">${esc(d.accountName || d.steamId)}</b> · ${(d.wishlist || []).length} jogos na Wishlist` : 'Conecte seu SteamID64 para sincronizar sua Lista de Desejos e alertas de desconto em R$'}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="fk-btn small" data-st="toggleId">${state.editingId ? 'Cancelar' : 'Conta Steam'}</button>
          <button type="button" class="rc-cta-primary" style="padding:8px 14px;font-size:12.5px" data-st="refresh" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Atualizando…' : 'Atualizar ofertas'}</button>
        </div>
      </div>

      ${state.editingId ? `
        <div class="fk-card" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
          <div class="fk-field" style="flex:1;min-width:220px">
            <label>SteamID64 (a lista de desejos precisa estar pública na Steam)</label>
            <input id="fkStoreSteamId" type="text" value="${esc(d.steamId || '')}" placeholder="Ex.: 76561198000000000">
          </div>
          <button type="button" class="rc-cta-primary" style="padding:9px 16px" data-st="saveId">Salvar & Sincronizar</button>
        </div>
      ` : ''}

      <div class="fk-cap-bar">
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          ${[
            ['deals', `Promoções da Wishlist (${(d.wishlistDeals || []).length})`],
            ['wishlist', `Minha Wishlist (${(d.wishlist || []).length})`],
            ['featured', `Ofertas em Destaque (${(d.featuredDeals || []).length})`],
            ['upcoming', `Próximos Lançamentos (${(d.wishlistUpcoming || []).length + (d.featuredUpcoming || []).length})`]
          ].map(([k, l]) => `<button type="button" class="fk-sort-pill ${state.tab === k ? 'active' : ''}" data-stab="${k}">${l}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input class="fk-search" id="fkStoreSearch" type="search" placeholder="Buscar jogo…" value="${esc(state.search)}" style="width:190px">
          ${state.tab !== 'upcoming' ? `
            <select class="fk-select-inline" id="fkStoreSort">
              <option value="discount" ${state.sort === 'discount' ? 'selected' : ''}>Maior desconto</option>
              <option value="price" ${state.sort === 'price' ? 'selected' : ''}>Menor preço</option>
              <option value="name" ${state.sort === 'name' ? 'selected' : ''}>A–Z</option>
            </select>
          ` : ''}
        </div>
      </div>

      ${state.statusMsg ? `<div class="fk-info-banner">${esc(state.statusMsg)}</div>` : ''}
      ${d.wishlistError ? `<div class="fk-info-banner">Não foi possível ler a Wishlist (${esc(d.wishlistError)}). Verifique se sua lista de desejos da Steam está pública.</div>` : ''}

      ${list.length ? `
        <div class="fk-store-grid">
          ${list.slice(0, 120).map(renderCardHtml).join('')}
        </div>
      ` : `<div class="fk-info-banner">${state.loading ? 'Buscando preços e promoções em R$ na Steam…' : 'Nenhum jogo encontrado nesta aba no momento.'}</div>`}
    `;

    container.querySelectorAll('[data-stab]').forEach(b => {
      b.addEventListener('click', () => { state.tab = b.dataset.stab; drawInto(container); });
    });
    container.querySelectorAll('[data-surl]').forEach(b => {
      b.addEventListener('click', () => openExternal(b.dataset.surl));
    });
    const srch = container.querySelector('#fkStoreSearch');
    if (srch) {
      srch.addEventListener('input', () => {
        const pos = srch.selectionStart;
        state.search = srch.value;
        drawInto(container);
        const next = container.querySelector('#fkStoreSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* not a text input */ } }
      });
    }
    const srt = container.querySelector('#fkStoreSort');
    if (srt) srt.addEventListener('change', () => { state.sort = srt.value; drawInto(container); });

    container.querySelectorAll('[data-st]').forEach(b => {
      b.addEventListener('click', async () => {
        const a = b.dataset.st;
        if (a === 'refresh') return refresh(true);
        if (a === 'toggleId') { state.editingId = !state.editingId; return drawInto(container); }
        if (a === 'saveId') {
          const inp = container.querySelector('#fkStoreSteamId');
          const id = inp ? inp.value.trim() : '';
          await api().storeSetConfig({ steamId: id });
          state.editingId = false;
          state.statusMsg = 'SteamID atualizado! Sincronizando lista de desejos…';
          return refresh(true);
        }
      });
    });
  }

  function renderInto(container, initialTab) {
    hostEl = container;
    if (initialTab) state.tab = initialTab;
    drawInto(container);
    if (!state.data && !state.loading) refresh(false);
  }

  function closeModal() {
    if (modalEl) { modalEl.remove(); modalEl = null; }
  }

  function openModal(initialTab) {
    if (modalEl) closeModal();
    if (initialTab) state.tab = initialTab;
    modalEl = document.createElement('div');
    modalEl.className = 'fk-modal-backdrop';
    modalEl.id = 'fkStoreModal';
    modalEl._fkClose = closeModal;
    modalEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.innerHTML = `
      <div class="fk-modal wide" role="dialog" aria-modal="true" aria-label="Loja e Wishlist">
        <div class="fk-modal-head">
          <h2>Loja · Promoções & Lista de Desejos</h2>
          <button type="button" class="fk-btn" data-stm="close">Fechar (Esc / B)</button>
        </div>
        <div class="fk-modal-body" id="fkStoreModalBody"></div>
      </div>
    `;
    modalEl.querySelector('[data-stm="close"]').addEventListener('click', closeModal);
    document.body.appendChild(modalEl);
    drawInto(modalEl.querySelector('#fkStoreModalBody'));
    if (!state.data && !state.loading) refresh(false);
  }

  return { renderInto, openModal, closeModal, getCachedData: () => state.data };
})();
