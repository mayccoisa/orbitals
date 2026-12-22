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
  return m;
};
global.__e2eCache = Module._cache;
