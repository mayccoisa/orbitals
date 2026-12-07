'use strict';
// [FORK] Conheça o Orbitals (docs/ONBOARDING-V2-PLAN.md, Fatia 3): cards visuais com prints reais
// explicando o que cada parte do Orbitals Game faz. Reutilizado na etapa 7 do assistente e como modal
// em Configurações (Desktop e Console). Carregado sob demanda (0 KB na abertura).
window.FORK_ONBOARDING_TOUR = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;

  function ensureCss() {
    if (document.getElementById('fkOnbCss')) return;
    const lk = document.createElement('link');
    lk.id = 'fkOnbCss';
    lk.rel = 'stylesheet';
    lk.href = 'fork/onboarding/onboarding.css';
    document.head.appendChild(lk);
  }

  function getCards() {
    return [
      {
        id: 'guide',
        tag: t('Durante o jogo'),
        title: t('Guia rápido'),
        img: 'fork/updater/como-funciona/1.24.0/amigos-no-guia.webp',
        text: t('Aperte Home, segure R3 ou pressione G por cima do jogo: pause, salve/carregue, tire prints, ajuste o volume por aplicativo, veja FPS, amigos e conquistas próximas ou saia com segurança.')
      },
      {
        id: 'library',
        tag: t('Organização'),
        title: t('Biblioteca, Coleções e Não instalados'),
        img: 'fork/updater/como-funciona/1.27.0/console-mostrar-nao-instalados.webp',
        text: t('Filtre por plataforma, marque o status do jogo (Jogando, Zerado, 100%), aceite sugestões de coleção e veja até os jogos da sua Steam que ainda não estão instalados — com botão Instalar.')
      },
      {
        id: 'memorycard',
        tag: t('Proteção'),
        title: t('Memory Card (Cofre de Saves)'),
        img: 'fork/updater/como-funciona/1.26.0/perfil.webp',
        text: t('Sempre que você fecha um jogo, o Orbitals guarda uma cópia dos saves dele. Dá para ver o histórico de versões e restaurar qualquer save em um clique.')
      },
      {
        id: 'captures',
        tag: t('Memórias'),
        title: t('Capturas e Opções do jogo'),
        img: 'fork/updater/como-funciona/1.23.0/opcoes-do-jogo.webp',
        text: t('Prints automáticos e manuais ficam organizados por jogo e por dia. Nas opções de cada jogo você também troca capa, ícone, fundo, status e nome limpo.')
      },
      {
        id: 'achievements',
        tag: t('Progresso'),
        title: t('Conquistas e Amigos'),
        img: 'fork/updater/como-funciona/1.25.0/conquistas.webp',
        text: t('Acompanhe troféus da Steam e do RetroAchievements no mesmo lugar, com avisos personalizáveis por raridade e notificação quando um amigo da Steam entra ou começa a jogar.')
      },
      {
        id: 'modes',
        tag: t('Flexível'),
        title: t('Modo Console e Modo Desktop'),
        img: 'fork/updater/como-funciona/1.28.0/visao-vitrine.webp',
        text: t('Use em tela cheia na TV com o controle ou em janela no monitor com mouse e teclado. Alterne quando quiser pelo Guia ou em Configurações — tudo fica sincronizado entre os dois modos.')
      }
    ];
  }

  function renderCards() {
    const cards = getCards();
    return `<div class="fko-tour-grid">${cards.map(c => `
      <article class="fko-tour-card">
        <div class="fko-tour-img"><img src="${esc(c.img)}" alt="${esc(c.title)}" loading="lazy" decoding="async"></div>
        <div class="fko-tour-body">
          <span class="fko-pill">${esc(c.tag)}</span>
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.text)}</p>
        </div>
      </article>`).join('')}</div>`;
  }

  function openModal() {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) return null;
    ensureCss();
    const back = window.FORK_MODAL.open({
      className: 'fko-tour-backdrop',
      ariaLabel: t('Conheça o Orbitals'),
      html: `<div class="fk-modal fko-tour-modal" role="document">
        <div class="fko-tour-head">
          <div>
            <h2>${esc(t('Conheça o Orbitals'))}</h2>
            <p>${esc(t('Um resumo visual do que cada parte do Orbitals Game faz.'))}</p>
          </div>
          <button type="button" class="fko-btn primary" data-tour-close data-fx data-fx-group="tour" data-fx-id="tour-close" data-fx-default>${esc(t('Fechar'))}</button>
        </div>
        <div class="fk-modal-body fko-tour-scroll">${renderCards()}</div>
      </div>`
    });
    const btn = back.querySelector('[data-tour-close]');
    if (btn) btn.addEventListener('click', () => back._fkClose());
    return back;
  }

  return { renderCards, openModal, getCards };
})();
