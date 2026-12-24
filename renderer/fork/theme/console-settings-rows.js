// [FORK] Configurações do Console: a lista de categorias e de opções (dono, 23/12/2026: igual à do Desktop).
// As categorias têm os mesmos ids, nomes e ordem de SECTIONS em desktop-settings.js; o teste settings-paridade
// reprova se uma das duas mudar sozinha. O que só faz sentido na TV (som, música, escala) fica na categoria
// equivalente, depois das opções que os dois modos têm. Só dados: quem desenha e executa é console-settings.js.
(function (root) {
  'use strict';
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // [FORK] idioma: util/i18n.js

  const SECTIONS = [
    { id: 'general', icon: 'general', name: t('Geral'), desc: t('Idioma, inicialização e modo de uso') },
    { id: 'library', icon: 'library', name: t('Biblioteca'), desc: t('Escaneamento, emuladores, lojas de PC, jogos locais e recompilações') },
    { id: 'achievements', icon: 'trophy', name: t('Conquistas'), desc: t('RetroAchievements, Steam e avisos de conquista e de amigos') },
    { id: 'profiles', icon: 'user', name: t('Perfis e conta'), desc: t('Perfis, sincronização entre aparelhos, Discord e música') },
    { id: 'appearance', icon: 'appearance', name: t('Aparência e som'), desc: t('Escala na TV, botões na tela, tema raro, efeitos e música') },
    { id: 'pad', icon: 'pad', name: t('Controle'), desc: t('Botões, vibração, Guia no jogo e emuladores') },
    { id: 'ingame', icon: 'ingame', name: t('Enquanto joga'), desc: t('O Guia que abre por cima do jogo') },
    { id: 'saves', icon: 'saves', name: t('Saves e capturas'), desc: t('Memory Card, backup automático e pasta de capturas') },
    { id: 'updates', icon: 'updates', name: t('Atualizações e downloads'), desc: t('Versão do Orbitals, atalhos e downloads da Steam') },
    { id: 'changelog', icon: 'changelog', name: t('Registro de alterações'), desc: t('O que mudou em cada versão') },
    { id: 'about', icon: 'about', name: t('Sobre'), desc: t('Versão instalada') }
  ];
  // Nomes antigos (atalhos de outras telas) e os apelidos do Desktop caem na categoria de hoje.
  const ALIAS = { system: 'general', games: 'library', folders: 'library', cloud: 'profiles', accounts: 'profiles', display: 'appearance', sound: 'appearance', audio: 'appearance' };
  const indexOf = id => SECTIONS.findIndex(s => s.id === (ALIAS[id] || id));

  function meta(catId, { ui, snap }) {
    if (catId === 'library') {
      const n = (snap.local && snap.local.gamesCount) || 0;
      return n ? t({ one: '1 jogo local', other: '{n} jogos locais' }, { n }) : '';
    }
    if (catId === 'profiles') return (snap.hub && snap.hub.hasKey) ? t('Conectado') : t('Sem conta');
    if (catId === 'appearance') return ui.sound === false ? t('Sem som') : t('Som ligado');
    if (catId === 'pad') return ui.rumble === false ? t('Sem vibração') : t('Vibração ligada');
    if (catId === 'updates') return (snap.updater && snap.updater.currentVersion) ? `v${snap.updater.currentVersion}` : '';
    return '';
  }

  // "2026-12-05" do CHANGELOG é data local: lida como ISO viraria o dia anterior no fuso do Brasil
  const dia = raw => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

  // Criar atalhos (docs/APP-INSTALADO-PLAN.md): só no app empacotado; pelo código fica como aviso
  function shortcutsRow(sc) {
    const base = { section: t('Atalhos'), id: 'createShortcuts', cfg: 'app.shortcuts', title: t('Atalhos do Orbitals') };
    if (!sc || !sc.available) return { ...base, type: 'note', sub: t('Disponível no app instalado') };
    const both = !!(sc.has && sc.has.desktop && sc.has.startMenu);
    return { ...base, type: 'action', sub: both ? t('Já estão na Área de Trabalho e no Menu Iniciar') : t('Cria na Área de Trabalho e no Menu Iniciar, com o nome e o ícone do Orbitals'), btn: t('Criar atalhos') };
  }

  // Linha de seleção sai sem valor: rows() completa com o que está gravado (selectSpec do console-settings.js).
  function buildRows(catId, { ui, snap, native }) {
    const cbCfg = (snap.consoleBoot && snap.consoleBoot.config) || {};
    const updCfg = (snap.updater && snap.updater.config) || {};
    const ver = (snap.updater && snap.updater.currentVersion) || '';
    const hub = snap.hub || {};
    if (catId === 'general') {
      return [
        { section: t('Idioma'), id: 'language', cfg: 'idioma', type: 'select', title: t('Idioma do Orbitals'), sub: t('O Orbitals recarrega no idioma escolhido') },
        { id: 'closeAction', cfg: 'app.closeAction', type: 'select', title: t('Ao fechar a janela (X)'), sub: t('Escolha se o botão X minimiza o Orbitals para a bandeja ou encerra o aplicativo.') },
        { section: t('Inicialização e modo'), id: 'startMode', type: 'select', title: t('Abrir o Orbitals em'), sub: t('Vale a partir da próxima abertura') },
        { id: 'switchToDesktop', type: 'link', title: t('Ir para o Modo Desktop'), sub: t('Sai da tela cheia e usa mouse e teclado') },
        { id: 'consoleBoot', type: 'toggle', title: t('Iniciar o Windows como console'), sub: t('Abre o Orbitals direto ao ligar o PC ou portátil'), on: !!cbCfg.shellBootEnabled },
        { id: 'redoOnboarding', type: 'link', title: t('Refazer a configuração inicial'), sub: t('Abre o assistente sem apagar nada') },
        { id: 'openTour', type: 'link', title: t('Conheça o Orbitals'), sub: t('Resumo visual do que cada parte do app faz') },
        { id: 'openChecklist', type: 'link', title: t('Complete sua configuração'), sub: t('Checklist do que ainda pode ser conectado ou ajustado') },
        { id: 'openAdvanced', type: 'link', title: t('Ajustes avançados'), sub: t('Emuladores e ajustes técnicos no painel completo') },
        { section: t('Sair'), id: 'quitOrbitals', type: 'action', title: t('Fechar o Orbitals'), sub: t('Encerra o aplicativo e volta para o Windows'), btn: t('Fechar') }
      ];
    }
    if (catId === 'library') {
      const localCount = (snap.local && snap.local.gamesCount) || 0;
      const consoles = native('library').filter(r => /^sys:/.test(r.id)).length;
      return [
        ...(snap.scan ? snap.scan.rows() : []), // VARREDURA-BIBLIOTECA D1, D4
        { section: t('Consoles e emuladores'), id: 'openConsoles', type: 'link', title: t('Consoles e emuladores'), sub: t('Qual programa abre cada console e onde ficam os jogos dele.'), val: consoles ? t({ one: '1 console', other: '{n} consoles' }, { n: consoles }) : '' },
        ...native('stores'),
        ...native('local'),
        { id: 'openLocalScan', type: 'link', title: t('Gerenciar jogos locais'), sub: t('Pastas, executáveis e jogos movidos'), val: t({ one: '1 jogo', other: '{n} jogos' }, { n: localCount }) },
        { id: 'openLibLogs', type: 'link', title: t('Logs da biblioteca') },
        ...native('recomp'),
        { section: t('Na biblioteca'), id: 'toggleLib3d', type: 'toggle', title: t('Capas 3D'), sub: t('Caixinhas em 3D ao navegar pelas plataformas'), on: ui.lib3d !== false },
        { id: 'toggleRepackTab', type: 'toggle', title: t('Aba Repacks'), sub: t('Mostra a aba de repacks na Biblioteca'), on: ui.repackTab !== false },
        // Abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md): só existe no Console; desligada, o jogo abre no slide de hoje
        { section: t('Ao abrir o jogo'), id: 'toggleBootAnim', type: 'toggle', title: t('Abertura por plataforma'), sub: t('Veja o disco, UMD ou cartucho entrar no console. Em teste.'), on: ui.bootAnim === true }
      ];
    }
    if (catId === 'achievements') {
      const s = snap.achSettings || {};
      const aviso = key => ({ id: 'ach:' + key, type: 'toggle', on: s[key] !== false });
      return [
        ...native('ach'),
        { section: t('Avisos de conquista'), ...aviso('toastEnabled'), title: t('Avisar ao desbloquear'), sub: t('Aparece por cima do jogo.') },
        { id: 'achStyle', type: 'select', title: t('Estilo do aviso') },
        { id: 'achPosition', type: 'select', title: t('Posição do aviso') },
        { ...aviso('toastSound'), title: t('Tocar som'), sub: t('Um som diferente para cada troféu.') },
        { id: 'achPreview', type: 'action', title: t('Prévia do aviso'), sub: t('Mostra o aviso de exemplo'), btn: t('Prévia') },
        { ...aviso('screenshotOnAchievement'), title: t('Salvar print ao desbloquear'), sub: t('Vai para Capturas, junto dos prints do jogo.') },
        { id: 'openAchNotify', type: 'link', title: t('Mais opções do aviso'), sub: t('Estilo, posição, conteúdo e som do aviso, com prévia') },
        { section: t('Avisos de amigos'), ...aviso('friendsOnline'), title: t('Quando um amigo fica online') },
        { ...aviso('friendsPlaying'), title: t('Quando um amigo começa a jogar') },
        { ...aviso('friendsFavoritesOnly'), title: t('Avisar só de favoritos'), sub: t('Os favoritos se marcam em Mais opções do aviso.') }
      ];
    }
    if (catId === 'profiles') {
      const n = ((snap.profiles && snap.profiles.accounts) || []).length;
      const busy = !!(hub.busyPush || hub.busyPull);
      return [
        { section: t('Perfis'), id: 'switchAccount', type: 'link', title: t('Perfis neste aparelho'), sub: t('Escolha quem está jogando agora'), val: n ? t({ one: '1 perfil', other: '{n} perfis' }, { n }) : '' },
        { id: 'autoLoginProfile', type: 'select', title: t('Perfil ao iniciar'), sub: t('Escolha se um perfil entra direto ou se pergunta toda vez') },
        { section: t('Conta e nuvem'), id: 'cloudLogin', type: 'link', title: hub.hasKey ? t('Trocar conta ou aparelho') : t('Entrar na conta'), sub: t('Entre com o código do aparelho ou e-mail') },
        { id: 'openHubCloud', type: 'link', title: t('Nuvem e sincronização'), sub: t('Conta, aparelho vinculado, servidor e cofre WebDAV.') },
        { id: 'cloudSyncNow', type: 'action', title: t('Sincronizar agora'), sub: t('Envia suas sessões e baixa as dos outros aparelhos'), btn: busy ? t('Sincronizando…') : t('Sincronizar') },
        { section: t('Integrações'), id: 'toggleDiscord', type: 'toggle', title: t('Mostrar o jogo no Discord'), sub: t('Seu perfil exibe o que você está jogando'), on: !!(snap.discord && snap.discord.enabled) },
        { id: 'openMusic', cfg: 'music.open', type: 'link', title: t('YouTube Music e Spotify'), sub: t('Música enquanto navega.') }
      ];
    }
    if (catId === 'appearance') {
      return [
        { section: t('Aparência'), id: 'switchToDesktop', type: 'action', title: t('Modo atual: Console'), sub: t('Tela cheia para TV e controle'), btn: t('Ir para o Modo Desktop') },
        { id: 'openShelf3d', type: 'link', title: t('Prateleira 3D'), sub: t('Seus jogos numa estante física em 3D.') },
        { id: 'ringColor', type: 'select', title: t('Cor do seletor'), sub: t('A borda que mostra onde você está. Vale para este perfil.') },
        { id: 'padButtons', type: 'select', title: t('Estilo dos botões na tela'), sub: t('Escolha Xbox, PlayStation ou Nintendo Switch para os ícones e nomes na barra inferior') },
        { id: 'toggleReducedMotion', type: 'toggle', title: t('Reduzir animações'), sub: t('Desliga transições de tela e brilho nas capas para máxima leveza'), on: !!ui.reducedMotion },
        { id: 'openDisplay', type: 'link', title: t('Tema, Escala, Relógio e Prévias'), sub: t('Tamanho da interface na TV, desempenho visual e trailers') },
        { section: t('Tema raro'), id: 'toggleLuckyTheme', type: 'toggle', title: t('Evento raro no login (Lucky Day)'), sub: t('Pequena chance de ativar um tema oculto só naquela sessão'), on: ui.luckyThemeEnabled !== false },
        { id: 'luckyThemeSession', type: 'select', title: t('Tema raro nesta sessão'), sub: t('Teste Aureum Rift ou Matrix Terminal sem mudar seu tema salvo') },
        { section: t('Som'), id: 'toggleSound', type: 'toggle', title: t('Efeitos sonoros'), sub: t('Sons ao navegar pelos menus e abrir telas'), on: ui.sound !== false },
        { id: 'soundTheme', type: 'select', title: t('Estilo dos sons'), sub: t('Xbox, Era do disco, Portátil, Sala de estar, Aero, Melodia, Caixa de música e seus pacotes') },
        { id: 'importSoundPack', type: 'link', title: t('Importar pacote de som'), sub: t('Adicione uma pasta ou ZIP com sons próprios de jogos') },
        { id: 'soundVolume', type: 'select', title: t('Volume dos efeitos'), sub: t('Intensidade dos cliques e confirmações') },
        { id: 'bootSound', type: 'select', title: t('Som de inicialização'), sub: t('Toque ao abrir o Orbitals Game') },
        { section: t('Música de fundo'), id: 'musicTrack', type: 'select', title: t('Música do menu'), sub: t('Áudio ambiente tocando suavemente enquanto você navega') },
        { id: 'musicVolume', type: 'select', title: t('Volume da música'), sub: t('Volume da música de fundo em relação aos efeitos') },
        { id: 'toggleMuseumRoom', type: 'toggle', title: t('Som ambiente do Museu'), sub: t('Áudio suave de galeria quando o Museu 3D estiver aberto'), on: ui.museumRoom !== false },
        { section: t('Saída'), id: 'audioOut', type: 'select', title: t('Dispositivo de saída'), sub: t('Onde os sons e a música do Orbitals tocam') }
      ];
    }
    if (catId === 'pad') {
      const guiCfg = snap.guide || {};
      const ally = snap.ally && snap.ally.available ? snap.ally : null;
      return [
        ...(ally ? [{ section: ally.model || 'ROG Ally', id: 'allyMode', type: 'select', title: t('Modo dos analógicos'), sub: ally.tested === false ? t('Em teste neste modelo') : t('Controle: gamepad; Desktop: mouse e teclado; Automático: troca sozinho') }] : []),
        { section: t('Botões'), id: 'padButtons', type: 'select', title: t('Desenho dos botões'), sub: t('Os botões que aparecem nas dicas da tela') },
        { id: 'padConfirm', type: 'select', title: t('Botão de confirmar'), sub: t('Qual botão seleciona') },
        { id: 'padScroll', type: 'select', title: t('Velocidade de rolagem'), sub: t('Ao segurar o analógico ou o direcional') },
        { id: 'padRumble', type: 'toggle', title: t('Vibração do controle'), sub: t('Pulsos curtos ao abrir jogo, favoritar e trocar de prateleira'), on: ui.rumble !== false },
        { section: t('Durante o jogo'), id: 'configGuideBtn', type: 'link', title: t('Botão que abre o Guia'), sub: t('Escolha o botão do controle e a tecla que abrem o Menu do Guia') },
        { id: 'toggleR3Guide', type: 'toggle', title: t('Abrir o Guia segurando R3'), sub: t('Segure o analógico direito afundado, bom para portáteis'), on: guiCfg.holdR3ToOpen !== false },
        { id: 'padHomeMenu', type: 'toggle', title: t('Menu do Guia no jogo'), sub: t('Pausar, salvar, carregar, capturar a tela ou sair'), on: ui.homeMenu !== false },
        { id: 'padQuitCombo', type: 'toggle', title: t('Combo para fechar o jogo'), sub: t('Segure os botões do combo por um segundo para voltar'), on: ui.quitCombo !== false },
        { id: 'toggleBoost', type: 'toggle', title: t('Game Boost ao jogar'), sub: t('Energia em alto desempenho enquanto o jogo está aberto'), on: cbCfg.gameBoostEnabled !== false },
        ...native('emu'),
        { id: 'openEmuHotkeys', type: 'link', title: t('Atalhos dos emuladores'), sub: t('Remapeie Salvar/Carregar estado, trocar slot e Acelerar para cada emulador') },
        { section: t('Mais'), id: 'openPadAudio', type: 'link', title: t('Ajustes avançados de controle'), sub: t('Botões do combo, posição do Guia, Wii remote e emuladores') }
      ];
    }
    if (catId === 'ingame') {
      return [
        { section: t('Enquanto joga'), id: 'testGuide', type: 'action', title: t('Guia Rápido (Home / G)'), sub: t('Overlay por cima do jogo com pausar, música, capturas, volume e sair com segurança.'), btn: t('Testar Guia') }
      ];
    }
    if (catId === 'saves') {
      const capCfg = snap.captures || {};
      return [
        { section: t('Saves'), id: 'openMemCard', type: 'link', title: 'Memory Card', sub: t('Blocos de saves, restaurar versões e backup automático') },
        { section: t('Capturas'), id: 'capDest', cfg: 'captures.destinationFolder', type: 'action', title: t('Pasta das capturas'), sub: capCfg.destinationFolder || t('Imagens, Screenshots_Organizados'), btn: t('Escolher') },
        { id: 'toggleCapOrganize', type: 'toggle', title: t('Organizar capturas ao abrir'), sub: t('Agrupa prints e vídeos novos por jogo'), on: capCfg.organizeOnStartup !== false }
      ];
    }
    if (catId === 'updates') {
      return [
        { section: t('Atualizações do Orbitals Game'), id: 'checkUpdateNow', type: 'action', title: t('Procurar atualizações'), sub: ver ? t('Você está na v{v}', { v: ver }) : t('Procura uma versão nova no canal oficial'), btn: t('Procurar') },
        { id: 'checkOnStartup', type: 'toggle', title: t('Verificar atualizações ao abrir o Orbitals'), sub: t('Avisa quando sair uma versão nova'), on: updCfg.checkOnStartup !== false },
        { id: 'nightling', type: 'toggle', title: t('Participar das versões Nightling'), sub: /-nightling/i.test(ver) ? t('Você está em uma versão Nightling.') : t('Receba melhorias antes, com mais risco de falhas'), on: updCfg.nightling === true },
        shortcutsRow(snap.shortcuts),
        { section: t('Downloads da Steam'), id: 'steamDlRefresh', cfg: 'steam.downloads.refresh', type: 'action', title: t('Atualizar jogos da Steam'), sub: t('Confere atualizações e downloads pendentes'), btn: t('Atualizar') },
        { id: 'steamDlOpen', cfg: 'steam.downloads.open', type: 'link', title: t('Abrir Downloads da Steam'), sub: t('Fila de downloads e atualizações') }
      ];
    }
    if (catId === 'changelog') {
      const cl = snap.changelog;
      const all = (cl && cl.entries) || [];
      const list = all.slice(0, snap.changelogLimit || 10);
      return [
        { section: t('Registro de alterações'), id: 'checkUpdateNow', type: 'action', title: t('Procurar atualizações'), sub: ver ? t('Você está na v{v}', { v: ver }) : '', btn: t('Procurar') },
        ...(list.length ? list.map((e, i) => ({ section: i ? '' : t('Versões'), id: 'rel:' + e.version, type: 'link', title: `Orbitals Game v${e.version}`, val: [e.version === ver ? t('Instalado') : i ? '' : t('Última versão'), dia(e.date)].filter(Boolean).join(' · ') }))
          : [{ section: t('Versões'), id: 'relVazio', type: 'note', title: cl ? t('Nenhuma versão no registro') : t('Carregando histórico de versões…') }]),
        ...(all.length > list.length ? [{ id: 'relMais', type: 'action', title: t('Versões anteriores'), btn: t('Mostrar mais') }] : [])
      ];
    }
    if (catId === 'about') {
      return [
        { section: t('Sobre o Orbitals Game'), id: 'checkUpdateNow', type: 'action', title: ver ? `Orbitals Game v${ver}` : 'Orbitals Game', sub: t('Central unificada para jogos de PC, emuladores, conquistas, capturas e saves.'), btn: t('Verificar atualização') }
      ];
    }
    return [];
  }

  // env: { ui, snap, nat, spec, optLabel }. As linhas nativas levam `page`: a ação delas roda em console-settings-native.js.
  function rows(catId, env) {
    const native = page => (env.nat ? env.nat.rows(page).map(r => ({ ...r, page })) : []);
    return buildRows(catId, { ui: env.ui, snap: env.snap, native }).map(r => {
      if (r.type !== 'select' || r.val !== undefined) return r;
      const s = env.spec(r.id);
      return s ? { ...r, val: env.optLabel(s.opts, s.cur, s.def), key: s.cur } : r;
    });
  }

  const mod = { SECTIONS, ALIAS, indexOf, meta, rows };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.FORK_CONSOLE_SETTINGS_ROWS = mod;
})(typeof window !== 'undefined' ? window : globalThis);
