'use strict';
// [FORK] Central de Notificações (Popover Desktop + executor de ações compartilhado).
window.FORK_NOTIFICATIONS = (() => {
  const esc = s => (window.FORK_ESC ? window.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;

  const ICONS = {
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    achievement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>',
    session: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/></svg>',
    capture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5" fill="currentColor"/></svg>',
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>'
  };

  const FILTERS = [
    { id: 'all', label: 'Tudo' },
    { id: 'games', label: 'Jogos' },
    { id: 'achievement', label: 'Conquistas' },
    { id: 'store', label: 'Loja' },
    { id: 'system', label: 'Sistema' }
  ];

  let popEl = null;
  let activeFilter = 'all';
  let mounted = false;
  let lastSummary = { unreadCount: 0, totalCount: 0, dnd: false, dndInGame: true };

  function relativeTime(ts) {
    const diff = Math.max(0, Date.now() - Number(ts || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `há ${h}h`;
    const d = Math.floor(h / 24);
    if (d === 1) return 'ontem';
    return `há ${d} dias`;
  }

  function bellHtml(cls = 'fk-btn fk-notif-btn', withLabel = false) {
    return `<button type="button" class="${esc(cls)}" data-fk-notif-btn aria-label="Notificações" title="Notificações">${ICONS.bell}${withLabel ? '<span>Notificações</span>' : ''}<span class="fk-notif-badge" hidden>0</span></button>`;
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

  function runAction(action) {
    if (!action || typeof action !== 'object') return;
    const hub = window.FORK_HUB;
    if (!hub) return;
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

  function ensurePopover() {
    if (popEl && popEl.isConnected) return popEl;
    popEl = document.createElement('section');
    popEl.id = 'fkNotifPopover';
    popEl.className = 'fk-notif-pop';
    popEl.hidden = true;
    popEl.setAttribute('aria-label', 'Central de Notificações');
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

    const pills = FILTERS.map(fl => `<button type="button" class="fk-notif-pill ${activeFilter === fl.id ? 'sel' : ''}" data-filter="${fl.id}">${esc(fl.label)}</button>`).join('');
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
            <button type="button" class="fk-notif-dismiss" data-dismiss="${esc(it.id)}" aria-label="Dispensar" title="Dispensar">×</button>
          </article>
        `;
        }).join('')
      : '<div class="fk-notif-empty">Nenhuma notificação por aqui.</div>';

    el.innerHTML = `
      <header class="fk-notif-head">
        <h3 class="fk-notif-title">Notificações</h3>
        <div class="fk-notif-head-actions">
          <label class="fk-notif-dnd"><input type="checkbox" data-dnd ${data.dnd ? 'checked' : ''}>Não perturbe</label>
          <button type="button" class="fk-notif-link" data-mark-all>Marcar lidas</button>
        </div>
      </header>
      <nav class="fk-notif-filters">${pills}</nav>
      <div class="fk-notif-list">${listHtml}</div>
      <footer class="fk-notif-foot">
        <label class="fk-notif-dnd"><input type="checkbox" data-dnd-game ${data.dndInGame !== false ? 'checked' : ''}>Silenciar em jogo</label>
        <button type="button" class="fk-notif-link" data-clear-all>Limpar tudo</button>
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
      if (item && item.action) runAction(item.action);
    }));
  }

  function positionNear(anchor) {
    const el = ensurePopover();
    const rect = anchor ? anchor.getBoundingClientRect() : null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      el.style.top = '58px';
      el.style.right = '18px';
      el.style.left = 'auto';
      el.style.bottom = 'auto';
      return;
    }
    const leftSide = rect.left < vw / 2 && rect.bottom > vh * 0.6;
    if (leftSide) {
      el.style.left = `${Math.max(12, rect.right + 10)}px`;
      el.style.bottom = `${Math.max(12, vh - rect.bottom)}px`;
      el.style.top = 'auto';
      el.style.right = 'auto';
    } else {
      el.style.top = `${Math.min(vh - 120, rect.bottom + 8)}px`;
      el.style.right = `${Math.max(12, vw - rect.right)}px`;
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

  return {
    ICONS,
    FILTERS,
    relativeTime,
    bellHtml,
    updateBadges,
    runAction,
    open,
    close,
    toggle,
    mount
  };
})();
