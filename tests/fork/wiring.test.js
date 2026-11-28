'use strict';
// [FORK] main/fork/index.js wiring: every channel the preloads expose has a handler, and the handlers
// that open folders refuse paths outside their roots.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const channelsIn = file => {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  return [...src.matchAll(/(?:call|invoke)\('((?:fork|guide):[A-Za-z:]+)'/g)].map(m => m[1]);
};

test('fork back end: every fork:/guide: channel used by the preloads is registered; folder openers are guarded', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boxshelf-fork-wiring-'));
  const handlers = new Map();
  const opened = [];
  const fork = require('../../main/fork');
  try {
    fork.init({
      app: { getPath: () => dir },
      handle: (name, fn) => { assert.ok(!handlers.has(name), 'registered twice: ' + name); handlers.set(name, fn); },
      shell: {
        openPath: async p => { opened.push(p); return ''; },
        showItemInFolder: p => opened.push(p),
        openExternal: async () => {},
        trashItem: async p => fs.unlinkSync(p)
      },
      openDialog: async () => ({ canceled: true }),
      log: () => {},
      fileUrl: p => 'bsfile://local/' + encodeURIComponent(p),
      loadHistory: () => ({}),
      padwatch: { getConnectedPads: () => [], setMouseMode() {}, rumblePad: () => true },
      homemenu: { getSession: () => null, temporarilyHide: fn => fn(), pulseGameForAction: fn => fn(), togglePause: async () => ({}) },
      pcgames: { byId: () => null },
      getWin: () => null,
      getCfg: () => ({ ui: {}, systems: {} }),
      getLastLib: () => [],
      invalidateRoots: () => {},
      onLocalLibraryChanged: () => {}
    });

    const used = [...new Set([...channelsIn('preload.js'), ...channelsIn('preload-home.js')])];
    assert.ok(used.length > 40, 'found the preload channels');
    const missing = used.filter(c => !handlers.has(c));
    assert.deepEqual(missing, [], 'preload channels without a handler');

    // folder openers: only their own roots
    await assert.rejects(() => handlers.get('fork:savevault:openPath')({ target: os.homedir() }), /não permitida/);
    await assert.rejects(() => handlers.get('fork:captures:openPath')({ target: 'C:\\Windows' }), /fora das pastas/);
    const vault = path.join(dir, 'save-vault');
    assert.deepEqual(await handlers.get('fork:savevault:openPath')({ target: vault }), { ok: true });
    assert.deepEqual(opened, [vault]);

    // the bsfile roots never include a drive root or the whole profile
    for (const r of fork.extraRoots()) {
      assert.notEqual(path.parse(r).root.toLowerCase(), (path.resolve(r) + path.sep).toLowerCase());
      assert.notEqual(path.resolve(r).toLowerCase(), path.resolve(os.homedir()).toLowerCase());
    }

    // play-history hooks never throw into the upstream
    fork.onLibraryBuilt([{ id: 'ps2', games: [{ id: 'ps2:x', title: 'Jogo X' }] }]);
    assert.deepEqual(fork._internal.metaLookup('ps2:x'), { systemId: 'ps2', title: 'Jogo X', source: 'emulator' });
    fork.onGameStart('ps2:x');
    fork.onGameEnd();
    fork.onGameUndo();

    const sessRes = await handlers.get('fork:activity:sessionSummary')({
      gameId: 'ps2:x',
      durationSec: 1200,
      meta: { platformLabel: 'PlayStation 2', achievementsText: '1', capturesText: '2', saveSynced: true }
    });
    assert.equal(sessRes.gameId, 'ps2:x');
    assert.equal(sessRes.title, 'Jogo X');
    assert.equal(sessRes.platformLabel, 'ps2');
    assert.equal(sessRes.capturesCount, 2);
    assert.equal(sessRes.saveSynced, true);
  } finally {
    fork.stop();
    fork.dispose();
    await new Promise(r => setTimeout(r, 300));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* the Guide helper may still hold a file */ }
  }
});
