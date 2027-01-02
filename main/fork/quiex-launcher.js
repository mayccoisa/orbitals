'use strict';
// [FORK] Integração do Quiex Launcher como biblioteca conhecida no Orbitals.
// Reconhece automaticamente a pasta do Quiex Launcher (ou pasta escolhida pelo usuário),
// lê catalogo.json, deste-pc.json (com %VAR% e curinga * para a versão mais nova) e dados.json
// (%APPDATA%\Quiex Launcher), importa artes (capa.jpg, fundo.jpg, icone.png, logo.png) e
// permite iniciar cada jogo em desenvolvimento diretamente pelo Orbitals.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const fsx = require('./util/fsx');

const POLL_MS = 3 * 60 * 1000;
const SKIP_EXE_RE = /(unins|uninstall|crash|reporter|redist|vcredist|dxsetup|updater|setup|install)/i;

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'game';
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function expandEnv(raw, env = process.env) {
  return str(raw, 1000).replace(/%([^%]+)%/g, (m, k) => {
    if (!env) return m;
    const hit = Object.keys(env).find(x => x.toLowerCase() === k.toLowerCase());
    return hit ? String(env[hit]) : m;
  });
}

function resolveWildcardDir(rawPath, env = process.env) {
  const expanded = expandEnv(rawPath, env);
  if (!expanded) return '';
  const norm = path.win32.normalize(expanded);
  if (!norm.includes('*')) return norm;
  const parent = path.win32.dirname(norm);
  const pattern = path.win32.basename(norm);
  const prefix = pattern.split('*')[0].toLowerCase();
  try {
    const entries = fs.readdirSync(parent, { withFileTypes: true })
      .filter(e => e.isDirectory() && e.name.toLowerCase().startsWith(prefix))
      .map(e => {
        const full = path.join(parent, e.name);
        let mtime = 0;
        try { mtime = fs.statSync(full).mtimeMs; } catch {}
        return { name: e.name, full, mtime };
      });
    if (!entries.length) return '';
    entries.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' }) || b.mtime - a.mtime);
    return entries[0].full;
  } catch {
    return '';
  }
}

function defaultRoots(appDataDir = '', env = process.env) {
  const out = [];
  if (env && env.ORBITALS_QUIEX_DIR) out.push(path.resolve(env.ORBITALS_QUIEX_DIR));
  // Em ambiente de teste isolado (ORBITALS_DATA_DIR), não vazar a pasta real do host
  if (env && env.ORBITALS_DATA_DIR && !env.ORBITALS_QUIEX_DIR) return out;
  out.push('C:\\Game Developer\\Launcher');
  if (env && env.LOCALAPPDATA) {
    out.push(path.join(env.LOCALAPPDATA, 'Programs', 'Quiex Launcher'));
    out.push(path.join(env.LOCALAPPDATA, 'Quiex Launcher'));
  }
  if (appDataDir) out.push(path.join(appDataDir, 'Quiex Launcher'));
  return [...new Set(out.filter(Boolean))];
}

function locateQuiexFiles(rootDir) {
  if (!rootDir) return { root: '', catalogFile: '', pcFile: '', artDir: '', exeFile: '' };
  const r = path.resolve(rootDir);
  const catalogCands = [
    path.join(r, 'Launcher deste PC', 'catalogo.json'),
    path.join(r, 'app', 'catalogo.json'),
    path.join(r, 'catalogo.json')
  ];
  const pcCands = [
    path.join(r, 'deste-pc.json'),
    path.join(r, 'Launcher deste PC', 'deste-pc.json'),
    path.join(path.dirname(r), 'deste-pc.json')
  ];
  const artCands = [
    path.join(r, 'Launcher deste PC', 'arte'),
    path.join(r, 'app', 'arte'),
    path.join(r, 'arte')
  ];
  const exeCands = [
    path.join(r, 'Launcher deste PC', 'Quiex Launcher.exe'),
    path.join(r, 'Quiex Launcher.exe')
  ];
  const firstExisting = list => list.find(p => { try { return fs.existsSync(p); } catch { return false; } }) || '';
  return {
    root: r,
    catalogFile: firstExisting(catalogCands),
    pcFile: firstExisting(pcCands),
    artDir: firstExisting(artCands),
    exeFile: firstExisting(exeCands)
  };
}

async function pickInstalledExe(dir) {
  if (!dir) return '';
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    const exes = entries
      .filter(e => e.isFile() && /\.exe$/i.test(e.name) && !SKIP_EXE_RE.test(e.name))
      .map(e => path.join(dir, e.name));
    if (exes.length) return exes[0];
  } catch {}
  return '';
}

function collectArt(artDir, id) {
  if (!artDir || !id) return {};
  const dir = path.join(artDir, id);
  const check = f => {
    const full = path.join(dir, f);
    try { return fs.existsSync(full) ? full : ''; } catch { return ''; }
  };
  const front = check('capa.jpg') || check('capa.png') || check('capa.webp');
  const hero = check('fundo.jpg') || check('fundo.png') || check('fundo.webp');
  const icon = check('icone.png') || check('icone.ico') || check('icone.jpg');
  const logo = check('logo.png') || check('logo.webp');
  const shots = [];
  for (let i = 1; i <= 5; i++) {
    const s = check(`foto${i}.jpg`) || check(`foto${i}.png`);
    if (s) shots.push(s);
  }
  return { front, hero, icon, logo, shots };
}

function detectRoot(customDir = '', appDataDir = '', env = process.env) {
  const list = customDir ? [path.resolve(customDir)] : defaultRoots(appDataDir, env);
  for (const cand of list) {
    const loc = locateQuiexFiles(cand);
    if (loc.catalogFile || loc.pcFile || loc.exeFile) return loc;
  }
  return { root: customDir ? path.resolve(customDir) : '', catalogFile: '', pcFile: '', artDir: '', exeFile: '' };
}

async function readQuiexLibrary({ customDir = '', appDataDir = '', env = process.env } = {}) {
  const loc = detectRoot(customDir, appDataDir, env);
  const dadosFile = appDataDir ? path.join(appDataDir, 'Quiex Launcher', 'dados.json') : '';
  const dados = plain(dadosFile ? await fsx.readJson(dadosFile, null) : null);
  const defaultGamesDir = (env && env.LOCALAPPDATA) ? path.join(env.LOCALAPPDATA, 'Quiex Launcher', 'Jogos') : '';
  const installedBase = str(dados.pastaJogos, 1000) || defaultGamesDir;

  const catalogRaw = plain(loc.catalogFile ? await fsx.readJson(loc.catalogFile, null) : null);
  const pcRaw = plain(loc.pcFile ? await fsx.readJson(loc.pcFile, null) : null);
  const catalogList = Array.isArray(catalogRaw.jogos) ? catalogRaw.jogos : [];
  const catById = new Map(catalogList.filter(j => j && typeof j.id === 'string').map(j => [j.id, j]));

  const allIds = [...new Set([
    ...catalogList.map(j => j && j.id).filter(Boolean),
    ...Object.keys(pcRaw)
  ])];

  const games = [];
  const seen = new Set();
  for (const rawId of allIds) {
    const cat = plain(catById.get(rawId));
    if (String(cat.etapa || '').toLowerCase() === 'ideia') continue;
    const pc = plain(pcRaw[rawId]);
    let dir = '';
    let exe = '';
    let args = '';
    let openUrl = '';

    if (pc.pasta || pc.exe) {
      dir = resolveWildcardDir(pc.pasta, env);
      const rawExe = expandEnv(pc.exe, env);
      if (rawExe) {
        const candidate = path.win32.isAbsolute(rawExe) ? path.win32.normalize(rawExe) : (dir ? path.win32.normalize(path.win32.join(dir, rawExe)) : '');
        if (candidate && await fsx.isFile(candidate)) exe = candidate;
      }
      if (!exe && dir) exe = await pickInstalledExe(dir);
      args = str(pc.args, 1000);
      openUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(str(pc.abrir, 300)) ? str(pc.abrir, 300) : '';
    }

    // Fallback: jogo instalado pelo Quiex Launcher na pastaJogos (ex.: ROG Ally / outro PC)
    if (!exe && installedBase) {
      const folderName = str(cat.pasta, 120) || rawId;
      const instDir = path.join(installedBase, folderName);
      const foundExe = await pickInstalledExe(instDir);
      if (foundExe) {
        dir = instDir;
        exe = foundExe;
      }
    }

    if (!exe) continue;
    const id = 'quiex-' + slug(rawId);
    if (seen.has(id)) continue;
    seen.add(id);

    const art = collectArt(loc.artDir, rawId);
    const title = str(cat.nome, 120) || str(cat.pasta, 120) || rawId;
    const genres = Array.isArray(cat.categorias) ? cat.categorias.map(x => str(x, 60)).filter(Boolean).slice(0, 4) : [];
    const etapa = str(cat.etapa, 40);

    games.push({
      id,
      source: 'quiex',
      key: rawId,
      title,
      dir: dir || path.dirname(exe),
      exe,
      args,
      openUrl,
      etapa,
      artFiles: art,
      info: {
        summary: str(cat.descricao || cat.frase, 600),
        tagline: str(cat.frase, 200),
        genres: genres.join(', '),
        developer: 'Quiex',
        publisher: str(cat.ficha, 140) || (etapa === 'movimento' ? 'Beta de movimentação' : etapa === 'beta' ? 'Beta' : 'Em desenvolvimento'),
        shots: art.shots || []
      }
    });
  }

  games.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  return {
    ok: !!(loc.catalogFile || loc.pcFile || loc.exeFile || games.length),
    root: loc.root,
    artDir: loc.artDir,
    exeFile: loc.exeFile,
    games
  };
}

function createQuiexLauncher({
  dataDir = '', appDataDir = '', log = () => {}, onChanged = () => {},
  env = process.env, setTimer = setInterval, clearTimer = clearInterval
} = {}) {
  const cfgFile = dataDir ? path.join(dataDir, 'quiex-launcher.json') : '';
  let cfg = { dir: '', enabled: true };
  let cfgLoaded = false;
  let games = [];
  let resolvedRoot = '';
  let resolvedArtDir = '';
  let resolvedExe = '';
  let timer = null;
  let stopped = false;

  async function loadCfg() {
    if (cfgLoaded) return cfg;
    cfgLoaded = true;
    if (cfgFile) {
      const raw = plain(await fsx.readJson(cfgFile, null));
      cfg = { dir: str(raw.dir, 1000), enabled: raw.enabled !== false };
    }
    return cfg;
  }

  async function saveCfg() {
    if (!cfgFile) return;
    await fsx.writeJsonAtomic(cfgFile, cfg, true).catch(e => log('[fork:quiex] save:', e.message));
  }

  async function refresh() {
    if (stopped) return false;
    await loadCfg();
    if (!cfg.enabled) {
      const had = games.length > 0;
      games = [];
      if (had) onChanged();
      return had;
    }
    const r = await readQuiexLibrary({ customDir: cfg.dir, appDataDir, env });
    const prevSig = games.map(g => `${g.id}:${g.exe}`).join('|');
    games = r.games;
    resolvedRoot = r.root || cfg.dir || '';
    resolvedArtDir = r.artDir || '';
    resolvedExe = r.exeFile || '';
    const nextSig = games.map(g => `${g.id}:${g.exe}`).join('|');
    if (games.length) log(`[fork:quiex] ${games.length} jogos do Quiex Launcher em ${resolvedRoot}`);
    if (nextSig !== prevSig) {
      onChanged();
      return true;
    }
    return false;
  }

  async function setDir(dir) {
    await loadCfg();
    cfg.dir = str(dir, 1000);
    cfg.enabled = true;
    await saveCfg();
    await refresh();
    return getState();
  }

  async function removeDir() {
    await loadCfg();
    cfg.dir = '';
    cfg.enabled = false;
    await saveCfg();
    games = [];
    onChanged();
    return getState();
  }

  function getState() {
    return {
      ok: true,
      enabled: cfg.enabled,
      customDir: cfg.dir,
      root: resolvedRoot,
      found: !!(resolvedRoot && (resolvedExe || games.length)),
      games: games.length,
      titles: games.map(g => g.title)
    };
  }

  return {
    refresh,
    setDir,
    removeDir,
    getState,
    entries: () => games.slice(),
    artRoots: () => (resolvedArtDir ? [resolvedArtDir] : []),
    start() {
      stopped = false;
      if (!timer) {
        timer = setTimer(() => { refresh().catch(e => log('[fork:quiex] ciclo:', e.message)); }, POLL_MS);
        if (timer && timer.unref) timer.unref();
      }
      return refresh();
    },
    stop() {
      stopped = true;
      if (timer) { clearTimer(timer); timer = null; }
    }
  };
}

module.exports = {
  createQuiexLauncher,
  readQuiexLibrary,
  resolveWildcardDir,
  expandEnv,
  locateQuiexFiles
};
