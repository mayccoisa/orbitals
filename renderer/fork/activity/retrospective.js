'use strict';
// [FORK] Aba Retrospectiva dentro de Atividade (espelhando RetrospectivaPage do Orbitals Web).
// Carregada sob demanda ao abrir a aba Retrospectiva.

window.FORK_ACTIVITY_RETRO = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => (window.FORK_I18N ? window.FORK_I18N.t(k, p) : k);
  const loc = () => (window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');

  const ico = d => `<svg class="fk-act-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_CLOCK = ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
  const ICO_GAME = ico('<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M7 12h4M9 10v4"/><circle cx="15.5" cy="11" r=".9" fill="currentColor"/><circle cx="17.5" cy="13" r=".9" fill="currentColor"/>');
  const ICO_CAL = ico('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>');
  const ICO_MOON = ico('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
  const ICO_CHART = ico('<path d="M4 19h16"/><rect x="6" y="10" width="3" height="6" rx="1"/><rect x="11" y="6" width="3" height="10" rx="1"/><rect x="16" y="12" width="3" height="4" rx="1"/>');
  const ICO_TROPHY = ico('<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M16 6h3a3 3 0 0 1-3 3M8 6H5a3 3 0 0 0 3 3"/><path d="M12 13v4M8 20h8"/>');
  const ICO_SPARK = ico('<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>');
  const ICO_CHECK = ico('<path d="M20 6L9 17l-5-5"/>');
  const ICO_PLUS = ico('<path d="M12 5v14M5 12h14"/>');
  const ICO_BUILD = ico('<path d="M4 21h16M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M10 7h4M10 11h4M10 15h4"/>');
  const ICO_CODE = ico('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>');

  function personaMeta(id) {
    if (id === 'DAWN') return { name: t('Corujão'), desc: t('Pico de jogo na madrugada (0h–4h)') };
    if (id === 'MORNING') return { name: t('Madrugador'), desc: t('Pico de jogo pela manhã (5h–11h)') };
    if (id === 'DAY') return { name: t('Diurno'), desc: t('Pico de jogo à tarde (12h–17h)') };
    return { name: t('Gamer do Crepúsculo'), desc: t('Pico de jogo à noite (18h–23h)') };
  }

  function monthName(idx, short = false) {
    try {
      const d = new Date(2026, idx, 15);
      const s = d.toLocaleDateString(loc(), { month: short ? 'short' : 'long' });
      return s.charAt(0).toUpperCase() + s.slice(1).replace(/\.$/, '');
    } catch {
      return String(idx + 1);
    }
  }

  function renderMonthlyChart(porMes, porMesPlat, platforms, currentMonthIdx, avgMonthSec, fmtDuration, platName, platColor) {
    const vals = Array.isArray(porMes) ? porMes : Array(12).fill(0);
    const byMesPlat = Array.isArray(porMesPlat) ? porMesPlat : Array.from({ length: 12 }, () => ({}));
    const pName = typeof platName === 'function' ? platName : (id => String(id || '').toUpperCase());
    const pColor = typeof platColor === 'function' ? platColor : (() => '#38bdf8');
    const orderedPlats = Array.isArray(platforms) && platforms.length
      ? platforms.map(p => p.systemId)
      : [];
    const colorOf = new Map(orderedPlats.map((k, idx) => [k, pColor(k, idx)]));

    const maxSec = Math.max(3600, ...vals);
    const W = 1120;
    const H = 165;
    const padL = 12;
    const padR = 12;
    const padT = 24;
    const padB = 26;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const step = chartW / 12;
    const barW = Math.min(48, step * 0.56);
    const yBase = padT + chartH;

    const avgY = avgMonthSec > 0 ? Math.max(padT + 4, yBase - (avgMonthSec / maxSec) * chartH) : -1;
    const avgLine = avgY > 0
      ? `<line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${W - padR}" y2="${avgY.toFixed(1)}" stroke="rgba(243,239,232,0.38)" stroke-width="1.2" stroke-dasharray="4 4"/>`
      : '';

    const defs = [];
    const bars = vals.map((sec, i) => {
      const x = padL + i * step + (step - barW) / 2;
      const h = sec > 0 ? Math.max(5, (sec / maxSec) * chartH) : 2;
      const y = yBase - h;
      const isCur = currentMonthIdx === i;
      const mp = byMesPlat[i] && typeof byMesPlat[i] === 'object' ? byMesPlat[i] : {};
      const segs = orderedPlats.map(k => [k, Number(mp[k]) || 0]).filter(([, v]) => v > 0);

      let barShape = '';
      if (sec > 0 && segs.length) {
        const clipId = `fkRetroM${i}`;
        defs.push(`<clipPath id="${clipId}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4"/></clipPath>`);
        let cursorY = yBase;
        const parts = segs.map(([k, v], si) => {
          const segH = si === segs.length - 1 ? Math.max(1, cursorY - y) : Math.max(1.5, (v / sec) * h);
          cursorY = Math.max(y, cursorY - segH);
          return `<rect x="${x.toFixed(1)}" y="${cursorY.toFixed(1)}" width="${barW.toFixed(1)}" height="${(segH + 0.4).toFixed(1)}" fill="${colorOf.get(k) || '#38bdf8'}"/>`;
        }).join('');
        barShape = `<g clip-path="url(#${clipId})">${parts}</g>`;
      } else {
        const fill = isCur ? '#4dd8b8' : (sec > 0 ? '#e2e8f0' : 'rgba(255,255,255,0.10)');
        barShape = `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${fill}"/>`;
      }
      const topLbl = sec > 0
        ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 6).toFixed(1)}" text-anchor="middle" fill="${isCur ? '#f8fafc' : 'rgba(241,245,249,0.72)'}" font-size="10">${esc(fmtDuration(sec))}</text>`
        : '';
      const tipParts = segs.length ? ' (' + segs.map(([k, v]) => `${pName(k)}: ${fmtDuration(v)}`).join(' · ') + ')' : '';
      return `
        <g>
          <title>${esc(monthName(i))}: ${esc(fmtDuration(sec))}${esc(tipParts)}</title>
          ${barShape}
          ${topLbl}
          <text x="${(x + barW / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${isCur ? '#f8fafc' : '#94a3b8'}" font-size="10.5">${esc(monthName(i, true))}</text>
        </g>
      `;
    }).join('');

    const legend = orderedPlats.slice(0, 8).map(k => `
      <span style="display:inline-flex;align-items:center;gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:${colorOf.get(k)};display:inline-block"></i>${esc(pName(k))}</span>
    `).join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:175px;display:block"><defs>${defs.join('')}</defs>${avgLine}${bars}</svg>
      ${legend ? `<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:8px;font-size:12px;color:rgba(245,242,238,0.72)">${legend}</div>` : ''}
    `;
  }

  function coverCardHtml(g, { findGame, coverFor, ctx, fmtDuration, rank = 0, showMarkers = false, gameStatuses = null, year = 0, monthIdx = -1 }) {
    const ref = findGame(g.id, g.title);
    const cov = coverFor(ref, ctx);
    const stRaw = gameStatuses && (gameStatuses[g.id] || (ref && ref.g && gameStatuses[ref.g.id]));
    const stStr = String(stRaw || (ref && ref.g && ref.g.status) || '').toLowerCase();
    const isBeaten = stStr === 'beaten' || stStr === 'completed' || stStr === 'zerado' || stStr === '100%';
    const addedMs = Number(ref && ref.g && (ref.g.addedAt || ref.g.createdAt || ref.g.installedAt)) || 0;
    const addedHere = !!(addedMs && year && monthIdx >= 0 && new Date(addedMs).getFullYear() === year && new Date(addedMs).getMonth() === monthIdx);
    const badges = [];
    if (showMarkers && g.estreou) {
      badges.push(`<span class="fk-retro-badge is-debut" title="${esc(t('Jogado pela primeira vez neste mês'))}">${ICO_SPARK}<span>${t('1ª vez')}</span></span>`);
    }
    if (showMarkers && isBeaten) {
      badges.push(`<span class="fk-retro-badge is-beaten" title="${esc(t('Jogo finalizado / zerado'))}">${ICO_CHECK}<span>${t('Zerado')}</span></span>`);
    }
    if (showMarkers && addedHere) {
      badges.push(`<span class="fk-retro-badge is-added" title="${esc(t('Adicionado à biblioteca neste mês'))}">${ICO_PLUS}<span>${t('Novo')}</span></span>`);
    }
    return `
      <button type="button" class="fk-retro-cover-card" data-open-gid="${esc(ref ? ref.g.id : '')}">
        <div class="fk-retro-cover-art">
          ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : `<div class="fk-game-cover-fallback">${esc(g.title)}</div>`}
          ${rank > 0 ? `<span class="fk-retro-rank">${rank}</span>` : ''}
          ${badges.length ? `<div class="fk-retro-badges">${badges.join('')}</div>` : ''}
        </div>
        <div class="fk-retro-cover-title" title="${esc(g.title)}">${esc(g.title)}</div>
        <div class="fk-retro-cover-time">${esc(fmtDuration(g.totalSec))}</div>
      </button>
    `;
  }

  function computeCompanies(topGames, findGame, field) {
    const map = new Map();
    for (const g of topGames || []) {
      const ref = findGame(g.id, g.title);
      const raw = ref && ref.g && ref.g.info && ref.g.info[field];
      if (!raw) continue;
      const names = String(raw).split(/[,;/]+/).map(x => x.trim()).filter(Boolean);
      const primary = names[0];
      if (!primary) continue;
      let cur = map.get(primary);
      if (!cur) { cur = { name: primary, totalSec: 0, games: 0 }; map.set(primary, cur); }
      cur.totalSec += Number(g.totalSec) || 0;
      cur.games += 1;
    }
    return [...map.values()].sort((a, b) => b.totalSec - a.totalSec).slice(0, 5);
  }

  function renderCompanyCard(title, list, iconSvg, fmtDuration) {
    if (!list.length) return '';
    const [top, ...rest] = list;
    return `
      <section class="fk-ov-card fk-retro-comp-card">
        <div class="fk-card-head"><h3 class="fk-act-h">${iconSvg}<span>${esc(title)}</span></h3></div>
        <div class="fk-retro-comp-top">
          <span class="fk-retro-comp-ico" aria-hidden="true">${iconSvg}</span>
          <div class="fk-retro-comp-info">
            <div class="fk-retro-comp-name">${esc(top.name)}</div>
            <div class="fk-retro-meta">${esc(fmtDuration(top.totalSec))} · ${t({ one: 'em 1 jogo', other: 'em {n} jogos' }, { n: top.games })}</div>
          </div>
        </div>
        ${rest.length ? `
          <div class="fk-retro-comp-list">
            ${rest.map((c, idx) => `
              <div class="fk-retro-comp-row">
                <span class="fk-retro-comp-pos">${idx + 2}</span>
                <span class="fk-retro-comp-rname">${esc(c.name)}</span>
                <span class="fk-retro-meta">${esc(fmtDuration(c.totalSec))}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderHoursChart(byHour, fmtDuration) {
    const vals = Array.isArray(byHour) && byHour.length === 24 ? byHour : Array(24).fill(0);
    const maxSec = Math.max(600, ...vals);
    const W = 1120;
    const H = 118;
    const padL = 12;
    const padR = 12;
    const padT = 14;
    const padB = 24;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const step = chartW / 24;
    const barW = Math.max(12, step * 0.78);
    const yBase = padT + chartH;

    const bars = vals.map((sec, h) => {
      const x = padL + h * step + (step - barW) / 2;
      const bh = sec > 0 ? Math.max(4, (sec / maxSec) * chartH) : 2;
      const y = yBase - bh;
      const fill = sec > 0 ? '#3b82f6' : 'rgba(255,255,255,0.08)';
      const lbl = h % 3 === 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-size="10.5">${h}</text>` : '';
      return `<g><title>${h}h: ${esc(fmtDuration(sec))}</title><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${fill}"/>${lbl}</g>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:122px;display:block">${bars}</svg>`;
  }

  function renderHtml(r, opts) {
    const { mode = 'timeline', fmtDuration, findGame, coverFor, ctx, platName, platColor, gameStatuses = null, expandedMonths = null } = opts;
    const persona = personaMeta(r.personaId);
    const years = Array.isArray(r.years) && r.years.length ? r.years : [r.year || new Date().getFullYear()];
    const activeMonths = (r.meses || []).filter(m => m.jogos && m.jogos.length > 0);
    const pubs = computeCompanies(r.topGames, findGame, 'pub');
    const devs = computeCompanies(r.topGames, findGame, 'dev');
    const goty = (r.topGames && r.topGames[0]) || null;
    const gotyRef = goty ? findGame(goty.id, goty.title) : null;
    const gotyCov = goty ? coverFor(gotyRef, ctx) : '';
    const gotyPct = goty && r.totalSec > 0 ? Math.max(1, Math.round((goty.totalSec / r.totalSec) * 100)) : 0;
    const devColors = ['#a855f7', '#22c55e', '#38bdf8', '#f59e0b'];

    return `
      <div class="fk-retro-bar">
        <div class="fk-retro-bar-left">
          <span class="fk-retro-pill">${ICO_SPARK}<span>${t('Retrospectiva {ano}', { ano: r.year })}</span></span>
          <span class="fk-retro-sub">${esc(persona.desc)}</span>
        </div>
        <div class="fk-retro-years" role="group" aria-label="${t('Escolher ano da retrospectiva')}">
          ${years.map(y => `<button type="button" class="fk-seg-btn${Number(y) === Number(r.year) ? ' active' : ''}" data-ryear="${y}">${y}</button>`).join('')}
        </div>
      </div>

      <div class="fk-ov-kpis">
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">${ICO_CLOCK}<span>${t('Tempo jogado')}</span></div>
          <div class="fk-ov-val">${esc(fmtDuration(r.totalSec))}</div>
        </div>
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">${ICO_GAME}<span>${t('Jogos no ano')}</span></div>
          <div class="fk-ov-val">${r.uniqueGames || 0}</div>
        </div>
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">${ICO_CAL}<span>${t('Dias ativos')}</span></div>
          <div class="fk-ov-val">${r.activeDays || 0}</div>
        </div>
        <div class="fk-ov-kpi">
          <div class="fk-ov-lbl">${ICO_MOON}<span>${t('Estilo no ano')}</span></div>
          <div class="fk-ov-val fk-retro-persona-val">${esc(persona.name)}</div>
        </div>
      </div>

      <section class="fk-ov-card">
        <div class="fk-card-head">
          <h3 class="fk-act-h">${ICO_CHART}<span>${t('Tempo jogado mês a mês')}</span></h3>
          ${r.avgMonthSec > 0 ? `<span class="fk-retro-meta">${t('Média: {tempo}/mês', { tempo: esc(fmtDuration(r.avgMonthSec)) })}</span>` : ''}
        </div>
        ${renderMonthlyChart(r.porMes, r.porMesPlat, r.platforms, r.currentMonthIdx, r.avgMonthSec, fmtDuration, platName, platColor)}
      </section>

      ${(r.topGames || []).length ? `
        <section class="fk-ov-card">
          <div class="fk-card-head">
            <h3 class="fk-act-h">${ICO_TROPHY}<span>${t('Seus favoritos de {ano}', { ano: r.year })}</span></h3>
            <span class="fk-retro-meta">${t('Por horas jogadas no ano')}</span>
          </div>
          <div class="fk-retro-top5">
            ${r.topGames.slice(0, 5).map((g, idx) => coverCardHtml(g, { findGame, coverFor, ctx, fmtDuration, rank: idx + 1 })).join('')}
          </div>
        </section>
      ` : ''}

      <section class="fk-ov-card">
        <div class="fk-card-head">
          <h3 class="fk-act-h">${ICO_CAL}<span>${t('Explore seu ano')}</span></h3>
          <div class="fk-seg-group">
            <button type="button" class="fk-seg-btn${mode === 'timeline' ? ' active' : ''}" data-rmode="timeline">${t('Linha do tempo')}</button>
            <button type="button" class="fk-seg-btn${mode === 'grid' ? ' active' : ''}" data-rmode="grid">${t('Grade')}</button>
          </div>
        </div>
        ${!activeMonths.length ? `
          <div style="color:#94a3b8;font-size:13px;padding:14px 0">${t('Nenhuma sessão registrada em {ano}.', { ano: r.year })}</div>
        ` : mode === 'grid' ? `
          <div class="fk-retro-grid-all">
            ${(r.topGames || []).map(g => coverCardHtml(g, { findGame, coverFor, ctx, fmtDuration })).join('')}
          </div>
        ` : `
          <div class="fk-retro-timeline is-zigzag">
            <span class="fk-retro-axis" aria-hidden="true"></span>
            ${activeMonths.map((m, ordem) => {
              const isRight = ordem % 2 === 1;
              const isOpen = !!(expandedMonths && expandedMonths.has(m.mes));
              const limit = 10;
              const shown = isOpen ? m.jogos : m.jogos.slice(0, limit);
              const extra = m.jogos.length - shown.length;
              return `
              <div class="fk-retro-month ${isRight ? 'is-right' : 'is-left'}">
                <span class="fk-retro-dot" aria-hidden="true"></span>
                <div class="fk-retro-month-head">
                  <span class="fk-retro-month-badge">${esc(monthName(m.mes))}</span>
                  <span class="fk-retro-meta">${t({ one: '1 jogo', other: '{n} jogos' }, { n: m.jogos.length })} · ${esc(fmtDuration(m.totalSec))}</span>
                  ${m.estreias > 0 ? `<span class="fk-retro-debut-pill">${t({ one: '1 estreia', other: '{n} estreias' }, { n: m.estreias })}</span>` : ''}
                </div>
                <div class="fk-retro-month-grid">
                  ${shown.map(g => coverCardHtml(g, { findGame, coverFor, ctx, fmtDuration, showMarkers: true, gameStatuses, year: r.year, monthIdx: m.mes })).join('')}
                </div>
                ${m.jogos.length > limit ? `
                  <div class="fk-retro-more-row">
                    <button type="button" class="fk-retro-more-btn" data-rmonth-toggle="${m.mes}">
                      ${isOpen ? t('Mostrar menos') : t('Exibir mais {n}', { n: extra })}
                    </button>
                  </div>
                ` : ''}
              </div>
              `;
            }).join('')}
          </div>
          <div class="fk-retro-legend">
            <span class="fk-retro-legend-item"><span class="fk-retro-badge is-debut">${ICO_SPARK}<span>${t('1ª vez')}</span></span> ${t('Jogado pela primeira vez')}</span>
            <span class="fk-retro-legend-item"><span class="fk-retro-badge is-beaten">${ICO_CHECK}<span>${t('Zerado')}</span></span> ${t('Finalizado / 100%')}</span>
            <span class="fk-retro-legend-item"><span class="fk-retro-badge is-added">${ICO_PLUS}<span>${t('Novo')}</span></span> ${t('Adicionado no mês')}</span>
          </div>
        `}
      </section>

      ${(r.porAparelho || []).length > 1 ? `
        <section class="fk-ov-card">
          <div class="fk-card-head">
            <h3 class="fk-act-h">${ICO_GAME}<span>${t('Mais jogados em cada aparelho')}</span></h3>
            <span class="fk-retro-meta">${t('o mesmo ano, por onde passou')}</span>
          </div>
          <div class="fk-retro-devs">
            ${r.porAparelho.map((ap, i) => `
              <div class="fk-retro-dev-col">
                <div class="fk-retro-dev-head">
                  <span class="fk-retro-dev-title"><i class="fk-retro-dev-dot" style="background:${devColors[i % devColors.length]}"></i><span class="fk-retro-dev-name">${esc(ap.name)}</span></span>
                  <span class="fk-retro-meta">${esc(fmtDuration(ap.totalSec))} · ${t({ one: '1 jogo', other: '{n} jogos' }, { n: ap.gamesCount || (ap.jogos || []).length })}</span>
                </div>
                <div class="fk-retro-dev-grid">
                  ${(ap.jogos || []).slice(0, 5).map(g => coverCardHtml(g, { findGame, coverFor, ctx, fmtDuration })).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      ${(pubs.length || devs.length) ? `
        <div class="fk-retro-two">
          ${renderCompanyCard(t('Sua publicadora do ano'), pubs, ICO_BUILD, fmtDuration)}
          ${renderCompanyCard(t('Sua desenvolvedora do ano'), devs, ICO_CODE, fmtDuration)}
        </div>
      ` : ''}

      <div class="fk-retro-three">
        ${goty ? `
          <section class="fk-ov-card fk-retro-mini">
            <div class="fk-card-head"><h3 class="fk-act-h">${ICO_TROPHY}<span>${t('O jogo do ano')}</span></h3></div>
            <div class="fk-retro-goty">
              <div class="fk-retro-goty-art">
                ${gotyCov ? `<img src="${esc(gotyCov)}" alt="" loading="lazy" decoding="async">` : `<div class="fk-game-cover-fallback">${esc(goty.title)}</div>`}
              </div>
              <div class="fk-retro-goty-info">
                <div class="fk-retro-comp-name">${esc(goty.title)}</div>
                <div class="fk-retro-meta">${esc(fmtDuration(goty.totalSec))} · ${t({ one: '1 sessão', other: '{n} sessões' }, { n: goty.sessions || 1 })}</div>
                <div class="fk-retro-meta">${t('{pct}% do seu ano', { pct: gotyPct })}</div>
              </div>
            </div>
          </section>
        ` : ''}

        <section class="fk-ov-card fk-retro-mini">
          <div class="fk-card-head">
            <h3 class="fk-act-h">${ICO_MOON}<span>${t('Seu perfil')}</span></h3>
            <span class="fk-retro-meta">${t('pico às {h}h', { h: r.peakHour != null ? r.peakHour : 20 })}</span>
          </div>
          <div class="fk-retro-comp-top">
            <span class="fk-retro-comp-ico" aria-hidden="true">${ICO_MOON}</span>
            <div class="fk-retro-comp-info">
              <div class="fk-retro-comp-name">${esc(persona.name)}</div>
              <div class="fk-retro-meta">${esc(persona.desc)}</div>
            </div>
          </div>
        </section>

        ${(r.porAparelho || []).length ? `
          <section class="fk-ov-card fk-retro-mini">
            <div class="fk-card-head">
              <h3 class="fk-act-h">${ICO_GAME}<span>${t('Onde você jogou')}</span></h3>
              <span class="fk-retro-meta">${t('distribuído por aparelho')}</span>
            </div>
            <div class="fk-retro-where">
              ${r.porAparelho.map((ap, i) => {
                const pct = r.totalSec > 0 ? Math.max(1, Math.round((ap.totalSec / r.totalSec) * 100)) : 0;
                return `
                  <div class="fk-retro-where-row">
                    <div class="fk-retro-where-top">
                      <span>${esc(ap.name)}</span>
                      <span class="fk-retro-meta">${pct}% · ${esc(fmtDuration(ap.totalSec))}</span>
                    </div>
                    <div class="fk-retro-where-bar"><span style="width:${pct}%;background:${devColors[i % devColors.length]}"></span></div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        ` : ''}
      </div>

      <section class="fk-ov-card">
        <div class="fk-card-head">
          <h3 class="fk-act-h">${ICO_CLOCK}<span>${t('A que horas você joga')}</span></h3>
          <span class="fk-retro-meta">${t('pela hora de início')}</span>
        </div>
        ${renderHoursChart(r.byHour, fmtDuration)}
        <p class="fk-retro-foot-note">${t('Contado pela hora em que a partida começou.')}</p>
      </section>
    `;
  }

  return { renderHtml };
})();
