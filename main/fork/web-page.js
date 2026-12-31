'use strict';
// [FORK] Página no motor do próprio Orbitals (YouTube de TV, YouTube Music, Stremio), usada pelo web-apps.js.
// Tem os mesmos comandos da página do motor do Edge (web-edge.js); quem decide o que fazer com eles é o web-apps.js.
const nav = require('./web-nav');

const WORLD = 1733; // mundo isolado das funções do web-nav.js

/** O Chrome puro, sem o nome do Electron nem do app. */
function siteUa(ua) {
  const m = /Chrome\/(\d+)/.exec(String(ua || ''));
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${m ? m[1] : '142'}.0.0.0 Safari/537.36`;
}

const guarded = new WeakSet();
function guardSession(ses, app, allowed) {
  if (!ses || guarded.has(ses)) return;
  guarded.add(ses);
  // o Stremio precisa falar com o servidor dele neste PC; todo o resto é negado
  const ok = (perm, origin) => !!app.server && /^(local-network-access|local-network|loopback-network)$/.test(perm) && allowed(app, origin);
  ses.setPermissionRequestHandler((wc, perm, done, d) => done(ok(perm, (d && d.requestingUrl) || wc.getURL())));
  ses.setPermissionCheckHandler((_wc, perm, origin) => ok(perm, origin));
  ses.on('will-download', ev => ev.preventDefault());
  // o controle é lido pelo Orbitals: sem isto cada botão valeria duas vezes na página
  ses.webRequest.onHeadersReceived({ urls: ['https://*/*'], types: ['mainFrame', 'subFrame'] }, (d, done) => {
    done({ responseHeaders: { ...d.responseHeaders, 'Permissions-Policy': ['gamepad=(), camera=(), microphone=(), geolocation=()'] } });
  });
}

/** on: { load (a página já dá para usar), fail(código), gone, tap, closed }. */
function createShellPage({ id, app, win, allowed, on, log, WebContentsView, desktop = false }) {
  const View = WebContentsView || require('electron').WebContentsView;
  const view = new View({ webPreferences: { partition: 'persist:orbitals-' + id, nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false } });
  const wc = view.webContents;
  let added = false, painted = false, going = false, small = null; // small: a janela do canto, enquanto a página está nela
  const alive = () => !wc.isDestroyed();
  const load = url => wc.loadURL(url).catch(e => { if (e.code !== 'ERR_ABORTED') log('[fork:web]', id, e.code || e.message); });
  // Coberta por esta página, a tela do Orbitals conta como escondida para o Chromium: prioridade mínima, relógio de 1 em 1
  // segundo e requestAnimationFrame parado. É ela que lê o controle, então fica acordada enquanto a página está por cima.
  const awake = on => { if (!win.isDestroyed()) win.webContents.setBackgroundThrottling(!on); };
  function fit() {
    const at = small || win;
    if (!alive() || at.isDestroyed()) return;
    const { width, height } = at.getContentBounds();
    const top = small ? ((small._orbitalsChromeTop) || 0) : (desktop ? 44 : 0);
    view.setBounds({ x: 0, y: top, width, height: Math.max(1, height - top) });
  }

  guardSession(wc.session, app, allowed);
  wc.setUserAgent(app.ua || siteUa(wc.getUserAgent()));
  // No lugar e visível desde o começo: escondida ou fora da janela, a página do Stremio não calcula o que está na tela
  // e nunca pede os cartazes. Transparente até ela pintar, para a tela de espera do Orbitals aparecer por baixo.
  view.setBackgroundColor('#00000000');
  wc.setWindowOpenHandler(({ url }) => {
    if (app.site && allowed(app, url)) load(url); // "nova aba" do próprio site: abre aqui
    return { action: 'deny' };
  });
  const guard = (ev, url) => { if (!allowed(app, url)) { ev.preventDefault(); log('[fork:web]', id, 'endereço barrado'); } };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', (ev, url, _inPlace, isMainFrame) => { if (isMainFrame !== false) guard(ev, url); });
  // O fim do carregamento pode nunca chegar (um anúncio preso basta). O controle é liberado quando a página já existe.
  wc.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) going = true; });
  wc.on('did-stop-loading', () => { going = false; });
  wc.on('dom-ready', () => {
    if (!alive()) return;
    going = false;
    setTimeout(solid, 4000);
    if (app.spatial) Promise.all([wc.insertCSS(nav.FOCUS_CSS), wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: nav.call(nav.pageKeep) }])]).catch(e => log('[fork:web] css', e.message));
    on.load();
  });
  const solid = () => { if (alive() && !painted) { painted = true; view.setBackgroundColor('#0d0e11'); } };
  wc.on('did-finish-load', solid);
  wc.on('did-fail-load', (_ev, code, _desc, _url, isMainFrame) => {
    if (isMainFrame && !wc.isLoadingMainFrame()) going = false; // barrada no caminho, ou virou download: a página de antes segue valendo
    if (isMainFrame && code !== -3) on.fail(code); // -3: navegação trocada por outra
  });
  wc.on('render-process-gone', () => on.gone());
  wc.on('input-event', (_ev, i) => { if (/^(mouseUp|gestureTap|touchEnd)$/.test(i.type)) on.tap(); });
  // Todo carregamento toma o foco, e sem ele o Orbitals não lê o controle. A devolução espera o evento acabar: dentro
  // dele o Windows a ignora (medido em 25/12/2026).
  wc.on('focus', () => setImmediate(() => { if (!desktop && !small && alive() && !win.isDestroyed() && win.isFocused()) win.webContents.focus(); }));
  wc.on('destroyed', () => on.closed()); // a própria página se fechou ("Sair do YouTube")

  return {
    start: async () => { awake(true); win.contentView.addChildView(view); added = true; win.on('resize', fit); fit(); },
    load, alive,
    show(on) { if (on) fit(); view.setVisible(on); },
    focusShell: () => { if (!win.isDestroyed()) win.webContents.focus(); },
    url: () => wc.getURL(),
    /** Troca de janela sem recarregar: o vídeo segue do mesmo ponto. Sem janela, volta para a do Orbitals. */
    moveTo(to) {
      const from = small || win, next = to || win;
      if (!alive() || from === next || next.isDestroyed()) return false;
      if (!from.isDestroyed()) { from.removeListener('resize', fit); from.contentView.removeChildView(view); }
      small = to || null;
      awake(!small);
      next.contentView.addChildView(view);
      next.on('resize', fit);
      fit();
      view.setVisible(true);
      return true;
    },
    loading: () => going,
    canBack: () => wc.navigationHistory.canGoBack(),
    back: () => wc.navigationHistory.goBack(),
    // true = gesto do usuário: sem ele o Chromium não conta a página nova no histórico (o B fecharia) nem deixa tocar
    run: (fn, arg) => wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: nav.call(fn, arg) }], true),
    cdp(method, params) { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); return wc.debugger.sendCommand(method, params); },
    insert: v => wc.insertText(v),
    erase: async () => wc.delete(),
    close() {
      awake(false);
      const at = small || win;
      if (!at.isDestroyed()) { at.removeListener('resize', fit); if (added) at.contentView.removeChildView(view); }
      if (alive()) wc.close();
    }
  };
}

module.exports = { createShellPage, siteUa };
