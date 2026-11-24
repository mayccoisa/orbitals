'use strict';
// [FORK] Tema Console (fatia 3): Biblioteca em lombadas (D5, D7). A seção abre sempre na escolha de
// plataforma; A numa lombada abre a grade daquela plataforma; A num jogo abre o perfil do jogo
// (D11: nada aqui inicia jogo). Montada pela casca (console.js) na seção Biblioteca.
(function (root) {
  const DAY = 86400000;
  const WINDOW_DAYS = 30;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  // ---- partes puras (testadas em tests/fork/theme-console-library.test.js) ----

  // No PC: lojas separadas da estante pc e os jogos locais; o resto é emulador.
  function groupOf(p) {
    if (!p) return 'emu';
    const real = p._realShelf || p;
    if (p.kind === 'steam' || real.id === 'pc' || p.id === 'pc' || p.id === 'local') return 'pc';
    return 'emu';
  }

  // Segundos jogados por plataforma nos últimos 30 dias, a partir dos segundos por jogo.
  function platformSeconds(platforms, secByGame) {
    const out = {};
    for (const p of platforms || []) {
      let sum = 0;
      for (const g of (p && p.games) || []) sum += (g && secByGame && secByGame[g.id]) || 0;
      out[p.id] = sum;
    }
    return out;
  }

  // D5: Todos os jogos primeiro; depois No PC e Emuladores, cada grupo por horas nos últimos 30 dias,
  // desempate por horas totais e então pelo nome.
  function orderSpines(platforms, sec30, totals) {
    const list = (platforms || []).filter(p => p && Array.isArray(p.games) && p.games.length);
    const all = list.find(p => p.id === 'all' || p.isVirtualAll) || null;
    const rest = list.filter(p => p !== all);
    const s30 = id => (sec30 && sec30[id]) || 0;
    const tot = id => (totals && totals[id]) || 0;
    const cmp = (a, b) => s30(b.id) - s30(a.id) || tot(b.id) - tot(a.id) || byName(a.name || a.id, b.name || b.id);
    const groups = [];
    if (all) groups.push({ id: 'all', label: '', items: [all] });
    const pc = rest.filter(p => groupOf(p) === 'pc').sort(cmp);
    const emu = rest.filter(p => groupOf(p) === 'emu').sort(cmp);
    if (pc.length) groups.push({ id: 'pc', label: 'No PC', items: pc });
    if (emu.length) groups.push({ id: 'emu', label: 'Emuladores', items: emu });
    return groups;
  }

  // Jogos jogados dentro da janela: só esses pedem a linha do tempo de 30 dias.
  function recentlyPlayed(games, stats, now) {
    const cut = (now || Date.now()) - WINDOW_DAYS * DAY;
    const seen = new Set();
    const out = [];
    for (const g of games || []) {
      const st = g && stats && stats[g.id];
      if (!st || (st.lastMs || 0) < cut || seen.has(g.id)) continue;
      seen.add(g.id);
      out.push(g.id);
    }
    return out;
  }

  function fmtHours(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    return `${h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)} h`;
  }

  // ---- tela ----
  let st = null;
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;

  function platformsOf(ctx) {
    if (ctx.getStorePlatforms) return ctx.getStorePlatforms() || [];
    return (ctx.getShelves() || []).filter(s => s && s.id !== 'home' && Array.isArray(s.games) && s.games.length);
  }

  function nameOf(p) {
    if (!p) return '';
    if (p.id === 'all' || p.isVirtualAll) return 'Todos os jogos';
    const meta = (st.ctx.getPlatformMeta && st.ctx.getPlatformMeta()) || {};
    return (meta[p.id] && meta[p.id].name) || p.name || String(p.id).toUpperCase();
  }

  // Busca as horas de 30 dias por jogo, só dos jogados na janela, sem IPC novo (activityTimeline).
  async function loadSec30(games, stats) {
    const api = forkApi();
    const ids = recentlyPlayed(games, stats, Date.now());
    const out = {};
    if (!api || !api.activityTimeline) return out;
    await Promise.all(ids.map(id => Promise.resolve(api.activityTimeline({ range: '30d', gameId: id }))
      .then(d => { out[id] = ((d && d.buckets) || []).reduce((n, b) => n + (b.totalSec || 0), 0); })
      .catch(err => { console.warn('[fork:console-library] linha do tempo falhou', id, err && err.message); })));
    return out;
  }

  function spinesHtml() {
    if (!st.groups.length) {
      return `<div class="fkl-empty"><p class="fkl-lead">Nenhum jogo na biblioteca ainda.</p>
        <button type="button" class="fkc-btn" data-empty-settings data-fx data-fx-group="content" data-fx-id="lib-empty" data-fx-default data-fx-hints="ok:Abrir Configurações">Abrir Configurações</button></div>`;
    }
    return `<div class="fkl-spines" role="list" aria-label="Plataformas">${st.groups.map(gr => `
      <div class="fkl-group" role="group" aria-label="${esc(gr.label || 'Todos os jogos')}">
        ${gr.label ? `<p class="fkl-group-label">${esc(gr.label)}</p>` : '<p class="fkl-group-label" aria-hidden="true">&nbsp;</p>'}
        <div class="fkl-group-row">${gr.items.map(p => {
          const s30 = st.sec30[p.id] || 0;
          const sub = s30 ? `${fmtHours(s30)} em 30 dias` : `${p.games.length} ${p.games.length === 1 ? 'jogo' : 'jogos'}`;
          return `<button type="button" class="fkl-spine${p.id === 'all' ? ' fkl-spine-all' : ''}" role="listitem" data-plat="${esc(p.id)}"
            data-fx data-fx-group="content" data-fx-id="spine-${esc(p.id)}"${p.id === st.firstId ? ' data-fx-default' : ''}
            data-fx-hints="ok:Abrir;back:Ir para a barra" aria-label="${esc(nameOf(p))}, ${esc(sub)}">
            <span class="fkl-spine-name">${esc(nameOf(p))}</span>
            <span class="fkl-spine-sub">${esc(sub)}</span>
          </button>`;
        }).join('')}</div>
      </div>`).join('')}</div>`;
  }

  function gridHtml(p) {
    const stats = st.ctx.getGameStats() || {};
    const games = (p.games || []).filter(g => g && g.kind !== 'random').slice().sort((a, b) => byName(a.title, b.title));
    st.games = games;
    const tiles = games.map((g, i) => {
      const h = fmtHours(stats[g.id] && stats[g.id].totalSec);
      return `<button type="button" class="fkl-tile" data-gi="${i}" data-fx data-fx-group="content" data-fx-id="game-${esc(g.id)}"${i === 0 ? ' data-fx-default' : ''}
        data-fx-hints="ok:Abrir jogo;back:Plataformas" aria-label="${esc(g.title)}${h ? ', ' + esc(h) : ''}">
        <span class="fkl-cover"><span class="fkl-cover-fallback">${esc(g.title)}</span></span>
        <span class="fkl-name">${esc(g.title)}</span>
        <span class="fkl-hours">${h ? esc(h) : 'Sem horas'}</span>
      </button>`;
    }).join('');
    return `<div class="fkl-head"><h1 class="fkl-title">${esc(nameOf(p))}</h1><p class="fkl-count">${games.length} ${games.length === 1 ? 'jogo' : 'jogos'}</p></div>
      <div class="fkl-grid" role="list" aria-label="Jogos de ${esc(nameOf(p))}">${tiles || '<p class="fkl-lead">Nenhum jogo nesta plataforma.</p>'}</div>`;
  }

  // Capas só quando a peça chega perto da tela: a grade de Todos os jogos pode ter milhares.
  function watchCovers() {
    if (st.io) { st.io.disconnect(); st.io = null; }
    const grid = st.host.querySelector('.fkl-grid');
    if (!grid || !st.ctx.getCoverUrl) return;
    const fill = el => {
      const g = st.games[Number(el.getAttribute('data-gi'))];
      const url = g ? st.ctx.getCoverUrl(g) : '';
      const box = el.querySelector('.fkl-cover');
      if (url && box && !box.querySelector('img')) box.insertAdjacentHTML('afterbegin', `<img src="${esc(url)}" alt="" decoding="async" onerror="this.remove()">`);
    };
    if (typeof IntersectionObserver === 'undefined') { grid.querySelectorAll('[data-gi]').forEach(fill); return; }
    st.io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { fill(e.target); st.io.unobserve(e.target); } }), { root: st.host.querySelector('.fkl'), rootMargin: '400px' });
    grid.querySelectorAll('[data-gi]').forEach(el => st.io.observe(el));
  }

  function render() {
    const wrap = st.host.querySelector('.fkl');
    if (!wrap) return;
    if (st.view === 'grid') {
      const p = st.platforms.find(x => x.id === st.platId);
      if (!p) { st.view = 'spines'; return render(); }
      wrap.innerHTML = gridHtml(p);
      wrap.querySelectorAll('[data-gi]').forEach(b => b.addEventListener('click', () => openGame(Number(b.getAttribute('data-gi')))));
      watchCovers();
    } else {
      if (st.io) { st.io.disconnect(); st.io = null; }
      wrap.innerHTML = spinesHtml();
      wrap.querySelectorAll('[data-plat]').forEach(b => b.addEventListener('click', () => openPlatform(b.getAttribute('data-plat'))));
      const es = wrap.querySelector('[data-empty-settings]');
      if (es) es.addEventListener('click', () => st.ctx.openSettings && st.ctx.openSettings({}));
    }
    wrap.classList.toggle('fkl-is-grid', st.view === 'grid');
  }

  function openGame(i) {
    const g = st && st.games[i];
    if (!g || !st.ctx.openDetails) return;
    const p = st.platforms.find(x => x.id === st.platId);
    st.ctx.openDetails(g, (g && g._realShelf) || (p && (p._realShelf || p)));
  }

  function openPlatform(id) {
    st.view = 'grid';
    st.platId = id;
    render();
    if (st.engine) st.engine.enterGroup('content');
  }

  function backToSpines() {
    const id = st.platId;
    st.view = 'spines';
    render();
    const el = st.host.querySelector(`[data-plat="${CSS.escape(id || '')}"]`);
    if (st.engine) { if (el) st.engine.focus(el); else st.engine.enterGroup('content'); }
  }

  function computeGroups() {
    const ctx = st.ctx;
    const totals = {};
    const pStats = (ctx.getPlatformStats && ctx.getPlatformStats()) || {};
    for (const p of st.platforms) totals[p.id] = (pStats[p.id] && pStats[p.id].totalSec) || 0;
    st.sec30 = platformSeconds(st.platforms, st.secByGame);
    st.groups = orderSpines(st.platforms, st.sec30, totals);
    const first = st.groups[0] && st.groups[0].items[0];
    st.firstId = first ? first.id : '';
  }

  function mount(host, ctx, engine) {
    unmount();
    st = { host, ctx, engine, view: 'spines', platId: '', games: [], platforms: platformsOf(ctx), secByGame: {}, sec30: {}, groups: [], io: null, token: {} };
    host.innerHTML = '<div class="fkl"></div>';
    computeGroups();
    render();
    // As horas de 30 dias chegam depois: reordena só se o usuário ainda está nas lombadas.
    const token = st.token;
    const all = st.platforms.find(p => p.id === 'all') || { games: st.platforms.flatMap(p => p.games || []) };
    loadSec30(all.games, ctx.getGameStats() || {}).then(map => {
      if (!st || st.token !== token) return;
      st.secByGame = map;
      const focusedId = st.engine && st.engine.focused() && st.engine.focused().getAttribute('data-plat');
      computeGroups();
      if (st.view !== 'spines') return;
      const inside = st.engine && st.engine.focused() && st.host.contains(st.engine.focused());
      render();
      if (inside) {
        const el = st.host.querySelector(`[data-plat="${CSS.escape(focusedId || st.firstId)}"]`);
        if (el) st.engine.focus(el, 'restore');
      }
    });
  }

  function unmount() {
    if (!st) return;
    if (st.io) st.io.disconnect();
    st.token = null;
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  // Devolve true (usou), 'bar' (subir para a barra) ou false.
  function handleAction(act, engine) {
    if (!st) return false;
    if (engine) st.engine = engine;
    if (act === 'back') {
      if (st.view === 'grid') { backToSpines(); return true; }
      return 'bar';
    }
    if (act === 'ok') {
      const f = st.engine && st.engine.focused();
      if (f && f.hasAttribute('data-plat')) { openPlatform(f.getAttribute('data-plat')); return true; }
      if (f && f.hasAttribute('data-gi')) { openGame(Number(f.getAttribute('data-gi'))); return true; }
      if (f) f.click();
      return true;
    }
    const moved = st.engine ? st.engine.handle(act) : false;
    // o foco espacial alcança a barra: saiu da Biblioteca, a casca assume a zona da barra
    const now = st.engine && st.engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = {
    mount, unmount, handleAction, groupOf, orderSpines, platformSeconds, recentlyPlayed, fmtHours,
    isMounted: () => !!st,
    isDeep: () => !!(st && st.view === 'grid')
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_LIBRARY = api;
})(typeof window !== 'undefined' ? window : globalThis);
