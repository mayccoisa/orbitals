'use strict';
// [FORK] Biblioteca Local (Nova Plataforma "Jogos Locais")
// Migrated from user's BuscaDeJogosLocais Playnite library extension with all rules preserved:
// monitored folders, blacklist .exe scanner, game root resolution, HD drive tags, import history,
// library integrity check, and automatic relink for moved/uninstalled games.

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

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
  'node_modules', '.git', '__pycache__'
]);

function normalizePath(p) {
  if (!p) return '';
  try {
    return path.resolve(String(p)).replace(/[\\/]+$/, '').toLowerCase();
  } catch {
    return String(p).replace(/[\\/]+$/, '').toLowerCase();
  }
}

function isExplosiveFile(filePath) {
  const p = String(filePath || '').toLowerCase();
  if (!p.endsWith('.exe')) return true;
  return EXE_BLACKLIST.some(b => p.includes(b));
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

function readJsonSafe(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function fmtDateBr(d = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function safeEnumerateExes(rootDir, maxDepth = 5) {
  const results = [];
  const stack = [{ dir: rootDir, depth: 0 }];
  while (stack.length) {
    const { dir, depth } = stack.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const ent of ents) {
      const nameLow = ent.name.toLowerCase();
      if (ent.isDirectory()) {
        if (depth >= maxDepth) continue;
        if (SKIP_DIRS.has(nameLow) || nameLow.startsWith('$')) continue;
        stack.push({ dir: path.join(dir, ent.name), depth: depth + 1 });
      } else if (ent.isFile() && nameLow.endsWith('.exe')) {
        results.push(path.join(dir, ent.name));
      }
    }
  }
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

function createLocalLibraryManager({ dataDir, log, onLibraryChanged }) {
  const storePath = path.join(dataDir, 'local-library.json');

  let state = null;

  function defaultState() {
    return {
      pastas: [],
      tagDriveAsFeature: false,
      games: [], // { id, title, exePath, installDir, monitoredParent, driveTag, addedAt }
      historicoImportacoes: [] // { dataImportacao, nomeJogo, origem, pastaMonitoradaPai }
    };
  }

  function load() {
    if (fs.existsSync(storePath)) {
      const raw = readJsonSafe(storePath, {});
      state = {
        pastas: Array.isArray(raw.pastas) ? raw.pastas : [],
        tagDriveAsFeature: !!raw.tagDriveAsFeature,
        games: Array.isArray(raw.games) ? raw.games : [],
        historicoImportacoes: Array.isArray(raw.historicoImportacoes) ? raw.historicoImportacoes : []
      };
      return state;
    }

    const init = defaultState();
    if (fs.existsSync(PLAYNITE_LOCAL_CONFIG)) {
      const pn = readJsonSafe(PLAYNITE_LOCAL_CONFIG, null);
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
        log && log(`[fork:local] seeded ${init.pastas.length} monitored folder(s) from Playnite BuscaDeJogosLocais`);
      }
    }
    state = init;
    try { writeJsonAtomic(storePath, state); } catch {}
    return state;
  }

  function persist() {
    writeJsonAtomic(storePath, getState());
  }

  function getState() {
    return state || load();
  }

  function getFolderStats() {
    const s = getState();
    const gameRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    return s.pastas.map(pasta => {
      if (!fs.existsSync(pasta)) {
        return { pasta, accessible: false, totalPastas: 0, pastasVinculadas: 0 };
      }
      try {
        const dirs = fs.readdirSync(pasta, { withFileTypes: true })
          .filter(e => e.isDirectory() && !SKIP_DIRS.has(e.name.toLowerCase()) && !e.name.startsWith('$'))
          .map(e => path.join(pasta, e.name));
        const vinculadas = dirs.filter(d => gameRoots.has(normalizePath(d))).length;
        return { pasta, accessible: true, totalPastas: dirs.length, pastasVinculadas: vinculadas };
      } catch {
        return { pasta, accessible: false, totalPastas: 0, pastasVinculadas: 0 };
      }
    });
  }

  function getSummaryState() {
    const s = getState();
    return {
      pastas: s.pastas,
      tagDriveAsFeature: s.tagDriveAsFeature,
      gamesCount: s.games.length,
      games: s.games,
      historicoImportacoes: s.historicoImportacoes,
      stats: getFolderStats()
    };
  }

  function addFolder(folderPath) {
    const p = String(folderPath || '').trim();
    if (!p) return getSummaryState();
    const s = getState();
    const norm = normalizePath(p);
    if (!s.pastas.some(x => normalizePath(x) === norm)) {
      s.pastas.push(p);
      persist();
    }
    return getSummaryState();
  }

  function removeFolder(folderPath) {
    const s = getState();
    const norm = normalizePath(folderPath);
    s.pastas = s.pastas.filter(x => normalizePath(x) !== norm);
    persist();
    return getSummaryState();
  }

  function setConfig(patch) {
    const s = getState();
    if (patch && typeof patch.tagDriveAsFeature === 'boolean') {
      s.tagDriveAsFeature = patch.tagDriveAsFeature;
    }
    persist();
    return getSummaryState();
  }

  function applyDriveTagsToAll() {
    const s = getState();
    let updated = 0;
    for (const g of s.games) {
      const tag = driveTagOf(g.installDir);
      if (tag && g.driveTag !== tag) {
        g.driveTag = tag;
        updated++;
      }
    }
    persist();
    if (updated > 0 && onLibraryChanged) onLibraryChanged();
    return { ok: true, updated, state: getSummaryState() };
  }

  function scanNow() {
    const s = getState();
    if (!s.pastas.length) return { ok: true, found: [], stats: getFolderStats() };

    const monitoredNormMap = new Map();
    for (const p of s.pastas) monitoredNormMap.set(normalizePath(p), p);

    const existingRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    const foundMap = new Map();

    for (const pasta of s.pastas) {
      if (!fs.existsSync(pasta)) continue;
      const exes = safeEnumerateExes(pasta, 4);
      for (const file of exes) {
        if (isExplosiveFile(file)) continue;
        const resolved = getGameRootInternal(file, monitoredNormMap);
        if (!resolved || !fs.existsSync(resolved.gameRoot)) continue;

        const rootNorm = normalizePath(resolved.gameRoot);
        const depth = path.relative(resolved.gameRoot, file).split(path.sep).length;
        let size = 0;
        try { size = fs.statSync(file).size; } catch {}

        const prev = foundMap.get(rootNorm);
        // Prefer shallower exe or larger exe when a game folder has multiple non-blacklisted exes
        if (!prev || depth < prev._depth || (depth === prev._depth && size > prev._size)) {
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
            _size: size
          });
        }
      }
    }

    const found = [...foundMap.values()]
      .map(({ _depth, _size, ...clean }) => clean)
      .sort((a, b) => a.nome.localeCompare(b.nome, undefined, { sensitivity: 'base' }));

    return { ok: true, found, stats: getFolderStats() };
  }

  function importGames(items) {
    const s = getState();
    const existingRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    let imported = 0;

    for (const item of (Array.isArray(items) ? items : [])) {
      if (!item || !item.pastaRaiz || !item.caminhoExe) continue;
      const norm = normalizePath(item.pastaRaiz);
      if (existingRoots.has(norm)) continue;

      const driveTag = s.tagDriveAsFeature ? driveTagOf(item.pastaRaiz) : (item.driveTag || '');
      const gameObj = {
        id: makeGameId(item.pastaRaiz),
        title: String(item.nome || path.basename(item.pastaRaiz)).trim(),
        exePath: item.caminhoExe,
        installDir: item.pastaRaiz,
        monitoredParent: item.pastaMonitoradaPai || path.dirname(item.pastaRaiz),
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

    if (s.historicoImportacoes.length > 600) {
      s.historicoImportacoes = s.historicoImportacoes.slice(0, 600);
    }

    if (imported > 0) {
      persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, imported, state: getSummaryState() };
  }

  function clearHistory() {
    const s = getState();
    s.historicoImportacoes = [];
    persist();
    return getSummaryState();
  }

  function checkIntegrity() {
    const s = getState();
    const broken = [];
    for (const g of s.games) {
      const folderMissing = !g.installDir || !fs.existsSync(g.installDir);
      const exeMissing = !g.exePath || !fs.existsSync(g.exePath);
      if (folderMissing || exeMissing) {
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
    }
    return { ok: true, totalChecked: s.games.length, broken };
  }

  function removeGames(ids) {
    const set = new Set(Array.isArray(ids) ? ids : []);
    const s = getState();
    const before = s.games.length;
    s.games = s.games.filter(g => !set.has(g.id));
    const removed = before - s.games.length;
    if (removed > 0) {
      persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, removed, state: getSummaryState() };
  }

  function searchLostGames() {
    const s = getState();
    const lost = s.games.filter(g => !g.exePath || !fs.existsSync(g.exePath));
    if (!lost.length) return { ok: true, items: [] };

    // Index all valid .exe files across monitored folders once (fast!)
    const byExeName = new Map();
    for (const pasta of s.pastas) {
      if (!fs.existsSync(pasta)) continue;
      for (const file of safeEnumerateExes(pasta, 5)) {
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

  function relinkGames(items) {
    const s = getState();
    const byId = new Map(s.games.map(g => [g.id, g]));
    let relinked = 0;

    for (const it of (Array.isArray(items) ? items : [])) {
      if (!it || !it.id || !it.novoCaminhoExe) continue;
      const g = byId.get(it.id);
      if (!g) continue;
      g.exePath = it.novoCaminhoExe;
      g.installDir = it.novoInstallDir || path.dirname(it.novoCaminhoExe);
      if (s.tagDriveAsFeature) g.driveTag = driveTagOf(g.installDir);
      relinked++;
    }

    if (relinked > 0) {
      persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, relinked, state: getSummaryState() };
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
    getShelfEntries,
    _internal: { isExplosiveFile, normalizePath, driveTagOf, getGameRootInternal }
  };
}

module.exports = { createLocalLibraryManager };
