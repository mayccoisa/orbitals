'use strict';
// [FORK] Memory Card / Save Vault — versioned ZIP save backups, Ludusavi/SaveVault integration & PC/Emulator auto-discovery.
// Discovers automatically:
//   1. SaveVault / Ludusavi backups (~/ludusavi-backup/*/mapping.yaml -> Steam & Non-Steam PC games + live save paths)
//   2. Steam userdata saves (<Steam>/userdata/<uid>/<appId>/remote...) matched against library games
//   3. Non-Steam / Local / Custom PC game saves in Saved Games, My Games, LocalLow, Roaming, Local, Documents & game folders
//   4. Console Emulator Memory Cards (PCSX2, DuckStation, Dolphin, PPSSPP, Eden/Switch, RPCS3, shadPS4, Xenia, Citra)
//   5. External RecompLauncher .backups

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const FORK_EMU = require('../../renderer/fork/util/emuladores.js');
const fsx = require('./util/fsx');
const { isInside, isSameOrInside, dangerousRootReason } = require('./util/safe-path');
const { steamIdsForNames } = require('./ludusavi-manifest');

let dataDir = null;
let vaultFile = null;
let backupsRoot = null;
let customLudusaviDir = undefined; // undefined = auto-detect; '' = disabled (for isolated unit tests)
let customManifestPath = undefined; // Ludusavi manifest: undefined = %APPDATA%\ludusavi\manifest.yaml; '' = disabled
let log = () => {};
const logf = (...a) => { try { log('[fork:savevault]', ...a); } catch { /* logger itself failed */ } };

const slugify = s => String(s || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'item';
const EXTERNAL_TTL_MS = 5 * 60 * 1000;
const PC_DETECT_TTL_MS = 60 * 1000;
const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const ALLOWED_INTERVALS_MIN = [15, 30, 60, 180, 360, 720, 1440];
const DEFAULT_SCHEDULE = {
  enabled: true,
  intervalMin: 60,
  includeDetected: true,
  lastRunAt: 0,
  lastResult: null
};
let externalCache = null; // { at, list }
let pcDetectCache = null; // { at, sig, list }
let storeChain = Promise.resolve();
let batchRunning = false;

const IGNORED_STEAM_APPIDS = new Set(['0', '7', '760', '241100', '228980']);
const GENERIC_PC_DIR_NAMES = new Set([
  'microsoft', 'windows', 'google', 'mozilla', 'nvidia', 'nvidia corporation', 'amd', 'intel',
  'packages', 'programs', 'temp', 'cache', 'crashdumps', 'd3dscache', 'steam', 'valve',
  'epicgameslauncher', 'unrealengine', 'unity', 'playnite', 'boxshelf', 'electron', 'discord',
  'obs-studio', 'roaming', 'local', 'locallow', 'my games', 'saved games', 'common', 'default'
]);

function normalizeGameKey(name) {
  if (!name) return '';
  return String(name)
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/\b(deluxe|ultimate|complete|definitive|goty|game of the year|director'?s cut|remastered|edition)\b/gi, ' ')
    .replace(/[^\p{L}\p{Nd}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactKey(name) {
  return normalizeGameKey(name).replace(/\s+/g, '');
}

function init(opts = {}) {
  dataDir = opts.userDataDir || dataDir;
  if (Object.prototype.hasOwnProperty.call(opts, 'ludusaviDir')) {
    customLudusaviDir = opts.ludusaviDir;
  }
  if (Object.prototype.hasOwnProperty.call(opts, 'ludusaviManifest')) {
    customManifestPath = opts.ludusaviManifest;
  }
  if (dataDir) {
    vaultFile = path.join(dataDir, 'save-vault.json');
    backupsRoot = path.join(dataDir, 'save-vault');
    try { fs.mkdirSync(backupsRoot, { recursive: true }); } catch (e) { logf('cannot create vault folder:', e.message); }
  }
  if (opts.log) log = opts.log;
  externalCache = null;
  pcDetectCache = null;
}

function resolveLudusaviRoot() {
  if (customLudusaviDir !== undefined) return customLudusaviDir || '';
  try {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const cfgFile = path.join(appData, 'ludusavi', 'config.yaml');
    if (fs.existsSync(cfgFile)) {
      let inBackup = false;
      for (const line of fs.readFileSync(cfgFile, 'utf8').split(/\r?\n/)) {
        if (line.startsWith('backup:')) { inBackup = true; continue; }
        if (inBackup && line.length > 0 && !/^\s/.test(line)) break;
        if (!inBackup) continue;
        const trimmed = line.trim();
        if (trimmed.startsWith('path:')) {
          const val = trimmed.slice('path:'.length).trim().replace(/^['"]|['"]$/g, '');
          if (val && fs.existsSync(val)) return val;
        }
      }
    }
  } catch { /* ignore */ }
  const def = path.join(os.homedir(), 'ludusavi-backup');
  return fs.existsSync(def) ? def : '';
}

async function loadStore() {
  const empty = { version: 1, entries: {} };
  if (!vaultFile) return empty;
  const parsed = await fsx.readJson(vaultFile, null);
  if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') return parsed;
  return empty;
}

function updateStore(fn) {
  const run = storeChain.then(async () => {
    const st = await loadStore();
    const out = await fn(st);
    if (vaultFile) await fsx.writeJsonAtomic(vaultFile, st, true);
    return out;
  });
  storeChain = run.catch(() => {});
  return run;
}

function detectCandidates(cfg = null) {
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const docs = path.join(home, 'Documents');
  const sys = (cfg && cfg.systems) || {};
  const sw = FORK_EMU.lista(sys.sw).map(x => x.exe), ehRyu = exe => /ryujinx|ryubing/i.test(path.basename(exe));
  const ryu = sw.filter(ehRyu).map(exe => path.join(path.dirname(exe), 'portable', 'bis', 'user', 'save'));
  // o Eden pode não ser o padrão: procura na pasta de cada um da lista. A pasta do Ryujinx só vale para ele quando não há Eden
  const eden = sw.filter(exe => !ehRyu(exe)).map(exe => path.join(path.dirname(exe), 'user', 'nand', 'user', 'save'));
  const nas = (id, ...sub) => FORK_EMU.lista(sys[id]).map(x => path.join(path.dirname(x.exe), ...sub)); // o padrão primeiro, depois os outros

  return [
    { id: 'emu:pcsx2', systemId: 'ps2', storeKind: 'emulator', title: 'PCSX2 · Memory Cards (PS2)', dirs: [path.join(docs, 'PCSX2', 'memcards'), ...nas('ps2', 'memcards')] },
    { id: 'emu:duckstation', systemId: 'psx', storeKind: 'emulator', title: 'DuckStation · Memory Cards (PS1)', dirs: [path.join(localAppData, 'DuckStation', 'memcards'), path.join(docs, 'DuckStation', 'memcards'), ...nas('psx', 'memcards')] },
    { id: 'emu:dolphin', systemId: 'gc', storeKind: 'emulator', title: 'Dolphin · Saves (GameCube / Wii)', dirs: [path.join(appData, 'Dolphin Emulator', 'GC'), path.join(docs, 'Dolphin Emulator', 'GC')] },
    { id: 'emu:ppsspp', systemId: 'psp', storeKind: 'emulator', title: 'PPSSPP · SAVEDATA (PSP)', dirs: [...nas('psp', 'memstick', 'PSP', 'SAVEDATA'), path.join(docs, 'PPSSPP', 'PSP', 'SAVEDATA')] },
    { id: 'emu:rpcs3', systemId: 'ps3', storeKind: 'emulator', title: 'RPCS3 · Saves (PS3)', dirs: [...nas('ps3', 'dev_hdd0', 'home', '00000001', 'savedata')] },
    { id: 'emu:eden', systemId: 'sw', storeKind: 'emulator', title: 'Eden / Switch · Saves', dirs: [...eden, path.join(appData, 'eden', 'nand', 'user', 'save'), !eden.length && path.join(appData, 'Ryujinx', 'bis', 'user', 'save')] },
    { id: 'emu:ryujinx', systemId: 'sw', storeKind: 'emulator', title: 'Ryujinx / Switch · Saves', dirs: [...ryu, path.join(appData, 'Ryujinx', 'bis', 'user', 'save')] },
    { id: 'emu:shadps4', systemId: 'ps4', storeKind: 'emulator', title: 'shadPS4 · Saves (PS4)', dirs: [...nas('ps4', 'user', 'savedata'), path.join(appData, 'shadPS4', 'savedata')] },
    { id: 'emu:xenia', systemId: 'x360', storeKind: 'emulator', title: 'Xenia · Content / Saves (Xbox 360)', dirs: [...nas('x360', 'content'), path.join(docs, 'Xenia', 'content')] },
    { id: 'emu:citra', systemId: 'n3ds', storeKind: 'emulator', title: 'Citra · Saves (3DS)', dirs: [path.join(appData, 'Citra', 'sdmc'), ...nas('n3ds', 'user', 'sdmc')] }
  ];
}

async function detectEmulatorSaveRoots(cfg = null) {
  const out = await fsx.mapLimit(detectCandidates(cfg), 4, async c => {
    for (const d of (c.dirs || []).filter(Boolean)) {
      if (await fsx.isDir(d)) {
        const stats = await quickDirStats(d, 2);
        return {
          id: c.id,
          systemId: c.systemId,
          storeKind: 'emulator',
          title: c.title,
          savePath: d,
          autoDetected: true,
          liveBytes: stats.bytes,
          liveFiles: stats.files
        };
      }
    }
    return null;
  });
  // só o Ryujinx no PC: a entrada do Eden já aponta para os saves dele, e uma cópia basta
  return out.filter((x, i) => x && !out.some((y, j) => y && j < i && y.savePath === x.savePath));
}

async function quickDirStats(dirPath, maxDepth = 3) {
  let bytes = 0;
  let files = 0;
  let newestMs = 0;
  const walk = async (cur, depth) => {
    if (files > 250) return;
    let ents;
    try { ents = await fsp.readdir(cur, { withFileTypes: true }); } catch { return; }
    for (const ent of ents) {
      if (files > 250) break;
      const full = path.join(cur, ent.name);
      if (ent.isFile()) {
        if (/^remotecache\.vdf$/i.test(ent.name)) continue;
        const st = await fsx.statOrNull(full);
        if (st && st.size > 0) {
          bytes += st.size;
          files++;
          if (st.mtimeMs > newestMs) newestMs = Math.round(st.mtimeMs);
        }
      } else if (ent.isDirectory() && depth < maxDepth) {
        await walk(full, depth + 1);
      }
    }
  };
  await walk(dirPath, 0);
  return { bytes, files, newestMs };
}

// ---------- Library Index & Ludusavi / Steam / Non-Steam PC Save Discovery ----------

function buildLibraryLookup(shelves = []) {
  const byId = new Map();
  const bySteamAppId = new Map();
  const byNormName = new Map();
  const byCompact = new Map();
  const pcGames = [];

  for (const sh of shelves || []) {
    if (!sh || sh.id === 'home' || sh.id === 'all' || sh.id === 'web') continue; // jogo Web não tem save neste PC
    for (const g of sh.games || []) {
      if (!g || !g.id || g.kind === 'random') continue;
      if (byId.has(g.id)) continue;

      const src = String(g.source || g.store || '').toLowerCase();
      let sysBadge = sh.id;
      let storeKind = 'emulator';

      if (sh.id === 'pc' || sh.id === 'custom' || sh.id === 'recomp' || sh.id === 'local' || sh.id === 'fangames' || sh.id.startsWith('pc-')) {
        if (src === 'steam' || /^pc:steam_(\d+)/i.test(g.id)) {
          sysBadge = 'steam';
          storeKind = 'steam';
        } else if (src === 'epic') { sysBadge = 'epic'; storeKind = 'nonsteam'; }
        else if (src === 'gog') { sysBadge = 'gog'; storeKind = 'nonsteam'; }
        else if (src === 'ubisoft' || src === 'uplay') { sysBadge = 'ubisoft'; storeKind = 'nonsteam'; }
        else if (src === 'ea' || src === 'origin') { sysBadge = 'ea'; storeKind = 'nonsteam'; }
        else if (src === 'xbox') { sysBadge = 'xboxpc'; storeKind = 'nonsteam'; }
        else if (sh.id === 'local' || src === 'local') { sysBadge = 'local'; storeKind = 'nonsteam'; }
        else { sysBadge = 'pc'; storeKind = 'nonsteam'; }
      }

      const cover = (g.art && (g.art.front || g.art.hero || g.art.icon))
        || (g.info && (g.info.bg || (g.info.shots && g.info.shots[0]))) || '';

      let steamAppId = g.appid ? String(g.appid) : '';
      const mSteam = /^pc:steam_(\d+)$/i.exec(g.id);
      if (!steamAppId && mSteam) steamAppId = mSteam[1];

      const rec = {
        id: g.id,
        title: g.title || g.name || g.id,
        systemId: sysBadge,
        shelfId: sh.id,
        storeKind,
        steamAppId,
        dir: g.dir || (g.exe ? path.dirname(g.exe) : ''),
        cover
      };

      byId.set(g.id, rec);
      if (steamAppId) bySteamAppId.set(steamAppId, rec);
      const nk = normalizeGameKey(rec.title);
      if (nk && !byNormName.has(nk)) byNormName.set(nk, rec);
      const ck = compactKey(rec.title);
      if (ck && ck.length >= 4 && !byCompact.has(ck)) byCompact.set(ck, rec);
      if (storeKind === 'steam' || storeKind === 'nonsteam') pcGames.push(rec);
    }
  }

  return { byId, bySteamAppId, byNormName, byCompact, pcGames };
}

function parseLudusaviMappingYaml(txt) {
  if (!txt) return null;
  let name = '';
  let whenMs = 0;
  const drives = {};
  const files = [];
  let section = '';

  const lines = String(txt).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^name:\s*(.+)$/.test(line)) {
      name = RegExp.$1.trim().replace(/^['"]|['"]$/g, '');
      continue;
    }
    if (/^drives:\s*$/.test(line)) { section = 'drives'; continue; }
    if (/^backups:\s*$/.test(line)) { section = 'backups'; continue; }
    if (section === 'drives') {
      const dm = /^\s+(drive-[A-Za-z0-9_-]+):\s*["']?([^"']+)["']?\s*$/.exec(line);
      if (dm) drives[dm[1]] = dm[2];
      continue;
    }
    const wm = /^\s+when:\s*["']?([^"']+)["']?\s*$/.exec(line);
    if (wm && !whenMs) {
      const parsed = Date.parse(wm[1]);
      if (!Number.isNaN(parsed)) whenMs = parsed;
      continue;
    }
    const fm = /^\s{6}"([^"]+)":\s*$/.exec(line) || /^\s{6}'([^']+)':\s*$/.exec(line);
    if (fm) {
      const fPath = fm[1].replace(/\//g, path.sep);
      let fSize = 0;
      for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
        const sm = /^\s{8}size:\s*(\d+)/.exec(lines[j]);
        if (sm) { fSize = Number(sm[1]) || 0; break; }
        if (/^\s{6}["']/.test(lines[j])) break;
      }
      files.push({ path: fPath, size: fSize });
    }
  }
  return { name, whenMs, drives, files };
}

function commonSafeSaveDir(filePaths) {
  if (!filePaths || !filePaths.length) return '';
  const dirs = filePaths.map(p => path.dirname(path.resolve(p)));
  let parts = dirs[0].split(path.sep);
  for (let i = 1; i < dirs.length; i++) {
    const cur = dirs[i].split(path.sep);
    let k = 0;
    while (k < parts.length && k < cur.length && parts[k].toLowerCase() === cur[k].toLowerCase()) k++;
    parts = parts.slice(0, k);
    if (parts.length <= 2) break;
  }
  const candidate = parts.length >= 3 ? parts.join(path.sep) : dirs[0];
  const why = dangerousRootReason(candidate, { appDataDir: dataDir || '', kind: 'save' });
  if (!why) return candidate;
  // Fallback to first file's own parent folder if common ancestor climbed too high (e.g. AppData)
  const firstDir = dirs[0];
  return dangerousRootReason(firstDir, { appDataDir: dataDir || '', kind: 'save' }) ? '' : firstDir;
}

async function scanLudusaviEntries(libLookup) {
  const root = resolveLudusaviRoot();
  if (!root || !(await fsx.isDir(root))) return [];

  let dirs = [];
  try {
    dirs = (await fsp.readdir(root, { withFileTypes: true })).filter(d => d.isDirectory());
  } catch {
    return [];
  }

  // 1. read every mapping.yaml
  const mappings = (await fsx.mapLimit(dirs, 8, async d => {
    const gameBackupDir = path.join(root, d.name);
    const mapFile = path.join(gameBackupDir, 'mapping.yaml');
    if (!(await fsx.isFile(mapFile))) return null;
    let txt = '';
    try { txt = await fsp.readFile(mapFile, 'utf8'); } catch (e) { logf('mapping.yaml unreadable:', mapFile, e.message); return null; }
    const parsed = parseLudusaviMappingYaml(txt);
    if (!parsed || (!parsed.name && !d.name)) return null;
    return { d, gameBackupDir, mapFile, parsed, rawTitle: parsed.name || d.name };
  })).filter(Boolean);

  // 2. [FORK] the Steam id of every backup at once, from Ludusavi's own manifest (ludusavi-manifest.js): a Steam game
  // that saves outside Steam\userdata, or that is not installed right now, is still a Steam game
  let manifestIds = new Map();
  if (customManifestPath !== '') {
    try {
      manifestIds = await steamIdsForNames(mappings.map(m => m.rawTitle), {
        manifestPath: customManifestPath || undefined,
        cacheFile: dataDir ? path.join(dataDir, 'ludusavi-steam-ids.json') : '',
        log
      });
    } catch (e) { logf('steam ids from the Ludusavi manifest failed:', e.message); }
  }

  // 3. one vault entry per backup
  const out = await fsx.mapLimit(mappings, 8, async ({ gameBackupDir, mapFile, parsed, rawTitle }) => {
    const fPaths = parsed.files.map(f => f.path);
    const totalMappedBytes = parsed.files.reduce((acc, f) => acc + (f.size || 0), 0);

    // Check if any file path came from Steam userdata/<uid>/<appid>, else what Ludusavi's manifest says
    let steamAppId = '';
    for (const fp of fPaths) {
      const m = /[\\/]userdata[\\/]\d+[\\/](\d+)(?:[\\/]|$)/i.exec(fp);
      if (m && !IGNORED_STEAM_APPIDS.has(m[1])) { steamAppId = m[1]; break; }
    }
    if (!steamAppId) {
      const fromManifest = manifestIds.get(rawTitle);
      if (fromManifest && !IGNORED_STEAM_APPIDS.has(fromManifest)) steamAppId = fromManifest;
    }

    const matchedLib = (steamAppId && libLookup.bySteamAppId.get(steamAppId))
      || libLookup.byNormName.get(normalizeGameKey(rawTitle))
      || libLookup.byCompact.get(compactKey(rawTitle))
      || null;

    const liveDir = commonSafeSaveDir(fPaths);
    const liveExists = liveDir ? !!(await fsx.statOrNull(liveDir)) : false;

    const entryId = matchedLib ? matchedLib.id : `ludusavi:${slugify(rawTitle)}`;
    const systemId = matchedLib ? matchedLib.systemId : (steamAppId ? 'steam' : 'pc');
    const storeKind = matchedLib ? matchedLib.storeKind : (steamAppId ? 'steam' : 'nonsteam');

    const ludusaviSlot = totalMappedBytes > 0 ? [{
      file: 'SaveVault (Ludusavi)',
      path: mapFile,
      sizeBytes: totalMappedBytes,
      createdAt: parsed.whenMs || Math.round(((await fsx.statOrNull(mapFile)) || {}).mtimeMs || Date.now()),
      note: `Backup SaveVault (${parsed.files.length} ${parsed.files.length === 1 ? 'arquivo' : 'arquivos'})`,
      kind: 'ludusavi',
      readonlySlot: true
    }] : [];

    return {
      id: entryId,
      systemId,
      storeKind,
      steamAppId,
      title: matchedLib ? matchedLib.title : rawTitle,
      savePath: liveExists ? liveDir : '',
      exists: liveExists || ludusaviSlot.length > 0,
      autoDetected: true,
      sourceTag: 'SaveVault',
      cover: matchedLib ? matchedLib.cover : '',
      liveBytes: totalMappedBytes,
      liveFiles: parsed.files.length,
      ludusaviDir: gameBackupDir,
      ludusaviSlots: ludusaviSlot
    };
  });

  return out.filter(Boolean);
}

async function scanLiveSteamUserdataEntries(cfg, libLookup, alreadyFoundIds) {
  const candidates = [
    cfg && cfg.steam && cfg.steam.path,
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam'
  ].filter(Boolean);

  let userdataRoot = '';
  for (const c of candidates) {
    const ud = path.join(c, 'userdata');
    if (await fsx.isDir(ud)) { userdataRoot = ud; break; }
  }
  if (!userdataRoot) return [];

  let userDirs = [];
  try {
    userDirs = (await fsp.readdir(userdataRoot, { withFileTypes: true }))
      .filter(d => d.isDirectory() && /^\d+$/.test(d.name));
  } catch { return []; }

  const found = [];
  const seen = new Set(alreadyFoundIds);

  for (const u of userDirs) {
    const uidDir = path.join(userdataRoot, u.name);
    let appDirs = [];
    try {
      appDirs = (await fsp.readdir(uidDir, { withFileTypes: true }))
        .filter(d => d.isDirectory() && /^\d+$/.test(d.name) && !IGNORED_STEAM_APPIDS.has(d.name));
    } catch { continue; }

    const batch = await fsx.mapLimit(appDirs, 8, async ad => {
      const libGame = libLookup.bySteamAppId.get(ad.name);
      if (!libGame || seen.has(libGame.id)) return null;

      const appSaveDir = path.join(uidDir, ad.name);
      const remoteDir = path.join(appSaveDir, 'remote');
      const targetDir = (await fsx.isDir(remoteDir)) ? remoteDir : appSaveDir;
      if (dangerousRootReason(targetDir, { appDataDir: dataDir || '', kind: 'save' })) return null;

      const stats = await quickDirStats(targetDir, 2);
      if (stats.files <= 0) return null;

      seen.add(libGame.id);
      return {
        id: libGame.id,
        systemId: 'steam',
        storeKind: 'steam',
        title: libGame.title,
        savePath: targetDir,
        exists: true,
        autoDetected: true,
        sourceTag: 'Steam Cloud / Local',
        cover: libGame.cover || '',
        liveBytes: stats.bytes,
        liveFiles: stats.files,
        lastAtHint: stats.newestMs
      };
    });
    found.push(...batch.filter(Boolean));
  }

  return found;
}

async function scanLiveNonSteamPcEntries(libLookup, alreadyFoundIds) {
  const seen = new Set(alreadyFoundIds);
  const remainingGames = libLookup.pcGames.filter(g => !seen.has(g.id));
  if (!remainingGames.length) return [];

  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const localLow = path.join(home, 'AppData', 'LocalLow');
  const savedGames = path.join(home, 'Saved Games');
  const docs = path.join(home, 'Documents');
  const myGames = path.join(docs, 'My Games');

  // Build index of candidate save folders across standard Windows PC save locations (depth 1 & studio/game depth 2)
  const saveFolderByCompact = new Map();

  const indexBase = async (baseDir, allowDepth2 = false) => {
    if (!(await fsx.isDir(baseDir))) return;
    let level1 = [];
    try { level1 = (await fsp.readdir(baseDir, { withFileTypes: true })).filter(d => d.isDirectory()); } catch { return; }
    for (const d1 of level1) {
      const low1 = d1.name.toLowerCase();
      if (GENERIC_PC_DIR_NAMES.has(low1) || d1.name.startsWith('.')) continue;
      const full1 = path.join(baseDir, d1.name);
      const ck1 = compactKey(d1.name);
      if (ck1.length >= 4 && !saveFolderByCompact.has(ck1)) {
        saveFolderByCompact.set(ck1, full1);
      }
      if (allowDepth2) {
        let level2 = [];
        try { level2 = (await fsp.readdir(full1, { withFileTypes: true })).filter(d => d.isDirectory()); } catch { continue; }
        for (const d2 of level2.slice(0, 25)) {
          if (GENERIC_PC_DIR_NAMES.has(d2.name.toLowerCase()) || d2.name.startsWith('.')) continue;
          const ck2 = compactKey(d2.name);
          if (ck2.length >= 4 && !saveFolderByCompact.has(ck2)) {
            saveFolderByCompact.set(ck2, path.join(full1, d2.name));
          }
        }
      }
    }
  };

  await Promise.all([
    indexBase(savedGames, true),
    indexBase(myGames, false),
    indexBase(localLow, true),
    indexBase(appData, true),
    indexBase(localAppData, true),
    indexBase(docs, false)
  ]);

  const found = await fsx.mapLimit(remainingGames, 8, async g => {
    if (seen.has(g.id)) return null;
    const ck = compactKey(g.title);
    let candidateDir = ck.length >= 4 ? (saveFolderByCompact.get(ck) || '') : '';

    // Also check portable save subfolders inside Local/Custom game directory
    if (!candidateDir && g.dir && (await fsx.isDir(g.dir))) {
      for (const sub of ['saves', 'save', 'SaveData', 'Saved', 'userdata', 'Profile']) {
        const p = path.join(g.dir, sub);
        if (await fsx.isDir(p)) { candidateDir = p; break; }
      }
    }

    if (!candidateDir) return null;
    if (dangerousRootReason(candidateDir, { appDataDir: dataDir || '', kind: 'save' })) return null;

    const stats = await quickDirStats(candidateDir, 3);
    if (stats.files <= 0) return null;

    seen.add(g.id);
    return {
      id: g.id,
      systemId: g.systemId || 'local',
      storeKind: g.storeKind || 'nonsteam',
      title: g.title,
      savePath: candidateDir,
      exists: true,
      autoDetected: true,
      sourceTag: g.systemId === 'local' ? 'Jogo Local' : 'PC Save',
      cover: g.cover || '',
      liveBytes: stats.bytes,
      liveFiles: stats.files,
      lastAtHint: stats.newestMs
    };
  });

  return found.filter(Boolean);
}

async function detectAllAutoEntries(cfg = null, shelves = [], force = false) {
  const emu = await detectEmulatorSaveRoots(cfg);
  const shelfCount = Array.isArray(shelves) ? shelves.reduce((acc, s) => acc + ((s && s.games && s.games.length) || 0), 0) : 0;
  const ludRoot = resolveLudusaviRoot();
  const sig = `${shelfCount}|${ludRoot}`;

  let pcEntries = [];
  if (!force && pcDetectCache && pcDetectCache.sig === sig && (Date.now() - pcDetectCache.at < PC_DETECT_TTL_MS)) {
    pcEntries = pcDetectCache.list;
  } else {
    const libLookup = buildLibraryLookup(shelves);
    const lud = await scanLudusaviEntries(libLookup);
    const seenIds = new Set(lud.map(e => e.id));
    const steamLive = await scanLiveSteamUserdataEntries(cfg, libLookup, seenIds);
    for (const s of steamLive) seenIds.add(s.id);
    const nonSteamLive = await scanLiveNonSteamPcEntries(libLookup, seenIds);
    pcEntries = [...lud, ...steamLive, ...nonSteamLive];
    pcDetectCache = { at: Date.now(), sig, list: pcEntries };
  }

  return [...emu, ...pcEntries];
}

function withTimeout(p, ms, fallback) {
  let t;
  return Promise.race([p, new Promise(r => { t = setTimeout(() => r(fallback), ms); })]).finally(() => clearTimeout(t));
}

async function scanExternalRecompBackups(force = false) {
  if (!force && externalCache && Date.now() - externalCache.at < EXTERNAL_TTL_MS) return externalCache.list;
  const roots = [];
  if (process.platform === 'win32') {
    const letters = [];
    for (let code = 67; code <= 90; code++) letters.push(String.fromCharCode(code) + ':\\');
    const alive = await Promise.all(letters.map(d => withTimeout(fsx.isDir(d), 1500, false)));
    letters.forEach((drv, i) => { if (alive[i]) roots.push(path.join(drv, 'Recomp Launcher', '.backups'), path.join(drv, 'Recomp', '.backups')); });
  }
  const out = [];
  for (const r of roots) {
    let dirs = [];
    try { dirs = (await fsp.readdir(r, { withFileTypes: true })).filter(e => e.isDirectory()); } catch { continue; }
    for (const d of dirs) {
      const full = path.join(r, d.name);
      let names = [];
      try { names = (await fsp.readdir(full)).filter(f => /\.zip$/i.test(f)); } catch { continue; }
      const zips = (await fsx.mapLimit(names, 8, async f => {
        const p = path.join(full, f);
        const st = await fsx.statOrNull(p);
        if (!st) return null;
        const tsNum = Number(path.basename(f, '.zip'));
        const createdAt = Number.isFinite(tsNum) && tsNum > 1e9 ? (tsNum > 1e12 ? tsNum : tsNum * 1000) : Math.round(st.mtimeMs);
        return { file: f, path: p, sizeBytes: st.size, createdAt, note: 'RecompLauncher' };
      })).filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
      if (!zips.length) continue;
      out.push({
        id: `recomp:${d.name}`,
        systemId: 'pc',
        storeKind: 'nonsteam',
        title: d.name.replace(/[-_]+/g, ' '),
        savePath: '',
        external: true,
        source: 'RecompLauncher',
        backupDir: full,
        snapshots: zips
      });
    }
  }
  externalCache = { at: Date.now(), list: out };
  return out;
}

async function listSnapshotsForSlug(slug) {
  if (!backupsRoot) return [];
  const dir = path.join(backupsRoot, slug);
  let names;
  try { names = (await fsp.readdir(dir)).filter(f => /\.zip$/i.test(f)); } catch { return []; }
  const metaMap = await fsx.readJson(path.join(dir, 'index.json'), {}) || {};
  const files = await fsx.mapLimit(names, 8, async f => {
    const p = path.join(dir, f);
    const st = await fsx.statOrNull(p);
    if (!st) return null;
    const info = metaMap[f] || {};
    return {
      file: f,
      path: p,
      sizeBytes: st.size,
      createdAt: info.createdAt || Math.round(st.mtimeMs),
      note: info.note || '',
      pinned: !!info.pinned
    };
  });
  return files.filter(Boolean).sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt - a.createdAt;
  });
}

async function writeSnapshotNote(dir, file, meta) {
  const idxFile = path.join(dir, 'index.json');
  const map = (await fsx.readJson(idxFile, {})) || {};
  map[file] = meta;
  await fsx.writeJsonAtomic(idxFile, map, true);
}

function runPs(script, envVars = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: 120000, env: { ...process.env, ...envVars } },
      (err, out, errOut) => {
        if (err) return reject(new Error(String(errOut || err.message || 'PowerShell error').trim().slice(0, 300)));
        resolve(String(out || ''));
      }
    );
  });
}

function isPlatformAutoEnabled(st, systemId) {
  const sys = String(systemId || 'pc').toLowerCase();
  const map = st && st.platformAuto && typeof st.platformAuto === 'object' ? st.platformAuto : {};
  return map[sys] !== false;
}

async function listAll(cfg = null, shelves = [], { force = false } = {}) {
  const st = await loadStore();
  const knownIds = new Set(Object.keys(st.entries || {}));
  const libLookup = buildLibraryLookup(shelves);
  const autoAll = await detectAllAutoEntries(cfg, shelves, force);
  const autoById = new Map(autoAll.map(a => [a.id, a]));

  const own = await fsx.mapLimit(Object.entries(st.entries || {}), 4, async ([id, e]) => {
    const slug = e.slug || slugify(e.title || id);
    const libMatch = libLookup.byId.get(id) || libLookup.byNormName.get(normalizeGameKey(e.title || ''));
    const autoMatch = autoById.get(id);
    const zipSnaps = await listSnapshotsForSlug(slug);
    const extraSlots = (autoMatch && autoMatch.ludusaviSlots) || [];
    const liveStats = e.savePath && (await fsx.isDir(e.savePath)) ? await quickDirStats(e.savePath, 2) : { bytes: 0, files: 0 };
    const sysId = (libMatch && libMatch.systemId) || e.systemId || 'pc';

    return {
      id,
      systemId: sysId,
      storeKind: (libMatch && libMatch.storeKind) || (String(id).startsWith('emu:') ? 'emulator' : 'nonsteam'),
      title: (libMatch && libMatch.title) || e.title || id,
      savePath: e.savePath || '',
      autoBackup: e.autoBackup !== false,
      slug,
      cover: (libMatch && libMatch.cover) || (autoMatch && autoMatch.cover) || '',
      liveBytes: liveStats.bytes || (autoMatch && autoMatch.liveBytes) || 0,
      liveFiles: liveStats.files || (autoMatch && autoMatch.liveFiles) || 0,
      exists: !!(e.savePath && (await fsx.statOrNull(e.savePath))),
      snapshots: [...zipSnaps, ...extraSlots]
    };
  });

  const detected = autoAll.filter(d => !knownIds.has(d.id));
  const det = await fsx.mapLimit(detected, 6, async d => {
    const slug = slugify(`${d.systemId || 'pc'}-${d.title || d.id}`);
    const zipSnaps = await listSnapshotsForSlug(slug);
    const extraSlots = d.ludusaviSlots || [];
    return {
      ...d,
      autoBackup: isPlatformAutoEnabled(st, d.systemId),
      slug,
      snapshots: [...zipSnaps, ...extraSlots]
    };
  });

  const entries = [...own, ...det];
  const external = await scanExternalRecompBackups(force);
  const trash = await listTrash();
  const activeBytes = entries.reduce((acc, e) => acc + (e.snapshots || []).filter(s => !s.readonlySlot).reduce((a, s) => a + (Number(s.sizeBytes) || 0), 0), 0);
  const trashBytes = trash.reduce((acc, it) => acc + (Number(it.sizeBytes) || 0), 0);
  return {
    entries,
    external,
    trash,
    platformAuto: (st.platformAuto && typeof st.platformAuto === 'object') ? st.platformAuto : {},
    storage: { activeBytes, trashBytes, totalBytes: activeBytes + trashBytes },
    vaultRoot: backupsRoot || ''
  };
}

function makeEntry(prev, { id, systemId, title, savePath, autoBackup }) {
  return {
    id: String(id).slice(0, 1024),
    systemId: String(systemId || prev.systemId || 'pc').toLowerCase().slice(0, 32),
    title: String(title || prev.title || id).trim().slice(0, 160),
    savePath: String(savePath).trim().slice(0, 1024),
    autoBackup: autoBackup !== undefined ? !!autoBackup : (prev.autoBackup !== undefined ? !!prev.autoBackup : true),
    slug: prev.slug || slugify(`${systemId || 'pc'}-${title || id}`)
  };
}

async function registerEntry({ id, systemId, title, savePath, autoBackup }) {
  if (!id || !savePath) throw new Error('Informe o jogo/sistema e a pasta de save.');
  const why = dangerousRootReason(String(savePath), { appDataDir: dataDir || '', kind: 'save' });
  if (why) throw new Error(`Pasta de save não permitida: ${why}`);
  return updateStore(st => {
    const prev = st.entries[id] || {};
    st.entries[id] = makeEntry(prev, { id, systemId, title, savePath, autoBackup });
    return st.entries[id];
  });
}

async function toggleAutoBackup(id, enabled, cfg = null, shelves = []) {
  let det = null;
  const st0 = await loadStore();
  if (!st0.entries[id]) {
    det = (await detectAllAutoEntries(cfg, shelves)).find(d => d.id === id && d.savePath) || null;
  }
  return updateStore(st => {
    if (!st.entries[id]) {
      if (!det || !det.savePath) return false;
      st.entries[id] = makeEntry({}, { id: det.id, systemId: det.systemId, title: det.title, savePath: det.savePath, autoBackup: !!enabled });
      return true;
    }
    st.entries[id].autoBackup = !!enabled;
    return true;
  });
}

async function togglePlatformAuto(systemId, enabled) {
  const sys = String(systemId || '').trim().toLowerCase().slice(0, 32);
  if (!sys) return false;
  return updateStore(st => {
    st.platformAuto = (st.platformAuto && typeof st.platformAuto === 'object') ? st.platformAuto : {};
    st.platformAuto[sys] = !!enabled;
    for (const e of Object.values(st.entries || {})) {
      if (e && String(e.systemId || 'pc').toLowerCase() === sys) {
        e.autoBackup = !!enabled;
      }
    }
    return true;
  });
}

// Onboarding (D8): backup automático para todo jogo com saves encontrados agora, numa gravação só. Um jogo que a pessoa já
// configurou (está em entries) fica como está. Devolve quantos foram ligados.
async function enableAutoForDetected(cfg = null, shelves = []) {
  const det = (await detectAllAutoEntries(cfg, shelves)).filter(d => d && d.id && d.savePath);
  let n = 0;
  await updateStore(st => {
    for (const d of det) {
      if (st.entries[d.id]) continue;
      st.entries[d.id] = makeEntry({}, { id: d.id, systemId: d.systemId, title: d.title, savePath: d.savePath, autoBackup: true });
      n++;
    }
    return n > 0;
  });
  return n;
}

async function resolveEntryForBackup({ id, systemId, title, savePath, cfg, shelves = [] }) {
  const st = await loadStore();
  if (st.entries[id]) return st.entries[id];
  const det = (await detectAllAutoEntries(cfg, shelves)).find(d => d.id === id && d.savePath);
  if (!det) {
    if (savePath) throw new Error('Pasta de save desconhecida: vincule a pasta pelo botão de escolher pasta.');
    throw new Error('Nenhuma pasta de save ativa encontrada neste PC para este jogo.');
  }
  return registerEntry({ id, systemId: systemId || det.systemId, title: title || det.title, savePath: det.savePath });
}

async function backupNow({ id, systemId, title, savePath, note = '', cfg = null, shelves = [] }) {
  if (!backupsRoot) throw new Error('Memory Card não inicializado.');
  const entry = await resolveEntryForBackup({ id, systemId, title, savePath, cfg, shelves });
  const src = entry.savePath;
  const st = src ? await fsx.statOrNull(src) : null;
  if (!st) throw new Error(`Pasta/arquivo de save não encontrado: ${src}`);

  const destDir = path.join(backupsRoot, entry.slug);
  await fsp.mkdir(destDir, { recursive: true });
  let now = Date.now();
  while (await fsx.exists(path.join(destDir, `${now}.zip`))) now++;
  const zipName = `${now}.zip`;
  const zipPath = path.join(destDir, zipName);

  const ps = st.isDirectory()
    ? `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$want = @(Get-ChildItem -LiteralPath $env:SV_SRC -Recurse -Force -File).Count
if ($want -eq 0) { throw 'A pasta de save está vazia.' }
[IO.Compression.ZipFile]::CreateFromDirectory($env:SV_SRC, $env:SV_DST, [IO.Compression.CompressionLevel]::Optimal, $false)
$z = [IO.Compression.ZipFile]::OpenRead($env:SV_DST)
try { $got = @($z.Entries | Where-Object { $_.Name -ne '' }).Count } finally { $z.Dispose() }
if ($got -ne $want) { throw "Backup incompleto: $got de $want arquivos." }
`
    : `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::Open($env:SV_DST, [IO.Compression.ZipArchiveMode]::Create)
try { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $env:SV_SRC, [IO.Path]::GetFileName($env:SV_SRC)) } finally { $z.Dispose() }
`;

  try {
    await runPs(ps, { SV_SRC: src, SV_DST: zipPath });
  } catch (e) {
    await fsp.unlink(zipPath).catch(() => {});
    throw e;
  }
  const zst = await fsp.stat(zipPath);
  if (!zst.size) throw new Error('O backup gerado está vazio.');
  const meta = { createdAt: now, note: String(note || '').slice(0, 120), sizeBytes: zst.size };
  await writeSnapshotNote(destDir, zipName, meta);
  logf('backup created:', entry.title, zipName, zst.size, 'bytes');
  return { ok: true, entry, snapshot: { file: zipName, path: zipPath, ...meta } };
}

async function allowedZipRoots() {
  const roots = backupsRoot ? [backupsRoot] : [];
  for (const e of await scanExternalRecompBackups()) roots.push(e.backupDir);
  return roots;
}

async function isEmptyDir(dir) {
  try { return (await fsp.readdir(dir)).length === 0; } catch { return true; }
}

async function restoreLudusaviMapping(mapFilePath, entryId, cfg, shelves) {
  const ludRoot = resolveLudusaviRoot();
  if (!ludRoot || !isInside(mapFilePath, ludRoot)) {
    throw new Error('Mapeamento SaveVault fora da pasta autorizada.');
  }
  const txt = await fsp.readFile(mapFilePath, 'utf8');
  const parsed = parseLudusaviMappingYaml(txt);
  if (!parsed || !parsed.files.length) throw new Error('Mapeamento SaveVault sem arquivos para restaurar.');

  const gameBackupDir = path.dirname(mapFilePath);
  const invDrives = {};
  for (const [label, drv] of Object.entries(parsed.drives || {})) {
    invDrives[String(drv).replace(/[\\/]+$/, '').toLowerCase()] = label;
  }

  const liveDir = commonSafeSaveDir(parsed.files.map(f => f.path));
  if (liveDir && (await fsx.statOrNull(liveDir)) && !(await isEmptyDir(liveDir))) {
    await backupNow({ id: entryId, savePath: liveDir, note: 'Auto-backup antes de restaurar SaveVault', cfg, shelves });
  }

  let restoredFiles = 0;
  for (const f of parsed.files) {
    const dest = path.resolve(f.path);
    if (dangerousRootReason(path.dirname(dest), { appDataDir: dataDir || '', kind: 'save' })) continue;
    const mDrv = /^([A-Za-z]:)[\\/](.+)$/.exec(dest);
    if (!mDrv) continue;
    const drvLabel = invDrives[mDrv[1].toLowerCase()] || `drive-${mDrv[1][0].toUpperCase()}`;
    const src = path.join(gameBackupDir, drvLabel, mDrv[2]);
    if (!(await fsx.isFile(src))) continue;
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.copyFile(src, dest);
    restoredFiles++;
  }
  if (!restoredFiles) throw new Error('Nenhum arquivo correspondente encontrado na pasta do SaveVault.');
  return { ok: true, restored: `SaveVault (${restoredFiles} arquivos)` };
}

async function restoreSnapshot({ id, zipPath, cfg = null, shelves = [] }, trashItem = null) {
  const zip = String(zipPath || '');
  if (/mapping\.yaml$/i.test(zip)) {
    return restoreLudusaviMapping(zip, id, cfg, shelves);
  }

  const st = await loadStore();
  let entry = st.entries[id];
  if (!entry) {
    const det = (await detectAllAutoEntries(cfg, shelves)).find(d => d.id === id && d.savePath);
    if (det) entry = await registerEntry({ id: det.id, systemId: det.systemId, title: det.title, savePath: det.savePath });
  }
  if (!entry || !entry.savePath) throw new Error('Item não encontrado ou sem pasta de save vinculada.');
  if (!/\.zip$/i.test(zip) || !(await allowedZipRoots()).some(r => isInside(zip, r))) {
    throw new Error('Só backups do Memory Card ou do RecompLauncher podem ser restaurados.');
  }
  if (!(await fsx.isFile(zip))) throw new Error('Arquivo de backup (.zip) não encontrado.');

  const target = path.resolve(entry.savePath);
  const cur = await fsx.statOrNull(target);
  const targetIsFile = !!(cur && cur.isFile());

  let safety = null;
  const hasData = cur && (targetIsFile ? cur.size > 0 : !(await isEmptyDir(target)));
  if (hasData) {
    try {
      safety = await backupNow({ id, note: 'Auto-backup antes de restaurar', cfg, shelves });
    } catch (e) {
      throw new Error('Backup de segurança falhou; restauração cancelada: ' + e.message);
    }
  }

  const stamp = Date.now();
  const tmpDir = `${target}.restore-${stamp}`;
  const oldPath = `${target}.old-${stamp}`;
  await fsp.mkdir(tmpDir, { recursive: true });
  try {
    await runPs(`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($env:SV_ZIP, $env:SV_DST)
`, { SV_ZIP: zip, SV_DST: tmpDir });
    if (await isEmptyDir(tmpDir)) throw new Error('O backup está vazio.');
  } catch (e) {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    throw e;
  }

  let incoming = tmpDir;
  if (targetIsFile) {
    incoming = path.join(tmpDir, path.basename(target));
    if (!(await fsx.isFile(incoming))) {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      throw new Error('O backup não contém o arquivo de save esperado.');
    }
  }

  let movedOld = false;
  try {
    if (cur) { await fsp.rename(target, oldPath); movedOld = true; }
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.rename(incoming, target);
  } catch (e) {
    if (movedOld) await fsp.rename(oldPath, target).catch(err => logf('ROLLBACK FAILED, original kept at', oldPath, err.message));
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    throw new Error('Não foi possível trocar a pasta de save (ela está em uso?): ' + e.message);
  }

  if (movedOld) {
    if (trashItem) {
      await trashItem(oldPath).catch(e => logf('previous save folder kept at', oldPath, '(trash failed:', e.message + ')'));
    } else {
      await fsp.rm(oldPath, { recursive: true, force: true }).catch(() => {});
    }
  }
  if (targetIsFile) await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  logf('restored:', entry.title, path.basename(zip));
  return { ok: true, restored: path.basename(zip), safetyFile: safety && safety.snapshot && safety.snapshot.file };
}

function trashRootDir() {
  return backupsRoot ? path.join(backupsRoot, '_trash') : '';
}

let trashChain = Promise.resolve();
// Uma operação da lixeira por vez: duas juntas gravavam a lista por cima uma da outra e o backup sumia das duas telas
function inTrash(fn) {
  return (...args) => {
    const run = trashChain.then(() => fn(...args));
    trashChain = run.catch(() => {}); // quem chamou recebe o erro; a fila segue
    return run;
  };
}

async function loadTrashManifest() {
  const dir = trashRootDir();
  if (!dir) return { items: [] };
  const data = await fsx.readJson(path.join(dir, 'trash.json'), { items: [] });
  // o caminho sai do id: a pasta de dados pode ter mudado de lugar
  return { items: (Array.isArray(data && data.items) ? data.items : []).map(it => it && /^[\w-]+$/.test(String(it.id)) ? { ...it, trashPath: path.join(dir, `${it.id}.zip`) } : it) };
}

const unlinkIfThere = f => fsp.unlink(f).catch(e => { if (e.code !== 'ENOENT') throw e; });

async function saveTrashManifest(manifest) {
  const dir = trashRootDir();
  if (!dir) return;
  await fsp.mkdir(dir, { recursive: true });
  await fsx.writeJsonAtomic(path.join(dir, 'trash.json'), { items: manifest.items || [] }, true);
}

const listTrash = inTrash(async function (nowMs = Date.now()) {
  const dir = trashRootDir();
  if (!dir) return [];
  const manifest = await loadTrashManifest();
  const kept = [];
  let changed = false;
  for (const it of manifest.items) {
    if (!it || !it.id || !it.trashPath) { changed = true; continue; }
    const expired = Number(it.expiresAt) > 0 && nowMs >= Number(it.expiresAt);
    const exists = await fsx.isFile(it.trashPath);
    if (expired || !exists) {
      if (exists && isInside(it.trashPath, dir)) {
        try { await unlinkIfThere(it.trashPath); } catch (e) { logf('expired trash item kept:', it.title, e.message); kept.push({ ...it, daysLeft: 1 }); continue; }
      }
      changed = true;
      continue;
    }
    const daysLeft = Math.max(1, Math.ceil((Number(it.expiresAt) - nowMs) / 86400e3));
    kept.push({ ...it, daysLeft });
  }
  if (changed) await saveTrashManifest({ items: kept.map(({ daysLeft, ...rest }) => rest) });
  return kept.sort((a, b) => (Number(b.deletedAt) || 0) - (Number(a.deletedAt) || 0));
});

async function updateSnapshotMeta({ zipPath, note, pinned }) {
  if (!zipPath || !backupsRoot) throw new Error('Backup inválido.');
  const zip = String(zipPath);
  const tDir = trashRootDir();
  if (!/\.zip$/i.test(zip) || !isInside(zip, backupsRoot) || (tDir && isInside(zip, tDir))) {
    throw new Error('Somente blocos .zip do Memory Card podem ser editados.');
  }
  if (!(await fsx.isFile(zip))) throw new Error('Arquivo de backup não encontrado.');
  const dir = path.dirname(zip);
  const file = path.basename(zip);
  const idxFile = path.join(dir, 'index.json');
  const map = (await fsx.readJson(idxFile, {})) || {};
  const prev = map[file] || {};
  const st = await fsx.statOrNull(zip);
  const next = {
    createdAt: prev.createdAt || (st ? Math.round(st.mtimeMs) : Date.now()),
    sizeBytes: prev.sizeBytes || (st ? st.size : 0),
    note: note !== undefined ? String(note || '').trim().slice(0, 120) : (prev.note || ''),
    pinned: pinned !== undefined ? !!pinned : !!prev.pinned
  };
  map[file] = next;
  await fsx.writeJsonAtomic(idxFile, map, true);
  return { ok: true, meta: next };
}

const deleteSnapshot = inTrash(async function ({ zipPath, entryId = '', title = '', systemId = '' }) {
  if (!zipPath || !backupsRoot) return { ok: false };
  const zip = String(zipPath);
  const tDir = trashRootDir();
  if (!/\.zip$/i.test(zip) || !isInside(zip, backupsRoot) || (tDir && isInside(zip, tDir))) {
    throw new Error('Somente blocos .zip gravados no Memory Card podem ser removidos.');
  }
  if (!(await fsx.isFile(zip))) return { ok: false };

  const dir = path.dirname(zip);
  const file = path.basename(zip);
  const slug = path.basename(dir);
  const idxFile = path.join(dir, 'index.json');
  const map = (await fsx.readJson(idxFile, {})) || {};
  const info = map[file] || {};
  if (info.pinned) {
    throw new Error('Este backup está fixado. Desfixe antes de excluir.');
  }

  const zst = await fsx.statOrNull(zip);
  const now = Date.now();
  const trashId = `${now}-${Math.random().toString(36).slice(2, 8)}`;
  const trashPath = path.join(tDir, `${trashId}.zip`);

  const st = await loadStore();
  const known = (entryId && st.entries && st.entries[entryId])
    || Object.values(st.entries || {}).find(e => e && e.slug === slug)
    || null;
  const item = {
    id: trashId,
    slug,
    file,
    entryId: entryId || (known && known.id) || slug,
    title: title || (known && known.title) || slug,
    systemId: systemId || (known && known.systemId) || 'pc',
    note: info.note || '',
    sizeBytes: info.sizeBytes || (zst ? zst.size : 0),
    createdAt: info.createdAt || (zst ? Math.round(zst.mtimeMs) : now),
    deletedAt: now,
    expiresAt: now + TRASH_RETENTION_MS,
    trashPath
  };
  const manifest = await loadTrashManifest();
  manifest.items.unshift(item);
  await saveTrashManifest(manifest); // antes de mover: se a lista não grava, o backup fica onde está
  try {
    try { await fsp.rename(zip, trashPath); } catch {
      await fsp.copyFile(zip, trashPath); // outro disco, ou o arquivo preso por instantes
      await fsp.unlink(zip);
    }
  } catch (e) {
    await fsp.unlink(trashPath).catch(() => {}); // cópia pela metade, se houver
    manifest.items.shift();
    await saveTrashManifest(manifest);
    throw e;
  }
  if (map[file]) {
    delete map[file];
    await fsx.writeJsonAtomic(idxFile, map, true);
  }
  logf('moved snapshot to trash (30d):', item.title, file);
  return { ok: true, trashed: item };
});

const restoreFromTrash = inTrash(async function ({ trashId }) {
  const dir = trashRootDir();
  if (!dir || !trashId) throw new Error('Item da lixeira inválido.');
  const manifest = await loadTrashManifest();
  const idx = manifest.items.findIndex(x => x && x.id === String(trashId));
  if (idx < 0) throw new Error('Backup não encontrado na lixeira.');
  const item = manifest.items[idx];
  if (!item.trashPath || !isInside(item.trashPath, dir) || !(await fsx.isFile(item.trashPath))) {
    manifest.items.splice(idx, 1);
    await saveTrashManifest(manifest);
    throw new Error('Arquivo do backup não está mais disponível na lixeira.');
  }
  const destDir = path.join(backupsRoot, item.slug || 'restored');
  await fsp.mkdir(destDir, { recursive: true });
  let fileName = item.file && /\.zip$/i.test(item.file) ? path.basename(item.file) : `${Date.now()}.zip`;
  let destPath = path.join(destDir, fileName);
  if (await fsx.exists(destPath)) {
    fileName = `${Date.now()}.zip`;
    destPath = path.join(destDir, fileName);
  }
  try {
    await fsp.rename(item.trashPath, destPath);
  } catch {
    await fsp.copyFile(item.trashPath, destPath);
    await fsp.unlink(item.trashPath);
  }
  await writeSnapshotNote(destDir, fileName, {
    createdAt: item.createdAt || Date.now(),
    note: item.note || '',
    sizeBytes: item.sizeBytes || 0,
    pinned: false
  });
  manifest.items.splice(idx, 1);
  await saveTrashManifest(manifest);
  logf('restored snapshot from trash:', item.title, fileName);
  return { ok: true, restoredFile: fileName };
});

const purgeTrashItem = inTrash(async function ({ trashId }) {
  const dir = trashRootDir();
  if (!dir || !trashId) return { ok: false };
  const manifest = await loadTrashManifest();
  const idx = manifest.items.findIndex(x => x && x.id === String(trashId));
  if (idx < 0) return { ok: false };
  const item = manifest.items[idx];
  if (item && item.trashPath && isInside(item.trashPath, dir)) {
    await unlinkIfThere(item.trashPath);
  }
  manifest.items.splice(idx, 1);
  await saveTrashManifest(manifest);
  return { ok: true };
});

const emptyTrash = inTrash(async function () {
  const dir = trashRootDir();
  if (!dir) return { ok: false, removed: 0 };
  const manifest = await loadTrashManifest();
  let removed = 0;
  const kept = []; // o que o Windows não deixou apagar continua na lista
  for (const item of manifest.items) {
    if (!item || !item.trashPath || !isInside(item.trashPath, dir)) continue;
    try { await unlinkIfThere(item.trashPath); removed++; } catch (e) { kept.push(item); logf('trash item kept:', item.title, e.message); }
  }
  await saveTrashManifest({ items: kept });
  return { ok: !kept.length, removed };
});

async function isOpenable(target, cfg = null, shelves = []) {
  const t = String(target || '');
  if (!t) return false;
  if (backupsRoot && isSameOrInside(t, backupsRoot)) return true;
  const ludRoot = resolveLudusaviRoot();
  if (ludRoot && isSameOrInside(t, ludRoot)) return true;
  for (const e of await scanExternalRecompBackups()) if (isSameOrInside(t, e.backupDir)) return true;
  const st = await loadStore();
  if (Object.values(st.entries || {}).some(e => e.savePath && isSameOrInside(t, e.savePath))) return true;
  const det = await detectAllAutoEntries(cfg, shelves);
  return det.some(d => (d.savePath && isSameOrInside(t, d.savePath)) || (d.ludusaviDir && isSameOrInside(t, d.ludusaviDir)));
}

async function maybeAutoBackupGame(gameId, systemId = '', cfg = null) {
  const st = await loadStore();
  const entries = st.entries || {};
  const targets = [];
  if (gameId && entries[gameId] && entries[gameId].autoBackup) targets.push(gameId);
  if (systemId) {
    for (const [eid, e] of Object.entries(entries)) {
      if (eid !== gameId && eid.startsWith('emu:') && e && e.autoBackup && e.systemId === systemId) {
        targets.push(eid);
      }
    }
    // Outro emulador do mesmo console que chegou depois (o Ryujinx ao lado do Eden): sem registro, só o primeiro era copiado
    if (targets.some(id => id.startsWith('emu:')) && isPlatformAutoEnabled(st, systemId)) {
      for (const d of await detectEmulatorSaveRoots(cfg)) {
        if (d.systemId !== systemId || entries[d.id]) continue;
        try { await registerEntry({ ...d, autoBackup: true }); targets.push(d.id); } catch (e) { logf('auto-backup register failed:', d.id, e.message); }
      }
    }
  }
  let last = null;
  for (const tid of targets) {
    try {
      last = await backupNow({ id: tid, note: 'Auto-backup pós-jogo' });
    } catch (e) {
      logf('auto-backup failed:', tid, e.message);
    }
  }
  return last && last.ok ? { ...last, backedUp: true } : last;
}

function normalizeIntervalMin(v) {
  const n = Number(v);
  if (ALLOWED_INTERVALS_MIN.includes(n)) return n;
  return DEFAULT_SCHEDULE.intervalMin;
}

function normalizeSchedule(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: s.enabled !== undefined ? !!s.enabled : DEFAULT_SCHEDULE.enabled,
    intervalMin: normalizeIntervalMin(s.intervalMin),
    includeDetected: s.includeDetected !== undefined ? !!s.includeDetected : DEFAULT_SCHEDULE.includeDetected,
    lastRunAt: Number(s.lastRunAt) || 0,
    lastResult: s.lastResult && typeof s.lastResult === 'object' ? s.lastResult : null
  };
}

async function getSchedule() {
  const st = await loadStore();
  return { ...normalizeSchedule(st.schedule), running: batchRunning };
}

async function setSchedule(patch = {}) {
  const p = patch && typeof patch === 'object' ? patch : {};
  const saved = await updateStore(st => {
    const cur = normalizeSchedule(st.schedule);
    st.schedule = normalizeSchedule({
      ...cur,
      ...(p.enabled !== undefined ? { enabled: !!p.enabled } : {}),
      ...(p.intervalMin !== undefined ? { intervalMin: normalizeIntervalMin(p.intervalMin) } : {}),
      ...(p.includeDetected !== undefined ? { includeDetected: !!p.includeDetected } : {})
    });
    return st.schedule;
  });
  return { ...saved, running: batchRunning };
}

async function inspectLiveSave(savePath) {
  if (!savePath) return { files: 0, bytes: 0, newestMs: 0 };
  const st = await fsx.statOrNull(savePath);
  if (!st) return { files: 0, bytes: 0, newestMs: 0 };
  if (st.isFile()) {
    return st.size > 0 ? { files: 1, bytes: st.size, newestMs: Math.round(st.mtimeMs || 0) } : { files: 0, bytes: 0, newestMs: 0 };
  }
  if (st.isDirectory()) return scanLiveDir(savePath);
  return { files: 0, bytes: 0, newestMs: 0 };
}

// Todos os arquivos, em qualquer nível: o quickDirStats para em 251 arquivos e no 3º nível, e aqui isso deixaria save novo sem backup.
async function scanLiveDir(root) {
  const out = { files: 0, bytes: 0, newestMs: 0 };
  await fsx.walk(root, {
    maxDepth: 32,
    onEntry: async (full, ent) => {
      if (!ent.isFile() || /^remotecache\.vdf$/i.test(ent.name)) return;
      const st = await fsx.statOrNull(full);
      if (!st || !st.size) return;
      out.files++; out.bytes += st.size;
      out.newestMs = Math.max(out.newestMs, Math.round(st.mtimeMs));
    }
  });
  return out;
}

async function entryNeedsBackup(entry, { force = false } = {}) {
  const live = await inspectLiveSave(entry && entry.savePath);
  if (!live.files || !live.bytes) return { needed: false, reason: 'empty', live };
  if (force) return { needed: true, reason: 'forced', live };
  const slug = entry.slug || slugify(`${entry.systemId || 'pc'}-${entry.title || entry.id}`);
  const snaps = await listSnapshotsForSlug(slug);
  if (!snaps.length) return { needed: true, reason: 'first', live };
  const newestSnapMs = snaps.reduce((m, sn) => Math.max(m, Number(sn && sn.createdAt) || 0), 0);
  if (live.newestMs > newestSnapMs + 2000) return { needed: true, reason: 'changed', live };
  return { needed: false, reason: 'unchanged', live };
}

async function runAutoBackupBatch({ cfg = null, shelves = [], onProgress = null, reason = 'scheduled', force = false, shouldStop = () => false } = {}) {
  if (!backupsRoot) return { ok: false, error: 'Memory Card não inicializado.', total: 0, backedUp: 0, skipped: 0, failed: 0 };
  if (batchRunning) return { ok: true, alreadyRunning: true, total: 0, backedUp: 0, skipped: 0, failed: 0 };
  batchRunning = true;
  const emit = ev => {
    if (typeof onProgress === 'function') {
      try { onProgress(ev); } catch (e) { logf('onProgress error:', e.message); }
    }
  };
  try {
    const st = await loadStore();
    const sched = normalizeSchedule(st.schedule);
    const entries = st.entries || {};
    const candidates = [];
    const seen = new Set();

    for (const [id, e] of Object.entries(entries)) {
      if (!e || !e.savePath) continue;
      seen.add(id);
      if (e.autoBackup === false) continue;
      candidates.push({
        id,
        systemId: e.systemId || 'pc',
        title: e.title || id,
        savePath: e.savePath,
        slug: e.slug || slugify(`${e.systemId || 'pc'}-${e.title || id}`),
        registered: true
      });
    }

    if (sched.includeDetected !== false) {
      const det = await detectAllAutoEntries(cfg, shelves, false);
      for (const d of det) {
        if (!d || !d.id || !d.savePath || seen.has(d.id)) continue;
        if (!isPlatformAutoEnabled(st, d.systemId)) continue;
        seen.add(d.id);
        candidates.push({
          id: d.id,
          systemId: d.systemId || 'pc',
          title: d.title || d.id,
          savePath: d.savePath,
          slug: slugify(`${d.systemId || 'pc'}-${d.title || d.id}`),
          registered: false
        });
      }
    }

    const checks = await fsx.mapLimit(candidates, 4, async c => {
      const chk = await entryNeedsBackup(c, { force });
      return { item: c, ...chk };
    });

    const pending = checks.filter(x => x.needed).map(x => x.item);
    const skipped = checks.length - pending.length;

    if (!pending.length) {
      const now = Date.now();
      const summary = { at: now, total: 0, backedUp: 0, skipped, failed: 0, reason };
      await updateStore(cur => {
        cur.schedule = { ...normalizeSchedule(cur.schedule), lastRunAt: now, lastResult: summary };
      });
      return { ok: true, ...summary };
    }

    const total = pending.length;
    let backedUpCount = 0;
    let failedCount = 0;
    const note = reason === 'scheduled' ? 'Backup automático agendado' : 'Backup automático';

    emit({ phase: 'start', running: true, mode: 'batch', reason, current: 0, total, pct: 0, title: pending[0].title, backedUpCount: 0, failedCount: 0 });

    for (let i = 0; i < total; i++) {
      const item = pending[i];
      if (shouldStop()) { // um jogo abriu: compactar agora disputaria o save com ele; o resto fica para o próximo ciclo
        logf('scheduled batch stopped: game started,', total - i, 'left');
        break;
      }
      emit({ phase: 'item', running: true, mode: 'batch', reason, current: i + 1, total, pct: Math.round((i / total) * 100), title: item.title, backedUpCount, failedCount });
      try {
        if (!item.registered) {
          await registerEntry({ id: item.id, systemId: item.systemId, title: item.title, savePath: item.savePath, autoBackup: true });
        }
        await backupNow({ id: item.id, systemId: item.systemId, title: item.title, savePath: item.savePath, note, cfg, shelves });
        backedUpCount++;
      } catch (e) {
        failedCount++;
        logf('scheduled auto-backup failed:', item.id, e.message);
      }
      emit({ phase: 'item', running: true, mode: 'batch', reason, current: i + 1, total, pct: Math.round(((i + 1) / total) * 100), title: item.title, backedUpCount, failedCount });
    }

    const now = Date.now();
    const summary = { at: now, total, backedUp: backedUpCount, skipped, failed: failedCount, reason };
    await updateStore(cur => {
      cur.schedule = { ...normalizeSchedule(cur.schedule), lastRunAt: now, lastResult: summary };
    });

    emit({
      phase: 'done',
      running: false,
      mode: 'batch',
      reason,
      current: total,
      total,
      pct: 100,
      ok: failedCount === 0,
      backedUp: backedUpCount > 0,
      backedUpCount,
      skippedCount: skipped,
      failedCount
    });

    return { ok: failedCount === 0, ...summary };
  } finally {
    batchRunning = false;
  }
}

module.exports = {
  init,
  detectEmulatorSaveRoots,
  listAll,
  registerEntry,
  toggleAutoBackup,
  togglePlatformAuto,
  enableAutoForDetected,
  backupNow,
  restoreSnapshot,
  updateSnapshotMeta,
  deleteSnapshot,
  listTrash,
  restoreFromTrash,
  purgeTrashItem,
  emptyTrash,
  isOpenable,
  maybeAutoBackupGame,
  getSchedule,
  setSchedule,
  entryNeedsBackup,
  runAutoBackupBatch,
  parseLudusaviMappingYaml
};
