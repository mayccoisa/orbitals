'use strict';
// [FORK] Splash screen leve exibida imediatamente no app.whenReady(), antes do startUp()
// e do carregamento pesado do renderer principal — evita que o usuário ache que o clique
// no atalho não funcionou e clique várias vezes.
const path = require('path');
const fs = require('fs');

let splashWin = null;
let safetyTimer = null;

function show(BrowserWindow, rootDir, log) {
  if (splashWin && !splashWin.isDestroyed()) {
    try { splashWin.focus(); } catch (e) { if (log) log('[fork:splash] focus:', e.message); }
    return splashWin;
  }
  try {
    const iconPath = path.join(rootDir, 'renderer', 'fork', 'brand', 'constelacao-aurora.ico');
    const htmlPath = path.join(rootDir, 'renderer', 'fork', 'splash.html');
    splashWin = new BrowserWindow({
      width: 400,
      height: 230,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      center: true,
      alwaysOnTop: true,
      skipTaskbar: false,
      backgroundColor: '#0c0d11',
      show: true,
      title: 'Orbitals',
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    splashWin.setMenuBarVisibility(false);
    splashWin.loadFile(htmlPath).catch(e => {
      if (log) log('[fork:splash] loadFile:', e.message);
    });
    splashWin.on('closed', () => {
      splashWin = null;
      if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
    });
    // Nunca fica preso na tela caso algo atrase muito
    safetyTimer = setTimeout(() => close(log), 12000);
    return splashWin;
  } catch (e) {
    if (log) log('[fork:splash] show failed:', e.message);
    splashWin = null;
    return null;
  }
}

function focus(log) {
  if (!splashWin || splashWin.isDestroyed()) return false;
  try {
    if (splashWin.isMinimized()) splashWin.restore();
    splashWin.show();
    splashWin.focus();
    return true;
  } catch (e) {
    if (log) log('[fork:splash] focus failed:', e.message);
    return false;
  }
}

function close(log) {
  if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
  if (!splashWin || splashWin.isDestroyed()) { splashWin = null; return; }
  try {
    splashWin.destroy();
  } catch (e) {
    if (log) log('[fork:splash] close failed:', e.message);
  } finally {
    splashWin = null;
  }
}

module.exports = { show, focus, close };
