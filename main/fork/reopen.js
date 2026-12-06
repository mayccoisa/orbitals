'use strict';
// [FORK] O que fazer quando o Orbitals é aberto de novo (atalho, menu Iniciar, ícone) e já está rodando.
// Com um jogo na tela, a abertura feita pela pessoa traz o menu do Guia por cima do jogo (Voltar ao jogo, Encerrar
// jogo), o mesmo do botão Guia do controle. Antes o jogo só voltava para a frente e a pessoa ficava sem saída.
// Aberturas automáticas não trazem menu: o guardião do boot de console (MeuHubShellHost) relança com
// --console-shell-boot; o atualizador e a reinicialização esperam o processo antigo sair, então nem chegam aqui.

const AUTOMATIC_FLAGS = ['--console-shell-boot'];

function isUserReopen(argv) {
  const a = Array.isArray(argv) ? argv : [];
  return !a.some(x => AUTOMATIC_FLAGS.includes(String(x)));
}

// 'shelf': sem jogo, a estante aparece como sempre
// 'front': jogo na frente, sem menu (abertura automática, ou o menu Home desligado e sem sessão)
// 'raise': o menu já está aberto, só sobe por cima
// 'menu': abre o menu do Guia por cima do jogo
function reopenAction({ argv, gameRunning, hasSession, menuOpen } = {}) {
  if (!gameRunning) return 'shelf';
  if (!hasSession || !isUserReopen(argv)) return 'front';
  return menuOpen ? 'raise' : 'menu';
}

module.exports = { reopenAction, isUserReopen, AUTOMATIC_FLAGS };
