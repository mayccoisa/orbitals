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

// ---------- Slice 4: login by short code & email/password (D5, D6, D7) ----------

test('device-identity: linkSiteDevice keeps local deviceId, updates official name/kind, upsertKnown discovers new devices', async () => {
  const dir = tmp();
  try {
    const dev = createDeviceIdentity({ dataDir: dir });
    const originalId = dev.deviceId();
    dev.linkSiteDevice({ siteDeviceId: 'site-ally-1', name: 'ROG Ally X', kind: 'handheld' });
    await dev.flush();
    assert.equal(dev.deviceId(), originalId, 'local deviceId never changes');
    assert.equal(dev.get().name, 'ROG Ally X');
    assert.equal(dev.get().kind, 'handheld');
    assert.equal(dev.get().siteDeviceId, 'site-ally-1');
    assert.equal(dev.get().linked, true);
    assert.equal(dev.isLocal({ deviceId: 'site-ally-1' }), true);
    assert.equal(dev.isLocal({ deviceId: 'site-ally-1', origin: 'cloud' }), false, 'cloud-origin sessions are never local');

    const r1 = dev.upsertKnown([
      { id: 'site-ally-1', nome: 'ROG Ally X', tipo: 'handheld' }, // self: ignored
      { id: 'site-pc-1', nome: 'PC Sala', tipo: 'desktop' }
    ]);
    assert.equal(r1.added.length, 1);
    assert.equal(r1.added[0].name, 'PC Sala');
    assert.equal(dev.describe('site-pc-1').name, 'PC Sala');
    const r2 = dev.upsertKnown([{ id: 'site-pc-1', nome: 'PC Sala', tipo: 'desktop' }]);
    assert.equal(r2.added.length, 0, 'already known device is not reported as new');
  } finally { rm(dir); }
});

test('hub-sync: short code login links device, saves key, and never leaks secrets into logs', async () => {
  const dir = tmp();
  try {
    const dev = createDeviceIdentity({ dataDir: dir });
    let pollCalls = 0;
    const mgr = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      onDeviceLinked: info => dev.linkSiteDevice(info),
      getDevice: () => dev.get(),
      hardwareProbe: async () => ({ maquina: 'ALLY-X', modelo: 'RC72LA', fabricante: 'ASUS', tipoSugerido: 'handheld', versao: '1.20.1' }),
      httpClient: async (url) => {
        if (url.endsWith('/api/device/code')) {
          return { status: 200, text: JSON.stringify({ codigo: 'ABC-DEF', espera: 'secret-wait-token', expiraEm: '2026-12-03T22:00:00Z', intervalo: 3 }) };
        }
        if (url.endsWith('/api/device/code/poll')) {
          pollCalls++;
          if (pollCalls === 1) return { status: 200, text: JSON.stringify({ status: 'aguardando' }) };
          return { status: 200, text: JSON.stringify({ status: 'pronto', chave: 'pnh_secret_ally_key_999', aparelhoId: 'site-ally-1', nome: 'ROG Ally X', tipo: 'handheld' }) };
        }
        return { status: 404, text: '{}' };
      }
    });
    mgr.saveConfig({ hubUrl: 'https://hub.invalid' });

    const started = await mgr.requestLoginCode();
    assert.equal(started.ok, true);
    assert.equal(started.codigo, 'ABC-DEF');
    assert.equal(started.intervalo, 3);
    // the Worker URL serves no pages: the link must point to the public site
    assert.equal(started.enterUrl, 'https://orbitals.maykcoisa.com.br/entrar-aparelho');

    const p1 = await mgr.pollLoginCode({ codigo: started.codigo, espera: started.espera });
    assert.equal(p1.status, 'aguardando');
    assert.equal(mgr.getState().hasKey, false);

    const p2 = await mgr.pollLoginCode({ codigo: started.codigo, espera: started.espera });
    assert.equal(p2.ok, true);
    assert.equal(p2.status, 'pronto');
    assert.equal(p2.nome, 'ROG Ally X');
    assert.equal(mgr.getState().hasKey, true);
    assert.equal(dev.get().siteDeviceId, 'site-ally-1');
    assert.equal(dev.get().name, 'ROG Ally X');
    assert.equal(dev.get().kind, 'handheld');

    const logsText = mgr.readRecentLogs(50).join('\n');
    assert.ok(!logsText.includes('pnh_secret_ally_key_999'), 'key never logged');
    assert.ok(!logsText.includes('secret-wait-token'), 'wait secret never logged');
  } finally { rm(dir); }
});

test('hub-sync: email/password login handles device choice and never persists or logs the password', async () => {
  const dir = tmp();
  try {
    const dev = createDeviceIdentity({ dataDir: dir });
    const mgr = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      firebaseApiKey: 'AIzaTestKey123',
      onDeviceLinked: info => dev.linkSiteDevice(info),
      getDevice: () => dev.get(),
      hardwareProbe: async () => ({ maquina: 'ALLY-X', modelo: 'RC72LA', tipoSugerido: 'handheld', versao: '1.20.1' }),
      httpClient: async (url, opts) => {
        if (url.includes('identitytoolkit.googleapis.com')) {
          return { status: 200, text: JSON.stringify({ idToken: 'fb-id-token-xyz' }) };
        }
        if (url.endsWith('/api/device/login')) {
          assert.equal(opts.headers.Authorization, 'Bearer fb-id-token-xyz');
          const body = JSON.parse(opts.bodyBuffer.toString('utf8'));
          if (!body.aparelhoId && !body.novo) {
            return {
              status: 200,
              text: JSON.stringify({
                // same shape as the Worker (vinculoDeAparelho.listarParaVinculo): parecido flagged per item
                info: { modelo: 'RC72LA' },
                aparelhos: [{ id: 'dev-pc', nome: 'PC', tipo: 'desktop', parecido: false }, { id: 'dev-existing', nome: 'ROG Ally X', tipo: 'handheld', parecido: true }]
              })
            };
          }
          return {
            status: 200,
            text: JSON.stringify({ chave: 'pnh_email_key_456', aparelhoId: body.aparelhoId || 'dev-new', nome: 'ROG Ally X', tipo: 'handheld' })
          };
        }
        return { status: 404, text: '{}' };
      }
    });
    mgr.saveConfig({ hubUrl: 'https://hub.invalid' });

    const step1 = await mgr.startEmailLogin({ email: 'user@example.com', password: 'SuperSecretPassword!99' });
    assert.equal(step1.ok, true);
    assert.equal(step1.needsChoice, true);
    assert.equal(step1.parecido, 'dev-existing');

    const step2 = await mgr.confirmEmailLogin({ aparelhoId: 'dev-existing' });
    assert.equal(step2.ok, true);
    assert.equal(step2.linked, true);
    assert.equal(mgr.getState().hasKey, true);
    assert.equal(dev.get().siteDeviceId, 'dev-existing');

    const cfgRaw = fs.readFileSync(path.join(dir, 'hub-config.json'), 'utf8');
    const logsText = mgr.readRecentLogs(50).join('\n');
    assert.ok(!cfgRaw.includes('SuperSecretPassword!99'), 'password never saved');
    assert.ok(!logsText.includes('SuperSecretPassword!99'), 'password never logged');
    assert.ok(!cfgRaw.includes('fb-id-token-xyz'), 'Firebase token never saved');
  } finally { rm(dir); }
});

test('hub-sync: email login uses the site public Firebase key by default', async () => {
  const dir = tmp();
  try {
    let authUrl = '';
    const mgr = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      hardwareProbe: async () => ({ tipoSugerido: 'desktop' }),
      httpClient: async (url) => {
        if (url.includes('identitytoolkit.googleapis.com')) { authUrl = url; return { status: 400, text: JSON.stringify({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }) }; }
        return { status: 404, text: '{}' };
      }
    });
    const res = await mgr.startEmailLogin({ email: 'user@example.com', password: 'x' });
    assert.equal(res.ok, false);
    assert.ok(authUrl.includes('key=AIza'), 'Firebase sign-in called with the default public key');
    assert.equal(mgr.getState().hasFirebaseApiKey, true);
  } finally { rm(dir); }
});

test('hub-sync: rejects insecure non-HTTPS remote URLs', async () => {
  const dir = tmp();
  try {
    const mgr = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      hardwareProbe: async () => ({ tipoSugerido: 'desktop' }),
      httpClient: async () => ({ status: 200, text: '{}' })
    });
    mgr.saveConfig({ hubUrl: 'http://evil.example.com', hubKey: 'pnh_abc' });
    await assert.rejects(() => mgr.requestLoginCode(), /HTTPS/);
  } finally { rm(dir); }
});

// ---------- Slice 6: pull sessions from other devices & never re-push (D3, D9, D12) ----------

test('hub-sync + activity: pullNow paginates, matches local games, handles unknown games, notifies new devices, and never re-pushes cloud sessions', async () => {
  const dir = tmp();
  try {
    const dev = createDeviceIdentity({ dataDir: dir });
    dev.linkSiteDevice({ siteDeviceId: 'site-pc-1', name: 'PC', kind: 'desktop' });
    activity.init({
      userDataDir: dir,
      getDeviceId: () => dev.deviceId(),
      describeDevice: id => dev.describe(id)
    });

    const newDeviceEvents = [];
    const pushedBodies = [];
    let pullPage = 0;

    const mgr = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      getShelves: () => [{ id: 'pc', name: 'Steam', games: [{ id: 'pc:steam_1145360', title: 'Hades™', source: 'steam' }] }],
      getSessions: () => activity.load().sessions,
      isLocalSession: s => dev.isLocal(s),
      getDevice: () => dev.get(),
      onKnownDevices: list => dev.upsertKnown(list),
      onCloudSessions: list => activity.mergeCloudSessions(list),
      onNewDevices: list => newDeviceEvents.push(...list),
      hardwareProbe: async () => ({ tipoSugerido: 'desktop' }),
      httpClient: async (url, opts) => {
        const body = JSON.parse(opts.bodyBuffer.toString('utf8'));
        if (url.endsWith('/api/device/pull')) {
          pullPage++;
          if (pullPage === 1) {
            return {
              status: 200,
              text: JSON.stringify({
                sessoes: [
                  { id: 'r1', jogo: 'Hades', chaveJogo: 'hades', inicio: '2026-12-01T18:00:00Z', segundos: 3600, aparelhoId: 'site-ally-1', aparelhoNome: 'ROG Ally X', aparelhoTipo: 'handheld' },
                  { id: 'r-self', jogo: 'Hades', chaveJogo: 'hades', inicio: '2026-12-01T19:00:00Z', segundos: 1800, aparelhoId: 'site-pc-1', aparelhoNome: 'PC', aparelhoTipo: 'desktop' }
                ],
                aparelhos: [{ id: 'site-ally-1', nome: 'ROG Ally X', tipo: 'handheld' }],
                cursor: 'c1',
                temMais: true
              })
            };
          }
          return {
            status: 200,
            text: JSON.stringify({
              sessoes: [
                { id: 'r2', jogo: 'Balatro', chaveJogo: 'balatro', inicio: '2026-12-02T20:00:00Z', segundos: 2400, aparelhoId: 'site-ally-1', aparelhoNome: 'ROG Ally X', aparelhoTipo: 'handheld' }
              ],
              aparelhos: [{ id: 'site-ally-1', nome: 'ROG Ally X', tipo: 'handheld' }],
              cursor: 'c2',
              temMais: false
            })
          };
        }
        if (url.endsWith('/api/device/push')) {
          pushedBodies.push(body);
          return { status: 200, text: JSON.stringify({ ok: true, aparelho: 'PC' }) };
        }
        return { status: 404, text: '{}' };
      }
    });
    mgr.saveConfig({ hubUrl: 'https://hub.invalid', hubKey: 'pnh_pc_key_123' });

    const pullRes = await mgr.pullNow({ origin: 'manual' });
    assert.equal(pullRes.ok, true);
    assert.equal(pullRes.pages, 2);
    assert.equal(pullRes.added, 2, 'own-device session filtered, 2 remote sessions added');
    assert.equal(newDeviceEvents.length, 1);
    assert.equal(newDeviceEvents[0].name, 'ROG Ally X');

    const sessions = activity.load().sessions;
    const hades = sessions.find(s => s.remoteId === 'r1');
    const balatro = sessions.find(s => s.remoteId === 'r2');
    assert.equal(hades.id, 'pc:steam_1145360', 'matched local library game via titleKey');
    assert.equal(hades.origin, 'cloud');
    assert.equal(hades.deviceId, 'site-ally-1');
    assert.equal(balatro.id, 'cloud:balatro', 'unknown game gets cloud: id without fake card');
    assert.equal(balatro.systemId, 'cloud');

    // Re-pulling same sessions does not duplicate
    const dupRes = activity.mergeCloudSessions([hades]);
    assert.equal(dupRes.added, 0);
    assert.equal(dupRes.skipped, 1);

    // Pushing after pull NEVER re-sends cloud sessions as local (D3)
    const pushRes = await mgr.pushNow({ full: true });
    assert.equal(pushRes.ok, true);
    const pushedHades = pushedBodies.flatMap(b => b.jogos || []).find(j => j.pid === 'pc:steam_1145360');
    assert.equal(pushedHades.sessoes.length, 0, 'cloud session is never re-pushed');
  } finally {
    activity.init({ userDataDir: null, getDeviceId: () => '', describeDevice: id => ({ deviceId: id, name: '', kind: '', local: true }) });
    rm(dir);
  }
});
