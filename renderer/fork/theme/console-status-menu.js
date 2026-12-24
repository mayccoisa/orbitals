'use strict';
// [FORK] Dropdown de Status do jogo (rascunho orbitals-opcoes, tela 2): ancorado no botão que o abriu, "Sem status" no
// topo, separador, os 8 valores com ícone, o atual com check. É uma camada do focus-engine: A marca, B volta ao botão.
// Usado pelo botão Status do perfil e pela linha Status do painel de opções (mesma peça, um só lugar).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const S = () => root.FORK_GAME_STATUS;
  const app = () => root.boxshelf || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CSS = ".fksm { position: absolute; top: calc(100% + max(10px, calc(12 * var(--fksu)))); left: 0; z-index: 30; width: max(330px, calc(460 * var(--fksu))); padding: max(8px, calc(10 * var(--fksu))); border-radius: calc(max(11px, calc(15 * var(--fksu))) + 4px); background: rgba(23,25,30,.94); border: 1px solid rgba(243,239,232,.09); backdrop-filter: blur(26px); box-sizing: border-box; display: grid; text-align: start; }"
    + ".fksm, .fksm-anchor { --fksu: min(calc(100vw / 1920), calc(100vh / 1080)); }"
    + ".fksm-anchor { position: relative; display: inline-flex; }"
    + ".fksm-h { padding: max(8px, calc(12 * var(--fksu))) max(12px, calc(16 * var(--fksu))) max(6px, calc(10 * var(--fksu))); font-size: max(15px, calc(17 * var(--fksu))); font-weight: 500; color: var(--fkc-ink-2); }"
    + ".fksm-i { appearance: none; border: 0; background: transparent; font: inherit; color: #f3efe8; display: flex; align-items: center; gap: max(12px, calc(16 * var(--fksu))); height: max(48px, calc(64 * var(--fksu))); padding: 0 max(12px, calc(18 * var(--fksu))); border-radius: max(11px, calc(15 * var(--fksu))); font-size: max(17px, calc(24 * var(--fksu))); font-weight: 500; cursor: pointer; text-align: start; }"
    + ".fksm-i svg { width: max(20px, calc(28 * var(--fksu))); height: max(20px, calc(28 * var(--fksu))); flex: none; }"
    + ".fksm-i.none { color: var(--fkc-ink-2); } .fksm-ck { margin-inline-start: auto; display: inline-flex; }"
    + ".fksm-i.fx-focus, .fksm-i:hover { background: #f3efe8; color: #14151a; outline: var(--fk-anel-linha); outline-offset: var(--fk-anel-vao); box-shadow: var(--fk-anel-faixa); }"
    + ".fksm-sep { height: 1px; background: rgba(243,239,232,.09); margin: max(4px, calc(6 * var(--fksu))) max(10px, calc(14 * var(--fksu))); }";
  let styled = false, cur = null;

  function statusOf(ctx, id) {
    const cfg = ctx && ctx.getConfig ? ctx.getConfig() : null;
    const o = cfg && cfg.games && cfg.games[String(id)];
    return S().normalize(o && o.status);
  }
  function item(value, labelTxt, icon, now, i) {
    const on = value === now;
    return `<button type="button" role="menuitemradio" aria-checked="${on}" class="fksm-i${value ? '' : ' none'}" data-sm-v="${esc(value)}" data-fx data-fx-group="status-menu" data-fx-id="sm-${i}"${on ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Marcar status')};back:${t('Voltar')}">${icon}<span>${esc(labelTxt)}</span>${on ? `<span class="fksm-ck">${S().svg('check')}</span>` : ''}</button>`;
  }

  // h: { anchor (elemento com position relative), game, ctx, engine, opener (foco de volta), onChange(value) }
  function open(h) {
    if (!h || !h.anchor || !h.engine || !S()) return false;
    close(true);
    if (!styled) { const st = root.document.createElement('style'); st.textContent = CSS; root.document.head.appendChild(st); styled = true; }
    const now = statusOf(h.ctx, h.game.id);
    const el = root.document.createElement('div');
    el.className = 'fksm'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', t('Status do jogo'));
    el.setAttribute('data-fx-hints', 'ok:' + t('Marcar status') + ';back:' + t('Voltar'));
    el.innerHTML = '<div class="fksm-h">' + t('Status do jogo') + '</div>' + item('', S().NONE_LABEL, S().svg('list-checks'), now, 0) + '<div class="fksm-sep" role="separator"></div>'
      + S().LIST.map((s, i) => item(s.value, s.label, S().svg(s.icon), now, i + 1)).join('');
    el.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-sm-v]'); if (b) choose(b.getAttribute('data-sm-v')); });
    h.anchor.appendChild(el);
    cur = { h, el };
    h.engine.pushLayer(el, act => { if (act === 'back') { close(); return true; } return act === 'x' || act === 'y' || act === 'lb' || act === 'rb'; }, 'status-menu');
    const def = el.querySelector('[data-fx-default]') || el.querySelector('[data-sm-v]');
    h.engine.focus(def, 'restore');
    return true;
  }
  async function choose(value) {
    if (!cur) return;
    const { h } = cur; const v = S().normalize(value);
    try {
      if (app().gameStatus) await app().gameStatus(h.game.id, v);
      const cfg = h.ctx.getConfig ? h.ctx.getConfig() : null;
      if (cfg) { cfg.games = cfg.games || {}; const o = Object.assign({}, cfg.games[h.game.id]); if (v) o.status = v; else delete o.status; cfg.games[h.game.id] = o; }
      if (h.ctx.playSfx) h.ctx.playSfx('ok');
    } catch (e) { console.warn('[fork:console-status-menu] status:', e && e.message); }
    close();
    if (h.onChange) h.onChange(v);
  }
  function close(silent) {
    if (!cur) return;
    const { h, el } = cur; cur = null;
    h.engine.popLayer(el); el.remove();
    if (!silent && h.opener && h.opener.isConnected) h.engine.focus(h.opener, 'restore');
  }

  // Botão do topo: ícone do status atual, rótulo e chevron
  function buttonInner(value) { return `${value ? S().iconFor(value, 'fk-ico') : S().svg('list-checks')}<span${value ? '' : ' style="color:var(--fkc-ink-2)"'}>${esc(S().label(value))}</span>${S().svg('chevron-down')}`; }

  const api = { open, close, choose, statusOf, buttonInner, isOpen: () => !!cur };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_STATUS_MENU = api;
})(typeof window !== 'undefined' ? window : globalThis);
