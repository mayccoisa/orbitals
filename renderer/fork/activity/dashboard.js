'use strict';
// [FORK] Tela e modal de Atividade: visão geral, mapa, top 5 e sessões.

window.FORK_ACTIVITY = (() => {
  const esc = window.FORK_ESC;
  const SV = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">';
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const loc = () => window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR';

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

  const PLAT_COLORS = {
    steam: '#38bdf8',
    pc: '#34d399',
    local: '#34d399',
    recomp: '#2dd4bf',
    ps2: '#a78bfa',
    ps3: '#818cf8',
    ps4: '#60a5fa',
    ps5: '#93c5fd',
    psx: '#c084fc',
    psp: '#f59e0b',
    sw: '#fb7185',
    sw2: '#f43f5e',
    n64: '#facc15',
    gc: '#e879f9',
    wii: '#67e8f9',
    gba: '#4ade80',
    nds: '#fb923c',
    n3ds: '#f472b6',
    x360: '#84cc16',
    xbox: '#22c55e',
    epic: '#94a3b8',
    gog: '#c084fc'
  };
  const FALLBACK_PALETTE = ['#38bdf8', '#4dd8b8', '#a78bfa', '#f59e0b', '#fb7185', '#facc15', '#60a5fa', '#f472b6', '#84cc16', '#fb923c'];
  function platColor(sysId, idx = 0) {
    const k = String(sysId || 'pc').toLowerCase();
    return PLAT_COLORS[k] || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
  }

  function renderStackedChart(buckets, avgSecPerDay, platNameFn) {
    if (!buckets || !buckets.length) return `<div style="color:#94a3b8;font-size:13px;padding:18px 0">${t('Sem sessões registradas nesse período.')}</div>`;
    const pName = typeof platNameFn === 'function' ? platNameFn : (id => String(id || '').toUpperCase());
    const platTotals = new Map();
    for (const b of buckets) {
      const bp = b && b.byPlat && typeof b.byPlat === 'object' ? b.byPlat : null;
      if (bp) {
        for (const [k, v] of Object.entries(bp)) {
          if (v > 0) platTotals.set(k, (platTotals.get(k) || 0) + v);
        }
      }
    }
    const orderedPlats = [...platTotals.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const colorOf = new Map(orderedPlats.map((k, idx) => [k, platColor(k, idx)]));

    const maxSec = Math.max(1800, ...buckets.map(b => b.totalSec || 0));
    const W = 1120;
    const H = 195;
    const padL = 48;
    const padR = 10;
    const padT = 16;
    const padB = 28;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const step = chartW / buckets.length;
    const barW = Math.max(6, Math.min(26, step * 0.68));
    const showEvery = buckets.length > 45 ? 10 : 3;

    const yTicks = [
      { v: maxSec, y: padT + 4, lbl: fmtDuration(maxSec) },
      { v: Math.round(maxSec / 2), y: padT + chartH / 2 + 3, lbl: fmtDuration(Math.round(maxSec / 2)) },
      { v: 0, y: padT + chartH + 3, lbl: '0m' }
    ];

    const gridLines = yTicks.map(tk => `
      <line x1="${padL}" y1="${(tk.y - 3).toFixed(1)}" x2="${W - padR}" y2="${(tk.y - 3).toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      <text x="${padL - 8}" y="${tk.y.toFixed(1)}" text-anchor="end" fill="#64748b" font-size="10.5">${esc(tk.lbl)}</text>
    `).join('');

    const yBase = padT + chartH;
    const defs = [];
    const bars = buckets.map((b, i) => {
      const x = padL + i * step + (step - barW) / 2;
      const tot = Number(b.totalSec) || 0;
      const totH = tot > 0 ? Math.max(4, (tot / maxSec) * chartH) : 0;
      const lbl = (i % showEvery === 0 || i === buckets.length - 1)
        ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-size="10">${esc(b.label)}</text>`
        : '';

      const bp = b && b.byPlat && typeof b.byPlat === 'object' ? b.byPlat : null;
      const segs = bp
        ? orderedPlats.map(k => [k, Number(bp[k]) || 0]).filter(([, v]) => v > 0)
        : [];
      let rects = '';
      if (totH > 0) {
        const clipId = `fkActBar${i}`;
        const yTopBar = Math.max(padT, yBase - totH);
        const hBar = yBase - yTopBar;
        defs.push(`<clipPath id="${clipId}"><rect x="${x.toFixed(1)}" y="${yTopBar.toFixed(1)}" width="${barW.toFixed(1)}" height="${hBar.toFixed(1)}" rx="3"/></clipPath>`);
        if (segs.length) {
          let cursorY = yBase;
          const parts = segs.map(([k, v], si) => {
            const segH = si === segs.length - 1 ? Math.max(1, cursorY - yTopBar) : Math.max(1.5, (v / tot) * hBar);
            cursorY = Math.max(yTopBar, cursorY - segH);
            return `<rect x="${x.toFixed(1)}" y="${cursorY.toFixed(1)}" width="${barW.toFixed(1)}" height="${(segH + 0.4).toFixed(1)}" fill="${colorOf.get(k) || '#38bdf8'}"/>`;
          }).join('');
          rects = `<g clip-path="url(#${clipId})">${parts}</g>`;
        } else {
          rects = `<rect x="${x.toFixed(1)}" y="${yTopBar.toFixed(1)}" width="${barW.toFixed(1)}" height="${hBar.toFixed(1)}" rx="3" fill="#38bdf8"/>`;
        }
      }
      const tipParts = segs.length
        ? segs.map(([k, v]) => `${pName(k)}: ${fmtDuration(v)}`).join(' · ')
        : fmtDuration(tot);
      return `<g><title>${esc(b.label)}: ${esc(fmtDuration(tot))}${segs.length ? ' (' + esc(tipParts) + ')' : ''}</title>${rects}${lbl}</g>`;
    }).join('');

    const avgY = avgSecPerDay > 0 ? Math.max(padT + 6, padT + chartH - (avgSecPerDay / maxSec) * chartH) : -1;
    const avgLine = avgY > 0 ? `
      <line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${W - padR}" y2="${avgY.toFixed(1)}" stroke="rgba(243,239,232,0.45)" stroke-width="1.2" stroke-dasharray="4 4"/>
    ` : '';
    const avgLegend = avgSecPerDay > 0
      ? `<span style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;color:rgba(245,242,238,0.82);font-weight:500"><i style="width:14px;height:0;border-top:1.5px dashed rgba(243,239,232,0.55);display:inline-block"></i>${t('Média {tempo}/dia', { tempo: esc(fmtDuration(avgSecPerDay)) })}</span>`
      : '';
    const platLegend = orderedPlats.slice(0, 8).map(k => `
      <span style="display:inline-flex;align-items:center;gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:${colorOf.get(k)};display:inline-block"></i>${esc(pName(k))}</span>
    `).join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:205px;display:block"><defs>${defs.join('')}</defs>${gridLines}${bars}${avgLine}</svg>
      <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:8px;font-size:12px;color:rgba(245,242,238,0.72)">
        ${platLegend}
        ${avgLegend}
      </div>
    `;
  }

  let modalEl = null;
  let hostCtx = null;
  let state = { tab: 'overview', days: 30, topMode: 'period', systemId: '', gameId: '', deviceId: '', retroYear: 0, retroMode: 'timeline', retroExpanded: new Set(), statusMsg: '', storeData: null };
  let retroModPromise = null;

  function ensureRetroLoaded() {
    if (window.FORK_ACTIVITY_RETRO) return Promise.resolve(window.FORK_ACTIVITY_RETRO);
    if (retroModPromise) return retroModPromise;
    retroModPromise = new Promise(resolve => {
      const s = document.createElement('script');
      s.src = 'fork/activity/retrospective.js';
      s.onload = () => resolve(window.FORK_ACTIVITY_RETRO || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return retroModPromise;
  }

  function isOpen() { return !!modalEl; }

  function close() {
    if (modalEl) { modalEl.remove(); modalEl = null; }
  }

  function indexLibraryGames(ctx) {
    const byId = new Map();
    const byNormTitle = new Map();
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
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
    const g = gameRef.g;
    const direct = (g.art && (g.art.front || g.art.hero || g.art.icon)) || (g.info && (g.info.bg || (Array.isArray(g.info.shots) && g.info.shots[0]))) || '';
    if (direct) return direct;
    if (ctx && ctx.getCoverUrl) return ctx.getCoverUrl(g) || '';
    if (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getCoverUrl) return window.BS_FORK_BRIDGE.getCoverUrl(g) || '';
    return '';
  }

  async function buildContent(container, ctx, isModal) {
    const forkApi = window.boxshelf && window.boxshelf.fork;
    if (!forkApi || !container) return;

    const [rich, metaRes, detected, retro, appsUse] = await Promise.all([
      forkApi.activityRich ? forkApi.activityRich({ days: state.days, deviceId: state.deviceId || '' }) : Promise.resolve(null),
      forkApi.platformMetaGet(),
      forkApi.detectPlaynite ? forkApi.detectPlaynite() : Promise.resolve(null),
      state.tab === 'retro' && forkApi.activityRetrospective
        ? Promise.all([ensureRetroLoaded(), forkApi.activityRetrospective({ year: state.retroYear || 0, deviceId: state.deviceId || '' })]).then(([, data]) => data)
        : Promise.resolve(null),
      state.tab !== 'retro' && window.FORK_APPS_USAGE && forkApi.activityApps ? forkApi.activityApps().catch(e => { console.warn('[fork:activity] apps:', e.message); return null; }) : null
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

    const ico = d => `<svg class="fk-act-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICO_IMPORT = ico('<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>');
    const ICO_DIR = ico('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>');
    const ICO_CHART = ico('<path d="M4 19h16"/><rect x="6" y="10" width="3" height="6" rx="1"/><rect x="11" y="6" width="3" height="10" rx="1"/><rect x="16" y="12" width="3" height="4" rx="1"/>');
    const ICO_TROPHY = ico('<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M16 6h3a3 3 0 0 1-3 3M8 6H5a3 3 0 0 0 3 3"/><path d="M12 13v4M8 20h8"/>');
    const ICO_CLOCK = ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
    const ICO_DEV_ALL = ico('<rect x="3" y="4" width="12" height="9" rx="2"/><path d="M7 17h4M9 13v4"/><rect x="15" y="10" width="6" height="10" rx="1.5"/>');
    const ICO_DEV_PC = ico('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>');
    const ICO_DEV_HAND = ico('<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M7 12h4M9 10v4"/><circle cx="15.5" cy="11" r=".9" fill="currentColor"/><circle cx="17.5" cy="13" r=".9" fill="currentColor"/>');
    const ICO_CLOUD = ico('<path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.8 8.5 3.8 3.8 0 0 0 7 18z"/>');
    const ICO_GAME = ico('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12h4M10 10v4"/><circle cx="15.5" cy="11" r=".9" fill="currentColor"/><circle cx="15.5" cy="14" r=".9" fill="currentColor"/>');
    const ICO_SPARK = ico('<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>');
    const isHandheldDev = d => /handheld|ally|deck|legion|claw|port/i.test(`${(d && d.kind) || ''} ${(d && d.name) || ''}`);
    const devIcoFor = d => (isHandheldDev(d) ? ICO_DEV_HAND : ICO_DEV_PC);
    const devices = Array.isArray(r.devices) ? r.devices : [];
    const deviceIco = isPc => (isPc ? ICO_DEV_PC : ICO_DEV_HAND);
    const isRetroTab = state.tab === 'retro';
    const gameStatuses = (ctx && ctx.getConfig && ctx.getConfig() && ctx.getConfig().ui && ctx.getConfig().ui.gameStatus) || null;
    const retroHtml = (isRetroTab && window.FORK_ACTIVITY_RETRO && retro)
      ? window.FORK_ACTIVITY_RETRO.renderHtml(retro, { mode: state.retroMode, fmtDuration, findGame, coverFor, ctx, platName, platColor, gameStatuses, expandedMonths: state.retroExpanded })
      : '';

    container.innerHTML = `
      <div class="fk-act-layout fk-act-web">
        <div class="fk-act-main">
      <div class="rc-row-head" style="flex-wrap:wrap;gap:12px">
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
              ${container.closest && container.closest('.rc-shell') ? `<h1 class="rcd-title">${t('Atividade')}</h1>` : `<h2 style="font-size:20px;margin:0;font-weight:600;color:#f8fafc">${t('Visão geral')}</h2>`}
              <div class="fk-seg-group fk-act-tabs" role="tablist" aria-label="${t('Seções de Atividade')}">
                <button type="button" role="tab" aria-selected="${!isRetroTab}" class="fk-seg-btn fk-act-btn-ico${!isRetroTab ? ' active' : ''}" data-atab="overview">${ICO_CHART}<span>${t('Visão geral')}</span></button>
                <button type="button" role="tab" aria-selected="${isRetroTab}" class="fk-seg-btn fk-act-btn-ico${isRetroTab ? ' active' : ''}" data-atab="retro">${ICO_SPARK}<span>${t('Retrospectiva')}</span></button>
              </div>
              ${state.statusMsg ? `<div style="font-size:12.5px;color:#93c5fd;margin-top:4px">${esc(state.statusMsg)}</div>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="fk-btn small fk-act-btn-ico" data-act="importPlaynite" title="${detected && detected.found ? esc(detected.rootPath) : ''}">${ICO_IMPORT}<span>${t('Importar Playnite')}</span></button>
          <button type="button" class="fk-btn small fk-act-btn-ico" data-act="importPlayniteFolder">${ICO_DIR}<span>${t('Escolher pasta…')}</span></button>
              ${isModal ? `<button type="button" class="fk-btn small" data-act="close">${t('Fechar (Esc / B)')}</button>` : ''}
        </div>
      </div>

      ${devices.length ? `
        <div class="fk-act-dev-bar" role="group" aria-label="${t('Filtrar por aparelho')}">
          <span class="fk-act-dev-lbl">${t('Aparelho:')}</span>
          <button type="button" class="fk-act-dev-btn${!state.deviceId ? ' active' : ''}" data-adev="" aria-pressed="${!state.deviceId}">
            ${ICO_DEV_ALL}
            <span>${t('Todos os aparelhos')}</span>
          </button>
          ${devices.map(d => {
            const on = state.deviceId === d.deviceId;
            const dName = d.name || (d.local ? t('Este aparelho') : d.deviceId);
            return `
              <button type="button" class="fk-act-dev-btn${on ? ' active' : ''}" data-adev="${esc(d.deviceId)}" aria-pressed="${on}">
                ${devIcoFor(d)}
                <span>${esc(dName)}</span>
                <span class="fk-act-dev-time">${esc(fmtDuration(d.totalSec))}</span>
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}

      ${isRetroTab ? retroHtml : `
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
          <h3 class="fk-act-h">${ICO_CHART}<span>${t('Mapa de atividade')}</span></h3>
          <div class="fk-seg-group">
            <button type="button" class="fk-seg-btn ${state.days === 30 ? 'active' : ''}" data-adays="30">${t('30 dias')}</button>
            <button type="button" class="fk-seg-btn ${state.days === 90 ? 'active' : ''}" data-adays="90">${t('90 dias')}</button>
          </div>
        </div>
            ${renderStackedChart(r.buckets, r.avgSecPerDay, platName)}
      </section>

      <section class="fk-ov-card">
        <div class="fk-card-head">
          <h3 class="fk-act-h">${ICO_TROPHY}<span>${esc(topTitle)}</span></h3>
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

      ${appsUse ? window.FORK_APPS_USAGE.html(appsUse, { fmtDuration, esc }) : ''}

      <section class="fk-ov-card">
        <div class="fk-card-head"><h3 class="fk-act-h">${ICO_CLOCK}<span>${t('Sessões recentes')}</span></h3></div>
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
                  const devObj = devices.find(d => d.deviceId === s.deviceId) || null;
                  const devLbl = s.deviceName || platName(s.systemId);
                  return `
                <div class="fk-sess-tr" role="button" tabindex="0" data-open-sess="${idx}" title="${t('Ver resumo da sessão')}">
                  <div class="fk-sess-game">
                    <span class="fk-sess-cover${cov ? '' : ' is-fb'}">
                      ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : ICO_GAME}
                    </span>
                    <div class="fk-sess-name-col">
                      <span class="fk-sess-title">${esc(s.title)}</span>
                      <span class="fk-sess-plat">${esc(platName(s.systemId))}</span>
                    </div>
                    ${isShortLocal ? `<button type="button" class="fk-sess-cloud-btn" data-cloud-sess="${idx}" title="${manualCloudTitle}">${ICO_CLOUD}<span>${t('Enviar à nuvem')}</span></button>` : ''}
                    ${isShortPending ? `<span class="fk-sess-cloud-pill">${ICO_CLOUD}<span>${t('Na fila da nuvem')}</span></span>` : ''}
                  </div>
                  <div class="fk-sess-muted">${esc(fmtTimeRange(s.startedAt, s.endedAt))}</div>
                  <div class="fk-sess-dur">${esc(fmtDuration(s.durationSec))}</div>
                  <div class="fk-sess-muted" style="text-align:right">${esc(fmtAgo(s.startedAt))}</div>
                  <div class="fk-sess-dev" title="${esc(devLbl)}">
                    <span class="fk-sess-dev-pill">${devObj ? devIcoFor(devObj) : deviceIco(s.isPc)}<span>${esc(devLbl)}</span></span>
                  </div>
                </div>
                  `;
                }).join('')}
          </div>
            ` : `<div style="color:#94a3b8;font-size:13px">${t('Nenhuma sessão recente registrada.')}</div>`}
      </section>
      `}
        </div>

      </div>
    `;

    const rerender = () => buildContent(container, ctx, isModal);
    container.querySelectorAll('[data-atab]').forEach(b => {
      b.addEventListener('click', () => { state.tab = b.dataset.atab || 'overview'; rerender(); });
    });
    container.querySelectorAll('[data-ryear]').forEach(b => {
      b.addEventListener('click', () => { state.retroYear = Number(b.dataset.ryear) || 0; rerender(); });
    });
    container.querySelectorAll('[data-rmode]').forEach(b => {
      b.addEventListener('click', () => { state.retroMode = b.dataset.rmode || 'timeline'; rerender(); });
    });
    container.querySelectorAll('[data-rmonth-toggle]').forEach(b => {
      b.addEventListener('click', () => {
        const m = Number(b.dataset.rmonthToggle);
        if (state.retroExpanded.has(m)) state.retroExpanded.delete(m);
        else state.retroExpanded.add(m);
        rerender();
      });
    });
    container.querySelectorAll('[data-adev]').forEach(b => {
      b.addEventListener('click', () => { state.deviceId = b.dataset.adev || ''; rerender(); });
    });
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
