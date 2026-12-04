'use strict';
// [FORK] Semente do ambiente de teste dos ajustes do Console (dev-console-ajustes.bat, docs/CONSOLE-AJUSTES-PLAN.md).
// Roda depois do dev-seed.js na mesma pasta: cria Jogos Locais fictícios (alguns sem capa, um com capa quebrada) e um
// cache de notícias com uma em russo (PlayGround.ru, deve sumir) e uma de site com link real (leitura da matéria).
// Nada aqui toca o data\ real. Uso: node scripts/dev-seed-console-ajustes.js <pasta de dados de teste>
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dataDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || /[\/\\]data$/i.test(dataDir)) { console.error('dev-seed-console-ajustes: pasta de teste inválida:', dataDir); process.exit(1); }
function writeJson(f, v) { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2)); fs.renameSync(f + '.tmp', f); }

writeJson(path.join(dataDir, 'updater-config.json'), { checkOnStartup: false });

// mesmo id do local-library.js (makeGameId)
const idOf = dir => 'local-' + crypto.createHash('sha1').update(path.resolve(dir).replace(/[\\/]+$/, '').toLowerCase()).digest('hex').slice(0, 12);
const root = path.join(dataDir, 'jogos-locais');
const TITLES = ['Hollow Knight', 'Celeste', 'Hades', 'Stardew Valley', 'Dead Cells', 'Terraria'];
const now = Date.now();
const games = TITLES.map((title, i) => {
  const dir = path.join(root, title);
  fs.mkdirSync(dir, { recursive: true });
  const exe = path.join(dir, title.replace(/\s+/g, '') + '.exe');
  if (!fs.existsSync(exe)) fs.writeFileSync(exe, '');
  return { id: idOf(dir), title, exePath: exe, installDir: dir, monitoredParent: root, driveTag: '', addedAt: now - i * 86400e3 };
});
writeJson(path.join(dataDir, 'local-library.json'), { pastas: [root], tagDriveAsFeature: false, games, historicoImportacoes: [] });
// capa quebrada no "Hades": arquivo .jpg que não é imagem
const covers = path.join(dataDir, 'pc-covers');
fs.mkdirSync(covers, { recursive: true });
const hades = games.find(g => g.title === 'Hades');
fs.writeFileSync(path.join(covers, hades.id.toLowerCase().replace(/[^a-z0-9._-]+/g, '-') + '.jpg'), 'isto nao e uma imagem');

const item = (id, source, lang, title, summary, url, h) => ({ id: `${id}:${url}`, kind: 'rss', source, lang, title, summary, body: summary, url, image: '', dateMs: now - h * 3600e3, gameTitle: '', appid: '' });
writeJson(path.join(dataDir, 'news-cache.json'), { fetchedAt: now, items: [
  item('playground', 'PlayGround.ru', 'ru', 'Новый патч для Hollow Knight: Silksong вышел на ПК', 'Разработчики выпустили обновление с исправлениями ошибок и улучшениями производительности для всех платформ.', 'https://www.playground.ru/hollow_knight_silksong/news/patch', 1),
  item('eurogamer', 'Eurogamer', 'en', 'Dispatch season 2 announced', 'AdHoc confirms a second season of its superhero workplace comedy, with Aaron Paul returning to the lead role.', 'https://www.eurogamer.net/dispatch-season-2-announced-aaron-paul-adhoc', 2),
  item('eurogamer', 'Eurogamer', 'en', 'Roadwarden gets a spiritual sequel', 'The studio behind the text-heavy fantasy RPG Roadwarden revealed its next project, a roadless fantasy adventure.', 'https://www.eurogamer.net/roadwarden-spiritual-sequel-roadless-fantasy-rpg', 3)
] });
console.log(`dev-seed-console-ajustes: ${games.length} Jogos Locais (Hades com capa quebrada) e 3 notícias (1 em russo)`);
