'use strict';
// [FORK] lifecycle-trace.js: previous-session report, quit trace, shutdown steps, quit watchdog, global errors.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createLifecycleTrace, classifyPrevious, callerOf, watchdogMs, DEFAULT_WATCHDOG_MS } = require('../../main/fork/lifecycle-trace');
const { createDiagnosticsLogger } = require('../../main/fork/diagnostics');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'boxshelf-lifecycle-'));
const wait = ms => new Promise(r => setTimeout(r, ms));

function fakeDiag() {
  const events = [];
  const add = (level, event, meta) => { const e = { level, event, ...(meta || {}) }; events.push(e); return e; };
  return { events, record: add, recordSync: add, recordDeferred: add, flushSync: () => { events.flushed = (events.flushed || 0) + 1; }, flush: async () => {} };
}
function fakeApp(metrics = [{ pid: 111, type: 'GPU' }, { pid: 222, type: 'Tab' }]) {
  const app = new EventEmitter();
  app.getAppMetrics = () => metrics;
  app.exit = code => { app.exitedWith = code; };
  return app;
}
function fakeWindow(id, extra = {}) {
  let destroyed = false;
  return {
    id, destroyedCalls: 0,
    isDestroyed: () => destroyed, destroy() { destroyed = true; this.destroyedCalls++; },
    getTitle: () => 'Orbitals', webContents: { getURL: () => 'file:///x/renderer/index.html?a=1' },
    isVisible: () => true, isFullScreen: () => true, isMinimized: () => false, isAlwaysOnTop: () => true,
    getOpacity: () => 1, getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), ...extra
  };
}
function make(opts = {}) {
  const dir = opts.dir || tmp();
  const diag = fakeDiag();
  const app = opts.app || fakeApp();
  const proc = new EventEmitter(); proc.pid = 4242;
  const wins = opts.windows || [];
  const trace = createLifecycleTrace({ app, diagnostics: diag, dataDir: dir, proc, getWindows: () => wins, watchdogMs: opts.watchdogMs || 5000, isAlive: opts.isAlive || (() => false), beforeForceExit: opts.beforeForceExit, log: () => {} });
  return { dir, diag, app, proc, wins, trace, state: () => JSON.parse(fs.readFileSync(path.join(dir, 'session-state.json'), 'utf8')) };
}

test('classifyPrevious: first run, clean, interrupted quit, killed, unreadable', () => {
  assert.equal(classifyPrevious(null).outcome, 'first-run');
  assert.equal(classifyPrevious({ unreadable: true }).outcome, 'unknown');
  assert.equal(classifyPrevious({ state: 'exited', pid: 1 }, () => false).outcome, 'clean');
  assert.equal(classifyPrevious({ state: 'running', pid: 1 }, () => false).outcome, 'killed-or-crashed');
  const q = classifyPrevious({ state: 'quitting', pid: 7, quitSource: 'x', children: [{ pid: 10, type: 'GPU' }, { pid: 11, type: 'Tab' }] }, pid => pid === 10);
  assert.equal(q.outcome, 'quit-interrupted');
  assert.deepEqual(q.survivors, [{ pid: 10, type: 'GPU' }]);
  assert.equal(q.prevPidAlive, false);
});

test('callerOf: skips this file, Node and Electron frames, keeps up to 3 callers without folders (spaces too)', () => {
  const stack = [
    'Error: quit',
    '    at onBeforeQuitFirst (F:\\x\\main\\fork\\lifecycle-trace.js:130:20)',
    '    at App.emit (node:events:519:28)',
    '    at Object.onShelf (C:\\Program Files\\Orbitals Game\\resources\\app.asar\\main.js:868:94)',
    '    at new Promise (<anonymous>)',
    '    at BrowserWindow.<anonymous> (C:\\Program Files\\Orbitals Game\\resources\\app.asar\\main.js:426:97)',
    '    at BrowserWindow.emit (node:electron/js2c/browser_init:2:1234)',
    '    at handle (F:\\x\\main\\homemenu.js:261:150)',
    '    at more (F:\\x\\main\\more.js:1:1)'
  ].join('\n');
  assert.equal(callerOf(stack), 'Object.onShelf (main.js:868:94) < BrowserWindow.<anonymous> (main.js:426:97) < handle (homemenu.js:261:150)');
  assert.equal(callerOf('Error\n    at C:\\a b\\c.js:1:2'), 'c.js:1:2');
  assert.equal(callerOf(''), '');
});

test('the state file of a new session never inherits fields from the previous one', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'session-state.json'), JSON.stringify({ state: 'exited', pid: 1, exitAt: 'old', exitCode: 3, lastStep: 'old.step' }));
  const a = make({ dir });
  a.trace.install();
  const s = a.state();
  assert.equal(s.state, 'running');
  assert.equal(s.pid, 4242);
  assert.equal(s.exitAt, undefined);
  assert.equal(s.lastStep, '');
  a.trace.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('watchdogMs: default, env-style strings, out-of-range values fall back', () => {
  assert.equal(watchdogMs(undefined), DEFAULT_WATCHDOG_MS);
  assert.equal(watchdogMs('250'), 250);
  assert.equal(watchdogMs(0), DEFAULT_WATCHDOG_MS);
  assert.equal(watchdogMs(999999), DEFAULT_WATCHDOG_MS);
  assert.equal(watchdogMs('abc'), DEFAULT_WATCHDOG_MS);
});

test('install on the first run writes state "running"; a normal quit leaves "exited" and the next start reports clean', () => {
  const a = make({ windows: [fakeWindow(1)] });
  a.trace.install();
  assert.equal(a.diag.events[0].event, 'app.previous_session');
  assert.equal(a.diag.events[0].outcome, 'first-run');
  assert.equal(a.state().state, 'running');

  a.app.emit('before-quit', { });
  a.app.emit('will-quit', { });
  a.app.emit('quit', { }, 0);
  a.proc.emit('exit', 0);
  const names = a.diag.events.map(e => e.event);
  for (const n of ['quit.requested', 'quit.before_quit_done', 'quit.will_quit', 'quit.done', 'quit.process_exit']) assert.ok(names.includes(n), 'missing ' + n);
  const req = a.diag.events.find(e => e.event === 'quit.requested');
  assert.equal(req.windows[0].fullscreen, true);
  assert.equal(req.windows[0].page, 'index.html');          // the query string is not logged
  assert.deepEqual(req.processes.map(p => p.pid), [111, 222]);
  assert.equal(a.state().state, 'exited');
  a.trace.dispose();

  const b = make({ dir: a.dir });
  b.trace.install();
  assert.equal(b.diag.events[0].outcome, 'clean');
  assert.equal(b.diag.events[0].level, 'info');
  b.trace.dispose();
  fs.rmSync(a.dir, { recursive: true, force: true });
});

test('a session ended from Task Manager mid-quit is reported by the next start, with the helpers still alive', () => {
  const a = make();
  a.trace.install();
  a.app.emit('before-quit', {});            // asked to quit... and never reached "exit"
  a.trace.dispose();
  assert.equal(a.state().state, 'quitting');

  const b = make({ dir: a.dir, isAlive: pid => pid === 111 });
  b.trace.install();
  const prev = b.diag.events[0];
  assert.equal(prev.outcome, 'quit-interrupted');
  assert.equal(prev.level, 'warn');
  assert.deepEqual(prev.survivors, [{ pid: 111, type: 'GPU' }]);
  b.trace.dispose();
  fs.rmSync(a.dir, { recursive: true, force: true });
});

test('a corrupted session-state.json is reported as unknown and replaced', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'session-state.json'), '{not json');
  const a = make({ dir });
  a.trace.install();
  assert.equal(a.diag.events[0].outcome, 'unknown');
  assert.equal(a.state().state, 'running');
  a.trace.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('watchdog: when the quit never finishes it logs what is open, gives the taskbar back, destroys windows and forces exit(0)', async () => {
  const w1 = fakeWindow(1), w2 = fakeWindow(2);
  let taskbar = 0;
  const a = make({ windows: [w1, w2], watchdogMs: 30, beforeForceExit: () => { taskbar++; } });
  a.trace.install();
  a.app.emit('before-quit', {});
  await wait(150);
  const t = a.diag.events.find(e => e.event === 'quit.watchdog_timeout');
  assert.ok(t, 'watchdog event logged');
  assert.equal(t.level, 'error');
  assert.equal(t.windows.length, 2);
  assert.equal(taskbar, 1);
  assert.equal(w1.destroyedCalls + w2.destroyedCalls, 2);
  assert.equal(a.app.exitedWith, 0);
  assert.ok(a.diag.events.flushed >= 1, 'the held quit trace is written before the forced exit');
  a.proc.emit('exit', 0);
  a.trace.dispose();
  const b = make({ dir: a.dir });                 // the next start says the exit had to be forced
  b.trace.install();
  assert.equal(b.diag.events[0].outcome, 'clean');
  assert.equal(b.diag.events[0].prevForced, true);
  assert.equal(b.diag.events[0].level, 'warn');
  b.trace.dispose();
  fs.rmSync(a.dir, { recursive: true, force: true });
});

test('watchdog: a quit that finishes in time never forces anything; one beforeForceExit failure does not block the exit', async () => {
  const ok = make({ watchdogMs: 40 });
  ok.trace.install();
  ok.app.emit('before-quit', {});
  ok.app.emit('quit', {}, 0);
  await wait(120);
  assert.equal(ok.app.exitedWith, undefined);
  assert.ok(!ok.diag.events.some(e => e.event === 'quit.watchdog_timeout'));
  ok.trace.dispose();

  const bad = make({ watchdogMs: 20, beforeForceExit: () => { throw new Error('taskbar boom'); } });
  bad.trace.install();
  bad.app.emit('before-quit', {});
  await wait(120);
  assert.equal(bad.app.exitedWith, 0);
  bad.trace.dispose();
  fs.rmSync(ok.dir, { recursive: true, force: true }); fs.rmSync(bad.dir, { recursive: true, force: true });
});

test('timeStep: records the step, survives a throwing step and names the last step in the state', () => {
  const a = make();
  a.trace.install();
  a.app.emit('before-quit', {});
  assert.equal(a.trace.timeStep('dispose.ok', () => {}), true);
  assert.equal(a.trace.timeStep('dispose.bad', () => { throw new Error('boom'); }), false);
  const steps = a.diag.events.filter(e => e.event === 'quit.step');
  assert.deepEqual(steps.map(s => [s.name, s.ok]), [['dispose.ok', true], ['dispose.bad', false]]);
  assert.equal(steps[1].level, 'error');
  assert.equal(steps[1].error, 'boom');
  assert.equal(a.state().lastStep, 'dispose.bad');
  a.trace.dispose();
  fs.rmSync(a.dir, { recursive: true, force: true });
});

test('global errors reach the log: uncaught, unhandled rejection, child gone, page unresponsive, failed load, renderer console errors (capped)', () => {
  const a = make();
  a.trace.install();
  a.proc.emit('uncaughtExceptionMonitor', new Error('late'));   // the Monitor event: it never changes what main.js does
  a.proc.emit('unhandledRejection', new Error('nobody caught me'));
  a.app.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed', exitCode: 5 });
  const wc = new EventEmitter(); wc.getURL = () => 'file:///x/renderer/home.html';
  a.app.emit('web-contents-created', {}, wc);
  wc.emit('unresponsive');
  wc.emit('did-fail-load', {}, -3, 'ABORTED', 'x', true);       // an aborted navigation is not an error
  wc.emit('did-fail-load', {}, -105, 'NAME_NOT_RESOLVED', 'https://a.test/p?q=1', true);
  wc.emit('console-message', { level: 'error', message: 'TypeError: x', lineNumber: 9, sourceId: 'file:///x/app.js' });
  wc.emit('console-message', {}, 1, 'just info', 1, 'a.js');
  for (let i = 0; i < 60; i++) wc.emit('console-message', {}, 3, 'spam', i, 'a.js');
  const n = e => a.diag.events.filter(x => x.event === e);
  assert.equal(n('process.uncaught').length, 1);
  assert.equal(n('process.unhandled_rejection').length, 1);
  assert.equal(n('process.child_gone')[0].reason, 'crashed');
  assert.equal(n('window.unresponsive')[0].page, 'home.html');
  assert.equal(n('window.load_failed').length, 1);
  assert.equal(n('window.load_failed')[0].url, 'https://a.test/p');
  assert.equal(n('renderer.console_error').length, 40);
  a.trace.dispose();
  fs.rmSync(a.dir, { recursive: true, force: true });
});

test('dispose removes every listener it added (init can run again without duplicates)', () => {
  const a = make();
  const before = { app: a.app.eventNames().length, proc: a.proc.eventNames().length };
  a.trace.install();
  assert.ok(a.app.eventNames().length > before.app);
  a.trace.dispose();
  assert.equal(a.app.eventNames().length, before.app);
  assert.equal(a.proc.eventNames().length, before.proc);
  fs.rmSync(a.dir, { recursive: true, force: true });
});

test('an app without an event emitter (the wiring test stub) is left alone', () => {
  const diag = fakeDiag();
  const trace = createLifecycleTrace({ app: { getPath: () => '' }, diagnostics: diag, dataDir: '' });
  assert.equal(trace.install(), false);
  assert.equal(diag.events.length, 0);
});

test('with the real logger, the quit trace held in memory reaches the disk in order at exit, without waiting for async writes', () => {
  const dir = tmp();
  const diag = createDiagnosticsLogger({ dataDir: dir });
  const app = fakeApp();
  const proc = new EventEmitter(); proc.pid = 4242;
  const trace = createLifecycleTrace({ app, diagnostics: diag, dataDir: dir, proc, getWindows: () => [], isAlive: () => false, log: () => {} });
  trace.install();
  app.emit('before-quit', {});
  trace.timeStep('stop.x', () => {});
  app.emit('will-quit', {});
  app.emit('quit', {}, 0);
  proc.emit('exit', 0);      // nothing async runs after this: what is on disk now is all there will be
  const events = fs.readFileSync(path.join(dir, 'logs', 'orbitals-events.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l).event);
  for (const n of ['quit.requested', 'quit.step', 'quit.will_quit', 'quit.done', 'quit.process_exit']) assert.ok(events.includes(n), 'missing ' + n + ' in ' + events.join(','));
  assert.ok(events.indexOf('quit.step') < events.indexOf('quit.process_exit'));
  trace.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('diagnostics.recordSync writes the line to disk at once (for the process exit event)', () => {
  const dir = tmp();
  const diag = createDiagnosticsLogger({ dataDir: dir });
  diag.recordSync('info', 'quit.process_exit', { code: 0 });
  const text = fs.readFileSync(path.join(dir, 'logs', 'orbitals-events.jsonl'), 'utf8').trim();
  const line = JSON.parse(text);
  assert.equal(line.event, 'quit.process_exit');
  assert.equal(line.code, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});
