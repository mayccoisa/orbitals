'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 1 do PAGINA-JOGO-DESKTOP-PLAN). Monta dentro de #rcMain do recomp-hub,
// com o menu lateral visível (D1): hero, capa, título, etiquetas de estado (D8), bloco Jogar com Favorito e "…" (D4),
// abas (D5; as não feitas ficam desativadas, D10) e a Visão geral (D6, D9). Voltar por botão, Esc, B e botão Voltar do
// mouse (D3). Fatia 2: abas Conquistas (filtro e ordem) e Capturas (por dia, visualizador como camada do FORK_MODAL).
// Fatia 3: Dados salvos, Mods e Manual & encartes (desktop-game-tabs.js). Fatia 4: menu "…" próprio
// (desktop-game-menu.js, D7) e sessões recentes que reabrem o resumo da sessão; a modal antiga foi apagada (D11).
// Não registra keydown nem lê o controle: recebe a ação traduzida pelo recomp-hub (handleAction).
(function (root) {
  const R = () => root.FORK_DESKTOP_GAME_RULES;
  const AR = () => root.FORK_ACHIEVEMENT_RULES;
  const CAP_PAGE = 36;
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const fmtDur = s => (root.FORK_ACTIVITY && root.FORK_ACTIVITY.fmtDuration ? root.FORK_ACTIVITY.fmtDuration(s) : `${Math.round((Number(s) || 0) / 60)}m`);
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k;
  const loc = () => root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR';

  const I = (d, extra = '') => `<svg class="fkd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
  const ICONS = {
    back: I('<path d="M15 18l-6-6 6-6"/>'),
    dl: I('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
    play: '<svg class="fkd-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.4c0-1 1.1-1.6 1.9-1.1l9.6 6.2c.8.5.8 1.6 0 2.1l-9.6 6.2c-.8.5-1.9-.1-1.9-1.1z"/></svg>',
    star: I('<polygon points="12 3 14.8 8.7 21 9.6 16.5 14 17.6 20.2 12 17.3 6.4 20.2 7.5 14 3 9.6 9.2 8.7 12 3"/>'),
    starOn: '<svg class="fkd-ico" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3 14.8 8.7 21 9.6 16.5 14 17.6 20.2 12 17.3 6.4 20.2 7.5 14 3 9.6 9.2 8.7 12 3"/></svg>',
    more: I('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
    time: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    last: I('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 8v4l2.5 1.5"/>'),
    ach: I('<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>'),
    disk: I('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
    overview: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    check: I('<polyline points="20 6 9 17 4 12"/>', ' stroke-width="2.6"'),
    dash: I('<line x1="7" y1="12" x2="17" y2="12"/>', ' stroke-width="2.6"'),
    sessions: I('<polygon points="7 5 18 12 7 19 7 5"/>'),
    week: I('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    longest: I('<path d="M12 3v3M5.6 5.6l2.1 2.1M3 12h3"/><circle cx="12" cy="13" r="7"/><path d="M12 13l3-3"/>'),
    lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    camera: I('<path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/>'),
    video: I('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><polygon points="10 9 15.5 12 10 15" fill="currentColor" stroke="none"/>'),
    prev: I('<path d="M15 18l-6-6 6-6"/>'),
    next: I('<path d="M9 18l6-6-6-6"/>'),
    close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
    save: I('<path d="M6 3h9l4 4v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4.5A1.5 1.5 0 0 1 6.5 3z"/><path d="M9 3v5h6V3"/><path d="M8.5 13.5h7M8.5 17h4.5"/>'),
    mods: I('<path d="M14.5 4.5a3 3 0 0 0-3.7 3.7l-6.3 6.3a1.8 1.8 0 0 0 2.5 2.5l6.3-6.3a3 3 0 0 0 3.7-3.7l-1.9 1.9-2.5-.4-.4-2.5z"/><path d="M16 14l4 4"/>'),
    manual: I('<path d="M12 6c-2.2-1.5-5.2-2-8.5-1.4v14c3.3-.6 6.3-.1 8.5 1.4 2.2-1.5 5.2-2 8.5-1.4v-14C17.2 4 14.2 4.5 12 6z"/><path d="M12 6v14"/>')
  };
  const STRIP_ICON = { time: 'time', last: 'last', ach: 'ach', disk: 'disk' };
  const TAB_ICONS = { overview: ICONS.overview, achievements: ICONS.ach, captures: ICONS.camera, saves: ICONS.save, mods: ICONS.mods, manual: ICONS.manual };
  const SOURCE_LABEL = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG', ubisoft: 'Ubisoft Connect', ea: 'EA App', xbox: 'Xbox', battlenet: 'Battle.net', get local() { return t('Jogo local'); } };

  let st = null;

  function configOf(ctx) { return (ctx && ctx.getConfig && ctx.getConfig()) || {}; }
  function coverOf(game, ctx) {
    if (ctx && ctx.getCoverUrl) { const u = ctx.getCoverUrl(game); if (u) return u; }
    const a = game.art || {};
    return a.front || (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf ? root.FORK_LAZY_COVERS.realArtOf(game) : '') || '';
  }
  // a primeira imagem que abrir, larga antes da capa; tamanho e posição vêm do ajuste à tela (util/arte-fundo.js)
  async function loadHero(box, game, cover) {
    const a = game.art || {};
    const inf = game.info || {};
    const shots = Array.isArray(inf.shots) ? inf.shots : [];
    const sources = new Set([a.hero, inf.bg, ...shots].filter(url =>
      typeof url === 'string' && url && url !== cover && url !== a.front));
    if (cover) sources.add(cover);
    for (const url of sources) {
      const r = await root.FORK_ARTE.medir(url);
      if (!box.isConnected) return;
      if (r) { root.FORK_ARTE.por(box, url); return; }
    }
    box.remove();
  }
  function platformLabel(game, shelf, ctx) {
    const meta = (ctx && ctx.getPlatformMeta && ctx.getPlatformMeta()) || {};
    const m = shelf && meta[shelf.id];
    const base = (m && m.name) || (shelf && shelf.name) || t('Biblioteca');
    const src = String(game.source || '').toLowerCase();
    if (game.kind === 'steam' && SOURCE_LABEL[src || 'steam'] && !base.toLowerCase().includes((SOURCE_LABEL[src || 'steam']).toLowerCase())) return `${base} · ${SOURCE_LABEL[src || 'steam']}`;
    return base;
  }

  // ---------- desenho ----------

  function stripHtml(items) {
    return `<div class="fkd-strip" role="list">${items.map(x => `
      <div class="fkd-stat" role="listitem" data-stat="${x.id}">
        <div class="fkd-stat-label">${ICONS[STRIP_ICON[x.id]] || ''}<span>${esc(x.label)}</span></div>
        <div class="fkd-stat-value ${x.muted ? 'muted' : ''}">${esc(x.value)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</div>
      </div>`).join('')}</div>`;
  }

  // Sessões recentes: um clique reabre o resumo da sessão (FORK_HUB.openSessionSummary), como fazia a modal antiga.
  const SESS_SHOWN = 5;
  function recentSessions() {
    const list = st.act && Array.isArray(st.act.recentSessions) ? st.act.recentSessions : [];
    return list.filter(x => x && Number(x.durationSec) > 0).slice(0, SESS_SHOWN);
  }
  function sessionCounts(x) {
    const startMs = Number(x && x.startedAt) || 0;
    const endMs = Number(x && x.endedAt) || (startMs + (Number(x && x.durationSec) || 0) * 1000);
    let achs = 0;
    if (startMs > 0 && st.achData && Array.isArray(st.achData.achievements)) {
      for (const a of st.achData.achievements) {
        const ut = Number(a && a.unlockedAt) || 0;
        if (a && a.unlocked && ut >= startMs - 60000 && ut <= endMs + 120000) achs++;
      }
    }
    let prints = 0;
    if (startMs > 0 && st.caps && Array.isArray(st.caps.items)) {
      for (const it of st.caps.items) {
        const mt = Number(it && it.mtimeMs) || 0;
        if (mt >= startMs - 120000 && mt <= endMs + 180000) prints++;
      }
    }
    return { achs, prints };
  }
  function sessionsHtml() {
    const list = recentSessions();
    if (!list.length) return '';
    const when = ms => new Date(ms).toLocaleString(loc(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `<div class="fkd-sess">
      <h3>${t('Sessões recentes')}</h3>
      <div class="fkd-sess-list">${list.map((x, i) => {
        const c = sessionCounts(x);
        return `
        <button type="button" class="fkd-sess-item" data-dsess="${i}" title="${t('Ver resumo da sessão')}">
          <span class="fkd-sess-when">${esc(when(x.startedAt || x.endedAt))}${x.deviceName ? ` · ${esc(x.deviceName)}` : ''}</span>
          <span class="fkd-sess-kpis">
            <span class="fkd-sess-kpi is-time">${ICONS.time}<b>${esc(fmtDur(x.durationSec))}</b></span>
            <span class="fkd-sess-kpi${c.achs ? ' is-on' : ''}">${ICONS.ach}<span>${esc(t({ one: '1 conquista', other: '{n} conquistas' }, { n: c.achs }))}</span></span>
            <span class="fkd-sess-kpi${c.prints ? ' is-on' : ''}">${ICONS.camera}<span>${esc(t({ one: '1 print', other: '{n} prints' }, { n: c.prints }))}</span></span>
          </span>
        </button>`;
      }).join('')}</div>
    </div>`;
  }
  function openSession(i) {
    const x = recentSessions()[i];
    if (!x || !root.FORK_HUB || typeof root.FORK_HUB.openSessionSummary !== 'function') return;
    root.FORK_HUB.openSessionSummary({
      gameId: st.game.id,
      title: st.game.title,
      systemId: x.systemId || (st.shelf && st.shelf.id) || '',
      startedAt: x.startedAt || 0,
      endedAt: x.endedAt || 0,
      durationSec: x.durationSec || 0,
      fromGamePage: true
    });
  }

  function timeCardHtml(act, stats) {
    const fmtDay = ms => new Date(ms).toLocaleDateString(loc(), { day: '2-digit', month: '2-digit' });
    const rows = [
      ['time', t('Tempo total'), act.totalSec > 0 ? fmtDur(act.totalSec) : '—'],
      ['week', t('Esta semana'), stats.weekSec > 0 ? fmtDur(stats.weekSec) : '—'],
      ['week', t('Este mês'), stats.monthSec > 0 ? fmtDur(stats.monthSec) : '—'],
      ['sessions', t('Sessões'), act.sessions > 0 ? String(act.sessions) : '—'],
      ['longest', t('Mais longa'), act.longestSec > 0 ? fmtDur(act.longestSec) : '—']
    ];
    return `
      <section class="fkd-card fkd-time" aria-label="${t('Seu tempo de jogo')}">
        <header class="fkd-card-head"><h2>${t('Seu tempo de jogo')}</h2><span>${t('Últimos 14 dias')}</span></header>
        <div class="fkd-time-body">
          <div class="fkd-bars" role="img" aria-label="${t('Tempo jogado por dia nos últimos 14 dias')}">
            ${stats.days.map(d => `
              <div class="fkd-bar ${d.isToday ? 'today' : ''}" title="${esc(fmtDay(d.dayMs))}: ${esc(d.sec > 0 ? fmtDur(d.sec) : t('não jogou'))}">
                <div class="fkd-bar-track"><i style="height:${d.pct}%"></i></div>
                <span>${esc(d.label)}</span>
              </div>`).join('')}
          </div>
          <dl class="fkd-time-list">
            ${rows.map(([ic, k, v]) => `<div><dt>${ICONS[ic]}<span>${esc(k)}</span></dt><dd>${esc(v)}</dd></div>`).join('')}
          </dl>
        </div>
        ${sessionsHtml()}
      </section>`;
  }

  function sideHtml(checks, facts) {
    const okCount = checks.filter(c => c.ok).length;
    return `
      <aside class="fkd-side">
        <section class="fkd-card" aria-label="${t('Sua cópia')}">
          <header class="fkd-card-head"><h2>${t('Sua cópia')}</h2><span class="fkd-count">${t('{n} de {total}', { n: okCount, total: checks.length })}</span></header>
          <ul class="fkd-checks">
            ${checks.map(c => `
              <li class="${c.ok ? 'ok' : 'miss'}">
                <div><b>${esc(c.label)}</b><small>${c.id === 'emu' && c.ok && root.FORK_EMULADORES && st && st.shelf ? root.FORK_EMULADORES.icone(st.shelf.emulator) : ''}${esc(c.sub)}</small></div>
                <span class="fkd-check">${c.ok ? t('Tenho') : c.pending ? t('Verificando') : t('Falta')}</span>
              </li>`).join('')}
          </ul>
        </section>
        ${facts.length ? `
          <section class="fkd-card" aria-label="${t('Ficha técnica')}">
            <header class="fkd-card-head"><h2>${t('Ficha técnica')}</h2></header>
            <dl class="fkd-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          </section>` : ''}
      </aside>`;
  }

  function overviewHtml() {
    const rules = R();
    const { game, shelf, ctx } = st;
    const stats0 = (ctx && ctx.getGameStats && ctx.getGameStats()) || {};
    const cached = stats0[game.id] || {};
    const act = st.act || {};
    const steamSec = game.kind === 'steam' && game.minutes ? Math.round(game.minutes * 60) : 0;
    const totalSec = Math.max(Number(act.totalSec) || Number(cached.totalSec) || 0, steamSec);
    const sessions = Number(act.sessions) || Number(cached.sessions) || 0;
    const lastMs = Number(act.lastMs) || Number(cached.lastMs) || (game.lastPlayed ? game.lastPlayed * 1000 : 0);
    const stats = rules.playStats(act.recentSessions, Date.now());
    const ni = game.installed === false; // IMPORTAR-LOJAS-PLAN D3: na conta da loja, fora do disco
    const strip = rules.statStrip({ totalSec, sessions, lastMs, ach: st.ach, sizeBytes: game.sizeBytes > 0 ? game.sizeBytes : st.installBytes, notInstalled: ni || !!game.uninstalled, web: game.source === 'web' }, fmtDur, Date.now());
    const checks = rules.copyChecks({
      web: game.source === 'web', notInstalled: ni, store: shelf && shelf.name,
      isRom: game.kind === 'rom', hasCover: !!coverOf(game, ctx), vault: st.vault === undefined ? null : !!st.vault, manual: hasManual(),
      emulatorName: shelf && shelf.emulatorName, hasEmulator: !!(shelf && shelf.hasEmulator)
    });
    return `
      ${stripHtml(strip)}
      <div class="fkd-ov-grid">
        ${timeCardHtml({ totalSec, sessions, longestSec: Number(act.longestSec) || 0 }, stats)}
        ${sideHtml(checks, [root.FORK_LOJAS_RULES ? root.FORK_LOJAS_RULES.storesFact(ctx, game) : null].filter(Boolean).concat(rules.techFacts(game, shelf)))}
      </div>`;
  }

  function emptyHtml(icon, title, text) {
    return `<div class="fkd-empty"><span class="fkd-empty-ico">${ICONS[icon] || ''}</span><b>${esc(title)}</b><p>${esc(text)}</p></div>`;
  }

  const ACH_FILTERS = () => [['all', t('Todas')], ['unlocked', t('Desbloqueadas')], ['locked', t('Bloqueadas')]];
  const ACH_SORTS = () => [['default', t('Recentes')], ['rarity', t('Raridade')], ['name', t('Nome')]];

  const fmtDay = ms => new Date(ms).toLocaleDateString(loc());
  function achRowHtml(a) {
    const ar = AR();
    const tier = ar.tierOf(a);
    return `<li><button type="button" class="fkd-ach ${a.unlocked ? 'on' : 'off'}" data-ach="${esc(a.id)}">
          <span class="fkd-ach-ico">${a.icon ? `<img src="${esc(a.icon)}" alt="" loading="lazy" decoding="async">` : (a.unlocked ? ICONS.ach : ICONS.lock)}</span>
          <span class="fkd-ach-txt"><b>${esc(a.name || t('Conquista'))}</b><small>${esc(a.description || '')}</small></span>
          <span class="fkd-ach-meta"><span class="fkd-tier t-${tier}">${esc(ar.TIER_LABEL[tier])}${a.rarity != null && Number.isFinite(Number(a.rarity)) ? ` · ${Number(a.rarity).toLocaleString(loc())}%` : ''}</span>
          <small>${a.unlocked ? esc(a.unlockedAt ? fmtDay(a.unlockedAt) : t('Desbloqueada')) : t('Bloqueada')}</small></span>
        </button></li>`;
  }
  function achCountText(L) {
    const count = L.count || L.items.length;
    if (L.loading && !L.items.length) return t('Carregando…');
    return L.items.length >= count ? t({ one: '1 conquista', other: '{n} conquistas' }, { n: count }) : t('Mostrando {n} de {total}', { n: L.items.length, total: count });
  }
  // "Mostrar mais" fica no DOM durante a carga (aria-busy, não disabled) para o foco do controle não cair
  const moreBtnHtml = (dg, loading) => `<div class="fkd-more-row"><button type="button" class="fkd-btn" data-dg="${dg}" aria-busy="${loading}">${loading ? t('Carregando…') : t('Mostrar mais')}</button></div>`;

  function achievementsHtml() {
    const ar = AR();
    const d = st.achData;
    if (d === null) return `<div class="fkd-card">${emptyHtml('ach', t('Carregando conquistas'), t('Consultando as fontes conectadas.'))}</div>`;
    if (!d || !Number(d.total) || !ar) return `<div class="fkd-card">${emptyHtml('ach', t('Sem conquistas'), t('Este jogo não tem conquistas nas fontes conectadas.'))}</div>`;
    const sum = ar.summary(d);
    // a lista vem do main já filtrada e ordenada, 40 por página (listas-grandes)
    const L = st.achList || { items: Array.isArray(d.achievements) ? d.achievements : [], count: Number(d.count) || 0, page: 0, loading: false };
    const shown = L.items;
    const count = L.count || shown.length;
    const pill = (attr, [k, l], cur) => `<button type="button" class="fkd-chip ${cur === k ? 'active' : ''}" ${attr}="${k}" aria-pressed="${cur === k}">${esc(l)}</button>`;
    const tierCount = ['gold', 'silver', 'bronze'].map(k => `<span class="fkd-tier t-${k}">${ICONS.ach}<span>${ar.TIER_LABEL[k]} ${sum.tiers[k]}</span></span>`).join('');
    return `
      <section class="fkd-card fkd-ach-sum" aria-label="${t('Resumo das conquistas')}">
        <div class="fkd-ach-pct"><b>${sum.pct}%</b><span>${esc(t('{n} de {total} desbloqueadas', { n: sum.earned, total: sum.total }))}</span></div>
        <div class="fkd-progress" role="progressbar" aria-valuenow="${sum.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${t('Conquistas')}"><i style="width:${sum.pct}%"></i></div>
        <div class="fkd-tiers">${sum.platinum ? `<span class="fkd-tier t-platinum">${ICONS.ach}<span>${t('Platina')}</span></span>` : ''}${tierCount}</div>
      </section>
      <div class="fkd-toolbar" role="toolbar" aria-label="${t('Filtrar e ordenar conquistas')}">
        <div class="fkd-chips" role="group" aria-label="${t('Filtrar')}">${ACH_FILTERS().map(o => pill('data-achf', o, st.achFilter)).join('')}</div>
        <div class="fkd-chips" role="group" aria-label="${t('Ordenar')}"><span class="fkd-chips-label">${t('Ordenar')}</span>${ACH_SORTS().map(o => pill('data-achs', o, st.achSort)).join('')}</div>
      </div>
      <p class="fkd-count-line" data-count>${achCountText(L)}</p>
      ${L.error ? `<div class="fkd-card">${emptyHtml('ach', t('Conquistas indisponíveis'), L.error)}</div>` : shown.length ? `<ul class="fkd-ach-list">${shown.map(achRowHtml).join('')}</ul>
      ${count > shown.length ? moreBtnHtml('ach-more', L.loading) : ''}` : (L.loading ? '' : `<div class="fkd-card">${emptyHtml('ach', t('Nada neste filtro'), t('Troque o filtro para ver as outras conquistas.'))}</div>`)}`;
  }

  function capItemHtml(it) {
    return `
            <button type="button" class="fkd-cap" data-cap="${it.idx}" aria-label="${esc(it.name ? t('Ampliar {nome}', { nome: it.name }) : t('Ampliar captura'))}">
              <img src="${esc(it.thumbUrl || it.url)}" alt="" loading="lazy" decoding="async">
              ${it.kind === 'video' ? `<span class="fkd-cap-badge">${ICONS.video}</span>` : ''}
            </button>`;
  }
  const capDayHtml = g => `
        <section class="fkd-cap-day" data-day="${g.day}" aria-label="${esc(g.label)}">
          <h3>${esc(g.label)}</h3>
          <div class="fkd-cap-grid">${g.items.map(capItemHtml).join('')}</div>
        </section>`;
  const capCountText = c => c.total > c.items.length ? t('{total} capturas, mostrando as {n} mais recentes', { total: c.total, n: c.items.length }) : t({ one: '1 captura', other: '{n} capturas' }, { n: c.total });

  function capturesHtml() {
    const c = st.caps;
    if (!c || (c.loading && !c.items.length)) return `<div class="fkd-card">${emptyHtml('camera', t('Carregando capturas'), t('Procurando as capturas deste jogo.'))}</div>`;
    if (c.error) return `<div class="fkd-card">${emptyHtml('camera', t('Capturas indisponíveis'), c.error)}</div>`;
    if (!c.items.length) return `<div class="fkd-card">${emptyHtml('camera', t('Nenhuma captura'), t('Use Capturar no Guia durante o jogo e ela aparece aqui.'))}</div>`;
    const groups = R().groupCapturesByDay(c.items, Date.now());
    return `
      <p class="fkd-count-line" data-count>${capCountText(c)}</p>
      <div class="fkd-cap-days">${groups.map(capDayHtml).join('')}</div>
      ${c.total > c.items.length ? moreBtnHtml('caps-more', c.loading) : ''}`;
  }

  function panelHtml() {
    if (st.tab === 'achievements') return achievementsHtml();
    if (st.tab === 'captures') return capturesHtml();
    if (T() && T().handles(st.tab)) return T().html(st.tab, helpers());
    return overviewHtml();
  }

  // Abas Dados salvos, Mods e Manual & encartes moram em desktop-game-tabs.js (fatia 3) e recebem este ajudante.
  const T = () => root.FORK_DESKTOP_GAME_TABS;
  function helpers() {
    return {
      get st() { return st; }, // sempre o da página montada agora (o leitor pode fechar depois de uma remontagem)
      esc, I, ICONS, emptyHtml, cover: g => coverOf(g, st && st.ctx), forkApi, openPager, drawPanel, scheduleDraw, close: goBack, setVaultEntry, setMods,
      live: seq => !!(st && st.seq === seq && st.host && st.host.isConnected)
    };
  }

  function hasManual() {
    const a = st.game.art || {};
    return !!(st.manual || (Array.isArray(a.manual) && a.manual.length));
  }

  function draw() {
    if (!st || !st.host || !st.host.isConnected) return;
    const rules = R();
    const { game, shelf, ctx } = st;
    const cover = coverOf(game, ctx);
    const inf = game.info || {};
    const meta = [inf.dev, String(inf.release || inf.year || '').slice(0, 4)].filter(x => x && x !== '').join(' · ');
    const tags = rules.stateTags({ status: st.status, fav: st.fav, vault: !!st.vault, manual: hasManual(), modsActive: st.modsActive });
    const ni = game.installed === false, store = window.FORK_LOJAS_RULES ? window.FORK_LOJAS_RULES.storeName(game, shelf) : (shelf && shelf.name) || '';
    const rcUpd = !ni && root.FORK_RECOMP ? root.FORK_RECOMP.actionOf(game) : null;
    const steamBadge = !ni && !rcUpd && (game.kind === 'steam' || /^steam-\d+$/.test(String(game.id || ''))) && root.FORK_STEAM_DOWNLOADS && typeof root.FORK_STEAM_DOWNLOADS.getBadge === 'function' ? root.FORK_STEAM_DOWNLOADS.getBadge(game.id) : null;
    const steamUpd = steamBadge && steamBadge.state === 'update_required';
    const updBtn = rcUpd
      ? `<button type="button" class="fkd-btn fkd-upd" data-recomp-update="${rcUpd.kind}" data-recomp-id="${esc(game.id)}">${ICONS.dl}<span>${esc(rcUpd.label)}</span></button>`
      : (steamUpd ? `<button type="button" class="fkd-btn fkd-upd" data-dg="steam-update">${ICONS.dl}<span>${t('Atualizar')}</span></button>` : '');
    const updDate = Number(game.lastUpdatedAt) > 0
      ? new Date(Number(game.lastUpdatedAt)).toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' })
      : '';
    const updTitle = game.updaterName
      ? (updDate ? t('{arq} · última atualização em {data}', { arq: game.updaterName, data: updDate }) : game.updaterName)
      : (updDate ? t('Última atualização em {data}', { data: updDate }) : t('Executar arquivo de atualização'));
    const localUpdBtn = !ni && game.hasUpdater
      ? `<button type="button" class="fkd-btn fkd-upd" data-dg="local-updater" title="${esc(updTitle)}">${ICONS.dl}<span>${esc(root.FORK_FAN_GAMES.label(game, updDate))}</span></button>`
      : '';

    st.host.innerHTML = `
      <div class="fkd-game" data-game-id="${esc(game.id)}">
        <header class="fkd-hero">
          <div class="fkd-hero-media" aria-hidden="true">
            <div class="fkd-hero-art" aria-hidden="true"></div>
            <div class="fkd-hero-veil"></div>
          </div>
          <button type="button" class="fkd-back" data-dg="back" title="${t('Voltar (Esc)')}">${ICONS.back}<span>${t('Voltar')}</span></button>
          <section class="fkd-head">
            <div class="fkd-cover">${cover ? `<img src="${esc(cover)}" alt="" decoding="async">` : `<span>${esc(game.title)}</span>`}</div>
            <div class="fkd-id">
              <div class="fkd-plat">${esc(platformLabel(game, shelf, ctx))}${ni ? ` · ${t('Não instalado')}` : ''}</div>
              <h1 class="fkd-title">${esc(game.title)}</h1>
              ${meta ? `<div class="fkd-meta">${esc(meta)}</div>` : ''}
              ${tags.length ? `<div class="fkd-tags">${tags.map(x => `<span class="fkd-tag" data-tag="${x.id}">${esc(x.label)}</span>`).join('')}</div>` : ''}
              ${ni ? `<div class="fkd-act-top">${t('Você tem este jogo na {loja}.<br>Instalar abre a {loja}.', { loja: esc(store) })}</div>` : ''}
              <div class="fkd-act-row">
                ${ni ? `<button type="button" class="fkd-play" data-dg="install">${ICONS.dl}<span>${t('Instalar')}</span></button>` : `<button type="button" class="fkd-play" data-dg="play">${ICONS.play}<span>${t('Jogar')}</span></button>${emus().length ? `<button type="button" class="fkd-play-more" data-dg="play-with" aria-haspopup="menu" title="${t('Jogar com outro emulador')}" aria-label="${t('Jogar com outro emulador')}">${ICONS.back}</button>` : ''}`}
                ${updBtn}
                ${localUpdBtn}
                <button type="button" class="fkd-sq ${st.fav ? 'on' : ''}" data-dg="fav" aria-pressed="${st.fav}" title="${st.fav ? t('Tirar dos favoritos') : t('Favoritar')}" aria-label="${st.fav ? t('Tirar dos favoritos') : t('Favoritar')}">${st.fav ? ICONS.starOn : ICONS.star}</button>
                <button type="button" class="fkd-sq" data-dg="more" title="${t('Mais opções')}" aria-label="${t('Mais opções')}">${ICONS.more}</button>
              </div>
            </div>
          </section>
        </header>
        <nav class="fkd-tabs" role="tablist" aria-label="${t('Seções do jogo')}">
          ${rules.tabsOf(game).map(x => `<button type="button" role="tab" class="fkd-tab ${st.tab === x.id ? 'active' : ''}" data-dtab="${x.id}" aria-selected="${st.tab === x.id}"${x.ready ? '' : ` disabled aria-disabled="true" title="${t('Em breve')}"`}>${TAB_ICONS[x.id] || ''}<span>${esc(x.label)}</span></button>`).join('')}
        </nav>
        <div class="fkd-panel" role="tabpanel" data-panel="${st.tab}">${panelHtml()}</div>
      </div>`;
    loadHero(st.host.querySelector('.fkd-hero-art'), game, cover);
    wire();
  }

  let drawQueued = 0;
  function scheduleDraw() {
    if (drawQueued) return;
    drawQueued = requestAnimationFrame(() => { drawQueued = 0; draw(); });
  }

  // a setinha do Jogar: um emulador por linha, o padrão primeiro (docs/VARIOS-EMULADORES-PLAN.md)
  const emus = () => (root.FORK_EMULADORES && st.ctx && st.ctx.getConfig ? root.FORK_EMULADORES.escolhas(st.ctx.getConfig(), st.game, st.shelf) : []);
  function openEmus(btn) {
    const { game, shelf, ctx } = st, l = emus(), r = btn.getBoundingClientRect();
    const back = root.FORK_MODAL.open({
      className: 'fkd-menu-back', ariaLabel: t('Jogar com qual emulador?'),
      html: `<div class="fk-modal fkd-menu" role="menu" style="top:${Math.round(r.bottom + 8)}px;right:${Math.max(16, Math.round(innerWidth - r.right))}px">${l.map((x, i) => `<button type="button" role="menuitem" class="fkd-menu-item" data-emu="${i}">${root.FORK_EMULADORES.icone(x.exe)}<span>${esc(root.FORK_EMULADORES.rotulo(x))}</span>${x.padrao ? ` <small>${t('Padrão')}</small>` : ''}</button>`).join('')}</div>`
    });
    back.querySelectorAll('[data-emu]').forEach(b => b.addEventListener('click', () => { back._fkClose(); ctx.launchGame(game, shelf, false, l[+b.dataset.emu]); }));
  }

  function wire() {
    const h = st.host;
    const on = (sel, fn) => { const el = h.querySelector(sel); if (el) el.addEventListener('click', fn); };
    on('[data-dg="back"]', () => goBack());
    on('[data-dg="play"]', () => { const { game, shelf, ctx } = st; if (ctx && ctx.launchGame) ctx.launchGame(game, shelf); });
    on('[data-dg="play-with"]', ev => openEmus(ev.currentTarget));
    on('[data-dg="install"]', () => { const { game, ctx } = st; if (ctx && ctx.installGame) ctx.installGame(game); });
    on('[data-dg="steam-update"]', e => {
      const m = /^steam-(\d+)$/.exec(String((st && st.game && st.game.id) || ''));
      const appid = String((st && st.game && st.game.appid) || (m ? m[1] : '')).trim();
      if (root.FORK_STEAM_DOWNLOADS) root.FORK_STEAM_DOWNLOADS.startUpdate(appid, e.currentTarget);
    });
    if (root.FORK_RECOMP) root.FORK_RECOMP.wire(h, st.game);
    on('[data-dg="local-updater"]', async e => {
      const btn = e.currentTarget;
      const api = forkApi();
      if (!api || !api.localRunUpdater || btn.getAttribute('aria-busy') === 'true') return;
      const span = btn.querySelector('span');
      btn.setAttribute('aria-busy', 'true');
      if (span) span.textContent = t('Abrindo atualizador…');
      try {
        const res = await root.FORK_FAN_GAMES.run(st.game.id, btn);
        if (res && res.guided) return;
        if (res && res.ok) {
          if (res.lastUpdatedAt) st.game.lastUpdatedAt = res.lastUpdatedAt;
          if (span) span.textContent = t('Atualizador aberto');
          setTimeout(() => { if (st && st.host && st.host.isConnected) draw(); }, 1800);
        } else if (span) {
          span.textContent = (res && res.error) || t('Não foi possível abrir o atualizador');
        }
      } catch (err) {
        if (span) span.textContent = err.message || t('Não foi possível abrir o atualizador');
      } finally {
        btn.removeAttribute('aria-busy');
      }
    });
    on('[data-dg="fav"]', () => toggleFav());
    on('[data-dg="more"]', e => { if (root.FORK_DESKTOP_GAME_MENU) root.FORK_DESKTOP_GAME_MENU.open(helpers(), e.currentTarget); });
    h.querySelectorAll('[data-dsess]').forEach(b => b.addEventListener('click', () => openSession(Number(b.dataset.dsess) || 0)));
    h.querySelectorAll('[data-dtab]').forEach(b => b.addEventListener('click', () => { if (!b.disabled) setTab(b.dataset.dtab); }));
    wirePanel();
  }

  // Só o painel muda ao trocar de aba ou de filtro: o hero e as imagens de cima não são redesenhados.
  function drawPanel() {
    if (!st || !st.host || !st.host.isConnected) return;
    const panel = st.host.querySelector('.fkd-panel');
    if (!panel) return draw();
    st.host.querySelectorAll('[data-dtab]').forEach(b => {
      const on = b.dataset.dtab === st.tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    // o chip ou botão em foco (controle ou teclado) volta ao equivalente depois de redesenhar
    const was = panel.querySelector('.fk-pad-focus') || (panel.contains(document.activeElement) ? document.activeElement : null);
    const attr = was && ['data-achf', 'data-achs', 'data-dg', 'data-mc'].find(a => was.hasAttribute(a));
    const sel = attr ? `[${attr}="${was.getAttribute(attr)}"]` : '';
    const padFocus = !!(was && was.classList.contains('fk-pad-focus'));
    const domFocus = was === document.activeElement;
    panel.dataset.panel = st.tab;
    panel.innerHTML = panelHtml();
    wirePanel();
    const again = sel && panel.querySelector(sel);
    if (again) {
      if (padFocus) again.classList.add('fk-pad-focus');
      if (domFocus) again.focus({ preventScroll: true });
    }
  }

  // Página nova de "Mostrar mais": só os itens novos entram; o que já está na tela não é recriado (listas-grandes).
  function updateMore(panel, dg, show, loading) {
    const row = panel.querySelector(`[data-dg="${dg}"]`);
    if (!show) {
      if (row) {
        const hadPad = row.classList.contains('fk-pad-focus');
        const hadDom = row === document.activeElement;
        const prev = row.closest('.fkd-more-row').previousElementSibling;
        row.closest('.fkd-more-row').remove();
        const target = prev && (prev.matches('button') ? prev : [...prev.querySelectorAll('button')].pop());
        if (target && hadPad) target.classList.add('fk-pad-focus');
        if (target && hadDom) target.focus({ preventScroll: true });
      }
      return;
    }
    if (row) { row.setAttribute('aria-busy', String(loading)); row.textContent = loading ? t('Carregando…') : t('Mostrar mais'); }
  }

  function appendAchievements(newItems) {
    const panel = st.host && st.host.querySelector('.fkd-panel[data-panel="achievements"]');
    const list = panel && panel.querySelector('.fkd-ach-list');
    if (!list) return drawPanel();
    list.insertAdjacentHTML('beforeend', newItems.map(achRowHtml).join(''));
    const cnt = panel.querySelector('[data-count]');
    if (cnt) cnt.textContent = achCountText(st.achList);
    updateMore(panel, 'ach-more', (st.achList.count || 0) > st.achList.items.length, false);
  }

  function appendCaptures(startIdx) {
    const panel = st.host && st.host.querySelector('.fkd-panel[data-panel="captures"]');
    const days = panel && panel.querySelector('.fkd-cap-days');
    if (!days) return drawPanel();
    const groups = R().groupCapturesByDay(st.caps.items, Date.now());
    for (const g of groups) {
      const fresh = g.items.filter(it => it.idx >= startIdx);
      if (!fresh.length) continue;
      const last = days.lastElementChild;
      if (fresh.length < g.items.length && last && last.dataset.day === String(g.day)) {
        last.querySelector('.fkd-cap-grid').insertAdjacentHTML('beforeend', fresh.map(capItemHtml).join(''));
      } else {
        days.insertAdjacentHTML('beforeend', capDayHtml({ ...g, items: fresh }));
      }
    }
    days.querySelectorAll('[data-cap]:not([data-wired])').forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => openViewer(Number(b.dataset.cap) || 0)); });
    const cnt = panel.querySelector('[data-count]');
    if (cnt) cnt.textContent = capCountText(st.caps);
    updateMore(panel, 'caps-more', st.caps.total > st.caps.items.length, false);
  }

  function wirePanel() {
    const panel = st.host.querySelector('.fkd-panel');
    if (!panel) return;
    panel.querySelectorAll('[data-achf]').forEach(b => b.addEventListener('click', () => { if (st.achFilter !== b.dataset.achf) { st.achFilter = b.dataset.achf; loadAchievements(false); } }));
    const achUl = panel.querySelector('.fkd-ach-list');
    if (achUl) achUl.addEventListener('click', e => { // um ouvinte só: as páginas novas entram na mesma lista
      const row = e.target.closest('[data-ach]');
      const items = (st.achList && st.achList.items) || (st.achData && st.achData.achievements) || [];
      if (row) root.FORK_ACH_DETAIL.open(items, items.findIndex(a => a.id === row.dataset.ach), { game: st.game.title });
    });
    panel.querySelectorAll('[data-achs]').forEach(b => b.addEventListener('click', () => { if (st.achSort !== b.dataset.achs) { st.achSort = b.dataset.achs; loadAchievements(false); } }));
    const achMore = panel.querySelector('[data-dg="ach-more"]');
    if (achMore) achMore.addEventListener('click', () => loadAchievements(true));
    panel.querySelectorAll('[data-cap]').forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => openViewer(Number(b.dataset.cap) || 0)); });
    const more = panel.querySelector('[data-dg="caps-more"]');
    if (more) more.addEventListener('click', () => loadCaptures(true));
    if (T() && T().handles(st.tab)) T().wire(st.tab, panel, helpers());
  }

  function setTab(id) {
    const tab = R().TABS.find(x => x.id === id && x.ready);
    if (!tab || !st || st.tab === id) return;
    st.tab = id;
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('tick');
    if (id === 'captures' && (!st.caps || (!st.caps.items.length && !st.caps.loading))) loadCaptures(false);
    if (T() && T().handles(id)) T().enter(id, helpers());
    drawPanel();
  }

  // ---------- conquistas: filtro, ordem e páginas de 40 vêm do main ----------

  const ACH_STATUS = { all: '', unlocked: 'unlocked', locked: 'locked' };
  const ACH_SORT = { default: '', rarity: 'rarity', name: 'name' };
  function loadAchievements(more) {
    const api = forkApi();
    if (!api || !api.achievementsGame) return;
    const prev = st.achList || { items: (st.achData && st.achData.achievements) || [], count: (st.achData && Number(st.achData.count)) || 0, page: 0 };
    if (more && prev.loading) return;
    const page = more ? prev.page + 1 : 0;
    const key = `${st.achFilter}|${st.achSort}`;
    st.achList = { ...(more ? prev : { items: [], count: 0, page: 0 }), loading: true, key, error: '' };
    const seq = st.seq;
    const panel = st.host.querySelector('.fkd-panel[data-panel="achievements"]');
    if (more && panel) updateMore(panel, 'ach-more', true, true); else drawPanel();
    const stale = () => !st || st.seq !== seq || !st.achList || st.achList.key !== key; // trocou de jogo ou de filtro no meio
    api.achievementsGame(st.game.id, { status: ACH_STATUS[st.achFilter] || '', sort: ACH_SORT[st.achSort] || '', page }).then(res => {
      if (stale()) return;
      const items = res && Array.isArray(res.achievements) ? res.achievements : [];
      st.achList = { items: more ? prev.items.concat(items) : items, count: (res && Number(res.count)) || items.length, page, loading: false, key, error: '' };
      if (st.tab !== 'achievements') return;
      if (more) appendAchievements(items); else drawPanel();
    }).catch(e => {
      console.warn('[fork:desktop-game] conquistas (página):', e && e.message);
      if (stale()) return;
      st.achList = more ? { ...prev, loading: false, key, error: '' } : { items: [], count: 0, page: 0, loading: false, key, error: t('Não foi possível ler as conquistas agora.') };
      if (st.tab === 'achievements') drawPanel();
    });
  }

  // ---------- capturas: lista sob demanda e visualizador (camada do topo pelo FORK_MODAL) ----------

  function loadCaptures(more) {
    const api = forkApi();
    if (!api || !api.capturesGallery) { st.caps = { items: [], total: 0, page: 0, loading: false, error: t('Indisponível nesta versão do app.') }; return; }
    const prev = st.caps || { items: [], total: 0, page: 0 };
    if (prev.loading) return;
    const page = more ? prev.page + 1 : 1;
    st.caps = { ...prev, loading: true, error: '' };
    const seq = st.seq;
    const panel = st.host.querySelector('.fkd-panel[data-panel="captures"]');
    if (more && panel) updateMore(panel, 'caps-more', true, true); else if (st.tab === 'captures') drawPanel();
    api.capturesGallery({ gameTitle: st.game.title, page, pageSize: CAP_PAGE }).then(res => {
      if (!st || st.seq !== seq) return;
      const got = res && Array.isArray(res.items) ? res.items : [];
      // a galeria pode mudar entre as páginas (print novo): sem repetir o que já está na tela
      const seen = new Set(more ? prev.items.map(x => x.url || x.thumbUrl) : []);
      const items = got.filter(x => { const k = x && (x.url || x.thumbUrl); if (!k || seen.has(k)) return false; seen.add(k); return true; });
      const startIdx = more ? prev.items.length : 0;
      st.caps = { items: more ? prev.items.concat(items) : items, total: (res && Number(res.totalFiltered)) || items.length, page, loading: false, error: '' };
      if (st.tab === 'overview' && items.length) { scheduleDraw(); return; }
      if (st.tab !== 'captures') return;
      if (more) appendCaptures(startIdx); else drawPanel();
    }).catch(e => {
      console.warn('[fork:desktop-game] capturas:', e && e.message);
      if (!st || st.seq !== seq) return;
      st.caps = { ...prev, loading: false, error: more ? '' : t('Não foi possível ler as capturas agora.') };
      if (st.tab !== 'captures') return;
      if (more && panel) updateMore(panel, 'caps-more', true, false); else drawPanel();
    });
  }

  // Camada de páginas do FORK_MODAL (visualizador de capturas, leitor do manual): setas e LB/RB viram a página, A aciona
  // o botão em foco (ou toca/pausa o vídeo), B fecha só ela. render(stage, i) desenha a página e devolve o rótulo.
  function openPager({ count, start = 0, ariaLabel, render, onChange, onClose }) {
    if (!count || !root.FORK_MODAL) return null;
    let i = Math.max(0, Math.min(count - 1, start));
    const back = root.FORK_MODAL.open({
      className: 'fkd-viewer-back',
      ariaLabel,
      html: `<div class="fk-modal fkd-viewer">
        <div class="fkd-viewer-stage" data-v="stage"></div>
        <div class="fkd-viewer-bar">
          <span data-v="label"></span>
          <div class="fkd-viewer-btns">
            ${count > 1 ? `<button type="button" class="fkd-sq" data-v="prev" aria-label="${t('Anterior')}">${ICONS.prev}</button>
            <button type="button" class="fkd-sq" data-v="next" aria-label="${t('Próxima')}">${ICONS.next}</button>` : ''}
            <button type="button" class="fkd-sq" data-v="close" aria-label="${t('Fechar')}">${ICONS.close}</button>
          </div>
        </div>
      </div>`,
      onClose: () => { if (onClose) onClose(i); },
      onAction: act => {
        if (act === 'left' || act === 'lb') { show(i - 1); return true; }
        if (act === 'right' || act === 'rb') { show(i + 1); return true; }
        if (act === 'ok') { // A: o botão em foco; sem foco, toca ou pausa o vídeo
          const cur = back.querySelector('.fk-pad-focus');
          if (cur) { cur.click(); return true; }
          const v = back.querySelector('video');
          if (v) { if (v.paused) v.play().catch(e => console.warn('[fork:desktop-game] vídeo:', e && e.message)); else v.pause(); return true; }
          return false;
        }
        return false; // back fecha pelo contrato do FORK_MODAL
      }
    });
    function show(n) {
      if (!back.isConnected) return;
      i = (n + count) % count;
      const label = back.querySelector('[data-v="label"]');
      Promise.resolve(render(back.querySelector('[data-v="stage"]'), i)).then(text => {
        if (back.isConnected && typeof text === 'string') label.textContent = text;
      }).catch(e => { console.warn('[fork:desktop-game] página:', e && e.message); label.textContent = t('Não foi possível mostrar esta página.'); });
      if (onChange) onChange(i);
    }
    const prevBtn = back.querySelector('[data-v="prev"]');
    const nextBtn = back.querySelector('[data-v="next"]');
    if (prevBtn) prevBtn.addEventListener('click', () => show(i - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => show(i + 1));
    back.querySelector('[data-v="close"]').addEventListener('click', () => back._fkClose());
    show(i);
    return back;
  }

  function openViewer(start) {
    const items = (st.caps && st.caps.items) || [];
    openPager({
      count: items.length, start, ariaLabel: t('Visualizador de capturas'),
      render: (stage, i) => {
        const it = items[i];
        const url = it.url || it.thumbUrl;
        stage.innerHTML = it.kind === 'video'
          ? `<video src="${esc(url)}" controls autoplay playsinline></video>`
          : `<img src="${esc(url)}" alt="${esc(it.name || t('Captura'))}">`;
        return t('{n} de {total}', { n: i + 1, total: items.length }) + (it.name ? ` · ${it.name}` : '');
      }
    });
  }

  function toggleFav() {
    const { game, ctx } = st;
    if (ctx && ctx.toggleFavorite) ctx.toggleFavorite(game.id);
    st.fav = !st.fav;
    if (ctx && ctx.playSfx) ctx.playSfx('tick');
    draw();
  }

  function goBack() {
    const cb = st && st.onBack;
    if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
    if (cb) cb();
  }

  // ---------- dados da ficha ----------

  function load() {
    const seq = st.seq;
    const live = () => st && st.seq === seq && st.host && st.host.isConnected;
    const api = forkApi();
    const { game, shelf } = st; // shelf entra no findVaultEntry (emulador compartilhado); sem ele a aba Memory Card dizia "não vinculado"
    if (!api) return;
    if (api.localInstallBytes && game.source === 'local' && !game.uninstalled && game.installed !== false && !(game.sizeBytes > 0)) {
      api.localInstallBytes(game.id).then(bytes => {
        if (!live() || !(bytes > 0)) return;
        st.installBytes = bytes;
        const value = st.host.querySelector('[data-stat="disk"] .fkd-stat-value');
        if (value) {
          value.textContent = R().fmtBytes(bytes);
          value.classList.remove('muted');
        }
      }).catch(e => console.warn('[fork:desktop-game] tamanho:', e && e.message));
    }
    if (api.activityByGame) api.activityByGame(game.id).then(res => { if (live() && res) { st.act = res; scheduleDraw(); } }).catch(e => console.warn('[fork:desktop-game] atividade:', e && e.message));
    if (api.capturesGallery && !st.caps) loadCaptures(false);
    if (api.achievementsGame) {
      // sem lista guardada, o jogo de emulador lê a fonte na hora (RetroAchievements, RPCS3, Xenia)
      const lerAch = r => ((r && Number(r.total)) || game.kind !== 'rom' || !api.achievementsRefresh ? r : api.achievementsRefresh(game.id).then(n => n || r, e => { console.warn('[fork:desktop-game] conquistas:', e && e.message); return r; }));
      api.achievementsGame(game.id).then(lerAch).then(res => {
        if (!live()) return;
        st.achData = res || false;
        if (res && Number(res.total) > 0) st.ach = { total: res.total, earned: res.earned };
        scheduleDraw();
      }).catch(e => { console.warn('[fork:desktop-game] conquistas:', e && e.message); if (live()) { st.achData = false; scheduleDraw(); } });
    } else st.achData = false;
    if (api.saveVaultList) {
      api.saveVaultList({ force: false }).then(res => {
        if (!live()) return;
        setVaultEntry(R().findVaultEntry(res, game, shelf));
        scheduleDraw();
      }).catch(e => { console.warn('[fork:desktop-game] cofre:', e && e.message); if (live()) { st.vaultEntry = null; st.vault = null; scheduleDraw(); } });
    } else st.vault = null;
    if (api.manualsGet) api.manualsGet(game.id).then(res => { if (live() && res) { st.manualRes = res; if (res.custom) st.manual = true; scheduleDraw(); } }).catch(e => { console.warn('[fork:desktop-game] manual:', e && e.message); if (live()) st.manualRes = {}; });
    if (api.modsState) api.modsState(game.id).then(res => {
      if (!live() || !res) return;
      setMods(res);
      scheduleDraw();
    }).catch(e => { console.warn('[fork:desktop-game] mods:', e && e.message); if (live()) { st.mods = { ok: false, isOwner: false, gameDir: '', mods: [], error: e && e.message ? e.message : 'Não foi possível ler os mods.' }; scheduleDraw(); } });
  }

  // Cofre: a entrada inteira fica para a aba Dados salvos; "pronto" (etiqueta e check) só com cópia de fato.
  function setVaultEntry(hit) {
    st.vaultEntry = hit || null;
    st.vault = hit && Array.isArray(hit.snapshots) && hit.snapshots.length ? hit : null;
  }
  function setMods(res) {
    st.mods = res;
    st.modsActive = (Array.isArray(res && res.mods) ? res.mods : []).filter(m => m && m.enabled).length;
  }

  // ---------- ciclo de vida ----------

  let seqCounter = 0;
  // O menu lateral redesenha #rcMain sozinho (notícias que chegam, biblioteca atualizada). Remontar o mesmo jogo
  // devolve a aba, os filtros, os dados já lidos e a rolagem, em vez de voltar à Visão geral do topo.
  const KEEP = ['installBytes', 'tab', 'achFilter', 'achSort', 'act', 'ach', 'achData', 'achList', 'vault', 'vaultEntry', 'manual', 'manualRes', 'mods', 'modsActive', 'caps', 'ui'];
  let kept = null;
  function onMouseUp(e) { if (e.button === 3) { e.preventDefault(); goBack(); } } // botão Voltar do mouse (D3)
  // a rolagem é anotada enquanto acontece: no unmount o #rcMain antigo pode já ter saído da página e lê 0
  function onScroll() { if (st && st.host) st.scroll = st.host.scrollTop; }

  function mount(host, ctx, opts = {}) {
    unmount();
    if (!host || !opts.game || !R()) return false;
    const cfg = configOf(ctx);
    const favs = (cfg.ui && Array.isArray(cfg.ui.favorites)) ? cfg.ui.favorites : [];
    const again = kept && kept.gameId === opts.game.id ? kept : null;
    if (kept && !again) forget(); // outro jogo: solta o que o anterior guardava (PDF aberto)
    kept = null;
    st = {
      seq: ++seqCounter, host, ctx, game: opts.game, shelf: opts.shelf || null, onBack: opts.onBack || null,
      tab: 'overview', fav: favs.includes(opts.game.id), status: (cfg.games && cfg.games[opts.game.id] && cfg.games[opts.game.id].status) || '',
      act: null, ach: null, vault: undefined, manual: false, modsActive: 0, // vault: undefined = consultando
      achData: null, achList: null, achFilter: 'all', achSort: 'default', caps: null,
      vaultEntry: undefined, manualRes: null, mods: null, ui: {} // ui: estado das abas da fatia 3 (confirmações, ocupado, aviso)
    };
    if (again) {
      for (const k of KEEP) st[k] = again[k];
      if (st.caps && st.caps.loading) st.caps = st.caps.items.length ? { ...st.caps, loading: false } : null; // a resposta pendente era do st antigo
      if (st.achList && st.achList.loading) st.achList = null; // idem: volta à primeira página
    }
    if (ctx && ctx.markGameOpened) ctx.markGameOpened(opts.game); // tira o selo Novo (IMPORTAR-LOJAS-PLAN D16)
    host.addEventListener('mouseup', onMouseUp);
    host.addEventListener('scroll', onScroll, { passive: true });
    draw();
    st.scroll = again ? again.scroll || 0 : 0;
    if (again) host.scrollTop = st.scroll;
    load();
    if (!again) offerMods();
    if (st.tab === 'captures' && (!st.caps || !st.caps.items.length)) loadCaptures(false);
    if (!st.achList && (st.achFilter !== 'all' || st.achSort !== 'default')) loadAchievements(false); // remontou no meio de um filtro
    return true;
  }

  // Mods que outro aparelho enviou para a conta: pergunta assim que a página abre (MODS-NUVEM-PLAN, D5)
  function offerMods() {
    if (!root.FORK_MODS_CLOUD || !root.FORK_MODS_CLOUD.offer) return;
    const { game } = st;
    const live = () => !!st && st.game.id === game.id && !!st.host && st.host.isConnected; // a página pode remontar enquanto a nuvem responde
    root.FORK_MODS_CLOUD.offer({ game, isConsole: false, live, goToMods: () => setTab('mods') });
  }

  function unmount() {
    if (drawQueued) { cancelAnimationFrame(drawQueued); drawQueued = 0; }
    if (st && st.host) {
      st.host.removeEventListener('mouseup', onMouseUp);
      st.host.removeEventListener('scroll', onScroll);
      kept = { gameId: st.game.id, scroll: st.scroll || 0 };
      for (const k of KEEP) kept[k] = st[k];
    }
    st = null;
  }

  // Ações já traduzidas pelo roteador (manager → recomp-hub). true = consumida.
  function handleAction(act) {
    if (!st) return false;
    if (act === 'back') { goBack(); return true; }
    if (act === 'lb' || act === 'rb') { setTab(R().cycleTab(st.tab, act === 'rb' ? 1 : -1, st.game)); return true; } // não troca a seção do menu
    if (act === 'x') { toggleFav(); return true; }
    return false;
  }

  // Voltar para a lista esquece o estado guardado: abrir o jogo de novo começa na Visão geral.
  function forget() {
    if (kept && kept.ui && T()) T().disposeUi(kept.ui);
    kept = null;
  }

  const api = { mount, unmount, forget, handleAction, isMounted: () => !!st, currentGameId: () => (st ? st.game.id : null) };
  root.FORK_DESKTOP_GAME = api;
})(window);
