// [FORK] 4 capas padrão (Órbita, Horizonte, Constelação, Eclipse) para jogo sem capa ou com capa quebrada
// (CONSOLE-AJUSTES-PLAN D15). Escolha fixa por hash do nome; o fundo vira data URI uma vez por arte (4 no total),
// o nome vai por cima em HTML: nada de rede, nada de arquivo, nada de SVG novo por card.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  const ARTES = [
  { id:'orbita', nome:'Órbita', desc:'Anéis elípticos em volta de um planeta, azul ardósia. É a marca do Orbitals.',
    svg:(u)=>`<defs><radialGradient id="g${u}" cx="70%" cy="30%" r="80%"><stop offset="0" stop-color="#2f3b5c"/><stop offset="1" stop-color="#12151d"/></radialGradient></defs>
      <rect width="200" height="300" fill="url(#g${u})"/>
      <g fill="none" stroke="#9fb0d8" stroke-opacity=".28" stroke-width="1.2" transform="rotate(-24 140 90)">
        <ellipse cx="140" cy="90" rx="120" ry="34"/><ellipse cx="140" cy="90" rx="92" ry="24"/><ellipse cx="140" cy="90" rx="160" ry="48" stroke-opacity=".14"/></g>
      <circle cx="140" cy="90" r="30" fill="#5a6c99"/><circle cx="130" cy="80" r="30" fill="#7183b3" opacity=".35"/>
      <circle cx="40" cy="150" r="1.4" fill="#cfd8ee"/><circle cx="170" cy="190" r="1" fill="#cfd8ee"/><circle cx="60" cy="40" r="1" fill="#cfd8ee"/>
      <rect y="170" width="200" height="130" fill="url(#s${u})"/><defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12151d" stop-opacity="0"/><stop offset="1" stop-color="#0c0e14" stop-opacity=".95"/></linearGradient></defs>` },
  { id:'horizonte', nome:'Horizonte', desc:'Grade em perspectiva até um horizonte, verde petróleo. Lembra fliperama.',
    svg:(u)=>`<defs><linearGradient id="g${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#173a3d"/><stop offset=".55" stop-color="#0f2326"/><stop offset="1" stop-color="#0a1517"/></linearGradient></defs>
      <rect width="200" height="300" fill="url(#g${u})"/>
      <circle cx="100" cy="128" r="44" fill="#3f7d78" opacity=".55"/>
      <rect x="0" y="128" width="200" height="172" fill="#0b1a1c"/>
      <g stroke="#6fb3aa" stroke-opacity=".3" stroke-width="1">
        ${[0,1,2,3,4,5,6,7,8,9,10].map(i=>`<line x1="100" y1="128" x2="${-150+i*50}" y2="300"/>`).join('')}
        ${[134,142,154,170,192,222,262].map(y=>`<line x1="0" y1="${y}" x2="200" y2="${y}"/>`).join('')}</g>
      <rect y="190" width="200" height="110" fill="url(#s${u})"/><defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a1c" stop-opacity="0"/><stop offset="1" stop-color="#081214" stop-opacity=".95"/></linearGradient></defs>` },
  { id:'constelacao', nome:'Constelação', desc:'Estrelas ligadas por linhas finas, ameixa. Funciona bem com nome curto ou longo.',
    svg:(u)=>{ const p=[[30,50],[80,34],[120,70],[168,44],[150,118],[96,132],[52,104]];
      return `<defs><radialGradient id="g${u}" cx="30%" cy="20%" r="90%"><stop offset="0" stop-color="#43294a"/><stop offset="1" stop-color="#160f1a"/></radialGradient></defs>
      <rect width="200" height="300" fill="url(#g${u})"/>
      <polyline points="${p.map(a=>a.join(',')).join(' ')} 30,50" fill="none" stroke="#d6b2d9" stroke-opacity=".3" stroke-width="1"/>
      <line x1="120" y1="70" x2="96" y2="132" stroke="#d6b2d9" stroke-opacity=".2"/>
      ${p.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3?1.8:2.8}" fill="#f1dcf2"/>`).join('')}
      ${[[20,180],[176,170],[110,200],[60,230],[150,240]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r=".9" fill="#e7cfe9" opacity=".7"/>`).join('')}
      <rect y="170" width="200" height="130" fill="url(#s${u})"/><defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#160f1a" stop-opacity="0"/><stop offset="1" stop-color="#110b14" stop-opacity=".95"/></linearGradient></defs>` } },
  { id:'eclipse', nome:'Eclipse', desc:'Arco grande de um planeta com borda acesa, cobre queimado. O mais quente dos quatro.',
    svg:(u)=>`<defs><linearGradient id="g${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2518"/><stop offset="1" stop-color="#150e0a"/></linearGradient>
      <radialGradient id="h${u}" cx="50%" cy="50%" r="50%"><stop offset=".86" stop-color="#e0a374" stop-opacity="0"/><stop offset=".95" stop-color="#e0a374" stop-opacity=".55"/><stop offset="1" stop-color="#e0a374" stop-opacity="0"/></radialGradient></defs>
      <rect width="200" height="300" fill="url(#g${u})"/>
      <circle cx="150" cy="40" r="118" fill="url(#h${u})"/><circle cx="150" cy="40" r="104" fill="#120c09"/>
      <circle cx="34" cy="200" r="1.2" fill="#f2d9c4"/><circle cx="70" cy="250" r=".9" fill="#f2d9c4"/>
      <rect y="170" width="200" height="130" fill="url(#s${u})"/><defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#150e0a" stop-opacity="0"/><stop offset="1" stop-color="#100a07" stop-opacity=".95"/></linearGradient></defs>` },
];
  function hash(nome) { let h = 0; for (const c of String(nome || '').toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  const pick = nome => ARTES[hash(nome) % ARTES.length];
  const cache = {};
  function url(nome) {
    const a = pick(nome);
    if (!cache[a.id]) cache[a.id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice">' + a.svg(0) + '</svg>');
    return cache[a.id];
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CSS = '.fk-defcover{position:absolute;inset:0;display:flex;align-items:flex-end;background-size:cover;background-position:center}' +
    '.fk-defcover-t{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:0 10% 22%;font-weight:600;font-size:clamp(12px,1.05vw,20px);line-height:1.2;color:#f3efe8;overflow-wrap:anywhere}';
  function ensureCss() {
    if (!root.document || root.document.getElementById('fk-defcover-css')) return;
    const s = root.document.createElement('style'); s.id = 'fk-defcover-css'; s.textContent = CSS; root.document.head.appendChild(s);
  }
  function html(nome) { ensureCss(); return '<span class="fk-defcover" style="background-image:url(&quot;' + url(nome) + '&quot;)"><span class="fk-defcover-t">' + esc(nome) + '</span></span>'; }

  // [FORK] CONSOLE-AJUSTES 4: a capa de um jogo em grade, 3D, busca, coleções e perfil. Ícone do .exe nunca é capa,
  // e fundo escolhido (art.hero) também não: ele vale só como imagem de fundo e de cabeçalho. Sem ctx (desenho do
  // tile) usa só a arte que o jogo já tem; com ctx, jogo de PC passa pelo getCoverUrl. Sem capa: '' e a tela usa html().
  function coverOf(g, ctx) {
    if (!g) return '';
    const a = g.art || {};
    const s = Object.assign({}, g, { art: Object.assign({}, a, { hero: '', icon: '', front: a.madeFromIcon ? '' : a.front }) });
    const L = root.FORK_LAZY_COVERS;
    const real = () => (L && L.realArtOf ? L.realArtOf(s) : s.art.front) || '';
    if (ctx && ctx.getCoverUrl && g.kind !== 'steam') return ctx.getCoverUrl(s) || real();
    return real();
  }

  // fundo e cabeçalho do perfil: o fundo escolhido vem primeiro; capa feita do ícone do .exe não serve de imagem,
  // e jogo de PC sem arte cai no getCoverUrl
  function backdropOf(g, ctx) {
    const a = g.art || {}, inf = g.info || {};
    return a.hero || (a.madeFromIcon ? '' : a.front) || inf.bg || (inf.shots && inf.shots[0]) || (g.kind !== 'steam' && ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : '') || '';
  }

  // o jogo como está agora na biblioteca (depois de escolher capa, ícone ou fundo)
  function freshGame(id) {
    const B = root.BS_FORK_BRIDGE;
    for (const p of (B && B.getShelves && B.getShelves()) || []) {
      const g = (p.games || []).find(x => x && x.id === id);
      if (g) return g;
    }
    return null;
  }

  // capa, ícone ou fundo escolhidos com o perfil do jogo aberto (console-game.js): troca a arte sem reabrir a tela.
  // st é o estado do perfil ({ game, ctx, el }); heroOf e cssUrl vêm de lá para o fundo seguir a mesma regra.
  function refreshProfileArt(st, heroOf, cssUrl) {
    const fresh = st && freshGame(st.game.id);
    if (!fresh) return false;
    st.game = fresh;
    const hero = heroOf(st.ctx, fresh);
    const bg = st.el.querySelector('.fkg-bg');
    if (bg) bg.style.backgroundImage = hero ? cssUrl(hero) : '';
    const put = (box, src, alt) => {
      if (!box) return;
      let img = box.querySelector(':scope > img');
      if (!src) { if (img) img.remove(); return; }
      if (!img) { img = root.document.createElement('img'); img.alt = alt; img.setAttribute('onerror', 'this.remove()'); box.appendChild(img); }
      img.src = src;
    };
    const a = fresh.art || {};
    put(st.el.querySelector('.fkg-cover-box'), fresh.kind === 'steam' ? (!a.madeFromIcon && a.front) || '' : coverOf(fresh, st.ctx), t('Capa de {title}', { title: fresh.title }));
    const media = st.el.querySelector('.fkg-media-image');
    if (media && !media.querySelector('video') && !(fresh.info && fresh.info.shots && fresh.info.shots.length)) put(media, hero, t('Imagem do jogo'));
    return true;
  }

  // a grade mudou por baixo (arte nova): redesenha com draw() e devolve o foco e a rolagem de antes.
  // st é o estado da tela ({ host, engine }); usado pela grade de plataforma da biblioteca (refreshGrid).
  const SCROLLERS = '.fkl-grid, .fkh-scroll, .fkl-scroll';
  function redraw(st, draw) {
    const f = st.engine && st.engine.focused();
    const id = f && f.getAttribute('data-fx-id');
    const sc = st.host.querySelector(SCROLLERS);
    const top = sc ? sc.scrollTop : 0;
    draw();
    const sc2 = st.host.querySelector(SCROLLERS);
    if (sc2) sc2.scrollTop = top;
    const target = id && Array.from(st.host.querySelectorAll('[data-fx-id]')).find(el => el.getAttribute('data-fx-id') === id);
    if (st.engine) { if (target) st.engine.focus(target, 'restore'); else st.engine.enterGroup('content'); }
    return true;
  }

  // a CSP (script-src sem 'unsafe-inline') bloqueia o onerror="this.remove()" das capas nas grades; sem isto a capa
  // quebrada fica por cima da capa padrão com o ícone de imagem quebrada (CONSOLE-AJUSTES-PLAN 4)
  if (root.document && root.document.addEventListener && !root.__fkcImgErr) {
    root.__fkcImgErr = true;
    root.document.addEventListener('error', e => {
      const t = e.target;
      if (t && t.tagName === 'IMG' && t.getAttribute('onerror') === 'this.remove()') t.remove();
    }, true);
  }

  const api = { hash, pick, url, html, coverOf, backdropOf, freshGame, refreshProfileArt, redraw, ids: ARTES.map(a => a.id) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_DEFAULT_COVERS = api;
})(typeof window !== 'undefined' ? window : globalThis);
