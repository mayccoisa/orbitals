'use strict';
// [FORK] Central de Notificações persistente + roteamento de Não Perturbe (DND).
// Armazena até 100 notificações em <userData>/notifications.json com escrita atômica.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const MAX_ITEMS = 100;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
const VALID_CATEGORIES = new Set(['achievement', 'capture', 'save', 'store', 'system', 'session']);

function formatSessionDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return '< 1m';
  const totalMin = Math.floor(s / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function createNotificationsManager({ dataDir, log = () => {}, onChanged = () => {}, onToast = () => {} } = {}) {
  const filePath = dataDir ? path.join(dataDir, 'notifications.json') : null;
  let loaded = false;
  let inGame = false;
  let suppressedCount = 0;
  let writeChain = Promise.resolve();
  let state = {
    version: 1,
    dnd: false,
    dndInGame: true,
    items: []
  };

  function normalizeMeta(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    let hasAny = false;
    for (const key of ['platformLabel', 'durationText', 'achievementsText', 'capturesText']) {
      if (raw[key] != null && String(raw[key]).trim()) {
        out[key] = String(raw[key]).trim().slice(0, 120);
        hasAny = true;
      }
    }
    if (raw.lastCaptureThumb != null && String(raw.lastCaptureThumb).trim()) {
      out.lastCaptureThumb = String(raw.lastCaptureThumb).trim().slice(0, 512);
      hasAny = true;
    }
    if (typeof raw.saveSynced === 'boolean') {
      out.saveSynced = raw.saveSynced;
      hasAny = true;
    }
    for (const key of ['startedAt', 'endedAt']) {
      if (raw[key] != null && Number.isFinite(Number(raw[key])) && Number(raw[key]) > 0) {
        out[key] = Math.round(Number(raw[key]));
        hasAny = true;
      }
    }
    return hasAny ? out : null;
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim().slice(0, 120);
    const title = String(raw.title || '').trim().slice(0, 180);
    if (!id || !title) return null;
    const category = VALID_CATEGORIES.has(raw.category) ? raw.category : 'system';
    const createdAt = Number.isFinite(Number(raw.createdAt)) ? Math.round(Number(raw.createdAt)) : Date.now();
    return {
      id,
      category,
      title,
      body: String(raw.body || '').trim().slice(0, 320),
      gameId: raw.gameId ? String(raw.gameId).slice(0, 300) : '',
      icon: String(raw.icon || category).slice(0, 32),
      thumb: raw.thumb ? String(raw.thumb).slice(0, 512) : '',
      createdAt,
      read: !!raw.read,
      dedupeKey: raw.dedupeKey ? String(raw.dedupeKey).slice(0, 200) : '',
      action: raw.action && typeof raw.action === 'object' ? raw.action : null,
      meta: normalizeMeta(raw.meta)
    };
  }

  function prune() {
    const cutoff = Date.now() - MAX_AGE_MS;
    state.items = state.items.filter(it => it.createdAt >= cutoff).slice(0, MAX_ITEMS);
  }

  function loadSync() {
    if (loaded) return;
    loaded = true;
    if (!filePath) return;
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.dnd = !!parsed.dnd;
        state.dndInGame = parsed.dndInGame !== false;
        state.items = Array.isArray(parsed.items) ? parsed.items.map(normalizeItem).filter(Boolean) : [];
        prune();
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:notifications] load failed:', e.message);
    }
  }

  function scheduleSave() {
    if (!filePath) return Promise.resolve();
    const snapshot = JSON.stringify(state);
    writeChain = writeChain.then(async () => {
      try {
        await fsp.mkdir(path.dirname(filePath), { recursive: true });
        const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, filePath);
      } catch (e) {
        log('[fork:notifications] save failed:', e.message);
      }
    });
    return writeChain;
  }

  function unreadCount() {
    loadSync();
    return state.items.reduce((acc, it) => acc + (it.read ? 0 : 1), 0);
  }

  function getSummary() {
    loadSync();
    return {
      unreadCount: unreadCount(),
      totalCount: state.items.length,
      dnd: state.dnd,
      dndInGame: state.dndInGame,
      inGame,
      suppressedCount
    };
  }

  function emitChanged() {
    try { onChanged(getSummary()); } catch (e) { log('[fork:notifications] onChanged:', e.message); }
  }

  function list({ category } = {}) {
    loadSync();
    const cat = category && category !== 'all' ? String(category) : null;
    const items = cat
      ? state.items.filter(it => (cat === 'games' ? (it.category === 'achievement' || it.category === 'capture' || it.category === 'save' || it.category === 'session') : it.category === cat))
      : state.items.slice();
    return {
      items,
      ...getSummary()
    };
  }

  function push(input = {}) {
    loadSync();
    const now = Date.now();
    const dedupeKey = input.dedupeKey ? String(input.dedupeKey).slice(0, 200) : '';
    const dedupeWindowMs = Number.isFinite(Number(input.dedupeWindowMs)) ? Number(input.dedupeWindowMs) : 24 * 60 * 60 * 1000;
    if (dedupeKey) {
      const existing = state.items.find(it => it.dedupeKey === dedupeKey && (now - it.createdAt) < dedupeWindowMs);
      if (existing) return { skipped: true, item: existing };
    }
    const item = normalizeItem({
      id: input.id || `notif_${now}_${Math.random().toString(36).slice(2, 7)}`,
      category: input.category || 'system',
      title: input.title || 'Notificação',
      body: input.body || '',
      gameId: input.gameId || '',
      icon: input.icon || input.category || 'system',
      thumb: input.thumb || '',
      createdAt: input.createdAt || now,
      read: !!input.read,
      dedupeKey,
      action: input.action || null,
      meta: input.meta || null
    });
    if (!item) return { skipped: true, item: null };

    state.items.unshift(item);
    prune();
    scheduleSave();
    emitChanged();

    if (input.showToast) {
      const isPostSession = item.category === 'session';
      // Conquista só nasce com o jogo aberto: "Silenciar em jogo" a calaria sempre. Ela tem a própria chave
      // (toastEnabled, conferida em achievement-toast.js); o "Não perturbe" manual continua valendo.
      const isAchievement = item.category === 'achievement';
      // (13/12/2026, decisão do dono: a conquista aparece sempre, nem o "Não perturbe" a cala; só a chave toastEnabled)
      // forceToast: resposta imediata a atalho acionado pelo usuário em tela cheia (ex.: gravar/parar vídeo, salvar clipe)
      const silenced = !isAchievement && !input.forceToast && (state.dnd || (state.dndInGame && inGame && !isPostSession));
      if (silenced) {
        suppressedCount++;
        emitChanged();
      } else {
        try {
          onToast(input.toastPayload || {
            type: 'notification',
            item,
            title: 'Orbitals',
            name: item.title || 'Notificação',
            description: item.body || '',
            icon: item.thumb || ''
          });
        } catch (e) { log('[fork:notifications] onToast:', e.message); }
      }
    }
    return { skipped: false, item };
  }

  function markRead({ id, all } = {}) {
    loadSync();
    let changed = false;
    if (all) {
      for (const it of state.items) {
        if (!it.read) { it.read = true; changed = true; }
      }
    } else if (id) {
      const target = state.items.find(it => it.id === id);
      if (target && !target.read) { target.read = true; changed = true; }
    }
    if (changed) {
      scheduleSave();
      emitChanged();
    }
    return getSummary();
  }

  function dismiss({ id, all } = {}) {
    loadSync();
    const prevLen = state.items.length;
    if (all) {
      state.items = [];
    } else if (id) {
      state.items = state.items.filter(it => it.id !== id);
    }
    if (state.items.length !== prevLen) {
      scheduleSave();
      emitChanged();
    }
    return getSummary();
  }

  function setDnd({ dnd, dndInGame } = {}) {
    loadSync();
    let changed = false;
    if (typeof dnd === 'boolean' && state.dnd !== dnd) { state.dnd = dnd; changed = true; }
    if (typeof dndInGame === 'boolean' && state.dndInGame !== dndInGame) { state.dndInGame = dndInGame; changed = true; }
    if (changed) {
      scheduleSave();
      emitChanged();
    }
    return getSummary();
  }

  function setInGame(active) {
    const next = !!active;
    if (inGame === next) return;
    inGame = next;
    if (inGame) suppressedCount = 0;
    emitChanged();
  }

  function flush() {
    return writeChain;
  }

  return {
    list,
    push,
    markRead,
    dismiss,
    setDnd,
    setInGame,
    getSummary,
    flush
  };
}

module.exports = { createNotificationsManager, formatSessionDuration };
