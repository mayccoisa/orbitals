'use strict';
// CONTRATO: M1 e M2 do ROG Ally abrem o Guia com a configuração DE VERDADE do Ally do dono (22/12/2026).
// A 1.39.0-nightling.3 saiu com todos os testes de contrato verdes e o M1/M2 mudo: a gravação no controle só ligava com a
// tecla do Guia em F13, os testes só usavam F13, e o Ally do dono usa Ctrl+Shift+G. Aqui o Guia, o controle e o vigia do
// Armoury Crate são os de verdade, ligados pelo mesmo código que o app usa (main/fork/ally-guide.js); só o chip e o
// Windows são de mentira. Roda no portão de publicação. Não apague nem afrouxe um caso sem o dono pedir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { ligarAllyAoGuia, ganchosArmoury } = require('../../main/fork/ally-guide');
const { createSystemGuideManager, GUIDE_HOTKEY_PRESETS, usaBotoesDoAlly } = require('../../main/fork/system-guide');
const { createConsoleBootManager } = require('../../main/fork/console-boot');

const FIXTURE = path.join(__dirname, 'fixtures', 'ally-boot-nightling3.txt');

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ally-real-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return dir;
}

// relógio de mentira: o teste anda o tempo e vê o que o app faria
function relogio() {
  let agora = 1000, seq = 0; const fila = new Map();
  // O app grava em disco de verdade: com o PC ocupado a gravação passa de 15 ms, então o relógio só anda quando ela acaba.
  const volta = async () => { do await new Promise(r => setTimeout(r, 15)); while (process.getActiveResourcesInfo().some(x => x.startsWith('FSReq'))); };
  return {
    now: () => agora,
    setTimer: (fn, ms) => { fila.set(++seq, { at: agora + ms, fn }); return seq; },
    clearTimer: id => fila.delete(id),
    async andar(ms) {
      const fim = agora + ms;
      for (;;) {
        await volta();
        const prox = [...fila].filter(([, x]) => x.at <= fim).sort((a, b) => a[1].at - b[1].at)[0];
        if (!prox) break;
        fila.delete(prox[0]); agora = prox[1].at; prox[1].fn();
      }
      agora = fim; await volta();
    }
  };
}

function chip() {
  const c = { presente: true, teclas: 'fabrica', modo: 'controle', sets: 0 };
  c.runHelper = async (acao, modo, keys = 0) => {
    if (!c.presente) return { ok: true, found: false, pid: '', error: '', keys: '' };
    if (keys === 1) c.teclas = 'guia'; else if (keys === 2) c.teclas = 'fabrica';
    if (acao === 'set') { c.modo = modo === 3 ? 'desktop' : 'controle'; c.sets++; }
    return { ok: true, found: true, pid: '1B4C', error: '', keys: keys ? 'ok' : '' };
  };
  return c;
}

function aparelho(t, hotkey, { c = chip(), dir = tmp(t) } = {}) {
  if (hotkey !== undefined) fs.writeFileSync(path.join(dir, 'guide-config.json'), JSON.stringify({ guideHotkey: hotkey }));
  const r = relogio(), reg = new Map(), logs = [], log = (...x) => logs.push(x.join(' '));
  const gs = { register: (a, fn) => { if (reg.has(a)) return false; reg.set(a, fn); return true; }, unregister: a => reg.delete(a) };
  const guide = createSystemGuideManager({ dataDir: dir, log, setTimer: r.setTimer, clearTimer: r.clearTimer });
  t.after(() => guide.stop());
  const ap = { guide, reg, logs, c, r, dir, abriu: 0 };
  ap.ally = ligarAllyAoGuia({ guide, dataDir: dir, runHelper: c.runHelper, setTimer: r.setTimer, now: r.now, log });
  ap.ligar = async () => { guide.applyHotkey(gs, () => { ap.abriu++; }); ap.ally.startup(); await r.andar(1000); };
  // o botão físico: o que ele manda depende do que está gravado no chip agora
  ap.apertar = k => {
    const antes = ap.abriu, fn = c.teclas === 'guia' && reg.get(k === 'M1' ? 'F18' : 'F17');
    if (fn) fn();
    return ap.abriu > antes;
  };
  return ap;
}
const soltar = () => new Promise(r => setTimeout(r, 1150)); // o Guia ignora a repetição de segurar

for (const hotkey of ['Ctrl+Shift+G', 'ctrl+shift+g', 'F13']) {
  test(`M1/M2: com ${hotkey} salvo, os dois abrem o Guia logo depois do boot, sem o Armoury Crate`, async t => {
    const ap = aparelho(t, hotkey);
    await ap.ligar();
    assert.equal(ap.c.teclas, 'guia', 'o controle foi gravado');
    assert.equal(ap.apertar('M1'), true, 'M1');
    await soltar();
    assert.equal(ap.apertar('M2'), true, 'M2');
    assert.ok(ap.logs.some(l => l.includes('M1/M2: abrem o Guia')), 'o log conta que gravou');
  });
}

test('M1/M2: com o Armoury Crate de pé mandando Ctrl+Shift+G, o atalho antigo continua abrindo o Guia', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  ap.reg.get('CommandOrControl+Shift+G')();
  assert.equal(ap.abriu, 1);
});

test('M1/M2: toda tecla do Guia tem resposta decidida, e tecla nova na lista obriga a decidir', () => {
  const decidido = { 'Alt+G': false, 'Ctrl+Shift+G': true, 'Ctrl+Alt+G': false, F9: false, F13: true, off: false };
  assert.deepEqual(Object.fromEntries(GUIDE_HOTKEY_PRESETS.map(k => [k, usaBotoesDoAlly(k)])), decidido);
});

test('M1/M2: Ally com outra tecla do Guia não tem os botões mexidos, e o log diz por quê em vez de calar', async t => {
  const ap = aparelho(t, 'Alt+G');
  await ap.ligar();
  assert.equal(ap.c.teclas, 'fabrica');
  assert.ok(ap.logs.some(l => l.includes('M1/M2 não abrem o Guia') && l.includes('Alt+G')), ap.logs.join('\n'));
});

test('M1/M2: PC sem Ally com Ctrl+Shift+G devolve F17 e F18 ao Windows', async t => {
  const c = chip(); c.presente = false;
  const ap = aparelho(t, 'Ctrl+Shift+G', { c });
  await ap.ligar();
  await ap.r.andar(600000);
  assert.deepEqual([...ap.reg.keys()], ['CommandOrControl+Shift+G']);
});

test('M1/M2: trocar a tecla na tela liga e desliga a gravação na hora', async t => {
  const ap = aparelho(t, 'Alt+G');
  await ap.ligar();
  for (const [k, espera] of [['Ctrl+Shift+G', 'guia'], ['F13', 'guia'], ['Alt+G', 'fabrica'], ['Ctrl+Shift+G', 'guia']]) {
    const next = ap.guide.setConfig({ guideHotkey: k });
    ap.ally.setGuideKeys(usaBotoesDoAlly(next.guideHotkey));
    await ap.r.andar(1000);
    assert.equal(ap.c.teclas, espera, k);
    assert.equal(ap.reg.has('F18'), espera === 'guia', k);
  }
});

test('M1/M2: atualizar de versão (app novo, mesma pasta de dados) mantém os botões', async t => {
  const c = chip(), dir = tmp(t);
  const velho = aparelho(t, 'Ctrl+Shift+G', { c, dir });
  await velho.ligar();
  velho.guide.stop();
  c.teclas = 'fabrica';
  const novo = aparelho(t, undefined, { c, dir });
  await novo.ligar();
  assert.equal(novo.guide.getConfig().guideHotkey, 'Ctrl+Shift+G');
  assert.equal(novo.apertar('M1'), true);
});

// O boot de 18:08 de 22/12 no Ally: sem o Explorer o Armoury Crate sobe e o Windows o encerra, três vezes em ~2,5 min.
// Cada subida pode regravar o controle; esperar o vigia desistir deixaria os botões mudos esse tempo todo.
test('M1/M2: Armoury Crate que sobe e morre no boot console não deixa os botões mudos entre as tentativas', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  let vivo = false, subiu = 0, subidas = 0, mudoDesde = 0, piorMudo = 0, fim = false;
  const m = createConsoleBootManager({
    dataDir: ap.dir, platform: 'win32', argv: [], log: () => {},
    registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null }, explorerAdapter: { isShellRunning: async () => false },
    storeWindowFinder: async () => 0,
    storeActivator: async () => { vivo = true; subidas++; subiu = ap.r.now(); ap.c.teclas = 'fabrica'; return { ok: true, pid: 1 }; },
    processLister: async () => (vivo ? ['armourycratese'] : []),
    ...ganchosArmoury(() => ap.ally, () => {})
  });
  m.activateStoreApp({ name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', procName: 'ArmouryCrateSE' }, {
    pollIntervalMs: 5000, now: ap.r.now, sleep: ms => new Promise(ok => ap.r.setTimer(ok, ms))
  }).then(() => { fim = true; });
  for (let i = 0; i < 80 && !fim; i++) {
    if (vivo && ap.r.now() - subiu > 46000) vivo = false;
    if (ap.c.teclas === 'guia') mudoDesde = 0;
    else { mudoDesde = mudoDesde || ap.r.now(); piorMudo = Math.max(piorMudo, ap.r.now() - mudoDesde); }
    await ap.r.andar(5000);
  }
  assert.equal(fim, true);
  assert.ok(subidas >= 3, `subiu ${subidas} vezes`);
  assert.ok(piorMudo <= 15000, `ficou ${piorMudo / 1000} s sem responder`);
});

test('M1/M2: o app usa a mesma ligação que estes testes, sem comparar a tecla por conta própria', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main', 'fork', 'index.js'), 'utf8');
  assert.match(src, /ally = ligarAllyAoGuia\(\{/);
  assert.match(src, /\.\.\.ganchosArmoury\(\(\) => ally/);
  assert.match(src, /ally\.setGuideKeys\(usaBotoesDoAlly\(next\.guideHotkey\)\)/);
  assert.doesNotMatch(src, /['"]F13['"]/, 'a regra mora só em usaBotoesDoAlly (system-guide.js)');
  assert.ok(src.indexOf('guide.applyHotkey(globalShortcut') < src.indexOf('ally.startup()'), 'atalho antes do controle');
  assert.match(src, /powerMonitor\.on\('resume'[^\n]*ally\.reapply/);
  assert.match(src, /w\.on\('focus'[^\n]*healAllyKeys/);
  assert.equal((src.match(/allyCtx\(\{ inGame: true \}/g) || []).length, 2, 'jogo aberto e jogo em andamento');
  assert.equal((src.match(/allyCtx\(\{ inGame: false \}/g) || []).length, 2, 'jogo fechado e jogo que não abriu');
});

// ----- troca Controle / Desktop / Automático pelo Guia -----
// 22/12/2026, 23:23 no Ally: o chip aceitou o modo escolhido no Guia, o dono fechou o Guia, o jogo voltou para a frente e o
// modo não valeu; só o Command Center resolveu. O Orbitals não sabe quando o programa da ASUS troca o modo por fora.
test('modo: trocado por fora (Command Center), escolher no Guia o modo que o Orbitals acha que já vale funciona', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  ap.c.modo = 'desktop'; // a ASUS trocou; o Orbitals ainda acha que é controle
  assert.equal((await ap.ally.setMode('controle')).ok, true);
  assert.equal(ap.c.modo, 'controle');
});

for (const escolha of ['controle', 'desktop']) {
  test(`modo: ${escolha} escolhido no Guia continua valendo depois que o Guia fecha e o jogo volta para a frente`, async t => {
    const ap = aparelho(t, 'Ctrl+Shift+G');
    await ap.ligar();
    ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(70000);
    await ap.ally.setMode(escolha);
    ap.ally.guideClosed();
    ap.c.modo = escolha === 'controle' ? 'desktop' : 'controle'; // a ASUS reage à troca de janela
    ap.c.teclas = 'fabrica';
    await ap.r.andar(6000);
    assert.equal(ap.c.modo, escolha);
    assert.equal(ap.c.teclas, 'guia', 'e o M1/M2 vai junto');
  });
}

test('modo: escolhido antes de abrir o jogo é confirmado quando o jogo abre', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  await ap.ally.setMode('controle');
  ap.ally.setContext({ inGame: true }, 'jogo abriu');
  ap.c.modo = 'desktop';
  await ap.r.andar(6000);
  assert.equal(ap.c.modo, 'controle');
});

test('modo: sem escolha recente, fechar o Guia não briga com o que a pessoa trocou no Command Center', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  await ap.ally.setMode('controle');
  ap.ally.guideClosed(); await ap.r.andar(10000);
  ap.c.modo = 'desktop';
  const n = ap.c.sets;
  ap.ally.guideClosed(); await ap.r.andar(10000);
  await ap.ally.setMode('controle'); await ap.r.andar(300000);
  ap.c.modo = 'desktop';
  ap.ally.guideClosed(); await ap.r.andar(10000);
  assert.equal(ap.c.modo, 'desktop', 'escolha de 5 min atrás já não conta');
  assert.equal(ap.c.sets, n + 1);
});

test('modo: escolha nova no meio da confirmação vence a antiga', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  await ap.ally.setMode('desktop');
  ap.ally.guideClosed(); await ap.r.andar(1500);
  await ap.ally.setMode('controle');
  await ap.r.andar(10000);
  assert.equal(ap.c.modo, 'controle');
});

test('modo: fechar o Guia avisa o controle, do menu até o chip', async () => {
  const raiz = path.join(__dirname, '..', '..');
  const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
  assert.match(ler('main.js'), /homemenu\.init\([\s\S]{0,400}onClosed: \(\) => fork\.onGuideClosed\(\)/);
  assert.match(ler('main/fork/index.js'), /onGuideClosed: \(\) => \{ if \(ally\) ally\.guideClosed\(\); \}/);
  const menu = ler('main/homemenu.js');
  assert.equal((menu.match(/onClosed\(\)/g) || []).length, 2, 'fechado no Início e fechado no jogo');
  assert.doesNotMatch(ler('renderer/home.js'), /sys\.ally\.mode === mode\) return/, 'a tela não ignora a escolha do modo que ela acha ativo');
});

// ----- conferência no aparelho pelo log (scripts/ally-conferir.mjs) -----
test('conferência no Ally: o log real da nightling.3 reprova, e o boot com os botões gravados passa', async () => {
  const { conferir } = await import('../../scripts/ally-conferir.mjs');
  const real = fs.readFileSync(FIXTURE, 'utf8');
  const gravou = '[2026-12-23T02:17:41.025Z] [fork:ally] M1/M2: abrem o Guia (F18 e F17)\n';
  const ruim = conferir(real);
  assert.equal(ruim.ok, false);
  assert.equal(ruim.versao, '1.39.0-nightling.3');
  const bom = conferir(real + gravou);
  assert.equal(bom.ok, true, bom.motivo);
  assert.equal(conferir(real + gravou + '[2026-12-23T02:17:42.000Z] ally key already taken by another program: F18\n').ok, false);
  assert.equal(conferir(real + gravou + '[2026-12-23T02:17:43.000Z] [fork:ally] M1/M2 não gravados no controle: setfeature 31\n').ok, false);
  assert.equal(conferir(gravou + real).ok, false, 'gravação de uma abertura anterior não vale para esta');
  assert.equal(conferir('').ok, false);
});
