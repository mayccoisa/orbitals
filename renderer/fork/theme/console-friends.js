// [FORK] Amigos da Steam no Console (fatia A): ícone no topo com o número de online e painel
// lateral direito só para ver. Os dados vêm do main (main/fork/steam-friends.js) por IPC.
(function (root) {
  'use strict';
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js

  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const SVG = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
  const ICON = {
    steam: SVG('<circle cx="12" cy="12" r="10"/><circle cx="15.5" cy="9.5" r="2.5"/><path d="M2.5 14.5 8 17"/><circle cx="9" cy="16" r="2"/>'),
    key: SVG('<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>'),
    chev: SVG('<path d="m9 18 6-6-6-6"/>'),
    down: SVG('<path d="m6 9 6 6 6-6"/>')
  };
  const STATUS_LABEL = { online: 'Online', ocupado: t('Ocupado'), ausente: t('Ausente'), offline: 'Offline' };
  const GRADS = 8;

  let state = { status: 'carregando', friends: [], online: 0, total: 0 };
  let layerEl = null;
  let activeEngine = null;
  let openerEl = null;
  let showOffline = false;
  let subscribed = false;
  let testLock = false;
  const fromMain = next => { if (!testLock) setState(next); };

  function subscribe() {
    if (subscribed) return;
    const f = api();
    if (!f) return;
    subscribed = true;
    if (f.onSteamFriendsChanged) f.onSteamFriendsChanged(fromMain);
    if (f.steamFriendsState) f.steamFriendsState({}).then(fromMain).catch(() => {});
  }

  function setState(next) {
    if (!next || typeof next !== 'object') return;
    state = next;
    syncCount();
    if (isOpen()) render(true);
  }

  // Número de online ao lado do ícone, sem selo. Sem chave (ou sem ninguém online), só o ícone.
  function syncCount() {
    subscribe();
    const n = state.status === 'ok' ? Number(state.online) || 0 : 0;
    document.querySelectorAll('[data-fk-friends-count]').forEach(el => {
      el.textContent = n ? String(n) : '';
      el.hidden = !n;
      const btn = el.closest('[data-tool="friends"]');
      if (btn) {
        btn.classList.toggle('has-count', !!n);
        btn.setAttribute('aria-label', n ? t('Amigos, {n} online', { n }) : t('Amigos'));
      }
    });
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  function gradOf(id) {
    let h = 0;
    for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return (h % GRADS) + 1;
  }

  function avatarHtml(f) {
    const ini = `<span class="fkf-av fkf-g${gradOf(f.steamid)}" aria-hidden="true">${esc(initials(f.nome))}</span>`;
    if (!f.avatar) return ini;
    return `<span class="fkf-av fkf-g${gradOf(f.steamid)}" aria-hidden="true"><img src="${esc(f.avatar)}" alt="" loading="lazy" onerror="this.remove()">${esc(initials(f.nome))}</span>`;
  }

  function statusHtml(f) {
    if (f.estado === 'jogando') {
      const game = f.jogo && f.jogo.nome ? ` · <span class="fkf-game">${esc(f.jogo.nome)}</span>` : '';
      return `<span class="fkf-play">${t('Jogando')}</span>${game}`;
    }
    const cls = f.estado === 'online' || f.estado === 'ocupado' ? 'fkf-on' : '';
    return `<span class="${cls}">${esc(STATUS_LABEL[f.estado] || 'Online')}</span>`;
  }

  function rowHtml(f) {
    const cover = f.estado === 'jogando' && f.jogo && f.jogo.capa
      ? `<img class="fkf-cover" src="${esc(f.jogo.capa)}" alt="" loading="lazy" onerror="this.remove()">`
      : '';
    const label = `${f.nome}, ${f.estado === 'jogando' ? t('jogando {game}', { game: (f.jogo && f.jogo.nome) || '' }) : (STATUS_LABEL[f.estado] || '')}`;
    return `<div class="fkf-row fkf-${f.estado}" role="listitem" tabindex="-1" aria-label="${esc(label)}" data-fkf-row="${esc(f.steamid)}" data-fx data-fx-group="friends-list" data-fx-id="fr-${esc(f.steamid)}">
      ${avatarHtml(f)}
      <span class="fkf-tx"><span class="fkf-nm">${esc(f.nome)}</span><span class="fkf-st">${statusHtml(f)}</span></span>
      ${cover}
    </div>`;
  }

  function groupHtml(title, list) {
    if (!list.length) return '';
    return `<div class="fkf-grp"><span>${esc(title)}</span><span class="fkf-c">${list.length}</span></div><div role="list">${list.map(rowHtml).join('')}</div>`;
  }

  function bodyHtml() {
    if (state.status === 'sem-chave') {
      return `<button type="button" class="fkf-keycard" data-fkf-key data-fx data-fx-default data-fx-group="friends-list" data-fx-id="fr-key" data-fx-hints="ok:${esc(t('Informar a chave'))}">
        <span class="fkf-keycard-ico">${ICON.key}</span><span class="fkf-keycard-tx">${t('Falta a chave da Web API da Steam')}</span><span class="fkf-keycard-chev">${ICON.chev}</span>
      </button>`;
    }
    // [FORK] amigos pela conta: perfil privado na Steam esconde a lista até para o dono
    if (state.status === 'privado' && !(state.friends || []).length) {
      return `<div class="fkf-note" role="status">${t('Sua lista de amigos está privada na Steam. Deixe Amigos como Público nas configurações de privacidade do perfil.')}</div>`;
    }
    const all = state.friends || [];
    const playing = all.filter(f => f.estado === 'jogando');
    const online = all.filter(f => f.estado !== 'jogando' && f.estado !== 'offline');
    const offline = all.filter(f => f.estado === 'offline');
    let html = groupHtml(t('Jogando'), playing) + groupHtml(t('Online e ausente'), online);
    if (offline.length) {
      html += `<button type="button" class="fkf-fold ${showOffline ? 'open' : ''}" aria-expanded="${showOffline}" data-fkf-fold data-fx data-fx-group="friends-list" data-fx-id="fr-fold" data-fx-hints="ok:${esc(showOffline ? t('Ocultar offline') : t('Mostrar offline'))}">
        <span class="fkf-fold-ico">${ICON.down}</span>Offline<span class="fkf-c">${offline.length}</span>
      </button>`;
      if (showOffline) html += `<div role="list" class="fkf-offline">${offline.map(rowHtml).join('')}</div>`;
    }
    return html;
  }

  function subtitle() {
    if (state.status === 'ok') return t('{n} online na Steam', { n: Number(state.online) || 0 });
    return 'Steam';
  }

  function render(keepFocus) {
    if (!layerEl || layerEl.hidden) return;
    const eng = activeEngine;
    const prevId = keepFocus && eng && eng.focused && eng.focused() ? eng.focused().getAttribute('data-fx-id') : '';
    const body = layerEl.querySelector('.fkf-body');
    const scroll = body ? body.scrollTop : 0;
    layerEl.innerHTML = `
      <div class="fkf-backdrop" data-fkf-close></div>
      <aside class="fkf-panel" role="dialog" aria-label="${t('Amigos')}">
        <header class="fkf-head">
          <h2>${t('Amigos')}</h2>
          <p>${ICON.steam}<span>${esc(subtitle())}</span></p>
        </header>
        <div class="fkf-body">${bodyHtml()}</div>
      </aside>`;
    // Sem chave não há lista para rolar: o rodapé fica só com A e B.
    layerEl.setAttribute('data-fx-hints', state.status === 'sem-chave' ? 'back:' + t('Fechar') : 'ud:' + t('Rolar') + ';back:' + t('Fechar'));
    const nb = layerEl.querySelector('.fkf-body');
    if (nb) nb.scrollTop = scroll;
    layerEl.querySelector('[data-fkf-close]').addEventListener('click', close);
    const key = layerEl.querySelector('[data-fkf-key]');
    if (key) key.addEventListener('click', openAccountSettings);
    const fold = layerEl.querySelector('[data-fkf-fold]');
    if (fold) fold.addEventListener('click', toggleOffline);
    if (eng) {
      const target = (prevId && layerEl.querySelector(`[data-fx-id="${prevId}"]`)) || layerEl.querySelector('[data-fx-default]') || layerEl.querySelector('[data-fx]');
      if (target) eng.focus(target, 'restore');
    }
  }

  function toggleOffline() {
    showOffline = !showOffline;
    render(true);
  }

  function openAccountSettings() {
    close();
    // A chave da Web API se digita em Biblioteca → Downloads Steam → Configurações (steam-downloads-ui.js, campo fkdlApiKey).
    if (root.FORK_MODAL && root.FORK_MODAL.closeAll) root.FORK_MODAL.closeAll();
    if (root.FORK_CONSOLE && root.FORK_CONSOLE.openDownloads) root.FORK_CONSOLE.openDownloads({ tab: 'config' });
    else if (root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.openPage) root.FORK_STEAM_DOWNLOADS.openPage({ tab: 'config' });
    else if (root.FORK_HUB && root.FORK_HUB.openSettings) root.FORK_HUB.openSettings({ page: 'achievements', forceUpstream: true });
    else if (root.FORK_CONSOLE_SETTINGS && root.FORK_CONSOLE_SETTINGS.open) root.FORK_CONSOLE_SETTINGS.open({ category: 'cloud' });
  }

  function onAction(act) {
    if (act === 'back') { close(); return true; }
    return false;
  }

  function isOpen() {
    return !!(layerEl && !layerEl.hidden && layerEl.isConnected);
  }

  function open(rootEl, engine) {
    if (!rootEl || !engine) return;
    if (isOpen()) { close(); return; }
    subscribe();
    activeEngine = engine;
    openerEl = engine.focused ? engine.focused() : null;
    showOffline = false;
    const shell = rootEl.querySelector('.fkc') || rootEl;
    if (!layerEl || !layerEl.isConnected) {
      layerEl = document.createElement('div');
      layerEl.className = 'fkf-layer';
      layerEl.setAttribute('data-fx-hints', 'ud:' + t('Rolar') + ';back:' + t('Fechar'));
      layerEl.setAttribute('data-fx-hints-order', 'ok,ud,back');
      shell.appendChild(layerEl);
    }
    layerEl.hidden = false;
    engine.pushLayer(layerEl, onAction, 'friends');
    render(false);
    const f = api();
    if (f && f.steamFriendsState) f.steamFriendsState({}).then(fromMain).catch(() => {});
  }

  function close() {
    if (!layerEl) return;
    const el = layerEl;
    const scope = el.parentElement;
    const prev = openerEl;
    openerEl = null;
    el.hidden = true;
    el.innerHTML = '';
    if (activeEngine) {
      activeEngine.popLayer(el);
      // Fatia B: ao fechar, o foco volta ao ícone de amigos do topo (o abridor só se o ícone sumiu).
      const icon = (scope && scope.querySelector('[data-tool="friends"]')) || document.querySelector('[data-tool="friends"]');
      const target = icon || ((prev && prev.isConnected) ? prev : null);
      if (target) activeEngine.focus(target, 'restore');
    }
  }

  // Só para teste e verificação visual: injeta um estado sem passar pelo main.
  function _setStateForTest(next) { testLock = !!next; if (next) setState(next); }

  // Fatia B: "Ver todos os amigos" no Guia pede ao main para abrir o painel aqui.
  function openFromGuide() {
    if (root.FORK_CONSOLE && root.FORK_CONSOLE.openFriends) root.FORK_CONSOLE.openFriends();
  }
  try { const f = api(); if (f && f.onOpenFriendsPanel) f.onOpenFriendsPanel(openFromGuide); } catch { /* sem preload */ }

  root.FORK_CONSOLE_FRIENDS = { open, close, isOpen, syncCount, _setStateForTest };
  subscribe();
})(window);
