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

  // [FORK] idioma (util/i18n.js); sem o núcleo (testes no node), devolve o pt com os {param} preenchidos
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => p && p[x] != null ? p[x] : m);

  const PAD_BUTTONS = [['auto', t('Do meu controle')], ['xbox', 'Xbox (A B X Y)'], ['ps', 'PlayStation (✕ ○ □ △)'], ['nintendo', 'Nintendo Switch (B A Y X)']];
  const PAD_CONFIRM = [['auto', t('Do meu controle')], ['a', t('Botão de baixo')], ['b', t('Botão da direita')]];
  const PAD_SCROLL = [['relaxed', t('Tranquila')], ['normal', t('Normal')], ['fast', t('Rápida')]];
  const ALLY_MODES = [['controle', t('Controle (gamepad)')], ['desktop', t('Desktop (mouse)')], ['auto', t('Automático')]]; // [FORK] ALLY-MODO-CONTROLE fatia 3
  const TOAST_STYLE = [['card', t('Cartão')], ['xbox', 'Xbox'], ['glass', t('Vidro')], ['compact', t('Compacto')]];
  const TOAST_POS = [['bottom-right', t('Inferior direita')], ['bottom-center', t('Inferior central')], ['bottom-left', t('Inferior esquerda')], ['top-left', t('Superior esquerda')], ['top-center', t('Superior central')], ['top-right', t('Superior direita')]];
  const PC_STORES = [['epic', 'Epic Games'], ['gog', 'GOG Galaxy'], ['xbox', 'Xbox (Microsoft Store)'], ['ubisoft', 'Ubisoft Connect'], ['ea', 'EA app']];
  const RA_STATE = { ok: t('Conectado'), 'signed-out': t('Sem login'), off: t('Conquistas desligadas'), 'other-user': t('Outra conta'), unknown: t('Não verificado') };

  const EM = () => (typeof module !== 'undefined' && module.exports ? require('../util/emuladores.js') : window.FORK_EMULADORES);
  let snap = {};
  let busy = {};
  const shownExtra = new Set(); // consoles escolhidos em Adicionar console nesta sessão, ainda sem pasta

  // ---------- leitura ----------
  async function load() {
    const f = api();
    const safe = p => Promise.resolve(p).catch(() => null);
    if (!f) { snap = { loaded: true }; return; }
    const [ach, guide, prof, recomp, caps, raEmu, info, emuVal, ally, scan, contas] = await Promise.all([
      f.achievementsList ? safe(f.achievementsList({ page: 0 })) : null,
      f.guideGetConfig ? safe(f.guideGetConfig()) : null,
      f.profilesList ? safe(f.profilesList()) : null,
      f.recompState ? safe(f.recompState()) : null,
      f.capturesGetConfig ? safe(f.capturesGetConfig()) : null,
      bs() && bs().raEmulators ? safe(bs().raEmulators()) : null,
      bs() && bs().getConfig ? safe(bs().getConfig()) : null,
      f.emuValidate ? safe(f.emuValidate()) : null,
      f.allyGetState ? safe(f.allyGetState()) : null,
      f.libraryScanState ? safe(f.libraryScanState()) : null,
      f.lojasState ? safe(f.lojasState()) : null,
      window.FORK_HUB && window.FORK_HUB.loadLibraryScan ? safe(window.FORK_HUB.loadLibraryScan()) : null
    ]);
    const consoles = new Map(((info && Array.isArray(info.consoles)) ? info.consoles : []).filter(c => c && c.id).map(c => [c.id, c]));
    snap = { loaded: true, achSettings: (ach && ach.settings) || {}, guide: guide || {}, profiles: prof, recomp, caps: caps || {}, raEmu: Array.isArray(raEmu) ? raEmu : null, consoles, emuVal: emuVal || {}, ally, scan, contas };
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
    const libs = LR ? LR.settingsRows(env.lojas, LR.accountStores(sd, snap.contas)) : [];
    const swNi = (l, label) => sw('ni:' + l.id, l.on, label).replace('<button ', '<button data-cfg="lojas.notInstalled" ');
    return sec(t('Jogos não instalados'), t('Jogos que você tem na loja e não instalou neste PC.'), card(libs.length
      ? libs.map(l => row(esc(l.name), esc(l.sub), `<span class="fkds-row-sub">${t('Mostrar não instalados')}</span>${swNi(l, t('Mostrar não instalados em {loja}', { loja: l.name }))}`)).join('')
      : row(t('Nenhuma loja com conta ainda'), t('Aparece aqui quando você entra na conta de uma loja.'), '')));
  }

  // Contas das lojas (D7): Entrar, a conta conectada, Atualizar e Desconectar; textos em util/lojas-contas.js
  function contasSection() {
    const C = window.FORK_LOJAS_CONTAS;
    if (!C || !snap.contas) return '';
    return sec(t('Contas das lojas'), t('O login é na página da própria loja. O Orbitals não vê a sua senha.'), card(C.STORES.map(([id]) => {
      const v = C.view(snap.contas, id), on = busy['lc:' + id];
      const b = (act, label, cfg) => btn('lc:' + act + ':' + id, label).replace('<button ', `<button ${cfg} aria-label="${esc(label + ' · ' + v.name)}"${v.busy || on ? ' disabled' : ''} `);
      return row(esc(v.name), v.warn ? `<span class="fkds-warn">${esc(v.sub)}</span>` : esc(v.sub), b(v.act, on === 'entrar' ? t('Entrando…') : on === 'atualizar' ? t('Atualizando…') : v.btn, 'data-cfg="lojas.conta"') + (v.sair ? b('sair', t('Desconectar'), 'data-cfg="lojas.sair"') : ''));
    }).join('')));
  }

  // Varredura (VARREDURA-BIBLIOTECA D1, D4): frequência da conta ativa, varrer agora e o histórico
  function scanSection() {
    const M = window.FORK_LIBRARY_SCAN;
    if (!M || !snap.scan) return '';
    return sec(t('Escaneamento da biblioteca'), t('Procura jogos novos e os que sumiram em cada plataforma. Nunca começa com um jogo aberto.'), card(
      row(t('Escanear sozinho'), t('Vale para esta conta do Orbitals.'), `<span data-cfg="lojas.scanEvery">${sel('scan.every', M.EVERY(), snap.scan.every, t('Escanear sozinho'))}</span>`)
      + row(t('Histórico de escaneamentos'), t('O saldo de cada escaneamento'), btn('scanLog', t('Abrir')))),
    btn('scanNow', t('Escanear agora')));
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
    const up = window.FORK_RECOMP_SETROWS.view(rc, busy.recompUpdAll, t), recGames = window.FORK_RECOMP_SETROWS.games(rc, t);
    const all = systemsList();
    const list = all.filter(x => x.shown);
    const rest = all.filter(x => !x.shown).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const table = `
      <div class="fkdn-table" role="table" aria-label="${t('Consoles e emuladores')}">
        <div class="fkdn-tr fkdn-th" role="row"><span role="columnheader">${t('Console')}</span><span role="columnheader">${t('Emulador')}</span><span role="columnheader">${t('Pasta de jogos')}</span><span role="columnheader"><span class="fkdn-sr">${t('Ações')}</span></span></div>
        ${list.length ? list.map(s => {
          const dir = (s.c.romDirs || [])[0] || '';
          const more = (s.c.romDirs || []).length > 1 ? ` <span class="fkdn-more">+${s.c.romDirs.length - 1}</span>` : '';
          const emu = s.c.emulator || '';
          const val = (snap.emuVal && snap.emuVal[s.id]) || null;
          const emuTone = !val ? 'auto' : val.emuStatus === 'ok' ? 'ok' : val.emuStatus === 'missing' ? 'err' : val.emuStatus === 'warn' ? 'warn' : 'auto';
          const romTone = !val ? (dir ? 'auto' : 'warn') : val.romStatus === 'ok' ? 'ok' : val.romStatus === 'missing' ? 'err' : 'warn';
          const emuBadge = val ? `<span class="fk-val-pill is-${emuTone}"><i aria-hidden="true"></i>${esc(val.emuMsg)}</span>` : `<small title="${esc(emu)}">${esc(emu || t('Encontrado sozinho'))}</small>`;
          const romBadge = val ? `<span class="fk-val-pill is-${romTone}"><i aria-hidden="true"></i>${esc(val.romMsg)}</span>` : '';
          const verChip = (val && val.emuVersion) ? `<span class="fk-emu-ver-chip">${esc(val.emuVersion.startsWith('v') ? val.emuVersion : 'v' + val.emuVersion)}</span>` : '';
          const updBusy = !!busy['emuUpd:' + s.id];
          const updBtn = (val && val.canAutoUpdate) ? `<button type="button" class="fkds-btn" data-dn-emuupd="${esc(s.id)}|${esc(val.emuKind)}"${updBusy ? ' disabled' : ''} aria-label="${esc(t('Atualizar emulador de {console}', { console: s.name }))}">${updBusy ? t('Atualizando…') : t('Atualizar')}</button>` : '';
          const hkBtn = (val && val.emuKind) ? `<button type="button" class="fkds-btn" data-dn-emuhk="${esc(val.emuKind)}" aria-label="${esc(t('Atalhos do emulador de {console}', { console: s.name }))}">${t('Atalhos')}</button>` : '';
          return `<div class="fkdn-tr" role="row">
            <span role="cell" class="fkdn-sys"><span class="fk-emu-inline-row">${(window.FORK_EMU_HOTKEYS && window.FORK_EMU_HOTKEYS.renderEmblem) ? window.FORK_EMU_HOTKEYS.renderEmblem(s.id, s.name, 'sm') : ''}<span class="fk-emu-inline-txt"><b>${esc(s.name)}</b><small>${t({ one: '{n} jogo', other: '{n} jogos' }, { n: s.games })}</small></span></span></span>
            <span role="cell" class="fkdn-emu"><button type="button" class="fkdn-emu-btn" data-cfg="systems.emulators" data-dn-emu="${esc(s.id)}" aria-label="${esc(t('Emuladores de {console}', { console: s.name }))}"><span class="fk-emu-name-line">${EM().icone(emu)}<b>${esc(emu ? base(emu) : (s.emuName || t('Emulador')))}</b>${EM().mais(s)}${verChip}</span>${emuBadge}</button></span>
            <span role="cell" class="fkdn-path">${dir ? `<span class="fkdn-path-txt" title="${esc(dir)}">${esc(dir)}</span>${more}${romBadge}` : `<button type="button" class="fkdn-warn" data-dn-rom="${esc(s.id)}">${t('Escolher pasta')}</button>${romBadge}`}</span>
            <span role="cell" class="fkdn-acts">${updBtn}${hkBtn}<button type="button" class="fkds-btn" data-dn-rom="${esc(s.id)}" aria-label="${esc(t('Alterar a pasta de jogos de {console}', { console: s.name }))}">${t('Alterar pasta')}</button></span>
          </div>`;
        }).join('') : `<div class="fkdn-tr fkdn-empty" role="row"><span role="cell">${t('Nenhum console ativo ainda. Use Adicionar console para escolher os sistemas que você joga.')}</span></div>`}
      </div>`;

    return scanSection() + sec(t('Consoles e emuladores'), t('Qual programa abre cada console e onde ficam os jogos dele.'),
      card(table + (rest.length ? `<div class="fkds-dashed-row"><select class="fkds-select" data-dn-addsys aria-label="${t('Adicionar console')}"><option value="">+ ${t('Adicionar console')}</option>${rest.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div>` : '')))
      + sec(t('Lojas de PC'), t('Jogos instalados pelas lojas entram sozinhos na Biblioteca.'), card(
        row('Steam', steam.path ? esc(steam.path) : t('Pasta encontrada automaticamente'), `${btn('steamPath', t('Alterar pasta'))}${sw('steam.enabled', steam.enabled !== false, 'Steam')}`)
        + row(t('Esconder ferramentas da Steam'), t('Some com Proton, redistribuíveis e servidores dedicados.'), sw('steam.hideTools', steam.hideTools !== false, t('Esconder ferramentas da Steam')))
        + PC_STORES.map(([k, n]) => row(esc(n), '', sw('pc.' + k, pc[k] !== false, n))).join('')))
      + contasSection()
      + niSection(env)
      + window.FORK_FAN_GAMES.section(loc, { sec, card, row, btn })
      + sec(t('Jogos locais'), t('Pastas de jogos de PC fora das lojas. Jogo novo copiado nelas aparece sozinho.'), card(
        (pastas.length ? pastas.map(p => row(esc(p), t('Monitorada'), `<button type="button" class="fkds-btn danger" data-dn-rmlocal="${esc(p)}">${t('Remover')}</button>`)).join('')
          : row(t('Nenhuma pasta monitorada ainda'), t('Adicione a pasta onde ficam seus jogos de PC.'), ''))
        + row(t('Marcar a letra do HD nos jogos'), t('Selo da unidade (HD D:, HD F:) para filtrar por disco.'), sw('local.tagDrive', !!loc.tagDriveAsFeature, t('Marcar a letra do HD nos jogos')))
        + `<div class="fkds-dashed-row">${btn('addLocal', '+ ' + t('Adicionar pasta'), ' fkds-dashed-btn')}${btn('scanLocal', busy.scanLocal ? t('Procurando…') : t('Procurar agora'))}${btn('addExe', t('Adicionar .exe'))}</div>`),
        btn('openLocalModal', t('Gerenciar jogos locais')) + btn('openLibLogs', t('Logs da biblioteca')))
      + sec(t('Recompilações'), t('Jogos recompilados para PC e as pastas que o Orbitals acompanha.'), card(
        row('RecompLauncher', launcher.found ? (launcher.libraryDir ? t({ one: '{n} jogo em {pasta}', other: '{n} jogos em {pasta}' }, { n: Number(launcher.games) || 0, pasta: esc(launcher.libraryDir) }) : t({ one: '{n} jogo', other: '{n} jogos' }, { n: Number(launcher.games) || 0 })) : t('Não encontrado neste PC'), launcher.found ? btn('recompOpen', t('Abrir')) : btn('recompPick', t('Localizar')))
        + row(t('Atualizar todas as recompilações'), esc(up.sub), btn('recompUpdAll', up.btn))
        + (rc.dirs || []).map(d => row(esc(d), t('Pasta monitorada'), `<button type="button" class="fkds-btn danger" data-dn-rmrecomp="${esc(d)}">${t('Remover')}</button>`)).join('')
        + `<div class="fkds-dashed-row">${btn('recompAdd', '+ ' + t('Adicionar pasta'), ' fkds-dashed-btn')}</div>`))
      + (recGames.length ? sec(t('Recompilar depois de atualizar'), t('Escolha jogo por jogo. Roda em segundo plano, sem abrir o RecompLauncher.'), card(recGames.map(g => row(esc(g.title), esc(g.sub), g.need ? btn(`recompFile:${g.id}:${g.need}`, t('Escolher')) : sw('recomp.' + g.id, g.on, g.title))).join(''))) : '')
      + sec(t('Na biblioteca'), '', card(
        row(t('Capas 3D'), t('Caixinhas em 3D ao navegar pela Biblioteca.'), sw('ui.lib3d', ui.lib3d !== false, t('Capas 3D')))
        + row(t('Aba Repacks'), t('Mostra a aba de repacks na Biblioteca.'), sw('ui.repackTab', ui.repackTab !== false, t('Aba Repacks')))));
  }

  // ---------- Conquistas ----------
  function raEmuRows() {
    const l = snap.raEmu;
    if (!l) return row(t('Login nos emuladores'), busy.raEmu ? t('Verificando…') : t('Ainda não verificado'), btn('raEmu', t('Verificar de novo')));
    const groups = new Map();
    l.filter(x => x && !['unsupported', 'no-emulator', 'no-ra'].includes(x.state)).forEach(x => {
      const k = x.emulator || x.emu || x.name || x.system;
      if (!groups.has(k)) groups.set(k, x);
    });
    if (!groups.size) return row(t('Login nos emuladores'), t('Nenhum emulador com conquistas configurado.'), btn('raEmu', busy.raEmu ? t('Verificando…') : t('Verificar de novo')));
    return [...groups.entries()].map(([k, x]) => {
      const label = base(k) || k;
      const emb = (window.FORK_EMU_HOTKEYS && window.FORK_EMU_HOTKEYS.renderEmblem) ? window.FORK_EMU_HOTKEYS.renderEmblem(k, label, 'sm') : '';
      return row(`<span class="fk-emu-inline-row">${emb}<span>${esc(label)}</span></span>`, esc(x.user ? t('Conta {conta}', { conta: x.user }) : (x.detail || '')),
        pill(RA_STATE[x.state] || t('Não verificado'), x.state === 'ok' ? 'latest' : 'warn'));
    }).join('')
      + `<div class="fkds-dashed-row">${btn('raEmu', busy.raEmu ? t('Verificando…') : t('Verificar de novo'))}</div>`;
  }

  function renderAchievements(env) {
    const cfg = getCfg();
    const ra = cfg.ra || {};
    const sd = (env.steamDl && env.steamDl.config) || {};
    const s = snap.achSettings || {};
    const on = k => s[k] !== false;
    const raStatus = busy.raMsg || (ra.user && ra.key ? t('Conta salva') : t('Sem conta'));
    const keyPh = saved => (saved ? '••••••••  ' + t('salva') : t('Cole a chave'));
    return sec('RetroAchievements', t('Progresso dos jogos de console nos detalhes de cada jogo.'), card(
      row(t('Mostrar conquistas'), esc(raStatus), sw('ra.enabled', ra.enabled !== false, t('Mostrar conquistas do RetroAchievements')))
      + row(t('Usuário'), '', `<input class="fkds-input" data-dn-in="ra.user" value="${esc(ra.user || '')}" placeholder="${t('Seu usuário')}" aria-label="${t('Usuário do RetroAchievements')}">`)
      + row(t('Chave da Web API'), t('Em retroachievements.org, Configurações, Chaves. Fica criptografada.'), `<input class="fkds-input" type="password" data-dn-in="ra.key" value="" placeholder="${keyPh(ra.key)}" aria-label="${t('Chave da Web API do RetroAchievements')}">`)
      + `<div class="fkds-dashed-row">${btn('raSave', t('Salvar conta'))}${btn('raTest', busy.raTest ? t('Testando…') : t('Testar conexão'))}</div>`))
      + sec('Steam', t('Conquistas e lista de jogos da sua conta Steam.'), card(
        row('SteamID64', sd.accountName ? esc(t('Conta {conta}', { conta: sd.accountName })) : t('Preenchido sozinho quando a Steam é encontrada'), `<input class="fkds-input" data-dn-in="steam.id" value="${esc(sd.steamId || '')}" placeholder="76561198000000000" aria-label="SteamID64">`)
        + row(t('Chave da Web API'), sd.hasApiKey ? t('Salva e criptografada') : t('Opcional, lista também os jogos não instalados'), `<input class="fkds-input" type="password" data-dn-in="steam.key" value="" placeholder="${keyPh(sd.hasApiKey)}" aria-label="${t('Chave da Web API da Steam')}">`)
        + `<div class="fkds-dashed-row">${btn('steamSave', t('Salvar conta'))}${btn('steamTest', busy.steamTest ? t('Testando…') : t('Testar conexão'))}${btn('achImport', busy.achImport ? t('Importando…') : t('Importar histórico'))}</div>`))
      + sec(t('Login nos emuladores'), t('O aviso dentro do jogo depende do login no próprio emulador.'), card(raEmuRows()))
      + sec(t('Avisos de conquista'), '', card(
        row(t('Avisar ao desbloquear'), t('Aparece por cima do jogo.'), sw('ach.toastEnabled', on('toastEnabled'), t('Avisar ao desbloquear')))
        + row(t('Estilo'), '', sel('ach.toastStyle', TOAST_STYLE, s.toastStyle || 'card', t('Estilo do aviso')))
        + row(t('Posição'), '', sel('ach.toastPosition', TOAST_POS, s.toastPosition || 'bottom-right', t('Posição do aviso')))
        + row(t('Tocar som'), t('Um som diferente para cada troféu.'), `${btn('achPreview', t('Prévia'))}${sw('ach.toastSound', on('toastSound'), t('Tocar som'))}`)
        + row(t('Salvar print'), t('Vai para Capturas, junto dos prints do jogo.'), sw('ach.screenshotOnAchievement', on('screenshotOnAchievement'), t('Salvar print ao desbloquear')))
        + `<div class="fkds-dashed-row">${btn('achMore', t('Mais opções do aviso'))}</div>`))
      + sec(t('Avisos de amigos'), t('Amigos da Steam, por cima do jogo.'), card(
        row(t('Quando um amigo fica online'), '', sw('ach.friendsOnline', on('friendsOnline'), t('Quando um amigo fica online')))
        + row(t('Quando um amigo começa a jogar'), '', sw('ach.friendsPlaying', on('friendsPlaying'), t('Quando um amigo começa a jogar')))
        + row(t('Avisar só de favoritos'), t('Os favoritos se marcam em Mais opções do aviso.'), sw('ach.friendsFavoritesOnly', on('friendsFavoritesOnly'), t('Avisar só de favoritos')))));
  }

  // ---------- Perfis e conta ----------
  function renderProfiles(env) {
    const dc = env.discord || {};
    const hub = env.hubSync || {};
    const accs = (snap.profiles && snap.profiles.accounts) || [];
    const active = accs.find(a => a.id === (snap.profiles && (snap.profiles.active || snap.profiles.activeId))) || accs[0];
    const autoOpts = [['', t('Perguntar toda vez')], ...accs.map(a => [a.id, t('Entrar direto: {nome}', { nome: a.name })])];
    return sec(t('Perfis'), t('Quem está jogando neste aparelho.'), card(
      row(t('Perfis neste aparelho'), active ? esc(t('Jogando agora: {nome}', { nome: active.name || '' })) : '', `${accs.length ? pill(t({ one: '{n} perfil', other: '{n} perfis' }, { n: accs.length })) : ''}${btn('profiles', t('Trocar perfil'))}`)
      + row(t('Perfil ao iniciar'), t('Escolha se um perfil entra direto ou se pergunta toda vez.'), sel('profiles.autoLogin', autoOpts, (snap.profiles && snap.profiles.autoLogin) || '', t('Perfil ao iniciar')))))
      + sec(t('Conta e nuvem'), t('Sessões, saves e progresso sincronizados entre aparelhos.'), card(
        row(`${t('Nuvem e sincronização')} ${hub.connected ? pill(t('Conectado'), 'latest') : ''}`, t('Conta, aparelho vinculado, servidor e cofre WebDAV.'), btn('openCloud', t('Configurar nuvem')))
        + row(t('Sincronizar agora'), t('Envia suas sessões e baixa as dos outros aparelhos.'), btn('cloudSync', busy.cloudSync ? t('Sincronizando…') : t('Sincronizar')))))
      + sec(t('Integrações'), '', card(
        row(t('Mostrar o jogo no Discord'), t('Seu perfil exibe o que você está jogando.'), sw('discord', !!(dc.enabled || dc.connected), t('Mostrar o jogo no Discord')))
        + row(t('YouTube Music e Spotify'), t('Música enquanto navega.'), btn('openMusic', t('Abrir Música')))));
  }

  // ---------- Aparência e som ----------
  const LUCKY_MODES = [['off', t('Padrão')], ['aureum', 'Aureum Rift'], ['matrix', 'Matrix Terminal']];
  function renderAppearance() {
    const ui = getCfg().ui || {};
    const luckySt = window.FORK_LUCKY_THEME ? window.FORK_LUCKY_THEME.state() : { active: false, variant: null };
    const luckyVal = luckySt.active && luckySt.variant ? luckySt.variant : 'off';
    return sec(t('Aparência'), '', card(
      row(`${t('Modo atual')} ${pill('Desktop', 'installed')}`, t('A interface para mouse e teclado.'), btn('enterConsole', t('Ir para o Modo Console')))
      + row(t('Prateleira 3D'), t('Seus jogos numa estante física em 3D.'), btn('openShelf3d', t('Abrir Prateleira 3D')))
      + row(t('Cor do seletor'), t('A borda que aparece ao usar teclado ou controle. Vale para este perfil.'), window.FORK_ANEL.linha())
      + row(t('Estilo dos botões na tela'), t('Escolha Xbox, PlayStation ou Nintendo Switch para os ícones e nomes na barra inferior.'), sel('ui.buttons', PAD_BUTTONS, ui.buttons || 'auto', t('Estilo dos botões na tela')))
      + row(t('Reduzir animações'), t('Desliga transições de tela e brilho nas capas para máxima leveza.'), sw('ui.reducedMotion', !!ui.reducedMotion, t('Reduzir animações')))))
      + sec(t('Tema raro'), t('Inspirado no Lucky Day: altera paleta e tipografia apenas nesta sessão.'), card(
        row(t('Evento raro no login (Lucky Day)'), t('Pequena chance de ativar um tema oculto ao abrir o Orbitals.'), sw('ui.luckyThemeEnabled', ui.luckyThemeEnabled !== false, t('Evento raro no login (Lucky Day)')))
        + row(t('Tema raro nesta sessão'), t('Teste Aureum Rift ou Matrix Terminal sem mudar seu tema salvo.'), sel('lucky.session', LUCKY_MODES, luckyVal, t('Tema raro nesta sessão')))))
      + sec(t('Som'), '', card(
        row(t('Efeitos sonoros'), t('Sons ao navegar, abrir telas e confirmar.'), sw('ui.sound', ui.sound !== false, t('Efeitos sonoros')))));
  }

  // ---------- Controle ----------
  function renderPad(env) {
    const ui = getCfg().ui || {};
    const g = snap.guide || {};
    const cb = (env.consoleBoot && env.consoleBoot.config) || {};
    const ally = snap.ally && snap.ally.available ? snap.ally : null;
    const allySec = ally ? sec(esc(ally.model || 'ROG Ally'), ally.tested === false ? t('Em teste neste modelo') : '', card(
      row(t('Modo dos analógicos'), t('Controle: gamepad; Desktop: mouse e teclado; Automático: troca sozinho'), sel('ally.mode', ALLY_MODES, ally.mode || 'controle', t('Modo dos analógicos'))))) : '';
    return allySec + sec(t('Botões'), t('Vale para o Modo Console e para os atalhos do controle no Desktop.'), card(
      row(t('Desenho dos botões'), t('Os botões que aparecem nas dicas da tela.'), sel('ui.buttons', PAD_BUTTONS, ui.buttons || 'auto', t('Desenho dos botões')))
      + row(t('Botão de confirmar'), t('Qual botão seleciona.'), sel('ui.confirmButton', PAD_CONFIRM, ui.confirmButton || 'auto', t('Botão de confirmar')))
      + row(t('Velocidade de rolagem'), t('Ao segurar o analógico ou o direcional.'), sel('ui.scrollSpeed', PAD_SCROLL, ui.scrollSpeed || 'normal', t('Velocidade de rolagem')))
      + row(t('Vibração do controle'), t('Pulsos curtos ao abrir jogo, favoritar e trocar de prateleira.'), sw('ui.rumble', ui.rumble !== false, t('Vibração do controle')))))
      + sec(t('Durante o jogo'), '', card(
        row(t('Botão que abre o Guia'), t('Escolha qual botão do controle e qual tecla abrem o Menu do Guia.'), btn('configGuideBtn', t('Configurar')))
        + row(t('Abrir o Guia segurando R3'), t('Bom para portáteis.'), sw('guide.holdR3ToOpen', g.holdR3ToOpen !== false, t('Abrir o Guia segurando R3')))
        + row(t('Menu do Guia no jogo'), t('Pausar, salvar, carregar, capturar a tela ou sair.'), sw('ui.homeMenu', ui.homeMenu !== false, t('Menu do Guia no jogo')))
        + row(t('Combo para fechar o jogo'), t('Segure os botões do combo por um segundo para voltar.'), sw('ui.quitCombo', ui.quitCombo !== false, t('Combo para fechar o jogo')))
        + row(t('Game Boost ao jogar'), t('Energia em alto desempenho enquanto o jogo está aberto.'), sw('boost', cb.gameBoostEnabled !== false, t('Game Boost ao jogar')))))
      + sec(t('Emuladores'), '', card(
        row(t('Ajuste automático dos emuladores'), t('O Orbitals configura controle, tela cheia e gráficos de cada emulador ao abrir o jogo.'), sw('emuSetup.auto', (getCfg().emuSetup || {}).auto !== false, t('Ajuste automático dos emuladores')))
        + row(t('Atalhos dos emuladores'), t('Remapeie Salvar/Carregar estado, trocar slot e Acelerar para cada emulador no Guia.'), btn('openEmuHotkeys', t('Configurar')))));
  }

  // ---------- Saves e capturas ----------
  function renderSaves() {
    const c = snap.caps || {};
    return sec(t('Saves'), '', card(
      row('Memory Card', t('Blocos de saves, versões e backup automático.'), btn('openMemcard', t('Abrir Memory Card')))))
      + sec(t('Capturas'), '', card(
        row(t('Pasta das capturas'), c.destinationFolder ? esc(c.destinationFolder) : t('Ainda não escolhida'), btn('capDest', t('Alterar')))
        + row(t('Organizar capturas ao abrir'), t('Agrupa prints e vídeos novos por jogo.'), sw('caps.organizeOnStartup', c.organizeOnStartup !== false, t('Organizar capturas ao abrir')))));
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
      return next ? t('Jogos não instalados à mostra.') : t('Jogos não instalados escondidos.');
    }
    const [ns, key] = id.split('.');
    if (ns === 'recomp') return window.FORK_RECOMP_SETROWS.setGame(f, snap, key, t);
    if (ns === 'ui') {
      await saveUiPatch({ [key]: next });
      if (key === 'reducedMotion') {
        if (window.FORK_HUB && window.FORK_HUB.applyReducedMotion) window.FORK_HUB.applyReducedMotion(next);
        else if (typeof document !== 'undefined' && document.documentElement) document.documentElement.dataset.reducedMotion = next ? '1' : '0';
      }
      return t('Preferência salva.');
    }
    if (ns === 'steam' || ns === 'pc' || ns === 'emuSetup' || (ns === 'ra' && key === 'enabled')) {
      cfg[ns] = cfg[ns] || {}; cfg[ns][key] = next; await saveCfg();
      if (ns !== 'emuSetup' && ns !== 'ra') rescan();
      return t('Preferência salva.');
    }
    if (ns === 'ach' && f.achievementsSaveSettings) {
      await f.achievementsSaveSettings({ [key]: next });
      snap.achSettings = Object.assign({}, snap.achSettings, { [key]: next });
      return t('Aviso de conquista salvo.');
    }
    if (ns === 'guide' && f.guideSetConfig) { const r = await f.guideSetConfig({ holdR3ToOpen: next }); if (r && r.config) snap.guide = r.config; return t('Preferência salva.'); }
    if (id === 'boost' && f.consoleBootSaveConfig) { const r = await f.consoleBootSaveConfig({ gameBoostEnabled: next }); if (r) env.set('consoleBoot', r); return t('Preferência salva.'); }
    if (id === 'discord' && f.discordSetConfig) { const r = await f.discordSetConfig({ enabled: next }); if (r) env.set('discord', Object.assign({}, env.discord, r)); return next ? t('Discord ligado.') : t('Discord desligado.'); }
    if (ns === 'local' && f.localSetConfig) { const r = await f.localSetConfig({ tagDriveAsFeature: next }); if (r && r.state) env.set('local', r.state); return t('Preferência salva.'); }
    if (ns === 'caps' && f.capturesSaveConfig) { const r = await f.capturesSaveConfig({ organizeOnStartup: next }); snap.caps = (r && r.config) || Object.assign({}, snap.caps, { organizeOnStartup: next }); return t('Preferência salva.'); }
    return '';
  }

  async function onSelect(id, v) {
    if (id === 'scan.every') { snap.scan = await api().libraryScanSetEvery(v); return t('Frequência do escaneamento salva.'); }
    if (id === 'profiles.autoLogin' && api() && api().profilesSetAutoLogin) {
      const res = await api().profilesSetAutoLogin(v || '');
      if (res) snap.profiles = res;
      const picked = res && Array.isArray(res.accounts) && res.accounts.find(a => a.id === v);
      return picked ? t('Entrar direto salvo: {nome}.', { nome: picked.name }) : t('O Orbitals vai perguntar qual perfil usar ao iniciar.');
    }
    if (id === 'ally.mode' && api() && api().allySetMode) {
      const r = await api().allySetMode(v);
      if (r && r.state) snap.ally = r.state;
      return r && r.ok ? t('Analógicos: {modo}.', { modo: (ALLY_MODES.find(o => o[0] === v) || ['', v])[1] }) : t('Não foi possível trocar o modo dos analógicos.');
    }
    if (id === 'lucky.session') {
      const lt = window.FORK_LUCKY_THEME || (window.FORK_HUB && window.FORK_HUB.ensureLuckyTheme ? await window.FORK_HUB.ensureLuckyTheme() : null);
      if (!lt) return '';
      if (v === 'off') { lt.deactivate(); return t('Tema padrão restaurado.'); }
      lt.activate(v, { banner: true, sound: true });
      return t('Tema raro {nome} ativado nesta sessão.', { nome: v === 'matrix' ? 'Matrix Terminal' : 'Aureum Rift' });
    }
    const [ns, key] = id.split('.');
    if (ns === 'ui') {
      await saveUiPatch({ [key]: v });
      if (key === 'buttons') {
        if (window.Shelf && window.Shelf.setButtons) try { window.Shelf.setButtons(v); } catch { /* ignore */ }
        if (window.FORK_CONSOLE && window.FORK_CONSOLE.setPadStyle) window.FORK_CONSOLE.setPadStyle(v);
      }
      return t('Preferência salva.');
    }
    if (ns === 'ach' && api() && api().achievementsSaveSettings) {
      await api().achievementsSaveSettings({ [key]: v });
      snap.achSettings = Object.assign({}, snap.achSettings, { [key]: v });
      return t('Aviso de conquista salvo.');
    }
    return '';
  }

  async function onAction(act, host, env, rerender) {
    const f = api() || {};
    const cfg = getCfg();
    const step = async (k, fn) => { busy[k] = true; rerender(); try { return await fn(); } finally { busy[k] = false; } };
    if (act.startsWith('recompFile:')) return window.FORK_RECOMP_SETROWS.pickFile(f, snap, act, t);
    if (act.startsWith('fan')) return window.FORK_FAN_GAMES.act(act, s => env.set('local', s));
    if (act.startsWith('lc:')) {
      const [, what, id] = act.split(':');
      busy['lc:' + id] = what; rerender();
      try { return await window.FORK_LOJAS_CONTAS.run(f, what, id); } finally { delete busy['lc:' + id]; snap.contas = await f.lojasState(); }
    }
    switch (act) {
      case 'steamPath': { const p = await pickPath('folder', t('Escolha a pasta da Steam')); if (!p) return ''; cfg.steam = cfg.steam || {}; cfg.steam.path = p; await saveCfg(); rescan(); return t('Pasta da Steam salva.'); }
      case 'addLocal': { if (!f.localAddFolder) return ''; const r = await f.localAddFolder(); if (r && r.state) env.set('local', r.state); return r && r.canceled ? '' : t('Pasta adicionada.'); }
      case 'scanLocal': { if (!f.localScan) return ''; await step('scanLocal', () => f.localScan()); if (f.localState) env.set('local', await f.localState()); return t('Procura concluída.'); }
      case 'addExe': { if (!f.localPickAndAddExe) return ''; const r = await f.localPickAndAddExe(); if (r && r.state) env.set('local', r.state); return r && r.canceled ? '' : t('Jogo adicionado.'); }
      case 'openLocalModal': env.openTool('local'); return '';
      case 'scanNow': window.FORK_HUB.scanLibrary(); return t('Escaneamento iniciado.');
      case 'scanLog': env.openTool('library-scan'); return '';
      case 'openLibLogs': env.openTool('local-logs'); return '';
      case 'recompOpen': if (f.recompOpenLauncher) await f.recompOpenLauncher(); return '';
      case 'recompPick': if (f.recompPickLauncher) await f.recompPickLauncher(); snap.recomp = f.recompState ? await f.recompState() : snap.recomp; return '';
      case 'recompUpdAll': return window.FORK_RECOMP_SETROWS.updateAll(f, snap, busy.recompUpdAll, fn => step('recompUpdAll', fn), t);
      case 'recompAdd': { if (!f.recompAddDir) return ''; const r = await f.recompAddDir(); if (r && r.dirs) snap.recomp = Object.assign({}, snap.recomp, { dirs: r.dirs }); return r && r.canceled ? '' : t('Pasta adicionada.'); }
      case 'raSave': case 'raTest': {
        cfg.ra = cfg.ra || { user: '', key: '', enabled: true };
        cfg.ra.user = val(host, 'ra.user');
        const k = val(host, 'ra.key'); if (k) cfg.ra.key = k;
        await saveCfg();
        if (act === 'raSave') return t('Conta do RetroAchievements salva.');
        if (!bs() || !bs().testApi) return t('O teste não está disponível aqui.');
        const r = await step('raTest', () => bs().testApi('ra').catch(e => ({ state: 'fail', msg: e && e.message })));
        busy.raMsg = r && r.state === 'ok' ? t('Conectado') : r && r.state === 'none' ? t('Preencha usuário e chave primeiro') : (r && r.msg ? t('Não conectou: {erro}', { erro: r.msg }) : t('Não conectou'));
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
        if (act === 'steamSave') {
          if (window.FORK_BG_ACTIVITY && window.FORK_BG_ACTIVITY.toast) {
            window.FORK_BG_ACTIVITY.toast(t('Conta Steam sincronizada'), t('Sua conta Steam foi salva e conectada.'), { dedupeKey: 'steam:cfg:ok' });
          }
          return t('Conta da Steam salva.');
        }
        if (!f.steamDownloadsRefreshOwned) return '';
        const r = await step('steamTest', () => f.steamDownloadsRefreshOwned({ force: true }).catch(e => ({ error: e && e.message })));
        if (window.FORK_BG_ACTIVITY && window.FORK_BG_ACTIVITY.toast) {
          if (r && r.error) window.FORK_BG_ACTIVITY.toast(t('Falha ao sincronizar Steam'), String(r.error), { kind: 'err', dedupeKey: 'steam:sync:err' });
          else window.FORK_BG_ACTIVITY.toast(t('Conta Steam sincronizada'), t('Conexão com a Steam confirmada.'), { dedupeKey: 'steam:sync:ok' });
        }
        return r && r.error ? t('Não conectou: {erro}', { erro: r.error }) : t('Steam conectada.');
      }
      case 'achImport': {
        if (!f.achievementsImport) return '';
        const r = await step('achImport', () => f.achievementsImport({ pickFile: false }).catch(e => ({ error: e && e.message })));
        return r && r.error ? t('Não deu para importar: {erro}', { erro: r.error }) : t('Histórico importado.');
      }
      case 'raEmu': {
        if (!bs() || !bs().raEmulators) return '';
        const l = await step('raEmu', () => bs().raEmulators().catch(() => null));
        snap.raEmu = Array.isArray(l) ? l : snap.raEmu || [];
        return t('Login nos emuladores verificado.');
      }
      case 'configGuideBtn': if (window.FORK_HUB && window.FORK_HUB.openGuideButtonModal) window.FORK_HUB.openGuideButtonModal(); return '';
      case 'openEmuHotkeys': if (window.FORK_EMU_HOTKEYS && window.FORK_EMU_HOTKEYS.openModal) window.FORK_EMU_HOTKEYS.openModal(); return '';
      case 'achPreview': if (f.achievementsPreview) await f.achievementsPreview('gold', snap.achSettings || {}); return '';
      case 'achMore': env.openAchNotify(); return '';
      case 'profiles': if (window.FORK_ACCOUNTS && window.FORK_ACCOUNTS.openPicker) window.FORK_ACCOUNTS.openPicker(); return '';
      case 'openCloud': env.openTool('cloud'); return '';
      case 'cloudSync': {
        if (!f.hubSync) return '';
        const r = await step('cloudSync', () => f.hubSync({ full: false }).catch(e => ({ error: e && e.message })));
        return r && r.ok ? t('Sincronizado.') : t('Não deu para sincronizar. Confira a conexão e tente de novo.');
      }
      case 'openMusic': if (window.FORK_MUSIC_HUB && window.FORK_MUSIC_HUB.openPage) window.FORK_MUSIC_HUB.openPage(); return '';
      case 'enterConsole': if (window.FORK_HUB && window.FORK_HUB.setTheme) window.FORK_HUB.setTheme('console'); return '';
      case 'openShelf3d': if (window.FORK_HUB && window.FORK_HUB.setLayout) window.FORK_HUB.setLayout('shelf3d'); return '';
      case 'openMemcard': env.openTool('memcard'); return '';
      case 'capDest': {
        if (!f.capturesPickFolder || !f.capturesSaveConfig) return '';
        const p = await f.capturesPickFolder(t('Escolher a pasta das capturas'));
        const dir = typeof p === 'string' ? p : p && (p.path || p.folder);
        if (!dir) return '';
        const r = await f.capturesSaveConfig({ destinationFolder: dir });
        snap.caps = (r && r.config) || Object.assign({}, snap.caps, { destinationFolder: dir });
        return t('Pasta das capturas salva.');
      }
      default: return '';
    }
  }

  async function onRom(id) {
    const cfg = getCfg();
    const c = cfg.systems && cfg.systems[id];
    if (!c) return '';
    const p = await pickPath('folder', t('Escolha a pasta de jogos deste console'));
    if (!p) return '';
    c.romDirs = Array.isArray(c.romDirs) ? c.romDirs : [];
    if (c.romDirs.length) c.romDirs[0] = p; else c.romDirs.push(p);
    await saveCfg(); rescan();
    if (api() && api().emuValidate) { try { snap.emuVal = await api().emuValidate(); } catch (e) { /* keep old */ } }
    return t('Pasta de jogos salva. Buscando os jogos.');
  }

  async function onEmu(id) {
    const cfg = getCfg();
    const c = cfg.systems && cfg.systems[id];
    if (!c) return '';
    const p = await pickPath('file', t('Escolha o programa do emulador'));
    if (!p) return '';
    if (!EM().tornarPadrao(c, p)) c.emulator = p;
    // Emulador primeiro, jogos depois: sem pasta de jogos, já pede a pasta para puxar os jogos.
    let dir = '';
    if (!(c.romDirs || []).length) {
      dir = await pickPath('folder', t('Agora escolha a pasta de jogos deste console'));
      if (dir) c.romDirs = [dir];
    }
    await saveCfg(); rescan();
    if (api() && api().emuValidate) { try { snap.emuVal = await api().emuValidate(); } catch (e) { /* keep old */ } }
    return dir ? t('Emulador e pasta de jogos salvos. Buscando os jogos.') : t('Emulador salvo.');
  }

  const onEmus = id => EM().gerirTela(id, { lista: systemsList, cfg: getCfg, pickPath, salvar: saveCfg, rescan, snap: () => snap });

  // env: { local, steamDl, discord, hubSync, consoleBoot, set(k,v), openTool(id), openAdvanced(page), openAchNotify() }
  function bind(host, env, done) {
    const run = async (el, fn) => {
      el.disabled = true;
      let msg = '';
      try { msg = await fn(); } catch (e) { msg = t('Não deu certo: {erro}', { erro: (e && e.message) || e }); }
      done(msg);
    };
    const rerender = () => done(null);
    host.querySelectorAll('[data-dn-sw]').forEach(el => el.addEventListener('click', () => run(el, () => onSwitch(el.dataset.dnSw, el.getAttribute('aria-checked') !== 'true', env))));
    host.querySelectorAll('[data-dn-sel]').forEach(el => el.addEventListener('change', () => run(el, () => onSelect(el.dataset.dnSel, el.value))));
    host.querySelectorAll('[data-dn-act]').forEach(el => el.addEventListener('click', () => run(el, () => onAction(el.dataset.dnAct, host, env, rerender))));
    window.FORK_ANEL.ligar(host, () => done(t('Não foi possível salvar a cor do seletor.')));
    host.querySelectorAll('[data-dn-addsys]').forEach(el => el.addEventListener('change', () => {
      if (!el.value) return;
      shownExtra.add(el.value);
      done(t('Console adicionado. Escolha o emulador e, em seguida, a pasta de jogos.'));
    }));
    host.querySelectorAll('[data-dn-rom]').forEach(el => el.addEventListener('click', () => run(el, () => onRom(el.dataset.dnRom))));
    host.querySelectorAll('[data-dn-emu]').forEach(el => el.addEventListener('click', () => run(el, () => (el.dataset.dnEmu === 'sw2' || !(((getCfg().systems || {})[el.dataset.dnEmu] || {}).emulator) ? onEmu : onEmus)(el.dataset.dnEmu))));
    host.querySelectorAll('[data-dn-emuhk]').forEach(el => el.addEventListener('click', () => {
      if (window.FORK_EMU_HOTKEYS && window.FORK_EMU_HOTKEYS.openModal) window.FORK_EMU_HOTKEYS.openModal(el.dataset.dnEmuhk);
    }));
    host.querySelectorAll('[data-dn-emuupd]').forEach(el => el.addEventListener('click', () => run(el, async () => {
      const [sysId, emuKind] = String(el.dataset.dnEmuupd || '').split('|');
      const f = api();
      if (!f || !f.emuUpdate) return '';
      busy['emuUpd:' + sysId] = true;
      rerender();
      try {
        const r = await f.emuUpdate(sysId, emuKind);
        if (f.emuValidate) { try { snap.emuVal = await f.emuValidate(); } catch (e) { /* keep old */ } }
        if (r && r.alreadyLatest) return t('{nome} já está na versão mais recente ({v}).', { nome: r.name || emuKind, v: r.version || '' });
        return t('{nome} atualizado para {v} (saves e configs preservados).', { nome: (r && r.name) || emuKind, v: (r && r.version) || '' });
      } finally {
        busy['emuUpd:' + sysId] = false;
      }
    })));
    host.querySelectorAll('[data-dn-rmlocal]').forEach(el => el.addEventListener('click', () => run(el, async () => {
      const f = api(); if (!f || !f.localRemoveFolder) return '';
      const r = await f.localRemoveFolder(el.dataset.dnRmlocal); if (r && r.state) env.set('local', r.state); return t('Pasta removida.');
    })));
    host.querySelectorAll('[data-dn-rmrecomp]').forEach(el => el.addEventListener('click', () => run(el, async () => {
      const f = api(); if (!f || !f.recompRemoveDir) return '';
      const r = await f.recompRemoveDir(el.dataset.dnRmrecomp); if (r && r.dirs) snap.recomp = Object.assign({}, snap.recomp, { dirs: r.dirs }); return t('Pasta removida.');
    })));
  }

  return { load, has: id => !!RENDER[id], render: (id, env) => (RENDER[id] ? RENDER[id](env) : ''), bind, _systemsList: systemsList, _onSwitch: onSwitch, _onSelect: onSelect, _onRom: onRom };
})();
