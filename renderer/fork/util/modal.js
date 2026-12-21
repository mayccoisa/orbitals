'use strict';
// [FORK] camadas modais (modal-input-isolation): top, syncInert, closeAll, guardHandoffs, open.

window.FORK_MODAL = (() => {
  const SEL = '.fk-modal-backdrop';
  const MARK = 'fkInert';

  function all() {
    return [...document.querySelectorAll(SEL)].filter(el => el.isConnected && el.parentElement === document.body);
  }
  function top() {
    const list = all();
    return list.length ? list[list.length - 1] : null;
  }

  function syncInert() {
    if (!document.body) return;
    const t = top();
    for (const el of document.body.children) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      const shouldBeInert = !!t && el !== t;
      if (shouldBeInert && !el.inert) { el.inert = true; el.dataset[MARK] = '1'; }
      else if (!shouldBeInert && el.dataset[MARK]) { el.inert = false; delete el.dataset[MARK]; }
    }
  }

  function close(el) {
    if (!el) return;
    try {
      if (typeof el._fkClose === 'function') el._fkClose();
      else el.remove();
    } catch (e) {
      console.warn('[fork:modal] close failed:', e);
      el.remove();
    }
  }

  function closeAll() {
    let guard = 20;
    let t = top();
    while (t && guard-- > 0) {
      close(t);
      if (t.isConnected) t.remove(); // close que não removeu
      t = top();
    }
    syncInert();
  }

  // fecha as camadas do fork antes de o upstream assumir
  function guardHandoffs(bridge, names) {
    if (!bridge) return;
    for (const n of names) {
      const fn = bridge[n];
      if (typeof fn !== 'function' || fn._fkGuarded) continue;
      const wrapped = function (...args) { closeAll(); return fn.apply(this, args); };
      wrapped._fkGuarded = true;
      bridge[n] = wrapped;
    }
  }

  // modal novo: devolve o backdrop; html confiável (FORK_ESC)
  function open({ id = '', html, className = '', ariaLabel = '', onAction = null, onClose = null }) {
    const back = document.createElement('div');
    back.className = ('fk-modal-backdrop ' + className).trim();
    if (id) back.id = id; // quem chama acha a própria camada pelo id (ex.: #fkLocalLibModal)
    back.setAttribute('role', 'dialog');
    back.setAttribute('aria-modal', 'true');
    if (ariaLabel) back.setAttribute('aria-label', ariaLabel);
    back.innerHTML = html;
    if (onAction) back._fkHandleAction = onAction;
    back._fkClose = () => {
      if (!back.isConnected) return;
      back.remove();
      try { if (onClose) onClose(); } catch (e) { console.warn('[fork:modal] onClose failed:', e); }
    };
    back.addEventListener('click', e => { if (e.target === back) back._fkClose(); });
    document.body.appendChild(back);
    return back;
  }

  return { all, top, syncInert, close, closeAll, guardHandoffs, open };
})();
