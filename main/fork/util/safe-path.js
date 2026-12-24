'use strict';
// [FORK] Path guards for anything that arrives from the renderer (see .claude/skills/ipc-security).

const fs = require('fs');
const path = require('path');
const os = require('os');

// true when `child` is strictly inside `root` (never `root` itself, never a sibling such as C:\RootX)
function isInside(child, root) {
  if (!child || !root) return false;
  const rel = path.relative(path.resolve(String(root)), path.resolve(String(child)));
  return !!rel && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel); // uma pasta chamada "..x" está dentro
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

function resolveNativeRealpath(target) {
  const abs = path.resolve(String(target || ''));
  try { return fs.realpathSync.native(abs); } catch { return abs; }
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
  // Raiz de disco se decide pelo texto: perguntar ao Windows acorda um HD parado e segura a thread (26,7 s em 23/12/2026)
  const lexical = path.resolve(raw);
  if (path.parse(lexical).root.toLowerCase() === lexical.toLowerCase()) return 'Não é permitido usar a raiz de um disco.';
  // 8.3 names (C:\PROGRA~1, C:\Users\WEON-A~1) and junctions resolve to their real place before comparing
  const abs = resolveNativeRealpath(raw);
  const withSep = (abs.endsWith(path.sep) ? abs : abs + path.sep).toLowerCase();
  if (path.parse(abs).root.toLowerCase() === withSep) return 'Não é permitido usar a raiz de um disco.';
  const realAppData = appDataDir ? resolveNativeRealpath(appDataDir) : '';
  const { both, notWhole } = protectedAreas(realAppData);
  const env = process.env;
  const neverInside = (kind === 'save' ? [env.SystemRoot || env.windir || 'C:\\Windows', realAppData] : both)
    .filter(Boolean).map(resolveNativeRealpath);
  const realBoth = both.map(resolveNativeRealpath);
  const notWholeAll = (kind === 'save' ? [...notWhole, ...realBoth] : notWhole).map(resolveNativeRealpath);
  for (const b of neverInside) {
    if (isSameOrInside(abs, b)) return `Pasta do sistema/do app não permitida: ${b}`;
  }
  for (const b of realBoth) {
    if (isInside(b, abs)) return `Essa pasta contém uma pasta do sistema/do app (${b}). Escolha uma subpasta.`;
  }
  for (const b of notWholeAll) {
    if (path.resolve(b).toLowerCase() === abs.toLowerCase()) return 'Escolha uma subpasta, não a pasta inteira (usuário, Documentos, AppData, Arquivos de Programas…).';
    if (isInside(b, abs)) return `Essa pasta contém ${b}. Escolha uma subpasta.`;
  }
  return '';
}

// A medição recebe um caminho canônico já resolvido com fs.promises.realpath.
function protectedInstallRoot(dir, appDataDir) {
  const { both, notWhole } = protectedAreas(appDataDir);
  return isSameOrInside(path.parse(dir).root, dir)
    || [...both, ...notWhole].some(p => isSameOrInside(p, dir))
    || [process.env.SystemRoot || process.env.windir, appDataDir].some(p => p && isInside(dir, p));
}

module.exports = { protectedInstallRoot, isInside, isSameOrInside, assertInside, dangerousRootReason };
