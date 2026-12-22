'use strict';
// CONTRATO: M1, M2 e volume do ROG Ally nunca param de responder entre versões (dono, 22/12/2026).
// Cada teste é uma quebra que existia na 1.39.0-nightling.2. Este arquivo roda também no portão de publicação
// (scripts/portao-ally.mjs), onde teste pulado conta como falha. Não apague nem afrouxe um caso sem o dono pedir.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createAllyController } = require('../../main/fork/ally-controller');
const { createSystemGuideManager } = require('../../main/fork/system-guide');
const { createConsoleBootManager, SHELL_HOST_CS, compileShellHostExe } = require('../../main/fork/console-boot');
const { testarVigiaVolume, testarTeclasVolume, ESPERADO } = require('../../scripts/regressao/teclas-volume.cjs');

const WIN = process.platform === 'win32';
function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ally-contrato-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return dir;
}
const volta = () => new Promise(r => setTimeout(r, 30));

// relógio de mentira: o teste anda o tempo e vê o que o app faria
function relogio() {
  let agora = 1000, seq = 0; const fila = new Map();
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

// chip de mentira que guarda o que o M1/M2 mandam de verdade
function chip() {
  const c = { presente: true, erro: '', teclas: 'fabrica', chamadas: [] };
  c.runHelper = async (acao, modo, keys = 0) => {
    c.chamadas.push(acao);
    if (c.erro) return { ok: false, found: false, pid: '', error: c.erro, keys: '' };
    if (!c.presente) return { ok: true, found: false, pid: '', error: '', keys: '' };
    if (keys === 1) c.teclas = 'guia'; else if (keys === 2) c.teclas = 'fabrica';
    return { ok: true, found: true, pid: '1B4C', error: '', keys: keys ? 'ok' : '' };
  };
  return c;
}
function ally(t, c, { dir = tmp(t), f13 = true } = {}) {
  const r = relogio();
  const a = createAllyController({ dataDir: dir, runHelper: c.runHelper, setTimer: r.setTimer, now: r.now, guideKeys: () => f13, log: () => {} });
  return { a, r, dir };
}

test('M1/M2: controle que demora a aparecer no boot é gravado assim que aparece', async t => {
  const c = chip(); c.presente = false;
  const { a, r } = ally(t, c);
  a.startup();
  await r.andar(12000);
  assert.equal(c.teclas, 'fabrica');
  c.presente = true;
  await r.andar(120000);
  assert.equal(c.teclas, 'guia', 'antes, a 1ª procura vazia virava "não tem Ally" até reabrir o app');
  assert.equal(a.getState().available, true);
});

test('M1/M2: ajudante que falha nas duas primeiras vezes (1ª abertura da versão nova) é tentado de novo', async t => {
  const c = chip(); c.erro = 'tempo esgotado (20 s)';
  const { a, r } = ally(t, c);
  a.startup();
  await r.andar(8000);
  c.erro = '';
  await r.andar(120000);
  assert.equal(c.teclas, 'guia');
});

test('M1/M2: tentativa atrasada do boot respeita o modo que a pessoa escolheu no meio', async t => {
  const c = chip(); c.presente = false;
  const { a, r } = ally(t, c);
  a.startup();
  await r.andar(7000);
  c.presente = true;
  await a.setMode('desktop');
  await r.andar(200000);
  assert.equal(a.getState().applied, 'desktop');
});

test('M1/M2: jogo que abre com o Armoury Crate trocando os botões volta a abrir o Guia', async t => {
  const c = chip();
  const { a, r } = ally(t, c);
  a.startup(); await r.andar(1000);
  assert.equal(c.teclas, 'guia');
  a.setContext({ inGame: true }, 'jogo abriu');
  await r.andar(2000);
  c.teclas = 'fabrica'; // o perfil do jogo no Armoury Crate regravou o controle
  await r.andar(10000);
  assert.equal(c.teclas, 'guia');
  await r.andar(9000);
  c.teclas = 'fabrica'; // e de novo, com o jogo já carregando
  await r.andar(60000);
  assert.equal(c.teclas, 'guia');
});

test('M1/M2: fechar o jogo regrava os botões, e jogo aberto não troca o modo dos analógicos', async t => {
  const c = chip();
  const { a, r } = ally(t, c);
  a.startup(); await r.andar(1000);
  const sets = c.chamadas.filter(x => x === 'set').length;
  a.setContext({ inGame: true }, 'jogo abriu'); await r.andar(100000);
  c.teclas = 'fabrica';
  a.setContext({ inGame: false }, 'jogo fechou'); await r.andar(10000);
  assert.equal(c.teclas, 'guia');
  assert.equal(c.chamadas.filter(x => x === 'set').length, sets, 'só as teclas são regravadas');
});

test('M1/M2: abrir o Guia de outro jeito ou voltar ao Orbitals conserta os botões, no máximo uma vez por minuto', async t => {
  const c = chip();
  const { a, r } = ally(t, c);
  a.startup(); await r.andar(61000);
  c.teclas = 'fabrica';
  const antes = c.chamadas.length;
  a.healKeys('Guia aberto'); a.healKeys('Orbitals em foco'); await r.andar(100);
  a.healKeys('Guia aberto'); await r.andar(100);
  assert.equal(c.teclas, 'guia');
  assert.equal(c.chamadas.length, antes + 1);
});

test('M1/M2: quem não escolheu F13 nunca tem os botões mexidos, nem em jogo; PC sem Ally para de procurar', async t => {
  const c = chip();
  const { a, r } = ally(t, c, { f13: false });
  a.startup(); await r.andar(1000);
  a.setContext({ inGame: true }, 'jogo abriu'); await r.andar(100000);
  a.healKeys('Guia aberto'); await r.andar(100);
  assert.equal(c.chamadas.includes('keys'), false);
  const semAlly = chip(); semAlly.presente = false;
  const s = ally(t, semAlly);
  s.a.startup(); await s.r.andar(600000);
  const n = semAlly.chamadas.length;
  assert.ok(n <= 8, `procurou ${n} vezes`);
  for (let i = 0; i < 5; i++) { s.a.setContext({ inGame: i % 2 === 0 }, 'jogo'); await s.r.andar(100000); }
  assert.equal(semAlly.chamadas.length, n);
});

test('M1/M2: o ajudante de verdade aceita a ação "keys" sem trocar o modo', { skip: !WIN }, () => {
  const { buildHelperScript } = require('../../main/fork/ally-controller');
  const s = buildHelperScript('C:\\x.dll');
  const cs = s.slice(s.indexOf("$src = @'") + 9, s.indexOf("\n'@"));
  const falso = `using System; public static class OrbitalsAllyHid { public static string Find(){return "1B4C|x";} public static string SetMode(string p, byte m){Console.WriteLine("MODO"+m);return "ok";} public static string SetKeys(string p, int k){Console.WriteLine("TECLAS"+k);return "ok";} }`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ally-ps-'));
  try {
    const f = path.join(dir, 'h.ps1');
    fs.writeFileSync(f, '\ufeff' + s.replace(cs, () => '\n' + falso).replace("'C:\\x.dll'", () => `'${path.join(dir, 'x.dll').replace(/'/g, "''")}'`), 'utf8');
    const run = (...a) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f, ...a], { encoding: 'utf8' });
    const k = run('keys', '0', '1');
    assert.match(k, /TECLAS1/); assert.doesNotMatch(k, /MODO/); assert.match(k, /"keys":\s*"ok"/);
    const m = run('set', '3', '1');
    assert.ok(m.indexOf('MODO3') >= 0 && m.indexOf('MODO3') < m.indexOf('TECLAS1'), 'teclas sempre depois do modo');
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

// ----- atalhos no Windows -----
function guia(t, salvo, { dir = tmp(t) } = {}) {
  if (salvo) fs.writeFileSync(path.join(dir, 'guide-config.json'), typeof salvo === 'string' ? salvo : JSON.stringify(salvo));
  const reg = new Map(), ocupados = new Set(), r = relogio(), logs = [];
  const gs = { register: (a, fn) => { if (ocupados.has(a) || reg.has(a)) return false; reg.set(a, fn); return true; }, unregister: a => reg.delete(a) };
  const m = createSystemGuideManager({ dataDir: dir, log: (...x) => logs.push(x.join(' ')), setTimer: r.setTimer, clearTimer: r.clearTimer });
  t.after(() => m.stop());
  return { m, gs, reg, ocupados, r, dir, logs };
}

test('M1/M2: com F13 escolhido as três teclas valem ao abrir, sem esperar o controle responder', t => {
  const g = guia(t, { guideHotkey: 'F13' }); let abriu = 0;
  g.m.applyHotkey(g.gs, () => { abriu++; });
  assert.deepEqual([...g.reg.keys()].sort(), ['F13', 'F17', 'F18']);
  g.reg.get('F17')();
  assert.equal(abriu, 1);
});

test('M1/M2: teclas ainda presas pela versão antiga, no reinício da atualização, são pegas quando ela fecha', async t => {
  const g = guia(t, { guideHotkey: 'F13' });
  for (const k of ['F13', 'F17', 'F18']) g.ocupados.add(k);
  g.m.applyHotkey(g.gs, () => {});
  assert.equal(g.reg.size, 0);
  await g.r.andar(4000);
  g.ocupados.clear();
  await g.r.andar(60000);
  assert.deepEqual([...g.reg.keys()].sort(), ['F13', 'F17', 'F18']);
  assert.equal(g.logs.filter(l => /already taken.*F17/.test(l)).length, 1, 'o log não enche a cada tentativa');
});

test('M1/M2: só uma das duas teclas presa também é recuperada', async t => {
  const g = guia(t, { guideHotkey: 'F13' });
  g.ocupados.add('F18');
  g.m.applyHotkey(g.gs, () => {});
  g.m.setAllyKeys(true);
  assert.equal(g.reg.has('F18'), false);
  g.ocupados.clear();
  await g.r.andar(60000);
  assert.equal(g.reg.has('F18'), true);
});

test('M1/M2: atalho trocado ou app fechando não deixa tentativa antiga pegar a tecla de volta', async t => {
  const g = guia(t, { guideHotkey: 'F13' });
  g.ocupados.add('F13');
  g.m.applyHotkey(g.gs, () => {});
  g.m.setConfig({ guideHotkey: 'Alt+G' });
  g.m.setAllyKeys(false);
  g.ocupados.clear();
  await g.r.andar(60000);
  assert.deepEqual([...g.reg.keys()], ['Alt+G']);
  g.m.stop();
  await g.r.andar(60000);
  assert.equal(g.reg.size, 0);
});

test('M1/M2: escolha F13 sobrevive a arquivo cortado no desligamento, em vez de voltar calada para Alt+G', t => {
  const g = guia(t, null);
  g.m.setConfig({ guideHotkey: 'F13' });
  for (let i = 0; i < 20; i++) g.m.setConfig({ autoPauseOnGuide: i % 2 === 0 }); // ajustes seguidos não se atropelam
  assert.equal(g.logs.length, 0);
  fs.writeFileSync(path.join(g.dir, 'guide-config.json'), '{"guideHot');
  const g2 = guia(t, null, { dir: g.dir });
  assert.equal(g2.m.getConfig().guideHotkey, 'F13');
  assert.ok(g2.logs.some(l => /guide-config/.test(l)));
});

// ----- volume sem o Explorer -----
function boot(t, { argv = ['Orbitals.exe', '--console-shell-boot'], explorer = false, atual = true } = {}) {
  const dir = tmp(t), bin = path.join(dir, 'bin'), filhos = [];
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'MeuHubShellHost.exe'), 'x');
  fs.writeFileSync(path.join(bin, 'MeuHubShellHost.cs'), '\ufeff' + (atual ? SHELL_HOST_CS : 'guardião antigo'));
  const r = relogio();
  const m = createConsoleBootManager({
    dataDir: dir, platform: 'win32', argv, startupAppsDelayMs: 3600000, log: () => {}, keeperTimer: r.setTimer,
    compilerAdapter: () => path.join(bin, 'MeuHubShellHost.exe'),
    registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => true },
    explorerAdapter: { isShellRunning: async () => explorer },
    spawnFn: (file, args) => { const c = new EventEmitter(); c.unref = () => {}; c.file = file; c.args = args; filhos.push(c); return c; }
  });
  return { m, r, filhos, exe: path.join(bin, 'MeuHubShellHost.exe') };
}

test('volume: a versão nova liga o próprio vigia no boot console, sem esperar o próximo login', async t => {
  const b = boot(t);
  await b.m.startup(); await b.r.andar(100);
  assert.equal(b.filhos.length, 1);
  assert.equal(b.filhos[0].file, b.exe);
  assert.deepEqual(b.filhos[0].args, ['--volume-keys', String(process.pid)]);
});

test('volume: vigia que cai volta sozinho', async t => {
  const b = boot(t);
  await b.m.startup(); await b.r.andar(100);
  b.filhos[0].emit('exit', 1); await b.r.andar(70000);
  assert.equal(b.filhos.length, 2);
  b.filhos[1].emit('error', new Error('EBUSY')); b.filhos[1].emit('exit', 1); await b.r.andar(70000);
  assert.equal(b.filhos.length, 3, 'erro e saída do mesmo vigia contam uma vez');
});

test('volume: na área de trabalho o vigia não sobe; reaberto sem Explorer e sem a marca do boot, sobe', async t => {
  const d = boot(t, { argv: ['Orbitals.exe'], explorer: true });
  await d.m.startup(); await d.r.andar(100);
  assert.equal(d.filhos.length, 0);
  const s = boot(t, { argv: ['Orbitals.exe'], explorer: false });
  await s.m.startup(); await s.r.andar(100);
  assert.equal(s.filhos.length, 1);
});

test('volume: guardião de versão antiga nunca recebe o pedido do vigia (ele abriria outro Orbitals)', async t => {
  const b = boot(t, { atual: false });
  await b.m.startup(); await b.r.andar(200000);
  assert.equal(b.filhos.length, 0);
});

test('volume: guardião pega as teclas no Windows de verdade, repete ao segurar e solta ao sair', { skip: !WIN }, () => {
  const r = testarTeclasVolume(SHELL_HOST_CS, { vezes: 2 });
  assert.equal(r.status, 'ok', r.detalhe || '');
  assert.equal(r.steps, ESPERADO.steps);
  assert.equal(r.keys, ESPERADO.keys);
});

test('volume: teclas presas por outro programa são pegas quando ele solta; o Explorer de volta assume e, se sair, o vigia retoma', { skip: !WIN }, () => {
  const r = testarVigiaVolume(SHELL_HOST_CS);
  assert.equal(r.status, 'ok', r.detalhe || '');
  assert.deepEqual(r.fases, { preso: '', solto: 'AF', explorer: '', semExplorer: 'AF' });
});

test('volume: o vigia de verdade fecha sozinho quando o Orbitals fecha', { skip: !WIN }, async t => {
  const dir = tmp(t);
  const exe = compileShellHostExe(path.join(dir, 'bin'));
  const app = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true });
  const vigia = spawn(exe, ['--volume-keys', String(app.pid)], { stdio: 'ignore', windowsHide: true });
  const saiu = new Promise(r => vigia.once('exit', r));
  try {
    await new Promise(r => setTimeout(r, 3000));
    assert.equal(vigia.exitCode, null, 'fica de pé enquanto o Orbitals está aberto');
    app.kill();
    const fim = await Promise.race([saiu, new Promise(r => setTimeout(() => r('ainda aberto'), 10000))]);
    assert.equal(fim, 0);
  } finally { app.kill(); vigia.kill(); }
});
