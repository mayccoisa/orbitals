'use strict';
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
    description: 'Velocidade máxima em circuitos, ralis, ruas noturnas e karts.',
    cardBg: 'linear-gradient(155deg, #0f766e 0%, #0f172a 60%, #0d0e11 100%)',
    presetArt: 'fork/collections/presets/racing.jpg',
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
    description: 'A franquia clássica de survival horror: mansões, Raccoon City e pesadelos biológicos.',
    cardBg: 'linear-gradient(155deg, #7f1d1d 0%, #271217 58%, #0d0e11 100%)',
    presetArt: 'fork/collections/presets/resident-evil.jpg',
    matchGenres: Object.freeze([]),
    matchTitle: Object.freeze(['resident evil', 'biohazard'])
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
          collections: cols
        };
      } else {
        stateCache = { version: 1, seededPresets: false, collections: [] };
      }
    }

    let changed = false;
    const hasGames = iterUniqueGames(shelves).length > 0;

    if (!stateCache.seededPresets) {
      const existingIds = new Set(stateCache.collections.map(c => c.id));
      const now = Date.now();
      for (const preset of COLLECTION_PRESETS) {
        if (existingIds.has(preset.key)) continue;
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
            title: 'Escolher capa da coleção (proporção recomendada 1:1)',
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
    }
  };
}

module.exports = {
  COLLECTION_PRESETS,
  KIND_LABELS,
  suggestGamesForPreset,
  createCollectionsManager
};
