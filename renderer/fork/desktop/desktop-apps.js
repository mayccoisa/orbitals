'use strict';
// [FORK] Seção Apps dedicada no Modo Desktop (fora da Biblioteca, no menu lateral).
// Reutiliza FORK_APPS_RULES (todos os apps + programas instalados), web-apps (com vídeo no canto e tracking de sessão)
// e mostra o tempo de uso de cada app lido do app-usage (fork:activity:apps).
(function (root) {
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : k);
  const esc = v => (root.FORK_ESC ? root.FORK_ESC(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (root.boxshelf && root.boxshelf.fork) || {};
  const os = () => (root.boxshelf && root.boxshelf.platform && root.boxshelf.platform.os) || 'windows';
  const R = () => root.FORK_APPS_RULES;
  const svg = d => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const ART = {
    youtube: svg('<rect x="5" y="9" width="38" height="26" rx="6"/><path d="m20.5 16.5 10 5.5-10 5.5zM17 41h14"/>'),
    ytmusic: svg('<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="9"/><path d="m22 20.5 6 3.5-6 3.5z"/>'),
    netflix: svg('<rect x="5" y="9" width="38" height="25" rx="4"/><path d="M16 41h16M20 16.5v10M28 16.5v10M20 16.5l8 10"/>'),
    prime: svg('<path d="M6 14h36v7a4 4 0 0 0 0 8v7H6v-7a4 4 0 0 0 0-8z"/><path d="m21 19.5 9 5.5-9 5.5z"/>'),
    disney: svg('<path d="M9 41V22l5-5 5 5v19M29 41V22l5-5 5 5v19M19 41V15l5-8 5 8v26M5 41h38"/><path d="M22 41v-7a2 2 0 0 1 4 0v7"/>'),
    crunchyroll: svg('<path d="M24 6a18 18 0 1 0 18 18"/><path d="M24 15a9 9 0 1 0 9 9"/><path d="m36 5 1.8 4.2L42 11l-4.2 1.8L36 17l-1.8-4.2L30 11l4.2-1.8z"/>'),
    browser: svg('<circle cx="24" cy="24" r="18"/><path d="M6 24h36M24 6c6 5 8 11 8 18s-2 13-8 18c-6-5-8-11-8-18s2-13 8-18z"/>'),
    stremio: svg('<path d="M6 19h36v20a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM6 19l2-9 34-3 0 6zM16 9.5l-3 9M27 8.5l-3 9M37 7.7l-3 9"/><path d="m21 26 8 4.5-8 4.5z"/>'),
    music: svg('<path d="M7 30v-6a17 17 0 0 1 34 0v6"/><rect x="5" y="28" width="9" height="13" rx="4"/><rect x="34" y="28" width="9" height="13" rx="4"/>'),
    discord: svg('<path d="M6 10h26a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H17l-8 7v-7a4 4 0 0 1-3-4z"/><path d="M41 18a4 4 0 0 1 2 3.5v11a4 4 0 0 1-3 4v5l-6-5h-9M14 20h.01M21 20h.01M28 20h.01"/>'),
    files: svg('<path d="M5 14a4 4 0 0 1 4-4h9l4 5h17a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M5 21h38"/>'),
    program: svg('<rect x="6" y="8" width="36" height="32" rx="5"/><path d="M6 17h36M13 12.5h.01M18 12.5h.01"/>')
  };

  const STREAMING_IDS = new Set(['youtube', 'netflix', 'prime', 'disney', 'crunchyroll', 'stremio']);
  const SOCIAL_IDS = new Set(['ytmusic', 'music', 'discord']);
  const TOOLS_IDS = new Set(['browser', 'files']);

  function fmtDur(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s ? `${s}s` : '';
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return h ? `${h}h ${String(rm).padStart(2, '0')}m` : `${m} min`;
  }

  function categoryOf(a) {
    if (!a) return 'tools';
    if (a.kind === 'program') return 'programs';
    if (STREAMING_IDS.has(a.id)) return 'streaming';
    if (SOCIAL_IDS.has(a.id)) return 'social';
    if (TOOLS_IDS.has(a.id)) return 'tools';
    return 'tools';
  }

  let st = null; // { host, ctx, opts, view: 'home'|'browser'|'files'|'music', filter, list, usageMap, totalSec, trackedId, browserFavs, filesPath, filesRoots, filesItems }
  let saved = null; // preserva sub-tela se recomp-hub redesenhar #rcMain em segundo plano
  let web = null; // { app, url, el, state }
  let offWeb = null;
  let onKeyDown = null;

  function trackLocal(id) {
    if (!st) return;
    const prev = st.trackedId || '';
    if (prev === id) return;
    const f = api();
    if (prev && typeof f.activityAppTrack === 'function') {
      Promise.resolve(f.activityAppTrack(prev, false)).catch(e => console.warn('[fork:desktop-apps] track stop:', e.message));
    }
    st.trackedId = id || '';
    if (id && typeof f.activityAppTrack === 'function') {
      Promise.resolve(f.activityAppTrack(id, true)).catch(e => console.warn('[fork:desktop-apps] track start:', e.message));
    }
  }

  async function loadUsage() {
    if (!st) return;
    const f = api();
    if (typeof f.activityApps !== 'function') return;
    try {
      const r = await f.activityApps();
      const data = (r && r.data) || r || {};
      const map = new Map();
      for (const a of (Array.isArray(data.apps) ? data.apps : [])) {
        if (a && a.id) map.set(a.id, a);
      }
      if (!st) return;
      st.usageMap = map;
      st.totalSec = Number(data.totalSec) || 0;
      if (st.view === 'home') draw();
    } catch (e) {
      console.warn('[fork:desktop-apps] activityApps:', e.message);
    }
  }

  function installedFor(a) {
    if (!st || !R()) return null;
    return R().installedApps(st.ctx.getShelves()).find(p => p.appId === a.id) || null;
  }

  function runProgram(p) {
    if (st && st.ctx && st.ctx.launchGame && p) st.ctx.launchGame(p.game, p.shelf);
  }

  // ---- Camada de app web aberto por cima da janela ----
  function webBarHtml(a) {
    return `<div class="fkda-web-bar">
      <div class="fkda-web-bar-left">
        <button type="button" class="fkda-btn fkda-web-bar-btn" data-dweb="back">← ${t('Voltar')}</button>
        <span class="fkda-web-bar-title">${esc(a.name)}</span>
      </div>
      <div class="fkda-web-bar-acts">
        ${a.corner ? `<button type="button" class="fkda-btn fkda-web-bar-btn" data-dweb="corner">${t('Vídeo no canto')}</button>` : ''}
        <button type="button" class="fkda-btn fkda-web-bar-btn" data-dweb="back">${t('Fechar')}</button>
      </div>
    </div>`;
  }

  function webBoxHtml(a, state, msg) {
    const ico = ART[a.id] || ART.program;
    const acts = state === 'error'
      ? `<div class="fkda-web-acts"><button type="button" class="fkda-btn primary" data-dweb="retry">${t('Tentar de novo')}</button><button type="button" class="fkda-btn" data-dweb="back">${t('Voltar')}</button></div>`
      : state === 'note'
        ? `<div class="fkda-web-acts"><button type="button" class="fkda-btn primary" data-dweb="force">${t('Abrir assim mesmo')}</button><button type="button" class="fkda-btn" data-dweb="back">${t('Voltar')}</button></div>`
        : `<div class="fkda-web-acts">${a.corner ? `<button type="button" class="fkda-btn" data-dweb="corner">${t('Vídeo no canto')}</button>` : ''}<button type="button" class="fkda-btn" data-dweb="back">${t('Fechar (Esc)')}</button></div>`;
    return `${webBarHtml(a)}<div class="fkda-web-stage"><div class="fkda-web-box"><div class="fkda-ico">${ico}</div><h2>${esc(a.name)}</h2><p role="status">${esc(msg || t('Abrindo…'))}</p>${acts}</div></div>`;
  }

  function leaveWeb() {
    if (!web) return;
    const cur = web;
    web = null;
    if (onKeyDown) { root.removeEventListener('keydown', onKeyDown, true); onKeyDown = null; }
    if (cur.el) cur.el.remove();
    loadUsage();
  }

  function closeWeb() {
    if (!web) return;
    leaveWeb();
    const f = api();
    if (typeof f.webClose === 'function') Promise.resolve(f.webClose()).catch(e => console.warn('[fork:desktop-apps] webClose:', e.message));
  }

  function openWeb(a, url) {
    closeWeb();
    const el = document.createElement('div');
    el.className = 'fkda-web-overlay';
    el.innerHTML = webBoxHtml(a, 'loading');
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-dweb]');
      if (!b || !web || web.el !== el) return;
      const act = b.dataset.dweb;
      if (act === 'back') closeWeb();
      else if (act === 'corner') {
        const f = api();
        if (typeof f.webCorner === 'function') Promise.resolve(f.webCorner()).catch(e => console.warn('[fork:desktop-apps] webCorner:', e.message));
      } else loadWeb(act === 'force');
    });
    document.body.appendChild(el);
    web = { app: a, url, el, state: 'loading' };
    onKeyDown = ev => {
      if (!web) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeWeb(); }
    };
    root.addEventListener('keydown', onKeyDown, true);
    loadWeb(false);
  }

  function loadWeb(force) {
    const me = web;
    if (!me) return;
    me.state = 'loading';
    me.el.innerHTML = webBoxHtml(me.app, 'loading');
    const f = api();
    if (typeof f.webOpen !== 'function') {
      me.state = 'error';
      me.el.innerHTML = webBoxHtml(me.app, 'error', t('Apps na tela indisponíveis neste ambiente.'));
      return;
    }
    Promise.resolve(f.webOpen(me.app.id, !!force, me.url, true)).then(r => {
      if (web === me && !(r && r.ok) && !(r && r.closed)) {
        me.state = 'error';
        me.el.innerHTML = webBoxHtml(me.app, 'error', (r && r.error) || t('Não abriu. Confira a internet e tente de novo.'));
      }
    }, e => {
      if (web === me) {
        me.state = 'error';
        me.el.innerHTML = webBoxHtml(me.app, 'error', (e && e.message) || t('Não abriu.'));
      }
    });
  }

  async function answerWeb(q) {
    const me = web;
    const f = api();
    if (!me || !q) return;
    if (typeof f.webVisible === 'function') Promise.resolve(f.webVisible(false)).catch(() => {});
    let yes = false;
    try {
      if (root.FORK_CONFIRM && typeof root.FORK_CONFIRM.ask === 'function') {
        const size = q.bytes && root.FORK_FILES_RULES ? root.FORK_FILES_RULES.fmtSize(q.bytes) : '';
        yes = q.kind === 'baixar'
          ? await root.FORK_CONFIRM.ask({ title: t('Baixar este arquivo?'), item: q.text, text: [q.from, size].filter(Boolean).join(' · '), note: t('Ele vai para a pasta Downloads. Baixe só de sites em que você confia.'), action: t('Baixar'), danger: false })
          : await root.FORK_CONFIRM.ask({ title: t('A página pergunta'), text: q.text, action: t('Confirmar'), danger: false });
      }
    } finally {
      if (web === me && typeof f.webVisible === 'function') Promise.resolve(f.webVisible(true)).catch(() => {});
    }
    if (web === me && typeof f.webAnswer === 'function') f.webAnswer(q.n, yes);
  }

  function onWebChanged(p) {
    if (!web || !p || p.id !== web.app.id) return;
    if (p.state === 'closed' || p.state === 'corner') leaveWeb();
    else if (p.state === 'error') {
      web.state = 'error';
      web.el.innerHTML = webBoxHtml(web.app, 'error', p.message || t('Não abriu.'));
    } else if (p.state === 'note') {
      web.state = 'note';
      web.el.innerHTML = webBoxHtml(web.app, 'note', p.message);
    } else if (p.state === 'ask') {
      answerWeb(p.ask || {});
    } else if (p.state === 'ready') {
      web.state = 'ready';
    }
  }

  // ---- Sub-telas: Navegador, Arquivos, Música/Discord ----
  async function openBrowserView() {
    if (!st) return;
    st.view = 'browser';
    trackLocal('');
    draw();
    const f = api();
    try {
      const r = typeof f.webBrowser === 'function' ? await f.webBrowser() : null;
      if (st && st.view === 'browser') {
        st.browserFavs = (r && Array.isArray(r.favorites)) ? r.favorites : [];
        draw();
      }
    } catch (e) {
      console.warn('[fork:desktop-apps] webBrowser:', e.message);
    }
  }

  async function openFilesView(dir = '') {
    if (!st) return;
    st.view = 'files';
    trackLocal('files');
    draw();
    const f = api();
    try {
      if (!dir) {
        const r = typeof f.filesPlaces === 'function' ? await f.filesPlaces() : null;
        if (st && st.view === 'files') {
          const list = r && typeof r === 'object'
            ? [...(Array.isArray(r.quick) ? r.quick : []), ...(Array.isArray(r.drives) ? r.drives : []), ...(Array.isArray(r.favorites) ? r.favorites : [])]
            : [];
          st.filesPath = '';
          st.filesRoots = list;
          st.filesItems = [];
          draw();
        }
      } else {
        const r = typeof f.filesList === 'function' ? await f.filesList(dir) : null;
        if (st && st.view === 'files') {
          st.filesPath = (r && (r.dir || r.path)) || dir;
          st.filesItems = (r && (Array.isArray(r.entries) ? r.entries : (Array.isArray(r.items) ? r.items : []))) || [];
          draw();
        }
      }
    } catch (e) {
      console.warn('[fork:desktop-apps] files:', e.message);
    }
  }

  function openMusicView(tab) {
    if (!st) return;
    st.view = 'music';
    st.musicTab = tab || '';
    trackLocal(tab === 'discord' ? 'discord' : 'music');
    draw();
    const mountEl = st.host.querySelector('#fkdaMusicHost');
    if (mountEl && root.FORK_MUSIC_HUB && typeof root.FORK_MUSIC_HUB.mount === 'function') {
      root.FORK_MUSIC_HUB.mount(mountEl, { consoleMode: false, tab: tab || undefined });
    }
  }

  function backToHome() {
    if (!st) return;
    if (st.view === 'music' && root.FORK_MUSIC_HUB && root.FORK_MUSIC_HUB.unmount) {
      root.FORK_MUSIC_HUB.unmount();
    }
    trackLocal('');
    st.view = 'home';
    draw();
    loadUsage();
  }

  function openApp(id, mode = 'default') {
    if (!st) return;
    const a = st.list.find(x => x.id === id);
    if (!a) return;
    if (mode === 'program') {
      const p = installedFor(a);
      if (p) { runProgram(p); return; }
    }
    if (a.kind === 'web') openWeb(a);
    else if (a.kind === 'browser') openBrowserView();
    else if (a.kind === 'files') openFilesView('');
    else if (a.kind === 'music') openMusicView(a.tab || '');
    else if (a.kind === 'program') runProgram(a);
  }

  // ---- Renderização ----
  function renderHome() {
    const filters = [
      { id: 'all', label: t('Todos') },
      { id: 'streaming', label: t('Streaming') },
      { id: 'social', label: t('Música e Social') },
      { id: 'tools', label: t('Ferramentas') },
      ...(st.list.some(a => a.kind === 'program') ? [{ id: 'programs', label: t('Programas') }] : [])
    ];
    const shown = st.filter === 'all' ? st.list : st.list.filter(a => categoryOf(a) === st.filter);
    const totalFmt = fmtDur(st.totalSec);

    st.host.innerHTML = `
      <div class="fkda-wrap">
        <header class="fkda-head">
          <div class="fkda-head-copy">
            <h1>${t('Apps')}</h1>
            <p>${t('Streaming, música, navegador, arquivos e programas com acompanhamento de sessões.')}</p>
          </div>
          <div class="fkda-usage-pill" data-apps-usage-summary>
            <span>${t('Tempo em Apps')}: <strong>${esc(totalFmt || t('0 min'))}</strong></span>
            <button type="button" class="fkda-link-btn" data-fkda-act="activity">${t('Ver em Atividade')}</button>
          </div>
        </header>

        <div class="fkda-filters" role="tablist" aria-label="${t('Filtrar apps')}">
          ${filters.map(f => `<button type="button" class="fkda-pill${st.filter === f.id ? ' active' : ''}" data-fkda-filter="${f.id}">${esc(f.label)}</button>`).join('')}
        </div>

        <div class="fkda-grid" role="list" aria-label="${t('Lista de Apps')}">
          ${shown.map(a => {
            const cls = a.kind === 'program' ? 'program' : a.id;
            const prog = a.kind === 'web' ? installedFor(a) : null;
            const u = st.usageMap.get(a.appId || a.id);
            const usedStr = u && u.totalSec ? fmtDur(u.totalSec) : '';
            return `
              <article class="fkda-card a-${esc(cls)}" data-fkda-card="${esc(a.id)}" role="listitem">
                <div class="fkda-card-top">
                  <div class="fkda-ico">${a.icon ? `<img src="${esc(a.icon)}" alt="" decoding="async">` : (ART[cls] || ART.program)}</div>
                  <div class="fkda-badges">
                    ${usedStr ? `<span class="fkda-badge is-time" data-fkda-time="${esc(a.id)}">${esc(usedStr)}</span>` : ''}
                    ${a.corner ? `<span class="fkda-badge">${t('Vídeo no canto')}</span>` : ''}
                  </div>
                </div>
                <div class="fkda-card-body">
                  <h3>${esc(a.name)}</h3>
                  <p>${esc(a.text)}</p>
                </div>
                <div class="fkda-card-acts">
                  <button type="button" class="fkda-btn primary" data-fkda-open="${esc(a.id)}">${a.kind === 'web' && prog ? t('Abrir aqui na tela') : t('Abrir')}</button>
                  ${prog ? `<button type="button" class="fkda-btn" data-fkda-prog="${esc(a.id)}">${t('Abrir programa instalado')}</button>` : ''}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `;

    st.host.querySelectorAll('[data-fkda-filter]').forEach(b => {
      b.addEventListener('click', () => { st.filter = b.dataset.fkdaFilter; draw(); });
    });
    const actBtn = st.host.querySelector('[data-fkda-act="activity"]');
    if (actBtn) {
      actBtn.addEventListener('click', () => {
        if (st && st.opts && typeof st.opts.onNavigate === 'function') st.opts.onNavigate('activity');
        else {
          const navBtn = document.querySelector('.rc-side [data-nav="activity"]');
          if (navBtn) navBtn.click();
        }
      });
    }
    st.host.querySelectorAll('[data-fkda-open]').forEach(b => {
      b.addEventListener('click', ev => { ev.stopPropagation(); openApp(b.dataset.fkdaOpen, 'default'); });
    });
    st.host.querySelectorAll('[data-fkda-prog]').forEach(b => {
      b.addEventListener('click', ev => { ev.stopPropagation(); openApp(b.dataset.fkdaProg, 'program'); });
    });
    st.host.querySelectorAll('[data-fkda-card]').forEach(c => {
      c.addEventListener('click', () => openApp(c.dataset.fkdaCard, 'default'));
    });
  }

  function renderBrowser() {
    const favs = st.browserFavs || [];
    st.host.innerHTML = `
      <div class="fkda-wrap">
        <div class="fkda-subbar">
          <div class="fkda-subbar-left">
            <button type="button" class="fkda-btn" data-fkda-back="1">← ${t('Apps')}</button>
            <h2>${t('Navegador')}</h2>
          </div>
        </div>
        <form class="fkda-browser-form" id="fkdaBrowserForm">
          <input type="text" class="fkda-input" id="fkdaBrowserUrl" placeholder="${t('Digite um endereço ou termo para buscar…')}">
          <button type="submit" class="fkda-btn primary">${t('Abrir')}</button>
        </form>
        <div class="fkda-list">
          ${favs.length ? favs.map(fv => `
            <div class="fkda-list-row">
              <div class="fkda-list-main" data-fkda-fav="${esc(fv.url)}">
                <div class="fkda-list-title">${esc(fv.title || fv.url)}</div>
                <div class="fkda-list-sub">${esc(fv.url)}</div>
              </div>
              <button type="button" class="fkda-btn" data-fkda-fav="${esc(fv.url)}">${t('Abrir')}</button>
            </div>
          `).join('') : `<p style="color:#94a3b8;font-size:13.5px">${t('Nenhum favorito salvo ainda. Digite um endereço acima para navegar.')}</p>`}
        </div>
      </div>
    `;
    st.host.querySelector('[data-fkda-back]').addEventListener('click', backToHome);
    st.host.querySelector('#fkdaBrowserForm').addEventListener('submit', ev => {
      ev.preventDefault();
      const val = (st.host.querySelector('#fkdaBrowserUrl').value || '').trim();
      if (!val) return;
      const br = st.list.find(a => a.id === 'browser');
      if (br) openWeb(br, val);
    });
    st.host.querySelectorAll('[data-fkda-fav]').forEach(el => {
      el.addEventListener('click', () => {
        const br = st.list.find(a => a.id === 'browser');
        if (br) openWeb(br, el.dataset.fkdaFav);
      });
    });
  }

  function renderFiles() {
    const inDir = !!st.filesPath;
    const rows = inDir ? (st.filesItems || []) : (st.filesRoots || []);
    st.host.innerHTML = `
      <div class="fkda-wrap">
        <div class="fkda-subbar">
          <div class="fkda-subbar-left">
            <button type="button" class="fkda-btn" data-fkda-back="1">← ${t('Apps')}</button>
            ${inDir ? `<button type="button" class="fkda-btn" data-fkda-up="1">${t('Pastas')}</button>` : ''}
            <h2>${inDir ? esc(st.filesPath) : t('Arquivos')}</h2>
          </div>
        </div>
        <div class="fkda-list">
          ${rows.length ? rows.map(it => {
            const p = it.path || it;
            const label = it.name || it.label || p;
            const isDir = !inDir || !!it.dir || !!it.isDir;
            return `
              <div class="fkda-list-row">
                <div class="fkda-list-main" data-fkda-fpath="${esc(p)}" data-fkda-fdir="${isDir ? '1' : '0'}">
                  <div class="fkda-list-title">${isDir ? '📁 ' : '📄 '}${esc(label)}</div>
                  ${it.path && it.name ? `<div class="fkda-list-sub">${esc(it.path)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('') : `<p style="color:#94a3b8;font-size:13.5px">${t('Pasta vazia.')}</p>`}
        </div>
      </div>
    `;
    st.host.querySelector('[data-fkda-back]').addEventListener('click', backToHome);
    const up = st.host.querySelector('[data-fkda-up]');
    if (up) up.addEventListener('click', () => openFilesView(''));
    st.host.querySelectorAll('[data-fkda-fpath]').forEach(el => {
      el.addEventListener('click', () => {
        const p = el.dataset.fkdaFpath;
        if (el.dataset.fkdaFdir === '1') openFilesView(p);
        else if (typeof api().filesOpen === 'function') {
          Promise.resolve(api().filesOpen(p)).catch(e => console.warn('[fork:desktop-apps] filesOpen:', e.message));
        }
      });
    });
  }

  function renderMusic() {
    st.host.innerHTML = `
      <div class="fkda-wrap">
        <div class="fkda-subbar">
          <div class="fkda-subbar-left">
            <button type="button" class="fkda-btn" data-fkda-back="1">← ${t('Apps')}</button>
            <h2>${st.musicTab === 'discord' ? 'Discord' : t('Música')}</h2>
          </div>
        </div>
        <div id="fkdaMusicHost"></div>
      </div>
    `;
    st.host.querySelector('[data-fkda-back]').addEventListener('click', backToHome);
  }

  function draw() {
    if (!st || !st.host || !st.host.isConnected) return;
    if (st.view === 'browser') renderBrowser();
    else if (st.view === 'files') renderFiles();
    else if (st.view === 'music') renderMusic();
    else renderHome();
  }

  function mount(host, ctx, opts = {}) {
    const prev = saved;
    const keepWeb = !!web;
    unmount(keepWeb);
    const list = R() ? R().tiles(ctx && ctx.getShelves ? ctx.getShelves() : [], os()) : [];
    st = {
      host, ctx, opts,
      view: 'home',
      filter: (prev && prev.filter) || 'all',
      list,
      usageMap: new Map(),
      totalSec: 0,
      trackedId: '',
      browserFavs: [],
      filesPath: '',
      filesRoots: [],
      filesItems: []
    };
    const f = api();
    if (typeof f.onWebChanged === 'function') offWeb = f.onWebChanged(onWebChanged);
    draw();
    loadUsage();
    if (opts && opts.tab) openMusicView(opts.tab);
    else if (opts && opts.app) openApp(opts.app);
    else if (prev && prev.view === 'browser') openBrowserView();
    else if (prev && prev.view === 'files') openFilesView(prev.filesPath || '');
    else if (prev && prev.view === 'music') openMusicView(prev.musicTab || '');
  }

  function unmount(keep = false) {
    if (keep && st) saved = { view: st.view, musicTab: st.musicTab || '', filter: st.filter || 'all', filesPath: st.filesPath || '' };
    else saved = null;
    if (!keep) closeWeb();
    if (offWeb) { try { offWeb(); } catch (e) { console.warn('[fork:desktop-apps] offWeb:', e.message); } offWeb = null; }
    if (st) {
      if (st.view === 'music' && root.FORK_MUSIC_HUB && root.FORK_MUSIC_HUB.unmount) {
        root.FORK_MUSIC_HUB.unmount();
      }
      trackLocal('');
      st = null;
    }
  }

  function isMountedIn(host) {
    return !!(st && st.host === host && host && host.isConnected);
  }

  function hasActiveWeb() {
    return !!web;
  }

  root.FORK_DESKTOP_APPS = { mount, unmount, isMountedIn, hasActiveWeb, categoryOf, fmtDur };
})(typeof window !== 'undefined' ? window : globalThis);
