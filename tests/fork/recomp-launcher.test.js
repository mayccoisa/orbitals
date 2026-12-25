'use strict';
// [FORK] recomp-launcher.js (docs/RECOMP-LAUNCHER-PLAN.md slice 1): RecompLauncher's library.json becomes the
// Recompilações shelf, read only, parsed off the main thread and only again when the file changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRecompLauncher, parseLibrary, readLibrary } = require('../../main/fork/recomp-launcher');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-recomp-'));
  const lib = path.join(dir, 'Recomp Launcher');
  const mk = (rel, body = 'MZ') => { const p = path.join(lib, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
  return { dir, lib, mk, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const entry = (o = {}) => ({ id: 'demonssoulspc', name: "Demon's Souls PC", repo: 'Razoc/DemonsSoulsPC', tag: 'v0.2.7', version: '0.2.7', path: 'J:\\Recomp Launcher\\demonssoulspc', exe: 'DemonsSoulsPC.exe', played_secs: 7276, last_played: 1795865916, args: '', ...o });

test('recomp: format 4 entries become shelf games with id, title, version and the program path', () => {
  const r = parseLibrary({ format: 4, settings: { library_dir: 'J:\\Recomp Launcher' }, installed: {
    demonssoulspc: entry(),
    dkb: entry({ id: 'dkb-pc-recomp', name: 'DKB', exe: 'J:\\Outra pasta\\dkb.exe', path: 'J:\\Recomp Launcher\\dkb-pc-recomp' })
  } });
  assert.equal(r.ok, true);
  assert.equal(r.libraryDir, 'J:\\Recomp Launcher');
  const ds = r.games.find(g => g.key === 'demonssoulspc');
  assert.deepEqual([ds.id, ds.source, ds.title, ds.version, ds.repo, ds.exe, ds.playedSecs, ds.lastPlayed],
    ['rl-demonssoulspc', 'recomp', "Demon's Souls PC", '0.2.7', 'Razoc/DemonsSoulsPC', 'J:\\Recomp Launcher\\demonssoulspc\\DemonsSoulsPC.exe', 7276, 1795865916000]);
  // an absolute exe stays as it is (RecompLauncher lets a game point at a program elsewhere)
  assert.equal(r.games.find(g => g.key === 'dkb-pc-recomp').exe, 'J:\\Outra pasta\\dkb.exe');
});

test('recomp: a game still waiting for setup (no exe, or a .bat) is kept apart, not on the shelf', () => {
  const r = parseLibrary({ format: 4, installed: {
    a: entry({ id: 'astral', exe: null }),
    b: entry({ id: 'godfather', exe: 'Build\\Play Godfather.bat' }),
    c: entry()
  } });
  assert.deepEqual(r.games.map(g => g.key), ['demonssoulspc']);
  assert.deepEqual(r.needsSetup.map(g => g.key).sort(), ['astral', 'godfather']);
});

test('recomp: an unknown format, junk entries and a relative folder are refused without throwing', () => {
  assert.equal(parseLibrary({ format: 5, installed: { a: entry() } }).ok, false);
  assert.equal(parseLibrary(null).ok, false);
  assert.equal(parseLibrary('x').ok, false);
  const r = parseLibrary({ format: 4, installed: { a: null, b: 7, c: entry({ path: 'relativo\\pasta' }), d: entry({ id: '', name: '' }), e: entry() } });
  // c (relative folder) is refused; d (no id or name) falls back to its key
  assert.deepEqual(r.games.map(g => g.key), ['d', 'demonssoulspc']);
});

test('recomp: readLibrary drops games whose program is gone and accepts a BOM', async () => {
  const s = sandbox();
  try {
    const exe = s.mk('demonssoulspc\\DemonsSoulsPC.exe');
    const file = path.join(s.dir, 'library.json');
    fs.writeFileSync(file, '\uFEFF' + JSON.stringify({ format: 4, installed: {
      ok: entry({ path: path.dirname(exe) }),
      gone: entry({ id: 'gone', name: 'Sumiu', path: path.join(s.lib, 'gone'), exe: 'gone.exe' })
    } }));
    const r = await readLibrary(file);
    assert.deepEqual(r.games.map(g => g.title), ["Demon's Souls PC"]);
    assert.deepEqual(r.missing, ['Sumiu']);
  } finally { s.cleanup(); }
});

test('recomp: a game already built whose library entry names no program is found by its own recomplauncher.json (25/12/2026)', async () => {
  const s = sandbox();
  try {
    const manifest = (program, prepare = true) => JSON.stringify({ format: 1, ...(prepare ? { prepare: { program: ['python/python.exe'], args: [] } } : {}), start: { program } });
    const exe = s.mk('pronto\\games\\SuperMarioPartyJamboree.exe');
    s.mk('pronto\\recomplauncher.json', manifest(['games/SuperMarioPartyJamboree.exe', 'games/SuperMarioPartyJamboree']));
    s.mk('sem-montar\\games\\jogo.exe'); s.mk('sem-montar\\recomplauncher.json', manifest(['games/jogo.exe']));
    s.mk('sem-programa\\recomplauncher.json', manifest(['games/jogo.exe']));
    s.mk('fora.exe'); s.mk('fora\\recomplauncher.json', manifest(['../fora.exe']));
    s.mk('bat\\Jogar.bat'); s.mk('bat\\recomplauncher.json', manifest(['Jogar.bat']));
    s.mk('quebrado\\recomplauncher.json', '{ "start": ');
    s.mk('com-args\\jogo.exe'); s.mk('com-args\\recomplauncher.json', JSON.stringify({ format: 1, start: { program: ['jogo.exe'], args: ['--play'] } }));
    s.mk('so-instalador\\Setup.exe'); s.mk('so-instalador\\recomplauncher.json', manifest(['jogo.exe', 'Setup.exe']));
    s.mk('args-texto\\jogo.exe'); s.mk('args-texto\\recomplauncher.json', JSON.stringify({ format: 1, start: { program: ['jogo.exe'], args: '--x' } }));
    s.mk('preparo-torto\\jogo.exe'); s.mk('preparo-torto\\recomplauncher.json', JSON.stringify({ format: 1, prepare: { program: 'p.exe' }, start: { program: ['jogo.exe'] } }));
    s.mk('sem-preparo\\jogo.exe'); s.mk('sem-preparo\\recomplauncher.json', manifest(['jogo.exe'], false));
    const e = (id, set_up) => entry({ id, name: id, path: path.join(s.lib, id), exe: null, set_up });
    const file = path.join(s.dir, 'library.json');
    fs.writeFileSync(file, JSON.stringify({ format: 4, installed: {
      a: { ...e('pronto', 'v0.4.18'), args: '--tela-cheia' }, b: e('sem-montar', null), c: e('sem-programa', 'v1'), d: e('fora', 'v1'), f: e('bat', 'v1'), g: e('quebrado', 'v1'), h: e('sem-preparo', null), i: e('com-args', null), j: e('so-instalador', 'v1'), k: e('args-texto', null), l: e('preparo-torto', null)
    } }));
    const r = await readLibrary(file);
    assert.deepEqual(r.games.map(g => g.key), ['pronto', 'sem-preparo']);
    assert.equal(r.games[0].exe, exe);
    assert.deepEqual([r.games[0].id, r.games[0].args], ['rl-pronto', '--tela-cheia'], 'os argumentos escolhidos no RecompLauncher vão junto');
    assert.deepEqual(r.needsSetup.map(g => g.key).sort(), ['args-texto', 'bat', 'com-args', 'fora', 'preparo-torto', 'quebrado', 'sem-montar', 'sem-programa', 'so-instalador']);
    assert.deepEqual(r.missing, []);
  } finally { s.cleanup(); }
});

test('recomp: the manager reads again only when the file changes, and hides games another source shows', async () => {
  const s = sandbox();
  try {
    const exe = s.mk('demonssoulspc\\DemonsSoulsPC.exe');
    const file = path.join(s.dir, 'library.json');
    const write = installed => fs.writeFileSync(file, JSON.stringify({ format: 4, installed }));
    write({ a: entry({ path: path.dirname(exe) }) });
    let reads = 0, changes = 0;
    const m = createRecompLauncher({ root: s.dir, read: f => { reads++; return readLibrary(f); }, onChanged: () => changes++, setTimer: () => null, clearTimer: () => {} });
    assert.equal(await m.refresh(), true);
    assert.equal(await m.refresh(), false); // same size and date: no second read
    assert.equal(reads, 1);
    assert.equal(m.entries().length, 1);
    assert.equal(m.entries([{ exe: exe.toUpperCase() }]).length, 0); // Quiver already shows this program
    const later = new Date(Date.now() + 5000);
    write({ a: entry({ path: path.dirname(exe), name: 'Demon Souls (renomeado)' }) });
    fs.utimesSync(file, later, later);
    assert.equal(await m.refresh(), true);
    assert.equal(m.entries()[0].title, 'Demon Souls (renomeado)');
    fs.rmSync(file);
    assert.equal(await m.refresh(), true); // RecompLauncher uninstalled: the shelf empties
    assert.deepEqual(m.entries(), []);
    assert.equal(changes, 3);
  } finally { s.cleanup(); }
});

test('recomp: a broken file is logged, not thrown, and an empty root does nothing', async () => {
  const s = sandbox();
  try {
    fs.writeFileSync(path.join(s.dir, 'library.json'), '{"format":4,"installed":{'); // cut mid-write
    const logs = [];
    const m = createRecompLauncher({ root: s.dir, read: readLibrary, log: (...a) => logs.push(a.join(' ')), setTimer: () => null, clearTimer: () => {} });
    assert.equal(await m.refresh(), false);
    assert.ok(logs.some(l => l.includes('[fork:recomp]')), logs.join('\n'));
    assert.deepEqual(m.entries(), []);
    assert.equal(await createRecompLauncher({ root: '' }).refresh(), false);
  } finally { s.cleanup(); }
});

test('recomp: the worker thread parses the file off the main thread', async () => {
  const s = sandbox();
  try {
    const exe = s.mk('x\\Game.exe');
    fs.writeFileSync(path.join(s.dir, 'library.json'), JSON.stringify({ format: 4, installed: { a: entry({ path: path.dirname(exe), exe: 'Game.exe' }) } }));
    const m = createRecompLauncher({ root: s.dir, setTimer: () => null, clearTimer: () => {} }); // default reader = the worker
    assert.equal(await m.refresh(), true);
    assert.equal(m.entries()[0].exe, exe);
  } finally { s.cleanup(); }
});
