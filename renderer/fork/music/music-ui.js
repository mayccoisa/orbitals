'use strict';
// [FORK] Página nativa de Música (YouTube Music via API local Pear/YTMDesktop + Spotify Web API/Connect).
// 100% nativa no Tema Console — zero iframe/webview. Segue guia.md (tokens --fkc-*, peso máximo 600, tabular-nums, FORK_FOCUS).
(function (root) {
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const ICON_MUSIC = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';

  const TABS = [
    { id: 'ytmusic', label: 'YouTube Music' },
    { id: 'spotify', label: 'Spotify' },
    { id: 'config', label: 'Configurações' }
  ];

  let hubState = {
    ytMusic: {
      running: false,
      visible: false,
      localUrl: '',
      localProvider: 'auto',
      hasLocalToken: false,
      defaultPearUrl: 'http://127.0.0.1:26538',
      defaultYtmdUrl: 'http://127.0.0.1:9863'
    },
    spotify: { hasClientId: false, clientId: '', connected: false, authPending: false, redirectUri: 'http://127.0.0.1:43821/callback', profile: null }
  };
  let ytData = {
    connected: false,
    provider: 'none',
    providerLabel: '',
    baseUrl: 'http://127.0.0.1:26538',
    needsAuth: false,
    canSearch: false,
    playback: null,
    queue: [],
    checked: false
  };
  let ytSearch = { query: '', tracks: [], loading: false };
  let spData = { connected: false, playback: null, devices: [], playlists: [], savedTracks: [], profile: null };
  let spSearch = { query: '', tracks: [], playlists: [], loading: false };
  let dcState = { enabled: true, hasClientId: false, clientId: '', showInMenu: true, showElapsed: true, connected: false, user: null, activity: null, lastError: '' };

  let hostEl = null;
  let pageEngine = null;
  let isConsoleMode = false;
  let activeTab = 'ytmusic';
  let statusMsg = '';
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

  function syncToolbarButtons() {
    const active = !!(ytData && ytData.connected && ytData.playback && ytData.playback.playing)
      || !!(spData && spData.playback && spData.playback.playing);
    document.querySelectorAll('[data-fk-music-btn]').forEach(btn => {
      btn.classList.toggle('has-active-music', active);
      btn.title = active ? 'Música · Tocando agora' : 'Música · YouTube Music e Spotify';
    });
  }

  function isTypingInSearch() {
    const el = document.activeElement;
    return !!(el && (el.id === 'fkmYtSearch' || el.id === 'fkmSpSearch' || el.id === 'fkmClientId' || el.id === 'fkmYtLocalUrl' || el.id === 'fkmDiscordClientId'));
  }

  async function loadYtOverview({ silent = false } = {}) {
    const a = api();
    if (!a || !a.musicYtLocalOverview) return;
    try {
      const res = await a.musicYtLocalOverview();
      if (res && typeof res === 'object') {
        ytData = { ...ytData, ...res, checked: true };
      }
      syncToolbarButtons();
      if (hostEl && activeTab === 'ytmusic' && !isTypingInSearch()) renderPage();
    } catch (e) {
      if (!silent) {
        statusMsg = 'Não foi possível consultar o YouTube Music local: ' + (e.message || e);
        updateBanner();
      }
    }
  }

  async function loadSpotifyOverview() {
    const a = api();
    if (!a || !a.musicSpotifyOverview) return;
    if (!hubState.spotify.connected) return;
    try {
      spData = await a.musicSpotifyOverview();
      syncToolbarButtons();
      if (hostEl && activeTab === 'spotify' && !isTypingInSearch()) renderPage();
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
    if (ytData.needsAuth) {
      return `
        <div class="fkm-empty">
          <h3 class="fkm-empty-title">${esc(ytData.providerLabel || 'Cliente YouTube Music')} encontrado</h3>
          <p>Detectamos seu aplicativo do YouTube Music rodando em <code>${esc(ytData.baseUrl)}</code>. Clique abaixo para autorizar a conexão local — sua conta continua logada só nele.</p>
          <div class="fkm-empty-acts">
            <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="pair" data-fx data-fx-group="content" data-fx-id="m-ytl-pair" data-fx-default data-fx-hints="ok:Autorizar conexão">Autorizar conexão local</button>
            <button type="button" class="fkc-btn" data-m-ytl="refresh" data-fx data-fx-group="content" data-fx-id="m-ytl-retry" data-fx-hints="ok:Verificar novamente">Verificar novamente</button>
          </div>
        </div>
      `;
    }

    if (!ytData.connected) {
      return `
        <div class="fkm-empty">
          <h3 class="fkm-empty-title">Conecte seu YouTube Music do PC (sem login no Orbitals)</h3>
          <p>Para trocar músicas, ver sua fila e buscar faixas direto dentro do Orbitals usando sua conta já conectada no PC, abra o <strong>Pear Desktop (YouTube Music)</strong> com o plugin <em>API Server</em> ativo (porta 26538) ou o <strong>YTMDesktop</strong> com <em>Companion Server</em> ativo (porta 9863).</p>
          <div class="fkm-empty-acts">
            <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="refresh" data-fx data-fx-group="content" data-fx-id="m-ytl-detect" data-fx-default data-fx-hints="ok:Detectar cliente local">Detectar agora</button>
            <button type="button" class="fkc-btn" data-m-site="pear" data-fx data-fx-group="content" data-fx-id="m-ytl-pear" data-fx-hints="ok:Abrir Pear Desktop">Baixar Pear Desktop</button>
            <button type="button" class="fkc-btn" data-m-site="ytmd" data-fx data-fx-group="content" data-fx-id="m-ytl-ytmd" data-fx-hints="ok:Abrir YTMDesktop">Baixar YTMDesktop</button>
            <button type="button" class="fkc-btn" data-m-tab="config" data-fx data-fx-group="content" data-fx-id="m-ytl-cfg" data-fx-hints="ok:Configurar porta">Configurar porta</button>
          </div>
        </div>
      `;
    }

    const pb = ytData.playback;
    const pct = pb && pb.durationMs > 0 ? Math.max(0, Math.min(100, Math.round((pb.progressMs / pb.durationMs) * 100))) : 0;
    const queue = Array.isArray(ytData.queue) ? ytData.queue : [];
    const searchTracks = ytSearch.query.trim() ? (ytSearch.tracks || []) : [];

    return `
      <div class="fkm-sp-scroll">
        <div class="fkm-now">
          ${pb && pb.cover ? `<img class="fkm-now-cover" src="${esc(pb.cover)}" alt="" decoding="async">` : `<div class="fkm-now-cover fkm-now-empty">${ICON_MUSIC}</div>`}
          <div class="fkm-now-info">
            <div class="fkm-now-kicker">${pb ? `${pb.playing ? 'Tocando agora' : 'Pausado'} · ${esc(ytData.providerLabel || 'YouTube Music local')}` : `Conectado · ${esc(ytData.providerLabel || 'YouTube Music local')}`}</div>
            <div class="fkm-now-title">${esc((pb && pb.title) || 'Nenhuma faixa tocando no momento')}</div>
            ${pb && pb.artist ? `<div class="fkm-now-artist">${esc(pb.artist)}${pb.album ? ` · ${esc(pb.album)}` : ''}</div>` : ''}
            ${pb && pb.durationMs > 0 ? `<div class="fkm-now-bar-row"><span>${fmtMs(pb.progressMs)}</span><div class="fkm-bar"><i style="width:${pct}%"></i></div><span>${fmtMs(pb.durationMs)}</span></div>` : ''}
          </div>
          <div class="fkm-now-ctrls">
            <button type="button" class="fkc-btn" data-m-ytctrl="previous" data-fx data-fx-group="content" data-fx-id="m-yt-prev" data-fx-default data-fx-hints="ok:Anterior">Anterior</button>
            <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytctrl="toggle" data-fx data-fx-group="content" data-fx-id="m-yt-pp" data-fx-hints="ok:Tocar ou pausar">${pb && pb.playing ? 'Pausar' : 'Tocar'}</button>
            <button type="button" class="fkc-btn" data-m-ytctrl="next" data-fx data-fx-group="content" data-fx-id="m-yt-next" data-fx-hints="ok:Próxima">Próxima</button>
            <button type="button" class="fkc-btn" data-m-ytctrl="like" data-fx data-fx-group="content" data-fx-id="m-yt-like" data-fx-hints="ok:Curtir faixa">${pb && pb.liked ? 'Curtida' : 'Curtir'}</button>
          </div>
        </div>

        ${ytData.canSearch ? `
          <div class="fkm-search-row">
            <input type="search" class="fkm-search" id="fkmYtSearch" placeholder="Buscar músicas ou artistas no YouTube Music…" value="${esc(ytSearch.query)}">
            <button type="button" class="fkc-btn" data-m-ytl="search" data-fx data-fx-group="content" data-fx-id="m-yt-search-btn" data-fx-hints="ok:Buscar">Buscar</button>
            <button type="button" class="fkc-btn" data-m-ytl="refresh" data-fx data-fx-group="content" data-fx-id="m-yt-refresh" data-fx-hints="ok:Atualizar">Atualizar</button>
          </div>
        ` : `
          <div class="fkm-search-row">
            <button type="button" class="fkc-btn" data-m-ytl="refresh" data-fx data-fx-group="content" data-fx-id="m-yt-refresh" data-fx-hints="ok:Atualizar fila">Atualizar fila</button>
            <button type="button" class="fkc-btn" data-m-ytctrl="shuffle" data-fx data-fx-group="content" data-fx-id="m-yt-shuf" data-fx-hints="ok:Aleatório">Aleatório</button>
          </div>
        `}

        ${searchTracks.length ? `
          <div class="fkm-sec">
            <h2>Resultados para "${esc(ytSearch.query)}" · ${searchTracks.length}</h2>
            <div class="fkm-track-list">
              ${searchTracks.slice(0, 16).map((t, i) => `
                <button type="button" class="fkm-track-row" data-m-yt-vid="${esc(t.videoId)}" data-fx data-fx-group="content" data-fx-id="m-yts-${i}" data-fx-hints="ok:Tocar faixa">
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

        ${queue.length ? `
          <div class="fkm-sec">
            <h2>Fila de reprodução · ${queue.length}</h2>
            <div class="fkm-track-list">
              ${queue.slice(0, 30).map(item => `
                <button type="button" class="fkm-track-row${item.selected ? ' is-current' : ''}" data-m-yt-idx="${item.index}" data-fx data-fx-group="content" data-fx-id="m-ytq-${item.index}" data-fx-hints="ok:Pular para esta música">
                  ${item.cover ? `<img class="fkm-tr-cover" src="${esc(item.cover)}" alt="" loading="lazy" decoding="async">` : ''}
                  <span class="fkm-tr-txt">
                    <span class="fkm-tr-title">${esc(item.title)}</span>
                    <span class="fkm-tr-artist">${esc(item.artist)}${item.duration ? ` · ${esc(item.duration)}` : ''}</span>
                  </span>
                  <span class="fkm-tr-cta">${item.selected ? 'Tocando' : 'Tocar'}</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : '<div class="fkm-hint-box">Inicie uma playlist ou música no seu aplicativo do YouTube Music para ver e navegar na fila por aqui.</div>'}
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
    const yt = hubState.ytMusic || {};
    return `
      <div class="fkm-cfg">
        <div class="fkm-cfg-card">
          <div class="fkm-cfg-row">
            <span>YouTube Music (API local)</span>
            <strong>${ytData.connected ? `Conectado · ${esc(ytData.providerLabel)}` : (ytData.needsAuth ? `Aguardando autorização · ${esc(ytData.providerLabel)}` : 'Não detectado (portas 26538 / 9863)')}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>Spotify</span>
            <strong>${sp.connected ? `Conectado · ${esc((sp.profile && sp.profile.name) || 'Conta vinculada')}` : (sp.authPending ? 'Aguardando autorização no navegador…' : 'Desconectado')}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>Discord (IPC local)</span>
            <strong>${dcState.connected
              ? `Conectado · @${esc((dcState.user && (dcState.user.globalName || dcState.user.username)) || 'Discord')}`
              : (!dcState.enabled ? 'Desativado' : (!dcState.hasClientId ? 'Informe o Application ID abaixo' : (esc(dcState.lastError) || 'Discord não encontrado aberto')))}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>Redirect URI (Spotify Developer)</span>
            <code>${esc(sp.redirectUri)}</code>
          </div>
        </div>

        <label class="fkm-field">
          <span>Discord Application ID (Rich Presence · sem Client Secret, usa sua conta já aberta no PC)</span>
          <input type="text" id="fkmDiscordClientId" value="${esc(dcState.clientId || '')}" placeholder="Ex.: 1234567890123456789 (17 a 22 dígitos)">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-dc="saveConnect" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-save" data-fx-hints="ok:Salvar e conectar Discord">Salvar e conectar Discord</button>
          <button type="button" class="fkc-btn" data-m-dc="toggleMenu" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-menu" data-fx-hints="ok:Alternar no menu">No menu: ${dcState.showInMenu ? 'ON' : 'OFF'}</button>
          <button type="button" class="fkc-btn" data-m-dc="toggleElapsed" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-time" data-fx-hints="ok:Alternar tempo">Tempo: ${dcState.showElapsed ? 'ON' : 'OFF'}</button>
          <button type="button" class="fkc-btn" data-m-dc="portal" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-portal" data-fx-hints="ok:Abrir portal Discord">Criar Application ID</button>
        </div>

        <label class="fkm-field">
          <span>Endereço local do YouTube Music Desktop (opcional · vazio = auto-detectar Pear 26538 / YTMDesktop 9863)</span>
          <input type="text" id="fkmYtLocalUrl" value="${esc(yt.localUrl || '')}" placeholder="http://127.0.0.1:26538">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="saveUrl" data-fx data-fx-group="content" data-fx-id="m-cfg-yt-save" data-fx-default data-fx-hints="ok:Salvar e testar conexão">Salvar e testar YouTube Music</button>
          ${yt.hasLocalToken ? '<button type="button" class="fkc-btn" data-m-ytl="clearToken" data-fx data-fx-group="content" data-fx-id="m-cfg-yt-clear" data-fx-hints="ok:Limpar pareamento">Limpar pareamento YT</button>' : ''}
        </div>

        <label class="fkm-field">
          <span>Spotify Client ID (OAuth2 PKCE · sem Client Secret)</span>
          <input type="text" id="fkmClientId" value="${esc(sp.clientId || '')}" placeholder="Cole o Client ID do seu app no Spotify Developer">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-sp="saveConnect" data-fx data-fx-group="content" data-fx-id="m-cfg-save" data-fx-hints="ok:Salvar e conectar">Salvar e conectar Spotify</button>
          ${sp.connected ? '<button type="button" class="fkc-btn" data-m-sp="disconnect" data-fx data-fx-group="content" data-fx-id="m-cfg-disc" data-fx-hints="ok:Desconectar">Desconectar Spotify</button>' : ''}
        </div>
        <p class="fkm-help">O YouTube Music conecta apenas em localhost (127.0.0.1) usando a conta já logada no seu app desktop. Tokens ficam criptografados no Windows (safeStorage).</p>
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
              <p class="fkm-sub">Controle nativo do YouTube Music e Spotify Connect sem sair do Orbitals</p>
            </div>
          </div>
          ${tabsBar}
        </header>
        <div class="fkdl-banner" id="fkmBanner"${statusMsg ? '' : ' hidden'}>${esc(statusMsg)}</div>
        <div class="fkm-body">${body}</div>
      </section>
    `;

    const ytSearchInput = hostEl.querySelector('#fkmYtSearch');
    if (ytSearchInput) {
      ytSearchInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runYtSearch(ytSearchInput.value);
        }
      });
    }

    const searchInput = hostEl.querySelector('#fkmSpSearch');
    if (searchInput) {
      searchInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runSpotifySearch(searchInput.value);
        }
      });
    }
  }

  async function runYtSearch(q) {
    const a = api();
    if (!a || !a.musicYtLocalSearch) return;
    ytSearch.query = String(q || '').trim();
    if (!ytSearch.query) { ytSearch.tracks = []; renderPage(); return; }
    statusMsg = `Buscando "${ytSearch.query}" no YouTube Music…`;
    updateBanner();
    try {
      const r = await a.musicYtLocalSearch(ytSearch.query);
      ytSearch.tracks = (r && r.tracks) || [];
      statusMsg = ytSearch.tracks.length ? '' : `Nenhum resultado para "${ytSearch.query}".`;
      renderPage();
    } catch (e) {
      statusMsg = 'Falha na busca: ' + (e.message || e);
      updateBanner();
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
      if (activeTab === 'ytmusic') loadYtOverview({ silent: true });
      else if (activeTab === 'spotify') loadSpotifyOverview();
      if (pageEngine) pageEngine.enterGroup('content');
      return;
    }

    const siteBtn = e.target.closest('[data-m-site]');
    if (siteBtn && a && a.musicOpenClientSite) {
      a.musicOpenClientSite(siteBtn.getAttribute('data-m-site')).catch(() => {});
      return;
    }

    const ytCtrl = e.target.closest('[data-m-ytctrl]');
    if (ytCtrl && a && a.musicYtLocalControl) {
      try {
        await a.musicYtLocalControl({ action: ytCtrl.getAttribute('data-m-ytctrl') });
        setTimeout(() => loadYtOverview({ silent: true }), 350);
      } catch (err) {
        statusMsg = err.message || 'Não foi possível controlar o YouTube Music.';
        updateBanner();
      }
      return;
    }

    const ytIdxBtn = e.target.closest('[data-m-yt-idx]');
    if (ytIdxBtn && a && a.musicYtLocalPlayIndex) {
      try {
        await a.musicYtLocalPlayIndex(Number(ytIdxBtn.getAttribute('data-m-yt-idx')));
        setTimeout(() => loadYtOverview({ silent: true }), 350);
      } catch (err) {
        statusMsg = err.message || 'Não foi possível trocar de música na fila.';
        updateBanner();
      }
      return;
    }

    const ytVidBtn = e.target.closest('[data-m-yt-vid]');
    if (ytVidBtn && a && a.musicYtLocalPlayVideo) {
      try {
        await a.musicYtLocalPlayVideo(ytVidBtn.getAttribute('data-m-yt-vid'));
        statusMsg = 'Reproduzindo faixa no YouTube Music.';
        updateBanner();
        setTimeout(() => loadYtOverview({ silent: true }), 450);
      } catch (err) {
        statusMsg = err.message || 'Não foi possível iniciar a faixa.';
        updateBanner();
      }
      return;
    }

    const ytlBtn = e.target.closest('[data-m-ytl]');
    if (ytlBtn && a) {
      const act = ytlBtn.getAttribute('data-m-ytl');
      if (act === 'refresh') {
        statusMsg = 'Procurando YouTube Music local…';
        updateBanner();
        await loadYtOverview({ silent: false });
        statusMsg = ytData.connected ? '' : (ytData.needsAuth ? 'Cliente encontrado · clique em Autorizar conexão local.' : 'Nenhum cliente desktop encontrado nas portas 26538 ou 9863.');
        updateBanner();
        return;
      }
      if (act === 'pair') {
        statusMsg = 'Aguardando autorização no aplicativo do YouTube Music…';
        updateBanner();
        try {
          await a.musicYtLocalPair();
          statusMsg = 'YouTube Music conectado!';
          await loadYtOverview({ silent: true });
        } catch (err) {
          statusMsg = err.message || 'Autorização não concluída.';
          updateBanner();
        }
        return;
      }
      if (act === 'search') {
        const inp = hostEl.querySelector('#fkmYtSearch');
        runYtSearch(inp ? inp.value : '');
        return;
      }
      if (act === 'saveUrl') {
        try {
          const urlVal = (hostEl.querySelector('#fkmYtLocalUrl') || {}).value || '';
          const r = await a.musicYtLocalSetConfig({ url: urlVal });
          if (r && r.state) hubState = r.state;
          await loadYtOverview({ silent: true });
          statusMsg = ytData.connected ? `Conectado a ${ytData.providerLabel}.` : 'Endereço salvo. Abra o app desktop com a API local ativa.';
          renderPage();
        } catch (err) {
          statusMsg = err.message || 'Endereço local inválido.';
          updateBanner();
        }
        return;
      }
      if (act === 'clearToken') {
        const r = await a.musicYtLocalSetConfig({ clearToken: true });
        if (r && r.state) hubState = r.state;
        statusMsg = 'Pareamento do YouTube Music limpo.';
        renderPage();
        return;
      }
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

    const dcBtn = e.target.closest('[data-m-dc]');
    if (dcBtn && a) {
      const act = dcBtn.getAttribute('data-m-dc');
      if (act === 'portal' && a.discordOpenDevPortal) {
        a.discordOpenDevPortal().catch(() => {});
        return;
      }
      try {
        if (act === 'saveConnect' && a.discordSetConfig) {
          const cid = (hostEl.querySelector('#fkmDiscordClientId') || {}).value || '';
          dcState = await a.discordSetConfig({ clientId: cid, enabled: true });
          if (dcState.hasClientId && a.discordReconnect) dcState = await a.discordReconnect();
          statusMsg = dcState.connected ? 'Discord Rich Presence conectado!' : (dcState.lastError || 'Configuração do Discord salva.');
          renderPage();
        } else if (act === 'toggleMenu' && a.discordSetConfig) {
          dcState = await a.discordSetConfig({ showInMenu: !dcState.showInMenu });
          renderPage();
        } else if (act === 'toggleElapsed' && a.discordSetConfig) {
          dcState = await a.discordSetConfig({ showElapsed: !dcState.showElapsed });
          renderPage();
        }
      } catch (err) {
        statusMsg = err.message || 'Erro ao salvar configuração do Discord.';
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
    renderPage();
    if (activeTab === 'ytmusic') loadYtOverview({ silent: true });
    else if (activeTab === 'spotify') loadSpotifyOverview();

    pollTimer = setInterval(() => {
      if (!hostEl || isTypingInSearch()) return;
      if (activeTab === 'ytmusic') loadYtOverview({ silent: true });
      else if (activeTab === 'spotify' && hubState.spotify.connected) loadSpotifyOverview();
    }, 3500);
  }

  function unmount() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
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
      if (activeTab === 'ytmusic') loadYtOverview({ silent: true });
      else if (activeTab === 'spotify') loadSpotifyOverview();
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
        else if (hostEl && activeTab === 'config' && !isTypingInSearch()) renderPage();
      });
    }
    if (a.musicState) {
      a.musicState().then(st => {
        if (st) hubState = st;
        syncToolbarButtons();
      }).catch(() => {});
    }
    if (a.onDiscordChanged) {
      a.onDiscordChanged(st => {
        if (st) dcState = { ...dcState, ...st };
        if (hostEl && activeTab === 'config' && !isTypingInSearch()) renderPage();
      });
    }
    if (a.discordState) {
      a.discordState().then(st => {
        if (st) dcState = { ...dcState, ...st };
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
