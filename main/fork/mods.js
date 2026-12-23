'use strict';
const { t } = require('./i18n');
// [FORK] Gerenciador de Mods por jogo — V1 PC (docs/MODS-PLAN.md).
// Staging isolado + hardlink NTFS (fallback para cópia assíncrona) + backup obrigatório
// antes de sobrescrever qualquer arquivo original do jogo.
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const fsx = require('./util/fsx');
const { isInside, dangerousRootReason } = require('./util/safe-path');
const { hashFile } = require('./util/mod-package');

const MAX_MOD_FILES = 15000;
const MAX_MOD_BYTES = 8 * 1024 * 1024 * 1024;
// config que o próprio jogo ou o mod reescreve durante a partida
const CONFIG_FILE_RE = /(^|\/)bepinex\/config\/|\.(cfg|ini|json|toml|ya?ml|xml|txt)$/i;
const ARCHIVE_RE = /\.(zip|7z|rar)$/i;
const STANDARD_TOP_DIRS = new Set([
  'data', 'natives', 'content', 'mods', '~mods', 'bin', 'binaries',
  'bepinex', 'plugins', 'romfs', 'exefs', 'textures', 'scripts',
  'assets', 'pak', 'paks', 'movies', 'sound', 'sounds', 'localization',
  'x64', 'win64', 'win32', 'engine', 'game', 'dlc', 'saves'
]);

function gameFolderKey(gameId) {
  const raw = String(gameId || '').trim();
  if (!raw) throw new Error('Jogo inválido.');
  const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'game';
  const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 10);
  return `${slug}-${hash}`;
}

function normRel(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function safeSubdir(sub) {
  const cleaned = normRel(sub).replace(/\/+$/, '');
  if (!cleaned) return '';
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.some(p => p === '.' || p === '..' || /[<>:"|?*\0]/.test(p))) {
    throw new Error('Subpasta de destino inválida.');
  }
  return parts.join('/');
}

function detectWrapperPrefix(relFiles) {
  const list = (Array.isArray(relFiles) ? relFiles : []).map(normRel).filter(Boolean);
  if (!list.length) return '';
  const firstParts = list[0].split('/');
  if (firstParts.length < 2) return '';
  const top = firstParts[0];
  if (!top || STANDARD_TOP_DIRS.has(top.toLowerCase())) return '';
  const prefix = `${top}/`;
  return list.every(f => f.startsWith(prefix)) ? prefix : '';
}

function computeDeploymentPlan(mods) {
  const sorted = (Array.isArray(mods) ? mods : [])
    .filter(m => m && m.enabled && Array.isArray(m.files))
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

  const ownersByRel = new Map();
  for (const mod of sorted) {
    for (const rel of mod.files) {
      const cleanRel = normRel(rel);
      if (!cleanRel) continue;
      if (!ownersByRel.has(cleanRel)) ownersByRel.set(cleanRel, []);
      ownersByRel.get(cleanRel).push({ modId: mod.id, modName: mod.name, rel: cleanRel });
    }
  }

  const winners = new Map();
  const conflictsByMod = {};
  for (const [relPath, owners] of ownersByRel.entries()) {
    const win = owners[owners.length - 1];
    winners.set(relPath, win);
    if (owners.length > 1) {
      for (const o of owners) {
        if (!conflictsByMod[o.modId]) conflictsByMod[o.modId] = [];
        conflictsByMod[o.modId].push({
          file: relPath,
          winnerModId: win.modId,
          winnerName: win.modName,
          isWinner: o.modId === win.modId
        });
      }
    }
  }
  return { winners, conflictsByMod };
}

function extractArchiveWithTar(archivePath, destDir) {
  return new Promise((resolve, reject) => {
    execFile('tar', ['-xf', archivePath, '-C', destDir], { windowsHide: true, timeout: 120000, maxBuffer: 8 << 20 }, (err, _out, stderr) => {
      if (err) reject(new Error(stderr ? String(stderr).trim() : err.message));
      else resolve();
    });
  });
}

function createModsManager({
  dataDir,
  getGameDir = async () => '',
  isGameRunning = () => false,
  isOwner = async () => true,
  openDialog = null,
  getWin = () => null,
  extractZip = null,
  backupCopy = fsx.copyVerified,
  trashItem = null,
  log = () => {},
  now = Date.now
} = {}) {
  const configFile = path.join(dataDir, 'mods-config.json');
  const defaultStagingRoot = path.join(dataDir, 'mods-staging');
  const logf = (...a) => { try { log('[fork:mods]', ...a); } catch (e) { void e; } };

  let cfg = null;
  let cfgLoad = null;
  const gameLocks = new Map();

  function withGameLock(gameId, fn) {
    const prev = gameLocks.get(gameId) || Promise.resolve();
    const run = prev.catch(() => {}).then(fn);
    const tail = run.catch(() => {});
    gameLocks.set(gameId, tail);
    tail.then(() => { if (gameLocks.get(gameId) === tail) gameLocks.delete(gameId); });
    return run;
  }

  async function loadConfig() {
    if (cfg) return cfg;
    if (!cfgLoad) {
      cfgLoad = (async () => {
        const raw = await fsx.readJson(configFile, null);
        const dir = raw && typeof raw.stagingDir === 'string' ? raw.stagingDir.trim() : '';
        cfg = { stagingDir: dir };
        return cfg;
      })().finally(() => { cfgLoad = null; });
    }
    return cfgLoad;
  }

  async function stagingRoot() {
    const c = await loadConfig();
    return c.stagingDir || defaultStagingRoot;
  }

  async function getConfig() {
    const c = await loadConfig();
    return {
      stagingDir: c.stagingDir,
      effectiveStagingDir: c.stagingDir || defaultStagingRoot
    };
  }

  async function setConfig({ stagingDir = '' } = {}) {
    await assertOwner();
    const raw = String(stagingDir || '').trim();
    if (raw) {
      const reason = dangerousRootReason(raw, { appDataDir: dataDir, kind: 'save' });
      if (reason) throw new Error(reason);
      if (!(await fsx.isDir(raw))) throw new Error('Pasta de staging não encontrada.');
    }
    await loadConfig();
    cfg.stagingDir = raw ? path.resolve(raw) : '';
    await fsx.writeJsonAtomic(configFile, cfg, true);
    return getConfig();
  }

  async function pickStagingDir() {
    await assertOwner();
    if (typeof openDialog !== 'function') throw new Error('Seletor de pastas indisponível.');
    const win = typeof getWin === 'function' ? getWin() : null;
    const r = await openDialog(win || undefined, {
      title: 'Escolha a pasta de staging de Mods (recomendado no mesmo HD dos jogos)',
      properties: ['openDirectory']
    });
    if (!r || r.canceled || !Array.isArray(r.filePaths) || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, config: await setConfig({ stagingDir: r.filePaths[0] }) };
  }

  async function assertOwner() {
    if (typeof isOwner === 'function' && !(await isOwner())) {
      throw new Error('Gerenciamento de mods disponível apenas na conta principal.');
    }
  }

  function assertNotRunning() {
    if (typeof isGameRunning === 'function' && isGameRunning()) {
      throw new Error('Feche o jogo antes de alterar os mods.');
    }
  }

  async function gamePaths(gameId) {
    const root = await stagingRoot();
    const key = gameFolderKey(gameId);
    const gameRoot = path.resolve(root, key);
    if (!isInside(gameRoot, root)) throw new Error('Pasta de staging do jogo inválida.');
    return {
      root,
      gameRoot,
      stateFile: path.join(gameRoot, 'mods-state.json'),
      modsDir: path.join(gameRoot, 'mods'),
      backupsDir: path.join(gameRoot, 'backups')
    };
  }

  async function readGameState(gameId, p) {
    const raw = await fsx.readJson(p.stateFile, null);
    if (!raw || typeof raw !== 'object') {
      return { version: 1, gameId, customGameDir: '', mods: [], deployed: {}, backups: {} };
    }
    return {
      version: 1,
      gameId: String(raw.gameId || gameId),
      customGameDir: typeof raw.customGameDir === 'string' ? raw.customGameDir : '',
      mods: Array.isArray(raw.mods) ? raw.mods : [],
      deployed: raw.deployed && typeof raw.deployed === 'object' ? raw.deployed : {},
      backups: raw.backups && typeof raw.backups === 'object' ? raw.backups : {}
    };
  }

  async function resolveValidGameDir(gameId, state) {
    const candidate = (state && state.customGameDir) || (await getGameDir(gameId)) || '';
    if (!candidate) return '';
    const resolved = path.resolve(String(candidate));
    if (dangerousRootReason(resolved, { appDataDir: dataDir, kind: 'save' })) return '';
    if (!(await fsx.isDir(resolved))) return '';
    return resolved;
  }

  async function validateGameDirInput(dir) {
    const raw = String(dir || '').trim();
    if (!raw) throw new Error('Pasta do jogo vazia.');
    const resolved = path.resolve(raw);
    const reason = dangerousRootReason(resolved, { appDataDir: dataDir, kind: 'save' });
    if (reason) throw new Error(reason);
    if (!(await fsx.isDir(resolved))) throw new Error('Pasta do jogo não encontrada.');
    return resolved;
  }

  // Troca o que está na pasta do jogo pelo que `state` pede. Falha no meio desfaz: a pasta volta ao conjunto de mods que
  // estava gravado, com os originais no lugar. `state` precisa ter partido do estado gravado em disco.
  async function syncDeployment(gameId, gameDir, state, p) {
    const before = await readGameState(gameId, p);
    try {
      return await runDeployment(gameDir, state, p);
    } catch (err) {
      state.mods = before.mods;
      try {
        await runDeployment(gameDir, state, p);
      } catch (e) {
        logf('volta ao estado anterior incompleta:', gameId, e.message);
        // o que ficou pela metade fica anotado, e a próxima ativação ou desativação termina
        await fsx.writeJsonAtomic(p.stateFile, state, true).catch(e2 => logf('estado não gravado:', e2.message));
      }
      throw err;
    }
  }

  // O mod adotado nasceu fora do Orbitals e continua sendo cuidado por fora: o que mudou nele depois (config ajustada, mod atualizado por
  // outra ferramenta) só existe na pasta do jogo. Antes de sair de lá, a cópia do Orbitals recebe essa versão; se falhar, não sai.
  async function keepAdoptedChanges(dest, relPath, prev, p) {
    const [there, src] = [await fsx.statOrNull(dest), path.resolve(p.modsDir, prev.modId, relPath)];
    if (!there || !there.isFile()) return;
    if (!isInside(src, path.resolve(p.modsDir, prev.modId))) throw new Error(`Caminho inválido no mod: ${relPath}`);
    const mine = await fsx.statOrNull(src);
    if (mine && mine.size === there.size && await hashFile(src) === await hashFile(dest)) return;
    await fsx.copyVerified(dest, src);
  }

  async function runDeployment(gameDir, state, p) {
    const cleanDir = await validateGameDirInput(gameDir);
    const { winners, conflictsByMod } = computeDeploymentPlan(state.mods);
    const prevDeployed = { ...state.deployed };
    const nextDeployed = { ...state.deployed };
    const nextBackups = { ...state.backups };
    // o estado acompanha cada passo, para uma falha saber exatamente o que desfazer
    state.deployed = nextDeployed;
    state.backups = nextBackups;
    const adoptedIds = new Set(state.mods.filter(m => m.adotado).map(m => m.id)); // religado, o adotado passa a hardlink ou cópia
    const restored = []; // backups já devolvidos ao jogo; só saem do disco depois do estado gravado
    const same = (d, win) => !!(d && win && d.modId === win.modId && d.method !== 'pending');

    // Passo A: remover arquivos de mods desabilitados ou que perderam prioridade
    for (const [relPath, prev] of Object.entries(prevDeployed)) {
      const win = winners.get(relPath);
      if (same(prev, win)) continue;
      const dest = path.resolve(cleanDir, relPath);
      if (!isInside(dest, cleanDir)) throw new Error(`Caminho fora da pasta do jogo: ${relPath}`);

      if (prev.method === 'adopted' || (prev.method !== 'pending' && adoptedIds.has(prev.modId))) await keepAdoptedChanges(dest, relPath, prev, p);
      if (!win && nextBackups[relPath]) {
        const bRel = nextBackups[relPath];
        const backupPath = path.resolve(p.backupsDir, bRel);
        if (!isInside(backupPath, p.backupsDir) || !(await fsx.isFile(backupPath))) {
          throw new Error(`Backup original ausente para ${relPath}; restauração abortada.`);
        }
        await fsx.copyVerified(backupPath, dest);
        restored.push(backupPath);
        delete nextBackups[relPath];
      } else {
        await fsp.rm(dest, { force: true });
      }
      delete nextDeployed[relPath];
    }

    // Passo B: backup obrigatório de todo original que vai ser sobrescrito, antes de tocar em qualquer um deles
    const toDeploy = [];
    const freshBackups = []; // só valem como registro quando todos deram certo: até lá nenhum original foi tocado
    for (const [relPath, win] of winners.entries()) {
      const cur = nextDeployed[relPath];
      if (same(cur, win)) continue;

      const modDir = path.resolve(p.modsDir, win.modId);
      if (!isInside(modDir, p.modsDir)) throw new Error('Pasta de mod inválida.');
      const src = path.resolve(modDir, relPath);
      const dest = path.resolve(cleanDir, relPath);
      if (!isInside(src, modDir) || !isInside(dest, cleanDir)) {
        throw new Error(`Arquivo fora do escopo permitido: ${relPath}`);
      }
      if (!(await fsx.isFile(src))) throw new Error(`Arquivo do mod ausente no staging: ${relPath}`);

      if (!nextBackups[relPath] && !cur) {
        const destSt = await fsx.statOrNull(dest);
        if (destSt) {
          if (!destSt.isFile()) throw new Error(`Destino em conflito com pasta do jogo: ${relPath}`);
          const backupPath = path.resolve(p.backupsDir, relPath);
          if (!isInside(backupPath, p.backupsDir)) throw new Error(`Caminho de backup inválido: ${relPath}`);
          await backupCopy(dest, backupPath);
          freshBackups.push(relPath);
        }
      }
      toDeploy.push({ relPath, win, src, dest });
    }

    // Passo C: anota o que vai mudar (queda de energia daqui em diante não perde o caminho dos backups) e implanta
    if (toDeploy.length) {
      for (const rel of freshBackups) nextBackups[rel] = rel;
      for (const { relPath, win } of toDeploy) nextDeployed[relPath] = { modId: win.modId, method: 'pending' };
      await fsx.writeJsonAtomic(p.stateFile, state, true);
    }
    for (const { relPath, win, src, dest } of toDeploy) {
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.rm(dest, { force: true });
      let method = 'hardlink';
      try {
        await fsp.link(src, dest);
      } catch (err) {
        if (!err || !['EXDEV', 'EPERM', 'ENOTSUP', 'EACCES'].includes(err.code)) throw err;
        await fsx.copyVerified(src, dest);
        method = 'copy';
      }
      nextDeployed[relPath] = { modId: win.modId, method };
    }

    await fsx.writeJsonAtomic(p.stateFile, state, true);
    for (const file of restored) await fsp.rm(file, { force: true }).catch(e => logf('limpeza de backup:', e.message));
    return conflictsByMod;
  }

  const isAdopted = (m, state) => !!m.adotado || Object.values(state.deployed).some(d => d && d.modId === m.id && d.method === 'adopted');

  async function buildPublicState(gameId) {
    const p = await gamePaths(gameId);
    const state = await readGameState(gameId, p);
    const gameDir = await resolveValidGameDir(gameId, state);
    const owner = typeof isOwner === 'function' ? await isOwner() : true;
    const { conflictsByMod } = computeDeploymentPlan(state.mods);
    const sorted = state.mods.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    return {
      ok: true,
      gameId,
      isOwner: !!owner,
      gameDir,
      hasCustomGameDir: !!state.customGameDir,
      config: await getConfig(),
      mods: sorted.map(m => ({
        id: m.id,
        name: m.name,
        enabled: !!m.enabled,
        order: Number(m.order) || 0,
        fileCount: Array.isArray(m.files) ? m.files.length : 0,
        addedAt: Number(m.addedAt) || 0,
        adotado: isAdopted(m, state),
        conflicts: conflictsByMod[m.id] || []
      }))
    };
  }

  async function getState(gameId) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    return buildPublicState(id);
  }

  async function setGameDir({ gameId, dir } = {}) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    await assertOwner();
    assertNotRunning();
    const cleanDir = await validateGameDirInput(dir);
    return withGameLock(id, async () => {
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      if (Object.keys(state.deployed).length > 0) {
        throw new Error('Desative os mods ativos antes de trocar a pasta do jogo.');
      }
      state.customGameDir = cleanDir;
      await fsx.writeJsonAtomic(p.stateFile, state, true);
      return buildPublicState(id);
    });
  }

  async function pickGameDir({ gameId } = {}) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    await assertOwner();
    assertNotRunning();
    if (typeof openDialog !== 'function') throw new Error('Seletor de pastas indisponível.');
    const win = typeof getWin === 'function' ? getWin() : null;
    const r = await openDialog(win || undefined, {
      title: t('Escolha a pasta de instalação do jogo para instalar mods'),
      properties: ['openDirectory']
    });
    if (!r || r.canceled || !Array.isArray(r.filePaths) || !r.filePaths[0]) return { ok: false, canceled: true };
    return setGameDir({ gameId: id, dir: r.filePaths[0] });
  }

  async function collectFiles(dir) {
    const list = [];
    let totalBytes = 0;
    await fsx.walk(dir, {
      maxDepth: 12,
      onEntry: async (full, ent) => {
        if (ent.isSymbolicLink && ent.isSymbolicLink()) return 'skip';
        if (ent.isFile()) {
          if (list.length >= MAX_MOD_FILES) throw new Error('Mod excede o limite de arquivos suportado.');
          const st = await fsp.stat(full);
          totalBytes += st.size;
          if (totalBytes > MAX_MOD_BYTES) throw new Error('Mod excede o tamanho máximo suportado.');
          list.push(normRel(path.relative(dir, full)));
        }
        return undefined;
      }
    });
    return list;
  }

  async function addMod({ gameId, mode = 'archive', sourcePath = '', name = '', targetSubdir = '' } = {}) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    await assertOwner();
    assertNotRunning();
    const cleanMode = mode === 'folder' ? 'folder' : 'archive';
    const sub = safeSubdir(targetSubdir);

    let src = String(sourcePath || '').trim();
    if (!src) {
      if (typeof openDialog !== 'function') throw new Error('Seletor de arquivos indisponível.');
      const win = typeof getWin === 'function' ? getWin() : null;
      const opts = cleanMode === 'folder'
        ? { title: 'Escolha a pasta do mod', properties: ['openDirectory'] }
        : { title: 'Escolha o arquivo do mod (.zip, .7z, .rar)', properties: ['openFile'], filters: [{ name: 'Pacotes de Mod', extensions: ['zip', '7z', 'rar'] }] };
      const r = await openDialog(win || undefined, opts);
      if (!r || r.canceled || !Array.isArray(r.filePaths) || !r.filePaths[0]) return { ok: false, canceled: true };
      src = String(r.filePaths[0]);
    }

    const srcStat = await fsx.statOrNull(src);
    if (!srcStat) throw new Error('Origem do mod não encontrada.');
    if (cleanMode === 'archive' && (!srcStat.isFile() || !ARCHIVE_RE.test(src))) {
      throw new Error('Selecione um arquivo .zip, .7z ou .rar válido.');
    }
    if (cleanMode === 'folder' && !srcStat.isDirectory()) {
      throw new Error('Selecione uma pasta válida para o mod.');
    }

    return withGameLock(id, async () => {
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      const modId = `mod-${now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const modDir = path.resolve(p.modsDir, modId);
      const tmpDir = path.resolve(p.modsDir, `.tmp-${modId}`);
      if (!isInside(modDir, p.modsDir) || !isInside(tmpDir, p.modsDir)) {
        throw new Error('Pasta do mod fora do staging.');
      }

      await fsp.mkdir(tmpDir, { recursive: true });
      try {
        let rawRoot = tmpDir;
        if (cleanMode === 'archive') {
          if (/\.zip$/i.test(src) && typeof extractZip === 'function') {
            await extractZip(src, tmpDir, null, { maxBytes: MAX_MOD_BYTES, maxEntries: MAX_MOD_FILES });
          } else {
            await extractArchiveWithTar(src, tmpDir);
          }
        } else {
          rawRoot = src;
        }

        const rawFiles = await collectFiles(rawRoot);
        if (!rawFiles.length) throw new Error('Nenhum arquivo encontrado dentro deste mod.');
        const wrapper = sub ? '' : detectWrapperPrefix(rawFiles);

        await fsp.mkdir(modDir, { recursive: true });
        const stagedFiles = [];
        await fsx.mapLimit(rawFiles, 6, async (rel, idx) => {
          const stripped = wrapper && rel.startsWith(wrapper) ? rel.slice(wrapper.length) : rel;
          const finalRel = sub ? `${sub}/${stripped}` : stripped;
          const srcFile = path.resolve(rawRoot, rel);
          const destFile = path.resolve(modDir, finalRel);
          if (!isInside(srcFile, rawRoot) || !isInside(destFile, modDir)) {
            throw new Error(`Caminho inválido no mod: ${rel}`);
          }
          await fsx.copyVerified(srcFile, destFile);
          stagedFiles[idx] = finalRel;
        });

        const baseName = String(name || '').trim()
          || path.basename(src, cleanMode === 'archive' ? path.extname(src) : '')
          || 'Mod';
        const maxOrder = state.mods.reduce((mx, m) => Math.max(mx, Number(m.order) || 0), 0);
        state.mods.push({
          id: modId,
          name: baseName.slice(0, 80),
          enabled: false,
          order: maxOrder + 1,
          addedAt: now(),
          files: stagedFiles
        });
        await fsx.writeJsonAtomic(p.stateFile, state, true);
        logf('mod adicionado:', id, modId, baseName, `(${stagedFiles.length} arquivos)`);
        return buildPublicState(id);
      } catch (err) {
        await fsp.rm(modDir, { recursive: true, force: true }).catch(e => logf('rollback modDir:', e.message));
        throw err;
      } finally {
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(e => logf('cleanup tmpDir:', e.message));
      }
    });
  }

  async function toggleMod({ gameId, modId, enabled } = {}) {
    const id = String(gameId || '').trim();
    const mid = String(modId || '').trim();
    if (!id || !mid) throw new Error('Parâmetros inválidos.');
    await assertOwner();
    assertNotRunning();

    return withGameLock(id, async () => {
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      const mod = state.mods.find(m => m.id === mid);
      if (!mod) throw new Error('Mod não encontrado.');
      const gameDir = await resolveValidGameDir(id, state);
      if (!gameDir) throw new Error('Pasta de instalação do jogo não encontrada. Selecione a pasta do jogo primeiro.');
      if (isAdopted(mod, state)) mod.adotado = true;
      mod.enabled = typeof enabled === 'boolean' ? enabled : !mod.enabled;
      await syncDeployment(id, gameDir, state, p);
      logf('mod alternado:', id, mid, mod.enabled ? 'ativo' : 'inativo');
      return buildPublicState(id);
    });
  }

  async function reorderMod({ gameId, modId, direction } = {}) {
    const id = String(gameId || '').trim();
    const mid = String(modId || '').trim();
    if (!id || !mid) throw new Error('Parâmetros inválidos.');
    await assertOwner();
    assertNotRunning();

    return withGameLock(id, async () => {
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      const sorted = state.mods.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
      const idx = sorted.findIndex(m => m.id === mid);
      if (idx < 0) throw new Error('Mod não encontrado.');
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= sorted.length) return buildPublicState(id);
      const tmp = sorted[idx];
      sorted[idx] = sorted[swapIdx];
      sorted[swapIdx] = tmp;
      sorted.forEach((m, i) => { m.order = i + 1; });
      state.mods = sorted;

      const anyActive = state.mods.some(m => m.enabled) || Object.keys(state.deployed).length > 0;
      if (anyActive) {
        const gameDir = await resolveValidGameDir(id, state);
        if (gameDir) await syncDeployment(id, gameDir, state, p);
        else await fsx.writeJsonAtomic(p.stateFile, state, true);
      } else {
        await fsx.writeJsonAtomic(p.stateFile, state, true);
      }
      return buildPublicState(id);
    });
  }

  async function removeMod({ gameId, modId } = {}) {
    const id = String(gameId || '').trim();
    const mid = String(modId || '').trim();
    if (!id || !mid) throw new Error('Parâmetros inválidos.');
    await assertOwner();
    assertNotRunning();

    return withGameLock(id, async () => {
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      const idx = state.mods.findIndex(m => m.id === mid);
      if (idx < 0) throw new Error('Mod não encontrado.');
      const mod = state.mods[idx];
      const modDir = path.resolve(p.modsDir, mid);
      if (isAdopted(mod, state)) mod.adotado = true; // a marca sobrevive ao desligar, que apaga o registro
      if (mod.enabled || Object.values(state.deployed).some(d => d && d.modId === mid)) {
        const gameDir = await resolveValidGameDir(id, state);
        if (!gameDir) throw new Error('Pasta do jogo indisponível para restaurar os arquivos do mod.');
        mod.enabled = false;
        await syncDeployment(id, gameDir, state, p);
      }
      // adotado: esta pode ser a única cópia do mod, então vai para a Lixeira. Se ela recusar, o mod fica na lista, desligado.
      if (mod.adotado && trashItem && isInside(modDir, p.modsDir) && await fsx.isDir(modDir)) await trashItem(modDir);
      state.mods.splice(idx, 1);
      await fsx.writeJsonAtomic(p.stateFile, state, true);
      if (isInside(modDir, p.modsDir)) {
        await fsp.rm(modDir, { recursive: true, force: true });
      }
      logf('mod removido:', id, mid);
      return buildPublicState(id);
    });
  }

  // --- Ganchos internos para mods-cloud.js e mods-import.js (nunca expostos por IPC) ---

  const operations = new Map(); // gameId -> tipo: um envio, download ou importação por vez em cada jogo
  async function runOperation(gameId, kind, fn) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    await assertOwner();
    assertNotRunning();
    if (operations.has(id)) throw new Error(t('Já existe uma operação de mods em andamento neste jogo.'));
    operations.set(id, kind);
    try {
      const p = await gamePaths(id);
      // sobras de uma operação que o app não terminou (fechado no meio)
      for (const name of await fsp.readdir(p.modsDir).catch(() => [])) {
        if (name.startsWith('.tmp-op-')) await fsp.rm(path.join(p.modsDir, name), { recursive: true, force: true }).catch(e => logf('sobra temporária:', e.message));
      }
      return await fn(p);
    } finally {
      operations.delete(id);
    }
  }

  function newModId() {
    return `mod-${now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  }

  // Aplica um conjunto de mods de uma vez, sob a trava do jogo. build(mods) recebe a lista gravada e devolve
  // { mods, novas: [{ modId, dir }], saem: [modId] }: as pastas novas entram no staging, a pasta do jogo muda, o estado é
  // gravado e só então as pastas que saíram são apagadas. Qualquer falha volta ao que era.
  // `adotados`: mods que já estão no jogo, postos por outra ferramenta. Entram como ativos sem escrever nada na pasta do jogo e
  // sem backup, porque o arquivo de lá é o próprio mod: guardá-lo como original faria o mod voltar ao ser desativado.
  async function applyModSet(gameId, build) {
    const id = String(gameId || '').trim();
    await assertOwner();
    return withGameLock(id, async () => {
      assertNotRunning();
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      const { mods: nextMods, novas = [], saem = [], adotados = [] } = await build(state.mods.map(m => ({ ...m })));
      const moved = [];
      try {
        for (const { modId, dir } of novas) {
          const target = path.resolve(p.modsDir, modId);
          if (!isInside(target, p.modsDir) || !isInside(dir, p.modsDir)) throw new Error('Pasta do mod fora do staging.');
          await fsp.rename(dir, target);
          moved.push(target);
        }
        state.mods = nextMods;
        if (adotados.length) {
          for (const [rel, d] of Object.entries(state.deployed)) if (d && saem.includes(d.modId)) delete state.deployed[rel];
          const { winners } = computeDeploymentPlan(nextMods);
          for (const [rel, win] of winners) if (adotados.includes(win.modId)) state.deployed[rel] = { modId: win.modId, method: 'adopted' };
          await fsx.writeJsonAtomic(p.stateFile, state, true);
        } else if (nextMods.some(m => m.enabled) || Object.keys(state.deployed).length) {
          const gameDir = await resolveValidGameDir(id, state);
          if (!gameDir) throw new Error(t('Pasta de instalação do jogo não encontrada. Selecione a pasta do jogo primeiro.'));
          await syncDeployment(id, gameDir, state, p);
        } else {
          await fsx.writeJsonAtomic(p.stateFile, state, true);
        }
      } catch (err) {
        for (const dir of moved) await fsp.rm(dir, { recursive: true, force: true }).catch(e => logf('rollback de mods:', e.message));
        throw err;
      }
      for (const modId of saem) {
        const dir = path.resolve(p.modsDir, modId);
        if (isInside(dir, p.modsDir)) await fsp.rm(dir, { recursive: true, force: true }).catch(e => logf('limpeza de mod:', e.message));
      }
      return buildPublicState(id);
    });
  }

  // O jogo edita a config na pasta dele. Com hardlink o staging acompanha; com cópia, ou quando o jogo grava trocando o
  // arquivo, a edição só existe lá. Traz essas edições (só arquivo de config pequeno) para o staging.
  async function absorbEditedConfigs(gameId) {
    const id = String(gameId || '').trim();
    return withGameLock(id, async () => {
      const p = await gamePaths(id);
      const state = await readGameState(id, p);
      const gameDir = await resolveValidGameDir(id, state);
      if (!gameDir) return 0;
      const rels = Object.entries(state.deployed).filter(([rel, d]) => d && d.method !== 'pending' && CONFIG_FILE_RE.test(rel));
      let changed = 0;
      await fsx.mapLimit(rels, 6, async ([rel, d]) => {
        const src = path.resolve(p.modsDir, d.modId, rel);
        const dest = path.resolve(gameDir, rel);
        if (!isInside(src, path.resolve(p.modsDir, d.modId)) || !isInside(dest, gameDir)) return;
        const [a, b] = await Promise.all([src, dest].map(f => fsp.lstat(f, { bigint: true }).catch(() => null)));
        if (!a || !b || !b.isFile() || (a.ino === b.ino && a.dev === b.dev) || b.size > 4n * 1024n * 1024n) return;
        if (a.size === b.size && (await fsp.readFile(src)).equals(await fsp.readFile(dest))) return;
        await fsx.copyVerified(dest, src);
        changed += 1;
      });
      if (changed) logf('configs editadas pelo jogo trazidas ao staging:', id, changed);
      return changed;
    });
  }

  const internals = {
    assertOwner,
    runOperation,
    isGameRunning: () => !!isGameRunning(),
    currentOperation: gameId => operations.get(String(gameId || '').trim()) || '',
    applyModSet,
    absorbEditedConfigs,
    newModId,
    paths: gamePaths,
    readState: async gameId => readGameState(gameId, await gamePaths(gameId)),
    gameDir: async gameId => resolveValidGameDir(gameId, await readGameState(gameId, await gamePaths(gameId)))
  };

  return {
    internals,
    getConfig,
    setConfig,
    pickStagingDir,
    getState,
    setGameDir,
    pickGameDir,
    addMod,
    toggleMod,
    reorderMod,
    removeMod,
    replacesFiles: async gameId => Object.keys((await readGameState(gameId, await gamePaths(gameId))).backups).length > 0 // mod no lugar de arquivo original
  };
}

module.exports = {
  MAX_MOD_FILES,
  MAX_MOD_BYTES,
  createModsManager,
  gameFolderKey,
  detectWrapperPrefix,
  computeDeploymentPlan
};
