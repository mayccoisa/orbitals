'use strict';
// [FORK] Coleções fictícias do dev-colecoes.bat: as quatro prontas da vitrine e franquias inventadas, com os jogos da
// semente. Roda depois do dev-seed.js. Uso: node scripts/dev-seed-colecoes.js <pasta de dados de teste>
const fs = require('fs');
const path = require('path');

const dataDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || /[\\/]data$/i.test(dataDir)) { console.error('dev-seed-colecoes: diga a pasta de teste; o data\\ real é recusado'); process.exit(1); }
const cfg = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8'));
const ids = [];
for (const [sys, sc] of Object.entries(cfg.systems || {})) {
  for (const dir of sc.romDirs || []) {
    if (!dir.startsWith(dataDir)) continue; // só os jogos fictícios
    for (const f of fs.readdirSync(dir)) ids.push(`${sys}:${path.join(dir, f)}`);
  }
}
const COLS = [
  ['fighting', 'Jogos de luta', 'fighting', 'Combates arcade, torneios 2D e arenas 3D mano a mano.', 9],
  ['rpg', 'RPGs', 'rpg', 'Mundos vastos, narrativas densas e combates táticos.', 14],
  ['racing', 'Corridas', 'racing', 'Velocidade máxima em circuitos, ralis, ruas noturnas e karts.', 7],
  ['terror', 'Terror', 'horror', 'Mistérios sombrios e sobrevivência no limite.', 6],
  ['guardioes', 'Guardiões de Areia', '', 'A saga completa do deserto.', 5],
  ['orbitas', 'Crônicas das Órbitas Distantes', '', '', 3]
];
const now = Date.now();
const collections = COLS.map(([id, name, presetKey, description, n], i) => ({
  id, name, presetKey, description, kind: presetKey ? 'genre' : 'franchise', cardBg: '', coverFit: 'cover', customFile: '',
  gameIds: Array.from({ length: Math.min(n, ids.length) }, (_, k) => ids[(i * 5 + k * 3) % ids.length]).filter((x, k, a) => a.indexOf(x) === k),
  pendingAutoMatch: false, createdAt: now, updatedAt: now
}));
fs.writeFileSync(path.join(dataDir, 'collections.json'), JSON.stringify({ version: 1, seededPresets: true, dismissedSuggestions: [], collections }, null, 2));
console.log(`dev-seed-colecoes: ${collections.length} coleções com jogos de ${ids.length}`);
