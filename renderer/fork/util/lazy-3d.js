'use strict';
// [FORK] Boot em estágios, fatia 1: o bloco 3D (three.js, ajuste do console, modelo, inspeção e museu, cerca de
// 1,2 MB) saiu do caminho que bloqueia a 1ª pintura. Carrega depois dela, com a thread ociosa, na mesma ordem em
// que o index.html carregava; openMuseum espera por ele quando é chamado antes (gancho [FORK] em app.js).
// Inspeção 3D e modelo do console já tinham reserva em CSS enquanto window.Inspect3D / ConsoleModel não existem.
window.FORK_3D = (() => {
  const SRCS = ['vendor/three.bundle.js', 'consolefit.js', 'model.js', 'inspect3d.js', 'fork/museum/gallery.js', 'fork/museum/exhibits.js', 'museum.js'];
  let carga = null;
  let prontoEm = 0;
  let falhou = false;
  const carregados = new Set(); // numa nova tentativa, só o que falhou volta (recriar window.Museum deixaria listeners da instância anterior)

  function log(msg) {
    try { if (window.boxshelf && window.boxshelf.log) window.boxshelf.log('[fork:3d] ' + msg); } catch (e) { console.warn('[fork:3d]', msg, e); }
  }

  // async = false: baixam em paralelo e executam na ordem da lista, como as tags faziam
  function inserir(src) {
    return new Promise(ok => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => { carregados.add(src); ok(true); };
      s.onerror = () => { log('não carregou ' + src); ok(false); };
      document.head.appendChild(s);
    });
  }

  function load() {
    if (!carga) {
      falhou = false;
      const t0 = performance.now();
      carga = Promise.all(SRCS.map(src => (carregados.has(src) ? true : inserir(src)))).then(r => {
        if (r.every(Boolean)) {
          prontoEm = Math.round(performance.now());
          log(`pronto em ${prontoEm} ms (${Math.round(prontoEm - t0)} ms de carga)`);
          return true;
        }
        falhou = true;
        carga = null; // permite tentar de novo na próxima abertura do museu
        return false;
      });
    }
    return carga;
  }

  // Depois da 1ª pintura e com a thread ociosa: no DOMContentLoaded a carga caía na janela de ~200 ms antes da
  // pintura e a atrasava (medido em 14/12/2026). Reserva de 4 s se o navegador não avisar a pintura.
  let agendado = false;
  const agendar = () => {
    if (agendado) return; agendado = true;
    const ocioso = window.requestIdleCallback || (f => setTimeout(f, 200));
    ocioso(() => load(), { timeout: 1500 });
  };
  try {
    const obs = new PerformanceObserver(l => { if (l.getEntriesByName('first-contentful-paint').length) { obs.disconnect(); agendar(); } });
    obs.observe({ type: 'paint', buffered: true });
  } catch (e) { log('sem PerformanceObserver: ' + e.message); }
  setTimeout(agendar, 4000);

  // "Abrir em: Museu": a revelação do boot (startIntoMuseum no app.js) precisa do Museum pronto, então carrega já.
  try {
    const api = window.boxshelf;
    if (api && api.getConfig) {
      api.getConfig().then(c => {
        if (c && c.config && c.config.ui && c.config.ui.openInto === 'museum') { agendado = true; load(); }
      }).catch(e => log('config não lida: ' + (e && e.message)));
    }
  } catch (e) { log('config não lida: ' + e.message); }

  // pendente: ainda não chegou e a última tentativa não falhou. Depois de uma falha, false até a
  // próxima abertura do museu tentar de novo; o aquecimento do museu (app.js) espera só enquanto é true.
  // aviso para quem pede o museu antes de o 3D chegar (o toast do app.js não traduz)
  const textoCarregando = () => (window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'Loading the museum, try again in a moment' : 'Carregando o museu, tente de novo em instantes');
  return { load, prontoEm: () => prontoEm, pendente: () => !prontoEm && !falhou, textoCarregando };
})();
