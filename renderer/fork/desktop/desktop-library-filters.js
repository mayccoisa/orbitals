'use strict';
// [FORK] Biblioteca Desktop: motor puro de filtros/ordenação, facetas e UI da barra/gaveta
// "Filtrar e ordenar" (docs/BIBLIOTECA-DESKTOP-FILTROS-PLAN.md). Carregado sob demanda junto
// com desktop-library.js. Sem dependências de DOM nas funções puras (testável no Node).
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => {
    if (root.FORK_I18N) return root.FORK_I18N.t(k, p);
    const raw = (k && typeof k === 'object') ? (p && Number(p.n) === 1 ? k.one : k.other) : k;
    return p ? String(raw || '').replace(/\{(\w+)\}/g, (m, x) => (p[x] != null ? p[x] : m)) : String(raw || '');
  };
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));
  const norm = s => (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.norm
    ? root.FORK_LAZY_COVERS.norm(s)
    : String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());

  const ICONS = {
    search: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    filter: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>',
    grid: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/></svg>',
    compact: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="3" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="3" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="3" width="4.5" height="4.5" rx="1"/><rect x="3" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="3" y="16.5" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="16.5" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="16.5" width="4.5" height="4.5" rx="1"/></svg>',
    list: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none"/></svg>',
    chevD: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    close: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    more: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    check: '<svg class="fkdl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>'
  };

  function createDefaultState() {
    return {
      sort: 'az',          // 'recent' | 'az' | 'za' | 'played'
      install: [],         // ['installed', 'not_installed']
      platforms: [],       // platIds
      statuses: [],        // FORK_GAME_STATUS values ou '__none__'
      achievements: [],    // 'has' | 'in_progress' | 'completed'
      genres: []           // chaves normalizadas de gênero
    };
  }

  function extractGenres(game) {
    const inf = game && game.info;
    const raw = (inf && (inf.genres || inf.genre)) || (game && game.genres) || '';
    const arr = Array.isArray(raw) ? raw : String(raw || '').split(/[;|,/]/);
    const out = [];
    const seen = new Set();
    for (const part of arr) {
      const label = String(part || '').trim();
      if (!label) continue;
      const key = norm(label);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ key, label });
    }
    return out;
  }

  function gameStatusOf(game, gameCfgMap) {
    const raw = (gameCfgMap && game && gameCfgMap[game.id] && gameCfgMap[game.id].status) || (game && game.status) || '';
    const GS = root.FORK_GAME_STATUS;
    if (GS && GS.normalize) return GS.normalize(raw) || '__none__';
    return String(raw || '').trim() || '__none__';
  }

  function achBucketOf(ach) {
    if (!ach || !(ach.total > 0)) return 'none';
    if (ach.earned >= ach.total) return 'completed';
    if (ach.earned > 0) return 'in_progress';
    return 'has';
  }

  function countActiveFilters(fs) {
    if (!fs) return 0;
    return (fs.install ? fs.install.length : 0)
      + (fs.platforms ? fs.platforms.length : 0)
      + (fs.statuses ? fs.statuses.length : 0)
      + (fs.achievements ? fs.achievements.length : 0)
      + (fs.genres ? fs.genres.length : 0);
  }

  function hasAnyCustom(fs, defaultSort) {
    if (!fs) return false;
    return countActiveFilters(fs) > 0 || (fs.sort && fs.sort !== (defaultSort || 'az'));
  }

  function buildFacets(entries, opts) {
    const o = opts || {};
    const meta = o.meta || {};
    const gameCfgMap = o.gameCfgMap || {};
    const achFor = typeof o.achFor === 'function' ? o.achFor : () => null;
    const GS = root.FORK_GAME_STATUS;
    const statusList = GS && Array.isArray(GS.LIST) ? GS.LIST : [
      { value: 'Playing', label: t('Jogando') },
      { value: 'Plan to Play', label: t('Na fila') },
      { value: 'Beaten', label: t('Zerado') },
      { value: 'Completed', label: '100%' },
      { value: 'On Hold', label: t('Em espera') },
      { value: 'Played', label: t('Jogado') },
      { value: 'Not Played', label: t('Não joguei') },
      { value: 'Abandoned', label: t('Abandonado') }
    ];

    let installed = 0;
    let notInstalled = 0;
    const platMap = new Map();
    const statusCounts = new Map();
    const achCounts = { has: 0, in_progress: 0, completed: 0 };
    const genreMap = new Map();

    for (const x of Array.isArray(entries) ? entries : []) {
      if (!x || !x.g) continue;
      const g = x.g;
      if (g.installed === false) notInstalled++;
      else installed++;

      const pid = x.platId || (x.sh && x.sh.id) || '';
      if (pid) {
        const cur = platMap.get(pid);
        if (cur) cur.count++;
        else {
          const m = meta[pid] || {};
          const label = pid === 'local' ? t('Locais') : (m.short || m.name || x.sysShort || x.sysName || pid);
          platMap.set(pid, { id: pid, label, count: 1 });
        }
      }

      const stVal = gameStatusOf(g, gameCfgMap);
      statusCounts.set(stVal, (statusCounts.get(stVal) || 0) + 1);

      const a = achFor(g);
      if (a && a.total > 0) {
        achCounts.has++;
        if (a.earned >= a.total) achCounts.completed++;
        else if (a.earned > 0) achCounts.in_progress++;
      }

      for (const gen of extractGenres(g)) {
        const cur = genreMap.get(gen.key);
        if (cur) cur.count++;
        else genreMap.set(gen.key, { id: gen.key, label: gen.label, count: 1 });
      }
    }

    const platforms = [...platMap.values()].sort((a, b) => b.count - a.count || byName(a.label, b.label));
    const statuses = statusList.map(s => ({ id: s.value, label: s.label, count: statusCounts.get(s.value) || 0 }));
    if ((statusCounts.get('__none__') || 0) > 0) {
      statuses.push({ id: '__none__', label: t('Sem status'), count: statusCounts.get('__none__') || 0 });
    }
    const genres = [...genreMap.values()].sort((a, b) => b.count - a.count || byName(a.label, b.label)).slice(0, 40);

    return {
      install: [
        { id: 'installed', label: t('Instalado'), count: installed },
        { id: 'not_installed', label: t('Não instalado'), count: notInstalled }
      ],
      hasNotInstalled: notInstalled > 0,
      platforms,
      statuses,
      achievements: [
        { id: 'has', label: t('Com conquistas'), count: achCounts.has },
        { id: 'in_progress', label: t('Em progresso'), count: achCounts.in_progress },
        { id: 'completed', label: t('100% concluído'), count: achCounts.completed }
      ],
      hasAchievements: achCounts.has > 0,
      genres
    };
  }

  function applyFiltersAndSort(entries, filterState, opts) {
    const fs = filterState || createDefaultState();
    const o = opts || {};
    const q = norm(String(o.query || '').trim());
    const stats = o.stats || {};
    const gameCfgMap = o.gameCfgMap || {};
    const achFor = typeof o.achFor === 'function' ? o.achFor : () => null;
    const defaultShowNotInstalled = !!o.defaultShowNotInstalled;

    const instSet = fs.install && fs.install.length ? new Set(fs.install) : null;
    const platSet = fs.platforms && fs.platforms.length ? new Set(fs.platforms) : null;
    const statusSet = fs.statuses && fs.statuses.length ? new Set(fs.statuses) : null;
    const achSet = fs.achievements && fs.achievements.length ? new Set(fs.achievements) : null;
    const genreSet = fs.genres && fs.genres.length ? new Set(fs.genres) : null;

    const out = [];
    for (const x of Array.isArray(entries) ? entries : []) {
      if (!x || !x.g) continue;
      const g = x.g;
      const isNi = g.installed === false;

      if (instSet) {
        const key = isNi ? 'not_installed' : 'installed';
        if (!instSet.has(key)) continue;
      } else if (isNi && !defaultShowNotInstalled) {
        continue;
      }

      if (q && !norm(g.title).includes(q)) continue;

      if (platSet) {
        const pid = x.platId || (x.sh && x.sh.id) || '';
        if (!platSet.has(pid)) continue;
      }

      if (statusSet) {
        if (!statusSet.has(gameStatusOf(g, gameCfgMap))) continue;
      }

      if (achSet) {
        const a = achFor(g);
        const has = !!(a && a.total > 0);
        const done = !!(has && a.earned >= a.total);
        const prog = !!(has && a.earned > 0 && a.earned < a.total);
        let match = false;
        if (achSet.has('has') && has) match = true;
        if (achSet.has('completed') && done) match = true;
        if (achSet.has('in_progress') && prog) match = true;
        if (!match) continue;
      }

      if (genreSet) {
        const gens = extractGenres(g);
        if (!gens.some(gen => genreSet.has(gen.key))) continue;
      }

      out.push(x);
    }

    const sortId = fs.sort || 'az';
    if (sortId === 'played') {
      out.sort((a, b) => ((stats[b.g.id] && stats[b.g.id].totalSec) || 0) - ((stats[a.g.id] && stats[a.g.id].totalSec) || 0) || byName(a.g.title, b.g.title));
    } else if (sortId === 'recent') {
      out.sort((a, b) => ((stats[b.g.id] && stats[b.g.id].lastMs) || 0) - ((stats[a.g.id] && stats[a.g.id].lastMs) || 0) || byName(a.g.title, b.g.title));
    } else if (sortId === 'za') {
      out.sort((a, b) => byName(b.g.title, a.g.title));
    } else {
      out.sort((a, b) => byName(a.g.title, b.g.title));
    }
    return out;
  }

  function searchPillHtml(search, placeholder) {
    const label = esc(placeholder || t('Buscar na biblioteca'));
    return `<label class="fkdl-search-pill">
          ${ICONS.search}
          <input class="fk-search" id="rcLibSearch" type="search" aria-label="${label}" placeholder="${label}" value="${esc(search || '')}">
        </label>`;
  }

  function toolbarControlsHtml(opts) {
    const o = opts || {};
    const viewMode = o.viewMode || 'grid';
    const viewIco = viewMode === 'list' ? ICONS.list : (viewMode === 'compact' ? ICONS.compact : ICONS.grid);
    const filterCount = Number(o.filterCount) || 0;
    const viewOpen = !!o.viewOpen;
    const actionsOpen = !!o.actionsOpen;
    const drawerOpen = !!o.drawerOpen;

    return `
      <div class="fkdl-toolbar">
        ${searchPillHtml(o.search, o.placeholder)}
        <span class="fkdl-tb-sep" aria-hidden="true"></span>
        ${o.showViewToggle !== false ? `
          <div class="fkdl-pop-anchor">
            <button type="button" class="fkdl-tb-btn fkdl-tb-view${viewOpen ? ' is-open' : ''}" data-fkdl-pop="view" aria-expanded="${viewOpen}" aria-haspopup="menu" title="${t('Modo de visualização')}" aria-label="${t('Modo de visualização')}">
              ${viewIco}${ICONS.chevD}
            </button>
            ${viewOpen ? `
              <div class="fkdl-pop-menu" role="menu" aria-label="${t('Modo de visualização')}">
                ${[
                  ['grid', 'grid', t('Grade')],
                  ['compact', 'compact', t('Grade compacta')],
                  ['list', 'list', t('Lista')]
                ].map(([id, ic, lbl]) => `
                  <button type="button" role="menuitemradio" aria-checked="${viewMode === id}" class="fkdl-pop-item${viewMode === id ? ' is-sel' : ''}" data-fkdl-gview="${id}">
                    ${ICONS[ic]}<span>${esc(lbl)}</span>${viewMode === id ? `<span class="fkdl-pop-chk">${ICONS.check}</span>` : ''}
                  </button>
                `).join('')}
                ${viewMode === 'grid' && o.coverSize ? `
                  <div class="fkdl-pop-size" role="group" aria-label="${t('Tamanho das capas')}">
                    <span>${t('Tamanho das capas')}</span>
                    <div>${[['p', t('Pequenas')], ['m', t('Médias')], ['g', t('Grandes')]].map(([id, lbl]) => `<button type="button" class="fkdl-pop-item${o.coverSize === id ? ' is-sel' : ''}" aria-pressed="${o.coverSize === id}" data-fkdl-csize="${id}">${esc(lbl)}</button>`).join('')}</div>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}
        ${o.actionsHtml ? `
          <div class="fkdl-pop-anchor">
            <button type="button" class="fkdl-tb-btn fkdl-tb-ico${actionsOpen ? ' is-open' : ''}" data-fkdl-pop="actions" aria-expanded="${actionsOpen}" aria-haspopup="menu" title="${t('Ações da biblioteca')}" aria-label="${t('Ações da biblioteca')}">
              ${ICONS.more}
            </button>
            ${actionsOpen ? `<div class="fkdl-pop-menu" role="menu" aria-label="${t('Ações da biblioteca')}">${o.actionsHtml}</div>` : ''}
          </div>
        ` : ''}
        <button type="button" class="fkdl-tb-btn fkdl-tb-filter${drawerOpen ? ' is-open' : ''}${filterCount > 0 ? ' has-active' : ''}" data-fkdl-drawer-toggle="1" aria-expanded="${drawerOpen}">
          ${ICONS.filter}
          <span>${t('Filtrar e ordenar')}</span>
          ${filterCount > 0 ? `<span class="fkdl-tb-badge">${filterCount}</span>` : ''}
        </button>
      </div>
    `;
  }

  function activePillsHtml(filterState, facets) {
    const fs = filterState || createDefaultState();
    const pills = [];
    const findLabel = (arr, id) => {
      const hit = (arr || []).find(x => x.id === id);
      return hit ? hit.label : id;
    };
    for (const id of fs.install || []) pills.push({ group: 'install', id, label: findLabel(facets.install, id) });
    for (const id of fs.platforms || []) pills.push({ group: 'platforms', id, label: findLabel(facets.platforms, id) });
    for (const id of fs.statuses || []) pills.push({ group: 'statuses', id, label: findLabel(facets.statuses, id) });
    for (const id of fs.achievements || []) pills.push({ group: 'achievements', id, label: findLabel(facets.achievements, id) });
    for (const id of fs.genres || []) pills.push({ group: 'genres', id, label: findLabel(facets.genres, id) });
    if (!pills.length) return '';

    return `
      <div class="fkdl-active-bar" role="region" aria-label="${t('Filtros ativos')}">
        ${pills.map(p => `
          <button type="button" class="fkdl-apill" data-fkdl-rm-group="${esc(p.group)}" data-fkdl-rm-id="${esc(p.id)}" title="${t('Remover filtro')}">
            <span>${esc(p.label)}</span>${ICONS.close}
          </button>
        `).join('')}
        <button type="button" class="fkdl-apill-clear" data-fkdl-clear-all="1">${t('Limpar filtros')}</button>
      </div>
    `;
  }

  function checkGridHtml(group, items, selectedArr) {
    const sel = new Set(selectedArr || []);
    return `
      <div class="fkdl-dr-checks">
        ${items.map(it => {
          const checked = sel.has(it.id);
          return `
            <label class="fkdl-chk${checked ? ' is-checked' : ''}${!it.count && !checked ? ' is-zero' : ''}">
              <input type="checkbox" data-fkdl-fgroup="${esc(group)}" value="${esc(it.id)}"${checked ? ' checked' : ''}>
              <span class="fkdl-chk-box" aria-hidden="true">${checked ? ICONS.check : ''}</span>
              <span class="fkdl-chk-lbl" title="${esc(it.label)}">${esc(it.label)}</span>
              <span class="fkdl-chk-n">${it.count}</span>
            </label>
          `;
        }).join('')}
      </div>
    `;
  }

  function sectionHtml(id, title, bodyHtml, collapsedMap) {
    const isClosed = !!(collapsedMap && collapsedMap[id]);
    return `
      <section class="fkdl-dr-sec${isClosed ? ' is-closed' : ''}" data-fkdl-sec="${esc(id)}">
        <button type="button" class="fkdl-dr-sec-hd" data-fkdl-sec-toggle="${esc(id)}" aria-expanded="${!isClosed}">
          <span>${esc(title)}</span>
          <span class="fkdl-dr-chev">${ICONS.chevD}</span>
        </button>
        ${isClosed ? '' : `<div class="fkdl-dr-sec-bd">${bodyHtml}</div>`}
      </section>
    `;
  }

  function drawerHtml(opts) {
    const o = opts || {};
    if (!o.open) return '';
    const fs = o.filterState || createDefaultState();
    const facets = o.facets || {};
    const collapsed = o.collapsed || {};
    const defaultSort = o.defaultSort || 'az';
    const canClear = hasAnyCustom(fs, defaultSort);

    const sortOptions = [
      ['recent', t('Jogado recentemente')],
      ['az', t('Alfabética A–Z')],
      ['za', t('Alfabética Z–A')],
      ['played', t('Mais tempo jogado')]
    ];

    const sortHtml = `
      <div class="fkdl-dr-radios" role="radiogroup" aria-label="${t('Ordenar')}">
        ${sortOptions.map(([val, lbl]) => {
          const on = (fs.sort || 'az') === val;
          return `
            <label class="fkdl-rad${on ? ' is-checked' : ''}">
              <input type="radio" name="fkdlSort" data-fkdl-sort="${esc(val)}" value="${esc(val)}"${on ? ' checked' : ''}>
              <span class="fkdl-rad-dot" aria-hidden="true"></span>
              <span>${esc(lbl)}</span>
            </label>
          `;
        }).join('')}
      </div>
    `;

    const sections = [sectionHtml('sort', t('Ordenar'), sortHtml, collapsed)];

    if (o.showInstall && (facets.hasNotInstalled || (fs.install && fs.install.length))) {
      sections.push(sectionHtml('install', t('Instalação'), checkGridHtml('install', facets.install, fs.install), collapsed));
    }
    if (o.showPlatforms && facets.platforms && facets.platforms.length > 1) {
      sections.push(sectionHtml('platforms', t('Plataforma'), checkGridHtml('platforms', facets.platforms, fs.platforms), collapsed));
    }
    if (facets.statuses && facets.statuses.length) {
      sections.push(sectionHtml('statuses', t('Status'), checkGridHtml('statuses', facets.statuses, fs.statuses), collapsed));
    }
    if (facets.hasAchievements || (fs.achievements && fs.achievements.length)) {
      sections.push(sectionHtml('achievements', t('Conquistas'), checkGridHtml('achievements', facets.achievements, fs.achievements), collapsed));
    }
    if (facets.genres && facets.genres.length) {
      sections.push(sectionHtml('genres', t('Gênero'), checkGridHtml('genres', facets.genres, fs.genres), collapsed));
    }

    return `
      <div class="fkdl-dr-backdrop" data-fkdl-drawer-close="1" aria-hidden="true"></div>
      <aside class="fkdl-drawer" role="dialog" aria-label="${t('Filtrar e ordenar')}">
        <div class="fkdl-dr-head">
          <h2>${t('Filtrar e ordenar')}</h2>
          <div class="fkdl-dr-head-act">
            <button type="button" class="fkdl-dr-clear" data-fkdl-clear-all="1"${canClear ? '' : ' disabled'}>${t('Limpar')}</button>
            <button type="button" class="fkdl-dr-x" data-fkdl-drawer-close="1" aria-label="${t('Fechar')}" title="${t('Fechar (Esc)')}">${ICONS.close}</button>
          </div>
        </div>
        <div class="fkdl-dr-body">
          ${sections.join('')}
        </div>
      </aside>
    `;
  }

  function actionsMenuHtml(filterSys, isAll, steamBusy, ic) {
    if (filterSys === 'steam') {
      return `
        <button type="button" role="menuitem" class="fkdl-pop-item${steamBusy ? ' is-spinning' : ''}" data-steam-act="refresh"${steamBusy ? ' disabled' : ''}>${ic.refresh}<span>${t('Atualizar jogos da Steam')}</span></button>
        <button type="button" role="menuitem" class="fkdl-pop-item" data-steam-act="downloads">${ic.download}<span>${t('Downloads Steam')}</span></button>
      `;
    }
    if (isAll) {
      return `
        <button type="button" role="menuitem" class="fkdl-pop-item" data-rc-rescan="1">${ic.refresh}<span>${t('Escanear agora')}</span></button>
        <button type="button" role="menuitem" class="fkdl-pop-item" data-local-quick="addExe">${ic.plus}<span>${t('Adicionar jogo (.exe)')}</span></button>
        <button type="button" role="menuitem" class="fkdl-pop-item" data-web-add="1">${ic.plus}<span>${t('Adicionar jogo Web')}</span></button>
        <button type="button" role="menuitem" class="fkdl-pop-item" data-open-local="1">${ic.folder}<span>${t('Pastas e Jogos Locais')}</span></button>
      `;
    }
    if (filterSys === 'local') {
      return `
        <button type="button" role="menuitem" class="fkdl-pop-item" data-local-quick="addExe">${ic.plus}<span>${t('Adicionar jogo (.exe)')}</span></button>
        <button type="button" role="menuitem" class="fkdl-pop-item" data-local-quick="scan">${ic.refresh}<span>${t('Buscar novos jogos locais')}</span></button>
        <button type="button" role="menuitem" class="fkdl-pop-item" data-open-local="1">${ic.folder}<span>${t('Pastas e Jogos Locais')}</span></button>
      `;
    }
    if (filterSys === 'web') return `<button type="button" role="menuitem" class="fkdl-pop-item" data-web-add="1">${ic.plus}<span>${t('Adicionar jogo Web')}</span></button>`;
    if (filterSys) {
      return `<button type="button" role="menuitem" class="fkdl-pop-item" data-emu-refresh="${esc(filterSys)}">${ic.refresh}<span>${t('Atualizar jogos desta plataforma')}</span></button>`;
    }
    return '';
  }

  function gameTileHtml(o) {
    const { x, showPlatChip, isFav, isNi, isRunning, art, fallback, platChip, a, hoursTxt, gi, gameCfgMap, viewMode, ic } = o;
    const g = x.g;
    const giAttr = gi != null ? ` data-gi="${gi}"` : '';

    if (viewMode === 'list') {
      const GS = root.FORK_GAME_STATUS;
      const rawSt = (gameCfgMap && gameCfgMap[g.id] && gameCfgMap[g.id].status) || g.status || '';
      const stInfo = GS && GS.info ? GS.info(rawSt) : null;
      const platName = x.sysShort || x.sysName || '';
      return `
        <div class="rc-card fkdl-tile fkdl-list-row${isNi ? ' is-ni' : ''}"${giAttr} data-gid="${esc(g.id)}" data-sid="${esc(x.sh.id)}">
          <div class="rc-card-art fkdl-list-art">
            ${art ? `<img src="${esc(art)}" alt="" loading="lazy" decoding="async">` : fallback}
          </div>
          <div class="fkdl-list-main">
            <div class="rc-card-title" title="${esc(g.title)}">${esc(g.title)}</div>
            <div class="fkdl-list-sub">
              ${showPlatChip && platName ? `<span class="fkdl-list-plat">${esc(platName)}</span>` : ''}
              ${stInfo ? `<span class="fkdl-list-status">${esc(stInfo.label)}</span>` : ''}
              ${isRunning ? `<span class="fkdl-list-live">${t('Jogando agora')}</span>` : ''}
              ${isNi ? `<span class="fkdl-list-ni">${t('Não instalado')}</span>` : ''}
            </div>
          </div>
          <div class="fkdl-list-stats">
            <span class="fkdl-hours">${ic.clock}<span>${esc(hoursTxt)}</span></span>
            <span class="fkdl-ach${a && a.earned >= a.total ? ' is-done' : ''}">${a ? `${ic.trophy}<span>${a.earned}/${a.total}</span>` : ''}</span>
          </div>
          <div class="fkdl-list-acts">
            <button type="button" class="fkdl-fav-btn${isFav ? ' is-fav' : ''}" data-fkdl-fav="${esc(g.id)}" aria-label="${isFav ? t('Remover dos favoritos') : t('Adicionar aos favoritos')}" title="${isFav ? t('Remover dos favoritos') : t('Favoritar')}">
              ${isFav ? ic.star : ic.starLine}
            </button>
            <button type="button" class="fkdl-play-quick fkdl-list-play${isNi ? ' is-install' : ''}" data-fkdl-play="${esc(g.id)}">
              ${isNi ? ic.download : ic.play}<span>${isNi ? t('Instalar') : isRunning ? t('Jogando') : t('Jogar')}</span>
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="rc-card fkdl-tile${isNi ? ' is-ni' : ''}"${giAttr} data-gid="${esc(g.id)}" data-sid="${esc(x.sh.id)}">
        <div class="rc-card-art">
          ${art ? `<img src="${esc(art)}" alt="" loading="lazy" decoding="async">` : fallback}
          ${isFav ? `<span class="fkdl-fav-dot" aria-hidden="true">${ic.star}</span>` : ''}
          ${platChip}
          ${root.FORK_STEAM_DOWNLOADS ? root.FORK_STEAM_DOWNLOADS.badgeHtml(g.id) : ''}
          ${isRunning ? `<span class="fk-playing-pill">${t('Jogando agora')}</span>` : ''}
          <div class="fkdl-hover-bar">
            <div class="fkdl-hover-top">
              <button type="button" class="fkdl-fav-btn${isFav ? ' is-fav' : ''}" data-fkdl-fav="${esc(g.id)}" aria-label="${isFav ? t('Remover dos favoritos') : t('Adicionar aos favoritos')}" title="${isFav ? t('Remover dos favoritos') : t('Favoritar')}">
                ${isFav ? ic.star : ic.starLine}
              </button>
            </div>
            <div class="fkdl-hover-bottom">
              <button type="button" class="fkdl-play-quick${isNi ? ' is-install' : ''}" data-fkdl-play="${esc(g.id)}">
                ${isNi ? ic.download : ic.play}<span>${isNi ? t('Instalar') : isRunning ? t('Jogando') : t('Jogar')}</span>
              </button>
            </div>
          </div>
        </div>
        <div class="rc-card-body">
          <div class="rc-card-title" title="${esc(g.title)}">${esc(g.title)}</div>
          <div class="fkdl-tile-meta">
            <span class="fkdl-hours">${ic.clock}<span>${esc(hoursTxt)}</span></span>
            <span class="fkdl-ach${a && a.earned >= a.total ? ' is-done' : ''}">${a ? `${ic.trophy}<span>${a.earned}/${a.total}</span>` : ''}</span>
          </div>
        </div>
      </div>
    `;
  }

  function listBodyHtml({ list, facets, filterState, drawerOpen, collapsed, showPlatforms, showInstall, defaultSort, gridView, useVgrid, gridInner, search, filterCount, web }) {
    const viewCls = gridView === 'list' ? ' is-list' : (gridView === 'compact' ? ' is-compact' : '');
    const pillsHtml = activePillsHtml(filterState, facets);
    const drawer = drawerHtml({ open: drawerOpen, filterState, facets, showPlatforms, showInstall, collapsed, defaultSort });
    const webEmpty = web && !search && !(filterCount > 0);
    const emptyMsg = (search || filterCount > 0)
      ? t('Tente limpar a busca ou ajustar os filtros selecionados.')
      : web ? t('Jogos que rodam direto no navegador, sem instalar. Você só precisa do endereço.')
      : t('Nenhum jogo nesta lista ainda.');

    return `
      ${pillsHtml}
      ${list.length ? `
        <div class="rcd-lib-grid fkdl-grid${viewCls}" data-fkdl-vgrid="${useVgrid ? '1' : '0'}">
          ${gridInner}
        </div>
      ` : `
        <div class="fkdl-empty">
          <h3>${webEmpty ? t('Nenhum jogo Web ainda') : t('Nenhum jogo encontrado')}</h3>
          <p>${emptyMsg}</p>
          ${webEmpty ? `<button type="button" class="fkdl-btn pri" data-web-add="1"><span>${t('Adicionar jogo Web')}</span></button>` : ''}
          ${(search || filterCount > 0) ? `<button type="button" class="fkdl-btn" data-fkdl-clear-all="1">${t('Limpar filtros')}</button>` : ''}
        </div>
      `}
      ${drawer}
    `;
  }

  const API = {
    ICONS,
    createDefaultState,
    extractGenres,
    gameStatusOf,
    achBucketOf,
    countActiveFilters,
    hasAnyCustom,
    buildFacets,
    applyFiltersAndSort,
    toolbarControlsHtml,
    searchPillHtml,
    activePillsHtml,
    drawerHtml,
    actionsMenuHtml,
    gameTileHtml,
    listBodyHtml
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.FORK_DESKTOP_LIBRARY_FILTERS = API;
})(typeof window !== 'undefined' ? window : globalThis);
