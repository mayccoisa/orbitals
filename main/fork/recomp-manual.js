'use strict';
// [FORK] Recompilações, slice 3 (docs/RECOMP-LAUNCHER-PLAN.md, D3): recomps kept by hand in folders the owner chose
// (on the owner's PC, J:\Recomps). Each folder or .zip directly inside a chosen folder is one copy of a game; the name
// says which game and which version ("OrbitalsPCRecomp-0.1.5", "OrbitalsPCRecomp-0.1.6-windows-x64.zip").
//   - the game on the shelf is the highest-version folder that has a program;
//   - a .zip of the same game with a higher version is "Versão nova encontrada";
//   - "Extrair e trocar" unpacks it next to the old folder (never over it), copies the old folder's saves and settings
//     into the new one, and the old folder stays untouched as the backup. "Desfazer" only renames the new folder out
//     of the way (".desfeito-<date>"), so the old one is the game again. Nothing is deleted.
// The chosen folders are <userData>/recomp-config.json; the swaps done, <userData>/recomp-swaps.json.
const path = require('path');
const fsp = require('fs/promises');
const { titleKey } = require('./util/game-identity');

const MAX_ENTRIES = 400; // per chosen folder
const MAX_DIRS = 10;
const MAX_UNPACKED = 64 * 1024 * 1024 * 1024; // a game, not the app's own 1.6 GB package
const SKIP_DIR = /\.(extraindo|desfeito)-\d+$/i;
// noise around the name: platform/arch, release groups, "setup"/"portable"
const NOISE = /[-_. ]+(windows|win(32|64)?|x(86_)?64|x86|amd64|portable|setup|installer|p2p|skidrow|fitgirl|dodi|elamigos|rune|tenoke|flt)\b.*$/i;
const VERSION = /(?:^|[-_. ])v?(\d+(?:\.\d+){1,3})(?=$|[-_. ])/gi;
// programs that aren't the game (same idea as the upstream's mainExe in main/pcgames.js)
const HELPER = /^(unins.*|uninstall.*|setup.*|install.*|vc_?redist.*|dxsetup.*|dotnet.*|crash.*|.*crashhandler.*|.*updater.*|update\.exe|unitycrashhandler.*|ue4prereq.*|easyanticheat.*|7z.*|cmd\.exe|notification_helper.*|pythonw?\.exe|ninja\.exe|zig\.exe|cmake\.exe|.*probe.*|.*harness.*|.*capabilities.*|.*configuration.*)$/i;
const NOT_GAME_DIR = /^(redist|_commonredist|directx|vcredist|support|tools?|mods?|saves?|config|logs?|\.git)$/i;
// what "Extrair e trocar" carries from the old folder to the new one when the new one doesn't have it (P6)
const USER_DIR = /^(saves?|savedata|save_data|savegames?|user|userdata|profiles?|config|settings)$/i;
const USER_FILE = /\.(ini|cfg|sav|srm|json)$/i;
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'game';

// "OrbitalsPCRecomp-0.1.6-windows-x64.zip" -> { base: 'OrbitalsPCRecomp', version: '0.1.6', key: 'orbitalspcrecomp' }
function parseName(name) {
  let base = String(name || '').replace(/\.zip$/i, '');
  let version = '';
  let m, last = null;
  VERSION.lastIndex = 0;
  while ((m = VERSION.exec(base))) last = m;
  if (last) { version = last[1]; base = base.slice(0, last.index); }
  base = base.replace(NOISE, '').replace(/[-_. ]+$/, '');
  return { base, version, key: titleKey(base) };
}
function cmpVersion(a, b) {
  const pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
// the same game under two names: "13.Sentinels.Aegis.Rim-P2P" here, "13-sentinels-aegis-rim-pc" in RecompLauncher
const KIND_WORD = /^(pc|recomp|recompiled|recompilation|port|native|windows|win64|x64|p2p|xbox|the)$/;
const gameKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !KIND_WORD.test(w)).join('');
const prettyTitle = base => base.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim() || base;

// The game's program. A recomp that ships RecompLauncher's own manifest (recomplauncher.json, "start.program") says
// it; otherwise the .exe closest to the folder's top wins (a game ships its program at the top and its tools below:
// zig, python, shader compilers), the biggest one at that depth, never a helper.
async function findExe(dir, depth = 2) {
  try {
    const man = JSON.parse(await fsp.readFile(path.join(dir, 'recomplauncher.json'), 'utf8'));
    const prog = man && man.start && Array.isArray(man.start.program) ? String(man.start.program[0] || '') : '';
    const p = prog && /\.exe$/i.test(prog) && !path.isAbsolute(prog) ? path.resolve(dir, prog) : '';
    if (p && p.toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep) && (await fsp.stat(p)).isFile()) return p;
  } catch (e) { /* no manifest, or one that doesn't name a program here: the folder is searched */ }
  let best = '', bestDepth = Infinity, size = -1;
  const walk = async (d, level) => {
    let ents = [];
    try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return; } // unreadable subfolder: skipped
    for (const e of ents.slice(0, 500)) {
      const p = path.join(d, e.name);
      if (e.isFile() && /\.exe$/i.test(e.name) && !HELPER.test(e.name)) {
        let st = null;
        try { st = await fsp.stat(p); } catch (err) { continue; }
        if (level < bestDepth || (level === bestDepth && st.size > size)) { best = p; bestDepth = level; size = st.size; }
      }
    }
    if (level >= depth || level >= bestDepth) return; // a program found higher up wins over anything deeper
    for (const e of ents.slice(0, 500)) if (e.isDirectory() && !NOT_GAME_DIR.test(e.name)) await walk(path.join(d, e.name), level + 1);
  };
  await walk(dir, 0);
  return best;
}

// one chosen folder -> { games, warnings }
async function scanRoot(root) {
  const out = [], warnings = [];
  let ents = [];
  try { ents = await fsp.readdir(root, { withFileTypes: true }); }
  catch (e) { warnings.push(`${root}: ${e.code || e.message}`); return { games: out, warnings }; }
  const byKey = new Map();
  const slot = key => { if (!byKey.has(key)) byKey.set(key, { dirs: [], zips: [] }); return byKey.get(key); };
  for (const e of ents.slice(0, MAX_ENTRIES)) {
    if (e.isDirectory() && !SKIP_DIR.test(e.name)) { const p = parseName(e.name); if (p.key) slot(p.key).dirs.push({ ...p, name: e.name, path: path.join(root, e.name) }); }
    else if (e.isFile() && /\.zip$/i.test(e.name)) { const p = parseName(e.name); if (p.key && p.version) slot(p.key).zips.push({ ...p, name: e.name, path: path.join(root, e.name) }); }
  }
  for (const [key, s] of byKey) {
    s.dirs.sort((a, b) => cmpVersion(b.version, a.version));
    let game = null;
    for (const d of s.dirs) { const exe = await findExe(d.path); if (exe) { game = { ...d, exe }; break; } }
    if (!game) continue; // a zip of a game not unpacked here yet, or a folder with no program: not a shelf game
    const newer = s.zips.filter(z => cmpVersion(z.version, game.version) > 0).sort((a, b) => cmpVersion(b.version, a.version))[0];
    out.push({
      id: 'rm-' + slug(key), source: 'recomp', manual: true, key, root,
      title: prettyTitle(game.base), dir: game.path, exe: game.exe, version: game.version,
      latest: newer ? newer.version : '', update: !!newer, updateFile: newer ? newer.path : ''
    });
  }
  return { games: out, warnings };
}

function createRecompManual({ dataDir = '', log = () => {}, onChanged = () => {}, notify = () => {}, extract = null, isGameRunning = () => false, now = Date.now } = {}) {
  const fsx = require('./util/fsx');
  const cfgFile = dataDir ? path.join(dataDir, 'recomp-config.json') : '';
  const swapsFile = dataDir ? path.join(dataDir, 'recomp-swaps.json') : '';
  let cfg = null, swaps = null, games = [], busy = null, applying = false, announced = new Set();

  async function load() {
    if (!cfg) {
      const raw = cfgFile ? await fsx.readJson(cfgFile, null) : null;
      cfg = { manualDirs: raw && Array.isArray(raw.manualDirs) ? raw.manualDirs.filter(d => typeof d === 'string' && path.isAbsolute(d)).slice(0, MAX_DIRS) : [] };
      const sw = swapsFile ? await fsx.readJson(swapsFile, null) : null;
      swaps = sw && Array.isArray(sw.items) ? sw.items.slice(-50) : [];
      announced = new Set(sw && Array.isArray(sw.announced) ? sw.announced.slice(-500) : []);
    }
    return cfg;
  }
  const saveCfg = () => (cfgFile ? fsx.writeJsonAtomic(cfgFile, cfg, true) : Promise.resolve());
  const saveSwaps = () => (swapsFile ? fsx.writeJsonAtomic(swapsFile, { items: swaps.slice(-50), announced: [...announced].slice(-500) }, true) : Promise.resolve());

  async function scan() {
    if (busy) return busy;
    busy = (async () => {
      await load();
      const all = [], seen = new Set();
      for (const root of cfg.manualDirs) {
        const r = await scanRoot(root);
        for (const w of r.warnings) log('[fork:recomp] pasta manual:', w);
        for (const g of r.games) if (!seen.has(g.id)) { seen.add(g.id); all.push(g); }
      }
      all.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
      const before = JSON.stringify(games.map(g => [g.id, g.exe, g.latest]));
      games = all;
      // one notice per new version found (same rule as the RecompLauncher games)
      const fresh = games.filter(g => g.update && !announced.has(`${g.id}@${g.latest}`));
      if (fresh.length) {
        for (const g of fresh) announced.add(`${g.id}@${g.latest}`);
        saveSwaps().catch(e => log('[fork:recomp] avisos não gravados:', e.message));
        try { if (fresh.length <= 3) for (const g of fresh) notify({ kind: 'one', game: g, manual: true }); else notify({ kind: 'many', games: fresh, manual: true }); }
        catch (e) { log('[fork:recomp] aviso de versão manual falhou:', e.message); }
      }
      if (JSON.stringify(games.map(g => [g.id, g.exe, g.latest])) !== before) {
        log(`[fork:recomp] ${games.length} recomps nas pastas manuais (${games.filter(g => g.update).length} com versão nova)`);
        onChanged();
      }
      return games.length;
    })();
    try { return await busy; } finally { busy = null; }
  }

  async function addDir(dir) {
    await load();
    const d = path.resolve(String(dir || ''));
    if (!path.isAbsolute(d) || !(await fsx.isDir(d))) throw new Error('Pasta não encontrada.');
    if (cfg.manualDirs.some(x => x.toLowerCase() === d.toLowerCase())) return cfg.manualDirs.slice();
    if (cfg.manualDirs.length >= MAX_DIRS) throw new Error(`No máximo ${MAX_DIRS} pastas.`);
    cfg.manualDirs.push(d);
    await saveCfg();
    scan().catch(e => log('[fork:recomp] varredura:', e.message));
    return cfg.manualDirs.slice();
  }
  async function removeDir(dir) {
    await load();
    const d = String(dir || '').toLowerCase();
    cfg.manualDirs = cfg.manualDirs.filter(x => x.toLowerCase() !== d);
    await saveCfg();
    await scan();
    return cfg.manualDirs.slice();
  }

  // copies the old folder's saves and settings the new one lacks (never overwrites a file of the new version)
  async function carryUserData(from, to) {
    let ents = [];
    try { ents = await fsp.readdir(from, { withFileTypes: true }); } catch (e) { log('[fork:recomp] pasta antiga ilegível:', e.message); return []; }
    const carried = [];
    for (const e of ents) {
      if (!(e.isDirectory() ? USER_DIR.test(e.name) : e.isFile() && USER_FILE.test(e.name))) continue;
      const dest = path.join(to, e.name);
      if (await fsx.exists(dest)) continue;
      await fsp.cp(path.join(from, e.name), dest, { recursive: true, force: false, errorOnExist: false });
      carried.push(e.name);
    }
    return carried;
  }

  // "Extrair e trocar": the game is named by id; every path comes from the last scan and must sit directly in a
  // chosen folder. Unpacks into "<new name>.extraindo-<ts>", then renames it to the new name. Any failure removes
  // only what this run created.
  async function apply(id) {
    await load();
    if (applying) throw new Error('Já há uma troca em andamento.');
    if (isGameRunning()) throw new Error('Feche o jogo antes de trocar a versão.');
    const g = games.find(x => x.id === id);
    if (!g || !g.update || !g.updateFile) throw new Error('Não há versão nova para este jogo.');
    const root = cfg.manualDirs.find(r => r.toLowerCase() === g.root.toLowerCase());
    const inRoot = p => root && path.dirname(path.resolve(p)).toLowerCase() === path.resolve(root).toLowerCase();
    if (!inRoot(g.updateFile) || !inRoot(g.dir)) throw new Error('Arquivo fora das pastas de recompilações.');
    if (!extract) throw new Error('Extração indisponível.');
    applying = true;
    const finalName = path.basename(g.updateFile).replace(/\.zip$/i, '');
    const finalDir = path.join(root, finalName);
    const work = path.join(root, `${finalName}.extraindo-${now()}`);
    try {
      if (await fsx.exists(finalDir)) throw new Error(`Já existe uma pasta "${finalName}".`);
      const zipSize = (await fsp.stat(g.updateFile)).size;
      if (typeof fsp.statfs === 'function') {
        const fs = await fsp.statfs(root);
        if (fs.bavail * fs.bsize < zipSize * 3) throw new Error('Pouco espaço livre no disco para extrair a versão nova.');
      }
      log('[fork:recomp] extraindo', path.basename(g.updateFile), 'para', finalName);
      const res = await extract(g.updateFile, work, null, { maxBytes: MAX_UNPACKED, maxEntries: 60000 });
      const unpacked = res && res.root ? res.root : work;
      if (!(await findExe(unpacked))) throw new Error('A versão nova não tem um programa (.exe); nada foi trocado.');
      await fsp.rename(unpacked, finalDir);
      if (unpacked !== work) await fsp.rm(work, { recursive: true, force: true }); // only the empty wrapper this run made
      const carried = await carryUserData(g.dir, finalDir);
      swaps.push({ id: g.id, title: g.title, from: g.dir, to: finalDir, fromVersion: g.version, toVersion: g.latest, carried, at: now() });
      await saveSwaps();
      log(`[fork:recomp] ${g.title}: ${g.version} -> ${g.latest}; levados da pasta antiga: ${carried.join(', ') || 'nada'}`);
      await scan();
      return { ok: true, title: g.title, version: g.latest, carried, kept: g.dir };
    } catch (e) {
      await fsp.rm(work, { recursive: true, force: true }).catch(e2 => log('[fork:recomp] pasta temporária não removida:', work, e2.message));
      throw e;
    } finally { applying = false; }
  }

  // "Desfazer": the new folder is renamed out of the way; the old one (never touched) is the game again
  async function undo(index) {
    await load();
    const s = swaps[Number(index)];
    if (!s || s.undone) throw new Error('Troca não encontrada.');
    if (isGameRunning()) throw new Error('Feche o jogo antes de desfazer.');
    const root = cfg.manualDirs.find(r => path.dirname(s.to).toLowerCase() === r.toLowerCase());
    if (!root) throw new Error('A pasta dessa troca não está mais nas pastas de recompilações.');
    if (!(await fsx.isDir(s.from))) throw new Error('A pasta antiga não existe mais; não dá para desfazer.');
    const aside = `${s.to}.desfeito-${now()}`;
    await fsp.rename(s.to, aside);
    s.undone = now(); s.aside = aside;
    await saveSwaps();
    await scan();
    return { ok: true, title: s.title, version: s.fromVersion };
  }

  return {
    scan,
    addDir,
    removeDir,
    apply,
    undo,
    dirs: () => (cfg ? cfg.manualDirs.slice() : []),
    swaps: () => (swaps || []).map((s, i) => ({ index: i, title: s.title, from: s.fromVersion, to: s.toVersion, at: s.at, undone: !!s.undone, carried: s.carried || [] })).reverse().slice(0, 10),
    entries(existing = []) {
      const taken = new Set((existing || []).map(g => String((g && g.exe) || '').toLowerCase()).filter(Boolean));
      // a game that RecompLauncher also has shows once, from RecompLauncher (hours, cover and update notice live there)
      const names = new Set();
      for (const g of existing || []) {
        if (!g || g.source !== 'recomp' || g.manual) continue;
        for (const s of [g.key, g.title, String(g.repo || '').split('/').pop()]) { const k = gameKey(s); if (k.length >= 4) names.add(k); }
      }
      return games.filter(g => !taken.has(g.exe.toLowerCase()) && !names.has(gameKey(g.title))).map(g => ({ ...g }));
    },
    info: id => { const g = games.find(x => x.id === id); return g ? { ...g } : null; }
  };
}

module.exports = { createRecompManual, parseName, cmpVersion, scanRoot, findExe, gameKey };
