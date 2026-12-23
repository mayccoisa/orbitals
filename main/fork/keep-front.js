'use strict';
// [FORK] Mandar um comando para a Steam sem ela tomar a tela: a janela dela sempre pula para a frente (23/12/2026, com e
// sem -silent). O Orbitals fica por cima e pega o foco de volta por alguns segundos; quem trocar de janela de propósito
// só é puxado de volta MAX_BACK vezes.
const HOLD_MS = 8000, BACK_MS = 30, MAX_BACK = 3;

// Devolve a função que solta antes da hora. Sem foco na chamada, não segura nada: a pessoa está em outro programa.
function keepFront(win, { ms = HOLD_MS, log = () => {}, busy = () => false, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  if (!win || win.isDestroyed() || !win.isFocused()) return () => {};
  const wasTop = win.isAlwaysOnTop();
  let back = 0, done = false;
  const again = () => {
    if (done || win.isDestroyed()) return;
    if (busy()) return release(); // um jogo abriu nesse meio tempo: a tela é dele
    try { win.moveTop(); win.focus(); } catch (e) { log('[fork:keep-front] foco:', e.message); }
  };
  const onBlur = () => { if (!done && back < MAX_BACK) { back++; setTimer(again, BACK_MS); } };
  const release = () => {
    if (done) return;
    done = true;
    clearTimer(timer);
    if (win.isDestroyed()) return;
    win.removeListener('blur', onBlur);
    try { if (!wasTop) win.setAlwaysOnTop(false); } catch (e) { log('[fork:keep-front] soltar:', e.message); }
  };
  const timer = setTimer(release, ms);
  if (timer && timer.unref) timer.unref();
  win.on('blur', onBlur);
  try { if (!wasTop) win.setAlwaysOnTop(true); } catch (e) { log('[fork:keep-front] segurar:', e.message); }
  return release;
}

module.exports = { keepFront, HOLD_MS, MAX_BACK };
