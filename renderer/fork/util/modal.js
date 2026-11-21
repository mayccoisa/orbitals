'use strict';
// [FORK] The fork's modal layer registry (see .claude/skills/modal-input-isolation).
// Every fork modal is a `.fk-modal-backdrop` appended to <body>, with `_fkClose` (and optionally
// `_fkHandleAction`). This module is the single source of truth for "which layer is on top":
//   - top(): the layer that owns the controller / keyboard / pointer
//   - syncInert(): everything that is not the top layer becomes `inert` (no focus, click, Tab)
//   - closeAll(): closes every layer through its own close function (module state stays right)
//   - guardHandoffs(bridge, names): hand-offs to the upstream (Play, Details, Settings…) close the
//     fork's layers first, so the upstream screen gets the input
//   - open(opts): the helper new modals should use

window.FORK_MODAL = (() => {
  const SEL = '.fk-modal-backdrop';
  const MARK = 'fkInert'; // data-fk-inert: this module set the inert flag (so it only clears its own)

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
      if (t.isConnected) t.remove(); // a close function that didn't remove its element
      t = top();
    }
    syncInert();
  }

  // Wraps bridge functions so they close every fork layer before the upstream takes over.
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

  // Helper for new modals: returns the backdrop; `html` is trusted markup built with FORK_ESC.
  function open({ html, className = '', ariaLabel = '', onAction = null, onClose = null }) {
    const back = document.createElement('div');
    back.className = ('fk-modal-backdrop ' + className).trim();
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
