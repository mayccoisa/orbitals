#!/usr/bin/env node
// Prova que os testes do ROG Ally pegam a quebra (dono, 22/12/2026). A nightling.3 saiu com tudo verde e os botões mudos:
// teste verde só vale se ele fica VERMELHO quando o código quebra. Aqui cada peça do M1/M2 e da troca de modo é quebrada de
// propósito, numa cópia temporária, e pelo menos um teste tem de reprovar. Sobreviveu uma sabotagem: a versão não sai.
// Uso: node scripts/ally-sabotagem.mjs [trecho do nome]   (nunca toca nos arquivos do projeto)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COPIAR = ['main', 'main.js', 'preload.js', 'preload-home.js', 'package.json', 'AGENTS.md', '.claude/skills/ally-botoes',
  'renderer/home.js', 'renderer/fork/onboarding/guide-button-modal.js', 'scripts', 'tests/fork/fixtures', 'tests/fork/ally-bancada.js'];
// do mais rápido ao mais lento: a sabotagem para no primeiro que reprova
const TESTES = ['ally-matriz', 'ally-maratona', 'ally-caminho', 'guide-m1-hotkey', 'ally-controller', 'ally-config-real', 'volume-barra'].map(f => `tests/fork/${f}.test.js`);

const CTRL = 'main/fork/ally-controller.js', GUIA = 'main/fork/system-guide.js', LIGA = 'main/fork/ally-guide.js',
  IDX = 'main/fork/index.js', MENU = 'main/homemenu.js', BOOT = 'main/fork/console-boot.js', TELA = 'renderer/home.js';
// [o que quebra, arquivo, trecho exato (aparece uma vez), como fica]. Código mudou e o trecho sumiu: atualize a linha, não apague.
export const SABOTAGENS = [
  ['a nightling.3 de novo: só F13 liga os botões', GUIA, `return ['F13', 'Ctrl+Shift+G'].includes(`, `return ['F13'].includes(`],
  ['F13 deixa de ligar os botões', GUIA, `return ['F13', 'Ctrl+Shift+G'].includes(`, `return ['Ctrl+Shift+G'].includes(`],
  ['toda tecla passa a mexer nos botões', GUIA, `return ['F13', 'Ctrl+Shift+G'].includes(normalizeGuideHotkey(hotkey));`, `return true;`],
  ['F17 deixa de ser registrada', GUIA, `const ALLY_KEYS = ['F17', 'F18'];`, `const ALLY_KEYS = ['F18'];`],
  ['tecla presa não é tentada de novo', GUIA, `complain('ally key already taken by another program:', k); retryHotkeys(); }`, `complain('ally key already taken by another program:', k); }`],
  ['segurar o botão abre e fecha o Guia', GUIA, `if (!again && guideTriggerFn) guideTriggerFn();`, `if (guideTriggerFn) guideTriggerFn();`],
  ['configuração cortada não usa a cópia', GUIA, `for (const f of [configFile, configFile + '.bak'])`, `for (const f of [configFile])`],
  ['o Guia não é avisado das teclas do controle', LIGA, `onKeys: on => guide.setAllyKeys(on)`, `onKeys: () => {}`],
  ['Armoury Crate que sobe ou cai não regrava', LIGA, `a => a.rewriteSoon('Armoury Crate subiu ou caiu')`, `() => {}`],
  ['fim do vigia do Armoury Crate não regrava', LIGA, `a => a.reapply('depois do Armoury Crate')`, `() => {}`],
  ['o vigia não avisa que o Armoury Crate subiu', BOOT, `item.name);\n          onStoreAppStep();`, `item.name);`],
  ['o vigia não avisa que o Armoury Crate caiu', BOOT, `lastProc = await procRunning();\n      onStoreAppStep();`, `lastProc = await procRunning();`],
  ['trocar o modo não manda as teclas', CTRL, `const keys = guideKeys ? 1 : (`, `const keys = false ? 1 : (`],
  ['gravou no controle e não registrou no Windows', CTRL, `try { onKeys(keys === 1); }`, `try { onKeys(false); }`],
  ['erro do ajudante volta a matar o boot', CTRL, `try { return await helper(...a); } catch (e) { return { ok: false, found: false, pid: '', error: e.message, keys: '' }; }`, `return helper(...a);`],
  ['boot que falha não insiste', CTRL, `if (!noAlly() && (!r.ok || r.keysFailed)) {`, `if (false) {`],
  ['desiste cedo do controle atrasado', CTRL, `const NO_ALLY_TRIES = 7;`, `const NO_ALLY_TRIES = 2;`],
  ['desiste sem olhar o tempo', CTRL, `const NO_ALLY_MS = 120000;`, `const NO_ALLY_MS = 0;`],
  ['PC sem Ally não solta F17 e F18 depois de desistir', CTRL, `if (noAlly()) semAlly(); else`, `if (noAlly()) {} else`],
  ['botões mudos sem nada no log', CTRL, `if (r.ok && !guideKeys) log(`, `if (false) log(`],
  ['jogo aberto ou fechado não regrava', CTRL, `if (ctx.inGame !== wasInGame) { healAround(ctx.inGame);`, `if (ctx.inGame !== wasInGame) {`],
  ['jogo: só a primeira regravação', CTRL, `const GAME_START_MS = [5000, 20000, 60000];`, `const GAME_START_MS = [5000];`],
  ['abrir o Guia não conserta os botões', CTRL, `return writeKeys(why);\n  }\n  function healAround`, `return Promise.resolve({ ok: true });\n  }\n  function healAround`],
  ['volta da suspensão tenta uma vez só', CTRL, `for (const ms of REAPPLY_RETRY_MS) {`, `for (const ms of []) {`],
  ['trocar a tecla na tela não chega ao controle', CTRL, `guideKeys = !!on;\n    return reapply('tecla do Guia mudou');`, `guideKeys = !!on;\n    return Promise.resolve({ ok: true });`],
  ['modo repetido volta a ser ignorado no controlador', CTRL, `'escolha do usuário', { force: true })`, `'escolha do usuário')`],
  ['modo repetido volta a ser ignorado na tela', TELA, `    if (!guideApi || !guideApi.allySetMode || allyBusy) return;\n`, `    if (!guideApi || !guideApi.allySetMode || allyBusy) return;\n    if (sys.ally && sys.ally.mode === mode) return;\n`],
  ['a tela trava depois de uma falha', TELA, `    } finally {\n      allyBusy = false;`, `    } finally {`],
  ['fechar o Guia não confirma o modo', CTRL, `const guideClosed = () => confirmChoice('Guia fechou');`, `const guideClosed = () => {};`],
  ['abrir o jogo não confirma o modo', CTRL, `if (ctx.inGame) confirmChoice('jogo abriu');`, ``],
  ['confirma só uma vez', CTRL, `const CONFIRM_MS = [1000, 4000];`, `const CONFIRM_MS = [1000];`],
  ['confirmação briga com o Command Center', CTRL, `const CHOICE_TTL_MS = 120000;`, `const CHOICE_TTL_MS = 1e9;`],
  ['"não tem Ally" vira para sempre', CTRL, `if (noAlly()) misses = NO_ALLY_TRIES - 2;`, `if (noAlly()) return Promise.resolve({ ok: true });`],
  ['Desktop escolhido vira Controle no chip', CTRL, `return mode === 'desktop' ? 'desktop' : 'controle';`, `return 'controle';`],
  ['menu: fechar no Início não avisa', MENU, `onShelf(action); onClosed();`, `onShelf(action);`],
  ['menu: fechar no jogo não avisa', MENU, `mouse(false);\n  onClosed(); // [FORK]`, `mouse(false);`],
  ['main.js não liga o aviso do menu', 'main.js', `onClosed: () => fork.onGuideClosed(), `, ``],
  ['o app não inicia o controle do Ally', IDX, `ally.startup().catch(`, `Promise.resolve().catch(`],
  ['o app não regrava na volta da suspensão', IDX, `ally.reapply('volta da suspensão')`, `Promise.resolve()`],
  ['o app não conserta ao voltar o foco', IDX, `'Orbitals em foco'); healAllyKeys('Orbitals em foco');`, `'Orbitals em foco');`],
  ['o app não liga os ganchos do Armoury Crate', IDX, `...ganchosArmoury(() => ally, logf),`, ``],
  ['o app compara a tecla por conta própria', IDX, `ally.setGuideKeys(usaBotoesDoAlly(next.guideHotkey))`, `ally.setGuideKeys(next.guideHotkey === 'F13')`],
  ['ponte do Guia sem a troca de modo', 'preload-home.js', `invoke('fork:ally:setMode'`, `invoke('fork:ally:mode'`],
  ['o vigia do volume não conta o nível', BOOT, `    report.Start();\n`, ``],
  ['o Orbitals não escuta o nível do volume', BOOT, `{ stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }`, `{ stdio: 'ignore', windowsHide: true }`],
  ['a barra aparece junto com a do Windows', BOOT, `return !explorerUp(); }); });\n    report`, `return true; }); });\n    report`],
  ['uma leitura que falha cala a barra para sempre', BOOT, `pause = 2000;\n        if (e.Message`, `return;\n        if (e.Message`],
  ['volume já no limite: apertar não mostra nada', BOOT, `(now != last || pressed)`, `(now != last)`],
  ['erro da barra derruba quem ouve o volume', BOOT, `catch (e) { logc('volume bar failed:', e.message); }`, `finally { }`],
  ['o app não desenha a barra do volume', IDX, `onVolume: v => {`, `onVolumeX: v => {`],
  ['tela "Botão do Guia" não grava a tecla', 'preload.js', `['guidePadHold', 'guideHotkey', 'holdR3ToOpen']`, `['guidePadHold', 'holdR3ToOpen']`]
];

function montar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ally-sabotagem-'));
  for (const f of [...COPIAR, ...TESTES]) fs.cpSync(path.join(REPO, f), path.join(dir, f), { recursive: true, filter: s => !/node_modules/.test(s) });
  return dir;
}
function testar(dir, arq) {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  return new Promise(ok => {
    const p = spawn(process.execPath, ['--test', '--test-reporter=tap', arq], { cwd: dir, env, windowsHide: true });
    let tap = ''; p.stdout.on('data', d => { tap += d; }); p.stderr.on('data', d => { tap += d; });
    const t = setTimeout(() => p.kill(), 120000);
    p.on('error', e => { clearTimeout(t); ok({ rodou: false, falhou: 0, tap: e.message }); });
    p.on('close', () => { clearTimeout(t); const n = k => Number((new RegExp(`^# ${k} (\\d+)`, 'm').exec(tap) || [])[1] ?? NaN); ok({ rodou: n('tests') > 1, falhou: n('fail') + n('cancelled'), tap }); });
  });
}

export async function sabotar(filtro = '') {
  const erros = [], fila = SABOTAGENS.filter(s => s[0].includes(filtro)), dirs = [];
  let pegas = 0;
  try {
    // sem sabotagem nenhuma a cópia tem de passar: senão tudo "seria pego" à toa
    const base = montar(); dirs.push(base);
    for (const f of TESTES) { const r = await testar(base, f); if (!r.rodou || r.falhou) return [`a cópia sem sabotagem já reprova em ${f}`]; }
    const operarios = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));
    await Promise.all(Array.from({ length: operarios }, async (_, i) => {
      const dir = i ? montar() : base; if (i) dirs.push(dir);
      for (let s; (s = fila.shift());) {
        const [nome, arq, de, para] = s, f = path.join(dir, arq), original = fs.readFileSync(f, 'utf8');
        const crlf = original.includes('\r\n'), txt = original.replace(/\r\n/g, '\n');
        const vezes = txt.split(de).length - 1;
        if (vezes !== 1) { erros.push(`${nome}: o trecho aparece ${vezes} vezes em ${arq}; o código mudou, atualize a sabotagem`); continue; }
        const novo = txt.replace(de, () => para);
        fs.writeFileSync(f, crlf ? novo.replace(/\n/g, '\r\n') : novo);
        let por = '';
        for (const t of TESTES) { const r = await testar(dir, t); if (!r.rodou || r.falhou) { por = path.basename(t, '.test.js'); break; } }
        fs.writeFileSync(f, original);
        if (por) { pegas++; console.log(`[sabotagem] pega    ${nome} (${por})`); }
        else { erros.push(`SOBREVIVEU: ${nome} (${arq}) e nenhum teste percebeu`); console.log(`[sabotagem] PASSOU  ${nome}`); }
      }
    }));
  } finally { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  console.log(`[sabotagem] ${pegas} quebras pegas, ${erros.length} problema(s)`);
  return erros;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const erros = await sabotar(process.argv[2] || '');
  for (const e of erros) console.error('[sabotagem] ' + e);
  process.exit(erros.length ? 1 : 0);
}
