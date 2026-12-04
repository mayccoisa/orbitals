'use strict';
// [FORK] Conteúdo editorial e reprodução de mídia do perfil Console.
// Recebe a camada ativa do perfil; não registra input global nem inicia jogos.
(function (root) {
  function trailerLink(result, value) {
    let id = result && result.type === 'youtube' ? result.id : '';
    if (!id && value) {
      try {
        const url = new URL(value);
        if (!['https:', 'http:'].includes(url.protocol)) return '';
        if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) id = url.searchParams.get('v');
        else if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
      } catch (err) { return ''; }
    }
    return /^[\w-]{6,20}$/.test(id || '') ? `https://www.youtube.com/watch?v=${id}` : '';
  }

  const isVideoMedia = (url, kind) => kind === 'video' || /\.(mp4|webm|mkv|mov|avi)(\?|$)/i.test(String(url || ''));

  function buildPreviewMedia(game, captureItems) {
    const seen = new Set();
    const out = [];
    const pushItem = (url, thumbUrl, label, kind) => {
      const clean = String(url || thumbUrl || '').trim();
      if (!clean || seen.has(clean)) return;
      const vid = isVideoMedia(clean, kind);
      const cleanThumb = String(thumbUrl || '').trim();
      if (vid && (!cleanThumb || isVideoMedia(cleanThumb, ''))) return;
      seen.add(clean);
      out.push({
        url: clean,
        thumbUrl: cleanThumb && !isVideoMedia(cleanThumb, '') ? cleanThumb : clean,
        label: String(label || '').trim(),
        isVideo: vid
      });
    };
    const caps = Array.isArray(captureItems) ? captureItems : [];
    caps.forEach((c, i) => {
      if (!c || typeof c !== 'object') return;
      pushItem(c.url || c.thumbUrl, c.thumbUrl || (isVideoMedia(c.url, c.kind) ? '' : c.url), c.fileName || ('Captura ' + (i + 1)), c.kind);
    });
    const shots = game && game.info && Array.isArray(game.info.shots) ? game.info.shots : [];
    shots.forEach((s, i) => {
      if (!s) return;
      pushItem(s, s, 'Imagem ' + (i + 1), 'image');
    });
    return out.slice(0, 24);
  }

  async function toggleTrailer(owner, button, isCurrent, stopVideo) {
    if (!isCurrent() || owner.tab !== 'overview' || owner.trailerBusy) return;
    const existing = owner.el.querySelector('video');
    if (existing) {
      if (existing.paused) {
        try { await existing.play(); button.textContent = 'Pausar trailer'; }
        catch (err) { console.warn('[fork:console-game] reprodução', err.message); button.textContent = 'Tentar novamente'; }
      } else { existing.pause(); button.textContent = 'Continuar trailer'; }
      return;
    }
    const api = root.boxshelf || {};
    owner.trailerBusy = true;
    button.textContent = 'Carregando trailer…';
    button.setAttribute('aria-busy', 'true');
    const status = owner.el.querySelector('.fkg-media-status');
    try {
      const g = owner.game;
      const result = api.previewFind ? await api.previewFind({ systemId: g.kind === 'rom' ? owner.shelf.id : null, file: g.file, title: g.fileTitle || g.title, id: g.id, youtube: (g.info || {}).video || null }) : null;
      if (!isCurrent() || owner.tab !== 'overview' || !button.isConnected) return;
      if (!result || result.type !== 'file' || !result.url) {
        const link = trailerLink(result, (g.info || {}).video);
        if (link && api.openTrailer) {
          await api.openTrailer(link);
          status.textContent = 'Trailer aberto no player do Orbitals.';
          button.textContent = 'Assistir trailer';
          return;
        }
        status.textContent = 'Trailer indisponível para reprodução nesta página.';
        button.textContent = 'Buscar trailer novamente';
        return;
      }
      const video = root.document.createElement('video');
      video.src = result.url;
      video.playsInline = true;
      video.addEventListener('ended', () => { button.textContent = 'Rever trailer'; });
      video.addEventListener('error', () => {
        status.textContent = 'Não foi possível reproduzir o trailer.';
        stopVideo(owner);
        video.remove();
        button.textContent = 'Tentar novamente';
      });
      owner.el.querySelector('.fkg-media-image').replaceChildren(video);
      await video.play();
      button.textContent = 'Pausar trailer';
      status.textContent = 'Trailer em reprodução';
    } catch (err) {
      console.warn('[fork:console-game] trailer', err.message);
      if (button.isConnected) { button.textContent = 'Tentar novamente'; status.textContent = 'Não foi possível carregar o trailer.'; }
    } finally {
      owner.trailerBusy = false;
      button.removeAttribute('aria-busy');
    }
  }

  function selectPreviewIndex(owner, idx, esc, stopVideo) {
    const mediaList = owner.previewMedia || [];
    if (!mediaList.length || idx < 0 || idx >= mediaList.length) return;
    owner.previewIdx = idx;
    const chosen = mediaList[idx];
    const stage = owner.el.querySelector('.fkg-media-image');
    if (stage) {
      const video = stage.querySelector('video');
      if (video && !video.paused) return;
      if (video) { stopVideo(owner); }
      const previewSrc = chosen.isVideo ? (chosen.thumbUrl || chosen.url) : chosen.url;
      const existingImg = stage.querySelector('img');
      if (existingImg) {
        existingImg.src = previewSrc;
        existingImg.alt = chosen.label || 'Captura do jogo';
      } else {
        stage.innerHTML = `<img src="${esc(previewSrc)}" alt="${esc(chosen.label || 'Captura do jogo')}">`;
      }
    }
    owner.el.querySelectorAll('.fkg-preview-thumb').forEach(btn => {
      btn.classList.toggle('sel', Number(btn.getAttribute('data-pshot')) === idx);
    });
  }

  function render(owner, helpers) {
    const { gameInfo, heroOf, setPanel, esc, stopVideo, once, item, fmtDuration, fmtWhen, ico = () => '', platLogoOf = () => '', isCurrent, openLightbox } = helpers;
    const renderId = owner.render;
    const g = owner.game, info = gameInfo(g, owner.shelf), api = (root.boxshelf || {}).fork;
    const initialMedia = buildPreviewMedia(g, []);
    const poster = (initialMedia[0] && initialMedia[0].url) || heroOf(owner.ctx, g);
    const platLogo = platLogoOf(owner.shelf, g);
    const factVal = (label, value) => {
      if (label === 'Plataforma' && platLogo) return `<img class="fkc-plat-inline" src="${esc(platLogo)}" alt="">${esc(value)}`;
      if (label === 'Lançamento') return `${ico('calendar')}${esc(value)}`;
      if (label === 'Avaliação' || label === 'Metacritic') return `${ico('star')}${esc(value)}`;
      return esc(value);
    };
    const facts = info.facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${factVal(label, value)}</dd></div>`).join('');
    // [FORK] CONSOLE-AJUSTES 4: jogo de PC usa só capa de verdade; o ícone do .exe nunca vira capa
    const cover = g.kind === 'steam' ? ((g.art && !g.art.madeFromIcon && g.art.front) || '') : (owner.ctx.getCoverUrl ? owner.ctx.getCoverUrl(g) : '');
    // [FORK] CONSOLE-AJUSTES-PLAN 4: capa padrão por baixo da capa e da imagem; se faltar ou quebrar, ela aparece
    const defCover = root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) : '';
    const summary = `<section class="fkg-editorial" aria-label="Sobre o jogo">
      <aside class="fkg-cover-panel"><span class="fkg-cover-art fkg-cover-box">${defCover}${cover ? `<img src="${esc(cover)}" alt="Capa de ${esc(g.title)}" onerror="this.remove()">` : ''}</span><button type="button" class="fkc-btn fkg-play fkg-play-col" data-play data-fx data-fx-group="game-actions" data-fx-id="game-play" data-fx-default data-fx-hints="ok:Jogar;lbrb:Trocar de aba;back:Fechar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg><span>Jogar</span></button>${root.FORK_RECOMP ? root.FORK_RECOMP.actionHtml(g) : ''}${root.FORK_ACCOUNTS ? root.FORK_ACCOUNTS.hideHtml(g) : ''}<section class="fkg-journey" aria-label="Seu progresso"><div class="fkg-stats" data-journey><p class="fkg-muted fkg-stat-loading">Carregando seu progresso…</p></div></section>${facts ? `<dl class="fkg-facts" aria-label="Ficha técnica">${facts}</dl>` : ''}</aside>
      <section class="fkg-media" aria-label="Mídia do jogo"><div class="fkg-media-stage"><div class="fkg-media-image">${defCover || '<span>Prévia do jogo</span>'}${poster ? `<img src="${esc(poster)}" alt="Imagem do jogo" onerror="this.remove()">` : ''}</div><div class="fkg-media-bar"><button type="button" class="fkc-btn" data-trailer data-fx data-fx-group="game-panel" data-fx-id="game-trailer" data-fx-hints="ok:Reproduzir ou pausar;lbrb:Trocar de aba;back:Fechar"><svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>Assistir trailer</span></button><button type="button" class="fkc-btn" data-expand-shot hidden data-fx data-fx-group="game-panel" data-fx-id="game-expand-shot" data-fx-hints="ok:Ver print em tela cheia;lbrb:Trocar de aba;back:Fechar">${ico('camera')}<span>Ver prints</span></button><p class="fkg-media-status fkg-muted" role="status"></p></div></div><div class="fkg-preview-shots"></div></section>
      <article class="fkg-about" tabindex="-1" data-fx data-fx-group="game-panel" data-fx-id="game-description" data-fx-hints="ok:Ler descrição;lbrb:Trocar de aba;back:Fechar"><h2 class="fkg-section-title">Descrição</h2><p class="fkg-desc">${info.description ? esc(info.description) : 'A descrição deste jogo ainda não está disponível na biblioteca.'}</p>${info.genres.length ? `<div class="fkg-tags" aria-label="Gêneros">${info.genres.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}${info.tags.length ? `<div class="fkg-tags" aria-label="Tags">${info.tags.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</article>
    </section>`;
    setPanel('overview', summary, owner);
    if (root.FORK_RECOMP) root.FORK_RECOMP.wire(owner.el); // the "Atualizar" button of a recomp
    if (root.FORK_ACCOUNTS) root.FORK_ACCOUNTS.wireHide(owner.el); // Multi conta: Esconder desta conta

    function paintPreviewStrip(mediaList) {
      if (!isCurrent() || owner.tab !== 'overview') return;
      owner.previewMedia = mediaList;
      owner.previewIdx = 0;
      const preview = owner.el.querySelector('.fkg-preview-shots');
      const expandBtn = owner.el.querySelector('[data-expand-shot]');
      if (!preview) return;
      if (!mediaList.length) {
        preview.innerHTML = '';
        if (expandBtn) expandBtn.hidden = true;
        return;
      }
      selectPreviewIndex(owner, 0, esc, stopVideo);
      if (expandBtn) {
        expandBtn.hidden = false;
        const lbl = expandBtn.querySelector('span');
        if (lbl) lbl.textContent = mediaList.length > 1 ? `Ver prints (${mediaList.length})` : 'Ampliar print';
      }
      const strip = mediaList.slice(0, 4);
      preview.innerHTML = strip.map((m, i) => `
        <button type="button" class="fkg-preview-thumb${i === 0 ? ' sel' : ''}" data-pshot="${i}" data-fx data-fx-group="game-panel" data-fx-id="pshot-${i}" data-fx-hints="ok:Ampliar captura;lbrb:Trocar de aba;back:Fechar" aria-label="Captura ${i + 1} de ${mediaList.length}">
          <img src="${esc(m.thumbUrl || m.url)}" alt="Captura ${i + 1}" loading="lazy" decoding="async">
          ${i === 3 && mediaList.length > 4 ? `<span class="fkg-preview-more">+${mediaList.length - 3}</span>` : ''}
        </button>`).join('');
      preview.querySelectorAll('[data-pshot]').forEach(btn => {
        const idx = Number(btn.getAttribute('data-pshot')) || 0;
        btn.addEventListener('mouseenter', () => selectPreviewIndex(owner, idx, esc, stopVideo));
        btn.addEventListener('focus', () => selectPreviewIndex(owner, idx, esc, stopVideo));
        btn.addEventListener('click', () => {
          selectPreviewIndex(owner, idx, esc, stopVideo);
          if (openLightbox) openLightbox(owner.previewMedia, idx);
        });
      });
    }

    paintPreviewStrip(initialMedia);

    const expandBtn = owner.el.querySelector('[data-expand-shot]');
    if (expandBtn) {
      expandBtn.addEventListener('click', () => {
        if (owner.previewMedia && owner.previewMedia.length && openLightbox) {
          openLightbox(owner.previewMedia, owner.previewIdx || 0);
        }
      });
    }

    owner.el.querySelector('[data-trailer]').addEventListener('click', event => toggleTrailer(owner, event.currentTarget, isCurrent, stopVideo));
    const valid = () => isCurrent() && owner.tab === 'overview' && owner.render === renderId;
    Promise.all([
      once('act', () => api && api.activityByGame && api.activityByGame(g.id)),
      once('ach', () => api && api.achievementsGame && api.achievementsGame(g.id)),
      once('cap', () => api && api.capturesGallery && api.capturesGallery({ gameTitle: g.title, pageSize: 24 }))
    ]).then(([activity, achievements, captures]) => {
      if (!valid()) return;
      const stat = (owner.ctx.getGameStats && owner.ctx.getGameStats() || {})[g.id] || {};
      const total = activity && activity.totalSec || stat.totalSec || 0;
      const recent = activity && Array.isArray(activity.recentSessions) ? activity.recentSessions.slice(0, 4) : [];
      const sessionsCount = (activity && Number(activity.sessions)) || 0;
      const hasAch = !!(achievements && achievements.total);
      const ach = hasAch ? `${achievements.earned || 0} de ${achievements.total}` : 'Sem conquistas nesta fonte';
      const count = (captures && (captures.totalFiltered || (Array.isArray(captures.items) ? captures.items.length : 0))) || 0;
      owner.el.querySelector('[data-journey]').innerHTML =
        `<div class="fkg-stat-row"><span class="fkg-stat-label">${ico('clock')}<span>Tempo de jogo</span></span><span class="fkg-big">${esc(fmtDuration(total))}</span></div>` +
        `<div class="fkg-stat-row"><span class="fkg-stat-label">${ico('calendar')}<span>Última sessão</span></span><span class="fkg-value">${esc(fmtWhen(stat.lastMs || (recent[0] || {}).endedAt || 0))}</span></div>` +
        devicesRow(activity && activity.byDevice, { esc, fmtDuration, ico });
      const achTab = owner.el.querySelector('[data-gtab="achievements"]');
      if (achTab) {
        achTab.innerHTML = hasAch
          ? `${ico('trophy')}<span>Conquistas</span><span class="fkg-tab-summary">${esc(ach)}</span>`
          : `${ico('trophy')}<span>Conquistas</span><span class="fkg-tab-summary fkg-tab-none" title="${esc(ach)}">${ico('none')}</span>`;
        achTab.setAttribute("aria-label", `Conquistas, ${ach}`);
      }
      const actTab = owner.el.querySelector('[data-gtab="activity"]');
      if (actTab && sessionsCount > 0) actTab.innerHTML = `${ico('activity')}<span>Atividade</span><span class="fkg-tab-summary">${esc(String(sessionsCount))}</span>`;
      const capTab = owner.el.querySelector('[data-gtab="captures"]');
      if (capTab && count > 0) capTab.innerHTML = `${ico('camera')}<span>Capturas</span><span class="fkg-tab-summary">${esc(String(count))}</span>`;
      paintPreviewStrip(buildPreviewMedia(g, captures && captures.items));
    });
  }

  // [FORK] DISPOSITIVOS-PLAN D4: one row per device (PC 12 h, ROG Ally X 3 h), only when the game was played on more than one device
  function devicesRow(devs, { esc, fmtDuration, ico }) {
    if (!Array.isArray(devs) || devs.length < 2) return '';
    return devs.map(v => `<div class="fkg-stat-row"><span class="fkg-stat-label">${ico('activity')}<span>${esc(v.name || 'Aparelho')}</span></span><span class="fkg-value">${esc(fmtDuration(v.totalSec || 0))}</span></div>`).join('');
  }

  root.FORK_CONSOLE_GAME_OVERVIEW = { render, buildPreviewMedia, selectPreviewIndex };
  if (typeof module !== 'undefined' && module.exports) module.exports = { trailerLink, buildPreviewMedia };
})(typeof window !== 'undefined' ? window : globalThis);
