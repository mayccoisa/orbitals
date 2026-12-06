'use strict';
// [FORK] Biblioteca Local (Nova Plataforma "Jogos Locais")
// Migrated from user's BuscaDeJogosLocais Playnite library extension with all rules preserved:
// monitored folders, blacklist .exe scanner, game root resolution, HD drive tags, import history,
// library integrity check, and automatic relink for moved/uninstalled games.

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const fsp = require('fs/promises');
const fsx = require('./util/fsx');
const { isInside, dangerousRootReason } = require('./util/safe-path');

function resolvePlayniteLocalConfig() {
  const rel = path.join('ExtensionsData', '186d9374-4173-420d-b17a-e2ace45bb317', 'config.json');
  const candidates = [
    path.join(os.homedir(), 'Downloads', 'Playnite', rel),
    process.env.APPDATA ? path.join(process.env.APPDATA, 'Playnite', rel) : ''
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p)) || candidates[0];
}

const PLAYNITE_LOCAL_CONFIG = resolvePlayniteLocalConfig();

const EXE_BLACKLIST = [
  'unins', 'setup', 'crash', 'helper', 'update', 'redist',
  'bugreport', 'sendreport', 'steamerrorreporter', 'dxwebsetup',
  'dotnet', 'vcredist', 'tool', 'media', 'storybook'
];

const SKIP_DIRS = new Set([
  '$recycle.bin', 'system volume information', 'windows', 'recovery',
  'programdata', 'msocache', 'perflogs', 'config.msi', '$windows.~bt',
  'node_modules', '.git', '__pycache__',
  '_commonredist', 'redist', 'directx', 'vcredist', 'dotnet', 'support',
  'crashreportclient', 'crashpad', 'prereq', 'prerequisites', 'installers'
]);

const GENERIC_EXE_NAMES = new Set([
  'game', 'launcher', 'start', 'play', 'client', 'main', 'app', 'bin',
  'shipping', 'win64', 'win32', 'x64', 'x86', 'loader', 'run', 'bootstrap'
]);

function cleanTitleSegment(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/\.(exe|lnk|bat)$/i, '');
  s = s.replace(/[-_.\s]+(win64|win32|shipping|x64|x86|dx11|dx12|vulkan|gog|steam|repack|portable|build\d*)$/gi, '');
  s = s.replace(/[-_.\s]+(win64|win32|shipping|x64|x86)$/gi, '');
  s = s.replace(/\s*[\[(](?:v?\d+(?:\.\d+)*|win64|x64|repack|fitgirl|dodi|gog|portable|elamigos)[^\]\)]*[\])]/gi, '');
  s = s.replace(/[_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return s;
}

function cleanExeTitle(exePath, installDir) {
  const exeBase = cleanTitleSegment(path.basename(String(exePath || ''), '.exe'));
  const dirBase = cleanTitleSegment(path.basename(String(installDir || path.dirname(String(exePath || '')))));
  const exeLow = looseName(exeBase);
  if (exeBase && !GENERIC_EXE_NAMES.has(exeLow) && exeBase.length >= 3) {
    // Se a pasta tem um nome mais legível que contém o exe (ex: "Hollow Knight" vs "hollow_knight"), prefere a pasta
    if (dirBase && dirBase.length > exeBase.length && looseName(dirBase).includes(exeLow)) return dirBase;
    return exeBase;
  }
  return dirBase || exeBase || 'Jogo Local';
}

function normalizePath(p) {
  if (!p) return '';
  try {
    return path.resolve(String(p)).replace(/[\\/]+$/, '').toLowerCase();
  } catch {
    return String(p).replace(/[\\/]+$/, '').toLowerCase();
  }
}

// Only the exe's own name is checked: testing the whole path dropped every game under a folder named
// "Tools", "Media", "Updates"... (e.g. D:\Jogos\Media Fan Game\Game.exe)
function isExplosiveFile(filePath) {
  const p = String(filePath || '').toLowerCase();
  if (!p.endsWith('.exe')) return true;
  const base = path.basename(p, '.exe');
  return EXE_BLACKLIST.some(b => base.includes(b));
}

// Letters and digits only, no accents: "Hollow Knight" and "hollow_knight.exe" compare equal.
function looseName(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

// 2 = the exe is named like the game's folder, 1 = one contains the other, 0 = unrelated (launchers, ports…)
function nameMatchScore(exePath, gameRoot) {
  const e = looseName(path.basename(exePath, path.extname(exePath)));
  const d = looseName(path.basename(gameRoot));
  if (!e || !d) return 0;
  if (e === d) return 2;
  return (e.length >= 3 && d.includes(e)) || (d.length >= 3 && e.includes(d)) ? 1 : 0;
}

function driveTagOf(dirPath) {
  if (!dirPath) return '';
  const m = String(dirPath).match(/^([a-zA-Z]:)/);
  return m ? `HD ${m[1].toUpperCase()}` : '';
}

function makeGameId(installDir) {
  const h = crypto.createHash('sha1').update(normalizePath(installDir)).digest('hex').slice(0, 12);
  return `local-${h}`;
}

// (start-up only: read once before the window exists)
function readJsonSafeSync(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function fmtDateBr(d = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// .exe files under rootDir, async and yielding (a monitored folder can be a whole games drive)
async function safeEnumerateExes(rootDir, maxDepth = 5, signal) {
  const results = [];
  await fsx.walk(rootDir, {
    maxDepth,
    signal,
    onEntry: (full, ent) => {
      const nameLow = ent.name.toLowerCase();
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(nameLow) || nameLow.startsWith('$')) return 'skip';
      } else if (ent.isFile() && nameLow.endsWith('.exe')) {
        results.push(full);
      }
      return undefined;
    }
  });
  return results;
}

function getGameRootInternal(filePath, monitoredNormMap) {
  let cur = path.dirname(filePath);
  let guard = 0;
  while (cur && guard++ < 20) {
    const parent = path.dirname(cur);
    if (!parent || parent === cur) break;
    const normParent = normalizePath(parent);
    if (monitoredNormMap.has(normParent)) {
      return {
        gameRoot: cur,
        monitoredParent: monitoredNormMap.get(normParent)
      };
    }
    cur = parent;
  }
  return null;
}

function createLocalLibraryManager({ dataDir, log, onLibraryChanged, onProgress = null }) {
  const storePath = path.join(dataDir, 'local-library.json');
  const logf = (...a) => { try { log && log('[fork:local]', ...a); } catch { /* logger itself failed */ } };
  const once = fsx.singleFlight();

  let state = null;
  let writeChain = Promise.resolve();
  let statsCache = null; // { at, sig, stats }

  function defaultState() {
    return {
      pastas: [],
      tagDriveAsFeature: false,
      games: [], // { id, title, exePath, installDir, monitoredParent, driveTag, addedAt }
      historicoImportacoes: [] // { dataImportacao, nomeJogo, origem, pastaMonitoradaPai }
    };
  }

  // start-up only (small file); every later write is async through persist()
  function load() {
    if (fs.existsSync(storePath)) {
      const raw = readJsonSafeSync(storePath, {});
      state = {
        pastas: Array.isArray(raw.pastas) ? raw.pastas : [],
        tagDriveAsFeature: !!raw.tagDriveAsFeature,
        games: Array.isArray(raw.games) ? raw.games : [],
        historicoImportacoes: Array.isArray(raw.historicoImportacoes) ? raw.historicoImportacoes : []
      };
      return state;
    }

    const init = defaultState();
    if (PLAYNITE_LOCAL_CONFIG && fs.existsSync(PLAYNITE_LOCAL_CONFIG)) {
      const pn = readJsonSafeSync(PLAYNITE_LOCAL_CONFIG, null);
      if (pn && typeof pn === 'object') {
        if (Array.isArray(pn.Pastas)) {
          init.pastas = [...new Set(pn.Pastas.map(p => String(p || '').trim()).filter(Boolean))];
        }
        init.tagDriveAsFeature = !!pn.TagDriveAsFeature;
        if (Array.isArray(pn.HistoricoImportacoes)) {
          init.historicoImportacoes = pn.HistoricoImportacoes.slice(-400).map(h => ({
            dataImportacao: h.DataImportacao || '',
            nomeJogo: h.NomeJogo || '',
            origem: h.Origem || '',
            pastaMonitoradaPai: h.PastaMonitoradaPai || ''
          }));
        }
        logf(`seeded ${init.pastas.length} monitored folder(s) from Playnite BuscaDeJogosLocais`);
      }
    }
    state = init;
    try { fsx.writeJsonAtomicSync(storePath, state, true); } catch (e) { logf('initial write failed:', e.message); }
    return state;
  }

  // writes are queued so two quick changes can't interleave their temp files
  function persist() {
    statsCache = null;
    const snapshot = JSON.parse(JSON.stringify(getState()));
    writeChain = writeChain.then(() => fsx.writeJsonAtomic(storePath, snapshot, true));
    return writeChain.catch(e => { logf('save failed:', e.message); throw e; });
  }

  function getState() {
    return state || load();
  }

  function gamesCount() {
    return getState().games.length;
  }

  async function getFolderStats() {
    const s = getState();
    const sig = s.pastas.join('|') + '#' + s.games.length;
    if (statsCache && statsCache.sig === sig && Date.now() - statsCache.at < 30000) return statsCache.stats;
    const gameRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    const stats = await fsx.mapLimit(s.pastas, 4, async pasta => {
      try {
        const ents = await fsp.readdir(pasta, { withFileTypes: true });
        const dirs = ents
          .filter(e => e.isDirectory() && !SKIP_DIRS.has(e.name.toLowerCase()) && !e.name.startsWith('$'))
          .map(e => path.join(pasta, e.name));
        const vinculadas = dirs.filter(d => gameRoots.has(normalizePath(d))).length;
        return { pasta, accessible: true, totalPastas: dirs.length, pastasVinculadas: vinculadas };
      } catch {
        return { pasta, accessible: false, totalPastas: 0, pastasVinculadas: 0 };
      }
    });
    statsCache = { at: Date.now(), sig, stats };
    return stats;
  }

  async function getSummaryState() {
    const s = getState();
    return {
      pastas: s.pastas,
      tagDriveAsFeature: s.tagDriveAsFeature,
      gamesCount: s.games.length,
      games: s.games,
      historicoImportacoes: s.historicoImportacoes,
      stats: await getFolderStats()
    };
  }

  // the path comes from the OS folder picker in main.js, never from the page.
  // A whole disk, Windows, the whole Program Files, the whole user folder (D4) is refused: the scan and the
  // folder watcher would go through all of it. Program Files\Some Games or D:\Jogos are fine.
  async function addFolder(folderPath) {
    const p = String(folderPath || '').trim();
    if (!p) return getSummaryState();
    const why = dangerousRootReason(p, { appDataDir: dataDir, kind: 'save' });
    if (why) {
      const err = new Error(why);
      err.code = 'DANGEROUS_FOLDER';
      throw err;
    }
    const s = getState();
    const norm = normalizePath(p);
    if (!s.pastas.some(x => normalizePath(x) === norm)) {
      s.pastas.push(p);
      await persist();
    }
    return getSummaryState();
  }

  async function removeFolder(folderPath) {
    const s = getState();
    const norm = normalizePath(folderPath);
    s.pastas = s.pastas.filter(x => normalizePath(x) !== norm);
    await persist();
    return getSummaryState();
  }

  async function setConfig(patch) {
    const s = getState();
    if (patch && typeof patch.tagDriveAsFeature === 'boolean') {
      s.tagDriveAsFeature = patch.tagDriveAsFeature;
    }
    await persist();
    return getSummaryState();
  }

  async function applyDriveTagsToAll() {
    const s = getState();
    let updated = 0;
    for (const g of s.games) {
      const tag = driveTagOf(g.installDir);
      if (tag && g.driveTag !== tag) {
        g.driveTag = tag;
        updated++;
      }
    }
    if (updated > 0) {
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, updated, state: await getSummaryState() };
  }

  function progress(info) {
    try { if (onProgress) onProgress(info); } catch (e) { logf('progress callback failed:', e.message); }
  }

  function scanNow(folderFilter) {
    const clean = folderFilter && folderFilter !== 'ALL' ? String(folderFilter).trim() : '';
    const key = clean ? `scan:${normalizePath(clean)}` : 'scan';
    return once(key, () => scanRun(clean));
  }

  async function scanRun(folderFilter = '') {
    const s = getState();
    if (!s.pastas.length) return { ok: true, found: [], stats: await getFolderStats() };

    let targetPastas = s.pastas;
    let scannedFolder = '';
    if (folderFilter) {
      const targetNorm = normalizePath(folderFilter);
      const match = s.pastas.find(p => normalizePath(p) === targetNorm);
      if (!match) return { ok: false, error: 'Pasta não encontrada nas pastas monitoradas.', found: [] };
      targetPastas = [match];
      scannedFolder = match;
    }

    const monitoredNormMap = new Map();
    for (const p of targetPastas) monitoredNormMap.set(normalizePath(p), p);

    const existingRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    const foundMap = new Map();

    let done = 0;
    for (const pasta of targetPastas) {
      progress({ phase: 'scan', folder: pasta, index: done, total: targetPastas.length });
      done++;
      if (!(await fsx.isDir(pasta))) continue;
      const exes = (await safeEnumerateExes(pasta, 4)).filter(f => !isExplosiveFile(f));
      const sizes = await fsx.mapLimit(exes, 8, async f => { const st = await fsx.statOrNull(f); return st ? st.size : 0; });
      exes.forEach((file, i) => {
        const resolved = getGameRootInternal(file, monitoredNormMap);
        if (!resolved) return;
        const rootNorm = normalizePath(resolved.gameRoot);
        const depth = path.relative(resolved.gameRoot, file).split(path.sep).length;
        const size = sizes[i];
        const score = nameMatchScore(file, resolved.gameRoot);
        const prev = foundMap.get(rootNorm);
        // Several exes in one game folder: the one named like the folder wins, then the shallower, then the larger
        const better = !prev || score > prev._score
          || (score === prev._score && (depth < prev._depth || (depth === prev._depth && size > prev._size)));
        if (better) {
          const jaExiste = existingRoots.has(rootNorm);
          foundMap.set(rootNorm, {
            nome: path.basename(resolved.gameRoot),
            caminhoExe: file,
            pastaRaiz: resolved.gameRoot,
            pastaMonitoradaPai: resolved.monitoredParent,
            driveTag: driveTagOf(resolved.gameRoot),
            jaExiste,
            selecionado: !jaExiste,
            _depth: depth,
            _size: size,
            _score: score
          });
        }
      });
    }
    progress({ phase: 'done', index: targetPastas.length, total: targetPastas.length });

    const found = [...foundMap.values()]
      .map(({ _depth, _size, _score, ...clean }) => clean)
      .sort((a, b) => a.nome.localeCompare(b.nome, undefined, { sensitivity: 'base' }));

    return { ok: true, found, scannedFolder, stats: await getFolderStats() };
  }

  // an exe the page sends back must be a real .exe inside one of the monitored folders
  function exeAllowed(exe) {
    const s = getState();
    return /\.exe$/i.test(String(exe || '')) && s.pastas.some(p => isInside(exe, p));
  }

  async function importGames(items) {
    const s = getState();
    const existingRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    let imported = 0;
    let rejected = 0;

    for (const item of (Array.isArray(items) ? items : []).slice(0, 2000)) {
      if (!item || !item.pastaRaiz || !item.caminhoExe) continue;
      const root = String(item.pastaRaiz);
      const exe = String(item.caminhoExe);
      if (!exeAllowed(exe) || !isInside(exe, root) || !s.pastas.some(p => isInside(root, p)) || !(await fsx.isFile(exe))) {
        rejected++;
        continue;
      }
      const norm = normalizePath(root);
      if (existingRoots.has(norm)) continue;

      const monitoredParent = s.pastas.find(p => isInside(root, p)) || path.dirname(root);
      const driveTag = s.tagDriveAsFeature ? driveTagOf(root) : (item.driveTag ? String(item.driveTag).slice(0, 16) : '');
      const gameObj = {
        id: makeGameId(root),
        title: String(item.nome || path.basename(root)).trim().slice(0, 200),
        exePath: exe,
        installDir: root,
        monitoredParent,
        driveTag,
        addedAt: Date.now()
      };
      s.games.push(gameObj);
      existingRoots.add(norm);

      s.historicoImportacoes.unshift({
        dataImportacao: fmtDateBr(),
        nomeJogo: gameObj.title,
        origem: gameObj.installDir,
        pastaMonitoradaPai: gameObj.monitoredParent
      });
      imported++;
    }
    if (rejected) logf('import rejected', rejected, 'item(s) outside the monitored folders');

    if (s.historicoImportacoes.length > 600) {
      s.historicoImportacoes = s.historicoImportacoes.slice(0, 600);
    }

    if (imported > 0) {
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, imported, rejected, state: await getSummaryState() };
  }

  async function clearHistory() {
    const s = getState();
    s.historicoImportacoes = [];
    await persist();
    return getSummaryState();
  }

  async function checkIntegrity() {
    const s = getState();
    const checks = await fsx.mapLimit(s.games, 8, async g => ({
      g,
      folderMissing: !g.installDir || !(await fsx.isDir(g.installDir)),
      exeMissing: !g.exePath || !(await fsx.isFile(g.exePath))
    }));
    const broken = [];
    for (const { g, folderMissing, exeMissing } of checks) {
      if (!folderMissing && !exeMissing) continue;
      const parts = [];
      if (folderMissing) parts.push('Pasta Ausente');
      if (exeMissing) parts.push('Executável Ausente');
      broken.push({
        id: g.id,
        name: g.title,
        installDir: g.installDir,
        exePath: g.exePath,
        folderMissing,
        exeMissing,
        statusSummary: parts.join(' | '),
        selected: true
      });
    }
    return { ok: true, totalChecked: s.games.length, broken };
  }

  async function removeGames(ids) {
    const set = new Set(Array.isArray(ids) ? ids.map(String) : []);
    const s = getState();
    const before = s.games.length;
    s.games = s.games.filter(g => !set.has(g.id));
    const removed = before - s.games.length;
    if (removed > 0) {
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, removed, state: await getSummaryState() };
  }

  function searchLostGames() {
    return once('lost', searchLostRun);
  }

  async function searchLostRun() {
    const s = getState();
    const exists = await fsx.mapLimit(s.games, 8, g => (g.exePath ? fsx.isFile(g.exePath) : false));
    const lost = s.games.filter((g, i) => !exists[i]);
    if (!lost.length) return { ok: true, items: [] };

    // Index all valid .exe files across monitored folders once
    const byExeName = new Map();
    for (const pasta of s.pastas) {
      if (!(await fsx.isDir(pasta))) continue;
      progress({ phase: 'lost', folder: pasta });
      for (const file of await safeEnumerateExes(pasta, 5)) {
        const nameLow = path.basename(file).toLowerCase();
        if (!byExeName.has(nameLow)) byExeName.set(nameLow, []);
        byExeName.get(nameLow).push(file);
      }
    }

    const items = lost.map(g => {
      const exeName = path.basename(g.exePath || '').toLowerCase();
      const oldParent = g.installDir ? path.basename(g.installDir).toLowerCase() : '';
      const titleLow = String(g.title || '').toLowerCase();
      const candidates = byExeName.get(exeName) || [];

      let match = null;
      for (const cand of candidates) {
        const candDir = path.dirname(cand);
        const candParent = path.basename(candDir).toLowerCase();
        const candGrand = path.basename(path.dirname(candDir)).toLowerCase();
        if (candParent === titleLow || candParent === oldParent || candGrand === titleLow || candGrand === oldParent) {
          match = cand;
          break;
        }
      }

      return {
        id: g.id,
        nome: g.title,
        caminhoAntigoExe: g.exePath,
        novoCaminhoExe: match || '',
        novoInstallDir: match ? path.dirname(match) : '',
        status: match ? 'Pronto para Relink' : 'Não Encontrado',
        selecionado: !!match
      };
    });

    return { ok: true, items };
  }

  async function relinkGames(items) {
    const s = getState();
    const byId = new Map(s.games.map(g => [g.id, g]));
    let relinked = 0;
    let rejected = 0;

    for (const it of (Array.isArray(items) ? items : [])) {
      if (!it || !it.id || !it.novoCaminhoExe) continue;
      const g = byId.get(String(it.id));
      if (!g) continue;
      const exe = String(it.novoCaminhoExe);
      const dir = it.novoInstallDir ? String(it.novoInstallDir) : path.dirname(exe);
      // the new exe must be a real .exe inside a monitored folder, and inside its new install dir
      if (!exeAllowed(exe) || !isInside(exe, dir) || !s.pastas.some(p => isInside(dir, p)) || !(await fsx.isFile(exe))) { rejected++; continue; }
      g.exePath = exe;
      g.installDir = dir;
      if (s.tagDriveAsFeature) g.driveTag = driveTagOf(g.installDir);
      relinked++;
    }
    if (rejected) logf('relink rejected', rejected, 'item(s) outside the monitored folders');

    if (relinked > 0) {
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, relinked, rejected, state: await getSummaryState() };
  }

  async function addManualExe({ exePath, title } = {}) {
    const rawExe = String(exePath || '').trim();
    if (!rawExe || !rawExe.toLowerCase().endsWith('.exe')) {
      return { ok: false, error: 'Selecione um arquivo executável (.exe) válido.' };
    }
    const resolvedExe = path.resolve(rawExe);
    if (!(await fsx.isFile(resolvedExe))) {
      return { ok: false, error: 'O arquivo .exe selecionado não foi encontrado.' };
    }
    const installDir = path.dirname(resolvedExe);
    const badRoot = dangerousRootReason(installDir);
    if (badRoot) {
      return { ok: false, error: `Pasta não permitida (${badRoot}).` };
    }

    const s = getState();
    const normExe = normalizePath(resolvedExe);
    const existing = s.games.find(g => normalizePath(g.exePath) === normExe);
    if (existing) {
      return { ok: true, alreadyExists: true, game: existing, state: await getSummaryState() };
    }

    const finalTitle = String(title || '').trim().slice(0, 140) || cleanExeTitle(resolvedExe, installDir);
    let id = makeGameId(resolvedExe);
    if (s.games.some(g => g.id === id)) {
      id = `local-${crypto.createHash('sha1').update(`${normExe}|${Date.now()}`).digest('hex').slice(0, 12)}`;
    }
    const game = {
      id,
      title: finalTitle,
      exePath: resolvedExe,
      installDir,
      monitoredParent: '',
      driveTag: s.tagDriveAsFeature ? driveTagOf(installDir) : '',
      addedAt: Date.now()
    };
    s.games.push(game);
    s.historicoImportacoes.push({
      dataImportacao: fmtDateBr(),
      nomeJogo: finalTitle,
      origem: 'Executável manual',
      pastaMonitoradaPai: installDir
    });
    if (s.historicoImportacoes.length > 500) {
      s.historicoImportacoes = s.historicoImportacoes.slice(-500);
    }
    await persist();
    if (onLibraryChanged) onLibraryChanged();
    return { ok: true, alreadyExists: false, game, state: await getSummaryState() };
  }

  async function scanFolderCandidates(folderPath) {
    const rawFolder = String(folderPath || '').trim();
    if (!rawFolder) return { ok: false, error: 'Pasta inválida.' };
    const resolvedFolder = path.resolve(rawFolder);
    const badRoot = dangerousRootReason(resolvedFolder);
    if (badRoot) return { ok: false, error: `Pasta recusada (${badRoot}).` };
    if (!(await fsx.isDir(resolvedFolder))) {
      return { ok: false, error: 'A pasta selecionada não existe.' };
    }

    const s = getState();
    const existingExes = new Set(s.games.map(g => normalizePath(g.exePath)));
    const exes = await safeEnumerateExes(resolvedFolder, 5);
    const filtered = exes.filter(f => !isExplosiveFile(f));

    // Agrupa por subpasta imediata (ou a própria pasta se o exe estiver direto na raiz dela)
    const groups = new Map();
    for (const exe of filtered) {
      const rel = path.relative(resolvedFolder, exe);
      const parts = rel.split(/[\\/]/).filter(Boolean);
      const gameRoot = parts.length > 1 ? path.join(resolvedFolder, parts[0]) : resolvedFolder;
      const rootKey = normalizePath(gameRoot);
      const depth = Math.max(0, parts.length - 1);
      const score = nameMatchScore(exe, gameRoot);
      const item = {
        exePath: exe,
        relPath: rel,
        installDir: gameRoot,
        suggestedTitle: cleanExeTitle(exe, gameRoot),
        depth,
        score,
        alreadyAdded: existingExes.has(normalizePath(exe))
      };
      if (!groups.has(rootKey)) groups.set(rootKey, []);
      groups.get(rootKey).push(item);
    }

    const candidates = [];
    for (const list of groups.values()) {
      list.sort((a, b) => (b.score - a.score) || (a.depth - b.depth) || a.relPath.localeCompare(b.relPath));
      list.forEach((it, idx) => {
        candidates.push({
          ...it,
          recommended: idx === 0 && !it.alreadyAdded
        });
      });
    }
    candidates.sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.suggestedTitle.localeCompare(b.suggestedTitle, 'pt-BR', { sensitivity: 'base' }));

    return { ok: true, folderPath: resolvedFolder, candidates };
  }

  async function importFolderCandidates(folderPath, selectedItems) {
    const resolvedFolder = path.resolve(String(folderPath || '').trim());
    const badRoot = dangerousRootReason(resolvedFolder);
    if (badRoot) return { ok: false, error: `Pasta recusada (${badRoot}).` };
    if (!(await fsx.isDir(resolvedFolder))) {
      return { ok: false, error: 'A pasta de origem não existe mais.' };
    }

    const s = getState();
    const existingExes = new Set(s.games.map(g => normalizePath(g.exePath)));
    const added = [];
    let rejected = 0;

    for (const raw of (Array.isArray(selectedItems) ? selectedItems : [])) {
      if (!raw || !raw.exePath) continue;
      const exe = path.resolve(String(raw.exePath));
      if (!exe.toLowerCase().endsWith('.exe') || !isInside(exe, resolvedFolder) || !(await fsx.isFile(exe))) {
        rejected++;
        continue;
      }
      const normExe = normalizePath(exe);
      if (existingExes.has(normExe)) continue;

      const installDir = raw.installDir && isInside(exe, String(raw.installDir)) && (isInside(String(raw.installDir), resolvedFolder) || normalizePath(String(raw.installDir)) === normalizePath(resolvedFolder))
        ? path.resolve(String(raw.installDir))
        : path.dirname(exe);
      const title = String(raw.title || '').trim().slice(0, 140) || cleanExeTitle(exe, installDir);
      let id = makeGameId(exe);
      if (s.games.some(g => g.id === id)) {
        id = `local-${crypto.createHash('sha1').update(`${normExe}|${Date.now()}|${added.length}`).digest('hex').slice(0, 12)}`;
      }
      const game = {
        id,
        title,
        exePath: exe,
        installDir,
        monitoredParent: '',
        driveTag: s.tagDriveAsFeature ? driveTagOf(installDir) : '',
        addedAt: Date.now()
      };
      s.games.push(game);
      existingExes.add(normExe);
      added.push(game);
      s.historicoImportacoes.push({
        dataImportacao: fmtDateBr(),
        nomeJogo: title,
        origem: 'Pasta escaneada',
        pastaMonitoradaPai: resolvedFolder
      });
    }

    if (added.length > 0) {
      if (s.historicoImportacoes.length > 500) {
        s.historicoImportacoes = s.historicoImportacoes.slice(-500);
      }
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, imported: added.length, rejected, games: added, state: await getSummaryState() };
  }

  function getShelfEntries() {
    const s = getState();
    return s.games.map(g => ({
      id: g.id,
      title: g.title,
      exe: g.exePath,
      dir: g.installDir,
      source: 'local',
      driveTag: g.driveTag || '',
      monitoredParent: g.monitoredParent || '',
      added: g.addedAt || 0
    }));
  }

  load();

  return {
    getSummaryState,
    gamesCount,
    addFolder,
    removeFolder,
    setConfig,
    applyDriveTagsToAll,
    scanNow,
    importGames,
    clearHistory,
    checkIntegrity,
    removeGames,
    searchLostGames,
    relinkGames,
    addManualExe,
    scanFolderCandidates,
    importFolderCandidates,
    getShelfEntries,
    getFolders: () => getState().pastas.slice(),
    flush: () => writeChain,
    _internal: { isExplosiveFile, nameMatchScore, normalizePath, driveTagOf, getGameRootInternal, cleanExeTitle }
  };
}

module.exports = { createLocalLibraryManager };
