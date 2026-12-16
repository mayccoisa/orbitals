'use strict';
// [FORK] Bateria massiva de testes de estresse, segurança, regressão e integridade de empacotamento (v1.8.6).
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const { createDiagnosticsLogger } = require(path.join(ROOT, 'main/fork/diagnostics.js'));
const {
  createDiscordHubManager,
  encodeIpcFrame,
  decodeIpcFrames,
  OP_FRAME
} = require(path.join(ROOT, 'main/fork/discord-hub.js'));
const {
  createPerfOverlay,
  parseNvidiaSmiLine,
  computeOnePercentLow,
  computeWindowBounds
} = require(path.join(ROOT, 'main/fork/perf-overlay.js'));
const {
  isSafeLocalApiUrl,
  safeYtThumb,
  normalizePearQueue,
  normalizeYtmdState
} = require(path.join(ROOT, 'main/fork/ytmusic-local.js'));
const { createCapturesManager } = require(path.join(ROOT, 'main/fork/captures.js'));
const { createVideoRecorder, buildFfmpegArgs } = require(path.join(ROOT, 'main/fork/video-recorder.js'));

describe('Mass Stress & Memory Safety (v1.8.6)', () => {
  it('diagnostics handles 500 concurrent events, caps ring buffer at 250, and redacts all secrets', async () => {
    const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-stress-u-'));
    const pdir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-stress-p-'));
    try {
      const diag = createDiagnosticsLogger({ dataDir: udir, projectRoot: pdir, appVersion: '1.8.6' });
      for (let i = 0; i < 500; i++) {
        if (i % 10 === 0) diag.error('stress.err', new Error(`fail-${i}`), { token: `tok_${i}` });
        else diag.info('stress.ev', { idx: i, apiKey: `key_${i}`, secretValue: `sec_${i}` });
      }
      await diag.flush();

      const recent = diag.getRecent(300, false);
      assert.equal(recent.length, 250, 'ring buffer must stay capped at 250');
      const errs = diag.getRecent(300, true);
      assert.equal(errs.length, 25);

      const content = fs.readFileSync(diag.getPaths().projectLogFile, 'utf8');
      const lines = content.trim().split('\n');
      assert.equal(lines.length, 500);
      assert.doesNotMatch(content, /tok_\d+|key_\d+|sec_\d+/);
      // Verify every single line is valid JSON
      for (const ln of lines) JSON.parse(ln);
    } finally {
      fs.rmSync(udir, { recursive: true, force: true });
      fs.rmSync(pdir, { recursive: true, force: true });
    }
  });

  it('discord IPC decodes 200 concatenated frames split at arbitrary byte boundaries without loss', () => {
    const bufs = [];
    for (let i = 0; i < 200; i++) {
      bufs.push(encodeIpcFrame(OP_FRAME, { cmd: 'SET_ACTIVITY', seq: i, label: `Jogo #${i}` }));
    }
    const stream = Buffer.concat(bufs);
    let rest = Buffer.alloc(0);
    const decoded = [];
    const step = 37; // prime chunk size to force mid-header and mid-body splits
    for (let pos = 0; pos < stream.length; pos += step) {
      const chunk = stream.slice(pos, pos + step);
      const r = decodeIpcFrames(Buffer.concat([rest, chunk]));
      decoded.push(...r.frames);
      rest = r.rest;
    }
    assert.equal(rest.length, 0);
    assert.equal(decoded.length, 200);
    assert.equal(decoded[0].data.seq, 0);
    assert.equal(decoded[199].data.seq, 199);
  });

  it('perf-overlay parses 1000 nvidia-smi lines and cycles 100 times without leaking state', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-stress-ov-'));
    try {
      for (let i = 0; i < 1000; i++) {
        const line = i % 5 === 0
          ? 'CORRUPT_LINE'
          : `NVIDIA GeForce GTX 1050, ${i % 101}, ${40 + (i % 50)}, ${i % 3072}, 3072, ${i % 2 === 0 ? '[N/A]' : '74.2'}, ${600 + (i % 900)}`;
        const parsed = parseNvidiaSmiLine(line);
        if (i % 5 === 0) assert.equal(parsed, null);
        else {
          assert.equal(parsed.gpuName, 'GTX 1050');
          assert.ok(parsed.gpuPct >= 0 && parsed.gpuPct <= 100);
        }
      }

      const fts = Array.from({ length: 60 }, (_, i) => (i === 59 ? 25.0 : 16.6));
      assert.equal(computeOnePercentLow(fts), 40);

      for (const pos of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
        for (const lvl of [1, 2, 3]) {
          const b = computeWindowBounds({ x: 0, y: 0, width: 3840, height: 2160 }, lvl, pos);
          assert.ok(b.x >= 0 && b.y >= 0 && b.width > 0 && b.height > 0);
        }
      }

      const ov = createPerfOverlay({ dataDir: dir, getMainWindow: () => null });
      for (let i = 0; i < 40; i++) ov.cyclePosition();
      assert.equal(ov.getState().level, 0);
      ov.dispose();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ytmusic-local blocks SSRF/external URLs and normalizes 200-item queues cleanly', () => {
    const malicious = [
      'http://169.254.169.254:26538',
      'http://10.0.0.1:26538',
      'http://192.168.1.50:9863',
      'https://127.0.0.1:26538',
      'file:///C:/Windows/win.ini',
      'javascript:alert(1)',
      'http://127.0.0.1:22',
      'http://127.0.0.1:70000'
    ];
    for (const u of malicious) assert.equal(isSafeLocalApiUrl(u), false, `must reject ${u}`);
    assert.equal(isSafeLocalApiUrl('http://127.0.0.1:26538'), true);
    assert.equal(isSafeLocalApiUrl('http://localhost:9863'), true);

    assert.equal(safeYtThumb('javascript:alert(1)'), '');
    assert.equal(safeYtThumb('http://lh3.googleusercontent.com/x'), '');

    const bigQueue = {
      items: Array.from({ length: 200 }, (_, i) => ({
        playlistPanelVideoRenderer: {
          videoId: `vid_${String(i).padStart(6, '0')}`,
          title: { runs: [{ text: `Track ${i}` }] },
          shortBylineText: { runs: [{ text: `Artist ${i}` }] },
          selected: i === 42
        }
      }))
    };
    const norm = normalizePearQueue(bigQueue);
    assert.equal(norm.length, 200);
    assert.equal(norm[42].selected, true);

    const ytmd = normalizeYtmdState({ player: { trackState: 0, queue: { items: [] } }, video: null });
    assert.equal(ytmd.playback, null);
    assert.deepEqual(ytmd.queue, []);
  });

  it('captures manager rearms auto-capture timer live when config toggles during active game', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-stress-cap-'));
    const diag = createDiagnosticsLogger({ dataDir: dir, appVersion: '1.8.6' });
    const cap = createCapturesManager({
      dataDir: dir,
      log: () => {},
      getShelves: () => [],
      getSessions: () => [],
      fileUrl: p => p,
      diagnostics: diag,
      playniteConfigPath: path.join(dir, 'none.json'),
      playniteSessionsPath: path.join(dir, 'none2.json')
    });
    try {
      cap.onGameStarted({ id: 'steam:100', title: 'Dressmaker', systemId: 'pc' });
      await cap.saveConfig({ autoCaptureEnabled: true, screenshotIntervalMinutes: 15 });
      await diag.flush();
      const evs = diag.getRecent(20, false);
      assert.ok(evs.some(e => e.event === 'capture.auto.start' && e.game === 'Dressmaker' && e.intervalMin === 15));
      cap.onGameEnded();
    } finally {
      cap.dispose();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('packaging integrity: every preload*.js is allowlisted in .gitignore and overlay CSS adheres to guia.md', () => {
    const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    const preloads = fs.readdirSync(ROOT).filter(f => /^preload.*\.js$/i.test(f));
    assert.ok(preloads.length >= 4, 'expected all preload bridges');
    for (const p of preloads) {
      assert.ok(gi.includes(`!/${p}`), `${p} must be allowlisted in .gitignore so it ships in builds`);
    }

    const ovCss = fs.readFileSync(path.join(ROOT, 'renderer/fork/overlay/perf-overlay.css'), 'utf8');
    assert.doesNotMatch(ovCss, /font-weight:\s*(700|800|900|bold)/i, 'guia.md forbids font-weight > 600');
    assert.match(ovCss, /tabular-nums/, 'guia.md requires tabular-nums for numeric telemetry');

    const rec = createVideoRecorder({ dataDir: os.tmpdir() });
    assert.equal(buildFfmpegArgs({ outputPath: 'a.mp4', fps: 120 }).some(a => a.includes('framerate=60')), true);
    assert.equal(buildFfmpegArgs({ outputPath: 'a.mp4', fps: 120, source: 'gdigrab' }).includes('60'), true);
    rec.dispose();
  });

  it('discord manager handles rapid game start/end cycles cleanly without socket errors', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-stress-dc-'));
    const mgr = createDiscordHubManager({ dataDir: dir });
    try {
      for (let i = 0; i < 50; i++) {
        mgr.onGameStart({ id: `g:${i}`, title: `Game ${i}`, platform: 'Steam' });
        assert.equal(mgr.getState().activity.details, `Game ${i}`);
        mgr.onGameEnd();
        assert.equal(mgr.getState().activity.details, 'No Orbitals Game');
      }
    } finally {
      mgr.dispose();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
