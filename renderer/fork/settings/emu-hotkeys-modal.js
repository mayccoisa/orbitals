'use strict';
// [FORK] Modal de remapeamento de atalhos de emuladores (docs/EMULADOR-ACOES-PLAN.md).
// Acessível por Configurações -> Controle -> Emuladores (tanto no Desktop quanto no Console).
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;

  function eventToCombo(e) {
    if (!e) return '';
    const k = e.key || '';
    if (k === 'Control' || k === 'Shift' || k === 'Alt' || k === 'Meta') return '';
    const parts = [];
    if (e.ctrlKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.shiftKey) parts.push('shift');
    let main = '';
    if (/^F([1-9]|1[0-2])$/i.test(k)) main = k.toLowerCase();
    else if (k === ' ') main = 'space';
    else if (k === 'Tab') main = 'tab';
    else if (k === 'Enter') main = 'enter';
    else if (k === 'Backspace') main = 'backspace';
    else if (k === 'Insert') main = 'insert';
    else if (k === 'Delete') main = 'delete';
    else if (k === 'Home') main = 'home';
    else if (k === 'End') main = 'end';
    else if (k === 'PageUp') main = 'pageup';
    else if (k === 'PageDown') main = 'pagedown';
    else if (k === 'ArrowUp') main = 'up';
    else if (k === 'ArrowDown') main = 'down';
    else if (k === 'ArrowLeft') main = 'left';
    else if (k === 'ArrowRight') main = 'right';
    else if (k === '+') main = 'plus';
    else if (k === '-') main = 'minus';
    else if (/^[a-z0-9]$/i.test(k)) main = k.toLowerCase();
    else return '';
    parts.push(main);
    return parts.join('+');
  }

  function formatCombo(combo) {
    if (!combo) return 'Não definido';
    return String(combo)
      .split('+')
      .map(p => (p === 'space' ? 'Espaço' : p.toUpperCase()))
      .join(' + ');
  }

  async function openModal() {
    const api = forkApi();
    if (!api || !api.emuHotkeysGet || !root.FORK_MODAL) return null;
    let state = await api.emuHotkeysGet();
    let activeEmu = (state.emulators && state.emulators[0] && state.emulators[0].id) || 'retroarch';
    let capturingAction = null;
    let statusMsg = '';

    const back = root.FORK_MODAL.open({
      className: 'fk-mode-confirm fk-emu-hk-modal',
      ariaLabel: 'Atalhos dos emuladores',
      html: '<div class="fk-mc fk-emu-hk-box"><div id="fkEmuHkBody">Carregando…</div></div>',
      onClose: () => {
        capturingAction = null;
        window.removeEventListener('keydown', onCaptureKey, true);
      }
    });

    function onCaptureKey(e) {
      if (!capturingAction) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        capturingAction = null;
        statusMsg = 'Gravação cancelada.';
        paint();
        return;
      }
      const combo = eventToCombo(e);
      if (!combo) return;
      const actId = capturingAction;
      capturingAction = null;
      saveSingle(actId, combo);
    }

    window.addEventListener('keydown', onCaptureKey, true);

    async function saveSingle(actId, value) {
      const current = Object.assign({}, (state.effective && state.effective[activeEmu]) || {});
      current[actId] = value;
      try {
        state = await api.emuHotkeysSave(activeEmu, current);
        statusMsg = value ? `Atalho salvo: ${formatCombo(value)}` : 'Atalho removido.';
      } catch (e) {
        statusMsg = (e && e.message) || 'Erro ao salvar atalho.';
      }
      paint();
    }

    async function resetCurrent() {
      capturingAction = null;
      try {
        state = await api.emuHotkeysReset(activeEmu);
        statusMsg = 'Atalhos restaurados para o padrão.';
      } catch (e) {
        statusMsg = (e && e.message) || 'Erro ao restaurar padrões.';
      }
      paint();
    }

    function paint() {
      const host = back.querySelector('#fkEmuHkBody');
      if (!host) return;
      const eff = (state.effective && state.effective[activeEmu]) || {};
      const ov = (state.overrides && state.overrides[activeEmu]) || {};
      const hasCustom = Object.keys(ov).length > 0;

      const tabsHtml = (state.emulators || []).map(e =>
        `<button type="button" class="fk-emu-tab${e.id === activeEmu ? ' on' : ''}" data-emu="${esc(e.id)}">${esc(e.name)}</button>`
      ).join('');

      const rowsHtml = (state.actions || []).map(a => {
        const val = eff[a.id] || '';
        const isCap = capturingAction === a.id;
        return `<div class="fk-emu-row">
          <div class="fk-emu-row-copy">
            <strong>${esc(a.label)}</strong>
            <small>${isCap ? 'Pressione a tecla desejada (Esc cancela)…' : esc(formatCombo(val))}</small>
          </div>
          <div class="fk-emu-row-acts">
            <button type="button" class="fk-btn${isCap ? ' primary' : ''}" data-cap="${esc(a.id)}">${isCap ? 'Ouvindo…' : 'Gravar tecla'}</button>
            ${val ? `<button type="button" class="fk-btn" data-clear="${esc(a.id)}">Limpar</button>` : ''}
          </div>
        </div>`;
      }).join('');

      host.innerHTML = `
        <div class="fk-mc-eyebrow">EMULADORES NO MODO GUIA</div>
        <h2>Atalhos dos emuladores</h2>
        <p>Quando um emulador estiver aberto, o Guia mostra essas ações e envia a tecla configurada abaixo.</p>
        <div class="fk-emu-tabs">${tabsHtml}</div>
        <div class="fk-emu-list">${rowsHtml}</div>
        ${statusMsg ? `<p class="fk-emu-status">${esc(statusMsg)}</p>` : ''}
        <div class="fk-mc-actions">
          ${hasCustom ? '<button type="button" class="fk-btn" data-reset>Restaurar padrão</button>' : ''}
          <button type="button" class="fk-btn primary" data-close>Concluir</button>
        </div>
      `;

      host.querySelectorAll('[data-emu]').forEach(btn => {
        btn.addEventListener('click', () => {
          capturingAction = null;
          activeEmu = btn.dataset.emu;
          statusMsg = '';
          paint();
        });
      });
      host.querySelectorAll('[data-cap]').forEach(btn => {
        btn.addEventListener('click', () => {
          capturingAction = capturingAction === btn.dataset.cap ? null : btn.dataset.cap;
          statusMsg = '';
          paint();
        });
      });
      host.querySelectorAll('[data-clear]').forEach(btn => {
        btn.addEventListener('click', () => {
          capturingAction = null;
          saveSingle(btn.dataset.clear, '');
        });
      });
      const resetBtn = host.querySelector('[data-reset]');
      if (resetBtn) resetBtn.addEventListener('click', () => resetCurrent());
      const closeBtn = host.querySelector('[data-close]');
      if (closeBtn) closeBtn.addEventListener('click', () => back._fkClose());
    }

    paint();
    return back;
  }

  root.FORK_EMU_HOTKEYS = { openModal, eventToCombo, formatCombo };
})(typeof window !== 'undefined' ? window : globalThis);
