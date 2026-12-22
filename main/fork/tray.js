'use strict';
// [FORK] Bandeja do sistema (Tray) e regra de fechar janela (X) vs sair do aplicativo.

const fs = require('fs');

function resolveCloseDecision(closeAction, { isQuitting = false, hasTray = false, consoleBoot = false } = {}) {
  // boot no modo Console: sem o Explorer não há onde mostrar a bandeja; esconder a janela deixaria só a tela preta
  if (isQuitting || !hasTray || consoleBoot) return 'allow';
  if (closeAction === 'tray') return 'tray';
  if (closeAction === 'quit') return 'quit';
  return 'ask';
}

function createTrayManager({ iconPath, t, onOpen, onQuit, log = () => {} } = {}) {
  let tray = null;
  const tr = typeof t === 'function' ? t : (s => s);

  function buildMenu(Menu) {
    return Menu.buildFromTemplate([
      {
        label: tr('Abrir Orbitals'),
        click: () => { if (typeof onOpen === 'function') onOpen(); }
      },
      { type: 'separator' },
      {
        label: tr('Sair do Orbitals'),
        click: () => { if (typeof onQuit === 'function') onQuit(); }
      }
    ]);
  }

  function init() {
    if (tray) return true;
    try {
      const { Tray, Menu, nativeImage } = require('electron');
      if (!Tray || !Menu) return false;
      const img = iconPath && fs.existsSync(iconPath)
        ? nativeImage.createFromPath(iconPath)
        : nativeImage.createEmpty();
      tray = new Tray(img);
      tray.setToolTip('Orbitals Game');
      tray.setContextMenu(buildMenu(Menu));
      tray.on('click', () => { if (typeof onOpen === 'function') onOpen(); });
      tray.on('double-click', () => { if (typeof onOpen === 'function') onOpen(); });
      return true;
    } catch (e) {
      log('[fork:tray] failed to create tray:', e && e.message);
      tray = null;
      return false;
    }
  }

  function refreshMenu() {
    if (!tray) return;
    try {
      const { Menu } = require('electron');
      tray.setContextMenu(buildMenu(Menu));
    } catch (e) {
      log('[fork:tray] refreshMenu failed:', e && e.message);
    }
  }

  function destroy() {
    if (!tray) return;
    try { tray.destroy(); } catch (e) { log('[fork:tray] destroy failed:', e && e.message); }
    tray = null;
  }

  return {
    init,
    refreshMenu,
    destroy,
    isAvailable: () => !!tray
  };
}

module.exports = {
  resolveCloseDecision,
  createTrayManager
};
