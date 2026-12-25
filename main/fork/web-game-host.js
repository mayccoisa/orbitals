'use strict';
// [FORK] A janela de um jogo Web (docs/PLATAFORMA-WEB-PLAN.md). Roda num processo à parte, aberto pelo Orbitals com
// --web-game=<id>: o main.js nem é carregado. Uma janela em tela cheia, com foco, controle, teclado e mouse de verdade, e
// nenhuma ponte com o app. O login fica numa pasta própria de cada perfil do Orbitals.
const path = require('path');
const { cleanGame, FILE, ID, PROFILE } = require('./web-games');
const { siteUa } = require('./web-page');
const fsx = require('./util/fsx');

const arg = (argv, name) => { const a = argv.find(x => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : ''; };
/** Só o que um jogo precisa. Câmera, microfone, localização, avisos e o resto são negados. */
const ALLOWED = new Set(['fullscreen', 'pointerLock', 'keyboardLock', 'clipboard-sanitized-write', 'screen-wake-lock']);
const RETRY_MS = 5000, MAX_POPUPS = 3;
// A página sugere como a janela nova deve ser (sem moldura, por cima de tudo, escondida): nada disso é aceito, porque
// serviria para imitar a tela de login de outro site. Por isso a janela é criada aqui, só com estas opções (createWindow).
const POPUP = { frame: true, alwaysOnTop: false, skipTaskbar: false, closable: true, focusable: true, movable: true, resizable: true, show: true, transparent: false,
  opacity: 1, kiosk: false, fullscreen: false, modal: false, center: true, x: undefined, y: undefined, width: 1000, height: 760, minWidth: 400, minHeight: 300, autoHideMenuBar: true, backgroundColor: '#0d0e11' };

/** Pasta do app, a mesma conta do main.js (que não é carregado aqui). */
function rootOf({ packaged, env = process.env, execPath = process.execPath }) {
  if (process.platform === 'linux') return require('../linux').appRoot(packaged, path.resolve(__dirname, '..', '..'));
  return packaged ? env.PORTABLE_EXECUTABLE_DIR || path.dirname(execPath) : path.resolve(__dirname, '..', '..');
}
/** Endereço que a página pode abrir. local: a página de teste do roteiro, nunca na versão instalada. */
function allowedUrl(url, local) {
  if (url === 'about:blank') return true;
  try { const u = new URL(url); return u.protocol === 'https:' || (!!local && u.protocol === 'http:' && u.hostname === '127.0.0.1'); }
  catch { return false; } // endereço ilegível: barrado
}

const wanted = argv => (ID.test(arg(argv, 'web-game')) ? { id: arg(argv, 'web-game'), profile: PROFILE.test(arg(argv, 'web-profile')) ? arg(argv, 'web-profile') : 'default' } : null);

/** Tela de espera e de erro, feita aqui: sem arquivo, sem script e sem o endereço. */
function notice(text) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Orbitals</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0d0e11;color:#e8eaed;font:400 3vh 'Segoe UI',sans-serif;text-align:center"><p style="max-width:60vw">${esc(text)}</p>`);
}

function guard(wc, log, local, popups, site) {
  const ok = url => allowedUrl(url, local);
  const stop = (ev, url) => { if (!ok(url)) { ev.preventDefault(); log('endereço barrado'); } };
  wc.on('will-navigate', stop);
  wc.on('will-redirect', stop);
  wc.on('will-prevent-unload', ev => ev.preventDefault()); // "sair da página?" não segura o Fechar jogo
  // janela nova: é como os sites abrem o login. Mesma sessão, mesmas regras
  wc.setWindowOpenHandler(({ url }) => {
    if (!ok(url) || popups.size >= MAX_POPUPS) return { action: 'deny' };
    return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: prefs() }, createWindow: o => popup(o.webContents, log, local, popups, hostOf(wc.getURL()) || site) };
  });
}
/** A janela nova, sem herdar nada do que a página pediu. Sem barra de endereço, o título diz de que site ela é. */
function popup(webContents, log, local, popups, opener) {
  const { BrowserWindow } = require('electron');
  const w = new BrowserWindow({ ...POPUP, title: opener, webContents, webPreferences: prefs() });
  popups.add(w); w.on('closed', () => popups.delete(w));
  w.setMenu(null);
  w.on('page-title-updated', (ev, title) => { ev.preventDefault(); w.setTitle(titleOf(w.webContents.getURL(), title, opener)); });
  guard(w.webContents, log, local, popups, opener);
  return w.webContents;
}
const hostOf = url => { try { return new URL(url).hostname; } catch { return ''; } }; // ilegível: sem site
/** Página em branco leva o nome de quem a abriu: o título que ela escolhe nunca aparece sozinho. */
const titleOf = (url, title, opener = '') => `${hostOf(url) || opener || 'página sem endereço'} · ${title}`;
const prefs = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, spellcheck: false, backgroundThrottling: false });

function run(argv = process.argv) {
  const want = wanted(argv);
  if (!want) return false;
  const { app, BrowserWindow, session } = require('electron');
  const log = (...a) => console.warn('[fork:web-jogo]', want.id, ...a);
  const dataDir = process.env.ORBITALS_DATA_DIR ? path.resolve(process.env.ORBITALS_DATA_DIR) : path.join(rootOf({ packaged: app.isPackaged }), 'data');
  app.setPath('userData', path.join(dataDir, 'fork-web', want.profile));
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // o jogo abre com som sem esperar um clique
  if (!app.requestSingleInstanceLock()) { app.quit(); return true; } // o mesmo perfil já tem um jogo aberto
  app.on('window-all-closed', () => app.quit());

  const local = !app.isPackaged && !!process.env.ORBITALS_WEB_LOCAL;
  // sem isto o Electron entrega o primeiro certificado do Windows (um e-CPF, por exemplo) ao site que pedir
  app.on('select-client-certificate', (ev, _wc, _url, _list, done) => { ev.preventDefault(); done(); });

  app.whenReady().then(async () => {
    const saved = await fsx.readJson(path.join(dataDir, FILE), null);
    const game = cleanGame(((saved && saved.games) || []).find(g => g && g.id === want.id), { local });
    if (!game) { log('jogo fora da lista'); app.exit(1); return; }
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_wc, perm, done) => done(ALLOWED.has(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => ALLOWED.has(perm));
    ses.on('will-download', ev => ev.preventDefault());
    ses.setUserAgent(siteUa(ses.getUserAgent()));

    const win = new BrowserWindow({ title: game.title, fullscreen: true, autoHideMenuBar: true, backgroundColor: '#0d0e11', webPreferences: prefs() });
    win.setMenu(null);
    const wc = win.webContents;
    let again = 0;
    win.on('page-title-updated', ev => ev.preventDefault()); // a janela tem sempre o nome do jogo
    guard(wc, log, local, new Set(), hostOf(game.url));
    const open = () => wc.loadURL(game.url).catch(e => { if (e.code !== 'ERR_ABORTED') log('não abriu:', e.code || e.name); });
    const failed = text => {
      clearTimeout(again);
      wc.loadURL(notice(text)).catch(e => log('aviso:', e.code || e.name));
      again = setTimeout(() => { if (!win.isDestroyed()) open(); }, RETRY_MS);
    };
    wc.on('did-fail-load', (_ev, code, _d, url, main) => { if (main && code !== -3 && !url.startsWith('data:')) failed(`${game.title} não abriu. Confira a internet. Tentando de novo…`); });
    wc.on('render-process-gone', (_ev, d) => { log('página caiu:', d.reason); if (!win.isDestroyed()) failed(`${game.title} parou de responder. Abrindo de novo…`); });
    win.on('focus', () => wc.focus());
    app.on('second-instance', () => { if (!win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } }); // Jogar de novo com o jogo já aberto
    win.on('closed', () => { clearTimeout(again); app.quit(); });
    open();
    win.focus();
  }).catch(e => { log('não iniciou:', e.name); app.exit(1); });
  return true;
}

module.exports = { run, wanted, notice, ALLOWED, POPUP, rootOf, allowedUrl, titleOf };
