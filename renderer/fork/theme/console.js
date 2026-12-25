'use strict';
// [FORK] Casca do tema Console (fatia 1). Carregada sob demanda por layouts/manager.js só quando
// o tema Console está ativo. Não registra keydown nem lê navigator.getGamepads: o manager traduz
// teclado e controle em ações e chama FORK_CONSOLE.handle(act).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const ICONS = {
    home: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    library: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/></svg>',
    news: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h16v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
    store: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
    overview: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7h.01"/></svg>',
    trophy: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>',
    camera: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg>',
    activity: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
    cloud: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18.1 10.8 3.9 3.9 0 0 1 17.5 18.5z"/></svg>',
    save: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3M8 21v-7h8v7"/></svg>',
    calendar: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    clock: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    star: '<svg class="fkc-inline-ico fkc-star" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
    spines: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="4" width="4" height="16" rx="1"/></svg>',
    lock: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    collections: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="2.5"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/><path d="M7.5 14.5l2.5-3 2.2 2.4 2.3-3.2"/></svg>',
    user: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    game: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7h11a4.5 4.5 0 0 1 4.4 3.6l.9 4.8a2.7 2.7 0 0 1-4.7 2.2L16 15.5H8l-2.1 2.1a2.7 2.7 0 0 1-4.7-2.2l.9-4.8A4.5 4.5 0 0 1 6.5 7z"/><path d="M8 10v3M6.5 11.5h3"/><circle cx="15.5" cy="10.8" r="0.9" fill="currentColor"/><circle cx="17.5" cy="12.2" r="0.9" fill="currentColor"/></svg>',
    tag: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor"/></svg>',
    heart: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.7-9.3-9A5.3 5.3 0 0 1 12 6.3a5.3 5.3 0 0 1 9.3 5.2c-1.8 4.3-9.3 9-9.3 9z"/></svg>',
    spark: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.4 6.1 6.1 2.4-6.1 2.4-2.4 6.1-2.4-6.1-6.1-2.4 6.1-2.4z"/></svg>',
    external: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>',
    search: '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
  };

  ICONS.bell = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
  ICONS.download = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';
  ICONS.music = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  ICONS.manual = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-2.2-1.5-5.2-2-8.5-1.4v14c3.3-.6 6.3-.1 8.5 1.4 2.2-1.5 5.2-2 8.5-1.4v-14C17.2 4 14.2 4.5 12 6z"/><path d="M12 6v14"/></svg>';
  ICONS.mods = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4.5a3 3 0 0 0-3.7 3.7l-6.3 6.3a1.8 1.8 0 0 0 2.5 2.5l6.3-6.3a3 3 0 0 0 3.7-3.7l-1.9 1.9-2.5-.4-.4-2.5z"/><path d="M16 14l4 4m-2-5 3 3"/></svg>';
  ICONS.apps = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="currentColor">' + [5.5, 12, 18.5].map(y => [5.5, 12, 18.5].map(x => `<circle cx="${x}" cy="${y}" r="2.1"/>`).join('')).join('') + '</svg>';
  ICONS.none = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/></svg>';

  // [FORK] Standard empty state of the Console theme: centered in the space left on the screen, a gamepad on an
  // orbit (the Orbitals mark) with the context icon in a badge, a short title, one line of text and an optional
  // action. Use it whenever a screen or tab has nothing to show; never a loose line under the tabs.
  const EMPTY_ART = '<svg class="fkc-empty-svg" viewBox="0 0 160 120" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="fkc-empty-orbit" d="M6 62A74 26 0 0 1 154 62" stroke-width="1.4" stroke-dasharray="3 7"/>' +
    '<circle class="fkc-empty-moon" cx="14" cy="50" r="3.2" fill="currentColor" stroke="none"/>' +
    '<circle class="fkc-empty-moon" cx="142" cy="78" r="2.2" fill="currentColor" stroke="none"/>' +
    '<path class="fkc-empty-pad" d="M54 38h52a20 20 0 0 1 19.6 16l4 21.5a12 12 0 0 1-20.8 9.8L99 75H61l-9.8 10.3a12 12 0 0 1-20.8-9.8l4-21.5A20 20 0 0 1 54 38z" stroke-width="2.6"/>' +
    '<path class="fkc-empty-orbit" d="M154 62A74 26 0 0 1 6 62" stroke-width="1.4" stroke-dasharray="3 7"/>' +
    '<path d="M60 52v13M53.5 58.5h13" stroke-width="2.6"/>' +
    '<circle cx="99" cy="55" r="2.6" fill="currentColor" stroke="none"/><circle cx="107" cy="62" r="2.6" fill="currentColor" stroke="none"/>' +
    '</svg>';
  const escEmpty = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // compact: inside a panel, list or section (notifications, profile, filters), without taking half the screen.
  function emptyState({ icon = '', title = '', text = '', action = '', compact = false } = {}) {
    const badge = icon && ICONS[icon] ? `<span class="fkc-empty-badge">${ICONS[icon]}</span>` : '';
    return `<div class="fkc-empty${compact ? ' is-compact' : ''}" role="status"><div class="fkc-empty-art" aria-hidden="true">${EMPTY_ART}${badge}</div>` +
      (title ? `<p class="fkc-empty-title">${escEmpty(title)}</p>` : '') +
      (text ? `<p class="fkc-empty-text">${escEmpty(text)}</p>` : '') +
      (action ? `<div class="fkc-empty-acts">${action}</div>` : '') + '</div>';
  }

  const LOGO_MAP = {
    switch: 'sw.png', sw: 'sw.png', nintendo_switch: 'sw.png',
    switch2: 'sw2.png', sw2: 'sw2.png',
    ps1: 'psx.png', psx: 'psx.png', ps2: 'ps2.png', ps3: 'ps3.png', ps4: 'ps4.png', ps5: 'ps5.png', psp: 'psp.png',
    '3ds': 'n3ds.png', n3ds: 'n3ds.png', nds: 'nds.png', n64: 'n64.png', snes: 'snes.png', nes: 'nes.png',
    gba: 'gba.png', gbc: 'gbc.png', gb: 'gb.png', gc: 'gc.png', gamecube: 'gc.png', wii: 'wii.png', wiiu: 'wiiu.png',
    megadrive: 'megadrive.png', genesis: 'megadrive.png', mastersystem: 'mastersystem.png', saturn: 'saturn.png', dreamcast: 'dreamcast.png',
    arcade: 'arcade.png', mame: 'arcade.png', xbox: 'xbox.png', x360: 'x360.png', xbox360: 'x360.png', xboxpc: 'xboxpc.png',
    steam: 'steam.png', epic: 'epic.png', gog: 'gog.png', ea: 'ea.png', ubisoft: 'ubisoft.png', uplay: 'ubisoft.png', battlenet: 'battlenet.png',
    local: 'local.svg', fangames: 'fangames.svg', web: 'web.svg', recomp: 'recomp.svg', pc: 'pc.png', all: 'media.png'
  };
  function platLogo(idOrShelf, game) {
    const raw = (typeof idOrShelf === 'object' && idOrShelf) ? (idOrShelf.id || idOrShelf.kind || '') : String(idOrShelf || '');
    let k = raw.toLowerCase().replace(/[^a-z0-9_]/g, '');
    // PC game: its store (Steam has no source upstream)
    if ((!k || k === 'pc' || k === 'all') && game && game.source !== 'emulator' && (game.source || game.kind === 'steam')) {
      let sk = String(game.source || 'steam').toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (sk === 'xbox') sk = 'xboxpc';
      if (LOGO_MAP[sk]) k = sk;
    }
    return 'fork/logos/' + (LOGO_MAP[k] || 'pc.png');
  }

  const SECTIONS = [
    { id: 'home', label: t('Início'), mod: 'home', icon: ICONS.home },
    { id: 'library', label: t('Biblioteca'), mod: 'platforms', icon: ICONS.library },
    { id: 'apps', label: t('Apps'), mod: 'platforms', icon: ICONS.apps },
    { id: 'news', label: t('Notícias'), mod: 'news', icon: ICONS.news },
    { id: 'store', label: t('Loja'), mod: 'store', icon: ICONS.store }
  ];
  // LB/RB percorre estas paradas em ciclo; o Perfil é a última, no avatar da ponta direita.
  const STOPS = ['home', 'library', 'apps', 'news', 'store', 'profile'];
  const PROFILE_TABS = [
    { id: 'overview', label: t('Perfil'), mod: null, icon: ICONS.user },
    { id: 'achievements', label: t('Conquistas'), mod: 'achievements', icon: ICONS.trophy },
    { id: 'captures', label: t('Capturas'), mod: 'captures', icon: ICONS.camera },
    { id: 'activity', label: t('Atividade'), mod: 'activity', icon: ICONS.activity },
    { id: 'saves', label: t('Cofre de saves'), mod: null, icon: ICONS.save },
    { id: 'cloud', label: t('Nuvem'), mod: null, icon: ICONS.cloud }
  ];
  const BTN_LABEL = { ok: 'A', back: 'B', x: 'X', y: 'Y', left: '←', right: '→', up: '↑', down: '↓', ud: '↕', lbrb: 'LB RB', ltrt: 'LT RT', home: 'Home', view: 'View', rs: 'RS' };
  const KEY_LABEL = { ok: 'Enter', back: 'Esc', x: 'X', y: 'Y', lb: 'Q', rb: 'E', lt: 'Z', rt: 'C', view: 'V', menu: 'M', rs: 'R', home: 'Alt+G', left: '←', right: '→', up: '↑', down: '↓', ud: '↑↓' };
  const PAD_STYLE_MAP = {
    xbox: {
      face: { ok: ['A', 'a'], back: ['B', 'b'], x: ['X', 'x'], y: ['Y', 'y'] },
      lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT'
    },
    ps: {
      face: { ok: ['✕', 'ps-x'], back: ['○', 'ps-o'], x: ['□', 'ps-sq'], y: ['△', 'ps-tr'] },
      lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2'
    },
    nintendo: {
      face: { ok: ['B', 'nt-b'], back: ['A', 'nt-a'], x: ['Y', 'nt-y'], y: ['X', 'nt-x'] },
      lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR'
    }
  };
  let inputMode = 'gamepad'; // 'gamepad' | 'keyboard'
  let padStyle = 'xbox';     // 'xbox' | 'ps' | 'nintendo'

  function detectPadStyle(padId, bridgeStyle) {
    if (bridgeStyle === 'ps' || bridgeStyle === 'nintendo' || bridgeStyle === 'xbox') return bridgeStyle;
    const id = String(padId || '').toLowerCase();
    if (/dualsense|dualshock|playstation|wireless controller|054c/.test(id)) return 'ps';
    if (/nintendo|pro controller|joy-con|switch|057e/.test(id)) return 'nintendo';
    return 'xbox';
  }

  const SHAPE = {
    view: '<span class="fkc-g fkc-g-ico" aria-label="View"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="11" height="11" rx="2.5"/><rect x="9" y="9" width="11" height="11" rx="2.5"/></svg></span>',
    menu: '<span class="fkc-g fkc-g-ico" aria-label="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 8h12M6 12h12M6 16h12"/></svg></span>',
    home: '<span class="fkc-g fkc-g-ico fkc-g-home" aria-label="' + t('Guia') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/></svg></span>'
  };
  const keycap = (btn, txt) => `<span class="fkc-g fkc-g-key" data-fkc-glyph="${btn}">${txt}</span>`;
  const glyph = btn => {
    if (inputMode === 'keyboard') {
      if (btn === 'lbrb') return keycap('lb', KEY_LABEL.lb) + keycap('rb', KEY_LABEL.rb);
      if (btn === 'ltrt') return keycap('lt', KEY_LABEL.lt) + keycap('rt', KEY_LABEL.rt);
      return keycap(btn, KEY_LABEL[btn] || BTN_LABEL[btn] || btn);
    }
    const ps = PAD_STYLE_MAP[padStyle] || PAD_STYLE_MAP.xbox;
    if (ps.face[btn]) return `<span class="fkc-g fkc-g-face fkc-g-${ps.face[btn][1]}" aria-label="${ps.face[btn][0]}">${ps.face[btn][0]}</span>`;
    if (btn === 'lb' || btn === 'rb') return `<span class="fkc-g fkc-g-bump" data-fkc-glyph="${btn}">${ps[btn]}</span>`;
    if (btn === 'lt' || btn === 'rt') return `<span class="fkc-g fkc-g-trig" data-fkc-glyph="${btn}">${ps[btn]}</span>`;
    if (btn === 'lbrb') return glyph('lb') + glyph('rb');
    if (btn === 'ltrt') return glyph('lt') + glyph('rt');
    return SHAPE[btn] || `<span class="fkc-g fkc-g-bump">${BTN_LABEL[btn] || btn}</span>`;
  };

  function syncInlineGlyphs() {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-fkc-glyph]').forEach(el => {
      if (el.closest && el.closest('.fkc-foot')) return;
      const btn = el.getAttribute('data-fkc-glyph');
      if (!btn) return;
      el.outerHTML = glyph(btn);
    });
  }

  function setInputMode(mode, padId) {
    const nextMode = mode === 'keyboard' ? 'keyboard' : 'gamepad';
    const bridgeStyle = root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.getGlyphStyle ? root.BS_FORK_BRIDGE.getGlyphStyle() : '';
    const nextStyle = nextMode === 'gamepad' ? detectPadStyle(padId, bridgeStyle) : padStyle;
    const changed = nextMode !== inputMode || nextStyle !== padStyle;
    inputMode = nextMode;
    padStyle = nextStyle;
    if (changed && rootEl) {
      syncInlineGlyphs();
      if (engine) paintFooter(engine.context());
    }
  }

  function setPadStyle(style) {
    const bridgeStyle = root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.getGlyphStyle ? root.BS_FORK_BRIDGE.getGlyphStyle() : '';
    const explicit = style === 'ps' || style === 'nintendo' || style === 'xbox' ? style : '';
    const nextStyle = explicit || detectPadStyle('', bridgeStyle);
    padStyle = nextStyle;
    if (explicit) inputMode = 'gamepad';
    if (rootEl) {
      syncInlineGlyphs();
      if (engine) paintFooter(engine.context());
    }
    return padStyle;
  }

  const ICON = {
    guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="9"/><path d="M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="9" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'
  };

  let rootEl = null;
  let ctx = null;
  let engine = null;
  let section = 'home';
  let tab = 'overview';
  let zone = 'bar';        // 'bar' (barra e abas) | 'content' (tela de hoje hospedada)
  let libDeep = false;     // Biblioteca: entrou numa plataforma, B volta à lista
  let pendingNewsKey = ''; // notícia clicada na Home a abrir em Master-Detail
  let pendingStoreReq = null; // aba/item pedido pela Home ao abrir a Loja
  let clockTimer = null;
  let offChange = null;
  let offSession = null;
  const log = (...a) => { try { console.warn(...a); } catch (e) { /* console indisponível: nada a registrar */ } };
  const hosted = () => root.FORK_LAYOUT_PLATFORM_HUB || null;
  const home = () => root.FORK_CONSOLE_HOME || null;
  const downloads = () => root.FORK_STEAM_DOWNLOADS || null;
  const music = () => root.FORK_MUSIC_HUB || null;
  let pendingDownloadsReq = null;
  let pendingMusicReq = null;
  let pendingAppsReq = null;
  const lib = () => root.FORK_CONSOLE_LIBRARY || null;
  const apps = () => root.FORK_CONSOLE_APPS || null;
  const game = () => root.FORK_CONSOLE_GAME || null;
  const profile = () => root.FORK_CONSOLE_PROFILE || null;
  const achievements = () => root.FORK_CONSOLE_ACHIEVEMENTS || null;
  const captures = () => root.FORK_CONSOLE_CAPTURES || null;
  const saves = () => root.FORK_CONSOLE_SAVES || null;
  const cloudStorage = () => root.FORK_CLOUD_STORAGE || null;
  const news = () => root.FORK_CONSOLE_NEWS || null;
  const store = () => root.FORK_CONSOLE_STORE || null;
  const searchLayer = () => root.FORK_CONSOLE_SEARCH || null;
  const layerOpen = () => !!(engine && engine.top() && !engine.top().modal);
  const gameOpen = () => !!(engine && engine.top() && engine.top().id === 'game');
  // No tema Console, A num jogo (Início, Biblioteca, telas hospedadas) abre o perfil novo (D11).
  function wrapCtx(base) {
    const w = Object.create(base);
    w.openDetails = (g, shelf, initialTab) => {
      if (!g) return;
      const own = base.installedCopy && base.installedCopy(g); // mesmo jogo em outra loja, instalado: abre esse
      if (own) { g = own.game; shelf = own.shelf; }
      const realShelf = (g && g._realShelf) || (shelf && shelf._realShelf) || shelf;
      if (game() && engine && rootEl && game().open(g, realShelf, base, engine, $('.fkc'), initialTab)) return;
      base.openDetails(g, shelf);
    };
    return w;
  }
  // O que o Início (theme/console-home.js) pode pedir à casca.
  function openSearch(initialQuery) {
    if (!rootEl || !engine || !searchLayer()) return;
    searchLayer().open(rootEl, ctx, engine, initialQuery || '');
    paintFooter(engine.context());
  }

  function openSessionSummary(data) {
    if (!rootEl || !engine || !data || !root.FORK_CONSOLE_NOTIFICATIONS || !root.FORK_CONSOLE_NOTIFICATIONS.openSessionSummary) return;
    root.FORK_CONSOLE_NOTIFICATIONS.openSessionSummary(rootEl, engine, data);
    paintFooter(engine.context());
  }

  function openNews(item) {
    const key = typeof item === 'string'
      ? item
      : (item && (item.id || item.url || item.key || item.title)) || '';
    pendingNewsKey = key;
    setSection('news', true);
    zone = 'content';
    if (engine && (!engine.focused() || engine.focused().getAttribute('data-fx-group') === 'bar')) {
      engine.enterGroup('content');
    }
    paintFooter(engine && engine.context());
  }

  function openLibraryPlatform(plat) {
    const platId = typeof plat === 'string' ? plat : (plat && plat.id) || '';
    setSection('library', true);
    zone = 'content';
    if (lib() && typeof lib().openPlatform === 'function' && platId) {
      lib().openPlatform(platId);
      libDeep = lib().isDeep();
      if (engine && (!engine.focused() || engine.focused().getAttribute('data-fx-group') === 'bar')) {
        engine.enterGroup('content');
      }
    } else if (engine) {
      engine.enterGroup('content');
    }
    paintFooter(engine && engine.context());
  }

  function openStore(req) {
    pendingStoreReq = req && typeof req === 'object' ? req : (typeof req === 'string' ? { tab: req } : null);
    setSection('store', true);
    zone = 'content';
    if (engine && (!engine.focused() || engine.focused().getAttribute('data-fx-group') === 'bar')) {
      engine.enterGroup('content');
    }
    paintFooter(engine && engine.context());
  }

  function openDownloads(req) {
    if (!rootEl || !engine) return;
    setSection('library');
    if (lib() && typeof lib().openDownloads === 'function') {
      lib().openDownloads(req && typeof req === 'object' ? req : null);
      zone = 'content';
      paintFooter(engine && engine.context());
    }
  }

  function openMusic(req) {
    const o = req && typeof req === 'object' ? req : {};
    openApps({ ...o, app: o.tab === 'discord' ? 'discord' : 'music' });
  }
  // req: { app } abre direto um app da seção (apps-rules.js); vazio mostra os quadros
  function openApps(req) {
    if (!rootEl || !engine) return;
    pendingAppsReq = req && typeof req === 'object' ? req : null;
    setSection('apps');
  }

  const homeShell = {
    goSection: id => setSection(id),
    // [FORK] Amigos da Steam (fatia B): o Guia pede o painel; o foco passa pelo ícone do topo para voltar a ele no B.
    openFriends: () => { if (!rootEl || !engine || !root.FORK_CONSOLE_FRIENDS || root.FORK_CONSOLE_FRIENDS.isOpen()) return; const icon = rootEl.querySelector('[data-tool="friends"]'); if (icon) engine.focus(icon, 'restore'); root.FORK_CONSOLE_FRIENDS.open(rootEl, engine); },
    // [FORK] X no Início abre a central de notificações; o foco passa pelo sino para o B voltar a ele.
    openNotifications: () => { if (!rootEl || !engine || !root.FORK_CONSOLE_NOTIFICATIONS || root.FORK_CONSOLE_NOTIFICATIONS.isOpen()) return; const icon = rootEl.querySelector('[data-tool="notif"]'); if (icon) { zone = 'bar'; engine.focus(icon, 'restore'); } root.FORK_CONSOLE_NOTIFICATIONS.open(rootEl, engine); },
    openProfile: tabId => openProfile(tabId),
    openSearch: q => openSearch(q),
    openNews: item => openNews(item),
    openStore: req => openStore(req),
    openLibraryPlatform: plat => openLibraryPlatform(plat),
    backdrop: () => $('.fkc-backdrop'),
    setSolid: on => { const f = $('.fkc'); if (f) f.classList.toggle('fkc-solid', !!on); }
  };
  const $ = sel => rootEl && rootEl.querySelector(sel);
  // H11: LB/RB circula só entre as seções; o Perfil abre pelo avatar ou pelo Start.
  const LB_STOPS = STOPS.filter(s => s !== 'profile');

  function syncAvatar() {
    const btn = $('.fkc-avatar');
    if (!btn) return;
    const cfg = ctx && ctx.getConfig ? ctx.getConfig() : null;
    const src = (cfg && cfg.ui && cfg.ui.profileAvatar) || 'fork/avatars/avatar-01.png';
    btn.innerHTML = `<img class="fkc-avatar-img" src="${src.replace(/"/g, '&quot;')}" alt="" decoding="async">`;
    const img = btn.querySelector('img');
    if (img) img.addEventListener('error', () => { btn.innerHTML = ICON.user; }, { once: true });
  }

  let accountsAsked = false; // [FORK] Multi conta: "Quem vai jogar?" (fork/accounts/accounts-ui.js)
  let offProfilesAsk = null;
  const openAccounts = (o = {}) => root.FORK_ACCOUNTS && root.FORK_ACCOUNTS.openPicker({ ...o, getConfig: () => ctx && ctx.getConfig && ctx.getConfig(), onSwitched: (a, r) => { syncAvatar(); if (r && r.added) openProfile(); else setSection(section); } });
  root.FORK_ACCOUNTS_OPEN = openAccounts;

  function tabsHtml() {
    return `<nav class="fkc-tabs" aria-label="${t('Perfil')}" hidden>${PROFILE_TABS.map(pt => `<button type="button" class="fkc-tab" data-tab="${pt.id}" data-fx data-fx-tab data-fx-group="bar" data-fx-id="tab-${pt.id}" data-fx-hints="ok:${t('Abrir')};lbrb:${t('Trocar de aba')};back:${t('Início')}">${pt.icon}<span>${pt.label}</span></button>`).join('')}</nav>`;
  }

  // [FORK] HOME-FOCO-NO-JOGO H5: perfil na esquerda, seções no centro, ferramentas na direita. Glifo de botão só no rodapé.
  function barHtml() {
    const secs = SECTIONS.map(s => `<button type="button" class="fkc-sec" data-sec="${s.id}" data-fx data-fx-tab data-fx-group="bar" data-fx-id="sec-${s.id}" data-fx-hints="ok:${t('Abrir')};lbrb:${t('Trocar de seção')}">${s.icon}<span>${s.label}</span></button>`).join('');
    return `
      <header class="fkc-bar fkc-bar-hf">
        <div class="fkc-hf-left">
          <button type="button" class="fkc-avatar" data-sec="profile" aria-label="${t('Perfil')}" data-fx data-fx-group="bar" data-fx-id="sec-profile" data-fx-hints="ok:${t('Abrir perfil')};lbrb:${t('Trocar de seção')}">${ICON.user}</button>
        </div>
        <div class="fkc-hf-mid">
          <nav class="fkc-secs" aria-label="${t('Seções')}">${secs}</nav>
          ${tabsHtml()}
        </div>
        <div class="fkc-tools">
          <button type="button" class="fkc-ico fkc-friends-btn" data-tool="friends" title="${t('Amigos')}" aria-label="${t('Amigos')}" data-fx data-fx-group="bar" data-fx-id="tool-friends" data-fx-hints="ok:${t('Ver amigos')}">${ICON.users}<span class="fkc-friends-count" data-fk-friends-count hidden></span></button>
          <button type="button" class="fkc-ico" data-tool="notif" title="${t('Notificações')}" aria-label="${t('Notificações')}" data-fx data-fx-group="bar" data-fx-id="tool-notif" data-fx-hints="ok:${t('Abrir Notificações')}">${ICON.bell}<span class="fkc-notif-badge" data-fk-notif-badge hidden>0</span></button>
          <button type="button" class="fkc-ico" data-tool="settings" title="${t('Configurações')}" aria-label="${t('Configurações')}" data-fx data-fx-group="bar" data-fx-id="tool-settings" data-fx-hints="ok:${t('Abrir Configurações')}">${ICON.gear}</button>
          <span class="fkc-batt" hidden></span>
          <span class="fkc-clock fk-clock"></span>
        </div>
      </header>`;
  }

  function tick() {
    const c = $('.fkc-clock');
    if (c) c.textContent = new Date().toLocaleTimeString(root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function paintSelection() {
    rootEl.querySelectorAll('[data-sec]').forEach(b => b.classList.toggle('sel', b.getAttribute('data-sec') === section));
    rootEl.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('sel', b.getAttribute('data-tab') === tab));
    const secs = $('.fkc-secs');
    const tabs = $('.fkc-tabs');
    if (secs) secs.hidden = section === 'profile';
    if (tabs) tabs.hidden = section !== 'profile';
  }

  let lastFootSig = '';
  function paintFooter(c) {
    const foot = $('.fkc-foot');
    if (!foot) return;
    let hints = (c && c.hints ? c.hints.slice() : []);
    // H6: Start é sempre Perfil e Select é sempre Configurações fora de uma camada; a dica da tela
    // para esses botões (ex.: "Não instalados" na Biblioteca, que segue no botão da linha de abas) não vale mais
    if (!layerOpen()) hints = hints.filter(h => h.btn !== 'menu' && h.btn !== 'view');
    const add = (btn, label) => { if (!hints.some(h => h.btn === btn)) hints.push({ btn, label }); };
    if (layerOpen()) {
      add('home', t('Guia'));
    } else {
      if (section === 'library' && lib()) libDeep = lib().isDeep();
      if (zone === 'content') {
        const backWord = section === 'library' && libDeep ? ((lib() && lib().backLabel && lib().backLabel()) || t('Plataformas')) : section === 'apps' && apps() && apps().inside() ? apps().backLabel() : section === 'home' ? t('Ir para a barra') : t('Início');
        add('ok', t('Selecionar'));
        add('back', backWord);
      } else if (section !== 'home' || zone !== 'bar') add('back', t('Início'));
      if (section === 'profile') add('lbrb', t('Aba')); // H11
      else add('lbrb', t('Seções'));
      if ((section === 'profile' && tab === 'activity') || section === 'library' || section === 'news' || section === 'store' || section === 'downloads' || section === 'music' || (section === 'apps' && apps() && apps().hasTabs())) add('ltrt', t('Aba'));
      add('menu', t('Perfil')); add('view', t('Configurações'));
      add('y', t('Buscar'));
      add('home', t('Guia'));
    }
    let sig = inputMode + '|' + padStyle + '|';
    for (let i = 0; i < hints.length; i++) sig += hints[i].btn + ':' + hints[i].label + ';';
    if (sig === lastFootSig) return;
    lastFootSig = sig;
    foot.innerHTML = hints.map(h => `<span class="fkc-hint"><span class="fkc-glyphs">${glyph(h.btn)}</span>${root.FORK_ESC ? root.FORK_ESC(h.label) : h.label}</span>`).join('');
  }

  // Abre a tela de hoje dentro da casca nova.
  function showHosted() {
    const host = $('.fkc-host');
    const mod = hosted();
    if (!host) return;
    host.classList.toggle('fkc-host-home', section === 'home' && !!home());
    if (section !== 'downloads' && downloads()) downloads().unmount();
    if (section !== 'music' && music()) music().unmount();
    if (cloudStorage()) cloudStorage().unmount();
    if (section === 'music' && music()) {
      if (mod) mod.unmount();
      if (home()) home().unmount();
      if (lib()) lib().unmount();
      if (news()) news().unmount();
      if (store()) store().unmount();
      if (profile()) profile().unmount();
      const req = pendingMusicReq;
      pendingMusicReq = null;
      music().mount(host, { engine, consoleMode: true, tab: req && req.tab, openWeb: !!(req && req.openWeb) });
      return;
    }
    if (section === 'downloads' && downloads()) {
      if (mod) mod.unmount();
      if (home()) home().unmount();
      if (lib()) lib().unmount();
      if (news()) news().unmount();
      if (store()) store().unmount();
      if (profile()) profile().unmount();
      const req = pendingDownloadsReq;
      pendingDownloadsReq = null;
      downloads().mount(host, { engine, consoleMode: true, tab: req && req.tab });
      return;
    }
    if (section === 'home' && home()) {
      if (apps()) apps().unmount();
      if (mod) mod.unmount();
      if (lib()) lib().unmount();
      if (news()) news().unmount();
      if (store()) store().unmount();
      if (profile()) profile().unmount();
      if (achievements()) achievements().unmount();
      if (captures()) captures().unmount();
      if (saves()) saves().unmount();
      home().mount(host, ctx, homeShell);
      return;
    }
    if (home()) home().unmount();
    if (section !== 'apps' && apps()) apps().unmount();
    if (section === 'apps' && apps()) {
      for (const m of [mod, lib(), news(), store(), profile(), achievements(), captures(), saves()]) if (m) m.unmount();
      const req = pendingAppsReq;
      pendingAppsReq = null;
      apps().mount(host, ctx, engine, { backdrop: homeShell.backdrop, modalHost: () => $('.fkc') }, req);
      return;
    }
    if (section === 'library' && lib()) {
      if (mod) mod.unmount();
      if (news()) news().unmount();
      if (store()) store().unmount();
      if (profile()) profile().unmount();
      if (achievements()) achievements().unmount();
      if (captures()) captures().unmount();
      if (saves()) saves().unmount();
      lib().mount(host, ctx, engine);
      return;
    }
    if (lib()) lib().unmount();
    if (section === 'news' && news()) {
      if (mod) mod.unmount();
      if (store()) store().unmount();
      if (profile()) profile().unmount();
      if (achievements()) achievements().unmount();
      if (captures()) captures().unmount();
      if (saves()) saves().unmount();
      const key = pendingNewsKey;
      pendingNewsKey = '';
      news().mount(host, ctx, engine, key);
      return;
    }
    if (news()) news().unmount();
    if (section === 'store' && store()) {
      if (mod) mod.unmount();
      if (profile()) profile().unmount();
      if (achievements()) achievements().unmount();
      if (captures()) captures().unmount();
      if (saves()) saves().unmount();
      const req = pendingStoreReq;
      pendingStoreReq = null;
      store().mount(host, ctx, engine, req);
      return;
    }
    if (store()) store().unmount();
    if (section === 'profile' && tab === 'overview' && profile()) {
      if (mod) mod.unmount();
      if (achievements()) achievements().unmount();
      if (captures()) captures().unmount();
      if (saves()) saves().unmount();
      profile().mount(host, ctx, {
        setTab,
        openGame: (g, sh) => ctx && ctx.openDetails && ctx.openDetails(g, sh),
        goSection: setSection,
        syncAvatar,
        modalHost: () => $('.fkc')
      }, engine);
      return;
    }
    if (profile()) profile().unmount();
    if (section === 'profile' && tab === 'achievements' && achievements()) {
      if (mod) mod.unmount();
      if (captures()) captures().unmount();
      if (saves()) saves().unmount();
      achievements().mount(host, ctx, {
        openGameTab: (g, sh, initTab) => ctx && ctx.openDetails && ctx.openDetails(g, sh, initTab),
        modalHost: () => $('.fkc')
      }, engine);
      return;
    }
    if (achievements()) achievements().unmount();
    if (section === 'profile' && tab === 'captures' && captures()) {
      if (mod) mod.unmount();
      if (saves()) saves().unmount();
      captures().mount(host, ctx, {
        modalHost: () => $('.fkc')
      }, engine);
      return;
    }
    if (captures()) captures().unmount();
    if (section === 'profile' && tab === 'saves' && saves()) {
      if (mod) mod.unmount();
      saves().mount(host, ctx, {
        modalHost: () => $('.fkc')
      }, engine);
      return;
    }
    if (saves()) saves().unmount();
    if (section === 'profile' && tab === 'cloud' && cloudStorage()) {
      if (mod) mod.unmount();
      cloudStorage().mount(host, ctx, { engine, openGame: (g, sh, view) => ctx && ctx.openDetails && ctx.openDetails(g, sh, view) });
      return;
    }
    if (section === 'profile' && tab === 'saves') {
      if (mod) mod.unmount();
      host.innerHTML = `<div class="fkc-panel"><p class="fkc-lead">${t('O Cofre de saves guarda e restaura os saves dos seus jogos.')}</p>
        <button type="button" class="fkc-btn" data-open-saves data-fx data-fx-group="content" data-fx-id="open-saves" data-fx-hints="ok:${t('Abrir o Cofre')}">${t('Abrir o Cofre de saves')}</button></div>`;
      host.querySelector('[data-open-saves]').addEventListener('click', () => { if (root.FORK_HUB) root.FORK_HUB.openTool('saves'); });
      return;
    }
    if (section === 'profile' && tab === 'activity' && root.FORK_ACTIVITY && typeof root.FORK_ACTIVITY.renderInto === 'function') {
      if (mod) mod.unmount();
      host.innerHTML = '<div class="fkc-activity-host"></div>';
      const box = host.querySelector('.fkc-activity-host');
      Promise.resolve(root.FORK_ACTIVITY.renderInto(box, ctx)).catch(e => {
        log('[fork:console] activity renderInto failed:', e && e.message);
        host.innerHTML = `<div class="fkc-panel"><p class="fkc-lead">${t('Não foi possível carregar as atividades.')}</p><button type="button" class="fkc-btn" data-retry-tab data-fx data-fx-group="content" data-fx-id="retry-tab" data-fx-hints="ok:${t('Tentar novamente')}">${t('Tentar novamente')}</button></div>`;
        const rb = host.querySelector('[data-retry-tab]');
        if (rb) rb.addEventListener('click', () => showHosted());
      });
      return;
    }
    if (!mod) {
      host.innerHTML = `<div class="fkc-panel"><p class="fkc-lead">${t('Esta tela não carregou.')}</p><button type="button" class="fkc-btn" data-retry-tab data-fx data-fx-group="content" data-fx-id="retry-tab" data-fx-hints="ok:${t('Tentar novamente')}">${t('Tentar novamente')}</button></div>`;
      const rb = host.querySelector('[data-retry-tab]');
      if (rb) rb.addEventListener('click', () => showHosted());
      log('[fork:console] FORK_LAYOUT_PLATFORM_HUB ausente');
      return;
    }
    const target = section === 'profile' ? PROFILE_TABS.find(t => t.id === tab).mod : SECTIONS.find(s => s.id === section).mod;
    mod.mount(host, ctx);
    mod.setMod(target);
  }

  function setSection(id, keepZone) {
    if (!STOPS.includes(id)) id = 'home';
    section = id;
    libDeep = false;
    engine.setScreen(id);
    paintSelection();
    showHosted();
    if (!keepZone) toContent();
  }

  function setTab(id) {
    tab = PROFILE_TABS.some(t => t.id === id) ? id : 'overview';
    engine.setScreen('profile-' + tab);
    paintSelection();
    showHosted();
    toContent();
  }

  function toContent() {
    zone = 'content';
    ensureContent();
    paintFooter(engine.context());
  }

  // Abas nunca recebem o foco do controle nem das setas: trocam por LB/RB (LT/RT nas de dentro da tela) ou pelo clique, e o
  // foco fica sempre abaixo delas (dono, 22/12/2026). Chamado ao entrar na tela, depois de cada ação e quando ela redesenha.
  function ensureContent() {
    const host = $('.fkc-host');
    if (!host || !engine || zone !== 'content' || engine.top()) return false;
    const f = engine.focused();
    if (f && host.contains(f) && !f.hasAttribute('data-fx-tab') && f.getClientRects().length) return true;
    if (host.querySelector('.fk-pad-focus')) return true; // tela hospedada com o foco próprio (Atividade)
    if (engine.enterGroup('content', host)) return true;
    const first = Array.from(host.querySelectorAll('[data-fx]:not([data-fx-tab])')).find(el => el.getClientRects().length);
    if (first) return engine.focus(first, 'restore');
    if (!host.querySelector('[data-fx]') && root.FORK_HUB && root.FORK_HUB.ensureInitialFocus) {
      if (f) f.classList.remove('fx-focus');
      return !!root.FORK_HUB.ensureInitialFocus(host);
    }
    return false; // ainda carregando: o observador da casca chama de novo quando o conteúdo chegar
  }
  let watchQueued = false;
  function watchContent() {
    if (watchQueued) return;
    watchQueued = true;
    root.requestAnimationFrame(() => { watchQueued = false; if (rootEl) ensureContent(); });
  }

  function toBar() {
    // B sai da tela para o Início; no Início vai aos ícones do topo (Amigos, Notificações, Configurações e Perfil)
    if (section !== 'home') { setSection('home'); return; }
    zone = 'bar';
    engine.focus($('[data-tool="friends"]'));
  }

  // Ponto único de entrada das ações vindas do manager.
  function handle(act) {
    const r = route(act);
    if (rootEl && engine) ensureContent(); // trocar de aba redesenha a tela: o foco volta para baixo dela
    return r;
  }
  function route(act) {
    if (!rootEl || !engine) return false;
    // Camada por cima (perfil do jogo ou gaveta de notificações): recebe todas as ações antes da casca.
    if (layerOpen()) {
      if (act === 'home') { if (root.FORK_HUB) root.FORK_HUB.openGuide(); return true; }
      engine.handle(act);
      paintFooter(engine.context());
      return true;
    }
    if (libraryDirty) refreshLibrary();
    // Na Biblioteca, com as Capas 3D ligadas em Configurações, o Y troca a grade pela vista 3D; fora dela, o Y busca
    // Capas 3D: a tecla R gira a caixa da frente em passos de 90 graus (o analógico direito gira direto, no manager)
    if (act === 'rs') { if (section === 'library' && root.FORK_LIB3D) root.FORK_LIB3D.spin(90, true); return true; }
    if (act === 'y' && section === 'library' && lib() && lib().toggle3d && lib().toggle3d()) return true;
    if (act === 'y' || act === 'search') { openSearch(); return true; }
    // [FORK] HOME-FOCO-NO-JOGO H11: dentro do Perfil, LB/RB troca as abas dele (no lugar de LT/RT).
    if ((act === 'lb' || act === 'rb') && section === 'profile') { setTab(root.FORK_FOCUS.cycle(PROFILE_TABS.map(pt => pt.id), tab, act === 'rb' ? 1 : -1)); return true; }
    if (act === 'lb' || act === 'rb') { setSection(root.FORK_FOCUS.cycle(LB_STOPS, section, act === 'rb' ? 1 : -1)); return true; }
    if (act === 'lt' || act === 'rt') {
      if (section === 'library' && lib()) {
        zone = 'content';
        lib().handleAction(act, engine);
        libDeep = lib().isDeep();
        paintFooter(engine.context());
        return true;
      }
      if (section === 'apps' && apps()) {
        zone = 'content';
        apps().handleAction(act, engine);
        paintFooter(engine.context());
        return true;
      }
      if (section === 'news' && news()) {
        zone = 'content';
        news().handleAction(act, engine);
        paintFooter(engine.context());
        return true;
      }
      if (section === 'store' && store()) {
        zone = 'content';
        store().handleAction(act, engine);
        paintFooter(engine.context());
        return true;
      }
      if (section === 'downloads' && downloads()) {
        zone = 'content';
        downloads().handleAction(act, engine);
        paintFooter(engine.context());
        return true;
      }
      if (section === 'music' && music()) {
        zone = 'content';
        music().handleAction(act, engine);
        paintFooter(engine.context());
        return true;
      }
      if (section !== 'profile') return true;
      // as abas do Perfil são do LB/RB; LT/RT troca as de dentro da Atividade (Visão geral e Retrospectiva)
      const inner = tab === 'activity' && rootEl.querySelector('.fkc-activity-host [data-atab]:not(.active)');
      if (inner) inner.click();
      return true;
    }
    // [FORK] HOME-FOCO-NO-JOGO H6: Start abre o Perfil e Select (View) abre Configurações.
    if (act === 'view') { onTool('settings'); return true; }
    if (act === 'menu') { openProfile(); return true; }
    if (act === 'home') { if (root.FORK_HUB) root.FORK_HUB.openGuide(); return true; }

    if (zone === 'content') {
      if (/^(up|down|left|right|ok)$/.test(act) && !ensureContent() && $('.fkc-host').querySelector('[data-fx]')) return true; // nada para focar ainda
      const mod = hosted();
      if (act === 'back' && !(section === 'apps' && apps()) && !(section === 'library' && lib()) && !(section === 'news' && news()) && !(section === 'store' && store()) && !(section === 'profile' && tab === 'overview' && profile()) && !(section === 'profile' && tab === 'achievements' && achievements()) && !(section === 'profile' && tab === 'captures' && captures()) && !(section === 'profile' && tab === 'saves' && saves()) && !(section === 'profile' && tab === 'cloud' && cloudStorage())) {
        if (section === 'library' && libDeep && mod) { libDeep = false; mod.setMod('platforms'); paintFooter(engine.context()); return true; }
        toBar();
        return true;
      }
      if (section === 'library' && lib()) {
        const r = lib().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'apps' && apps()) {
        const r = apps().handleAction(act, engine);
        if (r === 'bar') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'news' && news()) {
        const r = news().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'store' && store()) {
        const r = store().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'downloads' && downloads()) {
        const r = downloads().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'music' && music()) {
        const r = music().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'profile' && tab === 'overview' && profile()) {
        const r = profile().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'profile' && tab === 'achievements' && achievements()) {
        const r = achievements().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'profile' && tab === 'captures' && captures()) {
        const r = captures().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'profile' && tab === 'saves' && saves()) {
        const r = saves().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'profile' && tab === 'cloud' && cloudStorage()) {
        const r = cloudStorage().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'home' && home()) {
        const r = home().handleAction(act, engine);
        if (r === 'bar' && act !== 'up') toBar();
        else paintFooter(engine.context());
        return true;
      }
      if (section === 'library' && act === 'ok') { libDeep = true; paintFooter(engine.context()); }
      // o painel do Cofre é nosso (foco espacial); as telas de hoje navegam com o próprio handleAction
      if (section === 'profile' && tab === 'saves') { if (engine.handle(act)) { zone = engine.context().group === 'content' ? 'content' : 'bar'; return true; } }
      else if (mod && mod.handleAction(act)) return true;
      return true;
    }

    // zona da barra (e abas do Perfil)
    if (act === 'down') {
      // no Perfil as abas ficam na própria barra (grupo "bar"): baixo entra no conteúdo da aba, como nas seções (antes ia
      // para um grupo "tabs" que não existe mais e o foco não saía da aba; dono, 01/12/2026)
      toContent();
      return true;
    }
    if (act === 'back') { if (section !== 'home') setSection('home'); else toContent(); return true; }
    if (act === 'ok') {
      const f = engine.focused();
      if (f && f.hasAttribute('data-sec')) { const id = f.getAttribute('data-sec'); if (id !== section) setSection(id); else toContent(); return true; }
      if (f) f.click();
      return true;
    }
    engine.handle(act);
    return true;
  }

  function onTool(id) {
    if (id === 'guide') { if (root.FORK_HUB) root.FORK_HUB.openGuide(); return; }
    if (id === 'search') { openSearch(); return; }
    if (id === 'friends') {
      if (root.FORK_CONSOLE_FRIENDS && engine && rootEl) root.FORK_CONSOLE_FRIENDS.open(rootEl, engine);
      return;
    }
    if (id === 'notif') {
      if (root.FORK_CONSOLE_NOTIFICATIONS && engine && rootEl) { root.FORK_CONSOLE_NOTIFICATIONS.open(rootEl, engine); return; }
      if (root.FORK_HUB) root.FORK_HUB.openGuide();
      return;
    }
    if (id === 'downloads') {
      openDownloads();
      return;
    }
    if (id === 'music') {
      openMusic();
      return;
    }
    if (id === 'settings' && ctx && ctx.openSettings) ctx.openSettings({});
  }

  function openProfile(tabId) {
    tab = PROFILE_TABS.some(t => t.id === tabId) ? tabId : 'overview';
    setSection('profile');
    if (tabId) setTab(tabId); // a mesma seção com outra aba
  }

  let hostWatch = null;
  let libraryDirty = false;
  // A varredura pode terminar depois da primeira montagem da casca.
  function refreshLibrary() {
    if (!rootEl || !engine) return;
    // [FORK] CONSOLE-AJUSTES 4: perfil aberto troca a arte na hora; a grade por baixo é redesenhada ao fechar
    const G = root.FORK_CONSOLE_GAME;
    if (gameOpen() || (G && G.isOpen && G.isOpen())) {
      libraryDirty = true;
      if (G && G.refreshArt) G.refreshArt();
      return;
    }
    libraryDirty = false;
    if (section === 'library' && lib() && lib().isDeep() && lib().refreshGrid) { lib().refreshGrid(); return; }
    if (section === 'apps' && apps()) { apps().refresh(); return; }
    if (section !== 'home' && (section !== 'library' || (lib() && lib().isDeep()))) return;
    // a varredura terminou com a Biblioteca aberta: a aba em uso continua (antes voltava sozinha para Plataformas)
    const aba = section === 'library' && lib() ? lib().getTab() : '';
    if (aba === 'downloads' || aba === 'repacks') return; // não mostram a lista de jogos
    // na abertura o Início monta antes da varredura, só com o cartão Biblioteca: quando os jogos chegam, o foco é do primeiro
    const semJogos = section === 'home' && zone === 'content' && !$('.fkh-tile[data-row]');
    const focused = engine.focused();
    const id = focused && focused.getAttribute('data-fx-id');
    const scroll = $('.fkh-scroll');
    const top = scroll ? scroll.scrollTop : 0;
    showHosted();
    if (aba) lib().keepTab(aba);
    const target = id && Array.from(rootEl.querySelectorAll('[data-fx-id]')).find(el => el.getAttribute('data-fx-id') === id);
    const primeiro = semJogos && $('.fkh-tile[data-row]');
    if (primeiro || target) engine.focus(primeiro || target, 'restore'); else ensureContent();
    const next = $('.fkh-scroll');
    if (next) next.scrollTop = top;
  }

  // [FORK] CONSOLE-AJUSTES-PLAN 4: o onerror das capas que a CSP bloqueia é tratado em default-covers.js
  function mount(el, context) {
    lastFootSig = '';
    rootEl = el;
    ctx = wrapCtx(context);
    el.classList.add('fkc-root');
    el.innerHTML = `<div class="fkc"><div class="fkc-backdrop" aria-hidden="true"><div class="fkh-bg-layer"></div><div class="fkh-bg-layer"></div></div>${barHtml()}<main class="fkc-content"><div class="fkc-host"></div></main><footer class="fkc-foot" aria-label="${t('Comandos')}"></footer></div>`;
    if (root.FORK_CONSOLE_FRIENDS) root.FORK_CONSOLE_FRIENDS.syncCount();
    engine = root.FORK_FOCUS.createEngine({
      root: () => rootEl,
      topModal: () => (root.FORK_MODAL ? root.FORK_MODAL.top() : null),
      lockX: ['bar', 'game-panels', 'game-shortcuts'], // na barra e nas fileiras do Palco, esquerda e direita ficam na fileira; só cima e baixo trocam
      log
    });
    offChange = engine.onChange(paintFooter);
    hostWatch = new root.MutationObserver(watchContent);
    hostWatch.observe($('.fkc-host'), { childList: true, subtree: true });
    el.querySelectorAll('[data-sec]').forEach(b => b.addEventListener('click', () => setSection(b.getAttribute('data-sec'))));
    el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.getAttribute('data-tab'))));
    el.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => onTool(b.getAttribute('data-tool'))));
    tick();
    syncAvatar();
    clockTimer = setInterval(tick, 15000);
    setSection(section);
    const fApi = root.boxshelf && root.boxshelf.fork;
    if (offSession) { offSession(); offSession = null; }
    offSession = fApi && fApi.onSessionSummary ? fApi.onSessionSummary(d => openSessionSummary(d)) : null;
    if (root.FORK_NOTIFICATIONS) root.FORK_NOTIFICATIONS.updateBadges();
    if (root.FORK_STEAM_DOWNLOADS) root.FORK_STEAM_DOWNLOADS.syncToolbarButtons();
    if (root.FORK_MUSIC_HUB) root.FORK_MUSIC_HUB.syncToolbarButtons();
    if (!accountsAsked) { // once per run; again on reopen or wake
      accountsAsked = true;
      openAccounts({ boot: true });
    }
    if (offProfilesAsk) { offProfilesAsk(); offProfilesAsk = null; }
    if (fApi && fApi.onProfilesAsk) offProfilesAsk = fApi.onProfilesAsk(ev => openAccounts({ boot: true, why: ev && ev.why }));
  }

  function unmount() {
    lastFootSig = '';
    libraryDirty = false;
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
    if (offChange) { offChange(); offChange = null; }
    if (hostWatch) { hostWatch.disconnect(); hostWatch = null; }
    if (offSession) { offSession(); offSession = null; }
    if (offProfilesAsk) { offProfilesAsk(); offProfilesAsk = null; }
    const mod = hosted();
    if (mod) mod.unmount();
    if (home()) home().unmount();
    if (game() && game().isOpen()) game().close(true);
    if (root.FORK_CONSOLE_NOTIFICATIONS && root.FORK_CONSOLE_NOTIFICATIONS.isSessionSummaryOpen && root.FORK_CONSOLE_NOTIFICATIONS.isSessionSummaryOpen()) {
      root.FORK_CONSOLE_NOTIFICATIONS.closeSessionSummary();
    }
    if (root.FORK_CONSOLE_NOTIFICATIONS && root.FORK_CONSOLE_NOTIFICATIONS.isOpen()) root.FORK_CONSOLE_NOTIFICATIONS.close();
    if (searchLayer() && searchLayer().isOpen()) searchLayer().close();
    if (apps()) apps().unmount();
    if (lib()) lib().unmount();
    if (news()) news().unmount();
    if (store()) store().unmount();
    if (downloads()) downloads().unmount();
    if (music()) music().unmount();
    if (profile()) profile().unmount();
    if (achievements()) achievements().unmount();
    if (captures()) captures().unmount();
    if (saves()) saves().unmount();
    if (cloudStorage()) cloudStorage().unmount();
    if (engine) engine.reset();
    engine = null;
    if (rootEl) { rootEl.classList.remove('fkc-root'); rootEl.innerHTML = ''; }
    rootEl = null;
  }

  root.FORK_CONSOLE = {
    STOPS, PROFILE_TABS, ICONS, emptyState, platLogo, glyph, setInputMode, setPadStyle, detectPadStyle,
    getInputMode: () => inputMode,
    mount, unmount, handle, openProfile, refreshLibrary,
    refreshIfDirty: () => { if (libraryDirty) refreshLibrary(); }, // [FORK] CONSOLE-AJUSTES 4: o perfil fechou depois de uma arte nova
    openSearch, openNews, openStore, openDownloads, openMusic, openApps, openLibraryPlatform, openSessionSummary,
    goSection: id => setSection(id),
    openGame: (g, shelf) => ctx && ctx.openDetails && ctx.openDetails(g, shelf),
    isMounted: () => !!rootEl,
    getCtx: () => ctx,
    getSection: () => section,
    getTab: () => tab
  };
})(window);
