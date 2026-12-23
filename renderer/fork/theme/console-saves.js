'use strict';
// [FORK] Tela dedicada de Cofre de saves · Memory Card no Tema Console (aba Cofre de saves do Perfil).
// Fatia 2 (CAPTURAS-COFRE-CONSOLE-PLAN): cabeçalho único com cartucho tátil, grade limpa de blocos
// com pedestal estilo PS2 e data do último backup; detalhes e slots gravados abrem só ao clicar no bloco.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via console.js.
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const LOC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  // Dica do rodapé: ação do OK + voltar para a barra.
  const bH = (ok) => `ok:${ok};back:${t('Início')}`;

  const SVG_PLUS = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const SVG_FOLDER = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  const SVG_SYNC = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M21 21v-5h-5"/></svg>';
  const SVG_GEAR = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

  const CARTRIDGE_SVG = `<svg viewBox="0 0 64 72" fill="none" aria-hidden="true">
    <path d="M10 4h35l11 11v49a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" fill="#111318" stroke="rgba(243,239,232,0.42)" stroke-width="1.8"/>
    <path d="M24 9l5-3.2L34 9h-10z" fill="rgba(243,239,232,0.55)"/>
    <rect x="12" y="13" width="38" height="26" rx="3" fill="#1d2028" stroke="rgba(243,239,232,0.16)" stroke-width="1.1"/>
    <text x="31" y="24" text-anchor="middle" fill="#f3efe8" font-size="6.4" font-weight="600" letter-spacing="0.9" font-family="Segoe UI, sans-serif">MEMORY</text>
    <text x="31" y="33" text-anchor="middle" fill="#b9b4ab" font-size="5.8" font-weight="600" letter-spacing="1.1" font-family="Segoe UI, sans-serif">CARD</text>
    <rect x="13" y="45" width="28" height="3.2" rx="1.6" fill="rgba(243,239,232,0.14)"/>
    <rect x="13" y="51" width="20" height="3.2" rx="1.6" fill="rgba(243,239,232,0.09)"/>
    <circle class="fkmc-led" cx="46" cy="50" r="3" fill="#d6b26e"/>
    <path d="M14 62v6M20 62v6M26 62v6M32 62v6M38 62v6M44 62v6M50 62v6" stroke="#d6b26e" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
  </svg>`;

  const FALLBACK_BLOCK_SVG = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M32 10L52 21.5v21L32 54 12 42.5v-21L32 10z"/><path d="M32 10v22m0 0l20-10.5M32 32L12 21.5m20 10.5v22" opacity="0.55"/></svg>';

  const SYS_LABEL = {
    ps2: 'PS2', psx: 'PS1', ps3: 'PS3', ps4: 'PS4', ps5: 'PS5', psp: 'PSP',
    gc: 'GAMECUBE', wii: 'WII', wiiu: 'WII U', sw: 'SWITCH', sw2: 'SWITCH 2',
    x360: 'X360', xbox: 'XBOX', n3ds: '3DS', steam: 'STEAM', epic: 'EPIC',
    gog: 'GOG', ubisoft: 'UBISOFT', ea: 'EA APP', xboxpc: 'XBOX PC',
    local: 'LOCAL', custom: 'CUSTOM', pc: 'PC'
  };

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n <= 0) return '0 KB';
    if (n < 1024) return '1 KB';
    if (n < 1048576) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / 1048576).toLocaleString(LOC(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MB`;
  }

  function fmtDateTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const day = d.toLocaleDateString(LOC(), { day: '2-digit', month: '2-digit', year: '2-digit' });
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${day} · ${hh}:${mm}`;
  }

  function classifyCardKind(c) {
    if (!c) return 'nonsteam';
    if (c.storeKind === 'steam' || c.systemId === 'steam' || /^pc:steam_/i.test(String(c.id || ''))) return 'steam';
    if (c.storeKind === 'emulator' || String(c.id || '').startsWith('emu:') || ['ps2', 'psx', 'ps3', 'ps4', 'ps5', 'psp', 'gc', 'wii', 'wiiu', 'sw', 'sw2', 'x360', 'xbox', 'n3ds'].includes(c.systemId)) return 'emulator';
    return 'nonsteam';
  }

  function filterCards(cards, kind, search) {
    let out = Array.isArray(cards) ? cards : [];
    if (kind && kind !== 'all') out = out.filter(c => c.cardKind === kind);
    const q = String(search || '').trim().toLowerCase();
    if (q) out = out.filter(c => String(c.title || '').toLowerCase().includes(q));
    return out;
  }

  function computeSegments(totalBytes, totalSlots = 12) {
    if (!totalBytes || totalBytes <= 0) return 0;
    const pct = Math.min(1, Math.max(0.08, Math.log10(totalBytes / 1024 + 1) / Math.log10(65536)));
    return Math.max(1, Math.min(totalSlots, Math.round(pct * totalSlots)));
  }

  function collectLibrary(ctx) {
    const list = [];
    const byId = new Map();
    const byTitle = new Map();
    const shelves = (ctx && ctx.getShelves ? ctx.getShelves() : []) || [];
    for (const sh of shelves) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || g.kind === 'random') continue;
        const cover = (ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : '')
          || (g.art && (g.art.front || g.art.hero || g.art.icon))
          || '';
        const item = { g, sh, cover, sysShort: SYS_LABEL[sh.id] || String(sh.name || sh.id).toUpperCase() };
        list.push(item);
        if (g.id) byId.set(g.id, item);
        if (g.title) byTitle.set(String(g.title).trim().toLowerCase(), item);
      }
    }
    list.sort((a, b) => String(a.g.title || '').localeCompare(String(b.g.title || ''), 'pt-BR', { sensitivity: 'base' }));
    return { list, byId, byTitle };
  }

  function resolveCover(entry, lib) {
    if (!entry) return '';
    if (entry.cover) return entry.cover;
    if (!lib) return '';
    const hitId = lib.byId.get(entry.id);
    if (hitId && hitId.cover) return hitId.cover;
    const hitTitle = lib.byTitle.get(String(entry.title || '').trim().toLowerCase());
    return (hitTitle && hitTitle.cover) || '';
  }

  function buildCards(entries, external) {
    const own = (entries || []).map(e => {
      const snapBytes = (e.snapshots || []).reduce((acc, s) => acc + (Number(s.sizeBytes) || 0), 0);
      return {
        ...e,
        external: false,
        cardKind: classifyCardKind(e),
        totalBytes: snapBytes || Number(e.liveBytes) || 0,
        lastAt: (e.snapshots && e.snapshots[0] && e.snapshots[0].createdAt) || Number(e.lastAtHint) || 0
      };
    });
    own.sort((a, b) => {
      const aHas = (a.snapshots && a.snapshots.length > 0) ? 2 : (!a.autoDetected ? 1 : 0);
      const bHas = (b.snapshots && b.snapshots.length > 0) ? 2 : (!b.autoDetected ? 1 : 0);
      if (bHas !== aHas) return bHas - aHas;
      if (b.lastAt !== a.lastAt) return b.lastAt - a.lastAt;
      return String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR', { sensitivity: 'base' });
    });
    const ext = (external || []).map(e => ({
      ...e,
      external: true,
      cardKind: 'nonsteam',
      totalBytes: (e.snapshots || []).reduce((acc, s) => acc + (Number(s.sizeBytes) || 0), 0),
      lastAt: (e.snapshots && e.snapshots[0] && e.snapshots[0].createdAt) || 0
    }));
    return [...own, ...ext];
  }

  let st = null;
  let detailLayer = null;
  let cfgLayer = null;
  let toastEl = null;
  let toastT = 0;

  function showToast(msg) {
    if (!msg || !root.document) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = root.document.createElement('div');
      toastEl.className = 'fkmc-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      modalHostOf().appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => { if (toastEl) toastEl.classList.remove('show'); }, 3200);
  }

  function modalHostOf() {
    return (st && st.shell && st.shell.modalHost && st.shell.modalHost())
      || (st && st.host && st.host.closest && st.host.closest('.fkc'))
      || root.document.body;
  }

  /* ---- Modal de detalhes do bloco (abre só ao clicar) ---- */
  function closeDetail(silent) {
    if (!detailLayer) return;
    const cur = detailLayer;
    detailLayer = null;
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function openDetail(cardId, opener) {
    if (!st || !st.engine) return;
    const findCard = () => st.cards.find(c => c.id === cardId) || null;
    if (!findCard()) return;
    if (detailLayer) closeDetail(true);

    const el = root.document.createElement('section');
    el.className = 'fkmc-modal-layer';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Detalhes do bloco do Memory Card'));
    el.setAttribute('data-fx-hints', 'ok:' + t('Selecionar') + ';back:' + t('Fechar'));

    const onAction = act => {
      if (!detailLayer) return false;
      if (act === 'back') { closeDetail(); return true; }
      if (act === 'ok') {
        const f = st && st.engine && st.engine.focused();
        if (f && el.contains(f) && f.tagName === 'BUTTON') { f.click(); return true; }
      }
      if (st && st.engine) return st.engine.handle(act);
      return false;
    };

    const drawDetail = () => {
      const c = findCard();
      if (!c) return closeDetail(true);
      const sysLabel = c.external ? t('EXTERNO') : (SYS_LABEL[c.systemId] || String(c.systemId || 'PC').toUpperCase());
      const cov = resolveCover(c, st.lib);
      const snaps = c.snapshots || [];
      const busy = st.busyId === c.id;
      const lastTxt = c.lastAt ? fmtDateTime(c.lastAt) : t('Ainda não gravado');

      el.innerHTML = `
        <div class="fkmc-backdrop" data-det-close></div>
        <div class="fkmc-sheet">
          <div class="fkmc-detail-hero">
            <div class="fkmc-detail-stage">
              <div class="fkmc-detail-jewel">${cov ? `<img src="${esc(cov)}" alt="" decoding="async">` : FALLBACK_BLOCK_SVG}</div>
            </div>
            <div class="fkmc-detail-copy">
              <div class="fkmc-detail-tags">
                <span class="fkmc-slot-badge">${esc(sysLabel)}</span>
                <span class="fkmc-sys-tag">${esc(c.sourceTag || (c.autoDetected ? t('Auto-detectado') : t('Vinculado')))}</span>
              </div>
              <h2 class="fkmc-detail-title">${esc(c.title)}</h2>
              <div class="fkmc-detail-stats">
                <span><strong>${snaps.length}</strong> ${t({ one: 'gravação', other: 'gravações' }, { n: snaps.length })}</span>
                <span>·</span>
                <span><strong>${esc(fmtBytes(c.totalBytes))}</strong></span>
                <span>·</span>
                <span>${esc(t('Último backup: {when}', { when: lastTxt }))}</span>
              </div>
            </div>
            <button type="button" class="fkmc-btn" data-det-close data-fx data-fx-group="det" data-fx-id="det-close">${t('Fechar')}</button>
          </div>

          ${busy ? `<div class="fkmc-write-banner">
            <span>${t('Gravando bloco no Memory Card… Não desligue o console.')}</span>
            <div class="fkmc-write-bar"><span></span></div>
          </div>` : ''}

          <div class="fkmc-detail-actions">
            ${!c.external && c.savePath ? `
              <button type="button" class="fkmc-btn primary" data-det="backup" data-fx data-fx-group="det" data-fx-id="det-backup" data-fx-default ${busy ? 'disabled' : ''}>
                ${ico('save')}${busy ? t('Gravando bloco…') : t('Gravar bloco agora')}
              </button>
              <button type="button" class="fkmc-btn" data-det="auto" data-fx data-fx-group="det" data-fx-id="det-auto">
                ${c.autoBackup ? t('Auto-Backup: Ligado') : t('Auto-Backup: Desligado')}
              </button>
            ` : ''}
            ${(c.savePath || c.ludusaviDir || c.backupDir) ? `
              <button type="button" class="fkmc-btn" data-det="open" data-fx data-fx-group="det" data-fx-id="det-open" ${c.external ? 'data-fx-default' : ''}>
                ${SVG_FOLDER}${t('Abrir pasta')}
              </button>
            ` : ''}
          </div>

          <div class="fkmc-slots-head">
            <span>${t('Slots gravados ({n})', { n: snaps.length })}</span>
            <small>${c.external ? t('Somente leitura') : t('Restaurar cria cópia de segurança antes')}</small>
          </div>

          <div class="fkmc-slots-list">
            ${snaps.length ? snaps.map((sn, i) => {
              return `<div class="fkmc-slot-row">
                <div class="fkmc-slot-num">#${snaps.length - i}</div>
                <div class="fkmc-slot-info">
                  <div class="fkmc-slot-date">${esc(fmtDateTime(sn.createdAt) || t('Data indisponível'))}</div>
                  <div class="fkmc-slot-sub">${esc(fmtBytes(sn.sizeBytes))}${sn.note ? ' · ' + esc(sn.note) : ''}</div>
                </div>
                ${!c.external ? `<div class="fkmc-slot-btns">
                  <button type="button" class="fkmc-btn sm primary" data-det-restore="${i}" data-fx data-fx-group="det" data-fx-id="det-res-${i}" ${busy ? 'disabled' : ''}>${t('Restaurar')}</button>
                  ${!sn.readonlySlot ? `<button type="button" class="fkmc-btn sm fkmc-del" data-det-del="${i}" aria-label="${esc(t('Excluir cópia'))}" title="${esc(t('Excluir cópia'))}" data-fx data-fx-group="det" data-fx-id="det-del-${i}">${root.FORK_CONFIRM ? root.FORK_CONFIRM.TRASH : ''}</button>` : ''}
                </div>` : ''}
              </div>`;
            }).join('') : `<div class="fkmc-slots-empty">
              ${t('Save ativo detectado para {title}{size}.', { title: `<strong>${esc(c.title)}</strong>`, size: c.liveBytes ? ` (${esc(fmtBytes(c.liveBytes))})` : '' })}<br>
              ${t('Use {btn} para criar o primeiro ponto de restauração no Memory Card.', { btn: `<strong>${t('Gravar bloco agora')}</strong>` })}
            </div>`}
          </div>
        </div>
      `;

      el.querySelectorAll('[data-det-close]').forEach(b => b.addEventListener('click', () => closeDetail()));
      const bkBtn = el.querySelector('[data-det="backup"]');
      if (bkBtn) {
        bkBtn.addEventListener('click', async () => {
          const api = forkApi();
          if (!api || !api.saveVaultBackup || st.busyId) return;
          st.busyId = c.id;
          paintHeaderWriting(true);
          drawDetail();
          try {
            const res = await api.saveVaultBackup({ id: c.id, systemId: c.systemId, title: c.title, savePath: c.savePath, note: 'Gravação manual' });
            applyVaultList(res && res.list);
            showToast(t('Bloco gravado para {title}.', { title: c.title }));
            if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
          } catch (e) {
            showToast(t('Falha ao gravar bloco: {err}', { err: (e && e.message) || e }));
          } finally {
            st.busyId = '';
            paintHeaderWriting(false);
            render();
            if (detailLayer) drawDetail();
          }
        });
      }
      const autoBtn = el.querySelector('[data-det="auto"]');
      if (autoBtn) {
        autoBtn.addEventListener('click', async () => {
          const api = forkApi();
          if (!api || !api.saveVaultToggleAuto) return;
          const next = !c.autoBackup;
          try {
            const res = await api.saveVaultToggleAuto(c.id, next);
            applyVaultList(res && res.list);
            showToast(next ? t('Auto-Backup ligado para {title}.', { title: c.title }) : t('Auto-Backup desligado para {title}.', { title: c.title }));
            render();
            if (detailLayer) drawDetail();
          } catch (e) {
            showToast(t('Erro ao alterar Auto-Backup: {err}', { err: (e && e.message) || e }));
          }
        });
      }
      const openBtn = el.querySelector('[data-det="open"]');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          const api = forkApi();
          const target = c.savePath || c.ludusaviDir || c.backupDir;
          if (api && api.saveVaultOpenPath && target) {
            api.saveVaultOpenPath(target).catch(e => showToast((e && e.message) || t('Não foi possível abrir a pasta.')));
          }
        });
      }
      el.querySelectorAll('[data-det-restore]').forEach(b => {
        b.addEventListener('click', async () => {
          const api = forkApi();
          const sn = snaps[Number(b.dataset.detRestore)];
          if (!api || !api.saveVaultRestore || !sn || st.busyId) return;
          if (!(await root.FORK_CONFIRM.restoreSave([c.title, fmtDateTime(sn.createdAt), fmtBytes(sn.sizeBytes)].filter(Boolean).join(' · '))) || !st || st.busyId) return;
          st.busyId = c.id;
          paintHeaderWriting(true);
          drawDetail();
          try {
            const res = await api.saveVaultRestore({ id: c.id, zipPath: sn.path });
            applyVaultList(res && res.list);
            showToast(t('Save restaurado. Cópia de segurança criada antes.'));
            if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
          } catch (e) {
            showToast(t('Erro ao restaurar: {err}', { err: (e && e.message) || e }));
          } finally {
            st.busyId = '';
            paintHeaderWriting(false);
            render();
            if (detailLayer) drawDetail();
          }
        });
      });
      el.querySelectorAll('[data-det-del]').forEach(b => {
        b.addEventListener('click', async () => {
          const api = forkApi();
          const sn = snaps[Number(b.dataset.detDel)];
          if (!api || !api.saveVaultDelete || !sn) return;
          if (!(await root.FORK_CONFIRM.deleteSave([c.title, fmtDateTime(sn.createdAt), fmtBytes(sn.sizeBytes)].filter(Boolean).join(' · '))) || !st) return;
          try {
            const res = await api.saveVaultDelete({ zipPath: sn.path });
            applyVaultList(res && res.list);
            showToast(t('Bloco removido do Memory Card.'));
            render();
            if (detailLayer) drawDetail();
          } catch (e) {
            showToast(t('Erro ao excluir bloco: {err}', { err: (e && e.message) || e }));
          }
        });
      });
    };

    detailLayer = { el, opener: opener || st.engine.focused(), redraw: drawDetail };
    modalHostOf().appendChild(el);
    drawDetail();
    st.engine.pushLayer(el, onAction, 'saves-detail');
    const defBtn = el.querySelector('[data-fx-default]') || el.querySelector('[data-det-close]');
    if (defBtn) st.engine.focus(defBtn, 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
  }

  /* ---- Modal Vincular jogo / Emuladores ---- */
  function closeConfig(silent) {
    if (!cfgLayer) return;
    const cur = cfgLayer;
    cfgLayer = null;
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function openConfig(mode, opener) {
    if (!st || !st.engine) return;
    if (cfgLayer) closeConfig(true);
    let view = mode === 'link' ? 'link' : 'manage';

    const el = root.document.createElement('section');
    el.className = 'fkmc-modal-layer';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Gerenciar Memory Card'));
    el.setAttribute('data-fx-hints', 'ok:' + t('Selecionar') + ';back:' + t('Fechar'));

    const onAction = act => {
      if (!cfgLayer) return false;
      if (act === 'back') { closeConfig(); return true; }
      if (act === 'ok') {
        const f = st && st.engine && st.engine.focused();
        if (f && el.contains(f) && f.tagName === 'BUTTON') { f.click(); return true; }
      }
      if (st && st.engine) return st.engine.handle(act);
      return false;
    };

    const drawCfg = () => {
      const content = view === 'link'
        ? `<div class="fkmc-field">
            <label for="fkmcPickLib">${t('Escolher jogo da sua biblioteca')}</label>
            <select id="fkmcPickLib" class="fkmc-select">
              <option value="">${t('Jogo ou perfil personalizado')}</option>
              ${st.lib.list.slice(0, 400).map(x => `<option value="${esc(x.g.id)}" data-sys="${esc(x.sh.id)}" data-title="${esc(x.g.title)}">${esc(x.g.title)} (${esc(x.sysShort)})</option>`).join('')}
            </select>
          </div>
          <div class="fkmc-field">
            <label for="fkmcCustomTitle">${t('Nome exibido no Memory Card')}</label>
            <input id="fkmcCustomTitle" class="fkmc-input" type="text" placeholder="${t('Ex.: Shadow of the Colossus, Elden Ring…')}">
          </div>
          <label class="fkmc-chk-row">
            <input id="fkmcAutoChk" type="checkbox" checked>
            <span>${t('Gravar backup automaticamente no Memory Card sempre que eu fechar este jogo')}</span>
          </label>
          <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:4px">
            <button type="button" class="fkmc-btn" data-cfg-close data-fx data-fx-group="mcfg" data-fx-id="mcfg-cancel">${t('Cancelar')}</button>
            <button type="button" class="fkmc-btn primary" data-cfg-pick data-fx data-fx-group="mcfg" data-fx-id="mcfg-pick" data-fx-default>${t('Escolher pasta de saves…')}</button>
          </div>`
        : `<p style="margin:0;color:var(--fkc-ink-2);line-height:1.45">
            ${t('O Orbitals detecta automaticamente os Memory Cards dos seus emuladores (PCSX2, DuckStation, Dolphin, PPSSPP, Switch, RPCS3, Xenia) e permite vincular a pasta de saves de qualquer jogo.')}
          </p>
          <div class="fkmc-emu-list">
            ${st.entries.length ? st.entries.slice(0, 24).map(e => `
              <div class="fkmc-emu-row">
                <div style="min-width:0">
                  <strong>${esc(e.title)}</strong>
                  <small>${esc(e.savePath || t('Sem pasta definida'))}</small>
                </div>
                <span class="fkmc-slot-badge">${e.autoBackup ? 'AUTO' : esc(SYS_LABEL[e.systemId] || t('ATIVO'))}</span>
              </div>
            `).join('') : '<div style="grid-column:1/-1;color:var(--fkc-ink-2)">' + t('Nenhuma pasta vinculada ou detectada ainda.') + '</div>'}
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:4px">
            ${st.vaultRoot ? '<button type="button" class="fkmc-btn" data-cfg-vault data-fx data-fx-group="mcfg" data-fx-id="mcfg-vault">' + t('Abrir Cofre no Explorador') + '</button>' : ''}
            <button type="button" class="fkmc-btn primary" data-cfg-switch-link data-fx data-fx-group="mcfg" data-fx-id="mcfg-link" data-fx-default>${SVG_PLUS}${t('Vincular pasta de save')}</button>
          </div>`;

      el.innerHTML = `
        <div class="fkmc-backdrop" data-cfg-close></div>
        <div class="fkmc-sheet">
          <header class="fkmc-sheet-head">
            <h2>${view === 'link' ? t('Vincular jogo ao Memory Card') : t('Emuladores e pastas')}</h2>
            <button type="button" class="fkmc-btn" data-cfg-close data-fx data-fx-group="mcfg" data-fx-id="mcfg-close">${t('Fechar')}</button>
          </header>
          ${content}
        </div>
      `;

      el.querySelectorAll('[data-cfg-close]').forEach(b => b.addEventListener('click', () => closeConfig()));
      const switchBtn = el.querySelector('[data-cfg-switch-link]');
      if (switchBtn) switchBtn.addEventListener('click', () => { view = 'link'; drawCfg(); });
      const vaultBtn = el.querySelector('[data-cfg-vault]');
      if (vaultBtn) {
        vaultBtn.addEventListener('click', () => {
          const api = forkApi();
          if (api && api.saveVaultOpenPath && st.vaultRoot) {
            api.saveVaultOpenPath(st.vaultRoot).catch(e => showToast((e && e.message) || t('Não foi possível abrir o Cofre.')));
          }
        });
      }
      const sel = el.querySelector('#fkmcPickLib');
      const inp = el.querySelector('#fkmcCustomTitle');
      if (sel && inp) {
        sel.addEventListener('change', () => {
          const opt = sel.options[sel.selectedIndex];
          if (opt && opt.dataset.title) inp.value = opt.dataset.title;
        });
      }
      const pickBtn = el.querySelector('[data-cfg-pick]');
      if (pickBtn) {
        pickBtn.addEventListener('click', async () => {
          const api = forkApi();
          if (!api || !api.saveVaultPickAndRegister) return;
          const opt = sel ? sel.options[sel.selectedIndex] : null;
          const title = (inp && inp.value.trim()) || (opt && opt.dataset.title) || t('Bloco Personalizado');
          const id = (opt && opt.value) || `custom-save:${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'}`;
          const systemId = (opt && opt.dataset.sys) || 'pc';
          const autoBackup = !!(el.querySelector('#fkmcAutoChk') && el.querySelector('#fkmcAutoChk').checked);
          closeConfig(true);
          try {
            const res = await api.saveVaultPickAndRegister({ id, systemId, title, autoBackup });
            if (res && res.ok && res.list) {
              applyVaultList(res.list);
              render();
              showToast(t('"{title}" adicionado ao Memory Card.', { title }));
            }
          } catch (e) {
            showToast(t('Erro ao vincular pasta: {err}', { err: (e && e.message) || e }));
          }
        });
      }
    };

    cfgLayer = { el, opener: opener || st.engine.focused() };
    modalHostOf().appendChild(el);
    drawCfg();
    st.engine.pushLayer(el, onAction, 'saves-config');
    const defBtn = el.querySelector('[data-fx-default]') || el.querySelector('[data-cfg-close]');
    if (defBtn) st.engine.focus(defBtn, 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
  }

  function applyVaultList(list) {
    if (!st || !list) return;
    st.entries = Array.isArray(list.entries) ? list.entries : [];
    st.external = Array.isArray(list.external) ? list.external : [];
    if (list.vaultRoot) st.vaultRoot = list.vaultRoot;
    st.cards = buildCards(st.entries, st.external);
  }

  function paintHeaderWriting(on) {
    if (!st || !st.host) return;
    const h = st.host.querySelector('.fkmc-header');
    if (h) h.classList.toggle('is-writing', !!on);
  }

  /* ---- Render principal ---- */
  function render(restoreFxId) {
    if (!st || !st.host) return;
    const all = st.cards || [];
    const visible = filterCards(all, st.query.kind, st.query.search);
    const totalSnaps = all.reduce((s, c) => s + ((c.snapshots && c.snapshots.length) || 0), 0);
    const totalBytes = all.reduce((s, c) => s + (Number(c.totalBytes) || 0), 0);
    const segCount = 12;
    const usedSegs = computeSegments(totalBytes, segCount);

    const counts = {
      all: all.length,
      emulator: all.filter(c => c.cardKind === 'emulator').length,
      steam: all.filter(c => c.cardKind === 'steam').length,
      nonsteam: all.filter(c => c.cardKind === 'nonsteam').length
    };

    const scopes = [
      { id: 'all', label: t('Todos'), count: counts.all },
      { id: 'emulator', label: t('Consoles'), count: counts.emulator },
      { id: 'steam', label: 'Steam', count: counts.steam },
      { id: 'nonsteam', label: t('Não-Steam e Locais'), count: counts.nonsteam }
    ];

    const segsHtml = Array.from({ length: segCount }).map((_, i) => {
      const cls = i < usedSegs ? (i === usedSegs - 1 ? 'fkmc-seg used recent' : 'fkmc-seg used') : 'fkmc-seg';
      return `<span class="${cls}"></span>`;
    }).join('');

    const blockHtml = (c, i) => {
      const sysLabel = c.external ? t('EXTERNO') : (SYS_LABEL[c.systemId] || String(c.systemId || 'PC').toUpperCase());
      const cov = resolveCover(c, st.lib);
      const snapCount = (c.snapshots && c.snapshots.length) || 0;
      const sizeTxt = snapCount > 0
        ? `${fmtBytes(c.totalBytes)} · ${t({ one: '1 slot', other: '{n} slots' }, { n: snapCount })}`
        : (c.liveBytes > 0 ? t('{size} no PC', { size: fmtBytes(c.liveBytes) }) : t('Pronto para gravar'));
      const dateTxt = c.lastAt ? fmtDateTime(c.lastAt) : t('Sem backup ainda');

      return `<button type="button" class="fkmc-block" data-mi="${i}" data-mc-id="${esc(c.id)}" data-fx data-fx-group="content" data-fx-id="mc-card-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="${esc(bH(t('Abrir bloco')))}">
        <div class="fkmc-block-top">
          <span class="fkmc-sys-tag">${esc(sysLabel)}</span>
          <span class="fkmc-auto-dot" title="${c.autoBackup ? t('Auto-Backup ligado') : t('Manual')}">
            ${c.autoBackup ? '<i></i>AUTO' : t({ one: '1 bloco', other: '{n} blocos' }, { n: snapCount })}
          </span>
        </div>
        <div class="fkmc-pedestal">
          <div class="fkmc-jewel">${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async">` : FALLBACK_BLOCK_SVG}</div>
          <div class="fkmc-pedestal-base"></div>
        </div>
        <div class="fkmc-block-name" title="${esc(c.title)}">${esc(c.title)}</div>
        <div class="fkmc-block-size">${esc(sizeTxt)}</div>
        <div class="fkmc-block-date">${esc(dateTxt)}</div>
      </button>`;
    };

    const padCount = Math.max(1, Math.min(3, (5 - (visible.length % 5)) % 5 || 2));
    const slotHtml = i => `
      <button type="button" class="fkmc-block is-empty-slot" data-mi="${visible.length + i}" data-mc-act="link" data-fx data-fx-group="content" data-fx-id="mc-slot-${i}"${visible.length === 0 && i === 0 ? ' data-fx-default' : ''} data-fx-hints="${esc(bH(t('Vincular jogo')))}">
        <span class="fkmc-empty-plus">+</span>
        <span style="font-size:var(--fkc-caption);font-weight:500">${i === 0 ? t('Vincular jogo') : t('Slot livre')}</span>
      </button>
    `;
    // muitos jogos: só as linhas na tela (skill listas-grandes, console-vgrid.js); os slots livres vêm no fim, na mesma grade
    const VG = root.FORK_VGRID;
    const total = visible.length + padCount;
    const tileAt = i => (i < visible.length ? blockHtml(visible[i], i) : slotHtml(i - visible.length));
    st.mvgNeed = !!VG && visible.length >= VG.MIN && !(st.loading && !all.length);
    st.mTile = tileAt;
    st.mCount = total;
    const blocksHtml = st.mvgNeed ? '' : visible.map((c, i) => blockHtml(c, i)).join('');
    const emptySlotsHtml = st.mvgNeed ? '' : Array.from({ length: padCount }).map((_, i) => slotHtml(i)).join('');

    st.host.innerHTML = `<div class="fkmc-scroll"><div class="fkmc-inner">
      <section class="fkmc-header${st.busyId ? ' is-writing' : ''}" aria-label="${t('Status do Memory Card')}">
        <div class="fkmc-brand">
          <div class="fkmc-cartridge">${CARTRIDGE_SVG}</div>
          <div class="fkmc-brand-copy">
            <div class="fkmc-title-row">
              <h1 class="fkmc-title">Memory Card</h1>
              <span class="fkmc-slot-badge">SLOT 1</span>
            </div>
            <div class="fkmc-cap-meta">
              <span><strong>${all.length.toLocaleString(LOC())}</strong> ${t({ one: 'jogo', other: 'jogos' }, { n: all.length })}</span>
              <span class="dot">·</span>
              <span><strong>${totalSnaps.toLocaleString(LOC())}</strong> ${t({ one: 'bloco', other: 'blocos' }, { n: totalSnaps })}</span>
              <span class="dot">·</span>
              <span><strong>${esc(fmtBytes(totalBytes))}</strong></span>
              <span class="fkmc-blocks-bar" aria-hidden="true">${segsHtml}</span>
            </div>
          </div>
        </div>

        <div class="fkmc-actions">
          <button type="button" class="fkmc-btn" data-mc-act="link" data-fx data-fx-group="content" data-fx-id="mc-link" data-fx-hints="${esc(bH(t('Vincular jogo')))}">${SVG_PLUS}${t('Vincular jogo')}</button>
          <span class="fkmc-btn-sep" aria-hidden="true"></span>
          <button type="button" class="fkmc-btn icon-only" data-mc-act="vault" data-fx data-fx-group="content" data-fx-id="mc-vault" aria-label="${t('Abrir pasta do Cofre')}" title="${t('Abrir pasta do Cofre')}" data-fx-hints="${esc(bH(t('Abrir Cofre')))}">${SVG_FOLDER}</button>
          <button type="button" class="fkmc-btn icon-only${st.loading ? ' is-spinning' : ''}" data-mc-act="refresh" data-fx data-fx-group="content" data-fx-id="mc-refresh" aria-label="${t('Re-escanear emuladores')}" title="${t('Re-escanear emuladores')}" data-fx-hints="${esc(bH(t('Re-escanear')))}">${SVG_SYNC}</button>
          <button type="button" class="fkmc-btn icon-only" data-mc-act="cfg" data-fx data-fx-group="content" data-fx-id="mc-cfg" aria-label="${t('Emuladores e pastas')}" title="${t('Emuladores e pastas')}" data-fx-hints="${esc(bH(t('Emuladores e pastas')))}">${SVG_GEAR}</button>
        </div>
      </section>

      <section class="fkmc-filters" aria-label="${t('Filtros do Memory Card')}">
        <div class="fkmc-scopes">
          ${scopes.map(sc => `<button type="button" class="fkmc-pill${st.query.kind === sc.id ? ' sel' : ''}" data-mc-kind="${sc.id}" data-fx data-fx-group="content" data-fx-id="mc-kind-${sc.id}" aria-pressed="${st.query.kind === sc.id ? 'true' : 'false'}" data-fx-hints="${esc(bH(t('Filtrar')))}">${sc.label} <span class="cnt">${sc.count.toLocaleString(LOC())}</span></button>`).join('')}
        </div>
        <label class="fkmc-search">
          ${ico('search')}
          <input type="search" class="fkmc-search-input" data-mc-search data-fx data-fx-group="content" data-fx-id="mc-search" value="${esc(st.query.search)}" placeholder="${t('Filtrar jogo no cartão…')}" autocomplete="off" data-fx-hints="${esc(bH(t('Digitar busca')))}">
        </label>
      </section>

      <section class="fkmc-tray" aria-label="${t('Blocos no Memory Card')}">
        <div class="fkmc-grid">
          ${st.loading && !all.length ? '<div style="grid-column:1/-1;text-align:center;padding:42px;color:var(--fkc-ink-2)">' + t('Lendo blocos do Memory Card…') + '</div>' : (blocksHtml + emptySlotsHtml)}
        </div>
      </section>
    </div></div>`;

    bindDom();

    if (restoreFxId && st.engine) {
      const far = /^mc-card-(\d+)$/.exec(restoreFxId); // um bloco fora da janela é desenhado antes de focar
      const target = st.host.querySelector(`[data-fx-id="${restoreFxId}"]`) || (far && st.mvg && st.mvg.tile(Number(far[1]))) || st.host.querySelector('[data-fx-default]');
      if (target) {
        st.engine.focus(target, 'restore');
        if (target.tagName === 'INPUT') {
          target.focus();
          try { target.setSelectionRange(target.value.length, target.value.length); } catch { /* ignore */ }
        }
      }
    }
  }

  function bindDom() {
    if (!st || !st.host) return;
    st.host.querySelectorAll('[data-mc-kind]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        st.query.kind = btn.getAttribute('data-mc-kind') || 'all';
        render(btn.getAttribute('data-fx-id'));
      });
    });

    const searchInput = st.host.querySelector('[data-mc-search]');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        if (!st) return;
        st.query.search = searchInput.value;
        clearTimeout(st.searchT);
        st.searchT = setTimeout(() => render('mc-search'), 160);
      });
    }

    if (st.mvg) { st.mvg.destroy(); st.mvg = null; }
    const grid = st.host.querySelector('.fkmc-grid');
    // um ouvinte só na grade: com muitos jogos os blocos entram e saem
    if (grid) grid.addEventListener('click', ev => {
      if (!st) return;
      const btn = ev.target.closest('[data-mc-id]');
      if (btn) { openDetail(btn.getAttribute('data-mc-id'), btn); return; }
      const slot = ev.target.closest('.is-empty-slot');
      if (slot && st.mvgNeed) openConfig('link', slot);
    });
    if (grid && st.mvgNeed) {
      st.mvg = root.FORK_VGRID.attach({ grid, scroller: st.host.querySelector('.fkmc-scroll'), count: st.mCount, tileHtml: st.mTile, attr: 'data-mi',
        focusedIndex: () => { const f = st && st.engine && st.engine.focused(); return f && f.hasAttribute('data-mi') ? Number(f.getAttribute('data-mi')) : -1; } });
    }

    st.host.querySelectorAll('[data-mc-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        const act = btn.getAttribute('data-mc-act');
        if (act === 'link') { openConfig('link', btn); return; }
        if (act === 'cfg') { openConfig('manage', btn); return; }
        if (act === 'refresh') { refresh(true, 'mc-refresh'); return; }
        if (act === 'vault') {
          const api = forkApi();
          if (api && api.saveVaultOpenPath && st.vaultRoot) {
            api.saveVaultOpenPath(st.vaultRoot).catch(e => showToast((e && e.message) || t('Não foi possível abrir o Cofre.')));
          } else {
            showToast(t('Pasta do Cofre ainda não definida.'));
          }
        }
      });
    });
  }

  async function refresh(force, restoreFxId) {
    if (!st) return;
    const api = forkApi();
    if (!api || !api.saveVaultList) { render(restoreFxId); return; }
    const reqId = ++st.reqId;
    st.loading = true;
    render(restoreFxId);
    try {
      const res = await api.saveVaultList({ force: !!force });
      if (!st || st.reqId !== reqId) return;
      applyVaultList(res);
      if (force) showToast(t('Memory Card sincronizado.'));
    } catch (e) {
      console.warn('[fork:console-saves] list failed:', e && e.message);
      showToast(t('Não foi possível ler o Memory Card.'));
    }
    if (!st || st.reqId !== reqId) return;
    st.loading = false;
    render(restoreFxId);
  }

  function mount(host, ctx, shell, engine) {
    unmount();
    st = {
      host, ctx, shell, engine,
      lib: collectLibrary(ctx),
      entries: [],
      external: [],
      cards: [],
      vaultRoot: '',
      busyId: '',
      loading: true,
      reqId: 0,
      searchT: 0,
      query: { kind: 'all', search: '' }
    };
    render();
    refresh(false);
    if (root.FORK_HUB && root.FORK_HUB.mountOnboardingTip) root.FORK_HUB.mountOnboardingTip(host, 'memorycard');
  }

  function unmount() {
    closeDetail(true);
    closeConfig(true);
    if (st) clearTimeout(st.searchT);
    if (st && st.mvg) st.mvg.destroy();
    st = null;
  }

  function handleAction(act, engine) {
    if (!st || !engine) return false;
    if (act === 'back') return 'bar';
    if (act === 'ok') {
      const f = engine.focused();
      if (f && st.host.contains(f)) {
        if (f.tagName === 'INPUT') { f.focus(); return true; }
        f.click();
        return true;
      }
    }
    if (engine.handle(act)) { if (st.mvg) st.mvg.sync(); return true; }
    if (act === 'up') return 'bar';
    return false;
  }

  const apiObj = {
    mount, unmount, handleAction,
    fmtBytes, fmtDateTime, classifyCardKind, filterCards, computeSegments
  };
  root.FORK_CONSOLE_SAVES = apiObj;
  if (typeof module !== 'undefined' && module.exports) module.exports = apiObj;
})(typeof window !== 'undefined' ? window : globalThis);
