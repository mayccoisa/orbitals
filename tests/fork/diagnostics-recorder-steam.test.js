'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const { createDiagnosticsLogger, sanitizeMeta } = require(path.join(ROOT, 'main/fork/diagnostics.js'));
const { createVideoRecorder, buildFfmpegArgs } = require(path.join(ROOT, 'main/fork/video-recorder.js'));

describe('Diagnostics Event & Error Logger (diagnostics.js)', () => {
  it('writes JSONL events to both userData and projectRoot logs and redacts secrets', async () => {
    const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-diag-user-'));
    const projDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-diag-proj-'));
    try {
      const diag = createDiagnosticsLogger({ dataDir: userDir, projectRoot: projDir, appVersion: '1.8.6' });
      diag.info('game.start', { title: 'Dressmaker', apiKey: 'SECRET_123' });
      diag.error('capture.error', new Error('Disk full'));
      await diag.flush();

      const recent = diag.getRecent(10, false);
      assert.equal(recent.length, 2);
      assert.equal(recent[0].apiKey, '[REDACTED]');
      assert.equal(recent[1].level, 'error');
      assert.equal(recent[1].error, 'Disk full');

      const errs = diag.getRecent(10, true);
      assert.equal(errs.length, 1);

      const paths = diag.getPaths();
      assert.ok(fs.existsSync(paths.userLogFile));
      assert.ok(fs.existsSync(paths.projectLogFile));
      const projContent = fs.readFileSync(paths.projectLogFile, 'utf8');
      assert.match(projContent, /Dressmaker/);
      assert.doesNotMatch(projContent, /SECRET_123/);
    } finally {
      fs.rmSync(userDir, { recursive: true, force: true });
      fs.rmSync(projDir, { recursive: true, force: true });
    }
  });

  it('sanitizes token and password keys', () => {
    const clean = sanitizeMeta({ accessToken: 'abc', password: 'xyz', ok: true });
    assert.equal(clean.accessToken, '[REDACTED]');
    assert.equal(clean.password, '[REDACTED]');
    assert.equal(clean.ok, true);
  });
});

describe('Native FFmpeg Video Recorder (video-recorder.js)', () => {
  it('builds valid NVENC and libx264 fallback FFmpeg arguments', () => {
    const nv = buildFfmpegArgs({ outputPath: 'C:\\out.mp4', fps: 60, encoder: 'h264_nvenc' });
    assert.ok(nv.some(a => a.includes('ddagrab=')));
    assert.ok(nv.includes('h264_nvenc'));
    assert.equal(nv[nv.length - 1], 'C:\\out.mp4');

    const gdi = buildFfmpegArgs({ outputPath: 'C:\\out.mp4', fps: 60, encoder: 'h264_nvenc', source: 'gdigrab' });
    assert.ok(gdi.includes('gdigrab'));

    const cpu = buildFfmpegArgs({ outputPath: 'C:\\out2.mp4', fps: 30, encoder: 'libx264' });
    assert.ok(cpu.includes('libx264'));
    assert.ok(cpu.includes('ultrafast'));
  });

  it('returns clean state and disposes safely', () => {
    const rec = createVideoRecorder({ dataDir: os.tmpdir() });
    const st = rec.getState();
    assert.equal(st.recording, false);
    assert.equal(typeof st.available, 'boolean');
    rec.dispose();
  });
});

describe('Fixes verification: Touch Keyboard COM, Auto-Capture onGameTrack, Steam Achievements WebAPI', () => {
  it('system-guide.js uses ITipInvocation COM for Windows 11 Touch Keyboard', () => {
    const src = fs.readFileSync(path.join(ROOT, 'main/fork/system-guide.js'), 'utf8');
    assert.match(src, /4ce576fa-83dc-4F88-951c-9d0782b4e376/);
    assert.match(src, /ITipInvocation/);
    assert.match(src, /ToggleTouchKeyboard/);
    assert.match(src, /'touchKbd'/);
  });

  it('index.js starts captures on both onGameStart and onGameTrack', () => {
    const src = fs.readFileSync(path.join(ROOT, 'main/fork/index.js'), 'utf8');
    const trackIdx = src.indexOf('function onGameTrack(id)');
    const pidIdx = src.indexOf('function onGamePid(pid)');
    const trackBody = src.slice(trackIdx, pidIdx);
    assert.match(trackBody, /captures\.onGameStarted/);
  });

  it('achievements.js supports live Steam Web API fallback polling', () => {
    const src = fs.readFileSync(path.join(ROOT, 'main/fork/achievements.js'), 'utf8');
    assert.match(src, /GetPlayerAchievements\/v1/);
    assert.match(src, /pollWebApiSteam/);
  });
});
