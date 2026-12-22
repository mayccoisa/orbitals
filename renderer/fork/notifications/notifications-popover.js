'use strict';
// [FORK] Notificações: popover e executor de ações.
window.FORK_NOTIFICATIONS = (() => {
  const esc = s => (window.FORK_ESC ? window.FORK_ESC(s) : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const loc = () => (window.FORK_I18N && window.FORK_I18N.current()) === 'en' ? 'en-US' : 'pt-BR';
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;

  const ICONS = {
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    achievement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>',
    session: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/></svg>',
    capture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5" fill="currentColor"/></svg>',
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    'new-game': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="9" width="16" height="10" rx="4"/><path d="M6.5 12v4M4.5 14h4"/><circle cx="12.5" cy="13" r="1" fill="currentColor"/><circle cx="14.5" cy="15" r="1" fill="currentColor"/><path d="M20 2.5v6M17 5.5h6"/></svg>'
  };

  const FILTERS = () => [
    { id: 'all', label: t('Tudo') },
    { id: 'games', label: t('Jogos') },
    { id: 'achievement', label: t('Conquistas') },
    { id: 'store', label: t('Loja') },
    { id: 'system', label: t('Sistema') }
  ];

  let popEl = null;
  let activeFilter = 'all';
  let mounted = false;
  let lastSummary = { unreadCount: 0, totalCount: 0, dnd: false, dndInGame: true };

  function relativeTime(ts) {
    const diff = Math.max(0, Date.now() - Number(ts || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return t('agora');
    if (min < 60) return t('há {n} min', { n: min });
    const h = Math.floor(min / 60);
    if (h < 24) return t('há {n}h', { n: h });
    const d = Math.floor(h / 24);
    if (d === 1) return t('ontem');
    return t({ one: 'há 1 dia', other: 'há {n} dias' }, { n: d });
  }

  function bellHtml(cls = 'fk-btn fk-notif-btn', withLabel = false) {
    const L = esc(t('Notificações'));
    return `<button type="button" class="${esc(cls)}" data-fk-notif-btn aria-label="${L}" title="${L}">${ICONS.bell}${withLabel ? `<span>${L}</span>` : ''}<span class="fk-notif-badge" hidden>0</span></button>`;
  }

  function updateBadges(summary) {
    if (summary) lastSummary = { ...lastSummary, ...summary };
    const n = Number(lastSummary.unreadCount || 0);
    const label = n > 99 ? '99+' : String(n);
    document.querySelectorAll('.fk-notif-badge:not([data-fk-steam-dl-badge]), .fkc-notif-badge:not([data-fk-steam-dl-badge])').forEach(el => {
      el.textContent = label;
      el.hidden = n <= 0;
    });
  }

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

  function runAction(action, item) {
    const hub = window.FORK_HUB;
    if (!hub) return;
    const isSession = (action && action.type === 'open-session-summary') || (item && item.category === 'session');
    if (isSession && typeof hub.openSessionSummary === 'function') {
      const rawTitle = String((item && item.title) || '').replace(/^Sessão encerrada\s*·\s*/i, '').trim();
      hub.openSessionSummary({
        gameId: (action && action.gameId) || (item && item.gameId) || '',
        title: (action && action.title) || rawTitle,
        startedAt: (action && action.startedAt) || (item && item.meta && item.meta.startedAt) || 0,
        endedAt: (action && action.endedAt) || (item && item.meta && item.meta.endedAt) || (item && item.createdAt) || 0,
        meta: item && item.meta ? item.meta : null
      });
      return;
    }
    if (!action || typeof action !== 'object') return;
    if ((action.type === 'open-game' || action.type === 'open-game-tab') && action.gameId && typeof hub.openGameById === 'function') {
      hub.openGameById(action.gameId, action.tab);
      return;
    }
    if (action.type === 'open-tool' && action.tool && typeof hub.openTool === 'function') {
      hub.openTool(action.tool);
      return;
    }
    if (action.type === 'open-settings' && typeof hub.openSettings === 'function') {
      hub.openSettings({ page: action.page || 'general' });
      return;
    }
    if (action.type === 'open-section' && action.section && typeof hub.openSection === 'function') {
      hub.openSection(action.section);
    }
  }

  function openSessionModal(d) {
    if (!d || !window.FORK_MODAL || typeof window.FORK_MODAL.open !== 'function') return false;
    const posterUrl = safeArt(d.cover);
    const heroUrl = safeArt(d.hero) || posterUrl;
    const thumbs = (Array.isArray(d.captureThumbs) ? d.captureThumbs : []).map(safeArt).filter(Boolean).slice(0, 3);
    if (!thumbs.length && Number(d.capturesCount || 0) > 0) {
      const capUrl = safeArt(d.lastCaptureThumb);
      if (capUrl) thumbs.push(capUrl);
    }
    const plat = String(d.platformLabel || '').trim();
    const eyebrow = plat ? t('Sessão encerrada · {plat}', { plat }) : t('Sessão encerrada');
    const platLogoSrc = (d.platformId && window.FORK_CONSOLE && typeof window.FORK_CONSOLE.platLogo === 'function')
      ? window.FORK_CONSOLE.platLogo(d.platformId, { source: d.platformId })
      : '';
    const achTotal = Number(d.achTotal) || 0;
    const achEarned = Number(d.achEarned) || 0;
    const achPct = achTotal > 0 ? Math.max(0, Math.min(100, Math.round((achEarned / achTotal) * 100))) : 0;
    const achSess = d.achUnlockedSession != null ? Number(d.achUnlockedSession) : null;
    const achMainVal = achSess != null
      ? (achSess > 0 ? t({ one: '+1 nova', other: '+{n} novas' }, { n: achSess }) : (achTotal > 0 ? `${achEarned}/${achTotal}` : '0'))
      : (d.achievementsText || '—');
    const achSubHtml = achTotal > 0
      ? `<div class="fkc-session-prog"><div class="fkc-session-bar${achPct === 100 ? ' is-plat' : ''}"><span style="width:${achPct}%"></span></div><span class="fkc-session-stat-sub">${achEarned}/${achTotal} · ${achPct}%</span></div>`
      : `<span class="fkc-session-stat-sub">${achSess === 0 ? t('Nenhuma nova nesta sessão') : t('Sem conquistas rastreadas')}</span>`;
    const sessionNum = Number(d.sessionNumber || d.sessionsCount) || 0;
    const whenText = fmtSessionStamp(d.startedAt, d.endedAt);
    const capCount = Number(d.capturesCount || 0);
    const capsGalleryHtml = thumbs.length
      ? `<div class="fkc-session-cap-strip">${thumbs.map((u, idx) => `<div class="fkc-session-cap-thumb"><img src="${esc(u)}" alt="${esc(t('Captura {n}', { n: idx + 1 }))}" loading="lazy"></div>`).join('')}</div>`
      : `<span class="fkc-session-stat-sub">${capCount > 0 ? t({ one: '1 registrada', other: '{n} registradas' }, { n: capCount }) : t('Nenhuma nesta sessão')}</span>`;

    const back = window.FORK_MODAL.open({
      className: 'fk-session-modal-backdrop',
      ariaLabel: t('Resumo da sessão'),
      html: `
  <section class="fkc-session-dialog" role="document">
    <header class="fkc-session-hero">
      ${heroUrl ? `<div class="fkc-session-hero-bg" style="background-image:url('${esc(heroUrl)}')" aria-hidden="true"></div>` : ''}
      <div class="fkc-session-head">
        <div class="fkc-session-poster">${posterUrl ? `<img src="${esc(posterUrl)}" alt="${esc(d.title || t('Jogo'))}">` : ICONS.session}</div>
        <div class="fkc-session-meta">
          <div class="fkc-session-kicker">
            ${platLogoSrc ? `<img class="fkc-plat-inline" src="${esc(platLogoSrc)}" alt="">` : ''}
            <span class="fkc-session-eyebrow">${esc(eyebrow)}</span>
          </div>
          <h2 class="fkc-session-title">${esc(d.title || t('Jogo'))}</h2>
          <div class="fkc-session-chips">
            ${sessionNum > 0 ? `<span class="fkc-session-chip">${ICONS.session}<span>${t('Sessão #{n}', { n: sessionNum })}</span></span>` : ''}
            ${whenText ? `<span class="fkc-session-chip"><span>${esc(whenText)}</span></span>` : ''}
            ${d.cloudSync && d.cloudSync.label ? `<span class="fkc-session-chip" data-session-cloud-chip style="${d.cloudSync.status === 'synced' ? 'border-color:rgba(52,211,153,0.45);color:#a7f3d0' : ''}"><span>${esc(d.cloudSync.label)}</span></span>` : ''}
            ${d.saveSynced ? `<span class="fkc-session-save">${ICONS.save}<span>${t('Save sincronizado')}</span></span>` : ''}
          </div>
        </div>
      </div>
    </header>
    <div class="fkc-session-body">
      <div class="fkc-session-stats">
        <div class="fkc-session-stat">
          <span class="fkc-session-stat-lbl">${ICONS.session}<span>${t('Tempo jogado')}</span></span>
          <strong class="fkc-session-stat-val">${esc(d.durationText || '0m')}</strong>
          <span class="fkc-session-stat-sub">${d.totalPlaytimeText ? esc(t('Total acumulado · {total}', { total: d.totalPlaytimeText })) : t('Duração desta jogatina')}</span>
        </div>
        <div class="fkc-session-stat">
          <span class="fkc-session-stat-lbl">${ICONS.achievement}<span>${t('Conquistas')}</span></span>
          <strong class="fkc-session-stat-val${achPct === 100 && achTotal > 0 ? ' is-plat' : ''}">${esc(achMainVal)}</strong>
          ${achSubHtml}
        </div>
        <div class="fkc-session-stat">
          <span class="fkc-session-stat-lbl">${ICONS.capture}<span>${t('Capturas')}</span></span>
          <strong class="fkc-session-stat-val">${esc(d.capturesText || '0')}</strong>
          ${capsGalleryHtml}
        </div>
      </div>
      <footer class="fkc-session-actions">
        ${d.cloudSync && d.cloudSync.status === 'short' && d.gameId && d.startedAt ? `<button type="button" class="fk-btn" data-session-cloud>${t('Enviar para a nuvem')}</button>` : ''}
        ${capCount > 0 ? `<button type="button" class="fk-btn" data-session-caps>${t('Ver capturas')}</button>` : ''}
        ${d.gameId && !d.hideOpenGame ? `<button type="button" class="fk-btn" data-session-game>${t('Ver jogo')}</button>` : ''}
        <button type="button" class="fk-btn primary fkc-session-primary" data-session-ok>${t('Continuar')}</button>
      </footer>
    </div>
  </section>
      `
    });
    const okBtn = back.querySelector('[data-session-ok]');
    if (okBtn) okBtn.addEventListener('click', () => window.FORK_MODAL.close(back));
    const cloudBtn = back.querySelector('[data-session-cloud]');
    if (cloudBtn) {
      cloudBtn.addEventListener('click', async () => {
        const fApi = window.boxshelf && window.boxshelf.fork;
        if (!fApi || typeof fApi.activityIncludeInCloud !== 'function') return;
        cloudBtn.disabled = true;
        cloudBtn.textContent = t('Enviando…');
        try {
          const res = await fApi.activityIncludeInCloud({ gameId: d.gameId, startedAt: d.startedAt, include: true });
          const cs = res && res.cloudSync;
          const chip = back.querySelector('[data-session-cloud-chip]');
          if (chip && cs && cs.label) {
            chip.innerHTML = `<span>${esc(cs.label)}</span>`;
            if (cs.status === 'synced') chip.setAttribute('style', 'border-color:rgba(52,211,153,0.45);color:#a7f3d0');
          }
          cloudBtn.remove();
          if (typeof d.onCloudChanged === 'function') d.onCloudChanged(cs);
        } catch (e) {
          console.warn('[fork:notif] includeInCloud failed:', e && e.message);
          cloudBtn.disabled = false;
          cloudBtn.textContent = t('Enviar para a nuvem');
        }
      });
    }
    const capsBtn = back.querySelector('[data-session-caps]');
    if (capsBtn) {
      capsBtn.addEventListener('click', () => {
        window.FORK_MODAL.closeAll();
        if (window.FORK_HUB && typeof window.FORK_HUB.openTool === 'function') window.FORK_HUB.openTool('captures');
      });
    }
    const gameBtn = back.querySelector('[data-session-game]');
    if (gameBtn) {
      gameBtn.addEventListener('click', () => {
        const gid = d.gameId;
        window.FORK_MODAL.closeAll();
        if (gid && window.FORK_HUB && typeof window.FORK_HUB.openGameById === 'function') window.FORK_HUB.openGameById(gid);
      });
    }
    if (window.FORK_HUB && typeof window.FORK_HUB.ensureInitialFocus === 'function') window.FORK_HUB.ensureInitialFocus(back);
    return true;
  }

  function ensurePopover() {
    if (popEl && popEl.isConnected) return popEl;
    popEl = document.createElement('section');
    popEl.id = 'fkNotifPopover';
    popEl.className = 'fk-notif-pop';
    popEl.hidden = true;
    popEl.setAttribute('aria-label', t('Central de Notificações'));
    document.body.appendChild(popEl);

    document.addEventListener('pointerdown', e => {
      if (!popEl || popEl.hidden) return;
      if (popEl.contains(e.target) || (e.target && e.target.closest && e.target.closest('[data-fk-notif-btn]'))) return;
      close();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && popEl && !popEl.hidden) close();
    });
    return popEl;
  }

  async function renderPopover() {
    const el = ensurePopover();
    const f = api();
    const data = f && f.notificationsList ? await f.notificationsList({ category: activeFilter }) : { items: [], unreadCount: 0, dnd: false, dndInGame: true };
    updateBadges(data);

    const pills = FILTERS().map(fl => `<button type="button" class="fk-notif-pill ${activeFilter === fl.id ? 'sel' : ''}" data-filter="${fl.id}">${esc(fl.label)}</button>`).join('');
    const listHtml = data.items && data.items.length
      ? data.items.map(it => {
          const thumbHtml = it.thumb ? `<img class="fk-notif-thumb" src="${esc(it.thumb)}" alt="" loading="lazy">` : '';
          return `
          <article class="fk-notif-item ${it.read ? '' : 'unread'}" data-nid="${esc(it.id)}">
            <div class="fk-notif-ico">${thumbHtml}${ICONS[it.icon] || ICONS[it.category] || ICONS.bell}</div>
            <div class="fk-notif-copy">
              <strong>${esc(it.title)}</strong>
              ${it.body ? `<span>${esc(it.body)}</span>` : ''}
              <time>${esc(relativeTime(it.createdAt))}</time>
            </div>
            <button type="button" class="fk-notif-dismiss" data-dismiss="${esc(it.id)}" aria-label="${t('Dispensar')}" title="${t('Dispensar')}">×</button>
          </article>
        `;
        }).join('')
      : `<div class="fk-notif-empty">${t('Nenhuma notificação por aqui.')}</div>`;

    el.innerHTML = `
<header class="fk-notif-head">
  <h3 class="fk-notif-title">${t('Notificações')}</h3>
  <div class="fk-notif-head-actions">
    <label class="fk-notif-dnd"><input type="checkbox" data-dnd ${data.dnd ? 'checked' : ''}>${t('Não perturbe')}</label>
    <button type="button" class="fk-notif-link" data-mark-all>${t('Marcar lidas')}</button>
  </div>
</header>
<nav class="fk-notif-filters">${pills}</nav>
<div class="fk-notif-list">${listHtml}</div>
<footer class="fk-notif-foot">
  <label class="fk-notif-dnd"><input type="checkbox" data-dnd-game ${data.dndInGame !== false ? 'checked' : ''}>${t('Silenciar em jogo')}</label>
  <button type="button" class="fk-notif-link" data-clear-all>${t('Limpar tudo')}</button>
</footer>
    `;

    el.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
      activeFilter = b.getAttribute('data-filter') || 'all';
      renderPopover();
    }));
    el.querySelector('[data-dnd]').addEventListener('change', async e => {
      if (f && f.notificationsSetDnd) updateBadges(await f.notificationsSetDnd({ dnd: !!e.target.checked }));
    });
    el.querySelector('[data-dnd-game]').addEventListener('change', async e => {
      if (f && f.notificationsSetDnd) updateBadges(await f.notificationsSetDnd({ dndInGame: !!e.target.checked }));
    });
    el.querySelector('[data-mark-all]').addEventListener('click', async () => {
      if (f && f.notificationsMarkRead) await f.notificationsMarkRead({ all: true });
      renderPopover();
    });
    el.querySelector('[data-clear-all]').addEventListener('click', async () => {
      if (f && f.notificationsDismiss) await f.notificationsDismiss({ all: true });
      renderPopover();
    });
    el.querySelectorAll('[data-dismiss]').forEach(b => b.addEventListener('click', async e => {
      e.stopPropagation();
      const id = b.getAttribute('data-dismiss');
      if (f && f.notificationsDismiss) await f.notificationsDismiss({ id });
      renderPopover();
    }));
    el.querySelectorAll('.fk-notif-item').forEach(row => row.addEventListener('click', async () => {
      const id = row.getAttribute('data-nid');
      const item = (data.items || []).find(x => x.id === id);
      if (f && f.notificationsMarkRead) await f.notificationsMarkRead({ id });
      close();
      if (item && (item.action || item.category === 'session')) runAction(item.action, item);
    }));
  }

  function positionNear(anchor) {
    const el = ensurePopover();
    const rect = anchor ? anchor.getBoundingClientRect() : null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(410, vw - 24);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      el.style.top = '58px';
      el.style.right = '18px';
      el.style.left = 'auto';
      el.style.bottom = 'auto';
      return;
    }
    const inLeftHalf = rect.left < vw / 2;
    if (inLeftHalf) {
      // sino na sidebar: abre à direita dele
      const side = anchor.closest && anchor.closest('.rc-side');
      const baseLeft = side ? side.getBoundingClientRect().right + 12 : rect.right + 12;
      const left = Math.max(12, Math.min(vw - popW - 12, baseLeft));
      el.style.left = `${left}px`;
      el.style.right = 'auto';
      if (rect.bottom > vh * 0.6) {
        el.style.bottom = `${Math.max(12, vh - rect.bottom)}px`;
        el.style.top = 'auto';
      } else {
        el.style.top = `${Math.max(12, Math.min(vh - 220, rect.top))}px`;
        el.style.bottom = 'auto';
      }
    } else {
      const top = Math.max(12, Math.min(vh - 220, rect.bottom + 8));
      const right = Math.max(12, Math.min(vw - popW - 12, vw - rect.right));
      el.style.top = `${top}px`;
      el.style.right = `${right}px`;
      el.style.left = 'auto';
      el.style.bottom = 'auto';
    }
  }

  function open(anchor) {
    const el = ensurePopover();
    positionNear(anchor);
    el.hidden = false;
    renderPopover();
  }

  function close() {
    if (popEl) popEl.hidden = true;
  }

  function toggle(anchor) {
    const el = ensurePopover();
    if (el.hidden) open(anchor);
    else close();
  }

  function mount() {
    if (mounted) return;
    mounted = true;
    for (const b of document.querySelectorAll('[data-fk-notif-btn]')) b.title = b.ariaLabel = t('Notificações'); // sino fixo do index.html
    document.addEventListener('click', e => {
      const btn = e.target && e.target.closest && e.target.closest('[data-fk-notif-btn]');
      if (!btn) return;
      e.preventDefault();
      toggle(btn);
    });
    const f = api();
    if (f && f.onNotificationsChanged) {
      f.onNotificationsChanged(summary => {
        updateBadges(summary);
        if (popEl && !popEl.hidden) renderPopover();
      });
    }
    if (f && f.notificationsSummary) {
      f.notificationsSummary().then(updateBadges).catch(() => {});
    }
  }

  const shortSessionMetaTag = s => {
    const sh = (Number(s && s.durationSec) || 0) < 300 && !s.syncedAt && s.origin !== 'cloud';
    const isShortLocal = sh && !s.includeInCloud;
    const syncTag = (s && (s.origin === 'cloud' || s.syncedAt)) ? ` · ${t('Sincronizada')}` : (sh && s.includeInCloud ? ` · ${t('Na fila da nuvem')}` : (isShortLocal ? ` · ${t('Apenas local (< 5 min)')}` : ''));
    return { isShortLocal, syncTag };
  };
  const wrapShortSessionRow = (rowBtn, i, on) => on ? `<div class="fkp-sess-item">${rowBtn}<button type="button" class="fkp-sess-cloud-btn" data-pcloud="${i}" data-fx data-fx-group="content" data-fx-id="p-sess-cloud-${i}" data-fx-hints="ok:${t('Enviar à nuvem')};back:${t('Início')}">${t('Enviar à nuvem')}</button></div>` : rowBtn;
  const wireShortSessionCloud = (host, list, onUpd, eng) => host && host.querySelectorAll('[data-pcloud]').forEach(btn => btn.addEventListener('click', async () => {
    const idx = Number(btn.getAttribute('data-pcloud')), s = list && list[idx], f = window.boxshelf && window.boxshelf.fork;
    if (!s || !f || !f.activityIncludeInCloud) return;
    btn.disabled = true; btn.textContent = t('Enviando…');
    try {
      await f.activityIncludeInCloud({ gameId: (s.ref && s.ref.game && s.ref.game.id) || s.id, startedAt: s.startedAt, include: true });
      s.includeInCloud = true; if (onUpd) onUpd();
      const r = host.querySelector(`[data-psess="${idx}"]`); if (r && eng && eng.focus) eng.focus(r, 'restore');
    } catch (e) { console.warn('[fork:console-profile] includeInCloud:', e && e.message); btn.disabled = false; btn.textContent = t('Enviar à nuvem'); }
  }));

  return {
    ICONS,
    FILTERS,
    relativeTime,
    bellHtml,
    updateBadges,
    runAction,
    openSessionModal,
    shortSessionMetaTag,
    wrapShortSessionRow,
    wireShortSessionCloud,
    open,
    close,
    toggle,
    mount
  };
})();
