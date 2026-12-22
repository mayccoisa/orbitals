'use strict';
// [FORK] Sobra do portátil ao lado do app em pasta (dono, 21/12/2026).
// O atualizador do app em pasta só troca os arquivos da pasta: o OrbitalsGame.exe portátil de antes ficava ali, na
// versão velha, com os atalhos presos nele. Aberto por engano, ele ainda tomava o alvo do boot console.
// Aqui, com o app em pasta já aberto: atalhos e "Iniciar com o Windows" que chamavam o portátil passam para o exe
// atual, e só então o portátil vai para a Lixeira. Portátil mais novo, ou de versão que não dá para ler, fica.

const fsp = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const { compareSemver } = require('./auto-updater');

const PORTABLE_EXE = 'OrbitalsGame.exe';
const samePath = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();

// O Windows grava o atalho com o caminho por extenso; o app pode ter sido aberto pelo nome curto (C:\\Users\\NOMECO~1).
// O arquivo pode já ter saído dali: nesse caso vale a pasta por extenso com o nome dele.
async function longPath(p) {
  const full = path.resolve(String(p || ''));
  try { return await fsp.realpath(full); } catch { /* o arquivo não existe mais: tenta pela pasta */ }
  try { return path.join(await fsp.realpath(path.dirname(full)), path.basename(full)); } catch { return full; } // nem a pasta existe: fica como veio
}

async function isFile(p) {
  try { return (await fsp.stat(p)).isFile(); } catch { return false; } // ausente = nada a fazer
}

// { product, version } do próprio .exe; o caminho vai por variável de ambiente, nunca dentro do script
function readExeInfo(exe) {
  const ps = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = '$v = (Get-Item -LiteralPath $env:ORB_EXE).VersionInfo; [Console]::Out.Write($v.ProductName + "|" + $v.ProductVersion)';
  return new Promise((resolve, reject) => {
    execFile(ps, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 15000, env: { ...process.env, ORB_EXE: exe } }, (err, out) => {
      if (err) { reject(err); return; }
      const [product = '', version = ''] = String(out || '').trim().split('|');
      resolve({ product: product.trim(), version: version.trim() });
    });
  });
}

function shortcutPaths({ desktopDir = '', env = process.env } = {}) {
  const name = 'Orbitals Game.lnk';
  const roaming = String(env.APPDATA || '').trim();
  return [
    desktopDir && path.join(desktopDir, name),
    roaming && path.join(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs', name),
    roaming && path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', name)
  ].filter(Boolean);
}

// Atalhos e "Iniciar com o Windows" que chamam `from` passam para `to`. Também usado pela migração do portátil.
async function moveRefs({ from, to, shortcuts = [], readShortcutLink, writeShortcutLink, loginItem = null, log = () => {} }) {
  let moved = 0;
  let failed = 0;
  const fromLong = await longPath(from);
  for (const lnk of shortcuts) {
    if (!(await isFile(lnk))) continue; // atalho que a pessoa apagou não volta
    try {
      const { target } = readShortcutLink(lnk);
      if (!target || (!samePath(target, from) && !samePath(await longPath(target), fromLong))) continue;
      const ok = writeShortcutLink(lnk, 'update', { target: to, cwd: path.dirname(to), icon: to, iconIndex: 0 });
      if (ok === false) throw new Error('o Windows recusou o atalho');
      moved++;
    } catch (e) {
      failed++;
      log('[fork:old-version] atalho não corrigido:', path.basename(path.dirname(lnk)), e.message);
    }
  }
  try {
    if (loginItem && loginItem.pointsTo(from)) { loginItem.moveTo(to); moved++; }
  } catch (e) {
    failed++;
    log('[fork:old-version] início com o Windows não corrigido:', e.message);
  }
  return { moved, failed };
}

async function retireOldPortable({
  execPath = process.execPath,
  currentVersion = '',
  isPackaged = false,
  platform = process.platform,
  portableExe = process.env.PORTABLE_EXECUTABLE_FILE || '',
  isolatedTest = !!process.env.ORBITALS_DATA_DIR,
  shortcuts = [],
  readShortcutLink,
  writeShortcutLink,
  loginItem = null, // { pointsTo(exe), moveTo(exe) }
  trashItem,
  exeInfo = readExeInfo,
  log = () => {}
} = {}) {
  if (platform !== 'win32' || !isPackaged || portableExe || isolatedTest) return { skipped: 'env' };
  const old = path.join(path.dirname(execPath), PORTABLE_EXE);
  if (samePath(old, execPath)) return { skipped: 'env' };

  const present = await isFile(old);
  if (present) {
    let info;
    try { info = await exeInfo(old); } catch (e) { log('[fork:old-version] versão ilegível, portátil mantido:', e.message); return { skipped: 'unreadable' }; }
    const older = /^\d+\.\d+\.\d+/.test(info.version) && compareSemver(info.version, currentVersion) <= 0;
    if (info.product !== 'Orbitals Game' || !older) {
      log('[fork:old-version] portátil mantido:', info.product || '?', info.version || '?', 'atual', currentVersion);
      return { skipped: 'not-older' };
    }
  }

  const { moved, failed } = await moveRefs({ from: old, to: execPath, shortcuts, readShortcutLink, writeShortcutLink, loginItem, log });

  let trashed = false;
  if (present && !failed) { // com algo ainda preso no portátil, ele fica até a próxima abertura
    try { await trashItem(old); trashed = true; } catch (e) { log('[fork:old-version] portátil não removido:', e.message); }
  }
  if (moved || trashed) log('[fork:old-version] atalhos corrigidos:', moved, '| portátil antigo na Lixeira:', trashed);
  return { moved, failed, trashed };
}

module.exports = { retireOldPortable, moveRefs, shortcutPaths, readExeInfo, PORTABLE_EXE };
