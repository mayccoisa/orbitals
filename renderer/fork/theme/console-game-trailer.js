'use strict';
// [FORK] Trailer da página do jogo no Console (PERFIL-CONSOLE-PALCO-PLAN D3, D4, P2), separado do console-game-overview.js,
// que o usa. Recebe a camada ativa do perfil; não registra input.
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

  const fmtClock = s => { s = Math.max(0, Math.floor(Number(s) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // ---- Trailer (D3, P2): janela 16:9 sem som, começa 3 s depois de a página abrir; não recebe foco ----
  const PREVIEW_DELAY_MS = 3000;
  function schedulePreview(owner, isCurrent) {
    stopPreview(owner);
    owner.previewTimer = setTimeout(() => { owner.previewTimer = 0; startPreview(owner, isCurrent); }, PREVIEW_DELAY_MS);
  }
  async function findTrailer(owner, explicit) {
    const api = root.boxshelf || {}, g = owner.game;
    if (!api || !api.previewFind) return null;
    if (owner.trailerResult && !explicit) return owner.trailerResult;
    try {
      const r = await api.previewFind({ systemId: g.kind === 'rom' ? owner.shelf.id : null, file: g.file, title: g.fileTitle || g.title, id: g.id, youtube: (g.info || {}).video || null, explicit: !!explicit });
      owner.trailerResult = r || null;
      return owner.trailerResult;
    } catch (err) { console.warn('[fork:console-game] trailer', err && err.message); return null; }
  }
  async function startPreview(owner, isCurrent) {
    const win = owner.el.querySelector('[data-trailer-win]');
    if (!win || !isCurrent() || owner.view !== 'stage') return;
    const r = await findTrailer(owner, false);
    if (!isCurrent() || owner.view !== 'stage') return;
    const btn = owner.el.querySelector('[data-trailer-full]');
    if (btn && (r && (r.type === 'file' || r.type === 'youtube'))) btn.hidden = false;
    if (!r || r.type !== 'file' || !r.url) return;
    let video = win.querySelector('video');
    if (!video) {
      video = root.document.createElement('video');
      video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
      video.setAttribute('tabindex', '-1');
      const time = win.querySelector('[data-trailer-time]'), prog = win.querySelector('[data-trailer-prog]');
      video.addEventListener('timeupdate', () => {
        if (time) time.textContent = fmtClock(video.currentTime);
        if (video.duration) win.querySelector('[data-trailer-dur]').textContent = fmtClock(video.duration);
        if (prog && video.duration) prog.style.width = `${Math.min(100, video.currentTime / video.duration * 100)}%`;
      });
      video.addEventListener('error', () => { win.hidden = true; });
      win.querySelector('.fkg-trailer-media').replaceChildren(video);
    }
    if (!video.getAttribute('src')) video.src = r.url;
    win.hidden = false;
    try { await video.play(); } catch (err) { /* autoplay recusado: a janela fica no primeiro quadro */ }
  }
  function stopPreview(owner) {
    if (owner.previewTimer) { clearTimeout(owner.previewTimer); owner.previewTimer = 0; }
    exitTrailerFull(owner);
    const win = owner.el && owner.el.querySelector('[data-trailer-win]');
    const video = win && win.querySelector('video');
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); }
    if (win) win.hidden = true;
  }
  // Botão Trailer (D4): tela cheia com som; sem arquivo local, abre o link do YouTube como antes
  async function openTrailerFull(owner, isCurrent) {
    const win = owner.el.querySelector('[data-trailer-win]');
    let video = win && win.querySelector('video');
    if (!video) {
      const r = await findTrailer(owner, true);
      if (!isCurrent()) return false;
      if (r && r.type === 'file' && r.url) { await startPreview(owner, isCurrent); video = win.querySelector('video'); }
      else {
        const link = trailerLink(r, (owner.game.info || {}).video);
        const api = root.boxshelf || {};
        if (link && api && api.openTrailer) { await api.openTrailer(link); return true; }
        return false;
      }
    }
    if (!video) return false;
    owner.trailerFull = true;
    win.classList.add('is-full');
    win.removeAttribute('aria-hidden');
    owner.el.classList.add('is-trailer-full');
    video.muted = false;
    video.currentTime = 0;
    win.querySelector('.fkg-trailer-pill').hidden = true;
    try { await video.play(); } catch (err) { /* segue no quadro atual */ }
    return true;
  }
  function exitTrailerFull(owner) {
    if (!owner || !owner.trailerFull) return false;
    owner.trailerFull = false;
    const win = owner.el.querySelector('[data-trailer-win]');
    if (win) {
      win.classList.remove('is-full');
      win.setAttribute('aria-hidden', 'true');
      const pill = win.querySelector('.fkg-trailer-pill'); if (pill) pill.hidden = false;
      const video = win.querySelector('video'); if (video) video.muted = true;
    }
    owner.el.classList.remove('is-trailer-full');
    return true;
  }

  const api = { trailerLink, fmtClock, schedulePreview, stopPreview, openTrailerFull, exitTrailerFull, PREVIEW_DELAY_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_GAME_TRAILER = api;
})(typeof window !== 'undefined' ? window : globalThis);
