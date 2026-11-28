'use strict';
// [FORK] Testes unitários da Parte 3 — Music Hub (YouTube Music WebContentsView + Spotify PKCE/Web API).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  createMusicHubManager,
  isAllowedYtUrl,
  pkceChallenge,
  sanitizeBounds
} = require('../../main/fork/music-hub');
const {
  isSafeLocalApiUrl,
  safeYtThumb,
  normalizePearSong,
  normalizePearQueue,
  normalizeYtmdState
} = require('../../main/fork/ytmusic-local');

test('isAllowedYtUrl aceita apenas HTTPS nos domínios oficiais do YT Music e login Google', () => {
  assert.equal(isAllowedYtUrl('https://music.youtube.com/watch?v=abc'), true);
  assert.equal(isAllowedYtUrl('https://accounts.google.com/o/oauth2/auth'), true);
  assert.equal(isAllowedYtUrl('http://music.youtube.com/'), false);
  assert.equal(isAllowedYtUrl('https://evil.example.com/'), false);
  assert.equal(isAllowedYtUrl('javascript:alert(1)'), false);
});

test('pkceChallenge gera SHA-256 base64url válido e sanitizeBounds limita dimensões', () => {
  const c = pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
  assert.equal(c, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  assert.deepEqual(sanitizeBounds({ x: -10, y: 12.6, width: 99999, height: 500 }), { x: 0, y: 13, width: 4096, height: 500 });
});

test('musicHub controla ciclo de vida do YouTube Music em segundo plano e valida ações Spotify', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-music-test-'));
  let destroyed = false;
  let visible = false;
  let lastBounds = null;
  const fakeWin = {
    contentView: {
      views: [],
      addChildView(v) { this.views.push(v); },
      removeChildView(v) { this.views = this.views.filter(x => x !== v); }
    }
  };
  class FakeView {
    constructor() {
      this.webContents = {
        isDestroyed: () => destroyed,
        setUserAgent: () => {},
        setWindowOpenHandler: () => {},
        on: () => {},
        loadURL: async () => {},
        reload: () => {},
        close: () => { destroyed = true; }
      };
    }
    setBounds(b) { lastBounds = b; }
    setVisible(v) { visible = v; }
  }

  const mgr = createMusicHubManager({
    dataDir: dir,
    getWin: () => fakeWin,
    WebContentsView: FakeView
  });

  try {
    const s0 = mgr.getState();
    assert.equal(s0.ytMusic.running, false);

    mgr.ytShow({ x: 100, y: 120, width: 1200, height: 700 });
    assert.equal(visible, true);
    assert.deepEqual(lastBounds, { x: 100, y: 120, width: 1200, height: 700 });
    assert.equal(mgr.getState().ytMusic.running, true);

    // Ocultar mantém a view viva tocando em 2º plano
    mgr.ytHide();
    assert.equal(visible, false);
    assert.equal(mgr.getState().ytMusic.running, true);
    assert.equal(mgr.getState().ytMusic.visible, false);

    // Encerrar player destrói e libera RAM
    mgr.ytDestroy();
    assert.equal(destroyed, true);
    assert.equal(mgr.getState().ytMusic.running, false);

    // Spotify: exige Client ID e valida URIs/ações
    await assert.rejects(() => mgr.spotifyConnect(), /Client ID/);
    await mgr.setSpotifyConfig({ clientId: 'abc123CLIENT' });
    assert.equal(mgr.getState().spotify.clientId, 'abc123CLIENT');
    await assert.rejects(() => mgr.spotifyPlay({ uri: 'spotify:evil:123' }), /inválida/);
    await assert.rejects(() => mgr.spotifyControl({ action: 'hack' }), /inválida/);
  } finally {
    mgr.dispose();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('ytmusic-local valida URLs apenas em localhost, normaliza Pear/YTMDesktop e controla fila nativa', async () => {
  assert.equal(isSafeLocalApiUrl('http://127.0.0.1:26538'), true);
  assert.equal(isSafeLocalApiUrl('http://localhost:9863'), true);
  assert.equal(isSafeLocalApiUrl('http://192.168.0.10:26538'), false);
  assert.equal(isSafeLocalApiUrl('https://evil.example.com:26538'), false);
  assert.equal(isSafeLocalApiUrl('http://127.0.0.1:80'), false);

  assert.equal(safeYtThumb('https://lh3.googleusercontent.com/abc=w200'), 'https://lh3.googleusercontent.com/abc=w200');
  assert.equal(safeYtThumb('http://evil.com/x.png'), '');

  const pearSong = normalizePearSong({
    videoId: 'dQw4w9WgXcQ',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    songDuration: 213,
    elapsedSeconds: 45,
    isPaused: false,
    imageSrc: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  });
  assert.equal(pearSong.playing, true);
  assert.equal(pearSong.progressMs, 45000);
  assert.equal(pearSong.durationMs, 213000);

  const pearQueue = normalizePearQueue({
    items: [
      { playlistPanelVideoRenderer: { videoId: 'vid123456', title: { runs: [{ text: 'Faixa 1' }] }, shortBylineText: { runs: [{ text: 'Artista A' }] }, selected: true } }
    ]
  });
  assert.equal(pearQueue.length, 1);
  assert.equal(pearQueue[0].title, 'Faixa 1');
  assert.equal(pearQueue[0].selected, true);

  const ytmd = normalizeYtmdState({
    player: { trackState: 1, videoProgress: 12, queue: { selectedItemIndex: 0, items: [{ videoId: 'abc12345', title: 'Track X', author: 'Band Y' }] } },
    video: { id: 'abc12345', title: 'Track X', author: 'Band Y', durationSeconds: 180, thumbnails: [{ url: 'https://lh3.googleusercontent.com/t' }] }
  });
  assert.equal(ytmd.playback.playing, true);
  assert.equal(ytmd.queue[0].selected, true);

  // Integração com musicHub via fake fetch simulando Pear Desktop
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-ytl-test-'));
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', body: init.body });
    if (url.endsWith('/api/v1/song')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ videoId: 'vid123456', title: 'Faixa 1', artist: 'Artista A', isPaused: false, songDuration: 200, elapsedSeconds: 30 }) };
    }
    if (url.endsWith('/api/v1/queue') && (!init.method || init.method === 'GET')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ items: [{ videoId: 'vid123456', title: 'Faixa 1', author: 'Artista A', selected: true }] }) };
    }
    return { ok: true, status: 204, text: async () => '' };
  };

  const mgr = createMusicHubManager({ dataDir: dir, fetch: fakeFetch });
  try {
    const ov = await mgr.ytLocalOverview();
    assert.equal(ov.connected, true);
    assert.equal(ov.provider, 'pear');
    assert.equal(ov.playback.title, 'Faixa 1');
    assert.equal(ov.queue.length, 1);

    await mgr.ytLocalControl({ action: 'next' });
    await mgr.ytLocalPlayIndex(0);
    await mgr.ytLocalPlayVideo('vid123456');
    await assert.rejects(() => mgr.ytLocalPlayVideo('bad!'), /inválido/);
    await assert.rejects(() => mgr.setYtLocalConfig({ url: 'https://evil.com:26538' }), /127\.0\.0\.1/);
    assert.ok(calls.some(c => c.url.endsWith('/api/v1/next') && c.method === 'POST'));
    assert.ok(calls.some(c => c.url.endsWith('/api/v1/queue') && c.method === 'PATCH'));

    // Histórico (Recentes, Favoritas e Álbuns) para a aba Música do Guia
    const gData = await mgr.getGuideMusicData({ pearInstalled: true });
    assert.equal(gData.connected, true);
    assert.equal(gData.pearInstalled, true);
    assert.equal(gData.recent.length, 1);
    assert.equal(gData.recent[0].videoId, 'vid123456');
    assert.ok(gData.albums.length >= 1);
  } finally {
    mgr.dispose();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
