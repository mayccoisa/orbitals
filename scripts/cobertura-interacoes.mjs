#!/usr/bin/env node
// Toda interação tem teste de unidade? Interação = cada pedido que a tela faz ao app (canal de handle/ipcMain).
// Não procura nome em arquivo de teste: roda a suíte com a cobertura do V8 e vê se as funções que o pedido usa foram
// executadas. São duas contas: o pedido (chama a ação certa, com os dados certos: as tabelas de tests/fork/apoio) e a ação
// por dentro (a função do módulo rodou em algum teste). A dívida conhecida fica em scripts/regressao/interacoes-sem-teste.json e só pode diminuir: interação
// nova sem teste, ou que perdeu o teste, reprova o checar.mjs e portanto a versão (pedido do dono, 24/12/2026).
//
//   cobertura-interacoes.mjs                    roda os testes e confere
//   cobertura-interacoes.mjs --cobertura pasta  usa uma cobertura já gravada (NODE_V8_COVERAGE)
//   cobertura-interacoes.mjs --lista            mostra cada interação sem teste e o que falta executar
//   cobertura-interacoes.mjs --gravar           regrava a dívida (só aceita diminuir; --aceitar-novas para o resto)
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIVIDA = path.join(REPO, 'scripts', 'regressao', 'interacoes-sem-teste.json');
const APOIO = path.join(REPO, 'tests', 'fork', 'apoio');
const TABELAS = { 'main/fork/index.js': 'pedidos-da-tela.json', 'main.js': 'pedidos-do-main.json', 'main/updateflow.js': 'pedidos-do-main.json' };
const rel = f => path.relative(REPO, f).replace(/\\/g, '/');

function analisador() {
  const req = createRequire(path.join(REPO, 'scripts', 'lint', 'package.json'));
  const acorn = req('acorn'), { KEYS } = req('eslint-visitor-keys');
  const andar = (n, f) => {
    if (!n || typeof n.type !== 'string' || f(n) === false) return;
    for (const k of KEYS[n.type] || []) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => andar(x, f)); else andar(v, f); }
  };
  return { andar, ler: src => acorn.parse(src, { ecmaVersion: 'latest', allowHashBang: true, allowReturnOutsideFunction: true }) };
}

const eFuncao = n => !!n && /Function/.test(n.type);
const nomeDe = c => (c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '');

// O que um arquivo registra, importa e define
export function lerArquivo(arquivo, src, { andar, ler }, existe = fs.existsSync) {
  const info = { arquivo, canais: [], modulos: new Map(), soltas: new Map(), locais: new Map(), apelidos: new Map(), embrulhadas: new Map() };
  const arvore = ler(src);
  const alvo = pedido => {
    if (!/^\.{1,2}\//.test(pedido)) return '';
    const base = path.resolve(path.dirname(arquivo), pedido);
    return [base, base + '.js', path.join(base, 'index.js')].find(f => /\.js$/.test(f) && existe(f)) || '';
  };
  const pedidoDe = n => (n && n.type === 'CallExpression' && n.callee.name === 'require' && n.arguments[0] && typeof n.arguments[0].value === 'string' ? alvo(n.arguments[0].value) : '');
  andar(arvore, n => {
    if (n.type === 'VariableDeclarator' && n.init) {
      const mod = pedidoDe(n.init);
      if (mod && n.id.type === 'Identifier') info.modulos.set(n.id.name, mod);
      if (mod && n.id.type === 'ObjectPattern') for (const p of n.id.properties) if (p.key && p.value) info.soltas.set(p.value.name || (p.value.left && p.value.left.name), { mod, nome: p.key.name });
      if (n.id.type === 'Identifier' && eFuncao(n.init)) info.locais.set(n.id.name, n.init);
      // apagar = naLixeira(async function () {}): a função não tem nome, então vale a posição dela no arquivo
      const dentro = n.id.type === 'Identifier' && n.init.type === 'CallExpression' && n.init.arguments.find(eFuncao);
      if (dentro && !dentro.id) info.embrulhadas.set(n.id.name, dentro.start);
    }
    if (n.type === 'FunctionDeclaration' && n.id) info.locais.set(n.id.name, n);
    if (n.type === 'Property' && n.key && n.key.name && n.value && n.value.type === 'Identifier' && n.value.name !== n.key.name) info.apelidos.set(n.key.name, n.value.name);
  });
  // x = createX(...): os métodos de x moram no módulo que exporta createX
  andar(arvore, n => {
    const [nome, valor] = n.type === 'VariableDeclarator' ? [n.id.name, n.init] : n.type === 'AssignmentExpression' ? [n.left.name, n.right] : [];
    if (!nome || !valor || eFuncao(valor) || info.modulos.has(nome)) return;
    andar(valor, c => {
      if (c.type !== 'CallExpression' || info.modulos.has(nome)) return;
      const naHora = c.callee.type === 'MemberExpression' && pedidoDe(c.callee.object); // sobDemanda(() => require('./x').createX())
      if (naHora) { info.modulos.set(nome, naHora); return false; }
      const solta = c.callee.type === 'Identifier' && info.soltas.get(c.callee.name);
      const mod = solta ? solta.mod : c.callee.type === 'MemberExpression' && info.modulos.get(c.callee.object.name);
      if (mod && /^create|^init/.test(nomeDe(c.callee))) info.modulos.set(nome, mod);
    });
  });
  andar(arvore, n => {
    if (n.type !== 'CallExpression' || !n.arguments[1] || !n.arguments[0] || typeof n.arguments[0].value !== 'string') return;
    const c = n.callee, dono = c.type === 'MemberExpression' ? c.object.name : '';
    if ((c.type === 'Identifier' && /^(handle|h)$/.test(c.name)) || (dono === 'ipcMain' && /^(handle|on)$/.test(nomeDe(c)))) info.canais.push({ canal: n.arguments[0].value, corpo: n.arguments[1], linha: src.slice(0, n.start).split('\n').length });
  });
  return info;
}

// modsCloud().upload(): a função do próprio arquivo que cria ou devolve o módulo
function moduloNaHora(info, dono, { andar }) {
  const fn = dono.type === 'CallExpression' && dono.callee.type === 'Identifier' && info.locais.get(dono.callee.name);
  let achou = '';
  if (fn) andar(fn, n => { if (n.type === 'Identifier' && !achou && info.modulos.has(n.name)) achou = info.modulos.get(n.name); });
  return achou;
}
// Funções de módulo que o corpo de uma interação alcança, passando pelas funções do próprio arquivo
export function usadas(info, corpo, an) {
  const { andar } = an;
  const achadas = new Map(), vistos = new Set();
  const entrar = (no, fundo) => andar(no, n => {
    if (n.type === 'Identifier' && !vistos.has(n.name) && info.locais.has(n.name) && fundo < 3) { vistos.add(n.name); entrar(info.locais.get(n.name), fundo + 1); }
    const c = n.type === 'CallExpression' ? n.callee : null;
    if (!c) return;
    if (c.type === 'Identifier' && info.soltas.has(c.name)) { const s = info.soltas.get(c.name); achadas.set(`${rel(s.mod)}#${s.nome}`, s); }
    const naHora = c.type === 'MemberExpression' && !c.computed && moduloNaHora(info, c.object, an);
    if (naHora) { achadas.set(`${rel(naHora)}#${c.property.name}`, { mod: naHora, nome: c.property.name }); return; }
    if (c.type === 'MemberExpression' && !c.computed && info.modulos.has(c.object.name)) { const s = { mod: info.modulos.get(c.object.name), nome: c.property.name }; achadas.set(`${rel(s.mod)}#${s.nome}`, s); }
  });
  entrar(corpo, 0);
  return [...achadas.values()];
}

// Nomes das funções que rodaram em cada arquivo
export function executadas(pasta) {
  const por = new Map();
  for (const f of fs.readdirSync(pasta).filter(n => n.endsWith('.json'))) {
    let r; try { r = JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8')).result; } catch { continue; } // processo de teste morto no meio da gravação
    for (const s of r || []) {
      if (!s.url.startsWith('file:') || s.url.includes('node_modules')) continue;
      const chave = fileURLToPath(s.url).toLowerCase();
      if (!por.has(chave)) por.set(chave, new Set());
      for (const fn of s.functions) if (fn.ranges[0].count > 0) por.get(chave).add(fn.functionName ? fn.functionName.replace(/^(get|set|async) /, '') : '@' + fn.ranges[0].startOffset);
    }
  }
  return por;
}

export function conferir(pasta) {
  const an = analisador(), rodou = executadas(pasta), cache = new Map();
  const abrir = f => { if (!cache.has(f)) cache.set(f, lerArquivo(f, fs.readFileSync(f, 'utf8'), an)); return cache.get(f); };
  const foi = ({ mod, nome }) => {
    const nomes = rodou.get(mod.toLowerCase());
    return !!nomes && (nomes.has(nome) || nomes.has(abrir(mod).apelidos.get(nome)) || nomes.has('@' + abrir(mod).embrulhadas.get(nome)));
  };
  const lista = [], tabelas = {}; // proprios: pedido que não cabe em linha e tem teste escrito à mão
  for (const [f, n] of Object.entries(TABELAS)) { const t = JSON.parse(fs.readFileSync(path.join(APOIO, n), 'utf8')); tabelas[f] = { ...t.pedidos }; for (const c of Object.keys(t.proprios || {})) tabelas[f][c] = { chama: [] }; }
  for (const f of ['main.js', 'main/updateflow.js', 'main/fork/index.js', 'main/fork/idioma.js'].map(x => path.join(REPO, x))) {
    const info = abrir(f);
    for (const c of info.canais) {
      // a tabela de pedidos diz o que foi chamado de fato; o resto sai da leitura do código
      const linha = tabelas[rel(f)] && tabelas[rel(f)][c.canal];
      const u = usadas(info, c.corpo, an).filter(x => !linha || linha.chama.some(([n]) => n.endsWith('.' + x.nome))), falta = u.filter(x => !foi(x));
      const dentro = rodou.get(f.toLowerCase());
      const direto = !tabelas[rel(f)] && !!dentro && dentro.has('@' + c.corpo.start); // a própria função do pedido rodou
      lista.push({ canal: c.canal, onde: `${rel(f)}:${c.linha}`, usa: u.length, falta: falta.map(x => `${rel(x.mod)}#${x.nome}`), pedido: !!linha, ok: direto || !!linha || (!falta.length && u.length > 0), dentro: direto || !falta.length });
    }
  }
  return lista;
}

export function comparar(lista, divida) {
  const sem = [...new Set(lista.filter(i => !i.ok).map(i => i.canal))], conhecidas = new Set(divida);
  return { sem, novas: sem.filter(c => !conhecidas.has(c)), pagas: divida.filter(c => !sem.includes(c)) };
}
export const lerDivida = () => { try { return JSON.parse(fs.readFileSync(DIVIDA, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; return { pedidos: [], acoes: [] }; } };

function principal() {
  const args = process.argv.slice(2), i = args.indexOf('--cobertura');
  let pasta = i >= 0 ? args[i + 1] : '', minha = false;
  if (!pasta) {
    pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-cobertura-'));
    const dir = path.join(REPO, 'tests', 'fork');
    spawnSync(process.execPath, ['--test', '--test-reporter=dot', ...fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).map(f => path.join(dir, f))], { cwd: REPO, env: { ...process.env, NODE_V8_COVERAGE: pasta }, stdio: 'ignore', windowsHide: true });
    minha = true;
  }
  const lista = conferir(pasta), divida = lerDivida();
  if (minha) fs.rmSync(pasta, { recursive: true, force: true }); // ~60 MB
  const pedido = comparar(lista, divida.pedidos), acao = comparar(lista.map(x => ({ canal: x.canal, ok: x.dentro })), divida.acoes);
  if (args.includes('--lista')) for (const x of lista.filter(y => !y.ok || !y.dentro)) console.log(`${x.canal}\t${x.onde}\t${x.ok ? 'pedido testado' : 'pedido SEM teste'}\tnunca rodou: ${x.falta.join(', ') || '-'}`);
  const novas = [...pedido.novas.map(c => `${c} (o pedido)`), ...acao.novas.map(c => `${c} (a ação por dentro)`)];
  console.log(`${lista.length} interações · ${lista.length - pedido.sem.length} com o pedido testado · ${lista.length - acao.sem.length} com a ação por dentro testada · ${novas.length} nova(s) sem teste`);
  for (const c of novas.slice(0, 40)) console.log(`  sem teste: ${c}`);
  if (pedido.pagas.length + acao.pagas.length) console.log(`  ${pedido.pagas.length + acao.pagas.length} ganhou(aram) teste: rode --gravar para baixar a dívida`);
  if (args.includes('--gravar') && (!novas.length || args.includes('--aceitar-novas'))) {
    fs.writeFileSync(DIVIDA, JSON.stringify({ sobre: 'O que ainda não tem teste de unidade. Só diminui; regravar com cobertura-interacoes.mjs --gravar.', pedidos: pedido.sem.sort(), acoes: acao.sem.sort() }, null, 1) + '\n');
    console.log(`dívida gravada: ${pedido.sem.length} pedido(s), ${acao.sem.length} ação(ões)`); return;
  }
  process.exit(novas.length ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
