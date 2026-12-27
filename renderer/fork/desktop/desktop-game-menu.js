'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 4 do PAGINA-JOGO-DESKTOP-PLAN): menu "…" próprio com as ações que a
// modal antiga tinha (D7): status, renomear, trocar capa, abrir pasta (jogo local), abrir o emulador e Art Studio.
// Nenhuma ação nova e nenhum IPC novo. O menu e a janela de renomear são camadas do FORK_MODAL (modal-input-isolation):
// fecham por _fkClose, B fecha só a de cima, e o menu fecha antes de chamar o upstream (Configurações).
(function (root) {
  // t() do núcleo; no node (testes) cai no texto pt com os parâmetros resolvidos
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : (p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k);
  const STATUS = [['', () => t('Sem status')], ['Not Played', () => t('Não joguei')], ['Plan to Play', () => t('Na fila')], ['Playing', () => t('Jogando')], ['On Hold', () => t('Em espera')], ['Played', () => t('Jogado')], ['Beaten', () => t('Zerado')], ['Completed', () => '100%'], ['Abandoned', () => t('Abandonado')]];
  const app = () => root.boxshelf || {};
  const bridge = () => root.BS_FORK_BRIDGE || null;

  // Ações que valem para este jogo (pura: recebe o que a página sabe do jogo e das pontes).
  function actionsFor(game, shelf, has) {
    const g = game || {};
    const out = [{ id: 'rename', label: t('Renomear jogo') }, { id: 'cover', label: t('Trocar capa') }];
    if (g.source === 'web') {
      if (has.web) out.push({ id: 'web-url', label: t('Trocar endereço') });
      if (has.hide) out.push({ id: 'web-hide', label: has.isHidden ? t('Exibir na biblioteca') : t('Esconder da biblioteca') });
      if (has.web) out.push({ id: 'web-remove', label: t('Remover da Biblioteca') });
    }
    else if (g.installed !== false && (has.openGameFolder || (String(g.source || '') === 'local' && has.localOpenFolder))) {
      out.push({ id: 'folder', label: t('Abrir pasta do jogo') });
    }
    if (String(g.source || '') === 'local') {
      if (has.localPickUpdater) out.push({ id: 'pick-updater', label: g.hasUpdater ? t('Trocar arquivo de atualização') : t('Selecionar arquivo de atualização') });
      if (g.hasUpdater && has.localClearUpdater) out.push({ id: 'clear-updater', label: t('Remover arquivo de atualização') });
      if (has.localSetPlatform) {
        const isFan = g.platform === 'fangames' || (shelf && shelf.id === 'fangames');
        out.push({ id: 'toggle-fangame', label: isFan ? t('Mover para Jogos Locais') : t('Mover para Fan Games') });
      }
    }
    if (g.kind === 'rom' && shelf && shelf.hasEmulator && has.launchEmulator) out.push({ id: 'emu', label: shelf.emulatorName ? t('Abrir {emulador}', { emulador: shelf.emulatorName }) : t('Abrir emulador') });
    if (g.kind === 'rom' && g.file && has.artStudio) out.push({ id: 'studio', label: 'Art Studio' });
    if (has.recomp) out.push({ id: 'recomp-now', label: has.recomp.now.title }, { id: 'recomp-auto', label: `${has.recomp.auto.title}: ${has.recomp.auto.sub}` });
    if (has.uninstall) out.push({ id: 'uninstall', label: t('Desinstalar da Steam') });
    return out;
  }
  const unst = () => root.FORK_STEAM_UNINSTALL || null;

  function open(h, anchor) {
    const { st, esc } = h;
    if (!root.FORK_MODAL || !st) return;
    const fork = h.forkApi() || {};
    const acts = actionsFor(st.game, st.shelf, {
      openGameFolder: !!fork.openGameFolder, localOpenFolder: !!fork.localOpenFolder,
      localPickUpdater: !!fork.localPickUpdater, localClearUpdater: !!fork.localClearUpdater, localSetPlatform: !!fork.localSetPlatform,
      web: !!root.FORK_WEB_GAMES,
      hide: !!(bridge() && bridge().setHidden),
      isHidden: !!(st.ctx && st.ctx.getConfig && Array.isArray((st.ctx.getConfig().ui || {}).hidden) && st.ctx.getConfig().ui.hidden.includes(st.game.id)),
      launchEmulator: !!app().launchEmulator, artStudio: !!app().artStudio,
      recomp: root.FORK_RECOMP && root.FORK_RECOMP.menu ? root.FORK_RECOMP.menu(st.game) : null,
      uninstall: !!(unst() && unst().can(st.game))
    });
    const r = anchor ? anchor.getBoundingClientRect() : { right: innerWidth - 32, bottom: 120 };
    const back = root.FORK_MODAL.open({
      className: 'fkd-menu-back',
      ariaLabel: t('Mais opções do jogo'),
      html: `<div class="fk-modal fkd-menu" role="menu" style="top:${Math.round(r.bottom + 8)}px;right:${Math.max(16, Math.round(innerWidth - r.right))}px">
        <div class="fkd-menu-sec">${t('Status')}</div>
        ${STATUS.map(([id, label]) => `<button type="button" role="menuitemradio" class="fkd-menu-item ${st.status === id ? 'on' : ''}" aria-checked="${st.status === id}" data-st="${id}">${esc(label())}</button>`).join('')}
        <div class="fkd-menu-line" role="separator"></div>
        ${acts.map(a => `<button type="button" role="menuitem" class="fkd-menu-item" data-act="${a.id}">${esc(a.label)}</button>`).join('')}
      </div>`
    });
    // sem espaço embaixo do "…" (página rolada), o menu sobe para caber na janela
    const menu = back.querySelector('.fkd-menu');
    if (menu) {
      const mh = menu.offsetHeight;
      const below = r.bottom + 8;
      const top = below + mh + 16 <= innerHeight ? below : Math.max(16, Math.min(innerHeight - mh - 16, r.top - mh - 8));
      menu.style.top = `${Math.round(top)}px`;
    }
    back.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { back._fkClose(); setStatus(h, b.dataset.st); }));
    back.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => { back._fkClose(); run(h, b.dataset.act); }));
  }

  async function setStatus(h, id) {
    const { st } = h;
    st.status = id;
    const cfg = st.ctx && st.ctx.getConfig ? st.ctx.getConfig() : null;
    if (cfg) { cfg.games = cfg.games || {}; cfg.games[st.game.id] = Object.assign({}, cfg.games[st.game.id], { status: id }); }
    h.scheduleDraw();
    if (app().gameStatus) {
      try { await app().gameStatus(st.game.id, id); } catch (e) { console.warn('[fork:desktop-menu] status:', e && e.message); }
    }
  }

  // Busca de capa na web (desktop-cover-search.js): carrega na primeira vez que alguém pede, nada na abertura.
  const COVER_SRC = 'fork/desktop/desktop-cover-search.js';
  let coverLoad = null;
  function loadCoverSearch() {
    if (root.FORK_DESKTOP_COVER_SEARCH) return Promise.resolve(true);
    if (!coverLoad) coverLoad = new Promise(resolve => {
      const n = root.document.createElement('script');
      n.src = COVER_SRC;
      n.onload = () => resolve(true);
      n.onerror = () => { coverLoad = null; resolve(false); };
      root.document.head.appendChild(n);
    });
    return coverLoad;
  }
  async function openCoverSearch(h) {
    const ok = await loadCoverSearch();
    const cs = root.FORK_DESKTOP_COVER_SEARCH;
    if (ok && cs && cs.open) return cs.open(h);
    console.warn('[fork:desktop-menu] busca de capa não carregou; segue o seletor de arquivo');
    const tabs = root.FORK_DESKTOP_GAME_TABS;
    return tabs && tabs.chooseCoverFile ? tabs.chooseCoverFile(h) : null;
  }

  function run(h, act) {
    const { st } = h;
    const fork = h.forkApi() || {};
    if (act === 'rename') return openRename(h);
    if (act === 'cover') return openCoverSearch(h);
    if (act === 'web-url') return root.FORK_WEB_GAMES.editUrl(st.game);
    if (act === 'web-hide') {
      const b = bridge();
      const hidden = !!(st.ctx && st.ctx.getConfig && Array.isArray((st.ctx.getConfig().ui || {}).hidden) && st.ctx.getConfig().ui.hidden.includes(st.game.id));
      if (b && b.setHidden) b.setHidden(st.game.id, !hidden);
      if (!hidden && h.close) h.close();
      return;
    }
    if (act === 'web-remove') return root.FORK_WEB_GAMES.remove(st.game).then(r => { if (r && r.ok && h.close) h.close(); });
    if (act === 'uninstall') return unst() && unst().open(st.game);
    if (act === 'folder') {
      const req = fork.openGameFolder ? fork.openGameFolder({ id: st.game.id, systemId: st.shelf && st.shelf.id, file: st.game.file }) : fork.localOpenFolder && fork.localOpenFolder(st.game.id);
      return Promise.resolve(req).catch(e => ({ ok: false, error: e && e.message })).then(res => {
        if (res && res.ok) return;
        const msg = (res && res.error) || t('Pasta local deste jogo não encontrada.');
        if (root.FORK_BG_ACTIVITY && root.FORK_BG_ACTIVITY.toast) root.FORK_BG_ACTIVITY.toast(msg, st.game.title || '', { kind: 'err', dedupeMs: 1500 });
        else console.warn('[fork:desktop-menu] abrir pasta:', msg);
      });
    }
    if (act === 'recomp-now' || act === 'recomp-auto') {
      return root.FORK_RECOMP.menuRun(st.game, act).then(msg => { if (root.FORK_BG_ACTIVITY && root.FORK_BG_ACTIVITY.toast) root.FORK_BG_ACTIVITY.toast(msg, st.game.title || '', { dedupeMs: 1500 }); });
    }
    if (act === 'pick-updater' && fork.localPickUpdater) {
      return fork.localPickUpdater(st.game.id).then(r => {
        if (r && r.ok) { st.game.hasUpdater = true; st.game.updaterName = String(r.updaterPath || '').split(/[\\/]/).pop() || ''; h.scheduleDraw(); }
      }).catch(e => console.warn('[fork:desktop-menu] pick-updater:', e && e.message));
    }
    if (act === 'clear-updater' && fork.localClearUpdater) {
      return fork.localClearUpdater(st.game.id).then(r => {
        if (r && r.ok) { st.game.hasUpdater = false; st.game.updaterName = ''; h.scheduleDraw(); }
      }).catch(e => console.warn('[fork:desktop-menu] clear-updater:', e && e.message));
    }
    if (act === 'toggle-fangame' && fork.localSetPlatform) {
      const isFan = st.game.platform === 'fangames' || (st.shelf && st.shelf.id === 'fangames');
      const nextPlat = isFan ? 'local' : 'fangames';
      return fork.localSetPlatform(st.game.id, nextPlat).then(r => {
        if (r && r.ok) { st.game.platform = nextPlat; h.scheduleDraw(); }
      }).catch(e => console.warn('[fork:desktop-menu] toggle-fangame:', e && e.message));
    }
    if (act === 'emu' && app().launchEmulator) return app().launchEmulator(st.shelf.id).catch(e => console.warn('[fork:desktop-menu] emulador:', e && e.message));
    if (act === 'studio' && st.ctx && st.ctx.openSettings) {
      if (root.FORK_MODAL) root.FORK_MODAL.closeAll(); // camadas fora antes do upstream (modal-input-isolation §5)
      return st.ctx.openSettings({ page: 'artgame', systemId: st.shelf && st.shelf.id, file: st.game.file, title: st.game.title });
    }
    return null;
  }

  function openRename(h) {
    const { st, esc } = h;
    const game = st.game;
    const back = root.FORK_MODAL.open({
      className: 'fkd-dialog-back',
      ariaLabel: t('Renomear jogo'),
      html: `<form class="fk-modal fkd-dialog" data-rn="form">
        <h2>${t('Renomear jogo')}</h2>
        <p class="fkd-count-line">${t('O nome muda só no Orbitals. Deixe vazio para voltar ao original.')}</p>
        <input type="text" class="fkd-input" data-rn="input" value="${esc(game.title || '')}" maxlength="160" aria-label="${t('Nome do jogo')}" autocomplete="off">
        <p class="fkd-status" data-rn="msg" role="status" hidden></p>
        <div class="fkd-actions fkd-dialog-acts">
          <button type="button" class="fkd-btn quiet" data-rn="cancel">${t('Cancelar')}</button>
          <button type="button" class="fkd-btn" data-rn="reset">${t('Nome original')}</button>
          <button type="submit" class="fkd-btn primary">${t('Salvar')}</button>
        </div>
      </form>`
    });
    const input = back.querySelector('[data-rn="input"]');
    const msg = back.querySelector('[data-rn="msg"]');
    const save = async title => {
      if (!app().renameGame) return;
      const clean = String(title || '').replace(/\s+/g, ' ').trim();
      const ref = game.kind === 'rom' ? { systemId: st.shelf && st.shelf.id, file: game.file } : { id: game.id };
      try {
        await app().renameGame({ ...ref, title: clean });
        game.title = clean || game.fileTitle || game.title;
        back._fkClose();
        const b = bridge();
        if (b && b.rescanLibrary) b.rescanLibrary().catch(e => console.warn('[fork:desktop-menu] reler biblioteca:', e && e.message));
        h.scheduleDraw();
      } catch (e) {
        console.warn('[fork:desktop-menu] renomear:', e && e.message);
        msg.hidden = false;
        msg.textContent = t('Não foi possível renomear: {erro}', { erro: (e && e.message) || t('erro') });
      }
    };
    back.querySelector('[data-rn="form"]').addEventListener('submit', e => { e.preventDefault(); save(input.value); });
    back.querySelector('[data-rn="reset"]').addEventListener('click', () => save(''));
    back.querySelector('[data-rn="cancel"]').addEventListener('click', () => back._fkClose());
    setTimeout(() => { if (back.isConnected) { input.focus(); input.select(); } }, 0);
  }

  const api = { open, run, openCoverSearch, actionsFor, STATUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_DESKTOP_GAME_MENU = api;
})(typeof window !== 'undefined' ? window : globalThis);
