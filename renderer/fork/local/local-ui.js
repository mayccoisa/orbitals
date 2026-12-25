'use strict';
// [FORK] Jogos Locais: biblioteca e gerenciador.

window.FORK_LOCAL_LIB = (() => {
  const esc = window.FORK_ESC; // util/esc.js carrega antes
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

  const LOCAL_ICON_URL = 'fork/logos/local.svg';

  let modalEl = null;
  let activeInlineHost = null;
  let activeInlineCtx = null;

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
    // [FORK] o jogo que está em Fan Games continua listado aqui, com a capa dele
    const all = (ctx && ctx.getShelves ? ctx.getShelves() : (bridge() && bridge().getShelves ? bridge().getShelves() : [])) || [];
    const fan = all.find(s => s && s.id === 'fangames');
    for (const g of (fan && fan.games) || []) if (g && byId.has(g.id)) byId.set(g.id, g);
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
        if (!g || !g.id || g.platform === 'fangames' || existing.has(g.id)) continue; // [FORK] Fan Games tem a própria prateleira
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


  const gridHelpers = () => ({ state, getLocalGamesMerged, newFound, openModal, closeModal, triggerFullRescan });
  const buildLibraryHtml = (ctx, isModal) => (window.FORK_LOCAL_GRID ? window.FORK_LOCAL_GRID.buildHtml(ctx, isModal, gridHelpers()) : '');
  const wireLibraryEvents = (container, ctx, rerenderFn, isModal) => {
    if (window.FORK_LOCAL_GRID) window.FORK_LOCAL_GRID.wireEvents(container, ctx, rerenderFn, isModal, gridHelpers());
  };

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

  // Guarda o que a pessoa desmarcou: a conferência de fundo troca a lista com ela na tela
  function applyFound(found) {
    const off = new Set(newFound().filter(g => !g.selecionado).map(g => g.pastaRaiz));
    state.scanned = (found || []).map(g => (off.has(g.pastaRaiz) ? { ...g, selecionado: false } : g));
  }

  const panelHead = (title, sub, acts) => `
      <div class="fk-loc-panel-head">
        <button type="button" class="fk-locs-btn is-ico" data-loc="backToGrid" aria-label="${t('Voltar para a biblioteca')}" title="${t('Voltar para a biblioteca')}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>
        <div class="fk-loc-panel-ttl"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>
        <div class="fk-loc-panel-acts">${acts}</div>
      </div>`;

  function renderNewPanel() {
    const opts = folderOptions();
    const novos = newFound().filter(g => state.filterFolder === 'ALL' || g.pastaMonitoradaPai === state.filterFolder);
    const moved = movedFound();
    const all = newFound(), sel = all.filter(g => g.selecionado).length, busy = state.busy || state.checking;
    const sub = all.length ? t({ one: '1 jogo novo. Marque se ele entra na biblioteca.', other: '{n} jogos novos. Marque os que entram na biblioteca.' }, { n: all.length }) : '';
    return `
      ${panelHead(t('Jogos novos nas suas pastas'), sub, `
        <button type="button" class="fk-locs-btn" data-loc="scan" ${busy ? 'disabled' : ''}>${busy ? t('Procurando…') : t('Procurar de novo')}</button>
        ${all.length ? `<button type="button" class="fk-locs-btn is-main" data-loc="importSel" ${sel === 0 || state.busy ? 'disabled' : ''}>${t('Importar ({n})', { n: sel })}</button>` : ''}`)}
      ${all.length ? `<div class="fk-loc-actions">
        ${opts.length > 2 ? `
          <select id="locScanFilter" class="fk-select-inline" aria-label="${t('Filtrar por pasta')}">
            ${opts.map(p => `<option value="${esc(p)}" ${state.filterFolder === p ? 'selected' : ''}>${p === 'ALL' ? t('Todas as pastas') : esc(p)}</option>`).join('')}
          </select>` : ''}
        <button type="button" class="fk-locs-btn" data-loc="selAllNew">${sel === all.length ? t('Desmarcar todos') : t('Marcar todos')}</button>
      </div>` : ''}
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
        </div>` : `<div class="fk-loc-note${busy ? ' is-busy' : ''}">${busy ? t('Procurando jogos nas pastas monitoradas…') : all.length ? t('Nenhum jogo novo nesta pasta.') : state.scanned.length ? t('Nenhum jogo novo. Tudo o que está nas pastas já está na biblioteca.') : t('Clique em "Procurar de novo" para olhar as pastas monitoradas.')}</div>`}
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
      ${panelHead(t('Corrigir jogos'), '', `
        <button type="button" class="fk-locs-btn" data-loc="checkNow" ${state.checking ? 'disabled' : ''}>${state.checking ? t('Conferindo…') : t('Conferir de novo')}</button>
        ${moved.length ? `<button type="button" class="fk-locs-btn is-main" data-loc="acceptFix" ${sel === 0 ? 'disabled' : ''}>${t('Aceitar marcados ({n})', { n: sel })}</button>` : ''}`)}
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
          <div class="fk-loc-rowx-title">${c.tipo === 'semanal' ? t('Conferência semanal') : c.tipo === 'auto' ? t('Escaneamento automático') : t('Conferência manual')}</div>
          <div class="fk-loc-rowx-sub">${fontes.length ? fontes.map(f => `${sourceName(f)}: ${esc(sourceSummary(f))}`).slice(0, open ? 99 : 2).join(' · ') + (!open && fontes.length > 2 ? ' …' : '') : t('Nada para conferir.')}</div>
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
  let scanGen = 0; // muda a cada importação ou busca pedida pela pessoa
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
        const gen = scanGen, r = await f.localScan();
        // importação ou busca manual começou durante o await: o resultado dela vale, não este
        if (!state.busy && gen === scanGen) applyFound(r && r.found);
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
            <div style="font-size:15px;font-weight:600;color:#f5efe6">${t('Revisar executáveis encontrados')}</div>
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
            ? '<span><b>X</b> ' + t('Importar') + '</span><span><b>Y</b> ' + (newFound().some(g => !g.selecionado) ? t('Marcar todos') : t('Desmarcar todos')) + '</span>'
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
          const mark = newFound().some(g => !g.selecionado);
          newFound().forEach(g => { g.selecionado = mark; });
          draw();
        } else if (a === 'importSel') {
          const sel = newFound().filter(g => g.selecionado);
          if (!sel.length || state.busy) return;
          scanGen++;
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
    scanGen++;
    state.statusMsg = msg || (state.libView === 'new' ? '' : t('Procurando jogos nas pastas monitoradas…')); // a lista já diz que procura
    if (modalEl) draw();
    try {
      const r = await f.localScan();
      applyFound(r && r.found);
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
    if (state.libView === 'new') openFound();
    // D3: ao abrir, confere se os jogos continuam no lugar e procura novos (tudo assíncrono no main)
    Promise.resolve(loadState(false)).then(() => { if (modalEl) checkHealth(); });
    loadChecks();
  }

  // O aviso de jogos novos já tem a lista: mostra na hora, com o foco nela, e a conferência segue por trás
  async function openFound() {
    const f = api(), found = f && f.localFound ? await f.localFound().catch(e => { console.warn('[fork:local] last scan failed:', e); return null; }) : null;
    if (!modalEl || state.libView !== 'new') return;
    if (found) { applyFound(found); draw(); }
    const el = modalEl.querySelector('[data-loc="importSel"]:not([disabled])') || firstBodyTarget();
    if (el) setFocusEl(el);
  }

  const consumePass = id => (window.FORK_LOCAL_GRID ? window.FORK_LOCAL_GRID.consumePass(id) : false);
  const guardLaunch = (game, go) => (window.FORK_LOCAL_GRID ? window.FORK_LOCAL_GRID.guardLaunch(game, go, triggerFullRescan) : go());

  return {
    openModal,
    closeModal,
    renderInto,
    refreshInlineIfMounted,
    guardLaunch,
    consumePass
  };
})();
