// [FORK] Busca de imagens pelo nome do jogo no Console (CONSOLE-AJUSTES-PLAN D10 a D14).
// Entra pelo ponto de extensão do menu (FORK_CONSOLE_GAME_MENU.setCoverPicker) e desenha dentro do painel dele:
// termo editável no teclado na tela, grade de 20 por vez com "Carregar mais", escolha por id de resultado.
(function (root) {
  const KIND = { search: 'cover', cover: 'cover', icon: 'icon', hero: 'hero' };
  const LABEL = { cover: 'capa', icon: 'ícone', hero: 'fundo' };
  const SAVED = { cover: 'Capa salva.', icon: 'Ícone salvo.', hero: 'Fundo salvo.' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const CSS = `.fkis-term{display:flex;gap:12px;align-items:center}.fkis-term .fkgm-input{flex:1}
.fkis-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;max-height:56vh;overflow:auto;padding:4px;grid-auto-rows:max-content;align-content:start}
.fkis-grid.is-hero{grid-template-columns:repeat(3,minmax(0,1fr))}
.fkis-item{position:relative;padding:0;border-radius:12px;overflow:hidden;background:#151a22;aspect-ratio:2/3;height:auto;min-height:0}
.fkis-grid.is-icon .fkis-item{aspect-ratio:1/1}.fkis-grid.is-hero .fkis-item{aspect-ratio:16/9}
.fkis-item img{width:100%;height:100%;object-fit:cover;display:block}.fkis-grid.is-icon .fkis-item img{object-fit:contain}
.fkis-size{position:absolute;inset-inline-end:6px;inset-block-end:6px;font-size:12px;font-weight:500;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.66);color:#f3efe8}`;
  let st = null; // { game, kind, h, items, page, more, busy }

  function ensureCss() {
    if (root.document.getElementById('fkis-css')) return;
    const s = root.document.createElement('style'); s.id = 'fkis-css'; s.textContent = CSS; root.document.head.appendChild(s);
  }
  const keyBtn = (k, label, hint, id, wide) => `<button type="button" class="fkc-skey${wide ? ' fkc-skey-wide' : ''}" data-is-key="${esc(k)}" data-fx data-fx-group="game-menu" data-fx-id="is-k-${id}" data-fx-hints="ok:${esc(hint)};x:Apagar;y:Espaço;back:Voltar">${esc(label)}</button>`;
  function termHtml() {
    const keys = st.h.keys.map((row, ri) => row.split('').map((ch, ci) => keyBtn(ch, ch, ch, ri + '-' + ci)).join('')).join('');
    return `<header class="fkgm-head"><h2 class="fkgm-title">Buscar ${LABEL[st.kind]}</h2><p class="fkgm-sub">Busca no Google Imagens pelo nome. Você escolhe a imagem na próxima tela.</p></header>
      <div class="fkis-term"><input type="text" class="fkgm-input" data-is-input maxlength="120" value="${esc(st.term)}" aria-label="Termo da busca" autocomplete="off" spellcheck="false"></div>
      <div class="fkc-search-keys fkgm-osk" role="group" aria-label="Teclado na tela">${keys}
        ${keyBtn(' ', 'Espaço', 'Espaço', 'space', 1)}${keyBtn('BACK', 'Apagar', 'Apagar', 'back', 1)}${keyBtn('CLEAR', 'Limpar', 'Limpar', 'clear', 1)}
        <button type="button" class="fkc-skey fkc-skey-wide fkgm-save" data-is-key="GO" data-fx data-fx-group="game-menu" data-fx-id="is-go" data-fx-default data-fx-hints="ok:Buscar;back:Voltar">Buscar</button>
      </div><p class="fkgm-msg" data-gm-msg role="status" hidden></p>`;
  }
  function gridHtml() {
    const items = st.items.map((o, i) => `<button type="button" class="fkis-item" data-is-pick="${esc(o.id)}" data-fx data-fx-group="game-menu" data-fx-id="is-r-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:Usar esta imagem;x:Mudar a busca;back:Voltar" aria-label="Imagem ${i + 1}${o.w ? `, ${o.w} por ${o.h}` : ''}"><img src="${esc(o.thumb)}" alt="" decoding="async">${o.w ? `<span class="fkis-size">${o.w}×${o.h}</span>` : ''}</button>`).join('');
    const more = st.more ? `<button type="button" class="fkc-btn fkgm-row" data-is-more data-fx data-fx-group="game-menu" data-fx-id="is-more" data-fx-hints="ok:Carregar mais;back:Voltar">Carregar mais</button>` : '';
    return `<header class="fkgm-head"><h2 class="fkgm-title">Escolher ${LABEL[st.kind]}</h2><p class="fkgm-sub">${st.items.length} ${st.items.length === 1 ? 'imagem' : 'imagens'} para "${esc(st.term)}". X muda a busca.</p></header>
      <div class="fkis-grid is-${st.kind}" role="listbox" aria-label="Resultados">${items}</div>${more}<p class="fkgm-msg" data-gm-msg role="status" hidden></p>`;
  }
  function wireTerm() {
    const p = st.h.panel(); if (!p) return;
    p.querySelectorAll('[data-is-key]').forEach(b => b.addEventListener('click', () => key(b.getAttribute('data-is-key'))));
    const inp = p.querySelector('[data-is-input]');
    if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  }
  function wireGrid(focusIdx) {
    const p = st.h.panel(); if (!p) return;
    p.querySelectorAll('[data-is-pick]').forEach(b => b.addEventListener('click', () => pick(b.getAttribute('data-is-pick'))));
    const mb = p.querySelector('[data-is-more]'); if (mb) mb.addEventListener('click', loadMore);
    if (focusIdx != null) { const el = p.querySelector(`[data-fx-id="is-r-${focusIdx}"]`); if (el && st.h.engine) st.h.engine.focus(el, 'restore'); }
  }
  function showTerm() { st.view = 'term'; st.h.show(termHtml()); wireTerm(); }
  function showGrid(focusIdx) { st.view = 'grid'; st.h.show(gridHtml()); wireGrid(focusIdx); }
  function key(k) {
    const inp = st && st.h.panel() && st.h.panel().querySelector('[data-is-input]');
    if (!inp) return;
    if (k === 'GO') return run();
    if (k === 'BACK') inp.value = inp.value.slice(0, -1);
    else if (k === 'CLEAR') inp.value = '';
    else if (inp.value.length < 120) inp.value += k;
    st.term = inp.value;
    return null;
  }
  async function run() {
    const inp = st.h.panel() && st.h.panel().querySelector('[data-is-input]');
    if (inp) st.term = inp.value;
    if (st.busy) return;
    if (!String(st.term).trim()) { st.h.say('Escreva o nome do jogo para buscar.'); return; }
    st.busy = true; st.h.say(`Buscando ${LABEL[st.kind]}…`);
    try {
      const r = await api().imageSearch(st.game.id, st.term, st.kind);
      if (!r || !r.ok) { st.h.say((r && r.error) || 'A busca falhou. Confira a internet e tente de novo.'); return; }
      const pg = await api().imageSearchPage(0);
      st.items = (pg && pg.items) || []; st.page = 0; st.more = !!(pg && pg.more);
      if (!st.items.length) { st.h.say('Nenhuma imagem pôde ser carregada. Tente outro termo.'); return; }
      showGrid();
    } catch (e) {
      console.warn('[fork:console-image-search] busca:', e && e.message);
      st.h.say('A busca falhou. Confira a internet e tente de novo.');
    } finally { if (st) st.busy = false; }
  }
  async function loadMore() {
    if (!st || st.busy) return;
    st.busy = true; st.h.say('Carregando mais…');
    try {
      const at = st.items.length, pg = await api().imageSearchPage(st.page + 1);
      st.page++; st.items = st.items.concat((pg && pg.items) || []); st.more = !!(pg && pg.more);
      showGrid(Math.min(at, st.items.length - 1));
    } catch (e) {
      console.warn('[fork:console-image-search] mais:', e && e.message);
      st.h.say('Não foi possível carregar mais imagens.');
    } finally { if (st) st.busy = false; }
  }
  async function pick(id) {
    if (!st || st.busy) return;
    st.busy = true; st.h.say('Baixando a imagem…');
    try {
      const r = await api().imageSearchChoose(id);
      if (!r || !r.ok) { st.h.say((r && r.error) || 'Não foi possível usar esta imagem. Escolha outra.'); return; }
      const h = st.h, kind = st.kind; st = null; h.setAction(null); h.back(); h.done(SAVED[kind]);
    } catch (e) {
      console.warn('[fork:console-image-search] escolher:', e && e.message);
      st.h.say('Não foi possível usar esta imagem. Escolha outra.');
    } finally { if (st) st.busy = false; }
  }
  // X e Y: no termo apagam e dão espaço; na grade, X volta ao termo
  function onAction(act) {
    if (!st) return false;
    if (st.view === 'term' && (act === 'x' || act === 'y')) { key(act === 'x' ? 'BACK' : ' '); return true; }
    if (st.view === 'grid' && act === 'x') { showTerm(); return true; }
    return false;
  }
  function picker(game, kind, h) {
    const k = KIND[kind];
    if (!k || !api() || !api().imageSearch || !h || !h.show) return false; // 'own' fica com o seletor de arquivo do menu
    ensureCss();
    st = { game, kind: k, h, term: String(game.title || ''), items: [], page: 0, more: false, busy: false, view: 'term' };
    h.setAction(onAction);
    showTerm();
    return true;
  }
  const out = { picker, KIND };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else {
    root.FORK_CONSOLE_IMAGE_SEARCH = out;
    const reg = () => { if (root.FORK_CONSOLE_GAME_MENU) { root.FORK_CONSOLE_GAME_MENU.setCoverPicker(picker); return true; } return false; };
    if (!reg()) root.addEventListener('DOMContentLoaded', reg, { once: true });
  }
})(typeof window !== 'undefined' ? window : globalThis);
