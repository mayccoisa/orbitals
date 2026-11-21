'use strict';
// [FORK] Save Vault — versioned ZIP save backups & 1-click restore (inspired by RecompLauncher & Ludusavi).
// Stores snapshots under <userData>/save-vault/<slug>/<timestamp>.zip, plus auto-detects
// common emulator save directories and reads existing RecompLauncher .backups (read-only view).

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

let dataDir = null;
let vaultFile = null;
let backupsRoot = null;
let log = () => {};

const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const slugify = s => String(s || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'item';

function init(opts = {}) {
  dataDir = opts.userDataDir || dataDir;
  if (dataDir) {
    vaultFile = path.join(dataDir, 'save-vault.json');
    backupsRoot = path.join(dataDir, 'save-vault');
    try { fs.mkdirSync(backupsRoot, { recursive: true }); } catch {}
  }
  if (opts.log) log = opts.log;
}

function loadStore() {
  const empty = { version: 1, entries: {} };
  if (!vaultFile) return empty;
  try {
    const parsed = JSON.parse(fs.readFileSync(vaultFile, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {}
  return empty;
}

function saveStore(st) {
  if (!vaultFile) return;
  fs.mkdirSync(path.dirname(vaultFile), { recursive: true });
  const tmp = `${vaultFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2));
  fs.renameSync(tmp, vaultFile);
}

function detectEmulatorSaveRoots(cfg = null) {
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const docs = path.join(home, 'Documents');
  const sys = (cfg && cfg.systems) || {};
  const emuDir = id => (sys[id] && sys[id].emulator ? path.dirname(sys[id].emulator) : '');

  const candidates = [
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

  const detected = [];
  for (const c of candidates) {
    const found = (c.dirs || []).filter(Boolean).find(isDir);
    if (found) {
      detected.push({ id: c.id, systemId: c.systemId, title: c.title, savePath: found, autoDetected: true });
    }
  }
  return detected;
}

function scanExternalRecompBackups() {
  const roots = [];
  if (process.platform === 'win32') {
    for (let code = 67; code <= 90; code++) {
      const drv = String.fromCharCode(code) + ':\\';
      if (!isDir(drv)) continue;
      roots.push(path.join(drv, 'Recomp Launcher', '.backups'), path.join(drv, 'Recomp', '.backups'));
    }
  }
  const out = [];
  for (const r of roots) {
    if (!isDir(r)) continue;
    let dirs = [];
    try { dirs = fs.readdirSync(r, { withFileTypes: true }).filter(e => e.isDirectory()); } catch {}
    for (const d of dirs) {
      const full = path.join(r, d.name);
      let zips = [];
      try {
        zips = fs.readdirSync(full)
          .filter(f => /\.zip$/i.test(f))
          .map(f => {
            const p = path.join(full, f);
            const st = fs.statSync(p);
            const tsNum = Number(path.basename(f, '.zip'));
            const createdAt = Number.isFinite(tsNum) && tsNum > 1e9 ? (tsNum > 1e12 ? tsNum : tsNum * 1000) : Math.round(st.mtimeMs);
            return { file: f, path: p, sizeBytes: st.size, createdAt, note: 'RecompLauncher' };
          })
          .sort((a, b) => b.createdAt - a.createdAt);
      } catch {}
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
  return out;
}

function listSnapshotsForSlug(slug) {
  if (!backupsRoot) return [];
  const dir = path.join(backupsRoot, slug);
  if (!isDir(dir)) return [];
  const metaMap = {};
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    if (m && typeof m === 'object') Object.assign(metaMap, m);
  } catch {}
  let files = [];
  try {
    files = fs.readdirSync(dir)
      .filter(f => /\.zip$/i.test(f))
      .map(f => {
        const p = path.join(dir, f);
        const st = fs.statSync(p);
        const info = metaMap[f] || {};
        return {
          file: f,
          path: p,
          sizeBytes: st.size,
          createdAt: info.createdAt || Math.round(st.mtimeMs),
          note: info.note || ''
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {}
  return files;
}

function writeSnapshotNote(dir, file, meta) {
  const idxFile = path.join(dir, 'index.json');
  let map = {};
  try { map = JSON.parse(fs.readFileSync(idxFile, 'utf8')); } catch {}
  map[file] = meta;
  fs.writeFileSync(idxFile, JSON.stringify(map, null, 2));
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

function listAll(cfg = null) {
  const st = loadStore();
  const entries = [];
  const knownIds = new Set();

  for (const [id, e] of Object.entries(st.entries || {})) {
    knownIds.add(id);
    const slug = e.slug || slugify(e.title || id);
    entries.push({
      id,
      systemId: e.systemId || 'pc',
      title: e.title || id,
      savePath: e.savePath || '',
      autoBackup: !!e.autoBackup,
      slug,
      exists: !!(e.savePath && (isDir(e.savePath) || isFile(e.savePath))),
      snapshots: listSnapshotsForSlug(slug)
    });
  }

  for (const det of detectEmulatorSaveRoots(cfg)) {
    if (knownIds.has(det.id)) continue;
    const slug = slugify(det.id);
    entries.push({
      ...det,
      autoBackup: false,
      slug,
      exists: true,
      snapshots: listSnapshotsForSlug(slug)
    });
  }

  const external = scanExternalRecompBackups();
  return { entries, external, vaultRoot: backupsRoot || '' };
}

function registerEntry({ id, systemId, title, savePath, autoBackup }) {
  if (!id || !savePath) throw new Error('Informe o jogo/sistema e a pasta de save.');
  const st = loadStore();
  const prev = st.entries[id] || {};
  const slug = prev.slug || slugify(`${systemId || 'pc'}-${title || id}`);
  st.entries[id] = {
    id: String(id).slice(0, 1024),
    systemId: String(systemId || prev.systemId || 'pc').toLowerCase().slice(0, 32),
    title: String(title || prev.title || id).trim().slice(0, 160),
    savePath: String(savePath).trim().slice(0, 1024),
    autoBackup: autoBackup !== undefined ? !!autoBackup : !!prev.autoBackup,
    slug
  };
  saveStore(st);
  return st.entries[id];
}

function toggleAutoBackup(id, enabled) {
  const st = loadStore();
  if (!st.entries[id]) return false;
  st.entries[id].autoBackup = !!enabled;
  saveStore(st);
  return true;
}

async function backupNow({ id, systemId, title, savePath, note = '' }) {
  if (!backupsRoot) throw new Error('Save Vault não inicializado.');
  const st = loadStore();
  let entry = st.entries[id];
  if (!entry) {
    if (!savePath) throw new Error('Nenhuma pasta de save vinculada para este item.');
    entry = registerEntry({ id, systemId, title, savePath });
  }
  const src = entry.savePath;
  if (!src || (!isDir(src) && !isFile(src))) {
    throw new Error(`Pasta/arquivo de save não encontrado: ${src}`);
  }

  const destDir = path.join(backupsRoot, entry.slug);
  fs.mkdirSync(destDir, { recursive: true });
  const now = Date.now();
  const zipName = `${now}.zip`;
  const zipPath = path.join(destDir, zipName);

  const ps = isDir(src)
    ? `
$ErrorActionPreference = 'Stop'
$items = Get-ChildItem -LiteralPath $env:SV_SRC -Force
if (-not $items -or $items.Count -eq 0) { throw 'A pasta de save está vazia.' }
Compress-Archive -LiteralPath ($items | ForEach-Object { $_.FullName }) -DestinationPath $env:SV_DST -Force
`
    : `
$ErrorActionPreference = 'Stop'
Compress-Archive -LiteralPath $env:SV_SRC -DestinationPath $env:SV_DST -Force
`;

  await runPs(ps, { SV_SRC: src, SV_DST: zipPath });
  const stat = fs.statSync(zipPath);
  const meta = { createdAt: now, note: String(note || '').slice(0, 120), sizeBytes: stat.size };
  writeSnapshotNote(destDir, zipName, meta);
  log('SaveVault backup created:', entry.title, zipName, stat.size, 'bytes');
  return { ok: true, entry, snapshot: { file: zipName, path: zipPath, ...meta } };
}

async function restoreSnapshot({ id, zipPath }) {
  const st = loadStore();
  const entry = st.entries[id];
  if (!entry || !entry.savePath) throw new Error('Item não encontrado ou sem pasta de save vinculada.');
  if (!zipPath || !isFile(zipPath)) throw new Error('Arquivo de backup (.zip) não encontrado.');

  // Always create a safety backup before overwriting current saves
  let safety = null;
  if (isDir(entry.savePath)) {
    try {
      safety = await backupNow({ id, note: 'Auto-backup antes de restaurar' });
    } catch {}
  }

  fs.mkdirSync(entry.savePath, { recursive: true });
  const ps = `
$ErrorActionPreference = 'Stop'
Expand-Archive -LiteralPath $env:SV_ZIP -DestinationPath $env:SV_DST -Force
`;
  await runPs(ps, { SV_ZIP: zipPath, SV_DST: entry.savePath });
  log('SaveVault restored:', entry.title, path.basename(zipPath));
  return { ok: true, restored: path.basename(zipPath), safetyFile: safety && safety.snapshot && safety.snapshot.file };
}

async function deleteSnapshot({ zipPath }) {
  if (!zipPath || !backupsRoot) return { ok: false };
  const resolved = path.resolve(zipPath).toLowerCase();
  const rootResolved = path.resolve(backupsRoot).toLowerCase() + path.sep;
  if (!resolved.startsWith(rootResolved)) throw new Error('Somente backups internos do Save Vault podem ser removidos.');
  if (isFile(zipPath)) fs.unlinkSync(zipPath);
  return { ok: true };
}

async function maybeAutoBackupGame(gameId) {
  const st = loadStore();
  const entry = st.entries && st.entries[gameId];
  if (!entry || !entry.autoBackup) return null;
  try {
    return await backupNow({ id: gameId, note: 'Auto-backup pós-jogo' });
  } catch (e) {
    log('SaveVault auto-backup failed:', gameId, e.message);
    return null;
  }
}

module.exports = {
  init,
  listAll,
  registerEntry,
  toggleAutoBackup,
  backupNow,
  restoreSnapshot,
  deleteSnapshot,
  maybeAutoBackupGame
};
