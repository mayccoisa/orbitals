'use strict';
// [FORK] Path guards for anything that arrives from the renderer (see .claude/skills/ipc-security).

const fs = require('fs');
const path = require('path');
const os = require('os');

// true when `child` is strictly inside `root` (never `root` itself, never a sibling such as C:\RootX)
function isInside(child, root) {
  if (!child || !root) return false;
  const rel = path.relative(path.resolve(String(root)), path.resolve(String(child)));
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function isSameOrInside(child, root) {
  if (!child || !root) return false;
  return path.resolve(String(child)).toLowerCase() === path.resolve(String(root)).toLowerCase() || isInside(child, root);
}

function assertInside(child, roots, msg = 'Caminho não permitido.') {
  const list = (Array.isArray(roots) ? roots : [roots]).filter(Boolean);
  if (!child || !list.some(r => isInside(child, r))) throw new Error(msg);
  return path.resolve(String(child));
}

// Device / long-path prefixes (\\?\C:\, \\.\C:\, \\?\UNC\…) dodge every comparison below: never accepted.
const DEVICE_PREFIX = /^[\\/]{2}[?.][\\/]/;

function protectedAreas(appDataDir) {
  const env = process.env;
  const home = os.homedir();
  // areas that must not be inside a root, nor contain one
  const both = [env.SystemRoot || env.windir || 'C:\\Windows', env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData, appDataDir].filter(Boolean);
  // AppData itself: a capture tool may write inside it, but the whole folder (or one holding it) never
  const appRoots = [env.APPDATA, env.LOCALAPPDATA].filter(Boolean);
  // folders that may hold a root (Pictures\Capturas) but must not BE one or sit inside one
  const notWhole = [home, ...['Documents', 'Desktop', 'Downloads', 'Pictures', 'Videos', 'Music'].map(n => home && path.join(home, n)), ...appRoots].filter(Boolean);
  return { both, notWhole, home };
}

// Folders the user may NOT pick as a capture/save root. A capture root becomes readable by the
// renderer (bsfile) and its files deletable; a save root is swapped on restore.
// Pictures\X or Videos\X are fine; a whole Documents/Desktop/profile, or a folder holding one, never.
// kind 'save': an emulator's save folder legitimately lives INSIDE AppData, LocalAppData, Program Files
// or Documents (Dolphin, DuckStation…); it still may not be one of them, contain one, or touch Windows
// or the app's own data.
function dangerousRootReason(dir, { appDataDir = '', kind = 'media' } = {}) {
  if (!dir || !String(dir).trim()) return 'Pasta vazia.';
  const raw = String(dir).trim();
  if (DEVICE_PREFIX.test(raw)) return 'Caminho de dispositivo (\\\\?\\ ou \\\\.\\) não é permitido.';
  if (!path.isAbsolute(raw) || !/^([a-zA-Z]:[\\/]|[\\/]{2}[^\\/?.][^\\/]*[\\/][^\\/]+)/.test(raw)) return 'Use um caminho completo (ex.: D:\\Capturas).';
  // 8.3 names (C:\PROGRA~1) and junctions resolve to their real place before comparing
  let abs = path.resolve(raw);
  try { abs = fs.realpathSync.native(abs); } catch { /* not created yet: compare the name as typed */ }
  const withSep = (abs.endsWith(path.sep) ? abs : abs + path.sep).toLowerCase();
  if (path.parse(abs).root.toLowerCase() === withSep) return 'Não é permitido usar a raiz de um disco.';
  const { both, notWhole } = protectedAreas(appDataDir);
  const env = process.env;
  const neverInside = kind === 'save' ? [env.SystemRoot || env.windir || 'C:\\Windows', appDataDir].filter(Boolean) : both;
  const notWholeAll = kind === 'save' ? [...notWhole, ...both] : notWhole;
  for (const b of neverInside) {
    if (isSameOrInside(abs, b)) return `Pasta do sistema/do app não permitida: ${b}`;
  }
  for (const b of both) {
    if (isInside(b, abs)) return `Essa pasta contém uma pasta do sistema/do app (${b}). Escolha uma subpasta.`;
  }
  for (const b of notWholeAll) {
    if (path.resolve(b).toLowerCase() === abs.toLowerCase()) return 'Escolha uma subpasta, não a pasta inteira (usuário, Documentos, AppData, Arquivos de Programas…).';
    if (isInside(b, abs)) return `Essa pasta contém ${b}. Escolha uma subpasta.`;
  }
  return '';
}

module.exports = { isInside, isSameOrInside, assertInside, dangerousRootReason };
