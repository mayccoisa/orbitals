'use strict';
// [FORK] Cor do seletor (docs/COR-DO-SELETOR-PLAN.md): os tons do anel de foco, o tom do perfil ativo e a prévia.
// A cor só entra na tela por --fk-anel-tom; o desenho do anel é do util/anel.css.
(root => {
  // o id é o que fica gravado no perfil (main/fork/profiles.js aceita só estes); a ordem é a da lista na tela
  const t = k => (root.FORK_I18N ? root.FORK_I18N.t(k) : k);
  const TONS = [
    ['branco', () => t('Branco'), '#FFFFFF'], ['vermelho', () => t('Vermelho'), '#FF5C5C'], ['laranja', () => t('Laranja'), '#FF8B2E'],
    ['dourado', () => t('Dourado'), '#FFC72E'], ['lima', () => t('Lima'), '#B5E61D'], ['verde', () => t('Verde'), '#35D46F'],
    ['turquesa', () => t('Turquesa'), '#1FD6C6'], ['azul-claro', () => t('Azul-claro'), '#3DB9FF'], ['azul', () => t('Azul'), '#6C8CFF'],
    ['roxo', () => t('Roxo'), '#B07CFF'], ['rosa', () => t('Rosa'), '#FF66B8']
  ];
  const PADRAO = 'branco';
  const tom = id => TONS.find(x => x[0] === id) || TONS[0];
  let atual = PADRAO; // o tom gravado no perfil ativo
  let perfil = '';
  let gravando = 0; // cliques seguidos: o aviso da gravação anterior não pode pisar na cor mais nova
  let previa = ''; // tom que a lista de Configurações está mostrando, ainda não gravado

  const pintar = () => { root.document.documentElement.style.setProperty('--fk-anel-tom', tom(previa || atual)[2]); };
  // a lista de perfis (abertura do app, troca de conta, gravação) diz qual tom vale
  function ler(lista) {
    const conta = lista && Array.isArray(lista.accounts) ? lista.accounts.find(a => a.id === lista.active) : null;
    if (!conta || (gravando && conta.id === perfil)) return;
    perfil = conta.id;
    atual = tom(conta.ringColor)[0];
    pintar();
  }
  const experimentar = id => { previa = tom(id)[0]; pintar(); };
  const desfazer = () => { if (previa) { previa = ''; pintar(); } };
  async function salvar(id) {
    const antes = atual;
    previa = '';
    atual = tom(id)[0];
    pintar();
    try {
      if (!perfil) perfil = (await root.boxshelf.fork.profilesList()).active;
      gravando++;
      try { await root.boxshelf.fork.profilesUpdate({ id: perfil, ringColor: tom(id)[0] }); } finally { gravando--; }
    } catch (e) {
      atual = antes;
      pintar();
      throw e;
    }
  }
  const api = {
    TONS, PADRAO,
    cor: id => tom(id)[2],
    nome: id => tom(id)[1](),
    opcoes: () => TONS.map(x => [x[0], x[1]()]),
    atual: () => atual,
    amostra: id => `<i class="fk-tom" style="--c:${tom(id)[2]}" aria-hidden="true"></i>`,
    // capa clara e capa escura com o anel, ao lado da lista do Console
    prova: () => `<div class="fk-anel-prova" aria-hidden="true">${[['#F7F4EC', '#E8DBB2', '#B2DF7C'], ['#17200F', '#355C16', '#27863C']].map(([f, a, b]) => `<svg viewBox="0 0 300 450"><path fill="${f}" d="M0 0h300v450H0z"/><path fill="${a}" d="M150 60 250 330H50z"/><circle fill="${b}" cx="150" cy="250" r="46"/></svg>`).join('')}</div>`,
    // as amostras na própria linha, no Desktop
    linha: () => `<div class="fk-tons" role="radiogroup" aria-label="${t('Cor do seletor')}"><b>${tom(atual)[1]()}</b>${TONS.map(x => `<button type="button" role="radio" aria-checked="${x[0] === atual}" aria-label="${x[1]()}" title="${x[1]()}" data-anel="${x[0]}" style="--c:${x[2]}"></button>`).join('')}</div>`,
    // o clique troca a cor sem redesenhar a tela: quem está no teclado ou no controle não perde o foco
    ligar: (host, falhou) => {
      const itens = [...host.querySelectorAll('[data-anel]')];
      const marcar = () => itens.forEach(el => {
        el.setAttribute('aria-checked', String(el.dataset.anel === atual));
        el.parentElement.querySelector('b').textContent = tom(atual)[1]();
      });
      itens.forEach(el => el.addEventListener('click', () => {
        salvar(el.dataset.anel).catch(e => { console.warn('[fork:anel] cor não gravada:', e && e.message); falhou(); });
        marcar();
      }));
    },
    ler, experimentar, desfazer, salvar
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.FORK_ANEL = api;
  // a janela do Guia não conhece os perfis: a cor chega junto com o aviso de abrir (main/homemenu.js)
  if (root.home && root.home.onOpen) root.home.onOpen(d => { atual = tom(d && d.ringColor)[0]; pintar(); });
  const f = root.boxshelf && root.boxshelf.fork;
  if (!f || !f.profilesList) return;
  f.profilesList().then(ler).catch(e => console.warn('[fork:anel] perfil não lido:', e && e.message));
  if (f.onProfilesChanged) f.onProfilesChanged(ler);
})(typeof window !== 'undefined' ? window : globalThis);
