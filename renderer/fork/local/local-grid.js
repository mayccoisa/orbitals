'use strict';
// [FORK] Grade inline e da aba Biblioteca de Jogos Locais (extraído de local-ui.js na fatia 5).

window.FORK_LOCAL_GRID = (() => {
  const esc = window.FORK_ESC;
  const t = (k, p) => (window.FORK_I18N ? window.FORK_I18N.t(k, p) : k);
  const fmt = s => (window.FORK_ACTIVITY ? window.FORK_ACTIVITY.fmtDuration(s) : `${Math.round((s || 0) / 60)}m`);
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;
  const LOCAL_ICON_URL = 'fork/logos/local.svg';

  const libUi = {
    drive: 'ALL',
    folder: 'ALL',
    sort: 'az',
    search: ''
  };

  function buildHtml(ctx, isModal, h) {
    const { state, getLocalGamesMerged, newFound } = h;
    const { games } = getLocalGamesMerged(ctx);
    const gStats = (ctx && ctx.getGameStats ? ctx.getGameStats() : {}) || {};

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

  function wireEvents(container, ctx, rerenderFn, isModal, h) {
    const { state, getLocalGamesMerged, openModal, closeModal, triggerFullRescan } = h;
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

  let launchPass = '';
  const consumePass = id => { if (launchPass && launchPass === id) { launchPass = ''; return true; } return false; };

  const guarding = new Set();
  async function guardLaunch(game, go, triggerFullRescan) {
    const f = api();
    if (!f || !f.localCheckGame) { launchPass = game.id; return go(); }
    if (guarding.has(game.id)) return;
    guarding.add(game.id);
    let chk = null;
    try { chk = await f.localCheckGame(game.id); } catch (e) { console.warn('[fork:local] checkGame failed:', e); } finally { guarding.delete(game.id); }
    if (!chk || !chk.known || (chk.present && !chk.uninstalled)) { launchPass = game.id; return go(); }
    openMissingDialog(game, chk, go, triggerFullRescan);
  }

  function openMissingDialog(game, chk, go, triggerFullRescan) {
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
          if (!back.isConnected) return;
          const it = ((r && r.items) || []).find(x => x.id === game.id);
          st.item = it && it.novoCaminhoExe ? it : null;
          st.phase = st.item ? 'found' : 'notfound';
          draw();
        } else if (a === 'use' && st.item) {
          const r = await f.localRelink([st.item]);
          if (r && r.relinked) {
            st.phase = 'saving'; draw();
            await triggerFullRescan();
            if (back.isConnected) play();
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

  return { buildHtml, wireEvents, guardLaunch, consumePass };
})();
