'use strict';
// Atualização que falhava com o YouTube Music aberto (25/12/2026): ele herdava o vigia de falhas do Orbitals, que ficava
// vivo depois de o app fechar e segurava o "Orbitals Game.exe".
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile, execFileSync, ChildProcess } = require('node:child_process');
const { promisify } = require('node:util');
const { install, withoutPipe, PIPE_VAR } = require('../../main/fork/util/crashpad-env');
const { buildWindowsSwapScript } = require('../../main/fork/auto-updater');

const WIN = process.platform === 'win32';
const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-crashpad-'));
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('crashpad: só a variável do vigia sai do ambiente', () => {
  assert.deepEqual(withoutPipe(['A=1', `${PIPE_VAR}=x`, 'chrome_crashpad_pipe_name=y', `B=${PIPE_VAR}=z`]), ['A=1', `B=${PIPE_VAR}=z`]);
  assert.equal(withoutPipe(undefined), undefined);
});

test('crashpad: ligar duas vezes não embrulha de novo, e classe estranha não quebra', () => {
  class Falso { spawn(o) { return o; } }
  assert.equal(install(Falso), true);
  const uma = Falso.prototype.spawn;
  assert.equal(install(Falso), false);
  assert.equal(Falso.prototype.spawn, uma);
  const pedido = { file: 'x', envPairs: [`${PIPE_VAR}=p`, 'A=1'] };
  assert.deepEqual(new Falso().spawn(pedido), { file: 'x', envPairs: ['A=1'] });
  assert.equal(pedido.envPairs.length, 2, 'o pedido original não muda');
  assert.equal(install({}), false);
});

test('crashpad: programa aberto pelo app não herda o vigia; o próprio app continua com ele', async () => {
  const original = ChildProcess.prototype.spawn;
  const antes = process.env[PIPE_VAR];
  const ver = ['-e', `process.stdout.write(String(process.env.${PIPE_VAR}) + '|' + process.env.ORBITALS_OUTRA)`];
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', ORBITALS_OUTRA: 'fica', [PIPE_VAR]: 'cano' };
  const run = promisify(execFile);
  try {
    process.env[PIPE_VAR] = 'cano';
    assert.equal((await run(process.execPath, ver, { env })).stdout, 'cano|fica', 'sem o conserto ele herda');
    // o child_process usa sempre a própria classe: embrulha a de verdade e desfaz no fim
    ChildProcess.prototype.spawn = function (o) { return original.call(this, o); };
    assert.equal(install(), true);
    assert.equal((await run(process.execPath, ver, { env })).stdout, 'undefined|fica');
    assert.equal(process.env[PIPE_VAR], 'cano');
  } finally {
    ChildProcess.prototype.spawn = original;
    if (antes === undefined) delete process.env[PIPE_VAR]; else process.env[PIPE_VAR] = antes;
  }
});

test('crashpad: a entrada liga a proteção antes de carregar o main.js', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../main/fork/entrada.js'), 'utf8');
  const liga = src.indexOf("require('./util/crashpad-env').install()");
  assert.ok(liga > 0 && liga < src.indexOf("require('../../main.js')"));
});

// Uma cópia do cmd.exe faz de app: fica aberta com "--type=crashpad-handler" na linha de comando e o Windows trava o exe.
function ajudante(tmp, exe, pairs) {
  const file = path.join(tmp, 'ajudante.ps1');
  const resultFile = path.join(tmp, 'result.json');
  const logFile = path.join(tmp, 'helper.log');
  fs.writeFileSync(file, '\ufeff' + buildWindowsSwapScript({ fromVer: '1.0.0', toVer: '1.1.0', pairs, keepDir: path.join(tmp, 'rollback'), waitPid: 0, appExe: exe, resultFile, logFile }), 'utf8');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
  return { res: JSON.parse(fs.readFileSync(resultFile, 'utf8')), log: fs.readFileSync(logFile, 'utf8') };
}
function appFalso(tmp) {
  const exe = path.join(tmp, "App d'Teste.exe"); // o apóstrofo prova as aspas do script
  fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'cmd.exe'), exe);
  return exe;
}
async function limpar(tmp, filhos) {
  for (const c of filhos) { if (c.exitCode === null && c.signalCode === null) { const saiu = new Promise(r => c.once('exit', r)); c.kill(); await saiu; } }
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

test('atualizador: vigia antigo que segura o exe é encerrado e a troca acontece', { skip: !WIN }, async () => {
  const tmp = mkTemp();
  const exe = appFalso(tmp);
  const novo = path.join(tmp, 'novo.exe');
  fs.writeFileSync(novo, 'VERSAO NOVA');
  const vigia = spawn(exe, ['/d', '/k', 'rem', '--type=crashpad-handler'], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
  try {
    await new Promise((ok, erro) => { vigia.once('spawn', ok); vigia.once('error', erro); });
    assert.throws(() => fs.copyFileSync(novo, exe), 'o vigia segura o exe');
    const { res, log } = ajudante(tmp, exe, [[novo, exe]]);
    assert.equal(res.ok, true, res.error);
    assert.equal(fs.readFileSync(exe, 'utf8'), 'VERSAO NOVA');
    assert.match(log, new RegExp(`Vigia de falhas antigo encerrado: ${vigia.pid}`));
  } finally { await limpar(tmp, [vigia]); }
});

test('atualizador: não encerra o vigia de um app aberto nem o próprio app', { skip: !WIN, timeout: 30000 }, async () => {
  const tmp = mkTemp();
  const exe = appFalso(tmp);
  const src = path.join(tmp, 'a.txt'); const dst = path.join(tmp, 'b.txt');
  fs.writeFileSync(src, 'novo');
  // app aberto (pai) com o seu vigia (filho, que imprime o pronto)
  const app = spawn(exe, ['/d', '/k', 'prompt $S'], { cwd: tmp, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  try {
    app.stdin.write(`".\\${path.basename(exe)}" /d /k "echo pronto & rem --type=crashpad-handler"\r\n`);
    await new Promise((ok, erro) => {
      let s = '';
      const t = setTimeout(() => erro(new Error('o vigia de prova não abriu: ' + s)), 10000);
      app.stdout.on('data', d => { s += d; if (/^\s*pronto/m.test(s)) { clearTimeout(t); ok(); } });
    });
    const { res, log } = ajudante(tmp, exe, [[src, dst]]);
    assert.equal(res.ok, true, res.error);
    assert.doesNotMatch(log, /Vigia de falhas/);
    assert.equal(alive(app.pid), true);
  } finally {
    // o vigia sai primeiro e o app depois: fechar o app à força deixaria o vigia aberto na pasta
    const saiu = new Promise(r => app.once('exit', r));
    app.stdin.end('exit\r\nexit\r\n');
    await Promise.race([saiu, new Promise(r => setTimeout(r, 8000).unref())]);
    await limpar(tmp, [app]);
  }
});

test('atualizador: sem app empacotado o ajudante não procura vigia', () => {
  const base = { fromVer: '1', toVer: '2', pairs: [], keepDir: 'k', waitPid: 0, resultFile: 'r', logFile: 'l' };
  assert.doesNotMatch(buildWindowsSwapScript(base), /crashpad/);
  assert.match(buildWindowsSwapScript({ ...base, appExe: 'C:\\App\\App.exe' }), /crashpad-handler/);
});
