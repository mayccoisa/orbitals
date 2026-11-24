'use strict';
// [FORK] Gaveta lateral de Notificações do tema Console.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via camada do focus-engine.
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const notif = () => root.FORK_NOTIFICATIONS || null;

  const FILTERS = [
    { id: 'all', label: 'Todas' },
    { id: 'games', label: 'Jogos' },
    { id: 'system', label: 'Sistema' }
  ];

  let drawerEl = null;
  let activeEngine = null;
  let activeFilter = 'all';
  let currentItems = [];

  function isOpen() {
    return !!(drawerEl && !drawerEl.hidden && drawerEl.isConnected);
  }

  function close() {
    if (!drawerEl) return;
    drawerEl.hidden = true;
    drawerEl.innerHTML = '';
    if (activeEngine) activeEngine.popLayer('notifications');
  }

  async function render() {
    if (!drawerEl || drawerEl.hidden) return;
    const f = api();
    const n = notif();
    const data = f && f.notificationsList ? await f.notificationsList({ category: activeFilter }) : { items: [], unreadCount: 0, dnd: false, dndInGame: true };
    currentItems = data.items || [];
    if (n) n.updateBadges(data);

    const pills = FILTERS.map(fl => `<button type="button" class="fkc-tab ${activeFilter === fl.id ? 'sel' : ''}" data-cfilter="${fl.id}" data-fx data-fx-group="notif-filters" data-fx-id="nf-${fl.id}" data-fx-hints="ok:Filtrar;ltrt:Trocar filtro">${esc(fl.label)}</button>`).join('');
    const listHtml = currentItems.length
      ? currentItems.map(it => `
          <button type="button" class="fkc-notif-card ${it.read ? '' : 'unread'}" data-cnid="${esc(it.id)}" data-fx data-fx-group="notif-list" data-fx-id="nc-${esc(it.id)}" data-fx-hints="ok:Abrir;x:Dispensar;y:Marcar lidas;b:Fechar">
            <span class="fkc-notif-ico">${it.thumb ? `<img class="fkc-notif-thumb" src="${esc(it.thumb)}" alt="" loading="lazy">` : ''}${(n && n.ICONS && (n.ICONS[it.icon] || n.ICONS[it.category])) || ''}</span>
            <span class="fkc-notif-copy">
              <strong>${esc(it.title)}</strong>
              ${it.body ? `<span>${esc(it.body)}</span>` : ''}
              <small>${esc(n ? n.relativeTime(it.createdAt) : '')}</small>
            </span>
          </button>
        `).join('')
      : '<p class="fkc-notif-empty">Nenhuma notificação por aqui.</p>';

    drawerEl.innerHTML = `
      <div class="fkc-notif-backdrop" data-close-notif></div>
      <aside class="fkc-notif-panel" role="dialog" aria-label="Notificações">
        <header class="fkc-notif-head">
          <h2>Notificações</h2>
          <button type="button" class="fkc-btn fkc-notif-dnd ${data.dnd ? 'sel' : ''}" data-cdnd data-fx data-fx-group="notif-head" data-fx-id="n-dnd" data-fx-hints="ok:Alternar Não perturbe">
            ${data.dnd ? 'Não perturbe: Ativo' : 'Não perturbe'}
          </button>
        </header>
        <div class="fkc-notif-filters">
          <span class="fkc-g fkc-g-trig">LT</span>
          ${pills}
          <span class="fkc-g fkc-g-trig">RT</span>
        </div>
        <div class="fkc-notif-list">${listHtml}</div>
      </aside>
    `;

    drawerEl.querySelector('[data-close-notif]').addEventListener('click', close);
    drawerEl.querySelector('[data-cdnd]').addEventListener('click', async () => {
      if (f && f.notificationsSetDnd) await f.notificationsSetDnd({ dnd: !data.dnd });
      render();
    });
    drawerEl.querySelectorAll('[data-cfilter]').forEach(b => b.addEventListener('click', () => {
      activeFilter = b.getAttribute('data-cfilter') || 'all';
      render();
    }));
    drawerEl.querySelectorAll('[data-cnid]').forEach(card => card.addEventListener('click', async () => {
      const id = card.getAttribute('data-cnid');
      const item = currentItems.find(x => x.id === id);
      if (f && f.notificationsMarkRead) await f.notificationsMarkRead({ id });
      close();
      if (item && item.action && n) n.runAction(item.action);
    }));

    if (activeEngine) {
      activeEngine.refresh();
      const first = drawerEl.querySelector('[data-cnid]') || drawerEl.querySelector('[data-cdnd]');
      if (first) activeEngine.focus(first, 'restore');
    }
  }

  function open(rootEl, engine) {
    if (!rootEl || !engine) return;
    activeEngine = engine;
    const shell = rootEl.querySelector('.fkc') || rootEl;
    if (!drawerEl || !drawerEl.isConnected) {
      drawerEl = document.createElement('div');
      drawerEl.className = 'fkc-notif-layer';
      drawerEl.hidden = true;
      shell.appendChild(drawerEl);
    }
    drawerEl.hidden = false;
    engine.pushLayer({
      id: 'notifications',
      el: drawerEl,
      onAction: async (act, focused) => {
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
          if (f && f.notificationsMarkRead) await f.notificationsMarkRead({ all: true });
          render();
          return true;
        }
        if (act === 'x' && focused && focused.hasAttribute('data-cnid')) {
          const id = focused.getAttribute('data-cnid');
          if (f && f.notificationsDismiss) await f.notificationsDismiss({ id });
          render();
          return true;
        }
        return false;
      }
    });
    render();
  }

  root.FORK_CONSOLE_NOTIFICATIONS = { open, close, isOpen };
})(window);
