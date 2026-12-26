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
// Aviso do dia a dia (amigo, sessão, jogo novo) é menor que o da conquista, em todos os estilos.
function toastWindowSize(style, type) {
  if (type && type !== 'unlock' && type !== 'complete') return { width: 424, height: type === 'friend' ? 112 : 142 };
  return style === 'compact' ? { width: 500, height: 124 } : { width: 680, height: 172 };
}

// [FORK] Até toastMaxVisible avisos ao mesmo tempo (1 a 3), empilhados a partir do canto escolhido. Cada um tem a
// sua janela e o seu tempo; quem chega com todas as vagas ocupadas espera na fila (até 20).
const TROPHY_RANK = { bronze: 0, silver: 1, gold: 2, platinum: 3 };
const SOUND_GAP_MS = 1000;
const QUEUE_MAX = 20;
const isAchievement = ev => ev.type === 'unlock' || ev.type === 'complete';
// Quanto o aviso fica na tela. A página recebe o mesmo número: a barra e a saída animada terminam junto com a janela.
function toastSeconds(event) {
  const secs = Math.max(3, Math.min(15, Number(event && event.settings && event.settings.toastSeconds) || 6));
  return event && event.type === 'session-summary' ? Math.max(secs, 6) : secs;
}
// Fila: conquista passa na frente de aviso comum, e a platina sai depois de todas as conquistas da leva.
function enqueueToast(queue, event) {
  const rank = ev => ev.type === 'unlock' ? 0 : ev.type === 'complete' ? 1 : 2;
  if (queue.length >= QUEUE_MAX) {
    if (event.type !== 'complete' && rank(queue[queue.length - 1]) <= rank(event)) return false;
    queue.pop();
  }
  let i = queue.length;
  while (i > 0 && rank(queue[i - 1]) > rank(event)) i--;
  queue.splice(i, 0, event);
  return true;
}
// Vários avisos abrindo juntos tocam um som só, o do troféu mais raro. A platina sempre toca.
function pickSound(events, sinceLastMs) {
  let best = -1, bestKey = null;
  events.forEach((ev, i) => {
    if (!isAchievement(ev)) return;
    const a = ev.achievement || {};
    const key = [ev.type === 'complete' ? 3 : TROPHY_RANK[classifyRarity(a)], a.rarity == null ? -100 : -Number(a.rarity)];
    if (!bestKey || key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) { best = i; bestKey = key; }
  });
  return best >= 0 && bestKey[0] < 3 && sinceLastMs < SOUND_GAP_MS ? -1 : best;
}
function slotOffset(slot, height) { return slot * (height + 8); }
// Avisos de alturas diferentes se empilham: cada vaga abaixo conta o degrau do aviso que está nela (o cartão ocupa até ~0,83 da janela).
const stepOf = height => slotOffset(1, Math.round(height * 0.83));
const stackShift = (slots, slot, step) => slots.slice(0, slot).reduce((sum, e) => sum + ((e && e.step) || step), 0);

// onShown(event): chamado quando o aviso aparece de fato, para o print e a vibração saírem com ele e não com a fila.
function createAchievementToast({ getWindow, log = () => {}, onShown = () => {} }) {
  const slots = [];
  let queue = [], disposed = false, pending = null, lastSoundAt = 0;
  const maxOf = ev => Math.max(1, Math.min(3, Number(ev && ev.settings && ev.settings.toastMaxVisible) || 1));
  function freeSlot(max) { for (let i = 0; i < max; i++) if (!slots[i]) return i; return -1; }
  function clearSlot(entry) {
    clearTimeout(entry.timer);
    clearInterval(entry.topTimer);
    if (slots[entry.slot] === entry) slots[entry.slot] = null;
  }
  async function open(event, slot, mute) {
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
      const size = toastWindowSize(event.settings && event.settings.toastStyle, event.type);
      const width = Math.min(Math.round(size.width * scale), area.width - 48);
      const height = Math.round(size.height * scale);
      entry.step = stepOf(height);
      const shift = stackShift(slots, slot, entry.step);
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
        webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' }
      });
      entry.win = win;
      win.setIgnoreMouseEvents(true);
      if (typeof win.setVisibleOnAllWorkspaces === 'function') {
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      win.setAlwaysOnTop(true, 'screen-saver');
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', ev => ev.preventDefault());
      win.on('closed', () => { clearSlot(entry); schedule(); });
      const secs = toastSeconds(event);
      const payload = { ...buildToastPayload(event), seconds: secs, mute: !!mute };
      await win.loadFile(path.join(__dirname, '../../renderer/fork/achievements/toast.html'), { hash: encodeURIComponent(JSON.stringify(payload)) });
      if (win.isDestroyed()) return;
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      if (typeof win.moveTop === 'function') win.moveTop();
      try { onShown(event); } catch (e) { log('[fork:achievement-toast] onShown:', e.message); }
      entry.topTimer = setInterval(() => {
        if (!win.isDestroyed()) {
          try {
            win.setAlwaysOnTop(true, 'screen-saver');
            if (typeof win.moveTop === 'function') win.moveTop();
          } catch (e) { log('[fork:achievement-toast] reinforce failed:', e.message); }
        }
      }, 1200);
      if (entry.topTimer.unref) entry.topTimer.unref();
      // folga curta para a animação de saída terminar dentro da janela
      entry.timer = setTimeout(() => { if (!win.isDestroyed()) win.close(); }, secs * 1000 + 150);
    } catch (error) {
      log('[fork:achievement-toast]', error.message);
      clearSlot(entry);
      if (entry.win && !entry.win.isDestroyed()) entry.win.close();
      schedule();
    }
  }
  function next() {
    const batch = [];
    while (!disposed && queue.length) {
      const slot = freeSlot(maxOf(queue[0]));
      if (slot < 0) break;
      slots[slot] = { slot, win: null }; // vaga reservada até o open assumir
      batch.push({ event: queue.shift(), slot });
    }
    const loud = pickSound(batch.map(b => b.event), Date.now() - lastSoundAt);
    if (loud >= 0) lastSoundAt = Date.now();
    batch.forEach((b, i) => open(b.event, b.slot, i !== loud));
  }
  // Espera o fim da volta atual: a leva inteira entra na fila antes de abrir o primeiro.
  function schedule() {
    if (disposed || pending) return;
    pending = setImmediate(() => { pending = null; next(); });
  }
  function push(event) {
    if (disposed) return;
    if (event.type !== 'session-summary' && event.type !== 'notification' && event.type !== 'friend' && !event.settings.toastEnabled) return;
    if (enqueueToast(queue, event)) schedule();
  }
  function dispose() {
    disposed = true;
    clearImmediate(pending);
    queue = [];
    for (const entry of slots) if (entry) { clearSlot(entry); if (entry.win && !entry.win.isDestroyed()) entry.win.destroy(); }
  }
  return { push, dispose };
}
module.exports = { createAchievementToast, buildToastPayload, toastWindowSize, slotOffset, stepOf, stackShift, toastSeconds, enqueueToast, pickSound };
