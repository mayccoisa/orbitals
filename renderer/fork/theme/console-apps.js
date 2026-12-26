'use strict';
// [FORK] Seção Apps do Console (docs/APPS-CONSOLE-PLAN.md): quadros dos apps, Arquivos, central de música e os sites que
// abrem por cima da tela (main/fork/web-apps.js). Input só pela casca (console.js); aberta, a página é a camada do topo.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const R = () => root.FORK_APPS_RULES;
  const api = () => (root.boxshelf && root.boxshelf.fork) || {};
  const esc = v => root.FORK_ESC(v);
  const os = () => (root.boxshelf && root.boxshelf.platform && root.boxshelf.platform.os) || 'windows';
  const svg = d => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // desenhos próprios: nada de marca refeita à mão
  const ART = {
    youtube: svg('<rect x="5" y="9" width="38" height="26" rx="6"/><path d="m20.5 16.5 10 5.5-10 5.5zM17 41h14"/>'),
    ytmusic: svg('<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="9"/><path d="m22 20.5 6 3.5-6 3.5z"/>'),
    netflix: svg('<rect x="5" y="9" width="38" height="25" rx="4"/><path d="M16 41h16M20 16.5v10M28 16.5v10M20 16.5l8 10"/>'),
    prime: svg('<path d="M6 14h36v7a4 4 0 0 0 0 8v7H6v-7a4 4 0 0 0 0-8z"/><path d="m21 19.5 9 5.5-9 5.5z"/>'),
    disney: svg('<path d="M9 41V22l5-5 5 5v19M29 41V22l5-5 5 5v19M19 41V15l5-8 5 8v26M5 41h38"/><path d="M22 41v-7a2 2 0 0 1 4 0v7"/>'),
    crunchyroll: svg('<path d="M24 6a18 18 0 1 0 18 18"/><path d="M24 15a9 9 0 1 0 9 9"/><path d="m36 5 1.8 4.2L42 11l-4.2 1.8L36 17l-1.8-4.2L30 11l4.2-1.8z"/>'),
    browser: svg('<circle cx="24" cy="24" r="18"/><path d="M6 24h36M24 6c6 5 8 11 8 18s-2 13-8 18c-6-5-8-11-8-18s2-13 8-18z"/>'),
    stremio: svg('<path d="M6 19h36v20a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM6 19l2-9 34-3 0 6zM16 9.5l-3 9M27 8.5l-3 9M37 7.7l-3 9"/><path d="m21 26 8 4.5-8 4.5z"/>'),
    music: svg('<path d="M7 30v-6a17 17 0 0 1 34 0v6"/><rect x="5" y="28" width="9" height="13" rx="4"/><rect x="34" y="28" width="9" height="13" rx="4"/>'),
    discord: svg('<path d="M6 10h26a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H17l-8 7v-7a4 4 0 0 1-3-4z"/><path d="M41 18a4 4 0 0 1 2 3.5v11a4 4 0 0 1-3 4v5l-6-5h-9M14 20h.01M21 20h.01M28 20h.01"/>'),
    files: svg('<path d="M5 14a4 4 0 0 1 4-4h9l4 5h17a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M5 21h38"/>'),
    program: svg('<rect x="6" y="8" width="36" height="32" rx="5"/><path d="M6 17h36M13 12.5h.01M18 12.5h.01"/>')
  };

  let st = null;      // { host, ctx, engine, shell, view: 'home'|'files'|'browser'|'music', list }
  let web = null;     // { app, el, state, busy }
  let bg = null;
  let offWeb = null;
  let bodyWatch = null;
  let last = 'home';

  // ---- quadros ----
  function homeHtml() {
    return `<div class="fkap"><div class="fkap-text"><h2></h2><p></p></div>
      <div class="fkap-row" role="list" aria-label="${t('Apps')}">${st.list.map((a, i) => `<button type="button" class="fkap-tile a-${a.kind === 'program' ? 'program' : a.id}" data-app="${esc(a.id)}" aria-label="${esc(a.name)}" data-fx data-fx-group="content" data-fx-id="app-${esc(a.id)}"${i ? '' : ' data-fx-default'} data-fx-hints="ok:${t('Abrir')}${extras(a).length ? `;x:${t('Opções')}` : ''}">${a.icon ? `<img src="${esc(a.icon)}" alt="" decoding="async">` : ART[a.kind === 'program' ? 'program' : a.id]}</button>`).join('')}</div></div>`;
  }
  const focusedApp = () => { const f = st && st.engine.focused(); return f && st.host.contains(f) ? st.list.find(a => a.id === f.getAttribute('data-app')) : null; };
  /** Nome, descrição e fundo seguem o quadro em foco. */
  function paint() {
    const a = st && st.view === 'home' && focusedApp();
    if (!a || !bg || bg.dataset.app === a.id) return;
    st.host.querySelector('.fkap-text h2').textContent = a.name;
    st.host.querySelector('.fkap-text p').textContent = a.text;
    const [cur, next] = bg.firstElementChild.classList.contains('on') ? bg.children : [...bg.children].reverse();
    next.className = 'fkap-bg-l on a-' + (a.kind === 'program' ? 'program' : a.id);
    cur.classList.remove('on');
    bg.dataset.app = a.id;
  }

  function leaveView() {
    if (st.view === 'files') root.FORK_CONSOLE_FILES.unmount();
    if (st.view === 'browser') root.FORK_CONSOLE_BROWSER.unmount();
    if (st.view === 'music' && root.FORK_MUSIC_HUB) root.FORK_MUSIC_HUB.unmount();
  }
  function show(view, req) {
    if (!st) return;
    leaveView();
    st.view = last = view;
    if (bg) { bg.hidden = view !== 'home'; bg.dataset.app = ''; }
    if (view === 'files') { st.host.innerHTML = '<div class="fkap-files"></div>'; root.FORK_CONSOLE_FILES.mount(st.host.firstElementChild, st.engine); return; }
    if (view === 'browser') {
      st.host.innerHTML = '<div class="fkap-browser"></div>';
      root.FORK_CONSOLE_BROWSER.mount(st.host.firstElementChild, st.engine, url => openWeb(st.list.find(a => a.id === 'browser'), url));
      return;
    }
    if (view === 'music') {
      st.host.innerHTML = '<div class="fkl-apps-host"></div>';
      root.FORK_MUSIC_HUB.mount(st.host.firstElementChild, { engine: st.engine, consoleMode: true, tab: req && req.tab, openWeb: !!(req && req.openWeb) });
      st.engine.enterGroup('content', st.host);
      return;
    }
    st.host.innerHTML = homeHtml();
    // volta ao quadro de onde saiu: a tela de dentro usa a mesma lembrança de foco
    const from = st.from && st.host.querySelector(`[data-app="${st.from}"]`);
    if (from) st.engine.focus(from); else st.engine.enterGroup('content', st.host);
    paint();
  }

  /** O programa instalado de um site da lista (Stremio), quando existe. */
  const program = a => R().installedApps(st.ctx.getShelves()).find(p => p.appId === a.id);
  const extras = a => (a.kind === 'web' && program(a) ? [{ id: 'here', label: t('Abrir aqui na tela') }, { id: 'program', label: t('Abrir o programa instalado') }] : []);
  function run(p) { st.ctx.launchGame(p.game, p.shelf); }
  function openApp(id, req) {
    const a = st && st.list.find(x => x.id === id);
    if (!a) return;
    st.from = a.id;
    if (a.kind === 'web') openWeb(a);
    else if (a.kind === 'files' || a.kind === 'browser') show(a.kind);
    else if (a.kind === 'music') show('music', { tab: a.tab, ...req });
    else run(a);
  }
  async function options() {
    const a = focusedApp(), list = a ? extras(a) : [];
    if (!list.length) return;
    const id = await root.FORK_CONFIRM.pick({ title: a.name, options: list });
    if (id === 'here') openWeb(a); else if (id === 'program' && st) run(program(a));
  }

  // ---- página por cima da tela ----
  function webHtml(a, state, message) {
    const btn = (id, label, def) => `<button type="button" class="fkc-btn" data-web="${id}" data-fx${def ? ' data-fx-default' : ''} data-fx-group="web" data-fx-id="web-${id}" data-fx-hints="ok:${t('Escolher')}">${label}</button>`;
    return `<div class="fkap-web-box a-${a.id}"><span class="fkap-web-ico">${ART[a.id]}</span><h2>${esc(a.name)}</h2>
      <p role="status">${esc(message || t('Abrindo…'))}</p>${state === 'error' ? `<div class="fkap-web-acts">${btn('retry', t('Tentar de novo'), true)}${btn('back', t('Voltar'))}</div>`
        : state === 'note' ? `<div class="fkap-web-acts">${btn('force', t('Abrir assim mesmo'), true)}${btn('back', t('Voltar'))}</div>` : `<span class="fkap-web-load"></span><p class="fkap-web-tip">${a.tv ? t('O analógico esquerdo move o mouse, Y deixa o vídeo no canto e View fecha.') : a.kind === 'browser' ? t('O analógico esquerdo move o mouse, X abre as opções e View fecha.') : a.corner ? t('O analógico esquerdo move o mouse, X pausa, Y deixa o vídeo no canto e View fecha.') : t('O analógico esquerdo move o mouse, X pausa e View fecha.')}</p>`}</div>`;
  }
  let cornerMouse = null; // quem desligou o mouse e mandou o vídeo para o canto o encontra desligado na volta
  function openWeb(a, url) {
    closeWeb();
    const el = document.createElement('div');
    el.className = 'fkap-web';
    el.setAttribute('data-fx-hints', `back:${t('Voltar')}`);
    el.innerHTML = webHtml(a, 'loading');
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-web]'); if (b && web && web.el === el) { if (b.dataset.web === 'back') closeWeb(); else load(b.dataset.web === 'force'); } });
    st.shell.modalHost().appendChild(el);
    web = { app: a, url, el, state: 'loading', busy: 0, typing: false, mouse: cornerMouse && cornerMouse.id === a.id ? cornerMouse.mouse : undefined };
    cornerMouse = null;
    root.dispatchEvent(new root.Event('fk:web'));
    st.engine.pushLayer(el, onWebAction, 'web');
    // janela do Orbitals por cima (aviso, configurações): a página sai da frente e volta sozinha
    bodyWatch = new root.MutationObserver(syncWeb);
    bodyWatch.observe(document.body, { childList: true });
    load();
    point(web);
  }
  function load(force) {
    const me = web;
    me.state = 'loading';
    me.el.innerHTML = webHtml(me.app, 'loading');
    Promise.resolve(api().webOpen(me.app.id, force, me.url)).then(r => { if (web === me && !(r && r.ok) && !(r && r.closed)) fail(r && r.error); }, e => { if (web === me) fail(e.message); });
  }
  function ask(state, message) { web.state = state; web.el.innerHTML = webHtml(web.app, state, message); if (st.engine.top() && st.engine.top().id === 'web') st.engine.enterGroup('web', web.el); }
  const fail = message => ask('error', message || t('Não abriu. Confira a internet e tente de novo.'));
  function syncWeb() {
    if (!web) return;
    const top = st && st.engine.top();
    const on = !web.typing && !document.querySelector('body > .fk-modal-backdrop') && !!top && top.id === 'web';
    if (on !== web.on) { web.on = on; api().webVisible(on); }
  }
  function onWebChanged(p) {
    if (!web || !p || p.id !== web.app.id) return;
    if (p.state === 'corner') cornerMouse = { id: p.id, mouse: web.mouse };
    if (p.state === 'closed' || p.state === 'corner') leaveWeb();
    else if (p.state === 'error') fail(p.message);
    else if (p.state === 'note') ask('note', p.message);
    else if (p.state === 'ask') answer(p.ask || {});
    else if (p.edit) type(p.edit); // tocaram num campo de texto da página
    else {
      const fresh = web.state !== 'ready';
      web.state = p.state;
      if (p.state === 'ready') { web.on = true; syncWeb(); if (fresh) setMouse(web, web.mouse !== false); } // de novo depois de "Tentar de novo": do lado de lá é outra página
    }
  }
  function onWebAction(act) {
    const me = web;
    if (!me) return false;
    const w = R().webAction(act, me.app);
    if (me.state !== 'ready') {
      if (act === 'back' || w.close) { closeWeb(); return true; }
      return me.state === 'loading'; // no erro e no aviso, o motor de foco anda pelos dois botões
    }
    if (w.close) { closeWeb(); return true; }
    if (w.menu) { menu(); return true; }
    if (w.corner) { toCorner(); return true; }
    if (!w.key || (me.busy > 1 && w.key !== 'back')) return true; // direcional segurado: não empilha comando na página; o B sempre passa
    me.busy++;
    Promise.resolve(api().webKey(w.key)).then(r => { if (web === me && r && r.edit) type(r.edit); }, e => console.warn('[fork:web]', e.message)).finally(() => { me.busy--; });
    return true;
  }
  // Controle como mouse (docs/MOUSE-CONTROLE-PLAN.md). Exceção à regra da casca: só com um site aberto, os analógicos são
  // lidos aqui, porque o ponteiro precisa do valor contínuo e as ações do console.js são passos.
  const warn = e => console.warn('[fork:web]', e.message);
  function setMouse(me, on) { me.mouse = on; Promise.resolve(api().webMouse(on)).catch(warn); }
  function point(me) {
    const tap = {};
    let last = 0, sent = 0, x = 0, y = 0, s = 0;
    const tick = ts => {
      if (web !== me) return;
      root.requestAnimationFrame(tick);
      const dt = Math.min(50, ts - (last || ts)) / 1000;
      last = ts;
      if (me.state !== 'ready' || !me.on || !document.hasFocus() || root.FORK_HUB.isGuideBlocked()) { x = y = s = tap.at = 0; return; } // o Guia abre sem tirar o foco daqui
      const pad = root.BS_activePad && root.BS_activePad();
      if (R().mouseTap(pad, tap, ts)) { setMouse(me, !me.mouse); x = y = s = 0; return; }
      if (!me.mouse) return;
      const v = R().mouseSticks(pad);
      x += v.x * dt; y += v.y * dt; s += v.scroll * dt;
      if ((!x && !y && !s) || ts - sent < 30) return;
      sent = ts;
      Promise.resolve(api().webPoint(x, y, s)).catch(warn);
      x = y = s = 0;
    };
    root.requestAnimationFrame(tick);
  }
  /** Com o mouse ligado, o analógico esquerdo não anda pelos itens (layouts/manager.js). */
  const mouseOn = () => !!(web && web.state === 'ready' && web.on && web.mouse);
  /** Pergunta da página: baixar um arquivo ou confirmar algo. */
  async function answer(q) {
    const me = web, size = q.bytes ? root.FORK_FILES_RULES.fmtSize(q.bytes) : '';
    const yes = q.kind === 'baixar'
      ? await root.FORK_CONFIRM.ask({ title: t('Baixar este arquivo?'), item: q.text, text: [q.from, size].filter(Boolean).join(' · '), note: t('Ele vai para a pasta Downloads. Baixe só de sites em que você confia.'), action: t('Baixar'), danger: false })
      : await root.FORK_CONFIRM.ask({ title: t('A página pergunta'), text: q.text, action: t('Confirmar'), danger: false });
    if (web === me) api().webAnswer(q.n, yes);
  }
  /** X no Navegador. */
  async function menu() {
    const me = web;
    const s = await Promise.resolve(api().webBrowser()).catch(e => { console.warn('[fork:web]', e.message); return null; });
    if (web !== me) return;
    const p = (s && s.page) || {};
    const id = await root.FORK_CONFIRM.pick({ title: p.title || me.app.name, options: [
      { id: 'type', label: t('Buscar ou digitar um endereço') },
      ...(p.url ? [{ id: 'fav', label: p.favorite ? t('Tirar dos favoritos') : t('Pôr nos favoritos') }] : []),
      { id: 'playpause', label: t('Tocar ou pausar o vídeo') },
      ...(p.forward ? [{ id: 'forward', label: t('Próxima página') }] : []),
      { id: 'reload', label: t('Recarregar a página') },
      { id: 'close', label: t('Fechar o Navegador') }] });
    if (web !== me || !id) return;
    if (id === 'close') closeWeb();
    else if (id === 'fav') api().webFavorite(!p.favorite);
    else if (id === 'playpause') { syncWeb(); api().webKey('playpause'); }
    else if (id !== 'type') api().webGo(id);
    else {
      me.typing = true; syncWeb();
      const v = await root.FORK_CONSOLE_SETTINGS_NATIVE.askText({ title: t('Buscar ou digitar um endereço'), sub: t('Sem um endereço, a busca é feita no Google.'), action: t('Abrir') });
      if (web !== me) return;
      me.typing = false; syncWeb();
      if (v) api().webOpen(me.app.id, false, v);
    }
  }
  /** Y: o vídeo aberto vai para o canto e a tela do Orbitals volta. */
  async function toCorner() {
    const me = web, r = await Promise.resolve(api().webCorner()).catch(e => { console.warn('[fork:web]', e.message); return null; });
    if (web !== me || !r || !r.empty) return;
    await root.FORK_CONFIRM.pick({ title: t('Nenhum vídeo aberto'), text: t('Comece um vídeo e aperte Y para deixar ele no canto da tela.'), options: [{ id: 'ok', label: t('Entendi') }] });
  }
  async function type(edit) {
    const me = web;
    if (me.typing) return;
    me.typing = true;
    syncWeb();
    const v = await root.FORK_CONSOLE_SETTINGS_NATIVE.askText({ title: edit.label || t('Escrever na página'), sub: edit.password ? t('O que você escrever aparece na tela. A senha vai só para esta página.') : '', value: edit.value, action: t('Pronto') });
    if (web !== me) return;
    me.typing = false;
    syncWeb();
    if (v !== null) await api().webText(v, edit.submit);
  }
  /** Tira a camada; a página já fechou. */
  function leaveWeb() {
    if (!web) return;
    const me = web;
    web = null;
    root.dispatchEvent(new root.Event('fk:web'));
    bodyWatch.disconnect();
    bodyWatch = null;
    if (st) st.engine.popLayer(me.el);
    me.el.remove();
    if (st) { st.engine.enterGroup('content', st.host); paint(); if (st.view === 'browser') root.FORK_CONSOLE_BROWSER.refresh(); }
  }
  function closeWeb() { if (web) { leaveWeb(); api().webClose(); } }

  // ---- contrato com a casca ----
  // req: { app, tab, openWeb } pede um app específico
  function mount(host, ctx, engine, shell, req) {
    unmount();
    st = { host, ctx, engine, shell, view: 'home', list: R().tiles(ctx.getShelves(), os()) };
    st.off = engine.onChange(() => { paint(); if (web && web.state === 'ready') syncWeb(); }); // camada dentro da própria tela (busca, resumo da sessão) também cobre a página
    if (api().onWebChanged) offWeb = api().onWebChanged(onWebChanged);
    bg = document.createElement('div');
    bg.className = 'fkap-bg';
    bg.innerHTML = '<div class="fkap-bg-l"></div><div class="fkap-bg-l"></div>';
    shell.backdrop().appendChild(bg);
    if (req && req.app) { show('home'); openApp(req.app, req); } else show(last === 'files' || (last === 'browser' && os() === 'windows') ? last : 'home');
  }
  function unmount() {
    if (!st) return;
    closeWeb();
    leaveView();
    st.off();
    if (offWeb) { offWeb(); offWeb = null; }
    if (bg) { bg.remove(); bg = null; }
    st = null;
  }
  function handleAction(act, engine) {
    if (!st) return false;
    if (st.view === 'files') {
      const r = root.FORK_CONSOLE_FILES.handleAction(act, engine);
      if (r === 'apps') show('home');
      return true;
    }
    if (st.view === 'browser') {
      if (root.FORK_CONSOLE_BROWSER.handleAction(act, engine) === 'apps') show('home');
      return true;
    }
    if (st.view === 'music') {
      if (root.FORK_MUSIC_HUB.handleAction(act, engine) === 'bar') show('home');
      return true;
    }
    if (act === 'back') return 'bar';
    if (act === 'x') { options(); return true; }
    if (act === 'lt' || act === 'rt') return true;
    engine.handle(act);
    return true;
  }
  function onClick(ev) { const b = ev.target.closest('[data-app]'); if (b && st && st.view === 'home' && st.host.contains(b)) openApp(b.getAttribute('data-app')); }
  document.addEventListener('click', onClick);

  root.FORK_CONSOLE_APPS = {
    mount, unmount, handleAction, open: (id, req) => openApp(id, req),
    refresh: () => { if (st && st.view === 'home') { const l = R().tiles(st.ctx.getShelves(), os()); if (l.length !== st.list.length) { st.list = l; show('home'); } } }, // a varredura achou um app
    inside: () => !!(st && st.view !== 'home'),
    hasTabs: () => !!(st && (st.view === 'music' || (st.view === 'files' && root.FORK_CONSOLE_FILES.inDir()))),
    backLabel: () => (st && st.view === 'files' && root.FORK_CONSOLE_FILES.inDir() ? t('Voltar') : t('Apps')),
    webOpen: () => !!web, mouseOn
  };
})(window);
