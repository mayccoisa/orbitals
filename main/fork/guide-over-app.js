'use strict';
// [FORK] Guia por cima de um jogo aberto fora do Orbitals (docs/VARIOS-EMULADORES-PLAN.md). Antes, o atalho do Guia trazia a
// janela do Orbitals para a frente do jogo e, ao fechar, ficava com o foco dele.
const { CONSOLES } = require('../systems');

const EMUS = new Set(CONSOLES.flatMap(c => c.exeNames || []).filter(n => !n.startsWith('re:')).map(n => n.toLowerCase().replace(/\.exe$/, '')));

// front: { hwnd, pid, shell, full, name } do ajudante do controle. Na área de trabalho, ou no próprio Orbitals, vale o de
// sempre, e também com um programa comum na frente (navegador, pasta): só um jogo segura o Guia, tela cheia ou emulador.
function shouldOverlay(front, { ownPid = process.pid } = {}) {
  if (!front || !front.hwnd || front.hwnd === '0' || front.shell || front.pid === ownPid) return false;
  return !!front.full || EMUS.has(String(front.name || '').toLowerCase());
}

function createGuideOverApp({ frontApp, openOver, log = () => {} }) {
  let asking = false;
  // true: abriu por cima (ou já está abrindo); false: quem chamou segue pelo caminho de sempre
  return async function guideOverApp() {
    if (asking) return true;
    asking = true;
    try {
      const front = await frontApp();
      if (!shouldOverlay(front) || !openOver(front)) return false;
      log('Guide: open over', front.name || 'another app', front.full ? '(fullscreen)' : '(window)');
      return true;
    } catch (e) { log('[fork:guide-over-app]', e.message); return false; } finally { asking = false; }
  };
}

module.exports = { shouldOverlay, createGuideOverApp };
