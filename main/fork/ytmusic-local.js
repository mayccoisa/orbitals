'use strict';
// [FORK] Cliente local nativo para YouTube Music Desktop (Pear / th-ch/youtube-music e YTMDesktop v2).
// Conecta exclusivamente em 127.0.0.1 / localhost — zero iframe, zero login Google dentro do Orbitals.

const DEFAULT_PEAR_URL = 'http://127.0.0.1:26538';
const DEFAULT_YTMD_URL = 'http://127.0.0.1:9863';
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;
const PLAYLIST_ID_RE = /^(?:PL|RDCLAK|OLAK|UU|LL|LM|FL)[A-Za-z0-9_-]{6,80}$/;
const ALLOWED_CONTROLS = new Set(['play', 'pause', 'toggle', 'next', 'previous', 'like', 'shuffle', 'repeat', 'volume']);

const MOOD_QUERIES = {
  all: '',
  gaming: 'gaming mix synthwave soundtrack',
  focus: 'lofi hip hop focus beats',
  energy: 'electronic rock workout energy',
  soundtrack: 'video game ost orchestral',
  chill: 'chillwave ambient relax'
};

function parseYtPlaylistInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (PLAYLIST_ID_RE.test(s)) return { playlistId: s };
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase();
    if (h !== 'music.youtube.com' && h !== 'www.youtube.com' && h !== 'youtube.com') return null;
    const list = String(u.searchParams.get('list') || '').trim();
    const v = String(u.searchParams.get('v') || '').trim();
    if (!PLAYLIST_ID_RE.test(list)) return null;
    return { playlistId: list, videoId: VIDEO_ID_RE.test(v) ? v : '' };
  } catch {
    return null;
  }
}

function isSafeLocalApiUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (h !== '127.0.0.1' && h !== 'localhost') return false;
    const port = Number(u.port || 80);
    return port >= 1024 && port <= 65535;
  } catch {
    return false;
  }
}

function normalizeLocalApiUrl(raw, fallback = '') {
  const s = String(raw || '').trim().replace(/\/+$/, '');
  if (!s) return fallback;
  return isSafeLocalApiUrl(s) ? s : fallback;
}

function safeYtThumb(raw) {
  if (!raw) return '';
  let url = '';
  if (typeof raw === 'string') url = raw.trim();
  else if (Array.isArray(raw) && raw.length) {
    const best = raw[raw.length - 1] || raw[0];
    url = String((best && best.url) || '').trim();
  } else if (raw && typeof raw === 'object' && raw.url) {
    url = String(raw.url).trim();
  }
  if (!url) return '';
  if (url.startsWith('//')) url = 'https:' + url;
  return /^https:\/\/(?:[a-z0-9-]+\.)?(?:googleusercontent\.com|ytimg\.com|ggpht\.com|youtube\.com)\//i.test(url) ? url : '';
}

function normalizePearSong(song) {
  if (!song || typeof song !== 'object' || (!song.title && !song.videoId)) return null;
  const durSec = Number(song.songDuration) || 0;
  const elSec = Number(song.elapsedSeconds) || 0;
  return {
    videoId: String(song.videoId || ''),
    title: String(song.title || 'Sem título'),
    artist: String(song.artist || ''),
    album: String(song.album || ''),
    cover: safeYtThumb(song.imageSrc || song.thumbnails),
    playing: song.isPaused === false,
    progressMs: Math.max(0, Math.round(elSec * 1000)),
    durationMs: Math.max(0, Math.round(durSec * 1000)),
    liked: song.likeStatus === 'LIKE' || song.isLiked === true
  };
}

function extractText(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (Array.isArray(val.runs)) return val.runs.map(r => r && r.text ? r.text : '').join('');
  if (typeof val.text === 'string') return val.text;
  return '';
}

function normalizePearQueue(raw) {
  const items = Array.isArray(raw && raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
  const out = [];
  items.forEach((entry, idx) => {
    const r = (entry && (entry.playlistPanelVideoRenderer || entry.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer)) || entry;
    if (!r || typeof r !== 'object') return;
    const videoId = String(r.videoId || '');
    const title = extractText(r.title) || String(r.name || '');
    if (!title && !videoId) return;
    const artist = extractText(r.shortBylineText) || extractText(r.longBylineText) || String(r.author || r.artist || '');
    const duration = extractText(r.lengthText) || String(r.duration || '');
    const thumbs = (r.thumbnail && r.thumbnail.thumbnails) || r.thumbnails || r.imageSrc;
    out.push({
      index: idx,
      videoId,
      title,
      artist,
      duration,
      cover: safeYtThumb(thumbs),
      selected: !!r.selected
    });
  });
  return out;
}

function normalizePearSearchRich(raw) {
  const tracks = [];
  const playlists = [];
  const seenTracks = new Set();
  const seenPl = new Set();

  function addPl(playlistId, title, author, cover, videoId = '') {
    const cleanId = String(playlistId || '').replace(/^VL/, '').trim();
    if (!cleanId || !PLAYLIST_ID_RE.test(cleanId) || seenPl.has(cleanId) || !title) return;
    seenPl.add(cleanId);
    playlists.push({
      playlistId: cleanId,
      title: String(title).trim().slice(0, 120),
      author: String(author || 'YouTube Music').trim().slice(0, 80),
      cover: safeYtThumb(cover),
      videoId: VIDEO_ID_RE.test(String(videoId || '')) ? String(videoId) : ''
    });
  }

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    const r = node.musicResponsiveListItemRenderer;
    if (r && typeof r === 'object') {
      const watchEp = r.overlay && r.overlay.musicItemThumbnailOverlayRenderer && r.overlay.musicItemThumbnailOverlayRenderer.content &&
        r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer &&
        r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint &&
        (r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint ||
         r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchPlaylistEndpoint);
      const navBrowse = r.navigationEndpoint && r.navigationEndpoint.browseEndpoint && r.navigationEndpoint.browseEndpoint.browseId;
      const videoId = (r.playlistItemData && r.playlistItemData.videoId) || (watchEp && watchEp.videoId) || '';
      const plId = (watchEp && watchEp.playlistId) || (navBrowse && /^VL/.test(navBrowse) ? navBrowse : '') || '';
      const cols = Array.isArray(r.flexColumns) ? r.flexColumns : [];
      const title = extractText(cols[0] && cols[0].musicResponsiveListItemFlexColumnRenderer && cols[0].musicResponsiveListItemFlexColumnRenderer.text);
      const sub = extractText(cols[1] && cols[1].musicResponsiveListItemFlexColumnRenderer && cols[1].musicResponsiveListItemFlexColumnRenderer.text);
      const thumbs = r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;

      if (plId && !videoId && playlists.length < 16) {
        addPl(plId, title, sub.replace(/^Playlist\s*•\s*/i, ''), thumbs);
      } else if (videoId && VIDEO_ID_RE.test(videoId) && !seenTracks.has(videoId) && tracks.length < 24) {
        seenTracks.add(videoId);
        if (title) {
          tracks.push({
            videoId,
            title,
            artist: sub.replace(/\s*•\s*\d+:\d+.*$/, '').trim(),
            cover: safeYtThumb(thumbs)
          });
        }
      }
      return;
    }

    const two = node.musicTwoRowItemRenderer;
    if (two && typeof two === 'object' && playlists.length < 16) {
      const nav = two.navigationEndpoint || {};
      const browseId = nav.browseEndpoint && nav.browseEndpoint.browseId;
      const watchPl = nav.watchPlaylistEndpoint && nav.watchPlaylistEndpoint.playlistId;
      const title = extractText(two.title);
      const sub = extractText(two.subtitle);
      const thumbs = two.thumbnailRenderer && two.thumbnailRenderer.musicThumbnailRenderer && two.thumbnailRenderer.musicThumbnailRenderer.thumbnail && two.thumbnailRenderer.musicThumbnailRenderer.thumbnail.thumbnails;
      if (watchPl || (browseId && /^VL/.test(browseId))) {
        addPl(watchPl || browseId, title, sub, thumbs);
      }
      return;
    }

    for (const k of Object.keys(node)) {
      if (tracks.length >= 24 && playlists.length >= 16) return;
      walk(node[k]);
    }
  }
  walk(raw);
  return { tracks, playlists };
}

function normalizePearSearch(raw) {
  return normalizePearSearchRich(raw).tracks;
}

function normalizeYtmdState(raw) {
  if (!raw || typeof raw !== 'object') return { playback: null, queue: [] };
  const pl = raw.player || {};
  const v = raw.video || null;
  const playback = v && (v.title || v.id) ? {
    videoId: String(v.id || ''),
    title: String(v.title || 'Sem título'),
    artist: String(v.author || ''),
    album: String(v.album || ''),
    cover: safeYtThumb(v.thumbnails),
    playing: pl.trackState === 1,
    progressMs: Math.max(0, Math.round((Number(pl.videoProgress) || 0) * 1000)),
    durationMs: Math.max(0, Math.round((Number(v.durationSeconds) || 0) * 1000)),
    liked: v.likeStatus === 2
  } : null;

  const qRaw = (pl.queue && Array.isArray(pl.queue.items)) ? pl.queue.items : [];
  const selIdx = Number(pl.queue && pl.queue.selectedItemIndex);
  const queue = qRaw.map((item, idx) => ({
    index: idx,
    videoId: String(item.videoId || ''),
    title: String(item.title || ''),
    artist: String(item.author || ''),
    duration: String(item.duration || ''),
    cover: safeYtThumb(item.thumbnails),
    selected: idx === selIdx || !!item.selected
  })).filter(x => x.title || x.videoId);

  return { playback, queue };
}

function createYtMusicLocalClient({ fetchFn, getConfig, saveConfig, log = () => {} }) {
  const doFetch = async (url, { method = 'GET', headers = {}, body, timeoutMs = 2800 } = {}) => {
    if (!fetchFn) throw new Error('fetch indisponível.');
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetchFn(url, {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...headers
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl ? ctrl.signal : undefined
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch {}
      return { ok: res.ok, status: res.status, json, text };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  function getUrls() {
    const cfg = (typeof getConfig === 'function' ? getConfig() : {}) || {};
    const custom = normalizeLocalApiUrl(cfg.ytLocalUrl, '');
    const token = String(cfg.ytLocalToken || '');
    const provider = String(cfg.ytLocalProvider || 'auto');
    return { custom, token, provider };
  }

  async function probeProvider() {
    const { custom, token, provider } = getUrls();
    const candidates = [];
    if (custom) {
      if (provider === 'ytmd') candidates.push({ kind: 'ytmd', baseUrl: custom });
      else if (provider === 'pear') candidates.push({ kind: 'pear', baseUrl: custom });
      else {
        candidates.push({ kind: 'pear', baseUrl: custom });
        candidates.push({ kind: 'ytmd', baseUrl: custom });
      }
    } else {
      candidates.push({ kind: 'pear', baseUrl: DEFAULT_PEAR_URL });
      candidates.push({ kind: 'ytmd', baseUrl: DEFAULT_YTMD_URL });
    }

    for (const c of candidates) {
      if (c.kind === 'pear') {
        try {
          const authHdr = token ? { Authorization: `Bearer ${token}` } : {};
          const r = await doFetch(`${c.baseUrl}/api/v1/song`, { headers: authHdr, timeoutMs: 1400 });
          if (r.status === 200 || r.status === 204) {
            return { connected: true, provider: 'pear', providerLabel: 'Pear Desktop (YouTube Music)', baseUrl: c.baseUrl, needsAuth: false, songRaw: r.json };
          }
          if (r.status === 401 || r.status === 403) {
            return { connected: false, provider: 'pear', providerLabel: 'Pear Desktop (YouTube Music)', baseUrl: c.baseUrl, needsAuth: true };
          }
        } catch {}
      } else if (c.kind === 'ytmd') {
        try {
          const r = await doFetch(`${c.baseUrl}/metadata`, { timeoutMs: 1400 });
          if (r.ok && r.json) {
            if (!token) {
              return { connected: false, provider: 'ytmd', providerLabel: 'YTMDesktop', baseUrl: c.baseUrl, needsAuth: true };
            }
            const st = await doFetch(`${c.baseUrl}/api/v1/state`, { headers: { Authorization: token }, timeoutMs: 1600 });
            if (st.ok && st.json) {
              return { connected: true, provider: 'ytmd', providerLabel: 'YTMDesktop', baseUrl: c.baseUrl, needsAuth: false, stateRaw: st.json };
            }
            if (st.status === 401 || st.status === 403) {
              return { connected: false, provider: 'ytmd', providerLabel: 'YTMDesktop', baseUrl: c.baseUrl, needsAuth: true };
            }
          }
        } catch {}
      }
    }

    return {
      connected: false,
      provider: 'none',
      providerLabel: '',
      baseUrl: custom || DEFAULT_PEAR_URL,
      needsAuth: false
    };
  }

  async function pair() {
    const p = await probeProvider();
    if (!p.needsAuth) return { ok: p.connected, provider: p.provider, connected: p.connected };

    if (p.provider === 'pear') {
      const r = await doFetch(`${p.baseUrl}/auth/orbitals-game`, { method: 'POST', timeoutMs: 6000 });
      if (r.ok && r.json && r.json.accessToken) {
        if (typeof saveConfig === 'function') {
          await saveConfig({ ytLocalUrl: p.baseUrl, ytLocalProvider: 'pear', ytLocalToken: String(r.json.accessToken) });
        }
        return { ok: true, connected: true, provider: 'pear' };
      }
      throw new Error('Autorize o Orbitals na janela do Pear Desktop e tente novamente.');
    }

    if (p.provider === 'ytmd') {
      const req = await doFetch(`${p.baseUrl}/api/v1/auth/requestcode`, {
        method: 'POST',
        body: { appId: 'orbitals-game', appName: 'Orbitals Game', appVersion: '1.8.6' },
        timeoutMs: 5000
      });
      if (!req.ok || !req.json || !req.json.code) {
        throw new Error('Ative "Allow browser communication" / "Enable companion authorization" no YTMDesktop.');
      }
      const code = String(req.json.code);
      const auth = await doFetch(`${p.baseUrl}/api/v1/auth/request`, {
        method: 'POST',
        body: { appId: 'orbitals-game', code },
        timeoutMs: 30000
      });
      if (auth.ok && auth.json && auth.json.token) {
        if (typeof saveConfig === 'function') {
          await saveConfig({ ytLocalUrl: p.baseUrl, ytLocalProvider: 'ytmd', ytLocalToken: String(auth.json.token) });
        }
        return { ok: true, connected: true, provider: 'ytmd', code };
      }
      throw new Error(`Código ${code} não autorizado no YTMDesktop.`);
    }

    return { ok: false, connected: false, provider: 'none' };
  }

  async function getOverview() {
    const p = await probeProvider();
    if (!p.connected) {
      return {
        connected: false,
        provider: p.provider,
        providerLabel: p.providerLabel,
        baseUrl: p.baseUrl,
        needsAuth: !!p.needsAuth,
        canSearch: false,
        playback: null,
        queue: []
      };
    }

    const { token } = getUrls();
    if (p.provider === 'pear') {
      const authHdr = token ? { Authorization: `Bearer ${token}` } : {};
      let queue = [];
      try {
        const qr = await doFetch(`${p.baseUrl}/api/v1/queue`, { headers: authHdr, timeoutMs: 2200 });
        if (qr.ok && qr.json) queue = normalizePearQueue(qr.json);
      } catch (e) { log('[fork:ytm-local] pear queue failed:', e.message); }
      return {
        connected: true,
        provider: 'pear',
        providerLabel: p.providerLabel,
        baseUrl: p.baseUrl,
        needsAuth: false,
        canSearch: true,
        playback: normalizePearSong(p.songRaw),
        queue
      };
    }

    // YTMDesktop
    const norm = normalizeYtmdState(p.stateRaw);
    return {
      connected: true,
      provider: 'ytmd',
      providerLabel: p.providerLabel,
      baseUrl: p.baseUrl,
      needsAuth: false,
      canSearch: false,
      playback: norm.playback,
      queue: norm.queue
    };
  }

  async function search(query) {
    const q = String(query || '').trim().slice(0, 120);
    if (!q) return { tracks: [] };
    const p = await probeProvider();
    if (!p.connected) throw new Error('Cliente desktop do YouTube Music não conectado.');
    if (p.provider !== 'pear') {
      throw new Error('Busca direta está disponível no Pear Desktop (YouTube Music).');
    }
    const { token } = getUrls();
    const authHdr = token ? { Authorization: `Bearer ${token}` } : {};
    let r;
    try {
      r = await doFetch(`${p.baseUrl}/api/v1/search`, {
        method: 'POST',
        headers: authHdr,
        body: { query: q },
        timeoutMs: 15000
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('A busca no YouTube Music demorou demais. Tente novamente.');
      }
      throw err;
    }
    if (!r.ok) throw new Error(`Busca falhou (${r.status}).`);
    return normalizePearSearchRich(r.json);
  }

  const recCache = new Map();
  async function getRecommendations({ mood = 'all', topArtists = [] } = {}) {
    const m = Object.prototype.hasOwnProperty.call(MOOD_QUERIES, mood) ? mood : 'all';
    const seedArtist = Array.isArray(topArtists) && topArtists.length ? String(topArtists[0] || '').trim().slice(0, 60) : '';
    const query = MOOD_QUERIES[m] || (seedArtist ? `${seedArtist} mix` : 'gaming mix soundtrack');
    const cacheKey = `${m}|${query.toLowerCase()}`;
    const hit = recCache.get(cacheKey);
    if (hit && Date.now() - hit.at < 600000) return hit.data;

    try {
      const res = await search(query);
      const data = {
        mood: m,
        query,
        tracks: (res.tracks || []).slice(0, 12),
        playlists: (res.playlists || []).slice(0, 8)
      };
      recCache.set(cacheKey, { at: Date.now(), data });
      return data;
    } catch (e) {
      log('[fork:ytm-local] recommendations failed:', e.message);
      return { mood: m, query, tracks: [], playlists: [] };
    }
  }

  async function playPlaylist({ playlistId = '', title = '', videoId = '' } = {}) {
    if (videoId && VIDEO_ID_RE.test(String(videoId))) {
      return playVideo(String(videoId));
    }
    const q = String(title || '').trim() || String(playlistId || '').trim();
    if (!q) throw new Error('Playlist sem título ou faixa para tocar.');
    const res = await search(q);
    const first = res.tracks && res.tracks[0];
    if (!first || !first.videoId) throw new Error('Nenhuma faixa encontrada para iniciar esta playlist.');
    return playVideo(first.videoId);
  }

  async function control({ action, volume } = {}) {
    const act = String(action || '').trim();
    if (!ALLOWED_CONTROLS.has(act)) throw new Error('Ação YouTube Music inválida.');
    const p = await probeProvider();
    if (!p.connected) throw new Error('Cliente desktop do YouTube Music não conectado.');
    const { token } = getUrls();

    if (p.provider === 'pear') {
      const authHdr = token ? { Authorization: `Bearer ${token}` } : {};
      const map = {
        play: '/api/v1/play',
        pause: '/api/v1/pause',
        toggle: '/api/v1/toggle-play',
        next: '/api/v1/next',
        previous: '/api/v1/previous',
        like: '/api/v1/like',
        shuffle: '/api/v1/shuffle',
        repeat: '/api/v1/switch-repeat'
      };
      if (act === 'volume') {
        const vol = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
        await doFetch(`${p.baseUrl}/api/v1/volume`, { method: 'POST', headers: authHdr, body: { volume: vol } });
        return { ok: true };
      }
      await doFetch(`${p.baseUrl}${map[act]}`, { method: 'POST', headers: authHdr });
      return { ok: true };
    }

    // YTMDesktop
    const ytmdMap = {
      play: 'play',
      pause: 'pause',
      toggle: 'playPause',
      next: 'next',
      previous: 'previous',
      like: 'toggleLike',
      shuffle: 'shuffle',
      repeat: 'repeatMode',
      volume: 'setVolume'
    };
    const data = act === 'volume' ? Math.max(0, Math.min(100, Math.round(Number(volume) || 0))) : undefined;
    await doFetch(`${p.baseUrl}/api/v1/command`, {
      method: 'POST',
      headers: { Authorization: token },
      body: { command: ytmdMap[act], ...(data !== undefined ? { data } : {}) }
    });
    return { ok: true };
  }

  async function playQueueIndex(index) {
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx > 500) throw new Error('Índice de fila inválido.');
    const p = await probeProvider();
    if (!p.connected) throw new Error('Cliente desktop do YouTube Music não conectado.');
    const { token } = getUrls();

    if (p.provider === 'pear') {
      const authHdr = token ? { Authorization: `Bearer ${token}` } : {};
      await doFetch(`${p.baseUrl}/api/v1/queue`, { method: 'PATCH', headers: authHdr, body: { index: idx } });
      return { ok: true };
    }

    await doFetch(`${p.baseUrl}/api/v1/command`, {
      method: 'POST',
      headers: { Authorization: token },
      body: { command: 'playQueueIndex', data: idx }
    });
    return { ok: true };
  }

  async function playVideo(videoId) {
    const id = String(videoId || '').trim();
    if (!VIDEO_ID_RE.test(id)) throw new Error('ID de faixa YouTube Music inválido.');
    const p = await probeProvider();
    if (!p.connected) throw new Error('Cliente desktop do YouTube Music não conectado.');
    const { token } = getUrls();

    if (p.provider === 'pear') {
      const authHdr = token ? { Authorization: `Bearer ${token}` } : {};
      await doFetch(`${p.baseUrl}/api/v1/queue`, {
        method: 'POST',
        headers: authHdr,
        body: { videoId: id, insertPosition: 'INSERT_AFTER_CURRENT_VIDEO' }
      });
      await doFetch(`${p.baseUrl}/api/v1/next`, { method: 'POST', headers: authHdr });
      return { ok: true };
    }

    await doFetch(`${p.baseUrl}/api/v1/command`, {
      method: 'POST',
      headers: { Authorization: token },
      body: { command: 'changeVideo', data: { videoId: id } }
    });
    return { ok: true };
  }

  return {
    probeProvider,
    pair,
    getOverview,
    search,
    getRecommendations,
    control,
    playQueueIndex,
    playVideo,
    playPlaylist
  };
}

module.exports = {
  createYtMusicLocalClient,
  isSafeLocalApiUrl,
  normalizeLocalApiUrl,
  parseYtPlaylistInput,
  safeYtThumb,
  normalizePearSong,
  normalizePearQueue,
  normalizePearSearch,
  normalizePearSearchRich,
  normalizeYtmdState,
  MOOD_QUERIES,
  DEFAULT_PEAR_URL,
  DEFAULT_YTMD_URL,
  VIDEO_ID_RE,
  PLAYLIST_ID_RE
};
