'use strict';
// [FORK] Acha no PC os apps que o dono quer abrindo junto no boot console (09/12/2026, ROG Ally):
// Armoury Crate (app da Microsoft Store no Ally, ou instalação Win32) e Lossless Scaling (Steam, appid 993090).
// Tudo assíncrono e com tempo limite: roda depois da primeira pintura e nunca segura o processo principal.

const fsp = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');

const LOSSLESS_APPID = '993090';

function run(file, args, timeout = 8000) {
  return new Promise(resolve => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 1 << 20 }, (err, stdout) => {
      resolve({ ok: !err, stdout: String(stdout || ''), error: err ? err.message : '' });
    });
  });
}

async function isFile(p) {
  try { return (await fsp.stat(p)).isFile(); } catch { return false; }
}

// Store: Get-AppxPackage devolve o nome da família e o Id/Executable do app no manifesto
const ARMOURY = { key: 'armourycrate', name: 'Armoury Crate', fallbackProc: 'ArmouryCrateSE' };
// (dono, 20/12/2026) Command Center: a tela do botão da direita do ROG Ally (troca o analógico entre modo
// desktop e controle). Não tem tarefa de inicialização: só sobe com o Explorer, então no boot console o botão
// não fazia nada.
const COMMAND_CENTER = { key: 'commandcenter', name: 'Command Center', fallbackProc: 'CommandCenter' };

async function findStoreApp(namePattern, meta, { runFn = run, log = () => {} } = {}) {
  const ps = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = `$p = Get-AppxPackage -Name '${namePattern}' | Select-Object -First 1; if ($p) { $a = (Get-AppxPackageManifest $p).Package.Applications.Application | Select-Object -First 1; Write-Output ($p.PackageFamilyName + '|' + $a.Id + '|' + $a.Executable) }`;
  const r = await runFn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]);
  if (!r.ok) { log('[fork:startup-detect] Get-AppxPackage failed:', namePattern, r.error); return null; }
  return parseAppxLine(r.stdout, meta);
}

function parseAppxLine(stdout, meta = ARMOURY) {
  const line = String(stdout || '').split(/\r?\n/).map(s => s.trim()).find(s => s.includes('|'));
  if (!line) return null;
  const [pfn, appId, exe] = line.split('|');
  if (!/^[\w.-]+_[a-z0-9]+$/i.test(pfn || '') || !/^[\w.-]+$/.test(appId || '')) return null;
  return {
    key: meta.key,
    name: meta.name,
    aumid: `${pfn}!${appId}`,
    procName: path.basename(String(exe || ''), path.extname(String(exe || ''))) || meta.fallbackProc
  };
}

async function findArmouryCrateWin32({ env = process.env } = {}) {
  const roots = [env.ProgramFiles || env.PROGRAMFILES, env['ProgramFiles(x86)'] || env['PROGRAMFILES(X86)']].filter(Boolean);
  const rel = [
    ['ASUS', 'Armoury Crate SE', 'ArmouryCrateSE.exe'],
    ['ASUS', 'ARMOURY CRATE SE', 'ArmouryCrateSE.exe'],
    ['ASUS', 'ARMOURY CRATE', 'ArmouryCrate.exe'],
    ['ASUS', 'Armoury Crate', 'ArmouryCrate.exe']
  ];
  for (const root of roots) {
    for (const parts of rel) {
      const p = path.join(root, ...parts);
      if (await isFile(p)) return { key: 'armourycrate', name: 'Armoury Crate', path: p };
    }
  }
  return null;
}

// Steam: appmanifest_993090.acf em cada biblioteca listada no libraryfolders.vdf
async function findLosslessScaling({ steamPath = '', log = () => {} } = {}) {
  if (!steamPath) return null;
  const steam = require('../steam');
  const vdf = require('../vdf');
  const root = steam.steamRoot(steamPath);
  if (!root) return null;
  let libs = [];
  try { libs = await steam.probeLibraries(root, { log, timeout: 4000 }); } catch (e) { log('[fork:startup-detect] steam libraries:', e.message); return null; }
  for (const lib of libs) {
    try {
      const txt = await fsp.readFile(path.join(lib, 'steamapps', `appmanifest_${LOSSLESS_APPID}.acf`), 'utf8');
      const dir = vdf.get(vdf.parse(txt.replace(/^\uFEFF/, '')), 'AppState', 'installdir');
      if (!dir) continue;
      const exe = path.join(lib, 'steamapps', 'common', String(dir), 'LosslessScaling.exe');
      if (await isFile(exe)) return { key: 'lossless', name: 'Lossless Scaling', path: exe };
    } catch (e) {
      if (e.code !== 'ENOENT') log('[fork:startup-detect] lossless manifest:', e.message);
    }
  }
  return null;
}

async function detectHandheldStartupApps(opts = {}) {
  const found = [];
  const ac = (await findStoreApp('*ArmouryCrate*', ARMOURY, opts)) || (await findArmouryCrateWin32(opts));
  if (ac) found.push(ac);
  const cc = await findStoreApp('*ASUSCommandCenter*', COMMAND_CENTER, opts);
  if (cc) found.push(cc);
  const ls = await findLosslessScaling(opts);
  if (ls) found.push(ls);
  return found;
}

module.exports = { detectHandheldStartupApps, parseAppxLine, findLosslessScaling, findArmouryCrateWin32, LOSSLESS_APPID, COMMAND_CENTER };
