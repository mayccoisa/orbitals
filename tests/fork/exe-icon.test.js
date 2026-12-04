'use strict';
// [FORK] Tests for exe icon extraction, dominant color, manual .exe import and Playnite-style folder scan review.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createExeIconManager, dominantColorFromBitmap, DEFAULT_ACCENT } = require('../../main/fork/exe-icon');
const { createLocalLibraryManager } = require('../../main/fork/local-library');

test('exe-icon: dominantColorFromBitmap extracts a dark-normalized hex color and falls back on empty bitmap', () => {
  assert.equal(dominantColorFromBitmap(Buffer.alloc(0)), DEFAULT_ACCENT);
  // 4x4 BGRA bitmap filled with bright teal (B=190, G=220, R=50, A=255)
  const buf = Buffer.alloc(16 * 4);
  for (let i = 0; i < 16; i++) {
    buf[i * 4 + 0] = 190;
    buf[i * 4 + 1] = 220;
    buf[i * 4 + 2] = 50;
    buf[i * 4 + 3] = 255;
  }
  const hex = dominantColorFromBitmap(buf, { bgr: true });
  assert.match(hex, /^#[0-9a-f]{6}$/);
  assert.notEqual(hex, DEFAULT_ACCENT);
  // Green/blue channels stay stronger than red channel
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  assert.ok(g > r && b > r, `expected teal-ish color, got ${hex}`);
});

test('exe-icon: extracts PNG icon asynchronously, caches index.json and serves synchronously via iconFor', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-exe-icon-'));
  try {
    const fakeExe = path.join(root, 'HollowKnight.exe');
    fs.writeFileSync(fakeExe, 'MZ');
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const bmp = Buffer.alloc(16 * 4, 255);
    let calls = 0;
    const mgr = createExeIconManager({
      dataDir: root,
      getFileIcon: async () => {
        calls++;
        return { isEmpty: () => false, toPNG: () => fakePng, toBitmap: () => bmp };
      }
    });

    assert.equal(mgr.iconFor('local-1'), null);
    const res = await mgr.extractForGame('local-1', fakeExe);
    assert.ok(res && fs.existsSync(res.filePath));
    assert.equal(calls, 1);

    // Second call uses cache without calling getFileIcon again
    const res2 = await mgr.extractForGame('local-1', fakeExe);
    assert.equal(res2.filePath, res.filePath);
    assert.equal(calls, 1);

    // New manager instance reloads index.json synchronously
    const mgr2 = createExeIconManager({ dataDir: root });
    const cached = mgr2.iconFor('local-1');
    assert.ok(cached && cached.filePath === res.filePath);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('local-library: manual .exe add, folder scan with Playnite review, and path-traversal guard', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-local-manual-'));
  try {
    const dataDir = path.join(root, 'data');
    const gamesDir = path.join(root, 'MeusJogos');
    const g1Dir = path.join(gamesDir, 'Celeste');
    const g1Redist = path.join(g1Dir, '_CommonRedist');
    const g2Dir = path.join(gamesDir, 'Hades [v1.38]');
    const outsideExe = path.join(root, 'outside.exe');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(g1Redist, { recursive: true });
    fs.mkdirSync(g2Dir, { recursive: true });
    fs.writeFileSync(path.join(g1Dir, 'Celeste.exe'), 'MZ');
    fs.writeFileSync(path.join(g1Dir, 'unins000.exe'), 'MZ');
    fs.writeFileSync(path.join(g1Redist, 'vcredist_x64.exe'), 'MZ');
    fs.writeFileSync(path.join(g2Dir, 'Hades-Win64-Shipping.exe'), 'MZ');
    fs.writeFileSync(outsideExe, 'MZ');

    const lib = createLocalLibraryManager({ dataDir });
    assert.equal(lib._internal.cleanExeTitle(path.join(g2Dir, 'Hades-Win64-Shipping.exe'), g2Dir), 'Hades');

    // 1. Add single .exe manually
    const addRes = await lib.addManualExe({ exePath: path.join(g1Dir, 'Celeste.exe') });
    assert.equal(addRes.ok, true);
    assert.equal(addRes.alreadyExists, false);
    assert.equal(addRes.game.title, 'Celeste');

    // Adding the same .exe again does not duplicate
    const dupRes = await lib.addManualExe({ exePath: path.join(g1Dir, 'Celeste.exe') });
    assert.equal(dupRes.ok, true);
    assert.equal(dupRes.alreadyExists, true);

    // 2. Scan folder returns candidates without uninstallers/_CommonRedist and marks alreadyAdded
    const scanRes = await lib.scanFolderCandidates(gamesDir);
    assert.equal(scanRes.ok, true);
    const names = scanRes.candidates.map(c => path.basename(c.exePath));
    assert.ok(names.includes('Hades-Win64-Shipping.exe'));
    assert.ok(names.includes('Celeste.exe'));
    assert.ok(!names.includes('unins000.exe'), 'uninstaller filtered');
    assert.ok(!names.includes('vcredist_x64.exe'), '_CommonRedist filtered');

    const hades = scanRes.candidates.find(c => path.basename(c.exePath) === 'Hades-Win64-Shipping.exe');
    assert.equal(hades.recommended, true);
    assert.equal(hades.suggestedTitle, 'Hades');

    // 3. Import rejects paths outside scanned folder and imports valid selected candidate with custom title
    const imp = await lib.importFolderCandidates(gamesDir, [
      { exePath: outsideExe, title: 'Malicious' },
      { exePath: hades.exePath, installDir: hades.installDir, title: 'Hades (PC)' }
    ]);
    assert.equal(imp.ok, true);
    assert.equal(imp.imported, 1);
    assert.equal(imp.rejected, 1);
    assert.equal(lib.gamesCount(), 2);
    assert.ok(lib.getShelfEntries().some(g => g.title === 'Hades (PC)'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
