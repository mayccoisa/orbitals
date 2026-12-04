'use strict';
// [FORK] Quit guard & startup mode resolution (main/fork/quit-guard.js).
// 1. Prevents Explorer's Startup/Run from relaunching Orbitals right after the user explicitly quit.
// 2. Resolves whether Orbitals starts in Console (fullscreen) or Desktop (windowed) mode.

const fs = require('fs');
const path = require('path');

const FLAG_NAME = 'user-quit.flag';
const DEFAULT_SUPPRESS_MS = 25000;

function markUserQuit(dataDir, now = Date.now) {
  if (!dataDir) return false;
  try {
    const file = path.join(dataDir, FLAG_NAME);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ at: Number(now()) || Date.now() }), 'utf8');
    fs.renameSync(tmp, file);
    return true;
  } catch {
    return false;
  }
}

function shouldSuppressStartupRelaunch(dataDir, { argv = process.argv, now = Date.now, windowMs = DEFAULT_SUPPRESS_MS } = {}) {
  if (!dataDir) return false;
  if (Array.isArray(argv) && argv.includes('--console-shell-boot')) return false;
  const file = path.join(dataDir, FLAG_NAME);
  if (!fs.existsSync(file)) return false;
  let parsed = null;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    parsed = null;
  }
  try { fs.unlinkSync(file); } catch { /* one-shot flag */ }
  const at = parsed && Number(parsed.at);
  if (!Number.isFinite(at) || at <= 0) return false;
  const age = (Number(now()) || Date.now()) - at;
  return age >= 0 && age <= windowMs;
}

function resolveStartupMode(ui = {}, { consoleShellBoot = false, windowed = false } = {}) {
  if (consoleShellBoot) {
    return { mode: 'console', theme: 'console', wantFullscreen: !windowed };
  }
  const pref = ui && ui.startMode;
  if (pref === 'desktop') {
    return { mode: 'desktop', theme: 'padrao', wantFullscreen: false };
  }
  if (pref === 'console') {
    return { mode: 'console', theme: 'console', wantFullscreen: !windowed };
  }
  const isConsole = !!(ui && ui.forkTheme === 'console');
  return {
    mode: isConsole ? 'console' : 'desktop',
    theme: isConsole ? 'console' : 'padrao',
    wantFullscreen: !windowed && (ui ? ui.startFullscreen !== false : true)
  };
}

module.exports = {
  markUserQuit,
  shouldSuppressStartupRelaunch,
  resolveStartupMode,
  FLAG_NAME,
  DEFAULT_SUPPRESS_MS
};
