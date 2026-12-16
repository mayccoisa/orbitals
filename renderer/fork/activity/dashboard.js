'use strict';
// [FORK] Tela e modal de Atividade: visão geral, mapa, top 5 e sessões.

window.FORK_ACTIVITY = (() => {
  const esc = window.FORK_ESC;
  const SV = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">';
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const loc = () => window.FORK_I18N && FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR';

  function fmtDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s > 0 ? `${s}s` : '0m';
    const mins = Math.floor(s / 60);
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    if (hrs === 0) return `${remM}m`;
    return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
  }

  function fmtDateTime(ms) {
    if (!ms) return t('Nunca');
    try {
      const d = new Date(ms);
      return d.toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }

  function fmtTimeRange(startMs, endMs) {
    try {
      const f = ms => new Date(ms).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
      return `${f(startMs)} → ${f(endMs || startMs)}`;
    } catch { return ''; }
  }

  function fmtAgo(ms) {
    if (!ms) return '';
    const diffDays = Math.floor((Date.now() - ms) / 86400e3);
    if (diffDays <= 0) return t('Hoje');
    if (diffDays === 1) return t('Ontem');
    if (diffDays < 30) return t('Há {n} dias', { n: diffDays });
    const m = Math.floor(diffDays / 30);
    return t({ one: 'Há 1 mês', other: 'Há {n} meses' }, { n: m });
  }

  function renderStackedChart(buckets, avgSecPerDay) {
    if (!buckets || !buckets.length) return `<div style="color:#94a3b8;font-size:13px;padding:18px 0">${t('Sem sessões registradas nesse período.')}</div>`;
    const maxSec = Math.max(1800, ...buckets.map(b => b.totalSec || 0));
    const W = 780;
    const H = 195;
    const padL = 48;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const step = chartW / buckets.length;
    const barW = Math.max(3, Math.min(20, step * 0.68));
    const showEvery = buckets.length > 45 ? 10 : 3;

    const yTicks = [
      { v: maxSec, y: padT + 4, lbl: fmtDuration(maxSec) },
      { v: Math.round(maxSec / 2), y: padT + chartH / 2 + 3, lbl: fmtDuration(Math.round(maxSec / 2)) },
      { v: 0, y: padT + chartH + 3, lbl: '0m' }
    ];

    const gridLines = yTicks.map(t => `
      <line x1="${padL}" y1="${(t.y - 3).toFixed(1)}" x2="${W - padR}" y2="${(t.y - 3).toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      <text x="${padL - 8}" y="${t.y.toFixed(1)}" text-anchor="end" fill="#64748b" font-size="10.5">${esc(t.lbl)}</text>
    `).join('');

    const bars = buckets.map((b, i) => {
      const x = padL + i * step + (step - barW) / 2;
      const totH = b.totalSec > 0 ? Math.max(4, (b.totalSec / maxSec) * chartH) : 0;
      const conH = b.consoleSec > 0 ? Math.max(3, (b.consoleSec / maxSec) * chartH) : 0;
      const pcH = b.pcSec > 0 ? Math.max(3, totH - conH) : 0;
      const yBase = padT + chartH;
      const lbl = (i % showEvery === 0 || i === buckets.length - 1)
        ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-size="10">${esc(b.label)}</text>`
        : '';

      let rects = '';
      if (conH > 0) {
        rects += `<rect x="${x.toFixed(1)}" y="${(yBase - conH).toFixed(1)}" width="${barW.toFixed(1)}" height="${conH.toFixed(1)}" rx="3" fill="#7dd3fc"/>`;
      }
      if (pcH > 0) {
        const yTop = yBase - conH - pcH;
        rects += `<rect x="${x.toFixed(1)}" y="${Math.max(padT, yTop).toFixed(1)}" width="${barW.toFixed(1)}" height="${pcH.toFixed(1)}" rx="3" fill="#f3efe8"/>`;
      }
      return `<g><title>${esc(b.label)}: ${esc(fmtDuration(b.totalSec))} (PC: ${esc(fmtDuration(b.pcSec))} · Consoles: ${esc(fmtDuration(b.consoleSec))})</title>${rects}${lbl}</g>`;
    }).join('');

    const avgY = avgSecPerDay > 0 ? Math.max(padT + 6, padT + chartH - (avgSecPerDay / maxSec) * chartH) : -1;
    const avgLine = avgY > 0 ? `
      <line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${W - padR}" y2="${avgY.toFixed(1)}" stroke="rgba(243,239,232,0.45)" stroke-width="1.2" stroke-dasharray="4 4"/>
    ` : '';
    const avgLegend = avgSecPerDay > 0
      ? `<span style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;color:rgba(245,242,238,0.82);font-weight:500"><i style="width:14px;height:0;border-top:1.5px dashed rgba(243,239,232,0.55);display:inline-block"></i>${t('Média {tempo}/dia', { tempo: esc(fmtDuration(avgSecPerDay)) })}</span>`
      : '';

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:205px;display:block">${gridLines}${bars}${avgLine}</svg>
      <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:8px;font-size:12px;color:rgba(245,242,238,0.62)">
        <span style="display:inline-flex;align-items:center;gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:#f3efe8;display:inline-block"></i>${t('PC / Lojas')}</span>
        <span style="display:inline-flex;align-items:center;gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:#7dd3fc;display:inline-block"></i>${t('Consoles / Emuladores')}</span>
        ${avgLegend}
      </div>
    `;
  }

  let modalEl = null;
  let hostEl = null;
  let hostCtx = null;
  let state = { days: 30, topMode: 'period', systemId: '', gameId: '', statusMsg: '', storeData: null };

  function isOpen() { return !!modalEl; }

  function close() {
    if (modalEl) { modalEl.remove(); modalEl = null; }
  }

  function indexLibraryGames(ctx) {
    const byId = new Map();
    const byNormTitle = new Map();
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    let totalGames = 0;
    const shelves = (ctx && ctx.getShelves ? ctx.getShelves() : (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getShelves ? window.BS_FORK_BRIDGE.getShelves() : [])) || [];
    for (const sh of shelves) {
      if (!sh || sh.id === 'home' || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random') continue;
        totalGames++;
        const entry = { g, sh };
        byId.set(g.id, entry);
        const nt = norm(g.title);
        if (nt && !byNormTitle.has(nt)) byNormTitle.set(nt, entry);
      }
    }
    return { byId, byNormTitle, totalGames, norm };
  }

  function coverFor(gameRef, ctx) {
    if (!gameRef || !gameRef.g) return '';
    if (ctx && ctx.getCoverUrl) return ctx.getCoverUrl(gameRef.g) || '';
    if (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getCoverUrl) return window.BS_FORK_BRIDGE.getCoverUrl(gameRef.g) || '';
    const g = gameRef.g;
    return (g.art && (g.art.front || g.art.hero || g.art.icon)) || '';
  }

  async function buildContent(container, ctx, isModal) {
    const forkApi = window.boxshelf && window.boxshelf.fork;
    if (!forkApi || !container) return;

    const [rich, metaRes, detected] = await Promise.all([
      forkApi.activityRich ? forkApi.activityRich({ days: state.days }) : Promise.resolve(null),
      forkApi.platformMetaGet(),
      forkApi.detectPlaynite ? forkApi.detectPlaynite() : Promise.resolve(null)
    ]);
    const r = rich || { totalSec: 0, totalSessions: 0, monthSec: 0, twoWeeksSec: 0, avgSecPerDay: 0, buckets: [], topGamesPeriod: [], topGamesAll: [], platforms: [], recentSessions: [] };
    const pMeta = (metaRes && metaRes.meta) || {};
    const platName = id => (pMeta[id] && pMeta[id].name) || String(id || '').toUpperCase();
    const lib = indexLibraryGames(ctx);
    const findGame = (id, title) => lib.byId.get(id) || lib.byNormTitle.get(lib.norm(title)) || null;

    const curYear = r.year || new Date().getFullYear();
    const topPeriod = r.topGamesPeriod || [];
    const topYear = r.topGamesYear || [];
    const topAll = r.topGamesAll || [];
    const effMode = (state.topMode === 'period' && !topPeriod.length)
      ? (topYear.length ? 'year' : 'all')
      : (state.topMode === 'year' && !topYear.length ? 'all' : state.topMode);
    const topGames = (effMode === 'all' ? topAll : effMode === 'year' ? topYear : topPeriod).slice(0, 5);
    const topTitle = effMode === 'all'
      ? t('Mais jogados de todos os tempos')
      : effMode === 'year'
        ? t('Mais jogados em {ano}', { ano: curYear })
        : t('Mais jogados nos últimos {n} dias', { n: state.days });

    const deviceIco = isPc => isPc
      ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#a855f7" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>`
      : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#22c55e" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M7 12h4M9 10v4"/><circle cx="15.5" cy="11" r="1" fill="#22c55e"/><circle cx="17.5" cy="13" r="1" fill="#22c55e"/></svg>`;

    container.innerHTML = `
      <div class="fk-act-layout">
        <div class="fk-act-main">
      <div class="rc-row-head" style="flex-wrap:wrap">
        <div>
              ${container.closest && container.closest('.rc-shell') ? `<h1 class="rcd-title">${t('Atividade')}</h1>` : `<h2 style="font-size:20px;margin:0;font-weight:800;color:#f8fafc">${t('Visão geral')}</h2>`}
              ${state.statusMsg ? `<div style="font-size:12.5px;color:#93c5fd;margin-top:4px">${esc(state.statusMsg)}</div>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="fk-btn small" data-act="importPlaynite" title="${detected && detected.found ? esc(detected.rootPath) : ''}">${t('Importar Playnite')}</button>
          <button type="button" class="fk-btn small" data-act="importPlayniteFolder">${t('Escolher pasta…')}</button>
              ${isModal ? `<button type="button" class="fk-btn small" data-act="close">${t('Fechar (Esc / B)')}</button>` : ''}
        </div>
      </div>

      <div class="fk-ov-kpis">
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">
                ${SV}<path d="M4 19V5M9 19V9M14 19V5M19 19l-2-12"/></svg>
            <span>${t('Jogos')}</span>
          </div>
          <div class="fk-ov-val">${lib.totalGames || r.uniqueGames || 0}</div>
        </div>
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">
                ${SV}<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
            <span>${t('Neste mês')}</span>
          </div>
          <div class="fk-ov-val">${esc(fmtDuration(r.monthSec))}</div>
        </div>
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">
                ${SV}<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>
            <span>${t('Últimas 2 semanas')}</span>
          </div>
          <div class="fk-ov-val">${esc(fmtDuration(r.twoWeeksSec))}</div>
        </div>
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">
                ${SV}<polygon points="6,4 20,12 6,20"/></svg>
            <span>${t('Sessões')}</span>
          </div>
          <div class="fk-ov-val">${r.totalSessions || 0}</div>
        </div>
      </div>

      <section class="fk-ov-card">
        <div class="fk-card-head">
          <h3>${t('Mapa de atividade')}</h3>
          <div class="fk-seg-group">
            <button type="button" class="fk-seg-btn ${state.days === 30 ? 'active' : ''}" data-adays="30">${t('30 dias')}</button>
            <button type="button" class="fk-seg-btn ${state.days === 90 ? 'active' : ''}" data-adays="90">${t('90 dias')}</button>
          </div>
        </div>
            ${renderStackedChart(r.buckets, r.avgSecPerDay)}
      </section>

      <section class="fk-ov-card">
        <div class="fk-card-head">
          <h3>${esc(topTitle)}</h3>
          <div class="fk-seg-group">
            <button type="button" class="fk-seg-btn ${effMode === 'period' ? 'active' : ''}" data-atop="period">${t('{n} dias', { n: state.days })}</button>
            <button type="button" class="fk-seg-btn ${effMode === 'year' ? 'active' : ''}" data-atop="year">${t('Em {ano}', { ano: curYear })}</button>
            <button type="button" class="fk-seg-btn ${effMode === 'all' ? 'active' : ''}" data-atop="all">${t('Todos os tempos')}</button>
          </div>
        </div>
            ${topGames.length ? `
          <div class="fk-top5-grid">
                ${topGames.map(g => {
                  const ref = findGame(g.id, g.title);
                  const cov = coverFor(ref, ctx);
                  return `
                <button type="button" class="fk-top5-card" data-open-gid="${esc(ref ? ref.g.id : '')}">
                  <div class="fk-top5-art">
                        ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : `<div class="fk-game-cover-fallback">${esc(g.title)}</div>`}
                  </div>
                  <div class="fk-top5-title" title="${esc(g.title)}">${esc(g.title)}</div>
                  <div class="fk-top5-time">${esc(fmtDuration(g.totalSec))}</div>
                </button>
                  `;
                }).join('')}
          </div>
            ` : `<div style="color:#94a3b8;font-size:13px">${t('Jogue um título ou importe do Playnite para preencher seus destaques!')}</div>`}
      </section>

          ${(r.devices || []).length > 1 ? `<section class="fk-ov-card"><div class="fk-card-head"><h3>${t('Por aparelho')}</h3></div>${r.devices.map(v => `<p>${esc(v.name)}: <b>${esc(fmtDuration(v.totalSec))}</b></p>`).join('')}</section>` : ''}

      <section class="fk-ov-card">
        <div class="fk-card-head"><h3>${t('Sessões recentes')}</h3></div>
            ${r.recentSessions && r.recentSessions.length ? `
          <div class="fk-sess-table">
            <div class="fk-sess-th">
              <span>${t('Jogo')}</span>
              <span>${t('Horário')}</span>
              <span style="text-align:right">${t('Duração')}</span>
              <span style="text-align:right">${t('Quando')}</span>
              <span style="text-align:center">${t('Aparelho')}</span>
            </div>
                ${r.recentSessions.slice(0, 25).map((s, idx) => {
                  const ref = findGame(s.id, s.title);
                  const cov = coverFor(ref, ctx);
                  const isRecompSess = String(s.system || s.systemId || '').toLowerCase() === 'recomp' || /^recomp[:_-]/i.test(String(s.id || ''));
                  const needsManualCloud = (Number(s.durationSec) || 0) < 300 || isRecompSess;
                  const isShortLocal = needsManualCloud && !s.includeInCloud && !s.syncedAt && s.origin !== 'cloud';
                  const isShortPending = needsManualCloud && s.includeInCloud && !s.syncedAt && s.origin !== 'cloud';
                  const manualCloudTitle = isRecompSess
                    ? t('Atividade de RECOMP (envio manual para evitar falso tempo ao atualizar). Clique para enviar para a nuvem.')
                    : t('Sessão menor que 5 min (apenas local por padrão). Clique para enviar para a nuvem.');
                  return `
                <div class="fk-sess-tr" role="button" tabindex="0" data-open-sess="${idx}" title="${t('Ver resumo da sessão')}">
                  <div class="fk-sess-game">
                        ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy">` : `<span class="fk-sess-dot"></span>`}
                    <span class="fk-sess-title">${esc(s.title)}</span>
                    ${isShortLocal ? `<button type="button" class="fk-sess-cloud-btn" data-cloud-sess="${idx}" title="${manualCloudTitle}">${t('Enviar à nuvem')}</button>` : ''}
                    ${isShortPending ? `<span class="fk-sess-cloud-pill">${t('Na fila da nuvem')}</span>` : ''}
                  </div>
                  <div class="fk-sess-muted">${esc(fmtTimeRange(s.startedAt, s.endedAt))}</div>
                  <div class="fk-sess-dur">${esc(fmtDuration(s.durationSec))}</div>
                  <div class="fk-sess-muted" style="text-align:right">${esc(fmtAgo(s.startedAt))}</div>
                  <div class="fk-sess-dev" title="${esc(platName(s.systemId))}">${deviceIco(s.isPc)}</div>
                </div>
                  `;
                }).join('')}
          </div>
            ` : `<div style="color:#94a3b8;font-size:13px">${t('Nenhuma sessão recente registrada.')}</div>`}
      </section>
        </div>

      </div>
    `;

    const rerender = () => buildContent(container, ctx, isModal);
    container.querySelectorAll('[data-adays]').forEach(b => {
      b.addEventListener('click', () => { state.days = Number(b.dataset.adays) || 30; rerender(); });
    });
    container.querySelectorAll('[data-atop]').forEach(b => {
      b.addEventListener('click', () => { state.topMode = b.dataset.atop; rerender(); });
    });
    container.querySelectorAll('[data-ext]').forEach(b => {
      b.addEventListener('click', () => window.boxshelf && window.boxshelf.openExternal && window.boxshelf.openExternal(b.dataset.ext));
    });
    container.querySelectorAll('[data-go-store]').forEach(b => {
      b.addEventListener('click', () => {
        if (isModal) close();
        if (window.FORK_HUB) window.FORK_HUB.openTool('store', { tab: b.dataset.goStore });
      });
    });
    const shownSessions = (r.recentSessions || []).slice(0, 25);
    container.querySelectorAll('[data-cloud-sess]').forEach(btn => {
      const s = shownSessions[Number(btn.getAttribute('data-cloud-sess'))];
      if (!s) return;
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const fApi = window.boxshelf && window.boxshelf.fork;
        if (!fApi || typeof fApi.activityIncludeInCloud !== 'function') return;
        btn.disabled = true;
        btn.textContent = t('Enviando…');
        try {
          await fApi.activityIncludeInCloud({ gameId: s.id, startedAt: s.startedAt, include: true });
          s.includeInCloud = true;
          const pill = document.createElement('span');
          pill.className = 'fk-sess-cloud-pill';
          pill.textContent = t('Na fila da nuvem');
          btn.replaceWith(pill);
        } catch (err) {
          console.warn('[fork:activity] includeInCloud failed:', err && err.message);
          btn.disabled = false;
          btn.textContent = t('Enviar à nuvem');
        }
      });
    });
    container.querySelectorAll('[data-open-sess]').forEach(el => {
      const s = shownSessions[Number(el.getAttribute('data-open-sess'))];
      if (!s) return;
      const openSess = () => {
        if (window.FORK_HUB && typeof window.FORK_HUB.openSessionSummary === 'function') {
          window.FORK_HUB.openSessionSummary({
            gameId: s.id,
            title: s.title,
            systemId: s.systemId,
            startedAt: s.startedAt,
            endedAt: s.endedAt,
            durationSec: s.durationSec
          });
          return;
        }
        const ref = findGame(s.id, s.title);
        if (!ref) return;
        if (isModal) close();
        const openFn = (ctx && ctx.openDetails) || (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.openDetails);
        if (openFn) openFn(ref.g, ref.sh);
      };
      el.addEventListener('click', openSess);
      el.addEventListener('keydown', e => {
        if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openSess(); }
      });
    });
    container.querySelectorAll('[data-open-gid]').forEach(el => {
      const gid = el.dataset.openGid;
      if (!gid) return;
      el.addEventListener('click', () => {
        const ref = lib.byId.get(gid);
        if (!ref) return;
        if (isModal) close();
        const openFn = (ctx && ctx.openDetails) || (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.openDetails);
        if (openFn) openFn(ref.g, ref.sh);
      });
    });
    container.querySelectorAll('[data-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        if (act === 'close') return close();
        if (act === 'importPlaynite' || act === 'importPlayniteFolder') {
          state.statusMsg = t('Importando sessões do Playnite…');
          rerender();
          const res = await forkApi.importPlayniteActivity({ pickFolder: act === 'importPlayniteFolder' });
          if (res && res.canceled) state.statusMsg = '';
          else if (res && res.ok) state.statusMsg = t('Importado: {n} sessões novas ({skip} já existiam).', { n: res.added, skip: res.skipped });
          else state.statusMsg = (res && res.error) || t('Não foi possível importar.');
          rerender();
        }
      });
    });
  }

  function renderInto(container, ctx) {
    hostEl = container;
    hostCtx = ctx;
    buildContent(container, ctx, false);
  }

  function open(opts = {}) {
    state.systemId = opts.systemId || '';
    state.gameId = opts.gameId || '';
    state.statusMsg = '';
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.className = 'fk-modal-backdrop';
      modalEl._fkClose = close;
      modalEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
      modalEl.addEventListener('click', e => { if (e.target === modalEl) close(); });
      modalEl.innerHTML = `<div class="fk-modal wide" role="dialog" aria-modal="true" aria-label="${t('Atividade de jogos')}"><div class="fk-modal-body" id="fkActModalBody"></div></div>`;
      document.body.appendChild(modalEl);
    }
    buildContent(modalEl.querySelector('#fkActModalBody'), hostCtx, true);
  }

  return { open, close, isOpen, renderInto, fmtDuration, fmtDateTime, esc };
})();
