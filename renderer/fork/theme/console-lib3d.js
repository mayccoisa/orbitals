'use strict';
// [FORK] Capas 3D na Biblioteca do Console (docs/BIBLIOTECA-3D-PLAN.md). O Y troca a grade de jogos por uma fileira de
// caixas em 3D com arte de fundo do jogo, metadados no canto superior esquerdo e reflexo no piso: abas, título, Ordenar
// e as barras de cima e de baixo ficam como estão. Y de novo volta para a grade no mesmo jogo. Liga e desliga em
// Configurações (ui.lib3d). Carregado só no primeiro Y (console-library.js), para a Biblioteca não pesar na abertura.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIDE = 8; // caixas desenhadas de cada lado da do meio: 3000 jogos nunca viram 3000 caixas
  let on = false; // a escolha vale até o app fechar
  let h = null; // ajudantes da Biblioteca: render, openPlatform, openGame, realArtOf, fmtHours, platLogoOf, coverOf
  let cur = null; // o estado da Biblioteca da última pintura: o analógico direito gira por ele (spin)
  const DEPTH = 26; // espessura da caixa em --fkc-u, a mesma da lombada

  // Cor sutil da moldura/lombada do estojo conforme a plataforma (mantém legibilidade no tema Console Obsidian)
  function caseTintOf(platId) {
    const id = String(platId || '').toLowerCase();
    if (id === 'sw' || id === 'sw2' || id === 'switch' || id === 'switch2') return '#d92626';
    if (id === 'ps4' || id === 'ps5' || id === 'ps2' || id === 'ps3' || id === 'psp' || id === 'psv') return '#1d4ed8';
    if (id === 'x360' || id === 'xbox' || id === 'xb1' || id === 'xsx') return '#15803d';
    if (id === 'gc') return '#5b21b6';
    if (id === 'wiiu') return '#0284c7';
    if (id === 'wii') return '#cbd5e1';
    return '';
  }

  function css() {
    if (document.getElementById('fkLib3dCss')) return;
    const st = document.createElement('style');
    st.id = 'fkLib3dCss';
    st.textContent = `
.fkl-flow { position: relative; height: calc(680 * var(--fkc-u)); margin-top: calc(12 * var(--fkc-u)); margin-inline: calc(var(--fkc-gutter, 0px) * -1); border-radius: calc(20 * var(--fkc-u)); perspective: calc(1650 * var(--fkc-u)); overflow: hidden; background: #090b10; box-shadow: inset 0 1px 0 rgba(255,255,255,.08); }
.fkc .fkl-flow.fx-focus, .fkc .fkl-flow:focus, .fkc .fkl-flow[data-fx].fx-focus:focus, .fkc .fkl-flow:focus-visible { outline: none; box-shadow: inset 0 1px 0 rgba(255,255,255,.08); }

/* Arte de fundo do jogo selecionado (duas camadas em crossfade, igual ao Início) */
.fkl-flow-bg { position: absolute; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.fkl-flow-bg-layer { position: absolute; inset: 0; opacity: 0; transition: opacity .42s ease-out; }
.fkl-flow-bg-layer.on { opacity: 1; }
.fkl-flow-bg.is-instant .fkl-flow-bg-layer { transition: none; }
.fkl-flow-scrim { position: absolute; inset: 0; z-index: 1; pointer-events: none;
  background:
    linear-gradient(108deg, rgba(8, 10, 15, .86) 0%, rgba(8, 10, 15, .48) 38%, rgba(8, 10, 15, .14) 76%, rgba(8, 10, 15, .36) 100%),
    linear-gradient(180deg, rgba(8, 10, 15, .52) 0%, rgba(8, 10, 15, .08) 34%, rgba(8, 10, 15, .34) 68%, rgba(7, 9, 13, .95) 94%, #07090d 100%); }

/* Piso escuro brilhante para o reflexo das caixas */
.fkl-flow-floor { position: absolute; left: 0; right: 0; bottom: 0; height: calc(158 * var(--fkc-u)); z-index: 2; pointer-events: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, .06) 0%, rgba(9, 11, 16, .64) 18%, rgba(7, 9, 13, .94) 100%);
  border-top: 1px solid rgba(255, 255, 255, .08); }

/* Metadados no canto superior esquerdo (estilo cinema / CoverFlow) */
.fkl-flow-cap { position: absolute; left: calc(44 * var(--fkc-u)); top: calc(28 * var(--fkc-u)); right: 42%; z-index: 5; pointer-events: none;
  display: flex; flex-direction: column; align-items: flex-start; gap: calc(8 * var(--fkc-u)); text-align: left; }
.fkl-flow-stat { display: inline-flex; align-items: center; gap: calc(8 * var(--fkc-u)); padding: calc(5 * var(--fkc-u)) calc(12 * var(--fkc-u));
  border-radius: 999px; background: rgba(10, 12, 18, .58); border: 1px solid rgba(255, 255, 255, .14); backdrop-filter: blur(8px);
  font-size: var(--fkc-caption); font-weight: 500; color: rgba(243, 239, 232, .9); text-shadow: 0 1px 4px rgba(0,0,0,.6); }
.fkl-flow-stat svg { width: calc(14 * var(--fkc-u)); height: calc(14 * var(--fkc-u)); flex: none; opacity: .88; }
.fkl-flow-t { font-size: var(--fkc-h2, 32px); font-weight: 600; line-height: 1.12; letter-spacing: -.02em; color: #ffffff;
  text-shadow: 0 3px 16px rgba(0, 0, 0, .75); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.fkl-flow-m { font-size: var(--fkc-body); font-weight: 500; color: rgba(243, 239, 232, .82); text-shadow: 0 2px 10px rgba(0, 0, 0, .75); }
.fkl-flow-sub { font-size: var(--fkc-caption); color: rgba(243, 239, 232, .68); text-shadow: 0 1px 8px rgba(0, 0, 0, .75); }

/* Selo da plataforma + contador no canto inferior direito */
.fkl-flow-plat { position: absolute; right: calc(36 * var(--fkc-u)); bottom: calc(22 * var(--fkc-u)); z-index: 6; pointer-events: none;
  display: flex; flex-direction: column; align-items: flex-end; gap: calc(6 * var(--fkc-u)); }
.fkl-flow-plat-badge { display: inline-flex; align-items: center; justify-content: center; padding: calc(8 * var(--fkc-u)) calc(14 * var(--fkc-u));
  border-radius: calc(12 * var(--fkc-u)); background: rgba(12, 14, 20, .72); border: 1px solid rgba(255, 255, 255, .14); backdrop-filter: blur(10px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, .5); }
.fkl-flow-plat-badge img { max-height: calc(30 * var(--fkc-u)); max-width: calc(124 * var(--fkc-u)); object-fit: contain; display: block; }
.fkl-flow-plat-badge span { font-size: var(--fkc-caption); font-weight: 600; color: #f3efe8; letter-spacing: .04em; text-transform: uppercase; }
.fkl-flow-idx { font-size: var(--fkc-caption); font-weight: 500; color: rgba(243, 239, 232, .72); text-shadow: 0 1px 6px rgba(0,0,0,.8); }

/* Palco 3D apoiado na metade inferior (deixando o fundo do jogo respirar em cima!) */
.fkl-flow-stage { position: absolute; left: 0; right: 0; top: calc(170 * var(--fkc-u)); bottom: calc(74 * var(--fkc-u)); z-index: 4; transform-style: preserve-3d; }
.fkl-case { position: absolute; left: 50%; bottom: calc(24 * var(--fkc-u)); width: calc(268 * var(--fkc-u)); aspect-ratio: 3 / 4; cursor: pointer; transform-style: preserve-3d;
  transition: transform .24s cubic-bezier(.22, .8, .28, 1), filter .24s ease; filter: brightness(.66) saturate(.92); }
.fkl-case.is-front { filter: none; }
.fkl-case.is-turning { transition: filter .24s ease; }
.fkl-case-lid { position: absolute; inset: 0; transform-style: preserve-3d; transform-origin: left center; transition: transform .5s cubic-bezier(.3,.7,.2,1); }
.fkl-case-front { position: absolute; inset: 0; border-radius: calc(10 * var(--fkc-u)); overflow: hidden; background: var(--fkc-surface, #151821); backface-visibility: hidden;
  -webkit-box-reflect: below calc(5 * var(--fkc-u)) linear-gradient(transparent 54%, rgba(0, 0, 0, .44));
  box-shadow: 0 calc(22 * var(--fkc-u)) calc(42 * var(--fkc-u)) rgba(0, 0, 0, .72), inset 0 0 0 calc(2.5 * var(--fkc-u)) var(--fkl-case-tint, rgba(255, 255, 255, .14)), inset 0 1px 0 rgba(255, 255, 255, .32); }
.fkl-case.has-tint .fkl-case-front { padding-top: calc(12 * var(--fkc-u)); background: var(--fkl-case-tint); }
.fkl-case.has-tint .fkl-case-front::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  box-shadow: inset 0 0 0 calc(3 * var(--fkc-u)) var(--fkl-case-tint), inset 0 1px 0 rgba(255, 255, 255, .34); }
.fkl-case-lin, .fkl-case-back, .fkl-case-in { position: absolute; inset: 0; border-radius: calc(10 * var(--fkc-u)); backface-visibility: hidden; }
.fkl-case-lin { transform: rotateY(180deg); background: linear-gradient(160deg, #20232b, #121418); }
.fkl-case-back { transform: translateZ(calc(${-DEPTH} * var(--fkc-u))) rotateY(180deg); overflow: hidden; background: #0d0f13 center / cover no-repeat; }
.fkl-case-back::after { content: ""; position: absolute; inset: 0; background: rgba(8, 9, 12, .55); }
.fkl-case-back span { position: absolute; left: 0; right: 0; bottom: 0; z-index: 1; padding: calc(20 * var(--fkc-u)); color: var(--fkc-ink); font-size: var(--fkc-body); font-weight: 500; }
.fkl-case-edge { position: absolute; top: 0; left: 100%; width: calc(${DEPTH} * var(--fkc-u)); height: 100%; background: var(--fkl-case-tint, #101217); transform-origin: left center; transform: rotateY(90deg); filter: brightness(.72); }
.fkl-case-in { transform: translateZ(calc(${2 - DEPTH} * var(--fkc-u))); background: radial-gradient(circle at 50% 50%, #1d2027 0 40%, #121419 70%); transform-style: preserve-3d; opacity: 0; pointer-events: none; transition: opacity .18s ease; }
.fkl-case.fkl-open .fkl-case-in { opacity: 1; }
.fkl-disc { position: absolute; left: 7%; top: 50%; width: 86%; aspect-ratio: 1; margin-top: -43%; border-radius: 50%; transform: translateZ(calc(2 * var(--fkc-u)));
  transition: transform .6s cubic-bezier(.3,.7,.2,1) .15s; background: #c9ccd3 center / cover no-repeat; overflow: hidden; }
.fkl-disc::before { content: ""; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 30deg, rgba(255,255,255,.28), rgba(255,255,255,0) 18%, rgba(255,255,255,.22) 50%, rgba(255,255,255,0) 68%, rgba(255,255,255,.28)); }
.fkl-disc::after { content: ""; position: absolute; left: 50%; top: 50%; width: 30%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%;
  background: radial-gradient(circle, #0d0f13 0 32%, rgba(220,224,232,.9) 33% 44%, rgba(160,165,175,.55) 45% 100%); }
.fkl-case.fkl-open .fkl-case-lid { transform: rotateY(-128deg); }
.fkl-case.fkl-open .fkl-disc { transform: translateZ(calc(46 * var(--fkc-u))) translateX(calc(40 * var(--fkc-u))) rotate(200deg); }
.fkl-case-front img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.fkl-case.has-tint .fkl-case-front img { top: calc(10 * var(--fkc-u)); height: calc(100% - 10 * var(--fkc-u)); }
.fkl-case-fb { position: absolute; inset: 0; display: grid; place-items: center; padding: calc(20 * var(--fkc-u)); text-align: center; color: var(--fkc-ink-2); font-size: var(--fkc-label); }
.fkl-case-spine { position: absolute; top: 0; left: 0; width: calc(${DEPTH} * var(--fkc-u)); height: 100%; background: var(--fkl-case-tint, #08090c); transform-origin: left center; transform: rotateY(90deg); filter: brightness(.82); }
body.perf-low .fkl-case-front, body.perf-handheld .fkl-case-front { -webkit-box-reflect: none; }
body.reduce-motion .fkl-case, body.reduce-motion .fkl-case-lid, body.reduce-motion .fkl-disc, body.reduce-motion .fkl-flow-bg-layer { transition: none; }`;
    document.head.appendChild(st);
  }

  const lib3dOn = st => !!(st && st.ctx && st.ctx.lib3dOn && st.ctx.lib3dOn());
  const inGames = st => !!st && (st.view === 'grid' || st.view === 'favorites');
  const active = st => on && !!h && lib3dOn(st) && inGames(st);
  const flowEl = st => st && st.host && st.host.querySelector('.fkl-flow');
  const lowFx = () => {
    const b = root.document && root.document.body;
    return !!(b && (b.classList.contains('reduce-motion') || b.classList.contains('perf-low')));
  };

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
    el.style.transform = `translateX(-50%) translateZ(calc(135 * var(--fkc-u))) scale(1.06) rotateY(${r}deg)`;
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

  function setBackdrop(box, st, url) {
    const bg = box && box.querySelector('.fkl-flow-bg');
    if (!bg || st.flowBgUrl === url) return;
    st.flowBgUrl = url;
    const layers = bg.querySelectorAll('.fkl-flow-bg-layer');
    if (layers.length < 2) return;
    const next = layers[layers[0].classList.contains('on') ? 1 : 0];
    const prev = layers[next === layers[0] ? 1 : 0];
    bg.classList.toggle('is-instant', lowFx());
    if (root.FORK_ARTE && typeof root.FORK_ARTE.por === 'function') {
      root.FORK_ARTE.por(next, url).then(ok => {
        if (!ok || st.flowBgUrl !== url) return;
        next.classList.add('on');
        prev.classList.remove('on');
      });
    } else {
      next.style.background = url ? `url("${String(url).replace(/["\\\n]/g, c => '\\' + c)}") center / cover no-repeat` : 'none';
      next.classList.add('on');
      prev.classList.remove('on');
    }
  }

  function backdropUrlOf(g, cov) {
    if (!g) return '';
    if (root.FORK_ARTE && typeof root.FORK_ARTE.melhor === 'function') {
      return root.FORK_ARTE.melhor(g, () => cov);
    }
    const a = g.art || {}, inf = g.info || {};
    return a.hero || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || cov || '';
  }

  // no lugar da grade (gridHtml); backWord é o que o B faz ali
  function html(st, backWord, title) {
    const icoInfo = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    return `<div class="fkl-flow" tabindex="0" role="listbox" aria-label="${esc(t('Jogos de {title} em 3D', { title }))}" data-fx data-fx-group="content" data-fx-id="lib-flow" data-fx-default
      data-fx-hints="${hints(false, backWord)}" data-fx-back="${esc(backWord)}">
      <div class="fkl-flow-bg" aria-hidden="true"><div class="fkl-flow-bg-layer"></div><div class="fkl-flow-bg-layer"></div></div>
      <div class="fkl-flow-scrim" aria-hidden="true"></div>
      <div class="fkl-flow-floor" aria-hidden="true"></div>
      <div class="fkl-flow-cap">
        <span class="fkl-flow-stat">${icoInfo}<span class="fkl-flow-stat-txt"></span></span>
        <span class="fkl-flow-t"></span>
        <span class="fkl-flow-m"></span>
        <span class="fkl-flow-sub"></span>
      </div>
      <div class="fkl-flow-stage"></div>
      <div class="fkl-flow-plat">
        <div class="fkl-flow-plat-badge" hidden></div>
        <span class="fkl-flow-idx"></span>
      </div>
    </div>`;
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
      const gk = st.games[k];
      const shk = st.gameShelves && st.gameShelves[k];
      if (!el) {
        const cov = root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.coverOf(gk, st.ctx) : gk.kind === 'steam' ? h.realArtOf(gk) : ((st.ctx.getCoverUrl && st.ctx.getCoverUrl(gk)) || h.realArtOf(gk)); // [FORK] ícone do .exe e fundo escolhido nunca são capa
        const tint = caseTintOf((shk && shk.id) || (gk && (gk.systemId || gk.platform)));
        el = document.createElement('div');
        el.className = 'fkl-case' + (tint ? ' has-tint' : '');
        if (tint) el.style.setProperty('--fkl-case-tint', tint);
        el.setAttribute('data-fi', String(k));
        el.innerHTML = `<span class="fkl-case-lid"><span class="fkl-case-front">${root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(gk.title) /* [FORK] CONSOLE-AJUSTES 4: capa padrão no 3D */ : `<span class="fkl-case-fb">${esc(gk.title)}</span>`}${cov ? `<img src="${esc(cov)}" alt="" decoding="async" onerror="this.remove()">` : ''}</span><span class="fkl-case-lin"></span></span><span class="fkl-case-spine"></span>`;
        el.addEventListener('click', () => { const fi = Number(el.getAttribute('data-fi')); if (fi === st.flowIdx) h.openGame(fi); else go(st, fi); });
        stage.appendChild(el);
      }
      const d = k - i, a = Math.abs(d), sg = Math.sign(d);
      if (d === 0) {
        dress(el, gk, (el.querySelector('.fkl-case-front img') || {}).src || '');
        el.classList.remove('is-turning');
        pose(st, el);
      } else {
        el.classList.remove('fkl-open', 'is-turning');
        const scale = Math.max(0.74, 0.94 - a * 0.025);
        el.style.transform = `translateX(calc(-50% + ${sg * (158 + a * 88)} * var(--fkc-u))) translateZ(calc(${-a * 36} * var(--fkc-u))) scale(${scale.toFixed(3)}) rotateY(${-sg * 56}deg)`;
      }
      el.style.zIndex = String(100 - a);
      el.classList.toggle('is-front', d === 0);
    }

    const g = st.games[i];
    const stats = (st.ctx.getGameStats && st.ctx.getGameStats()) || {};
    const gs = (g && stats[g.id]) || {};
    const sh = st.gameShelves && st.gameShelves[i];
    const hrs = g ? h.fmtHours(gs.totalSec) : '';
    const sessions = Number(gs.sessions) || 0;
    const inf = (g && g.info) || {};
    const year = inf.year || (inf.released ? String(inf.released).slice(0, 4) : '');
    const studio = inf.developer || inf.publisher || '';
    const genre = Array.isArray(inf.genres) ? inf.genres.slice(0, 2).join(' / ') : (inf.genre || '');
    const platName = (g && g._platName) || (sh && sh.name) || '';

    const frontImg = stage.querySelector('.fkl-case.is-front .fkl-case-front img');
    const frontCov = (frontImg && frontImg.getAttribute('src')) || (g && h.coverOf ? h.coverOf(g) : '') || (g && h.realArtOf ? h.realArtOf(g) : '');
    setBackdrop(box, st, backdropUrlOf(g, frontCov));

    const statParts = [];
    if (sessions > 0) statParts.push(t('Partidas: {n}', { n: sessions }));
    if (hrs) statParts.push(t('Tempo de jogo: {h}', { h: hrs }));
    const statTxt = box.querySelector('.fkl-flow-stat-txt');
    if (statTxt) statTxt.textContent = statParts.length ? statParts.join(' · ') : t('Ainda não jogado');

    box.querySelector('.fkl-flow-t').textContent = g ? g.title : '';
    box.querySelector('.fkl-flow-m').textContent = [year, studio, genre].filter(Boolean).join(' · ') || [platName, hrs, t('{i} de {n}', { i: i + 1, n })].filter(Boolean).join(' · ');
    const subEl = box.querySelector('.fkl-flow-sub');
    if (subEl) subEl.textContent = [year, studio, genre].some(Boolean) ? [platName, hrs].filter(Boolean).join(' · ') : '';

    const platBadge = box.querySelector('.fkl-flow-plat-badge');
    if (platBadge) {
      const logo = sh && h.platLogoOf ? h.platLogoOf(sh) : '';
      if (logo) {
        platBadge.hidden = false;
        platBadge.innerHTML = `<img src="${esc(logo)}" alt="${esc(platName)}">`;
      } else if (platName) {
        platBadge.hidden = false;
        platBadge.innerHTML = `<span>${esc(platName)}</span>`;
      } else {
        platBadge.hidden = true;
      }
    }
    const idxEl = box.querySelector('.fkl-flow-idx');
    if (idxEl) idxEl.textContent = n ? t('{i} de {n}', { i: i + 1, n }) : '';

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
    st.flowBgUrl = '';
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

  const api = { active, html, paint, handle, toggle, spin, caseTintOf, backdropUrlOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_LIB3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
