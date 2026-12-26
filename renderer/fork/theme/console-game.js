'use strict';
// [FORK] Tema Console (fatia 4): perfil do jogo (D10, D11). Tela por cima, numa camada do motor de
// foco. Jogar existe só aqui. No alto fica o Palco (docs/PERFIL-CONSOLE-PALCO-PLAN.md) com a arte e as ações, e
// embaixo as abas, as mesmas em todo jogo (23/12/2026). LB e RB trocam de aba; a seta para baixo entra no conteúdo dela;
// B volta à Visão geral e, nela, fecha e devolve o foco a quem abriu.
// A casca (console.js) troca ctx.openDetails por open().
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const LOC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  const TABS = [
    { id: 'overview', label: t('Visão geral'), icon: 'overview' },
    { id: 'achievements', label: t('Conquistas'), icon: 'trophy' },
    { id: 'activity', label: t('Atividade'), icon: 'activity' },
    { id: 'captures', label: t('Capturas'), icon: 'camera' },
    { id: 'saves', label: t('Saves'), icon: 'save' },
    { id: 'mods', label: t('Mods'), icon: 'mods' },
    { id: 'about', label: t('Sobre o jogo'), icon: 'overview' },
    { id: 'manual', label: t('Manual'), icon: 'manual' }
  ];
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const empty = o => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : `<p class="fkg-muted">${esc(o.text || o.title || '')}</p>${o.action || ''}`);
  const TIER_LABEL = { platinum: t('Platina'), gold: t('Ouro'), silver: t('Prata'), bronze: t('Bronze') };
  function tierOf(a) {
    if (!a) return 'bronze';
    if (a.categoryType && String(a.categoryType).toLowerCase() === 'platinum') return 'platinum';
    const r = a.rarity == null ? null : Number(a.rarity);
    if (r != null && Number.isFinite(r)) return r < 10 ? 'gold' : r < 30 ? 'silver' : 'bronze';
    const pts = Number(a.points) || 0;
    return pts >= 50 ? 'gold' : pts >= 20 ? 'silver' : 'bronze';
  }
  function tierTrophy(t) {
    if (t === 'platinum') {
      return '<svg class="fkg-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0V3z" fill="#7dd3fc"/><path d="M7 5H3.5v2.2A3.3 3.3 0 0 0 6.8 10.5H7.2M17 5h3.5v2.2a3.3 3.3 0 0 1-3.3 3.3h-.4" fill="none" stroke="#bae6fd" stroke-width="1.7" stroke-linecap="round"/><path d="M12 4.8l1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 10.3l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35z" fill="#0c4a6e" opacity=".78"/><path d="M10.5 14h3v3.5h-3zM8 17.5h8v1.8H8zM6.8 19.8h10.4v1.7H6.8z" fill="#38bdf8"/></svg>';
    }
    if (t === 'gold') {
      return '<svg class="fkg-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#fbbf24"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M12 5.2l.95 1.9 2.1.3-1.52 1.48.36 2.1L12 9.98l-1.89 1 .36-2.1L8.95 7.4l2.1-.3z" fill="#78350f" opacity=".7"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#d97706"/></svg>';
    }
    if (t === 'silver') {
      return '<svg class="fkg-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#cbd5e1"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#f8fafc" stroke-width="1.7" stroke-linecap="round"/><path d="M9.5 5.3v5.4" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#94a3b8"/></svg>';
    }
    return '<svg class="fkg-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#e0915a"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fed7aa" stroke-width="1.7" stroke-linecap="round"/><path d="M9.5 5.3v5.4" stroke="#ffedd5" stroke-width="1.3" stroke-linecap="round" opacity=".45"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#b45309"/></svg>';
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const home = () => root.FORK_CONSOLE_HOME || null;

  function fmtDuration(sec) {
    if (home() && home().fmtDuration) return home().fmtDuration(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  }
  function fmtWhen(ms) {
    if (home() && home().fmtWhen) return home().fmtWhen(ms);
    return ms ? new Date(ms).toLocaleDateString(LOC()) : t('Nunca jogado');
  }
  const fmtDate = ms => (ms ? new Date(ms).toLocaleDateString(LOC(), { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  const fmtTime = ms => (ms ? new Date(ms).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }) : '');
  const fmtShortDay = ms => {
    if (!ms) return '';
    const d = new Date(ms);
    return d.toLocaleDateString(LOC(), { day: '2-digit', month: '2-digit' });
  };
  function fmtCompactDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    if (h) return m ? `${h}h ${m}m` : `${h}h`;
    return `${Math.max(1, m)}m`;
  }

  const TIER_ORDER = { platinum: 0, gold: 1, silver: 2, bronze: 3 };
  function filterAndSortAchievements(list, filter, sort) {
    const src = Array.isArray(list) ? list : [];
    const f = filter || 'all';
    const s = sort || 'default';
    const filtered = src.filter(a => {
      if (!a) return false;
      if (f === 'unlocked') return !!a.unlocked;
      if (f === 'locked') return !a.unlocked;
      if (f === 'gold' || f === 'silver' || f === 'bronze' || f === 'platinum') return tierOf(a) === f;
      return true;
    });
    return filtered.slice().sort((a, b) => {
      if (s === 'rarity') {
        const ra = a.rarity != null && Number.isFinite(Number(a.rarity)) ? Number(a.rarity) : (100 + (TIER_ORDER[tierOf(a)] ?? 3));
        const rb = b.rarity != null && Number.isFinite(Number(b.rarity)) ? Number(b.rarity) : (100 + (TIER_ORDER[tierOf(b)] ?? 3));
        if (ra !== rb) return ra - rb;
        return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
      }
      if (s === 'name') {
        return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
      }
      if (!!a.unlocked !== !!b.unlocked) return a.unlocked ? -1 : 1;
      if (a.unlocked && b.unlocked) {
        const ta = Number(a.unlockedAt) || 0;
        const tb = Number(b.unlockedAt) || 0;
        if (ta !== tb) return tb - ta;
      }
      return 0;
    });
  }

  // Cartão Atividade do Palco (D5): tempo jogado por dia nos 7 dias que terminam na última sessão, normalizado pelo
  // maior dia. Uma barra por sessão saía toda igual quando as sessões tinham a mesma duração (a semente grava assim).
  function buildDayChart(sessions, days = 7, endMs) {
    const dayOf = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const sum = new Map();
    let last = 0;
    (Array.isArray(sessions) ? sessions : []).forEach(x => {
      if (!x || !(Number(x.durationSec) > 0)) return;
      const k = dayOf(Number(x.startedAt || x.endedAt) || 0);
      sum.set(k, (sum.get(k) || 0) + Number(x.durationSec));
      last = Math.max(last, k);
    });
    if (!sum.size) return [];
    if (endMs) last = dayOf(endMs);
    const out = [];
    for (let i = days - 1; i >= 0; i--) { const d = new Date(last); d.setDate(d.getDate() - i); out.push([sum.get(d.getTime()) || 0, d.getTime()]); }
    const max = Math.max(...out.map(x => x[0]));
    return out.map(([sec, day]) => ({ sec, day, pct: sec ? Math.max(8, Math.round(sec / max * 100)) : 4 }));
  }

  function buildSessionChart(recentSessions, limit) {
    const maxItems = Math.max(1, Number(limit) || 14);
    const valid = (Array.isArray(recentSessions) ? recentSessions : [])
      .filter(x => x && Number(x.durationSec) > 0)
      .slice(0, maxItems)
      .reverse();
    const maxSec = valid.reduce((mx, x) => Math.max(mx, Number(x.durationSec) || 0), 0) || 1;
    const items = valid.map(x => {
      const dur = Number(x.durationSec) || 0;
      const refMs = Number(x.startedAt || x.endedAt) || 0;
      return {
        startedAt: Number(x.startedAt) || 0,
        endedAt: Number(x.endedAt) || 0,
        durationSec: dur,
        pct: Math.max(8, Math.round((dur / maxSec) * 100)),
        dayLabel: fmtShortDay(refMs)
      };
    });
    return { items, maxSec };
  }

  // LB/RB percorre as abas em ciclo (parte pura, testada).
  const semArquivos = x => x.id !== 'saves' && x.id !== 'mods';
  const tabsOf = g => (g && g.source === 'web' ? TABS.filter(semArquivos) : TABS); // jogo Web não tem arquivo neste PC
  const isNi = g => !!(g && g.installed === false);
  // A ação principal instala pela loja (ctx.installGame) e não lança; devolve o que a loja devolveu
  const installAction = (ctx, g) => (ctx && ctx.installGame ? ctx.installGame(g) : false);

  function cycleTab(current, delta, list) {
    const ids = (list || TABS).map(t => t.id);
    const i = Math.max(0, ids.indexOf(current));
    return ids[(i + delta + ids.length) % ids.length];
  }

  // Acha o jogo no Cofre: pelo id, senão pelo título normalizado.
  function findVaultEntry(res, game) {
    const all = res ? [...(res.entries || []), ...(res.external || [])] : [];
    const want = normKey(game && game.title);
    return all.find(x => x && x.id === (game && game.id)) || (want ? all.find(x => x && normKey(x.title) === want) : null) || null;
  }

  let st = null;
  let lb = null;

  const isVideoUrl = (url, kind) => kind === 'video' || /\.(mp4|webm|mkv|mov|avi)(\?|$)/i.test(String(url || ''));

  const LB_ARROW = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  function renderLightboxMedia(stage, item, idx) {
    if (!stage || !item) return;
    if (item.isVideo || isVideoUrl(item.url, item.kind)) {
      stage.innerHTML = `<video class="fkg-lb-img" src="${esc(item.url)}" controls autoplay playsinline></video>`;
    } else {
      stage.innerHTML = `<img class="fkg-lb-img" src="${esc(item.url)}" alt="${esc(item.label || t('Captura {n}', { n: idx + 1 }))}">`;
    }
  }

  function stepLightbox(delta) {
    if (!lb || lb.items.length < 2) return;
    lb.idx = (lb.idx + delta + lb.items.length) % lb.items.length;
    const item = lb.items[lb.idx];
    const stage = lb.el.querySelector('.fkg-lb-stage');
    const count = lb.el.querySelector('.fkg-lb-count');
    renderLightboxMedia(stage, item, lb.idx);
    if (count) count.textContent = t('{n} de {total}', { n: lb.idx + 1, total: lb.items.length });
  }

  function closeLightbox(silent) {
    if (!lb) return;
    const cur = lb;
    lb = null;
    const vid = cur.el.querySelector('video');
    if (vid) { try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch {} }
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function onLightboxAction(act) {
    if (!lb) return false;
    if (act === 'back') { closeLightbox(); return true; }
    if (act === 'left' || act === 'lb' || act === 'lt') { stepLightbox(-1); return true; }
    if (act === 'right' || act === 'rb' || act === 'rt') { stepLightbox(1); return true; }
    if (act === 'ok') { // só o vídeo tem o que fazer com o A
      const vid = lb.el.querySelector('video');
      if (vid) { if (vid.paused) vid.play().catch(e => console.warn('[fork:console-game] vídeo:', e.message)); else vid.pause(); }
      return true;
    }
    return false;
  }

  function openLightbox(rawItems, startIdx, opener) {
    if (!st || !st.engine) return false;
    const items = (Array.isArray(rawItems) ? rawItems : [])
      .map((x, i) => typeof x === 'string'
        ? { url: x, thumbUrl: x, label: t('Captura {n}', { n: i + 1 }), isVideo: isVideoUrl(x) }
        : (x && (x.url || x.thumbUrl) ? { url: x.url || x.thumbUrl, thumbUrl: x.thumbUrl || x.url, label: x.label || x.fileName || t('Captura {n}', { n: i + 1 }), isVideo: !!(x.isVideo || isVideoUrl(x.url, x.kind)) } : null))
      .filter(Boolean);
    if (!items.length) return false;
    if (lb) closeLightbox(true);
    const idx = Math.max(0, Math.min(items.length - 1, Number(startIdx) || 0));
    const el = root.document.createElement('div');
    el.className = 'fkg-lightbox';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Visualizador de capturas'));
    el.setAttribute('data-fx-hints', (items.length > 1 ? 'lbrb:' + t('Outra captura') + ';' : '') + 'back:' + t('Fechar'));
    const cur = items[idx];
    el.innerHTML = `
      <div class="fkg-lb-backdrop" data-lb-close></div>
      <div class="fkg-lb-dialog">
        <header class="fkg-lb-head">
          <span class="fkg-lb-title">${esc(st.game.title)}</span>
          <span class="fkg-lb-count">${t('{n} de {total}', { n: idx + 1, total: items.length })}</span>
        </header>
        <div class="fkg-lb-main">
          ${items.length > 1 ? `<button type="button" class="fkg-lb-nav" data-lb-prev tabindex="-1" aria-label="${t('Anterior')}">${LB_ARROW('m15 5-7 7 7 7')}</button>` : ''}
          <div class="fkg-lb-stage" tabindex="-1" data-fx data-fx-default data-fx-group="lb-stage" data-fx-id="lb-stage"></div>
          ${items.length > 1 ? `<button type="button" class="fkg-lb-nav" data-lb-next tabindex="-1" aria-label="${t('Próxima')}">${LB_ARROW('m9 5 7 7-7 7')}</button>` : ''}
        </div>
      </div>`;
    renderLightboxMedia(el.querySelector('.fkg-lb-stage'), cur, idx);
    lb = { el, items, idx, opener: opener || st.engine.focused() };
    el.querySelectorAll('[data-lb-close]').forEach(b => b.addEventListener('click', () => closeLightbox()));
    const prev = el.querySelector('[data-lb-prev]'), next = el.querySelector('[data-lb-next]');
    if (prev) prev.addEventListener('click', () => stepLightbox(-1));
    if (next) next.addEventListener('click', () => stepLightbox(1));
    (st.el || st.mountEl || root.document.body).appendChild(el);
    st.engine.pushLayer(el, onLightboxAction, 'game-lightbox');
    st.engine.focus(el.querySelector('.fkg-lb-stage'), 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
    return true;
  }

  // A mesma ficha atende jogos locais e metadados enriquecidos da biblioteca.
  function gameInfo(game, shelf) {
    const i = game.info || {};
    const list = value => [...new Set((Array.isArray(value) ? value : String(value || '').split(/[;,]/)).map(x => String(x).trim()).filter(Boolean))];
    const release = /^\d{4}-\d{2}-\d{2}$/.test(i.release || '') ? new Date(i.release + 'T12:00:00').toLocaleDateString(LOC()) : i.release || i.year;
    const facts = [[t('Plataforma'), platName(shelf)], [t('Lançamento'), release], [t('Desenvolvedora'), i.dev], [t('Publicadora'), i.pub], [t('Jogadores'), i.players], [t('Classificação'), i.esrb]];
    const score = Number(i.metacritic), rating = Number(i.rating);
    if (score > 0 && score <= 100) facts.push(['Metacritic', `${score} / 100`]);
    else if (rating > 0 && rating <= 5) facts.push([t('Avaliação'), `${rating.toLocaleString(LOC(), { maximumFractionDigits: 1 })} / 5`]);
    const rc = root.FORK_RECOMP ? root.FORK_RECOMP.facts(game) : null; // Recompilações: version and original platform
    if (rc) facts.splice(1, 0, ...rc.facts);
    return { description: String(i.overview || i.description || i.summary || i.desc || (rc && rc.blurb) || '').trim(), genres: list(i.genres).length ? list(i.genres) : list(rc && rc.genres), tags: list(i.tags), facts: facts.filter(x => x[1]) };
  }

  // [FORK] CONSOLE-AJUSTES 4: fundo do perfil, regra em default-covers.js (backdropOf)
  const D = () => root.FORK_DEFAULT_COVERS || null;
  const heroOf = (ctx, g) => (D() ? D().backdropOf(g, ctx) : '');
  const platName = sh => (sh && (sh.name || sh.title || sh.id)) || '';

  const once = (key, fn) => {
    if (!st.cache.has(key)) st.cache.set(key, Promise.resolve().then(fn).catch(err => { console.warn('[fork:console-game]', key, err && err.message); return null; }));
    return st.cache.get(key);
  };

  function isFavorite(game) {
    const cfg = st && st.ctx && st.ctx.getConfig ? st.ctx.getConfig() : null;
    const favs = (cfg && cfg.ui && Array.isArray(cfg.ui.favorites)) ? cfg.ui.favorites : [];
    return !!(game && favs.includes(game.id));
  }

  // Favoritar é botão de ícone no Palco (D4): o rótulo mora no aria-label e no rodapé
  function updateFavButton() {
    if (!st || !st.el) return;
    const btn = st.el.querySelector('[data-fav]');
    if (!btn) return;
    const fav = isFavorite(st.game);
    const lbl = fav ? t('Remover dos favoritos') : t('Adicionar aos favoritos');
    btn.classList.toggle('sel', fav);
    btn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    btn.setAttribute('aria-label', lbl);
    btn.setAttribute('title', lbl);
    btn.setAttribute('data-fx-hints', `ok:${lbl};x:${t('Opções')};y:${t('Favoritar')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}`);
    const svg = btn.querySelector('svg');
    if (svg) svg.setAttribute('fill', fav ? 'currentColor' : 'none');
  }

  function toggleFav() {
    if (!st || !st.game || !st.ctx || !st.ctx.toggleFavorite) return;
    st.ctx.toggleFavorite(st.game.id);
    updateFavButton();
    if (st.ctx.playSfx) st.ctx.playSfx('tick');
    if (root.FORK_HUB && root.FORK_HUB.onLibraryUpdated) {
      try { root.FORK_HUB.onLibraryUpdated(); } catch (e) { console.warn('[fork:game] fav refresh:', e && e.message); }
    }
  }

  const ov = () => root.FORK_CONSOLE_GAME_OVERVIEW || null;
  // sem lista guardada, o jogo de emulador lê a pasta do emulador (PS3 e X360) ou o RetroAchievements na hora
  const loadAch = (owner = st) => async () => {
    const api = forkApi(), id = owner.game.id;
    const cached = api && api.achievementsGame ? await api.achievementsGame(id) : null;
    if (cached && cached.total) return cached;
    if (owner.game.kind !== 'rom' || !api || !api.achievementsRefresh) return cached;
    try { return await api.achievementsRefresh(id) || cached; } catch (e) { console.warn('[fork:game] conquistas:', e && e.message); return cached; }
  };
  const stageHelpers = () => ({ esc, tierTrophy, gameInfo, platName, tabs: tabsOf(st.game), loadAch: loadAch(), isFavorite, hasMenu: !!gmenu(), config: () => (st && st.ctx.getConfig ? st.ctx.getConfig() : null), once, fmtDuration, fmtWhen, buildDayChart, findVaultEntry, setPanel, isCurrent: owner => st === owner });
  function shellHtml() {
    return `<div class="fkg-bg" aria-hidden="true"><div class="fkg-art"></div></div><div class="fkg-scroll">
      ${ov() ? ov().stageHtml(st, stageHelpers()) : `<h1 class="fkg-title" id="fkg-title">${esc(st.game.title)}</h1>`}
      <section class="fkg-section" data-section hidden role="tabpanel" tabindex="-1"><div class="fkg-panel" id="fkg-panel"></div></section>
    </div>`;
  }

  const item = (id, html, hints, cls) => `<div class="fkg-item${cls ? ' ' + cls : ''}" tabindex="-1" data-fx data-fx-group="game-panel" data-fx-id="${esc(id)}" data-fx-hints="${esc(hints || 'lbrb:' + t('Trocar de aba') + ';back:' + t('Voltar'))}">${html}</div>`;

  function setPanel(tabId, html, owner = st) {
    if (!st || st !== owner || st.tab !== tabId) return;
    const panel = st.el.querySelector('.fkg-panel');
    if (panel) panel.innerHTML = html;
    if (panel && !panel.querySelector('[data-loading]')) {
      if (ov()) ov().markTab(st, tabId, panel.querySelector('.fkc-empty, [data-empty]') ? 0 : null);
      enterPanel(panel);
    }
    const open = panel && panel.querySelector('[data-open-saves]');
    if (open) open.addEventListener('click', () => { close(); if (root.FORK_HUB) root.FORK_HUB.openTool('saves'); });
  }

  // Entrou na aba pelo conteúdo (ou por um cartão): o foco vai ao primeiro item quando o dado chega; aba vazia devolve ao Jogar
  function enterPanel(panel) {
    if (!st.enter) return;
    leaveWait();
    const first = panel.querySelector('[data-fx-default]') || panel.querySelector('[data-fx]');
    st.engine.focus(first || st.el.querySelector('[data-play]'), 'restore');
    if (first) snap(); else st.el.querySelector('.fkg-scroll').scrollTop = 0;
  }
  function leaveWait() { st.enter = false; st.el.querySelector('[data-section]').style.minHeight = ''; }
  // Foco no conteúdo: a faixa de abas sobe ao topo e o conteúdo fica com a tela (conteúdo curto não rola)
  function snap() {
    const f = st.engine.focused(), sc = st.el.querySelector('.fkg-scroll'), stage = st.el.querySelector('[data-stage]');
    if (f && stage && f.closest('.fkg-section, .fkg-pns') && sc.scrollTop < stage.offsetHeight) sc.scrollTop = stage.offsetHeight;
  }

  function stopVideo(owner) {
    const video = owner.el.querySelector('video');
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }


  // Sobre o jogo (Palco D6): seção como as outras do loadTab, com a descrição inteira e a ficha; a recompilação,
  // o Esconder desta conta e a nota da loja do não instalado moram aqui
  function aboutHtml(owner) {
    const longDate = (r, y) => (ov() && ov().longDate ? ov().longDate(r, y) : String(r || y || ''));
    const g = owner.game, info = gameInfo(g, owner.shelf), g0 = g.info || {};
    const rc = root.FORK_RECOMP ? root.FORK_RECOMP.facts(g) : null;
    const sheet = [root.FORK_LOJAS_RULES && root.FORK_LOJAS_RULES.storesFact ? root.FORK_LOJAS_RULES.storesFact(owner.ctx, g) || [t('Plataforma'), platName(owner.shelf)] : [t('Plataforma'), platName(owner.shelf)], [t('Desenvolvedora'), g0.dev], [t('Distribuidora'), g0.pub], [t('Lançamento'), longDate(g0.release, g0.year)], [t('Gêneros'), info.genres.join(', ')]]
      .concat(rc ? rc.facts : [])
      .concat(Number(g.lastUpdatedAt) > 0 ? [[t('Última atualização'), new Date(Number(g.lastUpdatedAt)).toLocaleString(LOC(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })]] : [])
      .filter(x => x[1]);
    const ni = g.installed === false;
    const store = root.FORK_LOJAS_RULES && root.FORK_LOJAS_RULES.storeName ? root.FORK_LOJAS_RULES.storeName(g, owner.shelf) : platName(owner.shelf);
    const note = ni ? `<p class="fkg-install-note">${t('Você tem este jogo na {loja}.', { loja: esc(store) })}<br>${t('Instalar abre a {loja}.', { loja: esc(store) })}</p>` : '';
    const extra = `${root.FORK_RECOMP ? root.FORK_RECOMP.actionHtml(g) : ''}${root.FORK_ACCOUNTS ? root.FORK_ACCOUNTS.hideHtml(g) : ''}`;
    return `<div class="fkg-about-wrap">
      <article class="fkg-about" tabindex="-1" data-fx data-fx-default data-fx-group="game-panel" data-fx-id="game-description" data-fx-hints="ok:${t('Ler descrição')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}"><h3 class="fkg-card-title">${t('Descrição')}</h3><p class="fkg-desc">${info.description ? esc(info.description) : t('A descrição deste jogo ainda não está disponível na biblioteca.')}</p></article>
      <aside class="fkg-sheet" aria-label="${t('Ficha')}"><h3 class="fkg-card-title">${t('Ficha')}</h3>${sheet.length ? `<dl>${sheet.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}${note}${extra}</aside>
    </div>`;
  }
  function renderAbout(owner) {
    setPanel('about', aboutHtml(owner), owner);
    if (root.FORK_RECOMP) root.FORK_RECOMP.wire(owner.el, owner.game);
    if (root.FORK_ACCOUNTS) root.FORK_ACCOUNTS.wireHide(owner.el);
  }


  function loadTab(tabId) {
    const owner = st;
    const api = forkApi();
    const g = st.game;
    const id = g.id;
    setPanel(tabId, `<p class="fkg-muted" data-loading>${t('Carregando')}</p>`);
    if (tabId === 'about') {
      renderAbout(owner);
      return;
    }
    if (tabId === 'mods' && isNi(g)) { setPanel(tabId, empty({ icon: 'mods', title: t('Nenhum mod adicionado'), text: t('Instale o jogo para adicionar mods.') })); return; }
    if (tabId === 'mods') {
      const modApi = root.FORK_CONSOLE_MODS;
      if (!modApi || !modApi.renderTab) { setPanel(tabId, empty({ icon: 'mods', title: t('Mods indisponíveis'), text: t('Recurso indisponível nesta versão do app.') })); return; }
      modApi.renderTab(owner, { esc, ico, empty, setPanel, isCurrent: () => st === owner });
      return;
    }
    if (tabId === 'manual') {
      if (root.FORK_CONSOLE_MANUAL && root.FORK_CONSOLE_MANUAL.renderTab) {
        root.FORK_CONSOLE_MANUAL.renderTab(owner, { esc, ico, empty, setPanel, isCurrent: () => st === owner });
      } else {
        setPanel('manual', empty({ icon: 'manual', title: t('Manual indisponível'), text: t('Módulo de manual não carregado.') }));
      }
      return;
    }
    if (!api) { setPanel(tabId, `<p class="fkg-muted">${t('Indisponível nesta versão do app.')}</p>`); return; }
    if (tabId === 'achievements') {
      once('ach', loadAch(owner)).then(d => {
        if (st !== owner) return;
        if (!d || !d.total) { setPanel('achievements', empty({ icon: 'trophy', title: t('Sem conquistas'), text: t('Este jogo não tem conquistas nesta fonte.') })); return; }
        const pct = Math.min(100, Math.floor((d.earned || 0) / d.total * 100));
        const list = d.achievements || [];
        const tierCounts = d.tiers || list.reduce((acc, a) => {
          const tier = tierOf(a);
          if (tier === 'gold' && a.unlocked) acc.gold++;
          else if (tier === 'silver' && a.unlocked) acc.silver++;
          else if (tier === 'bronze' && a.unlocked) acc.bronze++;
          return acc;
        }, { platinum: pct === 100 ? 1 : 0, gold: 0, silver: 0, bronze: 0 });
        const sumPills = `<div class="fkg-tiers">${pct === 100 ? `<span class="fkg-tier-badge fkg-tier-platinum">${tierTrophy('platinum')}<span>${t('Platina')}</span></span>` : ''}<span class="fkg-tier-badge fkg-tier-gold">${tierTrophy('gold')}<span>${t('Ouro {n}', { n: tierCounts.gold || 0 })}</span></span><span class="fkg-tier-badge fkg-tier-silver">${tierTrophy('silver')}<span>${t('Prata {n}', { n: tierCounts.silver || 0 })}</span></span><span class="fkg-tier-badge fkg-tier-bronze">${tierTrophy('bronze')}<span>${t('Bronze {n}', { n: tierCounts.bronze || 0 })}</span></span></div>`;
        const filterOpts = [
          ['all', t('Todas')],
          ['unlocked', t('Desbloqueadas')],
          ['locked', t('Bloqueadas')]
        ];
        const sortOpts = [
          ['default', t('Recentes')],
          ['rarity', t('Raridade')],
          ['name', t('Nome')]
        ];
        const curFilter = owner.achFilter || 'all';
        const curSort = owner.achSort || 'default';
        const toolbar = `<div class="fkg-ach-toolbar" role="toolbar" aria-label="${t('Filtrar e ordenar conquistas')}">
          <div class="fkg-ach-ctrl-group" role="group" aria-label="${t('Filtrar')}">
            <span class="fkg-ach-ctrl-label">${t('Filtrar')}</span>
            ${filterOpts.map(([k, lbl]) => `<button type="button" class="fkg-chip${curFilter === k ? ' sel' : ''}" data-ach-filter="${k}" aria-pressed="${curFilter === k ? 'true' : 'false'}" data-fx data-fx-group="game-panel" data-fx-id="ach-f-${k}" data-fx-hints="ok:${t('Filtrar conquistas')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}">${lbl}</button>`).join('')}
          </div>
          <div class="fkg-ach-ctrl-group" role="group" aria-label="${t('Ordenar')}">
            <span class="fkg-ach-ctrl-label">${t('Ordenar')}</span>
            ${sortOpts.map(([k, lbl]) => `<button type="button" class="fkg-chip${curSort === k ? ' sel' : ''}" data-ach-sort="${k}" aria-pressed="${curSort === k ? 'true' : 'false'}" data-fx data-fx-group="game-panel" data-fx-id="ach-s-${k}" data-fx-hints="ok:${t('Ordenar conquistas')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}">${lbl}</button>`).join('')}
          </div>
        </div>`;
        const renderAchRows = (fKey, sKey) => {
          const shown = filterAndSortAchievements(list, fKey, sKey);
          if (!shown.length) return `<p class="fkg-muted fkg-ach-empty">${t('Nenhuma conquista corresponde a este filtro.')}</p>`;
          return shown.map((a, i) => {
            const tier = tierOf(a);
            const cls = `fkg-ach ${a.unlocked ? 'is-unlocked' : 'is-locked'} fkg-tier-${tier}`;
            return item('ach-' + i, `
            <span class="fkg-ach-icon fkg-tier-${tier}">${a.icon ? `<img src="${esc(a.icon)}" alt="" loading="lazy" decoding="async">` : `<span class="fkg-ach-fallback" aria-hidden="true">${a.unlocked ? tierTrophy(tier) : ico('lock')}</span>`}</span>
            <span class="fkg-ach-text"><span class="fkg-ach-head"><span class="fkg-ach-name">${esc(a.name)}</span><span class="fkg-tier-badge fkg-tier-${tier}">${tierTrophy(tier)}<span>${TIER_LABEL[tier]}</span>${a.rarity != null ? `<span class="fkg-tier-pct">· ${Number(a.rarity).toLocaleString(LOC())}%</span>` : ''}</span></span><span class="fkg-muted">${esc(a.description || '')}</span></span>
            <span class="fkg-ach-state${a.unlocked ? ' on' : ''}">${a.unlocked ? `${ico('calendar')}${esc(a.unlockedAt ? fmtDate(a.unlockedAt) : t('Desbloqueada'))}` : t('Bloqueada')}</span>`, `ok:${t('Ver detalhes')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}`, cls);
          }).join('');
        };
        const countLabel = (fKey, sKey) => {
          const shown = filterAndSortAchievements(list, fKey, sKey);
          return shown.length === list.length ? t({ one: '1 conquista', other: '{n} conquistas' }, { n: list.length }) : t('Mostrando {n} de {total}', { n: shown.length, total: list.length });
        };
        const more = (d.count || 0) > list.length ? `<p class="fkg-muted">${t('Mais {n} no Perfil, aba Conquistas.', { n: d.count - list.length })}</p>` : '';
        setPanel('achievements', `<div class="fkg-ach-wrap"><div class="fkg-sum"><div class="fkg-sum-head"><p class="fkg-big">${pct}%</p><p class="fkg-muted">${t('{n} de {total}', { n: d.earned || 0, total: d.total })}</p></div><div class="fkg-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${t('Conquistas')}"><span style="width:${pct}%"></span></div>${sumPills}</div>${toolbar}<p class="fkg-muted fkg-ach-count" data-ach-count>${esc(countLabel(curFilter, curSort))}</p><div class="fkg-achs" data-ach-list>${renderAchRows(curFilter, curSort)}</div>${more}</div>`);
        const panelEl = owner.el.querySelector('.fkg-panel');
        if (panelEl) {
          panelEl.querySelector('[data-ach-list]').addEventListener('click', e => {
            const row = e.target.closest('.fkg-ach');
            const shown = filterAndSortAchievements(list, owner.achFilter || 'all', owner.achSort || 'default');
            if (row) root.FORK_ACH_DETAIL.open(shown, Number(row.dataset.fxId.slice(4)), { game: g.title });
          });
          const refreshAch = () => {
            const listEl = panelEl.querySelector('[data-ach-list]');
            const cntEl = panelEl.querySelector('[data-ach-count]');
            if (listEl) listEl.innerHTML = renderAchRows(owner.achFilter || 'all', owner.achSort || 'default');
            if (cntEl) cntEl.textContent = countLabel(owner.achFilter || 'all', owner.achSort || 'default');
            panelEl.querySelectorAll('[data-ach-filter]').forEach(b => {
              const on = b.getAttribute('data-ach-filter') === (owner.achFilter || 'all');
              b.classList.toggle('sel', on);
              b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            panelEl.querySelectorAll('[data-ach-sort]').forEach(b => {
              const on = b.getAttribute('data-ach-sort') === (owner.achSort || 'default');
              b.classList.toggle('sel', on);
              b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
          };
          panelEl.querySelectorAll('[data-ach-filter]').forEach(b => {
            b.addEventListener('click', () => {
              owner.achFilter = b.getAttribute('data-ach-filter') || 'all';
              refreshAch();
            });
          });
          panelEl.querySelectorAll('[data-ach-sort]').forEach(b => {
            b.addEventListener('click', () => {
              owner.achSort = b.getAttribute('data-ach-sort') || 'default';
              refreshAch();
            });
          });
        }
      });
    } else if (tabId === 'activity') {
      once('act', () => api.activityByGame && api.activityByGame(id)).then(d => {
        if (st !== owner) return;
        const recent = (d && Array.isArray(d.recentSessions)) ? d.recentSessions : [];
        const totalSessions = (d && Number(d.sessions)) || recent.length;
        if (!d || (!totalSessions && !recent.length)) {
          setPanel('activity', empty({ icon: 'activity', title: t('Nenhuma sessão ainda'), text: t('Jogue pelo Orbitals para acompanhar seu histórico aqui.') }));
          return;
        }
        const chart = buildSessionChart(recent, 14);
        // [FORK] DISPOSITIVOS-PLAN D4: hours per device, only when the game was played on more than one
        const devs = (d && Array.isArray(d.byDevice)) ? d.byDevice : [];
        const devicesHtml = devs.length > 1
          ? `<section class="fkg-act-devices" aria-label="${t('Tempo por aparelho')}">
              <h2 class="fkg-act-title">${t('Por aparelho')}</h2>
              <div class="fkg-act-dev-list">${devs.map(v => `<span class="fkg-act-dev">
                <span class="fkg-act-dev-name">${esc(v.name || t('Aparelho'))}</span>
                <span class="fkg-act-dev-val">${esc(fmtDuration(v.totalSec || 0))}</span>
                <span class="fkg-muted">${t({ one: '1 sessão', other: '{n} sessões' }, { n: v.sessions || 0 })}</span>
              </span>`).join('')}</div>
            </section>`
          : '';
        const kpis = `<div class="fkg-act-kpis">
          <div class="fkg-act-kpi"><span class="fkg-act-kpi-label">${ico('clock')}<span>${t('Tempo total')}</span></span><span class="fkg-act-kpi-val">${esc(fmtDuration(d.totalSec || 0))}</span></div>
          <div class="fkg-act-kpi"><span class="fkg-act-kpi-label">${ico('activity')}<span>${t('Sessões')}</span></span><span class="fkg-act-kpi-val">${esc(Number(totalSessions).toLocaleString(LOC()))}</span></div>
          <div class="fkg-act-kpi"><span class="fkg-act-kpi-label">${ico('clock')}<span>${t('Média por sessão')}</span></span><span class="fkg-act-kpi-val">${esc(fmtDuration(d.avgSec || 0))}</span></div>
          <div class="fkg-act-kpi"><span class="fkg-act-kpi-label">${ico('star')}<span>${t('Maior sessão')}</span></span><span class="fkg-act-kpi-val">${esc(fmtDuration(d.longestSec || 0))}</span></div>
        </div>`;
        const chartHtml = chart.items.length
          ? `<section class="fkg-act-chart-card" aria-label="${t('Gráfico de sessões')}">
              <div class="fkg-act-chart-head">
                <h2 class="fkg-act-title">${t('Gráfico de sessões')}</h2>
                <span class="fkg-muted">${t({ one: 'Última sessão · Pico de {pico}', other: 'Últimas {n} sessões · Pico de {pico}' }, { n: chart.items.length, pico: esc(fmtDuration(chart.maxSec)) })}</span>
              </div>
              <div class="fkg-act-chart" style="--fkg-bars:${chart.items.length}" role="img" aria-label="${t({ one: 'Duração da última sessão', other: 'Duração das últimas {n} sessões' }, { n: chart.items.length })}">
                ${chart.items.map(b => `<div class="fkg-act-col">
                  <span class="fkg-act-bar-val">${esc(fmtCompactDuration(b.durationSec))}</span>
                  <span class="fkg-act-bar-track"><span class="fkg-act-bar-fill" style="height:${b.pct}%"></span></span>
                  <span class="fkg-act-bar-day">${esc(b.dayLabel)}</span>
                </div>`).join('')}
              </div>
            </section>`
          : '';
        const shownSessions = recent.slice(0, 30);
        const sessionRows = shownSessions.map((s, i) => {
          const start = Number(s.startedAt) || 0;
          const end = Number(s.endedAt) || (start && s.durationSec ? start + s.durationSec * 1000 : 0);
          const range = start && end ? t('{inicio} às {fim}', { inicio: fmtTime(start), fim: fmtTime(end) }) : (start ? fmtTime(start) : '');
          return `<li><button type="button" class="fkg-item fkg-act-row" data-act-sess="${i}" data-fx data-fx-group="game-panel" data-fx-id="act-s-${i}" data-fx-hints="ok:${t('Ver resumo da sessão')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}">
            <span class="fkg-act-when">
              <span class="fkg-act-date">${ico('calendar')}<span>${esc(fmtDate(start || end) || t('Sessão registrada'))}</span></span>
              ${range ? `<span class="fkg-muted fkg-act-range">${esc(range)}</span>` : ''}
              ${s.deviceName ? `<span class="fkg-muted fkg-act-range">${esc(s.deviceName)}</span>` : ''}
              ${(s.origin === 'cloud' || s.syncedAt) ? `<span class="fkg-muted fkg-act-range" style="color:#a7f3d0">${t('Sincronizada na conta')}</span>` : ((s.durationSec || 0) >= 300 ? `<span class="fkg-muted fkg-act-range">${t('Aguardando nuvem')}</span>` : '')}
            </span>
            <span class="fkg-act-dur">${ico('clock')}<span>${esc(fmtDuration(s.durationSec || 0))}</span></span></button></li>`;
        }).join('');
        const listHtml = recent.length
          ? `<section class="fkg-act-history" aria-label="${t('Histórico de sessões')}">
              <h2 class="fkg-act-title">${t('Histórico de sessões')}</h2>
              <ul class="fkg-act-list">${sessionRows}</ul>
            </section>`
          : '';
        setPanel('activity', `<div class="fkg-act-wrap">${kpis}${devicesHtml}${chartHtml}${listHtml}</div>`);
        const actPanelEl = owner.el.querySelector('.fkg-panel');
        if (actPanelEl) {
          actPanelEl.querySelectorAll('[data-act-sess]').forEach(btn => {
            btn.addEventListener('click', () => {
              const s = shownSessions[Number(btn.getAttribute('data-act-sess'))];
              if (!s || !root.FORK_HUB || typeof root.FORK_HUB.openSessionSummary !== 'function') return;
              root.FORK_HUB.openSessionSummary({
                gameId: g.id,
                title: g.title,
                systemId: s.systemId || (owner.shelf && owner.shelf.id) || '',
                startedAt: s.startedAt,
                endedAt: s.endedAt,
                durationSec: s.durationSec,
                fromGamePage: true
              });
            });
          });
        }
      });
    } else if (tabId === 'captures') {
      once('cap', () => api.capturesGallery && api.capturesGallery({ gameTitle: g.title, pageSize: 24 })).then(d => {
        if (st !== owner) return;
        const items = (d && Array.isArray(d.items)) ? d.items : [];
        const total = (d && Number(d.totalFiltered)) || items.length;
        if (!total) { setPanel('captures', empty({ icon: 'camera', title: t('Nenhuma captura'), text: t('Use Capturar no Guia durante o jogo.') })); return; }
        const thumbs = items.map((c, i) => `<button type="button" class="fkg-item fkg-shot" data-cshot="${i}" data-fx data-fx-group="game-panel" data-fx-id="cap-${i}" data-fx-hints="ok:${t('Ampliar captura')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}"><img src="${esc(c.thumbUrl || c.url)}" alt="${t('Captura {n}', { n: i + 1 })}" loading="lazy" decoding="async"></button>`).join('');
        setPanel('captures', `<p class="fkg-muted">${total > items.length ? t('{n} capturas, mostrando as {m} mais recentes', { n: total, m: items.length }) : t({ one: '1 captura', other: '{n} capturas' }, { n: total })}</p><div class="fkg-shots">${thumbs}</div>`);
        const lbItems = items.map((c, idx) => ({
          url: c.url || c.thumbUrl,
          thumbUrl: c.thumbUrl || c.url,
          label: c.fileName || t('Captura {n}', { n: idx + 1 })
        }));
        const panelEl = owner.el.querySelector('.fkg-panel');
        if (panelEl) {
          panelEl.querySelectorAll('[data-cshot]').forEach(btn => {
            btn.addEventListener('click', () => openLightbox(lbItems, Number(btn.getAttribute('data-cshot')) || 0, btn));
          });
        }
      });
    } else if (tabId === 'saves') {
      once('vault', () => api.saveVaultList && api.saveVaultList({ force: false })).then(res => {
        if (st !== owner) return;
        const hit = findVaultEntry(res, g);
        const openBtn = `<button type="button" class="fkc-btn" data-open-saves data-fx data-fx-group="game-panel" data-fx-id="open-saves" data-fx-hints="ok:${t('Abrir o Cofre')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}">${t('Abrir o Cofre de saves')}</button>`;
        if (!hit) { setPanel('saves', empty({ icon: 'save', title: t('Fora do Cofre de saves'), text: t('Este jogo ainda não tem cópias de save guardadas.'), action: openBtn })); return; }
        const snaps = (hit.snapshots || []).slice(0, 12);
        const rows = snaps.length
          ? `<ul class="fkg-list">${snaps.map((s, i) => `<li>${item('save-' + i, `<span class="fkg-save-date">${ico('calendar')}${esc(fmtDate(s.createdAt))}</span><span class="fkg-muted">${esc(s.label || s.note || (i === 0 ? t('Cópia mais recente') : t('Cópia')))}</span>`, null, 'fkg-row')}</li>`).join('')}</ul>`
          : `<p class="fkg-muted" data-empty>${t('Nenhuma cópia guardada ainda.')}</p>`;
        setPanel('saves', `<p class="fkg-muted">${t({ one: '1 cópia no Cofre', other: '{n} cópias no Cofre' }, { n: (hit.snapshots || []).length })}</p>${rows}${openBtn}`);
      });
    }
  }

  // Troca o conteúdo embaixo das abas. how: 'open' na abertura da página, 'card' pelo cartão da Visão geral, 'back' pelo B.
  // Com o foco nas ações ele fica lá; dentro do conteúdo, passa para o conteúdo da aba nova.
  function setTab(id, how) {
    stopVideo(st);
    st.render = (st.render || 0) + 1;
    const f = st.engine.focused(), inside = how === 'card' || !!(f && f.closest && f.closest('.fkg-section, .fkg-pns'));
    st.tab = tabsOf(st.game).some(x => x.id === id) ? id : 'overview';
    st.view = st.tab === 'overview' ? 'stage' : 'section';
    st.el.dataset.gameTab = st.tab;
    st.el.dataset.view = st.view;
    const cards = st.el.querySelector('[data-overview]'), section = st.el.querySelector('[data-section]'), strip = st.el.querySelector('.fkg-tabs');
    if (cards) cards.hidden = st.view !== 'stage';
    section.hidden = st.view !== 'section';
    section.setAttribute('aria-label', TABS.find(x => x.id === st.tab).label);
    if (strip) strip.querySelectorAll('[data-gtab]').forEach(b => {
      const on = b.dataset.gtab === st.tab;
      b.classList.toggle('sel', on);
      b.setAttribute('aria-selected', String(on));
      if (on) strip.scrollLeft = b.offsetLeft - strip.clientWidth / 2;
    });
    st.el.setAttribute('data-fx-hints', 'x:' + t('Opções') + ';y:' + t('Favoritar') + ';lbrb:' + t('Trocar de aba') + ';back:' + (st.view === 'stage' ? t('Fechar') : t('Voltar')));
    leaveWait();
    if (st.view === 'stage') {
      if (ov()) ov().schedulePreview(st, isLive(st));
      const card = how === 'back' && st.fromCard && st.el.querySelector(`[data-gcard="${st.fromCard}"]`);
      st.fromCard = '';
      if (how === 'back') st.engine.focus(card || st.el.querySelector('[data-play]'));
      else if (inside) st.engine.focus(st.el.querySelector('[data-gcard]'));
      if (!inside || how === 'back') st.el.querySelector('.fkg-scroll').scrollTop = 0;
      return;
    }
    if (ov()) ov().stopPreview(st);
    if (how === 'card') st.fromCard = st.tab;
    if (inside || how === 'open') { // espera o dado sem a página encolher e voltar
      st.enter = true;
      section.style.minHeight = '100vh';
      st.engine.focus(section, 'restore');
    }
    loadTab(st.tab);
  }
  const isLive = owner => () => st === owner;

  // X ou o botão Opções: status, nome e capa (console-game-menu.js, CONSOLE-AJUSTES-PLAN ajuste 1)
  const gmenu = () => root.FORK_CONSOLE_GAME_MENU || null;
  const openMenu = () => gmenu() && gmenu().openFor(st);

  function play(emu) {
    if (!st) return;
    const owner = st, { game, shelf, ctx } = st;
    if (isNi(game)) { installAction(ctx, game); return; }
    // instalado em duas lojas: a pergunta abre por cima da página, e desistir volta para ela
    const go = c => { if (st !== owner) return; close(); if (ctx.launchGame) ctx.launchGame(c ? c.game : game, c ? c.shelf : shelf, !!c, emu); };
    if (emu) go(null); else if (ctx.pickStore) ctx.pickStore(game, go); else go(null);
  }
  // a setinha ao lado do Jogar: escolher o emulador só desta vez
  function playWith() {
    const owner = st;
    root.FORK_EMULADORES.perguntar(owner.ctx.getConfig(), owner.game, owner.shelf).then(x => { if (x && st === owner) play(x); });
  }

  // Navegação do Palco (D5, D6, P3), parte pura e testada: o que LB/RB e B fazem em cada estado da página.
  // Trailer em tela cheia: B sai dele e o resto do controle fica parado. LB/RB trocam de aba em qualquer lugar da
  // página. B volta à Visão geral (o foco vai ao cartão de onde veio, em setTab) e, nela, fecha a página.
  function palcoNav(state, act) {
    const shoulder = act === 'lb' || act === 'rb' || act === 'lt' || act === 'rt';
    const delta = (act === 'rb' || act === 'rt') ? 1 : -1;
    if (state.trailerFull) return act === 'back' ? { do: 'exit-trailer' } : { do: 'none' };
    if (act === 'back') return state.view === 'section' ? { do: 'open', id: 'overview' } : { do: 'close' };
    if (!shoulder) return null;
    return { do: 'open', id: cycleTab(state.tab, delta, tabsOf(state.game)) };
  }

  // O que a camada usa; o resto (direções e A) vira foco espacial ou clique no motor.
  function onAction(act) {
    if (!st) return false;
    const description = st.el.querySelector('.fkg-about');
    if ((act === 'down' || act === 'up') && description && st.engine.focused() === description) {
      const remaining = act === 'down' ? description.scrollHeight - description.clientHeight - description.scrollTop : description.scrollTop;
      if (remaining > 1) { description.scrollTop += act === 'down' ? 80 : -80; return true; }
    }
    const nav = palcoNav({ view: st.view, tab: st.tab, game: st.game, trailerFull: !!st.trailerFull }, act);
    if (nav) {
      if (nav.do === 'exit-trailer') { if (ov()) ov().exitTrailerFull(st); st.engine.focus(st.el.querySelector('[data-trailer-full]')); }
      else if (nav.do === 'open') setTab(nav.id, act);
      else if (nav.do === 'close') close();
      return true;
    }
    if (act === 'y') { toggleFav(); return true; }
    if (act === 'x') { openMenu(); return true; }
    if (act === 'view') return true;
    if (st.enter) leaveWait(); // a pessoa já escolheu para onde ir
    if (['up', 'down', 'left', 'right'].includes(act)) { const ok = st.engine.move(act); if (ok) snap(); return ok; }
    return false;
  }

  function open(game, shelf, ctx, engine, mountEl, initialTab) {
    if (!game || !engine || !mountEl) return false;
    if (st) close(true);
    if (gmenu()) gmenu().close(true);
    const el = root.document.createElement('section');
    el.className = 'fkg';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'fkg-title');
    el.setAttribute('data-fx-hints-order', 'ok,x,y,lbrb,back');
    st = { game, shelf, ctx, engine, el, mountEl, tab: 'overview', view: 'stage', cache: new Map(), opener: engine.focused(), offFocus: null };
    el.innerHTML = shellHtml();
    const hero = heroOf(ctx, game);
    root.FORK_ARTE.por(el.querySelector('.fkg-art'), hero);
    el.addEventListener('click', e => {
      if (e.target && e.target.closest && e.target.closest('[data-play]')) play();
      else if (e.target && e.target.closest && e.target.closest('[data-play-with]')) playWith();
      else if (e.target && e.target.closest && e.target.closest('[data-steam-update]')) {
        const appid = e.target.closest('[data-steam-update]').getAttribute('data-steam-update') || '';
        if (root.FORK_STEAM_DOWNLOADS) root.FORK_STEAM_DOWNLOADS.startUpdate(appid, e.target.closest('[data-steam-update]'));
      }
      else if (e.target && e.target.closest && e.target.closest('[data-local-updater]')) {
        const btn = e.target.closest('[data-local-updater]');
        const api = forkApi();
        if (!api || !api.localRunUpdater || btn.getAttribute('aria-busy') === 'true') return;
        const span = btn.querySelector('span');
        btn.setAttribute('aria-busy', 'true');
        if (span) span.textContent = t('Abrindo atualizador…');
        root.FORK_FAN_GAMES.run(btn.getAttribute('data-local-updater') || '', btn).then(res => {
          if (res && res.guided) return;
          if (res && res.ok) {
            if (res.lastUpdatedAt && st && st.game) st.game.lastUpdatedAt = res.lastUpdatedAt;
            const d = res.lastUpdatedAt ? new Date(res.lastUpdatedAt).toLocaleDateString(LOC(), { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
            if (span) span.textContent = t('Atualizador aberto');
            setTimeout(() => { if (span && span.isConnected) span.textContent = d ? t('Atualizar · {data}', { data: d }) : t('Atualizar'); }, 2200);
          } else if (span) {
            span.textContent = (res && res.error) || t('Não foi possível abrir o atualizador');
          }
        }).catch(err => {
          if (span) span.textContent = (err && err.message) || t('Não foi possível abrir o atualizador');
        }).finally(() => {
          btn.removeAttribute('aria-busy');
        });
      }
      else if (e.target && e.target.closest && e.target.closest('[data-fav]')) toggleFav();
      else if (e.target && e.target.closest && e.target.closest('[data-gmenu]')) openMenu();
      else if (e.target && e.target.closest && e.target.closest('[data-trailer-full]')) { if (ov()) ov().openTrailerFull(st, isLive(st)); }
      else if (e.target && e.target.closest && e.target.closest('[data-gcard]')) setTab(e.target.closest('[data-gcard]').getAttribute('data-gcard'), 'card');
      else if (e.target && e.target.closest && e.target.closest('[data-gtab]')) setTab(e.target.closest('[data-gtab]').getAttribute('data-gtab'));
    });
    const sc = el.querySelector('.fkg-scroll'), stage = el.querySelector('[data-stage]');
    if (stage) sc.addEventListener('scroll', () => el.classList.toggle('is-deep', sc.scrollTop > stage.offsetHeight / 2), { passive: true });
    mountEl.appendChild(el);
    if (root.FORK_RECOMP) root.FORK_RECOMP.wire(el, game);
    engine.pushLayer(el, onAction, 'game');
    if (ov()) {
      const h = Object.assign(stageHelpers(), { isCurrent: isLive(st) }), owner = st;
      ov().fillStage(st, h);
      st.offAch = ov().watchAch(st, h, () => {
        if (owner.tab !== 'achievements') return;
        const f = engine.focused(), id = f && f.closest('.fkg-panel') && f.getAttribute('data-fx-id');
        loadTab('achievements');
        if (id) owner.cache.get('ach').then(() => { const el2 = h.isCurrent() && owner.el.querySelector(`.fkg-panel [data-fx-id="${CSS.escape(id)}"]`); if (el2) engine.focus(el2, 'restore'); });
      });
    }
    engine.focus(el.querySelector('[data-play]'), 'restore');
    setTab(initialTab, 'open');
    if (root.FORK_MODS_CLOUD && root.FORK_MODS_CLOUD.offer && !isNi(game)) { // mods que outro aparelho enviou para a conta (MODS-NUVEM-PLAN, D5)
      root.FORK_MODS_CLOUD.offer({ game, isConsole: true, live: isLive(st), goToMods: () => setTab('mods') });
    }
    if (ctx.playSfx) ctx.playSfx('open');
    if (ctx.markGameOpened) { // D17: abrir o jogo tira o selo Novo, também do cartaz de onde veio (o Console não redesenha a grade)
      ctx.markGameOpened(game);
      const nv = st.opener && st.opener.querySelector && st.opener.querySelector('.fkl-new');
      if (nv) { nv.remove(); st.opener.setAttribute('aria-label', String(st.opener.getAttribute('aria-label') || '').replace(/, novo$/, '')); }
    }
    return true;
  }

  function close(silent) {
    if (!st) return;
    if (lb) closeLightbox(true);
    if (gmenu()) gmenu().close(true);
    if (root.FORK_CONSOLE_MANUAL && root.FORK_CONSOLE_MANUAL.disposeOwner) {
      root.FORK_CONSOLE_MANUAL.disposeOwner(st);
    }
    const { el, engine, opener, ctx, offFocus } = st;
    if (typeof offFocus === 'function') offFocus();
    if (st.offAch) st.offAch();
    if (ov()) ov().stopPreview(st);
    stopVideo(st);
    st = null;
    engine.popLayer(el);
    el.remove();
    if (opener && opener.isConnected) engine.focus(opener, 'restore');
    if (!silent && gmenu()) gmenu().profileClosed(); // [FORK] arte escolhida no perfil aparece na grade ao fechar
    if (!silent && ctx.playSfx) ctx.playSfx('back');
  }

  // [FORK] CONSOLE-AJUSTES 4: arte nova troca com o perfil aberto (default-covers.js)
  const refreshArt = () => !!(D() && D().refreshProfileArt(st, heroOf));
  const api = { open, close, currentGameId: () => (st && st.game ? st.game.id : null), onAction, refreshArt, cycleTab, installAction, findVaultEntry, gameInfo, filterAndSortAchievements, buildSessionChart, buildDayChart, aboutHtml, TABS, palcoNav, isOpen: () => !!st, isLightboxOpen: () => !!lb, getTab: () => (st ? st.tab : null), getView: () => (st ? st.view : null) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_GAME = api;
})(typeof window !== 'undefined' ? window : globalThis);
