// [FORK] Orbitals Game Guide Overlay (renderer/home.js)
// Xbox PC / Compact Guide experience over fullscreen games (auto-paused!) and across all 3 Orbitals Game layouts.
(() => {
  'use strict';

  const api = window.home || { onOpen() {}, onButton() {}, onToast() {}, onPaused() {}, onAch() {}, act() {}, guide: null };
  const guideApi = api.guide || null;
  const $ = id => document.getElementById(id);

  const P = (d, fill) => fill
    ? `<path d="${d}" fill="currentColor"/>`
    : `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;

  const ICON = {
    // [FORK] (ALLY-MODO-CONTROLE fatia 3) portátil visto de frente: tela no meio, direcional e botões nas laterais
    handheld: P('M2.5 9a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3zM8 8.5h8v7H8zM4.8 12h1.4M5.5 11.3v1.4M18 11.2v.1M18.8 12.6v.1'),
    corner: P('M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12.5 8.5H17v4h-4.5z'), // [FORK] vídeo no canto
    minus: P('M5 12h14'),
    tabHome: P('M4 10.8 12 4l8 6.8V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.3h-4.6v5.3H5.5A1.5 1.5 0 0 1 4 19z'),
    tabSettings: P('M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM19.4 13.5l1.6 1.2-1.8 3.1-1.9-.6a7.4 7.4 0 0 1-1.6.9L15.3 20h-3.6l-.4-1.9a7.4 7.4 0 0 1-1.6-.9l-1.9.6-1.8-3.1 1.6-1.2a7 7 0 0 1 0-1.9L6 10.4l1.8-3.1 1.9.6c.5-.4 1-.7 1.6-.9L11.7 5h3.6l.4 1.9c.6.2 1.1.5 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a7 7 0 0 1 0 1.9z'),
    tabPads: P('M6.5 8h11a4.5 4.5 0 0 1 4.3 5.8l-.9 3a2.6 2.6 0 0 1-4.3 1.1l-1.8-1.9H9.2l-1.8 1.9a2.6 2.6 0 0 1-4.3-1.1l-.9-3A4.5 4.5 0 0 1 6.5 8zM8 11v3M6.5 12.5h3M15.5 11.8h.01M17.5 13.2h.01'),
    tabCaptures: P('M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5zM12 9.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z'),
    tabPerf: P('M5 5h3v3H5zM10.5 5h3v3h-3zM16 5h3v3h-3zM5 10.5h3v3H5zM10.5 10.5h3v3h-3zM16 10.5h3v3h-3zM5 16h3v3H5zM10.5 16h3v3h-3zM16 16h3v3h-3z', true),

    resume: P('M8 5.5v13l11-6.5z', true),
    pause: P('M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', true),
    fps: '<rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="14.6" text-anchor="middle" font-size="7.2" font-weight="700" font-family="inherit" fill="currentColor" stroke="none" letter-spacing="0.4">FPS</text>',
    save: P('M12 4v10m0 0-4-4m4 4 4-4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3'),
    load: P('M12 15V5m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3'),
    record: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="currentColor"/>',
    shot: P('M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5zM12 9.1a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z'),
    quit: P('M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10'),
    power: P('M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0'),
    mic: P('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM19 10v1a7 7 0 0 1-14 0v-1M12 18v3M8 21h8'),
    micOff: P('M3 3l18 18M9 9v2a3 3 0 0 0 5.1 2.1M15 9V6a3 3 0 0 0-5.7-1.3M19 10v1a7 7 0 0 1-1.5 4.3M5 10v1a7 7 0 0 0 10.5 6M12 18v3M8 21h8'),
    vol: P('M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.8a9 9 0 0 1 0 12.4'),
    volMute: P('M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6'),
    kbd: P('M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8'),
    desktop: P('M3 5h18v11H3zM8 20h8M12 16v4'),
    layout: P('M4 5h16v5H4zM4 13h7v6H4zM14 13h6v6h-6z'),
    bt: P('M7 7l10 10-5 4V3l5 4L7 17'),
    btOff: P('M3 3l18 18M12 12v9l5-4-3.2-3.2M12 7.5V3l5 4-2.4 2'),
    wifi: P('M2 8.8a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01'),
    airplane: P('M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z'),
    cursor: P('M5 3l14 8-6.5 1.8L9.8 19z'),
    headset: P('M4 13v-1a8 8 0 0 1 16 0v1M4 13h2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-3a1 1 0 0 1 1-1zm16 0h-2a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2v-3a1 1 0 0 0-1-1z'),
    search: P('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2'),
    sleep: P('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
    restart: P('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7'),
    shutdown: P('M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0'),
    quitapp: P('M6 6l12 12M18 6L6 18'),
    note: P('M7 3.5h7.5L19 8v12.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM14 3.5V8.5h5M9 12h7M9 15.5h7M9 9h3'),
    sync: P('M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1M17.5 3.5v3.6h-3.6M6.5 20.5v-3.6h3.6'),
    ach: P('M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3.5 4.5M16 6h3a3 3 0 0 1-3.5 4.5M12 13v4M8.5 20.5h7M10 17h4v3.5h-4z'),
    back: P('M15 5l-7 7 7 7'),
    folder: P('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'),
    check: P('M5 12.5l4.5 4.5L19 7.5'),
    music: P('M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'),
    mediaPrev: P('M6 5h2v14H6zM18 6l-8.5 6L18 18z', true),
    mediaNext: P('M16 5h2v14h-2zM6 6l8.5 6L6 18z', true),
    mixer: P('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'),
    download: P('M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2'),
    user: P('M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'),
    users: P('M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'),
    discord: P('M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.01.06.02.09.01 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z', true)
  };

  // [FORK] A barra e os atalhos de ombro compartilham a mesma ordem.
  const TABS = [
    { id: 'home', title: 'Início', icon: 'tabHome' },
    { id: 'music', title: 'Música', icon: 'music' },
    { id: 'captures', title: 'Capturas', icon: 'tabCaptures' },
    { id: 'pads', title: 'Controles', icon: 'tabPads' },
    { id: 'perf', title: 'Desempenho', icon: 'tabPerf' },
    { id: 'profile', title: 'Perfil', icon: 'user' },
    { id: 'settings', title: 'Configurações', icon: 'tabSettings' }
  ];
  const pads = window.OrbitalsPads;
  let folders = [];
  let replayBusy = false;
  async function setBuffer(enabled) {
    if (!guideApi || replayBusy) return;
    replayBusy = true;
    try {
      const result = await guideApi.toggleReplayBuffer(enabled);
      if (result.state) Object.assign(sys.videoRec, result.state);
      showToast(result.ok ? (enabled ? 'Buffer ativado a partir de agora' : 'Buffer desativado') : result.error || 'Buffer indisponível');
      if (open && subView === 'buffer') leaveSubView();
      else if (open) render();
    } catch { showToast('Falha ao configurar o buffer'); }
    finally { replayBusy = false; }
  }
  const visibleTabs = () => TABS;

  const HOLD_ACTIONS = new Set(['quit', 'restart', 'shutdown', 'quitapp']);
  const HOLD_MS = 850;

  let open = false;
  let info = {};
  let activeTab = 'home';
  let subView = null; // null | 'bluetooth' | 'audioOut' | 'network' | 'power' | 'ach'
  let parentSelMemory = {};
  let rows = []; // current interactive rows: { id, hold?, kind?, onChoose, onStep?, ... }
  let sel = 0;

  // Live system state from guide:state
  let sys = {
    loading: false,
    btBusy: false,
    scanningBt: false,
    scannedDevices: [],
    audio: { volume: 60, muted: false, outputId: '', outputName: 'Padrão do Windows', outputs: [], hasMic: false, micMuted: false, micName: '' },
    media: { active: false, status: 'Closed', playing: false, title: '', artist: '', album: '', appName: '', thumbnail: '', canPlayPause: true, canNext: true, canPrev: true },
    musicGuide: null,
    musicSection: 'queue',
    loadingMusicGuide: false,
    sessions: [],
    loadingMedia: false,
    bluetooth: { available: true, enabled: false, adapterName: 'Bluetooth', devices: [] },
    network: { connected: true, type: 'Rede', name: 'Conectado', wifiAvailable: false, wifiEnabled: false, airplaneMode: false },
    perf: { cpuPct: 0, ramUsedGb: 0, ramTotalGb: 0, ramPct: 0, gpuPct: null, gpuTemp: null, gpuName: '', batteryPct: null, charging: false, drives: [] },
    config: { fpsHotkey: 'ctrl+o', fpsOverlayPosition: 'top-left', guideHotkey: 'Alt+G', autoPauseOnGuide: true, gamepadCursor: false, compactMode: true },
    fpsEnabled: false,
    fpsOverlay: { enabled: false, level: 0, levelLabel: 'Desligado', shortLabel: 'Desligado', position: 'top-left', positionLabel: 'Superior esquerdo' },
    discord: { enabled: true, hasClientId: false, connected: false, user: null, activity: null, lastError: '' },
    videoRec: { available: false, recording: false, elapsedSec: 0, replayEnabled: false, replayActive: false },
    achCapture: { screenshot: false, clip: false },
    autoCapture: { enabled: false, intervalMinutes: 30 },
    recentGames: [],
    recentCaptures: [],
    pads: [],
    activeLayout: 'platform-hub',
    isFullscreen: true
  };

  let clockT = 0, perfT = 0, toastT = 0, sndT = 0;
  let holdT = 0, holdStart = 0, holdShown = 0, holdFull = false;
  let repeatDir = null, repeatTimer = 0, volDebounceT = 0;

  // ---------- Audio Cues & Helpers ----------
  const cue = (name, o) => {
    if (!window.Sound) return;
    try { Sound.play(name, o); } catch {}
  };
  const swapAB = () => !!(info && info.confirmButton === 'b');
  function glyph(which) {
    const g = info && info.glyphs;
    const bottom = (which === 'ok') !== swapAB();
    return g === 'ps' ? (bottom ? '✕' : '○') : g === 'nintendo' ? (bottom ? 'B' : 'A') : (bottom ? 'A' : 'B');
  }
  function glyphX(k) {
    const g = info && info.glyphs;
    return (g === 'ps' ? { x: '□', y: '△', lb: 'L1', rb: 'R1' } : g === 'nintendo' ? { x: 'Y', y: 'X', lb: 'L', rb: 'R' } : { x: 'X', y: 'Y', lb: 'LB', rb: 'RB' })[k] || k.toUpperCase();
  }
  function fmtElapsed(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60 ? (m % 60) + 'm' : ''}`.trim();
  }
  function showToast(msg) {
    if (!msg) return;
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2300);
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // [FORK] Guia: sessão, próximas conquistas e capturas da sessão (docs/GUIA-NOTIFICACOES-PLAN.md, fatia 4)
  let nextAch = null; // Contagem de conquistas da sessão atual.
  const hhmm = ms => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const sessionText = () => (info && info.startedAt ? `Esta sessão ${fmtElapsed(Date.now() - info.startedAt)} · Começou às ${hhmm(info.startedAt)}` : '');
  const normName = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const sessionCaptures = () => (info && info.startedAt ? (sys.recentCaptures || []).filter(c => Number(c.at) >= info.startedAt - 2000) : []);
  const gameCaptures = () => { const k = normName(info && info.title); return k ? (sys.recentCaptures || []).filter(c => normName(c.gameName) === k) : []; };
  function pickNextAch(p) {
    return { total: Number(p?.total) || p?.achievements?.length || 0, earned: Number(p?.earned) || 0 };
  }
  function loadNextAch() {
    if (nextAch !== null || !api.achList) return;
    nextAch = 'load';
    Promise.resolve(api.achList(false)).then(p => { nextAch = pickNextAch(p); if (open && activeTab === 'home' && !subView) render(); }, () => { nextAch = { list: [], total: 0, earned: 0 }; });
  }
  // [FORK] Anotações do jogo no Guia: as mesmas do menu Anotações do Desktop, achadas pelo id ou pelo nome do jogo.
  let guideNotes = null; // null: não pedido; 'load'; { notes, lastSync }
  let notesSyncing = false;
  let noteOpen = null; // anotação aberta na leitura
  const gameRef = () => ({ gameId: (info && info.gameId) || '', title: (info && info.title) || '' });
  function loadGuideNotes() {
    if (guideNotes !== null || !guideApi || !guideApi.notes) return;
    guideNotes = 'load';
    Promise.resolve(guideApi.notes(gameRef()))
      .then(r => { guideNotes = r || { notes: [] }; if (open && (subView === 'notes' || (activeTab === 'home' && !subView))) render(); },
        () => { guideNotes = { notes: [] }; });
  }
  async function syncGuideNotes() {
    if (notesSyncing || !guideApi || !guideApi.notesSync) return;
    notesSyncing = true;
    render();
    try {
      const r = await guideApi.notesSync(gameRef());
      guideNotes = r || { notes: [] };
      const partes = [];
      if (r && r.recebidas) partes.push(`${r.recebidas} nova${r.recebidas > 1 ? 's' : ''}`);
      if (r && r.enviadas) partes.push(`${r.enviadas} jogo${r.enviadas > 1 ? 's' : ''} enviado${r.enviadas > 1 ? 's' : ''}`);
      showToast(partes.length ? 'Anotações sincronizadas · ' + partes.join(' · ') : 'Anotações em dia');
    } catch (e) {
      showToast(String((e && e.message) || 'Não deu para sincronizar as anotações').replace(/^Error:\s*/, ''));
    } finally {
      notesSyncing = false;
      if (open) render();
    }
  }
  const notesList = () => (guideNotes && guideNotes !== 'load' && Array.isArray(guideNotes.notes) ? guideNotes.notes : []);

  // [FORK] Amigos jogando no Guia: o main devolve o bloco pronto (guideBlock em main/fork/steam-friends.js).
  // [FORK] vídeo no canto (docs/YOUTUBE-NO-CANTO-PLAN.md)
  const corner = window.FORK_GUIDE_CORNER.create({ api: guideApi, changed: () => { if (open && (subView === 'corner' || (activeTab === 'home' && !subView))) renderSame(); }, failed: () => showToast('O vídeo não respondeu') });
  const guideWindows = window.FORK_GUIDE_WINDOWS ? window.FORK_GUIDE_WINDOWS.create({ api: guideApi, changed: () => { if (open && subView === 'windows') renderSame(); }, showToast, closeGuide: () => close('resume') }) : null;
  const guideDisplayPower = window.FORK_GUIDE_DISPLAY_POWER ? window.FORK_GUIDE_DISPLAY_POWER.create({ api: guideApi, changed: () => { if (open && subView === 'displayPower') renderSame(); }, showToast }) : null;
  const guideAi = window.FORK_GUIDE_AI ? window.FORK_GUIDE_AI.create({ api: guideApi, getInfo: () => info, changed: () => { if (open && subView === 'ai') renderSame(); }, showToast }) : null;
  let guideFriends = null; // null: não pedido; 'load'; { show, label, friends }
  function loadGuideFriends() {
    if (guideFriends !== null || !guideApi || !guideApi.steamFriends) return;
    guideFriends = 'load';
    Promise.resolve(guideApi.steamFriends({ title: info && info.title, gameId: info && info.gameId }))
      .then(b => { guideFriends = b || { show: false, friends: [] }; if (open && activeTab === 'home' && !subView && guideFriends.show) render(); },
        () => { guideFriends = { show: false, friends: [] }; });
  }
  // Iniciais e gradiente iguais aos do painel de amigos (console-friends.js): sem foto, o avatar não vira ícone genérico.
  function friendInitials(f) {
    const parts = String((f && f.nome) || '').trim().split(/\s+/).filter(Boolean);
    let h = 0;
    for (const c of String((f && f.steamid) || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return { text: ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase(), grad: (h % 8) + 1 };
  }
  function openFriendsPanel() {
    close('resume');
    if (guideApi && guideApi.openFriends) Promise.resolve(guideApi.openFriends()).catch(() => {});
  }
  const capGrid = list =>'<div class="cap-grid">' + list.map(c => `
          <div class="cap-card${c.type === 'video' ? ' is-video' : ''}">
            <img src="${esc(c.thumbUrl)}" alt="" loading="lazy">
            <span>${esc(c.at ? hhmm(c.at) : c.gameName)}${c.type === 'video' ? ' · Clipe' : ''}</span>
          </div>`).join('') + '</div>';

  function updateClockAndStatus() {
    $('clock').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const dot = $('topBtBadge');
    if (dot) {
      const connCount = ((sys.bluetooth && sys.bluetooth.devices) || []).filter(d => d.connected).length;
      dot.className = 'status-dot' + (connCount > 0 ? ' conn' : (sys.bluetooth && sys.bluetooth.enabled ? ' on' : ''));
      dot.title = connCount > 0
        ? `Bluetooth: ${connCount} conectado(s)`
        : (sys.bluetooth && sys.bluetooth.enabled ? 'Bluetooth ativado' : 'Bluetooth desativado');
    }
    const timeEl = document.getElementById('livePlayTime');
    if (timeEl && info && info.startedAt) {
      timeEl.textContent = sessionText();
    }
  }

  // ---------- Refresh System State ----------
  async function refreshState(opts = {}) {
    if (!guideApi) return;
    try {
      const data = await guideApi.getState({
        force: !!opts.force,
        includePerf: activeTab === 'perf' || !!opts.includePerf,
        skipBtDevices: !!opts.skipBtDevices
      });
      if (data) {
        if (data.audio) sys.audio = data.audio;
        if (data.media) sys.media = data.media;
        if (data.bluetooth) sys.bluetooth = data.bluetooth;
        if (data.network) sys.network = data.network;
        if (data.perf) sys.perf = data.perf;
        if (data.config) sys.config = data.config;
        if (typeof data.fpsEnabled === 'boolean') sys.fpsEnabled = data.fpsEnabled;
        if (data.fpsOverlay && typeof data.fpsOverlay === 'object') {
          sys.fpsOverlay = { ...sys.fpsOverlay, ...data.fpsOverlay };
          sys.fpsEnabled = !!sys.fpsOverlay.enabled;
        }
        if (data.discord && typeof data.discord === 'object') {
          sys.discord = { ...sys.discord, ...data.discord };
        }
        if (data.videoRec && typeof data.videoRec === 'object') {
          sys.videoRec = { ...sys.videoRec, ...data.videoRec };
        }
        if (data.achCapture && typeof data.achCapture === 'object') {
          sys.achCapture = { ...sys.achCapture, ...data.achCapture };
        }
        if (data.autoCapture && typeof data.autoCapture === 'object') {
          sys.autoCapture = { ...sys.autoCapture, ...data.autoCapture };
        }
        if (Array.isArray(data.recentGames)) sys.recentGames = data.recentGames;
        if (Array.isArray(data.recentCaptures)) sys.recentCaptures = data.recentCaptures;
        if (Array.isArray(data.pads)) sys.pads = data.pads;
        if (data.activeLayout) sys.activeLayout = data.activeLayout;
        if (data.activeTheme) sys.activeTheme = data.activeTheme; // [FORK] sem isto o atalho do tema sempre dizia "Atual: Padrão"
        if (typeof data.isFullscreen === 'boolean') sys.isFullscreen = data.isFullscreen;
        if ('ally' in data) sys.ally = data.ally; // [FORK] (ALLY-MODO-CONTROLE fatia 3)
        if (data.updateInfo) sys.updateInfo = data.updateInfo;
      }
      updateClockAndStatus();
      if (open && subView !== 'ach' && !pads?.isTesting()) render();
    } catch {}
  }

  async function refreshPerfOnly() {
    if (!open || activeTab !== 'perf' || !guideApi) return;
    try {
      const p = await guideApi.getPerf();
      if (p) {
        sys.perf = p;
        if (open && activeTab === 'perf' && !subView) render();
      }
    } catch {}
  }

  function syncPerfTimer() {
    clearInterval(perfT);
    perfT = 0;
    if (open && activeTab === 'perf' && !subView) {
      refreshPerfOnly();
      perfT = setInterval(refreshPerfOnly, 2200);
    }
  }

  // ---------- Top Tabs Rendering ----------
  function renderTabs() {
    const host = $('guideTabs');
    if (!host) return;
    $('guidePrevious').textContent = glyphX('lb');
    $('guideNext').textContent = glyphX('rb');
    $('btnLb').textContent = glyphX('lb');
    $('btnRb').textContent = glyphX('rb');
    const tabs = visibleTabs();
    host.innerHTML = tabs.map(t => `
      <button type="button" class="gtab${t.id === activeTab ? ' active' : ''}" data-tab="${t.id}" tabindex="-1" title="${esc(t.title)}">
        <svg viewBox="0 0 24 24">${ICON[t.icon] || ''}</svg>
      </button>
    `).join('');
  }

  function switchTab(dirOrId) {
    cancelHold();
    stopRepeat();
    if (subView === 'ach') achReset();
    document.body.classList.remove('in-wins');
    subView = null;
    const tabs = visibleTabs();
    if (typeof dirOrId === 'string') {
      activeTab = tabs.some(t => t.id === dirOrId) ? dirOrId : tabs[0].id;
    } else {
      const curIdx = tabs.findIndex(t => t.id === activeTab);
      const idx = curIdx >= 0 ? curIdx : 0;
      const next = (idx + dirOrId + tabs.length) % tabs.length;
      activeTab = tabs[next].id;
    }
    sel = 0;
    renderTabs();
    render();
    syncPerfTimer();
    if (activeTab === 'music') refreshGuideMusic();
    cue('tick', { dir: 1 });
  }

  let notesReturnSel = 0;
  function openSubView(name) {
    cancelHold();
    if (!subView) parentSelMemory[activeTab] = sel;
    if (name === 'ach') {
      const context = $('gameContext');
      if (context) {
        context.replaceChildren(...Array.from($('bladeBody').children, node => node.cloneNode(true)));
        context.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
        context.querySelectorAll('.sel').forEach(node => node.classList.remove('sel'));
      }
    }
    subView = name;
    sel = 0;
    if (name === 'ach') {
      enterAch();
      return;
    }
    if (name === 'mixer') {
      refreshMediaAndSessions({ includeThumb: true });
    }
    render();
    cue('open');
  }

  // [FORK] (ALLY-MODO-CONTROLE fatia 3) os três modos; a troca leva ~2 s no chip
  const ALLY_MODES = [
    { id: 'controle', icon: 'tabPads', label: 'Controle', sub: 'Analógicos e botões funcionam como gamepad' },
    { id: 'desktop', icon: 'cursor', label: 'Desktop', sub: 'Analógico move o mouse. No Orbitals, LB, RB e o Guia param' },
    { id: 'auto', icon: 'sync', label: 'Automático', sub: 'Controle no Console e nos jogos; desktop fora deles' }
  ];
  const allyHwLabel = hw => (hw === 'desktop' ? 'desktop' : hw === 'controle' ? 'controle' : '—');
  let allyBusy = false;
  async function chooseAllyMode(mode) {
    if (!guideApi || !guideApi.allySetMode || allyBusy) return;
    // (22/12) o modo já marcado também vai ao chip: o Command Center troca por fora e o Orbitals não fica sabendo
    allyBusy = true;
    showToast('Trocando o modo dos analógicos…');
    try {
      const r = await guideApi.allySetMode(mode);
      if (r && r.state) sys.ally = r.state;
      if (!r || !r.ok) showToast(r && r.reason === 'no-device' ? 'Controle do Ally não encontrado' : 'Não foi possível trocar o modo');
    } catch {
      showToast('Não foi possível trocar o modo');
    } finally {
      allyBusy = false;
      if (open && subView !== 'ach') render();
    }
  }

  function leaveSubView() {
    if (subView === 'padTypes' || subView === 'padDevices') return openSubView('controller');
    if (subView === 'note') { noteOpen = null; subView = 'notes'; sel = notesReturnSel; render(); cue('back'); return; }
    cancelHold();
    if (subView === 'ach') {
      leaveAch();
      return;
    }
    document.body.classList.remove('in-wins');
    subView = null;
    sel = parentSelMemory[activeTab] || 0;
    render();
    cue('back');
  }

  // ---------- Actions & Volume Control ----------
  function stepVolume(delta) {
    const cur = Number(sys.audio.volume) || 0;
    const next = Math.max(0, Math.min(100, cur + delta));
    if (next === cur && !sys.audio.muted) return;
    sys.audio.volume = next;
    if (next > 0) sys.audio.muted = false;
    updateVolumeDomOnly();
    cue('tick', { dir: delta > 0 ? 1 : -1 });
    clearTimeout(volDebounceT);
    volDebounceT = setTimeout(() => {
      if (guideApi) guideApi.setVolume(sys.audio.volume).catch(() => {});
    }, 35);
  }

  function updateVolumeDomOnly() {
    const fill = document.querySelector('.vol-fill');
    const thumb = document.querySelector('.vol-thumb');
    const pct = document.querySelector('.vol-pct');
    const mbox = document.querySelector('.vol-mute-box');
    const v = sys.audio.muted ? 0 : Math.max(0, Math.min(100, Number(sys.audio.volume) || 0));
    if (fill) fill.style.width = `${v}%`;
    if (thumb) thumb.style.left = `${v}%`;
    if (pct) pct.textContent = sys.audio.muted ? 'Mudo' : `${Math.round(sys.audio.volume)}%`;
    if (mbox) {
      mbox.classList.toggle('muted', !!sys.audio.muted);
      mbox.innerHTML = `<svg viewBox="0 0 24 24">${sys.audio.muted ? ICON.volMute : ICON.vol}</svg>`;
    }
  }

  let appVolTimers = new Map();

  async function refreshGuideMusic() {
    if (!guideApi || !guideApi.musicData) return;
    sys.loadingMusicGuide = true;
    try {
      const [mg] = await Promise.all([
        guideApi.musicData(),
        refreshMediaAndSessions({ includeThumb: true })
      ]);
      if (mg && typeof mg === 'object') sys.musicGuide = mg;
    } catch {}
    sys.loadingMusicGuide = false;
    if (open && activeTab === 'music' && !subView) render();
  }

  async function refreshMediaAndSessions(opts = {}) {
    if (!guideApi || !guideApi.getMedia) return;
    sys.loadingMedia = true;
    try {
      const r = await guideApi.getMedia({ includeThumb: !!opts.includeThumb });
      if (r) {
        if (r.media) sys.media = r.media;
        if (Array.isArray(r.sessions)) sys.sessions = r.sessions;
      }
    } catch {}
    sys.loadingMedia = false;
    if (open && subView !== 'ach') render();
  }

  async function sendMediaAction(action) {
    if (!guideApi || !guideApi.mediaControl) return;
    cue('tick', { dir: action === 'prev' ? -1 : 1 });
    try {
      const r = await guideApi.mediaControl(action);
      if (r && r.media) {
        const keepThumb = sys.media && sys.media.title === r.media.title ? sys.media.thumbnail : '';
        sys.media = { ...r.media, thumbnail: r.media.thumbnail || keepThumb };
      }
      if (open && subView !== 'ach') render();
    } catch {
      showToast('Não foi possível controlar a mídia');
    }
  }

  function stepAppVolume(pid, delta) {
    const s = (sys.sessions || []).find(x => x.pid === pid);
    if (!s) return;
    const next = Math.max(0, Math.min(100, (Number(s.volume) || 0) + delta));
    if (next === s.volume && !s.muted) return;
    s.volume = next;
    if (next > 0) s.muted = false;
    const row = document.querySelector(`.app-vol-row[data-pid="${pid}"]`);
    if (row) {
      const v = s.muted ? 0 : s.volume;
      const fill = row.querySelector('.vol-fill');
      const thumb = row.querySelector('.vol-thumb');
      const pct = row.querySelector('.vol-pct');
      if (fill) fill.style.width = `${v}%`;
      if (thumb) thumb.style.left = `${v}%`;
      if (pct) pct.textContent = s.muted ? 'Mudo' : `${Math.round(s.volume)}%`;
    }
    cue('tick', { dir: delta > 0 ? 1 : -1 });
    clearTimeout(appVolTimers.get(pid));
    appVolTimers.set(pid, setTimeout(() => {
      appVolTimers.delete(pid);
      if (guideApi && guideApi.setAppVolume) guideApi.setAppVolume(pid, s.volume).catch(() => {});
    }, 35));
  }

  function applyFpsOverlayState(res) {
    if (!res || typeof res !== 'object') return;
    sys.fpsOverlay = { ...sys.fpsOverlay, ...res };
    if (typeof res.enabled === 'boolean') sys.fpsEnabled = res.enabled;
  }

  async function triggerFpsOverlay() {
    if (!guideApi) return;
    try {
      // [FORK] Ciclo estilo ROG Ally: Desligado -> Só FPS -> Compacto -> Completo (3 cards) -> Desligado
      const res = guideApi.fpsCycleLevel ? await guideApi.fpsCycleLevel() : await guideApi.toggleFps();
      applyFpsOverlayState(res);
      cue(sys.fpsEnabled ? 'open' : 'back');
      showToast(sys.fpsEnabled ? `Overlay de desempenho: ${sys.fpsOverlay.levelLabel || 'Ativo'}` : 'Overlay de desempenho desativado');
      render();
    } catch {
      showToast('Não foi possível alternar o overlay de desempenho');
    }
  }

  async function cycleFpsOverlayLevel() {
    if (!guideApi || !guideApi.fpsCycleLevel) return;
    try {
      const res = await guideApi.fpsCycleLevel();
      applyFpsOverlayState(res);
      cue('tick', { dir: 1 });
      showToast(`Overlay: ${sys.fpsOverlay.levelLabel || 'Desligado'}`);
      render();
    } catch {
      showToast('Não foi possível alterar o modo do overlay');
    }
  }

  async function cycleFpsOverlayPosition() {
    if (!guideApi || !guideApi.fpsCyclePosition) return;
    try {
      const res = await guideApi.fpsCyclePosition();
      applyFpsOverlayState(res);
      cue('tick', { dir: 1 });
      showToast(`Posição do overlay: ${sys.fpsOverlay.positionLabel || sys.fpsOverlay.position}`);
      render();
    } catch {
      showToast('Não foi possível alterar a posição do overlay');
    }
  }


  const GUIDE_HOTKEY_PRESETS = ['Alt+G', 'Ctrl+Shift+G', 'Ctrl+Alt+G', 'F9', 'F13', 'off'];
  async function cycleGuideHotkey() {
    if (!guideApi) return;
    const cur = String((sys.config && sys.config.guideHotkey) || 'Alt+G');
    const idx = GUIDE_HOTKEY_PRESETS.findIndex(p => p.toLowerCase() === cur.toLowerCase());
    const next = GUIDE_HOTKEY_PRESETS[(idx + 1) % GUIDE_HOTKEY_PRESETS.length];
    const r = await guideApi.setConfig({ guideHotkey: next });
    if (r && r.config) sys.config = r.config;
    const applied = (sys.config && sys.config.guideHotkey) || next;
    showToast(applied === 'off' ? 'Atalho global do Guia desativado' : `Atalho global do Guia: ${applied}`);
    render();
  }

  // ---------- Build Interactive Blade Content ----------
  /** [FORK] Linhas entraram ou saíram sozinhas: a seleção fica no mesmo item, não no mesmo número. */
  function renderSame() {
    const id = (rows[sel] || {}).id;
    render();
    const at = rows.findIndex(r => r.id === id);
    if (at >= 0 && at !== sel) { sel = at; syncSelectionDom(false); }
  }
  function render() {
    pads?.stop();
    if (subView !== 'ach') $('gameContext')?.replaceChildren?.();
    document.body.classList.toggle('guide-home', activeTab === 'home' && !subView);
    document.body.classList.toggle('guide-captures', activeTab === 'captures' && !subView);
    if (!visibleTabs().some(t => t.id === activeTab)) activeTab = 'home';
    document.body.classList.toggle('in-ach', subView === 'ach');
    renderTabs();
    const body = $('bladeBody');
    if (!body) return;

    if (subView === 'ach') {
      $('bladeTitle').textContent = achLabel();
      $('bladeSub').textContent = achSrc();
      body.innerHTML = '';
      renderAch(body);
      renderFooter();
      return;
    }

    rows = [];
    const htmlParts = [];

    const addRow = (cfg) => {
      const idx = rows.length;
      rows.push(cfg);
      const isSel = idx === sel;
      if (cfg.kind === 'volume') {
        const v = sys.audio.muted ? 0 : Math.max(0, Math.min(100, Number(sys.audio.volume) || 0));
        htmlParts.push(`
          <div class="g-item vol-row${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem">
            <div class="vol-mute-box${sys.audio.muted ? ' muted' : ''}" data-mute-click="1">
              <svg viewBox="0 0 24 24">${sys.audio.muted ? ICON.volMute : ICON.vol}</svg>
            </div>
            <div class="vol-track" data-vol-track="1">
              <div class="vol-rail">
                <div class="vol-fill" style="width:${v}%"></div>
                <div class="vol-thumb" style="left:${v}%"></div>
              </div>
            </div>
            <div class="vol-pct">${sys.audio.muted ? 'Mudo' : Math.round(sys.audio.volume) + '%'}</div>
          </div>
        `);
        return;
      }

      if (cfg.kind === 'noteCard') {
        const n = cfg.note || {};
        const imgs = (Array.isArray(n.imagens) ? n.imagens : []).map(x => (x && x.url) || x).filter(u => typeof u === 'string' && u);
        htmlParts.push(`
          <div class="g-item g-note-card${isSel ? ' sel' : ''}" data-idx="${idx}" role="article" tabindex="-1">
            ${n.texto ? `<div class="g-note-text">${esc(n.texto)}</div>` : ''}
            ${n.link ? `<div class="g-note-link">${esc(n.link)}</div>` : ''}
            ${imgs.length ? `<div class="g-note-imgs">${imgs.map(u => `<img src="${esc(u)}" alt="" loading="lazy">`).join('')}</div>` : ''}
            ${n.em ? `<div class="g-note-when">Editada em ${esc(new Date(n.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</div>` : ''}
          </div>
        `);
        return;
      }

      if (cfg.kind === 'appVolume') {
        const v = cfg.muted ? 0 : Math.max(0, Math.min(100, Number(cfg.volume) || 0));
        htmlParts.push(`
          <div class="g-item app-vol-row${isSel ? ' sel' : ''}" data-idx="${idx}" data-pid="${cfg.pid}" role="menuitem">
            <div class="app-vol-head">
              <span class="app-vol-name">${esc(cfg.label)}</span>
              ${cfg.active ? '<span class="app-vol-live">Ativo</span>' : ''}
              <span class="vol-pct">${cfg.muted ? 'Mudo' : Math.round(cfg.volume) + '%'}</span>
            </div>
            <div class="app-vol-bar">
              <div class="vol-mute-box${cfg.muted ? ' muted' : ''}">
                <svg viewBox="0 0 24 24">${cfg.muted ? ICON.volMute : ICON.vol}</svg>
              </div>
              <div class="vol-track">
                <div class="vol-rail">
                  <div class="vol-fill" style="width:${v}%"></div>
                  <div class="vol-thumb" style="left:${v}%"></div>
                </div>
              </div>
            </div>
          </div>
        `);
        return;
      }

      if (cfg.kind === 'fps') {
        const on = !!sys.fpsEnabled;
        const ovLbl = (sys.fpsOverlay && sys.fpsOverlay.levelLabel) || (on ? 'Ativo' : 'Desligado');
        htmlParts.push(`
          <div class="g-item fps-btn ${on ? 'fps-on' : 'fps-off'}${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem" aria-pressed="${on ? 'true' : 'false'}" title="Alternar overlay nativo de desempenho">
            <svg class="fps-logo" viewBox="0 0 24 24" aria-hidden="true">${ICON.fps}</svg>
            <span class="fps-dot" aria-hidden="true"></span>
            <span class="fps-state">${on ? esc(ovLbl) : 'Desligado'}</span>
          </div>
        `);
        return;
      }

      const cls = [
        'g-item',
        cfg.style || '',
        cfg.hold ? 'danger' : '',
        isSel ? 'sel' : ''
      ].filter(Boolean).join(' ');

      htmlParts.push(`
        <div class="${cls}" data-idx="${idx}" role="menuitem">
          ${cfg.initials ? `<span class="rec-thumb friend-av fkf-g${cfg.initials.grad}" aria-hidden="true">${cfg.thumb ? `<img src="${esc(cfg.thumb)}" referrerpolicy="no-referrer" alt="" onerror="this.remove()">` : ''}${esc(cfg.initials.text)}</span>` : cfg.thumb ? `<img class="rec-thumb${cfg.thumbSq ? ' rec-thumb-sq' : ''}" src="${esc(cfg.thumb)}" referrerpolicy="no-referrer" alt="">` : (cfg.icon ? `<svg class="g-ico" viewBox="0 0 24 24">${ICON[cfg.icon] || ''}</svg>` : '')}
          <div class="g-txt" style="${cfg.style && cfg.style.includes('center-btn') || cfg.style && cfg.style.includes('hero-pill') ? 'flex:initial;text-align:center' : ''}">
            <div class="g-lbl">${esc(cfg.label)}</div>
            ${cfg.sub ? `<div class="g-sub">${esc(cfg.sub)}</div>` : ''}
          </div>
          ${typeof cfg.toggle === 'boolean' ? `<span class="g-switch${cfg.toggle ? ' on' : ''}"></span>` : ''}
          ${cfg.badge ? `<span class="g-badge${cfg.badgeConn ? ' conn' : ''}">${esc(cfg.badge)}</span>` : ''}
          ${cfg.chevron ? `<span class="g-chev">›</span>` : ''}
          ${cfg.hold ? `<span class="hold"></span>` : ''}
        </div>
      `);
    };

    const addSep = () => htmlParts.push('<div class="g-sep"></div>');
    const addLabel = txt => htmlParts.push(`<div class="g-sec-label">${esc(txt)}</div>`);
    // [FORK] (ALLY-MODO-CONTROLE fatia 3) bloco "Modo de controle" no estilo do Centro de comando do Ally:
    // ícone do portátil, o modo em cima e o nome embaixo; A alterna Controle → Desktop → Automático.
    // Fica aceso (is-on) quando o analógico está no modo desktop, o estado que pede atenção.
    const allyTile = id => {
      const a = sys.ally;
      if (!a || !a.available) return null;
      const m = ALLY_MODES.find(x => x.id === a.mode) || ALLY_MODES[0];
      return {
        id,
        icon: 'handheld',
        label: 'Modo de controle',
        stateText: m.id === 'auto' ? `Auto · ${allyHwLabel(a.applied)}` : m.label,
        active: a.applied === 'desktop',
        title: 'Alternar entre Controle, Desktop e Automático',
        onChoose: () => chooseAllyMode(ALLY_MODES[(ALLY_MODES.indexOf(m) + 1) % ALLY_MODES.length].id)
      };
    };
    const withAlly = (tiles, id) => { const t = allyTile(id); return t ? [...tiles, t] : tiles; };
    // linha com os três modos, para a aba Controles
    const addAllyShortcut = id => {
      const a = sys.ally;
      if (!a || !a.available) return;
      const m = ALLY_MODES.find(x => x.id === a.mode) || ALLY_MODES[0];
      addRow({
        id,
        icon: a.applied === 'desktop' ? 'cursor' : 'tabPads',
        label: 'Analógicos',
        sub: m.id === 'auto' ? `Automático · agora: ${allyHwLabel(a.applied)}` : m.label,
        badge: a.tested === false ? 'Em teste' : '',
        chevron: true,
        style: 'boxed',
        onChoose: () => openSubView('ally')
      });
    };

    let gridSeq = 0;
    const addTileGrid = (tiles, cols = 3) => {
      if (!Array.isArray(tiles) || !tiles.length) return;
      const gid = ++gridSeq;
      const startIdx = rows.length;
      const total = tiles.length;
      const cards = tiles.map((t, pos) => {
        const idx = rows.length;
        rows.push({ ...t, _grid: { gid, cols, pos, total, startIdx } });
        const isSel = idx === sel;
        const stateCls = t.active === true ? ' is-on' : (t.active === false ? ' is-off' : '');
        return `
          <div class="g-item g-tile${t.cut ? ' cut' : ''}${stateCls}${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem"${typeof t.active === 'boolean' ? ` aria-pressed="${t.active ? 'true' : 'false'}"` : ''}${t.title ? ` title="${esc(t.title)}"` : ''}>
            <svg class="g-tile-ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[t.icon] || ''}</svg>
            ${t.stateText ? `<div class="g-tile-state">${esc(t.stateText)}</div>` : ''}
            <div class="g-tile-lbl">${esc(t.label)}</div>
          </div>`;
      }).join('');
      htmlParts.push(`<div class="g-tile-grid cols-${cols}">${cards}</div>`);
    };

    const addMiniGrid = (tiles, cols = 2) => {
      if (!Array.isArray(tiles) || !tiles.length) return;
      const gid = ++gridSeq;
      const startIdx = rows.length;
      const total = tiles.length;
      const cards = tiles.map((t, pos) => {
        const idx = rows.length;
        rows.push({ ...t, _grid: { gid, cols, pos, total, startIdx } });
        const isSel = idx === sel;
        const stateCls = t.active === true ? ' is-on' : (t.active === false ? ' is-off' : '');
        return `
          <div class="g-item g-mini${stateCls}${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem"${t.title ? ` title="${esc(t.title)}"` : ''}>
            <svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[t.icon] || ''}</svg>
            <div class="g-txt">
              <div class="g-lbl">${esc(t.label)}</div>
              ${t.sub ? `<div class="g-sub">${esc(t.sub)}</div>` : ''}
            </div>
          </div>`;
      }).join('');
      htmlParts.push(`<div class="g-tile-grid cols-${cols}">${cards}</div>`);
    };

    const addMediaControls = (showWhenIdle = false) => {
      const m = sys.media || {};
      if (!m.active && !showWhenIdle) return;
      const btns = [
        { id: 'media-prev', icon: 'mediaPrev', label: 'Ant.', title: 'Faixa anterior', onChoose: () => sendMediaAction('prev') },
        { id: 'media-playpause', icon: m.playing ? 'pause' : 'resume', label: m.playing ? 'Pausar' : 'Tocar', active: !!m.playing, title: m.playing ? 'Pausar mídia' : 'Retomar mídia', onChoose: () => sendMediaAction('playPause') },
        { id: 'media-next', icon: 'mediaNext', label: 'Próx.', title: 'Próxima faixa', onChoose: () => sendMediaAction('next') }
      ];
      if (subView !== 'mixer') {
        btns.push({ id: 'media-open-mixer', icon: 'mixer', label: 'Mixer', title: 'Mixer de volume por app', onChoose: () => openSubView('mixer') });
      }
      const gid = ++gridSeq;
      const startIdx = rows.length;
      const total = btns.length;
      const barHtml = btns.map((b, pos) => {
        const idx = rows.length;
        rows.push({ ...b, _grid: { gid, cols: total, pos, total, startIdx } });
        const isSel = idx === sel;
        const stateCls = b.active ? ' is-on' : '';
        return `
          <div class="g-item media-btn${stateCls}${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem" title="${esc(b.title)}">
            <svg viewBox="0 0 24 24" aria-hidden="true">${ICON[b.icon] || ''}</svg>
            <span>${esc(b.label)}</span>
          </div>`;
      }).join('');

      const headerHtml = m.active ? `
        <div class="media-widget-top">
          ${m.thumbnail
            ? `<img class="media-thumb" src="${esc(m.thumbnail)}" referrerpolicy="no-referrer" alt="">`
            : `<div class="media-thumb media-thumb-empty"><svg viewBox="0 0 24 24">${ICON.music}</svg></div>`}
          <div class="media-meta">
            <div class="media-app"><i class="media-dot${m.playing ? ' on' : ''}"></i><span>${esc(m.appName || 'Mídia')} · ${m.playing ? 'Tocando' : 'Pausado'}</span></div>
            <div class="media-title">${esc(m.title || 'Reprodução ativa')}</div>
            ${m.artist ? `<div class="media-artist">${esc(m.artist)}</div>` : ''}
          </div>
        </div>
      ` : `
        <div class="media-widget-top">
          <div class="media-thumb media-thumb-empty"><svg viewBox="0 0 24 24">${ICON.music}</svg></div>
          <div class="media-meta">
            <div class="media-app"><i class="media-dot"></i><span>Controle de mídia</span></div>
            <div class="media-title">Nenhuma faixa ativa</div>
          </div>
        </div>
      `;

      htmlParts.push(`<div class="media-widget">${headerHtml}<div class="media-widget-bar cols-${total}">${barHtml}</div></div>`);
    };

    const addSharedTopControls = (volId, showMedia = false) => {
      addRow({
        id: volId,
        kind: 'volume',
        onChoose: async () => {
          if (!guideApi) return;
          const r = await guideApi.setMute(!sys.audio.muted, false);
          if (r && r.audio) sys.audio = r.audio;
          updateVolumeDomOnly();
        },
        onStep: d => stepVolume(d * 4)
      });
      if (showMedia) addMediaControls(false);
    };

    const fpsHk = ((sys.config && sys.config.fpsHotkey) || 'ctrl+o').toUpperCase();
    const btDevs = (sys.bluetooth && sys.bluetooth.devices) || [];
    const btConnCount = btDevs.filter(d => d.connected).length;

    // ==================== SUB-VIEWS ====================
    if (['controller','padDevices','padTypes'].includes(subView)) {
      pads.rows(subView, { addRow, htmlParts, sys, guideApi, openSubView, leaveSubView, render, showToast });
    } else if (subView === 'notes') {
      $('bladeTitle').textContent = 'Anotações';
      $('bladeSub').textContent = (info && info.title) || '';
      loadGuideNotes();
      const last = guideNotes && guideNotes.lastSync ? new Date(guideNotes.lastSync) : null;
      addRow({ id: 'notes-sync', icon: 'sync', label: notesSyncing ? 'Sincronizando…' : 'Sincronizar agora',
        sub: last ? 'Última vez às ' + last.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Traz o que você escreveu no Orbitals Web e envia as daqui',
        onChoose: () => syncGuideNotes() });
      const lista = notesList();
      if (guideNotes === 'load') htmlParts.push('<div class="g-note-empty">Carregando…</div>');
      else if (!lista.length) htmlParts.push('<div class="g-note-empty">Nenhuma anotação deste jogo ainda. Escreva no menu Anotações do modo Desktop ou no Orbitals Web.</div>');
      lista.forEach((n, i) => addRow({ id: 'note-' + i, icon: 'note', label: n.titulo || String(n.texto || n.link || 'Anotação').split('\n')[0].slice(0, 60),
        sub: n.titulo ? String(n.texto || '').replace(/\s+/g, ' ').slice(0, 90) : '', chevron: true,
        onChoose: () => { notesReturnSel = sel; noteOpen = n; subView = 'note'; sel = 0; render(); cue('open'); } }));
    } else if (subView === 'note') {
      const n = noteOpen || {};
      $('bladeTitle').textContent = n.titulo || 'Anotação';
      $('bladeSub').textContent = (info && info.title) || '';
      addRow({ id: 'note-read', kind: 'noteCard', note: n });
      addRow({ id: 'note-back', icon: 'back', label: 'Voltar', onChoose: leaveSubView });
    } else if (subView === 'buffer') {
      $('bladeTitle').textContent = 'Ativar o buffer de 30 s?';
      $('bladeSub').textContent = '';
      addRow({ id: 'buffer-enable', label: 'Ativar buffer', sub: 'A gravação começa agora.', onChoose: () => setBuffer(true) });
      addRow({ id: 'buffer-back', label: 'Cancelar', onChoose: leaveSubView });
    } else if (subView === 'folders') {
      $('bladeTitle').textContent = 'Pastas de capturas';
      $('bladeSub').textContent = '';
      addRow({ id: 'folders-back', label: 'Voltar', onChoose: leaveSubView });
      folders.forEach((label, index) => addRow({ id: 'folder-' + index, label, icon: 'folder', onChoose: async () => {
        try { await guideApi.captureFolders(index); }
        catch { showToast('Pasta de capturas indisponível'); }
      }}));
    } else if (subView === 'bluetooth') {
      $('bladeTitle').textContent = 'Bluetooth';
      $('bladeSub').textContent = sys.btBusy ? 'Atualizando…' : (sys.bluetooth.enabled ? 'Ativado' : 'Desativado');

      addRow({
        id: 'bt-back', icon: 'back', label: 'Voltar para Configurações', style: 'boxed',
        onChoose: () => leaveSubView()
      });

      addRow({
        id: 'bt-toggle',
        icon: sys.bluetooth.enabled ? 'bt' : 'btOff',
        label: 'Bluetooth',
        sub: sys.btBusy ? 'Alterando estado do adaptador…' : (sys.bluetooth.enabled ? `Ativado · ${sys.bluetooth.adapterName || 'Adaptador sem fio'}` : 'Desativado'),
        toggle: !!sys.bluetooth.enabled,
        style: 'boxed',
        onChoose: async () => {
          if (!guideApi || sys.btBusy) return;
          sys.btBusy = true; render();
          try {
            const next = !sys.bluetooth.enabled;
            const r = await guideApi.setBluetooth(next);
            if (r && r.bluetooth) sys.bluetooth = r.bluetooth;
            showToast(sys.bluetooth.enabled ? 'Bluetooth ativado' : 'Bluetooth desativado');
          } catch {
            showToast('Não foi possível alterar o Bluetooth');
          } finally {
            sys.btBusy = false; updateClockAndStatus(); render();
          }
        }
      });

      addRow({
        id: 'bt-scan',
        icon: 'search',
        label: sys.scanningBt ? 'Procurando dispositivos próximos…' : 'Procurar novos dispositivos',
        sub: 'Coloque o fone ou controle em modo de pareamento',
        style: 'center-btn',
        onChoose: async () => {
          if (!guideApi || sys.scanningBt) return;
          sys.scanningBt = true; render();
          try {
            const r = await guideApi.btScan();
            sys.scannedDevices = (r && Array.isArray(r.found)) ? r.found : [];
            showToast(sys.scannedDevices.length ? `${sys.scannedDevices.length} dispositivo(s) encontrado(s)` : 'Nenhum novo dispositivo próximo');
          } catch {
            showToast('Falha ao buscar dispositivos');
          } finally {
            sys.scanningBt = false;
            refreshState({ force: true });
            render();
          }
        }
      });

      if (sys.scannedDevices && sys.scannedDevices.length) {
        addLabel('Disponíveis para parear');
        for (const d of sys.scannedDevices) {
          const ico = d.kind === 'gamepad' ? 'tabPads' : d.kind === 'audio' ? 'headset' : 'bt';
          addRow({
            id: 'pair:' + d.id,
            icon: ico,
            label: d.name,
            sub: 'Toque em Confirmar para parear',
            badge: 'Parear',
            style: 'boxed',
            onChoose: async () => {
              if (!guideApi) return;
              showToast(`Pareando ${d.name}…`);
              try {
                const r = await guideApi.btPair(d.id);
                if (r && r.bluetooth) sys.bluetooth = r.bluetooth;
                if (r && r.ok) {
                  sys.scannedDevices = sys.scannedDevices.filter(x => x.id !== d.id);
                  showToast(`${d.name} pareado!`);
                } else {
                  showToast('Abrindo confirmação do Windows…');
                  guideApi.openWindowsSettings('bluetooth');
                }
              } catch {
                guideApi.openWindowsSettings('bluetooth');
              }
              render();
            }
          });
        }
      }

      addLabel(`Seus dispositivos (${btDevs.length})`);
      if (!btDevs.length) {
        htmlParts.push('<div class="empty-hint">Nenhum dispositivo Bluetooth pareado encontrado.</div>');
      } else {
        addTileGrid(btDevs.map(d => {
          const ico = d.kind === 'gamepad' ? 'tabPads' : d.kind === 'audio' ? 'headset' : d.kind === 'keyboard' ? 'kbd' : d.kind === 'mouse' ? 'cursor' : 'bt';
          return {
            id: 'btdev:' + d.id,
            icon: ico,
            label: d.name,
            stateText: d.connected ? 'Conectado' : 'Pareado',
            active: !!d.connected,
            title: d.connected ? `${d.name} · Pressione para desconectar` : `${d.name} · Pressione para conectar`,
            onChoose: async () => {
              if (!guideApi || sys.btBusy) return;
              const wantConnect = !d.connected;
              sys.btBusy = true;
              showToast(`${wantConnect ? 'Conectando a' : 'Desconectando'} ${d.name}…`);
              render();
              try {
                const r = await guideApi.btConnect({ deviceId: d.id, mac: d.mac, connect: wantConnect });
                if (r && r.bluetooth) sys.bluetooth = r.bluetooth;
                const updated = ((sys.bluetooth && sys.bluetooth.devices) || []).find(x => x.name === d.name || (d.mac && x.mac === d.mac));
                if (wantConnect) {
                  showToast(updated && updated.connected ? `${d.name} conectado!` : `Comando enviado para ${d.name}`);
                } else {
                  showToast(`${d.name} desconectado`);
                }
                refreshState({ force: true, skipBtDevices: true });
              } catch {
                showToast(`Não foi possível conectar a ${d.name}`);
              } finally {
                sys.btBusy = false; updateClockAndStatus(); render();
              }
            }
          };
        }), 2);
      }

      addSep();
      addRow({
        id: 'bt-win',
        icon: 'tabSettings',
        label: 'Abrir Bluetooth do Windows',
        sub: 'Para pareamentos com código PIN especial',
        onChoose: () => { if (guideApi) guideApi.openWindowsSettings('bluetooth'); close('resume'); }
      });

    } else if (subView === 'ally') {
      // [FORK] (ALLY-MODO-CONTROLE fatia 3) modo dos analógicos do ROG Ally, trocado direto no chip
      const a = sys.ally || {};
      $('bladeTitle').textContent = 'Analógicos';
      $('bladeSub').textContent = a.model || 'ROG Ally';
      addRow({ id: 'ally-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: () => leaveSubView() });
      addLabel('Como os analógicos e botões funcionam');
      for (const m of ALLY_MODES) {
        const on = a.mode === m.id;
        addRow({
          id: 'ally:' + m.id,
          icon: on ? 'check' : m.icon,
          label: m.label,
          sub: m.id === 'auto' && on ? `${m.sub} · agora: ${allyHwLabel(a.applied)}` : m.sub,
          badge: on ? 'Ativo' : '',
          badgeConn: on,
          style: 'boxed',
          onChoose: () => chooseAllyMode(m.id)
        });
      }
      // (21/12) no Desktop o chip manda LB como Tab e RB/R3 como clique, e M1 nada: fora do Guia não há como reabri-lo pelo controle
      if (a.applied === 'desktop') htmlParts.push('<div class="empty-hint" id="allyDesktopHint">Modo Desktop ativo: LB vira Tab, RB vira clique e o Guia não abre pelo controle. Para voltar, escolha Controle ou Automático agora, antes de fechar o Guia.</div>');
      if (a.tested === false) htmlParts.push('<div class="empty-hint">Em teste neste modelo: se algo não responder, volte para Controle.</div>');

    } else if (subView === 'audioOut') {
      $('bladeTitle').textContent = 'Saída de Áudio';
      $('bladeSub').textContent = sys.audio.outputName || '';

      addRow({ id: 'ao-back', icon: 'back', label: 'Voltar para Configurações', style: 'boxed', onChoose: () => leaveSubView() });
      addLabel('Escolha onde o som deve sair');
      const outs = (sys.audio && sys.audio.outputs) || [];
      if (!outs.length) {
        htmlParts.push('<div class="empty-hint">Nenhuma saída de áudio encontrada.</div>');
      } else {
        for (const o of outs) {
          addRow({
            id: 'ao:' + o.id,
            icon: o.active ? 'check' : 'vol',
            label: o.name,
            sub: o.active ? 'Saída padrão atual' : 'Definir como saída padrão',
            badge: o.active ? 'Ativo' : '',
            badgeConn: !!o.active,
            style: 'boxed',
            onChoose: async () => {
              if (!guideApi) return;
              try {
                const r = await guideApi.setAudioOutput(o.id);
                if (r && r.audio) sys.audio = r.audio;
                showToast(`Saída alterada: ${o.name}`);
                render();
              } catch {
                showToast('Não foi possível trocar a saída de áudio');
              }
            }
          });
        }
      }

    } else if (subView === 'network') {
      $('bladeTitle').textContent = 'Rede e Internet';
      $('bladeSub').textContent = sys.network.connected ? 'Conectado' : 'Offline';

      addRow({ id: 'net-back', icon: 'back', label: 'Voltar para Configurações', style: 'boxed', onChoose: () => leaveSubView() });
      addRow({
        id: 'net-status',
        icon: 'wifi',
        label: sys.network.name || sys.network.type || 'Rede',
        sub: sys.network.connected ? `Conectado via ${sys.network.type}` : 'Sem conexão com a internet',
        badge: sys.network.connected ? 'Online' : 'Offline',
        badgeConn: !!sys.network.connected,
        style: 'boxed',
        onChoose: () => refreshState({ force: true })
      });
      if (sys.network.wifiAvailable) {
        addRow({
          id: 'wifi-toggle',
          icon: 'wifi',
          label: 'Wi-Fi',
          sub: sys.network.wifiEnabled ? 'Ativado' : 'Desativado',
          toggle: !!sys.network.wifiEnabled,
          style: 'boxed',
          onChoose: async () => {
            if (!guideApi) return;
            const r = await guideApi.setWifi(!sys.network.wifiEnabled);
            if (r && r.network) sys.network = r.network;
            showToast(sys.network.wifiEnabled ? 'Wi-Fi ativado' : 'Wi-Fi desativado');
            render();
          }
        });
      }
      addRow({
        id: 'air-toggle-sub',
        icon: 'airplane',
        label: 'Modo avião',
        sub: sys.network.airplaneMode ? 'Ativado' : 'Desativado',
        toggle: !!sys.network.airplaneMode,
        style: 'boxed',
        onChoose: async () => {
          if (!guideApi) return;
          const r = await guideApi.setAirplane(!sys.network.airplaneMode);
          if (r && r.network) sys.network = r.network;
          if (r && r.bluetooth) sys.bluetooth = r.bluetooth;
          updateClockAndStatus();
          render();
        }
      });
      addSep();
      addRow({
        id: 'net-win',
        icon: 'tabSettings',
        label: 'Configurações de Rede do Windows',
        sub: 'Trocar senha de Wi-Fi ou adaptador',
        onChoose: () => { if (guideApi) guideApi.openWindowsSettings('network'); close('resume'); }
      });

    } else if (subView === 'power') {
      $('bladeTitle').textContent = 'Ligar / Desligar';
      $('bladeSub').textContent = 'Energia do sistema';

      addRow({ id: 'pw-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: () => leaveSubView() });
      addRow({
        id: 'sleep', icon: 'sleep', label: 'Suspender PC',
        sub: info.inGame ? 'Mantém o jogo pausado para retomar depois' : 'Coloca o computador em suspensão',
        style: 'boxed',
        onChoose: () => close('sleep')
      });
      addRow({
        id: 'restart', icon: 'restart', label: 'Reiniciar PC',
        sub: `Segure ${glyph('ok')} para confirmar`,
        hold: true, style: 'boxed',
        onChoose: () => close('restart')
      });
      addRow({
        id: 'shutdown', icon: 'shutdown', label: 'Desligar PC',
        sub: `Segure ${glyph('ok')} para confirmar`,
        hold: true, style: 'boxed',
        onChoose: () => close('shutdown')
      });
      if (!info.inGame) {
        addSep();
        addRow({
          id: 'quitapp', icon: 'quitapp', label: 'Fechar o Orbitals Game',
          sub: `Segure ${glyph('ok')} para sair para o Windows`,
          hold: true, style: 'boxed',
          onChoose: () => close('quitapp')
        });
      }

    } else if (subView === 'discord') {
      const dc = sys.discord || {};
      const dcSess = (sys.sessions || []).find(s => /discord/i.test(String(s.name || '')));
      const userName = dc.user && (dc.user.globalName || dc.user.username);
      $('bladeTitle').textContent = 'Discord';
      $('bladeSub').textContent = dc.connected ? `@${userName || 'Conectado'}` : (dc.enabled ? 'Rich Presence' : 'Desativado');

      addRow({ id: 'dc-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: () => leaveSubView() });

      htmlParts.push(`
        <div class="dc-guide-card">
          <div class="dc-guide-ico"><svg viewBox="0 0 24 24">${ICON.discord}</svg></div>
          <div class="dc-guide-meta">
            <div class="media-app"><i class="media-dot${dc.connected ? ' on' : ''}"></i><span>${dc.connected ? `Conectado · @${esc(userName || 'Discord')}` : (dc.installed ? 'Discord fechado ou aguardando' : 'Discord Web integrado')}</span></div>
            <div class="media-title">${esc((dc.activity && dc.activity.details) || 'Orbitals Game')}</div>
            <div class="media-artist">${esc((dc.activity && dc.activity.state) || (dc.hasClientId ? 'Rich Presence pronto' : 'Configure ou abra o Discord aqui'))}</div>
          </div>
        </div>
      `);

      const micMuted = !!sys.audio.micMuted;
      addTileGrid([
        {
          id: 'dc-mic',
          icon: micMuted ? 'micOff' : 'mic',
          label: 'Microfone',
          stateText: !sys.audio.hasMic ? 'N/D' : (micMuted ? 'Mutado' : 'Ativo'),
          active: !!sys.audio.hasMic && !micMuted,
          onChoose: async () => {
            if (!guideApi || !sys.audio.hasMic) {
              showToast('Nenhum microfone detectado');
              return;
            }
            const r = await guideApi.setMute(!sys.audio.micMuted, true);
            if (r && r.audio) sys.audio = r.audio;
            showToast(sys.audio.micMuted ? 'Microfone mutado' : 'Microfone ativado');
            render();
          }
        },
        {
          id: 'dc-app-mute',
          icon: dcSess && dcSess.muted ? 'volMute' : 'vol',
          label: 'Áudio Discord',
          stateText: dcSess ? (dcSess.muted ? 'Mutado' : `${Math.round(dcSess.volume)}%`) : 'Mixer',
          active: !!(dcSess && !dcSess.muted),
          onChoose: async () => {
            if (!dcSess || !guideApi || !guideApi.setAppMute) {
              openSubView('mixer');
              return;
            }
            dcSess.muted = !dcSess.muted;
            render();
            try {
              const r = await guideApi.setAppMute(dcSess.pid, dcSess.muted);
              if (r && Array.isArray(r.sessions)) sys.sessions = r.sessions;
              render();
            } catch {
              showToast('Não foi possível mutar o áudio do Discord');
            }
          }
        },
        {
          id: 'dc-launch',
          icon: 'discord',
          label: dc.installed ? 'Abrir App' : 'Instalar',
          stateText: dc.installed ? 'Desktop' : '1 clique',
          onChoose: async () => {
            if (!dc.installed) { close('discord-hub'); return; }
            if (guideApi && guideApi.discordLaunch) {
              try {
                await guideApi.discordLaunch();
                showToast('Abrindo Discord Desktop…');
              } catch (e) {
                showToast(e && e.message ? e.message : 'Não foi possível abrir o Discord');
              }
            }
          }
        }
      ], 3);

      if (dcSess) {
        addRow({
          id: 'dc-app-vol',
          kind: 'appVolume',
          pid: dcSess.pid,
          label: `${dcSess.name} · Volume separado`,
          volume: dcSess.volume,
          muted: !!dcSess.muted,
          active: !!dcSess.active,
          onChoose: async () => {
            if (!guideApi || !guideApi.setAppMute) return;
            dcSess.muted = !dcSess.muted;
            render();
            try {
              const r = await guideApi.setAppMute(dcSess.pid, dcSess.muted);
              if (r && Array.isArray(r.sessions)) sys.sessions = r.sessions;
              render();
            } catch {
              showToast('Não foi possível alterar o volume do Discord');
            }
          },
          onStep: d => stepAppVolume(dcSess.pid, d * 5)
        });
      }

      addMiniGrid([
        {
          id: 'dc-open-web',
          icon: 'discord',
          label: 'Amigos e Calls',
          sub: !info.inGame ? 'Abrir Discord aqui' : 'Abrir app no PC',
          onChoose: async () => {
            if (!info.inGame) {
              close('discord-web');
            } else if (dc.installed && guideApi && guideApi.discordLaunch) {
              await guideApi.discordLaunch().catch(() => {});
              showToast('Abrindo Discord no PC…');
            } else {
              close('discord-web');
            }
          }
        },
        {
          id: 'dc-toggle-rp',
          icon: 'check',
          label: 'Rich Presence',
          sub: dc.enabled ? 'Ativado' : 'Desativado',
          active: !!dc.enabled,
          onChoose: async () => {
            if (!guideApi || !guideApi.discordToggle) return;
            const r = await guideApi.discordToggle();
            if (r) sys.discord = { ...sys.discord, ...r };
            showToast(sys.discord.enabled ? 'Rich Presence ativado' : 'Rich Presence desativado');
            render();
          }
        },
        {
          id: 'dc-toggle-menu',
          icon: 'layout',
          label: 'Mostrar no menu',
          sub: dc.showInMenu !== false ? 'Visível fora de jogo' : 'Só dentro de jogo',
          active: dc.showInMenu !== false,
          onChoose: async () => {
            if (!guideApi || !guideApi.discordSetConfig) return;
            const r = await guideApi.discordSetConfig({ showInMenu: dc.showInMenu === false });
            if (r) sys.discord = { ...sys.discord, ...r };
            render();
          }
        },
        {
          id: 'dc-reconnect',
          icon: 'restart',
          label: 'Reconectar RPC',
          sub: dc.connected ? 'Conectado agora' : 'Conectar ao app aberto',
          active: !!dc.connected,
          onChoose: async () => {
            if (!guideApi || !guideApi.discordReconnect) return;
            const r = await guideApi.discordReconnect();
            if (r) sys.discord = { ...sys.discord, ...r };
            showToast(sys.discord.connected ? 'Discord conectado!' : 'Tentando conectar ao Discord…');
            render();
          }
        }
      ], 2);

    } else if (subView === 'corner') {
      const h = corner.title();
      $('bladeTitle').textContent = h.title;
      $('bladeSub').textContent = h.sub;
      corner.rows({ addRow, addSep, leaveSubView });
    } else if (subView === 'windows' && guideWindows) {
      document.body.classList.add('in-wins');
      body.innerHTML = guideWindows.renderFull({ glyph, glyphX });
      guideWindows.bind(body, { leaveSubView });
      return;
    } else if (subView === 'displayPower' && guideDisplayPower) {
      const t = guideDisplayPower.title();
      $('bladeTitle').textContent = t.title;
      $('bladeSub').textContent = t.sub;
      guideDisplayPower.rows({ addRow, addSep, addLabel, htmlParts, leaveSubView });
    } else if (subView === 'ai' && guideAi) {
      const t = guideAi.title();
      $('bladeTitle').textContent = t.title;
      $('bladeSub').textContent = t.sub;
      guideAi.rows({ addRow, addSep, addLabel, htmlParts, leaveSubView });
    } else if (subView === 'mixer') {
      $('bladeTitle').textContent = 'Mídia e Mixer';
      $('bladeSub').textContent = sys.media && sys.media.active ? (sys.media.appName || 'Mídia ativa') : 'Volume por aplicativo';

      addRow({ id: 'mixer-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: () => leaveSubView() });
      addLabel('Controle de mídia');
      addMediaControls(true);

      addSep();
      addLabel('Volume por aplicativo');
      const rawSessions = sys.sessions || [];
      const activeGameSess = window.FORK_GUIDE_GAME_AUDIO ? window.FORK_GUIDE_GAME_AUDIO.findGameAudioSession(rawSessions, info) : null;
      const sessions = activeGameSess ? [activeGameSess, ...rawSessions.filter(x => x !== activeGameSess)] : rawSessions;
      if (sys.loadingMedia && !sessions.length) {
        htmlParts.push('<div class="empty-msg">Lendo aplicativos com áudio…</div>');
      } else if (!sessions.length) {
        htmlParts.push('<div class="empty-msg">Nenhum aplicativo reproduzindo áudio no momento.</div>');
      } else {
        for (const s of sessions) {
          addRow({
            id: 'app-vol:' + s.pid,
            kind: 'appVolume',
            pid: s.pid,
            label: s.name,
            volume: s.volume,
            muted: !!s.muted,
            active: !!s.active,
            onChoose: async () => {
              if (!guideApi || !guideApi.setAppMute) return;
              s.muted = !s.muted;
              render();
              try {
                const r = await guideApi.setAppMute(s.pid, s.muted);
                if (r && Array.isArray(r.sessions)) sys.sessions = r.sessions;
                render();
              } catch {
                showToast('Não foi possível alterar o mudo do aplicativo');
              }
            },
            onStep: d => stepAppVolume(s.pid, d * 5)
          });
        }
      }
      addRow({
        id: 'mixer-refresh',
        icon: 'restart',
        label: 'Atualizar mídia e aplicativos',
        style: 'boxed',
        onChoose: () => refreshMediaAndSessions({ includeThumb: true })
      });

    // ==================== MAIN TABS ====================
    } else if (activeTab === 'home') {
      $('bladeTitle').textContent = 'Início';
      $('bladeSub').textContent = info.inGame ? 'Em jogo' : 'Orbitals Game';

      if (info.inGame) {
        const achPct = nextAch && nextAch !== 'load' && nextAch.total > 0 ? Math.max(0, Math.min(100, Math.round((nextAch.earned / nextAch.total) * 100))) : -1;
        const sysBadge = info.emuName && info.emuName !== info.system ? `${info.system || 'Jogo'} · ${info.emuName}` : (info.system || 'Jogo');
        const accentStyle = info.accent ? ` style="--now-accent:${esc(info.accent)}"` : '';
        htmlParts.push(`
          <div class="now-card${info.cover ? ' has-art' : ''}"${accentStyle}>
            ${info.cover ? `<img class="now-bg" src="${esc(info.cover)}" alt="">` : ''}
            <div class="now-scrim"></div>
            <div class="now-body">
              <div class="now-top">
                <div class="now-sys"><span class="now-sys-dot"></span><span>${esc(sysBadge)}</span></div>
                <span class="pause-pill${info.paused ? '' : ' running'}">${info.paused ? '⏸ Pausado' : '▶ Em jogo'}</span>
              </div>
              <div class="now-title">${esc(info.title || 'Em execução')}</div>
              <div class="now-time" id="livePlayTime">${esc(sessionText())}</div>
              ${achPct >= 0 ? `
                <div class="now-prog">
                  <div class="now-prog-track"><div class="now-prog-fill" style="width:${achPct}%"><span class="now-prog-knob"></span></div></div>
                  <div class="now-prog-meta"><span>Conquistas</span><span>${nextAch.earned} / ${nextAch.total}</span></div>
                </div>
              ` : ''}
            </div>
          </div>
        `);

        addRow({
          id: 'resume', icon: 'resume', label: 'Continuar jogo', style: 'hero-pill',
          onChoose: () => close('resume')
        });

        if (info.ach) {
          loadNextAch();
          addRow({ id: 'ach', icon: 'ach', label: 'Ver conquistas', chevron: true, onChoose: () => openSubView('ach') });
        }
        loadGuideNotes();
        addRow({ id: 'notes', icon: 'note', label: 'Anotações', badge: notesList().length ? String(notesList().length) : '', chevron: true, onChoose: () => openSubView('notes') });
        addSharedTopControls('vol-home', true);
        const activeGameAudio = window.FORK_GUIDE_GAME_AUDIO ? window.FORK_GUIDE_GAME_AUDIO.findGameAudioSession(sys.sessions || [], info) : null;
        if (activeGameAudio) {
          addRow({
            id: 'game-vol-home',
            kind: 'appVolume',
            pid: activeGameAudio.pid,
            label: 'Volume do jogo',
            volume: activeGameAudio.volume,
            muted: !!activeGameAudio.muted,
            active: !!activeGameAudio.active,
            onChoose: async () => {
              if (!guideApi || !guideApi.setAppMute) return;
              activeGameAudio.muted = !activeGameAudio.muted;
              render();
              try {
                const r = await guideApi.setAppMute(activeGameAudio.pid, activeGameAudio.muted);
                if (r && Array.isArray(r.sessions)) sys.sessions = r.sessions;
                render();
              } catch { showToast('Não foi possível alterar o mudo do jogo'); }
            },
            onStep: d => stepAppVolume(activeGameAudio.pid, d * 5)
          });
        }
        corner.homeRow({ addRow, openSubView });
        if (guideWindows) {
          addRow({
            id: 'windows-ingame',
            icon: 'desktop',
            label: 'Janelas abertas',
            sub: 'Alternar ou fechar apps',
            chevron: true,
            onChoose: () => { openSubView('windows'); guideWindows.load(); }
          });
        }
        if (guideAi) {
          addRow({
            id: 'ai-ingame',
            icon: 'note',
            label: 'Assistente IA',
            sub: 'Dicas do jogo via Ollama local',
            chevron: true,
            onChoose: () => { openSubView('ai'); guideAi.load(); }
          });
        }

        const gameTiles = withAlly([
          {
            id: 'fps-home',
            icon: 'fps',
            label: 'FPS',
            stateText: sys.fpsEnabled ? 'Ligado' : 'Desligado',
            active: !!sys.fpsEnabled,
            title: `Alternar contador de FPS (${fpsHk})`,
            onChoose: () => triggerFpsOverlay()
          },
          {
            id: 'kbd-home',
            icon: 'kbd',
            label: 'Teclado',
            stateText: 'Abrir',
            onChoose: async () => {
              if (!guideApi || !guideApi.showKeyboard) return;
              close('resume');
              try {
                const r = await guideApi.showKeyboard();
                if (r && r.ok === false) showToast('Não foi possível abrir o teclado virtual');
              } catch {
                showToast('Não foi possível abrir o teclado virtual');
              }
            }
          },
          {
            id: 'toggle-pause',
            icon: info.paused ? 'resume' : 'pause',
            label: info.paused ? 'Retomar' : 'Pausar',
            stateText: info.paused ? 'Pausado' : 'Ativo',
            active: !!info.paused,
            onChoose: async () => {
              if (!guideApi) return;
              const r = await guideApi.togglePause();
              if (r && typeof r.paused === 'boolean') {
                info.paused = r.paused;
                render();
              }
            }
          }
        ], 'ally-tile');
        addTileGrid(gameTiles, gameTiles.length);

        const acts = info.actions || [];
        const isEmu = !!(info.emuKind && info.emuKind !== 'other');
        const saveTiles = [];
        if (acts.includes('save')) saveTiles.push({ id: 'save', icon: 'save', label: 'Salvar estado', sub: info.slot ? `Slot ${info.slot}` : 'Save State', onChoose: () => close('save') });
        if (acts.includes('load')) saveTiles.push({ id: 'load', icon: 'load', label: 'Carregar estado', sub: info.slot ? `Slot ${info.slot}` : 'Load State', onChoose: () => close('load') });
        const slotTiles = [];
        if (acts.includes('slotPrev')) slotTiles.push({ id: 'slotPrev', icon: 'back', label: 'Slot anterior', sub: 'Save State', onChoose: () => close('slotPrev') });
        if (acts.includes('slotNext')) slotTiles.push({ id: 'slotNext', icon: 'play', label: 'Próximo slot', sub: 'Save State', onChoose: () => close('slotNext') });
        const hasFastForward = acts.includes('fastForward');
        if (isEmu && (saveTiles.length || slotTiles.length || hasFastForward)) {
          addLabel(info.emuName ? `Emulador · ${info.emuName}` : 'Emulador');
          if (saveTiles.length) addMiniGrid(saveTiles, saveTiles.length);
          if (slotTiles.length) addMiniGrid(slotTiles, slotTiles.length);
          if (hasFastForward) {
            addRow({
              id: 'fastForward',
              icon: 'play',
              label: 'Acelerar (Fast-Forward)',
              sub: 'Alterna a velocidade do emulador',
              chevron: false,
              onChoose: () => close('fastForward')
            });
          }
        } else if (saveTiles.length) {
          addMiniGrid(saveTiles, saveTiles.length);
        }
        // [FORK] Amigos jogando (docs/AMIGOS-STEAM-PLAN.md, fatia B): some sem chave ou sem ninguém jogando.
        loadGuideFriends();
        const gf = guideFriends && guideFriends !== 'load' ? guideFriends : null;
        if (gf && gf.show && gf.friends.length) {
          htmlParts.push(`<div class="g-sec-label g-sec-split"><span>Amigos jogando</span><span class="g-sec-count">${esc(gf.label)}</span></div>`);
          gf.friends.forEach((f, i) => addRow({
            id: 'friend-' + i, icon: 'user', thumb: f.avatar || '', initials: friendInitials(f), label: f.nome, sub: (f.jogo && f.jogo.nome) || 'Jogando',
            badge: f.noSeuJogo ? 'No seu jogo' : '', chevron: false, style: 'boxed friend-row',
            onChoose: openFriendsPanel
          }));
          addRow({ id: 'friends-all', icon: 'users', label: 'Ver todos os amigos', chevron: true, style: 'boxed', onChoose: openFriendsPanel });
        }
        const sessCaps = sessionCaptures();
        if (sessCaps.length) {
          addLabel(`Capturas desta sessão (${sessCaps.length})`);
          htmlParts.push(capGrid(sessCaps.slice(0, 3)));
          addRow({ id: 'caps-go', icon: 'shot', label: 'Ver capturas do jogo', chevron: true, style: 'boxed', onChoose: () => { activeTab = 'captures'; sel = 0; render(); } });
        }

        addSep();
        addRow({
          id: 'quit', icon: 'quit', label: 'Fechar jogo e voltar ao Hub',
          sub: `Segure ${glyph('ok')} para encerrar`,
          hold: true, style: 'boxed',
          onChoose: () => close('quit')
        });
        addRow({
          id: 'forceQuit', icon: 'quit', label: 'Forçar encerramento do jogo',
          sub: 'Se travou · Emergência: segure LB + RB + View + Menu (3s)',
          hold: true, style: 'boxed',
          onChoose: () => close('forceQuit')
        });

      } else {
        // On Orbitals Game (any of the 3 layouts)
        addSharedTopControls('vol-home-shelf', true);
        corner.homeRow({ addRow, openSubView });

        const shelfTiles = withAlly([
          {
            id: 'fps-shelf',
            icon: 'fps',
            label: 'FPS',
            stateText: sys.fpsEnabled ? 'Ligado' : 'Desligado',
            active: !!sys.fpsEnabled,
            title: `Alternar contador de FPS (${fpsHk})`,
            onChoose: () => triggerFpsOverlay()
          },
          {
            id: 'kbd-shelf',
            icon: 'kbd',
            label: 'Teclado',
            stateText: 'Abrir',
            onChoose: async () => {
              if (!guideApi || !guideApi.showKeyboard) return;
              close('resume');
              try {
                const r = await guideApi.showKeyboard();
                if (r && r.ok === false) showToast('Não foi possível abrir o teclado virtual');
              } catch {
                showToast('Não foi possível abrir o teclado virtual');
              }
            }
          },
          {
            id: 'desktop-jump',
            icon: 'desktop',
            label: 'Área de Trabalho',
            stateText: 'Minimizar',
            onChoose: () => close('desktop')
          }
        ], 'ally-tile-shelf');
        addTileGrid(shelfTiles, shelfTiles.length);

        addMiniGrid([
          // [FORK] Modo Desktop: Console (tela cheia) <-> Desktop (janela, barra do Windows); nunca com jogo aberto
          ...(info.inGame ? [] : [sys.activeTheme === 'padrao'
            ? { id: 'mode-console', icon: 'tabCaptures', label: 'Modo Console', sub: 'Tela cheia', onChoose: () => close('theme-toggle') }
            : { id: 'mode-desktop', icon: 'desktop', label: 'Modo Desktop', sub: 'Janela com a barra do Windows', onChoose: () => close('theme-toggle') }]),
          {
            id: 'power-home',
            icon: 'power',
            label: 'Energia',
            sub: 'Suspender ou sair',
            onChoose: () => openSubView('power')
          },
          ...(guideWindows ? [{
            id: 'windows-home',
            icon: 'desktop',
            label: 'Janelas abertas',
            sub: 'Alternar ou fechar apps',
            onChoose: () => { openSubView('windows'); guideWindows.load(); }
          }] : []),
          ...(guideDisplayPower ? [{
            id: 'display-power-home',
            icon: 'perf',
            label: 'Tela e Energia',
            sub: 'Brilho, Hz, HDR, Lossless',
            onChoose: () => { openSubView('displayPower'); guideDisplayPower.load(); }
          }] : []),
          ...(guideAi ? [{
            id: 'ai-home',
            icon: 'note',
            label: 'Assistente IA',
            sub: 'Ollama local',
            onChoose: () => { openSubView('ai'); guideAi.load(); }
          }] : [])
        ], 2);

        if (sys.recentGames && sys.recentGames.length) {
          addLabel('Voltar a jogar');
          for (const g of sys.recentGames.slice(0, 4)) {
            addRow({
              id: 'play:' + g.id,
              thumb: g.cover || '',
              icon: g.cover ? '' : 'resume',
              label: g.title,
              sub: g.systemName || 'Biblioteca',
              chevron: true,
              onChoose: () => close('play:' + g.id)
            });
          }
        }
      }

    } else if (activeTab === 'profile') {
      // [FORK] Perfil: a aba própria para ver o perfil e trocar de conta, que deixavam o Início cheio (dono, 01/12/2026)
      $('bladeTitle').textContent = 'Perfil';
      $('bladeSub').textContent = 'Sua conta no Orbitals';
      addRow({ id: 'profile-jump', icon: 'user', label: 'Ver perfil', sub: 'Conquistas, capturas, atividade e saves', chevron: true, style: 'boxed', onChoose: () => close('profile') });
      // Multi conta: an open game belongs to whoever started it, so no switching during one
      if (info.inGame) addRow({ id: 'account-switch', icon: 'user', label: 'Trocar conta', sub: 'Feche o jogo antes: ele é de quem começou', style: 'boxed', onChoose: () => showToast('Feche o jogo antes de trocar de conta') });
      else addRow({ id: 'account-switch', icon: 'user', label: 'Trocar conta', sub: 'Quem vai jogar?', chevron: true, style: 'boxed', onChoose: () => close('switch-account') });
    } else if (activeTab === 'music') {
      const mg = sys.musicGuide || { connected: false, pearInstalled: false, playback: null, queue: [], recent: [], favorites: [], albums: [] };
      const fmtDur = ms => {
        const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
        return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
      };
      $('bladeTitle').textContent = 'Música';
      $('bladeSub').textContent = mg.connected ? (mg.providerLabel || 'YouTube Music') : 'YouTube Music';

      addRow({
        id: 'vol-music',
        kind: 'volume',
        onChoose: async () => {
          if (!guideApi) return;
          const r = await guideApi.setMute(!sys.audio.muted, false);
          if (r && r.audio) sys.audio = r.audio;
          updateVolumeDomOnly();
        },
        onStep: d => stepVolume(d * 4)
      });

      if (!mg.connected) {
        addMediaControls(false);
        addRow({
          id: 'mg-connect-btn',
          icon: 'music',
          label: mg.needsAuth
            ? 'Autorizar YouTube Music'
            : (mg.pearInstalled ? 'Iniciar YouTube Music' : 'Instalar YouTube Music (1 clique)'),
          sub: mg.needsAuth
            ? 'App detectado · toque para parear'
            : (mg.pearInstalled ? 'Abre em segundo plano e carrega fila, álbuns e favoritas' : 'Ir para a aba de instalação automática'),
          style: 'hero-pill',
          onChoose: async () => {
            if (!guideApi) return;
            if (mg.needsAuth && guideApi.musicPair) {
              showToast('Autorizando YouTube Music…');
              await guideApi.musicPair().catch(e => showToast((e && e.message) || 'Autorize na janela do Pear'));
              refreshGuideMusic();
            } else if (mg.pearInstalled && guideApi.musicLaunch) {
              showToast('Iniciando YouTube Music…');
              await guideApi.musicLaunch().catch(() => {});
              setTimeout(refreshGuideMusic, 2400);
            } else {
              close('music-hub');
            }
          }
        });
      } else {
        const pb = mg.playback;
        const pct = pb && pb.durationMs > 0 ? Math.max(0, Math.min(100, Math.round((Math.min(pb.progressMs, pb.durationMs) / pb.durationMs) * 100))) : 0;
        const btns = [
          {
            id: 'mg-prev', icon: 'mediaPrev', label: 'Ant.', title: 'Faixa anterior',
            onChoose: async () => { await guideApi.musicControl({ action: 'previous' }); setTimeout(refreshGuideMusic, 350); }
          },
          {
            id: 'mg-toggle', icon: pb && pb.playing ? 'pause' : 'resume', label: pb && pb.playing ? 'Pausar' : 'Tocar', active: !!(pb && pb.playing), title: 'Tocar ou pausar',
            onChoose: async () => { await guideApi.musicControl({ action: 'toggle' }); setTimeout(refreshGuideMusic, 300); }
          },
          {
            id: 'mg-next', icon: 'mediaNext', label: 'Próx.', title: 'Próxima faixa',
            onChoose: async () => { await guideApi.musicControl({ action: 'next' }); setTimeout(refreshGuideMusic, 350); }
          },
          {
            id: 'mg-like', icon: 'ach', label: pb && pb.liked ? 'Curtida' : 'Curtir', active: !!(pb && pb.liked), title: 'Favoritar música',
            onChoose: async () => { await guideApi.musicControl({ action: 'like' }); setTimeout(refreshGuideMusic, 350); }
          }
        ];
        const gid = ++gridSeq;
        const startIdx = rows.length;
        const barHtml = btns.map((b, pos) => {
          const idx = rows.length;
          rows.push({ ...b, _grid: { gid, cols: 4, pos, total: 4, startIdx } });
          return `<div class="g-item media-btn${b.active ? ' is-on' : ''}${idx === sel ? ' sel' : ''}" data-idx="${idx}" role="menuitem" title="${esc(b.title)}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[b.icon] || ''}</svg><span>${esc(b.label)}</span></div>`;
        }).join('');
        htmlParts.push(`
          <div class="media-widget">
            <div class="media-widget-top">
              ${pb && pb.cover
                ? `<img class="media-thumb" src="${esc(pb.cover)}" referrerpolicy="no-referrer" alt="">`
                : `<div class="media-thumb media-thumb-empty"><svg viewBox="0 0 24 24">${ICON.music}</svg></div>`}
              <div class="media-meta">
                <div class="media-app"><i class="media-dot${pb && pb.playing ? ' on' : ''}"></i><span>${pb ? (pb.playing ? 'Tocando' : 'Pausado') : 'Conectado'} · ${esc(mg.providerLabel || 'YouTube Music')}</span></div>
                <div class="media-title">${esc((pb && pb.title) || 'Escolha uma música ou álbum abaixo')}</div>
                ${pb && pb.artist ? `<div class="media-artist">${esc(pb.artist)}${pb.album ? ` · ${esc(pb.album)}` : ''}</div>` : ''}
                ${pb && pb.durationMs > 0 ? `<div class="music-prog"><span>${fmtDur(Math.min(pb.progressMs, pb.durationMs))}</span><i class="music-prog-rail"><b style="width:${pct}%"></b></i><span>${fmtDur(pb.durationMs)}</span></div>` : ''}
              </div>
            </div>
            <div class="media-widget-bar cols-4">${barHtml}</div>
          </div>
        `);
      }

      const musicSess = (sys.sessions || []).find(s => /youtube|pear|spotify|music|th-ch/i.test(String(s.name || '')));
      if (musicSess) {
        addRow({
          id: 'mg-app-vol',
          kind: 'appVolume',
          pid: musicSess.pid,
          label: `${musicSess.name} · Volume da música`,
          volume: musicSess.volume,
          muted: !!musicSess.muted,
          active: !!musicSess.active,
          onChoose: async () => {
            if (!guideApi || !guideApi.setAppMute) return;
            musicSess.muted = !musicSess.muted;
            render();
            const r = await guideApi.setAppMute(musicSess.pid, musicSess.muted).catch(() => null);
            if (r && Array.isArray(r.sessions)) sys.sessions = r.sessions;
            render();
          },
          onStep: d => stepAppVolume(musicSess.pid, d * 5)
        });
      }

      const queueList = Array.isArray(mg.queue) ? mg.queue : [];
      const recentList = Array.isArray(mg.recent) ? mg.recent : [];
      const favList = Array.isArray(mg.favorites) ? mg.favorites : [];
      const albumList = Array.isArray(mg.albums) ? mg.albums : [];
      if (mg.connected || recentList.length || favList.length || albumList.length) {
        addTileGrid([
          { id: 'mg-sec-queue', icon: 'music', label: 'Fila', stateText: String(queueList.length), active: sys.musicSection === 'queue', onChoose: () => { sys.musicSection = 'queue'; render(); } },
          { id: 'mg-sec-recent', icon: 'restart', label: 'Recentes', stateText: String(recentList.length), active: sys.musicSection === 'recent', onChoose: () => { sys.musicSection = 'recent'; render(); } },
          { id: 'mg-sec-fav', icon: 'ach', label: 'Favoritas', stateText: String(favList.length), active: sys.musicSection === 'favorites', onChoose: () => { sys.musicSection = 'favorites'; render(); } },
          { id: 'mg-sec-alb', icon: 'layout', label: 'Álbuns', stateText: String(albumList.length), active: sys.musicSection === 'albums', onChoose: () => { sys.musicSection = 'albums'; render(); } }
        ], 4);

        const items = sys.musicSection === 'recent' ? recentList
          : sys.musicSection === 'favorites' ? favList
          : sys.musicSection === 'albums' ? albumList
          : queueList;

        if (!items.length) {
          htmlParts.push('<div class="empty-hint">Nenhuma faixa aqui ainda. Toque ou curta músicas no YouTube Music para preencher esta lista.</div>');
        } else {
          for (let i = 0; i < Math.min(10, items.length); i++) {
            const it = items[i];
            const isAlbum = sys.musicSection === 'albums';
            const isQueue = sys.musicSection === 'queue';
            addRow({
              id: `mg-item-${sys.musicSection}-${i}`,
              thumb: it.cover || '',
              thumbSq: true,
              icon: it.cover ? '' : 'music',
              label: it.title || 'Sem título',
              sub: isAlbum
                ? `${it.artist || 'Álbum'} · ${it.count} faixa(s)`
                : `${it.artist || 'YouTube Music'}${it.duration ? ` · ${it.duration}` : ''}`,
              badge: it.selected ? 'Tocando' : '',
              badgeConn: !!it.selected,
              onChoose: async () => {
                if (!guideApi) return;
                try {
                  if (isQueue && Number.isInteger(it.index)) await guideApi.musicPlayIndex(it.index);
                  else if (it.videoId) await guideApi.musicPlayVideo(it.videoId);
                  showToast(`Tocando: ${it.title}`);
                  setTimeout(refreshGuideMusic, 450);
                } catch (e) {
                  showToast((e && e.message) || 'Inicie o YouTube Music para tocar esta faixa');
                }
              }
            });
          }
        }
      }

      const footTiles = [{ id: 'mg-refresh', icon: 'restart', label: 'Atualizar', sub: 'Fila e status', onChoose: () => refreshGuideMusic() }];
      if (!info.inGame) {
        footTiles.unshift({ id: 'mg-open-full', icon: 'music', label: 'Abrir Player', sub: 'Busca e Spotify', onChoose: () => close('music-hub') });
      }
      addMiniGrid(footTiles, footTiles.length);

    } else if (activeTab === 'settings') {
      // ==================== ORBITALS QUICK SETTINGS BLADE ====================
      $('bladeTitle').textContent = 'Configurações';
      $('bladeSub').textContent = sys.audio.outputName ? sys.audio.outputName.split('(')[0].trim() : '';

      addLabel('Capturas e vídeo');
      addRow({ id: 'buffer-pref', label: 'Buffer de 30 s', toggle: !!sys.videoRec.replayEnabled, onChoose: () => setBuffer(!sys.videoRec.replayEnabled) });
      addRow({ id: 'record-rate', label: 'Taxa de quadros', badge: (sys.videoRec.recordFps || 60) + ' fps', onChoose: async () => {
        try {
          Object.assign(sys.videoRec, await guideApi.recordFps(sys.videoRec.recordFps === 30 ? 60 : 30));
          if (open) render();
        } catch { showToast('Falha ao salvar taxa de quadros'); }
      }});
      htmlParts.push('<div class="g-sep"></div>');
      addRow({ id: 'discord-settings', icon: 'discord', label: 'Discord', chevron: true, onChoose: () => openSubView('discord') });

      const micMuted = !!sys.audio.micMuted;
      addRow({
        id: 'mic-pill',
        icon: micMuted ? 'micOff' : 'mic',
        label: !sys.audio.hasMic ? 'Sem microfone detectado' : (micMuted ? 'Microfone silenciado' : 'Microfone ligado'),
        style: 'hero-pill' + (micMuted ? ' muted-mic' : ''),
        onChoose: async () => {
          if (!guideApi || !sys.audio.hasMic) return;
          const r = await guideApi.setMute(!sys.audio.micMuted, true);
          if (r && r.audio) sys.audio = r.audio;
          showToast(sys.audio.micMuted ? 'Microfone silenciado' : 'Microfone ativado');
          render();
        }
      });

      addTileGrid([
        {
          id: 'fps-btn',
          icon: 'fps',
          label: 'FPS',
          stateText: sys.fpsEnabled ? 'Ligado' : 'Desligado',
          active: !!sys.fpsEnabled,
          title: `Mostrar FPS (${fpsHk})`,
          onChoose: () => triggerFpsOverlay()
        },
        {
          id: 'osk-btn',
          icon: 'kbd',
          label: 'Teclado',
          stateText: 'Abrir',
          onChoose: async () => {
            if (!guideApi || !guideApi.showKeyboard) return;
            close('resume');
            try {
              const r = await guideApi.showKeyboard();
              if (r && r.ok === false) showToast('Não foi possível abrir o teclado virtual');
            } catch {
              showToast('Não foi possível abrir o teclado virtual');
            }
          }
        },
        info.inGame
          ? { id: 'exit-game-btn', icon: 'quit', label: 'Sair do jogo', stateText: 'Hub', onChoose: () => close('quit') }
          : { id: 'fs-toggle-btn', icon: 'desktop', label: sys.isFullscreen ? 'Janela' : 'Tela Cheia', stateText: 'Alternar', onChoose: () => close('fullscreen-toggle') }
      ], 3);

      addMiniGrid([
        {
          id: 'audio-out-row',
          icon: 'vol',
          label: 'Saída de áudio',
          sub: (sys.audio.outputName || 'Sistema').split('(')[0].trim(),
          onChoose: () => openSubView('audioOut')
        },
        {
          id: 'mixer-row',
          icon: 'mixer',
          label: 'Mixer por app',
          sub: sys.media && sys.media.active ? (sys.media.appName || 'Mídia ativa') : 'Volumes individuais',
          onChoose: () => openSubView('mixer')
        },
        {
          id: 'net-row',
          icon: 'wifi',
          label: 'Rede',
          sub: sys.network.connected ? (sys.network.name || sys.network.type || 'Conectado') : 'Offline',
          active: !!sys.network.connected,
          onChoose: () => openSubView('network')
        },
        {
          id: 'bt-row',
          icon: sys.bluetooth.enabled ? 'bt' : 'btOff',
          label: 'Bluetooth',
          sub: sys.bluetooth.enabled ? (btConnCount > 0 ? `${btConnCount} conectado(s)` : 'Ativado') : 'Desativado',
          active: !!sys.bluetooth.enabled && btConnCount > 0,
          onChoose: () => openSubView('bluetooth')
        }
      ], 2);

      addRow({
        id: 'autopause-toggle',
        icon: 'pause',
        label: 'Pausar jogo ao abrir Guia',
        sub: sys.config.autoPauseOnGuide !== false ? 'Ativado' : 'Desativado (modo online)',
        toggle: sys.config.autoPauseOnGuide !== false,
        onChoose: async () => {
          if (!guideApi) return;
          const next = !(sys.config.autoPauseOnGuide !== false);
          const r = await guideApi.setConfig({ autoPauseOnGuide: next });
          if (r && r.config) sys.config = r.config;
          render();
        }
      });

      // [FORK] Guide from the controller on a handheld without a Guide button (ROG Ally, Legion Go)
      const r3On = !(sys.config && sys.config.guidePadHold === 'off');
      addRow({
        id: 'guide-r3-hold',
        icon: 'cursor',
        label: 'Abrir o Guia segurando R3',
        sub: r3On ? 'Segure o analógico direito afundado (no jogo, um pouco mais) · Para portáteis sem botão Xbox' : 'Desativado',
        toggle: r3On,
        onChoose: async () => {
          if (!guideApi) return;
          const r = await guideApi.setConfig({ guidePadHold: r3On ? 'off' : 'r3' });
          if (r && r.config) sys.config = r.config;
          showToast(r3On ? 'Segurar R3 não abre mais o Guia' : 'Segure R3 para abrir o Guia');
          render();
        }
      });

      const guideHk = (sys.config && sys.config.guideHotkey) || 'Alt+G';
      addRow({
        id: 'guide-hotkey-settings',
        icon: 'kbd',
        label: 'Atalho do Guia no Windows',
        sub: guideHk === 'off' ? 'Desativado · Toque para ativar' : 'Abre o Guia em qualquer tela · Toque para alternar',
        badge: guideHk === 'off' ? 'Off' : guideHk,
        onChoose: cycleGuideHotkey
      });

      addRow({
        id: 'airplane-row',
        icon: 'airplane',
        label: 'Modo avião',
        sub: sys.network.airplaneMode ? 'Ativado' : 'Desativado',
        toggle: !!sys.network.airplaneMode,
        onChoose: async () => {
          if (!guideApi) return;
          const r = await guideApi.setAirplane(!sys.network.airplaneMode);
          if (r && r.network) sys.network = r.network;
          if (r && r.bluetooth) sys.bluetooth = r.bluetooth;
          updateClockAndStatus();
          render();
        }
      });

      addRow({
        id: 'cursor-row',
        icon: 'cursor',
        label: 'Cursor do Gamepad',
        sub: sys.config.gamepadCursor ? 'Ativado (analógico = mouse)' : 'Desativado',
        toggle: !!sys.config.gamepadCursor,
        onChoose: async () => {
          if (!guideApi) return;
          const next = !sys.config.gamepadCursor;
          const r = await guideApi.setConfig({ gamepadCursor: next });
          if (r && r.config) sys.config = r.config;
          showToast(next ? 'Cursor do Gamepad ativado' : 'Cursor do Gamepad desativado');
          render();
        }
      });

      // [FORK] Interruptor privado da aba Repacks (visível apenas para a conta principal p1)
      if (sys.repackAccess && sys.repackAccess.isOwner) {
        const repVis = sys.repackAccess.showTab !== false;
        addRow({
          id: 'repack-tab-row',
          icon: 'download',
          label: 'Aba Repacks na Biblioteca',
          sub: repVis ? 'Visível para a sua conta' : 'Oculta da Biblioteca',
          toggle: repVis,
          onChoose: async () => {
            if (!guideApi) return;
            const next = !(sys.repackAccess && sys.repackAccess.showTab !== false);
            const r = await guideApi.setConfig({ repackShowTab: next });
            if (r && r.repackAccess) sys.repackAccess = r.repackAccess;
            else sys.repackAccess = { ...(sys.repackAccess || { isOwner: true }), showTab: next, visible: next };
            showToast(next ? 'Aba Repacks visível' : 'Aba Repacks oculta');
            render();
          }
        });
      }

      if (!info.inGame) {
        addRow({
          id: 'fs-settings-btn',
          icon: 'desktop',
          label: sys.isFullscreen ? 'Alternar para Modo Janela' : 'Entrar em Tela Cheia',
          sub: sys.isFullscreen ? 'Exibindo em tela cheia' : 'Exibindo em janela',
          style: 'boxed',
          onChoose: () => close('fullscreen-toggle')
        });
        const up = sys.updateInfo || null;
        const hasUp = !!(up && up.hasUpdate);
        addMiniGrid([
          {
            id: 'music-hub-row',
            icon: 'music',
            label: 'Música e Social',
            sub: 'YT Music, Spotify, Discord',
            onChoose: () => close('music-hub')
          },
          {
            id: 'steam-downloads-row',
            icon: 'download',
            label: 'Downloads Steam',
            sub: 'Fila e atualizações',
            onChoose: () => close('steam-downloads')
          },
          {
            id: 'check-updates-row',
            icon: 'save',
            label: hasUp ? `Atualizar v${up.latestVersion}` : 'Atualizações',
            sub: hasUp ? 'Nova versão!' : `v${(up && up.currentVersion) || '1.0.0'}`,
            active: hasUp,
            onChoose: () => close('check-updates')
          },
          {
            id: 'power-row',
            icon: 'power',
            label: 'Ligar / Desligar',
            sub: 'Suspender ou sair',
            onChoose: () => openSubView('power')
          }
        ], 2);
      } else {
        addSep();
        addRow({
          id: 'power-row',
          icon: 'power',
          label: 'Ligar / Desligar',
          sub: 'Suspender, reiniciar ou desligar',
          chevron: true,
          onChoose: () => openSubView('power')
        });
      }

    } else if (activeTab === 'pads') {
      // ==================== CONTROLLERS & DEVICES TAB ====================
      $('bladeTitle').textContent = 'Controles';
      $('bladeSub').textContent = '4 posições';

      addAllyShortcut('ally-pads');
      pads?.rows(null, { addRow, htmlParts, sys, openSubView });
      addRow({
        id: 'cursor-pads',
        icon: 'cursor',
        label: 'Cursor do Gamepad (Modo Mouse)',
        sub: sys.config.gamepadCursor ? 'Analógico move o ponteiro · A clica' : 'Desativado',
        toggle: !!sys.config.gamepadCursor,
        style: 'boxed',
        onChoose: async () => {
          if (!guideApi) return;
          const next = !sys.config.gamepadCursor;
          const r = await guideApi.setConfig({ gamepadCursor: next });
          if (r && r.config) sys.config = r.config;
          render();
        }
      });

      const btPads = btDevs.filter(d => d.kind === 'gamepad' || d.kind === 'audio');
      if (btPads.length) {
        addLabel('Controles e Fones Bluetooth Pareados');
        for (const d of btPads) {
          addRow({
            id: 'padbt:' + d.id,
            icon: d.kind === 'gamepad' ? 'tabPads' : 'headset',
            label: d.name,
            sub: d.connected ? 'Conectado via Bluetooth' : 'Desconectado · Toque para conectar',
            badge: d.connected ? 'Conectado' : 'Conectar',
            badgeConn: !!d.connected,
            style: 'boxed',
            onChoose: async () => {
              if (!guideApi || sys.btBusy) return;
              sys.btBusy = true;
              showToast(`${d.connected ? 'Desconectando' : 'Conectando'} ${d.name}…`);
              try {
                const r = await guideApi.btConnect({ deviceId: d.id, mac: d.mac, connect: !d.connected });
                if (r && r.bluetooth) sys.bluetooth = r.bluetooth;
              } finally {
                sys.btBusy = false; updateClockAndStatus(); render();
              }
            }
          });
        }
      }

      addSep();
      addRow({
        id: 'pads-bt-manage',
        icon: 'bt',
        label: 'Parear ou gerenciar Bluetooth',
        chevron: true,
        onChoose: () => { activeTab = 'settings'; openSubView('bluetooth'); }
      });

    } else if (activeTab === 'captures') {
      // ==================== CAPTURES TAB (Compact Console quick actions) ====================
      $('bladeTitle').textContent = 'Capturas e vídeo';
      const rec = sys.videoRec || {};
      $('bladeSub').textContent = rec.downloading ? 'Preparando gravador…' : '';
      addTileGrid([
        {
          id: 'cap-now',
          icon: 'shot',
          label: 'Capturar',
          title: 'Tirar print em resolução nativa (4K DPI-aware)',
          onChoose: async () => {
            if (!guideApi) { close('shot'); return; }
            try {
              const r = await guideApi.captureNow();
              if (r && Array.isArray(r.recentCaptures)) sys.recentCaptures = r.recentCaptures;
              showToast(r && r.ok ? 'Captura salva e organizada!' : 'Não foi possível capturar a tela');
              // (o Obturador toca na janela principal a cada captura salva: renderer/fork/captures/capture-sound.js)
              render();
            } catch {
              showToast('Erro ao capturar a tela');
            }
          }
        },
        {
          id: 'cap-rec',
          icon: rec.recording ? 'pause' : 'record',
          label: rec.recording ? 'Parar vídeo' : 'Gravar vídeo',
          active: !!rec.recording,
          title: 'Gravar vídeo nativo com FFmpeg',
          onChoose: async () => {
            if (!guideApi || !guideApi.toggleRecord) return;
            try {
              if (!rec.available && !rec.recording) showToast('Preparando gravador em segundo plano…');
              const r = await guideApi.toggleRecord();
              if (r && r.state) sys.videoRec = { ...sys.videoRec, ...r.state };
              if (r && r.ok === false) {
                showToast((r && r.error) || 'Não foi possível iniciar a gravação agora.');
              } else {
                showToast(sys.videoRec.recording ? 'Gravação iniciada (MP4)' : 'Gravação salva na pasta de capturas!');
                cue('open');
              }
              render();
            } catch {
              showToast('Erro ao acionar gravação de vídeo');
            }
          }
        },
        {
          id: 'cap-replay-save',
          icon: 'download',
          label: 'Salvar últimos 30 s',
          cut: !rec.replayActive,
          title: 'Salvar os últimos 30 segundos em MP4 sem re-codificar',
          onChoose: async () => {
            if (!rec.replayActive) return openSubView('buffer');
            if (rec.replayStartedAt) {
              const left = Math.ceil((rec.replayStartedAt + 30000 - Date.now()) / 1000);
              if (left > 0) return showToast('O primeiro clipe estará disponível em ' + left + ' s.');
            }
            if (!guideApi || !guideApi.saveReplayClip) return;
            try {
              const r = await guideApi.saveReplayClip();
              if (r && r.state) sys.videoRec = { ...sys.videoRec, ...r.state };
              if (r && Array.isArray(r.recentCaptures)) sys.recentCaptures = r.recentCaptures;
              if (r && r.ok) {
                showToast('Clipe dos últimos 30s salvo!');
                cue('open');
              } else {
                showToast((r && r.error) || 'Ative "Buffer 30s" antes de salvar o clipe.');
              }
              render();
            } catch {
              showToast('Erro ao salvar clipe de 30s');
            }
          }
        },
        {
          id: 'cap-org',
          icon: 'folder',
          label: 'Organizar',
          onChoose: async () => {
            if (!guideApi) return;
            const r = await guideApi.organizeCaptures();
            if (r && Array.isArray(r.recentCaptures)) sys.recentCaptures = r.recentCaptures;
            const moved = (r && typeof r.moved === 'number') ? r.moved : 0;
            showToast(moved > 0 ? `${moved} captura(s) organizada(s)!` : 'Tudo já está organizado!');
            render();
          }
        }
      ], 2);
      if (!info.inGame) {
        addTileGrid([
          { id: 'cap-view', icon: 'user', label: 'Meu perfil', onChoose: () => close('profile-captures') },
          { id: 'cap-open-full', icon: 'tabCaptures', label: 'Galeria', onChoose: () => close('captures') }
        ], 2);
      }

      const sessCaps = info.inGame ? sessionCaptures() : [];
      const gameCaps = info.inGame ? gameCaptures().filter(c => !sessCaps.includes(c)) : [];
      if (sessCaps.length) { addLabel(`Nesta sessão (${sessCaps.length})`); htmlParts.push(capGrid(sessCaps.slice(0, 6))); }
      if (gameCaps.length) { addLabel(`Deste jogo (${gameCaps.length})`); htmlParts.push(capGrid(gameCaps.slice(0, 6))); }
      if (!sessCaps.length && !gameCaps.length && sys.recentCaptures && sys.recentCaptures.length) {
        addLabel('Últimas capturas salvas');
        htmlParts.push('<div class="cap-grid">' + sys.recentCaptures.slice(0, 6).map(c => `
          <div class="cap-card">
            <img src="${esc(c.thumbUrl)}" alt="" loading="lazy">
            <span>${esc(c.gameName)}</span>
          </div>
        `).join('') + '</div>');
      }

      addRow({ id: 'capture-folders', label: 'Acessar pastas', icon: 'folder', chevron: true, onChoose: async () => {
        try {
          folders = await guideApi.captureFolders();
          if (!open || activeTab !== 'captures' || subView) return;
          if (folders.length) openSubView('folders');
          else showToast('Nenhuma pasta configurada');
        } catch { showToast('Pastas indisponíveis'); }
      }});
    } else if (activeTab === 'perf') {
      // ==================== PERFORMANCE & FPS TAB (Compact Console grid) ====================
      const pf = sys.perf || {};
      $('bladeTitle').textContent = 'Desempenho';
      $('bladeSub').textContent = pf.gpuName ? pf.gpuName.replace(/^NVIDIA GeForce /i, '') : 'Monitor do Sistema';



      const ov = sys.fpsOverlay || {};
      const posShort = { 'top-left': 'Sup. Esq', 'top-right': 'Sup. Dir', 'bottom-left': 'Inf. Esq', 'bottom-right': 'Inf. Dir' };
      addTileGrid([
        {
          id: 'perf-fps-btn',
          icon: 'fps',
          label: 'Overlay FPS',
          stateText: sys.fpsEnabled ? (ov.levelLabel || 'Ligado') : 'Desligado',
          active: !!sys.fpsEnabled,
          title: 'Ligar ou desligar o overlay nativo de desempenho',
          onChoose: () => triggerFpsOverlay()
        },
        {
          id: 'perf-overlay-level',
          icon: 'tabPerf',
          label: 'Modo',
          stateText: ov.levelLabel || 'Desligado',
          active: !!sys.fpsEnabled,
          title: 'Ciclar: Desligado · Só FPS · Compacto · Completo',
          onChoose: () => cycleFpsOverlayLevel()
        },
        {
          id: 'perf-overlay-pos',
          icon: 'desktop',
          label: 'Posição',
          stateText: posShort[ov.position] || 'Sup. Esq',
          title: 'Alternar o canto da tela',
          onChoose: () => cycleFpsOverlayPosition()
        }
      ], 2);
      if (guideDisplayPower) {
        addRow({
          id: 'perf-display-power',
          icon: 'desktop',
          label: 'Tela, Energia e Lossless Scaling',
          sub: 'Brilho, Hz, HDR, perfil de energia e Lossless Scaling',
          chevron: true,
          style: 'boxed',
          onChoose: () => { openSubView('displayPower'); guideDisplayPower.load(); }
        });
      }

      addRow({
        id: 'perf-open-logs',
        icon: 'folder',
        label: 'Pasta de logs de diagnóstico',
        sub: 'Eventos e erros gravados em JSONL para análise',
        chevron: true,
        style: 'boxed',
        onChoose: async () => {
          if (guideApi && guideApi.openLogsFolder) {
            await guideApi.openLogsFolder();
            showToast('Pasta de logs aberta');
          }
        }
      });

      const gpuVal = pf.gpuPct != null ? `${pf.gpuPct}%` : '—';
      const gpuSub = pf.gpuTemp != null ? `${pf.gpuTemp}°C · ${pf.gpuName || 'GPU'}` : (pf.gpuName || 'Placa de vídeo');
      const batVal = pf.batteryPct != null ? `${pf.batteryPct}%` : 'AC';
      const batSub = pf.batteryPct != null ? (pf.charging ? 'Carregando' : 'Na bateria') : 'Conectado à tomada';

      htmlParts.push(`
        <div class="perf-grid">
          <div class="perf-box">
            <div class="perf-k">CPU</div>
            <div class="perf-v">${pf.cpuPct || 0}%</div>
            <div class="perf-bar"><i style="width:${Math.min(100, pf.cpuPct || 0)}%"></i></div>
          </div>
          <div class="perf-box">
            <div class="perf-k">Memória RAM</div>
            <div class="perf-v">${pf.ramPct || 0}%</div>
            <div class="perf-s">${pf.ramUsedGb || 0} / ${pf.ramTotalGb || 0} GB</div>
            <div class="perf-bar"><i style="width:${Math.min(100, pf.ramPct || 0)}%"></i></div>
          </div>
          <div class="perf-box">
            <div class="perf-k">GPU</div>
            <div class="perf-v">${esc(gpuVal)}</div>
            <div class="perf-s">${esc(gpuSub)}</div>
            <div class="perf-bar"><i style="width:${Math.min(100, pf.gpuPct || 0)}%"></i></div>
          </div>
          <div class="perf-box">
            <div class="perf-k">Energia</div>
            <div class="perf-v">${esc(batVal)}</div>
            <div class="perf-s">${esc(batSub)}</div>
          </div>
        </div>
      `);

      const drives = Array.isArray(pf.drives) ? pf.drives : [];
      if (drives.length) {
        addLabel('Armazenamento dos HDs');
        htmlParts.push(drives.map(d => `
          <div class="drive-row">
            <div class="drive-top">
              <span>${esc(d.name)} ${d.label ? '· ' + esc(d.label) : ''}</span>
              <small>${d.freeGb} GB livres de ${d.totalGb} GB</small>
            </div>
            <div class="perf-bar"><i style="width:${Math.min(100, d.usedPct || 0)}%"></i></div>
          </div>
        `).join(''));
      }
    }

    document.body.classList.remove('in-wins');
    if (sel >= rows.length) sel = Math.max(0, rows.length - 1);
    body.innerHTML = htmlParts.join('');
    if (subView === 'controller') pads.mount(document, sys.pads);
    if (subView === 'ai' && guideAi) guideAi.bind(body);
    syncSelectionDom(false);
    renderFooter();
  }

  function syncSelectionDom(scrollSmooth = true) {
    const body = $('bladeBody');
    if (!body) return;
    const nodes = body.querySelectorAll('[data-idx]');
    nodes.forEach(n => {
      const idx = Number(n.dataset.idx);
      n.classList.toggle('sel', idx === sel);
    });
    const activeNode = body.querySelector(`[data-idx="${sel}"]`);
    if (activeNode) {
      try {
        activeNode.scrollIntoView({ block: 'nearest', behavior: scrollSmooth ? 'smooth' : 'auto' });
      } catch {}
    }
    renderFooter();
  }

  function renderFooter() {
    const guide = `<span data-b="home"><b class="guide">${info && info.glyphs === 'nintendo' ? 'Home' : 'Guia'}</b>${info && info.inGame ? 'Voltar ao jogo' : 'Fechar'}</span>`;
    if (subView === 'ach') {
      const GA = window.FORK_GUIDE_ACH;
      const sorts = (GA && GA.SORTS) || (window.AchGroup && window.AchGroup.SORTS) || [];
      const sort = ((sorts.find(s => s[0] === achSort) || sorts[0]) || ['', ''])[1];
      const ok = achState === 'ok' && !!ach;
      const curA = ok ? achItems[achSel] : null;
      const hasShot = !!(curA && curA.earned && achShotMatch);
      const aHint = achShotOpen
        ? `<span data-b="b"><b>${glyph('back')}</b>Fechar print</span>`
        : achState === 'err'
          ? `<span data-b="a"><b>${glyph('ok')}</b>Tentar de novo</span>`
          : curA && !curA.earned
            ? `<span data-b="a"><b>${glyph('ok')}</b>Buscar guia</span>`
            : hasShot
              ? `<span data-b="a"><b>${glyph('ok')}</b>Ver print</span>`
              : '';
      $('foot').innerHTML =
        aHint +
        (!achShotOpen ? `<span data-b="b"><b>${glyph('back')}</b>Voltar</span>` : '') +
        (ok && !achShotOpen ? `<span><b>${glyphX('lb')}</b><b>${glyphX('rb')}</b>Filtros</span>` : '') +
        (ok && !achShotOpen ? `<span data-b="y"><b>${glyphX('y')}</b>Ordem: ${sort}</span>` : '') +
        guide;
      return;
    }

    const cur = rows[sel];
    const isVol = cur && (cur.kind === 'volume' || cur.kind === 'appVolume');
    const backLbl = subView ? 'Voltar' : (info && info.inGame ? 'Continuar' : 'Fechar');
    $('foot').innerHTML =
      `<span data-b="a"><b>${glyph('ok')}</b>${isVol ? 'Mudo' : 'Confirmar'}</span>` +
      (isVol ? `<span><b>↔</b>Volume</span>` : '') +
      `<span data-b="b"><b>${glyph('back')}</b>${backLbl}</span>` +
      `<span><b>${glyphX('lb')}</b><b>${glyphX('rb')}</b>Abas</span>` +
      guide;
  }

  // ---------- Hold & Repeat Mechanics ----------
  function cancelHold() {
    cancelAnimationFrame(holdT);
    holdT = 0;
    holdShown = 0;
    holdFull = false;
    const h = document.querySelector('.g-item.sel .hold');
    if (h) h.style.width = '0%';
  }

  function holdLoop() {
    const cur = rows[sel];
    if (!cur || !cur.hold) { cancelHold(); return; }
    if (holdFull) {
      holdT = 0;
      holdFull = false;
      if (cur.onChoose) cur.onChoose();
      return;
    }
    const p = Math.min(1, (performance.now() - holdStart) / HOLD_MS, holdShown + 0.08);
    holdShown = p;
    const h = document.querySelector('.g-item.sel .hold');
    if (h) h.style.width = (p * 100) + '%';
    if (p >= 1) holdFull = true;
    holdT = requestAnimationFrame(holdLoop);
  }

  function moveSel(delta) {
    if (!rows.length) return;
    cancelHold();
    const cur = rows[sel];
    if (cur && cur._grid) {
      const { cols, pos, total, startIdx } = cur._grid;
      if (delta > 0) {
        if (pos + cols < total) sel = startIdx + pos + cols;
        else sel = (startIdx + total) % rows.length;
      } else {
        if (pos - cols >= 0) sel = startIdx + pos - cols;
        else sel = (startIdx - 1 + rows.length) % rows.length;
      }
    } else {
      sel = (sel + delta + rows.length) % rows.length;
    }
    syncSelectionDom(true);
    cue('tick', { dir: delta > 0 ? 1 : -1 });
  }

  function moveGridHorizontal(dir) {
    const cur = rows[sel];
    if (!cur || !cur._grid) return false;
    const { cols, pos, total, startIdx } = cur._grid;
    const col = pos % cols;
    const nextCol = col + dir;
    if (nextCol < 0 || nextCol >= cols) return false;
    const nextPos = pos + dir;
    if (nextPos < 0 || nextPos >= total) return false;
    cancelHold();
    sel = startIdx + nextPos;
    syncSelectionDom(true);
    cue('tick', { dir });
    return true;
  }

  function stepHorizontal(dir) {
    const cur = rows[sel];
    if (cur && typeof cur.onStep === 'function') {
      cur.onStep(dir);
      return true;
    }
    return false;
  }

  function startRepeat(dirName, fn) {
    stopRepeat();
    repeatDir = dirName;
    fn();
    repeatTimer = setTimeout(function tickRepeat() {
      if (repeatDir !== dirName || !open) return;
      fn();
      repeatTimer = setTimeout(tickRepeat, dirName === 'left' || dirName === 'right' ? 85 : 115);
    }, 320);
  }

  function stopRepeat(dirName) {
    if (dirName && repeatDir !== dirName) return;
    repeatDir = null;
    clearTimeout(repeatTimer);
    repeatTimer = 0;
  }

  function activateCurrent(down) {
    const cur = rows[sel];
    if (!cur) return;
    if (!down) {
      cancelHold();
      return;
    }
    if (cur.hold) {
      if (!holdT) {
        holdStart = performance.now();
        holdShown = 0;
        holdFull = false;
        holdT = requestAnimationFrame(holdLoop);
      }
      return;
    }
    if (cur.onChoose) cur.onChoose();
  }

  function close(action) {
    if (!open) return;
    cancelHold();
    stopRepeat();
    clearInterval(clockT);
    clearInterval(perfT);
    cue(!action || action === 'resume' || action === 'quit' ? 'guideClose' : 'open');
    pads?.stop();
    open = false;
    subView = null;
    document.body.classList.remove('open', 'in-ach', 'in-wins');
    api.act(action || 'resume');
    clearTimeout(sndT);
    sndT = setTimeout(() => {
      if (!open && window.Sound && Sound.fadeOut) {
        try { Sound.fadeOut(400); } catch {}
      }
    }, 900);
  }

  // ---------- Console-Style In-Game Achievements (docs/GUIA-CONQUISTAS-PLAN.md) ----------
  const AG = window.AchGroup;
  const GA = window.FORK_GUIDE_ACH;
  let ach = null, achState = '', achErr = '', achItems = [], achTiles = [], achSel = 0, achShown = -1, achSeq = 0, achIO = null, achFilter = 'all', achSort = 'order';
  let achPane = 'list', achShotOpen = false, achShotMatch = null;
  const achLabel = () => (info && info.achLabel) || 'Conquistas';
  const achSrc = () => (info && info.achSrc) || 'RetroAchievements';
  const achGameTitle = () => (info && info.title) || (ach && ach.game) || '';
  const achWorth = p => p.unit === 'G' ? ['Gamerscore', a => `${a.points} G`] : p.unit === 'trophy' ? ['Grau', a => a.grade || '—'] : ['Pontos', a => String(a.points || 0)];
  const domEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function achReset() {
    achSeq++; ach = null; achItems = []; achTiles = []; achShown = -1; achState = '';
    achPane = 'list'; achShotOpen = false; achShotMatch = null;
    if (achIO) { achIO.disconnect(); achIO = null; }
  }
  function enterAch() {
    ach = null; achSel = 0; achFilter = 'all'; achPane = 'list'; achShotOpen = false; achShotMatch = null;
    cue('open'); achLoad(false);
  }
  function leaveAch() {
    achReset();
    subView = null;
    sel = parentSelMemory[activeTab] || 0;
    render();
    cue('back');
  }
  function achLoad(force) {
    const seq = ++achSeq; achState = 'load'; achErr = ''; render();
    Promise.resolve().then(() => api.achList ? api.achList(!!force) : null).then(
      p => { if (seq !== achSeq || subView !== 'ach') return; ach = p && Array.isArray(p.achievements) && p.achievements.length ? p : null; achState = ach ? 'ok' : 'none'; achSel = 0; achPane = 'list'; achShotOpen = false; render(); },
      e => { if (seq !== achSeq || subView !== 'ach') return; achState = 'err'; achErr = ptToast((e && e.message) || ''); render(); }
    );
  }
  function achOpenSearch(a) {
    if (!a || !api.guide || !api.guide.openAchSearch) return;
    cue('ok');
    showToast('Abrindo guia no navegador…');
    api.guide.openAchSearch(achGameTitle(), a.title || '').catch(e => showToast((e && e.message) || 'Não foi possível abrir o navegador.'));
  }
  function achToggleShot(show) {
    if (show && !achShotMatch) return;
    achShotOpen = !!show;
    cue(show ? 'open' : 'back');
    renderAchLightbox();
    renderFooter();
  }
  function renderAchLightbox() {
    let lb = $('achLightbox');
    if (!achShotOpen || !achShotMatch) {
      if (lb) lb.remove();
      return;
    }
    const a = achItems[achSel];
    if (!a) { if (lb) lb.remove(); return; }
    if (!lb) {
      lb = domEl('div', 'ga-lightbox');
      lb.id = 'achLightbox';
      $('bladeBody').append(lb);
    }
    lb.innerHTML = '';
    const box = domEl('div', 'ga-lb-box');
    const head = domEl('div', 'ga-lb-head');
    const im = domEl('img', 'ga-lb-ico'); im.alt = ''; im.src = AG ? AG.img(a) : '';
    const hcopy = domEl('div', 'ga-lb-copy');
    hcopy.append(domEl('div', 'ga-lb-title', a.title || 'Conquista'));
    if (a.desc) hcopy.append(domEl('div', 'ga-lb-desc', a.desc));
    const metaParts = [];
    const rar = GA && GA.formatRarity(a.rarity);
    if (rar) metaParts.push(`${rar} dos jogadores`);
    const dt = GA ? GA.formatDate(a.date) : '';
    if (dt) metaParts.push(`Conquistada em ${dt}`);
    if (metaParts.length) hcopy.append(domEl('div', 'ga-lb-meta', metaParts.join(' · ')));
    const closeBtn = domEl('button', 'ga-lb-close', 'Fechar');
    closeBtn.type = 'button'; closeBtn.dataset.achAct = 'close-shot';
    head.append(im, hcopy, closeBtn);
    const shot = domEl('img', 'ga-lb-shot');
    shot.alt = a.title || '';
    shot.src = achShotMatch.thumbUrl || '';
    box.append(head, shot);
    lb.append(box);
  }
  function renderAch(nav) {
    if (!AG || !GA) { nav.append(domEl('div', 'ach-msg', 'Módulo de conquistas indisponível.')); return; }
    if (achIO) { achIO.disconnect(); achIO = null; }
    if (achState !== 'ok' || !ach) {
      achItems = []; achTiles = []; achShotMatch = null;
      const top = domEl('div', 'ga-header');
      top.append(domEl('h2', 'ga-title', achLabel()));
      nav.append(top);
      const m = domEl('div', 'ach-msg' + (achState === 'err' ? ' err' : ''));
      if (achState === 'load') m.append(domEl('b', '', `Carregando de ${achSrc()}…`));
      else if (achState === 'err') m.append(domEl('b', '', 'Falha ao carregar conquistas'), domEl('span', '', achErr));
      else m.append(domEl('b', '', 'Nenhuma conquista para este jogo'));
      nav.append(m);
      return;
    }

    const sum = GA.summarize(ach);
    const split = domEl('div', 'ga-split');

    // Coluna esquerda: cabeçalho, pílulas de filtro, contador e lista
    const left = domEl('div', 'ga-left');
    const head = domEl('div', 'ga-header');
    const titleWrap = domEl('div', 'ga-title-wrap');
    titleWrap.append(domEl('h2', 'ga-title', achLabel()), domEl('span', 'ga-frac', `${sum.earned} / ${sum.total}`));
    head.append(titleWrap);
    const filterRow = domEl('div', 'ga-filter-row');
    const tabs = domEl('div', 'ach-tabs ga-tabs'); tabs.id = 'achTabs';
    const counter = domEl('span', 'ga-counter', ''); counter.id = 'achCounter';
    filterRow.append(tabs, counter);
    const wall = domEl('div', 'ga-list'); wall.id = 'achWall';
    left.append(head, filterRow, wall);

    // Coluna direita: resumo do jogo + card contextual da conquista focada
    const right = domEl('div', 'ga-right');
    const summaryCard = domEl('div', 'ga-summary');
    const sumTop = domEl('div', 'ga-sum-top');
    sumTop.append(domEl('div', 'ga-sum-game', achGameTitle() || achSrc()), domEl('div', 'ga-sum-pct', `${sum.earned} de ${sum.total} · ${sum.percent}%`));
    const bar = domEl('div', 'ga-bar'), bi = domEl('i'); bi.style.width = sum.percent + '%'; bar.append(bi);
    const tierRow = domEl('div', 'ga-tier-row');
    [['platinum', sum.tiers.platinum], ['gold', sum.tiers.gold], ['silver', sum.tiers.silver], ['bronze', sum.tiers.bronze]].forEach(([tk, count]) => {
      const pill = domEl('span', 'ga-tier-pill');
      pill.innerHTML = GA.tierSvg(tk);
      pill.append(domEl('b', '', String(count)));
      tierRow.append(pill);
    });
    summaryCard.append(sumTop, bar, tierRow);

    const card = domEl('div', 'ga-detail'); card.id = 'achCard';
    right.append(summaryCard, card);

    split.append(left, right);
    nav.append(split);
    achWall(true);
  }
  function achWall(first) {
    const wall = $('achWall'); if (!wall || !ach || !AG || !GA) return;
    const all = ach.achievements;
    achItems = GA.filterAndSort(all, achFilter, achSort);
    achSel = first ? Math.max(0, achItems.findIndex(a => !a.earned)) : 0;
    if (achSel >= achItems.length) achSel = Math.max(0, achItems.length - 1);
    achPane = 'list'; achShotOpen = false;
    achShown = -1; achTiles = [];
    wall.innerHTML = '';

    if (!achItems.length) {
      wall.append(domEl('div', 'ach-msg', achFilter === 'got' ? 'Nenhuma conquista desbloqueada ainda.' : achFilter === 'locked' ? 'Todas as conquistas já foram desbloqueadas!' : 'Nenhuma conquista disponível.'));
    } else {
      const fr = document.createDocumentFragment();
      achItems.forEach((a, i) => {
        const tier = GA.tierOf(a);
        const row = domEl('div', 'ach ga-row' + (a.earned ? ' is-earned' : ' locked'));
        row.dataset.i = String(i);

        const icoWrap = domEl('div', 'ga-row-ico');
        const im = domEl('img'); im.alt = ''; im.loading = 'lazy';
        im.src = AG.img(a);
        im.onerror = () => { im.onerror = null; im.src = AG.TROPHY(a.earned); };
        icoWrap.append(im);

        const mid = domEl('div', 'ga-row-mid');
        mid.append(domEl('div', 'ga-row-t', a.title || 'Conquista'));
        if (a.desc) mid.append(domEl('div', 'ga-row-d', a.desc));
        if (a.earned) {
          const dt = GA.formatDate(a.date);
          if (dt) mid.append(domEl('div', 'ga-row-date', `Conquistada em ${dt}`));
        }

        const right = domEl('div', 'ga-row-right');
        const rarStr = GA.formatRarity(a.rarity);
        if (rarStr) {
          const rbox = domEl('div', 'ga-row-rar' + (GA.isRare(a.rarity) ? ' is-rare' : ''));
          rbox.append(domEl('b', '', rarStr), domEl('small', '', 'de jogadores'));
          right.append(rbox);
        }
        const tr = domEl('span', 'ga-row-trophy');
        tr.innerHTML = GA.tierSvg(tier);
        right.append(tr);

        row.append(icoWrap, mid, right);
        achTiles.push(row);
        fr.append(row);
      });
      wall.append(fr);
    }

    const tHost = $('achTabs');
    if (tHost) {
      tHost.innerHTML = '';
      GA.TABS.forEach(([id, label]) => {
        const n = id === 'got' ? all.filter(a => a.earned).length : id === 'locked' ? all.filter(a => !a.earned).length : all.length;
        const b = domEl('button', 'ach-tab' + (id === achFilter ? ' on' : '')); b.type = 'button'; b.dataset.tab = id;
        b.append(domEl('span', '', label), domEl('em', '', String(n))); tHost.append(b);
      });
    }
    achSelect();
  }
  function achSelect() {
    const wall = $('achWall');
    if (wall) wall.classList.toggle('is-dimmed', achPane === 'detail');
    if (achShown >= 0 && achTiles[achShown]) achTiles[achShown].classList.remove('sel');
    const t = achTiles[achSel];
    if (t) { t.classList.add('sel'); try { t.scrollIntoView({ block: 'nearest' }); } catch {} }
    achShown = achSel;
    const ctr = $('achCounter');
    if (ctr) ctr.textContent = achItems.length ? `${achSel + 1} / ${achItems.length}` : '0 / 0';

    const c = $('achCard'), a = achItems[achSel];
    if (!c || !a || !GA) { if (c) c.hidden = true; achShotMatch = null; renderFooter(); return; }
    c.hidden = false;

    const tier = GA.tierOf(a);
    const rarStr = GA.formatRarity(a.rarity);
    const dt = a.earned ? GA.formatDate(a.date) : '';
    const worth = achWorth(ach);
    const caps = (sys && Array.isArray(sys.recentCaptures)) ? sys.recentCaptures : [];
    achShotMatch = a.earned ? GA.findAchievementCapture(a, achGameTitle(), caps) : null;

    c.innerHTML = '';
    const overline = domEl('div', 'ga-det-over' + (a.earned ? ' is-earned' : ''), a.earned ? 'Conquista desbloqueada' : 'Conquista pendente');
    const head = domEl('div', 'ga-det-head');
    const im = domEl('img', 'ga-det-ico' + (a.earned ? '' : ' locked')); im.alt = '';
    im.src = AG ? AG.img(a) : '';
    im.onerror = () => { im.onerror = null; im.src = AG ? AG.TROPHY(a.earned) : ''; };
    const htxt = domEl('div', 'ga-det-htxt');
    htxt.append(domEl('div', 'ga-det-title', a.title || 'Conquista'));
    const metaLine = [rarStr ? `${rarStr} de jogadores` : null, GA.tierLabel(tier), a.points ? worth[1](a) : null].filter(Boolean).join(' · ');
    if (metaLine) htxt.append(domEl('div', 'ga-det-meta' + (GA.isRare(a.rarity) ? ' is-rare' : ''), metaLine));
    if (dt) htxt.append(domEl('div', 'ga-det-date', `Conquistada em ${dt}`));
    head.append(im, htxt);

    c.append(overline, head);
    if (a.desc) c.append(domEl('div', 'ga-det-desc', a.desc));

    if (!a.earned) {
      const help = domEl('div', 'ga-det-section');
      help.append(domEl('div', 'ga-det-over', 'Ajuda'));
      const btn = domEl('button', 'ga-act-btn' + (achPane === 'detail' ? ' is-focus' : ''));
      btn.type = 'button'; btn.dataset.achAct = 'search';
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><span>Buscar guia no navegador</span>';
      help.append(btn);
      c.append(help);
    } else if (achShotMatch) {
      const shotSec = domEl('div', 'ga-det-section');
      shotSec.append(domEl('div', 'ga-det-over', 'CAPTURA DO MOMENTO'));
      const thumb = domEl('img', 'ga-shot-thumb');
      thumb.alt = a.title || '';
      thumb.src = achShotMatch.thumbUrl;
      thumb.dataset.achAct = 'shot';
      const btn = domEl('button', 'ga-act-btn' + (achPane === 'detail' ? ' is-focus' : ''));
      btn.type = 'button'; btn.dataset.achAct = 'shot';
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg><span>Ver print em tela cheia</span>';
      shotSec.append(thumb, btn);
      c.append(shotSec);
    }

    renderAchLightbox();
    renderFooter();
  }
  function achPress(btn, down) {
    if (!down) return;
    if (btn === 'home' || btn === 'start') return close('resume');
    if (achShotOpen) {
      if (btn === 'b' || btn === 'a') achToggleShot(false);
      return;
    }
    if (btn === 'b') {
      if (achPane === 'detail') { achPane = 'list'; achSelect(); cue('back'); return; }
      return leaveAch();
    }
    if (achState !== 'ok') { if (btn === 'a' && achState === 'err') achLoad(true); return; }
    const cur = achItems[achSel];
    const hasAction = !!(cur && (!cur.earned || achShotMatch));

    if (btn === 'up') {
      if (achPane === 'detail') achPane = 'list';
      if (achSel > 0) { achSel--; achSelect(); cue('tick', { dir: -1 }); }
    } else if (btn === 'down') {
      if (achPane === 'detail') achPane = 'list';
      if (achSel < achItems.length - 1) { achSel++; achSelect(); cue('tick', { dir: 1 }); }
    } else if (btn === 'right') {
      if (achPane === 'list' && hasAction) { achPane = 'detail'; achSelect(); cue('tick', { dir: 1 }); }
    } else if (btn === 'left') {
      if (achPane === 'detail') { achPane = 'list'; achSelect(); cue('tick', { dir: -1 }); }
    } else if (btn === 'a') {
      if (cur && !cur.earned) achOpenSearch(cur);
      else if (cur && cur.earned && achShotMatch) achToggleShot(true);
    } else if (btn === 'y') {
      const sorts = (GA && GA.SORTS) || (AG && AG.SORTS) || [];
      const i = sorts.findIndex(s => s[0] === achSort);
      achSort = sorts[(i + 1) % sorts.length][0];
      achWall(false);
      cue('tick', { dir: 1 });
    } else if (btn === 'lb' || btn === 'rb' || btn === 'lt' || btn === 'rt') {
      const tabs = (GA && GA.TABS) || (AG && AG.TABS) || [];
      const i = tabs.findIndex(t => t[0] === achFilter);
      const n = Math.max(0, Math.min(tabs.length - 1, i + ((btn === 'rb' || btn === 'rt') ? 1 : -1)));
      if (n !== i) { achFilter = tabs[n][0]; achWall(false); cue('tick', { dir: n > i ? 1 : -1 }); }
    }
  }

  let openedAt = 0;

  // ---------- Main Event Listeners (IPC + Gamepad + Keyboard + Mouse) ----------
  api.onOpen(d => {
    info = d || {};
    open = true;
    openedAt = performance.now();
    activeTab = 'home'; // Always open on Início tab as requested!
    subView = null;
    parentSelMemory = {};
    sel = 0;
    cancelHold();
    stopRepeat();
    achReset();
    nextAch = null;
    guideFriends = null;
    guideNotes = null;
    noteOpen = null;
    corner.load();

    if (window.Sound && Sound.configure && info.sound) Sound.configure(info.sound);
    document.body.classList.remove('pointer');
    let rm = false;
    try { rm = info.reduceMotion === true || (info.reduceMotion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch {}
    document.body.classList.toggle('reduce-motion', rm);

    updateClockAndStatus();
    clearInterval(clockT);
    clockT = setInterval(updateClockAndStatus, 10000);
    syncPerfTimer();

    render();
    requestAnimationFrame(() => document.body.classList.add('open'));
    cue('guideOpen');

    // Hydrate live Windows Audio, Bluetooth, Network, Recent Games & Captures
    refreshState({ force: true });
  });

  api.onPaused && api.onPaused(p => {
    if (info) info.paused = !!p;
    if (open && activeTab === 'home' && !subView) render();
  });

  api.onAch && api.onAch(d => {
    if (!info || !d || !d.ach) return;
    Object.assign(info, d);
    if (open && activeTab === 'home' && !subView) render();
  });

  // [FORK] the menu's upstream messages, in PT-BR (main/homemenu.js keeps the upstream English text)
  const PT_TOAST = {
    'State saved': 'Estado salvo', 'State loaded': 'Estado carregado', 'Screenshot saved': 'Captura salva',
    "Couldn't take the screenshot": 'Não foi possível capturar a tela', "Couldn't save the state": 'Não foi possível salvar o estado',
    "Couldn't load the state": 'Não foi possível carregar o estado', "Couldn't unpause the game": 'Não foi possível despausar o jogo',
    'The achievements did not load.': 'Não foi possível carregar as conquistas.'
  };
  const ptToast = msg => { const s = String(msg || ''); const m = /^(.*?)( · slot .*)?$/.exec(s); return (PT_TOAST[m[1]] || m[1]) + (m[2] || ''); };
  api.onToast(msg => showToast(ptToast(msg)));
  if (guideApi && guideApi.onVideoState) {
    guideApi.onVideoState(st => {
      if (st && typeof st === 'object') {
        sys.videoRec = { ...sys.videoRec, ...st };
        if (open && subView !== 'controller') render();
      }
    });
  }

  function dispatchGuideButton(btn, down) {
    if (pads?.intercept(btn, down)) { stopRepeat(); return; }
    if (!open) return;
    const raw = (btn === 'ok' || btn === 'cancel')
      ? btn
      : swapAB() ? (btn === 'a' ? 'b' : btn === 'b' ? 'a' : btn) : btn;
    const norm = raw === 'ok' ? 'a' : raw === 'cancel' ? 'b' : raw;

    if (subView === 'ach') {
      achPress(norm, down);
      return;
    }
    if (subView === 'windows' && guideWindows) {
      if (!down) {
        if (norm === 'left' || norm === 'right') stopRepeat(norm);
        return;
      }
      if (norm === 'left') return startRepeat('left', () => { if (guideWindows.move(-1)) cue('tick', { dir: -1 }); });
      if (norm === 'right') return startRepeat('right', () => { if (guideWindows.move(1)) cue('tick', { dir: 1 }); });
      guideWindows.onPress(norm, { leaveSubView });
      return;
    }

    if (!down) {
      if (norm === 'a') activateCurrent(false);
      if (norm === 'up' || norm === 'down' || norm === 'left' || norm === 'right') stopRepeat(norm);
      return;
    }

    if (norm === 'home') return close('resume');
    if (norm === 'lb' || norm === 'lt') return switchTab(-1);
    if (norm === 'rb' || norm === 'rt') return switchTab(1);
    if (norm === 'b') {
      if (subView) return leaveSubView();
      return close('resume');
    }
    if (norm === 'up') return startRepeat('up', () => moveSel(-1));
    if (norm === 'down') return startRepeat('down', () => moveSel(1));
    if (norm === 'left') {
      if (rows[sel] && rows[sel].onStep) return startRepeat('left', () => stepHorizontal(-1));
      if (rows[sel] && rows[sel]._grid) return startRepeat('left', () => moveGridHorizontal(-1));
      return;
    }
    if (norm === 'right') {
      if (rows[sel] && rows[sel].onStep) return startRepeat('right', () => stepHorizontal(1));
      if (rows[sel] && rows[sel]._grid) return startRepeat('right', () => moveGridHorizontal(1));
      if (rows[sel] && rows[sel].chevron && rows[sel].onChoose) return rows[sel].onChoose();
      return;
    }
    if (norm === 'a') return activateCurrent(true);
    if (norm === 'y') return triggerFpsOverlay(); // Quick shortcut: Y toggles FPS from anywhere in Guide!
  }

  api.onButton(({ btn, down }) => dispatchGuideButton(btn, down));

  // Direct keyboard navigation when the Guide overlay window holds foreground focus over a running game
  const GUIDE_KEY_MAP = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Enter: 'ok',
    ' ': 'ok',
    Escape: 'cancel',
    Backspace: 'cancel',
    Home: 'home',
    F1: 'home',
    g: 'home',
    G: 'home',
    h: 'home',
    H: 'home',
    p: 'home',
    P: 'home',
    PageUp: 'lb',
    PageDown: 'rb',
    q: 'lb',
    Q: 'lb',
    e: 'rb',
    E: 'rb',
    z: 'lb',
    Z: 'lb',
    c: 'rb',
    C: 'rb',
    Tab: 'rb',
    x: 'x',
    X: 'x',
    Delete: 'x',
    r: 'y',
    R: 'y',
    y: 'y',
    Y: 'y'
  };

  addEventListener('keydown', e => {
    if (!open) return;
    if (e.target && e.target.matches && e.target.matches('input, textarea') && e.key !== 'Escape') return;
    if (e.ctrlKey && (e.key === 'g' || e.key === 'G')) {
      e.preventDefault();
      if (!e.repeat && performance.now() - openedAt > 450) dispatchGuideButton('home', true);
      return;
    }
    const b = GUIDE_KEY_MAP[e.key];
    if (!b) return;
    e.preventDefault();
    if (b === 'home' && performance.now() - openedAt < 450) return;
    if (e.repeat && !/^Arrow/.test(e.key)) return;
    dispatchGuideButton(b, true);
  });

  addEventListener('keyup', e => {
    if (!open) return;
    const b = GUIDE_KEY_MAP[e.key];
    if (!b) return;
    e.preventDefault();
    dispatchGuideButton(b, false);
  });

  // ---------- Mouse & Touch Support ----------
  let ptrPos = null;
  let draggingVol = false;

  addEventListener('pointermove', e => {
    if (!open) return;
    if (!ptrPos) { ptrPos = [e.clientX, e.clientY]; return; }
    if (Math.hypot(e.clientX - ptrPos[0], e.clientY - ptrPos[1]) > 4) {
      document.body.classList.add('pointer');
    }
    if (draggingVol) {
      const track = document.querySelector('.vol-track');
      if (track) {
        const r = track.getBoundingClientRect();
        const pct = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))) * 100);
        sys.audio.volume = pct;
        if (pct > 0) sys.audio.muted = false;
        updateVolumeDomOnly();
        clearTimeout(volDebounceT);
        volDebounceT = setTimeout(() => { if (guideApi) guideApi.setVolume(pct).catch(() => {}); }, 35);
      }
    }
  });

  addEventListener('pointerup', () => {
    draggingVol = false;
    if (holdT) cancelHold();
  });

  $('dim').addEventListener('click', () => {
    if (open) close('resume');
  });

  $('btnLb').addEventListener('click', () => { if (open) switchTab(-1); });
  $('btnRb').addEventListener('click', () => { if (open) switchTab(1); });

  $('guideTabs').addEventListener('click', e => {
    const b = e.target.closest('.gtab');
    if (b && b.dataset.tab) switchTab(b.dataset.tab);
  });

  $('bladeBody').addEventListener('pointerdown', e => {
    if (!open) return;
    const volTrack = e.target.closest('[data-vol-track]');
    if (volTrack) {
      const itemEl = volTrack.closest('[data-idx]');
      if (itemEl) { sel = Number(itemEl.dataset.idx); syncSelectionDom(false); }
      draggingVol = true;
      const r = volTrack.getBoundingClientRect();
      const pct = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))) * 100);
      sys.audio.volume = pct;
      if (pct > 0) sys.audio.muted = false;
      updateVolumeDomOnly();
      if (guideApi) guideApi.setVolume(pct).catch(() => {});
      return;
    }

    const rowEl = e.target.closest('[data-idx]');
    if (rowEl) {
      const idx = Number(rowEl.dataset.idx);
      sel = idx;
      syncSelectionDom(false);
      const cur = rows[idx];
      if (cur && cur.hold) {
        activateCurrent(true);
      }
    }
  });

  $('bladeBody').addEventListener('click', e => {
    if (!open || draggingVol) return;
    if (e.target.closest('[data-vol-track]')) return;

    const achAct = e.target.closest('[data-ach-act]');
    if (achAct && subView === 'ach') {
      const act = achAct.dataset.achAct;
      const cur = achItems[achSel];
      if (act === 'search' && cur) achOpenSearch(cur);
      else if (act === 'shot' && achShotMatch) achToggleShot(true);
      else if (act === 'close-shot') achToggleShot(false);
      return;
    }
    if (e.target.id === 'achLightbox' && subView === 'ach') {
      achToggleShot(false);
      return;
    }
    const achTile = e.target.closest('.ach');
    if (achTile && subView === 'ach') {
      achPane = 'list';
      achSel = Number(achTile.dataset.i) || 0;
      achSelect();
      return;
    }
    const achTabBtn = e.target.closest('.ach-tab');
    if (achTabBtn && subView === 'ach') {
      achFilter = achTabBtn.dataset.tab;
      achWall(false);
      return;
    }

    const rowEl = e.target.closest('[data-idx]');
    if (!rowEl) return;
    const idx = Number(rowEl.dataset.idx);
    sel = idx;
    syncSelectionDom(false);
    const cur = rows[idx];
    if (!cur || cur.hold) return;
    if (cur.onChoose) cur.onChoose();
  });

  $('foot').addEventListener('click', e => {
    const p = e.target.closest('[data-b]');
    if (!p || !open) return;
    const b = p.dataset.b;
    if (subView === 'ach') { achPress(b, true); return; }
    if (b === 'home') close('resume');
    else if (b === 'b') { if (subView) leaveSubView(); else close('resume'); }
    else if (b === 'a') activateCurrent(true);
  });
})();
