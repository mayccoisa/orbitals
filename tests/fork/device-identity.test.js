'use strict';
// DISPOSITIVOS-PLAN slice 1: identity of this device and the deviceId stamped on sessions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createDeviceIdentity, cleanDeviceId } = require('../../main/fork/device-identity');
const { createHubSyncManager } = require('../../main/fork/hub-sync');
const activity = require('../../main/fork/activity');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-device-')); }
function rm(dir) { fs.rmSync(dir, { recursive: true, force: true }); }

test('device-identity: creates the id once and keeps it across restarts', async () => {
  const dir = tmp();
  try {
    const a = createDeviceIdentity({ dataDir: dir });
    const id = a.deviceId();
    assert.match(id, /^[0-9a-f-]{36}$/);
    await a.flush();
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'device.json'), 'utf8'));
    assert.equal(saved.deviceId, id);
    const b = createDeviceIdentity({ dataDir: dir });
    assert.equal(b.deviceId(), id);
  } finally { rm(dir); }
});

test('device-identity: name comes from the Hub, then the machine name; linked follows the Hub name', () => {
  const dir = tmp();
  try {
    let hubName = '';
    const dev = createDeviceIdentity({ dataDir: dir, getHubDeviceName: () => hubName });
    assert.equal(dev.get().name, os.hostname());
    assert.equal(dev.get().linked, false);
    hubName = 'ROG Ally X';
    assert.equal(dev.get().name, 'ROG Ally X');
    assert.equal(dev.get().linked, true);
  } finally { rm(dir); }
});

test('device-identity: corrupt device.json does not break, logs and creates a new identity', async () => {
  const dir = tmp();
  const logs = [];
  try {
    fs.writeFileSync(path.join(dir, 'device.json'), '{ not json');
    const dev = createDeviceIdentity({ dataDir: dir, log: (...a) => logs.push(a.join(' ')) });
    assert.ok(dev.deviceId());
    assert.ok(logs.some(l => l.includes('[fork:device]')));
    await dev.flush();
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'device.json'), 'utf8')).deviceId, dev.deviceId());
  } finally { rm(dir); }
});

test('device-identity: kind measured once from the probe, invalid answers ignored, probe failure logged', async () => {
  const dir = tmp();
  try {
    let calls = 0;
    const dev = createDeviceIdentity({ dataDir: dir, probe: async () => { calls++; return { tipoSugerido: 'handheld' }; } });
    assert.equal(await dev.ensureKind(), 'handheld');
    assert.equal(await dev.ensureKind(), 'handheld');
    assert.equal(calls, 1);
    assert.equal(dev.get().kind, 'handheld');

    const dir2 = tmp();
    const logs = [];
    try {
      const bad = createDeviceIdentity({ dataDir: dir2, probe: async () => ({ tipoSugerido: 'toaster' }) });
      assert.equal(await bad.ensureKind(), '');
      const boom = createDeviceIdentity({ dataDir: dir2, probe: async () => { throw new Error('wmi off'); }, log: (...a) => logs.push(a.join(' ')) });
      assert.equal(await boom.ensureKind(), '');
      assert.ok(logs.some(l => l.includes('wmi off')));
    } finally { rm(dir2); }
  } finally { rm(dir); }
});

test('device-identity: a session without deviceId is from this device (D2); another id is not', () => {
  const dir = tmp();
  try {
    const dev = createDeviceIdentity({ dataDir: dir });
    assert.equal(dev.isLocal({ id: 'x' }), true);
    assert.equal(dev.isLocal({ id: 'x', deviceId: dev.deviceId() }), true);
    assert.equal(dev.isLocal({ id: 'x', deviceId: 'other-device' }), false);
    assert.equal(dev.isLocal(null), false);
    assert.equal(cleanDeviceId('../etc'), '');
    assert.equal(cleanDeviceId('a'.repeat(65)), '');
  } finally { rm(dir); }
});

test('activity: new sessions carry the deviceId; old ones stay without; imports get this device', () => {
  const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, 'activity-sessions.json'), JSON.stringify({
      version: 1,
      sessions: [{ id: 'pc:old', title: 'Old', startedAt: Date.UTC(2026, 0, 1), durationSec: 600 }]
    }));
    activity.init({ userDataDir: dir, getDeviceId: () => 'dev-pc' });
    const s = activity.load();
    assert.equal(s.sessions[0].deviceId, undefined, 'old session is not rewritten');

    const t0 = Date.UTC(2026, 10, 30, 10, 0, 0);
    activity.onStart('pc:new', { title: 'New' }, t0);
    const rec = activity.onEnd(t0 + 900 * 1000);
    assert.equal(rec.deviceId, 'dev-pc');

    activity.mergeSessions([
      { id: 'pc:imp', title: 'Imported', startedAt: Date.UTC(2026, 5, 1), durationSec: 1200 },
      { id: 'pc:far', title: 'From the Ally', startedAt: Date.UTC(2026, 5, 2), durationSec: 1200, deviceId: 'dev-ally' }
    ]);
    const all = activity.load().sessions;
    assert.equal(all.find(x => x.id === 'pc:imp').deviceId, 'dev-pc');
    assert.equal(all.find(x => x.id === 'pc:far').deviceId, 'dev-ally');

    // persisted and read back
    activity.init({ userDataDir: dir, getDeviceId: () => 'dev-pc' });
    assert.equal(activity.load().sessions.find(x => x.id === 'pc:new').deviceId, 'dev-pc');
  } finally {
    activity.init({ userDataDir: null, getDeviceId: () => '' });
    rm(dir);
  }
});

test('hub-sync: pushes only this device\'s sessions and exposes the device in the state', async () => {
  const dir = tmp();
  const bodies = [];
  try {
    const startedAt = Date.UTC(2026, 10, 29, 20, 0, 0);
    const mgr = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      getShelves: () => [{ id: 'pc', name: 'Steam', games: [{ id: 'pc:steam_1', title: 'Hades', source: 'steam' }] }],
      getSessions: () => [
        { id: 'pc:steam_1', title: 'Hades', startedAt, durationSec: 3600 }, // old, no deviceId = here
        { id: 'pc:steam_1', title: 'Hades', startedAt: startedAt + 86400000, durationSec: 1800, deviceId: 'dev-pc' },
        { id: 'pc:steam_1', title: 'Hades', startedAt: startedAt + 2 * 86400000, durationSec: 2400, deviceId: 'dev-ally' }
      ],
      isLocalSession: s => !s.deviceId || s.deviceId === 'dev-pc',
      getDevice: () => ({ deviceId: 'dev-pc', name: 'PC', kind: 'desktop', linked: true }),
      hardwareProbe: async () => ({ tipoSugerido: 'desktop' }),
      httpClient: async (url, opts) => {
        bodies.push(JSON.parse(opts.bodyBuffer.toString('utf8')));
        return { status: 200, text: JSON.stringify({ ok: true, aparelho: 'PC' }) };
      }
    });
    mgr.saveConfig({ hubKey: 'pnh_test_key_123456789', hubUrl: 'https://hub.invalid' });
    const res = await mgr.pushNow({ full: true });
    assert.equal(res.ok, true);
    const game = bodies.flatMap(b => b.jogos || []).find(j => j.pid === 'pc:steam_1');
    assert.equal(game.sessoes.length, 2, 'the Ally session is never sent as this device');
    assert.ok(!game.sessoes.some(x => x.segundos === 2400));
    assert.equal(mgr.getState().device.name, 'PC');
    assert.equal(mgr.getDeviceName(), 'PC');
  } finally { rm(dir); }
});

// ---------- Slice 2: hours per device (D4) ----------

test('device-identity: describe labels this device, a known one, and an unknown one', () => {
  const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, 'device.json'), JSON.stringify({
      deviceId: 'dev-pc', known: { 'dev-ally': { name: 'ROG Ally X', kind: 'handheld' }, '../bad': { name: 'x' } }
    }));
    const dev = createDeviceIdentity({ dataDir: dir, getHubDeviceName: () => 'PC' });
    assert.deepEqual(dev.describe(''), { deviceId: 'dev-pc', name: 'PC', kind: '', local: true });
    assert.deepEqual(dev.describe('dev-pc'), { deviceId: 'dev-pc', name: 'PC', kind: '', local: true });
    assert.deepEqual(dev.describe('dev-ally'), { deviceId: 'dev-ally', name: 'ROG Ally X', kind: 'handheld', local: false });
    assert.equal(dev.describe('dev-x').name, 'Outro aparelho');
    assert.equal(Object.keys(dev.load().known).length, 1, 'invalid ids are dropped');
  } finally { rm(dir); }
});

test('activity: byGame, richOverview and deviceNameFor split hours per device only when there is more than one', () => {
  const dir = tmp();
  const names = { 'dev-pc': 'PC', 'dev-ally': 'ROG Ally X' };
  try {
    const t = Date.UTC(2026, 10, 20, 20, 0, 0);
    fs.writeFileSync(path.join(dir, 'activity-sessions.json'), JSON.stringify({
      version: 1,
      sessions: [
        { id: 'pc:hades', title: 'Hades', startedAt: t, durationSec: 3600 }, // old, no field = this device
        { id: 'pc:hades', title: 'Hades', startedAt: t + 86400000, durationSec: 1800, deviceId: 'dev-pc' },
        { id: 'pc:celeste', title: 'Celeste', startedAt: t + 2 * 86400000, durationSec: 900, deviceId: 'dev-pc' }
      ]
    }));
    activity.init({
      userDataDir: dir,
      getDeviceId: () => 'dev-pc',
      describeDevice: id => ({ deviceId: id || 'dev-pc', name: names[id || 'dev-pc'] || 'Outro aparelho', kind: '', local: !id || id === 'dev-pc' })
    });

    // one device: one entry, no names on the sessions
    let g = activity.byGame('pc:hades');
    assert.equal(g.byDevice.length, 1);
    assert.equal(g.byDevice[0].totalSec, 5400);
    assert.equal(g.recentSessions[0].deviceName, undefined);
    assert.equal(activity.deviceNameFor(g.recentSessions[0]), '');

    activity.mergeSessions([{ id: 'pc:hades', title: 'Hades', startedAt: t + 3 * 86400000, durationSec: 7200, deviceId: 'dev-ally' }]);
    g = activity.byGame('pc:hades');
    assert.equal(g.totalSec, 12600, 'total sums every device');
    assert.deepEqual(g.byDevice.map(d => [d.name, d.totalSec, d.sessions]), [['ROG Ally X', 7200, 1], ['PC', 5400, 2]]);
    assert.equal(g.recentSessions[0].deviceName, 'ROG Ally X');
    assert.equal(g.recentSessions[2].deviceName, 'PC', 'old session without field shows this device');
    assert.equal(activity.byGame('pc:celeste').byDevice.length, 1, 'a game played on one device has no split');

    const rich = activity.richOverview({ days: 30 });
    assert.deepEqual(rich.devices.map(d => d.name), ['ROG Ally X', 'PC']);
    assert.equal(rich.recentSessions.find(x => x.durationSec === 7200).deviceName, 'ROG Ally X');
    assert.equal(activity.deviceNameFor({ id: 'pc:hades', deviceId: 'dev-ally' }), 'ROG Ally X');
    assert.equal(activity.deviceNameFor({ id: 'pc:hades' }), 'PC');
  } finally {
    activity.init({ userDataDir: null, getDeviceId: () => '', describeDevice: id => ({ deviceId: id, name: '', kind: '', local: true }) });
    rm(dir);
  }
});
