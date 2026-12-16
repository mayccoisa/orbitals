'use strict';
// [FORK] Configurações do Modo Console — badges SVG, bandeiras e dicas do seletor estilo PS5
// Carregado sob demanda junto com console-settings.js (0 KB na abertura). Zero emojis.
(() => {
  const SV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
  const ICONS = {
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
    globe: SV + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    sound: SV + '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    pad: SV + '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.32 5H6.68a4 4 0 0 0-3.98 3.59l-.6 6.06A3 3 0 0 0 5.08 18c1.04 0 1.92-.62 2.4-1.5L8.5 15h7l1.02 1.5c.48.88 1.36 1.5 2.4 1.5a3 3 0 0 0 2.98-3.35l-.6-6.06A4 4 0 0 0 17.32 5z"/></svg>',
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    library: SV + '<path d="M16 6l4 14M12 6v14M8 8v12M4 4v16"/></svg>',
    cloud: SV + '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
    display: SV + '<rect x="2" y="4" width="13" height="10" rx="2"/><path d="M6 18h5M8.5 14v4"/><rect x="17" y="4" width="5" height="14" rx="1.5"/><circle cx="19.5" cy="13" r="1.2"/></svg>',
    saves: SV + '<path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h8V4M8 14h8v7H8z"/></svg>',
    updown: SV + '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></svg>'
  };

  const FLAGS = {
    pt: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#009b3a"/><polygon points="15,2.5 26.5,10 15,17.5 3.5,10" fill="#ffdf00"/><circle cx="15" cy="10" r="4.2" fill="#002776"/><path d="M11.2 9.2c2.5-.8 5.4-.4 7.6 1.1" fill="none" stroke="#fff" stroke-width="0.9"/></svg>',
    en: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#b22234"/><path d="M0 3h30M0 6.5h30M0 10h30M0 13.5h30M0 17h30" stroke="#fff" stroke-width="1.6"/><rect width="13.5" height="10.8" fill="#3c3b6e"/><g fill="#fff"><circle cx="2.5" cy="2.5" r="0.7"/><circle cx="6.5" cy="2.5" r="0.7"/><circle cx="10.5" cy="2.5" r="0.7"/><circle cx="4.5" cy="5.4" r="0.7"/><circle cx="8.5" cy="5.4" r="0.7"/><circle cx="2.5" cy="8.2" r="0.7"/><circle cx="6.5" cy="8.2" r="0.7"/><circle cx="10.5" cy="8.2" r="0.7"/></g></svg>',
    es: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/><rect x="6" y="7.5" width="3.2" height="5" rx="0.8" fill="#aa151b"/></svg>',
    fr: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ed2939"/></svg>',
    de: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#111"/><rect y="6.7" width="30" height="6.7" fill="#dd0000"/><rect y="13.3" width="30" height="6.7" fill="#ffce00"/></svg>',
    it: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ce2b37"/></svg>',
    ja: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5.5" fill="#bc002d"/></svg>'
  };

  function badgeHtml(rowId, key, sm) {
    const sz = sm ? ' is-sm' : '';
    const k = String(key == null ? '' : key).toLowerCase();
    if (rowId === 'language') {
      const svg = FLAGS[k] || FLAGS[k.split('-')[0]];
      return svg ? `<span class="fkcs-flag${sz}" aria-hidden="true">${svg}</span>` : `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.globe}</span>`;
    }
    if (rowId === 'startMode') return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${k === 'desktop' ? ICONS.modeDesktop : ICONS.modeConsole}</span>`;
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
      const sw = { off: 'linear-gradient(135deg,#3c3a37 0%,#12151c 100%)', aureum: 'linear-gradient(135deg,#e5b85c 0%,#3a2b12 100%)', matrix: 'linear-gradient(135deg,#3ed480 0%,#0d2a1b 100%)' };
      return `<span class="fkcs-swatch${sz}" style="background:${sw[k] || sw.off}" aria-hidden="true"></span>`;
    }
    if (rowId === 'soundVolume' || rowId === 'musicVolume') {
      const n = parseFloat(k);
      return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${n <= 0.35 ? ICONS.spdSlow : n <= 0.7 ? ICONS.spdMed : ICONS.spdFast}</span>`;
    }
    if (rowId === 'soundTheme' || rowId === 'bootSound' || rowId === 'audioOut') return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.sound}</span>`;
    if (rowId === 'musicTrack') return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.music}</span>`;
    if (rowId === 'autoLoginProfile') return `<span class="fkcs-opt-ico${sz}" aria-hidden="true">${ICONS.user}</span>`;
    return '';
  }

  function hintText(rowId, key, t) {
    if (rowId === 'startMode') return key === 'desktop' ? t('Janela para mouse e teclado') : t('Tela cheia para TV e controle');
    if (rowId === 'padButtons') return key === 'auto' ? t('Detecta automaticamente') : key === 'ps' ? 'DualSense · DualShock' : key === 'xbox' ? 'Xbox · XInput' : key === 'nintendo' ? 'Pro Controller · Joy-Con' : '';
    if (rowId === 'padConfirm') return key === 'auto' ? t('Padrão do controle') : key === 'a' ? 'A · ✕' : key === 'b' ? 'B · ○' : '';
    if (rowId === 'luckyThemeSession') return key === 'off' ? t('Tema Console padrão') : key === 'aureum' ? t('Dourado atmosférico') : key === 'matrix' ? t('Verde fosforescente') : '';
    return '';
  }

  function catDesc(catId, t) {
    if (catId === 'system') return t('Idioma, inicialização no Windows, atualizações, Steam e energia');
    if (catId === 'library') return t('Jogos locais, capas 3D, emuladores, lojas de PC e recompilações');
    if (catId === 'cloud') return t('Sincronização entre aparelhos, perfis, conquistas e Discord');
    if (catId === 'display') return t('Escala na TV, botões na tela, animações reduzidas e tema raro');
    if (catId === 'sound') return t('Efeitos sonoros, música de fundo, som do Museu e dispositivo de saída');
    if (catId === 'pad') return t('Mapeamento de botões, vibração, Menu do Guia no jogo e emuladores');
    if (catId === 'saves') return t('Memory Card, backup automático de saves e pasta de capturas');
    return '';
  }

  function pickerHtml(picker, esc, t) {
    if (!picker) return '';
    return `<div class="fkcs-picker-backdrop" data-cs-picker-bg><div class="fkcs-picker" role="listbox" aria-label="${esc(picker.title)}"><div class="fkcs-picker-head"><div class="fkcs-picker-title">${esc(picker.title)}</div>${picker.sub ? `<div class="fkcs-picker-sub">${esc(picker.sub)}</div>` : ''}</div><div class="fkcs-picker-list fk-modal-body">${picker.opts.map(([k, label], i) => {
      const badge = badgeHtml(picker.rowId, k, false);
      const hint = hintText(picker.rowId, k, t);
      return `<button type="button" class="fkcs-picker-opt${i === picker.idx ? ' fk-pad-focus' : ''}" data-cs-opt="${i}" role="option" aria-selected="${k === picker.curKey ? 'true' : 'false'}"><span class="fkcs-picker-check" aria-hidden="true">${k === picker.curKey ? ICONS.check : ''}</span>${badge}<span class="fkcs-picker-label">${esc(label)}</span>${hint ? `<span class="fkcs-picker-hint">${esc(hint)}</span>` : ''}</button>`;
    }).join('')}</div></div></div>`;
  }

  function l1Html(cats, catIdx, catMeta, esc, t) {
    return `<div class="fkcs-l1"><div class="fkcs-l1-list fk-modal-body" aria-label="${esc(t('Categorias'))}">${cats.map((c, i) => {
      const meta = catMeta(c.id);
      return `<button type="button" class="fkcs-l1-item${i === catIdx ? ' fk-pad-focus' : ''}" data-cs-l1="${i}"><span class="fkcs-l1-ico" aria-hidden="true">${c.icon}</span><span class="fkcs-l1-text"><span class="fkcs-l1-name">${esc(c.name)}</span><span class="fkcs-l1-desc">${esc(catDesc(c.id, t))}</span></span>${meta ? `<span class="fkcs-l1-meta">${esc(meta)}</span>` : ''}</button>`;
    }).join('')}</div></div>`;
  }

  function accountCardHtml(snap, prof, timeAgo, esc, t) {
    const hub = snap.hub || {};
    const dev = hub.device || {};
    const kindMap = { desktop: t('PC'), laptop: t('Notebook'), handheld: t('Portátil') };
    const devLine = [dev.name || hub.deviceName || '', kindMap[dev.kind]].filter(Boolean).join(' · ');
    const name = (prof && prof.name) || (hub.hasKey ? t('Conta conectada') : t('Sem conta conectada'));
    const initials = String((prof && prof.name) || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const last = [hub.lastPushAt, hub.lastPullAt].filter(Boolean).sort().pop();
    const ago = hub.hasKey && last ? timeAgo(last) : '';
    return `<div class="fkcs-account"><span class="fkcs-avatar" aria-hidden="true">${esc(initials)}</span><span class="fkcs-account-main"><span class="fkcs-account-name">${esc(name)}</span>${devLine ? `<span class="fkcs-account-dev"><span class="fkcs-mini-ico" aria-hidden="true">${ICONS.pad}</span>${esc(devLine)}</span>` : ''}</span>${ago ? `<span class="fkcs-chip"><span class="fkcs-mini-ico" aria-hidden="true">${ICONS.cloud || ''}</span>${esc(t('Sincronizado {quando}', { quando: ago }))}</span>` : ''}</div>`;
  }

  function footHtml(ctx, row, esc, t, icons) {
    const parts = [];
    if (ctx.picker) {
      parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-a">A</span>${esc(t('Confirmar'))}</span>`);
      parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill" aria-hidden="true">${icons.updown}</span>${t('Navegar')}</span>`);
      parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-b">B</span>${t('Cancelar')}</span>`);
      return parts.join('');
    }
    const verb = ctx.level === 1 || ctx.zone === 'cats' ? t('Abrir') : (row ? (row.type === 'action' ? row.btn : ctx.verb[row.type]) : '');
    if (verb) parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-a">A</span>${esc(verb)}</span>`);
    parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill" aria-hidden="true">${icons.updown}</span>${t('Navegar')}</span>`);
    if (ctx.level === 2 && !ctx.sub) parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill">LB</span><span class="fkcs-glyph g-pill">RB</span>${t('Categoria')}</span>`);
    parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-b">B</span>${t('Voltar')}</span>`);
    parts.push(`<span class="fkcs-hint"><span class="fkcs-glyph g-pill" aria-hidden="true">${icons.pad}</span>${t('Guia')}</span>`);
    return parts.join('');
  }

  const VOL_STEPS = [['0.1', '10%'], ['0.2', '20%'], ['0.3', '30%'], ['0.4', '40%'], ['0.5', '50%'], ['0.6', '60%'], ['0.7', '70%'], ['0.8', '80%'], ['0.9', '90%'], ['1', '100%']];
  const bootSounds = t => [['chime', 'Chime'], ['bloom', 'Bloom'], ['spark', 'Spark'], ['hush', 'Hush'], ['off', t('Desligado')]];
  function soundThemeOpts(packs, t) {
    const base = (window.Sound && window.Sound.choices)
      ? window.Sound.choices().filter(c => c && c.ready !== false).map(c => [c.id, c.name])
      : [['xbox', 'Console (Xbox)'], ['disc', t('Era do disco')], ['handheld', t('Portátil')], ['living', t('Sala de estar')], ['aero', 'Aero'], ['melody', t('Melodia')], ['musicbox', t('Caixa de música')], ['instrument', t('Instrumento')]];
    const seen = new Set(base.map(x => x[0]));
    for (const p of (Array.isArray(packs) ? packs : [])) {
      if (p && p.id && !seen.has('pack:' + p.id)) base.push(['pack:' + p.id, p.name || p.id]);
    }
    return base;
  }
  function musicTrackOpts(t) {
    const base = [['drift', 'Drift'], ['night', 'Night'], ['glow', 'Glow']];
    if (window.boxshelf && window.boxshelf.musicList) base.push(['mine', t('Sua música')]);
    base.push(['off', t('Desligada')]);
    return base;
  }
  function nearestStep(val, def) {
    const n = typeof val === 'number' && isFinite(val) ? val : def;
    let best = VOL_STEPS[0][0], bestD = Infinity;
    for (const [k] of VOL_STEPS) { const d = Math.abs(parseFloat(k) - n); if (d < bestD) { bestD = d; best = k; } }
    return best;
  }
  function applySoundLive(patch, bridge, saveUiPatch, getCfg) {
    if (bridge && bridge.applySound) { bridge.applySound(patch); return; }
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

  window.FORK_CONSOLE_SETTINGS_PS5 = { ICONS, FLAGS, badgeHtml, hintText, catDesc, pickerHtml, l1Html, accountCardHtml, footHtml, VOL_STEPS, bootSounds, soundThemeOpts, musicTrackOpts, nearestStep, applySoundLive };
})();
