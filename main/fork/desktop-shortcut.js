'use strict';
// [FORK] First-run Desktop shortcut for packaged Windows builds (main/fork/desktop-shortcut.js).
// Runs once asynchronously after boot (stage 3) using Electron's native shell.writeShortcutLink.
// Respects user deletion: once marked in <dataDir>/desktop-shortcut.json, never recreates.

const fsp = require('fs/promises');
const path = require('path');

async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}

async function resolveTargetExe({ portableExe = process.env.PORTABLE_EXECUTABLE_FILE, execPath = process.execPath } = {}) {
  const portable = String(portableExe || '').trim();
  if (portable && await exists(portable)) return portable;
  const fallback = String(execPath || '').trim();
  if (fallback && await exists(fallback)) return fallback;
  return '';
}

async function ensureDesktopShortcut({
  dataDir,
  desktopDir,
  isPackaged = false,
  platform = process.platform,
  isolatedTest = !!process.env.ORBITALS_DATA_DIR,
  portableExe = process.env.PORTABLE_EXECUTABLE_FILE,
  execPath = process.execPath,
  writeShortcutLink = null,
  shortcutName = 'Orbitals Game.lnk',
  description = 'Orbitals Game',
  log = () => {}
} = {}) {
  if (platform !== 'win32' || !isPackaged || isolatedTest) {
    return { ok: true, skipped: 'env' };
  }
  if (!dataDir || !desktopDir || typeof writeShortcutLink !== 'function') {
    return { ok: false, skipped: 'missing-deps' };
  }

  const markerPath = path.join(dataDir, 'desktop-shortcut.json');
  try {
    const raw = await fsp.readFile(markerPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.done) return { ok: true, skipped: 'already-done' };
  } catch (e) {
    if (e.code !== 'ENOENT') log('[fork:shortcut] marker unreadable:', e.message);
  }

  const target = await resolveTargetExe({ portableExe, execPath });
  if (!target) return { ok: false, skipped: 'no-target' };

  const lnkPath = path.join(desktopDir, shortcutName);
  let created = false;
  if (!(await exists(lnkPath))) {
    try {
      const ok = writeShortcutLink(lnkPath, 'create', {
        target,
        cwd: path.dirname(target),
        description,
        icon: target,
        iconIndex: 0
      });
      created = ok !== false;
    } catch (e) {
      log('[fork:shortcut] writeShortcutLink failed:', e.message);
      return { ok: false, error: e.message };
    }
  }

  try {
    const tmp = `${markerPath}.${process.pid}.tmp`;
    await fsp.mkdir(dataDir, { recursive: true });
    await fsp.writeFile(tmp, JSON.stringify({
      done: true,
      created,
      target,
      shortcutPath: lnkPath,
      createdAt: new Date().toISOString()
    }, null, 2), 'utf8');
    await fsp.rename(tmp, markerPath);
  } catch (e) {
    log('[fork:shortcut] marker write failed:', e.message);
  }

  return { ok: true, created, shortcutPath: lnkPath, target };
}

module.exports = { ensureDesktopShortcut, resolveTargetExe };
