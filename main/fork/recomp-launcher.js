'use strict';
// [FORK] Recompilações: the games RecompLauncher installed (docs/RECOMP-LAUNCHER-PLAN.md, slices 1 and 2).
//
// RecompLauncher (a Tauri app, like Quiver Launcher 4) keeps its library in %APPDATA%\com.recomplauncher.app\library.json
// ("format": 4): settings.library_dir is where it installs, and "installed" has one entry per game with its GitHub repo,
// the tag installed, the game folder ("path") and its program ("exe", relative to the folder or absolute). This module
// only reads it; what Orbitals updated by itself is written by recomp-own.js, never while RecompLauncher is open.
//
// The file is ~9 MB on the owner's PC (it also lists every ROM it found), so it is read and parsed in a worker thread,
// with RecompLauncher's own cache (the releases it last saw, its catalog). The shelf asks for the last list
// synchronously (entries()).
const path = require('path');
const fsp = require('fs/promises');
const { Worker } = require('worker_threads');

const FORMAT = 4;
const MAX_GAMES = 2000;
const POLL_MS = 5 * 60 * 1000; // a stat of one file: cheap; the worker only runs when the file changed (or every 30 min)
const REREAD_MS = 30 * 60 * 1000; // the releases cache changes without touching library.json
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'game';
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

// Where RecompLauncher keeps its data. ORBITALS_RECOMP_DIR points the tests and the isolated test app at a copy.
function defaultRoot(appDataDir) {
  if (process.env.ORBITALS_RECOMP_DIR) return path.resolve(process.env.ORBITALS_RECOMP_DIR);
  return appDataDir ? path.join(appDataDir, 'com.recomplauncher.app') : '';
}

// library.json (already parsed) -> { ok, reason, libraryDir, games, needsSetup }. Pure: no disk.
// A game is playable when its program is an .exe; one still waiting for RecompLauncher's setup (no exe yet, or a .bat)
// goes to needsSetup. One with no exe at all may still be built: readLibrary asks its own manifest (builtProgram).
function parseLibrary(lib) {
  if (!lib || typeof lib !== 'object') return { ok: false, reason: 'not an object', libraryDir: '', games: [], needsSetup: [] };
  if (lib.format !== FORMAT) return { ok: false, reason: `format ${JSON.stringify(lib.format)} (expected ${FORMAT})`, libraryDir: '', games: [], needsSetup: [] };
  const settings = lib.settings && typeof lib.settings === 'object' ? lib.settings : {};
  const installed = lib.installed && typeof lib.installed === 'object' && !Array.isArray(lib.installed) ? lib.installed : {};
  const games = [], needsSetup = [], seen = new Set();
  for (const [key, e] of Object.entries(installed).slice(0, MAX_GAMES)) {
    if (!e || typeof e !== 'object') continue;
    const rawId = str(e.id, 120) || str(key, 120);
    const dir = str(e.path, 1000);
    if (!rawId || !dir || !path.win32.isAbsolute(dir)) continue;
    const id = 'rl-' + slug(rawId);
    if (seen.has(id)) continue;
    seen.add(id);
    const base = {
      id, source: 'recomp', key: rawId, title: str(e.name, 120) || rawId, dir,
      repo: str(e.repo, 200), version: str(e.version, 60) || str(e.tag, 60), tag: str(e.tag, 60),
      asset: str(e.asset, 240), mode: str(e.mode, 40), setUp: str(e.set_up, 60),
      rebuildAfterUpdate: typeof e.rebuild_after_update === 'boolean' ? e.rebuild_after_update : null, // null: never chosen there
      setupInputs: e.setup_inputs && typeof e.setup_inputs === 'object' && !Array.isArray(e.setup_inputs) ? { ...e.setup_inputs } : null,
      prepareOpts: e.prepare_opts && typeof e.prepare_opts === 'object' && !Array.isArray(e.prepare_opts) ? { ...e.prepare_opts } : null,
      playedSecs: num(e.played_secs), lastPlayed: num(e.last_played) * 1000, updatedAt: num(e.updated_at || e.installed_at) * 1000,
      // [start in s, seconds] -> [start in ms, seconds]
      sessions: (Array.isArray(e.sessions) ? e.sessions : []).slice(-500).filter(x => Array.isArray(x) && num(x[0]) && num(x[1])).map(x => [num(x[0]) * 1000, Math.round(num(x[1]))])
    };
    const exeRaw = str(e.exe, 1000);
    const exe = exeRaw ? (path.win32.isAbsolute(exeRaw) ? path.win32.normalize(exeRaw) : path.win32.join(dir, exeRaw)) : '';
    if (!exe || !/\.exe$/i.test(exe)) { needsSetup.push(exeRaw ? { ...base, exeGiven: true } : { ...base, args: str(e.args, 1000) }); continue; }
    games.push({ ...base, exe, args: str(e.args, 1000) });
  }
  return { ok: true, reason: '', libraryDir: str(settings.library_dir, 1000), games, needsSetup };
}

// What RecompLauncher already knows, read from its cache (no network): the releases it last saw for each repository
// (cache/releases/<owner>__<repo>.json, the GitHub API's own answer) and its catalog (cache/pc-catalog.json: cover,
// original platform, genres). A missing or broken file just leaves the field out; the problem goes to `warnings`.
async function enrich(root, games, warnings = []) {
  const { cacheName, trimReleases, validRepo } = require('./recomp-remote');
  const relDir = path.join(root, 'cache', 'releases');
  await Promise.all(games.map(async g => {
    if (!validRepo(g.repo)) return;
    const f = path.join(relDir, cacheName(g.repo) + '.json');
    try {
      const [st, txt] = await Promise.all([fsp.stat(f), fsp.readFile(f, 'utf8')]);
      g.cached = { at: Math.floor(st.mtimeMs), releases: trimReleases(JSON.parse(txt)) };
    } catch (e) { if (e.code !== 'ENOENT') warnings.push(`releases de ${g.repo}: ${e.message}`); }
  }));
  let catalog = null;
  try { catalog = JSON.parse(await fsp.readFile(path.join(root, 'cache', 'pc-catalog.json'), 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') warnings.push(`catálogo: ${e.message}`); }
  const apps = catalog && Array.isArray(catalog.apps) ? catalog.apps : [];
  if (!apps.length) return warnings;
  const byId = new Map(apps.filter(a => a && typeof a.id === 'string').map(a => [a.id, a]));
  for (const g of games) {
    const a = byId.get(g.key);
    if (!a) continue;
    const about = a.about && typeof a.about === 'object' ? a.about : {};
    g.catalog = {
      cover: str(a.cover, 600),
      platforms: (Array.isArray(about.platforms) ? about.platforms : []).map(x => str(x, 60)).filter(Boolean).slice(0, 4),
      genres: (Array.isArray(about.genres) ? about.genres : []).map(x => str(x, 60)).filter(Boolean).slice(0, 4),
      released: str(about.released, 10),
      blurb: str(a.blurb, 400)
    };
  }
  return warnings;
}

// Reads and parses library.json, drops the games whose program is gone (a removed drive, a moved folder) and adds
// what RecompLauncher's cache knows. Runs in the worker (recomp-launcher-worker.js); exported for the tests.
async function readLibrary(file) {
  const lib = JSON.parse((await fsp.readFile(file, 'utf8')).replace(/^﻿/, ''));
  const out = parseLibrary(lib);
  if (!out.ok) return out;
  const missing = [], games = [], waiting = [], unread = [];
  const { addRecipes, builtProgram } = require('./recomp-recipe');
  await Promise.all(out.needsSetup.map(async g => {
    let exe = '';
    try { if (!g.exeGiven) exe = await builtProgram(g); } catch (e) { unread.push(`receita de ${g.title}: ${e.message}`); }
    delete g.exeGiven;
    if (exe) games.push({ ...g, exe }); else waiting.push(g);
  }));
  await Promise.all(out.games.map(async g => {
    try { if ((await fsp.stat(g.exe)).isFile()) { games.push(g); return; } missing.push(g.title); }
    catch (e) { missing.push(e.code === 'ENOENT' || e.code === 'ENOTDIR' ? g.title : `${g.title} (${e.code || e.message})`); }
  }));
  games.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  const warnings = await enrich(path.dirname(file), [...games, ...waiting], unread);
  await addRecipes(games, warnings);
  return { ...out, games, needsSetup: waiting, missing, warnings };
}

function runWorker(file, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const thread = new Worker(path.join(__dirname, 'recomp-launcher-worker.js'), { workerData: { file } });
    const timer = setTimeout(() => { thread.terminate(); reject(new Error('leitura da biblioteca do RecompLauncher excedeu o tempo')); }, timeoutMs);
    thread.once('message', data => { clearTimeout(timer); if (data && data.error) reject(new Error(data.error)); else resolve(data && data.result); });
    thread.once('error', e => { clearTimeout(timer); reject(e); });
    thread.once('exit', code => { clearTimeout(timer); if (code) reject(new Error(`leitura interrompida (${code})`)); });
  });
}

// The manager: the shelf's list (entries, synchronous), the "update available" view, the GitHub check, the catalog
// covers and the notifications. Its own state (GitHub ETags and answers, versions already announced, covers) is
// <userData>/recomp-state.json; covers are <userData>/recomp-covers/<hash>.<ext>.
function createRecompLauncher({
  root = '', dataDir = '', log = () => {}, onChanged = () => {}, onSessions = () => {}, notify = () => {},
  read = runWorker, fetchFn = null, isGameRunning = () => false, launch = null, now = Date.now,
  setTimer = setInterval, clearTimer = clearInterval, env = process.env, extraExe = () => '', isLauncherRunning = undefined
} = {}) {
  const remote = require('./recomp-remote');
  const fsx = require('./util/fsx');
  const crypto = require('crypto');
  const own = require('./recomp-own').createRecompOwn({ dataDir, log, isLauncherRunning, now });
  const { missingInputs } = require('./recomp-recipe');
  const file = root ? path.join(root, 'library.json') : '';
  const stateFile = dataDir ? path.join(dataDir, 'recomp-state.json') : '';
  const coverDir = dataDir ? path.join(dataDir, 'recomp-covers') : '';
  let games = [], needsSetup = [], libraryDir = '', stamp = '', readAt = 0, busy = null, timer = null, stopped = false;
  let state = null, saveTimer = null, remoteBusy = null, coversBusy = null;

  async function loadState() {
    if (state) return state;
    const raw = stateFile ? await fsx.readJson(stateFile, null) : null;
    const st = { gh: {}, notified: {}, covers: {} };
    if (raw && typeof raw === 'object') for (const k of Object.keys(st)) if (raw[k] && typeof raw[k] === 'object' && !Array.isArray(raw[k])) st[k] = raw[k];
    state = state || st; // two callers can await at once: the first one wins
    return state;
  }
  function writeState() { return fsx.writeJsonAtomic(stateFile, state).catch(e => log('[fork:recomp] estado não gravado:', e.message)); }
  function saveSoon() {
    if (!stateFile || saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; writeState(); }, 1500);
    if (saveTimer.unref) saveTimer.unref();
  }

  // the freshest list of releases for a game: RecompLauncher's cache or Orbitals' own GitHub answer
  function releasesOf(g) {
    const gh = state && g.repo ? state.gh[g.repo] : null;
    const c = g.cached;
    if (gh && Array.isArray(gh.releases) && (!c || (gh.at || 0) > c.at)) return { at: gh.at || 0, releases: gh.releases };
    if (c) return { at: Math.max(c.at, (gh && gh.at) || 0), releases: c.releases };
    return { at: (gh && gh.at) || 0, releases: [] };
  }
  function view(g) {
    const { releases } = releasesOf(g), out = g.outside && g.outside.kind ? g.outside : null;
    const pkg = remote.compare(g.tag, g.updatedAt, releases, g.version);
    // a game that runs from outside its package is as old as its own build, whatever the package's tag says
    const { latest, update } = out ? remote.compare(out.version, out.at, releases, out.version) : pkg;
    const missing = missingInputs(g, own.inputsOf(g.key));
    const bare = v => String(v || '').replace(/^v/i, '');
    const rebuild = g.recipe && (out || !g.outside) ? {
      on: own.rebuildOn(g), missing: missing.map(i => ({ id: i.id, label: i.label })),
      stale: !update && (out ? !!out.broken || bare(out.version) !== bare(g.tag) : !!g.setUp && g.setUp !== g.tag)
    } : null;
    const c = state && state.covers[g.id];
    const coverFile = c && c.f && coverDir ? path.join(coverDir, c.f) : '';
    const { sessions, cached, ...rest } = g; // big and only for this module
    return { ...rest, ...(out ? { version: out.version } : {}), latest, update, pkgUpdate: pkg.update, rebuild, played: (sessions || []).length > 0, coverFile };
  }

  // one grouped notification per batch of new versions, so the center isn't flooded with one per game
  function announce() {
    if (!state) return;
    const fresh = games.map(view).filter(g => g.update && g.latest && state.notified[g.id] !== g.latest);
    if (!fresh.length) return;
    for (const g of fresh) state.notified[g.id] = g.latest;
    saveSoon();
    try {
      notify({ kind: 'many', games: fresh });
    } catch (e) { log('[fork:recomp] aviso de atualização falhou:', e.message); }
  }

  async function refresh({ force = false } = {}) {
    if (!file || stopped) return false;
    if (busy && !force) return busy;
    while (busy) await busy; // quem acabou de gravar precisa de uma leitura nova: a que está no meio pode ter lido antes
    busy = (async () => {
      await loadState();
      try { await own.flush(file); } // what was updated with RecompLauncher open goes to its library once it closes
      catch (e) { if (e.code !== 'ENOENT') log('[fork:recomp] library.json não recebeu o que o Orbitals atualizou:', e.message); }
      let st = null;
      try { st = await fsp.stat(file); }
      catch (e) {
        if (e.code !== 'ENOENT') log('[fork:recomp] library.json ilegível:', e.message);
        if (games.length || needsSetup.length) { games = []; needsSetup = []; stamp = ''; onChanged(); return true; }
        return false;
      }
      const next = `${st.size}:${Math.floor(st.mtimeMs)}`;
      if (next === stamp && !force && now() - readAt < REREAD_MS) return false;
      try {
        const r = await read(file);
        if (stopped) return false;
        stamp = next; readAt = now();
        if (!r || !r.ok) { log('[fork:recomp] biblioteca do RecompLauncher ignorada:', r ? r.reason : 'sem resposta'); games = []; needsSetup = []; onChanged(); return true; }
        await own.overlay([...r.games, ...r.needsSetup]);
        games = r.games; needsSetup = r.needsSetup; libraryDir = r.libraryDir;
        const ups = games.map(view).filter(g => g.update).length;
        log(`[fork:recomp] ${games.length} jogos do RecompLauncher (${needsSetup.length} aguardando configuração${r.missing && r.missing.length ? `, ${r.missing.length} sem o programa` : ''}, ${ups} com atualização)`);
        for (const w of (r.warnings || []).slice(0, 5)) log('[fork:recomp] aviso:', w);
        try { onSessions(games.map(g => ({ id: g.id, title: g.title, sessions: g.sessions || [] }))); }
        catch (e) { log('[fork:recomp] sessões do RecompLauncher não importadas:', e.message); }
        announce();
        onChanged();
        return true;
      } catch (e) {
        log('[fork:recomp] falha ao ler a biblioteca do RecompLauncher:', e.message);
        return false;
      }
    })();
    try { return await busy; } finally { busy = null; }
  }

  // P2: repositories whose freshest answer is older than 6 h are asked to GitHub, two at a time, at most 30 a run,
  // never during a game; a rate limit ends the run
  async function checkRemote({ max = 30 } = {}) {
    if (!fetchFn || stopped) return 0;
    if (remoteBusy) return remoteBusy;
    remoteBusy = (async () => {
      await loadState();
      const due = [...new Set(games.filter(g => remote.validRepo(g.repo) && now() - releasesOf(g).at > remote.STALE_MS).map(g => g.repo))].slice(0, max);
      let asked = 0, rate = false;
      const work = async () => {
        while (due.length && !rate && !stopped && !isGameRunning()) {
          const repo = due.shift();
          const prev = state.gh[repo] || {};
          const res = await remote.fetchReleases(fetchFn, repo, prev.etag);
          asked++;
          if (res.r === 'rate') { rate = true; log('[fork:recomp] limite da API do GitHub: a checagem continua mais tarde'); break; }
          if (res.r === 'ok') state.gh[repo] = { etag: res.etag, at: now(), releases: res.releases };
          else if (res.r === 'same' || res.r === 'bad') state.gh[repo] = { ...prev, at: now() }; // bad = gone or private: again in 6 h
          else log('[fork:recomp] GitHub sem resposta para', repo, res.err || '');
          if (res.low && !rate) { rate = true; log('[fork:recomp] consultas do GitHub no fim: o resto fica para a atualização do Orbitals'); }
        }
      };
      await Promise.all([work(), work()]);
      if (asked) { saveSoon(); announce(); onChanged(); }
      return asked;
    })();
    try { return await remoteBusy; } finally { remoteBusy = null; }
  }

  // P5: the catalog cover of each game, downloaded once (again only when the catalog points at another picture)
  async function syncCovers({ max = 40 } = {}) {
    if (!fetchFn || !coverDir || stopped) return 0;
    if (coversBusy) return coversBusy;
    coversBusy = (async () => {
      await loadState();
      const due = games.filter(g => g.catalog && g.catalog.cover && (!state.covers[g.id] || state.covers[g.id].url !== g.catalog.cover)).slice(0, max);
      let got = 0, tried = 0;
      const work = async () => {
        while (due.length && !stopped && !isGameRunning()) {
          const g = due.shift();
          const res = await remote.fetchCover(fetchFn, g.catalog.cover);
          tried++;
          if (res.r === 'net') continue; // offline: tried again next run
          if (res.r !== 'ok') { state.covers[g.id] = { url: g.catalog.cover, f: '' }; continue; }
          const name = crypto.createHash('sha1').update(g.id).digest('hex').slice(0, 24) + '.' + res.ext;
          const dest = path.join(coverDir, name), tmp = dest + '.tmp';
          try {
            await fsp.mkdir(coverDir, { recursive: true });
            await fsp.writeFile(tmp, res.buf);
            await fsp.rename(tmp, dest);
            state.covers[g.id] = { url: g.catalog.cover, f: name };
            got++;
          } catch (e) {
            log('[fork:recomp] capa não gravada:', g.title, e.message);
            await fsp.unlink(tmp).catch(e2 => { if (e2.code !== 'ENOENT') log('[fork:recomp] tmp não removido:', e2.message); });
          }
        }
      };
      await Promise.all([work(), work()]);
      if (tried) saveSoon();
      if (got) { log(`[fork:recomp] ${got} capas do catálogo do RecompLauncher`); onChanged(); }
      return got;
    })();
    try { return await coversBusy; } finally { coversBusy = null; }
  }

  // "Atualizar" / "Configurar no RecompLauncher": opens RecompLauncher itself, found beside its library or in the
  // usual install folders, never a path the screen sent
  async function findLauncher() {
    const L = env.LOCALAPPDATA || '';
    const cands = [
      extraExe(), // [FORK] o que a pessoa apontou no onboarding (D6)
      libraryDir && path.join(libraryDir, 'RecompLauncher', 'recomplauncher.exe'),
      libraryDir && path.join(libraryDir, 'recomplauncher.exe'),
      L && path.join(L, 'Programs', 'RecompLauncher', 'recomplauncher.exe'),
      L && path.join(L, 'RecompLauncher', 'recomplauncher.exe')
    ].filter(Boolean);
    for (const c of cands) if (await fsx.isFile(c)) return c;
    return '';
  }
  async function openLauncher() {
    const exe = await findLauncher();
    if (!exe) return { ok: false, error: 'RecompLauncher não encontrado ao lado da biblioteca dele.' };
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
    file,
    own,
    coverDir, // served to the screen through bsfile:// (index.js extraRoots)
    refresh,
    checkRemote,
    syncCovers,
    openLauncher,
    findLauncher,
    start() {
      stopped = false;
      if (!timer && file) timer = setTimer(() => { tick().catch(e => log('[fork:recomp] ciclo:', e.message)); }, POLL_MS);
      return tick();
    },
    stop() {
      stopped = true;
      if (timer) { clearTimer(timer); timer = null; }
      // a pending save is written now; the promise lets a caller (the tests) wait for it
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (state && stateFile) return writeState(); }
      return Promise.resolve();
    },
    // the shelf's list, minus games another source already shows (same program: Quiver, a game added by hand)
    entries(existing = []) {
      if (!games.length) return [];
      const taken = new Set((existing || []).map(g => String((g && g.exe) || '').toLowerCase()).filter(Boolean));
      return games.filter(g => !taken.has(g.exe.toLowerCase())).map(view);
    },
    info(id) { const g = games.find(x => x.id === id) || needsSetup.find(x => x.id === id); return g ? view(g) : null; },
    releasesFor(id) { const g = games.find(x => x.id === id) || needsSetup.find(x => x.id === id); return g ? releasesOf(g).releases : []; },
    coverFor(id) { const c = state && state.covers[id]; return c && c.f && coverDir ? path.join(coverDir, c.f) : null; },
    pending: () => needsSetup.map(view),
    libraryDir: () => libraryDir
  };
}

module.exports = { createRecompLauncher, parseLibrary, readLibrary, defaultRoot, FORMAT };
