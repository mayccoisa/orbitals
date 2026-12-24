'use strict';
// [FORK] Regras puras da fatia 1 do IMPORTAR-LOJAS-PLAN (jogos das lojas de PC sem instalar), sem DOM:
// mesclar os possuídos e não instalados da Steam nas estantes, filtro "Mostrar não instalados" por biblioteca (D2),
// contagens dos cards (D16) e selo Novo (D17). Não lança nem instala nada: Instalar usa a ação steam://install do main.
// Desktop e Console chamam as mesmas funções (modos-de-interface, regra 1).
(function (root) {
  // Sem FORK_I18N (testes em node) devolve o pt com os {params} trocados.
  const t = (k, p) => {
    const I = typeof window !== 'undefined' && window.FORK_I18N;
    if (I) return I.t(k, p);
    const s = typeof k === 'string' ? k : (p && p.n === 1 ? k.one : k.other);
    return s.replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m));
  };
  const NEW_DAYS = 14;
  const DAY_MS = 86400000;
  const ORDER = ['steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'battlenet'];
  const ACCOUNT_STORES = ['epic', 'gog'];
  const STORE_NAMES = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG Galaxy', xboxpc: 'Xbox / Game Pass' };

  // Ausência do campo = instalado; só a mesclagem abaixo cria jogo com installed:false.
  function isInstalled(g) { return !g || g.installed !== false; }

  // Possuídos e não instalados (notInstalled do steam-downloads) viram jogos da estante da Steam. Devolve lista nova;
  // jogo que já está na estante (instalado) não duplica. Quando aparece instalado no scan seguinte, a entrada some daqui.
  function mergeNotInstalled(platforms, steamNotInstalled) { return mergeStore(platforms, 'steam', steamNotInstalled); }
  // Contas da Epic, GOG e Xbox: { [loja]: tudo o que a conta tem }. Quem já está instalado não duplica.
  function mergeOwned(platforms, owned) { return ACCOUNT_STORES.reduce((out, id) => mergeStore(out, id, owned && owned[id]), platforms); }
  function mergeStore(platforms, store, items) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return platforms;
    const out = platforms.slice();
    let idx = out.findIndex(p => p && p.id === store);
    const base = idx >= 0 ? out[idx] : { id: store, kind: 'steam', name: STORE_NAMES[store], games: [] };
    const have = new Set((base.games || []).map(g => g && g.id));
    const extra = [];
    for (const n of list) {
      const id = n && (n.gameId || ('steam-' + n.appid));
      if (!id || have.has(id)) continue;
      have.add(id);
      extra.push({
        kind: 'steam', source: store === 'xboxpc' ? 'xbox' : store, id, ...(store === 'steam' ? { appid: String(n.appid || id.slice(6)) } : {}), title: String(n.title || ''),
        installed: false, minutes: Number(n.playtimeMinutes || n.minutes) || 0, lastPlayed: Number(n.lastPlayed) || 0,
        coverUrl: n.coverUrl || '', art: n.coverUrl ? { front: n.coverUrl } : null
      });
    }
    if (!extra.length) return platforms;
    extra.sort((a, b) => a.title.localeCompare(b.title));
    const merged = Object.assign({}, base, { games: (base.games || []).concat(extra) });
    // loja sem nada instalado ainda não tem estante: entra depois das lojas que vêm antes dela
    if (idx >= 0) out[idx] = merged;
    else { const pos = ORDER.indexOf(store); out.splice(out.reduce((at, p, i) => (p && ORDER.includes(p.id) && ORDER.indexOf(p.id) < pos ? i + 1 : at), 0), 0, merged); }
    return out;
  }

  // Preferência por biblioteca: { [idBiblioteca]: true } só para as ligadas (desligado por padrão).
  function showNotInstalled(prefs, libId) { return !!(prefs && prefs[libId] === true); }
  function setShowNotInstalled(prefs, libId, on) {
    const next = Object.assign({}, prefs || {});
    if (on) next[libId] = true; else delete next[libId];
    return next;
  }
  function visibleGames(games, show) { return show ? games : (games || []).filter(isInstalled); }

  function countLibrary(games) {
    let installed = 0, total = 0;
    for (const g of games || []) { if (!g || g.kind === 'random') continue; total++; if (isInstalled(g)) installed++; }
    return { installed, total, hidden: total - installed };
  }
  function countLabel(c) {
    if (c.hidden > 0) return t('{n} de {total} instalados', { n: c.installed, total: c.total });
    return t({ one: '1 jogo', other: '{n} jogos' }, { n: c.total });
  }
  function hiddenLabel(n) { return n === 1 ? '1 não instalado escondido' : `${n} não instalados escondidos`; }
  function newLabel(n) { return n > 0 ? (n === 1 ? '1 novo' : `${n} novos`) : ''; }

  // Linhas da seção "Jogos não instalados" da Configuração: lojas de PC com conta ligada e a Toda a Biblioteca.
  // Consoles de ROM ficam de fora (decisão do dono, linha sempre apagada).
  function settingsLibraries(platforms, accountStores) {
    const acc = new Set(accountStores || []);
    const rows = (platforms || []).filter(p => p && acc.has(p.id)).map(p => ({ id: p.id, name: STORE_NAMES[p.id] || p.name || p.id }));
    if (!rows.length) return [];
    return [{ id: 'all', name: t('Toda a Biblioteca') }].concat(rows);
  }
  // Lojas com conta ligada: a Steam com SteamID e chave salvos; as outras, com login feito (lojasState).
  function accountStores(steamCfg, contas) {
    const st = (contas && contas.stores) || {};
    return (steamCfg && steamCfg.steamId && (steamCfg.hasApiKey || steamCfg.apiKey) ? ['steam'] : []).concat(ACCOUNT_STORES.filter(id => st[id] && st[id].connected));
  }
  // Linhas prontas da Configuração nos dois modos: mesmo valor do controle de dentro da biblioteca (ctx).
  function settingsRows(ctx, stores) {
    if (!ctx || !ctx.getStorePlatformsFull) return [];
    const plats = ctx.getStorePlatformsFull() || [];
    const own = id => (plats.find(p => p && p.id === id) || {}).games;
    const gamesOf = id => own(id) || (id === 'all' ? [].concat(...plats.map(p => (p && p.games) || [])) : []);
    return settingsLibraries(plats, stores).map(l => ({ id: l.id, name: l.name, on: !!(ctx.getShowNotInstalled && ctx.getShowNotInstalled(l.id)), sub: countLabel(countLibrary(gamesOf(l.id))) }));
  }

  // Selo Novo. Estado por perfil: { first: data da 1a varredura, seen: { id: 1a vez visto }, opened: { id: 1 } }.
  // Na primeira varredura ninguém é novo; depois, novo é quem apareceu depois dela, por 14 dias ou até abrir a página.
  // ids: string ou { id, group }. Cada grupo (instalados de uma biblioteca, possuídos de uma loja) tem a sua linha de
  // base: na primeira vez que o grupo aparece nada dele é novo. Sem isso, os possuídos da Steam (que chegam depois da
  // primeira varredura) e um console recém-adicionado viravam todos "Novo".
  function recordSeen(state, ids, now) {
    const list = (ids || []).map(x => (typeof x === 'string' ? { id: x, group: '' } : x)).filter(x => x && x.id);
    const fresh = !state || !state.first;
    const base = fresh ? now : state.first;
    const bases = fresh ? {} : (state.bases || {});
    let next = fresh ? { first: now, seen: {}, opened: {}, bases: {} } : null;
    const open = () => next || (next = { first: state.first, seen: Object.assign({}, state.seen), opened: state.opened || {}, bases: Object.assign({}, bases) });
    const newGroups = new Set();
    for (const x of list) if (!bases[x.group]) newGroups.add(x.group);
    for (const g of newGroups) open().bases[g] = 1;
    for (const x of list) {
      if ((next || state).seen[x.id]) continue;
      open().seen[x.id] = newGroups.has(x.group) ? base : now;
    }
    return next || state;
  }
  function isNew(state, id, now) {
    if (!state || !state.seen) return false;
    const t = state.seen[id];
    if (!t || t <= state.first) return false;
    if (state.opened && state.opened[id]) return false;
    return now - t < NEW_DAYS * DAY_MS;
  }
  function markOpened(state, id) {
    if (!state || !state.seen || !state.seen[id] || (state.opened && state.opened[id])) return state;
    return { first: state.first, seen: state.seen, opened: Object.assign({}, state.opened, { [id]: 1 }), bases: state.bases || {} };
  }
  function countNew(state, ids, now) { let n = 0; for (const id of ids || []) if (isNew(state, id, now)) n++; return n; }

  // O que a interface de hoje vê: as mesmas plataformas sem os não instalados. Plataforma sem nenhum instalado sai
  // (antes da mesclagem ela nem existia). Sem não instalados devolve a própria lista, para não quebrar o memo.
  function installedView(platforms) {
    let touched = false;
    const out = [];
    for (const p of platforms || []) {
      const games = (p && p.games) || [];
      if (!games.some(g => !isInstalled(g))) { out.push(p); continue; }
      touched = true;
      const kept = games.filter(isInstalled);
      if (kept.length) out.push(Object.assign({}, p, { games: kept }));
    }
    return touched ? out : platforms;
  }

  // Loja do jogo, pela origem dele: a estante pode ser "Toda a Biblioteca", e todo jogo de loja tem kind 'steam'.
  function storeName(g, shelf) {
    const src = g && (g.source === 'xbox' ? 'xboxpc' : g.source || (/^steam-/.test(String(g.id)) ? 'steam' : ''));
    return STORE_NAMES[src] || (shelf && (shelf.name || shelf.title)) || t('loja');
  }

  // Linha "Lojas" da ficha do jogo (D9), nos dois modos: só quando ele existe em mais de uma. null = não há o que mostrar.
  function storesFact(ctx, game) {
    const list = ctx && ctx.getGameStores ? ctx.getGameStores(game) : null;
    if (!list) return null;
    return [t('Lojas'), list.map(x => (x.installed ? t('{loja} (instalado)', { loja: x.name }) : x.name)).join(', ')];
  }

  // Nunca lança jogo não instalado: pede a instalação à loja dele. O endereço é montado no processo principal.
  function installGame(fork, game) {
    if (game && ACCOUNT_STORES.includes(game.source === 'xbox' ? 'xboxpc' : game.source)) return fork && fork.lojasInstall ? fork.lojasInstall(String(game.id)) : Promise.resolve({ ok: false });
    const appid = game && (game.appid || String(game.id || '').replace(/^steam-/, ''));
    if (!fork || !fork.steamDownloadsAction || !/^\d{1,10}$/.test(String(appid || ''))) return Promise.resolve({ ok: false });
    return fork.steamDownloadsAction({ action: 'install', appid: String(appid) });
  }

  // Estado por conta (profiles.js): preferência "Mostrar não instalados" e selo Novo. Lê a conta ativa uma vez,
  // acompanha a troca de conta e grava só quando algo mudou. onChange: a lista precisa ser montada de novo.
  function createStore(fork, onChange, now) {
    const clock = now || Date.now;
    let ready = false, active = null, prefs = {}, seen = null, mexeu = false;
    function take(list) {
      const acc = list && (list.accounts || []).find(a => a.id === list.active);
      // ligada pelo main
      if (!acc || acc.id === active && (mexeu || !acc.showNotInstalled)) return false;
      mexeu = !!acc.showNotInstalled;
      active = acc.id; prefs = acc.showNotInstalled || {}; seen = acc.newSeen || null; ready = true;
      return true;
    }
    const save = patch => (fork && fork.profilesUpdate && active ? fork.profilesUpdate(Object.assign({ id: active }, patch)).catch(() => {}) : null);
    if (fork && fork.profilesList) fork.profilesList().then(l => { if (take(l)) onChange(); }).catch(() => {});
    if (fork && fork.onProfilesChanged) fork.onProfilesChanged(l => { if (take(l)) onChange(); });
    return {
      getShow: libId => showNotInstalled(prefs, libId),
      setShow(libId, on) {
        const next = setShowNotInstalled(prefs, libId, on);
        if (showNotInstalled(next, libId) === showNotInstalled(prefs, libId)) return null;
        prefs = next; mexeu = true; onChange();
        return save({ showNotInstalled: prefs });
      },
      // a cada varredura de estantes; antes de ler a conta não grava nada (senão todos virariam "primeira varredura")
      scan(platforms) {
        if (!ready) return;
        const all = (platforms || []).find(p => p && p.isVirtualAll);
        const ids = all ? all.games.map(g => ({ id: g.id, group: (isInstalled(g) ? 'i:' : 'o:') + (g._platId || '') })) : [];
        const next = recordSeen(seen, ids, clock());
        if (next !== seen) { seen = next; save({ newSeen: seen }); }
      },
      isNew: g => !!g && isNew(seen, g.id, clock()),
      markOpened(g) {
        const next = g ? markOpened(seen, g.id) : seen;
        if (next === seen) return null;
        seen = next;
        return save({ newSeen: seen });
      }
    };
  }

  const api = {
    NEW_DAYS, isInstalled, mergeNotInstalled, mergeOwned, STORE_NAMES, showNotInstalled, setShowNotInstalled, visibleGames,
    countLibrary, countLabel, hiddenLabel, newLabel, settingsLibraries, accountStores, settingsRows, recordSeen, isNew, markOpened, countNew,
    installedView, storeName, storesFact, installGame, createStore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_LOJAS_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);
