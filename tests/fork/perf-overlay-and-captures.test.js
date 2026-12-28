'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const { buildCaptureScreenPsScript } = require(path.join(ROOT, 'main/fork/captures.js'));
const {
  createPerfOverlay,
  normalizeLevel,
  normalizePosition,
  parseNvidiaSmiLine,
  computeOnePercentLow,
  computeAvgFps,
  formatCpuName,
  computeWindowBounds
} = require(path.join(ROOT, 'main/fork/perf-overlay.js'));

describe('4K DPI-aware screenshot capture (captures.js)', () => {
  it('enables Per-Monitor DPI Awareness v2 before reading VirtualScreen metrics', () => {
    const ps = buildCaptureScreenPsScript();
    assert.match(ps, /SetProcessDpiAwarenessContext\(new IntPtr\(-4\)\)/);
    assert.match(ps, /SetProcessDPIAware\(\)/);
    assert.match(ps, /GetSystemMetrics\(76\)/);
    assert.match(ps, /GetSystemMetrics\(77\)/);
    assert.match(ps, /GetSystemMetrics\(78\)/);
    assert.match(ps, /GetSystemMetrics\(79\)/);
    assert.match(ps, /CopyFromScreen\(\$x, \$y, 0, 0, \$bmp\.Size/);
    // Ensure dpi aware call happens before GetSystemMetrics
    assert.ok(ps.indexOf('EnableDpiAware()') < ps.indexOf('GetSystemMetrics(76)'));
  });
});

describe('Native Performance & FPS Overlay (perf-overlay.js)', () => {
  it('parses nvidia-smi CSV lines including [N/A] power draw gracefully', () => {
    const gtx = parseNvidiaSmiLine('NVIDIA GeForce GTX 1050, 62, 68, 1840, 3072, [N/A], 1455');
    assert.deepEqual(gtx, {
      gpuName: 'GTX 1050',
      gpuPct: 62,
      gpuTemp: 68,
      vramUsedGb: 1.8,
      vramTotalGb: 3.0,
      gpuPowerW: null,
      gpuClockMhz: 1455
    });

    const rtx = parseNvidiaSmiLine('NVIDIA GeForce RTX 4070, 94, 71, 8192, 12288, 184.6, 2610');
    assert.deepEqual(rtx, {
      gpuName: 'RTX 4070',
      gpuPct: 94,
      gpuTemp: 71,
      vramUsedGb: 8.0,
      vramTotalGb: 12.0,
      gpuPowerW: 185,
      gpuClockMhz: 2610
    });

    assert.equal(parseNvidiaSmiLine(''), null);
    assert.equal(parseNvidiaSmiLine('bad,line'), null);
  });

  it('computes 1% low FPS from frametime history', () => {
    const steady60 = Array.from({ length: 50 }, () => 16.6);
    assert.equal(computeOnePercentLow(steady60), 60);

    const withSpike = [...Array.from({ length: 49 }, () => 16.6), 33.3];
    assert.equal(computeOnePercentLow(withSpike), 30);

    assert.equal(computeOnePercentLow([16.6, 16.6]), null);
  });

  it('computes window bounds for all 4 corners including 4K displays', () => {
    const area4k = { x: 0, y: 0, width: 3840, height: 2160 };
    const tl = computeWindowBounds(area4k, 2, 'top-left', 18);
    assert.equal(tl.x, 18);
    assert.equal(tl.y, 18);

    const tr = computeWindowBounds(area4k, 2, 'top-right', 18);
    assert.equal(tr.x, 3840 - tr.width - 18);
    assert.equal(tr.y, 18);

    const bl = computeWindowBounds(area4k, 3, 'bottom-left', 18);
    assert.equal(bl.x, 18);
    assert.equal(bl.y, 2160 - bl.height - 18);

    const br = computeWindowBounds(area4k, 1, 'bottom-right', 18);
    assert.equal(br.x, 3840 - br.width - 18);
    assert.equal(br.y, 2160 - br.height - 18);
  });

  it('normalizes invalid levels and positions safely', () => {
    assert.equal(normalizeLevel(2), 2);
    assert.equal(normalizeLevel(99), 0);
    assert.equal(normalizeLevel('abc'), 0);
    assert.equal(normalizePosition('bottom-right'), 'bottom-right');
    assert.equal(normalizePosition('center'), 'top-left');
  });

  it('cycles levels and positions cleanly and disposes without error', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-ov-test-'));
    const ov = createPerfOverlay({ dataDir: tmpDir, getMainWindow: () => null });
    try {
      assert.equal(ov.getState().enabled, false);
      assert.equal(ov.getState().level, 0);

      // Toggle turns on at default Compact (2), then off (0)
      const s1 = ov.toggle();
      assert.equal(s1.enabled, true);
      assert.equal(s1.level, 2);

      const s2 = ov.toggle();
      assert.equal(s2.enabled, false);
      assert.equal(s2.level, 0);

      // Cycle position through all 4 corners
      assert.equal(ov.cyclePosition().position, 'top-right');
      assert.equal(ov.cyclePosition().position, 'bottom-left');
      assert.equal(ov.cyclePosition().position, 'bottom-right');
      assert.equal(ov.cyclePosition().position, 'top-left');

      // Toggle transparent vs dark card background + Guide Z-order hook
      assert.equal(ov.getState().opaqueBg, true);
      assert.equal(ov.toggleBg().opaqueBg, false);
      assert.equal(ov.toggleBg().opaqueBg, true);
      ov.setGuideOpen(true);
      ov.setGuideOpen(false);
    } finally {
      ov.dispose();
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
  });

  it('wires preload-home.js and main/fork/index.js IPC channels', () => {
    const preload = fs.readFileSync(path.join(ROOT, 'preload-home.js'), 'utf8');
    const idx = fs.readFileSync(path.join(ROOT, 'main/fork/index.js'), 'utf8');
    assert.match(preload, /fpsCycleLevel/);
    assert.match(preload, /fpsCyclePosition/);
    assert.match(idx, /guide:fpsCycleLevel/);
    assert.match(idx, /guide:fpsCyclePosition/);
    assert.match(idx, /createPerfOverlay/);
    assert.match(idx, /perfOverlay\.onGameStarted/);
    assert.match(idx, /perfOverlay\.raise/);
  });

  it('includes RTSS dwLastForegroundAppProcessID, MAHM Framerate fallback and topmost raise support', () => {
    const src = fs.readFileSync(path.join(ROOT, 'main/fork/perf-overlay.js'), 'utf8');
    assert.match(src, /acc\.ReadUInt32\(68\)/, 'Reads dwLastForegroundAppProcessID at RTSS header offset 68');
    assert.match(src, /nm\.Equals\("Framerate"/, 'Falls back to MAHMSharedMemory Framerate sensor');
    assert.match(src, /val < 2000f/, 'Ignores FLT_MAX sentinel values in MAHMSharedMemory');
    assert.match(src, /ensureTopmost/, 'Reasserts alwaysOnTop screen-saver Z-order');
    assert.match(src, /did-finish-load/, 'Pushes initial snapshot once overlay page finishes loading');
  });

  it('formats CPU names cleanly and computes average FPS for the 3-card detailed overlay', () => {
    assert.equal(formatCpuName('AMD Ryzen 7 9700X 8-Core Processor'), 'R7 9700X');
    assert.equal(formatCpuName('Intel(R) Core(TM) i7-13700K CPU @ 3.40GHz'), 'i7-13700K');
    assert.equal(formatCpuName(''), 'CPU');

    assert.equal(computeAvgFps([16.6, 16.7, 16.6]), 60);
    assert.equal(computeAvgFps([20, 20]), 50);
    assert.equal(computeAvgFps([16.6]), null);
  });

  it('cycles through all levels (0 -> 1 -> 2 -> 3 -> 0) like ROG Ally', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-ov-cycle-'));
    const ov = createPerfOverlay({ dataDir: tmpDir, getMainWindow: () => null });
    try {
      assert.equal(ov.cycleLevel().level, 1);
      assert.equal(ov.cycleLevel().level, 2);
      assert.equal(ov.cycleLevel().level, 3);
      assert.equal(ov.cycleLevel().level, 0);
    } finally {
      ov.dispose();
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
  });
});
