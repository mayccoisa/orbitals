'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const activity = require('../../main/fork/activity');
const platformMeta = require('../../main/fork/platform-meta');

function mkTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'boxshelf-fork-test-'));
}

test('activity: seeds from legacy history, records unlimited sessions, and aggregates', () => {
  const dir = mkTempDir();
  try {
    activity.init({
      userDataDir: dir,
      metaLookup: id => {
        if (id === 'steam-1125240') return { systemId: 'pc', title: 'EA SPORTS FC 27', source: 'steam' };
        if (id.startsWith('ps2:')) return { systemId: 'ps2', title: 'God of War II', source: 'emulator' };
        return {};
      }
    });

    const baseNow = Date.UTC(2026, 10, 20, 20, 0, 0);
    activity.load({
      'ps2:G:\\PS2\\Games\\God of War II.iso': {
        count: 1,
        ms: 3600000,
        last: baseNow - 86400000,
        s: [[Math.round((baseNow - 86400000 - 3600000) / 1000), 3600]]
      }
    });

    // Record 2 new sessions for Steam FC 27 (total 7200s > 3600s)
    activity.onTrack('steam-1125240', {}, baseNow - 5000000);
    const s1 = activity.onEnd(baseNow - 1400000);
    assert.equal(s1.systemId, 'pc');
    assert.equal(s1.title, 'EA SPORTS FC 27');
    assert.equal(s1.durationSec, 3600);

    activity.onStart('steam-1125240', {}, baseNow - 3600000);
    const s2 = activity.onEnd(baseNow);
    assert.equal(s2.durationSec, 3600);

    // Undo should not record
    activity.onStart('ps2:G:\\PS2\\Games\\God of War II.iso', {}, baseNow + 1000);
    activity.onUndo();
    assert.equal(activity.onEnd(baseNow + 90000), null);

    // Most played global = FC 27, most played ps2 = God of War II
    const topGlobal = activity.mostPlayed();
    assert.equal(topGlobal.title, 'EA SPORTS FC 27');
    assert.equal(topGlobal.totalSec, 7200);

    const topPs2 = activity.mostPlayed('ps2');
    assert.equal(topPs2.title, 'God of War II');
    assert.equal(topPs2.totalSec, 3600);

    // Summary & timeline
    const sum = activity.summary(baseNow);
    assert.equal(sum.totalSessions, 3);
    assert.equal(sum.uniqueGames, 2);
    assert.equal(sum.totalSec, 10800);
    assert.equal(sum.streakDays, 2);

    const tl = activity.timeline({ range: '7d', nowMs: baseNow });
    assert.equal(tl.buckets.length, 7);
    const bucketSum = tl.buckets.reduce((acc, b) => acc + b.totalSec, 0);
    assert.equal(bucketSum, 10800);

    // Deduplicated merge
    const m1 = activity.mergeSessions([
      { id: 'steam-1125240', systemId: 'pc', title: 'EA SPORTS FC 27', startedAt: baseNow - 3600000, durationSec: 3600, source: 'playnite-ga' },
      { id: 'sw:G:\\Switch\\Games\\Metroid Dread.nsp', systemId: 'sw', title: 'Metroid Dread', startedAt: baseNow - 3 * 86400000, durationSec: 5400, source: 'playnite-ga' }
    ]);
    assert.equal(m1.added, 1);
    assert.equal(m1.skipped, 1);

    // Reload from disk verifies persistence
    activity.init({ userDataDir: dir });
    const reloaded = activity.summary(baseNow);
    assert.equal(reloaded.totalSessions, 4);
    assert.equal(reloaded.platforms.sw.totalSec, 5400);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('activity: a session whose game moved (old path id) goes to the one same-title game on the same system', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir });
    const s = (id, title, systemId, startedAt) => ({ id, title, systemId, startedAt, durationSec: 1800, source: 'playnite-ga' });
    activity.mergeSessions([
      s('sw:G:\Switch\Games\Mario Party Superstars [01006FE013472000][v0].nsp', 'Mario Party Superstars', 'sw', 1771075289822),
      s('sw:G:\Switch\Games\Mario Party Superstars [01006FE013472000][v0].nsp', 'Mario Party Superstars', 'sw', 1771263588004),
      s('pc:old-tetris', 'Tetris', 'pc', 1771300000000), // same title only on another system: left alone
      s('sw:still-here', 'Zelda', 'sw', 1771400000000)
    ]);
    const shelves = [
      { id: 'sw', games: [{ id: 'sw:G:\Switch\Games\Mario Party Superstars\Mario Party Superstars [01006FE013472000][v0].nsp', title: 'Mario Party Superstars' }, { id: 'sw:still-here', title: 'Zelda' }, { id: 'sw:zelda2', title: 'Zelda' }] },
      { id: 'gb', games: [{ id: 'gb:tetris', title: 'Tetris' }] }
    ];
    assert.deepEqual(activity.relinkOrphans(shelves), { relinked: 2 });
    assert.equal(activity.byGame(shelves[0].games[0].id).totalSec, 3600);
    assert.equal(activity.byGame('pc:old-tetris').totalSec, 1800);
    assert.equal(activity.byGame('sw:still-here').totalSec, 1800); // its game is in the library: untouched
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('activity: sessions pulled from another device before the game was in the library are linked to it later', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir });
    const s = (id, title, startedAt, extra) => ({ id, title, startedAt, durationSec: 3600, ...extra });
    const cloud = { systemId: 'cloud', source: 'hub-cloud', origin: 'cloud', deviceId: 'ally' };
    activity.mergeSessions([
      s('steam-1623730', 'Palworld', 1771000000000, { systemId: 'pc', source: 'playnite-ga' }),
      s('cloud:palworld', 'Palworld', 1771100000000, cloud),
      s('cloud:palworldcardgame', 'Palworld Card Game', 1771200000000, cloud)
    ]);
    const shelves = [{ id: 'pc', games: [{ id: 'steam-1623730', title: 'Palworld' }] }];
    assert.deepEqual(activity.relinkOrphans(shelves), { relinked: 1 });
    assert.equal(activity.byGame('steam-1623730').totalSec, 7200);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'activity-sessions.json'), 'utf8')).sessions;
    assert.equal(saved.find(x => x.startedAt === 1771100000000).deviceId, 'ally', 'continua sendo do outro aparelho');
    assert.deepEqual(activity.relinkOrphans(shelves), { relinked: 0 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('activity: Playnite sessions of a game added later are re-linked to the library game by title', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir });
    const s = (id, title, systemId, startedAt) => ({ id, title, systemId, startedAt, durationSec: 3600, source: 'playnite-ga' });
    activity.mergeSessions([
      s('playnite:aaa', 'REANIMAL', 'pc', 1771075289822),
      s('playnite:aaa', 'REANIMAL', 'pc', 1771263588004),
      s('playnite:bbb', 'Mortal Kombat', 'pc', 1771300000000),
      s('playnite:ccc', 'Jogo Desinstalado', 'pc', 1771400000000)
    ]);
    const shelves = [
      { id: 'local', games: [{ id: 'local-e14f601df253', title: 'Reanimal' }] },
      { id: 'x360', games: [{ id: 'x360:mk', title: 'Mortal Kombat' }] },
      { id: 'mastersystem', games: [{ id: 'ms:mk', title: 'Mortal Kombat' }] }
    ];
    assert.equal(activity.byGame('local-e14f601df253').totalSec, 0);
    assert.deepEqual(activity.relinkOrphans(shelves), { relinked: 2 });
    const g = activity.byGame('local-e14f601df253');
    assert.equal(g.totalSec, 7200);
    assert.equal(g.title, 'Reanimal');
    // the PC session titled like two console games is left alone, and so is a game not in the library
    const left = JSON.parse(fs.readFileSync(path.join(dir, 'activity-sessions.json'), 'utf8')).sessions.filter(x => x.id.startsWith('playnite:'));
    assert.deepEqual(left.map(x => x.title).sort(), ['Jogo Desinstalado', 'Mortal Kombat']);
    // a second pass changes nothing
    assert.deepEqual(activity.relinkOrphans(shelves), { relinked: 0 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('activity: updateSessionSummary e findSession localizam sessao exata, tolerante e calculam sessionNumber', () => {
  const dir = mkTempDir();
  try {
    activity.init({
      userDataDir: dir,
      metaLookup: () => ({ systemId: 'pc', title: 'Hades', source: 'steam' })
    });
    const t0 = Date.UTC(2026, 10, 25, 18, 0, 0);
    activity.onStart('steam-1145360', {}, t0);
    const s1 = activity.onEnd(t0 + 1800 * 1000);
    activity.onStart('steam-1145360', {}, t0 + 7200 * 1000);
    const s2 = activity.onEnd(t0 + 10800 * 1000);
    assert.ok(s1 && s2);

    const updated = activity.updateSessionSummary('steam-1145360', s1.startedAt, {
      achUnlockedSession: 2,
      achEarned: 15,
      achTotal: 49,
      capturesCount: 3,
      captureThumbs: ['bsfile://caps/1.png', 'bsfile://caps/2.png'],
      saveSynced: true
    });
    assert.ok(updated && updated.summary);
    assert.equal(updated.summary.achUnlockedSession, 2);

    const exact = activity.findSession({ gameId: 'steam-1145360', startedAt: s1.startedAt });
    assert.ok(exact);
    assert.equal(exact.sessionNumber, 1);
    assert.equal(exact.totalSessions, 2);
    assert.equal(exact.totalSec, 5400);
    assert.equal(exact.session.summary.capturesCount, 3);
    assert.equal(exact.session.summary.saveSynced, true);

    // Match tolerante por endedAt (ex.: notificação antiga sem startedAt)
    const approx = activity.findSession({ gameId: 'steam-1145360', endedAt: s2.endedAt + 8000 });
    assert.ok(approx);
    assert.equal(approx.session.startedAt, s2.startedAt);
    assert.equal(approx.sessionNumber, 2);

    // Persiste em disco após reinicialização
    activity.init({ userDataDir: dir });
    const reloaded = activity.findSession({ gameId: 'steam-1145360', startedAt: s1.startedAt });
    assert.equal(reloaded.session.summary.achEarned, 15);
    assert.deepEqual(reloaded.session.summary.captureThumbs, ['bsfile://caps/1.png', 'bsfile://caps/2.png']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('platform-meta: returns PT-BR defaults and persists custom overrides', async () => {
  const dir = mkTempDir();
  try {
    platformMeta.init(dir);
    const all = await platformMeta.getAll();
    assert.equal(all.meta.pc.name, 'PC Gamer');
    assert.ok(all.meta.ps2.description.length > 20);

    const updated = await platformMeta.saveOverride('pc', {
      name: 'Meu PC Gamer',
      description: 'Descrição personalizada'
    });
    assert.equal(updated.meta.pc.name, 'Meu PC Gamer');
    assert.equal(updated.meta.pc.description, 'Descrição personalizada');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const news = require('../../main/fork/news');
const savevault = require('../../main/fork/savevault');

test('news: parses RSS XML cleanly and strips HTML/BBCode markup', () => {
  const xml = `<?xml version="1.0"?><rss><channel>
    <item>
      <title><![CDATA[Novo trailer de God of War &amp; novidades]]></title>
      <link>https://example.com/gow</link>
      <pubDate>Fri, 20 Nov 2026 18:00:00 GMT</pubDate>
      <description><![CDATA[<p>Confira [b]todas[/b] as novidades e a rea&amp;ccedil;&amp;atilde;o dos f&atilde;s!</p><img src="https://example.com/thumb.jpg"/>]]></description>
    </item>
  </channel></rss>`;
  const items = news.parseRssXml(xml, { id: 'test', name: 'Portal Teste', lang: 'pt-BR' });
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Novo trailer de God of War & novidades');
  assert.equal(items[0].summary, 'Confira todas as novidades e a reação dos fãs!');
  assert.equal(items[0].body, 'Confira todas as novidades e a reação dos fãs!');
  assert.equal(items[0].image, 'https://example.com/thumb.jpg');

  const longXml = `<?xml version="1.0"?><rss><channel><item>
    <title>Artigo completo</title>
    <link>https://example.com/artigo</link>
    <description><![CDATA[<p>Primeiro parágrafo de resumo.</p><p>${'Conteúdo detalhado do artigo para o leitor Master-Detail. '.repeat(12)}</p>]]></description>
  </item></rss>`;
  const longItems = news.parseRssXml(longXml, { id: 'test2', name: 'Portal Longo', lang: 'pt-BR' });
  assert.equal(longItems.length, 1);
  assert.ok(longItems[0].summary.length <= 420);
  assert.match(longItems[0].body, /\n\n/);
  assert.ok(longItems[0].body.length > 420);
});

test('savevault: registers save folder, zips backup, restores with safety backup', async () => {
  const dir = mkTempDir();
  const saveDir = path.join(dir, 'my-game-saves');
  const dataDir = path.join(dir, 'vault-data');
  try {
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'slot1.sav'), 'SAVE_V1');

    savevault.init({ userDataDir: dataDir });
    await savevault.registerEntry({ id: 'ps2:gow2', systemId: 'ps2', title: 'God of War II', savePath: saveDir, autoBackup: true });

    const b1 = await savevault.backupNow({ id: 'ps2:gow2', note: 'Antes do chefe' });
    assert.equal(b1.ok, true);
    assert.ok(fs.existsSync(b1.snapshot.path));

    // Mutate save file and restore V1
    fs.writeFileSync(path.join(saveDir, 'slot1.sav'), 'CORRUPTED_V2');
    const r = await savevault.restoreSnapshot({ id: 'ps2:gow2', zipPath: b1.snapshot.path });
    assert.equal(r.ok, true);
    assert.equal(fs.readFileSync(path.join(saveDir, 'slot1.sav'), 'utf8'), 'SAVE_V1');
    assert.ok(r.safetyFile, 'safety backup created before restore');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('savevault: auto-discovers Steam userdata, Non-Steam Local game saves, and SaveVault (Ludusavi) mapping.yaml backups', async () => {
  const dir = mkTempDir();
  const dataDir = path.join(dir, 'vault-data');
  const fakeSteam = path.join(dir, 'Steam');
  const steamSaveDir = path.join(fakeSteam, 'userdata', '12345678', '1091500', 'remote');
  const localGameDir = path.join(dir, 'LocalGames', 'Hollow Knight');
  const localSaveDir = path.join(localGameDir, 'saves');
  const fakeLudusavi = path.join(dir, 'ludusavi-backup');
  const ludGameDir = path.join(fakeLudusavi, 'Avowed');
  const liveAvowedSaveDir = path.join(dir, 'SavedGames', 'Avowed');

  try {
    fs.mkdirSync(steamSaveDir, { recursive: true });
    fs.writeFileSync(path.join(steamSaveDir, 'autosave.dat'), 'STEAM_SAVE_DATA');

    fs.mkdirSync(localSaveDir, { recursive: true });
    fs.writeFileSync(path.join(localSaveDir, 'user1.dat'), 'LOCAL_SAVE_DATA');

    fs.mkdirSync(liveAvowedSaveDir, { recursive: true });
    fs.writeFileSync(path.join(liveAvowedSaveDir, 'slot0.sav'), 'AVOWED_LIVE');

    fs.mkdirSync(ludGameDir, { recursive: true });
    const normSlash = path.join(liveAvowedSaveDir, 'slot0.sav').replace(/\\/g, '/');
    fs.writeFileSync(path.join(ludGameDir, 'mapping.yaml'), [
      '---',
      'name: Avowed',
      'drives:',
      '  drive-C: "C:"',
      'backups:',
      '  - name: "."',
      '    when: "2026-11-20T12:00:00Z"',
      '    files:',
      `      "${normSlash}":`,
      '        size: 11'
    ].join('\n'), 'utf8');

    savevault.init({ userDataDir: dataDir, ludusaviDir: fakeLudusavi });

    const shelves = [
      {
        id: 'pc',
        name: 'Steam',
        games: [
          { id: 'pc:steam_1091500', title: 'Cyberpunk 2077', source: 'steam', art: { front: 'bsfile://cover/cp.jpg' } },
          { id: 'pc:epic_avowed', title: 'Avowed', source: 'epic', art: { front: 'bsfile://cover/avowed.jpg' } }
        ]
      },
      {
        id: 'local',
        name: 'Jogos Locais',
        games: [
          { id: 'local:hollow', title: 'Hollow Knight', source: 'local', dir: localGameDir, art: { front: 'bsfile://cover/hk.jpg' } }
        ]
      }
    ];

    const res = await savevault.listAll({ steam: { path: fakeSteam } }, shelves, { force: true });
    const byId = new Map(res.entries.map(e => [e.id, e]));

    // 1. Steam game auto-detected via userdata/<uid>/<appid>
    assert.ok(byId.has('pc:steam_1091500'), 'Steam game detected');
    assert.equal(byId.get('pc:steam_1091500').systemId, 'steam');
    assert.equal(byId.get('pc:steam_1091500').storeKind, 'steam');
    assert.ok(byId.get('pc:steam_1091500').liveBytes > 0);

    // 2. Non-Steam Epic game matched with SaveVault / Ludusavi mapping.yaml
    assert.ok(byId.has('pc:epic_avowed'), 'SaveVault Epic game matched');
    assert.equal(byId.get('pc:epic_avowed').systemId, 'epic');
    assert.equal(byId.get('pc:epic_avowed').storeKind, 'nonsteam');
    assert.equal(byId.get('pc:epic_avowed').snapshots.length, 1);

    // 3. Non-Steam Local game detected via portable saves folder
    assert.ok(byId.has('local:hollow'), 'Local game saves detected');
    assert.equal(byId.get('local:hollow').systemId, 'local');
    assert.equal(byId.get('local:hollow').storeKind, 'nonsteam');
  } finally {
    savevault.init({ ludusaviDir: undefined });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


const { createCapturesManager } = require('../../main/fork/captures');
const { createLocalLibraryManager } = require('../../main/fork/local-library');

test('captures: organizes screenshots & videos by alias/prefix/session and lists gallery', async () => {
  const dir = mkTempDir();
  const dataDir = path.join(dir, 'data');
  const srcDir = path.join(dir, 'src');
  const destDir = path.join(dir, 'dest');
  try {
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(destDir, { recursive: true });

    const f1 = path.join(srcDir, 'Pal   10_11_2026 22_10_40.png');
    const f2 = path.join(srcDir, 'Phantom Blade Zero   2026-11-10 22-12-37.mp4');
    fs.writeFileSync(f1, 'PNG_DATA');
    fs.writeFileSync(f2, 'MP4_DATA');
    const oldTime = new Date(Date.now() - 10000);
    fs.utimesSync(f1, oldTime, oldTime);
    fs.utimesSync(f2, oldTime, oldTime);

    const mgr = createCapturesManager({
      dataDir,
      playniteConfigPath: '',
      playniteSessionsPath: '',
      getShelves: () => [{ id: 'pc', games: [{ id: 'pc:pbz', title: 'Phantom Blade Zero' }] }],
      getSessions: () => [],
      fileUrl: p => 'bsfile://local/' + encodeURIComponent(p)
    });
    await mgr.saveConfig({
      sourceFolders: srcDir,
      destinationFolder: destDir,
      folderPattern: '{Jogo}\\{Tipo}',
      filePattern: '{Jogo}_{Data}_{Hora}',
      nameAliases: 'Pal = Palworld',
      moveFiles: true
    });

    const org = await mgr.organizeNow();
    assert.equal(org.ok, true);
    assert.equal(org.moved, 2);
    assert.ok(fs.existsSync(path.join(destDir, 'Palworld', 'Screenshots', 'Palworld_2026-11-10_22-10-40.png')));
    assert.ok(fs.existsSync(path.join(destDir, 'Phantom Blade Zero', 'Videos', 'Phantom Blade Zero_2026-11-10_22-12-37.mp4')));

    const gal = await mgr.listGallery({ page: 1, pageSize: 12 });
    assert.equal(gal.totalImages, 1);
    assert.equal(gal.totalVideos, 1);
    assert.equal(gal.games.length, 2);
    assert.equal(gal.page, 1);
    assert.equal(gal.totalPages, 1);
    assert.equal(gal.totalFiltered, 2);
    const vid = gal.items.find(x => x.kind === 'video');
    assert.ok(vid && vid.thumbUrl.includes('t=320'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('local-library: scans with blacklist, imports with HD tag, checks integrity and relinks moved game', async () => {
  const dir = mkTempDir();
  const dataDir = path.join(dir, 'data');
  const mon1 = path.join(dir, 'GamesA');
  const mon2 = path.join(dir, 'GamesB');
  try {
    const gameDir = path.join(mon1, 'Hades II');
    fs.mkdirSync(path.join(gameDir, 'Bin'), { recursive: true });
    fs.mkdirSync(mon2, { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'unins000.exe'), 'NOPE');
    fs.writeFileSync(path.join(gameDir, 'CrashReportHelper.exe'), 'NOPE');
    fs.writeFileSync(path.join(gameDir, 'Bin', 'Hades2.exe'), 'GAME_BINARY_DATA');

    const mgr = createLocalLibraryManager({ dataDir });
    // Clear any seeded Playnite folders for isolated unit test
    for (const p of (await mgr.getSummaryState()).pastas.slice()) await mgr.removeFolder(p);
    await mgr.addFolder(mon1);
    await mgr.addFolder(mon2);
    await mgr.setConfig({ tagDriveAsFeature: true });

    const scan = await mgr.scanNow();
    assert.equal(scan.found.length, 1);
    assert.equal(scan.found[0].nome, 'Hades II');
    assert.ok(scan.found[0].caminhoExe.endsWith('Hades2.exe'));

    const imp = await mgr.importGames(scan.found);
    assert.equal(imp.imported, 1);
    assert.equal(mgr.getShelfEntries().length, 1);
    assert.ok(mgr.getShelfEntries()[0].driveTag.startsWith('HD '));

    // Move the game to mon2 -> integrity detects missing -> searchLost finds it -> relink repairs it
    const movedDir = path.join(mon2, 'Hades II');
    fs.renameSync(gameDir, movedDir);

    const integ = await mgr.checkIntegrity();
    assert.equal(integ.broken.length, 1);
    assert.equal(integ.broken[0].folderMissing, true);

    const lost = await mgr.searchLostGames();
    assert.equal(lost.items.length, 1);
    assert.equal(lost.items[0].status, 'Achado em outro lugar');

    const rel = await mgr.relinkGames(lost.items);
    assert.equal(rel.relinked, 1);
    assert.equal((await mgr.checkIntegrity()).broken.length, 0);
    await mgr.flush();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('system-guide & padwatch: reads audio/bluetooth/perf natively and suspends/resumes game process cleanly', async () => {
  const { createSystemGuideManager } = require('../../main/fork/system-guide');
  const padwatch = require('../../main/padwatch');
  const { spawn } = require('node:child_process');

  const dir = mkTempDir();
  const guide = createSystemGuideManager({ dataDir: dir });
  let dummy = null;
  try {
    assert.equal(guide.getConfig().fpsHotkey, 'ctrl+o');
    assert.equal(guide.getConfig().autoPauseOnGuide, true);
    guide.setConfig({ gamepadCursor: true });
    assert.equal(guide.getConfig().gamepadCursor, true);

    const st = await guide.getState({ includePerf: true });
    assert.equal(typeof st.audio.volume, 'number');
    assert.ok(st.audio.volume >= 0 && st.audio.volume <= 100);
    assert.ok(Array.isArray(st.bluetooth.devices));
    assert.equal(typeof st.network.connected, 'boolean');
    assert.equal(typeof st.perf.cpuPct, 'number');
    assert.ok(st.perf.ramTotalGb > 0);

    // Verify real Windows NtSuspendProcess / NtResumeProcess via padwatch on a dummy child process
    if (process.platform === 'win32') {
      const counterFile = path.join(dir, 'heartbeat.txt');
      const jogo = require('../fixtures/jogo-falso').compilarJogoFalso(path.join(dir, 'JogoFalso.exe'));
      assert.ok(jogo, 'csc do .NET Framework não encontrado');
      dummy = spawn(jogo, [counterFile], { stdio: 'ignore', windowsHide: true });

      await new Promise(r => setTimeout(r, 260));
      const cmdFile = path.join(dir, 'pad-cmd.txt');
      let markReady;
      const readyP = new Promise(r => { markReady = r; });
      padwatch.init((...args) => {
        if (String(args[0] || '').includes('padwatch ready')) markReady();
      }, dir);
      padwatch.start('none', 900, () => {}, { appPid: dummy.pid, home: true, cmdFile });
      await Promise.race([readyP, new Promise(r => setTimeout(r, 7000))]);

      const suspOk = await padwatch.suspendGame();
      assert.equal(suspOk, true);
      const valAtPause = Number(fs.readFileSync(counterFile, 'utf8'));
      await new Promise(r => setTimeout(r, 220));
      const valWhilePaused = Number(fs.readFileSync(counterFile, 'utf8'));
      assert.equal(valWhilePaused, valAtPause, 'Suspended process must stop advancing heartbeat');

      const resOk = await padwatch.resumeGame();
      assert.equal(resOk, true);
      let valAfterResume = valWhilePaused;
      const rt0 = Date.now();
      while (valAfterResume <= valWhilePaused && Date.now() - rt0 < 1800) {
        await new Promise(r => setTimeout(r, 60));
        valAfterResume = Number(fs.readFileSync(counterFile, 'utf8'));
      }
      assert.ok(valAfterResume > valWhilePaused, 'Resumed process must continue advancing heartbeat');
    }
  } finally {
    padwatch.stop();
    guide.stop();
    if (dummy) { try { dummy.kill(); } catch {} }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('input-isolation: Guide overlay and modals never leak held A/Enter presses to underlying layout', () => {
  const vm = require('node:vm');
  const mgrSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'layouts', 'manager.js'), 'utf8');

  let now = 1000;
  let guideBlocked = false;
  const modals = [];
  const layoutActions = [];

  const hubEl = {
    classList: {
      _s: new Set(['open']),
      contains(c) { return this._s.has(c); },
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }
    },
    setAttribute() {},
    querySelector() { return null; }
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    performance: { now: () => now },
    MutationObserver: class { observe() {} disconnect() {} },
    document: {
      body: { contains: () => true, appendChild: n => modals.push(n) },
      activeElement: null,
      getElementById: id => (id === 'forkHub' ? hubEl : null),
      querySelectorAll: sel => (sel === '.fk-modal-backdrop' ? modals : []),
      addEventListener: () => {}
    }
  };
  sandbox.window = sandbox;
  sandbox.window.BS_FORK_BRIDGE = {
    isGuideBlocked: () => guideBlocked,
    getShelves: () => [],
    playSfx: () => {}
  };
  sandbox.window.FORK_LAYOUT_RECOMP_HUB = {
    mount: () => {},
    unmount: () => {},
    handleAction: act => { layoutActions.push(act); return true; },
    handleStick: () => {}
  };

  vm.runInNewContext(mgrSrc, sandbox);
  const FORK_HUB = sandbox.window.FORK_HUB;
  FORK_HUB.setLayout('recomp-hub', false);

  const makePad = aPressed => ({
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 ? !!aPressed : false })),
    axes: [0, 0, 0, 0]
  });

  // 1. Open Guide -> press and HOLD 'A' inside Guide -> Guide closes while 'A' is still physically held!
  guideBlocked = true;
  FORK_HUB.setGuideActive(true);
  FORK_HUB.syncPadState(makePad(false), now + 500);

  now += 100;
  // User presses 'A' inside Guide to confirm an action that closes the Guide
  FORK_HUB.syncPadState(makePad(true), now + 450);
  guideBlocked = false;
  FORK_HUB.setGuideActive(false);

  // Next frames (16ms, 50ms, 500ms) while thumb is STILL holding 'A': must NOT leak 'ok' to layout!
  for (const dt of [16, 50, 500]) {
    now += dt;
    FORK_HUB.pad(makePad(true), now);
  }
  assert.deepEqual(layoutActions, [], 'Held A button from Guide must NEVER fire ok on layout underneath');

  // Release 'A', then press 'A' intentionally on the layout after cooldown -> fires cleanly once
  now += 50;
  FORK_HUB.pad(makePad(false), now);
  now += 50;
  FORK_HUB.pad(makePad(true), now);
  assert.deepEqual(layoutActions, ['ok']);
  layoutActions.length = 0;
  FORK_HUB.pad(makePad(false), now + 16);

  // 2. Open a modal -> press 'A' & held Enter inside modal that closes modal -> must NOT leak to layout!
  let modalClicks = 0;
  const fakeBtn = {
    tagName: 'BUTTON',
    offsetParent: {},
    classList: { remove() {}, add() {}, contains: () => false },
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 100, height: 40 }),
    scrollIntoView: () => {},
    click: () => {
      modalClicks++;
      modals.length = 0; // Modal closes itself when button is clicked!
    }
  };
  const fakeModal = {
    nodeType: 1,
    classList: { contains: c => c === 'fk-modal-backdrop' },
    contains: () => true,
    querySelector: () => fakeBtn,
    querySelectorAll: () => [fakeBtn],
    remove: () => { modals.length = 0; }
  };
  modals.push(fakeModal);

  now += 600;
  // Press 'A' inside modal -> clicks fakeBtn and removes modal
  FORK_HUB.pad(makePad(true), now);
  assert.equal(modalClicks, 1);
  assert.equal(modals.length, 0);

  // Next frame (16ms later) 'A' is still physically held -> must NOT trigger layout 'ok'!
  now += 16;
  FORK_HUB.pad(makePad(true), now);
  // Also held Enter repeat arriving right after modal closes -> must NOT trigger layout 'ok'!
  FORK_HUB.key({ key: 'Enter', repeat: true, preventDefault() {} });
  assert.deepEqual(layoutActions, [], 'Closing a modal must NEVER leak held A or Enter repeat to layout underneath');
});

// Bug (06/12/2026): Mario Kart World no emulador de Switch precisou aplicar uma atualização antes de rodar, e esse tempo
// entrou nas horas jogadas. A sessão contava do clique em Jogar; agora conta do primeiro quadro do jogo (onPlaying).
test('activity: tempo antes do jogo aparecer (atualização, loader) não entra na sessão', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir, metaLookup: () => ({ systemId: 'switch2', title: 'Mario Kart World', source: 'emulator' }) });
    activity.load();
    const t0 = Date.UTC(2026, 11, 6, 20, 0, 0);
    activity.onStart('switch2:D:\Switch2\Mario Kart World.xci', {}, t0);
    activity.onPlaying(t0 + 300 * 1000); // 5 min aplicando a atualização
    activity.onPlaying(t0 + 400 * 1000); // segundo aviso (janela recriada) não move o início de novo
    const rec = activity.onEnd(t0 + 900 * 1000);
    assert.equal(rec.startedAt, t0 + 300 * 1000);
    assert.equal(rec.durationSec, 600);

    // sem o sinal (modo janela, jogo que nunca vai a tela cheia) a contagem segue do lançamento, como antes
    activity.onStart('switch2:D:\Switch2\Mario Kart World.xci', {}, t0 + 2000 * 1000);
    const rec2 = activity.onEnd(t0 + 2600 * 1000);
    assert.equal(rec2.startedAt, t0 + 2000 * 1000);
    assert.equal(rec2.durationSec, 600);

    // aviso sem sessão aberta não faz nada
    assert.equal(activity.onPlaying(t0 + 3000 * 1000), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('activity: horas do ano por jogo contam só as sessões do ano corrente', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir });
    const y = new Date().getFullYear();
    const s = startedAt => ({ id: 'steam-1', title: 'Portal', systemId: 'pc', startedAt, durationSec: 1800, source: 'watched' });
    activity.mergeSessions([s(new Date(y - 1, 11, 31, 20).getTime()), s(new Date(y, 0, 1, 0, 30).getTime())]);
    const g = activity.allGamesStats()['steam-1'];
    assert.equal(g.totalSec, 3600);
    assert.equal(g.yearSec, 1800);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('activity: ignora sessões menores que 5 min (onEnd, merge e pruneShortSessions)', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir });
    const t0 = Date.UTC(2026, 11, 27, 20, 0, 0);

    // 4m59s (299s) não é gravada por padrão
    activity.onStart('steam-1', { title: 'Teste', systemId: 'pc' }, t0);
    assert.equal(activity.onEnd(t0 + 299 * 1000), null);
    assert.equal(activity.load().sessions.length, 0);

    // 5m00s (300s) é gravada normalmente
    activity.onStart('steam-1', { title: 'Teste', systemId: 'pc' }, t0 + 400 * 1000);
    const ok = activity.onEnd(t0 + 700 * 1000);
    assert.ok(ok);
    assert.equal(ok.durationSec, 300);

    // mergeSessions ignora < 5 min
    const m = activity.mergeSessions([
      { id: 'steam-2', title: 'Crash', systemId: 'pc', startedAt: t0 + 1000 * 1000, durationSec: 120 },
      { id: 'steam-2', title: 'Valida', systemId: 'pc', startedAt: t0 + 2000 * 1000, durationSec: 600 }
    ]);
    assert.equal(m.added, 1);
    assert.equal(m.skipped, 1);

    // pruneShortSessions limpa sessões antigas < 5 min gravadas manualmente
    activity.onStart('steam-3', { title: 'Curta', systemId: 'pc' }, t0 + 3000 * 1000);
    activity.onEnd(t0 + 3060 * 1000, 1);
    assert.equal(activity.load().sessions.length, 3);
    const pruned = activity.pruneShortSessions();
    assert.equal(pruned.removed, 1);
    assert.equal(pruned.remaining, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
