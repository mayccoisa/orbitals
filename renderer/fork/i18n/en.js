'use strict';
// [FORK] English. Chave = o texto em português do t() (renderer/fork/util/i18n.js); a régua tests/fork/i18n.test.js
// acusa o texto que faltar aqui. Carregado só quando o idioma do aparelho é en.
// Partes por área em fork/i18n/en/<parte>.js, carregadas logo depois desta (cada lote da tradução mexe só na sua).
(function (D) {
  const PARTES = ['desktop', 'desktop-2', 'console', 'console-2', 'console-3', 'onboarding', 'telas', 'telas-2', 'musica', 'jogos-locais', 'v1351', 'museum', 'mods-nuvem', 'conquistas-nuvem', 'varredura', 'lojas', 'apps', 'fan-games', 'retro'];
  D.en = Object.assign(D.en || {}, {
  // Barra lateral do Modo Desktop
  'Início': 'Home',
  'Biblioteca': 'Library',
  'Capturas': 'Captures',
  'Atividade': 'Activity',
  'Conquistas': 'Achievements',
  'Loja': 'Store',
  'Notícias': 'News',
  'Atualizar v{v}': 'Update to v{v}',
  'Guia rápido': 'Quick guide',
  'Modo Console': 'Console Mode',
  'Configurações': 'Settings',

  // Idioma (os dois modos e o onboarding)
  'Idioma': 'Language',
  'Idioma do Orbitals': 'Orbitals language',
  'O Orbitals recarrega no idioma escolhido': 'Orbitals reloads in the language you pick',
  'Vale para este aparelho, no Modo Desktop e no Modo Console.': 'Applies to this device, in Desktop Mode and Console Mode.',

  // Configurações › Geral (Desktop)
  'Geral': 'General',
  'Inicialização e modo': 'Startup and mode',
  'Escolha como o Orbitals Game inicia no seu PC e como alternar para a experiência de TV com controle.': 'Choose how Orbitals Game starts on your PC and how to switch to the TV experience with a controller.',
  'Abrir o Orbitals em': 'Open Orbitals in',
  'Define se o aplicativo abre em <b>Modo Console</b> (tela cheia para controle) ou <b>Modo Desktop</b> (janela para mouse e teclado).': 'Sets whether the app opens in <b>Console Mode</b> (full screen for a controller) or <b>Desktop Mode</b> (a window for mouse and keyboard).',
  'Modo Console (tela cheia para TV e controle)': 'Console Mode (full screen for TV and controller)',
  'Alterna a interface para navegação em tela cheia 100% pelo controle.': 'Switches the interface to full screen, driven entirely by the controller.',
  'Abrir Modo Console': 'Open Console Mode',
  'Iniciar o Windows como console': 'Start Windows as a console',
  'Abre o Orbitals Game automaticamente em tela cheia assim que o PC liga.': 'Opens Orbitals Game in full screen as soon as the PC turns on.',
  'Refazer a configuração inicial': 'Redo the initial setup',
  'Abre o assistente de novo, sem apagar nada.': 'Opens the setup assistant again, without deleting anything.',
  'Refazer': 'Redo',
  'Núcleos e argumentos dos emuladores, BIOS, serviços de capas e ajustes técnicos, no painel completo.': 'Emulator cores and arguments, BIOS, cover services and technical settings, in the full panel.',
  'Na próxima abertura, o Orbitals vai iniciar em Modo Desktop.': 'Next time, Orbitals will start in Desktop Mode.',
  'Na próxima abertura, o Orbitals vai iniciar em Modo Console.': 'Next time, Orbitals will start in Console Mode.',

  // Configurações › Sistema (Console)
  'Sistema': 'System',
  'Modo Desktop': 'Desktop Mode',
  'Ao ligar': 'At startup',
  'Vale a partir da próxima abertura': 'Takes effect the next time it opens',
  'Abre o Orbitals direto ao ligar o PC ou portátil': 'Opens Orbitals right when the PC or handheld turns on',
  'Ir para o Modo Desktop': 'Go to Desktop Mode',
  'Sai da tela cheia e usa mouse e teclado': 'Leaves full screen and uses mouse and keyboard',
  'Atualizações': 'Updates',
  'Procurar atualizações ao abrir': 'Check for updates on startup',
  'Avisa quando sair uma versão nova': 'Lets you know when a new version is out',
  'Receba melhorias antes, com mais risco de falhas': 'Get improvements early, with a higher risk of bugs',
  'Procurar agora': 'Check now',
  'Você está na v{v}': 'You are on v{v}',
  'Procura uma versão nova no canal oficial': 'Looks for a new version on the official channel',
  'Procurar': 'Check',
  'Steam': 'Steam',
  'Atualizar jogos da Steam': 'Update Steam games',
  'Confere atualizações e downloads pendentes': 'Checks pending updates and downloads',
  'Atualizar': 'Update',
  'Abrir Downloads da Steam': 'Open Steam Downloads',
  'Fila de downloads e atualizações': 'Download and update queue',
  'Sobre': 'About',
  'Registro de alterações': 'Changelog',
  'O que mudou em cada versão': 'What changed in each version',
  'Atalho de música': 'Music shortcut',
  'YouTube Music e Spotify dentro do Orbitals': 'YouTube Music and Spotify inside Orbitals',
  'Abre o assistente sem apagar nada': 'Opens the setup assistant without deleting anything',
  'Ajustes avançados': 'Advanced settings',
  'Emuladores e ajustes técnicos no painel completo': 'Emulators and technical settings in the full panel',
  'Na próxima abertura, o Orbitals inicia em {modo}.': 'Next time, Orbitals starts in {modo}.',

  // Onboarding: primeiro passo e a lista de passos
  'Boas-vindas': 'Welcome',
  'Você': 'You',
  'Outras contas': 'Other accounts',
  'Jogos e emuladores': 'Games and emulators',
  'Lojas de PC': 'PC stores',
  'Recompilações': 'Recompilations',
  'Funcionalidades': 'Features',
  'Pronto': 'Done',
  'Voltar': 'Back',
  'Continuar': 'Continue',
  'Começar': 'Get started',
  'Bem-vindo ao Orbitals': 'Welcome to Orbitals',
  'Em poucos minutos sua biblioteca fica pronta para jogar no sofá, com o controle.': 'In a few minutes your library is ready to play from the couch, with a controller.',
  'Recomendamos mouse e teclado agora': 'We recommend a mouse and keyboard for now',
  'Vamos escolher pastas e digitar nomes, e com o mouse é bem mais rápido. É rapidinho: no fim, tudo fica pronto para o controle.': 'We will pick folders and type names, and that is much faster with a mouse. It is quick: at the end, everything is ready for the controller.',
  'Seu nome e seu avatar': 'Your name and avatar',
  'Quem mais joga na casa (se quiser)': 'Who else plays at home (if you like)',
  'Onde estão seus jogos e emuladores': 'Where your games and emulators are',
  'O que o Orbitals faz por você enquanto joga': 'What Orbitals does for you while you play'
  });
  if (typeof document !== 'undefined' && document.readyState === 'loading') for (const p of PARTES) document.write(`<script src="fork/i18n/en/${p}.js"><\/script>`);
})(window.FORK_I18N_DICT = window.FORK_I18N_DICT || {});
