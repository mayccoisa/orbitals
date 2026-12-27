'use strict';
// [FORK] Capturas & Organizador — migrated from user's GameCaptureOrganizer Playnite extension.
// Preserves all matching, folder/file naming, alias, session-window, delay, hotkey & auto-capture rules.

const fs = require('fs');
const { titleKey, fileGameKey: filePrefixKey } = require('./util/game-identity');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const fsx = require('./util/fsx');
const { assertInside, isInside, dangerousRootReason } = require('./util/safe-path');
const { createCaptureWatch } = require('./capture-watch');

function resolvePlayniteExtPath(subPath) {
  const candidates = [
    path.join(os.homedir(), 'Downloads', 'Playnite', 'ExtensionsData', subPath),
    process.env.APPDATA ? path.join(process.env.APPDATA, 'Playnite', 'ExtensionsData', subPath) : ''
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p)) || candidates[0];
}

const PLAYNITE_GCO_CONFIG = resolvePlayniteExtPath(path.join('20189013-0d54-4b01-ac25-655e6855bfe8', 'config.json'));
const PLAYNITE_GCO_SESSIONS = resolvePlayniteExtPath(path.join('20189013-0d54-4b01-ac25-655e6855bfe8', 'sessoes.json'));

function defaultConfig() {
  const home = os.homedir();
  return {
    sourceFolders: path.join(home, 'Videos', 'Captures'),
    destinationFolder: path.join(home, 'Pictures', 'Screenshots_Organizados'),
    folderPattern: '{Jogo}\\{Tipo}',
    filePattern: '{Jogo}_{Data}_{Hora}',
    imageExtensions: '.png,.jpg,.jpeg,.bmp,.webp',
    videoExtensions: '.mp4,.mkv,.wmv,.mov',
    moveFiles: true,
    organizeAfterGame: true,
    organizeOnStartup: true,
    delaySeconds: 15,
    toleranceMinutes: 10,
    matchBySession: true,
    matchByLibrary: true,
    matchByPrefix: true,
    fallbackToFileName: true,
    showNotification: true,
    writeLog: true,
    nameAliases: 'Pal = Palworld',
    hotkeyEnabled: true,
    hotkeyCtrl: true,
    hotkeyAlt: false,
    hotkeyShift: true,
    hotkeyKey: 'F12',
    autoCaptureEnabled: false,
    screenshotIntervalMinutes: 30,
    galleryGroupByFolder: false,
    galleryIncludeSubfolders: true
  };
}

// (start-up only: the small config file is read once, before the window exists)
function readJsonSafeSync(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function mapPlayniteConfig(raw) {
  if (!raw || typeof raw !== 'object') return {};
  return {
    sourceFolders: raw.SourceFolders,
    destinationFolder: raw.DestinationFolder,
    folderPattern: raw.FolderPattern,
    filePattern: raw.FilePattern,
    imageExtensions: raw.ImageExtensions,
    videoExtensions: raw.VideoExtensions,
    moveFiles: raw.MoveFiles,
    organizeAfterGame: raw.OrganizeAfterGame,
    organizeOnStartup: raw.OrganizeOnStartup,
    delaySeconds: raw.DelaySeconds,
    toleranceMinutes: raw.ToleranceMinutes,
    matchBySession: raw.MatchBySession,
    matchByLibrary: raw.MatchByLibrary,
    matchByPrefix: raw.MatchByPrefix,
    fallbackToFileName: raw.FallbackToFileName,
    showNotification: raw.ShowNotification,
    writeLog: raw.WriteLog,
    nameAliases: raw.NameAliases,
    hotkeyEnabled: raw.HotkeyEnabled,
    hotkeyCtrl: raw.HotkeyCtrl,
    hotkeyAlt: raw.HotkeyAlt,
    hotkeyShift: raw.HotkeyShift,
    hotkeyKey: raw.HotkeyKey,
    autoCaptureEnabled: raw.AutoCaptureEnabled,
    screenshotIntervalMinutes: raw.ScreenshotIntervalMinutes,
    galleryGroupByFolder: raw.GalleryGroupByFolder,
    galleryIncludeSubfolders: raw.GalleryIncludeSubfolders
  };
}

function sanitizeFilename(name) {
  return String(name || 'Sem_Jogo')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/, '')
    .slice(0, 120) || 'Sem_Jogo';
}

function normKey(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseExtSet(str, fallback) {
  const src = String(str || fallback || '');
  return new Set(
    src.split(/[,;\s]+/)
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
      .map(s => (s.startsWith('.') ? s : '.' + s))
  );
}

const SAFE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.gif', '.jxr']);
const SAFE_VIDEO_EXTS = new Set(['.mp4', '.mkv', '.wmv', '.mov', '.webm', '.m4v']);
// what a capture can be, whatever the config says (an old or hand-edited config included)
const mediaExts = (str, fallback, safe) => new Set([...parseExtSet(str, fallback)].filter(e => safe.has(e)));

function parseSourceFolders(str) {
  return String(str || '')
    .split(/[;\r\n]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

function parseAliases(str) {
  const map = new Map();
  for (const line of String(str || '').split(/[;\r\n]+/)) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const k = normKey(line.slice(0, idx));
    const v = line.slice(idx + 1).trim();
    if (k && v) map.set(k, v);
  }
  return map;
}

// Extract clean game prefix & optional timestamp from filenames like:
// "Phantom Blade Zero   06_11_2026 22_39_14.png"
// "Phantom Blade Zero   2026-11-06 22-42-54.mp4"
// "Screenshot 06_11_2026 22_28_54.png"
const GENERIC_PREFIXES = new Set([
  'screenshot', 'screenshots', 'capture', 'captures', 'captura', 'clip', 'video',
  'desktop', 'screen', 'image', 'img', 'print', 'xbox', 'gamebar', 'replay'
]);

function extractPrefixAndDate(baseName) {
  const raw = String(baseName || '').trim();
  let parsedMs = null;

  // Match DD_MM_YYYY HH_MM_SS or DD-MM-YYYY HH-MM-SS
  let m = raw.match(/(.*?)[\s_-]+(\d{2})[_-](\d{2})[_-](\d{4})[\s_-]+(\d{2})[_-](\d{2})[_-](\d{2})/);
  if (m) {
    const dt = new Date(Number(m[4]), Number(m[3]) - 1, Number(m[2]), Number(m[5]), Number(m[6]), Number(m[7]));
    if (!Number.isNaN(dt.getTime())) parsedMs = dt.getTime();
    return { prefix: m[1].trim(), parsedMs };
  }

  // Match YYYY-MM-DD HH-MM-SS or YYYY_MM_DD_HH_MM_SS
  m = raw.match(/(.*?)[\s_-]+(\d{4})[_-](\d{2})[_-](\d{2})[\s_-]+(\d{2})[_-](\d{2})[_-](\d{2})/);
  if (m) {
    const dt = new Date(Number(m[2]), Number(m[3]) - 1, Number(m[4]), Number(m[5]), Number(m[6]), Number(m[7]));
    if (!Number.isNaN(dt.getTime())) parsedMs = dt.getTime();
    return { prefix: m[1].trim(), parsedMs };
  }

  // Match YYYYMMDD_HHMMSS
  m = raw.match(/(.*?)[\s_-]+(\d{4})(\d{2})(\d{2})[_-]?(\d{2})(\d{2})(\d{2})/);
  if (m) {
    const dt = new Date(Number(m[2]), Number(m[3]) - 1, Number(m[4]), Number(m[5]), Number(m[6]), Number(m[7]));
    if (!Number.isNaN(dt.getTime())) parsedMs = dt.getTime();
    return { prefix: m[1].trim(), parsedMs };
  }

  return { prefix: raw.replace(/\s*\(\d+\)\s*$/, '').trim(), parsedMs: null };
}

function pad2(n) { return String(n).padStart(2, '0'); }

function formatPattern(pattern, tokens) {
  return String(pattern || '').replace(/\{(\w+)\}/g, (_, k) => (tokens[k] != null ? tokens[k] : ''));
}

async function uniqueDestPath(dir, stem, ext, reserved) {
  const free = async p => !reserved.has(p.toLowerCase()) && !(await fsx.exists(p));
  let candidate = path.join(dir, stem + ext);
  if (await free(candidate)) return candidate;
  for (let i = 2; i < 999; i++) {
    candidate = path.join(dir, `${stem} (${i})${ext}`);
    if (await free(candidate)) return candidate;
  }
  return path.join(dir, `${stem}_${Date.now()}${ext}`);
}

async function moveOrCopyFile(src, dest, move) {
  if (move) return fsx.moveFile(src, dest);
  return fsx.copyVerified(src, dest);
}

// Builds the DPI-aware PowerShell script for full physical resolution screen capture
// (fixes 1/4-screen crop on 4K TVs with 150%/200%/300% Windows DPI scaling).
function buildCaptureScreenPsScript() {
  return [
    'Add-Type -TypeDefinition @"',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public static class OrbitalsDpiCapture {',
    '  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);',
    '  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();',
    '  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);',
    '  public static void EnableDpiAware() {',
    '    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {}',
    '    try { SetProcessDPIAware(); } catch {}',
    '  }',
    '}',
    '"@;',
    '[OrbitalsDpiCapture]::EnableDpiAware();',
    'Add-Type -AssemblyName System.Drawing;',
    '$x = [OrbitalsDpiCapture]::GetSystemMetrics(76);',
    '$y = [OrbitalsDpiCapture]::GetSystemMetrics(77);',
    '$w = [OrbitalsDpiCapture]::GetSystemMetrics(78);',
    '$h = [OrbitalsDpiCapture]::GetSystemMetrics(79);',
    'if ($w -le 0 -or $h -le 0) { $x = 0; $y = 0; $w = [OrbitalsDpiCapture]::GetSystemMetrics(0); $h = [OrbitalsDpiCapture]::GetSystemMetrics(1); }',
    '$bmp = New-Object System.Drawing.Bitmap($w, $h);',
    '$g = [System.Drawing.Graphics]::FromImage($bmp);',
    '$g.CopyFromScreen($x, $y, 0, 0, $bmp.Size, [System.Drawing.CopyPixelOperation]::SourceCopy);',
    '$bmp.Save($env:BX_SHOT_OUT, [System.Drawing.Imaging.ImageFormat]::Png);',
    '$g.Dispose(); $bmp.Dispose();'
  ].join('\n');
}

// The destination goes in through an environment variable: no quoting of user paths inside the script.
async function captureScreenPng(destFile) {
  await fsp.mkdir(path.dirname(destFile), { recursive: true });
  const ps = buildCaptureScreenPsScript();
  await new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
      { windowsHide: true, timeout: 15000, env: { ...process.env, BX_SHOT_OUT: destFile } },
      err => (err ? reject(err) : resolve()));
  });
  return destFile;
}

// a file still being written (Game Bar clip, a capture tool flushing) is skipped this time
async function isStable(full, stat, now) {
  if (stat.size === 0) return false;
  if (now - stat.mtimeMs >= 10000) return true;
  if (now - stat.mtimeMs < 2000) return false;
  await new Promise(r => setTimeout(r, 400));
  const again = await fsx.statOrNull(full);
  return !!again && again.size === stat.size && again.mtimeMs === stat.mtimeMs;
}

const fmtSize = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// isMine(ms): Multi conta (slice 3), whether a capture taken at ms belongs to the active account; the gallery shows only those
function createCapturesManager({ watchFolders = () => [], onShotFailed = null, dataDir, log, getShelves, getSessions, fileUrl, onChanged, trashItem = null, diagnostics = null, playniteConfigPath = PLAYNITE_GCO_CONFIG, playniteSessionsPath = PLAYNITE_GCO_SESSIONS, isMine = null }) {
  // Só o ambiente isolado pode expor esta pasta fictícia dentro dos próprios dados.
  // O caminho vem do processo, nunca da tela. As demais raízes mantêm a proteção normal.
  const seededRoot = process.env.ORBITALS_DATA_DIR &&
    path.resolve(process.env.ORBITALS_DATA_DIR) === path.resolve(dataDir)
    ? path.join(path.resolve(dataDir), 'semente-capturas') : '';
  const cfgPath = path.join(dataDir, 'captures-config.json');
  const logPath = path.join(dataDir, 'captures.log');
  const logf = (...a) => { try { log && log('[fork:captures]', ...a); } catch { /* logger itself failed */ } };
  const once = fsx.singleFlight();

  let cfg = null;
  let activeGame = null;
  let autoTimer = null;
  let delayTimer = null;
  let hotkeyAccel = '';
  let globalShortcutRef = null;
  const GALLERY_TTL_MS = 5 * 60e3;
  let galleryIndexCache = null; // { at, sig, root, sources, items, games, totalImages, totalVideos, pendingCount }
  let logChain = Promise.resolve();

  function invalidateGalleryCache() {
    galleryIndexCache = null;
  }

  // start-up only (tiny file); everything after this is async
  function loadConfig() {
    if (fs.existsSync(cfgPath)) {
      cfg = { ...defaultConfig(), ...readJsonSafeSync(cfgPath, {}) };
      return cfg;
    }
    const base = defaultConfig();
    if (playniteConfigPath && fs.existsSync(playniteConfigPath)) {
      const pn = mapPlayniteConfig(readJsonSafeSync(playniteConfigPath, {}));
      for (const [k, v] of Object.entries(pn)) {
        if (v !== undefined) base[k] = v;
      }
      logf('seeded config from Playnite GameCaptureOrganizer');
    }
    cfg = base;
    try { fsx.writeJsonAtomicSync(cfgPath, cfg, true); } catch (e) { logf('config write failed:', e.message); }
    return cfg;
  }

  function getConfig() {
    return cfg || loadConfig();
  }

  // Folders become readable by the page (bsfile) and deletable from the gallery: no drive roots,
  // system folders or the app's own data.
  function validateFolders(next) {
    const dest = String(next.destinationFolder || '').trim();
    if (dest) {
      const why = dangerousRootReason(dest, { appDataDir: dataDir });
      if (why) throw new Error(`Pasta de destino: ${why}`);
    }
    for (const s of parseSourceFolders(next.sourceFolders)) {
      const why = dangerousRootReason(s, { appDataDir: dataDir });
      if (why) throw new Error(`Pasta de origem "${s}": ${why}`);
    }
  }

  // Only known keys, with the type of their default; extensions are cut to image/video types the app
  // ships, so the page can never turn "organize/delete captures" into "move/delete any file type".
  function cleanPatch(patch) {
    const base = defaultConfig();
    const out = {};
    for (const [k, v] of Object.entries(patch && typeof patch === 'object' ? patch : {})) {
      if (!Object.prototype.hasOwnProperty.call(base, k)) continue;
      const t = typeof base[k];
      if (t === 'boolean') out[k] = !!v;
      else if (t === 'number') out[k] = Number(v) || 0;
      else out[k] = String(v == null ? '' : v).slice(0, 4000);
    }
    if ('imageExtensions' in out) out.imageExtensions = [...parseExtSet(out.imageExtensions, '')].filter(e => SAFE_IMAGE_EXTS.has(e)).join(',') || base.imageExtensions;
    if ('videoExtensions' in out) out.videoExtensions = [...parseExtSet(out.videoExtensions, '')].filter(e => SAFE_VIDEO_EXTS.has(e)).join(',') || base.videoExtensions;
    if ('hotkeyKey' in out && !/^(F([1-9]|1[0-9]|2[0-4])|[A-Z0-9]|PrintScreen)$/i.test(out.hotkeyKey)) out.hotkeyKey = base.hotkeyKey;
    return out;
  }

  async function saveConfig(patch) {
    const next = { ...getConfig(), ...cleanPatch(patch) };
    next.delaySeconds = Math.max(0, Math.min(300, Number(next.delaySeconds) || 0));
    next.toleranceMinutes = Math.max(0, Math.min(180, Number(next.toleranceMinutes) || 0));
    next.screenshotIntervalMinutes = Math.max(1, Math.min(240, Number(next.screenshotIntervalMinutes) || 30));
    validateFolders(next);
    await fsx.writeJsonAtomic(cfgPath, next, true);
    cfg = next;
    invalidateGalleryCache();
    if (globalShortcutRef) { applyHotkey(globalShortcutRef); watch.sync(); }
    rearmAutoTimer();
    return cfg;
  }

  function appendLog(line) {
    if (!getConfig().writeLog) return;
    const d = new Date();
    const stamp = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    logChain = logChain
      .then(() => fsp.mkdir(path.dirname(logPath), { recursive: true }))
      .then(() => fsp.appendFile(logPath, `[${stamp}] ${line}\n`, 'utf8'))
      .catch(e => logf('log write failed:', e.message));
  }

  // only the tail of the file is read: the log can grow for years
  async function readRecentLogs(limit = 60) {
    let fh;
    try {
      fh = await fsp.open(logPath, 'r');
      const { size } = await fh.stat();
      const len = Math.min(size, 64 * 1024);
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, size - len);
      const lines = buf.toString('utf8').split(/\r?\n/).filter(Boolean);
      if (len < size) lines.shift(); // first line is probably cut in half
      return lines.slice(-limit).reverse();
    } catch (e) {
      if (e.code !== 'ENOENT') logf('read log failed:', e.message);
      return [];
    } finally {
      if (fh) await fh.close().catch(() => {});
    }
  }

  function allLibraryTitles() {
    const out = [];
    const seen = new Set();
    for (const sh of (getShelves ? getShelves() : []) || []) {
      for (const g of (sh.games || [])) {
        if (!g || !g.title) continue;
        const n = normKey(g.title);
        if (n && !seen.has(n)) {
          seen.add(n);
          out.push({ title: g.title, norm: n, systemId: sh.id });
        }
      }
    }
    out.sort((a, b) => b.norm.length - a.norm.length);
    return out;
  }

  async function allSessionsForMatch() {
    const out = [];
    if (activeGame) {
      out.push({ title: activeGame.title, startMs: activeGame.startedAt, endMs: Date.now() + 60000, source: 'sessão ativa' });
    }
    for (const s of (getSessions ? getSessions() : []) || []) {
      if (!s || !s.title || !s.startedAt) continue;
      out.push({ title: s.title, startMs: s.startedAt, endMs: s.endedAt || (s.startedAt + (s.durationSec || 60) * 1000), source: 'sessão do Hub' });
    }
    if (playniteSessionsPath) {
      const pnSess = await fsx.readJson(playniteSessionsPath, null);
      if (Array.isArray(pnSess)) {
        for (const s of pnSess) {
          if (!s || !s.GameName || !s.StartedUtc) continue;
          const st = Date.parse(s.StartedUtc);
          const en = s.EndedUtc ? Date.parse(s.EndedUtc) : st + 3600000;
          if (Number.isFinite(st)) out.push({ title: s.GameName, startMs: st, endMs: Number.isFinite(en) ? en : st, source: 'sessão do Playnite' });
        }
      }
    }
    return out;
  }

  function resolveGameForFile(filePath, stat, c, library, sessions, aliases) {
    const base = path.basename(filePath, path.extname(filePath));
    const { prefix, parsedMs } = extractPrefixAndDate(base);
    const ts = parsedMs || stat.mtimeMs;
    const tolMs = (Number(c.toleranceMinutes) || 10) * 60000;

    // 1. Match by Session window
    if (c.matchBySession && sessions.length) {
      let best = null;
      let bestDist = Infinity;
      for (const s of sessions) {
        if (ts >= s.startMs - tolMs && ts <= s.endMs + tolMs) {
          const dist = ts >= s.startMs && ts <= s.endMs ? 0 : Math.min(Math.abs(ts - s.startMs), Math.abs(ts - s.endMs));
          if (dist < bestDist) {
            bestDist = dist;
            best = s;
          }
        }
      }
      if (best) return { gameName: best.title, reason: best.source, ts };
    }

    // 2. Match by Prefix + Aliases
    const cleanPrefix = prefix.trim();
    const normPref = normKey(cleanPrefix);
    const aliased = normPref && aliases.has(normPref) ? aliases.get(normPref) : cleanPrefix;
    const normAliased = normKey(aliased);

    if (c.matchByPrefix && normAliased && !GENERIC_PREFIXES.has(normAliased)) {
      const exactLib = library.find(g => g.norm === normAliased);
      if (exactLib) return { gameName: exactLib.title, reason: 'prefixo + biblioteca', ts };
      if (aliases.has(normPref)) return { gameName: aliased, reason: 'apelido', ts };
    }

    // 3. Match by Library substring
    if (c.matchByLibrary && library.length) {
      const normBase = normKey(base);
      const found = library.find(g => g.norm.length >= 3 && (normBase.includes(g.norm) || (normAliased && normAliased.includes(g.norm))));
      if (found) return { gameName: found.title, reason: 'biblioteca', ts };
    }

    // 4. Fallback to clean filename prefix
    if (c.fallbackToFileName && cleanPrefix && !GENERIC_PREFIXES.has(normPref)) {
      return { gameName: aliased || cleanPrefix, reason: 'nome do arquivo', ts };
    }

    return { gameName: 'Outros', reason: 'padrão', ts };
  }

  // Organizes the given files (or every file in the source folders). One run at a time: a second call
  // while one runs gets the same result.
  function organizeNow(opts = {}) {
    return once('organize', () => organizeRun(opts));
  }

  async function organizeRun({ onlyFiles = null, suppressEvent = false } = {}) {
    const c = getConfig();
    const sources = parseSourceFolders(c.sourceFolders);
    const destRoot = String(c.destinationFolder || '').trim();
    if (!destRoot) return { ok: false, error: 'Pasta de destino não configurada.', moved: 0, skipped: 0, errors: 0, entries: [] };

    const imgExts = mediaExts(c.imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp', SAFE_IMAGE_EXTS);
    const vidExts = mediaExts(c.videoExtensions, '.mp4,.mkv,.wmv,.mov', SAFE_VIDEO_EXTS);
    const library = allLibraryTitles();
    const sessions = await allSessionsForMatch();
    const aliases = parseAliases(c.nameAliases);
    const reserved = new Set();

    let moved = 0;
    let skipped = 0;
    let errors = 0;
    const entries = [];
    const normDest = path.resolve(destRoot).toLowerCase();

    // the list of candidate files (just a known one for a fresh capture)
    const scanStartedAt = Date.now();
    const candidates = [];
    if (Array.isArray(onlyFiles)) {
      for (const f of onlyFiles) candidates.push({ full: f, name: path.basename(f), trusted: true });
    } else {
      for (const srcDir of sources) {
        if (path.resolve(srcDir).toLowerCase() === normDest) continue;
        let items;
        try { items = await fsp.readdir(srcDir, { withFileTypes: true }); } catch { continue; }
        for (const ent of items) if (ent.isFile()) candidates.push({ full: path.join(srcDir, ent.name), name: ent.name, trusted: false });
      }
    }

    let n = 0;
    for (const { full, name, trusted } of candidates) {
      if (++n % 50 === 0) await fsx.yieldNow();
      const ext = path.extname(name).toLowerCase();
      const isImg = imgExts.has(ext);
      const isVid = vidExts.has(ext);
      if (!isImg && !isVid) continue;

      const stat = await fsx.statOrNull(full);
      if (!stat || !stat.isFile()) { skipped++; continue; }
      if (!trusted && !(await isStable(full, stat, scanStartedAt))) { skipped++; continue; }
      if (trusted && stat.size === 0) { skipped++; continue; }

      const tipo = isImg ? 'Screenshots' : 'Videos';
      const match = resolveGameForFile(full, stat, c, library, sessions, aliases);
      const safeGame = sanitizeFilename(match.gameName);
      const d = new Date(match.ts || stat.mtimeMs);
      const tokens = {
        Jogo: safeGame,
        Tipo: tipo,
        Ano: String(d.getFullYear()),
        Mes: pad2(d.getMonth() + 1),
        Data: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
        Hora: `${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`,
        Original: sanitizeFilename(path.basename(name, ext))
      };

      const relFolder = formatPattern(c.folderPattern || '{Jogo}\\{Tipo}', tokens)
        .split(/[\\/]+/)
        .map(seg => sanitizeFilename(seg))
        .filter(seg => seg && seg !== '..' && seg !== '.')
        .join(path.sep);
      const stem = sanitizeFilename(formatPattern(c.filePattern || '{Jogo}_{Data}_{Hora}', tokens));
      const targetDir = path.join(destRoot, relFolder);
      const targetPath = await uniqueDestPath(targetDir, stem, ext, reserved);
      reserved.add(targetPath.toLowerCase());

      try {
        await moveOrCopyFile(full, targetPath, c.moveFiles !== false);
        moved++;
        entries.push({ from: full, to: targetPath, game: safeGame, type: tipo, reason: match.reason });
        appendLog(`${name} -> ${targetPath} [${match.reason}]`);
      } catch (err) {
        errors++;
        appendLog(`ERRO ${name}: ${err.message || err}`);
        logf('organize failed for', name, err.message);
      }
    }

    if (moved > 0) {
      invalidateGalleryCache();
      if (onChanged && !suppressEvent) onChanged({ moved });
    }
    return { ok: true, moved, skipped, errors, entries };
  }

  // captureNow('atalho') or captureNow({ reason, gameName })
  async function captureNow(arg = 'manual') {
    const opts = typeof arg === 'object' && arg ? arg : { reason: String(arg || 'manual') };
    const reason = opts.reason || 'manual';
    const c = getConfig();
    const sources = parseSourceFolders(c.sourceFolders);
    const outDir = sources[0] || c.destinationFolder || path.join(dataDir, 'captures-temp');
    const d = new Date();
    const stamp = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`;
    const title = opts.gameName || (activeGame && activeGame.title) || '';
    const prefix = title ? sanitizeFilename(title) : 'Screenshot';
    const rawFile = path.join(outDir, `${prefix}_${stamp}.png`);

    const instantSound = reason === 'atalho' || reason === 'manual' || reason === 'guia';
    if (instantSound && onChanged) onChanged({ sound: 'shot' });

    watch.ignore(rawFile);
    await captureScreenPng(rawFile);
    appendLog(`Captura (${reason}): ${rawFile}`);
    let org = null;
    if (c.destinationFolder && path.resolve(outDir).toLowerCase() !== path.resolve(c.destinationFolder).toLowerCase()) {
      // the file was just written by us and is complete: organize it right away
      org = await organizeNow({ onlyFiles: [rawFile], suppressEvent: true });
    }
    invalidateGalleryCache();
    const finalFile = (org && Array.isArray(org.entries) && org.entries[0] && org.entries[0].to) || rawFile;
    if (onChanged) {
      onChanged({
        captured: 1,
        soundPlayed: instantSound,
        reason,
        file: finalFile,
        thumb: fileUrl ? fileUrl(finalFile) : '',
        gameId: (activeGame && activeGame.id) || '',
        gameTitle: title,
        capturedAt: d.getTime()
      });
    }
    return { ok: true, file: finalFile, organized: org };
  }

  // Print de outro programa (botão do Ally, Barra de Jogos): o mesmo aviso e som do print do Orbitals
  const watch = createCaptureWatch({
    log: logf,
    wake: () => {
      const c = getConfig();
      const dirs = [String(c.destinationFolder || '').trim(), ...parseSourceFolders(c.sourceFolders)].filter(Boolean);
      return Promise.all(dirs.map(d => fsx.statOrNull(d)));
    },
    isImage: name => mediaExts(getConfig().imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp', SAFE_IMAGE_EXTS).has(path.extname(name).toLowerCase()),
    getFolders: () => {
      const known = getAllowedRoots().map(r => path.resolve(r).toLowerCase());
      return [...parseSourceFolders(getConfig().sourceFolders).filter(d => known.includes(path.resolve(d).toLowerCase())), ...watchFolders()];
    },
    onShot: file => {
      invalidateGalleryCache();
      const inGallery = getAllowedRoots().some(r => isInside(r, file));
      if (onChanged) {
        onChanged({
          captured: 1,
          reason: 'externo',
          file,
          folder: inGallery ? '' : path.basename(path.dirname(file)),
          thumb: inGallery && fileUrl ? fileUrl(file) : '',
          gameId: (activeGame && activeGame.id) || '',
          gameTitle: (activeGame && activeGame.title) || '',
          capturedAt: Date.now()
        });
      }
    }
  });

  async function peekSessionCaptures(startedAtMs) {
    const since = Number(startedAtMs);
    if (!Number.isFinite(since) || since <= 0) {
      return { count: 0, latestThumb: '', latestAt: 0, files: [] };
    }
    const c = getConfig();
    const imgExts = mediaExts(c.imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp', SAFE_IMAGE_EXTS);
    const allowed = new Set(getAllowedRoots().map(r => path.resolve(r).toLowerCase()));
    const seen = new Set();
    const hits = [];
    for (const srcDir of parseSourceFolders(c.sourceFolders)) {
      const resolvedDir = path.resolve(srcDir);
      if (!allowed.has(resolvedDir.toLowerCase())) continue;
      let items;
      try {
        items = await fsp.readdir(resolvedDir, { withFileTypes: true });
      } catch (err) {
        if (err && err.code !== 'ENOENT') logf('peekSessionCaptures failed:', err.message);
        continue;
      }
      for (const ent of items) {
        if (!ent.isFile()) continue;
        const ext = path.extname(ent.name).toLowerCase();
        if (!imgExts.has(ext)) continue;
        const full = path.join(resolvedDir, ent.name);
        const low = full.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        const st = await fsx.statOrNull(full);
        if (!st || !st.isFile() || st.mtimeMs < since - 2000) continue;
        hits.push({ full, mtimeMs: st.mtimeMs });
      }
    }
    hits.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return {
      count: hits.length,
      latestThumb: hits[0] && fileUrl ? fileUrl(hits[0].full) : '',
      latestAt: hits[0] ? Math.round(hits[0].mtimeMs) : 0,
      files: hits.map(h => h.full)
    };
  }

  function getAllowedRoots() {
    const c = getConfig();
    const out = [];
    if (c.destinationFolder && String(c.destinationFolder).trim()) out.push(String(c.destinationFolder).trim());
    for (const s of parseSourceFolders(c.sourceFolders)) out.push(s);
    // a root that was saved before validation existed (old config) is never exposed
    return out.filter(r => (seededRoot && path.resolve(r) === seededRoot) || !dangerousRootReason(r, { appDataDir: dataDir }));
  }

  function buildGalleryIndex(force = false) {
    const c = getConfig();
    const rootDir = String(c.destinationFolder || '').trim();
    const sources = parseSourceFolders(c.sourceFolders);
    const sig = `${rootDir}|${sources.join(';')}|${c.imageExtensions}|${c.videoExtensions}|${c.galleryIncludeSubfolders}`;
    // the app's own captures, deletes and organizing drop the cache at once; the TTL only covers files other apps put
    // in the folders (5 min: paging through a big gallery no longer reads every folder again each minute)
    if (!force && galleryIndexCache && galleryIndexCache.sig === sig && (Date.now() - galleryIndexCache.at) < GALLERY_TTL_MS) {
      return Promise.resolve(galleryIndexCache);
    }
    return once('gallery:' + sig, () => buildGalleryRun(c, rootDir, sources, sig));
  }

  async function buildGalleryRun(c, rootDir, sources, sig) {
    const imgExts = mediaExts(c.imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp', SAFE_IMAGE_EXTS);
    const vidExts = mediaExts(c.videoExtensions, '.mp4,.mkv,.wmv,.mov', SAFE_VIDEO_EXTS);
    const items = [];
    const seenPaths = new Set();
    const includeSub = c.galleryIncludeSubfolders !== false;
    const allowed = new Set(getAllowedRoots().map(r => path.resolve(r).toLowerCase()));

    async function scan(baseRoot, isPendingSource) {
      if (!allowed.has(path.resolve(baseRoot).toLowerCase())) return;
      await fsx.walk(baseRoot, {
        maxDepth: isPendingSource || !includeSub ? 0 : 4,
        onEntry: async (full, ent) => {
          if (!ent.isFile()) return;
          const ext = path.extname(ent.name).toLowerCase();
          const isImg = imgExts.has(ext);
          const isVid = vidExts.has(ext);
          if (!isImg && !isVid) return;
          const low = full.toLowerCase();
          if (seenPaths.has(low)) return;
          seenPaths.add(low);
          const stat = await fsx.statOrNull(full);
          if (!stat) return;
          let game = 'Pendentes (Origem)';
          if (!isPendingSource) {
            const parts = path.relative(baseRoot, full).split(path.sep);
            game = parts.length > 1 ? parts[0] : 'Sem Pasta';
          }
          const rawUrl = fileUrl ? fileUrl(full) : full;
          const sep = rawUrl && rawUrl.includes('?') ? '&' : '?';
          items.push({
            path: full,
            url: rawUrl,
            thumbUrl: fileUrl ? `${rawUrl}${sep}t=320` : full,
            name: ent.name,
            game,
            kind: isImg ? 'image' : 'video',
            pending: !!isPendingSource,
            sizeBytes: stat.size,
            mtimeMs: stat.mtimeMs
          });
        }
      });
    }

    if (rootDir) await scan(rootDir, false);
    for (const srcDir of sources) {
      if (rootDir && path.resolve(srcDir).toLowerCase() === path.resolve(rootDir).toLowerCase()) continue;
      await scan(srcDir, true);
    }
    items.sort((a, b) => b.mtimeMs - a.mtimeMs);

    const gameCounts = new Map();
    let totalImages = 0;
    let totalVideos = 0;
    let pendingCount = 0;
    for (const it of items) {
      if (it.kind === 'image') totalImages++;
      else totalVideos++;
      if (it.pending) pendingCount++;
      const cur = gameCounts.get(it.game) || { name: it.game, count: 0, latestMs: 0, pending: !!it.pending };
      cur.count++;
      if (it.mtimeMs > cur.latestMs) cur.latestMs = it.mtimeMs;
      gameCounts.set(it.game, cur);
    }

    const games = [...gameCounts.values()].sort((a, b) => b.latestMs - a.latestMs);
    galleryIndexCache = {
      at: Date.now(),
      sig,
      root: rootDir,
      sources,
      items,
      games,
      totalCount: items.length,
      totalImages,
      totalVideos,
      pendingCount
    };
    return galleryIndexCache;
  }

  // [FORK] A game's prints, for its game page: the folder name with any case, symbol or "™" (REANIMAL for
  // Reanimal), or a file named after the game in another folder (Playnite saved REANIMAL_2026-02-14 ... .png under
  // "Reanimal The Prisoner"). The Captures screen keeps the exact folder filter (opts.game).
  function matchesTitle(it, key) {
    return titleKey(it.game) === key || filePrefixKey(it.name) === key;
  }

  async function listGallery(opts = {}) {
    const idx = await buildGalleryIndex(!!opts.force);
    const filterGame = String(opts.game || '').trim();
    const filterTitle = titleKey(opts.gameTitle);
    const filterKind = String(opts.kind || 'all');
    const search = String(opts.search || '').trim().toLowerCase();

    const filtered = idx.items.filter(it =>
      (!filterGame || it.game === filterGame) &&
      (!filterTitle || matchesTitle(it, filterTitle)) &&
      (filterKind === 'all' || it.kind === filterKind) &&
      (!search || it.name.toLowerCase().includes(search) || it.game.toLowerCase().includes(search)) &&
      (!isMine || isMine(it.mtimeMs))
    );

    const pageSize = Math.max(1, Math.min(120, Number(opts.pageSize) || 36));
    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const page = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    const start = (page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    return {
      ok: true,
      root: idx.root,
      sources: idx.sources,
      games: idx.games,
      items: slice,
      page,
      pageSize,
      totalFiltered,
      totalPages,
      totalCount: idx.totalCount,
      totalImages: idx.totalImages,
      totalVideos: idx.totalVideos,
      pendingCount: idx.pendingCount
    };
  }

  // the shape the in-game Guide shows (its cards read fileName / gameName / type / sizeLabel)
  async function recentForGuide(limit = 6) {
    const gal = await listGallery({ page: 1, pageSize: limit });
    return (gal.items || []).map(it => ({
      fileName: it.name,
      gameName: it.game || 'Sem jogo',
      type: it.kind,
      thumbUrl: it.thumbUrl || it.url || '',
      sizeLabel: fmtSize(it.sizeBytes || 0),
      at: Math.round(it.mtimeMs || 0) // [FORK] o Guia separa as capturas desta sessão (docs/GUIA-NOTIFICACOES-PLAN.md)
    }));
  }

  // only inside the configured capture folders; to the Recycle Bin when Electron gives us one
  async function deleteCapture(filePath) {
    const full = assertInside(String(filePath || ''), getAllowedRoots(), 'Caminho fora das pastas de capturas configuradas.');
    const ext = path.extname(full).toLowerCase();
    const c = getConfig();
    const known = mediaExts(c.imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp', SAFE_IMAGE_EXTS);
    for (const e of mediaExts(c.videoExtensions, '.mp4,.mkv,.wmv,.mov', SAFE_VIDEO_EXTS)) known.add(e);
    if (!known.has(ext)) throw new Error('Só imagens e vídeos de captura podem ser excluídos.');
    if (!(await fsx.isFile(full))) { invalidateGalleryCache(); return { ok: true, missing: true }; }
    if (trashItem) await trashItem(full);
    else await fsp.unlink(full);
    appendLog(`Excluído: ${full}`);
    invalidateGalleryCache();
    return { ok: true };
  }

  function buildAccelerator(c) {
    if (!c.hotkeyEnabled || !c.hotkeyKey) return '';
    const parts = [];
    if (c.hotkeyCtrl) parts.push('CommandOrControl');
    if (c.hotkeyAlt) parts.push('Alt');
    if (c.hotkeyShift) parts.push('Shift');
    parts.push(String(c.hotkeyKey).trim().toUpperCase());
    return parts.join('+');
  }

  function applyHotkey(globalShortcut) {
    globalShortcutRef = globalShortcut;
    try {
      if (hotkeyAccel) {
        globalShortcut.unregister(hotkeyAccel);
        hotkeyAccel = '';
      }
      const c = getConfig();
      const accel = buildAccelerator(c);
      if (!accel) return false;
      const ok = globalShortcut.register(accel, () => {
        captureNow('atalho').catch(e => { logf('hotkey capture failed:', e.message); if (onShotFailed) onShotFailed(); });
      });
      if (ok) hotkeyAccel = accel;
      else logf('hotkey already taken by another program:', accel);
      return ok;
    } catch (err) {
      logf('hotkey register failed:', err.message);
      return false;
    }
  }

  function rearmAutoTimer() {
    clearInterval(autoTimer);
    autoTimer = null;
    if (!activeGame) return;
    const c = getConfig();
    if (c.autoCaptureEnabled && c.screenshotIntervalMinutes >= 1) {
      const intervalMs = c.screenshotIntervalMinutes * 60000;
      if (diagnostics) diagnostics.info('capture.auto.start', { game: activeGame.title, intervalMin: c.screenshotIntervalMinutes });
      autoTimer = setInterval(() => {
        if (!activeGame) return;
        if (diagnostics) diagnostics.info('capture.auto.tick', { game: activeGame.title });
        captureNow('periódico').catch(e => {
          logf('periodic capture failed:', e.message);
          if (diagnostics) diagnostics.error('capture.auto.error', e, { game: activeGame && activeGame.title });
        });
      }, intervalMs);
      if (autoTimer.unref) autoTimer.unref();
    }
  }

  function onGameStarted(meta) {
    activeGame = {
      id: meta && meta.id || '',
      title: meta && meta.title || 'Jogo',
      systemId: meta && meta.systemId || '',
      startedAt: Date.now()
    };
    watch.sync();
    rearmAutoTimer();
  }

  function onGameEnded() {
    clearInterval(autoTimer);
    autoTimer = null;
    activeGame = null;
    const c = getConfig();
    if (c.organizeAfterGame) {
      clearTimeout(delayTimer);
      delayTimer = setTimeout(() => {
        organizeNow().catch(e => logf('organize after game failed:', e.message));
      }, Math.max(2, Number(c.delaySeconds) || 15) * 1000);
    }
  }

  function dispose() {
    watch.dispose();
    clearInterval(autoTimer);
    clearTimeout(delayTimer);
    if (globalShortcutRef && hotkeyAccel) {
      try { globalShortcutRef.unregister(hotkeyAccel); } catch (e) { logf('hotkey unregister failed:', e.message); }
    }
  }

  loadConfig();

  return {
    getConfig,
    saveConfig,
    getAllowedRoots,
    organizeNow,
    captureNow,
    listGallery,
    recentForGuide,
    peekSessionCaptures,
    deleteCapture,
    readRecentLogs,
    applyHotkey,
    watchShots: () => watch.sync(),
    onGameStarted,
    onGameEnded,
    dispose,
    _internal: { extractPrefixAndDate, parseAliases, sanitizeFilename, formatPattern, buildCaptureScreenPsScript }
  };
}

module.exports = { createCapturesManager, buildCaptureScreenPsScript, captureScreenPng };
