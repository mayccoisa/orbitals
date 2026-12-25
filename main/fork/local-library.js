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
const { isInside, isSameOrInside, protectedInstallRoot, dangerousRootReason } = require('./util/safe-path');
// looseName: letras e números, sem acento ("Hollow Knight" = "hollow_knight.exe"); um só lugar para os dois módulos
const { findMoved, newInstallDir, looseName, matchMovedInScan } = require('./local-relocate');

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
      pastasFanGames: [],
      tagDriveAsFeature: false,
      games: [], // { id, title, exePath, installDir, monitoredParent, driveTag, addedAt, platform?, updaterPath? }
      historicoImportacoes: [] // { dataImportacao, nomeJogo, origem, pastaMonitoradaPai }
    };
  }

  // start-up only (small file); every later write is async through persist()
  function load() {
    if (fs.existsSync(storePath)) {
      const raw = readJsonSafeSync(storePath, {});
      state = {
        pastas: Array.isArray(raw.pastas) ? raw.pastas : [],
        pastasFanGames: Array.isArray(raw.pastasFanGames) ? raw.pastasFanGames : [],
        tagDriveAsFeature: !!raw.tagDriveAsFeature,
        games: Array.isArray(raw.games) ? raw.games : [],
        historicoImportacoes: Array.isArray(raw.historicoImportacoes) ? raw.historicoImportacoes : [],
        ultimaConferencia: Number(raw.ultimaConferencia) > 0 ? Number(raw.ultimaConferencia) : 0 // P3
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
      pastasFanGames: s.pastasFanGames || [],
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
      proposals.clear();
      await persist();
    }
    return getSummaryState();
  }

  async function removeFolder(folderPath) {
    const s = getState();
    const norm = normalizePath(folderPath);
    s.pastas = s.pastas.filter(x => normalizePath(x) !== norm);
    proposals.clear();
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

  function scanNow() {
    return once('scan', scanRun);
  }

  // O último resultado fica na memória: o aviso de jogos novos abre a lista pronta, sem procurar tudo de novo
  let lastFound = null;
  function getLastFound() {
    if (!lastFound) return null;
    const s = getState(), roots = new Set(s.games.map(g => normalizePath(g.installDir)));
    const folders = new Set([...s.pastas, ...(s.pastasFanGames || [])].map(normalizePath));
    return lastFound.filter(x => folders.has(normalizePath(x.pastaMonitoradaPai)))
      .map(x => (!x.jaExiste && roots.has(normalizePath(x.pastaRaiz)) ? { ...x, jaExiste: true, mudouDeLugar: false, selecionado: false } : { ...x }));
  }

  async function scanRun() {
    const s = getState();
    const fanFolders = Array.isArray(s.pastasFanGames) ? s.pastasFanGames : [];
    const allFolders = [...s.pastas, ...fanFolders];
    if (!allFolders.length) return { ok: true, found: [], stats: await getFolderStats() };

    const monitoredNormMap = new Map();
    const fanNormSet = new Set(fanFolders.map(normalizePath));
    for (const p of allFolders) monitoredNormMap.set(normalizePath(p), p);

    const existingRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    const foundMap = new Map();

    let done = 0;
    for (const pasta of allFolders) {
      progress({ phase: 'scan', folder: pasta, index: done, total: allFolders.length });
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
            platform: fanNormSet.has(normalizePath(resolved.monitoredParent)) ? 'fangames' : 'local',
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
    progress({ phase: 'done', index: allFolders.length, total: allFolders.length });

    const raw = [...foundMap.values()];
    // fatia 3: o jogo que mudou de pasta aparece como "mudou de lugar", nunca como novo (importar duplicaria)
    const lost = (await fsx.mapLimit(s.games, 8, async g => (g.exePath && (await fsx.isFile(g.exePath))) ? null : g)).filter(Boolean);
    const moved = lost.length ? matchMovedInScan(raw.map(x => ({ caminhoExe: x.caminhoExe, pastaRaiz: x.pastaRaiz, size: x._size })), lost) : new Map();
    raw.forEach((x, i) => {
      const m = moved.get(i);
      if (!m || x.jaExiste) return;
      x.mudouDeLugar = true;
      x.jogoId = m.game.id;
      x.jogoNome = m.game.title;
      x.caminhoAntigoExe = m.game.exePath;
      x.mesmoTamanho = m.sameSize;
      x.selecionado = false;
    });
    const found = raw
      .map(({ _depth, _size, _score, ...clean }) => clean)
      .sort((a, b) => a.nome.localeCompare(b.nome, undefined, { sensitivity: 'base' }));

    lastFound = found;
    return { ok: true, found, stats: await getFolderStats() };
  }

  // an exe the page sends back must be a real .exe inside one of the monitored folders
  function exeAllowed(exe) {
    const s = getState();
    const all = [...s.pastas, ...(Array.isArray(s.pastasFanGames) ? s.pastasFanGames : [])];
    return /\.exe$/i.test(String(exe || '')) && all.some(p => isInside(exe, p));
  }

  async function importGames(items) {
    const s = getState();
    const fanFolders = Array.isArray(s.pastasFanGames) ? s.pastasFanGames : [];
    const allFolders = [...s.pastas, ...fanFolders];
    const fanNormSet = new Set(fanFolders.map(normalizePath));
    const existingRoots = new Set(s.games.map(g => normalizePath(g.installDir)));
    let imported = 0;
    let rejected = 0;

    for (const item of (Array.isArray(items) ? items : []).slice(0, 2000)) {
      if (!item || !item.pastaRaiz || !item.caminhoExe) continue;
      const root = String(item.pastaRaiz);
      const exe = String(item.caminhoExe);
      const exeSt = exeAllowed(exe) && isInside(exe, root) && allFolders.some(p => isInside(root, p)) ? await fsx.statOrNull(exe) : null;
      if (!exeSt || !exeSt.isFile()) {
        rejected++;
        continue;
      }
      const norm = normalizePath(root);
      if (existingRoots.has(norm)) continue;

      const monitoredParent = allFolders.find(p => isInside(root, p)) || path.dirname(root);
      const isFan = item.platform === 'fangames' || fanNormSet.has(normalizePath(monitoredParent));
      const driveTag = s.tagDriveAsFeature ? driveTagOf(root) : (item.driveTag ? String(item.driveTag).slice(0, 16) : '');
      const gameObj = {
        id: makeGameId(root),
        title: String(item.nome || path.basename(root)).trim().slice(0, 200),
        exePath: exe,
        installDir: root,
        monitoredParent,
        ...(isFan ? { platform: 'fangames' } : {}),
        driveTag,
        exeSize: exeSt.size,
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
    const checks = await fsx.mapLimit(s.games, 8, async g => {
      const st = g.exePath ? await fsx.statOrNull(g.exePath) : null;
      return {
        g,
        size: st && st.isFile() ? st.size : 0,
        folderMissing: !g.installDir || !(await fsx.isDir(g.installDir)),
        exeMissing: !st || !st.isFile()
      };
    });
    // guarda o tamanho atual do .exe: é o que diz "é o mesmo jogo" quando ele mudar de lugar (D4).
    // Jogo marcado como desinstalado cujo .exe voltou sai sozinho do estado (D5).
    let changed = false;
    let returned = 0;
    for (const { g, size } of checks) {
      if (size > 0 && g.exeSize !== size) { g.exeSize = size; changed = true; }
      if (size > 0 && g.uninstalled) { delete g.uninstalled; delete g.uninstalledAt; changed = true; returned++; }
    }
    if (changed) {
      await persist().catch(e => logf('integrity save failed:', e.message));
      if (returned && onLibraryChanged) onLibraryChanged();
    }
    const broken = [];
    const uninstalled = [];
    for (const { g, folderMissing, exeMissing } of checks) {
      if (!folderMissing && !exeMissing) continue;
      // já marcado como desinstalado: não volta para a lista de "precisa de atenção"
      if (g.uninstalled) { uninstalled.push({ id: g.id, name: g.title, exePath: g.exePath }); continue; }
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
    return { ok: true, totalChecked: s.games.length, broken, uninstalled, returned };
  }

  // Conferência em segundo plano (fatia 4: semanal, D3/D6). Confere, procura lugar novo para quem sumiu e corrige sozinho
  // só o que é certo (um candidato, mesmo nome de .exe, mesmo tamanho); o resto volta para o aviso com [Corrigir].
  async function autoCheck({ autoFix = true, now = Date.now() } = {}) {
    const integ = await checkIntegrity();
    // só quem está na lista de atenção; desinstalado (D5) nunca é religado sozinho nem volta para o aviso
    const brokenIds = new Set(integ.broken.map(b => b.id));
    let fixed = [];
    let moved = 0;
    let gone = integ.broken.length;
    if (integ.broken.length) {
      let lost = { items: [] };
      // busca + correção na mesma trava da busca da tela: uma busca da tela no meio não apaga as propostas antes do
      // relink (quem entrar no voo recebe a mesma lista de itens)
      // se a tela já estava buscando, o voo dela responde (sem correção sozinho desta vez; fica para a próxima)
      const flown = await once('lost', async () => {
        lost = await searchLostRun();
        const sure = autoFix ? lost.items.filter(x => brokenIds.has(x.id) && x.confianca === 'certain' && x.novoCaminhoExe) : [];
        if (sure.length) {
          const before = new Set(getState().games.filter(g => g.exePath).map(g => g.id + '|' + normalizePath(g.exePath)));
          await relinkGames(sure.map(x => ({ id: x.id, novoCaminhoExe: x.novoCaminhoExe, novoInstallDir: x.novoInstallDir })));
          fixed = sure.filter(x => {
            const g = getState().games.find(y => y.id === x.id);
            return g && !before.has(g.id + '|' + normalizePath(g.exePath));
          }).map(x => ({ id: x.id, nome: x.nome }));
        }
        return lost;
      });
      if (flown && Array.isArray(flown.items)) lost = flown;
      const fixedIds = new Set(fixed.map(x => x.id));
      const rest = lost.items.filter(x => brokenIds.has(x.id) && !fixedIds.has(x.id));
      moved = rest.filter(x => x.novoCaminhoExe).length;
      // quem está na lista de atenção mas a busca não trouxe (pasta ausente com o .exe em outro lugar) conta como sumido
      const inLost = new Set(lost.items.map(x => x.id));
      gone = rest.length - moved + [...brokenIds].filter(id => !inLost.has(id) && !fixedIds.has(id)).length;
    }
    getState().ultimaConferencia = now;
    await persist().catch(e => logf('check save failed:', e.message));
    return {
      ok: true,
      totalChecked: integ.totalChecked,
      fixed,
      moved,
      gone,
      returned: integ.returned || 0,
      attentionIds: integ.broken.map(b => b.id).filter(id => !fixed.some(f => f.id === id)).sort()
    };
  }

  // D5: some da lista de problemas, fica acinzentado, guarda tempo jogado e capa (o id não muda)
  async function markUninstalled(ids) {
    const set = new Set((Array.isArray(ids) ? ids : []).map(String));
    let marked = 0;
    for (const g of getState().games) {
      if (set.has(g.id) && !g.uninstalled) { g.uninstalled = true; g.uninstalledAt = Date.now(); marked++; }
    }
    if (marked) {
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, marked, state: await getSummaryState() };
  }

  // D3, ao jogar: o .exe ainda está lá? (um stat só, antes de abrir o jogo)
  async function checkGame(id) {
    const g = getState().games.find(x => x.id === String(id || ''));
    if (!g) return { ok: false, known: false };
    const st = g.exePath ? await fsx.statOrNull(g.exePath) : null;
    const present = !!(st && st.isFile());
    if (present && g.uninstalled) {
      delete g.uninstalled;
      delete g.uninstalledAt;
      await persist().catch(e => logf('checkGame save failed:', e.message));
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, known: true, present, uninstalled: !!g.uninstalled, title: g.title, exePath: g.exePath, installDir: g.installDir };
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

  // letras de HD que existem agora (para achar D:\Jogos\X em F:\Jogos\X); só no Windows
  async function presentDrives() {
    if (process.platform !== 'win32') return [];
    const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    // drive de rede desconectado ou leitor de DVD vazio pode demorar segundos: quem não responde em 1,5 s fica de fora
    const quick = l => Promise.race([
      fsx.isDir(`${l}:\\`),
      new Promise(res => { const t = setTimeout(() => res(false), 1500); if (t.unref) t.unref(); })
    ]);
    const ok = await fsx.mapLimit(letters, 8, quick);
    return letters.filter((l, i) => ok[i]).map(l => `${l}:`);
  }

  // pasta de jogo que não pode virar destino de relink: raiz de disco, Windows, a pasta inteira do usuário.
  // Arquivos de Programas\Algum Jogo vale (jogo instalado lá é comum).
  function gameDirReason(dir) {
    const d = path.resolve(String(dir || ''));
    if (!path.isAbsolute(String(dir || ''))) return 'caminho incompleto';
    if (path.parse(d).root.toLowerCase() === (d.endsWith(path.sep) ? d : d + path.sep).toLowerCase()) return 'raiz do disco';
    const win = process.env.SystemRoot || process.env.windir || '';
    if (win && (normalizePath(d) === normalizePath(win) || isInside(d, win))) return 'pasta do Windows';
    if (normalizePath(d) === normalizePath(os.homedir())) return 'pasta inteira do usuário';
    return '';
  }

  // caminhos que o próprio back end propôs para cada jogo; o relink só aceita estes ou um .exe dentro das pastas
  // monitoradas (a página nunca escolhe um caminho qualquer). Valem até a próxima busca ou mudança de pastas.
  const proposals = new Map(); // id -> Map(exe normalizado -> { exe, dir })

  async function searchLostRun() {
    const s = getState();
    proposals.clear();
    const exists = await fsx.mapLimit(s.games, 8, g => (g.exePath ? fsx.isFile(g.exePath) : false));
    const lost = s.games.filter((g, i) => !exists[i]);
    if (!lost.length) return { ok: true, items: [] };

    // todos os .exe das pastas monitoradas, uma vez só
    const exeIndex = new Map();
    for (const pasta of [...s.pastas, ...(s.pastasFanGames || [])]) {
      if (!(await fsx.isDir(pasta))) continue;
      progress({ phase: 'lost', folder: pasta });
      for (const file of await safeEnumerateExes(pasta, 5)) {
        const nameLow = path.basename(file).toLowerCase();
        if (!exeIndex.has(nameLow)) exeIndex.set(nameLow, []);
        exeIndex.get(nameLow).push(file);
      }
    }

    const found = await findMoved({
      lost,
      exeIndex,
      drives: await presentDrives(),
      sizeOf: async f => { const st = await fsx.statOrNull(f); return st && st.isFile() ? st.size : null; },
      isJunkExe: isExplosiveFile,
      mapLimit: fsx.mapLimit
    });

    const items = lost.map((g, i) => {
      const r = found[i];
      const cands = r.candidates.filter(c => !gameDirReason(c.installDir));
      const best = cands[0] || null;
      const allowed = new Map();
      for (const c of cands) allowed.set(normalizePath(c.exePath), { exe: c.exePath, dir: c.installDir });
      proposals.set(g.id, allowed);
      const confianca = !best ? 'none' : (r.confidence === 'certain' && cands.length === 1 ? 'certain' : 'likely');
      return {
        id: g.id,
        nome: g.title,
        caminhoAntigoExe: g.exePath,
        novoCaminhoExe: best ? best.exePath : '',
        novoInstallDir: best ? best.installDir : '',
        candidatos: cands.map(c => ({ caminhoExe: c.exePath, pastaRaiz: c.installDir, mesmoTamanho: c.sameSize })),
        confianca, // 'certain' | 'likely' | 'none'
        status: best ? 'Achado em outro lugar' : 'Não encontrado',
        // vem marcado só o que é certo, ou um único candidato achado pelo mesmo nome de .exe nas pastas monitoradas;
        // troca de HD sem tamanho conferido e palpite pela pasta esperam a pessoa marcar
        selecionado: confianca === 'certain' || (cands.length === 1 && best.reason === 'exe')
      };
    });

    return { ok: true, items };
  }

  function applyNewLocation(g, exe, dir, size) {
    g.exePath = exe;
    g.installDir = dir;
    if (Number.isFinite(size) && size > 0) g.exeSize = size;
    if (getState().tagDriveAsFeature) g.driveTag = driveTagOf(dir);
    // achado de novo: deixa de ser desinstalado
    delete g.uninstalled;
    delete g.uninstalledAt;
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
      let exe = String(it.novoCaminhoExe);
      const proposed = proposals.get(g.id);
      const prop = proposed ? proposed.get(normalizePath(exe)) : undefined;
      let dir;
      if (prop) {
        // proposto pela busca (pode estar em outro HD, fora das pastas monitoradas): grava o caminho da proposta
        exe = prop.exe;
        dir = prop.dir;
      } else {
        exe = path.resolve(exe);
        dir = path.resolve(it.novoInstallDir ? String(it.novoInstallDir) : path.dirname(exe));
        if (!exeAllowed(exe) || ![...s.pastas, ...(s.pastasFanGames || [])].some(p => isInside(dir, p))) { rejected++; continue; }
      }
      if (!/\.exe$/i.test(exe) || !isInside(exe, dir) || gameDirReason(dir)) { rejected++; continue; }
      const st = await fsx.statOrNull(exe);
      if (!st || !st.isFile()) { rejected++; continue; }
      applyNewLocation(g, exe, dir, st.size);
      proposals.delete(g.id);
      relinked++;
    }
    if (rejected) logf('relink rejected', rejected, 'item(s) not proposed and outside the monitored folders');

    if (relinked > 0) {
      await persist();
      if (onLibraryChanged) onLibraryChanged();
    }
    return { ok: true, relinked, rejected, state: await getSummaryState() };
  }

  // "Apontar o .exe": o caminho vem do diálogo do sistema aberto no main (index.js), nunca da página
  async function relinkFromPicked(id, pickedExe) {
    const s = getState();
    const g = s.games.find(x => x.id === String(id || ''));
    if (!g) return { ok: false, error: 'Jogo não encontrado na biblioteca.' };
    const exe = path.resolve(String(pickedExe || ''));
    if (!/\.exe$/i.test(exe)) return { ok: false, error: 'Selecione um arquivo executável (.exe).' };
    const st = await fsx.statOrNull(exe);
    if (!st || !st.isFile()) return { ok: false, error: 'O arquivo escolhido não foi encontrado.' };
    const dir = newInstallDir(g.installDir, g.exePath, exe);
    const bad = gameDirReason(dir);
    if (bad) return { ok: false, error: `Pasta não permitida (${bad}).` };
    applyNewLocation(g, exe, dir, st.size);
    proposals.delete(g.id);
    await persist();
    if (onLibraryChanged) onLibraryChanged();
    return { ok: true, game: g, state: await getSummaryState() };
  }

  // pasta de partida do diálogo "Apontar o .exe": o lugar antigo, ou o ancestral mais próximo que ainda existe
  async function pickStartDir(id) {
    const g = getState().games.find(x => x.id === String(id || ''));
    let cur = g && g.installDir ? g.installDir : '';
    for (let i = 0; cur && i < 8; i++) {
      if (await fsx.isDir(cur)) return cur;
      const up = path.dirname(cur);
      if (up === cur) break;
      cur = up;
    }
    return '';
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

  // Uma ficha por vez. Ao abrir outro jogo, abandona a leitura anterior entre lotes.
  let measuring = null;
  function installBytes(id) {
    if (typeof id !== 'string' || !id || id.length > 256) return null;
    const s = getState();
    const g = s.games.find(item => item.id === id);
    if (!g || g.uninstalled || gameDirReason(g.installDir) || !isInside(g.exePath, g.installDir)) return null;
    const root = path.resolve(g.installDir);
    if ([...s.pastas, ...(s.pastasFanGames || [])].some(p => isSameOrInside(p, root))
      || s.games.some(other => other !== g && isInside(other.exePath, root))) return null;
    if (measuring && measuring.id === id && measuring.root === root) return measuring.promise;
    const job = { id, root };
    measuring = job;
    job.promise = measureInstall(job, g.exePath).catch(err => {
      logf('Falha ao medir instalação', err.code || err.message);
      return null;
    }).finally(() => { if (measuring === job) measuring = null; });
    return job.promise;
  }

  async function measureInstall(job, exe) {
    const root = await fsp.realpath(job.root);
    if (normalizePath(root) !== normalizePath(job.root) || protectedInstallRoot(root, dataDir)
      || !isInside(await fsp.realpath(exe), root) || !(await fsp.lstat(exe)).isFile()) return null;
    const pending = [root];
    const deadline = Date.now() + 30000;
    let total = 0;
    let remaining = 250000;
    while (pending.length) {
      if (measuring !== job || Date.now() > deadline) return null;
      const dir = pending.pop();
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      remaining -= entries.length;
      if (remaining < 0) return null;
      for (let i = 0; i < entries.length; i += 128) {
        if (measuring !== job || Date.now() > deadline) return null;
        await fsx.mapLimit(entries.slice(i, i + 128), 6, async entry => {
          if (entry.isSymbolicLink()) return;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) pending.push(full);
          else if (entry.isFile()) {
            const stat = await fsp.lstat(full);
            if (stat.isFile()) total += stat.size;
          }
        });
      }
    }
    return total;
  }

  const UPDATER_EXT_RE = /\.(exe|bat|cmd|lnk)$/i;

  async function addFanGameFolder(folderPath) {
    const clean = String(folderPath || '').trim();
    if (!clean) return { ok: false, error: 'Pasta inválida.' };
    const resolved = path.resolve(clean);
    const bad = dangerousRootReason(resolved);
    if (bad) return { ok: false, error: `Pasta recusada (${bad}).` };
    if (!(await fsx.isDir(resolved))) return { ok: false, error: 'A pasta selecionada não existe.' };
    const s = getState();
    if (!Array.isArray(s.pastasFanGames)) s.pastasFanGames = [];
    const norm = normalizePath(resolved);
    if (!s.pastasFanGames.some(p => normalizePath(p) === norm)) {
      s.pastasFanGames.push(resolved);
      await persist();
    }
    return { ok: true, state: await getSummaryState() };
  }

  async function removeFanGameFolder(folderPath) {
    const norm = normalizePath(folderPath);
    const s = getState();
    s.pastasFanGames = (Array.isArray(s.pastasFanGames) ? s.pastasFanGames : []).filter(p => normalizePath(p) !== norm);
    await persist();
    return { ok: true, state: await getSummaryState() };
  }

  async function setGamePlatform(id, platform) {
    const targetPlat = platform === 'fangames' ? 'fangames' : 'local';
    const s = getState();
    const g = s.games.find(x => x.id === String(id || ''));
    if (!g) return { ok: false, error: 'Jogo não encontrado.' };
    if (targetPlat === 'fangames') g.platform = 'fangames';
    else delete g.platform;
    await persist();
    if (onLibraryChanged) onLibraryChanged();
    return { ok: true, id: g.id, platform: targetPlat, state: await getSummaryState() };
  }

  async function setGameUpdater(id, updaterPath) {
    const s = getState();
    const g = s.games.find(x => x.id === String(id || ''));
    if (!g) return { ok: false, error: 'Jogo não encontrado.' };
    const clean = String(updaterPath || '').trim();
    if (!clean) {
      delete g.updaterPath;
      await persist();
      if (onLibraryChanged) onLibraryChanged();
      return { ok: true, id: g.id, updaterPath: '' };
    }
    const resolved = path.resolve(clean);
    if (!UPDATER_EXT_RE.test(resolved)) {
      return { ok: false, error: 'Escolha um arquivo .exe, .bat, .cmd ou .lnk.' };
    }
    if (!(await fsx.isFile(resolved))) {
      return { ok: false, error: 'Arquivo de atualização não encontrado.' };
    }
    g.updaterPath = resolved;
    await persist();
    if (onLibraryChanged) onLibraryChanged();
    return { ok: true, id: g.id, updaterPath: resolved };
  }

  async function markUpdaterRun(id, ts = Date.now()) {
    const s = getState();
    const g = s.games.find(x => x.id === String(id || ''));
    if (!g) return { ok: false };
    g.lastUpdatedAt = Number(ts) > 0 ? Math.round(Number(ts)) : Date.now();
    await persist();
    if (onLibraryChanged) onLibraryChanged();
    return { ok: true, id: g.id, lastUpdatedAt: g.lastUpdatedAt };
  }

  function getGameUpdater(id) {
    const s = getState();
    const g = s.games.find(x => x.id === String(id || ''));
    if (!g) return null;
    return { id: g.id, title: g.title, dir: g.installDir || '', updaterPath: g.updaterPath || '', lastUpdatedAt: Number(g.lastUpdatedAt) || 0 };
  }

  function getShelfEntries() {
    const s = getState();
    return s.games.map(g => ({
      id: g.id,
      title: g.title,
      exe: g.exePath,
      dir: g.installDir,
      source: 'local',
      platform: g.platform === 'fangames' ? 'fangames' : 'local',
      updaterPath: g.updaterPath || '',
      lastUpdatedAt: Number(g.lastUpdatedAt) || 0,
      driveTag: g.driveTag || '',
      monitoredParent: g.monitoredParent || '',
      added: g.addedAt || 0,
      uninstalled: !!g.uninstalled
    }));
  }

  load();

  return {
    getSummaryState,
    gamesCount,
    addFolder,
    removeFolder,
    addFanGameFolder,
    removeFanGameFolder,
    setGamePlatform,
    setGameUpdater,
    markUpdaterRun,
    getGameUpdater,
    setConfig,
    applyDriveTagsToAll,
    scanNow,
    getLastFound,
    importGames,
    clearHistory,
    checkIntegrity,
    removeGames,
    searchLostGames,
    relinkGames,
    relinkFromPicked,
    pickStartDir,
    markUninstalled,
    checkGame,
    autoCheck,
    lastCheckAt: () => getState().ultimaConferencia || 0,
    addManualExe,
    scanFolderCandidates,
    importFolderCandidates,
    installBytes,
    getShelfEntries,
    getFolders: () => [...getState().pastas, ...(Array.isArray(getState().pastasFanGames) ? getState().pastasFanGames : [])],
    getFanGameFolders: () => (Array.isArray(getState().pastasFanGames) ? getState().pastasFanGames.slice() : []),
    flush: () => writeChain,
    _internal: { isExplosiveFile, nameMatchScore, normalizePath, driveTagOf, getGameRootInternal, cleanExeTitle }
  };
}

module.exports = { createLocalLibraryManager };
