'use strict';
// Atualização pelo app com o Iniciar como console ligado (06/12/2026, 1.26.0 -> 1.27.0): a versão nova tem de voltar
// como console, sem Explorer e sem os programas de inicialização do Windows.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const updater = require(path.join(ROOT, 'main/updater.js'));
const updateflow = require(path.join(ROOT, 'main/updateflow.js'));
const { SHELL_HOST_CS } = require(path.join(ROOT, 'main/fork/console-boot.js'));

const base = { kind: 'update', from: '1.26.0', to: '1.27.0', pairs: [], keepDir: 'C:/o/data/update/k', waitPid: 1, resultFile: 'C:/o/data/update/result.json', logFile: 'C:/o/data/update/helper.log' };

test('helper relança a versão nova com os argumentos do console', () => {
  const ps = updater.windowsScript({ ...base, start: { exe: 'C:/o/Boxshelf.exe', cwd: 'C:/o', args: ['--console-shell-boot'] } });
  const line = ps.split('\r\n').find(l => l.includes('Start-Process'));
  assert.ok(line, 'o helper inicia o Orbitals');
  assert.match(line, /-ArgumentList '--console-shell-boot'/);
});

test('helper sem argumentos continua como antes', () => {
  const ps = updater.windowsScript({ ...base, start: { exe: 'C:/o/Boxshelf.exe', cwd: 'C:/o' } });
  assert.ok(!ps.includes('-ArgumentList'));
});

test('quem subiu como console passa o --console-shell-boot ao relançar', () => {
  assert.equal(typeof updateflow.relaunchArgs, 'function');
  assert.deepEqual(updateflow.relaunchArgs(['Boxshelf.exe', '--console-shell-boot']), ['--console-shell-boot']);
  assert.deepEqual(updateflow.relaunchArgs(['Boxshelf.exe']), []);
  const src = fs.readFileSync(path.join(ROOT, 'main/updateflow.js'), 'utf8');
  const starts = src.match(/start: \{ exe[^}]*\}/g) || [];
  assert.equal(starts.length, 2, 'atualização e reinício pelo helper');
  for (const s of starts) assert.ok(s.includes('args: relaunchArgs()'), s);
});

test('guardião espera o helper terminar a cópia antes de abrir a versão nova por conta própria', () => {
  assert.ok(SHELL_HOST_CS.includes('UPDATE_RESULT'), 'lê data/update/result.json');
  assert.ok(/IsFreshFlag\(updateResult,/.test(SHELL_HOST_CS));
  assert.ok(!SHELL_HOST_CS.includes('i < 120 && next == null'), 'o limite fixo de 60s saiu');
});

test('guardião adota o Orbitals já aberto quando a cópia que ele abriu fecha na hora', () => {
  assert.ok(SHELL_HOST_CS.includes('launchedHere'));
  assert.ok(/launchedHere && \(DateTime\.UtcNow - since\)\.TotalSeconds < 15/.test(SHELL_HOST_CS));
});

test('guardião registra cada decisão em data/bin/shell-host.log', () => {
  assert.ok(SHELL_HOST_CS.includes('"shell-host.log"'));
  assert.ok(/Log\("going to Windows/.test(SHELL_HOST_CS));
});
