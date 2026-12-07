'use strict';
// [FORK] Instala o app em pasta no PC (docs/APP-INSTALADO-PLAN.md, fatia 3).
// Copia dist\win-unpacked para %LOCALAPPDATA%\Programs\Orbitals Game e, uma vez, o data\ da pasta do projeto para
// junto dele. Nunca apaga nem altera a origem. Dados que já existem no destino não são sobrescritos: o script para.
// Os dados vão primeiro para data.copiando e só viram data\ depois de conferidos (quantidade e tamanho de cada arquivo),
// então uma cópia que falhou no meio nunca é aberta pelo app como se fosse a biblioteca.
//
//   instalar-pasta.bat                          (usa os padrões abaixo)
//   node scripts/instalar-pasta.js [--destino <pasta>] [--dados <pasta>] [--app <pasta>] [--sem-dados] [--ensaio]

// o Node do dono é o Electron do projeto: o original-fs copia resources\app.asar como arquivo, não como pasta
const fs = process.versions.electron ? require('original-fs') : require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const APP_EXE = 'Orbitals Game.exe';
// recriados pelo Chromium/app sozinhos; travas de uma sessão aberta não podem ir junto
const DATA_SKIP = new Set(['cache', 'code cache', 'gpucache', 'dawngraphitecache', 'dawnwebgpucache', 'crashpad', 'shared dictionary', 'lockfile', 'devtoolsactiveport', 'update-fork']);

function defaults(env = process.env) {
  const local = String(env.LOCALAPPDATA || '').trim();
  return {
    app: path.join(ROOT, 'dist', 'win-unpacked'),
    dados: path.join(ROOT, 'data'),
    destino: local ? path.join(local, 'Programs', 'Orbitals Game') : ''
  };
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sem-dados') o.semDados = true;
    else if (a === '--ensaio') o.ensaio = true;
    else if (['--destino', '--dados', '--app'].includes(a) && argv[i + 1]) o[a.slice(2)] = path.resolve(argv[++i]);
    else throw new Error(`Opção desconhecida: ${a}`);
  }
  return o;
}

// arquivos de uma pasta: [{ rel, size }], pulando o que skip(relTopo) recusar
function listFiles(dir, skip = () => false) {
  const out = [];
  const walk = rel => {
    for (const ent of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? path.join(rel, ent.name) : ent.name;
      if (!rel && skip(ent.name)) continue;
      if (ent.isDirectory()) walk(r);
      else if (ent.isFile()) out.push({ rel: r, size: fs.statSync(path.join(dir, r)).size });
    }
  };
  walk('');
  return out;
}

function copyList(src, dst, files) {
  for (const f of files) {
    const to = path.join(dst, f.rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(src, f.rel), to);
  }
}

function verify(dst, files) {
  const bad = files.filter(f => { try { return fs.statSync(path.join(dst, f.rel)).size !== f.size; } catch { return true; } });
  if (bad.length) throw new Error(`${bad.length} arquivo(s) não conferem depois da cópia (ex.: ${bad[0].rel}). Nada da origem foi alterado.`);
}

const isInside = (child, root) => { const r = path.relative(path.resolve(root), path.resolve(child)); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };

// processos do Orbitals abertos, fora este próprio script (o .bat roda pelo electron.exe do projeto)
function orbitalsRunning(selfPid = process.pid) {
  if (process.platform !== 'win32') return [];
  const out = [];
  for (const img of ['Orbitals Game.exe', 'electron.exe', 'OrbitalsGame.exe']) {
    try {
      const txt = execFileSync('tasklist', ['/FI', `IMAGENAME eq ${img}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
      if (tasklistPids(txt, img).some(pid => pid !== selfPid)) out.push(img);
    } catch (e) { console.warn(`[instalar] Não deu para conferir se ${img} está aberto (${e.message}); trato como aberto.`); out.push(img); } // falha fechada (safe-file-operations)
  }
  return out;
}
// "electron.exe","1234","Console","1","50.000 K" → [1234]
function tasklistPids(csv, img) {
  return String(csv || '').split(/\r?\n/).map(l => /^"([^"]+)","(\d+)"/.exec(l.trim())).filter(m => m && m[1].toLowerCase() === img.toLowerCase()).map(m => Number(m[2]));
}

function install(opts = {}, { log = console.log, running = orbitalsRunning } = {}) {
  const d = defaults();
  const app = opts.app || d.app, dados = opts.dados || d.dados, destino = opts.destino || d.destino;
  if (!destino) throw new Error('Pasta de destino desconhecida: defina LOCALAPPDATA ou passe --destino.');
  if (!fs.existsSync(path.join(app, APP_EXE)) || !fs.existsSync(path.join(app, 'resources', 'app.asar'))) {
    throw new Error(`Não achei o app em pasta em ${app}. Rode o build-exe.bat antes.`);
  }
  if (isInside(destino, ROOT) || path.resolve(destino) === ROOT) throw new Error('O destino não pode ficar dentro da pasta do projeto.');
  if (isInside(destino, app) || isInside(app, destino)) throw new Error('O destino não pode ficar dentro da pasta do build (nem o contrário).');

  const open = running();
  const openMsg = `Feche o Orbitals antes de instalar (aberto: ${open.join(', ')}). Os dados mudam enquanto ele roda.`;
  if (open.length && !opts.ensaio) throw new Error(openMsg);
  if (open.length) log(`[instalar] Aviso: ${openMsg}`);

  const destData = path.join(destino, 'data');
  const hasDestData = fs.existsSync(destData) && fs.readdirSync(destData).length > 0;
  const copyData = !opts.semDados;
  if (copyData && hasDestData) {
    throw new Error(`Já existem dados em ${destData}. Para não sobrescrever nada, a instalação parou. Use --sem-dados para só atualizar o app.`);
  }
  if (copyData && !fs.existsSync(dados)) throw new Error(`Pasta de dados não encontrada: ${dados}`);

  const appFiles = listFiles(app, n => /^(data|update-fork)$/i.test(n));
  const dataFiles = copyData ? listFiles(dados, n => DATA_SKIP.has(n.toLowerCase())) : [];
  const mb = list => (list.reduce((a, f) => a + f.size, 0) / 1048576).toFixed(1);
  log(`[instalar] App: ${appFiles.length} arquivos (${mb(appFiles)} MB) de ${app}`);
  log(`[instalar] Dados: ${copyData ? `${dataFiles.length} arquivos (${mb(dataFiles)} MB) de ${dados}` : 'não copiados (--sem-dados)'}`);
  log(`[instalar] Destino: ${destino}`);
  if (opts.ensaio) { log('[instalar] Ensaio: nada foi copiado.'); return { ok: true, ensaio: true, destino, appFiles: appFiles.length, dataFiles: dataFiles.length }; }

  fs.mkdirSync(destino, { recursive: true });
  copyList(app, destino, appFiles);
  verify(destino, appFiles);
  log('[instalar] App copiado e conferido.');

  if (copyData) {
    const tmp = path.join(destino, 'data.copiando');
    fs.rmSync(tmp, { recursive: true, force: true }); // sobra de uma tentativa anterior, nunca os dados de verdade
    copyList(dados, tmp, dataFiles);
    verify(tmp, dataFiles);
    if (fs.existsSync(destData)) fs.rmdirSync(destData); // só chega aqui vazia (conferido acima)
    fs.renameSync(tmp, destData);
    log('[instalar] Dados copiados e conferidos. A pasta do projeto continua intacta.');
  }
  const exe = path.join(destino, APP_EXE);
  log(`[instalar] Pronto. Abra ${exe} e use Configurações → Atualizações → Criar atalhos.`);
  return { ok: true, destino, exe, appFiles: appFiles.length, dataFiles: dataFiles.length };
}

if (require.main === module) {
  try { install(parseArgs(process.argv.slice(2))); }
  catch (e) { console.error(`[instalar] ERRO: ${e.message}`); process.exitCode = 1; }
}

module.exports = { install, parseArgs, defaults, listFiles, tasklistPids, DATA_SKIP };
