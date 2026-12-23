// Orbitals · Configurações do Console: telas nativas que antes abriam o painel antigo em inglês.
// Regra 11 da skill modos-de-interface: o que o Desktop grava (desktop-settings-native.js) o Console grava
// pela MESMA API. Cada linha leva `cfg` (chave estável), lida pelo teste de paridade em tests/fork/.
// Sem DOM próprio além do teclado na tela: console-settings.js desenha as linhas e cuida do foco.
(function (root) {
  'use strict';
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // [FORK] idioma: util/i18n.js
  const bs = () => root.boxshelf || null;
  const api = () => (bs() && bs().fork) || null;
  const bridge = () => root.BS_FORK_BRIDGE || null;
  const getCfg = () => (bridge() && bridge().getConfig && bridge().getConfig()) || {};
  const base = p => String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
  const lojasCtx = () => (root.FORK_CONSOLE && root.FORK_CONSOLE.getCtx && root.FORK_CONSOLE.getCtx()) || null;
  const PC_STORES = [['epic', 'Epic Games'], ['gog', 'GOG Galaxy'], ['xbox', 'Xbox (Microsoft Store)'], ['ubisoft', 'Ubisoft Connect'], ['ea', 'EA app']];
  const RA_STATE = { ok: t('Conectado'), 'signed-out': t('Sem login'), off: t('Conquistas desligadas'), 'other-user': t('Outra conta'), unknown: t('Não verificado') };
  const PAGES = { library: t('Consoles e emuladores') }; // as outras páginas entram direto na categoria (console-settings-rows.js)

  let snap = {};
  const busy = {};
  const shownExtra = new Set();
  let addPick = 0;

  async function load() {
    const f = api() || {};
    const safe = p => Promise.resolve(p).catch(() => null);
    const [recomp, raEmu, info, local, steamDl, emuVal] = await Promise.all([
      f.recompState ? safe(f.recompState()) : null,
      snap.raEmu !== undefined ? snap.raEmu : (bs() && bs().raEmulators ? safe(bs().raEmulators()) : null),
      bs() && bs().getConfig ? safe(bs().getConfig()) : null,
      f.localState ? safe(f.localState()) : null,
      f.steamDownloadsState ? safe(f.steamDownloadsState({ force: true })) : null,
      f.emuValidate ? safe(f.emuValidate()) : null
    ]);
    const consoles = new Map(((info && Array.isArray(info.consoles)) ? info.consoles : []).filter(c => c && c.id).map(c => [c.id, c]));
    snap = { recomp, raEmu: Array.isArray(raEmu) ? raEmu : null, consoles, local, steamDl, emuVal: emuVal || {} };
  }

  function saveCfg() {
    const cfg = getCfg();
    if (!bs() || !bs().saveConfig || !cfg) return Promise.resolve();
    return bs().saveConfig(cfg);
  }
  const rescan = () => { if (bs() && bs().scan) bs().scan().catch(() => {}); };
  async function pickPath(kind, title) {
    if (!bs() || !bs().pick) return '';
    const r = await bs().pick({ kind, title }).catch(() => null);
    return typeof r === 'string' ? r : (r && (r.path || (Array.isArray(r.paths) && r.paths[0]))) || '';
  }

  // Mesmo critério do Desktop: console aparece quando tem jogo, pasta, emulador ou foi adicionado agora.
  function systemsList() {
    const systems = getCfg().systems || {};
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

  function pageTitle(page) {
    if (PAGES[page]) return PAGES[page];
    if (String(page || '').startsWith('sys:')) {
      const id = String(page).slice(4);
      const hit = systemsList().find(s => s.id === id);
      return hit ? hit.name : id.toUpperCase();
    }
    return '';
  }

  function rows(page) {
    const cfg = getCfg();
    if (String(page || '').startsWith('sys:')) {
      const sysId = String(page).slice(4);
      const s = systemsList().find(x => x.id === sysId);
      if (!s) return [];
      const dir = (s.c.romDirs || [])[0];
      const emb = (root.FORK_EMU_HOTKEYS && root.FORK_EMU_HOTKEYS.renderEmblem) ? root.FORK_EMU_HOTKEYS.renderEmblem(s.id, s.name, 'md') : '';
      const val = (snap.emuVal && snap.emuVal[s.id]) || null;
      const emuBase = s.c.emulator ? base(s.c.emulator) : (s.emuName || t('Emulador'));
      const verTag = (val && val.emuVersion) ? ` · ${val.emuVersion.startsWith('v') ? val.emuVersion : 'v' + val.emuVersion}` : '';
      const emuLabel = `${emuBase}${verTag}`;
      const emuStatusText = val ? val.emuMsg : (s.c.emulator ? t('Emulador: {nome}', { nome: base(s.c.emulator) }) : s.emuName ? t('Emulador: {nome}, encontrado sozinho', { nome: s.emuName }) : t('Emulador: encontrado sozinho'));
      const emuPrefix = val && val.emuStatus === 'ok' ? '✓ ' : val && val.emuStatus === 'missing' ? '✕ ' : val && val.emuStatus === 'warn' ? '▲ ' : '';
      const romStatusText = val ? (dir ? `${base(dir)} · ${val.romMsg}` : val.romMsg) : (dir ? t('Pasta: {pasta}', { pasta: base(dir) }) : t('Sem pasta de jogos'));
      const romPrefix = val && val.romStatus === 'ok' ? '✓ ' : val && val.romStatus === 'missing' ? '✕' : val && (val.romStatus === 'empty' || val.romStatus === 'unset') ? '▲ ' : '';
      const scanBusy = !!busy['scan:' + s.id];
      const out = [
        { section: t('Emulador e pasta de jogos'), id: `emu:${s.id}`, cfg: 'systems.emulator', type: 'action', emblem: emb, title: emuLabel, sub: `${emuPrefix}${emuStatusText}`, btn: t('Selecionar emulador') },
        { id: `rom:${s.id}`, cfg: 'systems.romDirs', type: 'action', title: t('Pasta dos jogos'), sub: `${romPrefix}${romStatusText}`, btn: dir ? t('Selecionar pasta') : t('Escolher pasta') },
        { id: `scan:${s.id}`, type: 'action', title: t('Atualizar jogos desta pasta'), sub: t('{n} jogos na biblioteca · escaneia a pasta em busca de jogos novos', { n: s.games }), btn: scanBusy ? t('Atualizando…') : t('Atualizar pasta') }
      ];
      if (val && val.emuKind) {
        out.push({ section: t('Mais opções'), id: `hk:${val.emuKind}`, cfg: 'openEmuHotkeys', type: 'action', title: t('Atalhos no controle'), sub: t('Configure combos no controle (ex.: LT + Y) para este emulador'), btn: t('Atalhos') });
      }
      if (val && val.canAutoUpdate) {
        const updBusy = !!busy['emuUpd:' + s.id];
        out.push({ id: `upd:${s.id}|${val.emuKind}`, cfg: 'emuUpdate', type: 'action', title: t('Atualizar {nome}', { nome: emuBase }), sub: t('Baixa a versão oficial preservando seus saves, BIOS e configurações'), btn: updBusy ? t('Atualizando…') : t('Atualizar') });
      }
      return out;
    }
    if (page === 'library') {
      const list = systemsList();
      const vis = list.filter(s => s.shown);
      const hidden = list.filter(s => !s.shown);
      const out = [];
      vis.forEach((s, idx) => {
        const dir = (s.c.romDirs || [])[0];
        const emb = (root.FORK_EMU_HOTKEYS && root.FORK_EMU_HOTKEYS.renderEmblem) ? root.FORK_EMU_HOTKEYS.renderEmblem(s.id, s.name, 'md') : '';
        const val = (snap.emuVal && snap.emuVal[s.id]) || null;
        const emuBase = s.c.emulator ? base(s.c.emulator) : (s.emuName || t('Automático'));
        const romPart = dir ? `${t('Pasta')}: ${base(dir)}` : t('Sem pasta');
        const warn = val && (val.emuStatus === 'missing' || val.romStatus === 'missing') ? '✕ ' : '';
        const gamesTxt = s.games ? ` · ${s.games} ${s.games === 1 ? t('jogo') : t('jogos')}` : '';
        out.push({
          section: idx === 0 ? t('Consoles e emuladores') : '',
          id: `sys:${s.id}`,
          type: 'link',
          emblem: emb,
          title: s.name,
          sub: `${warn}${emuBase} · ${romPart}${gamesTxt}`,
          val: t('Configurar')
        });
      });
      if (hidden.length) {
        const cur = hidden[addPick % hidden.length];
        out.push({ section: vis.length ? '' : t('Consoles e emuladores'), id: 'addConsole', cfg: 'systems.add', type: 'select', title: t('Adicionar console'), sub: t('Escolha com ‹ › e confirme para mostrar o console aqui'), val: cur.name });
      }
      return out;
    }
    if (page === 'stores') {
      const out = [];
      const st = cfg.steam || {};
      out.push({ section: t('Lojas de PC'), id: 'sw:steam.enabled', cfg: 'steam.enabled', type: 'toggle', title: 'Steam', sub: t('Lê os jogos instalados pela Steam'), on: st.enabled !== false });
      out.push({ id: 'steamPath', cfg: 'steam.path', type: 'action', title: t('Pasta da Steam'), sub: st.path || 'Detectada automaticamente', btn: t('Escolher') });
      out.push({ id: 'sw:steam.hideTools', cfg: 'steam.hideTools', type: 'toggle', title: t('Esconder ferramentas da Steam'), sub: t('Tira Proton, redistribuíveis e servidores da biblioteca'), on: st.hideTools !== false });
      const pc = cfg.pc || {};
      PC_STORES.forEach(([k, n]) => out.push({ id: `sw:pc.${k}`, cfg: `pc.${k}`, type: 'toggle', title: n, sub: t('Mostra os jogos instalados por esta loja'), on: pc[k] !== false }));
      // Jogos não instalados (IMPORTAR-LOJAS-PLAN D15): mesmo valor do controle de dentro da biblioteca (ctx do Console).
      const LR = root.FORK_LOJAS_RULES;
      const libs = LR ? LR.settingsRows(lojasCtx(), LR.accountStores((snap.steamDl && snap.steamDl.config) || {})) : [];
      if (libs.length) libs.forEach((l, i) => out.push({ section: i === 0 ? t('Jogos não instalados') : '', id: `ni:${l.id}`, cfg: 'lojas.notInstalled', type: 'toggle', title: l.name, sub: t('Mostrar não instalados · {loja}', { loja: l.sub }), on: l.on }));
      else out.push({ section: t('Jogos não instalados'), id: 'niVazio', cfg: 'lojas.notInstalled', type: 'note', title: t('Nenhuma loja com conta ainda'), sub: t('Aparece aqui quando você liga a conta da Steam em Contas de conquistas') });
      return out;
    }
    if (page === 'local') {
      const loc = snap.local || {};
      const pastas = Array.isArray(loc.pastas) ? loc.pastas : [];
      return [
        ...(pastas.length ? pastas.map((p, i) => ({ section: i ? '' : t('Jogos locais'), id: `rmlocal:${p}`, cfg: 'local.folders', type: 'action', title: base(p) || p, sub: p, btn: t('Remover') }))
          : [{ section: t('Jogos locais'), id: 'localVazio', type: 'note', title: t('Nenhuma pasta monitorada ainda'), sub: t('Adicione a pasta onde ficam seus jogos de PC.') }]),
        { id: 'localAdd', cfg: 'local.addFolder', type: 'action', title: t('Adicionar pasta'), sub: t('Jogo novo copiado nela aparece sozinho'), btn: t('Adicionar') },
        { id: 'localScan', cfg: 'local.scan', type: 'action', title: t('Procurar jogos nas pastas'), sub: t('Confere as pastas monitoradas'), btn: busy.localScan ? t('Procurando…') : t('Procurar agora') },
        { id: 'localExe', cfg: 'local.addExe', type: 'action', title: t('Adicionar .exe'), sub: t('Escolha o programa de um jogo fora das pastas'), btn: t('Escolher') },
        { id: 'sw:local.tagDriveAsFeature', cfg: 'local.tagDriveAsFeature', type: 'toggle', title: t('Marcar a letra do HD nos jogos'), sub: t('Selo da unidade (HD D:, HD F:) para filtrar por disco'), on: !!loc.tagDriveAsFeature }
      ];
    }
    if (page === 'emu') {
      return [{ section: t('Emuladores'), id: 'sw:emuSetup.auto', cfg: 'emuSetup.auto', type: 'toggle', title: t('Ajuste automático dos emuladores'), sub: t('O Orbitals configura controle, tela cheia e gráficos de cada emulador ao abrir o jogo.'), on: (cfg.emuSetup || {}).auto !== false }];
    }
    if (page === 'recomp') {
      const rc = snap.recomp || {};
      const dirs = rc.dirs || [];
      return [
        { section: t('Recompilações'), id: 'recompOpen', cfg: 'recomp.open', type: 'action', title: t('Abrir o launcher'), sub: rc.launcherPath ? base(rc.launcherPath) : 'Baixa e abre o RecompLauncher', btn: t('Abrir') },
        { id: 'recompPick', cfg: 'recomp.launcher', type: 'action', title: t('Escolher o launcher'), sub: t('Use um RecompLauncher que já está no PC'), btn: t('Escolher') },
        ...dirs.map(d => ({ id: `rmrecomp:${d}`, cfg: 'recomp.dirs', type: 'action', title: base(d) || d, sub: d, btn: t('Remover') })),
        { id: 'recompAdd', cfg: 'recomp.dirs', type: 'action', title: t('Adicionar pasta de recompilações'), sub: t('Pasta que o Orbitals acompanha'), btn: t('Adicionar') }
      ];
    }
    if (page === 'ach') {
      const ra = cfg.ra || {};
      const sd = (snap.steamDl && snap.steamDl.config) || {};
      const out = [
        { section: 'RetroAchievements', id: 'sw:ra.enabled', cfg: 'ra.enabled', type: 'toggle', title: t('Conquistas do RetroAchievements'), sub: t('Desbloqueia conquistas nos jogos retrô'), on: ra.enabled !== false },
        { id: 'txt:ra.user', cfg: 'ra.user', type: 'link', title: t('Usuário'), sub: t('Seu nome de usuário no site'), val: ra.user || t('Não preenchido') },
        { id: 'txt:ra.key', cfg: 'ra.key', type: 'link', title: t('Chave da Web API'), sub: t('Fica guardada e nunca volta para a tela'), val: ra.key ? t('Salva') : t('Não preenchida') },
        { id: 'raTest', cfg: 'ra.test', type: 'action', title: t('Testar conexão'), sub: busy.raMsg || 'Confere usuário e chave no site', btn: busy.raTest ? t('Testando…') : t('Testar') },
        { section: 'Steam', id: 'txt:steam.id', cfg: 'steam.id', type: 'link', title: 'SteamID64', sub: t('Número de 17 dígitos do seu perfil'), val: sd.steamId || t('Não preenchido') },
        { id: 'txt:steam.key', cfg: 'steam.key', type: 'link', title: t('Chave da Web API da Steam'), sub: t('Fica guardada e nunca volta para a tela'), val: sd.hasApiKey || sd.apiKey ? t('Salva') : t('Não preenchida') },
        { id: 'steamTest', cfg: 'steam.test', type: 'action', title: t('Testar conexão'), sub: busy.steamMsg || 'Busca seus jogos na Steam', btn: busy.steamTest ? t('Testando…') : t('Testar') },
        { id: 'achImport', cfg: 'ach.import', type: 'action', title: t('Importar histórico'), sub: t('Traz as conquistas que você já tinha'), btn: busy.achImport ? t('Importando…') : t('Importar') }
      ];
      const l = snap.raEmu;
      const groups = new Map();
      (l || []).filter(x => x && !['unsupported', 'no-emulator', 'no-ra'].includes(x.state)).forEach(x => {
        const k = x.emulator || x.emu || x.name || x.system;
        if (!groups.has(k)) groups.set(k, x);
      });
      const resumo = !l ? t('Ainda não verificado') : !groups.size ? t('Nenhum emulador com conquistas configurado')
        : [...groups.entries()].map(([k, x]) => `${base(k) || k}: ${RA_STATE[x.state] || t('Não verificado')}`).join(' · ');
      out.push({ section: t('Login nos emuladores'), id: 'raEmu', cfg: 'ra.emulators', type: 'action', title: t('Login nos emuladores'), sub: resumo, btn: busy.raEmu ? t('Verificando…') : t('Verificar de novo') });
      return out;
    }
    return [];
  }

  function select(page, id, dir) {
    if (page !== 'library' || id !== 'addConsole') return false;
    addPick = Math.max(0, addPick + dir + 100);
    return true;
  }

  // Teclado na tela (console-osk.js) num modal próprio; a chave mascarada nunca é preenchida de volta.
  function askText(o) {
    const osk = root.FORK_CONSOLE_OSK;
    if (!osk || !root.FORK_MODAL || !root.FORK_MODAL.open) return Promise.resolve(null);
    return new Promise(resolve => {
      let done = false, m = null, idx = 0;
      const finish = v => { if (done) return; done = true; if (m && m.destroy) m.destroy(); if (md && md._fkClose) md._fkClose(); resolve(v); };
      const keys = () => [...md.querySelectorAll('[data-osk-key]')].filter(k => !k.closest('[hidden]'));
      const focus = () => { const ks = keys(); idx = Math.max(0, Math.min(ks.length - 1, idx)); ks.forEach((k, i) => k.classList.toggle('fk-pad-focus', i === idx)); };
      const md = root.FORK_MODAL.open({
        id: 'fkConsoleSettingsOsk', className: 'fkcs-backdrop', ariaLabel: o.title,
        html: `<div class="fkcs-shell fkcs-osk">${osk.html({ idp: 'cs-k', group: 'cs-osk', title: o.title, sub: o.sub, label: o.title, action: t('Salvar') })}</div>`,
        onAction: act => {
          if (act === 'back') { finish(null); return true; }
          if (m && m.onAction(act)) return true;
          const row = Math.max(1, osk.ROWS[0].length);
          if (act === 'left') idx -= 1; else if (act === 'right') idx += 1; else if (act === 'up') idx -= row; else if (act === 'down') idx += row;
          else if (act === 'ok') { const k = keys()[idx]; if (k) k.click(); return true; } else return false;
          focus(); return true;
        },
        onClose: () => finish(null)
      });
      const box = md.querySelector('[data-osk]');
      m = box ? osk.mount(box, { value: o.value || '', onSubmit: v => finish(String(v || '').trim()) }) : null;
      focus();
    });
  }

  const TEXT = {
    'ra.user': { title: t('Usuário do RetroAchievements'), sub: t('O mesmo nome do login no site'), value: () => (getCfg().ra || {}).user || '' },
    'ra.key': { title: t('Chave da Web API do RetroAchievements'), sub: t('Copie em retroachievements.org, em Configurações'), value: () => '' },
    'steam.id': { title: 'SteamID64', sub: t('Número de 17 dígitos do seu perfil'), value: () => ((snap.steamDl && snap.steamDl.config) || {}).steamId || '' },
    'steam.key': { title: t('Chave da Web API da Steam'), sub: t('Gere em steamcommunity.com/dev/apikey'), value: () => '' }
  };

  async function saveText(key, v) {
    const f = api() || {};
    const cfg = getCfg();
    if (key === 'ra.user' || key === 'ra.key') {
      if (key === 'ra.key' && !v) return '';
      cfg.ra = cfg.ra || { user: '', key: '', enabled: true };
      cfg.ra[key === 'ra.user' ? 'user' : 'key'] = v;
      await saveCfg();
      return t('Conta do RetroAchievements salva.');
    }
    if (!f.steamDownloadsSetConfig) return '';
    if (key === 'steam.key' && !v) return '';
    // O estado sem force devolve o retrato antigo; a resposta do setConfig já traz a conta gravada.
    const saved = await f.steamDownloadsSetConfig(key === 'steam.id' ? { steamId: v } : { apiKey: v });
    if (saved && typeof saved === 'object') snap.steamDl = Object.assign({}, snap.steamDl, { config: saved });
    if (window.FORK_BG_ACTIVITY && window.FORK_BG_ACTIVITY.toast) {
      window.FORK_BG_ACTIVITY.toast(t('Conta Steam sincronizada'), t('Sua conta Steam foi salva e conectada.'), { dedupeKey: 'steam:cfg:ok' });
    }
    return t('Conta da Steam salva.');
  }

  // Executa a linha. paint() redesenha o painel durante as etapas demoradas. Devolve a mensagem de status.
  async function act(page, id, paint) {
    const f = api() || {};
    const cfg = getCfg();
    const step = async (k, fn) => { busy[k] = true; paint(); try { return await fn(); } finally { busy[k] = false; } };
    if (id.startsWith('txt:')) {
      const key = id.slice(4), tx = TEXT[key];
      const v = await askText({ title: tx.title, sub: tx.sub, value: tx.value() });
      return v === null ? '' : saveText(key, v);
    }
    if (id.startsWith('ni:')) {
      const c = lojasCtx(), lib = id.slice(3);
      if (!c || !c.setShowNotInstalled) return '';
      const next = !(c.getShowNotInstalled && c.getShowNotInstalled(lib));
      c.setShowNotInstalled(lib, next);
      return next ? t('Jogos não instalados à mostra.') : t('Jogos não instalados escondidos.');
    }
    if (id.startsWith('sw:')) {
      const [ns, key] = id.slice(3).split('.');
      if (ns === 'local') {
        if (!f.localSetConfig) return '';
        const r = await f.localSetConfig({ tagDriveAsFeature: !(snap.local || {}).tagDriveAsFeature });
        if (r && r.state) snap.local = r.state;
        return t('Preferência salva.');
      }
      cfg[ns] = cfg[ns] || {};
      const cur = cfg[ns][key] !== false;
      cfg[ns][key] = !cur;
      await saveCfg();
      if (ns === 'steam' || ns === 'pc') rescan();
      return t('Preferência salva.');
    }
    if (id.startsWith('sys:')) {
      return { openSub: id };
    }
    if (id.startsWith('rmlocal:')) {
      if (!f.localRemoveFolder) return '';
      const r = await f.localRemoveFolder(id.slice(8));
      if (r && r.state) snap.local = r.state;
      return t('Pasta removida.');
    }
    if (id.startsWith('rmrecomp:')) {
      if (!f.recompRemoveDir) return '';
      const r = await f.recompRemoveDir(id.slice(9));
      if (r && r.dirs) snap.recomp = Object.assign({}, snap.recomp, { dirs: r.dirs });
      return t('Pasta removida.');
    }
    if (id.startsWith('scan:')) {
      const sysId = id.slice(5);
      await step('scan:' + sysId, async () => {
        if (bridge() && bridge().rescanLibrary) await bridge().rescanLibrary();
        else if (bs() && bs().scan) await bs().scan();
        if (f.emuValidate) { try { snap.emuVal = await f.emuValidate(); } catch (e) { /* keep old */ } }
      });
      return t('Pasta escaneada e biblioteca atualizada.');
    }
    if (id.startsWith('hk:')) {
      const emuKind = id.slice(3);
      if (root.FORK_EMU_HOTKEYS && root.FORK_EMU_HOTKEYS.openModal) root.FORK_EMU_HOTKEYS.openModal(emuKind);
      return '';
    }
    if (id.startsWith('upd:')) {
      const [sysId, emuKind] = id.slice(4).split('|');
      if (!f.emuUpdate) return '';
      try {
        const r = await step('emuUpd:' + sysId, () => f.emuUpdate(sysId, emuKind));
        if (f.emuValidate) { try { snap.emuVal = await f.emuValidate(); } catch (e) { /* keep old */ } }
        if (r && r.alreadyLatest) return t('{nome} já está na versão mais recente ({v}).', { nome: r.name || emuKind, v: r.version || '' });
        return t('{nome} atualizado para {v} (saves e configs preservados).', { nome: (r && r.name) || emuKind, v: (r && r.version) || '' });
      } catch (e) {
        return t('Não foi possível atualizar: {erro}', { erro: (e && e.message) || e });
      }
    }
    if (id.startsWith('rom:') || id.startsWith('emu:')) {
      const sys = id.slice(4), c = cfg.systems && cfg.systems[sys];
      if (!c) return '';
      const isRom = id.startsWith('rom:');
      const p = await pickPath(isRom ? 'folder' : 'file', isRom ? t('Escolha a pasta de jogos deste console') : t('Escolha o programa do emulador'));
      if (!p) return '';
      let dir = '';
      if (isRom) { c.romDirs = Array.isArray(c.romDirs) ? c.romDirs : []; if (c.romDirs.length) c.romDirs[0] = p; else c.romDirs.push(p); } else {
        c.emulator = p;
        // Emulador primeiro, jogos depois: sem pasta de jogos, já pede a pasta para puxar os jogos.
        if (!(c.romDirs || []).length) { dir = await pickPath('folder', t('Agora escolha a pasta de jogos deste console')); if (dir) c.romDirs = [dir]; }
      }
      await saveCfg(); rescan();
      if (f.emuValidate) { try { snap.emuVal = await f.emuValidate(); } catch (e) { /* keep old */ } }
      return isRom ? t('Pasta de jogos salva. Buscando os jogos.') : dir ? t('Emulador e pasta de jogos salvos. Buscando os jogos.') : t('Emulador salvo.');
    }
    switch (id) {
      case 'addConsole': {
        const hidden = systemsList().filter(s => !s.shown);
        const cur = hidden[addPick % (hidden.length || 1)];
        if (!cur) return '';
        shownExtra.add(cur.id); addPick = 0;
        return { openSub: `sys:${cur.id}`, msg: t('{console} adicionado. Configure o emulador e a pasta de jogos.', { console: cur.name }) };
      }
      case 'steamPath': { const p = await pickPath('folder', t('Escolha a pasta da Steam')); if (!p) return ''; cfg.steam = cfg.steam || {}; cfg.steam.path = p; await saveCfg(); rescan(); return t('Pasta da Steam salva.'); }
      case 'localAdd': { if (!f.localAddFolder) return ''; const r = await f.localAddFolder(); if (r && r.state) snap.local = r.state; return !r || r.canceled ? '' : r.error || t('Pasta adicionada.'); }
      case 'localExe': { if (!f.localPickAndAddExe) return ''; const r = await f.localPickAndAddExe(); if (r && r.state) snap.local = r.state; return !r || r.canceled ? '' : r.error || t('Jogo adicionado.'); }
      case 'localScan': { if (!f.localScan) return ''; await step('localScan', () => f.localScan()); if (f.localState) snap.local = await f.localState(); return t('Procura concluída.'); }
      case 'recompOpen': if (f.recompOpenLauncher) await f.recompOpenLauncher(); return '';
      case 'recompPick': if (f.recompPickLauncher) await f.recompPickLauncher(); if (f.recompState) snap.recomp = await f.recompState(); return '';
      case 'recompAdd': { if (!f.recompAddDir) return ''; const r = await f.recompAddDir(); if (r && r.dirs) snap.recomp = Object.assign({}, snap.recomp, { dirs: r.dirs }); return r && r.canceled ? '' : t('Pasta adicionada.'); }
      case 'raTest': {
        if (!bs() || !bs().testApi) return t('O teste não está disponível aqui.');
        const r = await step('raTest', () => bs().testApi('ra').catch(e => ({ state: 'fail', msg: e && e.message })));
        busy.raMsg = r && r.state === 'ok' ? t('Conectado') : r && r.state === 'none' ? t('Preencha usuário e chave primeiro') : r && r.msg ? t('Não conectou: {erro}', { erro: r.msg }) : t('Não conectou');
        return busy.raMsg;
      }
      case 'steamTest': {
        if (!f.steamDownloadsRefreshOwned) return '';
        const r = await step('steamTest', () => f.steamDownloadsRefreshOwned({ force: true }).catch(e => ({ error: e && e.message })));
        busy.steamMsg = r && r.error ? t('Não conectou: {erro}', { erro: r.error }) : t('Steam conectada.');
        return busy.steamMsg;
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
      default: return '';
    }
  }

  const out = { PAGES, pageTitle, load, rows, select, act, askText };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else root.FORK_CONSOLE_SETTINGS_NATIVE = out;
})(typeof window !== 'undefined' ? window : globalThis);
