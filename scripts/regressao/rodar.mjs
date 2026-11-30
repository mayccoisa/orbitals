// Roteiro de regressão de input do Orbitals Game, percorrendo scripts/regressao/mapa.json por CDP.
// Uso: node scripts/regressao/rodar.mjs [--tema padrao|console|todos] [--caso id[,id...]] [--telas pasta] [--diag]
// --caso aceita uma lista separada por vírgula e roda na ordem do mapa; --diag imprime o estado do foco depois do zerar.
// Sobe o app com dados isolados (pasta em os.tmpdir, via ORBITALS_DATA_DIR), porta CDP 9334, envia teclas reais
// por Input.dispatchKeyEvent, confere a asserção de cada caso, grava um PNG por caso e fecha pela porta (Browser.close).
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { docEmDia } from './gerar-doc.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, '..', '..');
const PORTA = 9334;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const args = process.argv.slice(2);
const opt = (nome, padrao) => { const i = args.indexOf('--' + nome); return i >= 0 && args[i + 1] ? args[i + 1] : padrao; };
const temaArg = opt('tema', 'todos');
const casoArg = opt('caso', '');
const telas = path.resolve(opt('telas', path.join(os.tmpdir(), 'orbitals-regressao-telas')));
if (!['padrao', 'console', 'todos'].includes(temaArg)) { console.error('--tema deve ser padrao, console ou todos'); process.exit(2); }

// Guarda: sem o hook ORBITALS_DATA_DIR o app gravaria no data\ do dono.
const mainJs = fs.readFileSync(path.join(REPO, 'main.js'), 'utf8');
if (!mainJs.includes('process.env.ORBITALS_DATA_DIR')) { console.error('main.js não tem o hook ORBITALS_DATA_DIR: abortado para não tocar o data\\ real.'); process.exit(2); }
const EXE = path.join(REPO, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
if (!fs.existsSync(EXE)) { console.error('Electron não encontrado em', EXE); process.exit(2); }

const mapa = JSON.parse(fs.readFileSync(path.join(AQUI, 'mapa.json'), 'utf8'));
const docDesatualizado = !docEmDia();
if (docDesatualizado) console.warn('AVISO: docs/MAPA-INTERACOES.md está desatualizado em relação ao mapa.json. Rode: node scripts/regressao/gerar-doc.mjs');
const casoIds = casoArg ? casoArg.split(',').map(x => x.trim()).filter(Boolean) : [];
const diag = args.includes('--diag');
const casos = mapa.casos.filter(c => (temaArg === 'todos' || c.tema === temaArg) && (!casoIds.length || casoIds.includes(c.id)));
if (!casos.length) { console.error('Nenhum caso para esse filtro.'); process.exit(2); }
fs.mkdirSync(telas, { recursive: true });

// ---------- pasta de dados isolada ----------
const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-regressao-'));
if (/[\\/](dev-)?data$/i.test(dados) || dados.startsWith(REPO)) { console.error('Pasta isolada inválida:', dados); process.exit(2); }
const seed = path.join(REPO, 'scripts', 'dev-seed.js');
if (fs.existsSync(seed)) execFileSync(process.execPath, [seed, dados], { stdio: 'ignore' });
function gravarTema(tema) {
  const f = path.join(dados, 'config.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  cfg.setupDone = true;
  cfg.ui = Object.assign({}, cfg.ui, { forkTheme: tema, startFullscreen: false, autoCovers: false, autoManuals: false });
  fs.writeFileSync(f, JSON.stringify(cfg, null, 2));
}

// ---------- CDP ----------
async function alvos() { return (await fetch(`http://127.0.0.1:${PORTA}/json`)).json(); }
async function portaLivre() { try { await fetch(`http://127.0.0.1:${PORTA}/json/version`); return false; } catch { return true; } }
function conectar(url) {
  const ws = new WebSocket(url);
  let seq = 0;
  const pend = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  const aberto = new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const send = (method, params = {}) => new Promise(r => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  return { aberto, send, fechar: () => { try { ws.close(); } catch {} } };
}
async function sessao(re) {
  const p = (await alvos()).find(t => t.type === 'page' && re.test(t.url));
  if (!p) return null;
  const s = conectar(p.webSocketDebuggerUrl);
  await s.aberto;
  return s;
}
async function avaliar(s, expr) {
  const m = await s.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  const r = m.result || {};
  if (r.exceptionDetails) return { erro: (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text || '').split('\n')[0] };
  return { valor: r.result && 'value' in r.result ? r.result.value : undefined };
}

// Teclas reais: rawKeyDown/keyDown + keyUp com código virtual, como o teclado de verdade.
const TECLAS = {
  ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'],
  Enter: [13, 'Enter', '\r'], Escape: [27, 'Escape'], Backspace: [8, 'Backspace'], Home: [36, 'Home'],
  PageUp: [33, 'PageUp'], PageDown: [34, 'PageDown'], Tab: [9, 'Tab']
};
async function tecla(s, k) {
  let vk, code, text;
  if (TECLAS[k]) [vk, code, text] = TECLAS[k];
  else if (/^[a-z]$/i.test(k)) { vk = k.toUpperCase().charCodeAt(0); code = 'Key' + k.toUpperCase(); text = k.toLowerCase(); k = k.toLowerCase(); }
  else throw new Error('tecla desconhecida: ' + k);
  const base = { key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
  await s.send('Input.dispatchKeyEvent', text ? { type: 'keyDown', ...base, text, unmodifiedText: text } : { type: 'rawKeyDown', ...base });
  await s.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

// ---------- passos ----------
// Passo: { tecla, botao } envia a tecla; { js } avalia na página (preparo); { esperar } em ms;
// { ateQue, tecla, max } aperta a tecla até a expressão ficar verdadeira (input real, alvo decidido no DOM).
async function passo(s, p) {
  if (p.esperar) { await sleep(p.esperar); return null; }
  if (p.js) { const r = await avaliar(s, p.js); await sleep(p.pausa || 250); return r.erro ? 'preparo falhou: ' + r.erro : null; }
  if (p.ateQue) {
    for (let i = 0; i < (p.max || 12); i++) {
      const r = await avaliar(s, p.ateQue);
      if (r.valor === true) return null;
      await tecla(s, p.tecla);
      await sleep(p.pausa || 320);
    }
    const r = await avaliar(s, p.ateQue);
    return r.valor === true ? null : `não chegou em ${p.ateQue} apertando ${p.tecla}`;
  }
  if (p.tecla) { await tecla(s, p.tecla); await sleep(p.pausa || 420); if (diag) console.log(`  [diag]   ${p.tecla}: ${JSON.stringify((await avaliar(s, ESTADO)).valor.fxFocus).slice(0, 60)}`); return null; }
  return 'passo sem ação: ' + JSON.stringify(p);
}
async function conferir(s, espera) {
  for (const a of espera) {
    let r = null;
    for (let i = 0; i < (a.tentativas || 6); i++) { // a interface anima: dá até ~1,5 s para a asserção assentar
      r = await avaliar(s, a.js);
      if (!r.erro && JSON.stringify(r.valor) === JSON.stringify(a.igual)) break;
      await sleep(250);
    }
    if (r.erro) return `${a.descricao}: erro ao avaliar (${r.erro})`;
    if (JSON.stringify(r.valor) !== JSON.stringify(a.igual)) return `${a.descricao}: esperava ${JSON.stringify(a.igual)}, veio ${JSON.stringify(r.valor)}`;
  }
  return null;
}

// Volta ao ponto zero entre casos: fecha as camadas e o perfil do jogo, devolve o tema da rodada.
function zerar(tema) {
  return `(async () => {
    if (window.FORK_MODAL) FORK_MODAL.closeAll();
    // 1.15 (Modo Desktop D1): o app sempre abre no Console; o tema da rodada vai também para a config em memória,
    // senão quem relê ui.forkTheme no meio de um caso volta para o Console
    const cfgMem = window.BS_FORK_BRIDGE && BS_FORK_BRIDGE.getConfig && BS_FORK_BRIDGE.getConfig();
    if (cfgMem && cfgMem.ui) cfgMem.ui.forkTheme = '${tema}';
    if (window.FORK_HUB && FORK_HUB.getTheme() !== '${tema}') await FORK_HUB.setTheme('${tema}', false);
    return true;
  })()`;
}

const ESTADO = `(() => { const a = document.activeElement, fx = document.querySelector('.fx-focus'); return { secao: window.FORK_CONSOLE && FORK_CONSOLE.isMounted() ? FORK_CONSOLE.getSection() : null, fxFocus: fx && (fx.getAttribute('data-fx-id') || fx.className), ativo: a && (a.getAttribute('data-fx-id') || a.className || a.tagName), camadas: document.querySelectorAll('.fk-modal-backdrop').length }; })()`;

async function subir(tema) {
  if (!(await portaLivre())) throw new Error(`porta ${PORTA} ocupada: feche a instância que está nela`);
  gravarTema(tema);
  const env = { ...process.env, ORBITALS_DATA_DIR: dados };
  delete env.ELECTRON_RUN_AS_NODE; // the runner itself may run on Electron's Node; the app must not
  spawn(EXE, ['.', '--windowed', `--remote-debugging-port=${PORTA}`], { cwd: REPO, env, stdio: 'ignore', detached: true }).unref();
  const pronto = tema === 'console'
    ? `!!(window.FORK_HUB && FORK_HUB.getTheme()==='console' && window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && document.querySelector('.fx-focus') && document.querySelector('.fkh-tile[data-row]'))`
    : `!!(window.FORK_HUB && FORK_HUB.getTheme()==='padrao' && !!window.BS_FORK_BRIDGE && document.readyState==='complete')`;
  for (let i = 0; i < 90; i++) {
    await sleep(500);
    try {
      const s = await sessao(/index\.html/);
      if (!s) continue;
      const r = await avaliar(s, pronto);
      if (r.valor === true) { await sleep(2500); return s; }
      s.fechar();
    } catch {}
  }
  throw new Error('o app não ficou pronto em 45 s');
}
async function fechar() {
  try {
    const v = await (await fetch(`http://127.0.0.1:${PORTA}/json/version`)).json();
    const s = conectar(v.webSocketDebuggerUrl);
    await s.aberto;
    s.send('Browser.close');
  } catch {}
  for (let i = 0; i < 20 && !(await portaLivre()); i++) await sleep(500);
}

// ---------- rodada ----------
const linhas = [];
const temas = temaArg === 'todos' ? ['padrao', 'console'] : [temaArg];
for (const tema of temas) {
  const meus = casos.filter(c => c.tema === tema);
  if (!meus.length) continue;
  let s;
  try { s = await subir(tema); }
  catch (e) { for (const c of meus) linhas.push({ id: c.id, res: 'falha nova', motivo: 'boot: ' + e.message }); await fechar(); continue; }
  for (const c of meus) {
    let motivo = null;
    try {
      const z = await avaliar(s, zerar(tema));
      if (z.erro) motivo = 'zerar: ' + z.erro;
      for (const p of c.zerar || []) if (!motivo) motivo = await passo(s, p);
      if (diag) console.log(`  [diag] ${c.id} depois do zerar: ${JSON.stringify((await avaliar(s, ESTADO)).valor)}`);
      for (const p of c.preparo || []) if (!motivo) motivo = await passo(s, p);
      if (diag) console.log(`  [diag] ${c.id} depois do preparo: ${JSON.stringify((await avaliar(s, ESTADO)).valor)}`);
      for (const p of c.entrada || []) if (!motivo) motivo = await passo(s, p);
      if (!motivo) motivo = await conferir(s, c.espera || []);
    } catch (e) { motivo = 'roteiro: ' + e.message; }
    try {
      const shot = await s.send('Page.captureScreenshot', { format: 'png' });
      if (shot.result && shot.result.data) fs.writeFileSync(path.join(telas, `${c.id}.png`), Buffer.from(shot.result.data, 'base64'));
    } catch {}
    const conhecida = c.conhecido === 'falha';
    const res = !motivo ? (conhecida ? 'passou (era falha conhecida)' : 'passou') : (conhecida ? 'falha conhecida' : 'falha nova');
    linhas.push({ id: c.id, res, motivo: motivo ? motivo + (conhecida ? ` | conhecido: ${c.motivoConhecido}` : '') : '' });
    for (const p of c.depois || []) { try { await passo(s, p); } catch {} }
  }
  s.fechar();
  await fechar();
}

const w = Math.max(4, ...linhas.map(l => l.id.length));
console.log(`\n${'caso'.padEnd(w)}  ${'resultado'.padEnd(18)}  motivo`);
for (const l of linhas) console.log(`${l.id.padEnd(w)}  ${l.res.padEnd(18)}  ${l.motivo}`);
const cont = k => linhas.filter(l => l.res === k).length;
console.log(`\n${linhas.length} casos · passou ${cont('passou')} · falha conhecida ${cont('falha conhecida')} · falha nova ${cont('falha nova')} · telas em ${telas}`);
try { fs.rmSync(dados, { recursive: true, force: true }); } catch {}
if (docDesatualizado) console.warn('AVISO: docs/MAPA-INTERACOES.md desatualizado (rode node scripts/regressao/gerar-doc.mjs).');
process.exit(cont('falha nova') ? 1 : 0);
