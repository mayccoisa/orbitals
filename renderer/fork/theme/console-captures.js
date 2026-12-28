'use strict';
// [FORK] Tela dedicada de Capturas do tema Console (aba Capturas do Perfil).
// Fatia 1 (CAPTURAS-COFRE-CONSOLE-PLAN): faixa única de resumo, filtros em 1 linha,
// grade 16:9 (4 colunas em 1080p / 3 em 768p), Lightbox e Configurações nativos do Console.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via console.js.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const isEn = () => !!(root.FORK_I18N && root.FORK_I18N.current() === 'en');
  const loc = () => (isEn() ? 'en-US' : 'pt-BR');
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;

  const SVG_FOLDER = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  const SVG_TRASH = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';
  const SVG_CHECK = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const SVG_CLOSE = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const SVG_SYNC = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M21 21v-5h-5"/></svg>';
  const SVG_GEAR = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const SVG_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';

  const SORTS = [
    { id: 'newest', label: t('Mais recentes') },
    { id: 'oldest', label: t('Mais antigos') },
    { id: 'size', label: t('Maior tamanho') },
    { id: 'name', label: t('Nome do jogo') }
  ];

  const PAGE_SIZE = 24;

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1).replace('.', isEn() ? '.' : ',')} KB`;
    return `${(n / 1048576).toFixed(1).replace('.', isEn() ? '.' : ',')} MB`;
  }

  function fmtDateTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const mon = String(d.getMonth() + 1).padStart(2, '0');
    const yr = String(d.getFullYear()).slice(-2);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return isEn() ? `${mon}/${day}/${yr} · ${hh}:${mm}` : `${day}/${mon}/${yr} · ${hh}:${mm}`;
  }

  function normTitle(s) {
    return String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function sortItems(items, sortId) {
    const arr = Array.isArray(items) ? items.slice() : [];
    if (sortId === 'oldest') {
      arr.sort((a, b) => (Number(a.mtimeMs) || 0) - (Number(b.mtimeMs) || 0));
    } else if (sortId === 'size') {
      arr.sort((a, b) => (Number(b.sizeBytes) || 0) - (Number(a.sizeBytes) || 0));
    } else if (sortId === 'name') {
      arr.sort((a, b) => String(a.game || '').localeCompare(String(b.game || ''), 'pt-BR', { sensitivity: 'base' }));
    } else {
      arr.sort((a, b) => (Number(b.mtimeMs) || 0) - (Number(a.mtimeMs) || 0));
    }
    return arr;
  }

  function indexPlatforms(ctx) {
    const map = new Map();
    const shelves = (ctx && ctx.getShelves ? ctx.getShelves() : []) || [];
    for (const sh of shelves) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || !g.title) continue;
        const nt = normTitle(g.title);
        if (!nt || map.has(nt)) continue;
        let platId = sh.id;
        if (sh.id === 'pc') {
          const src = String(g.source || 'steam').toLowerCase();
          platId = src === 'xbox' ? 'xboxpc' : (['epic', 'gog', 'ubisoft', 'ea', 'battlenet'].includes(src) ? src : 'steam');
        }
        map.set(nt, { id: platId, shelf: sh, game: g });
      }
    }
    return map;
  }

  function resolvePlatformId(platMap, gameName) {
    const key = normTitle(gameName);
    if (!key || !platMap) return 'pc';
    if (platMap.has(key)) return platMap.get(key).id;
    for (const [k, v] of platMap.entries()) {
      if (k.length >= 4 && (key.includes(k) || k.includes(key))) return v.id;
    }
    return 'pc';
  }

  let st = null;
  let lbLayer = null;
  let cfgLayer = null;
  let toastEl = null;
  let toastT = 0;

  function showToast(msg) {
    if (!msg || !root.document) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = root.document.createElement('div');
      toastEl.className = 'fkcap-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      const mountHost = (st && st.shell && st.shell.modalHost && st.shell.modalHost()) || root.document.body;
      mountHost.appendChild(toastEl);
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

  /* ---- Lightbox nativo ---- */
  function closeLightbox(silent) {
    if (!lbLayer) return;
    const cur = lbLayer;
    lbLayer = null;
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function openLightbox(items, startIdx, opener) {
    if (!st || !st.engine || !items || !items.length) return;
    if (lbLayer) closeLightbox(true);
    let idx = Math.max(0, Math.min(items.length - 1, startIdx));
    let delArmedPath = '';

    const el = root.document.createElement('section');
    el.className = 'fkcap-lb-layer';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Visualizar captura'));
    el.setAttribute('data-fx-hints', 'left:' + t('Anterior') + ';right:' + t('Próxima') + ';ok:' + t('Selecionar') + ';back:' + t('Fechar'));

    const step = delta => {
      if (items.length <= 1) return;
      idx = ((idx + delta) % items.length + items.length) % items.length;
      delArmedPath = '';
      drawLb();
    };

    const onAction = act => {
      if (!lbLayer) return false;
      if (act === 'back') { closeLightbox(); return true; }
      if (act === 'left') { step(-1); return true; }
      if (act === 'right') { step(1); return true; }
      if (act === 'lb') { step(-5); return true; }
      if (act === 'rb') { step(5); return true; }
      if (act === 'ok') {
        const f = st && st.engine && st.engine.focused();
        if (f && el.contains(f) && f.tagName === 'BUTTON') { f.click(); return true; }
        const v = el.querySelector('video');
        if (v) { if (v.paused) v.play().catch(() => {}); else v.pause(); return true; }
      }
      if (st && st.engine) return st.engine.handle(act);
      return false;
    };

    const drawLb = () => {
      const it = items[idx];
      if (!it) return closeLightbox(true);
      const platId = resolvePlatformId(st.platMap, it.game);
      const logo = platLogoOf(platId);
      const winStart = Math.max(0, idx - 6);
      const winEnd = Math.min(items.length, idx + 7);
      const strip = items.slice(winStart, winEnd);
      const armed = delArmedPath === it.path;

      el.innerHTML = `
        <div class="fkcap-lb-backdrop" data-lb-close></div>
        <div class="fkcap-lb-dialog">
          <header class="fkcap-lb-head">
            <div class="fkcap-lb-head-left">
              ${logo ? `<img class="fkcap-plat-logo" src="${esc(logo)}" alt="">` : ''}
              <div style="min-width:0">
                <h2 class="fkcap-lb-title">${esc(it.game)}</h2>
                <div class="fkcap-lb-meta">${esc(fmtDateTime(it.mtimeMs))} · ${esc(fmtBytes(it.sizeBytes))} · <span class="fkcap-lb-counter">${idx + 1} / ${items.length}</span>${it.kind === 'video' ? ' · ' + t('Vídeo') : ''}${it.pending ? ' · ' + t('Pendente') : ''}</div>
              </div>
            </div>
            <div class="fkcap-lb-head-right">
              <button type="button" class="fkcap-lb-icon-btn" data-lb="open" title="${t('Abrir pasta')}" aria-label="${t('Abrir pasta')}" data-fx data-fx-group="lb" data-fx-id="lb-open" data-fx-hints="ok:${t('Abrir pasta')};back:${t('Fechar')}">${SVG_FOLDER}</button>
              <button type="button" class="fkcap-lb-icon-btn danger${armed ? ' danger-arm' : ''}" data-lb="del" title="${armed ? t('Confirmar exclusão') : t('Excluir captura')}" aria-label="${armed ? t('Confirmar exclusão') : t('Excluir captura')}" data-fx data-fx-group="lb" data-fx-id="lb-del" data-fx-hints="ok:${armed ? t('Confirmar exclusão') : t('Excluir captura')};back:${t('Fechar')}">${armed ? SVG_CHECK : SVG_TRASH}</button>
              <button type="button" class="fkcap-lb-icon-btn primary" data-lb-close title="${t('Fechar (Esc / B)')}" aria-label="${t('Fechar')}" data-fx data-fx-group="lb" data-fx-id="lb-close" data-fx-default data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${SVG_CLOSE}</button>
            </div>
          </header>

          <div class="fkcap-lb-stage">
            ${items.length > 1 ? '<button type="button" class="fkcap-lb-nav prev" data-lb="prev" aria-label="' + t('Captura anterior') + '">‹</button>' : ''}
            ${it.kind === 'video'
              ? `<video src="${esc(it.url)}" controls autoplay></video>`
              : `<img src="${esc(it.url)}" alt="${esc(it.game)}">`}
            ${items.length > 1 ? '<button type="button" class="fkcap-lb-nav next" data-lb="next" aria-label="' + t('Próxima captura') + '">›</button>' : ''}
          </div>

          <div class="fkcap-lb-strip">
            ${strip.map((s, offset) => {
              const realIdx = winStart + offset;
              return `<button type="button" class="fkcap-lb-thumb${realIdx === idx ? ' active' : ''}" data-lb-jump="${realIdx}" title="${esc(s.game)}">
                <img src="${esc(s.thumbUrl || s.url)}" alt="" decoding="async">
              </button>`;
            }).join('')}
          </div>
        </div>
      `;

      el.querySelectorAll('[data-lb-close]').forEach(b => b.addEventListener('click', () => closeLightbox()));
      el.querySelectorAll('[data-lb="prev"]').forEach(b => b.addEventListener('click', () => step(-1)));
      el.querySelectorAll('[data-lb="next"]').forEach(b => b.addEventListener('click', () => step(1)));
      el.querySelectorAll('[data-lb-jump]').forEach(b => {
        b.addEventListener('click', () => { idx = Number(b.dataset.lbJump); delArmedPath = ''; drawLb(); });
      });
      const openBtn = el.querySelector('[data-lb="open"]');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          const api = forkApi();
          if (api && api.capturesOpenPath) {
            api.capturesOpenPath(it.path).catch(e => showToast((e && e.message) || t('Não foi possível abrir a pasta.')));
          }
        });
      }
      const delBtn = el.querySelector('[data-lb="del"]');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (delArmedPath !== it.path) {
            delArmedPath = it.path;
            drawLb();
            const again = el.querySelector('[data-lb="del"]');
            if (again && st && st.engine) st.engine.focus(again, 'restore');
            return;
          }
          const api = forkApi();
          if (!api || !api.capturesDelete) return;
          try {
            await api.capturesDelete(it.path);
            items.splice(idx, 1);
            delArmedPath = '';
            showToast(t('Captura de {game} removida.', { game: it.game }));
            if (!items.length) { closeLightbox(true); refresh(true); }
            else { idx = Math.min(idx, items.length - 1); drawLb(); refresh(true); }
          } catch (e) {
            showToast(t('Erro ao excluir: {erro}', { erro: (e && e.message) || e }));
          }
        });
      }
      const activeThumb = el.querySelector('.fkcap-lb-thumb.active');
      if (activeThumb && activeThumb.scrollIntoView) {
        try { activeThumb.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch { /* ignore */ }
      }
    };

    lbLayer = { el, opener: opener || st.engine.focused() };
    modalHostOf().appendChild(el);
    drawLb();
    st.engine.pushLayer(el, onAction, 'captures-lightbox');
    const closeBtn = el.querySelector('[data-fx-default]');
    if (closeBtn) st.engine.focus(closeBtn, 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
  }

  /* ---- Modal de Configurações de Capturas ---- */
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

  async function openConfig(opener) {
    if (!st || !st.engine) return;
    if (cfgLayer) closeConfig(true);
    const api = forkApi();
    let cfgView = 'rules';
    let logs = [];
    if (api && api.capturesGetConfig && !st.config) {
      try { st.config = (await api.capturesGetConfig()) || {}; } catch (e) { console.warn('[fork:console-captures] getConfig failed:', e.message); }
    }
    let vidCfg = {};
    if (api && api.videoGetConfig) {
      try { vidCfg = (await api.videoGetConfig()) || {}; } catch (e) { console.warn('[fork:console-captures] videoGetConfig failed:', e.message); }
    }
    let achCfg = {};
    if (api && api.achievementsList) {
      try {
        const al = await api.achievementsList();
        if (al && al.settings) achCfg = al.settings;
      } catch (e) { console.warn('[fork:console-captures] achSettings load failed:', e.message); }
    }

    const el = root.document.createElement('section');
    el.className = 'fkcap-cfg-layer';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Configurações de capturas'));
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
      const c = st.config || {};
      const chk = (id, label, val) => `
        <label class="fkcap-chk-row">
          <input type="checkbox" id="${id}" ${val ? 'checked' : ''}>
          <span>${label}</span>
        </label>`;

      const bodyHtml = cfgView === 'logs'
        ? `<div class="fkcap-log-box">
            ${logs.length ? logs.map(l => `<div>${esc(l)}</div>`).join('') : '<div>' + t('Nenhum registro no histórico ainda.') + '</div>'}
          </div>`
        : `<div class="fkcap-cfg-card">
            <h3>${t('Pastas e padrões')}</h3>
            <div class="fkcap-field">
              <label for="fkCapSrc">${t('Pastas monitoradas (uma por linha)')}</label>
              <div class="fkcap-field-row">
                <textarea id="fkCapSrc" class="fkcap-textarea">${esc(c.sourceFolders || '')}</textarea>
                <button type="button" class="fkcap-btn" data-cpick="src">+ Pasta</button>
              </div>
            </div>
            <div class="fkcap-field">
              <label for="fkCapDest">${t('Pasta organizada de destino')}</label>
              <div class="fkcap-field-row">
                <input id="fkCapDest" class="fkcap-input" type="text" value="${esc(c.destinationFolder || '')}">
                <button type="button" class="fkcap-btn" data-cpick="dest">${t('Escolher')}</button>
              </div>
            </div>
            <div class="fkcap-field-grid2">
              <div class="fkcap-field">
                <label for="fkCapFolderPat">${t('Subpasta ({Jogo}, {Tipo}, {Ano})')}</label>
                <input id="fkCapFolderPat" class="fkcap-input" type="text" value="${esc(c.folderPattern || '{Jogo}\\{Tipo}')}">
              </div>
              <div class="fkcap-field">
                <label for="fkCapFilePat">${t('Arquivo ({Jogo}, {Data}, {Hora})')}</label>
                <input id="fkCapFilePat" class="fkcap-input" type="text" value="${esc(c.filePattern || '{Jogo}_{Data}_{Hora}')}">
              </div>
            </div>
            <div class="fkcap-field-grid2">
              <div class="fkcap-field">
                <label for="fkCapImgExt">${t('Extensões de imagem')}</label>
                <input id="fkCapImgExt" class="fkcap-input" type="text" value="${esc(c.imageExtensions || '.png,.jpg,.jpeg,.bmp,.webp')}">
              </div>
              <div class="fkcap-field">
                <label for="fkCapVidExt">${t('Extensões de vídeo')}</label>
                <input id="fkCapVidExt" class="fkcap-input" type="text" value="${esc(c.videoExtensions || '.mp4,.mkv,.wmv,.mov')}">
              </div>
            </div>
            <div class="fkcap-field">
              <label for="fkCapAliases">${t('Apelidos de jogos (Prefixo = Nome Oficial)')}</label>
              <textarea id="fkCapAliases" class="fkcap-textarea">${esc(c.nameAliases || '')}</textarea>
            </div>
          </div>

          <div class="fkcap-cfg-card">
            <h3>${t('Regras, atalho e automação')}</h3>
            <div class="fkcap-field-grid3">
              <div class="fkcap-field">
                <label for="fkCapDelay">${t('Delay pós-jogo (s)')}</label>
                <input id="fkCapDelay" class="fkcap-input" type="number" min="0" max="300" value="${Number(c.delaySeconds ?? 15)}">
              </div>
              <div class="fkcap-field">
                <label for="fkCapTol">${t('Tolerância (min)')}</label>
                <input id="fkCapTol" class="fkcap-input" type="number" min="0" max="180" value="${Number(c.toleranceMinutes ?? 10)}">
              </div>
              <div class="fkcap-field">
                <label for="fkCapAutoInt">${t('Auto-print (min)')}</label>
                <input id="fkCapAutoInt" class="fkcap-input" type="number" min="1" max="240" value="${Number(c.screenshotIntervalMinutes ?? 30)}">
              </div>
              <div class="fkcap-field">
                <label for="fkCapAutoRepInt">${t('Auto-clipe 30s (min)')}</label>
                <input id="fkCapAutoRepInt" class="fkcap-input" type="number" min="5" max="240" value="${Number(vidCfg.autoReplayIntervalMinutes ?? 30)}">
              </div>
            </div>
            <div class="fkcap-field">
              <label for="fkCapHkKey">${t('Tecla de atalho global (Ctrl/Shift/Alt + Tecla)')}</label>
              <div class="fkcap-field-row" style="flex-wrap:wrap;align-items:center">
                ${chk('fkCapHkEn', 'Ativo', c.hotkeyEnabled !== false)}
                ${chk('fkCapHkCtrl', 'Ctrl', c.hotkeyCtrl !== false)}
                ${chk('fkCapHkAlt', 'Alt', !!c.hotkeyAlt)}
                ${chk('fkCapHkShift', 'Shift', c.hotkeyShift !== false)}
                <input id="fkCapHkKey" class="fkcap-input" type="text" value="${esc(c.hotkeyKey || 'F12')}" style="width:76px;text-transform:uppercase">
              </div>
            </div>
            <div class="fkcap-field">
              <label for="fkCapRecHkKey">${t('Atalho global de gravação (gravar/parar)')}</label>
              <div class="fkcap-field-row" style="flex-wrap:wrap;align-items:center">
                ${chk('fkCapRecHkEn', 'Ativo', vidCfg.recordHotkeyEnabled !== false)}
                ${chk('fkCapRecHkCtrl', 'Ctrl', vidCfg.recordHotkeyCtrl !== false)}
                ${chk('fkCapRecHkAlt', 'Alt', !!vidCfg.recordHotkeyAlt)}
                ${chk('fkCapRecHkShift', 'Shift', vidCfg.recordHotkeyShift !== false)}
                <input id="fkCapRecHkKey" class="fkcap-input" type="text" value="${esc(vidCfg.recordHotkeyKey || 'F11')}" style="width:76px;text-transform:uppercase">
              </div>
            </div>
            <div class="fkcap-field">
              <label for="fkCapRepHkKey">${t('Atalho global salvar últimos 30s')}</label>
              <div class="fkcap-field-row" style="flex-wrap:wrap;align-items:center">
                ${chk('fkCapRepHkEn', 'Ativo', vidCfg.replayHotkeyEnabled !== false)}
                ${chk('fkCapRepHkCtrl', 'Ctrl', vidCfg.replayHotkeyCtrl !== false)}
                ${chk('fkCapRepHkAlt', 'Alt', !!vidCfg.replayHotkeyAlt)}
                ${chk('fkCapRepHkShift', 'Shift', vidCfg.replayHotkeyShift !== false)}
                <input id="fkCapRepHkKey" class="fkcap-input" type="text" value="${esc(vidCfg.replayHotkeyKey || 'F10')}" style="width:76px;text-transform:uppercase">
              </div>
            </div>
            <div class="fkcap-chk-list">
              ${chk('fkCapMove', t('Mover arquivos ao organizar (desmarcado = copiar)'), c.moveFiles !== false)}
              ${chk('fkCapOrgAfter', t('Organizar automaticamente ao fechar um jogo'), c.organizeAfterGame !== false)}
              ${chk('fkCapOrgStart', t('Organizar automaticamente ao iniciar o Orbitals'), c.organizeOnStartup !== false)}
              ${chk('fkCapMatchSess', t('Associar automaticamente pela sessão ativa'), c.matchBySession !== false)}
              ${chk('fkCapMatchPref', t('Associar pelo prefixo do arquivo e apelidos'), c.matchByPrefix !== false)}
              ${chk('fkCapMatchLib', t('Associar por título na biblioteca'), c.matchByLibrary !== false)}
              ${chk('fkCapFallback', t('Usar prefixo limpo do arquivo como fallback'), c.fallbackToFileName !== false)}
              ${chk('fkCapAutoCap', t('Auto-print periódico enquanto joga'), !!c.autoCaptureEnabled)}
              ${chk('fkCapAutoRep', t('Auto-clipe de 30s periódico enquanto joga'), !!vidCfg.autoReplayEnabled)}
              ${chk('fkCapAchShot', t('Print automático ao desbloquear conquista'), !!achCfg.screenshotOnAchievement)}
              ${chk('fkCapAchClip', t('Clipe dos últimos 30s ao desbloquear conquista'), !!achCfg.clipOnAchievement)}
              ${chk('fkCapSub', t('Incluir subpastas na galeria'), c.galleryIncludeSubfolders !== false)}
              ${chk('fkCapLog', t('Gravar histórico em captures.log'), c.writeLog !== false)}
            </div>
          </div>`;

      el.innerHTML = `
        <div class="fkcap-lb-backdrop" data-cfg-close></div>
        <div class="fkcap-cfg-sheet">
          <header class="fkcap-cfg-head">
            <h2>${t('Configurações de capturas')}</h2>
            <button type="button" class="fkcap-btn" data-cfg-close data-fx data-fx-group="cfg" data-fx-id="cfg-close" data-fx-default>${t('Fechar')}</button>
          </header>
          <div class="fkcap-subtabs">
            <button type="button" class="fkcap-subtab${cfgView === 'rules' ? ' sel' : ''}" data-cfgview="rules" data-fx data-fx-group="cfg" data-fx-id="cfg-tab-rules">${t('Regras e pastas')}</button>
            <button type="button" class="fkcap-subtab${cfgView === 'logs' ? ' sel' : ''}" data-cfgview="logs" data-fx data-fx-group="cfg" data-fx-id="cfg-tab-logs">${t('Histórico / Log')}</button>
          </div>
          <div class="fkcap-cfg-body">${bodyHtml}</div>
          <footer class="fkcap-cfg-foot">
            <button type="button" class="fkcap-btn" data-cfg-close data-fx data-fx-group="cfg" data-fx-id="cfg-cancel">${t('Cancelar')}</button>
            ${cfgView === 'rules'
              ? '<button type="button" class="fkcap-btn primary" data-cfg-save data-fx data-fx-group="cfg" data-fx-id="cfg-save">' + t('Salvar configurações') + '</button>'
              : '<button type="button" class="fkcap-btn" data-cfg-reload-logs data-fx data-fx-group="cfg" data-fx-id="cfg-reload">' + t('Atualizar log') + '</button>'}
          </footer>
        </div>
      `;

      el.querySelectorAll('[data-cfg-close]').forEach(b => b.addEventListener('click', () => closeConfig()));
      el.querySelectorAll('[data-cfgview]').forEach(b => {
        b.addEventListener('click', async () => {
          cfgView = b.dataset.cfgview;
          if (cfgView === 'logs' && api && api.capturesLogs) {
            try {
              const r = await api.capturesLogs();
              logs = (r && Array.isArray(r.lines)) ? r.lines : [];
            } catch (e) { console.warn('[fork:console-captures] logs failed:', e.message); }
          }
          drawCfg();
        });
      });
      const reloadLogsBtn = el.querySelector('[data-cfg-reload-logs]');
      if (reloadLogsBtn) {
        reloadLogsBtn.addEventListener('click', async () => {
          if (api && api.capturesLogs) {
            try {
              const r = await api.capturesLogs();
              logs = (r && Array.isArray(r.lines)) ? r.lines : [];
              drawCfg();
              showToast(t('Histórico atualizado.'));
            } catch (e) { showToast(t('Não foi possível atualizar o histórico.')); }
          }
        });
      }
      el.querySelectorAll('[data-cpick]').forEach(b => {
        b.addEventListener('click', async () => {
          if (!api || !api.capturesPickFolder) return;
          const kind = b.dataset.cpick;
          const r = await api.capturesPickFolder(kind === 'dest' ? t('Escolher pasta de destino organizada') : t('Adicionar pasta de origem de capturas'));
          if (!r || !r.ok || !r.path) return;
          if (kind === 'dest') {
            const inp = el.querySelector('#fkCapDest');
            if (inp) inp.value = r.path;
          } else {
            const ta = el.querySelector('#fkCapSrc');
            if (ta) ta.value = ta.value.trim() ? `${ta.value.trim()}\n${r.path}` : r.path;
          }
        });
      });
      const saveBtn = el.querySelector('[data-cfg-save]');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          if (!api || !api.capturesSaveConfig) return;
          const val = id => { const n = el.querySelector(id); return n ? n.value.trim() : ''; };
          const chkVal = id => { const n = el.querySelector(id); return !!(n && n.checked); };
          const patch = {
            sourceFolders: val('#fkCapSrc'),
            destinationFolder: val('#fkCapDest'),
            folderPattern: val('#fkCapFolderPat') || '{Jogo}\\{Tipo}',
            filePattern: val('#fkCapFilePat') || '{Jogo}_{Data}_{Hora}',
            imageExtensions: val('#fkCapImgExt'),
            videoExtensions: val('#fkCapVidExt'),
            nameAliases: val('#fkCapAliases'),
            delaySeconds: Number(val('#fkCapDelay')) || 0,
            toleranceMinutes: Number(val('#fkCapTol')) || 0,
            screenshotIntervalMinutes: Number(val('#fkCapAutoInt')) || 30,
            hotkeyEnabled: chkVal('#fkCapHkEn'),
            hotkeyCtrl: chkVal('#fkCapHkCtrl'),
            hotkeyAlt: chkVal('#fkCapHkAlt'),
            hotkeyShift: chkVal('#fkCapHkShift'),
            hotkeyKey: val('#fkCapHkKey').toUpperCase() || 'F12',
            moveFiles: chkVal('#fkCapMove'),
            organizeAfterGame: chkVal('#fkCapOrgAfter'),
            organizeOnStartup: chkVal('#fkCapOrgStart'),
            matchBySession: chkVal('#fkCapMatchSess'),
            matchByPrefix: chkVal('#fkCapMatchPref'),
            matchByLibrary: chkVal('#fkCapMatchLib'),
            fallbackToFileName: chkVal('#fkCapFallback'),
            autoCaptureEnabled: chkVal('#fkCapAutoCap'),
            galleryIncludeSubfolders: chkVal('#fkCapSub'),
            writeLog: chkVal('#fkCapLog')
          };
          try {
            const res = await api.capturesSaveConfig(patch);
            st.config = (res && res.config) || patch;
            if (api.videoSaveConfig) {
              await api.videoSaveConfig({
                recordHotkeyEnabled: chkVal('#fkCapRecHkEn'),
                recordHotkeyCtrl: chkVal('#fkCapRecHkCtrl'),
                recordHotkeyAlt: chkVal('#fkCapRecHkAlt'),
                recordHotkeyShift: chkVal('#fkCapRecHkShift'),
                recordHotkeyKey: val('#fkCapRecHkKey').toUpperCase() || 'F11',
                replayHotkeyEnabled: chkVal('#fkCapRepHkEn'),
                replayHotkeyCtrl: chkVal('#fkCapRepHkCtrl'),
                replayHotkeyAlt: chkVal('#fkCapRepHkAlt'),
                replayHotkeyShift: chkVal('#fkCapRepHkShift'),
                replayHotkeyKey: val('#fkCapRepHkKey').toUpperCase() || 'F10',
                autoReplayEnabled: chkVal('#fkCapAutoRep'),
                autoReplayIntervalMinutes: Number(val('#fkCapAutoRepInt')) || 30
              }).catch(() => {});
            }
            if (api.achievementsSaveSettings) {
              await api.achievementsSaveSettings({
                screenshotOnAchievement: chkVal('#fkCapAchShot'),
                clipOnAchievement: chkVal('#fkCapAchClip')
              }).catch(() => {});
            }
            closeConfig(true);
            showToast(t('Configurações de captura salvas.'));
            refresh(true);
          } catch (e) {
            showToast((e && e.message) || t('Não foi possível salvar as configurações.'));
          }
        });
      }
    };

    cfgLayer = { el, opener: opener || st.engine.focused() };
    modalHostOf().appendChild(el);
    drawCfg();
    st.engine.pushLayer(el, onAction, 'captures-config');
    const closeBtn = el.querySelector('[data-fx-default]');
    if (closeBtn) st.engine.focus(closeBtn, 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
  }

  /* ---- Render principal ---- */
  // [FORK] Video length on the card: read only the video's header (preload="metadata"), two at a time, for the
  // cards on the current page; remembered per file and date so paging back costs nothing.
  const durCache = new Map();
  let durQueue = [];
  let durRunning = 0;
  const durKey = it => `${it.path || it.url}|${it.mtimeMs || 0}`;
  function fmtClock(sec) {
    const ts = Math.round(sec);
    const h = Math.floor(ts / 3600), m = Math.floor((ts % 3600) / 60), s = ts % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  function durLabel(it) {
    const v = durCache.get(durKey(it));
    return v > 0 ? fmtClock(v) : '';
  }
  function readDuration(url) {
    return new Promise(resolve => {
      const v = root.document.createElement('video');
      let done = false;
      const end = sec => { if (done) return; done = true; clearTimeout(timer); v.removeAttribute('src'); v.load(); resolve(sec); };
      const timer = setTimeout(() => end(0), 8000);
      v.preload = 'metadata';
      v.muted = true;
      v.addEventListener('loadedmetadata', () => end(Number.isFinite(v.duration) ? v.duration : 0), { once: true });
      v.addEventListener('error', () => end(0), { once: true });
      v.src = url;
    });
  }
  function pumpDurations() {
    while (durRunning < 2 && durQueue.length) {
      const { it, i, owner } = durQueue.shift();
      durRunning++;
      readDuration(it.url).then(sec => {
        durRunning--;
        durCache.set(durKey(it), sec);
        if (st === owner && sec > 0) {
          const pill = st.host.querySelector(`[data-cap-dur="${i}"] span`);
          if (pill && st.visibleItems[i] === it) pill.textContent = fmtClock(sec);
        }
        pumpDurations();
      });
    }
  }
  function fillDurations() {
    const owner = st;
    durQueue = (st.visibleItems || []).map((it, i) => ({ it, i, owner }))
      .filter(x => x.it.kind === 'video' && x.it.url && !durCache.has(durKey(x.it)));
    pumpDurations();
  }

  function render(restoreFxId) {
    if (!st || !st.host) return;
    const g = st.gallery || { games: [], items: [], totalCount: 0, totalImages: 0, totalVideos: 0, totalFiltered: 0, page: 1, totalPages: 1, pageSize: PAGE_SIZE, pendingCount: 0, root: '' };
    const items = sortItems(g.items || [], st.query.sort);
    st.visibleItems = items;
    const gamesList = g.games || [];
    const pend = Number(g.pendingCount) || 0;
    const totalCount = Number(g.totalCount) || 0;
    const totalImages = Number(g.totalImages) || 0;
    const totalVideos = Number(g.totalVideos) || 0;
    const totalFiltered = Number(g.totalFiltered) || 0;
    const page = Number(g.page) || 1;
    const totalPages = Math.max(1, Number(g.totalPages) || 1);
    const curSort = SORTS.find(x => x.id === st.query.sort) || SORTS[0];
    const curGameLabel = st.query.game || t('Todos ({n})', { n: gamesList.length });

    const scopes = [
      { id: 'all', label: t('Tudo'), count: totalCount },
      { id: 'image', label: 'Prints', count: totalImages },
      { id: 'video', label: t('Vídeos'), count: totalVideos }
    ];

    const gridHtml = items.length
      ? `<section class="fkcap-grid" aria-label="${t('Galeria de capturas')}">
          ${items.map((it, i) => {
            const platId = resolvePlatformId(st.platMap, it.game);
            const logo = platLogoOf(platId);
            return `<button type="button" class="fkcap-card" data-cap-i="${i}" data-fx data-fx-group="content" data-fx-id="cap-card-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Abrir captura')};back:${t('Início')}">
              <div class="fkcap-thumb">
                <img src="${esc(it.thumbUrl || it.url)}" alt="" loading="lazy" decoding="async">
                ${it.pending ? '<span class="fkcap-pend-pill">' + t('Pendente') + '</span>' : ''}
                ${it.kind === 'video' ? `<div class="fkcap-play-center"><span class="fkcap-play-circle" aria-hidden="true">${SVG_PLAY}</span></div><span class="fkcap-vid-pill" data-cap-dur="${i}">${SVG_PLAY}<span>${esc(durLabel(it) || t('Vídeo'))}</span></span>` : ''}
              </div>
              <div class="fkcap-meta">
                <div class="fkcap-title-row">
                  ${logo ? `<img class="fkcap-plat-logo" src="${esc(logo)}" alt="">` : ''}
                  <div class="fkcap-name" title="${esc(it.game)}">${esc(it.game)}</div>
                </div>
                <div class="fkcap-sub">
                  <span>${esc(fmtDateTime(it.mtimeMs))}</span>
                  <span class="dot">·</span>
                  <span>${esc(fmtBytes(it.sizeBytes))}</span>
                </div>
              </div>
            </button>`;
          }).join('')}
        </section>`
      : (st.loading
        ? `<div class="fkcap-empty">
          <span class="fkcap-empty-ico">${ico('camera')}</span>
          <h2>${t('Indexando suas capturas…')}</h2>
          <p>${t('Lendo as pastas configuradas no Orbitals.')}</p>
        </div>`
        : emptyUi({ icon: 'camera', title: t('Nenhuma captura encontrada'), text: t('Ajuste os filtros acima ou capture uma imagem agora.') }, '<div class="fkcap-empty"><h2>' + t('Nenhuma captura encontrada') + '</h2></div>'));

    const startIdx = totalFiltered ? (page - 1) * PAGE_SIZE + 1 : 0;
    const endIdx = Math.min(totalFiltered, startIdx + items.length - 1);
    const pagerHtml = totalPages > 1
      ? `<footer class="fkcap-pager">
          <span>${t('Exibindo {de}–{ate} de {total} capturas · Página {page} de {pages}', { de: startIdx.toLocaleString(loc()), ate: endIdx.toLocaleString(loc()), total: totalFiltered.toLocaleString(loc()), page, pages: totalPages })}</span>
          <div class="fkcap-pager-btns">
            <button type="button" class="fkcap-btn" data-cap-page="${page - 1}" data-fx data-fx-group="content" data-fx-id="cap-prev"${page <= 1 ? ' disabled' : ''} data-fx-hints="ok:${t('Página anterior')};back:${t('Início')}">${t('Anterior')}</button>
            <button type="button" class="fkcap-btn" data-cap-page="${page + 1}" data-fx data-fx-group="content" data-fx-id="cap-next"${page >= totalPages ? ' disabled' : ''} data-fx-hints="ok:${t('Próxima página')};back:${t('Início')}">${t('Próxima')}</button>
          </div>
        </footer>`
      : '';

    st.host.innerHTML = `<div class="fkcap-scroll"><div class="fkcap-inner">
      <section class="fkcap-summary" aria-label="${t('Resumo de capturas')}">
        <div class="fkcap-sum-left">
          <div class="fkcap-sum-emblem" aria-hidden="true">${ico('camera')}</div>
          <div class="fkcap-sum-copy">
            <div class="fkcap-sum-num-row">
              <span class="fkcap-sum-val">${totalCount.toLocaleString(loc())}</span>
              <span class="fkcap-sum-unit">${totalCount === 1 ? t('captura') : t('capturas')}</span>
            </div>
            <div class="fkcap-sum-sub">
              <span class="fkcap-sum-meta" aria-label="${t({ one: '1 jogo com capturas', other: '{n} jogos com capturas' }, { n: gamesList.length })}">
                ${ico('game')}<strong>${gamesList.length.toLocaleString(loc())}</strong>
              </span>
              <span class="dot">·</span>
              <span class="fkcap-sum-meta">
                ${pend > 0 ? `<span class="fkcap-pend-dot" aria-hidden="true"></span><span><strong>${pend.toLocaleString(loc())}</strong> ${pend === 1 ? t('pendente') : t('pendentes')}</span>` : '<span>' + t('Tudo organizado') + '</span>'}
              </span>
            </div>
          </div>
        </div>

        <div class="fkcap-actions">
          <button type="button" class="fkcap-btn" data-cap-act="capture" data-fx data-fx-group="content" data-fx-id="cap-capture" data-fx-hints="ok:${t('Capturar tela')};back:${t('Início')}">${ico('camera')}${t('Capturar')}</button>
          <button type="button" class="fkcap-btn" data-cap-act="organize" data-fx data-fx-group="content" data-fx-id="cap-organize" data-fx-hints="ok:${t('Organizar capturas')};back:${t('Início')}">${t('Organizar')}${pend > 0 ? `<span class="fkcap-badge-num">${pend}</span>` : ''}</button>
          <span class="fkcap-btn-sep" aria-hidden="true"></span>
          <button type="button" class="fkcap-btn icon-only" data-cap-act="openDest" data-fx data-fx-group="content" data-fx-id="cap-folder" aria-label="${t('Abrir pasta organizada')}" title="${t('Abrir pasta organizada')}" data-fx-hints="ok:${t('Abrir pasta')};back:${t('Início')}">${SVG_FOLDER}</button>
          <button type="button" class="fkcap-btn icon-only${st.loading ? ' is-spinning' : ''}" data-cap-act="refresh" data-fx data-fx-group="content" data-fx-id="cap-refresh" aria-label="${t('Atualizar galeria')}" title="${t('Atualizar galeria')}" data-fx-hints="ok:${t('Atualizar')};back:${t('Início')}">${SVG_SYNC}</button>
          <button type="button" class="fkcap-btn icon-only" data-cap-act="settings" data-fx data-fx-group="content" data-fx-id="cap-settings" aria-label="${t('Configurações de capturas')}" title="${t('Configurações de capturas')}" data-fx-hints="ok:${t('Configurações')};back:${t('Início')}">${SVG_GEAR}</button>
        </div>
      </section>

      <section class="fkcap-filters" aria-label="${t('Filtros da galeria')}">
        <div class="fkcap-scopes">
          ${scopes.map(sc => `<button type="button" class="fkcap-pill${st.query.kind === sc.id ? ' sel' : ''}" data-cap-kind="${sc.id}" data-fx data-fx-group="content" data-fx-id="cap-kind-${sc.id}" aria-pressed="${st.query.kind === sc.id ? 'true' : 'false'}" data-fx-hints="ok:${t('Filtrar')};back:${t('Início')}">${sc.label} <span class="cnt">${sc.count.toLocaleString(loc())}</span></button>`).join('')}
        </div>
        <div class="fkcap-controls">
          <label class="fkcap-search">
            ${ico('search')}
            <input type="search" class="fkcap-search-input" data-cap-search data-fx data-fx-group="content" data-fx-id="cap-search" value="${esc(st.query.search)}" placeholder="${t('Filtrar jogo…')}" autocomplete="off" data-fx-hints="ok:${t('Digitar busca')};back:${t('Início')}">
          </label>
          <button type="button" class="fkcap-chip" data-cap-game data-fx data-fx-group="content" data-fx-id="cap-game" data-fx-hints="ok:${t('Alternar jogo')};back:${t('Início')}"><span class="lbl">${t('Jogo:')}</span> <span class="val">${esc(curGameLabel)}</span></button>
          <button type="button" class="fkcap-chip" data-cap-sort data-fx data-fx-group="content" data-fx-id="cap-sort" data-fx-hints="ok:${t('Alternar ordenação')};back:${t('Início')}"><span class="lbl">${t('Ordenar:')}</span> <span class="val">${esc(curSort.label)}</span></button>
        </div>
      </section>

      ${gridHtml}
      ${pagerHtml}
    </div></div>`;

    bindDom();

    if (restoreFxId && st.engine) {
      const target = st.host.querySelector(`[data-fx-id="${restoreFxId}"]`) || st.host.querySelector('[data-fx-default]');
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
    st.host.querySelectorAll('[data-cap-kind]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        st.query.kind = btn.getAttribute('data-cap-kind') || 'all';
        st.query.page = 1;
        refresh(false, btn.getAttribute('data-fx-id'));
      });
    });

    const searchInput = st.host.querySelector('[data-cap-search]');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        if (!st) return;
        st.query.search = searchInput.value;
        st.query.page = 1;
        clearTimeout(st.searchT);
        st.searchT = setTimeout(() => refresh(false, 'cap-search'), 200);
      });
    }

    const gameBtn = st.host.querySelector('[data-cap-game]');
    if (gameBtn) {
      gameBtn.addEventListener('click', () => {
        if (!st) return;
        const names = ['', ...((st.gallery && st.gallery.games) || []).map(x => x.name)];
        const idx = names.indexOf(st.query.game);
        st.query.game = names[(idx + 1) % names.length];
        st.query.page = 1;
        refresh(false, 'cap-game');
      });
    }

    const sortBtn = st.host.querySelector('[data-cap-sort]');
    if (sortBtn) {
      sortBtn.addEventListener('click', () => {
        if (!st) return;
        const idx = SORTS.findIndex(x => x.id === st.query.sort);
        st.query.sort = SORTS[(idx + 1) % SORTS.length].id;
        render('cap-sort');
      });
    }

    fillDurations();

    st.host.querySelectorAll('[data-cap-i]').forEach(card => {
      card.addEventListener('click', () => {
        if (!st) return;
        openLightbox(st.visibleItems.slice(), Number(card.getAttribute('data-cap-i')), card);
      });
    });

    st.host.querySelectorAll('[data-cap-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!st) return;
        const p = Number(btn.getAttribute('data-cap-page'));
        if (p && p !== st.query.page) {
          st.query.page = p;
          const sc = st.host.querySelector('.fkcap-scroll');
          if (sc) sc.scrollTop = 0;
          refresh(false, 'cap-card-0');
        }
      });
    });

    st.host.querySelectorAll('[data-cap-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!st) return;
        const act = btn.getAttribute('data-cap-act');
        const api = forkApi();
        if (act === 'settings') { openConfig(btn); return; }
        if (!api) return;
        if (act === 'refresh') {
          showToast(t('Galeria atualizada.'));
          refresh(true, 'cap-refresh');
          return;
        }
        if (act === 'openDest') {
          const dest = (st.config && st.config.destinationFolder) || (st.gallery && st.gallery.root);
          if (dest && api.capturesOpenPath) {
            api.capturesOpenPath(dest).catch(e => showToast((e && e.message) || t('Não foi possível abrir a pasta.')));
          }
          return;
        }
        if (act === 'capture') {
          showToast(t('Capturando tela…'));
          try {
            const r = await api.capturesCaptureNow();
            showToast(r && r.ok ? t('Captura salva na galeria.') : t('Não foi possível capturar.'));
          } catch (e) {
            showToast(t('Erro na captura: {erro}', { erro: (e && e.message) || e }));
          }
          refresh(true, 'cap-capture');
          return;
        }
        if (act === 'organize') {
          showToast(t('Organizando capturas…'));
          try {
            const r = await api.capturesOrganizeNow();
            showToast(r && r.ok ? t('Organização concluída: {moved} movido(s), {skipped} ignorado(s).', { moved: r.moved, skipped: r.skipped }) : (r && r.error) || t('Erro ao organizar.'));
          } catch (e) {
            showToast(t('Erro ao organizar: {erro}', { erro: (e && e.message) || e }));
          }
          refresh(true, 'cap-organize');
        }
      });
    });
  }

  async function refresh(forceDisk, restoreFxId) {
    if (!st) return;
    const api = forkApi();
    if (!api || !api.capturesGallery) { render(restoreFxId); return; }
    const reqId = ++st.reqId;
    st.loading = true;
    try {
      const [cfg, gal] = await Promise.all([
        !st.config && api.capturesGetConfig ? api.capturesGetConfig() : Promise.resolve(st.config),
        api.capturesGallery({
          game: st.query.game,
          kind: st.query.kind,
          search: st.query.search,
          page: st.query.page,
          pageSize: PAGE_SIZE,
          force: !!forceDisk
        })
      ]);
      if (!st || st.reqId !== reqId) return;
      st.config = cfg || st.config || {};
      if (gal) {
        st.gallery = gal;
        st.query.page = gal.page || 1;
      }
    } catch (e) {
      console.warn('[fork:console-captures] gallery load failed:', e && e.message);
      showToast(t('Falha ao carregar a galeria.'));
    }
    if (!st || st.reqId !== reqId) return;
    st.loading = false;
    render(restoreFxId);
  }

  function mount(host, ctx, shell, engine) {
    unmount();
    st = {
      host, ctx, shell, engine,
      platMap: indexPlatforms(ctx),
      query: { game: '', kind: 'all', search: '', sort: 'newest', page: 1 },
      gallery: null,
      config: null,
      visibleItems: [],
      loading: true,
      reqId: 0,
      searchT: 0,
      offChanged: null
    };
    render();
    refresh(false);
    if (root.FORK_HUB && root.FORK_HUB.mountOnboardingTip) root.FORK_HUB.mountOnboardingTip(host, 'captures');
    const api = forkApi();
    if (api && api.onCapturesChanged) {
      st.offChanged = api.onCapturesChanged(() => {
        if (st && st.host && st.host.isConnected) refresh(true);
      });
    }
  }

  function unmount() {
    closeLightbox(true);
    closeConfig(true);
    if (st) {
      clearTimeout(st.searchT);
      if (typeof st.offChanged === 'function') st.offChanged();
    }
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
    if (engine.handle(act)) return true;
    if (act === 'up') return 'bar';
    return false;
  }

  const apiObj = {
    mount, unmount, handleAction,
    fmtBytes, fmtDateTime, sortItems, resolvePlatformId
  };
  root.FORK_CONSOLE_CAPTURES = apiObj;
  if (typeof module !== 'undefined' && module.exports) module.exports = apiObj;
})(typeof window !== 'undefined' ? window : globalThis);
