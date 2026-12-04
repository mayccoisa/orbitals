'use strict';
// [FORK] Grade de jogos que desenha só as linhas na tela, mais uma margem (Biblioteca do Console, docs/BIBLIOTECA-3D-PLAN.md).
// Com 3000 jogos, a grade montava 3000 quadros de uma vez (1,3 s). Aqui ela monta umas 60 e troca as linhas conforme a
// rolagem e o foco andam. A altura da grade continua a de todas as linhas (padding em cima e embaixo), então a rolagem e
// a posição de cada quadro ficam iguais. Os quadros que continuam na tela nunca são recriados: o foco não se perde.
(function (root) {
  const MARGIN = 3; // linhas a mais em cima e embaixo do que aparece
  const MIN = 120; // abaixo disso a grade monta tudo, como antes

  // grid: o .fkl-grid vazio; scroller: quem rola (.fkl); count: quantos jogos; tileHtml(i): o quadro i;
  // onTiles(els): quadros que acabaram de entrar (capas); focusedIndex(): o quadro em foco ou -1
  // attr: o atributo com o índice de cada item (data-gi na Biblioteca, data-cgi nas Coleções)
  function attach({ grid, scroller, count, tileHtml, onTiles = () => {}, focusedIndex = () => -1, attr = 'data-gi' }) {
    let cols = 1, rowH = 0, lo = 0, hi = -1, raf = 0, width = 0;
    const rows = () => Math.ceil(count / cols);

    function add(from, to, where) {
      if (to < from) return [];
      let html = '';
      for (let i = from; i <= to; i++) html += tileHtml(i);
      grid.insertAdjacentHTML(where, html);
      const kids = grid.children;
      return where === 'afterbegin' ? [...kids].slice(0, to - from + 1) : [...kids].slice(kids.length - (to - from + 1));
    }

    // a fatia [a, b] de quadros: tira o que saiu pelas pontas, põe o que entrou pelas pontas, nunca mexe no meio
    function show(a, b) {
      if (hi < lo || b < lo || a > hi) {
        grid.textContent = '';
        lo = a; hi = b;
        onTiles(add(a, b, 'beforeend'));
      } else {
        while (lo < a && grid.firstElementChild) { grid.firstElementChild.remove(); lo++; }
        while (hi > b && grid.lastElementChild) { grid.lastElementChild.remove(); hi--; }
        const fresh = [];
        if (a < lo) { fresh.push(...add(a, lo - 1, 'afterbegin')); lo = a; }
        if (b > hi) { fresh.push(...add(hi + 1, b, 'beforeend')); hi = b; }
        if (fresh.length) onTiles(fresh);
      }
      pad();
    }
    function pad() {
      const r0 = Math.floor(lo / cols), r1 = Math.floor(hi / cols);
      grid.style.paddingTop = `${r0 * rowH}px`;
      grid.style.paddingBottom = `${Math.max(0, rows() - 1 - r1) * rowH}px`;
    }

    function measure() {
      const t = grid.children;
      const n = (getComputedStyle(grid).gridTemplateColumns || '').split(' ').filter(Boolean).length;
      cols = Math.max(1, n || 1);
      if (t.length > cols) rowH = t[cols].offsetTop - t[0].offsetTop;
      else if (t[0]) rowH = t[0].offsetHeight + (parseFloat(getComputedStyle(grid).rowGap) || 0);
      width = grid.clientWidth;
    }

    // as linhas na tela, a margem, e sempre as duas em volta do foco (o D-pad segurado anda antes da rolagem)
    function sync(fi = focusedIndex()) {
      if (!grid.isConnected) return;
      if (grid.clientWidth !== width) {
        const keep = fi >= 0 ? fi : lo;
        measure();
        lo = 0; hi = -1;
        if (keep > 0) return showAround(keep);
      }
      if (!rowH) return;
      const gridTop = grid.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const top = scroller.scrollTop - gridTop;
      let r0 = Math.floor(Math.max(0, top) / rowH) - MARGIN;
      let r1 = Math.floor(Math.max(0, top) / rowH) + Math.ceil(scroller.clientHeight / rowH) + MARGIN;
      if (fi >= 0) { const fr = Math.floor(fi / cols); r0 = Math.min(r0, fr - 2); r1 = Math.max(r1, fr + 2); }
      r0 = Math.max(0, r0);
      r1 = Math.min(rows() - 1, r1);
      const a = r0 * cols, b = Math.min(count - 1, (r1 + 1) * cols - 1);
      if (a !== lo || b !== hi) show(a, b);
    }

    // garante o quadro i desenhado (voltar ao mesmo jogo): devolve o elemento
    function showAround(i) {
      const fr = Math.floor(i / cols);
      const vis = Math.max(1, Math.ceil(scroller.clientHeight / (rowH || 1)));
      const r0 = Math.max(0, fr - MARGIN), r1 = Math.min(rows() - 1, fr + vis + MARGIN);
      show(r0 * cols, Math.min(count - 1, (r1 + 1) * cols - 1));
      return grid.querySelector(`[${attr}="${i}"]`);
    }

    const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; sync(); }); };
    // primeira montagem: do topo (grade nova, outra ordem ou outra plataforma), umas linhas para medir, depois a janela certa
    scroller.scrollTop = 0;
    show(0, Math.min(count - 1, 59));
    measure();
    pad();
    sync(-1);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return {
      sync,
      tile: showAround,
      range: () => [lo, hi],
      destroy() { scroller.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); }
    };
  }

  const api = { attach, MIN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_VGRID = api;
})(typeof window !== 'undefined' ? window : globalThis);
