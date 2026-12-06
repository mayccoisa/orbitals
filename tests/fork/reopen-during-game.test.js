'use strict';
// [FORK] Abrir o Orbitals de novo com um jogo rodando (atalho, menu Iniciar, ícone): antes nada acontecia, o jogo só
// voltava para a frente e a pessoa ficava sem saída. Agora a abertura feita pela pessoa traz o menu do Guia por cima do
// jogo (Voltar ao jogo, Encerrar jogo); a relançada automática do guardião do boot de console não traz menu nenhum.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const { reopenAction, isUserReopen } = require(path.join(ROOT, 'main', 'fork', 'reopen.js'));

const EXE = 'C:\\Jogos\\Orbitals Game.exe';

test('aberto pela pessoa com jogo rodando: menu do Guia', () => {
  assert.equal(reopenAction({ argv: [EXE], gameRunning: true, hasSession: true, menuOpen: false }), 'menu');
  // o Electron acrescenta flags do Chromium ao argv da segunda instância: continua sendo abertura da pessoa
  assert.equal(reopenAction({ argv: [EXE, '--allow-file-access-from-files', '--original-process-start-time=1'], gameRunning: true, hasSession: true, menuOpen: false }), 'menu');
  assert.equal(reopenAction({ argv: [EXE, '--windowed'], gameRunning: true, hasSession: true, menuOpen: false }), 'menu');
});

test('guardião do boot de console relançando: só mantém o jogo na frente, sem menu', () => {
  assert.equal(isUserReopen([EXE, '--console-shell-boot']), false);
  assert.equal(reopenAction({ argv: [EXE, '--console-shell-boot'], gameRunning: true, hasSession: true, menuOpen: false }), 'front');
});

test('menu já aberto: só sobe o menu, não abre de novo', () => {
  assert.equal(reopenAction({ argv: [EXE], gameRunning: true, hasSession: true, menuOpen: true }), 'raise');
});

test('sem sessão de menu (menu Home desligado): comportamento antigo, jogo na frente', () => {
  assert.equal(reopenAction({ argv: [EXE], gameRunning: true, hasSession: false, menuOpen: false }), 'front');
});

test('sem jogo rodando: a estante aparece como sempre', () => {
  assert.equal(reopenAction({ argv: [EXE], gameRunning: false, hasSession: false, menuOpen: false }), 'shelf');
  assert.equal(reopenAction({ argv: [EXE, '--console-shell-boot'], gameRunning: false, hasSession: false, menuOpen: false }), 'shelf');
});

test('main.js: second-instance lê o argv e abre o menu do Guia quando a decisão é menu', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const line = src.split(/\r?\n/).find(l => l.startsWith("app.on('second-instance'"));
  assert.ok(line, 'handler second-instance não encontrado');
  assert.match(line, /second-instance',\s*\(\s*\w+\s*,\s*argv\s*\)/, 'o handler precisa receber o argv da segunda abertura');
  assert.match(line, /reopenAction\(/, 'o handler precisa decidir pelo reopenAction');
  assert.match(line, /homemenu\.open\(\)/, 'abertura da pessoa durante o jogo precisa abrir o menu do Guia');
});
