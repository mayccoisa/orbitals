'use strict';
const { t } = require('./i18n');
// [FORK] Coleções personalizadas da Biblioteca (por gênero, franquia ou livres) e capas customizadas.
// 100% assíncrono no I/O (fs/promises + util/fsx) e caminhos sempre validados com safe-path.isInside.

const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');

const fsx = require('./util/fsx');
const { isInside } = require('./util/safe-path');

const COVER_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
const MAX_COVER_BYTES = 25 * 1024 * 1024;
const KINDS = ['genre', 'franchise', 'custom'];
const FITS = ['cover', 'contain'];
const KIND_LABELS = {
  genre: 'Gênero',
  franchise: 'Franquia',
  custom: 'Personalizada'
};

const COLLECTION_PRESETS = Object.freeze([
  Object.freeze({
    key: 'fighting',
    name: 'Jogos de luta',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: true,
    description: 'Combates arcade, torneios 2D e arenas 3D mano a mano.',
    cardBg: 'linear-gradient(155deg, #7f1d1d 0%, #1c1917 65%, #0d0e11 100%)',
    presetArt: 'fork/collections/presets/fighting.jpg',
    matchGenres: Object.freeze(['fighting', 'luta', 'beat em up', 'brawler']),
    matchTitle: Object.freeze([
      'street fighter', 'tekken', 'mortal kombat', 'guilty gear', 'king of fighters',
      'kof ', 'soulcalibur', 'dead or alive', 'dragon ball fighterz', 'injustice',
      'blazblue', 'granblue fantasy versus', 'fatal fury', 'virtua fighter',
      'killer instinct', 'samurai shodown', 'marvel vs capcom', 'smash bros',
      'multiversus', 'sifu'
    ])
  }),
  Object.freeze({
    key: 'rpg',
    name: 'RPGs',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: true,
    description: 'Mundos vastos, progressão de personagem, narrativas densas e combates táticos.',
    cardBg: 'linear-gradient(155deg, #312e81 0%, #1e1b4b 60%, #0d0e11 100%)',
    presetArt: 'fork/collections/presets/rpg.jpg',
    matchGenres: Object.freeze(['rpg', 'role-playing', 'jrpg', 'action rpg', 'crpg']),
    matchTitle: Object.freeze([
      'final fantasy', 'persona', 'dragon quest', 'chrono', 'xenoblade',
      'elder scrolls', 'skyrim', 'oblivion', 'witcher', 'elden ring',
      'dark souls', 'bloodborne', 'baldur', 'divinity', 'mass effect',
      'dragon age', 'octopath', 'tales of', 'fire emblem', 'pokemon',
      'shin megami', 'metaphor', 'starfield', 'fallout', 'cyberpunk 2077',
      'diablo', 'path of exile', 'ni no kuni', 'kingdom hearts',
      'yakuza: like a dragon', 'like a dragon'
    ])
  }),
  Object.freeze({
    key: 'racing',
    name: 'Corridas',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: true,
    description: 'Velocidade máxima em circuitos, ralis, ruas noturnas e karts.',
    cardBg: 'linear-gradient(155deg, #0f766e 0%, #0f172a 60%, #0d0e11 100%)',
    presetArt: '',
    matchGenres: Object.freeze(['racing', 'corrida', 'driving', 'simulador de corrida', 'automobile']),
    matchTitle: Object.freeze([
      'forza', 'gran turismo', 'need for speed', 'mario kart', 'burnout',
      'dirt ', 'wrc', 'assetto corsa', 'project cars', 'grid ',
      'f1 20', 'f1 22', 'f1 23', 'f1 24', 'ridge racer', 'wipeout',
      'crash team racing', 'sonic racing', 'midnight club', 'test drive',
      'the crew', 'trackmania', 'hot wheels', 'out run', 'daytona'
    ])
  }),
  Object.freeze({
    key: 'resident-evil',
    name: 'Resident Evil',
    kind: 'franchise',
    kindLabel: 'Franquia',
    seed: true,
    description: 'A franquia clássica de survival horror: mansões, Raccoon City e pesadelos biológicos.',
    cardBg: 'linear-gradient(155deg, #7f1d1d 0%, #271217 58%, #0d0e11 100%)',
    presetArt: '',
    matchGenres: Object.freeze([]),
    matchTitle: Object.freeze(['resident evil', 'biohazard'])
  }),
  Object.freeze({
    key: 'action-adventure',
    name: 'Ação e Aventura',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: false,
    description: 'Jornadas cinematográficas, exploração de ruínas e combates épicos.',
    cardBg: 'linear-gradient(155deg, #92400e 0%, #1c1917 62%, #0d0e11 100%)',
    presetArt: 'fork/collections/presets/action-adventure.jpg',
    matchGenres: Object.freeze(['adventure', 'action-adventure', 'action adventure', 'aventura', 'acao e aventura', 'metroidvania']),
    matchTitle: Object.freeze([
      'zelda', 'uncharted', 'tomb raider', 'god of war', 'horizon',
      'ghost of tsushima', 'assassin', 'red dead', 'metal gear',
      'hollow knight', 'ori ', 'sekiro', 'last of us', 'devil may cry'
    ])
  }),
  Object.freeze({
    key: 'platformer',
    name: 'Plataforma',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: false,
    description: 'Saltos precisos, mundos criativos e clássicos 2D e 3D.',
    cardBg: 'linear-gradient(155deg, #1d4ed8 0%, #172554 62%, #0d0e11 100%)',
    presetArt: '',
    matchGenres: Object.freeze(['platform', 'platformer', 'plataforma']),
    matchTitle: Object.freeze([
      'mario', 'sonic', 'crash bandicoot', 'spyro', 'rayman',
      'celeste', 'donkey kong', 'kirby', 'mega man', 'megaman',
      'astro bot', 'ratchet', 'banjo'
    ])
  }),
  Object.freeze({
    key: 'horror',
    name: 'Terror',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: false,
    description: 'Atmosfera opressiva, mistérios sombrios e sobrevivência no limite.',
    cardBg: 'linear-gradient(155deg, #4c1d95 0%, #18181b 64%, #0d0e11 100%)',
    presetArt: '',
    matchGenres: Object.freeze(['horror', 'survival horror', 'terror', 'psychological horror']),
    matchTitle: Object.freeze([
      'resident evil', 'biohazard', 'silent hill', 'dead space', 'outlast',
      'amnesia', 'fatal frame', 'evil within', 'alan wake', 'signalis',
      'tormented souls', 'cronos'
    ])
  }),
  Object.freeze({
    key: 'shooter',
    name: 'Tiro e Ação Tática',
    kind: 'genre',
    kindLabel: 'Gênero',
    seed: false,
    description: 'Ação em primeira e terceira pessoa, tiroteios intensos e ficção militar.',
    cardBg: 'linear-gradient(155deg, #0e7490 0%, #0f172a 64%, #0d0e11 100%)',
    presetArt: '',
    matchGenres: Object.freeze(['shooter', 'fps', 'first-person shooter', 'third-person shooter', 'tiro', 'tps']),
    matchTitle: Object.freeze([
      'call of duty', 'halo', 'doom', 'counter-strike', 'half-life',
      'bioshock', 'borderlands', 'gears of war', 'titanfall', 'wolfenstein',
      'metro ', 'crysis', 'max payne', 'left 4 dead'
    ])
  })
]);

const PRESET_BY_KEY = new Map(COLLECTION_PRESETS.map(p => [p.key, p]));

function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function splitField(v) {
  if (Array.isArray(v)) return v.flatMap(splitField);
  if (typeof v !== 'string') return [];
  return v.split(/[;|,/]/).map(norm).filter(Boolean);
}

function cleanId(v, fallback = '') {
  const s = String(v == null ? '' : v)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 64);
  return s || fallback;
}

function slugFromName(name) {
  const base = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 42);
  return base || 'colecao';
}

function matchesTitlePattern(normTitle, rawPattern) {
  if (!normTitle || !rawPattern) return false;
  const strictWordEnd = /\s$/.test(rawPattern);
  const pat = norm(rawPattern);
  if (!pat) return false;
  if (strictWordEnd) return (` ${normTitle} `).includes(` ${pat} `);
  return (` ${normTitle}`).includes(` ${pat}`);
}

function iterUniqueGames(shelves) {
  const seen = new Set();
  const out = [];
  for (const sh of shelves || []) {
    if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll) continue;
    for (const g of sh.games || []) {
      if (!g || !g.id || g.kind === 'random' || seen.has(g.id)) continue;
      seen.add(g.id);
      out.push(g);
    }
  }
  return out;
}

function suggestGamesForPreset(presetKey, shelves) {
  const preset = PRESET_BY_KEY.get(String(presetKey || '').trim());
  if (!preset) return [];
  const normGenres = (preset.matchGenres || []).map(norm).filter(Boolean);
  const out = [];
  for (const g of iterUniqueGames(shelves)) {
    const nt = norm(g.title);
    const titleHit = (preset.matchTitle || []).some(p => matchesTitlePattern(nt, p));
    if (titleHit) {
      out.push(g.id);
      continue;
    }
    if (normGenres.length) {
      const inf = g.info || {};
      const gameGenres = [...splitField(inf.genres), ...splitField(inf.tags)];
      const genreHit = gameGenres.some(gg => normGenres.some(mg => gg === mg || (` ${gg} `).includes(` ${mg} `)));
      if (genreHit) out.push(g.id);
    }
  }
  return out;
}

const GENERIC_FRANCHISE_ROOTS = new Set([
  'the', 'game', 'games', 'super', 'ultra', 'mega', 'dark', 'star',
  'world', 'war', 'wars', 'age', 'new', 'pro', 'mini', 'best', 'real',
  'dead', 'last', 'lost', 'final', 'black', 'white', 'legend', 'chronicles'
]);
const SUGGESTION_GRADIENTS = [
  'linear-gradient(155deg, #7f1d1d 0%, #1c1917 62%, #0d0e11 100%)',
  'linear-gradient(155deg, #1d4ed8 0%, #172554 62%, #0d0e11 100%)',
  'linear-gradient(155deg, #0f766e 0%, #0f172a 62%, #0d0e11 100%)',
  'linear-gradient(155deg, #6d28d9 0%, #18181b 62%, #0d0e11 100%)',
  'linear-gradient(155deg, #92400e 0%, #1c1917 62%, #0d0e11 100%)',
  'linear-gradient(155deg, #be185d 0%, #1f1624 62%, #0d0e11 100%)'
];
const SUFFIX_STRIP_RE = /(?:\s+(?:definitive|deluxe|complete|ultimate|special|anniversary|collector'?s|game of the year|director'?s)\s+edition|\s+director'?s\s+cut|\s+(?:remake|remastered|reborn|goty|hd|collection|trilogy|anthology|edition|remix|dx)|\s+(?:part|vol\.?|volume|episode|chapter)\s*(?:\d+|[ivx]+)|\s+(?:\d{1,4}|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|xx))$/i;

function extractFranchiseRoot(title) {
  let s = String(title || '').trim();
  if (!s) return '';
  s = s.replace(/\s*[\[\(][^\]\)]*[\]\)]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const sub = s.match(/^(.{3,}?)(?:\s*:\s*|\s+[-\u2013\u2014]\s+).+$/);
  if (sub && sub[1]) s = sub[1].trim();
  s = s.replace(/[™®©]/g, '').trim();
  for (let i = 0; i < 4; i++) {
    const next = s.replace(SUFFIX_STRIP_RE, '').trim();
    if (next === s || next.length < 3) break;
    s = next;
  }
  s = s.replace(/[:\-\u2013\u2014]+$/, '').trim();
  const n = norm(s);
  if (n.length < 4 || GENERIC_FRANCHISE_ROOTS.has(n)) return '';
  return s;
}

function discoverSuggestedCollections(shelves, existingCollections = [], dismissedKeys = []) {
  const games = iterUniqueGames(shelves);
  if (!games.length) return [];

  const existingNames = new Set((existingCollections || []).map(c => norm(c && c.name)).filter(Boolean));
  const existingPresetKeys = new Set((existingCollections || []).map(c => c && c.presetKey).filter(Boolean));
  const dismissedSet = new Set((Array.isArray(dismissedKeys) ? dismissedKeys : []).map(x => String(x || '').trim()).filter(Boolean));
  const presetByNormName = new Map(COLLECTION_PRESETS.map(p => [norm(p.name), p]));

  const out = [];
  const addedNormNames = new Set();

  // 1. Franquias detectadas localmente pelo nome/prefixo comum (>= 2 jogos)
  const franchiseBuckets = new Map();
  for (const g of games) {
    const rootRaw = extractFranchiseRoot(g.title);
    if (!rootRaw) continue;
    const nRoot = norm(rootRaw);
    if (!nRoot) continue;
    let b = franchiseBuckets.get(nRoot);
    if (!b) {
      b = { nRoot, names: [], gameIds: [] };
      franchiseBuckets.set(nRoot, b);
    }
    b.names.push(rootRaw);
    b.gameIds.push(g.id);
  }

  for (const b of franchiseBuckets.values()) {
    if (b.gameIds.length < 2) continue;
    const preset = presetByNormName.get(b.nRoot) || null;
    if (preset && existingPresetKeys.has(preset.key)) continue;
    const name = preset ? preset.name : b.names.slice().sort((x, y) => x.length - y.length)[0];
    const nName = norm(name);
    if (!nName || existingNames.has(nName) || addedNormNames.has(nName)) continue;
    const key = preset ? `preset:${preset.key}` : `franchise:${slugFromName(nName)}`;
    if (dismissedSet.has(key)) continue;

    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
    addedNormNames.add(nName);
    out.push({
      key,
      name,
      kind: 'franchise',
      kindLabel: KIND_LABELS.franchise,
      description: preset ? preset.description : `${b.gameIds.length} jogos de ${name} detectados na sua biblioteca.`,
      presetKey: preset ? preset.key : '',
      cardBg: preset ? preset.cardBg : SUGGESTION_GRADIENTS[Math.abs(hash) % SUGGESTION_GRADIENTS.length],
      coverUrl: (preset && preset.presetArt) || '',
      coverFit: 'cover',
      gameIds: cleanGameIds(b.gameIds)
    });
  }

  // 2. Presets de gênero ainda não criados com >= 3 jogos na biblioteca
  for (const p of COLLECTION_PRESETS) {
    if (p.kind !== 'genre') continue;
    const nName = norm(p.name);
    const key = `preset:${p.key}`;
    if (existingPresetKeys.has(p.key) || existingNames.has(nName) || addedNormNames.has(nName) || dismissedSet.has(key)) continue;
    const ids = suggestGamesForPreset(p.key, shelves);
    if (ids.length < 3) continue;
    addedNormNames.add(nName);
    out.push({
      key,
      name: p.name,
      kind: p.kind,
      kindLabel: KIND_LABELS[p.kind] || KIND_LABELS.custom,
      description: p.description,
      presetKey: p.key,
      cardBg: p.cardBg,
      coverUrl: p.presetArt || '',
      coverFit: 'cover',
      gameIds: ids
    });
  }

  out.sort((a, b) => (b.gameIds.length - a.gameIds.length) || a.name.localeCompare(b.name));
  return out.slice(0, 12);
}

function cleanGameIds(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (out.length >= 5000) break;
    const id = String(raw == null ? '' : raw).trim().slice(0, 300);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function createCollectionsManager({ dataDir, fileUrl, openDialog, getWin, invalidateRoots, log } = {}) {
  const artDir = path.join(dataDir, 'collection-covers');
  const stateFile = path.join(dataDir, 'collections.json');
  const logf = (...args) => { try { if (log) log('[fork:collections]', ...args); } catch { /* logger indisponível */ } };
  const toFileUrl = filePath => {
    if (typeof fileUrl === 'function') return fileUrl(filePath);
    return 'bsfile://local/' + encodeURIComponent(filePath);
  };

  let stateCache = null;
  let ioQueue = Promise.resolve();
  const enqueue = fn => {
    const next = ioQueue.then(fn, fn);
    ioQueue = next.catch(() => {});
    return next;
  };

  async function resolveCustomUrl(fileName) {
    if (!fileName) return '';
    const safeName = path.basename(String(fileName));
    if (!safeName || safeName !== String(fileName)) return '';
    const full = path.join(artDir, safeName);
    if (!isInside(full, artDir)) return '';
    const st = await fsx.statOrNull(full);
    if (!st || !st.isFile()) return '';
    return `${toFileUrl(full)}?v=${Math.round(st.mtimeMs)}`;
  }

  async function removeCoverFile(fileName) {
    if (!fileName) return;
    const safeName = path.basename(String(fileName));
    if (!safeName || safeName !== String(fileName)) return;
    const full = path.join(artDir, safeName);
    if (!isInside(full, artDir)) return;
    try {
      await fsp.unlink(full);
    } catch (err) {
      if (!err || err.code !== 'ENOENT') logf('falha ao remover capa antiga:', err && err.message);
    }
  }

  function sanitizeStoredCollection(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const presetKey = PRESET_BY_KEY.has(r.presetKey) ? r.presetKey : '';
    const preset = PRESET_BY_KEY.get(presetKey) || null;
    const kind = KINDS.includes(r.kind) ? r.kind : (preset ? preset.kind : 'custom');
    const coverFit = FITS.includes(r.coverFit) ? r.coverFit : 'cover';
    const id = cleanId(r.id);
    if (!id) return null;
    const name = String(r.name || (preset && preset.name) || 'Coleção').trim().slice(0, 80) || 'Coleção';
    const description = String(r.description != null ? r.description : (preset ? preset.description : '')).trim().slice(0, 240);
    const customFile = r.customFile ? path.basename(String(r.customFile)) : '';
    const now = Date.now();
    return {
      id,
      name,
      kind,
      presetKey,
      description,
      cardBg: String(r.cardBg || (preset && preset.cardBg) || 'linear-gradient(155deg, #1f2937 0%, #111318 100%)').slice(0, 160),
      coverFit,
      customFile,
      gameIds: cleanGameIds(r.gameIds),
      pendingAutoMatch: !!r.pendingAutoMatch,
      createdAt: Number(r.createdAt) || now,
      updatedAt: Number(r.updatedAt) || now
    };
  }

  async function loadState(shelves) {
    if (!stateCache) {
      const disk = await fsx.readJson(stateFile, null);
      if (disk && typeof disk === 'object') {
        const cols = Array.isArray(disk.collections)
          ? disk.collections.map(sanitizeStoredCollection).filter(Boolean)
          : [];
        stateCache = {
          version: 1,
          seededPresets: !!disk.seededPresets,
          dismissedSuggestions: Array.isArray(disk.dismissedSuggestions)
            ? [...new Set(disk.dismissedSuggestions.map(x => String(x || '').trim().slice(0, 120)).filter(Boolean))]
            : [],
          collections: cols
        };
      } else {
        stateCache = { version: 1, seededPresets: false, dismissedSuggestions: [], collections: [] };
      }
    }

    let changed = false;
    const hasGames = iterUniqueGames(shelves).length > 0;

    if (!stateCache.seededPresets) {
      const existingIds = new Set(stateCache.collections.map(c => c.id));
      const now = Date.now();
      for (const preset of COLLECTION_PRESETS) {
        if (preset.seed === false || existingIds.has(preset.key)) continue;
        const suggested = hasGames ? suggestGamesForPreset(preset.key, shelves) : [];
        stateCache.collections.push({
          id: preset.key,
          name: preset.name,
          kind: preset.kind,
          presetKey: preset.key,
          description: preset.description,
          cardBg: preset.cardBg,
          coverFit: 'cover',
          customFile: '',
          gameIds: suggested,
          pendingAutoMatch: !hasGames,
          createdAt: now,
          updatedAt: now
        });
      }
      stateCache.seededPresets = true;
      changed = true;
    }

    if (hasGames) {
      for (const col of stateCache.collections) {
        if (col.pendingAutoMatch && col.presetKey) {
          if (!col.gameIds.length) {
            col.gameIds = suggestGamesForPreset(col.presetKey, shelves);
            col.updatedAt = Date.now();
          }
          col.pendingAutoMatch = false;
          changed = true;
        }
      }
    }

    if (changed) {
      await fsx.writeJsonAtomic(stateFile, stateCache, true);
    }
    return stateCache;
  }

  async function persist() {
    await fsx.writeJsonAtomic(stateFile, stateCache, true);
  }

  async function hydrateCollection(col) {
    const preset = PRESET_BY_KEY.get(col.presetKey) || null;
    const customUrl = await resolveCustomUrl(col.customFile);
    const hasCustomCover = !!customUrl;
    const presetUrl = preset ? preset.presetArt : '';
    return {
      id: col.id,
      name: col.name,
      kind: col.kind,
      kindLabel: KIND_LABELS[col.kind] || KIND_LABELS.custom,
      presetKey: col.presetKey,
      description: col.description,
      cardBg: col.cardBg || (preset && preset.cardBg) || 'linear-gradient(155deg, #1f2937 0%, #111318 100%)',
      coverFit: FITS.includes(col.coverFit) ? col.coverFit : 'cover',
      coverUrl: customUrl || presetUrl || '',
      hasCustomCover,
      presetUrl,
      gameIds: col.gameIds.slice(),
      createdAt: col.createdAt,
      updatedAt: col.updatedAt
    };
  }

  async function hydrateList(shelves) {
    const state = await loadState(shelves);
    const collections = await Promise.all(state.collections.map(hydrateCollection));
    return {
      collections,
      suggestions: discoverSuggestedCollections(shelves, collections, state.dismissedSuggestions),
      presets: COLLECTION_PRESETS,
      artDir
    };
  }

  function nextUniqueId(name, existingIds) {
    const base = slugFromName(name);
    if (!existingIds.has(base)) return base;
    for (let i = 2; i < 1000; i++) {
      const cand = `${base.slice(0, 56)}-${i}`;
      if (!existingIds.has(cand)) return cand;
    }
    return `${base.slice(0, 48)}-${crypto.randomBytes(3).toString('hex')}`;
  }

  return {
    artDir,
    COLLECTION_PRESETS,

    list({ shelves = [] } = {}) {
      return enqueue(() => hydrateList(shelves));
    },

    save(payload = {}, { shelves = [] } = {}) {
      return enqueue(async () => {
        const state = await loadState(shelves);
        const p = payload && typeof payload === 'object' ? payload : {};
        const reqId = cleanId(p.id);
        const existingIdx = reqId ? state.collections.findIndex(c => c.id === reqId) : -1;
        const existing = existingIdx >= 0 ? state.collections[existingIdx] : null;

        const presetKey = PRESET_BY_KEY.has(p.presetKey)
          ? p.presetKey
          : (existing && PRESET_BY_KEY.has(existing.presetKey) && p.presetKey === undefined ? existing.presetKey : '');
        const preset = PRESET_BY_KEY.get(presetKey) || null;

        const rawName = typeof p.name === 'string' ? p.name.trim().slice(0, 80) : '';
        const name = rawName || (existing && existing.name) || (preset && preset.name) || '';
        if (!name) throw new Error('Informe o nome da coleção.');

        const kind = KINDS.includes(p.kind) ? p.kind : (existing ? existing.kind : (preset ? preset.kind : 'custom'));
        const coverFit = FITS.includes(p.coverFit) ? p.coverFit : (existing ? existing.coverFit : 'cover');
        const description = typeof p.description === 'string'
          ? p.description.trim().slice(0, 240)
          : (existing ? existing.description : (preset ? preset.description : ''));
        const cardBg = typeof p.cardBg === 'string' && p.cardBg.trim()
          ? p.cardBg.trim().slice(0, 160)
          : ((preset && preset.cardBg) || (existing && existing.cardBg) || 'linear-gradient(155deg, #1f2937 0%, #111318 100%)');

        let gameIds;
        if (Array.isArray(p.gameIds)) {
          gameIds = cleanGameIds(p.gameIds);
        } else if (existing) {
          gameIds = existing.gameIds.slice();
        } else {
          gameIds = [];
        }
        if (p.autoMatch && presetKey && !Array.isArray(p.gameIds)) {
          const merged = new Set(gameIds);
          for (const gid of suggestGamesForPreset(presetKey, shelves)) merged.add(gid);
          gameIds = cleanGameIds([...merged]);
        }

        const existingIds = new Set(state.collections.map(c => c.id));
        const id = existing ? existing.id : (reqId && !existingIds.has(reqId) ? reqId : nextUniqueId(name, existingIds));

        let customFile = existing ? existing.customFile : '';
        if (typeof p.draftCoverFile === 'string' && p.draftCoverFile.trim()) {
          const safeDraft = path.basename(p.draftCoverFile.trim());
          const draftPath = path.join(artDir, safeDraft);
          if (safeDraft === p.draftCoverFile.trim() && isInside(draftPath, artDir)) {
            const st = await fsx.statOrNull(draftPath);
            if (st && st.isFile()) {
              if (customFile && customFile !== safeDraft) await removeCoverFile(customFile);
              customFile = safeDraft;
            }
          }
        }

        const now = Date.now();
        const record = {
          id,
          name,
          kind,
          presetKey,
          description,
          cardBg,
          coverFit,
          customFile,
          gameIds,
          pendingAutoMatch: false,
          createdAt: existing ? existing.createdAt : now,
          updatedAt: now
        };

        if (existingIdx >= 0) state.collections[existingIdx] = record;
        else state.collections.push(record);

        await persist();
        const data = await hydrateList(shelves);
        const saved = data.collections.find(c => c.id === id) || null;
        return { ok: true, collection: saved, ...data };
      });
    },

    remove({ id, shelves = [] } = {}) {
      return enqueue(async () => {
        const state = await loadState(shelves);
        const targetId = cleanId(id);
        const idx = state.collections.findIndex(c => c.id === targetId);
        if (idx < 0) return { ok: false, ...(await hydrateList(shelves)) };
        const [removed] = state.collections.splice(idx, 1);
        if (removed && removed.customFile) await removeCoverFile(removed.customFile);
        await persist();
        if (typeof invalidateRoots === 'function') invalidateRoots();
        return { ok: true, ...(await hydrateList(shelves)) };
      });
    },

    pickCover({ id, sourceFile, shelves = [] } = {}) {
      return enqueue(async () => {
        let picked = typeof sourceFile === 'string' ? sourceFile.trim() : '';
        if (!picked) {
          if (typeof openDialog !== 'function') throw new Error('Seletor de arquivos indisponível.');
          const win = typeof getWin === 'function' ? getWin() : null;
          const choice = await openDialog(win || undefined, {
            title: t('Escolher capa da coleção (proporção recomendada 1:1)'),
            properties: ['openFile'],
            filters: [{ name: 'Imagens', extensions: COVER_EXTS }]
          });
          if (!choice || choice.canceled || !choice.filePaths || !choice.filePaths[0]) {
            return { ok: false, canceled: true };
          }
          picked = choice.filePaths[0];
        }

        const ext = path.extname(picked).toLowerCase().replace(/^\./, '');
        if (!COVER_EXTS.includes(ext)) throw new Error('Formato não suportado. Use PNG, JPG, WEBP ou SVG.');

        const st = await fsx.statOrNull(picked);
        if (!st || !st.isFile()) throw new Error('Arquivo de imagem não encontrado.');
        if (st.size > MAX_COVER_BYTES) throw new Error('A imagem excede o limite de 25 MB.');

        await fsp.mkdir(artDir, { recursive: true });
        const cleanTargetId = cleanId(id, 'draft');
        const fileName = `${cleanTargetId}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
        const dest = path.join(artDir, fileName);
        if (!isInside(dest, artDir)) throw new Error('Destino de capa inválido.');

        await fsp.copyFile(picked, dest);
        if (typeof invalidateRoots === 'function') invalidateRoots();

        const coverUrl = await resolveCustomUrl(fileName);
        const state = await loadState(shelves);
        const existing = cleanId(id) ? state.collections.find(c => c.id === cleanId(id)) : null;
        if (existing) {
          if (existing.customFile && existing.customFile !== fileName) {
            await removeCoverFile(existing.customFile);
          }
          existing.customFile = fileName;
          existing.updatedAt = Date.now();
          await persist();
          const data = await hydrateList(shelves);
          return {
            ok: true,
            draftCoverFile: fileName,
            coverUrl,
            collection: data.collections.find(c => c.id === existing.id) || null,
            ...data
          };
        }

        return {
          ok: true,
          draftCoverFile: fileName,
          coverUrl
        };
      });
    },

    clearCover({ id, shelves = [] } = {}) {
      return enqueue(async () => {
        const state = await loadState(shelves);
        const targetId = cleanId(id);
        const existing = state.collections.find(c => c.id === targetId);
        if (!existing) return { ok: false, ...(await hydrateList(shelves)) };
        if (existing.customFile) {
          await removeCoverFile(existing.customFile);
          existing.customFile = '';
          existing.updatedAt = Date.now();
          await persist();
          if (typeof invalidateRoots === 'function') invalidateRoots();
        }
        const data = await hydrateList(shelves);
        return {
          ok: true,
          collection: data.collections.find(c => c.id === existing.id) || null,
          ...data
        };
      });
    },

    toggleGame({ id, gameId, shelves = [] } = {}) {
      return enqueue(async () => {
        const state = await loadState(shelves);
        const targetId = cleanId(id);
        const gid = String(gameId || '').trim().slice(0, 300);
        const existing = state.collections.find(c => c.id === targetId);
        if (!existing || !gid) return { ok: false, ...(await hydrateList(shelves)) };
        const idx = existing.gameIds.indexOf(gid);
        let added = false;
        if (idx >= 0) existing.gameIds.splice(idx, 1);
        else { existing.gameIds.push(gid); added = true; }
        existing.pendingAutoMatch = false;
        existing.updatedAt = Date.now();
        await persist();
        const data = await hydrateList(shelves);
        return {
          ok: true,
          added,
          collection: data.collections.find(c => c.id === existing.id) || null,
          ...data
        };
      });
    },

    dismissSuggestion({ key, shelves = [] } = {}) {
      return enqueue(async () => {
        const state = await loadState(shelves);
        const k = String(key || '').trim().slice(0, 120);
        if (!k) return { ok: false, ...(await hydrateList(shelves)) };
        if (!Array.isArray(state.dismissedSuggestions)) state.dismissedSuggestions = [];
        if (!state.dismissedSuggestions.includes(k)) {
          state.dismissedSuggestions.push(k);
          await persist();
        }
        return { ok: true, ...(await hydrateList(shelves)) };
      });
    }
  };
}

module.exports = {
  COLLECTION_PRESETS,
  KIND_LABELS,
  suggestGamesForPreset,
  extractFranchiseRoot,
  discoverSuggestedCollections,
  createCollectionsManager
};
