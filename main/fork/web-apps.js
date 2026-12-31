'use strict';
// [FORK] Sites dentro do Orbitals (docs/APPS-CONSOLE-PLAN.md, fatias 3 a 5). Dois motores com os mesmos comandos: o do
// próprio Orbitals (web-page.js) e o do Edge (web-edge.js), para vídeo protegido e para o Navegador.
// A página roda isolada (sessão própria, sem ponte com o app) por cima da janela inteira. O foco do teclado fica na
// tela do Orbitals, que é quem lê o controle; aqui chegam só comandos de uma lista fechada, repassados à página.

const { t } = require('./i18n');
const nav = require('./web-nav');
const { createShellPage } = require('./web-page');
const { toUrl } = require('./web-browser');

const TV_UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/108.0.0.0 TV Safari/537.36';
// site: página comum. B volta uma página e o texto entra pelo teclado na tela.
// Em todos, o controle vale como mouse (docs/MOUSE-CONTROLE-PLAN.md): ver point().
// spatial: o site não entende bem as setas, então o Orbitals anda pelos itens (web-nav.js).
// corner: endereço de quem está com um vídeo aberto, que pode ir para o canto (web-corner.js).
// edge: motor do Edge. hosts com ponto na frente valem para o domínio inteiro; sem hosts, qualquer endereço (Navegador).
const edge = { edge: true, site: true, spatial: true };
const APPS = {
  youtube: { url: 'https://www.youtube.com/tv', ua: TV_UA, corner: /#\/(watch|shorts)/, hosts: ['www.youtube.com', 'youtube.com', 'consent.youtube.com', 'accounts.google.com', 'accounts.youtube.com'] },
  // googleLogin: o Google recusa a senha no motor do Orbitals ("navegador não seguro") e aceita no do Edge. Fora do Windows, fica no nosso.
  ytmusic: { url: 'https://music.youtube.com/', site: true, spatial: true, googleLogin: true, hosts: ['music.youtube.com', 'www.youtube.com', 'youtube.com', 'consent.youtube.com', 'consent.google.com', 'accounts.youtube.com', 'accounts.google.com', 'accounts.google.com.br', 'myaccount.google.com', 'gds.google.com'] },
  stremio: { url: 'https://web.stremio.com/', site: true, spatial: true, server: true, corner: /#\/player\//, hosts: ['web.stremio.com'] },
  netflix: { ...edge, url: 'https://www.netflix.com/browse', hosts: ['.netflix.com'] },
  prime: { ...edge, url: 'https://www.primevideo.com/', hosts: ['.primevideo.com', '.amazon.com', '.amazon.com.br'] },
  disney: { ...edge, url: 'https://www.disneyplus.com/', hosts: ['.disneyplus.com'] },
  crunchyroll: { ...edge, url: 'https://www.crunchyroll.com/', hosts: ['.crunchyroll.com'] },
  browser: { ...edge, browser: true }
};
const KEYS = {
  up: ['ArrowUp', 38], down: ['ArrowDown', 40], left: ['ArrowLeft', 37], right: ['ArrowRight', 39],
  ok: ['Enter', 13], back: ['Escape', 27], playpause: ['MediaPlayPause', 179]
};
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, String(k)) ? o[k] : null);

function allowed(app, url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && !u.username && !u.port && app.hosts.includes(u.hostname);
  } catch { return false; }
}

function createWebApps({ getWin, onChanged = () => {}, log = () => {}, WebContentsView = null, keepAwake = () => {}, server = null, edge: engine = null, browser = null, corner = null, onUse = () => {} }) {
  let cur = null; // { id, app, page, win, state, shown, wanted, pointer, asks }
  let guideInteractive = false;

  const emit = (id, state, extra) => onChanged({ id, state, ...extra });
  const alive = c => !!(c && c.page && c.page.alive());
  const live = () => alive(cur) && cur.shown;

  /** Tempo de uso (D9): conta com a página à mostra, na tela cheia ou no canto. */
  function used(c, on) { if (c && !!c.used !== on) { c.used = on; onUse(c.id, on); } }

  // Toque ou clique na página leva o foco do Windows para ela, e aí o controle para de chegar ao Orbitals. O foco volta
  // logo depois do clique; se ele caiu num campo de texto, a tela abre o teclado.
  function tapped(me) {
    if (me.desktop) return; // Modo Desktop: mouse e teclado físico interagem direto na página
    if (Date.now() - (me.clicked || 0) < 500) return; // clique do cursor do controle: quem pediu já recebe a resposta
    clearTimeout(me.tap);
    me.tap = setTimeout(async () => {
      if (cur !== me || !me.shown || !alive(me)) return;
      me.page.focusShell();
      if (!me.app.site) return;
      try {
        const edit = await me.page.run(nav.pageTapped) && await me.page.run(nav.pageField);
        if (edit && cur === me && me.shown) emit(me.id, 'ready', { edit });
      } catch (e) { log('[fork:web] toque', e.message); }
    }, 250);
  }

  /** O que a página avisa. Só vale enquanto ela for a página aberta. */
  function listeners(me) {
    const mine = f => (...a) => { if (cur === me) f(...a); };
    return {
      load: mine(() => {
        if (me.corner) soft(me);
        if (me.mouse && me.pointer) place(me).catch(e => log('[fork:web] ponteiro', e.message)); // página nova: o ponteiro continua onde estava
        if (me.state === 'ready') { if (me.shown && !me.desktop) me.page.focusShell(); return; } // outra página do mesmo site (login)
        me.state = 'ready';
        show(me);
        emit(me.id, 'ready');
      }),
      fail: mine(code => {
        log('[fork:web]', me.id, 'não abriu, código', code);
        close('error', t('Não abriu. Confira a internet e tente de novo.'));
      }),
      gone: mine(() => { if (me.started) close('error', t('A página parou de responder.')); }),
      tap: mine(() => tapped(me)),
      closed: mine(() => close()),
      nav: mine(p => { if (me.app.browser && browser && p.title) browser.visited(p).catch(e => log('[fork:web] recentes', e.message)); }),
      ask: mine(q => { me.asks.add(q.n); emit(me.id, 'ask', { ask: q }); })
    };
  }

  async function open({ id, force, url, desktop } = {}) {
    let app = own(APPS, id);
    if (app && app.googleLogin && engine) app = { ...app, edge: true };
    if (!app || (app.edge && !engine)) return { ok: false, error: t('App desconhecido.') };
    const target = app.browser ? toUrl(url) : app.url;
    if (!target) return { ok: false, error: t('Escreva um endereço ou uma busca.') };
    if (cur && cur.id === id && alive(cur) && cur.corner) return fromCorner();
    if (cur && cur.id === id && alive(cur) && cur.desktop === !!desktop) { if (app.browser) cur.page.load(target); visible({ on: true }); return { ok: true, state: cur.state }; }
    close();
    const win = getWin();
    if (!win || win.isDestroyed()) return { ok: false, error: t('Janela indisponível.') };
    const me = cur = { id, app, win, desktop: !!desktop, state: 'loading', shown: false, wanted: true, mouse: false, pointer: false, moved: false, turn: 0, asks: new Set(), dx: 0, dy: 0, sy: 0 };
    me.page = app.edge ? engine.page({ id, app, win, on: listeners(me), desktop: me.desktop }) : createShellPage({ id, app, win, allowed, log, WebContentsView, on: listeners(me), desktop: me.desktop });
    me.onReload = () => { if (cur === me) close(); }; // a tela recarregou ou caiu: ninguém mais fecharia a página
    win.webContents.on('did-navigate', me.onReload);
    win.webContents.on('render-process-gone', me.onReload);
    keepAwake(true);
    emit(id, 'loading');
    if (app.server && server) {
      const s = await server.ensure().catch(e => { log('[fork:web] servidor', e.message); return { ok: false }; });
      if (cur !== me) { if (!cur || !cur.app.server) server.stop(); return { ok: false, closed: true }; } // fechou enquanto o servidor ligava
      if (!s.ok && !force) { // avisa antes de abrir: por cima da página ninguém veria
        close('note', s.missing ? t('Sem o programa do Stremio instalado neste PC, a maioria dos vídeos não toca.') : t('O servidor do Stremio não respondeu. Alguns vídeos podem não tocar.'));
        return { ok: false, closed: true };
      }
    }
    try { await me.page.start(); } catch (e) {
      if (cur !== me) return { ok: false, closed: true };
      log('[fork:web]', id, 'motor não abriu:', e.message);
      close('error', e.code === 'sem-webview2' ? t('Falta o WebView2 da Microsoft neste PC. Ele vem com o Windows 11 e com o Edge.') : t('O Windows não deixou preparar esta página. Tente de novo.'));
      return { ok: false, closed: true };
    }
    if (cur !== me) return { ok: false, closed: true };
    me.started = true;
    me.page.load(target);
    return { ok: true, state: 'loading' };
  }

  function show(c) {
    if (!alive(c) || c.corner) return;
    const on = c.wanted && c.state === 'ready';
    if (c.app.edge) { if (c.shown !== on) c.page.show(on); } else c.page.show(c.wanted); // a do Edge é uma janela: só aparece pronta
    c.shown = on;
    used(c, on);
    if (on && !c.desktop) c.page.focusShell();
  }
  /** Janela do Orbitals por cima: a página some sem fechar e sem perder o ponto do vídeo. */
  function visible({ on } = {}) {
    if (!cur) return { ok: false };
    cur.wanted = !!on;
    show(cur);
    return { ok: true };
  }

  // ---- vídeo no canto (docs/YOUTUBE-NO-CANTO-PLAN.md) ----
  const soft = c => c.page.run(nav.pageVolume, corner.prefs(c.id).volume / 100).catch(e => log('[fork:canto] volume', e.message));
  const video = c => c.page.run(nav.pageVideo).catch(e => { log('[fork:canto] vídeo', e.message); return null; });
  function cornerInteractive(on) {
    guideInteractive = !!on;
    if (cur && cur.corner && corner && typeof corner.setInteractive === 'function') corner.setInteractive(guideInteractive);
  }

  /** Leva o vídeo aberto para o canto. playing: só se ele estiver tocando. */
  async function toCorner({ playing = false } = {}) {
    const me = cur;
    if (!corner || !alive(me) || me.state !== 'ready' || !me.app.corner) return { ok: false };
    if (me.corner) return { ok: true };
    if (me.going) return me.going;
    return (me.going = (async () => {
      const v = me.app.corner.test(me.page.url()) ? await video(me) : null;
      if (cur !== me || !v || (playing && !v.playing)) return { ok: false, empty: true };
      const win = await corner.open(me.win, me.id);
      if (cur !== me) { corner.close(); return { ok: false }; }
      me.corner = { hidden: false, audioOnly: false };
      me.shown = false;
      me.page.moveTo(win);
      corner.show(true);
      if (guideInteractive && typeof corner.setInteractive === 'function') corner.setInteractive(true);
      used(me, true);
      emit(me.id, 'corner');
      hidePointer(me).catch(e => log('[fork:canto] cursor', e.message));
      await soft(me);
      return { ok: true };
    })().catch(e => { log('[fork:canto] não abriu:', e.message); return { ok: false }; }).finally(() => { me.going = null; }));
  }
  /** Abre um app de vídeo direto no canto, sem precisar sair do jogo. */
  async function openInCorner(id) {
    const app = own(APPS, id);
    if (!corner || !app || !app.corner) return { on: false };
    if (cur && cur.id === id && alive(cur) && cur.corner) return cornerDo({ action: 'show' });
    close();
    const win = getWin();
    if (!win || win.isDestroyed()) return { on: false };
    const me = cur = { id, app, win, state: 'loading', shown: false, wanted: false, corner: { hidden: false, audioOnly: false }, mouse: false, pointer: false, moved: false, turn: 0, asks: new Set(), dx: 0, dy: 0, sy: 0 };
    me.page = createShellPage({ id, app, win, allowed, log, WebContentsView, on: listeners(me) });
    me.onReload = () => { if (cur === me) close(); };
    win.webContents.on('did-navigate', me.onReload);
    win.webContents.on('render-process-gone', me.onReload);
    keepAwake(true);
    if (app.server && server) {
      await server.ensure().catch(e => log('[fork:canto] servidor', e.message));
      if (cur !== me) return { on: false };
    }
    try {
      const mini = await corner.open(win, id);
      if (cur !== me) { corner.close(); return { on: false }; }
      await me.page.start();
      if (cur !== me) { corner.close(); return { on: false }; }
      me.started = true;
      me.page.moveTo(mini);
      corner.show(true);
      if (guideInteractive && typeof corner.setInteractive === 'function') corner.setInteractive(true);
      used(me, true);
      emit(id, 'corner');
      me.page.load(app.url);
      return cornerState();
    } catch (e) {
      log('[fork:canto] abrir direto:', e.message);
      if (cur === me) close();
      return { on: false };
    }
  }
  function fromCorner() {
    const me = cur;
    me.corner = null;
    me.wanted = true;
    me.page.moveTo(null);
    corner.close();
    me.page.run(nav.pageVolume, null).catch(e => log('[fork:canto] volume', e.message));
    show(me);
    emit(me.id, 'ready');
    return { ok: true, state: 'ready' };
  }
  /** Um jogo abriu: o vídeo que está tocando vai para o canto; o resto fecha, para não ficar tocando por trás. */
  async function gameStarted() {
    const me = cur;
    if (!me || me.corner) { if (me) corner.raise(); return; }
    const r = await toCorner({ playing: true });
    if (!r.ok && cur === me) close();
  }
  async function cornerState() {
    const me = cur;
    if (!alive(me) || !me.corner) return { on: false };
    const v = await video(me);
    return {
      on: true,
      id: me.id,
      hidden: me.corner.hidden,
      audioOnly: !!me.corner.audioOnly,
      playing: !!(v && v.playing),
      hasCustom: !!(corner.hasCustom && corner.hasCustom(me.id)),
      ...corner.prefs(me.id)
    };
  }
  /** Pedidos do Guia: open, playpause, hide, audioOnly, show, close, volume (0 a 100), corner, size e resetPos. */
  async function cornerDo({ action, value } = {}) {
    if (action === 'open') return openInCorner(value);
    const me = cur;
    if (!alive(me) || !me.corner) return { on: false };
    if (action === 'close') { close(); return { on: false }; }
    if (action === 'playpause') await me.page.run(nav.pageMedia, 'playpause').catch(e => log('[fork:canto] tocar', e.message));
    else if (action === 'audioOnly') {
      me.corner.hidden = true;
      me.corner.audioOnly = true;
      corner.show(false);
      used(me, true);
    } else if (action === 'hide' || action === 'show') { // escondido pausa; show volta a mostrar (e retoma se estava pausado)
      const hide = action === 'hide';
      const wasAudioOnly = !!me.corner.audioOnly;
      me.corner.hidden = hide;
      me.corner.audioOnly = false;
      if (hide || !wasAudioOnly) await me.page.run(nav.pageMedia, hide ? 'pause' : 'play').catch(e => log('[fork:canto] tocar', e.message));
      if (cur !== me || !me.corner) return { on: false };
      if (me.corner.hidden !== hide) return cornerState(); // outro pedido chegou no meio: vale o último
      corner.show(!hide);
      if (!hide && guideInteractive && typeof corner.setInteractive === 'function') corner.setInteractive(true);
      used(me, !hide);
    } else if (action === 'resetPos') {
      await corner.set({ resetPos: true }, me.id);
    } else if (action === 'volume' || action === 'corner' || action === 'size') {
      await corner.set({ [action]: value }, me.id);
      if (action === 'volume' && cur === me && me.corner) await soft(me);
    }
    return cornerState();
  }

  function press(page, name) {
    const [key, code] = KEYS[name];
    const ev = { key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code };
    // Enter precisa do texto para acionar botão e formulário de página comum
    const down = name === 'ok' ? { type: 'keyDown', text: '\r', ...ev } : { type: 'rawKeyDown', ...ev };
    return Promise.all([page.cdp('Input.dispatchKeyEvent', down), page.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...ev })]);
  }
  const mouse = (page, type, at, extra) => page.cdp('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, ...extra });

  /** Clique onde o cursor está. Devolve o campo de texto, se caiu num. */
  async function clickAt(me) {
    me.clicked = Date.now();
    const b = { button: 'left', clickCount: 1 };
    await mouse(me.page, 'mousePressed', me.at, { ...b, buttons: 1 });
    await mouse(me.page, 'mouseReleased', me.at, b);
    await new Promise(r => setTimeout(r, 120)); // a página põe o campo em foco depois do clique
    if (cur !== me || !me.app.site || me.page.loading()) return null; // o YouTube de TV tem o teclado dele
    const edit = await me.page.run(nav.pageTapped) && await me.page.run(nav.pageField);
    return edit || null;
  }

  /** Devolve { edit } quando o A caiu num campo de texto: a tela abre o teclado e responde com text(). */
  async function key({ key: k } = {}) {
    const scroll = k === 'pgup' || k === 'pgdn';
    if ((!scroll && !own(KEYS, k)) || !live()) return { ok: false };
    const me = cur, { app, page } = me;
    try {
      if (!app.site) {
        if (scroll) return { ok: true };
        if (k === 'ok' && await aiming(me)) { await clickAt(me); return { ok: true }; }
        if (me.pointer && /^(up|down|left|right)$/.test(k)) await hidePointer(me);
        await press(page, k);
        return { ok: true };
      }
      if (k === 'back') {
        if (page.canBack()) page.back(); else close();
        return { ok: true };
      }
      if (page.loading()) return { ok: true }; // a página está trocando: o comando cairia na próxima
      if (scroll) { await page.run(nav.pageScroll, k); return { ok: true }; }
      if (k === 'ok') {
        const aim = await aiming(me), edit = aim ? await clickAt(me) : await page.run(nav.pageField);
        if (edit) return { ok: true, edit };
        if (!aim && !await page.run(nav.pageClick)) await page.run(nav.pageMedia, 'playpause'); // vídeo cheio, nada em foco
        return { ok: true };
      }
      if (k !== 'playpause' && me.pointer) await hidePointer(me);
      if (k === 'playpause' || await page.run(nav.pageMove, k) === 'video') await page.run(nav.pageMedia, k);
      return { ok: true };
    } catch (e) {
      log('[fork:web] comando', k, e.message);
      return { ok: false };
    }
  }

  // ---- controle como mouse ----
  async function place(me, step = { dx: 0, dy: 0 }) {
    const turn = me.turn;
    const at = await me.page.run(nav.pageCursor, { ...step, x: me.at ? me.at.fx : 0.5, y: me.at ? me.at.fy : 0.5 });
    if (!at || cur !== me) return false;
    if (turn !== me.turn) { await me.page.run(nav.pageCursor); return false; } // esconderam enquanto ele andava
    me.pointer = true; me.at = at;
    if (step.dx || step.dy) me.moved = true;
    await mouse(me.page, 'mouseMoved', at);
    return true;
  }
  async function hidePointer(me) {
    const there = me.pointer;
    me.turn++; me.pointer = me.moved = false; me.dx = me.dy = 0;
    await me.page.run(nav.pageCursor);
    if (there) await mouse(me.page, 'mouseMoved', { x: -1, y: -1 }); // sai da página: senão o item debaixo dele fica aceso junto com o do foco
  }
  // O A só clica no ponto depois que a pessoa levou o ponteiro até lá, e com ele à vista. Senão, é o A de sempre.
  const aiming = async me => me.pointer && me.moved && (await me.page.run(nav.pageCursorSeen)) !== false;
  const wheelAt = me => { if (me.pointer) return me.at; const b = me.win.getContentBounds(); return { x: Math.round(b.width / 2), y: Math.round(b.height / 2) }; };

  /**
   * dx, dy e sy (rolagem) em frações da tela. Um movimento por vez na página; o que chega no meio se soma.
   * on: liga ou desliga o modo, com o aviso na página.
   */
  async function point({ dx, dy, sy, on } = {}) {
    const step = v => (Number.isFinite(v) ? Math.max(-0.2, Math.min(0.2, v)) : 0);
    if (typeof on === 'boolean' && cur) cur.mouse = on; // vale também com a página escondida por um aviso
    if (!live()) return { ok: false };
    const me = cur, fail = e => { log('[fork:web] ponteiro', e.message); return { ok: false }; };
    if (typeof on === 'boolean') {
      try {
        if (on) await place(me); else await hidePointer(me);
        await me.page.run(nav.pageNote, on ? t('Mouse ligado: o analógico esquerdo move, A clica e o direito rola. L3 + R3 desliga.') : t('Mouse desligado. L3 + R3 liga de novo.'));
        return { ok: true };
      } catch (e) { return fail(e); }
    }
    if (!me.mouse) return { ok: false };
    me.dx += step(dx); me.dy += step(dy); me.sy += step(sy);
    if (me.moving) return { ok: true };
    me.moving = true;
    try {
      while ((me.dx || me.dy || me.sy) && cur === me && me.shown && !me.page.loading()) {
        const move = { dx: me.dx, dy: me.dy }, roll = me.sy;
        me.dx = me.dy = me.sy = 0;
        if ((move.dx || move.dy) && !await place(me, move)) break;
        if (roll) await mouse(me.page, 'mouseWheel', wheelAt(me), { deltaX: 0, deltaY: Math.round(roll * me.win.getContentBounds().height) });
      }
      return { ok: true };
    } catch (e) { return fail(e); } finally { me.moving = false; me.dx = me.dy = me.sy = 0; }
  }

  /** Texto do teclado na tela. Nunca vai para o log: pode ser senha. */
  async function text({ text: v, submit } = {}) {
    if (!alive(cur) || !cur.app.site || typeof v !== 'string' || v.length > 200) return { ok: false };
    const { page } = cur;
    try {
      if (!await page.run(nav.pageSelect)) return { ok: false };
      if (v) await page.insert(v); else await page.erase();
      if (submit) await press(page, 'ok');
      return { ok: true };
    } catch (e) {
      log('[fork:web] texto não entrou');
      return { ok: false };
    }
  }

  // ---- Navegador ----
  const inBrowser = () => alive(cur) && cur.app.browser;
  /** Favoritos, últimas páginas e a página aberta. */
  async function browserState() {
    if (!browser) return { ok: false };
    const s = await browser.state(), now = inBrowser() ? cur.page.now() : null;
    return { ok: true, ...s, page: now && /^https?:/.test(now.url) ? { ...now, favorite: s.favorites.some(f => f.url === now.url) } : null };
  }
  /** Sem endereço: a página aberta. */
  async function favorite({ url, on } = {}) {
    if (!browser) return { ok: false };
    const page = url ? { url } : inBrowser() ? cur.page.now() : null;
    if (!page || !await browser.favorite(page, !!on)) return { ok: false, error: on ? t('Não deu para guardar esta página.') : '' };
    return browserState();
  }
  function go({ to } = {}) {
    if (!inBrowser() || (to !== 'forward' && to !== 'reload')) return { ok: false };
    cur.page.go(to);
    return { ok: true };
  }
  /** Resposta a uma pergunta da página (baixar um arquivo, confirmar). Cada uma vale uma vez. */
  function answer({ n, yes } = {}) {
    if (!alive(cur) || !cur.asks.delete(String(n))) return { ok: false };
    cur.page.answer(String(n), yes === true);
    return { ok: true };
  }
  /** Sai das contas e apaga o que os sites do Navegador guardaram, e as últimas páginas. Os favoritos ficam. */
  async function clear() {
    const win = getWin();
    if (!engine || !browser || !win || win.isDestroyed()) return { ok: false };
    if (cur && cur.app.browser) close();
    const idle = () => {};
    const page = engine.page({ id: 'browser', app: APPS.browser, win, on: { load: idle, fail: idle, gone: idle, tap: idle, closed: idle, nav: idle, ask: idle } });
    try {
      await page.start();
      await page.clear();
      await browser.forget();
      return browserState();
    } catch (e) {
      log('[fork:web] limpar', e.message);
      return { ok: false, error: t('Não deu para limpar agora. Tente de novo.') };
    } finally { page.close(); }
  }

  function close(state = 'closed', message = '') {
    const c = cur;
    if (!c) return { ok: true };
    cur = null;
    clearTimeout(c.tap);
    keepAwake(false);
    used(c, false);
    if (c.app.server && server) server.stop();
    try {
      if (!c.win.isDestroyed()) for (const ev of ['did-navigate', 'render-process-gone']) c.win.webContents.removeListener(ev, c.onReload);
      c.page.close();
    } catch (e) { log('[fork:web] fechar', e.message); }
    if (c.corner) corner.close();
    emit(c.id, state, message ? { message } : {});
    return { ok: true };
  }

  return { toCorner: () => toCorner(), openInCorner, gameStarted, cornerRaise: () => { if (cur && cur.corner) corner.raise(); }, cornerInteractive, cornerState, cornerDo, open, visible, key, point, text, answer, go, browserState, favorite, clear, close: () => close(), dispose: () => { close(); if (engine) engine.dispose(); } };
}

module.exports = { createWebApps, allowed, APPS, KEYS };
