'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const activity = require('../../main/fork/activity');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-sync-')); }
function rm(dir) { fs.rmSync(dir, { recursive: true, force: true }); }

test('activity: markSessionsSynced and cloudSyncStatus distinguish synced, pending, short, local, and cloud sessions', () => {
  const dir = tmp();
  try {
    activity.init({ userDataDir: dir, getDeviceId: () => 'dev-ally' });
    const t0 = Date.UTC(2026, 11, 3, 20, 0, 0);
    activity.mergeSessions([
      { id: 'pc:hades', title: 'Hades', startedAt: t0, durationSec: 1800 },
      { id: 'pc:short', title: 'Short', startedAt: t0 + 3600000, durationSec: 120 }
    ], { minDurationSec: 1 });
    const before = activity.load().sessions.find(s => s.id === 'pc:hades');
    assert.equal(activity.cloudSyncStatus(before, { hubLinked: true }).status, 'pending');
    assert.equal(activity.cloudSyncStatus(before, { hubLinked: false }).status, 'local');

    const shortS = activity.load().sessions.find(s => s.id === 'pc:short');
    assert.equal(activity.cloudSyncStatus(shortS, { hubLinked: true }).status, 'short');

    const marked = activity.markSessionsSynced(t0 + 7200000, 300);
    assert.equal(marked, 1, 'only >= 5min local session marked synced');

    const after = activity.load().sessions.find(s => s.id === 'pc:hades');
    assert.equal(activity.cloudSyncStatus(after, { hubLinked: false }).status, 'synced');
    assert.equal(activity.cloudSyncStatus({ id: 'pc:x', durationSec: 600, origin: 'cloud' }).status, 'synced');
  } finally {
    activity.init({ userDataDir: null, getDeviceId: () => '' });
    rm(dir);
  }
});

test('padwatch + manager: Start+Select held 3s opens Guide both in-game (XInput 0x0030) and on shelf (buttons 8+9)', () => {
  const pw = fs.readFileSync(path.join(ROOT, 'main/padwatch.js'), 'utf8');
  assert.ok(pw.includes('$mask -ne 0x0030 -and ($b -band 0x0030) -eq 0x0030'), 'padwatch guards against start+back quit combo');
  assert.ok(pw.includes('$ms - $ssHeld[$i] -ge 3000'), 'padwatch holds Start+Select for 3000ms');

  const mgr = fs.readFileSync(path.join(ROOT, 'renderer/fork/layouts/manager.js'), 'utf8');
  assert.ok(mgr.includes('B(8) && B(9)'), 'manager checks Select(8) + Start(9)');
  assert.ok(mgr.includes('t - startSelectHeldSince >= 3000'), 'manager holds Start+Select for 3000ms');
});

test('console-game: exposes Favorite toggle button and Y shortcut', () => {
  const cg = fs.readFileSync(path.join(ROOT, 'renderer/fork/theme/console-game.js'), 'utf8');
  assert.ok(cg.includes('data-fav'), 'renders favorite button');
  assert.ok(cg.includes("if (act === 'y') { toggleFav(); return true; }"), 'Y toggles favorite on game page');
});
