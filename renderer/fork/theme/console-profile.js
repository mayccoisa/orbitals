'use strict';
// [FORK] Tela dedicada de Perfil do tema Console (primeira aba do Perfil, antes de Conquistas).
// Mostra identidade do jogador, métricas da coleção, resumo interativo das abas e jogos mais jogados.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via console.js.
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const home = () => root.FORK_CONSOLE_HOME || null;
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const tierTrophy = t => {
    if (t === 'platinum') {
      return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpPlatG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="55%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs><path d="M7 3h10v6a5 5 0 0 1-10 0V3z" fill="url(#fkpPlatG)"/><path d="M7 5H3.5v2.2A3.3 3.3 0 0 0 6.8 10.5H7.2M17 5h3.5v2.2a3.3 3.3 0 0 1-3.3 3.3h-.4" fill="none" stroke="#bae6fd" stroke-width="1.7" stroke-linecap="round"/><path d="M12 4.8l1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 10.3l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35z" fill="#0c4a6e" opacity=".78"/><path d="M10.5 14h3v3.5h-3zM8 17.5h8v1.8H8zM6.8 19.8h10.4v1.7H6.8z" fill="url(#fkpPlatG)"/></svg>';
    }
    if (t === 'gold') {
      return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpGoldG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkpGoldG)"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M12 5.2l.95 1.9 2.1.3-1.52 1.48.36 2.1L12 9.98l-1.89 1 .36-2.1L8.95 7.4l2.1-.3z" fill="#78350f" opacity=".7"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="url(#fkpGoldG)"/></svg>';
    }
    if (t === 'silver') {
      return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpSilvG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="55%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient></defs><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkpSilvG)"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#e2e8f0" stroke-width="1.7" stroke-linecap="round"/><path d="M9.5 5.3v5.4" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="url(#fkpSilvG)"/></svg>';
    }
    return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpBrzG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fed7aa"/><stop offset="55%" stop-color="#e0915a"/><stop offset="100%" stop-color="#9a3412"/></linearGradient></defs><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkpBrzG)"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fed7aa" stroke-width="1.7" stroke-linecap="round"/><path d="M9.5 5.3v5.4" stroke="#ffedd5" stroke-width="1.3" stroke-linecap="round" opacity=".45"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="url(#fkpBrzG)"/></svg>';
  };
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

  const AVATAR_COUNT = 62;
  const DEFAULT_AVATAR = 'fork/avatars/avatar-01.png';
  function avatarList() {
    const out = [];
    for (let i = 1; i <= AVATAR_COUNT; i++) {
      out.push(`fork/avatars/avatar-${String(i).padStart(2, '0')}.png`);
    }
    return out;
  }
  function resolveAvatar(cfg, ra) {
    const saved = cfg && cfg.ui && typeof cfg.ui.profileAvatar === 'string' ? cfg.ui.profileAvatar.trim() : '';
    if (saved) return saved;
    if (ra && ra.pic) return ra.pic;
    return DEFAULT_AVATAR;
  }
  function resolveDisplayName(cfg, ra) {
    const saved = cfg && cfg.ui && typeof cfg.ui.profileName === 'string' ? cfg.ui.profileName.trim() : '';
    if (saved) return saved;
    if (ra && ra.user) return String(ra.user).trim();
    return 'Seu Perfil';
  }
  const normKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function fmtSessionStamp(startMs, endMs) {
    if (!startMs && !endMs) return '';
    const ref = startMs || endMs;
    const d = new Date(ref);
    const day = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const t1 = startMs ? new Date(startMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    const t2 = endMs ? new Date(endMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    if (t1 && t2 && t1 !== t2) return `${day} · ${t1} às ${t2}`;
    return t1 ? `${day} · ${t1}` : day;
  }

  function indexEntries(ctx) {
    const map = new Map();
    const byNorm = new Map();
    const platforms = [];
    for (const sh of (ctx && ctx.getShelves ? ctx.getShelves() : []) || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games) || !sh.games.length) continue;
      platforms.push(sh);
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || map.has(g.id)) continue;
        const entry = { game: g, shelf: g._realShelf || sh };
        map.set(g.id, entry);
        const nk = normKey(g.title);
        if (nk && !byNorm.has(nk)) byNorm.set(nk, entry);
      }
    }
    return { byId: map, byNorm, totalGames: map.size, totalPlatforms: platforms.length };
  }

  let st = null;
  let avModal = null;

  async function persistProfile(patch) {
    if (!st || !patch) return;
    const cfg = st.ctx && st.ctx.getConfig ? st.ctx.getConfig() : null;
    if (cfg) {
      cfg.ui = cfg.ui || {};
      if (patch.profileAvatar != null) cfg.ui.profileAvatar = patch.profileAvatar;
      if (patch.profileName != null) cfg.ui.profileName = patch.profileName;
    }
    const bs = bsApi();
    try {
      if (bs && bs.getConfig && bs.saveConfig) {
        const res = await bs.getConfig();
        if (res && res.config) {
          res.config.ui = res.config.ui || {};
          if (patch.profileAvatar != null) res.config.ui.profileAvatar = patch.profileAvatar;
          if (patch.profileName != null) res.config.ui.profileName = patch.profileName;
          await bs.saveConfig(res.config);
        }
      }
    } catch {}
    // [FORK] Multi conta: the name and avatar belong to the active account
    try {
      const f = bs && bs.fork;
      if (f && f.profilesList && f.profilesUpdate) {
        const l = await f.profilesList();
        const name = patch.profileName != null && String(patch.profileName).trim() ? { name: patch.profileName } : {};
        const avatar = patch.profileAvatar != null ? { avatar: patch.profileAvatar } : {};
        if (name.name || avatar.avatar) await f.profilesUpdate({ id: l.active, ...name, ...avatar });
      }
    } catch (e) { console.warn('[fork:contas] conta não atualizada:', e.message); }
    if (patch.profileAvatar != null && st && st.shell && st.shell.syncAvatar) st.shell.syncAvatar();
  }

  function closeAvatarPicker(silent) {
    if (!avModal) return;
    const cur = avModal;
    avModal = null;
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function onAvatarModalAction(act) {
    if (!avModal) return false;
    if (act === 'back') { closeAvatarPicker(); return true; }
    return false;
  }

  function openAvatarPicker(focusNameInput) {
    if (!st || !st.engine) return false;
    const mountHost = (st.shell && st.shell.modalHost && st.shell.modalHost()) || (st.host && st.host.closest && st.host.closest('.fkc')) || root.document.body;
    if (!mountHost) return false;
    if (avModal) closeAvatarPicker(true);
    const cfg = (st.ctx && st.ctx.getConfig && st.ctx.getConfig()) || {};
    const current = resolveAvatar(cfg, st.lastData && st.lastData.ra);
    const currentName = (cfg.ui && typeof cfg.ui.profileName === 'string' ? cfg.ui.profileName : '') || (st.lastData && st.lastData.ra && st.lastData.ra.user) || '';
    const list = avatarList();
    const el = root.document.createElement('div');
    el.className = 'fkp-av-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Personalizar perfil');
    el.setAttribute('data-fx-hints', 'ok:Selecionar;back:Fechar');
    el.innerHTML = `
      <div class="fkp-av-backdrop" data-av-close></div>
      <div class="fkp-av-dialog">
        <header class="fkp-av-head">
          <div>
            <h2 class="fkp-av-title">Personalizar perfil</h2>
            <p class="fkp-muted">Escolha seu nome de jogador e imagem (${list.length} avatares)</p>
          </div>
          <button type="button" class="fkc-btn" data-av-close data-fx data-fx-group="av-grid" data-fx-id="av-close" data-fx-hints="ok:Fechar;back:Fechar">Fechar</button>
        </header>
        <div class="fkp-name-editor">
          <label class="fkp-name-lbl" for="fkpNameInput">Nome de usuário</label>
          <form class="fkp-name-row" data-av-form>
            <input type="text" id="fkpNameInput" class="fkp-name-input" maxlength="32" value="${esc(currentName)}" placeholder="Digite seu nome de jogador" autocomplete="off">
            <button type="submit" class="fkc-btn fkp-name-save" data-av-save-name data-fx data-fx-group="av-grid" data-fx-id="av-save-name" data-fx-hints="ok:Salvar nome;back:Fechar">Salvar nome</button>
          </form>
        </div>
        <div class="fkp-av-grid">
          ${list.map((src, i) => `
            <button type="button" class="fkp-av-opt${src === current ? ' sel' : ''}" data-av-src="${esc(src)}" data-fx data-fx-group="av-grid" data-fx-id="av-${i}" ${src === current ? 'data-fx-default' : ''} aria-label="Avatar ${i + 1}" aria-pressed="${src === current ? 'true' : 'false'}">
              <img src="${esc(src)}" alt="" loading="lazy" decoding="async">
            </button>`).join('')}
        </div>
      </div>`;
    avModal = { el, opener: st.engine.focused() };
    const nameInput = el.querySelector('#fkpNameInput');
    const saveNameOnly = async () => {
      const clean = nameInput ? nameInput.value.trim().slice(0, 32) : '';
      await persistProfile({ profileName: clean });
      if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('ok');
      closeAvatarPicker(true);
      if (st) {
        renderProfile(st.lastData || {});
        const btn = st.host && st.host.querySelector('[data-p-name]');
        if (btn && st.engine) st.engine.focus(btn, 'restore');
      }
    };
    const form = el.querySelector('[data-av-form]');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); saveNameOnly(); });
    el.querySelectorAll('[data-av-close]').forEach(b => b.addEventListener('click', () => closeAvatarPicker()));
    el.querySelectorAll('[data-av-src]').forEach(b => {
      b.addEventListener('click', async () => {
        const chosen = b.getAttribute('data-av-src');
        if (!chosen) return;
        const clean = nameInput ? nameInput.value.trim().slice(0, 32) : null;
        await persistProfile({ profileAvatar: chosen, ...(clean !== null ? { profileName: clean } : {}) });
        if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('ok');
        closeAvatarPicker(true);
        if (st) {
          renderProfile(st.lastData || {});
          const btn = st.host && st.host.querySelector('[data-p-avatar]');
          if (btn && st.engine) st.engine.focus(btn, 'restore');
        }
      });
    });
    mountHost.appendChild(el);
    st.engine.pushLayer(el, onAvatarModalAction, 'profile-avatar');
    if (focusNameInput && nameInput) {
      nameInput.focus();
      nameInput.select();
    } else {
      const initial = el.querySelector('.fkp-av-opt.sel') || el.querySelector('.fkp-av-opt');
      if (initial) st.engine.focus(initial, 'restore');
    }
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
    return true;
  }

  function renderProfile(data) {
    if (!st || !st.host) return;
    st.lastData = data || {};
    const { ctx, shell, idx } = st;
    const summary = data.summary || (ctx.getSummary && ctx.getSummary()) || {};
    const rich = data.rich || null;
    const cfg = (ctx.getConfig && ctx.getConfig()) || {};
    const favCount = ((cfg.ui && cfg.ui.favorites) || []).length;
    const ach = data.ach || { summary: { earned: 0, total: 0, completed: 0, games: 0, tiers: { platinum: 0, gold: 0, silver: 0, bronze: 0 } }, items: [] };
    const achSum = ach.summary || { earned: 0, total: 0, completed: 0, games: 0, tiers: { platinum: 0, gold: 0, silver: 0, bronze: 0 } };
    const achTiers = achSum.tiers || { platinum: achSum.completed || 0, gold: 0, silver: 0, bronze: 0 };
    const platCount = Number(achTiers.platinum != null ? achTiers.platinum : (achSum.completed || 0));
    const goldCount = Number(achTiers.gold || 0);
    const silverCount = Number(achTiers.silver || 0);
    const bronzeCount = Number(achTiers.bronze || 0);
    const ra = data.ra || null;
    const caps = data.caps || { items: [], totalFiltered: 0 };
    const timeline = (data.timeline && data.timeline.buckets) || [];
    const vault = data.vault || { entries: [], external: [] };
    const vaultCount = (vault.entries || []).length + (vault.external || []).length;
    const vaultSnaps = [...(vault.entries || []), ...(vault.external || [])].reduce((acc, e) => acc + ((e.snapshots && e.snapshots.length) || 0), 0);
    const curYear = (rich && rich.year) || new Date().getFullYear();

    const findEntry = (id, title) => idx.byId.get(id) || idx.byNorm.get(normKey(title)) || null;
    const yearTopRaw = (rich && Array.isArray(rich.topGamesYear)) ? rich.topGamesYear : [];
    const topStats = yearTopRaw
      .map(item => {
        const ref = findEntry(item.id, item.title);
        if (!ref) return null;
        return { ...ref, stat: { totalSec: item.totalSec || 0, lastMs: item.lastMs || 0 } };
      })
      .filter(Boolean)
      .slice(0, 9);

    const recentSessions = ((rich && Array.isArray(rich.recentSessions)) ? rich.recentSessions : [])
      .slice(0, 8)
      .map(s => ({ ...s, ref: findEntry(s.id, s.title) }));

    const leadGame = (topStats[0] && topStats[0].game) || (recentSessions[0] && recentSessions[0].ref && recentSessions[0].ref.game) || null;
    const heroBg = leadGame ? heroOf(ctx, leadGame) : '';
    const rank = computeRank(summary.totalSec, achSum.earned);
    const displayName = resolveDisplayName(cfg, ra);
    const avatarSrc = resolveAvatar(cfg, ra);
    const favPlat = rich && Array.isArray(rich.platforms) && rich.platforms[0] ? rich.platforms[0] : null;
    const favPlatShelf = favPlat ? ((ctx.getShelves && ctx.getShelves()) || []).find(sh => sh && sh.id === favPlat.systemId) : null;
    const favPlatName = (favPlatShelf && (favPlatShelf.name || favPlatShelf.title)) || (favPlat ? String(favPlat.systemId || '').toUpperCase() : 'Sem registro');
    const favPlatLogo = favPlat ? platLogoOf(favPlatShelf || favPlat.systemId) : '';
    const favGameRaw = rich && Array.isArray(rich.topGamesAll) && rich.topGamesAll[0] ? rich.topGamesAll[0] : null;
    const favGameRef = favGameRaw ? findEntry(favGameRaw.id, favGameRaw.title) : null;
    const favGameName = (favGameRef && favGameRef.game && favGameRef.game.title) || (favGameRaw && favGameRaw.title) || 'Sem registro';
    const favGameHours = favGameRaw ? fmtDuration(favGameRaw.totalSec || 0) : '';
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
      : (rich ? emptyUi({ icon: 'clock', title: `Nada jogado em ${curYear} ainda`, text: 'Veja o histórico completo em Atividade.', compact: true }, `<p class="fkp-muted">Nenhuma sessão registrada em ${curYear} ainda.</p>`)
        : '<p class="fkp-muted">Carregando mais jogados do ano…</p>');

    const recentSessionsHtml = recentSessions.length
      ? `<div class="fkp-sess-list">${recentSessions.map((s, i) => {
          const g = s.ref && s.ref.game;
          const sh = s.ref && s.ref.shelf;
          const cov = g ? realArtOf(g) : '';
          const logo = platLogoOf(sh || s.systemId, g);
          const stamp = fmtSessionStamp(s.startedAt, s.endedAt);
          return `<button type="button" class="fkp-sess-row" data-psess="${i}" data-fx data-fx-group="content" data-fx-id="p-sess-${i}" data-fx-hints="ok:Ver resumo da sessão;back:Barra">
            <span class="fkp-sess-thumb">${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : `<span class="fkp-sess-ico">${ico('game')}</span>`}</span>
            <span class="fkp-sess-info">
              <span class="fkp-sess-title">${esc(g ? g.title : s.title)}</span>
              <span class="fkp-sess-meta">${logo ? `<img class="fkc-plat-inline" src="${esc(logo)}" alt="">` : ''}${esc((sh && (sh.name || sh.title)) || String(s.systemId || '').toUpperCase())}${stamp ? ` · ${esc(stamp)}` : ''}${s.deviceName ? ` · ${esc(s.deviceName)}` : ''}</span>
            </span>
            <span class="fkp-sess-dur">${ico('clock')}<span>${esc(fmtDuration(s.durationSec || 0))}</span></span>
          </button>`;
        }).join('')}</div>`
      : (rich ? emptyUi({ icon: 'activity', title: 'Nenhuma sessão recente', text: 'Jogue pelo Orbitals para ver suas sessões aqui.', compact: true }, '<p class="fkp-muted">Nenhuma sessão recente registrada ainda.</p>')
        : '<p class="fkp-muted">Carregando últimas sessões…</p>');

    st.topGames = topStats;
    st.recentSessions = recentSessions;
    st.host.innerHTML = `<div class="fkp">
      <section class="fkp-hero"${heroBg ? ` style="--fkp-hero-img:${esc(cssUrl(heroBg))}"` : ''}>
        <div class="fkp-hero-bg" aria-hidden="true"></div>
        <div class="fkp-identity">
          <button type="button" class="fkp-avatar-ring fkp-avatar-btn" data-p-avatar data-fx data-fx-group="content" data-fx-id="p-avatar" data-fx-hints="ok:Trocar avatar;back:Barra" aria-label="Trocar imagem do perfil">
            ${avatarSrc ? `<img src="${esc(avatarSrc)}" alt="" onerror="this.remove()">` : `<span class="fkp-avatar-ico">${ico('user')}</span>`}
            <span class="fkp-avatar-edit" aria-hidden="true">${ico('camera')}</span>
          </button>
          <div class="fkp-id-copy">
            <div class="fkp-badges">
              <span class="fkp-badge fkp-badge-lvl">Nível ${rank.level} · ${esc(rank.title)}</span>
              ${summary.streakDays > 0 ? `<span class="fkp-badge">${ico('calendar')}${summary.streakDays} ${summary.streakDays === 1 ? 'dia seguido' : 'dias seguidos'}</span>` : ''}
            </div>
            <div class="fkp-name-wrap">
              <h1 class="fkp-name">${esc(displayName)}</h1>
              <button type="button" class="fkp-edit-name-btn" data-p-name data-fx data-fx-group="content" data-fx-id="p-name" data-fx-hints="ok:Editar nome de usuário;back:Barra" aria-label="Editar nome de usuário">Editar nome</button>
            </div>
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
            <span class="fkp-kpi-head">${ico('calendar')}<span>Sessões</span></span>
            <span class="fkp-kpi-val">${Number(summary.totalSessions || 0).toLocaleString('pt-BR')}</span>
            <span class="fkp-kpi-sub">${Number(summary.activeDays || 0)} dias ativos</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('spines')}<span>Plataforma favorita</span></span>
            <span class="fkp-kpi-val fkp-kpi-text">${favPlatLogo ? `<img class="fkc-plat-inline" src="${esc(favPlatLogo)}" alt="">` : ''}<span>${esc(favPlatName)}</span></span>
            <span class="fkp-kpi-sub">${favPlat ? esc(fmtDuration(favPlat.totalSec || 0)) : 'Baseado em horas jogadas'}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('star')}<span>Jogo favorito</span></span>
            <span class="fkp-kpi-val fkp-kpi-text"><span>${esc(favGameName)}</span></span>
            <span class="fkp-kpi-sub">${favGameHours ? esc(favGameHours) : 'Baseado em horas jogadas'}</span>
          </div>
        </div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-cards">
          <button type="button" class="fkp-card" data-ptab="achievements" data-fx data-fx-group="content" data-fx-id="p-card-ach" data-fx-default data-fx-hints="ok:Abrir Conquistas;back:Barra">
            <span class="fkp-card-top">${ico('trophy')}<span>Conquistas</span><span class="fkp-card-total">${achSum.earned.toLocaleString('pt-BR')}</span></span>
            <span class="fkp-trophy-row" aria-label="Troféus por raridade">
              <span class="fkp-tier-pill fkp-tier-platinum" title="Platina">${tierTrophy('platinum')}<span>${platCount.toLocaleString('pt-BR')}</span></span>
              <span class="fkp-tier-pill fkp-tier-gold" title="Ouro">${tierTrophy('gold')}<span>${goldCount.toLocaleString('pt-BR')}</span></span>
              <span class="fkp-tier-pill fkp-tier-silver" title="Prata">${tierTrophy('silver')}<span>${silverCount.toLocaleString('pt-BR')}</span></span>
              <span class="fkp-tier-pill fkp-tier-bronze" title="Bronze">${tierTrophy('bronze')}<span>${bronzeCount.toLocaleString('pt-BR')}</span></span>
            </span>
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
          </button>
        </div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-sec-head">
          <h2>Mais jogados em ${curYear}</h2>
          <button type="button" class="fkc-btn" data-ptab="activity" data-fx data-fx-group="content" data-fx-id="p-go-alltime" data-fx-hints="ok:Ver todos os tempos em Atividade;back:Barra">Ver todos os tempos</button>
        </div>
        <div class="fkp-top-grid">${topGamesHtml}</div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-sec-head">
          <h2>Últimas sessões</h2>
          <button type="button" class="fkc-btn" data-ptab="activity" data-fx data-fx-group="content" data-fx-id="p-go-sessions" data-fx-hints="ok:Ver histórico em Atividade;back:Barra">Ver histórico completo</button>
        </div>
        ${recentSessionsHtml}
      </section>
    </div>`;

    const avBtn = st.host.querySelector('[data-p-avatar]');
    if (avBtn) avBtn.addEventListener('click', () => openAvatarPicker(false));
    const nameBtn = st.host.querySelector('[data-p-name]');
    if (nameBtn) nameBtn.addEventListener('click', () => openAvatarPicker(true));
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
    st.host.querySelectorAll('[data-psess]').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = st && st.recentSessions && st.recentSessions[Number(btn.getAttribute('data-psess'))];
        if (!s) return;
        const g = s.ref && s.ref.game;
        if (root.FORK_HUB && typeof root.FORK_HUB.openSessionSummary === 'function') {
          root.FORK_HUB.openSessionSummary({
            gameId: (g && g.id) || s.id,
            title: (g && g.title) || s.title,
            systemId: s.systemId,
            startedAt: s.startedAt,
            endedAt: s.endedAt,
            durationSec: s.durationSec
          });
          return;
        }
        if (s.ref && ctx && ctx.openDetails) ctx.openDetails(s.ref.game, s.ref.shelf);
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
    st = { host, ctx, shell, engine, idx, token, topGames: [], recentSessions: [], lastData: {} };
    renderProfile({});

    const api = forkApi();
    const bs = bsApi();
    Promise.all([
      api && api.activitySummary ? api.activitySummary().catch(() => null) : Promise.resolve(null),
      api && api.activityRich ? api.activityRich({ days: 30 }).catch(() => null) : Promise.resolve(null),
      api && api.achievementsList ? api.achievementsList({ page: 0 }).catch(() => null) : Promise.resolve(null),
      api && api.capturesGallery ? api.capturesGallery({ pageSize: 4 }).catch(() => null) : Promise.resolve(null),
      api && api.activityTimeline ? api.activityTimeline({ range: '7d' }).catch(() => null) : Promise.resolve(null),
      api && api.saveVaultList ? api.saveVaultList({ force: false }).catch(() => null) : Promise.resolve(null),
      bs && bs.raProfile ? bs.raProfile().catch(() => null) : Promise.resolve(null)
    ]).then(([summary, rich, ach, caps, timeline, vault, ra]) => {
      if (!st || st.token !== token) return;
      const focused = st.engine && st.engine.focused();
      const inside = !!(focused && st.host.contains(focused));
      const fxId = inside ? focused.getAttribute('data-fx-id') : '';
      renderProfile({ summary, rich, ach, caps, timeline, vault, ra });
      if (inside && st.engine) {
        const nextEl = (fxId && st.host.querySelector(`[data-fx-id="${fxId}"]`)) || st.host.querySelector('[data-fx-default]');
        if (nextEl) st.engine.focus(nextEl, 'restore');
      }
    });
  }

  function unmount() {
    if (avModal) closeAvatarPicker(true);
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

  const api = { mount, unmount, handleAction, computeRank, avatarList, resolveAvatar, resolveDisplayName, DEFAULT_AVATAR, AVATAR_COUNT, isMounted: () => !!st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_PROFILE = api;
})(typeof window !== 'undefined' ? window : globalThis);
