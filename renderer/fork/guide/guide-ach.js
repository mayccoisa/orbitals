'use strict';
// [FORK] Lógica pura da visão de Conquistas no Modo Guia (docs/GUIA-CONQUISTAS-PLAN.md).
// Compatível com o renderer (window.FORK_GUIDE_ACH) e com testes unitários Node (module.exports).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FORK_GUIDE_ACH = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const TABS = [
    ['all', 'Todas'],
    ['got', 'Conquistadas'],
    ['locked', 'Pendentes']
  ];

  const SORTS = [
    ['order', 'Ordem'],
    ['rarity', 'Raridade'],
    ['points', 'Pontos']
  ];

  const TIER_LABELS = {
    platinum: 'Platina',
    gold: 'Ouro',
    silver: 'Prata',
    bronze: 'Bronze'
  };

  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function tierOf(a) {
    if (!a) return 'bronze';
    const raw = String(a.grade || a.type || a.categoryType || '').toLowerCase();
    if (raw === 'platinum' || raw === 'platina') return 'platinum';
    if (raw === 'gold' || raw === 'ouro') return 'gold';
    if (raw === 'silver' || raw === 'prata') return 'silver';
    if (raw === 'bronze') return 'bronze';
    const r = a.rarity == null ? null : Number(a.rarity);
    if (r != null && Number.isFinite(r)) {
      if (r < 10) return 'gold';
      if (r < 30) return 'silver';
      return 'bronze';
    }
    const pts = Number(a.points) || 0;
    if (pts >= 50) return 'gold';
    if (pts >= 20) return 'silver';
    return 'bronze';
  }

  function tierLabel(tier) {
    return TIER_LABELS[tier] || 'Bronze';
  }

  function tierSvg(tier) {
    if (tier === 'platinum') {
      return '<svg class="ga-trophy is-platinum" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0V3z" fill="#7dd3fc"/><path d="M7 5H3.5v2.2A3.3 3.3 0 0 0 6.8 10.5H7.2M17 5h3.5v2.2a3.3 3.3 0 0 1-3.3 3.3h-.4" fill="none" stroke="#bae6fd" stroke-width="1.7" stroke-linecap="round"/><path d="M12 4.8l1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 10.3l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35z" fill="#0c4a6e" opacity=".78"/><path d="M10.5 14h3v3.5h-3zM8 17.5h8v1.8H8zM6.8 19.8h10.4v1.7H6.8z" fill="#38bdf8"/></svg>';
    }
    if (tier === 'gold') {
      return '<svg class="ga-trophy is-gold" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#f5c451"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#d99b26"/></svg>';
    }
    if (tier === 'silver') {
      return '<svg class="ga-trophy is-silver" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#cbd5e1"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#f8fafc" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#94a3b8"/></svg>';
    }
    return '<svg class="ga-trophy is-bronze" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="#d98c58"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fed7aa" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="#a86234"/></svg>';
  }

  function summarize(achData) {
    const list = (achData && Array.isArray(achData.achievements)) ? achData.achievements : [];
    const total = Number(achData && achData.total) || list.length;
    const tiers = { platinum: 0, gold: 0, silver: 0, bronze: 0 };
    let earned = 0;
    for (const a of list) {
      if (!a || !a.earned) continue;
      earned++;
      const t = tierOf(a);
      if (tiers[t] != null) tiers[t]++;
    }
    if (total > 0 && earned >= total && tiers.platinum === 0) tiers.platinum = 1;
    const percent = total ? Math.round((100 * earned) / total) : 0;
    return { earned, total, percent, tiers };
  }

  function filterAndSort(all, filter, sort) {
    const src = Array.isArray(all) ? all : [];
    let list = filter === 'got'
      ? src.filter(a => a && a.earned)
      : filter === 'locked'
        ? src.filter(a => a && !a.earned)
        : src.slice();

    if (sort === 'rarity') {
      list.sort((a, b) => (a.rarity ?? 101) - (b.rarity ?? 101));
    } else if (sort === 'points') {
      list.sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0));
    } else if (filter === 'all') {
      // Desbloqueadas mais recentes primeiro, depois pendentes na ordem original
      const got = list.filter(a => a.earned).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const locked = list.filter(a => !a.earned);
      list = got.concat(locked);
    } else if (filter === 'got') {
      list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    }
    return list;
  }

  function parseMs(val) {
    if (!val) return 0;
    if (typeof val === 'number' && Number.isFinite(val)) return val > 1e12 ? val : val * 1000;
    const d = new Date(String(val).replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function formatDate(val) {
    const ms = parseMs(val);
    if (!ms) return '';
    try {
      return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return String(val).slice(0, 10);
    }
  }

  function formatRarity(rarity) {
    if (rarity == null || rarity === '') return null;
    const n = Number(rarity);
    if (!Number.isFinite(n)) return null;
    const rounded = Math.round(n * 10) / 10;
    return String(rounded).replace('.', ',') + '%';
  }

  function isRare(rarity) {
    if (rarity == null || rarity === '') return false;
    const n = Number(rarity);
    return Number.isFinite(n) && n < 20;
  }

  function findAchievementCapture(achievement, gameTitle, captures) {
    if (!achievement || !achievement.earned || !Array.isArray(captures) || !captures.length) return null;
    const nGame = norm(gameTitle);
    const nAch = norm(achievement.title || achievement.name);
    const achMs = parseMs(achievement.date || achievement.unlockedAt);
    const images = captures.filter(c => c && c.thumbUrl && (c.type === 'image' || /\.(png|jpe?g|webp|bmp)$/i.test(c.fileName || '')));
    if (!images.length) return null;

    // 1. Nome do arquivo contendo o nome da conquista (para o mesmo jogo, se conhecido)
    if (nAch.length >= 4) {
      const byName = images.find(c => {
        const sameGame = !nGame || !c.gameName || norm(c.gameName).includes(nGame) || nGame.includes(norm(c.gameName));
        return sameGame && norm(c.fileName).includes(nAch);
      });
      if (byName) return byName;
    }

    // 2. Captura feita dentro de +-120s do desbloqueio para o mesmo jogo
    if (achMs > 0) {
      let best = null;
      let bestDiff = 120 * 1000;
      for (const c of images) {
        const at = Number(c.at) || 0;
        if (!at) continue;
        const sameGame = !nGame || !c.gameName || norm(c.gameName).includes(nGame) || nGame.includes(norm(c.gameName));
        if (!sameGame) continue;
        const diff = Math.abs(at - achMs);
        if (diff <= bestDiff) {
          bestDiff = diff;
          best = c;
        }
      }
      if (best) return best;
    }

    return null;
  }

  function buildSearchQuery(gameTitle, achTitle) {
    const parts = [String(gameTitle || '').trim(), String(achTitle || '').trim(), 'achievement guide'].filter(Boolean);
    return parts.join(' ').slice(0, 200);
  }

  return {
    TABS,
    SORTS,
    tierOf,
    tierLabel,
    tierSvg,
    summarize,
    filterAndSort,
    formatDate,
    formatRarity,
    isRare,
    findAchievementCapture,
    buildSearchQuery
  };
});
