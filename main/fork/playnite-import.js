'use strict';
// [FORK] Imports play history & per-session records from Playnite + playnite-gameactivity-plugin.
// Read-only on Playnite's files. Works even while Playnite is open by reading unlocked GameActivity JSONs directly.

const fs = require('fs');
const path = require('path');
const os = require('os');
const addgames = require('../addgames');

const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

function findGameActivityInside(rootDir) {
  if (!rootDir || !isDir(rootDir)) return null;
  // User picked GameActivity folder directly
  const base = path.basename(rootDir).toLowerCase();
  if (base === 'gameactivity') return rootDir;
  // Direct child GameActivity
  const direct = path.join(rootDir, 'GameActivity');
  if (isDir(direct)) return direct;

  // Check ExtensionsData\* for any folder containing GameActivity
  const edDirs = [];
  if (base === 'extensionsdata') edDirs.push(rootDir);
  else edDirs.push(path.join(rootDir, 'ExtensionsData'));

  for (const ed of edDirs) {
    if (!isDir(ed)) continue;
    let entries = [];
    try { entries = fs.readdirSync(ed, { withFileTypes: true }); } catch { /* no ExtensionsData here */ }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const cand = path.join(ed, e.name, 'GameActivity');
      if (isDir(cand)) return cand;
    }
  }
  return null;
}

function resolvePlaynitePaths(customDir = '') {
  const candidates = [];
  if (customDir) {
    // Support selecting Playnite root, library/, ExtensionsData/, plugin GUID folder, or GameActivity/ directly
    let cur = path.resolve(customDir);
    for (let i = 0; i < 4; i++) {
      candidates.push(cur);
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }

  candidates.push(
    path.join(os.homedir(), 'Downloads', 'Playnite'),
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Playnite'),
    path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Playnite'),
    'C:\\Program Files\\Playnite',
    'C:\\Playnite',
    'D:\\Playnite',
    path.join(os.homedir(), 'Playnite')
  );

  const seen = new Set();
  let foundDb = null;
  let foundGa = null;
  let rootPath = '';

  for (const dir of candidates) {
    if (!dir) continue;
    const key = dir.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    if (!foundGa) {
      const ga = findGameActivityInside(dir);
      if (ga) {
        foundGa = ga;
        if (!rootPath) rootPath = dir;
      }
    }
    if (!foundDb) {
      const db = addgames.find(dir);
      if (db) {
        foundDb = db;
        rootPath = db.app;
      }
    }
    if (foundDb && foundGa) break;
  }

  if (!foundDb && !foundGa) return null;
  return {
    rootPath: rootPath || (foundDb && foundDb.app) || path.dirname(foundGa),
    foundDb,
    gameActivityDir: foundGa
  };
}

function detectPlaynite(customDir = '') {
  const info = resolvePlaynitePaths(customDir);
  if (!info) return { found: false };
  return {
    found: true,
    rootPath: info.rootPath,
    hasLibraryDb: !!info.foundDb,
    gameActivityDir: info.gameActivityDir || ''
  };
}

function buildBoxshelfLookup(shelves = []) {
  const bySteamAppId = new Map();
  const bySystemTitle = new Map();
  const byTitleOnly = new Map();

  for (const sh of shelves || []) {
    const sysId = String(sh.id || '').toLowerCase();
    for (const g of sh.games || []) {
      if (!g || !g.id) continue;
      if (g.appid) bySteamAppId.set(String(g.appid), { id: g.id, systemId: sysId, title: g.title });
      const nt = norm(g.title);
      if (nt) {
        if (!bySystemTitle.has(`${sysId}|${nt}`)) bySystemTitle.set(`${sysId}|${nt}`, { id: g.id, systemId: sysId, title: g.title });
        if (!byTitleOnly.has(nt)) byTitleOnly.set(nt, { id: g.id, systemId: sysId, title: g.title });
      }
    }
  }
  return { bySteamAppId, bySystemTitle, byTitleOnly };
}

function mapSystemId(playniteGame, platformMap) {
  for (const pid of playniteGame.PlatformIds || []) {
    const p = platformMap.get(String(pid).toLowerCase());
    if (!p) continue;
    const spec = p.SpecificationId && addgames.SPEC[p.SpecificationId];
    if (spec) return spec;
    const n = String(p.Name || '');
    if (/playstation 5|ps5/i.test(n)) return 'ps5';
    if (/playstation 4|ps4/i.test(n)) return 'ps4';
    if (/playstation 3|ps3/i.test(n)) return 'ps3';
    if (/playstation 2|ps2/i.test(n)) return 'ps2';
    if (/playstation|psx|ps1/i.test(n)) return 'psx';
    if (/\bpsp\b/i.test(n)) return 'psp';
    if (/switch 2/i.test(n)) return 'sw2';
    if (/switch/i.test(n)) return 'sw';
    if (/gamecube/i.test(n)) return 'gc';
    if (/wii ?u/i.test(n)) return 'wiiu';
    if (/\bwii\b/i.test(n)) return 'wii';
    if (/xbox 360/i.test(n)) return 'x360';
    if (/xbox/i.test(n)) return 'xbox';
    if (/3ds/i.test(n)) return 'n3ds';
    if (/nintendo 64|n64/i.test(n)) return 'n64';
    if (/game ?boy advance|gba/i.test(n)) return 'gba';
    if (/master system/i.test(n)) return 'mastersystem';
    if (/windows|\bpc\b/i.test(n)) return 'pc';
  }
  return null;
}

function resolveBoxshelfGame(pg, sysId, lookup) {
  const gameIdStr = String(pg.GameId || '');
  if (/^\d{3,10}$/.test(gameIdStr) && lookup.bySteamAppId.has(gameIdStr)) {
    return lookup.bySteamAppId.get(gameIdStr);
  }
  const nt = norm(pg.Name);
  if (nt && sysId && lookup.bySystemTitle.has(`${sysId}|${nt}`)) {
    return lookup.bySystemTitle.get(`${sysId}|${nt}`);
  }
  if (nt && lookup.byTitleOnly.has(nt)) {
    return lookup.byTitleOnly.get(nt);
  }
  const finalSys = sysId || 'pc';
  const guid = String(pg.Id || pg._id || nt || 'unknown').toLowerCase();
  return {
    id: finalSys === 'pc' && /^\d{3,10}$/.test(gameIdStr) ? `steam-${gameIdStr}` : `playnite:${guid}`,
    systemId: finalSys,
    title: String(pg.Name || 'Jogo').trim()
  };
}

function parseDateMs(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val > 1e12 ? val : val * 1000;
  const t = Date.parse(String(val));
  return Number.isFinite(t) ? t : 0;
}

async function importFromPlaynite(opts = {}) {
  const info = resolvePlaynitePaths(opts.playniteDir || '');
  if (!info) {
    return {
      ok: false,
      error: 'Pasta do Playnite não encontrada. Selecione a pasta raiz do Playnite (onde ficam Playnite.DesktopApp.exe, library e ExtensionsData) ou diretamente a pasta GameActivity.'
    };
  }

  // Try reading Playnite's LiteDB optionally — if Playnite is open (EBUSY), continue using GameActivity JSONs!
  let lib = { games: [], platforms: [], emulators: [] };
  let dbSkippedReason = '';
  if (info.foundDb) {
    try {
      lib = await addgames.read(info.foundDb);
    } catch (e) {
      dbSkippedReason = /EBUSY|locked|copied/i.test(e.message)
        ? 'Playnite estava aberto (games.db em uso); importado direto dos arquivos do GameActivity.'
        : `games.db ignorado (${e.message}); importado direto do GameActivity.`;
    }
  }

  const platformMap = new Map(lib.platforms.map(p => [String(p.Id || p._id || '').toLowerCase(), p]));
  const gameById = new Map(lib.games.map(g => [String(g.Id || g._id || '').toLowerCase(), g]));
  const lookup = buildBoxshelfLookup(opts.shelves || []);
  const gaDir = info.gameActivityDir;

  const importedSessions = [];
  const gamesCoveredByGA = new Set();
  let gaFilesRead = 0;

  // 1) Read rich per-session JSONs from playnite-gameactivity-plugin (works even while Playnite is open!)
  if (gaDir && isDir(gaDir)) {
    let files = [];
    try { files = fs.readdirSync(gaDir).filter(f => /\.json$/i.test(f)); } catch { /* no GameActivity folder */ }
    for (const file of files) {
      let data = null;
      try { data = JSON.parse(fs.readFileSync(path.join(gaDir, file), 'utf8')); } catch { continue; }
      const items = Array.isArray(data && data.Items) ? data.Items : [];
      if (!items.length) continue;
      gaFilesRead++;

      const guid = String(data.Id || path.basename(file, '.json')).toLowerCase();
      const pg = gameById.get(guid) || { Id: guid, Name: data.Name || 'Jogo', PlatformIds: [] };
      const sysIdFromDb = mapSystemId(pg, platformMap);
      const target = resolveBoxshelfGame(pg, sysIdFromDb, lookup);
      gamesCoveredByGA.add(guid);

      for (const it of items) {
        const startMs = parseDateMs(it && it.DateSession);
        const elapsed = Math.round(Number(it && it.ElapsedSeconds) || 0);
        if (!startMs || elapsed <= 0) continue;
        importedSessions.push({
          id: target.id,
          systemId: target.systemId,
          title: target.title || pg.Name || data.Name || 'Jogo',
          startedAt: startMs,
          endedAt: startMs + elapsed * 1000,
          durationSec: elapsed,
          source: 'playnite-ga'
        });
      }
    }
  }

  // 2) Fallback: games with Playtime in Playnite DB (when Playnite is closed and games.db was readable)
  let dbFallbackGames = 0;
  for (const pg of lib.games) {
    const guid = String(pg.Id || pg._id || '').toLowerCase();
    if (gamesCoveredByGA.has(guid)) continue;
    const playtimeSec = Math.round(Number(pg.Playtime) || 0);
    if (playtimeSec <= 0) continue;
    const sysId = mapSystemId(pg, platformMap);
    const target = resolveBoxshelfGame(pg, sysId, lookup);
    const lastMs = parseDateMs(pg.LastActivity) || parseDateMs(pg.Added) || Date.now();
    const startMs = Math.max(1000, lastMs - playtimeSec * 1000);
    importedSessions.push({
      id: target.id,
      systemId: target.systemId,
      title: target.title || pg.Name || 'Jogo',
      startedAt: startMs,
      endedAt: lastMs,
      durationSec: playtimeSec,
      source: 'playnite-db'
    });
    dbFallbackGames++;
  }

  if (!importedSessions.length && dbSkippedReason) {
    return {
      ok: false,
      error: `Nenhuma sessão encontrada no GameActivity e ${dbSkippedReason}`
    };
  }

  return {
    ok: true,
    playnitePath: info.rootPath,
    gameActivityDir: gaDir || '',
    gaFilesRead,
    dbFallbackGames,
    dbSkippedReason,
    sessions: importedSessions
  };
}

module.exports = {
  detectPlaynite,
  resolvePlaynitePaths,
  importFromPlaynite
};
