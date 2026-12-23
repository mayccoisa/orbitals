'use strict';
// [FORK] Atualizador e compilador em segundo plano para Recompilações.
// Baixa a nova release do GitHub (com allowlist de host e verificação SHA-256), extrai preservando saves,
// sincroniza o library.json do RecompLauncher (apenas quando o RecompLauncher estiver fechado, com backup)
// e, quando habilitado e o jogo tiver `prepare` no recomplauncher.json + `setup_inputs` válidos, inicia a
// compilação automaticamente em fila (1 por vez) reportando progresso real.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { promisify } = require('util');
const fsx = require('./util/fsx');

const execFileAsync = promisify(execFile);

const DOWNLOAD_URL_RE = /^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\/[^\s"<>]{1,1000}$/i;
const MAX_DOWNLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024 * 1024;
const USER_DIR = /^(saves?|savedata|save_data|savegames?|user|userdata|profiles?|config|settings|recompdata|mods?)$/i;
const USER_FILE = /\.(ini|cfg|sav|srm)$/i;

function isInsideDir(target, baseDir) {
  const b = path.resolve(baseDir);
  const t = path.resolve(target);
  const bl = b.toLowerCase();
  const tl = t.toLowerCase();
  return tl === bl || tl.startsWith(bl + path.sep);
}

// Normaliza o nome de um asset removendo números de versão para comparar padrão com o asset anterior
function assetPattern(name) {
  return String(name || '').toLowerCase().replace(/v?\d+(?:\.\d+){1,3}/g, '#').replace(/[^a-z0-9#]+/g, '-');
}

// Escolhe o melhor .zip Windows x64 de uma release do GitHub
function pickAsset(assets, prevAsset = '') {
  const list = (Array.isArray(assets) ? assets : []).filter(a => {
    if (!a || typeof a.name !== 'string' || !/\.zip$/i.test(a.name)) return false;
    if (a.url && !DOWNLOAD_URL_RE.test(a.url)) return false;
    return true;
  });
  if (!list.length) return null;

  const prevPat = prevAsset ? assetPattern(prevAsset) : '';
  const score = a => {
    const n = a.name.toLowerCase();
    let s = 0;
    if (prevPat && assetPattern(n) === prevPat) s += 100;
    if (/win(dows|64|32)?/.test(n)) s += 30;
    if (/x(86_)?64|amd64/.test(n)) s += 15;
    if (/portable/.test(n)) s += 5;
    if (/linux|macos|darwin|osx|appimage|arm64|aarch64|steamdeck/.test(n)) s -= 80;
    if (/debug|symbols|pdb|source|src/.test(n)) s -= 40;
    return s;
  };
  const ranked = list.slice().sort((a, b) => score(b) - score(a));
  return score(ranked[0]) >= 0 ? ranked[0] : null;
}

// Interpreta linhas "progress 0.128 Recompiling the game code" dos scripts de prepare do RecompLauncher
function parseProgressLine(line) {
  const m = /^\s*progress\s+([0-9]+(?:\.[0-9]+)?)\s*(.*)$/i.exec(String(line || ''));
  if (!m) return null;
  const raw = Number(m[1]);
  if (!Number.isFinite(raw)) return null;
  const pct = Math.max(0, Math.min(100, Math.round((raw <= 1 ? raw * 100 : raw))));
  return { pct, message: String(m[2] || '').trim().slice(0, 200) };
}

// Resolve o comando de compilação (`prepare`) declarado no recomplauncher.json usando os `setup_inputs` salvos
function resolvePrepareCommand(manifest, entry, installDir, existsSyncFn = fs.existsSync) {
  const prep = manifest && manifest.prepare && typeof manifest.prepare === 'object' ? manifest.prepare : null;
  if (!prep || !Array.isArray(prep.program) || !prep.program.length) {
    return { ok: false, reason: 'no_prepare' };
  }
  const baseDir = path.resolve(String(installDir || ''));
  if (!baseDir) return { ok: false, reason: 'no_dir' };

  // Escolhe o primeiro programa Windows existente dentro da pasta do jogo
  let program = '';
  for (const cand of prep.program) {
    const rel = String(cand || '').trim();
    if (!rel || !/\.(exe|bat|cmd)$/i.test(rel) || path.isAbsolute(rel)) continue;
    const full = path.resolve(baseDir, rel);
    if (!isInsideDir(full, baseDir)) continue;
    if (existsSyncFn(full)) { program = full; break; }
  }
  if (!program) return { ok: false, reason: 'no_program' };

  const inputs = (entry && entry.setupInputs && typeof entry.setupInputs === 'object') ? entry.setupInputs : {};
  const dataDir = path.join(baseDir, 'recompdata');
  const missing = [];

  const expand = token => {
    const raw = String(token || '');
    const out = raw.replace(/\{(install|data|game|input:([a-zA-Z0-9_-]+))\}/g, (_m, key, inputKey) => {
      if (key === 'install') return baseDir;
      if (key === 'data') return dataDir;
      const k = key === 'game' ? 'game' : inputKey;
      const val = inputs[k] ? String(inputs[k]).trim() : '';
      if (!val || !existsSyncFn(val)) {
        missing.push(k);
        return '';
      }
      return val;
    });
    return /^\{(install|data)\}/.test(raw) ? path.normalize(out) : out;
  };

  const rawArgs = Array.isArray(prep.args) ? prep.args : [];
  const args = [];
  for (const raw of rawArgs) {
    // Argumentos opcionais como --dlc={input:dlc1} só entram se o input existir quando for dlc*
    const optInput = /^--dlc\w*=\{input:([a-zA-Z0-9_-]+)\}$/i.exec(String(raw || ''));
    if (optInput && !inputs[optInput[1]]) continue;
    args.push(expand(raw));
  }

  if (missing.length) {
    return { ok: false, reason: 'missing_input', missing: [...new Set(missing)] };
  }

  // Opções salvas em prepare_opts (ou default: true do manifesto)
  const opts = Array.isArray(prep.options) ? prep.options : [];
  const savedOpts = (entry && entry.prepareOpts && typeof entry.prepareOpts === 'object') ? entry.prepareOpts : null;
  for (const opt of opts) {
    if (!opt || !opt.id || !Array.isArray(opt.args)) continue;
    const enabled = savedOpts && Object.prototype.hasOwnProperty.call(savedOpts, opt.id)
      ? !!savedOpts[opt.id]
      : !!opt.default;
    if (enabled) {
      for (const a of opt.args) args.push(expand(a));
    }
  }

  const doneFiles = (Array.isArray(prep.done) ? prep.done : []).map(d =>
    String(d || '').replace(/\{install\}/g, baseDir).replace(/\{data\}/g, dataDir)
  ).filter(Boolean);

  return {
    ok: true,
    program,
    args,
    isBat: /\.(bat|cmd)$/i.test(program),
    cwd: baseDir,
    timeoutSec: Math.max(60, Math.min(7200, Number(prep.timeout) || 3600)),
    doneFiles
  };
}

async function defaultIsLauncherRunning() {
  if (process.platform !== 'win32') return false;
  try {
    const { stdout } = await execFileAsync('tasklist', ['/FI', 'IMAGENAME eq recomplauncher.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 });
    return /recomplauncher\.exe/i.test(String(stdout || ''));
  } catch (e) {
    // sem saber se ele está aberto, não dá para gravar o library.json com segurança
    throw new Error('Não deu para conferir se o RecompLauncher está fechado: ' + e.message);
  }
}

async function downloadFile(fetchFn, url, destTmp, { onProgress, signal } = {}) {
  if (!DOWNLOAD_URL_RE.test(String(url || ''))) throw new Error('URL de download não autorizada.');
  const res = await fetchFn(url, { headers: { 'User-Agent': 'Orbitals' }, signal });
  if (!res || !res.ok) throw new Error(`Falha ao baixar release (HTTP ${res ? res.status : '?'})`);
  if (res.url && !DOWNLOAD_URL_RE.test(res.url)) throw new Error('Redirecionamento fora do domínio permitido.');

  const total = Number(res.headers && res.headers.get && res.headers.get('content-length')) || 0;
  if (total > MAX_DOWNLOAD_BYTES) throw new Error('Arquivo da release grande demais.');

  await fsp.mkdir(path.dirname(destTmp), { recursive: true });
  const hash = crypto.createHash('sha256');
  let received = 0;

  if (res.body && typeof res.body.getReader === 'function') {
    const ws = fs.createWriteStream(destTmp);
    const reader = res.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        received += buf.length;
        if (received > MAX_DOWNLOAD_BYTES) throw new Error('Arquivo da release excedeu o limite.');
        hash.update(buf);
        if (!ws.write(buf)) await new Promise(r => ws.once('drain', r));
        if (onProgress && total > 0) onProgress(Math.min(100, Math.round((received / total) * 100)));
      }
      await new Promise((resolve, reject) => { ws.on('error', reject); ws.end(resolve); });
    } catch (e) {
      ws.destroy();
      await fsp.unlink(destTmp).catch(() => {});
      throw e;
    }
  } else {
    const buf = Buffer.from(await res.arrayBuffer());
    received = buf.length;
    if (received > MAX_DOWNLOAD_BYTES) throw new Error('Arquivo da release excedeu o limite.');
    hash.update(buf);
    await fsp.writeFile(destTmp, buf);
    if (onProgress) onProgress(100);
  }
  return { bytes: received, sha256: hash.digest('hex') };
}

const relKey = rel => String(rel || '').replace(/\\/g, '/').replace(/^\.?\//, '').toLowerCase();

// Do jogador: pasta ou arquivo de save/configuração na raiz do jogo, ou o que o manifesto lista em `saves` (e tudo
// que estiver dentro). A mesma regra vale para sobrescrever e para limpar o que sobrou da versão antiga.
function isUserPath(rel, protectedRels = new Set()) {
  const k = relKey(rel);
  if (!k) return false;
  const parts = k.split('/');
  if (parts.length > 1 ? USER_DIR.test(parts[0]) : (USER_FILE.test(k) || USER_DIR.test(k))) return true;
  for (let i = parts.length; i > 0; i--) if (protectedRels.has(parts.slice(0, i).join('/'))) return true;
  return false;
}

// Troca de arquivos com volta: o que sai do jogo vai para `backupDir` (mesmo disco, só renomeia); se algo falhar no
// meio, `undo` devolve tudo e o jogo continua na versão que estava.
function createSwap(gameDir, backupDir) {
  const moved = [], created = [];
  const aside = async rel => {
    const bak = path.join(backupDir, rel);
    await fsp.mkdir(path.dirname(bak), { recursive: true });
    await fsp.rename(path.join(gameDir, rel), bak);
    moved.push(rel);
  };
  return {
    aside,
    async put(srcPath, rel) {
      const dst = path.join(gameDir, rel);
      if (await fsx.exists(dst)) await aside(rel);
      await fsp.mkdir(path.dirname(dst), { recursive: true });
      created.push(rel);
      await fsp.copyFile(srcPath, dst);
    },
    async undo() {
      const failed = [];
      for (const rel of created.splice(0).reverse()) await fsp.rm(path.join(gameDir, rel), { force: true }).catch(e => failed.push(`${rel}: ${e.message}`));
      for (const rel of moved.splice(0).reverse()) await fsp.rename(path.join(backupDir, rel), path.join(gameDir, rel)).catch(e => failed.push(`${rel}: ${e.message}`));
      return failed;
    }
  };
}

// Aplica os arquivos extraídos sobre a pasta do jogo, sem tocar no que é do jogador. Devolve todos os arquivos do
// pacote que são do jogo (o que é do jogador fica fora da lista).
async function overlayExtracted(srcDir, dstDir, protectedRels, swap) {
  const installed = [];
  const walk = async (cur, prefix) => {
    for (const e of await fsp.readdir(cur, { withFileTypes: true })) {
      const rel = prefix ? path.join(prefix, e.name) : e.name;
      if (e.isDirectory()) { await walk(path.join(cur, e.name), rel); continue; }
      if (!e.isFile()) continue;
      const mine = isUserPath(rel, protectedRels);
      if (mine && await fsx.exists(path.join(dstDir, rel))) continue;
      await swap.put(path.join(cur, e.name), rel);
      if (!mine) installed.push(rel.split(path.sep).join('/'));
    }
  };
  await walk(srcDir, '');
  return installed;
}

// Linha para o cmd.exe rodar um .bat: cada parte entre aspas e o /s tirando só o par de fora, para pasta com espaço,
// parêntese ou & funcionar (igual a main/launcher.js).
function batArgs(program, args) {
  const q = s => '"' + String(s).replace(/"/g, '') + '"';
  return ['/d', '/s', '/c', '"' + [program, ...args].map(q).join(' ') + '"'];
}

// Atualiza o library.json do RecompLauncher de forma atômica, criando backup antes
async function updateLibraryJson(libraryFile, gameKey, patch, now = Date.now) {
  if (!libraryFile || !gameKey) return false;
  const raw = (await fsp.readFile(libraryFile, 'utf8')).replace(/^\uFEFF/, '');
  const lib = JSON.parse(raw);
  if (!lib || !lib.installed || !lib.installed[gameKey]) return false;

  const entry = lib.installed[gameKey];
  if (patch.tag && entry.tag && entry.tag !== patch.tag) entry.prev_tag = entry.tag;
  if (patch.tag) entry.tag = patch.tag;
  if (patch.version) entry.version = patch.version;
  if (patch.asset) entry.asset = patch.asset;
  if (patch.sha256) entry.sha256 = patch.sha256;
  if (patch.files) entry.files = patch.files;
  if (patch.setUp) entry.set_up = patch.setUp;
  entry.updated_at = Math.floor(now() / 1000);

  // Backup único mais recente antes de gravar
  const bakFile = `${libraryFile}.orbitals.bak`;
  await fsp.writeFile(bakFile, raw, 'utf8');
  await fsx.writeJsonAtomic(libraryFile, lib);
  return true;
}

async function installedFiles(libraryFile, gameKey) {
  const lib = JSON.parse((await fsp.readFile(libraryFile, 'utf8')).replace(/^\uFEFF/, ''));
  const entry = lib && lib.installed && lib.installed[gameKey];
  return entry && Array.isArray(entry.files) ? entry.files.map(String) : [];
}

function createRecompUpdater({
  recomp = null,
  recompManual = null,
  dataDir = '',
  fetchFn = null,
  extract = null,
  isGameRunning = () => false,
  isLauncherRunning = defaultIsLauncherRunning,
  spawnFn = spawn,
  onProgress = () => {},
  onDone = () => {},
  log = () => {},
  now = Date.now
} = {}) {
  const cfgFile = dataDir ? path.join(dataDir, 'recomp-updater-config.json') : '';
  const dlDir = dataDir ? path.join(dataDir, 'recomp-downloads') : '';
  let cfg = null;
  let running = false;
  let cancelFlag = false;
  let activeChild = null;
  let activeAbort = null;
  let status = {
    running: false,
    phase: 'idle', // idle | downloading | extracting | compiling | done | error
    current: null,
    queueIndex: 0,
    queueTotal: 0,
    pct: 0,
    message: '',
    results: []
  };

  async function loadConfig() {
    if (cfg) return cfg;
    const raw = cfgFile ? await fsx.readJson(cfgFile, null) : null;
    cfg = {
      autoCompileAfterUpdate: raw && typeof raw.autoCompileAfterUpdate === 'boolean' ? raw.autoCompileAfterUpdate : true
    };
    return cfg;
  }

  async function saveConfig() {
    if (!cfgFile || !cfg) return;
    await fsx.writeJsonAtomic(cfgFile, cfg, true);
  }

  function emit(patch) {
    status = { ...status, ...patch };
    try { onProgress({ ...status }); } catch (e) { log('[fork:recomp-updater] onProgress:', e.message); }
  }

  // o .bat abre outros programas: fechar só o cmd.exe deixaria a compilação rodando sozinha
  function killTree(child) {
    if (!child) return;
    if (process.platform === 'win32' && child.pid) {
      execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, e => { if (e) log('[fork:recomp-updater] taskkill:', e.message); });
      return;
    }
    try { child.kill(); } catch (e) { log('[fork:recomp-updater] kill:', e.message); }
  }

  async function runCompile(cmd, game) {
    return new Promise((resolve, reject) => {
      const bin = cmd.isBat ? (process.env.ComSpec || 'cmd.exe') : cmd.program;
      const argv = cmd.isBat ? batArgs(cmd.program, cmd.args) : cmd.args;
      const child = spawnFn(bin, argv, {
        cwd: cmd.cwd,
        windowsHide: true,
        shell: false,
        windowsVerbatimArguments: cmd.isBat,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      activeChild = child;

      let settled = false;
      let tail = '';
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        activeChild = null;
        killTree(child);
        reject(new Error('Compilação excedeu o tempo limite.'));
      }, cmd.timeoutSec * 1000);

      const handleChunk = chunk => {
        const txt = String(chunk || '');
        tail = (tail + txt).slice(-2000);
        for (const line of txt.split(/\r?\n/)) {
          const prog = parseProgressLine(line);
          if (prog) {
            emit({ phase: 'compiling', current: { id: game.id, title: game.title }, pct: prog.pct, message: prog.message || 'Compilando…' });
          }
        }
      };
      if (child.stdout) child.stdout.on('data', handleChunk);
      if (child.stderr) child.stderr.on('data', handleChunk);
      child.on('error', err => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeChild = null;
        reject(err);
      });
      child.on('close', code => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeChild = null;
        if (cancelFlag) reject(new Error('Compilação cancelada.'));
        else if (code === 0) resolve({ ok: true });
        else reject(new Error(`Compilação terminou com código ${code}.`));
      });
    });
  }

  async function updateSingleLauncherGame(game, { compile }) {
    if (!recomp) throw new Error('RecompLauncher indisponível.');
    if (!fetchFn) throw new Error('Download indisponível.');
    if (!extract) throw new Error('Extração indisponível.');
    if (game.mode === 'own') throw new Error('Este jogo usa instalador próprio; atualize pelo RecompLauncher.');
    if (await isLauncherRunning()) throw new Error('Feche o RecompLauncher antes de atualizar pelo Orbitals.');

    const releases = typeof recomp.releasesFor === 'function' ? recomp.releasesFor(game.id) : [];
    const targetRel = releases.find(r => r.tag === game.latest) || releases[0];
    if (!targetRel) throw new Error('Release não encontrada no cache.');

    const asset = pickAsset(targetRel.assets, game.asset);
    if (!asset || !asset.url) throw new Error('Nenhum pacote Windows (.zip) encontrado na release.');

    const slug = game.id.replace(/[^a-z0-9_-]/gi, '').slice(0, 60) || 'recomp';
    const zipTmp = path.join(dlDir || path.dirname(game.dir), `${slug}-${now()}.zip.tmp`);
    const workDir = `${game.dir}.atualizando-${now()}`;
    const backupDir = `${game.dir}.antes-${now()}`;
    let swap = null;
    let keepBackup = false;
    activeAbort = new AbortController();

    try {
      emit({ phase: 'downloading', current: { id: game.id, title: game.title }, pct: 0, message: `Baixando ${asset.name}…` });
      const dl = await downloadFile(fetchFn, asset.url, zipTmp, {
        signal: activeAbort.signal,
        onProgress: pct => emit({ phase: 'downloading', current: { id: game.id, title: game.title }, pct, message: `Baixando ${asset.name} (${pct}%)` })
      });
      activeAbort = null;

      // Verifica SHA-256 quando a release traz digest
      if (asset.digest && /^sha256:([a-f0-9]{64})$/i.test(asset.digest)) {
        const expected = asset.digest.slice(7).toLowerCase();
        if (dl.sha256.toLowerCase() !== expected) {
          throw new Error('Falha na verificação SHA-256 do pacote baixado.');
        }
      }

      if (cancelFlag) throw new Error('Atualização cancelada.');
      if (typeof fsp.statfs === 'function') {
        const disk = await fsp.statfs(path.dirname(game.dir));
        if (disk.bavail * disk.bsize < dl.bytes * 3) throw new Error('Pouco espaço livre no disco para extrair a versão nova.');
      }

      emit({ phase: 'extracting', current: { id: game.id, title: game.title }, pct: 0, message: 'Extraindo atualização…' });
      const res = await extract(zipTmp, workDir, null, { maxBytes: MAX_UNPACKED_BYTES, maxEntries: 60000 });
      const unpacked = res && res.root ? res.root : workDir;

      // Lê lista de saves protegidos do manifesto atual (se existir)
      const protectedRels = new Set();
      try {
        const curMan = JSON.parse(await fsp.readFile(path.join(game.dir, 'recomplauncher.json'), 'utf8'));
        for (const s of (Array.isArray(curMan.saves) ? curMan.saves : [])) {
          const clean = relKey(String(s || '').replace(/^\{install\}[\\/]/i, '')).replace(/\/+$/, '');
          if (clean) protectedRels.add(clean);
        }
      } catch (e) {
        // sem manifesto é normal; manifesto que não dá para ler não pode virar "nenhum save para proteger"
        if (e.code !== 'ENOENT') throw new Error('Não deu para ler o recomplauncher.json do jogo; nada foi trocado.');
      }
      if (cancelFlag) throw new Error('Atualização cancelada.');
      // o download demora: o jogo ou o RecompLauncher podem ter aberto nesse meio tempo
      if (isGameRunning()) throw new Error('Feche o jogo antes de atualizar.');
      if (await isLauncherRunning()) throw new Error('Feche o RecompLauncher antes de atualizar pelo Orbitals.');

      const newVersion = String(game.latest || '').replace(/^v/i, '') || game.latest;
      swap = createSwap(game.dir, backupDir);
      const newFiles = await overlayExtracted(unpacked, game.dir, protectedRels, swap);

      // O que era da versão anterior e não veio na nova sai junto, menos o que é do jogador
      const newSet = new Set(newFiles.map(relKey));
      for (const oldRel of await installedFiles(recomp.file, game.key)) {
        const key = relKey(oldRel);
        if (!key || newSet.has(key) || isUserPath(key, protectedRels)) continue;
        const full = path.resolve(game.dir, oldRel);
        if (!isInsideDir(full, game.dir) || !(await fsx.isFile(full))) continue;
        await swap.aside(path.relative(game.dir, full));
      }

      if (!(await updateLibraryJson(recomp.file, game.key, {
        tag: game.latest,
        version: newVersion,
        asset: asset.name,
        sha256: dl.sha256,
        files: newFiles
      }, now))) throw new Error('O jogo não está mais na biblioteca do RecompLauncher; nada foi trocado.');
      swap = null; // gravado: daqui para a frente a versão nova é a que vale

      let compiled = false;
      let skippedCompile = '';
      if (compile) {
        let manifest = null;
        try { manifest = JSON.parse(await fsp.readFile(path.join(game.dir, 'recomplauncher.json'), 'utf8')); }
        catch { /* sem manifesto */ }
        const cmd = resolvePrepareCommand(manifest, game, game.dir);
        if (cmd.ok) {
          emit({ phase: 'compiling', current: { id: game.id, title: game.title }, pct: 0, message: 'Iniciando compilação…' });
          // a atualização já valeu: compilação que falha vira aviso, não "não atualizou"
          try {
            await runCompile(cmd, game);
            if (await isLauncherRunning()) throw new Error('O RecompLauncher abriu durante a compilação; confira o jogo por lá.');
            await updateLibraryJson(recomp.file, game.key, { setUp: game.latest }, now);
            compiled = true;
          } catch (e) {
            log('[fork:recomp-updater] compilação de', game.title, ':', e.message);
            skippedCompile = e.message;
          }
        } else if (cmd.reason === 'missing_input') {
          skippedCompile = 'Arquivo do jogo original (dump/ROM) não encontrado para compilar automaticamente.';
        }
      }

      await recomp.refresh({ force: true });
      return { id: game.id, title: game.title, ok: true, version: game.latest, compiled, skippedCompile };
    } catch (e) {
      if (swap) {
        const failed = await swap.undo();
        if (failed.length) {
          keepBackup = true;
          log('[fork:recomp-updater] não voltou tudo de', game.title, '; cópia em', backupDir, ':', failed.slice(0, 5).join(' | '));
          throw new Error(`${e.message} Parte dos arquivos antigos ficou guardada em ${backupDir}.`);
        }
      }
      throw e;
    } finally {
      activeAbort = null;
      const clean = (p, dir) => fsp.rm(p, { recursive: dir, force: true }).catch(err => log('[fork:recomp-updater] temporário não removido:', p, err.message));
      await clean(zipTmp, false);
      await clean(workDir, true);
      if (!keepBackup) await clean(backupDir, true);
    }
  }

  async function updateOne(id, opts = {}) {
    await loadConfig();
    if (running) throw new Error('Já há uma atualização de recompilação em andamento.');
    if (isGameRunning()) throw new Error('Feche o jogo antes de atualizar.');
    const compile = typeof opts.compile === 'boolean' ? opts.compile : cfg.autoCompileAfterUpdate;

    const isManual = String(id || '').startsWith('rm-');
    if (isManual) {
      if (!recompManual) throw new Error('Pastas manuais indisponíveis.');
      running = true; cancelFlag = false;
      try {
        emit({ running: true, phase: 'extracting', queueIndex: 1, queueTotal: 1, pct: 0, message: 'Extraindo versão nova…', results: [] });
        const r = await recompManual.apply(id);
        const res = { id, title: r.title, ok: true, version: r.version, compiled: false };
        emit({ running: false, phase: 'done', pct: 100, message: 'Concluído', results: [res] });
        return res;
      } catch (e) {
        emit({ running: false, phase: 'error', message: e.message });
        throw e;
      } finally { running = false; }
    }

    running = true; cancelFlag = false; // antes de reler a biblioteca: um segundo pedido nessa espera rodaria junto
    try {
      // o RecompLauncher atualiza sozinho: lê a biblioteca dele agora, senão a tela oferece uma versão que já está instalada
      if (recomp) await recomp.refresh({ force: true });
      const game = recomp ? recomp.info(id) : null;
      if (!game) throw new Error('Este jogo não está mais na biblioteca do RecompLauncher.');
      if (!game.update) return { id: game.id, title: game.title, ok: true, version: game.version || game.tag, alreadyLatest: true };
      if (game.mode === 'own') { // instalador próprio: só o RecompLauncher sabe atualizar
        const r = await recomp.openLauncher();
        if (!r || !r.ok) throw new Error('Este jogo só atualiza pelo RecompLauncher, e ele não abriu.');
        return { id: game.id, title: game.title, ok: true, launcher: true };
      }
      return await updateFromLauncher(game, compile);
    } finally { running = false; }
  }

  async function updateFromLauncher(game, compile) {
    try {
      emit({ running: true, phase: 'downloading', current: { id: game.id, title: game.title }, queueIndex: 1, queueTotal: 1, pct: 0, message: 'Preparando…', results: [] });
      const res = await updateSingleLauncherGame(game, { compile });
      emit({ running: false, phase: 'done', pct: 100, message: 'Concluído', results: [res] });
      try { onDone({ results: [res], updated: 1, compiled: res.compiled ? 1 : 0, failed: 0 }); } catch (e) { log('[fork:recomp-updater] onDone:', e.message); }
      return res;
    } catch (e) {
      emit({ running: false, phase: 'error', message: e.message });
      throw e;
    }
  }

  async function updateAll(opts = {}) {
    await loadConfig();
    if (running) throw new Error('Já há uma atualização de recompilação em andamento.');
    if (isGameRunning()) throw new Error('Feche o jogo antes de atualizar as recompilações.');
    const compile = typeof opts.compile === 'boolean' ? opts.compile : cfg.autoCompileAfterUpdate;

    const rlGames = recomp ? recomp.entries().filter(g => g.update && g.mode !== 'own') : [];
    const manGames = recompManual ? recompManual.entries(rlGames).filter(g => g.update) : [];
    const queue = [
      ...rlGames.map(g => ({ kind: 'launcher', game: g })),
      ...manGames.map(g => ({ kind: 'manual', game: g }))
    ];
    if (!queue.length) return { ok: true, updated: 0, compiled: 0, failed: 0, results: [] };

    running = true; cancelFlag = false;
    const results = [];
    try {
      for (let i = 0; i < queue.length; i++) {
        if (cancelFlag || isGameRunning()) break;
        const item = queue[i];
        emit({ running: true, queueIndex: i + 1, queueTotal: queue.length, current: { id: item.game.id, title: item.game.title }, pct: 0, results: results.slice() });
        try {
          if (item.kind === 'manual') {
            emit({ phase: 'extracting', message: `Extraindo ${item.game.title}…` });
            const r = await recompManual.apply(item.game.id);
            results.push({ id: item.game.id, title: r.title, ok: true, version: r.version, compiled: false });
          } else {
            const r = await updateSingleLauncherGame(item.game, { compile });
            results.push(r);
          }
        } catch (e) {
          log('[fork:recomp-updater] falha em', item.game.title, ':', e.message);
          results.push({ id: item.game.id, title: item.game.title, ok: false, error: e.message });
        }
      }
      const updated = results.filter(r => r.ok).length;
      const compiled = results.filter(r => r.ok && r.compiled).length;
      const failed = results.filter(r => !r.ok).length;
      const summary = { ok: failed === 0, updated, compiled, failed, canceled: cancelFlag, results };
      emit({ running: false, phase: 'done', pct: 100, message: `${updated} atualizada(s)`, results });
      try { onDone(summary); } catch (e) { log('[fork:recomp-updater] onDone:', e.message); }
      return summary;
    } finally {
      running = false;
      activeChild = null;
      activeAbort = null;
    }
  }

  function cancel() {
    cancelFlag = true;
    if (activeAbort) activeAbort.abort();
    killTree(activeChild);
    return { ok: true };
  }

  return {
    updateOne,
    updateAll,
    cancel,
    getStatus: () => ({ ...status }),
    getConfig: async () => ({ ...(await loadConfig()) }),
    setConfig: async (patch = {}) => {
      await loadConfig();
      if (typeof patch.autoCompileAfterUpdate === 'boolean') cfg.autoCompileAfterUpdate = patch.autoCompileAfterUpdate;
      await saveConfig();
      return { ...cfg };
    }
  };
}

module.exports = {
  createRecompUpdater,
  pickAsset,
  parseProgressLine,
  resolvePrepareCommand,
  isUserPath,
  batArgs,
  updateLibraryJson,
  DOWNLOAD_URL_RE
};
