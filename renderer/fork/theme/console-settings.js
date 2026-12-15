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

  const SV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
  const ICONS = {
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    library: SV + '<path d="M16 6l4 14M12 6v14M8 8v12M4 4v16"/></svg>',
    cloud: SV + '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
    display: SV + '<rect x="2" y="4" width="13" height="10" rx="2"/><path d="M6 18h5M8.5 14v4"/><rect x="17" y="4" width="5" height="14" rx="1.5"/><circle cx="19.5" cy="13" r="1.2"/></svg>',
    sound: SV + '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    pad: SV + '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.32 5H6.68a4 4 0 0 0-3.98 3.59l-.6 6.06A3 3 0 0 0 5.08 18c1.04 0 1.92-.62 2.4-1.5L8.5 15h7l1.02 1.5c.48.88 1.36 1.5 2.4 1.5a3 3 0 0 0 2.98-3.35l-.6-6.06A4 4 0 0 0 17.32 5z"/></svg>',
    saves: SV + '<path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h8V4M8 14h8v7H8z"/></svg>',
    updown: SV + '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></svg>',
    check: SV + '<path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    modeConsole: SV + '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    modeDesktop: SV + '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/></svg>',
    padAuto: SV + '<circle cx="12" cy="12" r="8"/><path d="M9.5 12.2l1.8 1.8 3.6-4"/></svg>',
    padPS: '<svg viewBox="0 0 30 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 6l5 5M9 6l-5 5" stroke="#7ab8ff"/><circle cx="15" cy="10" r="3" stroke="#ff8a80"/><rect x="21" y="7" width="5.5" height="5.5" rx="0.6" stroke="#d8a0ff"/></svg>',
    padXbox: '<svg viewBox="0 0 30 20" fill="none" stroke-width="1.5"><circle cx="7" cy="10" r="3.4" stroke="#5bd16a"/><circle cx="15" cy="10" r="3.4" stroke="#ef5350"/><circle cx="23" cy="10" r="3.4" stroke="#4f9bff"/></svg>',
    padNin: '<svg viewBox="0 0 30 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="9" height="12" rx="3"/><rect x="18" y="4" width="9" height="12" rx="3"/><circle cx="7.5" cy="8.5" r="1" fill="currentColor"/><circle cx="22.5" cy="11.5" r="1" fill="currentColor"/></svg>',
    btnBottom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="5.5" r="2.2" opacity="0.35"/><circle cx="18.5" cy="12" r="2.2" opacity="0.35"/><circle cx="5.5" cy="12" r="2.2" opacity="0.35"/><circle cx="12" cy="18.5" r="2.8" fill="currentColor"/></svg>',
    btnRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="5.5" r="2.2" opacity="0.35"/><circle cx="18.5" cy="12" r="2.8" fill="currentColor"/><circle cx="5.5" cy="12" r="2.2" opacity="0.35"/><circle cx="12" cy="18.5" r="2.2" opacity="0.35"/></svg>',
    spdSlow: '<svg viewBox="0 0 24 20" fill="currentColor"><rect x="3" y="12" width="4" height="6" rx="1"/><rect x="10" y="8" width="4" height="10" rx="1" opacity="0.22"/><rect x="17" y="4" width="4" height="14" rx="1" opacity="0.22"/></svg>',
    spdMed: '<svg viewBox="0 0 24 20" fill="currentColor"><rect x="3" y="12" width="4" height="6" rx="1"/><rect x="10" y="8" width="4" height="10" rx="1"/><rect x="17" y="4" width="4" height="14" rx="1" opacity="0.22"/></svg>',
    spdFast: '<svg viewBox="0 0 24 20" fill="currentColor"><rect x="3" y="12" width="4" height="6" rx="1"/><rect x="10" y="8" width="4" height="10" rx="1"/><rect x="17" y="4" width="4" height="14" rx="1"/></svg>',
    music: SV + '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    user: SV + '<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    globe: SV + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>'
  };

  // Bandeiras vetoriais (zero emojis, conforme guia.md) para o seletor de idioma
  const FLAGS = {
    pt: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#009b3a"/><polygon points="15,2.5 26.5,10 15,17.5 3.5,10" fill="#ffdf00"/><circle cx="15" cy="10" r="4.2" fill="#002776"/><path d="M11.2 9.2c2.5-.8 5.4-.4 7.6 1.1" fill="none" stroke="#fff" stroke-width="0.9"/></svg>',
    'pt-br': '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#009b3a"/><polygon points="15,2.5 26.5,10 15,17.5 3.5,10" fill="#ffdf00"/><circle cx="15" cy="10" r="4.2" fill="#002776"/><path d="M11.2 9.2c2.5-.8 5.4-.4 7.6 1.1" fill="none" stroke="#fff" stroke-width="0.9"/></svg>',
    en: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#b22234"/><path d="M0 3h30M0 6.5h30M0 10h30M0 13.5h30M0 17h30" stroke="#fff" stroke-width="1.6"/><rect width="13.5" height="10.8" fill="#3c3b6e"/><g fill="#fff"><circle cx="2.5" cy="2.5" r="0.7"/><circle cx="6.5" cy="2.5" r="0.7"/><circle cx="10.5" cy="2.5" r="0.7"/><circle cx="4.5" cy="5.4" r="0.7"/><circle cx="8.5" cy="5.4" r="0.7"/><circle cx="2.5" cy="8.2" r="0.7"/><circle cx="6.5" cy="8.2" r="0.7"/><circle cx="10.5" cy="8.2" r="0.7"/></g></svg>',
    es: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/><rect x="6" y="7.5" width="3.2" height="5" rx="0.8" fill="#aa151b"/></svg>',
    fr: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ed2939"/></svg>',
    de: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#111"/><rect y="6.7" width="30" height="6.7" fill="#dd0000"/><rect y="13.3" width="30" height="6.7" fill="#ffce00"/></svg>',
    it: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ce2b37"/></svg>',
    ja: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5.5" fill="#bc002d"/></svg>'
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

  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // [FORK] idioma: util/i18n.js
  const PAD_BUTTONS = [['auto', t('Do meu controle')], ['xbox', 'Xbox (A B X Y)'], ['ps', 'PlayStation (✕ ○ □ △)'], ['nintendo', 'Nintendo Switch (B A Y X)']];
  const PAD_CONFIRM = [['auto', t('Do meu controle')], ['a', t('Botão de baixo')], ['b', t('Botão da direita')]];
  const PAD_SCROLL = [['relaxed', t('Tranquila')], ['normal', t('Normal')], ['fast', t('Rápida')]];
  const LANGS = () => (window.FORK_I18N ? window.FORK_I18N.langs() : [{ id: 'pt', name: 'Português (Brasil)' }]).map(l => [l.id, l.name]);
  const curLang = () => window.FORK_I18N ? window.FORK_I18N.current() : 'pt';
  const START_MODES = [['console', t('Modo Console')], ['desktop', t('Modo Desktop')]];
  const LUCKY_MODES = [['off', t('Padrão')], ['aureum', 'Aureum Rift'], ['matrix', 'Matrix Terminal']];
  const VOL_STEPS = [['0.1', '10%'], ['0.2', '20%'], ['0.3', '30%'], ['0.4', '40%'], ['0.5', '50%'], ['0.6', '60%'], ['0.7', '70%'], ['0.8', '80%'], ['0.9', '90%'], ['1', '100%']];
  const BOOT_SOUNDS = [['chime', 'Chime'], ['bloom', 'Bloom'], ['spark', 'Spark'], ['hush', 'Hush'], ['off', t('Desligado')]];

  function soundThemeOpts() {
    if (window.Sound && window.Sound.choices) {
      const list = window.Sound.choices().filter(c => c && c.ready !== false).map(c => [c.id, c.name]);
      if (list.length) return list;
    }
    return [['xbox', 'Console (Xbox)'], ['aero', 'Aero'], ['instrument', t('Instrumento')], ['disc', 'Disc-era'], ['handheld', 'Handheld'], ['living', 'Living room']];
  }

  function musicTrackOpts() {
    const base = [['drift', 'Drift'], ['night', 'Night'], ['glow', 'Glow']];
    if (window.boxshelf && window.boxshelf.musicList) base.push(['mine', t('Sua música')]);
    base.push(['off', t('Desligada')]);
    return base;
  }

  function nearestStep(val, def) {
    const n = typeof val === 'number' && isFinite(val) ? val : def;
    let best = VOL_STEPS[0][0], bestD = Infinity;
    for (const [k] of VOL_STEPS) {
      const d = Math.abs(parseFloat(k) - n);
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }

  function applySoundLive(patch) {
    if (bridge() && bridge().applySound) {
      bridge().applySound(patch);
      return;
    }
    saveUiPatch(patch);
    if (window.Sound) {
      const s = {};
      if ('sound' in patch) s.enabled = patch.sound !== false;
      if ('soundTheme' in patch) s.theme = patch.soundTheme || 'xbox';
      if ('volume' in patch) s.volume = patch.volume;
      if ('bootSound' in patch) s.boot = patch.bootSound;
      if (Object.keys(s).length) window.Sound.set(s);
      if ('music' in patch || 'musicLevel' in patch || 'sound' in patch) {
        const ui = (getCfg().ui) || {};
        const tr = ui.music || 'drift';
        const lv = typeof ui.musicLevel === 'number' ? ui.musicLevel : 0.4;
        if (ui.sound === false || tr === 'off' || lv <= 0) window.Sound.ambientStop();
        else window.Sound.ambientStart({ track: tr, level: lv });
      }
    }
  }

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

  function optionBadgeHtml(rowId, key, sm) {
    const sz = sm ? ' is-sm' : '';
    const k = String(key == null ? '' : key).toLowerCase();
    if (rowId === 'language') {
      const svg = FLAGS[k] || FLAGS[k.split('-')[0]];
      return svg
        ? `<span class="fkcs-flag${sz}" aria-hidden="true">${svg}</span>`
        : `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.globe}</span>`;
    }
    if (rowId === 'startMode') {
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${k === 'desktop' ? ICONS.modeDesktop : ICONS.modeConsole}</span>`;
    }
    if (rowId === 'padButtons') {
      const m = { auto: ICONS.padAuto, ps: ICONS.padPS, xbox: ICONS.padXbox, nintendo: ICONS.padNin };
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${m[k] || ICONS.pad}</span>`;
    }
    if (rowId === 'padConfirm') {
      const m = { auto: ICONS.padAuto, a: ICONS.btnBottom, b: ICONS.btnRight };
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${m[k] || ICONS.pad}</span>`;
    }
    if (rowId === 'padScroll') {
      const m = { relaxed: ICONS.spdSlow, normal: ICONS.spdMed, fast: ICONS.spdFast };
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${m[k] || ICONS.spdMed}</span>`;
    }
    if (rowId === 'luckyThemeSession') {
      const sw = {
        off: 'linear-gradient(135deg, #3c3a37 0%, #12151c 100%)',
        aureum: 'linear-gradient(135deg, #e5b85c 0%, #3a2b12 100%)',
        matrix: 'linear-gradient(135deg, #3ed480 0%, #0d2a1b 100%)'
      };
      return `<span class="fkcs-swatch${sz}" style="background:${sw[k] || sw.off}" aria-hidden="true"></span>`;
    }
    if (rowId === 'soundVolume' || rowId === 'musicVolume') {
      const n = parseFloat(k);
      const ic = n <= 0.35 ? ICONS.spdSlow : n <= 0.7 ? ICONS.spdMed : ICONS.spdFast;
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ic}</span>`;
    }
    if (rowId === 'soundTheme' || rowId === 'bootSound' || rowId === 'audioOut') {
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.sound}</span>`;
    }
    if (rowId === 'musicTrack') {
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.music}</span>`;
    }
    if (rowId === 'autoLoginProfile') {
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.user}</span>`;
    }
    return '';
  }

  function optionHintText(rowId, key) {
    if (rowId === 'startMode') return key === 'desktop' ? t('Janela para mouse e teclado') : t('Tela cheia para TV e controle');
    if (rowId === 'padButtons') {
      if (key === 'auto') return t('Detecta automaticamente');
      if (key === 'ps') return 'DualSense · DualShock';
      if (key === 'xbox') return 'Xbox · XInput';
      if (key === 'nintendo') return 'Pro Controller · Joy-Con';
    }
    if (rowId === 'padConfirm') {
      if (key === 'auto') return t('Padrão do controle');
      if (key === 'a') return 'A · ✕';
      if (key === 'b') return 'B · ○';
    }
    if (rowId === 'luckyThemeSession') {
      if (key === 'off') return t('Tema Console padrão');
      if (key === 'aureum') return t('Dourado atmosférico');
      if (key === 'matrix') return t('Verde fosforescente');
    }
    return '';
  }

  let openPanel = null;
  function open(opts = {}) {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) {
      openUpstreamPage(opts && opts.page);
      return null;
    }
    // Abrir de novo com o painel aberto (Start duas vezes, atalho de outra tela) não empilha um segundo painel.
    if (openPanel && openPanel.isConnected) return openPanel;

    const CATS = [
      { id: 'system', icon: ICONS.system, name: t('Sistema'), desc: t('Idioma, inicialização no Windows, atualizações, Steam e energia') },
      { id: 'library', icon: ICONS.library, name: t('Biblioteca'), desc: t('Jogos locais, capas 3D, emuladores, lojas de PC e recompilações') },
      { id: 'cloud', icon: ICONS.cloud, name: t('Conta e nuvem'), desc: t('Sincronização entre aparelhos, perfis, conquistas e Discord') },
      { id: 'display', icon: ICONS.display, name: t('Tela'), desc: t('Escala na TV, botões na tela, animações reduzidas e tema raro') },
      { id: 'sound', icon: ICONS.sound, name: t('Som'), desc: t('Efeitos sonoros, música de fundo, som do Museu e dispositivo de saída') },
      { id: 'pad', icon: ICONS.pad, name: t('Controle'), desc: t('Mapeamento de botões, vibração, Menu do Guia no jogo e emuladores') },
      { id: 'saves', icon: ICONS.saves, name: t('Saves e capturas'), desc: t('Memory Card, backup automático de saves e pasta de capturas') }
    ];
    // Nomes antigos de categoria (atalhos de outras telas) caem na categoria nova equivalente.
    const LEGACY = { games: 'library', accounts: 'cloud', audio: 'sound' };
    const wanted = (opts && opts.category) || '';
    const hasWanted = !!wanted;
    let catIdx = Math.max(0, CATS.findIndex(c => c.id === (LEGACY[wanted] || wanted)));
    let level = hasWanted ? 2 : 1; // Nível 1 estilo PS5 ao abrir geral; Nível 2 direto se vier com category
    const startedAtL1 = !hasWanted;
    let zone = 'rows';
    let rowIdx = 0;
    let picker = null; // { rowId, title, sub, opts: [[k, label]], curKey, idx }
    let statusMsg = '';
    let back = null;
    let snap = { hub: null, consoleBoot: null, updater: null, local: null, captures: null, guide: null, discord: null, profiles: null };

    async function loadSnapshot() {
      const f = forkApi();
      if (!f) return;
      const safe = p => (p ? p.catch(() => null) : Promise.resolve(null));
      const [hub, cb, upd, loc, cap, gui, disc, prof, sc, outs] = await Promise.all([
        safe(f.hubState && f.hubState()),
        safe(f.consoleBootState && f.consoleBootState()),
        safe(f.updaterState && f.updaterState()),
        safe(f.localState && f.localState()),
        safe(f.capturesGetConfig && f.capturesGetConfig()),
        safe(f.guideGetConfig && f.guideGetConfig()),
        safe(f.discordGetConfig && f.discordGetConfig()),
        safe(f.profilesList && f.profilesList()),
        safe(f.shortcutsState && f.shortcutsState()),
        safe(window.Shelf && window.Shelf.audioOutputs && window.Shelf.audioOutputs())
      ]);
      const audioOutputs = [['', t('Padrão do Windows')], ...(Array.isArray(outs) ? outs.filter(d => d && d.id).map(d => [d.id, d.label || d.id]) : [])];
      snap = { hub, consoleBoot: cb, updater: upd, local: loc, captures: cap, guide: gui, discord: disc, profiles: prof, shortcuts: sc, audioOutputs };
      if (back) paint();
      if (window.FORK_CONSOLE_SETTINGS_NATIVE) { await window.FORK_CONSOLE_SETTINGS_NATIVE.load().catch(() => {}); if (back) paint(); }
    }

    function activeProfile() {
      const list = (snap.profiles && snap.profiles.accounts) || [];
      return list.find(a => a.id === (snap.profiles && snap.profiles.activeId)) || list[0] || null;
    }

    function catMeta(catId) {
      const ui = (getCfg().ui) || {};
      if (catId === 'system') {
        const ver = (snap.updater && snap.updater.currentVersion) || '';
        return ver ? `v${ver}` : '';
      }
      if (catId === 'library') {
        const n = (snap.local && snap.local.gamesCount) || 0;
        return n ? t({ one: '1 jogo local', other: '{n} jogos locais' }, { n }) : '';
      }
      if (catId === 'cloud') return (snap.hub && snap.hub.hasKey) ? t('Conectado') : t('Sem conta');
      if (catId === 'sound') return ui.sound === false ? t('Sem som') : t('Som ligado');
      if (catId === 'pad') return ui.rumble === false ? t('Sem vibração') : t('Vibração ligada');
      return '';
    }

    // [FORK] Criar atalhos (docs/APP-INSTALADO-PLAN.md): só no app empacotado; pelo código fica como aviso
    let busyShortcuts = false;
    function shortcutsRow(sc) {
      const base = { section: t('Atalhos'), id: 'createShortcuts', cfg: 'app.shortcuts', title: t('Atalhos do Orbitals') };
      if (!sc || !sc.available) return { ...base, type: 'note', sub: t('Disponível no app instalado') };
      const both = !!(sc.has && sc.has.desktop && sc.has.startMenu);
      return { ...base, type: 'action', sub: both ? t('Já estão na Área de Trabalho e no Menu Iniciar') : t('Cria na Área de Trabalho e no Menu Iniciar, com o nome e o ícone do Orbitals'), btn: t('Criar atalhos') };
    }

    function selectSpec(rowId) {
      const ui = (getCfg().ui) || {};
      if (rowId === 'language') return { opts: LANGS(), cur: curLang(), def: 'pt' };
      if (rowId === 'startMode') return { opts: START_MODES, cur: ui.startModeFromDesktop === 'console' ? 'console' : 'desktop', def: 'desktop' };
      if (rowId === 'padButtons') return { opts: PAD_BUTTONS, cur: ui.buttons || 'auto', def: 'auto' };
      if (rowId === 'padConfirm') return { opts: PAD_CONFIRM, cur: ui.confirmButton || 'auto', def: 'auto' };
      if (rowId === 'padScroll') return { opts: PAD_SCROLL, cur: ui.scrollSpeed || 'normal', def: 'normal' };
      if (rowId === 'luckyThemeSession') {
        const cur = (window.FORK_LUCKY_THEME && window.FORK_LUCKY_THEME.state().variant) || 'off';
        return { opts: LUCKY_MODES, cur, def: 'off' };
      }
      if (rowId === 'soundTheme') return { opts: soundThemeOpts(), cur: ui.soundTheme || 'xbox', def: 'xbox' };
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

    function buildRows(catId) {
      const ui = (getCfg().ui) || {};
      const cbCfg = (snap.consoleBoot && snap.consoleBoot.config) || {};
      const updCfg = (snap.updater && snap.updater.config) || {};
      const hub = snap.hub || {};

      if (catId === 'system') {
        const ver = (snap.updater && snap.updater.currentVersion) || '';
        return [
          { section: t('Idioma'), id: 'language', cfg: 'idioma', type: 'select', title: t('Idioma'), sub: t('O Orbitals recarrega no idioma escolhido'), val: optLabel(LANGS(), curLang()), key: curLang() },
          { section: t('Ao ligar'), id: 'startMode', type: 'select', title: t('Abrir o Orbitals em'), sub: t('Vale a partir da próxima abertura'), val: optLabel(START_MODES, ui.startModeFromDesktop === 'console' ? 'console' : 'desktop'), key: ui.startModeFromDesktop === 'console' ? 'console' : 'desktop' },
          { id: 'consoleBoot', type: 'toggle', title: t('Iniciar o Windows como console'), sub: t('Abre o Orbitals direto ao ligar o PC ou portátil'), on: !!cbCfg.shellBootEnabled },
          { id: 'switchToDesktop', type: 'link', title: t('Ir para o Modo Desktop'), sub: t('Sai da tela cheia e usa mouse e teclado') },
          { section: t('Atualizações'), id: 'checkOnStartup', type: 'toggle', title: t('Procurar atualizações ao abrir'), sub: t('Avisa quando sair uma versão nova'), on: updCfg.checkOnStartup !== false },
          { id: 'nightling', type: 'toggle', title: t('Participar das versões Nightling'), sub: /-nightling/i.test(ver) ? t('Você está em uma versão Nightling.') : t('Receba melhorias antes, com mais risco de falhas'), on: updCfg.nightling === true },
          { id: 'checkUpdateNow', type: 'action', title: t('Procurar agora'), sub: ver ? t('Você está na v{v}', { v: ver }) : t('Procura uma versão nova no canal oficial'), btn: t('Procurar') },
          shortcutsRow(snap.shortcuts),
          { section: t('Steam'), id: 'steamDlRefresh', cfg: 'steam.downloads.refresh', type: 'action', title: t('Atualizar jogos da Steam'), sub: t('Confere atualizações e downloads pendentes'), btn: t('Atualizar') },
          { id: 'steamDlOpen', cfg: 'steam.downloads.open', type: 'link', title: t('Abrir Downloads da Steam'), sub: t('Fila de downloads e atualizações') },
          { section: t('Sobre'), id: 'releaseNotes', cfg: 'about.releaseNotes', type: 'link', title: t('Registro de alterações'), sub: t('O que mudou em cada versão'), val: ver ? `v${ver}` : '' },
          { id: 'openMusic', cfg: 'music.open', type: 'link', title: t('Atalho de música'), sub: t('YouTube Music e Spotify dentro do Orbitals') },
          { id: 'redoOnboarding', type: 'link', title: t('Refazer a configuração inicial'), sub: t('Abre o assistente sem apagar nada') },
          { id: 'openTour', type: 'link', title: t('Conheça o Orbitals'), sub: t('Resumo visual do que cada parte do app faz') },
          { id: 'openChecklist', type: 'link', title: t('Complete sua configuração'), sub: t('Checklist do que ainda pode ser conectado ou ajustado') },
          { id: 'openAdvanced', type: 'link', title: t('Ajustes avançados'), sub: t('Emuladores e ajustes técnicos no painel completo') },
          { section: t('Sair'), id: 'quitOrbitals', type: 'action', title: t('Fechar o Orbitals'), sub: t('Encerra o aplicativo e volta para o Windows'), btn: t('Fechar') }
        ];
      }

      if (catId === 'library') {
        const localCount = (snap.local && snap.local.gamesCount) || 0;
        const folderCount = (snap.local && Array.isArray(snap.local.pastas)) ? snap.local.pastas.length : 0;
        return [
          { section: t('Jogos locais'), id: 'openLocalScan', type: 'link', title: t('Gerenciar Jogos Locais'), sub: t({ one: '1 pasta monitorada, importar executáveis e jogos movidos', other: '{n} pastas monitoradas, importar executáveis e jogos movidos' }, { n: folderCount }), val: t({ one: '1 jogo', other: '{n} jogos' }, { n: localCount }) },
          { id: 'openLibLogs', type: 'link', title: t('Logs da biblioteca') },
          { section: t('Início'), id: 'toggleHomeFoco', type: 'toggle', title: t('Início novo (beta)'), sub: t('Jogo em destaque, Perfil no Start e Configurações no Select. Vale a partir da próxima abertura'), on: !!ui.homeFoco }, // [FORK] HOME-FOCO-NO-JOGO H2
          { section: t('Na biblioteca'), id: 'toggleLib3d', type: 'toggle', title: t('Capas 3D'), sub: t('Caixinhas em 3D ao navegar pelas plataformas'), on: ui.lib3d !== false },
          { id: 'toggleRepackTab', type: 'toggle', title: t('Aba Repacks'), sub: t('Mostra a aba de repacks na Biblioteca'), on: ui.repackTab !== false },
          // [FORK] Abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md): desligada, o jogo abre no slide de hoje
          { section: t('Ao abrir o jogo'), id: 'toggleBootAnim', type: 'toggle', title: t('Abertura por plataforma'), sub: t('Veja o disco, UMD ou cartucho entrar no console. Em teste.'), on: ui.bootAnim === true },
          { section: t('Emuladores e lojas'), id: 'openConsoles', type: 'link', title: t('Consoles, Emuladores e Lojas de PC'), sub: t('Pastas de ROMs, Steam, Epic, GOG, Xbox e jogos customizados') },
          { id: 'openRecomp', type: 'link', title: t('Recompilações'), sub: t('Pastas monitoradas e atualizações do RecompLauncher') }
        ];
      }

      if (catId === 'cloud') {
        const accs = (snap.profiles && Array.isArray(snap.profiles.accounts)) ? snap.profiles.accounts : [];
        const profCount = accs.length;
        const autoOpts = [['', t('Perguntar toda vez')], ...accs.map(a => [a.id, t('Entrar direto: {nome}', { nome: a.name })])];
        const autoKey = (snap.profiles && snap.profiles.autoLogin) || '';
        const busy = !!(hub.busyPush || hub.busyPull);
        return [
          { id: 'cloudSyncNow', type: 'action', title: t('Sincronizar agora'), sub: t('Envia suas sessões e baixa as dos outros aparelhos'), btn: busy ? t('Sincronizando…') : t('Sincronizar') },
          { id: 'cloudLogin', type: 'link', title: hub.hasKey ? t('Trocar conta ou aparelho') : t('Entrar na conta'), sub: t('Entre com o código do aparelho ou e-mail') },
          { id: 'switchAccount', type: 'link', title: t('Perfis neste aparelho'), sub: t('Escolha quem está jogando agora'), val: profCount ? t({ one: '1 perfil', other: '{n} perfis' }, { n: profCount }) : '' },
          { id: 'autoLoginProfile', type: 'select', title: t('Perfil ao iniciar'), sub: t('Escolha se um perfil entra direto ou se pergunta toda vez'), val: optLabel(autoOpts, autoKey, ''), key: autoKey },
          { id: 'openAchNotify', type: 'link', title: t('Notificações de conquista'), sub: t('Estilo, posição, conteúdo e som do aviso, com prévia'), val: '' },
          { id: 'openAchievements', type: 'link', title: t('Contas de conquistas'), sub: t('RetroAchievements, Steam e login nos emuladores'), val: '' },
          { id: 'toggleDiscord', type: 'toggle', title: t('Mostrar o jogo no Discord'), sub: t('Seu perfil exibe o que você está jogando'), on: !!(snap.discord && snap.discord.enabled) },
          { id: 'openHubCloud', type: 'link', title: t('Servidor e Cofre WebDAV'), sub: t('Endereço, chave manual, espelho de saves e histórico') }
        ];
      }

      if (catId === 'display') {
        const luckySt = window.FORK_LUCKY_THEME ? window.FORK_LUCKY_THEME.state() : { active: false, variant: null };
        const luckyVal = luckySt.active && luckySt.variant ? luckySt.variant : 'off';
        return [
          { section: t('Tela'), id: 'openDisplay', type: 'link', title: t('Tema, Escala, Relógio e Prévias'), sub: t('Tamanho da interface na TV, desempenho visual e trailers') },
          { id: 'padButtons', type: 'select', title: t('Estilo dos botões na tela'), sub: t('Escolha Xbox, PlayStation ou Nintendo Switch para os ícones e nomes na barra inferior'), val: optLabel(PAD_BUTTONS, ui.buttons, 'auto'), key: ui.buttons || 'auto' },
          { id: 'toggleReducedMotion', type: 'toggle', title: t('Reduzir animações'), sub: t('Desliga transições de tela e brilho nas capas para máxima leveza'), on: !!ui.reducedMotion },
          { section: t('Tema raro'), id: 'toggleLuckyTheme', type: 'toggle', title: t('Evento raro no login (Lucky Day)'), sub: t('Pequena chance de ativar um tema oculto só naquela sessão'), on: ui.luckyThemeEnabled !== false },
          { id: 'luckyThemeSession', type: 'select', title: t('Tema raro nesta sessão'), sub: t('Teste Aureum Rift ou Matrix Terminal sem mudar seu tema salvo'), val: optLabel(LUCKY_MODES, luckyVal, 'off'), key: luckyVal }
        ];
      }

      if (catId === 'sound') {
        const themes = soundThemeOpts();
        const tracks = musicTrackOpts();
        const outs = (snap.audioOutputs && snap.audioOutputs.length) ? snap.audioOutputs : [['', t('Padrão do Windows')]];
        const curMusic = ({ calm: 'drift', lounge: 'night', chime: 'glow' })[ui.music] || ui.music || 'drift';
        const curVol = nearestStep(ui.volume, 0.7);
        const curMVol = nearestStep(ui.musicLevel, 0.4);
        return [
          { section: t('Efeitos'), id: 'toggleSound', type: 'toggle', title: t('Efeitos sonoros'), sub: t('Sons ao navegar pelos menus e abrir telas'), on: ui.sound !== false },
          { id: 'soundTheme', type: 'select', title: t('Estilo dos sons'), sub: t('Escolha o pacote de som da interface (Xbox, Aero, Instrumento…)'), val: optLabel(themes, ui.soundTheme || 'xbox', 'xbox'), key: ui.soundTheme || 'xbox' },
          { id: 'soundVolume', type: 'select', title: t('Volume dos efeitos'), sub: t('Intensidade dos cliques e confirmações'), val: optLabel(VOL_STEPS, curVol, '0.7'), key: curVol },
          { id: 'bootSound', type: 'select', title: t('Som de inicialização'), sub: t('Toque ao abrir o Orbitals Game'), val: optLabel(BOOT_SOUNDS, ui.bootSound || 'chime', 'chime'), key: ui.bootSound || 'chime' },
          { section: t('Música de fundo'), id: 'musicTrack', type: 'select', title: t('Música do menu'), sub: t('Áudio ambiente tocando suavemente enquanto você navega'), val: optLabel(tracks, curMusic, 'drift'), key: curMusic },
          { id: 'musicVolume', type: 'select', title: t('Volume da música'), sub: t('Volume da música de fundo em relação aos efeitos'), val: optLabel(VOL_STEPS, curMVol, '0.4'), key: curMVol },
          { id: 'toggleMuseumRoom', type: 'toggle', title: t('Som ambiente do Museu'), sub: t('Áudio suave de galeria quando o Museu 3D estiver aberto'), on: ui.museumRoom !== false },
          { section: t('Saída'), id: 'audioOut', type: 'select', title: t('Dispositivo de saída'), sub: t('Onde os sons e a música do Orbitals tocam'), val: optLabel(outs, ui.audioOut || '', ''), key: ui.audioOut || '' }
        ];
      }

      if (catId === 'pad') {
        const guiCfg = snap.guide || {};
        return [
          { section: t('Botões'), id: 'padButtons', type: 'select', title: t('Desenho dos botões'), sub: t('Os botões que aparecem nas dicas da tela'), val: optLabel(PAD_BUTTONS, ui.buttons, 'auto'), key: ui.buttons || 'auto' },
          { id: 'padConfirm', type: 'select', title: t('Botão de confirmar'), sub: t('Qual botão seleciona'), val: optLabel(PAD_CONFIRM, ui.confirmButton, 'auto'), key: ui.confirmButton || 'auto' },
          { id: 'padScroll', type: 'select', title: t('Velocidade de rolagem'), sub: t('Ao segurar o analógico ou o direcional'), val: optLabel(PAD_SCROLL, ui.scrollSpeed, 'normal'), key: ui.scrollSpeed || 'normal' },
          { id: 'padRumble', type: 'toggle', title: t('Vibração do controle'), sub: t('Pulsos curtos ao abrir jogo, favoritar e trocar de prateleira'), on: ui.rumble !== false },
          { section: t('Durante o jogo'), id: 'configGuideBtn', type: 'link', title: t('Botão que abre o Guia'), sub: t('Escolha o botão do controle e a tecla que abrem o Menu do Guia') },
          { id: 'toggleR3Guide', type: 'toggle', title: t('Abrir o Guia segurando R3'), sub: t('Segure o analógico direito afundado, bom para portáteis'), on: guiCfg.holdR3ToOpen !== false },
          { id: 'padHomeMenu', type: 'toggle', title: t('Menu do Guia no jogo'), sub: t('Pausar, salvar, carregar, capturar a tela ou sair'), on: ui.homeMenu !== false },
          { id: 'padQuitCombo', type: 'toggle', title: t('Combo para fechar o jogo'), sub: t('Segure os botões do combo por um segundo para voltar'), on: ui.quitCombo !== false },
          { id: 'toggleBoost', type: 'toggle', title: t('Game Boost ao jogar'), sub: t('Energia em alto desempenho enquanto o jogo está aberto'), on: cbCfg.gameBoostEnabled !== false },
          { section: t('Emuladores'), id: 'openEmuHotkeys', type: 'link', title: t('Atalhos dos emuladores'), sub: t('Remapeie Salvar/Carregar estado, trocar slot e Acelerar para cada emulador') },
          { section: t('Mais'), id: 'openPadAudio', type: 'link', title: t('Ajustes avançados de controle'), sub: t('Botões do combo, posição do Guia, Wii remote e emuladores') }
        ];
      }

      if (catId === 'saves') {
        const capCfg = snap.captures || {};
        return [
          { section: t('Saves'), id: 'openMemCard', type: 'link', title: t('Memory Card (Cofre de Saves)'), sub: t('Blocos de saves, restaurar versões e backup automático') },
          { section: t('Capturas'), id: 'capDest', cfg: 'captures.destinationFolder', type: 'action', title: t('Pasta das capturas'), sub: capCfg.destinationFolder || t('Imagens, Screenshots_Organizados'), btn: t('Escolher') },
          { id: 'toggleCapOrganize', type: 'toggle', title: t('Organizar capturas ao abrir'), sub: t('Agrupa prints e vídeos novos por jogo'), on: !!capCfg.organizeOnStartup }
        ];
      }
      return [];
    }

    function cycle(optsList, cur, def, dir) {
      const keys = optsList.map(o => o[0]);
      let i = keys.indexOf(cur);
      if (i < 0) i = Math.max(0, keys.indexOf(def));
      return keys[(i + dir + keys.length) % keys.length];
    }

    function applySelectValue(rowId, next) {
      if (rowId === 'language') { if (window.FORK_I18N) window.FORK_I18N.set(next); return true; }
      if (rowId === 'startMode') {
        if (bridge() && bridge().saveStartMode) bridge().saveStartMode(next);
        else saveUiPatch({ startModeFromDesktop: next, startFullscreen: next === 'console' });
        statusMsg = t('Na próxima abertura, o Orbitals inicia em {modo}.', { modo: optLabel(START_MODES, next) });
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
        const themes = soundThemeOpts();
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
      paint();
    }

    async function runRowAction(rowId) {
      const f = forkApi();
      const ui = (getCfg().ui) || {};
      const cbCfg = (snap.consoleBoot && snap.consoleBoot.config) || {};
      const updCfg = (snap.updater && snap.updater.config) || {};

      if (sub && NAT()) {
        try {
          const res = await NAT().act(sub.id, rowId, () => { if (back) paint(); });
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
                  const ci = CATS.findIndex(c => c.id === cat);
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
        else if (rowId === 'openLocalScan' || rowId === 'openLibLogs') {
          if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) { back._fkClose(); window.FORK_LOCAL_LIB.openModal(rowId === 'openLibLogs' ? 'history' : 'scan'); return; }
          statusMsg = t('Gerenciador de jogos locais indisponível no momento.');
        } else if (rowId === 'toggleHomeFoco') saveUiPatch({ homeFoco: !ui.homeFoco }); // [FORK] HOME-FOCO-NO-JOGO H2
        else if (rowId === 'toggleLib3d') saveUiPatch({ lib3d: ui.lib3d === false });
        else if (rowId === 'toggleRepackTab') saveUiPatch({ repackTab: ui.repackTab === false });
        // [FORK] abertura por plataforma: liga a cena e já a busca, para a próxima abertura não esperar o download
        else if (rowId === 'toggleBootAnim') {
          const next = ui.bootAnim !== true;
          saveUiPatch({ bootAnim: next });
          if (next && window.FORK_HUB && window.FORK_HUB.preloadBootAnim) window.FORK_HUB.preloadBootAnim();
          statusMsg = next ? t('Abertura por plataforma ligada: o próximo jogo abre no console dele.') : t('Abertura por plataforma desligada: volta o slide de sempre.');
        }
        else if (rowId === 'openConsoles') { openSub('library'); return; }
        else if (rowId === 'openRecomp') { openSub('recomp'); return; }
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
        } else if (rowId === 'openAchievements') { openSub('ach'); return; }
        else if (rowId === 'openAchNotify') { openAchNotify(); return; }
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
          const next = !(snap.captures || {}).organizeOnStartup;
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
        } else if (rowId === 'releaseNotes') {
          if (window.FORK_UPDATER && window.FORK_UPDATER.showReleaseNotes) { back._fkClose(); window.FORK_UPDATER.showReleaseNotes(); return; }
          statusMsg = t('Registro de alterações indisponível no momento.');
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
    function openSub(id) { if (!NAT()) { openUpstreamPage(id === 'ach' ? 'achievements' : id === 'library' ? 'consoles' : id); return; } sub = { id, rowIdx, parent: sub }; rowIdx = 0; zone = 'rows'; statusMsg = ''; paint(); }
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

    function syncFocus(scroll) {
      if (!back) return;
      if (picker) {
        const optsEls = [...back.querySelectorAll('[data-cs-opt]')];
        picker.idx = Math.max(0, Math.min(optsEls.length - 1, picker.idx));
        optsEls.forEach((el, i) => el.classList.toggle('fk-pad-focus', i === picker.idx));
        if (scroll && optsEls[picker.idx]) { try { optsEls[picker.idx].scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } }
        const foot = back.querySelector('[data-cs-foot]');
        if (foot) foot.innerHTML = footHtml(null);
        return;
      }
      if (level === 1) {
        const l1Els = [...back.querySelectorAll('[data-cs-l1]')];
        l1Els.forEach((el, i) => el.classList.toggle('fk-pad-focus', i === catIdx));
        if (scroll && l1Els[catIdx]) { try { l1Els[catIdx].scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } }
        const foot = back.querySelector('[data-cs-foot]');
        if (foot) foot.innerHTML = footHtml(null);
        return;
      }
      const rowsEls = [...back.querySelectorAll('[data-cs-row]')];
      rowIdx = Math.max(0, Math.min(rowsEls.length - 1, rowIdx));
      rowsEls.forEach((el, i) => el.classList.toggle('fk-pad-focus', zone === 'rows' && i === rowIdx));
      back.querySelectorAll('[data-cs-cat]').forEach((el, i) => el.classList.toggle('fk-pad-focus', zone === 'cats' && i === catIdx));
      const cur = zone === 'rows' ? rowsEls[rowIdx] : null;
      if (scroll && cur) { try { cur.scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } }
      const foot = back.querySelector('[data-cs-foot]');
      if (foot) foot.innerHTML = footHtml(zone === 'rows' ? currentRows()[rowIdx] : null);
    }

    function footHtml(row) {
      const parts = [];
      if (picker) {
        parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-a">A</span>${esc(t('Confirmar'))}</span>`);
        parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill" aria-hidden="true">${ICONS.updown}</span>${t('Navegar')}</span>`);
        parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-b">B</span>${t('Cancelar')}</span>`);
        return parts.join('');
      }
      const verb = level === 1 || zone === 'cats' ? t('Abrir') : (row ? (row.type === 'action' ? row.btn : VERB[row.type]) : '');
      if (verb) parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-a">A</span>${esc(verb)}</span>`);
      parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill" aria-hidden="true">${ICONS.updown}</span>${t('Navegar')}</span>`);
      if (level === 2 && !sub) parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill">LB</span><span class="fkcs-glyph g-pill">RB</span>${t('Categoria')}</span>`);
      parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-b">B</span>${t('Voltar')}</span>`);
      parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill" aria-hidden="true">${ICONS.pad}</span>${t('Guia')}</span>`);
      return parts.join('');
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
      const hub = snap.hub || {};
      const prof = activeProfile();
      const dev = hub.device || {};
      const kindMap = { desktop: t('PC'), laptop: t('Notebook'), handheld: t('Portátil') };
      const devName = dev.name || hub.deviceName || '';
      const devLine = [devName, kindMap[dev.kind]].filter(Boolean).join(' · ');
      const name = (prof && prof.name) || (hub.hasKey ? t('Conta conectada') : t('Sem conta conectada'));
      const initials = String((prof && prof.name) || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
      const last = [hub.lastPushAt, hub.lastPullAt].filter(Boolean).sort().pop();
      const ago = hub.hasKey && last ? timeAgo(last) : '';
      return `
        <div class="fkcs-account">
          <span class="fkcs-avatar" aria-hidden="true">${esc(initials)}</span>
          <span class="fkcs-account-main">
            <span class="fkcs-account-name">${esc(name)}</span>
            ${devLine ? `<span class="fkcs-account-dev"><span class="fkcs-mini-ico" aria-hidden="true">${ICONS.pad}</span>${esc(devLine)}</span>` : ''}
          </span>
          ${ago ? `<span class="fkcs-chip"><span class="fkcs-mini-ico" aria-hidden="true">${ICONS.cloud}</span>${esc(t('Sincronizado {quando}', { quando: ago }))}</span>` : ''}
        </div>`;
    }

    function pickerHtml() {
      if (!picker) return '';
      return `
        <div class="fkcs-picker-backdrop" data-cs-picker-bg>
          <div class="fkcs-picker" role="listbox" aria-label="${esc(picker.title)}">
            <div class="fkcs-picker-head">
              <div class="fkcs-picker-title">${esc(picker.title)}</div>
              ${picker.sub ? `<div class="fkcs-picker-sub">${esc(picker.sub)}</div>` : ''}
            </div>
            <div class="fkcs-picker-list fk-modal-body">
              ${picker.opts.map(([k, label], i) => {
                const badge = optionBadgeHtml(picker.rowId, k, false);
                const hint = optionHintText(picker.rowId, k);
                return `
                  <button type="button" class="fkcs-picker-opt${i === picker.idx ? ' fk-pad-focus' : ''}" data-cs-opt="${i}" role="option" aria-selected="${k === picker.curKey ? 'true' : 'false'}">
                    <span class="fkcs-picker-check" aria-hidden="true">${k === picker.curKey ? ICONS.check : ''}</span>
                    ${badge}
                    <span class="fkcs-picker-label">${esc(label)}</span>
                    ${hint ? `<span class="fkcs-picker-hint">${esc(hint)}</span>` : ''}
                  </button>`;
              }).join('')}
            </div>
          </div>
        </div>`;
    }

    function paint() {
      if (!back) return;
      const cat = CATS[catIdx];
      const rows = rowsNow();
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
          <div class="fkcs-status" aria-live="polite">${statusMsg ? esc(statusMsg) : ''}</div>
          ${level === 1
            ? `
          <div class="fkcs-l1">
            <div class="fkcs-l1-list fk-modal-body" aria-label="${esc(t('Categorias'))}">
              ${CATS.map((c, i) => {
                const meta = catMeta(c.id);
                return `
                  <button type="button" class="fkcs-l1-item${i === catIdx ? ' fk-pad-focus' : ''}" data-cs-l1="${i}">
                    <span class="fkcs-l1-ico" aria-hidden="true">${c.icon}</span>
                    <span class="fkcs-l1-text">
                      <span class="fkcs-l1-name">${esc(c.name)}</span>
                      <span class="fkcs-l1-desc">${esc(c.desc)}</span>
                    </span>
                    ${meta ? `<span class="fkcs-l1-meta">${esc(meta)}</span>` : ''}
                  </button>`;
              }).join('')}
            </div>
          </div>`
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
              ${cat.id === 'cloud' && !sub ? accountCardHtml() : ''}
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
          <footer class="fkcs-foot" data-cs-foot></footer>
          ${pickerHtml()}
        </div>`;

      back.querySelectorAll('[data-cs-l1]').forEach(btn => {
        const i = +btn.dataset.csL1;
        btn.addEventListener('mouseenter', () => { if (!picker && level === 1) { catIdx = i; syncFocus(false); } });
        btn.addEventListener('click', () => enterCategory(i));
      });
      back.querySelectorAll('[data-cs-cat]').forEach(btn => {
        btn.addEventListener('click', () => { zone = 'cats'; setCategory(+btn.dataset.csCat); });
      });
      back.querySelectorAll('[data-cs-row]').forEach(btn => {
        const i = +btn.dataset.csRow;
        btn.addEventListener('mouseenter', () => { if (picker) return; zone = 'rows'; rowIdx = i; syncFocus(false); });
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
          btn.addEventListener('mouseenter', () => { if (picker) { picker.idx = i; syncFocus(false); } });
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
      syncFocus(true);
    }

    back = window.FORK_MODAL.open({
      id: 'fkConsoleSettings',
      className: 'fkcs-backdrop',
      ariaLabel: t('Configurações'),
      html: '<div class="fkcs-shell fkcs-panel"></div>',
      onAction: handleAction,
      onClose: () => { back = null; }
    });

    paint();
    loadSnapshot();
    openPanel = back;
    return back;
  }

  window.FORK_CONSOLE_SETTINGS = { open };
})();
