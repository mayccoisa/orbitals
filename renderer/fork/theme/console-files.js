'use strict';
// [FORK] Arquivos do Console (docs/APPS-CONSOLE-PLAN.md, fatia 2). A tela não toca no disco: tudo passa por
// main/fork/file-manager.js, que confere cada caminho. Montada e desmontada pela seção Apps (console-apps.js).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const R = () => root.FORK_FILES_RULES;
  const api = () => (root.boxshelf && root.boxshelf.fork) || {};
  const esc = v => root.FORK_ESC(v);
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = {
    folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 18 5-5 3.5 3.5L16 13l4 4"/>'),
    video: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>'),
    audio: svg('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
    doc: svg('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'),
    archive: svg('<path d="M4 8h16v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM3 4h18v4H3zM10 12h4"/>'),
    program: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8.5h18M7 13l2.5 2L7 17M12 17h4"/>'),
    other: svg('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>'),
    drive: svg('<rect x="3" y="13" width="18" height="7" rx="2"/><path d="m5.5 13 2-8h9l2 8M7 16.5h.01M10.5 16.5h6"/>'),
    home: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'),
    star: svg('<path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>')
  };
  const PLACE_ICO = { home: 'home', desktop: 'program', downloads: 'folder', documents: 'doc', pictures: 'image', videos: 'video', music: 'audio' };
  const PREF = 'fork.files.view';

  let st = null;                 // só existe com a tela montada
  let clip = null;               // { op, paths, names }: o que foi copiado ou recortado
  let job = null;                // operação em andamento
  let last = { dir: '', filter: 'all' }; // ao voltar para os Arquivos, a mesma pasta
  let listening = false;
  const thumbs = new Map();      // caminho|data → imagem
  const pref = () => { try { return { grid: true, sort: 'name', ...JSON.parse(root.localStorage.getItem(PREF) || '{}') }; } catch (e) { console.warn('[fork:files] preferência', e.message); return { grid: true, sort: 'name' }; } };
  const setPref = p => { try { root.localStorage.setItem(PREF, JSON.stringify({ ...pref(), ...p })); } catch (e) { console.warn('[fork:files] preferência', e.message); } };
  const ask = (fn, ...a) => Promise.resolve(api()[fn] ? api()[fn](...a) : { ok: false }).catch(e => ({ ok: false, error: e.message }));

  function say(text, bad) {
    const el = st && st.host.querySelector('.fkfm-say');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('bad', !!bad);
    clearTimeout(st.sayTimer);
    if (text) st.sayTimer = setTimeout(() => say(''), bad ? 9000 : 5000);
  }

  // ---- o que está em foco ----
  function focusedEntry() {
    const f = st && st.engine.focused();
    if (!f || !st.host.contains(f)) return null;
    if (f.hasAttribute('data-fi')) return st.shown[+f.getAttribute('data-fi')] || null;
    if (f.hasAttribute('data-fx-open')) return st.extra[+f.getAttribute('data-fx-open')] || null;
    return null;
  }

  // ---- desenho ----
  const hints = `ok:${t('Abrir')};x:${t('Opções')}`;
  function tile(i) {
    const e = st.shown[i], F = R();
    return `<button type="button" class="fkfm-item${clip && clip.op === 'move' && clip.paths.includes(e.path) ? ' is-cut' : ''}" data-fi="${i}" data-fx data-fx-group="content" data-fx-id="f-${esc(e.name)}"${i ? '' : ' data-fx-default'} data-fx-hints="${hints}">
      <span class="fkfm-art k-${e.kind}">${ICO[e.kind]}</span><span class="fkfm-name">${esc(e.name)}</span>
      <span class="fkfm-size">${e.dir ? '' : F.fmtSize(e.size)}</span><span class="fkfm-date">${F.fmtDate(e.mtime)}</span></button>`;
  }
  function sideHtml() {
    const p = st.places, on = path => (st.dir && st.dir.dir.toLowerCase() === path.toLowerCase() ? ' sel' : '');
    const btn = (path, label, ico, more = '') => `<button type="button" class="fkfm-place${on(path)}" data-go="${esc(path)}" data-fx data-fx-group="files-side" data-fx-id="p-${esc(path)}" data-fx-hints="ok:${t('Abrir')}">${ICO[ico]}<span>${esc(label)}</span>${more}</button>`;
    return `<nav class="fkfm-side" aria-label="${t('Lugares')}">
      <button type="button" class="fkfm-place${st.dir ? '' : ' sel'}" data-go="" data-fx data-fx-group="files-side" data-fx-id="p-start" data-fx-hints="ok:${t('Abrir')}">${ICO.star}<span>${t('Visão geral')}</span></button>
      <p class="fkfm-cap">${t('Acesso rápido')}</p>${p.quick.map(q => btn(q.path, R().PLACES[q.id] || q.path, PLACE_ICO[q.id] || 'folder')).join('')}
      <p class="fkfm-cap">${t('Discos')}</p>${p.drives.map(d => btn(d.path, d.name, 'drive', `<i class="fkfm-bar"><b style="width:${Math.round((1 - d.free / d.total) * 100)}%"></b></i>`)).join('')}
    </nav>`;
  }
  function startHtml() {
    st.extra = [];
    const card = e => { st.extra.push(e); return `<button type="button" class="fkfm-item" data-fx-open="${st.extra.length - 1}" data-fx data-fx-group="content" data-fx-id="s-${esc(e.path)}" data-fx-hints="${hints}"><span class="fkfm-art k-${e.kind}">${ICO[e.kind]}</span><span class="fkfm-name">${esc(e.name)}</span></button>`; };
    const p = st.places, F = R();
    const block = (title, list) => (list.length ? `<section class="fkfm-block"><h3>${title}</h3><div class="fkfm-grid">${list.map(card).join('')}</div></section>` : '');
    return `<section class="fkfm-block"><h3>${t('Discos')}</h3><div class="fkfm-drives">${p.drives.map((d, i) => { st.extra.push({ path: d.path, name: d.name, dir: true, kind: 'folder', drive: true }); return `<button type="button" class="fkfm-drive" data-fx-open="${st.extra.length - 1}" data-fx data-fx-group="content" data-fx-id="d-${esc(d.path)}"${i ? '' : ' data-fx-default'} data-fx-hints="ok:${t('Abrir')}">${ICO.drive}<span class="fkfm-name">${esc(d.name)}</span><i class="fkfm-bar"><b style="width:${Math.round((1 - d.free / d.total) * 100)}%"></b></i><small>${t('{livre} livres de {total}', { livre: F.fmtSize(d.free), total: F.fmtSize(d.total) })}</small></button>`; }).join('')}</div></section>
      ${block(t('Favoritos'), p.favorites)}${block(t('Abertos há pouco'), p.recents)}`;
  }
  function headHtml() {
    if (!st.dir) return `<header class="fkfm-head"><h2>${t('Arquivos')}</h2></header>`;
    const c = R().crumbs(st.dir.dir);
    return `<header class="fkfm-head"><h2>${esc(st.dir.name)}</h2><p class="fkfm-path">${c.map(x => `<span>${esc(x.name)}</span>`).join('<i>›</i>')}</p>
      <nav class="fkc-tabs fkfm-tabs" aria-label="${t('Filtro')}">${R().FILTERS.map(f => `<button type="button" class="fkl-tab${st.filter === f.id ? ' sel' : ''}" data-filter="${f.id}" data-fx data-fx-tab data-fx-group="files-tabs" data-fx-id="ft-${f.id}">${f.label}</button>`).join('')}</nav></header>`;
  }
  function footHtml() {
    return `<footer class="fkfm-foot"><span class="fkfm-clip"${clip ? '' : ' hidden'}>${clip ? esc((clip.op === 'copy' ? t('Copiado: {nome}', { nome: clip.names[0] }) : t('Recortado: {nome}', { nome: clip.names[0] })) + '. ' + t('Abra o destino e escolha Colar aqui.')) : ''}</span><span class="fkfm-job" hidden></span><span class="fkfm-say" role="status" aria-live="polite"></span></footer>`;
  }

  function dropGrid() { if (st && st.vg) { st.vg.destroy(); st.vg = null; } }
  function render(focusName) {
    if (!st) return;
    dropGrid();
    const F = R(), p = pref();
    st.shown = st.dir ? F.sortEntries(F.filterEntries(st.dir.entries, st.filter), p.sort) : [];
    const list = !st.dir ? startHtml()
      : st.shown.length ? `<div class="fkfm-grid${p.grid ? '' : ' is-list'}"></div>`
        : root.FORK_CONSOLE.emptyState({ icon: 'collections', title: st.filter === 'all' ? t('Pasta vazia') : t('Nada deste tipo aqui'), text: st.filter === 'all' ? t('Use Opções para colar ou criar uma pasta.') : t('Troque o filtro para ver o resto da pasta.'), action: `<button type="button" class="fkc-btn" data-up data-fx data-fx-group="content" data-fx-id="up" data-fx-hints="ok:${t('Voltar')};x:${t('Opções')}">${t('Voltar uma pasta')}</button>` });
    st.host.innerHTML = `<div class="fkfm${st.dir ? ' in-dir' : ''}">${sideHtml()}<div class="fkfm-col">${headHtml()}<div class="fkfm-main">${list}</div>${footHtml()}</div>${st.dir ? '<aside class="fkfm-info" aria-hidden="true"></aside>' : ''}</div>`;
    const grid = st.dir && st.host.querySelector('.fkfm-grid');
    if (grid) {
      if (st.shown.length > root.FORK_VGRID.MIN) {
        st.vg = root.FORK_VGRID.attach({ grid, scroller: st.host.querySelector('.fkfm-main'), count: st.shown.length, tileHtml: tile, onTiles: wantThumbs, attr: 'data-fi',
          focusedIndex: () => { const f = st && st.engine.focused(); return f && f.hasAttribute('data-fi') ? +f.getAttribute('data-fi') : -1; } });
      } else { grid.innerHTML = st.shown.map((_, i) => tile(i)).join(''); wantThumbs([...grid.children]); }
    }
    paintJob();
    const at = focusName ? st.shown.findIndex(e => e.name === focusName) : 0;
    const el = grid ? (at > 0 && st.vg ? st.vg.tile(at) : grid.querySelector(`[data-fi="${Math.max(0, at)}"]`)) : null;
    if (el) { st.engine.focus(el); if (st.vg) st.vg.sync(); } else st.engine.enterGroup('content', st.host);
    info();
  }

  // ---- miniaturas: quatro por vez, só do que está desenhado ----
  function wantThumbs(els) {
    for (const el of els) { const e = st.shown[+el.getAttribute('data-fi')]; if (e && (e.kind === 'image' || e.kind === 'video')) st.queue.push([el, e]); }
    pump();
  }
  async function thumbOf(e, size) {
    const k = `${e.path}|${e.mtime}|${size}`;
    if (thumbs.has(k)) return thumbs.get(k);
    const r = await ask('filesThumb', e.path, size);
    thumbs.set(k, (r && r.url) || '');
    if (thumbs.size > 240) thumbs.delete(thumbs.keys().next().value);
    return thumbs.get(k);
  }
  function pump() {
    while (st && st.running < 4 && st.queue.length) {
      const me = st, [el, e] = st.queue.pop(); // o que entrou por último é o que está na tela agora
      if (!el.isConnected) continue;
      me.running++;
      thumbOf(e, 240).then(url => { if (url && el.isConnected) putImg(el.querySelector('.fkfm-art'), url); }).finally(() => { me.running--; if (st === me) pump(); });
    }
  }
  function putImg(box, url) {
    const img = document.createElement('img');
    img.src = url; img.alt = ''; img.decoding = 'async';
    box.replaceChildren(img);
    box.classList.add('has-img');
  }

  // ---- painel do item em foco ----
  function info() {
    const box = st && st.host.querySelector('.fkfm-info');
    if (!box) return;
    const e = focusedEntry(), F = R();
    if (st.infoOf === (e && e.path) && box.childElementCount) return;
    st.infoOf = e && e.path;
    clearTimeout(st.infoTimer);
    box.innerHTML = e ? `<div class="fkfm-big k-${e.kind}">${ICO[e.kind]}</div><h3>${esc(e.name)}</h3><p>${F.KINDS[e.kind]}${e.dir ? '' : ' · ' + F.fmtSize(e.size)}</p><p>${F.fmtDate(e.mtime)}</p>` : '';
    if (e && ['image', 'video', 'doc'].includes(e.kind)) st.infoTimer = setTimeout(() => thumbOf(e, 640).then(url => { if (url && st && st.infoOf === e.path && box.isConnected) putImg(box.querySelector('.fkfm-big'), url); }), 180);
  }

  // ---- navegação ----
  // Com uma janela ou camada por cima (aviso, Busca, resumo da sessão), redesenhar roubaria o foco dela
  const covered = () => !!document.querySelector('.fk-modal-backdrop') || !!st.engine.top();
  async function go(dir, focusName) {
    if (!st) return;
    const me = st, token = ++st.token;
    const slow = setTimeout(() => { if (st === me && token === me.token) say(t('Abrindo…')); }, 400);
    const [r, places] = await Promise.all([dir ? ask('filesList', dir) : null, dir && st.places ? st.places : ask('filesPlaces')]);
    clearTimeout(slow);
    while (st === me && token === me.token && covered()) await new Promise(ok => setTimeout(ok, 200));
    if (st !== me || token !== me.token) return;
    st.places = places && places.quick ? places : st.places || { quick: [], drives: [], favorites: [], recents: [] };
    if (dir && !(r && r.ok)) {
      if (!st.host.childElementCount) { st.dir = null; render(); }
      say((r && r.error) || t('Não foi possível abrir esta pasta.'), true);
      return;
    }
    if (!st.dir || !r || r.dir !== st.dir.dir) st.filter = 'all';
    st.dir = r;
    last = { dir: r ? r.dir : '' };
    render(focusName);
    if (r && r.truncated) say(t('Pasta muito grande: aparecem os primeiros 20.000 itens.'));
  }
  const reload = name => go(st && st.dir ? st.dir.dir : '', name || (focusedEntry() || {}).name);
  /** false quando já está no começo dos Arquivos: quem hospeda volta para os Apps. */
  function up() {
    if (!st || !st.dir) return false;
    go(st.dir.parent, st.dir.name);
    return true;
  }

  async function openEntry(e) {
    if (!e) return;
    if (e.dir) { go(e.path); return; }
    let r = await ask('filesOpen', e.path, false);
    if (r && r.needsConfirm) {
      const yes = await root.FORK_CONFIRM.ask({ title: r.program ? t('Abrir este programa?') : t('Abrir este arquivo?'), item: e.name, danger: false, action: t('Abrir assim mesmo'),
        text: r.program ? t('Ele vai rodar no seu PC. Abra só se você confia de onde veio.') : t('O Orbitals não conhece este tipo de arquivo. O Windows decide como abrir.') });
      if (!yes) return;
      r = await ask('filesOpen', e.path, true);
    }
    if (r && r.ok) say(t('Aberto no Windows: {nome}', { nome: e.name })); else say((r && r.error) || t('Não foi possível abrir.'), true);
  }

  // ---- ações ----
  const typeName = (title, value) => root.FORK_CONSOLE_SETTINGS_NATIVE.askText({ title, sub: '', value });
  async function done(p, name, msg) {
    const r = await p;
    if (r && r.ok) { await reload(name); say(msg); } else { say((r && r.error) || t('Não foi possível concluir.'), true); }
  }
  async function paste() {
    if (!clip || !st || !st.dir) return;
    const o = { op: clip.op, paths: clip.paths, dir: st.dir.dir };
    let r = await ask('filesTransfer', o);
    if (r && r.conflicts) {
      const c = await root.FORK_CONFIRM.pick({ title: t('Já existe um item com esse nome aqui.'), item: r.conflicts[0], options: [
        { id: 'both', label: t('Manter os dois'), sub: t('O novo ganha um número no nome') }, { id: 'replace', label: t('Substituir'), sub: t('O antigo vai para a Lixeira') }] });
      if (!c) return;
      r = await ask('filesTransfer', { ...o, conflict: c });
    }
    if (r && r.nothing) { clip = null; reload(); say(t('Já está nesta pasta.')); } else if (!r || !r.ok) say((r && r.error) || t('Não foi possível concluir.'), true);
    else if (clip && clip.op === 'move') clip = null;
  }
  async function act(id, e) {
    if (!st) return;
    if (id === 'open') openEntry(e);
    else if (id === 'copy' || id === 'cut') { clip = { op: id === 'copy' ? 'copy' : 'move', paths: [e.path], names: [e.name] }; render(e.name); }
    else if (id === 'paste') paste();
    else if (id === 'cancel') { if (job) ask('filesCancel', job.id); }
    else if (id === 'favorite') { const on = !isFav(e); await ask('filesFavorite', e.path, on); const me = st, p = me && await ask('filesPlaces'); if (me && st === me) { if (p && p.quick) st.places = p; if (!st.dir) reload(); say(on ? t('Nos favoritos.') : t('Fora dos favoritos.')); } }
    else if (id === 'extract') { const r = await ask('filesExtract', e.path); if (!r || !r.ok) say((r && r.error) || t('Não foi possível concluir.'), true); }
    else if (id === 'rename') { const n = await typeName(t('Renomear'), e.name); if (n && n !== e.name) done(ask('filesRename', e.path, n), n, t('Nome trocado.')); }
    else if (id === 'mkdir') { const n = await typeName(t('Nova pasta'), ''); if (n && st) done(ask('filesMkdir', st.dir.dir, n), n, t('Pasta criada.')); }
    else if (id === 'view') { setPref({ grid: !pref().grid }); render(e && e.name); }
    else if (id === 'sort') { const s = await root.FORK_CONFIRM.pick({ title: t('Ordenar'), options: R().SORTS }); if (s) { setPref({ sort: s }); render(e && e.name); } }
    else if (id === 'trash') {
      const i = st.shown.indexOf(e), next = st.shown[i + 1] || st.shown[i - 1];
      if (await root.FORK_CONFIRM.ask({ title: t('Mover para a Lixeira?'), item: e.name, action: t('Mover para a Lixeira'), text: t('Dá para trazer de volta pela Lixeira do Windows.') })) done(ask('filesTrash', [e.path]), next && next.name, t('Foi para a Lixeira.'));
    }
  }
  const isFav = e => !!(e && st.places.favorites.some(f => f.path.toLowerCase() === e.path.toLowerCase()));
  async function menu() {
    const e = focusedEntry();
    const options = R().menuFor({ entry: e, writable: st.dir ? st.dir.writable : false, inDir: !!st.dir, clip, favorite: isFav(e), job: !!job, grid: pref().grid });
    if (!options.length) return;
    const id = await root.FORK_CONFIRM.pick({ title: t('Opções'), item: e ? e.name : st.dir ? st.dir.name : '', options });
    if (id) act(id, e);
  }

  // ---- andamento: chega mesmo com a tela fechada ----
  function paintJob() {
    const el = st && st.host.querySelector('.fkfm-job');
    if (!el) return;
    el.hidden = !job;
    if (!job) return;
    const pct = job.total ? Math.min(100, Math.floor(job.done / job.total * 100)) : 0;
    const word = job.op === 'copy' ? t('Copiando') : job.op === 'move' ? t('Movendo') : t('Extraindo');
    el.innerHTML = `<span>${word}${job.item ? ' ' + esc(job.item) : ''}</span><i class="fkfm-bar"><b style="width:${job.op === 'extract' ? 100 : pct}%"></b></i>${job.op === 'extract' ? '' : `<span>${pct}%</span>`}`;
  }
  function onProgress(p) {
    if (p.state === 'running') { job = p; paintJob(); return; }
    job = null;
    const bad = p.state === 'error';
    const text = p.state === 'canceled' ? t('Cancelado. Nada ficou pela metade.') : bad ? p.message || t('Não foi possível concluir.')
      : p.left ? t('Pronto, mas {n} itens ficaram na pasta de origem.', { n: p.left })
        : p.op === 'copy' ? t('Copiado.') : p.op === 'move' ? t('Movido.') : t('Extraído.');
    if (!st) { if (root.FORK_BG_ACTIVITY && root.FORK_BG_ACTIVITY.toast) root.FORK_BG_ACTIVITY.toast(t('Arquivos'), text, bad ? { type: 'error' } : {}); return; }
    // copiar de novo o mesmo item é comum: a cópia continua guardada; o recorte já saiu ao colar
    paintJob();
    say(text, bad);
    if (st.dir) {
      reload(p.dir && p.dir.toLowerCase() === st.dir.dir.toLowerCase() && p.names ? p.names[0] : '').then(() => say(text, bad));
    }
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b || !st) return;
    if (b.hasAttribute('data-fi')) openEntry(st.shown[+b.getAttribute('data-fi')]);
    else if (b.hasAttribute('data-fx-open')) openEntry(st.extra[+b.getAttribute('data-fx-open')]);
    else if (b.hasAttribute('data-go')) go(b.getAttribute('data-go'));
    else if (b.hasAttribute('data-filter')) setFilter(b.getAttribute('data-filter'));
    else if (b.hasAttribute('data-up')) up();
  }
  function onMenu(ev) {
    const b = ev.target.closest('[data-fi],[data-fx-open]');
    if (!b || !st) return;
    ev.preventDefault();
    st.engine.focus(b);
    menu();
  }
  function setFilter(id) { st.filter = id; render(); }

  function mount(host, engine) {
    unmount();
    st = { host, engine, dir: null, places: null, shown: [], extra: [], filter: 'all', token: 0, queue: [], running: 0, vg: null };
    host.addEventListener('click', onClick);
    host.addEventListener('contextmenu', onMenu);
    st.off = engine.onChange(info);
    if (!listening && api().onFilesProgress) { listening = true; api().onFilesProgress(onProgress); } // uma vez só: a cópia continua com a tela fechada
    ask('filesStatus').then(s => { job = s && s.state === 'running' ? s : null; paintJob(); });
    go(last.dir);
  }
  function unmount() {
    if (!st) return;
    dropGrid();
    clearTimeout(st.sayTimer); clearTimeout(st.infoTimer);
    st.off();
    st.host.removeEventListener('click', onClick);
    st.host.removeEventListener('contextmenu', onMenu);
    st.host.innerHTML = '';
    st = null;
    thumbs.clear();
  }
  function handleAction(a, engine) {
    if (!st) return false;
    if (a === 'back') return up() ? true : 'apps';
    if (a === 'x') { menu(); return true; }
    if (a === 'lt' || a === 'rt') { if (st.dir) setFilter(root.FORK_FOCUS.cycle(R().FILTERS.map(f => f.id), st.filter, a === 'rt' ? 1 : -1)); return true; }
    engine.handle(a);
    if (st && st.vg) st.vg.sync();
    return true;
  }

  root.FORK_CONSOLE_FILES = { mount, unmount, handleAction, inDir: () => !!(st && st.dir), openDir: d => go(d) };
})(window);
