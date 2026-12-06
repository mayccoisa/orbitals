'use strict';
const { t } = require('./i18n');
// [FORK] Integração nativa com Discord Desktop via IPC local (\\.\pipe\discord-ipc-0..9).
// Zero dependências externas, zero login Google/Discord no Orbitals (usa a conta já aberta no PC).
// Suporta Rich Presence automático (jogo atual + plataforma + tempo de sessão, ou menu Orbitals).

const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;
const OP_PING = 3;
const OP_PONG = 4;

const DISCORD_CLIENT_ID_RE = /^\d{17,22}$/;
const DEFAULT_DISCORD_CLIENT_ID = DISCORD_CLIENT_ID_RE.test(String(process.env.ORBITALS_DISCORD_CLIENT_ID || '').trim())
  ? String(process.env.ORBITALS_DISCORD_CLIENT_ID).trim()
  : '';
const DISCORD_DEV_PORTAL_URL = 'https://discord.com/developers/applications';
const DISCORD_APP_URL = 'https://discord.com/app';
const DISCORD_WEB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const ALLOWED_DISCORD_HOSTS = new Set([
  'discord.com',
  'ptb.discord.com',
  'canary.discord.com',
  'discordapp.com',
  'cdn.discordapp.com',
  'accounts.google.com',
  'hcaptcha.com',
  'challenges.cloudflare.com'
]);

function isAllowedDiscordWebUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return ALLOWED_DISCORD_HOSTS.has(h)
      || h.endsWith('.discord.com')
      || h.endsWith('.discordapp.com')
      || h.endsWith('.hcaptcha.com')
      || h.endsWith('.accounts.google.com');
  } catch {
    return false;
  }
}

function sanitizeWebBounds(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  return {
    x: Math.max(0, Math.round(Number(b.x) || 0)),
    y: Math.max(0, Math.round(Number(b.y) || 0)),
    width: Math.max(0, Math.min(4096, Math.round(Number(b.width) || 0))),
    height: Math.max(0, Math.min(2160, Math.round(Number(b.height) || 0)))
  };
}

function encodeIpcFrame(op, payload) {
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  const body = Buffer.from(json, 'utf8');
  const buf = Buffer.allocUnsafe(8 + body.length);
  buf.writeUInt32LE(op >>> 0, 0);
  buf.writeUInt32LE(body.length >>> 0, 4);
  body.copy(buf, 8);
  return buf;
}

function decodeIpcFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (buffer.length - offset >= 8) {
    const op = buffer.readUInt32LE(offset);
    const len = buffer.readUInt32LE(offset + 4);
    if (len > 4 * 1024 * 1024) {
      // Malformed / oversized frame — drop remaining buffer safely
      offset = buffer.length;
      break;
    }
    if (buffer.length - offset < 8 + len) break;
    const raw = buffer.slice(offset + 8, offset + 8 + len).toString('utf8');
    let data = null;
    try { data = JSON.parse(raw); } catch { data = raw; }
    frames.push({ op, data });
    offset += 8 + len;
  }
  return { frames, rest: buffer.slice(offset) };
}

function getIpcPipePath(index, platform = process.platform, env = process.env) {
  const idx = Math.max(0, Math.min(9, Number(index) || 0));
  if (platform === 'win32') return `\\\\.\\pipe\\discord-ipc-${idx}`;
  const base = env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || '/tmp';
  return path.join(base, `discord-ipc-${idx}`);
}

function buildPresenceActivity({ game, config, menuStartedAt, gamesCount = 0 } = {}) {
  const cfg = config || {};
  if (cfg.enabled === false) return null;

  const showElapsed = cfg.showElapsed !== false;
  if (game && game.title) {
    const title = String(game.title).trim().slice(0, 128);
    const plat = String(game.platform || 'PC').trim().slice(0, 128);
    const act = {
      details: title,
      state: `Jogando · ${plat}`,
      assets: {
        large_text: `${title} (${plat})`
      }
    };
    if (showElapsed && game.startedAt) {
      act.timestamps = { start: Math.floor(Number(game.startedAt) / 1000) };
    }
    return act;
  }

  if (cfg.showInMenu === false) return null;

  const menuState = gamesCount > 0
    ? `Navegando na biblioteca · ${gamesCount} jogos`
    : 'Navegando na biblioteca';
  const act = {
    details: 'No Orbitals Game',
    state: menuState,
    assets: {
      large_text: 'Orbitals Game'
    }
  };
  if (showElapsed && menuStartedAt) {
    act.timestamps = { start: Math.floor(Number(menuStartedAt) / 1000) };
  }
  return act;
}

function createDiscordHubManager(opts = {}) {
  const dataDir = opts.dataDir || os.tmpdir();
  const getWin = typeof opts.getWin === 'function' ? opts.getWin : () => null;
  const WebContentsViewCtor = opts.WebContentsView || null;
  const connectFn = typeof opts.connect === 'function' ? opts.connect : (p => net.createConnection(p));
  const openExternal = typeof opts.openExternal === 'function' ? opts.openExternal : async () => {};
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const onChanged = typeof opts.onChanged === 'function' ? opts.onChanged : () => {};
  const pid = Number(opts.pid) || process.pid;

  const configFile = path.join(dataDir, 'discord-hub.json');

  let config = {
    enabled: true,
    clientId: '',
    showInMenu: true,
    showElapsed: true
  };

  let sock = null;
  let recvBuf = Buffer.alloc(0);
  let connected = false;
  let connecting = false;
  let disposed = false;
  let user = null; // { id, username, globalName }
  let lastError = '';
  let reconnectTimer = null;
  let menuStartedAt = Date.now();
  let currentGame = null; // { id, title, platform, startedAt }
  let gamesCount = 0;
  let webView = null;
  let webAttachedWin = null;
  let webVisible = false;

  function loadSync() {
    try {
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        config.enabled = raw.enabled !== false;
        config.clientId = DISCORD_CLIENT_ID_RE.test(String(raw.clientId || '').trim())
          ? String(raw.clientId).trim() : '';
        config.showInMenu = raw.showInMenu !== false;
        config.showElapsed = raw.showElapsed !== false;
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:discord] load failed:', e.message);
    }
  }
  loadSync();

  async function persistAsync() {
    await fsp.mkdir(path.dirname(configFile), { recursive: true });
    const tmp = configFile + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(config, null, 2), 'utf8');
    await fsp.rename(tmp, configFile);
  }

  function currentActivitySummary() {
    const act = buildPresenceActivity({ game: currentGame, config, menuStartedAt, gamesCount });
    if (!act) return null;
    return {
      details: act.details,
      state: act.state,
      inGame: !!(currentGame && currentGame.title),
      startedAt: (act.timestamps && act.timestamps.start) ? act.timestamps.start * 1000 : null
    };
  }

  function effectiveClientId() {
    return config.clientId || DEFAULT_DISCORD_CLIENT_ID;
  }

  function getState() {
    const effId = effectiveClientId();
    return {
      enabled: !!config.enabled,
      hasClientId: !!effId,
      usingDefaultClientId: !config.clientId && !!DEFAULT_DISCORD_CLIENT_ID,
      clientId: config.clientId,
      showInMenu: !!config.showInMenu,
      showElapsed: !!config.showElapsed,
      connected: !!connected,
      connecting: !!connecting,
      webRunning: !!(webView && webView.webContents && !webView.webContents.isDestroyed()),
      webVisible: !!webVisible,
      user: user ? { ...user } : null,
      activity: currentActivitySummary(),
      lastError: lastError || ''
    };
  }

  function emit() {
    try { onChanged(getState()); } catch (e) { log('[fork:discord] onChanged failed:', e.message); }
  }

  function writeFrame(op, payload) {
    if (!sock || sock.destroyed) return false;
    try {
      sock.write(encodeIpcFrame(op, payload));
      return true;
    } catch (e) {
      log('[fork:discord] write failed:', e.message);
      return false;
    }
  }

  function pushActivity() {
    if (!connected || !sock || sock.destroyed) return false;
    const act = buildPresenceActivity({ game: currentGame, config, menuStartedAt, gamesCount });
    return writeFrame(OP_FRAME, {
      cmd: 'SET_ACTIVITY',
      args: {
        pid,
        activity: act
      },
      nonce: crypto.randomUUID ? crypto.randomUUID() : String(Date.now())
    });
  }

  function disconnectSocket(keepReconnect = false) {
    if (!keepReconnect && reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    const prev = sock;
    sock = null;
    recvBuf = Buffer.alloc(0);
    connected = false;
    connecting = false;
    user = null;
    if (prev && !prev.destroyed) {
      try { prev.destroy(); } catch {}
    }
  }

  function scheduleReconnect(delayMs = 15000) {
    if (disposed || !config.enabled || !effectiveClientId() || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect().catch(() => {});
    }, delayMs);
    if (reconnectTimer.unref) reconnectTimer.unref();
  }

  function tryPipe(idx) {
    return new Promise((resolve, reject) => {
      const pipePath = getIpcPipePath(idx);
      let settled = false;
      const s = connectFn(pipePath);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { s.destroy(); } catch {}
        reject(new Error('timeout'));
      }, 900);
      if (timer.unref) timer.unref();

      s.once('connect', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(s);
      });
      s.once('error', err => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { s.destroy(); } catch {}
        reject(err || new Error('connect failed'));
      });
    });
  }

  async function connect() {
    if (disposed || connected || connecting) return getState();
    if (!config.enabled) return getState();
    const clientId = effectiveClientId();
    if (!clientId) {
      lastError = 'Configure o Discord na aba Música › Discord.';
      emit();
      return getState();
    }

    connecting = true;
    lastError = '';
    emit();

    let found = null;
    for (let i = 0; i < 10; i++) {
      try {
        found = await tryPipe(i);
        break;
      } catch {
        // try next discord-ipc slot
      }
    }

    if (disposed) {
      if (found && !found.destroyed) found.destroy();
      connecting = false;
      return getState();
    }

    if (!found) {
      connecting = false;
      connected = false;
      lastError = 'Discord não encontrado aberto no PC.';
      emit();
      scheduleReconnect(15000);
      return getState();
    }

    sock = found;
    recvBuf = Buffer.alloc(0);

    sock.on('data', chunk => {
      recvBuf = Buffer.concat([recvBuf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
      const { frames, rest } = decodeIpcFrames(recvBuf);
      recvBuf = rest;
      for (const f of frames) {
        if (f.op === OP_PING) {
          writeFrame(OP_PONG, f.data);
        } else if (f.op === OP_CLOSE) {
          lastError = (f.data && f.data.message) ? String(f.data.message) : 'Conexão encerrada pelo Discord.';
          disconnectSocket(true);
          emit();
          scheduleReconnect(20000);
        } else if (f.op === OP_FRAME && f.data && typeof f.data === 'object') {
          if (f.data.cmd === 'DISPATCH' && f.data.evt === 'READY') {
            connecting = false;
            connected = true;
            lastError = '';
            const u = f.data.data && f.data.data.user;
            if (u && typeof u === 'object') {
              user = {
                id: String(u.id || ''),
                username: String(u.username || ''),
                globalName: String(u.global_name || u.username || '')
              };
            }
            pushActivity();
            emit();
          } else if (f.data.evt === 'ERROR') {
            lastError = (f.data.data && f.data.data.message) ? String(f.data.data.message) : 'Erro no Discord RPC.';
            emit();
          }
        }
      }
    });

    sock.on('close', () => {
      if (sock === found) {
        disconnectSocket(true);
        emit();
        scheduleReconnect(15000);
      }
    });

    sock.on('error', err => {
      if (sock === found) {
        lastError = err && err.message ? err.message : t('Erro de comunicação com o Discord.');
        disconnectSocket(true);
        emit();
        scheduleReconnect(15000);
      }
    });

    writeFrame(OP_HANDSHAKE, { v: 1, client_id: clientId });
    return getState();
  }

  async function setConfig(patch = {}) {
    const p = patch && typeof patch === 'object' ? patch : {};
    let needReconnect = false;

    if ('enabled' in p) {
      const nextEn = !!p.enabled;
      if (nextEn !== config.enabled) {
        config.enabled = nextEn;
        if (!nextEn) {
          if (connected) pushActivity(); // clears activity
          disconnectSocket(false);
        } else {
          needReconnect = true;
        }
      }
    }
    if ('clientId' in p) {
      const raw = String(p.clientId || '').trim();
      if (raw && !DISCORD_CLIENT_ID_RE.test(raw)) {
        throw new Error('Application ID do Discord inválido (deve conter apenas 17 a 22 dígitos numéricos).');
      }
      if (raw !== config.clientId) {
        config.clientId = raw;
        disconnectSocket(false);
        needReconnect = !!raw && config.enabled;
      }
    }
    if ('showInMenu' in p) config.showInMenu = !!p.showInMenu;
    if ('showElapsed' in p) config.showElapsed = !!p.showElapsed;

    await persistAsync();
    if (connected) pushActivity();
    emit();

    if (needReconnect) connect().catch(() => {});
    return getState();
  }

  function setGamesCount(n) {
    gamesCount = Math.max(0, Number(n) || 0);
    if (connected && !currentGame) pushActivity();
  }

  function onGameStart({ id = '', title = '', platform = '' } = {}) {
    if (!title) return;
    currentGame = {
      id: String(id || ''),
      title: String(title).trim(),
      platform: String(platform || 'PC').trim(),
      startedAt: Date.now()
    };
    if (connected) pushActivity();
    emit();
  }

  function onGameEnd() {
    if (!currentGame) return;
    currentGame = null;
    menuStartedAt = Date.now();
    if (connected) pushActivity();
    emit();
  }

  async function openDevPortal() {
    await openExternal(DISCORD_DEV_PORTAL_URL);
    return { ok: true };
  }

  function getViewCtor() {
    if (WebContentsViewCtor) return WebContentsViewCtor;
    try { return require('electron').WebContentsView || null; } catch { return null; }
  }

  function ensureWebView() {
    if (webView && webView.webContents && !webView.webContents.isDestroyed()) return webView;
    const Ctor = getViewCtor();
    if (!Ctor) throw new Error('WebContentsView indisponível neste ambiente.');
    webView = new Ctor({
      webPreferences: {
        partition: 'persist:orbitals-discord',
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    });
    const wc = webView.webContents;
    try { wc.setUserAgent(DISCORD_WEB_UA); } catch (e) { log('[fork:discord] setUserAgent failed:', e.message); }
    wc.setWindowOpenHandler(({ url }) => {
      if (isAllowedDiscordWebUrl(url)) {
        wc.loadURL(url).catch(e => log('[fork:discord] web loadURL failed:', e.message));
      } else if (/^https:\/\//i.test(String(url || ''))) {
        openExternal(url).catch(e => log('[fork:discord] openExternal failed:', e.message));
      }
      return { action: 'deny' };
    });
    wc.on('will-navigate', (ev, url) => {
      if (!isAllowedDiscordWebUrl(url)) {
        ev.preventDefault();
        log('[fork:discord] blocked navigation outside Discord:', url);
      }
    });
    wc.loadURL(DISCORD_APP_URL).catch(e => log('[fork:discord] web initial load failed:', e.message));
    return webView;
  }

  function webShow(bounds) {
    const win = getWin();
    if (!win || !win.contentView) return { ok: false, error: 'Janela principal indisponível.' };
    const view = ensureWebView();
    if (webAttachedWin !== win) {
      try {
        if (webAttachedWin && webAttachedWin.contentView) webAttachedWin.contentView.removeChildView(view);
      } catch (e) {
        log('[fork:discord] removeChildView failed:', e.message);
      }
      win.contentView.addChildView(view);
      webAttachedWin = win;
    }
    view.setBounds(sanitizeWebBounds(bounds));
    if (typeof view.setVisible === 'function') view.setVisible(true);
    webVisible = true;
    emit();
    return { ok: true, state: getState() };
  }

  function webBounds(bounds) {
    if (!webView || !webVisible) return { ok: true };
    webView.setBounds(sanitizeWebBounds(bounds));
    return { ok: true };
  }

  function webHide() {
    if (webView && webView.webContents && !webView.webContents.isDestroyed()) {
      try {
        if (typeof webView.setVisible === 'function') webView.setVisible(false);
        webView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      } catch (e) {
        log('[fork:discord] webHide failed:', e.message);
      }
    }
    webVisible = false;
    emit();
    return { ok: true, state: getState() };
  }

  function webNav(action) {
    if (!webView || !webView.webContents || webView.webContents.isDestroyed()) return { ok: false };
    const wc = webView.webContents;
    if (action === 'back' && wc.navigationHistory && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (action === 'back' && wc.canGoBack && wc.canGoBack()) wc.goBack();
    else if (action === 'reload') wc.reload();
    else if (action === 'home') wc.loadURL(DISCORD_APP_URL).catch(e => log('[fork:discord] web home failed:', e.message));
    return { ok: true };
  }

  function webDestroy() {
    if (webView) {
      try {
        if (webAttachedWin && webAttachedWin.contentView) webAttachedWin.contentView.removeChildView(webView);
      } catch (e) {
        log('[fork:discord] removeChildView failed:', e.message);
      }
      try {
        if (webView.webContents && !webView.webContents.isDestroyed()) webView.webContents.close();
      } catch (e) {
        log('[fork:discord] webContents close failed:', e.message);
      }
    }
    webView = null;
    webAttachedWin = null;
    webVisible = false;
    emit();
    return { ok: true, state: getState() };
  }

  function startup() {
    if (config.enabled && effectiveClientId()) {
      connect().catch(() => {});
    }
  }

  function dispose() {
    disposed = true;
    disconnectSocket(false);
    webDestroy();
  }

  return {
    getState,
    setConfig,
    connect,
    setGamesCount,
    onGameStart,
    onGameEnd,
    openDevPortal,
    webShow,
    webBounds,
    webHide,
    webNav,
    webDestroy,
    startup,
    dispose
  };
}

module.exports = {
  createDiscordHubManager,
  encodeIpcFrame,
  decodeIpcFrames,
  getIpcPipePath,
  buildPresenceActivity,
  isAllowedDiscordWebUrl,
  sanitizeWebBounds,
  DISCORD_CLIENT_ID_RE,
  OP_HANDSHAKE,
  OP_FRAME,
  OP_CLOSE,
  OP_PING,
  OP_PONG
};
