'use strict';
// [FORK] Native Hub Game Profile — Layout Proposta 3 (Híbrida Console Deck)
// Keeps the user 100% inside the custom Hub visualization (Platform Hub & Recomp Hub) with a
// panoramic Console Deck Hero, 4 live interactive bottom widgets (Memory Card, Manual & Encartes,
// Conquistas & Sessões, Capturas & Ficha), bespoke Orbitals Game vector icons, and full gamepad navigation.

window.FORK_GAME_DETAILS = (() => {
  const esc = window.FORK_ESC;
  const appApi = () => window.boxshelf || {};
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

  const STATUS_LIST = [
    { id: '', label: 'Não iniciado', cls: 'none' },
    { id: 'playing', label: 'Jogando', cls: 'playing' },
    { id: 'finished', label: 'Zerado', cls: 'finished' },
    { id: 'abandoned', label: 'Pausado', cls: 'abandoned' }
  ];

  const PC_STORE_NAMES = {
    steam: 'Steam · PC',
    epic: 'Epic Games · PC',
    gog: 'GOG Galaxy · PC',
    ubisoft: 'Ubisoft Connect · PC',
    ea: 'EA App · PC',
    xbox: 'Xbox · PC',
    battlenet: 'Battle.net · PC',
    local: 'Jogos Locais · PC',
    quiver: 'Quiver / Recomp',
    recomp: 'RecompLauncher · Recompilação',
    custom: 'Jogo Personalizado'
  };

  const KNOWN_LOGOS = new Set([
    'pc', 'steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'battlenet',
    'ps5', 'ps4', 'ps3', 'ps2', 'psx', 'psp', 'sw', 'sw2',
    'x360', 'xbox', 'gc', 'wii', 'wiiu', 'n3ds', 'n64', 'gba',
    'gb', 'gbc', 'nds', 'snes', 'nes', 'mastersystem', 'megadrive',
    'dreamcast', 'saturn', 'arcade', 'media'
  ]);

  // Bespoke Orbitals Game vector icon system (24x24, crisp 2px rounded strokes — zero generic emojis)
  const SVG = {
    back: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    play: '<svg class="fgd-ico fill" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 5.4c0-1.1 1.2-1.8 2.1-1.2l10.2 6.6c.9.6.9 1.8 0 2.4L9.6 19.8c-.9.6-2.1-.1-2.1-1.2V5.4z"/></svg>',
    starOff: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.7 12 17.6 6.2 20.7 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"/></svg>',
    starOn: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.7 12 17.6 6.2 20.7 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"/></svg>',
    more: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="8" x2="20" y2="8"/><line x1="4" y1="16" x2="20" y2="16"/><circle cx="9" cy="8" r="2.2" fill="#0b1120"/><circle cx="15" cy="16" r="2.2" fill="#0b1120"/></svg>',
    clock: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    status: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/></svg>',
    drive: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><line x1="3" y1="13" x2="21" y2="13"/><circle cx="7" cy="15.5" r="1" fill="currentColor"/></svg>',
    memcard: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4.5A1.5 1.5 0 0 1 6.5 3z"/><path d="M9 3v5h6V3"/><path d="M8.5 13.5h7M8.5 17h4.5"/></svg>',
    manual: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c-2.2-1.5-5.2-2-8.5-1.4v14c3.3-.6 6.3-.1 8.5 1.4 2.2-1.5 5.2-2 8.5-1.4v-14C17.2 4 14.2 4.5 12 6z"/><path d="M12 6v14"/></svg>',
    trophy: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>',
    camera: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    flip: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2.8l4 4-4 4"/><path d="M3 11.8v-1a4 4 0 0 1 4-4h14"/><path d="M7 21.2l-4-4 4-4"/><path d="M21 12.2v1a4 4 0 0 1-4 4H3"/></svg>',
    trailer: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><polygon points="10 9 15.5 12 10 15" fill="currentColor" stroke="none"/></svg>',
    volOn: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
    volMute: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>',
    lock: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    edit: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    image: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 15l-5-5L5 20"/></svg>',
    studio: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>',
    folder: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    gamepad: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M7 12h4M9 10v4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/></svg>',
    grid: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    mods: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4.5a3 3 0 0 0-3.7 3.7l-6.3 6.3a1.8 1.8 0 0 0 2.5 2.5l6.3-6.3a3 3 0 0 0 3.7-3.7l-1.9 1.9-2.5-.4-.4-2.5z"/><path d="M16 14l4 4"/></svg>',
    chevR: '<svg class="fgd-ico sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
    check: '<svg class="fgd-ico sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
  };

  let activeBackdrop = null;

  function normKey(str) {
    return String(str || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
  }

  function fmtDuration(sec) {
    if (window.FORK_ACTIVITY && window.FORK_ACTIVITY.fmtDuration) {
      return window.FORK_ACTIVITY.fmtDuration(sec);
    }
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const m = Math.round(s / 60);
    return m < 60 ? `${m} min` : `${(m / 60).toFixed(1)}h`;
  }

  function fmtDateTime(ms) {
    if (!ms) return 'Nunca jogado';
    if (window.FORK_ACTIVITY && window.FORK_ACTIVITY.fmtDateTime) {
      return window.FORK_ACTIVITY.fmtDateTime(ms);
    }
    try {
      return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return '—';
    }
  }

  function fmtRelShort(ms) {
    if (!ms) return 'nunca';
    const diff = Date.now() - ms;
    const days = Math.floor(diff / 86400e3);
    if (days <= 0) return 'hoje';
    if (days === 1) return 'ontem';
    if (days < 7) return `há ${days}d`;
    return fmtDateTime(ms);
  }

  function fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function fmtRelease(rel, yr) {
    if (rel) {
      const d = new Date(rel);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
      }
      return String(rel);
    }
    return yr ? String(yr) : '';
  }

  function resolveShelf(game, shelf, ctx) {
    if (game && game._realShelf) return game._realShelf;
    if (shelf && shelf._realShelf) return shelf._realShelf;
    if (shelf && shelf.id && shelf.id !== 'all') return shelf;
    const shelves = (ctx && ctx.getShelves ? ctx.getShelves() : (bridge() && bridge().getShelves ? bridge().getShelves() : [])) || [];
    return shelves.find(s => s && s.id !== 'home' && s.id !== 'all' && (s.games || []).some(gm => gm && gm.id === (game && game.id)))
      || shelf
      || { id: 'pc', name: 'Biblioteca' };
  }

  function resolvePlatformBadge(game, realShelf) {
    const src = String((game && game.source) || '').toLowerCase();
    if (game && game.kind === 'steam') {
      const logoId = src === 'xbox' ? 'xboxpc' : (src || 'steam');
      const label = PC_STORE_NAMES[src || 'steam'] || realShelf.name || 'PC';
      if (src === 'local') {
        return { label, logoHtml: '<img class="fgd-plat-logo" src="fork/logos/local.svg" alt="">' };
      }
      if (KNOWN_LOGOS.has(logoId)) {
        return { label, logoHtml: `<img class="fgd-plat-logo" src="fork/logos/${esc(logoId)}.png" alt="">` };
      }
      return { label, logoHtml: SVG.gamepad };
    }
    const sid = String((realShelf && realShelf.id) || '').toLowerCase();
    const label = (realShelf && realShelf.name) || sid.toUpperCase() || 'CONSOLE';
    if (KNOWN_LOGOS.has(sid)) {
      return { label, logoHtml: `<img class="fgd-plat-logo" src="fork/logos/${esc(sid)}.png" alt="">` };
    }
    return { label, logoHtml: SVG.gamepad };
  }

  function coverOf(game, ctx) {
    if (!game) return '';
    if (ctx && ctx.getCoverUrl) return ctx.getCoverUrl(game) || '';
    if (bridge() && bridge().getCoverUrl) return bridge().getCoverUrl(game) || '';
    const a = game.art || {};
    const inf = game.info || {};
    return a.front || a.hero || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || a.icon || '';
  }

  function heroBackdropOf(game, coverUrl) {
    if (!game) return coverUrl || '';
    const a = game.art || {};
    const inf = game.info || {};
    return inf.bg || a.hero || (Array.isArray(inf.shots) && inf.shots[0]) || coverUrl || '';
  }

  function getGameStatus(gameId, ctx) {
    const cfg = (ctx && ctx.getConfig ? ctx.getConfig() : (bridge() && bridge().getConfig ? bridge().getConfig() : null)) || {};
    const entry = cfg.games && cfg.games[gameId];
    return (entry && entry.status) || '';
  }

  function isFavorite(gameId, ctx) {
    const cfg = (ctx && ctx.getConfig ? ctx.getConfig() : (bridge() && bridge().getConfig ? bridge().getConfig() : null)) || {};
    const favs = (cfg.ui && Array.isArray(cfg.ui.favorites)) ? cfg.ui.favorites : [];
    return favs.includes(gameId);
  }

  function defaultDescription(game, realShelf) {
    const inf = (game && game.info) || {};
    if (inf.overview) return inf.overview;
    if (!game) return '';
    if (game.kind === 'steam') {
      const src = String(game.source || 'steam').toLowerCase();
      if (src === 'local') return 'Jogo instalado localmente em um dos seus HDs monitorados pelo Orbitals Game. Inicia diretamente da sua própria pasta com rastreamento de sessões, Guia rápido in-game e Memory Card.';
      if (src === 'epic') return 'Inicia através da Epic Games Store mantendo saves, conquistas e recursos online originais.';
      if (src === 'gog') return 'Título da sua biblioteca GOG Galaxy integrado ao Orbitals Game com suporte ao Memory Card e Guia rápido.';
      if (src === 'ubisoft') return 'Inicia pelo Ubisoft Connect mantendo sincronização de nuvem e conquistas.';
      if (src === 'ea') return 'Inicia pelo EA App mantendo sua conta e recursos online.';
      if (src === 'xbox') return 'Título instalado via Microsoft Store / PC Game Pass integrado ao Orbitals Game.';
      return 'Inicia diretamente pela Steam mantendo Steam Cloud, conquistas, Workshop, Guia in-game e Memory Card integrados.';
    }
    if (game.kind === 'app') return `Aplicativo integrado ao Orbitals Game (${game.title}). Feche o aplicativo para retornar automaticamente.`;
    return `Jogo da plataforma ${realShelf && realShelf.name ? realShelf.name : 'Console'} pronto para iniciar pelo Orbitals Game com suporte ao Guia rápido e Memory Card.`;
  }

  function openLightbox(urls, startIdx = 0) {
    if (!window.FORK_MODAL || !Array.isArray(urls) || !urls.length) return;
    let idx = Math.max(0, Math.min(urls.length - 1, startIdx));
    const lb = window.FORK_MODAL.open({
      className: 'fgd-submodal',
      ariaLabel: 'Visualizador de Mídia',
      html: '',
      onAction: act => {
        if (act === 'left') { idx = (idx - 1 + urls.length) % urls.length; drawLb(); return true; }
        if (act === 'right') { idx = (idx + 1) % urls.length; drawLb(); return true; }
        if (act === 'ok') {
          const cur = lb.querySelector('.fk-pad-focus');
          if (cur) cur.click();
          return true;
        }
        return false;
      }
    });
    function drawLb() {
      const u = urls[idx];
      const isVid = /\.(mp4|webm|mkv|mov)(\?|$)/i.test(String(u));
      lb.innerHTML = `
        <div class="fk-modal lb-full" style="display:flex;flex-direction:column;justify-content:space-between">
          <div class="fk-modal-head">
            <h2>Mídia ${idx + 1} de ${urls.length}</h2>
            <div style="display:flex;gap:8px">
              ${urls.length > 1 ? `<button type="button" class="fk-btn small" data-lb="prev">‹ Anterior</button><button type="button" class="fk-btn small" data-lb="next">Próxima ›</button>` : ''}
              <button type="button" class="fk-btn" data-lb="close">Fechar (Esc / B)</button>
            </div>
          </div>
          <div style="flex:1;min-height:0;display:grid;place-items:center;padding:16px;background:#050810;overflow:hidden">
            ${isVid
              ? `<video src="${esc(u)}" controls autoplay style="max-width:100%;max-height:100%;border-radius:10px"></video>`
              : `<img src="${esc(u)}" alt="" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:10px">`}
          </div>
        </div>
      `;
      lb.querySelector('[data-lb="close"]').addEventListener('click', () => window.FORK_MODAL.close(lb));
      const p = lb.querySelector('[data-lb="prev"]');
      if (p) p.addEventListener('click', () => { idx = (idx - 1 + urls.length) % urls.length; drawLb(); });
      const n = lb.querySelector('[data-lb="next"]');
      if (n) n.addEventListener('click', () => { idx = (idx + 1) % urls.length; drawLb(); });
      if (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) window.FORK_HUB.ensureInitialFocus(lb);
    }
    drawLb();
  }

  function openManualReader(title, pages, opts = {}) {
    if (!window.FORK_MODAL || !Array.isArray(pages) || !pages.length) return;
    let idx = Math.max(0, Math.min(pages.length - 1, Math.floor(Number(opts.initialPage) || 0)));
    let spread = pages.length > 2 && (window.innerWidth || 1280) >= 1100;
    let zoomed = false;
    const notifyPage = () => {
      if (typeof opts.onPageChange === 'function') opts.onPageChange(idx, pages.length);
    };

    const mr = window.FORK_MODAL.open({
      className: 'fgd-submodal',
      ariaLabel: `Manual · ${title}`,
      html: '',
      onClose: () => notifyPage(),
      onAction: act => {
        if (act === 'left') { stepPage(-1); return true; }
        if (act === 'right') { stepPage(1); return true; }
        if (act === 'x') { spread = !spread; zoomed = false; drawManual(); return true; }
        if (act === 'y') { zoomed = !zoomed; drawManual(); return true; }
        if (act === 'ok') {
          const cur = mr.querySelector('.fk-pad-focus');
          if (cur) cur.click();
          return true;
        }
        return false;
      }
    });

    function stepPage(dir) {
      const step = (!spread || idx === 0) ? 1 : 2;
      if (dir > 0) {
        const next = idx === 0 ? 1 : idx + step;
        if (next < pages.length) { idx = next; notifyPage(); drawManual(); }
      } else if (idx > 0) {
        idx = Math.max(0, idx - step);
        if (spread && idx > 0 && idx % 2 === 0) idx = Math.max(1, idx - 1);
        notifyPage();
        drawManual();
      }
    }

    function drawManual() {
      const leftUrl = pages[idx];
      const rightUrl = (spread && idx > 0 && idx + 1 < pages.length) ? pages[idx + 1] : '';
      const label = idx === 0
        ? `Capa · ${pages.length} páginas`
        : rightUrl
          ? `Páginas ${idx + 1}–${idx + 2} de ${pages.length}`
          : `Página ${idx + 1} de ${pages.length}`;

      mr.innerHTML = `
        <div class="fk-modal lb-full fgd-manual-modal">
          <div class="fk-modal-head">
            <div>
              <div class="fk-upd-kicker">LEITOR DE MANUAL INTEGRADO</div>
              <h2>${esc(title)} · <span style="color:#5eead4;font-weight:700">${esc(label)}</span></h2>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="fk-btn small" data-mr="prev" ${idx <= 0 ? 'disabled' : ''}>‹ Página anterior</button>
              <button type="button" class="fk-btn small" data-mr="next" ${(rightUrl ? idx + 2 : idx + 1) >= pages.length ? 'disabled' : ''}>Próxima página ›</button>
              <button type="button" class="fk-btn small" data-mr="spread">${spread ? '1 página por vez (X)' : 'Página dupla (X)'}</button>
              <button type="button" class="fk-btn small" data-mr="zoom">${zoomed ? 'Ajustar à tela (Y)' : 'Ampliar leitura (Y)'}</button>
              <button type="button" class="fk-btn" data-mr="close">Fechar (Esc / B)</button>
            </div>
          </div>
          <div class="fgd-manual-stage ${zoomed ? 'zoomed' : ''}">
            <div class="fgd-manual-book ${rightUrl ? 'dual' : 'single'}">
              <img src="${esc(leftUrl)}" alt="Página ${idx + 1}" decoding="async">
              ${rightUrl ? `<img src="${esc(rightUrl)}" alt="Página ${idx + 2}" decoding="async">` : ''}
            </div>
          </div>
        </div>
      `;
      mr.querySelector('[data-mr="close"]').addEventListener('click', () => window.FORK_MODAL.close(mr));
      const bPrev = mr.querySelector('[data-mr="prev"]');
      if (bPrev) bPrev.addEventListener('click', () => stepPage(-1));
      const bNext = mr.querySelector('[data-mr="next"]');
      if (bNext) bNext.addEventListener('click', () => stepPage(1));
      mr.querySelector('[data-mr="spread"]').addEventListener('click', () => { spread = !spread; zoomed = false; drawManual(); });
      mr.querySelector('[data-mr="zoom"]').addEventListener('click', () => { zoomed = !zoomed; drawManual(); });
      if (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) window.FORK_HUB.ensureInitialFocus(mr);
    }

    drawManual();
  }

  function open(game, shelf, extCtx = null) {
    if (!game || !window.FORK_MODAL) return;
    if (activeBackdrop && activeBackdrop.isConnected) {
      window.FORK_MODAL.close(activeBackdrop);
      activeBackdrop = null;
    }

    const ctx = extCtx || null;
    const realShelf = resolveShelf(game, shelf, ctx);
    const api = appApi();
    const fApi = forkApi();

    let st = {
      tab: 'deck', // 'deck' (Proposta 3 Console Deck) | 'media' | 'ach' | 'shots'
      artFace: 'front', // 'front' | 'back' | 'disc'
      moreOpen: false,
      renaming: false,
      renameVal: game.title || '',
      status: getGameStatus(game.id, ctx),
      fav: isFavorite(game.id, ctx),
      actData: null,
      captures: [],
      mcEntry: null,
      ra: null,
      raLoading: false,
      achFilter: 'all',
      previewUrl: '',
      previewMuted: true,
      customManualPages: null,
      manualPage: 0,
      notice: '',
      modsState: null,
      modsFeedback: '',
      modsConfirmId: ''
    };

    const stopVideo = () => {
      if (!activeBackdrop) return;
      const v = activeBackdrop.querySelector('#fgdPreviewVid');
      if (v) {
        try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* video cleanup */ }
      }
    };

    const back = window.FORK_MODAL.open({
      className: 'fgd-backdrop',
      ariaLabel: `Perfil de ${game.title || 'Jogo'}`,
      html: '<div class="fk-modal fgd-modal fgd-deck"></div>',
      onClose: () => {
        stopVideo();
        if (activeBackdrop === back) activeBackdrop = null;
        if (window.FORK_HUB && window.FORK_HUB.onLibraryUpdated) {
          window.FORK_HUB.onLibraryUpdated();
        }
      },
      onAction: act => {
        if (act === 'lb' || act === 'rb') {
          const tabs = ['deck', 'media', 'ach', 'shots', 'mods'];
          const i = Math.max(0, tabs.indexOf(st.tab));
          st.tab = tabs[((i + (act === 'rb' ? 1 : -1)) + tabs.length) % tabs.length];
          stopVideo();
          bridge() && bridge().playSfx && bridge().playSfx('tick');
          draw();
          return true;
        }
        if (act === 'x') {
          toggleFavNow();
          return true;
        }
        if (act === 'y') {
          cycleStatusNow();
          return true;
        }
        if (act === 'back') {
          if (st.renaming) { st.renaming = false; draw(); return true; }
          if (st.moreOpen) { st.moreOpen = false; draw(); return true; }
          if (st.tab !== 'deck') {
            stopVideo();
            st.tab = 'deck';
            bridge() && bridge().playSfx && bridge().playSfx('back');
            draw();
            return true;
          }
          return false; // let FORK_MODAL close Perfil do Jogo cleanly and return to the Hub!
        }
        if (act === 'left' || act === 'right' || act === 'up' || act === 'down') {
          if (window.FORK_HUB && window.FORK_HUB.moveFocusIn) {
            if (window.FORK_HUB.moveFocusIn(back, act)) {
              bridge() && bridge().playSfx && bridge().playSfx('tick');
            }
          }
          return true;
        }
        if (act === 'ok') {
          const cur = back.querySelector('.fk-pad-focus') || (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus && window.FORK_HUB.ensureInitialFocus(back));
          if (cur) {
            if (cur.tagName === 'INPUT' || cur.tagName === 'SELECT' || cur.tagName === 'TEXTAREA') cur.focus();
            else cur.click();
          }
          return true;
        }
        return false;
      }
    });
    activeBackdrop = back;

    function toggleFavNow() {
      if (ctx && ctx.toggleFavorite) ctx.toggleFavorite(game.id);
      else if (bridge() && bridge().toggleFavorite) bridge().toggleFavorite(game.id);
      st.fav = !st.fav;
      bridge() && bridge().playSfx && bridge().playSfx('tick');
      draw();
    }

    async function cycleStatusNow() {
      const idx = Math.max(0, STATUS_LIST.findIndex(s => s.id === st.status));
      const next = STATUS_LIST[(idx + 1) % STATUS_LIST.length];
      st.status = next.id;
      const cfg = (ctx && ctx.getConfig ? ctx.getConfig() : (bridge() && bridge().getConfig ? bridge().getConfig() : null));
      if (cfg) {
        cfg.games = cfg.games || {};
        cfg.games[game.id] = Object.assign({}, cfg.games[game.id], { status: next.id });
      }
      if (api.gameStatus) {
        try { await api.gameStatus(game.id, next.id); } catch (e) { console.warn('[fork:details] gameStatus failed:', e); }
      }
      bridge() && bridge().playSfx && bridge().playSfx('tick');
      draw();
    }

    async function saveRenameNow(newTitle) {
      if (!api.renameGame) return;
      const clean = String(newTitle || '').replace(/\s+/g, ' ').trim();
      const ref = game.kind === 'rom' ? { systemId: realShelf.id, file: game.file } : { id: game.id };
      try {
        await api.renameGame({ ...ref, title: clean });
        game.title = clean || game.fileTitle || game.title;
        st.renaming = false;
        st.notice = clean ? `Nome atualizado para "${game.title}".` : 'Nome restaurado para o original.';
        if (bridge() && bridge().rescanLibrary) bridge().rescanLibrary().catch(() => {});
      } catch (e) {
        console.warn('[fork:details] rename failed:', e);
        st.notice = 'Não foi possível renomear: ' + (e.message || e);
      }
      draw();
    }

    async function pickCustomCoverNow() {
      try {
        if (game.kind === 'steam' && api.pcCoverOwn) {
          const r = await api.pcCoverOwn(game.id);
          if (r && r.front) {
            game.art = Object.assign({}, game.art, { front: r.front, madeFromIcon: false });
            st.notice = 'Nova capa aplicada!';
            if (bridge() && bridge().rescanLibrary) bridge().rescanLibrary().catch(() => {});
            draw();
          }
        } else if (api.chooseArt) {
          const r = await api.chooseArt(game.id);
          if (r && r.ok) {
            if (r.front) game.art = Object.assign({}, game.art, { front: r.front });
            st.notice = 'Nova capa aplicada!';
            if (bridge() && bridge().rescanLibrary) bridge().rescanLibrary().catch(() => {});
            draw();
          }
        }
      } catch (e) {
        console.warn('[fork:details] choose cover failed:', e);
        st.notice = 'Não foi possível alterar a capa: ' + (e.message || e);
        draw();
      }
    }

    function buildShotsAndFichaDrawer(inf, platName, allMediaUrls) {
      const desc = defaultDescription(game, realShelf);
      const facts = [];
      facts.push(['Plataforma', platName]);
      if (inf.release || inf.year) facts.push(['Lançamento', fmtRelease(inf.release, inf.year)]);
      if (inf.dev) facts.push(['Desenvolvedora', inf.dev]);
      if (inf.pub && inf.pub !== inf.dev) facts.push(['Publicadora', inf.pub]);
      if (inf.genres) facts.push(['Gêneros', String(inf.genres).replace(/;/g, ', ')]);
      if (inf.players) facts.push(['Jogadores', `${inf.players}${inf.coop === 'true' ? ' (Co-op)' : ''}`]);
      if (inf.esrb) facts.push(['Classificação', String(inf.esrb).replace(/ - .*$/, '')]);
      if (inf.metacritic) facts.push(['Metacritic', `${inf.metacritic} / 100`]);
      else if (inf.rating) facts.push(['Avaliação', `${Number(inf.rating).toFixed(1)} / 5`]);
      if (game.region) facts.push(['Região', game.region]);
      if (game.sizeBytes) facts.push(['Tamanho', fmtBytes(game.sizeBytes)]);
      if (game.driveTag) facts.push(['Unidade / HD', game.driveTag]);
      if (game.kind === 'rom' && realShelf.emulatorName) facts.push(['Emulador', realShelf.emulatorName]);
      if (game.appid) facts.push(['Steam AppID', String(game.appid)]);

      return `
        <div class="fgd-ov-grid">
          <div class="fgd-ov-left">
            ${st.previewUrl ? `
              <div class="fgd-video-card">
                <video id="fgdPreviewVid" src="${esc(st.previewUrl)}" autoplay loop playsinline ${st.previewMuted ? 'muted' : ''}></video>
                <div class="fgd-video-bar">
                  <span>${SVG.trailer}<span>Prévia em Vídeo</span></span>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="fk-btn small fgd-icon-btn" data-fgd="vidmute">${st.previewMuted ? `${SVG.volMute}<span>Ativar som</span>` : `${SVG.volOn}<span>Silenciar</span>`}</button>
                    ${inf.video ? `<button type="button" class="fk-btn small fgd-icon-btn" data-fgd="trailer">${SVG.trailer}<span>Tela cheia</span></button>` : ''}
                  </div>
                </div>
              </div>
            ` : ''}

            <div class="fgd-card">
              <div class="fgd-sec-head">
                <div class="fgd-sec-title" style="margin:0">${SVG.camera}<span>Capturas & Screenshots (${allMediaUrls.length})</span></div>
                ${inf.video ? `<button type="button" class="fk-btn small primary fgd-icon-btn" data-fgd="trailer">${SVG.trailer}<span>Assistir Trailer Oficial</span></button>` : ''}
              </div>
              ${allMediaUrls.length ? `
                <div class="fgd-media-grid">
                  ${allMediaUrls.map((u, i) => `
                    <button type="button" class="fgd-shot-thumb tall" data-fgd-shot="${i}">
                      <img src="${esc(u)}" alt="" loading="lazy" decoding="async">
                    </button>
                  `).join('')}
                </div>
              ` : `<div class="fgd-empty">Nenhuma captura registrada para este jogo ainda. As fotos salvas durante suas partidas aparecem automaticamente aqui.</div>`}
            </div>

            <div class="fgd-card">
              <div class="fgd-sec-title">Sinopse Completa</div>
              <p class="fgd-desc">${esc(desc)}</p>
            </div>
          </div>

          <div class="fgd-ov-right">
            <div class="fgd-card">
              <div class="fgd-sec-title">Ficha Técnica</div>
              <dl class="fgd-dl">
                ${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}
              </dl>
              ${game.file || game.monitoredParent ? `
                <details class="fgd-file-det">
                  <summary>Caminho / Arquivo no Disco</summary>
                  <code>${esc(game.file || game.monitoredParent || '')}</code>
                </details>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }

    function buildMediaPane() {
      const a = game.art || {};
      const manualPages = (st.customManualPages && st.customManualPages.length)
        ? st.customManualPages
        : (Array.isArray(a.manual) ? a.manual : []);
      const parts = [
        ['Capa Frontal', a.front || coverOf(game, ctx)],
        ['Contracapa', a.back || ''],
        ['Lombada (Spine)', a.spine || ''],
        ['Mídia / Disco', a.disc || ''],
        ['Manual Digital', manualPages[0] || '', manualPages.length ? `${manualPages.length} páginas` : '']
      ];

      return `
        <div class="fgd-media-pane">
          <div class="fgd-card">
            <div class="fgd-sec-head">
              <div class="fgd-sec-title" style="margin:0">${SVG.manual}<span>Manual & Encartes da Sua Cópia</span></div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${manualPages.length ? `<button type="button" class="fk-btn small primary fgd-icon-btn" data-fgd="manual">${SVG.manual}<span>Ler Manual (${manualPages.length} pág.)</span></button>` : ''}
                <button type="button" class="fk-btn small fgd-icon-btn" data-fgd="cover-own">${SVG.image}<span>Escolher Capa…</span></button>
                ${game.kind === 'rom' && api.artStudio && game.file ? `<button type="button" class="fk-btn small fgd-icon-btn" data-fgd="artstudio">${SVG.studio}<span>Art Studio</span></button>` : ''}
              </div>
            </div>
            <div class="fgd-art-parts">
              ${parts.map(([label, url, sub]) => `
                <div class="fgd-art-slot ${url ? 'ok' : 'miss'}">
                  <div class="fgd-art-box">
                    ${url ? `<img src="${esc(url)}" alt="${esc(label)}" loading="lazy" decoding="async">` : `<span>Sem arte</span>`}
                  </div>
                  <b>${esc(label)}</b>
                  <small>${esc(sub || (url ? 'Disponível' : 'Não cadastrado'))}</small>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    function buildAchPane() {
      const ra = st.ra;
      const achList = (ra && Array.isArray(ra.achievements)) ? ra.achievements : [];
      const filteredAch = achList.filter(a => st.achFilter === 'all' || (st.achFilter === 'got' ? a.earned : !a.earned));
      const sessions = (st.actData && Array.isArray(st.actData.recentSessions))
        ? st.actData.recentSessions
        : (st.actData && Array.isArray(st.actData.sessions)
          ? st.actData.sessions
          : (st.actData && Array.isArray(st.actData.history) ? st.actData.history : []));

      return `
        <div class="fgd-ov-grid">
          <div class="fgd-ov-left">
            <div class="fgd-card">
              <div class="fgd-sec-head">
                <div class="fgd-sec-title" style="margin:0">${SVG.trophy}<span>Conquistas ${ra && ra.total ? `(${ra.earned || 0} / ${ra.total})` : ''}</span></div>
                <button type="button" class="fk-btn small" data-fgd-conquistas>Ver todas e filtrar</button>
                ${achList.length ? `
                  <div class="fk-seg-group">
                    ${[['all', 'Todas'], ['got', 'Desbloqueadas'], ['locked', 'Bloqueadas']].map(([k, l]) =>
                      `<button type="button" class="fk-seg-btn ${st.achFilter === k ? 'active' : ''}" data-fgd-achf="${k}">${l}</button>`
                    ).join('')}
                  </div>
                ` : ''}
              </div>

              ${st.raLoading ? `<div class="fgd-empty">Consultando conquistas…</div>` : ''}
              ${!st.raLoading && ra && ra.total ? `
                <div class="fgd-ach-bar-wrap">
                  <div class="fgd-ach-bar"><i style="width:${Math.min(100, Math.round(((ra.earned || 0) / ra.total) * 100))}%"></i></div>
                  <span>${Math.round(((ra.earned || 0) / ra.total) * 100)}% concluído${ra.points ? ` · ${ra.points} pts` : ''}</span>
                </div>
                <div class="fgd-ach-list">
                  ${filteredAch.slice(0, 80).map(a => `
                    <div class="fgd-ach-row ${a.earned ? 'got' : 'locked'}">
                      ${a.badge ? `<img src="${esc(a.badge)}" alt="" loading="lazy">` : `<div class="fgd-ach-trophy">${a.earned ? SVG.trophy : SVG.lock}</div>`}
                      <div class="fgd-ach-txt">
                        <b>${esc(a.title || 'Conquista')}</b>
                        <small>${esc(a.desc || '')}</small>
                      </div>
                      <span class="fgd-ach-pts">${a.points ? `${a.points} pts` : (a.earned ? SVG.check : '')}</span>
                    </div>
                  `).join('')}
                </div>
              ` : (!st.raLoading ? `<div class="fgd-empty">Ainda não há dados de conquistas para este jogo. Abra a lista completa para importar o histórico ou consultar uma fonte conectada.</div>` : '')}
            </div>
          </div>

          <div class="fgd-ov-right">
            <div class="fgd-card">
              <div class="fgd-sec-head">
                <div class="fgd-sec-title" style="margin:0">${SVG.clock}<span>Histórico de Partidas</span></div>
                <button type="button" class="rc-link-btn" data-fgd="activity">Painel completo ›</button>
              </div>
              ${sessions.length ? `
                <div class="fgd-sess-list">
                  ${sessions.slice(0, 15).map((s, idx) => `
                    <button type="button" class="fgd-sess-item" data-fgd-sess="${idx}" title="Ver resumo da sessão">
                      <span>${esc(fmtDateTime(s.startedAt || s.at || s.endedAt))}</span>
                      <b>${esc(fmtDuration(s.durationSec || s.sec || 0))}</b>
                    </button>
                  `).join('')}
                </div>
              ` : `<div class="fgd-empty">Nenhuma partida encerrada ainda no Orbitals Game para este título.</div>`}
            </div>
          </div>
        </div>
      `;
    }

    function buildModsPane() {
      const ms = st.modsState;
      if (!ms) return `<div class="fgd-card"><div class="fgd-empty">Carregando mods…</div></div>`;
      const isOwner = ms.isOwner !== false;
      const mods = Array.isArray(ms.mods) ? ms.mods : [];
      const gameDir = ms.gameDir || '';
      const conflictNote = (m) => {
        const list = Array.isArray(m.conflicts) ? m.conflicts : [];
        if (!list.length) return '';
        const lost = list.filter(c => !c.isWinner);
        if (lost.length) return ` · ${lost.length} sobrescrito(s) por "${lost[0].winnerName || 'outro mod'}"`;
        return ` · Vence ${list.length} conflito(s)`;
      };

      return `
        <div class="fgd-card">
          <div class="fgd-sec-head" style="flex-wrap:wrap;gap:10px">
            <div class="fgd-sec-title" style="margin:0">${SVG.mods}<span>Gerenciador de Mods (${mods.length})</span></div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
              ${isOwner ? `
                <button type="button" class="fk-btn small primary" data-fgd-mod="add-zip">Adicionar .zip/.7z/.rar</button>
                <button type="button" class="fk-btn small" data-fgd-mod="add-dir">Adicionar pasta</button>
                <button type="button" class="fk-btn small" data-fgd-mod="pick-dir">${gameDir ? 'Trocar pasta' : 'Escolher pasta'}</button>
              ` : `<span style="opacity:.75;font-size:12px">Disponível apenas na conta principal</span>`}
            </div>
          </div>
          <div style="font-size:12px;opacity:.78;margin-bottom:10px;word-break:break-all">Pasta do jogo: <code>${esc(gameDir || 'Não detectada automaticamente')}</code></div>
          ${st.modsFeedback ? `<div class="fgd-empty" role="status" style="padding:10px 12px;margin-bottom:10px">${esc(st.modsFeedback)}</div>` : ''}
          ${!mods.length ? `
            <div class="fgd-empty">Nenhum mod adicionado ainda para este jogo. Adicione um pacote (.zip, .7z, .rar) ou uma pasta para ativar e desativar quando quiser.</div>
          ` : `
            <div class="fgd-ach-list">
              ${mods.map((m, idx) => {
                const confirming = st.modsConfirmId === m.id;
                return `
                  <div class="fgd-ach-row ${m.enabled ? 'got' : 'locked'}" style="align-items:center;gap:10px">
                    <div class="fgd-ach-txt" style="min-width:0;flex:1">
                      <b>#${idx + 1} · ${esc(m.name)} <span style="opacity:.75;font-weight:500">[${m.enabled ? 'Ativo' : 'Inativo'}]</span></b>
                      <small>${m.fileCount} ${m.fileCount === 1 ? 'arquivo' : 'arquivos'}${esc(conflictNote(m))}</small>
                    </div>
                    ${isOwner ? `
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button type="button" class="fk-btn small ${m.enabled ? '' : 'primary'}" data-fgd-mod="toggle" data-mid="${esc(m.id)}">${m.enabled ? 'Desativar' : 'Ativar'}</button>
                        <button type="button" class="fk-btn small" data-fgd-mod="up" data-mid="${esc(m.id)}"${idx === 0 ? ' disabled' : ''}>Subir</button>
                        <button type="button" class="fk-btn small" data-fgd-mod="down" data-mid="${esc(m.id)}"${idx === mods.length - 1 ? ' disabled' : ''}>Descer</button>
                        <button type="button" class="fk-btn small danger" data-fgd-mod="remove" data-mid="${esc(m.id)}">${confirming ? 'Confirmar?' : 'Remover'}</button>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    }

    function buildDeckView(ctxData) {
      const {
        inf, a, shownArt, canFlipArt, manualPages, desc,
        totalSec, sessionsCount, lastPlayedMs, curStatus,
        allMediaUrls
      } = ctxData;

      const metaLineParts = [];
      if (inf.dev) metaLineParts.push(inf.dev);
      if (inf.release || inf.year) metaLineParts.push(String(inf.release || inf.year).slice(0, 4));
      if (inf.genres) metaLineParts.push(String(inf.genres).split(';').slice(0, 2).map(x => x.trim()).filter(Boolean).join(' · '));
      if (inf.esrb) metaLineParts.push(String(inf.esrb).replace(/ - .*$/, ''));
      if (game.kind === 'rom' && realShelf.emulatorName) metaLineParts.push(realShelf.emulatorName);

      // Memory Card Widget Live State
      const mc = st.mcEntry;
      const mcSnaps = (mc && Array.isArray(mc.snapshots)) ? mc.snapshots.length : 0;
      const mcBytes = mc ? (mc.snapBytes || Number(mc.liveBytes) || 0) : 0;
      const mcLastAt = mc ? ((mc.snapshots && mc.snapshots[0] && mc.snapshots[0].createdAt) || Number(mc.lastAtHint) || 0) : 0;
      const mcBadge = mc && mc.autoBackup
        ? `<span class="fgd-w-pill sky">AUTO ON</span>`
        : mc && (mcSnaps > 0 || mc.savePath || mc.ludusaviDir)
          ? `<span class="fgd-w-pill emerald">ATIVO</span>`
          : `<span class="fgd-w-pill muted">SLOTS</span>`;
      const mcMainText = mcSnaps > 0
        ? `${mcSnaps} ${mcSnaps === 1 ? 'bloco gravado' : 'blocos gravados'}`
        : (mc && (mc.savePath || mc.ludusaviDir))
          ? 'Save local detectado'
          : 'Gerenciar gravações';
      const mcSubText = mcSnaps > 0 || mcBytes > 0
        ? `${mcBytes > 0 ? `${fmtBytes(mcBytes)} · ` : ''}${mcLastAt ? `Último: ${fmtRelShort(mcLastAt)}` : 'Gravar / Restaurar'}`
        : 'Gravar ou restaurar bloco';

      // Manual & Encartes Widget Live State
      const artCount = [a.front || shownArt, a.back, a.spine, a.disc].filter(Boolean).length;
      const manBadge = manualPages.length
        ? `<span class="fgd-w-pill amber">${manualPages.length} pág.</span>`
        : `<span class="fgd-w-pill muted">${artCount} ${artCount === 1 ? 'arte' : 'artes'}</span>`;
      const manMainText = manualPages.length ? 'Livreto Digital HD' : 'Capa & Encartes';
      const manSubText = manualPages.length ? 'Abrir leitor em página dupla' : 'Inspecionar capa, verso e mídia';

      // Achievements & Sessions Widget Live State
      const ra = st.ra;
      const hasRa = !!(ra && ra.total > 0);
      const raPct = hasRa ? Math.min(100, Math.round(((ra.earned || 0) / ra.total) * 100)) : 0;
      const achBadge = hasRa
        ? `<span class="fgd-w-pill gold">${raPct}%</span>`
        : `<span class="fgd-w-pill muted">${sessionsCount} ${sessionsCount === 1 ? 'sessão' : 'sessões'}</span>`;
      const achMainText = hasRa
        ? `${ra.earned || 0} de ${ra.total} desbloqueadas`
        : (totalSec > 0 ? `${fmtDuration(totalSec)} registrados` : 'Histórico & Troféus');

      // Captures & Ficha Widget Live State
      const capBadge = `<span class="fgd-w-pill purple">${allMediaUrls.length ? `${allMediaUrls.length} ${allMediaUrls.length === 1 ? 'mídia' : 'mídias'}` : 'Ficha'}</span>`;
      const capMainText = allMediaUrls.length ? 'Galeria & Prévia' : 'Sinopse & Ficha Técnica';
      const capSubText = allMediaUrls.length
        ? `${st.captures.length ? `${st.captures.length} da partida · ` : ''}Ver screenshots e ficha`
        : 'Detalhes técnicos e arquivos';

      return `
        <div class="fgd-deck-stage">
          <div class="fgd-deck-spotlight">
            <div class="fgd-deck-info">
              ${inf.logo
                ? `<img class="fgd-clear-logo" src="${esc(inf.logo)}" alt="${esc(game.title)}">`
                : `<h1 class="fgd-title">${esc(game.title)}</h1>`}

              ${metaLineParts.length ? `
                <div class="fgd-spot-meta">
                  ${metaLineParts.map(p => `<span>${esc(p)}</span>`).join('<i class="fgd-dot"></i>')}
                </div>
              ` : ''}

              <p class="fgd-spot-desc">${esc(desc)}</p>

              <div class="fgd-spot-cta-row">
                <button type="button" class="rc-cta-primary fgd-play-btn" data-fgd="play">
                  ${SVG.play}
                  <span>Jogar Agora</span>
                  <kbd class="fgd-pad-glyph dark">A</kbd>
                </button>

                <button type="button" class="fgd-stat-pill" data-fgd-tab="ach" title="Ver histórico de sessões">
                  <span class="fgd-stat-ico cyan">${SVG.clock}</span>
                  <span class="fgd-stat-txt">
                    <small>Tempo Total</small>
                    <b>${esc(totalSec > 0 ? fmtDuration(totalSec) : 'Não jogado')}${sessionsCount > 0 ? ` · ${sessionsCount} ${sessionsCount === 1 ? 'sessão' : 'sessões'}` : (lastPlayedMs ? ` · ${fmtRelShort(lastPlayedMs)}` : '')}</b>
                  </span>
                </button>

                <button type="button" class="fgd-stat-pill" data-fgd="status" title="Alternar status do jogo (Botão Y)">
                  <span class="fgd-stat-ico teal">${SVG.status}</span>
                  <span class="fgd-stat-txt">
                    <small>Status · Y</small>
                    <b class="st-${esc(curStatus.cls)}">${esc(curStatus.label)}</b>
                  </span>
                </button>

                ${inf.video ? `
                  <button type="button" class="fgd-stat-pill" data-fgd="trailer" title="Assistir trailer oficial">
                    <span class="fgd-stat-ico purple">${SVG.trailer}</span>
                    <span class="fgd-stat-txt">
                      <small>Mídia Oficial</small>
                      <b>Trailer HD</b>
                    </span>
                  </button>
                ` : ''}
              </div>

              ${st.notice ? `<div class="fgd-notice">${esc(st.notice)}</div>` : ''}
            </div>

            <div class="fgd-deck-boxcard">
              <div class="fgd-cover-frame ${st.artFace === 'disc' ? 'disc' : ''}">
                ${shownArt ? `<img src="${esc(shownArt)}" alt="${esc(game.title)}" decoding="async">` : `<div class="fk-game-cover-fallback">${esc(game.title)}</div>`}
              </div>
              <div class="fgd-boxcard-caption">
                ${canFlipArt ? `
                  <button type="button" class="fk-btn small fgd-flip-btn fgd-icon-btn" data-fgd="flip-art">
                    ${SVG.flip}
                    <span>${st.artFace === 'front' ? 'Capa Oficial' : st.artFace === 'back' ? 'Contracapa' : 'Mídia / Disco'}</span>
                  </button>
                ` : `
                  <button type="button" class="fk-btn small fgd-flip-btn fgd-icon-btn" data-fgd="cover-own">
                    ${SVG.image}
                    <span>Trocar Capa</span>
                  </button>
                `}
              </div>
            </div>
          </div>

          <div class="fgd-deck-cards" role="region" aria-label="Painéis do Jogo">
            <button type="button" class="fgd-w-card sky" data-fgd="memcard">
              <div class="fgd-w-head">
                <span class="fgd-w-label">${SVG.memcard}<span>Memory Card</span></span>
                ${mcBadge}
              </div>
              <div class="fgd-w-main">${esc(mcMainText)}</div>
              <div class="fgd-w-sub"><span>${esc(mcSubText)}</span>${SVG.chevR}</div>
            </button>

            <button type="button" class="fgd-w-card amber" data-fgd-card="media">
              <div class="fgd-w-head">
                <span class="fgd-w-label">${SVG.manual}<span>Manual & Encartes</span></span>
                ${manBadge}
              </div>
              <div class="fgd-w-main">${esc(manMainText)}</div>
              <div class="fgd-w-sub"><span>${esc(manSubText)}</span>${SVG.chevR}</div>
            </button>

            <button type="button" class="fgd-w-card gold" data-fgd-tab="ach">
              <div class="fgd-w-head">
                <span class="fgd-w-label">${SVG.trophy}<span>Conquistas</span></span>
                ${achBadge}
              </div>
              <div class="fgd-w-main">${esc(achMainText)}</div>
              ${hasRa ? `
                <div class="fgd-w-bar"><i style="width:${raPct}%"></i></div>
              ` : `
                <div class="fgd-w-sub"><span>${lastPlayedMs ? `Última partida: ${esc(fmtRelShort(lastPlayedMs))}` : 'Ver sessões registradas'}</span>${SVG.chevR}</div>
              `}
            </button>

            <button type="button" class="fgd-w-card purple" data-fgd-tab="shots">
              <div class="fgd-w-head">
                <span class="fgd-w-label">${SVG.camera}<span>Suas Capturas</span></span>
                ${capBadge}
              </div>
              <div class="fgd-w-main">${esc(capMainText)}</div>
              <div class="fgd-w-sub"><span>${esc(capSubText)}</span>${SVG.chevR}</div>
            </button>
          </div>
        </div>
      `;
    }

    function draw() {
      if (!back.isConnected) return;
      const modal = back.querySelector('.fgd-modal');
      if (!modal) return;
      const prevScroll = modal.querySelector('.fgd-sub-body') ? modal.querySelector('.fgd-sub-body').scrollTop : 0;

      const inf = game.info || {};
      const a = game.art || {};
      const frontCov = coverOf(game, ctx);
      const shownArt = st.artFace === 'back' && a.back
        ? a.back
        : st.artFace === 'disc' && a.disc
          ? a.disc
          : frontCov;
      const heroBg = heroBackdropOf(game, frontCov);
      const canFlipArt = !!(a.back || a.disc);
      const manualPages = (st.customManualPages && st.customManualPages.length)
        ? st.customManualPages
        : (Array.isArray(a.manual) ? a.manual : []);
      const desc = defaultDescription(game, realShelf);

      const platBadge = resolvePlatformBadge(game, realShelf);
      const platName = platBadge.label;

      // Combine Orbitals Game tracked playtime and Steam imported playtime
      const gStatsMap = (ctx && ctx.getGameStats ? ctx.getGameStats() : {}) || {};
      const cachedStat = gStatsMap[game.id] || {};
      const hubSec = (st.actData && Number(st.actData.totalSec)) || Number(cachedStat.totalSec) || 0;
      const steamSec = game.kind === 'steam' && game.minutes ? Math.round(game.minutes * 60) : 0;
      const totalSec = Math.max(hubSec, steamSec);
      const sessionsCount = (st.actData && Number(st.actData.sessions)) || Number(cachedStat.sessions) || 0;
      const lastPlayedMs = (st.actData && Number(st.actData.lastMs)) || Number(cachedStat.lastMs) || (game.lastPlayed ? game.lastPlayed * 1000 : 0);

      const officialShots = Array.isArray(inf.shots) ? inf.shots.filter(Boolean) : [];
      const captureUrls = st.captures.map(c => c.url || c.thumbUrl).filter(Boolean);
      const allMediaUrls = [...new Set([...captureUrls, ...officialShots])];
      const curStatus = STATUS_LIST.find(s => s.id === st.status) || STATUS_LIST[0];

      const storageBits = [game.driveTag, game.sizeBytes ? fmtBytes(game.sizeBytes) : ''].filter(Boolean);

      modal.innerHTML = `
        <div class="fgd-deck-bg" style="${heroBg ? `background-image:url('${esc(heroBg)}')` : ''}"></div>
        <div class="fgd-deck-shade ${st.tab !== 'deck' ? 'deep' : ''}"></div>

        <header class="fgd-deck-top">
          <div class="fgd-top-left">
            <button type="button" class="fgd-top-pill back" data-fgd="close" title="Voltar ao Hub (Esc / B)">
              <kbd class="fgd-pad-glyph">B</kbd>
              <span>${st.tab === 'deck' ? 'Voltar' : 'Fechar'}</span>
            </button>
            <span class="fgd-top-pill plat">
              ${platBadge.logoHtml}
              <span>${esc(platName.toUpperCase())}</span>
            </span>
            ${storageBits.length ? `
              <span class="fgd-top-pill meta">
                ${SVG.drive}
                <span>${esc(storageBits.join(' · '))}</span>
              </span>
            ` : ''}
          </div>

          <div class="fgd-top-right">
            <button type="button" class="fgd-top-pill action ${st.fav ? 'fav-on' : ''}" data-fgd="fav" title="Alternar Favorito (Botão X)">
              ${st.fav ? SVG.starOn : SVG.starOff}
              <span>${st.fav ? 'Nos Favoritos' : 'Favoritar'}</span>
              <kbd class="fgd-pad-glyph">X</kbd>
            </button>
            <button type="button" class="fgd-top-pill action ${st.moreOpen ? 'active' : ''}" data-fgd="more" title="Mais opções do jogo">
              ${SVG.more}
              <span>Opções</span>
            </button>
          </div>
        </header>

        ${st.moreOpen ? `
          <div class="fgd-more-drawer">
            <button type="button" class="fk-btn small fgd-icon-btn" data-fgd="rename-open">${SVG.edit}<span>Renomear Jogo</span></button>
            <button type="button" class="fk-btn small fgd-icon-btn" data-fgd="cover-own">${SVG.image}<span>Trocar Capa</span></button>
            ${manualPages.length ? `<button type="button" class="fk-btn small fgd-icon-btn" data-fgd="manual">${SVG.manual}<span>Ler Manual (${manualPages.length} pág.)</span></button>` : ''}
            ${game.kind === 'rom' && api.artStudio && game.file ? `<button type="button" class="fk-btn small fgd-icon-btn" data-fgd="artstudio">${SVG.studio}<span>Art Studio Completo</span></button>` : ''}
            ${String(game.source || '') === 'local' ? `<button type="button" class="fk-btn small fgd-icon-btn" data-fgd="open-local">${SVG.folder}<span>Abrir Pasta no Explorer</span></button>` : ''}
            ${game.kind === 'rom' && realShelf.hasEmulator && api.launchEmulator ? `<button type="button" class="fk-btn small fgd-icon-btn" data-fgd="open-emu">${SVG.gamepad}<span>Abrir ${esc(realShelf.emulatorName || 'Emulador')}</span></button>` : ''}
          </div>
        ` : ''}

        ${st.renaming ? `
          <div class="fgd-rename-bar">
            <input id="fgdRenameInput" type="text" value="${esc(st.renameVal)}" placeholder="Digite o nome exibido para este jogo…">
            <button type="button" class="fk-btn small primary" data-fgd="rename-save">Salvar</button>
            <button type="button" class="fk-btn small" data-fgd="rename-reset">Original</button>
            <button type="button" class="fk-btn small" data-fgd="rename-cancel">Cancelar</button>
          </div>
        ` : ''}

        ${st.tab === 'deck' ? buildDeckView({
          inf, a, shownArt, canFlipArt, manualPages, desc,
          totalSec, sessionsCount, lastPlayedMs, curStatus,
          allMediaUrls
        }) : `
          <div class="fgd-sub-shell">
            <div class="fgd-sub-bar">
              <div class="fgd-sub-title">
                <button type="button" class="fk-btn small fgd-icon-btn" data-fgd-tab="deck">${SVG.back}<span>Painel Principal</span></button>
                <h2>${esc(game.title)}</h2>
              </div>
              <nav class="fgd-tabs" role="tablist" aria-label="Seções do Perfil">
                <span class="fgd-tab-hint">LB</span>
                <button type="button" role="tab" aria-selected="${st.tab === 'deck'}" class="fgd-tab" data-fgd-tab="deck">${SVG.grid}<span>Deck</span></button>
                <button type="button" role="tab" aria-selected="${st.tab === 'media'}" class="fgd-tab ${st.tab === 'media' ? 'active' : ''}" data-fgd-tab="media">${SVG.manual}<span>Manual & Encartes</span></button>
                <button type="button" role="tab" aria-selected="${st.tab === 'ach'}" class="fgd-tab ${st.tab === 'ach' ? 'active' : ''}" data-fgd-tab="ach">${SVG.trophy}<span>Conquistas & Sessões</span></button>
                <button type="button" role="tab" aria-selected="${st.tab === 'shots'}" class="fgd-tab ${st.tab === 'shots' ? 'active' : ''}" data-fgd-tab="shots">${SVG.camera}<span>Capturas & Ficha</span></button>
                <button type="button" role="tab" aria-selected="${st.tab === 'mods'}" class="fgd-tab ${st.tab === 'mods' ? 'active' : ''}" data-fgd-tab="mods">${SVG.mods}<span>Mods</span></button>
                <span class="fgd-tab-hint">RB</span>
              </nav>
            </div>
            <div class="fk-modal-body fgd-body fgd-sub-body">
              ${st.tab === 'media'
                ? buildMediaPane()
                : st.tab === 'ach'
                  ? buildAchPane()
                  : st.tab === 'mods'
                    ? buildModsPane()
                    : buildShotsAndFichaDrawer(inf, platName, allMediaUrls)}
            </div>
          </div>
        `}

        <footer class="fgd-deck-foot">
          <div class="fgd-foot-hints">
            <span><kbd class="fgd-pad-glyph">A</kbd> Selecionar</span>
            <span><kbd class="fgd-pad-glyph">X</kbd> Favoritar</span>
            <span><kbd class="fgd-pad-glyph">Y</kbd> Alternar Status</span>
            <span><kbd class="fgd-pad-glyph wide">LB</kbd><kbd class="fgd-pad-glyph wide">RB</kbd> Alternar Seções</span>
            <span><kbd class="fgd-pad-glyph">B</kbd> ${st.tab === 'deck' ? 'Voltar ao Hub' : 'Voltar ao Deck'}</span>
          </div>
        </footer>
      `;

      const bodyEl = modal.querySelector('.fgd-sub-body');
      if (bodyEl && prevScroll) bodyEl.scrollTop = prevScroll;

      // Wire events
      modal.querySelector('[data-fgd="close"]').addEventListener('click', () => {
        if (st.tab !== 'deck') {
          stopVideo();
          st.tab = 'deck';
          draw();
          return;
        }
        window.FORK_MODAL.close(back);
      });

      const playBtn = modal.querySelector('[data-fgd="play"]');
      if (playBtn) {
        playBtn.addEventListener('click', () => {
          if (ctx && ctx.launchGame) ctx.launchGame(game, realShelf);
          else if (bridge() && bridge().launchGame) bridge().launchGame(game, realShelf);
        });
      }

      modal.querySelector('[data-fgd="fav"]').addEventListener('click', toggleFavNow);

      const statusBtn = modal.querySelector('[data-fgd="status"]');
      if (statusBtn) statusBtn.addEventListener('click', cycleStatusNow);

      const flipBtn = modal.querySelector('[data-fgd="flip-art"]');
      if (flipBtn) {
        flipBtn.addEventListener('click', () => {
          const faces = ['front', ...(a.back ? ['back'] : []), ...(a.disc ? ['disc'] : [])];
          st.artFace = faces[(faces.indexOf(st.artFace) + 1) % faces.length];
          draw();
        });
      }

      const openManualWithProgress = () => openManualReader(game.title, manualPages, {
        initialPage: st.manualPage,
        onPageChange: (page, total) => {
          st.manualPage = page;
          if (fApi && fApi.manualsSetProgress) {
            fApi.manualsSetProgress({ gameId: game.id, page, total }).catch(e => console.warn('[fork:details] manualsSetProgress:', e.message));
          }
        }
      });

      modal.querySelectorAll('[data-fgd="manual"]').forEach(b => {
        b.addEventListener('click', openManualWithProgress);
      });

      const mediaCardBtn = modal.querySelector('[data-fgd-card="media"]');
      if (mediaCardBtn) {
        mediaCardBtn.addEventListener('click', () => {
          if (manualPages.length) {
            openManualWithProgress();
          } else {
            st.tab = 'media';
            draw();
          }
        });
      }

      modal.querySelectorAll('[data-fgd="trailer"]').forEach(b => {
        b.addEventListener('click', () => {
          if (inf.video && api.openTrailer) api.openTrailer(inf.video).catch(e => console.warn('[fork:details] openTrailer failed:', e));
        });
      });

      const muteBtn = modal.querySelector('[data-fgd="vidmute"]');
      if (muteBtn) {
        muteBtn.addEventListener('click', () => {
          st.previewMuted = !st.previewMuted;
          const v = modal.querySelector('#fgdPreviewVid');
          if (v) v.muted = st.previewMuted;
          muteBtn.innerHTML = st.previewMuted ? `${SVG.volMute}<span>Ativar som</span>` : `${SVG.volOn}<span>Silenciar</span>`;
        });
      }

      const mcBtn = modal.querySelector('[data-fgd="memcard"]');
      if (mcBtn) {
        mcBtn.addEventListener('click', () => {
          if (window.FORK_MEMORY_CARD && window.FORK_MEMORY_CARD.openForGame) {
            window.FORK_MEMORY_CARD.openForGame(game.id, game.title);
            return;
          }
          window.FORK_MODAL.close(back);
          if (ctx && ctx.openTool) ctx.openTool('memcard');
          else if (window.FORK_HUB && window.FORK_HUB.openTool) window.FORK_HUB.openTool('memcard');
        });
      }

      modal.querySelector('[data-fgd="more"]').addEventListener('click', () => {
        st.moreOpen = !st.moreOpen;
        draw();
      });

      const renOpen = modal.querySelector('[data-fgd="rename-open"]');
      if (renOpen) {
        renOpen.addEventListener('click', () => {
          st.renaming = true;
          st.moreOpen = false;
          st.renameVal = game.title || '';
          draw();
          const inp = modal.querySelector('#fgdRenameInput');
          if (inp) inp.focus();
        });
      }

      const renSave = modal.querySelector('[data-fgd="rename-save"]');
      if (renSave) {
        renSave.addEventListener('click', () => {
          const inp = modal.querySelector('#fgdRenameInput');
          saveRenameNow(inp ? inp.value : st.renameVal);
        });
      }
      const renReset = modal.querySelector('[data-fgd="rename-reset"]');
      if (renReset) renReset.addEventListener('click', () => saveRenameNow(''));
      const renCancel = modal.querySelector('[data-fgd="rename-cancel"]');
      if (renCancel) renCancel.addEventListener('click', () => { st.renaming = false; draw(); });

      const renInp = modal.querySelector('#fgdRenameInput');
      if (renInp) {
        renInp.addEventListener('input', () => { st.renameVal = renInp.value; });
        renInp.addEventListener('keydown', ev => {
          if (ev.key === 'Enter') { ev.preventDefault(); saveRenameNow(renInp.value); }
        });
      }

      modal.querySelectorAll('[data-fgd="cover-own"]').forEach(b => b.addEventListener('click', pickCustomCoverNow));

      modal.querySelectorAll('[data-fgd="artstudio"]').forEach(b => {
        b.addEventListener('click', () => {
          window.FORK_MODAL.close(back);
          if (ctx && ctx.openSettings) {
            ctx.openSettings({ page: 'artgame', systemId: realShelf.id, file: game.file, title: game.title });
          } else if (bridge() && bridge().openSettings) {
            bridge().openSettings({ page: 'artgame', systemId: realShelf.id, file: game.file, title: game.title });
          }
        });
      });

      const openLoc = modal.querySelector('[data-fgd="open-local"]');
      if (openLoc && fApi && fApi.localOpenFolder) {
        openLoc.addEventListener('click', () => fApi.localOpenFolder(game.id).catch(e => console.warn('[fork:details] localOpenFolder failed:', e)));
      }

      const openEmu = modal.querySelector('[data-fgd="open-emu"]');
      if (openEmu && api.launchEmulator) {
        openEmu.addEventListener('click', () => api.launchEmulator(realShelf.id).catch(e => console.warn('[fork:details] launchEmulator failed:', e)));
      }

      const actFull = modal.querySelector('[data-fgd="activity"]');
      if (actFull) {
        actFull.addEventListener('click', () => {
          window.FORK_MODAL.close(back);
          if (ctx && ctx.openTool) ctx.openTool('activity', { gameId: game.id, systemId: realShelf.id });
          else if (window.FORK_HUB && window.FORK_HUB.openTool) window.FORK_HUB.openTool('activity', { gameId: game.id, systemId: realShelf.id });
        });
      }

      modal.querySelectorAll('[data-fgd-tab]').forEach(b => {
        b.addEventListener('click', () => {
          st.tab = b.dataset.fgdTab;
          stopVideo();
          draw();
        });
      });

      modal.querySelectorAll('[data-fgd-shot]').forEach(b => {
        b.addEventListener('click', () => openLightbox(allMediaUrls, Number(b.dataset.fgdShot) || 0));
      });

      modal.querySelectorAll('[data-fgd-achf]').forEach(b => {
        b.addEventListener('click', () => {
          st.achFilter = b.dataset.fgdAchf;
          draw();
        });
      });
      const shownFgdSessions = (st.actData && (Array.isArray(st.actData.recentSessions) ? st.actData.recentSessions : (Array.isArray(st.actData.sessions) ? st.actData.sessions : st.actData.history))) || [];
      modal.querySelectorAll('[data-fgd-sess]').forEach(b => {
        b.addEventListener('click', () => {
          const s = shownFgdSessions[Number(b.dataset.fgdSess)];
          if (!s || !window.FORK_HUB || typeof window.FORK_HUB.openSessionSummary !== 'function') return;
          window.FORK_HUB.openSessionSummary({
            gameId: game.id,
            title: game.title,
            systemId: s.systemId || (realShelf && realShelf.id) || '',
            startedAt: s.startedAt || s.at || 0,
            endedAt: s.endedAt || 0,
            durationSec: s.durationSec || s.sec || 0,
            fromGamePage: true
          });
        });
      });
      const achievementsButton = modal.querySelector('[data-fgd-conquistas]');
      if (achievementsButton) achievementsButton.onclick = () => window.FORK_ACHIEVEMENTS && window.FORK_ACHIEVEMENTS.openGame(game.id);

      modal.querySelectorAll('[data-fgd-mod]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!fApi) return;
          const act = btn.getAttribute('data-fgd-mod');
          const mid = btn.getAttribute('data-mid') || '';
          if (act === 'remove' && st.modsConfirmId !== mid) {
            st.modsConfirmId = mid;
            st.modsFeedback = 'Clique em "Confirmar?" novamente para remover o mod do staging.';
            draw();
            return;
          }
          st.modsConfirmId = '';
          st.modsFeedback = '';
          try {
            let res = null;
            if (act === 'add-zip') res = await fApi.modsAdd({ gameId: game.id, mode: 'archive' });
            else if (act === 'add-dir') res = await fApi.modsAdd({ gameId: game.id, mode: 'folder' });
            else if (act === 'pick-dir') res = await fApi.modsPickGameDir(game.id);
            else if (act === 'toggle') res = await fApi.modsToggle({ gameId: game.id, modId: mid });
            else if (act === 'up' || act === 'down') res = await fApi.modsReorder({ gameId: game.id, modId: mid, direction: act });
            else if (act === 'remove') res = await fApi.modsRemove({ gameId: game.id, modId: mid });
            if (res && res.ok) {
              st.modsState = res;
              draw();
            }
          } catch (err) {
            st.modsFeedback = err && err.message ? err.message : 'Operação falhou.';
            draw();
          }
        });
      });

      if (!back.querySelector('.fk-pad-focus') && window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) {
        window.FORK_HUB.ensureInitialFocus(back);
      }
    }

    draw();

    if (fApi && fApi.modsState) {
      fApi.modsState(game.id).then(res => {
        if (!back.isConnected || !res) return;
        st.modsState = res;
        if (st.tab === 'mods') draw();
      }).catch(e => {
        console.warn('[fork:details] modsState failed:', e && e.message ? e.message : e);
        if (!back.isConnected) return;
        st.modsState = { ok: false, isOwner: false, gameDir: '', mods: [] };
        st.modsFeedback = e && e.message ? e.message : 'Não foi possível carregar os mods.';
        if (st.tab === 'mods') draw();
      });
    }

    // Async enrichments (non-blocking — refreshes UI smoothly if still open)
    if (fApi && fApi.manualsGet) {
      fApi.manualsGet(game.id).then(res => {
        if (!back.isConnected || !res) return;
        let changed = false;
        if (res.custom && res.custom.kind === 'images' && Array.isArray(res.custom.pages) && res.custom.pages.length) {
          st.customManualPages = res.custom.pages;
          changed = true;
        }
        if (res.progress && Number.isFinite(Number(res.progress.page))) {
          st.manualPage = Number(res.progress.page) || 0;
        }
        if (changed) draw();
      }).catch(e => console.warn('[fork:details] manualsGet:', e.message));
    }
    if (fApi && fApi.achievementsGame) fApi.achievementsGame(game.id).then(data => {
      if (!back.isConnected || !data) return;
      st.ra = { total: data.total, earned: data.earned, achievements: data.achievements.map(a => ({ ...a, title: a.name, desc: a.description, earned: a.unlocked, badge: a.icon })) }; draw();
    }).catch(e => console.warn('[fork:details] Conquistas:', e.message));
    if (fApi && fApi.saveVaultList) {
      fApi.saveVaultList({ force: false }).then(res => {
        if (!back.isConnected || !res) return;
        const allEntries = [...(res.entries || []), ...(res.external || [])];
        const wantTitle = normKey(game.title);
        const hit = allEntries.find(e => e && e.id === game.id)
          || (wantTitle ? allEntries.find(e => e && normKey(e.title) === wantTitle) : null);
        if (hit) {
          const snapBytes = (hit.snapshots || []).reduce((acc, s) => acc + (Number(s.sizeBytes) || 0), 0);
          st.mcEntry = { ...hit, snapBytes };
          if (st.tab === 'deck') draw();
        }
      }).catch(() => { /* optional Memory Card lookup */ });
    }

    if (fApi && fApi.activityByGame) {
      fApi.activityByGame(game.id).then(res => {
        if (!back.isConnected || !res) return;
        st.actData = res;
        draw();
      }).catch(e => console.warn('[fork:details] activityByGame failed:', e));
    }

    if (fApi && fApi.capturesGallery) {
      fApi.capturesGallery({ gameId: game.id, pageSize: 12 }).then(res => {
        if (!back.isConnected || !res || !Array.isArray(res.items) || !res.items.length) return;
        st.captures = res.items;
        draw();
      }).catch(e => console.warn('[fork:details] capturesGallery failed:', e));
    }

    if (game.kind === 'rom' && api.raProgress) {
      st.raLoading = true;
      api.raProgress(realShelf.id, game.title, false, game.titleId, game.file).then(res => {
        st.raLoading = false;
        if (!back.isConnected) return;
        if (res && res.total) st.ra = res;
        draw();
      }).catch(() => {
        st.raLoading = false;
        if (back.isConnected && st.tab === 'ach') draw();
      });
    }

    if ((game.kind === 'rom' || game.kind === 'steam') && api.previewFind) {
      api.previewFind({
        systemId: game.kind === 'rom' ? realShelf.id : null,
        file: game.kind === 'rom' ? game.file : null,
        title: game.fileTitle || game.title,
        id: game.id,
        youtube: (game.info && game.info.video) || null
      }).then(res => {
        if (!back.isConnected || !res || res.type !== 'file' || !res.url) return;
        st.previewUrl = res.url;
        if (st.tab === 'shots') draw();
      }).catch(() => { /* preview optional */ });
    }

    if (game.kind === 'rom' && game.file && api.moreShots) {
      const curShots = (game.info && Array.isArray(game.info.shots)) ? game.info.shots : [];
      if (curShots.length < 6) {
        api.moreShots({ systemId: realShelf.id, file: game.file, title: game.title, shots: curShots }).then(list => {
          if (!back.isConnected || !Array.isArray(list) || list.length <= curShots.length) return;
          game.info = Object.assign({}, game.info, { shots: list });
          draw();
        }).catch(() => { /* optional extra shots */ });
      }
    }

    if (game.kind === 'rom' && game.file && api.moreInfo) {
      const i0 = game.info || {};
      if (!i0.overview || !i0.genres || !i0.dev) {
        api.moreInfo({ systemId: realShelf.id, file: game.file, title: game.title }).then(extra => {
          if (!back.isConnected || !extra || typeof extra !== 'object') return;
          const merged = Object.assign({}, extra, i0);
          for (const k of ['overview', 'genres', 'dev', 'pub', 'release', 'year', 'rating']) {
            if (!merged[k] && extra[k]) merged[k] = extra[k];
          }
          game.info = merged;
          draw();
        }).catch(() => { /* optional IGDB enrichment */ });
      }
    }
  }

  return { open };
})();
