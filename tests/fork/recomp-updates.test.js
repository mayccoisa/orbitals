'use strict';
// [FORK] Recompilações, slice 2 (docs/RECOMP-LAUNCHER-PLAN.md): update detection from RecompLauncher's cache and from
// GitHub, catalog covers, notifications (one per version, grouped when many) and RecompLauncher's sessions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRecompLauncher, readLibrary } = require('../../main/fork/recomp-launcher');
const remote = require('../../main/fork/recomp-remote');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-recomp2-'));
  const lib = path.join(dir, 'Recomp Launcher');
  const mk = (rel, body = 'MZ') => { const p = path.join(lib, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
  return { dir, lib, mk, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const entry = (o = {}) => ({ id: 'demonssoulspc', name: "Demon's Souls PC", repo: 'Razoc/DemonsSoulsPC', tag: 'v0.2.7', version: '0.2.7', path: 'J:\\x', exe: 'DemonsSoulsPC.exe', ...o });
const rel = (tag, at, pre = false) => ({ tag, at: Date.parse(at), pre, assets: [] });
const res = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, url: headers.url || '', headers: { get: k => headers[k.toLowerCase()] || null }, json: async () => body, arrayBuffer: async () => body });
const quiet = { setTimer: () => null, clearTimer: () => {} };
function jpeg(w = 600, h = 900) {
  const b = Buffer.alloc(2048);
  b.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255], 0);
  return b;
}

test('recomp: a newer release is an update; the installed one, an older one or a stray pre-release are not', () => {
  const list = [rel('v0.2.8', '2026-11-29'), rel('v0.2.7', '2026-11-20'), rel('v0.2.6', '2026-11-10')];
  assert.deepEqual(remote.compare('v0.2.7', 0, list), { latest: 'v0.2.8', update: true });
  assert.deepEqual(remote.compare('v0.2.8', 0, list), { latest: 'v0.2.8', update: false });
  // tag antiga com a versão nova já gravada (visto na biblioteca do dono em 23/12/2026): não é atualização
  assert.deepEqual(remote.compare('v0.2.7', 0, list, '0.2.8'), { latest: 'v0.2.8', update: false });
  assert.equal(remote.compare('v0.2.7', 0, list, '0.2.7').update, true);
  // a pre-release on top doesn't count for a game on a stable release
  const withPre = [rel('v0.3.0-beta', '2026-11-30', true), ...list.slice(1)];
  assert.deepEqual(remote.compare('v0.2.7', 0, withPre), { latest: 'v0.2.7', update: false });
  // but does for one already on pre-releases
  assert.equal(remote.compare('v0.2.9-beta', 0, [rel('v0.3.0-beta', '2026-11-30', true), rel('v0.2.9-beta', '2026-11-20', true)]).update, true);
  // installed tag not in the list: newer only if published after it was installed
  assert.equal(remote.compare('old', Date.parse('2026-11-25'), list).update, true);
  assert.equal(remote.compare('old', Date.parse('2026-12-01'), list).update, false);
  assert.deepEqual(remote.compare('v1', 0, []), { latest: '', update: false });
});

test('recomp: trimReleases drops drafts; validRepo refuses anything but owner/name', () => {
  const out = remote.trimReleases([{ tag_name: 'd', draft: true }, { tag_name: 'v2', prerelease: true, published_at: '2026-11-29T10:00:00Z', assets: [{ name: 'a.zip', size: 5, digest: 'sha256:x' }] }, null, { foo: 1 }]);
  assert.deepEqual(out, [{ tag: 'v2', pre: true, at: Date.parse('2026-11-29T10:00:00Z'), assets: [{ name: 'a.zip', size: 5, digest: 'sha256:x' }] }]);
  assert.equal(remote.validRepo('Razoc/DemonsSoulsPC'), true);
  assert.equal(remote.validRepo('../x'), false);
  assert.equal(remote.validRepo('a/b/c'), false);
});

test('recomp: fetchReleases sends the ETag, understands 304 and the rate limit, and builds the URL itself', async () => {
  const seen = [];
  const f = async (url, opt) => {
    seen.push([url, opt.headers['If-None-Match'] || '']);
    if (url.includes('same')) return res(304);
    if (url.includes('rate')) return res(403);
    return res(200, [{ tag_name: 'v1' }], { etag: 'E1' });
  };
  assert.deepEqual(await remote.fetchReleases(f, 'a/ok', ''), { r: 'ok', releases: [{ tag: 'v1', pre: false, at: 0, assets: [] }], etag: 'E1' });
  assert.equal((await remote.fetchReleases(f, 'a/same', 'E1')).r, 'same');
  assert.equal((await remote.fetchReleases(f, 'a/rate', '')).r, 'rate');
  assert.equal((await remote.fetchReleases(f, 'bad repo', '')).r, 'bad');
  // reserva da cota (60 por hora, dividida com o atualizador do Orbitals): avisa quando está no fim, em qualquer resposta
  const left = (n, status = 200) => async () => res(status, [], { 'x-ratelimit-remaining': String(n) });
  assert.equal((await remote.fetchReleases(left(25), 'a/ok', '')).low, true);
  assert.equal((await remote.fetchReleases(left(0, 304), 'a/ok', 'E')).low, true);
  assert.equal((await remote.fetchReleases(left(26), 'a/ok', '')).low, undefined);
  assert.deepEqual(seen[0], ['https://api.github.com/repos/a/ok/releases?per_page=15', '']);
  assert.equal(seen[1][1], 'E1');
  assert.equal(seen.length, 3); // the invalid repo never reached the network
});

test('recomp: fetchCover only takes allowlisted https hosts and real, reasonably sized images', async () => {
  const at = u => async () => res(200, jpeg(), { url: u });
  const good = 'https://recompstore.com/media/x.jpg';
  assert.equal((await remote.fetchCover(at(good), good)).ext, 'jpg');
  assert.equal((await remote.fetchCover(at(good), 'http://recompstore.com/media/x.jpg')).r, 'bad');
  assert.equal((await remote.fetchCover(at(good), 'https://evil.example/x.jpg')).r, 'bad');
  assert.equal((await remote.fetchCover(at('https://evil.example/x.jpg'), good)).r, 'bad'); // redirected away
  const huge = async () => res(200, jpeg(30000, 30000), { url: good });
  assert.equal((await remote.fetchCover(huge, good)).r, 'bad');
  const html = async () => res(200, Buffer.from('<html>'.repeat(400)), { url: good });
  assert.equal((await remote.fetchCover(html, good)).r, 'bad');
});

function rlSandbox() {
  const s = sandbox();
  const exe = s.mk('demonssoulspc\\DemonsSoulsPC.exe');
  const root = path.join(s.dir, 'rl');
  const data = path.join(s.dir, 'orbitals');
  fs.mkdirSync(path.join(root, 'cache', 'releases'), { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  const write = (o = {}) => fs.writeFileSync(path.join(root, 'library.json'), JSON.stringify({ format: 4, settings: { library_dir: s.lib }, installed: { a: entry({ path: path.dirname(exe), updated_at: 1795000000, sessions: [[1795660000, 600]], ...o }) } }));
  const releases = (list, ageMs = 0) => {
    const f = path.join(root, 'cache', 'releases', 'Razoc__DemonsSoulsPC.json');
    fs.writeFileSync(f, JSON.stringify(list));
    const t = new Date(Date.now() - ageMs);
    fs.utimesSync(f, t, t);
  };
  fs.writeFileSync(path.join(root, 'cache', 'pc-catalog.json'), JSON.stringify({ apps: [{ id: 'demonssoulspc', cover: 'https://recompstore.com/media/ds.jpg', blurb: 'Port nativo', about: { platforms: ['PlayStation 5'], genres: ['RPG'], released: '2020-11-12' } }] }));
  return { ...s, exe, root, data, write, releases };
}

test('recomp: the releases RecompLauncher cached mark the update, announced once; the catalog fills the page', async () => {
  const s = rlSandbox();
  try {
    s.write();
    s.releases([{ tag_name: 'v0.2.8', published_at: '2026-11-29T00:00:00Z' }, { tag_name: 'v0.2.7', published_at: '2026-11-20T00:00:00Z' }]);
    const notes = [];
    const m = createRecompLauncher({ root: s.root, dataDir: s.data, read: readLibrary, notify: n => notes.push(n), ...quiet });
    await m.refresh();
    const g = m.entries()[0];
    assert.deepEqual([g.version, g.latest, g.update], ['0.2.7', 'v0.2.8', true]);
    assert.deepEqual(g.catalog.platforms, ['PlayStation 5']);
    assert.equal(g.sessions, undefined); // the big lists stay inside the module
    assert.deepEqual(notes.map(n => [n.kind, n.games && n.games.length]), [['many', 1]]);
    await m.refresh({ force: true });
    assert.equal(notes.length, 1); // the same version is not announced again
    m.stop();
  } finally { s.cleanup(); }
});

test('recomp: an old cache asks GitHub (ETag kept), never during a game, and not again for 6 h', async () => {
  const s = rlSandbox();
  try {
    s.write();
    s.releases([{ tag_name: 'v0.2.7', published_at: '2026-11-20T00:00:00Z' }], 7 * 3600 * 1000); // 7 h old
    const notes = [];
    let running = true, calls = 0;
    const fetchFn = async () => { calls++; return res(200, [{ tag_name: 'v0.2.9', published_at: '2026-11-30T00:00:00Z' }, { tag_name: 'v0.2.7', published_at: '2026-11-20T00:00:00Z' }], { etag: 'X' }); };
    const m = createRecompLauncher({ root: s.root, dataDir: s.data, read: readLibrary, fetchFn, isGameRunning: () => running, notify: n => notes.push(n), ...quiet });
    await m.refresh();
    assert.equal(m.entries()[0].update, false);
    assert.equal(await m.checkRemote(), 0); // a game is running: nothing asked
    assert.equal(calls, 0);
    running = false;
    assert.equal(await m.checkRemote(), 1);
    assert.equal(m.entries()[0].latest, 'v0.2.9');
    assert.equal(notes.length, 1);
    assert.equal(await m.checkRemote(), 0);
    await m.stop();
    const saved = JSON.parse(fs.readFileSync(path.join(s.data, 'recomp-state.json'), 'utf8'));
    assert.equal(saved.gh['Razoc/DemonsSoulsPC'].etag, 'X');
    assert.equal(saved.notified['rl-demonssoulspc'], 'v0.2.9');
  } finally { s.cleanup(); }
});

test('recomp: more than three new versions at once become a single notice', async () => {
  const s = sandbox();
  try {
    const root = path.join(s.dir, 'rl');
    fs.mkdirSync(path.join(root, 'cache', 'releases'), { recursive: true });
    const installed = {};
    for (const n of [1, 2, 3, 4]) {
      const exe = s.mk(`g${n}\\G.exe`);
      installed['g' + n] = entry({ id: 'g' + n, name: 'Jogo ' + n, repo: `o/g${n}`, tag: 'v1', path: path.dirname(exe), exe: 'G.exe' });
      fs.writeFileSync(path.join(root, 'cache', 'releases', `o__g${n}.json`), JSON.stringify([{ tag_name: 'v2' }, { tag_name: 'v1' }]));
    }
    fs.writeFileSync(path.join(root, 'library.json'), JSON.stringify({ format: 4, installed }));
    const notes = [];
    const m = createRecompLauncher({ root, read: readLibrary, notify: n => notes.push(n), ...quiet });
    await m.refresh();
    assert.deepEqual(notes.map(n => [n.kind, n.games && n.games.length]), [['many', 4]]);
  } finally { s.cleanup(); }
});

test('recomp: the catalog cover is downloaded once into userData and served from memory', async () => {
  const s = rlSandbox();
  try {
    s.write();
    let calls = 0;
    const fetchFn = async url => { calls++; return res(200, jpeg(), { url }); };
    const m = createRecompLauncher({ root: s.root, dataDir: s.data, read: readLibrary, fetchFn, ...quiet });
    await m.refresh();
    assert.equal(m.coverFor('rl-demonssoulspc'), null);
    assert.equal(await m.syncCovers(), 1);
    const f = m.coverFor('rl-demonssoulspc');
    assert.ok(f && f.startsWith(path.join(s.data, 'recomp-covers')) && fs.existsSync(f), f);
    assert.equal(m.entries()[0].coverFile, f);
    assert.equal(await m.syncCovers(), 0);
    assert.equal(calls, 1);
    m.stop();
  } finally { s.cleanup(); }
});

test('recomp: sessions are handed over with ms timestamps; openLauncher finds the exe beside the library', async () => {
  const s = rlSandbox();
  try {
    s.write();
    const handed = [], launched = [];
    const m = createRecompLauncher({ root: s.root, dataDir: s.data, read: readLibrary, onSessions: l => handed.push(...l), launch: exe => launched.push(exe), env: {}, ...quiet });
    await m.refresh();
    assert.deepEqual(handed[0].sessions, [[1795660000000, 600]]);
    assert.equal((await m.openLauncher()).ok, false); // not installed in this sandbox
    const exe = s.mk('RecompLauncher\\recomplauncher.exe');
    assert.deepEqual(await m.openLauncher(), { ok: true });
    assert.deepEqual(launched, [exe]);
    m.stop();
  } finally { s.cleanup(); }
});
