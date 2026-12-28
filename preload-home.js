// Bridge for the Home / Xbox-style Guide overlay (renderer/home.html)
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, arg) => ipcRenderer.invoke(ch, arg).then(r => {
  if (r && r.ok) return r.data;
  throw new Error((r && r.error) || 'Falha ao executar ação do Guia.');
});

contextBridge.exposeInMainWorld('home', {
  onOpen: fn => ipcRenderer.on('home:open', (e, d) => fn(d)),
  onButton: fn => ipcRenderer.on('home:button', (e, d) => fn(d)),
  onToast: fn => ipcRenderer.on('home:toast', (e, t) => fn(t)),
  onPaused: fn => ipcRenderer.on('home:paused', (e, p) => fn(p)),
  // (beta.14) Achievements: the item joins the open menu when main knows the game has some; the list, read-only
  onAch: fn => ipcRenderer.on('home:ach', (e, d) => fn(d)),
  achList: force => ipcRenderer.invoke('home:achList', !!force).then(r => { if (r && r.ok) return r.data; throw new Error((r && r.error) || 'The achievements did not load.'); }),
  act: action => ipcRenderer.send('home:act', String(action)),

  // [FORK] System Guide APIs (Audio, Bluetooth, Wi-Fi, FPS Ctrl+O, Captures, Telemetry, Pause, Controllers)
  guide: {
    getState: opts => invoke('guide:state', opts || {}),
    getPerf: () => invoke('guide:perf'),
    // [FORK] (ALLY-MODO-CONTROLE fatia 3) modo dos analógicos do ROG Ally
    allyGetState: () => invoke('fork:ally:getState'),
    allySetMode: mode => invoke('fork:ally:setMode', { mode: String(mode || '') }),
    setVolume: volume => invoke('guide:setVolume', { volume }),
    setMute: (muted, isMic) => invoke('guide:setMute', { muted: !!muted, isMic: !!isMic }),
    setAudioOutput: deviceId => invoke('guide:setAudioOutput', { deviceId }),
    getMedia: opts => invoke('guide:media', opts || {}),
    mediaControl: action => invoke('guide:mediaControl', { action }),
    getAudioSessions: () => invoke('guide:audioSessions'),
    setAppVolume: (pid, volume) => invoke('guide:setAppVolume', { pid, volume }),
    setAppMute: (pid, muted) => invoke('guide:setAppMute', { pid, muted: !!muted }),
    setBluetooth: enabled => invoke('guide:setBluetooth', { enabled: !!enabled }),
    btConnect: payload => invoke('guide:btConnect', payload || {}),
    btScan: () => invoke('guide:btScan'),
    btPair: deviceId => invoke('guide:btPair', { deviceId }),
    setWifi: enabled => invoke('guide:setWifi', { enabled: !!enabled }),
    setAirplane: enabled => invoke('guide:setAirplane', { enabled: !!enabled }),
    corner: (action, value) => invoke('guide:corner', { action: String(action || ''), value }),
    toggleFps: () => invoke('guide:toggleFps'),
    fpsCycleLevel: () => invoke('guide:fpsCycleLevel'),
    fpsCyclePosition: () => invoke('guide:fpsCyclePosition'),
    fpsToggleBg: () => invoke('guide:fpsToggleBg'),
    fpsLegacyHotkey: () => invoke('guide:fpsLegacyHotkey'),
    listWindows: () => invoke('guide:windows'),
    focusWindow: hwnd => invoke('guide:focusWindow', { hwnd: String(hwnd || '') }),
    closeWindow: hwnd => invoke('guide:closeWindow', { hwnd: String(hwnd || '') }),
    getDisplayPower: () => invoke('guide:displayPower'),
    setBrightness: level => invoke('guide:setBrightness', { level: Number(level) }),
    setRefreshRate: hz => invoke('guide:setRefreshRate', { hz: Number(hz) }),
    setHdr: enabled => invoke('guide:setHdr', { enabled: !!enabled }),
    setPowerPlan: plan => invoke('guide:setPowerPlan', { plan: String(plan || '') }),
    toggleLossless: () => invoke('guide:toggleLossless'),
    discordToggle: () => invoke('guide:discordToggle'),
    discordReconnect: () => invoke('guide:discordReconnect'),
    discordOpenPortal: () => invoke('guide:discordOpenPortal'),
    discordSetConfig: patch => invoke('guide:discordSetConfig', patch || {}),
    discordLaunch: () => invoke('guide:discordLaunch'),
    musicData: () => invoke('guide:musicData'),
    musicControl: o => invoke('guide:musicControl', o || {}),
    musicPlayIndex: index => invoke('guide:musicPlayIndex', { index: Number(index) }),
    musicPlayVideo: videoId => invoke('guide:musicPlayVideo', { videoId: String(videoId || '') }),
    musicPair: () => invoke('guide:musicPair'),
    musicLaunch: () => invoke('guide:musicLaunch'),
    showKeyboard: () => invoke('guide:showKeyboard'),
    // [FORK] Preferências do gravador e pastas autorizadas.
    recordFps: fps => invoke('guide:recordFps', { fps }),
    captureFolders: index => invoke('guide:captureFolders', index === undefined ? null : { index }),
    toggleRecord: () => invoke('guide:toggleRecord'),
    onVideoState: fn => { const h = (e, d) => fn(d); ipcRenderer.on('guide:videoState', h); return () => ipcRenderer.removeListener('guide:videoState', h); },
    openFfmpegDownload: () => invoke('guide:openFfmpegDownload'),
    saveReplayClip: () => invoke('guide:saveReplayClip'),
    toggleReplayBuffer: enabled => invoke('guide:toggleReplayBuffer', { enabled }),
    toggleAchCapture: kind => invoke('guide:toggleAchCapture', { kind: String(kind || '') }),
    toggleAutoCapture: () => invoke('guide:toggleAutoCapture'),
    openLogsFolder: () => invoke('guide:openLogsFolder'),
    notes: game => invoke('guide:notes', game || {}),
    notesSync: game => invoke('guide:notesSync', game || {}),
    steamFriends: game => invoke('guide:steamFriends', game || {}),
    openFriends: () => invoke('guide:openFriends'),
    setConfig: patch => invoke('guide:setConfig', patch || {}),
    captureNow: () => invoke('guide:captureNow'),
    organizeCaptures: () => invoke('guide:organizeCaptures'),
    padSample: slot => invoke('guide:padSample', { slot }),
    rumble: slot => invoke('guide:rumble', { slot: slot == null ? -1 : slot }),
    togglePause: () => invoke('guide:togglePause'),
    openWindowsSettings: kind => invoke('guide:openWinSettings', { kind }),
    openAchSearch: (gameTitle, achTitle) => invoke('guide:openAchSearch', { gameTitle, achTitle })
  }
});
