'use strict';
// [FORK] Configurações do Modo Console · Arquitetura PlayStation 5 (renderer/fork/theme/console-settings.js)
// Carregado sob demanda pelo manager.js (0 KB na abertura).
// Nível 1: lista vertical única de categorias com resumo ao vivo.
// Nível 2: drill-down na categoria escolhida com opções reais + cartão de contexto à direita.
// Input 100% isolado via FORK_MODAL.open (_fkHandleAction + _fkClose).

(() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

  const ICONS = {
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    games: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
    accounts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-3.6 4.8-5 8-5s6.4 1.4 8 5"/></svg>',
    display: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
    saves: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h8V4M8 14h8v7H8z"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
    advanced: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>'
  };

  function getCfg() {
    return (bridge() && bridge().getConfig && bridge().getConfig()) || {};
  }

  function saveUiPatch(patch) {
    const cfg = getCfg();
    if (!cfg || !cfg.ui) return;
    Object.assign(cfg.ui, patch);
    if (window.boxshelf && window.boxshelf.saveConfig) {
      window.boxshelf.saveConfig(cfg).catch(e => console.warn('[fork:console-settings] saveConfig:', e && e.message));
    }
  }

  function openUpstreamPage(page) {
    if (window.FORK_MODAL && window.FORK_MODAL.closeAll) window.FORK_MODAL.closeAll();
    if (window.FORK_HUB && window.FORK_HUB.openSettings) {
      window.FORK_HUB.openSettings({ ...(page ? { page } : {}), forceUpstream: true });
    } else if (bridge() && bridge().openSettings) {
      bridge().openSettings(page ? { page } : {});
    }
  }

  // [FORK] Notificações de conquista (docs/GUIA-NOTIFICACOES-PLAN.md): tela nativa carregada só quando abre.
  let achNotifyLoad = null;
  function openAchNotify() {
    const show = () => { if (window.FORK_CONSOLE_ACH_NOTIFY) window.FORK_CONSOLE_ACH_NOTIFY.open(); };
    if (window.FORK_CONSOLE_ACH_NOTIFY) { show(); return; }
    if (!achNotifyLoad) {
      achNotifyLoad = new Promise((resolve, reject) => {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'fork/theme/console-ach-notify.css';
        document.head.appendChild(css);
        const js = document.createElement('script');
        js.src = 'fork/theme/console-ach-notify.js';
        js.onload = resolve;
        js.onerror = () => { achNotifyLoad = null; reject(new Error('console-ach-notify.js')); };
        document.head.appendChild(js);
      });
    }
    achNotifyLoad.then(show).catch(e => console.warn('[fork:console-settings] falha ao carregar', e.message));
  }

  function openCloudLogin(onDone) {
    const launch = () => {
      if (window.FORK_HUB_LOGIN && window.FORK_HUB_LOGIN.open) {
        window.FORK_HUB_LOGIN.open({ onLinked: onDone });
      }
    };
    if (window.FORK_HUB_LOGIN) { launch(); return; }
    const s = document.createElement('script');
    s.src = 'fork/cloud/cloud-login.js';
    s.onload = launch;
    s.onerror = () => console.warn('[fork:console-settings] cloud-login.js failed to load');
    document.head.appendChild(s);
  }

  function open(opts = {}) {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) {
      openUpstreamPage(opts && opts.page);
      return null;
    }

    let back = null;
    let activeCat = (opts && opts.category) || '';
    let focusIndex = 0;
    let lastIndexFocus = 0;
    let statusMsg = '';
    let snap = {
      hub: null,
      consoleBoot: null,
      updater: null,
      local: null,
      captures: null,
      guide: null,
      discord: null,
      profiles: null
    };

    async function loadSnapshot() {
      const f = forkApi();
      if (!f) return;
      const safe = p => (p ? p.catch(() => null) : Promise.resolve(null));
      const [hub, cb, upd, loc, cap, gui, disc, prof] = await Promise.all([
        safe(f.hubState && f.hubState()),
        safe(f.consoleBootState && f.consoleBootState()),
        safe(f.updaterState && f.updaterState()),
        safe(f.localState && f.localState()),
        safe(f.capturesConfigGet && f.capturesConfigGet()),
        safe(f.guideGetConfig && f.guideGetConfig()),
        safe(f.discordGetConfig && f.discordGetConfig()),
        safe(f.profilesList && f.profilesList())
      ]);
      snap = { hub, consoleBoot: cb, updater: upd, local: loc, captures: cap, guide: gui, discord: disc, profiles: prof };
      if (back) paint();
    }

    function buildCategories() {
      const ui = (getCfg().ui) || {};
      const startLabel = ui.startMode === 'desktop' ? 'Modo Desktop' : 'Modo Console';
      const cbOn = !!(snap.consoleBoot && snap.consoleBoot.config && snap.consoleBoot.config.shellBootEnabled);
      const localCount = (snap.local && snap.local.gamesCount) || 0;
      const hubLinked = !!(snap.hub && snap.hub.hasKey);
      const devName = (snap.hub && snap.hub.device && snap.hub.device.name) || (snap.hub && snap.hub.deviceName) || '';
      const profCount = (snap.profiles && Array.isArray(snap.profiles.accounts)) ? snap.profiles.accounts.length : 1;
      const soundOn = ui.sound !== false;
      const boostOn = !!(snap.consoleBoot && snap.consoleBoot.config && snap.consoleBoot.config.gameBoostEnabled !== false);

      return [
        {
          id: 'system',
          icon: ICONS.system,
          name: 'Sistema e Inicialização',
          sub: `Abre em ${startLabel} · Boot como console: ${cbOn ? 'Ligado' : 'Desligado'}`
        },
        {
          id: 'games',
          icon: ICONS.games,
          name: 'Jogos e Biblioteca',
          sub: `${localCount} jogos locais · Capas 3D ${ui.lib3d === false ? 'desligadas' : 'ligadas'} · Emuladores e lojas`
        },
        {
          id: 'cloud',
          icon: ICONS.cloud,
          name: 'Nuvem e Dispositivos',
          sub: hubLinked ? `Conectado como ${devName || 'este aparelho'} · Sincronização entre aparelhos` : 'Entre na sua conta pelo Código do aparelho ou e-mail'
        },
        {
          id: 'accounts',
          icon: ICONS.accounts,
          name: 'Contas e Perfis',
          sub: `${profCount} ${profCount === 1 ? 'conta cadastrada' : 'contas cadastradas'} · Conquistas e Discord`
        },
        {
          id: 'display',
          icon: ICONS.display,
          name: 'Tela e Aparência',
          sub: 'Alternar para Modo Desktop, tema de fundo, escala da TV e prévias'
        },
        {
          id: 'saves',
          icon: ICONS.saves,
          name: 'Dados Salvos e Capturas',
          sub: 'Memory Card (Cofre de Saves) e organização automática de capturas'
        },
        {
          id: 'audio',
          icon: ICONS.audio,
          name: 'Áudio e Controle',
          sub: `Sons ${soundOn ? 'ligados' : 'desligados'} · Game Boost ${boostOn ? 'ativo' : 'desligado'} · Guia pelo R3`
        },
        {
          id: 'advanced',
          icon: ICONS.advanced,
          name: 'Opções Avançadas do Sistema',
          sub: 'Abrir painel completo com todos os ajustes técnicos de emuladores e sistema'
        }
      ];
    }

    function buildRowsFor(catId) {
      const ui = (getCfg().ui) || {};
      const cbCfg = (snap.consoleBoot && snap.consoleBoot.config) || {};
      const updCfg = (snap.updater && snap.updater.config) || {};
      const capCfg = snap.captures || {};
      const guiCfg = snap.guide || {};
      const discCfg = snap.discord || {};
      const hub = snap.hub || {};

      if (catId === 'system') {
        const startDesktop = ui.startMode === 'desktop';
        return [
          {
            section: 'Inicialização',
            id: 'startMode',
            title: 'Abrir o Orbitals em',
            sub: 'Define como o app inicia da próxima vez que você abrir',
            val: startDesktop ? 'Modo Desktop' : 'Modo Console',
            on: !startDesktop,
            help: 'Escolha entre Modo Console (tela cheia otimizada para TV e controle) ou Modo Desktop (janela com barra lateral para mouse e teclado).'
          },
          {
            id: 'consoleBoot',
            title: 'Iniciar o Windows como console',
            sub: 'Abre o Orbitals direto ao ligar o PC ou portátil',
            val: cbCfg.shellBootEnabled ? 'Ligado' : 'Desligado',
            on: !!cbCfg.shellBootEnabled,
            help: 'Substitui a abertura inicial do Explorer pelo Orbitals Game. Para entrar no Windows normal a qualquer momento, segure Shift no login ou escolha Modo Desktop.'
          },
          {
            section: 'Atualizações e Assistente',
            id: 'checkOnStartup',
            title: 'Procurar atualizações ao abrir',
            sub: 'Verifica novas versões automaticamente em segundo plano',
            val: updCfg.checkOnStartup !== false ? 'Ligado' : 'Desligado',
            on: updCfg.checkOnStartup !== false,
            help: 'Quando ligado, o Orbitals avisa discretamente quando existe uma nova versão oficial pronta para instalar.'
          },
          {
            id: 'checkUpdateNow',
            title: 'Verificar atualizações agora',
            sub: `Versão atual: v${esc((snap.updater && snap.updater.currentVersion) || '1.21.1')}`,
            val: 'Verificar',
            help: 'Procura imediatamente por uma nova versão no canal oficial de atualizações.'
          },
          {
            id: 'redoOnboarding',
            title: 'Refazer configuração inicial',
            sub: 'Abre o assistente do começo sem apagar nada',
            val: 'Começar',
            help: 'Percorre de novo os passos iniciais (perfil, emuladores, lojas e recursos) mantendo tudo que já está configurado.'
          }
        ];
      }

      if (catId === 'games') {
        const localCount = (snap.local && snap.local.gamesCount) || 0;
        const folderCount = (snap.local && Array.isArray(snap.local.pastas)) ? snap.local.pastas.length : 0;
        return [
          {
            section: 'Jogos Locais',
            id: 'openLocalScan',
            title: 'Gerenciar Jogos Locais',
            sub: `${localCount} jogos em ${folderCount} pastas monitoradas`,
            val: 'Abrir',
            help: 'Adicione pastas dos seus HDs, importe executáveis (.exe), verifique jogos movidos e organize sua biblioteca local.'
          },
          {
            section: 'Biblioteca no Console',
            id: 'toggleLib3d',
            title: 'Capas 3D na Biblioteca',
            sub: 'Exibe caixinhas em 3D ao navegar pelas plataformas',
            val: ui.lib3d === false ? 'Desligado' : 'Ligado',
            on: ui.lib3d !== false,
            help: 'Desligar deixa a grade mais leve em aparelhos modestos, exibindo capas planas de carregamento instantâneo.'
          },
          {
            id: 'toggleRepackTab',
            title: 'Aba Repacks na Biblioteca',
            sub: 'Mostra a aba de repacks integrada na Biblioteca',
            val: ui.repackTab === false ? 'Desligado' : 'Ligado',
            on: ui.repackTab !== false,
            help: 'Controla a exibição da aba Repacks na Biblioteca para a conta principal.'
          },
          {
            section: 'Emuladores e Lojas',
            id: 'openConsoles',
            title: 'Consoles, Emuladores e Lojas de PC',
            sub: 'Pastas de ROMs, Steam, Epic, GOG, Xbox e jogos customizados',
            val: 'Configurar',
            help: 'Abre a lista completa de sistemas, caminhos de emuladores e integração com lojas de PC.'
          },
          {
            id: 'openRecomp',
            title: 'Recompilações (RecompLauncher)',
            sub: 'Pastas monitoradas e atualizações de recompilações',
            val: 'Abrir',
            help: 'Gerencie jogos nativos recompilados e atualizações automáticas de versões.'
          }
        ];
      }

      if (catId === 'cloud') {
        const dev = hub.device || {};
        const kindMap = { desktop: 'PC', laptop: 'Notebook', handheld: 'Portátil' };
        const devLabel = dev.name ? `${dev.name}${kindMap[dev.kind] ? ' · ' + kindMap[dev.kind] : ''}` : 'Este aparelho';
        return [
          {
            section: 'Conta e Aparelho',
            id: 'cloudLogin',
            title: hub.hasKey ? 'Trocar conta ou aparelho' : 'Entrar na conta',
            sub: hub.hasKey ? `Vinculado como ${devLabel}` : 'Use o Código do aparelho no celular/PC ou entre com e-mail e senha',
            val: hub.hasKey ? 'Vinculado' : 'Entrar',
            on: !!hub.hasKey,
            help: 'Conecta este aparelho à sua conta do Hub para somar horas jogadas entre PC e portáteis como o ROG Ally.'
          },
          {
            id: 'cloudSyncNow',
            title: 'Sincronizar Agora',
            sub: 'Envia suas sessões locais e baixa as sessões dos outros aparelhos',
            val: (hub.busyPush || hub.busyPull) ? 'Sincronizando…' : 'Sincronizar',
            help: 'Sincroniza biblioteca e horas jogadas nos dois sentidos. Capturas de tela nunca vão para a nuvem.'
          },
          {
            section: 'Opções da Nuvem',
            id: 'openHubCloud',
            title: 'Opções avançadas do Hub Cloud & Cofre WebDAV',
            sub: 'Endereço do servidor, chave manual, espelho de saves e histórico',
            val: 'Abrir',
            help: 'Abre a tela completa do Hub Cloud para importar vínculo do Playnite, configurar WebDAV e ver logs.'
          }
        ];
      }

      if (catId === 'accounts') {
        const list = (snap.profiles && snap.profiles.accounts) || [];
        const activeId = snap.profiles && snap.profiles.activeId;
        const active = list.find(a => a.id === activeId) || list[0];
        return [
          {
            section: 'Perfis da casa',
            id: 'switchAccount',
            title: 'Trocar conta / perfil',
            sub: active ? `Conta ativa: ${active.name}` : 'Gerencie quem está jogando agora',
            val: 'Trocar',
            help: 'Cada pessoa da casa tem suas próprias horas jogadas, favoritos e capturas separadas.'
          },
          {
            section: 'Integrações',
            id: 'toggleDiscord',
            title: 'Discord Rich Presence',
            sub: 'Mostra no seu perfil do Discord o jogo que está aberto',
            val: discCfg.enabled ? 'Ligado' : 'Desligado',
            on: !!discCfg.enabled,
            help: 'Exibe o nome do jogo e tempo da sessão atual no Discord automaticamente enquanto você joga.'
          },
          {
            section: 'Conquistas',
            id: 'openAchNotify',
            title: 'Notificações de conquista',
            sub: 'Estilo, posição, conteúdo e som do aviso, com prévia',
            val: 'Configurar',
            help: 'Ajuste o aviso que aparece por cima do jogo ao desbloquear uma conquista e teste no jogo com Y.'
          },
          {
            id: 'openAchievements',
            title: 'Fontes de conquistas',
            sub: 'Steam, RetroAchievements e importação de histórico',
            val: 'Abrir',
            help: 'Configure sua conta do RetroAchievements e as fontes que o Orbitals consulta.'
          }
        ];
      }

      if (catId === 'display') {
        return [
          {
            section: 'Modo de Interface',
            id: 'switchToDesktop',
            title: 'Ir para o Modo Desktop',
            sub: 'Sai da tela cheia e abre em janela com mouse e teclado',
            val: 'Alternar',
            help: 'Muda para a janela do Modo Desktop agora (sem alterar o modo padrão de abertura, salvo em Sistema).'
          },
          {
            section: 'Visual e Tela',
            id: 'openDisplay',
            title: 'Tema, Escala, Relógio e Prévias em Vídeo',
            sub: 'Ajuste o tamanho da interface na TV, brilho e desempenho visual',
            val: 'Configurar',
            help: 'Abre todas as opções de aparência, modo de desempenho para portáteis e trailers na prateleira.'
          }
        ];
      }

      if (catId === 'saves') {
        return [
          {
            section: 'Backups de Saves',
            id: 'openMemCard',
            title: 'Memory Card (Cofre de Saves)',
            sub: 'Visualize blocos de saves, restaure versões e ligue o auto-backup',
            val: 'Abrir',
            help: 'Gerencia backups automáticos dos seus saves de PC e emuladores com restauração segura.'
          },
          {
            section: 'Capturas de Tela',
            id: 'toggleCapOrganize',
            title: 'Organizar capturas automaticamente ao abrir',
            sub: 'Agrupa novos prints e vídeos por jogo na inicialização',
            val: capCfg.organizeOnStartup ? 'Ligado' : 'Desligado',
            on: !!capCfg.organizeOnStartup,
            help: 'Mantém suas capturas sempre ligadas ao jogo certo sem precisar organizar manualmente.'
          }
        ];
      }

      if (catId === 'audio') {
        return [
          {
            section: 'Som',
            id: 'toggleSound',
            title: 'Efeitos sonoros da interface',
            sub: 'Sons suaves ao navegar pelos menus no controle',
            val: ui.sound === false ? 'Desligado' : 'Ligado',
            on: ui.sound !== false,
            help: 'Liga ou desliga os sons de clique e navegação do Orbitals.'
          },
          {
            section: 'Controle e Desempenho em Jogo',
            id: 'toggleR3Guide',
            title: 'Abrir Guia segurando R3',
            sub: 'Segure o analógico direito afundado (ideal para ROG Ally / portáteis)',
            val: guiCfg.holdR3ToOpen === false ? 'Desligado' : 'Ligado',
            on: guiCfg.holdR3ToOpen !== false,
            help: 'Permite abrir o Guia do Orbitals sem depender do botão Xbox, segurando o analógico direito por 1 segundo.'
          },
          {
            id: 'toggleBoost',
            title: 'Game Boost automático durante jogos',
            sub: 'Desativa EcoQoS e ativa plano de energia alto desempenho ao jogar',
            val: cbCfg.gameBoostEnabled === false ? 'Desligado' : 'Ligado',
            on: cbCfg.gameBoostEnabled !== false,
            help: 'Otimiza prioridade e energia do Windows automaticamente enquanto um jogo está aberto e restaura ao fechar.'
          },
          {
            id: 'openPadAudio',
            title: 'Opções avançadas de Controle e Áudio',
            sub: 'Botão de confirmação, combo para fechar jogo, volume e dispositivo',
            val: 'Configurar',
            help: 'Abre os ajustes detalhados de mapeamento de controle e saída de áudio.'
          }
        ];
      }

      return [];
    }

    async function runRowAction(rowId) {
      const f = forkApi();
      const ui = (getCfg().ui) || {};
      const cbCfg = (snap.consoleBoot && snap.consoleBoot.config) || {};
      const updCfg = (snap.updater && snap.updater.config) || {};
      const capCfg = snap.captures || {};
      const guiCfg = snap.guide || {};
      const discCfg = snap.discord || {};

      try {
        if (rowId === 'startMode') {
          const next = ui.startMode === 'desktop' ? 'console' : 'desktop';
          if (bridge() && bridge().saveStartMode) bridge().saveStartMode(next);
          else saveUiPatch({ startMode: next, startFullscreen: next === 'console' });
          statusMsg = `Na próxima abertura, o Orbitals vai iniciar em ${next === 'desktop' ? 'Modo Desktop' : 'Modo Console'}.`;
        } else if (rowId === 'consoleBoot' && f && f.consoleBootToggle) {
          const next = !cbCfg.shellBootEnabled;
          const r = await f.consoleBootToggle({ enabled: next });
          if (r) snap.consoleBoot = r;
          statusMsg = next ? 'Iniciar o Windows como console ativado.' : 'Iniciar o Windows como console desativado.';
        } else if (rowId === 'checkOnStartup' && f && f.updaterSaveConfig) {
          const next = updCfg.checkOnStartup === false;
          const r = await f.updaterSaveConfig({ checkOnStartup: next });
          if (snap.updater && r && r.config) snap.updater.config = r.config;
          statusMsg = next ? 'Verificação automática de atualizações ligada.' : 'Verificação automática desligada.';
        } else if (rowId === 'checkUpdateNow' && f && f.updaterCheck) {
          statusMsg = 'Verificando atualizações…';
          paint();
          const r = await f.updaterCheck({ force: true });
          statusMsg = (r && r.hasUpdate)
            ? `Nova versão disponível: v${r.latestVersion}!`
            : ((r && r.error) ? `Não deu para verificar: ${r.error}` : 'Você já está na última versão.');
        } else if (rowId === 'redoOnboarding' && f && f.onboardingRestart) {
          await f.onboardingRestart();
          back._fkClose();
          if (window.FORK_HUB && window.FORK_HUB.startOnboarding) window.FORK_HUB.startOnboarding();
          return;
        } else if (rowId === 'openLocalScan') {
          back._fkClose();
          if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('scan');
          return;
        } else if (rowId === 'toggleLib3d') {
          const next = ui.lib3d === false;
          saveUiPatch({ lib3d: next });
          statusMsg = next ? 'Capas 3D na Biblioteca ligadas.' : 'Capas 3D na Biblioteca desligadas.';
        } else if (rowId === 'toggleRepackTab') {
          const next = ui.repackTab === false;
          saveUiPatch({ repackTab: next });
          statusMsg = next ? 'Aba Repacks ligada.' : 'Aba Repacks ocultada.';
        } else if (rowId === 'openConsoles') { openUpstreamPage('consoles'); return; }
        else if (rowId === 'openRecomp') { openUpstreamPage('recomp'); return; }
        else if (rowId === 'cloudLogin') {
          openCloudLogin(async res => {
            await loadSnapshot();
            statusMsg = `Aparelho vinculado como "${(res && res.nome) || 'este aparelho'}"!`;
            if (back) paint();
          });
          return;
        } else if (rowId === 'cloudSyncNow' && f && f.hubSync) {
          statusMsg = 'Sincronizando com o Hub Cloud…';
          paint();
          const r = await f.hubSync({ full: false });
          await loadSnapshot();
          const p = r && r.push, l = r && r.pull;
          statusMsg = (r && r.ok)
            ? `Sincronizado: ${p && p.ok ? `${p.sentSessions || 0} sessões enviadas` : 'envio OK'}; ${l && l.ok ? `${l.added || 0} recebidas` : 'recebimento OK'}.`
            : ((p && p.error) || (l && l.error) || 'Falha ao sincronizar.');
        } else if (rowId === 'openHubCloud') { openUpstreamPage('hubcloud'); return; }
        else if (rowId === 'switchAccount') {
          back._fkClose();
          if (window.FORK_ACCOUNTS && window.FORK_ACCOUNTS.open) window.FORK_ACCOUNTS.open();
          return;
        } else if (rowId === 'toggleDiscord' && f && f.discordSetConfig) {
          const next = !discCfg.enabled;
          const r = await f.discordSetConfig({ enabled: next });
          if (r) snap.discord = r;
          statusMsg = next ? 'Discord Rich Presence ligado.' : 'Discord Rich Presence desligado.';
        } else if (rowId === 'openAchievements') { openUpstreamPage('achievements'); return; }
        else if (rowId === 'openAchNotify') { openAchNotify(); return; }
        else if (rowId === 'switchToDesktop') {
          back._fkClose();
          if (window.FORK_HUB && window.FORK_HUB.toggleTheme) window.FORK_HUB.toggleTheme();
          return;
        } else if (rowId === 'openDisplay') { openUpstreamPage('display'); return; }
        else if (rowId === 'openMemCard') { openUpstreamPage('memcard'); return; }
        else if (rowId === 'toggleCapOrganize' && f && f.capturesConfigSet) {
          const next = !capCfg.organizeOnStartup;
          const r = await f.capturesConfigSet({ organizeOnStartup: next });
          if (r) snap.captures = r;
          statusMsg = next ? 'Organização automática de capturas ligada.' : 'Organização automática desligada.';
        } else if (rowId === 'toggleSound') {
          const next = ui.sound === false;
          saveUiPatch({ sound: next });
          statusMsg = next ? 'Efeitos sonoros ligados.' : 'Efeitos sonoros desligados.';
        } else if (rowId === 'toggleR3Guide' && f && f.guideSetConfig) {
          const next = guiCfg.holdR3ToOpen === false;
          const r = await f.guideSetConfig({ holdR3ToOpen: next });
          if (r && r.config) snap.guide = r.config;
          statusMsg = next ? 'Abrir Guia segurando R3 ligado.' : 'Abrir Guia segurando R3 desligado.';
        } else if (rowId === 'toggleBoost' && f && f.consoleBootUpdate) {
          const next = cbCfg.gameBoostEnabled === false;
          const r = await f.consoleBootUpdate({ gameBoostEnabled: next });
          if (r) snap.consoleBoot = r;
          statusMsg = next ? 'Game Boost automático ligado.' : 'Game Boost automático desligado.';
        } else if (rowId === 'openPadAudio') { openUpstreamPage('pad'); return; }
      } catch (e) {
        statusMsg = (e && e.message) || 'Não foi possível aplicar a alteração.';
      }
      if (back) paint();
    }

    function getNavItems() {
      if (!back) return [];
      return [...back.querySelectorAll('[data-cs-item]')];
    }

    function syncFocus(scrollIntoView = true) {
      const items = getNavItems();
      if (!items.length) return;
      focusIndex = Math.max(0, Math.min(items.length - 1, focusIndex));
      items.forEach((el, i) => el.classList.toggle('fk-pad-focus', i === focusIndex));
      const cur = items[focusIndex];
      if (scrollIntoView && cur) {
        try { cur.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* ignore */ }
      }
      if (activeCat) {
        const helpTitle = back.querySelector('[data-cs-help-title]');
        const helpText = back.querySelector('[data-cs-help-text]');
        if (helpTitle && helpText && cur) {
          helpTitle.textContent = cur.dataset.csTitle || '';
          helpText.textContent = cur.dataset.csHelp || '';
        }
      }
    }

    function enterCategory(catId) {
      if (catId === 'advanced') {
        openUpstreamPage('');
        return;
      }
      lastIndexFocus = focusIndex;
      activeCat = catId;
      focusIndex = 0;
      statusMsg = '';
      paint();
    }

    function goBack() {
      if (activeCat) {
        activeCat = '';
        focusIndex = lastIndexFocus;
        statusMsg = '';
        paint();
        return true;
      }
      if (back && back._fkClose) back._fkClose();
      return true;
    }

    function handleAction(act) {
      if (act === 'back') return goBack();
      const items = getNavItems();
      if (!items.length) return false;
      if (act === 'down') {
        focusIndex = (focusIndex + 1) % items.length;
        syncFocus(true);
        return true;
      }
      if (act === 'up') {
        focusIndex = (focusIndex - 1 + items.length) % items.length;
        syncFocus(true);
        return true;
      }
      if (act === 'ok') {
        const cur = items[focusIndex];
        if (cur) cur.click();
        return true;
      }
      return false;
    }

    function paint() {
      if (!back) return;
      const cats = buildCategories();
      const curCat = activeCat ? cats.find(c => c.id === activeCat) : null;
      const rows = curCat ? buildRowsFor(curCat.id) : [];
      const ver = (snap.updater && snap.updater.currentVersion) || '';

      back.innerHTML = `
        <div class="fkcs-shell" role="dialog" aria-modal="true" aria-label="Configurações">
          <header class="fkcs-head">
            <div>
              <div class="fkcs-crumb">${curCat ? `Configurações › ${esc(curCat.name)}` : 'Orbitals Game'}</div>
              <h1 class="fkcs-title">${curCat ? esc(curCat.name) : 'Configurações'}</h1>
            </div>
            <div class="fkcs-head-meta">
              ${ver ? `<span class="fkcs-ver-pill">v${esc(ver)}</span>` : ''}
            </div>
          </header>

          <div class="fkcs-body fk-modal-body">
            ${statusMsg ? `<div class="fkcs-banner">${esc(statusMsg)}</div>` : ''}

            ${!curCat ? `
              <div class="fkcs-index">
                ${cats.map((c, idx) => `
                  <button type="button" class="fkcs-cat" data-cs-item="${idx}" data-cs-cat="${esc(c.id)}">
                    <span class="fkcs-cat-ico" aria-hidden="true">${c.icon}</span>
                    <span class="fkcs-cat-main">
                      <div class="fkcs-cat-name">${esc(c.name)}</div>
                      <div class="fkcs-cat-sub">${esc(c.sub)}</div>
                    </span>
                    <span class="fkcs-cat-chev" aria-hidden="true">›</span>
                  </button>
                `).join('')}
              </div>
            ` : `
              <div class="fkcs-detail-grid">
                <div class="fkcs-rows">
                  ${rows.map((r, idx) => `
                    ${r.section ? `<div class="fkcs-sec-label">${esc(r.section)}</div>` : ''}
                    <button type="button" class="fkcs-row" data-cs-item="${idx}" data-cs-row="${esc(r.id)}" data-cs-title="${esc(r.title)}" data-cs-help="${esc(r.help || r.sub || '')}">
                      <span class="fkcs-row-main">
                        <div class="fkcs-row-title">${esc(r.title)}</div>
                        ${r.sub ? `<div class="fkcs-row-sub">${esc(r.sub)}</div>` : ''}
                      </span>
                      <span class="fkcs-val-pill${r.on ? ' is-on' : ''}">${esc(r.val || '')}</span>
                    </button>
                  `).join('')}
                </div>
                <aside class="fkcs-help">
                  <h3 data-cs-help-title>${esc((rows[0] && rows[0].title) || curCat.name)}</h3>
                  <p data-cs-help-text>${esc((rows[0] && (rows[0].help || rows[0].sub)) || curCat.sub)}</p>
                </aside>
              </div>
            `}
          </div>

          <footer class="fkcs-foot">
            <div class="fkcs-hints">
              <span class="fkcs-hint"><span class="fkcs-key k-a">A</span> ${curCat ? 'Alterar / Abrir' : 'Abrir categoria'}</span>
              <span class="fkcs-hint"><span class="fkcs-key k-b">B</span> ${curCat ? 'Voltar às categorias' : 'Fechar'}</span>
              <span class="fkcs-hint"><span class="fkcs-key">↑ ↓</span> Navegar</span>
            </div>
            <span>${curCat ? esc(curCat.name) : 'Arquitetura Console'}</span>
          </footer>
        </div>
      `;

      back.querySelectorAll('[data-cs-cat]').forEach((btn, i) => {
        btn.addEventListener('mouseenter', () => { focusIndex = i; syncFocus(false); });
        btn.addEventListener('click', () => enterCategory(btn.dataset.csCat));
      });

      back.querySelectorAll('[data-cs-row]').forEach((btn, i) => {
        btn.addEventListener('mouseenter', () => { focusIndex = i; syncFocus(false); });
        btn.addEventListener('click', () => runRowAction(btn.dataset.csRow));
      });

      syncFocus(false);
    }

    back = window.FORK_MODAL.open({
      id: 'fkConsoleSettings',
      className: 'fkcs-backdrop',
      ariaLabel: 'Configurações',
      html: '<div class="fkcs-shell"></div>',
      onAction: handleAction,
      onClose: () => { back = null; }
    });

    paint();
    loadSnapshot();
    return back;
  }

  window.FORK_CONSOLE_SETTINGS = { open };
})();
