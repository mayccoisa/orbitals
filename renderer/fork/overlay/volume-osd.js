'use strict';
// [FORK] Desenho da barra de volume: main/fork/volume-osd.js chama mostrar(nivel, mudo) e esconder()
const osd = document.getElementById('osd');
function mostrar(nivel, mudo) {
  document.getElementById('bar').value = nivel;
  document.getElementById('num').textContent = String(nivel);
  osd.classList.toggle('mudo', mudo || nivel === 0);
  osd.classList.toggle('baixo', nivel < 50);
  osd.classList.add('on');
}
function esconder() { osd.classList.remove('on'); }
window.mostrar = mostrar;
window.esconder = esconder;
