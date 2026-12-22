'use strict';
// [FORK] Aba Mods do perfil do jogo no Tema Console (docs/MODS-PLAN.md).
// Não registra keydown nem lê navigator.getGamepads: usa o focus-engine.
(function (root) {
  const t = (k, p) => { if (root.FORK_I18N) return root.FORK_I18N.t(k, p); if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other; return p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k; }; // [FORK] idioma: util/i18n.js
  // Dica do rodapé: ação do OK + trocar de aba + fechar.
  const fxH = (ok) => `ok:${ok};lbrb:${t('Trocar de seção')};back:${t('Voltar')}`;
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;

  function conflictSummary(mod) {
    const list = (mod && Array.isArray(mod.conflicts)) ? mod.conflicts : [];
    if (!list.length) return '';
    const lost = list.filter(c => !c.isWinner);
    if (lost.length) {
      const winner = lost[0].winnerName || t('outro mod');
      return t({ one: '1 arquivo sobrescrito por "{winner}"', other: '{n} arquivos sobrescritos por "{winner}"' }, { n: lost.length, winner });
    }
    return t({ one: 'Vence conflito em 1 arquivo', other: 'Vence conflito em {n} arquivos' }, { n: list.length });
  }

  function renderTab(owner, helpers) {
    const { esc, empty, setPanel, isCurrent } = helpers;
    const g = owner.game;
    const api = forkApi();
    if (!api || !api.modsState) {
      setPanel('mods', empty({ icon: 'mods', title: t('Mods indisponíveis'), text: t('Recurso indisponível nesta versão do app.') }));
      return;
    }

    const paint = (state, focusId) => {
      if (!isCurrent() || owner.tab !== 'mods') return;
      const isOwner = state && state.isOwner !== false;
      const gameDir = (state && state.gameDir) || '';
      const mods = (state && Array.isArray(state.mods)) ? state.mods : [];
      const feedback = owner.modsFeedback || '';

      const cloud = isOwner ? root.FORK_MODS_CLOUD : null;
      const headerBar = `${cloud ? `<section class="fkmc is-console${mods.length ? '' : ' is-vazia'}" data-mc-slot aria-label="${t('Mods na nuvem')}"></section>` : ''}
        <div class="fkmd-head">
          <div class="fkmd-dir">
            <span class="fkmd-dir-label">${t('Pasta do jogo')}</span>
            <span class="fkmd-dir-val">${esc(gameDir || t('Não detectada automaticamente'))}</span>
          </div>
          ${isOwner ? `<div class="fkmd-head-acts">
            <button type="button" class="fkc-btn fkmd-btn-primary" data-md="add-zip" data-fx data-fx-group="game-panel" data-fx-id="md-add-zip"${!mods.length ? ' data-fx-default' : ''} data-fx-hints="${esc(fxH(t('Adicionar .zip/.7z/.rar')))}">${t('Adicionar arquivo')}</button>
            <button type="button" class="fkc-btn" data-md="add-dir" data-fx data-fx-group="game-panel" data-fx-id="md-add-dir" data-fx-hints="${esc(fxH(t('Adicionar pasta de mod')))}">${t('Adicionar pasta')}</button>
            <button type="button" class="fkc-btn" data-md="pick-dir" data-fx data-fx-group="game-panel" data-fx-id="md-pick-dir" data-fx-hints="${esc(fxH(t('Escolher pasta do jogo')))}">${gameDir ? t('Trocar pasta') : t('Escolher pasta')}</button>
            <button type="button" class="fkc-btn" data-md="import" data-fx data-fx-group="game-panel" data-fx-id="md-import" data-fx-hints="${esc(fxH(t('Importar mods instalados')))}">${t('Importar mods instalados')}</button>
          </div>` : `<p class="fkmd-readonly">${t('Gerenciamento de mods disponível apenas na conta principal.')}</p>`}
        </div>
        ${feedback ? `<p class="fkmd-feedback" role="status">${esc(feedback)}</p>` : ''}`;

      let bodyHtml = '';
      if (!mods.length) {
        bodyHtml = `<div class="fkmc-vazio">${empty({
          icon: 'mods',
          title: t('Nenhum mod adicionado'),
          text: isOwner
            ? t('Adicione um pacote (.zip, .7z, .rar) ou pasta de mod para ativar ou desativar quando quiser.')
            : t('Nenhum mod configurado para este jogo.'),
          compact: true
        })}</div>`;
      } else {
        const rows = mods.map((m, idx) => {
          const conf = conflictSummary(m);
          const confirming = owner.modConfirmRemoveId === m.id;
          return `<li class="fkmd-row${m.enabled ? ' is-on' : ''}">
            <div class="fkmd-info">
              <div class="fkmd-title-row">
                <span class="fkmd-order">#${idx + 1}</span>
                <span class="fkmd-name">${esc(m.name)}</span>
                <span class="fkmd-badge ${m.enabled ? 'is-on' : ''}">${m.enabled ? t('Ativo') : t('Inativo')}</span>
                ${conf ? `<span class="fkmd-badge is-warn">${esc(conf)}</span>` : ''}
              </div>
              <span class="fkmd-meta">${t({ one: '1 arquivo', other: '{n} arquivos' }, { n: m.fileCount })}</span>
            </div>
            ${isOwner ? `<div class="fkmd-row-acts">
              <button type="button" class="fkc-btn${m.enabled ? '' : ' fkmd-btn-primary'}" data-md="toggle" data-mid="${esc(m.id)}" data-fx data-fx-group="game-panel" data-fx-id="md-tog-${esc(m.id)}"${idx === 0 ? ' data-fx-default' : ''} data-fx-hints="${esc(fxH(m.enabled ? t('Desativar') : t('Ativar')))}">${m.enabled ? t('Desativar') : t('Ativar')}</button>
              <button type="button" class="fkc-btn" data-md="up" data-mid="${esc(m.id)}"${idx === 0 ? ' disabled' : ''} data-fx data-fx-group="game-panel" data-fx-id="md-up-${esc(m.id)}" data-fx-hints="${esc(fxH(t('Mover para cima')))}">${t('Subir')}</button>
              <button type="button" class="fkc-btn" data-md="down" data-mid="${esc(m.id)}"${idx === mods.length - 1 ? ' disabled' : ''} data-fx data-fx-group="game-panel" data-fx-id="md-dn-${esc(m.id)}" data-fx-hints="${esc(fxH(t('Mover para baixo')))}">${t('Descer')}</button>
              <button type="button" class="fkc-btn fkmd-btn-danger" data-md="remove" data-mid="${esc(m.id)}" data-fx data-fx-group="game-panel" data-fx-id="md-rm-${esc(m.id)}" data-fx-hints="${esc(fxH(confirming ? t('Confirmar remoção') : t('Remover mod')))}">${confirming ? t('Confirmar?') : t('Remover')}</button>
            </div>` : ''}
          </li>`;
        }).join('');
        bodyHtml = `<ul class="fkmd-list" aria-label="${t('Mods do jogo')}">${rows}</ul>`;
      }

      setPanel('mods', `<div class="fkmd-wrap">${headerBar}${bodyHtml}</div>`);
      const panel = owner.el && owner.el.querySelector('.fkg-panel');
      if (!panel) return;

      if (cloud) cloud.mountConsole({
        owner, panel, mods, hints: fxH, live: () => isCurrent() && owner.tab === 'mods',
        onMods: (next, fxId) => { owner.cache.set('mods', Promise.resolve(next)); paint(next, fxId); }
      });

      const run = async (fn, nextFocusId) => {
        owner.modsFeedback = '';
        try {
          const nextState = await fn();
          if (nextState && nextState.canceled) return;
          if (nextState && nextState.ok) {
            owner.cache.set('mods', Promise.resolve(nextState));
            paint(nextState, nextFocusId);
          }
        } catch (err) {
          owner.modsFeedback = err && err.message ? err.message : t('Operação falhou.');
          paint(state, nextFocusId);
        }
      };

      panel.querySelectorAll('[data-md]').forEach(btn => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-md');
          const mid = btn.getAttribute('data-mid') || '';
          const fxId = btn.getAttribute('data-fx-id') || '';
          if (act === 'add-zip') { owner.modConfirmRemoveId = ''; run(() => api.modsAdd({ gameId: g.id, mode: 'archive' }), fxId); return; }
          if (act === 'add-dir') { owner.modConfirmRemoveId = ''; run(() => api.modsAdd({ gameId: g.id, mode: 'folder' }), fxId); return; }
          if (act === 'import') { if (cloud) cloud.openImport(g.id); return; }
          if (act === 'pick-dir') { owner.modConfirmRemoveId = ''; run(() => api.modsPickGameDir(g.id), fxId); return; }
          if (act === 'toggle') { owner.modConfirmRemoveId = ''; run(() => api.modsToggle({ gameId: g.id, modId: mid }), fxId); return; }
          if (act === 'up' || act === 'down') { owner.modConfirmRemoveId = ''; run(() => api.modsReorder({ gameId: g.id, modId: mid, direction: act }), fxId); return; }
          if (act === 'remove') {
            if (owner.modConfirmRemoveId !== mid) {
              owner.modConfirmRemoveId = mid;
              owner.modsFeedback = mods.some(m => m.id === mid && m.adotado)
                ? t('Toque de novo para remover: o mod sai do jogo e a cópia dele vai para a Lixeira.')
                : t('Clique em "{btn}" novamente para remover o mod do staging.', { btn: t('Confirmar?') });
              paint(state, fxId);
              return;
            }
            owner.modConfirmRemoveId = '';
            run(() => api.modsRemove({ gameId: g.id, modId: mid }), 'md-add-zip');
          }
        });
      });

      if (focusId && owner.engine) {
        const target = panel.querySelector(`[data-fx-id="${focusId}"]:not(:disabled)`) || panel.querySelector('[data-fx-default]');
        if (target) owner.engine.focus(target, 'restore');
      }
    };

    if (!owner.cache.has('mods')) {
      owner.cache.set('mods', Promise.resolve(api.modsState(g.id)).catch(err => ({
        ok: false,
        isOwner: false,
        gameDir: '',
        mods: [],
        error: err && err.message ? err.message : t('Erro ao carregar mods.')
      })));
    }
    owner.cache.get('mods').then(s => paint(s));
  }

  const api = { renderTab, conflictSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_MODS = api;
})(typeof window !== 'undefined' ? window : globalThis);
