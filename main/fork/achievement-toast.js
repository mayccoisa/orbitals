'use strict';

const path = require('path');
const { classifyRarity } = require('./achievements');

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
  // [FORK] Amigos da Steam (fatia B): mesmo overlay e mesma fila dos troféus.
  if (event.type === 'friend') {
    const f = event.friend || {};
    return { friend: event.kind === 'jogando' ? 'jogando' : 'online', id: String(f.steamid || ''), name: f.nome || '', avatar: f.avatar || '', game: (f.jogo && f.jogo.nome) || '', cover: (f.jogo && f.jogo.capa) || '', settings: event.settings };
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
      // nome do símbolo desenhado no lugar do sino quando não há imagem (ex.: 'new-game')
      glyph: (it && typeof it.icon === 'string' && /^[a-z-]{1,24}$/.test(it.icon)) ? it.icon : '',
      settings: event.settings
    };
  }
  const complete = event.type === 'complete';
  const a = event.achievement || {};
  return {
    complete,
    trophy: complete ? 'platinum' : classifyRarity(a),
    hidden: !!a.hidden,
    total: Number(event.game && event.game.total) || 0,
    title: event.game && event.game.title,
    name: a.name,
    description: a.description,
    icon: complete ? (a.icon || (event.game && event.game.cover)) : a.icon,
    rarity: a.rarity,
    provider: (event.game && event.game.provider) || 'Orbitals Game',
    settings: event.settings
  };
}

// [FORK] Janela do aviso: um pouco maior que o cartão, para a sombra neutra caber. O cartão encosta na borda do lado
// da posição escolhida (toast.css). Medidas antes do toastScale.
function toastWindowSize(style) {
  return style === 'compact' ? { width: 500, height: 124 } : { width: 680, height: 172 };
}

// [FORK] Até toastMaxVisible avisos ao mesmo tempo (1 a 3), empilhados a partir do canto escolhido. Cada um tem a
// sua janela e o seu tempo; quem chega com todas as vagas ocupadas espera na fila (até 20).
function slotOffset(slot, height) { return slot * (height + 8); }

function createAchievementToast({ getWindow, log = () => {} }) {
  const slots = [];
  let queue = [], disposed = false;
  const maxOf = ev => Math.max(1, Math.min(3, Number(ev && ev.settings && ev.settings.toastMaxVisible) || 1));
  function freeSlot(max) { for (let i = 0; i < max; i++) if (!slots[i]) return i; return -1; }
  function clearSlot(entry) {
    clearTimeout(entry.timer);
    clearInterval(entry.topTimer);
    if (slots[entry.slot] === entry) slots[entry.slot] = null;
  }
  async function open(event, slot) {
    const entry = { slot, win: null, timer: null, topTimer: null };
    slots[slot] = entry;
    try {
      const { BrowserWindow, screen } = require('electron');
      const main = typeof getWindow === 'function' ? getWindow() : null;
      const validMain = main && !main.isDestroyed() && (!main.isMinimized || !main.isMinimized());
      const display = validMain ? screen.getDisplayMatching(main.getBounds()) : screen.getPrimaryDisplay();
      const area = display.workArea;
      const position = (event.settings && event.settings.toastPosition) || 'bottom-right';
      const scale = ((event.settings && event.settings.toastScale) || 100) / 100;
      const size = toastWindowSize(event.settings && event.settings.toastStyle);
      const width = Math.min(Math.round(size.width * scale), area.width - 48);
      const height = Math.round(size.height * scale);
      const shift = slotOffset(slot, Math.round(height * 0.78));
      const win = new BrowserWindow({
        width,
        height,
        x: position.endsWith('left') ? area.x + 12 : position.endsWith('center') ? area.x + Math.round((area.width - width) / 2) : area.x + area.width - width - 12,
        y: position.startsWith('top') ? area.y + 12 + shift : area.y + area.height - height - 12 - shift,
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
      entry.win = win;
      win.setIgnoreMouseEvents(true);
      if (typeof win.setVisibleOnAllWorkspaces === 'function') {
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      win.setAlwaysOnTop(true, 'screen-saver');
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', ev => ev.preventDefault());
      win.on('closed', () => { clearSlot(entry); if (!disposed) next(); });
      const payload = buildToastPayload(event);
      await win.loadFile(path.join(__dirname, '../../renderer/fork/achievements/toast.html'), { hash: encodeURIComponent(JSON.stringify(payload)) });
      if (win.isDestroyed()) return;
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      if (typeof win.moveTop === 'function') win.moveTop();
      entry.topTimer = setInterval(() => {
        if (!win.isDestroyed()) {
          try {
            win.setAlwaysOnTop(true, 'screen-saver');
            if (typeof win.moveTop === 'function') win.moveTop();
          } catch (e) { log('[fork:achievement-toast] reinforce failed:', e.message); }
        }
      }, 1200);
      if (entry.topTimer.unref) entry.topTimer.unref();
      const cfg = event.settings || {};
      const secs = event.type === 'session-summary' ? Math.max(Number(cfg.toastSeconds) || 5, 6) : (Number(cfg.toastSeconds) || 5);
      entry.timer = setTimeout(() => { if (!win.isDestroyed()) win.close(); }, secs * 1000);
    } catch (error) {
      log('[fork:achievement-toast]', error.message);
      clearSlot(entry);
      if (entry.win && !entry.win.isDestroyed()) entry.win.close();
    }
  }
  function next() {
    while (!disposed && queue.length) {
      const slot = freeSlot(maxOf(queue[0]));
      if (slot < 0) return;
      open(queue.shift(), slot);
    }
  }
  function push(event) {
    if (disposed) return;
    if (event.type !== 'session-summary' && event.type !== 'notification' && event.type !== 'friend' && !event.settings.toastEnabled) return;
    if (queue.length < 20) queue.push(event);
    next();
  }
  function dispose() {
    disposed = true;
    queue = [];
    for (const entry of slots) if (entry) { clearSlot(entry); if (entry.win && !entry.win.isDestroyed()) entry.win.destroy(); }
  }
  return { push, dispose };
}
module.exports = { createAchievementToast, buildToastPayload, toastWindowSize, slotOffset };
