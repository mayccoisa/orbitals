'use strict';
// [FORK] Perfil do jogo no Console · Palco (docs/PERFIL-CONSOLE-PALCO-PLAN.md): topo com arte em tela cheia,
// ações sob o título, faixa de abas com o número (ou vazio) de cada uma, cartões da Visão geral e janela do trailer sem som.
// Recebe a camada ativa do perfil; não registra input global nem inicia jogos.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const LOC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  const TR = root.FORK_CONSOLE_GAME_TRAILER || (typeof require === 'function' ? require('./console-game-trailer.js') : null);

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
  // ícones da casca (FORK_CONSOLE.ICONS) e o sliders do game-status.js
  const ICON = n => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[n]) || '';
  const HINT_ACT = (ok) => `ok:${ok};x:${t('Opções')};y:${t('Favoritar')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}`;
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
    const g = owner.game, link = TR.trailerLink(null, (g.info || {}).video), menu = t('Opções do jogo');
    const recompBtn = root.FORK_RECOMP ? root.FORK_RECOMP.actionHtml(g) : '';
    const steamUpd = !recompBtn ? steamUpdateAppId(g) : '';
    const steamBtn = steamUpd ? actBtn('steam-update', ' fkg-recomp-update', `data-steam-update="${h.esc(steamUpd)}"`, t('Atualizar'), `${ICON('download')}<span>${t('Atualizar')}</span>`) : '';
    const updDate = g && Number(g.lastUpdatedAt) > 0
      ? new Date(Number(g.lastUpdatedAt)).toLocaleDateString(LOC(), { day: '2-digit', month: '2-digit', year: 'numeric' })
      : '';
    const localUpd = g && g.installed !== false && g.hasUpdater
      ? actBtn('local-updater', ' fkg-recomp-update', `data-local-updater="${h.esc(g.id)}"`, t('Executar atualizador'), `${ICON('download')}<span>${updDate ? t('Atualizar · {data}', { data: updDate }) : t('Atualizar')}</span>`)
      : '';
    const EM = root.FORK_EMULADORES, com = t('Jogar com outro emulador');
    const emuBtn = EM && h.config && EM.escolhas(h.config(), g, owner.shelf).length ? actBtn('play-with', ' fkg-icon-btn fkg-play-more', `data-play-with aria-haspopup="dialog" aria-label="${com}" title="${com}"`, com, '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>') : '';
    return actionIds(g, true, !!h.hasMenu).map(id => {
      const ni = id === 'install', lbl = ni ? t('Instalar') : t('Jogar');
      if (ni || id === 'play') return actBtn('play', ` fkg-play${ni ? ' fkg-install' : ''}`, 'data-play data-fx-default', lbl, `${ni ? ICON('download') : ICO_PLAY}<span>${lbl}</span>`) + (ni ? '' : emuBtn) + recompBtn + steamBtn + localUpd;
      if (id === 'trailer') return actBtn('trailer', '', `data-trailer-full${link ? '' : ' hidden'}`, t('Ver trailer com som'), `${ICO_FILM}<span>${t('Trailer')}</span>`);
      if (id === 'fav') return favButtonHtml(h.isFavorite(g));
      return actBtn('menu', ' fkg-icon-btn', `data-gmenu aria-haspopup="dialog" aria-label="${menu}" title="${menu}"`, menu, root.FORK_GAME_STATUS ? root.FORK_GAME_STATUS.svg('sliders-horizontal') : ICON('tag'));
    }).join('');
  }

  // Abas embaixo do Palco (dono, 23/12/2026: "igual o que tem na web, com as abas na parte de baixo"): as mesmas em todo
  // jogo, e a que não tem dado fica à vista, marcada como vazia. Só LB/RB e o clique trocam de aba (data-fx-tab).
  const PANELS = ['achievements', 'activity', 'captures'];
  const headHtml = (x, esc) => `<span class="fkg-pn-t">${ICON(x.icon)}${esc(x.label)}</span>`;
  function tabsHtml(tabs, esc) {
    return `<nav class="fkg-tabs" role="tablist" aria-label="${t('Seções do jogo')}">${tabs.map(x => `<button type="button" role="tab" class="fkg-tab" data-gtab="${esc(x.id)}" aria-selected="false" tabindex="-1" data-fx data-fx-tab data-fx-group="game-tabs" data-fx-id="gtab-${esc(x.id)}"><span>${esc(x.label)}</span><small></small></button>`).join('')}</nav>
      <div class="fkg-pns" data-overview role="tabpanel" aria-label="${t('Visão geral')}">${tabs.filter(x => PANELS.includes(x.id)).map(x => `<button type="button" class="fkg-pn" data-gcard="${esc(x.id)}" data-fx data-fx-group="game-panels" data-fx-id="gcard-${esc(x.id)}" data-fx-hints="${HINT_ACT(t('Abrir'))}">${headHtml(x, esc)}<span class="fkg-pn-v">…</span></button>`).join('')}</div>`;
  }
  // n: o número da aba; 0 marca vazia; null só tira a marca (a aba abriu e tinha conteúdo)
  function markTab(owner, id, n) {
    const tab = owner.el.querySelector(`[data-gtab="${id}"]`), num = tab && tab.querySelector('small');
    if (!num || (n == null && !tab.classList.contains('is-empty'))) return;
    tab.classList.toggle('is-empty', n === 0);
    num.textContent = n === 0 ? t('vazio') : n == null ? '' : String(n);
  }

  function stageHtml(owner, h) {
    const { esc, gameInfo, platName, tabs } = h;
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
    </section>${tabsHtml(tabs, esc)}`;
  }

  // Cartão da Visão geral (parte pura, testada); sem dado, o cartão continua e diz que está vazio
  const none = (value, sub) => ({ empty: true, value, sub });
  const msOf = x => (Number(x) < 1e12 ? Number(x) * 1000 : Number(x));
  const TIERS = ['platinum', 'gold', 'silver', 'bronze'];
  const tierLabel = ([k, n]) => (k === 'platinum' ? (n ? t('Platina') : '') : k === 'gold' ? t('Ouro {n}', { n }) : k === 'silver' ? t('Prata {n}', { n }) : t('Bronze {n}', { n }));
  function panelData(id, d) {
    const { activity, achievements: a, captures: c, chart = [], when = String, dur = String } = d || {};
    if (id === 'achievements') {
      if (!(a && a.total)) return none(t('Sem conquistas'), t('Este jogo não tem conquistas nesta fonte.'));
      const n = Number(a.earned) || 0, pct = Math.floor(n / a.total * 100);
      const last = (a.achievements || []).filter(x => x && x.unlocked && x.unlockedAt).sort((x, y) => msOf(y.unlockedAt) - msOf(x.unlockedAt))[0];
      return { value: t('{n} de {total}', { n, total: a.total }), small: pct + '%', bar: pct, ...(a.tiers ? { tiers: TIERS.map(k => [k, Number(a.tiers[k]) || 0]) } : {}), sub: last ? t('Última: {nome} · {quando}', { nome: last.name, quando: when(msOf(last.unlockedAt)) }) : '' };
    }
    if (id === 'activity') {
      const n = Number(activity && activity.sessions) || 0, week = chart.reduce((x, b) => x + b.sec, 0);
      if (!n) return none(t('Nenhuma sessão ainda'), t('Jogue pelo Orbitals para acompanhar seu histórico aqui.'));
      return { value: dur(activity.totalSec || 0), sub: [t({ one: '1 sessão', other: '{n} sessões' }, { n }), week ? t('esta semana {tempo}', { tempo: dur(week) }) : ''].filter(Boolean).join(' · '), chart };
    }
    const items = (c && Array.isArray(c.items)) ? c.items : [], n = (c && c.totalFiltered) || items.length;
    if (!n) return none(t('Nenhuma captura'), t('Use Capturar no Guia durante o jogo.'));
    const at = Number(items[0] && items[0].mtimeMs);
    return { value: String(n), sub: at ? t('última {quando}', { quando: when(at) }) : '', thumbs: items.map(x => x.thumbUrl || (x.kind === 'video' ? '' : x.url)).filter(Boolean).slice(0, 2) };
  }

  function paintPanel(owner, x, p, esc, trophy) {
    const el = owner.el.querySelector(`[data-gcard="${x.id}"]`);
    if (!el) return;
    const tiers = p.tiers && trophy ? `<span class="fkg-pn-tiers" aria-hidden="true">${p.tiers.map(([k, n]) => `<span class="${n ? '' : 'is-none'}" data-tier="${k}">${trophy(k)}${n}</span>`).join('')}</span>` : '';
    const head = tiers ? `<span class="fkg-pn-top">${headHtml(x, esc)}${tiers}</span>` : headHtml(x, esc);
    const v = `<span class="fkg-pn-v">${esc(p.value)}${p.small ? `<small>${esc(p.small)}</small>` : ''}</span>`, sub = p.sub ? `<span class="fkg-pn-s">${esc(p.sub)}</span>` : '';
    const col = `<span class="fkg-pn-col">${head}<span>${v}${sub}</span></span>`;
    el.innerHTML = p.chart ? `${col}<span class="fkg-week" aria-hidden="true">${p.chart.map(b => `<span${b.today ? ' class="is-today"' : ''}><b style="height:${b.pct}%"></b><i>${esc(b.ini)}</i></span>`).join('')}</span>`
      : p.thumbs ? col + p.thumbs.map(u => `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`).join('')
      : `${head}<span>${v}${p.empty ? '' : `<span class="fkg-card-bar"><span style="width:${p.bar}%"></span></span>`}${sub}</span>`;
    el.classList.toggle('is-empty', !!p.empty);
    el.setAttribute('aria-label', [x.label, p.value, ...(p.tiers || []).map(tierLabel), p.sub].filter(Boolean).join(', '));
  }

  // Preenche a linha de tempo, os cartões e os números das abas; nada aqui segura a abertura da página
  function fillStage(owner, h) {
    const low = ms => String(h.fmtWhen(ms)).toLocaleLowerCase();
    const { once, esc, fmtDuration, buildDayChart, findVaultEntry, isCurrent, tabs } = h;
    const g = owner.game, api = (root.boxshelf || {}).fork, ni = g.installed === false;
    const mark = (id, n) => { if (isCurrent()) markTab(owner, id, n); };
    Promise.all([
      once('act', () => api && api.activityByGame && api.activityByGame(g.id)),
      once('ach', h.loadAch),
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
      const data = { activity, achievements, captures, chart, when: low, dur: fmtDuration };
      tabs.filter(x => PANELS.includes(x.id)).forEach(x => paintPanel(owner, x, panelData(x.id, data), esc, h.tierTrophy));
      mark('achievements', achievements && achievements.total ? `${Number(achievements.earned) || 0}/${achievements.total}` : 0);
      mark('activity', Number(activity && activity.sessions) || 0);
      mark('captures', (captures && (captures.totalFiltered || (captures.items || []).length)) || 0);
    });
    if (!api) return;
    once('vault', () => api.saveVaultList && api.saveVaultList({ force: false })).then(res => mark('saves', ((findVaultEntry(res, g) || {}).snapshots || []).length));
    if (ni) mark('mods', 0);
    else once('modsN', () => api.modsState && api.modsState(g.id)).then(s => mark('mods', ((s && s.mods) || []).length));
    // só a marca: abrir o PDF para contar páginas fica para quando a aba abrir
    if (!((g.art || {}).manual || []).length) once('manualN', () => api.manualsGet && api.manualsGet(g.id)).then(m => { if (!(m && m.custom)) mark('manual', 0); });
  }

  // Conquista nova com a página aberta: o cartão, o número da aba e a lista mudam juntos, sem tirar o foco de onde está
  function watchAch(owner, h, reload) {
    const api = (root.boxshelf || {}).fork;
    if (!api || !api.onAchievementsChanged) return () => {};
    let timer = null;
    const off = api.onAchievementsChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const old = await owner.cache.get('ach'), now = await api.achievementsGame(owner.game.id); // só lê: atualizar aqui avisaria de novo, sem fim
          if (!h.isCurrent() || !now || (old && old.earned === now.earned && old.total === now.total)) return;
          owner.cache.set('ach', Promise.resolve(now));
          fillStage(owner, h);
          reload();
        } catch (e) { console.warn('[fork:console-game] conquistas:', e && e.message); }
      }, 300);
    });
    return () => { clearTimeout(timer); if (typeof off === 'function') off(); };
  }

  root.FORK_CONSOLE_GAME_OVERVIEW = Object.assign({ stageHtml, fillStage, watchAch, longDate, markTab }, TR);
  if (typeof module !== 'undefined' && module.exports) module.exports = Object.assign({ relDay, longDate, kickerParts, actionIds, panelData, tabsHtml, markTab, stageHtml }, TR);
})(typeof window !== 'undefined' ? window : globalThis);
