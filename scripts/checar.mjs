#!/usr/bin/env node
// Checagem rápida do Orbitals: um comando, o nome do que falhou e o tempo de cada etapa.
// Nasceu porque a verificação da 1.13 levou quase 1 hora, quase toda em repetir medida com ruído (30/11/2026).
//
//   checar.mjs            a cada mudança (~30 s): sintaxe, testes de unidade e régua estática, em paralelo
//   checar.mjs --tela     + roteiro de telas só no(s) tema(s) que a mudança tocou
//   checar.mjs --versao   uma vez por versão: confere a CPU parada, régua completa e roteiro nos dois temas
//
// Opções: --forcar (não aborta com a CPU ocupada), --tema padrao|console|todos (força o tema do roteiro).
// O log completo de cada etapa fica numa pasta temporária; a tela mostra só o resumo.
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NODE = path.join(REPO, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const args = process.argv.slice(2);
const modo = args.includes('--versao') ? 'versao' : args.includes('--tela') ? 'tela' : 'rapido';
const forcar = args.includes('--forcar');
const temaForcado = (() => { const i = args.indexOf('--tema'); return i >= 0 ? args[i + 1] : null; })();
const LOGS = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-checar-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Rodam separados do resto da suíte (ver testes())
const TEMPO_REAL = ['activity.test.js', 'launch-and-guide.test.js'];
// Falha que já existia e tem dono (motivo, data e fatia que corrige). Vazia desde 22/12/2026; qualquer falha é nova.
const TESTES_CONHECIDOS = [];

const resumo = [];
const etapa = async (nome, fn) => {
  const t0 = Date.now();
  let r;
  try { r = await fn(); } catch (e) { r = { ok: false, linha: 'erro: ' + e.message }; }
  r.tempo = ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  r.nome = nome;
  resumo.push(r);
  console.log(`${r.ok ? 'ok   ' : 'FALHA'}  ${nome} (${r.tempo}): ${r.linha}`);
  for (const d of r.detalhes || []) console.log(`         - ${d}`);
  return r;
};

// roda um processo com o Node do Electron e guarda a saída no log
function rodar(nome, argv, { node = true, ambiente = {} } = {}) {
  const env = { ...process.env, ...ambiente };
  if (node) env.ELECTRON_RUN_AS_NODE = '1'; else delete env.ELECTRON_RUN_AS_NODE;
  const log = path.join(LOGS, nome + '.log');
  return new Promise(resolve => {
    const p = spawn(NODE, argv, { cwd: REPO, env, windowsHide: true });
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { out += d; });
    p.on('error', e => { out += '\n' + e.message; });
    p.on('close', code => { fs.writeFileSync(log, out); resolve({ code, out, log }); });
  });
}

// ---------- sintaxe: um processo só, sem subir um Node por arquivo ----------
function sintaxe() {
  const andar = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? andar(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
  const arquivos = [...andar(path.join(REPO, 'main', 'fork')), ...andar(path.join(REPO, 'renderer', 'fork')), path.join(REPO, 'main.js'),
    ...fs.readdirSync(REPO).filter(f => /^preload.*\.js$/.test(f)).map(f => path.join(REPO, f))].filter(f => f.endsWith('.js'));
  const erros = [];
  for (const f of arquivos) {
    const src = fs.readFileSync(f, 'utf8').replace(/^#!.*/, '');
    const cjs = !f.includes(`${path.sep}renderer${path.sep}`);
    try { new vm.Script(cjs ? `(function (exports, require, module, __filename, __dirname) {${src}\n})` : src, { filename: f }); }
    catch (e) { erros.push(`${path.relative(REPO, f)}: ${e.message}`); }
  }
  return { ok: !erros.length, linha: erros.length ? `${erros.length} arquivo(s) com erro de sintaxe` : `${arquivos.length} arquivos sem erro`, detalhes: erros };
}

// ---------- lint (variável que não existe, chave duplicada, código morto) ----------
// O `shelf is not defined` da aba Memory Card passou três versões escondido num catch: nem teste
// nem roteiro pegaram. Aqui ele reprova antes de abrir o app. Config em scripts/lint.
async function lint() {
  const bin = path.join(REPO, 'scripts', 'lint', 'node_modules', 'eslint', 'bin', 'eslint.js');
  if (!fs.existsSync(bin)) return { ok: false, linha: 'ESLint não instalado: rode npm ci --prefix scripts/lint' };
  const { out, log } = await rodar('lint', [bin, '-c', path.join('scripts', 'lint', 'eslint.config.mjs'), '-f', 'json', 'main/fork', 'renderer/fork', 'tests/fork']);
  let res;
  try { res = JSON.parse(out.slice(out.indexOf('['))); } catch { return { ok: false, linha: `não rodou (log: ${log})` }; }
  const achados = res.flatMap(f => f.messages.map(m => `${path.relative(REPO, f.filePath)}:${m.line} ${m.ruleId || 'erro'}: ${m.message}`));
  return { ok: !achados.length, linha: achados.length ? `${achados.length} achado(s) em ${res.filter(f => f.messages.length).length} arquivo(s)` : `${res.length} arquivos sem achado`, detalhes: achados };
}

// ---------- testes de unidade ----------
// Junto da suíte sai a cobertura que diz se toda interação da tela tem teste (interacoes(), pedido do dono, 24/12/2026)
const COBERTURA = path.join(LOGS, 'cobertura');
async function testes() {
  const ambiente = { NODE_V8_COVERAGE: COBERTURA };
  fs.rmSync(COBERTURA, { recursive: true, force: true });
  const arquivos = fs.readdirSync(path.join(REPO, 'tests', 'fork')).filter(f => f.endsWith('.test.js')).map(f => path.join('tests', 'fork', f));
  // Os que pausam e fecham um processo de verdade contam segundos: junto com a suíte toda, a listagem de processos do
  // Windows demora mais que o prazo deles. Rodam depois, um por vez.
  const reais = arquivos.filter(f => TEMPO_REAL.includes(path.basename(f)));
  const a = await rodar('testes', ['--test', '--test-reporter=tap', ...arquivos.filter(f => !reais.includes(f))], { ambiente });
  const b = await rodar('testes-processo', ['--test', '--test-concurrency=1', '--test-reporter=tap', ...reais], { ambiente });
  const out = `${a.out}\n${b.out}`, log = `${a.log}, ${b.log}`;
  const naoOk = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(m => m[1].trim()))];
  // Teste marcado `todo` sai como "not ok … # TODO", mas o node --test não o conta como falha: é pendência anotada, e aparece no resumo.
  const pendentes = naoOk.filter(n => /\s# TODO\b/.test(n));
  const falhas = naoOk.filter(n => !pendentes.includes(n));
  const novas = falhas.filter(n => !TESTES_CONHECIDOS.some(re => re.test(n)));
  const conta = (o, k) => { const m = o.match(new RegExp(`^# ${k} (\\d+)`, 'm')); return m ? +m[1] : 0; };
  const num = k => conta(a.out, k) + conta(b.out, k);
  if (!conta(a.out, 'tests') || !conta(b.out, 'tests')) return { ok: false, linha: `não rodou (log: ${log})` };
  return { ok: !novas.length, linha: `${num('pass')}/${num('tests')} passaram; ${falhas.length - novas.length} falha(s) conhecida(s), ${novas.length} nova(s)${pendentes.length ? `, ${pendentes.length} pendente(s) (todo)` : ''}`, detalhes: [...novas.map(n => 'nova: ' + n), ...pendentes.map(n => 'pendente: ' + n)] };
}

async function interacoes() {
  const { code, out, log } = await rodar('interacoes', [path.join('scripts', 'cobertura-interacoes.mjs'), '--cobertura', COBERTURA]);
  fs.rmSync(COBERTURA, { recursive: true, force: true }); // ~60 MB
  const linhas = out.trim().split(/\r?\n/), linha = linhas.find(l => /interações ·/.test(l));
  return { ok: code === 0 && !!linha, linha: linha || `não rodou (log: ${log})`, detalhes: linhas.filter(l => /sem teste: /.test(l)).map(l => l.trim()) };
}

// ---------- régua ----------
const git = a => new Promise(res => execFile('git', a, { cwd: REPO, windowsHide: true, maxBuffer: 1 << 24 }, (e, out) => res(e ? '' : out)));
const mergeBase = (async () => (await git(['merge-base', 'HEAD', 'main'])).trim())();
function lerTabela(out) {
  return out.split(/\r?\n/).filter(l => /\s(estourou|piorou|sem medida)\s*$/.test(l)).map(l => { const c = l.trim().split(/\s{2,}/); return { chave: c[0], linha: c.join(' · ') }; });
}
// a régua estática da main (tamanho dos arquivos, ~2 s): separa "esta mudança piorou" de "já estava assim na main",
// porque a linha de base do orcamento.json é antiga e várias métricas já reprovam nela
async function estaticoDaMain() {
  const base = await mergeBase;
  if (!base) return null;
  const dir = fs.mkdtempSync(path.join(LOGS, 'main-'));
  const tar = path.join(LOGS, 'main.tar');
  await git(['archive', '--format=tar', base, 'renderer', 'main.js', 'scripts/perf', '-o', tar]);
  // caminhos relativos: o tar do Git Bash lê "C:" como nome de máquina
  await new Promise((res, rej) => execFile('tar', ['-xf', path.basename(tar), '-C', path.basename(dir)], { cwd: LOGS, windowsHide: true }, e => e ? rej(e) : res()));
  const json = path.join(LOGS, 'regua-main.json');
  await rodar('regua-main', [path.join(dir, 'scripts', 'perf', 'medir.mjs'), '--so', 'estatico', '--json', json]);
  return JSON.parse(fs.readFileSync(json, 'utf8')).valores;
}
async function regua(grupo) {
  const json = path.join(LOGS, `regua-${grupo || 'completa'}.json`);
  const [{ code, out, log }, main] = await Promise.all([
    rodar(`regua-${grupo || 'completa'}`, ['scripts/perf/medir.mjs', ...(grupo ? ['--so', grupo] : []), '--json', json]),
    grupo === 'estatico' || !grupo ? estaticoDaMain().catch(e => { console.warn(`         régua da main não rodou: ${e.message}`); return null; }) : null,
  ]);
  if (/ABORTADO/.test(out)) return { ok: false, linha: out.split(/\r?\n/).find(l => /ABORTADO/.test(l)) };
  const avisos = (out.split(/\navisos:\n/)[1] || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 6);
  let valores;
  try { valores = JSON.parse(fs.readFileSync(json, 'utf8')).valores; } catch (e) { return { ok: false, linha: `sem resultado (${e.message}; log: ${log})` }; }
  const ruins = lerTabela(out);
  // igual ou menor que na main (folga de 0,1 KB do arredondamento) = já era assim
  const antiga = r => main && typeof main[r.chave] === 'number' && typeof valores[r.chave] === 'number' && valores[r.chave] <= main[r.chave] + 0.1;
  // só a parte estática dá para medir na main sem subir o app; boot, interação e parado comparam com o orcamento.json
  const estatica = r => main && r.chave in main;
  const novas = ruins.filter(r => estatica(r) && !antiga(r)), antigas = ruins.filter(antiga), fora = ruins.filter(r => !estatica(r));
  const n = Object.keys(valores).length;
  const ok = code === 0 || (main != null && !novas.length && !fora.length);
  const partes = [novas.length && `${novas.length} piorou(aram) nesta mudança`, fora.length && `${fora.length} fora do orçamento (compare com o relatório da versão anterior)`, antigas.length && `${antigas.length} já reprovava(m) na main`].filter(Boolean);
  return {
    ok,
    linha: !ruins.length ? `${n} métricas dentro do orçamento` : partes.join('; '),
    detalhes: [...novas.map(r => 'piorou: ' + r.linha), ...fora.map(r => 'fora: ' + r.linha), ...(antigas.length ? [`já reprovavam na main: ${antigas.map(r => r.chave).join(', ')}`] : []), ...avisos.map(a => 'aviso: ' + a)],
  };
}

// ---------- roteiro de telas ----------
function alterados() {
  return (async () => {
    const base = await mergeBase;
    const listas = await Promise.all([base ? git(['diff', '--name-only', base]) : '', git(['ls-files', '--others', '--exclude-standard'])]);
    return [...new Set(listas.join('\n').split(/\r?\n/).filter(Boolean))];
  })();
}
async function temaDoRoteiro() {
  if (temaForcado) return temaForcado;
  if (modo === 'versao') return 'todos';
  const tela = (await alterados()).filter(f => /^(renderer\/|main\.js$|preload)/.test(f));
  if (!tela.length) return null;
  return tela.every(f => /console/i.test(f)) ? 'console' : 'todos';
}
function lerRoteiro(out) {
  const casos = out.split(/\r?\n/).filter(l => /\s{2}falha nova\s{2}/.test(l));
  return { novas: casos.map(l => l.split(/\s{2,}/)[0].trim()), linhas: casos.map(l => l.replace(/\s{2,}/g, ' · ').trim()), fim: (out.match(/^\d+ casos · .*$/m) || [''])[0] };
}
async function roteiro(tema) {
  const r1 = await rodar('roteiro', ['scripts/regressao/rodar.mjs', '--tema', tema], { node: true });
  let a = lerRoteiro(r1.out);
  if (!a.fim) return { ok: false, linha: `não terminou (log: ${r1.log})` };
  const instaveisJa = r1.out.split(/\r?\n/).filter(l => /\s{2}instável\s{2}/.test(l)).map(l => 'instável (firmar o caso): ' + l.split(/\s{2,}/)[0].trim());
  if (!a.novas.length) return { ok: true, linha: a.fim.replace(/ · telas em .*/, ''), detalhes: instaveisJa };
  // falha solta que some ao repetir é instabilidade, não regressão: repete só esses casos, uma vez, sozinho
  console.log(`         ${a.novas.length} falha(s) nova(s): repetindo só esses casos (${a.novas.join(', ')})`);
  const r2 = await rodar('roteiro-repeticao', ['scripts/regressao/rodar.mjs', '--tema', 'todos', '--caso', a.novas.join(',')]);
  const b = lerRoteiro(r2.out);
  const instaveis = a.novas.filter(id => !b.novas.includes(id));
  return {
    ok: !b.novas.length && !!b.fim,
    linha: `${a.fim.replace(/ · telas em .*/, '')}; depois de repetir: ${b.novas.length} falha(s) nova(s)`,
    detalhes: [...b.linhas.map(l => 'nova: ' + l), ...instaveis.map(id => `instável (passou ao repetir): ${id}`)],
  };
}

// ---------- testes da mudança: desenvolvimento puxado por teste de módulo ----------
// Lógica mora em módulo puro (main/fork/*.js, renderer/fork/**/*-rules.js, renderer/fork/util/) e tem teste em
// tests/fork que o exercita; a tela só junta as peças. Módulo NOVO sem teste reprova; módulo ALTERADO sem teste
// nenhum que o cite vira aviso, para a dívida aparecer em toda checagem.
const MODULO = /^(main\/fork\/[^/]+\.js|main\/fork\/util\/[^/]+\.js|renderer\/fork\/util\/[^/]+\.js|renderer\/fork\/.+-rules\.js)$/;
async function testesDaMudanca() {
  const mudou = (await alterados()).filter(f => MODULO.test(f) && fs.existsSync(path.join(REPO, f)));
  if (!mudou.length) return { ok: true, linha: 'nenhum módulo de lógica mudou' };
  const base = await mergeBase;
  const novos = new Set((base ? await git(['diff', '--name-only', '--diff-filter=A', base]) : '').split(/\r?\n/)
    .concat((await git(['ls-files', '--others', '--exclude-standard'])).split(/\r?\n/)).filter(Boolean));
  const dir = path.join(REPO, 'tests', 'fork');
  const testes = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const semTeste = mudou.filter(f => !testes.includes(path.basename(f, '.js')));
  const faltaNovo = semTeste.filter(f => novos.has(f)), faltaVelho = semTeste.filter(f => !novos.has(f));
  return {
    ok: !faltaNovo.length,
    linha: !semTeste.length ? `${mudou.length} módulo(s) alterado(s), todos com teste` : [faltaNovo.length && `${faltaNovo.length} módulo(s) novo(s) sem teste`, faltaVelho.length && `${faltaVelho.length} alterado(s) sem teste (aviso)`].filter(Boolean).join('; '),
    detalhes: [...faltaNovo.map(f => 'novo sem teste: ' + f), ...faltaVelho.map(f => 'aviso, sem teste: ' + f)],
  };
}

// ---------- CPU: régua com o PC ocupado só gera ruído e repetição ----------
async function cpuOcupada() {
  const soma = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return { tot: a.tot + t, ocioso: a.ocioso + c.times.idle }; }, { tot: 0, ocioso: 0 });
  const a = soma(); await sleep(3000); const b = soma();
  return Math.round(100 * (1 - (b.ocioso - a.ocioso) / (b.tot - a.tot)));
}
function quemOcupa() {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const ps = `Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.Name -notin '_Total','Idle' } | Sort-Object PercentProcessorTime -Descending | Select-Object -First 5 | ForEach-Object { "$($_.Name) $([math]::Round($_.PercentProcessorTime / ${os.cpus().length}))%" }`;
  return new Promise(res => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 30000 }, (e, out) => res(e ? ['(não deu para listar: ' + e.message + ')'] : out.split(/\r?\n/).filter(Boolean))));
}

// ---------- principal ----------
const t0 = Date.now();
console.log(`checagem ${modo === 'versao' ? 'de versão' : modo === 'tela' ? 'com telas' : 'rápida'} · logs em ${LOGS}\n`);

if (modo === 'versao') {
  const cpu = await cpuOcupada();
  if (cpu > 30) { // 30%: o mesmo limite de "máquina carregada" do medir.mjs; com acesso remoto ligado este PC fica em ~20%
    console.log(`A CPU está ${cpu}% ocupada. Com o PC ocupado a régua sai com ruído e vira repetição. O que mais usa agora:`);
    for (const l of await quemOcupa()) console.log('  ' + l);
    if (!forcar) { console.log('\nFeche o que puder (recompilação, download, jogo) e rode de novo, ou use --forcar.'); process.exit(3); }
  }
  console.log(`CPU ${cpu}% ocupada. A régua e o roteiro levam ~10 min: não mexa no mouse nem no teclado até o fim.\n`);
}

// rápido: as três partes não competem entre si de forma que mude o resultado, então rodam juntas
await Promise.all([etapa('sintaxe', async () => sintaxe()), etapa('lint', lint), etapa('testes de unidade', testes), etapa('testes da mudança', testesDaMudanca), etapa('régua estática', () => regua('estatico'))]);

await etapa('interações com teste', interacoes);

if (modo !== 'rapido') {
  const tema = await temaDoRoteiro();
  // a régua mede tempo: roda sozinha, nunca junto do roteiro
  if (modo === 'versao') await etapa('régua completa (boot, interação, parado)', () => regua(null));
  if (tema) await etapa(`roteiro de telas (${tema})`, () => roteiro(tema));
  else console.log('—      roteiro de telas: a mudança não toca tela (renderer/, main.js, preload); pulado');
}

const falhou = resumo.filter(r => !r.ok);
console.log(`\n${falhou.length ? `FALHOU: ${falhou.map(r => r.nome).join(', ')}` : 'TUDO OK'} · ${((Date.now() - t0) / 1000).toFixed(0)} s no total`);
process.exit(falhou.length ? 1 : 0);
