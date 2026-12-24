'use strict';
// [FORK] Miniaturas dos Arquivos feitas num processo à parte. A promessa do createThumbnailFromPath engana: medido em
// 24/12/2026, cada vídeo segura quem chamou por 100 a 530 ms. No processo principal, isso trava controle e janelas.
// Uma janela escondida e vazia faz o trabalho, abre no primeiro pedido e fecha sozinha quando fica parada.

const path = require('path');

function createThumbHelper({ BrowserWindow = null, idleMs = 20000, timeoutMs = 12000, log = () => {} } = {}) {
  let win = null, ready = null, idle = null, seq = 0;
  let line = Promise.resolve();
  const waiting = new Map();

  function close() {
    clearTimeout(idle);
    const w = win;
    win = null; ready = null;
    for (const done of [...waiting.values()]) done('');
    if (w && !w.isDestroyed()) w.destroy();
  }
  function open() {
    if (win && !win.isDestroyed()) return ready;
    const Win = BrowserWindow || require('electron').BrowserWindow;
    const w = win = new Win({ show: false, width: 1, height: 1, skipTaskbar: true, focusable: false,
      webPreferences: { preload: path.join(__dirname, 'thumb-helper-preload.js'), sandbox: false, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } }); // sem sandbox: o nativeImage só existe assim; nenhuma página é carregada
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', ev => ev.preventDefault());
    w.webContents.ipc.on('fork-thumb', (_ev, r) => {
      const done = r && waiting.get(r.n);
      if (!done) return;
      if (r.error) log('[fork:miniatura]', r.error);
      done(typeof r.url === 'string' ? r.url : '');
    });
    w.webContents.on('render-process-gone', () => { if (win === w) { log('[fork:miniatura] o processo caiu'); close(); } });
    ready = w.loadURL('about:blank');
    return ready;
  }

  /** data: da miniatura, ou '' quando não há. Uma por vez: um arquivo ruim não segura os outros por mais que o prazo. */
  function make(file, px) {
    const job = line.then(async () => {
      clearTimeout(idle);
      try {
        await open();
        const w = win;
        if (!w) return '';
        const n = ++seq;
        return await new Promise(resolve => {
          const late = setTimeout(() => { log('[fork:miniatura] demorou demais'); close(); }, timeoutMs);
          waiting.set(n, url => { clearTimeout(late); waiting.delete(n); resolve(url); });
          w.webContents.send('fork-thumb', { n, file, px });
        });
      } catch (e) {
        log('[fork:miniatura]', e.message);
        close();
        return '';
      } finally { if (win) idle = setTimeout(close, idleMs); }
    });
    line = job;
    return job;
  }
  return { make, dispose: close };
}

module.exports = { createThumbHelper };
