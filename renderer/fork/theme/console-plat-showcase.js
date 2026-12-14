'use strict';
// [FORK] Tema Console: visualização alternativa "Vitrine" para a aba Plataformas.
// Tela única sem rolagem: fita horizontal esquerda->direita com o cartão focado maior + barra Abrir,
// informações de acesso com ícones padrão do Orbitals à esquerda (jogos, horas, mais jogado) e
// mini-capas de "Últimos jogados" à direita apenas como prévia visual (única ação: A Abrir).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m));
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  // Mesma ordenação da Grade: plataformas com jogos -> vazias -> Todos os jogos.
  function flattenPlatforms(groups) {
    const flat = [];
    let allItem = null;
    for (const gr of groups || []) {
      for (const p of (gr && gr.items) || []) {
        if (!p) continue;
        if (p.id === 'all' || p.isVirtualAll) allItem = p;
        else flat.push(p);
      }
    }
    const empty = flat.filter(p => !(p.games && p.games.length));
    if (empty.length) {
      for (const p of empty) flat.splice(flat.indexOf(p), 1);
      flat.push(...empty);
    }
    if (allItem) flat.push(allItem);
    return flat;
  }

  function formatRelativeSession(ms, nowMs) {
    const ts = Number(ms) || 0;
    if (!ts) return t('Nenhuma sessão');
    const now = Number(nowMs) || Date.now();
    const diff = Math.max(0, now - ts);
    const min = Math.floor(diff / 60000);
    if (min < 2) return t('Agora há pouco');
    if (min < 60) return t('Há {n} min', { n: min });
    const hours = Math.floor(min / 60);
    if (hours < 24) return t('Há {n} h', { n: hours });
    const days = Math.floor(hours / 24);
    if (days === 1) return t('Ontem');
    if (days < 30) return t('Há {n} dias', { n: days });
    try {
      return new Date(ts).toLocaleDateString(root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (_) {
      return t('Há {n} dias', { n: days });
    }
  }

  function platformSummary(p, stats, fmtHours, nowMs) {
    const stMap = stats || {};
    const games = ((p && p.games) || []).filter(g => g && g.kind !== 'random');
    let totalSec = 0;
    let playedCount = 0;
    let installedCount = 0;
    let lastGame = null;
    let lastMs = 0;
    let mostPlayedGame = null;
    let mostPlayedSec = 0;

    for (const g of games) {
      if (g.installed !== false) installedCount++;
      const s = stMap[g.id];
      const sec = Number(s && s.totalSec) || 0;
      const lm = Number(s && s.lastMs) || 0;
      totalSec += sec;
      if (sec > 0 || lm > 0) playedCount++;
      if (lm > lastMs) {
        lastMs = lm;
        lastGame = g;
      }
      if (sec > mostPlayedSec) {
        mostPlayedSec = sec;
        mostPlayedGame = g;
      }
    }

    const recentGames = games.slice().sort((a, b) => {
      const sa = stMap[a.id] || {};
      const sb = stMap[b.id] || {};
      const la = Number(sa.lastMs) || 0;
      const lb = Number(sb.lastMs) || 0;
      if (lb !== la) return lb - la;
      const ta = Number(sa.totalSec) || 0;
      const tb = Number(sb.totalSec) || 0;
      if (tb !== ta) return tb - ta;
      return byName(a.title, b.title);
    }).slice(0, 5);

    const fmt = typeof fmtHours === 'function' ? fmtHours : (sec => {
      const s = Math.max(0, Math.round(Number(sec) || 0));
      if (!s) return '';
      if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
      const h = s / 3600;
      return `${h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)} h`;
    });

    const totalHoursLabel = fmt(totalSec) || '0 h';
    const lastWhen = formatRelativeSession(lastMs, nowMs);
    const lastSessionLabel = lastGame ? `${lastWhen} · ${lastGame.title}` : t('Nenhuma sessão ainda');
    const mostPlayedHours = mostPlayedSec ? fmt(mostPlayedSec) : '';
    const mostPlayedLabel = mostPlayedGame
      ? (mostPlayedHours ? `${mostPlayedGame.title} (${mostPlayedHours})` : mostPlayedGame.title)
      : '';

    return {
      totalGames: games.length,
      installedCount,
      playedCount,
      totalSec,
      totalHoursLabel,
      lastGame,
      lastMs,
      lastWhen,
      lastSessionLabel,
      mostPlayedGame,
      mostPlayedSec,
      mostPlayedLabel,
      hasRecentPlayed: lastMs > 0,
      recentGames
    };
  }

  function heroArtOf(g, realArtOf) {
    if (!g) return '';
    const a = g.art || {};
    const inf = g.info || {};
    const wide = a.hero || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || '';
    if (wide) return wide;
    return typeof realArtOf === 'function' ? (realArtOf(g) || '') : (a.front || '');
  }

  function backdropUrlOf(p, recentGames, realArtOf, meta) {
    for (const g of recentGames || []) {
      const u = heroArtOf(g, realArtOf);
      if (u) return u;
    }
    if (meta && meta.cardArt) return meta.cardArt;
    return '';
  }

  function renderPanelInner(p, opts) {
    const { stats, metaOf, nameOf, fmtHours, coverOf, ico } = opts;
    const sum = platformSummary(p, stats, fmtHours);
    const m = metaOf ? metaOf(p) : {};
    const title = nameOf ? nameOf(p) : (p.name || p.id);
    const extraCount = Math.max(0, sum.totalGames - sum.recentGames.length);
    const recentLabel = sum.hasRecentPlayed ? t('Últimos jogados') : t('Jogos na plataforma');

    const coversHtml = sum.recentGames.length
      ? `<div class="fkps-mini-row" aria-hidden="true">${sum.recentGames.map(g => {
          const cov = coverOf ? coverOf(g) : '';
          const fallbackInner = root.FORK_DEFAULT_COVERS
            ? root.FORK_DEFAULT_COVERS.html(g.title)
            : `<span class="fkl-cover-fallback">${esc(g.title)}</span>`;
          return `<div class="fkps-mini-cover" title="${esc(g.title)}">${fallbackInner}${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</div>`;
        }).join('')}${extraCount > 0 ? `<span class="fkps-mini-more">+${extraCount}</span>` : ''}</div>`
      : '';

    return {
      sum,
      meta: m,
      html: `
        <div class="fkps-bar">
          <div class="fkps-info-left">
            <h1 class="fkps-title">${esc(title)}</h1>
            <div class="fkps-metrics" aria-label="${t('Resumo da plataforma')}">
              <span class="fkps-metric" title="${t('Total de jogos')}">${ico ? ico('game') : ''}<b>${sum.totalGames}</b></span>
              <span class="fkps-metric" title="${t('Tempo jogado')}">${ico ? ico('clock') : ''}<b>${esc(sum.totalHoursLabel)}</b></span>
              ${sum.mostPlayedLabel ? `<span class="fkps-metric fkps-metric-top" title="${t('Mais jogado')}">${ico ? ico('trophy') : ''}<span class="fkps-metric-lbl">${t('Mais jogado')}:</span><b>${esc(sum.mostPlayedLabel)}</b></span>` : ''}
            </div>
          </div>
          ${coversHtml ? `<div class="fkps-recent-right"><span class="fkps-recent-lbl">${esc(recentLabel)}</span>${coversHtml}</div>` : ''}
        </div>`
    };
  }

  function renderHtml(opts) {
    const flat = flattenPlatforms(opts.groups);
    if (!flat.length) return '';
    const activeId = (opts.activeId && flat.some(p => p.id === opts.activeId))
      ? opts.activeId
      : ((flat[0] && flat[0].games && flat[0].games.length && flat[0].id) || opts.firstId || flat[0].id);
    const activePlat = flat.find(p => p.id === activeId) || flat[0];
    const panel = renderPanelInner(activePlat, opts);
    const bgUrl = backdropUrlOf(activePlat, panel.sum.recentGames, opts.realArtOf, panel.meta);
    const cardBg = (panel.meta && panel.meta.cardBg) || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';

    const stripHtml = flat.map(p => {
      const m = opts.metaOf ? opts.metaOf(p) : {};
      const bg = m.cardBg || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';
      const sc = opts.spineCount ? opts.spineCount(p, opts.ctx) : { c: { installed: (p.games || []).length }, txt: '' };
      const isAct = p.id === activePlat.id;
      return `<button type="button" class="fkps-card${isAct ? ' is-active' : ''}" role="listitem" data-plat="${esc(p.id)}"
        data-fx data-fx-group="content" data-fx-id="spine-${esc(p.id)}"${isAct ? ' data-fx-default' : ''}
        data-fx-hints="ok:${t('Abrir')};x:${t('Ver em grade')};ltrt:${t('Aba')};back:${t('Ir para a barra')}${opts.y3d || ''}"
        aria-label="${esc(opts.nameOf ? opts.nameOf(p) : p.name)}, ${esc(sc.txt)}">
        <span class="fkl-plat-cover fkps-card-cover" style="background:${esc(bg)}">
          ${opts.platCardVisual ? opts.platCardVisual(p, m) : ''}
          <span class="fkl-plat-count">${opts.ico ? opts.ico('game') : ''}${sc.c.installed}</span>
          <span class="fkps-open-bar" aria-hidden="true">${t('Abrir')}</span>
        </span>
      </button>`;
    }).join('');

    return `
      <div class="fkps" data-fkps-active="${esc(activePlat.id)}">
        <div class="fkps-bg" style="background:${esc(cardBg)}" aria-hidden="true">
          ${bgUrl ? `<img class="fkps-bg-img" src="${esc(bgUrl)}" alt="" decoding="async" onerror="this.remove()">` : ''}
          <div class="fkps-bg-scrim"></div>
        </div>
        <div class="fkps-strip-wrap">
          <div class="fkps-strip" role="list" aria-label="Plataformas">${stripHtml}</div>
        </div>
        <div class="fkps-panel">${panel.html}</div>
      </div>`;
  }

  function bind(wrap, opts) {
    const rootEl = wrap && wrap.querySelector('.fkps');
    if (!rootEl) return null;
    const flat = flattenPlatforms(opts.groups);
    const byId = new Map(flat.map(p => [p.id, p]));
    let activeId = rootEl.getAttribute('data-fkps-active') || (flat[0] && flat[0].id) || '';

    const setActive = (id, scrollCard) => {
      if (!id || !byId.has(id)) return;
      const changed = id !== activeId;
      activeId = id;
      rootEl.setAttribute('data-fkps-active', id);
      if (opts.onActiveChange) opts.onActiveChange(id);
      const card = rootEl.querySelector(`.fkps-card[data-plat="${CSS.escape(id)}"]`);
      rootEl.querySelectorAll('.fkps-card.is-active').forEach(c => { if (c !== card) c.classList.remove('is-active'); });
      if (card) {
        card.classList.add('is-active');
        if (scrollCard) {
          const strip = rootEl.querySelector('.fkps-strip');
          if (strip) {
            const left = Math.max(0, card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2);
            try { strip.scrollTo({ left, behavior: 'smooth' }); } catch (_) { strip.scrollLeft = left; }
          }
        }
      }
      if (!changed) return;
      const p = byId.get(id);
      const panel = renderPanelInner(p, opts);
      const panelEl = rootEl.querySelector('.fkps-panel');
      if (panelEl) panelEl.innerHTML = panel.html;
      const bgEl = rootEl.querySelector('.fkps-bg');
      if (bgEl) {
        const bgUrl = backdropUrlOf(p, panel.sum.recentGames, opts.realArtOf, panel.meta);
        const cardBg = (panel.meta && panel.meta.cardBg) || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';
        bgEl.style.background = cardBg;
        bgEl.innerHTML = `${bgUrl ? `<img class="fkps-bg-img" src="${esc(bgUrl)}" alt="" decoding="async" onerror="this.remove()">` : ''}<div class="fkps-bg-scrim"></div>`;
      }
    };

    rootEl.querySelectorAll('.fkps-card[data-plat]').forEach(btn => {
      const id = btn.getAttribute('data-plat');
      btn.addEventListener('click', () => opts.openPlatform(id));
      btn.addEventListener('focus', () => setActive(id, true));
      btn.addEventListener('mouseenter', () => setActive(id, false));
    });

    const onFocusSync = () => {
      const f = opts.engine && opts.engine.focused && opts.engine.focused();
      if (f && f.classList && f.classList.contains('fkps-card')) {
        setActive(f.getAttribute('data-plat'), true);
      }
    };

    const initCard = rootEl.querySelector('.fkps-card.is-active');
    const initStrip = rootEl.querySelector('.fkps-strip');
    if (initCard && initStrip) {
      initStrip.scrollLeft = Math.max(0, initCard.offsetLeft - (initStrip.clientWidth - initCard.offsetWidth) / 2);
    }

    return {
      getActiveId: () => activeId,
      setActive,
      syncFocus: onFocusSync,
      handleAction: () => false
    };
  }

  const api = {
    flattenPlatforms,
    formatRelativeSession,
    platformSummary,
    backdropUrlOf,
    renderHtml,
    bind
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_PLAT_SHOWCASE = api;
})(typeof window !== 'undefined' ? window : globalThis);
