'use strict';
// [FORK] capa provisória (canvas, cara) só quando o card aparece: watch(); realArtOf/fallbackHtml/norm.
window.FORK_LAZY_COVERS = (() => {
  const esc = window.FORK_ESC;
  let iconMap = Object.create(null);

  function loadLocalIcons() {
    const f = window.boxshelf && window.boxshelf.fork;
    if (!f || typeof f.localIconsGet !== 'function') return;
    f.localIconsGet().then(map => {
      if (map && typeof map === 'object') iconMap = map;
    }).catch(() => {});
  }
  if (typeof window !== 'undefined') {
    const f = window.boxshelf && window.boxshelf.fork;
    if (f && typeof f.onLocalIconsUpdated === 'function') f.onLocalIconsUpdated(() => loadLocalIcons());
    setTimeout(loadLocalIcons, 120);
  }

  function iconOf(gameOrId) {
    const id = (gameOrId && typeof gameOrId === 'object') ? gameOrId.id : gameOrId;
    return (id && iconMap[String(id)]) || null;
  }

  function realArtOf(g) {
    if (!g) return '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // .exe não é capa
  }

  function fallbackHtml(title, game) {
    const ic = game ? iconOf(game) : null;
    if (ic && ic.url) {
      return `<div class="fk-cover-icon-card" style="--fk-icon-accent:${esc(ic.accent || '#1d3344')}"><img class="fk-cover-icon-img" src="${esc(ic.url)}" alt="" loading="lazy" decoding="async" onerror="this.remove()"><span class="fk-cover-icon-title">${esc(title)}</span></div>`;
    }
    return `<div class="fk-game-cover-fallback" data-gen="1">${esc(title)}</div>`;
  }

  function watch(container, gameFor, getCoverUrl) {
    let queue = [];
    let timer = null;
    let observer = null;
    const stop = () => {
      if (observer) { observer.disconnect(); observer = null; }
      queue = [];
      clearTimeout(timer); timer = null;
    };
    if (!container || typeof gameFor !== 'function' || typeof getCoverUrl !== 'function' || typeof IntersectionObserver !== 'function') {
      return { stop };
    }
    const pump = () => {
      timer = null;
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < 8) {
        const el = queue.shift();
        if (!el.isConnected || !container.contains(el)) continue;
        let url = '';
        try { url = getCoverUrl(gameFor(el)) || ''; } catch (e) { console.warn('[fork:lazy-covers] cover failed:', e && e.message); }
        if (!url) continue;
        const img = document.createElement('img');
        img.alt = ''; img.decoding = 'async'; img.src = url;
        el.replaceWith(img);
      }
      if (queue.length) timer = setTimeout(pump, 16);
    };
    observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        observer.unobserve(e.target);
        queue.push(e.target);
      }
      if (queue.length && !timer) timer = setTimeout(pump, 0);
    }, { rootMargin: '400px' });
    container.querySelectorAll('.fk-game-cover-fallback[data-gen]').forEach(el => observer.observe(el));
    return { stop };
  }

  const normCache = new Map();
  function norm(s) {
    const k = String(s == null ? '' : s);
    let v = normCache.get(k);
    if (v === undefined) {
      v = k.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      if (normCache.size > 20000) normCache.clear();
      normCache.set(k, v);
    }
    return v;
  }

  return { realArtOf, fallbackHtml, iconOf, refreshLocalIcons: loadLocalIcons, watch, norm };
})();
