// [FORK] Modo da sessão (modos-de-interface, regra 6): o app abre no modo de "Abrir o Orbitals em", mas recarregar a
// mesma janela (trocar o idioma) não é abrir de novo: volta ao modo e ao layout que estavam em uso. Fica no
// sessionStorage, que vive com a janela e some ao fechar o app. Não troca modo nem grava config.
(function (root) {
  'use strict';
  const CHAVE = 'orbitals:modo-sessao';
  const TEMAS = ['padrao', 'console'];
  function escolher(inicial, guardado) {
    if (!guardado || !TEMAS.includes(guardado.tema)) return inicial;
    return { tema: guardado.tema, layout: typeof guardado.layout === 'string' && guardado.layout ? guardado.layout : inicial.layout };
  }
  function ler(store) {
    try {
      const v = JSON.parse(store.getItem(CHAVE) || 'null');
      return v && typeof v === 'object' ? v : null;
    } catch (e) {
      console.warn('[fork:modo-sessao] leitura:', e.message);
      return null;
    }
  }
  function gravar(store, tema, layout) {
    try { store.setItem(CHAVE, JSON.stringify({ tema, layout })); }
    catch (e) { console.warn('[fork:modo-sessao] gravação:', e.message); }
  }
  const api = { CHAVE, escolher, ler, gravar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_MODO_SESSAO = api;
})(typeof window !== 'undefined' ? window : globalThis);
