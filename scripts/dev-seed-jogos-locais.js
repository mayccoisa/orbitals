'use strict';
// [FORK] Semente do ambiente de teste de Jogos Locais (dev-jogos-locais.bat, docs/JOGOS-LOCAIS-SAUDE-PLAN.md).
// Monta duas pastas monitoradas com jogos falsos (arquivos .exe de bytes, não abrem) e uma biblioteca já importada,
// e depois "bagunça" o disco para o roteiro do dono ver cada caso logo ao abrir:
//   Hades II        continua no lugar (jogo normal)
//   Hollow Knight   pasta renomeada para "Hollow Knight GOTY" (busca acha pelo .exe, "certo")
//   Celeste         movido para a segunda pasta monitorada (busca acha, "certo")
//   Cuphead         apagado (não acha: Apontar o .exe ou Marcar como desinstalado)
//   Ori             marcado como desinstalado (card acinzentado)
//   Dead Cells      apareceu na pasta e ainda não foi importado (jogo novo)
// Nada aqui toca o data\ real nem as pastas reais de jogos.
// Uso: node scripts/dev-seed-jogos-locais.js <pasta de dados do ambiente>
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dataDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || /[\\/]data$/i.test(dataDir)) {
  console.error('dev-seed-jogos-locais: informe a pasta do ambiente de teste (nunca o data\\ real):', dataDir);
  process.exit(1);
}

const root = path.join(dataDir, 'semente-jogos-locais');
const pastaA = path.join(root, 'HD D', 'Jogos');
const pastaB = path.join(root, 'HD F', 'Jogos 2');

// mesmo id que o app gera (local-library.js makeGameId)
const norm = p => path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
const makeId = dir => 'local-' + crypto.createHash('sha1').update(norm(dir)).digest('hex').slice(0, 12);

function exe(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.alloc(bytes, 7));
  return bytes;
}

fs.rmSync(root, { recursive: true, force: true });

const GAMES = [
  { title: 'Hades II', rel: path.join('Hades II', 'Ship', 'Hades2.exe'), dir: 'Hades II', bytes: 4096 },
  { title: 'Hollow Knight', rel: path.join('Hollow Knight', 'hollow_knight.exe'), dir: 'Hollow Knight', bytes: 3072 },
  { title: 'Celeste', rel: path.join('Celeste', 'Celeste.exe'), dir: 'Celeste', bytes: 2048 },
  { title: 'Cuphead', rel: path.join('Cuphead', 'Cuphead.exe'), dir: 'Cuphead', bytes: 1024 },
  { title: 'Ori and the Blind Forest', rel: path.join('Ori', 'ori.exe'), dir: 'Ori', bytes: 1536 }
];

const now = Date.now();
const games = GAMES.map((g, i) => {
  const exePath = path.join(pastaA, g.rel);
  const installDir = path.join(pastaA, g.dir);
  const size = exe(exePath, g.bytes);
  return { id: makeId(installDir), title: g.title, exePath, installDir, monitoredParent: pastaA, driveTag: '', exeSize: size, addedAt: now - (i + 1) * 86400000 };
});
// lixo que a busca não pode escolher
exe(path.join(pastaA, 'Hollow Knight', 'UnityCrashHandler64.exe'), 512);
exe(path.join(pastaA, 'Hollow Knight', 'unins000.exe'), 256);
fs.mkdirSync(pastaB, { recursive: true });

// a bagunça
fs.renameSync(path.join(pastaA, 'Hollow Knight'), path.join(pastaA, 'Hollow Knight GOTY'));
fs.renameSync(path.join(pastaA, 'Celeste'), path.join(pastaB, 'Celeste'));
fs.rmSync(path.join(pastaA, 'Cuphead'), { recursive: true, force: true });
fs.rmSync(path.join(pastaA, 'Ori'), { recursive: true, force: true });
const ori = games.find(g => g.title.startsWith('Ori'));
ori.uninstalled = true;
ori.uninstalledAt = now;
exe(path.join(pastaA, 'Dead Cells', 'deadcells.exe'), 2560);

const fmt = d => d.toLocaleString('pt-BR');
const library = {
  pastas: [pastaA, pastaB],
  tagDriveAsFeature: false,
  games,
  historicoImportacoes: games.map(g => ({ dataImportacao: fmt(new Date(g.addedAt)), nomeJogo: g.title, origem: g.installDir, pastaMonitoradaPai: pastaA }))
};
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, 'local-library.json'), JSON.stringify(library, null, 2));
console.log('dev-seed-jogos-locais: %d jogos, pastas em %s', games.length, root);
