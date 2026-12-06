'use strict';
// [FORK] Regras puras da fatia 1 do IMPORTAR-LOJAS-PLAN (jogos das lojas de PC sem instalar), sem DOM:
// mesclar os possuídos e não instalados da Steam nas estantes, filtro "Mostrar não instalados" por biblioteca (D2),
// contagens dos cards (D16) e selo Novo (D17). Não lança nem instala nada: Instalar usa a ação steam://install do main.
// Desktop e Console chamam as mesmas funções (modos-de-interface, regra 1).
(function (root) {
  const NEW_DAYS = 14;
  const DAY_MS = 86400000;

  // Ausência do campo = instalado; só a mesclagem abaixo cria jogo com installed:false.
  function isInstalled(g) { return !g || g.installed !== false; }

  // Possuídos e não instalados (notInstalled do steam-downloads) viram jogos da estante da Steam. Devolve lista nova;
  // jogo que já está na estante (instalado) não duplica. Quando aparece instalado no scan seguinte, a entrada some daqui.
  function mergeNotInstalled(platforms, steamNotInstalled) {
    const list = Array.isArray(steamNotInstalled) ? steamNotInstalled : [];
    if (!list.length) return platforms;
    const out = platforms.slice();
    let idx = out.findIndex(p => p && p.id === 'steam');
    const base = idx >= 0 ? out[idx] : { id: 'steam', kind: 'steam', name: 'Steam', games: [] };
    const have = new Set((base.games || []).map(g => g && g.id));
    const extra = [];
    for (const n of list) {
      const id = n && (n.gameId || ('steam-' + n.appid));
      if (!id || have.has(id)) continue;
      have.add(id);
      extra.push({
        kind: 'steam', source: 'steam', id, appid: String(n.appid || id.slice(6)), title: String(n.title || ''),
        installed: false, minutes: Number(n.playtimeMinutes) || 0, lastPlayed: Number(n.lastPlayed) || 0,
        coverUrl: n.coverUrl || '', art: n.coverUrl ? { cover: n.coverUrl } : null
      });
    }
    if (!extra.length) return platforms;
    extra.sort((a, b) => a.title.localeCompare(b.title));
    const merged = Object.assign({}, base, { games: (base.games || []).concat(extra) });
    if (idx >= 0) out[idx] = merged; else out.unshift(merged);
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
    if (c.hidden > 0) return `${c.installed} de ${c.total} instalados`;
    return c.total === 1 ? '1 jogo' : `${c.total} jogos`;
  }
  function hiddenLabel(n) { return n === 1 ? '1 não instalado escondido' : `${n} não instalados escondidos`; }
  function newLabel(n) { return n > 0 ? (n === 1 ? '1 novo' : `${n} novos`) : ''; }

  // Linhas da seção "Jogos não instalados" da Configuração: lojas de PC com conta ligada e a Toda a Biblioteca.
  // Consoles de ROM ficam de fora (decisão do dono, linha sempre apagada).
  const STORE_NAMES = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG Galaxy', xboxpc: 'Xbox / Game Pass' };
  function settingsLibraries(platforms, accountStores) {
    const acc = new Set(accountStores || []);
    const rows = (platforms || []).filter(p => p && acc.has(p.id)).map(p => ({ id: p.id, name: STORE_NAMES[p.id] || p.name || p.id }));
    if (!rows.length) return [];
    return [{ id: 'all', name: 'Toda a Biblioteca' }].concat(rows);
  }

  // Selo Novo. Estado por perfil: { first: data da 1a varredura, seen: { id: 1a vez visto }, opened: { id: 1 } }.
  // Na primeira varredura ninguém é novo; depois, novo é quem apareceu depois dela, por 14 dias ou até abrir a página.
  function recordSeen(state, ids, now) {
    if (!state || !state.first) {
      const seen = {};
      for (const id of ids || []) if (id) seen[id] = now;
      return { first: now, seen, opened: {} };
    }
    let next = null;
    for (const id of ids || []) {
      if (!id || state.seen[id]) continue;
      if (!next) next = { first: state.first, seen: Object.assign({}, state.seen), opened: state.opened || {} };
      next.seen[id] = now;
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
    return { first: state.first, seen: state.seen, opened: Object.assign({}, state.opened, { [id]: 1 }) };
  }
  function countNew(state, ids, now) { let n = 0; for (const id of ids || []) if (isNew(state, id, now)) n++; return n; }

  const api = {
    NEW_DAYS, isInstalled, mergeNotInstalled, showNotInstalled, setShowNotInstalled, visibleGames,
    countLibrary, countLabel, hiddenLabel, newLabel, settingsLibraries, recordSeen, isNew, markOpened, countNew
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_LOJAS_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);
