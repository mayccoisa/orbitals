// [FORK] Loja no modo Desktop (casca .rc-shell), carregada sob demanda pelo store-ui.js para ficar fora da abertura.
// Recebe as dependências do store-ui (estado e funções de desenho) em vez de duplicá-las.
window.FORK_STORE_DESKTOP = ({ state, esc, renderSteamCardHtml, bindCommonEvents, bindSteamActions, drawInto }) => {
  return drawDesktopInto;

  function drawDesktopInto(container, d, list) {
    if (!state.deskTabSet) {
      state.deskTabSet = true;
      if (state.tab === 'deals' && !d.steamId) state.tab = 'featured';
    }
    const n = {
      featured: (d.featuredDeals || []).length,
      upcoming: (d.wishlistUpcoming || []).length + (d.featuredUpcoming || []).length,
      deals: (d.wishlistDeals || []).length,
      wishlist: (d.wishlist || []).length
    };
    const ICO_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg>';
    const ICO_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
    const sub = d.steamId
      ? `Conta Steam conectada: ${esc(d.accountName || d.steamId)} · ${n.wishlist} jogos na lista de desejos`
      : 'Promoções e lista de desejos';

    let strip = '';
    if (state.editingId) {
      strip = `
        <div class="rcd-strip">
          <div class="fk-field rcd-strip-field">
            <label for="fkStoreSteamId">SteamID64 (a lista de desejos precisa estar pública na Steam)</label>
            <input id="fkStoreSteamId" type="text" value="${esc(d.steamId || '')}" placeholder="Ex.: 76561198000000000">
          </div>
          <button type="button" class="rcd-btn" data-st="toggleId">Cancelar</button>
          <button type="button" class="rc-cta-primary" data-st="saveId">Salvar e sincronizar</button>
        </div>`;
    } else if (!d.steamId) {
      strip = `
        <div class="rcd-strip">
          <p class="rcd-strip-text">Conecte seu SteamID64 para sincronizar a lista de desejos e receber alertas de desconto em R$.</p>
          <button type="button" class="rc-cta-primary" data-st="toggleId">Conectar Steam</button>
        </div>`;
    }

    container.innerHTML = `
      <div class="rcd-head rcd-store-head">
        <div>
          <h1 class="rcd-title">Loja</h1>
          <p class="rcd-sub">${sub}</p>
        </div>
        <span class="rcd-sp"></span>
        <label class="rcd-search rcd-store-search">
          ${ICO_SEARCH}
          <input class="fk-search" id="fkStoreSearch" type="search" aria-label="Buscar jogo na loja" placeholder="Buscar jogo" value="${esc(state.search)}">
        </label>
        ${d.steamId && !state.editingId ? '<button type="button" class="rcd-btn" data-st="toggleId">Conta Steam</button>' : ''}
        <button type="button" class="rcd-btn" data-st="refresh" ${state.loading ? 'disabled' : ''}>${ICO_REFRESH}<span>${state.loading ? 'Atualizando…' : 'Atualizar ofertas'}</span></button>
      </div>

      ${strip}

      <div class="rcd-store-bar">
        <div class="rcd-chips" role="group" aria-label="Abas da loja">
          ${[
            ['featured', 'Ofertas em destaque'],
            ['upcoming', 'Próximos lançamentos'],
            ['deals', 'Promoções da lista'],
            ['wishlist', 'Minha lista']
          ].map(([k, l]) => `<button type="button" class="fk-sort-pill rcd-chip ${state.tab === k ? 'active' : ''}" data-stab="${k}" aria-pressed="${state.tab === k}">${l} <span class="rcd-chip-n">${n[k]}</span></button>`).join('')}
        </div>
        <span class="rcd-sp"></span>
        ${state.tab !== 'upcoming' ? `
          <div class="rcd-seg" role="group" aria-label="Ordenar ofertas">
            ${[['discount', 'Maior desconto'], ['price', 'Menor preço'], ['name', 'A a Z']].map(([k, l]) =>
              `<button type="button" class="fk-sort-pill ${state.sort === k ? 'active' : ''}" data-ssort="${k}" aria-pressed="${state.sort === k}">${l}</button>`
            ).join('')}
          </div>
        ` : ''}
      </div>

      ${state.statusMsg ? `<div class="fk-info-banner">${esc(state.statusMsg)}</div>` : ''}
      ${d.wishlistError ? `<div class="fk-info-banner">Não foi possível ler a lista de desejos (${esc(d.wishlistError)}). Verifique se ela está pública na Steam.</div>` : ''}

      ${list.length ? `
        <div class="fk-store-grid">
          ${list.slice(0, 120).map(renderSteamCardHtml).join('')}
        </div>
      ` : `<div class="fk-info-banner">${state.loading ? 'Buscando preços e promoções em R$ na Steam…' : 'Nenhum jogo encontrado nesta aba no momento.'}</div>`}
    `;

    bindCommonEvents(container);
    container.querySelectorAll('[data-stab]').forEach(b => {
      b.addEventListener('click', () => { state.tab = b.dataset.stab; drawInto(container); });
    });
    container.querySelectorAll('[data-ssort]').forEach(b => {
      b.addEventListener('click', () => { state.sort = b.dataset.ssort; drawInto(container); });
    });
    const srch = container.querySelector('#fkStoreSearch');
    if (srch) {
      srch.addEventListener('input', () => {
        const pos = srch.selectionStart;
        state.search = srch.value;
        drawInto(container);
        const next = container.querySelector('#fkStoreSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      });
    }
    bindSteamActions(container);
  }
};
