'use strict';
// [FORK] Reuses Orbitals' own cover bank and its existing downloader.
const fs = require('fs/promises');
const path = require('path');
const { safeId } = require('../pccovers');

function createCoverResolver({ dataDir, fileUrl, getCoverOptions, log = () => {}, onChanged = () => {} }) {
  const fetched = new Map(), queue = [];
  let running = 0, notifyTimer = null;
  async function drain() {
    if (running >= 2 || !queue.length) return;
    const { game, id } = queue.shift(); running++;
    try {
      const options = await getCoverOptions({ id, appid: game.provider === 'Steam' ? game.providerGameId : undefined, title: game.title });
      const choice = options && options.list && options.list.find(item => item.thumb);
      fetched.set(game.key, { url: choice ? choice.thumb : '', until: Date.now() + 300000 });
      if (choice) { clearTimeout(notifyTimer); notifyTimer = setTimeout(onChanged, 500); if (notifyTimer.unref) notifyTimer.unref(); }
    } catch (error) { fetched.set(game.key, { url: '', until: Date.now() + 60000 }); log('[fork:achievement-covers]', error.message); }
    finally { running--; drain(); }
  }
  async function resolve(game, libraryGame) {
    if (libraryGame && libraryGame.art && libraryGame.art.front) return libraryGame.art.front;
    const id = libraryGame && libraryGame.id || `${game.provider.toLowerCase()}-${game.providerGameId}`;
    const ids = [...new Set([id, `pc:${id}`])];
    const candidates = ids.flatMap(value => ['jpg', 'png', 'webp'].map(ext => path.join(dataDir, 'pc-covers', `${safeId(value)}.${ext}`)));
    if (game.provider === 'Steam' && /^\d+$/.test(game.providerGameId)) candidates.push(path.join(dataDir, 'steam-art', `${game.providerGameId}_cover.jpg`));
    for (const file of candidates) {
      try { if ((await fs.stat(file)).isFile()) return fileUrl(file); }
      catch (error) { if (error.code !== 'ENOENT') log('[fork:achievement-covers] Cover:', error.message); }
    }
    const known = fetched.get(game.key);
    if (known && known.until > Date.now()) return known.url;
    if (getCoverOptions && game.provider === 'Steam' && /^\d+$/.test(game.providerGameId) && (!known || known.until <= Date.now())) { fetched.set(game.key, { url: '', until: Infinity }); queue.push({ game, id }); drain(); }
    return '';
  }
  return { resolve };
}
module.exports = { createCoverResolver };
