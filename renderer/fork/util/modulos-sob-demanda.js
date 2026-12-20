'use strict';
// [FORK] Módulos de tela que só carregam quando abrem (revisão técnica, fatia 4, 20/12/2026).
// O global do módulo nasce como esboço com os mesmos métodos. A primeira chamada carrega o arquivo de verdade, que
// troca o esboço pelo módulo real, e repassa a chamada (o esboço devolve uma Promise). Métodos de parar ou fechar não
// carregam nada: se o módulo nunca abriu, não há o que parar.
// Entra aqui só módulo sem efeito ao carregar (nada de BS_SETPAGES, assinatura de evento ou DOMContentLoaded no topo).
(function (root) {
  const carregando = new Map();

  function carregarScript(src) {
    if (carregando.has(src)) return carregando.get(src);
    const p = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => { carregando.delete(src); no(new Error(src + ' não carregou')); };
      document.head.appendChild(s);
    });
    carregando.set(src, p);
    return p;
  }

  function registrar(global, src, { metodos = [], semCarga = [] } = {}) {
    const real = () => (root[global] && !root[global].__esboco ? root[global] : null);
    const garantir = () => {
      const m = real();
      if (m) return Promise.resolve(m);
      return carregarScript(src).then(() => {
        const mod = real();
        if (!mod) throw new Error(src + ' carregou sem definir ' + global);
        return mod;
      });
    };
    const esboco = { __esboco: true, carregar: garantir };
    for (const nome of metodos) {
      esboco[nome] = (...args) => garantir()
        .then(mod => mod[nome](...args))
        .catch(e => console.warn('[fork:modulos-sob-demanda] ' + global + '.' + nome + ':', e && e.message));
    }
    for (const nome of semCarga) esboco[nome] = () => Promise.resolve();
    root[global] = esboco;
  }

  registrar('FORK_STORE', 'fork/store/store-ui.js', {
    metodos: ['renderInto', 'renderRepackInto', 'openModal'],
    semCarga: ['closeModal', 'refresh', 'refreshRepacks']
  });
  registrar('FORK_CAPTURES', 'fork/captures/captures-ui.js', {
    metodos: ['renderInto', 'openModal'],
    semCarga: ['closeModal']
  });

  root.FORK_SOB_DEMANDA = { registrar, carregarScript };
})(window);
