'use strict';
// [FORK] Barra de volume na tela quando não há Explorer (boot de console): é ele quem desenha a do Windows.
// Só mostra. Quem muda o volume é o guardião (console-boot.js), que manda o nível depois de cada mudança.
const path = require('path');

const SHOW_MS = 1600;
const FADE_MS = 220;
const IDLE_MS = 60000; // sem uso, a janela é fechada e devolve a memória
const SIZE = { width: 380, height: 88 };

function createVolumeOsd({ getWindow = () => null, log = () => {}, electron = () => require('electron'), setTimer = setTimeout, clearTimer = clearTimeout, now = () => Date.now() } = {}) {
  let win = null, ready = false, last = null, hideT = null, idleT = null, quietUntil = 0, disposed = false;

  const run = js => { if (win && !win.isDestroyed() && ready) win.webContents.executeJavaScript(js).catch(e => log('[fork:volume-osd]', e.message)); };

  function place() {
    const { screen } = electron();
    const main = getWindow();
    const d = main && !main.isDestroyed() ? screen.getDisplayMatching(main.getBounds()) : screen.getPrimaryDisplay();
    const a = d.bounds;
    win.setBounds({ x: a.x + Math.round((a.width - SIZE.width) / 2), y: a.y + a.height - SIZE.height - Math.round(a.height * 0.09), ...SIZE });
  }

  async function open() {
    const { BrowserWindow } = electron();
    const w = win = new BrowserWindow({
      ...SIZE, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false, focusable: false,
      fullscreenable: false, skipTaskbar: true, hasShadow: false, show: false,
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
    });
    w.setIgnoreMouseEvents(true);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', e => e.preventDefault());
    w.on('closed', () => { if (win === w) { win = null; ready = false; } });
    await w.loadFile(path.join(__dirname, '../../renderer/fork/overlay/volume-osd.html'));
    if (win === w && !w.isDestroyed()) ready = true;
  }

  function draw() {
    if (!last || !ready || !win || win.isDestroyed()) return;
    place();
    run(`mostrar(${last.level}, ${last.muted})`);
    win.setAlwaysOnTop(true, 'screen-saver');
    win.showInactive();
    win.moveTop();
    clearTimer(hideT); clearTimer(idleT);
    hideT = setTimer(() => {
      run('esconder()');
      hideT = setTimer(() => { if (win && !win.isDestroyed()) win.hide(); }, FADE_MS);
      idleT = setTimer(close, IDLE_MS);
    }, SHOW_MS);
  }

  function close() { clearTimer(hideT); clearTimer(idleT); if (win && !win.isDestroyed()) win.destroy(); win = null; ready = false; }

  async function show(v) {
    if (!v) return;
    const level = Math.max(0, Math.min(100, Math.round(Number(v.level))));
    if (disposed || !Number.isFinite(level) || now() < quietUntil) return;
    last = { level, muted: !!v.muted };
    try {
      if (win && !ready) return; // ainda abrindo: o nível mais novo é desenhado quando ela fica pronta
      if (!win) await open();
      draw();
    } catch (e) { log('[fork:volume-osd] não abriu:', e.message); close(); }
  }

  // o Guia já mostra o nível na própria barra dele
  function quiet(ms = 1200) { quietUntil = now() + ms; }
  function dispose() { disposed = true; close(); }
  return { show, quiet, dispose };
}

module.exports = { createVolumeOsd };
