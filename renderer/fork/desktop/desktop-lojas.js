// [FORK] IMPORTAR-LOJAS-PLAN (D1, D2, D3, D16, D17), rodada B: jogos da Steam que não estão instalados no Desktop.
// Sob demanda junto com o CSS do Desktop (recomp-hub.js, FORK_DESKTOP_CSS). Carrega util/lojas-rules.js se faltar e
// decora as telas Biblioteca (cards por loja) e de cada biblioteca (controle, capa apagada, selos Não instalado e Novo).
(function (root) {
  const LR = () => root.FORK_LOJAS_RULES || (typeof require === 'function' ? require('../util/lojas-rules.js') : null);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICO_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
  const isInst = g => !g || g.installed !== false;
  // t() do núcleo; no node (testes) cai no texto pt com os parâmetros e o plural resolvidos
  const t = (k, p) => {
    if (root.FORK_I18N) return root.FORK_I18N.t(k, p);
    if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other;
    return p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k;
  };
  const jogos = n => t({ one: '1 jogo', other: '{n} jogos' }, { n });
  const novos = n => t({ one: '1 novo', other: '{n} novos' }, { n });

  // Mesma forma do allGamesFlat do recomp-hub, a partir das plataformas completas (com não instalados).
  function flatten(platforms, meta) {
    const seen = new Set(), out = [];
    for (const sh of platforms || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || !Array.isArray(sh.games)) continue;
      const m = (meta && meta[sh.id]) || { name: sh.name, short: sh.name };
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || seen.has(g.id)) continue;
        seen.add(g.id);
        out.push({ g, sh: sh._realShelf || sh, platId: sh.id, sysName: m.name || sh.name, sysShort: m.short || sh.name });
      }
    }
    return out;
  }

  function counts(items, isNew) {
    let installed = 0, nNew = 0;
    for (const x of items) { if (isInst(x.g)) installed++; if (isNew && isNew(x.g)) nNew++; }
    return { total: items.length, installed, hidden: items.length - installed, nNew };
  }

  // Subtítulo da biblioteca aberta (telas 1, 2 e 9).
  function subLabel(c, show) {
    if (!c.hidden) return [jogos(c.total)].concat(c.nNew ? [novos(c.nNew)] : []).join(' · ');
    if (!show) return t({ one: '1 jogo instalado', other: '{n} jogos instalados' }, { n: c.installed });
    return [jogos(c.total), t('{n} instalados', { n: c.installed }), c.nNew ? novos(c.nNew) : t('{n} não instalados', { n: c.hidden })].join(' · ');
  }

  // Contagem do card na tela Biblioteca (tela 6).
  function platCountHtml(c) {
    if (c.hidden) return t('<em>{n}</em> de {total} instalados', { n: c.installed, total: c.total });
    return esc(jogos(c.total)) + (c.nNew ? ` · <em>${esc(novos(c.nNew))}</em>` : '');
  }

  function toggleHtml(on, n) {
    return `<button type="button" class="dkl-tg${on ? ' on' : ''}" data-dkl-show="${on ? 0 : 1}" aria-pressed="${on}"><span class="dkl-sw" aria-hidden="true"></span>${t('Mostrar não instalados')}<span class="dkl-n">${n}</span></button>`;
  }

  function badgeHtml(loja) {
    return `<button type="button" class="dkl-badge" data-dkl-install="1" title="${esc(loja ? t('Instalar pela {loja}', { loja }) : t('Instalar'))}">${ICO_DL}<span class="dkl-d">${t('Não instalado')}</span><span class="dkl-h">${t('Instalar')}</span></button>`;
  }

  const show = (ctx, id) => !!(ctx && ctx.getShowNotInstalled && ctx.getShowNotInstalled(id));
  const fullFlat = ctx => flatten(ctx && ctx.getStorePlatformsFull ? ctx.getStorePlatformsFull() : [], ctx && ctx.getPlatformMeta ? ctx.getPlatformMeta() : null);
  // Toda a Biblioteca conta o jogo repetido em duas lojas uma vez só (D9); a loja conta os dela
  const inLib = (items, id, ctx) => (id !== 'all' ? items.filter(x => x.platId === id) : ctx && ctx.oneCard ? ctx.oneCard(items, x => x.g) : items);

  // Lista que a grade da biblioteca usa: completa, com os não instalados só se a preferência da biblioteca estiver ligada.
  function libAll(ctx, libId, fallback) {
    if (!ctx || !ctx.getStorePlatformsFull) return fallback;
    const on = show(ctx, libId || 'all');
    const items = fullFlat(ctx).filter(x => on || isInst(x.g));
    return !libId || libId === 'all' ? inLib(items, 'all', ctx) : items;
  }

  function decorateCardNodes(cards, byId, ctx, isNew) {
    for (const card of cards || []) {
      if (!card || card.dataset.dklDone === '1') continue;
      const g = byId.get(card.dataset.gid);
      if (!g) continue;
      card.dataset.dklDone = '1';
      const art = card.querySelector('.rc-card-art');
      if (isNew && isNew(g) && art) art.insertAdjacentHTML('beforeend', `<span class="dkl-nv">${t('Novo')}</span>`);
      // Jogos Locais (JOGOS-LOCAIS-SAUDE D5): desinstalado fica acinzentado, sem botão de instalar
      if (g.uninstalled && isInst(g)) {
        card.classList.add('is-ni', 'is-gone');
        if (art) art.insertAdjacentHTML('beforeend', `<span class="dkl-badge is-gone"><span class="dkl-d">${t('Desinstalado')}</span></span>`);
        continue;
      }
      if (isInst(g)) continue;
      card.classList.add('is-ni');
      if (art) art.insertAdjacentHTML('beforeend', badgeHtml(LR().storeName(g)));
      const s = card.querySelector('.rc-card-sub');
      if (s) s.innerHTML = `<span>${esc(g.source === 'steam' ? t('Na sua conta Steam') : t('Na sua conta da loja'))}</span>`;
      const b = card.querySelector('[data-dkl-install]');
      if (b) b.addEventListener('click', e => { e.stopPropagation(); if (ctx.installGame) ctx.installGame(g); });
    }
  }

  function decorateLibrary(mainEl, ctx, libId, searching) {
    const items = inLib(fullFlat(ctx), libId, ctx);
    if (!items.length) return;
    const isNew = ctx.isNewGame ? g => ctx.isNewGame(g) : null;
    const c = counts(items, isNew), on = show(ctx, libId);
    const hasEpicBar = !!mainEl.querySelector('.fkdl-toolbar');
    const sub = mainEl.querySelector('.rcd-lib-head .rcd-sub');
    if (sub && !searching && !hasEpicBar) sub.textContent = subLabel(c, on);
    if (c.hidden && !hasEpicBar) {
      const chips = libId === 'all' && mainEl.querySelector('.rcd-chips');
      if (chips) {
        const byPlat = {};
        for (const x of fullFlat(ctx)) if (on || isInst(x.g)) byPlat[x.platId] = (byPlat[x.platId] || 0) + 1;
        chips.querySelectorAll('[data-lsys]').forEach(b => {
          const n = b.querySelector('.rcd-chip-n');
          const k = b.dataset.lsys === 'all' ? (on ? c.total : c.installed) : (byPlat[b.dataset.lsys] || 0);
          if (!k) b.remove(); else if (n) n.textContent = k; // loja só com não instalados some com o controle desligado
        });
        chips.insertAdjacentHTML('beforeend', `<span class="dkl-sep" aria-hidden="true"></span>${toggleHtml(on, c.hidden)}`);
      } else {
        const head = mainEl.querySelector('.rcd-lib-head');
        if (head) head.insertAdjacentHTML('afterend', `<div class="dkl-row">${toggleHtml(on, c.hidden)}${on ? `<span class="dkl-hint">${libId === 'steam' ? t('Instalar abre a Steam no jogo escolhido.') : t('Instalar abre a loja no jogo escolhido.')}</span>` : ''}</div>`);
      }
      const tg = mainEl.querySelector('[data-dkl-show]');
      if (tg) tg.addEventListener('click', () => ctx.setShowNotInstalled(libId, tg.dataset.dklShow === '1'));
    }
    const byId = new Map(items.map(x => [x.g.id, x.g]));
    decorateCardNodes(mainEl.querySelectorAll('.rc-card[data-gid]'), byId, ctx, isNew);
  }

  function decorateCards(cards, ctx, libId) {
    if (!cards || !cards.length || !ctx || !ctx.getStorePlatformsFull || !LR()) return;
    const items = inLib(fullFlat(ctx), libId || 'all');
    if (!items.length) return;
    const isNew = ctx.isNewGame ? g => ctx.isNewGame(g) : null;
    const byId = new Map(items.map(x => [x.g.id, x.g]));
    decorateCardNodes(cards, byId, ctx, isNew);
  }

  function decoratePlatforms(mainEl, ctx) {
    const all = fullFlat(ctx);
    const isNew = ctx.isNewGame ? g => ctx.isNewGame(g) : null;
    const tot = counts(inLib(all, 'all', ctx), isNew);
    mainEl.querySelectorAll('[data-rcplat]').forEach(card => {
      const n = card.querySelector('.rcd-plat-count');
      const items = inLib(all, card.dataset.rcplat || 'all', ctx);
      if (n && items.length) n.innerHTML = platCountHtml(counts(items, isNew));
    });
    const sub = mainEl.querySelector('.rcd-head .rcd-sub');
    if (sub && tot.hidden) sub.textContent = sub.textContent.replace(/·.*$/, `· ${t({ one: '1 jogo, {i} instalados', other: '{n} jogos, {i} instalados' }, { n: tot.total, i: tot.installed })}`);
  }

  // Chamado pelo recomp-hub depois de cada desenho da área principal.
  function decorate(mainEl, tab, ctx, state) {
    if (!mainEl || !ctx || !ctx.getStorePlatformsFull || !LR()) return;
    if (tab === 'library') decorateLibrary(mainEl, ctx, (state && state.libFilterSys) || 'all', !!(state && String(state.libSearch || '').trim()));
    else if (tab === 'platforms') decoratePlatforms(mainEl, ctx);
  }

  // Garante util/lojas-rules.js e acorda o estado por conta (a preferência e o selo Novo moram nele).
  let ready = null;
  function ensure(ctx) {
    if (!ready) {
      const add = src => new Promise(resolve => {
        const n = document.createElement('script');
        n.src = src;
        n.onload = n.onerror = () => resolve();
        document.head.appendChild(n);
      });
      ready = (root.FORK_MESMO_JOGO ? Promise.resolve() : add('fork/util/mesmo-jogo.js')).then(() => (LR() ? null : add('fork/util/lojas-rules.js')));
    }
    return ready.then(() => { if (ctx && ctx.getShowNotInstalled) ctx.getShowNotInstalled('all'); });
  }

  const api = { flatten, fullFlat, counts, subLabel, platCountHtml, toggleHtml, libAll, decorate, decorateCards, ensure };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_DESKTOP_LOJAS = api;
})(typeof window !== 'undefined' ? window : globalThis);
