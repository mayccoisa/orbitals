'use strict';
// [FORK] Tela dedicada de Perfil do tema Console (primeira aba do Perfil, antes de Conquistas).
// Mostra identidade do jogador, métricas da coleção, resumo interativo das abas e jogos mais jogados.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via console.js.
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const home = () => root.FORK_CONSOLE_HOME || null;
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const bsApi = () => root.boxshelf || null;
  const cssUrl = u => `url("${String(u).replace(/["\\\n]/g, c => '\\' + c)}")`;

  function fmtDuration(sec) {
    if (home() && home().fmtDuration) return home().fmtDuration(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s ? 'menos de 1 min' : '0 min';
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  }

  function fmtWhen(ms) {
    if (home() && home().fmtWhen) return home().fmtWhen(ms);
    return ms ? new Date(ms).toLocaleDateString('pt-BR') : 'Nunca jogado';
  }

  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return a.front || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || a.icon || '';
  }

  function heroOf(ctx, g) {
    if (!g) return '';
    return (g.art && (g.art.hero || g.art.front)) || (g.info && (g.info.bg || (g.info.shots && g.info.shots[0]))) || (ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : '') || '';
  }

  function computeRank(totalSec, earnedAch) {
    const hours = Math.floor(Math.max(0, Number(totalSec) || 0) / 3600);
    const xp = hours * 10 + Math.max(0, Number(earnedAch) || 0) * 4;
    const level = Math.max(1, Math.floor(Math.sqrt(xp / 25)) + 1);
    const title = level >= 25 ? 'Lenda' : level >= 15 ? 'Veterano' : level >= 8 ? 'Explorador' : level >= 3 ? 'Jogador ativo' : 'Iniciante';
    return { level, title };
  }

  function indexEntries(ctx) {
    const map = new Map();
    const platforms = [];
    for (const sh of (ctx && ctx.getShelves ? ctx.getShelves() : []) || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games) || !sh.games.length) continue;
      platforms.push(sh);
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || map.has(g.id)) continue;
        map.set(g.id, { game: g, shelf: g._realShelf || sh });
      }
    }
    return { byId: map, totalGames: map.size, totalPlatforms: platforms.length };
  }

  let st = null;

  function renderProfile(data) {
    if (!st || !st.host) return;
    const { ctx, shell, idx } = st;
    const summary = data.summary || (ctx.getSummary && ctx.getSummary()) || {};
    const gameStats = (ctx.getGameStats && ctx.getGameStats()) || {};
    const cfg = (ctx.getConfig && ctx.getConfig()) || {};
    const favCount = ((cfg.ui && cfg.ui.favorites) || []).length;
    const ach = data.ach || { summary: { earned: 0, total: 0, completed: 0, games: 0 }, items: [] };
    const achSum = ach.summary || { earned: 0, total: 0, completed: 0, games: 0 };
    const achPct = achSum.total ? Math.min(100, Math.round((achSum.earned / achSum.total) * 100)) : 0;
    const ra = data.ra || null;
    const caps = data.caps || { items: [], totalFiltered: 0 };
    const timeline = (data.timeline && data.timeline.buckets) || [];
    const vault = data.vault || { entries: [], external: [] };
    const vaultCount = (vault.entries || []).length + (vault.external || []).length;
    const vaultSnaps = [...(vault.entries || []), ...(vault.external || [])].reduce((acc, e) => acc + ((e.snapshots && e.snapshots.length) || 0), 0);

    const topStats = Object.entries(gameStats)
      .filter(([id]) => idx.byId.has(id))
      .sort((a, b) => ((b[1] && b[1].totalSec) || 0) - ((a[1] && a[1].totalSec) || 0))
      .slice(0, 5)
      .map(([id, gstat]) => ({ ...idx.byId.get(id), stat: gstat }));

    const leadGame = (topStats[0] && topStats[0].game) || null;
    const heroBg = leadGame ? heroOf(ctx, leadGame) : '';
    const rank = computeRank(summary.totalSec, achSum.earned);
    const displayName = (ra && ra.user) || 'Seu Perfil';
    const maxBucket = timeline.reduce((mx, b) => Math.max(mx, b.totalSec || 0), 0) || 1;
    const weekTotal = timeline.reduce((sum, b) => sum + (b.totalSec || 0), 0);
    const recentCap = caps.items && caps.items[0];
    const recentAchGame = ach.items && ach.items[0];

    const barsHtml = timeline.length
      ? `<div class="fkp-bars" aria-hidden="true">${timeline.slice(-7).map(b => {
          const pct = Math.max(8, Math.round(((b.totalSec || 0) / maxBucket) * 100));
          return `<span class="fkp-bar-col"><span class="fkp-bar-fill" style="height:${pct}%"></span></span>`;
        }).join('')}</div>`
      : '';

    const topGamesHtml = topStats.length
      ? topStats.map((entry, i) => {
          const g = entry.game;
          const cov = realArtOf(g);
          const logo = platLogoOf(entry.shelf, g);
          const hrs = fmtDuration(entry.stat && entry.stat.totalSec);
          const when = fmtWhen(entry.stat && entry.stat.lastMs);
          return `<button type="button" class="fkl-tile" data-pgi="${i}" data-fx data-fx-group="content" data-fx-id="p-top-${esc(g.id)}"
            data-fx-hints="ok:Abrir jogo;back:Barra">
            <span class="fkl-cover"><span class="fkl-cover-fallback">${esc(g.title)}</span>${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : ''}</span>
            <span class="fkl-name">${esc(g.title)}</span>
            <span class="fkl-hours">${ico('clock')}${esc(hrs)}</span>
            <span class="fkp-last-when">${ico('calendar')}${esc(when)}</span>
          </button>`;
        }).join('')
      : `<p class="fkp-muted">Jogue qualquer título da sua biblioteca para ver seu histórico de favoritos e mais jogados aqui.</p>`;

    st.topGames = topStats;
    st.host.innerHTML = `<div class="fkp">
      <section class="fkp-hero"${heroBg ? ` style="--fkp-hero-img:${esc(cssUrl(heroBg))}"` : ''}>
        <div class="fkp-hero-bg" aria-hidden="true"></div>
        <div class="fkp-identity">
          <div class="fkp-avatar-ring">
            ${ra && ra.pic ? `<img src="${esc(ra.pic)}" alt="" onerror="this.remove()">` : `<span class="fkp-avatar-ico">${ico('user')}</span>`}
          </div>
          <div class="fkp-id-copy">
            <div class="fkp-badges">
              <span class="fkp-badge fkp-badge-lvl">Nível ${rank.level} · ${esc(rank.title)}</span>
              ${summary.streakDays > 0 ? `<span class="fkp-badge">${ico('calendar')}${summary.streakDays} ${summary.streakDays === 1 ? 'dia seguido' : 'dias seguidos'}</span>` : ''}
            </div>
            <h1 class="fkp-name">${esc(displayName)}</h1>
            <p class="fkp-sub">${ra && ra.points ? `${Number(ra.points).toLocaleString('pt-BR')} pts no RetroAchievements · ` : ''}${ico('game')}${idx.totalGames.toLocaleString('pt-BR')} · ${ico('spines')}${idx.totalPlatforms} plataformas</p>
          </div>
        </div>
        <div class="fkp-kpis">
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('clock')}<span>Tempo jogado</span></span>
            <span class="fkp-kpi-val">${esc(fmtDuration(summary.totalSec || 0))}</span>
            <span class="fkp-kpi-sub">${summary.last30Sec ? `${esc(fmtDuration(summary.last30Sec))} nos últimos 30 dias` : 'Histórico acumulado'}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('trophy')}<span>Conquistas</span></span>
            <span class="fkp-kpi-val">${achSum.earned.toLocaleString('pt-BR')}</span>
            <span class="fkp-kpi-sub">${achSum.completed} ${achSum.completed === 1 ? 'jogo 100% concluído' : 'jogos 100% concluídos'}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('game')}<span>Biblioteca</span></span>
            <span class="fkp-kpi-val">${idx.totalGames.toLocaleString('pt-BR')}</span>
            <span class="fkp-kpi-sub">${ico('star')}${favCount} ${favCount === 1 ? 'favorito' : 'favoritos'}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('calendar')}<span>Sessões</span></span>
            <span class="fkp-kpi-val">${Number(summary.totalSessions || 0).toLocaleString('pt-BR')}</span>
            <span class="fkp-kpi-sub">${Number(summary.activeDays || 0)} dias ativos</span>
          </div>
        </div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-cards">
          <button type="button" class="fkp-card" data-ptab="achievements" data-fx data-fx-group="content" data-fx-id="p-card-ach" data-fx-default data-fx-hints="ok:Abrir Conquistas;back:Barra">
            <span class="fkp-card-top">${ico('trophy')}<span>Conquistas</span><span class="fkp-card-pct">${achPct}%</span></span>
            <span class="fkp-card-main">${achSum.earned.toLocaleString('pt-BR')} de ${achSum.total.toLocaleString('pt-BR')}</span>
            <span class="fkp-progress"><span style="width:${achPct}%"></span></span>
            <span class="fkp-card-foot">${recentAchGame ? `Recente: ${esc(recentAchGame.title)}` : 'Ver catálogo completo'}</span>
          </button>

          <button type="button" class="fkp-card" data-ptab="captures" data-fx data-fx-group="content" data-fx-id="p-card-cap" data-fx-hints="ok:Abrir Capturas;back:Barra">
            <span class="fkp-card-top">${ico('camera')}<span>Capturas</span></span>
            <span class="fkp-card-main">${Number(caps.totalFiltered || (caps.items && caps.items.length) || 0).toLocaleString('pt-BR')} ${(caps.totalFiltered === 1 ? 'registro' : 'registros')}</span>
            ${recentCap && (recentCap.thumbUrl || recentCap.url) ? `<span class="fkp-cap-preview"><img src="${esc(recentCap.thumbUrl || recentCap.url)}" alt="" loading="lazy"></span>` : ''}
            <span class="fkp-card-foot">${recentCap && recentCap.gameTitle ? esc(recentCap.gameTitle) : 'Galeria organizada por jogo'}</span>
          </button>

          <button type="button" class="fkp-card" data-ptab="activity" data-fx data-fx-group="content" data-fx-id="p-card-act" data-fx-hints="ok:Abrir Atividade;back:Barra">
            <span class="fkp-card-top">${ico('activity')}<span>Últimos 7 dias</span></span>
            <span class="fkp-card-main">${esc(fmtDuration(weekTotal || summary.last7Sec || 0))}</span>
            ${barsHtml}
            <span class="fkp-card-foot">Gráficos por dia, jogo e plataforma</span>
          </button>

          <button type="button" class="fkp-card" data-ptab="saves" data-fx data-fx-group="content" data-fx-id="p-card-save" data-fx-hints="ok:Abrir Cofre de saves;back:Barra">
            <span class="fkp-card-top">${ico('save')}<span>Cofre de saves</span></span>
            <span class="fkp-card-main">${vaultCount} ${vaultCount === 1 ? 'jogo protegido' : 'jogos protegidos'}</span>
            <span class="fkp-card-foot">${vaultSnaps} ${vaultSnaps === 1 ? 'cópia salva em ZIP' : 'cópias salvas em ZIP'}</span>
          </button>
        </div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-sec-head">
          <h2>Mais jogados da sua coleção</h2>
          <button type="button" class="fkc-btn" data-psec="library" data-fx data-fx-group="content" data-fx-id="p-go-lib" data-fx-hints="ok:Ir para Biblioteca;back:Barra">Explorar biblioteca</button>
        </div>
        <div class="fkp-top-grid">${topGamesHtml}</div>
      </section>
    </div>`;

    st.host.querySelectorAll('[data-ptab]').forEach(btn => {
      btn.addEventListener('click', () => shell && shell.setTab && shell.setTab(btn.getAttribute('data-ptab')));
    });
    st.host.querySelectorAll('[data-psec]').forEach(btn => {
      btn.addEventListener('click', () => shell && shell.goSection && shell.goSection(btn.getAttribute('data-psec')));
    });
    st.host.querySelectorAll('[data-pgi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = st && st.topGames && st.topGames[Number(btn.getAttribute('data-pgi'))];
        if (entry && ctx && ctx.openDetails) ctx.openDetails(entry.game, entry.shelf);
      });
    });

    if (ctx && ctx.getCoverUrl) {
      st.host.querySelectorAll('[data-pgi]').forEach(el => {
        const box = el.querySelector('.fkl-cover');
        if (!box || box.querySelector('.fkl-cover-img')) return;
        const entry = st.topGames[Number(el.getAttribute('data-pgi'))];
        const url = entry && entry.game ? ctx.getCoverUrl(entry.game) : '';
        if (url) box.insertAdjacentHTML('afterbegin', `<img class="fkl-cover-img" src="${esc(url)}" alt="" decoding="async" onerror="this.remove()">`);
      });
    }
  }

  function mount(host, ctx, shell, engine) {
    unmount();
    const idx = indexEntries(ctx);
    const token = Symbol('profile');
    st = { host, ctx, shell, engine, idx, token, topGames: [] };
    renderProfile({});

    const api = forkApi();
    const bs = bsApi();
    Promise.all([
      api && api.activitySummary ? api.activitySummary().catch(() => null) : Promise.resolve(null),
      api && api.achievementsList ? api.achievementsList({ page: 0 }).catch(() => null) : Promise.resolve(null),
      api && api.capturesGallery ? api.capturesGallery({ pageSize: 4 }).catch(() => null) : Promise.resolve(null),
      api && api.activityTimeline ? api.activityTimeline({ range: '7d' }).catch(() => null) : Promise.resolve(null),
      api && api.saveVaultList ? api.saveVaultList({ force: false }).catch(() => null) : Promise.resolve(null),
      bs && bs.raProfile ? bs.raProfile().catch(() => null) : Promise.resolve(null)
    ]).then(([summary, ach, caps, timeline, vault, ra]) => {
      if (!st || st.token !== token) return;
      const focused = st.engine && st.engine.focused();
      const inside = !!(focused && st.host.contains(focused));
      const fxId = inside ? focused.getAttribute('data-fx-id') : '';
      renderProfile({ summary, ach, caps, timeline, vault, ra });
      if (inside && st.engine) {
        const nextEl = (fxId && st.host.querySelector(`[data-fx-id="${fxId}"]`)) || st.host.querySelector('[data-fx-default]');
        if (nextEl) st.engine.focus(nextEl, 'restore');
      }
    });
  }

  function unmount() {
    if (!st) return;
    st.token = null;
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  function handleAction(act, engine) {
    if (!st) return false;
    if (act === 'back') return 'bar';
    if (act === 'ok') {
      const f = engine && engine.focused();
      if (f) f.click();
      return true;
    }
    const moved = engine ? engine.handle(act) : false;
    const now = engine && engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = { mount, unmount, handleAction, computeRank, isMounted: () => !!st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_PROFILE = api;
})(typeof window !== 'undefined' ? window : globalThis);
