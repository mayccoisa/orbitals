'use strict';
// [FORK] Configurações do Modo Console — Redesign estilo PS5 (renderer/fork/theme/console-settings.js)
// Carregado sob demanda pelo manager.js (0 KB na abertura).
// Nível 1: lista centralizada de categorias estilo PS5 (quando aberto sem category).
// Nível 2: duas colunas Master-Detail com divisórias hairline, descrição contextual no foco e seletor
// centralizado unificado (bandeiras SVG, ícones e amostras) para todos os seletores.
// Input isolado via FORK_MODAL.open (_fkHandleAction + _fkClose).
(() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;
  const PS5 = () => window.FORK_CONSOLE_SETTINGS_PS5 || null;
  const ICONS = (PS5() && PS5().ICONS) || {};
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
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // [FORK] idioma: util/i18n.js
  const PAD_BUTTONS = [['auto', t('Do meu controle')], ['xbox', 'Xbox (A B X Y)'], ['ps', 'PlayStation (✕ ○ □ △)'], ['nintendo', 'Nintendo Switch (B A Y X)']];
  const PAD_CONFIRM = [['auto', t('Do meu controle')], ['a', t('Botão de baixo')], ['b', t('Botão da direita')]];
  const PAD_SCROLL = [['relaxed', t('Tranquila')], ['normal', t('Normal')], ['fast', t('Rápida')]];
  // [FORK] (ALLY-MODO-CONTROLE fatia 3) modo dos analógicos do ROG Ally
  const ALLY_MODES = [['controle', t('Controle (gamepad)')], ['desktop', t('Desktop (mouse)')], ['auto', t('Automático')]];
  const LANGS = () => (window.FORK_I18N ? window.FORK_I18N.langs() : [{ id: 'pt', name: 'Português (Brasil)' }]).map(l => [l.id, l.name]);
  const curLang = () => window.FORK_I18N ? window.FORK_I18N.current() : 'pt';
  const CLOSE_ACTIONS = [['ask', t('Perguntar na primeira vez')], ['tray', t('Minimizar para a bandeja')], ['quit', t('Sair do Orbitals')]];
  const TOAST_STYLE = [['card', t('Cartão')], ['xbox', 'Xbox'], ['glass', t('Vidro')], ['compact', t('Compacto')]];
  const TOAST_POS = [['bottom-right', t('Inferior direita')], ['bottom-center', t('Inferior central')], ['bottom-left', t('Inferior esquerda')], ['top-left', t('Superior esquerda')], ['top-center', t('Superior central')], ['top-right', t('Superior direita')]];
  const START_MODES = [['console', t('Modo Console')], ['desktop', t('Modo Desktop')]];
  const LUCKY_MODES = [['off', t('Padrão')], ['aureum', 'Aureum Rift'], ['matrix', 'Matrix Terminal']];
  const VOL_STEPS = (PS5() && PS5().VOL_STEPS) || [['0.7', '70%']];
  const BOOT_SOUNDS = PS5() && PS5().bootSounds ? PS5().bootSounds(t) : [['chime', 'Chime'], ['off', t('Desligado')]];
  const soundThemeOpts = packs => (PS5() && PS5().soundThemeOpts ? PS5().soundThemeOpts(packs, t) : [['xbox', 'Console (Xbox)'], ['disc', t('Era do disco')], ['handheld', t('Portátil')], ['living', t('Sala de estar')], ['aero', 'Aero'], ['melody', t('Melodia')], ['musicbox', t('Caixa de música')]]);
  const musicTrackOpts = () => (PS5() && PS5().musicTrackOpts ? PS5().musicTrackOpts(t) : [['drift', 'Drift'], ['off', t('Desligada')]]);
  const nearestStep = (val, def) => (PS5() && PS5().nearestStep ? PS5().nearestStep(val, def) : String(def));
  const applySoundLive = patch => (PS5() && PS5().applySoundLive ? PS5().applySoundLive(patch, bridge(), saveUiPatch, getCfg) : saveUiPatch(patch));
  const VERB = { toggle: t('Ligar ou desligar'), select: t('Escolher'), link: t('Abrir') };
  function shelfCall(name, ...args) {
    const S = window.Shelf;
    if (!S || typeof S[name] !== 'function') return;
    try { S[name](...args); } catch (e) { console.warn('[fork:console-settings] Shelf.' + name, e && e.message); }
  }
  function optLabel(opts, v, def) {
    const hit = opts.find(o => o[0] === v) || opts.find(o => o[0] === def) || opts[0];
    return hit[1];
  }
  function timeAgo(iso) {
    const ts = Date.parse(iso || '');
    if (!ts) return '';
    const min = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (min < 1) return t('agora');
    if (min < 60) return t('há {n} min', { n: min });
    const h = Math.round(min / 60);
    if (h < 24) return t('há {n} h', { n: h });
    const d = Math.round(h / 24);
    return t({ one: 'há 1 dia', other: 'há {n} dias' }, { n: d });
  }
  const optionBadgeHtml = (rowId, key, sm) => (PS5() && PS5().badgeHtml ? PS5().badgeHtml(rowId, key, sm) : '');
  const ROWS = () => window.FORK_CONSOLE_SETTINGS_ROWS;
  const ANEL = window.FORK_ANEL; // cor do seletor: util/anel.js
  let openPanel = null;
  function open(opts = {}) {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) {
      openUpstreamPage(opts && opts.page);
      return null;
    }
    // Abrir de novo com o painel aberto (Start duas vezes, atalho de outra tela) não empilha um segundo painel.
    if (openPanel && openPanel.isConnected) return openPanel;
    // Categorias e opções moram em console-settings-rows.js, na mesma lista do Desktop
    const CATS = ROWS().SECTIONS.map(c => ({ ...c, icon: ICONS[c.icon] }));
    const wanted = (opts && opts.category) || '';
    const hasWanted = !!wanted;
    let catIdx = Math.max(0, ROWS().indexOf(wanted));
    let level = hasWanted ? 2 : 1; // Nível 1 estilo PS5 ao abrir geral; Nível 2 direto se vier com category
    const startedAtL1 = !hasWanted;
    let zone = 'rows';
    let rowIdx = 0;
    let picker = null; // { rowId, title, sub, opts: [[k, label]], curKey, idx }
    let statusMsg = '';
    let statusShown = '';
    let statusTimer = 0;
    let back = null;
    let snap = { hub: null, consoleBoot: null, updater: null, local: null, captures: null, guide: null, discord: null, profiles: null, soundPacks: [] };
    async function loadSnapshot() {
      const f = forkApi();
      if (!f) return;
      const bs = window.boxshelf || null;
      const safe = p => (p ? p.catch(() => null) : Promise.resolve(null));
      const [hub, cb, upd, loc, cap, gui, disc, prof, sc, outs, packs, ally] = await Promise.all([
        safe(f.hubState && f.hubState()),
        safe(f.consoleBootState && f.consoleBootState()),
        safe(f.updaterState && f.updaterState()),
        safe(f.localState && f.localState()),
        safe(f.capturesGetConfig && f.capturesGetConfig()),
        safe(f.guideGetConfig && f.guideGetConfig()),
        safe(f.discordGetConfig && f.discordGetConfig()),
        safe(f.profilesList && f.profilesList()),
        safe(f.shortcutsState && f.shortcutsState()),
        safe(window.Shelf && window.Shelf.audioOutputs && window.Shelf.audioOutputs()),
        safe(bs && bs.soundPacks && bs.soundPacks()),
        safe(f.allyGetState && f.allyGetState())
      ]);
      const audioOutputs = [['', t('Padrão do Windows')], ...(Array.isArray(outs) ? outs.filter(d => d && d.id).map(d => [d.id, d.label || d.id]) : [])];
      snap = { ...snap, hub, consoleBoot: cb, updater: upd, local: loc, captures: cap, guide: gui, discord: disc, profiles: prof, shortcuts: sc, audioOutputs, soundPacks: Array.isArray(packs) ? packs : [], ally };
      const H = window.FORK_HUB;
      if (H && H.loadLibraryScan) { const m = await H.loadLibraryScan(); if (m) snap.scan = await m.settings.load(); }
      if (back) paint();
      if (window.FORK_CONSOLE_SETTINGS_NATIVE) { await window.FORK_CONSOLE_SETTINGS_NATIVE.load().catch(() => {}); if (back) paint(); }
    }
    function activeProfile() {
      const list = (snap.profiles && snap.profiles.accounts) || [];
      return list.find(a => a.id === (snap.profiles && snap.profiles.activeId)) || list[0] || null;
    }
    const catMeta = catId => ROWS().meta(catId, { ui: getCfg().ui || {}, snap });
    let busyShortcuts = false;
    // O que só uma categoria usa é lido quando ela abre pela primeira vez
    const extraLoad = {};
    function loadExtra(catId) {
      const f = forkApi();
      if (!f || extraLoad[catId]) return;
      const get = {
        general: async () => { const r = await window.boxshelf.getConfig(); snap.closeAction = ((((r && r.config) || r || {}).ui) || {}).closeAction || 'ask'; },
        achievements: async () => { const r = await f.achievementsList({ page: 0 }); snap.achSettings = (r && r.settings) || {}; },
        changelog: async () => { snap.changelog = await f.updaterChangelog(); }
      }[catId];
      if (!get) return;
      extraLoad[catId] = true;
      get().then(() => { if (back) paint(); }).catch(e => console.warn('[fork:console-settings] ' + catId + ':', e && e.message));
    }
    function selectSpec(rowId) {
      const ui = (getCfg().ui) || {};
      if (rowId === 'scanEvery') return snap.scan.spec();
      if (rowId === 'language') return { opts: LANGS(), cur: curLang(), def: 'pt' };
      if (rowId === 'closeAction') return { opts: CLOSE_ACTIONS, cur: snap.closeAction || 'ask', def: 'ask' };
      if (rowId === 'achStyle') return { opts: TOAST_STYLE, cur: (snap.achSettings || {}).toastStyle || 'card', def: 'card' };
      if (rowId === 'achPosition') return { opts: TOAST_POS, cur: (snap.achSettings || {}).toastPosition || 'bottom-right', def: 'bottom-right' };
      if (rowId === 'startMode') return { opts: START_MODES, cur: ui.startModeFromDesktop === 'console' ? 'console' : 'desktop', def: 'desktop' };
      if (rowId === 'ringColor') return { opts: ANEL.opcoes(), cur: ANEL.atual(), def: ANEL.PADRAO };
      if (rowId === 'padButtons') return { opts: PAD_BUTTONS, cur: ui.buttons || 'auto', def: 'auto' };
      if (rowId === 'padConfirm') return { opts: PAD_CONFIRM, cur: ui.confirmButton || 'auto', def: 'auto' };
      if (rowId === 'padScroll') return { opts: PAD_SCROLL, cur: ui.scrollSpeed || 'normal', def: 'normal' };
      if (rowId === 'allyMode') return { opts: ALLY_MODES, cur: (snap.ally && snap.ally.mode) || 'controle', def: 'controle' };
      if (rowId === 'luckyThemeSession') {
        const cur = (window.FORK_LUCKY_THEME && window.FORK_LUCKY_THEME.state().variant) || 'off';
        return { opts: LUCKY_MODES, cur, def: 'off' };
      }
      if (rowId === 'soundTheme') return { opts: soundThemeOpts(snap.soundPacks), cur: ui.soundTheme || 'xbox', def: 'xbox' };
      if (rowId === 'soundVolume') return { opts: VOL_STEPS, cur: nearestStep(ui.volume, 0.7), def: '0.7' };
      if (rowId === 'bootSound') return { opts: BOOT_SOUNDS, cur: ui.bootSound || 'chime', def: 'chime' };
      if (rowId === 'musicTrack') {
        const curMusic = ({ calm: 'drift', lounge: 'night', chime: 'glow' })[ui.music] || ui.music || 'drift';
        return { opts: musicTrackOpts(), cur: curMusic, def: 'drift' };
      }
      if (rowId === 'musicVolume') return { opts: VOL_STEPS, cur: nearestStep(ui.musicLevel, 0.4), def: '0.4' };
      if (rowId === 'autoLoginProfile') {
        const accs = (snap.profiles && Array.isArray(snap.profiles.accounts)) ? snap.profiles.accounts : [];
        const opts = [['', t('Perguntar toda vez')], ...accs.map(a => [a.id, t('Entrar direto: {nome}', { nome: a.name })])];
        return { opts, cur: (snap.profiles && snap.profiles.autoLogin) || '', def: '' };
      }
      if (rowId === 'audioOut') {
        const outs = (snap.audioOutputs && snap.audioOutputs.length) ? snap.audioOutputs : [['', t('Padrão do Windows')]];
        return { opts: outs, cur: ui.audioOut || '', def: '' };
      }
      return null;
    }
    const buildRows = catId => ROWS().rows(catId, { ui: getCfg().ui || {}, snap, nat: NAT(), spec: selectSpec, optLabel });
    async function saveAch(patch) {
      snap.achSettings = Object.assign({}, snap.achSettings, patch);
      const f = forkApi();
      if (f && f.achievementsSaveSettings) await f.achievementsSaveSettings(patch);
      statusMsg = t('Aviso de conquista salvo.');
    }
    function cycle(optsList, cur, def, dir) {
      const keys = optsList.map(o => o[0]);
      let i = keys.indexOf(cur);
      if (i < 0) i = Math.max(0, keys.indexOf(def));
      return keys[(i + dir + keys.length) % keys.length];
    }
    function applySelectValue(rowId, next) {
      if (rowId === 'language') { if (window.FORK_I18N) window.FORK_I18N.set(next); return true; }
      if (rowId === 'achStyle' || rowId === 'achPosition') {
        saveAch(rowId === 'achStyle' ? { toastStyle: next } : { toastPosition: next }).then(() => { if (back) paint(); }).catch(e => { statusMsg = (e && e.message) || ''; if (back) paint(); });
      } else if (rowId === 'closeAction') {
        snap.closeAction = next;
        saveUiPatch({ closeAction: next });
        statusMsg = t('Preferência salva.');
      } else if (rowId === 'startMode') {
        if (bridge() && bridge().saveStartMode) bridge().saveStartMode(next);
        else saveUiPatch({ startModeFromDesktop: next, startFullscreen: next === 'console' });
        statusMsg = t('Na próxima abertura, o Orbitals inicia em {modo}.', { modo: optLabel(START_MODES, next) });
      } else if (rowId === 'scanEvery') statusMsg = snap.scan.apply(next);
      else if (rowId === 'ringColor') {
        statusMsg = t('Cor do seletor: {cor}.', { cor: ANEL.nome(next) });
        ANEL.salvar(next).catch(e => { console.warn('[fork:console-settings] ringColor:', e && e.message); statusMsg = t('Não foi possível salvar a cor do seletor.'); if (back) paint(); });
      } else if (rowId === 'padButtons') {
        saveUiPatch({ buttons: next });
        shelfCall('setButtons', next);
        if (window.FORK_CONSOLE && window.FORK_CONSOLE.setPadStyle) window.FORK_CONSOLE.setPadStyle(next);
        statusMsg = t('Botões na tela: {estilo}.', { estilo: optLabel(PAD_BUTTONS, next) });
      } else if (rowId === 'padConfirm') {
        saveUiPatch({ confirmButton: next });
        shelfCall('applyUi', { confirmButton: next });
      } else if (rowId === 'padScroll') {
        saveUiPatch({ scrollSpeed: next });
        shelfCall('applyUi', { scrollSpeed: next });
      } else if (rowId === 'allyMode') {
        // a troca no chip leva ~2 s; o controlador junta cliques seguidos e aplica só o último
        if (snap.ally) snap.ally = { ...snap.ally, mode: next };
        statusMsg = t('Analógicos: {modo}.', { modo: optLabel(ALLY_MODES, next) });
        const f = forkApi();
        if (f && f.allySetMode) {
          f.allySetMode(next).then(r => {
            if (r && r.state) snap.ally = r.state;
            if (!r || !r.ok) statusMsg = t('Não foi possível trocar o modo dos analógicos.');
            if (back) paint();
          }).catch(e => { statusMsg = (e && e.message) || t('Não foi possível trocar o modo dos analógicos.'); if (back) paint(); });
        }
      } else if (rowId === 'luckyThemeSession') {
        const apply = lt => {
          if (!lt) return;
          if (next === 'off') lt.deactivate();
          else lt.activate(next, { banner: true, sound: true });
          paint();
        };
        if (window.FORK_LUCKY_THEME) apply(window.FORK_LUCKY_THEME);
        else if (window.FORK_HUB && window.FORK_HUB.ensureLuckyTheme) window.FORK_HUB.ensureLuckyTheme().then(apply);
        statusMsg = next === 'off' ? t('Tema padrão restaurado.') : t('Tema raro {nome} ativado nesta sessão.', { nome: optLabel(LUCKY_MODES, next) });
      } else if (rowId === 'soundTheme') {
        const themes = soundThemeOpts(snap.soundPacks);
        applySoundLive({ sound: true, soundTheme: next });
        if (window.Sound && window.Sound.play) window.Sound.play('open');
        statusMsg = t('Estilo de som: {estilo}.', { estilo: optLabel(themes, next) });
      } else if (rowId === 'soundVolume') {
        applySoundLive({ volume: parseFloat(next) });
        if (window.Sound && window.Sound.play) window.Sound.play('tick', { dir: 1 });
      } else if (rowId === 'bootSound') {
        applySoundLive({ bootSound: next });
        if (next !== 'off' && window.Sound && window.Sound.play) window.Sound.play('boot');
      } else if (rowId === 'musicTrack') {
        const tracks = musicTrackOpts();
        applySoundLive({ music: next });
        statusMsg = next === 'off' ? t('Música de fundo desligada.') : t('Música de fundo: {faixa}.', { faixa: optLabel(tracks, next) });
      } else if (rowId === 'musicVolume') {
        applySoundLive({ musicLevel: parseFloat(next) });
      } else if (rowId === 'autoLoginProfile') {
        const accs = (snap.profiles && Array.isArray(snap.profiles.accounts)) ? snap.profiles.accounts : [];
        if (snap.profiles) snap.profiles.autoLogin = next;
        const f = forkApi();
        if (f && f.profilesSetAutoLogin) {
          f.profilesSetAutoLogin(next).then(v => { if (v) snap.profiles = v; if (back) paint(); }).catch(e => {
            statusMsg = (e && e.message) || t('Não foi possível salvar o perfil ao iniciar.');
            if (back) paint();
          });
        }
        const picked = accs.find(a => a.id === next);
        statusMsg = picked ? t('Na próxima abertura, entra direto com {nome}.', { nome: picked.name }) : t('Na próxima abertura, o Orbitals pergunta qual perfil usar.');
      } else if (rowId === 'audioOut') {
        const outs = (snap.audioOutputs && snap.audioOutputs.length) ? snap.audioOutputs : [['', t('Padrão do Windows')]];
        applySoundLive({ audioOut: next });
        statusMsg = t('Saída de áudio: {nome}.', { nome: optLabel(outs, next) });
      } else {
        return false;
      }
      paint();
      return true;
    }
    function changeSelect(rowId, dir) {
      if (sub && NAT()) { if (NAT().select(sub.id, rowId, dir)) paint(); return true; }
      const spec = selectSpec(rowId);
      if (!spec) return false;
      return applySelectValue(rowId, cycle(spec.opts, spec.cur, spec.def, dir));
    }
    function openPicker(row) {
      const spec = selectSpec(row.id);
      if (!spec || !spec.opts.length) return false;
      const curIdx = Math.max(0, spec.opts.findIndex(o => o[0] === spec.cur));
      picker = { rowId: row.id, title: row.title, sub: row.sub || '', opts: spec.opts, curKey: spec.cur, idx: curIdx };
      paint();
      return true;
    }
    function closePicker() {
      picker = null;
      ANEL.desfazer(); // B devolve a cor de antes da prévia
      paint();
    }
    async function runRowAction(rowId) {
      const f = forkApi();
      const ui = (getCfg().ui) || {};
      const cbCfg = (snap.consoleBoot && snap.consoleBoot.config) || {};
      const updCfg = (snap.updater && snap.updater.config) || {};
      const page = sub ? sub.id : (currentRows().find(r => r.id === rowId) || {}).page; // linha nativa dentro da categoria
      if (page && NAT()) {
        try {
          const res = await NAT().act(page, rowId, () => { if (back) paint(); });
          if (res && typeof res === 'object' && res.openSub) {
            openSub(res.openSub);
            if (res.msg) statusMsg = res.msg;
            if (back) paint();
            return;
          }
          statusMsg = typeof res === 'string' ? res : '';
        }
        catch (e) { statusMsg = (e && e.message) || t('Não foi possível aplicar a alteração. Tente de novo.'); }
        if (back) paint();
        return;
      }
      try {
        const rows = currentRows();
        const row = rows.find(r => r.id === rowId);
        if (row && row.type === 'select' && openPicker(row)) return;
        if (rowId === 'consoleBoot' && f && f.consoleBootSaveConfig) {
          // estado real: config.shellBootEnabled, gravado por consoleBootSaveConfig (o preload não tem a função de alternar)
          await f.consoleBootSaveConfig({ shellBootEnabled: !cbCfg.shellBootEnabled });
          if (f.consoleBootState) snap.consoleBoot = await f.consoleBootState();
        } else if (rowId === 'switchToDesktop') {
          back._fkClose();
          if (window.FORK_HUB && window.FORK_HUB.toggleTheme) window.FORK_HUB.toggleTheme();
          return;
        } else if (rowId === 'openShelf3d') {
          back._fkClose();
          // a estante é da janela do Desktop: a mesma pergunta de Ir para o Modo Desktop e depois o layout
          if (window.FORK_HUB && window.FORK_HUB.toggleTheme) window.FORK_HUB.toggleTheme(() => window.FORK_HUB.setLayout('shelf3d'));
          return;
        } else if (rowId === 'testGuide') {
          back._fkClose();
          if (window.FORK_HUB && window.FORK_HUB.openGuide) window.FORK_HUB.openGuide();
          return;
        } else if (rowId.startsWith('ach:')) {
          const key = rowId.slice(4);
          await saveAch({ [key]: (snap.achSettings || {})[key] === false });
        } else if (rowId === 'achPreview' && f && f.achievementsPreview) {
          await f.achievementsPreview('gold', snap.achSettings || {});
        } else if (rowId.startsWith('rel:')) {
          if (window.FORK_UPDATER && window.FORK_UPDATER.showReleaseNotes) { await window.FORK_UPDATER.showReleaseNotes(rowId.slice(4)); return; }
          statusMsg = t('Registro de alterações indisponível no momento.');
        } else if (rowId === 'relMais') {
          snap.changelogLimit = (snap.changelogLimit || 10) + 12;
        } else if (rowId === 'checkOnStartup' && f && f.updaterSaveConfig) {
          const r = await f.updaterSaveConfig({ checkOnStartup: updCfg.checkOnStartup === false });
          if (snap.updater && r && r.config) snap.updater.config = r.config;
        } else if (rowId === 'nightling' && f && f.updaterSaveConfig) {
          const r = await f.updaterSaveConfig({ nightling: updCfg.nightling !== true });
          if (snap.updater && r && r.config) snap.updater.config = r.config;
        } else if (rowId === 'checkUpdateNow') {
          if (!f || !f.updaterCheck) {
            statusMsg = t('Verificação de atualizações indisponível aqui.');
          } else {
            statusMsg = t('Procurando atualizações…');
            paint();
            const r = await f.updaterCheck({ force: true });
            if (r && r.hasUpdate) {
              statusMsg = t('Versão nova disponível: v{v}.', { v: r.latestVersion });
              if (window.FORK_UPDATER && window.FORK_UPDATER.openModal) {
                back._fkClose();
                window.FORK_UPDATER.openModal({ checkNow: false });
                return;
              }
            } else {
              statusMsg = (r && r.error) ? t('Não deu para procurar: {erro}', { erro: r.error }) : t('Você já está na última versão.');
            }
          }
        } else if (rowId === 'createShortcuts') {
          if (!snap.shortcuts || !snap.shortcuts.available || !f || !f.shortcutsCreate) {
            statusMsg = t('Disponível apenas na versão instalada em pasta.');
          } else {
            if (busyShortcuts) return;
            busyShortcuts = true;
            statusMsg = t('Criando os atalhos…');
            paint();
            try {
              const r = await f.shortcutsCreate();
              statusMsg = (r && r.msg) || t('Atalhos criados na Área de Trabalho e no Menu Iniciar.');
              if (f.shortcutsState) snap.shortcuts = await f.shortcutsState();
            } catch (e) {
              console.warn('[fork:console-settings] shortcuts:', e && e.message);
              statusMsg = t('Não deu para criar os atalhos. Veja o log do app.');
            } finally { busyShortcuts = false; }
          }
        } else if (rowId === 'redoOnboarding' && f && f.onboardingRestart) {
          await f.onboardingRestart();
          back._fkClose();
          if (window.FORK_HUB && window.FORK_HUB.startOnboarding) window.FORK_HUB.startOnboarding();
        } else if (rowId === 'openTour') {
          const launchTour = () => { if (window.FORK_ONBOARDING_TOUR) window.FORK_ONBOARDING_TOUR.openModal(); };
          if (window.FORK_ONBOARDING_TOUR) launchTour();
          else {
            const s = document.createElement('script');
            s.src = 'fork/onboarding/onboarding-tour.js';
            s.onload = launchTour;
            document.head.appendChild(s);
          }
        } else if (rowId === 'openChecklist') {
          if (window.FORK_HUB && window.FORK_HUB.openOnboardingChecklist) {
            window.FORK_HUB.openOnboardingChecklist({
              openSettings: (_sec, cat) => {
                if (cat) {
                  const ci = ROWS().indexOf(cat);
                  if (ci >= 0) { level = 2; catIdx = ci; rowIdx = 0; zone = 'rows'; paint(); }
                }
              }
            });
          }
          return;
        } else if (rowId === 'quitOrbitals') {
          back._fkClose();
          if (window.FORK_HUB && window.FORK_HUB.confirmQuit) window.FORK_HUB.confirmQuit();
          else if (window.boxshelf && window.boxshelf.quit) window.boxshelf.quit();
        } else if (rowId === 'openAdvanced') { openUpstreamPage(''); return; }
        else if (rowId === 'scanNow' || rowId === 'scanLog') { snap.scan.act(rowId); return; }
        else if (rowId === 'openLocalScan' || rowId === 'openLibLogs') {
          if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) { back._fkClose(); window.FORK_LOCAL_LIB.openModal(rowId === 'openLibLogs' ? 'history' : 'scan'); return; }
          statusMsg = t('Gerenciador de jogos locais indisponível no momento.');
        } else if (rowId === 'toggleLib3d') saveUiPatch({ lib3d: ui.lib3d === false });
        else if (rowId === 'toggleRepackTab') saveUiPatch({ repackTab: ui.repackTab === false });
        // [FORK] abertura por plataforma: liga a cena e já a busca, para a próxima abertura não esperar o download
        else if (rowId === 'toggleBootAnim') {
          const next = ui.bootAnim !== true;
          saveUiPatch({ bootAnim: next });
          if (next && window.FORK_HUB && window.FORK_HUB.preloadBootAnim) window.FORK_HUB.preloadBootAnim();
          statusMsg = next ? t('Abertura por plataforma ligada: o próximo jogo abre no console dele.') : t('Abertura por plataforma desligada: volta o slide de sempre.');
        }
        else if (rowId === 'openConsoles') { openSub('library'); return; }
        else if (rowId === 'cloudSyncNow') {
          if (!f || !f.hubSync) { statusMsg = t('Sincronização na nuvem indisponível aqui.'); }
          else if (!snap.hub || !snap.hub.hasKey) { statusMsg = t('Entre na sua conta primeiro para sincronizar.'); }
          else {
            statusMsg = t('Sincronizando…');
            paint();
            const r = await f.hubSync({ full: false });
            await loadSnapshot();
            const p = r && r.push, l = r && r.pull;
            const sp = { s: (p && p.sentSessions) || 0, r: (l && l.added) || 0 };
            const sOk = !!(p && p.ok), rOk = !!(l && l.ok);
            statusMsg = (r && r.ok)
              ? (sOk && rOk ? t('Sincronizado: {s} sessões enviadas, {r} recebidas.', sp)
                : sOk ? t('Sincronizado: {s} sessões enviadas, recebimento feito.', sp)
                : rOk ? t('Sincronizado: envio feito, {r} recebidas.', sp)
                : t('Sincronizado: envio feito, recebimento feito.'))
              : ((p && p.error) || (l && l.error) || t('Não deu para sincronizar. Confira a conexão e tente de novo.'));
          }
        } else if (rowId === 'cloudLogin') {
          openCloudLogin(async res => {
            await loadSnapshot();
            statusMsg = t('Aparelho vinculado como "{nome}".', { nome: (res && res.nome) || t('este aparelho') });
            if (back) paint();
          });
          return;
        } else if (rowId === 'switchAccount') {
          const openAcc = window.FORK_ACCOUNTS_OPEN || (window.FORK_ACCOUNTS && window.FORK_ACCOUNTS.openPicker);
          if (openAcc) { back._fkClose(); openAcc(); return; }
          statusMsg = t('Troca de perfil indisponível no momento.');
        } else if (rowId === 'openAchNotify') { openAchNotify(); return; }
        else if (rowId === 'toggleDiscord' && f && f.discordSetConfig) {
          const r = await f.discordSetConfig({ enabled: !(snap.discord && snap.discord.enabled) });
          if (r) snap.discord = r;
        } else if (rowId === 'openHubCloud') { openUpstreamPage('hubcloud'); return; }
        else if (rowId === 'openDisplay') { openUpstreamPage('display'); return; }
        else if (rowId === 'toggleSound') {
          const next = ui.sound === false;
          applySoundLive({ sound: next });
          if (next && window.Sound && window.Sound.play) window.Sound.play('open');
        }
        else if (rowId === 'importSoundPack') {
          const bs = window.boxshelf || null;
          if (!bs || typeof bs.soundPackPick !== 'function') {
            statusMsg = t('Importação de pacote de som indisponível aqui.');
            return;
          }
          const pack = await bs.soundPackPick('folder');
          if (pack && pack.id) {
            if (typeof bs.soundPacks === 'function') {
              const packs = await bs.soundPacks().catch(() => null);
              if (Array.isArray(packs)) snap.soundPacks = packs;
            }
            const next = 'pack:' + pack.id;
            applySoundLive({ sound: true, soundTheme: next });
            if (window.Sound && window.Sound.play) window.Sound.play('open');
            statusMsg = t('Pacote de som "{nome}" importado e ativado.', { nome: pack.name || pack.id });
          }
        }
        else if (rowId === 'toggleMuseumRoom') {
          applySoundLive({ museumRoom: ui.museumRoom === false });
        }
        else if (rowId === 'toggleReducedMotion') {
          const next = !ui.reducedMotion;
          saveUiPatch({ reducedMotion: next });
          if (window.FORK_HUB && window.FORK_HUB.applyReducedMotion) window.FORK_HUB.applyReducedMotion(next);
          else if (typeof document !== 'undefined' && document.documentElement) document.documentElement.dataset.reducedMotion = next ? '1' : '0';
          statusMsg = next ? t('Animações reduzidas ativadas.') : t('Animações completas ativadas.');
        } else if (rowId === 'toggleLuckyTheme') {
          const next = ui.luckyThemeEnabled === false;
          saveUiPatch({ luckyThemeEnabled: next });
          statusMsg = next ? t('Evento raro no login ligado.') : t('Evento raro no login desligado.');
        }
        else if (rowId === 'padRumble') saveUiPatch({ rumble: ui.rumble === false });
        else if (rowId === 'padHomeMenu') saveUiPatch({ homeMenu: ui.homeMenu === false });
        else if (rowId === 'padQuitCombo') saveUiPatch({ quitCombo: ui.quitCombo === false });
        else if (rowId === 'configGuideBtn') {
          if (window.FORK_HUB && window.FORK_HUB.openGuideButtonModal) window.FORK_HUB.openGuideButtonModal();
        }
        else if (rowId === 'openEmuHotkeys') {
          if (window.FORK_EMU_HOTKEYS && window.FORK_EMU_HOTKEYS.openModal) window.FORK_EMU_HOTKEYS.openModal();
        }
        else if (rowId === 'toggleR3Guide' && f && f.guideSetConfig) {
          const r = await f.guideSetConfig({ holdR3ToOpen: (snap.guide || {}).holdR3ToOpen === false });
          if (r && r.config) snap.guide = r.config;
        } else if (rowId === 'toggleBoost' && f && f.consoleBootSaveConfig) {
          await f.consoleBootSaveConfig({ gameBoostEnabled: cbCfg.gameBoostEnabled === false });
          if (f.consoleBootState) snap.consoleBoot = await f.consoleBootState();
        } else if (rowId === 'openPadAudio') { openUpstreamPage('pad'); return; }
        else if (rowId === 'openMemCard') {
          if (window.FORK_HUB && window.FORK_HUB.openTool) { back._fkClose(); window.FORK_HUB.openTool('memcard'); return; }
          statusMsg = t('Memory Card indisponível no momento.');
        }
        else if (rowId === 'toggleCapOrganize' && f && f.capturesSaveConfig) {
          const next = (snap.captures || {}).organizeOnStartup === false;
          const r = await f.capturesSaveConfig({ organizeOnStartup: next });
          snap.captures = (r && r.config) || Object.assign({}, snap.captures, { organizeOnStartup: next });
        } else if (rowId === 'capDest' && f && f.capturesPickFolder && f.capturesSaveConfig) {
          const p = await f.capturesPickFolder(t('Escolher a pasta das capturas'));
          const dir = typeof p === 'string' ? p : p && (p.path || p.folder);
          if (dir) {
            const r = await f.capturesSaveConfig({ destinationFolder: dir });
            snap.captures = (r && r.config) || Object.assign({}, snap.captures, { destinationFolder: dir });
            statusMsg = t('Pasta das capturas salva.');
          }
        } else if (rowId === 'steamDlRefresh') {
          statusMsg = t('Atualizando os jogos da Steam…');
          paint();
          if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads) {
            await window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads();
          } else {
            if (f && f.steamDownloadsState) await f.steamDownloadsState({ force: true }).catch(() => null);
            if (f && f.steamDownloadsRefreshOwned) await f.steamDownloadsRefreshOwned({ force: true }).catch(() => null);
            if (window.Shelf && window.Shelf.refresh) await window.Shelf.refresh(true).catch(() => null);
          }
          statusMsg = t('Jogos da Steam atualizados.');
        } else if (rowId === 'steamDlOpen') {
          if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.openPage) { back._fkClose(); window.FORK_STEAM_DOWNLOADS.openPage(); return; }
          statusMsg = t('Downloads da Steam indisponível no momento.');
        } else if (rowId === 'openMusic') {
          if (window.FORK_MUSIC_HUB && window.FORK_MUSIC_HUB.openPage) { back._fkClose(); window.FORK_MUSIC_HUB.openPage(); return; }
          statusMsg = t('Atalho de música indisponível no momento.');
        }
      } catch (e) {
        statusMsg = (e && e.message) || t('Não foi possível aplicar a alteração. Tente de novo.');
      }
      if (back) paint();
    }
    let sub = null; // { id, rowIdx, parent }: tela nativa aberta dentro da categoria (console-settings-native.js)
    const NAT = () => window.FORK_CONSOLE_SETTINGS_NATIVE || null;
    function rowsNow() { return sub && NAT() ? NAT().rows(sub.id) : buildRows(CATS[catIdx].id); }
    function currentRows() { return rowsNow(); }
    function openSub(id) { if (!NAT()) { openUpstreamPage(id === 'library' ? 'consoles' : id); return; } sub = { id, rowIdx, parent: sub }; rowIdx = 0; zone = 'rows'; statusMsg = ''; paint(); }
    function closeSub() { rowIdx = sub ? sub.rowIdx : 0; sub = sub && sub.parent ? sub.parent : null; statusMsg = ''; paint(); }
    function setCategory(i) {
      catIdx = (i + CATS.length) % CATS.length;
      rowIdx = 0;
      statusMsg = '';
      paint();
    }
    function enterCategory(i) {
      catIdx = (i + CATS.length) % CATS.length;
      level = 2;
      zone = 'rows';
      rowIdx = 0;
      statusMsg = '';
      paint();
    }
    function handleAction(act) {
      if (picker) {
        const len = picker.opts.length;
        if (act === 'down') { picker.idx = (picker.idx + 1) % len; syncFocus(true); return true; }
        if (act === 'up') { picker.idx = (picker.idx - 1 + len) % len; syncFocus(true); return true; }
        if (act === 'ok') {
          const picked = picker.opts[picker.idx];
          const rowId = picker.rowId;
          picker = null;
          if (picked) applySelectValue(rowId, picked[0]);
          else paint();
          return true;
        }
        if (act === 'back' || act === 'left') { closePicker(); return true; }
        return true;
      }
      if (level === 1) {
        if (act === 'down') { catIdx = (catIdx + 1) % CATS.length; syncFocus(true); return true; }
        if (act === 'up') { catIdx = (catIdx - 1 + CATS.length) % CATS.length; syncFocus(true); return true; }
        if (act === 'ok' || act === 'right') { enterCategory(catIdx); return true; }
        if (act === 'back') { if (back && back._fkClose) back._fkClose(); return true; }
        return true;
      }
      const rows = currentRows();
      if (act === 'back') {
        if (sub) { closeSub(); return true; }
        if (startedAtL1) { level = 1; statusMsg = ''; paint(); return true; }
        if (back && back._fkClose) back._fkClose();
        return true;
      }
      if (sub && (act === 'lb' || act === 'rb')) return true;
      if (sub && act === 'left' && !(rows[rowIdx] && rows[rowIdx].type === 'select')) { closeSub(); return true; }
      if (act === 'lb') { setCategory(catIdx - 1); return true; }
      if (act === 'rb') { setCategory(catIdx + 1); return true; }
      if (zone === 'cats') {
        if (act === 'up') { setCategory(catIdx - 1); return true; }
        if (act === 'down') { setCategory(catIdx + 1); return true; }
        if (act === 'right' || act === 'ok') { if (rows.length) { zone = 'rows'; rowIdx = 0; paint(); } return true; }
        if (act === 'left' && startedAtL1) { level = 1; statusMsg = ''; paint(); return true; }
        return act === 'left';
      }
      const row = rows[rowIdx];
      if (act === 'down') { rowIdx = (rowIdx + 1) % rows.length; syncFocus(true); return true; }
      if (act === 'up') { rowIdx = (rowIdx - 1 + rows.length) % rows.length; syncFocus(true); return true; }
      if ((act === 'left' || act === 'right') && row && row.type === 'select') { changeSelect(row.id, act === 'left' ? -1 : 1); return true; }
      if (act === 'left') { zone = 'cats'; paint(); return true; }
      if (act === 'right') return true;
      if (act === 'ok') { if (row) runRowAction(row.id); return true; }
      return false;
    }
    // Cada redesenho recria as linhas, e o mouse parado em cima de uma delas dispara mouseenter: só o que andou muda o foco.
    let mouse = '';
    function moved(e) { const at = `${e.screenX},${e.screenY}`, andou = !!mouse && mouse !== at; mouse = at; return andou; }
    function syncFocus(scroll) {
      if (!back) return;
      if (picker) {
        const optsEls = [...back.querySelectorAll('[data-cs-opt]')];
        picker.idx = Math.max(0, Math.min(optsEls.length - 1, picker.idx));
        optsEls.forEach((el, i) => el.classList.toggle('fk-pad-focus', i === picker.idx));
        if (picker.rowId === 'ringColor') ANEL.experimentar(picker.opts[picker.idx][0]);
        if (scroll && optsEls[picker.idx]) { try { optsEls[picker.idx].scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } }
        const foot = back.querySelector('[data-cs-foot]');
        if (foot) setFoot(foot, footHtml(null));
        return;
      }
      if (level === 1) {
        const l1Els = [...back.querySelectorAll('[data-cs-l1]')];
        l1Els.forEach((el, i) => el.classList.toggle('fk-pad-focus', i === catIdx));
        if (scroll && l1Els[catIdx]) { try { l1Els[catIdx].scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } }
        const foot = back.querySelector('[data-cs-foot]');
        if (foot) setFoot(foot, footHtml(null));
        return;
      }
      const rowsEls = [...back.querySelectorAll('[data-cs-row]')];
      rowIdx = Math.max(0, Math.min(rowsEls.length - 1, rowIdx));
      rowsEls.forEach((el, i) => el.classList.toggle('fk-pad-focus', zone === 'rows' && i === rowIdx));
      back.querySelectorAll('[data-cs-cat]').forEach((el, i) => el.classList.toggle('fk-pad-focus', zone === 'cats' && i === catIdx));
      const cur = zone === 'rows' ? rowsEls[rowIdx] : null;
      if (scroll && cur) { try { cur.scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } }
      const foot = back.querySelector('[data-cs-foot]');
      if (foot) setFoot(foot, footHtml(zone === 'rows' ? currentRows()[rowIdx] : null));
    }
    // o rodapé só é reescrito quando muda: andar entre linhas do mesmo tipo não refaz os glifos a cada passo
    function setFoot(foot, html) { if (foot._fkHtml !== html) { foot._fkHtml = html; foot.innerHTML = html; } }
    function footHtml(row) {
      return PS5() && PS5().footHtml ? PS5().footHtml({ picker, level, zone, sub, verb: VERB }, row, esc, t, ICONS) : '';
    }
    function controlHtml(r) {
      if (r.type === 'toggle') {
        return `<span class="fkcs-ctl"><span class="fkcs-state">${r.on ? t('Ligado') : t('Desligado')}</span><span class="fkcs-switch${r.on ? ' is-on' : ''}" aria-hidden="true"><span></span></span></span>`;
      }
      if (r.type === 'select') {
        const badge = optionBadgeHtml(r.id, r.key, true);
        return `<span class="fkcs-ctl fkcs-select">${badge}<span class="fkcs-sel-val">${esc(r.val)}</span><span class="fkcs-chev" aria-hidden="true">›</span></span>`;
      }
      if (r.type === 'action') return `<span class="fkcs-ctl"><span class="fkcs-btn">${esc(r.btn)}</span></span>`;
      if (r.type === 'note') return '';
      return `<span class="fkcs-ctl">${r.val ? `<span class="fkcs-link-val">${esc(r.val)}</span>` : ''}<span class="fkcs-chev" aria-hidden="true">›</span></span>`;
    }
    function accountCardHtml() {
      return PS5() && PS5().accountCardHtml ? PS5().accountCardHtml(snap, activeProfile(), timeAgo, esc, t) : '';
    }
    function pickerHtml() { return PS5() && PS5().pickerHtml ? PS5().pickerHtml(picker, esc, t) : ''; }
    function paint() {
      if (!back) return;
      const cat = CATS[catIdx];
      const rows = rowsNow();
      if (level === 2) loadExtra(cat.id);
      if (level === 2 && !rows.length) zone = 'cats';
      const subTitle = sub && NAT() ? ((NAT().pageTitle ? NAT().pageTitle(sub.id) : NAT().PAGES[sub.id]) || '') : '';
      const heading = level === 1 ? t('Configurações') : (subTitle || cat.name);
      const crumbText = level === 1 ? '' : (subTitle ? `${t('Configurações')} › ${cat.name}` : t('Configurações'));
      back.innerHTML = `
        <div class="fkcs-shell fkcs-panel" role="dialog" aria-modal="true" aria-label="${esc(t('Configurações'))}">
          <header class="fkcs-head">
            <div class="fkcs-title-wrap">
              ${crumbText ? `<div class="fkcs-crumb">${esc(crumbText)}</div>` : ''}
              <h1 class="fkcs-title">${esc(heading)}</h1>
            </div>
          </header>
          ${level === 1
            ? (PS5() && PS5().l1Html ? PS5().l1Html(CATS, catIdx, catMeta, esc, t) : '')
            : `
          <div class="fkcs-body">
            <nav class="fkcs-cats" aria-label="${esc(t('Categorias'))}">
              ${CATS.map((c, i) => `
                <button type="button" class="fkcs-cat${i === catIdx ? ' is-active' : ''}" data-cs-cat="${i}" aria-current="${i === catIdx ? 'true' : 'false'}">
                  <span class="fkcs-cat-ico" aria-hidden="true">${c.icon}</span>
                  <span class="fkcs-cat-name">${esc(c.name)}</span>
                </button>`).join('')}
            </nav>
            <div class="fkcs-list fk-modal-body" aria-label="${esc(cat.name)}">
              ${cat.id === 'profiles' && !sub ? accountCardHtml() : ''}
              ${rows.map((r, i) => `
                ${r.section ? `<div class="fkcs-sec">${esc(r.section)}</div>` : ''}
                <button type="button" class="fkcs-row" data-cs-row="${i}" data-cfg="${esc(r.cfg || r.id)}"${r.type === 'toggle' ? ` role="switch" aria-checked="${r.on ? 'true' : 'false'}"` : ''}>
                  ${r.emblem ? r.emblem : ''}
                  <span class="fkcs-row-main">
                    <span class="fkcs-row-title">${esc(r.title)}</span>
                    ${r.sub ? `<span class="fkcs-row-sub">${esc(r.sub)}</span>` : ''}
                  </span>
                  ${controlHtml(r)}
                </button>`).join('')}
            </div>
          </div>`}
          <div class="fkcs-status" aria-live="polite">${statusMsg ? esc(statusMsg) : ''}</div>
          <footer class="fkcs-foot" data-cs-foot></footer>
          ${pickerHtml()}
        </div>`;
      back.querySelectorAll('[data-cs-l1]').forEach(btn => {
        const i = +btn.dataset.csL1;
        btn.addEventListener('mouseenter', e => { if (moved(e) && !picker && level === 1) { catIdx = i; syncFocus(false); } });
        btn.addEventListener('click', () => enterCategory(i));
      });
      back.querySelectorAll('[data-cs-cat]').forEach(btn => {
        btn.addEventListener('click', () => { zone = 'cats'; setCategory(+btn.dataset.csCat); });
      });
      back.querySelectorAll('[data-cs-row]').forEach(btn => {
        const i = +btn.dataset.csRow;
        btn.addEventListener('mouseenter', e => { if (!moved(e) || picker) return; zone = 'rows'; rowIdx = i; syncFocus(false); });
        btn.addEventListener('click', () => {
          if (picker) return;
          zone = 'rows'; rowIdx = i;
          const r = rows[i];
          if (r) runRowAction(r.id);
        });
      });
      const pBg = back.querySelector('[data-cs-picker-bg]');
      if (pBg) {
        pBg.addEventListener('click', ev => { if (ev.target === pBg) closePicker(); });
        back.querySelectorAll('[data-cs-opt]').forEach(btn => {
          const i = +btn.dataset.csOpt;
          btn.addEventListener('mouseenter', e => { if (moved(e) && picker) { picker.idx = i; syncFocus(false); } });
          btn.addEventListener('click', () => {
            if (!picker) return;
            const picked = picker.opts[i];
            const rowId = picker.rowId;
            picker = null;
            if (picked) applySelectValue(rowId, picked[0]);
            else paint();
          });
        });
      }
      armStatus();
      syncFocus(true);
    }
    // o aviso some sozinho; "Procurando…" fica até a resposta chegar
    function armStatus() {
      if (statusMsg === statusShown) return;
      statusShown = statusMsg;
      clearTimeout(statusTimer);
      if (!statusMsg) return;
      if (/…$/.test(statusMsg)) return;
      statusTimer = setTimeout(() => {
        statusMsg = statusShown = '';
        const cur = back && back.querySelector('.fkcs-status');
        if (cur) cur.textContent = '';
      }, 5000);
    }
    back = window.FORK_MODAL.open({
      id: 'fkConsoleSettings',
      className: 'fkcs-backdrop',
      ariaLabel: t('Configurações'),
      html: '<div class="fkcs-shell fkcs-panel"></div>',
      onAction: handleAction,
      onClose: () => { clearTimeout(statusTimer); ANEL.desfazer(); back = null; }
    });
    paint();
    loadSnapshot();
    openPanel = back;
    return back;
  }
  window.FORK_CONSOLE_SETTINGS = { open };
})();
