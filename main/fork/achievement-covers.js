'use strict';
// [FORK] Reuses Orbitals' own cover bank, library art cascade and Steam librarycache (async I/O only).
const fs = require('fs/promises');
const path = require('path');
const { safeId } = require('../pccovers');

const STEAM_COVER_NAMES = [
  'library_600x900_2x.jpg',
  'library_600x900.jpg',
  'library_capsule_2x.jpg',
  'library_capsule.jpg'
];

function libraryArtOf(g) {
  if (!g) return '';
  const a = g.art || {};
  const inf = g.info || {};
  return a.front || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || a.icon || '';
}

async function isFileAsync(file) {
  try { return (await fs.stat(file)).isFile(); }
  catch { return false; }
}

async function findSteamCacheCover(steamPath, appid, log) {
  if (!steamPath || !appid || !/^\d+$/.test(String(appid))) return '';
  const cache = path.join(steamPath, 'appcache', 'librarycache');
  for (const name of STEAM_COVER_NAMES) {
    const direct = path.join(cache, `${appid}_${name}`);
    if (await isFileAsync(direct)) return direct;
  }
  const appDir = path.join(cache, String(appid));
  const wanted = new Set(STEAM_COVER_NAMES);
  const stack = [[appDir, 0]];
  let best = '';
  let bestRank = Infinity;
  while (stack.length) {
    const [dir, depth] = stack.pop();
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); }
    catch (error) {
      if (error && error.code !== 'ENOENT') log('[fork:achievement-covers] Steam cache:', error.message);
      continue;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isFile()) {
        const lower = ent.name.toLowerCase();
        if (wanted.has(lower)) {
          const rank = STEAM_COVER_NAMES.indexOf(lower);
          if (rank >= 0 && rank < bestRank) {
            bestRank = rank;
            best = full;
            if (rank === 0) return best;
          }
        }
      } else if (ent.isDirectory() && depth < 2) {
        stack.push([full, depth + 1]);
      }
    }
  }
  return best;
}

function createCoverResolver({ dataDir, getSteamPath = () => '', fileUrl, getCoverOptions, log = () => {}, onChanged = () => {} }) {
  const fetched = new Map();
  const steamCacheMemo = new Map();
  const queue = [];
  let running = 0;
  let notifyTimer = null;

  async function drain() {
    if (running >= 2 || !queue.length) return;
    const { game, id } = queue.shift();
    running++;
    try {
      const options = await getCoverOptions({ id, appid: game.provider === 'Steam' ? game.providerGameId : undefined, title: game.title });
      const choice = options && options.list && options.list.find(item => item.thumb);
      fetched.set(game.key, { url: choice ? choice.thumb : '', until: Date.now() + 300000 });
      if (choice) {
        clearTimeout(notifyTimer);
        notifyTimer = setTimeout(onChanged, 500);
        if (notifyTimer.unref) notifyTimer.unref();
      }
    } catch (error) {
      fetched.set(game.key, { url: '', until: Date.now() + 60000 });
      log('[fork:achievement-covers]', error.message);
    } finally {
      running--;
      drain();
    }
  }

  async function resolve(game, libraryGame) {
    const libArt = libraryArtOf(libraryGame);
    if (libArt) return libArt;

    const id = (libraryGame && libraryGame.id) || `${String(game.provider || '').toLowerCase()}-${game.providerGameId}`;
    const ids = [...new Set([id, `pc:${id}`])];
    const candidates = ids.flatMap(value => ['jpg', 'png', 'webp'].map(ext => path.join(dataDir, 'pc-covers', `${safeId(value)}.${ext}`)));
    if (game.provider === 'Steam' && /^\d+$/.test(String(game.providerGameId || ''))) {
      candidates.push(path.join(dataDir, 'steam-art', `${game.providerGameId}_cover.jpg`));
    }
    for (const file of candidates) {
      try {
        if ((await fs.stat(file)).isFile()) return fileUrl(file);
      } catch (error) {
        if (error.code !== 'ENOENT') log('[fork:achievement-covers] Cover:', error.message);
      }
    }

    if (game.provider === 'Steam' && /^\d+$/.test(String(game.providerGameId || ''))) {
      const steamRoot = typeof getSteamPath === 'function' ? (getSteamPath() || '') : '';
      if (steamRoot) {
        const memoKey = `${steamRoot}|${game.providerGameId}`;
        const memo = steamCacheMemo.get(memoKey);
        if (memo && memo.until > Date.now()) {
          if (memo.url) return memo.url;
        } else {
          const found = await findSteamCacheCover(steamRoot, game.providerGameId, log);
          const url = found ? fileUrl(found) : '';
          steamCacheMemo.set(memoKey, { url, until: Date.now() + (url ? 300000 : 60000) });
          if (url) return url;
        }
      }
    }

    const known = fetched.get(game.key);
    if (known && known.until > Date.now()) return known.url;
    if (getCoverOptions && game.provider === 'Steam' && /^\d+$/.test(String(game.providerGameId || '')) && (!known || known.until <= Date.now())) {
      fetched.set(game.key, { url: '', until: Infinity });
      queue.push({ game, id });
      drain();
    }
    return '';
  }

  return { resolve };
}

module.exports = { createCoverResolver, libraryArtOf, findSteamCacheCover };
