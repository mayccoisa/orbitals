'use strict';
// [FORK] Janela de login oficial da loja (D4). O usuário digita a senha na página da própria loja; o Orbitals só espera
// a página de volta e pega o código de uso único. Sessão só na memória: fechou a janela, não sobra cookie de ninguém.
// Sem preload e com sandbox. O título mostra o site aberto, para dar para conferir onde a senha está sendo digitada.
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
let seq = 0;

// Resolve com o código, ou '' quando a pessoa fecha a janela sem entrar.
function abrirLogin({ BrowserWindow, loja, parent, titulo, log = () => {} }) {
  return new Promise((resolve, reject) => {
    const web = { partition: `login-loja-${process.pid}-${++seq}`, nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false };
    const win = new BrowserWindow({ width: 520, height: 760, title: titulo, parent: parent || undefined, modal: !!parent, autoHideMenuBar: true, minimizable: false, maximizable: false, backgroundColor: '#ffffff', webPreferences: web });
    let fim = false;
    const acabar = (code, e) => {
      if (fim) return;
      fim = true;
      if (!win.isDestroyed()) win.destroy();
      if (e) reject(e); else resolve(code);
    };
    const ses = win.webContents.session;
    ses.setPermissionRequestHandler((wc, perm, cb) => cb(false));
    ses.on('will-download', ev => ev.preventDefault());

    const vigiar = (wc, w) => {
      wc.setUserAgent(CHROME_UA);
      const soHttps = (ev, url) => { if (!/^https:\/\//i.test(url)) { ev.preventDefault(); log('[fork:lojas] login: endereço recusado'); } };
      const olhar = async url => {
        try {
          if (fim) return;
          if (!w.isDestroyed()) w.setTitle(`${titulo} · ${new URL(url).hostname}`);
          const code = loja.codigo(url, loja.lerPagina(url) ? await wc.executeJavaScript('document.body ? document.body.innerText : ""') : '');
          if (code) acabar(code);
        } catch (e) { log('[fork:lojas] login: página não lida:', e.message); }
      };
      wc.on('will-navigate', soHttps);
      wc.on('will-redirect', (ev, url) => { soHttps(ev, url); if (!loja.lerPagina(url)) olhar(url); });
      wc.on('did-navigate', (ev, url) => { if (!loja.lerPagina(url)) olhar(url); });
      wc.on('did-finish-load', () => { const url = wc.getURL(); if (loja.lerPagina(url)) olhar(url); });
      w.on('page-title-updated', ev => ev.preventDefault());
      // "Entrar com Google/Xbox/PSN" abre outra janela: mesma sessão e as mesmas travas
      wc.setWindowOpenHandler(({ url }) => (/^https:\/\//i.test(url)
        ? { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 700, parent: win, autoHideMenuBar: true, webPreferences: web } }
        : { action: 'deny' }));
      wc.on('did-create-window', filha => vigiar(filha.webContents, filha));
    };
    vigiar(win.webContents, win);
    win.on('closed', () => acabar(''));
    win.loadURL(loja.LOGIN).catch(e => { if (e && e.code !== 'ERR_ABORTED') acabar('', Object.assign(new Error('a página de login não abriu'), { code: 'rede' })); });
  });
}

module.exports = { abrirLogin };
