'use strict';
// [FORK] Capturas & Organizador — migrated from user's GameCaptureOrganizer Playnite extension.
// Preserves all matching, folder/file naming, alias, session-window, delay, hotkey & auto-capture rules.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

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

function readJsonSafe(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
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

function uniqueDestPath(dir, stem, ext) {
  let candidate = path.join(dir, stem + ext);
  if (!fs.existsSync(candidate)) return candidate;
  for (let i = 2; i < 999; i++) {
    candidate = path.join(dir, `${stem} (${i})${ext}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
  return path.join(dir, `${stem}_${Date.now()}${ext}`);
}

function moveOrCopyFile(src, dest, move) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!move) {
    fs.copyFileSync(src, dest);
    return;
  }
  try {
    fs.renameSync(src, dest);
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      fs.copyFileSync(src, dest);
      fs.unlinkSync(src);
    } else {
      throw err;
    }
  }
}

function captureScreenPng(destFile) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    const esc = s => String(s).replace(/'/g, "''");
    const ps = [
      'Add-Type -AssemblyName System.Windows.Forms,System.Drawing;',
      '$b = [System.Windows.Forms.SystemInformation]::VirtualScreen;',
      '$bmp = New-Object System.Drawing.Bitmap($b.Width, $b.Height);',
      '$g = [System.Drawing.Graphics]::FromImage($bmp);',
      '$g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size);',
      `$bmp.Save('${esc(destFile)}', [System.Drawing.Imaging.ImageFormat]::Png);`,
      '$g.Dispose(); $bmp.Dispose();'
    ].join(' ');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 15000 }, err => {
      if (err) reject(err);
      else resolve(destFile);
    });
  });
}

function createCapturesManager({ dataDir, log, getShelves, getSessions, fileUrl, onChanged, playniteConfigPath = PLAYNITE_GCO_CONFIG, playniteSessionsPath = PLAYNITE_GCO_SESSIONS }) {
  const cfgPath = path.join(dataDir, 'captures-config.json');
  const logPath = path.join(dataDir, 'captures.log');

  let cfg = null;
  let activeGame = null;
  let autoTimer = null;
  let delayTimer = null;
  let hotkeyAccel = '';
  let globalShortcutRef = null;
  let galleryIndexCache = null; // { at, sig, root, sources, items, games, totalImages, totalVideos, pendingCount }

  function invalidateGalleryCache() {
    galleryIndexCache = null;
  }

  function loadConfig() {
    if (fs.existsSync(cfgPath)) {
      cfg = { ...defaultConfig(), ...readJsonSafe(cfgPath, {}) };
      return cfg;
    }
    const base = defaultConfig();
    if (playniteConfigPath && fs.existsSync(playniteConfigPath)) {
      const pn = mapPlayniteConfig(readJsonSafe(playniteConfigPath, {}));
      for (const [k, v] of Object.entries(pn)) {
        if (v !== undefined) base[k] = v;
      }
      log && log('[fork:captures] seeded config from Playnite GameCaptureOrganizer');
    }
    cfg = base;
    try { writeJsonAtomic(cfgPath, cfg); } catch {}
    return cfg;
  }

  function getConfig() {
    return cfg || loadConfig();
  }

  function saveConfig(patch) {
    const next = { ...getConfig(), ...(patch || {}) };
    next.delaySeconds = Math.max(0, Math.min(300, Number(next.delaySeconds) || 0));
    next.toleranceMinutes = Math.max(0, Math.min(180, Number(next.toleranceMinutes) || 0));
    next.screenshotIntervalMinutes = Math.max(1, Math.min(240, Number(next.screenshotIntervalMinutes) || 30));
    cfg = next;
    writeJsonAtomic(cfgPath, cfg);
    invalidateGalleryCache();
    if (globalShortcutRef) applyHotkey(globalShortcutRef);
    return cfg;
  }

  function appendLog(line) {
    if (!getConfig().writeLog) return;
    try {
      const d = new Date();
      const stamp = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
      fs.mkdirSync(path.dirname(logPath), { recursive: true });
      fs.appendFileSync(logPath, `[${stamp}] ${line}\n`, 'utf8');
    } catch {}
  }

  function readRecentLogs(limit = 60) {
    try {
      if (!fs.existsSync(logPath)) return [];
      const lines = fs.readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean);
      return lines.slice(-limit).reverse();
    } catch {
      return [];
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

  function allSessionsForMatch() {
    const out = [];
    if (activeGame) {
      out.push({ title: activeGame.title, startMs: activeGame.startedAt, endMs: Date.now() + 60000, source: 'sessão ativa' });
    }
    for (const s of (getSessions ? getSessions() : []) || []) {
      if (!s || !s.title || !s.startedAt) continue;
      out.push({ title: s.title, startMs: s.startedAt, endMs: s.endedAt || (s.startedAt + (s.durationSec || 60) * 1000), source: 'sessão do Hub' });
    }
    if (playniteSessionsPath && fs.existsSync(playniteSessionsPath)) {
      const pnSess = readJsonSafe(playniteSessionsPath, []);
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

  function organizeNow() {
    const c = getConfig();
    const sources = parseSourceFolders(c.sourceFolders);
    const destRoot = String(c.destinationFolder || '').trim();
    if (!destRoot) return { ok: false, error: 'Pasta de destino não configurada.', moved: 0, skipped: 0, errors: 0, entries: [] };

    const imgExts = parseExtSet(c.imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp');
    const vidExts = parseExtSet(c.videoExtensions, '.mp4,.mkv,.wmv,.mov');
    const library = allLibraryTitles();
    const sessions = allSessionsForMatch();
    const aliases = parseAliases(c.nameAliases);

    let moved = 0;
    let skipped = 0;
    let errors = 0;
    const entries = [];
    const now = Date.now();
    const normDest = path.resolve(destRoot).toLowerCase();

    for (const srcDir of sources) {
      if (!fs.existsSync(srcDir)) continue;
      if (path.resolve(srcDir).toLowerCase() === normDest) continue;
      let items;
      try { items = fs.readdirSync(srcDir, { withFileTypes: true }); } catch { continue; }

      for (const ent of items) {
        if (!ent.isFile()) continue;
        const ext = path.extname(ent.name).toLowerCase();
        const isImg = imgExts.has(ext);
        const isVid = vidExts.has(ext);
        if (!isImg && !isVid) continue;

        const full = path.join(srcDir, ent.name);
        let stat;
        try { stat = fs.statSync(full); } catch { skipped++; continue; }
        if (stat.size === 0 || (now - stat.mtimeMs) < 1500) { skipped++; continue; }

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
          Original: sanitizeFilename(path.basename(ent.name, ext))
        };

        const relFolder = formatPattern(c.folderPattern || '{Jogo}\\{Tipo}', tokens)
          .split(/[\\/]+/)
          .map(seg => sanitizeFilename(seg))
          .filter(Boolean)
          .join(path.sep);
        const stem = sanitizeFilename(formatPattern(c.filePattern || '{Jogo}_{Data}_{Hora}', tokens));
        const targetDir = path.join(destRoot, relFolder);
        const targetPath = uniqueDestPath(targetDir, stem, ext);

        try {
          moveOrCopyFile(full, targetPath, c.moveFiles !== false);
          moved++;
          entries.push({ from: full, to: targetPath, game: safeGame, type: tipo, reason: match.reason });
          appendLog(`${ent.name} -> ${targetPath} [${match.reason}]`);
        } catch (err) {
          errors++;
          appendLog(`ERRO ${ent.name}: ${err.message || err}`);
        }
      }
    }

    if (moved > 0) {
      invalidateGalleryCache();
      if (onChanged) onChanged({ moved });
    }
    return { ok: true, moved, skipped, errors, entries };
  }

  async function captureNow(reason = 'manual') {
    const c = getConfig();
    const sources = parseSourceFolders(c.sourceFolders);
    const outDir = sources[0] || c.destinationFolder || path.join(dataDir, 'captures-temp');
    const d = new Date();
    const stamp = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`;
    const prefix = activeGame && activeGame.title ? sanitizeFilename(activeGame.title) : 'Screenshot';
    const rawFile = path.join(outDir, `${prefix}_${stamp}.png`);

    await captureScreenPng(rawFile);
    appendLog(`Captura (${reason}): ${rawFile}`);
    let org = null;
    if (c.destinationFolder && path.resolve(outDir).toLowerCase() !== path.resolve(c.destinationFolder).toLowerCase()) {
      // Wait 50ms and organize immediately for instant gallery update
      const prevMtime = new Date(Date.now() - 3000);
      try { fs.utimesSync(rawFile, prevMtime, prevMtime); } catch {}
      org = organizeNow();
    } else {
      invalidateGalleryCache();
      if (onChanged) onChanged({ captured: 1 });
    }
    return { ok: true, file: rawFile, organized: org };
  }

  function getAllowedRoots() {
    const c = getConfig();
    const out = [];
    if (c.destinationFolder && String(c.destinationFolder).trim()) out.push(String(c.destinationFolder).trim());
    for (const s of parseSourceFolders(c.sourceFolders)) out.push(s);
    return out;
  }

  function buildGalleryIndex(force = false) {
    const c = getConfig();
    const rootDir = String(c.destinationFolder || '').trim();
    const sources = parseSourceFolders(c.sourceFolders);
    const sig = `${rootDir}|${sources.join(';')}|${c.imageExtensions}|${c.videoExtensions}|${c.galleryIncludeSubfolders}`;
    if (!force && galleryIndexCache && galleryIndexCache.sig === sig && (Date.now() - galleryIndexCache.at) < 60000) {
      return galleryIndexCache;
    }

    const imgExts = parseExtSet(c.imageExtensions, '.png,.jpg,.jpeg,.bmp,.webp');
    const vidExts = parseExtSet(c.videoExtensions, '.mp4,.mkv,.wmv,.mov');
    const items = [];
    const seenPaths = new Set();
    const includeSub = c.galleryIncludeSubfolders !== false;

    function walk(dir, depth, baseRoot, isPendingSource) {
      if (!dir || !fs.existsSync(dir)) return;
      let ents;
      try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const ent of ents) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          if (!isPendingSource && includeSub && depth < 4) walk(full, depth + 1, baseRoot, false);
          continue;
        }
        const ext = path.extname(ent.name).toLowerCase();
        const isImg = imgExts.has(ext);
        const isVid = vidExts.has(ext);
        if (!isImg && !isVid) continue;
        const low = full.toLowerCase();
        if (seenPaths.has(low)) continue;
        seenPaths.add(low);
        let stat;
        try { stat = fs.statSync(full); } catch { continue; }
        let game = 'Pendentes (Origem)';
        if (!isPendingSource && baseRoot) {
          const rel = path.relative(baseRoot, full);
          const parts = rel.split(path.sep);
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
    }

    if (rootDir && fs.existsSync(rootDir)) walk(rootDir, 0, rootDir, false);
    for (const srcDir of sources) {
      if (rootDir && path.resolve(srcDir).toLowerCase() === path.resolve(rootDir).toLowerCase()) continue;
      walk(srcDir, 0, srcDir, true);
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

  function listGallery(opts = {}) {
    const idx = buildGalleryIndex(!!opts.force);
    const filterGame = String(opts.game || '').trim();
    const filterKind = String(opts.kind || 'all');
    const search = String(opts.search || '').trim().toLowerCase();

    const filtered = idx.items.filter(it =>
      (!filterGame || it.game === filterGame) &&
      (filterKind === 'all' || it.kind === filterKind) &&
      (!search || it.name.toLowerCase().includes(search) || it.game.toLowerCase().includes(search))
    );

    const pageSize = Math.max(12, Math.min(120, Number(opts.pageSize) || 36));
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

  function deleteCapture(filePath) {
    const allowed = getAllowedRoots().map(r => path.resolve(r).toLowerCase());
    const full = path.resolve(String(filePath || ''));
    if (!allowed.some(r => full.toLowerCase().startsWith(r))) {
      throw new Error('Caminho fora das pastas de capturas configuradas.');
    }
    if (fs.existsSync(full)) fs.unlinkSync(full);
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
        captureNow('atalho').catch(e => log && log('[fork:captures] hotkey error:', e.message));
      });
      if (ok) hotkeyAccel = accel;
      return ok;
    } catch (err) {
      log && log('[fork:captures] hotkey register failed:', err.message);
      return false;
    }
  }

  function onGameStarted(meta) {
    activeGame = {
      id: meta && meta.id || '',
      title: meta && meta.title || 'Jogo',
      systemId: meta && meta.systemId || '',
      startedAt: Date.now()
    };
    clearInterval(autoTimer);
    autoTimer = null;
    const c = getConfig();
    if (c.autoCaptureEnabled && c.screenshotIntervalMinutes >= 1) {
      autoTimer = setInterval(() => {
        if (!activeGame) return;
        captureNow('periódico').catch(() => {});
      }, c.screenshotIntervalMinutes * 60000);
    }
  }

  function onGameEnded() {
    clearInterval(autoTimer);
    autoTimer = null;
    activeGame = null;
    const c = getConfig();
    if (c.organizeAfterGame) {
      clearTimeout(delayTimer);
      delayTimer = setTimeout(() => {
        try { organizeNow(); } catch {}
      }, Math.max(2, Number(c.delaySeconds) || 15) * 1000);
    }
  }

  function dispose() {
    clearInterval(autoTimer);
    clearTimeout(delayTimer);
    if (globalShortcutRef && hotkeyAccel) {
      try { globalShortcutRef.unregister(hotkeyAccel); } catch {}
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
    deleteCapture,
    readRecentLogs,
    applyHotkey,
    onGameStarted,
    onGameEnded,
    dispose,
    _internal: { extractPrefixAndDate, parseAliases, sanitizeFilename, formatPattern }
  };
}

module.exports = { createCapturesManager };
