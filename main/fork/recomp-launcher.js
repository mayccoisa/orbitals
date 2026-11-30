'use strict';
// [FORK] Recompilações: the games RecompLauncher installed (docs/RECOMP-LAUNCHER-PLAN.md, slice 1).
//
// RecompLauncher (a Tauri app, like Quiver Launcher 4) keeps its library in %APPDATA%\com.recomplauncher.app\library.json
// ("format": 4): settings.library_dir is where it installs, and "installed" has one entry per game with its GitHub repo,
// the tag installed, the game folder ("path") and its program ("exe", relative to the folder or absolute). Read only:
// Orbitals never writes RecompLauncher's files.
//
// The file is ~9 MB on the owner's PC (it also lists every ROM it found), so it is read and parsed in a worker thread,
// and only again when its size or date change. The shelf asks for the last list synchronously (entries()).
const path = require('path');
const fsp = require('fs/promises');
const { Worker } = require('worker_threads');

const FORMAT = 4;
const MAX_GAMES = 2000;
const POLL_MS = 5 * 60 * 1000; // a stat of one file: cheap; the worker only runs when the file changed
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
// goes to needsSetup (slice 2 shows it with "Configurar no RecompLauncher").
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
    const title = str(e.name, 120) || rawId;
    const base = { id, source: 'recomp', key: rawId, title, dir, repo: str(e.repo, 200), version: str(e.version, 60) || str(e.tag, 60), tag: str(e.tag, 60), playedSecs: num(e.played_secs), lastPlayed: num(e.last_played) * 1000 };
    const exeRaw = str(e.exe, 1000);
    const exe = exeRaw ? (path.win32.isAbsolute(exeRaw) ? path.win32.normalize(exeRaw) : path.win32.join(dir, exeRaw)) : '';
    if (!exe || !/\.exe$/i.test(exe)) { needsSetup.push(base); continue; }
    games.push({ ...base, exe, args: str(e.args, 1000) });
  }
  return { ok: true, reason: '', libraryDir: str(settings.library_dir, 1000), games, needsSetup };
}

// Reads and parses library.json, then drops the games whose program is gone (a removed drive, a moved folder).
// Runs in the worker (recomp-launcher-worker.js); exported for the tests.
async function readLibrary(file) {
  const lib = JSON.parse((await fsp.readFile(file, 'utf8')).replace(/^﻿/, ''));
  const out = parseLibrary(lib);
  if (!out.ok) return out;
  const missing = [];
  const games = [];
  await Promise.all(out.games.map(async g => {
    try { if ((await fsp.stat(g.exe)).isFile()) { games.push(g); return; } missing.push(g.title); }
    catch (e) { missing.push(e.code === 'ENOENT' || e.code === 'ENOTDIR' ? g.title : `${g.title} (${e.code || e.message})`); }
  }));
  games.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  return { ...out, games, missing };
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

function createRecompLauncher({ root = '', log = () => {}, onChanged = () => {}, read = runWorker, setTimer = setInterval, clearTimer = clearInterval } = {}) {
  const file = root ? path.join(root, 'library.json') : '';
  let games = [], needsSetup = [], libraryDir = '', stamp = '', busy = null, timer = null, stopped = false;

  async function refresh() {
    if (!file || stopped) return false;
    if (busy) return busy;
    busy = (async () => {
      let st = null;
      try { st = await fsp.stat(file); }
      catch (e) {
        if (e.code !== 'ENOENT') log('[fork:recomp] library.json ilegível:', e.message);
        if (games.length || needsSetup.length) { games = []; needsSetup = []; stamp = ''; onChanged(); return true; }
        return false;
      }
      const next = `${st.size}:${Math.floor(st.mtimeMs)}`;
      if (next === stamp) return false;
      try {
        const r = await read(file);
        if (stopped) return false;
        stamp = next;
        if (!r || !r.ok) { log('[fork:recomp] biblioteca do RecompLauncher ignorada:', r ? r.reason : 'sem resposta'); games = []; needsSetup = []; onChanged(); return true; }
        games = r.games; needsSetup = r.needsSetup; libraryDir = r.libraryDir;
        log(`[fork:recomp] ${games.length} jogos do RecompLauncher (${needsSetup.length} aguardando configuração${r.missing && r.missing.length ? `, ${r.missing.length} sem o programa` : ''})`);
        onChanged();
        return true;
      } catch (e) {
        log('[fork:recomp] falha ao ler a biblioteca do RecompLauncher:', e.message);
        return false;
      }
    })();
    try { return await busy; } finally { busy = null; }
  }

  return {
    file,
    refresh,
    start() { stopped = false; if (!timer && file) timer = setTimer(() => { refresh().catch(e => log('[fork:recomp] refresh:', e.message)); }, POLL_MS); return refresh(); },
    stop() { stopped = true; if (timer) { clearTimer(timer); timer = null; } },
    // the shelf's list, minus games another source already shows (same program: Quiver, a game added by hand)
    entries(existing = []) {
      if (!games.length) return [];
      const taken = new Set((existing || []).map(g => String((g && g.exe) || '').toLowerCase()).filter(Boolean));
      return games.filter(g => !taken.has(g.exe.toLowerCase())).map(g => ({ ...g }));
    },
    pending: () => needsSetup.map(g => ({ ...g })),
    libraryDir: () => libraryDir
  };
}

module.exports = { createRecompLauncher, parseLibrary, readLibrary, defaultRoot, FORMAT };
