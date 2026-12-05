'use strict';
// [FORK] Capturas & Organizador UI — Ultra-clean single-toolbar paginated gallery,
// real video thumbnails, platform logo per game, auto-dismissing toast feedback,
// cinematic Lightbox with filmstrip & controller nav, and Config + Logs inside Configurações.

window.FORK_CAPTURES = (() => {
  const esc = window.FORK_ESC; // [FORK] util/esc.js, loaded first
  const fmtDt = ms => window.FORK_ACTIVITY ? window.FORK_ACTIVITY.fmtDateTime(ms) : '';
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;

  const KNOWN_LOGOS = new Set([
    'pc', 'steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'battlenet',
    'ps5', 'ps4', 'ps3', 'ps2', 'psx', 'psp', 'sw', 'sw2',
    'x360', 'xbox', 'gc', 'wii', 'wiiu', 'n3ds', 'n64', 'gba',
    'gb', 'gbc', 'nds', 'snes', 'nes', 'mastersystem', 'megadrive',
    'dreamcast', 'saturn', 'arcade', 'media'
  ]);

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(1)} MB`;
  }

  function normTitle(s) {
    return String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  let platLookupCache = { at: 0, map: new Map() };
  function resolvePlatformForGame(gameName) {
    const now = Date.now();
    if (now - platLookupCache.at > 15000) {
      const map = new Map();
      const shelves = (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getShelves ? window.BS_FORK_BRIDGE.getShelves() : []) || [];
      for (const sh of shelves) {
        if (!sh || sh.id === 'home' || !Array.isArray(sh.games)) continue;
        for (const g of sh.games) {
          if (!g || !g.title) continue;
          const nt = normTitle(g.title);
          if (!nt) continue;
          let platId = sh.id;
          let platLabel = sh.name || sh.id.toUpperCase();
          if (sh.id === 'pc') {
            const src = String(g.source || 'steam').toLowerCase();
            if (src === 'epic') { platId = 'epic'; platLabel = 'Epic Games'; }
            else if (src === 'gog') { platId = 'gog'; platLabel = 'GOG'; }
            else if (src === 'ubisoft') { platId = 'ubisoft'; platLabel = 'Ubisoft'; }
            else if (src === 'ea') { platId = 'ea'; platLabel = 'EA App'; }
            else if (src === 'xbox') { platId = 'xboxpc'; platLabel = 'Xbox PC'; }
            else { platId = 'steam'; platLabel = 'Steam'; }
          }
          if (!map.has(nt)) map.set(nt, { id: platId, label: platLabel });
        }
      }
      platLookupCache = { at: now, map };
    }

    const key = normTitle(gameName);
    if (!key) return { id: 'pc', label: 'PC' };
    if (platLookupCache.map.has(key)) return platLookupCache.map.get(key);
    // Fuzzy prefix match for truncated folder names
    for (const [k, v] of platLookupCache.map.entries()) {
      if (k.length >= 4 && (key.includes(k) || k.includes(key))) return v;
    }
    return { id: 'pc', label: 'PC' };
  }

  function platformIconHtml(plat) {
    if (plat && KNOWN_LOGOS.has(plat.id)) {
      return `<img class="fk-cap-plogo" src="fork/logos/${esc(plat.id)}.png" alt="${esc(plat.label)}" title="${esc(plat.label)}">`;
    }
    if (plat && plat.id === 'local') {
      return `<img class="fk-cap-plogo" src="fork/logos/local.svg" alt="Jogos Locais" title="Jogos Locais">`;
    }
    return `<span class="fk-cap-pbadge" title="${esc((plat && plat.label) || 'PC')}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></span>`;
  }

  let toastTimer = 0;
  function showToast(msg) {
    if (!msg) return;
    let el = document.getElementById('fkCapToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fkCapToast';
      el.className = 'fk-cap-toast';
      el.addEventListener('click', () => el.classList.remove('show'));
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); }, 3500);
  }

  let state = {
    subTab: 'gallery', // 'gallery' | 'config'
    cfgView: 'rules', // inside config: 'rules' | 'logs'
    filterGame: '',
    filterKind: 'all', // 'all' | 'image' | 'video'
    search: '',
    page: 1,
    pageSize: 36,
    gallery: null,
    config: null,
    achSettings: null,
    logs: [],
    loading: false
  };

  let hostEl = null;
  let modalEl = null;
  let searchTimer = 0;

  async function refreshAll(forceDisk = false, needConfig = false) {
    const f = api();
    if (!f || !f.capturesGetConfig) return;
    state.loading = true;
    try {
      const [cfg, achRes, gal, logsRes] = await Promise.all([
        (needConfig || !state.config) ? f.capturesGetConfig() : Promise.resolve(state.config),
        (needConfig || !state.achSettings) && f.achievementsList ? f.achievementsList().catch(() => null) : Promise.resolve(null),
        f.capturesGallery({
          game: state.filterGame,
          kind: state.filterKind,
          search: state.search,
          page: state.page,
          pageSize: state.pageSize,
          force: forceDisk
        }),
        (state.subTab === 'config' && state.cfgView === 'logs') ? f.capturesLogs() : Promise.resolve(null)
      ]);
      state.config = cfg || {};
      if (achRes && achRes.settings) state.achSettings = achRes.settings;
      if (gal) {
        state.gallery = gal;
        state.page = gal.page || 1;
      }
      if (logsRes && Array.isArray(logsRes.lines)) state.logs = logsRes.lines;
    } catch (e) { console.warn('[fork:captures] gallery load failed:', e); showToast((e && e.message) || 'Falha ao carregar a galeria.'); }
    state.loading = false;
    rerenderCurrent();
  }

  function scrollContainerTop() {
    if (modalEl && document.body.contains(modalEl)) {
      const body = modalEl.querySelector('.fk-modal-body');
      if (body) body.scrollTop = 0;
    }
    if (hostEl && document.body.contains(hostEl)) {
      hostEl.scrollTop = 0;
    }
  }

  function rerenderCurrent() {
    if (modalEl && document.body.contains(modalEl)) {
      const body = modalEl.querySelector('#fkCapModalBody');
      if (body) drawInto(body);
    }
    if (hostEl && document.body.contains(hostEl)) {
      drawInto(hostEl);
    }
  }

  function openLightbox(items, startIdx) {
    if (!items || !items.length) return;
    let idx = Math.max(0, Math.min(items.length - 1, startIdx));
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back.id = 'fkCapLightbox';
    const closeLb = () => back.remove();
    back._fkClose = closeLb;
    back.addEventListener('wheel', e => {
      e.stopPropagation();
      const strip = back.querySelector('#fkLbStrip');
      if (strip && strip.contains(e.target)) return;
      if (Math.abs(e.deltaY) > 15 || Math.abs(e.deltaX) > 15) {
        step((e.deltaY || e.deltaX) > 0 ? 1 : -1);
      }
    }, { passive: true });
    back.addEventListener('click', e => { if (e.target === back) closeLb(); });

    const step = delta => {
      if (items.length <= 1) return;
      idx = ((idx + delta) % items.length + items.length) % items.length;
      drawLb();
    };

    back._fkHandleAction = act => {
      if (act === 'left') { step(-1); return true; }
      if (act === 'right') { step(1); return true; }
      if (act === 'lb') { step(-5); return true; }
      if (act === 'rb') { step(5); return true; }
      if (act === 'ok') {
        const v = back.querySelector('video');
        if (v) { if (v.paused) v.play().catch(() => {}); else v.pause(); return true; }
        return true;
      }
      if (act === 'back') { closeLb(); return true; }
      return false;
    };

    const drawLb = () => {
      const it = items[idx];
      if (!it) return closeLb();
      const plat = resolvePlatformForGame(it.game);
      const winStart = Math.max(0, idx - 8);
      const winEnd = Math.min(items.length, idx + 9);
      const stripItems = items.slice(winStart, winEnd);

      back.innerHTML = `
        <div class="fk-modal lb-full fk-lb-cinema" role="dialog" aria-modal="true" aria-label="Visualizar Captura">
          <div class="fk-lb-top">
            <div class="fk-lb-title-wrap">
              ${platformIconHtml(plat)}
              <div class="fk-lb-title-txt">
                <h2>${esc(it.game)}</h2>
                <div class="fk-lb-meta">${esc(fmtDt(it.mtimeMs))} · ${esc(fmtBytes(it.sizeBytes))} · <span class="fk-lb-count">${idx + 1} / ${items.length}</span>${it.pending ? ' · Pendente' : ''}</div>
              </div>
            </div>
            <div class="fk-lb-top-acts">
              <button type="button" class="fk-lb-icon-btn" data-lb="open" title="Abrir pasta" aria-label="Abrir pasta">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>
              </button>
              <button type="button" class="fk-lb-icon-btn danger" data-lb="del" title="Excluir captura" aria-label="Excluir captura">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
              </button>
              <button type="button" class="fk-lb-icon-btn primary" data-lb="close" title="Fechar (Esc / B)" aria-label="Fechar">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>
          <div class="fk-lb-main">
            <div class="fk-lb-stage">
              ${items.length > 1 ? `<button type="button" class="fk-lb-arrow left" data-lb="prev" aria-label="Anterior">‹</button>` : ''}
              ${it.kind === 'video'
                ? `<video class="fk-lb-media" src="${esc(it.url)}" controls autoplay></video>`
                : `<img class="fk-lb-media" src="${esc(it.url)}" alt="${esc(it.game)}">`}
              ${items.length > 1 ? `<button type="button" class="fk-lb-arrow right" data-lb="next" aria-label="Próximo">›</button>` : ''}
            </div>

            <div class="fk-lb-strip" id="fkLbStrip">
              ${stripItems.map((st, offset) => {
                const realIdx = winStart + offset;
                const active = realIdx === idx;
                return `
                  <button type="button" class="fk-lb-thumb ${active ? 'active' : ''}" data-lb-jump="${realIdx}" title="${esc(st.game)}">
                    <img src="${esc(st.thumbUrl || st.url)}" alt="" decoding="async">
                    ${st.kind === 'video' ? '<span class="fk-lb-vdot">▶</span>' : ''}
                  </button>
                `;
              }).join('')}
            </div>

            <div class="fk-lb-foot">
              <span><span class="fk-hint-k">← →</span>Anterior / Próxima</span>
              <span><span class="fk-hint-k">LB / RB</span>Pular 5</span>
              <span><span class="fk-hint-k">Esc / B</span>Fechar</span>
            </div>
          </div>
        </div>
      `;
      back.querySelectorAll('[data-lb="close"]').forEach(b => b.addEventListener('click', closeLb));
      back.querySelectorAll('[data-lb="prev"]').forEach(b => b.addEventListener('click', () => step(-1)));
      back.querySelectorAll('[data-lb="next"]').forEach(b => b.addEventListener('click', () => step(1)));
      back.querySelectorAll('[data-lb-jump]').forEach(b => {
        b.addEventListener('click', () => { idx = Number(b.dataset.lbJump); drawLb(); });
      });
      back.querySelector('[data-lb="open"]').addEventListener('click', () => {
        // the file is shown selected in Explorer (never opened/launched)
        if (api()) api().capturesOpenPath(it.path).catch(e => showToast((e && e.message) || 'Não foi possível abrir a pasta.'));
      });
      back.querySelector('[data-lb="del"]').addEventListener('click', async () => {
        try {
          await api().capturesDelete(it.path);
          items.splice(idx, 1);
          showToast(`Captura de ${it.game} removida.`);
          if (!items.length) { closeLb(); refreshAll(true); }
          else { idx = Math.min(idx, items.length - 1); drawLb(); refreshAll(true); }
        } catch (err) {
          showToast(`Erro ao excluir: ${err.message || err}`);
        }
      });

      const activeThumb = back.querySelector('.fk-lb-thumb.active');
      if (activeThumb) activeThumb.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'auto' });
    };

    drawLb();
    document.body.appendChild(back);
  }

  function renderPagerHtml(g) {
    const page = g.page || 1;
    const totalPages = g.totalPages || 1;
    const totalFiltered = g.totalFiltered || 0;
    if (totalFiltered === 0) return '';
    const startIdx = (page - 1) * (g.pageSize || state.pageSize) + 1;
    const endIdx = Math.min(totalFiltered, startIdx + (g.items ? g.items.length : 0) - 1);
    return `
      <div class="fk-pager">
        <div class="fk-pager-info">Exibindo <b>${startIdx}–${endIdx}</b> de <b>${totalFiltered}</b> capturas</div>
        <div class="fk-pager-btns">
          <button type="button" class="fk-btn small" data-cpage="1" ${page <= 1 ? 'disabled' : ''}>« Primeira</button>
          <button type="button" class="fk-btn small" data-cpage="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
          <span class="fk-pager-num">Página ${page} / ${totalPages}</span>
          <button type="button" class="fk-btn small" data-cpage="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Próxima ›</button>
          <button type="button" class="fk-btn small" data-cpage="${totalPages}" ${page >= totalPages ? 'disabled' : ''}>Última »</button>
          <select class="fk-select-inline" data-cpsize="1" aria-label="Itens por página">
            ${[24, 36, 60].map(n => `<option value="${n}" ${state.pageSize === n ? 'selected' : ''}>${n}/pág</option>`).join('')}
          </select>
        </div>
      </div>
    `;
  }

  // [FORK] Desktop repaginado: "4 de dezembro" (com o ano quando não é o ano corrente)
  function dayLabel(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const opts = d.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' };
    return d.toLocaleDateString('pt-BR', opts);
  }

  function renderGalleryHtml(g) {
    const byDay = !!document.querySelector('.rc-shell #rcMain');
    let lastDay = '';
    if (!g.items || !g.items.length) {
      return `<div class="fk-info-banner">${state.loading ? 'Indexando suas pastas de capturas…' : 'Nenhuma captura encontrada com esses filtros.'}</div>`;
    }
    return `
      <div class="fk-cap-grid">
        ${g.items.map((it, i) => {
          const plat = resolvePlatformForGame(it.game);
          // [FORK] Desktop repaginado: título de dia quando a data muda (a ordem já é da mais nova para a mais antiga)
          const day = byDay ? dayLabel(it.mtimeMs) : '';
          const dayHead = day && day !== lastDay ? `<h2 class="fk-cap-day">${esc(day)}</h2>` : '';
          if (byDay) lastDay = day;
          return `${dayHead}
            <button type="button" class="fk-cap-card" data-cidx="${i}">
              <div class="fk-cap-thumb">
                <img src="${esc(it.thumbUrl || it.url)}" alt="" loading="lazy" decoding="async">
                ${it.kind === 'video' ? `<span class="fk-cap-play-ico" aria-hidden="true">▶</span><span class="fk-cap-vid-badge">VÍDEO</span>` : ''}
                ${it.pending ? `<span class="fk-cap-pend-tag">Pendente</span>` : ''}
              </div>
              <div class="fk-cap-meta">
                <div class="fk-cap-title-row">
                  ${platformIconHtml(plat)}
                  <div class="fk-cap-name" title="${esc(it.game)}">${esc(it.game)}</div>
                </div>
                <div class="fk-cap-sub">${esc(fmtDt(it.mtimeMs))} · ${esc(fmtBytes(it.sizeBytes))}</div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
      ${renderPagerHtml(g)}
    `;
  }

  function renderConfigHtml() {
    const c = state.config || {};
    const chk = (id, label, val) => `
      <label class="fk-chk-row">
        <input type="checkbox" id="${id}" ${val ? 'checked' : ''}>
        <span>${label}</span>
      </label>
    `;

    const subBar = `
      <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap">
        <div class="fk-seg-group">
          <button type="button" class="fk-seg-btn ${state.cfgView === 'rules' ? 'active' : ''}" data-cfgview="rules">Regras & Pastas</button>
          <button type="button" class="fk-seg-btn ${state.cfgView === 'logs' ? 'active' : ''}" data-cfgview="logs">Histórico / Log</button>
        </div>
        ${state.cfgView === 'logs' ? `<button type="button" class="fk-btn small" data-cap="reloadLogs">Atualizar log</button>` : ''}
      </div>
    `;

    if (state.cfgView === 'logs') {
      return `
        ${subBar}
        <div class="fk-card">
          <div class="fk-card-head"><h3>Log de Organização e Capturas (últimos 80 registros)</h3></div>
          <div class="fk-log-box">
            ${state.logs.length ? state.logs.map(l => `<div>${esc(l)}</div>`).join('') : '<div style="color:#64748b">Nenhum registro ainda.</div>'}
          </div>
        </div>
      `;
    }

    return `
      ${subBar}
      <div class="fk-cfg-grid">
        <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
          <div class="fk-card-head" style="margin:0"><h3>Pastas e Padrões de Organização</h3></div>

          <div class="fk-field">
            <label>Pastas de Origem (uma por linha ou separadas por ;)</label>
            <div style="display:flex;gap:8px;align-items:flex-start">
              <textarea id="capSrc" style="flex:1;min-height:62px">${esc(c.sourceFolders || '')}</textarea>
              <button type="button" class="fk-btn small" data-cpick="src">+ Pasta…</button>
            </div>
          </div>

          <div class="fk-field">
            <label>Pasta de Destino Organizada</label>
            <div style="display:flex;gap:8px">
              <input id="capDest" type="text" value="${esc(c.destinationFolder || '')}" style="flex:1">
              <button type="button" class="fk-btn small" data-cpick="dest">Escolher…</button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="fk-field">
              <label>Padrão de Subpasta ({Jogo}, {Tipo}, {Ano}, {Mes})</label>
              <input id="capFolderPat" type="text" value="${esc(c.folderPattern || '{Jogo}\\{Tipo}')}">
            </div>
            <div class="fk-field">
              <label>Padrão de Arquivo ({Jogo}, {Data}, {Hora}, {Original})</label>
              <input id="capFilePat" type="text" value="${esc(c.filePattern || '{Jogo}_{Data}_{Hora}')}">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="fk-field">
              <label>Extensões de Imagens</label>
              <input id="capImgExt" type="text" value="${esc(c.imageExtensions || '.png,.jpg,.jpeg,.bmp,.webp')}">
            </div>
            <div class="fk-field">
              <label>Extensões de Vídeos</label>
              <input id="capVidExt" type="text" value="${esc(c.videoExtensions || '.mp4,.mkv,.wmv,.mov')}">
            </div>
          </div>

          <div class="fk-field">
            <label>Apelidos de Jogos (Prefixo = Nome Oficial, um por linha)</label>
            <textarea id="capAliases" style="min-height:58px">${esc(c.nameAliases || '')}</textarea>
          </div>
        </div>

        <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
          <div class="fk-card-head" style="margin:0"><h3>Regras de Associação, Atalho e Automação</h3></div>

          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
            <div class="fk-field">
              <label>Delay pós-jogo (seg)</label>
              <input id="capDelay" type="number" min="0" max="300" value="${Number(c.delaySeconds ?? 15)}">
            </div>
            <div class="fk-field">
              <label>Tolerância sessão (min)</label>
              <input id="capTol" type="number" min="0" max="180" value="${Number(c.toleranceMinutes ?? 10)}">
            </div>
            <div class="fk-field">
              <label>Auto-print (min)</label>
              <input id="capAutoInt" type="number" min="1" max="240" value="${Number(c.screenshotIntervalMinutes ?? 30)}">
            </div>
          </div>

          <div class="fk-field">
            <label>Atalho Global de Captura</label>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
              ${chk('capHkEn', 'Ativo', c.hotkeyEnabled !== false)}
              ${chk('capHkCtrl', 'Ctrl', c.hotkeyCtrl !== false)}
              ${chk('capHkAlt', 'Alt', !!c.hotkeyAlt)}
              ${chk('capHkShift', 'Shift', c.hotkeyShift !== false)}
              <input id="capHkKey" type="text" value="${esc(c.hotkeyKey || 'F12')}" style="width:76px;text-transform:uppercase">
            </div>
          </div>

          <div class="fk-chk-list">
            ${chk('capMove', 'Mover arquivos (desmarcado = copiar mantendo originais)', c.moveFiles !== false)}
            ${chk('capOrgAfter', 'Organizar automaticamente após fechar um jogo', c.organizeAfterGame !== false)}
            ${chk('capOrgStart', 'Organizar automaticamente ao iniciar o Hub', c.organizeOnStartup !== false)}
            ${chk('capMatchSess', 'Associar por janela de sessão (Hub + Playnite)', c.matchBySession !== false)}
            ${chk('capMatchPref', 'Associar pelo prefixo do arquivo + apelidos', c.matchByPrefix !== false)}
            ${chk('capMatchLib', 'Associar por título na biblioteca', c.matchByLibrary !== false)}
            ${chk('capFallback', 'Usar prefixo limpo do arquivo como fallback', c.fallbackToFileName !== false)}
            ${chk('capAutoCap', 'Auto-print periódico enquanto joga', !!c.autoCaptureEnabled)}
            ${chk('capAchShot', 'Print automático ao desbloquear conquista', !!(state.achSettings && state.achSettings.screenshotOnAchievement))}
            ${chk('capAchClip', 'Clipe dos últimos 30s ao desbloquear conquista', !!(state.achSettings && state.achSettings.clipOnAchievement))}
            ${chk('capSub', 'Incluir subpastas na galeria', c.galleryIncludeSubfolders !== false)}
            ${chk('capLog', 'Gravar histórico em captures.log', c.writeLog !== false)}
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:auto">
            <button type="button" class="rc-cta-primary" data-cap="saveCfg">Salvar configurações</button>
          </div>
        </div>
      </div>
    `;
  }

  function drawInto(container) {
    if (!container) return;
    const g = state.gallery || { games: [], items: [], totalCount: 0, totalImages: 0, totalVideos: 0, totalFiltered: 0, page: 1, totalPages: 1, pageSize: state.pageSize, pendingCount: 0, root: '' };
    const pend = g.pendingCount || 0;
    const page = g.page || 1;
    const totalPages = g.totalPages || 1;

    // [FORK] Desktop repaginado: cabeçalho de página igual ao resto do modo Desktop (só dentro do .rc-shell)
    const rcHead = container.closest && container.closest('.rc-shell')
      ? `<div class="rcd-head rcd-cap-head"><div><h1 class="rcd-title">Capturas</h1><p class="rcd-sub">${Number(g.totalCount || 0).toLocaleString('pt-BR')} ${g.totalCount === 1 ? 'captura' : 'capturas'}${(g.games || []).length ? ` · ${g.games.length} ${g.games.length === 1 ? 'jogo' : 'jogos'}` : ''}</p></div></div>`
      : '';
    container.innerHTML = `${rcHead}
      <div class="fk-cap-toolbar">
        <div class="fk-cap-tb-group">
          <div class="fk-seg-group">
            <button type="button" class="fk-seg-btn ${state.subTab === 'gallery' ? 'active' : ''}" data-ctab="gallery">Galeria</button>
            <button type="button" class="fk-seg-btn ${state.subTab === 'config' ? 'active' : ''}" data-ctab="config">Configurações</button>
          </div>
          ${state.subTab === 'gallery' ? `
            <span class="fk-tb-sep"></span>
            <button type="button" class="fk-sort-pill ${state.filterKind === 'all' ? 'active' : ''}" data-ckind="all">Tudo (${g.totalCount || 0})</button>
            <button type="button" class="fk-sort-pill ${state.filterKind === 'image' ? 'active' : ''}" data-ckind="image">Prints (${g.totalImages || 0})</button>
            <button type="button" class="fk-sort-pill ${state.filterKind === 'video' ? 'active' : ''}" data-ckind="video">Vídeos (${g.totalVideos || 0})</button>
            <select class="fk-select-inline" id="fkCapGameSel" style="max-width:210px">
              <option value="">Todos os jogos (${(g.games || []).length})</option>
              ${(g.games || []).map(gm => `<option value="${esc(gm.name)}" ${state.filterGame === gm.name ? 'selected' : ''}>${esc(gm.name)} (${gm.count})</option>`).join('')}
            </select>
            <input class="fk-search" id="fkCapSearch" type="search" placeholder="Filtrar jogo…" value="${esc(state.search)}" style="width:145px;padding:6px 10px;font-size:12.5px">
          ` : ''}
        </div>

        <div class="fk-cap-tb-group">
          ${state.subTab === 'gallery' && totalPages > 1 ? `
            <div class="fk-mini-pager">
              <button type="button" class="fk-btn small" data-cpage="${page - 1}" ${page <= 1 ? 'disabled' : ''} title="Página anterior">‹</button>
              <span>${page}/${totalPages}</span>
              <button type="button" class="fk-btn small" data-cpage="${page + 1}" ${page >= totalPages ? 'disabled' : ''} title="Próxima página">›</button>
            </div>
          ` : ''}
          <button type="button" class="rc-cta-primary" style="padding:6px 12px;font-size:12px" data-cap="capture">Capturar</button>
          <button type="button" class="fk-btn primary small" data-cap="organize">Organizar${pend ? ` (${pend})` : ''}</button>
          <button type="button" class="fk-btn small" data-cap="openDest" title="Abrir pasta organizada">Pasta</button>
          <button type="button" class="fk-btn small" data-cap="refresh" title="Atualizar galeria">↻</button>
        </div>
      </div>

      ${state.subTab === 'gallery' ? renderGalleryHtml(g) : renderConfigHtml()}
    `;

    container.querySelectorAll('[data-ctab]').forEach(b => {
      b.addEventListener('click', () => {
        state.subTab = b.dataset.ctab;
        if (state.subTab === 'config' && state.cfgView === 'logs') refreshAll(false);
        else drawInto(container);
      });
    });

    container.querySelectorAll('[data-cfgview]').forEach(b => {
      b.addEventListener('click', () => {
        state.cfgView = b.dataset.cfgview;
        if (state.cfgView === 'logs') refreshAll(false);
        else drawInto(container);
      });
    });

    container.querySelectorAll('[data-ckind]').forEach(b => {
      b.addEventListener('click', () => { state.filterKind = b.dataset.ckind; state.page = 1; refreshAll(false); });
    });
    const gameSel = container.querySelector('#fkCapGameSel');
    if (gameSel) {
      gameSel.addEventListener('change', () => { state.filterGame = gameSel.value; state.page = 1; refreshAll(false); });
    }
    const searchEl = container.querySelector('#fkCapSearch');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        const pos = searchEl.selectionStart;
        state.search = searchEl.value;
        state.page = 1;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          refreshAll(false).then(() => {
            const next = container.querySelector('#fkCapSearch');
            if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* not a text input */ } }
          });
        }, 160);
      });
    }
    container.querySelectorAll('[data-cpage]').forEach(b => {
      b.addEventListener('click', () => {
        const p = Number(b.dataset.cpage);
        if (p && p !== state.page) {
          state.page = p;
          scrollContainerTop();
          refreshAll(false);
        }
      });
    });
    container.querySelectorAll('[data-cpsize]').forEach(sel => {
      sel.addEventListener('change', () => {
        state.pageSize = Number(sel.value) || 36;
        state.page = 1;
        scrollContainerTop();
        refreshAll(false);
      });
    });

    container.querySelectorAll('[data-cidx]').forEach(card => {
      card.addEventListener('click', () => {
        const items = (state.gallery && state.gallery.items) || [];
        openLightbox(items.slice(), Number(card.dataset.cidx));
      });
    });

    container.querySelectorAll('[data-cap]').forEach(b => {
      b.addEventListener('click', async () => {
        const a = b.dataset.cap;
        const f = api();
        if (!f) return;
        if (a === 'refresh' || a === 'reloadLogs') {
          showToast('Galeria atualizada.');
          return refreshAll(true);
        }
        if (a === 'openDest') {
          const dest = (state.config && state.config.destinationFolder) || (state.gallery && state.gallery.root);
          if (dest) f.capturesOpenPath(dest).catch(e => showToast((e && e.message) || 'Não foi possível abrir a pasta.'));
          return;
        }
        if (a === 'capture') {
          showToast('Capturando tela…');
          try {
            const r = await f.capturesCaptureNow();
            showToast(r && r.ok ? 'Captura salva na galeria!' : 'Não foi possível capturar.');
          } catch (err) {
            showToast(`Erro na captura: ${err.message || err}`);
          }
          return refreshAll(true);
        }
        if (a === 'organize') {
          showToast('Organizando capturas…');
          const r = await f.capturesOrganizeNow();
          showToast(r && r.ok
            ? `Organização concluída: ${r.moved} movido(s), ${r.skipped} ignorado(s).`
            : (r && r.error) || 'Erro ao organizar.');
          return refreshAll(true);
        }
        if (a === 'saveCfg') {
          const patch = {
            sourceFolders: container.querySelector('#capSrc').value.trim(),
            destinationFolder: container.querySelector('#capDest').value.trim(),
            folderPattern: container.querySelector('#capFolderPat').value.trim() || '{Jogo}\\{Tipo}',
            filePattern: container.querySelector('#capFilePat').value.trim() || '{Jogo}_{Data}_{Hora}',
            imageExtensions: container.querySelector('#capImgExt').value.trim(),
            videoExtensions: container.querySelector('#capVidExt').value.trim(),
            nameAliases: container.querySelector('#capAliases').value.trim(),
            delaySeconds: Number(container.querySelector('#capDelay').value) || 0,
            toleranceMinutes: Number(container.querySelector('#capTol').value) || 0,
            screenshotIntervalMinutes: Number(container.querySelector('#capAutoInt').value) || 30,
            hotkeyEnabled: !!container.querySelector('#capHkEn').checked,
            hotkeyCtrl: !!container.querySelector('#capHkCtrl').checked,
            hotkeyAlt: !!container.querySelector('#capHkAlt').checked,
            hotkeyShift: !!container.querySelector('#capHkShift').checked,
            hotkeyKey: container.querySelector('#capHkKey').value.trim().toUpperCase() || 'F12',
            moveFiles: !!container.querySelector('#capMove').checked,
            organizeAfterGame: !!container.querySelector('#capOrgAfter').checked,
            organizeOnStartup: !!container.querySelector('#capOrgStart').checked,
            matchBySession: !!container.querySelector('#capMatchSess').checked,
            matchByPrefix: !!container.querySelector('#capMatchPref').checked,
            matchByLibrary: !!container.querySelector('#capMatchLib').checked,
            fallbackToFileName: !!container.querySelector('#capFallback').checked,
            autoCaptureEnabled: !!container.querySelector('#capAutoCap').checked,
            galleryIncludeSubfolders: !!container.querySelector('#capSub').checked,
            writeLog: !!container.querySelector('#capLog').checked
          };
          let res;
          try {
            res = await f.capturesSaveConfig(patch);
            if (f.achievementsSaveSettings) {
              const achPatch = {
                screenshotOnAchievement: !!container.querySelector('#capAchShot').checked,
                clipOnAchievement: !!container.querySelector('#capAchClip').checked
              };
              const savedAch = await f.achievementsSaveSettings(achPatch).catch(() => null);
              if (savedAch) state.achSettings = savedAch;
            }
          } catch (e) {
            showToast((e && e.message) || 'Não foi possível salvar as configurações.'); // e.g. a drive root as destination
            return undefined;
          }
          state.config = (res && res.config) || patch;
          showToast('Configurações de captura salvas!');
          return refreshAll(true);
        }
      });
    });

    container.querySelectorAll('[data-cpick]').forEach(b => {
      b.addEventListener('click', async () => {
        const f = api();
        if (!f) return;
        const kind = b.dataset.cpick;
        const r = await f.capturesPickFolder(kind === 'dest' ? 'Escolher pasta de destino organizada' : 'Adicionar pasta de origem de capturas');
        if (!r || !r.ok || !r.path) return;
        if (kind === 'dest') {
          container.querySelector('#capDest').value = r.path;
        } else {
          const ta = container.querySelector('#capSrc');
          const cur = ta.value.trim();
          ta.value = cur ? `${cur}\n${r.path}` : r.path;
        }
      });
    });
  }

  function renderInto(container) {
    hostEl = container;
    drawInto(container);
    refreshAll(false, true);
  }

  function closeModal() {
    if (modalEl) { modalEl.remove(); modalEl = null; }
  }

  function openModal() {
    if (modalEl) closeModal();
    modalEl = document.createElement('div');
    modalEl.className = 'fk-modal-backdrop';
    modalEl.id = 'fkCapturesModal';
    modalEl._fkClose = closeModal;
    modalEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.innerHTML = `
      <div class="fk-modal wide" role="dialog" aria-modal="true" aria-label="Capturas">
        <div class="fk-modal-head">
          <h2>Capturas & Organizador</h2>
          <button type="button" class="fk-btn" data-cm="close">Fechar (Esc / B)</button>
        </div>
        <div class="fk-modal-body" id="fkCapModalBody"></div>
      </div>
    `;
    modalEl.querySelector('[data-cm="close"]').addEventListener('click', closeModal);
    document.body.appendChild(modalEl);
    drawInto(modalEl.querySelector('#fkCapModalBody'));
    refreshAll(false, true);
  }

  setTimeout(() => {
    const f = api();
    if (f && f.onCapturesChanged) {
      f.onCapturesChanged(() => {
        if ((hostEl && document.body.contains(hostEl)) || (modalEl && document.body.contains(modalEl))) {
          refreshAll(true);
        }
      });
    }
  }, 500);

  return { renderInto, openModal, closeModal };
})();
