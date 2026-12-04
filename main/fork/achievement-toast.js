'use strict';

const path = require('path');

function buildToastPayload(event) {
  if (!event || typeof event !== 'object') return { generic: true, title: 'Orbitals', name: 'Notificação', description: '', icon: '' };
  if (event.type === 'session-summary') {
    return {
      sessionSummary: true,
      title: (event.game && event.game.title) || 'Sessão encerrada',
      durationText: event.durationText || '0m',
      achievementsText: event.achievementsText || '0',
      capturesText: event.capturesText || '0',
      icon: (event.game && event.game.icon) || '',
      settings: event.settings
    };
  }
  if (event.type === 'notification') {
    const it = event.item && typeof event.item === 'object' ? event.item : null;
    const heading = event.name || (it && it.title) || event.title || 'Notificação';
    const kicker = (event.title && event.title !== heading) ? event.title : 'Orbitals';
    return {
      generic: true,
      title: kicker,
      name: heading,
      description: event.description || (it && it.body) || '',
      icon: event.icon || (it && it.thumb) || '',
      settings: event.settings
    };
  }
  return {
    complete: event.type === 'complete',
    title: event.game && event.game.title,
    name: event.achievement && event.achievement.name,
    description: event.achievement && event.achievement.description,
    icon: event.achievement && event.achievement.icon,
    rarity: event.achievement && event.achievement.rarity,
    provider: (event.game && event.game.provider) || 'Orbitals Game',
    settings: event.settings
  };
}

function createAchievementToast({ getWindow, log = () => {} }) {
  let win = null, timer = null, topTimer = null, queue = [], disposed = false;
  function clearTimers() {
    clearTimeout(timer);
    timer = null;
    clearInterval(topTimer);
    topTimer = null;
  }
  async function next() {
    if (win || !queue.length || disposed) return;
    const event = queue.shift();
    try {
      const { BrowserWindow, screen } = require('electron');
      const main = typeof getWindow === 'function' ? getWindow() : null;
      const validMain = main && !main.isDestroyed() && (!main.isMinimized || !main.isMinimized());
      const display = validMain ? screen.getDisplayMatching(main.getBounds()) : screen.getPrimaryDisplay();
      const area = display.workArea;
      const position = (event.settings && event.settings.toastPosition) || 'bottom-right';
      const scale = ((event.settings && event.settings.toastScale) || 100) / 100;
      const baseStyle = (event.settings && event.settings.toastStyle) || 'playnite';
      const width = Math.min(Math.round((baseStyle === 'compact' ? 460 : 658) * scale), area.width - 48);
      const height = Math.round((baseStyle === 'compact' ? 124 : 168) * scale);
      win = new BrowserWindow({
        width,
        height,
        x: position.endsWith('left') ? area.x + 24 : area.x + area.width - width - 24,
        y: position.startsWith('top') ? area.y + 24 : area.y + area.height - height - 24,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        fullscreenable: false,
        resizable: false,
        focusable: false,
        skipTaskbar: true,
        show: false,
        webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' }
      });
      const current = win;
      current.setIgnoreMouseEvents(true);
      if (typeof current.setVisibleOnAllWorkspaces === 'function') {
        current.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      current.setAlwaysOnTop(true, 'screen-saver');
      current.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      current.webContents.on('will-navigate', ev => ev.preventDefault());
      current.on('closed', () => { clearTimers(); if (win === current) win = null; if (!disposed) next(); });
      const payload = buildToastPayload(event);
      await current.loadFile(path.join(__dirname, '../../renderer/fork/achievements/toast.html'), { hash: encodeURIComponent(JSON.stringify(payload)) });
      if (current.isDestroyed()) return;
      current.setAlwaysOnTop(true, 'screen-saver');
      current.showInactive();
      if (typeof current.moveTop === 'function') current.moveTop();
      topTimer = setInterval(() => {
        if (!current.isDestroyed()) {
          try {
            current.setAlwaysOnTop(true, 'screen-saver');
            if (typeof current.moveTop === 'function') current.moveTop();
          } catch (e) { log('[fork:achievement-toast] reinforce failed:', e.message); }
        }
      }, 1200);
      if (topTimer.unref) topTimer.unref();
      const cfg = event.settings || {};
      const secs = event.type === 'session-summary' ? Math.max(Number(cfg.toastSeconds) || 5, 6) : (Number(cfg.toastSeconds) || 5);
      timer = setTimeout(() => { if (!current.isDestroyed()) current.close(); }, secs * 1000);
    } catch (error) { log('[fork:achievement-toast]', error.message); clearTimers(); if (win && !win.isDestroyed()) win.close(); win = null; }
  }
  function push(event) {
    if (disposed) return;
    if (event.type !== 'session-summary' && event.type !== 'notification' && !event.settings.toastEnabled) return;
    if (queue.length < 20) queue.push(event);
    next();
  }
  function dispose() { disposed = true; queue = []; clearTimers(); if (win && !win.isDestroyed()) win.destroy(); win = null; }
  return { push, dispose };
}
module.exports = { createAchievementToast, buildToastPayload };
