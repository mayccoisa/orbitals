'use strict';
// [FORK] IMPORTAR-LOJAS-PLAN D9: o mesmo jogo em duas lojas é um card só. Regra pura, sem DOM: casar os títulos, juntar
// as cópias de lojas DIFERENTES e escolher a principal (a instalada jogada por último; sem instalada, a primeira loja).
// Só lojas de PC entram: ROM, recompilação e jogo local do mesmo nome são outra coisa e continuam com o card deles.
(function (root) {
  const STORES = ['steam', 'epic', 'gog', 'xboxpc', 'ubisoft', 'ea', 'battlenet'];
  // O que uma loja escreve a mais no nome do MESMO produto. Edição de verdade (Ultimate, GOTY, Remastered) não sai: é outro jogo.
  const NOISE = [/\s*[([](?:windows(?: 1[01])?|win ?1[01]|pc)[)\]]\s*$/i, /\s*[-:–]?\s+(?:for )?windows(?: 1[01])?(?: edition)?\s*$/i, /\s*[-:–]?\s+standard edition\s*$/i];

  // Igual ao titleKey de main/fork/util/game-identity.js (a tela não carrega módulo do main); o teste compara os dois.
  function titleKey(value) {
    return String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  }
  // Título só com letras de outro alfabeto dá chave vazia: esse jogo nunca é juntado.
  function storeKey(title) {
    let s = String(title == null ? '' : title);
    for (const rx of NOISE) { const cut = s.replace(rx, ''); if (titleKey(cut)) s = cut; }
    return titleKey(s);
  }
  const installed = g => !g || g.installed !== false;

  // platforms: as prateleiras já separadas por loja. Devolve Map(id do jogo -> grupo), só com quem tem cópia em outra loja.
  // grupo: [{ id, platId, name, game, shelf, installed }], a principal primeiro.
  // lastMs(id): última vez jogado, para o card mostrar a cópia que a pessoa usa.
  function groupStores(platforms, lastMs) {
    const last = id => (lastMs && Number(lastMs(id))) || 0;
    const byKey = new Map(), out = new Map();
    const plats = (platforms || []).filter(p => p && STORES.includes(p.id)).sort((a, b) => STORES.indexOf(a.id) - STORES.indexOf(b.id));
    for (const p of plats) {
      for (const g of p.games || []) {
        const key = g && g.id && g.kind !== 'random' ? storeKey(g.title) : '';
        if (!key) continue;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push({ id: g.id, platId: p.id, name: p.name || p.id, game: g, shelf: p._realShelf || p, installed: installed(g) });
      }
    }
    for (const list of byKey.values()) {
      if (list.length < 2) continue;
      // Dois jogos de mesmo nome na MESMA loja são produtos diferentes: não dá para saber qual casa com a outra loja
      if (new Set(list.map(x => x.platId)).size !== list.length) continue;
      const group = list.filter(x => x.installed).sort((a, b) => last(b.id) - last(a.id)).concat(list.filter(x => !x.installed));
      for (const x of group) out.set(x.id, group);
    }
    return out;
  }
  // De cada jogo repetido fica a melhor cópia ENTRE AS QUE ESTÃO NA LISTA: filtrada só pela Epic, sobra a da Epic.
  // gameOf: de onde vem o jogo em cada item. Sem repetido devolve a própria lista.
  function oneCard(list, groups, gameOf) {
    if (!groups || !groups.size || !Array.isArray(list)) return list;
    const idOf = x => { const g = gameOf ? gameOf(x) : x; return g ? g.id : ''; };
    const best = new Map();
    for (const x of list) {
      const id = idOf(x), group = groups.get(id);
      if (!group) continue;
      const rank = group.findIndex(c => c.id === id);
      if (!best.has(group) || rank < best.get(group)) best.set(group, rank);
    }
    if (!best.size) return list;
    return list.filter(x => { const id = idOf(x), group = groups.get(id); return !group || group[best.get(group)].id === id; });
  }
  // O que Jogar faz: { go } abre direto; { ask } pergunta entre as lojas. Instalada vence a que não está no disco.
  function choose(groups, game) {
    const group = game && groups && groups.get(game.id);
    if (!group) return { go: null };
    const on = group.filter(x => x.installed);
    if (on.length === 1) return { go: on[0] };
    return { ask: on.length ? on : group, install: !on.length };
  }

  const api = { STORES, titleKey, storeKey, groupStores, oneCard, choose };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_MESMO_JOGO = api;
})(typeof window !== 'undefined' ? window : globalThis);
