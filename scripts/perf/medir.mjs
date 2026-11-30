#!/usr/bin/env node
// Roteiro de medição de performance do Orbitals Game.
// Mede quatro grupos (estático, boot, interação e parado), compara com o orcamento.json e imprime a tabela.
// O app sobe com dados isolados numa pasta temporária (ORBITALS_DATA_DIR) e porta CDP 9333.
// Nunca lê nem grava em data\ ou dev-data\ do dono, e fecha a janela só pela porta (Browser.close).
import { spawn, spawnSync, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resumirTrace } from './trace.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, '..', '..');
const ORC = path.join(AQUI, 'orcamento.json');
const PORTA = 9333;
const EXE = process.env.EXE || path.join(REPO, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let instancia = null;

const AJUDA = `Uso: node scripts/perf/medir.mjs [opções]

  --rodadas N        rodadas de boot (padrão 5); o valor de boot é a mediana
  --so GRUPO         só um grupo: estatico | boot | interacao | parado
  --json ARQ         grava o resultado completo em ARQ
  --gravar-base      grava os valores medidos como nova linha de base no orcamento.json.
                     Só rode com pedido explícito do dono: a base é a régua de todo
                     o resto, e mover a base para a entrega passar é apagar o instrumento.
  --obs TEXTO        observação gravada junto da linha de base
  --help             esta ajuda

Situação: ok, estourou (passou do teto) ou piorou (mais de 10% sobre a base;
15% nas métricas de tempo de boot, por causa do ruído medido de ±400 ms).
Métrica cuja linha de base já nasceu acima do teto: o teto vira meta (situação
"acima da meta", não reprova) e só piorar sobre a base reprova (decisão do dono, 23/11/2026).
Código de saída 1 quando alguma métrica estourou ou piorou.`;

// ---------- argumentos ----------
const argv = process.argv.slice(2);
const opt = { rodadas: 5, so: null, json: null, gravar: false, obs: '' };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(AJUDA); process.exit(0); }
  else if (a === '--rodadas') opt.rodadas = Math.max(1, +argv[++i] || 5);
  else if (a === '--so') opt.so = argv[++i];
  else if (a === '--json') opt.json = argv[++i];
  else if (a === '--gravar-base') opt.gravar = true;
  else if (a === '--obs') opt.obs = argv[++i] || '';
  else { console.error(`opção desconhecida: ${a}\n\n${AJUDA}`); process.exit(2); }
}
if (opt.so && !['estatico', 'boot', 'interacao', 'parado'].includes(opt.so)) { console.error('--so aceita estatico, boot, interacao ou parado'); process.exit(2); }
const quer = g => !opt.so || opt.so === g;

const mediana = v => { const s = v.filter(x => typeof x === 'number').sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const kb = f => +(fs.statSync(f).size / 1024).toFixed(1);

// ---------- estático ----------
function medirEstatico() {
  const r = {};
  const rdir = path.join(REPO, 'renderer');
  const html = fs.readFileSync(path.join(rdir, 'index.html'), 'utf8');
  const naAbertura = new Set();
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) naAbertura.add(m[1]);
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) naAbertura.add(m[1]);
  let total = 0, faltam = [];
  for (const rel of naAbertura) {
    if (/^(https?:)?\/\//.test(rel)) continue;
    const f = path.join(rdir, rel.split('?')[0]);
    if (fs.existsSync(f)) total += fs.statSync(f).size; else faltam.push(rel);
  }
  r.abertura_kb = +(total / 1024).toFixed(1);
  if (faltam.length) r._avisos = [`index.html cita arquivo que não existe: ${faltam.join(', ')}`];

  // sob demanda: .js e .css de renderer/fork que o index.html não carrega na abertura
  const fork = path.join(rdir, 'fork');
  const andar = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? andar(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of andar(fork)) {
    if (!/\.(js|css)$/.test(f)) continue;
    const rel = path.relative(rdir, f).split(path.sep).join('/');
    if (naAbertura.has(rel)) continue;
    r[`sob_demanda:${rel}`] = kb(f);
  }

  // requires de topo do main.js: linhas sem recuo que chamam require(
  const main = fs.readFileSync(path.join(REPO, 'main.js'), 'utf8');
  r.main_requires_topo = main.split(/\r?\n/).filter(l => /^(const|let|var)\s.*\brequire\(/.test(l)).length;
  return r;
}

// ---------- app: subir, falar por CDP, fechar ----------
async function portaOcupada() {
  try { await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(800) }); return true; } catch { return false; }
}
async function fechar() {
  const atual = instancia;
  if (!atual) return;
  let ws;
  try {
    const v = await (await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1500) })).json();
    ws = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((ok, falha) => { ws.addEventListener('open', ok); ws.addEventListener('error', falha); });
    ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
  } catch (e) { if (!atual.terminou) console.warn(`  fechamento por CDP: ${e.message}`); }
  finally { if (ws) ws.close(); }
  for (let i = 0; i < 24 && !atual.terminou; i++) await sleep(250);
  if (!atual.terminou) {
    // Só encerra a árvore que esta execução iniciou. Nunca procura outros processos pelo nome.
    console.warn(`  Electron ${atual.processo.pid} não terminou pelo CDP; encerrando a instância da medição`);
    if (process.platform === 'win32') await new Promise((resolve, reject) => {
      execFile('taskkill.exe', ['/PID', String(atual.processo.pid), '/T', '/F'], { windowsHide: true, timeout: 10000 }, error => {
        if (error && !atual.terminou) reject(error); else resolve();
      });
    });
    else atual.processo.kill('SIGKILL');
    for (let i = 0; i < 40 && !atual.terminou; i++) await sleep(100);
  }
  if (!atual.terminou) throw new Error('O Electron da medição não encerrou; a próxima rodada foi cancelada.');
  instancia = null;
  await sleep(500);
}
function subir(dados, extra = [], env = {}) {
  if (instancia) throw new Error('A rodada anterior ainda não foi encerrada.');
  const t0 = Date.now();
  const appEnv = { ...process.env, ORBITALS_DATA_DIR: dados, ...env };
  delete appEnv.ELECTRON_RUN_AS_NODE; // the gauge itself may run on Electron's Node; the app must not
  const processo = spawn(EXE, [...extra, '.', '--windowed', `--remote-debugging-port=${PORTA}`], {
    cwd: REPO, stdio: 'ignore', windowsHide: true,
    env: appEnv,
  });
  const atual = instancia = { processo, terminou: false };
  processo.once('exit', () => { atual.terminou = true; });
  processo.once('error', e => { atual.terminou = true; console.warn(`  Electron não iniciou: ${e.message}`); });
  return t0;
}
async function pagina() {
  const l = await (await fetch(`http://127.0.0.1:${PORTA}/json`, { signal: AbortSignal.timeout(1500) })).json();
  return l.find(t => t.type === 'page' && /index\.html/.test(t.url));
}
async function avaliar(expr, timeoutMs = 60000) {
  const p = await pagina(); if (!p) throw new Error('janela index.html não encontrada');
  const ws = new WebSocket(p.webSocketDebuggerUrl);
  await new Promise((ok, falha) => { ws.addEventListener('open', ok); ws.addEventListener('error', falha); });
  try {
    return await new Promise((ok, falha) => {
      const to = setTimeout(() => falha(new Error('tempo esgotado no Runtime.evaluate')), timeoutMs);
      ws.addEventListener('message', ev => {
        const m = JSON.parse(ev.data); if (m.id !== 1) return; clearTimeout(to);
        if (m.result && m.result.exceptionDetails) falha(new Error(m.result.exceptionDetails.text)); else ok(m.result && m.result.result && m.result.result.value);
      });
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  } finally { ws.close(); }
}
async function esperarPintura(limiteMs = 25000) {
  const fim = Date.now() + limiteMs;
  while (Date.now() < fim) {
    await sleep(150);
    try {
      const r = await avaliar(`(() => { const f = performance.getEntriesByName('first-contentful-paint')[0]; return f ? { origem: performance.timeOrigin, fcp: f.startTime } : null })()`, 3000);
      if (r) return r;
    } catch { /* ainda subindo */ }
  }
  return null;
}

// ---------- boot ----------
async function medirBoot(dados, n) {
  const r = { _rodadas: [] };
  // a) navegação e 1ª pintura, relógio de parede desde o spawn, sem sonda nenhuma
  const nav = [], fcp = [];
  for (let i = 0; i < n; i++) {
    const t0 = subir(dados);
    const p = await esperarPintura();
    if (p) { nav.push(Math.round(p.origem - t0)); fcp.push(Math.round(p.origem + p.fcp - t0)); }
    console.log(`  boot ${i + 1}/${n}: ${p ? `navegação ${nav.at(-1)} ms, 1ª pintura ${fcp.at(-1)} ms` : 'sem medida'}`);
    r._rodadas.push({ nav: p ? nav.at(-1) : null, fcp: p ? fcp.at(-1) : null });
    await sleep(2500); await fechar();
  }
  r.boot_navegacao_ms = mediana(nav);
  r.boot_1a_pintura_ms = mediana(fcp);

  // b) sonda do main: carga do main.js, chamadas *Sync a processo filho, travada do laço
  const sondas = [];
  const nS = n; // respeita --rodadas (antes parava em 3)
  for (let i = 0; i < nS; i++) {
    const out = path.join(dados, `_sonda-${i}.json`);
    subir(dados, ['-r', path.join(AQUI, 'sonda-main.cjs')], { SONDA_OUT: out, SONDA_SEG: '12' });
    await esperarPintura();
    for (let k = 0; k < 60 && !fs.existsSync(out); k++) await sleep(250);
    const sonda = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null;
    if (sonda && Number.isFinite(sonda.mainJsMs)) sondas.push(sonda);
    console.log(`  sonda do main ${i + 1}/${nS}: ${sonda ? `main.js ${sonda.mainJsMs} ms, ${sonda.sync.length} chamadas *Sync` : 'sem medida'}`);
    await fechar();
  }
  if (sondas.length) {
    r.main_js_ms = mediana(sondas.map(s => s.mainJsMs));
    r.filhos_sync_qtd = Math.max(...sondas.map(s => s.sync.length));
    r.filhos_sync_maior_ms = Math.max(0, ...sondas.flatMap(s => s.sync.map(x => x.ms)));
    r.main_travada_max_ms = mediana(sondas.map(s => s.travadaMaxMs));
    r._sync = sondas[0].sync.slice(0, 15);
  }

  // c) avaliação de scripts do renderer: trace de inicialização em rodadas à parte (uma por --rodadas)
  const totais = []; let maiores = null; const avisosTrace = [];
  for (let i = 0; i < n; i++) {
    const trace = path.join(dados, `_trace-${i}.json`);
    const t0 = Date.now();
    subir(dados, ['--trace-startup=devtools.timeline,v8', '--trace-startup-format=json', `--trace-startup-file=${trace}`, '--trace-startup-duration=10']);
    await esperarPintura();
    while (Date.now() - t0 < 14000) await sleep(500);
    for (let k = 0; k < 40 && !fs.existsSync(trace); k++) await sleep(250);
    // o Electron grava o trace em pedaços: o parse só roda quando o tamanho para de crescer
    // por 2 s seguidos e o JSON fecha; antes disso a leitura pega o arquivo pela metade
    // o Electron só fecha o JSON do trace ao sair: fecha pela porta primeiro, depois espera o arquivo assentar
    await fechar();
    const lido = await lerTraceEstavel(trace);
    if (lido.erro) { avisosTrace.push(`trace ${i + 1}: ${lido.erro}`); console.log(`  trace ${i + 1}/${n}: sem medida (${lido.erro})`); continue; }
    totais.push(lido.total); if (!maiores) maiores = lido.maiores;
    console.log(`  trace ${i + 1}/${n}: scripts do renderer ${lido.total} ms`);
  }
  r.renderer_scripts_ms = mediana(totais);
  if (maiores) r._scripts_maiores = maiores;
  r._amostras = { pedidas: n, navegacao: nav.length, pintura: fcp.length, sondas: sondas.length, traces: totais.length };
  if (Object.entries(r._amostras).some(([key, count]) => key !== 'pedidas' && count !== n)) avisosTrace.push('Amostragem incompleta: o grupo boot não pode ser aprovado.');
  if (avisosTrace.length) r._avisos = avisosTrace;
  return r;
}

async function lerTraceEstavel(arq, limiteMs = 30000) {
  const fim = Date.now() + limiteMs;
  let ultimo = -1, desde = Date.now();
  while (Date.now() < fim) {
    await sleep(500);
    if (!fs.existsSync(arq)) continue;
    const tam = fs.statSync(arq).size;
    if (tam !== ultimo) { ultimo = tam; desde = Date.now(); continue; }
    if (tam === 0 || Date.now() - desde < 2000) continue;
    try {
      return resumirTrace(fs.readFileSync(arq, 'utf8'));
    } catch (e) {
      // Um arquivo estável e inválido não fica válido só por esperar mais 30 segundos.
      return { erro: `trace inválido: ${e.message}` };
    }
  }
  return { erro: fs.existsSync(arq) ? `trace não fechou em ${limiteMs / 1000} s (${ultimo} bytes)` : 'trace de inicialização não foi gravado' };
}

// ---------- interação ----------
async function medirInteracao(dados) {
  subir(dados);
  if (!await esperarPintura()) { await fechar(); return { _avisos: ['o app não pintou para a interação'] }; }
  // Espera o estado público da casca. afterReveal é privado ao app e não existe em window.
  for (let i = 0; i < 80; i++) {
    try { if (await avaliar(`(() => { if (!window.FORK_HUB || !window.BS_FORK_BRIDGE) return false; const pedido = BS_FORK_BRIDGE.getConfig()?.ui?.forkTheme || 'padrao'; return FORK_HUB.getTheme() === pedido && (pedido !== 'console' || !!window.FORK_CONSOLE?.isMounted()); })()`, 3000)) break; } catch { /* subindo */ }
    await sleep(250);
  }
  await sleep(2000);
  let o;
  try { o = await avaliar(fs.readFileSync(path.join(AQUI, 'interacao.js'), 'utf8'), 120000); }
  catch (e) { o = { erro: e.message }; }
  await fechar();
  o = o || { erro: 'sem retorno' };
  const r = {
    grade_3000_ms: o.grade_ms ?? null,
    dpad_med_ms: o.dpad_med_ms ?? null,
    dpad_p95_ms: o.dpad_p95_ms ?? null,
    limpar_busca_ms: o.limpar_busca_ms ?? null,
    longtasks_20_passos: o.longtasks_qtd ?? null,
    console_secao_ms: o.console_secao_ms ?? null,
  };
  r._avisos = [...(o.avisos || []), ...(o.erro ? [`erro: ${o.erro}`] : [])];
  if (o.restaurado) r._restaurado = o.restaurado;
  if (o.estado) r._avisos.push(`estado do hub sem grade: ${JSON.stringify(o.estado)}`);
  if (o._abaTodos) r._avisos.push(`aba Todos os jogos: ${JSON.stringify(o._abaTodos)}`);
  if (o.tema_na_abertura) r._tema_na_abertura = o.tema_na_abertura;
  if (typeof o.cards === 'number') r._cards = o.cards;
  if (o.longtasks_ms && o.longtasks_ms.length) r._longtasks_ms = o.longtasks_ms;
  return r;
}

// ---------- parado: CPU da árvore inteira com a prateleira parada e "durante um jogo" ----------
// O app roda junto com os jogos: o que ele gasta sem ninguém mexer é o custo que o jogo paga (dono, 28/11/2026).
// Mede o tempo de CPU somado de todos os processos da árvore (main, renderer, GPU, utilitários e os PowerShell
// filhos), em % de UM núcleo. "Durante um jogo" reproduz o stepAside() do main.js pelo inspetor do processo principal.
const PORTA_MAIN = 9339; // inspetor do processo principal (9333 é o CDP desta régua, 9334 o da nao-regressao)
function cpuArvore(raiz, segundos) {
  const ps = `$ErrorActionPreference='SilentlyContinue'; $all = Get-CimInstance Win32_Process; $ids = @(${raiz}); $a = $true
while ($a) { $a = $false; foreach ($p in $all) { if ($ids -contains $p.ParentProcessId -and -not ($ids -contains $p.ProcessId)) { $ids += $p.ProcessId; $a = $true } } }
$t0 = @{}; foreach ($i in $ids) { $q = Get-Process -Id $i; if ($q) { $t0[$i] = $q.TotalProcessorTime.TotalMilliseconds } }
Start-Sleep -Seconds ${segundos}
$tipo = @{}; foreach ($p in $all) { if ($ids -contains $p.ProcessId) { $c = [string]$p.CommandLine; $tipo[[int]$p.ProcessId] = if ($c -match '--type=([\\w-]+)') { $Matches[1] } elseif ($p.Name -eq 'electron.exe') { 'main' } elseif ($c -match '-File \\S*\\\\([\\w-]+?)-\\d') { 'ps:' + $Matches[1] } else { $p.Name } } }
$s = 0; $partes = @{}; foreach ($i in $t0.Keys) { $q = Get-Process -Id $i; if ($q) { $v = ($q.TotalProcessorTime.TotalMilliseconds - $t0[$i]) / (${segundos} * 10); $s += $v; $n = $tipo[[int]$i]; if (-not $n) { $n = $q.ProcessName }; if ($partes.ContainsKey($n)) { $partes[$n] += [math]::Round($v, 1) } else { $partes[$n] = [math]::Round($v, 1) } } }
@{ total = [math]::Round($s, 1); partes = $partes } | ConvertTo-Json -Compress`;
  return new Promise(resolve => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: (segundos + 60) * 1000 },
    (e, out) => { try { resolve(JSON.parse(String(out).trim())); } catch { resolve({ total: null, erro: e ? e.message : 'saída inválida' }); } }));
}
async function avaliarMain(expr) {
  const l = await (await fetch(`http://127.0.0.1:${PORTA_MAIN}/json/list`, { signal: AbortSignal.timeout(1500) })).json();
  const ws = new WebSocket(l[0].webSocketDebuggerUrl);
  await new Promise((ok, falha) => { ws.addEventListener('open', ok); ws.addEventListener('error', falha); });
  try {
    return await new Promise((ok, falha) => {
      ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id === 1) m.result && m.result.exceptionDetails ? falha(new Error(m.result.exceptionDetails.text)) : ok(m.result && m.result.result && m.result.result.value); });
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, includeCommandLineAPI: true } }));
    });
  } finally { ws.close(); }
}
async function medirParado(dados) {
  if (process.platform !== 'win32') return { _avisos: ['parado: só medido no Windows'] };
  subir(dados, [`--inspect=${PORTA_MAIN}`]);
  const raiz = instancia.processo.pid;
  if (!await esperarPintura()) { await fechar(); return { _avisos: ['o app não pintou para a medida parada'] }; }
  // pior caso e sempre o mesmo: a janela em foco (sem foco, o upstream já pausa o fundo e o halo, body.idle-bg)
  try { await avaliarMain(`(() => { const { BrowserWindow } = require('electron'); const w = BrowserWindow.getAllWindows().find(x => /index\\.html/.test(x.webContents.getURL())); w.show(); w.focus(); w.webContents.focus(); return w.isFocused(); })()`); }
  catch (e) { console.warn('  parado: não deu para focar a janela: ' + e.message); }
  // mouse ou teclado de verdade durante a medida acorda os efeitos parados (30/11/2026: 100-138% com o dono mexendo
  // o mouse). Conta só eventos isTrusted; a régua não envia input neste grupo.
  try { await avaliar(`(() => { window.__fkPerfInput = 0; for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(t, e => { if (e.isTrusted) window.__fkPerfInput++; }, { capture: true, passive: true }); return true; })()`, 5000); }
  catch (e) { console.warn('  parado: contador de input não instalado: ' + e.message); }
  const inputDesde = async () => { try { return await avaliar(`(() => { const n = window.__fkPerfInput || 0; window.__fkPerfInput = 0; return n; })()`, 5000); } catch (e) { console.warn('  parado: contador de input: ' + e.message); return 0; } };
  await sleep(30000); // trabalho de início (timers de 4-6 s) + 20 s sem input para os efeitos parados pausarem
  const r = { _avisos: [] };
  // input antes da medida: espera de novo os 20 s sem input, senão a tela ainda está acordada
  if (await inputDesde()) { console.warn('  parado: houve mouse/teclado na espera; esperando mais 25 s sem mexer'); await sleep(25000); await inputDesde(); }
  // o que ainda redesenha a tela parada: é a primeira pergunta quando cpu_parado_pct sobe
  try {
    r._parado_tela = await avaliar(`({ tema: window.FORK_HUB && FORK_HUB.getTheme(), idleFx: document.body.classList.contains('fk-idle-fx'), foco: document.hasFocus(), visivel: document.visibilityState, animando: document.getAnimations().filter(a => a.playState === 'running').map(a => { const t = a.effect && a.effect.target; return (a.animationName || a.constructor.name) + ' @' + (t ? (t.id || String((t.className && t.className.baseVal !== undefined) ? t.className.baseVal : t.className).split(' ')[0] || t.tagName) : '?'); }).slice(0, 12), videosTocando: [...document.querySelectorAll('video')].filter(v => !v.paused).length })`, 5000);
  } catch (e) { r._avisos.push('estado da tela parada: ' + e.message); }
  let a = await cpuArvore(raiz, 20);
  let mexeu = await inputDesde();
  if (mexeu) {
    console.warn(`  parado: ${mexeu} eventos de mouse/teclado durante a medida; medindo de novo em 25 s (não mexa no PC)`);
    await sleep(25000); await inputDesde();
    a = await cpuArvore(raiz, 20);
    mexeu = await inputDesde();
    if (mexeu) r._avisos.push(`cpu parado: ${mexeu} eventos de mouse/teclado também na segunda medida; ficou sem medida`);
  }
  r.cpu_parado_pct = mexeu ? null : a.total; r._parado_partes = a.partes;
  if (a.erro) r._avisos.push('cpu parado: ' + a.erro);
  try {
    await avaliarMain(`(() => { const { BrowserWindow } = require('electron'); const w = BrowserWindow.getAllWindows().find(x => /index\\.html/.test(x.webContents.getURL())); w.setOpacity(0); w.setIgnoreMouseEvents(true); w.setFocusable(false); w.blur(); w.webContents.send('run:aside', true); return true; })()`);
    await sleep(3000);
    const b = await cpuArvore(raiz, 20);
    r.cpu_jogo_pct = b.total; r._jogo_partes = b.partes;
    if (b.erro) r._avisos.push('cpu jogo: ' + b.erro);
  } catch (e) { r.cpu_jogo_pct = null; r._avisos.push('stepAside pelo inspetor falhou: ' + e.message); }
  await fechar();
  return r;
}

// ---------- carga da máquina ----------
async function cargaCpu() {
  const soma = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return { tot: a.tot + t, ocioso: a.ocioso + c.times.idle }; }, { tot: 0, ocioso: 0 });
  const a = soma(); await sleep(1500); const b = soma();
  return Math.round(100 * (1 - (b.ocioso - a.ocioso) / (b.tot - a.tot)));
}

// ---------- comparação ----------
function regraDe(orc, chave) {
  if (orc.metricas[chave]) return orc.metricas[chave];
  if (chave.startsWith('sob_demanda:')) return { ...orc.metricas['sob_demanda:*'], teto: chave.endsWith('.js') ? orc.metricas['sob_demanda:*'].tetoJs : null };
  return null;
}
function julgar(orc, chave, valor) {
  const regra = regraDe(orc, chave) || {};
  const base = orc.linhaDeBase && orc.linhaDeBase.valores ? orc.linhaDeBase.valores[chave] : undefined;
  let teto = regra.teto ?? null;
  if (regra.tetoSobreBase != null && typeof base === 'number') teto = +(base * (1 + regra.tetoSobreBase)).toFixed(1);
  const tol = regra.tolerancia ?? orc.regra.toleranciaPadrao;
  if (valor == null) return { teto, base, situacao: 'sem medida' };
  // piorou: mais que a tolerância sobre a base; folga absoluta mínima evita ruído em número pequeno
  const piorou = typeof base === 'number' && valor > base * (1 + tol) && valor - base > (regra.folgaAbs ?? 0);
  // base que já nasceu acima do teto: o teto é meta, e só piorar sobre a base reprova (dono, 23/11/2026)
  const meta = teto != null && typeof base === 'number' && base > teto;
  if (teto != null && valor > teto && !meta) return { teto, base, situacao: 'estourou' };
  if (piorou) return { teto, base, situacao: 'piorou' };
  if (meta && valor > teto) return { teto, base, situacao: 'acima da meta' };
  return { teto, base, situacao: 'ok' };
}

// ---------- principal ----------
const orc = JSON.parse(fs.readFileSync(ORC, 'utf8'));
const res = { quando: new Date().toISOString(), grupos: opt.so || 'todos', valores: {}, extras: {} };
const guardar = (grupo, r) => { for (const [k, v] of Object.entries(r)) { if (k.startsWith('_')) res.extras[`${grupo}${k}`] = v; else res.valores[k] = v; } };

if (quer('estatico')) { console.log('estático...'); guardar('estatico', medirEstatico()); }

if (quer('boot') || quer('interacao') || quer('parado')) {
  const main = fs.readFileSync(path.join(REPO, 'main.js'), 'utf8');
  if (!/process\.env\.ORBITALS_DATA_DIR/.test(main)) {
    console.error('ABORTADO: o main.js não tem o gancho ORBITALS_DATA_DIR. Sem ele o app abriria o data\\ do dono; meça depois que a frente do tema Console subir o gancho.');
    process.exit(3);
  }
  if (!fs.existsSync(EXE)) { console.error(`ABORTADO: Electron não encontrado em ${EXE}. Rode npm install.`); process.exit(3); }
  if (await portaOcupada()) { console.error(`ABORTADO: a porta ${PORTA} já está em uso por outra instância. Feche-a antes de medir.`); process.exit(3); }

  res.cpuOcupadaAntes = await cargaCpu();
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-perf-'));
  console.log(`dados isolados em ${dados} (CPU ocupada antes: ${res.cpuOcupadaAntes}%)`);
  const semente = path.join(REPO, 'scripts', 'dev-seed.js');
  if (fs.existsSync(semente)) {
    const s = spawnSync(process.execPath, [semente, dados], { cwd: REPO, encoding: 'utf8' });
    if (s.status !== 0) console.warn(`  aviso: dev-seed.js falhou (${(s.stderr || '').trim().split('\n').pop()})`);
  } else console.warn('  aviso: scripts/dev-seed.js não existe; o app sobe sem biblioteca fictícia');
  try {
    if (quer('boot')) { console.log(`boot (${opt.rodadas} rodadas)...`); guardar('boot', await medirBoot(dados, opt.rodadas)); }
    if (quer('interacao')) { console.log('interação...'); guardar('interacao', await medirInteracao(dados)); }
    if (quer('parado')) { console.log('parado (~80 s)...'); guardar('parado', await medirParado(dados)); }
  } finally {
    await fechar();
    try { fs.rmSync(dados, { recursive: true, force: true }); } catch { /* o Electron pode segurar arquivo por instantes */ }
  }
}

// tabela
const linhas = [];
let falhou = false;
for (const [k, v] of Object.entries(res.valores)) {
  const j = julgar(orc, k, v);
  if (j.situacao === 'estourou' || j.situacao === 'piorou' || j.situacao === 'sem medida') falhou = true;
  const reg = regraDe(orc, k) || {};
  linhas.push([k, v == null ? 'n/d' : `${v} ${reg.unidade || ''}`.trim(), j.teto == null ? '' : String(j.teto), j.base == null ? '' : String(j.base), j.situacao]);
}
const cab = ['métrica', 'valor (mediana)', 'teto', 'base', 'situação'];
const larg = cab.map((c, i) => Math.max(c.length, ...linhas.map(l => l[i].length)));
const fmt = l => l.map((c, i) => c.padEnd(larg[i])).join('  ');
console.log('\n' + fmt(cab) + '\n' + larg.map(n => '-'.repeat(n)).join('  ') + '\n' + linhas.map(fmt).join('\n'));
const avisos = Object.entries(res.extras).filter(([k]) => k.endsWith('_avisos')).flatMap(([, v]) => v);
const amostras = res.extras.boot_amostras;
if (amostras && Object.entries(amostras).some(([key, count]) => key !== 'pedidas' && count !== amostras.pedidas)) falhou = true;
const obrigatorias = [
  ...(quer('boot') ? ['boot_navegacao_ms', 'boot_1a_pintura_ms', 'main_js_ms', 'filhos_sync_qtd', 'main_travada_max_ms', 'renderer_scripts_ms'] : []),
  ...(quer('interacao') ? ['grade_3000_ms', 'dpad_med_ms', 'dpad_p95_ms', 'limpar_busca_ms', 'longtasks_20_passos', 'console_secao_ms'] : []),
  ...(quer('parado') && process.platform === 'win32' ? ['cpu_parado_pct', 'cpu_jogo_pct'] : [])
];
if (obrigatorias.some(key => !Number.isFinite(res.valores[key]))) falhou = true;
if (avisos.length) console.log('\navisos:\n  ' + avisos.join('\n  '));

if (opt.json) fs.writeFileSync(path.resolve(opt.json), JSON.stringify(res, null, 2));

if (opt.gravar) {
  const ramGb = Math.round(os.totalmem() / 1024 ** 3);
  orc.linhaDeBase = {
    data: res.quando.slice(0, 10),
    maquina: { cpu: os.cpus()[0].model.trim(), nucleos: os.cpus().length, ramGb, so: `${os.platform()} ${os.release()}` },
    rodadasBoot: opt.rodadas,
    cpuOcupadaAntes: res.cpuOcupadaAntes ?? null,
    observacao: opt.obs || (res.cpuOcupadaAntes > 30 ? `máquina carregada: ${res.cpuOcupadaAntes}% de CPU ocupada antes da medição` : ''),
    valores: { ...(orc.linhaDeBase && orc.linhaDeBase.valores), ...res.valores },
  };
  fs.writeFileSync(ORC, JSON.stringify(orc, null, 2) + '\n');
  console.log(`\nlinha de base gravada em ${path.relative(REPO, ORC)}`);
}
process.exit(falhou && !opt.gravar ? 1 : 0);
