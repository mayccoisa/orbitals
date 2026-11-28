'use strict';
// [FORK] ludusavi-manifest.js + savevault: a Steam game's backup is recognized from Ludusavi's manifest, even when the
// save is outside Steam\userdata and the game is not installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { steamIdsForNames, topLevelKey } = require('../../main/fork/ludusavi-manifest');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ludusavi-manifest-'));
const MANIFEST = [
  '# comentário do manifesto',
  'A Plague Tale: Requiem:',
  '  files:',
  '    "<home>/Saved Games/A Plague Tale Requiem":',
  '      tags:',
  '        - save',
  '  steam:',
  '    id: 1182900',
  '"Batman: Arkham Knight":',
  '  installDir:',
  '    Batman Arkham Knight: {}',
  '  steam:',
  '    id: 208650',
  "'Assassin''s Creed Mirage':",
  '  steam:',
  '    id: 3035570',
  'Dolphin:',
  '  files:',
  '    "<home>/Documents/Dolphin Emulator": {}',
  'Jogo Sem Steam:',
  '  gog:',
  '    id: 12345',
  ''
].join('\n');

test('topLevelKey: plain, double-quoted and single-quoted keys', () => {
  assert.equal(topLevelKey('A Plague Tale: Requiem:'), 'A Plague Tale: Requiem');
  assert.equal(topLevelKey('"Batman: Arkham Knight":'), 'Batman: Arkham Knight');
  assert.equal(topLevelKey("'Assassin''s Creed Mirage':"), "Assassin's Creed Mirage");
  assert.equal(topLevelKey('  steam:'), null);
});

test('steamIdsForNames: only the wanted names, Steam ids only, cached until the manifest changes', async () => {
  const dir = tmp();
  const manifestPath = path.join(dir, 'manifest.yaml');
  const cacheFile = path.join(dir, 'ludusavi-steam-ids.json');
  fs.writeFileSync(manifestPath, MANIFEST);
  const names = ['A Plague Tale: Requiem', 'Batman: Arkham Knight', "Assassin's Creed Mirage", 'Dolphin', 'Jogo Sem Steam'];
  const ids = await steamIdsForNames(names, { manifestPath, cacheFile });
  assert.deepEqual(Object.fromEntries(ids), { 'A Plague Tale: Requiem': '1182900', 'Batman: Arkham Knight': '208650', "Assassin's Creed Mirage": '3035570' });
  assert.ok(fs.existsSync(cacheFile));

  // second call: from the cache (the manifest is replaced by garbage of the SAME size and mtime is restored)
  const st = fs.statSync(manifestPath);
  fs.writeFileSync(manifestPath, 'x'.repeat(st.size));
  fs.utimesSync(manifestPath, st.atime, st.mtime);
  const again = await steamIdsForNames(names, { manifestPath, cacheFile });
  assert.equal(again.get('Batman: Arkham Knight'), '208650', 'served from the cache');

  // a new backup name forces a new read
  fs.writeFileSync(manifestPath, MANIFEST + 'Novo Jogo:\n  steam:\n    id: 999\n');
  const more = await steamIdsForNames([...names, 'Novo Jogo'], { manifestPath, cacheFile });
  assert.equal(more.get('Novo Jogo'), '999');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('steamIdsForNames: no manifest or no names is an empty map, never an error', async () => {
  const dir = tmp();
  assert.equal((await steamIdsForNames(['X'], { manifestPath: path.join(dir, 'nao-existe.yaml') })).size, 0);
  assert.equal((await steamIdsForNames([], { manifestPath: path.join(dir, 'nao-existe.yaml') })).size, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('savevault: a backup saved in AppData of a game that is not installed becomes a Steam entry from the manifest', async () => {
  const dir = tmp();
  const backups = path.join(dir, 'ludusavi-backup');
  const game = path.join(backups, 'A Plague Tale_ Requiem');
  fs.mkdirSync(game, { recursive: true });
  fs.writeFileSync(path.join(game, 'mapping.yaml'), [
    '---', 'name: "A Plague Tale: Requiem"', 'drives:', '  drive-C: "C:"', 'backups:', '  - name: "."',
    '    when: "2026-08-19T00:17:50Z"', '    os: windows', '    files:',
    '      "C:/Users/x/Saved Games/A Plague Tale Requiem/save1.sav":', '        hash: abc', '        size: 2048', ''
  ].join('\n'));
  const manifestPath = path.join(dir, 'manifest.yaml');
  fs.writeFileSync(manifestPath, MANIFEST);
  const userData = path.join(dir, 'data');
  fs.mkdirSync(userData);

  delete require.cache[require.resolve('../../main/fork/savevault')];
  const sv = require('../../main/fork/savevault');
  sv.init({ userDataDir: userData, ludusaviDir: backups, ludusaviManifest: manifestPath, log: () => {} });
  const all = await sv.listAll(null, [], { force: true });
  const list = Array.isArray(all) ? all : (all.entries || all.list || []);
  const e = list.find(x => /Plague Tale/.test(x.title));
  assert.ok(e, 'the backup is listed: ' + JSON.stringify(list.map(x => x.title)));
  assert.equal(e.systemId, 'steam');
  assert.equal(e.storeKind, 'steam');
  assert.equal(e.steamAppId, '1182900');
  fs.rmSync(dir, { recursive: true, force: true });
});
