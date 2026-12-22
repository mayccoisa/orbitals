'use strict';
// [FORK] Portátil vira app instalado (docs/APP-INSTALADO-PLAN.md, "Migração do portátil", dono 14/12/2026).
// O .exe portátil descompacta ~272 MB numa pasta temporária a cada abertura (~23 s sem nada na tela no ROG Ally X).
// Essa pasta temporária É o app em pasta completo: na 1ª abertura de uma versão com este módulo ela é copiada para
// %LOCALAPPDATA%\Programs\Orbitals Game junto com o data\ (a origem fica intacta) e o Orbitals reabre já instalado.
// Depois disso, abrir o portátil só abre o instalado.
// A cópia é montada em "<destino>.instalando", conferida, e só então trocada de lugar; falhou, o portátil abre como sempre.

const path = require('path');
// No Electron, o fs comum trata .asar como pasta; o original-fs copia resources\app.asar como o arquivo que ele é.
const ofs = process.versions.electron ? require('original-fs') : require('fs');

const MARKER = 'migracao-portatil.json';
const FAIL_FILE = 'migracao-portatil-falha.json';
const ORIGIN_FILE = 'migracao-portatil-origem.json'; // no data\ do portátil: reconhece a pasta mesmo renomeada ou em outra letra
const OPEN_FILE = 'migracao-portatil-abertura.json'; // no data\ do instalado: aberturas pelo portátil que ainda não mostraram a janela
const SHOWN_FILE = 'migracao-portatil-abriu.json'; // no data\ do instalado: a janela já apareceu uma vez, os dados do dia a dia moram nele
const DRIVE_FILE = 'migracao-portatil-unidade.json'; // no data\ do portátil: pen drive ou não, para não perguntar toda vez
const MAX_FAILS = 2; // por versão: sem isto, um PC onde a cópia não funciona copiaria 270 MB a cada abertura
const MAX_JSON = 16 * 1048576;
// recriados pelo Chromium ou pelo app sozinhos, travas e avisos de uma sessão aberta
const DATA_SKIP = new Set(['cache', 'code cache', 'gpucache', 'dawngraphitecache', 'dawnwebgpucache', 'crashpad', 'shared dictionary', 'lockfile', 'devtoolsactiveport', 'update-fork',
  'dips', 'dips-wal', 'dips-journal', 'sharedstorage', 'sharedstorage-wal',
  'shell-host-target.json', 'pending-restart.flag', 'user-quit.flag', 'force-desktop.flag', MARKER, FAIL_FILE, ORIGIN_FILE, OPEN_FILE, SHOWN_FILE, DRIVE_FILE]);
// conteúdo da pessoa que o app lê ao lado do .exe (sons, temas, músicas, revistas, BIOS)
const APP_DIRS = ['BIOS', 'sounds', 'Custom themes', 'themes', 'Songs', 'Music', 'Magazines', 'Guides'];
const PORTABLE_ENV = /^PORTABLE_EXECUTABLE_/i;

const samePath = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const isInside = (child, root) => {
  const r = path.relative(path.resolve(root), path.resolve(child));
  return !!r && !r.startsWith('..') && !path.isAbsolute(r);
};
const sum = l => l.reduce((a, f) => a + f.size, 0);
const readJson = (fsx, f) => { try { return JSON.parse(fsx.readFileSync(f, 'utf8')); } catch { return null; } }; // ausente ou ilegível = sem informação

function destDir(env = process.env) {
  const local = String(env.LOCALAPPDATA || '').trim();
  return local ? path.join(local, 'Programs', 'Orbitals Game') : '';
}

// Versão do instalado, lida do package.json de dentro do app.asar. Lê o cabeçalho à mão: o fs do Electron deixa o
// asar aberto, e aí o próprio portátil impediria a troca da pasta resources.
function readInstalledVersion(dest) {
  let fd;
  try {
    fd = ofs.openSync(path.join(dest, 'resources', 'app.asar'), 'r');
    const head = Buffer.alloc(16);
    ofs.readSync(fd, head, 0, 16, 0);
    const size = head.readUInt32LE(4), len = head.readUInt32LE(12);
    if (len > MAX_JSON * 2) return '';
    const txt = Buffer.alloc(len);
    ofs.readSync(fd, txt, 0, len, 16);
    const ent = JSON.parse(txt.toString('utf8')).files['package.json'];
    const pkg = Buffer.alloc(Math.min(ent.size, MAX_JSON));
    ofs.readSync(fd, pkg, 0, pkg.length, 8 + size + Number(ent.offset));
    return String(JSON.parse(pkg.toString('utf8')).version || '');
  } catch { return ''; } finally { if (fd !== undefined) ofs.closeSync(fd); } // ilegível = trata como app a refazer
}

// O que fazer nesta abertura (só lê, nunca escreve):
//   none     : não é o portátil, a pessoa pediu para não migrar, ou o instalado tem outra biblioteca
//   redirect : o instalado já serve → abre ele e sai
//   install  : copia o app (copyApp) e/ou os dados (copyData) e reabre pelo instalado
function decide({
  platform = process.platform, isPackaged = false, env = process.env, argv = process.argv, execPath = process.execPath,
  version = '', fsx = ofs, readVersion = readInstalledVersion
} = {}) {
  const none = reason => ({ action: 'none', reason });
  if (platform !== 'win32') return none('platform');
  if (!isPackaged) return none('dev');
  const portableExe = String(env.PORTABLE_EXECUTABLE_FILE || '').trim();
  if (!portableExe) return none('not-portable');
  if (env.ORBITALS_DATA_DIR) return none('isolated-data');
  if (env.ORBITALS_NO_MIGRATE || argv.includes('--no-migrate')) return none('opt-out');
  const dest = destDir(env);
  if (!dest) return none('no-localappdata');
  const portableDir = String(env.PORTABLE_EXECUTABLE_DIR || path.dirname(portableExe));
  const exeName = path.basename(execPath);
  // o próprio instalado que herdou a variável de quem o abriu, ou o portátil guardado dentro da pasta de instalação
  if (isInside(execPath, dest) || isInside(portableExe, dest) || samePath(portableDir, dest)) return none('inside-dest');

  const plan = { dest, exe: path.join(dest, exeName), exeName, portableExe, portableDir, srcApp: path.dirname(execPath), srcData: path.join(portableDir, 'data') };
  const marker = readJson(fsx, path.join(dest, 'data', MARKER));
  const origin = readJson(fsx, path.join(plan.srcData, ORIGIN_FILE));
  const mine = !!marker && (samePath(marker.portableDir, portableDir) || (!!marker.id && !!origin && origin.id === marker.id));
  const destSetup = fsx.existsSync(path.join(dest, 'data', 'config.json'));
  const srcSetup = fsx.existsSync(path.join(plan.srcData, 'config.json'));
  // duas bibliotecas diferentes: abrir a outra pareceria perda de dados, então o portátil segue portátil
  if (destSetup && srcSetup && !mine) return none('other-setup');

  const hasApp = fsx.existsSync(plan.exe) && fsx.existsSync(path.join(dest, 'resources', 'app.asar'));
  const installed = hasApp ? readVersion(dest) : '';
  const cmp = installed ? require('./auto-updater').compareSemver(installed, version) : -1;
  // .anterior de pé = uma troca foi interrompida, e o instalado pode estar com arquivos de duas versões
  const interrupted = cmp === 0 && fsx.existsSync(dest + '.anterior');
  // aberto pelo portátil e nunca mostrou a janela: 2 vezes = refaz a cópia do app; continuou = fica no portátil, com aviso
  const op = readJson(fsx, path.join(dest, 'data', OPEN_FILE));
  const silent = op && op.version === installed ? Number(op.count) || 0 : 0;
  // nunca abriu nem uma vez: vale também para versão nova, até a cópia velha dos dados sair do caminho
  if (hasApp && silent > 2 && (cmp >= 0 || unusedCopy(fsx, dest))) return { ...none('installed-broken'), sameOrNewer: cmp >= 0, ...plan };
  const copyApp = !hasApp || cmp < 0 || interrupted || (cmp === 0 && silent === 2);
  const copyData = srcSetup && !destSetup;
  const redirect = { action: 'redirect', installed, ...plan };
  if (!copyApp && !copyData) return redirect;
  const f = readJson(fsx, path.join(plan.srcData, FAIL_FILE));
  if (f && f.version === version && f.count >= MAX_FAILS) return hasApp && !copyData ? redirect : none('failed-before');
  return { action: 'install', installed, hasApp, copyApp, copyData, ...plan };
}

// O data\ do instalado é só a cópia que a migração fez e ninguém usou? Na dúvida (sem a marca), é a biblioteca da pessoa.
function unusedCopy(fsx, dest) {
  const m = readJson(fsx, path.join(dest, 'data', MARKER));
  return !!(m && m.dadosCopiados) && !fsx.existsSync(path.join(dest, 'data', SHOWN_FILE));
}

// O instalado não pode herdar PORTABLE_EXECUTABLE_*: ele se acharia portátil e abriria a si mesmo sem parar.
const cleanEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !PORTABLE_ENV.test(k)));

async function listFiles(fsx, dir, skipTop = () => false) {
  const out = [];
  const above = new Set(); // pastas abertas no caminho: um atalho que aponta para cima não entra em volta
  const walk = async rel => {
    const real = await fsx.promises.realpath(path.join(dir, rel));
    if (above.has(real)) return;
    above.add(real);
    for (const ent of await fsx.promises.readdir(path.join(dir, rel), { withFileTypes: true })) {
      if (!rel && skipTop(ent.name)) continue;
      const r = rel ? path.join(rel, ent.name) : ent.name;
      // saves levados para outro disco por junção: vai o conteúdo. Alvo sumido (disco desligado) aborta: migrar sem ele pareceria perda
      const st = ent.isSymbolicLink() ? await fsx.promises.stat(path.join(dir, r)) : null;
      if (ent.isDirectory() || (st && st.isDirectory())) await walk(r);
      // LOCK: trava dos bancos do Chromium, presa enquanto o portátil está aberto e recriada na abertura
      else if ((ent.isFile() || (st && st.isFile())) && ent.name !== 'LOCK') out.push({ rel: r, size: (await fsx.promises.stat(path.join(dir, r))).size });
    }
    above.delete(real);
  };
  await walk('');
  return out;
}

// O portátil copia o próprio data\ aberto: o Chromium e os logs escrevem nele durante a cópia. Arquivo que mudou no meio
// é copiado de novo até sair inteiro, e só o que nunca fica quieto por ser log vale com o tamanho de um instante da cópia.
const COPY_TRIES = 6;
const isLog = rel => /\.(log|jsonl)$/i.test(rel) || /^logs[\\/]/i.test(rel);
async function copyOne(fsx, from, to, rel, log, live) {
  let why = '';
  for (let n = 0; n < COPY_TRIES; n++) {
    if (n) await new Promise(r => setTimeout(r, 150 * n));
    try {
      const a = (await fsx.promises.stat(from)).size;
      await fsx.promises.copyFile(from, to);
      const b = (await fsx.promises.stat(from)).size, got = (await fsx.promises.stat(to)).size;
      if (got === b && (a === b || isLog(rel))) return;
      if (isLog(rel) && got >= Math.min(a, b) && got <= Math.max(a, b)) return;
      why = `${rel} não confere depois da cópia (${got} de ${b} bytes)`;
    } catch (e) {
      // temporário do data\ que o app apagou no meio (a pasta dele continua lá). Arquivo do app ou da pessoa que some cancela:
      // aceitar deixaria instalado um programa pela metade
      if (live && e.code === 'ENOENT' && !fsx.existsSync(from) && fsx.existsSync(path.dirname(from))) {
        if (!n) continue; // pode ser só a troca de um .tmp pelo definitivo
        await fsx.promises.rm(to, { force: true });
        log('[migrar] sumiu durante a cópia, deixado de fora:', rel);
        return;
      }
      if (!/^(EBUSY|EPERM|EACCES)$/.test(e.code)) throw e;
      why = `${rel}: ${e.message}`;
    }
  }
  // bancos de rede do Chromium presos por ele: sem eles só é preciso entrar de novo nos sites, não vale perder a migração
  if (live && /^Network[\\/]/i.test(rel)) { await fsx.promises.rm(to, { force: true }); log('[migrar] não copiado, o navegador recria:', why); return; }
  throw new Error(why);
}
async function copyVerified(fsx, src, dst, files, onFile, { log = () => {}, live = false } = {}) {
  for (const f of files) {
    const to = path.join(dst, f.rel);
    await fsx.promises.mkdir(path.dirname(to), { recursive: true });
    await copyOne(fsx, path.join(src, f.rel), to, f.rel, log, live);
    onFile(f);
  }
}

async function freeBytes(fsx, dir) {
  try {
    let d = path.resolve(dir);
    while (!fsx.existsSync(d) && path.dirname(d) !== d) d = path.dirname(d);
    const s = await fsx.promises.statfs(d);
    return Number(s.bavail) * Number(s.bsize);
  } catch { return Infinity; } // sem a informação não bloqueia: se faltar espaço, a cópia falha e nada é trocado
}

// Nos .json da cópia, caminhos que apontavam para o data\ do portátil passam para o data\ do instalado, e {app}
// passa para a pasta do portátil (emuladores e jogos ficam onde estão).
async function retargetPaths(fsx, dataDir, plan) {
  const j = s => JSON.stringify(s).slice(1, -1);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const from = new RegExp(esc(j(plan.srcData)) + '(?=\\\\\\\\|")', 'gi');
  const to = j(path.join(plan.dest, 'data'));
  for (const ent of await fsx.promises.readdir(dataDir, { withFileTypes: true })) {
    if (!ent.isFile() || !/\.json$/i.test(ent.name)) continue;
    const f = path.join(dataDir, ent.name);
    if ((await fsx.promises.stat(f)).size > MAX_JSON) continue;
    const old = await fsx.promises.readFile(f, 'utf8');
    let txt = old.replace(from, () => to);
    if (ent.name.toLowerCase() === 'config.json') txt = txt.replace(/\{app\}/gi, () => j(path.resolve(plan.portableDir)));
    if (txt === old) continue;
    try { JSON.parse(txt); } catch { continue; } // já era ilegível: vai como estava
    await fsx.promises.writeFile(f, txt);
  }
}

// O antivírus costuma segurar por instantes um arquivo recém-copiado: espera um pouco antes de desistir.
async function rename(fsx, from, to, { tries = 15, waitMs = 200 } = {}) {
  for (let i = 1; ; i++) {
    try { await fsx.promises.rename(from, to); return; } catch (e) {
      if (i >= tries || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
      await new Promise(r => setTimeout(r, waitMs));
    }
  }
}

// Põe as entradas de stage\ no lugar das de dest\. Qualquer erro devolve o que já tinha sido trocado.
async function swapIn(fsx, stage, dest, old) {
  if (!fsx.existsSync(dest)) { await rename(fsx, stage, dest); return; }
  await fsx.promises.mkdir(old, { recursive: true });
  const done = [];
  try {
    for (const name of await fsx.promises.readdir(stage)) {
      const d = path.join(dest, name), o = path.join(old, name);
      const step = { name, saved: false, placed: false };
      done.push(step);
      if (fsx.existsSync(d)) { await rename(fsx, d, o); step.saved = true; }
      await rename(fsx, path.join(stage, name), d);
      step.placed = true;
    }
  } catch (e) {
    for (const s of done.reverse()) {
      const d = path.join(dest, s.name);
      if (s.placed) await rename(fsx, d, path.join(stage, s.name));
      if (s.saved) await rename(fsx, path.join(old, s.name), d);
    }
    throw e;
  }
}

// Apaga a versão anterior do app. Um data\ que esteja ali nunca é apagado: vai para o lado, com a data no nome.
async function dropOld(fsx, dest, old, log) {
  const data = path.join(old, 'data');
  if (fsx.existsSync(data) && (await fsx.promises.readdir(data)).length) {
    const keep = `${dest} data antes da migração ${Date.now()}`;
    await rename(fsx, data, keep);
    log('[migrar] dados que já estavam no destino guardados em', keep);
  }
  await fsx.promises.rm(old, { recursive: true, force: true });
}

// Uma troca interrompida no meio (queda de energia) deixa a parte antiga em <dest>.anterior: volta o que faltar.
async function recoverSwap(fsx, dest, old, log) {
  if (!fsx.existsSync(old)) return;
  if (!fsx.existsSync(dest)) { await rename(fsx, old, dest); return; }
  for (const name of await fsx.promises.readdir(old)) {
    if (!fsx.existsSync(path.join(dest, name))) await rename(fsx, path.join(old, name), path.join(dest, name));
  }
  await dropOld(fsx, dest, old, log);
}

// O instalado está aberto? O Windows recusa abrir para escrita um .exe em execução. Copiar 270 MB seria à toa.
async function inUse(fsx, exe) {
  if (!fsx.existsSync(exe)) return false;
  let h;
  try { h = await fsx.promises.open(exe, 'r+'); } catch { return true; } // recusou = alguém está usando
  await h.close();
  return false;
}

// Identidade do portátil, gravada uma vez no data\ dele. Pasta só de leitura: vale o caminho.
function originId(fsx, srcData, log) {
  const f = path.join(srcData, ORIGIN_FILE);
  const cur = readJson(fsx, f);
  if (cur && cur.id) return cur.id;
  const id = require('crypto').randomUUID();
  try { fsx.mkdirSync(srcData, { recursive: true }); fsx.writeFileSync(f, JSON.stringify({ id })); return id; } catch (e) { log('[migrar] identidade não gravada:', e.message); return ''; }
}

async function install(plan, { fsx = ofs, onProgress = () => {}, log = () => {}, now = () => new Date().toISOString() } = {}) {
  const { dest, srcApp, srcData, exeName, portableDir, copyApp, copyData } = plan;
  const stage = dest + '.instalando', old = dest + '.anterior';
  await recoverSwap(fsx, dest, old, log);
  await fsx.promises.rm(stage, { recursive: true, force: true }); // sobra de uma tentativa anterior, nunca o app de verdade

  const jobs = [];
  if (copyApp) {
    const files = await listFiles(fsx, srcApp, n => /^(data|update-fork)$/i.test(n));
    if (!files.some(f => f.rel === exeName) || !files.some(f => f.rel === path.join('resources', 'app.asar'))) throw new Error(`app de origem incompleto em ${srcApp}`);
    jobs.push({ src: srcApp, dst: stage, files });
  }
  if (copyData) {
    jobs.push({ src: srcData, dst: path.join(stage, 'data'), files: await listFiles(fsx, srcData, n => DATA_SKIP.has(n.toLowerCase())) });
    for (const d of APP_DIRS) {
      if (fsx.existsSync(path.join(portableDir, d)) && !fsx.existsSync(path.join(dest, d))) jobs.push({ src: path.join(portableDir, d), dst: path.join(stage, d), files: await listFiles(fsx, path.join(portableDir, d)) });
    }
  }
  const total = jobs.reduce((a, x) => a + sum(x.files), 0);
  const free = await freeBytes(fsx, dest);
  if (free < total + 200 * 1048576) throw new Error(`espaço insuficiente: precisa de ${Math.ceil(total / 1048576) + 200} MB e há ${Math.floor(free / 1048576)} MB livres`);
  log(`[migrar] copiando ${jobs.reduce((a, x) => a + x.files.length, 0)} arquivos, ${Math.round(total / 1048576)} MB (app: ${copyApp}, dados: ${copyData}) para ${dest}`);

  try {
    let done = 0;
    for (const x of jobs) await copyVerified(fsx, x.src, x.dst, x.files, f => { done += f.size; onProgress(total ? done / total : 1); }, { log, live: x.src === srcData });
    const markFile = path.join(dest, 'data', MARKER);
    const mark = JSON.stringify({ ...readJson(fsx, markFile), from: plan.portableExe, portableDir, id: originId(fsx, srcData, log), at: now(), pendente: true, ...(copyData ? { dadosCopiados: true } : {}) }, null, 2);
    if (copyData) await retargetPaths(fsx, path.join(stage, 'data'), plan);
    const withData = copyData || !fsx.existsSync(path.join(dest, 'data'));
    if (withData) {
      await fsx.promises.mkdir(path.join(stage, 'data'), { recursive: true });
      await fsx.promises.writeFile(path.join(stage, 'data', MARKER), mark);
    }
    await swapIn(fsx, stage, dest, old);
    if (!withData) await fsx.promises.writeFile(markFile, mark);
  } finally {
    await fsx.promises.rm(stage, { recursive: true, force: true }).catch(e => log('[migrar] sobra não removida:', e.message));
  }
  await dropOld(fsx, dest, old, log).catch(e => log('[migrar] versão anterior não removida:', e.message));
  log('[migrar] pronto; a pasta do portátil continua intacta');
  return { ok: true };
}

// Abre o instalado. Devolve o processo, ou lança erro se o Windows não abriu (aí quem chamou segue no portátil).
function launchInstalled(plan, { spawn = require('child_process').spawn, argv = process.argv, env = process.env, log = () => {} } = {}) {
  const args = argv.slice(1);
  const child = spawn(plan.exe, args, { cwd: plan.dest, env: cleanEnv(env), detached: true, stdio: 'ignore' });
  child.on('error', e => log('[migrar] erro ao abrir o instalado:', e.message));
  if (!child.pid) throw new Error('o Windows não abriu o app instalado');
  child.unref();
  log('[migrar] abrindo o instalado:', plan.exe, args.join(' '));
  return child;
}

// O instalado que fecha com erro logo ao abrir (arquivo faltando, antivírus) não pode prender a pessoa: o portátil assume.
// Código 0 é o normal: a janela já aberta veio para a frente.
function staysUp(child, ms = 4000) {
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(true), ms);
    child.once('exit', code => { clearTimeout(t); resolve(code === 0); });
  });
}

// No boot console o guardião vigia o processo do portátil: se ele sair, o Windows abre a área de trabalho por cima.
// Então, só nessa sessão, o portátil fica sem janela até o instalado fechar. O próximo login já vai direto ao instalado.
function leave(app, child, argv) {
  if (!argv.includes('--console-shell-boot') || child.exitCode === 0) { app.exit(0); return; }
  child.on('exit', () => app.exit(0));
}

// Conta a abertura; o instalado apaga o arquivo quando a janela aparece (confirmOpen).
function noteOpening(plan, version, fsx, log) {
  const f = path.join(plan.dest, 'data', OPEN_FILE);
  const old = readJson(fsx, f);
  try {
    fsx.mkdirSync(path.dirname(f), { recursive: true });
    fsx.writeFileSync(f, JSON.stringify({ version, count: old && old.version === version ? (Number(old.count) || 0) + 1 : 1 }));
  } catch (e) { log('[migrar] abertura não anotada:', e.message); }
}
function confirmOpen(dataDir, { fsx = ofs, log = () => {} } = {}) {
  try {
    const f = path.join(dataDir, SHOWN_FILE);
    if (fsx.existsSync(path.join(dataDir, MARKER)) && !fsx.existsSync(f)) fsx.writeFileSync(f, '{}');
    fsx.rmSync(path.join(dataDir, OPEN_FILE), { force: true });
  } catch (e) { log('[migrar] confirmação não gravada:', e.message); }
}

// Janela simples de progresso; o texto vem pronto em pt ou en
function progressWindow(BrowserWindow, { title, sub }) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#14110f;color:#f3efe8;font:15px "Segoe UI Variable","Segoe UI",system-ui,sans-serif;-webkit-user-select:none;cursor:default}
    main{height:100%;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:0 40px;box-sizing:border-box}
    h1{margin:0;font-size:22px;font-weight:600} p{margin:0;color:#b9b2a7} .bar{height:6px;border-radius:3px;background:rgba(243,239,232,.14);overflow:hidden}
    .bar i{display:block;height:100%;width:0;background:#f3efe8;transition:width .2s} </style>
    <main><h1>${esc(title)}</h1><p>${esc(sub)}</p><div class="bar"><i id="b"></i></div><p id="n">0%</p></main>`;
  const w = new BrowserWindow({ width: 560, height: 260, frame: false, resizable: false, center: true, alwaysOnTop: true, title: 'Orbitals Game',
    backgroundColor: '#14110f', webPreferences: { partition: 'migracao-portatil', contextIsolation: true, sandbox: true } });
  w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch(() => {}); // sem a janela, a cópia segue igual
  let last = -1;
  return {
    set(frac) {
      const p = Math.max(0, Math.min(100, Math.round(frac * 100)));
      if (p === last || w.isDestroyed()) return;
      last = p;
      w.webContents.executeJavaScript(`document.getElementById('b').style.width='${p}%';document.getElementById('n').textContent='${p}%'`).catch(() => {}); // página ainda carregando: o próximo passo pinta
    },
    // esconde já e fecha depois: fechar a única janela dispara o window-all-closed e o app sairia antes de abrir a dele
    close() { if (w.isDestroyed()) return; w.hide(); setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, 15000).unref(); },
    hide() { if (!w.isDestroyed()) w.hide(); }
  };
}

// Idioma da janela: a config ainda não carregou; lê ui.language do portátil, senão usa o do Windows
function pickT(plan, app) {
  const c = readJson(ofs, path.join(plan.srcData, 'config.json'));
  const lang = String((c && c.ui && c.ui.language) || app.getLocale() || 'pt');
  if (/^pt/i.test(lang)) return s => s;
  const dict = require('./i18n/en.js');
  return s => dict[s] || s;
}

// Pen drive, cartão e disco USB: quem leva o Orbitals no bolso quer que ele continue lá. Só perguntado antes de instalar.
function isRemovable(dir, { execFile = require('child_process').execFile, env = process.env } = {}) {
  const drive = path.parse(path.resolve(dir)).root.slice(0, 2);
  if (!/^[A-Z]:$/i.test(drive) || drive.toLowerCase() === String(env.SystemDrive || 'C:').toLowerCase()) return Promise.resolve(false);
  const ps = path.join(env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return new Promise(resolve => {
    execFile(ps, ['-NoProfile', '-NonInteractive', '-Command', `if ([int](New-Object IO.DriveInfo '${drive}').DriveType -eq 2) { 'USB' } else { (Get-Partition -DriveLetter ${drive[0]} | Get-Disk).BusType }`], { windowsHide: true, timeout: 15000 }, (err, out) => resolve(/^(USB|SD|MMC)$/i.test(String(out || '').trim())));
  });
}

function noteFailure(plan, version, message, fsx, log, atLeast = 0) {
  const f = path.join(plan.srcData, FAIL_FILE);
  const old = readJson(fsx, f);
  const count = Math.max(atLeast, old && old.version === version ? (Number(old.count) || 0) + 1 : 1);
  try {
    fsx.mkdirSync(plan.srcData, { recursive: true });
    fsx.writeFileSync(f, JSON.stringify({ version, count, message }, null, 2));
  } catch (e) { log('[migrar] falha não anotada:', e.message); } // disco cheio: não pode mudar o caminho de quem chamou
}

async function onRemovable(plan, removable, fsx, log) {
  const f = path.join(plan.srcData, DRIVE_FILE), drive = path.parse(path.resolve(plan.portableDir)).root.toUpperCase();
  const c = readJson(fsx, f);
  if (c && c.drive === drive) return !!c.removable;
  const r = await removable(plan.portableDir);
  try { fsx.mkdirSync(plan.srcData, { recursive: true }); fsx.writeFileSync(f, JSON.stringify({ drive, removable: r })); } catch (e) { log('[migrar] tipo da unidade não gravado:', e.message); }
  return r;
}

// Depois do app.whenReady, antes da abertura normal: instala ou atualiza se for o caso e abre o instalado.
// Devolve true quando o instalado abriu no lugar deste; false = o portátil segue a abertura normal, no mesmo processo.
async function migrateOnReady({ app, BrowserWindow, dialog, log = () => {}, env = process.env, argv = process.argv, spawn, fsx = ofs, removable = isRemovable, waitMs } = {}) {
  if (!env.PORTABLE_EXECUTABLE_FILE) return false;
  const plan = decide({ isPackaged: app.isPackaged, env, argv, version: app.getVersion() });
  const version = app.getVersion();
  // os dados do dia a dia moram no instalado: abrir o portátil calado pareceria que tudo sumiu
  const warnOld = () => {
    const t = pickT(plan, app);
    const p = dialog && dialog.showMessageBox({ type: 'warning', title: 'Orbitals Game', message: t('O Orbitals instalado não abriu'),
      detail: `${t('Você está no portátil, com os dados do dia em que ele foi instalado. O que você fizer aqui não passa para o instalado. O que você fez nele continua guardado em:')}\n${path.join(plan.dest, 'data')}` });
    if (p && p.catch) p.catch(e => log('[migrar] aviso não mostrado:', e.message));
  };
  if (plan.action === 'none') {
    log('[migrar] segue no portátil:', plan.reason);
    if (plan.reason === 'installed-broken') {
      if (!unusedCopy(fsx, plan.dest)) warnOld();
      else { // a pessoa nunca usou o instalado: a cópia dos dados sai, e a versão seguinte leva os de então
        if (plan.sameOrNewer) noteFailure(plan, version, 'o instalado nunca mostrou a janela', fsx, log, MAX_FAILS);
        await undoData(fsx, plan.dest, log);
      }
    }
    return false;
  }
  let ui = null, copied = false;
  try {
    if (plan.action === 'install') {
      if (!plan.hasApp && await onRemovable(plan, removable, fsx, log)) { log('[migrar] segue no portátil: unidade removível'); return false; }
      const t = pickT(plan, app);
      ui = progressWindow(BrowserWindow, {
        title: plan.hasApp ? t('Atualizando o Orbitals instalado') : t('Instalando o Orbitals neste PC'),
        sub: t('Só desta vez. Depois o Orbitals abre direto, sem descompactar.')
      });
      if (plan.hasApp && await inUse(fsx, plan.exe)) {
        if (plan.copyData) throw new Error('o app instalado está aberto');
        log('[migrar] o instalado está aberto: atualização fica para a próxima vez');
      } else {
        try { await install(plan, { fsx, onProgress: f => ui.set(f), log }); copied = true; } catch (e) {
          log('[migrar] cópia não concluída:', e.message);
          noteFailure(plan, version, e.message, fsx, log);
          if (!plan.hasApp || plan.copyData) throw e; // senão os dados já moram no instalado: abre ele na versão que tem
        }
      }
    }
    noteOpening(plan, copied ? version : plan.installed, fsx, log);
    const child = launchInstalled(plan, { argv, env, log, spawn });
    if (ui) ui.hide();
    if (await staysUp(child, waitMs)) {
      leave(app, child, argv);
      return true;
    }
    noteFailure(plan, version, 'o instalado fechou com erro ao abrir', fsx, log);
    throw new Error('o instalado fechou com erro ao abrir');
  } catch (e) {
    log('[migrar] segue no portátil:', e.message);
    if (ui) ui.close();
    // cópia recém-feita que não abriu sai do caminho: senão a próxima abertura mostraria os dados de hoje no lugar dos de amanhã
    if (fsx.existsSync(path.join(plan.dest, 'data', 'config.json'))) {
      if (unusedCopy(fsx, plan.dest)) await undoData(fsx, plan.dest, log); else warnOld();
    }
    return false;
  }
}
async function undoData(fsx, dest, log) {
  const side = `${dest} data da tentativa ${new Date().toISOString().replace(/[:.]/g, '-')}`; // nunca apagada nem reaproveitada
  try {
    await rename(fsx, path.join(dest, 'data'), side);
  } catch (e) { log('[migrar] cópia dos dados não retirada:', e.message); }
}

// 1ª abertura do instalado (3ª etapa do boot): atalhos, início com o Windows e boot console que chamavam o portátil
// passam para ele. O que falhar é tentado de novo na próxima abertura.
async function finishMigration({ dataDir, execPath = process.execPath, moveRefs, createShortcuts, rebindBoot, fsx = ofs, log = () => {} } = {}) {
  const file = path.join(dataDir, MARKER);
  const m = readJson(fsx, file);
  if (!m || !m.pendente || !m.from) return { skipped: true };
  const r = await moveRefs(m.from, execPath);
  let failed = r.failed;
  // PC novo: o portátil não chegou a criar o atalho dele. Com desktop-shortcut.json, a falta de atalho é escolha da pessoa.
  if (!r.moved && !failed && !m.atalhos && !fsx.existsSync(path.join(dataDir, 'desktop-shortcut.json'))) {
    const c = await createShortcuts();
    if (c && c.ok) m.atalhos = true; else failed++;
  }
  try { await rebindBoot(); } catch (e) { failed++; log('[migrar] boot console não atualizado:', e.message); }
  m.pendente = failed > 0;
  const tmp = `${file}.${process.pid}.tmp`;
  await fsx.promises.writeFile(tmp, JSON.stringify(m, null, 2));
  await fsx.promises.rename(tmp, file);
  log('[migrar] atalhos passados para o instalado:', r.moved, '| falhas:', failed);
  return { moved: r.moved, failed };
}

module.exports = { decide, destDir, install, cleanEnv, launchInstalled, migrateOnReady, confirmOpen, finishMigration, isRemovable, readInstalledVersion, MARKER, FAIL_FILE, ORIGIN_FILE, OPEN_FILE, SHOWN_FILE };
