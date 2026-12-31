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
    const lk = document.createElement('link');
    lk.id = 'fkLib3dCss';
    lk.rel = 'stylesheet';
    lk.href = 'fork/theme/console-lib3d.css';
    document.head.appendChild(lk);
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
