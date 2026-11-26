'use strict';
// [FORK] Testes unitários da Fatia 1 — Mídia Universal (SMTC + WASAPI Mixer no System Guide).
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

const {
  createSystemGuideManager,
  normalizeMediaState,
  normalizeAudioSessions,
  MEDIA_ACTIONS
} = require('../../main/fork/system-guide');

test('normalizeMediaState sanitiza campos, thumbnail e fallback seguro', () => {
  const empty = normalizeMediaState(null);
  assert.equal(empty.active, false);
  assert.equal(empty.playing, false);
  assert.equal(empty.title, '');
  assert.equal(empty.thumbnail, '');

  const playing = normalizeMediaState({
    status: 'Playing',
    title: '  Digital Love  ',
    artist: 'Daft Punk',
    appName: 'Spotify',
    thumbnail: 'data:image/png;base64,iVBORw0KGgo='
  });
  assert.equal(playing.active, true);
  assert.equal(playing.playing, true);
  assert.equal(playing.title, 'Digital Love');
  assert.equal(playing.appName, 'Spotify');
  assert.equal(playing.thumbnail, 'data:image/png;base64,iVBORw0KGgo=');

  const badThumb = normalizeMediaState({
    status: 'Paused',
    title: 'Track',
    thumbnail: 'javascript:alert(1)'
  });
  assert.equal(badThumb.thumbnail, '');
  assert.equal(badThumb.active, true);
  assert.equal(badThumb.playing, false);
});

test('normalizeAudioSessions deduplica PIDs, descarta PID <= 0 e limita volume 0..100', () => {
  const sessions = normalizeAudioSessions([
    { pid: 0, name: 'System', volume: 50, muted: false, active: true },
    { pid: -5, name: 'Bad', volume: 50, muted: false, active: false },
    { pid: 1234, name: 'Spotify', volume: 145, muted: false, active: true },
    { pid: 1234, name: 'Spotify dup', volume: 20, muted: true, active: false },
    { pid: 5678, name: 'Elden Ring', volume: -10, muted: true, active: true }
  ]);
  assert.equal(sessions.length, 2);
  assert.deepEqual(sessions[0], { pid: 1234, name: 'Spotify', volume: 100, muted: false, active: true });
  assert.deepEqual(sessions[1], { pid: 5678, name: 'Elden Ring', volume: 0, muted: true, active: true });
});

test('system-guide valida mediaControl e PIDs de volume/mute antes de chamar worker', async () => {
  assert.deepEqual([...MEDIA_ACTIONS].sort(), ['next', 'playPause', 'prev']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-media-test-'));
  const mgr = createSystemGuideManager({ dataDir: dir, log: () => {} });
  try {
    await assert.rejects(() => mgr.mediaControl('deleteAll'), /inválida/);
    await assert.rejects(() => mgr.setAppVolume(0, 50), /PID/);
    await assert.rejects(() => mgr.setAppVolume(-1, 50), /PID/);
    await assert.rejects(() => mgr.setAppMute(0, true), /PID/);
  } finally {
    mgr.stop();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
