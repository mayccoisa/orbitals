'use strict';
// [FORK] Regras puras de conquistas, sem DOM: categoria (platina, ouro, prata, bronze) e resumo da aba.
// Filtro, ordem e página ficam no main (achievements.game, páginas de 40; skill listas-grandes).
// Lar único dessas regras a partir da fatia 2 do PAGINA-JOGO-DESKTOP-PLAN. Hoje só a página do jogo do Desktop carrega
// este arquivo; console-game.js, console-achievements.js e achievements/achievements-ui.js ainda têm cópias de tierOf e
// migram para cá uma de cada vez, cada uma com teste (fork-conventions §2).
(function (root) {
  const TIER_LABEL = { platinum: 'Platina', gold: 'Ouro', silver: 'Prata', bronze: 'Bronze' };

  // Raridade em % quando a fonte informa; senão pelos pontos (RetroAchievements). Igual a classifyRarity do main
  // (main/fork/achievements.js), que conta os totais da aba: uma conquista nunca é "platina", só o jogo completo.
  function tierOf(a) {
    if (!a) return 'bronze';
    const r = a.rarity == null ? null : Number(a.rarity);
    if (r != null && Number.isFinite(r)) return r < 10 ? 'gold' : r < 30 ? 'silver' : 'bronze';
    const pts = Number(a.points) || 0;
    return pts >= 50 ? 'gold' : pts >= 20 ? 'silver' : 'bronze';
  }

  // Resumo para o topo da aba: % concluído e quantas desbloqueadas de cada categoria. Usa data.tiers do main (conta
  // a lista inteira); sem ele, conta só a página que chegou.
  function summary(data) {
    const list = data && Array.isArray(data.achievements) ? data.achievements : [];
    const total = Number(data && data.total) || list.length;
    const earned = Number(data && data.earned) || list.filter(a => a && a.unlocked).length;
    const pct = total ? Math.min(100, Math.floor((earned / total) * 100)) : 0;
    const tiers = { gold: 0, silver: 0, bronze: 0 };
    const src = data && data.tiers;
    if (src && typeof src === 'object') for (const t of Object.keys(tiers)) tiers[t] = Math.max(0, Number(src[t]) || 0);
    else for (const a of list) if (a && a.unlocked) { const t = tierOf(a); if (tiers[t] != null) tiers[t]++; }
    return { total, earned, pct, platinum: total > 0 && earned >= total, tiers };
  }

  const api = { TIER_LABEL, tierOf, summary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_ACHIEVEMENT_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);
