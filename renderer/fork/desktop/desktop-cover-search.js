'use strict';
// [FORK] Busca de capa na web no Modo Desktop (pedido de 06/12/2026, paridade com o Console). O menu "…" > Trocar capa
// e o botão de capa da aba Manual abrem esta modal, carregada sob demanda (nada na abertura do app): campo de busca
// com o nome do jogo, abas Capa, Ícone e Fundo, grade com miniatura, prévia com resolução e origem, "Carregar mais"
// e "Usar esta imagem". Escolher um arquivo do PC fica como ação secundária. A busca é a mesma do Console
// (boxshelf.fork.imageSearch, imageSearchPage, imageSearchChoose); a escolha vai por id de resultado.
(function (root) {
  const ORDER = ['cover', 'icon', 'hero'];
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TAB = () => ({ cover: t('Capa'), icon: t('Ícone'), hero: t('Fundo') });
  const WHERE = () => ({ cover: t('Aparece na grade da biblioteca e no perfil do jogo'), icon: t('Aparece nas listas e ao lado do nome do jogo'), hero: t('Fica atrás da tela do jogo, escurecida e desfocada') });
  const SAVED = () => ({ cover: t('Capa salva.'), icon: t('Ícone salvo.'), hero: t('Fundo salvo.') });
  const SEARCHING = () => ({ cover: t('Buscando capa…'), icon: t('Buscando ícone…'), hero: t('Buscando fundo…') });
  const SOURCE = () => ({ google: t('Google Imagens'), duckduckgo: t('DuckDuckGo Imagens') });
  // proporção: a mesma função pura do Console (console-image-search.js), sem cópia
  function consoleRatio() {
    const c = root.FORK_CONSOLE_IMAGE_SEARCH;
    if (c && c.ratio) return c.ratio;
    try { return typeof module !== 'undefined' && module.exports ? require('../theme/console-image-search.js').ratio : null; } catch (e) { return null; }
  }
  const ratio = (w, h) => { const f = consoleRatio(); return f ? f(w, h) : ''; };
  const size = o => (o && o.w ? `${o.w} x ${o.h}` : '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const NET = () => t('A busca falhou. Confira a internet e tente de novo.');

  // Estado e regras da busca, sem DOM (testado em tests/fork/desktop-cover-search.test.js).
  function createSession({ fork, gameId, term = '', kind = 'cover', onApplied = null, onChange = null }) {
    const state = { term: String(term || ''), kind: ORDER.includes(kind) ? kind : 'cover', items: [], sel: 0, page: 0, more: false, total: 0, source: '', status: 'idle', error: '', busy: false };
    let seq = 0;
    const changed = () => { if (onChange) onChange(state); };
    const fail = (e, fallback) => { state.status = 'error'; state.error = (e && typeof e === 'string') ? e : fallback; }; // o main já devolve o texto pronto, como no Console

    async function search(nextTerm) {
      if (typeof nextTerm === 'string') state.term = nextTerm.trim();
      const my = ++seq;
      Object.assign(state, { items: [], sel: 0, page: 0, more: false, total: 0, source: '', status: 'loading', error: '', busy: true });
      changed();
      try {
        const r = await fork.imageSearch(gameId, state.term, state.kind);
        if (my !== seq) return;
        if (!r || !r.ok) { fail(r && r.error, NET()); return; }
        const pg = await fork.imageSearchPage(0);
        if (my !== seq) return;
        state.items = (pg && Array.isArray(pg.items)) ? pg.items : [];
        state.more = !!(pg && pg.more);
        state.total = +r.total || state.items.length;
        state.source = r.source || '';
        state.status = state.items.length ? 'ready' : 'empty';
      } catch (e) {
        if (my === seq) fail(null, NET());
      } finally {
        if (my === seq) { state.busy = false; changed(); }
      }
    }
    async function setKind(k) {
      if (!ORDER.includes(k) || k === state.kind) return;
      state.kind = k;
      await search();
    }
    async function loadMore() {
      if (state.busy || !state.more) return;
      const my = seq;
      state.busy = true; changed();
      try {
        const pg = await fork.imageSearchPage(state.page + 1);
        if (my !== seq) return;
        if (pg && pg.ok !== false) {
          state.page += 1;
          state.items = state.items.concat(Array.isArray(pg.items) ? pg.items : []);
          state.more = !!pg.more;
        }
      } catch (e) {
        if (my === seq) state.error = NET();
      } finally {
        if (my === seq) { state.busy = false; changed(); }
      }
    }
    function select(i) {
      if (!state.items.length) return;
      state.sel = Math.max(0, Math.min(state.items.length - 1, Number(i) || 0));
      changed();
    }
    async function apply() {
      const o = state.items[state.sel];
      if (!o || state.busy) return false;
      state.busy = true; state.error = ''; changed();
      try {
        const r = await fork.imageSearchChoose(o.id);
        if (!r || !r.ok) { state.error = (r && r.error) ? t(String(r.error)) : t('Não foi possível usar esta imagem. Escolha outra.'); return false; }
        if (onApplied) await onApplied(r.kind || state.kind);
        return true;
      } catch (e) {
        state.error = t('Não foi possível usar esta imagem. Escolha outra.');
        return false;
      } finally {
        state.busy = false; changed();
      }
    }
    return { state, search, setKind, loadMore, select, apply };
  }

  function findGame(lib, id) {
    const shelves = Array.isArray(lib) ? lib : (lib && Array.isArray(lib.shelves) ? lib.shelves : []);
    for (const s of shelves) for (const g of (s && (s.games || s.items)) || []) if (g && g.id === id) return g;
    return null;
  }
  function rescan() {
    const b = root.BS_FORK_BRIDGE;
    return b && b.rescanLibrary ? b.rescanLibrary().catch(e => console.warn('[fork:desktop-capa] reler biblioteca:', e && e.message)) : Promise.resolve();
  }

  // A busca na web segue a mesma regra do Console (actionsFor em console-game-menu.js): só jogo de PC. Jogo de emulador
  // troca a capa pelo arquivo do PC (art:choose), como antes.
  const webSearchFor = g => !!g && g.kind === 'steam';

  // Depois do imageSearchChoose: o main salvou a imagem e deu endereço novo a ela (artBump). Como o Console, relê a
  // biblioteca de jogos e pega a arte do jogo na prateleira relida (boxshelf.library é a de manuais, não serve aqui).
  async function refreshArt(h, kind) {
    const { st } = h;
    const seq = st.seq;
    const b = root.BS_FORK_BRIDGE;
    await rescan();
    let fresh = null;
    try { if (b && b.getShelves) fresh = findGame(b.getShelves(), st.game.id); } catch (e) { console.warn('[fork:desktop-capa] ler arte:', e && e.message); }
    if (!h.live(seq)) return;
    if (fresh && fresh.art) st.game.art = Object.assign({}, st.game.art, fresh.art, kind === 'cover' ? { madeFromIcon: false } : {});
    st.ui.msg = SAVED()[kind] || SAVED().cover;
    h.scheduleDraw();
  }

  // Arquivo do PC: capa usa pcCoverOwn/chooseArt; fundo e ícone usam chooseLocalArt (salvo em fork-game-art).
  async function chooseFile(h, kind = 'cover') {
    const { st } = h;
    const app = root.boxshelf || {};
    const fork = forkApi();
    const seq = st.seq;
    try {
      if ((kind === 'hero' || kind === 'icon') && fork && fork.chooseLocalArt) {
        const r = await fork.chooseLocalArt(st.game.id, kind);
        if (!r || !r.ok || !h.live(seq)) return false;
        await refreshArt(h, kind);
        return true;
      }
      let front = '', ok = false;
      if (st.game.kind === 'steam' && app.pcCoverOwn) { const r = await app.pcCoverOwn(st.game.id); front = (r && r.front) || ''; ok = !!front; }
      else if (app.chooseArt) { const r = await app.chooseArt(st.game.id); ok = !!(r && r.ok); front = ok ? (r.front || '') : ''; }
      if (!ok || !h.live(seq)) return false;
      // art:choose (jogo de emulador) responde só { ok }: o endereço novo da capa vem da biblioteca relida
      if (front) st.game.art = Object.assign({}, st.game.art, { front, madeFromIcon: false });
      await refreshArt(h, 'cover');
      return true;
    } catch (e) {
      console.warn('[fork:desktop-capa] arquivo:', e && e.message);
      if (h.live(seq)) { st.ui.msg = t('Não foi possível trocar a capa.'); if (h.drawPanel) h.drawPanel(); }
      return false;
    }
  }

  const CSS = `.dcs-back{--rcd-bg:#0d0e11;--rcd-card:#16181d;--rcd-card2:#1c1f25;--rcd-hov:#22252c;--rcd-line:rgba(243,239,232,.08);--rcd-ink:#f3efe8;--rcd-ink2:#b9b4ab;--rcd-ink3:#7f7b74;--rcd-on-ink:#14151a;--rcd-fs-cap:12.5px}
.dcs{box-sizing:border-box;width:min(1040px,94vw);height:min(720px,90vh);display:grid;grid-template-rows:auto auto auto minmax(0,1fr) auto;gap:16px;padding:24px;border-radius:16px;background:var(--rcd-card);border:1px solid var(--rcd-line);color:var(--rcd-ink);font-size:14px}
.dcs-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.dcs-head h2{margin:0;font-size:18px;font-weight:600;line-height:1.3}.dcs-head p{margin:4px 0 0;color:var(--rcd-ink2);font-size:var(--rcd-fs-cap)}
.dcs-x{flex:none;width:36px;height:36px;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:var(--rcd-ink2);cursor:pointer;transition-property:background-color,color,transform;transition-duration:.14s}
.dcs-x:hover{background:var(--rcd-hov);color:var(--rcd-ink)}.dcs-x svg{width:18px;height:18px}
.dcs-form{display:flex;gap:8px}.dcs-form label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.dcs-input{flex:1;min-width:0;box-sizing:border-box;min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--rcd-line);background:var(--rcd-bg);color:var(--rcd-ink);font:inherit}
.dcs-input:focus{outline:0;border-color:var(--rcd-ink2)}
.dcs-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 16px;border:0;border-radius:10px;background:var(--rcd-card2);color:var(--rcd-ink);font:inherit;font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;transition-property:background-color,color,transform;transition-duration:.14s}
.dcs-btn:hover{background:var(--rcd-hov)}.dcs-btn:active,.dcs-x:active{transform:scale(.96)}.dcs-btn[disabled]{opacity:.45;cursor:default;transform:none}
.dcs-pri{background:var(--rcd-ink);color:var(--rcd-on-ink)}.dcs-pri:hover{background:#fff}
.dcs-tabs{display:flex;gap:4px}
.dcs-tab{min-height:32px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--rcd-ink2);font:inherit;font-size:13px;font-weight:500;cursor:pointer;transition-property:background-color,color;transition-duration:.14s}
.dcs-tab:hover{color:var(--rcd-ink)}.dcs-tab[aria-selected="true"]{background:var(--rcd-hov);color:var(--rcd-ink)}
.dcs-body{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;min-height:0}
.dcs-res{overflow:auto;min-height:0;padding:3px;display:grid;align-content:start;gap:12px}
.dcs-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.dcs-grid.is-hero{grid-template-columns:repeat(3,minmax(0,1fr))}
.dcs-item{position:relative;padding:0;border:0;border-radius:10px;overflow:hidden;background:var(--rcd-bg);aspect-ratio:2/3;cursor:pointer}
.dcs-grid.is-icon .dcs-item{aspect-ratio:1/1}.dcs-grid.is-hero .dcs-item{aspect-ratio:16/9}
.dcs-item img{width:100%;height:100%;object-fit:cover;display:block}.dcs-grid.is-icon .dcs-item img{object-fit:contain}
.dcs-item:hover{outline:2px solid var(--rcd-ink3);outline-offset:2px}.dcs-item.is-sel{outline:2px solid var(--rcd-ink);outline-offset:2px}
.dcs-size{position:absolute;inset-inline-end:6px;inset-block-end:6px;padding:2px 6px;border-radius:6px;background:rgba(13,14,17,.82);color:var(--rcd-ink);font-size:11.5px;font-weight:500}
.dcs-state{margin:0;padding:32px 8px;text-align:center;color:var(--rcd-ink2);line-height:1.5}.dcs-state b{display:block;margin-bottom:4px;color:var(--rcd-ink);font-weight:600}
.dcs-prev{display:flex;flex-direction:column;gap:8px;min-height:0;padding:16px;border-radius:12px;background:var(--rcd-bg)}
.dcs-cap{margin:0;color:var(--rcd-ink3);font-size:var(--rcd-fs-cap)}
.dcs-pimg{flex:1;min-height:120px;display:grid;place-items:center;border-radius:8px;overflow:hidden}.dcs-pimg img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.dcs-pt{margin:0;font-weight:600}.dcs-pl{margin:0;color:var(--rcd-ink2);font-size:var(--rcd-fs-cap);line-height:1.4}
.dcs-foot{display:flex;align-items:center;gap:8px}.dcs-foot .dcs-msg{flex:1;min-width:0;margin:0;color:var(--rcd-ink2);font-size:var(--rcd-fs-cap)}.dcs-msg.is-err{color:#f0a39a}
.dcs-x:focus-visible,.dcs-btn:focus-visible,.dcs-tab:focus-visible,.dcs-item:focus-visible{outline:var(--fk-anel-linha);outline-offset:var(--fk-anel-vao);box-shadow:var(--fk-anel-faixa)}
@media (max-width:900px){.dcs-body{grid-template-columns:minmax(0,1fr)}.dcs-prev{display:none}.dcs-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}`;
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function ensureCss() {
    const d = root.document;
    if (d.getElementById('dcs-css')) return;
    const s = d.createElement('style'); s.id = 'dcs-css'; s.textContent = CSS; d.head.appendChild(s);
  }
  const suggestion = g => { const gt = root.FORK_GAME_TITLE; return (gt && gt.cleanTitle ? gt.cleanTitle(g.fileTitle || g.title) : '') || g.title || ''; };

  function open(h) {
    const fork = forkApi();
    const { st } = h;
    if (!root.FORK_MODAL || !st) return false;
    if (!fork || !fork.imageSearch || !webSearchFor(st.game)) return chooseFile(h); // sem a busca (build antigo) ou jogo de emulador: o seletor de arquivo de sempre
    ensureCss();
    const game = st.game;
    let back = null;
    const s = createSession({
      fork, gameId: game.id, term: suggestion(game),
      onApplied: async kind => { if (back) back._fkClose(); await refreshArt(h, kind); },
      onChange: () => paint()
    });
    back = root.FORK_MODAL.open({
      className: 'dcs-back',
      ariaLabel: t('Trocar imagem de {jogo}', { jogo: game.title || t('jogo') }),
      html: `<section class="fk-modal dcs" role="document">
        <div class="dcs-head"><div><h2>${esc(t('Trocar imagem de {jogo}', { jogo: game.title || t('jogo') }))}</h2><p>${esc(t('Busque na web pelo nome do jogo ou use um arquivo do seu PC.'))}</p></div>
          <button type="button" class="dcs-x" data-dcs="close" aria-label="${esc(t('Fechar'))}">${X}</button></div>
        <form class="dcs-form" data-dcs="form" role="search"><label for="dcsQ">${esc(t('Termo da busca'))}</label>
          <input id="dcsQ" class="dcs-input" type="search" autocomplete="off" spellcheck="false" maxlength="120" value="${esc(s.state.term)}" placeholder="${esc(t('Nome do jogo'))}">
          <button type="submit" class="dcs-btn">${esc(t('Buscar'))}</button></form>
        <div class="dcs-tabs" role="tablist" aria-label="${esc(t('Tipo de imagem'))}">${ORDER.map(k => `<button type="button" role="tab" class="dcs-tab" data-dcs-tab="${k}">${esc(TAB()[k])}</button>`).join('')}</div>
        <div class="dcs-body"><div class="dcs-res" data-dcs="res"></div><aside class="dcs-prev" data-dcs="prev" aria-live="polite"></aside></div>
        <div class="dcs-foot"><p class="dcs-msg" data-dcs="msg" role="status"></p>
          <button type="button" class="dcs-btn" data-dcs="file">${esc(t('Usar arquivo do PC'))}</button>
          <button type="button" class="dcs-btn" data-dcs="cancel">${esc(t('Cancelar'))}</button>
          <button type="button" class="dcs-btn dcs-pri" data-dcs="use" disabled>${esc(t('Usar esta imagem'))}</button></div>
      </section>`,
      onAction: act => {
        if (act === 'lb' || act === 'rb') { const i = ORDER.indexOf(s.state.kind); s.setKind(ORDER[(i + (act === 'rb' ? 1 : ORDER.length - 1)) % ORDER.length]); return true; }
        return false;
      }
    });
    const $ = sel => back.querySelector(sel);
    const input = $('#dcsQ');
    let focusSel = false;

    function paint() {
      if (!back || !back.isConnected) return;
      const S = s.state;
      back.querySelectorAll('[data-dcs-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.dcsTab === S.kind)));
      const res = $('[data-dcs="res"]');
      const keepScroll = res.scrollTop;
      if (S.status === 'loading') res.innerHTML = `<p class="dcs-state" role="status">${esc(SEARCHING()[S.kind])}</p>`;
      else if (S.status === 'error') res.innerHTML = `<p class="dcs-state" role="alert"><b>${esc(t('Não deu para buscar agora'))}</b>${esc(S.error)}</p>`;
      else if (S.status === 'empty') res.innerHTML = `<p class="dcs-state" role="status"><b>${esc(t('Nenhuma imagem encontrada'))}</b>${esc(t('Tente um termo mais curto, só com o nome do jogo, ou outra aba.'))}</p>`;
      else if (S.status === 'ready') {
        res.innerHTML = `<div class="dcs-grid is-${S.kind}" role="listbox" aria-label="${esc(t('Resultados'))}">${S.items.map((o, i) => `<button type="button" role="option" class="dcs-item${i === S.sel ? ' is-sel' : ''}" aria-selected="${i === S.sel}" tabindex="${i === S.sel ? 0 : -1}" data-i="${i}" aria-label="${esc(t('Imagem {i} de {total}', { i: i + 1, total: S.total || S.items.length }) + (size(o) ? ', ' + size(o) : ''))}"><img src="${esc(o.thumb)}" alt="" loading="lazy">${size(o) ? `<span class="dcs-size">${esc(size(o))}</span>` : ''}</button>`).join('')}</div>`
          + (S.more ? `<button type="button" class="dcs-btn" data-dcs="more"${S.busy ? ' disabled' : ''}>${esc(S.busy ? t('Carregando…') : t('Carregar mais'))}</button>` : '');
        res.scrollTop = keepScroll;
      } else res.innerHTML = '';
      const o = S.status === 'ready' ? S.items[S.sel] : null;
      const r = o ? ratio(o.w, o.h) : '';
      $('[data-dcs="prev"]').innerHTML = o ? `<p class="dcs-cap">${esc(t('Prévia · imagem {i} de {total}', { i: S.sel + 1, total: S.total || S.items.length }))}</p>
        <div class="dcs-pimg"><img src="${esc(o.thumb)}" alt=""></div>
        <p class="dcs-pt">${esc([size(o), SOURCE()[S.source] || t('Busca online')].filter(Boolean).join(' · '))}</p>
        ${r ? `<p class="dcs-pl">${esc(t('Proporção {r}', { r }))}</p>` : ''}<p class="dcs-pl">${esc(WHERE()[S.kind])}</p>`
        : `<p class="dcs-cap">${esc(t('Escolha uma imagem para ver a prévia.'))}</p><p class="dcs-pl">${esc(WHERE()[S.kind])}</p>`;
      const msg = $('[data-dcs="msg"]');
      msg.textContent = S.status === 'ready' && S.error ? S.error : (S.busy && S.status === 'ready' ? t('Salvando…') : '');
      msg.classList.toggle('is-err', !!(S.status === 'ready' && S.error));
      $('[data-dcs="use"]').disabled = !o || S.busy;
      $('[data-dcs="file"]').hidden = false;
      if (focusSel) { focusSel = false; const b = res.querySelector('.dcs-item.is-sel'); if (b) b.focus(); }
    }

    $('[data-dcs="form"]').addEventListener('submit', e => { e.preventDefault(); s.search(input.value); });
    back.querySelectorAll('[data-dcs-tab]').forEach(b => b.addEventListener('click', () => s.setKind(b.dataset.dcsTab)));
    const res = $('[data-dcs="res"]');
    res.addEventListener('click', e => {
      const it = e.target.closest('.dcs-item');
      if (it) { s.select(+it.dataset.i); return; }
      if (e.target.closest('[data-dcs="more"]')) s.loadMore();
    });
    res.addEventListener('dblclick', e => { const it = e.target.closest('.dcs-item'); if (it) { s.select(+it.dataset.i); s.apply(); } });
    res.addEventListener('keydown', e => {
      const it = e.target.closest('.dcs-item');
      if (!it) return;
      const grid = it.parentElement;
      const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').length);
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
      if (step) { e.preventDefault(); focusSel = true; s.select(+it.dataset.i + step); }
    });
    $('[data-dcs="use"]').addEventListener('click', () => s.apply());
    $('[data-dcs="file"]').addEventListener('click', async () => { if (await chooseFile(h, s.state.kind)) back._fkClose(); });
    $('[data-dcs="cancel"]').addEventListener('click', () => back._fkClose());
    $('[data-dcs="close"]').addEventListener('click', () => back._fkClose());
    paint();
    setTimeout(() => { if (back.isConnected) { input.focus(); input.select(); } }, 0);
    if (s.state.term) s.search();
    return true;
  }

  const out = { open, createSession, refreshArt, chooseFile, findGame, webSearchFor, ORDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else root.FORK_DESKTOP_COVER_SEARCH = out;
})(typeof window !== 'undefined' ? window : globalThis);
