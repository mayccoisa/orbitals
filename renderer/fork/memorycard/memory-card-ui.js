'use strict';
// [FORK] Memory Card (PS2-inspired Save Vault) — integrated inside Configurações (window.BS_SETPAGES.memcard)
// and also callable via window.FORK_MEMORY_CARD. Provides a nostalgic 3D Save Block visual browser
// ("Jogos no Memory Card") alongside a dedicated management tab ("Configurações").

(() => {
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const esc = window.FORK_ESC;
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

  const SYS_BADGE = {
    ps2: { label: 'PS2', color: '#3b82f6' },
    psx: { label: 'PS1', color: '#94a3b8' },
    ps3: { label: 'PS3', color: '#6366f1' },
    ps4: { label: 'PS4', color: '#2563eb' },
    ps5: { label: 'PS5', color: '#60a5fa' },
    psp: { label: 'PSP', color: '#38bdf8' },
    gc: { label: 'GAMECUBE', color: '#8b5cf6' },
    wii: { label: 'WII', color: '#06b6d4' },
    wiiu: { label: 'WII U', color: '#0284c7' },
    sw: { label: 'SWITCH', color: '#ef4444' },
    sw2: { label: 'SWITCH 2', color: '#f97316' },
    x360: { label: 'X360', color: '#22c55e' },
    xbox: { label: 'XBOX', color: '#16a34a' },
    n3ds: { label: '3DS', color: '#ec4899' },
    steam: { label: 'STEAM', color: '#38bdf8' },
    epic: { label: 'EPIC', color: '#e2e8f0' },
    gog: { label: 'GOG', color: '#c084fc' },
    ubisoft: { label: 'UBISOFT', color: '#60a5fa' },
    ea: { label: 'EA APP', color: '#fb7185' },
    xboxpc: { label: 'XBOX PC', color: '#4ade80' },
    local: { label: 'LOCAL', color: '#14b8a6' },
    custom: { label: 'CUSTOM', color: '#f59e0b' },
    pc: { label: 'PC', color: '#2dd4bf' }
  };

  let state = {
    tab: 'cards', // 'cards' | 'config'
    filterKind: 'all', // 'all' | 'steam' | 'nonsteam' | 'emulator'
    search: '',
    selectedId: '',
    entries: [],
    external: [],
    vaultRoot: '',
    loaded: false,
    loading: false,
    busyId: '',
    statusMsg: '',
    statusTone: 'info', // 'info' | 'ok' | 'err'
    confirmDelZip: '',
    focusKey: ''
  };

  let hostEl = null;
  let lastSettingsCtx = null;
  let pageFocused = false;

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n <= 0) return '0 KB';
    if (n < 1024) return '1 KB';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fmtDt(ms) {
    if (!ms) return '—';
    try {
      return new Date(ms).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch (e) {
      console.warn('[fork:memcard] date format failed:', e);
      return '—';
    }
  }

  function memcardCartridgeSvg() {
    return `<svg class="mc-cart-svg" viewBox="0 0 68 76" fill="none" aria-hidden="true">
      <path d="M10 6h38l10 10v52a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#0d1426" stroke="#3b82f6" stroke-width="2.2"/>
      <path d="M14 14h32v22a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V14z" fill="url(#mcGradLabel)" stroke="rgba(96,165,250,0.45)" stroke-width="1.2"/>
      <path d="M30 9l4-3.5L38 9h-8z" fill="#38bdf8"/>
      <text x="30" y="25" text-anchor="middle" fill="#e0f2fe" font-size="6.5" font-weight="900" letter-spacing="0.9" font-family="system-ui,sans-serif">MEMORY</text>
      <text x="30" y="33" text-anchor="middle" fill="#67e8f9" font-size="6" font-weight="800" letter-spacing="1.1" font-family="system-ui,sans-serif">CARD</text>
      <rect x="15" y="46" width="38" height="4" rx="2" fill="rgba(59,130,246,0.28)"/>
      <rect x="15" y="53" width="26" height="4" rx="2" fill="rgba(45,212,191,0.32)"/>
      <circle cx="51" cy="55" r="3" fill="#2dd4bf"/>
      <path d="M16 66v6M23 66v6M30 66v6M37 66v6M44 66v6M51 66v6" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>
      <defs>
        <linearGradient id="mcGradLabel" x1="14" y1="14" x2="46" y2="39" gradientUnits="userSpaceOnUse">
          <stop stop-color="#1d4ed8"/>
          <stop offset="1" stop-color="#0f172a"/>
        </linearGradient>
      </defs>
    </svg>`;
  }

  function blockJewelFallbackSvg(systemId) {
    const badge = SYS_BADGE[systemId] || SYS_BADGE.pc;
    const c = badge.color;
    if (systemId === 'ps2') {
      return `<svg viewBox="0 0 80 80" fill="none">
        <rect x="16" y="46" width="14" height="22" rx="2" fill="#1d4ed8" stroke="#60a5fa" stroke-width="1.5"/>
        <rect x="33" y="26" width="14" height="42" rx="2" fill="#2563eb" stroke="#93c5fd" stroke-width="1.5"/>
        <rect x="50" y="36" width="14" height="32" rx="2" fill="#0ea5e9" stroke="#bae6fd" stroke-width="1.5"/>
        <circle cx="40" cy="17" r="4" fill="#38bdf8"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 80 80" fill="none">
      <path d="M40 12L66 27v26L40 68 14 53V27L40 12z" fill="rgba(15,23,42,0.85)" stroke="${c}" stroke-width="2.4"/>
      <path d="M40 12v28m0 0L66 27M40 40L14 27m26 13v28" stroke="${c}" stroke-opacity="0.55" stroke-width="1.6"/>
      <circle cx="40" cy="40" r="6" fill="${c}"/>
    </svg>`;
  }

  function collectLibraryGames() {
    const b = bridge();
    const shelves = (b && b.getShelves ? b.getShelves() : []) || [];
    const list = [];
    const byId = new Map();
    const byTitle = new Map();
    for (const sh of shelves) {
      if (!sh || sh.id === 'home' || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || g.kind === 'random') continue;
        const cover = (b && b.getCoverUrl ? b.getCoverUrl(g) : '')
          || (g.art && (g.art.front || g.art.hero || g.art.icon))
          || '';
        const item = { g, sh, cover, sysShort: (SYS_BADGE[sh.id] && SYS_BADGE[sh.id].label) || String(sh.name || sh.id).toUpperCase() };
        list.push(item);
        byId.set(g.id, item);
        if (g.title) byTitle.set(String(g.title).trim().toLowerCase(), item);
      }
    }
    list.sort((a, z) => String(a.g.title || '').localeCompare(String(z.g.title || ''), undefined, { sensitivity: 'base' }));
    return { list, byId, byTitle };
  }

  function resolveCoverForEntry(entry, lib) {
    if (!entry) return '';
    if (entry.cover) return entry.cover;
    if (!lib) return '';
    const hitId = lib.byId.get(entry.id);
    if (hitId && hitId.cover) return hitId.cover;
    const clean = String(entry.title || '').trim().toLowerCase();
    const hitTitle = lib.byTitle.get(clean);
    return (hitTitle && hitTitle.cover) || '';
  }

  function classifyCardKind(c) {
    if (c.storeKind === 'steam' || c.systemId === 'steam' || /^pc:steam_/i.test(c.id)) return 'steam';
    if (c.storeKind === 'emulator' || String(c.id || '').startsWith('emu:') || ['ps2', 'psx', 'ps3', 'ps4', 'ps5', 'psp', 'gc', 'wii', 'wiiu', 'sw', 'sw2', 'x360', 'xbox', 'n3ds'].includes(c.systemId)) return 'emulator';
    return 'nonsteam';
  }

  function allVisualCards() {
    const ownAndDet = state.entries.map(e => {
      const snapBytes = (e.snapshots || []).reduce((acc, s) => acc + (Number(s.sizeBytes) || 0), 0);
      return {
        ...e,
        external: false,
        cardKind: classifyCardKind(e),
        totalBytes: snapBytes || Number(e.liveBytes) || 0,
        snapBytes,
        lastAt: (e.snapshots && e.snapshots[0] && e.snapshots[0].createdAt) || Number(e.lastAtHint) || 0
      };
    });
    ownAndDet.sort((a, b) => {
      const aHas = (a.snapshots && a.snapshots.length > 0) ? 2 : (!a.autoDetected ? 1 : 0);
      const bHas = (b.snapshots && b.snapshots.length > 0) ? 2 : (!b.autoDetected ? 1 : 0);
      if (bHas !== aHas) return bHas - aHas;
      if (b.lastAt !== a.lastAt) return b.lastAt - a.lastAt;
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
    const ext = state.external.map(e => ({
      ...e,
      external: true,
      cardKind: 'nonsteam',
      totalBytes: (e.snapshots || []).reduce((acc, s) => acc + (Number(s.sizeBytes) || 0), 0),
      lastAt: (e.snapshots && e.snapshots[0] && e.snapshots[0].createdAt) || 0
    }));
    return [...ownAndDet, ...ext];
  }

  function filteredVisualCards(allCards) {
    let out = allCards;
    if (state.filterKind !== 'all') {
      out = out.filter(c => c.cardKind === state.filterKind);
    }
    const q = state.search.trim().toLowerCase();
    if (q) {
      out = out.filter(c => String(c.title || '').toLowerCase().includes(q));
    }
    return out;
  }

  async function refresh(forceToast = false) {
    const api = forkApi();
    if (!api || !api.saveVaultList || state.loading) return;
    state.loading = true;
    paint();
    try {
      const res = await api.saveVaultList({ force: !!forceToast });
      state.entries = (res && Array.isArray(res.entries)) ? res.entries : [];
      state.external = (res && Array.isArray(res.external)) ? res.external : [];
      state.vaultRoot = (res && res.vaultRoot) || '';
      state.loaded = true;
      const cards = allVisualCards();
      if (!state.selectedId || !cards.some(c => c.id === state.selectedId)) {
        state.selectedId = cards[0] ? cards[0].id : '';
      }
      if (forceToast) setStatus(t('Memory Card sincronizado com sucesso.'), 'ok');
    } catch (e) {
      console.warn('[fork:memcard] list failed:', e);
      setStatus(t('Não foi possível ler o Memory Card: {e}', { e: e.message || e }), 'err');
    } finally {
      state.loading = false;
      paint();
    }
  }

  function setStatus(msg, tone = 'info') {
    state.statusMsg = String(msg || '');
    state.statusTone = tone;
    if (lastSettingsCtx && lastSettingsCtx.toast && msg) {
      lastSettingsCtx.toast(msg);
    }
  }

  function openLinkSaveModal(onDone) {
    if (!window.FORK_MODAL) return;
    const lib = collectLibraryGames();
    const html = `
      <div class="fk-modal narrow">
        <div class="fk-modal-head">
          <div>
            <div class="fk-upd-kicker">${t('MEMORY CARD · NOVO BLOCO')}</div>
            <h2>${t('Vincular Jogo ou Pasta de Save')}</h2>
          </div>
          <button type="button" class="fk-btn" data-mc-add="close">${t('Fechar (Esc / B)')}</button>
        </div>
        <div class="fk-modal-body">
          <div class="fk-info-banner">
            ${t('Escolha um jogo da sua biblioteca (ou digite um nome) e aponte a pasta onde ele guarda os saves. O Memory Card cria snapshots compactados em <code>.zip</code> e faz backup de segurança antes de qualquer restauração.')}
          </div>
          <div class="fk-field">
            <label>${t('Escolher jogo da sua biblioteca')}</label>
            <select id="mcPickLibGame">
              <option value="">${t('— Jogo ou perfil personalizado —')}</option>
              ${lib.list.slice(0, 400).map(x => `<option value="${esc(x.g.id)}" data-sys="${esc(x.sh.id)}" data-title="${esc(x.g.title)}">${esc(x.g.title)} (${esc(x.sysShort)})</option>`).join('')}
            </select>
          </div>
          <div class="fk-field">
            <label>${t('Nome exibido no Memory Card')}</label>
            <input id="mcCustomTitle" type="text" placeholder="${t('Ex.: Elden Ring, Shadow of the Colossus, PCSX2 Slot 2…')}">
          </div>
          <label class="mc-chk-row">
            <input id="mcAutoChk" type="checkbox" checked>
            <span>${t('Gravar backup automaticamente no Memory Card sempre que eu fechar este jogo')}</span>
          </label>
          <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:4px">
            <button type="button" class="fk-btn" data-mc-add="close">${t('Cancelar')}</button>
            <button type="button" class="fk-btn primary" data-mc-add="pick">${t('Escolher pasta de saves…')}</button>
          </div>
        </div>
      </div>
    `;
    const back = window.FORK_MODAL.open({
      html,
      ariaLabel: t('Vincular Jogo ao Memory Card')
    });
    const sel = back.querySelector('#mcPickLibGame');
    const inp = back.querySelector('#mcCustomTitle');
    sel.addEventListener('change', () => {
      const opt = sel.options[sel.selectedIndex];
      if (opt && opt.dataset.title) inp.value = opt.dataset.title;
    });
    back.querySelectorAll('[data-mc-add="close"]').forEach(b => b.addEventListener('click', () => window.FORK_MODAL.close(back)));
    back.querySelector('[data-mc-add="pick"]').addEventListener('click', async () => {
      const api = forkApi();
      if (!api || !api.saveVaultPickAndRegister) return;
      const opt = sel.options[sel.selectedIndex];
      const title = inp.value.trim() || (opt && opt.dataset.title) || 'Bloco Personalizado';
      const id = (opt && opt.value) || `custom-save:${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'}`;
      const systemId = (opt && opt.dataset.sys) || 'pc';
      const autoBackup = !!back.querySelector('#mcAutoChk').checked;
      window.FORK_MODAL.close(back);
      try {
        const res = await api.saveVaultPickAndRegister({ id, systemId, title, autoBackup });
        if (res && res.ok && res.list) {
          state.entries = res.list.entries || [];
          state.external = res.list.external || [];
          state.vaultRoot = res.list.vaultRoot || state.vaultRoot;
          state.selectedId = id;
          state.tab = 'cards';
          setStatus(t('"{title}" adicionado ao Memory Card! Clique em "Gravar Bloco Agora" para criar o primeiro save.', { title }), 'ok');
          paint();
          if (onDone) onDone();
        }
      } catch (e) {
        console.warn('[fork:memcard] pickAndRegister failed:', e);
        setStatus(t('Erro ao vincular pasta: {e}', { e: e.message || e }), 'err');
        paint();
      }
    });
  }

  async function doBackupNow(entry) {
    const api = forkApi();
    if (!api || !entry || entry.external || state.busyId) return;
    state.busyId = entry.id;
    setStatus(t('Gravando bloco de "{title}" no Memory Card… Não desligue o console!', { title: entry.title }), 'info');
    paint();
    try {
      const res = await api.saveVaultBackup({
        id: entry.id,
        systemId: entry.systemId,
        title: entry.title,
        savePath: entry.savePath,
        note: 'Gravação manual'
      });
      if (res && res.list) {
        state.entries = res.list.entries || [];
        state.external = res.list.external || [];
      }
      state.selectedId = entry.id;
      setStatus(t('Bloco gravado com sucesso para "{title}"!', { title: entry.title }), 'ok');
      if (lastSettingsCtx && lastSettingsCtx.play) lastSettingsCtx.play('open');
    } catch (e) {
      console.warn('[fork:memcard] backup failed:', e);
      setStatus(t('Falha ao gravar bloco: {e}', { e: e.message || e }), 'err');
    } finally {
      state.busyId = '';
      paint();
    }
  }

  async function doToggleAuto(entry) {
    const api = forkApi();
    if (!api || !entry || entry.external) return;
    const next = !entry.autoBackup;
    try {
      const res = await api.saveVaultToggleAuto(entry.id, next);
      if (res && res.list) {
        state.entries = res.list.entries || [];
        state.external = res.list.external || [];
      }
      setStatus((next ? t('Auto-backup ativado para "{title}".', { title: entry.title }) : t('Auto-backup desativado para "{title}".', { title: entry.title })), 'ok');
      if (lastSettingsCtx && lastSettingsCtx.play) lastSettingsCtx.play('tick', next ? 1 : -1);
    } catch (e) {
      console.warn('[fork:memcard] toggleAuto failed:', e);
      setStatus(t('Erro ao alterar auto-backup: {e}', { e: e.message || e }), 'err');
    }
    paint();
  }

  async function doRestoreSlot(entryId, zipPath, fileLabel) {
    const api = forkApi();
    if (!api || state.busyId) return;
    state.busyId = entryId;
    setStatus(t('Criando backup de segurança e restaurando bloco {f}…', { f: fileLabel }), 'info');
    paint();
    try {
      const res = await api.saveVaultRestore({ id: entryId, zipPath });
      if (res && res.list) {
        state.entries = res.list.entries || [];
        state.external = res.list.external || [];
      }
      setStatus(t('Save restaurado ({f})! O save anterior foi salvo em segurança.', { f: res.restored || fileLabel }), 'ok');
      if (lastSettingsCtx && lastSettingsCtx.play) lastSettingsCtx.play('open');
    } catch (e) {
      console.warn('[fork:memcard] restore failed:', e);
      setStatus(t('Erro ao restaurar bloco: {e}', { e: e.message || e }), 'err');
    } finally {
      state.busyId = '';
      paint();
    }
  }

  async function doDeleteSlot(zipPath) {
    const api = forkApi();
    if (!api) return;
    if (state.confirmDelZip !== zipPath) {
      state.confirmDelZip = zipPath;
      setStatus(t('Pressione Excluir novamente para apagar este bloco do Memory Card.'), 'info');
      paint();
      return;
    }
    state.confirmDelZip = '';
    try {
      const res = await api.saveVaultDelete({ zipPath });
      if (res && res.list) {
        state.entries = res.list.entries || [];
        state.external = res.list.external || [];
      }
      setStatus(t('Bloco removido do Memory Card.'), 'ok');
    } catch (e) {
      console.warn('[fork:memcard] delete failed:', e);
      setStatus(t('Erro ao excluir bloco: {e}', { e: e.message || e }), 'err');
    }
    paint();
  }

  function doOpenPath(target) {
    const api = forkApi();
    if (!api || !target) return;
    api.saveVaultOpenPath(target).catch(e => {
      console.warn('[fork:memcard] openPath failed:', e);
      setStatus(t('Não foi possível abrir a pasta: {e}', { e: e.message || e }), 'err');
      paint();
    });
  }

  function renderCardsTab(allCards, lib) {
    if (!allCards.length) {
      return `
        <div class="mc-empty">
          ${memcardCartridgeSvg()}
          <h3>${t('Seu Memory Card está vazio')}</h3>
          <p>${t('Vincule a pasta de saves de qualquer jogo de PC ou emulador para visualizar seus blocos salvos no estilo clássico do PlayStation 2 e restaurar versões com 1 clique.')}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:8px">
            <button type="button" class="fk-btn primary mc-focusable" data-fkey="empty-add" data-mc-act="add">${t('+ Vincular Primeiro Jogo')}</button>
            <button type="button" class="fk-btn mc-focusable" data-fkey="empty-cfg" data-mc-tab="config">${t('Ir para Configurações')}</button>
          </div>
        </div>
      `;
    }

    const counts = {
      all: allCards.length,
      steam: allCards.filter(c => c.cardKind === 'steam').length,
      nonsteam: allCards.filter(c => c.cardKind === 'nonsteam').length,
      emulator: allCards.filter(c => c.cardKind === 'emulator').length
    };
    const cards = filteredVisualCards(allCards);
    const sel = cards.find(c => c.id === state.selectedId) || cards[0] || allCards[0];
    const selBadge = SYS_BADGE[sel.systemId] || SYS_BADGE.pc;
    const selCover = resolveCoverForEntry(sel, lib);
    const selSnaps = sel.snapshots || [];

    return `
      <div class="mc-browser">
        <div class="mc-blocks-pane">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${[
                ['all', t('Todos ({n})', { n: counts.all })],
                ['steam', `Steam (${counts.steam})`],
                ['nonsteam', t('Não-Steam & Locais ({n})', { n: counts.nonsteam })],
                ['emulator', t('Consoles ({n})', { n: counts.emulator })]
              ].map(([k, lbl]) => `
                <button type="button" class="fk-sort-pill mc-focusable ${state.filterKind === k ? 'active' : ''}" data-fkey="filt:${k}" data-mc-filt="${k}">${lbl}</button>
              `).join('')}
            </div>
            <input id="mcSearchInput" class="fk-search" type="search" placeholder="${t('Filtrar jogo no cartão…')}" value="${esc(state.search)}" style="width:190px;padding:6px 11px;font-size:12.5px">
          </div>

          <div class="mc-pane-kicker">${t('BLOCOS DE JOGOS ({n}) · STEAM, NÃO-STEAM & CONSOLES', { n: cards.length })}</div>
          <div class="mc-blocks-grid" id="mcBlocksGrid">
            ${cards.length ? cards.map(c => {
              const isSel = c.id === sel.id;
              const badge = SYS_BADGE[c.systemId] || SYS_BADGE.pc;
              const cov = resolveCoverForEntry(c, lib);
              const snapCount = (c.snapshots && c.snapshots.length) || 0;
              const sizeText = snapCount > 0
                ? `${fmtBytes(c.totalBytes)}`
                : (c.liveBytes > 0 ? t('{b} no PC', { b: fmtBytes(c.liveBytes) }) : t('Pronto p/ gravar'));
              return `
                <button type="button"
                  class="mc-block mc-focusable ${isSel ? 'selected' : ''} ${snapCount === 0 && !c.liveBytes ? 'unsaved' : ''}"
                  data-fkey="card:${esc(c.id)}"
                  data-mc-card="${esc(c.id)}"
                  style="--mc-accent:${esc(badge.color)}">
                  <div class="mc-block-top">
                    <span class="mc-plat-chip" style="border-color:${esc(badge.color)}66;color:${esc(badge.color)}">${esc(c.external ? 'RECOMP' : badge.label)}</span>
                    ${c.autoBackup ? '<span class="mc-auto-chip">AUTO</span>' : (snapCount > 0 ? `<span class="mc-cnt-chip">${t({ one: '{n} bloco', other: '{n} blocos' }, { n: snapCount })}</span>` : `<span class="mc-cnt-chip dim">${esc(c.sourceTag || t('Ativo'))}</span>`)}
                  </div>
                  <div class="mc-pedestal">
                    <div class="mc-jewel">
                      ${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : blockJewelFallbackSvg(c.systemId)}
                    </div>
                    <div class="mc-pedestal-ring"></div>
                  </div>
                  <div class="mc-block-title" title="${esc(c.title)}">${esc(c.title)}</div>
                  <div class="mc-block-size">${esc(sizeText)}</div>
                </button>
              `;
            }).join('') : `<div style="grid-column:1/-1;padding:30px;text-align:center;color:#94a3b8">${t('Nenhum jogo encontrado para este filtro.')}</div>`}
          </div>
        </div>

        <aside class="mc-inspector" id="mcInspector">
          <div class="mc-insp-hero">
            <div class="mc-insp-jewel" style="--mc-accent:${esc(selBadge.color)}">
              ${selCover ? `<img src="${esc(selCover)}" alt="" decoding="async">` : blockJewelFallbackSvg(sel.systemId)}
            </div>
            <div class="mc-insp-meta">
              <div class="mc-insp-badges">
                <span class="mc-plat-chip" style="border-color:${esc(selBadge.color)}88;color:${esc(selBadge.color)}">${esc(sel.external ? 'RECOMP LAUNCHER' : selBadge.label)}</span>
                ${sel.sourceTag ? `<span class="mc-cnt-chip">${esc(sel.sourceTag)}</span>` : (sel.autoDetected ? '<span class="mc-cnt-chip">' + t('Auto-detectado') + '</span>' : '')}
                ${sel.autoBackup ? '<span class="mc-auto-chip">' + t('Auto-Backup ON') + '</span>' : ''}
              </div>
              <h3 class="mc-insp-title">${esc(sel.title)}</h3>
              <div class="mc-insp-stats">
                <span>${t({ one: '<b>{n}</b> gravação', other: '<b>{n}</b> gravações' }, { n: selSnaps.length })}</span>
                <span>·</span>
                <span><b>${esc(fmtBytes(sel.totalBytes))}</b></span>
              </div>
              ${sel.lastAt ? `<div class="mc-insp-last">${t('Última atividade: {d}', { d: esc(fmtDt(sel.lastAt)) })}</div>` : ''}
            </div>
          </div>

          ${!sel.external ? `
            <div class="mc-insp-actions">
              ${sel.savePath ? `
                <button type="button" class="fk-btn primary mc-focusable" id="mcBtnBackupNow" data-fkey="insp:backup" data-mc-backup="${esc(sel.id)}" ${state.busyId ? 'disabled' : ''}>
                  ${state.busyId === sel.id ? t('Gravando bloco…') : t('💾 Gravar Bloco Agora')}
                </button>
                <button type="button" class="fk-btn mc-focusable" data-fkey="insp:auto" data-mc-auto="${esc(sel.id)}">
                  ${sel.autoBackup ? t('Auto-Backup: ON') : t('Auto-Backup: OFF')}
                </button>
              ` : ''}
              ${(sel.savePath || sel.ludusaviDir) ? `<button type="button" class="fk-btn mc-focusable" data-fkey="insp:open" data-mc-open="${esc(sel.savePath || sel.ludusaviDir)}">${t('📂 Pasta')}</button>` : ''}
            </div>
          ` : `
            <div class="mc-insp-actions">
              <button type="button" class="fk-btn mc-focusable" data-fkey="insp:open-ext" data-mc-open="${esc(sel.backupDir)}">${t('📂 Abrir pasta de backups externos')}</button>
            </div>
          `}

          <div class="mc-slots-head">
            <span>${t('SLOTS GRAVADOS ({n})', { n: selSnaps.length })}</span>
            ${!sel.external ? '<small>' + t('Restaurar cria cópia de segurança antes') + '</small>' : '<small>' + t('Somente leitura') + '</small>'}
          </div>

          <div class="mc-slots-list">
            ${selSnaps.length ? selSnaps.map((sn, i) => `
              <div class="mc-slot-row">
                <div class="mc-slot-num">#${selSnaps.length - i}</div>
                <div class="mc-slot-info">
                  <div class="mc-slot-date">${esc(fmtDt(sn.createdAt))}</div>
                  <div class="mc-slot-sub">${esc(fmtBytes(sn.sizeBytes))}${sn.note ? ' · ' + esc(sn.note) : ''}</div>
                </div>
                ${!sel.external ? `
                  <div class="mc-slot-btns">
                    <button type="button" class="fk-btn small primary mc-focusable" data-fkey="slot-res:${i}" data-mc-restore="${esc(sel.id)}" data-mc-zip="${esc(sn.path)}" data-mc-file="${esc(sn.file)}" ${state.busyId ? 'disabled' : ''}>${t('Restaurar')}</button>
                    ${!sn.readonlySlot ? `
                      <button type="button" class="fk-btn small mc-focusable ${state.confirmDelZip === sn.path ? 'mc-danger-confirm' : ''}" data-fkey="slot-del:${i}" data-mc-del="${esc(sn.path)}">${state.confirmDelZip === sn.path ? t('Confirmar?') : t('Excluir')}</button>
                    ` : ''}
                  </div>
                ` : ''}
              </div>
            `).join('') : `
              <div class="mc-slots-empty">
                ${t('Save ativo detectado no PC para <b>{title}</b>{size}.', { title: esc(sel.title), size: sel.liveBytes ? ` (${esc(fmtBytes(sel.liveBytes))})` : '' })}<br>
                ${t('Use <b>Gravar Bloco Agora</b> acima para salvar um ponto de restauração no Memory Card.')}
              </div>
            `}
          </div>
        </aside>
      </div>
    `;
  }

  function renderConfigTab() {
    return `
      <div class="mc-cfg-wrap">
        <div class="mc-cfg-toolbar">
          <div class="mc-cfg-toolbar-left">
            <button type="button" class="fk-btn primary mc-focusable" data-fkey="cfg:add" data-mc-act="add">${t('+ Vincular Novo Jogo / Pasta de Save')}</button>
            ${state.vaultRoot ? `<button type="button" class="fk-btn mc-focusable" data-fkey="cfg:vault" data-mc-open="${esc(state.vaultRoot)}">${t('📂 Abrir Cofre Central (Explorer)')}</button>` : ''}
          </div>
          <button type="button" class="fk-btn mc-focusable" data-fkey="cfg:refresh" data-mc-act="refresh">${t('🔄 Re-escanear Emuladores')}</button>
        </div>

        <div class="mc-info-note">
          ${t('<b>Como funciona o Memory Card:</b> O Orbitals Game detecta automaticamente os Memory Cards dos seus emuladores (PCSX2, DuckStation, Dolphin, PPSSPP, Eden/Switch, RPCS3, shadPS4, Xenia, Citra) e permite vincular a pasta de saves de qualquer jogo de PC/Local. Quando o <b>Auto-Backup</b> está ligado, um novo bloco <code>.zip</code> é gravado automaticamente toda vez que você fecha o jogo.')}
        </div>

        <div class="mc-cfg-list">
          ${state.entries.length ? state.entries.map((e, idx) => {
            const badge = SYS_BADGE[e.systemId] || SYS_BADGE.pc;
            const snaps = (e.snapshots && e.snapshots.length) || 0;
            return `
              <div class="mc-cfg-card">
                <div class="mc-cfg-main">
                  <div class="mc-cfg-title-row">
                    <span class="mc-plat-chip" style="border-color:${esc(badge.color)}66;color:${esc(badge.color)}">${esc(badge.label)}</span>
                    <b>${esc(e.title)}</b>
                    ${e.autoDetected ? '<span class="mc-cnt-chip">' + t('Auto-detectado') + '</span>' : '<span class="mc-cnt-chip">' + t('Vinculado') + '</span>'}
                    <span class="mc-path-state ${e.exists !== false ? 'ok' : 'miss'}">${e.exists !== false ? t('✓ Pasta ativa') : t('⚠ Pasta não encontrada')}</span>
                  </div>
                  <div class="mc-cfg-path">${esc(e.savePath || t('Sem pasta definida'))}</div>
                  <div class="mc-cfg-sub">${t({ one: '{n} bloco salvo no Memory Card', other: '{n} blocos salvos no Memory Card' }, { n: snaps })}</div>
                </div>
                <div class="mc-cfg-btns">
                  <button type="button" class="fk-btn small mc-focusable ${e.autoBackup ? 'mc-auto-on' : ''}" data-fkey="cfg-auto:${idx}" data-mc-auto="${esc(e.id)}">
                    ${e.autoBackup ? t('Auto-Backup: LIGADO') : t('Auto-Backup: DESLIGADO')}
                  </button>
                  <button type="button" class="fk-btn small primary mc-focusable" data-fkey="cfg-bk:${idx}" data-mc-backup="${esc(e.id)}" ${state.busyId ? 'disabled' : ''}>
                    ${t('Gravar Agora')}
                  </button>
                  ${e.savePath ? `<button type="button" class="fk-btn small mc-focusable" data-fkey="cfg-open:${idx}" data-mc-open="${esc(e.savePath)}">${t('Abrir Pasta')}</button>` : ''}
                  <button type="button" class="fk-btn small mc-focusable" data-fkey="cfg-view:${idx}" data-mc-jump="${esc(e.id)}">${t('Ver no Cartão')}</button>
                </div>
              </div>
            `;
          }).join('') : `<div class="mc-slots-empty">${t('Nenhuma pasta de save vinculada ou detectada ainda. Clique em <b>+ Vincular Novo Jogo / Pasta de Save</b> acima.')}</div>`}
        </div>
      </div>
    `;
  }

  function buildMarkup() {
    const cards = allVisualCards();
    const lib = collectLibraryGames();
    const totalBlocks = cards.filter(c => (c.snapshots && c.snapshots.length > 0) || !c.autoDetected).length;
    const totalSnaps = cards.reduce((acc, c) => acc + ((c.snapshots && c.snapshots.length) || 0), 0);
    const totalBytes = cards.reduce((acc, c) => acc + (Number(c.totalBytes) || 0), 0);
    // Nostalgic visual capacity gauge (scales smoothly up to 64 MB / dynamic ceiling)
    const gaugePct = totalBytes <= 0 ? 4 : Math.min(100, Math.max(8, Math.round((Math.log10(totalBytes / 1024 + 1) / Math.log10(65536)) * 100)));

    return `
      <div class="mc-shell ${pageFocused ? 'mc-focused' : ''}">
        <header class="mc-header">
          <div class="mc-brand">
            ${memcardCartridgeSvg()}
            <div>
              <div class="mc-kicker">MEMORY CARD · MAGICGATE SLOT 1</div>
              <div class="mc-capacity-line">
                <span>${t({ one: '<b>{n}</b> jogo listado', other: '<b>{n}</b> jogos listados' }, { n: cards.length })}</span>
                <span>·</span>
                <span>${t({ one: '<b>{n}</b> bloco gravado', other: '<b>{n}</b> blocos gravados' }, { n: totalSnaps })}</span>
                <span>·</span>
                <span>${t('<b>{b}</b> ocupados', { b: esc(fmtBytes(totalBytes)) })}</span>
                ${totalBlocks ? `<span class="mc-active-pill">${t('{n} ativos', { n: totalBlocks })}</span>` : ''}
              </div>
              <div class="mc-gauge" aria-hidden="true"><i style="width:${gaugePct}%"></i></div>
            </div>
          </div>

          <div class="mc-tabs" role="tablist" aria-label="${t('Visualização do Memory Card')}">
            <button type="button" role="tab" aria-selected="${state.tab === 'cards'}" class="mc-tab mc-focusable ${state.tab === 'cards' ? 'active' : ''}" data-fkey="tab:cards" data-mc-tab="cards">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>
              <span>${t('Jogos no Memory Card')}</span>
            </button>
            <button type="button" role="tab" aria-selected="${state.tab === 'config'}" class="mc-tab mc-focusable ${state.tab === 'config' ? 'active' : ''}" data-fkey="tab:config" data-mc-tab="config">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>
              <span>${t('Configurações')}</span>
            </button>
          </div>
        </header>

        ${state.statusMsg ? `<div class="mc-status ${esc(state.statusTone)}">${esc(state.statusMsg)}</div>` : ''}

        <div class="mc-body">
          ${state.tab === 'cards' ? renderCardsTab(cards, lib) : renderConfigTab()}
        </div>
      </div>
    `;
  }

  function getFocusableEls() {
    if (!hostEl) return [];
    return [...hostEl.querySelectorAll('.mc-focusable:not(:disabled)')].filter(el => el.offsetParent !== null);
  }

  function applyFocusHighlight(scrollIntoView = false) {
    if (!hostEl) return;
    const items = getFocusableEls();
    items.forEach(el => el.classList.remove('mc-cur'));
    if (!pageFocused || !items.length) return;
    let cur = state.focusKey ? items.find(el => el.dataset.fkey === state.focusKey) : null;
    if (!cur) {
      cur = hostEl.querySelector(`.mc-block.selected.mc-focusable`)
        || hostEl.querySelector('.mc-tab.active.mc-focusable')
        || items[0];
      if (cur) state.focusKey = cur.dataset.fkey || '';
    }
    if (cur) {
      cur.classList.add('mc-cur');
      if (scrollIntoView) {
        try { cur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* detached */ }
      }
    }
  }

  function bindEvents(container) {
    container.addEventListener('mousedown', () => {
      if (lastSettingsCtx && lastSettingsCtx.focusPage && !pageFocused) {
        lastSettingsCtx.focusPage();
      }
    });

    container.querySelectorAll('[data-mc-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.mcTab;
        if (next && state.tab !== next) {
          state.tab = next;
          state.confirmDelZip = '';
          state.focusKey = 'tab:' + next;
          if (lastSettingsCtx && lastSettingsCtx.play) lastSettingsCtx.play('tick', 1);
          paint();
        }
      });
    });

    container.querySelectorAll('[data-mc-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.mcAct;
        if (act === 'add') openLinkSaveModal();
        else if (act === 'refresh') refresh(true);
      });
    });

    container.querySelectorAll('[data-mc-card]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.mcCard;
        state.selectedId = cid;
        state.confirmDelZip = '';
        state.focusKey = 'card:' + cid;
        if (lastSettingsCtx && lastSettingsCtx.play) lastSettingsCtx.play('tick', 1);
        paint();
      });
    });

    container.querySelectorAll('[data-mc-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedId = btn.dataset.mcJump;
        state.tab = 'cards';
        state.focusKey = 'card:' + state.selectedId;
        if (lastSettingsCtx && lastSettingsCtx.play) lastSettingsCtx.play('open');
        paint();
      });
    });

    container.querySelectorAll('[data-mc-backup]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = state.entries.find(e => e.id === btn.dataset.mcBackup);
        if (entry) doBackupNow(entry);
      });
    });

    container.querySelectorAll('[data-mc-auto]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = state.entries.find(e => e.id === btn.dataset.mcAuto);
        if (entry) doToggleAuto(entry);
      });
    });

    container.querySelectorAll('[data-mc-open]').forEach(btn => {
      btn.addEventListener('click', () => doOpenPath(btn.dataset.mcOpen));
    });

    container.querySelectorAll('[data-mc-restore]').forEach(btn => {
      btn.addEventListener('click', () => doRestoreSlot(btn.dataset.mcRestore, btn.dataset.mcZip, btn.dataset.mcFile));
    });

    container.querySelectorAll('[data-mc-del]').forEach(btn => {
      btn.addEventListener('click', () => doDeleteSlot(btn.dataset.mcDel));
    });

    container.querySelectorAll('[data-mc-filt]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.filterKind = btn.dataset.mcFilt || 'all';
        paint();
      });
    });

    const srch = container.querySelector('#mcSearchInput');
    if (srch) {
      srch.addEventListener('input', () => {
        const pos = srch.selectionStart;
        state.search = srch.value;
        paint();
        const next = container.querySelector('#mcSearchInput');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      });
    }
  }

  function paint() {
    if (!hostEl || !hostEl.isConnected) return;
    const gridScroll = hostEl.querySelector('#mcBlocksGrid') ? hostEl.querySelector('#mcBlocksGrid').scrollTop : 0;
    const slotsScroll = hostEl.querySelector('.mc-slots-list') ? hostEl.querySelector('.mc-slots-list').scrollTop : 0;
    const cfgScroll = hostEl.querySelector('.mc-cfg-wrap') ? hostEl.querySelector('.mc-cfg-wrap').scrollTop : 0;

    hostEl.innerHTML = buildMarkup();
    bindEvents(hostEl);

    const g2 = hostEl.querySelector('#mcBlocksGrid');
    if (g2 && gridScroll) g2.scrollTop = gridScroll;
    const s2 = hostEl.querySelector('.mc-slots-list');
    if (s2 && slotsScroll) s2.scrollTop = slotsScroll;
    const c2 = hostEl.querySelector('.mc-cfg-wrap');
    if (c2 && cfgScroll) c2.scrollTop = cfgScroll;

    applyFocusHighlight(false);
  }

  // ---------- Settings Custom Page Adapter (window.BS_SETPAGES.memcard) ----------

  function settingsRender(container, ctx, hasFocus) {
    if (!container) return;
    lastSettingsCtx = ctx || lastSettingsCtx;
    const focusChanged = pageFocused !== !!hasFocus;
    pageFocused = !!hasFocus;

    if (hostEl !== container || !container._on) {
      hostEl = container;
      container._on = true;
      paint();
      if (!state.loaded && !state.loading) refresh(false);
      else refresh(false);
      return;
    }

    const shell = container.querySelector('.mc-shell');
    if (shell) shell.classList.toggle('mc-focused', pageFocused);
    if (focusChanged) applyFocusHighlight(true);
  }

  function moveSpatial(dir) {
    const items = getFocusableEls();
    if (!items.length) return 'none';
    let cur = state.focusKey ? items.find(el => el.dataset.fkey === state.focusKey) : null;
    if (!cur) {
      applyFocusHighlight(true);
      return 'moved';
    }

    const cr = cur.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;
    let best = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.top + r.height / 2;
      const dx = ex - cx;
      const dy = ey - cy;

      let primary = 0;
      let perp = 0;
      if (dir === 'right') { if (dx <= 8) continue; primary = dx; perp = Math.abs(dy); }
      else if (dir === 'left') { if (dx >= -8) continue; primary = -dx; perp = Math.abs(dy); }
      else if (dir === 'down') { if (dy <= 8) continue; primary = dy; perp = Math.abs(dx); }
      else if (dir === 'up') { if (dy >= -8) continue; primary = -dy; perp = Math.abs(dx); }

      const score = primary + perp * 2.35;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (!best) return 'edge';
    state.focusKey = best.dataset.fkey || '';
    if (best.dataset.mcCard && best.dataset.mcCard !== state.selectedId) {
      state.selectedId = best.dataset.mcCard;
      state.confirmDelZip = '';
      paint();
    }
    applyFocusHighlight(true);
    return 'moved';
  }

  function settingsInput(a, rep, ctx) {
    lastSettingsCtx = ctx || lastSettingsCtx;
    if (a === 'y') {
      state.tab = state.tab === 'cards' ? 'config' : 'cards';
      state.confirmDelZip = '';
      state.focusKey = state.tab === 'cards' && state.selectedId ? 'card:' + state.selectedId : 'cfg:add';
      if (ctx && ctx.play) ctx.play('tick', 1);
      paint();
      return;
    }
    if (a === 'x') {
      if (state.tab === 'cards' && state.selectedId) {
        const entry = state.entries.find(e => e.id === state.selectedId);
        if (entry) doBackupNow(entry);
      } else if (state.tab === 'config') {
        openLinkSaveModal();
      }
      return;
    }
    if (a === 'b') {
      if (state.confirmDelZip) {
        state.confirmDelZip = '';
        paint();
        return;
      }
      // If inside right-hand inspector on Cards tab, step back to the selected 3D block first
      if (state.tab === 'cards' && state.focusKey && (state.focusKey.startsWith('insp:') || state.focusKey.startsWith('slot-'))) {
        state.focusKey = 'card:' + state.selectedId;
        if (ctx && ctx.play) ctx.play('back');
        applyFocusHighlight(true);
        return;
      }
      return 'out';
    }
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') {
      const res = moveSpatial(a);
      if (res === 'moved') {
        if (ctx && ctx.play) ctx.play('tick', (a === 'right' || a === 'down') ? 1 : -1);
        return;
      }
      if (a === 'left' && !rep) return 'out';
      return;
    }
    if (a === 'a') {
      const items = getFocusableEls();
      const cur = state.focusKey ? items.find(el => el.dataset.fkey === state.focusKey) : items[0];
      if (!cur) return;
      if (cur.dataset.mcCard) {
        state.selectedId = cur.dataset.mcCard;
        paint();
        const inspBtn = hostEl && hostEl.querySelector('#mcBtnBackupNow, [data-fkey^="insp:"]');
        if (inspBtn && inspBtn.dataset.fkey) {
          state.focusKey = inspBtn.dataset.fkey;
          if (ctx && ctx.play) ctx.play('open');
          applyFocusHighlight(true);
        }
        return;
      }
      cur.click();
    }
  }

  function settingsHints() {
    const hints = [
      ['lr', '← → ↑ ↓', t('Navegar')],
      ['a', 'Enter', t('Selecionar'), 'a']
    ];
    if (state.tab === 'cards') {
      hints.push(['x', 'F1', t('Gravar Bloco'), 'x']);
      hints.push(['y', 'Del', t('Configurações'), 'y']);
    } else {
      hints.push(['x', 'F1', t('Vincular Jogo'), 'x']);
      hints.push(['y', 'Del', t('Jogos Salvos'), 'y']);
    }
    return hints;
  }

  function settingsHide() {
    pageFocused = false;
    state.confirmDelZip = '';
  }

  function renderInto(container) {
    hostEl = container;
    pageFocused = false;
    paint();
    refresh(false);
  }

  function openModal() {
    if (!window.FORK_MODAL) return;
    const back = window.FORK_MODAL.open({
      html: `
        <div class="fk-modal wide">
          <div class="fk-modal-head">
            <h2>${t('Memory Card · Blocos de Jogos Salvos')}</h2>
            <button type="button" class="fk-btn" data-mcm="close">${t('Fechar (Esc / B)')}</button>
          </div>
          <div class="fk-modal-body" id="mcModalBody"></div>
        </div>
      `,
      ariaLabel: 'Memory Card'
    });
    back.querySelector('[data-mcm="close"]').addEventListener('click', () => window.FORK_MODAL.close(back));
    renderInto(back.querySelector('#mcModalBody'));
  }

  window.BS_SETPAGES = window.BS_SETPAGES || {};
  window.BS_SETPAGES.memcard = {
    render: settingsRender,
    input: settingsInput,
    hints: settingsHints,
    hide: settingsHide
  };

  function openForGame(gameId, gameTitle = '') {
    state.tab = 'cards';
    state.filterKind = 'all';
    state.search = '';
    if (gameId) state.selectedId = gameId;
    openModal();
    if (gameTitle && !state.entries.some(e => e.id === gameId)) {
      const hit = state.entries.find(e => String(e.title || '').trim().toLowerCase() === String(gameTitle).trim().toLowerCase());
      if (hit) { state.selectedId = hit.id; paint(); }
    }
  }

  window.FORK_MEMORY_CARD = {
    renderInto,
    openModal,
    openForGame,
    openLinkSaveModal,
    refresh
  };
})();
