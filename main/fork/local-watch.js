'use strict';
// [FORK] Jogos Locais: watches the monitored folders and tells the person about games that showed up there.
// Nothing is imported on its own (docs/JOGOS-LOCAIS-CONSOLE-PLAN.md, D3; decided again by the owner 03/12/2026):
// a new game becomes a notification that opens the import list.
//
// Cost: zero at boot (the first scan waits bootDelayMs, unref'd), one native recursive watcher per folder,
// a scan only after the folder has been quiet for debounceMs (a game being copied fires thousands of events),
// never while a game is running, and a folder on a missing drive is retried once a minute.

const fs = require('fs');
const path = require('path');

// Com uma pasta fora do ar, sync() pede as pastas de novo a cada minuto. Conferir cada uma pergunta ao disco na thread
// principal: a resposta de cada pasta vale até o app fechar, e o aviso no log sai uma vez só.
function safeFolders({ list, reason, log = () => {} }) {
  const seen = new Map();
  return () => (list() || []).filter(Boolean).filter(p => {
    if (!seen.has(p)) {
      const why = reason(p) || '';
      seen.set(p, why);
      if (why) log('local-watch: not watching', p, '-', why);
    }
    return !seen.get(p);
  });
}

function createLocalWatcher({
  getFolders,
  scan,
  isGameRunning = () => false,
  onNewGames = () => {},
  log = () => {},
  watchImpl = (dir, opts, cb) => fs.watch(dir, opts, cb),
  debounceMs = 8000,
  bootDelayMs = 60000,
  retryMs = 60000,
  platform = process.platform
} = {}) {
  const watchers = new Map(); // normalized folder -> fs.FSWatcher
  const notified = new Set(); // game roots already announced this session
  let debounceTimer = null;
  let retryTimer = null;
  let bootTimer = null;
  let running = false;
  let stopped = true;
  let pendingWhileBusy = false;

  const norm = p => path.resolve(String(p)).replace(/[\\/]+$/, '').toLowerCase();
  const unref = t => { if (t && typeof t.unref === 'function') t.unref(); return t; };

  function closeWatcher(key) {
    const w = watchers.get(key);
    watchers.delete(key);
    try { if (w) w.close(); } catch { /* already closed */ }
  }

  // Watches every monitored folder it can; a folder that can't be watched now (drive unplugged) is tried again later.
  function sync() {
    if (stopped) return;
    const folders = (getFolders() || []).filter(Boolean);
    const wanted = new Map(folders.map(f => [norm(f), f]));
    for (const key of [...watchers.keys()]) if (!wanted.has(key)) closeWatcher(key);
    let missing = 0;
    for (const [key, dir] of wanted) {
      if (watchers.has(key)) continue;
      try {
        // recursive is native on Windows and macOS; elsewhere only the top level is seen, the boot scan covers the rest
        const w = watchImpl(dir, { recursive: platform === 'win32' || platform === 'darwin', persistent: false }, onEvent);
        w.on('error', e => {
          log('[fork:local-watch] watcher lost', dir, e && e.message);
          closeWatcher(key);
          scheduleRetry();
        });
        watchers.set(key, w);
      } catch {
        missing++;
      }
    }
    if (missing) scheduleRetry();
  }

  function scheduleRetry() {
    if (stopped || retryTimer) return;
    retryTimer = unref(setTimeout(() => { retryTimer = null; sync(); }, retryMs));
  }

  // Only what can be a new game counts: an .exe, or a name without extension (a folder copied in). A game writing its
  // saves, logs or shader cache in its own folder must not cause a scan after every session. null = the OS dropped
  // the details (buffer overflow): scan to be safe.
  function onEvent(evt, filename) {
    if (stopped) return;
    if (filename != null) {
      const ext = path.extname(String(filename)).toLowerCase();
      if (ext && ext !== '.exe') return;
    }
    clearTimeout(debounceTimer);
    debounceTimer = unref(setTimeout(() => { debounceTimer = null; runScan('change'); }, debounceMs));
  }

  async function runScan(reason) {
    if (stopped) return;
    if (running) { pendingWhileBusy = true; return; }
    if (isGameRunning()) {
      // a scan reads the disk: never while a game is running; try again a minute later
      pendingWhileBusy = false;
      debounceTimer = unref(setTimeout(() => { debounceTimer = null; runScan(reason); }, retryMs));
      return;
    }
    running = true;
    try {
      const r = await scan();
      const fresh = ((r && r.found) || []).filter(g => g && !g.jaExiste && !g.mudouDeLugar && g.pastaRaiz && !notified.has(norm(g.pastaRaiz)));
      if (fresh.length) {
        fresh.forEach(g => notified.add(norm(g.pastaRaiz)));
        log('[fork:local-watch]', reason, 'found', fresh.length, 'new game(s)');
        onNewGames(fresh);
      }
    } catch (e) {
      log('[fork:local-watch] scan failed:', e && e.message);
    } finally {
      running = false;
    }
    if (pendingWhileBusy && !stopped) { pendingWhileBusy = false; onEvent(); }
  }

  function start() {
    if (!stopped) return;
    stopped = false;
    sync();
    bootTimer = unref(setTimeout(() => { bootTimer = null; runScan('boot'); }, bootDelayMs));
  }

  function stop() {
    stopped = true;
    clearTimeout(debounceTimer); debounceTimer = null;
    clearTimeout(retryTimer); retryTimer = null;
    clearTimeout(bootTimer); bootTimer = null;
    for (const key of [...watchers.keys()]) closeWatcher(key);
  }

  return { start, stop, refresh: sync, scanNow: () => runScan('manual'), _watched: () => [...watchers.keys()] };
}

module.exports = { safeFolders, createLocalWatcher };
