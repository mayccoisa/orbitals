'use strict';
// [FORK] Início do tema Console (fatia 2). Montado por theme/console.js na seção Início.
// Regras: D4 (fileira = fixados primeiro, depois os 10 jogados mais recentemente) e D11 (nada aqui
// inicia jogo: A em um jogo abre o perfil dele, que já existe hoje em ctx.openDetails).
// Não lê navigator.getGamepads nem registra keydown: a casca entrega as ações em handleAction(act).
(function (root) {
  // [FORK] idioma: util/i18n.js; sem ele (teste em node) resolve plural e {marcadores} em pt
  const t = (k, p) => { if (root.FORK_I18N) return root.FORK_I18N.t(k, p); if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other; return p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k; };
  const LOC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');
  const ROW_LIMIT = 10;
  const RAIL_LIMIT = 10;
  const DAY = 86400000;

  const log = (k, e) => console.warn('[fork:console-home] ' + k + ':', e && e.message ? e.message : e); // [FORK] HOME-FOCO-NO-JOGO
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

  // ---- regras puras (testadas em tests/fork/theme-console-home.test.js) ----

  // Achata as estantes numa lista de { game, shelf } sem repetir o mesmo jogo.
  function flattenShelves(shelves) {
    const seen = new Set();
    const out = [];
    for (const sh of shelves || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games)) continue;
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || seen.has(g.id)) continue;
        seen.add(g.id);
        out.push({ game: g, shelf: g._realShelf || sh });
      }
    }
    return out;
  }

  const lastPlayedMs = (g, stats) => {
    const st = stats && stats[g.id];
    // the date Steam itself keeps is the house's: it counts only for the first account (Multi conta, D4)
    const acc = root.FORK_ACCOUNT;
    const house = !acc || acc.active === acc.first;
    return (st && Number(st.lastMs)) || (house && g.lastPlayed ? Number(g.lastPlayed) * 1000 : 0) || 0;
  };

  // Fileira do Início: os `limit` jogos jogados mais recentemente (favoritos moram na aba própria da Biblioteca).
  function buildRow(entries, stats, _favorites, limit) {
    const lim = limit == null ? ROW_LIMIT : limit;
    // DESKTOP-LANCAMENTO D6: o jogo em sessão abre a fileira (o histórico só é relido quando ele fecha), para a volta
    // ao Orbitals com o jogo aberto mostrar o cartão "Jogando agora" na Home
    const playing = typeof window !== 'undefined' ? window.FORK_NOW_PLAYING : null;
    const when = g => (playing && String(g.id) === playing ? Infinity : lastPlayedMs(g, stats));
    return (entries || [])
      .filter(e => e && e.game && when(e.game) > 0)
      .sort((a, b) => when(b.game) - when(a.game))
      .slice(0, lim)
      .map(e => ({ ...e, pinned: false }));
  }

  // D11: a única ação de um jogo no Início é abrir o perfil dele.
  function activate(entry, ctx) {
    if (!entry || !entry.game || !ctx || !ctx.openDetails) return false;
    ctx.openDetails(entry.game, entry.shelf);
    return true;
  }

  function weekSeconds(sessions, now) {
    const from = (now || Date.now()) - 7 * DAY;
    let sec = 0;
    for (const s of sessions || []) {
      if (!s) continue;
      const end = Number(s.endedAt) || 0;
      if (end < from) continue;
      const start = Number(s.startedAt) || end;
      sec += start >= from ? (Number(s.durationSec) || 0) : Math.max(0, Math.round((end - from) / 1000));
    }
    return sec;
  }

  function fmtDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s ? t('menos de 1 min') : '0 min';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (!h) return `${m} min`;
    return m ? `${h} h ${m} min` : `${h} h`;
  }

  function fmtWhen(ms, now) {
    if (!ms) return t('Nunca jogado');
    const n = now || Date.now();
    const d0 = new Date(n); d0.setHours(0, 0, 0, 0);
    const diff = Math.floor((d0.getTime() - new Date(ms).setHours(0, 0, 0, 0)) / DAY);
    if (diff <= 0) return t('Hoje');
    if (diff === 1) return t('Ontem');
    if (diff < 30) return t({ one: 'Há 1 dia', other: 'Há {n} dias' }, { n: diff });
    return new Date(ms).toLocaleDateString(LOC(), { day: '2-digit', month: 'short', year: 'numeric' });
  }

  // [FORK] HOME-FOCO-NO-JOGO H7: barras dos últimos 14 dias (segundos por dia, do mais antigo para hoje).
  function lastDays(sessions, now, days) {
    const n = days || 14;
    const out = new Array(n).fill(0);
    const d0 = new Date(now || Date.now()); d0.setHours(0, 0, 0, 0);
    const start = d0.getTime() - (n - 1) * DAY;
    for (const x of sessions || []) {
      const end = Number(x && x.endedAt) || 0;
      if (end < start) continue;
      const i = Math.min(n - 1, Math.floor((end - start) / DAY));
      out[i] += Number(x.durationSec) || 0;
    }
    return out;
  }

  // H7: o save mais recente de um jogo no Cofre de saves (lista de saveVaultList), ou null.
  function latestSave(vault, gameId) {
    const list = vault && Array.isArray(vault.entries) ? vault.entries : [];
    const e = list.find(x => x && String(x.id) === String(gameId));
    if (!e) return null;
    const snaps = Array.isArray(e.snapshots) ? e.snapshots.filter(Boolean) : [];
    const last = snaps.reduce((a, b) => ((Number(b.createdAt) || 0) > (Number(a && a.createdAt) || 0) ? b : a), null);
    return { auto: !!e.autoBackup, atMs: last ? Number(last.createdAt) || 0 : 0, bytes: last ? Number(last.sizeBytes) || 0 : Number(e.liveBytes) || 0, count: snaps.length };
  }

  // H7: earned/total do jogo no resumo de conquistas (achievementsSummaryMap): pelo id da biblioteca, senão pelo título
  function achOf(map, gid, title) {
    if (!map) return null;
    return (map.byId && map.byId[gid]) || (map.byTitle && map.byTitle[normKey(title)]) || null;
  }

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    return (n / 1048576).toFixed(1).replace('.', LOC() === 'pt-BR' ? ',' : '.') + ' MB';
  }

  // ---- montagem ----

  let st = null; // estado da montagem atual

  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const platName = sh => (sh && (sh.name || sh.title || sh.id)) || '';
  const coverOf = (ctx, g) => (ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : '') || '';
  const heroOf = (ctx, g) => (g.art && (g.art.hero || g.art.front)) || (g.info && (g.info.bg || (g.info.shots && g.info.shots[0]))) || coverOf(ctx, g);
  const cssUrl = u => `url("${String(u).replace(/["\\\n]/g, c => '\\' + c)}")`;
  const lowFx = () => {
    const b = root.document && root.document.body;
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !!(reduce || (b && (b.classList.contains('perf-low') || b.classList.contains('reduce-motion'))));
  };

  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const META_ALIAS = { switch: 'sw', switch2: 'sw2', ps1: 'psx', gamecube: 'gc', genesis: 'megadrive', mame: 'arcade', xbox360: 'x360', uplay: 'ubisoft' };
  function platMetaOf(metaAll, s) {
    if (!metaAll || !s || !s.id) return {};
    const id = String(s.id).toLowerCase();
    return metaAll[s.id] || metaAll[id] || (META_ALIAS[id] && metaAll[META_ALIAS[id]]) || {};
  }
  function realArt(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }

  function tileHtml(e, i) {
    const g = e.game;
    const logo = platLogoOf(e.shelf, g);
    const LAZY = root.FORK_LAZY_COVERS;
    const real = LAZY && LAZY.realArtOf ? LAZY.realArtOf(g) : ((g.art && (g.art.front || g.art.hero || g.art.icon)) || '');
    return `<button type="button" class="fkh-tile" data-row="${i}" data-gid="${esc(g.id)}" data-fx data-fx-group="content" data-fx-id="row-${esc(g.id)}"
      data-fx-hints="ok:${t('Abrir jogo')};x:${t('Opções')};y:${t('Buscar')}" aria-label="${esc(g.title)}">
      ${real ? `<img src="${esc(real)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : `<span class="fk-game-cover-fallback" data-gen="1"><span>${esc(g.title)}</span></span>`}
      ${logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : ''}
    </button>`;
  }

  function shellHtml() {
    const tiles = st.row.map(tileHtml).join('');
    const libTile = `<button type="button" class="fkh-tile fkh-tile-lib" data-lib data-fx data-fx-group="content" data-fx-id="row-library"
      data-fx-hints="ok:${t('Abrir a Biblioteca')};y:${t('Buscar')}" aria-label="${t({ one: 'Biblioteca, 1 jogo', other: 'Biblioteca, {n} jogos' }, { n: st.total })}"><span>${t('Biblioteca')}</span><small>${ico('game')}${st.total}</small></button>`;
    // nothing played yet (a new account): say where the history will be, next to the whole library (dono, 30/11/2026)
    const emptyTile = `<div class="fkh-tile fkh-tile-lib" role="note" style="width:calc(var(--s) * 2);cursor:default"><span>${t('Seu histórico aparece aqui')}</span><small>${t('Abra um jogo e ele fica nesta fileira')}</small></div>`;
    return `
      <div class="fkh-scroll${st.hf ? ' fkh-hf' : ''}">
        <section class="fkh-top">
          ${st.hf ? '<div class="fkh-hero" aria-live="polite"></div>' : ''}
          <h2 class="fkh-rail-title">${t('Jogados recentemente')}</h2>
          <div class="fkh-row" role="list" aria-label="${t('Jogos recentes')}">${tiles || emptyTile}${libTile}</div>
        </section>
        <div class="fkh-rails"></div>
      </div>`;
  }

  // Arte de fundo: duas camadas que trocam por opacidade; sem transição em movimento reduzido.
  function setBackdrop(url) {
    const bd = st.backdrop;
    if (!bd || st.bgUrl === url) return;
    st.bgUrl = url;
    const layers = bd.querySelectorAll('.fkh-bg-layer');
    const next = layers[st.bgFlip ? 0 : 1];
    const prev = layers[st.bgFlip ? 1 : 0];
    st.bgFlip = !st.bgFlip;
    next.style.backgroundImage = url ? cssUrl(url) : 'none';
    bd.classList.toggle('fkh-bg-instant', lowFx());
    next.classList.add('on');
    prev.classList.remove('on');
  }

  function showFocus(idx) {
    const e = idx == null ? null : st.row[idx];
    const gid = e ? e.game.id : '';
    if (st.focusId === gid) return;
    st.focusId = gid;
    st.focusIdx = idx;
    setBackdrop(e ? heroOf(st.ctx, e.game) : '');
    if (st.hf) paintHero(e);
  }

  // ---- destaque do jogo em foco (HOME-FOCO-NO-JOGO H7): sem botões e sem glifos (H12) ----
  const stat = (k, v) => `<div class="fkh-hs"><span class="fkh-hs-k">${esc(k)}</span><span class="fkh-hs-v">${esc(v)}</span></div>`;
  function paintHero(e) {
    const box = st.host && st.host.querySelector('.fkh-hero');
    if (!box) return;
    if (!e) { box.innerHTML = ''; return; }
    const g = e.game;
    const s = (st.ctx.getGameStats && st.ctx.getGameStats() || {})[g.id] || {};
    const last = lastPlayedMs(g, st.ctx.getGameStats && st.ctx.getGameStats());
    const sessions = Number(s.sessions) || 0;
    const total = Number(s.totalSec) || 0;
    box.innerHTML = `
      <div class="fkh-h-eyebrow"><span class="fkh-h-plat">${esc(platName(e.shelf))}</span><span>${esc(fmtWhen(last))}</span></div>
      <h1 class="fkh-h-title">${esc(g.title)}</h1>
      <div class="fkh-h-stats">
        ${stat(t('Tempo de jogo'), total ? fmtDuration(total) : '0 min')}
        ${stat(t('Sessões'), String(sessions))}
        ${stat(t('Média por sessão'), sessions ? fmtDuration(total / sessions) : '0 min')}
        ${stat(t('Última sessão'), fmtWhen(last))}
      </div>
      <div class="fkh-h-cards">
        <div class="fkh-h-card" data-h="save"><span class="fkh-h-ico">${ico('save')}</span><div><span class="fkh-h-k">${t('Save')}</span><span class="fkh-h-v">…</span></div></div>
        <div class="fkh-h-card" data-h="ach" hidden><span class="fkh-h-ico">${ico('trophy')}</span><div><span class="fkh-h-k">${t('Conquistas')}</span><span class="fkh-h-v"></span><span class="fkh-h-bar"><i></i></span></div></div>
        <div class="fkh-h-card fkh-h-act" data-h="act"><div><span class="fkh-h-k">${t('Últimos 14 dias')}</span><span class="fkh-h-spark"></span></div></div>
      </div>`;
    box.classList.remove('fkh-h-in'); void box.offsetWidth; if (!lowFx()) box.classList.add('fkh-h-in');
    paintSave(box, g.id);
    // conquistas e atividade: só depois que o foco para no jogo (evita IPC a cada passo do D-pad)
    clearTimeout(st.heroTimer);
    const gid = g.id;
    st.heroTimer = setTimeout(() => loadHeroExtras(gid), 160);
  }

  function paintSave(box, gid) {
    const el = box.querySelector('[data-h="save"] .fkh-h-v');
    if (!el) return;
    if (!st.vault) { el.textContent = st.vaultFailed ? t('Cofre indisponível') : t('Carregando…'); return; }
    const sv = latestSave(st.vault, gid);
    el.textContent = !sv ? t('Fora do Cofre de saves')
      : sv.atMs ? t('Backup {quando} · {tam}', { quando: fmtWhen(sv.atMs).toLowerCase(), tam: fmtBytes(sv.bytes) })
      : t('Sem backup ainda');
  }

  async function loadHeroExtras(gid) {
    const api = forkApi();
    if (!st || !api || st.focusId !== gid) return;
    const token = st.token;
    // conquistas: o resumo de todos os jogos vem uma vez por montagem (só earned/total), não a lista do jogo a cada foco
    if (!st.achMap && api.achievementsSummaryMap) st.achMap = api.achievementsSummaryMap().catch(e => { log('conquistas', e); return null; });
    const game = (st.row.find(r => r.game && r.game.id === gid) || {}).game || {};
    const [ach, act] = await Promise.all([
      Promise.resolve(st.achMap).then(m => achOf(m, gid, game.title)),
      api.activityByGame ? api.activityByGame(gid, 400).catch(e => { log('atividade', e); return null; }) : null
    ]);
    if (!st || st.token !== token || st.focusId !== gid) return;
    const box = st.host.querySelector('.fkh-hero');
    if (!box) return;
    const a = box.querySelector('[data-h="ach"]');
    if (a && ach && ach.total) {
      a.hidden = false;
      a.querySelector('.fkh-h-v').textContent = t('{n} de {total}', { n: ach.earned || 0, total: ach.total });
      a.querySelector('.fkh-h-bar i').style.width = Math.round((ach.earned || 0) / ach.total * 100) + '%';
    }
    const sp = box.querySelector('.fkh-h-spark');
    if (sp && act) {
      if (act.sessions && act.avgSec) {
        const v = box.querySelectorAll('.fkh-hs-v');
        if (v[2]) v[2].textContent = fmtDuration(act.avgSec);
      }
      const days = lastDays(act.recentSessions, Date.now(), 14);
      const max = Math.max(1, ...days);
      sp.innerHTML = days.map(x => `<i class="${x ? '' : 'z'}" style="height:${x ? Math.max(12, Math.round(x / max * 100)) : 8}%"></i>`).join('');
    }
  }

  async function loadVault(token) {
    const api = forkApi();
    if (!api || !api.saveVaultList) { if (st) st.vaultFailed = true; return; }
    try {
      const v = await api.saveVaultList({});
      if (!st || st.token !== token) return;
      st.vault = v;
    } catch (e) { log('cofre', e); if (st) st.vaultFailed = true; }
    const box = st && st.host && st.host.querySelector('.fkh-hero');
    if (box && st.focusId) paintSave(box, st.focusId);
  }

  // ---- trilhos (montam depois do primeiro quadro; trilho sem dados não aparece) ----

  // Notícias: primeiro as dos jogos da biblioteca, depois completa com as mais recentes dos portais,
  // para o trilho nunca sumir só porque nenhum jogo seu saiu na notícia.
  function pickNews(items, owned, titles, limit) {
    const all = (items || []).filter(n => n && n.title).slice().sort((a, b) => (Number(b.dateMs) || 0) - (Number(a.dateMs) || 0));
    const mine = n => (owned && owned.has(n.gameId)) || (n.gameTitle && titles && titles.has(normKey(n.gameTitle)));
    const first = all.filter(mine).map(n => ({ ...n, mine: true }));
    const rest = all.filter(n => !mine(n));
    return [...first, ...rest].slice(0, limit);
  }

  // Loja: resumo da lista de desejos e as promoções, as da lista primeiro e depois as ofertas em destaque.
  function pickStore(store, limit) {
    const s = store || {};
    const wl = Array.isArray(s.wishlist) ? s.wishlist : [];
    const wlDeals = (s.wishlistDeals || []).filter(d => d && d.discountPct > 0);
    const seen = new Set(wlDeals.map(d => String(d.appid)));
    const featured = (s.featuredDeals || []).filter(d => d && d.discountPct > 0 && !seen.has(String(d.appid)));
    const upcomingWl = s.wishlistUpcoming || [];
    const seenUp = new Set(upcomingWl.map(d => String(d.appid)));
    return {
      wish: { linked: !!s.steamId, total: wl.length, onSale: wlDeals.length, error: s.wishlistError || '' },
      deals: [...wlDeals.map(d => ({ ...d, inWishlist: true })), ...featured].slice(0, limit),
      upcoming: [...upcomingWl.map(d => ({ ...d, inWishlist: true })), ...(s.featuredUpcoming || []).filter(d => d && !seenUp.has(String(d.appid)))].slice(0, limit)
    };
  }

  function wishCard(w) {
    if (!w.linked) return { t: t('Lista de desejos'), k: t('Conecte sua conta Steam na Loja para ver os descontos da sua lista') };
    if (!w.total) return { t: t('Lista de desejos'), k: w.error ? t('Não deu para ler sua lista agora') : t('Sua lista de desejos está vazia') };
    return { t: t({ one: '1 jogo na lista de desejos', other: '{n} jogos na lista de desejos' }, { n: w.total }), k: w.onSale ? t({ one: '1 em promoção agora', other: '{n} em promoção agora' }, { n: w.onSale }) : t('Nenhum em promoção agora') };
  }

  function railHtml(id, title, items, cardFn) {
    if (!items || !items.length) return '';
    return `<section class="fkh-rail" data-rail="${id}"><h2 class="fkh-rail-title">${esc(title)}</h2>
      <div class="fkh-rail-items">${items.map((it, i) => cardFn(it, i)).join('')}</div></section>`;
  }
  const railItem = (rail, i, inner, hint, label) => `<button type="button" class="fkh-ri fkh-ri-${rail}" data-ri="${rail}:${i}" data-fx data-fx-group="rail-${rail}" data-fx-id="${rail}-${i}" data-fx-hints="ok:${hint};back:${t('Topo')}" aria-label="${esc(label)}">${inner}</button>`;
  const img = (u, fallbackIco = 'news') => (u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async">` : `<span class="fkh-ri-ph" aria-hidden="true">${ico(fallbackIco)}</span>`);

  async function loadRails(token) {
    const api = forkApi();
    const ctx = st.ctx;
    const out = {};
    const owned = new Set(st.entries.map(e => e.game.id));
    const titles = new Set(st.entries.map(e => normKey(e.game.title)));
    const jobs = [];
    if (api && api.newsGet) jobs.push(api.newsGet({ force: false }).then(r => {
      out.news = pickNews(r && r.items, owned, titles, RAIL_LIMIT);
    }).catch(err => console.warn('[fork:console-home] notícias', err && err.message)));
    if (api && api.capturesGallery) jobs.push(api.capturesGallery({ pageSize: RAIL_LIMIT }).then(r => {
      out.caps = ((r && r.items) || []).filter(c => c && (c.thumbUrl || c.url)).slice(0, RAIL_LIMIT);
    }).catch(err => console.warn('[fork:console-home] capturas', err && err.message)));
    if (api && api.storeGet) jobs.push(api.storeGet({ force: false }).then(r => {
      const p = pickStore(r, RAIL_LIMIT);
      out.wish = [p.wish];
      out.deals = p.deals;
      out.upcoming = p.upcoming;
    }).catch(err => console.warn('[fork:console-home] loja', err && err.message)));
    const pStats = (ctx.getPlatformStats && ctx.getPlatformStats()) || {};
    const gStats = (ctx.getGameStats && ctx.getGameStats()) || {};
    const platSource = ctx.getStorePlatforms ? ctx.getStorePlatforms() : (ctx.getShelves() || []);
    out.plats = (platSource || [])
      .filter(s => s && s.id !== 'home' && s.id !== 'all' && !s.isVirtualAll && Array.isArray(s.games) && s.games.length)
      .slice()
      .sort((a, b) => ((pStats[b.id] && pStats[b.id].totalSec) || 0) - ((pStats[a.id] && pStats[a.id].totalSec) || 0) || b.games.length - a.games.length);
    await Promise.all(jobs);
    if (!st || st.token !== token) return;
    st.rails = out;
    const price = d => esc(d.priceText || ''); // o preço antigo riscado não cabe no cartão; o desconto já conta a história
    const dealItem = (d, i) => railItem('deals', i, `${img(d.image)}<span class="fkh-ri-k">${d.inWishlist ? t('Na sua lista') + ' · ' : ''}<b class="fkh-off">-${Number(d.discountPct) || 0}%</b> ${price(d)}</span><span class="fkh-ri-t">${esc(d.name)}</span>`, t('Abrir a Loja'), t('{name}, {pct}% de desconto', { name: d.name, pct: d.discountPct }));
    // "Em breve na Steam" é o título do trilho: no cartão só entra data de verdade ou a marca da lista de desejos
    const upKicker = d => [d.inWishlist ? t('Na sua lista') : '', d.releaseDateText && !/^em breve/i.test(d.releaseDateText) ? d.releaseDateText : ''].filter(Boolean).join(' · ');
    const wc = out.wish ? wishCard(out.wish[0]) : null;
    const dealsRail = (wc || (out.deals && out.deals.length))
      ? `<section class="fkh-rail" data-rail="deals"><h2 class="fkh-rail-title">${t('Promoções')}</h2><div class="fkh-rail-items">${wc ? `<button type="button" class="fkh-ri fkh-ri-wish" data-ri="wish:0" data-fx data-fx-group="rail-deals" data-fx-id="wish-0" data-fx-hints="ok:${t('Abrir a Loja')};back:${t('Topo')}" aria-label="${esc(wc.t + '. ' + wc.k)}"><span class="fkh-ri-t">${esc(wc.t)}</span><span class="fkh-ri-k">${esc(wc.k)}</span></button>` : ''}${(out.deals || []).map(dealItem).join('')}</div></section>`
      : '';
    const newsKicker = n => {
      const src = esc(n.mine ? (n.gameTitle || t('Seu jogo')) : (n.source || n.gameTitle || ''));
      const dt = n.dateMs ? ` · ${ico('calendar')}${esc(fmtWhen(n.dateMs))}` : '';
      return src + dt;
    };
    const metaAll = (ctx.getPlatformMeta && ctx.getPlatformMeta()) || {};
    const html = [
      railHtml('news', t('Notícias'), out.news, (n, i) => railItem('news', i, `${img(n.image, 'news')}<span class="fkh-ri-k">${newsKicker(n)}</span><span class="fkh-ri-t">${esc(n.title)}</span>`, t('Abrir Notícias'), n.title)),
      dealsRail,
      railHtml('caps', t('Capturas recentes'), out.caps, (c, i) => railItem('caps', i, img(c.thumbUrl || c.url, 'camera'), t('Ver capturas'), c.gameTitle || c.title || t('Captura'))),
      railHtml('plats', t('Suas plataformas'), out.plats, (s, i) => {
        const logo = platLogoOf(s);
        const pm = platMetaOf(metaAll, s);
        const withArt = (s.games || [])
          .filter(g => g && g.kind !== 'random' && realArt(g))
          .slice()
          .sort((a, b) => ((gStats[b.id] && gStats[b.id].totalSec) || 0) - ((gStats[a.id] && gStats[a.id].totalSec) || 0) || ((gStats[b.id] && gStats[b.id].lastMs) || 0) - ((gStats[a.id] && gStats[a.id].lastMs) || 0));
        const thumbs = withArt.slice(0, 3).map(realArt);
        const heroBg = (withArt[0] && heroOf(ctx, withArt[0])) || thumbs[0] || '';
        const bgGrad = pm.cardBg || 'linear-gradient(155deg, #1b2230 0%, #10131a 100%)';
        let visual;
        if (pm.cardArt) {
          visual = `<span class="fkh-plat-hero fkh-plat-hero-art" style="background:${esc(bgGrad)}"><img class="fkh-plat-hero-img${pm.cardFit === 'contain' ? ' fit-contain' : ''}" src="${esc(pm.cardArt)}" alt="" loading="lazy" decoding="async"></span>`;
        } else {
          const stack = thumbs.length ? `<span class="fkh-plat-stack" aria-hidden="true">${thumbs.map((u, ti) => `<img class="fkh-plat-mini fkh-plat-mini-${ti}" src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`).join('')}</span>` : '';
          const logoCls = pm.logoDark && !heroBg && !pm.bgArt ? ' dark-ink' : '';
          const dimImg = (pm.bgArt || heroBg) ? `<img class="fkh-plat-hero-dim" src="${esc(pm.bgArt || heroBg)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : '';
          visual = `<span class="fkh-plat-hero" style="background:${esc(bgGrad)}">${dimImg}<span class="fkh-plat-hero-scrim" aria-hidden="true"></span><span class="fkh-plat-hero-brand">${logo ? `<img class="fkh-plat-hero-logo${logoCls}" src="${esc(logo)}" alt="" loading="lazy">` : ''}</span>${stack}</span>`;
        }
        return railItem('plats', i, `${visual}<span class="fkh-ri-t">${esc((pm && pm.name) || platName(s))}</span><span class="fkh-ri-k">${ico('game')}${s.games.length}${pStats[s.id] && pStats[s.id].totalSec ? ` · ${ico('clock')}${esc(fmtDuration(pStats[s.id].totalSec))}` : ''}</span>`, t('Abrir plataforma'), platName(s));
      }),
      railHtml('upcoming', t('Em breve na Steam'), out.upcoming, (d, i) => railItem('upcoming', i, `${img(d.image, 'store')}${upKicker(d) ? `<span class="fkh-ri-k">${ico('calendar')}${esc(upKicker(d))}</span>` : ''}<span class="fkh-ri-t">${esc(d.name)}</span>`, t('Abrir a Loja'), d.name))
    ].join('');
    const wrap = st.host.querySelector('.fkh-rails');
    if (!wrap) return;
    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-ri]').forEach(b => b.addEventListener('click', () => onRail(b.getAttribute('data-ri'))));
  }

  function onRail(key) {
    const [rail, i] = String(key).split(':');
    const it = st.rails && st.rails[rail] && st.rails[rail][Number(i)];
    if (rail === 'wish') {
      if (st.shell.openStore) st.shell.openStore({ tab: 'wishlist' });
      else st.shell.goSection('store');
      return;
    }
    if (!it) return;
    if (rail === 'news') {
      if (st.shell.openNews) st.shell.openNews(it.id || it.url);
      else st.shell.goSection('news');
    } else if (rail === 'plats') {
      if (st.shell.openLibraryPlatform) st.shell.openLibraryPlatform(it.id);
      else st.shell.goSection('library');
    } else if (rail === 'caps') st.shell.openProfile('captures');
    else if (rail === 'deals' || rail === 'upcoming') {
      if (st.shell.openStore) st.shell.openStore({ tab: rail === 'deals' ? 'deals' : 'upcoming', item: it });
      else st.shell.goSection('store');
    }
  }

  function onScroll() {
    if (!st) return;
    st.shell.setSolid(st.scroller.scrollTop > 8);
  }

  function mount(host, ctx, shell) {
    unmount();
    const cfg = ctx.getConfig && ctx.getConfig();
    const entries = flattenShelves(ctx.getShelves());
    st = {
      host, ctx, shell, entries, token: Symbol('home'), rails: null,
      row: buildRow(entries, ctx.getGameStats() || {}, (cfg && cfg.ui && cfg.ui.favorites) || [], ROW_LIMIT),
      total: entries.length, focusId: null, focusIdx: null, bgUrl: null, bgFlip: false, railTimer: null, covers: null,
      hf: !!(cfg && cfg.ui && cfg.ui.homeFoco), heroTimer: null, vault: null, vaultFailed: false, achMap: null // [FORK] HOME-FOCO-NO-JOGO
    };
    host.innerHTML = shellHtml();
    st.scroller = host.querySelector('.fkh-scroll');
    st.backdrop = shell.backdrop();
    host.querySelectorAll('[data-row]').forEach(b => {
      const i = Number(b.getAttribute('data-row'));
      b.addEventListener('click', () => activate(st.row[i], st.ctx));
      b.addEventListener('focus', () => showFocus(i));
    });
    const lib = host.querySelector('[data-lib]');
    lib.addEventListener('click', () => st.shell.goSection('library'));
    lib.addEventListener('focus', () => showFocus(null));
    st.scroller.addEventListener('scroll', onScroll, { passive: true });
    const LAZY = root.FORK_LAZY_COVERS;
    if (LAZY && ctx.getCoverUrl) st.covers = LAZY.watch(host.querySelector('.fkh-row'), el => { const rowEl = el.closest('[data-row]'); return rowEl ? st.row[Number(rowEl.getAttribute('data-row'))].game : null; }, g => (g ? ctx.getCoverUrl(g) : ''));
    showFocus(st.row.length ? 0 : null);
    // os trilhos esperam o primeiro quadro do Início
    const token = st.token;
    st.railTimer = setTimeout(() => requestAnimationFrame(() => { if (st && st.token === token) { loadRails(token); if (st.hf) loadVault(token); } }), 0);
    if (root.FORK_HUB && root.FORK_HUB.mountOnboardingChecklist) {
      root.FORK_HUB.mountOnboardingChecklist(st.scroller, {
        openSettings: (_sec, cat) => { if (root.FORK_CONSOLE_SETTINGS && root.FORK_CONSOLE_SETTINGS.open) root.FORK_CONSOLE_SETTINGS.open({ category: cat || 'system' }); }
      });
    }
  }

  function unmount() {
    if (!st) return;
    clearTimeout(st.railTimer);
    clearTimeout(st.heroTimer);
    if (st.covers) st.covers.stop();
    if (st.scroller) st.scroller.removeEventListener('scroll', onScroll);
    if (st.shell && st.shell.setSolid) st.shell.setSolid(false);
    setBackdrop('');
    st = null;
  }

  // Ordem vertical exata das faixas da Home (evita que a barra fixa no topo roube o foco de uma faixa rolada).
  function homeGroups() {
    if (!st || !st.host) return ['content'];
    const out = ['content'];
    st.host.querySelectorAll('.fkh-rails .fkh-rail').forEach(sec => {
      const first = sec.querySelector('[data-fx-group]');
      const g = first && first.getAttribute('data-fx-group');
      if (g && !out.includes(g)) out.push(g);
    });
    return out;
  }

  function scrollForGroup(grp) {
    if (!st || !st.scroller) return;
    if (grp === 'content') {
      if (st.scroller.scrollTop) st.scroller.scrollTo({ top: 0, behavior: lowFx() ? 'auto' : 'smooth' });
      return;
    }
    const el = st.host && st.host.querySelector(`[data-fx-group="${CSS.escape(grp)}"]`);
    const sec = el && el.closest && el.closest('.fkh-rail');
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'center', behavior: lowFx() ? 'auto' : 'smooth' });
  }

  // Ações vindas da casca quando o foco está no conteúdo do Início. Devolve
  // 'bar' quando o foco deve voltar para a barra, true quando tratou, false quando não.
  function handleAction(act, engine) {
    if (!st) return false;
    const f = engine.focused();
    const grp = f ? f.getAttribute('data-fx-group') : '';
    const inRail = /^rail-/.test(grp);
    if (act === 'back') {
      if (inRail) { engine.enterGroup('content'); st.scroller.scrollTo({ top: 0, behavior: lowFx() ? 'auto' : 'smooth' }); return true; }
      return 'bar';
    }
    if (act === 'x') { if (st.focusIdx != null && grp === 'content') activate(st.row[st.focusIdx], st.ctx); return true; }
    if (act === 'y') { if (st.shell.openSearch) st.shell.openSearch(); return true; }
    if (act === 'ok') { if (f) f.click(); return true; }
    if (act === 'up' || act === 'down') {
      const groups = homeGroups();
      const idx = groups.indexOf(grp);
      if (act === 'up') {
        if (idx <= 0) return 'bar';
        const prev = groups[idx - 1];
        if (engine.enterGroup(prev)) {
          scrollForGroup(prev);
          return true;
        }
        return 'bar';
      }
      if (idx >= 0 && idx < groups.length - 1) {
        const next = groups[idx + 1];
        if (engine.enterGroup(next)) {
          scrollForGroup(next);
          return true;
        }
      }
      return true;
    }
    const moved = engine.handle(act);
    const now = engine.focused();
    if (now && /^rail-/.test(now.getAttribute('data-fx-group') || '')) {
      const sec = now.closest('.fkh-rail');
      if (sec) sec.scrollIntoView({ block: 'center', behavior: lowFx() ? 'auto' : 'smooth' });
    } else if (now && (now.getAttribute('data-fx-group') === 'content') && st.scroller.scrollTop) {
      st.scroller.scrollTo({ top: 0, behavior: lowFx() ? 'auto' : 'smooth' });
    }
    return moved || true;
  }

  const api = { mount, unmount, handleAction, buildRow, pickNews, pickStore, wishCard, flattenShelves, activate, weekSeconds, fmtDuration, fmtWhen, lastDays, latestSave, fmtBytes, achOf, ROW_LIMIT, isMounted: () => !!st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_HOME = api;
})(typeof window !== 'undefined' ? window : globalThis);
