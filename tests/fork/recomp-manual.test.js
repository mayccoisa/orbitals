'use strict';
// [FORK] recomp-manual.js (docs/RECOMP-LAUNCHER-PLAN.md slice 3): recomps kept by hand in chosen folders; a newer .zip
// is "Versão nova encontrada", and "Extrair e trocar" unpacks it next to the old folder, which is never touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { createRecompManual, parseName, cmpVersion, scanRoot, findExe, gameKey } = require('../../main/fork/recomp-manual');
const { extractZipSafe } = require('../../main/fork/auto-updater');

// a stored (uncompressed) zip, enough for extractZipSafe
function makeZip(file, entries) {
  const locals = [], centrals = [];
  let off = 0;
  for (const [name, body] of Object.entries(entries)) {
    const data = Buffer.from(body), nm = Buffer.from(name), crc = zlib.crc32(data) >>> 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, data); centrals.push(ch, nm);
    off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  fs.writeFileSync(file, Buffer.concat([...locals, cd, end]));
}

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-recompm-'));
  const root = path.join(dir, 'Recomps'), data = path.join(dir, 'orbitals');
  fs.mkdirSync(root, { recursive: true }); fs.mkdirSync(data, { recursive: true });
  const put = (rel, body = 'MZ') => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
  return { dir, root, data, put, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('recomp manual: names give the game and the version, noise around them is dropped', () => {
  assert.deepEqual(parseName('OrbitalsPCRecomp-0.1.6-windows-x64.zip'), { base: 'OrbitalsPCRecomp', version: '0.1.6', key: 'orbitalspcrecomp' });
  assert.deepEqual(parseName('OrbitalsPCRecomp-0.1.5'), { base: 'OrbitalsPCRecomp', version: '0.1.5', key: 'orbitalspcrecomp' });
  assert.equal(parseName('13.Sentinels.Aegis.Rim-P2P').version, '');
  assert.equal(parseName('13.Sentinels.Aegis.Rim-P2P').key, '13sentinelsaegisrim');
  assert.equal(parseName('Castlevania - Grimoire of Souls - Native PC - 1.0.11').version, '1.0.11');
  assert.ok(cmpVersion('0.1.10', '0.1.9') > 0);
  assert.ok(cmpVersion('1.0', '1.0.0') === 0);
});

test('recomp manual: the program is the manifest one, else the closest to the top, never a tool', async () => {
  const s = sandbox();
  try {
    s.put('A\\bin\\zig.exe', 'x'.repeat(5000));
    s.put('A\\game.exe', 'x'.repeat(10));
    assert.equal(path.basename(await findExe(path.join(s.root, 'A'))), 'game.exe');
    s.put('B\\wonder-launcher.exe', 'x'.repeat(50));
    s.put('B\\wonder.exe', 'x'.repeat(10));
    s.put('B\\recomplauncher.json', JSON.stringify({ start: { program: ['wonder.exe'] } }));
    assert.equal(path.basename(await findExe(path.join(s.root, 'B'))), 'wonder.exe');
    s.put('C\\recomplauncher.json', JSON.stringify({ start: { program: ['..\\..\\evil.exe'] } })); // outside: ignored
    s.put('C\\c.exe');
    assert.equal(path.basename(await findExe(path.join(s.root, 'C'))), 'c.exe');
  } finally { s.cleanup(); }
});

test('recomp manual: the highest folder is the game and a newer .zip is its update', async () => {
  const s = sandbox();
  try {
    s.put('Jogo-0.1.4\\Jogo.exe');
    s.put('Jogo-0.1.5\\Jogo.exe');
    s.put('Jogo-0.1.6-windows-x64.zip', 'zip');
    s.put('Jogo-0.1.3.zip', 'old');
    s.put('Outro.P2P\\Outro.exe');
    s.put('SoZip-1.0.zip', 'zip'); // never unpacked here: not a shelf game
    const { games } = await scanRoot(s.root);
    const j = games.find(g => g.key === 'jogo');
    assert.deepEqual([j.version, j.latest, j.update, path.basename(j.updateFile), path.basename(j.dir)], ['0.1.5', '0.1.6', true, 'Jogo-0.1.6-windows-x64.zip', 'Jogo-0.1.5']);
    assert.equal(games.find(g => g.key === 'outro').update, false);
    assert.equal(games.length, 2);
  } finally { s.cleanup(); }
});

test('recomp manual: Extrair e trocar unpacks next to the old folder, carries saves, announces, and Desfazer goes back', async () => {
  const s = sandbox();
  try {
    s.put('Jogo-0.1.5\\Jogo.exe', 'old exe');
    s.put('Jogo-0.1.5\\saves\\slot1.sav', 'progresso');
    s.put('Jogo-0.1.5\\settings.ini', 'res=4k');
    makeZip(path.join(s.root, 'Jogo-0.1.6.zip'), { 'Jogo-0.1.6/Jogo.exe': 'new exe', 'Jogo-0.1.6/settings.ini': 'default' });
    const notes = [];
    const m = createRecompManual({ dataDir: s.data, extract: extractZipSafe, notify: n => notes.push(n) });
    await m.addDir(s.root);
    await m.scan();
    assert.deepEqual(notes.map(n => [n.kind, n.games && n.games[0] && n.games[0].latest, n.manual]), [['many', '0.1.6', true]]);
    const id = m.entries()[0].id;
    const r = await m.apply(id);
    assert.equal(r.version, '0.1.6');
    const nu = path.join(s.root, 'Jogo-0.1.6');
    assert.equal(fs.readFileSync(path.join(nu, 'Jogo.exe'), 'utf8'), 'new exe');
    assert.equal(fs.readFileSync(path.join(nu, 'saves', 'slot1.sav'), 'utf8'), 'progresso'); // saves came along
    assert.equal(fs.readFileSync(path.join(nu, 'settings.ini'), 'utf8'), 'default'); // the new version's file wins
    assert.equal(fs.readFileSync(path.join(s.root, 'Jogo-0.1.5', 'Jogo.exe'), 'utf8'), 'old exe'); // old folder untouched
    assert.ok(!fs.readdirSync(s.root).some(n => n.includes('.extraindo-')));
    assert.deepEqual([m.entries()[0].version, m.entries()[0].update], ['0.1.6', false]);
    await m.scan();
    assert.equal(notes.length, 1); // announced once
    const sw = m.swaps()[0];
    await m.undo(sw.index);
    assert.equal(m.entries()[0].version, '0.1.5');
    assert.ok(fs.readdirSync(s.root).some(n => /^Jogo-0\.1\.6\.desfeito-\d+$/.test(n))); // set aside, not deleted
    // the choices survive a restart
    const m2 = createRecompManual({ dataDir: s.data, extract: extractZipSafe });
    await m2.scan();
    assert.deepEqual(m2.dirs(), [s.root]);
    assert.equal(m2.swaps()[0].undone, true);
  } finally { s.cleanup(); }
});

test('recomp manual: refused during a game, for an unknown id, and a broken zip leaves nothing behind', async () => {
  const s = sandbox();
  try {
    s.put('Jogo-1.0\\Jogo.exe');
    fs.writeFileSync(path.join(s.root, 'Jogo-1.1.zip'), 'not a zip at all, just text '.repeat(100));
    let running = true;
    const m = createRecompManual({ dataDir: s.data, extract: extractZipSafe, isGameRunning: () => running });
    await m.addDir(s.root);
    await m.scan();
    const id = m.entries()[0].id;
    await assert.rejects(m.apply(id), /Feche o jogo/);
    running = false;
    await assert.rejects(m.apply('rm-nao-existe'), /Não há versão nova/);
    await assert.rejects(m.apply(id), /zip/i);
    assert.deepEqual(fs.readdirSync(s.root).sort(), ['Jogo-1.0', 'Jogo-1.1.zip']);
    // a zip with no program is refused too, and cleaned up
    fs.rmSync(path.join(s.root, 'Jogo-1.1.zip'));
    makeZip(path.join(s.root, 'Jogo-1.2.zip'), { 'readme.txt': 'oi' });
    await m.scan();
    await assert.rejects(m.apply(id), /não tem um programa/);
    assert.deepEqual(fs.readdirSync(s.root).sort(), ['Jogo-1.0', 'Jogo-1.2.zip']);
  } finally { s.cleanup(); }
});

test('recomp manual: a folder that is not there is refused; removing a folder only stops following it', async () => {
  const s = sandbox();
  try {
    const m = createRecompManual({ dataDir: s.data, extract: extractZipSafe });
    await assert.rejects(m.addDir(path.join(s.dir, 'nao-existe')), /não encontrada/);
    s.put('Jogo-1.0\\Jogo.exe');
    await m.addDir(s.root);
    await m.scan();
    assert.equal(m.entries().length, 1);
    await m.removeDir(s.root);
    assert.equal(m.entries().length, 0);
    assert.ok(fs.existsSync(path.join(s.root, 'Jogo-1.0', 'Jogo.exe')));
  } finally { s.cleanup(); }
});

test('recomp manual: a game RecompLauncher also has shows once, from RecompLauncher', async () => {
  // real names from the owner's PC (30/11/2026): the folder names here, the ids and titles in RecompLauncher
  assert.equal(gameKey('13 Sentinels Aegis Rim'), gameKey('13-sentinels-aegis-rim-pc'));
  assert.equal(gameKey('Astral Chain'), gameKey('astral-chain-pc-recomp'));
  assert.equal(gameKey('Metroid Dread'), gameKey('Metroid Dread Recomp'));
  assert.notEqual(gameKey('Super Mario Bros Wonder'), gameKey('Donkey Kong Bananza PC Recomp'));
  const s = sandbox();
  try {
    s.put('13.Sentinels.Aegis.Rim-P2P/13Sentinels.exe');
    s.put('Astral.Chain/AstralChain.exe');
    s.put('Super.Mario.Bros.Wonder-P2P/Wonder.exe');
    const m = createRecompManual({ dataDir: s.data, extract: extractZipSafe });
    await m.addDir(s.root);
    await m.scan();
    const launcher = [
      { source: 'recomp', key: '13-sentinels-aegis-rim-pc', title: '13 Sentinels PC', repo: 'saulob/13-sentinels-aegis-rim-pc', exe: 'J:/RL/13/game.exe' },
      { source: 'recomp', key: 'astral-chain-pc-recomp', title: 'Astral Chain Recomp', repo: 'captainj-sparrow/astral-chain-pc-recomp', exe: 'J:/RL/ac/game.exe' },
      { source: 'steam', key: 'wonder', title: 'Super Mario Bros Wonder', exe: 'C:/Steam/w.exe' }, // only RecompLauncher names hide a game
    ];
    assert.deepEqual(m.entries(launcher).map(g => g.title), ['Super Mario Bros Wonder']);
    assert.equal(m.entries([]).length, 3);
  } finally { s.cleanup(); }
});
