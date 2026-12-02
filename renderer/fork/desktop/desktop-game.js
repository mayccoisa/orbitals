'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 1 do PAGINA-JOGO-DESKTOP-PLAN). Monta dentro de #rcMain do recomp-hub,
// com o menu lateral visível (D1): hero, capa, título, etiquetas de estado (D8), bloco Jogar com Favorito e "…" (D4),
// abas (D5; as não feitas ficam desativadas, D10) e a Visão geral (D6, D9). Voltar por botão, Esc, B e botão Voltar do
// mouse (D3). Não faz: as outras abas e o menu "…" próprio (fatias 2 a 4); o "…" abre a modal antiga (D11).
// Não registra keydown nem lê o controle: recebe a ação traduzida pelo recomp-hub (handleAction).
(function (root) {
  const R = () => root.FORK_DESKTOP_GAME_RULES;
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const fmtDur = s => (root.FORK_ACTIVITY && root.FORK_ACTIVITY.fmtDuration ? root.FORK_ACTIVITY.fmtDuration(s) : `${Math.round((Number(s) || 0) / 60)}m`);
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;

  const I = (d, extra = '') => `<svg class="fkd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
  const ICONS = {
    back: I('<path d="M15 18l-6-6 6-6"/>'),
    play: '<svg class="fkd-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.4c0-1 1.1-1.6 1.9-1.1l9.6 6.2c.8.5.8 1.6 0 2.1l-9.6 6.2c-.8.5-1.9-.1-1.9-1.1z"/></svg>',
    star: I('<polygon points="12 3 14.8 8.7 21 9.6 16.5 14 17.6 20.2 12 17.3 6.4 20.2 7.5 14 3 9.6 9.2 8.7 12 3"/>'),
    starOn: '<svg class="fkd-ico" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3 14.8 8.7 21 9.6 16.5 14 17.6 20.2 12 17.3 6.4 20.2 7.5 14 3 9.6 9.2 8.7 12 3"/></svg>',
    more: I('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
    time: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    last: I('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 8v4l2.5 1.5"/>'),
    ach: I('<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>'),
    disk: I('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
    check: I('<polyline points="20 6 9 17 4 12"/>', ' stroke-width="2.6"'),
    dash: I('<line x1="7" y1="12" x2="17" y2="12"/>', ' stroke-width="2.6"'),
    sessions: I('<polygon points="7 5 18 12 7 19 7 5"/>'),
    week: I('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    longest: I('<path d="M12 3v3M5.6 5.6l2.1 2.1M3 12h3"/><circle cx="12" cy="13" r="7"/><path d="M12 13l3-3"/>')
  };
  const STRIP_ICON = { time: 'time', last: 'last', ach: 'ach', disk: 'disk' };
  const SOURCE_LABEL = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG', ubisoft: 'Ubisoft Connect', ea: 'EA App', xbox: 'Xbox', battlenet: 'Battle.net', local: 'Jogo local' };

  let st = null;

  function configOf(ctx) { return (ctx && ctx.getConfig && ctx.getConfig()) || {}; }
  function coverOf(game, ctx) {
    if (ctx && ctx.getCoverUrl) { const u = ctx.getCoverUrl(game); if (u) return u; }
    const a = game.art || {};
    return a.front || (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf ? root.FORK_LAZY_COVERS.realArtOf(game) : '') || '';
  }
  function heroOf(game, cover) {
    const a = game.art || {};
    const inf = game.info || {};
    return inf.bg || a.hero || (Array.isArray(inf.shots) && inf.shots[0]) || cover || '';
  }
  function platformLabel(game, shelf, ctx) {
    const meta = (ctx && ctx.getPlatformMeta && ctx.getPlatformMeta()) || {};
    const m = shelf && meta[shelf.id];
    const base = (m && m.name) || (shelf && shelf.name) || 'Biblioteca';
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

  function timeCardHtml(act, stats) {
    const fmtDay = ms => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const rows = [
      ['time', 'Tempo total', act.totalSec > 0 ? fmtDur(act.totalSec) : '—'],
      ['week', 'Esta semana', stats.weekSec > 0 ? fmtDur(stats.weekSec) : '—'],
      ['week', 'Este mês', stats.monthSec > 0 ? fmtDur(stats.monthSec) : '—'],
      ['sessions', 'Sessões', act.sessions > 0 ? String(act.sessions) : '—'],
      ['longest', 'Mais longa', act.longestSec > 0 ? fmtDur(act.longestSec) : '—']
    ];
    return `
      <section class="fkd-card fkd-time" aria-label="Seu tempo de jogo">
        <header class="fkd-card-head"><h2>Seu tempo de jogo</h2><span>Últimos 14 dias</span></header>
        <div class="fkd-time-body">
          <div class="fkd-bars" role="img" aria-label="Tempo jogado por dia nos últimos 14 dias">
            ${stats.days.map(d => `
              <div class="fkd-bar ${d.isToday ? 'today' : ''}" title="${esc(fmtDay(d.dayMs))}: ${esc(d.sec > 0 ? fmtDur(d.sec) : 'não jogou')}">
                <div class="fkd-bar-track"><i style="height:${d.pct}%"></i></div>
                <span>${esc(d.label)}</span>
              </div>`).join('')}
          </div>
          <dl class="fkd-time-list">
            ${rows.map(([ic, k, v]) => `<div><dt>${ICONS[ic]}<span>${esc(k)}</span></dt><dd>${esc(v)}</dd></div>`).join('')}
          </dl>
        </div>
      </section>`;
  }

  function sideHtml(checks, facts) {
    const okCount = checks.filter(c => c.ok).length;
    return `
      <aside class="fkd-side">
        <section class="fkd-card" aria-label="Sua cópia">
          <header class="fkd-card-head"><h2>Sua cópia</h2><span class="fkd-count">${okCount} de ${checks.length}</span></header>
          <ul class="fkd-checks">
            ${checks.map(c => `
              <li class="${c.ok ? 'ok' : 'miss'}">
                <div><b>${esc(c.label)}</b><small>${esc(c.sub)}</small></div>
                <span class="fkd-check" aria-label="${c.ok ? 'Pronto' : 'Pendente'}">${c.ok ? ICONS.check : ICONS.dash}</span>
              </li>`).join('')}
          </ul>
        </section>
        ${facts.length ? `
          <section class="fkd-card" aria-label="Ficha técnica">
            <header class="fkd-card-head"><h2>Ficha técnica</h2></header>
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
    const strip = rules.statStrip({ totalSec, sessions, lastMs, ach: st.ach, sizeBytes: game.sizeBytes }, fmtDur, Date.now());
    const checks = rules.copyChecks({
      isRom: game.kind === 'rom', hasCover: !!coverOf(game, ctx), vault: !!st.vault, manual: hasManual(),
      emulatorName: shelf && shelf.emulatorName, hasEmulator: !!(shelf && shelf.hasEmulator)
    });
    return `
      ${stripHtml(strip)}
      <div class="fkd-ov-grid">
        ${timeCardHtml({ totalSec, sessions, longestSec: Number(act.longestSec) || 0 }, stats)}
        ${sideHtml(checks, rules.techFacts(game, shelf))}
      </div>`;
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
    const hero = heroOf(game, cover);
    const inf = game.info || {};
    const meta = [inf.dev, String(inf.release || inf.year || '').slice(0, 4)].filter(x => x && x !== '').join(' · ');
    const tags = rules.stateTags({ status: st.status, fav: st.fav, vault: !!st.vault, manual: hasManual(), modsActive: st.modsActive });
    const stats0 = (ctx && ctx.getGameStats && ctx.getGameStats()) || {};
    const lastMs = Number(st.act && st.act.lastMs) || Number((stats0[game.id] || {}).lastMs) || (game.lastPlayed ? game.lastPlayed * 1000 : 0);

    st.host.innerHTML = `
      <div class="fkd-game" data-game-id="${esc(game.id)}">
        <div class="fkd-hero" aria-hidden="true">
          ${hero ? `<div class="fkd-hero-art${hero === cover ? ' from-cover' : ''}" style="background-image:url('${esc(hero)}')"></div>` : ''}
          <div class="fkd-hero-veil"></div>
        </div>
        <button type="button" class="fkd-back" data-dg="back" title="Voltar (Esc)">${ICONS.back}<span>Voltar</span></button>
        <section class="fkd-head">
          <div class="fkd-cover">${cover ? `<img src="${esc(cover)}" alt="" decoding="async">` : `<span>${esc(game.title)}</span>`}</div>
          <div class="fkd-id">
            <div class="fkd-plat">${esc(platformLabel(game, shelf, ctx))}</div>
            <h1 class="fkd-title">${esc(game.title)}</h1>
            ${meta ? `<div class="fkd-meta">${esc(meta)}</div>` : ''}
            ${tags.length ? `<div class="fkd-tags">${tags.map(t => `<span class="fkd-tag" data-tag="${t.id}">${esc(t.label)}</span>`).join('')}</div>` : ''}
          </div>
          <div class="fkd-act">
            <div class="fkd-act-top">${lastMs ? `Jogado ${esc(rules.relDay(lastMs, Date.now()).toLowerCase())}` : 'Ainda não jogado'}</div>
            <div class="fkd-act-row">
              <button type="button" class="fkd-play" data-dg="play">${ICONS.play}<span>Jogar</span></button>
              <button type="button" class="fkd-sq ${st.fav ? 'on' : ''}" data-dg="fav" aria-pressed="${st.fav}" title="${st.fav ? 'Tirar dos favoritos' : 'Favoritar'}" aria-label="${st.fav ? 'Tirar dos favoritos' : 'Favoritar'}">${st.fav ? ICONS.starOn : ICONS.star}</button>
              <button type="button" class="fkd-sq" data-dg="more" title="Mais opções" aria-label="Mais opções">${ICONS.more}</button>
            </div>
          </div>
        </section>
        <nav class="fkd-tabs" role="tablist" aria-label="Seções do jogo">
          ${rules.TABS.map(t => `<button type="button" role="tab" class="fkd-tab ${st.tab === t.id ? 'active' : ''}" data-dtab="${t.id}" aria-selected="${st.tab === t.id}"${t.ready ? '' : ' disabled aria-disabled="true" title="Em breve"'}>${esc(t.label)}</button>`).join('')}
        </nav>
        <div class="fkd-panel" role="tabpanel">${overviewHtml()}</div>
      </div>`;
    wire();
  }

  let drawQueued = 0;
  function scheduleDraw() {
    if (drawQueued) return;
    drawQueued = requestAnimationFrame(() => { drawQueued = 0; draw(); });
  }

  function wire() {
    const h = st.host;
    const on = (sel, fn) => { const el = h.querySelector(sel); if (el) el.addEventListener('click', fn); };
    on('[data-dg="back"]', () => goBack());
    on('[data-dg="play"]', () => { const { game, shelf, ctx } = st; if (ctx && ctx.launchGame) ctx.launchGame(game, shelf); });
    on('[data-dg="fav"]', () => toggleFav());
    on('[data-dg="more"]', () => {
      // D11: até a fatia 4 o "…" abre a modal antiga com as ações de hoje.
      if (root.FORK_GAME_DETAILS && root.FORK_GAME_DETAILS.open) root.FORK_GAME_DETAILS.open(st.game, st.shelf, st.ctx);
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

  // ---------- dados (pontes que já existem; nenhum IPC novo) ----------

  function load() {
    const seq = st.seq;
    const live = () => st && st.seq === seq && st.host && st.host.isConnected;
    const api = forkApi();
    const { game } = st;
    if (!api) return;
    if (api.activityByGame) api.activityByGame(game.id).then(res => { if (live() && res) { st.act = res; scheduleDraw(); } }).catch(e => console.warn('[fork:desktop-game] atividade:', e && e.message));
    if (api.achievementsGame) api.achievementsGame(game.id).then(res => { if (live() && res && Number(res.total) > 0) { st.ach = { total: res.total, earned: res.earned }; scheduleDraw(); } }).catch(e => console.warn('[fork:desktop-game] conquistas:', e && e.message));
    if (api.saveVaultList) api.saveVaultList({ force: false }).then(res => { if (live()) { st.vault = R().findVaultEntry(res, game); if (st.vault) scheduleDraw(); } }).catch(e => console.warn('[fork:desktop-game] cofre:', e && e.message));
    if (api.manualsGet) api.manualsGet(game.id).then(res => { if (live() && res && res.custom) { st.manual = true; scheduleDraw(); } }).catch(e => console.warn('[fork:desktop-game] manual:', e && e.message));
    if (api.modsState) api.modsState(game.id).then(res => {
      if (!live() || !res) return;
      st.modsActive = (Array.isArray(res.mods) ? res.mods : []).filter(m => m && m.enabled).length;
      if (st.modsActive) scheduleDraw();
    }).catch(e => console.warn('[fork:desktop-game] mods:', e && e.message));
  }

  // ---------- ciclo de vida ----------

  let seqCounter = 0;
  function onMouseUp(e) { if (e.button === 3) { e.preventDefault(); goBack(); } } // botão Voltar do mouse (D3)

  function mount(host, ctx, opts = {}) {
    unmount();
    if (!host || !opts.game || !R()) return false;
    const cfg = configOf(ctx);
    const favs = (cfg.ui && Array.isArray(cfg.ui.favorites)) ? cfg.ui.favorites : [];
    st = {
      seq: ++seqCounter, host, ctx, game: opts.game, shelf: opts.shelf || null, onBack: opts.onBack || null,
      tab: 'overview', fav: favs.includes(opts.game.id), status: (cfg.games && cfg.games[opts.game.id] && cfg.games[opts.game.id].status) || '',
      act: null, ach: null, vault: null, manual: false, modsActive: 0
    };
    host.addEventListener('mouseup', onMouseUp);
    draw();
    load();
    return true;
  }

  function unmount() {
    if (drawQueued) { cancelAnimationFrame(drawQueued); drawQueued = 0; }
    if (st && st.host) st.host.removeEventListener('mouseup', onMouseUp);
    st = null;
  }

  // Ações já traduzidas pelo roteador (manager → recomp-hub). true = consumida.
  function handleAction(act) {
    if (!st) return false;
    if (act === 'back') { goBack(); return true; }
    if (act === 'lb' || act === 'rb') return true; // só a Visão geral existe na fatia 1; não deixa trocar a seção do menu
    if (act === 'x') { toggleFav(); return true; }
    return false;
  }

  const api = { mount, unmount, handleAction, isMounted: () => !!st, currentGameId: () => (st ? st.game.id : null) };
  root.FORK_DESKTOP_GAME = api;
})(window);
