'use strict';
// [FORK] Tema Console: visualização alternativa "Vitrine" para a aba Plataformas.
// Carregada sob demanda quando o usuário alterna de Grade para Vitrine (atalho X ou botão no topo).
// Usa exclusivamente as plataformas já existentes na Biblioteca e nunca inicia jogo direto (regra D11).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  // Mesma ordenação da Grade: plataformas com jogos -> vazias (ex. Jogos Locais sem pastas) -> Todos os jogos.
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
    }).slice(0, 8);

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
    const { stats, sec30, metaOf, nameOf, fmtHours, coverOf, ico, platLogoOf, y3d } = opts;
    const sum = platformSummary(p, stats, fmtHours);
    const s30 = (sec30 && sec30[p.id]) || 0;
    const s30Label = s30 ? fmtHours(s30) : '';
    const m = metaOf ? metaOf(p) : {};
    const title = nameOf ? nameOf(p) : (p.name || p.id);
    const isLocalEmpty = p.id === 'local' && sum.totalGames === 0;

    const gamesSub = sum.installedCount !== sum.totalGames
      ? t('{a} instalados de {b}', { a: sum.installedCount, b: sum.totalGames })
      : (sum.playedCount ? t({ one: '1 jogado', other: '{n} jogados' }, { n: sum.playedCount }) : t('Nenhum jogado ainda'));

    const hoursSub = s30Label ? t('{s} nos últimos 30 dias', { s: s30Label }) : (sum.totalSec ? t('Total acumulado') : t('Sem tempo registrado'));

    const recentTitle = sum.hasRecentPlayed ? t('Últimos jogos nesta plataforma') : t('Jogos nesta plataforma');
    const recentHtml = sum.recentGames.length
      ? `<div class="fkps-recent-row" role="list" aria-label="${esc(recentTitle)}">${sum.recentGames.map((g, i) => {
        const cov = coverOf ? coverOf(g) : '';
        const sh = g._realShelf || p;
        const logo = (p.id === 'all' || p.isVirtualAll) && platLogoOf ? platLogoOf(sh, g) : '';
        const gStat = stats && stats[g.id];
        const gHours = fmtHours(gStat && gStat.totalSec);
        const gLast = gStat && gStat.lastMs ? formatRelativeSession(gStat.lastMs) : '';
        const subLine = gLast || gHours || t('Não jogado');
        const fallbackInner = root.FORK_DEFAULT_COVERS
          ? root.FORK_DEFAULT_COVERS.html(g.title)
          : `<span class="fkl-cover-fallback">${esc(g.title)}</span>`;
        return `<button type="button" class="fkps-game" role="listitem" data-ps-gi="${i}" data-ps-plat="${esc(p.id)}"
          data-fx data-fx-group="content" data-fx-id="ps-game-${esc(g.id)}"
          data-fx-hints="ok:${t('Ver detalhes')};x:${t('Ver em grade')};ltrt:${t('Aba')};back:${t('Ir para a barra')}"
          aria-label="${esc(g.title)}, ${esc(subLine)}">
          <span class="fkps-game-cover">${fallbackInner}${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : ''}</span>
          <span class="fkps-game-title">${esc(g.title)}</span>
          <span class="fkps-game-sub">${esc(subLine)}</span>
        </button>`;
      }).join('')}</div>`
      : isLocalEmpty
        ? `<div class="fkps-empty-box"><p class="fkps-empty-txt">${t('Escolha as pastas onde ficam seus jogos de PC para o Orbitals encontrar automaticamente.')}</p><button type="button" class="fkc-btn" data-local-act="folders" data-fx data-fx-group="content" data-fx-id="ps-local-add" data-fx-hints="ok:${t('Adicionar pasta')};back:${t('Ir para a barra')}">${t('Adicionar pasta')}</button></div>`
        : `<p class="fkps-empty-txt">${t('Nenhum jogo nesta plataforma ainda.')}</p>`;

    return {
      sum,
      meta: m,
      html: `
        <div class="fkps-info">
          <div class="fkps-identity">
            <h1 class="fkps-title">${esc(title)}</h1>
            <button type="button" class="fkc-btn fkps-open-btn" data-plat-open="${esc(p.id)}" data-fx data-fx-group="content" data-fx-id="ps-open-${esc(p.id)}" data-fx-hints="ok:${t('Abrir plataforma')};x:${t('Ver em grade')};ltrt:${t('Aba')};back:${t('Ir para a barra')}${y3d || ''}">${t('Abrir biblioteca')}</button>
          </div>
          <div class="fkps-stats" aria-label="${t('Resumo da plataforma')}">
            <div class="fkps-stat">
              <span class="fkps-stat-k">${ico ? ico('game') : ''}${t('Total de jogos')}</span>
              <span class="fkps-stat-v">${t({ one: '1 jogo', other: '{n} jogos' }, { n: sum.totalGames })}</span>
              <span class="fkps-stat-s">${esc(gamesSub)}</span>
            </div>
            <div class="fkps-stat">
              <span class="fkps-stat-k">${ico ? ico('clock') : ''}${t('Horas na plataforma')}</span>
              <span class="fkps-stat-v">${esc(sum.totalHoursLabel)}</span>
              <span class="fkps-stat-s">${esc(hoursSub)}</span>
            </div>
            <div class="fkps-stat fkps-stat-wide">
              <span class="fkps-stat-k">${ico ? ico('trophy') : ''}${t('Última sessão')}</span>
              <span class="fkps-stat-v">${esc(sum.lastGame ? sum.lastGame.title : t('Nenhuma sessão'))}</span>
              <span class="fkps-stat-s">${esc(sum.lastGame ? sum.lastWhen : t('Jogue algo para registrar'))}</span>
            </div>
          </div>
        </div>
        <section class="fkps-recent" aria-label="${esc(recentTitle)}">
          <div class="fkps-recent-head">
            <h2 class="fkps-recent-title">${esc(recentTitle)}</h2>
            ${sum.totalGames > sum.recentGames.length ? `<span class="fkps-recent-hint">${t('Mostrando {a} de {b} · Aperte A na plataforma para ver todos', { a: sum.recentGames.length, b: sum.totalGames })}</span>` : ''}
          </div>
          ${recentHtml}
        </section>`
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
    let currentRecent = [];

    const updateRecentCache = plat => {
      const sum = platformSummary(plat, opts.stats, opts.fmtHours);
      currentRecent = sum.recentGames;
      return sum;
    };
    if (byId.has(activeId)) updateRecentCache(byId.get(activeId));

    const bindPanelActions = () => {
      const openBtn = rootEl.querySelector('[data-plat-open]');
      if (openBtn) openBtn.addEventListener('click', () => opts.openPlatform(openBtn.getAttribute('data-plat-open')));
      rootEl.querySelectorAll('[data-ps-gi]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-ps-gi'));
          const g = currentRecent[idx];
          const p = byId.get(activeId);
          if (g && opts.openGameEntry) opts.openGameEntry(g, g._realShelf || p);
        });
      });
      rootEl.querySelectorAll('[data-local-act]').forEach(b => b.addEventListener('click', () => {
        const act = b.getAttribute('data-local-act');
        if (root.FORK_LOCAL_LIB && root.FORK_LOCAL_LIB.openModal) root.FORK_LOCAL_LIB.openModal(act, { autoScan: act === 'scan' });
      }));
    };
    bindPanelActions();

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
        if (scrollCard && card.scrollIntoView) {
          try { card.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (_) { card.scrollIntoView(); }
        }
      }
      if (!changed) return;
      const p = byId.get(id);
      const panel = renderPanelInner(p, opts);
      currentRecent = panel.sum.recentGames;
      const panelEl = rootEl.querySelector('.fkps-panel');
      if (panelEl) panelEl.innerHTML = panel.html;
      const bgEl = rootEl.querySelector('.fkps-bg');
      if (bgEl) {
        const bgUrl = backdropUrlOf(p, currentRecent, opts.realArtOf, panel.meta);
        const cardBg = (panel.meta && panel.meta.cardBg) || 'linear-gradient(160deg, #1b2230 0%, #10131a 100%)';
        bgEl.style.background = cardBg;
        bgEl.innerHTML = `${bgUrl ? `<img class="fkps-bg-img" src="${esc(bgUrl)}" alt="" decoding="async" onerror="this.remove()">` : ''}<div class="fkps-bg-scrim"></div>`;
      }
      bindPanelActions();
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

    // Centraliza o card inicial no strip sem animação brusca
    const initCard = rootEl.querySelector('.fkps-card.is-active');
    if (initCard && initCard.scrollIntoView) {
      try { initCard.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (_) {}
    }

    return {
      getActiveId: () => activeId,
      setActive,
      syncFocus: onFocusSync,
      handleAction: (act, engine) => {
        const f = engine && engine.focused && engine.focused();
        if (act === 'ok' && f && f.hasAttribute('data-ps-gi')) {
          f.click();
          return true;
        }
        if (act === 'ok' && f && f.hasAttribute('data-plat-open')) {
          f.click();
          return true;
        }
        if (act === 'down' && f && f.classList && f.classList.contains('fkps-card')) {
          const target = rootEl.querySelector('.fkps-game') || rootEl.querySelector('[data-local-act]') || rootEl.querySelector('[data-plat-open]');
          if (target && engine) { engine.focus(target, 'move'); return true; }
        }
        if (act === 'up' && f && (f.classList.contains('fkps-game') || f.hasAttribute('data-plat-open') || f.hasAttribute('data-local-act'))) {
          const card = rootEl.querySelector(`.fkps-card[data-plat="${CSS.escape(activeId)}"]`) || rootEl.querySelector('.fkps-card');
          if (card && engine) { engine.focus(card, 'move'); return true; }
        }
        return false;
      }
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
