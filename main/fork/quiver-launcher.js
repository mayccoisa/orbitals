'use strict';
// [FORK] Integração com o Quiver Launcher (com.quiverlauncher.app) como biblioteca conhecida.
// Lê jogos instalados (installs.json + library.json + catalog.json + apps-folder.json + .quiver-version),
// resolve caminhos portáteis, traz capas/metadados, verifica atualizações (GitHub + catálogo verificado)
// e grava atualizações feitas pelo Orbitals preservando o Quiver aberto (quiver-own.json -> flush ao fechar).

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const fsx = require('./util/fsx');
const remote = require('./recomp-remote');

const execFileAsync = promisify(execFile);
const POLL_MS = 5 * 60 * 1000;
const REREAD_MS = 30 * 60 * 1000;
const MAX_GAMES = 2000;
const SKIP_EXE_RE = /(unins|uninstall|crash|reporter|redist|vcredist|dxsetup|updater|setup|install)/i;

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'game';
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function defaultRoot(appDataDir = '', env = process.env) {
  if (env && env.ORBITALS_QUIVER_DIR) return path.resolve(env.ORBITALS_QUIVER_DIR);
  const candidates = [];
  if (appDataDir) candidates.push(path.join(appDataDir, 'com.quiverlauncher.app'));
  if (env && env.LOCALAPPDATA) {
    candidates.push(path.join(env.LOCALAPPDATA, 'Programs', 'Quiver Launcher', 'data'));
    candidates.push(path.join(env.LOCALAPPDATA, 'Quiver Launcher', 'data'));
  }
  if (env && env.ProgramFiles) {
    candidates.push(path.join(env.ProgramFiles, 'Quiver Launcher', 'data'));
  }
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'installs.json')) || fs.existsSync(path.join(dir, 'library.json'))) return dir;
    } catch {}
  }
  return appDataDir ? path.join(appDataDir, 'com.quiverlauncher.app') : '';
}

function portableBase(root) {
  if (!root) return '';
  if (path.basename(root).toLowerCase() === 'data') {
    const parent = path.dirname(root);
    try { if (fs.existsSync(path.join(parent, 'portable.txt'))) return parent; } catch {}
  }
  return root;
}

function resolvePortablePath(raw, root) {
  const s = str(raw, 1000);
  if (!s) return '';
  if (path.win32.isAbsolute(s) && !/^[/\\](?![/\\])/.test(s)) return path.win32.normalize(s);
  const base = portableBase(root) || root;
  if (!base) return s;
  if (/^[/\\](?![/\\])/.test(s)) {
    const drive = path.win32.parse(base).root || 'C:\\';
    return path.win32.normalize(path.win32.join(drive, s.slice(1)));
  }
  if (s === '.' || s.startsWith('./') || s.startsWith('.\\') || s.startsWith('../') || s.startsWith('..\\')) {
    return path.win32.normalize(path.win32.resolve(base, s));
  }
  return path.win32.normalize(path.win32.join(base, s));
}

function extractGithubRepo(id, libItem, catEntry) {
  const candidates = [
    catEntry && (catEntry.repository || catEntry.repo),
    libItem && libItem.custom && (libItem.custom.repository || libItem.custom.repo),
    libItem && libItem.repo,
    id
  ];
  for (const c of candidates) {
    let s = str(c, 260);
    if (!s) continue;
    s = s.replace(/^github:/i, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
    if (remote.validRepo(s)) return s;
  }
  return '';
}

function indexByIdOrSlug(raw) {
  const map = new Map();
  const list = Array.isArray(raw)
    ? raw
    : (raw && Array.isArray(raw.items) ? raw.items : (raw && typeof raw === 'object' ? Object.entries(raw).map(([k, v]) => ({ id: k, ...(plain(v)) })) : []));
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id === 'string' && item.id) map.set(item.id, item);
    if (typeof item.slug === 'string' && item.slug && !map.has(item.slug)) map.set(item.slug, item);
  }
  return map;
}

async function resolveExe(dir, inst) {
  const tried = [];
  const tryRel = raw => {
    const s = str(raw, 1000);
    if (!s) return '';
    return path.win32.isAbsolute(s) ? path.win32.normalize(s) : path.win32.normalize(path.win32.join(dir, s));
  };
  const launchProg = inst.launch && typeof inst.launch === 'object' ? inst.launch.program : '';
  if (launchProg) tried.push(tryRel(launchProg));
  if (inst.program) tried.push(tryRel(inst.program));
  if (Array.isArray(inst.executables)) {
    for (const e of inst.executables) tried.push(tryRel(e));
  }
  for (const cand of tried) {
    if (!cand || !/\.exe$/i.test(cand)) continue;
    if (await fsx.isFile(cand)) return cand;
  }
  // fallback: busca 1 nível na pasta do jogo
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    const exes = entries
      .filter(e => e.isFile() && /\.exe$/i.test(e.name) && !SKIP_EXE_RE.test(e.name))
      .map(e => path.join(dir, e.name));
    if (exes.length) return exes[0];
  } catch {}
  return '';
}

async function readVersionFile(dir) {
  try {
    const txt = await fsp.readFile(path.join(dir, '.quiver-version'), 'utf8');
    return str(txt.split(/\r?\n/)[0], 60);
  } catch {
    return '';
  }
}

function pickCover(libItem, catEntry, root) {
  const ov = plain(libItem && libItem.overrides);
  const art = plain(libItem && libItem.art);
  const cat = plain(catEntry);
  const libArt = plain(cat.libraryArt);
  const catArt = plain(cat.artwork);
  const raw = str(ov.cover || art.cover || libArt.cover || catArt.cover || cat.cover, 600);
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const resolved = resolvePortablePath(raw, root);
  return resolved;
}

async function readQuiverLibrary(root) {
  if (!root) return { ok: false, reason: 'sem pasta', appsDir: '', games: [] };
  const installsFile = path.join(root, 'installs.json');
  const installsRaw = await fsx.readJson(installsFile, null);
  if (!installsRaw || typeof installsRaw !== 'object' || Array.isArray(installsRaw)) {
    return { ok: false, reason: 'installs.json ausente ou inválido', appsDir: '', games: [] };
  }
  const appsCfg = plain(await fsx.readJson(path.join(root, 'apps-folder.json'), null));
  const appsDir = appsCfg.path ? resolvePortablePath(appsCfg.path, root) : path.join(root, 'apps');
  const libRaw = await fsx.readJson(path.join(root, 'library.json'), []);
  const catRaw = await fsx.readJson(path.join(root, 'catalog.json'), {});
  const libMap = indexByIdOrSlug(libRaw);
  const catMap = indexByIdOrSlug(catRaw);

  const games = [];
  const seen = new Set();
  for (const [key, rawInst] of Object.entries(installsRaw).slice(0, MAX_GAMES)) {
    const inst = plain(rawInst);
    const libItem = libMap.get(key) || null;
    if (libItem && libItem.removed) continue;
    const catEntry = catMap.get(key) || (libItem && libItem.slug ? catMap.get(libItem.slug) : null) || null;

    let dir = '';
    if (inst.dir) dir = resolvePortablePath(inst.dir, root);
    else if (inst.folder) dir = path.win32.normalize(path.win32.join(appsDir, str(inst.group, 120), str(inst.folder, 240)));
    if (!dir) continue;

    const exe = await resolveExe(dir, inst);
    if (!exe) continue;

    const id = 'qv-' + slug(key);
    if (seen.has(id)) continue;
    seen.add(id);

    const diskVer = await readVersionFile(dir);
    const version = diskVer || str(inst.version, 60);
    const ov = plain(libItem && libItem.overrides);
    const custom = plain(libItem && libItem.custom);
    const title = str(ov.name || custom.name || (catEntry && catEntry.name) || inst.folder || key, 120);
    const repo = extractGithubRepo(key, libItem, catEntry);
    const cover = pickCover(libItem, catEntry, root);
    const consoles = (Array.isArray(ov.consoles) && ov.consoles.length ? ov.consoles : (catEntry && Array.isArray(catEntry.consoles) ? catEntry.consoles : [])).map(x => str(x, 60)).filter(Boolean).slice(0, 4);
    const tags = (Array.isArray(ov.tags) && ov.tags.length ? ov.tags : (catEntry && Array.isArray(catEntry.tags) ? catEntry.tags : [])).map(x => str(x, 60)).filter(Boolean).slice(0, 4);
    const verified = plain(catEntry && catEntry.verified);
    const launchArgs = inst.launch && typeof inst.launch === 'object'
      ? (Array.isArray(inst.launch.args) ? inst.launch.args.join(' ') : str(inst.launch.args, 1000))
      : '';
    const updatable = !inst.local && !inst.installer && !inst.setup && !!repo;

    games.push({
      id,
      source: 'recomp',
      launcher: 'quiver',
      key,
      title,
      dir,
      exe,
      args: launchArgs,
      repo,
      version,
      tag: version,
      asset: str(inst.filename, 240),
      updatable,
      catalogLatest: str(verified.version, 60),
      playedSecs: num(inst.playTime),
      lastPlayed: num(inst.lastPlayed),
      updatedAt: num(inst.updatedAt || inst.installedAt),
      catalog: {
        cover,
        platforms: consoles,
        genres: tags,
        released: str(catEntry && catEntry.released, 10),
        blurb: str(catEntry && (catEntry.summary || catEntry.description), 400)
      }
    });
  }
  games.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  return { ok: true, reason: '', appsDir, games };
}

async function defaultIsQuiverRunning() {
  if (process.platform !== 'win32') return false;
  try {
    const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 });
    return /quiver[- ]?launcher\.exe/i.test(String(stdout || ''));
  } catch {
    return true;
  }
}

async function patchInstallsJson(installsFile, patches, now = Date.now) {
  const raw = (await fsp.readFile(installsFile, 'utf8')).replace(/^\uFEFF/, '');
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  const done = [];
  for (const [key, p] of patches) {
    if (!Object.prototype.hasOwnProperty.call(data, key) || !data[key] || typeof data[key] !== 'object') continue;
    const entry = data[key];
    if (p.version || p.tag) entry.version = p.version || p.tag;
    if (p.asset) entry.filename = p.asset;
    if (p.sha256) entry.checksum = `sha256:${p.sha256}`;
    entry.updatedAt = now();
    done.push(key);
  }
  if (!done.length) return done;
  await fsp.writeFile(`${installsFile}.orbitals.bak`, raw, 'utf8');
  await fsx.writeJsonAtomic(installsFile, data, true);
  return done;
}

function createQuiverLauncher({
  root = '', dataDir = '', log = () => {}, onChanged = () => {}, notify = () => {},
  fetchFn = null, isGameRunning = () => false, launch = null, now = Date.now,
  setTimer = setInterval, clearTimer = clearInterval, env = process.env,
  isLauncherRunning = defaultIsQuiverRunning
} = {}) {
  const installsFile = root ? path.join(root, 'installs.json') : '';
  const stateFile = dataDir ? path.join(dataDir, 'quiver-state.json') : '';
  const ownFile = dataDir ? path.join(dataDir, 'quiver-own.json') : '';
  const coverDir = dataDir ? path.join(dataDir, 'quiver-covers') : '';

  let games = [];
  let appsDir = '';
  let stamp = '';
  let readAt = 0;
  let busy = null;
  let remoteBusy = null;
  let coversBusy = null;
  let timer = null;
  let saveTimer = null;
  let stopped = false;
  let state = null;
  let ownPending = null; // Map(key -> { tag, version, asset, sha256, from, at })

  async function loadState() {
    if (state) return state;
    const raw = stateFile ? await fsx.readJson(stateFile, null) : null;
    const st = { gh: {}, notified: {}, covers: {} };
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(st)) {
        if (raw[k] && typeof raw[k] === 'object' && !Array.isArray(raw[k])) st[k] = raw[k];
      }
    }
    state = state || st;
    return state;
  }

  async function loadOwn() {
    if (ownPending) return ownPending;
    const raw = plain(ownFile ? await fsx.readJson(ownFile, null) : null);
    ownPending = new Map(Object.entries(plain(raw.installs)).filter(([, v]) => v && typeof v.tag === 'string'));
    return ownPending;
  }

  async function saveOwn() {
    if (!ownFile || !ownPending) return;
    await fsx.writeJsonAtomic(ownFile, { installs: Object.fromEntries(ownPending) }, true).catch(e => log('[fork:quiver] own save:', e.message));
  }

  function writeState() {
    return fsx.writeJsonAtomic(stateFile, state).catch(e => log('[fork:quiver] estado não gravado:', e.message));
  }

  function saveSoon() {
    if (!stateFile || saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; writeState(); }, 1500);
    if (saveTimer.unref) saveTimer.unref();
  }

  function releasesOf(g) {
    const gh = state && g.repo ? state.gh[g.repo] : null;
    return gh && Array.isArray(gh.releases) ? { at: gh.at || 0, releases: gh.releases } : { at: (gh && gh.at) || 0, releases: [] };
  }

  function compareGame(g) {
    const { releases } = releasesOf(g);
    if (releases.length) return remote.compare(g.tag, g.updatedAt, releases, g.version);
    if (g.catalogLatest && g.version) {
      const a = String(g.version).replace(/^v/i, '').trim();
      const b = String(g.catalogLatest).replace(/^v/i, '').trim();
      if (a && b && a !== b) return { latest: g.catalogLatest, update: g.updatable };
    }
    return { latest: '', update: false };
  }

  function view(g) {
    const { latest, update } = compareGame(g);
    const c = state && state.covers[g.id];
    const cachedCover = c && c.f && coverDir ? path.join(coverDir, c.f) : '';
    const localCover = g.catalog && g.catalog.cover && !/^https?:\/\//i.test(g.catalog.cover) ? g.catalog.cover : '';
    return {
      ...g,
      latest,
      update: !!(update && g.updatable),
      coverFile: cachedCover || localCover || ''
    };
  }

  function announce() {
    if (!state) return;
    const fresh = games.map(view).filter(g => g.update && g.latest && state.notified[g.id] !== g.latest);
    if (!fresh.length) return;
    for (const g of fresh) state.notified[g.id] = g.latest;
    saveSoon();
    try { notify({ kind: 'many', games: fresh }); } catch (e) { log('[fork:quiver] aviso:', e.message); }
  }

  async function flushOwn() {
    const map = await loadOwn();
    if (!map.size || !installsFile) return 0;
    let running = true;
    try { running = await isLauncherRunning(); } catch { running = true; }
    if (running) return 0;
    const done = await patchInstallsJson(installsFile, [...map.entries()], now).catch(() => []);
    if (done.length) {
      for (const k of done) map.delete(k);
      await saveOwn();
    }
    return done.length;
  }

  async function recordUpdate(game, patch) {
    const map = await loadOwn();
    const ver = str(patch.version || patch.tag, 60);
    // Atualiza .quiver-version na pasta do jogo imediatamente
    if (game.dir && ver) {
      await fsp.writeFile(path.join(game.dir, '.quiver-version'), ver + '\n', 'utf8').catch(() => {});
    }
    const next = {
      tag: str(patch.tag || ver, 60),
      version: ver,
      asset: str(patch.asset, 240),
      sha256: str(patch.sha256, 80),
      from: game.tag || game.version || '',
      at: now()
    };
    let running = true;
    try { running = await isLauncherRunning(); } catch { running = true; }
    if (!running && installsFile) {
      const patched = await patchInstallsJson(installsFile, [[game.key, next]], now).catch(() => []);
      if (patched.length) {
        if (map.delete(game.key)) await saveOwn();
        return true;
      }
    }
    map.set(game.key, next);
    await saveOwn();
    return true;
  }

  async function refresh({ force = false } = {}) {
    if (!installsFile || stopped) return false;
    if (busy && !force) return busy;
    while (busy) await busy;
    busy = (async () => {
      await loadState();
      await flushOwn();
      let st = null;
      try { st = await fsp.stat(installsFile); } catch {
        if (games.length) { games = []; stamp = ''; onChanged(); return true; }
        return false;
      }
      const next = `${st.size}:${Math.floor(st.mtimeMs)}`;
      if (next === stamp && !force && now() - readAt < REREAD_MS) return false;
      try {
        const r = await readQuiverLibrary(root);
        if (stopped) return false;
        stamp = next;
        readAt = now();
        if (!r.ok) {
          if (games.length) { games = []; onChanged(); }
          return false;
        }
        const ownMap = await loadOwn();
        const bare = v => String(v || '').replace(/^v/i, '').trim();
        for (const g of r.games) {
          const o = ownMap.get(g.key);
          if (!o) continue;
          if (bare(g.tag) === bare(o.from) || bare(g.tag) === bare(o.tag) || bare(g.tag) === bare(o.version)) {
            g.tag = o.tag;
            g.version = o.version || o.tag;
            if (o.asset) g.asset = o.asset;
            g.updatedAt = Math.max(g.updatedAt || 0, o.at || 0);
          } else {
            ownMap.delete(g.key);
            await saveOwn();
          }
        }
        games = r.games;
        appsDir = r.appsDir;
        const ups = games.map(view).filter(g => g.update).length;
        if (games.length) log(`[fork:quiver] ${games.length} jogos do Quiver Launcher (${ups} com atualização)`);
        announce();
        onChanged();
        return true;
      } catch (e) {
        log('[fork:quiver] falha ao ler biblioteca do Quiver:', e.message);
        return false;
      }
    })();
    try { return await busy; } finally { busy = null; }
  }

  async function checkRemote({ max = 30 } = {}) {
    if (!fetchFn || stopped) return 0;
    if (remoteBusy) return remoteBusy;
    remoteBusy = (async () => {
      await loadState();
      const due = [...new Set(games.filter(g => g.updatable && remote.validRepo(g.repo) && now() - releasesOf(g).at > remote.STALE_MS).map(g => g.repo))].slice(0, max);
      let asked = 0, rate = false;
      const work = async () => {
        while (due.length && !rate && !stopped && !isGameRunning()) {
          const repo = due.shift();
          const prev = state.gh[repo] || {};
          const res = await remote.fetchReleases(fetchFn, repo, prev.etag);
          asked++;
          if (res.r === 'rate') { rate = true; break; }
          if (res.r === 'ok') state.gh[repo] = { etag: res.etag, at: now(), releases: res.releases };
          else if (res.r === 'same' || res.r === 'bad') state.gh[repo] = { ...prev, at: now() };
          if (res.low) rate = true;
        }
      };
      await Promise.all([work(), work()]);
      if (asked) { saveSoon(); announce(); onChanged(); }
      return asked;
    })();
    try { return await remoteBusy; } finally { remoteBusy = null; }
  }

  async function syncCovers({ max = 40 } = {}) {
    if (!fetchFn || !coverDir || stopped) return 0;
    if (coversBusy) return coversBusy;
    coversBusy = (async () => {
      await loadState();
      const due = games.filter(g => g.catalog && /^https?:\/\//i.test(g.catalog.cover) && (!state.covers[g.id] || state.covers[g.id].url !== g.catalog.cover)).slice(0, max);
      let got = 0, tried = 0;
      const work = async () => {
        while (due.length && !stopped && !isGameRunning()) {
          const g = due.shift();
          const res = await remote.fetchCover(fetchFn, g.catalog.cover);
          tried++;
          if (res.r === 'net') continue;
          if (res.r !== 'ok') { state.covers[g.id] = { url: g.catalog.cover, f: '' }; continue; }
          const name = crypto.createHash('sha1').update(g.id).digest('hex').slice(0, 24) + '.' + res.ext;
          const dest = path.join(coverDir, name), tmp = dest + '.tmp';
          try {
            await fsp.mkdir(coverDir, { recursive: true });
            await fsp.writeFile(tmp, res.buf);
            await fsp.rename(tmp, dest);
            state.covers[g.id] = { url: g.catalog.cover, f: name };
            got++;
          } catch {
            await fsp.unlink(tmp).catch(() => {});
          }
        }
      };
      await Promise.all([work(), work()]);
      if (tried) saveSoon();
      if (got) onChanged();
      return got;
    })();
    try { return await coversBusy; } finally { coversBusy = null; }
  }

  async function findLauncher() {
    const L = (env && env.LOCALAPPDATA) || '';
    const P = (env && env.ProgramFiles) || '';
    const base = portableBase(root);
    const cands = [
      base && path.join(base, 'Quiver Launcher.exe'),
      base && path.join(base, 'quiver-launcher.exe'),
      L && path.join(L, 'Programs', 'Quiver Launcher', 'Quiver Launcher.exe'),
      L && path.join(L, 'Quiver Launcher', 'Quiver Launcher.exe'),
      P && path.join(P, 'Quiver Launcher', 'Quiver Launcher.exe')
    ].filter(Boolean);
    for (const c of cands) if (await fsx.isFile(c)) return c;
    return '';
  }

  async function openLauncher() {
    const exe = await findLauncher();
    if (!exe) return { ok: false, error: 'Quiver Launcher não encontrado neste PC.' };
    if (!launch) return { ok: false, error: 'indisponível' };
    await launch(exe);
    return { ok: true };
  }

  async function tick() {
    await refresh();
    await checkRemote();
    await syncCovers();
  }

  return {
    root,
    file: installsFile,
    coverDir,
    refresh,
    checkRemote,
    syncCovers,
    recordUpdate,
    findLauncher,
    openLauncher,
    start() {
      stopped = false;
      if (!timer && installsFile) timer = setTimer(() => { tick().catch(e => log('[fork:quiver] ciclo:', e.message)); }, POLL_MS);
      return tick();
    },
    stop() {
      stopped = true;
      if (timer) { clearTimer(timer); timer = null; }
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (state && stateFile) return writeState(); }
      return Promise.resolve();
    },
    entries(existing = []) {
      if (!games.length) return [];
      const taken = new Set((existing || []).map(g => String((g && g.exe) || '').toLowerCase()).filter(Boolean));
      return games.filter(g => !taken.has(g.exe.toLowerCase())).map(view);
    },
    info(id) {
      const g = games.find(x => x.id === id);
      return g ? view(g) : null;
    },
    releasesFor(id) {
      const g = games.find(x => x.id === id);
      return g ? releasesOf(g).releases : [];
    },
    coverFor(id) {
      const g = games.find(x => x.id === id);
      if (!g) return null;
      const v = view(g);
      return v.coverFile || null;
    },
    libraryDir: () => appsDir
  };
}

module.exports = {
  createQuiverLauncher,
  readQuiverLibrary,
  resolvePortablePath,
  extractGithubRepo,
  defaultRoot
};
