'use strict';

// [FORK] Product identity lives here so upstream identifiers and saved data stay compatible.
(() => {
  const name = 'Orbitals Game';
  const scriptUrl = document.currentScript.src;
  const symbolUrl = new URL('constelacao-aurora.svg', scriptUrl).href;

  function mark() {
    return `<span class="orbitals-brand"><img class="orbitals-brand-symbol" src="${symbolUrl}" alt="" decoding="async"><span class="orbitals-brand-name">Orbitals<span class="orbitals-brand-game">Game</span></span></span>`;
  }

  document.title = location.pathname.endsWith('/home.html') ? `${name} · Guia` : name;
  document.documentElement.lang = 'pt-BR';
  window.ORBITALS_BRAND = Object.freeze({ name, symbolUrl, mark });
})();
