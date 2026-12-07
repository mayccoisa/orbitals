'use strict';
// [FORK] Dicas rápidas na primeira visita às 5 áreas (docs/ONBOARDING-V2-PLAN.md, Fatia 5).
// Carregado sob demanda (0 KB na abertura). Só exibe para instalações novas (tipsEligible && !tipsSeen[area]),
// sempre dispensável em 1 clique/botão e sem bloquear o controle nem o jogo.
window.FORK_ONBOARDING_TIPS = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const safe = p => (p ? Promise.resolve(p).catch(e => { console.warn('[fork:tips]', e && e.message); return null; }) : Promise.resolve(null));

  function ensureCss() {
    if (document.getElementById('fkOnbCss')) return;
    const lk = document.createElement('link');
    lk.id = 'fkOnbCss';
    lk.rel = 'stylesheet';
    lk.href = 'fork/onboarding/onboarding.css';
    document.head.appendChild(lk);
  }

  function content(area) {
    const map = {
      guide: {
        title: t('Guia rápido durante o jogo'),
        desc: t('Tudo o que você precisa sem sair da partida.'),
        items: [
          t('Abra com o botão Home, segurando R3 ou apertando G no teclado.'),
          t('Tire prints, ajuste o volume por aplicativo, veja FPS, amigos online e conquistas próximas.'),
          t('Use Sair do jogo por aqui para fechar em segurança e gravar seu backup de save.')
        ]
      },
      library: {
        title: t('Sua Biblioteca'),
        desc: t('Todos os seus jogos de PC, emuladores e recompilações num só lugar.'),
        items: [
          t('Use os filtros e a ordenação no topo para achar jogos por plataforma, status ou tempo jogado.'),
          t('Ligue "Mostrar não instalados" para ver e instalar jogos da sua conta Steam direto daqui.'),
          t('Abra um jogo para marcar status (Jogando, Zerado, 100%), trocar capa ou ver conquistas e saves.')
        ]
      },
      memorycard: {
        title: t('Memory Card (Cofre de Saves)'),
        desc: t('Seus saves ficam protegidos com histórico de versões.'),
        items: [
          t('Com o backup automático ligado, cada vez que você fecha um jogo uma cópia vai para o Cofre.'),
          t('Clique em qualquer jogo para ver as datas salvas e restaurar uma versão anterior em um clique.')
        ]
      },
      captures: {
        title: t('Galeria de Capturas'),
        desc: t('Prints e vídeos organizados por jogo e por dia.'),
        items: [
          t('Os prints automáticos (a cada 30 min) e os que você tira pelo Guia aparecem aqui.'),
          t('Você pode mudar a pasta de destino e a organização automática em Configurações → Saves e capturas.')
        ]
      },
      achievements: {
        title: t('Conquistas e Amigos'),
        desc: t('Troféus da Steam e do RetroAchievements reunidos.'),
        items: [
          t('Conecte sua Steam Web API e sua conta RetroAchievements em Configurações → Conquistas.'),
          t('Personalize estilo, posição, som e avisos de amigos em Notificações de conquista.')
        ]
      }
    };
    return map[area] || null;
  }

  async function maybeMount(host, area) {
    if (!host || !host.isConnected) return false;
    const f = api();
    if (!f || !f.onboardingStatus) return false;
    const info = content(area);
    if (!info) return false;
    const st = await safe(f.onboardingStatus());
    if (!st || !st.tipsEligible || (st.tipsSeen && st.tipsSeen[area])) return false;
    if (!host.isConnected || host.querySelector(`[data-fko-tip="${area}"]`)) return false;
    ensureCss();
    const el = document.createElement('aside');
    el.className = 'fko-tip';
    el.setAttribute('data-fko-tip', area);
    el.setAttribute('aria-label', info.title);
    el.innerHTML = `<div class="fko-tip-body">
        <b>${esc(info.title)}</b>
        <p>${esc(info.desc)}</p>
        <ul>${info.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
      <button type="button" class="fko-btn primary" data-tip-ok data-fx data-fx-group="tip-${esc(area)}" data-fx-id="tip-ok-${esc(area)}">${esc(t('Entendi'))}</button>`;
    host.prepend(el);
    const btn = el.querySelector('[data-tip-ok]');
    if (btn) btn.addEventListener('click', async () => {
      el.remove();
      if (f.onboardingMarkTip) await safe(f.onboardingMarkTip(area));
    });
    return true;
  }

  return { maybeMount, content };
})();
