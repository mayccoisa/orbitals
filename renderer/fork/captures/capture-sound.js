/* [FORK] Som de confirmação do print (docs/SONS-GUIA-PRINT-PLAN.md, D4 a D7).
   Todo print salvo (atalho, Guia, conquista, intervalo) passa por captureNow no main, que avisa esta janela com
   fork:capturesChanged e captured. Tocar aqui, num ponto só, evita som em dobro quando o print vem do Guia.
   O som segue o volume e o liga e desliga dos sons do Orbitals (Sound.play não toca com os sons desligados). */
(() => {
  const f = window.boxshelf && window.boxshelf.fork;
  if (!f || !f.onCapturesChanged) return;
  f.onCapturesChanged(d => {
    if (!d || !(Number(d.captured) > 0) || !window.Sound) return;
    try { window.Sound.play('shot'); } catch {}
  });
})();
