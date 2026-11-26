'use strict';
// [FORK] Página nativa de Música (YouTube Music em WebContentsView + Spotify Web API/Connect).
// Segue guia.md (tokens --fkc-*, peso máximo 600, tabular-nums, foco espacial FORK_FOCUS e LT/RT).
(function (root) {
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const ICON_MUSIC = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';

  const TABS = [
    { id: 'ytmusic', label: 'YouTube Music' },
    { id: 'spotify', label: 'Spotify' },
    { id: 'config', label: 'Configurações' }
  ];

  let hubState = {
    ytMusic: { running: false, visible: false },
    spotify: { hasClientId: false, clientId: '', connected: false, authPending: false, redirectUri: 'http://127.0.0.1:43821/callback', profile: null }
  };
  let spData = { connected: false, playback: null, devices: [], playlists: [], savedTracks: [], profile: null };
  let spSearch = { query: '', tracks: [], playlists: [], loading: false };

  let hostEl = null;
  let pageEngine = null;
  let isConsoleMode = false;
  let activeTab = 'ytmusic';
  let statusMsg = '';
  let resizeObs = null;
  let winResizeHandler = null;
  let modalWatchObs = null;
  let pollTimer = null;
  let initialized = false;

  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const glyph = btn => (root.FORK_CONSOLE && root.FORK_CONSOLE.glyph ? root.FORK_CONSOLE.glyph(btn) : '');

  function fmtMs(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function hasOverlayBlockingYt() {
    if (document.querySelector('.fk-modal-backdrop')) return true;
    if (document.querySelector('.fkc-notif-backdrop, .fkc-search-backdrop, .fkc-game-backdrop')) return true;
    return false;
  }

  function syncYtViewBounds() {
    const a = api();
    if (!a || !hostEl || activeTab !== 'ytmusic') return;
    const stage = hostEl.querySelector('#fkmYtStage');
    if (!stage || hasOverlayBlockingYt()) {
      a.musicYtHide && a.musicYtHide().catch(() => {});
      return;
    }
    const r = stage.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) {
      a.musicYtHide && a.musicYtHide().catch(() => {});
      return;
    }
    const bounds = { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    if (!hubState.ytMusic.visible) {
      a.musicYtShow && a.musicYtShow(bounds).then(res => { if (res && res.state) hubState = res.state; }).catch(() => {});
    } else {
      a.musicYtBounds && a.musicYtBounds(bounds).catch(() => {});
    }
  }

  function hideYtViewOnly() {
    const a = api();
    if (a && a.musicYtHide) {
      a.musicYtHide().then(res => { if (res && res.state) hubState = res.state; }).catch(() => {});
    }
  }

  function syncToolbarButtons() {
    const active = !!(hubState.ytMusic && hubState.ytMusic.running) || !!(spData && spData.playback && spData.playback.playing);
    document.querySelectorAll('[data-fk-music-btn]').forEach(btn => {
      btn.classList.toggle('has-active-music', active);
      btn.title = active ? 'Música · Reprodução em segundo plano' : 'Música · YouTube Music e Spotify';
    });
  }

  async function loadSpotifyOverview() {
    const a = api();
    if (!a || !a.musicSpotifyOverview) return;
    if (!hubState.spotify.connected) return;
    try {
      spData = await a.musicSpotifyOverview();
      syncToolbarButtons();
      if (hostEl && activeTab === 'spotify') renderPage();
    } catch (e) {
      statusMsg = 'Erro ao atualizar Spotify: ' + (e.message || e);
      updateBanner();
    }
  }

  function updateBanner() {
    if (!hostEl) return;
    const b = hostEl.querySelector('#fkmBanner');
    if (!b) return;
    b.textContent = statusMsg;
    b.hidden = !statusMsg;
  }

  function renderYtTab() {
    const running = !!(hubState.ytMusic && hubState.ytMusic.running);
    return `
      <div class="fkm-yt-wrap">
        <div class="fkm-yt-bar">
          <div class="fkm-yt-status">
            <span class="fkm-dot${running ? ' on' : ''}"></span>
            <span>${running ? 'Player ativo · Continua tocando em segundo plano ao sair desta tela' : 'Carregando YouTube Music…'}</span>
          </div>
          <div class="fkm-yt-acts">
            <button type="button" class="fkc-btn" data-m-yt="back" data-fx data-fx-group="content" data-fx-id="m-yt-back" data-fx-default data-fx-hints="ok:Voltar página">Voltar</button>
            <button type="button" class="fkc-btn" data-m-yt="home" data-fx data-fx-group="content" data-fx-id="m-yt-home" data-fx-hints="ok:Início YT Music">Início</button>
            <button type="button" class="fkc-btn" data-m-yt="reload" data-fx data-fx-group="content" data-fx-id="m-yt-reload" data-fx-hints="ok:Recarregar">Recarregar</button>
            <button type="button" class="fkc-btn" data-m-yt="destroy" data-fx data-fx-group="content" data-fx-id="m-yt-stop" data-fx-hints="ok:Encerrar player">Encerrar player</button>
          </div>
        </div>
        <div class="fkm-yt-stage" id="fkmYtStage" aria-label="YouTube Music"></div>
      </div>
    `;
  }

  function renderSpotifyTab() {
    const sp = hubState.spotify || {};
    if (!sp.connected) {
      return `
        <div class="fkm-empty">
          <h3 class="fkm-empty-title">Conecte sua conta do Spotify</h3>
          <p>${sp.hasClientId
            ? 'Clique abaixo para autorizar o Orbitals Game no Spotify via OAuth2 PKCE. O áudio toca pelo Spotify Connect (sem DRM no app).'
            : 'Informe seu Spotify Client ID na aba Configurações e conecte sua conta para navegar em playlists, curtidas, busca e controlar o playback pelo controle.'}</p>
          <div class="fkm-empty-acts">
            ${sp.hasClientId
              ? '<button type="button" class="fkc-btn fkm-btn-primary" data-m-sp="connect" data-fx data-fx-group="content" data-fx-id="m-sp-connect" data-fx-default data-fx-hints="ok:Conectar Spotify">Conectar ao Spotify</button>'
              : '<button type="button" class="fkc-btn fkm-btn-primary" data-m-tab="config" data-fx data-fx-group="content" data-fx-id="m-sp-cfg" data-fx-default data-fx-hints="ok:Configurar">Configurar Client ID</button>'}
          </div>
        </div>`;
    }

    const pb = spData.playback;
    const pct = pb && pb.durationMs > 0 ? Math.max(0, Math.min(100, Math.round((pb.progressMs / pb.durationMs) * 100))) : 0;
    const devs = spData.devices || [];
    const pls = spData.playlists || [];
    const tracks = spSearch.query.trim() ? (spSearch.tracks || []) : (spData.savedTracks || []);

    return `
      <div class="fkm-sp-scroll">
        <div class="fkm-now">
          ${pb && pb.cover ? `<img class="fkm-now-cover" src="${esc(pb.cover)}" alt="" decoding="async">` : `<div class="fkm-now-cover fkm-now-empty">${ICON_MUSIC}</div>`}
          <div class="fkm-now-info">
            <div class="fkm-now-kicker">${pb ? `${pb.playing ? 'Tocando agora' : 'Pausado'}${pb.deviceName ? ` · ${esc(pb.deviceName)}` : ''}` : 'Nenhuma reprodução ativa'}</div>
            <div class="fkm-now-title">${esc((pb && pb.title) || 'Escolha uma playlist ou música abaixo')}</div>
            ${pb && pb.artist ? `<div class="fkm-now-artist">${esc(pb.artist)}</div>` : ''}
            ${pb ? `<div class="fkm-now-bar-row"><span>${fmtMs(pb.progressMs)}</span><div class="fkm-bar"><i style="width:${pct}%"></i></div><span>${fmtMs(pb.durationMs)}</span></div>` : ''}
          </div>
          <div class="fkm-now-ctrls">
            <button type="button" class="fkc-btn" data-m-ctrl="previous" data-fx data-fx-group="content" data-fx-id="m-sp-prev" data-fx-default data-fx-hints="ok:Anterior">Anterior</button>
            <button type="button" class="fkc-btn fkm-btn-primary" data-m-ctrl="${pb && pb.playing ? 'pause' : 'play'}" data-fx data-fx-group="content" data-fx-id="m-sp-pp" data-fx-hints="ok:Tocar ou pausar">${pb && pb.playing ? 'Pausar' : 'Tocar'}</button>
            <button type="button" class="fkc-btn" data-m-ctrl="next" data-fx data-fx-group="content" data-fx-id="m-sp-next" data-fx-hints="ok:Próxima">Próxima</button>
          </div>
        </div>

        ${devs.length ? `
          <div class="fkm-sec">
            <h2>Dispositivos Spotify Connect</h2>
            <div class="fkm-chips">
              ${devs.map(d => `<button type="button" class="fkc-btn${d.active ? ' fkm-btn-primary' : ''}" data-m-dev="${esc(d.id)}" data-fx data-fx-group="content" data-fx-id="m-dev-${esc(d.id)}" data-fx-hints="ok:Transferir áudio">${esc(d.name)}${d.active ? ' · Ativo' : ''}</button>`).join('')}
            </div>
          </div>
        ` : '<div class="fkm-hint-box">Abra o Spotify no PC ou celular para aparecer como dispositivo ativo do Spotify Connect.</div>'}

        <div class="fkm-search-row">
          <input type="search" class="fkm-search" id="fkmSpSearch" placeholder="Buscar músicas ou playlists no Spotify…" value="${esc(spSearch.query)}">
          <button type="button" class="fkc-btn" data-m-sp="search" data-fx data-fx-group="content" data-fx-id="m-sp-search-btn" data-fx-hints="ok:Buscar">Buscar</button>
          <button type="button" class="fkc-btn" data-m-sp="refresh" data-fx data-fx-group="content" data-fx-id="m-sp-refresh" data-fx-hints="ok:Atualizar">Atualizar</button>
        </div>

        ${pls.length ? `
          <div class="fkm-sec">
            <h2>Suas playlists · ${pls.length}</h2>
            <div class="fkm-pl-grid">
              ${pls.slice(0, 18).map(p => `
                <button type="button" class="fkm-pl-card" data-m-play-ctx="${esc(p.uri)}" data-fx data-fx-group="content" data-fx-id="m-pl-${esc(p.id)}" data-fx-hints="ok:Tocar playlist">
                  ${p.cover ? `<img class="fkm-pl-cover" src="${esc(p.cover)}" alt="" loading="lazy" decoding="async">` : `<span class="fkm-pl-cover fkm-now-empty">${ICON_MUSIC}</span>`}
                  <span class="fkm-pl-name">${esc(p.name)}</span>
                  <span class="fkm-pl-sub">${p.tracksTotal} faixas</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${tracks.length ? `
          <div class="fkm-sec">
            <h2>${spSearch.query.trim() ? `Resultados para "${esc(spSearch.query)}"` : 'Músicas curtidas'}</h2>
            <div class="fkm-track-list">
              ${tracks.slice(0, 20).map(t => `
                <button type="button" class="fkm-track-row" data-m-play-uri="${esc(t.uri)}" data-fx data-fx-group="content" data-fx-id="m-tr-${esc(t.id)}" data-fx-hints="ok:Tocar faixa">
                  ${t.cover ? `<img class="fkm-tr-cover" src="${esc(t.cover)}" alt="" loading="lazy" decoding="async">` : ''}
                  <span class="fkm-tr-txt">
                    <span class="fkm-tr-title">${esc(t.title)}</span>
                    <span class="fkm-tr-artist">${esc(t.artist)}</span>
                  </span>
                  <span class="fkm-tr-cta">Tocar</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderConfigTab() {
    const sp = hubState.spotify || {};
    return `
      <div class="fkm-cfg">
        <div class="fkm-cfg-card">
          <div class="fkm-cfg-row">
            <span>YouTube Music</span>
            <strong>${hubState.ytMusic.running ? 'Ativo em segundo plano' : 'Desligado'}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>Spotify</span>
            <strong>${sp.connected ? `Conectado · ${esc((sp.profile && sp.profile.name) || 'Conta vinculada')}` : (sp.authPending ? 'Aguardando autorização no navegador…' : 'Desconectado')}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>Redirect URI (para cadastrar no Spotify Developer)</span>
            <code>${esc(sp.redirectUri)}</code>
          </div>
        </div>

        <label class="fkm-field">
          <span>Spotify Client ID (OAuth2 PKCE · sem Client Secret)</span>
          <input type="text" id="fkmClientId" value="${esc(sp.clientId || '')}" placeholder="Cole o Client ID do seu app no Spotify Developer">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-sp="saveConnect" data-fx data-fx-group="content" data-fx-id="m-cfg-save" data-fx-default data-fx-hints="ok:Salvar e conectar">Salvar e conectar Spotify</button>
          ${sp.connected ? '<button type="button" class="fkc-btn" data-m-sp="disconnect" data-fx data-fx-group="content" data-fx-id="m-cfg-disc" data-fx-hints="ok:Desconectar">Desconectar Spotify</button>' : ''}
        </div>
        <p class="fkm-help">Os tokens do Spotify são guardados criptografados no Windows (safeStorage). O YouTube Music usa sessão isolada persistida no aplicativo sem exigir configuração de chave.</p>
      </div>
    `;
  }

  function renderPage() {
    if (!hostEl) return;
    const tabsInner = TABS.map(t => `<button type="button" class="fkl-tab${activeTab === t.id ? ' sel' : ''}" data-m-tab="${t.id}">${esc(t.label)}</button>`).join('');
    const tabsBar = isConsoleMode
      ? `<nav class="fkl-tabs fkm-tabs" aria-label="Serviços de música">${glyph('lt')}${tabsInner}${glyph('rt')}</nav>`
      : `<nav class="fkdl-tabs-std fkm-tabs-std" aria-label="Serviços de música">${tabsInner}</nav>`;

    const body = activeTab === 'ytmusic'
      ? renderYtTab()
      : activeTab === 'spotify'
        ? renderSpotifyTab()
        : renderConfigTab();

    hostEl.innerHTML = `
      <section class="fkm-page${isConsoleMode ? ' is-console' : ' is-std'}" aria-label="Música">
        <header class="fkm-head">
          <div class="fkm-title-wrap">
            ${ICON_MUSIC}
            <div>
              <h1 class="fkm-title">Música</h1>
              <p class="fkm-sub">YouTube Music em segundo plano e Spotify Connect sem sair do Orbitals</p>
            </div>
          </div>
          ${tabsBar}
        </header>
        <div class="fkdl-banner" id="fkmBanner"${statusMsg ? '' : ' hidden'}>${esc(statusMsg)}</div>
        <div class="fkm-body">${body}</div>
      </section>
    `;

    const searchInput = hostEl.querySelector('#fkmSpSearch');
    if (searchInput) {
      searchInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runSpotifySearch(searchInput.value);
        }
      });
    }

    if (activeTab === 'ytmusic') {
      requestAnimationFrame(syncYtViewBounds);
      const stage = hostEl.querySelector('#fkmYtStage');
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (stage && typeof ResizeObserver !== 'undefined') {
        resizeObs = new ResizeObserver(syncYtViewBounds);
        resizeObs.observe(stage);
      }
    } else {
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      hideYtViewOnly();
    }
  }

  async function runSpotifySearch(q) {
    const a = api();
    if (!a || !a.musicSpotifySearch) return;
    spSearch.query = String(q || '').trim();
    if (!spSearch.query) { spSearch.tracks = []; renderPage(); return; }
    statusMsg = `Buscando "${spSearch.query}" no Spotify…`;
    updateBanner();
    try {
      const r = await a.musicSpotifySearch(spSearch.query);
      spSearch.tracks = (r && r.tracks) || [];
      statusMsg = '';
      renderPage();
    } catch (e) {
      statusMsg = 'Falha na busca do Spotify: ' + (e.message || e);
      updateBanner();
    }
  }

  async function onPageClick(e) {
    if (!hostEl) return;
    const a = api();
    const tabBtn = e.target.closest('[data-m-tab]');
    if (tabBtn) {
      activeTab = tabBtn.getAttribute('data-m-tab') || 'ytmusic';
      statusMsg = '';
      renderPage();
      if (activeTab === 'spotify') loadSpotifyOverview();
      if (pageEngine) pageEngine.enterGroup('content');
      return;
    }

    const ytBtn = e.target.closest('[data-m-yt]');
    if (ytBtn && a) {
      const act = ytBtn.getAttribute('data-m-yt');
      if (act === 'destroy') {
        const r = await a.musicYtDestroy();
        if (r && r.state) hubState = r.state;
        statusMsg = 'Player do YouTube Music encerrado.';
        syncToolbarButtons();
        renderPage();
      } else {
        await a.musicYtNav(act);
      }
      return;
    }

    const ctrlBtn = e.target.closest('[data-m-ctrl]');
    if (ctrlBtn && a) {
      try {
        await a.musicSpotifyControl({ action: ctrlBtn.getAttribute('data-m-ctrl') });
        setTimeout(loadSpotifyOverview, 400);
      } catch (err) {
        statusMsg = err.message || 'Erro no controle Spotify (requer conta Premium e dispositivo ativo).';
        updateBanner();
      }
      return;
    }

    const devBtn = e.target.closest('[data-m-dev]');
    if (devBtn && a) {
      try {
        await a.musicSpotifyControl({ action: 'transfer', deviceId: devBtn.getAttribute('data-m-dev') });
        statusMsg = 'Áudio transferido para o dispositivo selecionado.';
        setTimeout(loadSpotifyOverview, 500);
      } catch (err) {
        statusMsg = err.message || 'Não foi possível transferir dispositivo.';
        updateBanner();
      }
      return;
    }

    const ctxCard = e.target.closest('[data-m-play-ctx]');
    if (ctxCard && a) {
      try {
        await a.musicSpotifyPlay({ contextUri: ctxCard.getAttribute('data-m-play-ctx') });
        statusMsg = 'Reproduzindo playlist no Spotify.';
        setTimeout(loadSpotifyOverview, 500);
      } catch (err) {
        statusMsg = err.message || 'Abra o Spotify em algum dispositivo para iniciar a reprodução.';
        updateBanner();
      }
      return;
    }

    const trBtn = e.target.closest('[data-m-play-uri]');
    if (trBtn && a) {
      try {
        await a.musicSpotifyPlay({ uri: trBtn.getAttribute('data-m-play-uri') });
        setTimeout(loadSpotifyOverview, 500);
      } catch (err) {
        statusMsg = err.message || 'Abra o Spotify em algum dispositivo para iniciar a faixa.';
        updateBanner();
      }
      return;
    }

    const spBtn = e.target.closest('[data-m-sp]');
    if (spBtn && a) {
      const act = spBtn.getAttribute('data-m-sp');
      if (act === 'refresh') { loadSpotifyOverview(); return; }
      if (act === 'search') {
        const inp = hostEl.querySelector('#fkmSpSearch');
        runSpotifySearch(inp ? inp.value : '');
        return;
      }
      if (act === 'disconnect') {
        hubState = await a.musicSpotifyDisconnect();
        spData = { connected: false, playback: null, devices: [], playlists: [], savedTracks: [], profile: null };
        statusMsg = 'Spotify desconectado.';
        renderPage();
        return;
      }
      if (act === 'saveConnect' || act === 'connect') {
        try {
          if (act === 'saveConnect') {
            const cid = (hostEl.querySelector('#fkmClientId') || {}).value || '';
            hubState = await a.musicSpotifySetConfig({ clientId: cid });
          }
          const r = await a.musicSpotifyConnect();
          if (r && r.state) hubState = r.state;
          statusMsg = 'Autorize o Orbitals Game na aba do navegador que abriu.';
          renderPage();
        } catch (err) {
          statusMsg = err.message || 'Não foi possível iniciar o login do Spotify.';
          updateBanner();
        }
      }
    }
  }

  function mount(host, opts = {}) {
    unmount();
    hostEl = host;
    pageEngine = opts.engine || null;
    isConsoleMode = !!opts.consoleMode;
    if (opts.tab && TABS.some(t => t.id === opts.tab)) activeTab = opts.tab;
    statusMsg = '';

    hostEl.addEventListener('click', onPageClick);
    winResizeHandler = () => syncYtViewBounds();
    window.addEventListener('resize', winResizeHandler);

    if (typeof MutationObserver !== 'undefined') {
      modalWatchObs = new MutationObserver(() => {
        if (activeTab === 'ytmusic') syncYtViewBounds();
      });
      modalWatchObs.observe(document.body, { childList: true });
    }

    renderPage();
    if (activeTab === 'spotify') loadSpotifyOverview();

    pollTimer = setInterval(() => {
      if (hostEl && activeTab === 'spotify' && hubState.spotify.connected) loadSpotifyOverview();
    }, 5000);
  }

  function unmount() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
    if (modalWatchObs) { modalWatchObs.disconnect(); modalWatchObs = null; }
    if (winResizeHandler) { window.removeEventListener('resize', winResizeHandler); winResizeHandler = null; }
    hideYtViewOnly();
    if (hostEl) {
      hostEl.removeEventListener('click', onPageClick);
      hostEl = null;
    }
    pageEngine = null;
  }

  function handleAction(act, engine) {
    if (act === 'lt' || act === 'rt') {
      const order = TABS.map(t => t.id);
      const i = order.indexOf(activeTab);
      activeTab = order[(i + (act === 'rt' ? 1 : -1) + order.length) % order.length];
      statusMsg = '';
      renderPage();
      if (activeTab === 'spotify') loadSpotifyOverview();
      if (engine) engine.enterGroup('content');
      return true;
    }
    if (act === 'back') return 'bar';
    if (engine) {
      engine.handle(act);
      return true;
    }
    return false;
  }

  function openPage(opts = {}) {
    if (root.FORK_CONSOLE && typeof root.FORK_CONSOLE.openMusic === 'function' && document.querySelector('#forkHub.fkc-root')) {
      root.FORK_CONSOLE.openMusic(opts);
      return;
    }
    if (root.FORK_LAYOUT_PLATFORM_HUB && typeof root.FORK_LAYOUT_PLATFORM_HUB.openMusic === 'function') {
      root.FORK_LAYOUT_PLATFORM_HUB.openMusic(opts);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    const a = api();
    if (!a) return;
    if (a.onMusicChanged) {
      a.onMusicChanged(st => {
        if (st) hubState = st;
        syncToolbarButtons();
        if (hostEl && activeTab === 'spotify' && hubState.spotify.connected) loadSpotifyOverview();
        else if (hostEl && activeTab === 'config') renderPage();
      });
    }
    if (a.musicState) {
      a.musicState().then(st => {
        if (st) hubState = st;
        syncToolbarButtons();
      }).catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  root.FORK_MUSIC_HUB = {
    mount,
    unmount,
    handleAction,
    openPage,
    syncToolbarButtons,
    getState: () => hubState,
    ICON_MUSIC
  };
})(window);
