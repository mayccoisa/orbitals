// [FORK] Busca de imagens pelo nome do jogo no Console (CONSOLE-AJUSTES-PLAN D10 a D14).
// Entra pelo ponto de extensão do menu (FORK_CONSOLE_GAME_MENU.setCoverPicker) e desenha dentro do painel dele, em tela
// cheia: termo no teclado na tela (console-osk.js), depois "Escolher imagem" com abas Capa, Ícone e Fundo (LB/RB),
// grade de 3 colunas, prévia à direita com resolução e origem e "Carregar mais". A escolha vai por id de resultado.
(function (root) {
  const KIND = { search: 'cover', cover: 'cover', icon: 'icon', hero: 'hero' };
  const ORDER = ['cover', 'icon', 'hero'];
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)); // [FORK] idioma: util/i18n.js
  const TAB = { cover: t('Capa'), icon: t('Ícone'), hero: t('Fundo') };
  const WHERE = { cover: t('Aparece na grade da biblioteca e no perfil do jogo'), icon: t('Aparece nas listas e ao lado do nome do jogo'), hero: t('Fica atrás da tela do jogo, escurecida e desfocada') };
  const SAVED = { cover: t('Capa salva.'), icon: t('Ícone salvo.'), hero: t('Fundo salvo.') };
  const SEARCHING = { cover: t('Buscando capa…'), icon: t('Buscando ícone…'), hero: t('Buscando fundo…') };
  const SOURCE = { google: t('Google Imagens'), duckduckgo: t('DuckDuckGo Imagens') };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const glyph = b => (root.FORK_CONSOLE && root.FORK_CONSOLE.glyph) ? root.FORK_CONSOLE.glyph(b) : `<span class="fkc-g">${esc(b.toUpperCase())}</span>`;
  // proporção por nome quando bate com uma comum; senão largura por altura com duas casas (pura, testada)
  function ratio(w, h) {
    if (!(w > 0 && h > 0)) return '';
    const known = [[16, 9], [16, 10], [4, 3], [3, 2], [21, 9], [2, 3], [3, 4], [1, 1], [9, 16]];
    for (const [a, b] of known) if (Math.abs(w / h - a / b) < 0.02) return `${a}:${b}`;
    return (w / h).toFixed(2).replace('.', ',') + ':1';
  }
  const size = o => (o && o.w ? `${o.w} x ${o.h}` : '');
  const CSS = `.fkgm-view:has(> .fkis){display:flex;flex-direction:column}
.fkis{flex:1;min-height:0;display:grid;grid-template-rows:auto auto minmax(0,1fr);gap:max(14px,calc(24 * var(--fku)));color:var(--fkc-ink)}
.fkis-top{display:flex;align-items:flex-start;justify-content:space-between;gap:24px}
.fkis-title{margin:0;font-size:max(28px,calc(44 * var(--fku)));font-weight:600;line-height:1.15}
.fkis-sub{margin:max(4px,calc(6 * var(--fku))) 0 0;font-size:max(15px,calc(19 * var(--fku)));color:var(--fkc-ink-2)}
.fkis-tabs{display:flex;align-items:center;gap:max(6px,calc(10 * var(--fku)))}
.fkis-tab{appearance:none;border:0;font:inherit;display:flex;align-items:center;gap:8px;padding:max(7px,calc(10 * var(--fku))) max(12px,calc(18 * var(--fku)));border-radius:999px;background:transparent;color:var(--fkc-ink-2);font-size:max(16px,calc(22 * var(--fku)));font-weight:500;cursor:pointer;transition-property:background-color,color;transition-duration:.12s}
.fkis-tab:hover{color:var(--fkc-ink)}.fkis-tab.is-on{background:rgba(243,239,232,.12);color:var(--fkc-ink)}
.fkis-term{display:flex;align-items:center;gap:max(14px,calc(24 * var(--fku)))}
.fkis-q{flex:1;min-width:0;display:flex;align-items:center;gap:max(10px,calc(16 * var(--fku)));min-height:max(46px,calc(72 * var(--fku)));padding:0 max(14px,calc(24 * var(--fku)));box-sizing:border-box;border-radius:max(10px,calc(14 * var(--fku)));background:rgba(12,12,16,.6);border:1px solid rgba(243,239,232,.09);font-size:max(15px,calc(21 * var(--fku)))}
.fkis-q svg{width:1.1em;height:1.1em;flex:none;color:var(--fkc-ink-2)}.fkis-q b{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fkis-q .fkis-n{margin-inline-start:auto;flex:none;color:var(--fkc-ink-2)}
.fkis-change{appearance:none;border:0;background:transparent;color:var(--fkc-ink);font:inherit;display:flex;align-items:center;gap:10px;font-size:max(15px,calc(21 * var(--fku)));font-weight:500;cursor:pointer;white-space:nowrap}
.fkis-body{display:grid;grid-template-columns:minmax(0,1fr) max(300px,calc(560 * var(--fku)));gap:max(18px,calc(36 * var(--fku)));min-height:0}
.fkis-scroll{overflow:auto;min-height:0;padding:6px;display:grid;align-content:start;gap:max(10px,calc(16 * var(--fku)))}
.fkis-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:max(10px,calc(16 * var(--fku)))}
.fkis-item{appearance:none;border:0;position:relative;padding:0;border-radius:max(10px,calc(14 * var(--fku)));overflow:hidden;background:#151a22;aspect-ratio:16/9;cursor:pointer}
.fkis-grid.is-cover .fkis-item{aspect-ratio:2/3}.fkis-grid.is-icon .fkis-item{aspect-ratio:1/1}
.fkis-item img{width:100%;height:100%;object-fit:cover;display:block}.fkis-grid.is-icon .fkis-item img{object-fit:contain}
.fkis-item:hover{outline:2px solid rgba(255,255,255,.45);outline-offset:2px}
.fkis-item.fx-focus{outline:3px solid #fff;outline-offset:3px}
.fkis-size{position:absolute;inset-inline-end:max(6px,calc(10 * var(--fku)));inset-block-end:max(6px,calc(10 * var(--fku)));font-size:max(13px,calc(17 * var(--fku)));font-weight:500;padding:3px 8px;border-radius:8px;background:rgba(0,0,0,.66);color:#f3efe8}
.fkis-more{appearance:none;font:inherit;width:100%;min-height:max(48px,calc(64 * var(--fku)));border-radius:max(10px,calc(14 * var(--fku)));background:rgba(243,239,232,.05);border:1px solid rgba(243,239,232,.09);color:var(--fkc-ink);display:flex;align-items:center;justify-content:center;gap:12px;font-size:max(16px,calc(21 * var(--fku)));font-weight:500;cursor:pointer}
.fkis-more span{color:var(--fkc-ink-2);font-weight:400}.fkis-more.fx-focus{background:var(--fkc-sel-bg);color:var(--fkc-sel-ink);outline:2px solid #fff;outline-offset:3px}.fkis-more.fx-focus span{color:inherit}
.fkis-prev{display:flex;flex-direction:column;gap:max(8px,calc(12 * var(--fku)));padding:max(16px,calc(24 * var(--fku)));border-radius:max(12px,calc(16 * var(--fku)));background:rgba(20,21,26,.82);border:1px solid rgba(243,239,232,.09);min-height:0;overflow:hidden}
.fkis-cap{margin:0;font-size:max(14px,calc(18 * var(--fku)));color:var(--fkc-ink-2)}
.fkis-pimg{height:max(150px,34vh);display:grid;place-items:center;border-radius:max(8px,calc(10 * var(--fku)));background:rgba(0,0,0,.25);overflow:hidden}
.fkis-pimg img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.fkis-pt{margin:max(4px,calc(8 * var(--fku))) 0 0;font-size:max(16px,calc(22 * var(--fku)));font-weight:600}
.fkis-pl{margin:0;font-size:max(14px,calc(18 * var(--fku)));color:var(--fkc-ink-2);line-height:1.35}
.fkis-use{appearance:none;font:inherit;margin-top:auto;min-height:max(46px,calc(64 * var(--fku)));border-radius:max(10px,calc(14 * var(--fku)));background:rgba(243,239,232,.06);border:1px solid rgba(243,239,232,.12);color:var(--fkc-ink);display:flex;align-items:center;justify-content:center;gap:12px;font-size:max(16px,calc(21 * var(--fku)));font-weight:500;cursor:pointer}
.fkis-use:hover{background:rgba(243,239,232,.12)}`;
  const SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  let st = null; // { game, kind, h, term, items, page, more, total, source, sel, busy, view, osk }

  function ensureCss() {
    if (root.document.getElementById('fkis-css')) return;
    const s = root.document.createElement('style'); s.id = 'fkis-css'; s.textContent = CSS; root.document.head.appendChild(s);
  }
  const osk = () => root.FORK_CONSOLE_OSK;
  const suggestion = g => { const t = root.FORK_GAME_TITLE; return t ? t.cleanTitle(g.fileTitle || g.title) : ''; };
  function termHtml() {
    return osk().html({ idp: 'is-k', title: t('Buscar imagens'), sub: t('{tipo} de {jogo} · a busca usa o Google Imagens', { tipo: TAB[st.kind], jogo: st.game.title || t('jogo') }), label: t('Termo da busca'), action: t('Buscar imagens') })
      + '<p class="fkgm-msg" data-gm-msg role="status" hidden></p>';
  }
  function previewHtml() {
    const o = st.items[st.sel] || st.items[0];
    if (!o) return '';
    const r = ratio(o.w, o.h);
    return `<p class="fkis-cap">${t('Prévia · imagem {i} de {total}', { i: st.items.indexOf(o) + 1, total: st.total || st.items.length })}</p>
      <div class="fkis-pimg"><img src="${esc(o.thumb)}" alt=""></div>
      <p class="fkis-pt">${esc([size(o), SOURCE[st.source] || t('Busca online')].filter(Boolean).join(' · '))}</p>
      ${r ? `<p class="fkis-pl">${esc(t('Proporção {r}', { r }))}</p>` : ''}<p class="fkis-pl">${esc(WHERE[st.kind])}</p>
      <button type="button" class="fkis-use" data-is-use>${glyph('ok')}<span>${t('Usar esta imagem')}</span></button>`;
  }
  function gridHtml() {
    const items = st.items.map((o, i) => `<button type="button" class="fkis-item" data-is-pick="${esc(o.id)}" data-is-i="${i}" data-fx data-fx-group="game-menu" data-fx-id="is-r-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Usar esta imagem')};x:${t('Mudar a busca')};back:${t('Voltar')}" aria-label="${o.w ? t('Imagem {i}, {w} por {h}', { i: i + 1, w: o.w, h: o.h }) : t('Imagem {i}', { i: i + 1 })}"><img src="${esc(o.thumb)}" alt="" decoding="async">${o.w ? `<span class="fkis-size">${esc(size(o))}</span>` : ''}</button>`).join('');
    const left = st.total ? Math.max(0, st.total - st.items.length) : 0;
    const more = st.more ? `<button type="button" class="fkis-more" data-is-more data-fx data-fx-group="game-menu" data-fx-id="is-more" data-fx-hints="ok:${t('Carregar mais')};back:${t('Voltar')}">+ ${t('Carregar mais')}${left ? ` <span>${t({ one: '{n} imagem', other: '{n} imagens' }, { n: left })}</span>` : ''}</button>` : '';
    const tabs = ORDER.map(k => `<button type="button" class="fkis-tab${k === st.kind ? ' is-on' : ''}" data-is-tab="${k}" aria-pressed="${k === st.kind}">${TAB[k]}</button>`).join('');
    const n = st.total || st.items.length;
    return `<div class="fkis"><div class="fkis-top"><div><h2 class="fkis-title">${t('Escolher imagem')}</h2><p class="fkis-sub">${esc(st.game.title || '')}</p></div>
        <nav class="fkis-tabs" aria-label="${t('Tipo de imagem')}">${glyph('lb')}${tabs}${glyph('rb')}</nav></div>
      <div class="fkis-term"><div class="fkis-q">${SEARCH}<b>${esc(st.term)}</b><span class="fkis-n">${t({ one: '{n} resultado', other: '{n} resultados' }, { n })}</span></div>
        <button type="button" class="fkis-change" data-is-change>${glyph('x')}<span>${t('Mudar a busca')}</span></button></div>
      <div class="fkis-body"><div class="fkis-scroll"><div class="fkis-grid is-${st.kind}" role="listbox" aria-label="${t('Resultados')}">${items}</div>${more}<p class="fkgm-msg" data-gm-msg role="status" hidden></p></div>
        <aside class="fkis-prev" data-is-prev aria-label="${t('Prévia')}">${previewHtml()}</aside></div></div>`;
  }
  function paintPreview() {
    const p = st && st.h.panel(), box = p && p.querySelector('[data-is-prev]');
    if (!box) return;
    box.innerHTML = previewHtml();
    const u = box.querySelector('[data-is-use]');
    if (u) u.addEventListener('click', () => { const o = st && st.items[st.sel]; if (o) pick(o.id); });
  }
  function wireGrid(focusIdx) {
    const p = st.h.panel(); if (!p) return;
    p.querySelectorAll('[data-is-pick]').forEach(b => b.addEventListener('click', () => pick(b.getAttribute('data-is-pick'))));
    p.querySelectorAll('[data-is-tab]').forEach(b => b.addEventListener('click', () => setKind(b.getAttribute('data-is-tab'))));
    const mb = p.querySelector('[data-is-more]'); if (mb) mb.addEventListener('click', loadMore);
    const ch = p.querySelector('[data-is-change]'); if (ch) ch.addEventListener('click', showTerm);
    // a prévia acompanha o item em foco (controle, teclado ou mouse)
    const follow = e => { const b = e.target && e.target.closest && e.target.closest('[data-is-i]'); if (b && st && st.view === 'grid') { st.sel = +b.getAttribute('data-is-i'); paintPreview(); } };
    const grid = p.querySelector('.fkis-grid');
    if (grid) grid.addEventListener('mouseover', follow);
    // foco pelo controle: o focus-engine avisa a troca; a escuta se desfaz quando a grade sai da tela
    const eng = st.h.engine;
    if (grid && eng && eng.onChange && eng.focused) {
      const off = eng.onChange(() => {
        if (!grid.isConnected) { off(); return; }
        const f = eng.focused();
        if (f && grid.contains(f)) follow({ target: f });
      });
    }
    paintPreview();
    if (focusIdx != null) { const el = p.querySelector(`[data-fx-id="is-r-${focusIdx}"]`); if (el && st.h.engine) st.h.engine.focus(el, 'restore'); }
  }
  const FOOT_GRID = [['ok', t('Usar esta imagem')], ['x', t('Mudar a busca')], ['lbrb', t('Trocar tipo')], ['back', t('Voltar')]];
  function showTerm() {
    st.view = 'term'; st.h.show(termHtml(), osk().FOOT(t('Buscar')));
    const box = st.h.panel() && st.h.panel().querySelector('[data-osk]');
    st.osk = box ? osk().mount(box, { value: st.term, suggestion: suggestion(st.game), onSubmit: v => { st.term = v; run(); }, onChange: v => { if (st) st.term = v; } }) : null;
  }
  function showGrid(focusIdx) { st.view = 'grid'; st.osk = null; st.sel = focusIdx || 0; st.h.show(gridHtml(), FOOT_GRID); wireGrid(focusIdx); }
  function setKind(k) {
    if (!st || st.busy || !TAB[k] || k === st.kind) return;
    st.kind = k; run();
  }
  async function run() {
    if (st.busy) return;
    if (!String(st.term).trim()) { st.h.say(t('Escreva o nome do jogo para buscar.')); return; }
    st.busy = true; st.h.say(SEARCHING[st.kind]);
    try {
      const r = await api().imageSearch(st.game.id, st.term, st.kind);
      if (!r || !r.ok) { st.h.say((r && r.error) || t('A busca falhou. Confira a internet e tente de novo.')); return; }
      const pg = await api().imageSearchPage(0);
      st.items = (pg && pg.items) || []; st.page = 0; st.more = !!(pg && pg.more); st.total = +r.total || 0; st.source = r.source || '';
      if (!st.items.length) { st.h.say(t('Nenhuma imagem pôde ser carregada. Tente outro termo.')); return; }
      showGrid();
    } catch (e) {
      console.warn('[fork:console-image-search] busca:', e && e.message);
      if (st) st.h.say(t('A busca falhou. Confira a internet e tente de novo.'));
    } finally { if (st) st.busy = false; }
  }
  async function loadMore() {
    if (!st || st.busy) return;
    st.busy = true; st.h.say(t('Carregando mais…'));
    try {
      const at = st.items.length, pg = await api().imageSearchPage(st.page + 1);
      st.page++; st.items = st.items.concat((pg && pg.items) || []); st.more = !!(pg && pg.more);
      showGrid(Math.min(at, st.items.length - 1));
    } catch (e) {
      console.warn('[fork:console-image-search] mais:', e && e.message);
      if (st) st.h.say(t('Não foi possível carregar mais imagens.'));
    } finally { if (st) st.busy = false; }
  }
  async function pick(id) {
    if (!st || st.busy) return;
    st.busy = true; st.h.say(t('Baixando a imagem…'));
    try {
      const r = await api().imageSearchChoose(id);
      if (!r || !r.ok) { st.h.say((r && r.error) || t('Não foi possível usar esta imagem. Escolha outra.')); return; }
      const h = st.h, kind = st.kind; st = null; h.setAction(null); h.back(); h.done(SAVED[kind]);
    } catch (e) {
      console.warn('[fork:console-image-search] escolher:', e && e.message);
      if (st) st.h.say(t('Não foi possível usar esta imagem. Escolha outra.'));
    } finally { if (st) st.busy = false; }
  }
  // no termo, o teclado trata X, Y, LT, LB/RB e Menu; na grade, X volta ao termo e LB/RB trocam o tipo
  function onAction(act) {
    if (!st) return false;
    if (st.view === 'term') return !!(st.osk && st.osk.onAction(act));
    if (act === 'x') { showTerm(); return true; }
    if (act === 'lb' || act === 'rb') { const i = ORDER.indexOf(st.kind); setKind(ORDER[(i + (act === 'rb' ? 1 : ORDER.length - 1)) % ORDER.length]); return true; }
    return false;
  }
  function picker(game, kind, h) {
    const k = KIND[kind];
    if (!k || !api() || !api().imageSearch || !h || !h.show || !osk()) return false; // 'own' fica com o seletor de arquivo do menu
    ensureCss();
    const term = suggestion(game) || String(game.title || '');
    st = { game, kind: k, h, term, items: [], page: 0, more: false, total: 0, source: '', sel: 0, busy: false, view: 'term', osk: null };
    h.setAction(onAction);
    showTerm();
    return true;
  }
  const out = { picker, KIND, ratio };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else {
    root.FORK_CONSOLE_IMAGE_SEARCH = out;
    const reg = () => { if (root.FORK_CONSOLE_GAME_MENU) { root.FORK_CONSOLE_GAME_MENU.setCoverPicker(picker); return true; } return false; };
    if (!reg()) root.addEventListener('DOMContentLoaded', reg, { once: true });
  }
})(typeof window !== 'undefined' ? window : globalThis);
