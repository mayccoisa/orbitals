'use strict';
// [FORK] Print ao desbloquear conquista. Tirar a foto leva mais de meio segundo, então quem quer o print limpo precisa
// esperar por ela antes de mostrar o aviso; e conquistas do mesmo instante dividem a mesma foto.
const JUNTAS_MS = 250;
const AVISO_ESPERA_MS = 3000;

function createAchievementShot({ captureNow, shouldShot, log = () => {}, now = Date.now }) {
  let ultima = null; // { jogo, em, foto, pronta }
  function tirar(event) {
    const jogo = (event.game && event.game.title) || '';
    if (ultima && ultima.jogo === jogo && now() - ultima.em < JUNTAS_MS) return ultima.foto;
    const foto = Promise.resolve()
      .then(() => captureNow({ reason: 'conquista', gameName: jogo }))
      .catch(e => { log('achievement screenshot failed:', e.message); return null; });
    const esta = ultima = { jogo, em: now(), foto, pronta: false };
    foto.then(() => { esta.pronta = true; });
    return foto;
  }
  // com o aviso na imagem: espera o cartão terminar de entrar
  function depois(event, delayMs) {
    if (!shouldShot(event)) return;
    const timer = setTimeout(() => { tirar(event); }, delayMs);
    if (timer.unref) timer.unref();
  }
  // limpo: mostrar() só roda com a foto pronta; se ela demorar demais, o aviso sai assim mesmo.
  // Conquista que não pede print também espera a foto de outra da mesma leva (o bronze que sai junto com a platina):
  // a leva chega em sequência, então a resposta só existe depois que ela termina.
  function antes(event, mostrar, esperaMs = AVISO_ESPERA_MS) {
    let timer = null, foi = false;
    const uma = () => {
      if (foi) return;
      foi = true;
      clearTimeout(timer);
      try { mostrar(); } catch (e) { log('achievement notice failed:', e.message); }
    };
    timer = setTimeout(uma, esperaMs);
    if (shouldShot(event)) tirar(event).then(uma);
    else Promise.resolve().then(() => { if (ultima && !ultima.pronta) ultima.foto.then(uma); else uma(); });
  }
  return { depois, antes };
}

module.exports = { createAchievementShot };
