'use strict';
// [FORK] Atualizador e compilador em segundo plano para Recompilações.
// Baixa a nova release do GitHub (com allowlist de host e verificação SHA-256), extrai preservando saves,
// registra a versão nova (recomp-own.js: no library.json do RecompLauncher, ou à parte enquanto ele está aberto) e, no
// jogo marcado para isso, roda a compilação da receita em fila (1 por vez), sem janela e em prioridade baixa.
// Nada aqui abre o RecompLauncher (docs/RECOMP-SEM-LAUNCHER-PLAN.md).

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { promisify } = require('util');
const { pipeline } = require('stream/promises');
const { t } = require('./i18n');
const fsx = require('./util/fsx');
const { createRecompOwn, libraryEntry } = require('./recomp-own');
const { readManifest, readOutside, resolvePrepareCommand, isInsideDir } = require('./recomp-recipe');

const bare = v => String(v || '').replace(/^v/i, '');

// os programas abertos no Windows, pelo caminho: quem está rodando de dentro da pasta de um jogo
async function windowsProcessPaths() {
  if (process.platform !== 'win32') return [];
  const { stdout } = await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Process | ForEach-Object { $_.Path }'], { windowsHide: true, timeout: 15000, maxBuffer: 4 * 1024 * 1024 });
  return String(stdout || '').split(/\r?\n/).filter(Boolean);
}

const DOWNLOAD_URL_RE = /^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\/[^\s"<>]{1,1000}$/i;
const MAX_DOWNLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024 * 1024;
const USER_DIR = /^(saves?|savedata|save_data|savegames?|user|userdata|profiles?|config|settings|recompdata|mods?)$/i;
const USER_FILE = /\.(ini|cfg|sav|srm)$/i;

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

async function downloadFile(fetchFn, url, destTmp, { onProgress, signal } = {}) {
  if (!DOWNLOAD_URL_RE.test(String(url || ''))) throw new Error(t('URL de download não autorizada.'));
  const res = await fetchFn(url, { headers: { 'User-Agent': 'Orbitals' }, signal });
  if (!res || !res.ok) throw new Error(t('Falha ao baixar a versão nova (HTTP {n}).', { n: res ? res.status : '?' }));
  if (res.url && !DOWNLOAD_URL_RE.test(res.url)) throw new Error(t('Redirecionamento fora do domínio permitido.'));

  const total = Number(res.headers && res.headers.get && res.headers.get('content-length')) || 0;
  if (total > MAX_DOWNLOAD_BYTES) throw new Error(t('Arquivo da release grande demais.'));

  await fsp.mkdir(path.dirname(destTmp), { recursive: true });
  const hash = crypto.createHash('sha256');
  let received = 0, told = -1, toldAt = 0;
  // uma notícia por ponto percentual ou por segundo: cada pedaço viraria uma mensagem para a tela
  const tell = () => {
    const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0, at = Date.now();
    if (!onProgress || (pct === told && at - toldAt < 1000)) return;
    told = pct; toldAt = at;
    onProgress(pct, { done: received, total });
  };

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = async function* () {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        const buf = Buffer.from(value);
        received += buf.length;
        if (received > MAX_DOWNLOAD_BYTES) throw new Error(t('Arquivo da release excedeu o limite.'));
        hash.update(buf);
        tell();
        yield buf;
      }
    };
    try {
      await pipeline(chunks, fs.createWriteStream(destTmp)); // disco cheio no meio vira erro daqui, nunca espera sem fim
    } catch (e) {
      await fsp.unlink(destTmp).catch(() => {});
      throw e;
    }
  } else {
    const buf = Buffer.from(await res.arrayBuffer());
    received = buf.length;
    if (received > MAX_DOWNLOAD_BYTES) throw new Error(t('Arquivo da release excedeu o limite.'));
    hash.update(buf);
    await fsp.writeFile(destTmp, buf);
    if (onProgress) onProgress(100, { done: received, total: received });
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

function createRecompUpdater({
  recomp = null,
  recompManual = null,
  quiver = null,
  dataDir = '',
  fetchFn = null,
  extract = null,
  isGameRunning = () => false,
  isLauncherRunning = undefined,
  spawnFn = spawn,
  processPaths = async () => [],
  onProgress = () => {},
  onDone = () => {},
  log = () => {},
  now = Date.now,
  holdMs = 4000 // de quanto em quanto tempo a fila parada confere se o jogo fechou
} = {}) {
  const own = (recomp && recomp.own) || createRecompOwn({ dataDir, log, isLauncherRunning, now });
  const dlDir = dataDir ? path.join(dataDir, 'recomp-downloads') : '';
  let running = false;
  let working = ''; // o jogo cujos arquivos estão sendo mexidos agora: ele não abre enquanto isso
  let cancelFlag = false;
  const waiting = []; // a fila (docs/DOWNLOADS-RECOMPS-PLAN.md): o que ainda não começou
  let active = null;
  let holdTimer = null;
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
    results: [],
    bytesDone: 0,
    bytesTotal: 0,
    bytesPerSec: 0,
    waiting: [], // [{ id, title }] na ordem em que vão rodar
    held: false, // esperando o jogo aberto fechar
    finished: [] // desde que o app abriu: [{ id, title, ok, version, compiled, note, error }]
  };

  function emit(patch) {
    if (patch.phase && patch.phase !== 'downloading') patch = { bytesDone: 0, bytesTotal: 0, bytesPerSec: 0, ...patch };
    status = { ...status, ...patch, waiting: waiting.map(x => ({ id: x.id, title: x.title })) };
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
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, ...cmd.env, RECOMPLAUNCHER: '1' }
      });
      activeChild = child;
      if (child.pid) { // os programas que ele abrir herdam a prioridade
        try { os.setPriority(child.pid, os.constants.priority.PRIORITY_LOW); }
        catch (e) { log('[fork:recomp-updater] prioridade baixa não aplicada:', e.message); }
      }

      let settled = false;
      let pending = '', reason = '', wrong = '';
      const clean = line => line.trim().replace(/^wrong-input \S+ /, '').slice(0, 240);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        activeChild = null;
        killTree(child);
        reject(new Error(t('Compilação excedeu o tempo limite.')));
      }, cmd.timeoutSec * 1000);

      const handleChunk = chunk => {
        const lines = (pending + String(chunk || '')).split(/\r?\n/);
        pending = lines.pop().slice(-2000);
        for (const line of lines) {
          const prog = parseProgressLine(line);
          // a última linha que não é progresso é o motivo, quando dá errado (esquema do recomplauncher.json)
          if (!prog && line.trim()) reason = clean(line);
          const bad = /^\s*wrong-input (\S+)/.exec(line);
          if (bad) wrong = bad[1];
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
        if (pending.trim()) handleChunk('\n');
        if (cancelFlag) reject(new Error(t('Compilação cancelada.')));
        else if (code === 0) resolve({ ok: true });
        else reject(Object.assign(new Error(t('Compilação terminou com código {n}.', { n: code }) + (reason ? ` ${reason}` : '')), { wrongInput: wrong }));
      });
    });
  }

  // O jogo que abre de fora do pacote tem a versão do que foi construído: sem compilar, a atualização não aconteceu.
  async function updateSingleLauncherGame(game, { compile }) {
    if (!recomp) throw new Error(t('Biblioteca de recompilações indisponível.'));
    working = game.id;
    const res = { id: game.id, title: game.title, ok: true, version: game.latest, compiled: false, skippedCompile: '' };
    if (!game.outside || !game.outside.kind || game.pkgUpdate) await swapPackage(game);
    if (cancelFlag) throw new Error(t('Atualização cancelada.'));
    if (game.outside && !game.outside.kind) {
      res.skippedCompile = t('O jogo abre de outra pasta, e o Orbitals não sabe recompilar nela.');
    } else if (game.outside || compile) {
      try { res.compiled = await build(game, game.latest); }
      catch (e) {
        if (game.outside) throw e;
        // a troca já valeu: compilação que falha vira aviso, não "não atualizou"
        log('[fork:recomp-updater] compilação de', game.title, ':', e.message);
        res.skippedCompile = e.message;
      }
    }
    await recomp.refresh({ force: true });
    return res;
  }

  // Saves e configurações do jogo de fora do pacote, copiados antes de construir por cima. Devolve a pasta da cópia.
  const savesRoot = game => path.join(dataDir, 'recomp-saves', game.id.replace(/[^a-z0-9_-]/gi, '').slice(0, 60));
  async function backupOutside(game, manifest) {
    if (!dataDir) throw new Error(t('Sem onde guardar a cópia dos saves; nada foi recompilado.'));
    const { dest } = game.outside, dst = path.join(savesRoot(game), String(now())), tmp = `${dst}.tmp`;
    const listed = (Array.isArray(manifest.saves) ? manifest.saves : []).filter(s => typeof s === 'string').map(s => s.replace(/^\{install\}[\\/](game[\\/])?/i, ''));
    let copied = 0;
    try {
      await fsp.mkdir(tmp, { recursive: true });
      for (const n of new Set(['profile', 'dkb.ini', ...listed].map(x => path.normalize(x).replace(/[\\/]+$/, '')))) {
        const src = path.resolve(dest, n);
        if (!isInsideDir(src, dest) || src === path.resolve(dest) || !(await fsx.exists(src))) continue;
        await fsp.cp(src, path.join(tmp, path.relative(dest, src)), { recursive: true, force: true });
        copied++;
      }
      if (copied) await fsp.rename(tmp, dst); // só cópia inteira ganha o nome que conta
    } catch (e) {
      await fsp.rm(tmp, { recursive: true, force: true }).catch(e2 => log('[fork:recomp-updater] cópia pela metade não removida:', e2.message));
      throw new Error(t('Não deu para copiar os saves antes de recompilar; nada foi feito.') + ' ' + e.message);
    }
    if (copied) return dst;
    await fsp.rm(tmp, { recursive: true, force: true });
    if (game.played) throw new Error(t('Não achei os saves deste jogo na pasta dele para copiar antes; nada foi recompilado.'));
    return '';
  }
  // Só depois de uma compilação que deu certo: ficam as 3 últimas cópias e a de antes da primeira tentativa que falhou.
  async function pruneBackups(game, first) {
    const root = savesRoot(game), names = await fsp.readdir(root).catch(e => { if (e.code !== 'ENOENT') log('[fork:recomp-updater] cópias de saves:', e.message); return []; });
    const old = names.filter(n => /^\d+$/.test(n)).sort((a, b) => Number(a) - Number(b)).slice(0, -3).filter(n => n !== path.basename(first || ''));
    for (const n of old) await fsp.rm(path.join(root, n), { recursive: true, force: true }).catch(e => log('[fork:recomp-updater] cópia antiga não removida:', e.message));
  }

  // O jogo aberto por fora do Orbitals, ou o RecompLauncher compilando: dois programas na mesma pasta estragam o jogo.
  async function checkFree(game) {
    let list = [];
    try { list = await processPaths(); }
    catch (e) {
      log('[fork:recomp-updater] não deu para ver os programas abertos:', e.message);
      if (isGameRunning()) throw new Error(t('Não deu para ver se este jogo está aberto. Feche o jogo e tente de novo.'));
    }
    const dirs = [game.dir, game.outside && game.outside.dest].filter(Boolean);
    const p = list.find(x => dirs.some(d => isInsideDir(x, d)));
    if (p) throw new Error(t('Feche {programa} antes: ele está aberto na pasta deste jogo.', { programa: path.basename(p) }));
  }

  // O instalador do Donkey Kong só confere o espaço depois de desmarcar o jogo como pronto: a conta dele vem antes.
  async function checkOutsideSpace(game) {
    if (typeof fsp.statfs !== 'function') return;
    const romfs = await fsp.stat(path.join(game.outside.dest, 'romfs', 'romfs.bin')).then(s => s.size, () => 0);
    const disk = await fsp.statfs(game.outside.dest), GB = 1024 ** 3;
    const need = 2 * romfs + 13 * GB, free = disk.bavail * disk.bsize;
    if (free < need) throw new Error(t('Falta espaço no disco {disco} para recompilar: precisa de {n} GB livres e tem {tem} GB.', { disco: path.parse(game.outside.dest).root, n: Math.ceil(need / GB), tem: Math.floor(free / GB) }));
  }

  // Compila com a receita que está na pasta do pacote. Devolve false quando o jogo não tem o que compilar.
  async function build(game, tag) {
    let manifest = null;
    try { manifest = await readManifest(game.dir); }
    catch (e) { if (e.code !== 'ENOENT') throw new Error(t('Não deu para ler a receita de compilação do jogo.') + ' ' + e.message); }
    await own.load();
    const setupInputs = { ...game.setupInputs, ...own.inputsOf(game.key) };
    const found = new Set(); // conferido antes, sem travar a janela com disco dormindo ou de rede
    if (manifest) {
      const prog = manifest.prepare && Array.isArray(manifest.prepare.program) ? manifest.prepare.program.filter(x => typeof x === 'string').map(x => path.resolve(game.dir, x.trim())) : [];
      await Promise.all([...prog, ...Object.values(setupInputs).map(v => String(v || '').trim())].map(async p => { if (p && await fsx.exists(p)) found.add(p); }));
    }
    const cmd = resolvePrepareCommand(manifest, { ...game, setupInputs }, game.dir, p => found.has(p));
    if (!cmd.ok) {
      if (cmd.reason === 'missing_input') throw new Error(t('Falta o arquivo do jogo original para compilar. Escolha em Configurações, Recompilações.'));
      if (cmd.reason === 'unknown_token') throw new Error(t('A receita deste jogo usa algo que o Orbitals não conhece ({nome}).', { nome: cmd.unknown.join(', ') }));
      if (game.outside) throw new Error(t('O pacote deste jogo não traz o que é preciso para recompilar.'));
      return false;
    }
    // o cmd troca %NOME% até dentro de aspas: o arquivo certo viraria outro
    if (cmd.isBat && (cmd.args.join(' ').match(/%/g) || []).length > 1) throw new Error(t('O caminho do arquivo original tem o sinal %, que este compilador não aceita. Mude o nome da pasta ou do arquivo.'));
    await checkFree(game);
    let copy = '', first = '';
    if (game.outside) {
      await checkOutsideSpace(game);
      copy = await backupOutside(game, manifest);
      first = await own.startBuild(game, copy); // o instalador apaga o próprio registro no começo: o nosso conserta depois
    }
    if (cancelFlag) throw new Error(t('Compilação cancelada.'));
    emit({ phase: 'compiling', current: { id: game.id, title: game.title }, pct: 0, message: 'Iniciando compilação…' });
    try {
      await runCompile(cmd, game);
      if (game.outside) {
        const after = await readOutside(game.exe);
        if (!after.kind || bare(after.version) !== bare(tag)) throw new Error(t('O compilador terminou, mas o jogo continua na versão antiga.'));
      }
    } catch (e) {
      if (e.wrongInput) await own.askInput(game.key, e.wrongInput); // a tela volta a pedir esse arquivo
      if (first || copy) e.message += ' ' + t('Os saves de antes estão em {pasta}.', { pasta: first || copy });
      throw e;
    }
    await own.endBuild(game.key);
    if (game.outside) await pruneBackups(game, first);
    if (!game.outside && !(await own.record(recomp.file, { ...game, tag }, { setUp: tag }))) throw new Error(t('O jogo não está mais na biblioteca do RecompLauncher.'));
    return true;
  }

  async function swapPackage(game) {
    if (!fetchFn) throw new Error(t('Download indisponível.'));
    if (!extract) throw new Error(t('Extração indisponível.'));

    const releases = typeof recomp.releasesFor === 'function' ? recomp.releasesFor(game.id) : [];
    const targetRel = releases.find(r => r.tag === game.latest) || releases[0];
    if (!targetRel) throw new Error(t('Release não encontrada no cache.'));

    const asset = pickAsset(targetRel.assets, game.asset);
    if (!asset || !asset.url) throw new Error(t('A versão nova não veio em .zip para Windows, e o Orbitals só troca pacotes .zip.'));

    const slug = game.id.replace(/[^a-z0-9_-]/gi, '').slice(0, 60) || 'recomp';
    const zipTmp = path.join(dlDir || path.dirname(game.dir), `${slug}-${now()}.zip.tmp`);
    const workDir = `${game.dir}.atualizando-${now()}`;
    const backupDir = `${game.dir}.antes-${now()}`;
    let swap = null;
    let keepBackup = false;
    activeAbort = new AbortController();

    try {
      emit({ phase: 'downloading', current: { id: game.id, title: game.title }, pct: 0, message: `Baixando ${asset.name}…` });
      const t0 = now();
      const dl = await downloadFile(fetchFn, asset.url, zipTmp, {
        signal: activeAbort.signal,
        onProgress: (pct, b) => emit({ phase: 'downloading', current: { id: game.id, title: game.title }, pct, bytesDone: b.done, bytesTotal: b.total, bytesPerSec: now() - t0 > 500 ? Math.round(b.done / ((now() - t0) / 1000)) : 0, message: `Baixando ${asset.name} (${pct}%)` })
      });
      activeAbort = null;

      // Verifica SHA-256 quando a release traz digest
      if (asset.digest && /^sha256:([a-f0-9]{64})$/i.test(asset.digest)) {
        const expected = asset.digest.slice(7).toLowerCase();
        if (dl.sha256.toLowerCase() !== expected) {
          throw new Error(t('Falha na verificação SHA-256 do pacote baixado.'));
        }
      }

      if (cancelFlag) throw new Error(t('Atualização cancelada.'));
      if (typeof fsp.statfs === 'function') {
        const disk = await fsp.statfs(path.dirname(game.dir));
        if (disk.bavail * disk.bsize < dl.bytes * 3) throw new Error(t('Pouco espaço livre no disco para extrair a versão nova.'));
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
        if (e.code !== 'ENOENT') throw new Error(t('Não deu para ler o recomplauncher.json do jogo; nada foi trocado.'));
      }
      if (cancelFlag) throw new Error(t('Atualização cancelada.'));
      // o download demora: o jogo pode ter aberto, e o RecompLauncher pode ter mexido no mesmo jogo
      await checkFree(game);
      if (cancelFlag) throw new Error(t('Atualização cancelada.'));
      const inLib = await libraryEntry(recomp.file, game.key);
      if (!inLib) throw new Error(t('O jogo não está mais na biblioteca do RecompLauncher; nada foi trocado.'));
      if (game.tag && inLib.tag.trim().slice(0, 60) !== (game.libTag || game.tag)) throw new Error(t('O RecompLauncher acabou de mexer neste jogo; nada foi trocado. Tente de novo.'));
      const oldFiles = await own.files(game.key) || inLib.files;

      const newVersion = String(game.latest || '').replace(/^v/i, '') || game.latest;
      swap = createSwap(game.dir, backupDir);
      const newFiles = await overlayExtracted(unpacked, game.dir, protectedRels, swap);

      // O que era da versão anterior e não veio na nova sai junto, menos o que é do jogador
      const newSet = new Set(newFiles.map(relKey));
      for (const oldRel of oldFiles) {
        const key = relKey(oldRel);
        if (!key || newSet.has(key) || isUserPath(key, protectedRels)) continue;
        const full = path.resolve(game.dir, oldRel);
        if (!isInsideDir(full, game.dir) || !(await fsx.isFile(full))) continue;
        await swap.aside(path.relative(game.dir, full));
      }

      // programa que mudou de nome deixaria o jogo sem abrir
      if (game.exe && isInsideDir(game.exe, game.dir) && !(await fsx.isFile(game.exe))) throw new Error(t('A versão nova mudou o programa que abre o jogo; nada foi trocado.'));

      if (!(await own.record(recomp.file, game, {
        tag: game.latest,
        version: newVersion,
        asset: asset.name,
        sha256: dl.sha256,
        files: newFiles
      }))) throw new Error(t('O jogo não está mais na biblioteca do RecompLauncher; nada foi trocado.'));
      swap = null; // gravado: daqui para a frente a versão nova é a que vale
    } catch (e) {
      if (swap) {
        const failed = await swap.undo();
        if (failed.length) {
          keepBackup = true;
          log('[fork:recomp-updater] não voltou tudo de', game.title, '; cópia em', backupDir, ':', failed.slice(0, 5).join(' | '));
          throw Object.assign(new Error(`${e.message} ${t('Parte dos arquivos antigos ficou guardada em {pasta}.', { pasta: backupDir })}`), { broken: true });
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

  const wants = (game, opts) => (typeof opts.compile === 'boolean' ? opts.compile : !game.rebuild || game.rebuild.on);

  async function updateQuiverGame(game) {
    if (!fetchFn) throw new Error(t('Download indisponível.'));
    if (!extract) throw new Error(t('Extração indisponível.'));
    if (!quiver) throw new Error(t('Biblioteca de recompilações indisponível.'));

    let releases = typeof quiver.releasesFor === 'function' ? quiver.releasesFor(game.id) : [];
    if (!releases.length && typeof quiver.checkRemote === 'function') {
      await quiver.checkRemote({ max: 10 }).catch(() => {});
      releases = quiver.releasesFor(game.id);
    }
    const targetRel = releases.find(r => r.tag === game.latest) || releases[0];
    if (!targetRel) throw new Error(t('Release não encontrada no cache.'));

    const asset = pickAsset(targetRel.assets, game.asset);
    if (!asset || !asset.url) throw new Error(t('A versão nova não veio em .zip para Windows, e o Orbitals só troca pacotes .zip.'));

    const slug = game.id.replace(/[^a-z0-9_-]/gi, '').slice(0, 60) || 'quiver';
    const zipTmp = path.join(dlDir || path.dirname(game.dir), `${slug}-${now()}.zip.tmp`);
    const workDir = `${game.dir}.atualizando-${now()}`;
    const backupDir = `${game.dir}.antes-${now()}`;
    let swap = null;
    let keepBackup = false;
    activeAbort = new AbortController();

    try {
      emit({ phase: 'downloading', current: { id: game.id, title: game.title }, pct: 0, message: `Baixando ${asset.name}…` });
      const t0 = now();
      const dl = await downloadFile(fetchFn, asset.url, zipTmp, {
        signal: activeAbort.signal,
        onProgress: (pct, b) => emit({ phase: 'downloading', current: { id: game.id, title: game.title }, pct, bytesDone: b.done, bytesTotal: b.total, bytesPerSec: now() - t0 > 500 ? Math.round(b.done / ((now() - t0) / 1000)) : 0, message: `Baixando ${asset.name} (${pct}%)` })
      });
      activeAbort = null;

      if (asset.digest && /^sha256:([a-f0-9]{64})$/i.test(asset.digest)) {
        const expected = asset.digest.slice(7).toLowerCase();
        if (dl.sha256.toLowerCase() !== expected) throw new Error(t('Falha na verificação SHA-256 do pacote baixado.'));
      }
      if (cancelFlag) throw new Error(t('Atualização cancelada.'));
      if (typeof fsp.statfs === 'function') {
        const disk = await fsp.statfs(path.dirname(game.dir));
        if (disk.bavail * disk.bsize < dl.bytes * 3) throw new Error(t('Pouco espaço livre no disco para extrair a versão nova.'));
      }

      emit({ phase: 'extracting', current: { id: game.id, title: game.title }, pct: 0, message: 'Extraindo atualização…' });
      const res = await extract(zipTmp, workDir, null, { maxBytes: MAX_UNPACKED_BYTES, maxEntries: 60000 });
      const unpacked = res && res.root ? res.root : workDir;
      if (cancelFlag) throw new Error(t('Atualização cancelada.'));
      await checkFree(game);
      if (cancelFlag) throw new Error(t('Atualização cancelada.'));

      const protectedRels = new Set();
      const newVersion = String(targetRel.tag || game.latest || '').replace(/^v/i, '') || game.latest;
      swap = createSwap(game.dir, backupDir);
      await overlayExtracted(unpacked, game.dir, protectedRels, swap);

      if (game.exe && isInsideDir(game.exe, game.dir) && !(await fsx.isFile(game.exe))) {
        throw new Error(t('A versão nova mudou o programa que abre o jogo; nada foi trocado.'));
      }
      await quiver.recordUpdate(game, { tag: targetRel.tag || game.latest, version: newVersion, asset: asset.name, sha256: dl.sha256 });
      swap = null;
      await quiver.refresh({ force: true });
      return { id: game.id, title: game.title, ok: true, version: newVersion, compiled: false, skippedCompile: '' };
    } catch (e) {
      if (swap) {
        const failed = await swap.undo();
        if (failed.length) {
          keepBackup = true;
          throw Object.assign(new Error(`${e.message} ${t('Parte dos arquivos antigos ficou guardada em {pasta}.', { pasta: backupDir })}`), { broken: true });
        }
      }
      throw e;
    } finally {
      activeAbort = null;
      await fsp.rm(zipTmp, { force: true }).catch(() => {});
      await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
      if (!keepBackup) await fsp.rm(backupDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // ---------- a fila: um por vez, na ordem dos pedidos (docs/DOWNLOADS-RECOMPS-PLAN.md) ----------
  const isManual = id => id.startsWith('rm-');
  const isQuiver = id => id.startsWith('qv-');
  const titleOf = id => {
    const g = isManual(id)
      ? recompManual && recompManual.entries().find(x => x.id === id)
      : (isQuiver(id) ? quiver && quiver.info(id) : recomp && recomp.info(id));
    return (g && g.title) || '';
  };

  async function work(item) {
    if (isManual(item.id)) {
      if (!recompManual) throw new Error(t('Pastas manuais indisponíveis.'));
      emit({ phase: 'extracting', message: 'Extraindo versão nova…' });
      working = item.id;
      const r = await recompManual.apply(item.id);
      return { ...r, id: item.id, ok: true, compiled: false };
    }
    if (isQuiver(item.id)) {
      if (!quiver) throw new Error(t('Biblioteca de recompilações indisponível.'));
      await quiver.refresh({ force: true });
      if (cancelFlag) throw new Error(t('Atualização cancelada.'));
      const game = quiver.info(item.id);
      if (!game) throw new Error(t('Este jogo não está mais na biblioteca do Quiver Launcher.'));
      if (!game.update) return { id: game.id, title: game.title, ok: true, version: game.version || game.tag, alreadyLatest: true };
      return updateQuiverGame(game);
    }
    // o RecompLauncher atualiza sozinho: lê a biblioteca dele agora, senão a tela oferece uma versão que já está instalada
    if (recomp) await recomp.refresh({ force: true });
    if (cancelFlag) throw new Error(t('Atualização cancelada.'));
    const game = recomp ? recomp.info(item.id) : null;
    if (item.rebuild || (item.both && game && !game.update && game.rebuild)) { // pediu os dois e a versão nova já chegou: falta compilar
      // "Recompilar agora": a mesma versão do pacote, construída de novo
      if (!game || !game.rebuild) throw new Error(t('Este jogo não tem o que recompilar.'));
      emit({ phase: 'compiling' });
      working = game.id;
      if (!(await build(game, game.tag))) throw new Error(t('Este jogo não tem o que recompilar.'));
      await recomp.refresh({ force: true });
      return { id: game.id, title: game.title, ok: true, version: game.tag, compiled: true, skippedCompile: '' };
    }
    if (!game) throw new Error(t('Este jogo não está mais na biblioteca do RecompLauncher.'));
    if (!game.update) return { id: game.id, title: game.title, ok: true, version: game.version || game.tag, alreadyLatest: true };
    return updateSingleLauncherGame(game, { compile: wants(game, item.opts) });
  }

  const finishedWith = (id, entry) => [...(entry ? [entry] : []), ...status.finished.filter(x => x.id !== id)].slice(0, 20);
  // aviso na central de quem pediu um jogo só; o Atualizar todas avisa uma vez no fim
  function announce(summary) { try { onDone(summary); } catch (e) { log('[fork:recomp-updater] onDone:', e.message); } }

  async function runItem(item) {
    const t0 = now();
    working = item.id; // desde já: enquanto relê a biblioteca, o jogo não pode abrir
    try {
      const res = await work(item);
      item.result = res;
      emit({ finished: res.alreadyLatest ? finishedWith(item.id) : finishedWith(item.id, { id: res.id, title: res.title, ok: true, version: res.version || '', compiled: !!res.compiled, rebuilt: !!item.rebuild, note: res.skippedCompile || '' }), results: [...status.results, res] });
      if (item.solo && !res.alreadyLatest) announce({ results: [res], updated: item.rebuild ? 0 : 1, compiled: res.compiled ? 1 : 0, failed: 0 });
      item.done(res);
    } catch (e) {
      if (cancelFlag && !e.broken) e.canceled = true; // troca que não voltou inteira é sempre avisada, mesmo cancelada
      else {
        log('[fork:recomp-updater] falha em', item.title || item.id, ':', e.message);
        const res = { id: item.id, title: item.title, ok: false, error: e.message };
        emit({ finished: finishedWith(item.id, { ...res, rebuilt: !!item.rebuild }), results: [...status.results, res] });
        // quem pediu pode não estar mais na tela do jogo (e o menu já disse que segue em segundo plano): o motivo vai para a central
        if (item.solo && now() - t0 > 2500) announce({ results: [res], updated: 0, compiled: 0, failed: 1 });
      }
      item.fail(e);
    }
  }

  async function pump() {
    if (active) return;
    clearTimeout(holdTimer); holdTimer = null;
    let ran = false;
    while (waiting.length) {
      if (isGameRunning()) { // D3: o que estava em andamento terminou; os próximos esperam o jogo fechar
        emit({ running: true, held: true, phase: 'waiting', current: null, pct: 0, message: '' });
        holdTimer = setTimeout(pump, holdMs);
        return;
      }
      active = waiting.shift();
      running = true; cancelFlag = false; ran = true;
      if (!status.running) status = { ...status, results: [], queueIndex: 0 };
      emit({ running: true, held: false, phase: 'starting', current: { id: active.id, title: active.title }, pct: 0, message: 'Preparando…', queueIndex: status.queueIndex + 1, queueTotal: status.queueIndex + 1 + waiting.length });
      await runItem(active);
      running = false; working = ''; active = null; activeChild = null; activeAbort = null;
    }
    const last = status.results[status.results.length - 1];
    if (ran || status.running) emit({ running: false, held: false, phase: last && !last.ok ? 'error' : 'done', pct: 100, message: last && !last.ok ? last.error : 'Concluído' });
  }

  // O mesmo jogo pedido de novo conta um só. Atualizar e recompilar na fila viram um: baixa e compila.
  function enqueue(id, extra) {
    const key = String(id || ''), rebuild = !!extra.rebuild;
    const same = waiting.find(x => x.id === key) || (active && !cancelFlag && active.id === key && active.rebuild === rebuild ? active : null);
    if (same) {
      if (same !== active && same.rebuild !== rebuild) { same.rebuild = false; same.both = true; same.opts = { compile: true }; }
      if (extra.solo === false) same.solo = false;
      return same.promise;
    }
    const item = { id: key, title: titleOf(key), opts: {}, rebuild: false, solo: true, ...extra };
    item.promise = new Promise((ok, no) => { item.done = ok; item.fail = no; });
    item.promise.catch(() => {}); // quem pediu pode já ter saído da tela
    waiting.push(item);
    return item.promise;
  }
  function start() {
    if (active) emit({ queueTotal: status.queueIndex + waiting.length });
    else pump().catch(e => log('[fork:recomp-updater] fila:', e.message));
  }

  async function updateOne(id, opts = {}) { const p = enqueue(id, { opts }); start(); return p; }
  async function rebuildOne(id) { const p = enqueue(id, { rebuild: true }); start(); return p; }

  // O que dá para atualizar agora, do RecompLauncher, do Quiver Launcher e das pastas da pessoa
  function pending() {
    const rl = recomp ? recomp.entries() : [];
    const qv = quiver ? quiver.entries(rl) : [];
    return [...rl, ...qv, ...(recompManual ? recompManual.entries([...rl, ...qv]) : [])].filter(g => g.update && g.updatable !== false);
  }

  async function updateAll(opts = {}) {
    // o jogo de fora do pacote só atualiza compilando: sem a escolha, fica para o botão da página dele
    const list = pending().filter(g => !(g.outside && g.outside.kind && !wants(g, opts)));
    if (!list.length) return { ok: true, updated: 0, compiled: 0, failed: 0, results: [] };
    const asked = list.map(g => enqueue(g.id, { opts, title: g.title, solo: false }));
    start();
    const ends = await Promise.allSettled(asked), results = [];
    let canceled = false;
    ends.forEach((x, i) => {
      if (x.status === 'fulfilled') results.push(x.value);
      else if (x.reason && x.reason.canceled) canceled = true;
      else results.push({ id: list[i].id, title: list[i].title, ok: false, error: (x.reason && x.reason.message) || '' });
    });
    const failed = results.filter(r => !r.ok).length;
    const summary = { ok: failed === 0, updated: results.filter(r => r.ok && !r.alreadyLatest).length, compiled: results.filter(r => r.ok && r.compiled).length, failed, canceled, results };
    announce(summary);
    return summary;
  }

  // Sem id: para tudo (Configurações e fechar o app). Com id: só aquele jogo, e a fila segue.
  function cancel(id = '') {
    const key = String(id || '');
    for (const item of waiting.filter(x => !key || x.id === key)) {
      waiting.splice(waiting.indexOf(item), 1);
      item.fail(Object.assign(new Error(t('Atualização cancelada.')), { canceled: true }));
    }
    if (active && (!key || active.id === key)) {
      cancelFlag = true;
      if (activeAbort) activeAbort.abort();
      killTree(activeChild);
    } else if (!active && !waiting.length) pump().catch(e => log('[fork:recomp-updater] fila:', e.message));
    emit({});
    return { ok: true };
  }

  return {
    updateOne,
    updateAll,
    rebuildOne,
    cancel,
    pending,
    isWorkingOn: id => running && !!working && working === String(id || ''),
    getStatus: () => ({ ...status })
  };
}

module.exports = {
  createRecompUpdater,
  windowsProcessPaths,
  pickAsset,
  parseProgressLine,
  resolvePrepareCommand,
  isUserPath,
  batArgs,
  DOWNLOAD_URL_RE
};
