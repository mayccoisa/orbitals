'use strict';
// [FORK] Conquistas que cativam (docs/CONQUISTAS-NUVEM-PLAN.md, fatia 1): nível de caçador, jogo repetido e o
// preenchimento em segundo plano do que falta (ícone pelo esquema local da Steam, raridade pela API pública).

// Pontos por troféu e tamanho dos níveis no molde do PlayStation.
const TROPHY_POINTS = { bronze: 15, silver: 30, gold: 90, platinum: 300 };
const MAX_LEVEL = 999;
const levelCost = level => (level < 100 ? 60 : level < 200 ? 90 : Math.floor(level / 100) * 450 - 450);

/** Nível a partir da contagem de troféus: { level, points, into, need, percent }. */
function hunterLevel(tiers) {
  let points = 0;
  for (const [tier, value] of Object.entries(TROPHY_POINTS)) points += Math.max(0, Math.floor(Number(tiers && tiers[tier]) || 0)) * value;
  let level = 1;
  let into = points;
  while (level < MAX_LEVEL && into >= levelCost(level)) { into -= levelCost(level); level++; }
  const need = level < MAX_LEVEL ? levelCost(level) : 0;
  return { level, points, into: need ? into : 0, need, percent: need ? Math.floor(into / need * 100) : 100 };
}

// 'Local' é o histórico importado: o número do jogo é o da Steam, e a lista de conquistas é a mesma.
const steamTwinId = g => ((g.provider === 'Steam' || g.provider === 'Local') && /^\d{1,10}$/.test(String(g.providerGameId || '')) ? String(g.providerGameId) : '');
const earnedOf = g => g.achievements.reduce((n, a) => n + (a.unlocked ? 1 : 0), 0);

/** Entre dois registros do mesmo jogo vale o que tem mais conquistas ganhas; no empate, o da Steam. */
function betterGame(g, cur) {
  if (!cur) return true;
  const mine = earnedOf(g), its = earnedOf(cur);
  if (!g.achievements.length !== !cur.achievements.length) return !!g.achievements.length; // sem lista perde de quem tem
  return mine > its || (mine === its && g.provider === 'Steam' && cur.provider !== 'Steam');
}

/** O mesmo jogo na Steam e no histórico conta uma vez. */
function uniqueGames(list) {
  const best = new Map();
  for (const g of list) {
    const id = steamTwinId(g);
    if (!id) continue;
    if (betterGame(g, best.get(id))) best.set(id, g);
  }
  return list.filter(g => { const id = steamTwinId(g); return !id || best.get(id) === g; });
}

const RARITY_RETRY_MS = 30 * 24 * 3600 * 1000;

/**
 * Completa o catálogo aos poucos. Nunca roda durante um jogo, para na terceira falha seguida de rede e grava em lotes,
 * porque o arquivo é um só e tem alguns megabytes.
 */
function createEnricher({ getGames, readIcons, fetchRarity, isBusy = () => false, save, log = () => {}, gapMs = 1200, now = Date.now, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  let running = null;
  let stopped = false;

  async function fillIcons() {
    const missing = getGames().filter(g => steamTwinId(g) && g.achievements.some(a => !a.icon));
    if (!missing.length) return 0;
    const byApp = await readIcons([...new Set(missing.map(steamTwinId))]);
    let filled = 0;
    for (const g of missing) {
      const icons = byApp && byApp[steamTwinId(g)];
      if (!icons) continue;
      for (const a of g.achievements) if (!a.icon && icons[a.id.toLowerCase()]) { a.icon = icons[a.id.toLowerCase()]; filled++; }
    }
    if (filled) await save();
    return filled;
  }

  // o registro irmão já sabe a raridade: não precisa de rede
  function copyFromTwin() {
    const known = new Map();
    for (const g of getGames()) {
      const id = steamTwinId(g);
      if (id) for (const a of g.achievements) if (a.rarity != null) known.set(`${id}:${a.id.toLowerCase()}`, a.rarity);
    }
    let filled = 0;
    for (const g of getGames()) {
      const id = steamTwinId(g);
      if (id) for (const a of g.achievements) if (a.rarity == null && known.has(`${id}:${a.id.toLowerCase()}`)) { a.rarity = known.get(`${id}:${a.id.toLowerCase()}`); filled++; }
    }
    return filled;
  }

  async function fillRarity() {
    let filled = copyFromTwin();
    let dirty = filled > 0;
    let failures = 0;
    let done = 0;
    const pending = getGames().filter(g => steamTwinId(g) && g.achievements.some(a => a.rarity == null) && !(g.rarityAt && now() - g.rarityAt < RARITY_RETRY_MS));
    // primeiro os jogos com conquista ganha: são eles que mudam os troféus
    pending.sort((a, b) => earnedOf(b) - earnedOf(a));
    for (const { key } of pending) {
      if (stopped || isBusy()) break;
      const first = getGames().find(g => g.key === key);
      if (!first) continue;
      let rarity = null;
      try { rarity = await fetchRarity(steamTwinId(first)); failures = 0; }
      catch (error) {
        log('[fork:achievement-extras] Rarity:', error.message);
        if (++failures >= 3) break;
      }
      // o registro pode ter sido trocado enquanto a rede respondia
      const g = getGames().find(x => x.key === key);
      if (g && !failures) {
        g.rarityAt = now(); dirty = true;
        if (rarity) for (const a of g.achievements) { const p = rarity.get(a.id.toLowerCase()); if (p != null && a.rarity == null) { a.rarity = p; filled++; } }
      }
      if (++done % 80 === 0 && dirty) { await save(); dirty = false; }
      await wait(gapMs);
    }
    if (dirty) await save();
    return filled;
  }

  function run() {
    if (running) return running;
    stopped = false;
    running = (async () => {
      if (isBusy()) return { icons: 0, rarity: 0 };
      let icons = 0;
      try { icons = await fillIcons(); } catch (error) { log('[fork:achievement-extras] Icons:', error.message); }
      const rarity = await fillRarity();
      if (icons || rarity) log('[fork:achievement-extras] filled', icons, 'icons and', rarity, 'rarities');
      return { icons, rarity };
    })().finally(() => { running = null; });
    return running;
  }
  return { run, stop: () => { stopped = true; } };
}

module.exports = { hunterLevel, uniqueGames, betterGame, createEnricher, steamTwinId, TROPHY_POINTS };
