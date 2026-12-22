'use strict';
// [FORK] Página nativa de Música (YouTube Music via API local Pear/YTMDesktop + Spotify Web API/Connect).
// 100% nativa no Tema Console — zero iframe/webview. Segue guia.md (tokens --fkc-*, peso máximo 600, tabular-nums, FORK_FOCUS).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const ICON_MUSIC = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const ico = d => `<svg class="fkm-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_PREV = ico('<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>');
  const ICO_NEXT = ico('<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>');
  const ICO_PLAY = ico('<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>');
  const ICO_PAUSE = ico('<rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none"/>');
  const ICO_HEART = ico('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>');
  const ICO_HEART_ON = ico('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z" fill="currentColor"/>');
  const ICO_SHUFFLE = ico('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>');
  const ICO_SEARCH = ico('<circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.6" y2="16.6"/>');
  const ICO_REFRESH = ico('<polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.6-9.4L23 10"/>');
  const ICON_DISCORD = '<svg class="fkm-dc-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.01.06.02.09.01 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" fill="currentColor"/></svg>';

  const TABS = [
    { id: 'ytmusic', label: 'YouTube Music' },
    { id: 'spotify', label: 'Spotify' },
    { id: 'discord', label: 'Discord' },
    { id: 'config', label: t('Avançado') }
  ];

  const emptyComp = () => ({ installed: false, installing: false, stage: 'idle', pct: 0, message: '', error: '', apiPluginEnabled: false });
  let pearComp = emptyComp();
  let dcComp = emptyComp();
  let dcWebOpen = false;
  let resizeBound = false;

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
  const ICO_PLUS = ico('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>');
  const ICO_TRASH = ico('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>');
  const YT_SUBTABS = [
    { id: 'home', label: t('Início') },
    { id: 'library', label: t('Biblioteca') },
    { id: 'queue', label: t('Fila') },
    { id: 'search', label: t('Buscar') }
  ];
  const YT_MOODS = [
    { id: 'all', label: t('Para você') },
    { id: 'gaming', label: t('Para jogar') },
    { id: 'focus', label: t('Foco') },
    { id: 'energy', label: t('Energia') },
    { id: 'soundtrack', label: t('Trilhas') },
    { id: 'chill', label: t('Relax') }
  ];
  const YT_OSK_ROWS = [
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
    ['K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'],
    ['U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3']
  ];

  let ytData = {
    connected: false,
    provider: 'none',
    providerLabel: '',
    baseUrl: 'http://127.0.0.1:26538',
    needsAuth: false,
    canSearch: false,
    playback: null,
    queue: [],
    recent: [],
    favorites: [],
    albums: [],
    playlists: [],
    checked: false
  };
  let ytSubTab = 'home';
  let ytMood = 'all';
  let ytRecs = { mood: '', tracks: [], playlists: [], loading: false };
  let ytSearch = { query: '', tracks: [], playlists: [], loading: false };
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
      btn.title = active ? t('Música · Tocando agora') : t('Música · YouTube Music e Spotify');
    });
  }

  function isTypingInSearch() {
    const el = document.activeElement;
    return !!(el && (el.id === 'fkmYtSearch' || el.id === 'fkmYtPlUrl' || el.id === 'fkmYtPlTitle' || el.id === 'fkmSpSearch' || el.id === 'fkmClientId' || el.id === 'fkmYtLocalUrl' || el.id === 'fkmDiscordClientId'));
  }

  async function loadCompanionStatuses() {
    const a = api();
    if (!a) return;
    try {
      const tasks = [];
      if (a.musicCompanionStatus) tasks.push(a.musicCompanionStatus().then(r => { if (r) pearComp = { ...pearComp, ...r }; }));
      if (a.discordCompanionStatus) tasks.push(a.discordCompanionStatus().then(r => { if (r) dcComp = { ...dcComp, ...r }; }));
      if (tasks.length) await Promise.all(tasks);
      if (hostEl && (activeTab === 'ytmusic' || activeTab === 'discord') && !isTypingInSearch()) renderPage();
    } catch {}
  }

  function renderProgressBar(comp) {
    if (!comp || (!comp.installing && comp.stage !== 'error')) return '';
    const pct = Math.max(0, Math.min(100, Number(comp.pct) || 0));
    return `
      <div class="fkm-prog-wrap">
        <div class="fkm-prog-meta">
          <span>${esc(comp.message || comp.error || 'Preparando…')}</span>
          ${comp.installing ? `<strong>${pct}%</strong>` : ''}
        </div>
        ${comp.installing ? `<div class="fkm-prog"><div class="fkm-prog-bar" style="width:${pct}%"></div></div>` : ''}
      </div>
    `;
  }

  async function loadYtRecommendations(mood = ytMood) {
    const a = api();
    if (!a || !a.musicYtLocalRecommendations || !ytData.connected || !ytData.canSearch) return;
    ytRecs = { ...ytRecs, mood, loading: true };
    try {
      const r = await a.musicYtLocalRecommendations(mood);
      if (ytMood === mood) {
        ytRecs = {
          mood,
          tracks: (r && r.tracks) || [],
          playlists: (r && r.playlists) || [],
          loading: false
        };
        if (hostEl && activeTab === 'ytmusic' && ytSubTab === 'home' && !isTypingInSearch()) renderPage();
      }
    } catch (e) {
      ytRecs = { ...ytRecs, loading: false };
      console.warn('[fork:music] recomendações falharam:', (e && e.message) || e);
    }
  }

  async function loadYtOverview({ silent = false } = {}) {
    const a = api();
    if (!a || !a.musicYtLocalOverview) return;
    try {
      const wasConnected = !!ytData.connected;
      const res = await a.musicYtLocalOverview();
      if (res && typeof res === 'object') {
        ytData = { ...ytData, ...res, checked: true };
      }
      syncToolbarButtons();
      if (ytData.connected && ytData.canSearch && (!wasConnected || (ytRecs.mood !== ytMood && !ytRecs.loading))) {
        loadYtRecommendations(ytMood);
      }
      if (hostEl && activeTab === 'ytmusic' && !isTypingInSearch()) renderPage();
    } catch (e) {
      if (!silent) {
        statusMsg = t('Não foi possível consultar o YouTube Music local: {erro}', { erro: e.message || e });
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
      statusMsg = t('Erro ao atualizar Spotify: {erro}', { erro: e.message || e });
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
    if (!ytData.connected) {
      const s1Done = !!pearComp.installed && !pearComp.installing;
      const s2Done = !!ytData.needsAuth || !!ytData.connected;
      const s3Done = !!ytData.connected;
      const def1 = !ytData.needsAuth && !s1Done ? ' data-fx-default' : '';
      const defLaunch = !ytData.needsAuth && s1Done ? ' data-fx-default' : '';
      const defPair = ytData.needsAuth ? ' data-fx-default' : '';

      return `
        <div class="fkm-sp-scroll">
          <div class="fkm-wizard">
            <div class="fkm-wiz-head">
              <div>
                <h2 class="fkm-empty-title">${t('YouTube Music integrado ao controle')}</h2>
                <p>${t('Sem login no Google dentro do Orbitals: conectamos direto ao aplicativo desktop no seu PC para controlar músicas, fila e busca pelo controle.')}</p>
              </div>
              <span class="fkm-pill${pearComp.installed ? ' is-ok' : ''}">${pearComp.installing ? 'Instalando…' : (pearComp.installed ? t('App instalado') : t('Pronto para instalar'))}</span>
            </div>

            <div class="fkm-steps">
              <div class="fkm-step${s1Done ? ' is-done' : ''}">
                <span class="fkm-step-num">${s1Done ? '✓' : '1'}</span>
                <div class="fkm-step-body">
                  <strong>${t('Instalar ou abrir o app do YouTube Music')}</strong>
                  <p>${pearComp.installed
                    ? t('Pear Desktop encontrado no PC. Ao abrir por aqui, a integração com o controle é ativada automaticamente.')
                    : t('Baixe e instale o Pear Desktop (YouTube Music oficial open-source) em 1 clique, sem precisar abrir site nem configurar plugins.')}</p>
                  ${renderProgressBar(pearComp)}
                  <div class="fkm-empty-acts">
                    ${!pearComp.installed
                      ? `<button type="button" class="fkc-btn fkm-btn-primary" data-m-yt-comp="install" data-fx data-fx-group="content" data-fx-id="m-ytl-install"${def1}${pearComp.installing ? ' disabled' : ''} data-fx-hints="ok:${t('Instalar agora')}">${pearComp.installing ? t('Baixando e instalando…') : t('Instalar YouTube Music (1 clique)')}</button>`
                      : `<button type="button" class="fkc-btn fkm-btn-primary" data-m-yt-comp="launch" data-fx data-fx-group="content" data-fx-id="m-ytl-launch"${defLaunch} data-fx-hints="ok:${t('Abrir app')}">${t('Abrir YouTube Music')}</button>`}
                  </div>
                </div>
              </div>

              <div class="fkm-step${s2Done ? ' is-done' : ''}">
                <span class="fkm-step-num">${s2Done ? '✓' : '2'}</span>
                <div class="fkm-step-body">
                  <strong>${t('Entrar na sua conta uma única vez')}</strong>
                  <p>${t('Quando o aplicativo abrir, faça login normalmente no YouTube Music e dê play em qualquer música ou playlist.')}</p>
                </div>
              </div>

              <div class="fkm-step${s3Done ? ' is-done' : ''}">
                <span class="fkm-step-num">${s3Done ? '✓' : '3'}</span>
                <div class="fkm-step-body">
                  <strong>${ytData.needsAuth ? t('Autorizar conexão local') : t('Conexão automática com o Orbitals')}</strong>
                  <p>${ytData.needsAuth
                    ? `Aplicativo detectado em ${esc(ytData.baseUrl)}. Clique abaixo para liberar o controle pelo joystick.`
                    : t('Assim que o aplicativo estiver aberto, esta tela muda sozinha para o player completo.')}</p>
                  <div class="fkm-empty-acts">
                    ${ytData.needsAuth
                      ? `<button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="pair" data-fx data-fx-group="content" data-fx-id="m-ytl-pair"${defPair} data-fx-hints="ok:${t('Autorizar conexão')}">${t('Autorizar conexão agora')}</button>`
                      : ''}
                    <button type="button" class="fkc-btn" data-m-ytl="refresh" data-fx data-fx-group="content" data-fx-id="m-ytl-detect" data-fx-hints="ok:${t('Verificar conexão')}">${t('Verificar conexão')}</button>
                    <button type="button" class="fkc-btn" data-m-tab="config" data-fx data-fx-group="content" data-fx-id="m-ytl-cfg" data-fx-hints="ok:${t('Configuração avançada')}">${t('Avançado / YTMDesktop')}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    const pb = ytData.playback;
    const pct = pb && pb.durationMs > 0 ? Math.max(0, Math.min(100, Math.round((pb.progressMs / pb.durationMs) * 100))) : 0;
    const queue = Array.isArray(ytData.queue) ? ytData.queue : [];
    const recent = Array.isArray(ytData.recent) ? ytData.recent : [];
    const favorites = Array.isArray(ytData.favorites) ? ytData.favorites : [];
    const albums = Array.isArray(ytData.albums) ? ytData.albums : [];
    const playlists = Array.isArray(ytData.playlists) ? ytData.playlists : [];
    const savedPlIds = new Set(playlists.map(p => p && p.playlistId).filter(Boolean));
    const searchTracks = ytSearch.query.trim() ? (ytSearch.tracks || []) : [];
    const searchPlaylists = ytSearch.query.trim() ? (ytSearch.playlists || []) : [];

    const trackRow = (item, idxAttr, idKey, active) => `
      <button type="button" class="fkm-track-row${active ? ' is-current' : ''}" ${idxAttr} data-fx data-fx-group="content" data-fx-id="${idKey}" data-fx-hints="ok:${active ? t('Tocando') : t('Tocar faixa')}">
        <span class="fkm-tr-cover-wrap">
          ${item.cover ? `<img class="fkm-tr-cover" src="${esc(item.cover)}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async">` : ICON_MUSIC}
        </span>
        <span class="fkm-tr-txt">
          <span class="fkm-tr-title">${esc(item.title)}</span>
          <span class="fkm-tr-artist">${esc(item.artist || 'YouTube Music')}</span>
        </span>
        <span class="fkm-tr-dur">${active ? `<span class="fkm-live-tag">${t('Tocando')}</span>` : esc(item.duration || t('Tocar'))}</span>
      </button>
    `;

    const mediaCard = ({ cover, title, sub, attrs, idKey, hint = t('Tocar'), isDefault = false }) => `
      <button type="button" class="fkm-media-card" ${attrs} data-fx data-fx-group="content" data-fx-id="${idKey}"${isDefault ? ' data-fx-default' : ''} data-fx-hints="ok:${esc(hint)}">
        <span class="fkm-mc-art-wrap">
          ${cover ? `<img class="fkm-mc-art" src="${esc(cover)}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async">` : `<span class="fkm-mc-art fkm-mc-empty">${ICON_MUSIC}</span>`}
          <span class="fkm-mc-play" aria-hidden="true">${ICO_PLAY}</span>
        </span>
        <span class="fkm-mc-title">${esc(title)}</span>
        <span class="fkm-mc-sub">${esc(sub || 'YouTube Music')}</span>
      </button>
    `;

    let bodyHtml = '';
    if (ytSubTab === 'home') {
      const moodsHtml = ytData.canSearch ? `
        <div class="fkm-mood-row" role="tablist" aria-label="${t('Humor e estilo')}">
          ${YT_MOODS.map(m => `<button type="button" class="fkm-mood-chip${ytMood === m.id ? ' active' : ''}" data-m-yt-mood="${m.id}" data-fx data-fx-group="content" data-fx-id="m-yt-mood-${m.id}" data-fx-hints="ok:Filtrar ${esc(m.label)}">${esc(m.label)}</button>`).join('')}
        </div>` : '';

      const listenAgain = recent.length ? recent : queue.slice(0, 10);
      const listenAgainHtml = listenAgain.length ? `
        <section class="fkm-sec">
          <h2>${recent.length ? t('Ouvir de novo') : t('Na sua fila agora')}</h2>
          <div class="fkm-shelf-row">
            ${listenAgain.slice(0, 12).map((m, i) => mediaCard({
              cover: m.cover,
              title: m.title,
              sub: m.artist || m.album,
              attrs: m.videoId ? `data-m-yt-vid="${esc(m.videoId)}"` : `data-m-yt-idx="${m.index || 0}"`,
              idKey: `m-yt-rec-${i}`,
              hint: t('Tocar faixa'),
              isDefault: i === 0
            })).join('')}
          </div>
        </section>` : '';

      const plAndAlb = [
        ...playlists.map(p => ({ kind: 'pl', id: p.playlistId, title: p.title, sub: p.author || t('Playlist salva'), cover: p.cover, videoId: p.videoId })),
        ...albums.map(a => ({ kind: 'alb', id: a.videoId, title: a.title, sub: a.artist || t('Álbum'), cover: a.cover, videoId: a.videoId }))
      ];
      const plRowHtml = plAndAlb.length ? `
        <section class="fkm-sec">
          <div class="fkm-sec-head">
            <h2>${t('Suas playlists e álbuns')}</h2>
            <button type="button" class="fkc-btn fkm-btn-sm" data-m-ytsub="library" data-fx data-fx-group="content" data-fx-id="m-yt-see-lib" data-fx-hints="ok:${t('Abrir Biblioteca')}">${t('Ver biblioteca')}</button>
          </div>
          <div class="fkm-shelf-row">
            ${plAndAlb.slice(0, 12).map((p, i) => mediaCard({
              cover: p.cover,
              title: p.title,
              sub: p.sub,
              attrs: p.kind === 'pl'
                ? `data-m-yt-pl-play="${esc(p.id)}" data-pl-title="${esc(p.title)}" data-pl-vid="${esc(p.videoId || '')}"`
                : `data-m-yt-vid="${esc(p.videoId)}"`,
              idKey: `m-yt-plh-${i}`,
              hint: p.kind === 'pl' ? t('Tocar playlist') : t('Tocar álbum')
            })).join('')}
          </div>
        </section>` : '';

      const recPlaylists = (ytRecs.playlists || []).slice(0, 8);
      const recTracks = (ytRecs.tracks || []).slice(0, 12);
      const moodLabel = (YT_MOODS.find(m => m.id === ytMood) || YT_MOODS[0]).label;
      const recHtml = ytData.canSearch ? `
        <section class="fkm-sec">
          <div class="fkm-sec-head">
            <h2>Recomendados · ${esc(moodLabel)}</h2>
            ${ytRecs.loading ? `<span class="fkm-muted-tag">${t('Carregando sugestões…')}</span>` : ''}
          </div>
          ${recPlaylists.length ? `
            <div class="fkm-shelf-row">
              ${recPlaylists.map((p, i) => mediaCard({
                cover: p.cover,
                title: p.title,
                sub: p.author || t('Mix YouTube Music'),
                attrs: `data-m-yt-pl-play="${esc(p.playlistId)}" data-pl-title="${esc(p.title)}" data-pl-vid="${esc(p.videoId || '')}"`,
                idKey: `m-yt-rpl-${i}`,
                hint: t('Tocar playlist')
              })).join('')}
            </div>` : ''}
          ${recTracks.length ? `
            <div class="fkm-shelf-row">
              ${recTracks.map((m, i) => mediaCard({
                cover: m.cover,
                title: m.title,
                sub: m.artist,
                attrs: `data-m-yt-vid="${esc(m.videoId)}"`,
                idKey: `m-yt-rtr-${i}`,
                hint: t('Tocar faixa')
              })).join('')}
            </div>` : (!ytRecs.loading ? `<div class="fkm-hint-box">${t('Toque uma faixa ou escolha um humor acima para gerar recomendações pelo YouTube Music.')}</div>` : '')}
        </section>` : '';

      bodyHtml = `${moodsHtml}${listenAgainHtml}${plRowHtml}${recHtml}`;
    } else if (ytSubTab === 'library') {
      bodyHtml = `
        <section class="fkm-sec">
          <h2>${t('Adicionar playlist do YouTube Music')}</h2>
          <div class="fkm-search-row fkm-pl-import-row">
            <input type="text" class="fkm-search" id="fkmYtPlUrl" placeholder="${t('Cole o link da playlist (https://music.youtube.com/playlist?list=…)')}">
            <input type="text" class="fkm-search fkm-search-short" id="fkmYtPlTitle" placeholder="${t('Nome da playlist (opcional)')}">
            <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="importPl" data-fx data-fx-group="content" data-fx-id="m-yt-imp-pl" data-fx-hints="ok:${t('Salvar playlist')}">${ICO_PLUS}<span>${t('Salvar')}</span></button>
          </div>
        </section>

        <section class="fkm-sec">
          <h2>Minhas playlists · ${playlists.length}</h2>
          ${playlists.length ? `
            <div class="fkm-pl-grid">
              ${playlists.map((p, i) => `
                <div class="fkm-pl-card-wrap">
                  ${mediaCard({
                    cover: p.cover,
                    title: p.title,
                    sub: p.author || t('Playlist salva'),
                    attrs: `data-m-yt-pl-play="${esc(p.playlistId)}" data-pl-title="${esc(p.title)}" data-pl-vid="${esc(p.videoId || '')}"`,
                    idKey: `m-yt-libpl-${i}`,
                    hint: t('Tocar playlist'),
                    isDefault: i === 0
                  })}
                  <button type="button" class="fkm-pl-del" title="${t('Remover playlist')}" aria-label="Remover ${esc(p.title)}" data-m-yt-pl-del="${esc(p.playlistId)}" data-fx data-fx-group="content" data-fx-id="m-yt-delpl-${i}" data-fx-hints="ok:${t('Remover playlist')}">${ICO_TRASH}</button>
                </div>`).join('')}
            </div>` : `<div class="fkm-hint-box">${t('Nenhuma playlist salva ainda. Busque playlists na aba')} <strong>${t('Buscar')}</strong> ${t('ou cole o link de uma playlist acima.')}</div>`}
        </section>

        <section class="fkm-sec">
          <h2>Músicas curtidas · ${favorites.length}</h2>
          ${favorites.length ? `
            <div class="fkm-track-list">
              ${favorites.slice(0, 24).map((t, i) => trackRow(t, `data-m-yt-vid="${esc(t.videoId)}"`, `m-yt-fav-${i}`, !!(pb && pb.videoId === t.videoId))).join('')}
            </div>` : `<div class="fkm-hint-box">${t('Curta músicas no player abaixo para montar sua lista de favoritas aqui.')}</div>`}
        </section>
      `;
    } else if (ytSubTab === 'queue') {
      bodyHtml = `
        <section class="fkm-sec">
          <h2>Fila de reprodução · ${queue.length}</h2>
          ${queue.length ? `
            <div class="fkm-track-list">
              ${queue.slice(0, 40).map(item => trackRow(item, `data-m-yt-idx="${item.index}"`, `m-ytq-${item.index}`, !!item.selected)).join('')}
            </div>` : `<div class="fkm-hint-box">${t('Inicie uma música ou playlist para ver e navegar na fila por aqui.')}</div>`}
        </section>
      `;
    } else {
      // Buscar + Teclado virtual (D4)
      const oskHtml = YT_OSK_ROWS.map((row, ri) => row.map((ch, ci) =>
        `<button type="button" class="fkc-skey" data-m-osk="${ch}" data-fx data-fx-group="content" data-fx-id="m-osk-${ri}-${ci}"${ri === 0 && ci === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:Digitar ${ch};x:${t('Apagar')};y:${t('Espaço')}">${ch}</button>`
      ).join('')).join('');

      bodyHtml = `
        <div class="fkm-search-stage">
          <div class="fkm-search-osk-col">
            <div class="fkm-search-row">
              <span class="fkm-search-ico">${ICO_SEARCH}</span>
              <input type="search" class="fkm-search" id="fkmYtSearch" placeholder="${t('Buscar músicas, artistas ou playlists…')}" value="${esc(ytSearch.query)}">
              <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="search" data-fx data-fx-group="content" data-fx-id="m-yt-search-btn" data-fx-hints="ok:${t('Buscar')}">${t('Buscar')}</button>
            </div>
            ${ytData.canSearch ? `
              <div class="fkc-search-keys fkm-osk-grid" role="group" aria-label="${t('Teclado de busca musical')}">
                ${oskHtml}
                <button type="button" class="fkc-skey fkc-skey-wide" data-m-osk=" " data-fx data-fx-group="content" data-fx-id="m-osk-sp" data-fx-hints="ok:${t('Espaço')}">${t('Espaço')}</button>
                <button type="button" class="fkc-skey fkc-skey-wide" data-m-osk="BACK" data-fx data-fx-group="content" data-fx-id="m-osk-bk" data-fx-hints="ok:${t('Apagar')}">${t('Apagar')}</button>
                <button type="button" class="fkc-skey fkc-skey-wide" data-m-osk="CLEAR" data-fx data-fx-group="content" data-fx-id="m-osk-cl" data-fx-hints="ok:${t('Limpar')}">${t('Limpar')}</button>
                <button type="button" class="fkc-skey fkc-skey-wide fkm-osk-go" data-m-osk="GO" data-fx data-fx-group="content" data-fx-id="m-osk-go" data-fx-hints="ok:${t('Buscar agora')}">${t('Buscar')}</button>
              </div>` : `<div class="fkm-hint-box">${t('A busca direta requer o Pear Desktop (YouTube Music).')}</div>`}
          </div>
          <div class="fkm-search-res-col">
            ${searchPlaylists.length ? `
              <section class="fkm-sec">
                <h2>Playlists encontradas · ${searchPlaylists.length}</h2>
                <div class="fkm-pl-search-list">
                  ${searchPlaylists.slice(0, 8).map((p, i) => {
                    const isSaved = savedPlIds.has(p.playlistId);
                    return `
                      <div class="fkm-pl-search-row">
                        <button type="button" class="fkm-track-row" data-m-yt-pl-play="${esc(p.playlistId)}" data-pl-title="${esc(p.title)}" data-pl-vid="${esc(p.videoId || '')}" data-fx data-fx-group="content" data-fx-id="m-ytsp-${i}" data-fx-hints="ok:${t('Tocar playlist')}">
                          <span class="fkm-tr-cover-wrap">${p.cover ? `<img class="fkm-tr-cover" src="${esc(p.cover)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : ICON_MUSIC}</span>
                          <span class="fkm-tr-txt"><span class="fkm-tr-title">${esc(p.title)}</span><span class="fkm-tr-artist">Playlist · ${esc(p.author || 'YouTube Music')}</span></span>
                        </button>
                        <button type="button" class="fkc-btn fkm-btn-sm${isSaved ? ' is-saved' : ''}" data-m-yt-pl-save="${esc(p.playlistId)}" data-pl-title="${esc(p.title)}" data-pl-author="${esc(p.author || '')}" data-pl-cover="${esc(p.cover || '')}" data-pl-vid="${esc(p.videoId || '')}" data-fx data-fx-group="content" data-fx-id="m-ytsps-${i}" data-fx-hints="ok:${isSaved ? t('Salva na Biblioteca') : t('Salvar na Biblioteca')}">${isSaved ? t('Salva') : t('Salvar')}</button>
                      </div>`;
                  }).join('')}
                </div>
              </section>` : ''}
            ${searchTracks.length ? `
              <section class="fkm-sec">
                <h2>Músicas · ${searchTracks.length}</h2>
                <div class="fkm-track-list">
                  ${searchTracks.slice(0, 16).map((t, i) => trackRow(t, `data-m-yt-vid="${esc(t.videoId)}"`, `m-yts-${i}`, false)).join('')}
                </div>
              </section>` : (!searchPlaylists.length ? `<div class="fkm-hint-box">${t('Digite pelo controle ou teclado para buscar músicas, artistas e playlists no YouTube Music.')}</div>` : '')}
          </div>
        </div>
      `;
    }

    return `
      <div class="fkm-ytm-shell">
        <div class="fkm-ytm-topbar">
          <div class="fkm-ytm-nav" role="tablist" aria-label="${t('Navegação YouTube Music')}">
            ${YT_SUBTABS.map(st => `<button type="button" class="fkm-subtab${ytSubTab === st.id ? ' active' : ''}" data-m-ytsub="${st.id}" data-fx data-fx-group="content" data-fx-id="m-ytsub-${st.id}" data-fx-hints="ok:Abrir ${esc(st.label)}">${esc(st.label)}${st.id === 'queue' && queue.length ? ` <span class="fkm-cnt">${queue.length}</span>` : ''}${st.id === 'library' && playlists.length ? ` <span class="fkm-cnt">${playlists.length}</span>` : ''}</button>`).join('')}
          </div>
          <button type="button" class="fkc-btn fkm-icon-sq" title="${t('Atualizar')}" data-m-ytl="refresh" data-fx data-fx-group="content" data-fx-id="m-yt-refresh" data-fx-hints="ok:${t('Atualizar')}">${ICO_REFRESH}</button>
        </div>

        <div class="fkm-ytm-scroll">${bodyHtml}</div>

        <footer class="fkm-player-bar${pb && pb.playing ? ' is-playing' : ''}" aria-label="${t('Player em reprodução')}">
          <div class="fkm-pbar-prog"><i style="width:${pct}%"></i></div>
          <div class="fkm-pbar-inner">
            <div class="fkm-pbar-now">
              ${pb && pb.cover ? `<img class="fkm-pbar-art" src="${esc(pb.cover)}" alt="" referrerpolicy="no-referrer" decoding="async">` : `<span class="fkm-pbar-art fkm-now-empty">${ICON_MUSIC}</span>`}
              <div class="fkm-pbar-meta">
                <div class="fkm-pbar-title">${esc((pb && pb.title) || t('Nenhuma faixa tocando'))}</div>
                <div class="fkm-pbar-artist">${esc((pb && pb.artist) || t('Escolha uma música ou playlist acima'))}${pb && pb.durationMs > 0 ? ` · ${fmtMs(pb.progressMs)} / ${fmtMs(pb.durationMs)}` : ''}</div>
              </div>
            </div>
            <div class="fkm-pbar-ctrls">
              <button type="button" class="fkc-btn fkm-ctrl-btn" title="${t('Anterior')}" data-m-ytctrl="previous" data-fx data-fx-group="content" data-fx-id="m-yt-prev" data-fx-hints="ok:${t('Anterior')}">${ICO_PREV}</button>
              <button type="button" class="fkc-btn fkm-ctrl-main" title="${pb && pb.playing ? t('Pausar') : t('Tocar')}" data-m-ytctrl="toggle" data-fx data-fx-group="content" data-fx-id="m-yt-pp" data-fx-hints="ok:${pb && pb.playing ? t('Pausar') : t('Tocar')}">${pb && pb.playing ? ICO_PAUSE : ICO_PLAY}</button>
              <button type="button" class="fkc-btn fkm-ctrl-btn" title="${t('Próxima')}" data-m-ytctrl="next" data-fx data-fx-group="content" data-fx-id="m-yt-next" data-fx-hints="ok:${t('Próxima')}">${ICO_NEXT}</button>
            </div>
            <div class="fkm-pbar-extra">
              <button type="button" class="fkc-btn fkm-sub-btn${pb && pb.liked ? ' is-liked' : ''}" title="${t('Curtir')}" data-m-ytctrl="like" data-fx data-fx-group="content" data-fx-id="m-yt-like" data-fx-hints="ok:${t('Curtir')}">${pb && pb.liked ? ICO_HEART_ON : ICO_HEART}</button>
              <button type="button" class="fkc-btn fkm-sub-btn" title="${t('Aleatório')}" data-m-ytctrl="shuffle" data-fx data-fx-group="content" data-fx-id="m-yt-shuf" data-fx-hints="ok:${t('Aleatório')}">${ICO_SHUFFLE}</button>
            </div>
          </div>
        </footer>
      </div>
    `;
  }

  function renderSpotifyTab() {
    const sp = hubState.spotify || {};
    if (!sp.connected) {
      return `
        <div class="fkm-empty">
          <h3 class="fkm-empty-title">${t('Conecte sua conta do Spotify')}</h3>
          <p>${sp.hasClientId
            ? t('Clique abaixo para autorizar o Orbitals Game no Spotify via OAuth2 PKCE. O áudio toca pelo Spotify Connect (sem DRM no app).')
            : t('Informe seu Spotify Client ID na aba Avançado e conecte sua conta para navegar em playlists, curtidas, busca e controlar o playback pelo controle.')}</p>
          <div class="fkm-empty-acts">
            ${sp.hasClientId
              ? `<button type="button" class="fkc-btn fkm-btn-primary" data-m-sp="connect" data-fx data-fx-group="content" data-fx-id="m-sp-connect" data-fx-default data-fx-hints="ok:${t('Conectar Spotify')}">${t('Conectar ao Spotify')}</button>`
              : `<button type="button" class="fkc-btn fkm-btn-primary" data-m-tab="config" data-fx data-fx-group="content" data-fx-id="m-sp-cfg" data-fx-default data-fx-hints="ok:${t('Configurar')}">${t('Configurar Client ID')}</button>`}
          </div>
        </div>`;
    }

    const pb = spData.playback;
    const pct = pb && pb.durationMs > 0 ? Math.max(0, Math.min(100, Math.round((pb.progressMs / pb.durationMs) * 100))) : 0;
    const devs = spData.devices || [];
    const pls = spData.playlists || [];
    const tracks = spSearch.query.trim() ? (spSearch.tracks || []) : (spData.savedTracks || []);

    return `
      <div class="fkm-stage">
        <aside class="fkm-hero-player${pb && pb.playing ? ' is-playing' : ''}">
          ${pb && pb.cover ? `<div class="fkm-hero-bg" style="background-image:url('${esc(pb.cover)}')"></div>` : ''}
          <div class="fkm-hero-inner">
            <div class="fkm-hero-art-wrap">
              ${pb && pb.cover ? `<img class="fkm-hero-art" src="${esc(pb.cover)}" alt="" referrerpolicy="no-referrer" decoding="async">` : `<div class="fkm-hero-art fkm-now-empty">${ICON_MUSIC}</div>`}
            </div>
            <div class="fkm-hero-meta">
              <div class="fkm-hero-kicker"><i class="fkm-dot${pb && pb.playing ? ' on' : ''}"></i><span>${pb ? `${pb.playing ? t('Tocando agora') : t('Pausado')}${pb.deviceName ? ` · ${esc(pb.deviceName)}` : ''}` : t('Nenhuma reprodução ativa')}</span></div>
              <div class="fkm-hero-title">${esc((pb && pb.title) || t('Escolha uma playlist ou faixa'))}</div>
              <div class="fkm-hero-artist">${esc((pb && pb.artist) || 'Spotify Connect')}${pb && pb.album ? ` · ${esc(pb.album)}` : ''}</div>
              ${pb ? `<div class="fkm-now-bar-row"><span>${fmtMs(pb.progressMs)}</span><div class="fkm-bar"><i style="width:${pct}%"></i></div><span>${fmtMs(pb.durationMs)}</span></div>` : ''}
            </div>
            <div class="fkm-hero-ctrls">
              <button type="button" class="fkc-btn fkm-ctrl-btn" title="${t('Anterior')}" data-m-ctrl="previous" data-fx data-fx-group="content" data-fx-id="m-sp-prev" data-fx-hints="ok:${t('Anterior')}">${ICO_PREV}</button>
              <button type="button" class="fkc-btn fkm-ctrl-main" title="${pb && pb.playing ? t('Pausar') : t('Tocar')}" data-m-ctrl="${pb && pb.playing ? 'pause' : 'play'}" data-fx data-fx-group="content" data-fx-id="m-sp-pp" data-fx-default data-fx-hints="ok:${pb && pb.playing ? t('Pausar') : t('Tocar')}">${pb && pb.playing ? ICO_PAUSE : ICO_PLAY}<span>${pb && pb.playing ? t('Pausar') : t('Tocar')}</span></button>
              <button type="button" class="fkc-btn fkm-ctrl-btn" title="${t('Próxima')}" data-m-ctrl="next" data-fx data-fx-group="content" data-fx-id="m-sp-next" data-fx-hints="ok:${t('Próxima')}">${ICO_NEXT}</button>
            </div>
          </div>
        </aside>

        <div class="fkm-queue-col">
          <div class="fkm-search-row">
            <span class="fkm-search-ico">${ICO_SEARCH}</span>
            <input type="search" class="fkm-search" id="fkmSpSearch" placeholder="${t('Buscar músicas ou playlists no Spotify…')}" value="${esc(spSearch.query)}">
            <button type="button" class="fkc-btn fkm-btn-primary" data-m-sp="search" data-fx data-fx-group="content" data-fx-id="m-sp-search-btn" data-fx-hints="ok:${t('Buscar')}">${t('Buscar')}</button>
            <button type="button" class="fkc-btn fkm-icon-sq" title="${t('Atualizar')}" data-m-sp="refresh" data-fx data-fx-group="content" data-fx-id="m-sp-refresh" data-fx-hints="ok:${t('Atualizar')}">${ICO_REFRESH}</button>
          </div>

          <div class="fkm-sp-scroll">
            ${devs.length ? `
              <div class="fkm-sec">
                <h2>${t('Dispositivos Spotify Connect')}</h2>
                <div class="fkm-chips">
                  ${devs.map(d => `<button type="button" class="fkc-btn${d.active ? ' fkm-btn-primary' : ''}" data-m-dev="${esc(d.id)}" data-fx data-fx-group="content" data-fx-id="m-dev-${esc(d.id)}" data-fx-hints="ok:${t('Transferir áudio')}">${esc(d.name)}${d.active ? ' · Ativo' : ''}</button>`).join('')}
                </div>
              </div>
            ` : `<div class="fkm-hint-box">${t('Abra o Spotify no PC ou celular para aparecer como dispositivo ativo do Spotify Connect.')}</div>`}

            ${pls.length ? `
              <div class="fkm-sec">
                <h2>Suas playlists · ${pls.length}</h2>
                <div class="fkm-pl-grid">
                  ${pls.slice(0, 18).map(p => `
                    <button type="button" class="fkm-pl-card" data-m-play-ctx="${esc(p.uri)}" data-fx data-fx-group="content" data-fx-id="m-pl-${esc(p.id)}" data-fx-hints="ok:${t('Tocar playlist')}">
                      ${p.cover ? `<img class="fkm-pl-cover" src="${esc(p.cover)}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async">` : `<span class="fkm-pl-cover fkm-now-empty">${ICON_MUSIC}</span>`}
                      <span class="fkm-pl-name">${esc(p.name)}</span>
                      <span class="fkm-pl-sub">${p.tracksTotal} faixas</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${tracks.length ? `
              <div class="fkm-sec">
                <h2>${spSearch.query.trim() ? t('Resultados para "{busca}"', { busca: esc(spSearch.query) }) : t('Músicas curtidas')}</h2>
                <div class="fkm-track-list">
                  ${tracks.slice(0, 20).map(m => `
                    <button type="button" class="fkm-track-row" data-m-play-uri="${esc(m.uri)}" data-fx data-fx-group="content" data-fx-id="m-tr-${esc(m.id)}" data-fx-hints="ok:${t('Tocar faixa')}">
                      <span class="fkm-tr-cover-wrap">${m.cover ? `<img class="fkm-tr-cover" src="${esc(m.cover)}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async">` : ICON_MUSIC}</span>
                      <span class="fkm-tr-txt">
                        <span class="fkm-tr-title">${esc(m.title)}</span>
                        <span class="fkm-tr-artist">${esc(m.artist)}</span>
                      </span>
                      <span class="fkm-tr-dur">${t('Tocar')}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderDiscordTab() {
    if (dcWebOpen) {
      return `
        <div class="fkm-yt-wrap">
          <div class="fkm-yt-bar">
            <div class="fkm-yt-status">
              <i class="fkm-dot${dcState.webRunning ? ' on' : ''}"></i>
              <span>${t('Discord integrado · Amigos online, status, chats e chamadas')}</span>
            </div>
            <div class="fkm-yt-acts">
              <button type="button" class="fkc-btn" data-m-dc-web="back" data-fx data-fx-group="content" data-fx-id="m-dcw-back" data-fx-hints="ok:${t('Voltar')}">${t('Voltar')}</button>
              <button type="button" class="fkc-btn" data-m-dc-web="reload" data-fx data-fx-group="content" data-fx-id="m-dcw-reload" data-fx-hints="ok:${t('Recarregar')}">${t('Recarregar')}</button>
              <button type="button" class="fkc-btn fkm-btn-primary" data-m-dc-web="hide" data-fx data-fx-group="content" data-fx-id="m-dcw-hide" data-fx-default data-fx-hints="ok:${t('Voltar ao resumo')}">${t('Minimizar')}</button>
              <button type="button" class="fkc-btn" data-m-dc-web="destroy" data-fx data-fx-group="content" data-fx-id="m-dcw-close" data-fx-hints="ok:${t('Encerrar')}">${t('Encerrar')}</button>
            </div>
          </div>
          <div class="fkm-yt-stage" id="fkmDcWebStage"></div>
        </div>
      `;
    }

    const userLabel = dcState.user && (dcState.user.globalName || dcState.user.username);
    const actDetails = (dcState.activity && dcState.activity.details) || t('No Orbitals Game');
    const actState = (dcState.activity && dcState.activity.state) || t('Jogando na biblioteca');
    const statusText = dcState.connected
      ? t('Conectado · @{nome}', { nome: userLabel || 'Discord' })
      : (!dcState.enabled ? t('Rich Presence desativado') : (dcComp.installed ? t('Discord fechado no PC') : t('Discord não instalado')));
    const s1Done = !!dcState.connected || (!!dcComp.installed && !dcComp.installing);
    const s2Done = !!dcState.hasClientId;
    const defWeb = ' data-fx-default';

    return `
      <div class="fkm-sp-scroll">
        <div class="fkm-wizard">
          <div class="fkm-wiz-head">
            <div>
              <h2 class="fkm-empty-title">${t('Discord no Orbitals')}</h2>
              <p>${t('Veja amigos online, troque seu status, aceite ou inicie chamadas sem sair do aplicativo, ou sincronize com o app instalado no PC.')}</p>
            </div>
            <span class="fkm-pill${dcState.connected ? ' is-ok' : ''}">${esc(statusText)}</span>
          </div>

          <div class="fkm-dc-preview">
            <div class="fkm-dc-badge">${t('Prévia no perfil do Discord')}</div>
            <div class="fkm-dc-card">
              <div class="fkm-dc-avatar is-discord">${ICON_DISCORD}</div>
              <div class="fkm-dc-meta">
                <strong>${esc(actDetails)}</strong>
                <span>${esc(actState)}</span>
                <small>${dcState.showElapsed ? '00:42 decorrido · ' : ''}Rich Presence + Discord Web integrado</small>
              </div>
              <div class="fkm-dc-hero-cta">
                <button type="button" class="fkc-btn fkm-btn-primary" data-m-dc-web="open" data-fx data-fx-group="content" data-fx-id="m-dc-web-open"${defWeb} data-fx-hints="ok:${t('Abrir Discord aqui')}">${dcState.webRunning ? t('Retomar Discord aqui') : t('Abrir Discord aqui (Amigos e Calls)')}</button>
              </div>
            </div>
          </div>

          <div class="fkm-steps">
            <div class="fkm-step${dcState.connected ? ' is-done' : ''}">
              <span class="fkm-step-num">${dcState.connected ? '✓' : '1'}</span>
              <div class="fkm-step-body">
                <strong>${t('Discord no PC (Rich Presence + Áudio separado no Guia)')}</strong>
                <p>${dcState.connected
                  ? t('Conexão local ativa! O status já é atualizado automaticamente ao abrir e fechar jogos.')
                  : (dcComp.installed
                    ? t('Discord encontrado neste PC. Abra o aplicativo com sua conta logada para conectar e controlar áudio pelo Guia.')
                    : t('Instale o Discord Desktop oficial em 1 clique para exibir seus jogos no perfil.'))}</p>
                ${renderProgressBar(dcComp)}
                <div class="fkm-empty-acts">
                  ${!dcComp.installed
                    ? `<button type="button" class="fkc-btn" data-m-dc-comp="install" data-fx data-fx-group="content" data-fx-id="m-dc-install"${dcComp.installing ? ' disabled' : ''} data-fx-hints="ok:${t('Instalar Discord')}">${dcComp.installing ? t('Baixando Discord…') : t('Instalar Discord (1 clique)')}</button>`
                    : (!dcState.connected
                      ? `<button type="button" class="fkc-btn" data-m-dc-comp="launch" data-fx data-fx-group="content" data-fx-id="m-dc-launch" data-fx-hints="ok:${t('Abrir Discord')}">${t('Abrir App Desktop')}</button>`
                      : '')}
                  <button type="button" class="fkc-btn" data-m-dc="reconnect" data-fx data-fx-group="content" data-fx-id="m-dc-rec" data-fx-hints="ok:${t('Reconectar agora')}">${t('Reconectar agora')}</button>
                </div>
              </div>
            </div>

            <div class="fkm-step${s2Done ? ' is-done' : ''}">
              <span class="fkm-step-num">${s2Done ? '✓' : '2'}</span>
              <div class="fkm-step-body">
                <strong>${s2Done ? t('Identificação do Orbitals configurada') : t('Vincular nome "Orbitals Game" (única vez)')}</strong>
                ${s2Done ? `
                  <p>Application ID ativo${dcState.usingDefaultClientId ? ' (padrão embutido)' : ''}. Pronto para exibir seus jogos no Discord.</p>
                  <div class="fkm-empty-acts">
                    <button type="button" class="fkc-btn" data-m-tab="config" data-fx data-fx-group="content" data-fx-id="m-dc-edit-id" data-fx-hints="ok:${t('Editar ID avançado')}">${t('Alterar Application ID')}</button>
                  </div>
                ` : `
                  <p>${t('O Discord exige 1 ID público de aplicativo para exibir o título "Orbitals Game" (não precisa de verificação nem Client Secret). Crie um app ou copie o ID em')} <strong>${t('Informações gerais')}</strong> ${t('e cole abaixo:')}</p>
                  <label class="fkm-field">
                    <input type="text" id="fkmDiscordClientId" value="${esc(dcState.clientId || '')}" placeholder="${t('Ex.: 1234567890123456789 (17 a 22 dígitos)')}">
                  </label>
                  <div class="fkm-empty-acts">
                    <button type="button" class="fkc-btn" data-m-dc="portal" data-fx data-fx-group="content" data-fx-id="m-dc-portal" data-fx-hints="ok:${t('Abrir portal Discord')}">${t('1. Abrir Portal Discord')}</button>
                    <button type="button" class="fkc-btn fkm-btn-primary" data-m-dc="saveConnect" data-fx data-fx-group="content" data-fx-id="m-dc-save" data-fx-hints="ok:${t('Salvar e conectar')}">${t('2. Salvar e Conectar')}</button>
                  </div>
                `}
              </div>
            </div>

            <div class="fkm-step${s1Done && s2Done ? ' is-done' : ''}">
              <span class="fkm-step-num">3</span>
              <div class="fkm-step-body">
                <strong>${t('Preferências de exibição')}</strong>
                <div class="fkm-empty-acts">
                  <button type="button" class="fkc-btn" data-m-dc="toggleEnabled" data-fx data-fx-group="content" data-fx-id="m-dc-en" data-fx-hints="ok:${t('Ligar ou desligar')}">Ativo: ${dcState.enabled ? 'ON' : 'OFF'}</button>
                  <button type="button" class="fkc-btn" data-m-dc="toggleMenu" data-fx data-fx-group="content" data-fx-id="m-dc-menu" data-fx-hints="ok:${t('Alternar no menu')}">Mostrar no menu: ${dcState.showInMenu ? 'ON' : 'OFF'}</button>
                  <button type="button" class="fkc-btn" data-m-dc="toggleElapsed" data-fx data-fx-group="content" data-fx-id="m-dc-time" data-fx-hints="ok:${t('Alternar tempo')}">Tempo de sessão: ${dcState.showElapsed ? 'ON' : 'OFF'}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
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
            <span>${t('YouTube Music (API local)')}</span>
            <strong>${ytData.connected ? t('Conectado · {nome}', { nome: esc(ytData.providerLabel) }) : (ytData.needsAuth ? t('Aguardando autorização · {nome}', { nome: esc(ytData.providerLabel) }) : t('Não detectado (portas 26538 / 9863)'))}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>Spotify</span>
            <strong>${sp.connected ? t('Conectado · {nome}', { nome: esc((sp.profile && sp.profile.name) || t('Conta vinculada')) }) : (sp.authPending ? t('Aguardando autorização no navegador…') : t('Desconectado'))}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>${t('Discord (IPC local)')}</span>
            <strong>${dcState.connected
              ? t('Conectado · @{nome}', { nome: esc((dcState.user && (dcState.user.globalName || dcState.user.username)) || 'Discord') })
              : (!dcState.enabled ? t('Desativado') : (!dcState.hasClientId ? t('Informe o Application ID abaixo') : (esc(dcState.lastError) || t('Discord não encontrado aberto'))))}</strong>
          </div>
          <div class="fkm-cfg-row">
            <span>${t('Redirect URI (Spotify Developer)')}</span>
            <code>${esc(sp.redirectUri)}</code>
          </div>
        </div>

        <label class="fkm-field">
          <span>${t('Discord Application ID (Rich Presence · sem Client Secret, usa sua conta já aberta no PC)')}</span>
          <input type="text" id="fkmDiscordClientId" value="${esc(dcState.clientId || '')}" placeholder="${t('Ex.: 1234567890123456789 (17 a 22 dígitos)')}">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-dc="saveConnect" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-save" data-fx-hints="ok:${t('Salvar e conectar Discord')}">${t('Salvar e conectar Discord')}</button>
          <button type="button" class="fkc-btn" data-m-dc="toggleMenu" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-menu" data-fx-hints="ok:${t('Alternar no menu')}">No menu: ${dcState.showInMenu ? 'ON' : 'OFF'}</button>
          <button type="button" class="fkc-btn" data-m-dc="toggleElapsed" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-time" data-fx-hints="ok:${t('Alternar tempo')}">Tempo: ${dcState.showElapsed ? 'ON' : 'OFF'}</button>
          <button type="button" class="fkc-btn" data-m-dc="portal" data-fx data-fx-group="content" data-fx-id="m-cfg-dc-portal" data-fx-hints="ok:${t('Abrir portal Discord')}">${t('Criar Application ID')}</button>
        </div>

        <label class="fkm-field">
          <span>${t('Endereço local do YouTube Music Desktop (opcional · vazio = auto-detectar Pear 26538 / YTMDesktop 9863)')}</span>
          <input type="text" id="fkmYtLocalUrl" value="${esc(yt.localUrl || '')}" placeholder="http://127.0.0.1:26538">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-ytl="saveUrl" data-fx data-fx-group="content" data-fx-id="m-cfg-yt-save" data-fx-default data-fx-hints="ok:${t('Salvar e testar conexão')}">${t('Salvar e testar YouTube Music')}</button>
          ${yt.hasLocalToken ? `<button type="button" class="fkc-btn" data-m-ytl="clearToken" data-fx data-fx-group="content" data-fx-id="m-cfg-yt-clear" data-fx-hints="ok:${t('Limpar pareamento')}">${t('Limpar pareamento YT')}</button>` : ''}
        </div>

        <label class="fkm-field">
          <span>${t('Spotify Client ID (OAuth2 PKCE · sem Client Secret)')}</span>
          <input type="text" id="fkmClientId" value="${esc(sp.clientId || '')}" placeholder="${t('Cole o Client ID do seu app no Spotify Developer')}">
        </label>

        <div class="fkm-cfg-acts">
          <button type="button" class="fkc-btn fkm-btn-primary" data-m-sp="saveConnect" data-fx data-fx-group="content" data-fx-id="m-cfg-save" data-fx-hints="ok:${t('Salvar e conectar')}">${t('Salvar e conectar Spotify')}</button>
          ${sp.connected ? `<button type="button" class="fkc-btn" data-m-sp="disconnect" data-fx data-fx-group="content" data-fx-id="m-cfg-disc" data-fx-hints="ok:${t('Desconectar')}">${t('Desconectar Spotify')}</button>` : ''}
        </div>
        <p class="fkm-help">${t('O YouTube Music conecta apenas em localhost (127.0.0.1) usando a conta já logada no seu app desktop. Tokens ficam criptografados no Windows (safeStorage).')}</p>
      </div>
    `;
  }

  function syncDiscordWebBounds(updateOnly = false) {
    const a = api();
    if (!a) return;
    if (activeTab !== 'discord' || !dcWebOpen || !hostEl) {
      if (a.discordWebHide && !updateOnly) a.discordWebHide().catch(() => {});
      return;
    }
    const stage = hostEl.querySelector('#fkmDcWebStage');
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    const fn = updateOnly ? a.discordWebBounds : a.discordWebShow;
    if (fn) fn({ x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }).catch(() => {});
  }

  function onWinResize() {
    syncDiscordWebBounds(true);
  }

  function renderPage() {
    if (!hostEl) return;
    const tabsInner = TABS.map(t => `<button type="button" class="fkl-tab${activeTab === t.id ? ' sel' : ''}" data-m-tab="${t.id}"${isConsoleMode ? ' data-fx data-fx-tab data-fx-group="content"' : ''}>${esc(t.label)}</button>`).join('');
    const tabsBar = isConsoleMode
      ? `<nav class="fkl-tabs fkm-tabs" aria-label="${t('Serviços de música')}">${tabsInner}</nav>`
      : `<nav class="fkdl-tabs-std fkm-tabs-std" aria-label="${t('Serviços de música')}">${tabsInner}</nav>`;

    const body = activeTab === 'ytmusic'
      ? renderYtTab()
      : activeTab === 'spotify'
        ? renderSpotifyTab()
        : activeTab === 'discord'
          ? renderDiscordTab()
          : renderConfigTab();

    hostEl.innerHTML = `
      <section class="fkm-page${isConsoleMode ? ' is-console' : ' is-std'}" aria-label="${t('Música')}">
        <header class="fkm-head">
          <div class="fkm-title-wrap">
            ${ICON_MUSIC}
            <div>
              <h1 class="fkm-title">Apps</h1>
              <p class="fkm-sub">${t('YouTube Music, Spotify Connect e Discord integrados ao controle')}</p>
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

    if (activeTab === 'discord' && dcWebOpen) {
      requestAnimationFrame(() => syncDiscordWebBounds(false));
    } else {
      const a = api();
      if (a && a.discordWebHide && dcState.webVisible) a.discordWebHide().catch(() => {});
    }
  }

  async function runYtSearch(q) {
    const a = api();
    if (!a || !a.musicYtLocalSearch) return;
    ytSearch.query = String(q || '').trim();
    if (!ytSearch.query) { ytSearch.tracks = []; ytSearch.playlists = []; renderPage(); return; }
    statusMsg = `Buscando "${ytSearch.query}" no YouTube Music…`;
    updateBanner();
    try {
      const r = await a.musicYtLocalSearch(ytSearch.query);
      ytSearch.tracks = (r && r.tracks) || [];
      ytSearch.playlists = (r && r.playlists) || [];
      statusMsg = (ytSearch.tracks.length || ytSearch.playlists.length) ? '' : `Nenhum resultado para "${ytSearch.query}".`;
      renderPage();
    } catch (e) {
      statusMsg = t('Falha na busca: {erro}', { erro: e.message || e });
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
      statusMsg = t('Falha na busca do Spotify: {erro}', { erro: e.message || e });
      updateBanner();
    }
  }

  async function onPageClick(e) {
    if (!hostEl) return;
    const a = api();
    const tabBtn = e.target.closest('[data-m-tab]');
    if (tabBtn) {
      const nextTab = tabBtn.getAttribute('data-m-tab') || 'ytmusic';
      if (nextTab !== 'discord' && dcWebOpen) {
        dcWebOpen = false;
        if (a && a.discordWebHide) a.discordWebHide().catch(() => {});
      }
      activeTab = nextTab;
      statusMsg = '';
      renderPage();
      if (activeTab === 'ytmusic') { loadYtOverview({ silent: true }); loadCompanionStatuses(); }
      else if (activeTab === 'spotify') loadSpotifyOverview();
      else if (activeTab === 'discord') loadCompanionStatuses();
      if (pageEngine) pageEngine.enterGroup('content');
      return;
    }

    const dcWebBtn = e.target.closest('[data-m-dc-web]');
    if (dcWebBtn && a) {
      const act = dcWebBtn.getAttribute('data-m-dc-web');
      if (act === 'open') {
        dcWebOpen = true;
        renderPage();
      } else if (act === 'back' || act === 'reload') {
        if (a.discordWebNav) a.discordWebNav(act).catch(() => {});
      } else if (act === 'hide') {
        dcWebOpen = false;
        if (a.discordWebHide) await a.discordWebHide().catch(() => {});
        renderPage();
      } else if (act === 'destroy') {
        dcWebOpen = false;
        if (a.discordWebDestroy) await a.discordWebDestroy().catch(() => {});
        renderPage();
      }
      return;
    }

    const ytCompBtn = e.target.closest('[data-m-yt-comp]');
    if (ytCompBtn && a) {
      const act = ytCompBtn.getAttribute('data-m-yt-comp');
      if (act === 'install' && a.musicCompanionInstall) {
        statusMsg = t('Baixando e configurando YouTube Music Desktop…');
        updateBanner();
        try {
          const r = await a.musicCompanionInstall();
          if (r && r.status) pearComp = { ...pearComp, ...r.status };
          statusMsg = r && r.manualInstall
            ? t('Conclua o instalador na janela aberta e clique em "Verificar conexão".')
            : t('YouTube Music instalado e aberto! Entre na sua conta para conectar.');
          await loadCompanionStatuses();
          setTimeout(() => loadYtOverview({ silent: true }), 1800);
        } catch (err) {
          statusMsg = err.message || t('Falha ao instalar YouTube Music Desktop.');
          await loadCompanionStatuses();
        }
        return;
      }
      if (act === 'launch' && a.musicCompanionLaunch) {
        try {
          await a.musicCompanionLaunch();
          statusMsg = t('Abrindo YouTube Music Desktop com API ativada…');
          updateBanner();
          setTimeout(() => loadYtOverview({ silent: true }), 2200);
        } catch (err) {
          statusMsg = err.message || t('Não foi possível abrir o YouTube Music.');
          updateBanner();
        }
        return;
      }
    }

    const dcCompBtn = e.target.closest('[data-m-dc-comp]');
    if (dcCompBtn && a) {
      const act = dcCompBtn.getAttribute('data-m-dc-comp');
      if (act === 'install' && a.discordCompanionInstall) {
        statusMsg = t('Baixando instalador oficial do Discord…');
        updateBanner();
        try {
          const r = await a.discordCompanionInstall();
          if (r && r.status) dcComp = { ...dcComp, ...r.status };
          statusMsg = t('Instalador do Discord iniciado! Aguarde a abertura do Discord.');
          await loadCompanionStatuses();
        } catch (err) {
          statusMsg = err.message || t('Falha ao baixar Discord.');
          await loadCompanionStatuses();
        }
        return;
      }
      if (act === 'launch' && a.discordCompanionLaunch) {
        try {
          await a.discordCompanionLaunch();
          statusMsg = t('Abrindo Discord… conectando Rich Presence em instantes.');
          updateBanner();
          setTimeout(() => { if (a.discordReconnect) a.discordReconnect().catch(() => {}); }, 3500);
        } catch (err) {
          statusMsg = err.message || t('Não foi possível abrir o Discord.');
          updateBanner();
        }
        return;
      }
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
        statusMsg = err.message || t('Não foi possível controlar o YouTube Music.');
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
        statusMsg = err.message || t('Não foi possível trocar de música na fila.');
        updateBanner();
      }
      return;
    }

    const ytVidBtn = e.target.closest('[data-m-yt-vid]');
    if (ytVidBtn && a && a.musicYtLocalPlayVideo) {
      try {
        await a.musicYtLocalPlayVideo(ytVidBtn.getAttribute('data-m-yt-vid'));
        statusMsg = t('Reproduzindo faixa no YouTube Music.');
        updateBanner();
        setTimeout(() => loadYtOverview({ silent: true }), 450);
      } catch (err) {
        statusMsg = err.message || t('Não foi possível iniciar a faixa.');
        updateBanner();
      }
      return;
    }

    const ytSubBtn = e.target.closest('[data-m-ytsub]');
    if (ytSubBtn) {
      ytSubTab = ytSubBtn.getAttribute('data-m-ytsub') || 'home';
      statusMsg = '';
      renderPage();
      if (ytSubTab === 'home' && ytData.connected && ytData.canSearch && ytRecs.mood !== ytMood) loadYtRecommendations(ytMood);
      if (pageEngine) pageEngine.enterGroup('content');
      return;
    }

    const ytMoodBtn = e.target.closest('[data-m-yt-mood]');
    if (ytMoodBtn) {
      ytMood = ytMoodBtn.getAttribute('data-m-yt-mood') || 'all';
      renderPage();
      loadYtRecommendations(ytMood);
      return;
    }

    const oskBtn = e.target.closest('[data-m-osk]');
    if (oskBtn) {
      const k = oskBtn.getAttribute('data-m-osk');
      const inp = hostEl.querySelector('#fkmYtSearch');
      let cur = inp ? inp.value : ytSearch.query;
      if (k === 'BACK') cur = cur.slice(0, -1);
      else if (k === 'CLEAR') cur = '';
      else if (k === 'GO') { runYtSearch(cur); return; }
      else if (cur.length < 80) cur += (k === ' ' && (!cur || cur.endsWith(' ')) ? '' : k.toLowerCase());
      ytSearch.query = cur;
      if (inp) inp.value = cur;
      return;
    }

    const ytPlPlayBtn = e.target.closest('[data-m-yt-pl-play]');
    if (ytPlPlayBtn && a && a.musicYtLocalPlayPlaylist) {
      try {
        statusMsg = t('Iniciando playlist no YouTube Music…');
        updateBanner();
        await a.musicYtLocalPlayPlaylist({
          playlistId: ytPlPlayBtn.getAttribute('data-m-yt-pl-play'),
          title: ytPlPlayBtn.getAttribute('data-pl-title') || '',
          videoId: ytPlPlayBtn.getAttribute('data-pl-vid') || ''
        });
        statusMsg = '';
        setTimeout(() => loadYtOverview({ silent: true }), 500);
      } catch (err) {
        statusMsg = err.message || t('Não foi possível iniciar a playlist.');
        updateBanner();
      }
      return;
    }

    const ytPlSaveBtn = e.target.closest('[data-m-yt-pl-save]');
    if (ytPlSaveBtn && a && a.musicYtLocalSavePlaylist) {
      try {
        const r = await a.musicYtLocalSavePlaylist({
          playlistId: ytPlSaveBtn.getAttribute('data-m-yt-pl-save'),
          title: ytPlSaveBtn.getAttribute('data-pl-title') || '',
          author: ytPlSaveBtn.getAttribute('data-pl-author') || '',
          cover: ytPlSaveBtn.getAttribute('data-pl-cover') || '',
          videoId: ytPlSaveBtn.getAttribute('data-pl-vid') || ''
        });
        if (r && Array.isArray(r.playlists)) ytData.playlists = r.playlists;
        statusMsg = t('Playlist salva na sua Biblioteca!');
        renderPage();
      } catch (err) {
        statusMsg = err.message || t('Não foi possível salvar a playlist.');
        updateBanner();
      }
      return;
    }

    const ytPlDelBtn = e.target.closest('[data-m-yt-pl-del]');
    if (ytPlDelBtn && a && a.musicYtLocalRemovePlaylist) {
      try {
        const r = await a.musicYtLocalRemovePlaylist(ytPlDelBtn.getAttribute('data-m-yt-pl-del'));
        if (r && Array.isArray(r.playlists)) ytData.playlists = r.playlists;
        statusMsg = t('Playlist removida da Biblioteca.');
        renderPage();
      } catch (err) {
        statusMsg = err.message || t('Não foi possível remover a playlist.');
        updateBanner();
      }
      return;
    }

    const ytlBtn = e.target.closest('[data-m-ytl]');
    if (ytlBtn && a) {
      const act = ytlBtn.getAttribute('data-m-ytl');
      if (act === 'refresh') {
        statusMsg = t('Procurando YouTube Music local…');
        updateBanner();
        await loadYtOverview({ silent: false });
        statusMsg = ytData.connected ? '' : (ytData.needsAuth ? t('Cliente encontrado · clique em Autorizar conexão local.') : t('Nenhum cliente desktop encontrado nas portas 26538 ou 9863.'));
        updateBanner();
        return;
      }
      if (act === 'pair') {
        statusMsg = t('Aguardando autorização no aplicativo do YouTube Music…');
        updateBanner();
        try {
          await a.musicYtLocalPair();
          statusMsg = t('YouTube Music conectado!');
          await loadYtOverview({ silent: true });
        } catch (err) {
          statusMsg = err.message || t('Autorização não concluída.');
          updateBanner();
        }
        return;
      }
      if (act === 'search') {
        const inp = hostEl.querySelector('#fkmYtSearch');
        runYtSearch(inp ? inp.value : '');
        return;
      }
      if (act === 'importPl' && a.musicYtLocalSavePlaylist) {
        try {
          const urlVal = (hostEl.querySelector('#fkmYtPlUrl') || {}).value || '';
          const titleVal = (hostEl.querySelector('#fkmYtPlTitle') || {}).value || '';
          const r = await a.musicYtLocalSavePlaylist({ url: urlVal, title: titleVal });
          if (r && Array.isArray(r.playlists)) ytData.playlists = r.playlists;
          statusMsg = t('Playlist adicionada à Biblioteca!');
          renderPage();
        } catch (err) {
          statusMsg = err.message || t('Link de playlist inválido.');
          updateBanner();
        }
        return;
      }
      if (act === 'saveUrl') {
        try {
          const urlVal = (hostEl.querySelector('#fkmYtLocalUrl') || {}).value || '';
          const r = await a.musicYtLocalSetConfig({ url: urlVal });
          if (r && r.state) hubState = r.state;
          await loadYtOverview({ silent: true });
          statusMsg = ytData.connected ? t('Conectado a {nome}.', { nome: ytData.providerLabel }) : t('Endereço salvo. Abra o app desktop com a API local ativa.');
          renderPage();
        } catch (err) {
          statusMsg = err.message || t('Endereço local inválido.');
          updateBanner();
        }
        return;
      }
      if (act === 'clearToken') {
        const r = await a.musicYtLocalSetConfig({ clearToken: true });
        if (r && r.state) hubState = r.state;
        statusMsg = t('Pareamento do YouTube Music limpo.');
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
        statusMsg = err.message || t('Erro no controle Spotify (requer conta Premium e dispositivo ativo).');
        updateBanner();
      }
      return;
    }

    const devBtn = e.target.closest('[data-m-dev]');
    if (devBtn && a) {
      try {
        await a.musicSpotifyControl({ action: 'transfer', deviceId: devBtn.getAttribute('data-m-dev') });
        statusMsg = t('Áudio transferido para o dispositivo selecionado.');
        setTimeout(loadSpotifyOverview, 500);
      } catch (err) {
        statusMsg = err.message || t('Não foi possível transferir dispositivo.');
        updateBanner();
      }
      return;
    }

    const ctxCard = e.target.closest('[data-m-play-ctx]');
    if (ctxCard && a) {
      try {
        await a.musicSpotifyPlay({ contextUri: ctxCard.getAttribute('data-m-play-ctx') });
        statusMsg = t('Reproduzindo playlist no Spotify.');
        setTimeout(loadSpotifyOverview, 500);
      } catch (err) {
        statusMsg = err.message || t('Abra o Spotify em algum dispositivo para iniciar a reprodução.');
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
        statusMsg = err.message || t('Abra o Spotify em algum dispositivo para iniciar a faixa.');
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
          statusMsg = dcState.connected ? t('Discord Rich Presence conectado!') : (dcState.lastError || t('Configuração do Discord salva.'));
          renderPage();
        } else if (act === 'reconnect' && a.discordReconnect) {
          dcState = await a.discordReconnect();
          statusMsg = dcState.connected ? t('Discord Rich Presence conectado!') : (dcState.lastError || t('Discord não encontrado aberto.'));
          renderPage();
        } else if (act === 'toggleEnabled' && a.discordSetConfig) {
          dcState = await a.discordSetConfig({ enabled: !dcState.enabled });
          renderPage();
        } else if (act === 'toggleMenu' && a.discordSetConfig) {
          dcState = await a.discordSetConfig({ showInMenu: !dcState.showInMenu });
          renderPage();
        } else if (act === 'toggleElapsed' && a.discordSetConfig) {
          dcState = await a.discordSetConfig({ showElapsed: !dcState.showElapsed });
          renderPage();
        }
      } catch (err) {
        statusMsg = err.message || t('Erro ao salvar configuração do Discord.');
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
        statusMsg = t('Spotify desconectado.');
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
          statusMsg = t('Autorize o Orbitals Game na aba do navegador que abriu.');
          renderPage();
        } catch (err) {
          statusMsg = err.message || t('Não foi possível iniciar o login do Spotify.');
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
    dcWebOpen = !!(opts.openWeb && activeTab === 'discord');
    statusMsg = '';

    hostEl.addEventListener('click', onPageClick);
    if (!resizeBound) {
      window.addEventListener('resize', onWinResize);
      resizeBound = true;
    }
    renderPage();
    loadCompanionStatuses();
    if (activeTab === 'ytmusic') loadYtOverview({ silent: true });
    else if (activeTab === 'spotify') loadSpotifyOverview();

    pollTimer = setInterval(() => {
      if (!hostEl || isTypingInSearch()) return;
      if (activeTab === 'ytmusic') loadYtOverview({ silent: true });
      else if (activeTab === 'spotify' && hubState.spotify.connected) loadSpotifyOverview();
      else if (activeTab === 'discord' && !dcWebOpen) loadCompanionStatuses();
    }, 3500);
  }

  function unmount() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (resizeBound) {
      window.removeEventListener('resize', onWinResize);
      resizeBound = false;
    }
    const a = api();
    if (dcWebOpen && a && a.discordWebHide) a.discordWebHide().catch(() => {});
    dcWebOpen = false;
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
      const nextTab = order[(i + (act === 'rt' ? 1 : -1) + order.length) % order.length];
      if (nextTab !== 'discord' && dcWebOpen) {
        dcWebOpen = false;
        const a = api();
        if (a && a.discordWebHide) a.discordWebHide().catch(() => {});
      }
      activeTab = nextTab;
      statusMsg = '';
      renderPage();
      if (activeTab === 'ytmusic') { loadYtOverview({ silent: true }); loadCompanionStatuses(); }
      else if (activeTab === 'spotify') loadSpotifyOverview();
      else if (activeTab === 'discord') loadCompanionStatuses();
      if (engine) engine.enterGroup('content');
      return true;
    }
    if (act === 'x' && activeTab === 'ytmusic' && ytSubTab === 'search' && hostEl) {
      const inp = hostEl.querySelector('#fkmYtSearch');
      ytSearch.query = (inp ? inp.value : ytSearch.query).slice(0, -1);
      if (inp) inp.value = ytSearch.query;
      return true;
    }
    if (act === 'y' && activeTab === 'ytmusic' && ytSubTab === 'search' && hostEl) {
      const inp = hostEl.querySelector('#fkmYtSearch');
      const cur = inp ? inp.value : ytSearch.query;
      if (cur && !cur.endsWith(' ') && cur.length < 80) {
        ytSearch.query = cur + ' ';
        if (inp) inp.value = ytSearch.query;
      }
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
        if (hostEl && ((activeTab === 'discord' && !dcWebOpen) || activeTab === 'config') && !isTypingInSearch()) renderPage();
      });
    }
    if (a.discordState) {
      a.discordState().then(st => {
        if (st) dcState = { ...dcState, ...st };
      }).catch(() => {});
    }
    if (a.onCompanionProgress) {
      a.onCompanionProgress(p => {
        if (!p || !p.app) return;
        if (p.app === 'pear') {
          pearComp = { ...pearComp, ...p };
          if (p.stage === 'done') setTimeout(() => { loadCompanionStatuses(); loadYtOverview({ silent: true }); }, 1200);
        } else if (p.app === 'discord') {
          dcComp = { ...dcComp, ...p };
          if (p.stage === 'done') setTimeout(() => { loadCompanionStatuses(); }, 1500);
        }
        if (hostEl && (activeTab === 'ytmusic' || activeTab === 'discord') && !isTypingInSearch()) renderPage();
      });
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
