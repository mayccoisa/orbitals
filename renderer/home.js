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
    ach: P('M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3.5 4.5M16 6h3a3 3 0 0 1-3.5 4.5M12 13v4M8.5 20.5h7M10 17h4v3.5h-4z'),
    back: P('M15 5l-7 7 7 7'),
    folder: P('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'),
    check: P('M5 12.5l4.5 4.5L19 7.5'),
    music: P('M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'),
    mediaPrev: P('M6 5h2v14H6zM18 6l-8.5 6L18 18z', true),
    mediaNext: P('M16 5h2v14h-2zM6 6l8.5 6L6 18z', true),
    mixer: P('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'),
    download: P('M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2')
  };

  const TABS = [
    { id: 'home', title: 'Início', icon: 'tabHome' },
    { id: 'settings', title: 'Configurações', icon: 'tabSettings' },
    { id: 'pads', title: 'Controles e Dispositivos', icon: 'tabPads' },
    { id: 'captures', title: 'Capturas', icon: 'tabCaptures' },
    { id: 'perf', title: 'Desempenho', icon: 'tabPerf' }
  ];
  const APPEARANCE_TAB = { id: 'appearance', title: 'Visual e Tema', icon: 'layout' };
  const visibleTabs = () => (info && info.inGame ? TABS : [...TABS, APPEARANCE_TAB]);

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
    sessions: [],
    loadingMedia: false,
    bluetooth: { available: true, enabled: false, adapterName: 'Bluetooth', devices: [] },
    network: { connected: true, type: 'Rede', name: 'Conectado', wifiAvailable: false, wifiEnabled: false, airplaneMode: false },
    perf: { cpuPct: 0, ramUsedGb: 0, ramTotalGb: 0, ramPct: 0, gpuPct: null, gpuTemp: null, gpuName: '', batteryPct: null, charging: false, drives: [] },
    config: { fpsHotkey: 'ctrl+o', fpsOverlayPosition: 'top-left', guideHotkey: 'Alt+G', autoPauseOnGuide: true, gamepadCursor: false, compactMode: true },
    fpsEnabled: false,
    fpsOverlay: { enabled: false, level: 0, levelLabel: 'Desligado', shortLabel: 'OFF', position: 'top-left', positionLabel: 'Superior esquerdo' },
    discord: { enabled: true, hasClientId: false, connected: false, user: null, activity: null, lastError: '' },
    videoRec: { available: false, recording: false, elapsedSec: 0 },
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
      timeEl.textContent = `Jogando há ${fmtElapsed(Date.now() - info.startedAt)}`;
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
        if (data.autoCapture && typeof data.autoCapture === 'object') {
          sys.autoCapture = { ...sys.autoCapture, ...data.autoCapture };
        }
        if (Array.isArray(data.recentGames)) sys.recentGames = data.recentGames;
        if (Array.isArray(data.recentCaptures)) sys.recentCaptures = data.recentCaptures;
        if (Array.isArray(data.pads)) sys.pads = data.pads;
        if (data.activeLayout) sys.activeLayout = data.activeLayout;
        if (data.activeTheme) sys.activeTheme = data.activeTheme; // [FORK] sem isto o atalho do tema sempre dizia "Atual: Padrão"
        if (typeof data.isFullscreen === 'boolean') sys.isFullscreen = data.isFullscreen;
        if (data.updateInfo) sys.updateInfo = data.updateInfo;
      }
      updateClockAndStatus();
      if (open && subView !== 'ach') render();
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
    cue('tick', { dir: 1 });
  }

  function openSubView(name) {
    cancelHold();
    parentSelMemory[activeTab] = sel;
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

  function leaveSubView() {
    cancelHold();
    if (subView === 'ach') {
      leaveAch();
      return;
    }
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
      const res = await guideApi.toggleFps();
      applyFpsOverlayState(res);
      cue('open');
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

  const GUIDE_HOTKEY_PRESETS = ['Alt+G', 'Ctrl+Shift+G', 'Ctrl+Alt+G', 'F9', 'off'];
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
  function render() {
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
        const ovLbl = (sys.fpsOverlay && sys.fpsOverlay.levelLabel) || (on ? 'Ativo' : 'OFF');
        htmlParts.push(`
          <div class="g-item fps-btn ${on ? 'fps-on' : 'fps-off'}${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem" aria-pressed="${on ? 'true' : 'false'}" title="Alternar overlay nativo de desempenho">
            <svg class="fps-logo" viewBox="0 0 24 24" aria-hidden="true">${ICON.fps}</svg>
            <span class="fps-dot" aria-hidden="true"></span>
            <span class="fps-state">${on ? esc(ovLbl) : 'OFF'}</span>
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
          ${cfg.thumb ? `<img class="rec-thumb" src="${esc(cfg.thumb)}" alt="">` : (cfg.icon ? `<svg class="g-ico" viewBox="0 0 24 24">${ICON[cfg.icon] || ''}</svg>` : '')}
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

    const addMediaControls = (showWhenIdle = false) => {
      const m = sys.media || {};
      if (!m.active && !showWhenIdle) return;
      if (m.active) {
        htmlParts.push(`
          <div class="media-card">
            ${m.thumbnail
              ? `<img class="media-thumb" src="${esc(m.thumbnail)}" alt="">`
              : `<div class="media-thumb media-thumb-empty"><svg viewBox="0 0 24 24">${ICON.music}</svg></div>`}
            <div class="media-meta">
              <div class="media-app">${esc(m.appName || 'Mídia')} · ${m.playing ? 'Tocando' : 'Pausado'}</div>
              <div class="media-title">${esc(m.title || 'Reprodução ativa')}</div>
              ${m.artist ? `<div class="media-artist">${esc(m.artist)}</div>` : ''}
            </div>
          </div>
        `);
      }
      addTileGrid([
        {
          id: 'media-prev',
          icon: 'mediaPrev',
          label: 'Anterior',
          onChoose: () => sendMediaAction('prev')
        },
        {
          id: 'media-playpause',
          icon: m.playing ? 'pause' : 'resume',
          label: m.playing ? 'Pausar' : 'Tocar',
          active: !!m.playing,
          onChoose: () => sendMediaAction('playPause')
        },
        {
          id: 'media-next',
          icon: 'mediaNext',
          label: 'Próxima',
          onChoose: () => sendMediaAction('next')
        }
      ], 3);
      if (subView !== 'mixer') {
        addRow({
          id: 'media-open-mixer',
          icon: 'mixer',
          label: 'Mixer de volume por app',
          sub: 'Ajustar volume da música separado do jogo',
          chevron: true,
          style: 'boxed',
          onChoose: () => openSubView('mixer')
        });
      }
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
          <div class="g-item g-tile${stateCls}${isSel ? ' sel' : ''}" data-idx="${idx}" role="menuitem"${typeof t.active === 'boolean' ? ` aria-pressed="${t.active ? 'true' : 'false'}"` : ''}${t.title ? ` title="${esc(t.title)}"` : ''}>
            <svg class="g-tile-ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[t.icon] || ''}</svg>
            ${t.stateText ? `<div class="g-tile-state">${esc(t.stateText)}</div>` : ''}
            <div class="g-tile-lbl">${esc(t.label)}</div>
          </div>`;
      }).join('');
      htmlParts.push(`<div class="g-tile-grid cols-${cols}">${cards}</div>`);
    };

    const fpsHk = ((sys.config && sys.config.fpsHotkey) || 'ctrl+o').toUpperCase();
    const btDevs = (sys.bluetooth && sys.bluetooth.devices) || [];
    const btConnCount = btDevs.filter(d => d.connected).length;

    // ==================== SUB-VIEWS ====================
    if (subView === 'bluetooth') {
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

    } else if (subView === 'mixer') {
      $('bladeTitle').textContent = 'Mídia e Mixer';
      $('bladeSub').textContent = sys.media && sys.media.active ? (sys.media.appName || 'Mídia ativa') : 'Volume por aplicativo';

      addRow({ id: 'mixer-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: () => leaveSubView() });
      addLabel('Controle de mídia');
      addMediaControls(true);

      addSep();
      addLabel('Volume por aplicativo');
      const sessions = sys.sessions || [];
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
      if (!info.inGame) addRow({ id: 'profile-jump', icon: 'tabCaptures', label: 'Ver perfil', sub: 'Conquistas, capturas, atividade e Cofre de saves', chevron: true, style: 'boxed', onChoose: () => close('profile') }); // [FORK]

      if (info.inGame) {
        htmlParts.push(`
          <div class="now-card">
            ${info.cover ? `<div class="now-cover"><img src="${esc(info.cover)}" alt=""></div>` : ''}
            <div class="now-meta">
              <div class="now-sys">${esc(info.system || 'Jogo')}</div>
              <div class="now-title">${esc(info.title || 'Em execução')}</div>
              <div class="now-foot">
                <span class="pause-pill${info.paused ? '' : ' running'}">${info.paused ? '⏸ Jogo pausado' : '▶ Em execução'}</span>
                <span class="now-time" id="livePlayTime">${info.startedAt ? 'Jogando há ' + fmtElapsed(Date.now() - info.startedAt) : ''}</span>
              </div>
            </div>
          </div>
        `);

        addRow({
          id: 'resume', icon: 'resume', label: 'Continuar jogo', style: 'hero-pill',
          onChoose: () => close('resume')
        });

        addRow({
          id: 'vol-home', kind: 'volume',
          onChoose: async () => {
            if (!guideApi) return;
            const r = await guideApi.setMute(!sys.audio.muted, false);
            if (r && r.audio) sys.audio = r.audio;
            updateVolumeDomOnly();
          },
          onStep: d => stepVolume(d * 4)
        });

        addMediaControls(false);

        addTileGrid([
          {
            id: 'fps-home',
            icon: 'fps',
            label: 'FPS',
            stateText: sys.fpsEnabled ? 'ON' : 'OFF',
            active: !!sys.fpsEnabled,
            title: `Alternar contador de FPS (${fpsHk})`,
            onChoose: () => triggerFpsOverlay()
          },
          {
            id: 'kbd-home',
            icon: 'kbd',
            label: 'Teclado',
            stateText: 'Abrir',
            onChoose: () => { if (guideApi && guideApi.showTouchKeyboard) guideApi.showTouchKeyboard(); }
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
        ], 3);

        const acts = info.actions || [];
        if (acts.includes('save')) {
          addRow({ id: 'save', icon: 'save', label: 'Salvar estado (Save State)', sub: info.slot ? `Slot ${info.slot}` : '', style: 'boxed', onChoose: () => close('save') });
        }
        if (acts.includes('load')) {
          addRow({ id: 'load', icon: 'load', label: 'Carregar estado (Load State)', sub: info.slot ? `Slot ${info.slot}` : '', style: 'boxed', onChoose: () => close('load') });
        }
        if (info.ach) {
          addRow({ id: 'ach', icon: 'ach', label: achLabel(), sub: achSrc(), chevron: true, style: 'boxed', onChoose: () => openSubView('ach') });
        }

        addSep();
        addRow({
          id: 'quit', icon: 'quit', label: 'Fechar jogo e voltar ao Hub',
          sub: `Segure ${glyph('ok')} para encerrar`,
          hold: true, style: 'boxed',
          onChoose: () => close('quit')
        });

      } else {
        // On Orbitals Game (any of the 3 layouts)
        addRow({
          id: 'vol-home-shelf', kind: 'volume',
          onChoose: async () => {
            if (!guideApi) return;
            const r = await guideApi.setMute(!sys.audio.muted, false);
            if (r && r.audio) sys.audio = r.audio;
            updateVolumeDomOnly();
          },
          onStep: d => stepVolume(d * 4)
        });

        addMediaControls(false);

        addTileGrid([
          {
            id: 'fps-shelf',
            icon: 'fps',
            label: 'FPS',
            stateText: sys.fpsEnabled ? 'ON' : 'OFF',
            active: !!sys.fpsEnabled,
            title: `Alternar contador de FPS (${fpsHk})`,
            onChoose: () => triggerFpsOverlay()
          },
          {
            id: 'kbd-shelf',
            icon: 'kbd',
            label: 'Teclado',
            stateText: 'Abrir',
            onChoose: () => { if (guideApi && guideApi.showTouchKeyboard) guideApi.showTouchKeyboard(); }
          },
          {
            id: 'desktop-jump',
            icon: 'desktop',
            label: 'Área de Trabalho',
            stateText: 'Minimizar',
            onChoose: () => close('desktop')
          }
        ], 3);

        addRow({
          id: 'bt-quick-home',
          icon: sys.bluetooth.enabled ? 'bt' : 'btOff',
          label: 'Bluetooth e Dispositivos',
          sub: sys.bluetooth.enabled
            ? (btConnCount ? `Ativado · ${btConnCount} conectado(s)` : 'Ativado · Gerenciar fones e controles')
            : 'Desativado · Toque para ligar ou conectar',
          chevron: true,
          style: 'boxed',
          onChoose: () => { activeTab = 'settings'; openSubView('bluetooth'); }
        });

        const dc = sys.discord || {};
        const dcSub = !dc.enabled
          ? 'Rich Presence desativado · Toque para ativar'
          : !dc.hasClientId
            ? 'Configure o Application ID em Música › Configurações'
            : dc.connected
              ? `${dc.user && (dc.user.globalName || dc.user.username) ? `@${dc.user.globalName || dc.user.username} · ` : ''}${(dc.activity && dc.activity.details) || 'Conectado'}`
              : (dc.lastError || 'Discord fechado · Toque para reconectar');
        addRow({
          id: 'discord-quick-home',
          icon: 'user',
          label: 'Discord Rich Presence',
          sub: dcSub,
          badge: dc.connected ? 'Conectado' : (dc.enabled ? 'Aguardando' : 'OFF'),
          badgeConn: !!dc.connected,
          style: 'boxed',
          onChoose: async () => {
            if (!guideApi) return;
            if (!dc.hasClientId) {
              showToast('Informe o Discord Application ID em Música › Configurações');
              return;
            }
            if (dc.enabled && !dc.connected && guideApi.discordReconnect) {
              const r = await guideApi.discordReconnect();
              if (r) sys.discord = { ...sys.discord, ...r };
              showToast(sys.discord.connected ? 'Discord conectado!' : 'Tentando conectar ao Discord aberto no PC…');
              render();
              return;
            }
            if (guideApi.discordToggle) {
              const r = await guideApi.discordToggle();
              if (r) sys.discord = { ...sys.discord, ...r };
              showToast(sys.discord.enabled ? 'Discord Rich Presence ativado' : 'Discord Rich Presence desativado');
              render();
            }
          }
        });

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

        addSep();
        addRow({
          id: 'power-home', icon: 'power', label: 'Ligar / Desligar', sub: 'Suspender, reiniciar ou fechar', chevron: true,
          onChoose: () => openSubView('power')
        });
      }

    } else if (activeTab === 'settings') {
      // ==================== XBOX QUICK SETTINGS BLADE ====================
      $('bladeTitle').textContent = 'Configurações';
      $('bladeSub').textContent = sys.audio.outputName ? sys.audio.outputName.split('(')[0].trim() : '';

      // 1. Microphone Pill Button (exact match to Xbox screenshot!)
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

      // 2. Master Volume Slider Row (← / → adjusts volume, A mutes)
      addRow({
        id: 'vol-main', kind: 'volume',
        onChoose: async () => {
          if (!guideApi) return;
          const r = await guideApi.setMute(!sys.audio.muted, false);
          if (r && r.audio) sys.audio = r.audio;
          updateVolumeDomOnly();
        },
        onStep: d => stepVolume(d * 4)
      });

      // 3. Action Pill Buttons (FPS + Touch Keyboard + Exit/Fullscreen)
      addRow({
        id: 'fps-btn', icon: 'fps', label: `Mostrar FPS (${fpsHk})`, style: 'center-btn',
        onChoose: () => triggerFpsOverlay()
      });

      addRow({
        id: 'osk-btn', icon: 'kbd', label: 'Mostrar teclado', style: 'center-btn',
        onChoose: async () => {
          if (!guideApi) return;
          await guideApi.showKeyboard();
          close('resume');
        }
      });

      if (info.inGame) {
        addRow({
          id: 'exit-game-btn', label: 'Sair do jogo para o Orbitals Game', style: 'center-btn', hold: true,
          onChoose: () => close('quit')
        });
      } else {
        addRow({
          id: 'fs-toggle-btn',
          label: sys.isFullscreen ? 'Alternar para Modo Janela' : 'Entrar em Tela Cheia',
          style: 'center-btn',
          onChoose: () => close('fullscreen-toggle')
        });
      }

      // 4. Toggles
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

      const guideHk = (sys.config && sys.config.guideHotkey) || 'Alt+G';
      addRow({
        id: 'guide-hotkey-settings',
        icon: 'kbd',
        label: 'Atalho do Guia no Windows',
        sub: guideHk === 'off' ? 'Desativado · Toque para ativar' : 'Abre o Guia em qualquer tela · Toque para alternar',
        badge: guideHk === 'off' ? 'Off' : guideHk,
        onChoose: cycleGuideHotkey
      });

      addSep();

      // 5. Drill-down System Rows (Audio Out, Network, Bluetooth, Airplane, Gamepad Cursor, Power)
      addRow({
        id: 'audio-out-row',
        icon: 'vol',
        label: 'Saída de áudio',
        sub: sys.audio.outputName || 'Padrão do sistema',
        chevron: true,
        onChoose: () => openSubView('audioOut')
      });

      addRow({
        id: 'mixer-row',
        icon: 'mixer',
        label: 'Mídia e Mixer por app',
        sub: sys.media && sys.media.active
          ? `${sys.media.appName || 'Mídia'} · ${sys.media.title || (sys.media.playing ? 'Tocando' : 'Pausado')}`
          : 'Spotify, YouTube Music e volume por aplicativo',
        chevron: true,
        onChoose: () => openSubView('mixer')
      });

      addRow({
        id: 'net-row',
        icon: 'wifi',
        label: 'Rede',
        sub: sys.network.connected ? `Conectado · ${sys.network.name || sys.network.type}` : 'Desconectado',
        chevron: true,
        onChoose: () => openSubView('network')
      });

      addRow({
        id: 'bt-row',
        icon: sys.bluetooth.enabled ? 'bt' : 'btOff',
        label: 'Bluetooth',
        sub: sys.bluetooth.enabled
          ? (btConnCount > 0 ? `Ativado · ${btConnCount} conectado(s)` : 'Ativado')
          : 'Desativado',
        chevron: true,
        onChoose: () => openSubView('bluetooth')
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

      if (!info.inGame) {
        addRow({
          id: 'music-hub-row',
          icon: 'music',
          label: 'Música (YouTube Music e Spotify)',
          sub: 'Player em segundo plano, playlists e Spotify Connect',
          chevron: true,
          onChoose: () => close('music-hub')
        });
        addRow({
          id: 'steam-downloads-row',
          icon: 'download',
          label: 'Downloads da Steam',
          sub: 'Fila de downloads, atualizações e jogos não instalados',
          chevron: true,
          onChoose: () => close('steam-downloads')
        });
        const up = sys.updateInfo || null;
        const hasUp = !!(up && up.hasUpdate);
        addRow({
          id: 'check-updates-row',
          icon: 'save',
          label: hasUp ? `Atualizar Orbitals Game (v${up.latestVersion})` : 'Verificar atualizações',
          sub: hasUp ? `Nova versão disponível · Atual: v${up.currentVersion || '1.0.0'}` : `Versão atual: v${(up && up.currentVersion) || '1.0.0'}`,
          badge: hasUp ? 'Novo' : '',
          badgeConn: hasUp,
          chevron: true,
          onChoose: () => close('check-updates')
        });
      }

      addSep();
      addRow({
        id: 'power-row',
        icon: 'power',
        label: 'Ligar / Desligar',
        sub: 'Suspender, reiniciar ou desligar',
        chevron: true,
        onChoose: () => openSubView('power')
      });

    } else if (activeTab === 'pads') {
      // ==================== CONTROLLERS & DEVICES TAB ====================
      $('bladeTitle').textContent = 'Controles';
      $('bladeSub').textContent = `${sys.pads.length} ativo(s)`;

      addLabel('Controles conectados agora');
      if (!sys.pads.length) {
        htmlParts.push('<div class="empty-hint">Nenhum controle ativo detectado via USB/XInput no momento.</div>');
      } else {
        for (const p of sys.pads) {
          addRow({
            id: 'pad:' + p.slot,
            icon: 'tabPads',
            label: p.name,
            sub: `Jogador ${p.player} · Pressione para testar vibração`,
            badge: `P${p.player}`,
            badgeConn: true,
            style: 'boxed',
            onChoose: async () => {
              if (!guideApi) return;
              await guideApi.rumble(p.slot);
              showToast(`Vibrando ${p.name}`);
            }
          });
        }
      }

      addRow({
        id: 'rumble-all',
        icon: 'tabPads',
        label: 'Testar vibração do controle',
        style: 'center-btn',
        onChoose: async () => {
          if (guideApi) await guideApi.rumble(-1);
          showToast('Teste de vibração enviado');
        }
      });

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
      // ==================== CAPTURES TAB (Compact Armoury Crate grid) ====================
      $('bladeTitle').textContent = 'Capturas';
      $('bladeSub').textContent = sys.videoRec && sys.videoRec.recording ? 'Gravando vídeo…' : 'Prints e Gravação';

      const rec = sys.videoRec || {};
      const ac = sys.autoCapture || {};
      addTileGrid([
        {
          id: 'cap-now',
          icon: 'shot',
          label: 'Print',
          stateText: 'Tela cheia',
          title: 'Tirar print em resolução nativa (4K DPI-aware)',
          onChoose: async () => {
            if (!guideApi) { close('shot'); return; }
            try {
              const r = await guideApi.captureNow();
              if (r && Array.isArray(r.recentCaptures)) sys.recentCaptures = r.recentCaptures;
              showToast(r && r.ok ? 'Captura salva e organizada!' : 'Não foi possível capturar a tela');
              cue('open');
              render();
            } catch {
              showToast('Erro ao capturar a tela');
            }
          }
        },
        {
          id: 'cap-rec',
          icon: rec.recording ? 'pause' : 'tabCaptures',
          label: rec.recording ? 'Parar vídeo' : 'Gravar vídeo',
          stateText: rec.recording ? 'REC' : (rec.available ? 'MP4 60fps' : 'Instalar FFmpeg'),
          active: !!rec.recording,
          title: 'Gravar vídeo nativo com FFmpeg (NVENC)',
          onChoose: async () => {
            if (!guideApi || !guideApi.toggleRecord) return;
            try {
              const r = await guideApi.toggleRecord();
              if (r && r.state) sys.videoRec = { ...sys.videoRec, ...r.state };
              if (r && r.missingFfmpeg) {
                showToast('FFmpeg não encontrado · abrindo página de download');
                if (guideApi.openFfmpegDownload) guideApi.openFfmpegDownload().catch(() => {});
              } else {
                showToast(sys.videoRec.recording ? 'Gravação iniciada (MP4)' : 'Gravação salva na pasta de capturas!');
              }
              cue('open');
              render();
            } catch {
              showToast('Erro ao acionar gravação de vídeo');
            }
          }
        },
        {
          id: 'cap-auto',
          icon: 'clock',
          label: 'Auto-print',
          stateText: ac.enabled ? `ON · ${ac.intervalMinutes || 30}m` : 'OFF',
          active: !!ac.enabled,
          title: 'Alternar captura automática periódica durante o jogo',
          onChoose: async () => {
            if (!guideApi || !guideApi.toggleAutoCapture) return;
            const r = await guideApi.toggleAutoCapture();
            if (r) sys.autoCapture = { enabled: !!r.enabled, intervalMinutes: r.intervalMinutes || 30 };
            showToast(sys.autoCapture.enabled ? `Auto-print ativado (a cada ${sys.autoCapture.intervalMinutes} min)` : 'Auto-print desativado');
            cue('tick', { dir: 1 });
            render();
          }
        }
      ], 3);

      const secondTiles = [
        {
          id: 'cap-org',
          icon: 'folder',
          label: 'Organizar',
          stateText: 'Pendentes',
          onChoose: async () => {
            if (!guideApi) return;
            const r = await guideApi.organizeCaptures();
            if (r && Array.isArray(r.recentCaptures)) sys.recentCaptures = r.recentCaptures;
            const moved = (r && typeof r.moved === 'number') ? r.moved : 0;
            showToast(moved > 0 ? `${moved} captura(s) organizada(s)!` : 'Tudo já está organizado!');
            render();
          }
        }
      ];
      if (!info.inGame) {
        secondTiles.push(
          { id: 'cap-view', icon: 'user', label: 'Ver capturas', stateText: 'No Perfil', onChoose: () => close('profile-captures') },
          { id: 'cap-open-full', icon: 'tabCaptures', label: 'Galeria', stateText: 'Completa', onChoose: () => close('captures') }
        );
      }
      addTileGrid(secondTiles, secondTiles.length);

      if (sys.recentCaptures && sys.recentCaptures.length) {
        addLabel('Últimas capturas salvas');
        htmlParts.push('<div class="cap-grid">' + sys.recentCaptures.slice(0, 6).map(c => `
          <div class="cap-card">
            <img src="${esc(c.thumbUrl)}" alt="" loading="lazy">
            <span>${esc(c.gameName)}</span>
          </div>
        `).join('') + '</div>');
      }

    } else if (activeTab === 'perf') {
      // ==================== PERFORMANCE & FPS TAB (Compact Armoury Crate grid) ====================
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
          stateText: sys.fpsEnabled ? (ov.shortLabel || 'ON') : 'OFF',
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
      ], 3);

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

    } else if (activeTab === 'appearance') {
      // ==================== APPEARANCE & LAYOUT TAB (!info.inGame) ====================
      $('bladeTitle').textContent = 'Visual e Tema';
      $('bladeSub').textContent = sys.activeTheme === 'console' ? 'Modo Console' : 'Modo Padrão';

      addRow({
        id: 'theme-jump',
        icon: 'layout',
        label: 'Trocar tema',
        sub: sys.activeTheme === 'console' ? 'Atual: Console' : 'Atual: Padrão',
        chevron: true,
        style: 'boxed',
        onChoose: () => close('theme-toggle')
      });

      addRow({
        id: 'layouts-jump',
        icon: 'layout',
        label: 'Trocar Layout Visual',
        sub: sys.activeLayout === 'platform-hub' ? 'Atual: Hub no Topo' : sys.activeLayout === 'recomp-hub' ? 'Atual: Barra Lateral Recomp' : 'Atual: Prateleira 3D',
        chevron: true,
        style: 'boxed',
        onChoose: () => close('layouts')
      });

      addRow({
        id: 'fs-appearance-btn',
        icon: 'desktop',
        label: sys.isFullscreen ? 'Alternar para Modo Janela' : 'Entrar em Tela Cheia',
        sub: sys.isFullscreen ? 'Exibindo em tela cheia' : 'Exibindo em janela',
        style: 'boxed',
        onChoose: () => close('fullscreen-toggle')
      });

      addSep();
      const guideHk = (sys.config && sys.config.guideHotkey) || 'Alt+G';
      addRow({
        id: 'guide-hotkey-appearance',
        icon: 'kbd',
        label: 'Atalho do Guia no Windows',
        sub: guideHk === 'off' ? 'Desativado · Toque para escolher atalho' : 'Funciona no Windows e em jogos · Toque para trocar',
        badge: guideHk === 'off' ? 'Off' : guideHk,
        style: 'boxed',
        onChoose: cycleGuideHotkey
      });
    }

    if (sel >= rows.length) sel = Math.max(0, rows.length - 1);
    body.innerHTML = htmlParts.join('');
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
      const AG = window.AchGroup;
      const sort = (AG && (AG.SORTS.find(s => s[0] === achSort) || AG.SORTS[0])[1]) || '';
      const ok = achState === 'ok' && !!ach;
      $('foot').innerHTML =
        (achState === 'err' ? `<span data-b="a"><b>${glyph('ok')}</b>Tentar de novo</span>` : '') +
        `<span data-b="b"><b>${glyph('back')}</b>Voltar</span>` +
        (ok ? `<span data-b="y"><b>${glyphX('y')}</b>Ordem: ${sort}</span>` : '') +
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
    cue(!action || action === 'resume' || action === 'quit' ? 'back' : 'open');
    open = false;
    subView = null;
    document.body.classList.remove('open', 'in-ach');
    api.act(action || 'resume');
    clearTimeout(sndT);
    sndT = setTimeout(() => {
      if (!open && window.Sound && Sound.fadeOut) {
        try { Sound.fadeOut(400); } catch {}
      }
    }, 900);
  }

  // ---------- Preserved In-Game Achievements Engine ----------
  const AG = window.AchGroup;
  let ach = null, achState = '', achErr = '', achItems = [], achTiles = [], achSel = 0, achShown = -1, achSeq = 0, achIO = null, achFilter = 'all', achSort = 'order';
  const achLabel = () => (info && info.achLabel) || 'Conquistas';
  const achSrc = () => (info && info.achSrc) || 'RetroAchievements';
  const achPts = p => p.unit === 'G' ? `${p.pointsEarned} / ${p.points} G` : p.unit === 'trophy' ? (p.grades || `${p.earned} / ${p.total} troféus`) : `${p.pointsEarned} / ${p.points} pts`;
  const achWorth = p => p.unit === 'G' ? ['Gamerscore', a => `${a.points} G`] : p.unit === 'trophy' ? ['Grau', a => a.grade || '—'] : ['Pontos', a => String(a.points)];
  const domEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function achReset() {
    achSeq++; ach = null; achItems = []; achTiles = []; achShown = -1; achState = '';
    if (achIO) { achIO.disconnect(); achIO = null; }
  }
  function enterAch() {
    ach = null; achSel = 0; achFilter = 'all'; cue('open'); achLoad(false);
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
      p => { if (seq !== achSeq || subView !== 'ach') return; ach = p && Array.isArray(p.achievements) && p.achievements.length ? p : null; achState = ach ? 'ok' : 'none'; achSel = 0; render(); },
      e => { if (seq !== achSeq || subView !== 'ach') return; achState = 'err'; achErr = ptToast((e && e.message) || ''); render(); }
    );
  }
  function renderAch(nav) {
    if (!AG) { nav.append(domEl('div', 'ach-msg', 'Módulo de conquistas indisponível.')); return; }
    if (achIO) { achIO.disconnect(); achIO = null; }
    const top = domEl('div', 'ach-top');
    top.append(domEl('div', 'subhead', achLabel()));
    nav.append(top);
    if (achState !== 'ok' || !ach) {
      achItems = []; achTiles = [];
      const m = domEl('div', 'ach-msg' + (achState === 'err' ? ' err' : ''));
      if (achState === 'load') m.append(domEl('b', '', `Carregando de ${achSrc()}…`));
      else if (achState === 'err') m.append(domEl('b', '', 'Falha ao carregar conquistas'), domEl('span', '', achErr));
      else m.append(domEl('b', '', 'Nenhuma conquista para este jogo'));
      nav.append(m);
      return;
    }
    const p = ach, pct = p.total ? Math.round(100 * p.earned / p.total) : 0, sum = domEl('div', 'ach-sum'), st = domEl('div', 'st');
    st.append(domEl('span', '', `${p.earned} de ${p.total} desbloqueadas`), domEl('small', '', pct + '%'));
    const bar = domEl('div', 'bar'), bi = domEl('i'); bi.style.width = pct + '%'; bar.append(bi);
    sum.append(st, bar, domEl('div', 'ln', achPts(p) + ' · ' + (p.src || achSrc())));
    nav.append(sum);
    const tabs = domEl('div', 'ach-tabs'); tabs.id = 'achTabs'; top.append(tabs);
    const body = domEl('div', 'ach-body'), wall = domEl('div', 'ach-wall'), card = domEl('div', 'ach-card');
    wall.id = 'achWall'; card.id = 'achCard';
    card.innerHTML = '<div class="ach-card-top"><img class="ach-big" alt=""><div class="ach-card-h"><div class="ach-card-t"></div><div class="ach-meta"><span class="ach-tier"></span></div></div></div><div class="ach-card-d"></div><div class="ach-facts"></div><div class="ach-when"></div>';
    body.append(wall, card); nav.append(body);
    achWall(true);
  }
  function achWall(first) {
    const wall = $('achWall'); if (!wall || !ach || !AG) return;
    const all = ach.achievements, secs = AG.sections(AG.filtered(all, achFilter), achFilter, achSort);
    achItems = secs.flatMap(s => s.items);
    achSel = first ? Math.max(0, achItems.findIndex(a => !a.earned)) : 0;
    achShown = -1; achTiles = [];
    wall.innerHTML = '';
    const fr = document.createDocumentFragment(); let i = 0;
    secs.forEach(s => {
      const h = domEl('div', 'ach-sec'); h.append(domEl('span', '', s.label), domEl('em', '', String(s.items.length))); fr.append(h);
      s.items.forEach(a => {
        const t = domEl('div', 'ach' + (a.earned ? '' : ' locked')); t.dataset.i = i++;
        const im = domEl('img'); im.src = AG.img(a); im.onerror = () => { im.onerror = null; im.src = AG.TROPHY(a.earned); };
        t.append(im); achTiles.push(t); fr.append(t);
      });
    });
    wall.append(fr);
    const tHost = $('achTabs');
    if (tHost) {
      tHost.innerHTML = '';
      AG.TABS.forEach(([id, label]) => {
        const n = id === 'got' ? all.filter(a => a.earned).length : id === 'locked' ? all.filter(a => !a.earned).length : all.length;
        const b = domEl('button', 'ach-tab' + (id === achFilter ? ' on' : '')); b.type = 'button'; b.dataset.tab = id;
        b.append(domEl('span', '', label), domEl('em', '', String(n))); tHost.append(b);
      });
    }
    achSelect();
  }
  function achSelect() {
    if (achShown >= 0 && achTiles[achShown]) achTiles[achShown].classList.remove('sel');
    const t = achTiles[achSel];
    if (t) { t.classList.add('sel'); try { t.scrollIntoView({ block: 'nearest' }); } catch {} }
    achShown = achSel;
    const c = $('achCard'), a = achItems[achSel];
    if (!c || !a) { if (c) c.hidden = true; return; }
    c.hidden = false;
    const worth = achWorth(ach);
    c.querySelector('.ach-big').src = AG.img(a);
    c.querySelector('.ach-card-t').textContent = a.title;
    c.querySelector('.ach-card-d').textContent = a.desc || '';
    const f = c.querySelector('.ach-facts'); f.innerHTML = '';
    [[worth[0], worth[1](a)], ['Raridade', a.rarity != null ? a.rarity + '%' : '—'], ['Status', a.earned ? 'Desbloqueada' : 'Bloqueada']].forEach(([k, v]) => {
      const d = domEl('div'); d.append(domEl('small', '', k), domEl('b', '', v)); f.append(d);
    });
  }
  function achPress(btn, down) {
    if (!down) return;
    if (btn === 'b') return leaveAch();
    if (btn === 'home' || btn === 'start') return close('resume');
    if (achState !== 'ok') { if (btn === 'a' && achState === 'err') achLoad(true); return; }
    if (btn === 'up') { const n = AG.nearest(achTiles, achSel, -1); if (n >= 0) { achSel = n; achSelect(); cue('tick', { dir: -1 }); } }
    else if (btn === 'down') { const n = AG.nearest(achTiles, achSel, 1); if (n >= 0) { achSel = n; achSelect(); cue('tick', { dir: 1 }); } }
    else if (btn === 'left') { achSel = Math.max(0, achSel - 1); achSelect(); cue('tick', { dir: -1 }); }
    else if (btn === 'right') { achSel = Math.min(achItems.length - 1, achSel + 1); achSelect(); cue('tick', { dir: 1 }); }
    else if (btn === 'y') { const i = AG.SORTS.findIndex(s => s[0] === achSort); achSort = AG.SORTS[(i + 1) % AG.SORTS.length][0]; achWall(false); }
    else if (btn === 'lb' || btn === 'rb' || btn === 'lt' || btn === 'rt') {
      const i = AG.TABS.findIndex(t => t[0] === achFilter);
      const n = Math.max(0, Math.min(AG.TABS.length - 1, i + ((btn === 'rb' || btn === 'rt') ? 1 : -1)));
      achFilter = AG.TABS[n][0]; achWall(false);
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
    cue('open');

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

  function dispatchGuideButton(btn, down) {
    if (!open) return;
    const raw = (btn === 'ok' || btn === 'cancel')
      ? btn
      : swapAB() ? (btn === 'a' ? 'b' : btn === 'b' ? 'a' : btn) : btn;
    const norm = raw === 'ok' ? 'a' : raw === 'cancel' ? 'b' : raw;

    if (subView === 'ach') {
      achPress(norm, down);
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
      if (rows[sel] && rows[sel].kind === 'volume') return startRepeat('left', () => stepHorizontal(-1));
      if (rows[sel] && rows[sel]._grid) return startRepeat('left', () => moveGridHorizontal(-1));
      return;
    }
    if (norm === 'right') {
      if (rows[sel] && rows[sel].kind === 'volume') return startRepeat('right', () => stepHorizontal(1));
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
    y: 'y',
    Y: 'y'
  };

  addEventListener('keydown', e => {
    if (!open) return;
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

    const achTile = e.target.closest('.ach');
    if (achTile && subView === 'ach') {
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
    if (b === 'home') close('resume');
    else if (b === 'b') { if (subView) leaveSubView(); else close('resume'); }
    else if (b === 'a') activateCurrent(true);
  });
})();
