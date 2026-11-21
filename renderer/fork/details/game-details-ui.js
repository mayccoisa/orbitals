'use strict';
// [FORK] Native Hub Game Details (window.FORK_GAME_DETAILS)
// Keeps the user 100% inside the custom Hub visualization (Layout 1 & Layout 2) without ever
// kicking back to the legacy 3D shelf when inspecting game info, media, manuals, or achievements.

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
    steam: 'Steam',
    epic: 'Epic Games',
    gog: 'GOG Galaxy',
    ubisoft: 'Ubisoft Connect',
    ea: 'EA App',
    xbox: 'Xbox / Game Pass',
    battlenet: 'Battle.net',
    local: 'Jogos Locais',
    quiver: 'Quiver / Recomp',
    custom: 'Jogo Personalizado'
  };

  let activeBackdrop = null;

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

  function fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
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
    return shelves.find(s => s && s.id !== 'home' && (s.games || []).some(gm => gm && gm.id === (game && game.id)))
      || shelf
      || { id: 'pc', name: 'Biblioteca' };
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
      if (src === 'local') return 'Jogo instalado localmente em um dos seus HDs monitorados pelo Meu Hub. Inicia diretamente da sua própria pasta com rastreamento de tempo e capturas.';
      if (src === 'epic') return 'Inicia através da Epic Games Store mantendo seus saves na nuvem, conquistas e overlay originais.';
      if (src === 'gog') return 'Título da sua biblioteca GOG Galaxy integrado ao Meu Hub.';
      if (src === 'ubisoft') return 'Inicia pelo Ubisoft Connect mantendo sincronização de nuvem e conquistas.';
      if (src === 'ea') return 'Inicia pelo EA App mantendo sua conta e recursos online.';
      if (src === 'xbox') return 'Título instalado via Microsoft Store / PC Game Pass.';
      return 'Inicia diretamente pela Steam mantendo Steam Cloud, conquistas, Workshop e overlay funcionais.';
    }
    if (game.kind === 'app') return `Aplicativo integrado ao Meu Hub (${game.title}). Feche o aplicativo para retornar automaticamente.`;
    return `Jogo da plataforma ${realShelf && realShelf.name ? realShelf.name : 'Console'} pronto para iniciar pelo Meu Hub.`;
  }

  function openLightbox(urls, startIdx = 0) {
    if (!window.FORK_MODAL || !Array.isArray(urls) || !urls.length) return;
    let idx = Math.max(0, Math.min(urls.length - 1, startIdx));
    const lb = window.FORK_MODAL.open({
      className: 'fgd-submodal',
      ariaLabel: 'Visualizador de Imagem',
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

  function openManualReader(title, pages) {
    if (!window.FORK_MODAL || !Array.isArray(pages) || !pages.length) return;
    let idx = 0;
    let spread = pages.length > 2 && window.innerWidth >= 1100;
    let zoomed = false;

    const mr = window.FORK_MODAL.open({
      className: 'fgd-submodal',
      ariaLabel: `Manual · ${title}`,
      html: '',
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
        if (next < pages.length) { idx = next; drawManual(); }
      } else if (idx > 0) {
        idx = Math.max(0, idx - step);
        if (spread && idx > 0 && idx % 2 === 0) idx = Math.max(1, idx - 1);
        drawManual();
      }
    }

    function drawManual() {
      const leftUrl = (!spread || idx === 0) ? pages[idx] : pages[idx];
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
              <button type="button" class="fk-btn small" data-mr="spread">${spread ? '1 página por vez (X)' : ' Página dupla (X)'}</button>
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
      tab: 'overview', // 'overview' | 'media' | 'ach'
      artFace: 'front', // 'front' | 'back' | 'disc'
      moreOpen: false,
      renaming: false,
      renameVal: game.title || '',
      status: getGameStatus(game.id, ctx),
      fav: isFavorite(game.id, ctx),
      actData: null,
      captures: [],
      ra: null,
      raLoading: false,
      achFilter: 'all',
      previewUrl: '',
      previewMuted: true,
      notice: ''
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
      ariaLabel: `Detalhes de ${game.title || 'Jogo'}`,
      html: '<div class="fk-modal fgd-modal"></div>',
      onClose: () => {
        stopVideo();
        if (activeBackdrop === back) activeBackdrop = null;
        if (window.FORK_HUB && window.FORK_HUB.onLibraryUpdated) {
          window.FORK_HUB.onLibraryUpdated();
        }
      },
      onAction: act => {
        if (act === 'lb' || act === 'rb') {
          const tabs = ['overview', 'media', 'ach'];
          const i = tabs.indexOf(st.tab);
          st.tab = tabs[((i + (act === 'rb' ? 1 : -1)) + tabs.length) % tabs.length];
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
          return false; // let FORK_MODAL close Details cleanly and return to the Hub!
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

    function buildOverviewPane(inf, platName, totalSec, sessionsCount, lastPlayedMs, allMediaUrls) {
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
      else if (inf.rating) facts.push(['Avaliação', `★ ${Number(inf.rating).toFixed(1)} / 5`]);
      if (game.region) facts.push(['Região', game.region]);
      if (game.sizeBytes) facts.push(['Tamanho', fmtBytes(game.sizeBytes)]);
      if (game.driveTag) facts.push(['Unidade / HD', game.driveTag]);
      if (game.kind === 'rom' && realShelf.emulatorName) facts.push(['Emulador', realShelf.emulatorName]);
      if (game.appid) facts.push(['Steam AppID', String(game.appid)]);

      const curStatus = STATUS_LIST.find(s => s.id === st.status) || STATUS_LIST[0];

      return `
        <div class="fgd-kpis">
          <div class="fgd-kpi">
            <span>Tempo jogado</span>
            <b>${esc(totalSec > 0 ? fmtDuration(totalSec) : '0 min')}</b>
          </div>
          <div class="fgd-kpi">
            <span>Sessões no Hub</span>
            <b>${sessionsCount}</b>
          </div>
          <div class="fgd-kpi">
            <span>Última vez</span>
            <b>${esc(lastPlayedMs ? fmtDateTime(lastPlayedMs) : 'Nunca jogado')}</b>
          </div>
          <button type="button" class="fgd-kpi clickable" data-fgd="status" title="Clique ou aperte Y para alternar o status">
            <span>Seu status (Y)</span>
            <b class="st-${esc(curStatus.cls)}">${esc(curStatus.label)} ↻</b>
          </button>
        </div>

        <div class="fgd-ov-grid">
          <div class="fgd-ov-left">
            ${st.previewUrl ? `
              <div class="fgd-video-card">
                <video id="fgdPreviewVid" src="${esc(st.previewUrl)}" autoplay loop playsinline ${st.previewMuted ? 'muted' : ''}></video>
                <div class="fgd-video-bar">
                  <span>Prévia em Vídeo</span>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="fk-btn small" data-fgd="vidmute">${st.previewMuted ? '🔇 Ativar som' : '🔊 Silenciar'}</button>
                    ${inf.video ? `<button type="button" class="fk-btn small" data-fgd="trailer">Tela cheia ↗</button>` : ''}
                  </div>
                </div>
              </div>
            ` : ''}

            <div class="fgd-card">
              <div class="fgd-sec-title">Sobre este jogo</div>
              <p class="fgd-desc">${esc(desc)}</p>
            </div>

            ${allMediaUrls.length ? `
              <div class="fgd-card">
                <div class="fgd-sec-head">
                  <div class="fgd-sec-title" style="margin:0">Screenshots & Capturas (${allMediaUrls.length})</div>
                  <button type="button" class="rc-link-btn" data-fgd-tab="media">Ver todas ›</button>
                </div>
                <div class="fgd-shots-strip">
                  ${allMediaUrls.slice(0, 6).map((u, i) => `
                    <button type="button" class="fgd-shot-thumb" data-fgd-shot="${i}">
                      <img src="${esc(u)}" alt="" loading="lazy" decoding="async">
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <div class="fgd-ov-right">
            <div class="fgd-card">
              <div class="fgd-sec-title">Ficha Técnica</div>
              <dl class="fgd-dl">
                ${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}
              </dl>
              ${game.file || game.monitoredParent ? `
                <details class="fgd-file-det">
                  <summary>Caminho / Arquivo</summary>
                  <code>${esc(game.file || game.monitoredParent || '')}</code>
                </details>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }

    function buildMediaPane(inf, allMediaUrls) {
      const a = game.art || {};
      const manualPages = Array.isArray(a.manual) ? a.manual : [];
      const parts = [
        ['Capa Frontal', a.front || coverOf(game, ctx)],
        ['Contracapa', a.back || ''],
        ['Lombada (Spine)', a.spine || ''],
        ['Mídia / Disco', a.disc || ''],
        ['Manual', manualPages[0] || '', manualPages.length ? `${manualPages.length} páginas` : '']
      ];

      return `
        <div class="fgd-media-pane">
          <div class="fgd-card">
            <div class="fgd-sec-head">
              <div class="fgd-sec-title" style="margin:0">Galeria do Jogo (${allMediaUrls.length})</div>
              ${inf.video ? `<button type="button" class="fk-btn small primary" data-fgd="trailer">🎬 Assistir Trailer Oficial</button>` : ''}
            </div>
            ${allMediaUrls.length ? `
              <div class="fgd-media-grid">
                ${allMediaUrls.map((u, i) => `
                  <button type="button" class="fgd-shot-thumb tall" data-fgd-shot="${i}">
                    <img src="${esc(u)}" alt="" loading="lazy" decoding="async">
                  </button>
                `).join('')}
              </div>
            ` : `<div class="fgd-empty">Nenhuma screenshot ou captura registrada para este jogo ainda. Aperte o atalho de captura durante a partida para salvar momentos aqui!</div>`}
          </div>

          <div class="fgd-card">
            <div class="fgd-sec-head">
              <div class="fgd-sec-title" style="margin:0">Sua Cópia & Encartes</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${manualPages.length ? `<button type="button" class="fk-btn small primary" data-fgd="manual">📖 Ler Manual (${manualPages.length} pág.)</button>` : ''}
                <button type="button" class="fk-btn small" data-fgd="cover-own">🖼️ Escolher Imagem de Capa…</button>
                ${game.kind === 'rom' && api.artStudio && game.file ? `<button type="button" class="fk-btn small" data-fgd="artstudio">🎨 Abrir Art Studio</button>` : ''}
              </div>
            </div>
            <div class="fgd-art-parts">
              ${parts.map(([label, url, sub]) => `
                <div class="fgd-art-slot ${url ? 'ok' : 'miss'}">
                  <div class="fgd-art-box">
                    ${url ? `<img src="${esc(url)}" alt="${esc(label)}" loading="lazy" decoding="async">` : `<span>Sem imagem</span>`}
                  </div>
                  <b>${esc(label)}</b>
                  <small>${esc(sub || (url ? '✓ Disponível' : 'Não cadastrado'))}</small>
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
      const sessions = (st.actData && Array.isArray(st.actData.sessions))
        ? st.actData.sessions
        : (st.actData && Array.isArray(st.actData.history) ? st.actData.history : []);

      return `
        <div class="fgd-ov-grid">
          <div class="fgd-ov-left">
            <div class="fgd-card">
              <div class="fgd-sec-head">
                <div class="fgd-sec-title" style="margin:0">Conquistas ${ra && ra.total ? `(${ra.earned || 0} / ${ra.total})` : ''}</div>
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
                      ${a.badge ? `<img src="${esc(a.badge)}" alt="" loading="lazy">` : `<div class="fgd-ach-trophy">${a.earned ? '🏆' : '🔒'}</div>`}
                      <div class="fgd-ach-txt">
                        <b>${esc(a.title || 'Conquista')}</b>
                        <small>${esc(a.desc || '')}</small>
                      </div>
                      <span class="fgd-ach-pts">${a.points ? `${a.points} pts` : (a.earned ? '✓' : '')}</span>
                    </div>
                  `).join('')}
                </div>
              ` : (!st.raLoading ? `<div class="fgd-empty">${game.kind === 'steam' ? 'As conquistas deste jogo são sincronizadas diretamente no seu perfil da loja (Steam / Epic / Xbox).' : 'Nenhuma lista de conquistas encontrada para este título (conecte o RetroAchievements em Configurações -> Accounts para rastrear conquistas de consoles).'}</div>` : '')}
            </div>
          </div>

          <div class="fgd-ov-right">
            <div class="fgd-card">
              <div class="fgd-sec-head">
                <div class="fgd-sec-title" style="margin:0">Histórico de Partidas</div>
                <button type="button" class="rc-link-btn" data-fgd="activity">Painel completo ›</button>
              </div>
              ${sessions.length ? `
                <div class="fgd-sess-list">
                  ${sessions.slice(0, 15).map(s => `
                    <div class="fgd-sess-item">
                      <span>${esc(fmtDateTime(s.startedAt || s.at || s.endedAt))}</span>
                      <b>${esc(fmtDuration(s.durationSec || s.sec || 0))}</b>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="fgd-empty">Nenhuma partida encerrada ainda no Meu Hub para este título.</div>`}
            </div>
          </div>
        </div>
      `;
    }

    function draw() {
      if (!back.isConnected) return;
      const modal = back.querySelector('.fgd-modal');
      if (!modal) return;
      const prevScroll = modal.querySelector('.fgd-body') ? modal.querySelector('.fgd-body').scrollTop : 0;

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
      const manualPages = Array.isArray(a.manual) ? a.manual : [];

      const platName = game.kind === 'steam'
        ? (PC_STORE_NAMES[String(game.source || 'steam').toLowerCase()] || realShelf.name || 'PC')
        : (realShelf.name || String(realShelf.id || 'Jogo').toUpperCase());

      // Combine Meu Hub tracked playtime and Steam imported playtime
      const gStatsMap = (ctx && ctx.getGameStats ? ctx.getGameStats() : {}) || {};
      const cachedStat = gStatsMap[game.id] || {};
      const hubSec = (st.actData && Number(st.actData.totalSec)) || Number(cachedStat.totalSec) || 0;
      const steamSec = game.kind === 'steam' && game.minutes ? Math.round(game.minutes * 60) : 0;
      const totalSec = Math.max(hubSec, steamSec);
      const sessionsCount = (st.actData && Number(st.actData.sessions)) || Number(cachedStat.sessions) || 0;
      const lastPlayedMs = (st.actData && Number(st.actData.lastMs)) || Number(cachedStat.lastMs) || (game.lastPlayed ? game.lastPlayed * 1000 : 0);

      const officialShots = Array.isArray(inf.shots) ? inf.shots.filter(Boolean) : [];
      const captureUrls = st.captures.map(c => c.url || c.thumbUrl).filter(Boolean);
      const allMediaUrls = [...new Set([...officialShots, ...captureUrls])];

      const chips = [];
      if (inf.release || inf.year) chips.push(String(inf.release || inf.year).slice(0, 4));
      if (inf.dev) chips.push(inf.dev);
      if (inf.genres) chips.push(String(inf.genres).split(';')[0].trim());
      if (game.driveTag) chips.push(game.driveTag);
      if (st.ra && st.ra.total) chips.push(`🏆 ${st.ra.earned || 0}/${st.ra.total}`);

      modal.innerHTML = `
        <div class="fgd-hero">
          <div class="fgd-hero-bg" style="${heroBg ? `background-image:url('${esc(heroBg)}')` : ''}"></div>
          <div class="fgd-hero-shade"></div>

          <button type="button" class="fk-btn fgd-close-btn" data-fgd="close" title="Voltar ao Hub (Esc / B)">← Voltar (Esc / B)</button>

          <div class="fgd-hero-content">
            <div class="fgd-cover-col">
              <div class="fgd-cover-frame ${st.artFace === 'disc' ? 'disc' : ''}">
                ${shownArt ? `<img src="${esc(shownArt)}" alt="${esc(game.title)}" decoding="async">` : `<div class="fk-game-cover-fallback">${esc(game.title)}</div>`}
              </div>
              ${canFlipArt ? `
                <button type="button" class="fk-btn small fgd-flip-btn" data-fgd="flip-art">
                  🔄 Arte: ${st.artFace === 'front' ? 'Capa' : st.artFace === 'back' ? 'Verso' : 'Mídia'}
                </button>
              ` : ''}
            </div>

            <div class="fgd-head-main">
              <div class="fgd-kicker">${esc(platName.toUpperCase())} · DETALHES DO JOGO</div>
              ${inf.logo ? `<img class="fgd-clear-logo" src="${esc(inf.logo)}" alt="${esc(game.title)}">` : `<h1 class="fgd-title">${esc(game.title)}</h1>`}

              ${chips.length ? `<div class="fgd-chips">${chips.map(c => `<span class="fgd-chip">${esc(c)}</span>`).join('')}</div>` : ''}

              <div class="fgd-actions">
                <button type="button" class="rc-cta-primary fgd-play-btn" data-fgd="play">▶ Jogar Agora</button>
                <button type="button" class="fk-btn ${st.fav ? 'fgd-fav-on' : ''}" data-fgd="fav">${st.fav ? '★ Favorito' : '☆ Favoritar (X)'}</button>
                ${manualPages.length ? `<button type="button" class="fk-btn" data-fgd="manual">📖 Ler Manual</button>` : ''}
                ${inf.video ? `<button type="button" class="fk-btn" data-fgd="trailer">🎬 Trailer</button>` : ''}
                <button type="button" class="fk-btn" data-fgd="memcard">💾 Memory Card</button>
                <button type="button" class="fk-btn ${st.moreOpen ? 'active' : ''}" data-fgd="more">⋯ Mais opções</button>
              </div>

              ${st.moreOpen ? `
                <div class="fgd-more-drawer">
                  <button type="button" class="fk-btn small" data-fgd="rename-open">✏️ Renomear Jogo</button>
                  <button type="button" class="fk-btn small" data-fgd="cover-own">🖼️ Trocar Capa (Arquivo)</button>
                  ${game.kind === 'rom' && api.artStudio && game.file ? `<button type="button" class="fk-btn small" data-fgd="artstudio">🎨 Art Studio Completo</button>` : ''}
                  ${String(game.source || '') === 'local' ? `<button type="button" class="fk-btn small" data-fgd="open-local">📂 Abrir Pasta no Explorer</button>` : ''}
                  ${game.kind === 'rom' && realShelf.hasEmulator && api.launchEmulator ? `<button type="button" class="fk-btn small" data-fgd="open-emu">🕹️ Abrir ${esc(realShelf.emulatorName || 'Emulador')}</button>` : ''}
                  <button type="button" class="fk-btn small" data-fgd="shelf3d">🧊 Ver na Prateleira 3D</button>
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

              ${st.notice ? `<div class="fgd-notice">${esc(st.notice)}</div>` : ''}
            </div>
          </div>

          <nav class="fgd-tabs" role="tablist" aria-label="Seções de Detalhes">
            <span class="fgd-tab-hint">LB</span>
            <button type="button" role="tab" aria-selected="${st.tab === 'overview'}" class="fgd-tab ${st.tab === 'overview' ? 'active' : ''}" data-fgd-tab="overview">Visão Geral</button>
            <button type="button" role="tab" aria-selected="${st.tab === 'media'}" class="fgd-tab ${st.tab === 'media' ? 'active' : ''}" data-fgd-tab="media">Mídia & Encartes ${allMediaUrls.length ? `(${allMediaUrls.length})` : ''}</button>
            <button type="button" role="tab" aria-selected="${st.tab === 'ach'}" class="fgd-tab ${st.tab === 'ach' ? 'active' : ''}" data-fgd-tab="ach">Conquistas & Sessões</button>
            <span class="fgd-tab-hint">RB</span>
          </nav>
        </div>

        <div class="fk-modal-body fgd-body">
          ${st.tab === 'overview'
            ? buildOverviewPane(inf, platName, totalSec, sessionsCount, lastPlayedMs, allMediaUrls)
            : st.tab === 'media'
              ? buildMediaPane(inf, allMediaUrls)
              : buildAchPane()}
        </div>
      `;

      const bodyEl = modal.querySelector('.fgd-body');
      if (bodyEl && prevScroll) bodyEl.scrollTop = prevScroll;

      // Wire events
      modal.querySelector('[data-fgd="close"]').addEventListener('click', () => window.FORK_MODAL.close(back));
      modal.querySelector('[data-fgd="play"]').addEventListener('click', () => {
        if (ctx && ctx.launchGame) ctx.launchGame(game, realShelf);
        else if (bridge() && bridge().launchGame) bridge().launchGame(game, realShelf);
      });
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

      modal.querySelectorAll('[data-fgd="manual"]').forEach(b => {
        b.addEventListener('click', () => openManualReader(game.title, manualPages));
      });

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
          muteBtn.textContent = st.previewMuted ? '🔇 Ativar som' : '🔊 Silenciar';
        });
      }

      modal.querySelector('[data-fgd="memcard"]').addEventListener('click', () => {
        if (window.FORK_MEMORY_CARD && window.FORK_MEMORY_CARD.openForGame) {
          window.FORK_MEMORY_CARD.openForGame(game.id, game.title);
          return;
        }
        window.FORK_MODAL.close(back);
        if (ctx && ctx.openTool) ctx.openTool('memcard');
        else if (window.FORK_HUB && window.FORK_HUB.openTool) window.FORK_HUB.openTool('memcard');
      });

      modal.querySelector('[data-fgd="more"]').addEventListener('click', () => {
        st.moreOpen = !st.moreOpen;
        draw();
      });

      const renOpen = modal.querySelector('[data-fgd="rename-open"]');
      if (renOpen) {
        renOpen.addEventListener('click', () => {
          st.renaming = true;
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

      const sh3d = modal.querySelector('[data-fgd="shelf3d"]');
      if (sh3d) {
        sh3d.addEventListener('click', () => {
          window.FORK_MODAL.close(back);
          if (ctx && ctx.switchToShelf3D) ctx.switchToShelf3D(realShelf.id, game.id);
        });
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

      if (!back.querySelector('.fk-pad-focus') && window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) {
        window.FORK_HUB.ensureInitialFocus(back);
      }
    }

    draw();

    // Async enrichments (non-blocking — refreshes UI smoothly if still open)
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
        if (st.tab === 'overview') draw();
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
