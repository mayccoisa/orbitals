'use strict';
// [FORK] Tema Console (fatia 4): perfil do jogo (D10, D11). Tela por cima, numa camada do motor de
// foco. Jogar existe só aqui. Abas Visão geral, Conquistas, Capturas e Saves trocadas por LB/RB;
// B fecha e devolve o foco a quem abriu. A casca (console.js) troca ctx.openDetails por open().
(function (root) {
  const DAY = 86400000;
  const TABS = [
    { id: 'overview', label: 'Visão geral' },
    { id: 'achievements', label: 'Conquistas' },
    { id: 'captures', label: 'Capturas' },
    { id: 'saves', label: 'Saves' }
  ];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const cssUrl = u => `url("${String(u).replace(/["\\\n]/g, c => '\\' + c)}")`;
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const home = () => root.FORK_CONSOLE_HOME || null;

  function fmtDuration(sec) {
    if (home() && home().fmtDuration) return home().fmtDuration(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  }
  function fmtWhen(ms) {
    if (home() && home().fmtWhen) return home().fmtWhen(ms);
    return ms ? new Date(ms).toLocaleDateString('pt-BR') : 'Nunca jogado';
  }
  const fmtDate = ms => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

  // LB/RB percorre as abas em ciclo (parte pura, testada).
  function cycleTab(current, delta) {
    const ids = TABS.map(t => t.id);
    const i = Math.max(0, ids.indexOf(current));
    return ids[(i + delta + ids.length) % ids.length];
  }

  // Acha o jogo no Cofre: pelo id, senão pelo título normalizado.
  function findVaultEntry(res, game) {
    const all = res ? [...(res.entries || []), ...(res.external || [])] : [];
    const want = normKey(game && game.title);
    return all.find(x => x && x.id === (game && game.id)) || (want ? all.find(x => x && normKey(x.title) === want) : null) || null;
  }

  let st = null;

  // A mesma ficha atende jogos locais e metadados enriquecidos da biblioteca.
  function gameInfo(game, shelf) {
    const i = game.info || {};
    const list = value => [...new Set((Array.isArray(value) ? value : String(value || '').split(/[;,]/)).map(x => String(x).trim()).filter(Boolean))];
    const facts = [['Plataforma', platName(shelf)], ['Lançamento', i.release || i.year], ['Desenvolvedora', i.dev], ['Publicadora', i.pub], ['Jogadores', i.players], ['Classificação', i.esrb]];
    const score = Number(i.metacritic), rating = Number(i.rating);
    if (score > 0 && score <= 100) facts.push(['Metacritic', `${score} / 100`]);
    else if (rating > 0 && rating <= 5) facts.push(['Avaliação', `${rating.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} / 5`]);
    return { description: String(i.overview || i.description || i.summary || i.desc || '').trim(), genres: list(i.genres), tags: list(i.tags), facts: facts.filter(x => x[1]) };
  }

  const heroOf = (ctx, g) => (g.art && (g.art.hero || g.art.front)) || (g.info && (g.info.bg || (g.info.shots && g.info.shots[0]))) || (ctx.getCoverUrl ? ctx.getCoverUrl(g) : '') || '';
  const platName = sh => (sh && (sh.name || sh.title || sh.id)) || '';

  const once = (key, fn) => {
    if (!st.cache.has(key)) st.cache.set(key, Promise.resolve().then(fn).catch(err => { console.warn('[fork:console-game]', key, err && err.message); return null; }));
    return st.cache.get(key);
  };

  function shellHtml() {
    const g = st.game;
    const info = gameInfo(g, st.shelf);
    const cover = st.ctx.getCoverUrl ? st.ctx.getCoverUrl(g) : '';
    const tabs = TABS.map(t => `<button type="button" id="fkg-tab-${t.id}" class="fkg-tab" role="tab" aria-controls="fkg-panel" data-gtab="${t.id}" data-fx data-fx-group="game-tabs" data-fx-id="gtab-${t.id}"
      data-fx-hints="ok:Abrir aba;lbrb:Trocar de aba;back:Fechar">${t.label}</button>`).join('');
    return `
      <div class="fkg-bg" aria-hidden="true"></div>
      <div class="fkg-scroll">
        <section class="fkg-hero">
          ${cover ? `<img class="fkg-cover" src="${esc(cover)}" alt="">` : ''}
          <div class="fkg-heading">
          <p class="fkg-meta">${esc(platName(st.shelf))}${g.info && (g.info.year || g.info.release) ? ' · ' + esc(g.info.year || g.info.release) : ''}</p>
          <h1 class="fkg-title" id="fkg-title">${esc(g.title)}</h1>
          <div class="fkg-tags">${info.genres.map(x => `<span>${esc(x)}</span>`).join('')}</div>
          <div class="fkg-actions">
            <button type="button" class="fkc-btn fkg-play" data-play data-fx data-fx-group="game-actions" data-fx-id="game-play" data-fx-default
              data-fx-hints="ok:Jogar;lbrb:Trocar de aba;back:Fechar">Jogar</button>
          </div>
          </div>
        </section>
        <nav class="fkg-tabs" role="tablist" aria-label="Seções do jogo">${tabs}</nav>
        <div class="fkg-panel" id="fkg-panel" role="tabpanel" aria-labelledby="fkg-tab-overview"></div>
      </div>`;
  }

  const item = (id, html, hints, cls) => `<div class="fkg-item${cls ? ' ' + cls : ''}" tabindex="-1" data-fx data-fx-group="game-panel" data-fx-id="${esc(id)}" data-fx-hints="${esc(hints || 'lbrb:Trocar de aba;back:Fechar')}">${html}</div>`;

  function setPanel(tabId, html, owner = st) {
    if (!st || st !== owner || st.tab !== tabId) return;
    const panel = st.el.querySelector('.fkg-panel');
    if (panel) panel.innerHTML = html;
    const open = panel && panel.querySelector('[data-open-saves]');
    if (open) open.addEventListener('click', () => { close(); if (root.FORK_HUB) root.FORK_HUB.openTool('saves'); });
  }

  function loadTab(tabId) {
    const owner = st;
    const api = forkApi();
    const g = st.game;
    const id = g.id;
    setPanel(tabId, '<p class="fkg-muted">Carregando</p>');
    if (tabId === 'overview') {
      renderOverview(owner);
      return;
    }
    if (!api) { setPanel(tabId, '<p class="fkg-muted">Indisponível nesta versão do app.</p>'); return; }
    if (false) {
      once('act', () => api.activityByGame && api.activityByGame(id)).then(d => {
        const stat = (st && st.ctx.getGameStats && st.ctx.getGameStats() || {})[id] || {};
        const total = (d && d.totalSec) || stat.totalSec || 0;
        const sessions = (d && d.sessions) || stat.sessions || 0;
        const recent = (d && Array.isArray(d.recentSessions)) ? d.recentSessions.slice(0, 6) : [];
        const week = recent.length ? (d.recentSessions || []).filter(x => (x.endedAt || x.startedAt || 0) >= Date.now() - 7 * DAY).reduce((n, x) => n + (x.durationSec || 0), 0) : 0;
        const desc = g.info && (g.info.description || g.info.summary || g.info.desc);
        const stats = `<div class="fkg-stats">
          ${item('ov-total', `<p class="fkg-big">${esc(total ? fmtDuration(total) : '0 min')}</p><p class="fkg-muted">jogadas no total</p>`)}
          ${item('ov-sessions', `<p class="fkg-big">${sessions}</p><p class="fkg-muted">${sessions === 1 ? 'sessão' : 'sessões'}</p>`)}
          ${item('ov-week', `<p class="fkg-big">${esc(fmtDuration(week))}</p><p class="fkg-muted">nos últimos 7 dias</p>`)}
          ${item('ov-last', `<p class="fkg-big">${esc(fmtWhen(stat.lastMs || (recent[0] && recent[0].endedAt) || 0))}</p><p class="fkg-muted">última sessão</p>`)}
        </div>`;
        const list = recent.length
          ? `<h2 class="fkg-h2">Sessões recentes</h2><ul class="fkg-list">${recent.map((x, i) => `<li>${item('ov-s' + i, `<span>${esc(fmtDate(x.startedAt || x.endedAt))}</span><span class="fkg-muted">${esc(fmtDuration(x.durationSec))}</span>`, null, 'fkg-row')}</li>`).join('')}</ul>`
          : '<p class="fkg-muted">Nenhuma sessão registrada ainda.</p>';
        setPanel('overview', stats + (desc ? `<p class="fkg-desc">${esc(String(desc).slice(0, 600))}</p>` : '') + list);
      });
    } else if (tabId === 'achievements') {
      once('ach', () => api.achievementsGame && api.achievementsGame(id)).then(d => {
        if (st !== owner) return;
        if (!d || !d.total) { setPanel('achievements', '<p class="fkg-muted">Este jogo não tem conquistas nesta fonte.</p>'); return; }
        const pct = Math.min(100, Math.floor((d.earned || 0) / d.total * 100));
        const rows = (d.achievements || []).map((a, i) => item('ach-' + i, `
          ${a.icon ? `<img class="fkg-ach-icon" src="${esc(a.icon)}" alt="" loading="lazy" decoding="async">` : '<span class="fkg-ach-icon" aria-hidden="true"></span>'}
          <span class="fkg-ach-text"><span class="fkg-ach-name">${esc(a.name)}</span><span class="fkg-muted">${esc(a.description || '')}</span></span>
          <span class="fkg-ach-state${a.unlocked ? ' on' : ''}">${a.unlocked ? esc(a.unlockedAt ? fmtDate(a.unlockedAt) : 'Desbloqueada') : 'Bloqueada'}</span>`, null, 'fkg-ach')).join('');
        const more = (d.count || 0) > (d.achievements || []).length ? `<p class="fkg-muted">Mais ${(d.count - d.achievements.length)} no Perfil, aba Conquistas.</p>` : '';
        setPanel('achievements', `<div class="fkg-sum"><p class="fkg-big">${pct}%</p><div class="fkg-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Conquistas"><span style="width:${pct}%"></span></div><p class="fkg-muted">${d.earned || 0} de ${d.total}</p></div><div class="fkg-achs">${rows}</div>${more}`);
      });
    } else if (tabId === 'captures') {
      once('cap', () => api.capturesGallery && api.capturesGallery({ game: g.title, pageSize: 24 })).then(d => {
        if (st !== owner) return;
        const items = (d && Array.isArray(d.items)) ? d.items : [];
        const total = (d && Number(d.totalFiltered)) || items.length;
        if (!total) { setPanel('captures', '<p class="fkg-muted">Nenhuma captura deste jogo. Use Capturar no Guia durante o jogo.</p>'); return; }
        const thumbs = items.map((c, i) => item('cap-' + i, `<img src="${esc(c.thumbUrl || c.url)}" alt="Captura ${i + 1}" loading="lazy" decoding="async">`, null, 'fkg-shot')).join('');
        setPanel('captures', `<p class="fkg-muted">${total} ${total === 1 ? 'captura' : 'capturas'}${total > items.length ? `, mostrando as ${items.length} mais recentes` : ''}</p><div class="fkg-shots">${thumbs}</div>`);
      });
    } else if (tabId === 'saves') {
      once('vault', () => api.saveVaultList && api.saveVaultList({ force: false })).then(res => {
        if (st !== owner) return;
        const hit = findVaultEntry(res, g);
        const openBtn = `<button type="button" class="fkc-btn" data-open-saves data-fx data-fx-group="game-panel" data-fx-id="open-saves" data-fx-hints="ok:Abrir o Cofre;lbrb:Trocar de aba;back:Fechar">Abrir o Cofre de saves</button>`;
        if (!hit) { setPanel('saves', `<p class="fkg-muted">Este jogo ainda não está no Cofre de saves.</p>${openBtn}`); return; }
        const snaps = (hit.snapshots || []).slice(0, 12);
        const rows = snaps.length
          ? `<ul class="fkg-list">${snaps.map((s, i) => `<li>${item('save-' + i, `<span>${esc(fmtDate(s.createdAt))}</span><span class="fkg-muted">${esc(s.label || s.note || (i === 0 ? 'Cópia mais recente' : 'Cópia'))}</span>`, null, 'fkg-row')}</li>`).join('')}</ul>`
          : '<p class="fkg-muted">Nenhuma cópia guardada ainda.</p>';
        setPanel('saves', `<p class="fkg-muted">${(hit.snapshots || []).length} ${(hit.snapshots || []).length === 1 ? 'cópia' : 'cópias'} no Cofre</p>${rows}${openBtn}`);
      });
    }
  }

  function setTab(id, keepFocus) {
    st.tab = TABS.some(t => t.id === id) ? id : 'overview';
    st.el.querySelectorAll('[data-gtab]').forEach(b => {
      const on = b.getAttribute('data-gtab') === st.tab;
      b.classList.toggle('sel', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    loadTab(st.tab);
    st.el.querySelector('.fkg-panel').setAttribute('aria-labelledby', 'fkg-tab-' + st.tab);
    if (!keepFocus) st.engine.focus(st.el.querySelector(`[data-gtab="${st.tab}"]`));
  }

  function play() {
    if (!st) return;
    const { game, shelf, ctx } = st;
    close();
    if (ctx.launchGame) ctx.launchGame(game, shelf);
  }

  // O que a camada usa; o resto (direções e A) vira foco espacial ou clique no motor.
  function onAction(act) {
    if (!st) return false;
    if (act === 'lb' || act === 'rb') { setTab(cycleTab(st.tab, act === 'rb' ? 1 : -1)); return true; }
    if (act === 'back') { close(); return true; }
    if (act === 'lt' || act === 'rt' || act === 'x' || act === 'y' || act === 'view') return true;
    return false;
  }

  function open(game, shelf, ctx, engine, mountEl) {
    if (!game || !engine || !mountEl) return false;
    if (st) close(true);
    const el = root.document.createElement('section');
    el.className = 'fkg';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'fkg-title');
    el.setAttribute('data-fx-hints', 'lbrb:Trocar de aba;back:Fechar');
    st = { game, shelf, ctx, engine, el, tab: 'overview', cache: new Map(), opener: engine.focused() };
    el.innerHTML = shellHtml();
    const hero = heroOf(ctx, game);
    if (hero) el.querySelector('.fkg-bg').style.backgroundImage = cssUrl(hero);
    el.querySelector('[data-play]').addEventListener('click', play);
    el.querySelectorAll('[data-gtab]').forEach(b => b.addEventListener('click', () => setTab(b.getAttribute('data-gtab'))));
    mountEl.appendChild(el);
    engine.pushLayer(el, onAction, 'game');
    setTab('overview', true);
    engine.focus(el.querySelector('[data-play]'), 'restore');
    if (ctx.playSfx) ctx.playSfx('open');
    return true;
  }

  function close(silent) {
    if (!st) return;
    const { el, engine, opener, ctx } = st;
    st = null;
    engine.popLayer(el);
    el.remove();
    if (opener && opener.isConnected) engine.focus(opener, 'restore');
    if (!silent && ctx.playSfx) ctx.playSfx('back');
  }

  const api = { open, close, onAction, cycleTab, findVaultEntry, gameInfo, TABS, isOpen: () => !!st, getTab: () => (st ? st.tab : null) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_GAME = api;
})(typeof window !== 'undefined' ? window : globalThis);
