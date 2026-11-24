'use strict';
// [FORK] A semente deve produzir dados reais para as APIs, sem duplicar recursos ao repetir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createAchievementsManager } = require('../../main/fork/achievements');
const { createCapturesManager } = require('../../main/fork/captures');
const run = promisify(execFile);

test('semente: duas execuções mantêm jogos, conquistas, capturas e saves vinculados', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-semente-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const seed = path.resolve(__dirname, '../../scripts/dev-seed.js');
  const json = async name => JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
  await run(process.execPath, [seed, dir]);
  const first = await json('achievements.json');
  await run(process.execPath, [seed, dir]);
  const second = await json('achievements.json');
  assert.equal(second.games.length, 24);
  const metadata = await json('igdb-info/index.json');
  assert.equal(Object.keys(metadata.games).length, 24);
  assert.ok(Object.values(metadata.games).every(x => x.i.overview && x.i.genres && x.i.dev));
  for (const game of second.games) {
    const file = game.libraryId.slice(game.libraryId.indexOf(':') + 1);
    const videoDir = path.join(path.dirname(file), 'videos');
    const videos = await fs.readdir(videoDir);
    assert.equal(videos.filter(x => x === path.parse(file).name + '.webm').length, 1);
  }
  assert.deepEqual(second.games.map(g => g.libraryId), first.games.map(g => g.libraryId));
  assert.equal(new Set(second.games.map(g => g.key)).size, 24);
  const achievements = createAchievementsManager({ dataDir: dir });
  // Funciona antes de receber as estantes, como no primeiro quadro do Início.
  const game = await achievements.game(second.games[13].libraryId);
  assert.equal(game.earned, 19);
  assert.equal(game.total, 20);
  assert.ok(game.achievements[0].icon.endsWith('.png'));
  assert.equal((await achievements.list({ status: 'completed' })).summary.completed, 1);
  assert.ok(second.games.some(g => g.achievements.every(a => !a.unlocked)));
  const captureConfig = await json('captures-config.json');
  const normal = createCapturesManager({ dataDir: dir, log: () => {}, getShelves: () => [], getSessions: () => [] });
  assert.equal(normal.getAllowedRoots().length, 0, 'dados do app seguem protegidos em produção');
  const previous = process.env.ORBITALS_DATA_DIR;
  process.env.ORBITALS_DATA_DIR = dir;
  const isolated = createCapturesManager({ dataDir: dir, log: () => {}, getShelves: () => [], getSessions: () => [], fileUrl: p => p });
  if (previous === undefined) delete process.env.ORBITALS_DATA_DIR; else process.env.ORBITALS_DATA_DIR = previous;
  assert.ok(isolated.getAllowedRoots().every(root => root === captureConfig.destinationFolder));
  const gallery = await isolated.listGallery({ game: second.games[13].title });
  assert.equal(gallery.totalCount, 60);
  assert.equal(gallery.totalFiltered, 2);
  assert.ok(gallery.items.every(item => item.game === second.games[13].title && !item.pending));
  const vault = await json('save-vault.json');
  assert.equal(Object.keys(vault.entries).length, 24);
  const entry = vault.entries[second.games[13].libraryId];
  const copies = (await fs.readdir(path.join(dir, 'save-vault', entry.slug))).filter(f => f.endsWith('.zip'));
  assert.equal(copies.length, 2);
  const zip = await fs.readFile(path.join(dir, 'save-vault', entry.slug, copies[0]));
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const png = await fs.readFile(gallery.items[0].path);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
});
