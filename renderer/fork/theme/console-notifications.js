'use strict';
// [FORK] Gaveta lateral de Notificações do tema Console.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via camada do focus-engine.
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)); // [FORK] idioma: util/i18n.js
  const loc = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  const notif = () => root.FORK_NOTIFICATIONS || null;
  const calIcon = () => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS.calendar) || '';

  const FILTERS = [
    { id: 'all', label: t('Todas') },
    { id: 'games', label: t('Jogos') },
    { id: 'system', label: t('Sistema') }
  ];

  const MINI_ICONS = {
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    game: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7h11a4.5 4.5 0 0 1 4.4 3.6l.9 4.8a2.7 2.7 0 0 1-4.7 2.2L16 15.5H8l-2.1 2.1a2.7 2.7 0 0 1-4.7-2.2l.9-4.8A4.5 4.5 0 0 1 6.5 7z"/><path d="M8 10v3M6.5 11.5h3"/><circle cx="15.5" cy="10.8" r="0.9" fill="currentColor"/><circle cx="17.5" cy="12.2" r="0.9" fill="currentColor"/></svg>'
  };
  const safeArt = url => (/^(bsfile:|fork\/|data:image\/)/i.test(String(url || '').trim()) ? String(url).trim() : '');
  function fmtSessionStamp(startMs, endMs) {
    const s = Number(startMs) || 0;
    if (s <= 0) return '';
    try {
      const d = new Date(s);
      const day = d.toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' });
      const t1 = d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
      const e = Number(endMs) || 0;
      const t2 = e > s ? new Date(e).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }) : '';
      return t2 && t2 !== t1 ? `${day} · ${t1}–${t2}` : `${day} · ${t1}`;
    } catch { return ''; }
  }

  let drawerEl = null;
  let activeEngine = null;
  let openerEl = null;
  let activeFilter = 'all';
  let currentItems = [];

  let sessionEl = null;
  let sessionEngine = null;
  let sessionOpenerEl = null;
  let sessionData = null;

  function renderBodyHtml(it) {
    if (it && it.category === 'session' && it.meta && typeof it.meta === 'object') {
      const chips = [];
      if (it.meta.durationText) chips.push(`<span class="fkc-notif-kpi-chip">${MINI_ICONS.clock}${esc(it.meta.durationText)}</span>`);
      if (it.meta.achievementsText) chips.push(`<span class="fkc-notif-kpi-chip">${MINI_ICONS.trophy}${esc(it.meta.achievementsText)}</span>`);
      if (it.meta.capturesText != null) chips.push(`<span class="fkc-notif-kpi-chip">${MINI_ICONS.camera}${esc(it.meta.capturesText)}</span>`);
      if (it.meta.saveSynced) chips.push(`<span class="fkc-notif-kpi-chip">${MINI_ICONS.save}Save</span>`);
      if (chips.length) return `<span class="fkc-notif-kpis">${chips.join('')}</span>`;
    }
    return it && it.body ? `<span>${esc(it.body)}</span>` : '';
  }

  function isOpen() {
    return !!(drawerEl && !drawerEl.hidden && drawerEl.isConnected);
  }

  function close() {
    if (!drawerEl) return;
    const el = drawerEl;
    const rootScope = el.parentElement;
    const prev = openerEl;
    openerEl = null;
    el.hidden = true;
    el.innerHTML = '';
    if (activeEngine) {
      activeEngine.popLayer(el);
      const fallback = (rootScope && rootScope.querySelector('[data-tool="notif"]')) || null;
      const target = (prev && prev.isConnected) ? prev : fallback;
      if (target) activeEngine.focus(target, 'restore');
    }
  }

  // keepFxId: o botão que disparou a re-renderização continua com o foco (o controle não perde o lugar ao alternar)
  async function render(keepFxId) {
    if (!drawerEl || drawerEl.hidden) return;
    const f = api();
    const n = notif();
    const data = f && f.notificationsList ? await f.notificationsList({ category: activeFilter }) : { items: [], unreadCount: 0, dnd: false, dndInGame: true };
    currentItems = data.items || [];
    if (n) n.updateBadges(data);

    const pills = FILTERS.map(fl => `<button type="button" class="fkc-tab ${activeFilter === fl.id ? 'sel' : ''}" data-cfilter="${fl.id}" data-fx data-fx-group="notif-filters" data-fx-id="nf-${fl.id}" data-fx-hints="ok:${t('Filtrar')};ltrt:${t('Trocar filtro')}">${esc(fl.label)}</button>`).join('');
    const listHtml = currentItems.length
      ? currentItems.map(it => `
          <button type="button" class="fkc-notif-card ${it.read ? '' : 'unread'}" data-cnid="${esc(it.id)}" data-fx data-fx-group="notif-list" data-fx-id="nc-${esc(it.id)}" data-fx-hints="ok:${t('Abrir')};x:${t('Dispensar')};y:${t('Marcar lidas')};back:${t('Fechar')}">
            <span class="fkc-notif-ico">${it.thumb ? `<img class="fkc-notif-thumb" src="${esc(it.thumb)}" alt="" loading="lazy">` : ''}${(n && n.ICONS && (n.ICONS[it.icon] || n.ICONS[it.category])) || ''}</span>
            <span class="fkc-notif-copy">
              <span class="fkc-notif-title"><strong>${esc(it.title)}</strong>${it.read ? '' : `<span class="fkc-notif-dot" aria-label="${t('Não lida')}"></span>`}</span>
              ${renderBodyHtml(it)}
              <small>${calIcon()}${esc(n ? n.relativeTime(it.createdAt) : '')}</small>
            </span>
          </button>
        `).join('')
      : emptyUi({ icon: 'bell', title: t('Tudo em dia'), text: t('Nenhuma notificação por aqui.'), compact: true }, `<p class="fkc-notif-empty">${t('Nenhuma notificação por aqui.')}</p>`);

    drawerEl.innerHTML = `
      <div class="fkc-notif-backdrop" data-close-notif></div>
      <aside class="fkc-notif-panel" role="dialog" aria-label="${t('Notificações')}">
        <header class="fkc-notif-head">
          <h2>${t('Notificações')}</h2>
          <button type="button" class="fkc-btn fkc-notif-dnd ${data.dnd ? 'sel' : ''}" data-cdnd data-fx data-fx-group="notif-head" data-fx-id="n-dnd" data-fx-hints="ok:${t('Alternar Não perturbe')}">
            ${data.dnd ? t('Não perturbe: Ativo') : t('Não perturbe')}
          </button>
          <button type="button" class="fkc-btn fkc-notif-dnd ${data.dndInGame !== false ? 'sel' : ''}" data-cdnd-game aria-pressed="${data.dndInGame !== false}" data-fx data-fx-group="notif-head" data-fx-id="n-dnd-game" data-fx-hints="ok:${t('Alternar Silenciar em jogo')}">
            ${data.dndInGame !== false ? t('Silenciar em jogo: Ativo') : t('Silenciar em jogo')}
          </button>
        </header>
        <div class="fkc-notif-filters">
          ${(root.FORK_CONSOLE && root.FORK_CONSOLE.glyph) ? root.FORK_CONSOLE.glyph('lt') : '<span class="fkc-g fkc-g-trig" data-fkc-glyph="lt">LT</span>'}
          ${pills}
          ${(root.FORK_CONSOLE && root.FORK_CONSOLE.glyph) ? root.FORK_CONSOLE.glyph('rt') : '<span class="fkc-g fkc-g-trig" data-fkc-glyph="rt">RT</span>'}
        </div>
        <div class="fkc-notif-list">${listHtml}</div>
      </aside>
    `;

    drawerEl.querySelector('[data-close-notif]').addEventListener('click', close);
    drawerEl.querySelector('[data-cdnd]').addEventListener('click', () => {
      if (f && f.notificationsSetDnd) f.notificationsSetDnd({ dnd: !data.dnd }).then(() => render('n-dnd'));
    });
    // Paridade com o popover do Desktop (notifications-popover.js): mesmo IPC, mesma chave dndInGame.
    drawerEl.querySelector('[data-cdnd-game]').addEventListener('click', () => {
      if (f && f.notificationsSetDnd) f.notificationsSetDnd({ dndInGame: data.dndInGame === false }).then(() => render('n-dnd-game'));
    });
    drawerEl.querySelectorAll('[data-cfilter]').forEach(b => b.addEventListener('click', () => {
      activeFilter = b.getAttribute('data-cfilter') || 'all';
      render();
    }));
    drawerEl.querySelectorAll('[data-cnid]').forEach(card => card.addEventListener('click', () => {
      const id = card.getAttribute('data-cnid');
      const item = currentItems.find(x => x.id === id);
      if (f && f.notificationsMarkRead) f.notificationsMarkRead({ id }).catch(() => {});
      close();
      const act = item && (item.category === 'session'
        ? {
            type: 'open-session-summary',
            gameId: item.gameId,
            startedAt: (item.meta && item.meta.startedAt) || (item.action && item.action.startedAt) || 0,
            endedAt: (item.meta && item.meta.endedAt) || (item.action && item.action.endedAt) || item.createdAt || 0
          }
        : item.action);
      if (act && n) n.runAction(act, item);
    }));

    if (activeEngine) {
      const kept = keepFxId ? drawerEl.querySelector(`[data-fx-id="${keepFxId}"]`) : null;
      const first = kept || drawerEl.querySelector('[data-cnid]') || drawerEl.querySelector('[data-cdnd]');
      if (first) activeEngine.focus(first, 'restore');
    }
  }

  function onAction(act, focused) {
    if (act === 'back') { close(); return true; }
    if (act === 'lt' || act === 'rt') {
      const idx = FILTERS.findIndex(x => x.id === activeFilter);
      const nextIdx = (idx + (act === 'rt' ? 1 : -1) + FILTERS.length) % FILTERS.length;
      activeFilter = FILTERS[nextIdx].id;
      render();
      return true;
    }
    const f = api();
    if (act === 'y') {
      if (f && f.notificationsMarkRead) f.notificationsMarkRead({ all: true }).then(() => render());
      return true;
    }
    if (act === 'x' && focused && focused.hasAttribute('data-cnid')) {
      const id = focused.getAttribute('data-cnid');
      if (f && f.notificationsDismiss) f.notificationsDismiss({ id }).then(() => render());
      return true;
    }
    return false;
  }

  function open(rootEl, engine) {
    if (!rootEl || !engine) return;
    if (isOpen()) { close(); return; }
    activeEngine = engine;
    openerEl = engine.focused ? engine.focused() : null;
    const shell = rootEl.querySelector('.fkc') || rootEl;
    if (!drawerEl || !drawerEl.isConnected) {
      drawerEl = document.createElement('div');
      drawerEl.className = 'fkc-notif-layer';
      drawerEl.setAttribute('data-fx-hints', `back:${t('Fechar')};ltrt:${t('Filtro')}`);
      drawerEl.hidden = true;
      shell.appendChild(drawerEl);
    }
    drawerEl.hidden = false;
    engine.pushLayer(drawerEl, onAction, 'notifications');
    render();
  }

  function isSessionSummaryOpen() {
    return !!(sessionEl && !sessionEl.hidden && sessionEl.isConnected);
  }

  function closeSessionSummary() {
    if (!sessionEl) return;
    const el = sessionEl;
    const eng = sessionEngine;
    const rootScope = el.parentElement;
    const prev = sessionOpenerEl;
    sessionOpenerEl = null;
    sessionData = null;
    el.hidden = true;
    el.innerHTML = '';
    if (eng) {
      eng.popLayer(el);
      const fallback = (rootScope && rootScope.querySelector('[data-sec].sel')) || (rootScope && rootScope.querySelector('[data-sec]')) || null;
      const target = (prev && prev.isConnected) ? prev : fallback;
      if (target) eng.focus(target, 'restore');
    }
  }

  function onSessionAction(act) {
    if (act === 'back') {
      closeSessionSummary();
      return true;
    }
    return false;
  }

  function renderSessionSummary() {
    if (!sessionEl || !sessionData) return;
    const d = sessionData;
    const posterUrl = safeArt(d.cover);
    const heroUrl = safeArt(d.hero) || posterUrl;
    const thumbs = (Array.isArray(d.captureThumbs) ? d.captureThumbs : [])
      .map(safeArt).filter(Boolean).slice(0, 3);
    if (!thumbs.length && Number(d.capturesCount || 0) > 0) {
      const capUrl = safeArt(d.lastCaptureThumb);
      if (capUrl) thumbs.push(capUrl);
    }
    const plat = String(d.platformLabel || '').trim();
    const eyebrow = plat ? t('Sessão encerrada · {plat}', { plat }) : t('Sessão encerrada');
    const platLogoSrc = (d.platformId && root.FORK_CONSOLE && typeof root.FORK_CONSOLE.platLogo === 'function')
      ? root.FORK_CONSOLE.platLogo(d.platformId, { source: d.platformId })
      : '';

    const achTotal = Number(d.achTotal) || 0;
    const achEarned = Number(d.achEarned) || 0;
    const achPct = achTotal > 0 ? Math.max(0, Math.min(100, Math.round((achEarned / achTotal) * 100))) : 0;
    const achSess = d.achUnlockedSession != null ? Number(d.achUnlockedSession) : null;
    const achMainVal = achSess != null
      ? (achSess > 0 ? t({ one: '+{n} nova', other: '+{n} novas' }, { n: achSess }) : (achTotal > 0 ? `${achEarned}/${achTotal}` : '0'))
      : (d.achievementsText || '—');
    const achSubHtml = achTotal > 0
      ? `<div class="fkc-session-prog">
           <div class="fkc-session-bar${achPct === 100 ? ' is-plat' : ''}"><span style="width:${achPct}%"></span></div>
           <span class="fkc-session-stat-sub">${achEarned}/${achTotal} · ${achPct}%</span>
         </div>`
      : `<span class="fkc-session-stat-sub">${achSess === 0 ? t('Nenhuma nova nesta sessão') : t('Sem conquistas rastreadas')}</span>`;

    const sessionsCount = Number(d.sessionNumber || d.sessionsCount) || 0;
    const whenText = fmtSessionStamp(d.startedAt, d.endedAt);
    const capCount = Number(d.capturesCount || 0);
    const capsGalleryHtml = thumbs.length
      ? `<div class="fkc-session-cap-strip">${thumbs.map((u, idx) => `<div class="fkc-session-cap-thumb"><img src="${esc(u)}" alt="${t('Captura {n}', { n: idx + 1 })}" loading="lazy"></div>`).join('')}</div>`
      : `<span class="fkc-session-stat-sub">${capCount > 0 ? t({ one: '{n} registrada', other: '{n} registradas' }, { n: capCount }) : t('Nenhuma nesta sessão')}</span>`;

    sessionEl.innerHTML = `
      <div class="fkc-session-backdrop" data-session-close></div>
      <section class="fkc-session-dialog" role="dialog" aria-modal="true" aria-label="${t('Resumo da sessão')}">
        <header class="fkc-session-hero">
          ${heroUrl ? `<div class="fkc-session-hero-bg" style="background-image:url('${esc(heroUrl)}')" aria-hidden="true"></div>` : ''}
          <div class="fkc-session-head">
            <div class="fkc-session-poster">${posterUrl ? `<img src="${esc(posterUrl)}" alt="${esc(d.title || t('Jogo'))}">` : MINI_ICONS.game}</div>
            <div class="fkc-session-meta">
              <div class="fkc-session-kicker">
                ${platLogoSrc ? `<img class="fkc-plat-inline" src="${esc(platLogoSrc)}" alt="">` : ''}
                <span class="fkc-session-eyebrow">${esc(eyebrow)}</span>
              </div>
              <h2 class="fkc-session-title">${esc(d.title || t('Jogo'))}</h2>
              <div class="fkc-session-chips">
                ${sessionsCount > 0 ? `<span class="fkc-session-chip">${MINI_ICONS.clock}<span>${t('Sessão #{n}', { n: sessionsCount })}</span></span>` : ''}
                ${whenText ? `<span class="fkc-session-chip">${calIcon() || MINI_ICONS.clock}<span>${esc(whenText)}</span></span>` : ''}
                ${d.deviceName ? `<span class="fkc-session-chip fkc-session-device"><span>${t('Jogado em {dispositivo}', { dispositivo: esc(d.deviceName) })}</span></span>` : ''}
                ${d.cloudSync && d.cloudSync.label ? `<span class="fkc-session-chip" style="${d.cloudSync.status === 'synced' ? 'border-color:rgba(52,211,153,0.45);color:#a7f3d0' : ''}"><span>${esc(d.cloudSync.label)}</span></span>` : ''}
                ${d.saveSynced ? `<span class="fkc-session-save">${MINI_ICONS.save}<span>${t('Save sincronizado')}</span></span>` : ''}
              </div>
            </div>
          </div>
        </header>
        <div class="fkc-session-body">
          <div class="fkc-session-stats">
            <div class="fkc-session-stat">
              <span class="fkc-session-stat-lbl">${MINI_ICONS.clock}<span>${t('Tempo jogado')}</span></span>
              <strong class="fkc-session-stat-val">${esc(d.durationText || '0m')}</strong>
              <span class="fkc-session-stat-sub">${d.totalPlaytimeText ? t('Total acumulado · {total}', { total: esc(d.totalPlaytimeText) }) : t('Duração desta jogatina')}</span>
            </div>
            <div class="fkc-session-stat">
              <span class="fkc-session-stat-lbl">${MINI_ICONS.trophy}<span>${t('Conquistas')}</span></span>
              <strong class="fkc-session-stat-val${achPct === 100 && achTotal > 0 ? ' is-plat' : ''}">${esc(achMainVal)}</strong>
              ${achSubHtml}
            </div>
            <div class="fkc-session-stat">
              <span class="fkc-session-stat-lbl">${MINI_ICONS.camera}<span>${t('Capturas')}</span></span>
              <strong class="fkc-session-stat-val">${esc(d.capturesText || '0')}</strong>
              ${capsGalleryHtml}
            </div>
          </div>
          <footer class="fkc-session-actions">
            ${d.cloudSync && d.cloudSync.status === 'short' && d.gameId && d.startedAt ? `<button type="button" class="fkc-btn" data-session-cloud data-fx data-fx-group="session-actions" data-fx-id="sess-cloud" data-fx-hints="ok:${t('Enviar para a nuvem')};back:${t('Fechar')}">${t('Enviar para a nuvem')}</button>` : ''}
            ${capCount > 0 ? `<button type="button" class="fkc-btn" data-session-caps data-fx data-fx-group="session-actions" data-fx-id="sess-caps" data-fx-hints="ok:${t('Ver capturas')};back:${t('Fechar')}">${t('Ver capturas')}</button>` : ''}
            ${d.gameId && !d.hideOpenGame ? `<button type="button" class="fkc-btn" data-session-game data-fx data-fx-group="session-actions" data-fx-id="sess-game" data-fx-hints="ok:${t('Ver jogo')};back:${t('Fechar')}">${t('Ver jogo')}</button>` : ''}
            <button type="button" class="fkc-btn fkc-session-primary" data-session-ok data-fx data-fx-default data-fx-group="session-actions" data-fx-id="sess-ok" data-fx-hints="ok:${t('Continuar')};back:${t('Fechar')}">${t('Continuar')}</button>
          </footer>
        </div>
      </section>
    `;

    sessionEl.querySelector('[data-session-close]').addEventListener('click', closeSessionSummary);
    sessionEl.querySelector('[data-session-ok]').addEventListener('click', closeSessionSummary);
    const cloudBtn = sessionEl.querySelector('[data-session-cloud]');
    if (cloudBtn) cloudBtn.addEventListener('click', async () => {
      const f = root.boxshelf && root.boxshelf.fork; if (!f || !f.activityIncludeInCloud) return;
      cloudBtn.disabled = true; cloudBtn.textContent = t('Enviando…');
      try {
        const res = await f.activityIncludeInCloud({ gameId: d.gameId, startedAt: d.startedAt, include: true });
        if (sessionData && res && res.cloudSync) sessionData.cloudSync = res.cloudSync;
        renderSessionSummary();
        const ok = sessionEl && sessionEl.querySelector('[data-session-ok]');
        if (ok && sessionEngine && sessionEngine.focus) sessionEngine.focus(ok, 'restore');
      } catch (e) { console.warn('[fork:console-notif] includeInCloud:', e && e.message); cloudBtn.disabled = false; cloudBtn.textContent = t('Enviar para a nuvem'); }
    });
    const capsBtn = sessionEl.querySelector('[data-session-caps]');
    if (capsBtn) {
      capsBtn.addEventListener('click', () => {
        closeSessionSummary();
        if (root.FORK_CONSOLE_GAME && typeof root.FORK_CONSOLE_GAME.isOpen === 'function' && root.FORK_CONSOLE_GAME.isOpen()) {
          root.FORK_CONSOLE_GAME.close(true);
        }
        if (root.FORK_CONSOLE && typeof root.FORK_CONSOLE.openProfile === 'function') {
          root.FORK_CONSOLE.openProfile('captures');
        } else if (root.FORK_HUB && typeof root.FORK_HUB.openTool === 'function') {
          root.FORK_HUB.openTool('captures');
        }
      });
    }
    const gameBtn = sessionEl.querySelector('[data-session-game]');
    if (gameBtn) {
      gameBtn.addEventListener('click', () => {
        const gid = d.gameId;
        closeSessionSummary();
        if (gid && root.FORK_HUB && typeof root.FORK_HUB.openGameById === 'function') {
          root.FORK_HUB.openGameById(gid);
        }
      });
    }
  }

  function openSessionSummary(rootEl, engine, data) {
    if (!rootEl || !engine || !data) return;
    if (isOpen()) close();
    const wasOpen = isSessionSummaryOpen();
    sessionEngine = engine;
    if (!wasOpen) {
      sessionOpenerEl = engine.focused ? engine.focused() : null;
    }
    sessionData = data;
    const shell = rootEl.querySelector('.fkc') || rootEl;
    if (!sessionEl || !sessionEl.isConnected) {
      sessionEl = document.createElement('div');
      sessionEl.className = 'fkc-session-layer';
      sessionEl.setAttribute('data-fx-hints', `back:${t('Fechar')}`);
      sessionEl.hidden = true;
      shell.appendChild(sessionEl);
    }
    sessionEl.hidden = false;
    renderSessionSummary();
    if (!wasOpen) engine.pushLayer(sessionEl, onSessionAction, 'session-summary');
    const okBtn = sessionEl.querySelector('[data-session-ok]');
    if (okBtn) engine.focus(okBtn, 'restore');
  }

  root.FORK_CONSOLE_NOTIFICATIONS = { open, close, isOpen, openSessionSummary, closeSessionSummary, isSessionSummaryOpen };
})(window);
