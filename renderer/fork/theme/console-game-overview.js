'use strict';
// [FORK] Perfil do jogo no Console · Palco (docs/PERFIL-CONSOLE-PALCO-PLAN.md): topo com arte em tela cheia,
// ações sob o título, trilho No jogo com o número de cada seção, janela do trailer sem som e a seção Sobre o jogo.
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

  // ---- Palco (PERFIL-CONSOLE-PALCO-PLAN D1, D2, D4): arte em tela cheia, sem capa, ações sob o título ----
  const yearOf = g0 => { const m = String((g0 && (g0.release || g0.year)) || '').match(/\d{4}/); return m ? m[0] : ''; };
  // Linha acima do título: plataforma, até dois gêneros e o ano (parte pura, testada)
  function kickerParts(game, platform, genres) {
    return [String(platform || '').trim(), (genres || []).slice(0, 2).join(', '), yearOf(game && game.info)].filter(Boolean);
  }
  // Ordem das ações (D4): Jogar ou Instalar, Trailer (só com trailer), Favoritar e Opções em ícone (parte pura, testada)
  function actionIds(game, hasTrailer, hasMenu) {
    return [game && game.installed === false ? 'install' : 'play', hasTrailer ? 'trailer' : '', 'fav', hasMenu ? 'menu' : ''].filter(Boolean);
  }
  const fmtClock = s => { s = Math.max(0, Math.floor(Number(s) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // ícones da casca (FORK_CONSOLE.ICONS) e o sliders do game-status.js
  const ICON = n => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[n]) || '';
  const HINT_ACT = (ok) => `ok:${ok};x:${t('Opções')};y:${t('Favoritar')};lbrb:${t('Pular de cartão')};back:${t('Fechar')}`;
  const ICO_PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
  const ICO_FILM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/></svg>';

  // botão da primeira fileira de foco (D7): mesmo grupo e rodapé; glifo do controle só no rodapé
  const actBtn = (id, cls, attrs, ok, inner) => `<button type="button" class="fkc-btn${cls}" ${attrs} data-fx data-fx-group="game-actions" data-fx-id="game-${id}" data-fx-hints="${HINT_ACT(ok)}">${inner}</button>`;
  function favButtonHtml(fav) {
    const star = ICON('star'), lbl = fav ? t('Remover dos favoritos') : t('Adicionar aos favoritos');
    return actBtn('fav', ` fkg-icon-btn${fav ? ' sel' : ''}`, `data-fav aria-pressed="${fav}" aria-label="${lbl}" title="${lbl}"`, lbl, fav ? star.replace('fill="none"', 'fill="currentColor"') : star);
  }

  function steamUpdateAppId(g) {
    if (!g || g.installed === false) return '';
    const isSteam = g.kind === 'steam' || /^steam-\d+$/.test(String(g.id || ''));
    if (!isSteam) return '';
    const b = root.FORK_STEAM_DOWNLOADS && typeof root.FORK_STEAM_DOWNLOADS.getBadge === 'function' ? root.FORK_STEAM_DOWNLOADS.getBadge(g.id) : null;
    if (!b || b.state !== 'update_required') return '';
    const m = /^steam-(\d+)$/.exec(String(g.id || ''));
    return String(g.appid || (m ? m[1] : '')).trim();
  }

  function actionsHtml(owner, h) {
    const g = owner.game, link = trailerLink(null, (g.info || {}).video), menu = t('Opções do jogo');
    const recompBtn = root.FORK_RECOMP ? root.FORK_RECOMP.actionHtml(g) : '';
    const steamUpd = !recompBtn ? steamUpdateAppId(g) : '';
    const steamBtn = steamUpd ? actBtn('steam-update', ' fkg-recomp-update', `data-steam-update="${h.esc(steamUpd)}"`, t('Atualizar na Steam'), `${ICON('download')}<span>${t('Atualizar')}</span>`) : '';
    const updDate = g && Number(g.lastUpdatedAt) > 0
      ? new Date(Number(g.lastUpdatedAt)).toLocaleDateString(LOC(), { day: '2-digit', month: '2-digit', year: 'numeric' })
      : '';
    const localUpd = g && g.installed !== false && g.hasUpdater
      ? actBtn('local-updater', ' fkg-recomp-update', `data-local-updater="${h.esc(g.id)}"`, t('Executar atualizador'), `${ICON('download')}<span>${updDate ? t('Atualizar · {data}', { data: updDate }) : t('Atualizar')}</span>`)
      : '';
    return actionIds(g, true, !!h.hasMenu).map(id => {
      const ni = id === 'install', lbl = ni ? t('Instalar') : t('Jogar');
      if (ni || id === 'play') return actBtn('play', ` fkg-play${ni ? ' fkg-install' : ''}`, 'data-play data-fx-default', lbl, `${ni ? ICON('download') : ICO_PLAY}<span>${lbl}</span>`) + recompBtn + steamBtn + localUpd;
      if (id === 'trailer') return actBtn('trailer', '', `data-trailer-full${link ? '' : ' hidden'}`, t('Ver trailer com som'), `${ICO_FILM}<span>${t('Trailer')}</span>`);
      if (id === 'fav') return favButtonHtml(h.isFavorite(g));
      return actBtn('menu', ' fkg-icon-btn', `data-gmenu aria-haspopup="dialog" aria-label="${menu}" title="${menu}"`, menu, root.FORK_GAME_STATUS ? root.FORK_GAME_STATUS.svg('sliders-horizontal') : ICON('tag'));
    }).join('');
  }

  // Trilho No jogo, formato A (D5, card v1-fileira, 21/12): painéis largos só com dado (Conquistas, Atividade,
  // Capturas) e atalhos pequenos para as outras seções. Foco em três fileiras: ações, painéis, atalhos (D7).
  const PANELS = ['achievements', 'activity', 'captures'];
  function railHtml(sections, esc) {
    const btn = (x, cls, grp, inner) => `<button type="button" class="${cls}" data-gcard="${esc(x.id)}" data-fx data-fx-group="${grp}" data-fx-id="gcard-${esc(x.id)}" data-fx-hints="${HINT_ACT(t('Abrir'))}"${inner ? '' : ' hidden'}>${inner}</button>`;
    return `<div class="fkg-pns" data-panels hidden>${sections.filter(x => PANELS.includes(x.id)).map(x => btn(x, 'fkg-pn', 'game-panels', '')).join('')}</div>`
      + `<div class="fkg-scs">${sections.filter(x => !PANELS.includes(x.id)).map(x => btn(x, 'fkg-sc', 'game-shortcuts', `${ICON(x.icon)}<span>${esc(x.label)}</span><small data-card-sub></small>`)).join('')}</div>`;
  }

  function stageHtml(owner, h) {
    const { esc, gameInfo, platName, sections } = h;
    const g = owner.game, info = gameInfo(g, owner.shelf), ni = g.installed === false;
    const kicker = kickerParts(g, platName(owner.shelf), info.genres).map(p => `<span>${esc(p)}</span>`).join('<span aria-hidden="true"> · </span>');
    const stats = ni ? t('Nunca jogado') : '…';
    return `<section class="fkg-stage" data-stage aria-labelledby="fkg-title">
      <div class="fkg-trailer" data-trailer-win hidden aria-hidden="true"><div class="fkg-trailer-media"></div><span class="fkg-trailer-pill">${t('Sem som')}</span><div class="fkg-trailer-bar"><span data-trailer-time>0:00</span><span class="fkg-trailer-track"><span class="fkg-trailer-prog" data-trailer-prog></span></span><span data-trailer-dur></span></div></div>
      <div class="fkg-stage-body">
        <p class="fkg-kicker">${kicker}</p>
        <h1 class="fkg-title" id="fkg-title">${esc(g.title)}</h1>
        ${info.description ? `<p class="fkg-stage-desc">${esc(info.description)}</p>` : ''}
        <p class="fkg-stage-stats" data-stage-stats>${esc(stats)}</p>
        <div class="fkg-actions" role="group" aria-label="${t('Ações do jogo')}">${actionsHtml(owner, h)}</div>
      </div>
      <nav class="fkg-rail" aria-labelledby="fkg-rail-title"><h2 class="fkg-rail-title" id="fkg-rail-title">${t('No jogo')}</h2>${railHtml(sections, esc)}</nav>
    </section>`;
  }

  // Painel com dado (D5, parte pura e testada); null quando não há dado e o painel some
  const msOf = x => (Number(x) < 1e12 ? Number(x) * 1000 : Number(x));
  function panelData(id, d) {
    const { activity, achievements: a, captures: c, chart = [], when = String, dur = String } = d || {};
    if (id === 'achievements') {
      if (!(a && a.total)) return null;
      const n = Number(a.earned) || 0, pct = Math.floor(n / a.total * 100);
      const last = (a.achievements || []).filter(x => x && x.unlocked && x.unlockedAt).sort((x, y) => msOf(y.unlockedAt) - msOf(x.unlockedAt))[0];
      return { value: t('{n} de {total}', { n, total: a.total }), small: pct + '%', bar: pct, sub: last ? t('Última: {nome} · {quando}', { nome: last.name, quando: when(msOf(last.unlockedAt)) }) : '' };
    }
    if (id === 'activity') {
      const n = Number(activity && activity.sessions) || 0, week = chart.reduce((x, b) => x + b.sec, 0);
      if (!n) return null;
      return { value: dur(activity.totalSec || 0), sub: [t({ one: '1 sessão', other: '{n} sessões' }, { n }), week ? t('esta semana {tempo}', { tempo: dur(week) }) : ''].filter(Boolean).join(' · '), chart };
    }
    const items = (c && Array.isArray(c.items)) ? c.items : [], n = (c && c.totalFiltered) || items.length;
    if (id !== 'captures' || !n) return null;
    const at = Number(items[0] && items[0].mtimeMs);
    return { value: String(n), sub: at ? t('última {quando}', { quando: when(at) }) : '', thumbs: items.map(x => x.thumbUrl || (x.kind === 'video' ? '' : x.url)).filter(Boolean).slice(0, 2) };
  }

  function paintPanel(owner, x, p, esc) {
    const el = owner.el.querySelector(`[data-gcard="${x.id}"]`);
    if (!el || !p) return;
    const head = `<span class="fkg-pn-t">${ICON(x.icon)}${esc(x.label)}</span>`;
    const v = `<span class="fkg-pn-v">${esc(p.value)}${p.small ? `<small>${esc(p.small)}</small>` : ''}</span>`, sub = p.sub ? `<span class="fkg-pn-s">${esc(p.sub)}</span>` : '';
    const col = `<span class="fkg-pn-col">${head}<span>${v}${sub}</span></span>`;
    el.innerHTML = p.chart ? `${col}<span class="fkg-week" aria-hidden="true">${p.chart.map(b => `<span${b.today ? ' class="is-today"' : ''}><b style="height:${b.pct}%"></b><i>${esc(b.ini)}</i></span>`).join('')}</span>`
      : p.thumbs ? col + p.thumbs.map(u => `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`).join('')
      : `${head}<span>${v}<span class="fkg-card-bar"><span style="width:${p.bar}%"></span></span>${sub}</span>`;
    el.setAttribute('aria-label', [x.label, p.value, p.sub].filter(Boolean).join(', '));
    el.hidden = false;
    el.parentElement.hidden = false;
  }

  // Preenche a linha de tempo e os cartões; nada aqui segura a abertura da página
  function fillStage(owner, h) {
    const low = ms => String(h.fmtWhen(ms)).toLocaleLowerCase();
    const { once, esc, fmtDuration, buildDayChart, findVaultEntry, isCurrent, sections } = h;
    const g = owner.game, api = (root.boxshelf || {}).fork, ni = g.installed === false;
    const sec = id => sections.find(x => x.id === id);
    Promise.all([
      once('act', () => api && api.activityByGame && api.activityByGame(g.id)),
      once('ach', () => api && api.achievementsGame && api.achievementsGame(g.id)),
      once('cap', () => api && api.capturesGallery && api.capturesGallery({ gameTitle: g.title, pageSize: 24 }))
    ]).then(([activity, achievements, captures]) => {
      if (!isCurrent()) return;
      const stat = (owner.ctx.getGameStats && owner.ctx.getGameStats() || {})[g.id] || {};
      const total = (activity && activity.totalSec) || stat.totalSec || 0;
      const recent = activity && Array.isArray(activity.recentSessions) ? activity.recentSessions : [];
      const lastMs = stat.lastMs || (recent[0] || {}).endedAt || 0;
      const line = owner.el.querySelector('[data-stage-stats]');
      if (line) {
        const since = g.added || g.addedAt || g.ownedSince;
        const v = x => `<span>${esc(x)}</span>`, l = x => `<i>${esc(x)}</i>`;
        line.innerHTML = ((ni && !total)
          ? [l(t('Nunca jogado')), since ? `${l(t('Na conta desde'))} ${v(relDay(since))}` : '']
          : [`${v(total ? fmtDuration(total) : t('0 min'))} ${l(t('jogadas'))}`, lastMs ? `${l(t('Última sessão'))} ${v(low(lastMs))}` : l(t('Nenhuma sessão ainda'))]).filter(Boolean).join(l(' · '));
      }
      // a semana termina hoje; a inicial do dia vai embaixo da barra e hoje se destaca pela cor do texto
      const chart = (buildDayChart ? buildDayChart(recent, 7, Date.now()) : []).map((b, i, all) => Object.assign(b, { ini: new Date(b.day).toLocaleDateString(LOC(), { weekday: 'narrow' }).toUpperCase(), today: i === all.length - 1 }));
      PANELS.forEach(id => { if (sec(id)) paintPanel(owner, sec(id), panelData(id, { activity, achievements, captures, chart, when: low, dur: fmtDuration }), esc); });
    });
    if (sec('saves')) {
      once('vault', () => api && api.saveVaultList && api.saveVaultList({ force: false })).then(res => {
        const n = ((isCurrent() && findVaultEntry(res, g)) || {}).snapshots, el = owner.el.querySelector('[data-gcard="saves"] [data-card-sub]');
        if (el && n && n.length) el.textContent = t({ one: '1 cópia', other: '{n} cópias' }, { n: n.length });
      });
    }
  }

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

  root.FORK_CONSOLE_GAME_OVERVIEW = { stageHtml, fillStage, longDate, schedulePreview, stopPreview, openTrailerFull, exitTrailerFull };
  if (typeof module !== 'undefined' && module.exports) module.exports = { trailerLink, relDay, longDate, kickerParts, actionIds, panelData, railHtml, fmtClock, stageHtml, PREVIEW_DELAY_MS };
})(typeof window !== 'undefined' ? window : globalThis);
