'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const localAch = require('../../main/fork/local-achievements');
const { createAchievementsManager } = require('../../main/fork/achievements');

function mkTmp(prefix = 'orbitals-local-ach-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('local-achievements: parseia JSON (Goldberg/GSE) e INI (OnlineFix/RUNE/CODEX) e gera nomes legíveis', () => {
  const jsonUnlocks = localAch.parseJsonUnlocks(JSON.stringify({
    ACH_FIRST_WIN: { earned: true, earned_time: 1750000000 },
    ACH_SECRET: { earned: false, earned_time: 0 }
  }));
  assert.equal(jsonUnlocks.length, 2);
  assert.equal(jsonUnlocks[0].id, 'ACH_FIRST_WIN');
  assert.equal(jsonUnlocks[0].unlocked, true);
  assert.equal(jsonUnlocks[0].unlockedAt, 1750000000 * 1000);
  assert.equal(jsonUnlocks[1].unlocked, false);

  const iniUnlocks = localAch.parseIniUnlocks(`
    [ACH_BOSS_1]
    achieved=true
    timestamp=1750001234

    [ACH_BOSS_2]
    Unlocked=0
    UnlockTime=0
  `);
  assert.equal(iniUnlocks.length, 2);
  assert.equal(iniUnlocks[0].id, 'ACH_BOSS_1');
  assert.equal(iniUnlocks[0].unlocked, true);
  assert.equal(iniUnlocks[0].unlockedAt, 1750001234 * 1000);
  assert.equal(iniUnlocks[1].unlocked, false);
  assert.equal(iniUnlocks[1].unlockedAt, null);

  assert.equal(localAch.readableId('ACH_COLLECT_HATS'), 'Collect hats');
});

test('local-achievements: descobre GSE Saves + steam_settings com schema localizado e ícone inline', async () => {
  const tmp = mkTmp();
  try {
    const gameDir = path.join(tmp, 'MeuJogo');
    const settingsDir = path.join(gameDir, 'steam_settings');
    const imgDir = path.join(settingsDir, 'img');
    const appData = path.join(tmp, 'AppData');
    const gseDir = path.join(appData, 'GSE Saves', '991234');
    fs.mkdirSync(imgDir, { recursive: true });
    fs.mkdirSync(gseDir, { recursive: true });

    fs.writeFileSync(path.join(gameDir, 'steam_appid.txt'), '991234\n');
    // 1x1 PNG válido
    fs.writeFileSync(path.join(imgDir, 'win.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64'));
    fs.writeFileSync(path.join(settingsDir, 'achievements.json'), JSON.stringify([
      { name: 'ACH_WIN', displayName: { brazilian: 'Primeira Vitória', english: 'First Win' }, description: { brazilian: 'Vença uma corrida', english: 'Win a race' }, icon: 'img/win.png' },
      { name: 'ACH_FAST', displayName: 'Relâmpago', description: 'Termine em 1 min', hidden: 1 }
    ]));
    fs.writeFileSync(path.join(gseDir, 'achievements.json'), JSON.stringify({
      ACH_WIN: { earned: true, earned_time: 1750005000 },
      ACH_FAST: { earned: false, earned_time: 0 }
    }));

    const found = localAch.findLocalAchievements(gameDir, { appData, publicDocs: path.join(tmp, 'PubDocs') });
    assert.equal(found.found, true);
    assert.equal(found.format, 'json');
    assert.equal(found.appId, '991234');
    assert.equal(found.stateFile, path.join(gseDir, 'achievements.json'));

    const schema = localAch.readLocalSchema(found, 'pt');
    assert.equal(schema.length, 2);
    assert.equal(schema[0].name, 'Primeira Vitória');
    assert.ok(schema[0].icon.startsWith('data:image/png;base64,'));
    assert.equal(schema[1].hidden, true);

    const unlocks = await localAch.readLocalUnlocks(found);
    const merged = localAch.mergeLocalAchievements(schema, unlocks);
    assert.equal(merged[0].unlocked, true);
    assert.equal(merged[1].unlocked, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('local-achievements: integra com createAchievementsManager e dispara toast ao vivo ao desbloquear', async () => {
  const tmp = mkTmp();
  try {
    const dataDir = path.join(tmp, 'data');
    const gameDir = path.join(tmp, 'GameLocal');
    const pubDocs = path.join(tmp, 'PublicDocs');
    const onlineFixStats = path.join(pubDocs, 'OnlineFix', '554433', 'Stats');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(path.join(gameDir, 'steam_settings'), { recursive: true });
    fs.mkdirSync(onlineFixStats, { recursive: true });

    const exePath = path.join(gameDir, 'game.exe');
    fs.writeFileSync(exePath, '');
    fs.writeFileSync(path.join(gameDir, 'OnlineFix.ini'), '[Main]\nRealAppId=554433\n');
    fs.writeFileSync(path.join(gameDir, 'steam_settings', 'achievements.json'), JSON.stringify([
      { name: 'ACH_START', displayName: 'Começou bem', description: 'Inicie o capítulo 1' },
      { name: 'ACH_BOSS', displayName: 'Chefão derrotado', description: 'Vença o primeiro chefe' }
    ]));
    const iniPath = path.join(onlineFixStats, 'Achievements.ini');
    fs.writeFileSync(iniPath, '[ACH_START]\nachieved=true\ntimestamp=1700000000\n');

    const events = [];
    const mgr = createAchievementsManager({
      dataDir,
      getShelves: () => [{ id: 'local', name: 'Jogos Locais', games: [{ id: 'local:game1', title: 'Jogo Local Teste', exe: exePath, source: 'local' }] }],
      localPlaces: { appData: path.join(tmp, 'AppData'), publicDocs: pubDocs },
      watchMs: 60,
      onEvent: ev => events.push(ev)
    });

    const synced = await mgr.syncLibrary();
    assert.equal(synced.updated, 1);

    const g0 = await mgr.game('local:game1');
    assert.equal(g0.provider, 'Local');
    assert.equal(g0.earned, 1);
    assert.equal(g0.total, 2);

    // Inicia sessão e simula desbloqueio em tempo real no Achievements.ini
    await mgr.startSession('local:game1');
    await new Promise(r => setTimeout(r, 90));
    const nowSec = Math.floor(Date.now() / 1000);
    fs.writeFileSync(iniPath, `[ACH_START]\nachieved=true\ntimestamp=1700000000\n[ACH_BOSS]\nachieved=true\ntimestamp=${nowSec}\n`);
    await new Promise(r => setTimeout(r, 220));
    const res = await mgr.endSession();
    mgr.stop();

    const unlockEvents = events.filter(e => e.type === 'unlock');
    assert.equal(unlockEvents.length, 1);
    assert.equal(unlockEvents[0].achievement.id, 'ACH_BOSS');
    assert.equal(unlockEvents[0].achievement.name, 'Chefão derrotado');
    assert.equal(res.earned, 2);
    assert.equal(res.total, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
