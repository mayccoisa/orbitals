// Gancho só da suíte (carregado com `electron -r`): não muda comportamento nenhum. Guarda o onEvent real do
// gerenciador de conquistas e o cache de módulos, para um caso simular o desbloqueio pelo mesmo caminho do app
// (onEvent -> central -> aviso). Sem ele, a detecção real exigiria Steam instalada e o arquivo de stats do jogo.
const Module = require('module');
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  const m = origLoad.apply(this, arguments);
  if (m && !m.__e2e && typeof m.createAchievementsManager === 'function') {
    const orig = m.createAchievementsManager;
    m.createAchievementsManager = function (opts) {
      const inst = orig.call(this, opts);
      global.__e2eAch = { onEvent: opts && opts.onEvent, fileUrl: opts && opts.fileUrl, inst };
      return inst;
    };
    m.__e2e = true;
  }
  // Guia pelo atalho sem depender da tecla (o Orbitals instalado pode estar segurando ela): as funções que o main entrega ao fork
  if (m && !m.__e2e && typeof m.onGuideClosed === 'function' && typeof m.init === 'function') {
    const orig = m.init;
    m.init = function (d) { global.__e2eDeps = d; return orig.apply(this, arguments); };
    m.__e2e = true;
  }
  // Capturas: o caso do print automático aponta a configuração para pastas temporárias e devolve como estava
  if (m && !m.__e2e && typeof m.createCapturesManager === 'function') {
    const orig = m.createCapturesManager;
    m.createCapturesManager = opts => (global.__e2eCap = orig(opts));
    m.__e2e = true;
  }
  // Contas da Epic e da GOG: com global.__e2eLojas ligado, as lojas e a janela de login são as falsas do caso
  if (m && !m.__e2e && typeof m.createLojasContas === 'function') {
    const orig = m.createLojasContas;
    global.__e2eLojasGancho = true;
    m.createLojasContas = opts => {
      const falsa = id => () => { if (!global.__e2eLojas) throw new Error('loja fechada na suíte'); return global.__e2eLojas.lojas[id](); };
      return orig({ ...opts, lojas: { epic: falsa('epic'), gog: falsa('gog') }, abrirLogin: async () => 'codigo-e2e', temProtocolo: () => true });
    };
    m.__e2e = true;
  }
  // Recompilações: a biblioteca é a falsa da pasta isolada (nunca a de quem roda) e o RecompLauncher conta como aberto
  if (m && !m.__e2e && typeof m.createRecompLauncher === 'function' && process.env.ORBITALS_DATA_DIR) {
    const orig = m.createRecompLauncher;
    m.defaultRoot = () => require('path').join(process.env.ORBITALS_DATA_DIR, 'rl-falso');
    m.createRecompLauncher = opts => orig({ ...opts, isLauncherRunning: async () => true });
    m.__e2e = true;
  }
  return m;
};
global.__e2eCache = Module._cache;
