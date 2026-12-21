'use strict';
// [FORK] Modal de remapeamento, sincronização e combos de controle (por perfil) de emuladores.
// Acessível por Configurações -> Controle -> Atalhos dos emuladores (Console e Desktop) ou openModal(emuId).
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js

  const EMU_ICONS = {
    retroarch: {
      svg: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M7.5 6h2v2h5V6h2v2h1.5v3h2v4h-2v2h-2v2h-2v-2h-4v2H8v-2H6v-2H4v-4h2V8h1.5V6zm1.5 5v2h2v-2H9zm4 0v2h2v-2h-2z"/></svg>'
    },
    pcsx2: { img: 'fork/logos/ps2.png' },
    dolphin: { img: 'fork/logos/gc.png' },
    ppsspp: { img: 'fork/logos/psp.png' },
    duckstation: { img: 'fork/logos/psx.png' },
    azahar: { img: 'fork/logos/n3ds.png' },
    citra: { img: 'fork/logos/n3ds.png' },
    eden: { img: 'fork/logos/sw.png' },
    yuzu: { img: 'fork/logos/sw.png' },
    cemu: { img: 'fork/logos/wiiu.png' },
    rpcs3: { img: 'fork/logos/ps3.png' }
  };

  const SYS_LOGOS = {
    ps2: 'ps2', ps3: 'ps3', ps4: 'ps4', ps5: 'ps5', psp: 'psp', psx: 'psx', ps1: 'psx',
    gc: 'gc', gamecube: 'gc', wii: 'wii', wiiu: 'wiiu', n3ds: 'n3ds', '3ds': 'n3ds',
    nds: 'nds', ds: 'nds', n64: 'n64', snes: 'snes', nes: 'nes', gba: 'gba', gb: 'gb', gbc: 'gbc',
    sw: 'sw', switch: 'sw', sw2: 'sw2', dreamcast: 'dreamcast', saturn: 'saturn',
    megadrive: 'megadrive', genesis: 'megadrive', mastersystem: 'mastersystem',
    arcade: 'arcade', mame: 'arcade', fbneo: 'arcade', x360: 'x360', xbox: 'xbox'
  };

  const GP_IDX_TO_TOKEN = {
    0: 'a', 1: 'b', 2: 'x', 3: 'y',
    4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt',
    8: 'view', 9: 'menu', 10: 'l3', 11: 'r3',
    12: 'up', 13: 'down', 14: 'left', 15: 'right'
  };

  const PAD_ORDER = ['lt', 'rt', 'lb', 'rb', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right', 'a', 'b', 'x', 'y'];
  const PAD_LABELS = {
    lt: 'LT', rt: 'RT', lb: 'LB', rb: 'RB', view: 'View', menu: 'Menu',
    l3: 'L3', r3: 'R3', up: '↑', down: '↓', left: '←', right: '→',
    a: 'A', b: 'B', x: 'X', y: 'Y'
  };

  function resolveIconEntry(idOrName) {
    const raw = String(idOrName || '').trim().toLowerCase();
    if (!raw) return null;
    if (EMU_ICONS[raw]) return EMU_ICONS[raw];
    if (SYS_LOGOS[raw]) return { img: `fork/logos/${SYS_LOGOS[raw]}.png` };
    if (/retroarch/.test(raw)) return EMU_ICONS.retroarch;
    if (/pcsx2/.test(raw)) return EMU_ICONS.pcsx2;
    if (/dolphin/.test(raw)) return EMU_ICONS.dolphin;
    if (/ppsspp/.test(raw)) return EMU_ICONS.ppsspp;
    if (/duckstation/.test(raw)) return EMU_ICONS.duckstation;
    if (/azahar|citra|lime3ds/.test(raw)) return EMU_ICONS.azahar;
    if (/eden|yuzu|suyu|sudachi|ryujinx/.test(raw)) return EMU_ICONS.eden;
    if (/cemu/.test(raw)) return EMU_ICONS.cemu;
    if (/rpcs3/.test(raw)) return EMU_ICONS.rpcs3;
    if (/xenia/.test(raw)) return { img: 'fork/logos/x360.png' };
    if (/shadps4/.test(raw)) return { img: 'fork/logos/ps4.png' };
    return null;
  }

  function renderEmuIcon(emuId, name) {
    const entry = resolveIconEntry(emuId) || resolveIconEntry(name);
    if (entry && entry.img) {
      return `<img class="fk-emu-emblem-img" src="${esc(entry.img)}" alt="${esc(name || emuId || '')}">`;
    }
    if (entry && entry.svg) return entry.svg;
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>';
  }

  function renderEmblem(idOrName, name, size) {
    const sz = size === 'lg' ? 'is-lg' : size === 'md' ? 'is-md' : 'is-sm';
    return `<span class="fk-emu-emblem ${sz}" aria-hidden="true">${renderEmuIcon(idOrName, name)}</span>`;
  }

  const ACTION_META = {
    save: {
      title: () => t('Salvar estado'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>'
    },
    load: {
      title: () => t('Carregar estado'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
    },
    slotPrev: {
      title: () => t('Slot anterior'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>'
    },
    slotNext: {
      title: () => t('Próximo slot'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>'
    },
    fastForward: {
      title: () => t('Acelerar'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg>'
    },
    pause: {
      title: () => t('Pausar emulador'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>'
    },
    shot: {
      title: () => t('Captura do emulador'),
      ico: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>'
    }
  };

  function eventToCombo(e) {
    if (!e) return '';
    const k = e.key || '';
    if (k === 'Control' || k === 'Shift' || k === 'Alt' || k === 'Meta') return '';
    const parts = [];
    if (e.ctrlKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.shiftKey) parts.push('shift');
    let main = '';
    if (/^F([1-9]|1[0-2])$/i.test(k)) main = k.toLowerCase();
    else if (k === ' ') main = 'space';
    else if (k === 'Tab') main = 'tab';
    else if (k === 'Enter') main = 'enter';
    else if (k === 'Backspace') main = 'backspace';
    else if (k === 'Insert') main = 'insert';
    else if (k === 'Delete') main = 'delete';
    else if (k === 'Home') main = 'home';
    else if (k === 'End') main = 'end';
    else if (k === 'PageUp') main = 'pageup';
    else if (k === 'PageDown') main = 'pagedown';
    else if (k === 'ArrowUp') main = 'up';
    else if (k === 'ArrowDown') main = 'down';
    else if (k === 'ArrowLeft') main = 'left';
    else if (k === 'ArrowRight') main = 'right';
    else if (k === '+') main = 'plus';
    else if (k === '-') main = 'minus';
    else if (/^[a-z0-9]$/i.test(k)) main = k.toLowerCase();
    else return '';
    parts.push(main);
    return parts.join('+');
  }

  function formatPart(p) {
    if (p === 'space') return t('Espaço');
    if (p === 'ctrl') return 'Ctrl';
    if (p === 'shift') return 'Shift';
    if (p === 'alt') return 'Alt';
    if (p === 'tab') return 'Tab';
    return String(p).toUpperCase();
  }

  function formatCombo(combo) {
    if (!combo) return t('Desativado');
    return String(combo).split('+').filter(Boolean).map(formatPart).join(' + ');
  }

  function formatPadCombo(combo) {
    if (!combo) return '';
    return String(combo).split('+').filter(Boolean).map(p => PAD_LABELS[p] || p.toUpperCase()).join(' + ');
  }

  function renderPadPills(combo) {
    if (!combo) return `<span class="fk-emu-pad-empty">${t('+ Definir no controle')}</span>`;
    return String(combo).split('+').filter(Boolean)
      .map(p => `<span class="fk-emu-pad-btn">${esc(PAD_LABELS[p] || p.toUpperCase())}</span>`)
      .join('<span class="fk-emu-plus">+</span>');
  }

  function readPressedGamepadTokens() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
    const pads = navigator.getGamepads() || [];
    const pressed = new Set();
    for (const gp of pads) {
      if (!gp || !gp.connected || !gp.buttons) continue;
      for (const [idxStr, tok] of Object.entries(GP_IDX_TO_TOKEN)) {
        const b = gp.buttons[Number(idxStr)];
        if (!b) continue;
        const down = (tok === 'lt' || tok === 'rt') ? (b.value > 0.45 || b.pressed) : b.pressed;
        if (down) pressed.add(tok);
      }
    }
    return [...pressed].sort((a, b) => PAD_ORDER.indexOf(a) - PAD_ORDER.indexOf(b));
  }

  async function openModal(initialEmuId) {
    const api = forkApi();
    if (!api || !api.emuHotkeysGet || !root.FORK_MODAL) return null;
    let state = await api.emuHotkeysGet();
    const emus = state.emulators || [];
    const requested = initialEmuId && emus.find(e => e.id === initialEmuId);
    const syncedFirst = emus.find(e => state.sync && state.sync[e.id] && state.sync[e.id].found);
    let activeEmu = (requested && requested.id) || (syncedFirst && syncedFirst.id) || (emus[0] && emus[0].id) || 'retroarch';
    // capture = { kind: 'pad' | 'key', actionId: string } | null
    let capture = null;
    let statusMsg = '';
    let statusTone = 'muted';
    let padRaf = 0;
    let padArmed = false;
    let padPeak = [];

    function stopPadPoll() {
      if (padRaf) { cancelAnimationFrame(padRaf); padRaf = 0; }
      padArmed = false;
      padPeak = [];
    }

    function startPadPoll(actId) {
      stopPadPoll();
      padArmed = false;
      padPeak = [];
      const tick = () => {
        if (!capture || capture.kind !== 'pad' || capture.actionId !== actId) { stopPadPoll(); return; }
        const cur = readPressedGamepadTokens();
        if (!padArmed) {
          if (cur.length === 0) padArmed = true;
          padRaf = requestAnimationFrame(tick);
          return;
        }
        if (cur.length > 0) {
          for (const b of cur) {
            if (!padPeak.includes(b) && padPeak.length < 3) padPeak.push(b);
          }
          padPeak.sort((a, b) => PAD_ORDER.indexOf(a) - PAD_ORDER.indexOf(b));
        } else if (padPeak.length > 0) {
          const combo = padPeak.join('+');
          capture = null;
          stopPadPoll();
          savePadSingle(actId, combo);
          return;
        }
        padRaf = requestAnimationFrame(tick);
      };
      padRaf = requestAnimationFrame(tick);
    }

    const back = root.FORK_MODAL.open({
      className: 'fk-mode-confirm fk-emu-hk-modal',
      ariaLabel: t('Atalhos do emulador'),
      html: '<div class="fk-mc fk-emu-hk-box"><div id="fkEmuHkBody" class="fk-emu-single">' + t('Carregando…') + '</div></div>',
      onClose: () => {
        capture = null;
        stopPadPoll();
        window.removeEventListener('keydown', onCaptureKey, true);
      }
    });

    function onCaptureKey(e) {
      if (!capture) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        capture = null;
        stopPadPoll();
        statusMsg = t('Gravação cancelada.');
        statusTone = 'muted';
        paint();
        return;
      }
      if (capture.kind !== 'key') return;
      e.preventDefault();
      e.stopPropagation();
      const combo = eventToCombo(e);
      if (!combo) return;
      const actId = capture.actionId;
      capture = null;
      saveKeySingle(actId, combo);
    }

    window.addEventListener('keydown', onCaptureKey, true);

    async function saveKeySingle(actId, value) {
      const current = Object.assign({}, (state.effective && state.effective[activeEmu]) || {});
      current[actId] = value;
      try {
        state = await api.emuHotkeysSave(activeEmu, current, undefined);
        const syncedFile = state.lastSync && state.lastSync.synced ? state.lastSync.fileName : '';
        if (value) {
          statusMsg = syncedFile
            ? t('Tecla salva ({tecla}) e sincronizada com {arquivo}.', { tecla: formatCombo(value), arquivo: syncedFile })
            : t('Tecla do emulador salva: {tecla}.', { tecla: formatCombo(value) });
        } else {
          statusMsg = syncedFile
            ? t('Tecla removida e sincronizada com {arquivo}.', { arquivo: syncedFile })
            : t('Tecla removida.');
        }
        statusTone = 'ok';
      } catch (e) {
        statusMsg = (e && e.message) || t('Erro ao salvar atalho.');
        statusTone = 'err';
      }
      paint();
    }

    async function savePadSingle(actId, padCombo) {
      const currentPad = Object.assign({}, (state.padCombos && state.padCombos[activeEmu]) || {});
      currentPad[actId] = padCombo;
      try {
        state = await api.emuHotkeysSave(activeEmu, undefined, currentPad);
        const profLabel = state.profileName ? ` (${state.profileName})` : '';
        const keyNow = state.effective && state.effective[activeEmu] && state.effective[activeEmu][actId];
        if (padCombo) {
          statusMsg = keyNow
            ? t('Controle salvo{perfil}: {combo} → {tecla}.', { perfil: profLabel, combo: formatPadCombo(padCombo), tecla: formatCombo(keyNow) })
            : t('Controle salvo{perfil}: {combo} (defina a tecla do emulador).', { perfil: profLabel, combo: formatPadCombo(padCombo) });
        } else {
          statusMsg = t('Atalho do controle removido{perfil}.', { perfil: profLabel });
        }
        statusTone = 'ok';
      } catch (e) {
        statusMsg = (e && e.message) || t('Erro ao salvar atalho do controle.');
        statusTone = 'err';
      }
      paint();
    }

    async function resetCurrent() {
      capture = null;
      stopPadPoll();
      try {
        state = await api.emuHotkeysReset(activeEmu);
        const syncedFile = state.lastSync && state.lastSync.synced ? state.lastSync.fileName : '';
        statusMsg = syncedFile
          ? t('Padrões restaurados e sincronizados com {arquivo}.', { arquivo: syncedFile })
          : t('Atalhos restaurados para o padrão.');
        statusTone = 'ok';
      } catch (e) {
        statusMsg = (e && e.message) || t('Erro ao restaurar padrões.');
        statusTone = 'err';
      }
      paint();
    }

    function stepEmulator(delta) {
      const list = state.emulators || [];
      if (list.length <= 1) return;
      const idx = Math.max(0, list.findIndex(e => e.id === activeEmu));
      activeEmu = list[(idx + delta + list.length) % list.length].id;
      capture = null;
      stopPadPoll();
      statusMsg = '';
      paint();
    }

    function paint() {
      const host = back.querySelector('#fkEmuHkBody');
      if (!host) return;
      const list = state.emulators || [];
      const curIdx = Math.max(0, list.findIndex(e => e.id === activeEmu));
      const curEmu = list[curIdx] || { id: activeEmu, name: activeEmu, tag: '' };
      const eff = (state.effective && state.effective[activeEmu]) || {};
      const padMap = (state.padCombos && state.padCombos[activeEmu]) || {};
      const ov = (state.overrides && state.overrides[activeEmu]) || {};
      const syncInfo = (state.sync && state.sync[activeEmu]) || { supported: false, found: false, fileName: '' };
      const hasCustom = Object.keys(ov).length > 0 || Object.keys(padMap).length > 0 || syncInfo.found;
      const profPrefix = state.profileName ? `${t('Perfil: {nome}', { nome: esc(state.profileName) })} · ` : '';

      const selectOpts = list.map(e => {
        const s = (state.sync && state.sync[e.id] && state.sync[e.id].found) ? ' ●' : '';
        const label = e.tag ? `${e.name} (${e.tag})${s}` : `${e.name}${s}`;
        return `<option value="${esc(e.id)}"${e.id === activeEmu ? ' selected' : ''}>${esc(label)}</option>`;
      }).join('');

      const syncBadge = syncInfo.found
        ? `<span class="fk-emu-sync-pill is-synced"><i aria-hidden="true"></i>${profPrefix}${t('Sincronizado')} · ${esc(syncInfo.fileName)}</span>`
        : syncInfo.supported
          ? `<span class="fk-emu-sync-pill"><i aria-hidden="true"></i>${profPrefix}${t('Somente no Guia')} · ${t('arquivo do emulador não encontrado')}</span>`
          : `<span class="fk-emu-sync-pill"><i aria-hidden="true"></i>${profPrefix}${t('Somente no Guia')} · ${t('atalho enviado à janela')}</span>`;

      const cardsHtml = (state.actions || []).map(a => {
        const meta = ACTION_META[a.id] || { title: () => a.label, ico: '' };
        const keyVal = eff[a.id] || '';
        const padVal = padMap[a.id] || '';
        const isCapPad = capture && capture.kind === 'pad' && capture.actionId === a.id;
        const isCapKey = capture && capture.kind === 'key' && capture.actionId === a.id;
        return `<div class="fk-emu-row${(isCapPad || isCapKey) ? ' is-capturing' : ''}${!keyVal && !padVal && !isCapPad && !isCapKey ? ' is-empty' : ''}">
          <div class="fk-emu-card-inner">
            <div class="fk-emu-card-top">
              <span class="fk-emu-ico">${meta.ico}</span>
              <span class="fk-emu-label">${esc(meta.title())}</span>
              <button type="button" class="fk-emu-key-chip${isCapKey ? ' is-cap' : ''}" data-cap-key="${esc(a.id)}" title="${t('Tecla do emulador (clique para trocar)')}">
                ${isCapKey ? t('Tecla…') : esc(keyVal ? formatCombo(keyVal) : t('Sem tecla'))}
              </button>
            </div>
            <div class="fk-emu-card-bottom">
              <button type="button" class="fk-emu-pad-hit" data-cap-pad="${esc(a.id)}">
                ${isCapPad
                  ? `<span class="fk-emu-listening">${t('Segure no controle… (ex.: LT + Y)')}</span>`
                  : `<span class="fk-emu-keys">${renderPadPills(padVal)}</span>`}
              </button>
              ${padVal && !isCapPad ? `<button type="button" class="fk-emu-clear-inline" data-clear-pad="${esc(a.id)}" title="${t('Remover atalho do controle')}" aria-label="${esc(t('Remover controle de {acao}', { acao: meta.title() }))}">×</button>` : ''}
            </div>
          </div>
        </div>`;
      }).join('');

      const footHint = statusMsg
        ? `<span class="fk-emu-status is-${statusTone}">${esc(statusMsg)}</span>`
        : `<span class="fk-emu-status is-muted">${t('Clique no controle para gravar combo (ex.: LT + Y) ou na tecla do emulador')}</span>`;

      host.innerHTML = `
        <header class="fk-emu-top">
          <div class="fk-emu-top-left">
            <div class="fk-emu-emblem">${renderEmuIcon(curEmu.id, curEmu.name)}</div>
            <div class="fk-emu-top-copy">
              <span class="fk-mc-eyebrow">ATALHOS DO EMULADOR</span>
              <div class="fk-emu-title-line">
                <h2>${esc(curEmu.name)}</h2>
                ${curEmu.tag ? `<span class="fk-emu-plat-chip">${esc(curEmu.tag)}</span>` : ''}
              </div>
              ${syncBadge}
            </div>
          </div>
          <div class="fk-emu-picker" aria-label="${t('Escolher emulador')}">
            <button type="button" class="fk-emu-step" data-emu-prev aria-label="${t('Emulador anterior')}">‹</button>
            <select class="fk-emu-select" data-emu-select aria-label="${t('Emulador')}">${selectOpts}</select>
            <button type="button" class="fk-emu-step" data-emu-next aria-label="${t('Próximo emulador')}">›</button>
          </div>
        </header>
        <div class="fk-emu-grid">${cardsHtml}</div>
        <footer class="fk-emu-foot">
          ${footHint}
          <div class="fk-emu-foot-acts">
            <button type="button" class="fk-btn" data-emu-reset ${hasCustom ? '' : 'disabled'}>${t('Restaurar padrões')}</button>
            <button type="button" class="fk-btn primary" data-emu-close>${t('Fechar')}</button>
          </div>
        </footer>`;

      const prevBtn = host.querySelector('[data-emu-prev]');
      const nextBtn = host.querySelector('[data-emu-next]');
      const sel = host.querySelector('[data-emu-select]');
      if (prevBtn) prevBtn.addEventListener('click', () => stepEmulator(-1));
      if (nextBtn) nextBtn.addEventListener('click', () => stepEmulator(1));
      if (sel) sel.addEventListener('change', () => {
        activeEmu = sel.value;
        capture = null;
        stopPadPoll();
        statusMsg = '';
        paint();
      });

      host.querySelectorAll('[data-cap-pad]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-cap-pad');
          if (capture && capture.kind === 'pad' && capture.actionId === id) {
            capture = null;
            stopPadPoll();
            statusMsg = '';
          } else {
            capture = { kind: 'pad', actionId: id };
            statusMsg = t('Segure os botões no controle (ex.: LT + Y) e solte…');
            statusTone = 'muted';
            startPadPoll(id);
          }
          paint();
        });
      });

      host.querySelectorAll('[data-cap-key]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const id = btn.getAttribute('data-cap-key');
          stopPadPoll();
          if (capture && capture.kind === 'key' && capture.actionId === id) {
            capture = null;
            statusMsg = '';
          } else {
            capture = { kind: 'key', actionId: id };
            statusMsg = t('Pressione a tecla do teclado usada pelo emulador (Esc cancela)…');
            statusTone = 'muted';
          }
          paint();
        });
      });

      host.querySelectorAll('[data-clear-pad]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          savePadSingle(btn.getAttribute('data-clear-pad'), '');
        });
      });

      const resetBtn = host.querySelector('[data-emu-reset]');
      if (resetBtn) resetBtn.addEventListener('click', resetCurrent);
      const closeBtn = host.querySelector('[data-emu-close]');
      if (closeBtn) closeBtn.addEventListener('click', () => back._fkClose());
    }

    paint();
    return back;
  }

  root.FORK_EMU_HOTKEYS = { openModal, eventToCombo, formatCombo, formatPadCombo, renderEmblem };
})(window);
