'use strict';
// [FORK] Conquistas locais para jogos de PC / DRM-free (sem conta Steam):
// detecta AppID e arquivos de progresso na pasta do jogo ou nas pastas padrão do Windows
// (GSE Saves, Goldberg, OnlineFix, CODEX, RUNE, EMPRESS), lê schema/ícones locais e
// entrega desbloqueios no mesmo formato usado por main/fork/achievements.js.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const MAX_WALK_DEPTH = 3;
const MAX_WALK_ENTRIES = 600;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_ICON_INLINE_BYTES = 160 * 1024;

function stripBom(str) {
  return String(str || '').replace(/^\uFEFF/, '');
}

function safeStatSync(p) {
  try { return fs.statSync(p); } catch { return null; }
}

function isFileSync(p) {
  const s = safeStatSync(p);
  return !!(s && s.isFile());
}

function isDirSync(p) {
  const s = safeStatSync(p);
  return !!(s && s.isDirectory());
}

function readSmallTextSync(p, maxBytes = MAX_FILE_BYTES) {
  try {
    const s = fs.statSync(p);
    if (!s.isFile() || s.size > maxBytes) return '';
    return stripBom(fs.readFileSync(p, 'utf8'));
  } catch {
    return '';
  }
}

function systemPlaces(env = process.env) {
  if (process.platform !== 'win32') return { appData: '', publicDocs: '' };
  const appData = env.APPDATA || (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Roaming') : '');
  const pubRoot = env.PUBLIC || 'C:\\Users\\Public';
  const publicDocs = path.join(pubRoot, 'Documents');
  return { appData, publicDocs };
}

function parseAppIdFromIni(text) {
  const m = /(?:^|\r?\n)\s*(?:RealAppId|AppId|AppID|app_id)\s*=\s*(\d{2,10})\b/i.exec(stripBom(text));
  return m ? m[1] : '';
}

function parseLocalSavePathFromIni(text) {
  const m = /(?:^|\r?\n)\s*local_save_path\s*=\s*([^\r\n;#]+)/i.exec(stripBom(text));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

function looksLikeJsonUnlocks(text) {
  try {
    const parsed = JSON.parse(stripBom(text));
    if (!parsed || typeof parsed !== 'object') return false;
    if (Array.isArray(parsed)) return false;
    const vals = Object.values(parsed);
    if (!vals.length) return true; // arquivo vazio `{}` válido de um jogo sem conquistas ganhas ainda
    return vals.some(v => v && typeof v === 'object' && ('earned' in v || 'achieved' in v || 'earned_time' in v));
  } catch {
    return false;
  }
}

function looksLikeIniUnlocks(text) {
  const raw = stripBom(text);
  if (!/\[[^\]]+\]/.test(raw)) return false;
  return /(?:achieved|unlocked|unlocktime|timestamp)\s*=/i.test(raw);
}

/**
 * Converte um identificador bruto (ex.: "ACH_FIRST_WIN" ou "ach_collect_hats") em rótulo legível.
 */
function readableId(id) {
  const raw = String(id || '').trim();
  if (!raw) return '';
  const cleaned = raw.replace(/^(?:ach|achievement|trophy|stat)[_\-\s]+/i, '');
  const words = (cleaned || raw).replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!words) return raw;
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

/**
 * Interpreta o arquivo de desbloqueios em JSON (Goldberg / GSE / EMPRESS).
 */
function parseJsonUnlocks(text) {
  const out = [];
  let parsed;
  try { parsed = JSON.parse(stripBom(text)); } catch { return out; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  for (const [id, entry] of Object.entries(parsed)) {
    if (!id || id.length > 256 || !entry || typeof entry !== 'object') continue;
    const rawEarned = 'earned' in entry ? entry.earned : entry.achieved;
    const unlocked = rawEarned === true || rawEarned === 1 || String(rawEarned).toLowerCase() === 'true' || String(rawEarned) === '1';
    const rawTs = Number(entry.earned_time ?? entry.unlock_time ?? entry.timestamp ?? 0);
    const unlockedAt = unlocked && Number.isFinite(rawTs) && rawTs > 0
      ? (rawTs > 1e12 ? rawTs : rawTs * 1000)
      : null;
    out.push({ id: String(id), unlocked, unlockedAt });
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out;
}

/**
 * Interpreta o arquivo de desbloqueios em INI (OnlineFix / CODEX / RUNE / SmartSteamEmu).
 */
function parseIniUnlocks(text) {
  const out = [];
  const lines = stripBom(text).split(/\r?\n/);
  let cur = null;
  const flush = () => {
    if (cur && cur.id) {
      if (!cur.unlocked) cur.unlockedAt = null;
      out.push(cur);
    }
    cur = null;
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      flush();
      const id = line.slice(1, -1).trim();
      if (id && id.length <= 256 && !/^SteamAchievements$/i.test(id)) {
        cur = { id, unlocked: false, unlockedAt: null };
      }
      continue;
    }
    if (!cur) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim().toLowerCase();
    const v = line.slice(eq + 1).trim();
    if (k === 'achieved' || k === 'unlocked' || k === 'state') {
      cur.unlocked = v === '1' || v.toLowerCase() === 'true';
    } else if (k === 'timestamp' || k === 'unlocktime' || k === 'unlock_time' || k === 'earned_time') {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) cur.unlockedAt = n > 1e12 ? n : n * 1000;
    }
  }
  flush();
  return out;
}

function pickLocalized(val, lang = 'pt') {
  if (typeof val === 'string') return val.trim();
  if (!val || typeof val !== 'object') return '';
  const want = String(lang || 'pt').toLowerCase().startsWith('en')
    ? ['english', 'en']
    : ['brazilian', 'portuguese', 'pt-br', 'pt', 'english', 'en'];
  for (const k of want) {
    if (typeof val[k] === 'string' && val[k].trim()) return val[k].trim();
  }
  for (const v of Object.values(val)) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function resolveLocalIcon(steamSettingsDir, relPath) {
  if (!steamSettingsDir || !relPath) return '';
  const clean = String(relPath).trim().replace(/^[/\\]+/, '');
  if (!clean) return '';
  const candidates = [
    path.join(steamSettingsDir, clean),
    path.join(steamSettingsDir, 'img', path.basename(clean)),
    path.join(steamSettingsDir, 'achievement_images', path.basename(clean))
  ];
  for (const c of candidates) {
    const s = safeStatSync(c);
    if (s && s.isFile() && s.size > 0 && s.size <= MAX_ICON_INLINE_BYTES) {
      try {
        const ext = path.extname(c).toLowerCase();
        const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
          : ext === '.webp' ? 'image/webp'
            : ext === '.gif' ? 'image/gif'
              : 'image/png';
        return `data:${mime};base64,${fs.readFileSync(c).toString('base64')}`;
      } catch {
        return '';
      }
    }
  }
  return '';
}

/**
 * Lê o schema local em `steam_settings/achievements.json` (lista completa de conquistas + nomes + ícones).
 */
function parseLocalSchema(text, steamSettingsDir = '', lang = 'pt') {
  let parsed;
  try { parsed = JSON.parse(stripBom(text)); } catch { return []; }
  const arr = Array.isArray(parsed)
    ? parsed
    : (parsed && Array.isArray(parsed.achievements) ? parsed.achievements : []);
  const out = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.name || item.id || item.apiname || '').trim();
    if (!id) continue;
    const name = pickLocalized(item.displayName || item.title, lang) || readableId(id);
    const description = pickLocalized(item.description || item.desc, lang);
    const hidden = item.hidden === 1 || item.hidden === true || item.hidden === '1';
    const icon = resolveLocalIcon(steamSettingsDir, item.icon || item.icon_url || '');
    out.push({ id, name, description, hidden, unlocked: false, unlockedAt: null, icon });
  }
  return out;
}

function walkGameDir(gameDir) {
  const info = {
    appId: '',
    iniAppId: '',
    steamSettingsDir: '',
    localSaveRoots: [],
    jsonStates: [],
    iniStates: [],
    sawEmuIni: false,
    sawGseMarkers: false
  };
  if (!gameDir || !isDirSync(gameDir)) return info;
  const queue = [{ dir: gameDir, depth: 0 }];
  let visited = 0;

  while (queue.length && visited < MAX_WALK_ENTRIES) {
    const { dir, depth } = queue.shift();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const ent of entries) {
      if (++visited > MAX_WALK_ENTRIES) break;
      const full = path.join(dir, ent.name);
      const low = ent.name.toLowerCase();
      if (ent.isDirectory()) {
        if (low === 'steam_settings' && !info.steamSettingsDir) {
          info.steamSettingsDir = full;
          info.sawGseMarkers = true;
        }
        if (depth < MAX_WALK_DEPTH && !/^(node_modules|\.git|__pycache__|shader|cache|movies|videos|audio|sound)$/i.test(low)) {
          queue.push({ dir: full, depth: depth + 1 });
        }
        continue;
      }
      if (!ent.isFile()) continue;
      if (low === 'steam_appid.txt' && !info.appId) {
        const m = /(\d{2,10})/.exec(readSmallTextSync(full, 1024));
        if (m) info.appId = m[1];
      } else if (low === 'local_save.txt') {
        info.sawGseMarkers = true;
        const rel = readSmallTextSync(full, 4096).split(/\r?\n/)[0].trim();
        if (rel) info.localSaveRoots.push(path.isAbsolute(rel) ? rel : path.resolve(dir, rel));
      } else if (low === 'configs.user.ini' || low === 'configs.app.ini') {
        info.sawGseMarkers = true;
        const txt = readSmallTextSync(full, 64 * 1024);
        const rel = parseLocalSavePathFromIni(txt);
        if (rel) info.localSaveRoots.push(path.isAbsolute(rel) ? rel : path.resolve(dir, rel));
        if (!info.iniAppId) info.iniAppId = parseAppIdFromIni(txt);
      } else if (low === 'achievements.json') {
        const inSettings = path.basename(dir).toLowerCase() === 'steam_settings';
        if (!inSettings) info.jsonStates.push(full);
      } else if (low === 'achievements.ini') {
        info.iniStates.push(full);
      } else if (/\.(ini|cfg)$/i.test(low) && /(onlinefix|steam_emu|codex|rune|tenoke|smartsteam|flt|goldberg|skidrow|empress)/i.test(low)) {
        info.sawEmuIni = true;
        const txt = readSmallTextSync(full, 64 * 1024);
        const aid = parseAppIdFromIni(txt);
        if (aid && !info.iniAppId) info.iniAppId = aid;
      }
    }
  }
  return info;
}

/**
 * Localiza onde um jogo local salva suas conquistas (e onde está o schema, se existir).
 */
function findLocalAchievements(gameDir, places = systemPlaces()) {
  const empty = { found: false, format: 'none', appId: '', stateFile: '', steamSettingsDir: '', schemaFile: '' };
  if (!gameDir || !isDirSync(gameDir)) return empty;
  const scan = walkGameDir(gameDir);
  const appId = scan.iniAppId || scan.appId || '';
  const steamSettingsDir = scan.steamSettingsDir || '';
  const schemaCandidate = steamSettingsDir ? path.join(steamSettingsDir, 'achievements.json') : '';
  const schemaFile = schemaCandidate && isFileSync(schemaCandidate) ? schemaCandidate : '';

  // 1. Saves apontados por local_save.txt / configs.user.ini
  for (const root of scan.localSaveRoots) {
    const candidates = appId
      ? [path.join(root, appId, 'achievements.json'), path.join(root, 'achievements.json')]
      : [path.join(root, 'achievements.json')];
    for (const c of candidates) {
      if (isFileSync(c) && looksLikeJsonUnlocks(readSmallTextSync(c))) {
        return { found: true, format: 'json', appId, stateFile: c, steamSettingsDir, schemaFile };
      }
    }
  }

  // 2. Arquivos de desbloqueio dentro da própria pasta do jogo
  for (const f of scan.jsonStates) {
    if (looksLikeJsonUnlocks(readSmallTextSync(f))) {
      return { found: true, format: 'json', appId, stateFile: f, steamSettingsDir, schemaFile };
    }
  }
  for (const f of scan.iniStates) {
    if (looksLikeIniUnlocks(readSmallTextSync(f))) {
      return { found: true, format: 'ini', appId, stateFile: f, steamSettingsDir, schemaFile };
    }
  }

  // 3. Pastas compartilhadas do Windows (quando temos AppID)
  if (appId) {
    const sharedJson = [];
    const sharedIni = [];
    if (places && places.appData) {
      sharedJson.push(
        path.join(places.appData, 'GSE Saves', appId, 'achievements.json'),
        path.join(places.appData, 'Goldberg SteamEmu Saves', appId, 'achievements.json')
      );
    }
    if (places && places.publicDocs) {
      sharedIni.push(
        path.join(places.publicDocs, 'OnlineFix', appId, 'Stats', 'Achievements.ini'),
        path.join(places.publicDocs, 'OnlineFix', appId, 'Achievements.ini'),
        path.join(places.publicDocs, 'Steam', 'RUNE', appId, 'achievements.ini'),
        path.join(places.publicDocs, 'Steam', 'CODEX', appId, 'achievements.ini')
      );
      sharedJson.push(
        path.join(places.publicDocs, 'EMPRESS', appId, 'remote', 'settings', 'achievements.json')
      );
    }
    for (const f of sharedJson) {
      if (isFileSync(f) && looksLikeJsonUnlocks(readSmallTextSync(f))) {
        return { found: true, format: 'json', appId, stateFile: f, steamSettingsDir, schemaFile };
      }
    }
    for (const f of sharedIni) {
      if (isFileSync(f) && looksLikeIniUnlocks(readSmallTextSync(f))) {
        return { found: true, format: 'ini', appId, stateFile: f, steamSettingsDir, schemaFile };
      }
    }
  }

  // 4. Schema ou marcadores existem, mesmo que nenhuma conquista tenha sido salva ainda (tudo bloqueado)
  if (schemaFile || (appId && (scan.sawGseMarkers || scan.sawEmuIni))) {
    const predictedState = appId && places && places.appData && scan.sawGseMarkers
      ? path.join(places.appData, 'GSE Saves', appId, 'achievements.json')
      : (appId && places && places.publicDocs && scan.sawEmuIni
        ? path.join(places.publicDocs, 'OnlineFix', appId, 'Stats', 'Achievements.ini')
        : '');
    return {
      found: true,
      format: scan.sawEmuIni && !scan.sawGseMarkers ? 'ini' : 'json',
      appId,
      stateFile: predictedState,
      steamSettingsDir,
      schemaFile
    };
  }

  return empty;
}

async function readLocalUnlocks(found) {
  if (!found || !found.stateFile) return [];
  let text = '';
  try {
    const st = await fsp.stat(found.stateFile);
    if (!st.isFile() || st.size > MAX_FILE_BYTES) return [];
    text = stripBom(await fsp.readFile(found.stateFile, 'utf8'));
  } catch {
    return [];
  }
  if (!text) return [];
  return found.format === 'ini' ? parseIniUnlocks(text) : parseJsonUnlocks(text);
}

function readLocalSchema(found, lang = 'pt') {
  if (!found || !found.schemaFile) return [];
  const text = readSmallTextSync(found.schemaFile);
  if (!text) return [];
  return parseLocalSchema(text, found.steamSettingsDir, lang);
}

/**
 * Sobrepõe os desbloqueios lidos do disco ao schema (local ou da Steam).
 * Conquistas desbloqueadas que não estavam no schema ainda entram com nome legível.
 */
function mergeLocalAchievements(schema, unlocks) {
  const list = Array.isArray(schema) ? schema.map(a => ({ ...a })) : [];
  const byId = new Map(list.map(a => [String(a.id).toLowerCase(), a]));
  for (const u of (Array.isArray(unlocks) ? unlocks : [])) {
    if (!u || !u.id) continue;
    const key = String(u.id).toLowerCase();
    const cur = byId.get(key);
    if (cur) {
      if (u.unlocked) {
        cur.unlocked = true;
        cur.unlockedAt = u.unlockedAt || cur.unlockedAt || null;
      }
    } else {
      const created = {
        id: String(u.id),
        name: readableId(u.id),
        description: '',
        hidden: false,
        unlocked: !!u.unlocked,
        unlockedAt: u.unlocked ? (u.unlockedAt || null) : null,
        icon: ''
      };
      list.push(created);
      byId.set(key, created);
    }
  }
  return list;
}

module.exports = {
  systemPlaces,
  readableId,
  parseJsonUnlocks,
  parseIniUnlocks,
  parseLocalSchema,
  findLocalAchievements,
  readLocalUnlocks,
  readLocalSchema,
  mergeLocalAchievements
};
