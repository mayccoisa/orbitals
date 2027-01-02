'use strict';
const { t } = require('./i18n'); // [FORK] idioma
// [FORK] Platform metadata (PT-BR descriptions, display names, visual palette, custom art paths)
// for Layout 1 (Platform Hub Carousel) and future layouts.

const fs = require('fs');
const path = require('path');

let metaFile = null;
let artDir = null;

const DEFAULTS = {
  all: {
    name: 'Toda a Biblioteca',
    short: 'TODOS',
    tagline: 'Catálogo Unificado · Todas as Plataformas',
    description: 'Todos os seus jogos reunidos em um único catálogo unificado: Steam, Epic, GOG, Jogos Locais e todos os seus consoles e emuladores prontos para buscar, filtrar e jogar.',
    accent: '#2dd4bf',
    cardBg: 'linear-gradient(155deg, #0d9488 0%, #0f172a 58%, #1e1b4b 100%)',
    textLight: true,
    brandStyle: 'all'
  },
  pc: {
    name: 'PC Gamer',
    short: 'PC',
    tagline: 'Windows · Steam · Lojas',
    description: 'PC Windows, mais conhecido como PC GAMER, é o console supremo em jogos e liberdade. Carrega o maior poder gráfico, alta taxa de quadros, mods e toda a sua biblioteca Steam e PC reunida em um só lugar.',
    accent: '#1a75ff',
    cardBg: 'linear-gradient(160deg, #0078d7 0%, #004e98 100%)',
    textLight: true,
    brandStyle: 'windows'
  },
  steam: {
    name: 'Steam',
    short: 'STEAM',
    tagline: 'Valve · Biblioteca PC',
    description: 'Sua biblioteca Steam com conquistas, Steam Cloud, Workshop, notícias oficiais e ofertas da sua lista de desejos integradas ao Hub.',
    accent: '#38bdf8',
    cardBg: 'linear-gradient(160deg, #1b2838 0%, #171a21 55%, #0c3b66 100%)',
    textLight: true,
    brandStyle: 'steam'
  },
  epic: {
    name: 'Epic Games',
    short: 'EPIC',
    tagline: 'Epic Games Store · PC',
    description: 'Jogos instalados da Epic Games Store prontos para iniciar direto pelo seu Hub com contagem de horas e capturas organizadas.',
    accent: '#e2e8f0',
    cardBg: 'linear-gradient(160deg, #2b2d31 0%, #111214 100%)',
    textLight: true,
    brandStyle: 'epic'
  },
  gog: {
    name: 'GOG Galaxy',
    short: 'GOG',
    tagline: 'DRM-Free · PC',
    description: 'Clássicos e lançamentos DRM-Free da sua coleção GOG Galaxy integrados com rastreamento de sessões e Save Vault.',
    accent: '#c084fc',
    cardBg: 'linear-gradient(160deg, #6d28d9 0%, #2e1065 100%)',
    textLight: true,
    brandStyle: 'gog'
  },
  ubisoft: {
    name: 'Ubisoft Connect',
    short: 'UBISOFT',
    tagline: 'Ubisoft · PC',
    description: 'Sua coleção Ubisoft Connect com inicialização rápida, controle de tempo de jogo e organização automática de capturas.',
    accent: '#60a5fa',
    cardBg: 'linear-gradient(160deg, #0070ff 0%, #091e42 100%)',
    textLight: true,
    brandStyle: 'ubisoft'
  },
  ea: {
    name: 'EA App',
    short: 'EA',
    tagline: 'Electronic Arts · PC',
    description: 'Seus títulos instalados do EA App e EA Play reunidos junto com o resto da sua biblioteca.',
    accent: '#f87171',
    cardBg: 'linear-gradient(160deg, #dc2626 0%, #450a0a 100%)',
    textLight: true,
    brandStyle: 'ea'
  },
  xboxpc: {
    name: 'Xbox / Game Pass',
    short: 'XBOX PC',
    tagline: 'Microsoft Store · Game Pass',
    description: 'Jogos instalados da Microsoft Store e PC Game Pass iniciando direto pelo Hub.',
    accent: '#4ade80',
    cardBg: 'linear-gradient(160deg, #107c10 0%, #052e16 100%)',
    textLight: true,
    brandStyle: 'xboxpc'
  },
  battlenet: {
    name: 'Battle.net',
    short: 'BNET',
    tagline: 'Blizzard · PC',
    description: 'Biblioteca Battle.net integrada ao seu Hub de jogos.',
    accent: '#38bdf8',
    cardBg: 'linear-gradient(160deg, #0284c7 0%, #082f49 100%)',
    textLight: true,
    brandStyle: 'battlenet'
  },
  local: {
    name: 'Jogos Locais',
    short: 'LOCAL',
    tagline: 'Biblioteca Local · HDs Monitorados',
    description: 'Seus jogos instalados diretamente nos HDs e pastas monitoradas. Escaneie novas pastas, identifique o HD automaticamente, verifique integridade e faça relink de executáveis movidos.',
    accent: '#14b8a6',
    cardBg: 'linear-gradient(160deg, #0f766e 0%, #0a2533 100%)',
    textLight: true,
    brandStyle: 'local'
  },
  recomp: {
    name: 'Recompilações',
    short: 'RECOMP',
    tagline: 'RecompLauncher · Ports nativos de PC',
    description: 'Clássicos de console recompilados para rodar nativos no PC, instalados pelo RecompLauncher. O Orbitals lê a biblioteca dele e mostra cada recomp com a versão instalada.',
    accent: '#8b7bef',
    cardBg: 'linear-gradient(160deg, #2a2160 0%, #121426 60%, #0b0d14 100%)',
    textLight: true,
    brandStyle: 'local'
  },
  quiex: {
    name: 'Quiex Launcher',
    short: 'QUIEX',
    tagline: 'Meus jogos em desenvolvimento · Quiex',
    description: 'Jogos autorais em desenvolvimento integrados diretamente do Quiex Launcher, com capas, artes e abertura direta pelo Orbitals.',
    accent: '#10b981',
    cardBg: 'linear-gradient(160deg, #065f46 0%, #0c2c24 58%, #0b0d14 100%)',
    textLight: true,
    brandStyle: 'local'
  },
  web: {
    name: 'Web',
    short: 'WEB',
    tagline: 'Jogos no navegador · Sem instalar',
    description: 'Jogos que rodam direto do site, sem instalar nada. O login fica salvo em cada perfil do Orbitals.',
    accent: '#38bdf8',
    cardBg: 'linear-gradient(160deg, #075985 0%, #0c2a43 58%, #0b0d14 100%)',
    textLight: true,
    brandStyle: 'local'
  },
  fangames: {
    name: 'Fan Games',
    short: 'FAN GAMES',
    tagline: 'Jogos feitos por fãs · Atualizador próprio',
    description: 'Jogos independentes criados por fãs com atualizador próprio. Vincule o arquivo de atualização de cada jogo e execute-o direto pelo perfil do jogo.',
    accent: '#f59e0b',
    cardBg: 'linear-gradient(160deg, #92400e 0%, #451a03 58%, #0f172a 100%)',
    textLight: true,
    brandStyle: 'local'
  },
  ps5: {
    name: 'PlayStation 5',
    short: 'PS5',
    tagline: 'Sony · 9ª Geração',
    description: 'A geração mais recente da Sony, trazendo mundos abertos ultradetalhados, carregamentos instantâneos e exclusivos cinematográficos em alta definição.',
    accent: '#2e6bff',
    cardBg: 'linear-gradient(160deg, #ffffff 0%, #e5e9f2 100%)',
    textLight: false,
    logoDark: true,
    brandStyle: 'ps5'
  },
  ps4: {
    name: 'PlayStation 4',
    short: 'PS4',
    tagline: 'Sony · 8ª Geração',
    description: 'Um dos catálogos mais aclamados da história dos videogames, lar de obras-primas como Bloodborne, The Last Guardian e grandes aventuras single-player.',
    accent: '#0066e6',
    cardBg: 'linear-gradient(160deg, #0050b8 0%, #002b6b 100%)',
    textLight: true,
    brandStyle: 'ps4'
  },
  ps3: {
    name: 'PlayStation 3',
    short: 'PS3',
    tagline: 'Sony · 7ª Geração (RPCS3)',
    description: 'A era do processador Cell e de clássicos inesquecíveis como God of War III, Demon’s Souls, Uncharted, Killzone e inFamous, rodando aprimorados no RPCS3.',
    accent: '#60a5fa',
    cardBg: 'linear-gradient(160deg, #2d313b 0%, #111318 100%)',
    textLight: true,
    brandStyle: 'ps3'
  },
  ps2: {
    name: 'PlayStation 2',
    short: 'PS2',
    tagline: 'Sony · 6ª Geração (PCSX2)',
    description: 'O console mais vendido de todos os tempos, com uma biblioteca lendária de ação, RPGs, luta e corrida revitalizados em alta resolução pelo PCSX2.',
    accent: '#2563eb',
    cardBg: 'linear-gradient(160deg, #0b1838 0%, #050814 100%)',
    textLight: true,
    brandStyle: 'ps2'
  },
  psx: {
    name: 'PlayStation',
    short: 'PS1',
    tagline: 'Sony · 5ª Geração (DuckStation)',
    description: 'O marco que revolucionou os jogos em 3D nos anos 90. Clássicos eternos com correção de perspectiva e nitidez moderna via DuckStation.',
    accent: '#94a3b8',
    cardBg: 'linear-gradient(160deg, #f3f4f6 0%, #d5d9e2 100%)',
    textLight: false,
    logoDark: true,
    brandStyle: 'psx'
  },
  psp: {
    name: 'PlayStation Portable',
    short: 'PSP',
    tagline: 'Sony · Portátil (PPSSPP)',
    description: 'Poder de console na palma da mão. Grandes franquias portáteis de ação, estratégia e JRPGs escalados em 4K no PPSSPP.',
    accent: '#38bdf8',
    cardBg: 'linear-gradient(160deg, #171b24 0%, #07090d 100%)',
    textLight: true,
    brandStyle: 'psp'
  },
  sw2: {
    name: 'Nintendo Switch 2',
    short: 'Switch 2',
    tagline: 'Nintendo · Nova Geração',
    description: 'A evolução híbrida da Nintendo com gráficos de nova geração e experiências inéditas para jogar na TV ou onde quiser.',
    accent: '#ef4444',
    cardBg: 'linear-gradient(160deg, #b91c1c 0%, #5c0b0b 100%)',
    textLight: true,
    brandStyle: 'sw2'
  },
  sw: {
    name: 'Nintendo Switch',
    short: 'Switch',
    tagline: 'Nintendo · Híbrido (Eden / Ryujinx)',
    description: 'A biblioteca moderna da Nintendo unindo Mario, Zelda, Metroid, Xenoblade, Fire Emblem e Bayonetta com resolução e fluidez turbinadas no PC.',
    accent: '#e60012',
    cardBg: 'linear-gradient(160deg, #e60012 0%, #9b000c 100%)',
    textLight: true,
    brandStyle: 'sw'
  },
  x360: {
    name: 'Xbox 360',
    short: 'Xbox 360',
    tagline: 'Microsoft · 7ª Geração (Xenia)',
    description: 'Uma era de ouro dos jogos em HD, com exclusivos marcantes como Blue Dragon, Forza Horizon 2, Fable II e Banjo-Kazooie rodando via Xenia Canary.',
    accent: '#52b043',
    cardBg: 'linear-gradient(160deg, #1b7f1b 0%, #0d450d 100%)',
    textLight: true,
    brandStyle: 'x360'
  },
  xbox: {
    name: 'Xbox Clássico',
    short: 'Xbox',
    tagline: 'Microsoft · 6ª Geração (xemu)',
    description: 'A estreia da Microsoft nos consoles, conhecida pelo hardware robusto e títulos cultuados da sexta geração.',
    accent: '#107c10',
    cardBg: 'linear-gradient(160deg, #141d14 0%, #060906 100%)',
    textLight: true,
    brandStyle: 'xbox'
  },
  gc: {
    name: 'Nintendo GameCube',
    short: 'GameCube',
    tagline: 'Nintendo · 6ª Geração (Dolphin)',
    description: 'Compacto, icônico e repleto de pérolas atemporais como Wind Waker, Double Dash, Paper Mario e Pokémon Colosseum em alta definição no Dolphin.',
    accent: '#6d5ce8',
    cardBg: 'linear-gradient(160deg, #5243b8 0%, #241b66 100%)',
    textLight: true,
    brandStyle: 'gc'
  },
  wii: {
    name: 'Nintendo Wii',
    short: 'Wii',
    tagline: 'Nintendo · 7ª Geração (Dolphin)',
    description: 'O fenômeno dos controles de movimento e da diversão local, preservado em resolução HD pelo Dolphin.',
    accent: '#38bdf8',
    cardBg: 'linear-gradient(160deg, #ffffff 0%, #dbe4f0 100%)',
    textLight: false,
    logoDark: true,
    brandStyle: 'wii'
  },
  wiiu: {
    name: 'Nintendo Wii U',
    short: 'Wii U',
    tagline: 'Nintendo · 8ª Geração (Cemu)',
    description: 'Biblioteca cult da Nintendo em HD, rodando com gráficos aprimorados e altas taxas de quadros no Cemu.',
    accent: '#009ac7',
    cardBg: 'linear-gradient(160deg, #0ea5e9 0%, #0369a1 100%)',
    textLight: true,
    brandStyle: 'wiiu'
  },
  n3ds: {
    name: 'Nintendo 3DS',
    short: '3DS',
    tagline: 'Nintendo · Portátil (Citra)',
    description: 'Duas telas e uma coleção impressionante de RPGs, plataforma e exclusivos Nintendo em resolução ampliada.',
    accent: '#ef4444',
    cardBg: 'linear-gradient(160deg, #1f2937 0%, #0f172a 100%)',
    textLight: true,
    brandStyle: 'n3ds'
  },
  n64: {
    name: 'Nintendo 64',
    short: 'N64',
    tagline: 'Nintendo · 5ª Geração (Project64)',
    description: 'O berço das aventuras 3D modernas: GoldenEye 007, Banjo-Kazooie, Mario 64 e clássicos inesquecíveis de multiplayer local.',
    accent: '#f59e0b',
    cardBg: 'linear-gradient(160deg, #171923 0%, #0b0d14 100%)',
    textLight: true,
    brandStyle: 'n64'
  },
  snes: {
    name: 'Super Nintendo',
    short: 'SNES',
    tagline: 'Nintendo · 16-bit',
    description: 'A perfeição da era 16-bit em pixel art, trilhas lendárias e jogos que definiram gerações.',
    accent: '#8b5cf6',
    cardBg: 'linear-gradient(160deg, #1e1b2e 0%, #0e0d16 100%)',
    textLight: true,
    brandStyle: 'snes'
  },
  nes: {
    name: 'Nintendo (NES)',
    short: 'NES',
    tagline: 'Nintendo · 8-bit',
    description: 'O console 8-bit que redefiniu a indústria e deu origem às maiores franquias dos videogames.',
    accent: '#dc2626',
    cardBg: 'linear-gradient(160deg, #e5e7eb 0%, #9ca3af 100%)',
    textLight: false,
    brandStyle: 'nes'
  },
  gba: {
    name: 'Game Boy Advance',
    short: 'GBA',
    tagline: 'Nintendo · Portátil 32-bit',
    description: 'Mais de duzentos clássicos portáteis em 2D de altíssimo nível, de Pokémon e Metroid a RPGs táticos inesquecíveis.',
    accent: '#6366f1',
    cardBg: 'linear-gradient(160deg, #312e81 0%, #17154a 100%)',
    textLight: true,
    brandStyle: 'gba'
  },
  mastersystem: {
    name: 'Sega Master System',
    short: 'Master System',
    tagline: 'SEGA · 8-bit Clássico',
    description: 'Ícone absoluto no Brasil, cheio de nostalgia 8-bit com Sonic, Alex Kidd, Phantasy Star e clássicos arcade da SEGA.',
    accent: '#ef4444',
    cardBg: 'linear-gradient(160deg, #18181b 0%, #09090b 100%)',
    textLight: true,
    brandStyle: 'sega'
  },
  media: {
    name: 'Mídia & Apps',
    short: 'Apps',
    tagline: 'Streaming & Entretenimento',
    description: 'Seus aplicativos de filmes, séries e entretenimento integrados diretamente à sua central de jogos.',
    accent: '#a855f7',
    cardBg: 'linear-gradient(160deg, #4c1d95 0%, #1e1b4b 100%)',
    textLight: true,
    brandStyle: 'media'
  }
};

function init(userDataDir) {
  metaFile = path.join(userDataDir, 'platform-meta.json');
  artDir = path.join(userDataDir, 'platform-art');
  try { fs.mkdirSync(artDir, { recursive: true }); } catch { /* created on first image save */ }
}

function getArtDir() {
  return artDir;
}

// Uma leitura da pasta e só depois o detalhe das imagens que existem: perguntar ao disco por cada nome possível
// (umas 600 vezes, na thread principal) segurava a tela por 100 a 300 ms a cada abertura (26/12/2026).
async function readArt() {
  const out = new Map(); // nome do arquivo em minúsculas → endereço para a tela
  if (!artDir) return out;
  let names = [];
  try { names = await fs.promises.readdir(artDir); } catch (e) { if (e.code !== 'ENOENT') console.warn('[fork:platform-meta] arte', e.message); }
  await Promise.all(names.filter(n => /\.(png|jpe?g|webp|svg)$/i.test(n)).map(async n => {
    const f = path.join(artDir, n);
    try {
      const st = await fs.promises.stat(f);
      if (st.isFile()) out.set(n.toLowerCase(), 'bsfile://local/' + encodeURIComponent(f) + '?v=' + Math.round(st.mtimeMs));
    } catch { /* a imagem saiu da pasta no meio da leitura */ }
  }));
  return out;
}

function findArt(art, systemId, suffix) {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'svg']) {
    const url = art.get(`${systemId}-${suffix}.${ext}`.toLowerCase());
    if (url) return url;
  }
  return null;
}

function setArtImage(systemId, slot, sourceFile) {
  if (!artDir || !systemId || !sourceFile) return getAll();
  const id = String(systemId).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  const cleanSlot = ['card', 'hardware', 'bg'].includes(slot) ? slot : 'card';
  const ext = path.extname(String(sourceFile)).toLowerCase().replace(/^\./, '');
  if (!id || !['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) return getAll();
  fs.mkdirSync(artDir, { recursive: true });
  clearArtFiles(id, cleanSlot);
  const dest = path.join(artDir, `${id}-${cleanSlot}.${ext}`);
  fs.copyFileSync(sourceFile, dest);
  return getAll();
}

function clearArtFiles(id, cleanSlot) {
  if (!artDir) return;
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'svg']) {
    const old = path.join(artDir, `${id}-${cleanSlot}.${ext}`);
    try { if (fs.existsSync(old)) fs.unlinkSync(old); } catch { /* old image already gone */ }
  }
}

function clearArtImage(systemId, slot) {
  const id = String(systemId || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  const cleanSlot = ['card', 'hardware', 'bg'].includes(slot) ? slot : 'card';
  if (id) clearArtFiles(id, cleanSlot);
  return getAll();
}

function loadOverrides() {
  if (!metaFile) return {};
  try {
    const raw = fs.readFileSync(metaFile, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function getAll() {
  const art = await readArt();
  const overrides = loadOverrides();
  const keys = new Set([...Object.keys(DEFAULTS), ...Object.keys(overrides)]);
  const out = {};
  for (const id of keys) {
    const base = DEFAULTS[id] || {
      name: id.toUpperCase(),
      short: id.toUpperCase(),
      tagline: 'Sistema',
      description: `Biblioteca de jogos de ${id.toUpperCase()} pronta para jogar.`,
      accent: '#3b82f6',
      cardBg: 'linear-gradient(160deg, #1e293b 0%, #0f172a 100%)',
      textLight: true,
      brandStyle: 'generic'
    };
    const merged = Object.assign({}, base, overrides[id] || {});
    // [FORK] idioma: o nome padrão da prateleira local é texto do app; o nome que o usuário editou fica como está.
    if (id === 'local' && !(overrides[id] && overrides[id].name)) merged.name = t('Jogos Locais');
    if (id === 'recomp' && !(overrides[id] && overrides[id].name)) merged.name = t('Recompilações');
    merged.cardArt = findArt(art, id, 'card');
    merged.hardwareArt = findArt(art, id, 'hardware');
    merged.bgArt = findArt(art, id, 'bg');
    out[id] = merged;
  }
  return { meta: out, artDir };
}

function saveOverride(systemId, patch) {
  if (!metaFile || !systemId || typeof patch !== 'object') return getAll();
  const id = String(systemId).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  if (!id) return getAll();
  const overrides = loadOverrides();
  const allowed = {};
  if (typeof patch.name === 'string' && patch.name.trim()) allowed.name = patch.name.trim().slice(0, 80);
  if (typeof patch.short === 'string' && patch.short.trim()) allowed.short = patch.short.trim().slice(0, 24);
  if (typeof patch.tagline === 'string') allowed.tagline = patch.tagline.trim().slice(0, 120);
  if (typeof patch.description === 'string') allowed.description = patch.description.trim().slice(0, 600);
  if (typeof patch.accent === 'string' && /^#[0-9a-f]{3,8}$/i.test(patch.accent.trim())) allowed.accent = patch.accent.trim();
  if (typeof patch.cardFit === 'string' && ['cover', 'contain'].includes(patch.cardFit)) allowed.cardFit = patch.cardFit;
  overrides[id] = Object.assign({}, overrides[id] || {}, allowed);
  const tmp = `${metaFile}.tmp`;
  fs.mkdirSync(path.dirname(metaFile), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(overrides, null, 2));
  fs.renameSync(tmp, metaFile);
  return getAll();
}

module.exports = {
  init,
  getArtDir,
  getAll,
  saveOverride,
  setArtImage,
  clearArtImage,
  DEFAULTS
};
