'use strict';
// Fechar o Orbitals pelo Guia no Modo Console (sem explorer.exe) nunca pode deixar tela preta.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { createConsoleBootManager, compileShellHostExe, compileShellHostExeAsync, SHELL_HOST_CS } = require(path.join(ROOT, 'main/fork/console-boot.js'));

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-quitdesk-'));
const power = { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => false };
const reg = { getShellValue: () => '', setShellValue() {}, clearShellValue() {} };

function mgrWith(dir, explorer, extra = {}) {
  return createConsoleBootManager({ dataDir: dir, platform: 'win32', registryAdapter: reg, powerAdapter: power, explorerAdapter: explorer, ...extra });
}

test('quit-desktop: guardian source supports --check-shell / --ensure-explorer and exact relaunch matching', () => {
  assert.ok(SHELL_HOST_CS.includes('"--check-shell"'));
  assert.ok(SHELL_HOST_CS.includes('"--ensure-explorer"'));
  assert.ok(SHELL_HOST_CS.includes('FindRelaunchedOrbitals'));
  assert.ok(SHELL_HOST_CS.includes('pending-restart.flag'));
  assert.ok(!/GetProcessesByName\(procName\);\s*\r?\n\s*if \(again/.test(SHELL_HOST_CS), 'old blind relaunch match removed');
});

test('quit-desktop: compiled guardian answers --self-test and --check-shell', { skip: process.platform !== 'win32' }, () => {
  const dir = tmp();
  try {
    const exe = compileShellHostExe(path.join(dir, 'bin'));
    assert.equal(execFileSync(exe, ['--self-test'], { encoding: 'utf8' }).trim(), 'SELF_TEST_OK');
    let code = 0;
    try { execFileSync(exe, ['--check-shell'], { stdio: 'ignore' }); } catch (e) { code = e.status; }
    assert.ok(code === 0 || code === 1, '--check-shell exits 0 or 1, got ' + code);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('quit-desktop: compileShellHostExeAsync recompiles an outdated guardian', { skip: process.platform !== 'win32' }, async () => {
  const dir = tmp(), bin = path.join(dir, 'bin');
  try {
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, 'MeuHubShellHost.cs'), '// old');
    fs.writeFileSync(path.join(bin, 'MeuHubShellHost.exe'), 'MZ');
    const exe = await compileShellHostExeAsync(bin);
    assert.equal(fs.readFileSync(path.join(bin, 'MeuHubShellHost.cs'), 'utf8').replace(/^\ufeff/, ''), SHELL_HOST_CS);
    assert.equal(execFileSync(exe, ['--self-test'], { encoding: 'utf8' }).trim(), 'SELF_TEST_OK');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('quit-desktop: ensureDesktopBeforeQuit starts Explorer when missing, no-op when present', async () => {
  const dir = tmp();
  try {
    let up = false, starts = 0;
    const m = mgrWith(dir, { isShellRunning: async () => up, startExplorer: async () => { starts++; up = true; }, runUserStartupApps: async () => 0 });
    const r = await m.ensureDesktopBeforeQuit({ reason: 'test' });
    assert.equal(r.explorerStarted, true);
    assert.equal(starts, 1);
    const r2 = await m.ensureDesktopBeforeQuit({ reason: 'test' });
    assert.equal(r2.explorerStarted, false);
    assert.equal(starts, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('quit-desktop: updater restart skips starting Explorer', async () => {
  const dir = tmp();
  try {
    let starts = 0;
    const m = mgrWith(dir, { isShellRunning: async () => false, startExplorer: async () => { starts++; } });
    m.markUpdaterRestart();
    const r = await m.ensureDesktopBeforeQuit({ reason: 'update' });
    assert.equal(r.skipped, true);
    assert.equal(starts, 0);
    assert.equal(m.ensureDesktopDetachedIfNeeded({}), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('quit-desktop: detached safety net respects power actions and runs once', () => {
  const dir = tmp();
  try {
    let detached = 0;
    const m = mgrWith(dir, { isShellRunning: async () => false, ensureDetached: () => { detached++; return true; } }, { argv: ['electron', '.', '--console-shell-boot'] });
    assert.equal(m.ensureDesktopDetachedIfNeeded({ isPowerAction: true }), false);
    assert.equal(m.ensureDesktopDetachedIfNeeded({}), true);
    assert.equal(m.ensureDesktopDetachedIfNeeded({}), false, 'only once');
    assert.equal(detached, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('quit-desktop: main.js routes Guide quit and app:quit through quitToWindows', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  assert.ok(src.includes("if (action === 'quitapp') return quitToWindows("));
  assert.ok(/handle\('app:quit', o => \{ quitToWindows\(/.test(src));
  assert.ok(src.includes('fork.ensureDesktopBeforeQuit({ reason: why })'));
  assert.ok(!src.includes("Quit: Exit Boxshelf chosen in the Home menu'); return app.quit();"));
});
