'use strict';
// [FORK] Rastreio do ciclo de vida do app: como cada sessão começa e termina, o que estava aberto quando o
// usuário pediu para sair, quanto cada etapa do encerramento levou, erros globais e um watchdog que força a
// saída se o app não terminar. Tudo vai para o JSONL de diagnostics.js (docs/LOGS-DIAGNOSTICO-PLAN.md).

const fs = require('fs');
const path = require('path');

const DEFAULT_WATCHDOG_MS = 5000;
const STATE_FILE = 'session-state.json';
const MAX_CONSOLE_ERRORS = 40;
const SLOW_STEP_MS = 150;

function watchdogMs(explicit) {
  const raw = explicit != null ? explicit : process.env.ORBITALS_QUIT_WATCHDOG_MS;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 && n <= 60000 ? Math.round(n) : DEFAULT_WATCHDOG_MS;
}

function defaultIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
}

// How the previous session ended, from the state file it left. Pure, so it can be tested without Electron.
function classifyPrevious(prev, isAlive = defaultIsAlive) {
  if (!prev) return { outcome: 'first-run' };
  if (prev.unreadable) return { outcome: 'unknown', note: 'session-state.json unreadable' };
  const survivors = (Array.isArray(prev.children) ? prev.children : [])
    .filter(c => c && isAlive(c.pid))
    .map(c => ({ pid: c.pid, type: String(c.type || '') }));
  const base = {
    prevPid: prev.pid, prevStartedAt: prev.startedAt || '', prevQuitSource: prev.quitSource || '',
    prevQuitAt: prev.quitAt || '', prevStep: prev.lastStep || '', prevPidAlive: isAlive(prev.pid), survivors,
    prevForced: !!prev.forced // the quit watchdog had to force the exit: it ended, but not by itself
  };
  if (prev.state === 'exited') return { outcome: 'clean', ...base };
  // asked to quit but never reached 'exit': ended from outside (Task Manager) or hung
  if (prev.state === 'quitting' || prev.state === 'will-quit') return { outcome: 'quit-interrupted', ...base };
  // never asked to quit and never exited: crash, power cut or killed
  return { outcome: 'killed-or-crashed', ...base };
}

// Which code called app.quit(): the stack at 'before-quit', without this file's, Node's and Electron's own
// frames. Up to 3 frames (caller < its caller), with the folders removed, e.g. "onShelf (main.js:868:9) < ...".
function callerOf(stack) {
  return String(stack || '').split('\n').slice(1).map(s => s.trim())
    .filter(s => s.startsWith('at ') && !/lifecycle-trace\.js|node:events|node:internal|node:electron|electron\/js2c|<anonymous>\)?$/.test(s))
    .slice(0, 3)
    .map(s => { s = s.replace(/^at /, ''); return s.includes('(') ? s.replace(/\([^)]*[\\/]/, '(') : s.replace(/^.*[\\/]/, ''); })
    .join(' < ').slice(0, 240);
}

function createLifecycleTrace(o = {}) {
  const {
    app, diagnostics, dataDir,
    log = () => {},
    getWindows = defaultGetWindows,
    beforeForceExit = null,        // e.g. give the taskbar back
    forceExit = null,              // default: app.exit(0)
    isAlive = defaultIsAlive,
    proc = process,                // injectable for tests
    now = Date.now
  } = o;
  const timeoutMs = watchdogMs(o.watchdogMs);
  const stateFile = dataDir ? path.join(dataDir, STATE_FILE) : '';
  const disposers = [];
  let installed = false;
  let quitAt = 0, quitSource = '', lastStep = '', watchdog = null, forced = false, exited = false;
  let consoleErrors = 0;
  const startedAt = new Date(now()).toISOString();

  // Once the quit started, an async append would die with the process: hold the line until 'exit' or the watchdog.
  const rec = (level, event, meta) => {
    try {
      if (!diagnostics) return;
      return (quitAt && diagnostics.recordDeferred ? diagnostics.recordDeferred : diagnostics.record)(level, event, meta);
    } catch (e) { log('[fork:lifecycle] record failed:', e.message); }
  };
  const flushSync = () => { try { if (diagnostics && diagnostics.flushSync) diagnostics.flushSync(); } catch (e) { log('[fork:lifecycle] flush failed:', e.message); } };
  const recSync = (level, event, meta) => { try { return diagnostics && (diagnostics.recordSync || diagnostics.record)(level, event, meta); } catch (e) { log('[fork:lifecycle] sync record failed:', e.message); } };
  const since = () => (quitAt ? now() - quitAt : 0);

  function defaultGetWindows() {
    try { return require('electron').BrowserWindow.getAllWindows(); } catch (e) { log('[fork:lifecycle] no window list:', e.message); return []; }
  }

  function describeWindows() {
    const out = [];
    for (const w of safeWindows()) {
      try {
        if (w.isDestroyed()) { out.push({ id: w.id, destroyed: true }); continue; }
        const url = String(w.webContents && w.webContents.getURL() || '').split(/[?#]/)[0];
        out.push({
          id: w.id, title: String(w.getTitle() || '').slice(0, 60), page: path.basename(url) || url.slice(0, 40),
          visible: w.isVisible(), fullscreen: w.isFullScreen(), minimized: w.isMinimized(), onTop: w.isAlwaysOnTop(),
          opacity: w.getOpacity(), bounds: w.getBounds()
        });
      } catch (e) { out.push({ id: w && w.id, error: e.message }); }
    }
    return out.slice(0, 12);
  }
  function safeWindows() { try { return getWindows() || []; } catch (e) { log('[fork:lifecycle] window list failed:', e.message); return []; } }

  function describeProcesses() {
    try { return (app.getAppMetrics ? app.getAppMetrics() : []).map(m => ({ pid: m.pid, type: m.type, name: m.name || '' })).slice(0, 16); }
    catch (e) { log('[fork:lifecycle] metrics failed:', e.message); return []; }
  }

  // The state lives in memory and each write is one small synchronous writeFileSync (no read, mkdir only once):
  // it has to be synchronous, because a step that hangs the main process would also stop an async write.
  // Only called at start-up, at each shutdown step and at 'exit' (AGENTS.md rule 1 exception).
  let state = null, dirReady = false, stateWrites = 0, stateWriteMs = 0;
  function writeState(patch) {
    if (!stateFile) return;
    const t0 = now();
    try {
      state = { ...(state || { pid: proc.pid, startedAt }), ...patch };
      if (!dirReady) { fs.mkdirSync(dataDir, { recursive: true }); dirReady = true; }
      fs.writeFileSync(stateFile, JSON.stringify(state), 'utf8');
    } catch (e) { log('[fork:lifecycle] state write failed:', e.message); }
    stateWrites++; stateWriteMs += now() - t0;
  }

  function readPrevious() {
    if (!stateFile) return null;
    let text;
    try { text = fs.readFileSync(stateFile, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? null : { unreadable: true }; }
    try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : { unreadable: true }; }
    catch (e) { log('[fork:lifecycle] session-state.json unreadable:', e.message); return { unreadable: true }; }
  }

  function reportPrevious() {
    const info = classifyPrevious(readPrevious(), isAlive);
    const level = info.outcome === 'first-run' || (info.outcome === 'clean' && !info.prevForced) ? 'info' : 'warn';
    rec(level, 'app.previous_session', info);
    if (level === 'warn') log('[fork:lifecycle] the previous session ended:', info.outcome, info.survivors && info.survivors.length ? '(helpers still alive: ' + info.survivors.map(s => s.type + '#' + s.pid).join(', ') + ')' : '');
    return info;
  }

  function captureStack() {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 30; // Electron's and Node's own frames come first and would hide the caller
    try { return new Error('quit').stack; } finally { Error.stackTraceLimit = limit; }
  }

  function onBeforeQuitFirst() {
    if (quitAt) return; // a second app.quit() while quitting
    quitAt = now();
    // no JS frame at all: the quit came from Electron itself (the window closed by Windows/Alt+F4, the session ending, DevTools)
    quitSource = callerOf(captureStack()) || '(native: no JS caller)';
    const children = describeProcesses().filter(p => p.pid !== proc.pid);
    const windows = describeWindows();
    writeState({ state: 'quitting', quitAt: new Date(quitAt).toISOString(), quitSource, children });
    // straight to the disk: if the app hangs and is ended from Task Manager, this line is what is left
    recSync('info', 'quit.requested', { source: quitSource, windows, processes: children, watchdogMs: timeoutMs, collectMs: now() - quitAt });
    startWatchdog();
  }
  function onBeforeQuitLast() { rec('info', 'quit.before_quit_done', { afterMs: since() }); }
  function onWillQuit() { writeState({ state: 'will-quit' }); rec('info', 'quit.will_quit', { afterMs: since(), windows: describeWindows().length }); }
  function onQuit(e, code) { cancelWatchdog(); rec('info', 'quit.done', { afterMs: since(), code }); }
  function onAllClosed() { rec('info', 'quit.window_all_closed', { afterMs: since() }); }
  function onExit(code) {
    exited = true;
    cancelWatchdog();
    writeState({ state: 'exited', exitCode: code, exitAt: new Date(now()).toISOString(), forced });
    const left = safeWindows().filter(w => { try { return !w.isDestroyed(); } catch (e) { log('[fork:lifecycle] window check failed:', e.message); return false; } }).length;
    // stateWrites/stateWriteMs: what the synchronous state file cost this session (start + quit steps + exit)
    recSync(left ? 'warn' : 'info', 'quit.process_exit', { code, afterMs: since(), windowsLeft: left, forced, stateWrites, stateWriteMs });
  }

  // ---- watchdog ----
  function startWatchdog() {
    cancelWatchdog();
    watchdog = setTimeout(onWatchdog, timeoutMs);
    if (watchdog.unref) watchdog.unref();
  }
  function cancelWatchdog() { if (watchdog) { clearTimeout(watchdog); watchdog = null; } }
  function onWatchdog() {
    watchdog = null;
    if (exited || forced) return;
    forced = true;
    rec('error', 'quit.watchdog_timeout', { afterMs: since(), lastStep, windows: describeWindows(), processes: describeProcesses() });
    flushSync(); // app.exit() below skips the 'exit' flush on some paths: write the held quit trace now
    log('[fork:lifecycle] the app did not finish quitting in', timeoutMs, 'ms (last step: ' + (lastStep || 'none') + '): forcing exit');
    try { if (beforeForceExit) beforeForceExit(); } catch (e) { log('[fork:lifecycle] beforeForceExit failed:', e.message); }
    for (const w of safeWindows()) { try { if (!w.isDestroyed()) w.destroy(); } catch (e) { log('[fork:lifecycle] window destroy failed:', e.message); } }
    const finish = () => { try { (forceExit || (() => app.exit(0)))(); } catch (e) { log('[fork:lifecycle] force exit failed:', e.message); } };
    // the log line above is asynchronous: give it a moment to reach the disk (never more than 400 ms)
    Promise.race([diagnostics && diagnostics.flush ? diagnostics.flush() : null, new Promise(r => setTimeout(r, 400))]).then(finish, finish);
  }

  // Times one step of the shutdown (fork.stop / fork.dispose). A failing step is logged and never stops the next one.
  function timeStep(name, fn) {
    lastStep = name;
    writeStepSoon(name); // before the clock starts: ms is the step's own time
    const t0 = now();
    let ok = true, err = '';
    try { fn(); } catch (e) { ok = false; err = e.message; log('[fork:lifecycle] step', name, 'failed:', e.message); }
    const ms = now() - t0;
    if (quitAt || ms >= SLOW_STEP_MS || !ok) rec(ok ? (ms >= SLOW_STEP_MS ? 'warn' : 'info') : 'error', 'quit.step', { name, ms, ok, ...(err ? { error: err } : {}) });
    return ok;
  }
  function writeStepSoon(name) { if (quitAt) writeState({ lastStep: name }); }

  // ---- global errors ----
  function on(emitter, name, fn) {
    if (!emitter || typeof emitter.on !== 'function') return;
    emitter.on(name, fn);
    disposers.push(() => { try { emitter.removeListener(name, fn); } catch (e) { log('[fork:lifecycle] remove listener failed:', name, e.message); } });
  }

  // Per-page listeners live as long as the page; after dispose() (fork.init ran again) they stay quiet.
  function watchContents(wc) {
    if (!wc || typeof wc.on !== 'function') return;
    const page = () => { try { return path.basename(String(wc.getURL() || '').split(/[?#]/)[0]) || 'about:blank'; } catch (e) { return '? (' + e.message + ')'; } };
    wc.on('unresponsive', () => installed && rec('error', 'window.unresponsive', { page: page(), ...(quitAt ? { afterQuitMs: since() } : {}) }));
    wc.on('responsive', () => installed && rec('info', 'window.responsive', { page: page() }));
    wc.on('did-fail-load', (e, code, desc, url, isMain) => {
      if (!installed || code === -3) return; // -3: aborted by a newer navigation, not an error
      rec('warn', 'window.load_failed', { page: page(), code, desc, isMain: !!isMain, url: String(url || '').split(/[?#]/)[0].slice(0, 200) });
    });
    wc.on('console-message', (a, level, message, line, sourceId) => {
      if (!installed) return;
      const m = a && a.message !== undefined ? a : { level, message, lineNumber: line, sourceId };
      if (!(m.level === 'error' || m.level === 3)) return;
      if (++consoleErrors > MAX_CONSOLE_ERRORS) return;
      rec('warn', 'renderer.console_error', { page: page(), message: String(m.message || '').slice(0, 300), line: m.lineNumber, source: path.basename(String(m.sourceId || '')).slice(0, 80) });
    });
  }

  function install() {
    if (installed || !app || typeof app.on !== 'function') return false;
    installed = true;
    reportPrevious();
    writeState({ state: 'running', quitAt: '', quitSource: '', lastStep: '', children: [], exitCode: null });

    // first in line, so the time spent by main.js's own before-quit handler is measured too
    (app.prependListener || app.on).call(app, 'before-quit', onBeforeQuitFirst);
    disposers.push(() => app.removeListener('before-quit', onBeforeQuitFirst));
    on(app, 'before-quit', onBeforeQuitLast);
    on(app, 'will-quit', onWillQuit);
    on(app, 'quit', onQuit);
    on(app, 'window-all-closed', onAllClosed);
    on(app, 'child-process-gone', (e, d) => rec('error', 'process.child_gone', { type: d && d.type, reason: d && d.reason, exitCode: d && d.exitCode, name: d && d.name }));
    on(app, 'render-process-gone', (e, wc, d) => rec(d && d.reason === 'clean-exit' ? 'info' : 'error', 'process.render_gone', { reason: d && d.reason, exitCode: d && d.exitCode }));
    on(app, 'browser-window-created', (e, w) => {
      const id = w && w.id; // read now: a closed window can no longer be asked
      if (w && typeof w.on === 'function') w.on('closed', () => { if (installed && quitAt) rec('info', 'quit.window_closed', { id, afterMs: since() }); });
    });
    on(app, 'web-contents-created', (e, wc) => watchContents(wc)); // every page: the shelf, the Guide overlay, helper pages
    // the Monitor variant only watches: main.js keeps deciding what an uncaught exception does
    on(proc, 'uncaughtExceptionMonitor', e => rec('error', 'process.uncaught', { error: e && e.message, stack: String(e && e.stack || '').slice(0, 600) }));
    on(proc, 'unhandledRejection', e => rec('error', 'process.unhandled_rejection', { error: e && e.message || String(e).slice(0, 200), stack: String(e && e.stack || '').slice(0, 600) }));
    on(proc, 'exit', onExit);
    return true;
  }

  function dispose() {
    cancelWatchdog();
    while (disposers.length) { try { disposers.pop()(); } catch (e) { log('[fork:lifecycle] dispose failed:', e.message); } }
    installed = false;
  }

  return { install, dispose, timeStep, reportPrevious, _internal: { onWatchdog, describeWindows, timeoutMs } };
}

module.exports = { createLifecycleTrace, classifyPrevious, callerOf, watchdogMs, DEFAULT_WATCHDOG_MS };
