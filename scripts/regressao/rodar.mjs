// Roteiro de regressão de input do Orbitals Game, percorrendo scripts/regressao/mapa.json por CDP.
// Uso: node scripts/regressao/rodar.mjs [--tema padrao|console|todos] [--caso id[,id...]] [--telas pasta] [--diag] [--so-fluxos|--sem-fluxos] [--quieto] [--nightling]
// Casos: os de input do mapa.json (dados) e os fluxos de tela de fluxos.mjs (código Playwright), na mesma rodada.
// --caso aceita uma lista separada por vírgula e roda na ordem do mapa; --diag imprime o estado do foco depois do zerar.
// --nightling deixa de fora os casos `soEstavel` (área pronta que não muda, como Apps): rodam na estável, em --caso e na fatia que mexer nela.
// Sobe o app pelo Playwright (_electron.launch) com dados isolados (pasta em os.tmpdir, via ORBITALS_DATA_DIR,
// semeada por scripts/dev-seed.js), envia teclas reais, confere cada caso, grava um PNG por caso e fecha o Electron que abriu.
import { execFileSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { docEmDia } from './gerar-doc.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, '..', '..');
const VERSAO = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).version;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const args = process.argv.slice(2);
// opção desconhecida não roda nada: um "--help" já abriu a suíte inteira na frente de quem jogava (23/12/2026)
const estranha = args.find(a => a.startsWith('--') && !['--tema', '--caso', '--telas', '--diag', '--so-fluxos', '--sem-fluxos', '--quieto', '--sem-repetir', '--listar', '--nightling'].includes(a));
if (estranha) { console.error(`Opção desconhecida: ${estranha}. Uso: node scripts/regressao/rodar.mjs [--tema padrao|console|todos] [--caso id,id] [--telas pasta] [--diag] [--so-fluxos|--sem-fluxos] [--sem-repetir] [--quieto] [--listar]`); process.exit(2); }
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

// os fluxos de tela (fluxos.mjs) são opcionais: sem o arquivo, roda só o mapa.json
const { FLUXOS } = fs.existsSync(path.join(AQUI, 'fluxos.mjs')) ? await import('./fluxos.mjs') : { FLUXOS: [] };
// core 1 (Biblioteca) e a semente dos Jogos Locais falsos (local-library.json + executável criado pelo teste)
const { FLUXOS_BIBLIOTECA } = await import('./fluxos-biblioteca.mjs');
const { FLUXOS_JOGAR } = await import('./fluxos-jogar.mjs'); // core 2: abrir e jogar
const { FLUXOS_PAGINA } = await import('./fluxos-pagina.mjs'); // core 3: página do jogo
const { FLUXOS_INPUT } = await import('./fluxos-input.mjs'); // core 4: navegação e isolamento de input
const { FLUXOS_POLIMENTO } = await import('./fluxos-tema-raro-perfis.mjs');
const { FLUXOS_NOTIFICACOES } = await import('./fluxos-notificacoes.mjs'); // aviso de conquista e central nos dois modos // tema raro, modelos de perfil e feedback de segundo plano
const { FLUXOS_CAPAS } = await import('./fluxos-capas.mjs'); // capa do mesmo tamanho em todas as telas do Desktop
const { FLUXOS_FUNDO } = await import('./fluxos-fundo.mjs');
const { FLUXOS_APPS } = await import('./fluxos-apps.mjs'); // seção Apps: quadros, Arquivos e sites (só na estável)
const { FLUXOS_COLECOES } = await import('./fluxos-colecoes.mjs'); // vitrine das coleções
const { FLUXOS_CONSOLE_TELAS } = await import('./fluxos-console-telas.mjs'); // Notícias, coleção e Loja na tela do Ally
const { FLUXOS_LOJAS_CONTAS } = await import('./fluxos-lojas-contas.mjs'); // com lojas falsas
const { FLUXOS_STEAM_DESINSTALAR } = await import('./fluxos-steam-desinstalar.mjs'); // com uma Steam falsa
const { FLUXOS_REPACKS } = await import('./fluxos-repacks.mjs'); // Carregar mais no Console
const { FLUXOS_ICONES } = await import('./fluxos-icones.mjs'); // ícones no tamanho certo, na tela do Ally
const { FLUXOS_STEAM_DOWNLOADS } = await import('./fluxos-steam-downloads.mjs'); // estados dos downloads da Steam
const { FLUXOS_RECOMP_DOWNLOADS } = await import('./fluxos-recomp-downloads.mjs'); // recomps na aba Downloads
const { FLUXOS_FAN } = await import('./fluxos-fan-games.mjs'); // Fan Games com o atualizador do jogo
const { FLUXOS_RETRO } = await import('./fluxos-retro.mjs'); // RetroAchievements por perfil
const { FLUXOS_ATUALIZAR } = await import('./fluxos-atualizar-jogo.mjs'); // Fan Games e botão Atualizar
const { FLUXOS_RECOMPILAR } = await import('./fluxos-recompilar.mjs'); // recompilar sem o RecompLauncher
const { FLUXOS_COR_SELETOR } = await import('./fluxos-cor-seletor.mjs'); // cor do anel por perfil, lida no print
const { FLUXOS_WEB } = await import('./fluxos-web.mjs'); // jogos Web
const { FLUXOS_EMULADORES } = await import('./fluxos-emuladores.mjs'); // vários emuladores e o Guia por cima de jogo de fora
const { FLUXOS_CANTO } = await import('./fluxos-canto.mjs'); // vídeo no canto durante o jogo e tempo de uso dos Apps
const { FLUXOS_CONTA } = await import('./fluxos-conta.mjs'); // Nuvem, conquistas e novidades
const { semearRecomp } = await import('./semente-recomp.mjs');
const { FLUXOS_BOOT } = await import('./fluxos-boot.mjs'); // boot console: volume sem Explorer e versão antiga
const { semearLocais, limparCompilado } = await import('./semente-local.mjs');
const mapa = JSON.parse(fs.readFileSync(path.join(AQUI, 'mapa.json'), 'utf8'));
const docDesatualizado = !docEmDia();
if (docDesatualizado) console.warn('AVISO: docs/MAPA-INTERACOES.md está desatualizado em relação ao mapa.json. Rode: node scripts/regressao/gerar-doc.mjs');
const casoIds = casoArg ? casoArg.split(',').map(x => x.trim()).filter(Boolean) : [];
const diag = args.includes('--diag');
const quieto = args.includes('--quieto'); // janelas fora da tela e sem foco: dá para rodar com alguém jogando (gancho-quieto.cjs); caso com `janela` abre janela ou manda tecla de verdade pelo Windows e fica de fora
const nightling = args.includes('--nightling');
const fluxosArg = args.includes('--so-fluxos') ? 'so' : args.includes('--sem-fluxos') ? 'sem' : 'com';
const todosCasos = [...(fluxosArg === 'so' ? [] : mapa.casos), ...(fluxosArg === 'sem' ? [] : [...FLUXOS, ...FLUXOS_BIBLIOTECA, ...FLUXOS_JOGAR, ...FLUXOS_PAGINA, ...FLUXOS_INPUT, ...FLUXOS_POLIMENTO, ...FLUXOS_NOTIFICACOES, ...FLUXOS_BOOT, ...FLUXOS_CAPAS, ...FLUXOS_ICONES, ...FLUXOS_FUNDO, ...FLUXOS_STEAM_DOWNLOADS, ...FLUXOS_RECOMP_DOWNLOADS, ...FLUXOS_APPS, ...FLUXOS_COLECOES, ...FLUXOS_CONSOLE_TELAS, ...FLUXOS_REPACKS, ...FLUXOS_STEAM_DESINSTALAR, ...FLUXOS_LOJAS_CONTAS, ...FLUXOS_ATUALIZAR, ...FLUXOS_RECOMPILAR, ...FLUXOS_CONTA, ...FLUXOS_COR_SELETOR, ...FLUXOS_EMULADORES, ...FLUXOS_WEB, ...FLUXOS_CANTO, ...FLUXOS_FAN, ...FLUXOS_RETRO])];
// Caso sem passo nenhum passaria sem testar nada (os casos de Tema Raro e Perfil ficaram assim com `run` no lugar de `rodar` até 20/12/2026).
for (const c of todosCasos) if (!(c.rodar || (c.entrada && c.entrada.length) || (c.espera && c.espera.length))) throw new Error(`caso ${c.id} não tem rodar, entrada nem espera: não testaria nada`);
const casos = todosCasos.filter(c => (temaArg === 'todos' || c.tema === temaArg) && (!casoIds.length || casoIds.includes(c.id)) && !(quieto && c.janela) && !(nightling && c.soEstavel && !casoIds.length)); // o que abre janela de propósito não roda com alguém jogando
if (!casos.length) { console.error('Nenhum caso para esse filtro.'); process.exit(2); }
if (args.includes('--listar')) { for (const c of casos) console.log(`${c.tema}\t${c.id}${c.janela ? '\tjanela' : ''}`); process.exit(0); }
fs.mkdirSync(telas, { recursive: true });

// ---------- pasta de dados isolada ----------
// Uma pasta semeada por tema: o que a sessão do Padrão grava (coleções semeadas, sugestões) não vaza para o Console.
const seed = path.join(REPO, 'scripts', 'dev-seed.js');
let dados = null;
const pastas = [];
function novaPasta() {
  dados = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-regressao-'));
  if (/[\\/](dev-)?data$/i.test(dados) || dados.startsWith(REPO)) { console.error('Pasta isolada inválida:', dados); process.exit(2); }
  pastas.push(dados);
  process.env.ORBITALS_E2E_DADOS = dados; // os casos conferem arquivos desta pasta
  semearRecomp(dados);
  if (fs.existsSync(seed)) execFileSync(process.execPath, [seed, dados], { stdio: 'ignore' });
  try { if (!semearLocais(dados)) console.warn('[regressao] sem csc do .NET: Jogos Locais falsos não semeados'); }
  catch (e) { console.warn('[regressao] semente dos Jogos Locais:', e.message); }
}
function gravarTema(tema) {
  const f = path.join(dados, 'config.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  cfg.setupDone = true;
  // estado conhecido: idioma pt, Novidades da versão e dicas já vistas (senão a camada abre sozinha alguns segundos depois do boot)
  // startMode do tema da rodada: com o padrão (Console) o app abria no Console mesmo com o Padrão gravado
  cfg.ui = Object.assign({}, cfg.ui, { forkTheme: tema, startMode: tema === 'console' ? 'console' : 'desktop', startModeFromDesktop: tema === 'console' ? 'console' : 'desktop' /* quem decide a abertura desde 14/12/2026 */, startFullscreen: false, autoCovers: false, autoManuals: false, language: 'pt', lastSeenVersion: VERSAO,
    clipHint: true, previewHint: true, deckHint: true, leaveHint: true }); // dicas da Prateleira já vistas: o aviso do yt-dlp roubava o input no meio do caso
  fs.writeFileSync(f, JSON.stringify(cfg, null, 2));
}

// ---------- Playwright (playwright-core, _electron: usa o Electron do repo, não baixa navegador) ----------
// Migrado do CDP cru em 06/12/2026: auto-wait, locator, expect.poll e print vêm do Playwright; o mapa.json não mudou.
const avaliar = async (s, expr) => { try { return { valor: await s.evaluate(expr) }; } catch (e) { return { erro: String(e.message || e).split('\n')[0] }; } };
const TECLAS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Enter: 1, Escape: 1, Backspace: 1, Home: 1, PageUp: 1, PageDown: 1, Tab: 1 };
async function tecla(s, k) {
  if (!TECLAS[k] && !/^[a-z]$/i.test(k)) throw new Error('tecla desconhecida: ' + k);
  await s.keyboard.press(TECLAS[k] ? k : k.toLowerCase());
}

// Espera a interface assentar em vez de dormir o tempo cheio: volta quando o DOM fica 150 ms sem mudar e nenhuma
// animação finita está rodando, com o tempo fixo antigo (pausa/esperar do mapa) como teto e metade dele como piso: o app arma parte do input por timer, que o DOM não mostra. Animação infinita
// (spinner, pontos do carrossel) não conta. Medido em 06/12/2026: a rodada dos 47 casos caiu de 251 s para o valor no commit.
const QUIETO = 150, MINIMO = 80;
async function assentar(s, teto) {
  if (!(teto > 0)) return;
  const t0 = Date.now();
  try {
    await s.evaluate(`new Promise(res => {
      const fim = Date.now() + ${teto}, ini = Date.now(); let ult = Date.now();
      const mo = new MutationObserver(() => { ult = Date.now(); });
      mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      const anima = () => document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity);
      (function tick() {
        const agora = Date.now();
        if (agora >= fim || (agora - ini >= ${Math.max(MINIMO, Math.round(teto * 0.5))} && agora - ult >= ${QUIETO} && !anima())) { mo.disconnect(); res(); }
        else setTimeout(tick, 16);
      })();
    })`);
  } catch (e) { // a página trocou no meio (navegação ou fechamento): completa o teto como antes
    const resta = teto - (Date.now() - t0);
    if (resta > 0) await sleep(resta);
  }
}

// ---------- passos ----------
// Passo: { tecla, botao } envia a tecla; { js } avalia na página (preparo); { esperar } em ms;
// { ateQue, tecla, max } aperta a tecla até a expressão ficar verdadeira (input real, alvo decidido no DOM).
async function passo(s, p) {
  if (p.esperar) { await assentar(s, p.esperar); return null; }
  // troca de layout e de tema anima a Prateleira 3D no canvas, que o DOM não mostra: essas esperam a pausa cheia
  if (p.js) { const r = await avaliar(s, p.js); if (/setLayout|toggleTheme|setTheme/.test(p.js)) await sleep(p.pausa || 250); else await assentar(s, p.pausa || 250);
    // a Prateleira só aceita Guia, menu e detalhes em navegação (mode browse): espera ela terminar de entrar
    if (p.js.includes("setLayout('shelf3d'")) await s.waitForFunction(`!(window.Shelf && Shelf._qs) || Shelf._qs().mode === 'browse'`, null, { timeout: 8000 }).catch(() => {}); return r.erro ? 'preparo falhou: ' + r.erro : null; }
  if (p.ateQue) {
    for (let i = 0; i < (p.max || 12); i++) {
      const r = await avaliar(s, p.ateQue);
      if (r.valor === true) return null;
      await tecla(s, p.tecla);
      await assentar(s, p.pausa || 320);
    }
    const r = await avaliar(s, p.ateQue);
    return r.valor === true ? null : `não chegou em ${p.ateQue} apertando ${p.tecla}`;
  }
  if (p.tecla) { await tecla(s, p.tecla); await assentar(s, p.pausa || 420); if (diag) console.log(`  [diag]   ${p.tecla}: ${JSON.stringify((await avaliar(s, ESTADO)).valor.fxFocus).slice(0, 60)}`); return null; }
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
    // página do jogo do Console não é camada modal: caso que a deixa aberta cobria a tela do próximo (20/12/2026)
    if (window.FORK_CONSOLE_GAME && FORK_CONSOLE_GAME.isOpen()) FORK_CONSOLE_GAME.close();
    // 1.15 (Modo Desktop D1): o app sempre abre no Console; o tema da rodada vai também para a config em memória,
    // senão quem relê ui.forkTheme no meio de um caso volta para o Console
    const cfgMem = window.BS_FORK_BRIDGE && BS_FORK_BRIDGE.getConfig && BS_FORK_BRIDGE.getConfig();
    if (cfgMem && cfgMem.ui) cfgMem.ui.forkTheme = '${tema}';
    if (window.FORK_HUB && FORK_HUB.getTheme() !== '${tema}') await FORK_HUB.setTheme('${tema}', false);
    return true;
  })()`;
}

const ESTADO = `(() => { const a = document.activeElement, fx = document.querySelector('.fx-focus'); return { secao: window.FORK_CONSOLE && FORK_CONSOLE.isMounted() ? FORK_CONSOLE.getSection() : null, fxFocus: fx && (fx.getAttribute('data-fx-id') || fx.className), ativo: a && (a.getAttribute('data-fx-id') || a.className || a.tagName), camadas: [...document.querySelectorAll('.fk-modal-backdrop')].map(b => b.getAttribute('aria-label') || (b.firstElementChild && b.firstElementChild.className) || 'camada') }; })()`;

let app = null;
// O Guia mexe no Windows de verdade (main/fork/system-guide.js, SetMasterVolumeLevelScalar e afins): seta para a
// direita no item de volume chama stepVolume (renderer/home.js) e o IPC guide:setVolume sobe o volume do PC.
// Com o app pronto (os handlers já registrados), estes IPC viram resposta fixa: a tela muda, o sistema não.
const GUIA_SISTEMA = ['guide:setVolume', 'guide:setMute', 'guide:setAudioOutput', 'guide:setAppVolume', 'guide:setAppMute',
  'guide:setBluetooth', 'guide:setWifi', 'guide:setAirplane'];
async function stubSistema() {
  await app.evaluate(({ ipcMain }, canais) => {
    for (const c of canais) {
      ipcMain.removeHandler(c);
      ipcMain.handle(c, () => {
        const n = global.__e2eGuiaSistema = global.__e2eGuiaSistema || {};
        n[c] = (n[c] || 0) + 1;
        return { ok: true, data: { ok: true, stub: 'regressao' } };
      });
    }
  }, GUIA_SISTEMA);
}

async function subir(tema) {
  novaPasta();
  gravarTema(tema);
  const env = { ...process.env, ORBITALS_DATA_DIR: dados, ORBITALS_SEM_CHIP: '1', ORBITALS_MIN_SESSION_SEC: '1', ORBITALS_WEB_LOCAL: '1', ORBITALS_WEB_COPIADO: 'https://colado.exemplo.com/p/convite-secreto?lang=pt' }; // rodada no Ally não grava no controle de verdade
  delete env.ELECTRON_RUN_AS_NODE; // o runner pode rodar no Node do Electron; o app não
  // --mute-audio: o som do app (cue do Guia, trilha) não sai na máquina de quem roda a suíte
  app = await _electron.launch({ executablePath: EXE, args: ['-r', path.join(AQUI, 'gancho-main.cjs'), ...(quieto ? ['-r', path.join(AQUI, 'gancho-quieto.cjs')] : []), '.', '--windowed', '--mute-audio', ...(quieto ? ['--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion'] : [])], cwd: REPO, env, timeout: 45000 });
  const pronto = tema === 'console'
    ? `!!(window.FORK_HUB && FORK_HUB.getTheme()==='console' && window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && document.querySelector('.fx-focus') && document.querySelector('.fkh-tile[data-row]') && window.BS_FORK_BRIDGE && (BS_FORK_BRIDGE.getShelves() || []).some(x => x.games && x.games.length))`
    : `!!(window.FORK_HUB && FORK_HUB.getTheme()==='padrao' && !!window.BS_FORK_BRIDGE && document.readyState==='complete' && (BS_FORK_BRIDGE.getShelves() || []).some(x => x.games && x.games.length))`; // as estantes chegam ~3 s depois do resto
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    const p = app.windows().find(w => /index\.html/.test(w.url()));
    if (p && (await avaliar(p, pronto)).valor === true) { await p.setViewportSize({ width: 1366, height: 768 }).catch(() => {}); await assentar(p, 1500); await stubSistema(); return p; }
    await sleep(300);
  }
  const p = app.windows().find(w => /index.html/.test(w.url()));
  const visto = p ? (await avaliar(p, `({ tema: window.FORK_HUB && FORK_HUB.getTheme(), estado: document.readyState, estantes: window.BS_FORK_BRIDGE && (BS_FORK_BRIDGE.getShelves() || []).map(x => x.id + ':' + (x.games || []).length).join(',') })`)).valor : null;
  throw new Error('o app não ficou pronto em 45 s: ' + JSON.stringify(visto) + ' janelas ' + app.windows().map(w => w.url().slice(-30)).join(' | '));
}
// Fecha o Electron que esta rodada abriu. Se o close não terminar em 10 s (visto depois de o app recarregar a janela
// para trocar o idioma), mata a árvore do processo, para não deixar Electron órfão.
async function fechar() {
  if (!app) return;
  const guia = await app.evaluate(() => global.__e2eGuiaSistema || null).catch(() => null);
  if (guia) console.log('[regressao] Guia pediu ao sistema (stub, nada mudou no Windows):', JSON.stringify(guia));
  const proc = app.process();
  await Promise.race([app.close().catch(e => console.warn('[regressao] close:', e.message)), sleep(10000)]);
  if (proc && proc.exitCode === null && proc.pid) {
    try { if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill('SIGKILL'); }
    catch (e) { console.warn('[regressao] matar o Electron:', e.message); }
  }
  app = null;
}

// ---------- rodada ----------
// Erro de código no renderer (variável indefinida, chamada de não-função) reprova o caso mesmo quando a tela parece
// certa: o shelf indefinido da página do jogo (16/12/2026) era engolido por um catch e a aba só dizia "não vinculado".
const ERRO_DE_CODIGO = /\b(\w+ is not defined|is not a function|Cannot read properties of (undefined|null)|is not iterable)\b/;
const ignorarErro = t => /net::ERR_|Failed to load resource|favicon/.test(t);
async function rodada(lista, linhas) {
const temas = temaArg === 'todos' ? ['padrao', 'console'] : [temaArg];
for (const tema of temas) {
  const meus = lista.filter(c => c.tema === tema);
  if (!meus.length) continue;
  let s, errosJs = [];
  const abrir = async () => {
    s = await subir(tema);
    s.on('pageerror', e => errosJs.push(String(e && e.message || e)));
    s.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && ERRO_DE_CODIGO.test(m.text()) && !ignorarErro(m.text())) errosJs.push(m.text()); });
  };
  for (const c of meus) {
    // Depois de uma falha o app sobe de novo: a tela que ela deixou para trás reprovava dezenas de casos seguidos (23/12/2026).
    if (!app) { try { await abrir(); } catch (e) { linhas.push({ id: c.id, res: 'falha nova', motivo: 'boot: ' + e.message }); await fechar(); continue; } }
    errosJs = [];
    let motivo = null;
    try {
      const z = await avaliar(s, zerar(tema));
      if (z.erro) motivo = 'zerar: ' + z.erro;
      for (const p of c.zerar || []) if (!motivo) motivo = await passo(s, p);
      if (diag) console.log(`  [diag] ${c.id} depois do zerar: ${JSON.stringify((await avaliar(s, ESTADO)).valor)}`);
      for (const p of c.preparo || []) if (!motivo) motivo = await passo(s, p);
      if (diag) console.log(`  [diag] ${c.id} depois do preparo: ${JSON.stringify((await avaliar(s, ESTADO)).valor)}`);
      for (const p of c.entrada || []) if (!motivo) motivo = await passo(s, p);
      if (!motivo && c.rodar) motivo = await c.rodar(s, { avaliar, sleep, tecla, dados, app, telas });
      if (!motivo) motivo = await conferir(s, c.espera || []);
    } catch (e) { motivo = 'roteiro: ' + e.message; }
    const codigo = errosJs.filter(t => ERRO_DE_CODIGO.test(t));
    if (!motivo && codigo.length && !c.ignorarErroJs) motivo = 'erro de código no console: ' + codigo[0].slice(0, 160);
    try {
      await s.screenshot({ path: path.join(telas, `${c.id}.png`) });
    } catch {}
    const conhecida = c.conhecido === 'falha';
    const res = !motivo ? (conhecida ? 'passou (era falha conhecida)' : 'passou') : (conhecida ? 'falha conhecida' : 'falha nova');
    linhas.push({ id: c.id, res, motivo: motivo ? motivo + (conhecida ? ` | conhecido: ${c.motivoConhecido}` : '') : '' });
    for (const p of c.depois || []) { try { await passo(s, p); } catch {} }
    if (motivo) await fechar();
  }
  await fechar();
}
}

const linhas = [];
await rodada(casos, linhas);
// Falha nova que passa numa segunda rodada, com app novo, é instabilidade do roteiro, não regressão: sai como "instável"
// (aparece no resumo para ser firmada) e não custa uma validação manual. --sem-repetir desliga.
const novas = linhas.filter(l => l.res === 'falha nova' && !l.motivo.startsWith('boot:') && !l.motivo.startsWith('erro de código'));
if (novas.length && !process.argv.includes('--sem-repetir')) {
  console.log(`\n[regressao] repetindo ${novas.length} falha(s) nova(s) com o app novo para separar instabilidade...`);
  const segunda = [];
  await rodada(casos.filter(c => novas.some(l => l.id === c.id)), segunda);
  for (const l of novas) {
    const r = segunda.find(x => x.id === l.id);
    if (r && r.res === 'passou') { l.res = 'instável'; l.motivo = 'passou na repetição; na 1ª: ' + l.motivo; }
  }
}

const w = Math.max(4, ...linhas.map(l => l.id.length));
console.log(`\n${'caso'.padEnd(w)}  ${'resultado'.padEnd(18)}  motivo`);
for (const l of linhas) console.log(`${l.id.padEnd(w)}  ${l.res.padEnd(18)}  ${l.motivo}`);
const cont = k => linhas.filter(l => l.res === k).length;
console.log(`\n${linhas.length} casos · passou ${cont('passou')} · falha conhecida ${cont('falha conhecida')} · falha nova ${cont('falha nova')} · instável ${cont('instável')} · telas em ${telas}`);
limparCompilado();
for (const p of pastas) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { console.warn('[regressao] não apagou', p, e.message); } }
if (docDesatualizado) console.warn('AVISO: docs/MAPA-INTERACOES.md desatualizado (rode node scripts/regressao/gerar-doc.mjs).');
process.exit(cont('falha nova') ? 1 : 0);
