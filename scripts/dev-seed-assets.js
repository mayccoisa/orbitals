'use strict';
// [FORK] Recursos fictícios locais da semente. Não depende de rede nem de programas de imagem.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function png(width, height, seed) {
  const chunk = (type, data) => {
    const name = Buffer.from(type);
    const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([size, name, data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const pixels = Buffer.alloc((width * 3 + 1) * height);
  // Paisagem geométrica: céu, sol e duas camadas de montanhas, com paleta por jogo.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const px = x / width, py = y / height;
    const ridge = 0.63 + Math.sin(px * 13 + seed) * 0.10;
    const front = 0.83 + Math.cos(px * 19 + seed) * 0.07;
    const sun = Math.hypot(px - 0.72, py - 0.28) < 0.095;
    const color = sun ? [238, 214, 160] : py > front ? [18, 32, 43] : py > ridge ? [40 + seed % 35, 70, 85] : [36 + seed % 65, 62 + py * 55, 105 + seed % 60];
    const offset = y * (width * 3 + 1) + 1 + x * 3;
    for (let c = 0; c < 3; c++) pixels[offset + c] = Math.round(color[c]);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

function zipSave(content) {
  // ZIP sem compressão, válido para extrair e restaurar no ambiente fictício.
  const name = Buffer.from('progresso.json'), data = Buffer.from(content), crc = crc32(data);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
  local.writeUInt16LE(33, 12); // Data DOS válida: 1º de janeiro de 1980.
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
  central.writeUInt16LE(33, 14);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12); end.writeUInt32LE(local.length + name.length + data.length, 16);
  return Buffer.concat([local, name, data, central, name, end]);
}

// cópia de gameFolderKey (main/fork/mods.js): a pasta de staging de cada jogo
function modFolderKey(gameId) {
  const raw = String(gameId || '').trim();
  const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'game';
  return `${slug}-${require('crypto').createHash('sha1').update(raw).digest('hex').slice(0, 10)}`;
}
function seedAssets(dataDir, games, now, writeJson) {
  const DAY = 86400000;
  const { gameKey } = require('../main/gamekey');
  const infoDir = path.join(dataDir, 'igdb-info');
  fs.mkdirSync(infoDir, { recursive: true });
  const info = {};
  for (const [i, game] of games.entries()) {
    const file = game.id.slice(game.sys.length + 1);
    const videoDir = path.join(path.dirname(file), 'videos');
    fs.mkdirSync(videoDir, { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'fixtures', 'console-trailer.webm'), path.join(videoDir, path.parse(file).name + '.webm'));
    info[gameKey(game.sys, { file })] = { at: now, i: {
      overview: `Em ${game.title}, cada caminho revela uma nova possibilidade. Explore cenários que mudam com suas escolhas, encontre passagens escondidas e reúna as peças de um mundo cheio de pequenas histórias.\n\nAlterne entre desafios de habilidade e momentos de descoberta. Escolha seu ritmo, experimente novas rotas e volte aos lugares conhecidos para encontrar o que ficou para trás.`,
      genres: ['Aventura;Exploração;Quebra-cabeça', 'Ação;Plataforma', 'RPG;Aventura'][i % 3],
      dev: ['Estúdio Horizonte', 'Casa das Órbitas', 'Oficina do Vale'][i % 3],
      pub: 'Órbita Independente', year: String(2020 + i % 6), release: `${2020 + i % 6}-09-18`, rating: 3.5 + (i % 4) * 0.4
    } };
  }
  writeJson(path.join(infoDir, 'index.json'), { v: 1, games: info });
  const artRoot = path.join(dataDir, 'semente-conquistas');
  fs.mkdirSync(path.join(artRoot, 'icon_cache'), { recursive: true });
  for (let i = 0; i < 20; i++) fs.writeFileSync(path.join(artRoot, 'icon_cache', `${i}.png`), png(96, 96, i * 19));
  const earned = [18, 0, 20, 7, 0, 15, 3, 0, 12, 19, 0, 6, 0, 19, 4, 8, 0, 17, 2, 0, 16, 0, 5, 0];
  const names = ['Primeiro horizonte', 'Caminho das estrelas', 'Mapa completo', 'Sem perder o fôlego', 'Tesouro escondido'];
  writeJson(path.join(dataDir, 'achievements.json'), { version: 1, games: games.map((game, i) => ({
    key: `semente:${i}`, libraryId: game.id, provider: 'Demonstração', providerGameId: String(i),
    title: game.title, total: 20, updatedAt: now - i * 3600000, iconRoot: artRoot,
    achievements: Array.from({ length: 20 }, (_, j) => ({
      id: `objetivo-${j + 1}`, name: `${names[j % names.length]} ${Math.floor(j / 5) + 1}`,
      description: `Conclua a etapa ${j + 1} da jornada em ${game.title}.`, hidden: j === 19,
      unlocked: j < earned[i], unlockedAt: j < earned[i] ? now - (j + i + 1) * DAY : null,
      points: (j % 3 + 1) * 10, rarity: Math.max(2, 85 - j * 4),
      progress: j < earned[i] ? 10 : j === earned[i] && earned[i] > 0 ? 6 : 0, target: 10,
      category: j < 10 ? 'Jornada' : 'Exploração', icon: `icon_cache/${j}.png`
    }))
  })) });
  writeJson(path.join(dataDir, 'achievements-settings.json'), { providers: [], tracking: false });

  const capturesRoot = path.join(dataDir, 'semente-capturas');
  let captureCount = 0;
  const entries = {};
  for (const [i, game] of games.entries()) {
    const dir = path.join(capturesRoot, game.title);
    fs.mkdirSync(dir, { recursive: true });
    for (let j = 0; j < 1 + i % 4; j++) {
      const file = path.join(dir, `Paisagem ${j + 1}.png`);
      fs.writeFileSync(file, png(960, 540, i * 13 + j * 21));
      const time = new Date(now - (i % 7) * DAY - j * 7200000);
      fs.utimesSync(file, time, time);
      captureCount++;
    }
    const slug = `semente-${i}`;
    const savePath = path.join(dataDir, 'semente-saves', slug);
    const vaultDir = path.join(dataDir, 'save-vault', slug);
    fs.mkdirSync(savePath, { recursive: true }); fs.mkdirSync(vaultDir, { recursive: true });
    const content = JSON.stringify({ ficticio: true, jogo: game.title, etapa: i + 1 });
    fs.writeFileSync(path.join(savePath, 'progresso.json'), content);
    const index = {};
    for (let j = 0; j < 1 + i % 3; j++) {
      const file = `copia-${j + 1}.zip`;
      fs.writeFileSync(path.join(vaultDir, file), zipSave(content));
      index[file] = { createdAt: now - (i % 5 + j) * DAY, note: 'Cópia fictícia para teste do tema' };
    }
    writeJson(path.join(vaultDir, 'index.json'), index);
    entries[game.id] = { title: game.title, systemId: game.sys, savePath, slug, autoBackup: false };
    // dois mods fictícios desligados por jogo, no staging padrão (mesma chave de pasta de main/fork/mods.js)
    const modsRoot = path.join(dataDir, 'mods-staging', modFolderKey(game.id));
    const mods = ['Texturas em alta', 'Tradução revisada'].map((name, j) => {
      const id = `semente-mod-${j + 1}`;
      fs.mkdirSync(path.join(modsRoot, 'mods', id, 'dados'), { recursive: true });
      fs.writeFileSync(path.join(modsRoot, 'mods', id, 'dados', `mod-${j + 1}.txt`), 'fictício');
      return { id, name, enabled: false, order: j + 1, addedAt: now - (j + 1) * DAY, files: [`dados/mod-${j + 1}.txt`] };
    });
    writeJson(path.join(modsRoot, 'mods-state.json'), { version: 1, gameId: game.id, customGameDir: '', mods, deployed: {}, backups: {} });
    // manual fictício de três páginas em imagem (main/fork/game-manuals.js, mesma chave de pasta)
    const manualDir = path.join(dataDir, 'manuals', modFolderKey(game.id));
    fs.mkdirSync(manualDir, { recursive: true });
    const pages = [1, 2, 3].map(n => `page-00${n}.png`);
    pages.forEach((f, n) => fs.writeFileSync(path.join(manualDir, f), png(300, 420, i * 11 + n * 37)));
    writeJson(path.join(manualDir, 'meta.json'), { kind: 'images', files: pages, pageCount: pages.length, sourceName: 'Manual fictício', importedAt: now });
  }
  writeJson(path.join(dataDir, 'captures-config.json'), {
    sourceFolders: capturesRoot, destinationFolder: capturesRoot,
    galleryIncludeSubfolders: true, autoOrganize: false, autoCapture: false
  });
  writeJson(path.join(dataDir, 'save-vault.json'), { version: 1, entries });
  return { captures: captureCount, saves: games.length };
}

module.exports = { seedAssets };
