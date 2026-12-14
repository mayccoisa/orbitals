'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  markUserQuit,
  shouldSuppressStartupRelaunch,
  resolveStartupMode
} = require('../../main/fork/quit-guard');
const config = require('../../main/config');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-quitguard-')); }
function rm(dir) { fs.rmSync(dir, { recursive: true, force: true }); }

test('quit-guard: suppresses Startup/Run relaunch right after explicit user quit, one-shot only', () => {
  const dir = tmp();
  try {
    let t = 100000;
    assert.equal(shouldSuppressStartupRelaunch(dir, { now: () => t }), false);
    assert.equal(markUserQuit(dir, () => t), true);

    // 3s later: Explorer Startup triggers Orbitals -> suppressed & flag consumed
    assert.equal(shouldSuppressStartupRelaunch(dir, { now: () => t + 3000 }), true);
    // Next launch (user manually clicks shortcut 1s later): flag was already consumed -> opens normally!
    assert.equal(shouldSuppressStartupRelaunch(dir, { now: () => t + 4000 }), false);

    // Expired flag (> 25s) does NOT suppress
    assert.equal(markUserQuit(dir, () => t), true);
    assert.equal(shouldSuppressStartupRelaunch(dir, { now: () => t + 30000 }), false);

    // Explicit --console-shell-boot is never suppressed
    assert.equal(markUserQuit(dir, () => t), true);
    assert.equal(shouldSuppressStartupRelaunch(dir, { argv: ['exe', '--console-shell-boot'], now: () => t + 1000 }), false);
  } finally { rm(dir); }
});

test('quit-guard: resolveStartupMode honors startMode (console vs desktop) and consoleShellBoot override', () => {
  assert.deepEqual(resolveStartupMode({ startMode: 'desktop' }), { mode: 'desktop', theme: 'padrao', wantFullscreen: false });
  assert.deepEqual(resolveStartupMode({ startMode: 'console' }), { mode: 'console', theme: 'console', wantFullscreen: true });
  assert.deepEqual(resolveStartupMode({ startMode: 'console' }, { windowed: true }), { mode: 'console', theme: 'console', wantFullscreen: false });
  assert.deepEqual(resolveStartupMode({ startMode: 'desktop' }, { consoleShellBoot: true }), { mode: 'console', theme: 'console', wantFullscreen: true });
});

test('config: ui.startMode defaults to desktop and validates console/desktop enum', () => {
  const d = config.defaults();
  assert.equal(d.ui.startMode, 'desktop');
  assert.equal(config.normalize({ ui: { startMode: 'console' } }).ui.startMode, 'console');
  assert.equal(config.normalize({ ui: { startMode: 'invalid' } }).ui.startMode, 'desktop');
});
