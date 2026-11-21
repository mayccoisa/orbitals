'use strict';
// [FORK] Save Vault — versioned ZIP save backups & 1-click restore (inspired by RecompLauncher & Ludusavi).
// Stores snapshots under <userData>/save-vault/<slug>/<timestamp>.zip, plus auto-detects
// common emulator save directories and reads existing RecompLauncher .backups (read-only view).
// Everything here is async: listing runs on every Save Vault screen refresh.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const fsx = require('./util/fsx');
const { isInside, isSameOrInside, dangerousRootReason } = require('./util/safe-path');

let dataDir = null;
let vaultFile = null;
let backupsRoot = null;
let log = () => {};
const logf = (...a) => { try { log('[fork:savevault]', ...a); } catch { /* logger itself failed */ } };

const slugify = s => String(s || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'item';
const EXTERNAL_TTL_MS = 5 * 60 * 1000;
let externalCache = null; // { at, list }
let storeChain = Promise.resolve();

function init(opts = {}) {
  dataDir = opts.userDataDir || dataDir;
  if (dataDir) {
    vaultFile = path.join(dataDir, 'save-vault.json');
    backupsRoot = path.join(dataDir, 'save-vault');
    try { fs.mkdirSync(backupsRoot, { recursive: true }); } catch (e) { logf('cannot create vault folder:', e.message); }
  }
  if (opts.log) log = opts.log;
  externalCache = null;
}

async function loadStore() {
  const empty = { version: 1, entries: {} };
  if (!vaultFile) return empty;
  const parsed = await fsx.readJson(vaultFile, null);
  if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') return parsed;
  return empty;
}

// read-modify-write in one queue: two clicks can't lose each other's change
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
  const emuDir = id => (sys[id] && sys[id].emulator ? path.dirname(sys[id].emulator) : '');

  return [
    { id: 'emu:pcsx2', systemId: 'ps2', title: 'PCSX2 · Memory Cards (PS2)', dirs: [path.join(docs, 'PCSX2', 'memcards'), emuDir('ps2') && path.join(emuDir('ps2'), 'memcards')] },
    { id: 'emu:duckstation', systemId: 'psx', title: 'DuckStation · Memory Cards (PS1)', dirs: [path.join(localAppData, 'DuckStation', 'memcards'), path.join(docs, 'DuckStation', 'memcards'), emuDir('psx') && path.join(emuDir('psx'), 'memcards')] },
    { id: 'emu:dolphin', systemId: 'gc', title: 'Dolphin · Saves (GameCube / Wii)', dirs: [path.join(appData, 'Dolphin Emulator', 'GC'), path.join(docs, 'Dolphin Emulator', 'GC')] },
    { id: 'emu:ppsspp', systemId: 'psp', title: 'PPSSPP · SAVEDATA (PSP)', dirs: [emuDir('psp') && path.join(emuDir('psp'), 'memstick', 'PSP', 'SAVEDATA'), path.join(docs, 'PPSSPP', 'PSP', 'SAVEDATA')] },
    { id: 'emu:rpcs3', systemId: 'ps3', title: 'RPCS3 · Saves (PS3)', dirs: [emuDir('ps3') && path.join(emuDir('ps3'), 'dev_hdd0', 'home', '00000001', 'savedata')] },
    { id: 'emu:eden', systemId: 'sw', title: 'Eden / Switch · Saves', dirs: [emuDir('sw') && path.join(emuDir('sw'), 'user', 'nand', 'user', 'save'), path.join(appData, 'eden', 'nand', 'user', 'save'), path.join(appData, 'Ryujinx', 'bis', 'user', 'save')] },
    { id: 'emu:shadps4', systemId: 'ps4', title: 'shadPS4 · Saves (PS4)', dirs: [emuDir('ps4') && path.join(emuDir('ps4'), 'user', 'savedata'), path.join(appData, 'shadPS4', 'savedata')] },
    { id: 'emu:xenia', systemId: 'x360', title: 'Xenia · Content / Saves (Xbox 360)', dirs: [emuDir('x360') && path.join(emuDir('x360'), 'content'), path.join(docs, 'Xenia', 'content')] },
    { id: 'emu:citra', systemId: 'n3ds', title: 'Citra · Saves (3DS)', dirs: [path.join(appData, 'Citra', 'sdmc'), emuDir('n3ds') && path.join(emuDir('n3ds'), 'user', 'sdmc')] }
  ];
}

async function detectEmulatorSaveRoots(cfg = null) {
  const out = await fsx.mapLimit(detectCandidates(cfg), 4, async c => {
    for (const d of (c.dirs || []).filter(Boolean)) {
      if (await fsx.isDir(d)) return { id: c.id, systemId: c.systemId, title: c.title, savePath: d, autoDetected: true };
    }
    return null;
  });
  return out.filter(Boolean);
}

// A drive that doesn't answer (sleeping disk, offline network share) must not hold the screen:
// each drive gets a short time limit, and the result is cached.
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
    return { file: f, path: p, sizeBytes: st.size, createdAt: info.createdAt || Math.round(st.mtimeMs), note: info.note || '' };
  });
  return files.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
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

async function listAll(cfg = null) {
  const st = await loadStore();
  const knownIds = new Set(Object.keys(st.entries || {}));

  const own = await fsx.mapLimit(Object.entries(st.entries || {}), 4, async ([id, e]) => {
    const slug = e.slug || slugify(e.title || id);
    return {
      id,
      systemId: e.systemId || 'pc',
      title: e.title || id,
      savePath: e.savePath || '',
      autoBackup: !!e.autoBackup,
      slug,
      exists: !!(e.savePath && (await fsx.statOrNull(e.savePath))),
      snapshots: await listSnapshotsForSlug(slug)
    };
  });

  const detected = (await detectEmulatorSaveRoots(cfg)).filter(d => !knownIds.has(d.id));
  const det = await fsx.mapLimit(detected, 4, async d => {
    const slug = slugify(d.id);
    return { ...d, autoBackup: false, slug, exists: true, snapshots: await listSnapshotsForSlug(slug) };
  });

  const external = await scanExternalRecompBackups();
  return { entries: [...own, ...det], external, vaultRoot: backupsRoot || '' };
}

function makeEntry(prev, { id, systemId, title, savePath, autoBackup }) {
  return {
    id: String(id).slice(0, 1024),
    systemId: String(systemId || prev.systemId || 'pc').toLowerCase().slice(0, 32),
    title: String(title || prev.title || id).trim().slice(0, 160),
    savePath: String(savePath).trim().slice(0, 1024),
    autoBackup: autoBackup !== undefined ? !!autoBackup : !!prev.autoBackup,
    slug: prev.slug || slugify(`${systemId || 'pc'}-${title || id}`)
  };
}

// savePath here comes from the OS folder picker (main.js) or from auto-detection, never typed by the page
async function registerEntry({ id, systemId, title, savePath, autoBackup }) {
  if (!id || !savePath) throw new Error('Informe o jogo/sistema e a pasta de save.');
  // a save folder is swapped as a whole on restore: never a profile/system folder or one holding them
  const why = dangerousRootReason(String(savePath), { appDataDir: dataDir || '', kind: 'save' });
  if (why) throw new Error(`Pasta de save não permitida: ${why}`);
  return updateStore(st => {
    const prev = st.entries[id] || {};
    st.entries[id] = makeEntry(prev, { id, systemId, title, savePath, autoBackup });
    return st.entries[id];
  });
}

async function toggleAutoBackup(id, enabled, cfg = null) {
  let det = null;
  if (enabled && String(id || '').startsWith('emu:')) {
    det = (await detectEmulatorSaveRoots(cfg)).find(d => d.id === id) || null;
  }
  return updateStore(st => {
    if (!st.entries[id]) {
      if (!det) return false;
      st.entries[id] = makeEntry({}, { id: det.id, systemId: det.systemId, title: det.title, savePath: det.savePath, autoBackup: !!enabled });
      return true;
    }
    st.entries[id].autoBackup = !!enabled;
    return true;
  });
}

// The page may back up an entry it does not own yet only when it is an auto-detected emulator folder:
// a free-form savePath from the page is never trusted (it would later become a restore target).
async function resolveEntryForBackup({ id, systemId, title, savePath, cfg }) {
  const st = await loadStore();
  if (st.entries[id]) return st.entries[id];
  const det = (await detectEmulatorSaveRoots(cfg)).find(d => d.id === id);
  if (!det) {
    if (savePath) throw new Error('Pasta de save desconhecida: vincule a pasta pelo botão de escolher pasta.');
    throw new Error('Nenhuma pasta de save vinculada para este item.');
  }
  return registerEntry({ id, systemId: systemId || det.systemId, title: title || det.title, savePath: det.savePath });
}

async function backupNow({ id, systemId, title, savePath, note = '', cfg = null }) {
  if (!backupsRoot) throw new Error('Save Vault não inicializado.');
  const entry = await resolveEntryForBackup({ id, systemId, title, savePath, cfg });
  const src = entry.savePath;
  const st = src ? await fsx.statOrNull(src) : null;
  if (!st) throw new Error(`Pasta/arquivo de save não encontrado: ${src}`);

  const destDir = path.join(backupsRoot, entry.slug);
  await fsp.mkdir(destDir, { recursive: true });
  let now = Date.now();
  while (await fsx.exists(path.join(destDir, `${now}.zip`))) now++;
  const zipName = `${now}.zip`;
  const zipPath = path.join(destDir, zipName);

  // .NET ZipFile, not Compress-Archive: Compress-Archive (PowerShell 5.1) silently drops hidden files in
  // subfolders. The zip's file count is checked against the folder's before the backup counts.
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
    await fsp.unlink(zipPath).catch(() => {}); // never leave a partial zip that looks like a backup
    throw e;
  }
  const zst = await fsp.stat(zipPath);
  if (!zst.size) throw new Error('O backup gerado está vazio.');
  const meta = { createdAt: now, note: String(note || '').slice(0, 120), sizeBytes: zst.size };
  await writeSnapshotNote(destDir, zipName, meta);
  logf('backup created:', entry.title, zipName, zst.size, 'bytes');
  return { ok: true, entry, snapshot: { file: zipName, path: zipPath, ...meta } };
}

// Zips we accept to restore from: our own vault, or a RecompLauncher .backups folder we listed.
async function allowedZipRoots() {
  const roots = backupsRoot ? [backupsRoot] : [];
  for (const e of await scanExternalRecompBackups()) roots.push(e.backupDir);
  return roots;
}

async function isEmptyDir(dir) {
  try { return (await fsp.readdir(dir)).length === 0; } catch { return true; }
}

// Restore = replace, never merge: extract next to the save folder, swap the folders, and only then
// drop the old copy. Any failure puts the original back.
// trashItem (Electron's shell.trashItem from index.js): the replaced folder goes to the Recycle Bin, not away
async function restoreSnapshot({ id, zipPath }, trashItem = null) {
  const st = await loadStore();
  const entry = st.entries[id];
  if (!entry || !entry.savePath) throw new Error('Item não encontrado ou sem pasta de save vinculada.');
  const zip = String(zipPath || '');
  if (!/\.zip$/i.test(zip) || !(await allowedZipRoots()).some(r => isInside(zip, r))) {
    throw new Error('Só backups do Save Vault ou do RecompLauncher podem ser restaurados.');
  }
  if (!(await fsx.isFile(zip))) throw new Error('Arquivo de backup (.zip) não encontrado.');

  const target = path.resolve(entry.savePath);
  const cur = await fsx.statOrNull(target);
  const targetIsFile = !!(cur && cur.isFile());

  // 1. safety backup of what is there now — if that fails, nothing is touched
  let safety = null;
  const hasData = cur && (targetIsFile ? cur.size > 0 : !(await isEmptyDir(target)));
  if (hasData) {
    try {
      safety = await backupNow({ id, note: 'Auto-backup antes de restaurar' });
    } catch (e) {
      throw new Error('Backup de segurança falhou; restauração cancelada: ' + e.message);
    }
  } else {
    logf('restore: nothing to protect at', target);
  }

  // 2. extract to a temporary folder next to the target (same drive: the swap is a rename)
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

  // a single-file save: the zip holds that one file
  let incoming = tmpDir;
  if (targetIsFile) {
    incoming = path.join(tmpDir, path.basename(target));
    if (!(await fsx.isFile(incoming))) {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      throw new Error('O backup não contém o arquivo de save esperado.');
    }
  }

  // 3. swap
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

  // 4. cleanup (the safety zip is the real copy; the .old folder goes)
  if (movedOld) {
    if (trashItem) await trashItem(oldPath).catch(e => logf('previous save folder kept at', oldPath, '(trash failed:', e.message + ')'));
    else logf('previous save folder kept at', oldPath);
  }
  if (targetIsFile) await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  logf('restored:', entry.title, path.basename(zip));
  return { ok: true, restored: path.basename(zip), safetyFile: safety && safety.snapshot && safety.snapshot.file };
}

async function deleteSnapshot({ zipPath }, trashItem = null) {
  if (!zipPath || !backupsRoot) return { ok: false };
  const zip = String(zipPath);
  if (!/\.zip$/i.test(zip) || !isInside(zip, backupsRoot)) throw new Error('Somente backups internos do Save Vault podem ser removidos.');
  if (await fsx.isFile(zip)) {
    if (trashItem) await trashItem(zip);
    else await fsp.unlink(zip);
  }
  return { ok: true };
}

// Folders the page may ask main to open in Explorer: the vault, a listed RecompLauncher folder,
// an auto-detected emulator save folder, or a registered save folder. Anything else is refused.
async function isOpenable(target, cfg = null) {
  const t = String(target || '');
  if (!t) return false;
  if (backupsRoot && isSameOrInside(t, backupsRoot)) return true;
  for (const e of await scanExternalRecompBackups()) if (isSameOrInside(t, e.backupDir)) return true;
  const st = await loadStore();
  if (Object.values(st.entries || {}).some(e => e.savePath && isSameOrInside(t, e.savePath))) return true;
  const det = await detectEmulatorSaveRoots(cfg);
  return det.some(d => d.savePath && isSameOrInside(t, d.savePath));
}

async function maybeAutoBackupGame(gameId, systemId = '') {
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
  }
  let last = null;
  for (const tid of targets) {
    try {
      last = await backupNow({ id: tid, note: 'Auto-backup pós-jogo' });
    } catch (e) {
      logf('auto-backup failed:', tid, e.message);
    }
  }
  return last;
}

module.exports = {
  init,
  listAll,
  registerEntry,
  toggleAutoBackup,
  backupNow,
  restoreSnapshot,
  deleteSnapshot,
  isOpenable,
  maybeAutoBackupGame
};
