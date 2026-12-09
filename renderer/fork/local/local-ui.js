'use strict';
// [FORK] Jogos Locais: biblioteca e gerenciador.

window.FORK_LOCAL_LIB = (() => {
  const esc = window.FORK_ESC; // util/esc.js carrega antes
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const fmt = s => window.FORK_ACTIVITY ? window.FORK_ACTIVITY.fmtDuration(s) : `${Math.round((s || 0) / 60)}m`;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

  const LOCAL_ICON_URL = 'fork/logos/local.svg';

  let modalEl = null;
  let activeInlineHost = null;
  let activeInlineCtx = null;

  let libUi = {
    drive: 'ALL',
    folder: 'ALL',
    sort: 'az',
    search: ''
  };

  let state = {
    tab: 'scan', // 'scan' | 'folders' | 'repair' | 'history' | 'library'
    data: null,
    scanned: [],
    filterFolder: 'ALL',
    onlyNew: true,
    integrity: null,
    relinkItems: [],
    manualScan: null, // { folderPath, candidates }
    addMenuOpen: false,
    statusMsg: '',
    busy: false
  };

  function getLocalShelf(ctx) {
    const shelves = (ctx && ctx.getShelves ? ctx.getShelves() : (bridge() && bridge().getShelves ? bridge().getShelves() : [])) || [];
    return shelves.find(s => s && s.id === 'local') || { id: 'local', kind: 'steam', name: 'Jogos Locais', games: [] };
  }

  function getLocalGamesMerged(ctx) {
    const sh = getLocalShelf(ctx);
    const shelfGames = (sh.games || []).filter(g => g && g.kind !== 'random' && g.kind !== 'setup');
    const byId = new Map();
    for (const g of shelfGames) if (g && g.id) byId.set(g.id, g);
    // mescla os importados já
    const raw = (state.data && Array.isArray(state.data.games)) ? state.data.games : [];
    for (const g of raw) {
      if (!g || !g.id || byId.has(g.id)) continue;
      byId.set(g.id, {
        id: g.id,
        kind: 'steam',
        source: 'local',
        title: g.title,
        driveTag: g.driveTag || '',
        monitoredParent: g.monitoredParent || '',
        added: g.addedAt || Date.now(),
        art: {}
      });
    }
    return { shelf: sh, games: [...byId.values()] };
  }

  function syncLocalShelfOptimistic() {
    const shelves = bridge() && bridge().getShelves ? bridge().getShelves() : null;
    const raw = (state.data && Array.isArray(state.data.games)) ? state.data.games : [];
    if (Array.isArray(shelves) && raw.length) {
      let sh = shelves.find(s => s && s.id === 'local');
      if (!sh) {
        sh = { id: 'local', kind: 'steam', name: 'Jogos Locais', games: [] };
        shelves.push(sh);
      }
      const existing = new Set((sh.games || []).map(g => g && g.id));
      let added = false;
      for (const g of raw) {
        if (!g || !g.id || existing.has(g.id)) continue;
        sh.games.push({
          id: g.id,
          kind: 'steam',
          source: 'local',
          title: g.title,
          driveTag: g.driveTag || '',
          monitoredParent: g.monitoredParent || '',
          added: g.addedAt || Date.now(),
          art: {}
        });
        existing.add(g.id);
        added = true;
      }
      if (added && window.FORK_HUB && window.FORK_HUB.refreshData) {
        try { window.FORK_HUB.refreshData(); } catch (e) { console.warn('[fork:local] refreshData:', e.message); }
      }
    }
    refreshInlineIfMounted();
  }

  let bgRescanning = false;
  let rescanRun = Promise.resolve();
  let rescanQueued = null;
  // Quem espera a promessa precisa de uma releitura que começou DEPOIS da mudança: se já tem uma rodando (que pode ter
  // lido o caminho velho), enfileira mais uma e devolve essa (revisão da fatia 2).
  function triggerFullRescan() {
    syncLocalShelfOptimistic();
    if (!bridge() || !bridge().rescanLibrary) return Promise.resolve();
    if (bgRescanning) {
      if (!rescanQueued) rescanQueued = rescanRun.then(() => { rescanQueued = null; return triggerFullRescan(); });
      return rescanQueued;
    }
    bgRescanning = true;
    rescanRun = Promise.resolve(bridge().rescanLibrary())
      .catch(e => { console.warn('[fork:local] library rescan failed:', e); })
      .finally(() => {
        bgRescanning = false;
        refreshInlineIfMounted();
        if (modalEl && state.tab === 'library') draw();
      });
    return rescanRun;
  }

  function refreshInlineIfMounted() {
    if (activeInlineHost && document.body.contains(activeInlineHost)) {
      renderInlineLibrary();
    }
  }

  function closeModal() {
    if (!modalEl) return;
    const el = modalEl;
    modalEl = null;
    if (typeof el._fkClose === 'function') el._fkClose();
    else el.remove();
  }

  async function loadState(rerenderInline = false) {
    const f = api();
    if (!f || !f.localState) return;
    try {
      state.data = await f.localState();
    } catch (e) { console.warn('[fork:local] state load failed:', e); }
    if (modalEl) draw();
    if (rerenderInline) refreshInlineIfMounted();
  }

  function folderOptions() {
    const pastas = (state.data && state.data.pastas) || [];
    return ['ALL', ...pastas];
  }


  function buildLibraryHtml(ctx, isModal) {
    const { shelf, games } = getLocalGamesMerged(ctx);
    const gStats = (ctx && ctx.getGameStats ? ctx.getGameStats() : {}) || {};

    // tags de HD e pastas com contagem
    const driveCounts = new Map();
    const folderCounts = new Map();
    for (const g of games) {
      const dt = g.driveTag || '';
      if (dt) driveCounts.set(dt, (driveCounts.get(dt) || 0) + 1);
      const mp = g.monitoredParent || '';
      if (mp) folderCounts.set(mp, (folderCounts.get(mp) || 0) + 1);
    }
    const drives = [...driveCounts.keys()].sort();
    const folders = [...folderCounts.keys()].sort();

    if (libUi.drive !== 'ALL' && !driveCounts.has(libUi.drive)) libUi.drive = 'ALL';
    if (libUi.folder !== 'ALL' && !folderCounts.has(libUi.folder)) libUi.folder = 'ALL';

    const q = libUi.search.trim().toLowerCase();
    let filtered = games.filter(g => {
      if (libUi.drive !== 'ALL' && g.driveTag !== libUi.drive) return false;
      if (libUi.folder !== 'ALL' && g.monitoredParent !== libUi.folder) return false;
      if (q && !String(g.title || '').toLowerCase().includes(q)) return false;
      return true;
    });

    if (libUi.sort === 'recent') {
      filtered = filtered.slice().sort((a, b) => ((b.added || 0) - (a.added || 0)) || String(a.title).localeCompare(String(b.title)));
    } else if (libUi.sort === 'played') {
      filtered = filtered.slice().sort((a, b) => (((gStats[b.id] && gStats[b.id].totalSec) || 0) - ((gStats[a.id] && gStats[a.id].totalSec) || 0)) || String(a.title).localeCompare(String(b.title)));
    } else {
      filtered = filtered.slice().sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, { sensitivity: 'base' }));
    }

    const pastasCount = (state.data && Array.isArray(state.data.pastas)) ? state.data.pastas.length : folders.length;

    return `
      <div class="fk-loc-lib-wrap">
        ${!isModal ? `
          <div class="fk-loc-hero">
            <div class="fk-loc-hero-left">
              <div class="fk-loc-emblem">
                <img src="${LOCAL_ICON_URL}" alt="${t('Jogos Locais')}">
              </div>
              <div>
                <div class="fk-loc-kicker">${t('PLATAFORMA LOCAL · HDs MONITORADOS')}</div>
                <h2 class="fk-loc-title">${t('Biblioteca de Jogos Locais')}</h2>
                <div class="fk-loc-sub">${t('{n} jogo(s) importado(s) em {p} pasta(s) monitorada(s)', { n: games.length, p: pastasCount })}</div>
              </div>
            </div>
            <div class="fk-loc-hero-actions">
              <button type="button" class="fk-btn primary small" data-loclib-act="openScan">
                ${t('+ Escanear e Importar Jogos')}
              </button>
              <button type="button" class="fk-btn small" data-loclib-act="openManage">
                ${t('Pastas & Integridade')}
              </button>
            </div>
          </div>
        ` : ''}

        <div class="fk-cap-toolbar" style="margin-bottom:14px">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <button type="button" class="fk-sort-pill ${libUi.drive === 'ALL' ? 'active' : ''}" data-loclib-drive="ALL">${t('Todos ({n})', { n: games.length })}</button>
            ${drives.map(d => `
              <button type="button" class="fk-sort-pill ${libUi.drive === d ? 'active' : ''}" data-loclib-drive="${esc(d)}">${esc(d)} (${driveCounts.get(d)})</button>
            `).join('')}
          </div>

          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto">
            ${folders.length > 1 ? `
              <select class="fk-select-inline" data-loclib-folder="1">
                <option value="ALL" ${libUi.folder === 'ALL' ? 'selected' : ''}>${t('Todas as pastas ({n})', { n: games.length })}</option>
                ${folders.map(f => `<option value="${esc(f)}" ${libUi.folder === f ? 'selected' : ''}>${esc(f)} (${folderCounts.get(f)})</option>`).join('')}
              </select>
            ` : ''}
            <select class="fk-select-inline" data-loclib-sort="1">
              <option value="az" ${libUi.sort === 'az' ? 'selected' : ''}>${t('Ordem: A–Z')}</option>
              <option value="recent" ${libUi.sort === 'recent' ? 'selected' : ''}>${t('Adicionados recentes')}</option>
              <option value="played" ${libUi.sort === 'played' ? 'selected' : ''}>${t('Mais jogados')}</option>
            </select>
            <input type="search" class="fk-search" placeholder="${t('Buscar em Jogos Locais…')}" value="${esc(libUi.search)}" data-loclib-search="1" style="width:210px">
          </div>
        </div>

        ${!games.length ? `
          <div class="fk-loc-empty">
            <img src="${LOCAL_ICON_URL}" alt="" style="width:68px;height:68px;opacity:.9">
            <h3>${t('Nenhum jogo local importado ainda')}</h3>
            <p>${t('Escaneie suas pastas de jogos instaladas nos HDs para adicioná-los automaticamente com capas e ícones.')}</p>
            <button type="button" class="rc-cta-primary" data-loclib-act="openScan">${t('Escanear Pastas Agora')}</button>
          </div>
        ` : !filtered.length ? `
          <div class="fk-loc-empty" style="padding:36px 20px">
            <h3>${t('Nenhum jogo encontrado para este filtro')}</h3>
            <button type="button" class="fk-btn" data-loclib-act="clearFilters">${t('Limpar filtros')}</button>
          </div>
        ` : `
          <div class="fk-loc-grid">
            ${filtered.map(g => {
              const cov = (g.art && !g.art.madeFromIcon && g.art.front) || (g.art && g.art.hero) || '';
              const playedSec = (gStats[g.id] && gStats[g.id].totalSec) || 0;
              const fallbackInner = window.FORK_DEFAULT_COVERS
                ? window.FORK_DEFAULT_COVERS.html(g.title)
                : `<div class="fk-loc-fallback"><span>${esc(g.title)}</span></div>`;
              return `
                <div class="fk-loc-card" data-loc-play="${esc(g.id)}" tabindex="0">
                  <div class="fk-loc-poster">
                    ${cov ? `<img class="fk-loc-cov" src="${esc(cov)}" alt="${esc(g.title)}" loading="lazy" decoding="async">` : fallbackInner}
                    ${g.driveTag ? `<span class="fk-loc-drive-badge">${esc(g.driveTag)}</span>` : ''}
                    <div class="fk-loc-card-overlay">
                      <button type="button" class="fk-btn primary fk-loc-play-btn" data-loc-play-btn="${esc(g.id)}">${t('▶ Jogar')}</button>
                      <div class="fk-loc-mini-btns">
                        <button type="button" class="fk-btn small" data-loc-details="${esc(g.id)}" title="${t('Detalhes e Trocar Capa')}">${t('Capa / Info')}</button>
                        <button type="button" class="fk-btn small" data-loc-explorer="${esc(g.id)}" title="${t('Abrir pasta no Windows Explorer')}">📂</button>
                        <button type="button" class="fk-btn small" data-loc-del="${esc(g.id)}" title="${t('Remover da Biblioteca Local')}">✕</button>
                      </div>
                    </div>
                  </div>
                  <div class="fk-loc-card-foot">
                    <div class="fk-loc-card-meta">
                      <div class="fk-loc-card-name" title="${esc(g.title)}">${esc(g.title)}</div>
                      <div class="fk-loc-card-sub">${playedSec > 0 ? t('{tempo} jogados', { tempo: esc(fmt(playedSec)) }) : esc(g.monitoredParent || t('Jogo Local'))}</div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function wireLibraryEvents(container, ctx, rerenderFn, isModal) {
    const { shelf, games } = getLocalGamesMerged(ctx);
    const byId = new Map(games.map(g => [g.id, g]));

    const launch = id => {
      const g = byId.get(id);
      if (!g) return;
      if (isModal) closeModal();
      if (ctx && ctx.launchGame) ctx.launchGame(g, shelf);
      else if (bridge() && bridge().launchGame) bridge().launchGame(g, shelf);
    };

    const details = id => {
      const g = byId.get(id);
      if (!g) return;
      if (isModal) closeModal();
      if (ctx && ctx.openDetails) ctx.openDetails(g, shelf);
      else if (window.FORK_HUB && window.FORK_HUB.openGameById) window.FORK_HUB.openGameById(g.id);
      else if (bridge() && bridge().openDetails) bridge().openDetails(g, shelf);
    };

    container.querySelectorAll('[data-loclib-drive]').forEach(b => {
      b.addEventListener('click', () => { libUi.drive = b.dataset.loclibDrive; rerenderFn(); });
    });

    const fSel = container.querySelector('[data-loclib-folder]');
    if (fSel) fSel.addEventListener('change', () => { libUi.folder = fSel.value; rerenderFn(); });

    const sSel = container.querySelector('[data-loclib-sort]');
    if (sSel) sSel.addEventListener('change', () => { libUi.sort = sSel.value; rerenderFn(); });

    const sInp = container.querySelector('[data-loclib-search]');
    if (sInp) {
      sInp.addEventListener('input', () => {
        const pos = sInp.selectionStart;
        libUi.search = sInp.value;
        rerenderFn();
        const nextInp = container.querySelector('[data-loclib-search]');
        if (nextInp) { nextInp.focus(); try { nextInp.setSelectionRange(pos, pos); } catch { /* not a text input */ } }
      });
    }

    container.querySelectorAll('[data-loclib-act]').forEach(b => {
      b.addEventListener('click', () => {
        const a = b.dataset.loclibAct;
        if (a === 'openScan') openModal('scan');
        else if (a === 'openManage') openModal('folders');
        else if (a === 'clearFilters') { libUi.drive = 'ALL'; libUi.folder = 'ALL'; libUi.search = ''; rerenderFn(); }
      });
    });

    container.querySelectorAll('[data-loc-play-btn]').forEach(b => {
      b.addEventListener('click', e => { e.stopPropagation(); launch(b.dataset.locPlayBtn); });
    });

    container.querySelectorAll('[data-loc-details]').forEach(b => {
      b.addEventListener('click', e => { e.stopPropagation(); details(b.dataset.locDetails); });
    });

    container.querySelectorAll('[data-loc-explorer]').forEach(b => {
      b.addEventListener('click', async e => {
        e.stopPropagation();
        if (api() && api().localOpenFolder) await api().localOpenFolder(b.dataset.locExplorer);
      });
    });

    container.querySelectorAll('[data-loc-del]').forEach(b => {
      b.addEventListener('click', async e => {
        e.stopPropagation();
        const id = b.dataset.locDel;
        if (!id || !api()) return;
        const r = await api().localRemoveGames([id]);
        if (r && r.state) state.data = r.state;
        await triggerFullRescan();
        rerenderFn();
      });
    });

    container.querySelectorAll('[data-loc-play]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        // controle/teclado abre; clique real seleciona antes
        if (!e.isTrusted || card.classList.contains('selected')) {
          launch(card.dataset.locPlay);
          return;
        }
        container.querySelectorAll('.fk-loc-card.selected, .fk-pad-focus').forEach(n => {
          n.classList.remove('selected', 'fk-pad-focus');
        });
        card.classList.add('selected', 'fk-pad-focus');
        if (bridge() && bridge().playSfx) bridge().playSfx('tick');
      });
      card.addEventListener('dblclick', e => {
        if (e.target.closest('button')) return;
        launch(card.dataset.locPlay);
      });
    });
  }

  function renderInlineLibrary() {
    if (!activeInlineHost) return;
    activeInlineHost.innerHTML = buildLibraryHtml(activeInlineCtx, false);
    wireLibraryEvents(activeInlineHost, activeInlineCtx, renderInlineLibrary, false);
  }

  function renderInto(hostEl, ctx) {
    if (!hostEl) return;
    activeInlineHost = hostEl;
    activeInlineCtx = ctx || null;
    renderInlineLibrary();
    loadState(true);
  }


  function renderFoldersTab() {
    const d = state.data || { pastas: [], tagDriveAsFeature: false, gamesCount: 0, stats: [] };
    const statsByPath = new Map((d.stats || []).map(x => [x.pasta, x]));
    return `
      <div class="fk-card" style="display:flex;flex-direction:column;gap:10px">
        <div class="fk-card-head" style="margin:0">
          <h3>${t('Configurações de Identificação (HD)')}</h3>
          <span class="rc-nav-badge">${d.gamesCount || 0} jogos na plataforma Jogos Locais</span>
        </div>
        <label class="fk-chk-row">
          <input type="checkbox" id="locTagDrive" ${d.tagDriveAsFeature ? 'checked' : ''}>
          <span>${t('Identificar o HD (ex.: "HD D:", "HD F:") como característica ao importar')}</span>
        </label>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="fk-btn small" data-loc="applyDrive">${t('Aplicar Tags de HD nos Jogos Já Importados')}</button>
        </div>
      </div>

      <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
        <div class="fk-card-head" style="margin:0">
          <h3>${t('Pastas Monitoradas ({n})', { n: d.pastas.length })}</h3>
          <button type="button" class="rc-cta-primary" style="padding:7px 14px;font-size:12.5px" data-loc="addFolder">${t('+ Adicionar Nova Pasta')}</button>
        </div>
        ${d.pastas.length ? `
          <div class="fk-loc-list">
            ${d.pastas.map(p => {
              const st = statsByPath.get(p);
              const badge = !st ? '' : !st.accessible
                ? '<span style="color:#fca5a5">' + t('Inacessível') + '</span>'
                : `<span>${t('{n} pastas', { n: st.totalPastas })} · <b style="color:#2dd4bf">${t('{n} vinculadas', { n: st.pastasVinculadas })}</b></span>`;
              return `
                <div class="fk-loc-row">
                  <div style="min-width:0">
                    <div style="font-weight:700;color:#f8fafc;word-break:break-all">${esc(p)}</div>
                    <div style="font-size:12px;color:#94a3b8;margin-top:2px">${badge}</div>
                  </div>
                  <button type="button" class="fk-btn small" data-loc-rm="${esc(p)}">${t('Remover')}</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div style="color:#94a3b8;font-size:13px">${t('Nenhuma pasta monitorada ainda. Clique em "+ Adicionar Nova Pasta" para começar.')}</div>`}
      </div>
    `;
  }

  function renderScanTab() {
    const opts = folderOptions();
    const totalNew = state.scanned.filter(g => !g.jaExiste).length;
    const list = state.scanned.filter(g => {
      if (state.onlyNew && g.jaExiste) return false;
      if (state.filterFolder !== 'ALL' && g.pastaMonitoradaPai !== state.filterFolder) return false;
      return true;
    });
    const selectedNewCount = state.scanned.filter(g => g.selecionado && !g.jaExiste).length;

    return `
      <div class="fk-loc-toolbar">
        <div class="fk-loc-toolbar-left">
          <button type="button" class="fk-loc-btn-aurora" data-loc="scan" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Procurando…' : t('Procurar novos jogos')}</button>
          <select id="locScanFilter" class="fk-select-inline" aria-label="${t('Filtrar por pasta')}">
            ${opts.map(p => `<option value="${esc(p)}" ${state.filterFolder === p ? 'selected' : ''}>${p === 'ALL' ? t('Todas as pastas') : esc(p)}</option>`).join('')}
          </select>
          <button type="button" class="fk-sort-pill ${state.onlyNew ? 'active' : ''}" data-loc="toggleOnlyNew">${t('Só novos ({n})', { n: totalNew })}</button>
        </div>
        <div class="fk-loc-toolbar-right">
          ${totalNew > 0 ? `<button type="button" class="fk-btn small" data-loc="selAllNew">${t('Marcar novos')}</button>` : ''}
          <button type="button" class="fk-loc-btn-aurora" data-loc="importSel" ${selectedNewCount === 0 ? 'disabled' : ''}>Importar (${selectedNewCount})</button>
        </div>
      </div>

      ${list.length ? `
        <div class="fk-loc-list fk-loc-list-full">
          ${list.map(g => {
            const rawIdx = state.scanned.indexOf(g);
            return `
              <label class="fk-loc-item${g.selecionado && !g.jaExiste ? ' is-selected' : ''}${g.jaExiste ? ' is-existing' : ''}">
                <input type="checkbox" data-scan-idx="${rawIdx}" ${g.selecionado ? 'checked' : ''} ${g.jaExiste ? 'disabled' : ''}>
                <div class="fk-loc-item-main">
                  <div class="fk-loc-item-title">
                    <span>${esc(g.nome)}</span>
                    ${g.driveTag ? `<span class="fk-loc-tag">${esc(g.driveTag)}</span>` : ''}
                    <span class="fk-loc-tag ${g.jaExiste ? 'is-muted' : 'is-new'}">${g.jaExiste ? t('Na biblioteca') : t('Novo')}</span>
                  </div>
                  <div class="fk-loc-item-path">${esc(g.caminhoExe)}</div>
                </div>
                <span class="fk-loc-item-parent">${esc(g.pastaMonitoradaPai)}</span>
              </label>
            `;
          }).join('')}
        </div>
      ` : `<div class="fk-loc-empty-card">${state.scanned.length ? (state.onlyNew ? t('Todos os jogos encontrados já estão na sua biblioteca. Clique em "Só novos" para ver a lista completa.') : t('Nenhum jogo encontrado com os filtros atuais.')) : t('Clique em "Procurar novos jogos" para verificar suas pastas monitoradas, ou use "Adicionar .exe" / "Escanear pasta…" no topo.')}</div>`}
    `;
  }

  function renderHistoryTab() {
    const d = state.data || { historicoImportacoes: [] };
    const opts = folderOptions();
    const list = (d.historicoImportacoes || []).filter(h =>
      state.filterFolder === 'ALL' || h.pastaMonitoradaPai === state.filterFolder
    );
    return `
      <div class="fk-cap-bar">
        <div style="display:flex;gap:10px;align-items:center">
          <span style="font-size:12.5px;color:#94a3b8;font-weight:700">${t('Origem:')}</span>
          <select id="locHistFilter" class="fk-select-inline">
            ${opts.map(p => `<option value="${esc(p)}" ${state.filterFolder === p ? 'selected' : ''}>${p === 'ALL' ? t('Todas as Pastas') : esc(p)}</option>`).join('')}
          </select>
          <span style="font-size:12px;color:#64748b">${t('{n} registro(s)', { n: list.length })}</span>
        </div>
        <button type="button" class="fk-btn small" data-loc="clearHist">${t('Limpar Histórico')}</button>
      </div>

      ${list.length ? `
        <div class="fk-loc-list" style="max-height:54vh;overflow-y:auto">
          ${list.map(h => `
            <div class="fk-loc-row">
              <div style="min-width:0">
                <div style="font-weight:700;color:#f8fafc">${esc(h.nomeJogo)}</div>
                <div style="font-size:11.5px;color:#94a3b8;word-break:break-all">${esc(h.origem)}</div>
              </div>
              <div style="text-align:right;flex-shrink:0">
                <div style="font-size:11.5px;color:#2dd4bf">${esc(h.pastaMonitoradaPai)}</div>
                <div style="font-size:11px;color:#64748b">${esc(h.dataImportacao)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `<div class="fk-info-banner">${t('Nenhum registro no histórico de importações.')}</div>`}
    `;
  }

  function renderRepairTab() {
    const broken = (state.integrity && state.integrity.broken) || [];
    const selectedBrokenCount = broken.filter(x => x.selected).length;
    const relinkReadyCount = state.relinkItems.filter(x => x.selecionado && x.novoCaminhoExe).length;

    return `
      <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
        <div class="fk-card-head" style="margin:0">
          <h3>${t('1. Verificar Integridade (Desinstalados / Ausentes)')}</h3>
          <div style="display:flex;gap:8px">
            <button type="button" class="fk-btn small" data-loc="checkInt">${t('Verificar Integridade Agora')}</button>
            ${broken.length ? `<button type="button" class="fk-btn small" data-loc="goneBroken" ${selectedBrokenCount === 0 ? 'disabled' : ''}>${t('Marcar como desinstalado ({n})', { n: selectedBrokenCount })}</button>` : ''}
            ${broken.length ? `<button type="button" class="fk-btn small" style="border-color:rgba(239,68,68,.45);color:#fca5a5" data-loc="removeBroken" ${selectedBrokenCount === 0 ? 'disabled' : ''}>${t('Remover Selecionados ({n})', { n: selectedBrokenCount })}</button>` : ''}
          </div>
        </div>
        ${broken.length ? `
          <div class="fk-loc-list" style="max-height:26vh;overflow-y:auto">
            ${broken.map((b, i) => `
              <div class="fk-loc-row">
                <label class="fk-chk-row" style="flex:1;min-width:0">
                  <input type="checkbox" data-int-idx="${i}" ${b.selected ? 'checked' : ''}>
                  <div style="min-width:0">
                    <div style="font-weight:700;color:#fca5a5">${esc(b.name)} <span class="rc-nav-badge" style="margin-left:6px">${esc(b.statusSummary)}</span></div>
                    <div style="font-size:11.5px;color:#94a3b8;word-break:break-all">${esc(b.exePath || b.installDir)}</div>
                  </div>
                </label>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:12.5px;color:#94a3b8">${state.integrity ? t('Todos os jogos locais estão com pasta e executável presentes!') : t('Clique em "Verificar Integridade Agora" para checar se algum jogo foi desinstalado ou movido.')}</div>`}
      </div>

      <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
        <div class="fk-card-head" style="margin:0">
          <h3>${t('2. Procurar & Relinkar Jogos Movidos de Pasta/HD')}</h3>
          <div style="display:flex;gap:8px">
            <button type="button" class="fk-btn small" data-loc="searchLost">${t('Procurar Novos Caminhos')}</button>
            ${state.relinkItems.length ? `<button type="button" class="rc-cta-primary" style="padding:7px 14px;font-size:12.5px" data-loc="relinkSel" ${relinkReadyCount === 0 ? 'disabled' : ''}>Relinkar Selecionados (${relinkReadyCount})</button>` : ''}
          </div>
        </div>
        ${state.relinkItems.length ? `
          <div class="fk-loc-list" style="max-height:26vh;overflow-y:auto">
            ${state.relinkItems.map((it, i) => `
              <div class="fk-loc-row">
                <label class="fk-chk-row" style="flex:1;min-width:0">
                  <input type="checkbox" data-rel-idx="${i}" ${it.selecionado ? 'checked' : ''} ${!it.novoCaminhoExe ? 'disabled' : ''}>
                  <div style="min-width:0">
                    <div style="font-weight:700;color:#f8fafc">${esc(it.nome)} <span class="rc-nav-badge" style="margin-left:6px">${esc(it.status)}</span></div>
                    <div style="font-size:11px;color:#64748b;word-break:break-all">Antigo: ${esc(it.caminhoAntigoExe)}</div>
                    ${it.novoCaminhoExe ? `<div style="font-size:11.5px;color:#2dd4bf;word-break:break-all">${t('Novo: {caminho}', { caminho: esc(it.novoCaminhoExe) })}</div>` : ''}
                  </div>
                </label>
                <button type="button" class="fk-btn small" data-loc-pick="${esc(it.id)}">${it.novoCaminhoExe ? t('Escolher outro .exe') : t('Apontar o .exe')}</button>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:12.5px;color:#94a3b8">${t('Se você moveu jogos de um HD para outro (ex.: D: → F:), use "Procurar Novos Caminhos" para relinkar mantendo histórico e tempo jogado.')}</div>`}
      </div>
    `;
  }

  function renderManualReviewHtml() {
    const ms = state.manualScan;
    if (!ms) return '';
    const cands = Array.isArray(ms.candidates) ? ms.candidates : [];
    const selCount = cands.filter(c => c.selected && !c.alreadyAdded).length;
    return `
      <div style="margin:12px 0;padding:16px 18px;border-radius:14px;background:rgba(20,20,26,0.92);border:1px solid rgba(245,239,230,0.16);display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div>
            <div style="font-size:15px;font-weight:700;color:#f5efe6">${t('Revisar executáveis encontrados')}</div>
            <div style="font-size:12.5px;color:#b8b2a8;margin-top:2px">${esc(ms.folderPath)} · ${t({ one: '1 executável encontrado', other: '{n} executáveis encontrados' }, { n: cands.length })}</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <button type="button" class="fk-btn small" data-loc="cancelManualScan">${t('Cancelar')}</button>
            <button type="button" class="fk-btn primary small" data-loc="importManualScan"${selCount === 0 || state.busy ? ' disabled' : ''}>Importar selecionados (${selCount})</button>
          </div>
        </div>
        ${cands.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto">
            ${cands.map((c, idx) => `
              <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:rgba(245,239,230,0.04);border:1px solid rgba(245,239,230,0.1)">
                <input type="checkbox" data-mscan-chk="${idx}" ${c.selected && !c.alreadyAdded ? 'checked' : ''} ${c.alreadyAdded ? 'disabled' : ''}>
                <input type="text" class="fk-search" data-mscan-title="${idx}" value="${esc(c.title || c.suggestedTitle)}" ${c.alreadyAdded ? 'disabled' : ''} style="flex:0 1 260px;min-width:150px">
                <div style="flex:1;min-width:0;font-size:12px;color:#b8b2a8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(c.relPath)}">${esc(c.relPath)}</div>
                ${c.alreadyAdded ? '<span style="font-size:11.5px;color:#a7f3d0">' + t('Já na biblioteca') + '</span>' : (c.recommended ? '<span style="font-size:11.5px;color:#f5efe6">' + t('Recomendado') + '</span>' : '')}
              </div>
            `).join('')}
          </div>
        ` : '<div style="font-size:13px;color:#b8b2a8">' + t('Nenhum executável de jogo encontrado nesta pasta (instaladores e utilitários foram filtrados).') + '</div>'}
      </div>
    `;
  }

  const MODAL_TABS = ['library', 'scan', 'folders', 'repair', 'history'];
  const NAV_ICO = {
    library: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    scan: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/><path d="M11 8v6M8 11h6"/></svg>',
    folders: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    repair: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z"/><path d="M9 12l2 2 4-4"/></svg>',
    history: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    exe: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 10l3 3-3 3M13 16h3"/></svg>'
  };

  function captureFocusKey() {
    if (!modalEl) return '';
    const el = modalEl.querySelector('.fk-pad-focus') || (modalEl.contains(document.activeElement) ? document.activeElement : null);
    if (!el) return '';
    for (const attr of ['data-ltab', 'data-loc', 'data-scan-idx', 'data-mscan-chk', 'data-int-idx', 'data-rel-idx', 'data-loc-rm', 'data-loc-pick', 'data-loclib-drive']) {
      const v = el.getAttribute(attr);
      if (v != null) return `[${attr}="${CSS.escape ? CSS.escape(v) : v.replace(/"/g, '\\"')}"]`;
    }
    return '';
  }

  function restoreFocusKey(sel) {
    if (!modalEl) return;
    let target = sel ? modalEl.querySelector(sel) : null;
    if (!target || target.disabled) {
      target = modalEl.querySelector(`[data-ltab="${state.tab}"]`) || modalEl.querySelector('[data-loc="close"]');
    }
    if (target) {
      modalEl.querySelectorAll('.fk-pad-focus').forEach(x => x.classList.remove('fk-pad-focus'));
      target.classList.add('fk-pad-focus');
    }
  }

  function draw() {
    if (!modalEl) return;
    const prevFocusSel = captureFocusKey();
    const mergedGames = getLocalGamesMerged(activeInlineCtx).games;
    const count = Math.max((state.data && state.data.gamesCount) || 0, mergedGames.length);
    const totalNew = state.scanned.filter(g => !g.jaExiste).length;
    const folderCount = (state.data && Array.isArray(state.data.pastas)) ? state.data.pastas.length : 0;
    const brokenCount = (state.integrity && Array.isArray(state.integrity.broken)) ? state.integrity.broken.length : 0;
    const navBtn = (id, label, badge) => `
      <button type="button" class="fk-loc-nav-item ${state.tab === id ? 'active' : ''}" data-ltab="${id}">
        <span class="fk-loc-nav-ico">${NAV_ICO[id]}</span>
        <span class="fk-loc-nav-lbl">${label}</span>
        ${badge ? `<span class="fk-loc-nav-badge">${badge}</span>` : ''}
      </button>`;
    modalEl.classList.add('fk-loc-screen-back');
    modalEl.innerHTML = `
      <div class="fk-modal fk-loc-screen" role="dialog" aria-modal="true" aria-label="${t('Jogos Locais')}" style="background:#111116;border:1px solid rgba(245,239,230,0.12)">
        <div class="fk-loc-top">
          <div class="fk-loc-top-inner">
            <div class="fk-loc-top-left">
              <button type="button" class="fk-btn small fk-back" data-loc="close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>${t('Voltar')}</span></button>
              <img src="${LOCAL_ICON_URL}" alt="" class="fk-loc-top-ico">
              <div class="fk-loc-top-title">${t('Jogos Locais')} <span class="fk-loc-count-pill">${t({ one: '1 jogo', other: '{n} jogos' }, { n: count })}</span></div>
            </div>
            <div class="fk-loc-top-acts">
              <div class="fk-loc-add-wrap">
                <button type="button" class="fk-btn primary small fk-loc-add-trigger" data-loc="toggleAddMenu" aria-expanded="${state.addMenuOpen ? 'true' : 'false'}"${state.busy ? ' disabled' : ''}>
                  <span>${t('+ Adicionar')}</span>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
                </button>
                ${state.addMenuOpen ? `
                  <div class="fk-loc-add-menu" role="menu">
                    <button type="button" class="fk-loc-add-opt" role="menuitem" data-loc="addManualExe">
                      <span class="fk-loc-add-ico">${NAV_ICO.exe}</span>
                      <span class="fk-loc-add-txt"><b>${t('Adicionar executável (.exe)')}</b><small>${t('Escolha um arquivo .exe manualmente')}</small></span>
                    </button>
                    <button type="button" class="fk-loc-add-opt" role="menuitem" data-loc="scanFolderManual">
                      <span class="fk-loc-add-ico">${NAV_ICO.folders}</span>
                      <span class="fk-loc-add-txt"><b>${t('Escanear pasta…')}</b><small>${t('Encontra jogos dentro de uma pasta')}</small></span>
                    </button>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        </div>
        <div class="fk-loc-shell">
          <aside class="fk-loc-side" aria-label="${t('Seções de Jogos Locais')}">
            <div class="fk-loc-side-sec">
              <div class="fk-loc-side-hdr">${t('Jogos')}</div>
              ${navBtn('library', t('Biblioteca'), count > 0 ? String(count) : '')}
              ${navBtn('scan', t('Novos jogos'), totalNew > 0 ? String(totalNew) : '')}
            </div>
            <div class="fk-loc-side-sec">
              <div class="fk-loc-side-hdr">${t('Configurações')}</div>
              ${navBtn('folders', t('Pastas monitoradas'), folderCount > 0 ? String(folderCount) : '')}
              ${navBtn('repair', t('Integridade'), brokenCount > 0 ? String(brokenCount) : '')}
              ${navBtn('history', t('Histórico'), '')}
            </div>
          </aside>
          <div class="fk-modal-body fk-loc-body">
            <div class="fk-loc-body-inner">
              ${state.statusMsg ? `<div class="fk-info-banner">${esc(state.statusMsg)}</div>` : ''}
              ${renderManualReviewHtml()}

              <div id="fkLocModalTabHost">
                ${state.tab === 'library' ? buildLibraryHtml(activeInlineCtx, true)
                  : state.tab === 'folders' ? renderFoldersTab()
                  : state.tab === 'scan' ? renderScanTab()
                  : state.tab === 'history' ? renderHistoryTab()
                  : renderRepairTab()}
              </div>
            </div>
          </div>
        </div>
        <div class="fk-loc-foot">
          <span><b>A / Enter</b> ${t('Selecionar')}</span>
          <span><b>B / Esc</b> ${state.addMenuOpen ? t('Fechar menu') : t('Voltar')}</span>
          <span><b>LB / RB</b> ${t('Trocar seção')}</span>
          ${state.tab === 'scan'
            ? '<span><b>X</b> ' + t('Procurar / Importar') + '</span><span><b>Y</b> ' + t('Marcar novos') + '</span>'
            : '<span><b>Y</b> ' + t('Adicionar') + '</span>'}
          ${state.tab === 'folders' ? '<span><b>X</b> ' + t('Adicionar pasta') + '</span>' : ''}
        </div>
      </div>
    `;

    if (state.tab === 'library') {
      const host = modalEl.querySelector('#fkLocModalTabHost');
      if (host) wireLibraryEvents(host, activeInlineCtx, draw, true);
    }

    modalEl.querySelectorAll('[data-ltab]').forEach(b => {
      b.addEventListener('click', () => { state.addMenuOpen = false; state.tab = b.dataset.ltab; draw(); });
    });
    if (state.addMenuOpen) {
      const scr = modalEl.querySelector('.fk-loc-screen');
      if (scr) scr.addEventListener('click', e => {
        if (!e.target.closest('.fk-loc-add-wrap')) { state.addMenuOpen = false; draw(); }
      });
    }

    const tagChk = modalEl.querySelector('#locTagDrive');
    if (tagChk) {
      tagChk.addEventListener('change', async () => {
        const res = await api().localSetConfig({ tagDriveAsFeature: !!tagChk.checked });
        if (res && res.state) state.data = res.state;
        state.statusMsg = t('Preferência de tag de HD salva.');
        draw();
      });
    }

    const scanFilt = modalEl.querySelector('#locScanFilter');
    if (scanFilt) scanFilt.addEventListener('change', () => { state.filterFolder = scanFilt.value; draw(); });
    const histFilt = modalEl.querySelector('#locHistFilter');
    if (histFilt) histFilt.addEventListener('change', () => { state.filterFolder = histFilt.value; draw(); });
    const onlyNew = modalEl.querySelector('#locOnlyNew');
    if (onlyNew) onlyNew.addEventListener('change', () => { state.onlyNew = !!onlyNew.checked; draw(); });

    modalEl.querySelectorAll('[data-scan-idx]').forEach(cb => {
      cb.addEventListener('change', () => {
        const g = state.scanned[Number(cb.dataset.scanIdx)];
        if (g) g.selecionado = !!cb.checked;
        draw();
      });
    });
    modalEl.querySelectorAll('[data-int-idx]').forEach(cb => {
      cb.addEventListener('change', () => {
        if (state.integrity && state.integrity.broken[Number(cb.dataset.intIdx)]) {
          state.integrity.broken[Number(cb.dataset.intIdx)].selected = !!cb.checked;
          draw();
        }
      });
    });
    modalEl.querySelectorAll('[data-rel-idx]').forEach(cb => {
      cb.addEventListener('change', () => {
        const it = state.relinkItems[Number(cb.dataset.relIdx)];
        if (it) it.selecionado = !!cb.checked;
        draw();
      });
    });

    // "Apontar o .exe": o main abre o diálogo e já corrige o caminho; a página só manda o id
    modalEl.querySelectorAll('[data-loc-pick]').forEach(b => {
      b.addEventListener('click', async () => {
        try {
          const r = await api().localPickExeForGame(b.dataset.locPick);
          if (!r || r.canceled) return;
          if (!r.ok) { state.statusMsg = r.error || t('Não deu certo.'); draw(); return; }
          if (r.state) state.data = r.state;
          state.relinkItems = state.relinkItems.filter(x => x.id !== b.dataset.locPick);
          if (state.integrity && Array.isArray(state.integrity.broken)) {
            state.integrity.broken = state.integrity.broken.filter(x => x.id !== b.dataset.locPick);
          }
          triggerFullRescan();
          state.statusMsg = t('Caminho de {nome} corrigido.', { nome: (r.game && r.game.title) || '' });
          draw();
        } catch (e) {
          console.warn('[fork:local] pick exe failed:', e);
          state.statusMsg = t('Não deu certo: {erro}', { erro: (e && e.message) || e });
          draw();
        }
      });
    });

    modalEl.querySelectorAll('[data-loc-rm]').forEach(b => {
      b.addEventListener('click', async () => {
        const res = await api().localRemoveFolder(b.dataset.locRm);
        if (res && res.state) state.data = res.state;
        state.statusMsg = t('Pasta removida do monitoramento.');
        draw();
      });
    });

    modalEl.querySelectorAll('[data-mscan-chk]').forEach(cb => {
      cb.addEventListener('change', () => {
        const it = state.manualScan && state.manualScan.candidates[Number(cb.dataset.mscanChk)];
        if (it) it.selected = !!cb.checked;
        draw();
      });
    });
    modalEl.querySelectorAll('[data-mscan-title]').forEach(inp => {
      inp.addEventListener('input', () => {
        const it = state.manualScan && state.manualScan.candidates[Number(inp.dataset.mscanTitle)];
        if (it) it.title = inp.value;
      });
    });

    modalEl.querySelectorAll('[data-loc]').forEach(b => {
      b.addEventListener('click', async () => {
        const a = b.dataset.loc;
        const f = api();
        if (!f) return;
        if (a === 'close') return closeModal();
        if (a === 'toggleAddMenu') {
          state.addMenuOpen = !state.addMenuOpen;
          draw();
          if (state.addMenuOpen && modalEl) {
            const firstOpt = modalEl.querySelector('.fk-loc-add-opt');
            if (firstOpt) { modalEl.querySelectorAll('.fk-pad-focus').forEach(x => x.classList.remove('fk-pad-focus')); firstOpt.classList.add('fk-pad-focus'); }
          }
          return;
        }
        // IPC com falha não prende em "ocupado"
        try {
        if (a === 'toggleOnlyNew') {
          state.onlyNew = !state.onlyNew;
          draw();
        } else if (a === 'addManualExe') {
          state.addMenuOpen = false;
          if (!f.localPickAndAddExe) return;
          state.busy = true;
          draw();
          const r = await f.localPickAndAddExe();
          state.busy = false;
          if (r && r.canceled) { draw(); return; }
          if (r && r.ok) {
            if (r.state) state.data = r.state;
            state.statusMsg = r.alreadyExists
              ? t('"{jogo}" já estava na sua biblioteca de Jogos Locais.', { jogo: r.game.title })
              : t('"{jogo}" adicionado a Jogos Locais com ícone extraído!', { jogo: r.game.title });
            if (window.FORK_LAZY_COVERS && window.FORK_LAZY_COVERS.refreshLocalIcons) window.FORK_LAZY_COVERS.refreshLocalIcons();
            triggerFullRescan();
          } else {
            state.statusMsg = (r && r.error) || t('Não foi possível adicionar o executável.');
          }
          draw();
        } else if (a === 'scanFolderManual') {
          state.addMenuOpen = false;
          if (!f.localPickFolderToScan) return;
          state.busy = true;
          state.statusMsg = t('Procurando executáveis na pasta selecionada…');
          draw();
          const r = await f.localPickFolderToScan();
          state.busy = false;
          if (r && r.canceled) { state.statusMsg = ''; draw(); return; }
          if (r && r.ok) {
            state.manualScan = {
              folderPath: r.folderPath,
              candidates: (r.candidates || []).map(c => ({ ...c, title: c.suggestedTitle, selected: !!c.recommended && !c.alreadyAdded }))
            };
            state.statusMsg = '';
          } else {
            state.statusMsg = (r && r.error) || t('Não foi possível escanear a pasta.');
          }
          draw();
        } else if (a === 'cancelManualScan') {
          state.manualScan = null;
          draw();
        } else if (a === 'importManualScan') {
          if (!f.localImportScanned || !state.manualScan) return;
          const picked = state.manualScan.candidates
            .filter(c => c.selected && !c.alreadyAdded)
            .map(c => ({ exePath: c.exePath, installDir: c.installDir, title: c.title || c.suggestedTitle }));
          if (!picked.length) return;
          state.busy = true;
          draw();
          const r = await f.localImportScanned(picked);
          state.busy = false;
          if (r && r.ok) {
            if (r.state) state.data = r.state;
            state.manualScan = null;
            state.tab = 'library';
            state.statusMsg = t({ one: '1 jogo importado para Jogos Locais! Capas carregando em segundo plano.', other: '{n} jogos importados para Jogos Locais! Capas carregando em segundo plano.' }, { n: r.imported });
            if (window.FORK_LAZY_COVERS && window.FORK_LAZY_COVERS.refreshLocalIcons) window.FORK_LAZY_COVERS.refreshLocalIcons();
            triggerFullRescan();
          } else {
            state.statusMsg = (r && r.error) || t('Falha ao importar jogos selecionados.');
          }
          draw();
        } else if (a === 'addFolder') {
          const r = await f.localAddFolder();
          if (r && r.ok && r.state) {
            // pasta nova já vai para a busca
            state.data = r.state;
            state.tab = 'scan';
            await runScan(t('Pasta adicionada. Procurando jogos nela…'));
          } else if (r && r.error) {
            state.statusMsg = t('Essa pasta não pode ser monitorada: {erro}', { erro: r.error });
            draw();
          }
        } else if (a === 'applyDrive') {
          const r = await f.localApplyDriveTags();
          if (r && r.state) state.data = r.state;
          await triggerFullRescan();
          state.statusMsg = t('{n} jogo(s) atualizado(s) com a característica do HD.', { n: r.updated || 0 });
          draw();
        } else if (a === 'scan') {
          await runScan();
        } else if (a === 'selAllNew') {
          state.scanned.forEach(g => { if (!g.jaExiste) g.selecionado = true; });
          draw();
        } else if (a === 'importSel') {
          const sel = state.scanned.filter(g => g.selecionado && !g.jaExiste);
          if (!sel.length) return;
          state.busy = true;
          state.statusMsg = t('Importando {n} jogo(s)…', { n: sel.length });
          draw();
          const r = await f.localImport(sel);
          if (r && r.state) state.data = r.state;
          sel.forEach(g => { g.jaExiste = true; g.selecionado = false; });
          state.busy = false;
          state.tab = 'library';
          state.statusMsg = t('{n} jogo(s) importado(s)! Já aparecem abaixo; capas sendo buscadas em segundo plano.', { n: r.imported || 0 });
          if (window.FORK_LAZY_COVERS && window.FORK_LAZY_COVERS.refreshLocalIcons) window.FORK_LAZY_COVERS.refreshLocalIcons();
          triggerFullRescan();
          draw();
        } else if (a === 'clearHist') {
          const r = await f.localClearHistory();
          if (r && r.state) state.data = r.state;
          state.statusMsg = t('Histórico de importação limpo.');
          draw();
        } else if (a === 'checkInt') {
          state.integrity = await f.localCheckIntegrity();
          state.statusMsg = state.integrity.broken.length
            ? t('{n} jogo(s) com pasta ou executável ausente.', { n: state.integrity.broken.length })
            : t('Todos os jogos locais estão íntegros!');
          draw();
        } else if (a === 'goneBroken') {
          // D5: some da lista, fica acinzentado na biblioteca e volta sozinho se o .exe reaparecer
          const ids = ((state.integrity && state.integrity.broken) || []).filter(x => x.selected).map(x => x.id);
          if (!ids.length) return;
          const r = await f.localMarkUninstalled(ids);
          if (r && r.state) state.data = r.state;
          state.integrity = await f.localCheckIntegrity();
          triggerFullRescan();
          state.statusMsg = t('{n} jogo(s) marcado(s) como desinstalado(s).', { n: r.marked || 0 });
          draw();
        } else if (a === 'removeBroken') {
          const ids = ((state.integrity && state.integrity.broken) || []).filter(x => x.selected).map(x => x.id);
          if (!ids.length) return;
          const r = await f.localRemoveGames(ids);
          if (r && r.state) state.data = r.state;
          state.integrity = await f.localCheckIntegrity();
          triggerFullRescan();
          state.statusMsg = t('{n} jogo(s) ausente(s) removido(s).', { n: r.removed || 0 });
          draw();
        } else if (a === 'searchLost') {
          state.statusMsg = t('Procurando novos caminhos nas pastas monitoradas…');
          draw();
          const r = await f.localSearchLost();
          state.relinkItems = (r && r.items) || [];
          const found = state.relinkItems.filter(x => x.novoCaminhoExe).length;
          state.statusMsg = state.relinkItems.length
            ? t('{n} de {total} jogo(s) ausente(s) pronto(s) para relink.', { n: found, total: state.relinkItems.length })
            : t('Nenhum jogo ausente precisando de relink!');
          draw();
        } else if (a === 'relinkSel') {
          const sel = state.relinkItems.filter(x => x.selecionado && x.novoCaminhoExe);
          if (!sel.length) return;
          const r = await f.localRelink(sel);
          if (r && r.state) state.data = r.state;
          sel.forEach(x => { x.selecionado = false; x.status = t('Relinkado'); });
          triggerFullRescan();
          state.statusMsg = t('{n} jogo(s) relinkado(s) com sucesso!', { n: r.relinked || 0 });
          draw();
        }
        } catch (e) {
          console.warn('[fork:local] action failed:', a, e);
          state.busy = false;
          state.statusMsg = t('Não deu certo: {erro}', { erro: (e && e.message) || e });
          if (modalEl) draw();
        }
      });
    });

    restoreFocusKey(prevFocusSel);
  }

  // busca única
  async function runScan(msg) {
    const f = api();
    if (!f || !f.localScan || state.busy) return;
    state.busy = true;
    state.statusMsg = msg || t('Procurando jogos nas pastas monitoradas…');
    if (modalEl) draw();
    try {
      const r = await f.localScan();
      state.scanned = (r && r.found) || [];
      if (state.data && r && r.stats) state.data.stats = r.stats;
      const novos = state.scanned.filter(x => !x.jaExiste).length;
      state.statusMsg = novos
        ? t('{n} jogo(s) novo(s) encontrado(s). Marque os que quer na biblioteca e importe.', { n: novos })
        : t('Nenhum jogo novo. {n} jogo(s) nas pastas já estão na biblioteca.', { n: state.scanned.length });
    } catch (e) {
      state.statusMsg = `A busca falhou: ${(e && e.message) || e}`;
    } finally {
      state.busy = false;
    }
    if (modalEl) draw();
  }

  function setFocusEl(el) {
    if (!modalEl || !el) return;
    modalEl.querySelectorAll('.fk-pad-focus').forEach(x => x.classList.remove('fk-pad-focus'));
    el.classList.add('fk-pad-focus');
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* ignore */ }
  }

  function firstBodyTarget() {
    const body = modalEl && modalEl.querySelector('.fk-loc-body');
    if (!body) return null;
    return body.querySelector('button:not([disabled]), input:not([disabled]), select:not([disabled]), .fk-loc-card, [tabindex="0"]');
  }

  function handleModalAction(act) {
    if (!modalEl) return false;
    // 1) Menu "+ Adicionar" aberto: prende o foco nas 2 opções (.exe / Escanear pasta)
    if (state.addMenuOpen) {
      const opts = [...modalEl.querySelectorAll('.fk-loc-add-opt:not([disabled])')];
      const cur = modalEl.querySelector('.fk-loc-add-opt.fk-pad-focus');
      const idx = Math.max(0, opts.indexOf(cur));
      if (act === 'up' || act === 'down') {
        if (opts.length) setFocusEl(opts[(idx + (act === 'down' ? 1 : opts.length - 1)) % opts.length]);
        return true;
      }
      if (act === 'ok') {
        if (opts[idx]) opts[idx].click();
        return true;
      }
      if (act === 'back' || act === 'left' || act === 'right') {
        state.addMenuOpen = false;
        draw();
        const trig = modalEl.querySelector('[data-loc="toggleAddMenu"]');
        if (trig) setFocusEl(trig);
        return true;
      }
      return true;
    }

    // 2) LB / RB troca seção de qualquer lugar e mantém foco na lateral
    if (act === 'lb' || act === 'rb') {
      const i = MODAL_TABS.indexOf(state.tab);
      const next = MODAL_TABS[(i + (act === 'rb' ? 1 : MODAL_TABS.length - 1)) % MODAL_TABS.length];
      state.tab = next;
      draw();
      const nav = modalEl.querySelector(`[data-ltab="${state.tab}"]`);
      if (nav) setFocusEl(nav);
      return true;
    }

    // 3) Navegação estilo Configurações de Console: barra lateral <-> conteúdo
    const cur = modalEl.querySelector('.fk-pad-focus');
    const inSide = !!(cur && cur.closest('.fk-loc-side'));
    if (inSide) {
      if (act === 'up' || act === 'down') {
        const i = MODAL_TABS.indexOf(state.tab);
        const next = MODAL_TABS[(i + (act === 'down' ? 1 : MODAL_TABS.length - 1)) % MODAL_TABS.length];
        state.tab = next;
        draw();
        const nav = modalEl.querySelector(`[data-ltab="${state.tab}"]`);
        if (nav) setFocusEl(nav);
        return true;
      }
      if (act === 'right' || act === 'ok') {
        const target = firstBodyTarget();
        if (target) { setFocusEl(target); return true; }
        return true;
      }
      if (act === 'left') return true;
    } else if (cur && cur.closest('.fk-loc-body') && act === 'left') {
      // Se não houver nenhum controle clicável à esquerda na mesma linha do conteúdo, volta para a barra lateral
      const r0 = cur.getBoundingClientRect();
      const body = modalEl.querySelector('.fk-loc-body');
      const items = [...body.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), .fk-loc-card')];
      const hasLeft = items.some(el => {
        if (el === cur) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right <= r0.left + 8 && Math.abs((r.top + r.bottom) / 2 - (r0.top + r0.bottom) / 2) < Math.max(r0.height, r.height) * 0.85;
      });
      if (!hasLeft) {
        const nav = modalEl.querySelector(`[data-ltab="${state.tab}"]`);
        if (nav) { setFocusEl(nav); return true; }
      }
    }

    // 4) Atalhos diretos X e Y
    if (act === 'x') {
      if (state.tab === 'scan') {
        const imp = modalEl.querySelector('[data-loc="importSel"]:not([disabled])');
        if (imp) { imp.click(); return true; }
        const sc = modalEl.querySelector('[data-loc="scan"]:not([disabled])');
        if (sc) { sc.click(); return true; }
      } else if (state.tab === 'folders') {
        const add = modalEl.querySelector('[data-loc="addFolder"]:not([disabled])');
        if (add) { add.click(); return true; }
      } else if (state.tab === 'repair') {
        const chk = modalEl.querySelector('[data-loc="checkInt"]:not([disabled])');
        if (chk) { chk.click(); return true; }
      }
      return false;
    }
    if (act === 'y') {
      if (state.tab === 'scan') {
        const selAll = modalEl.querySelector('[data-loc="selAllNew"]:not([disabled])');
        if (selAll) { selAll.click(); return true; }
      } else if (!state.busy) {
        state.addMenuOpen = true;
        draw();
        const firstOpt = modalEl.querySelector('.fk-loc-add-opt');
        if (firstOpt) setFocusEl(firstOpt);
        return true;
      }
    }
    return false;
  }

  function openModal(initialTab = 'library', { autoScan = false } = {}) {
    if (modalEl) closeModal();
    state.tab = initialTab || 'library';
    state.addMenuOpen = false;
    state.statusMsg = '';
    if (window.FORK_MODAL && window.FORK_MODAL.open) {
      modalEl = window.FORK_MODAL.open({
        id: 'fkLocalLibModal',
        className: 'fk-loc-screen-back',
        ariaLabel: t('Jogos Locais'),
        html: '<div class="fk-modal fk-loc-screen"></div>',
        onAction: handleModalAction,
        onClose: () => { modalEl = null; }
      });
    } else {
      modalEl = document.createElement('div');
      modalEl.className = 'fk-modal-backdrop fk-loc-screen-back';
      modalEl.id = 'fkLocalLibModal';
      modalEl._fkClose = () => { if (modalEl) { modalEl.remove(); modalEl = null; } };
      modalEl._fkHandleAction = handleModalAction;
      modalEl.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
      modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
      document.body.appendChild(modalEl);
    }
    draw();
    // pelo aviso de jogos novos a lista vem varrida; fora dele não lê o disco
    Promise.resolve(loadState(false)).then(() => { if (autoScan && modalEl && state.tab === 'scan' && !state.busy) runScan(); });
  }

  // ── Ao jogar (JOGOS-LOCAIS-SAUDE D3): o .exe sumiu? Oferece procurar em vez de dar erro ──────────────
  // O manager chama guardLaunch antes de abrir um jogo local; se o .exe está lá, `go` roda na hora (um stat só).
  let launchPass = '';
  const consumePass = id => { if (launchPass && launchPass === id) { launchPass = ''; return true; } return false; };

  const guarding = new Set(); // clique duplo em Jogar: uma conferência por jogo de cada vez
  async function guardLaunch(game, go) {
    const f = api();
    // sem a ponte: segue o fluxo de sempre (com a passagem, senão o manager chamaria a guarda de novo, sem fim)
    if (!f || !f.localCheckGame) { launchPass = game.id; return go(); }
    if (guarding.has(game.id)) return;
    guarding.add(game.id);
    let chk = null;
    try { chk = await f.localCheckGame(game.id); } catch (e) { console.warn('[fork:local] checkGame failed:', e); } finally { guarding.delete(game.id); }
    // sem resposta ou jogo que o gerenciador não conhece: segue o fluxo de sempre (o upstream mostra o erro)
    if (!chk || !chk.known || (chk.present && !chk.uninstalled)) { launchPass = game.id; return go(); }
    openMissingDialog(game, chk, go);
  }

  function openMissingDialog(game, chk, go) {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) return;
    const st = { phase: 'ask', item: null, msg: '' };
    const play = () => { launchPass = game.id; window.FORK_MODAL.closeAll(); go(); };
    const back = window.FORK_MODAL.open({
      className: 'fk-locg-back',
      ariaLabel: t('{nome} não está mais no lugar', { nome: game.title || '' }),
      html: '<div class="fk-modal fk-locg" data-locg="root"></div>'
    });
    const root = back.querySelector('[data-locg="root"]');
    const btn = (id, label, primary) => `<button type="button" class="fk-locg-btn${primary ? ' primary' : ''}" data-locg="${id}" data-fx>${label}</button>`;

    function draw() {
      const where = chk.exePath ? `<p class="fk-locg-path">${esc(chk.exePath)}</p>` : '';
      let body = '';
      let acts = '';
      if (st.phase === 'ask') {
        body = `<p>${chk.uninstalled
          ? t('Este jogo está marcado como desinstalado. O Orbitals pode procurar nas suas pastas se ele voltou para outro lugar.')
          : t('O executável não está mais onde estava. Ele pode ter mudado de pasta ou de HD.')}</p>${where}`;
        acts = btn('search', t('Procurar agora'), true) + btn('pick', t('Apontar o .exe')) + (chk.uninstalled ? '' : btn('gone', t('Marcar como desinstalado'))) + btn('cancel', t('Cancelar'));
      } else if (st.phase === 'searching' || st.phase === 'saving') {
        body = `<p role="status">${st.phase === 'saving' ? t('Atualizando a biblioteca…') : t('Procurando nas pastas monitoradas e nos outros HDs…')}</p>`;
        acts = btn('cancel', t('Cancelar'));
      } else if (st.phase === 'found') {
        body = `<p>${t('Achamos o jogo neste lugar:')}</p><p class="fk-locg-path is-new">${esc(st.item.novoCaminhoExe)}</p>`;
        acts = btn('use', t('Usar este lugar e jogar'), true) + btn('pick', t('Escolher outro .exe')) + btn('cancel', t('Cancelar'));
      } else {
        body = `<p>${t('Não achamos o jogo nas suas pastas. Se você sabe onde ele está, aponte o .exe.')}</p>${where}`;
        acts = btn('pick', t('Apontar o .exe'), true) + (chk.uninstalled ? '' : btn('gone', t('Marcar como desinstalado'))) + btn('cancel', t('Cancelar'));
      }
      root.innerHTML = `
        <h2>${t('{nome} não está mais no lugar', { nome: esc(game.title || '') })}</h2>
        ${body}
        ${st.msg ? `<p class="fk-locg-msg" role="status">${esc(st.msg)}</p>` : ''}
        <div class="fk-locg-acts">${acts}</div>`;
      const first = root.querySelector('.fk-locg-btn');
      if (first) { root.querySelectorAll('.fk-pad-focus').forEach(x => x.classList.remove('fk-pad-focus')); first.classList.add('fk-pad-focus'); }
    }

    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-locg]');
      if (!b || b.dataset.locg === 'root') return;
      const a = b.dataset.locg;
      const f = api();
      try {
        if (a === 'cancel') { back._fkClose(); return; }
        if (a === 'search') {
          st.phase = 'searching'; st.msg = ''; draw();
          const r = await f.localSearchLost();
          if (!back.isConnected) return; // fechou enquanto procurava
          const it = ((r && r.items) || []).find(x => x.id === game.id);
          st.item = it && it.novoCaminhoExe ? it : null;
          st.phase = st.item ? 'found' : 'notfound';
          draw();
        } else if (a === 'use' && st.item) {
          const r = await f.localRelink([st.item]);
          // o main só abre o jogo pelo caminho novo depois que a biblioteca relê (pcgames)
          if (r && r.relinked) {
            st.phase = 'saving'; draw();
            await triggerFullRescan();
            if (back.isConnected) play(); // Cancelar durante a releitura: corrigido, mas não abre o jogo
            return;
          }
          st.msg = t('Não deu para usar esse lugar. Aponte o .exe.'); st.phase = 'notfound'; draw();
        } else if (a === 'pick') {
          const r = await f.localPickExeForGame(game.id);
          if (!r || r.canceled) return;
          if (!back.isConnected) { triggerFullRescan(); return; }
          if (!r.ok) { st.msg = r.error || t('Não deu certo.'); draw(); return; }
          st.phase = 'saving'; draw();
          await triggerFullRescan();
          if (back.isConnected) play();
        } else if (a === 'gone') {
          await f.localMarkUninstalled([game.id]);
          triggerFullRescan();
          back._fkClose();
        }
      } catch (err) {
        console.warn('[fork:local] missing-game dialog:', a, err);
        st.msg = t('Não deu certo: {erro}', { erro: (err && err.message) || err });
        if (st.phase === 'searching') st.phase = 'ask';
        draw();
      }
    });
    draw();
  }

  return {
    openModal,
    closeModal,
    renderInto,
    refreshInlineIfMounted,
    guardLaunch,
    consumePass
  };
})();
