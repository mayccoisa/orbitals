'use strict';
// [FORK] Loja do Console · página do jogo em tela cheia (oferta ou lançamento), com as imagens da Steam para passar e
// ampliar. A camada e o fechar são da Loja (console-store.js); aqui ficam o desenho e as teclas da página.
(function (root) {
  function create({ t, esc, ico, platLogoOf, safeImg, safeUrl, forkApi, matchLibraryByApp, isLayerOpen, ensureLayerRoot, closeLayer, L, state }) {
    const ARROW = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
    const shotUrl = s => safeImg((s && (s.full || s.thumb)) || '');

    // Página do jogo na Loja (oferta ou lançamento), em tela cheia: a imagem escolhida é o fundo da página
    function paintOfferModal() {
      const st = state();
      if (!isLayerOpen() || L.mode !== 'offer' || !L.data) return;
      const { item, detail, loading, shots, activeShot } = L.data;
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

      L.el.innerHTML = `<div class="fks-page" role="dialog" aria-modal="true" aria-label="${esc(title)}">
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

      L.el.querySelectorAll('[data-fks-close]').forEach(b => b.addEventListener('click', closeLayer));
      L.el.querySelectorAll('[data-sshot]').forEach(b => {
        const i = Number(b.getAttribute('data-sshot')) || 0;
        b.addEventListener('focus', () => showShot(i)); // andar pelas miniaturas já troca a imagem grande
        b.addEventListener('click', () => { showShot(i); openViewer(b); });
      });
      const openBtn = L.el.querySelector('[data-so="open"]');
      if (openBtn && steamUrl) openBtn.addEventListener('click', () => {
        if (root.boxshelf && root.boxshelf.openExternal) root.boxshelf.openExternal(steamUrl);
      });
      const libBtn = L.el.querySelector('[data-so="lib"]');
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
      if (!L.data || !L.el || i === L.data.activeShot || !L.data.shots[i]) return;
      L.data.activeShot = i;
      const url = shotUrl(L.data.shots[i]);
      const n = t('Imagem {n} de {total}', { n: i + 1, total: L.data.shots.length });
      const bg = L.el.querySelector('.fks-page-bg');
      if (bg && url) {
        const img = document.createElement('img');
        img.alt = '';
        img.onload = () => { if (L.data && L.data.activeShot === i && bg.isConnected) bg.replaceChildren(img); };
        img.src = url; // a anterior fica na tela até a nova chegar
      }
      const count = L.el.querySelector('.fks-page-count');
      if (count) count.textContent = n;
      L.el.querySelectorAll('[data-sshot]').forEach((b, k) => b.classList.toggle('sel', k === i));
      const view = L.el.querySelector('.fks-viewer');
      if (view) {
        view.querySelector('.fkg-lb-img').src = url;
        view.querySelector('.fkg-lb-count').textContent = n;
      }
    }
    function stepShot(delta) {
      const n = L.data ? L.data.shots.length : 0;
      if (n < 2) return;
      showShot((L.data.activeShot + delta + n) % n);
      const b = L.el.querySelector(`[data-sshot="${L.data.activeShot}"]`);
      if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    // A na miniatura: só a imagem, com uma seta de cada lado (mesmo desenho das capturas do jogo)
    function openViewer() {
      const st = state();
      if (!L.data || !st || !st.engine || L.el.querySelector('.fks-viewer')) return;
      const { shots, activeShot } = L.data;
      const many = shots.length > 1;
      const v = document.createElement('div');
      v.className = 'fkg-lightbox fks-viewer';
      v.setAttribute('role', 'dialog');
      v.setAttribute('aria-modal', 'true');
      v.setAttribute('aria-label', t('Imagens do jogo'));
      v.setAttribute('data-fx-hints', `${many ? `lbrb:${t('Outra imagem')};` : ''}back:${t('Fechar')}`);
      v.innerHTML = `<div class="fkg-lb-backdrop"></div>
        <div class="fkg-lb-dialog">
          <header class="fkg-lb-head"><span class="fkg-lb-title">${esc((L.data.detail && L.data.detail.name) || L.data.item.name || '')}</span><span class="fkg-lb-count">${t('Imagem {n} de {total}', { n: activeShot + 1, total: shots.length })}</span></header>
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
        const b = L.el && L.data && L.el.querySelector(`[data-sshot="${L.data.activeShot}"]`);
        if (b) eng.focus(b);
      };
      v.querySelector('.fkg-lb-backdrop').addEventListener('click', close);
      v.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => stepShot(Number(b.getAttribute('data-v')))));
      L.el.appendChild(v);
      eng.pushLayer(v, act => {
        if (act === 'back') close();
        else if (act === 'left' || act === 'lb' || act === 'lt') stepShot(-1);
        else if (act === 'right' || act === 'rb' || act === 'rt') stepShot(1);
        return true;
      }, 'store-view');
      eng.focus(v.querySelector('.fkg-lb-stage'), 'restore');
    }

    function offerAction(act) {
      const st = state();
      if (act === 'back') { closeLayer(); return true; }
      if (act === 'lb' || act === 'lt' || act === 'rb' || act === 'rt') {
        const f = st && st.engine.focused();
        stepShot(act[0] === 'r' ? 1 : -1);
        const b = f && f.hasAttribute('data-sshot') && L.el.querySelector(`[data-sshot="${L.data.activeShot}"]`);
        if (b) st.engine.focus(b);
        return true;
      }
      return act === 'x' || act === 'y'; // atalhos da Loja de baixo não valem aqui
    }

    function open(item, opener) {
      const st = state();
      if (!st || !st.engine || !item) return;
      if (isLayerOpen()) closeLayer();
      const el = ensureLayerRoot();
      if (!el) return;
      L.el = el;
      L.mode = 'offer';
      L.opener = opener || st.engine.focused();
      const token = Symbol('offer');
      const pre = item.detail && typeof item.detail === 'object' ? item.detail : null;
      L.data = {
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
          if (!isLayerOpen() || !L.data || L.data.token !== token) return;
          L.data.loading = false;
          if (res && res.ok && res.detail) {
            L.data.detail = res.detail;
            L.data.shots = Array.isArray(res.detail.screenshots) ? res.detail.screenshots : [];
          }
          const curId = st && st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-fx-id');
          paintOfferModal();
          const restore = curId ? el.querySelector(`[data-fx-id="${curId}"]`) : el.querySelector('[data-fx-default]');
          if (restore && st && st.engine) st.engine.focus(restore, 'restore');
        }).catch(() => {
          if (isLayerOpen() && L.data && L.data.token === token) { L.data.loading = false; paintOfferModal(); }
        });
      } else {
        L.data.loading = false;
        paintOfferModal();
      }
    }

    return { open };
  }
  root.FORK_CONSOLE_STORE_PAGE = { create };
})(window);
