'use strict';
// [FORK] Assistente IA local via Ollama (100% offline/local ou rede doméstica).
// Recursos:
// - Descoberta de modelos instalados (/api/tags), uso atual de VRAM (/api/ps) e auto-start local
// - Recomendação automática de modelo pela VRAM da GPU do PC
// - Download de modelos com barra de progresso (/api/pull) e cancelamento
// - Guarda de VRAM para jogos: descarrega o modelo da GPU (keep_alive: 0) ao abrir jogo
// - Chat gamer com streaming (/api/chat), ações reais do Orbitals (tool calling: Recomp, VRAM)
// - Ditado por voz nativo do Windows (Win+H) e preferência de leitura em voz alta (TTS)

const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const fsx = require('./util/fsx');

const DEFAULT_HOST = 'http://127.0.0.1:11434';
const POLICIES = ['unload_and_chat', 'unload_and_restore', 'keep'];
const MAX_HISTORY_MSGS = 12;
const MAX_MEMORIES = 30;

// Catálogo curado de modelos quantizados bons para assistente gamer em PT-BR/EN
const MODEL_CATALOG = [
  { name: 'qwen3:1.7b', label: 'Qwen 3 1.7B', gb: 1.4, vramMb: 2400, note: 'Ultraleve — roda até só no processador ou 3 GB de VRAM.' },
  { name: 'qwen2.5:3b', label: 'Qwen 2.5 3B', gb: 1.9, vramMb: 3400, note: 'Leve e rápido — bom para GPUs de 4 GB.' },
  { name: 'gemma4:e2b', label: 'Gemma 4 E2B', gb: 4.3, vramMb: 5400, note: 'Rápido e equilibrado — ideal para 6 GB de VRAM.' },
  { name: 'gemma4:e4b', label: 'Gemma 4 E4B', gb: 6.1, vramMb: 7600, note: 'Ótimo em português e ferramentas — ideal para 8 GB de VRAM.' },
  { name: 'gemma4:12b', label: 'Gemma 4 12B', gb: 8.1, vramMb: 10500, note: 'Excelente em português e ações — ideal para 12 GB de VRAM.' },
  { name: 'gemma4:26b', label: 'Gemma 4 26B', gb: 16.0, vramMb: 20500, note: 'Máxima qualidade local — para GPUs de 24 GB de VRAM.' }
];

// Ferramentas nativas do Orbitals expostas para o Ollama via tool calling
const ORBITALS_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'recomp_list_updates',
      description: 'Verifica e lista quais jogos de Recomp (recompilações) instalados no Orbitals têm atualização disponível no momento.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'recomp_update',
      description: 'Atualiza um jogo de Recomp no Orbitals. Use quando o usuário pedir para atualizar um jogo de recomp específico ou qualquer jogo de recomp pendente.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Nome aproximado ou ID do jogo de Recomp. Deixe vazio para atualizar o primeiro jogo de Recomp que tiver atualização pendente.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'recomp_update_all',
      description: 'Atualiza todos os jogos de Recomp que têm atualização pendente no Orbitals.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'unload_vram',
      description: 'Descarrega o modelo de IA da placa de vídeo para liberar VRAM.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'launch_game',
      description: 'Abre/inicia um jogo instalado na biblioteca do Orbitals pelo nome.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Nome aproximado do jogo que o usuário quer abrir.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'set_volume',
      description: 'Ajusta o volume geral do Windows (0 a 100) ou ativa/desativa o mudo.',
      parameters: {
        type: 'object',
        properties: {
          level: { type: 'number', description: 'Novo volume de 0 a 100 (opcional).' },
          muted: { type: 'boolean', description: 'True para mutar, false para desmutar (opcional).' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'capture_media',
      description: 'Tira uma captura de tela (screenshot) agora ou salva um clipe de vídeo do Replay Buffer.',
      parameters: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['screenshot', 'clip'], description: 'Use screenshot para print e clip para clipe de vídeo.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'game_achievements',
      description: 'Consulta conquistas ganhas e pendentes do jogo aberto ou de um jogo específico da biblioteca.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Nome do jogo (opcional; deixe vazio para o jogo atual ou resumo geral).' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'switch_mode',
      description: 'Troca a interface do Orbitals entre o Modo Console e o Modo Desktop.',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['console', 'desktop'], description: 'Modo desejado: console ou desktop.' }
        },
        required: ['mode']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description: 'Salva uma preferência pessoal ou fato duradouro do jogador (ex.: gosta de jogos curtos, odeia spoilers, plataforma favorita) para lembrar em futuras conversas.',
      parameters: {
        type: 'object',
        properties: {
          fact: { type: 'string', description: 'Frase curta (até 180 caracteres) descrevendo a preferência do jogador.' }
        },
        required: ['fact']
      }
    }
  }
];

function sanitizeHost(raw) {
  const s = String(raw || '').trim();
  if (!s) return DEFAULT_HOST;
  const withProto = /^https?:\/\//i.test(s) ? s : `http://${s}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return DEFAULT_HOST;
    return `${u.protocol}//${u.host}`.replace(/\/+$/, '');
  } catch {
    return DEFAULT_HOST;
  }
}

function isLocalHost(host) {
  try {
    const h = new URL(sanitizeHost(host)).hostname.toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
  } catch {
    return false;
  }
}

function sameModelName(a, b) {
  const norm = v => {
    const s = String(v || '').trim().toLowerCase();
    return s.includes(':') ? s : (s ? `${s}:latest` : '');
  };
  return !!norm(a) && norm(a) === norm(b);
}

function fitForVram(modelVramMb, gpuVramMb) {
  const vram = Number(gpuVramMb) || 0;
  if (!vram) return modelVramMb <= 5500 ? 'good' : 'tight';
  if (modelVramMb <= vram) return 'good';
  if (modelVramMb <= vram + 2500) return 'tight';
  return 'heavy';
}

function recommendCatalog(gpuVramMb) {
  const list = MODEL_CATALOG.map(m => ({ ...m, fit: fitForVram(m.vramMb, gpuVramMb) }));
  let recommended = list[0].name;
  for (const m of list) {
    if (m.fit === 'good') recommended = m.name;
  }
  return { list, recommended };
}

function pickBestInstalled(installed, gpuVramMb) {
  if (!Array.isArray(installed) || !installed.length) return '';
  const { list } = recommendCatalog(gpuVramMb);
  let best = '';
  for (const offer of list) {
    const match = installed.find(m => sameModelName(m.name, offer.name));
    if (match && (!best || offer.fit === 'good')) best = match.name;
  }
  if (best) return best;
  const chat = installed.find(m => !/embed|nomic|bge|mxbai/i.test(m.name));
  return (chat && chat.name) || installed[0].name;
}

function cleanMemories(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const text = String(typeof item === 'string' ? item : (item && item.text) || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: String((item && item.id) || `m-${out.length + 1}`),
      text,
      createdAt: Number(item && item.createdAt) || Date.now()
    });
    if (out.length >= MAX_MEMORIES) break;
  }
  return out;
}

function cleanConfig(raw = {}) {
  const policy = POLICIES.includes(raw.gameMemoryPolicy) ? raw.gameMemoryPolicy : 'unload_and_chat';
  return {
    enabled: raw.enabled !== false,
    host: sanitizeHost(raw.host),
    model: String(raw.model || '').trim().slice(0, 120),
    gameMemoryPolicy: policy,
    fastMode: raw.fastMode !== false,
    voiceRead: raw.voiceRead === true,
    memories: cleanMemories(raw.memories)
  };
}

function findLocalOllamaExe(env = process.env) {
  if (process.platform !== 'win32') return 'ollama';
  const candidates = [
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe') : '',
    env.ProgramFiles ? path.join(env.ProgramFiles, 'Ollama', 'ollama.exe') : ''
  ].filter(Boolean);
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch {}
  }
  return '';
}

function detectNvidiaVramMb() {
  if (process.platform !== 'win32') return Promise.resolve(0);
  return new Promise(resolve => {
    execFile('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 3000 }, (err, out) => {
      if (err || !out) return resolve(0);
      const n = parseInt(String(out).trim().split(/\r?\n/)[0], 10);
      resolve(Number.isFinite(n) && n > 0 ? n : 0);
    });
  });
}

function triggerWindowsVoiceTyping() {
  if (process.platform !== 'win32') return Promise.resolve({ ok: false, error: 'Ditado nativo disponível apenas no Windows.' });
  const ps = [
    'Add-Type -MemberDefinition "[DllImport(\\"user32.dll\\")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);" -Name WinKey -Namespace OrbitalsVoice -ErrorAction SilentlyContinue;',
    '[OrbitalsVoice.WinKey]::keybd_event(0x5B, 0, 0, [UIntPtr]::Zero);',
    '[OrbitalsVoice.WinKey]::keybd_event(0x48, 0, 0, [UIntPtr]::Zero);',
    'Start-Sleep -Milliseconds 35;',
    '[OrbitalsVoice.WinKey]::keybd_event(0x48, 0, 2, [UIntPtr]::Zero);',
    '[OrbitalsVoice.WinKey]::keybd_event(0x5B, 0, 2, [UIntPtr]::Zero);'
  ].join(' ');
  return new Promise(resolve => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 4000 }, err => {
      resolve(err ? { ok: false, error: err.message } : { ok: true, mode: 'win-dictation' });
    });
  });
}

function parseFallbackActionTag(text) {
  const m = /\[\[ACAO:([a-z0-9_]+)(?:\|([^\]]*))?\]\]/i.exec(String(text || ''));
  if (!m) return null;
  const name = m[1].toLowerCase();
  const arg = (m[2] || '').trim();
  return { name, args: arg ? { query: arg } : {} };
}

function buildSystemPrompt({ context = {}, fastMode = true, lang = 'pt', hasActions = false, memories = [] } = {}) {
  const en = String(lang || 'pt').toLowerCase().startsWith('en');
  const lines = en
    ? [
        'You are the Orbitals Game local AI gaming assistant.',
        fastMode
          ? 'Reply concisely (2 to 6 short lines), direct and practical, spoiler-free unless asked.'
          : 'Reply clearly, structured and helpful, avoiding unrequested spoilers.'
      ]
    : [
        'Você é o Assistente Gamer local do Orbitals Game.',
        fastMode
          ? 'Responda sempre em português do Brasil, de forma curta e direta (2 a 6 linhas ou lista enxuta), sem spoilers a menos que peçam.'
          : 'Responda sempre em português do Brasil, de forma clara e útil, evitando spoilers não solicitados.'
      ];

  if (hasActions) {
    lines.push(en
      ? 'You have real Orbitals tools: recomp_list_updates, recomp_update, recomp_update_all, launch_game, set_volume, capture_media, game_achievements, switch_mode, unload_vram and save_memory. Whenever the user asks to perform one of these actions or asks you to remember a personal preference, call the matching tool immediately.'
      : 'Você tem ferramentas reais do Orbitals: recomp_list_updates, recomp_update, recomp_update_all, launch_game, set_volume, capture_media, game_achievements, switch_mode, unload_vram e save_memory. Sempre que o usuário pedir uma dessas ações ou pedir para lembrar uma preferência dele, chame a ferramenta imediatamente.');
  }

  if (Array.isArray(memories) && memories.length) {
    const items = memories.slice(-15).map(m => (typeof m === 'string' ? m : m.text)).filter(Boolean);
    if (items.length) {
      lines.push((en ? 'Remembered player preferences: ' : 'Preferências lembradas do jogador: ') + items.join(' | ') + '.');
    }
  }

  if (context.inGame && context.gameTitle) {
    lines.push(en
      ? `Active game right now: "${context.gameTitle}"${context.platform ? ` (${context.platform})` : ''}${context.emulator ? ` via ${context.emulator}` : ''}.`
      : `Jogo aberto agora: "${context.gameTitle}"${context.platform ? ` (${context.platform})` : ''}${context.emulator ? ` via ${context.emulator}` : ''}.`);
    if (context.playtime) lines.push(en ? `Playtime: ${context.playtime}.` : `Tempo jogado: ${context.playtime}.`);
    if (context.achievementsSummary) lines.push(en ? `Achievements: ${context.achievementsSummary}.` : `Conquistas: ${context.achievementsSummary}.`);
    if (Array.isArray(context.lockedAchievements) && context.lockedAchievements.length) {
      lines.push((en ? 'Sample locked achievements: ' : 'Algumas conquistas pendentes: ') + context.lockedAchievements.slice(0, 8).join('; ') + '.');
    }
    if (Array.isArray(context.notes) && context.notes.length) {
      lines.push((en ? 'Player notes: ' : 'Anotações do jogador: ') + context.notes.slice(0, 4).join(' | ').slice(0, 400));
    }
  } else if (Array.isArray(context.librarySample) && context.librarySample.length) {
    lines.push((en ? 'Games in player library: ' : 'Jogos na biblioteca do jogador: ') + context.librarySample.slice(0, 35).join(', ') + '.');
    if (Array.isArray(context.recentGames) && context.recentGames.length) {
      lines.push((en ? 'Recently played: ' : 'Jogados recentemente: ') + context.recentGames.slice(0, 8).join(', ') + '.');
    }
  }
  return lines.join('\n');
}

function createOllamaAssistant({
  dataDir,
  fetchImpl = globalThis.fetch,
  getVramMb = null,
  getContext = null,
  runAction = null,
  triggerVoice = triggerWindowsVoiceTyping,
  spawnServer = null,
  getLang = () => 'pt',
  onChunk = () => {},
  onPullProgress = () => {},
  log = () => {}
} = {}) {
  const configFile = dataDir ? path.join(dataDir, 'ollama-ai.json') : '';
  let cfg = cleanConfig({});
  let loaded = false;
  let cachedVramMb = null;
  let activePull = null; // { model, controller, progress }
  let activeChat = null; // { requestId, controller }
  let unloadedBeforeGame = '';
  let inGame = false;
  const histories = new Map(); // scopeKey -> [{ role, content }]

  async function load() {
    if (loaded) return cfg;
    loaded = true;
    if (configFile) {
      try {
        const raw = await fsx.readJson(configFile, {});
        cfg = cleanConfig(raw);
      } catch {
        cfg = cleanConfig({});
      }
    }
    return cfg;
  }

  async function persistConfig() {
    if (configFile) {
      await fsx.writeJsonAtomic(configFile, cfg, true).catch(e => log('[fork:ai] save:', e.message));
    }
  }

  async function saveConfig(patch = {}) {
    await load();
    cfg = cleanConfig({ ...cfg, ...patch });
    await persistConfig();
    return getStatus();
  }

  async function addMemory(text) {
    await load();
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    if (!clean) return { ok: false, error: 'Escreva uma preferência para salvar.' };
    const key = clean.toLowerCase();
    const existing = (cfg.memories || []).find(m => m.text.toLowerCase() === key);
    if (existing) return { ok: true, added: false, memory: existing, memories: cfg.memories.slice() };
    const entry = { id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: clean, createdAt: Date.now() };
    cfg.memories = [...(cfg.memories || []), entry].slice(-MAX_MEMORIES);
    await persistConfig();
    return { ok: true, added: true, memory: entry, memories: cfg.memories.slice() };
  }

  async function removeMemory(id) {
    await load();
    const target = String(id || '').trim();
    const before = (cfg.memories || []).length;
    cfg.memories = (cfg.memories || []).filter(m => m.id !== target);
    if (cfg.memories.length !== before) await persistConfig();
    return { ok: true, removed: before - cfg.memories.length, memories: cfg.memories.slice() };
  }

  async function clearMemories() {
    await load();
    cfg.memories = [];
    await persistConfig();
    return { ok: true, memories: [] };
  }

  async function resolveVramMb() {
    if (cachedVramMb !== null) return cachedVramMb;
    try {
      const v = typeof getVramMb === 'function' ? await getVramMb() : await detectNvidiaVramMb();
      cachedVramMb = Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0;
    } catch {
      cachedVramMb = 0;
    }
    return cachedVramMb;
  }

  async function fetchJson(url, opts = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch indisponível');
    const res = await fetchImpl(url, opts);
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}${txt ? `: ${txt.slice(0, 140)}` : ''}`);
    }
    return res.json();
  }

  async function probeServer() {
    const host = cfg.host;
    let tags = null;
    let ps = null;
    try {
      tags = await fetchJson(`${host}/api/tags`, { signal: AbortSignal.timeout(2500) });
    } catch {
      return { online: false, installed: [], loaded: [] };
    }
    try {
      ps = await fetchJson(`${host}/api/ps`, { signal: AbortSignal.timeout(2500) });
    } catch {
      ps = { models: [] };
    }
    const installed = Array.isArray(tags && tags.models)
      ? tags.models.map(m => ({
          name: String(m.name || m.model || ''),
          sizeBytes: Number(m.size) || 0,
          family: String((m.details && m.details.family) || ''),
          parameterSize: String((m.details && m.details.parameter_size) || ''),
          quantization: String((m.details && m.details.quantization_level) || '')
        })).filter(m => m.name)
      : [];
    const loadedModels = Array.isArray(ps && ps.models)
      ? ps.models.map(m => ({
          name: String(m.name || m.model || ''),
          sizeBytes: Number(m.size) || 0,
          vramBytes: Number(m.size_vram) || 0
        })).filter(m => m.name)
      : [];
    return { online: true, installed, loaded: loadedModels };
  }

  async function startServer() {
    await load();
    const cur = await probeServer();
    if (cur.online) return { ok: true, alreadyRunning: true, status: await getStatus() };
    if (!isLocalHost(cfg.host)) return { ok: false, error: 'Só é possível iniciar automaticamente um Ollama neste PC.' };
    try {
      if (typeof spawnServer === 'function') {
        await spawnServer();
      } else {
        const exe = findLocalOllamaExe();
        if (!exe) return { ok: false, error: 'Ollama não encontrado neste PC. Instale em ollama.com.' };
        const child = spawn(exe, ['serve'], { detached: true, windowsHide: true, stdio: 'ignore', env: process.env });
        if (child && child.unref) child.unref();
      }
      for (let i = 0; i < 12; i++) {
        await new Promise(r => setTimeout(r, 450));
        const s = await probeServer();
        if (s.online) return { ok: true, started: true, status: await getStatus() };
      }
      return { ok: false, error: 'O Ollama não respondeu a tempo.' };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || 'Falha ao iniciar o Ollama.') };
    }
  }

  async function triggerVoiceDictation() {
    return triggerVoice();
  }

  async function getStatus() {
    await load();
    const [server, vramMb] = await Promise.all([probeServer(), resolveVramMb()]);
    const catalog = recommendCatalog(vramMb);
    const activeModel = (cfg.model && server.installed.some(m => sameModelName(m.name, cfg.model)))
      ? cfg.model
      : pickBestInstalled(server.installed, vramMb);
    const loadedVramMb = Math.round(server.loaded.reduce((acc, m) => acc + (m.vramBytes || 0), 0) / (1024 * 1024));
    return {
      ok: true,
      online: server.online,
      localHost: isLocalHost(cfg.host),
      localExeFound: isLocalHost(cfg.host) && !!findLocalOllamaExe(),
      config: { ...cfg },
      memories: (cfg.memories || []).slice(),
      vramMb,
      loadedVramMb,
      activeModel,
      recommendedModel: catalog.recommended,
      installed: server.installed,
      loaded: server.loaded,
      catalog: catalog.list,
      pulling: activePull ? { ...activePull.progress } : null,
      inGame
    };
  }

  async function unloadModel(modelName = '') {
    await load();
    const target = String(modelName || '').trim();
    const names = [];
    if (target) {
      names.push(target);
    } else {
      const s = await probeServer();
      if (!s.online) return { ok: false, unloaded: [] };
      for (const m of s.loaded) names.push(m.name);
      if (!names.length && cfg.model) names.push(cfg.model);
    }
    const unloaded = [];
    for (const name of names) {
      try {
        await fetchImpl(`${cfg.host}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: name, keep_alive: 0 }),
          signal: AbortSignal.timeout(4000)
        });
        unloaded.push(name);
      } catch (e) {
        log('[fork:ai] unload failed:', name, e.message);
      }
    }
    return { ok: true, unloaded };
  }

  async function loadModel(modelName) {
    await load();
    const name = String(modelName || cfg.model || '').trim();
    if (!name) return { ok: false };
    try {
      const res = await fetchImpl(`${cfg.host}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: name, keep_alive: '5m' }),
        signal: AbortSignal.timeout(20000)
      });
      return { ok: res.ok, model: name };
    } catch {
      return { ok: false, model: name };
    }
  }

  /** Guarda de VRAM: libera a GPU ao iniciar um jogo sem nunca travar o lançamento. */
  async function onGameStart() {
    inGame = true;
    await load();
    if (!cfg.enabled || cfg.gameMemoryPolicy === 'keep' || !isLocalHost(cfg.host)) return { ok: true, skipped: true };
    const s = await probeServer();
    if (!s.online || !s.loaded.length) {
      unloadedBeforeGame = '';
      return { ok: true, unloaded: [] };
    }
    const ownName = cfg.model || pickBestInstalled(s.installed, await resolveVramMb());
    const match = s.loaded.find(m => ownName && sameModelName(m.name, ownName)) || s.loaded[0];
    if (!match) return { ok: true, unloaded: [] };
    unloadedBeforeGame = match.name;
    const r = await unloadModel(match.name);
    log('[fork:ai] VRAM liberada para o jogo:', match.name);
    return r;
  }

  async function onGameEnd() {
    inGame = false;
    await load();
    const restore = unloadedBeforeGame;
    unloadedBeforeGame = '';
    if (!restore || !cfg.enabled || cfg.gameMemoryPolicy !== 'unload_and_restore' || !isLocalHost(cfg.host)) {
      return { ok: true, restored: false };
    }
    const r = await loadModel(restore);
    return { ok: r.ok, restored: r.ok, model: restore };
  }

  async function pullModel(modelName) {
    await load();
    const name = String(modelName || '').trim();
    if (!name || name.length > 120) return { ok: false, error: 'Modelo inválido.' };
    if (activePull) return { ok: false, error: 'Já existe um download de modelo em andamento.' };

    const controller = new AbortController();
    const layers = new Map();
    const progress = { model: name, active: true, percent: 0, doneBytes: 0, totalBytes: 0, status: 'Iniciando download…', error: '' };
    activePull = { model: name, controller, progress };
    onPullProgress({ ...progress });

    try {
      const res = await fetchImpl(`${cfg.host}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: name, stream: true }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!res.body || typeof res.body.getReader !== 'function') {
        const txt = await res.text();
        for (const line of txt.split(/\r?\n/)) processPullLine(line, layers, progress);
      } else {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            processPullLine(line, layers, progress);
            onPullProgress({ ...progress });
          }
        }
        if (buf.trim()) processPullLine(buf, layers, progress);
      }
      if (progress.error) throw new Error(progress.error);
      progress.active = false;
      progress.percent = 100;
      progress.status = 'Pronto';
      onPullProgress({ ...progress });
      cfg.model = name;
      if (configFile) await fsx.writeJsonAtomic(configFile, cfg, true).catch(() => {});
      return { ok: true, model: name };
    } catch (e) {
      const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e.message)));
      progress.active = false;
      progress.error = aborted ? 'Download cancelado.' : String((e && e.message) || 'Falha ao baixar modelo.');
      progress.status = progress.error;
      onPullProgress({ ...progress });
      return { ok: false, error: progress.error };
    } finally {
      activePull = null;
    }
  }

  function processPullLine(line, layers, progress) {
    const t = String(line || '').trim();
    if (!t) return;
    let obj;
    try { obj = JSON.parse(t); } catch { return; }
    if (obj.error) { progress.error = String(obj.error); return; }
    if (obj.status) progress.status = String(obj.status);
    if (obj.digest && Number(obj.total) > 0) {
      const total = Number(obj.total);
      const done = Math.min(total, Number(obj.completed) || 0);
      layers.set(String(obj.digest), { done, total });
      let sumDone = 0;
      let sumTotal = 0;
      for (const l of layers.values()) { sumDone += l.done; sumTotal += l.total; }
      progress.doneBytes = sumDone;
      progress.totalBytes = sumTotal;
      progress.percent = sumTotal > 0 ? Math.min(99, Math.round((sumDone / sumTotal) * 100)) : progress.percent;
    }
  }

  function cancelPull() {
    if (!activePull) return { ok: false };
    try { activePull.controller.abort(); } catch {}
    return { ok: true };
  }

  function clearHistory(scopeKey = '') {
    if (scopeKey) histories.delete(String(scopeKey));
    else histories.clear();
    return { ok: true };
  }

  function getHistory(scopeKey = 'hub') {
    return (histories.get(String(scopeKey || 'hub')) || []).map(m => ({ ...m }));
  }

  async function callOllamaChat({ model, messages, tools, keepAlive, controller, emitStream, reqId, scopeKey }) {
    const body = {
      model,
      messages,
      stream: true,
      think: false,
      keep_alive: keepAlive,
      options: {
        temperature: 0.5,
        num_predict: cfg.fastMode ? 360 : 768
      }
    };
    if (Array.isArray(tools) && tools.length) body.tools = tools;
    const res = await fetchImpl(`${cfg.host}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      // Modelos antigos que não aceitam `tools`: tenta novamente sem o campo tools
      if (body.tools && /does not support tools|tool/i.test(errTxt)) {
        return callOllamaChat({ model, messages, tools: null, keepAlive, controller, emitStream, reqId, scopeKey });
      }
      throw new Error(`HTTP ${res.status}${errTxt ? `: ${errTxt.slice(0, 140)}` : ''}`);
    }
    let answer = '';
    let evalCount = 0;
    let evalDurationNs = 0;
    const toolCalls = [];

    const handleLine = line => {
      const t = String(line || '').trim();
      if (!t) return;
      let obj;
      try { obj = JSON.parse(t); } catch { return; }
      if (obj.error) throw new Error(String(obj.error));
      const msg = obj.message || {};
      if (Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
        for (const tc of msg.tool_calls) toolCalls.push(tc);
      }
      const delta = typeof msg.content === 'string' ? msg.content : '';
      if (delta) {
        answer += delta;
        if (emitStream) onChunk({ requestId: reqId, scopeKey, delta, text: answer, done: false });
      }
      if (obj.done) {
        evalCount = Number(obj.eval_count) || evalCount;
        evalDurationNs = Number(obj.eval_duration) || evalDurationNs;
      }
    };

    if (!res.body || typeof res.body.getReader !== 'function') {
      const txt = await res.text();
      for (const line of txt.split(/\r?\n/)) handleLine(line);
    } else {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) handleLine(line);
      }
      if (buf.trim()) handleLine(buf);
    }
    return { answer: answer.trim(), toolCalls, evalCount, evalDurationNs };
  }

  async function executeTool(name, args) {
    if (name === 'unload_vram') return unloadModel('');
    if (name === 'save_memory') return addMemory((args && (args.fact || args.text || args.query)) || '');
    if (typeof runAction !== 'function') return { ok: false, error: 'Ações do Orbitals indisponíveis.' };
    try {
      return await runAction(name, args || {});
    } catch (e) {
      return { ok: false, error: String((e && e.message) || 'Falha ao executar ação.') };
    }
  }

  async function ask({ prompt, context = null, scopeKey = '', reset = false, requestId = '' } = {}) {
    await load();
    const userPrompt = String(prompt || '').trim();
    if (!userPrompt) return { ok: false, error: 'Escreva ou fale uma pergunta.' };
    if (activeChat) {
      try { activeChat.controller.abort(); } catch {}
      activeChat = null;
    }

    let server = await probeServer();
    if (!server.online && isLocalHost(cfg.host) && findLocalOllamaExe()) {
      const stStart = await startServer();
      if (stStart.ok) server = await probeServer();
    }
    if (!server.online) {
      return { ok: false, offline: true, error: 'Ollama não encontrado neste PC. Abra o Ollama (ollama.com) e tente de novo.' };
    }
    const vramMb = await resolveVramMb();
    const model = (cfg.model && server.installed.some(m => sameModelName(m.name, cfg.model)))
      ? cfg.model
      : pickBestInstalled(server.installed, vramMb);
    if (!model) {
      return { ok: false, noModel: true, error: 'Nenhum modelo instalado no Ollama ainda. Baixe o modelo recomendado abaixo.' };
    }

    const extraCtx = typeof getContext === 'function' ? await Promise.resolve(getContext(context)).catch(() => ({})) : {};
    const mergedCtx = { ...(extraCtx || {}), ...(context || {}) };
    const key = String(scopeKey || (mergedCtx.inGame && mergedCtx.gameId ? `game:${mergedCtx.gameId}` : 'hub'));
    if (reset) histories.delete(key);
    const hist = histories.get(key) || [];

    const hasActions = typeof runAction === 'function';
    const sysPrompt = buildSystemPrompt({ context: mergedCtx, fastMode: cfg.fastMode, lang: getLang(), hasActions, memories: cfg.memories });
    const messages = [
      { role: 'system', content: sysPrompt },
      ...hist.slice(-MAX_HISTORY_MSGS),
      { role: 'user', content: userPrompt }
    ];

    const reqId = String(requestId || `ai-${Date.now()}`);
    const controller = new AbortController();
    activeChat = { requestId: reqId, controller };
    const startedAt = Date.now();
    const keepAlive = mergedCtx.inGame || inGame ? '1m' : '5m';
    const executedActions = [];

    try {
      const first = await callOllamaChat({
        model,
        messages,
        tools: hasActions ? ORBITALS_TOOLS : null,
        keepAlive,
        controller,
        emitStream: true,
        reqId,
        scopeKey: key
      });

      let finalAnswer = first.answer;
      let evalCount = first.evalCount;
      let evalDurationNs = first.evalDurationNs;

      const pendingCalls = [];
      for (const tc of first.toolCalls) {
        const fn = tc && tc.function;
        if (!fn || !fn.name) continue;
        let args = fn.arguments || {};
        if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
        pendingCalls.push({ name: String(fn.name), args });
      }
      if (!pendingCalls.length && hasActions) {
        const fb = parseFallbackActionTag(first.answer);
        if (fb) pendingCalls.push(fb);
      }

      if (pendingCalls.length) {
        const followMessages = [...messages];
        if (first.toolCalls.length) {
          followMessages.push({ role: 'assistant', content: first.answer || '', tool_calls: first.toolCalls });
        }
        for (const call of pendingCalls.slice(0, 3)) {
          const result = await executeTool(call.name, call.args);
          executedActions.push({ name: call.name, args: call.args, result });
          followMessages.push({
            role: 'tool',
            name: call.name,
            content: JSON.stringify(result || {})
          });
        }
        const second = await callOllamaChat({
          model,
          messages: followMessages,
          tools: null,
          keepAlive,
          controller,
          emitStream: true,
          reqId,
          scopeKey: key
        });
        finalAnswer = second.answer || finalAnswer;
        evalCount = second.evalCount || evalCount;
        evalDurationNs = second.evalDurationNs || evalDurationNs;
      }

      onChunk({ requestId: reqId, scopeKey: key, delta: '', text: finalAnswer, done: true, executedActions });

      const nextHist = [...hist, { role: 'user', content: userPrompt }, { role: 'assistant', content: finalAnswer }].slice(-MAX_HISTORY_MSGS);
      histories.set(key, nextHist);

      const durationMs = Date.now() - startedAt;
      const tokensPerSec = evalCount > 0 && evalDurationNs > 0
        ? Math.round((evalCount / (evalDurationNs / 1e9)) * 10) / 10
        : 0;
      return { ok: true, requestId: reqId, scopeKey: key, model, answer: finalAnswer, executedActions, durationMs, tokensPerSec, history: nextHist };
    } catch (e) {
      const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e.message)));
      const error = aborted ? 'Resposta cancelada.' : String((e && e.message) || 'Falha ao falar com o Ollama.');
      onChunk({ requestId: reqId, scopeKey: key, delta: '', text: '', done: true, error });
      return { ok: false, error };
    } finally {
      if (activeChat && activeChat.requestId === reqId) activeChat = null;
    }
  }

  function dispose() {
    cancelPull();
    if (activeChat) { try { activeChat.controller.abort(); } catch {} activeChat = null; }
  }

  return {
    getStatus,
    saveConfig,
    addMemory,
    removeMemory,
    clearMemories,
    startServer,
    triggerVoiceDictation,
    ask,
    clearHistory,
    getHistory,
    pullModel,
    cancelPull,
    unloadModel,
    loadModel,
    onGameStart,
    onGameEnd,
    dispose
  };
}

module.exports = {
  DEFAULT_HOST,
  MODEL_CATALOG,
  ORBITALS_TOOLS,
  sanitizeHost,
  isLocalHost,
  sameModelName,
  fitForVram,
  recommendCatalog,
  pickBestInstalled,
  cleanConfig,
  parseFallbackActionTag,
  buildSystemPrompt,
  createOllamaAssistant
};
