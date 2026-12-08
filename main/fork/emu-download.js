'use strict';
// [FORK] Onboarding slice 3 (docs/ONBOARDING-PLAN.md D4, D5): downloads an emulator for Windows from its official
// source only, checks it, unpacks it into a NEW folder inside the folder the person chose and finds its program.
// Nothing here comes from the renderer but an emulator id: the folder is the one this module asked for itself.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { isInside, dangerousRootReason } = require('./util/safe-path');
const { extractZipSafe, safeRelParts } = require('./auto-updater');

const GH_HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
const gh = (repo, asset) => ({ from: 'github', repo, api: `https://api.github.com/repos/${repo}/releases/latest`, asset, hosts: GH_HOSTS });

// Checked against the real releases on 01/12/2026 (plan, "Emuladores baixados"). `exe` must be one of the console's
// exeNames in main/systems.js (tests/fork/emu-download.test.js holds that), so the shelf finds it like any other.
const SOURCES = [
  { id: 'pcsx2', name: 'PCSX2', systems: ['ps2'], exe: ['pcsx2-qt.exe'], ...gh('PCSX2/pcsx2', /^pcsx2-v[\d.]+-windows-x64-qt\.7z$/i) },
  { id: 'rpcs3', name: 'RPCS3', systems: ['ps3'], exe: ['rpcs3.exe'], ...gh('RPCS3/rpcs3-binaries-win', /^rpcs3-v[\w.-]+_win64(_msvc)?\.7z$/i) },
  { id: 'shadps4', name: 'shadPS4', systems: ['ps4'], exe: ['shadPS4.exe'], ...gh('shadps4-emu/shadPS4', /^shadps4-win64-sdl-[\d.]+\.zip$/i) },
  { id: 'ppsspp', name: 'PPSSPP', systems: ['psp'], exe: ['PPSSPPWindows64.exe'], ...gh('hrydgard/ppsspp', /^ppsspp-v[\d.]+-windows-x64\.zip$/i) },
  { id: 'cemu', name: 'Cemu', systems: ['wiiu'], exe: ['Cemu.exe'], ...gh('cemu-project/Cemu', /^cemu-[\d.]+-windows-x64\.zip$/i) },
  { id: 'dolphin', name: 'Dolphin', systems: ['gc', 'wii'], exe: ['Dolphin.exe'], from: 'dolphin', api: 'https://dolphin-emu.org/update/latest/beta',
    asset: /^https:\/\/dl\.dolphin-emu\.org\/releases\/[\w.-]+\/dolphin-[\w.-]+-x64\.7z$/i, hosts: ['dolphin-emu.org', 'dl.dolphin-emu.org'] },
  { id: 'xemu', name: 'xemu', systems: ['xbox'], exe: ['xemu.exe'], ...gh('xemu-project/xemu', /^xemu-[\d.]+-windows-x86_64\.zip$/i) },
  { id: 'xenia', name: 'Xenia Canary', systems: ['x360'], exe: ['xenia_canary.exe'], ...gh('xenia-canary/xenia-canary-releases', /^xenia_canary_windows_?\.zip$/i) },
  { id: 'azahar', name: 'Azahar', systems: ['n3ds'], exe: ['azahar.exe'], ...gh('azahar-emu/azahar', /^azahar-windows-msvc-[\d.]+\.zip$/i) },
  { id: 'eden', name: 'Eden', systems: ['sw'], exe: ['eden.exe'], from: 'forgejo', api: 'https://git.eden-emu.dev/api/v1/repos/eden-emu/eden/releases/latest',
    asset: /^eden-windows-v[\d.]+-amd64-msvc-standard\.zip$/i, hosts: ['git.eden-emu.dev', 'stable.eden-emu.dev'] },
  // every console with a RetroArch core (main/systems.js raCore) that has no emulator of its own above
  { id: 'retroarch', name: 'RetroArch', systems: 'retro', exe: ['retroarch.exe'], from: 'libretro', api: 'https://buildbot.libretro.com/stable/',
    hosts: ['buildbot.libretro.com'] }
];

const MAX_REDIRECTS = 5;
const ID = /^[a-z0-9]{2,16}$/;

const USER_DATA_DIRS = new Set([
  'bios', 'memcards', 'sstates', 'inis', 'saves', 'states', 'user', 'portable',
  'config', 'cheats', 'textures', 'covers', 'screenshots', 'dev_hdd0', 'mlc01',
  'nand', 'sdmc', 'sysdata', 'shaders', 'cache', 'roms', 'games', 'playlists', 'thumbnails'
]);
const USER_DATA_FILES = new Set([
  'retroarch.cfg', 'retroarch-core-options.cfg', 'settings.ini', 'pcsx2.ini',
  'qt-config.ini', 'hotkeys.ini', 'controls.ini', 'portable.txt', 'portable.ini'
]);

function readMetaVersion(exePath) {
  if (!exePath) return '';
  try {
    const metaPath = path.join(path.dirname(exePath), '.orbitals-emu.json');
    if (fs.existsSync(metaPath)) {
      const m = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (m && m.version) return String(m.version).trim();
    }
  } catch (e) { /* ignore broken meta */ }
  return '';
}

function readExeFileVersion(exePath) {
  if (!exePath || process.platform !== 'win32') return Promise.resolve('');
  return new Promise(resolve => {
    const script = `$ErrorActionPreference='SilentlyContinue'; $v=(Get-Item -LiteralPath $env:ORB_EXE).VersionInfo; $s=if($v.ProductVersion){$v.ProductVersion}elseif($v.FileVersion){$v.FileVersion}else{''}; Write-Output $s`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true, timeout: 4000, env: { ...process.env, ORB_EXE: exePath }
    }, (err, out) => {
      if (err) return resolve('');
      const clean = String(out || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      resolve(clean && clean !== '0.0.0.0' ? clean : '');
    });
  });
}

async function detectInstalledVersion(exePath) {
  if (!exePath) return '';
  const meta = readMetaVersion(exePath);
  if (meta) return meta;
  return readExeFileVersion(exePath);
}

function normVer(v) {
  return String(v || '').trim().replace(/^v/i, '').toLowerCase();
}

function isProtectedInstallDir(dir) {
  const low = path.resolve(String(dir || '')).toLowerCase();
  const pf = (process.env.ProgramFiles || 'C:\\Program Files').toLowerCase();
  const pf86 = (process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)').toLowerCase();
  const winDir = (process.env.SystemRoot || 'C:\\Windows').toLowerCase();
  return low === pf || low.startsWith(pf + '\\') || low === pf86 || low.startsWith(pf86 + '\\') || low === winDir || low.startsWith(winDir + '\\');
}

async function copyOverlayPreservingUserData(srcDir, destDir) {
  const entries = await fsp.readdir(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    const low = ent.name.toLowerCase();
    const from = path.join(srcDir, ent.name);
    const to = path.join(destDir, ent.name);
    if (ent.isDirectory()) {
      if (USER_DATA_DIRS.has(low) && fs.existsSync(to)) continue;
      await fsp.mkdir(to, { recursive: true });
      await copyOverlayPreservingUserData(from, to);
    } else if (ent.isFile()) {
      if ((USER_DATA_FILES.has(low) || low.endsWith('.orbitals.bak')) && fs.existsSync(to)) continue;
      await fsp.mkdir(path.dirname(to), { recursive: true });
      await fsp.copyFile(from, to);
    }
  }
}

function sourceById(id) { return SOURCES.find(s => s.id === id) || null; }

// https, a host of this source, and on github.com only this source's own repository
function allowed(rawUrl, src) {
  let u; try { u = new URL(String(rawUrl)); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (!src.hosts.includes(host)) return false;
  if (host === 'github.com') return u.pathname.toLowerCase().startsWith(`/${src.repo.toLowerCase()}/releases/download/`);
  return true;
}

// newest "x.y.z" folder in the libretro buildbot's stable listing
function newestStable(html) {
  const vs = [...String(html).matchAll(/href="\/stable\/(\d+)\.(\d+)\.(\d+)\/"/g)].map(m => [+m[1], +m[2], +m[3]]);
  vs.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  return vs.length ? vs[0].join('.') : '';
}

// What to download: { version, url, file, size, sha256 } (size 0 / sha256 '' when the source publishes none)
function pickRelease(src, body) {
  if (src.from === 'libretro') {
    const v = newestStable(body); if (!v) throw new Error('Não achei a versão estável do RetroArch.');
    return { version: v, url: `https://buildbot.libretro.com/stable/${v}/windows/x86_64/RetroArch.7z`, file: 'RetroArch.7z', size: 0, sha256: '' };
  }
  if (src.from === 'dolphin') {
    const a = (Array.isArray(body && body.artifacts) ? body.artifacts : []).find(x => x && x.system === 'Windows x64' && src.asset.test(String(x.url || '')));
    if (!a) throw new Error('A página do Dolphin não trouxe a versão para Windows.');
    return { version: String(body.shortrev || '').slice(0, 40), url: a.url, file: path.posix.basename(new URL(a.url).pathname), size: 0, sha256: '' };
  }
  const a = (Array.isArray(body && body.assets) ? body.assets : []).find(x => x && src.asset.test(String(x.name || '')));
  if (!a) throw new Error(`A versão mais nova do ${src.name} não tem o arquivo para Windows.`);
  const dig = /^sha256:([0-9a-f]{64})$/i.exec(String(a.digest || ''));
  return { version: String(body.tag_name || '').slice(0, 80), url: String(a.browser_download_url || ''), file: String(a.name),
    size: Number(a.size) > 0 ? Number(a.size) : 0, sha256: dig ? dig[1].toLowerCase() : '' };
}

// a free folder name: never one that already exists (the plan: nothing is overwritten)
async function freeDir(root, name) {
  for (let i = 1; i < 100; i++) {
    const d = path.join(root, i === 1 ? name : `${name} (${i})`);
    try { await fsp.access(d); } catch { return d; }
  }
  throw new Error('Pastas demais com o mesmo nome.');
}

// every entry under dir: a link or junction aborts (it could point outside), the rest must be inside dir
async function assertTreeInside(dir) {
  const stack = [dir]; let n = 0;
  while (stack.length) {
    const d = stack.pop();
    for (const e of await fsp.readdir(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isSymbolicLink()) throw new Error(`Atalho recusado dentro do pacote: ${e.name}`);
      if (!isInside(full, dir)) throw new Error('Arquivo fora da pasta recusado.');
      if (e.isDirectory()) stack.push(full);
      if (++n > 60000) throw new Error('Pacote com arquivos demais.');
    }
  }
}

async function findProgram(dir, names, depth = 3) {
  const want = new Set(names.map(n => n.toLowerCase()));
  let level = [dir];
  for (let i = 0; i <= depth && level.length; i++) {
    const next = [];
    for (const d of level) {
      let ents = []; try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { continue; }
      const hit = ents.find(e => e.isFile() && want.has(e.name.toLowerCase()));
      if (hit) return path.join(d, hit.name);
      for (const e of ents) if (e.isDirectory()) next.push(path.join(d, e.name));
    }
    level = next;
  }
  return '';
}

function createEmuDownload({ dataDir, docsDir, log = () => {}, fetchFn = globalThis.fetch, emit = () => {}, pickDir = async () => '',
  tarExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), retroSystems = [], platform = process.platform, now = Date.now } = {}) {
  const logf = (...a) => log('[fork:emu-download]', ...a);
  let root = docsDir ? path.join(docsDir, 'Orbitals', 'Emuladores') : '';
  const running = new Map();

  const systemsOf = s => (s.systems === 'retro' ? retroSystems.slice() : s.systems.slice());

  function list() {
    return { supported: platform === 'win32', root,
      items: SOURCES.map(s => ({ id: s.id, name: s.name, systems: systemsOf(s) })) };
  }

  // the folder may not exist yet: its nearest existing parent is resolved (8.3 short names, junctions), so a folder still
  // to be made is judged by where it will really be
  async function realish(dir) {
    let cur = path.resolve(String(dir));
    const rest = [];
    for (let i = 0; i < 64; i++) {
      try { return path.join(await fsp.realpath(cur), ...rest); } catch (e) {
        if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
        const up = path.dirname(cur);
        if (up === cur) break;
        rest.unshift(path.basename(cur));
        cur = up;
      }
    }
    return path.resolve(String(dir));
  }
  async function checkRoot(dir) {
    const real = await realish(dir);
    const why = dangerousRootReason(real, { appDataDir: dataDir, kind: 'media' });
    if (why) throw new Error(why);
    return real;
  }

  async function chooseRoot() {
    const d = await pickDir();
    if (!d) return { canceled: true, root };
    root = await checkRoot(d);
    return { canceled: false, root };
  }

  // one GET with redirects followed by hand, each hop checked against the source's hosts
  async function request(url, src, ms) {
    let cur = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!allowed(cur, src)) throw new Error(`Endereço fora da fonte oficial recusado: ${new URL(cur).hostname}`);
      const res = await fetchFn(cur, { redirect: 'manual', headers: { 'User-Agent': 'Orbitals-Game', Accept: '*/*' }, signal: AbortSignal.timeout(ms) });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location'); if (!loc) throw new Error('Redirecionamento sem destino.');
        if (res.body && res.body.cancel) await res.body.cancel().catch(e => logf('cancel redirect body:', e.message));
        cur = new URL(loc, cur).toString(); continue;
      }
      if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
        const at = Number(res.headers.get('x-ratelimit-reset')) * 1000, min = at > now() ? Math.ceil((at - now()) / 60000) : 0;
        throw new Error(`O GitHub limitou as consultas deste PC. Tente de novo ${min ? `em ${min} min` : 'daqui a pouco'}.`);
      }
      if (!res.ok) throw new Error(`A fonte respondeu ${res.status}.`);
      return res;
    }
    throw new Error('Redirecionamentos demais.');
  }

  async function resolve(src) {
    const res = await request(src.api, src, 20000);
    const body = src.from === 'libretro' ? (await res.text()).slice(0, 2e6) : await res.json();
    const rel = pickRelease(src, body);
    if (!allowed(rel.url, src)) throw new Error('O arquivo não está na fonte oficial.');
    return rel;
  }

  async function download(res, file, rel, progress) {
    const total = rel.size || Number(res.headers.get('content-length')) || 0;
    const hash = crypto.createHash('sha256'); let got = 0, last = 0;
    const out = fs.createWriteStream(file);
    try {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        const buf = Buffer.from(value); got += buf.length; hash.update(buf);
        if (got > 2 * 1024 ** 3) throw new Error('Arquivo grande demais.');
        if (!out.write(buf)) await new Promise(r => out.once('drain', r));
        const t = Date.now(); if (t - last > 200) { last = t; progress('download', total ? Math.min(99, Math.round(got * 100 / total)) : 0, got, total); }
      }
      await new Promise((r, j) => { out.once('error', j); out.end(r); });
    } catch (e) { out.destroy(); throw e; }
    if (rel.size && got !== rel.size) throw new Error(`Download incompleto (${got} de ${rel.size} bytes).`);
    if (rel.sha256 && hash.digest('hex') !== rel.sha256) throw new Error('O arquivo baixado não confere com o publicado (SHA-256).');
    return got;
  }

  const run = (args, ms) => new Promise((ok, fail) => execFile(tarExe, args, { windowsHide: true, timeout: ms, maxBuffer: 64 << 20 },
    (err, out) => (err ? fail(err) : ok(String(out)))));

  // .7z through Windows' own tar (libarchive): the names are checked before anything is written
  async function unpack(file, out) {
    if (/\.zip$/i.test(file)) { await extractZipSafe(file, out, null, { maxEntries: 20000 }); return; }
    const names = (await run(['-tf', file], 120e3)).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!names.length) throw new Error('Pacote vazio.');
    for (const n of names) if (/^[-@]/.test(n) || !safeRelParts(n.replace(/\/$/, ''))) throw new Error(`Caminho inseguro recusado dentro do pacote: ${n}`);
    await fsp.mkdir(out, { recursive: true });
    await run(['-xf', file, '-C', out], 15 * 60e3);
  }

  async function get(id) {
    if (platform !== 'win32') throw new Error('O download de emuladores é só para Windows por enquanto.');
    if (!ID.test(String(id))) throw new Error('Emulador desconhecido.');
    const src = sourceById(id); if (!src) throw new Error('Emulador desconhecido.');
    if (running.has(id)) return running.get(id);
    const p = (async () => {
      const progress = (stage, pct = 0, got = 0, total = 0) => emit({ id, stage, pct, got, total });
      const base = await checkRoot(root);
      const work = path.join(base, '.orbitals-download');
      const tmpFile = path.join(work, `${id}-${Date.now()}`);
      const stage = `${tmpFile}-x`;
      try {
        progress('resolve');
        const rel = await resolve(src);
        await fsp.mkdir(work, { recursive: true });
        const ext = /\.7z$/i.test(rel.file) ? '.7z' : '.zip';
        const res = await request(rel.url, src, 30 * 60e3);
        const bytes = await download(res, tmpFile + ext, rel, progress);
        progress('extract', 100, bytes, bytes);
        await unpack(tmpFile + ext, stage);
        await assertTreeInside(stage);
        // a package with one folder at the top: that folder is the emulator's
        const top = await fsp.readdir(stage, { withFileTypes: true });
        const inner = top.length === 1 && top[0].isDirectory() ? path.join(stage, top[0].name) : stage;
        const dest = await freeDir(base, src.name);
        await fsp.rename(inner, dest);
        const exe = await findProgram(dest, src.exe);
        if (!exe) throw new Error(`Baixei o ${src.name}, mas não achei o programa dentro do pacote.`);
        try {
          await fsp.writeFile(path.join(path.dirname(exe), '.orbitals-emu.json'), JSON.stringify({ id, version: rel.version, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
        } catch (e) { logf('meta write:', e.message); }
        logf(src.name, rel.version, '→', dest);
        progress('done', 100, bytes, bytes);
        return { ok: true, id, name: src.name, version: rel.version, dir: dest, exe, systems: systemsOf(src) };
      } catch (e) {
        logf(src.name, 'falhou:', e.message);
        progress('error');
        throw e;
      } finally {
        for (const f of [tmpFile + '.7z', tmpFile + '.zip', stage]) await fsp.rm(f, { recursive: true, force: true }).catch(e => logf('limpeza', f, e.message));
        await fsp.rmdir(work).catch(e => logf('pasta de trabalho ficou (outro download em curso?):', e.code || e.message));
        running.delete(id);
      }
    })();
    running.set(id, p);
    return p;
  }

  async function checkUpdate(id, exePath) {
    if (!ID.test(String(id))) return { supported: false, id, error: 'Emulador desconhecido.' };
    const src = sourceById(id);
    if (!src) return { supported: false, id, error: 'Sem atualização automática oficial para este emulador.' };
    const installedVersion = await detectInstalledVersion(exePath);
    try {
      const rel = await resolve(src);
      const latestVersion = rel.version || '';
      const updateAvailable = !!(latestVersion && normVer(latestVersion) !== normVer(installedVersion));
      return { supported: true, id, name: src.name, installedVersion, latestVersion, updateAvailable };
    } catch (e) {
      return { supported: true, id, name: src.name, installedVersion, latestVersion: '', updateAvailable: false, error: e.message };
    }
  }

  async function updateInPlace(id, exePath) {
    if (platform !== 'win32') throw new Error('A atualização de emuladores é só para Windows por enquanto.');
    if (!ID.test(String(id))) throw new Error('Emulador desconhecido.');
    const src = sourceById(id);
    if (!src) throw new Error('Este emulador não possui atualização automática oficial configurada.');
    if (!exePath || !fs.existsSync(exePath)) throw new Error('Aponte o executável do emulador antes de atualizar.');
    const targetDir = path.dirname(path.resolve(exePath));
    if (isProtectedInstallDir(targetDir)) {
      throw new Error('Emulador instalado em pasta protegida do Windows (Program Files). Use uma instalação portátil para atualizar automaticamente.');
    }
    const why = dangerousRootReason(targetDir, { appDataDir: dataDir, kind: 'media' });
    if (why) throw new Error(why);
    if (running.has(id)) return running.get(id);

    const p = (async () => {
      const progress = (stage, pct = 0, got = 0, total = 0) => emit({ id, stage, pct, got, total, update: true });
      const work = path.join(targetDir, '.orbitals-update');
      const tmpFile = path.join(work, `${id}-${Date.now()}`);
      const stage = `${tmpFile}-x`;
      try {
        progress('resolve');
        const rel = await resolve(src);
        const installedVersion = await detectInstalledVersion(exePath);
        if (rel.version && normVer(rel.version) === normVer(installedVersion)) {
          progress('done', 100, 0, 0);
          return { ok: true, alreadyLatest: true, id, name: src.name, version: rel.version, exe: exePath };
        }
        await fsp.mkdir(work, { recursive: true });
        const ext = /\.7z$/i.test(rel.file) ? '.7z' : '.zip';
        const res = await request(rel.url, src, 30 * 60e3);
        const bytes = await download(res, tmpFile + ext, rel, progress);
        progress('extract', 100, bytes, bytes);
        await unpack(tmpFile + ext, stage);
        await assertTreeInside(stage);
        const top = await fsp.readdir(stage, { withFileTypes: true });
        const inner = top.length === 1 && top[0].isDirectory() ? path.join(stage, top[0].name) : stage;
        const foundExe = await findProgram(inner, src.exe);
        if (!foundExe) throw new Error(`Baixei o ${src.name}, mas não achei o executável dentro do pacote.`);
        progress('apply', 100, bytes, bytes);
        await copyOverlayPreservingUserData(inner, targetDir);
        await fsp.writeFile(path.join(targetDir, '.orbitals-emu.json'), JSON.stringify({ id, version: rel.version, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
        logf(`${src.name} atualizado para ${rel.version} em ${targetDir} (saves/BIOS/configs preservados)`);
        progress('done', 100, bytes, bytes);
        return { ok: true, alreadyLatest: false, id, name: src.name, version: rel.version, exe: exePath };
      } catch (e) {
        logf(src.name, 'update falhou:', e.message);
        progress('error');
        throw e;
      } finally {
        for (const f of [tmpFile + '.7z', tmpFile + '.zip', stage]) await fsp.rm(f, { recursive: true, force: true }).catch(e => logf('limpeza', f, e.message));
        await fsp.rm(work, { recursive: true, force: true }).catch(e => logf('limpeza work', e.message));
        running.delete(id);
      }
    })();
    running.set(id, p);
    return p;
  }

  return { list, chooseRoot, get, checkUpdate, updateInPlace, get root() { return root; } };
}

module.exports = { createEmuDownload, SOURCES, allowed, pickRelease, newestStable, sourceById, readMetaVersion, detectInstalledVersion, copyOverlayPreservingUserData, isProtectedInstallDir };
