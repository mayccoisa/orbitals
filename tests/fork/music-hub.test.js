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
