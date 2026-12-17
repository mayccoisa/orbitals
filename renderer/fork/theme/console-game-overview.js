'use strict';
// [FORK] Conteúdo editorial e reprodução de mídia do perfil Console.
// Recebe a camada ativa do perfil; não registra input global nem inicia jogos.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const LOC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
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
      pushItem(c.url || c.thumbUrl, c.thumbUrl || (isVideoMedia(c.url, c.kind) ? '' : c.url), c.fileName || t('Captura {n}', { n: i + 1 }), c.kind);
    });
    const shots = game && game.info && Array.isArray(game.info.shots) ? game.info.shots : [];
    shots.forEach((s, i) => {
      if (!s) return;
      pushItem(s, s, t('Imagem {n}', { n: i + 1 }), 'image');
    });
    return out.slice(0, 24);
  }

  async function toggleTrailer(owner, button, isCurrent, stopVideo) {
    if (!isCurrent() || owner.tab !== 'overview' || owner.trailerBusy) return;
    const existing = owner.el.querySelector('video');
    if (existing) {
      if (existing.paused) {
        try { await existing.play(); button.textContent = t('Pausar trailer'); }
        catch (err) { console.warn('[fork:console-game] reprodução', err.message); button.textContent = t('Tentar novamente'); }
      } else { existing.pause(); button.textContent = t('Continuar trailer'); }
      return;
    }
    const api = root.boxshelf || {};
    owner.trailerBusy = true;
    button.textContent = t('Carregando trailer…');
    button.setAttribute('aria-busy', 'true');
    const status = owner.el.querySelector('.fkg-media-status');
    try {
      const g = owner.game;
      let result = api.previewFind ? await api.previewFind({ systemId: g.kind === 'rom' ? owner.shelf.id : null, file: g.file, title: g.fileTitle || g.title, id: g.id, youtube: (g.info || {}).video || null, explicit: true }) : null;
      if (!isCurrent() || owner.tab !== 'overview' || !button.isConnected) return;
      // [FORK] trailer ainda em preparo: espera o preview:clip (até 60 s)
      if (result && result.type === 'pending' && api.onPreviewClip) {
        status.textContent = t('Procurando o trailer…');
        result = await new Promise(ok => { let off = () => {}; const fim = v => { clearTimeout(tm); clearInterval(iv); off(); ok(v); };
          const tm = setTimeout(() => fim(null), 6e4), iv = setInterval(() => { if (!isCurrent() || !button.isConnected) fim(null); }, 1e3); // saiu da página: solta o listener
          off = api.onPreviewClip(d => { if (d && d.id === result.id) fim(d.url ? { type: 'file', url: d.url } : null); }); });
        if (!isCurrent() || owner.tab !== 'overview' || !button.isConnected) return;
      }
      if (!result || result.type !== 'file' || !result.url) {
        const link = trailerLink(result, (g.info || {}).video);
        if (link && api.openTrailer) {
          await api.openTrailer(link);
          status.textContent = t('Trailer aberto no player do Orbitals.');
          button.textContent = t('Assistir trailer');
          return;
        }
        status.textContent = t('Nenhum trailer encontrado para este jogo.');
        button.textContent = t('Buscar trailer novamente');
        return;
      }
      const video = root.document.createElement('video');
      video.src = result.url;
      video.playsInline = true;
      video.controls = true;
      video.muted = false;
      video.addEventListener('ended', () => { button.textContent = t('Rever trailer'); });
      video.addEventListener('error', () => {
        status.textContent = t('Não foi possível reproduzir o trailer.');
        stopVideo(owner);
        video.remove();
        button.textContent = t('Tentar novamente');
      });
      owner.el.querySelector('.fkg-media-image').replaceChildren(video);
      await video.play();
      button.textContent = t('Pausar trailer');
      status.textContent = t('Trailer em reprodução');
    } catch (err) {
      console.warn('[fork:console-game] trailer', err.message);
      if (button.isConnected) { button.textContent = t('Tentar novamente'); status.textContent = t('Não foi possível carregar o trailer.'); }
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
        existingImg.alt = chosen.label || t('Captura do jogo');
      } else {
        stage.innerHTML = `<img src="${esc(previewSrc)}" alt="${esc(chosen.label || t('Captura do jogo'))}">`;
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
    const wide = (g.art && g.art.hero) || (g.info && g.info.bg) || '';
    const poster = wide || (initialMedia[0] && !initialMedia[0].isVideo && initialMedia[0].url) || heroOf(owner.ctx, g);
    const g0 = g.info || {};
    const rc = root.FORK_RECOMP ? root.FORK_RECOMP.facts(g) : null;
    // Ficha: só o que não aparece em outro lugar da tela (plataforma fica abaixo do título, status no botão do topo)
    const sheet = [[t('Desenvolvedora'), g0.dev], [t('Distribuidora'), g0.pub], [t('Lançamento'), longDate(g0.release, g0.year)], [t('Gêneros'), info.genres.join(', ')]]
      .concat(rc ? rc.facts : []).filter(x => x[1]);
    const sheetHtml = sheet.length ? `<section class="fkg-sheet" aria-label="${t('Ficha')}"><h2 class="fkg-card-title">${t('Ficha')}</h2><dl>${sheet.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>` : '';
    // [FORK] CONSOLE-AJUSTES 4: jogo de PC usa só capa de verdade; o ícone do .exe nunca vira capa
    const cover = g.kind === 'steam' ? ((g.art && !g.art.madeFromIcon && g.art.front) || '') : (owner.ctx.getCoverUrl ? owner.ctx.getCoverUrl(g) : '');
    // [FORK] CONSOLE-AJUSTES-PLAN 4: capa padrão por baixo da capa e da imagem; se faltar ou quebrar, ela aparece
    const defCover = root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) : '';
    const card = (label, value, key, muted) => `<div class="fkg-stat-card${muted ? ' is-muted' : ''}"${key ? ` data-stat="${key}"` : ''}><span class="fkg-stat-label">${esc(label)}</span><span class="fkg-stat-value">${esc(value)}</span></div>`;
    // [FORK] Lojas (tela 5 do rascunho orbitals-lojas, D18): da conta e não instalado, a ação é Instalar, sem glifo dentro
    const ni = g.installed === false;
    const store = (g.kind === 'steam' || /^steam-/.test(String(g.id))) ? 'Steam' : ((owner.shelf && (owner.shelf.name || owner.shelf.title)) || t('loja'));
    const since = g.added || g.addedAt || g.ownedSince;
    const sinceTxt = since ? new Date(since).toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const niCards = () => card(t('Tempo de jogo'), t('Nunca jogado'), 'time', true) + card(t('Última sessão'), t('Nunca jogado'), 'last', true) + (sinceTxt ? card(t('Na conta desde'), sinceTxt, 'added') : '');
    const mainBtn = ni
      ? `<button type="button" class="fkc-btn fkg-play fkg-play-col fkg-install" data-play data-fx data-fx-group="game-actions" data-fx-id="game-play" data-fx-default data-fx-hints="ok:${t('Instalar')};x:${t('Opções')};y:${t('Favoritar')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M5 19h14"/></svg><span>${t('Instalar')}</span></button><p class="fkg-install-note">${t('Você tem este jogo na {loja}.', { loja: esc(store) })}<br>${t('Instalar abre a {loja}.', { loja: esc(store) })}</p>`
      : `<button type="button" class="fkc-btn fkg-play fkg-play-col" data-play data-fx data-fx-group="game-actions" data-fx-id="game-play" data-fx-default data-fx-hints="ok:${t('Jogar')};x:${t('Opções')};y:${t('Favoritar')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>${t('Jogar')}</span></button>`;
    // Visão geral (rascunho orbitals-opcoes, tela 6): capa e Jogar | hero, trailer e números | Descrição e Ficha
    const summary = `<section class="fkg-editorial" aria-label="${t('Sobre o jogo')}">
      <aside class="fkg-cover-panel"><span class="fkg-cover-art fkg-cover-box">${defCover}${cover ? `<img src="${esc(cover)}" alt="${t('Capa de {jogo}', { jogo: esc(g.title) })}" onerror="this.remove()">` : ''}</span>${mainBtn}${root.FORK_RECOMP ? root.FORK_RECOMP.actionHtml(g) : ''}${root.FORK_ACCOUNTS ? root.FORK_ACCOUNTS.hideHtml(g) : ''}</aside>
      <section class="fkg-media" aria-label="${t('Mídia do jogo')}"><div class="fkg-media-stage"><div class="fkg-media-image">${defCover || `<span>${t('Prévia do jogo')}</span>`}${poster ? `<img src="${esc(poster)}" alt="${t('Imagem do jogo')}" onerror="this.remove()">` : ''}</div><div class="fkg-media-bar"><button type="button" class="fkc-btn" data-trailer data-fx data-fx-group="game-panel" data-fx-id="game-trailer" data-fx-hints="ok:${t('Reproduzir ou pausar')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}"><svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor"/></svg><span>${t('Assistir trailer')}</span></button><button type="button" class="fkc-btn" data-expand-shot hidden data-fx data-fx-group="game-panel" data-fx-id="game-expand-shot" data-fx-hints="ok:${t('Ver print em tela cheia')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}">${ico('camera')}<span>${t('Ver prints')}</span></button><p class="fkg-media-status fkg-muted" role="status"></p></div></div>
        <div class="fkg-stat-cards" data-journey aria-label="${t('Seu progresso')}">${ni ? niCards() : `${card(t('Tempo de jogo'), '…', 'time')}${card(t('Última sessão'), '…', 'last')}${(g.added || g.addedAt) ? card(t('Adicionado'), relDay(g.added || g.addedAt), 'added') : ''}`}</div></section>
      <aside class="fkg-side"><article class="fkg-about" tabindex="-1" data-fx data-fx-group="game-panel" data-fx-id="game-description" data-fx-hints="ok:${t('Ler descrição')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}"><h2 class="fkg-card-title">${t('Descrição')}</h2><p class="fkg-desc">${info.description ? esc(info.description) : t('A descrição deste jogo ainda não está disponível na biblioteca.')}</p></article>${sheetHtml}</aside>
    </section>`;
    setPanel('overview', summary, owner);
    if (root.FORK_RECOMP) root.FORK_RECOMP.wire(owner.el); // the "Atualizar" button of a recomp
    if (root.FORK_ACCOUNTS) root.FORK_ACCOUNTS.wireHide(owner.el); // Multi conta: Esconder desta conta

    function paintPreviewStrip(mediaList) {
      if (!isCurrent() || owner.tab !== 'overview') return;
      owner.previewMedia = mediaList;
      owner.previewIdx = 0;
      const expandBtn = owner.el.querySelector('[data-expand-shot]');
      if (!mediaList.length) {
        if (expandBtn) expandBtn.hidden = true;
        return;
      }
      selectPreviewIndex(owner, 0, esc, stopVideo);
      if (expandBtn) {
        expandBtn.hidden = false;
        const lbl = expandBtn.querySelector('span');
        if (lbl) lbl.textContent = mediaList.length > 1 ? t('Ver prints ({n})', { n: mediaList.length }) : t('Ampliar print');
      }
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
      const ach = hasAch ? t('{n} de {total}', { n: achievements.earned || 0, total: achievements.total }) : t('Sem conquistas nesta fonte');
      const count = (captures && (captures.totalFiltered || (Array.isArray(captures.items) ? captures.items.length : 0))) || 0;
      const box = owner.el.querySelector('[data-journey]');
      if (box && ni && !total) box.innerHTML = niCards() + (hasAch ? card(t('Conquistas'), ach, 'ach') : '');
      else if (box) box.innerHTML = card(t('Tempo de jogo'), total ? fmtDuration(total) : t('0 min'), 'time')
        + card(t('Última sessão'), fmtWhen(stat.lastMs || (recent[0] || {}).endedAt || 0), 'last')
        + (hasAch ? card(t('Conquistas'), ach, 'ach') : '')
        + ((g.added || g.addedAt) ? card(t('Adicionado'), relDay(g.added || g.addedAt), 'added') : '');
      const achTab = owner.el.querySelector('[data-gtab="achievements"]');
      if (achTab) {
        achTab.innerHTML = hasAch
          ? `${ico('trophy')}<span>${t('Conquistas')}</span>`
          : `${ico('trophy')}<span>${t('Conquistas')}</span><span class="fkg-tab-summary fkg-tab-none" title="${esc(ach)}">${ico('none')}</span>`;
        achTab.setAttribute("aria-label", t('Conquistas, {resumo}', { resumo: ach }));
      }
      const actTab = owner.el.querySelector('[data-gtab="activity"]');
      if (actTab && sessionsCount > 0) actTab.innerHTML = `${ico('activity')}<span>${t('Atividade')}</span><span class="fkg-tab-summary">${esc(String(sessionsCount))}</span>`;
      const capTab = owner.el.querySelector('[data-gtab="captures"]');
      if (capTab && count > 0) capTab.innerHTML = `${ico('camera')}<span>${t('Capturas')}</span><span class="fkg-tab-summary">${esc(String(count))}</span>`;
      paintPreviewStrip(buildPreviewMedia(g, captures && captures.items));
    });
  }

  // data de adição relativa: Hoje, Ontem ou a data por extenso
  function relDay(ms, now) {
    const d = new Date(Number(ms) || ms); if (isNaN(d)) return '';
    const day = x => { const dt = new Date(x); dt.setHours(0, 0, 0, 0); return dt.getTime(); };
    const diff = Math.round((day(now || Date.now()) - day(d)) / 864e5);
    if (diff === 0) return t('Hoje');
    if (diff === 1) return t('Ontem');
    return d.toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function longDate(release, year) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(release || '')) return new Date(release + 'T12:00:00').toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' });
    return String(release || year || '').trim();
  }

  // [FORK] palco como no Playnite: imagem inteira sobre cópia desfocada; retrô pequeno com pixel nítido
  function fitStageImage(img) {
    const st = img.parentElement, b = st.getBoundingClientRect(), w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h || !b.width || !b.height) return;
    const fit = Math.abs(w / h / (b.width / b.height) - 1) > 0.18 || Math.max(b.width / w, b.height / h) > 1.6;
    st.classList.toggle('is-fit', fit);
    st.classList.toggle('is-pixel', fit && w <= 640 && Math.min(b.width / w, b.height / h) >= 1.25);
    st.style.setProperty('--fkg-fill', fit ? 'url("' + String(img.currentSrc || img.src).replace(/["\\]/g, '') + '")' : 'none');
  }
  root.document && root.document.addEventListener('load', e => { const el = e.target; if (el.tagName === 'IMG' && el.parentElement && el.parentElement.classList.contains('fkg-media-image')) fitStageImage(el); }, true);

  root.FORK_CONSOLE_GAME_OVERVIEW = { render, buildPreviewMedia, selectPreviewIndex, fitStageImage };
  if (typeof module !== 'undefined' && module.exports) module.exports = { trailerLink, buildPreviewMedia, relDay, longDate };
})(typeof window !== 'undefined' ? window : globalThis);
