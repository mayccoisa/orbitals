'use strict';
// [FORK] Seções nativas das Configurações do Desktop (rascunho-2, telas 3 a 5): Biblioteca, Conquistas,
// Perfis e conta, Aparência e som, Controle e Saves e capturas. Regra: só campo que o app já grava,
// pelas mesmas APIs do Console (console-settings.js, console-ach-notify.js) e do painel antigo
// (settings.js: cfg.systems, cfg.steam, cfg.pc, cfg.ra via saveConfig; testApi; raEmulators).
// Carregado sob demanda pelo desktop-settings.js, nunca pelo index.html.

window.FORK_DESKTOP_SETTINGS_NATIVE = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const bs = () => window.boxshelf || null;
  const api = () => (bs() && bs().fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;
  const getCfg = () => (bridge() && bridge().getConfig && bridge().getConfig()) || {};

  const PAD_BUTTONS = [['auto', 'Do meu controle'], ['xbox', 'Xbox (A B X Y)'], ['ps', 'PlayStation (formas)'], ['nintendo', 'Nintendo (B A Y X)']];
  const PAD_CONFIRM = [['auto', 'Do meu controle'], ['a', 'Botão de baixo'], ['b', 'Botão da direita']];
  const PAD_SCROLL = [['relaxed', 'Tranquila'], ['normal', 'Normal'], ['fast', 'Rápida']];
  const TOAST_STYLE = [['card', 'Cartão'], ['xbox', 'Xbox'], ['glass', 'Vidro'], ['compact', 'Compacto']];
  const TOAST_POS = [['bottom-right', 'Inferior direita'], ['bottom-center', 'Inferior central'], ['bottom-left', 'Inferior esquerda'], ['top-left', 'Superior esquerda'], ['top-center', 'Superior central'], ['top-right', 'Superior direita']];
  const PC_STORES = [['epic', 'Epic Games'], ['gog', 'GOG Galaxy'], ['xbox', 'Xbox (Microsoft Store)'], ['ubisoft', 'Ubisoft Connect'], ['ea', 'EA app']];
  const RA_STATE = { ok: 'Conectado', 'signed-out': 'Sem login', off: 'Conquistas desligadas', 'other-user': 'Outra conta', unknown: 'Não verificado' };

  let snap = {};
  let busy = {};
  const shownExtra = new Set(); // consoles escolhidos em Adicionar console nesta sessão, ainda sem pasta

  // ---------- leitura ----------
  async function load() {
    const f = api();
    const safe = p => Promise.resolve(p).catch(() => null);
    if (!f) { snap = { loaded: true }; return; }
    const [ach, guide, prof, recomp, caps, raEmu, info] = await Promise.all([
      f.achievementsList ? safe(f.achievementsList({ page: 0 })) : null,
      f.guideGetConfig ? safe(f.guideGetConfig()) : null,
      f.profilesList ? safe(f.profilesList()) : null,
      f.recompState ? safe(f.recompState()) : null,
      f.capturesGetConfig ? safe(f.capturesGetConfig()) : null,
      bs() && bs().raEmulators ? safe(bs().raEmulators()) : null,
      bs() && bs().getConfig ? safe(bs().getConfig()) : null
    ]);
    const consoles = new Map(((info && Array.isArray(info.consoles)) ? info.consoles : []).filter(c => c && c.id).map(c => [c.id, c]));
    snap = { loaded: true, achSettings: (ach && ach.settings) || {}, guide: guide || {}, profiles: prof, recomp, caps: caps || {}, raEmu: Array.isArray(raEmu) ? raEmu : null, consoles };
  }

  function saveCfg() {
    const cfg = getCfg();
    if (!bs() || !bs().saveConfig || !cfg) return Promise.resolve();
    return bs().saveConfig(cfg).catch(e => console.warn('[fork:desktop-settings] saveConfig:', e && e.message));
  }
  function saveUiPatch(patch) { const cfg = getCfg(); if (!cfg.ui) return Promise.resolve(); Object.assign(cfg.ui, patch); return saveCfg(); }

  // ---------- peças ----------
  const sw = (id, on, label) => `<button type="button" class="fkds-switch" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-dn-sw="${esc(id)}"></button>`;
  const sel = (id, opts, cur, label) => `<select class="fkds-select" data-dn-sel="${esc(id)}" aria-label="${esc(label)}">${opts.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const row = (title, sub, acts) => `<div class="fkds-row"><div class="fkds-row-main"><div class="fkds-row-title">${title}</div>${sub ? `<div class="fkds-row-sub">${sub}</div>` : ''}</div><div class="fkds-row-acts">${acts || ''}</div></div>`;
  const sec = (h, desc, body, head = '') => `<div class="fkds-sec"><div class="fkds-sec-head"><div><h2>${h}</h2>${desc ? `<p class="fkds-sec-desc">${desc}</p>` : ''}</div>${head}</div>${body}</div>`;
  const card = rows => `<div class="fkds-card">${rows}</div>`;
  const btn = (act, label, extra = '') => `<button type="button" class="fkds-btn${extra}" data-dn-act="${esc(act)}">${label}</button>`;
  const base = p => String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
  const pill = (txt, cls = 'muted') => `<span class="fkds-pill ${cls}">${esc(txt)}</span>`;

  function systemsList() {
    const cfg = getCfg();
    const systems = cfg.systems || {};
    const shelves = (bridge() && bridge().getShelves && bridge().getShelves()) || [];
    const byId = new Map(shelves.filter(s => s && s.id).map(s => [s.id, s]));
    const defs = snap.consoles || new Map();
    return Object.keys(systems).filter(id => systems[id] && systems[id].enabled !== false).map(id => {
      const sh = byId.get(id);
      const def = defs.get(id) || {};
      const games = sh ? (sh.games || sh.items || []).filter(g => g && g.kind !== 'app').length : 0;
      const c = systems[id];
      const shown = games > 0 || (c.romDirs || []).length > 0 || !!c.emulator || shownExtra.has(id);
      return { id, name: def.name || (sh && (sh.name || sh.title)) || id.toUpperCase(), emuName: def.emulatorName || '', games, c, shown };
    }).sort((a, b) => (b.games - a.games) || a.name.localeCompare(b.name, 'pt-BR'));
  }

  // Jogos não instalados (IMPORTAR-LOJAS-PLAN D15): uma linha por biblioteca com loja de conta ligada, mesmo valor
  // do controle de dentro da biblioteca (env.lojas é o ctx do manager). Sem loja com conta, uma linha explica.
  function niSection(env) {
    const LR = window.FORK_LOJAS_RULES;
    const sd = (env.steamDl && env.steamDl.config) || {};
    const libs = LR ? LR.settingsRows(env.lojas, LR.accountStores(sd)) : [];
    const swNi = (l, label) => sw('ni:' + l.id, l.on, label).replace('<button ', '<button data-cfg="lojas.notInstalled" ');
    return sec('Jogos não instalados', 'Jogos que você tem na loja e não instalou neste PC.', card(libs.length
      ? libs.map(l => row(esc(l.name), esc(l.sub), `<span class="fkds-row-sub">Mostrar não instalados</span>${swNi(l, `Mostrar não instalados em ${l.name}`)}`)).join('')
      : row('Nenhuma loja com conta ainda', 'Aparece aqui quando você liga a conta da Steam em Conquistas.', '')));
  }

  // ---------- Biblioteca ----------
  function renderLibrary(env) {
    const cfg = getCfg();
    const ui = cfg.ui || {};
    const steam = cfg.steam || {};
    const pc = cfg.pc || {};
    const loc = env.local || {};
    const pastas = Array.isArray(loc.pastas) ? loc.pastas : [];
    const rc = snap.recomp || {};
    const launcher = rc.launcher || {};
    const all = systemsList();
    const list = all.filter(x => x.shown);
    const rest = all.filter(x => !x.shown).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const table = `
      <div class="fkdn-table" role="table" aria-label="Consoles e emuladores">
        <div class="fkdn-tr fkdn-th" role="row"><span role="columnheader">Console</span><span role="columnheader">Emulador</span><span role="columnheader">Pasta de jogos</span><span role="columnheader"><span class="fkdn-sr">Ações</span></span></div>
        ${list.length ? list.map(s => {
          const dir = (s.c.romDirs || [])[0] || '';
          const more = (s.c.romDirs || []).length > 1 ? ` <span class="fkdn-more">+${s.c.romDirs.length - 1}</span>` : '';
          const emu = s.c.emulator || '';
          return `<div class="fkdn-tr" role="row">
            <span role="cell" class="fkdn-sys"><b>${esc(s.name)}</b><small>${s.games} ${s.games === 1 ? 'jogo' : 'jogos'}</small></span>
            <span role="cell" class="fkdn-emu"><button type="button" class="fkdn-emu-btn" data-dn-emu="${esc(s.id)}" aria-label="Trocar o emulador de ${esc(s.name)}"><b>${esc(emu ? base(emu) : (s.emuName || 'Emulador'))}</b><small title="${esc(emu)}">${esc(emu || 'Encontrado sozinho')}</small></button></span>
            <span role="cell" class="fkdn-path">${dir ? `<span title="${esc(dir)}">${esc(dir)}</span>${more}` : `<button type="button" class="fkdn-warn" data-dn-rom="${esc(s.id)}">Escolher pasta</button>`}</span>
            <span role="cell" class="fkdn-acts"><button type="button" class="fkds-btn" data-dn-rom="${esc(s.id)}" aria-label="Alterar a pasta de jogos de ${esc(s.name)}">Alterar pasta</button></span>
          </div>`;
        }).join('') : '<div class="fkdn-tr fkdn-empty" role="row"><span role="cell">Nenhum console ativo ainda. Use Adicionar console para escolher os sistemas que você joga.</span></div>'}
      </div>`;

    return sec('Consoles e emuladores', 'Qual programa abre cada console e onde ficam os jogos dele.',
      card(table + (rest.length ? `<div class="fkds-dashed-row"><select class="fkds-select" data-dn-addsys aria-label="Adicionar console"><option value="">+ Adicionar console</option>${rest.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div>` : '')))
      + sec('Lojas de PC', 'Jogos instalados pelas lojas entram sozinhos na Biblioteca.', card(
        row('Steam', steam.path ? esc(steam.path) : 'Pasta encontrada automaticamente', `${btn('steamPath', 'Alterar pasta')}${sw('steam.enabled', steam.enabled !== false, 'Steam')}`)
        + row('Esconder ferramentas da Steam', 'Some com Proton, redistribuíveis e servidores dedicados.', sw('steam.hideTools', steam.hideTools !== false, 'Esconder ferramentas da Steam'))
        + PC_STORES.map(([k, n]) => row(esc(n), '', sw('pc.' + k, pc[k] !== false, n))).join('')))
      + niSection(env)
      + sec('Jogos locais', 'Pastas de jogos de PC fora das lojas. Jogo novo copiado nelas aparece sozinho.', card(
        (pastas.length ? pastas.map(p => row(esc(p), 'Monitorada', `<button type="button" class="fkds-btn danger" data-dn-rmlocal="${esc(p)}">Remover</button>`)).join('')
          : row('Nenhuma pasta monitorada ainda', 'Adicione a pasta onde ficam seus jogos de PC.', ''))
        + row('Marcar a letra do HD nos jogos', 'Selo da unidade (HD D:, HD F:) para filtrar por disco.', sw('local.tagDrive', !!loc.tagDriveAsFeature, 'Marcar a letra do HD nos jogos'))
        + `<div class="fkds-dashed-row">${btn('addLocal', '+ Adicionar pasta', ' fkds-dashed-btn')}${btn('scanLocal', busy.scanLocal ? 'Procurando…' : 'Procurar agora')}${btn('addExe', 'Adicionar .exe')}</div>`),
        btn('openLocalModal', 'Gerenciar jogos locais'))
      + sec('Recompilações', 'Jogos recompilados para PC e as pastas que o Orbitals acompanha.', card(
        row('RecompLauncher', launcher.found ? `${Number(launcher.games) || 0} jogos${launcher.libraryDir ? ` em ${esc(launcher.libraryDir)}` : ''}` : 'Não encontrado neste PC', launcher.found ? btn('recompOpen', 'Abrir') : btn('recompPick', 'Localizar'))
        + (rc.dirs || []).map(d => row(esc(d), 'Pasta monitorada', `<button type="button" class="fkds-btn danger" data-dn-rmrecomp="${esc(d)}">Remover</button>`)).join('')
        + `<div class="fkds-dashed-row">${btn('recompAdd', '+ Adicionar pasta', ' fkds-dashed-btn')}</div>`))
      + sec('Na biblioteca', '', card(
        row('Capas 3D', 'Caixinhas em 3D ao navegar pela Biblioteca.', sw('ui.lib3d', ui.lib3d !== false, 'Capas 3D'))
        + row('Aba Repacks', 'Mostra a aba de repacks na Biblioteca.', sw('ui.repackTab', ui.repackTab !== false, 'Aba Repacks'))));
  }

  // ---------- Conquistas ----------
  function raEmuRows() {
    const l = snap.raEmu;
    if (!l) return row('Login nos emuladores', busy.raEmu ? 'Verificando…' : 'Ainda não verificado', btn('raEmu', 'Verificar de novo'));
    const groups = new Map();
    l.filter(x => x && !['unsupported', 'no-emulator', 'no-ra'].includes(x.state)).forEach(x => {
      const k = x.emulator || x.emu || x.name || x.system;
      if (!groups.has(k)) groups.set(k, x);
    });
    if (!groups.size) return row('Login nos emuladores', 'Nenhum emulador com conquistas configurado.', btn('raEmu', busy.raEmu ? 'Verificando…' : 'Verificar de novo'));
    return [...groups.entries()].map(([k, x]) => row(esc(base(k) || k), esc(x.user ? `Conta ${x.user}` : (x.detail || '')),
      pill(RA_STATE[x.state] || 'Não verificado', x.state === 'ok' ? 'latest' : 'warn'))).join('')
      + `<div class="fkds-dashed-row">${btn('raEmu', busy.raEmu ? 'Verificando…' : 'Verificar de novo')}</div>`;
  }

  function renderAchievements(env) {
    const cfg = getCfg();
    const ra = cfg.ra || {};
    const sd = (env.steamDl && env.steamDl.config) || {};
    const s = snap.achSettings || {};
    const on = k => s[k] !== false;
    const raStatus = busy.raMsg || (ra.user && ra.key ? 'Conta salva' : 'Sem conta');
    return sec('RetroAchievements', 'Progresso dos jogos de console nos detalhes de cada jogo.', card(
      row('Mostrar conquistas', esc(raStatus), sw('ra.enabled', ra.enabled !== false, 'Mostrar conquistas do RetroAchievements'))
      + row('Usuário', '', `<input class="fkds-input" data-dn-in="ra.user" value="${esc(ra.user || '')}" placeholder="Seu usuário" aria-label="Usuário do RetroAchievements">`)
      + row('Chave da Web API', 'Em retroachievements.org, Configurações, Chaves. Fica criptografada.', `<input class="fkds-input" type="password" data-dn-in="ra.key" value="" placeholder="${ra.key ? '••••••••  salva' : 'Cole a chave'}" aria-label="Chave da Web API do RetroAchievements">`)
      + `<div class="fkds-dashed-row">${btn('raSave', 'Salvar conta')}${btn('raTest', busy.raTest ? 'Testando…' : 'Testar conexão')}</div>`))
      + sec('Steam', 'Conquistas e lista de jogos da sua conta Steam.', card(
        row('SteamID64', sd.accountName ? `Conta ${esc(sd.accountName)}` : 'Preenchido sozinho quando a Steam é encontrada', `<input class="fkds-input" data-dn-in="steam.id" value="${esc(sd.steamId || '')}" placeholder="76561198000000000" aria-label="SteamID64">`)
        + row('Chave da Web API', sd.hasApiKey ? 'Salva e criptografada' : 'Opcional, lista também os jogos não instalados', `<input class="fkds-input" type="password" data-dn-in="steam.key" value="" placeholder="${sd.hasApiKey ? '••••••••  salva' : 'Cole a chave'}" aria-label="Chave da Web API da Steam">`)
        + `<div class="fkds-dashed-row">${btn('steamSave', 'Salvar conta')}${btn('steamTest', busy.steamTest ? 'Testando…' : 'Testar conexão')}${btn('achImport', busy.achImport ? 'Importando…' : 'Importar histórico')}</div>`))
      + sec('Login nos emuladores', 'O aviso dentro do jogo depende do login no próprio emulador.', card(raEmuRows()))
      + sec('Avisos de conquista', '', card(
        row('Avisar ao desbloquear', 'Aparece por cima do jogo.', sw('ach.toastEnabled', on('toastEnabled'), 'Avisar ao desbloquear'))
        + row('Estilo', '', sel('ach.toastStyle', TOAST_STYLE, s.toastStyle || 'card', 'Estilo do aviso'))
        + row('Posição', '', sel('ach.toastPosition', TOAST_POS, s.toastPosition || 'bottom-right', 'Posição do aviso'))
        + row('Tocar som', 'Um som diferente para cada troféu.', `${btn('achPreview', 'Prévia')}${sw('ach.toastSound', on('toastSound'), 'Tocar som')}`)
        + row('Salvar print', 'Vai para Capturas, junto dos prints do jogo.', sw('ach.screenshotOnAchievement', on('screenshotOnAchievement'), 'Salvar print ao desbloquear'))
        + `<div class="fkds-dashed-row">${btn('achMore', 'Mais opções do aviso')}</div>`))
      + sec('Avisos de amigos', 'Amigos da Steam, por cima do jogo.', card(
        row('Quando um amigo fica online', '', sw('ach.friendsOnline', on('friendsOnline'), 'Quando um amigo fica online'))
        + row('Quando um amigo começa a jogar', '', sw('ach.friendsPlaying', on('friendsPlaying'), 'Quando um amigo começa a jogar'))
        + row('Avisar só de favoritos', 'Os favoritos se marcam em Mais opções do aviso.', sw('ach.friendsFavoritesOnly', on('friendsFavoritesOnly'), 'Avisar só de favoritos'))));
  }

  // ---------- Perfis e conta ----------
  function renderProfiles(env) {
    const dc = env.discord || {};
    const hub = env.hubSync || {};
    const accs = (snap.profiles && snap.profiles.accounts) || [];
    const active = accs.find(a => a.id === (snap.profiles && snap.profiles.activeId)) || accs[0];
    return sec('Perfis', 'Quem está jogando neste aparelho.', card(
      row('Perfis neste aparelho', active ? `Jogando agora: ${esc(active.name || '')}` : '', `${accs.length ? pill(`${accs.length} ${accs.length === 1 ? 'perfil' : 'perfis'}`) : ''}${btn('profiles', 'Trocar perfil')}`)))
      + sec('Conta e nuvem', 'Sessões, saves e progresso sincronizados entre aparelhos.', card(
        row(`Nuvem e sincronização ${hub.connected ? pill('Conectado', 'latest') : ''}`, 'Conta, aparelho vinculado, servidor e cofre WebDAV.', btn('openCloud', 'Configurar nuvem'))
        + row('Sincronizar agora', 'Envia suas sessões e baixa as dos outros aparelhos.', btn('cloudSync', busy.cloudSync ? 'Sincronizando…' : 'Sincronizar'))))
      + sec('Integrações', '', card(
        row('Mostrar o jogo no Discord', 'Seu perfil exibe o que você está jogando.', sw('discord', !!(dc.enabled || dc.connected), 'Mostrar o jogo no Discord'))
        + row('YouTube Music e Spotify', 'Música enquanto navega.', btn('openMusic', 'Abrir Música'))));
  }

  // ---------- Aparência e som ----------
  function renderAppearance() {
    const ui = getCfg().ui || {};
    return sec('Aparência', '', card(
      row(`Modo atual ${pill('Desktop', 'installed')}`, 'A interface para mouse e teclado.', btn('enterConsole', 'Ir para o Modo Console'))
      + row('Prateleira 3D', 'Seus jogos numa estante física em 3D.', btn('openShelf3d', 'Abrir Prateleira 3D'))))
      + sec('Som', '', card(
        row('Efeitos sonoros', 'Sons ao navegar, abrir telas e confirmar.', sw('ui.sound', ui.sound !== false, 'Efeitos sonoros'))));
  }

  // ---------- Controle ----------
  function renderPad(env) {
    const ui = getCfg().ui || {};
    const g = snap.guide || {};
    const cb = (env.consoleBoot && env.consoleBoot.config) || {};
    return sec('Botões', 'Vale para o Modo Console e para os atalhos do controle no Desktop.', card(
      row('Desenho dos botões', 'Os botões que aparecem nas dicas da tela.', sel('ui.buttons', PAD_BUTTONS, ui.buttons || 'auto', 'Desenho dos botões'))
      + row('Botão de confirmar', 'Qual botão seleciona.', sel('ui.confirmButton', PAD_CONFIRM, ui.confirmButton || 'auto', 'Botão de confirmar'))
      + row('Velocidade de rolagem', 'Ao segurar o analógico ou o direcional.', sel('ui.scrollSpeed', PAD_SCROLL, ui.scrollSpeed || 'normal', 'Velocidade de rolagem'))
      + row('Vibração do controle', 'Pulsos curtos ao abrir jogo, favoritar e trocar de prateleira.', sw('ui.rumble', ui.rumble !== false, 'Vibração do controle'))))
      + sec('Durante o jogo', '', card(
        row('Abrir o Guia segurando R3', 'Bom para portáteis.', sw('guide.holdR3ToOpen', g.holdR3ToOpen !== false, 'Abrir o Guia segurando R3'))
        + row('Menu do Guia no jogo', 'Pausar, salvar, carregar, capturar a tela ou sair.', sw('ui.homeMenu', ui.homeMenu !== false, 'Menu do Guia no jogo'))
        + row('Combo para fechar o jogo', 'Segure os botões do combo por um segundo para voltar.', sw('ui.quitCombo', ui.quitCombo !== false, 'Combo para fechar o jogo'))
        + row('Game Boost ao jogar', 'Energia em alto desempenho enquanto o jogo está aberto.', sw('boost', cb.gameBoostEnabled !== false, 'Game Boost ao jogar'))))
      + sec('Emuladores', '', card(
        row('Ajuste automático dos emuladores', 'O Orbitals configura controle, tela cheia e gráficos de cada emulador ao abrir o jogo.', sw('emuSetup.auto', (getCfg().emuSetup || {}).auto !== false, 'Ajuste automático dos emuladores'))));
  }

  // ---------- Saves e capturas ----------
  function renderSaves() {
    const c = snap.caps || {};
    return sec('Saves', '', card(
      row('Memory Card', 'Blocos de saves, versões e backup automático.', btn('openMemcard', 'Abrir Memory Card'))))
      + sec('Capturas', '', card(
        row('Pasta das capturas', c.destinationFolder ? esc(c.destinationFolder) : 'Ainda não escolhida', btn('capDest', 'Alterar'))
        + row('Organizar capturas ao abrir', 'Agrupa prints e vídeos novos por jogo.', sw('caps.organizeOnStartup', c.organizeOnStartup !== false, 'Organizar capturas ao abrir'))));
  }

  const RENDER = { library: renderLibrary, achievements: renderAchievements, profiles: renderProfiles, appearance: renderAppearance, pad: renderPad, saves: renderSaves };

  // ---------- gravação ----------
  async function pickPath(kind, title) {
    if (!bs() || !bs().pick) return '';
    const r = await bs().pick({ kind, title }).catch(() => null);
    return typeof r === 'string' ? r : (r && (r.path || (Array.isArray(r.paths) && r.paths[0]))) || '';
  }
  const rescan = () => { if (bs() && bs().scan) bs().scan().catch(() => {}); };
  const val = (host, k) => ((host.querySelector(`[data-dn-in="${k}"]`) || {}).value || '').trim();

  async function onSwitch(id, next, env) {
    const f = api() || {};
    const cfg = getCfg();
    if (id.startsWith('ni:')) {
      if (!env.lojas || !env.lojas.setShowNotInstalled) return '';
      env.lojas.setShowNotInstalled(id.slice(3), next);
      return next ? 'Jogos não instalados à mostra.' : 'Jogos não instalados escondidos.';
    }
    const [ns, key] = id.split('.');
    if (ns === 'ui') { await saveUiPatch({ [key]: next }); return 'Preferência salva.'; }
    if (ns === 'steam' || ns === 'pc' || ns === 'emuSetup' || (ns === 'ra' && key === 'enabled')) {
      cfg[ns] = cfg[ns] || {}; cfg[ns][key] = next; await saveCfg();
      if (ns !== 'emuSetup' && ns !== 'ra') rescan();
      return 'Preferência salva.';
    }
    if (ns === 'ach' && f.achievementsSaveSettings) {
      await f.achievementsSaveSettings({ [key]: next });
      snap.achSettings = Object.assign({}, snap.achSettings, { [key]: next });
      return 'Aviso de conquista salvo.';
    }
    if (ns === 'guide' && f.guideSetConfig) { const r = await f.guideSetConfig({ holdR3ToOpen: next }); if (r && r.config) snap.guide = r.config; return 'Preferência salva.'; }
    if (id === 'boost' && f.consoleBootSaveConfig) { const r = await f.consoleBootSaveConfig({ gameBoostEnabled: next }); if (r) env.set('consoleBoot', r); return 'Preferência salva.'; }
    if (id === 'discord' && f.discordSetConfig) { const r = await f.discordSetConfig({ enabled: next }); if (r) env.set('discord', Object.assign({}, env.discord, r)); return next ? 'Discord ligado.' : 'Discord desligado.'; }
    if (ns === 'local' && f.localSetConfig) { const r = await f.localSetConfig({ tagDriveAsFeature: next }); if (r && r.state) env.set('local', r.state); return 'Preferência salva.'; }
    if (ns === 'caps' && f.capturesSaveConfig) { const r = await f.capturesSaveConfig({ organizeOnStartup: next }); snap.caps = (r && r.config) || Object.assign({}, snap.caps, { organizeOnStartup: next }); return 'Preferência salva.'; }
    return '';
  }

  async function onSelect(id, v) {
    const [ns, key] = id.split('.');
    if (ns === 'ui') { await saveUiPatch({ [key]: v }); return 'Preferência salva.'; }
    if (ns === 'ach' && api() && api().achievementsSaveSettings) {
      await api().achievementsSaveSettings({ [key]: v });
      snap.achSettings = Object.assign({}, snap.achSettings, { [key]: v });
      return 'Aviso de conquista salvo.';
    }
    return '';
  }

  async function onAction(act, host, env, rerender) {
    const f = api() || {};
    const cfg = getCfg();
    const step = async (k, fn) => { busy[k] = true; rerender(); try { return await fn(); } finally { busy[k] = false; } };
    switch (act) {
      case 'steamPath': { const p = await pickPath('folder', 'Escolha a pasta da Steam'); if (!p) return ''; cfg.steam = cfg.steam || {}; cfg.steam.path = p; await saveCfg(); rescan(); return 'Pasta da Steam salva.'; }
      case 'addLocal': { if (!f.localAddFolder) return ''; const r = await f.localAddFolder(); if (r && r.state) env.set('local', r.state); return r && r.canceled ? '' : 'Pasta adicionada.'; }
      case 'scanLocal': { if (!f.localScan) return ''; await step('scanLocal', () => f.localScan()); if (f.localState) env.set('local', await f.localState()); return 'Procura concluída.'; }
      case 'addExe': { if (!f.localPickAndAddExe) return ''; const r = await f.localPickAndAddExe(); if (r && r.state) env.set('local', r.state); return r && r.canceled ? '' : 'Jogo adicionado.'; }
      case 'openLocalModal': env.openTool('local'); return '';
      case 'recompOpen': if (f.recompOpenLauncher) await f.recompOpenLauncher(); return '';
      case 'recompPick': if (f.recompPickLauncher) await f.recompPickLauncher(); snap.recomp = f.recompState ? await f.recompState() : snap.recomp; return '';
      case 'recompAdd': { if (!f.recompAddDir) return ''; const r = await f.recompAddDir(); if (r && r.dirs) snap.recomp = Object.assign({}, snap.recomp, { dirs: r.dirs }); return r && r.canceled ? '' : 'Pasta adicionada.'; }
      case 'raSave': case 'raTest': {
        cfg.ra = cfg.ra || { user: '', key: '', enabled: true };
        cfg.ra.user = val(host, 'ra.user');
        const k = val(host, 'ra.key'); if (k) cfg.ra.key = k;
        await saveCfg();
        if (act === 'raSave') return 'Conta do RetroAchievements salva.';
        if (!bs() || !bs().testApi) return 'O teste não está disponível aqui.';
        const r = await step('raTest', () => bs().testApi('ra').catch(e => ({ state: 'fail', msg: e && e.message })));
        busy.raMsg = r && r.state === 'ok' ? 'Conectado' : r && r.state === 'none' ? 'Preencha usuário e chave primeiro' : `Não conectou${r && r.msg ? `: ${r.msg}` : ''}`;
        return busy.raMsg;
      }
      case 'steamSave': case 'steamTest': {
        if (!f.steamDownloadsSetConfig) return '';
        const patch = { steamId: val(host, 'steam.id') };
        const k = val(host, 'steam.key'); if (k) patch.apiKey = k;
        // O estado sem force devolve o retrato antigo; a resposta do setConfig já traz a conta gravada.
        const saved = await f.steamDownloadsSetConfig(patch);
        const st = f.steamDownloadsState ? await f.steamDownloadsState({ force: true }).catch(() => null) : null;
        env.set('steamDl', saved && typeof saved === 'object' ? Object.assign({}, st, { config: saved }) : st);
        if (act === 'steamSave') return 'Conta da Steam salva.';
        if (!f.steamDownloadsRefreshOwned) return '';
        const r = await step('steamTest', () => f.steamDownloadsRefreshOwned({ force: true }).catch(e => ({ error: e && e.message })));
        return r && r.error ? `Não conectou: ${r.error}` : 'Steam conectada.';
      }
      case 'achImport': {
        if (!f.achievementsImport) return '';
        const r = await step('achImport', () => f.achievementsImport({ pickFile: false }).catch(e => ({ error: e && e.message })));
        return r && r.error ? `Não deu para importar: ${r.error}` : 'Histórico importado.';
      }
      case 'raEmu': {
        if (!bs() || !bs().raEmulators) return '';
        const l = await step('raEmu', () => bs().raEmulators().catch(() => null));
        snap.raEmu = Array.isArray(l) ? l : snap.raEmu || [];
        return 'Login nos emuladores verificado.';
      }
      case 'achPreview': if (f.achievementsPreview) await f.achievementsPreview('gold', snap.achSettings || {}); return '';
      case 'achMore': env.openAchNotify(); return '';
      case 'profiles': if (window.FORK_ACCOUNTS && window.FORK_ACCOUNTS.openPicker) window.FORK_ACCOUNTS.openPicker(); return '';
      case 'openCloud': env.openTool('cloud'); return '';
      case 'cloudSync': {
        if (!f.hubSync) return '';
        const r = await step('cloudSync', () => f.hubSync({ full: false }).catch(e => ({ error: e && e.message })));
        return r && r.ok ? 'Sincronizado.' : 'Não deu para sincronizar. Confira a conexão e tente de novo.';
      }
      case 'openMusic': if (window.FORK_MUSIC_HUB && window.FORK_MUSIC_HUB.openPage) window.FORK_MUSIC_HUB.openPage(); return '';
      case 'enterConsole': if (window.FORK_HUB && window.FORK_HUB.setTheme) window.FORK_HUB.setTheme('console'); return '';
      case 'openShelf3d': if (window.FORK_HUB && window.FORK_HUB.setLayout) window.FORK_HUB.setLayout('shelf3d'); return '';
      case 'openMemcard': env.openTool('memcard'); return '';
      case 'capDest': {
        if (!f.capturesPickFolder || !f.capturesSaveConfig) return '';
        const p = await f.capturesPickFolder('Escolher a pasta das capturas');
        const dir = typeof p === 'string' ? p : p && (p.path || p.folder);
        if (!dir) return '';
        const r = await f.capturesSaveConfig({ destinationFolder: dir });
        snap.caps = (r && r.config) || Object.assign({}, snap.caps, { destinationFolder: dir });
        return 'Pasta das capturas salva.';
      }
      default: return '';
    }
  }

  async function onRom(id) {
    const cfg = getCfg();
    const c = cfg.systems && cfg.systems[id];
    if (!c) return '';
    const p = await pickPath('folder', 'Escolha a pasta de jogos deste console');
    if (!p) return '';
    c.romDirs = Array.isArray(c.romDirs) ? c.romDirs : [];
    if (c.romDirs.length) c.romDirs[0] = p; else c.romDirs.push(p);
    await saveCfg(); rescan();
    return 'Pasta de jogos salva. Buscando os jogos.';
  }

  async function onEmu(id) {
    const cfg = getCfg();
    const c = cfg.systems && cfg.systems[id];
    if (!c) return '';
    const p = await pickPath('file', 'Escolha o programa do emulador');
    if (!p) return '';
    c.emulator = p;
    // Emulador primeiro, jogos depois: sem pasta de jogos, já pede a pasta para puxar os jogos.
    let dir = '';
    if (!(c.romDirs || []).length) {
      dir = await pickPath('folder', 'Agora escolha a pasta de jogos deste console');
      if (dir) c.romDirs = [dir];
    }
    await saveCfg(); rescan();
    return dir ? 'Emulador e pasta de jogos salvos. Buscando os jogos.' : 'Emulador salvo.';
  }

  // env: { local, steamDl, discord, hubSync, consoleBoot, set(k,v), openTool(id), openAdvanced(page), openAchNotify() }
  function bind(host, env, done) {
    const run = async (el, fn) => {
      el.disabled = true;
      let msg = '';
      try { msg = await fn(); } catch (e) { msg = `Não deu certo: ${(e && e.message) || e}`; }
      done(msg);
    };
    const rerender = () => done(null);
    host.querySelectorAll('[data-dn-sw]').forEach(el => el.addEventListener('click', () => run(el, () => onSwitch(el.dataset.dnSw, el.getAttribute('aria-checked') !== 'true', env))));
    host.querySelectorAll('[data-dn-sel]').forEach(el => el.addEventListener('change', () => run(el, () => onSelect(el.dataset.dnSel, el.value))));
    host.querySelectorAll('[data-dn-act]').forEach(el => el.addEventListener('click', () => run(el, () => onAction(el.dataset.dnAct, host, env, rerender))));
    host.querySelectorAll('[data-dn-addsys]').forEach(el => el.addEventListener('change', () => {
      if (!el.value) return;
      shownExtra.add(el.value);
      done('Console adicionado. Escolha o emulador e, em seguida, a pasta de jogos.');
    }));
    host.querySelectorAll('[data-dn-rom]').forEach(el => el.addEventListener('click', () => run(el, () => onRom(el.dataset.dnRom))));
    host.querySelectorAll('[data-dn-emu]').forEach(el => el.addEventListener('click', () => run(el, () => onEmu(el.dataset.dnEmu))));
    host.querySelectorAll('[data-dn-rmlocal]').forEach(el => el.addEventListener('click', () => run(el, async () => {
      const f = api(); if (!f || !f.localRemoveFolder) return '';
      const r = await f.localRemoveFolder(el.dataset.dnRmlocal); if (r && r.state) env.set('local', r.state); return 'Pasta removida.';
    })));
    host.querySelectorAll('[data-dn-rmrecomp]').forEach(el => el.addEventListener('click', () => run(el, async () => {
      const f = api(); if (!f || !f.recompRemoveDir) return '';
      const r = await f.recompRemoveDir(el.dataset.dnRmrecomp); if (r && r.dirs) snap.recomp = Object.assign({}, snap.recomp, { dirs: r.dirs }); return 'Pasta removida.';
    })));
  }

  return { load, has: id => !!RENDER[id], render: (id, env) => (RENDER[id] ? RENDER[id](env) : ''), bind, _systemsList: systemsList, _onSwitch: onSwitch, _onSelect: onSelect, _onRom: onRom };
})();
