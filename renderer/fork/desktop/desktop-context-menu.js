'use strict';
// [FORK] Menu de contexto (clique direito) e modal "Editar jogo" nos cartões do Modo Desktop.
// Carregado sob demanda no primeiro clique direito (0 KB no boot). Usa FORK_MODAL.open (modal-input-isolation).
(function (root) {
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => (root.FORK_I18N
    ? root.FORK_I18N.t(k, p)
    : (p ? String(k).replace(/\{(\w+)\}/g, (m, x) => (p[x] != null ? p[x] : m)) : k));
  const app = () => root.boxshelf || {};
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const bridge = () => root.BS_FORK_BRIDGE || null;

  const STATUS = [
    ['', () => t('Sem status')],
    ['Not Played', () => t('Não joguei')],
    ['Plan to Play', () => t('Na fila')],
    ['Playing', () => t('Jogando')],
    ['On Hold', () => t('Em espera')],
    ['Played', () => t('Jogado')],
    ['Beaten', () => t('Zerado')],
    ['Completed', () => '100%'],
    ['Abandoned', () => t('Abandonado')]
  ];

  const ICO = {
    play: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    page: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h6"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>',
    folder: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    hide: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M1 1l22 22"/></svg>'
  };

  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('fkd-ctx-css')) return;
    const s = document.createElement('style');
    s.id = 'fkd-ctx-css';
    s.textContent = `
      .fkd-ctx-back { background: transparent !important; backdrop-filter: none !important; align-items: flex-start !important; justify-content: flex-start !important; padding: 0 !important; }
      .fkd-ctx-menu {
        position: fixed; min-width: 224px; max-width: 280px; padding: 6px;
        background: #171920; border: 1px solid rgba(243, 239, 232, 0.14); border-radius: 12px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.62); display: flex; flex-direction: column; gap: 2px;
      }
      .fkd-ctx-title { padding: 6px 10px 7px; font-size: 12px; font-weight: 600; color: rgba(243, 239, 232, 0.58); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-bottom: 1px solid rgba(243, 239, 232, 0.08); margin-bottom: 4px; }
      .fkd-ctx-item {
        appearance: none; border: 0; background: transparent; color: #f3efe8; font: inherit; font-size: 13.5px; font-weight: 500;
        padding: 9px 11px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; gap: 10px; text-align: left;
      }
      .fkd-ctx-item:hover, .fkd-ctx-item:focus-visible { background: rgba(243, 239, 232, 0.11); outline: none; }
      .fkd-ctx-item.is-primary { color: #f3efe8; font-weight: 600; }
      .fkd-ctx-item.is-danger { color: #fca5a5; }
      .fkd-ctx-sep { height: 1px; background: rgba(243, 239, 232, 0.09); margin: 4px 6px; }
      .fkd-edit-dialog { width: min(520px, 92vw); padding: 24px; background: #14161c; border: 1px solid rgba(243, 239, 232, 0.14); border-radius: 16px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72); color: #f3efe8; display: flex; flex-direction: column; gap: 16px; }
      .fkd-edit-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
      .fkd-edit-head h2 { margin: 0; font-size: 18px; font-weight: 600; }
      .fkd-edit-sec { display: flex; flex-direction: column; gap: 7px; }
      .fkd-edit-lbl { font-size: 12px; font-weight: 600; color: rgba(243, 239, 232, 0.68); }
      .fkd-edit-input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(243, 239, 232, 0.16); background: #0d0e12; color: #f3efe8; font: inherit; font-size: 14px; outline: none; }
      .fkd-edit-input:focus { border-color: #f3efe8; }
      .fkd-edit-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .fkd-edit-chip { appearance: none; border: 1px solid rgba(243, 239, 232, 0.14); background: rgba(243, 239, 232, 0.05); color: rgba(243, 239, 232, 0.85); border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }
      .fkd-edit-chip.on { background: #f3efe8; color: #111318; border-color: #f3efe8; font-weight: 600; }
      .fkd-edit-row { display: flex; flex-wrap: wrap; gap: 8px; }
      .fkd-edit-btn { appearance: none; border: 1px solid rgba(243, 239, 232, 0.16); background: rgba(243, 239, 232, 0.07); color: #f3efe8; border-radius: 10px; padding: 9px 14px; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
      .fkd-edit-btn:hover { background: rgba(243, 239, 232, 0.14); }
      .fkd-edit-btn.primary { background: #f3efe8; color: #111318; border-color: #f3efe8; font-weight: 600; }
      .fkd-edit-btn.danger { border-color: rgba(248, 113, 113, 0.35); color: #fecaca; background: rgba(127, 29, 29, 0.25); }
      .fkd-edit-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-top: 8px; border-top: 1px solid rgba(243, 239, 232, 0.09); }
      .fkd-edit-msg { margin: 0; font-size: 12.5px; color: rgba(243, 239, 232, 0.72); }
    `;
    document.head.appendChild(s);
  }

  function isFavOf(game, ctx) {
    const cfg = ctx && ctx.getConfig ? ctx.getConfig() : (bridge() && bridge().getConfig && bridge().getConfig());
    const favs = (cfg && cfg.ui && Array.isArray(cfg.ui.favorites)) ? cfg.ui.favorites : [];
    return !!(game && favs.includes(game.id));
  }

  function statusOf(game, ctx) {
    const cfg = ctx && ctx.getConfig ? ctx.getConfig() : (bridge() && bridge().getConfig && bridge().getConfig());
    return (cfg && cfg.games && game && cfg.games[game.id] && cfg.games[game.id].status) || '';
  }

  function buildItems(game, shelf, opts = {}) {
    const g = game || {};
    const items = [];
    if (g.installed !== false) items.push({ id: 'play', label: t('Jogar'), icon: 'play', primary: true });
    (opts.emus || []).forEach((x, i) => { if (!x.padrao || opts.proprio) items.push({ id: 'emu:' + i, label: root.FORK_EMULADORES.rotulo(x), ico: root.FORK_EMULADORES.icone(x.exe) }); });
    items.push({ id: 'details', label: t('Ver página do jogo'), icon: 'page' });
    items.push({ id: 'favorite', label: opts.isFav ? t('Remover dos favoritos') : t('Adicionar aos favoritos'), icon: 'star' });
    items.push({ sep: true });
    items.push({ id: 'edit', label: t('Editar jogo…'), icon: 'edit' });
    if (g.installed !== false) items.push({ id: 'folder', label: t('Abrir pasta local do jogo'), icon: 'folder' });
    items.push({ sep: true });
    items.push({ id: 'hide', label: t('Esconder da biblioteca'), icon: 'hide', danger: true });
    if (opts.canUninstall) items.push({ id: 'uninstall', label: t('Desinstalar da Steam'), icon: 'trash', danger: true });
    return items;
  }

  function openFolderFor(game, shelf) {
    const f = forkApi();
    if (!f) return Promise.resolve({ ok: false });
    if (f.openGameFolder) {
      return f.openGameFolder({
        id: game && game.id ? String(game.id) : '',
        systemId: shelf && shelf.id ? String(shelf.id) : '',
        file: game && game.file ? String(game.file) : ''
      });
    }
    if (f.localOpenFolder && game && game.id) return f.localOpenFolder(game.id);
    return Promise.resolve({ ok: false });
  }

  // o aviso do Desktop é o da atividade em segundo plano: o da Prateleira não existe neste modo e o erro sumia
  function folderFailed(game, error) {
    const msg = error || t('Pasta local deste jogo não encontrada.');
    if (root.FORK_BG_ACTIVITY && root.FORK_BG_ACTIVITY.toast) root.FORK_BG_ACTIVITY.toast(msg, (game && game.title) || '', { kind: 'err', dedupeMs: 1500 });
    else console.warn('[fork:desktop-menu] abrir pasta:', msg);
  }

  function loadCoverSearchScript() {
    if (root.FORK_DESKTOP_COVER_SEARCH) return Promise.resolve(true);
    return new Promise(resolve => {
      const n = document.createElement('script');
      n.src = 'fork/desktop/desktop-cover-search.js';
      n.onload = () => resolve(true);
      n.onerror = () => resolve(false);
      document.head.appendChild(n);
    });
  }

  function openEditModal({ game, shelf, ctx, onChanged }) {
    if (!root.FORK_MODAL || !game) return null;
    ensureCss();
    let curStatus = statusOf(game, ctx);
    let busy = false;

    const back = root.FORK_MODAL.open({
      className: 'fkd-dialog-back',
      ariaLabel: t('Editar jogo'),
      html: `<form class="fk-modal fkd-edit-dialog" data-ed="form">
        <div class="fkd-edit-head">
          <h2>${t('Editar jogo')}</h2>
          <button type="button" class="fkd-edit-btn" data-ed="close">${t('Fechar')}</button>
        </div>
        <div class="fkd-edit-sec">
          <label class="fkd-edit-lbl" for="fkdEditTitle">${t('Nome do jogo')}</label>
          <input id="fkdEditTitle" type="text" class="fkd-edit-input" data-ed="title" value="${esc(game.title || '')}" maxlength="160" autocomplete="off">
        </div>
        <div class="fkd-edit-sec">
          <span class="fkd-edit-lbl">${t('Status')}</span>
          <div class="fkd-edit-chips">
            ${STATUS.map(([id, lbl]) => `<button type="button" class="fkd-edit-chip${curStatus === id ? ' on' : ''}" data-ed-st="${esc(id)}">${esc(lbl())}</button>`).join('')}
          </div>
        </div>
        <div class="fkd-edit-sec">
          <span class="fkd-edit-lbl">${t('Capa e arquivos')}</span>
          <div class="fkd-edit-row">
            <button type="button" class="fkd-edit-btn" data-ed="cover">${t('Trocar capa…')}</button>
            ${game.installed !== false ? `<button type="button" class="fkd-edit-btn" data-ed="folder">${t('Abrir pasta local')}</button>` : ''}
            <button type="button" class="fkd-edit-btn" data-ed="reset">${t('Restaurar nome original')}</button>
          </div>
        </div>
        <p class="fkd-edit-msg" data-ed="msg" role="status" hidden></p>
        <div class="fkd-edit-foot">
          <button type="button" class="fkd-edit-btn danger" data-ed="hide">${t('Esconder da biblioteca')}</button>
          <div class="fkd-edit-row">
            <button type="button" class="fkd-edit-btn" data-ed="close">${t('Cancelar')}</button>
            <button type="submit" class="fkd-edit-btn primary" data-ed="save">${t('Salvar alterações')}</button>
          </div>
        </div>
      </form>`
    });

    const titleInp = back.querySelector('[data-ed="title"]');
    const msgEl = back.querySelector('[data-ed="msg"]');
    const showMsg = txt => { if (msgEl) { msgEl.textContent = txt; msgEl.hidden = !txt; } };

    back.querySelectorAll('[data-ed="close"]').forEach(b => b.addEventListener('click', () => back._fkClose()));

    back.querySelectorAll('[data-ed-st]').forEach(b => {
      b.addEventListener('click', () => {
        curStatus = b.getAttribute('data-ed-st') || '';
        back.querySelectorAll('[data-ed-st]').forEach(x => x.classList.toggle('on', x === b));
      });
    });

    const folderBtn = back.querySelector('[data-ed="folder"]');
    if (folderBtn) {
      folderBtn.addEventListener('click', async () => {
        const res = await openFolderFor(game, shelf).catch(e => ({ ok: false, error: e && e.message }));
        if (!res || !res.ok) showMsg((res && res.error) || t('Pasta local deste jogo não encontrada.'));
      });
    }

    const coverBtn = back.querySelector('[data-ed="cover"]');
    if (coverBtn) {
      coverBtn.addEventListener('click', async () => {
        const ok = await loadCoverSearchScript();
        if (ok && root.FORK_DESKTOP_COVER_SEARCH && root.FORK_DESKTOP_COVER_SEARCH.open) {
          back._fkClose();
          root.FORK_DESKTOP_COVER_SEARCH.open({
            st: { game, shelf, ctx },
            esc,
            forkApi,
            scheduleDraw: () => { if (onChanged) onChanged(); }
          });
        } else {
          showMsg(t('Abra a página do jogo para trocar a capa.'));
        }
      });
    }

    const resetBtn = back.querySelector('[data-ed="reset"]');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (titleInp) { titleInp.value = ''; titleInp.focus(); }
        showMsg(t('Salve com o nome vazio para restaurar o nome original.'));
      });
    }

    const hideBtn = back.querySelector('[data-ed="hide"]');
    if (hideBtn) {
      hideBtn.addEventListener('click', () => {
        const b = bridge();
        if (b && b.setHidden) b.setHidden(game.id, true);
        back._fkClose();
        if (onChanged) onChanged();
      });
    }

    back.querySelector('[data-ed="form"]').addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      const newTitle = String((titleInp && titleInp.value) || '').replace(/\s+/g, ' ').trim();
      const origTitle = String(game.title || '').trim();
      try {
        if (newTitle !== origTitle && app().renameGame) {
          const ref = game.kind === 'rom' ? { systemId: shelf && shelf.id, file: game.file } : { id: game.id };
          await app().renameGame({ ...ref, title: newTitle });
          game.title = newTitle || game.fileTitle || game.title;
        }
        const cfg = ctx && ctx.getConfig ? ctx.getConfig() : (bridge() && bridge().getConfig && bridge().getConfig());
        if (cfg) {
          cfg.games = cfg.games || {};
          cfg.games[game.id] = Object.assign({}, cfg.games[game.id], { status: curStatus });
        }
        if (app().gameStatus) await app().gameStatus(game.id, curStatus);
        back._fkClose();
        const b = bridge();
        if (b && b.rescanLibrary) b.rescanLibrary().catch(err => console.warn('[fork:desktop-ctx] rescan:', err && err.message));
        if (onChanged) onChanged();
      } catch (err) {
        busy = false;
        showMsg(t('Não foi possível salvar: {erro}', { erro: (err && err.message) || t('erro') }));
      }
    });

    setTimeout(() => { if (back.isConnected && titleInp) { titleInp.focus(); titleInp.select(); } }, 0);
    return back;
  }

  function open({ game, shelf, ctx, x = 200, y = 200, onChanged } = {}) {
    if (!root.FORK_MODAL || !game) return null;
    ensureCss();
    const isFav = isFavOf(game, ctx);
    const emus = root.FORK_EMULADORES && ctx && ctx.getConfig ? root.FORK_EMULADORES.escolhas(ctx.getConfig(), game, shelf) : [];
    const proprio = !!(emus.length && ((ctx.getConfig().games || {})[game.id] || {}).emulator); // o jogo tem o emulador dele: o padrão também vira opção
    const items = buildItems(game, shelf, { isFav, emus, proprio, canUninstall: !!(root.FORK_STEAM_UNINSTALL && root.FORK_STEAM_UNINSTALL.can(game)) });
    const html = `<div class="fk-modal fkd-ctx-menu" role="menu" aria-label="${esc(game.title || t('Opções do jogo'))}" style="left:${Math.round(x)}px;top:${Math.round(y)}px">
      <div class="fkd-ctx-title">${esc(game.title || '')}</div>
      ${items.map(it => it.sep
        ? '<div class="fkd-ctx-sep" role="separator"></div>'
        : `<button type="button" role="menuitem" class="fkd-ctx-item${it.primary ? ' is-primary' : ''}${it.danger ? ' is-danger' : ''}" data-ctx-act="${esc(it.id)}">${it.ico || ICO[it.icon] || ''}<span>${esc(it.label)}</span></button>`
      ).join('')}
    </div>`;

    const back = root.FORK_MODAL.open({
      className: 'fkd-ctx-back',
      ariaLabel: t('Menu do jogo'),
      html
    });

    const menu = back.querySelector('.fkd-ctx-menu');
    if (menu && typeof window !== 'undefined') {
      const mw = menu.offsetWidth || 240;
      const mh = menu.offsetHeight || 260;
      const left = Math.max(12, Math.min(x, window.innerWidth - mw - 12));
      const top = Math.max(12, Math.min(y, window.innerHeight - mh - 12));
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
    }

    back.addEventListener('contextmenu', ev => { ev.preventDefault(); back._fkClose(); });

    back.querySelectorAll('[data-ctx-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-ctx-act');
        back._fkClose();
        if (act.startsWith('emu:')) { if (ctx && ctx.launchGame) ctx.launchGame(game, shelf, false, emus[+act.slice(4)]); } else if (act === 'play') {
          if (ctx && ctx.launchGame) ctx.launchGame(game, shelf);
          else if (bridge() && bridge().launchGame) bridge().launchGame(game, shelf);
        } else if (act === 'details') {
          if (ctx && ctx.openDetails) ctx.openDetails(game, shelf);
          else if (bridge() && bridge().openDetails) bridge().openDetails(game, shelf);
        } else if (act === 'favorite') {
          if (ctx && ctx.toggleFavorite) ctx.toggleFavorite(game.id);
          else if (bridge() && bridge().toggleFavorite) bridge().toggleFavorite(game.id);
          if (onChanged) onChanged();
        } else if (act === 'edit') {
          openEditModal({ game, shelf, ctx, onChanged });
        } else if (act === 'folder') {
          const res = await openFolderFor(game, shelf).catch(err => ({ ok: false, error: err && err.message }));
          if (!res || !res.ok) folderFailed(game, res && res.error);
        } else if (act === 'uninstall') {
          root.FORK_STEAM_UNINSTALL.open(game);
        } else if (act === 'hide') {
          if (bridge() && bridge().setHidden) bridge().setHidden(game.id, true);
          if (onChanged) onChanged();
        }
      });
    });

    return back;
  }

  const api = { open, openEditModal, buildItems };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_DESKTOP_CTX_MENU = api;
})(typeof window !== 'undefined' ? window : globalThis);
