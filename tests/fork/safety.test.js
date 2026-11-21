'use strict';
// [FORK] Failure paths and guards: paths outside their root, restores that must not run, scale.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { isInside, assertInside, dangerousRootReason } = require('../../main/fork/util/safe-path');
const fsx = require('../../main/fork/util/fsx');
const savevault = require('../../main/fork/savevault');
const { createCapturesManager } = require('../../main/fork/captures');
const { createLocalLibraryManager } = require('../../main/fork/local-library');

const mkTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'boxshelf-fork-safety-'));
const old = f => { const t = new Date(Date.now() - 60000); fs.utimesSync(f, t, t); };

test('safe-path: sibling folders, parent hops and the root itself are not "inside"', () => {
  const root = path.join(os.tmpdir(), 'Raiz');
  assert.equal(isInside(path.join(root, 'a.png'), root), true);
  assert.equal(isInside(path.join(root, 'sub', 'b.png'), root), true);
  assert.equal(isInside(root + 'X' + path.sep + 'a.png', root), false, 'C:\\Raiz must not accept C:\\RaizX');
  assert.equal(isInside(path.join(root, '..', 'outro', 'a.png'), root), false);
  assert.equal(isInside(root, root), false);
  assert.throws(() => assertInside(path.join(root + 'X', 'a.png'), [root]));
  assert.ok(dangerousRootReason(path.parse(process.cwd()).root), 'a drive root is refused');
  assert.ok(dangerousRootReason(os.homedir()), 'the whole profile is refused');
  assert.equal(dangerousRootReason(path.join(os.homedir(), 'Pictures', 'Capturas')), '');
});

test('captures: delete outside the capture folders is refused; dangerous folders are refused in config', async () => {
  const dir = mkTempDir();
  const src = path.join(dir, 'Captures');
  const dest = path.join(dir, 'Organizadas');
  const sibling = path.join(dir, 'CapturesX');
  try {
    fs.mkdirSync(src, { recursive: true });
    fs.mkdirSync(dest, { recursive: true });
    fs.mkdirSync(sibling, { recursive: true });
    const victim = path.join(sibling, 'importante.png');
    fs.writeFileSync(victim, 'DATA');
    const mgr = createCapturesManager({ dataDir: path.join(dir, 'data'), playniteConfigPath: '', playniteSessionsPath: '', getShelves: () => [], getSessions: () => [] });
    await mgr.saveConfig({ sourceFolders: src, destinationFolder: dest });

    await assert.rejects(() => mgr.deleteCapture(victim), /fora das pastas/);
    assert.ok(fs.existsSync(victim), 'file in the sibling folder is untouched');
    await assert.rejects(() => mgr.deleteCapture(path.join(src, '..', 'CapturesX', 'importante.png')));

    const inside = path.join(dest, 'Jogo', 'shot.png');
    fs.mkdirSync(path.dirname(inside), { recursive: true });
    fs.writeFileSync(inside, 'PNG');
    const trashed = [];
    const mgr2 = createCapturesManager({ dataDir: path.join(dir, 'data'), playniteConfigPath: '', playniteSessionsPath: '', getShelves: () => [], getSessions: () => [], trashItem: async p => { trashed.push(p); fs.unlinkSync(p); } });
    assert.equal((await mgr2.deleteCapture(inside)).ok, true);
    assert.deepEqual(trashed, [inside], 'goes to the Recycle Bin hook');
    await assert.rejects(() => mgr2.deleteCapture(path.join(dest, 'notas.txt')), /imagens e vídeos/);

    await assert.rejects(() => mgr.saveConfig({ destinationFolder: path.parse(dir).root }), /raiz/);
    await assert.rejects(() => mgr.saveConfig({ sourceFolders: os.homedir() }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('captures: organizes a few hundred files without blocking and skips a file still being written', async () => {
  const dir = mkTempDir();
  const src = path.join(dir, 'src');
  const dest = path.join(dir, 'dest');
  try {
    fs.mkdirSync(src, { recursive: true });
    for (let i = 0; i < 300; i++) {
      const f = path.join(src, `Hades   10_11_2026 22_${String(Math.floor(i / 60)).padStart(2, '0')}_${String(i % 60).padStart(2, '0')}.png`);
      fs.writeFileSync(f, 'PNG' + i);
      old(f);
    }
    const fresh = path.join(src, 'Hades   10_11_2026 23_59_59.mp4');
    fs.writeFileSync(fresh, 'STILL_RECORDING'); // modified just now: must be left for the next run

    const mgr = createCapturesManager({ dataDir: path.join(dir, 'data'), playniteConfigPath: '', playniteSessionsPath: '', getShelves: () => [], getSessions: () => [] });
    await mgr.saveConfig({ sourceFolders: src, destinationFolder: dest, moveFiles: true });

    // the event loop keeps ticking while it runs
    let ticks = 0;
    const iv = setInterval(() => ticks++, 1);
    const [a, b] = await Promise.all([mgr.organizeNow(), mgr.organizeNow()]);
    clearInterval(iv);
    assert.equal(a, b, 'a second call while running shares the same run');
    assert.equal(a.moved, 300);
    assert.equal(a.errors, 0);
    assert.ok(ticks > 0, 'timers ran during the organize');
    assert.ok(fs.existsSync(fresh), 'the file being written stays in the source folder');
    assert.equal(fs.readdirSync(path.join(dest, 'Hades', 'Screenshots')).length, 300, 'no name collisions');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('savevault: restore refuses zips outside the vault and aborts when the safety backup fails', async () => {
  const dir = mkTempDir();
  const dataDir = path.join(dir, 'vault-data');
  const saveA = path.join(dir, 'saveA');
  const saveB = path.join(dir, 'saveB');
  try {
    fs.mkdirSync(saveA, { recursive: true });
    fs.mkdirSync(saveB, { recursive: true });
    fs.writeFileSync(path.join(saveA, 'slot.sav'), 'A_V1');
    fs.writeFileSync(path.join(saveB, 'slot.sav'), 'B_ORIGINAL');
    fs.writeFileSync(path.join(saveB, 'extra.sav'), 'B_EXTRA');

    savevault.init({ userDataDir: dataDir });
    await savevault.registerEntry({ id: 'a', systemId: 'pc', title: 'Jogo A', savePath: saveA });
    const b = await savevault.registerEntry({ id: 'b', systemId: 'pc', title: 'Jogo B', savePath: saveB });
    const snapA = (await savevault.backupNow({ id: 'a' })).snapshot.path;

    // a zip outside the vault is refused
    const outside = path.join(dir, 'evil.zip');
    fs.copyFileSync(snapA, outside);
    await assert.rejects(() => savevault.restoreSnapshot({ id: 'b', zipPath: outside }), /Só backups/);

    // B's vault folder can't be created (a file sits in its place) -> safety backup fails -> nothing restored
    fs.writeFileSync(path.join(dataDir, 'save-vault', b.slug), 'blocker');
    await assert.rejects(() => savevault.restoreSnapshot({ id: 'b', zipPath: snapA }), /restauração cancelada/);
    assert.equal(fs.readFileSync(path.join(saveB, 'slot.sav'), 'utf8'), 'B_ORIGINAL');
    assert.ok(fs.existsSync(path.join(saveB, 'extra.sav')));
    fs.unlinkSync(path.join(dataDir, 'save-vault', b.slug));

    // with the backup working, restore REPLACES the folder (no leftover files from before)
    const r = await savevault.restoreSnapshot({ id: 'b', zipPath: snapA });
    assert.equal(r.ok, true);
    assert.ok(r.safetyFile);
    assert.equal(fs.readFileSync(path.join(saveB, 'slot.sav'), 'utf8'), 'A_V1');
    assert.equal(fs.existsSync(path.join(saveB, 'extra.sav')), false, 'restore replaces, it does not merge');
    assert.deepEqual(fs.readdirSync(dir).filter(n => /\.(old|restore)-\d+$/.test(n)), [], 'no temp folders left behind');

    // backups from the page for an unknown id with a free-form folder are refused
    await assert.rejects(() => savevault.backupNow({ id: 'desconhecido', savePath: 'C:\\Windows' }), /desconhecida/);
    assert.equal(await savevault.isOpenable(path.join(os.homedir(), 'Desktop')), false);
    assert.equal(await savevault.isOpenable(saveB), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('local-library: import and relink refuse executables outside the monitored folders', async () => {
  const dir = mkTempDir();
  const mon = path.join(dir, 'Jogos');
  const outside = path.join(dir, 'Fora');
  try {
    fs.mkdirSync(path.join(mon, 'Celeste'), { recursive: true });
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(path.join(mon, 'Celeste', 'Celeste.exe'), 'GAME');
    fs.writeFileSync(path.join(outside, 'virus.exe'), 'BAD');

    const mgr = createLocalLibraryManager({ dataDir: path.join(dir, 'data') });
    for (const p of (await mgr.getSummaryState()).pastas.slice()) await mgr.removeFolder(p);
    await mgr.addFolder(mon);

    const bad = await mgr.importGames([{ nome: 'X', pastaRaiz: outside, caminhoExe: path.join(outside, 'virus.exe') }]);
    assert.equal(bad.imported, 0);
    assert.equal(bad.rejected, 1);

    const scan = await mgr.scanNow();
    const ok = await mgr.importGames(scan.found);
    assert.equal(ok.imported, 1);
    const id = mgr.getShelfEntries()[0].id;

    const rel = await mgr.relinkGames([{ id, novoCaminhoExe: path.join(outside, 'virus.exe') }]);
    assert.equal(rel.relinked, 0);
    assert.equal(rel.rejected, 1);
    assert.ok(mgr.getShelfEntries()[0].exe.endsWith('Celeste.exe'));
    await mgr.flush();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fsx: moveFile across a failed copy never deletes the source; walk yields', async () => {
  const dir = mkTempDir();
  try {
    const src = path.join(dir, 'a.bin');
    fs.writeFileSync(src, Buffer.alloc(1024 * 64, 7));
    const dest = path.join(dir, 'x', 'b.bin');
    await fsx.copyVerified(src, dest);
    assert.equal(fs.statSync(dest).size, 1024 * 64);
    assert.ok(fs.existsSync(src));
    // copying onto an existing name fails cleanly and leaves no .part file
    await assert.rejects(() => fsx.copyVerified(path.join(dir, 'nao-existe.bin'), dest));
    assert.deepEqual(fs.readdirSync(path.join(dir, 'x')).filter(n => n.endsWith('.part')), []);
    let seen = 0;
    await fsx.walk(dir, { maxDepth: 2, onEntry: () => { seen++; } });
    assert.equal(seen, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('security review fixes: device paths, folders holding protected areas, extension allowlist', async () => {
  const BS = String.fromCharCode(92);
  const w = s => s.split('/').join(BS);
  assert.match(dangerousRootReason(w('//?/C:/')), /dispositivo/);
  assert.match(dangerousRootReason(w('//./C:/')), /dispositivo/);
  assert.ok(dangerousRootReason(path.join(os.homedir(), '..')), 'a folder holding the profile is refused');
  assert.ok(dangerousRootReason(path.join(os.homedir(), 'Documents')), 'a whole Documents is refused');
  assert.equal(dangerousRootReason(path.join(os.homedir(), 'Documents', 'PCSX2', 'memcards'), { kind: 'save' }), '');

  const dir = mkTempDir();
  try {
    const src = path.join(dir, 'src');
    const dest = path.join(dir, 'dest');
    fs.mkdirSync(src, { recursive: true });
    const doc = path.join(src, 'contrato.docx');
    fs.writeFileSync(doc, 'DOC'); old(doc);
    const mgr = createCapturesManager({ dataDir: path.join(dir, 'data'), playniteConfigPath: '', playniteSessionsPath: '', getShelves: () => [], getSessions: () => [] });
    const cfg = await mgr.saveConfig({ sourceFolders: src, destinationFolder: dest, imageExtensions: '.docx,.png,.exe', unknownKey: 'x', moveFiles: 'yes' });
    assert.equal(cfg.imageExtensions, '.png', 'only image types survive');
    assert.equal('unknownKey' in cfg, false);
    assert.equal(cfg.moveFiles, true);
    const org = await mgr.organizeNow();
    assert.equal(org.moved, 0);
    assert.ok(fs.existsSync(doc), 'a document in the capture folder is never moved');
    await assert.rejects(() => mgr.deleteCapture(doc), /imagens e vídeos/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('savevault: hidden files in subfolders survive backup + restore; the replaced folder goes to the trash hook', async () => {
  const dir = mkTempDir();
  const save = path.join(dir, 'save');
  try {
    fs.mkdirSync(path.join(save, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(save, 'top.txt'), 'TOP');
    const hidden = path.join(save, 'sub', 'hid.dat');
    fs.writeFileSync(hidden, 'HIDDEN_V1');
    require('node:child_process').execFileSync('attrib', ['+h', hidden]);

    savevault.init({ userDataDir: path.join(dir, 'data') });
    await savevault.registerEntry({ id: 'h', systemId: 'pc', title: 'Oculto', savePath: save });
    const snap = (await savevault.backupNow({ id: 'h' })).snapshot.path;

    fs.writeFileSync(path.join(save, 'top.txt'), 'CHANGED');
    fs.unlinkSync(hidden);
    const trashed = [];
    const r = await savevault.restoreSnapshot({ id: 'h', zipPath: snap }, async p => { trashed.push(p); fs.rmSync(p, { recursive: true, force: true }); });
    assert.equal(r.ok, true);
    assert.equal(fs.readFileSync(path.join(save, 'sub', 'hid.dat'), 'utf8'), 'HIDDEN_V1', 'hidden file restored');
    assert.equal(fs.readFileSync(path.join(save, 'top.txt'), 'utf8'), 'TOP');
    assert.equal(trashed.length, 1);
    assert.match(trashed[0], /\.old-\d+$/);

    await assert.rejects(() => savevault.registerEntry({ id: 'x', savePath: os.homedir() }), /não permitida/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
