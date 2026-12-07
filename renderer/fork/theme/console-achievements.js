'use strict';
// [FORK] Tela dedicada de Conquistas do tema Console (aba Conquistas do Perfil).
// Layout v5 aprovado: container central coeso (1400u), faixa de resumo com emblema e ações só ícone,
// filtros em 1 linha navegáveis por controle, linhas enfileiradas em 4 colunas e Heroic Frame animado
// para jogos 100% concluídos. Não lê keydown/gamepads diretamente: recebe ações via console.js.
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const safeUrl = u => (root.FORK_SAFE_URL ? root.FORK_SAFE_URL(u) : (/^(https:|bsfile:|data:image\/)/i.test(String(u || '').trim()) ? String(u).trim() : ''));
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const LC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  const normKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

  const SORTS = [
    { id: '', label: t('Última conquista') },
    { id: 'progress', label: t('Maior progresso') },
    { id: 'recent', label: t('Sincronização recente') },
    { id: 'name', label: t('Nome') }
  ];

  const PROVIDER_SHELF = {
    steam: 'steam',
    epic: 'epic',
    gog: 'gog',
    ea: 'ea',
    ubisoft: 'ubisoft',
    xbox: 'xboxpc',
    battlenet: 'battlenet',
    rpcs3: 'ps3',
    xenia: 'x360',
    retroachievements: 'snes'
  };

  const HERO_EMBLEM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkaHeroG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffdf8"/><stop offset="55%" stop-color="#e7dfd3"/><stop offset="100%" stop-color="#9e9689"/></linearGradient></defs><path d="M6.5 3h11v6.2a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkaHeroG)"/><path d="M6.5 5H3.2v2.4A3.4 3.4 0 0 0 6.6 10.8H7M17.5 5h3.3v2.4a3.4 3.4 0 0 1-3.4 3.4H17" fill="none" stroke="#e7dfd3" stroke-width="1.8" stroke-linecap="round"/><path d="M12 5.2l1.05 2.1 2.35.34-1.7 1.65.4 2.34L12 10.52l-2.1 1.11.4-2.34-1.7-1.65 2.35-.34z" fill="#17191e" opacity=".72"/><path d="M10.4 14.4h3.2v3.2h-3.2zM7.8 17.8h8.4v1.8H7.8zM6.5 20h11v1.7h-11z" fill="url(#fkaHeroG)"/></svg>';
  const SYNC_SVG = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M21 21v-5h-5"/></svg>';
  const GEAR_SVG = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const CUP_SOLID = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h12v5a6 6 0 0 1-12 0V3zm12 2h3v2.5A3.5 3.5 0 0 1 17.5 11H17V5zM6 5H3v2.5A3.5 3.5 0 0 0 6.5 11H7V5h-1zm5 10h2v4h3v2H8v-2h3v-4z"/></svg>';
  const STAR_PLAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 5.2L20 8l-4.2 3.8 1 5.6L12 14.6 7.2 17.4l1-5.6L4 8l5.6-.8z" fill="#7dd3fc"/></svg>';

  function tierTrophy(tier) {
    if (tier === 'platinum') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0V3z" fill="#7dd3fc"/><path d="M7 5H3.5v2.2A3.3 3.3 0 0 0 6.8 10.5H7.2M17 5h3.5v2.2a3.3 3.3 0 0 1-3.3 3.3h-.4" fill="none" stroke="#bae6fd" stroke-width="1.7" stroke-linecap="round"/><path d="M12 4.8l1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 10.3l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35z" fill="#0c4a6e" opacity=".78"/><path d="M10.5 14h3v3.5h-3zM8 17.5h8v1.8H8zM6.8 19.8h10.4v1.7H6.8z" fill="#38bdf8"/></svg>';
    }
    if (tier === 'gold') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#fbbf24"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#d97706"/></svg>';
    }
    if (tier === 'silver') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#cbd5e1"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#f8fafc" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#94a3b8"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#e0915a"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fed7aa" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#b45309"/></svg>';
  }

  function tierOf(a) {
    if (!a) return 'bronze';
    if (a.categoryType && String(a.categoryType).toLowerCase() === 'platinum') return 'platinum';
    const r = a.rarity == null ? null : Number(a.rarity);
    if (r != null && Number.isFinite(r)) return r < 10 ? 'gold' : r < 30 ? 'silver' : 'bronze';
    const pts = Number(a.points) || 0;
    return pts >= 50 ? 'gold' : pts >= 20 ? 'silver' : 'bronze';
  }

  function fmtDateShort(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    if (sameDay) return t('Hoje · {hora}', { hora: d.toLocaleTimeString(LC(), { hour: '2-digit', minute: '2-digit' }) });
    const diffDays = Math.floor((now.setHours(0, 0, 0, 0) - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
    if (diffDays === 1) return t('Ontem');
    return d.toLocaleDateString(LC(), { day: '2-digit', month: '2-digit' });
  }

  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }

  function indexLibrary(ctx) {
    const byId = new Map();
    const byAppId = new Map();
    const byNorm = new Map();
    for (const sh of (ctx && ctx.getShelves ? ctx.getShelves() : []) || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random') continue;
        const entry = { game: g, shelf: g._realShelf || sh };
        if (!byId.has(g.id)) byId.set(g.id, entry);
        const appid = String(g.appid || ((g.id || '').match(/steam[-_:](\d+)/i) || [])[1] || '');
        if (appid && !byAppId.has(appid)) byAppId.set(appid, entry);
        const nk = normKey(g.title);
        if (nk) {
          const prev = byNorm.get(nk);
          if (!prev || (!realArtOf(prev.game) && realArtOf(g))) byNorm.set(nk, entry);
        }
      }
    }
    return { byId, byAppId, byNorm };
  }

  function matchLibrary(idx, item) {
    if (!idx || !item) return null;
    if (item.libraryId && idx.byId.has(item.libraryId)) return idx.byId.get(item.libraryId);
    const appMatch = String(item.key || '').match(/^steam:(\d+)$/i);
    if (appMatch && idx.byAppId.has(appMatch[1])) return idx.byAppId.get(appMatch[1]);
    const nk = normKey(item.title);
    if (nk && idx.byNorm.has(nk)) return idx.byNorm.get(nk);
    return null;
  }

  let st = null;
  let detailLayer = null;

  function closeDetail(silent) {
    if (!detailLayer) return;
    const cur = detailLayer;
    detailLayer = null;
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function onDetailAction(act) {
    if (!detailLayer) return false;
    if (act === 'back') { closeDetail(); return true; }
    if (act === 'ok') {
      const f = st && st.engine && st.engine.focused();
      if (f && detailLayer.el.contains(f)) { f.click(); return true; }
    }
    if (st && st.engine) return st.engine.handle(act);
    return false;
  }

  async function openHistoryDetail(item, opener) {
    if (!st || !st.engine || !item) return;
    const mountHost = (st.shell && st.shell.modalHost && st.shell.modalHost()) || (st.host && st.host.closest && st.host.closest('.fkc')) || root.document.body;
    if (!mountHost) return;
    if (detailLayer) closeDetail(true);

    const api = forkApi();
    const el = root.document.createElement('section');
    el.className = 'fka-detail-layer';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Conquistas de {jogo}', { jogo: item.title || t('jogo') }));
    el.setAttribute('data-fx-hints', 'ok:Selecionar;back:Fechar');
    el.innerHTML = `<div class="fka-detail-scrim" data-det-close></div>
      <div class="fka-detail-sheet">
        <header class="fka-detail-head">
          <div class="fka-detail-head-copy">
            <h2>${esc(item.title || t('Conquistas'))}</h2>
            <p class="fka-muted">${esc(t('Carregando conquistas…'))}</p>
          </div>
          <button type="button" class="fkc-btn" data-det-close data-fx data-fx-group="detail" data-fx-id="det-close" data-fx-default data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${esc(t('Fechar'))}</button>
        </header>
        <div class="fka-detail-body"><p class="fka-muted">${esc(t('Carregando…'))}</p></div>
      </div>`;

    detailLayer = { el, opener: opener || (st.engine && st.engine.focused()) };
    el.querySelectorAll('[data-det-close]').forEach(b => b.addEventListener('click', () => closeDetail()));
    mountHost.appendChild(el);
    st.engine.pushLayer(el, onDetailAction, 'ach-detail');
    const closeBtn = el.querySelector('[data-det-close]');
    if (closeBtn) st.engine.focus(closeBtn, 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');

    try {
      const data = api && api.achievementsGame ? await api.achievementsGame(item.key, { page: 0 }) : null;
      if (!detailLayer || detailLayer.el !== el) return;
      const body = el.querySelector('.fka-detail-body');
      const sub = el.querySelector('.fka-detail-head-copy p');
      if (!data || !Array.isArray(data.achievements) || !data.achievements.length) {
        if (sub) sub.textContent = `${item.provider || ''} · ${t('Sem detalhes disponíveis')}`;
        if (body) body.innerHTML = emptyUi({ icon: 'trophy', title: t('Sem conquistas'), text: t('Nenhuma conquista registrada para este jogo.'), compact: true }, `<p class="fka-muted">${esc(t('Nenhuma conquista registrada para este jogo.'))}</p>`);
        return;
      }
      if (sub) sub.textContent = `${data.provider || ''} · ${t('{n} de {total} conquistas ({pct}%)', { n: data.earned, total: data.total, pct: data.percent })}`;
      const rowHtml = (a, i) => {
        const tier = tierOf(a);
        const ic = safeUrl(a.icon);
        const pctTxt = a.rarity != null ? `${Number(a.rarity).toLocaleString(LC())}%` : '';
        return `<div class="fka-det-row ${a.unlocked ? 'is-unlocked' : 'is-locked'}" data-fx data-fx-group="detail" data-fx-id="det-row-${i}" tabindex="0" data-fx-hints="back:${t('Fechar')}">
          <span class="fka-det-ico is-${tier}">${ic ? `<img src="${esc(ic)}" alt="" loading="lazy" decoding="async">` : tierTrophy(tier)}</span>
          <span class="fka-det-copy">
            <strong>${esc(a.name)}</strong>
            <span>${esc(a.description || (a.unlocked ? t('Conquista desbloqueada.') : t('Continue jogando para desbloquear.')))}</span>
          </span>
          <span class="fka-det-meta">
            <span class="fka-tmini is-${tier}">${CUP_SOLID}${pctTxt || (tier === 'gold' ? t('Ouro') : tier === 'silver' ? t('Prata') : t('Bronze'))}</span>
            ${a.unlocked && a.unlockedAt ? `<small>${esc(fmtDateShort(a.unlockedAt))}</small>` : ''}
          </span>
        </div>`;
      };
      // a lista vem em páginas de 40 do main: "Mostrar mais" busca a próxima e acrescenta no fim (skill listas-grandes)
      let shown = data.achievements.length, page = 0;
      const moreBtn = () => (data.count > shown ? `<button type="button" class="fkc-btn fka-det-more" data-det-more data-fx data-fx-group="detail" data-fx-id="det-more" data-fx-hints="ok:${t('Mostrar mais')};back:${t('Fechar')}">${esc(t('Mostrar mais ({n})', { n: data.count - shown }))}</button>` : '');
      if (body) body.innerHTML = `<div class="fka-det-list">${data.achievements.map(rowHtml).join('')}</div>${moreBtn()}`;
      const wireMore = () => {
        const b = body && body.querySelector('[data-det-more]');
        if (!b) return;
        b.addEventListener('click', async () => {
          if (b.disabled) return;
          b.disabled = true;
          try {
            const next = await api.achievementsGame(item.key, { page: page + 1 });
            if (!detailLayer || detailLayer.el !== el || !next || !Array.isArray(next.achievements)) return;
            page++;
            const list = body.querySelector('.fka-det-list');
            list.insertAdjacentHTML('beforeend', next.achievements.map((a, k) => rowHtml(a, shown + k)).join(''));
            const first = list.querySelector(`[data-fx-id="det-row-${shown}"]`);
            shown += next.achievements.length;
            b.remove();
            if (moreBtn()) { body.insertAdjacentHTML('beforeend', moreBtn()); wireMore(); }
            if (first && st && st.engine) st.engine.focus(first, 'restore');
          } catch (e) {
            b.disabled = false;
            if (root.console && root.console.warn) root.console.warn('[fork:console-achievements] mais conquistas:', e && e.message);
          }
        });
      };
      wireMore();
    } catch (error) {
      if (root.console && root.console.warn) root.console.warn('[fork:console-achievements] detail failed:', error && error.message);
      const body = el.querySelector('.fka-detail-body');
      if (body) body.innerHTML = `<p class="fka-muted">${esc(t('Não foi possível carregar as conquistas ({erro}).', { erro: (error && error.message) || '' }))}</p>`;
    }
  }

  function openGame(item, opener) {
    if (!st || !item) return;
    const ref = matchLibrary(st.idx, item);
    if (ref && st.shell && st.shell.openGameTab) {
      st.shell.openGameTab(ref.game, ref.shelf, 'achievements');
      return;
    }
    if (ref && st.ctx && st.ctx.openDetails) {
      st.ctx.openDetails(ref.game, ref.shelf);
      return;
    }
    openHistoryDetail(item, opener);
  }

  function startSync() {
    if (!st) return;
    const api = forkApi();
    if (!api || !api.achievementsSyncLibrary) return;
    st.syncProgress = { done: 0, total: (st.lastData && st.lastData.summary && st.lastData.summary.games) || 1, foundNew: 0, active: true };
    paintSyncBanner();
    api.achievementsSyncLibrary().then(res => {
      if (!st) return;
      if (res && typeof res.requested === 'number') {
        st.syncProgress = { done: res.requested, total: res.requested, foundNew: Number(res.foundNew) || 0, active: false };
        paintSyncBanner();
      }
      refresh();
    }).catch(error => {
      if (root.console && root.console.warn) root.console.warn('[fork:console-achievements] sync failed:', error && error.message);
      if (!st) return;
      st.syncProgress = null;
      paintSyncBanner();
    });
  }

  function paintSyncBanner() {
    if (!st || !st.host) return;
    const btn = st.host.querySelector('[data-ach-sync]');
    const sp = st.syncProgress;
    if (btn) btn.classList.toggle('is-spinning', !!(sp && sp.active));
    let banner = st.host.querySelector('.fka-sync-banner');
    if (!sp || !sp.total) {
      if (banner) banner.remove();
      return;
    }
    const pct = Math.min(100, Math.round((sp.done / Math.max(1, sp.total)) * 100));
    const txt = t('{done}/{total} jogos analisados', { done: sp.done, total: sp.total }) + ' · ' + t({ one: '{n} conquista nova', other: '{n} conquistas novas' }, { n: sp.foundNew });
    if (!banner) {
      const inner = st.host.querySelector('.fka-inner');
      if (!inner) return;
      banner = root.document.createElement('div');
      banner.className = 'fka-sync-banner';
      banner.setAttribute('role', 'status');
      banner.setAttribute('aria-live', 'polite');
      banner.innerHTML = '<span class="fka-sync-txt"></span><div class="fka-sync-bar"><span></span></div>';
      const sum = inner.querySelector('.fka-summary');
      if (sum && sum.nextSibling) inner.insertBefore(banner, sum.nextSibling);
      else inner.prepend(banner);
    }
    const tEl = banner.querySelector('.fka-sync-txt');
    const bEl = banner.querySelector('.fka-sync-bar > span');
    if (tEl) tEl.textContent = txt;
    if (bEl) bEl.style.width = `${pct}%`;
    clearTimeout(st.syncClearT);
    if (!sp.active) {
      st.syncClearT = setTimeout(() => {
        if (!st) return;
        st.syncProgress = null;
        const b = st.host && st.host.querySelector('.fka-sync-banner');
        if (b) b.remove();
      }, 6000);
    }
  }

  function coverFor(item) {
    const direct = safeUrl(item && item.cover);
    if (direct) return direct;
    const ref = matchLibrary(st && st.idx, item);
    if (ref && ref.game) {
      const fromLib = safeUrl(realArtOf(ref.game));
      if (fromLib) return fromLib;
      if (st && st.ctx && st.ctx.getCoverUrl) {
        const gen = safeUrl(st.ctx.getCoverUrl(ref.game));
        if (gen) return gen;
      }
    }
    return '';
  }

  function logoFor(item) {
    const ref = matchLibrary(st && st.idx, item);
    if (ref) {
      const l = platLogoOf(ref.shelf, ref.game);
      if (l) return l;
    }
    const key = PROVIDER_SHELF[String(item && item.provider || '').toLowerCase()] || String(item && item.provider || '').toLowerCase();
    return platLogoOf(key) || '';
  }

  function render(data, restoreFxId) {
    if (!st || !st.host) return;
    st.lastData = data || {};
    const s = (data && data.summary) || { games: 0, earned: 0, total: 0, completed: 0, inProgress: 0, tiers: { platinum: 0, gold: 0, silver: 0, bronze: 0 } };
    const tSum = s.tiers || { platinum: s.completed || 0, gold: 0, silver: 0, bronze: 0 };
    const counts = (data && data.counts) || { all: s.games || 0, progress: s.inProgress || 0, completed: s.completed || 0 };
    const items = (data && Array.isArray(data.items)) ? data.items : [];
    const providers = (data && Array.isArray(data.providers)) ? data.providers : [];
    const totalCount = Number(data && data.count) || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / 18));
    const curSort = SORTS.find(x => x.id === st.query.sort) || SORTS[0];
    const curPlatLabel = st.query.provider || t('Todas');
    const settings = (data && data.settings) || {};

    st.items = items;
    st.providers = providers;

    const scopes = [
      { id: '', label: t('Todos os jogos'), count: counts.all },
      { id: 'progress', label: t('Em progresso'), count: counts.progress },
      { id: 'completed', label: t('100% concluídos'), count: counts.completed }
    ];

    const listHtml = items.length
      ? items.map((g, i) => {
          const isPlat = !!(g.complete && settings.highlightCompleted !== false);
          const cov = coverFor(g);
          const logo = logoFor(g);
          const gt = g.tiers || { platinum: g.complete ? 1 : 0, gold: 0, silver: 0, bronze: g.earned || 0 };
          const stamp = g.complete
            ? (g.lastUnlockedAt ? t('Concluído em {data}', { data: fmtDateShort(g.lastUnlockedAt) }) : t('Concluído'))
            : (g.lastUnlockedAt ? t('Última em {data}', { data: fmtDateShort(g.lastUnlockedAt) }) : (g.updatedAt ? t('Atualizado em {data}', { data: fmtDateShort(g.updatedAt) }) : ''));
          const pct = Math.max(0, Math.min(100, Number(g.percent) || 0));
          const rowHints = `ok:${t('Abrir conquistas')};x:${t('Sincronizar')};back:${t('Barra')}`;

          return `<button type="button" class="fka-row${isPlat ? ' is-plat' : ''}" data-ach-i="${i}" data-fx data-fx-group="content" data-fx-id="ach-game-${esc(g.key)}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="${rowHints}">
            <span class="fka-cover">
              ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async" data-fka-img>` : `<span class="fka-cover-fallback">${ico('trophy')}</span>`}
              ${isPlat ? `<span class="fka-heroic-crest" aria-label="${esc(t('100% Platina'))}">${STAR_PLAT}</span>` : ''}
            </span>
            <span class="fka-info">
              <span class="fka-title-row">
                <span class="fka-title">${esc(g.title)}</span>
                ${isPlat ? `<span class="fka-plat-pill">${tierTrophy('platinum')}Platina · 100%</span>` : ''}
              </span>
              <span class="fka-meta">
                ${logo ? `<img class="fka-plat-logo" src="${esc(logo)}" alt="${esc(g.provider)}">` : `<span>${esc(g.provider)}</span>`}
                ${stamp ? `<span class="dot">·</span><span>${esc(stamp)}</span>` : ''}
              </span>
            </span>
            <span class="fka-center" aria-label="${esc(t('Troféus por raridade'))}">
              <span class="fka-ctier gold${gt.gold ? '' : ' is-zero'}" title="${esc(t('Ouro'))}">${CUP_SOLID}<span class="n">${Number(gt.gold || 0)}</span></span>
              <span class="fka-ctier silver${gt.silver ? '' : ' is-zero'}" title="${esc(t('Prata'))}">${CUP_SOLID}<span class="n">${Number(gt.silver || 0)}</span></span>
              <span class="fka-ctier bronze${gt.bronze ? '' : ' is-zero'}" title="${esc(t('Bronze'))}">${CUP_SOLID}<span class="n">${Number(gt.bronze || 0)}</span></span>
            </span>
            <span class="fka-prog">
              <span class="fka-prog-head">
                <span class="fka-prog-count">${ico('trophy')}<span><strong>${Number(g.earned || 0)}</strong> / ${Number(g.total || 0)}</span></span>
                <span class="fka-pct">${pct}%</span>
              </span>
              <span class="fka-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(t('{pct}% concluído', { pct }))}"><span style="width:${pct}%"></span></span>
            </span>
          </button>`;
        }).join('')
      : emptyUi({
        icon: 'trophy',
        title: s.games ? t('Nenhum jogo corresponde aos filtros') : t('Nenhum jogo com conquistas ainda'),
        text: s.games ? t('Ajuste o escopo, plataforma ou busca para ver outros jogos.') : t('Conecte suas fontes na biblioteca e sincronize as conquistas do Orbitals.'),
        action: !s.games ? `<button type="button" class="fkc-btn" data-ach-sync data-fx data-fx-group="content" data-fx-id="ach-empty-sync" data-fx-default data-fx-hints="ok:${t('Sincronizar')};back:${t('Barra')}">${esc(t('Sincronizar da biblioteca'))}</button>` : ''
      }, `<div class="fka-empty"><h2>${esc(s.games ? t('Nenhum jogo corresponde aos filtros') : t('Nenhum jogo com conquistas ainda'))}</h2></div>`);

    const pagerHtml = totalPages > 1
      ? `<div class="fka-pager">
          <span>${esc(t('{n} jogos · Página {page} de {pages}', { n: totalCount.toLocaleString(LC()), page: st.query.page + 1, pages: totalPages }))}</span>
          <div class="fka-pager-btns">
            <button type="button" class="fkc-btn" data-ach-page="-1" data-fx data-fx-group="content" data-fx-id="ach-prev"${st.query.page === 0 ? ' disabled' : ''} data-fx-hints="ok:${t('Página anterior')};back:${t('Barra')}">${esc(t('Anterior'))}</button>
            <button type="button" class="fkc-btn" data-ach-page="1" data-fx data-fx-group="content" data-fx-id="ach-next"${st.query.page + 1 >= totalPages ? ' disabled' : ''} data-fx-hints="ok:${t('Próxima página')};back:${t('Barra')}">${esc(t('Próxima'))}</button>
          </div>
        </div>`
      : '';

    st.host.innerHTML = `<div class="fka-scroll"><div class="fka-inner">
      <section class="fka-summary" aria-label="${esc(t('Resumo geral de conquistas'))}">
        <div class="fka-sum-left">
          <div class="fka-sum-emblem" aria-hidden="true">${HERO_EMBLEM_SVG}</div>
          <div class="fka-sum-copy">
            <div class="fka-sum-num-row">
              <span class="fka-sum-val">${Number(s.earned || 0).toLocaleString(LC())}</span>
              <span class="fka-sum-unit">${esc(t('conquistas'))}</span>
            </div>
            <div class="fka-sum-sub" aria-label="${esc(t('{n} jogos com conquistas', { n: Number(s.games || 0) }))}">
              ${ico('game')}<strong>${Number(s.games || 0).toLocaleString(LC())}</strong>
            </div>
          </div>
        </div>

        <div class="fka-tiers" aria-label="${esc(t('Troféus por raridade'))}">
          <div class="fka-tier is-plat">
            <span class="fka-tier-ico">${tierTrophy('platinum')}</span>
            <div class="fka-tier-copy"><span class="fka-tier-val">${Number(tSum.platinum || 0).toLocaleString(LC())}</span><span class="fka-tier-lbl">${esc(t('Platina · 100%'))}</span></div>
          </div>
          <div class="fka-tier is-gold">
            <span class="fka-tier-ico">${tierTrophy('gold')}</span>
            <div class="fka-tier-copy"><span class="fka-tier-val">${Number(tSum.gold || 0).toLocaleString(LC())}</span><span class="fka-tier-lbl">${esc(t('Ouro · <10%'))}</span></div>
          </div>
          <div class="fka-tier">
            <span class="fka-tier-ico">${tierTrophy('silver')}</span>
            <div class="fka-tier-copy"><span class="fka-tier-val">${Number(tSum.silver || 0).toLocaleString(LC())}</span><span class="fka-tier-lbl">${esc(t('Prata · 10–30%'))}</span></div>
          </div>
          <div class="fka-tier">
            <span class="fka-tier-ico">${tierTrophy('bronze')}</span>
            <div class="fka-tier-copy"><span class="fka-tier-val">${Number(tSum.bronze || 0).toLocaleString(LC())}</span><span class="fka-tier-lbl">${esc(t('Bronze'))}</span></div>
          </div>
        </div>

        <div class="fka-sum-actions">
          <button type="button" class="fka-btn icon-only${st.syncProgress && st.syncProgress.active ? ' is-spinning' : ''}" data-ach-sync data-fx data-fx-group="content" data-fx-id="ach-sync" aria-label="${esc(t('Sincronizar conquistas'))}" title="${esc(t('Sincronizar conquistas'))}" data-fx-hints="ok:${t('Sincronizar conquistas')};back:${t('Barra')}">${SYNC_SVG}</button>
          <button type="button" class="fka-btn icon-only" data-ach-settings data-fx data-fx-group="content" data-fx-id="ach-settings" aria-label="${esc(t('Configurações de conquistas'))}" title="${esc(t('Configurações de conquistas'))}" data-fx-hints="ok:${t('Abrir configurações')};back:${t('Barra')}">${GEAR_SVG}</button>
        </div>
      </section>

      <section class="fka-filters" aria-label="${esc(t('Filtros de conquistas'))}">
        <div class="fka-scopes">
          ${scopes.map(sc => `<button type="button" class="fka-pill${st.query.status === sc.id ? ' sel' : ''}" data-ach-scope="${esc(sc.id)}" data-fx data-fx-group="content" data-fx-id="ach-scope-${esc(sc.id || 'all')}" aria-pressed="${st.query.status === sc.id ? 'true' : 'false'}" data-fx-hints="ok:${t('Filtrar')};x:${t('Sincronizar')};back:${t('Barra')}">${esc(sc.label)} <span class="cnt">${Number(sc.count || 0).toLocaleString(LC())}</span></button>`).join('')}
        </div>
        <div class="fka-controls">
          <label class="fka-search">
            ${ico('search')}
            <input type="search" class="fka-search-input" data-ach-search data-fx data-fx-group="content" data-fx-id="ach-search" value="${esc(st.query.search)}" placeholder="${esc(t('Buscar jogo…'))}" autocomplete="off" data-fx-hints="ok:${t('Digitar busca')};back:${t('Barra')}">
          </label>
          <button type="button" class="fka-chip" data-ach-plat data-fx data-fx-group="content" data-fx-id="ach-plat" data-fx-hints="ok:${t('Alternar plataforma')};x:${t('Sincronizar')};back:${t('Barra')}"><span class="lbl">${esc(t('Plataforma:'))}</span> <span>${esc(curPlatLabel)}</span></button>
          <button type="button" class="fka-chip" data-ach-sort data-fx data-fx-group="content" data-fx-id="ach-sort" data-fx-hints="ok:${t('Alternar ordenação')};x:${t('Sincronizar')};back:${t('Barra')}"><span class="lbl">${esc(t('Ordenar:'))}</span> <span>${esc(curSort.label)}</span></button>
        </div>
      </section>

      <section class="fka-list" aria-label="${esc(t('Lista de jogos com conquistas'))}">${listHtml}</section>
      ${pagerHtml}
    </div></div>`;

    paintSyncBanner();
    bindDom();

    if (restoreFxId && st.engine) {
      const target = st.host.querySelector(`[data-fx-id="${restoreFxId}"]`) || st.host.querySelector('[data-fx-default]');
      if (target) {
        st.engine.focus(target, 'restore');
        if (target.tagName === 'INPUT') {
          target.focus();
          try { target.setSelectionRange(target.value.length, target.value.length); } catch { /* ignore */ }
        }
      }
    }
  }

  function bindDom() {
    if (!st || !st.host) return;
    st.host.querySelectorAll('[data-fka-img]').forEach(img => {
      img.addEventListener('error', () => {
        const fb = root.document.createElement('span');
        fb.className = 'fka-cover-fallback';
        fb.innerHTML = ico('trophy');
        img.replaceWith(fb);
      }, { once: true });
    });
    st.host.querySelectorAll('[data-ach-sync]').forEach(btn => {
      btn.addEventListener('click', () => startSync());
    });
    const setBtn = st.host.querySelector('[data-ach-settings]');
    if (setBtn) {
      setBtn.addEventListener('click', () => {
        if (st && st.ctx && st.ctx.openSettings) st.ctx.openSettings({ page: 'achievements' });
      });
    }
    st.host.querySelectorAll('[data-ach-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        st.query.status = btn.getAttribute('data-ach-scope') || '';
        st.query.page = 0;
        refresh(btn.getAttribute('data-fx-id'));
      });
    });
    const searchInput = st.host.querySelector('[data-ach-search]');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        if (!st) return;
        st.query.search = searchInput.value;
        st.query.page = 0;
        clearTimeout(st.searchT);
        st.searchT = setTimeout(() => refresh('ach-search'), 220);
      });
    }
    const platBtn = st.host.querySelector('[data-ach-plat]');
    if (platBtn) {
      platBtn.addEventListener('click', () => {
        if (!st) return;
        const opts = ['', ...(st.providers || [])];
        const idx = opts.indexOf(st.query.provider);
        st.query.provider = opts[(idx + 1) % opts.length];
        st.query.page = 0;
        refresh('ach-plat');
      });
    }
    const sortBtn = st.host.querySelector('[data-ach-sort]');
    if (sortBtn) {
      sortBtn.addEventListener('click', () => {
        if (!st) return;
        const idx = SORTS.findIndex(x => x.id === st.query.sort);
        st.query.sort = SORTS[(idx + 1) % SORTS.length].id;
        st.query.page = 0;
        refresh('ach-sort');
      });
    }
    st.host.querySelectorAll('[data-ach-i]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        const item = st.items[Number(btn.getAttribute('data-ach-i'))];
        if (item) openGame(item, btn);
      });
    });
    st.host.querySelectorAll('[data-ach-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        const delta = Number(btn.getAttribute('data-ach-page')) || 0;
        st.query.page = Math.max(0, st.query.page + delta);
        refresh('ach-game-first');
      });
    });
  }

  async function refresh(explicitFxId) {
    if (!st) return;
    const api = forkApi();
    if (!api || !api.achievementsList) {
      render({});
      return;
    }
    const curReq = ++st.req;
    let restoreId = explicitFxId || '';
    if (!restoreId && st.engine && st.host) {
      const f = st.engine.focused();
      if (f && st.host.contains(f)) restoreId = f.getAttribute('data-fx-id') || '';
    }
    try {
      const data = await api.achievementsList({ ...st.query });
      if (!st || curReq !== st.req) return;
      render(data, restoreId);
    } catch (error) {
      if (root.console && root.console.warn) root.console.warn('[fork:console-achievements] list failed:', error && error.message);
      if (!st || curReq !== st.req) return;
      st.host.innerHTML = `<div class="fka-scroll"><div class="fka-inner"><div class="fka-empty"><h2>${esc(t('Não foi possível carregar as conquistas'))}</h2><p>${esc(error && error.message)}</p><button type="button" class="fkc-btn" data-ach-retry data-fx data-fx-group="content" data-fx-id="ach-retry" data-fx-default>${esc(t('Tentar novamente'))}</button></div></div></div>`;
      const retry = st.host.querySelector('[data-ach-retry]');
      if (retry) retry.addEventListener('click', () => refresh('ach-retry'));
    }
  }

  function mount(host, ctx, shell, engine) {
    unmount();
    const api = forkApi();
    st = {
      host, ctx, shell, engine,
      idx: indexLibrary(ctx),
      query: { page: 0, search: '', status: '', sort: '', provider: '' },
      req: 0,
      items: [],
      providers: [],
      lastData: null,
      syncProgress: null,
      syncClearT: null,
      searchT: null,
      unsubChanged: null,
      unsubSync: null
    };
    host.innerHTML = `<div class="fka-scroll"><div class="fka-inner"><div class="fka-empty" role="status"><p>${esc(t('Carregando conquistas…'))}</p></div></div></div>`;
    refresh();
    if (root.FORK_HUB && root.FORK_HUB.mountOnboardingTip) root.FORK_HUB.mountOnboardingTip(host, 'achievements');
    if (api && api.onAchievementsChanged) {
      st.unsubChanged = api.onAchievementsChanged(() => { if (st) refresh(); });
    }
    if (api && api.onAchievementsSyncProgress) {
      st.unsubSync = api.onAchievementsSyncProgress(prog => {
        if (!st) return;
        st.syncProgress = prog;
        paintSyncBanner();
        if (prog && !prog.active) refresh();
      });
    }
  }

  function unmount() {
    if (detailLayer) closeDetail(true);
    if (!st) return;
    clearTimeout(st.syncClearT);
    clearTimeout(st.searchT);
    if (st.unsubChanged) { try { st.unsubChanged(); } catch (e) { if (root.console) root.console.warn('[fork:console-achievements] unsub:', e.message); } }
    if (st.unsubSync) { try { st.unsubSync(); } catch (e) { if (root.console) root.console.warn('[fork:console-achievements] unsubSync:', e.message); } }
    st.req++;
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  function handleAction(act, engine) {
    if (!st) return false;
    if (act === 'back') return 'bar';
    if (act === 'x') { startSync(); return true; }
    if (act === 'ok') {
      const f = engine && engine.focused();
      if (f && st.host.contains(f)) {
        if (f.tagName === 'INPUT') { f.focus(); return true; }
        f.click();
        return true;
      }
    }
    const moved = engine ? engine.handle(act) : false;
    const now = engine && engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = { mount, unmount, handleAction, isMounted: () => !!st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_ACHIEVEMENTS = api;
})(typeof window !== 'undefined' ? window : globalThis);
