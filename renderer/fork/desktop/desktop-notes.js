'use strict';
// [FORK] Página de Anotações de Jogos no Modo Desktop (espelhando AnotacoesDoJogo do Orbitals Web).
// Carregada sob demanda ao abrir o menu Anotações na sidebar do Desktop.

window.FORK_DESKTOP_NOTES = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => (window.FORK_I18N ? window.FORK_I18N.t(k, p) : k);
  const loc = () => (window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');

  const ico = d => `<svg class="fk-nt-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_NOTE = ico('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>');
  const ICO_PLUS = ico('<path d="M12 5v14M5 12h14"/>');
  const ICO_SEARCH = ico('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>');
  const ICO_IMG = ico('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10.5" r="1.5"/><path d="M21 15l-5-5L5 19"/>');
  const ICO_LINK = ico('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>');
  const ICO_TRASH = ico('<polyline points="3 6 5 6 21 6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>');
  const ICO_X = ico('<path d="M18 6L6 18M6 6l12 12"/>');

  const MAX_IMGS = 4;
  let state = {
    search: '',
    sort: 'recent', // 'recent' | 'count' | 'az'
    selGameId: '',
    notesByGame: new Map(), // gameId -> { gameId, title, systemId, updatedAt, notes: [] }
    editingId: null, // null | 'new' | noteId
    draft: { id: '', titulo: '', texto: '', link: '', imagens: [] }, // imagens: [{ path, url }]
    confirmDelId: '',
    saving: false,
    statusMsg: '',
    loaded: false
  };

  function fmtDate(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }

  function openLightbox(url) {
    if (!url) return;
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop';
    back.addEventListener('click', () => back.remove());
    back.innerHTML = `<img src="${esc(url)}" alt="" style="max-width:90vw;max-height:86vh;border-radius:12px;box-shadow:0 24px 60px rgba(0,0,0,0.7)">`;
    document.body.appendChild(back);
  }

  async function loadAllNotes() {
    const api = window.boxshelf && window.boxshelf.fork;
    if (!api || !api.notesListAll) return;
    try {
      const res = await api.notesListAll();
      const map = new Map();
      for (const g of (res && res.games) || []) {
        if (g && g.gameId) map.set(g.gameId, g);
      }
      state.notesByGame = map;
      state.loaded = true;
    } catch (e) {
      console.warn('[fork:notes] load failed:', e);
    }
  }

  function coverOf(item, ctx) {
    if (!item || !item.g) return '';
    const g = item.g;
    return (g.art && (g.art.front || g.art.hero || g.art.icon))
      || (ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : '')
      || '';
  }

  function buildGameList(allGames) {
    const q = String(state.search || '').trim().toLowerCase();
    const byId = new Map();
    const list = [];
    for (const x of allGames || []) {
      if (!x || !x.g || !x.g.id || byId.has(x.g.id)) continue;
      const ng = state.notesByGame.get(x.g.id);
      const rec = {
        id: x.g.id,
        title: x.g.title || x.g.id,
        systemId: (x.sh && x.sh.id) || '',
        sysShort: x.sysShort || x.sysName || '',
        item: x,
        noteCount: (ng && ng.notes && ng.notes.length) || 0,
        updatedAt: (ng && ng.updatedAt) || ''
      };
      byId.set(rec.id, rec);
      list.push(rec);
    }
    // Include any game that has notes even if not currently in shelves
    for (const [gid, ng] of state.notesByGame.entries()) {
      if (byId.has(gid)) continue;
      const rec = {
        id: gid,
        title: ng.title || gid,
        systemId: ng.systemId || '',
        sysShort: (ng.systemId || '').toUpperCase(),
        item: null,
        noteCount: (ng.notes || []).length,
        updatedAt: ng.updatedAt || ''
      };
      byId.set(gid, rec);
      list.push(rec);
    }
    const filtered = q ? list.filter(x => x.title.toLowerCase().includes(q) || x.sysShort.toLowerCase().includes(q)) : list;
    filtered.sort((a, b) => {
      if (state.sort === 'az') return a.title.localeCompare(b.title);
      if ((b.noteCount > 0) !== (a.noteCount > 0)) return b.noteCount > 0 ? 1 : -1;
      if (state.sort === 'count') {
        if (b.noteCount !== a.noteCount) return b.noteCount - a.noteCount;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.title.localeCompare(b.title);
      }
      // default 'recent': últimos ajustados primeiro
      const cmp = String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      if (cmp !== 0) return cmp;
      return a.title.localeCompare(b.title);
    });
    return { filtered, byId };
  }

  function resetDraft(note = null) {
    state.draft = note
      ? {
          id: note.id || '',
          titulo: note.titulo || '',
          texto: note.texto || '',
          link: note.link || '',
          imagens: (note.imagens || []).map(x => ({ path: x.path, url: x.url }))
        }
      : { id: '', titulo: '', texto: '', link: '', imagens: [] };
  }

  function render(container, ctx, allGames) {
    if (!container || !container.isConnected) return;
    const { filtered, byId } = buildGameList(allGames);
    if (!state.selGameId || !byId.has(state.selGameId)) {
      state.selGameId = (filtered[0] && filtered[0].id) || '';
      state.editingId = null;
      state.confirmDelId = '';
    }
    const sel = state.selGameId ? byId.get(state.selGameId) : null;
    const gameNotes = sel && state.notesByGame.get(sel.id) ? state.notesByGame.get(sel.id).notes : [];
    const totalNotes = [...state.notesByGame.values()].reduce((acc, g) => acc + (g.notes ? g.notes.length : 0), 0);
    const showNewEditor = state.editingId === 'new' || (sel && gameNotes.length === 0 && state.editingId === null);
    if (showNewEditor && state.editingId === null) {
      state.editingId = 'new';
      resetDraft(null);
    }

    const editorHtml = () => `
      <div class="fk-nt-editor">
        <div class="fk-nt-field">
          <label for="fkNtTitle">${t('Título')}</label>
          <input id="fkNtTitle" type="text" maxlength="80" value="${esc(state.draft.titulo)}" placeholder="${t('build de gelo, ordem dos chefes, onde parei…')}">
          <span class="fk-nt-hint">${t('É o que identifica a anotação na lista. Pode ficar em branco.')}</span>
        </div>
        <div class="fk-nt-field">
          <label for="fkNtBody">${t('Anotação')}</label>
          <textarea id="fkNtBody" rows="5" maxlength="2000" placeholder="${t('build que funcionou, ordem dos chefes, onde parei…')}">${esc(state.draft.texto)}</textarea>
        </div>
        <div class="fk-nt-field">
          <label for="fkNtLink">${t('Link')}</label>
          <input id="fkNtLink" type="text" value="${esc(state.draft.link)}" placeholder="steamcommunity.com/…">
          <span class="fk-nt-hint">${t('Um guia, um vídeo, uma build. Abre no navegador.')}</span>
        </div>
        <div class="fk-nt-imgs-block">
          <div class="fk-nt-imgs-lbl">${t('Imagens · {n}/{max}', { n: state.draft.imagens.length, max: MAX_IMGS })}</div>
          ${state.draft.imagens.length ? `
            <div class="fk-nt-imgs-grid">
              ${state.draft.imagens.map((im, i) => `
                <div class="fk-nt-thumb">
                  <img src="${esc(im.url)}" alt="" data-nt-zoom="${esc(im.url)}">
                  <button type="button" class="fk-nt-thumb-rm" data-nt-rm-img="${i}" title="${t('Remover imagem')}" aria-label="${t('Remover imagem')}">${ICO_X}</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
          ${state.draft.imagens.length < MAX_IMGS ? `
            <button type="button" class="rcd-sv-btn" id="fkNtPickImg">${ICO_IMG}<span>${t('Adicionar imagem')}</span></button>
          ` : ''}
        </div>
        <div class="fk-nt-ed-acts">
          <button type="button" class="fk-nt-save-btn" id="fkNtSave"${state.saving ? ' disabled' : ''}>${state.saving ? t('Salvando…') : t('Salvar')}</button>
          <button type="button" class="rcd-sv-btn" id="fkNtCancel">${t('Cancelar')}</button>
        </div>
      </div>
    `;

    container.innerHTML = `
      <div class="fk-nt-page">
        <div class="rcd-head">
          <div>
            <h1 class="rcd-title">${t('Anotações')}</h1>
            <p class="rcd-sub">${t({ one: '1 anotação salva', other: '{n} anotações salvas' }, { n: totalNotes })} · ${t({ one: '1 jogo anotado', other: '{n} jogos anotados' }, { n: state.notesByGame.size })}</p>
          </div>
          <span class="rcd-sp"></span>
          ${sel && state.editingId === null ? `<button type="button" class="rcd-btn pri" id="fkNtNewBtn">${ICO_PLUS}<span>${t('Nova anotação')}</span></button>` : ''}
        </div>

        ${state.statusMsg ? `<div class="rcd-sv-notice" role="status">${esc(state.statusMsg)}</div>` : ''}

        <div class="fk-nt-split">
          <aside class="fk-nt-side">
            <label class="rcd-sv-search fk-nt-search">
              ${ICO_SEARCH}
              <input type="search" id="fkNtSearch" value="${esc(state.search)}" placeholder="${t('Buscar jogo…')}" aria-label="${t('Buscar jogo…')}">
            </label>
            <div class="fk-nt-sort" role="group" aria-label="${t('Ordenar anotações')}">
              ${[
                ['recent', t('Recentes')],
                ['count', t('Mais notas')],
                ['az', t('A–Z')]
              ].map(([k, l]) => `<button type="button" class="fk-nt-sort-btn${state.sort === k ? ' active' : ''}" data-nt-sort="${k}" aria-pressed="${state.sort === k}">${l}</button>`).join('')}
            </div>
            <div class="fk-nt-glist" role="listbox" aria-label="${t('Jogos')}">
              ${filtered.slice(0, 120).map(g => {
                const cov = coverOf(g.item, ctx);
                const act = sel && sel.id === g.id;
                return `
                  <button type="button" role="option" aria-selected="${act}" class="fk-nt-gitem${act ? ' is-active' : ''}" data-nt-gid="${esc(g.id)}">
                    <span class="fk-nt-gcov">${cov ? `<img src="${esc(cov)}" alt="" loading="lazy">` : ICO_NOTE}</span>
                    <span class="fk-nt-ginfo">
                      <span class="fk-nt-gname">${esc(g.title)}</span>
                      <span class="fk-nt-gsys">${esc(g.sysShort)}</span>
                    </span>
                    ${g.noteCount > 0 ? `<span class="fk-nt-gcnt">${g.noteCount}</span>` : ''}
                  </button>
                `;
              }).join('') || `<div class="fk-nt-empty-sm">${t('Nenhum jogo encontrado.')}</div>`}
            </div>
          </aside>

          <section class="fk-nt-main">
            ${sel ? `
              <div class="fk-nt-card">
                <div class="fk-nt-card-head">
                  <div class="fk-nt-card-game">
                    <span class="fk-nt-hcov">${coverOf(sel.item, ctx) ? `<img src="${esc(coverOf(sel.item, ctx))}" alt="">` : ICO_NOTE}</span>
                    <div>
                      <h2 class="fk-nt-card-title">${t('Minhas anotações')} · ${esc(sel.title)}</h2>
                      <div class="fk-nt-card-sub">${esc(sel.sysShort)}${gameNotes.length ? ' · ' + t({ one: '1 anotação', other: '{n} anotações' }, { n: gameNotes.length }) : ''}</div>
                    </div>
                  </div>
                  ${state.editingId === null ? `<button type="button" class="rcd-sv-btn" id="fkNtNewInline">${ICO_PLUS}<span>${t('Nova anotação')}</span></button>` : ''}
                </div>

                ${state.editingId === 'new' ? editorHtml() : ''}

                <div class="fk-nt-list">
                  ${gameNotes.map(n => state.editingId === n.id ? editorHtml() : `
                    <article class="fk-nt-item">
                      <div class="fk-nt-item-head">
                        <h3 class="fk-nt-item-title${n.titulo ? '' : ' is-empty'}">${esc(n.titulo || t('Sem título'))}</h3>
                        <div class="fk-nt-item-acts">
                          ${state.confirmDelId === n.id ? `
                            <button type="button" class="rcd-sv-btn danger" data-nt-del-ok="${esc(n.id)}">${t('Apagar')}</button>
                            <button type="button" class="rcd-sv-btn" data-nt-del-no="1">${t('Cancelar')}</button>
                          ` : `
                            <button type="button" class="rcd-sv-btn" data-nt-edit="${esc(n.id)}">${ICO_NOTE}<span>${t('Editar')}</span></button>
                            <button type="button" class="rcd-sv-ico-btn danger" data-nt-del-ask="${esc(n.id)}" title="${t('Apagar anotação')}" aria-label="${t('Apagar anotação')}">${ICO_TRASH}</button>
                          `}
                        </div>
                      </div>
                      ${n.texto ? `<div class="fk-nt-item-body">${esc(n.texto)}</div>` : ''}
                      ${n.link ? `
                        <button type="button" class="fk-nt-link-btn" data-nt-url="${esc(n.link)}">${ICO_LINK}<span>${esc(n.link)}</span></button>
                      ` : ''}
                      ${(n.imagens || []).length ? `
                        <div class="fk-nt-imgs-grid">
                          ${n.imagens.map(im => `<button type="button" class="fk-nt-thumb is-view" data-nt-zoom="${esc(im.url)}"><img src="${esc(im.url)}" alt="" loading="lazy"></button>`).join('')}
                        </div>
                      ` : ''}
                      <div class="fk-nt-item-dt">${esc(fmtDate(n.em))}</div>
                    </article>
                  `).join('')}
                </div>
              </div>
            ` : `
              <div class="rcd-sv-empty">
                ${ICO_NOTE}
                <h3>${t('Selecione um jogo')}</h3>
                <p>${t('Escolha um jogo na lista ao lado para criar e consultar suas anotações.')}</p>
              </div>
            `}
          </section>
        </div>
      </div>
    `;

    const rerender = () => render(container, ctx, allGames);
    const searchEl = container.querySelector('#fkNtSearch');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        const pos = searchEl.selectionStart;
        state.search = searchEl.value;
        rerender();
        const next = container.querySelector('#fkNtSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }
    container.querySelectorAll('[data-nt-sort]').forEach(b => {
      b.addEventListener('click', () => { state.sort = b.dataset.ntSort || 'recent'; rerender(); });
    });
    container.querySelectorAll('[data-nt-gid]').forEach(b => {
      b.addEventListener('click', () => {
        state.selGameId = b.dataset.ntGid || '';
        state.editingId = null;
        state.confirmDelId = '';
        state.statusMsg = '';
        rerender();
      });
    });
    const startNew = () => {
      state.editingId = 'new';
      state.confirmDelId = '';
      state.statusMsg = '';
      resetDraft(null);
      rerender();
    };
    const bNew1 = container.querySelector('#fkNtNewBtn');
    const bNew2 = container.querySelector('#fkNtNewInline');
    if (bNew1) bNew1.addEventListener('click', startNew);
    if (bNew2) bNew2.addEventListener('click', startNew);

    const syncDraftFromInputs = () => {
      const iT = container.querySelector('#fkNtTitle');
      const iB = container.querySelector('#fkNtBody');
      const iL = container.querySelector('#fkNtLink');
      if (iT) state.draft.titulo = iT.value;
      if (iB) state.draft.texto = iB.value;
      if (iL) state.draft.link = iL.value;
    };
    const pickImg = container.querySelector('#fkNtPickImg');
    if (pickImg && sel) {
      pickImg.addEventListener('click', async () => {
        syncDraftFromInputs();
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.notesPickImages) return;
        const res = await api.notesPickImages(sel.id, state.draft.imagens.length);
        if (res && res.images && res.images.length) {
          state.draft.imagens = [...state.draft.imagens, ...res.images].slice(0, MAX_IMGS);
          rerender();
        }
      });
    }
    container.querySelectorAll('[data-nt-rm-img]').forEach(b => {
      b.addEventListener('click', () => {
        syncDraftFromInputs();
        state.draft.imagens.splice(Number(b.dataset.ntRmImg), 1);
        rerender();
      });
    });
    const saveBtn = container.querySelector('#fkNtSave');
    if (saveBtn && sel) {
      saveBtn.addEventListener('click', async () => {
        syncDraftFromInputs();
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.notesSave) return;
        state.saving = true;
        state.statusMsg = '';
        rerender();
        try {
          const res = await api.notesSave({
            gameId: sel.id,
            title: sel.title,
            systemId: sel.systemId,
            note: {
              id: state.draft.id || undefined,
              titulo: state.draft.titulo,
              texto: state.draft.texto,
              link: state.draft.link,
              imagens: state.draft.imagens.map(x => x.path)
            }
          });
          if (res && res.ok) {
            state.notesByGame.set(sel.id, { gameId: sel.id, title: sel.title, systemId: sel.systemId, updatedAt: new Date().toISOString(), notes: res.notes || [] });
            state.editingId = null;
            resetDraft(null);
            state.statusMsg = t('Anotação salva.');
          }
        } catch (err) {
          state.statusMsg = (err && err.message) || String(err);
        } finally {
          state.saving = false;
          rerender();
        }
      });
    }
    const cancelBtn = container.querySelector('#fkNtCancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        state.editingId = gameNotes.length ? null : 'new';
        resetDraft(null);
        state.statusMsg = '';
        rerender();
      });
    }
    container.querySelectorAll('[data-nt-edit]').forEach(b => {
      b.addEventListener('click', () => {
        const hit = gameNotes.find(x => x.id === b.dataset.ntEdit);
        if (!hit) return;
        state.editingId = hit.id;
        state.confirmDelId = '';
        resetDraft(hit);
        rerender();
      });
    });
    container.querySelectorAll('[data-nt-del-ask]').forEach(b => {
      b.addEventListener('click', () => { state.confirmDelId = b.dataset.ntDelAsk || ''; rerender(); });
    });
    container.querySelectorAll('[data-nt-del-no]').forEach(b => {
      b.addEventListener('click', () => { state.confirmDelId = ''; rerender(); });
    });
    container.querySelectorAll('[data-nt-del-ok]').forEach(b => {
      b.addEventListener('click', async () => {
        if (!sel) return;
        const api = window.boxshelf && window.boxshelf.fork;
        if (!api || !api.notesDelete) return;
        const res = await api.notesDelete(sel.id, b.dataset.ntDelOk);
        if (res && res.ok) {
          if (res.notes && res.notes.length) {
            state.notesByGame.set(sel.id, { gameId: sel.id, title: sel.title, systemId: sel.systemId, updatedAt: new Date().toISOString(), notes: res.notes });
          } else {
            state.notesByGame.delete(sel.id);
          }
          state.confirmDelId = '';
          state.statusMsg = t('Anotação apagada.');
          rerender();
        }
      });
    });
    container.querySelectorAll('[data-nt-url]').forEach(b => {
      b.addEventListener('click', () => {
        if (window.boxshelf && window.boxshelf.openExternal) window.boxshelf.openExternal(b.dataset.ntUrl);
      });
    });
    container.querySelectorAll('[data-nt-zoom]').forEach(el => {
      el.addEventListener('click', () => openLightbox(el.dataset.ntZoom));
    });
  }

  async function mount(container, ctx, allGames) {
    await loadAllNotes();
    render(container, ctx, allGames);
  }

  return { mount };
})();
