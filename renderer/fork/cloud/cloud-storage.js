'use strict';
// [FORK] Tela Nuvem: mods e saves guardados na conta, para consulta, nos dois modos (docs/CONQUISTAS-NUVEM-PLAN.md,
// fatia 3). Carrega sob demanda. No Console as ações chegam por handleAction; no Desktop é mouse e teclado comuns.
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : k);
  const loc = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const PAGE = 40;
  const FRESH_MS = 60000;
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = {
    save: svg('<path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4z"/><path d="M9 4v5h6V4M9 15h6"/>'),
    mods: svg('<path d="M12 2.8l8 4.4v9.600l-8 4.4-8-4.400V7.200z"/><path d="M4.3 7.400L12 11.600l7.7-4.200M12 11.600v9.4"/>'),
    cloud: svg('<path d="M7 18.500a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18.1 10.8 3.9 3.9 0 0 1 17.5 18.500z"/>'),
    device: svg('<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.500V20"/>'),
    refresh: svg('<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.740L3 8"/><path d="M3 3v5h5M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.740L21 16"/><path d="M21 21v-5h-5"/>'),
    open: svg('<path d="M9 6l6 6-6 6"/>')
  };

  function fmtBytes(n) {
    let v = Math.max(0, Number(n) || 0);
    let i = 0;
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toLocaleString(loc(), { maximumFractionDigits: i > 1 && v < 100 ? 1 : 0 })} ${units[i]}`;
  }
  const fmtDate = ms => (ms ? new Date(ms).toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
  const deviceName = d => (d.here ? (d.name ? t('{nome} (este aparelho)', { nome: d.name }) : t('Este aparelho')) : d.name || t('Outro aparelho'));
  const filterItems = (items, search) => { const q = norm(search); return q ? items.filter(i => norm(i.title).includes(q) || i.devices.some(d => norm(d.name).includes(q))) : items; };

  let cache = null; // { at, data }
  let st = null;

  function library() {
    const map = new Map();
    for (const sh of (st.ctx && st.ctx.getShelves ? st.ctx.getShelves() : []) || []) {
      if (!sh || sh.isVirtualAll || sh.id === 'home' || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) { const k = g && g.kind !== 'random' && norm(g.title); if (k && !map.has(k)) map.set(k, { game: g, shelf: g._realShelf || sh }); }
    }
    return map;
  }
  const fx = (id, label) => ` data-fx data-fx-group="content" data-fx-id="cst-${esc(id)}" data-fx-hints="ok:${esc(label)};back:${esc(t('Início'))}"`;

  function rowHtml(item, i) {
    const saves = st.view === 'saves';
    const open = !item.memoryCard && st.lib.has(norm(item.title));
    const info = saves ? t({ one: '{n} arquivo', other: '{n} arquivos' }, { n: item.files }) : t({ one: '{n} mod', other: '{n} mods' }, { n: item.mods });
    const tag = open ? 'button type="button"' : 'div tabindex="0"';
    return `<${tag} class="fknv-row" data-cst-i="${i}"${fx('row-' + i, open ? t('Abrir jogo') : t('Ver'))}>
      <span class="fknv-ico">${saves ? ICO.save : ICO.mods}</span>
      <span class="fknv-copy"><strong>${esc(item.memoryCard ? t('Memory Card dos consoles') : item.title)}</strong>
        <span class="fknv-devs">${item.devices.map(d => `<span class="fknv-dev">${ICO.device}<span>${esc(deviceName(d))}</span>${item.devices.length > 1 && d.at ? `<small>${esc(fmtDate(d.at))}</small>` : ''}</span>`).join('')}</span></span>
      <span class="fknv-meta"><strong>${esc(fmtBytes(item.bytes))}</strong><small>${esc([info, fmtDate(item.at)].filter(Boolean).join(' · '))}</small></span>
      <span class="fknv-go">${open ? ICO.open : ''}</span>
    </${open ? 'button' : 'div'}>`;
  }

  function empty(icon, title, text) {
    return `<div class="fknv-empty" role="status">${icon}<h2>${esc(title)}</h2><p>${esc(text)}</p></div>`;
  }

  function body() {
    const data = st.data;
    if (!data) return st.error ? empty(ICO.cloud, t('Não foi possível abrir a nuvem'), st.error) : empty(ICO.cloud, t('Lendo a sua nuvem…'), '');
    if (!data.account) return empty(ICO.cloud, t('Entre na sua conta para ver a nuvem'), t('Em Configurações, abra Conta e nuvem e entre no Orbitals Cloud.'));
    const saves = st.view === 'saves';
    const part = data[st.view];
    const found = filterItems(part.items, st.search);
    st.found = found;
    const rows = found.slice(0, st.shown);
    const note = part.error || (saves && part.onlyHere ? t('Por enquanto aparecem só os saves enviados por este aparelho.') : saves && part.truncated ? t('A lista é grande demais e está incompleta. Seus saves continuam guardados.') : '');
    const list = rows.length ? `<div class="fknv-list">${rows.map(rowHtml).join('')}</div>`
      : part.error ? '' : st.search ? empty(ICO.cloud, t('Nada encontrado'), t('Tente outro nome de jogo ou de aparelho.'))
        : saves ? empty(ICO.save, t('Nenhum save na nuvem'), t('Os saves enviados pelos seus aparelhos aparecem aqui.'))
          : empty(ICO.mods, t('Nenhum mod na nuvem'), t('Envie os mods pela aba Mods na página do jogo.'));
    return `${note ? `<p class="fknv-note" role="status">${esc(note)}</p>` : ''}${list}${found.length > rows.length ? `<button type="button" class="fknv-btn fknv-more" data-cst-more${fx('more', t('Mostrar mais'))}>${esc(t('Mostrar mais ({n})', { n: found.length - rows.length }))}</button>` : ''}`;
  }

  function usageHtml() {
    const d = st.data;
    if (!d || !d.account) return '';
    const pct = d.mods.limit ? Math.min(100, d.mods.used / d.mods.limit * 100) : 0;
    const card = (view, icon, label, value, sub, bar) => `<button type="button" class="fknv-card${st.view === view ? ' is-on' : ''}" data-cst-view="${view}" aria-pressed="${st.view === view}"${fx('view-' + view, label)}${st.view === view ? ' data-fx-default' : ''}>
      <span class="fknv-card-ico">${icon}</span><span class="fknv-card-copy"><span class="fknv-card-lbl">${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(sub)}</small>${bar}</span></button>`;
    const games = n => t({ one: '{n} jogo', other: '{n} jogos' }, { n: n.toLocaleString(loc()) });
    return `<div class="fknv-cards">${card('saves', ICO.save, t('Saves'), fmtBytes(d.saves.bytes), games(d.saves.items.length), '')}${card('mods', ICO.mods, t('Mods'), fmtBytes(d.mods.used),
      d.mods.limit ? t('{jogos}, de {limite} disponíveis', { jogos: games(d.mods.items.length), limite: fmtBytes(d.mods.limit) }) : games(d.mods.items.length),
      d.mods.limit ? `<span class="fknv-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="${esc(t('Espaço de mods usado'))}"><span style="width:${pct > 0 ? Math.max(1, pct) : 0}%"></span></span>` : '')}</div>`;
  }

  function paint(focusId) {
    if (!st || !st.host.isConnected) return;
    const has = !!(st.data && st.data.account);
    st.host.innerHTML = `<div class="fknv-scroll"><section class="fknv${st.engine ? ' is-tv' : ''}" aria-label="${esc(t('Nuvem'))}">
      <header class="fknv-head"><div><h1>${esc(t('Nuvem'))}</h1><p>${esc(t('Saves e mods guardados na sua conta, de todos os aparelhos.'))}</p></div>
        ${has ? `<label class="fknv-search"><span>${esc(t('Buscar na nuvem'))}</span><input type="search" data-cst-search value="${esc(st.search)}" placeholder="${esc(t('Jogo ou aparelho'))}" autocomplete="off"${fx('search', t('Digitar busca'))}></label>` : ''}
        <button type="button" class="fknv-btn fknv-refresh${st.loading ? ' is-busy' : ''}" data-cst-refresh aria-label="${esc(t('Atualizar'))}" title="${esc(t('Atualizar'))}"${fx('refresh', t('Atualizar'))}${has ? '' : ' data-fx-default'}>${ICO.refresh}</button></header>
      ${usageHtml()}<div class="fknv-body" aria-busy="${st.loading}">${body()}</div></section></div>`;
    bind();
    if (focusId) focusOn(focusId);
  }
  function focusOn(id) {
    const el = st.host.querySelector(`[data-fx-id="${CSS.escape(id)}"]`);
    if (!el) return;
    if (st.engine) st.engine.focus(el, 'restore');
    if (!st.engine || el.tagName === 'INPUT') el.focus({ preventScroll: true });
    if (el.tagName === 'INPUT') el.setSelectionRange(el.value.length, el.value.length);
  }

  // só a lista: o campo de busca continua o mesmo e não perde a digitação
  function paintBody() { const b = st.host.querySelector('.fknv-body'); if (b) { b.innerHTML = body(); bindBody(); } }
  function openRow(el) {
    const item = st.found && st.found[Number(el.dataset.cstI)];
    const ref = item && !item.memoryCard && st.lib.get(norm(item.title));
    if (ref && st.openGame) st.openGame(ref.game, ref.shelf, st.view);
  }
  function bindBody() {
    st.host.querySelectorAll('button[data-cst-i]').forEach(b => { b.onclick = () => openRow(b); });
    const more = st.host.querySelector('[data-cst-more]');
    if (more) more.onclick = () => { const first = st.shown; st.shown += PAGE; paintBody(); focusOn(`cst-row-${first}`); };
  }
  function bind() {
    bindBody();
    st.host.querySelectorAll('[data-cst-view]').forEach(b => { b.onclick = () => { st.view = b.dataset.cstView; st.shown = PAGE; paint(`cst-view-${st.view}`); }; });
    st.host.querySelector('[data-cst-refresh]').onclick = () => load(true, 'cst-refresh');
    const search = st.host.querySelector('[data-cst-search]');
    if (search) search.oninput = () => { const mine = st; clearTimeout(mine.timer); mine.timer = setTimeout(() => { if (st !== mine) return; st.search = search.value; st.shown = PAGE; paintBody(); }, 160); };
  }

  async function load(force, focusId) {
    const mine = st;
    if (!mine || mine.loading) return;
    if (!force && cache && Date.now() - cache.at < FRESH_MS) { mine.data = cache.data; paint(focusId); return; }
    mine.loading = true;
    mine.error = '';
    paint(focusId);
    try {
      const data = await root.boxshelf.fork.cloudStorageGet();
      cache = data && data.account ? { at: Date.now(), data } : null;
      mine.data = data;
    } catch (e) {
      console.warn('[fork:cloud-storage] list failed:', e && e.message);
      mine.data = null;
      mine.error = t('A nuvem está com problema agora. Tente de novo em alguns minutos.');
    }
    mine.loading = false;
    if (st !== mine) return;
    const active = mine.engine ? mine.engine.focused() : root.document.activeElement;
    paint(active && mine.host.contains(active) ? active.dataset.fxId : '');
  }

  /** opts: { openGame(game, shelf, view), engine? }. Com engine a tela é a do Console. */
  function mount(host, ctx, opts = {}) {
    unmount();
    st = { host, ctx, engine: opts.engine || null, openGame: opts.openGame, view: 'saves', search: '', shown: PAGE, data: null, error: '', loading: false, found: [], timer: 0 };
    st.lib = library();
    load(false);
  }
  function unmount() { if (st) clearTimeout(st.timer); st = null; }

  function handleAction(act, engine) {
    if (!st) return false;
    if (act === 'back') return 'bar';
    if (act === 'ok') {
      const f = engine.focused();
      if (f && st.host.contains(f)) { if (f.tagName === 'INPUT') f.focus(); else f.click(); return true; }
    }
    if (engine.handle(act)) return true;
    return act === 'up' ? 'bar' : false;
  }

  const api = { mount, unmount, handleAction, fmtBytes, filterItems };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CLOUD_STORAGE = api;
})(typeof window !== 'undefined' ? window : globalThis);
