'use strict';
// [FORK] Semente do ambiente de teste (dev-tema.bat). Grava no dev-data\ uma biblioteca fictícia que o app lê
// pelo caminho normal: pastas de jogos com arquivos vazios por plataforma (o scanner lista pelo nome),
// histórico de partidas (history.json e activity-sessions.json) e favoritos no config. Nada aqui toca o data\ real.
// Uso: node scripts/dev-seed.js <pasta dev-data>     (refazer: apague dev-data\ ou rode dev-tema.bat limpar)
const fs = require('fs');
const path = require('path');
const { seedAssets } = require('./dev-seed-assets');

const dataDir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dev-data'));
if (/[\\/]data$/i.test(dataDir)) { console.error('dev-seed: recuso gravar no data\\ real:', dataDir); process.exit(1); }
const romsRoot = path.join(dataDir, 'semente-jogos');

// Títulos inventados, com plataforma e extensão que o scanner reconhece.
const GAMES = {
  ps2: { ext: 'iso', titles: ['Lâmina do Horizonte', 'Corrida Neon 2', 'Guardiões de Areia', 'Cidade Submersa', 'Ecos do Vale', 'Torneio Celeste', 'Pirata de Vidro', 'Nevasca Final'] },
  psp: { ext: 'iso', titles: ['Pequenos Golems', 'Arena Portátil', 'Contos da Vila Alta', 'Rally Miniatura', 'Sombra Breve'] },
  sw: { ext: 'nsp', titles: ['Jardim das Órbitas', 'Raposa Cartógrafa', 'Fábrica de Nuvens', 'Ilha dos Relógios', 'Duelo de Pincéis', 'Monte Cristal Deluxe', 'Correio Galáctico'] },
  n3ds: { ext: '3ds', titles: ['Aventura de Bolso', 'Pescador Lunar', 'Labirinto 3D Ponto', 'Feira dos Monstrinhos'] }
};

// Partidas: [índice na lista achatada, dias atrás da última sessão, horas no total, sessões]
const PLAYS = [
  [0, 0, 41.5, 22], [8, 1, 12.2, 9], [13, 2, 63.0, 40], [3, 3, 5.4, 4], [9, 4, 18.9, 11],
  [15, 6, 2.1, 2], [20, 8, 30.0, 17], [5, 11, 9.7, 6], [17, 15, 1.2, 1], [1, 20, 22.4, 14],
  [11, 27, 7.5, 5], [22, 40, 3.3, 3]
];
const FAVORITES = [13, 0, 20];

function readJson(f, fallback) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } }
function writeJson(f, v) { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2)); fs.renameSync(f + '.tmp', f); }

fs.mkdirSync(romsRoot, { recursive: true });
const cfgFile = path.join(dataDir, 'config.json');
const cfg = readJson(cfgFile, {});
cfg.setupDone = true;
cfg.systems = cfg.systems || {};
const all = [];
for (const [sys, { ext, titles }] of Object.entries(GAMES)) {
  const dir = path.join(romsRoot, sys);
  fs.mkdirSync(dir, { recursive: true });
  for (const t of titles) {
    const f = path.join(dir, `${t}.${ext}`);
    if (!fs.existsSync(f)) fs.writeFileSync(f, '');
    all.push({ id: `${sys}:${f}`, sys, title: t });
  }
  const sc = cfg.systems[sys] = cfg.systems[sys] || {};
  sc.enabled = true;
  sc.romDirs = [dir];
}

const now = Date.now();
const DAY = 86400000;
const history = {};
const sessions = [];
for (const [idx, daysAgo, hours, count] of PLAYS) {
  const g = all[idx];
  if (!g) continue;
  const totalSec = Math.round(hours * 3600);
  const per = Math.max(60, Math.round(totalSec / count));
  const s = [];
  // sessões espalhadas para trás a partir da última, de 1 a 3 dias entre elas, às 20h
  let day = daysAgo;
  for (let i = 0; i < count; i++) {
    const start = new Date(now - day * DAY); start.setHours(20 - (i % 3), 15 * (i % 4), 0, 0);
    const startMs = Math.min(start.getTime(), now - per * 1000 - 60000);
    s.unshift([Math.round(startMs / 1000), per]);
    sessions.push({ id: g.id, systemId: g.sys, title: g.title, startedAt: startMs, endedAt: startMs + per * 1000, durationSec: per, source: 'dev-seed' });
    day += 1 + (i % 3);
  }
  const lastStart = s[s.length - 1][0] * 1000;
  history[g.id] = { count, ms: totalSec * 1000, last: lastStart + per * 1000, first: s[0][0] * 1000, long: per * 1000, s };
}
sessions.sort((a, b) => a.startedAt - b.startedAt);

cfg.ui = Object.assign({}, cfg.ui, {
  forkTheme: 'console',
  startModeFromDesktop: 'console', // a semente abre no Console (a régua mede o tema Console)
  startFullscreen: false,
  // jogos fictícios nunca acham capa nem manual na rede: a busca automática só deixaria o painel de progresso na tela
  autoCovers: false,
  autoManuals: false,
  previews: 'details',
  previewSound: false,
  favorites: FAVORITES.map(i => all[i] && all[i].id).filter(Boolean)
});
writeJson(cfgFile, cfg);
// a test copy of the app never looks for updates: on 30/11/2026 one found v1.13.0 and installed it over the
// worktree it ran from (the updater swaps the app's own files, not the data folder)
writeJson(path.join(dataDir, 'updater-config.json'), { checkOnStartup: false });
writeJson(path.join(dataDir, 'history.json'), history);
writeJson(path.join(dataDir, 'activity-sessions.json'), { version: 1, sessions });
const assets = seedAssets(dataDir, all, now, writeJson);
console.log(`dev-seed: conquistas de ${all.length} jogos, ${assets.captures} capturas e ${assets.saves} saves fictícios`);
// a biblioteca é recalculada a partir das pastas na próxima abertura
try { fs.unlinkSync(path.join(dataDir, 'library-cache.json')); } catch { /* não existia */ }
console.log(`dev-seed: ${all.length} jogos em ${Object.keys(GAMES).length} plataformas, ${Object.keys(history).length} jogados, ${sessions.length} sessões, ${cfg.ui.favorites.length} favoritos em ${dataDir}`);
