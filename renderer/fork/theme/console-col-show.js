'use strict';
// [FORK] Vitrine das coleções no tema Console (docs/COLECOES-DESTAQUE-PLAN.md, fatia 1): a coleção em foco toma a tela.
// Carregado sob demanda por console-collections.js, que continua dono dos dados, do editor e da grade "Todas as coleções".
(function (root) {
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k;
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const MAX_COVERS = 12;   // o resto fica em Ver tudo
  const MAX_DOTS = 24;     // com mais coleções, a posição vira texto (3 de 40)
  const SETTLE_MS = 110;   // segurando o direcional, capas e fundo só entram quando a pessoa para
  const BG_W = 160, BG_H = 90;

  // Letra e ícone de cada tema. Só o nome da coleção usa estas fontes (exceção D3 do guia.md, 2.1).
  const THEMES = {
    fighting: ['Bangers', 'glove'], rpg: ['Cinzel Decorative', 'sword'], racing: ['Racing Sans One', 'flag'], horror: ['Creepster', 'skull'],
    shooter: ['Black Ops One', 'aim'], platformer: ['Press Start 2P', 'stick'], 'action-adventure': ['Unbounded', 'compass'], 'resident-evil': ['Syne', 'virus']
  };
  // Franquias conhecidas, pelo nome: desenho genérico do assunto, nunca o símbolo da marca.
  const FRANCHISES = [
    [/resident evil|biohazard/, 'Syne', 'virus'], [/medal of honor/, 'Black Ops One', 'medal'], [/spider.?man|homem.?aranha/, 'Bangers', 'web'],
    [/avatar/, 'DM Serif Display', 'wind'], [/dragon ?ball/, 'Bangers', 'orb'], [/grand theft|\bgta\b/, 'Lilita One', 'car'],
    [/god of war/, 'Cinzel Decorative', 'axe'], [/mortal kombat/, 'Black Ops One', 'flame'], [/street fighter|tekken|king of fighters/, 'Bangers', 'glove'],
    [/mario/, 'Lilita One', 'star'], [/sonic/, 'Racing Sans One', 'bolt'], [/zelda|dark souls|elden/, 'Cinzel Decorative', 'shield'],
    [/final fantasy|kingdom hearts/, 'Cinzel Decorative', 'gem'], [/call of duty|battlefield|halo|metal gear/, 'Black Ops One', 'aim'],
    [/need for speed|gran turismo|forza|midnight club|burnout/, 'Racing Sans One', 'car'], [/fifa|\bpes\b|winning eleven|nba/, 'Bungee', 'ball'],
    [/silent hill|fatal frame|castlevania/, 'Creepster', 'skull'], [/tomb raider|uncharted|assassin/, 'Unbounded', 'compass'], [/pok[eé]mon|digimon/, 'Lilita One', 'bolt']
  ];
  const STAR = (x, y, r) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = Math.PI * (i / 5 - .5), q = i % 2 ? r * .45 : r; return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }).join('L') + 'z';
  const ICONS = {
    glove: '<path d="M7 17v-3.5C5.2 12.8 4 11.2 4 9.2 4 6.3 6.3 4 9.2 4h5.3C17.5 4 20 6.4 20 9.4c0 2.6-1 4.6-2.5 6.1V17z"/><path d="M7 17h10.5v3.5H7zM9.5 9.5h3.2a2 2 0 0 1 0 4H9.5"/>',
    sword: '<path d="M7.3 13.3 15.7 4.5h3.8v3.8l-8.8 8.4M5 11.5l7.5 7.5M8.3 15.7 4 20M16.5 7.5l-6 6"/>',
    flag: '<path d="M5 21V4h14.5v10.5H5"/><path fill="currentColor" stroke="none" d="M5 4h4.8v3.5H5zM14.7 4h4.8v3.5h-4.8zM9.8 7.5h4.9V11H9.8zM5 11h4.8v3.5H5zM14.7 11h4.8v3.5h-4.8z"/>',
    skull: '<path d="M12 3.5c-4.7 0-8 3.2-8 7.3 0 2.7 1.4 4.6 3.5 5.7v4h9v-4c2.1-1.1 3.5-3 3.5-5.7 0-4.1-3.3-7.3-8-7.3z"/><circle cx="9" cy="11" r="1.7"/><circle cx="15" cy="11" r="1.7"/><path d="M12 14v1.5M10.5 20.5v-2M13.5 20.5v-2"/>',
    aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2.5v6M12 15.5v6M2.5 12h6M15.5 12h6"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
    stick: '<circle cx="12" cy="5.8" r="2.8"/><path d="M12 8.6v5.9M4 14.5h16v5.5H4zM7.5 17.3h2.5M15.5 17.3h1"/>',
    compass: '<circle cx="12" cy="12" r="8.7"/><path d="m16 8-2.3 5.7L8 16l2.3-5.7z"/>',
    virus: '<circle cx="12" cy="12" r="4.7"/><path d="M12 7.3V3.5M12 20.5v-3.8M7.3 12H3.5M20.5 12h-3.8M8.7 8.7 6 6M18 18l-2.7-2.7M15.3 8.7 18 6M6 18l2.7-2.7"/><circle cx="10.5" cy="11" r=".6" fill="currentColor"/><circle cx="13.5" cy="13" r=".6" fill="currentColor"/>',
    medal: `<path d="M8.8 10.3 6 3.5h4l2 5 2-5h4l-2.8 6.8"/><circle cx="12" cy="15" r="5.7"/><path d="${STAR(12, 15.1, 2.7)}"/>`,
    web: '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/><path d="M12 6.5c1.1 1.1 2.3 1.6 3.9 1.6 0 1.6.5 2.8 1.6 3.9-1.1 1.1-1.6 2.3-1.6 3.9-1.6 0-2.8.5-3.9 1.6-1.1-1.1-2.3-1.6-3.9-1.6 0-1.6-.5-2.8-1.6-3.9 1.1-1.1 1.6-2.3 1.6-3.9 1.6 0 2.8-.5 3.9-1.6z"/>',
    wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h6.5a2 2 0 1 1-2 2"/>',
    orb: `<circle cx="12" cy="12" r="8.7"/><path d="${STAR(12, 12.3, 4.4)}"/>`,
    car: '<path d="M4 16.5v-4l2-5a2 2 0 0 1 1.9-1.3h8.2A2 2 0 0 1 18 7.5l2 5v4zM4 12.5h16M6 16.5V19M18 16.5V19M7 14.5h1.5M15.5 14.5H17"/>',
    axe: '<path d="M5.5 20.5 15 6.5"/><path d="M12.5 5c3.3-2 6.7-1.2 8.5 2-2.3.4-3.7 1.7-4.3 4.5L11.2 7z"/>',
    flame: '<path d="M12.3 3c.4 3.5 5.7 5.3 5.7 10.6a6 6 0 0 1-12 0c0-2.3 1.1-3.8 2.4-5 .3 1.6.9 2.5 1.8 3 0-3 .3-6.1 2.1-8.6z"/><path d="M12 19.5a2.4 2.4 0 0 1-2.4-2.5c0-1.4 1.2-2 2.4-3.5 1.2 1.5 2.4 2.1 2.4 3.5a2.4 2.4 0 0 1-2.4 2.5z"/>',
    star: `<path d="${STAR(12, 12.6, 9)}"/>`,
    bolt: '<path d="M13.5 3 5 13.5h6L10 21l8.5-10.5h-6z"/>',
    shield: '<path d="m12 3.3 7.3 2.6v5.6c0 4.4-3 7.5-7.3 9.2-4.3-1.7-7.3-4.8-7.3-9.2V5.9zM12 3.3v17.4M4.7 11h14.6"/>',
    gem: '<path d="M12 3l6 6-6 12L6 9zM6 9h12M12 3 9.5 9 12 21l2.5-12z"/>',
    ball: '<circle cx="12" cy="12" r="8.7"/><path d="m12 8.5 3.4 2.5-1.3 4H9.9l-1.3-4zM12 8.5V3.5M15.4 11l4.9-1.5M14.1 15l3 4M9.9 15l-3 4M8.6 11 3.7 9.5"/>'
  };
  const icon = k => (ICONS[k] ? `<svg class="fkcv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>` : ico('collections').replace('fkc-inline-ico', 'fkcv-ico'));
  // Franquia conhecida manda; depois o tema da coleção pronta ou o gênero da maioria; sem nada disso, a letra do Console.
  function styleOf(col, theme) {
    const f = col.kind === 'genre' ? null : FRANCHISES.find(x => x[0].test(norm(col.name)));
    const [font, ic] = f ? [f[1], f[2]] : THEMES[theme] || ['', ''];
    return { font, icon: ic };
  }
  const GENRES = ['fighting', 'racing', 'horror', 'rpg', 'platformer', 'shooter', 'action-adventure'];

  const listOf = v => (Array.isArray(v) ? v : String(v || '').split(/[;|,/]/)).map(norm).filter(Boolean);

  // Coleção pronta usa o próprio tema; franquia usa o gênero mais comum dos jogos dela; sem maioria, letra padrão.
  function themeOf(col, entries, presets) {
    if (col && THEMES[col.presetKey]) return col.presetKey;
    const defs = GENRES.map(k => (presets || []).find(p => p.key === k)).filter(p => p && Array.isArray(p.matchGenres));
    const votes = {};
    for (const e of entries || []) {
      const g = listOf(e.game && e.game.info && e.game.info.genres);
      const hit = defs.find(p => p.matchGenres.some(m => g.includes(norm(m))));
      if (hit) votes[hit.key] = (votes[hit.key] || 0) + 1;
    }
    const best = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
    return best && votes[best] * 2 >= entries.length ? best : '';
  }

  // P3: jogados há menos tempo primeiro; o resto segue na ordem em que chegou (alfabética).
  function orderCovers(entries, stats) {
    const last = e => Number(stats && stats[e.game.id] && stats[e.game.id].lastMs) || 0;
    return (entries || []).map((e, i) => ({ e, i, at: last(e) })).sort((a, b) => b.at - a.at || a.i - b.i).slice(0, MAX_COVERS).map(x => x.e);
  }

  // Fundo provisório: arte da coleção ou capa que já está no disco; da internet só se não houver outra.
  function bgUrlOf(col, covers, coverOf) {
    if (col.coverUrl) return col.coverUrl;
    const urls = covers.map(e => coverOf(e.game)).filter(Boolean);
    return urls.find(u => !/^https?:/i.test(u)) || urls[0] || '';
  }

  let cur = null;             // { o, wrap, id, items, timer, off }
  const themes = new Map();   // id da coleção → tema, enquanto a lista de jogos for a mesma
  const canvases = new Map(); // id + endereço → fundo já desfocado (160 x 90)

  const colOf = id => cur && cur.o.cols.find(c => c.id === id);
  const hintsOf = ok => `ok:${ok};ud:${t('Trocar coleção')};x:${t('Editar e capa')};y:${t('Nova coleção')};ltrt:${t('Aba')};back:${t('Ir para a barra')}`;
  function dataOf(col, o) {
    const entries = o.entriesOf(col);
    const key = `${col.id}|${col.presetKey || ''}|${entries.length}`;
    if (!themes.has(key)) { if (themes.size > 300) themes.clear(); themes.set(key, themeOf(col, entries, o.presets)); }
    return { entries, theme: themes.get(key) };
  }

  function textHtml(col, d, o) {
    const n = d.entries.length, pos = o.cols.indexOf(col) + 1, total = o.cols.length;
    const look = styleOf(col, d.theme);
    return `${icon(look.icon)}<h1 class="fkcv-name"${look.font ? ` style="font-family:'${look.font}',var(--fkc-font)"` : ''}>${esc(col.name)}</h1>
      <p class="fkcv-tag">${t('Coleção em destaque')}</p>
      ${col.description ? `<p class="fkcv-desc">${esc(col.description)}</p>` : ''}
      <p class="fkcv-count">${ico('game')}<span>${t({ one: '1 jogo', other: '{n} jogos' }, { n })}</span>${total > MAX_DOTS ? `<span class="fkcv-pos">${t('{n} de {total}', { n: pos, total })}</span>` : ''}</p>`;
  }

  // Posição entre as coleções, na margem: mostra que há mais para cima e para baixo e aceita o clique do mouse.
  function dotsHtml(o, id) {
    if (o.cols.length < 2 || o.cols.length > MAX_DOTS) return '';
    return `<nav class="fkcv-dots" aria-label="${t('Coleções')}">${o.cols.map(c => `<button type="button" tabindex="-1" class="fkcv-dot${c.id === id ? ' is-on' : ''}" data-cs-go="${esc(c.id)}" aria-label="${esc(c.name)}" title="${esc(c.name)}"></button>`).join('')}</nav>`;
  }

  function coversHtml(covers, o) {
    if (!covers.length) return `<p class="fkcv-none">${t('Nenhum jogo nesta coleção ainda.')}</p>`;
    const DC = root.FORK_DEFAULT_COVERS;
    return covers.map((e, i) => {
      const u = o.coverOf(e.game);
      return `<button type="button" class="fkcv-cover" role="listitem" data-cs-cover="${i}" data-fx data-fx-group="content" data-fx-id="cs-${esc(e.game.id)}"
        data-fx-hints="${hintsOf(t('Abrir jogo'))}" aria-label="${esc(e.game.title)}">${DC ? DC.html(e.game.title) : `<span class="fkl-cover-fallback">${esc(e.game.title)}</span>`}${u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</button>`;
    }).join('');
  }

  const pickId = o => (o.cols.some(c => c.id === o.showId) ? o.showId : (o.cols[0] && o.cols[0].id) || '');

  function html(o) {
    const id = pickId(o);
    const col = o.cols.find(c => c.id === id);
    if (!col) return '';
    const d = dataOf(col, o);
    return `<div class="fkcv">
      <div class="fkcv-bg" aria-hidden="true"><div class="fkcv-bg-l"></div><div class="fkcv-bg-l"></div><div class="fkcv-veil"></div></div>
      ${dotsHtml(o, id)}
      <section class="fkcv-copy">
        <div class="fkcv-text" aria-live="polite">${textHtml(col, d, o)}</div>
        <div class="fkcv-acts">
          <button type="button" class="fkcol-btn-primary fkcv-btn" data-cs-open data-fx data-fx-group="content" data-fx-id="cs-open" data-fx-default data-fx-hints="${hintsOf(t('Ver tudo'))}">${t('Ver tudo')}</button>
          <button type="button" class="fkcol-btn-ghost fkcv-btn" data-cs-all data-fx data-fx-group="content" data-fx-id="cs-all" data-fx-hints="${hintsOf(t('Todas as coleções'))}">${t('Todas as coleções')}</button>
        </div>
      </section>
      <div class="fkcv-covers" role="list" aria-label="${t('Jogos de {nome}', { nome: esc(col.name) })}">${coversHtml(orderCovers(d.entries, o.stats), o)}</div>
    </div>`;
  }

  // O nome fica numa linha só até 66; daí para baixo quebra em duas, para a letra não ficar miúda.
  function fitName(el) {
    if (!el) return;
    const put = s => { el.style.fontSize = `calc(${s} * var(--fkc-u))`; };
    el.classList.add('is-one');
    put(116);
    const s = Math.floor(116 * Math.min(1, el.clientWidth / Math.max(1, el.scrollWidth)) * 0.99);
    if (s >= 66 || !/\s/.test(el.textContent.trim()) && s >= 30) { put(s); return; } // uma palavra só nunca quebra no meio
    el.classList.remove('is-one');
    el.style.overflowWrap = 'normal'; // palavra que não cabe estoura a medida, em vez de quebrar
    for (const n of [76, 66, 58, 50, 42]) {
      put(n);
      if (el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight <= parseFloat(getComputedStyle(el).fontSize) * 2.35) return;
    }
    el.style.overflowWrap = '';
  }

  function drawBg(im) {
    const c = document.createElement('canvas');
    c.width = BG_W; c.height = BG_H;
    const x = c.getContext('2d');
    // desfoca uma vez só, aqui; um filtro no CSS custaria a cada quadro numa tela inteira
    x.filter = 'blur(4px) saturate(1.35) brightness(1.2)';
    const s = Math.max((BG_W + 24) / im.naturalWidth, (BG_H + 24) / im.naturalHeight);
    const w = im.naturalWidth * s, h = im.naturalHeight * s;
    x.drawImage(im, (BG_W - w) / 2, Math.max(BG_H + 12 - h, (BG_H - h) * 0.35), w, h);
    return c;
  }

  function showBg(col, canvas) {
    const layers = cur.wrap.querySelectorAll('.fkcv-bg-l');
    if (layers.length < 2) return;
    if (canvas && canvas.parentNode && canvas.parentNode.classList.contains('on')) return; // já é o fundo na tela
    const next = layers[layers[0].classList.contains('on') ? 1 : 0];
    const prev = next === layers[0] ? layers[1] : layers[0];
    next.style.background = col.cardBg || '';
    next.replaceChildren(...(canvas ? [canvas] : []));
    next.classList.add('on');
    prev.classList.remove('on');
  }

  function paintBg(col, covers) {
    const mine = cur, id = col.id;
    const url = bgUrlOf(col, covers, cur.o.coverOf);
    const key = `${id}|${url}`;
    if (!url || canvases.has(key)) { showBg(col, canvases.get(key)); return; }
    const im = new root.Image();
    im.src = url;
    im.decode().then(() => drawBg(im), () => null).then(c => {
      if (c) { if (canvases.size > 40) canvases.clear(); canvases.set(key, c); }
      if (cur === mine && cur.id === id) showBg(col, c);
    }).catch(e => console.warn('[fork:col-show] fundo falhou:', e && e.message));
  }

  function paintRest(col, d) {
    cur.timer = null;
    const box = cur.wrap.querySelector('.fkcv-covers');
    cur.covers = orderCovers(d.entries, cur.o.stats);
    if (box) {
      box.innerHTML = coversHtml(cur.covers, cur.o);
      box.scrollLeft = 0;
      box.setAttribute('aria-label', t('Jogos de {nome}', { nome: col.name }));
      box.classList.remove('is-wait');
    }
    paintBg(col, cur.covers);
  }

  function select(id) {
    const col = colOf(id);
    if (!col || cur.id === id) return;
    // as capas em foco vão sair da tela: o foco volta a Ver tudo antes
    const eng = cur.o.engine, f = eng && eng.focused();
    if (f && f.closest('.fkcv-covers')) eng.focus(cur.wrap.querySelector('[data-cs-open]'), 'restore');
    const now = Date.now(), quick = now - (cur.at || 0) < 260;
    cur.at = now;
    cur.id = id;
    cur.o.onShow(id);
    const d = dataOf(col, cur.o);
    cur.wrap.querySelectorAll('.fkcv-dot').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-cs-go') === id));
    // só o texto troca: Ver tudo continua o mesmo botão e o foco não se perde
    const text = cur.wrap.querySelector('.fkcv-text');
    text.innerHTML = textHtml(col, d, cur.o);
    fit(cur);
    if (cur.timer) clearTimeout(cur.timer);
    if (!quick) { paintRest(col, d); return; }
    const box = cur.wrap.querySelector('.fkcv-covers');
    if (box) box.classList.add('is-wait'); // capas da coleção anterior não ficam ao lado do nome novo
    cur.timer = setTimeout(() => { if (cur && cur.id === id) paintRest(col, d); }, SETTLE_MS);
  }

  // Mede o nome agora e de novo quando a letra do tema chegar do disco (só na primeira vez de cada uma).
  function fit(mine) {
    const el = mine.wrap.querySelector('.fkcv-name');
    fitName(el);
    const fam = el && el.style.fontFamily.split(',')[0];
    if (!fam || !document.fonts || !document.fonts.load || document.fonts.check(`24px ${fam}`)) return;
    document.fonts.load(`24px ${fam}`).then(() => { if (cur === mine) fitName(mine.wrap.querySelector('.fkcv-name')); })
      .catch(e => console.warn('[fork:col-show] fonte falhou:', e && e.message));
  }

  // Coleção vizinha; false na ponta. Vale para o controle, as setas e a roda do mouse.
  function step(d) {
    const i = cur.o.cols.findIndex(c => c.id === cur.id) + d;
    if (i < 0 || i >= cur.o.cols.length) return false;
    const eng = cur.o.engine, open = cur.wrap.querySelector('[data-cs-open]');
    if (eng && eng.focused() !== open) eng.focus(open, 'restore');
    select(cur.o.cols[i].id);
    return true;
  }

  function bind(wrap, o) {
    destroy();
    const id = pickId(o);
    const col = o.cols.find(c => c.id === id);
    if (!wrap.querySelector('.fkcv') || !col) return;
    cur = { o, wrap, id, timer: null, at: 0, wheel: 0, covers: orderCovers(dataOf(col, o).entries, o.stats) };
    const mine = cur;
    o.onShow(id);
    wrap.querySelector('.fkcv').addEventListener('click', ev => {
      if (cur !== mine) return;
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-cs-all')) o.openAll();
      else if (b.hasAttribute('data-cs-open')) o.open(cur.id);
      else if (b.hasAttribute('data-cs-cover')) { const e = cur.covers[Number(b.getAttribute('data-cs-cover'))]; if (e) o.openGame(e); }
      else if (b.hasAttribute('data-cs-go')) select(b.getAttribute('data-cs-go'));
    });
    wrap.querySelector('.fkcv').addEventListener('wheel', ev => {
      const now = Date.now();
      if (cur !== mine || Math.abs(ev.deltaY) < 8 || Math.abs(ev.deltaY) < Math.abs(ev.deltaX) || now - mine.wheel < 280) return;
      const row = ev.target.closest('.fkcv-covers');
      if (row && row.scrollWidth > row.clientWidth + 1) { row.scrollBy({ left: ev.deltaY }); return; } // sobre as capas, a roda anda nelas
      mine.wheel = now;
      step(ev.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    fit(mine);
    paintBg(col, cur.covers);
  }

  // Cima e baixo trocam a coleção; na primeira, cima sai para as ferramentas da aba ('bar' quando não há nenhuma).
  // Esquerda e direita andam em Ver tudo, Todas as coleções e nas capas, sem sair da linha.
  function handle(act) {
    if (!cur) return false;
    const eng = cur.o.engine, f = eng && eng.focused();
    if (!f || !f.closest('.fkcv')) return false;
    if (act === 'down') { step(1); return true; }
    if (act === 'up') return step(-1) || eng.enterGroup('lib-tabs') || 'bar';
    if (act !== 'left' && act !== 'right') return false;
    const els = [...cur.wrap.querySelectorAll(cur.timer ? '.fkcv-btn' : '.fkcv-btn, .fkcv-cover')];
    const to = els[els.indexOf(f) + (act === 'right' ? 1 : -1)];
    if (to) eng.focus(to);
    return true;
  }

  function destroy() {
    if (!cur) return;
    if (cur.timer) clearTimeout(cur.timer);
    cur = null;
  }

  const api = { html, bind, handle, destroy, themeOf, orderCovers, bgUrlOf, styleOf, THEMES, FRANCHISES, ICONS, MAX_COVERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_COL_SHOW = api;
})(typeof window !== 'undefined' ? window : globalThis);
