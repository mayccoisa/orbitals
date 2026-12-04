'use strict';
// [FORK] Capas 3D na Biblioteca do Console (docs/BIBLIOTECA-3D-PLAN.md). O Y troca a grade de jogos por uma fileira de
// caixas em 3D, no mesmo lugar da tela: abas, título, Ordenar e as barras de cima e de baixo ficam como estão. Y de novo
// volta para a grade no mesmo jogo. Liga e desliga em Configurações (ui.lib3d). Carregado só no primeiro Y
// (console-library.js), para a Biblioteca não pesar mais na abertura.
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIDE = 7; // caixas desenhadas de cada lado da do meio: 3000 jogos nunca viram 3000 caixas
  let on = false; // a escolha vale até o app fechar
  let h = null; // ajudantes da Biblioteca: render, openPlatform, openGame, realArtOf, fmtHours

  function css() {
    if (document.getElementById('fkLib3dCss')) return;
    const st = document.createElement('style');
    st.id = 'fkLib3dCss';
    st.textContent = `
.fkl-flow { position: relative; height: calc(600 * var(--fkc-u)); margin-top: calc(16 * var(--fkc-u)); perspective: calc(1500 * var(--fkc-u)); overflow: hidden; }
.fkc .fkl-flow.fx-focus, .fkc .fkl-flow:focus, .fkc .fkl-flow[data-fx].fx-focus:focus, .fkc .fkl-flow:focus-visible { outline: none; }
.fkl-flow-stage { position: absolute; inset: 0 0 calc(120 * var(--fkc-u)); transform-style: preserve-3d; }
.fkl-case { position: absolute; left: 50%; top: calc(24 * var(--fkc-u)); width: calc(300 * var(--fkc-u)); aspect-ratio: 3 / 4; cursor: pointer; transform-style: preserve-3d;
  transition: transform .24s ease, filter .24s ease; filter: brightness(.58); }
.fkl-case.is-front { filter: none; }
.fkl-case-front { position: absolute; inset: 0; border-radius: calc(10 * var(--fkc-u)); overflow: hidden; background: var(--fkc-surface); }
.fkl-case-front img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.fkl-case-fb { position: absolute; inset: 0; display: grid; place-items: center; padding: calc(20 * var(--fkc-u)); text-align: center; color: var(--fkc-ink-2); font-size: var(--fkc-label); }
.fkl-case-spine { position: absolute; top: 0; left: 0; width: calc(28 * var(--fkc-u)); height: 100%; background: #08090c; transform-origin: left center; transform: rotateY(90deg); }
.fkl-flow-cap { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; align-items: center; gap: calc(6 * var(--fkc-u)); text-align: center; }
.fkl-flow-t { font-size: var(--fkc-h3); font-weight: 600; color: var(--fkc-ink); }
.fkl-flow-m { font-size: var(--fkc-body); color: var(--fkc-ink-2); }
body.reduce-motion .fkl-case { transition: none; }`;
    document.head.appendChild(st);
  }

  const lib3dOn = st => !!(st && st.ctx && st.ctx.lib3dOn && st.ctx.lib3dOn());
  const inGames = st => !!st && (st.view === 'grid' || st.view === 'favorites');
  const active = st => on && !!h && lib3dOn(st) && inGames(st);
  const flowEl = st => st && st.host && st.host.querySelector('.fkl-flow');

  // no lugar da grade (gridHtml); backWord é o que o B faz ali
  function html(st, backWord, title) {
    return `<div class="fkl-flow" tabindex="0" role="listbox" aria-label="Jogos de ${esc(title)} em 3D" data-fx data-fx-group="content" data-fx-id="lib-flow" data-fx-default
      data-fx-hints="ok:Abrir jogo;x:Ordenar;back:${esc(backWord)};y:Ver em grade"><div class="fkl-flow-stage"></div><div class="fkl-flow-cap"><span class="fkl-flow-t"></span><span class="fkl-flow-m"></span></div></div>`;
  }

  // as caixas do lugar: as que continuam só mudam de posição (a CSS anima), as que saem da janela somem, as novas entram
  function paint(st) {
    const box = flowEl(st);
    if (!box || !h) return;
    const stage = box.querySelector('.fkl-flow-stage');
    const n = st.games.length;
    st.flowIdx = Math.max(0, Math.min(n - 1, st.flowIdx || 0));
    const i = st.flowIdx, lo = Math.max(0, i - SIDE), hi = Math.min(n - 1, i + SIDE);
    const have = new Map([...stage.children].map(el => [Number(el.getAttribute('data-fi')), el]));
    for (const [k, el] of have) if (k < lo || k > hi) el.remove();
    for (let k = lo; k <= hi; k++) {
      let el = have.get(k);
      if (!el) {
        const g = st.games[k];
        const cov = root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.coverOf(g, st.ctx) : g.kind === 'steam' ? h.realArtOf(g) : ((st.ctx.getCoverUrl && st.ctx.getCoverUrl(g)) || h.realArtOf(g)); // [FORK] ícone do .exe e fundo escolhido nunca são capa
        el = document.createElement('div');
        el.className = 'fkl-case';
        el.setAttribute('data-fi', String(k));
        el.innerHTML = `<span class="fkl-case-front">${root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) /* [FORK] CONSOLE-AJUSTES 4: capa padrão no 3D */ : `<span class="fkl-case-fb">${esc(g.title)}</span>`}${cov ? `<img src="${esc(cov)}" alt="" decoding="async" onerror="this.remove()">` : ''}</span><span class="fkl-case-spine"></span>`;
        el.addEventListener('click', () => { const fi = Number(el.getAttribute('data-fi')); if (fi === st.flowIdx) h.openGame(fi); else go(st, fi); });
        stage.appendChild(el);
      }
      const d = k - i, a = Math.abs(d), sg = Math.sign(d);
      el.style.transform = d === 0
        ? 'translateX(-50%) translateZ(calc(120 * var(--fkc-u)))'
        : `translateX(calc(-50% + ${sg * (150 + a * 105)} * var(--fkc-u))) translateZ(calc(${-a * 30} * var(--fkc-u))) rotateY(${-sg * 58}deg)`;
      el.style.zIndex = String(100 - a);
      el.classList.toggle('is-front', d === 0);
    }
    const g = st.games[i];
    const stats = (st.ctx.getGameStats && st.ctx.getGameStats()) || {};
    const sh = st.gameShelves && st.gameShelves[i];
    const hrs = g ? h.fmtHours(stats[g.id] && stats[g.id].totalSec) : '';
    box.querySelector('.fkl-flow-t').textContent = g ? g.title : '';
    box.querySelector('.fkl-flow-m').textContent = [g && (g._platName || (sh && sh.name)), hrs, `${i + 1} de ${n}`].filter(Boolean).join(' · ');
    box.setAttribute('aria-label', g ? `${g.title}, ${i + 1} de ${n}` : 'Jogos em 3D');
  }

  function go(st, k) {
    if (!st || !st.games.length) return;
    const to = Math.max(0, Math.min(st.games.length - 1, k));
    if (to === st.flowIdx) return;
    st.flowIdx = to;
    paint(st);
  }

  // as teclas com a fileira em foco; o resto (cima, X, B, LT/RT) segue para a Biblioteca
  function handle(st, act) {
    const f = st && st.engine && st.engine.focused();
    if (!f || !f.classList || !f.classList.contains('fkl-flow')) return false;
    if (act === 'left' || act === 'right') { go(st, st.flowIdx + (act === 'right' ? 1 : -1)); return true; }
    if (act === 'ok') { h.openGame(st.flowIdx); return true; }
    return act === 'down';
  }

  function focusFlow(st) {
    const el = flowEl(st);
    if (el && st.engine) st.engine.focus(el);
  }

  // Y: nas lombadas abre a plataforma já em 3D; nos jogos troca entre grade e 3D, no mesmo jogo
  function toggle(st, helpers) {
    h = helpers;
    css();
    const f = st.engine && st.engine.focused();
    if (st.view === 'spines') {
      on = true;
      st.flowIdx = 0;
      h.openPlatform(f.getAttribute('data-plat'));
      focusFlow(st);
      return;
    }
    if (on) {
      on = false;
      const i = st.flowIdx || 0;
      h.render();
      const el = h.tile ? h.tile(i) : st.host.querySelector(`[data-gi="${i}"]`);
      if (st.engine) { if (el) st.engine.focus(el); else st.engine.enterGroup('content'); }
      return;
    }
    on = true;
    st.flowIdx = f && f.hasAttribute('data-gi') ? Number(f.getAttribute('data-gi')) : 0;
    h.render();
    focusFlow(st);
  }

  const api = { active, html, paint, handle, toggle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_LIB3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
