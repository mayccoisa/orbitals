'use strict';

const path = require('path');

function createAchievementToast({ getWindow, log = () => {} }) {
  let win = null, timer = null, queue = [], disposed = false;
  async function next() {
    if (win || !queue.length || disposed) return;
    const event = queue.shift();
    try {
      const { BrowserWindow, screen } = require('electron');
      const main = getWindow();
      const display = main ? screen.getDisplayMatching(main.getBounds()) : screen.getPrimaryDisplay();
      const area = display.workArea;
      const position = event.settings.toastPosition;
      const scale = (event.settings.toastScale || 100) / 100;
      const width = Math.min(Math.round((event.settings.toastStyle === 'compact' ? 460 : 658) * scale), area.width - 48), height = Math.round((event.settings.toastStyle === 'compact' ? 124 : 168) * scale);
      win = new BrowserWindow({ width, height, x: position.endsWith('left') ? area.x + 24 : area.x + area.width - width - 24,
        y: position.startsWith('top') ? area.y + 24 : area.y + area.height - height - 24,
        frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, show: false,
        webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' } });
      const current = win;
      current.setIgnoreMouseEvents(true);
      current.setAlwaysOnTop(true, 'screen-saver');
      current.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      current.webContents.on('will-navigate', event => event.preventDefault());
      current.on('closed', () => { clearTimeout(timer); timer = null; if (win === current) win = null; if (!disposed) next(); });
      const payload = event.type === 'session-summary'
        ? {
            sessionSummary: true,
            title: event.game && event.game.title || 'Sessão encerrada',
            durationText: event.durationText || '0m',
            achievementsText: event.achievementsText || '0',
            capturesText: event.capturesText || '0',
            icon: event.game && event.game.icon || '',
            settings: event.settings
          }
        : event.type === 'notification'
          ? {
              generic: true,
              title: event.title || 'Orbitals',
              name: event.name || event.title || 'Notificação',
              description: event.description || '',
              icon: event.icon || '',
              settings: event.settings
            }
          : { complete: event.type === 'complete', title: event.game.title, name: event.achievement && event.achievement.name,
              description: event.achievement && event.achievement.description,
              icon: event.achievement && event.achievement.icon, rarity: event.achievement && event.achievement.rarity,
              provider: event.game.provider || 'Orbitals Game', settings: event.settings };
      await current.loadFile(path.join(__dirname, '../../renderer/fork/achievements/toast.html'), { hash: encodeURIComponent(JSON.stringify(payload)) });
      if (current.isDestroyed()) return;
      current.showInactive();
      const secs = event.type === 'session-summary' ? Math.max(Number(event.settings.toastSeconds) || 5, 6) : (Number(event.settings.toastSeconds) || 5);
      timer = setTimeout(() => { if (!current.isDestroyed()) current.close(); }, secs * 1000);
    } catch (error) { log('[fork:achievement-toast]', error.message); if (win && !win.isDestroyed()) win.close(); win = null; }
  }
  function push(event) {
    if (disposed) return;
    if (event.type !== 'session-summary' && event.type !== 'notification' && !event.settings.toastEnabled) return;
    if (queue.length < 20) queue.push(event);
    next();
  }
  function dispose() { disposed = true; queue = []; clearTimeout(timer); if (win && !win.isDestroyed()) win.destroy(); win = null; }
  return { push, dispose };
}
module.exports = { createAchievementToast };
