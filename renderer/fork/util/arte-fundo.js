'use strict';
// [FORK] Arte de fundo do jogo selecionado, ajustada à tela do aparelho (dono, 22/12/2026). Antes era sempre "cover":
// a capa em pé virava um pedaço borrado do tamanho da TV, e o panorama da Steam (3,1:1) perdia quase metade.
// Aqui só se mede a imagem; o tamanho é do CSS (arte-fundo.css), que acompanha sozinho a tela, o dock e a janela.
(function (root) {
  const EM_PE = 1.25; // largura / altura: daí para baixo é capa, não paisagem
  const medidas = new Map(); // url → proporção (0 = não abriu)
  const css = u => `url("${String(u).replace(/["\\\n]/g, c => '\\' + c)}")`;

  function medir(url) {
    if (medidas.has(url)) return Promise.resolve(medidas.get(url));
    return new Promise(done => {
      const im = new root.Image();
      const fim = r => { if (medidas.size > 400) medidas.clear(); medidas.set(url, r); done(r); };
      im.onload = () => fim(im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 0);
      im.onerror = () => fim(0);
      im.src = url;
    });
  }

  function vestir(el, url, r) {
    el.classList.add('fk-arte');
    el.classList.toggle('is-capa', r > 0 && r < EM_PE);
    el.style.setProperty('--arte', url ? css(url) : 'none');
    el.style.setProperty('--arte-r', String(r > 0 ? r.toFixed(4) : 1.7778));
  }

  // Põe a arte no elemento. Resolve true quando ela entrou, false quando outra foi pedida antes de esta abrir.
  async function por(el, url) {
    if (!el) return false;
    el._fkArte = url || '';
    if (!url) { vestir(el, '', 0); return true; }
    const r = medidas.has(url) ? medidas.get(url) : await medir(url);
    if (el._fkArte !== url) return false;
    vestir(el, url, r);
    return true;
  }

  // A melhor imagem de fundo do jogo: larga antes de capa. Capa feita do ícone do .exe não serve.
  function melhor(g, reserva) {
    const a = (g && g.art) || {}, inf = (g && g.info) || {};
    return a.hero || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || (a.madeFromIcon ? '' : a.front) || (reserva ? reserva() : '') || '';
  }

  const api = { por, medir, melhor, EM_PE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FORK_ARTE = api;
})(typeof window !== 'undefined' ? window : globalThis);
