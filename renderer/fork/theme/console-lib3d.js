'use strict';
// [FORK] Capas 3D na Biblioteca do Console (docs/BIBLIOTECA-3D-PLAN.md). O Y troca a grade de jogos por uma fileira de
// caixas em 3D, no mesmo lugar da tela: abas, título, Ordenar e as barras de cima e de baixo ficam como estão. Y de novo
// volta para a grade no mesmo jogo. Liga e desliga em Configurações (ui.lib3d). Carregado só no primeiro Y
// (console-library.js), para a Biblioteca não pesar mais na abertura.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIDE = 7; // caixas desenhadas de cada lado da do meio: 3000 jogos nunca viram 3000 caixas
  let on = false; // a escolha vale até o app fechar
  let h = null; // ajudantes da Biblioteca: render, openPlatform, openGame, realArtOf, fmtHours
  let cur = null; // o estado da Biblioteca da última pintura: o analógico direito gira por ele (spin)
  const DEPTH = 28; // espessura da caixa em --fkc-u, a mesma da lombada

  function css() {
    if (document.getElementById('fkLib3dCss')) return;
    const st = document.createElement('style');
    st.id = 'fkLib3dCss';
    st.textContent = `
.fkl-flow { position: relative; height: calc(600 * var(--fkc-u)); margin-top: calc(16 * var(--fkc-u)); perspective: calc(1500 * var(--fkc-u)); overflow: hidden; }
.fkc .fkl-flow.fx-focus, .fkc .fkl-flow:focus, .fkc .fkl-flow[data-fx].fx-focus:focus, .fkc .fkl-flow:focus-visible { outline: none; box-shadow: none; }
.fkl-flow-stage { position: absolute; inset: 0 0 calc(120 * var(--fkc-u)); transform-style: preserve-3d; }
.fkl-case { position: absolute; left: 50%; top: calc(24 * var(--fkc-u)); width: calc(300 * var(--fkc-u)); aspect-ratio: 3 / 4; cursor: pointer; transform-style: preserve-3d;
  transition: transform .24s ease, filter .24s ease; filter: brightness(.58); }
.fkl-case.is-front { filter: none; }
.fkl-case.is-turning { transition: filter .24s ease; }
.fkl-case-lid { position: absolute; inset: 0; transform-style: preserve-3d; transform-origin: left center; transition: transform .5s cubic-bezier(.3,.7,.2,1); }
.fkl-case-front { position: absolute; inset: 0; border-radius: calc(10 * var(--fkc-u)); overflow: hidden; background: var(--fkc-surface); backface-visibility: hidden; }
.fkl-case-lin, .fkl-case-back, .fkl-case-in { position: absolute; inset: 0; border-radius: calc(10 * var(--fkc-u)); backface-visibility: hidden; }
.fkl-case-lin { transform: rotateY(180deg); background: linear-gradient(160deg, #20232b, #121418); }
.fkl-case-back { transform: translateZ(calc(${-DEPTH} * var(--fkc-u))) rotateY(180deg); overflow: hidden; background: #0d0f13 center / cover no-repeat; }
.fkl-case-back::after { content: ""; position: absolute; inset: 0; background: rgba(8, 9, 12, .55); }
.fkl-case-back span { position: absolute; left: 0; right: 0; bottom: 0; z-index: 1; padding: calc(20 * var(--fkc-u)); color: var(--fkc-ink); font-size: var(--fkc-body); font-weight: 500; }
.fkl-case-edge { position: absolute; top: 0; left: 100%; width: calc(${DEPTH} * var(--fkc-u)); height: 100%; background: #101217; transform-origin: left center; transform: rotateY(90deg); }
.fkl-case-in { transform: translateZ(calc(${2 - DEPTH} * var(--fkc-u))); background: radial-gradient(circle at 50% 50%, #1d2027 0 40%, #121419 70%); transform-style: preserve-3d; }
.fkl-disc { position: absolute; left: 7%; top: 50%; width: 86%; aspect-ratio: 1; margin-top: -43%; border-radius: 50%; transform: translateZ(calc(2 * var(--fkc-u)));
  transition: transform .6s cubic-bezier(.3,.7,.2,1) .15s; background: #c9ccd3 center / cover no-repeat; overflow: hidden; }
.fkl-disc::before { content: ""; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 30deg, rgba(255,255,255,.28), rgba(255,255,255,0) 18%, rgba(255,255,255,.22) 50%, rgba(255,255,255,0) 68%, rgba(255,255,255,.28)); }
.fkl-disc::after { content: ""; position: absolute; left: 50%; top: 50%; width: 30%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%;
  background: radial-gradient(circle, #0d0f13 0 32%, rgba(220,224,232,.9) 33% 44%, rgba(160,165,175,.55) 45% 100%); }
.fkl-case.fkl-open .fkl-case-lid { transform: rotateY(-128deg); }
.fkl-case.fkl-open .fkl-disc { transform: translateZ(calc(46 * var(--fkc-u))) translateX(calc(40 * var(--fkc-u))) rotate(200deg); }
.fkl-case-front img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.fkl-case-fb { position: absolute; inset: 0; display: grid; place-items: center; padding: calc(20 * var(--fkc-u)); text-align: center; color: var(--fkc-ink-2); font-size: var(--fkc-label); }
.fkl-case-spine { position: absolute; top: 0; left: 0; width: calc(28 * var(--fkc-u)); height: 100%; background: #08090c; transform-origin: left center; transform: rotateY(90deg); }
.fkl-flow-cap { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; align-items: center; gap: calc(6 * var(--fkc-u)); text-align: center; }
.fkl-flow-t { font-size: var(--fkc-h3); font-weight: 600; color: var(--fkc-ink); }
.fkl-flow-m { font-size: var(--fkc-body); color: var(--fkc-ink-2); }
body.reduce-motion .fkl-case, body.reduce-motion .fkl-case-lid, body.reduce-motion .fkl-disc { transition: none; }`;
    document.head.appendChild(st);
  }

  const lib3dOn = st => !!(st && st.ctx && st.ctx.lib3dOn && st.ctx.lib3dOn());
  const inGames = st => !!st && (st.view === 'grid' || st.view === 'favorites');
  const active = st => on && !!h && lib3dOn(st) && inGames(st);
  const flowEl = st => st && st.host && st.host.querySelector('.fkl-flow');

  // rodapé (docs/CONSOLE-ESCALA-TIPOGRAFIA.md): A, X, analógico direito, Y e B; com a caixa aberta, X e B fecham
  const hints = (open, backWord) => open
    ? `ok:${t('Abrir jogo')};x:${t('Fechar caixa')};rs:${t('Girar')};back:${t('Fechar caixa')}`
    : `ok:${t('Abrir jogo')};x:${t('Abrir caixa')};rs:${t('Girar')};y:${t('Ver em grade')};back:${esc(backWord)}`;

  // a caixa da frente ganha verso, borda, bandeja e disco; as do lado ficam só com capa e lombada (fileira leve)
  function dress(el, g, cov) {
    if (el.querySelector('.fkl-case-back')) return;
    const art = (g && g.art) || {};
    const back = document.createElement('span');
    back.className = 'fkl-case-back';
    if (art.back || cov) back.style.backgroundImage = `url(${JSON.stringify(art.back || cov)})`;
    back.innerHTML = `<span>${esc(g && g.title)}</span>`;
    const edge = document.createElement('span');
    edge.className = 'fkl-case-edge';
    const tray = document.createElement('span');
    tray.className = 'fkl-case-in';
    const disc = document.createElement('span');
    disc.className = 'fkl-disc';
    if (art.disc || cov) disc.style.backgroundImage = `url(${JSON.stringify(art.disc || cov)})`;
    tray.appendChild(disc);
    el.append(tray, back, edge);
  }

  // pose da caixa da frente: o giro do analógico e, aberta, um leve ângulo para a tampa e o disco aparecerem
  function pose(st, el) {
    const r = (st.flowRot || 0) + (st.flowOpen ? 22 : 0);
    el.style.transform = `translateX(-50%) translateZ(calc(120 * var(--fkc-u))) rotateY(${r}deg)`;
    el.classList.toggle('fkl-open', !!st.flowOpen);
  }

  function setOpen(st, open) {
    st.flowOpen = open;
    if (open) st.flowRot = Math.round((st.flowRot || 0) / 360) * 360; // abre de frente, como saiu da prateleira
    const box = flowEl(st);
    const el = box && box.querySelector('.fkl-case.is-front');
    if (el) { el.classList.remove('is-turning'); pose(st, el); }
    if (box) box.setAttribute('data-fx-hints', hints(open, box.getAttribute('data-fx-back') || t('Voltar')));
  }

  // analógico direito (contínuo, graus por quadro) e tecla R (passo de 90 graus): gira só a caixa da frente
  function spin(deg, step) {
    const st = cur;
    if (!active(st) || st.flowOpen) return false;
    const f = st.engine && st.engine.focused();
    if (!f || !f.classList || !f.classList.contains('fkl-flow')) return false;
    const el = f.querySelector('.fkl-case.is-front');
    if (!el) return false;
    st.flowRot = step ? Math.round(((st.flowRot || 0) + deg) / 90) * 90 : (st.flowRot || 0) + deg;
    el.classList.toggle('is-turning', !step); // no analógico a caixa segue o dedo, sem a transição atrasar
    pose(st, el);
    return true;
  }

  // no lugar da grade (gridHtml); backWord é o que o B faz ali
  function html(st, backWord, title) {
    return `<div class="fkl-flow" tabindex="0" role="listbox" aria-label="${esc(t('Jogos de {title} em 3D', { title }))}" data-fx data-fx-group="content" data-fx-id="lib-flow" data-fx-default
      data-fx-hints="${hints(false, backWord)}" data-fx-back="${esc(backWord)}"><div class="fkl-flow-stage"></div><div class="fkl-flow-cap"><span class="fkl-flow-t"></span><span class="fkl-flow-m"></span></div></div>`;
  }

  // as caixas do lugar: as que continuam só mudam de posição (a CSS anima), as que saem da janela somem, as novas entram
  function paint(st) {
    const box = flowEl(st);
    if (!box || !h) return;
    cur = st;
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
        el.innerHTML = `<span class="fkl-case-lid"><span class="fkl-case-front">${root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) /* [FORK] CONSOLE-AJUSTES 4: capa padrão no 3D */ : `<span class="fkl-case-fb">${esc(g.title)}</span>`}${cov ? `<img src="${esc(cov)}" alt="" decoding="async" onerror="this.remove()">` : ''}</span><span class="fkl-case-lin"></span></span><span class="fkl-case-spine"></span>`;
        el.addEventListener('click', () => { const fi = Number(el.getAttribute('data-fi')); if (fi === st.flowIdx) h.openGame(fi); else go(st, fi); });
        stage.appendChild(el);
      }
      const d = k - i, a = Math.abs(d), sg = Math.sign(d);
      if (d === 0) {
        dress(el, st.games[k], (el.querySelector('.fkl-case-front img') || {}).src || '');
        el.classList.remove('is-turning');
        pose(st, el);
      } else {
        el.classList.remove('fkl-open', 'is-turning');
        el.style.transform = `translateX(calc(-50% + ${sg * (150 + a * 105)} * var(--fkc-u))) translateZ(calc(${-a * 30} * var(--fkc-u))) rotateY(${-sg * 58}deg)`;
      }
      el.style.zIndex = String(100 - a);
      el.classList.toggle('is-front', d === 0);
    }
    const g = st.games[i];
    const stats = (st.ctx.getGameStats && st.ctx.getGameStats()) || {};
    const sh = st.gameShelves && st.gameShelves[i];
    const hrs = g ? h.fmtHours(stats[g.id] && stats[g.id].totalSec) : '';
    box.querySelector('.fkl-flow-t').textContent = g ? g.title : '';
    box.querySelector('.fkl-flow-m').textContent = [g && (g._platName || (sh && sh.name)), hrs, t('{i} de {n}', { i: i + 1, n })].filter(Boolean).join(' · ');
    box.setAttribute('aria-label', g ? t('{title}, {i} de {n}', { title: g.title, i: i + 1, n }) : t('Jogos em 3D'));
  }

  function go(st, k) {
    if (!st || !st.games.length) return;
    const to = Math.max(0, Math.min(st.games.length - 1, k));
    if (to === st.flowIdx) return;
    st.flowIdx = to;
    if (st.flowOpen) setOpen(st, false);
    st.flowRot = 0; // a próxima caixa chega de frente
    paint(st);
  }

  // as teclas com a fileira em foco; o resto (cima, X, B, LT/RT) segue para a Biblioteca
  function handle(st, act) {
    const f = st && st.engine && st.engine.focused();
    if (!f || !f.classList || !f.classList.contains('fkl-flow')) return false;
    if (act === 'left' || act === 'right') { go(st, st.flowIdx + (act === 'right' ? 1 : -1)); return true; }
    if (act === 'ok') { h.openGame(st.flowIdx); return true; }
    if (act === 'x') { setOpen(st, !st.flowOpen); return true; }
    if (act === 'back' && st.flowOpen) { setOpen(st, false); return true; }
    return act === 'down';
  }

  function focusFlow(st) {
    const el = flowEl(st);
    if (el && st.engine) st.engine.focus(el);
  }

  // Y: nas lombadas abre a plataforma já em 3D; nos jogos troca entre grade e 3D, no mesmo jogo
  function toggle(st, helpers) {
    h = helpers;
    st.flowOpen = false; // grade e 3D sempre começam com a caixa fechada e de frente
    st.flowRot = 0;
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

  const api = { active, html, paint, handle, toggle, spin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_LIB3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
