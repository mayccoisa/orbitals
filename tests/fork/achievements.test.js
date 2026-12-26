'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { createAchievementsManager, cleanSettings, stats, classifyRarity, rarityCounts } = require('../../main/fork/achievements');
const { createCoverResolver } = require('../../main/fork/achievement-covers');
const fixture = require('../fixtures/achievements/catalog.json');

async function temp(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-achievements-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
function binary(object) {
  const parts = [];
  for (const [key, value] of Object.entries(object)) {
    const type = typeof value === 'object' ? 0 : typeof value === 'number' ? 2 : 1;
    parts.push(Buffer.from([type]), Buffer.from(key + '\0'));
    if (type === 0) parts.push(binary(value));
    else if (type === 1) parts.push(Buffer.from(value + '\0'));
    else { const number = Buffer.alloc(4); number.writeInt32LE(value); parts.push(number); }
  }
  parts.push(Buffer.from([8])); return Buffer.concat(parts);
}

test('Orbitals owns its achievement catalogue: filters, secrets and settings work with only fictional fixtures', async t => {
  const dir = await temp(t);
  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify(fixture));
  const manager = createAchievementsManager({ dataDir: dir });
  const all = await manager.list();
  assert.equal(all.summary.games, 3);
  assert.equal(all.summary.completed, 1);
  assert.equal((await manager.list({ status: 'completed' })).items[0].title, 'Circuito Estelar');
  const secret = (await manager.game('Steam:101', { status: 'secret' })).achievements[0];
  assert.equal(secret.name, 'Conquista secreta');
  assert.ok(!secret.description.includes('passagem'));
  await manager.saveSettings({ revealSecrets: true, toastVolume: 35, toastStyle: 'xbox' });
  assert.equal((await manager.game('Steam:101', { search: 'montanha' })).count, 1);
  const restarted = createAchievementsManager({ dataDir: dir });
  assert.equal((await restarted.list()).settings.toastVolume, 35);
  assert.equal((await restarted.list()).settings.toastStyle, 'xbox');
  assert.equal(stats(fixture.games[2]).complete, false);
});

test('Steam achievements populate a fresh Orbitals database without Playnite or imported history', async t => {
  const dir = await temp(t), steam = path.join(dir, 'steam');
  await fs.mkdir(path.join(steam, 'config'), { recursive: true });
  await fs.mkdir(path.join(steam, 'appcache', 'stats'), { recursive: true });
  await fs.writeFile(path.join(steam, 'config', 'loginusers.vdf'), '"users" { "76561197960265729" { "MostRecent" "1" } }');
  await fs.writeFile(path.join(steam, 'appcache/stats/UserGameStatsSchema_101.bin'), binary({ stats: { '1': { bits: {
    '0': { name: 'FIRST', display: { name: { english: 'First steps' }, desc: { english: 'Finish the tutorial.' } } },
    '1': { name: 'SECRET', display: { name: { english: 'Secret route' }, hidden: '1' } }
  } } } }));
  await fs.writeFile(path.join(steam, 'appcache/stats/UserGameStats_1_101.bin'), binary({ cache: { '1': { data: 1, AchievementTimes: { '0': 1795200000 } } } }));
  const manager = createAchievementsManager({ dataDir: path.join(dir, 'orbitals'), getSteamPath: () => steam,
    getShelves: () => [{ id: 'pc', games: [{ id: 'pc:steam-101', appid: '101', source: 'steam', title: 'Expedição Aurora' }] }] });
  const result = await manager.syncLibrary();
  assert.equal(result.updated, 1);
  const game = await manager.game('pc:steam-101');
  assert.equal(game.total, 2);
  assert.equal(game.earned, 1);
  assert.equal(game.complete, false);
  assert.equal(game.achievements.find(a => a.id === 'SECRET').name, 'Conquista secreta');
  const stored = JSON.parse(await fs.readFile(path.join(dir, 'orbitals', 'achievements.json'), 'utf8'));
  assert.equal(stored.games.length, 1);
  assert.ok(!JSON.stringify(stored).includes('Playnite'));
});

test('Cover source is the Orbitals bank: chosen covers win and no Playnite path is consulted', async t => {
  const dir = await temp(t);
  await fs.mkdir(path.join(dir, 'pc-covers'));
  await fs.writeFile(path.join(dir, 'pc-covers', 'steam-101.png'), Buffer.from([137, 80, 78, 71]));
  let downloads = 0;
  const covers = createCoverResolver({ dataDir: dir, fileUrl: file => 'bsfile:' + file, getCoverOptions: async () => { downloads++; return { list: [] }; } });
  const game = fixture.games[0];
  assert.equal(await covers.resolve(game, { art: { front: 'bsfile:chosen-cover' } }), 'bsfile:chosen-cover');
  assert.equal(await covers.resolve(game), 'bsfile:' + path.join(dir, 'pc-covers', 'steam-101.png'));
  assert.equal(downloads, 0);
});

test('Appearance values are bounded and the sounds are bundled with Orbitals', async () => {
  const settings = cleanSettings({ toastVolume: 999, toastScale: 1, toastAccent: 'url(evil)', soundPack: { Common: 'bsfile:external' } });
  assert.equal(settings.toastVolume, 100);
  assert.equal(settings.toastScale, 75);
  assert.equal(settings.toastAccent, '#35d4b0');
  assert.equal(settings.soundPack, undefined);
  for (const name of ['Common', 'Uncommon', 'Rare', 'Ultra-Rare', 'Capstone']) {
    const bytes = await fs.readFile(path.join(__dirname, '../../renderer/fork/achievements/sounds', name + '.wav'));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
    assert.ok(bytes.length > 200000);
  }
});

test('sincronizar muitos jogos grava o arquivo uma vez no fim, com todos, e não uma vez por jogo', async t => {
  const fsx = require('../../main/fork/util/fsx');
  const original = fsx.writeJsonAtomic;
  t.after(() => { fsx.writeJsonAtomic = original; });
  const N = 12, shelf = { id: 'ps3', games: Array.from({ length: N }, (_, i) => ({ id: 'ps3:' + i, kind: 'rom', title: 'Jogo ' + i, file: 'x' + i })) };
  const run = async (options, fail = false) => {
    const dir = await temp(t), file = path.join(dir, 'achievements.json'), logs = [], events = [];
    let writes = 0;
    fsx.writeJsonAtomic = async (...a) => { if (a[0] === file) { writes++; if (fail === true || writes === fail) throw new Error('disco cheio'); } return original(...a); };
    const manager = createAchievementsManager({ dataDir: dir, getShelves: () => [shelf], log: (...a) => logs.push(a.join(' ')), onEvent: e => events.push(e), ...options,
      getEmulatorProgress: async o => { if (fail === 1 && o.title === 'Jogo 10') await new Promise(r => setTimeout(r, 60)); return ({ gameId: o.title, total: 1, achievements: [{ id: 'a', title: 'A', earned: true, date: 1795200000000 }] }); } });
    const result = await manager.syncLibrary();
    return { manager, file, writes, logs, events, result };
  };
  const once = await run({});
  assert.deepEqual([once.writes, once.result.updated, once.result.foundNew], [1, N, N]);
  assert.equal(JSON.parse(await fs.readFile(once.file, 'utf8')).games.length, N, 'nenhum jogo fica fora do arquivo');
  assert.equal(once.events.filter(e => e.type === 'changed').length, 1);
  assert.deepEqual(once.events.at(-1), { type: 'sync-progress', done: N, total: N, foundNew: N, active: false });
  assert.ok(once.events.findLastIndex(e => e.type === 'changed') < once.events.length - 1, 'quando a barra some, já está gravado');
  // fora da sincronização, um jogo aberto grava na hora
  await once.manager.refreshGame('ps3:0');
  assert.equal(once.events.filter(e => e.type === 'changed').length, 2);
  // sincronização longa: vai guardando pelo caminho
  assert.equal((await run({ syncSaveMs: -1 })).writes, N);
  // uma gravação do meio que falha é refeita no fim
  const soluco = await run({ syncSaveMs: 40 }, 1);
  assert.equal(JSON.parse(await fs.readFile(soluco.file, 'utf8')).games.length, N);
  const cheio = await run({}, true);
  assert.equal(cheio.events.at(-1).active, false, 'a barra some mesmo sem conseguir gravar');
  assert.match(cheio.logs.join('\n'), /disco cheio/);
});

test('syncLibrary descobre jogos do appcache Steam, emuladores locais (PS3/X360) e RA com progresso', async t => {
  const dir = await temp(t), steam = path.join(dir, 'steam');
  await fs.mkdir(path.join(steam, 'config'), { recursive: true });
  await fs.mkdir(path.join(steam, 'appcache', 'stats'), { recursive: true });
  await fs.writeFile(path.join(steam, 'config', 'loginusers.vdf'), '"users" { "76561197960265729" { "MostRecent" "1" } }');
  await fs.writeFile(path.join(steam, 'appcache/stats/UserGameStatsSchema_202.bin'), binary({
    '202': { gamename: 'Legado Estelar', stats: { '1': { bits: { '0': { name: 'START', display: { name: { english: 'Start' }, desc: { english: 'Begin' } } } } } } }
  }));
  await fs.writeFile(path.join(steam, 'appcache/stats/UserGameStats_1_202.bin'), binary({ cache: { '1': { data: 1, AchievementTimes: { '0': 1795200000 } } } }));
  const manager = createAchievementsManager({
    dataDir: path.join(dir, 'orbitals'),
    getSteamPath: () => steam,
    getShelves: () => [
      { id: 'ps3', games: [{ id: 'ps3:demons', kind: 'rom', title: "Demon's Souls", file: 'demons.iso' }] },
      { id: 'snes', games: [{ id: 'snes:chrono', kind: 'rom', title: 'Chrono Trigger', file: 'chrono.sfc' }, { id: 'snes:zero', kind: 'rom', title: 'Sem Progresso', file: 'zero.sfc' }] }
    ],
    getEmulatorProgress: async ({ systemId }) => ({
      gameId: systemId === 'ps3' ? 'NPUB30910' : 'ra-1',
      total: 1,
      achievements: [{ id: 'A1', title: 'Troféu Local', desc: 'Conquistado', earned: true, date: 1795200000 }]
    }),
    getRaShelfProgress: async () => ({ 'Chrono Trigger': { id: 'ra-1', earned: 1, total: 10 }, 'Sem Progresso': { id: 'ra-2', earned: 0, total: 10 } })
  });
  const res = await manager.syncLibrary();
  assert.equal(res.updated, 3);
  const listed = await manager.list();
  assert.equal(listed.summary.games, 3);
  assert.ok(listed.items.some(g => g.title === 'Legado Estelar' && g.earned === 1));
  assert.ok(listed.items.some(g => g.provider === 'RPCS3' && g.title === "Demon's Souls"));
  assert.ok(listed.items.some(g => g.provider === 'RetroAchievements' && g.title === 'Chrono Trigger'));
  assert.ok(!listed.items.some(g => g.title === 'Sem Progresso'));
});

test('raridade por faixas (Platina, Ouro, Prata, Bronze): contabiliza sumário e filtra no jogo', async t => {
  assert.equal(classifyRarity({ rarity: 2.5 }), 'gold');
  assert.equal(classifyRarity({ rarity: 18 }), 'silver');
  assert.equal(classifyRarity({ rarity: 54 }), 'bronze');
  assert.equal(classifyRarity({ points: 60 }), 'gold');

  const dir = await temp(t);
  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify({
    version: 1,
    games: [
      {
        key: 'steam:999', provider: 'Steam', providerGameId: '999', title: 'Coleção Completa',
        total: 3, updatedAt: 1795200000000,
        achievements: [
          { id: 'A1', name: 'Ouro', unlocked: true, rarity: 4.5 },
          { id: 'A2', name: 'Prata', unlocked: true, rarity: 19.0 },
          { id: 'A3', name: 'Bronze', unlocked: true, rarity: 72.0 }
        ]
      },
      {
        key: 'steam:998', provider: 'Steam', providerGameId: '998', title: 'Em Progresso',
        total: 2, updatedAt: 1795100000000,
        achievements: [
          { id: 'B1', name: 'Ouro Travado', unlocked: false, rarity: 3.1 },
          { id: 'B2', name: 'Bronze Ganho', unlocked: true, rarity: 65.0 }
        ]
      }
    ]
  }));

  const manager = createAchievementsManager({ dataDir: dir });
  const listed = await manager.list();
  assert.deepEqual(listed.summary.tiers, { platinum: 1, gold: 1, silver: 1, bronze: 2 });
  assert.equal(listed.items[0].tiers.platinum, 1);

  const onlyGold = await manager.game('steam:999', { tier: 'gold' });
  assert.equal(onlyGold.count, 1);
  assert.equal(onlyGold.achievements[0].name, 'Ouro');

  const counts = rarityCounts({
    total: 2,
    achievements: [
      { id: 'B1', unlocked: false, rarity: 3.1 },
      { id: 'B2', unlocked: true, rarity: 65.0 }
    ]
  });
  assert.deepEqual(counts, { platinum: 0, gold: 0, silver: 0, bronze: 1, totalGold: 1, totalSilver: 0, totalBronze: 1 });
});

test('endSession expõe earned e total do jogo mesmo sem sessão Steam ativa e com Steam ativo', async t => {
  const dir = await temp(t);
  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify(fixture));
  const manager = createAchievementsManager({ dataDir: dir, fetchImpl: null });
  await manager.startSession('Steam:101');
  const resOff = await manager.endSession();
  assert.deepEqual(resOff, { available: false, unlocked: null, earned: 1, total: 2 });

  const emptyRes = await manager.endSession();
  assert.deepEqual(emptyRes, { available: false, unlocked: null, earned: null, total: null });
});

test('resolução de capas unificada: fallback por título normalizado, cascata hero/bg, Steam librarycache e counts por escopo', async t => {
  const dir = await temp(t);
  const steam = path.join(dir, 'steam');
  await fs.mkdir(path.join(steam, 'appcache', 'librarycache', '777', 'hash'), { recursive: true });
  const cacheCover = path.join(steam, 'appcache', 'librarycache', '777', 'hash', 'library_600x900.jpg');
  await fs.writeFile(cacheCover, Buffer.from([255, 216, 255, 224]));

  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify({
    version: 1,
    games: [
      { key: 'Steam:777', provider: 'Steam', providerGameId: '777', title: 'Jogo Só No Cache', total: 2, updatedAt: 1795200000000, achievements: [{ id: 'A1', name: 'Um', unlocked: true }] },
      { key: 'Epic:abc', provider: 'Epic', providerGameId: 'abc', title: 'Expedição: Aurora!', total: 1, updatedAt: 1795100000000, achievements: [{ id: 'B1', name: 'Fim', unlocked: true }] }
    ]
  }));

  const manager = createAchievementsManager({
    dataDir: dir,
    getSteamPath: () => steam,
    fileUrl: f => 'bsfile:' + f,
    getShelves: () => [{
      id: 'pc',
      games: [{ id: 'local:expedicao', source: 'local', title: 'Expedicao Aurora', art: { hero: 'bsfile:hero-expedicao.jpg' } }]
    }]
  });

  const listed = await manager.list();
  assert.deepEqual(listed.counts, { all: 2, progress: 1, completed: 1 });
  const byTitle = listed.items.find(g => g.key === 'Epic:abc');
  const byCache = listed.items.find(g => g.key === 'Steam:777');
  assert.equal(byTitle.cover, 'bsfile:hero-expedicao.jpg');
  assert.equal(byCache.cover, 'bsfile:' + cacheCover);
});

test('RPCS3 e Xenia: preserva ícones bsfile:// dos troféus de PS3, mapeia graus e sincroniza Xbox 360', async t => {
  const dir = await temp(t);
  const manager = createAchievementsManager({
    dataDir: path.join(dir, 'orbitals'),
    getShelves: () => [
      { id: 'ps3', games: [{ id: 'ps3:tlou', kind: 'rom', title: 'The Last of Us', file: 'EBOOT.BIN' }] },
      { id: 'x360', games: [{ id: 'x360:halo3', kind: 'rom', title: 'Halo 3', titleId: '4D5307E6', file: 'halo3.iso' }] }
    ],
    getEmulatorProgress: async ({ systemId, titleId }) => {
      if (systemId === 'ps3') {
        return {
          gameId: 'NPWR04567_00',
          total: 3,
          achievements: [
            { id: '0', title: 'Não pode ser por nada', desc: 'Platina', type: 'platinum', points: 300, earned: false, badge: 'bsfile:///C:/rpcs3/TROP000.PNG' },
            { id: '1', title: 'Sobrevivente', desc: 'Ouro', type: 'gold', points: 90, earned: true, date: '2026-12-01T10:00:00Z', badge: 'bsfile:///C:/rpcs3/TROP001.PNG' },
            { id: '2', title: 'Primeiro passo', desc: 'Bronze', type: 'bronze', points: 15, earned: true, date: '2026-12-01T09:00:00Z', badge: 'bsfile:///C:/rpcs3/TROP002.PNG' }
          ]
        };
      }
      assert.equal(titleId, '4D5307E6');
      return {
        gameId: '4D5307E6',
        total: 1,
        achievements: [
          { id: '10', title: 'Landfall', desc: 'Finish Mission 1', points: 20, earned: true, date: '2026-12-02T12:00:00Z', badge: '' }
        ]
      };
    }
  });

  const ps3 = await manager.refreshGame('ps3:tlou');
  assert.equal(ps3.provider, 'RPCS3');
  const plat = ps3.achievements.find(a => a.id === '0');
  const gold = ps3.achievements.find(a => a.id === '1');
  const bronze = ps3.achievements.find(a => a.id === '2');
  assert.equal(plat.icon, 'bsfile:///C:/rpcs3/TROP000.PNG', 'ícone local bsfile:// do RPCS3 deve ser preservado');
  assert.equal(gold.rarity, 5, 'troféu ouro deve mapear para raridade ouro (<= 10%)');
  assert.equal(bronze.rarity, 60, 'troféu bronze deve mapear para raridade bronze');

  const x360 = await manager.refreshGame('x360:halo3');
  assert.equal(x360.provider, 'Xenia');
  assert.equal(x360.earned, 1);
  assert.equal(x360.achievements[0].points, 20);
});
