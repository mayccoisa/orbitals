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

  // o estilo vem antes da tela aparecer; se falhar, a tela abre assim mesmo
  function carregarCss(href) {
    if (carregando.has(href)) return carregando.get(href);
    const p = new Promise(ok => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.onload = ok;
      l.onerror = () => { carregando.delete(href); console.warn('[fork:modulos-sob-demanda] ' + href + ' não carregou'); ok(); };
      document.head.appendChild(l);
    });
    carregando.set(href, p);
    return p;
  }

  function registrar(global, src, { metodos = [], semCarga = [], sincronos = {}, deps = [], css = [] } = {}) {
    const real = () => (root[global] && !root[global].__esboco ? root[global] : null);
    const garantir = () => {
      const m = real();
      if (m) return Promise.resolve(m);
      return Promise.all([...css.map(carregarCss), ...[...deps, src].map(carregarScript)]).then(() => {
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
    for (const [nome, fn] of Object.entries(sincronos)) esboco[nome] = fn;
    root[global] = esboco;
  }

  function fmtDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s > 0 ? `${s}s` : '0m';
    const mins = Math.floor(s / 60);
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    if (hrs === 0) return `${remM}m`;
    return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
  }

  function fmtDateTime(ms) {
    if (!ms) return root.FORK_I18N ? root.FORK_I18N.t('Nunca') : 'Nunca';
    try {
      const loc = (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
      return new Date(ms).toLocaleString(loc, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }

  registrar('FORK_STORE', 'fork/store/store-ui.js', {
    metodos: ['renderInto', 'renderRepackInto', 'openModal'],
    semCarga: ['closeModal', 'refresh', 'refreshRepacks']
  });
  registrar('FORK_CAPTURES', 'fork/captures/captures-ui.js', {
    metodos: ['renderInto', 'openModal'],
    semCarga: ['closeModal']
  });
  registrar('FORK_WEB_GAMES', 'fork/web/web-games-ui.js', { css: ['fork/desktop/desktop-game.css'], metodos: ['add', 'editUrl', 'remove'] });
  registrar('FORK_LOCAL_LIB', 'fork/local/local-ui.js', {
    deps: ['fork/local/local-grid.js'],
    metodos: ['openModal', 'renderInto', 'guardLaunch'],
    semCarga: ['closeModal', 'refreshInlineIfMounted'],
    sincronos: { consumePass: () => false }
  });
  registrar('FORK_ACTIVITY', 'fork/activity/dashboard.js', {
    deps: ['fork/activity/apps-usage.js'],
    css: ['fork/activity/activity.css'],
    metodos: ['open', 'renderInto'],
    semCarga: ['close'],
    sincronos: {
      isOpen: () => false,
      fmtDuration,
      fmtDateTime,
      esc: s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s))
    }
  });

  root.FORK_SOB_DEMANDA = { registrar, carregarScript };
})(window);
