'use strict';
// [FORK] util/game-identity.js + the game page's capture lookup (gameTitle), with the real folder and file names found
// on the owner's PC (28/11/2026): a game's prints must be found whatever the folder's case or Playnite's naming.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { titleKey, fileGameKey } = require('../../main/fork/util/game-identity');
const { createCapturesManager } = require('../../main/fork/captures');

test('titleKey: case, accents, symbols and spaces do not make a different game', () => {
  assert.equal(titleKey('REANIMAL'), titleKey('Reanimal'));
  assert.equal(titleKey('Batman™_ Arkham Knight'), 'batmanarkhamknight');
  assert.equal(titleKey('Bō Path of the Teal Lotus'), 'bopathoftheteallotus');
  assert.equal(titleKey('Senua’s Saga_ Hellblade 2'), 'senuassagahellblade2');
  assert.notEqual(titleKey('Portal'), titleKey('Portal 2'));
  assert.equal(titleKey(null), '');
});

test('fileGameKey: the game part of the capture file names actually on disk', () => {
  assert.equal(fileGameKey('REANIMAL_2026-02-14 11_02_37.png'), 'reanimal');
  assert.equal(fileGameKey('REANIMAL_2026-09-08_22-01-07.png'), 'reanimal');
  assert.equal(fileGameKey('Phantom Blade Zero_2026-11-10_22-12-37.mp4'), 'phantombladezero');
  assert.equal(fileGameKey('Orbitals_Replay_2026-11-28_13-43-47.mp4'), 'orbitalsreplay');
  assert.equal(fileGameKey('Portal 2_2026-01-01_10-00-00.png'), 'portal2');
  assert.equal(fileGameKey('sem-data.png'), 'semdata');
});

test('captures: the game page finds a game\'s prints in a differently cased folder and in Playnite\'s folder', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-identity-'));
  try {
    const dest = path.join(dir, 'Screenshots_Organizados');
    const put = rel => { const f = path.join(dest, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); };
    put('REANIMAL/Screenshots/REANIMAL_2026-09-08_22-01-07.png');
    put('Reanimal The Prisoner/REANIMAL_2026-02-14 11_02_37.png');
    put('Reanimal The Prisoner/REANIMAL_2026-02-14 11_02_47.png');
    put('Portal 2/Screenshots/Portal 2_2026-01-01_10-00-00.png');
    const mgr = createCapturesManager({
      dataDir: path.join(dir, 'data'), playniteConfigPath: '', playniteSessionsPath: '',
      getShelves: () => [], getSessions: () => [], log: () => {}
    });
    await mgr.saveConfig({ sourceFolders: '', destinationFolder: dest });

    const reanimal = await mgr.listGallery({ gameTitle: 'Reanimal', pageSize: 24, force: true });
    assert.equal(reanimal.totalFiltered, 3);
    const portal = await mgr.listGallery({ gameTitle: 'Portal', pageSize: 24 });
    assert.equal(portal.totalFiltered, 0, '"Portal" must not take "Portal 2" prints');
    // the Captures screen keeps its exact folder filter
    const exact = await mgr.listGallery({ game: 'REANIMAL', pageSize: 24 });
    assert.equal(exact.totalFiltered, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
