'use strict';
// [FORK] Hub de Música Integrado — YouTube Music (WebContentsView em 2º plano) + Spotify (OAuth2 PKCE + Web API).
// Zero Widevine necessário: YouTube Music toca em HTML5/Opus nativo; Spotify usa Spotify Connect API.

const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const http = require('http');
const os = require('os');
const path = require('path');
const { createYtMusicLocalClient, normalizeLocalApiUrl, parseYtPlaylistInput, safeYtThumb, DEFAULT_PEAR_URL, DEFAULT_YTMD_URL } = require('./ytmusic-local');

const YT_CLIENT_DOWNLOAD_URLS = {
  pear: 'https://github.com/pear-devs/pear-desktop/releases/latest',
  ytmd: 'https://ytmdesktop.app/'
};

const YT_MUSIC_HOME = 'https://music.youtube.com/';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const SPOTIFY_CALLBACK_PORT = 43821;
const SPOTIFY_REDIRECT_URI = `http://127.0.0.1:${SPOTIFY_CALLBACK_PORT}/callback`;
const SPOTIFY_SCOPES = [
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read'
].join(' ');

const ALLOWED_YT_HOSTS = new Set([
  'music.youtube.com',
  'www.youtube.com',
  'youtube.com',
  'accounts.google.com',
  'accounts.youtube.com',
  'consent.google.com',
  'consent.youtube.com',
  'myaccount.google.com',
  'gds.google.com'
]);

const SPOTIFY_URI_RE = /^spotify:(?:track|album|playlist|artist):[A-Za-z0-9]{10,40}$/;
const SPOTIFY_ACTIONS = new Set(['play', 'pause', 'next', 'previous', 'transfer', 'volume']);

function isAllowedYtUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return ALLOWED_YT_HOSTS.has(h) || h.endsWith('.accounts.google.com');
  } catch {
    return false;
  }
}

function base64Url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pkceChallenge(verifier) {
  return base64Url(crypto.createHash('sha256').update(String(verifier || '')).digest());
}

function sanitizeBounds(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  return {
    x: Math.max(0, Math.round(Number(b.x) || 0)),
    y: Math.max(0, Math.round(Number(b.y) || 0)),
    width: Math.max(0, Math.min(4096, Math.round(Number(b.width) || 0))),
    height: Math.max(0, Math.min(2160, Math.round(Number(b.height) || 0)))
  };
}

function safeSpotifyImg(images) {
  if (!Array.isArray(images) || !images.length) return '';
  const url = String((images[0] && images[0].url) || '').trim();
  return /^https:\/\/(?:[a-z0-9-]+\.)?(?:scdn\.co|spotifycdn\.com)\//i.test(url) ? url : '';
}

function createMusicHubManager(opts = {}) {
  const dataDir = opts.dataDir || os.tmpdir();
  const getWin = typeof opts.getWin === 'function' ? opts.getWin : () => null;
  const openExternal = typeof opts.openExternal === 'function' ? opts.openExternal : async () => {};
  const safeStorage = opts.safeStorage || null;
  const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (typeof fetch === 'function' ? fetch : null);
  const WebContentsViewCtor = opts.WebContentsView || null;
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const onChanged = typeof opts.onChanged === 'function' ? opts.onChanged : () => {};

  const configFile = path.join(dataDir, 'music-hub.json');
  const historyFile = path.join(dataDir, 'music-history.json');

  let history = { recent: [], favorites: [], playlists: [] };
  let lastHistKey = '';
  let store = {
    spotifyClientId: '',
    tokensEnc: '',
    tokensPlain: '',
    profile: null,
    ytLocalUrl: '',
    ytLocalProvider: 'auto'
  };
  let tokens = { accessToken: '', refreshToken: '', expiresAt: 0, ytLocalToken: '' };
  let ytView = null;
  let ytAttachedWin = null;
  let ytVisible = false;
  let authServer = null;
  let authTimeout = null;
  let authPending = false;

  function loadHistorySync() {
    try {
      const h = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
      if (h && typeof h === 'object') {
        if (Array.isArray(h.recent)) history.recent = h.recent.slice(0, 40);
        if (Array.isArray(h.favorites)) history.favorites = h.favorites.slice(0, 60);
        if (Array.isArray(h.playlists)) history.playlists = h.playlists.slice(0, 40);
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:music] history load failed:', e.message);
    }
  }
  loadHistorySync();

  async function persistHistoryAsync() {
    try {
      await fsp.mkdir(path.dirname(historyFile), { recursive: true });
      const tmp = `${historyFile}.tmp`;
      await fsp.writeFile(tmp, JSON.stringify(history, null, 2), 'utf8');
      await fsp.rename(tmp, historyFile);
    } catch (e) {
      log('[fork:music] history save failed:', e.message);
    }
  }

  function recordPlayback(pb) {
    if (!pb || !pb.videoId || !pb.title) return;
    const key = `${pb.videoId}|${pb.liked ? 1 : 0}|${pb.title}|${pb.album || ''}`;
    if (key === lastHistKey) return;
    lastHistKey = key;
    const entry = {
      videoId: String(pb.videoId),
      title: String(pb.title),
      artist: String(pb.artist || ''),
      album: String(pb.album || ''),
      cover: String(pb.cover || ''),
      durationMs: Number(pb.durationMs) || 0,
      playedAt: Date.now()
    };
    history.recent = [entry, ...history.recent.filter(x => x && x.videoId !== entry.videoId)].slice(0, 24);
    if (pb.liked === true) {
      history.favorites = [entry, ...history.favorites.filter(x => x && x.videoId !== entry.videoId)].slice(0, 40);
    }
    persistHistoryAsync();
  }

  function buildAlbumsList(queue = []) {
    const map = new Map();
    const feed = [...history.recent, ...history.favorites, ...(Array.isArray(queue) ? queue : [])];
    for (const item of feed) {
      if (!item || !item.videoId) continue;
      const albumName = String(item.album || '').trim() || String(item.artist || '').trim();
      if (!albumName) continue;
      const k = albumName.toLowerCase();
      if (!map.has(k)) {
        map.set(k, {
          title: albumName,
          artist: String(item.artist || ''),
          cover: String(item.cover || ''),
          videoId: String(item.videoId),
          count: 1
        });
      } else {
        const cur = map.get(k);
        cur.count += 1;
        if (!cur.cover && item.cover) cur.cover = String(item.cover);
      }
      if (map.size >= 10) break;
    }
    return [...map.values()];
  }

  async function ytLocalOverviewWrapped() {
    const ov = await ytLocal.getOverview();
    if (ov && ov.connected && ov.playback) recordPlayback(ov.playback);
    const queue = Array.isArray(ov && ov.queue) ? ov.queue : [];
    return {
      ...ov,
      recent: history.recent.slice(0, 24),
      favorites: history.favorites.slice(0, 40),
      albums: buildAlbumsList(queue),
      playlists: history.playlists.slice(0, 40)
    };
  }

  function topArtistsFromHistory() {
    const counts = new Map();
    for (const item of [...history.recent, ...history.favorites]) {
      const a = String((item && item.artist) || '').split(/[,&•]/)[0].trim();
      if (!a || /youtube music/i.test(a)) continue;
      counts.set(a, (counts.get(a) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 5);
  }

  async function ytLocalRecommendations({ mood = 'all' } = {}) {
    return ytLocal.getRecommendations({ mood, topArtists: topArtistsFromHistory() });
  }

  async function ytLocalSavePlaylist(raw = {}) {
    const parsed = parseYtPlaylistInput(raw.url || raw.playlistId);
    if (!parsed) throw new Error('Cole um link válido de playlist do YouTube Music (music.youtube.com/playlist?list=…).');
    const title = String(raw.title || '').trim().slice(0, 120) || `Playlist ${parsed.playlistId.slice(0, 10)}`;
    const author = String(raw.author || 'YouTube Music').trim().slice(0, 80);
    const cover = safeYtThumb(raw.cover);
    const videoId = String(raw.videoId || parsed.videoId || '').trim().slice(0, 20);
    const entry = {
      playlistId: parsed.playlistId,
      title,
      author,
      cover,
      videoId,
      savedAt: Date.now()
    };
    history.playlists = [entry, ...history.playlists.filter(x => x && x.playlistId !== entry.playlistId)].slice(0, 40);
    await persistHistoryAsync();
    return { ok: true, playlist: entry, playlists: history.playlists.slice(0, 40) };
  }

  async function ytLocalRemovePlaylist(playlistId) {
    const id = String(playlistId || '').trim();
    if (!id) return { ok: false, playlists: history.playlists.slice(0, 40) };
    history.playlists = history.playlists.filter(x => x && x.playlistId !== id);
    await persistHistoryAsync();
    return { ok: true, playlists: history.playlists.slice(0, 40) };
  }

  async function ytLocalPlayPlaylist(raw = {}) {
    return ytLocal.playPlaylist({
      playlistId: String(raw.playlistId || '').trim(),
      title: String(raw.title || '').trim(),
      videoId: String(raw.videoId || '').trim()
    });
  }

  async function getGuideMusicData({ pearInstalled = false } = {}) {
    const ov = await ytLocalOverviewWrapped();
    const queue = Array.isArray(ov.queue) ? ov.queue : [];
    return {
      connected: !!ov.connected,
      needsAuth: !!ov.needsAuth,
      provider: ov.provider || 'none',
      providerLabel: ov.providerLabel || '',
      pearInstalled: !!pearInstalled,
      playback: ov.playback || null,
      queue: queue.slice(0, 15),
      recent: history.recent.slice(0, 12),
      favorites: history.favorites.slice(0, 12),
      albums: buildAlbumsList(queue)
    };
  }

  function encryptJson(obj) {
    const raw = JSON.stringify(obj || {});
    try {
      if (safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable()) {
        return { enc: safeStorage.encryptString(raw).toString('base64'), plain: '' };
      }
    } catch (e) {
      log('[fork:music] safeStorage encrypt failed:', e.message);
    }
    return { enc: '', plain: raw };
  }

  function decryptJson(enc, plain) {
    try {
      if (enc && safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable()) {
        return JSON.parse(safeStorage.decryptString(Buffer.from(enc, 'base64')));
      }
    } catch (e) {
      log('[fork:music] safeStorage decrypt failed:', e.message);
    }
    try {
      if (plain) return JSON.parse(plain);
    } catch {}
    return null;
  }

  function loadSync() {
    try {
      const parsed = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        store.spotifyClientId = String(parsed.spotifyClientId || '').trim().slice(0, 80);
        store.tokensEnc = String(parsed.tokensEnc || '');
        store.tokensPlain = String(parsed.tokensPlain || '');
        store.profile = parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : null;
        store.ytLocalUrl = normalizeLocalApiUrl(parsed.ytLocalUrl, '');
        store.ytLocalProvider = ['auto', 'pear', 'ytmd'].includes(parsed.ytLocalProvider) ? parsed.ytLocalProvider : 'auto';
        const dec = decryptJson(store.tokensEnc, store.tokensPlain);
        if (dec && typeof dec === 'object') {
          tokens = {
            accessToken: String(dec.accessToken || ''),
            refreshToken: String(dec.refreshToken || ''),
            expiresAt: Number(dec.expiresAt) || 0,
            ytLocalToken: String(dec.ytLocalToken || '')
          };
        }
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:music] load failed:', e.message);
    }
  }
  loadSync();

  async function persistAsync() {
    const enc = encryptJson(tokens);
    store.tokensEnc = enc.enc;
    store.tokensPlain = enc.plain;
    await fsp.mkdir(path.dirname(configFile), { recursive: true });
    const tmp = configFile + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
    await fsp.rename(tmp, configFile);
  }

  function getPublicState() {
    return {
      ytMusic: {
        running: !!(ytView && ytView.webContents && !ytView.webContents.isDestroyed()),
        visible: !!ytVisible,
        localUrl: store.ytLocalUrl || '',
        localProvider: store.ytLocalProvider || 'auto',
        hasLocalToken: !!tokens.ytLocalToken,
        defaultPearUrl: DEFAULT_PEAR_URL,
        defaultYtmdUrl: DEFAULT_YTMD_URL
      },
      spotify: {
        hasClientId: !!store.spotifyClientId,
        clientId: store.spotifyClientId,
        connected: !!(tokens.accessToken || tokens.refreshToken),
        authPending: !!authPending,
        redirectUri: SPOTIFY_REDIRECT_URI,
        profile: store.profile || null
      }
    };
  }

  const ytLocal = createYtMusicLocalClient({
    fetchFn,
    getConfig: () => ({
      ytLocalUrl: store.ytLocalUrl,
      ytLocalProvider: store.ytLocalProvider,
      ytLocalToken: tokens.ytLocalToken
    }),
    saveConfig: async patch => {
      if (patch && typeof patch === 'object') {
        if ('ytLocalUrl' in patch) store.ytLocalUrl = normalizeLocalApiUrl(patch.ytLocalUrl, '');
        if ('ytLocalProvider' in patch && ['auto', 'pear', 'ytmd'].includes(patch.ytLocalProvider)) {
          store.ytLocalProvider = patch.ytLocalProvider;
        }
        if ('ytLocalToken' in patch) tokens.ytLocalToken = String(patch.ytLocalToken || '').slice(0, 512);
        await persistAsync();
        emitChanged();
      }
    },
    log
  });

  async function setYtLocalConfig({ url, provider, clearToken } = {}) {
    if (url !== undefined) {
      const s = String(url || '').trim();
      if (s && !normalizeLocalApiUrl(s, '')) {
        throw new Error('Use apenas endereço local http://127.0.0.1:<porta> ou http://localhost:<porta>.');
      }
      store.ytLocalUrl = normalizeLocalApiUrl(s, '');
    }
    if (provider !== undefined && ['auto', 'pear', 'ytmd'].includes(String(provider))) {
      store.ytLocalProvider = String(provider);
    }
    if (clearToken) tokens.ytLocalToken = '';
    await persistAsync();
    emitChanged();
    return { ok: true, state: getPublicState() };
  }

  async function openYtClientSite(kind) {
    const u = YT_CLIENT_DOWNLOAD_URLS[String(kind || '').toLowerCase()];
    if (!u) throw new Error('Cliente desconhecido.');
    await openExternal(u);
    return { ok: true };
  }

  function emitChanged() {
    try { onChanged(getPublicState()); } catch (e) { log('[fork:music] onChanged failed:', e.message); }
  }

  // ==================== YOUTUBE MUSIC (WebContentsView) ====================

  function getViewCtor() {
    if (WebContentsViewCtor) return WebContentsViewCtor;
    try { return require('electron').WebContentsView || null; } catch { return null; }
  }

  function ensureYtView() {
    if (ytView && ytView.webContents && !ytView.webContents.isDestroyed()) return ytView;
    const Ctor = getViewCtor();
    if (!Ctor) throw new Error('WebContentsView indisponível neste ambiente.');
    ytView = new Ctor({
      webPreferences: {
        partition: 'persist:orbitals-ytmusic',
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    });
    const wc = ytView.webContents;
    try { wc.setUserAgent(CHROME_UA); } catch {}
    wc.setWindowOpenHandler(({ url }) => {
      if (isAllowedYtUrl(url)) {
        wc.loadURL(url).catch(e => log('[fork:music] yt loadURL failed:', e.message));
      }
      return { action: 'deny' };
    });
    wc.on('will-navigate', (ev, url) => {
      if (!isAllowedYtUrl(url)) {
        ev.preventDefault();
        log('[fork:music] blocked navigation outside YT Music:', url);
      }
    });
    wc.loadURL(YT_MUSIC_HOME).catch(e => log('[fork:music] yt initial load failed:', e.message));
    return ytView;
  }

  function ytShow(bounds) {
    const win = getWin();
    if (!win || !win.contentView) return { ok: false, error: 'Janela principal indisponível.' };
    const view = ensureYtView();
    if (ytAttachedWin !== win) {
      try {
        if (ytAttachedWin && ytAttachedWin.contentView) ytAttachedWin.contentView.removeChildView(view);
      } catch {}
      win.contentView.addChildView(view);
      ytAttachedWin = win;
    }
    const b = sanitizeBounds(bounds);
    view.setBounds(b);
    if (typeof view.setVisible === 'function') view.setVisible(true);
    ytVisible = true;
    emitChanged();
    return { ok: true, state: getPublicState() };
  }

  function ytBounds(bounds) {
    if (!ytView || !ytVisible) return { ok: true };
    ytView.setBounds(sanitizeBounds(bounds));
    return { ok: true };
  }

  function ytHide() {
    if (ytView && ytView.webContents && !ytView.webContents.isDestroyed()) {
      try {
        if (typeof ytView.setVisible === 'function') ytView.setVisible(false);
        ytView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      } catch (e) {
        log('[fork:music] ytHide failed:', e.message);
      }
    }
    ytVisible = false;
    emitChanged();
    return { ok: true, state: getPublicState() };
  }

  function ytNav(action) {
    if (!ytView || !ytView.webContents || ytView.webContents.isDestroyed()) return { ok: false };
    const wc = ytView.webContents;
    if (action === 'back' && wc.navigationHistory && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (action === 'back' && wc.canGoBack && wc.canGoBack()) wc.goBack();
    else if (action === 'reload') wc.reload();
    else if (action === 'home') wc.loadURL(YT_MUSIC_HOME).catch(e => log('[fork:music] yt home failed:', e.message));
    return { ok: true };
  }

  function ytDestroy() {
    if (ytView) {
      try {
        if (ytAttachedWin && ytAttachedWin.contentView) ytAttachedWin.contentView.removeChildView(ytView);
      } catch {}
      try {
        if (ytView.webContents && !ytView.webContents.isDestroyed()) ytView.webContents.close();
      } catch {}
    }
    ytView = null;
    ytAttachedWin = null;
    ytVisible = false;
    emitChanged();
    return { ok: true, state: getPublicState() };
  }

  // ==================== SPOTIFY (OAuth2 PKCE + Web API) ====================

  function stopAuthServer() {
    clearTimeout(authTimeout);
    authTimeout = null;
    authPending = false;
    if (authServer) {
      try { authServer.close(); } catch {}
      authServer = null;
    }
  }

  async function setSpotifyConfig({ clientId } = {}) {
    store.spotifyClientId = String(clientId || '').trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 64);
    await persistAsync();
    emitChanged();
    return getPublicState();
  }

  async function exchangeToken(params) {
    if (!fetchFn) throw new Error('Cliente HTTP indisponível.');
    const body = new URLSearchParams(params);
    const res = await fetchFn('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Spotify token HTTP ${res.status}: ${txt.slice(0, 120)}`);
    }
    return res.json();
  }

  async function ensureSpotifyToken() {
    if (!tokens.accessToken && !tokens.refreshToken) {
      throw new Error('Spotify não conectado.');
    }
    if (tokens.accessToken && Date.now() < tokens.expiresAt - 60000) {
      return tokens.accessToken;
    }
    if (!tokens.refreshToken || !store.spotifyClientId) {
      throw new Error('Sessão do Spotify expirada. Conecte novamente.');
    }
    const data = await exchangeToken({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
      client_id: store.spotifyClientId
    });
    tokens.accessToken = String(data.access_token || '');
    if (data.refresh_token) tokens.refreshToken = String(data.refresh_token);
    tokens.expiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    await persistAsync();
    return tokens.accessToken;
  }

  async function spotifyApi(endpoint, { method = 'GET', body = null } = {}) {
    const token = await ensureSpotifyToken();
    const init = {
      method,
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000)
    };
    if (body != null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetchFn(`https://api.spotify.com/v1${endpoint}`, init);
    if (res.status === 204) return null;
    if (res.status === 401) {
      tokens.expiresAt = 0;
      const retryTok = await ensureSpotifyToken();
      init.headers.Authorization = `Bearer ${retryTok}`;
      const r2 = await fetchFn(`https://api.spotify.com/v1${endpoint}`, init);
      if (r2.status === 204) return null;
      if (!r2.ok) throw new Error(`Spotify API HTTP ${r2.status}`);
      return r2.json().catch(() => null);
    }
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const msg = (errJson && errJson.error && errJson.error.message) || `Spotify API HTTP ${res.status}`;
      throw new Error(msg);
    }
    return res.json().catch(() => null);
  }

  async function spotifyConnect() {
    if (!store.spotifyClientId) {
      throw new Error('Informe seu Spotify Client ID antes de conectar.');
    }
    stopAuthServer();
    const verifier = base64Url(crypto.randomBytes(48));
    const challenge = pkceChallenge(verifier);
    const stateTok = base64Url(crypto.randomBytes(16));

    await new Promise((resolve, reject) => {
      authServer = http.createServer(async (req, res) => {
        try {
          const u = new URL(req.url || '/', `http://127.0.0.1:${SPOTIFY_CALLBACK_PORT}`);
          if (u.pathname !== '/callback') {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          const code = u.searchParams.get('code') || '';
          const st = u.searchParams.get('state') || '';
          const err = u.searchParams.get('error') || '';
          if (err || !code || st !== stateTok) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<html><body style="background:#0d0e11;color:#f3efe8;font-family:sans-serif;padding:32px"><h2>Autorização cancelada ou inválida</h2><p>Você pode fechar esta aba e tentar novamente no Orbitals Game.</p></body></html>');
            stopAuthServer();
            emitChanged();
            return;
          }
          const tok = await exchangeToken({
            grant_type: 'authorization_code',
            code,
            redirect_uri: SPOTIFY_REDIRECT_URI,
            client_id: store.spotifyClientId,
            code_verifier: verifier
          });
          tokens = {
            accessToken: String(tok.access_token || ''),
            refreshToken: String(tok.refresh_token || ''),
            expiresAt: Date.now() + (Number(tok.expires_in) || 3600) * 1000
          };
          try {
            const me = await spotifyApi('/me');
            if (me) {
              store.profile = {
                id: String(me.id || ''),
                name: String(me.display_name || me.id || 'Spotify'),
                product: String(me.product || ''),
                avatar: safeSpotifyImg(me.images)
              };
            }
          } catch (e) {
            log('[fork:music] spotify /me failed:', e.message);
          }
          await persistAsync();
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body style="background:#0d0e11;color:#f3efe8;font-family:sans-serif;padding:32px"><h2>Spotify conectado ao Orbitals Game</h2><p>Você já pode fechar esta aba e voltar ao aplicativo.</p></body></html>');
          stopAuthServer();
          emitChanged();
        } catch (e) {
          log('[fork:music] callback error:', e.message);
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Erro ao concluir login do Spotify.');
          stopAuthServer();
          emitChanged();
        }
      });
      authServer.on('error', reject);
      authServer.listen(SPOTIFY_CALLBACK_PORT, '127.0.0.1', resolve);
    });

    authPending = true;
    authTimeout = setTimeout(() => {
      stopAuthServer();
      emitChanged();
    }, 180000);
    if (authTimeout.unref) authTimeout.unref();

    const authUrl = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
      response_type: 'code',
      client_id: store.spotifyClientId,
      scope: SPOTIFY_SCOPES,
      redirect_uri: SPOTIFY_REDIRECT_URI,
      state: stateTok,
      code_challenge_method: 'S256',
      code_challenge: challenge
    }).toString();

    await openExternal(authUrl);
    emitChanged();
    return { ok: true, state: getPublicState() };
  }

  async function spotifyDisconnect() {
    stopAuthServer();
    tokens = { accessToken: '', refreshToken: '', expiresAt: 0 };
    store.profile = null;
    await persistAsync();
    emitChanged();
    return getPublicState();
  }

  async function spotifyOverview() {
    if (!tokens.accessToken && !tokens.refreshToken) {
      return { connected: false, playback: null, devices: [], playlists: [], savedTracks: [], profile: null };
    }
    const [player, devRes, plRes, trRes] = await Promise.all([
      spotifyApi('/me/player').catch(() => null),
      spotifyApi('/me/player/devices').catch(() => ({ devices: [] })),
      spotifyApi('/me/playlists?limit=24').catch(() => ({ items: [] })),
      spotifyApi('/me/tracks?limit=20').catch(() => ({ items: [] }))
    ]);

    const item = player && player.item;
    const playback = player && item ? {
      playing: !!player.is_playing,
      progressMs: Number(player.progress_ms) || 0,
      durationMs: Number(item.duration_ms) || 0,
      title: String(item.name || ''),
      artist: Array.isArray(item.artists) ? item.artists.map(a => a.name).join(', ') : '',
      album: (item.album && item.album.name) || '',
      cover: safeSpotifyImg(item.album && item.album.images),
      uri: String(item.uri || ''),
      deviceName: (player.device && player.device.name) || '',
      deviceId: (player.device && player.device.id) || '',
      volumePct: player.device && typeof player.device.volume_percent === 'number' ? player.device.volume_percent : null
    } : null;

    const devices = ((devRes && devRes.devices) || []).map(d => ({
      id: String(d.id || ''),
      name: String(d.name || 'Dispositivo'),
      type: String(d.type || ''),
      active: !!d.is_active,
      volumePct: typeof d.volume_percent === 'number' ? d.volume_percent : null
    }));

    const playlists = ((plRes && plRes.items) || []).filter(Boolean).map(p => ({
      id: String(p.id || ''),
      name: String(p.name || 'Playlist'),
      uri: String(p.uri || ''),
      tracksTotal: Number(p.tracks && p.tracks.total) || 0,
      cover: safeSpotifyImg(p.images)
    }));

    const savedTracks = ((trRes && trRes.items) || []).map(x => x && x.track).filter(Boolean).map(t => ({
      id: String(t.id || ''),
      title: String(t.name || ''),
      artist: Array.isArray(t.artists) ? t.artists.map(a => a.name).join(', ') : '',
      uri: String(t.uri || ''),
      cover: safeSpotifyImg(t.album && t.album.images)
    }));

    return {
      connected: true,
      profile: store.profile,
      playback,
      devices,
      playlists,
      savedTracks
    };
  }

  async function spotifySearch(query) {
    const q = String(query || '').trim().slice(0, 120);
    if (!q) return { tracks: [], playlists: [] };
    const r = await spotifyApi(`/search?type=track,playlist&limit=10&q=${encodeURIComponent(q)}`);
    const tracks = ((r && r.tracks && r.tracks.items) || []).filter(Boolean).map(t => ({
      id: String(t.id || ''),
      title: String(t.name || ''),
      artist: Array.isArray(t.artists) ? t.artists.map(a => a.name).join(', ') : '',
      uri: String(t.uri || ''),
      cover: safeSpotifyImg(t.album && t.album.images)
    }));
    const playlists = ((r && r.playlists && r.playlists.items) || []).filter(Boolean).map(p => ({
      id: String(p.id || ''),
      name: String(p.name || ''),
      uri: String(p.uri || ''),
      tracksTotal: Number(p.tracks && p.tracks.total) || 0,
      cover: safeSpotifyImg(p.images)
    }));
    return { tracks, playlists };
  }

  async function spotifyPlay({ uri, contextUri, deviceId } = {}) {
    const body = {};
    if (contextUri) {
      if (!SPOTIFY_URI_RE.test(String(contextUri))) throw new Error('URI de contexto Spotify inválida.');
      body.context_uri = String(contextUri);
    } else if (uri) {
      if (!SPOTIFY_URI_RE.test(String(uri))) throw new Error('URI de faixa Spotify inválida.');
      body.uris = [String(uri)];
    }
    const q = deviceId ? `?device_id=${encodeURIComponent(String(deviceId).slice(0, 80))}` : '';
    await spotifyApi(`/me/player/play${q}`, { method: 'PUT', body: Object.keys(body).length ? body : undefined });
    return { ok: true };
  }

  async function spotifyControl({ action, deviceId, volume } = {}) {
    const act = String(action || '').trim();
    if (!SPOTIFY_ACTIONS.has(act)) throw new Error('Ação Spotify inválida.');
    const q = deviceId ? `?device_id=${encodeURIComponent(String(deviceId).slice(0, 80))}` : '';
    if (act === 'play') await spotifyApi(`/me/player/play${q}`, { method: 'PUT' });
    else if (act === 'pause') await spotifyApi(`/me/player/pause${q}`, { method: 'PUT' });
    else if (act === 'next') await spotifyApi(`/me/player/next${q}`, { method: 'POST' });
    else if (act === 'previous') await spotifyApi(`/me/player/previous${q}`, { method: 'POST' });
    else if (act === 'transfer') {
      if (!deviceId) throw new Error('Selecione um dispositivo.');
      await spotifyApi('/me/player', { method: 'PUT', body: { device_ids: [String(deviceId).slice(0, 80)], play: true } });
    } else if (act === 'volume') {
      const pct = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
      await spotifyApi(`/me/player/volume?volume_percent=${pct}${deviceId ? `&device_id=${encodeURIComponent(String(deviceId).slice(0, 80))}` : ''}`, { method: 'PUT' });
    }
    return { ok: true };
  }

  function dispose() {
    stopAuthServer();
    ytDestroy();
  }

  return {
    getState: getPublicState,
    ytShow,
    ytBounds,
    ytHide,
    ytNav,
    ytDestroy,
    ytLocalOverview: ytLocalOverviewWrapped,
    getGuideMusicData,
    ytLocalPair: () => ytLocal.pair(),
    ytLocalSearch: q => ytLocal.search(q),
    ytLocalRecommendations,
    ytLocalSavePlaylist,
    ytLocalRemovePlaylist,
    ytLocalPlayPlaylist,
    ytLocalControl: o => ytLocal.control(o),
    ytLocalPlayIndex: idx => ytLocal.playQueueIndex(idx),
    ytLocalPlayVideo: vid => ytLocal.playVideo(vid),
    setYtLocalConfig,
    openYtClientSite,
    setSpotifyConfig,
    spotifyConnect,
    spotifyDisconnect,
    spotifyOverview,
    spotifySearch,
    spotifyPlay,
    spotifyControl,
    dispose
  };
}

module.exports = {
  createMusicHubManager,
  isAllowedYtUrl,
  pkceChallenge,
  sanitizeBounds,
  SPOTIFY_REDIRECT_URI,
  SPOTIFY_URI_RE
};
