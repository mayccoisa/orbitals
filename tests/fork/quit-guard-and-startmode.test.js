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

test('quit-guard: boot console abre no Console; pela área de trabalho vale ui.startModeFromDesktop (padrão Desktop)', () => {
  // pela área de trabalho
  assert.deepEqual(resolveStartupMode({}), { mode: 'desktop', theme: 'padrao', wantFullscreen: false });
  assert.deepEqual(resolveStartupMode({ startMode: 'console', forkTheme: 'console' }), { mode: 'desktop', theme: 'padrao', wantFullscreen: false });
  assert.deepEqual(resolveStartupMode({ startModeFromDesktop: 'console' }), { mode: 'console', theme: 'console', wantFullscreen: true });
  assert.deepEqual(resolveStartupMode({ startModeFromDesktop: 'console' }, { windowed: true }), { mode: 'console', theme: 'console', wantFullscreen: false });
  // boot console
  assert.deepEqual(resolveStartupMode({ startModeFromDesktop: 'desktop' }, { consoleShellBoot: true }), { mode: 'console', theme: 'console', wantFullscreen: true });
  assert.deepEqual(resolveStartupMode({}, { consoleShellBoot: true, windowed: true }), { mode: 'console', theme: 'console', wantFullscreen: false });
});

test('config: ui.startModeFromDesktop vem Desktop e aceita só desktop/console; startMode antigo não muda nada', () => {
  const d = config.defaults();
  assert.equal(d.ui.startModeFromDesktop, 'desktop');
  assert.equal(config.normalize({ ui: { startModeFromDesktop: 'console' } }).ui.startModeFromDesktop, 'console');
  assert.equal(config.normalize({ ui: { startModeFromDesktop: 'x' } }).ui.startModeFromDesktop, 'desktop');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-startmode-'));
  try {
    config.init(dir, () => {});
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ setupDone: true, ui: { startMode: 'console', forkTheme: 'console', soundRev: 9 } }));
    const c = config.load();
    assert.equal(c.ui.startModeFromDesktop, 'desktop');
    assert.equal(resolveStartupMode(c.ui).theme, 'padrao');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
