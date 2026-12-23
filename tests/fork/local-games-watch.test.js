'use strict';
// [FORK] Jogos Locais: which exe stands for a game, dangerous folders refused, the folder watcher (new games become
// one notification, nothing imported on its own) and the platform offered in the Console before it has games.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const { createLocalLibraryManager } = require('../../main/fork/local-library');
const { createLocalWatcher } = require('../../main/fork/local-watch');
const lib = require('../../renderer/fork/theme/console-library');

const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orb-local-'));
// sem local-library.json o gerenciador importa as pastas do Playnite desta máquina: o teste começa sempre vazio
const emptyData = tmp => { const d = path.join(tmp, 'data'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'local-library.json'), '{}'); return d; };
const touch = (file, bytes = 10) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.alloc(bytes)); };
const wait = ms => new Promise(r => setTimeout(r, ms));

test('local games: a folder named Tools/Media/Update no longer hides its game; the exe named like the folder wins', async () => {
  const tmp = mkTemp();
  const games = path.join(tmp, 'Jogos');
  try {
    touch(path.join(games, 'Media Fan Game', 'Game.exe'));
    touch(path.join(games, 'Update Tools Saga', 'Saga.exe'));
    touch(path.join(games, 'Hollow Knight', 'hollow_knight.exe'), 100);
    touch(path.join(games, 'Hollow Knight', 'launcher.exe'), 5000); // bigger, but not the game
    touch(path.join(games, 'Hollow Knight', 'UnityCrashHandler64.exe'), 9000);
    touch(path.join(games, 'Hades II', 'Ship', 'Hades2.exe'));
    const m = createLocalLibraryManager({ dataDir: emptyData(tmp), log: () => {} });
    await m.addFolder(games);
    const r = await m.scanNow();
    const byName = Object.fromEntries(r.found.map(g => [g.nome, path.basename(g.caminhoExe)]));
    assert.deepEqual(byName, { 'Hades II': 'Hades2.exe', 'Hollow Knight': 'hollow_knight.exe', 'Media Fan Game': 'Game.exe', 'Update Tools Saga': 'Saga.exe' });
    const { isExplosiveFile } = m._internal;
    assert.equal(isExplosiveFile('D:\\Tools\\Jogo\\Jogo.exe'), false);
    assert.equal(isExplosiveFile('D:\\Jogos\\Jogo\\unins000.exe'), true);
    await m.flush();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('local games: a whole disk or Windows is refused with the reason; a games folder is accepted', { skip: process.platform !== 'win32' }, async () => {
  const tmp = mkTemp();
  try {
    const m = createLocalLibraryManager({ dataDir: emptyData(tmp), log: () => {} });
    await assert.rejects(() => m.addFolder('C:\\'), e => e.code === 'DANGEROUS_FOLDER' && /raiz de um disco/.test(e.message));
    await assert.rejects(() => m.addFolder(process.env.SystemRoot || 'C:\\Windows'), e => e.code === 'DANGEROUS_FOLDER');
    const st = await m.addFolder(path.join(tmp, 'Jogos'));
    assert.deepEqual(st.pastas, [path.join(tmp, 'Jogos')]);
    await m.flush();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

function fakeWatchers() {
  const list = [];
  const missing = new Set();
  const impl = (dir, opts, cb) => {
    if (missing.has(dir)) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    const w = new EventEmitter();
    w.dir = dir; w.opts = opts; w.fire = (name = 'Celeste') => cb('rename', name); w.closed = false; w.close = () => { w.closed = true; };
    list.push(w);
    return w;
  };
  return { list, missing, impl };
}

test('local watcher: changes settle, then one scan; each new game is announced once; nothing during a game', async () => {
  const fw = fakeWatchers();
  let found = [];
  let scans = 0;
  let gameOn = false;
  const announced = [];
  // PC ocupado atrasa os relógios: o que deve acontecer é esperado até acontecer; o que não deve tem uma folga bem maior que o debounce
  const ate = async ok => { for (let k = 0; k < 400 && !ok(); k++) await wait(10); };
  const CALMA = 500;
  const w = createLocalWatcher({
    getFolders: () => ['D:\\Jogos'],
    scan: async () => { scans++; return { found }; },
    isGameRunning: () => gameOn,
    onNewGames: l => announced.push(l.map(g => g.nome)),
    watchImpl: fw.impl, debounceMs: 200, bootDelayMs: 100000, retryMs: 200, platform: 'win32'
  });
  w.start();
  try {
    assert.equal(fw.list.length, 1);
    assert.equal(fw.list[0].opts.recursive, true);

    // a copy fires many events: only one scan after they stop
    found = [{ nome: 'Celeste', pastaRaiz: 'D:\\Jogos\\Celeste', jaExiste: false }, { nome: 'Velho', pastaRaiz: 'D:\\Jogos\\Velho', jaExiste: true }];
    for (let i = 0; i < 5; i++) { fw.list[0].fire(); await wait(5); }
    await ate(() => announced.length === 1); await wait(CALMA);
    assert.equal(scans, 1);
    assert.deepEqual(announced, [['Celeste']], 'already imported games are not announced');

    // a game writing saves, logs or shader cache in its own folder does not cause a scan
    const quiet = scans;
    fw.list[0].fire('Velho\\save01.dat'); fw.list[0].fire('Velho\\shaders\\cache.bin'); fw.list[0].fire('Velho\\log.txt');
    await wait(CALMA);
    assert.equal(scans, quiet);

    // the same game is not announced again; a second new one is
    found = [...found, { nome: 'Hades', pastaRaiz: 'D:\\Jogos\\Hades', jaExiste: false }];
    fw.list[0].fire(); await ate(() => announced.length === 2);
    assert.deepEqual(announced, [['Celeste'], ['Hades']]);

    // during a game the scan waits (retryMs) and runs after it closes
    gameOn = true;
    found = [...found, { nome: 'Ori', pastaRaiz: 'D:\\Jogos\\Ori', jaExiste: false }];
    const before = scans;
    fw.list[0].fire(); await wait(CALMA);
    assert.equal(scans, before, 'no scan while a game runs');
    gameOn = false;
    await ate(() => announced.length === 3);
    assert.deepEqual(announced[announced.length - 1], ['Ori']);
  } finally {
    w.stop();
  }
  assert.equal(fw.list[0].closed, true, 'stop closes the watchers');
});

test('local watcher: a folder on a missing drive is watched once it comes back; removed folders stop being watched', async () => {
  const fw = fakeWatchers();
  let folders = ['E:\\Jogos', 'D:\\Jogos'];
  fw.missing.add('E:\\Jogos');
  const w = createLocalWatcher({
    getFolders: () => folders, scan: async () => ({ found: [] }),
    watchImpl: fw.impl, debounceMs: 10, bootDelayMs: 10000, retryMs: 20, platform: 'win32'
  });
  w.start();
  try {
    assert.deepEqual(w._watched(), ['d:\\jogos']);
    fw.missing.delete('E:\\Jogos');
    await wait(50);
    assert.deepEqual(w._watched().sort(), ['d:\\jogos', 'e:\\jogos']);
    folders = ['D:\\Jogos'];
    w.refresh();
    assert.deepEqual(w._watched(), ['d:\\jogos']);
  } finally {
    w.stop();
  }
});

test('console library: Jogos Locais keeps its place in "No PC" with no game yet; other empty platforms do not', () => {
  const groups = lib.orderSpines([
    { id: 'local', name: 'Jogos Locais', games: [] },
    { id: 'ps2', games: [] },
    { id: 'pc', games: [{ id: 'a' }] }
  ], {}, {});
  const pc = groups.find(g => g.id === 'pc');
  assert.deepEqual(pc.items.map(p => p.id).sort(), ['local', 'pc']);
  assert.equal(groups.some(g => g.items.some(p => p.id === 'ps2')), false);
});
