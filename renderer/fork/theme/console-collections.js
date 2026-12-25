'use strict';
// [FORK] Tema Console: aba Coleções na Biblioteca e editor de capas customizadas 1:1.
// Regra D11: nada aqui inicia jogo; selecionar um jogo na coleção abre o perfil do jogo.
// Não registra keydown nem lê navigator.getGamepads: usa o focus-engine.
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const isEn = () => !!(root.FORK_I18N && root.FORK_I18N.current() === 'en');
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }) : null;
  const byName = (a, b) => (collator ? collator.compare(String(a || ''), String(b || '')) : String(a || '').localeCompare(String(b || '')));

  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');

  const KIND_OPTS = [
    { id: 'genre', label: t('Gênero') },
    { id: 'franchise', label: t('Franquia') },
    { id: 'custom', label: t('Personalizada') }
  ];

  const DEFAULT_PRESETS = [
    { key: 'fighting', name: t('Jogos de luta'), kind: 'genre', kindLabel: t('Gênero'), description: t('Combates arcade, torneios 2D e arenas 3D mano a mano.'), cardBg: 'linear-gradient(155deg, #7f1d1d 0%, #1c1917 65%, #0d0e11 100%)', presetArt: 'fork/collections/presets/fighting.jpg' },
    { key: 'rpg', name: t('RPGs'), kind: 'genre', kindLabel: t('Gênero'), description: t('Mundos vastos, progressão de personagem, narrativas densas e combates táticos.'), cardBg: 'linear-gradient(155deg, #312e81 0%, #1e1b4b 60%, #0d0e11 100%)', presetArt: 'fork/collections/presets/rpg.jpg' },
    { key: 'racing', name: t('Corridas'), kind: 'genre', kindLabel: t('Gênero'), description: t('Velocidade máxima em circuitos, ralis, ruas noturnas e karts.'), cardBg: 'linear-gradient(155deg, #0f766e 0%, #0f172a 60%, #0d0e11 100%)', presetArt: '' },
    { key: 'resident-evil', name: 'Resident Evil', kind: 'franchise', kindLabel: t('Franquia'), description: t('A franquia clássica de survival horror: mansões, Raccoon City e pesadelos biológicos.'), cardBg: 'linear-gradient(155deg, #7f1d1d 0%, #271217 58%, #0d0e11 100%)', presetArt: '' },
    { key: 'action-adventure', name: t('Ação e Aventura'), kind: 'genre', kindLabel: t('Gênero'), description: t('Jornadas cinematográficas, exploração de ruínas e combates épicos.'), cardBg: 'linear-gradient(155deg, #92400e 0%, #1c1917 62%, #0d0e11 100%)', presetArt: 'fork/collections/presets/action-adventure.jpg' },
    { key: 'platformer', name: t('Plataforma'), kind: 'genre', kindLabel: t('Gênero'), description: t('Saltos precisos, mundos criativos e clássicos 2D e 3D.'), cardBg: 'linear-gradient(155deg, #1d4ed8 0%, #172554 62%, #0d0e11 100%)', presetArt: '' },
    { key: 'horror', name: t('Terror'), kind: 'genre', kindLabel: t('Gênero'), description: t('Atmosfera opressiva, mistérios sombrios e sobrevivência no limite.'), cardBg: 'linear-gradient(155deg, #4c1d95 0%, #18181b 64%, #0d0e11 100%)', presetArt: '' },
    { key: 'shooter', name: t('Tiro e Ação Tática'), kind: 'genre', kindLabel: t('Gênero'), description: t('Ação em primeira e terceira pessoa, tiroteios intensos e ficção militar.'), cardBg: 'linear-gradient(155deg, #0e7490 0%, #0f172a 64%, #0d0e11 100%)', presetArt: '' }
  ];

  let st = null;
  let editorLayer = null;
  let ed = null;
  let sugLayer = null;
  let sugOpenerEl = null;
  let sugStatus = '';
  let cachedList = null;
  let refreshTimer = null;

  function syncCache() {
    if (st) cachedList = { collections: st.collections, suggestions: st.suggestions, presets: st.presets };
  }

  function ensureLookup() {
    if (!st) return { map: new Map(), list: [] };
    if (!st.gameMap || !st.gameList) {
      const built = buildGameLookup(st.platforms);
      st.gameMap = built.map;
      st.gameList = built.list;
    }
    return { map: st.gameMap, list: st.gameList };
  }

  // [FORK] CONSOLE-AJUSTES 4: capa do tile sem ícone do .exe e sem fundo escolhido (default-covers.js)
  const coverOf = (g, ctx) => (root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.coverOf(g, ctx) : realArtOf(g));
  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }

  function fmtHours(sec) {
    if (root.FORK_CONSOLE_LIBRARY && root.FORK_CONSOLE_LIBRARY.fmtHours) return root.FORK_CONSOLE_LIBRARY.fmtHours(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    return `${h < 10 ? h.toFixed(1).replace('.', isEn() ? '.' : ',') : Math.round(h)} h`;
  }

  function buildGameLookup(platforms) {
    const map = new Map();
    const list = [];
    for (const p of platforms || []) {
      if (!p || p.id === 'all' || p.isVirtualAll) continue;
      for (const g of p.games || []) {
        if (!g || !g.id || g.kind === 'random' || map.has(g.id)) continue;
        const entry = { game: g, shelf: g._realShelf || p };
        map.set(g.id, entry);
        list.push(entry);
      }
    }
    list.sort((a, b) => byName(a.game.title, b.game.title));
    return { map, list };
  }

  function resolveCollectionGames(col, gameMap) {
    const out = [];
    for (const id of (col && col.gameIds) || []) {
      const hit = gameMap && gameMap.get(id);
      if (hit) out.push(hit);
    }
    out.sort((a, b) => byName(a.game.title, b.game.title));
    return out;
  }

  function suggestByPresetOrName(allEntries, presetKey, name) {
    const preset = (st && st.presets || DEFAULT_PRESETS).find(p => p.key === presetKey) || null;
    const nq = norm(name);
    const out = new Set();
    for (const e of allEntries || []) {
      const g = e && e.game;
      if (!g) continue;
      const nt = norm(g.title);
      if (preset && Array.isArray(preset.matchTitle) && preset.matchTitle.some(pat => {
        const strict = /\s$/.test(pat);
        const np = norm(pat);
        return np && (strict ? (` ${nt} `).includes(` ${np} `) : (` ${nt}`).includes(` ${np}`));
      })) {
        out.add(g.id);
        continue;
      }
      if (preset && Array.isArray(preset.matchGenres) && preset.matchGenres.length) {
        const inf = g.info || {};
        const fields = [...(Array.isArray(inf.genres) ? inf.genres : String(inf.genres || '').split(/[;|,/]/)), ...(Array.isArray(inf.tags) ? inf.tags : String(inf.tags || '').split(/[;|,/]/))].map(norm).filter(Boolean);
        if (fields.some(fg => preset.matchGenres.some(mg => fg === norm(mg) || (` ${fg} `).includes(` ${norm(mg)} `)))) {
          out.add(g.id);
          continue;
        }
      }
      if (!preset && nq && nq.length >= 3 && (` ${nt} `).includes(` ${nq} `)) {
        out.add(g.id);
      }
    }
    return [...out];
  }

  function renderCoverVisual(col, entries, showBadges = true) {
    const coverFitCls = col.coverFit === 'contain' ? ' fit-contain' : '';
    let artHtml = '';
    if (col.coverUrl) {
      artHtml = `<img class="fkcol-cover-img${coverFitCls}" src="${esc(col.coverUrl)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`;
    } else {
      const arts = [];
      for (const e of entries || []) {
        const u = realArtOf(e && e.game ? e.game : e);
        if (u && !arts.includes(u)) arts.push(u);
        if (arts.length >= 3) break;
      }
      if (arts.length) {
        const fan = arts.length === 1
          ? [arts[0]]
          : arts.length === 2
            ? [arts[1], arts[0]]
            : [arts[1], arts[0], arts[2]];
        artHtml = `<span class="fkcol-fan is-n${fan.length}" aria-hidden="true">${fan.map((u, idx) => `<span class="fkcol-fan-c c${idx}"><img src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.parentElement.remove()"></span>`).join('')}</span>`;
      } else {
        artHtml = `<span class="fkcol-fallback-ico" aria-hidden="true">${ico('collections')}</span>`;
      }
    }
    const kindLabel = ((KIND_OPTS.find(k => k.id === col.kind) || {}).label) || col.kindLabel || KIND_OPTS[2].label;
    const count = Array.isArray(entries) ? entries.length : ((col.gameIds && col.gameIds.length) || 0);
    return `<span class="fkcol-cover" style="background:${esc(col.cardBg || 'linear-gradient(155deg, #1f2937 0%, #111318 100%)')}">${artHtml}<span class="fkcol-cover-scrim" aria-hidden="true"></span>${showBadges ? `<span class="fkcol-kind-pill">${esc(kindLabel)}</span><span class="fkl-plat-count">${ico('game')}${count}</span>` : ''}</span>`;
  }

  function renderSuggestionsCardsHtml(gameMap) {
    const sugs = (st && Array.isArray(st.suggestions)) ? st.suggestions : [];
    if (!sugs.length) return '';
    return sugs.map((s, idx) => {
      const entries = (s.gameIds || []).map(id => gameMap.get(id)).filter(Boolean);
      const count = entries.length || (s.gameIds ? s.gameIds.length : 0);
      return `<article class="fkcol-sug-card" aria-label="${esc(s.name)}">
        <div class="fkcol-sug-art">${renderCoverVisual({ ...s, gameIds: s.gameIds }, entries, true)}</div>
        <div class="fkcol-sug-body">
          <p class="fkcol-sug-name">${esc(s.name)}</p>
          <p class="fkcol-sug-desc">${esc(s.description || t({ one: '1 jogo detectado na biblioteca.', other: '{n} jogos detectados na biblioteca.' }, { n: count }))}</p>
          <div class="fkcol-sug-acts">
            <button type="button" class="fkcol-btn-primary fkcol-sug-btn" data-col-apply="${esc(s.key)}" data-fx data-fx-group="col-sug-list" data-fx-id="col-apply-${esc(s.key)}"${idx === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Criar coleção')};back:${t('Fechar')}">${t('Aplicar')}</button>
            <button type="button" class="fkcol-btn-ghost fkcol-sug-btn" data-col-dismiss="${esc(s.key)}" data-fx data-fx-group="col-sug-list" data-fx-id="col-dis-${esc(s.key)}" data-fx-hints="ok:${t('Dispensar sugestão')};back:${t('Fechar')}">${t('Ignorar')}</button>
          </div>
        </div>
      </article>`;
    }).join('');
  }

  // ---- Vitrine (console-col-show.js, sob demanda; docs/COLECOES-DESTAQUE-PLAN.md) ----
  const SHOW = () => root.FORK_CONSOLE_COL_SHOW || null;
  let showLoad = null;
  function loadShow() {
    if (SHOW() || showLoad || typeof document === 'undefined' || !document.head) return showLoad || Promise.resolve();
    const lk = document.createElement('link');
    lk.rel = 'stylesheet';
    lk.href = 'fork/theme/console-col-show.css';
    const css = new Promise((ok, no) => { lk.onload = ok; lk.onerror = () => no(new Error('console-col-show.css não carregou')); });
    document.head.appendChild(lk);
    showLoad = Promise.all([css, new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = 'fork/theme/console-col-show.js';
      sc.onload = ok;
      sc.onerror = () => no(new Error('console-col-show.js não carregou'));
      document.head.appendChild(sc);
    })]).catch(e => { showLoad = null; lk.remove(); console.warn('[fork:console-collections] vitrine:', e && e.message); });
    return showLoad;
  }
  const isShow = () => !!(st && !st.activeColId && !st.allGrid && SHOW() && (st.collections || []).length);
  function showOpts() {
    const { map } = ensureLookup();
    return {
      cols: st.collections, presets: st.presets, engine: st.engine, showId: st.showId,
      stats: (st.ctx && st.ctx.getGameStats && st.ctx.getGameStats()) || {},
      entriesOf: col => resolveCollectionGames(col, map),
      coverOf: g => coverOf(g, st && st.ctx),
      onShow: id => { if (st) st.showId = id; },
      open: openCollection,
      openGame: e => { if (st && st.ctx && st.ctx.openDetails) st.ctx.openDetails(e.game, e.shelf); },
      openAll: () => setAllGrid(true)
    };
  }
  // "Todas as coleções": a grade com sugestões e nova coleção; B volta à vitrine
  function setAllGrid(on) {
    if (!st) return;
    st.allGrid = on;
    if (st.onRender) st.onRender();
    const el = !on && st.host && st.host.querySelector('[data-cs-all]');
    if (st.engine) { if (el) st.engine.focus(el); else st.engine.enterGroup('content'); }
  }

  function renderOverviewHtml(tabsBar) {
    if (st && !cachedList && !st.loading) {
      if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
      refresh();
    }
    if (isShow()) return tabsBar + SHOW().html(showOpts());
    if (!SHOW()) {
      const token = st.token;
      loadShow().then(() => { if (st && st.token === token && isShow() && st.onRender) st.onRender(); });
    }
    const { map } = ensureLookup();
    const backTo = st.allGrid && SHOW() ? t('Voltar') : t('Ir para a barra');
    const cols = st.collections || [];
    const sugs = (st && Array.isArray(st.suggestions)) ? st.suggestions : [];
    const sugBtn = sugs.length
      ? `<button type="button" class="fkcol-btn-ghost" data-col-sugs data-fx data-fx-group="content" data-fx-id="col-sugs" data-fx-hints="ok:${t('Ver sugestões')};ltrt:${t('Aba')};back:${backTo}"><span>${t('Sugestões')}</span><span class="fkcol-sug-badge">${sugs.length}</span></button>`
      : '';
    const toolbar = `
      <div class="fkcol-bar">
        <div class="fkcol-bar-copy">
          <p class="fkcol-bar-title">${t('Suas coleções de jogos')}</p>
          <p class="fkcol-bar-sub">${t('Agrupe franquias e gêneros com detecção automática ou crie coleções personalizadas')}</p>
        </div>
        <div class="fkcol-bar-actions">
          ${sugBtn}
          <button type="button" class="fkcol-btn-primary" data-col-new data-fx data-fx-group="content" data-fx-id="col-new"${!cols.length && !sugs.length ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Criar coleção')};ltrt:${t('Aba')};back:${backTo}">
            <span>${t('+ Nova coleção')}</span>
          </button>
        </div>
      </div>`;

    if (!cols.length) {
      const emptyAct = sugs.length
        ? `<button type="button" class="fkcol-btn-primary" data-col-sugs data-fx data-fx-group="content" data-fx-id="col-sugs-empty" data-fx-default data-fx-hints="ok:${t('Ver sugestões')};ltrt:${t('Aba')};back:${backTo}">${t({ one: 'Ver 1 sugestão', other: 'Ver {n} sugestões' }, { n: sugs.length })}</button>`
        : undefined;
      const emptyTxt = sugs.length
        ? t('Crie uma coleção personalizada ou abra as sugestões detectadas automaticamente na sua biblioteca.')
        : t('Selecione Nova coleção para começar ou escolha um modelo pronto.');
      return `${tabsBar}${toolbar}${emptyUi({ icon: 'library', title: t('Nenhuma coleção ainda'), text: emptyTxt, action: emptyAct }, `<p class="fkl-lead">${emptyTxt}</p>${emptyAct || ''}`)}`;
    }

    const cards = cols.map((col, idx) => {
      const entries = resolveCollectionGames(col, map);
      const count = entries.length;
      return `<button type="button" class="fkcol-card" role="listitem" data-col-id="${esc(col.id)}"
        data-fx data-fx-group="content" data-fx-id="col-${esc(col.id)}"${idx === 0 ? ' data-fx-default' : ''}
        data-fx-hints="ok:${t('Abrir coleção')};x:${t('Editar e capa')};y:${t('Nova coleção')};ltrt:${t('Aba')};back:${backTo}"
        aria-label="${esc(col.name)}, ${t({ one: '1 jogo', other: '{n} jogos' }, { n: count })}">
        ${renderCoverVisual(col, entries, true)}
        <span class="fkcol-meta">
          <span class="fkcol-name">${esc(col.name)}</span>
          ${col.description ? `<span class="fkcol-desc">${esc(col.description)}</span>` : ''}
        </span>
      </button>`;
    }).join('');

    const gridHtml = `<div class="fkcol-grid" role="list" aria-label="${t('Coleções')}">${cards}</div>`;
    return `${tabsBar}${toolbar}${gridHtml}`;
  }

  function renderDetailHtml(tabsBar) {
    if (st && !cachedList && !st.loading) {
      if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
      refresh();
    }
    const col = (st.collections || []).find(c => c.id === st.activeColId);
    if (!col) {
      st.activeColId = '';
      return tabsBar ? renderOverviewHtml(tabsBar) : '';
    }
    const { map } = ensureLookup();
    const entries = resolveCollectionGames(col, map);
    st.detailEntries = entries;
    const stats = (st.ctx && st.ctx.getGameStats && st.ctx.getGameStats()) || {};
    const totalSec = entries.reduce((acc, e) => acc + (Number(stats[e.game.id] && stats[e.game.id].totalSec) || 0), 0);
    const totalHoursTxt = fmtHours(totalSec);
    const kindLabel = col.kind === 'franchise' ? t('Coleção por franquia') : col.kind === 'genre' ? t('Coleção por gênero') : t('Coleção personalizada');
    const heroBgUrl = col.coverUrl || (entries[0] && realArtOf(entries[0].game)) || '';

    const hero = `
      <div class="fkcol-hero">
        ${heroBgUrl ? `<img class="fkcol-hero-bg" src="${esc(heroBgUrl)}" alt="" aria-hidden="true">` : ''}
        <div class="fkcol-hero-scrim" aria-hidden="true"></div>
        <div class="fkcol-hero-art">${renderCoverVisual(col, entries, false)}</div>
        <div class="fkcol-hero-copy">
          <div class="fkcol-hero-line">
            <h1 class="fkl-title">${esc(col.name)}</h1>
            <span class="fkcol-hero-badge">${esc(kindLabel)}</span>
            <span class="fkcol-hero-badge">${ico('game')}${entries.length}</span>
            ${totalHoursTxt ? `<span class="fkcol-hero-badge">${ico('clock')}${esc(totalHoursTxt)}</span>` : ''}
          </div>
          ${col.description ? `<p class="fkcol-hero-desc">${esc(col.description)}</p>` : ''}
        </div>
        <div class="fkcol-hero-actions">
          <button type="button" class="fkcol-btn-primary" data-col-edit="${esc(col.id)}" data-fx data-fx-group="content" data-fx-id="col-edit" data-fx-hints="ok:${t('Editar e capa')};back:${t('Coleções')}">${t('Editar e capa')}</button>
          <button type="button" class="fkcol-btn-ghost" data-col-manage="${esc(col.id)}" data-fx data-fx-group="content" data-fx-id="col-manage" data-fx-hints="ok:${t('Gerenciar jogos')};back:${t('Coleções')}">${t('Gerenciar jogos')}</button>
        </div>
      </div>`;

    // muitos jogos (uma coleção por gênero pode ter a biblioteca inteira): só as linhas na tela (skill listas-grandes)
    const VG = root.FORK_VGRID;
    st.cvgNeed = !!VG && entries.length >= VG.MIN;
    const tileHtml = i => {
      const e = entries[i];
      const g = e.game;
      const sh = e.shelf;
      const h = fmtHours(stats[g.id] && stats[g.id].totalSec);
      const logo = platLogoOf(sh, g);
      const cov = coverOf(g);
      return `<button type="button" class="fkl-tile" data-cgi="${i}" data-fx data-fx-group="content" data-fx-id="colgame-${esc(g.id)}"${i === 0 ? ' data-fx-default' : ''}
        data-fx-hints="ok:${t('Abrir jogo')};x:${t('Editar coleção')};back:${t('Coleções')}" aria-label="${esc(g.title)}${h ? ', ' + esc(h) : ''}">
        <span class="fkl-cover">${root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) : `<span class="fkl-cover-fallback">${esc(g.title)}</span>`}${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : ''}</span>
        <span class="fkl-name">${esc(g.title)}</span>
        <span class="fkl-tile-meta"><span class="fkl-hours">${ico('clock')}${h ? esc(h) : '- h'}</span>${(() => { const a = root.FORK_CONSOLE_LIBRARY && root.FORK_CONSOLE_LIBRARY.achFor ? root.FORK_CONSOLE_LIBRARY.achFor(g) : null; return a ? `<span class="fkl-ach-mini${a.earned >= a.total ? ' is-done' : ''}">${ico('trophy')}<span>${a.earned}/${a.total}</span></span>` : ''; })()}</span>
      </button>`;
    };
    st.cTile = tileHtml;
    const tiles = st.cvgNeed ? '' : entries.map((e, i) => tileHtml(i)).join('');

    return `${hero}<div class="fkl-grid" role="list" aria-label="${t('Jogos de {nome}', { nome: esc(col.name) })}">${tiles || st.cvgNeed ? tiles : '<p class="fkl-lead">' + t('Nenhum jogo adicionado a esta coleção ainda. Use Gerenciar jogos para incluir títulos da sua biblioteca.') + '</p>'}</div>`;
  }

  function watchDetailCovers(wrap) {
    if (!st || !wrap) return;
    if (st.io) { st.io.disconnect(); st.io = null; }
    if (st.cvg) { st.cvg.destroy(); st.cvg = null; }
    const grid = wrap.querySelector('.fkl-grid');
    if (!grid) return;
    const fill = el => {
      if (!st.ctx || !st.ctx.getCoverUrl) return;
      const box = el.querySelector('.fkl-cover');
      if (!box || box.querySelector('.fkl-cover-img')) return;
      const entry = st.detailEntries && st.detailEntries[Number(el.getAttribute('data-cgi'))];
      const url = entry && entry.game && entry.game.kind !== 'steam' ? coverOf(entry.game, st.ctx) : ''; // [FORK] PC sem capa: nunca o ícone do .exe
      if (url) box.insertAdjacentHTML('afterbegin', `<img class="fkl-cover-img" src="${esc(url)}" alt="" decoding="async" onerror="this.remove()">`);
    };
    if (st.cvgNeed) {
      st.cvg = root.FORK_VGRID.attach({ grid, scroller: wrap, count: st.detailEntries.length, tileHtml: st.cTile, attr: 'data-cgi', onTiles: els => els.forEach(fill),
        focusedIndex: () => { const f = st.engine && st.engine.focused(); return f && f.hasAttribute('data-cgi') ? Number(f.getAttribute('data-cgi')) : -1; } });
      return;
    }
    if (!st.ctx || !st.ctx.getCoverUrl) return;
    const need = [...grid.querySelectorAll('[data-cgi]')].filter(el => !el.querySelector('.fkl-cover-img'));
    if (!need.length) return;
    if (typeof IntersectionObserver === 'undefined') { need.forEach(fill); return; }
    st.io = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { fill(e.target); st.io.unobserve(e.target); } }), { root: wrap, rootMargin: '400px' });
    need.forEach(el => st.io.observe(el));
  }

  function bindOverview(wrap) {
    const newBtn = wrap.querySelector('[data-col-new]');
    if (newBtn) newBtn.addEventListener('click', () => openEditor(null));
    wrap.querySelectorAll('[data-col-sugs]').forEach(btn => {
      btn.addEventListener('click', () => openSuggestionsModal());
    });
    wrap.querySelectorAll('[data-col-id]').forEach(btn => {
      btn.addEventListener('click', () => openCollection(btn.getAttribute('data-col-id')));
    });
  }

  function isSuggestionsOpen() {
    return !!(sugLayer && !sugLayer.hidden && sugLayer.isConnected);
  }

  function closeSuggestionsModal() {
    if (!sugLayer) return;
    const el = sugLayer;
    const prev = sugOpenerEl;
    sugOpenerEl = null;
    sugStatus = '';
    el.hidden = true;
    el.innerHTML = '';
    if (st && st.engine) {
      st.engine.popLayer(el);
      if (prev && prev.isConnected) st.engine.focus(prev, 'restore');
      else st.engine.enterGroup('content');
    }
  }

  function renderSuggestionsModal() {
    if (!isSuggestionsOpen() || !st) return;
    const { map } = ensureLookup();
    const sugs = Array.isArray(st.suggestions) ? st.suggestions : [];
    const cardsHtml = renderSuggestionsCardsHtml(map);
    const bodyHtml = cardsHtml
      ? `<div class="fkcol-sug-grid">${cardsHtml}</div>`
      : emptyUi({ icon: 'library', title: t('Nenhuma sugestão pendente'), text: t('Todas as sugestões automáticas já foram aplicadas ou ignoradas.'), compact: true }, '<p class="fkl-lead">' + t('Nenhuma sugestão pendente no momento.') + '</p>');

    sugLayer.innerHTML = `
      <div class="fkcol-backdrop" data-sug-close></div>
      <div class="fkcol-modal fkcol-modal-sug" role="dialog" aria-modal="true" aria-label="${t('Sugestões para sua biblioteca')}">
        <header class="fkcol-mhead">
          <div>
            <h2 class="fkcol-mhead-title">${t('Sugestões para sua biblioteca')}</h2>
            <p class="fkcol-mhead-sub">${t('Franquias e gêneros encontrados automaticamente nos seus jogos. Aplique em 1 clique.')}</p>
          </div>
          <button type="button" class="fkcol-btn-ghost" data-sug-close data-fx data-fx-group="col-sug-head" data-fx-id="sug-close"${!sugs.length ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${t('Fechar')}</button>
        </header>
        <div class="fkcol-sug-mbody">${bodyHtml}</div>
        <footer class="fkcol-mfoot">
          <div class="fkcol-mfoot-left">
            <span class="fkcol-status" aria-live="polite">${esc(sugStatus || (sugs.length ? t({ one: '1 sugestão disponível', other: '{n} sugestões disponíveis' }, { n: sugs.length }) : ''))}</span>
          </div>
          <div class="fkcol-mfoot-right">
            <button type="button" class="fkcol-btn-ghost" data-sug-close data-fx data-fx-group="col-sug-foot" data-fx-id="sug-done" data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${t('Concluir')}</button>
          </div>
        </footer>
      </div>
    `;

    sugLayer.querySelectorAll('[data-sug-close]').forEach(b => b.addEventListener('click', closeSuggestionsModal));

    const syncFromModal = (res, msg) => {
      if (!st || !res) return;
      if (Array.isArray(res.collections)) st.collections = res.collections;
      if (Array.isArray(res.suggestions)) st.suggestions = res.suggestions;
      syncCache();
      if (st.onRender) st.onRender();
      sugStatus = msg || '';
      if (!st.suggestions.length) {
        closeSuggestionsModal();
        return;
      }
      renderSuggestionsModal();
    };

    sugLayer.querySelectorAll('[data-col-apply]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const key = btn.getAttribute('data-col-apply');
        const sug = (st && st.suggestions || []).find(s => s.key === key);
        const api = forkApi();
        if (!sug || !api || !api.collectionsSave) return;
        btn.disabled = true;
        try {
          const res = await api.collectionsSave({
            name: sug.name,
            kind: sug.kind,
            presetKey: sug.presetKey || '',
            description: sug.description || '',
            cardBg: sug.cardBg || '',
            coverFit: sug.coverFit || 'cover',
            gameIds: sug.gameIds || []
          });
          syncFromModal(res, t('Coleção "{name}" criada.', { name: sug.name }));
        } catch (err) {
          btn.disabled = false;
          console.warn('[fork:console-collections] aplicar sugestão:', err && err.message);
        }
      });
    });

    sugLayer.querySelectorAll('[data-col-dismiss]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const key = btn.getAttribute('data-col-dismiss');
        const sug = (st && st.suggestions || []).find(s => s.key === key);
        const api = forkApi();
        if (!key || !api || !api.collectionsDismissSuggestion) return;
        btn.disabled = true;
        try {
          const res = await api.collectionsDismissSuggestion(key);
          syncFromModal(res, sug ? t('Sugestão "{name}" ignorada.', { name: sug.name }) : t('Sugestão ignorada.'));
        } catch (err) {
          btn.disabled = false;
          console.warn('[fork:console-collections] ignorar sugestão:', err && err.message);
        }
      });
    });

    if (st && st.engine) {
      const target = sugLayer.querySelector('[data-col-apply]') || sugLayer.querySelector('[data-sug-close]');
      if (target) st.engine.focus(target, 'restore');
    }
  }

  function openSuggestionsModal() {
    if (!st || !st.host || !st.engine) return;
    ensureLookup();
    const shell = st.host.closest('.fkc') || st.host;
    if (!sugLayer || !sugLayer.isConnected) {
      sugLayer = document.createElement('div');
      sugLayer.className = 'fkcol-layer';
      sugLayer.setAttribute('data-fx-hints', `ok:${t('Selecionar')};back:${t('Fechar')}`);
      sugLayer.hidden = true;
      shell.appendChild(sugLayer);
    }
    sugOpenerEl = st.engine.focused ? st.engine.focused() : null;
    sugStatus = '';
    sugLayer.hidden = false;
    st.engine.pushLayer(sugLayer, act => {
      if (act === 'back') { closeSuggestionsModal(); return true; }
      return false;
    }, 'collection-suggestions');
    renderSuggestionsModal();
  }

  function bindDetail(wrap) {
    const editBtn = wrap.querySelector('[data-col-edit]');
    if (editBtn) editBtn.addEventListener('click', () => {
      const col = st.collections.find(c => c.id === editBtn.getAttribute('data-col-edit'));
      if (col) openEditor(col);
    });
    const manageBtn = wrap.querySelector('[data-col-manage]');
    if (manageBtn) manageBtn.addEventListener('click', () => {
      const col = st.collections.find(c => c.id === manageBtn.getAttribute('data-col-manage'));
      if (col) openEditor(col, true);
    });
    // um ouvinte só na grade: com muitos jogos os quadros entram e saem (console-vgrid.js)
    const grid = wrap.querySelector('.fkl-grid');
    if (grid) grid.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-cgi]');
      const entry = btn && st.detailEntries && st.detailEntries[Number(btn.getAttribute('data-cgi'))];
      if (entry && st.ctx && st.ctx.openDetails) st.ctx.openDetails(entry.game, entry.shelf);
    });
    watchDetailCovers(wrap);
  }

  function openCollection(id) {
    if (!st) return;
    st.activeColId = id;
    if (st.onRender) st.onRender();
    if (st.engine) st.engine.enterGroup('content');
  }

  function backToOverview() {
    if (!st) return;
    const id = st.activeColId;
    st.activeColId = '';
    st.showId = id;
    if (st.onRender) st.onRender();
    if (st.engine) {
      const card = st.host && st.host.querySelector(`[data-col-id="${CSS.escape(id || '')}"]`);
      if (card) st.engine.focus(card, 'restore');
      else st.engine.enterGroup('content');
    }
  }

  function isEditorOpen() {
    return !!(editorLayer && !editorLayer.hidden && editorLayer.isConnected);
  }

  function closeEditor() {
    if (!editorLayer) return;
    const el = editorLayer;
    const prev = ed && ed.openerEl;
    ed = null;
    el.hidden = true;
    el.innerHTML = '';
    if (st && st.engine) {
      st.engine.popLayer(el);
      if (prev && prev.isConnected) st.engine.focus(prev, 'restore');
      else st.engine.enterGroup('content');
    }
  }

  function renderPickerList() {
    if (!isEditorOpen() || !ed) return;
    const listEl = editorLayer.querySelector('.fkcol-picker-list');
    const countEl = editorLayer.querySelector('.fkcol-picker-count');
    if (countEl) countEl.innerHTML = `${ico('game')}${t({ one: '1 selecionado', other: '{n} selecionados' }, { n: ed.selectedIds.size })}`;
    if (!listEl) return;

    const q = norm(ed.filter);
    const items = (st && st.gameList ? st.gameList : []).filter(e => !q || norm(e.game.title).includes(q));
    const sliced = items.slice(0, 120);
    if (!sliced.length) {
      listEl.innerHTML = emptyUi({ icon: 'search', title: t('Nenhum jogo encontrado'), text: t('Nenhum jogo corresponde a este filtro.'), compact: true }, '<p class="fkl-lead">' + t('Nenhum jogo encontrado para este filtro.') + '</p>');
      return;
    }

    listEl.innerHTML = sliced.map((e, i) => {
      const g = e.game;
      const sel = ed.selectedIds.has(g.id);
      const art = realArtOf(g);
      const logo = platLogoOf(e.shelf, g);
      return `<button type="button" class="fkcol-pick-item${sel ? ' sel' : ''}" data-pick-gid="${esc(g.id)}"
        data-fx data-fx-group="col-ed-games" data-fx-id="pick-${i}"${ed.focusGames && i === 0 ? ' data-fx-default' : ''}
        data-fx-hints="ok:${sel ? t('Remover jogo') : t('Incluir jogo')};back:${t('Fechar')}">
        <span class="fkcol-pick-check" aria-hidden="true">${sel ? '✓' : ''}</span>
        <span class="fkcol-pick-thumb">${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ''}</span>
        <span class="fkcol-pick-title">${esc(g.title)}</span>
        ${logo ? `<img class="fkcol-pick-plat" src="${esc(logo)}" alt="">` : ''}
      </button>`;
    }).join('');

    listEl.querySelectorAll('[data-pick-gid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gid = btn.getAttribute('data-pick-gid');
        if (!gid || !ed) return;
        if (ed.selectedIds.has(gid)) ed.selectedIds.delete(gid);
        else ed.selectedIds.add(gid);
        btn.classList.toggle('sel', ed.selectedIds.has(gid));
        const chk = btn.querySelector('.fkcol-pick-check');
        if (chk) chk.textContent = ed.selectedIds.has(gid) ? '✓' : '';
        const ce = editorLayer.querySelector('.fkcol-picker-count');
        if (ce) ce.innerHTML = `${ico('game')}${t({ one: '1 selecionado', other: '{n} selecionados' }, { n: ed.selectedIds.size })}`;
        refreshEditorPreview();
      });
    });
  }

  function refreshEditorPreview() {
    if (!isEditorOpen() || !ed) return;
    const prevWrap = editorLayer.querySelector('.fkcol-preview');
    if (!prevWrap) return;
    const preset = (st.presets || DEFAULT_PRESETS).find(p => p.key === ed.presetKey) || null;
    const previewCol = {
      name: ed.name || t('Nova coleção'),
      kind: ed.kind,
      kindLabel: (KIND_OPTS.find(k => k.id === ed.kind) || KIND_OPTS[2]).label,
      coverFit: ed.coverFit,
      cardBg: ed.cardBg || (preset && preset.cardBg) || 'linear-gradient(155deg, #1f2937 0%, #111318 100%)',
      coverUrl: ed.customUrl || (preset && preset.presetArt) || ''
    };
    const entries = (st.gameList || []).filter(e => ed.selectedIds.has(e.game.id));
    prevWrap.innerHTML = renderCoverVisual(previewCol, entries, true);
  }

  function renderEditor() {
    if (!isEditorOpen() || !ed) return;
    const presets = st.presets && st.presets.length ? st.presets : DEFAULT_PRESETS;
    const hasCoverToClear = !!(ed.customUrl || ed.draftCoverFile);

    editorLayer.innerHTML = `
      <div class="fkcol-backdrop" data-ed-close></div>
      <div class="fkcol-modal" role="dialog" aria-modal="true" aria-label="${ed.isNew ? t('Criar coleção') : t('Editar coleção')}">
        <header class="fkcol-mhead">
          <div>
            <h2 class="fkcol-mhead-title">${ed.isNew ? t('Nova coleção') : t('Editar: {nome}', { nome: esc(ed.name) })}</h2>
            <p class="fkcol-mhead-sub">${t('Proporção ideal 1:1 (800x800 px) com topo limpo para os selos da TV')}</p>
          </div>
          <button type="button" class="fkcol-btn-ghost" data-ed-close data-fx data-fx-group="col-ed-head" data-fx-id="ed-close" data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${t('Fechar')}</button>
        </header>
        <div class="fkcol-mbody">
          <div class="fkcol-col-left">
            <div>
              <span class="fkcol-label">${t('Modelos prontos com capa')}</span>
              <div class="fkcol-presets">
                ${presets.map(p => `<button type="button" class="fkcol-preset${ed.presetKey === p.key ? ' sel' : ''}" data-ed-preset="${esc(p.key)}"
                  data-fx data-fx-group="col-ed-form" data-fx-id="ed-pre-${esc(p.key)}" data-fx-hints="ok:${t('Aplicar modelo')}">
                  <span class="fkcol-preset-img">${p.presetArt ? `<img src="${esc(p.presetArt)}" alt="" loading="lazy">` : `<span class="fkcol-preset-ph" style="background:${esc(p.cardBg)}">${ico('collections')}</span>`}</span>
                  <span class="fkcol-preset-name">${esc(p.name)}</span>
                </button>`).join('')}
              </div>
            </div>
            <div>
              <span class="fkcol-label">${t('Capa customizada e enquadramento')}</span>
              <div class="fkcol-cover-box">
                <div class="fkcol-preview"></div>
                <div class="fkcol-cover-btns">
                  <button type="button" class="fkcol-btn-ghost" data-ed-pick data-fx data-fx-group="col-ed-form" data-fx-id="ed-pick" data-fx-hints="ok:${t('Escolher imagem do PC')}">${t('Escolher capa do PC...')}</button>
                  <button type="button" class="fkcol-btn-ghost" data-ed-fit data-fx data-fx-group="col-ed-form" data-fx-id="ed-fit" data-fx-hints="ok:${t('Alternar ajuste')}">${ed.coverFit === 'contain' ? t('Ajuste: Ajustar (contain)') : t('Ajuste: Preencher (cover)')}</button>
                  ${hasCoverToClear ? `<button type="button" class="fkcol-btn-ghost" data-ed-clear data-fx data-fx-group="col-ed-form" data-fx-id="ed-clear" data-fx-hints="ok:${t('Remover capa customizada')}">${t('Usar capa padrão')}</button>` : ''}
                </div>
              </div>
            </div>
            <div>
              <label class="fkcol-label" for="fkcolEdName">${t('Nome da coleção')}</label>
              <input id="fkcolEdName" type="text" class="fkcol-input" data-ed-name maxlength="80" placeholder="${t('Ex.: Metroidvanias, Jogos de luta, Resident Evil')}" value="${esc(ed.name)}" data-fx data-fx-group="col-ed-form" data-fx-id="ed-name" data-fx-hints="ok:${t('Digitar nome')}">
            </div>
            <div>
              <span class="fkcol-label">${t('Tipo de coleção')}</span>
              <div class="fkcol-kinds">
                ${KIND_OPTS.map(k => `<button type="button" class="fkcol-kind-btn${ed.kind === k.id ? ' sel' : ''}" data-ed-kind="${k.id}" data-fx data-fx-group="col-ed-form" data-fx-id="ed-kind-${k.id}" data-fx-hints="ok:${t('Selecionar tipo')}">${esc(k.label)}</button>`).join('')}
              </div>
            </div>
            <div>
              <label class="fkcol-label" for="fkcolEdDesc">${t('Descrição curta')}</label>
              <input id="fkcolEdDesc" type="text" class="fkcol-input" data-ed-desc maxlength="240" placeholder="${t('Opcional: tema ou critério desta coleção')}" value="${esc(ed.description)}" data-fx data-fx-group="col-ed-form" data-fx-id="ed-desc" data-fx-hints="ok:${t('Digitar descrição')}">
            </div>
          </div>
          <div class="fkcol-col-right">
            <span class="fkcol-label">${t('Jogos incluídos')}</span>
            <div class="fkcol-picker-top">
              <input type="search" class="fkcol-input" data-ed-filter placeholder="${t('Filtrar jogos da biblioteca...')}" value="${esc(ed.filter)}" data-fx data-fx-group="col-ed-games" data-fx-id="ed-filter" data-fx-hints="ok:${t('Filtrar jogos')}">
              <button type="button" class="fkcol-btn-ghost" data-ed-suggest data-fx data-fx-group="col-ed-games" data-fx-id="ed-suggest" data-fx-hints="ok:${t('Sugerir jogos')}">${t('Sugerir')}</button>
              <span class="fkcol-picker-count"></span>
            </div>
            <div class="fkcol-picker-list" role="group" aria-label="${t('Selecionar jogos')}"></div>
          </div>
        </div>
        <footer class="fkcol-mfoot">
          <div class="fkcol-mfoot-left">
            ${!ed.isNew ? `<button type="button" class="fkcol-btn-ghost fkcol-btn-danger" data-ed-delete data-fx data-fx-group="col-ed-foot" data-fx-id="ed-delete" data-fx-hints="ok:${t('Excluir coleção')}">${ed.confirmDelete ? t('Confirmar exclusão') : t('Excluir coleção')}</button>` : ''}
            <span class="fkcol-status" aria-live="polite">${esc(ed.status || '')}</span>
          </div>
          <div class="fkcol-mfoot-right">
            <button type="button" class="fkcol-btn-ghost" data-ed-close data-fx data-fx-group="col-ed-foot" data-fx-id="ed-cancel" data-fx-hints="ok:${t('Cancelar')}">${t('Cancelar')}</button>
            <button type="button" class="fkcol-btn-primary" data-ed-save data-fx data-fx-group="col-ed-foot" data-fx-id="ed-save"${!ed.focusGames ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Salvar coleção')}">${t('Salvar coleção')}</button>
          </div>
        </footer>
      </div>
    `;

    refreshEditorPreview();
    renderPickerList();

    editorLayer.querySelectorAll('[data-ed-close]').forEach(b => b.addEventListener('click', closeEditor));
    const nameIn = editorLayer.querySelector('[data-ed-name]');
    const descIn = editorLayer.querySelector('[data-ed-desc]');
    const filtIn = editorLayer.querySelector('[data-ed-filter]');
    if (nameIn) nameIn.addEventListener('input', () => { ed.name = nameIn.value; });
    if (descIn) descIn.addEventListener('input', () => { ed.description = descIn.value; });
    if (filtIn) filtIn.addEventListener('input', () => { ed.filter = filtIn.value; renderPickerList(); });

    editorLayer.querySelectorAll('[data-ed-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-ed-preset');
        const preset = (st.presets || DEFAULT_PRESETS).find(p => p.key === key);
        if (!preset || !ed) return;
        const prevPreset = (st.presets || DEFAULT_PRESETS).find(p => p.key === ed.presetKey);
        const keepCustomName = ed.name && (!prevPreset || ed.name !== prevPreset.name) && !ed.isNew;
        ed.presetKey = preset.key;
        ed.cardBg = preset.cardBg;
        if (!keepCustomName || !ed.name) ed.name = preset.name;
        if (!ed.description || (prevPreset && ed.description === prevPreset.description)) ed.description = preset.description;
        ed.kind = preset.kind;
        for (const gid of suggestByPresetOrName(st.gameList, preset.key, ed.name)) ed.selectedIds.add(gid);
        ed.status = `Modelo ${preset.name} aplicado.`;
        renderEditor();
      });
    });

    editorLayer.querySelectorAll('[data-ed-kind]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!ed) return;
        ed.kind = btn.getAttribute('data-ed-kind') || 'custom';
        renderEditor();
      });
    });

    const fitBtn = editorLayer.querySelector('[data-ed-fit]');
    if (fitBtn) fitBtn.addEventListener('click', () => {
      if (!ed) return;
      ed.coverFit = ed.coverFit === 'contain' ? 'cover' : 'contain';
      renderEditor();
    });

    const pickBtn = editorLayer.querySelector('[data-ed-pick]');
    if (pickBtn) pickBtn.addEventListener('click', async () => {
      const api = forkApi();
      if (!api || !api.collectionsPickCover) return;
      ed.status = t('Abrindo seletor de imagens...');
      const stEl = editorLayer.querySelector('.fkcol-status');
      if (stEl) stEl.textContent = ed.status;
      try {
        const res = await api.collectionsPickCover(ed.id || '');
        if (!res || res.canceled) { ed.status = ''; renderEditor(); return; }
        ed.customUrl = res.coverUrl || '';
        ed.draftCoverFile = res.draftCoverFile || '';
        if (res.collections) st.collections = res.collections;
        ed.status = t('Capa 1:1 carregada.');
        renderEditor();
      } catch (err) {
        ed.status = (err && err.message) || t('Não foi possível carregar a capa.');
        renderEditor();
      }
    });

    const clearBtn = editorLayer.querySelector('[data-ed-clear]');
    if (clearBtn) clearBtn.addEventListener('click', async () => {
      const api = forkApi();
      ed.customUrl = '';
      ed.draftCoverFile = '';
      if (ed.id && api && api.collectionsClearCover) {
        const res = await api.collectionsClearCover(ed.id).catch(() => null);
        if (res && res.collections) st.collections = res.collections;
      }
      ed.status = t('Capa padrão restaurada.');
      renderEditor();
    });

    const sugBtn = editorLayer.querySelector('[data-ed-suggest]');
    if (sugBtn) sugBtn.addEventListener('click', () => {
      if (!ed) return;
      const found = suggestByPresetOrName(st.gameList, ed.presetKey, ed.name);
      found.forEach(gid => ed.selectedIds.add(gid));
      ed.status = found.length ? t({ one: '1 jogo sugerido.', other: '{n} jogos sugeridos.' }, { n: found.length }) : t('Nenhuma sugestão automática para este título.');
      renderEditor();
    });

    const delBtn = editorLayer.querySelector('[data-ed-delete]');
    if (delBtn) delBtn.addEventListener('click', async () => {
      if (!ed || !ed.id) return;
      if (!ed.confirmDelete) {
        ed.confirmDelete = true;
        ed.status = t('Pressione novamente para confirmar a exclusão.');
        renderEditor();
        return;
      }
      const api = forkApi();
      if (api && api.collectionsDelete) {
        const res = await api.collectionsDelete(ed.id);
        if (res && res.collections) st.collections = res.collections;
        if (res && Array.isArray(res.suggestions)) st.suggestions = res.suggestions;
        syncCache();
      } else {
        st.collections = st.collections.filter(c => c.id !== ed.id);
      }
      if (st.activeColId === ed.id) st.activeColId = '';
      closeEditor();
      if (st.onRender) st.onRender();
    });

    const saveBtn = editorLayer.querySelector('[data-ed-save]');
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      if (!ed) return;
      const cleanName = String(ed.name || '').trim();
      if (!cleanName) {
        ed.status = t('Informe o nome da coleção.');
        const stEl = editorLayer.querySelector('.fkcol-status');
        if (stEl) stEl.textContent = ed.status;
        if (nameIn) nameIn.focus();
        return;
      }
      const payload = {
        id: ed.id || '',
        name: cleanName,
        kind: ed.kind,
        presetKey: ed.presetKey,
        description: ed.description,
        cardBg: ed.cardBg,
        coverFit: ed.coverFit,
        gameIds: [...ed.selectedIds],
        draftCoverFile: ed.draftCoverFile || ''
      };
      const api = forkApi();
      if (api && api.collectionsSave) {
        const res = await api.collectionsSave(payload);
        if (res && res.collections) st.collections = res.collections;
        if (res && Array.isArray(res.suggestions)) st.suggestions = res.suggestions;
        syncCache();
        if (st.activeColId && res.collection) st.activeColId = res.collection.id;
        if (res && res.collection) st.showId = res.collection.id; // a vitrine mostra a que acabou de ser salva
      }
      closeEditor();
      if (st.onRender) st.onRender();
    });

    if (st && st.engine) {
      const target = editorLayer.querySelector(ed.focusGames ? '[data-ed-filter]' : '[data-ed-save]');
      if (target) st.engine.focus(target, 'restore');
    }
  }

  function openEditor(colOrNull, focusGames = false) {
    if (!st || !st.host || !st.engine) return;
    ensureLookup();
    const shell = st.host.closest('.fkc') || st.host;
    if (!editorLayer || !editorLayer.isConnected) {
      editorLayer = document.createElement('div');
      editorLayer.className = 'fkcol-layer';
      editorLayer.setAttribute('data-fx-hints', 'ok:' + t('Selecionar') + ';back:' + t('Fechar'));
      editorLayer.hidden = true;
      shell.appendChild(editorLayer);
    }
    const c = colOrNull || null;
    ed = {
      isNew: !c,
      id: c ? c.id : '',
      name: c ? c.name : '',
      kind: c ? c.kind : 'custom',
      presetKey: c ? c.presetKey : '',
      description: c ? c.description : '',
      cardBg: c ? c.cardBg : 'linear-gradient(155deg, #1f2937 0%, #111318 100%)',
      coverFit: c ? c.coverFit : 'cover',
      customUrl: c && c.hasCustomCover ? c.coverUrl : '',
      draftCoverFile: '',
      selectedIds: new Set(c && Array.isArray(c.gameIds) ? c.gameIds : []),
      filter: '',
      status: '',
      confirmDelete: false,
      focusGames: !!focusGames,
      openerEl: st.engine.focused ? st.engine.focused() : null
    };
    editorLayer.hidden = false;
    st.engine.pushLayer(editorLayer, act => {
      if (act === 'back') { closeEditor(); return true; }
      return false;
    }, 'collection-editor');
    renderEditor();
  }

  async function refresh() {
    if (!st || st.loading) return;
    const token = st.token;
    const api = forkApi();
    if (!api || !api.collectionsList) {
      st.presets = DEFAULT_PRESETS;
      if (st.onRender) st.onRender();
      return;
    }
    st.loading = true;
    try {
      const res = await api.collectionsList();
      if (!st || st.token !== token) return;
      st.collections = (res && Array.isArray(res.collections)) ? res.collections : [];
      st.suggestions = (res && Array.isArray(res.suggestions)) ? res.suggestions : [];
      st.presets = (res && Array.isArray(res.presets) && res.presets.length) ? res.presets : DEFAULT_PRESETS;
      syncCache();
      if (st.onRender) st.onRender();
    } catch (err) {
      console.warn('[fork:console-collections] falha ao carregar coleções:', err && err.message);
    } finally {
      if (st && st.token === token) st.loading = false;
    }
  }

  function setup({ host, ctx, engine, platforms, onRender }) {
    if (!st) {
      if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
      st = {
        host, ctx, engine, platforms, onRender,
        gameMap: null, gameList: null,
        collections: cachedList ? cachedList.collections : [],
        suggestions: cachedList ? cachedList.suggestions : [],
        presets: (cachedList && cachedList.presets) || DEFAULT_PRESETS,
        activeColId: '', showId: '', allGrid: false, detailEntries: [], io: null, loading: false, token: {}
      };
      setTimeout(() => { if (st) loadShow(); }, 900); // a vitrine entra pronta quando a aba abrir (dois arquivos pequenos, do disco)
      const api = forkApi();
      if (!cachedList && api && api.collectionsList) {
        const token = st.token;
        refreshTimer = setTimeout(() => {
          refreshTimer = null;
          if (st && st.token === token) refresh();
        }, 500);
      }
    } else {
      st.host = host;
      st.ctx = ctx;
      st.engine = engine;
      if (st.platforms !== platforms) {
        st.platforms = platforms;
        st.gameMap = null;
        st.gameList = null;
      }
      st.onRender = onRender;
    }
    return st;
  }

  function unmount() {
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
    if (isSuggestionsOpen()) closeSuggestionsModal();
    if (isEditorOpen()) closeEditor();
    if (SHOW()) SHOW().destroy();
    if (st && st.io) { st.io.disconnect(); st.io = null; }
    if (st && st.cvg) { st.cvg.destroy(); st.cvg = null; }
    if (st) st.token = null;
    st = null;
  }

  function handleAction(act) {
    if (!st) return false;
    if (act === 'back') {
      if (st.activeColId) { backToOverview(); return true; }
      if (st.allGrid && SHOW() && st.collections.length) { setAllGrid(false); return true; }
      return 'bar';
    }
    if (act === 'y' && !st.activeColId) {
      openEditor(null);
      return true;
    }
    if (act === 'x') {
      if (st.activeColId) {
        const cur = st.collections.find(c => c.id === st.activeColId);
        if (cur) { openEditor(cur); return true; }
      }
      const f = st.engine && st.engine.focused();
      const cid = f && (f.getAttribute('data-col-id') || (isShow() && f.closest('.fkcv') ? st.showId : ''));
      if (cid) {
        const col = st.collections.find(c => c.id === cid);
        if (col) { openEditor(col); return true; }
      }
    }
    if (act === 'ok') {
      const f = st.engine && st.engine.focused();
      if (f) { f.click(); return true; }
    }
    const used = isShow() && SHOW().handle(act);
    if (used) return used;
    const moved = st.engine ? st.engine.handle(act) : false;
    if (st.cvg) st.cvg.sync();
    const now = st.engine && st.engine.focused();
    if ((!moved && act === 'up') || (now && st.host && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = {
    setup,
    unmount,
    refresh,
    openEditor,
    openSuggestionsModal,
    openCollection,
    backToOverview,
    handleAction,
    suggestByPresetOrName,
    resolveCollectionGames,
    DEFAULT_PRESETS,
    isShow,
    showHome: () => { if (st) st.allGrid = false; },
    esquecer: () => { cachedList = null; }, // testes: a próxima abertura começa sem a lista
    isDeep: () => !!(st && st.activeColId),
    count: () => (st && st.collections ? st.collections.length : 0),
    renderHtml: tabsBar => (!st ? '' : (st.activeColId ? renderDetailHtml(tabsBar) : renderOverviewHtml(tabsBar))),
    bind: wrap => {
      if (!st || !wrap) return;
      if (SHOW()) SHOW().destroy();
      if (st.activeColId) bindDetail(wrap);
      else if (isShow()) SHOW().bind(wrap, showOpts());
      else bindOverview(wrap);
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_COLLECTIONS = api;
})(typeof window !== 'undefined' ? window : globalThis);
