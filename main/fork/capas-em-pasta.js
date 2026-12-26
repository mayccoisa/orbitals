'use strict';
// [FORK] As capas dos jogos de PC durante a montagem da Biblioteca. O upstream pergunta ao disco, jogo a jogo e na thread
// principal, se existe cada capa possível (cinco perguntas por jogo): com 500 jogos a tela, o controle e o som paravam
// por 150 a 500 ms a cada varredura, e ela se repete a cada poucos minutos (26/12/2026). Aqui as duas pastas são lidas
// de uma vez, sem parar nada, e a resposta de cada jogo sai da memória. Vale para uma montagem só.
const fs = require('fs');
const path = require('path');

/** Os arquivos da pasta (em minúsculas); pasta que ainda não existe é vazia. */
async function names(dir) {
  try { return new Set((await fs.promises.readdir(dir, { withFileTypes: true })).filter(e => !e.isDirectory()).map(e => e.name.toLowerCase())); }
  catch (e) { if (e.code === 'ENOENT') return new Set(); throw e; }
}

/** { cover(id), local(appid) }, com as mesmas respostas de pccovers.cover e steamart.local. */
async function coverIndex({ dataDir, pccovers, steamart, log = () => {} }) {
  const chosen = path.join(dataDir, 'pc-covers'), steam = path.join(dataDir, 'steam-art');
  let mine, theirs;
  try { [mine, theirs] = await Promise.all([names(chosen), names(steam)]); }
  catch (e) { log('[fork:capas] pasta não lida, conferindo uma a uma:', e.message); return { cover: pccovers.cover, local: steamart.local }; }
  const has = (set, dir, name) => (set.has(name.toLowerCase()) ? path.join(dir, name) : null);
  return {
    cover: id => { const b = pccovers.safeId(id); for (const e of ['jpg', 'png', 'webp']) { const f = has(mine, chosen, b + '.' + e); if (f) return f; } return null; },
    local: appid => ({ front: has(theirs, steam, appid + '_cover.jpg'), hero: has(theirs, steam, appid + '_hero.jpg') })
  };
}

module.exports = { coverIndex };
