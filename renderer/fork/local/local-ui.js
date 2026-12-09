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
    tab: 'library', // 'library' | 'folders' | 'history' (D1)
    libView: 'grid', // dentro da Biblioteca: 'grid' | 'new' (jogos novos) | 'fix' (corrigir)
    data: null,
    scanned: [],
    filterFolder: 'ALL',
    integrity: null,
    relinkItems: [],
    fixItems: [], // D2: { id, nome, antigo, novo: { exe, dir, certo } | null, marcado }
    checking: false,
    checks: [], // D8: conferências gravadas no main (library-checks.json), mais nova primeiro
    openCheck: 0, // conferência aberta na linha do tempo (at)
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
    // D2: selo no card e faixas no topo (só na tela de Jogos Locais)
    const health = new Map(state.fixItems.map(x => [x.id, x.novo ? 'moved' : 'gone']));
    const nMoved = state.fixItems.filter(x => x.novo).length;
    const nGone = state.fixItems.length - nMoved;
    const nNew = newFound().length;
    const ICO_WARN = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.01"/></svg>';
    const topHtml = !isModal ? '' : `
      <div class="fk-loc-actions">
        <button type="button" class="fk-locs-btn is-main" data-loc="openNew">${t('Procurar novos jogos')}</button>
        <button type="button" class="fk-locs-btn" data-loc="checkNow" ${state.checking ? 'disabled' : ''}>${state.checking ? t('Conferindo…') : t('Conferir agora')}</button>
      </div>
      ${state.fixItems.length ? `
        <div class="fk-loc-banner is-attn">
          <span class="fk-loc-banner-ico">${ICO_WARN}</span>
          <div class="fk-loc-banner-txt">
            <b>${t({ one: '1 jogo precisa de atenção', other: '{n} jogos precisam de atenção' }, { n: state.fixItems.length })}</b>
            <small>${[nMoved ? t({ one: '1 mudou de lugar', other: '{n} mudaram de lugar' }, { n: nMoved }) : '', nGone ? t({ one: '1 sumiu', other: '{n} sumiram' }, { n: nGone }) : ''].filter(Boolean).join(' · ')}</small>
          </div>
          <button type="button" class="fk-locs-btn is-main" data-loc="openFix">${t('Corrigir')}</button>
        </div>` : ''}
      ${nNew ? `
        <div class="fk-loc-banner">
          <div class="fk-loc-banner-txt"><b>${t({ one: '1 jogo novo nas suas pastas', other: '{n} jogos novos nas suas pastas' }, { n: nNew })}</b></div>
          <button type="button" class="fk-locs-btn" data-loc="openNew">${t('Ver e importar')}</button>
        </div>` : ''}`;

    return `
      <div class="fk-loc-lib-wrap">
        ${topHtml}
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
                ${t('Procurar novos jogos')}
              </button>
              <button type="button" class="fk-btn small" data-loclib-act="openManage">
                ${t('Pastas e conferência')}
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
                <div class="fk-loc-card${g.uninstalled || health.get(g.id) === 'gone' ? ' is-gone' : ''}" data-loc-play="${esc(g.id)}" tabindex="0">
                  <div class="fk-loc-poster">
                    ${cov ? `<img class="fk-loc-cov" src="${esc(cov)}" alt="${esc(g.title)}" loading="lazy" decoding="async">` : fallbackInner}
                    ${g.driveTag ? `<span class="fk-loc-drive-badge">${esc(g.driveTag)}</span>` : ''}
                    ${health.has(g.id) ? `<span class="fk-loc-health${health.get(g.id) === 'gone' ? ' is-alert' : ''}">${health.get(g.id) === 'gone' ? t('Sumiu') : t('Mudou de lugar')}</span>`
                      : g.uninstalled ? `<span class="fk-loc-health">${t('Desinstalado')}</span>` : ''}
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


  // ── Pastas (D1) ───────────────────────────────────────────────────────────────────────────────
  function renderFoldersTab() {
    const d = state.data || { pastas: [], tagDriveAsFeature: false, gamesCount: 0, stats: [] };
    const statsByPath = new Map((d.stats || []).map(x => [x.pasta, x]));
    return `
      <section class="fk-loc-sec">
        <div class="fk-loc-sec-head">
          <div>
            <h3>${t('Pastas monitoradas')}</h3>
            <p>${t('O Orbitals procura jogos dentro destas pastas e confere se eles continuam lá.')}</p>
          </div>
          <button type="button" class="fk-locs-btn is-main" data-loc="addFolder">${t('Adicionar pasta')}</button>
        </div>
        ${d.pastas.length ? `
          <div class="fk-loc-rows">
            ${d.pastas.map(p => {
              const st = statsByPath.get(p);
              const sub = !st ? '' : !st.accessible
                ? `<span class="fk-loc-chip is-alert">${t('Não responde')}</span>`
                : `<span>${t({ one: '1 jogo nesta pasta', other: '{n} jogos nesta pasta' }, { n: st.pastasVinculadas })}</span>`;
              return `
                <div class="fk-loc-rowx">
                  <div class="fk-loc-rowx-main">
                    <div class="fk-loc-rowx-title fk-loc-path">${esc(p)}</div>
                    <div class="fk-loc-rowx-sub">${sub}</div>
                  </div>
                  <button type="button" class="fk-locs-btn" data-loc-rm="${esc(p)}">${t('Parar de monitorar')}</button>
                </div>`;
            }).join('')}
          </div>
        ` : `<div class="fk-loc-note">${t('Nenhuma pasta ainda. Adicione a pasta onde seus jogos estão instalados.')}</div>`}
      </section>

      <section class="fk-loc-sec">
        <div class="fk-loc-sec-head">
          <div>
            <h3>${t('Nome do HD no jogo')}</h3>
            <p>${t('Mostra de qual HD o jogo veio (ex.: "HD D:") no card e nos filtros.')}</p>
          </div>
        </div>
        <label class="fk-loc-check">
          <input type="checkbox" id="locTagDrive" ${d.tagDriveAsFeature ? 'checked' : ''}>
          <span>${t('Marcar o HD ao importar')}</span>
        </label>
        <div><button type="button" class="fk-locs-btn" data-loc="applyDrive">${t('Marcar nos jogos que já estão na biblioteca')}</button></div>
      </section>
    `;
  }

  // ── Biblioteca › Jogos novos (D1): a busca de novos mora dentro da Biblioteca ──────────────────
  function newFound() { return state.scanned.filter(g => !g.jaExiste && !g.mudouDeLugar); }
  function movedFound() { return state.scanned.filter(g => g.mudouDeLugar); }

  function renderNewPanel() {
    const opts = folderOptions();
    const novos = newFound().filter(g => state.filterFolder === 'ALL' || g.pastaMonitoradaPai === state.filterFolder);
    const moved = movedFound();
    const sel = newFound().filter(g => g.selecionado).length;
    return `
      <div class="fk-loc-panel-head">
        <button type="button" class="fk-locs-btn" data-loc="backToGrid">${t('Voltar para a biblioteca')}</button>
        <h3>${t('Jogos novos nas suas pastas')}</h3>
      </div>
      <div class="fk-loc-actions">
        <button type="button" class="fk-locs-btn" data-loc="scan" ${state.busy ? 'disabled' : ''}>${state.busy ? t('Procurando…') : t('Procurar de novo')}</button>
        ${opts.length > 2 ? `
          <select id="locScanFilter" class="fk-select-inline" aria-label="${t('Filtrar por pasta')}">
            ${opts.map(p => `<option value="${esc(p)}" ${state.filterFolder === p ? 'selected' : ''}>${p === 'ALL' ? t('Todas as pastas') : esc(p)}</option>`).join('')}
          </select>` : ''}
        <span class="fk-loc-grow"></span>
        ${novos.length ? `<button type="button" class="fk-locs-btn" data-loc="selAllNew">${t('Marcar todos')}</button>` : ''}
        <button type="button" class="fk-locs-btn is-main" data-loc="importSel" ${sel === 0 ? 'disabled' : ''}>${t('Importar ({n})', { n: sel })}</button>
      </div>
      ${moved.length ? `
        <div class="fk-loc-group-hdr">${t('Mudaram de lugar: já estão na biblioteca')}</div>
        <div class="fk-loc-rows">
          ${moved.map(g => `
            <div class="fk-loc-rowx">
              <div class="fk-loc-rowx-main">
                <div class="fk-loc-rowx-title">${esc(g.jogoNome || g.nome)} <span class="fk-loc-chip">${t('Mudou de lugar')}</span></div>
                <div class="fk-loc-rowx-sub fk-loc-path">${esc(g.caminhoExe)}</div>
              </div>
              <button type="button" class="fk-locs-btn is-main" data-loc-fixscan="${state.scanned.indexOf(g)}">${t('Corrigir o caminho')}</button>
            </div>`).join('')}
        </div>` : ''}
      ${novos.length ? `
        <div class="fk-loc-group-hdr">${t('Novos')}</div>
        <div class="fk-loc-rows">
          ${novos.map(g => `
            <label class="fk-loc-rowx is-pick${g.selecionado ? ' is-on' : ''}">
              <input type="checkbox" data-scan-idx="${state.scanned.indexOf(g)}" ${g.selecionado ? 'checked' : ''}>
              <div class="fk-loc-rowx-main">
                <div class="fk-loc-rowx-title">${esc(g.nome)}${g.driveTag ? ` <span class="fk-loc-chip">${esc(g.driveTag)}</span>` : ''}</div>
                <div class="fk-loc-rowx-sub fk-loc-path">${esc(g.caminhoExe)}</div>
              </div>
            </label>`).join('')}
        </div>` : `<div class="fk-loc-note">${state.busy || state.checking ? t('Procurando jogos nas pastas monitoradas…') : state.scanned.length ? t('Nenhum jogo novo. Tudo o que está nas pastas já está na biblioteca.') : t('Clique em "Procurar de novo" para olhar as pastas monitoradas.')}</div>`}
    `;
  }

  // ── Biblioteca › Corrigir (D2): mudou de lugar → Aceitar; sumiu → Apontar o .exe ou Desinstalado ─
  // Junta o que a conferência (broken), a busca (relink) e a varredura (scan) acharam, guardando a marca da pessoa.
  function buildFixItems() {
    const prev = new Map(state.fixItems.map(x => [x.id, x]));
    const rel = new Map(state.relinkItems.map(r => [r.id, r]));
    const viaScan = new Map(movedFound().map(s => [s.jogoId, s]));
    state.fixItems = ((state.integrity && state.integrity.broken) || []).map(b => {
      const r = rel.get(b.id);
      const s = viaScan.get(b.id);
      const novo = r && r.novoCaminhoExe
        ? { exe: r.novoCaminhoExe, dir: r.novoInstallDir, certo: r.confianca === 'certain', marcar: !!r.selecionado }
        : s ? { exe: s.caminhoExe, dir: s.pastaRaiz, certo: !!s.mesmoTamanho, marcar: !!s.mesmoTamanho } : null;
      const old = prev.get(b.id);
      return {
        id: b.id,
        nome: b.name,
        antigo: b.exePath || b.installDir,
        novo,
        marcado: !!novo && (old && old.novo && old.novo.exe === novo.exe ? old.marcado : novo.marcar)
      };
    });
  }

  function renderFixPanel() {
    const items = state.fixItems;
    const moved = items.filter(x => x.novo);
    const gone = items.filter(x => !x.novo);
    const sel = moved.filter(x => x.marcado).length;
    const row = (it, body, acts) => `
      <div class="fk-loc-rowx${it.novo ? ' is-pick' : ''}${it.marcado ? ' is-on' : ''}">
        ${it.novo ? `<input type="checkbox" data-fix-idx="${items.indexOf(it)}" ${it.marcado ? 'checked' : ''} aria-label="${esc(it.nome)}">` : ''}
        <div class="fk-loc-rowx-main">${body}</div>
        <div class="fk-loc-rowx-acts">${acts}</div>
      </div>`;
    return `
      <div class="fk-loc-panel-head">
        <button type="button" class="fk-locs-btn" data-loc="backToGrid">${t('Voltar para a biblioteca')}</button>
        <h3>${t('Corrigir jogos')}</h3>
      </div>
      <div class="fk-loc-actions">
        <button type="button" class="fk-locs-btn" data-loc="checkNow" ${state.checking ? 'disabled' : ''}>${state.checking ? t('Conferindo…') : t('Conferir de novo')}</button>
        <span class="fk-loc-grow"></span>
        ${moved.length ? `<button type="button" class="fk-locs-btn is-main" data-loc="acceptFix" ${sel === 0 ? 'disabled' : ''}>${t('Aceitar marcados ({n})', { n: sel })}</button>` : ''}
      </div>
      ${moved.length ? `
        <div class="fk-loc-group-hdr">${t('Mudaram de lugar')}</div>
        <div class="fk-loc-rows">
          ${moved.map(it => row(it, `
            <div class="fk-loc-rowx-title">${esc(it.nome)} <span class="fk-loc-chip">${it.novo.certo ? t('Mesmo arquivo') : t('Confira')}</span></div>
            <div class="fk-loc-rowx-sub fk-loc-path is-old">${t('Estava em')} ${esc(it.antigo)}</div>
            <div class="fk-loc-rowx-sub fk-loc-path">${t('Agora em')} ${esc(it.novo.exe)}</div>`,
            `<button type="button" class="fk-locs-btn" data-loc-pick="${esc(it.id)}">${t('Escolher outro .exe')}</button>`)).join('')}
        </div>` : ''}
      ${gone.length ? `
        <div class="fk-loc-group-hdr">${t('Não achamos')}</div>
        <div class="fk-loc-rows">
          ${gone.map(it => row(it, `
            <div class="fk-loc-rowx-title">${esc(it.nome)} <span class="fk-loc-chip is-alert">${t('Sumiu')}</span></div>
            <div class="fk-loc-rowx-sub fk-loc-path is-old">${t('Estava em')} ${esc(it.antigo)}</div>`,
            `<button type="button" class="fk-locs-btn" data-loc-pick="${esc(it.id)}">${t('Apontar o .exe')}</button>
             <button type="button" class="fk-locs-btn" data-loc-gone="${esc(it.id)}">${t('Desinstalado')}</button>`)).join('')}
        </div>` : ''}
      ${!items.length ? `<div class="fk-loc-note">${state.checking ? t('Conferindo se os jogos continuam no lugar…') : t('Tudo certo: todos os jogos estão no lugar.')}</div>` : ''}
    `;
  }

  // ── Logs da biblioteca (D8; a fatia 5 acrescenta as conferências) ─────────────────────────────
  // "dd/mm/aaaa hh:mm:ss" (data das importações) → ms, para entrar na mesma linha do tempo das conferências
  function brDateMs(v) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v || ''));
    return m ? new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime() : 0;
  }

  function fmtWhen(ms) {
    try { return new Date(ms).toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(ms); }
  }

  // uma linha por fonte: "12 conferidos · 1 corrigido · 2 sumiram"
  function sourceSummary(f) {
    if (f.naoLida) return t('Não deu para ler (desligado ou HD fora)');
    if (f.suspeita) return t('{n} sumiram de uma vez: parece HD fora, conferimos de novo na próxima', { n: f.sumidos || 0 });
    const parts = [t({ one: '1 conferido', other: '{n} conferidos' }, { n: f.conferidos || 0 })];
    if (f.primeira) parts.push(t('primeira conferência'));
    if (f.novos) parts.push(t({ one: '1 novo', other: '{n} novos' }, { n: f.novos }));
    if (f.movidos) parts.push(t({ one: '1 mudou de lugar', other: '{n} mudaram de lugar' }, { n: f.movidos }));
    if (f.corrigidos) parts.push(t({ one: '1 corrigido sozinho', other: '{n} corrigidos sozinhos' }, { n: f.corrigidos }));
    if (f.sumidos) parts.push(t({ one: '1 sumiu', other: '{n} sumiram' }, { n: f.sumidos }));
    return parts.join(' · ');
  }

  function sourceName(f) { return f.tipo === 'local' ? t('Jogos Locais') : esc(f.nome); }

  function renderCheckRow(c) {
    const fontes = Array.isArray(c.fontes) ? c.fontes : [];
    const open = state.openCheck === c.at;
    const issues = fontes.reduce((a, f) => a + (f.sumidos || 0) + (f.movidos || 0), 0);
    const names = f => {
      const n = f.nomes || {};
      const grp = (label, list) => (Array.isArray(list) && list.length ? `<div class="fk-loc-rowx-sub">${label}: ${list.map(esc).join(', ')}</div>` : '');
      return grp(t('Corrigidos'), n.corrigidos) + grp(t('Mudaram de lugar'), n.movidos) + grp(t('Sumiram'), n.sumidos) + grp(t('Novos'), n.novos);
    };
    return `
      <button type="button" class="fk-loc-rowx fk-loc-checkrow${issues ? ' has-issues' : ''}" data-loc-check="${Number(c.at) || 0}" aria-expanded="${open}">
        <div class="fk-loc-rowx-main">
          <div class="fk-loc-rowx-title">${c.tipo === 'semanal' ? t('Conferência semanal') : t('Conferência manual')}</div>
          <div class="fk-loc-rowx-sub">${fontes.length ? fontes.map(f => `${sourceName(f)}: ${esc(sourceSummary(f))}`).slice(0, open ? 99 : 2).join(' — ') + (!open && fontes.length > 2 ? ' …' : '') : t('Nada para conferir.')}</div>
          ${open ? fontes.map(names).join('') : ''}
        </div>
        <div class="fk-loc-rowx-side">${esc(fmtWhen(c.at))}</div>
      </button>`;
  }

  function renderLogsTab() {
    const d = state.data || { historicoImportacoes: [] };
    const opts = folderOptions();
    const all = state.filterFolder === 'ALL';
    const imports = (d.historicoImportacoes || []).filter(h => all || h.pastaMonitoradaPai === state.filterFolder)
      .map(h => ({ at: brDateMs(h.dataImportacao), h }));
    // conferências valem para a biblioteca toda: aparecem só sem filtro de pasta
    const checks = all ? state.checks.map(c => ({ at: Number(c.at) || 0, c })) : [];
    const list = imports.concat(checks).sort((x, y) => y.at - x.at).slice(0, 150); // listas-grandes: o resto fica no arquivo
    return `
      <section class="fk-loc-sec">
        <div class="fk-loc-sec-head">
          <div>
            <h3>${t('Logs da biblioteca')}</h3>
            <p>${t('Conferências (Jogos Locais, emuladores e Steam) e jogos importados, do mais novo para o mais antigo.')}</p>
          </div>
          ${list.length ? `<button type="button" class="fk-locs-btn" data-loc="clearHist">${t('Limpar')}</button>` : ''}
        </div>
        ${opts.length > 2 ? `
          <div class="fk-loc-actions">
            <select id="locHistFilter" class="fk-select-inline" aria-label="${t('Filtrar por pasta')}">
              ${opts.map(p => `<option value="${esc(p)}" ${state.filterFolder === p ? 'selected' : ''}>${p === 'ALL' ? t('Todas as pastas') : esc(p)}</option>`).join('')}
            </select>
          </div>` : ''}
        ${list.length ? `
          <div class="fk-loc-rows">
            ${list.map(x => x.c ? renderCheckRow(x.c) : `
              <div class="fk-loc-rowx">
                <div class="fk-loc-rowx-main">
                  <div class="fk-loc-rowx-title">${esc(x.h.nomeJogo)}</div>
                  <div class="fk-loc-rowx-sub fk-loc-path">${t('Importado de')} ${esc(x.h.origem)}</div>
                </div>
                <div class="fk-loc-rowx-side">${esc(x.h.dataImportacao)}</div>
              </div>`).join('')}
          </div>
        ` : `<div class="fk-loc-note">${t('Nenhum registro ainda.')}</div>`}
      </section>
    `;
  }

  async function loadChecks() {
    const f = api();
    if (!f || !f.localChecksList) return;
    try {
      const list = await f.localChecksList();
      state.checks = Array.isArray(list) ? list : [];
    } catch (e) {
      console.warn('[fork:local] library logs failed:', e);
    }
    if (modalEl && state.tab === 'history') draw();
  }

  // "Conferir agora" (D8): grava a conferência manual; abrir a tela também confere, mas não vira registro
  async function recordManualCheck() {
    const f = api();
    if (!f || !f.localChecksRecord || !state.integrity) return;
    try {
      const fix = state.fixItems || [];
      await f.localChecksRecord({
        conferidos: state.integrity.totalChecked || 0,
        novos: newFound().length,
        movidos: fix.filter(x => x.novo).length,
        sumidos: fix.filter(x => !x.novo).length
      });
      await loadChecks();
    } catch (e) {
      console.warn('[fork:local] library log save failed:', e);
    }
  }

  // ── Conferência (D3): ao abrir a tela e no "Conferir agora" ───────────────────────────────────
  // Um stat por jogo; a busca de lugar novo só roda se alguém sumiu; a varredura de novos vem junto.
  async function checkHealth() {
    const f = api();
    if (!f || !f.localCheckIntegrity || state.checking) return;
    state.checking = true;
    if (modalEl) draw();
    try {
      state.integrity = await f.localCheckIntegrity();
      if (state.integrity && state.integrity.returned) triggerFullRescan();
      const lost = (state.integrity && state.integrity.broken) || [];
      state.relinkItems = lost.length && f.localSearchLost ? (((await f.localSearchLost()) || {}).items || []) : [];
      if (f.localScan && !state.busy) {
        const r = await f.localScan();
        // importação ou busca manual começou durante o await: o resultado dela vale, não este
        if (!state.busy) state.scanned = (r && r.found) || [];
        if (state.data && r && r.stats) state.data.stats = r.stats;
      }
      buildFixItems();
    } catch (e) {
      console.warn('[fork:local] health check failed:', e);
      state.statusMsg = t('Não deu para conferir agora: {erro}', { erro: (e && e.message) || e });
    } finally {
      state.checking = false;
    }
    if (modalEl) draw();
    if (activeInlineHost) refreshInlineIfMounted();
  }

  // jogo corrigido: sai da lista de correções, da busca e da varredura
  function forgetFixed(ids) {
    const set = new Set(ids.map(String));
    state.fixItems = state.fixItems.filter(x => !set.has(x.id));
    state.relinkItems = state.relinkItems.filter(x => !set.has(x.id));
    state.scanned = state.scanned.filter(x => !(x.mudouDeLugar && set.has(x.jogoId)));
    if (state.integrity && Array.isArray(state.integrity.broken)) state.integrity.broken = state.integrity.broken.filter(x => !set.has(x.id));
  }

  async function relinkAndRefresh(items) {
    const f = api();
    if (!f || !f.localRelink || !items.length) return;
    try {
      const r = await f.localRelink(items);
      if (r && r.state) state.data = r.state;
      const ok = (r && r.relinked) || 0;
      // o main não diz quais recusou: tudo certo some da lista; senão, confere de novo e a lista mostra o que sobrou
      if (ok === items.length) forgetFixed(items.map(x => x.id));
      triggerFullRescan();
      state.statusMsg = ok === items.length
        ? t({ one: 'Caminho corrigido. O jogo continua com o tempo jogado e a capa.', other: '{n} caminhos corrigidos. Os jogos continuam com o tempo jogado e a capa.' }, { n: ok })
        : t('{n} de {total} corrigido(s). Para os outros, use "Escolher outro .exe".', { n: ok, total: items.length });
      if (!state.fixItems.length && state.libView === 'fix') state.libView = 'grid';
      if (ok < items.length) { const msg = state.statusMsg; await checkHealth(); state.statusMsg = msg; }
    } catch (e) {
      console.warn('[fork:local] relink failed:', e);
      state.statusMsg = t('Não deu certo: {erro}', { erro: (e && e.message) || e });
    }
    if (modalEl) draw();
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
            <button type="button" class="fk-btn primary small" data-loc="importManualScan"${selCount === 0 || state.busy ? ' disabled' : ''}>${t('Importar selecionados ({n})', { n: selCount })}</button>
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

  const MODAL_TABS = ['library', 'folders', 'history'];
  // nomes antigos de aba (atalhos, Configurações, aviso de jogo novo) caem na Biblioteca certa
  const OLD_TAB = { scan: ['library', 'new'], repair: ['library', 'fix'] };
  const NAV_ICO = {
    library: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    folders: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    history: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    exe: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 10l3 3-3 3M13 16h3"/></svg>'
  };

  function captureFocusKey() {
    if (!modalEl) return '';
    const el = modalEl.querySelector('.fk-pad-focus') || (modalEl.contains(document.activeElement) ? document.activeElement : null);
    if (!el) return '';
    for (const attr of ['data-ltab', 'data-loc', 'data-scan-idx', 'data-mscan-chk', 'data-fix-idx', 'data-loc-fixscan', 'data-loc-check', 'data-loc-gone', 'data-loc-rm', 'data-loc-pick', 'data-loclib-drive', 'data-loclib-sort', 'data-loclib-folder', 'data-loclib-search', 'data-loc-play-btn', 'data-loc-play', 'id']) {
      const v = el.getAttribute(attr);
      if (v != null) return `[${attr}="${CSS.escape ? CSS.escape(v) : v.replace(/"/g, '\\"')}"]`;
    }
    return '';
  }

  function restoreFocusKey(sel) {
    if (!modalEl) return;
    let target = sel ? modalEl.querySelector(sel) : null;
    // o botão focado sumiu porque o painel trocou (Corrigir, Ver e importar, Voltar): foco no primeiro item do painel.
    // Botão que só ficou desabilitado enquanto a ação roda ("Conferindo…") continua com o foco.
    if (!target && sel && !sel.startsWith('[data-ltab')) target = firstBodyTarget();
    if (!target) {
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
    const folderCount = (state.data && Array.isArray(state.data.pastas)) ? state.data.pastas.length : 0;
    const navBtn = (id, label, badge) => `
      <button type="button" class="fk-loc-nav-item ${state.tab === id ? 'active' : ''}" data-ltab="${id}">
        <span class="fk-loc-nav-ico">${NAV_ICO[id]}</span>
        <span class="fk-loc-nav-lbl">${label}</span>
        ${!badge ? '' : badge.startsWith('<') ? badge : `<span class="fk-loc-nav-badge">${badge}</span>`}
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
              ${navBtn('library', t('Biblioteca'), state.fixItems.length ? `<span class="fk-loc-nav-dot" aria-label="${t('precisa de atenção')}"></span>` : (count > 0 ? String(count) : ''))}
              ${navBtn('folders', t('Pastas'), folderCount > 0 ? String(folderCount) : '')}
              ${navBtn('history', t('Logs da biblioteca'), '')}
            </div>
          </aside>
          <div class="fk-modal-body fk-loc-body">
            <div class="fk-loc-body-inner">
              ${state.statusMsg ? `<div class="fk-info-banner">${esc(state.statusMsg)}</div>` : ''}
              ${renderManualReviewHtml()}

              <div id="fkLocModalTabHost">
                ${state.tab === 'folders' ? renderFoldersTab()
                  : state.tab === 'history' ? renderLogsTab()
                  : state.libView === 'new' ? renderNewPanel()
                  : state.libView === 'fix' ? renderFixPanel()
                  : buildLibraryHtml(activeInlineCtx, true)}
              </div>
            </div>
          </div>
        </div>
        <div class="fk-loc-foot">
          <span><b>A / Enter</b> ${t('Selecionar')}</span>
          <span><b>B / Esc</b> ${state.addMenuOpen ? t('Fechar menu') : t('Voltar')}</span>
          <span><b>LB / RB</b> ${t('Trocar seção')}</span>
          ${state.tab === 'library' && state.libView === 'new'
            ? '<span><b>X</b> ' + t('Importar') + '</span><span><b>Y</b> ' + t('Marcar todos') + '</span>'
            : state.tab === 'library' && state.libView === 'fix'
              ? '<span><b>X</b> ' + t('Aceitar marcados') + '</span>'
              : state.tab === 'folders' ? '<span><b>X</b> ' + t('Adicionar pasta') + '</span><span><b>Y</b> ' + t('Adicionar') + '</span>'
                : state.tab === 'library' ? '<span><b>X</b> ' + t('Procurar novos jogos') + '</span><span><b>Y</b> ' + t('Adicionar') + '</span>'
                  : '<span><b>Y</b> ' + t('Adicionar') + '</span>'}
        </div>
      </div>
    `;

    if (state.tab === 'library' && state.libView === 'grid') {
      const host = modalEl.querySelector('#fkLocModalTabHost');
      if (host) wireLibraryEvents(host, activeInlineCtx, draw, true);
    }

    modalEl.querySelectorAll('[data-ltab]').forEach(b => {
      b.addEventListener('click', () => { state.addMenuOpen = false; state.tab = b.dataset.ltab; state.libView = 'grid'; draw(); });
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
    modalEl.querySelectorAll('[data-scan-idx]').forEach(cb => {
      cb.addEventListener('change', () => {
        const g = state.scanned[Number(cb.dataset.scanIdx)];
        if (g && !g.mudouDeLugar) g.selecionado = !!cb.checked;
        draw();
      });
    });
    modalEl.querySelectorAll('[data-fix-idx]').forEach(cb => {
      cb.addEventListener('change', () => {
        const it = state.fixItems[Number(cb.dataset.fixIdx)];
        if (it && it.novo) it.marcado = !!cb.checked;
        draw();
      });
    });

    // jogo achado pela varredura em outro lugar: corrige o caminho do mesmo jogo (nunca importa de novo)
    modalEl.querySelectorAll('[data-loc-fixscan]').forEach(b => {
      b.addEventListener('click', async () => {
        const g = state.scanned[Number(b.dataset.locFixscan)];
        if (!g || !g.jogoId) return;
        await relinkAndRefresh([{ id: g.jogoId, novoCaminhoExe: g.caminhoExe, novoInstallDir: g.pastaRaiz }]);
      });
    });

    // D5: sumiu e não foi achado: fica acinzentado na biblioteca e volta sozinho se o .exe reaparecer
    modalEl.querySelectorAll('[data-loc-check]').forEach(b => {
      b.addEventListener('click', () => {
        const at = Number(b.dataset.locCheck) || 0;
        state.openCheck = state.openCheck === at ? 0 : at;
        draw();
      });
    });
    modalEl.querySelectorAll('[data-loc-gone]').forEach(b => {
      b.addEventListener('click', async () => {
        try {
          const r = await api().localMarkUninstalled([b.dataset.locGone]);
          if (r && r.state) state.data = r.state;
          forgetFixed([b.dataset.locGone]);
          triggerFullRescan();
          state.statusMsg = t('{n} jogo(s) marcado(s) como desinstalado(s).', { n: (r && r.marked) || 0 });
          if (!state.fixItems.length) state.libView = 'grid';
        } catch (e) {
          console.warn('[fork:local] mark uninstalled failed:', e);
          state.statusMsg = t('Não deu certo: {erro}', { erro: (e && e.message) || e });
        }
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
          forgetFixed([b.dataset.locPick]);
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
        // trocar de painel leva o foco do controle para dentro dele (mesmo vindo de clique do mouse)
        const enter = () => { draw(); const el = firstBodyTarget(); if (el) setFocusEl(el); };
        if (a === 'openNew') {
          state.libView = 'new';
          enter();
          if (!state.scanned.length && !state.busy && !state.checking) await runScan();
        } else if (a === 'openFix') {
          state.libView = 'fix';
          enter();
        } else if (a === 'backToGrid') {
          state.libView = 'grid';
          enter();
        } else if (a === 'checkNow') {
          await checkHealth();
          await recordManualCheck();
        } else if (a === 'acceptFix') {
          await relinkAndRefresh(state.fixItems.filter(x => x.marcado && x.novo).map(x => ({ id: x.id, novoCaminhoExe: x.novo.exe, novoInstallDir: x.novo.dir })));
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
            state.libView = 'grid';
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
            state.tab = 'library';
            state.libView = 'new';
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
          newFound().forEach(g => { g.selecionado = true; });
          draw();
        } else if (a === 'importSel') {
          const sel = newFound().filter(g => g.selecionado);
          if (!sel.length || state.checking) return;
          state.busy = true;
          state.statusMsg = t('Importando {n} jogo(s)…', { n: sel.length });
          draw();
          const r = await f.localImport(sel);
          if (r && r.state) state.data = r.state;
          sel.forEach(g => { g.jaExiste = true; g.selecionado = false; });
          state.busy = false;
          state.tab = 'library';
          state.libView = 'grid';
          state.statusMsg = t('{n} jogo(s) importado(s)! Já aparecem abaixo; capas sendo buscadas em segundo plano.', { n: r.imported || 0 });
          if (window.FORK_LAZY_COVERS && window.FORK_LAZY_COVERS.refreshLocalIcons) window.FORK_LAZY_COVERS.refreshLocalIcons();
          triggerFullRescan();
          draw();
        } else if (a === 'clearHist') {
          const r = await f.localClearHistory();
          if (r && r.state) state.data = r.state;
          if (f.localChecksClear) { await f.localChecksClear(); state.checks = []; }
          state.statusMsg = t('Logs da biblioteca limpos.');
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
    if (!f || !f.localScan || state.busy || state.checking) return;
    state.busy = true;
    state.statusMsg = msg || t('Procurando jogos nas pastas monitoradas…');
    if (modalEl) draw();
    try {
      const r = await f.localScan();
      state.scanned = (r && r.found) || [];
      if (state.data && r && r.stats) state.data.stats = r.stats;
      buildFixItems();
      const novos = newFound().length;
      state.statusMsg = novos
        ? t('{n} jogo(s) novo(s) encontrado(s). Marque os que quer na biblioteca e importe.', { n: novos })
        : t('Nenhum jogo novo. {n} jogo(s) nas pastas já estão na biblioteca.', { n: state.scanned.length });
    } catch (e) {
      state.statusMsg = t('A busca falhou: {erro}', { erro: (e && e.message) || e });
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

    // B dentro de "Jogos novos", "Corrigir" ou da revisão de pasta volta um passo, não fecha a tela
    if (act === 'back' && state.manualScan) { state.manualScan = null; draw(); return true; }
    if (act === 'back' && state.tab === 'library' && state.libView !== 'grid') {
      state.libView = 'grid';
      draw();
      const nav = modalEl.querySelector('[data-loc="openFix"]') || firstBodyTarget();
      if (nav) setFocusEl(nav);
      return true;
    }

    // 2) LB / RB troca seção de qualquer lugar e mantém foco na lateral
    if (act === 'lb' || act === 'rb') {
      const i = MODAL_TABS.indexOf(state.tab);
      const next = MODAL_TABS[(i + (act === 'rb' ? 1 : MODAL_TABS.length - 1)) % MODAL_TABS.length];
      state.tab = next;
      state.libView = 'grid';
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
        state.libView = 'grid';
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

    // 4) Atalhos diretos X e Y (o rodapé mostra o que cada um faz em cada lugar)
    const click = sel => { const el = modalEl.querySelector(sel + ':not([disabled])'); if (el) { el.click(); return true; } return false; };
    if (act === 'x') {
      if (state.tab === 'folders') return click('[data-loc="addFolder"]');
      if (state.tab === 'library' && state.libView === 'new') return click('[data-loc="importSel"]');
      if (state.tab === 'library' && state.libView === 'fix') return click('[data-loc="acceptFix"]');
      if (state.tab === 'library') return click('[data-loc="openNew"]');
      return false;
    }
    if (act === 'y') {
      if (state.tab === 'library' && state.libView === 'new') return click('[data-loc="selAllNew"]');
      if (!state.busy) {
        state.addMenuOpen = true;
        draw();
        const firstOpt = modalEl.querySelector('.fk-loc-add-opt');
        if (firstOpt) setFocusEl(firstOpt);
        return true;
      }
    }
    return false;
  }

  // o segundo argumento ({ autoScan }) dos chamadores antigos é ignorado: a tela confere e procura novos sempre que abre (D3)
  function openModal(initialTab = 'library') {
    if (modalEl) closeModal();
    const old = OLD_TAB[initialTab];
    state.tab = old ? old[0] : (MODAL_TABS.includes(initialTab) ? initialTab : 'library');
    state.libView = old ? old[1] : 'grid';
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
    // D3: ao abrir, confere se os jogos continuam no lugar e procura novos (tudo assíncrono no main)
    Promise.resolve(loadState(false)).then(() => { if (modalEl) checkHealth(); });
    loadChecks();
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
