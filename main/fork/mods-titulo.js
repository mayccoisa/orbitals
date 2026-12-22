'use strict';
// Nome do jogo para os mods na nuvem. A tela abre com a biblioteca guardada e a varredura do main é adiada de propósito
// no boot: enquanto ela não termina, o nome vem do mesmo arquivo guardado, em vez de a página do jogo ficar esperando.
const fsp = require('fs').promises;

const plain = id => String(id || '').trim().replace(/^pc:/i, '');

function titleIn(shelves, id) {
  for (const shelf of Array.isArray(shelves) ? shelves : []) {
    for (const g of (shelf && shelf.games) || []) if (g && plain(g.id) === id) return String(g.title || g.name || '');
  }
  return '';
}

function createGameTitle({ getShelves, cacheFile, log = () => {}, tries = 60, everyMs = 250 }) {
  return async function gameTitle(gameId) {
    const id = plain(gameId);
    if (!id) return '';
    if (!getShelves().length) {
      try {
        const title = titleIn(JSON.parse(await fsp.readFile(cacheFile, 'utf8')), id);
        if (title) return title;
      } catch (e) { if (e.code !== 'ENOENT') log('[fork:mods-titulo] biblioteca guardada:', e.message); }
      for (let i = 0; i < tries && !getShelves().length; i++) await new Promise(r => setTimeout(r, everyMs));
    }
    return titleIn(getShelves(), id);
  };
}

module.exports = { createGameTitle };
