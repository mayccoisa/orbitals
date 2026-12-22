'use strict';
// [FORK] Tamanho da capa no Desktop, um só para todas as telas (dono, 22/12/2026). Regra vista no RecompLauncher: a pessoa
// escolhe a largura mínima da capa, a linha leva quantas couberem e elas esticam por igual até preencher. Assim não há faixa
// de tela fixa e nenhuma largura de janela deixa sobra. As telas usam --rcd-cover-cols e --rcd-cover-w (desktop-shell.css).
(function (root) {
  const KEY = 'fork.desktop.coverSize';
  const SIZES = { p: 140, m: 168, g: 220 };
  const GAP = 16;      // --rcd-cover-gap
  const OUTSIDE = 320; // menu lateral 252 + margens 56 + barra de rolagem 8 + folga do anel de foco 4
  const MIN_COLS = 3;
  const MAX_COLS = 16; // teto da fileira Em destaque

  function columnsFor(windowWidth, size) {
    const min = SIZES[size] || SIZES.m;
    const fits = Math.floor((Number(windowWidth) - OUTSIDE + GAP) / (min + GAP));
    return Math.max(MIN_COLS, Math.min(MAX_COLS, fits || 0));
  }

  const api = { SIZES, columnsFor };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  let last = 0;
  api.get = () => {
    try { const v = root.localStorage.getItem(KEY); return SIZES[v] ? v : 'm'; } catch (e) { console.warn('[fork:capas] tamanho:', e.message); return 'm'; }
  };
  api.apply = () => {
    const cols = columnsFor(root.innerWidth, api.get());
    if (cols === last) return;
    last = cols;
    root.document.body.style.setProperty('--rcd-cover-cols', String(cols));
    root.document.body.dataset.rcdCols = String(cols);
  };
  api.set = v => {
    if (!SIZES[v]) return;
    try { root.localStorage.setItem(KEY, v); } catch (e) { console.warn('[fork:capas] tamanho:', e.message); }
    api.apply();
  };
  root.FORK_COVER_SIZE = api;
  root.addEventListener('resize', api.apply, { passive: true });
  api.apply();
})(typeof window !== 'undefined' ? window : globalThis);
