'use strict';
// [FORK] Memory Card na abertura: só este stub. O módulo de verdade (memory-card-ui.js) carrega na
// primeira abertura da página nas Configurações ou do modal, e ao carregar substitui
// window.BS_SETPAGES.memcard e window.FORK_MEMORY_CARD pelos dele.

(() => {
  const SRC = 'fork/memorycard/memory-card-ui.js';
  let load = null;
  let pend = null; // último render pedido antes de o módulo chegar

  function carregar() {
    if (!load) load = new Promise(resolve => {
      const n = document.createElement('script');
      n.src = SRC;
      n.onload = () => resolve(true);
      n.onerror = () => { load = null; resolve(false); };
      document.head.appendChild(n);
    });
    return load;
  }
  const real = () => {
    const p = window.BS_SETPAGES && window.BS_SETPAGES.memcard;
    return p && p !== STUB_PAGE ? p : null;
  };

  const STUB_PAGE = {
    render(container, ctx, hasFocus) {
      if (!container) return;
      pend = [container, ctx, hasFocus];
      carregar().then(ok => {
        const p = real();
        if (!ok || !p || !pend) return;
        const args = pend; pend = null;
        p.render(...args);
      });
    },
    input(a) { return a === 'b' ? 'out' : undefined; },
    hints() { return []; },
    hide() { pend = null; }
  };

  window.BS_SETPAGES = window.BS_SETPAGES || {};
  if (!window.BS_SETPAGES.memcard) window.BS_SETPAGES.memcard = STUB_PAGE;

  if (!window.FORK_MEMORY_CARD) {
    const adiar = nome => (...args) => carregar().then(ok => {
      const api = window.FORK_MEMORY_CARD;
      if (ok && api && api !== STUB_API && typeof api[nome] === 'function') return api[nome](...args);
    });
    const STUB_API = {
      renderInto: adiar('renderInto'),
      openModal: adiar('openModal'),
      openForGame: adiar('openForGame'),
      openLinkSaveModal: adiar('openLinkSaveModal'),
      refresh: adiar('refresh'),
      carregar
    };
    window.FORK_MEMORY_CARD = STUB_API;
  }
})();
