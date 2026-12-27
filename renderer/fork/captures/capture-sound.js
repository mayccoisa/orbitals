/* [FORK] Som de confirmação do print e vídeo (docs/SONS-GUIA-PRINT-PLAN.md, D4 a D7).
   Print por atalho/manual/Guia e ações de vídeo/clipe 30s disparam { sound } na hora do aperto,
   antes da gravação em disco. Prints externos/automáticos continuam tocando em { captured } (sem som em dobro).
   O som segue o volume e o liga e desliga dos sons do Orbitals (Sound.play não toca com os sons desligados). */
(() => {
  const f = window.boxshelf && window.boxshelf.fork;
  if (!f || !f.onCapturesChanged) return;
  const ALLOWED = new Set(['shot', 'clip', 'recStart', 'recStop']);
  f.onCapturesChanged(d => {
    if (!d || !window.Sound) return;
    try {
      if (typeof d.sound === 'string' && ALLOWED.has(d.sound)) window.Sound.play(d.sound);
      else if (Number(d.captured) > 0 && !d.soundPlayed) window.Sound.play('shot');
      else return;
    } catch (e) { console.warn('[fork:capturas] som de captura', e); }
    if (typeof window.soundOff === 'function') setTimeout(window.soundOff, 800); // com jogo aberto, o som volta a dormir (soundOff só age aí)
  });
})();
