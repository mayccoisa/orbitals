'use strict';
const { t } = require('./i18n'); // textos do main em pt e en (M4)
// [FORK] Single entry point of the fork's back end. main.js (upstream) only calls the hooks below, so an
// upstream update touches as few lines of main.js as possible.
//
//   const fork = require('./main/fork');
//   fork.init({ ...deps });          // once, where the upstream registers its IPC handlers
//   fork.onLibraryBuilt(shelves);    // end of buildLibrary
//   fork.onGameStart(id) / onGameTrack(id) / onGameUndo() / onGameEnd()   // play-history hooks
//   fork.extraRoots()                // folders the bsfile:// protocol may serve
//   fork.startup(globalShortcut); fork.dispose()

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const activity = require('./activity');
const playnite = require('./playnite-import');
const platformMeta = require('./platform-meta');
const news = require('./news');
const saveVault = require('./savevault');
const { createCollectionsManager } = require('./collections');
const { createGameManualsManager } = require('./game-manuals');
const { createGameNotesManager } = require('./game-notes');
const { createCapturesManager } = require('./captures');
const { createAchievementShot } = require('./achievement-shot');
const { createLocalLibraryManager } = require('./local-library');
const { createExeIconManager } = require('./exe-icon');
const { createLocalWatcher, safeFolders } = require('./local-watch');
const { createWeeklyCheck } = require('./local-check');
const { createLibraryChecks } = require('./library-checks');
const { createLibraryScan, cleanEvery, everyMs } = require('./library-scan');
const { createRecompLauncher, defaultRoot: recompRoot } = require('./recomp-launcher');
const { createQuiverLauncher, defaultRoot: quiverRoot } = require('./quiver-launcher');
const { createQuiexLauncher } = require('./quiex-launcher');
const { createProfiles } = require('./profiles');
const { createOnboarding } = require('./onboarding');
const { createSystemGuideManager, usaBotoesDoAlly } = require('./system-guide');
const { ligarAllyAoGuia, ganchosArmoury } = require('./ally-guide');
const hubSyncMod = () => require('./hub-sync'); // [FORK] fatia 3: carregado no primeiro uso
const { createDeviceIdentity } = require('./device-identity');
const { createConsoleBootManager } = require('./console-boot');
const { createVolumeOsd } = require('./volume-osd');
const { createAchievementsManager, TROPHIES: ACH_TROPHIES, cleanSettings: cleanAchievementSettings, classifyRarity: achTrophyOf, shouldScreenshot: achShouldShot } = require('./achievements');
const { createAchievementToast } = require('./achievement-toast');
const { createNotificationsManager, formatSessionDuration } = require('./notifications');
const pauseAfterBackgroundLaunch = (...a) => require('./companion-apps').pauseAfterBackgroundLaunch(...a); // [FORK] fatia 3: carregado no primeiro uso
const { createWiimoteGate } = require('./wiimote-gate');
const { createPerfOverlay } = require('./perf-overlay');
const { createDiagnosticsLogger } = require('./diagnostics');
const { createFreezeTracker } = require('./freeze-tracker');
const { createLifecycleTrace } = require('./lifecycle-trace');
const { createAutoArt, createSteamGate } = require('./auto-art');
const { createNewsReader } = require('./news-reader');
const { createImageSearch, gameArtFile, loadGameArtIndex } = require('./image-search');
const { createStartupFocusGuard } = require('./startup-focus');
const { createBootCoordinator } = require('./boot-coordinator');
const emuHotkeys = require('./emu-hotkeys');
const { isSameOrInside, dangerousRootReason } = require('./util/safe-path');
const fsx = require('./util/fsx');
const { sobDemanda, vivo, aoCriar, aquecer: aquecerSobDemanda, setLog: setLogSobDemanda } = require('./util/sob-demanda'); // [FORK] boot em estágios, fatia 3

let repackAccessStateRef = null; // registerIpc guarda aqui: a troca de perfil (init) avisa o acesso aos repacks
let deps = null;          // what main.js hands us (see init)
let startupFocus = null;  // D2: foco da janela na abertura, após apps de fundo e ao ligar controle
let bootCoord = null;     // D1 & D4: fila de boot em 3 estágios + circuit-breaker do moreShotsBg
let captures = null;
let localLib = null;
let fanTimer = null;
let fanGames = null; // Fan Games: sugestão e atualização por dentro (docs/FAN-GAMES-PLAN.md)
let pcScan = null;
let emuStatus = null;
const EMULADORES = require('../../renderer/fork/util/emuladores.js');
// "Jogar com X": o caminho vem da tela, então só vale um emulador da lista desta plataforma. Linha de comando editada à mão
// é a do emulador padrão: outro programa abre com a dele.
function playWith(sc, wanted, expand, def) {
  const exe = EMULADORES.daPlataforma(sc, wanted);
  if (!exe) throw new Error(t('Este emulador não está mais na lista desta plataforma. Confira em Configurações, Biblioteca.'));
  const same = EMULADORES.nome(exe) === EMULADORES.nome(sc.emulator);
  return { ...sc, emulator: expand(exe), gameArgs: same || !def ? sc.gameArgs : EMULADORES.linhas(sc)[EMULADORES.nome(exe)] || def.gameArgs, playWith: true };
}
let exeIcons = null; // [FORK] Ícones extraídos de .exe + cor dominante para Jogos Locais sem capa
let lastScannedLocalFolder = ''; // última pasta escolhida via dialog.showOpenDialog para importação com revisão
let localWatch = null; // [FORK] Jogos Locais: monitored folders watched, new games become a notification
let localCheck = null; // [FORK] Jogos Locais: conferência semanal (JOGOS-LOCAIS-SAUDE fatia 4)
let libChecks = null; // [FORK] Logs da biblioteca (fatias 5–7): um registro por conferência, por fonte
let libScan = null; // [FORK] varredura da biblioteca
let gameInstallDir = async () => ''; // pasta de instalação de um jogo de PC (mods e Abrir pasta local)
let recomp = null; // RecompLauncher's games on the Recompilações shelf (docs/RECOMP-LAUNCHER-PLAN.md)
let quiver = null; // Quiver Launcher's games on the Recompilações shelf (quiver-launcher.js)
let quiex = null; // Quiex Launcher's games on the Quiex Launcher shelf (quiex-launcher.js)
let recompManual = null; // recomps kept by hand in folders the owner chose (slice 3)
let webGames = null; // Jogos Web (docs/PLATAFORMA-WEB-PLAN.md)
let recompUpdater = null; // [FORK] atualização + compilação em segundo plano das recompilações
let recompManualTimer = null;
let onboarding = null; // Onboarding (docs/ONBOARDING-PLAN.md): the step where the first setup stopped
let emuDownload = null; // Onboarding slice 3: emulators from their official sources (loaded on first use)
let recompExe = ''; // Onboarding D6: the RecompLauncher the person pointed to (<userData>/recomp-launcher-path.json)
const RECOMP_PAGE = 'https://github.com/elripalda/RecompLauncher/releases/latest'; // official download page
let profiles = null; // Multi conta (docs/MULTI-CONTA-PLAN.md): the accounts and who is active
let resumeHooked = false;
let suppressProfileAskUntil = 0;
function suppressProfileAsk(ms = 30000) {
  suppressProfileAskUntil = Math.max(suppressProfileAskUntil, Date.now() + ms);
}
// D3: opening the app again while it runs, or the PC waking up, asks "Quem vai jogar?" (the screen itself skips a
// house with one account); never over a game, whose session belongs to whoever started it, nor right after a mode switch
// or when an auto-login profile is configured
function askWhoPlays(why) {
  if (sessionActive || (deps && deps.isGameRunning && deps.isGameRunning())) return;
  if (Date.now() < suppressProfileAskUntil) return;
  if (profiles && profiles.autoLoginId && profiles.autoLoginId()) return;
  send('fork:profiles:ask', { why });
}
// "new version" notices for both kinds of recomp: always grouped into a single summary notification
function recompNotify(ev) {
  if (!notifications || !ev) return;
  const list = ev.kind === 'many' ? (Array.isArray(ev.games) ? ev.games : []) : (ev.game ? [ev.game] : []);
  const n = list.length;
  if (!n) return;
  const title = ev.manual
    ? t({ one: '1 jogo tem atualização de recompilação na pasta', other: '{n} jogos têm atualização de recompilação na pasta' }, { n })
    : t({ one: '1 jogo tem atualização de recompilação', other: '{n} jogos têm atualização de recompilação' }, { n });
  const body = list.slice(0, 4).map(g => g.title).join(', ') + (n > 4 ? ' ' + t('e mais {n}', { n: n - 4 }) : '');
  const quiet = sessionActive || !!(deps && deps.isGameRunning && deps.isGameRunning());
  notifications.push({
    category: 'system', icon: 'system', showToast: !quiet,
    title,
    body,
    gameId: n === 1 ? list[0].id : '',
    thumb: n === 1 ? coverLookup(list[0].id) : '',
    dedupeKey: `recomp:many:${ev.manual ? 'm:' : ''}${list.map(g => `${g.id}@${g.latest || ''}`).sort().join('|').slice(0, 150)}`,
    dedupeWindowMs: 86400000,
    action: n === 1 ? { type: 'open-game', gameId: list[0].id } : { type: 'open-section', section: 'library' }
  });
}
let store = null;
let guide = null;
let ally = null; // modo dos analógicos do ROG Ally (docs/ALLY-MODO-CONTROLE-PLAN.md)
// (fatia 2) avisa o Automático do Ally: tema, jogo aberto e área de trabalho do Windows
function allyCtx(patch, why) {
  // (nos ganchos de jogo: uma falha aqui nunca pode atrapalhar o início ou o fim da sessão)
  try { if (ally) ally.setContext(patch, why).catch(e => logf('ally contexto falhou:', e.message)); } catch (e) { logf('ally contexto falhou:', e.message); }
}
// M1/M2 trocados por fora (Armoury Crate): regravados quando a pessoa abre o Guia de outro jeito ou volta ao Orbitals
function healAllyKeys(why) {
  if (ally) ally.healKeys(why).catch(e => logf('ally keys failed:', e.message));
}
const allyFocusWins = new WeakSet();
let updater = null;
let hubSync = null;
// [FORK] Steam ID da conta do Orbitals (users/{uid}.steamId): vale em todos os aparelhos da conta e passa na frente do
// detectado na Steam deste aparelho. Fica gravado no steam-downloads.json, então vale também sem rede; a marca
// steam-conta.json lembra que o valor veio da conta, para sair da conta devolver o aparelho à Steam detectada.
let steamIdDaConta = '';
let raContas = null, raListas = null; // [FORK] RetroAchievements por perfil e as listas completas (docs/RETROACHIEVEMENTS-PLAN.md)
const marcaSteamDaConta = () => path.join(deps.app.getPath('userData'), 'steam-conta.json');
function adotarSteamIdDaConta(id) {
  id = String(id || '');
  if (!/^\d{17}$/.test(id) || id === steamIdDaConta) return;
  steamIdDaConta = id;
  if (!steamDownloads) return;
  Promise.resolve(steamDownloads.getConfig()).then(async c => {
    if (c && c.steamId === id) return;
    await steamDownloads.setConfig({ steamId: id });
    await fsx.writeJsonAtomic(marcaSteamDaConta(), { id });
  }).catch(e => console.warn('[fork:steam] não gravei o Steam ID da conta:', e && e.message));
}
async function esquecerSteamIdDaConta() {
  steamIdDaConta = '';
  const marca = await fsx.readJson(marcaSteamDaConta(), null).catch(() => null);
  if (!marca || !marca.id || !steamDownloads) return;
  try {
    const c = await steamDownloads.getConfig();
    if (c && c.steamId === marca.id) await steamDownloads.setConfig({ steamId: '' });
    await fsp.unlink(marcaSteamDaConta()).catch(() => {});
  } catch (e) { console.warn('[fork:steam] não devolvi o Steam ID do aparelho:', e && e.message); }
}
async function credenciaisSteam() {
  const c = steamDownloads ? await steamDownloads.getCredentials() : null;
  return steamIdDaConta ? { ...(c || {}), steamId: steamIdDaConta } : c;
}
async function lerSteamIdDaConta() {
  if (raContas) raContas.sincronizar().catch(e => logf('[fork:ra] nuvem:', e.message)); // a outra coisa que vem da conta
  if (!hubSync || !hubSync.hasKey()) return '';
  try { const r = await hubSync.steamExchange(false); if (r && r.steamId) adotarSteamIdDaConta(r.steamId); return steamIdDaConta; }
  catch (e) { console.warn('[fork:steam] Steam ID da conta indisponível:', e && e.message); return ''; }
}
let deviceIdentity = null; // DISPOSITIVOS-PLAN slice 1
let repackHub = null;
let consoleBoot = null;
let collections = null;
let gameManuals = null;
let gameNotes = null;
let mods = null;
let cloudStorage = null; // [FORK] CONQUISTAS-NUVEM-PLAN: tela Nuvem, carrega no primeiro uso
let modsCloud = null, modsImport = null; // [FORK] MODS-NUVEM-PLAN: funções; o módulo só carrega no primeiro uso
let achievements = null;
let achievementToast = null;
let notifications = null;
let steamDownloads = null;
let lojasContas = null;
let downloadPower = null; // [FORK] powerSaveBlocker unificado dos downloads (Steam, Recomp, etc.)
let windowsDisplay = null; // [FORK] janelas abertas + tela/energia/Lossless Scaling
let ollamaAi = null; // [FORK] Assistente IA local via Ollama (com guarda de VRAM para jogos)
let steamUninstall = null;
let steamFriends = null;
let musicHub = null;
let companionInstaller = null;
let perfOverlay = null;
let volumeOsd = null; // barra de volume sem o Explorer (volume-osd.js)
let discordHub = null;
let files = null; // Arquivos do Console (file-manager.js)
let thumbHelper = null; // miniaturas fora do processo principal (thumb-helper.js)
let webApps = null; // YouTube de TV (web-apps.js)
let appUsage = null; // tempo de uso dos Apps (app-usage.js)
let appOpen = ''; // programa de vídeo aberto pelo Orbitals
let diagnostics = null;
let freezeTracker = null; // docs/TRAVADAS-PLAN.md slice 1: names the fork work running when the main process freezes
// Wraps a manager's methods so calls from the fork (game hooks, timers in this file, IPC) are timed by the tracker.
// [FORK] Capa local de um jogo da Steam na biblioteca (usada pelo painel de amigos).
function findLocalSteamCover(appid, d) {
  try {
    const shelves = lastShelves.length ? lastShelves : (d && d.getLastLib ? d.getLastLib() : []);
    for (const shelf of shelves || []) for (const item of (shelf && shelf.games) || []) {
      // Jogo Steam da biblioteca: { id: 'steam-<appid>', appid, art: { front, hero, icon } } (main/steam.js).
      const id = String(item.appid || ((item.id || '').match(/^steam[-_:](\d+)$/i) || [])[1] || '');
      if (id !== String(appid)) continue;
      const c = (item.art && (item.art.front || item.art.icon)) || '';
      if (!c) return '';
      if (/^(https?|file|data|boxshelf):/i.test(c)) return c;
      return d && typeof d.fileUrl === 'function' ? d.fileUrl(c) : '';
    }
  } catch { /* biblioteca ainda não carregada */ }
  return '';
}

function trackManager(name, obj) {
  if (!freezeTracker || !obj || typeof obj !== 'object') return obj;
  if (aoCriar(obj, real => trackManager(name, real))) return obj; // [FORK] fatia 3: sob demanda, embrulha quando nascer
  for (const key of Object.keys(obj)) {
    const fn = obj[key];
    if (typeof fn !== 'function') continue;
    obj[key] = freezeTracker.wrap(`${name}.${key}`, function (...args) { return fn.apply(obj, args); });
  }
  return obj;
}
let lifecycle = null;     // how the session started/ended, quit timing, global errors, quit watchdog
let videoRecorder = null;

function sendGuideVideoState(st) {
  const payload = st || (videoRecorder ? videoRecorder.getState() : null);
  if (!payload) return;
  try {
    const { BrowserWindow } = require('electron');
    if (!BrowserWindow || !BrowserWindow.getAllWindows) return;
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w || w.isDestroyed() || !w.webContents) continue;
      if (/home\.html/i.test(w.webContents.getURL())) {
        w.webContents.send('guide:videoState', payload);
      }
    }
  } catch (e) {
    logf('sendGuideVideoState failed:', e.message);
  }
}

function formatRecordDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function notifyVideoFeedback({ title, body }) {
  if (!notifications) return;
  notifications.push({
    category: 'capture',
    icon: 'capture',
    title,
    body,
    showToast: true,
    forceToast: true,
    dedupeKey: `video:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
    dedupeWindowMs: 0
  });
}

async function triggerToggleRecord({ viaHotkey = false } = {}) {
  if (!videoRecorder) return { ok: false, error: t('Gravador indisponível.') };
  const wasRec = !!(videoRecorder.getState && videoRecorder.getState().recording);
  send('fork:capturesChanged', { sound: wasRec ? 'recStop' : 'recStart' });
  const homemenu = deps && deps.homemenu;
  const sess = homemenu && homemenu.getSession && homemenu.getSession();
  const gameName = (sess && sess.meta && sess.meta.title) || '';
  const r = await videoRecorder.toggle({ gameName });
  sendGuideVideoState(r && r.state);

  if (r && r.ok === false) {
    if (viaHotkey) {
      notifyVideoFeedback({
        title: t('Não foi possível gravar'),
        body: r.error || t('Erro ao iniciar gravação.')
      });
    }
    return r;
  }

  if (r && r.wasRecording) {
    if (r.file && captures) {
      try { await captures.organizeNow({ onlyFiles: [r.file], suppressEvent: true }); } catch (e) { logf('record organize failed:', e.message); }
    }
    if (viaHotkey) {
      const fileName = r.file ? path.basename(r.file) : 'video.mp4';
      const durStr = formatRecordDuration(r.durationSec);
      notifyVideoFeedback({
        title: t('Gravação salva'),
        body: `${durStr} · ${fileName}`
      });
    }
  } else if (r && r.ok && r.state && r.state.recording && viaHotkey) {
    const enc = r.state.encoder || 'MP4';
    notifyVideoFeedback({
      title: t('Gravação iniciada'),
      body: gameName ? `${gameName} · ${enc}` : enc
    });
  }
  return r;
}

async function triggerSaveReplayClip({ viaHotkey = false } = {}) {
  if (!videoRecorder) return { ok: false, error: t('Gravador indisponível.') };
  const st = videoRecorder.getState();
  if (!st.replayEnabled) {
    const msg = t('Buffer de replay desligado');
    if (viaHotkey) {
      notifyVideoFeedback({
        title: msg,
        body: t('Ative o Buffer 30s no Guia para salvar clipes.')
      });
    }
    return { ok: false, disabled: true, error: msg, state: st };
  }
  const homemenu = deps && deps.homemenu;
  const sess = homemenu && homemenu.getSession && homemenu.getSession();
  const gameName = (sess && sess.meta && sess.meta.title) || '';
  send('fork:capturesChanged', { sound: 'clip' });
  const r = await videoRecorder.saveReplayClip({ gameName });
  sendGuideVideoState(r && r.state);
  if (r && r.ok && r.file) {
    if (captures) {
      try { await captures.organizeNow({ onlyFiles: [r.file], suppressEvent: true }); } catch (e) { logf('replay organize failed:', e.message); }
    }
    if (viaHotkey) {
      notifyVideoFeedback({
        title: t('Clipe de 30s salvo'),
        body: path.basename(r.file)
      });
    }
    if (captures) return { ...r, recentCaptures: await captures.recentForGuide(24) };
    return r;
  }
  if (viaHotkey) {
    notifyVideoFeedback({
      title: t('Clipe não salvo'),
      body: (r && r.error) || t('Buffer de replay vazio ou inativo.')
    });
  }
  return r;
}
let imageSearch = null;   // busca de imagens pelo nome do jogo (image-search.js, CONSOLE-AJUSTES D10)
let newsReader = null;     // matéria completa das Notícias (news-reader.js)
let autoArt = null;        // capas automáticas de PC (auto-art.js)
let sessionCaptures = { count: 0, files: new Set(), lastThumb: '', thumbs: [] };
let sessionActive = false;
let startupTimers = [];
let lastShelves = [];
let gameIndex = new Map(); // id -> { systemId, title, source }
let coverIndex = new Map(); // id -> cover URL
let heroIndex = new Map(); // id -> hero/landscape URL
let shelfNameIndex = new Map(); // systemId -> display name
function resetSessionCaptures() { sessionCaptures = { count: 0, files: new Set(), lastThumb: '', thumbs: [] }; }
let achievementsAutoSynced = false;
let achievementsSyncTimer = null;
let achievementsPopulatePromise = null;
let activeSessionFile = null; // <userData>/active-session.json (protects live game tracking during releases/restarts)

function writeActiveSession(id) {
  if (!activeSessionFile) return;
  try {
    const meta = metaLookup(id);
    fs.mkdirSync(path.dirname(activeSessionFile), { recursive: true });
    fs.writeFileSync(activeSessionFile, JSON.stringify({
      id: String(id || ''),
      title: meta.title || String(id || ''),
      systemId: meta.systemId || '',
      startedAt: Date.now(),
      hubPid: process.pid
    }), 'utf8');
  } catch (e) { logf('active-session write failed:', e.message); }
}

function clearActiveSession() {
  if (!activeSessionFile) return;
  try { fs.rmSync(activeSessionFile, { force: true }); } catch { /* already removed */ }
}

const logf = (...a) => { try { deps && deps.log && deps.log('[fork]', ...a); } catch { /* logger itself failed */ } };
const send = (ch, data) => { try { const w = deps.getWin(); if (w) w.webContents.send(ch, data); } catch (e) { logf('send', ch, 'failed:', e.message); } };
const str = (v, max = 1024) => String(v == null ? '' : v).slice(0, max);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// Winlogon Shell kept in memory, for test data only (see consoleBoot below)
function memoryShellRegistry() {
  let val = '';
  return { getShellValue: () => val, getShellValueAsync: async () => val, setShellValue: v => { val = String(v); }, clearShellValue: () => { val = ''; } };
}

function emuDl() {
  if (emuDownload) return emuDownload;
  const { createEmuDownload, SOURCES } = require('./emu-download');
  const own = new Set(SOURCES.flatMap(x => (Array.isArray(x.systems) ? x.systems : [])));
  const retroSystems = require('../systems').CONSOLES.filter(c => c.raCore && !own.has(c.id)).map(c => c.id);
  // ORBITALS_EMU_DOCS: tests and the onboarding's isolated runs keep the downloads out of the real Documents
  emuDownload = createEmuDownload({
    dataDir: deps.app.getPath('userData'), docsDir: process.env.ORBITALS_EMU_DOCS || deps.app.getPath('documents'), log: deps.log, retroSystems,
    emit: p => send('fork:emudl:progress', p),
    pickDir: () => pickFolder(t('Pasta onde o Orbitals guarda os emuladores'))
  });
  return emuDownload;
}

async function pickFolder(title) {
  const r = await deps.openDialog(deps.getWin() || undefined, { title, properties: ['openDirectory'] });
  return r && !r.canceled && r.filePaths && r.filePaths[0] ? r.filePaths[0] : '';
}

// ---------- hooks called from main.js ----------

function onLibraryBuilt(shelves) {
  lastShelves = shelves || [];
  if (raListas) raListas.agendar(60000); // depois que a tela assentou; sem conta, nem começa
  if (autoArt) {
    if (bootCoord) bootCoord.enqueue('auto-art', () => { if (autoArt) autoArt.schedule(lastShelves); });
    else autoArt.schedule(lastShelves);
  }
  const idx = new Map();
  const cidx = new Map();
  const hidx = new Map();
  const sidx = new Map();
  for (const sh of lastShelves) {
    if (sh && sh.id) sidx.set(sh.id, String(sh.name || sh.id));
    for (const g of (sh && sh.games) || []) {
      if (g && g.id && !idx.has(g.id)) {
        idx.set(g.id, { systemId: sh.id, title: g.title, source: g.source || g.kind || 'emulator' });
        const cover = (g.art && (g.art.front || g.art.hero || g.art.icon)) || '';
        const hero = (g.art && (g.art.hero || g.art.front || g.art.icon)) || '';
        if (cover) cidx.set(g.id, cover);
        if (hero) hidx.set(g.id, hero);
      }
    }
  }
  gameIndex = idx;
  coverIndex = cidx;
  heroIndex = hidx;
  shelfNameIndex = sidx;
  if (discordHub) discordHub.setGamesCount(idx.size);
  try { activity.relinkOrphans(lastShelves); } catch (e) { logf('activity: relink failed:', e.message); }
  if (!achievementsAutoSynced && achievements && lastShelves.length) {
    if (bootCoord) {
      bootCoord.enqueue('achievements-auto-sync', () => maybePopulateAchievements().catch(() => {}));
    } else {
      clearTimeout(achievementsSyncTimer);
      achievementsSyncTimer = setTimeout(() => { maybePopulateAchievements().catch(() => {}); }, 2000);
      if (achievementsSyncTimer.unref) achievementsSyncTimer.unref();
    }
  }
}
const metaLookup = id => gameIndex.get(id) || {};
const coverLookup = id => coverIndex.get(id) || '';
const heroLookup = id => heroIndex.get(id) || '';

async function maybePopulateAchievements() {
  if (!achievements || achievementsAutoSynced || !deps || !deps.app) return;
  if (achievementsPopulatePromise) return achievementsPopulatePromise;
  achievementsPopulatePromise = (async () => {
    const markerFile = path.join(deps.app.getPath('userData'), 'achievements-auto-sync.json');
    try {
      if (await fsx.exists(markerFile)) {
        achievementsAutoSynced = true;
        return;
      }
      const cur = await achievements.list({});
      if (cur && cur.summary && cur.summary.games >= 15) {
        achievementsAutoSynced = true;
        await fsx.writeJsonAtomic(markerFile, { at: Date.now(), games: cur.summary.games }).catch(() => {});
        return;
      }
      achievementsAutoSynced = true;
      try {
        const pn = playnite.detectPlaynite();
        if (pn && pn.found) await achievements.importPlaynite();
      } catch (e) { logf('achievements auto-import:', e.message); }
      try {
        await achievements.syncLibrary();
      } catch (e) { logf('achievements auto-sync:', e.message); }
      const after = await achievements.list({});
      await fsx.writeJsonAtomic(markerFile, { at: Date.now(), games: (after && after.summary && after.summary.games) || 0 }).catch(() => {});
    } finally {
      achievementsPopulatePromise = null;
    }
  })();
  return achievementsPopulatePromise;
}

const SOURCE_LABELS = {
  steam: 'Steam',
  epic: 'Epic Games',
  gog: 'GOG',
  ea: 'EA App',
  ubisoft: 'Ubisoft',
  uplay: 'Ubisoft',
  xboxpc: 'Xbox PC',
  local: 'Jogos Locais'
};
function resolvePlatformLabel(meta, rec) {
  const src = String((meta && meta.source) || '').toLowerCase();
  if (SOURCE_LABELS[src]) return src === 'local' ? t('Jogos Locais') : SOURCE_LABELS[src];
  const sid = (meta && meta.systemId) || (rec && rec.systemId) || '';
  if (sid && shelfNameIndex.has(sid)) return shelfNameIndex.get(sid);
  if (sid && platformMeta.DEFAULTS && platformMeta.DEFAULTS[sid] && platformMeta.DEFAULTS[sid].name) {
    return platformMeta.DEFAULTS[sid].name;
  }
  return sid ? String(sid).toUpperCase() : '';
}
function raceTimeout(promise, ms) {
  let timer = null;
  const timeout = new Promise(resolve => {
    timer = setTimeout(() => resolve(null), ms);
    if (timer.unref) timer.unref();
  });
  return Promise.race([
    Promise.resolve(promise).finally(() => { if (timer) clearTimeout(timer); }),
    timeout
  ]);
}

// [FORK] troféu, vibração e print por troféu (docs/GUIA-NOTIFICACOES-PLAN.md, fatia 3)
const achEventTrophy = event => event.type === 'complete' ? 'platinum' : achTrophyOf(event.achievement || {});
const achievementShot = createAchievementShot({
  captureNow: o => (captures ? captures.captureNow(o) : null),
  shouldShot: event => !!captures && achShouldShot(event.settings || {}, achEventTrophy(event)),
  log: logf
});
function achievementEffects(d, event) {
  const cfg = event.settings || {};
  const platinum = achEventTrophy(event) === 'platinum';
  if (cfg.toastVibrate !== false && d.padwatch && d.padwatch.rumblePad) {
    const strength = Number(cfg.toastVibrateStrength) || 60;
    try { d.padwatch.rumblePad(-1, platinum ? 650 : 320, platinum ? Math.min(100, strength + 30) : strength); } catch (e) { logf('achievement rumble failed:', e.message); }
  }
  if (cfg.screenshotKind !== 'clean') achievementShot.depois(event, 700); // o cartão já terminou de entrar (0,45 s)
}

/** O vídeo que está tocando vai para o canto; sem vídeo, a página fecha para não ficar por trás do jogo. */
function videoToCorner() { if (vivo(webApps)) webApps.gameStarted().catch(e => logf('vídeo no canto:', e.message)); }
function onGameStart(id) {
  resetSessionCaptures();
  sessionActive = true;
  videoToCorner();
  allyCtx({ inGame: true }, 'jogo abriu');
  if (bootCoord) bootCoord.setInGame(true);
  if (notifications) notifications.setInGame(true);
  if (autoArt) autoArt.setInGame(true);
  if (diagnostics) diagnostics.info('game.start', { id, ...metaLookup(id) });
  if (achievements) achievements.startSession(id).catch(e => { logf('achievements start:', e.message); if (diagnostics) diagnostics.error('achievement.start_error', e, { id }); });
  writeActiveSession(id);
  try { activity.onStart(id); } catch (e) { logf('activity start failed:', e.message); }
  try { if (captures) captures.onGameStarted({ id, ...metaLookup(id) }); } catch (e) { logf('captures start failed:', e.message); }
  try {
    if (discordHub) {
      const m = metaLookup(id);
      discordHub.onGameStart({ id, title: m.title || id, platform: resolvePlatformLabel(m) || 'PC' });
    }
  } catch (e) { logf('discord start failed:', e.message); }
  try { if (consoleBoot) consoleBoot.onGameStart(id).catch(e => logf('consoleBoot start failed:', e.message)); } catch (e) { logf('consoleBoot start failed:', e.message); }
  try { if (perfOverlay) perfOverlay.onGameStarted(); } catch (e) { logf('perfOverlay start failed:', e.message); }
  try { if (vivo(ollamaAi)) ollamaAi.onGameStart().catch(e => logf('ollama gameStart failed:', e.message)); } catch (e) { logf('ollama gameStart failed:', e.message); }
  try {
    if (videoRecorder && videoRecorder.getState().replayEnabled) {
      const m = metaLookup(id);
      videoRecorder.startReplayBuffer({ gameName: (m && m.title) || id }).catch(e => logf('replay start failed:', e.message));
    }
  } catch (e) { logf('replay start failed:', e.message); }
}
/** Programa de vídeo (Stremio, Nuvio) aberto por Apps: só conta o tempo de uso. */
/** Controle como mouse num programa dos Apps: o aviso fica por cima da janela dele. */
function onPadMouse(on) {
  if (!achievementToast) return;
  achievementToast.push({ type: 'notification', title: t('Controle'), name: on ? t('Mouse ligado') : t('Mouse desligado'), description: on ? t('Esquerdo move, A clica, direito rola. L3 + R3 desliga.') : t('L3 + R3 liga de novo.') });
}
function onAppStart(id) { onAppEnd(); if (appUsage) { appOpen = String(id); appUsage.start(appOpen, 'programa'); } }
function onAppEnd() { if (appOpen) appUsage.stop(appOpen, 'programa'); appOpen = ''; }
/** O Orbitals foi para a bandeja: sem jogo aberto, ninguém mais alcança o vídeo do canto, então ele fecha. */
function onTray() { if (!sessionActive && vivo(webApps)) webApps.cornerDo({ action: 'close' }).catch(e => logf('vídeo no canto:', e.message)); }
function onGameTrack(id) {
  resetSessionCaptures();
  sessionActive = true;
  videoToCorner();
  allyCtx({ inGame: true }, 'jogo em andamento');
  if (bootCoord) bootCoord.setInGame(true);
  if (notifications) notifications.setInGame(true);
  if (autoArt) autoArt.setInGame(true);
  if (diagnostics) diagnostics.info('game.track', { id, ...metaLookup(id) });
  if (achievements) achievements.startSession(id).catch(e => { logf('achievements track:', e.message); if (diagnostics) diagnostics.error('achievement.track_error', e, { id }); });
  writeActiveSession(id);
  try { activity.onTrack(id); } catch (e) { logf('activity track failed:', e.message); }
  try { if (captures) captures.onGameStarted({ id, ...metaLookup(id) }); } catch (e) { logf('captures track start failed:', e.message); }
  try {
    if (discordHub) {
      const m = metaLookup(id);
      discordHub.onGameStart({ id, title: m.title || id, platform: resolvePlatformLabel(m) || 'PC' });
    }
  } catch (e) { logf('discord track failed:', e.message); }
  try { if (consoleBoot) consoleBoot.onGameStart(id).catch(e => logf('consoleBoot track failed:', e.message)); } catch (e) { logf('consoleBoot track failed:', e.message); }
  try { if (perfOverlay) perfOverlay.onGameStarted(); } catch (e) { logf('perfOverlay track failed:', e.message); }
  try {
    if (videoRecorder && videoRecorder.getState().replayEnabled) {
      const m = metaLookup(id);
      videoRecorder.startReplayBuffer({ gameName: (m && m.title) || id }).catch(e => logf('replay track start failed:', e.message));
    }
  } catch (e) { logf('replay track start failed:', e.message); }
}
// a janela do jogo ficou em tela cheia pela primeira vez: a partir daqui é tempo jogado (atualização e loader antes não)
function onGamePlaying(decision) {
  try { activity.onPlaying(Date.now(), { keepStart: !!(decision && decision.keepStart) }); } catch (e) { logf('activity playing failed:', e.message); }
}
function onGamePid(pid) {
  try { if (consoleBoot) consoleBoot.onGamePid(pid).catch(e => logf('consoleBoot pid failed:', e.message)); } catch (e) { logf('consoleBoot pid failed:', e.message); }
  try { if (perfOverlay) perfOverlay.raise(); } catch (e) { logf('perfOverlay pid failed:', e.message); }
  try { if (vivo(webApps)) webApps.cornerRaise(); } catch (e) { logf('vídeo no canto:', e.message); }
}
function onGameUndo() {
  resetSessionCaptures();
  sessionActive = false;
  allyCtx({ inGame: false }, 'jogo não abriu');
  if (bootCoord) bootCoord.setInGame(false);
  if (notifications) notifications.setInGame(false);
  if (autoArt) autoArt.setInGame(false);
  if (achievements) achievements.stop();
  clearActiveSession();
  try { activity.onUndo(); } catch (e) { logf('activity undo failed:', e.message); }
  try { if (captures) captures.onGameEnded(); } catch (e) { logf('captures end failed:', e.message); }
  try { if (discordHub) discordHub.onGameEnd(); } catch (e) { logf('discord undo failed:', e.message); }
  try { if (consoleBoot) consoleBoot.onGameEnd().catch(e => logf('consoleBoot undo failed:', e.message)); } catch (e) { logf('consoleBoot undo failed:', e.message); }
  try { if (videoRecorder) videoRecorder.stopReplayBuffer().catch(e => logf('replay undo stop failed:', e.message)); } catch (e) { logf('replay undo stop failed:', e.message); }
}
function assembleSessionSummary({
  rec,
  totalPlaytimeText,
  sessionsCount,
  sessionNumber,
  achievementsText,
  achUnlockedSession,
  achEarned,
  achTotal,
  capturesText,
  capturesCount,
  lastCaptureThumb,
  captureThumbs,
  saveSynced
}) {
  const meta = metaLookup(rec.id);
  const title = rec.title || meta.title || 'Jogo';
  const platformLabel = resolvePlatformLabel(meta, rec);
  // jogo de emulador tem "rom" como origem: a plataforma dele é a da estante (senão o resumo mostrava o Windows)
  const src = String((meta && meta.source) || '').toLowerCase();
  const platformId = (src && src !== 'rom' && src !== 'emulator') ? src : (meta && meta.systemId) || rec.systemId || '';
  const cover = coverLookup(rec.id);
  const hero = heroLookup(rec.id);
  const dur = rec.durationSec > 0 || !totalPlaytimeText ? formatSessionDuration(rec.durationSec) : '';
  return {
    gameId: rec.id || '',
    title,
    platformLabel,
    platformId,
    cover,
    hero,
    startedAt: Number(rec.startedAt) || 0,
    endedAt: Number(rec.endedAt) || 0,
    durationText: dur || '0m',
    totalPlaytimeText: totalPlaytimeText || dur || '0m',
    sessionsCount: Number(sessionsCount) || 0,
    sessionNumber: Number(sessionNumber || sessionsCount) || 0,
    achievementsText: achievementsText || '—',
    achUnlockedSession: achUnlockedSession != null ? Number(achUnlockedSession) : null,
    achEarned: achEarned != null ? Number(achEarned) : null,
    achTotal: achTotal != null ? Number(achTotal) : null,
    capturesText: String(capturesText != null ? capturesText : (Number(capturesCount) || 0)),
    capturesCount: Number(capturesCount) || 0,
    lastCaptureThumb: lastCaptureThumb || (captureThumbs && captureThumbs[0]) || '',
    captureThumbs: Array.isArray(captureThumbs) ? captureThumbs.slice(0, 3) : [],
    saveSynced: !!saveSynced,
    cloudSync: activity.cloudSyncStatus(rec, { hubLinked: !!(hubSync && hubSync.hasKey && hubSync.hasKey()) })
  };
}

function emitSessionSummary(rec, achResult, capSnap, peekResult, saveResult) {
  if (!notifications || !rec) return;
  const durationText = formatSessionDuration(rec.durationSec);
  const hasAch = !!(achResult && achResult.available);
  const achCount = hasAch ? Number(achResult.unlocked || 0) : 0;
  const achievementsText = hasAch
    ? String(achCount)
    : (achResult && Number(achResult.total) > 0 ? `${achResult.earned || 0}/${achResult.total}` : '—');
  let extraCaps = 0;
  const trackedFiles = (capSnap && capSnap.files) || new Set();
  for (const f of (peekResult && Array.isArray(peekResult.files) ? peekResult.files : [])) {
    const low = path.resolve(String(f)).toLowerCase();
    if (!trackedFiles.has(low)) extraCaps++;
  }
  const totalCaptures = ((capSnap && capSnap.count) || 0) + extraCaps;
  const capturesText = String(totalCaptures);
  const lastCaptureThumb = (capSnap && capSnap.lastThumb) || (peekResult && peekResult.latestThumb) || '';
  const saveSynced = !!(saveResult && saveResult.backedUp);
  const meta = metaLookup(rec.id);
  const title = rec.title || meta.title || 'Jogo';
  const cover = coverLookup(rec.id);
  let gameStats = null;
  try { gameStats = activity.byGame(rec.id); } catch (e) { logf('session stats lookup:', e.message); }
  const totalPlaytimeText = gameStats && gameStats.totalSec > 0 ? formatSessionDuration(gameStats.totalSec) : durationText;
  const sessionsCount = gameStats && gameStats.sessions ? gameStats.sessions : 1;
  const achUnlockedSession = hasAch ? achCount : null;
  const achEarned = achResult && Number.isFinite(Number(achResult.earned)) ? Number(achResult.earned) : null;
  const achTotal = achResult && Number.isFinite(Number(achResult.total)) ? Number(achResult.total) : null;
  const thumbSeen = new Set();
  const captureThumbs = [];
  for (const t of (capSnap && Array.isArray(capSnap.thumbs) ? capSnap.thumbs : [])) {
    if (t && !thumbSeen.has(t)) { thumbSeen.add(t); captureThumbs.push(t); }
  }
  for (const f of (peekResult && Array.isArray(peekResult.files) ? peekResult.files : [])) {
    const u = deps && deps.fileUrl ? deps.fileUrl(f) : '';
    if (u && !thumbSeen.has(u)) { thumbSeen.add(u); captureThumbs.push(u); }
    if (captureThumbs.length >= 3) break;
  }

  try {
    activity.updateSessionSummary(rec.id, rec.startedAt, {
      achUnlockedSession,
      achEarned,
      achTotal,
      capturesCount: totalCaptures,
      captureThumbs: captureThumbs.slice(0, 3),
      saveSynced
    });
  } catch (e) { logf('session summary persist failed:', e.message); }

  const summaryPayload = assembleSessionSummary({
    rec,
    totalPlaytimeText,
    sessionsCount,
    sessionNumber: sessionsCount,
    achievementsText,
    achUnlockedSession,
    achEarned,
    achTotal,
    capturesText,
    capturesCount: totalCaptures,
    lastCaptureThumb,
    captureThumbs: captureThumbs.slice(0, 3),
    saveSynced
  });

  const cfg = deps && deps.getCfg ? deps.getCfg() : null;
  const isConsole = !!(cfg && cfg.ui && cfg.ui.forkTheme === 'console');

  Promise.resolve(achievements ? achievements.list().then(r => r && r.settings).catch(() => null) : null).then(achSettings => {
    const toastSettings = achSettings || { toastPosition: 'bottom-right', toastStyle: 'card', toastScale: 100, toastSeconds: 6, toastSound: false };
    notifications.push({
      category: 'session',
      title: t('Sessão encerrada · {jogo}', { jogo: title }),
      body: t('Tempo: {tempo} · Conquistas: {conquistas} · Capturas: {capturas}', { tempo: durationText, conquistas: achievementsText, capturas: capturesText }),
      gameId: rec.id,
      icon: 'session',
      thumb: cover,
      showToast: !isConsole,
      toastPayload: {
        type: 'session-summary',
        game: { title, icon: cover },
        durationText,
        achievementsText,
        capturesText,
        settings: toastSettings
      },
      meta: {
        platformLabel: summaryPayload.platformLabel,
        durationText,
        achievementsText,
        capturesText,
        lastCaptureThumb,
        saveSynced,
        startedAt: rec.startedAt,
        endedAt: rec.endedAt
      },
      action: { type: 'open-session-summary', gameId: rec.id, startedAt: rec.startedAt, endedAt: rec.endedAt }
    });
    if (isConsole && !(notifications.getSummary().dnd)) {
      send('fork:sessionSummary', summaryPayload);
    }
  });
}
function onGameEnd() {
  const capSnap = {
    count: sessionCaptures.count,
    files: new Set(sessionCaptures.files),
    lastThumb: sessionCaptures.lastThumb,
    thumbs: sessionCaptures.thumbs.slice()
  };
  resetSessionCaptures();
  sessionActive = false;
  allyCtx({ inGame: false }, 'jogo fechou');
  if (bootCoord) bootCoord.setInGame(false);
  if (notifications) notifications.setInGame(false);
  if (autoArt) autoArt.setInGame(false);
  clearActiveSession();
  try { if (captures) captures.onGameEnded(); } catch (e) { logf('captures end failed:', e.message); }
  try { if (discordHub) discordHub.onGameEnd(); } catch (e) { logf('discord end failed:', e.message); }
  try { if (consoleBoot) consoleBoot.onGameEnd().catch(e => logf('consoleBoot end failed:', e.message)); } catch (e) { logf('consoleBoot end failed:', e.message); }
  try { if (vivo(ollamaAi)) ollamaAi.onGameEnd().catch(e => logf('ollama gameEnd failed:', e.message)); } catch (e) { logf('ollama gameEnd failed:', e.message); }
  try { if (videoRecorder) videoRecorder.stopReplayBuffer().catch(e => logf('replay end stop failed:', e.message)); } catch (e) { logf('replay end stop failed:', e.message); }
  let rec = null;
  try { rec = activity.onEnd(); } catch (e) { logf('activity end failed:', e.message); }
  if (rec) {
    const achPromise = achievements
      ? achievements.endSession().then(result => {
          send('fork:achievementSession', { session: rec, ...result });
          return result;
        }).catch(e => {
          logf('achievements end:', e.message);
          return null;
        })
      : Promise.resolve(null);
    const peekPromise = captures && captures.peekSessionCaptures
      ? captures.peekSessionCaptures(rec.startedAt).catch(e => {
          logf('captures peek:', e.message);
          return null;
        })
      : Promise.resolve(null);
    const saveMeta = metaLookup(rec.id);
    // [FORK] jogo retrô: o emulador já mandou as conquistas para o site; a lista daqui se atualiza sozinha
    if (achievements && raUsuario() && deps.ra.temConsole(rec.systemId)) setTimeout(() => achievements.refreshGame(rec.id).catch(e => logf('[fork:ra] depois de jogar:', e.message)), 5000).unref();
    const saveTitle = rec.title || saveMeta.title || 'Jogo';
    send('fork:saveVaultProgress', { running: true, title: saveTitle, auto: true });
    const savePromise = saveVault.maybeAutoBackupGame(rec.id, rec.systemId, deps.getCfg()).then(res => {
      send('fork:saveVaultProgress', { running: false, title: saveTitle, auto: true, ok: true, backedUp: !!(res && res.backedUp) });
      if (res && res.backedUp && notifications) {
        notifications.push({
          category: 'save',
          title: t('Memory Card sincronizado'),
          body: t('Backup automático de {jogo} concluído', { jogo: saveTitle }),
          gameId: rec.id,
          icon: 'save',
          thumb: coverLookup(rec.id),
          dedupeKey: `save:${rec.id}`,
          dedupeWindowMs: 3600000,
          action: { type: 'open-tool', tool: 'saves' }
        });
      }
      return res;
    }).catch(e => {
      send('fork:saveVaultProgress', { running: false, title: saveTitle, auto: true, ok: false, error: (e && e.message) || 'failed' });
      logf('auto-backup failed:', e.message);
      return null;
    });
    const saveFastPromise = raceTimeout(savePromise, 2200);
    Promise.all([achPromise, peekPromise, saveFastPromise]).then(([achResult, peekResult, saveResult]) => {
      emitSessionSummary(rec, achResult, capSnap, peekResult, saveResult);
    });
    send('fork:activityChanged', { session: rec });
  } else if (achievements) achievements.stop();
  try { if (hubSync) hubSync.onGameStopped(); } catch (e) { logf('hubSync gameStopped failed:', e.message); }
}

let saveVaultTimer = null;
let saveVaultInitTimer = null;

function isAnyGameRunningForSaveVault() {
  try {
    if (sessionActive) return true;
    const hm = deps && deps.homemenu;
    if (hm && typeof hm.getSession === 'function' && hm.getSession()) return true;
  } catch (e) { logf('saveVault active-game check:', e.message); }
  return false;
}

async function runSaveVaultAutoBatch({ reason = 'scheduled', force = false } = {}) {
  if (reason === 'scheduled' && isAnyGameRunningForSaveVault()) {
    logf('saveVault scheduled batch skipped: game is running');
    return { ok: true, skippedRunningGame: true, total: 0, backedUp: 0, skipped: 0, failed: 0 };
  }
  const shelves = lastShelves.length ? lastShelves : ((deps && deps.getLastLib && deps.getLastLib()) || []);
  const cfg = deps && deps.getCfg ? deps.getCfg() : null;
  return saveVault.runAutoBackupBatch({
    cfg,
    shelves,
    reason,
    force,
    shouldStop: () => reason === 'scheduled' && isAnyGameRunningForSaveVault(),
    onProgress: ev => {
      send('fork:saveVaultProgress', ev);
      if (!notifications || !ev) return;
      if (ev.phase === 'start') {
        notifications.push({
          category: 'save',
          title: t('Memory Card · backup iniciado'),
          body: t({ one: 'Fazendo backup automático de 1 jogo em segundo plano…', other: 'Fazendo backup automático de {n} jogos em segundo plano…' }, { n: ev.total || 1 }),
          icon: 'save',
          showToast: true,
          dedupeKey: 'mc:batch:start',
          dedupeWindowMs: 5000,
          action: { type: 'open-tool', tool: 'saves' }
        });
      } else if (ev.phase === 'done') {
        notifications.push({
          category: 'save',
          title: ev.failedCount > 0 ? t('Memory Card · backup concluído com avisos') : t('Memory Card · backup concluído'),
          body: ev.backedUpCount > 0
            ? t({ one: '1 jogo salvo com segurança no Memory Card.', other: '{n} jogos salvos com segurança no Memory Card.' }, { n: ev.backedUpCount })
            : t('Nenhum save precisou de backup.'),
          icon: 'save',
          showToast: true,
          dedupeKey: 'mc:batch:done',
          dedupeWindowMs: 5000,
          action: { type: 'open-tool', tool: 'saves' }
        });
      }
    }
  });
}

function scheduleSaveVaultAuto({ runInitial = false } = {}) {
  if (saveVaultTimer) { clearInterval(saveVaultTimer); saveVaultTimer = null; }
  if (saveVaultInitTimer) { clearTimeout(saveVaultInitTimer); saveVaultInitTimer = null; }
  saveVault.getSchedule().then(sched => {
    if (!sched || !sched.enabled) return;
    const ms = Math.max(15, Number(sched.intervalMin) || 60) * 60 * 1000;
    saveVaultTimer = setInterval(() => {
      runSaveVaultAutoBatch({ reason: 'scheduled', force: false }).catch(e => logf('saveVault scheduled batch error:', e.message));
    }, ms);
    if (saveVaultTimer && saveVaultTimer.unref) saveVaultTimer.unref();
    if (runInitial) {
      const elapsed = Date.now() - (Number(sched.lastRunAt) || 0);
      if (elapsed >= ms) {
        saveVaultInitTimer = setTimeout(() => {
          saveVaultInitTimer = null;
          runSaveVaultAutoBatch({ reason: 'scheduled', force: false }).catch(e => logf('saveVault initial batch error:', e.message));
        }, 90000);
        if (saveVaultInitTimer && saveVaultInitTimer.unref) saveVaultInitTimer.unref();
      }
    }
  }).catch(e => logf('scheduleSaveVaultAuto failed:', e.message));
}

// capture folders, copies of local games' cover.jpg (never the monitored folders themselves: a games
// drive like D: would make the whole drive readable by the page), and downloaded news images
function extraRoots() {
  const out = captures ? captures.getAllowedRoots() : [];
  if (achievements) out.push(achievements.artDir);
  if (coverDir) out.push(coverDir);
  if (achSoundsDir) out.push(achSoundsDir);
  if (news.imageDir()) out.push(news.imageDir());
  if (newsReader && newsReader.dir) out.push(newsReader.dir);
  if (collections) out.push(collections.artDir);
  if (gameManuals && gameManuals.dir) out.push(gameManuals.dir);
  if (gameNotes && gameNotes.mediaDir) out.push(gameNotes.mediaDir);
  if (autoArt && autoArt.dir) out.push(autoArt.dir);
  if (exeIcons && exeIcons.dir) out.push(exeIcons.dir);
  if (recomp && recomp.coverDir) out.push(recomp.coverDir); // the RecompLauncher catalog covers
  if (quiver && quiver.coverDir) out.push(quiver.coverDir); // the Quiver Launcher catalog covers
  if (quiex && typeof quiex.artRoots === 'function') out.push(...quiex.artRoots()); // the Quiex Launcher artwork folders
  if (repackHub && repackHub.imageDir) out.push(repackHub.imageDir); // cached FitGirl/SkidRow covers via bsfile://
  return out;
}
// cover.jpg / folder.jpg next to a local game: answered from a cache so buildLibrary never touches the
// disk; unknown folders are looked at in the background and the shelf refreshes once if any is found
const COVER_NAMES = ['cover.jpg', 'cover.png', 'cover.webp', 'poster.jpg', 'poster.png', 'folder.jpg', 'boxart.jpg', 'boxart.png'];
const coverCache = new Map();
let coverDir = null; // <userData>/local-covers: the only place local covers are served from
let achSoundsDir = null; // <userData>/achievement-sounds: custom audio files for achievement tiers
let coverQueue = [];
let coverTimer = null;
function localFolderCover(dir) {
  if (!dir) return null;
  const key = String(dir).toLowerCase();
  if (coverCache.has(key)) return coverCache.get(key);
  coverCache.set(key, null);
  coverQueue.push(dir);
  if (!coverTimer) coverTimer = setTimeout(probeCovers, 300);
  return null;
}
async function probeCovers() {
  const dirs = coverQueue;
  coverQueue = [];
  let found = 0;
  await fsx.mapLimit(dirs, 6, async dir => {
    let names;
    try { names = await fsp.readdir(dir); } catch { return; }
    const low = new Map(names.map(n => [n.toLowerCase(), n]));
    const hit = COVER_NAMES.find(n => low.has(n));
    if (!hit || !coverDir) return;
    const src = path.join(dir, low.get(hit));
    const st = await fsx.statOrNull(src);
    if (!st || !st.isFile() || st.size > 20 * 1024 * 1024) return;
    // a copy named after the folder + file date: a changed cover gets a new copy
    const key = crypto.createHash('sha1').update(String(dir).toLowerCase() + '|' + Math.floor(st.mtimeMs)).digest('hex').slice(0, 20);
    const dest = path.join(coverDir, key + path.extname(hit));
    try {
      if (!(await fsx.exists(dest))) { await fsp.mkdir(coverDir, { recursive: true }); await fsp.copyFile(src, dest); }
      coverCache.set(String(dir).toLowerCase(), dest);
      found++;
    } catch (e) { logf('local cover copy failed:', src, e.message); }
  });
  coverTimer = null;
  if (coverQueue.length) coverTimer = setTimeout(probeCovers, 300);
  if (found) { deps.onLocalLibraryChanged(); send('library:changed', { localLib: 1, covers: found }); }
}

// [FORK] chamado por buildLibrary (main.js) antes e depois de ler cada console
const libraryScanStep = (def, shelf) => { if (libScan) libScan.step(def, shelf); };
const webShelfEntries = () => (webGames ? webGames.entries() : []);
const quiexShelfEntries = () => (quiex ? quiex.entries() : []);
const localShelfEntries = () => (localLib ? localLib.getShelfEntries() : []);
// RecompLauncher's games, minus the ones another source (Quiver, added by hand) already shows: the program is the key
// o ícone de um jogo local, da memória: o buildLibrary chama jogo a jogo e nunca espera o disco
const localShelfIcon = g => (exeIcons ? exeIcons.shelfIcon(g) : null);
const recompShelfEntries = (existing = []) => {
  const fromLauncher = recomp ? recomp.entries(existing) : [];
  const fromQuiver = quiver ? quiver.entries([...existing, ...fromLauncher]) : [];
  return fromLauncher.concat(fromQuiver, recompManual ? recompManual.entries([...existing, ...fromLauncher, ...fromQuiver]) : []);
};
// the cover from RecompLauncher / Quiver catalog (P5), from memory: buildLibrary asks game by game
let musicUserAt = 0; // última vez que a pessoa usou os botões de música do Orbitals
const recompCover = id => (recomp && recomp.coverFor(id)) || (quiver && quiver.coverFor(id)) || null;
// capa automática de um jogo de PC (pc-auto-art), da memória: o buildLibrary chama jogo a jogo
const autoCover = id => (autoArt ? autoArt.coverFor(id) : null);
const autoHero = id => (autoArt ? autoArt.heroFor(id) : null);
// [FORK] CONSOLE-AJUSTES 4: ícone ou fundo escolhido na busca de imagens (<userData>/fork-game-art), jogo a jogo no buildLibrary
let artDataDir = null;
const gameArt = (id, kind) => gameArtFile(artDataDir, id, kind);
const localGamesCount = () => (localLib ? localLib.gamesCount() : 0);
const guideConfig = () => (guide ? guide.getConfig() : {});

// ---------- the in-game Guide's view of the library ----------

async function guideHubContext() {
  const shelves = lastShelves.length ? lastShelves : (deps.getLastLib() || []);
  const byId = new Map();
  const byTitle = new Map();
  for (const sh of shelves) {
    if (!sh || sh.id === 'home') continue;
    for (const g of sh.games || []) {
      if (!g || !g.id) continue;
      const entry = { id: g.id, title: g.title || g.id, systemName: sh.name || sh.id || 'Jogo', cover: (g.art && (g.art.front || g.art.hero || g.art.icon)) || '' };
      byId.set(g.id, entry);
      if (g.title) byTitle.set(String(g.title).trim().toLowerCase(), entry);
    }
  }
  const hist = deps.loadHistory() || {};
  const candidates = [];
  const seen = new Set();
  for (const [id, h] of Object.entries(hist)) {
    if (!h || !h.last || !byId.has(id)) continue;
    seen.add(id);
    candidates.push({ ...byId.get(id), last: +h.last || 0 });
  }
  try {
    const ov = activity.richOverview({ days: 30 });
    for (const s of (ov && ov.recentSessions) || []) {
      const m = (s.id && byId.get(s.id)) || (s.title && byTitle.get(String(s.title).trim().toLowerCase()));
      if (m && !seen.has(m.id)) { seen.add(m.id); candidates.push({ ...m, last: s.startedAt || 0 }); }
    }
  } catch (e) { logf('guide recent sessions failed:', e.message); }
  candidates.sort((a, b) => (b.last || 0) - (a.last || 0));

  let recentCaptures = [];
  try { if (captures) recentCaptures = await captures.recentForGuide(24); } catch (e) { logf('guide captures failed:', e.message); }
  const cfg = deps.getCfg();
  const w = deps.getWin();
  const updSt = updater ? updater.getState() : null;
  healAllyKeys('Guia aberto');
  return {
    recentGames: candidates.slice(0, 5),
    recentCaptures,
    pads: deps.padwatch.getConnectedPads ? deps.padwatch.getConnectedPads() : [],
    activeLayout: (cfg && cfg.ui && cfg.ui.layoutMode) || 'shelf3d',
    activeTheme: (cfg && cfg.ui && cfg.ui.forkTheme) || 'padrao',
    isFullscreen: !!(w && w.isFullScreen()),
    ally: ally ? ally.getState() : null, // (ALLY-MODO-CONTROLE fatia 3) modo dos analógicos no Guia
    updateInfo: updSt ? {
      currentVersion: updSt.currentVersion,
      latestVersion: updSt.latestVersion,
      hasUpdate: !!updSt.hasUpdate
    } : null
  };
}

// ---------- IPC ----------

function registerIpc() {
  const { shell } = deps;
  // every fork channel is timed by the freeze tracker (docs/TRAVADAS-PLAN.md slice 1)
  const handle = (channel, fn) => deps.handle(channel, freezeTracker ? freezeTracker.wrap(channel, fn) : fn);
  handle('fork:achievements:list', async o => {
    const res = await achievements.list(obj(o));
    if (!achievementsAutoSynced && res && res.count < 15 && lastShelves.length) {
      maybePopulateAchievements().catch(() => {});
    }
    return res;
  });
  handle('fork:achievements:game', o => achievements.game(str(obj(o).id, 300), obj(obj(o).options)));
  handle('fork:achievements:summaryMap', () => achievements.summaryMap());
  handle('fork:achievements:settings', o => achievements.saveSettings(obj(o)));
  handle('fork:achievements:refresh', o => achievements.refreshGame(str(obj(o).id, 300)));
  handle('fork:achievements:sync', () => { if (raListas) raListas.agendar(0); return achievements.syncLibrary(); });
  // [FORK] RetroAchievements: a chave entra aqui e não volta
  handle('fork:ra:estado', () => raContas.estado());
  handle('fork:ra:salvar', o => raContas.salvar({ user: str(obj(o).user, 100), key: str(obj(o).key, 200) }));
  handle('fork:ra:importar', async o => {
    if (obj(o).escolher) {
      const dir = await pickFolder(t('Onde está o Playnite?'));
      return dir ? raContas.importar([dir]) : { ok: false, canceled: true };
    }
    const pn = playnite.detectPlaynite();
    return raContas.importar(await require('./ra-contas').pastasDoPlaynite(pn && pn.rootPath));
  });
  handle('fork:achievements:import', async o => {
    if (!obj(o).pickFile) return achievements.importPlaynite();
    const choice = await deps.openDialog(deps.getWin() || undefined, { title: 'Selecione achievement_cache.db do Playnite Achievements', properties: ['openFile'], filters: [{ name: 'Banco de conquistas', extensions: ['db'] }] });
    if (!choice || choice.canceled || !choice.filePaths || !choice.filePaths[0]) return { canceled: true };
    return achievements.importPlaynite(choice.filePaths[0]);
  });
  // [FORK] Prévia e som por troféu (docs/GUIA-NOTIFICACOES-PLAN.md). Aceita as faixas antigas por compatibilidade.
  const LEGACY_PREVIEW = { common: 'bronze', uncommon: 'silver', rare: 'gold', ultra: 'gold', complete: 'platinum' };
  const PREVIEW_ACH = {
    bronze: { name: 'Primeiro voo', description: 'Conclua a missão de treinamento.', rarity: 61.2 },
    silver: { name: 'Esquadrão completo', description: 'Recrute os quatro pilotos antes do capítulo 5.', rarity: 24.7 },
    gold: { name: 'Ás dos céus', description: 'Derrube 50 inimigos em uma única missão sem sofrer dano.', rarity: 8.4 }
  };
  handle('fork:achievements:preview', async o => {
    o = obj(o);
    const { settings } = await achievements.list();
    const raw = str(o.type, 20);
    const trophy = ACH_TROPHIES.includes(raw) ? raw : (LEGACY_PREVIEW[raw] || 'bronze');
    // A tela do console manda as opções que ainda estão sendo ajustadas; passam pelo mesmo cleanSettings do disco.
    const merged = o.settings && typeof o.settings === 'object' ? cleanAchievementSettings({ ...settings, ...o.settings }) : settings;
    achievementToast.push({
      type: trophy === 'platinum' ? 'complete' : 'unlock',
      game: { title: 'Prévia de conquistas', total: 48 },
      achievement: trophy === 'platinum' ? {} : PREVIEW_ACH[trophy],
      settings: { ...merged, toastEnabled: true }
    });
    return { ok: true };
  });
  handle('fork:achievements:pickSound', async o => {
    const raw = str(obj(o).tier, 24);
    const trophy = ACH_TROPHIES.includes(raw) ? raw : LEGACY_PREVIEW[raw];
    if (!trophy) return { ok: false, error: t('Troféu inválido.') };
    const choice = await deps.openDialog(deps.getWin() || undefined, {
      title: t('Selecionar som da conquista'),
      properties: ['openFile'],
      filters: [{ name: t('Áudio'), extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a'] }]
    });
    if (!choice || choice.canceled || !choice.filePaths || !choice.filePaths[0]) return { canceled: true };
    const src = choice.filePaths[0];
    const ext = path.extname(src).toLowerCase();
    if (!['.wav', '.mp3', '.ogg', '.flac', '.m4a'].includes(ext)) return { ok: false, error: t('Formato de áudio não suportado.') };
    if (!achSoundsDir) return { ok: false, error: t('Pasta de sons não inicializada.') };
    await fsp.mkdir(achSoundsDir, { recursive: true });
    const dest = path.join(achSoundsDir, `${trophy}_${Date.now()}${ext}`);
    await fsp.copyFile(src, dest);
    deps.invalidateRoots();
    const cur = await achievements.getSettings();
    return achievements.saveSettings({ trophySounds: { ...((cur && cur.trophySounds) || {}), [trophy]: deps.fileUrl(dest) } });
  });
  const curShelves = () => (lastShelves.length ? lastShelves : ((deps.getLastLib && deps.getLastLib()) || []));
  const vaultList = force => saveVault.listAll(deps.getCfg(), curShelves(), { force: !!force });

  // activity
  handle('fork:activity:summary', () => activity.summary());
  handle('fork:activity:includeInCloud', o => {
    o = obj(o);
    const gid = str(o.gameId, 1024).trim();
    const st = Math.round(Number(o.startedAt) || 0);
    const include = o.include !== false;
    if (!gid || st <= 0) throw new Error('Sessão inválida.');
    const updated = activity.setSessionCloudInclude(gid, st, include);
    if (!updated) throw new Error('Sessão não encontrada.');
    const hubLinked = !!(hubSync && hubSync.hasKey && hubSync.hasKey());
    if (include && hubLinked && typeof hubSync.syncNow === 'function') {
      Promise.resolve(hubSync.syncNow({ full: false, origin: 'manual' })).catch(e => logf('short-session cloud sync failed:', e.message));
    }
    return {
      ok: true,
      includeInCloud: !!updated.includeInCloud,
      cloudSync: activity.cloudSyncStatus(updated, { hubLinked }),
      syncTriggered: !!(include && hubLinked)
    };
  });
  handle('fork:activity:sessionSummary', async o => {
    o = obj(o);
    const inMeta = obj(o.meta);
    const gid = str(o.gameId, 1024).trim();
    const inStart = Math.round(Number(o.startedAt || inMeta.startedAt) || 0);
    const inEnd = Math.round(Number(o.endedAt || inMeta.endedAt) || 0);
    const found = activity.findSession({ gameId: gid, startedAt: inStart, endedAt: inEnd });
    const metaHint = gid ? metaLookup(gid) : {};
    const rec = found ? { ...found.session } : {
      id: gid,
      title: str(o.title, 200).trim() || metaHint.title || (gid ? activity.inferTitleFromId(gid) : 'Jogo'),
      systemId: str(o.systemId, 32).trim() || metaHint.systemId || (gid ? activity.inferSystemFromId(gid) : 'pc'),
      startedAt: inStart,
      endedAt: inEnd || inStart,
      durationSec: Math.max(0, Math.round(Number(o.durationSec) || 0))
    };

    const stored = rec.summary || null;
    const gameStats = rec.id ? activity.byGame(rec.id) : null;
    const totalSec = (gameStats && gameStats.totalSec) || (found && found.totalSec) || rec.durationSec || 0;
    const totalPlaytimeText = totalSec > 0 ? formatSessionDuration(totalSec) : formatSessionDuration(rec.durationSec);
    const sessionsCount = (gameStats && gameStats.sessions) || (found && found.totalSessions) || 1;
    const sessionNumber = (found && found.sessionNumber) || sessionsCount;

    const startMs = Number(rec.startedAt) || 0;
    const endMs = Number(rec.endedAt) || (startMs + (Number(rec.durationSec) || 0) * 1000);

    let achUnlockedSession = stored && stored.achUnlockedSession !== undefined ? stored.achUnlockedSession : null;
    let achEarned = stored && stored.achEarned !== undefined ? stored.achEarned : null;
    let achTotal = stored && stored.achTotal !== undefined ? stored.achTotal : null;
    let achievementsText = inMeta.achievementsText ? str(inMeta.achievementsText, 120) : '—';

    if (achievements && rec.id) {
      const achGame = await achievements.game(rec.id).catch(e => { logf('sessionSummary ach lookup:', e.message); return null; });
      if (achGame && Number(achGame.total) > 0) {
        if (achEarned == null) achEarned = Number(achGame.earned || 0);
        if (achTotal == null) achTotal = Number(achGame.total || 0);
        if (achUnlockedSession == null && startMs > 0 && Array.isArray(achGame.achievements)) {
          let unlockedInWindow = 0;
          for (const a of achGame.achievements) {
            const ut = Number(a && a.unlockedAt) || 0;
            if (a && a.unlocked && ut >= startMs - 60000 && ut <= endMs + 120000) unlockedInWindow++;
          }
          achUnlockedSession = unlockedInWindow;
        }
      }
    }
    if (achUnlockedSession != null) achievementsText = String(achUnlockedSession);
    else if (achTotal != null && achTotal > 0) achievementsText = `${achEarned || 0}/${achTotal}`;

    let capturesCount = stored && stored.capturesCount != null ? Number(stored.capturesCount) : 0;
    let captureThumbs = stored && Array.isArray(stored.captureThumbs) ? stored.captureThumbs.slice(0, 3) : [];
    const lookupTitle = rec.title || (metaLookup(rec.id).title) || '';

    if (!stored && captures && captures.listGallery && lookupTitle && startMs > 0) {
      const gal = await captures.listGallery({ gameTitle: lookupTitle, pageSize: 120 }).catch(e => { logf('sessionSummary caps lookup:', e.message); return null; });
      const items = (gal && Array.isArray(gal.items)) ? gal.items : [];
      const inWindow = items.filter(it => {
        const mt = Number(it && it.mtimeMs) || 0;
        return mt >= startMs - 120000 && mt <= endMs + 180000;
      });
      if (inWindow.length) {
        capturesCount = inWindow.length;
        captureThumbs = inWindow.map(it => it.thumbUrl || it.url).filter(Boolean).slice(0, 3);
      }
    }
    if (capturesCount === 0 && inMeta.capturesText != null) {
      const parsedCount = Number(inMeta.capturesText);
      if (Number.isFinite(parsedCount) && parsedCount > 0) capturesCount = parsedCount;
    }
    const lastCaptureThumb = captureThumbs[0] || (inMeta.lastCaptureThumb ? str(inMeta.lastCaptureThumb, 512) : '');
    if (!captureThumbs.length && lastCaptureThumb) captureThumbs = [lastCaptureThumb];

    const saveSynced = stored && typeof stored.saveSynced === 'boolean'
      ? stored.saveSynced
      : !!(inMeta && inMeta.saveSynced);

    const payload = assembleSessionSummary({
      rec,
      totalPlaytimeText,
      sessionsCount,
      sessionNumber,
      achievementsText,
      achUnlockedSession,
      achEarned,
      achTotal,
      capturesText: inMeta.capturesText && capturesCount === 0 ? str(inMeta.capturesText, 60) : String(capturesCount),
      capturesCount,
      lastCaptureThumb,
      captureThumbs,
      saveSynced
    });
    if (!rec.durationSec && inMeta.durationText) payload.durationText = str(inMeta.durationText, 120);
    if (!payload.platformLabel && inMeta.platformLabel) payload.platformLabel = str(inMeta.platformLabel, 120);
    const deviceName = found ? activity.deviceNameFor(rec) : ''; // DISPOSITIVOS-PLAN D4: "Jogado em"
    if (deviceName) payload.deviceName = deviceName;
    return payload;
  });
  handle('fork:activity:byPlatform', () => activity.byPlatform());
  handle('fork:activity:byGame', o => activity.byGame(str(obj(o).id), Math.min(500, Math.max(1, Number(obj(o).limit) || 50)))); // [FORK] limit: o destaque do Início pede mais para os 14 dias
  handle('fork:activity:mostPlayed', o => activity.mostPlayed(str(obj(o).systemId, 32) || null));
  handle('fork:activity:timeline', o => activity.timeline(obj(o)));
  handle('fork:activity:apps', () => appUsage.summary());
  handle('fork:activity:appTrack', o => {
    const p = obj(o), id = str(p.id, 24);
    if (!['music', 'discord', 'files'].includes(id)) return { ok: false };
    if (appUsage) { if (p.on) appUsage.start(id, 'desktop'); else appUsage.stop(id, 'desktop'); }
    return { ok: true };
  });
  handle('fork:activity:rich', o => activity.richOverview(obj(o)));
  handle('fork:activity:retrospective', o => activity.retrospective(obj(o)));
  handle('fork:activity:allGames', () => activity.allGamesStats());
  handle('fork:activity:clear', () => {
    const res = activity.clearAll();
    send('fork:activityChanged', { cleared: 1 });
    return res;
  });
  handle('fork:activity:detectPlaynite', () => playnite.detectPlaynite());
  handle('fork:activity:importPlaynite', async o => {
    o = obj(o);
    let playniteDir = '';
    if (o.pickFolder) {
      playniteDir = await pickFolder('Selecione a pasta raiz do Playnite (ex.: Downloads\\Playnite) ou a pasta GameActivity');
      if (!playniteDir) return { ok: false, canceled: true };
    }
    const res = await playnite.importFromPlaynite({ playniteDir, shelves: lastShelves });
    if (!res.ok) return res;
    const merged = activity.mergeSessions(res.sessions);
    logf('Playnite activity import:', merged.added, 'added,', merged.skipped, 'skipped (GA files:', res.gaFilesRead, ', DB fallback:', res.dbFallbackGames, ')');
    send('fork:activityChanged', { imported: merged.added });
    return { ok: true, playnitePath: res.playnitePath, gaFilesRead: res.gaFilesRead, dbFallbackGames: res.dbFallbackGames, dbSkippedReason: res.dbSkippedReason || '', ...merged };
  });

  // platform metadata
  handle('fork:platformMeta:get', () => platformMeta.getAll());
  handle('fork:platformMeta:save', o => platformMeta.saveOverride(str(obj(o).systemId, 32), obj(obj(o).patch)));
  handle('fork:platformMeta:pickImage', async o => {
    const systemId = str(obj(o).systemId, 32);
    const slot = str(obj(o).slot, 16);
    const labels = { card: t('Capa da plataforma'), hardware: t('Imagem do console/hardware'), bg: t('Imagem de fundo da plataforma') };
    const r = await deps.openDialog(deps.getWin() || undefined, {
      title: t('Escolher {o_que} ({sistema})', { o_que: labels[slot] || t('imagem'), sistema: systemId }),
      properties: ['openFile'],
      filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }]
    });
    if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, ...await platformMeta.setArtImage(systemId, slot, r.filePaths[0]) };
  });
  handle('fork:platformMeta:clearImage', async o => ({ ok: true, ...await platformMeta.clearArtImage(str(obj(o).systemId, 32), str(obj(o).slot, 16)) }));
  handle('fork:platformMeta:openArtDir', () => {
    const d = platformMeta.getArtDir();
    if (d) shell.openPath(d);
    return { ok: !!d, dir: d };
  });

  // news
  // busca de imagens: só a pedido da pessoa; a escolha volta por id de resultado, nunca URL nem caminho
  const imgOff = { ok: false, error: t('Busca de imagens indisponível.') };
  handle('fork:imgsearch:search', o => (imageSearch ? imageSearch.search(String(obj(o).id || '').slice(0, 300), String(obj(o).term || '').slice(0, 200), String(obj(o).kind || '')) : imgOff));
  handle('fork:imgsearch:page', o => (imageSearch ? imageSearch.page(Math.max(0, Math.min(5, Math.floor(+obj(o).page || 0)))) : imgOff));
  handle('fork:imgsearch:choose', o => (imageSearch ? imageSearch.choose(String(obj(o).id || '').slice(0, 40)) : imgOff));
  handle('fork:art:chooseLocal', async o => {
    if (!imageSearch || !deps.openDialog) return imgOff;
    const id = String(obj(o).id || '').slice(0, 300);
    const kind = String(obj(o).kind || '');
    if (!id || (kind !== 'hero' && kind !== 'icon')) return { ok: false, error: 'Tipo de arte inválido.' };
    const win = deps.getWin && deps.getWin();
    const r = await deps.openDialog(win && !win.isDestroyed() ? win : undefined, {
      title: kind === 'hero' ? t('Escolher um fundo') : t('Escolher um ícone'),
      properties: ['openFile'],
      filters: [{ name: t('Imagens'), extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
    });
    if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return { ok: false, canceled: true };
    return imageSearch.saveLocalArt(id, kind, r.filePaths[0]);
  });
  handle('fork:news:article', o => (newsReader ? newsReader.read(String(obj(o).id || '').slice(0, 600)) : { ok: false, reason: 'off', error: t('Leitura indisponível.') }));
  handle('fork:news:get', o => {
    const cfg = deps.getCfg();
    return news.getNews({ force: !!obj(o).force, shelves: lastShelves, activityStats: activity.allGamesStats(), favorites: (cfg && cfg.ui && cfg.ui.favorites) || [] });
  });

  // collections
  handle('fork:collections:list', () => collections.list({ shelves: curShelves() }));
  handle('fork:collections:save', o => collections.save(obj(o), { shelves: curShelves() }));
  handle('fork:collections:delete', o => collections.remove({ id: str(obj(o).id, 64), shelves: curShelves() }));
  handle('fork:collections:pickCover', o => collections.pickCover({ id: str(obj(o).id, 64), shelves: curShelves() }));
  handle('fork:collections:clearCover', o => collections.clearCover({ id: str(obj(o).id, 64), shelves: curShelves() }));
  handle('fork:collections:toggleGame', o => collections.toggleGame({ id: str(obj(o).id, 64), gameId: str(obj(o).gameId, 300), shelves: curShelves() }));
  handle('fork:collections:dismissSuggestion', o => collections.dismissSuggestion({ key: str(obj(o).key, 120), shelves: curShelves() }));

  // game notes (Desktop)
  handle('fork:notes:listAll', () => gameNotes ? gameNotes.listAll() : { games: [], totalNotes: 0 });
  handle('fork:notes:byGame', o => gameNotes ? gameNotes.listByGame(str(obj(o).gameId, 512)) : { gameId: '', notes: [] });
  handle('fork:notes:save', o => {
    if (!gameNotes) throw new Error('Anotações indisponíveis.');
    o = obj(o);
    return gameNotes.saveNote({
      gameId: str(o.gameId, 512),
      title: str(o.title, 160),
      systemId: str(o.systemId, 32),
      note: obj(o.note)
    });
  });
  handle('fork:notes:delete', o => {
    if (!gameNotes) return { ok: false, notes: [] };
    o = obj(o);
    return gameNotes.deleteNote({ gameId: str(o.gameId, 512), noteId: str(o.noteId, 64) });
  });
  // [FORK] Sincronizar anotações com o Orbitals Web agora (Desktop e Guia); exige o aparelho vinculado
  const notesSyncNow = async () => {
    if (!gameNotes) throw new Error('Anotações indisponíveis.');
    if (!hubSync || !hubSync.hasKey()) throw new Error('Entre na sua conta do Orbitals para sincronizar as anotações.');
    return gameNotes.syncWithCloud(gravar => hubSync.notasExchange(gravar), { conta: hubSync.contaId() });
  };
  handle('fork:notes:sync', () => notesSyncNow());
  handle('guide:notes', o => gameNotes ? gameNotes.listForGame({ gameId: str(obj(o).gameId, 512), title: str(obj(o).title, 200) }) : { notes: [] });
  handle('guide:notesSync', async o => {
    const r = await notesSyncNow();
    return { ...r, ...(gameNotes ? await gameNotes.listForGame({ gameId: str(obj(o).gameId, 512), title: str(obj(o).title, 200) }) : {}) };
  });
  handle('fork:notes:pickImages', o => {
    if (!gameNotes) return { ok: false, canceled: true, images: [] };
    o = obj(o);
    return gameNotes.pickImages({ gameId: str(o.gameId, 512), currentCount: Number(o.currentCount) || 0 });
  });

  // save vault (Memory Card)
  handle('fork:savevault:list', o => vaultList(!!obj(o).force));
  handle('fork:savevault:getSchedule', () => saveVault.getSchedule());
  handle('fork:savevault:setSchedule', async o => {
    const sched = await saveVault.setSchedule(obj(o));
    scheduleSaveVaultAuto();
    return sched;
  });
  handle('fork:savevault:runAutoBatch', async o => {
    const res = await runSaveVaultAutoBatch({ reason: 'manual', force: !!obj(o).force });
    return { ...res, list: await vaultList(false), schedule: await saveVault.getSchedule() };
  });
  handle('fork:savevault:pickAndRegister', async o => {
    o = obj(o);
    if (!o.id) throw new Error(t('Jogo não informado.'));
    const dir = await pickFolder(`Selecione a pasta de saves de ${str(o.title, 160) || 'seu jogo'}`);
    if (!dir) return { ok: false, canceled: true };
    const entry = await saveVault.registerEntry({ id: str(o.id), systemId: str(o.systemId, 32), title: str(o.title, 160), savePath: dir, autoBackup: !!o.autoBackup });
    return { ok: true, entry, list: await vaultList(false) };
  });
  handle('fork:savevault:autoAllDetected', async () => ({ enabled: await saveVault.enableAutoForDetected(deps.getCfg(), curShelves()) })); // onboarding D8
  handle('fork:savevault:toggleAuto', async o => ({ ok: await saveVault.toggleAutoBackup(str(obj(o).id), !!obj(o).enabled, deps.getCfg(), curShelves()), list: await vaultList(false) }));
  handle('fork:savevault:togglePlatformAuto', async o => ({ ok: await saveVault.togglePlatformAuto(str(obj(o).systemId, 32), !!obj(o).enabled), list: await vaultList(false) }));
  handle('fork:savevault:updateMeta', async o => {
    o = obj(o);
    const patch = { zipPath: str(o.zipPath) };
    if (o.note !== undefined) patch.note = str(o.note, 120);
    if (o.pinned !== undefined) patch.pinned = !!o.pinned;
    const res = await saveVault.updateSnapshotMeta(patch);
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:backup', async o => {
    o = obj(o);
    const res = await saveVault.backupNow({ id: str(o.id), systemId: str(o.systemId, 32), title: str(o.title, 160), savePath: str(o.savePath), note: str(o.note, 120), cfg: deps.getCfg(), shelves: curShelves() });
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:restore', async o => {
    const res = await saveVault.restoreSnapshot({ id: str(obj(o).id), zipPath: str(obj(o).zipPath), cfg: deps.getCfg(), shelves: curShelves() }, p => shell.trashItem(p));
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:delete', async o => {
    o = obj(o);
    const res = await saveVault.deleteSnapshot({ zipPath: str(o.zipPath), entryId: str(o.entryId), title: str(o.title, 160), systemId: str(o.systemId, 32) });
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:restoreTrash', async o => {
    const res = await saveVault.restoreFromTrash({ trashId: str(obj(o).trashId, 120) });
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:purgeTrash', async o => {
    const res = await saveVault.purgeTrashItem({ trashId: str(obj(o).trashId, 120) });
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:emptyTrash', async () => {
    const res = await saveVault.emptyTrash();
    return { ...res, list: await vaultList(false) };
  });
  handle('fork:savevault:openPath', async o => {
    const target = str(obj(o).target);
    if (!(await saveVault.isOpenable(target, deps.getCfg(), curShelves()))) throw new Error(t('Pasta não permitida.'));
    await openSafely(target);
    return { ok: true };
  });

  // captures
  handle('fork:captures:getConfig', () => captures.getConfig());
  handle('fork:captures:saveConfig', async patch => {
    const saved = await captures.saveConfig(obj(patch));
    deps.invalidateRoots();
    return { ok: true, config: saved };
  });
  handle('fork:video:getConfig', () => (videoRecorder ? videoRecorder.getConfig() : {}));
  handle('fork:video:saveConfig', async patch => {
    if (!videoRecorder) return { ok: false, error: t('Gravador indisponível.') };
    const saved = await videoRecorder.saveConfig(obj(patch));
    return { ok: true, config: saved };
  });
  handle('fork:captures:pickFolder', async o => {
    const dir = await pickFolder(str(obj(o).title, 200) || 'Selecionar pasta de capturas');
    return dir ? { ok: true, path: dir } : { ok: false, canceled: true };
  });
  handle('fork:captures:organizeNow', () => captures.organizeNow());
  handle('fork:captures:captureNow', () => captures.captureNow('manual'));
  handle('fork:captures:gallery', o => captures.listGallery(obj(o)));
  handle('fork:captures:delete', o => captures.deleteCapture(str(obj(o).filePath)));
  handle('fork:captures:logs', async () => ({ ok: true, lines: await captures.readRecentLogs(80) }));
  handle('fork:captures:openPath', async o => {
    const target = str(obj(o).target);
    if (!captures.getAllowedRoots().some(r => isSameOrInside(target, r))) throw new Error(t('Pasta fora das pastas de capturas.'));
    await openSafely(target);
    return { ok: true };
  });

  // local library
  handle('fork:local:installBytes', id => localLib.installBytes(id));
  handle('fork:local:state', () => localLib.getSummaryState());
  handle('fork:local:addFolder', async () => {
    const dir = await pickFolder(t('Adicionar pasta monitorada de Jogos Locais'));
    if (!dir) return { ok: false, canceled: true };
    try {
      const state = await localLib.addFolder(dir);
      if (localWatch) localWatch.refresh();
      return { ok: true, state };
    } catch (e) {
      // a dangerous folder (whole disk, Windows, Program Files...): the reason goes back to the screen
      if (e && e.code === 'DANGEROUS_FOLDER') return { ok: false, error: e.message };
      throw e;
    }
  });
  handle('fork:local:removeFolder', async o => {
    const state = await localLib.removeFolder(str(obj(o).folder));
    if (localWatch) localWatch.refresh();
    return { ok: true, state };
  });
  handle('fork:local:setConfig', async patch => ({ ok: true, state: await localLib.setConfig(obj(patch)) }));
  handle('fork:local:applyDriveTags', () => localLib.applyDriveTagsToAll());
  handle('fork:local:scan', () => localLib.scanNow());
  handle('fork:local:found', () => localLib.getLastFound());
  handle('fork:local:import', async o => {
    const r = await localLib.importGames(Array.isArray(obj(o).items) ? o.items : []);
    if (exeIcons && localLib) {
      exeIcons.ensureIconsForGames(localLib.getShelfEntries())
        .then(res => { if (res && res.extracted) send('fork:local:iconsUpdated', {}); })
        .catch(e => logf('local import icons failed:', e.message));
    }
    return r;
  });
  handle('fork:local:pickAndAddExe', async () => {
    const w = deps.getWin();
    const pick = await deps.openDialog(w && !w.isDestroyed() ? w : undefined, {
      title: t('Selecionar executável do jogo (.exe)'),
      properties: ['openFile'],
      filters: [{ name: t('Executáveis do Windows'), extensions: ['exe'] }]
    });
    if (pick.canceled || !pick.filePaths || !pick.filePaths.length) return { ok: false, canceled: true };
    const r = await localLib.addManualExe({ exePath: pick.filePaths[0] });
    if (r && r.ok && r.game && exeIcons) {
      await exeIcons.extractForGame(r.game.id, r.game.exePath).catch(e => logf('manual exe icon failed:', e.message));
      send('fork:local:iconsUpdated', {});
    }
    return r;
  });
  handle('fork:local:pickFolderToScan', async () => {
    const dir = await pickFolder(t('Selecionar pasta de jogo para localizar executáveis'));
    if (!dir) return { ok: false, canceled: true };
    const r = await localLib.scanFolderCandidates(dir);
    if (r && r.ok) lastScannedLocalFolder = r.folderPath;
    return r;
  });
  handle('fork:local:importScanned', async o => {
    const p = obj(o);
    if (!lastScannedLocalFolder) return { ok: false, error: t('Nenhuma pasta escaneada nesta sessão.') };
    const r = await localLib.importFolderCandidates(lastScannedLocalFolder, Array.isArray(p.items) ? p.items : []);
    if (r && r.ok && Array.isArray(r.games) && r.games.length && exeIcons) {
      exeIcons.ensureIconsForGames(r.games.map(g => ({ id: g.id, exe: g.exePath })))
        .then(res => { if (res && res.extracted) send('fork:local:iconsUpdated', {}); })
        .catch(e => logf('scanned import icons failed:', e.message));
    }
    return r;
  });
  handle('fork:local:iconsGet', () => {
    const out = {};
    if (!exeIcons || !localLib) return out;
    for (const g of localLib.getShelfEntries()) {
      const info = exeIcons.iconFor(g.id);
      if (info && info.filePath) {
        out[g.id] = { url: 'bsfile://local/' + encodeURIComponent(info.filePath), accent: info.accent };
      }
    }
    return out;
  });
  handle('fork:local:clearHistory', async () => ({ ok: true, state: await localLib.clearHistory() }));
  handle('fork:local:checkIntegrity', () => localLib.checkIntegrity());
  handle('fork:local:removeGames', o => localLib.removeGames(Array.isArray(obj(o).ids) ? o.ids : []));
  handle('fork:local:searchLost', () => localLib.searchLostGames());
  // Logs da biblioteca (D8): lista, limpa e grava a conferência manual ("Conferir agora"). Os números vêm da tela só
  // para o registro (nada é decidido com eles); emuladores e Steam o main compara sozinho.
  // Varredura da biblioteca (VARREDURA-BIBLIOTECA-PLAN): a tela só pede para começar e escolhe a frequência da conta ativa
  const scanView = () => ({ ...(libScan ? libScan.state() : { running: false, fontes: [] }), every: profiles ? profiles.scanEvery() : 'dia', lastAt: localLib ? localLib.lastCheckAt() : 0 });
  handle('fork:libraryScan:state', scanView);
  handle('fork:libraryScan:start', async () => {
    if (!libScan) return { ok: false };
    const r = await libScan.start({ tipo: 'manual' });
    if (r.ok && localCheck) localCheck.reschedule();
    return { ok: !!r.ok, reason: r.reason || '' };
  });
  handle('fork:libraryScan:setEvery', async o => {
    const every = cleanEvery(obj(o).every);
    if (!every || !profiles) throw new Error('Frequência inválida.');
    await profiles.update(profiles.activeId(), { scanEvery: every });
    return scanView();
  });
  handle('fork:local:checksList', () => (libChecks ? libChecks.list() : []));
  handle('fork:local:checksClear', () => (libChecks ? libChecks.clear() : { ok: false }));
  handle('fork:local:checksRecord', async o => {
    if (!libChecks || !localLib) return { ok: false };
    const n = v => Math.max(0, Math.min(1e6, Math.floor(Number(v) || 0)));
    const p = obj(o);
    const entry = await libChecks.record({ tipo: 'manual',
      local: { totalChecked: n(p.conferidos), novos: n(p.novos), moved: n(p.movidos), gone: n(p.sumidos), fixed: [] },
      shelves: lastShelves.length ? lastShelves : (deps.getLastLib ? deps.getLastLib() : []) });
    return { ok: true, entry };
  });
  // Recompilações: "Atualizar" / "Configurar no RecompLauncher" open RecompLauncher itself (found by main, never a path from the screen)
  // [FORK] Modo Desktop (docs/MODO-DESKTOP-PLAN.md): Console = tela cheia; Desktop = janela com a barra do Windows,
  // no tamanho e lugar da última vez (<userData>/desktop-window.json), maximizada na primeira
  handle('fork:mode:window', async o => {
    const w = deps.getWin();
    if (!w || w.isDestroyed()) return false;
    suppressProfileAsk(30000);
    const file = path.join(deps.app.getPath('userData'), 'desktop-window.json');
    const toConsole = str(obj(o).mode, 12) === 'console';
    allyCtx({ theme: toConsole ? 'console' : 'padrao', onDesktop: false }, toConsole ? 'Modo Console' : 'Modo Desktop');
    if (toConsole) {
      if (!w.isFullScreen()) {
        if (!w.isMinimized()) await fsx.writeJsonAtomic(file, { bounds: w.getBounds(), maximized: w.isMaximized() }).catch(e => logf('modo: janela não guardada:', e.message));
        if (w.isMaximized()) w.unmaximize(); // maximized, Windows ignores the full-screen request (as in app:winMode)
        w.setFullScreen(true);
      }
      return w.isFullScreen();
    }
    // Desktop: o Windows volta inteiro. Se o Iniciar como console deixou o Explorer fechado, ele abre (e a barra de tarefas com ele)
    if (consoleBoot && consoleBoot.enterDesktopMode) consoleBoot.enterDesktopMode({}).then(r => { if (r && r.explorerStarted) logf('modo: Explorer aberto para o Desktop'); }).catch(e => logf('modo: Explorer não abriu:', e.message));
    if (deps.taskbarShow) { try { deps.taskbarShow('Modo Desktop'); } catch (e) { logf('modo: barra de tarefas:', e.message); } }
    const saved = await fsx.readJson(file, null);
    if (w.isFullScreen()) {
      w.setFullScreen(false);
      await new Promise(r => { const t = setTimeout(r, 800); w.once('leave-full-screen', () => { clearTimeout(t); setTimeout(r, 50); }); });
    }
    const b = saved && saved.bounds;
    let ok = b && [b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width >= 640 && b.height >= 400;
    // a monitor that is gone: the saved place would be off screen
    if (ok) { try { const a = require('electron').screen.getDisplayMatching(b).workArea; ok = b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 20 && b.y < a.y + a.height - 80; } catch (e) { logf('modo: tela não conferida:', e.message); } }
    if (ok && !saved.maximized) { if (w.isMaximized()) w.unmaximize(); w.setBounds(b); } else w.maximize();
    w.show(); w.focus();
    return false;
  });
  handle('fork:recomp:openLauncher', () => (recomp ? recomp.openLauncher() : { ok: false, error: 'indisponível' }));
  // Configurações → Recompilações: RecompLauncher's state, the manual folders, the swaps done
  handle('fork:recomp:state', async () => {
    if (recompManual) await recompManual.scan();
    if (recomp) await recomp.refresh(); // aberta logo depois do app, a tela não pode sair vazia (só um stat quando nada mudou)
    if (quiver) await quiver.refresh();
    const launcher = recomp ? { found: !!(await recomp.findLauncher()), libraryDir: recomp.libraryDir(), games: recomp.entries().length, updates: recomp.entries().filter(g => g.update).length, pending: recomp.pending().map(g => g.title) } : null;
    const qEnt = quiver ? quiver.entries() : [];
    const qList = Array.isArray(qEnt) ? qEnt : [];
    const quiverState = quiver ? { found: !!(await quiver.findLauncher()), libraryDir: quiver.libraryDir(), games: qList.length, updates: qList.filter(g => g.update).length } : null;
    const manual = recompManual ? recompManual.entries() : [];
    const updater = recompUpdater ? { status: recompUpdater.getStatus() } : null;
    const rebuild = recomp ? recomp.entries().filter(g => g.rebuild).map(g => ({ id: g.id, title: g.title, ...g.rebuild })) : [];
    return { launcher, quiver: quiverState, dirs: recompManual ? recompManual.dirs() : [], manual: manual.map(g => ({ id: g.id, title: g.title, version: g.version, latest: g.latest, update: g.update, root: g.root })), swaps: recompManual ? recompManual.swaps() : [], updater, rebuild };
  });
  // a página do jogo confere na hora se o aviso de versão nova ainda vale (só um stat quando nada mudou)
  handle('fork:recomp:check', async o => {
    const id = str(obj(o).id, 200);
    if (id.startsWith('qv-') && quiver) {
      await quiver.refresh();
      const g = quiver.info(id);
      return g ? { version: g.version || g.tag, latest: g.latest, update: !!g.update } : null;
    }
    if (!recomp) return null;
    await recomp.refresh();
    const g = recomp.info(id);
    return g ? { version: g.version || g.tag, latest: g.latest, update: !!g.update } : null;
  });
  handle('fork:recomp:updateOne', o => {
    if (!recompUpdater) throw new Error('Indisponível nesta versão.');
    const p = obj(o);
    return recompUpdater.updateOne(str(p.id, 200), typeof p.compile === 'boolean' ? { compile: p.compile } : {});
  });
  handle('fork:recomp:updateAll', o => {
    if (!recompUpdater) throw new Error('Indisponível nesta versão.');
    const p = obj(o);
    return recompUpdater.updateAll(typeof p.compile === 'boolean' ? { compile: p.compile } : {});
  });
  handle('fork:recomp:updateStatus', () => (recompUpdater ? recompUpdater.getStatus() : { running: false, phase: 'idle' }));
  handle('fork:recomp:updateCancel', o => (recompUpdater ? recompUpdater.cancel(str(obj(o).id, 200)) : { ok: false }));
  // Aba Downloads: o que dá para atualizar e a fila; com check, relê as pastas e pergunta ao GitHub o que já venceu
  handle('fork:recomp:downloads', async o => {
    if (!recompUpdater) return { pending: [], status: null };
    const check = obj(o).check === true;
    if (check && recompManual) await recompManual.scan();
    if (recomp) { await recomp.refresh(); if (check) await recomp.checkRemote(); }
    if (quiver) { await quiver.refresh(); if (check) await quiver.checkRemote(); }
    const pending = recompUpdater.pending().map(g => ({ id: g.id, title: g.title, version: g.version || g.tag || '', latest: g.latest, manual: g.id.startsWith('rm-'), compiles: !!(g.rebuild && g.rebuild.on), missing: ((g.rebuild && g.rebuild.on && (g.rebuild.missing || [])[0]) || {}).label || '' }));
    return { pending, status: recompUpdater.getStatus() };
  });
  // Recompilar agora, a escolha por jogo e o arquivo original que falta (docs/RECOMP-SEM-LAUNCHER-PLAN.md): o jogo e a
  // entrada chegam por id e são conferidos na biblioteca; o caminho só sai da janela de escolha do Windows
  const recompGameOf = o => {
    const g = recomp && recomp.info(str(obj(o).id, 200));
    if (!g || !g.rebuild) throw new Error(t('Este jogo não tem o que recompilar.'));
    return g;
  };
  handle('fork:recomp:rebuild', o => {
    if (!recompUpdater) throw new Error('Indisponível nesta versão.');
    return recompUpdater.rebuildOne(recompGameOf(o).id);
  });
  handle('fork:recomp:setRebuild', async o => {
    const g = recompGameOf(o), on = obj(o).on === true;
    await recomp.own.setRebuild(g.key, on);
    deps.onLocalLibraryChanged();
    return { id: g.id, on };
  });
  handle('fork:recomp:pickInput', async o => {
    const g = recompGameOf(o), want = str(obj(o).input, 64), i = g.recipe.inputs.find(x => x.id === want);
    if (!i) throw new Error(t('Este jogo não pede esse arquivo.'));
    const r = await deps.openDialog(deps.getWin() || undefined, {
      title: `${g.title}: ${i.label || t('arquivo do jogo original')}`.slice(0, 200), properties: [i.folder ? 'openDirectory' : 'openFile'],
      ...(!i.folder && i.extensions.length ? { filters: [{ name: i.extensions.map(x => '.' + x).join(', '), extensions: i.extensions }] } : {})
    });
    const file = r && !r.canceled && r.filePaths && r.filePaths[0];
    if (!file) return { canceled: true };
    await recomp.own.setInput(g.key, i.id, path.resolve(file));
    deps.onLocalLibraryChanged();
    return { ok: true };
  });
  handle('fork:recomp:addDir', async () => {
    const dir = await pickFolder(t('Escolha uma pasta onde você guarda recompilações (cada jogo numa pasta ou .zip)'));
    if (!dir) return { canceled: true };
    return { dirs: await recompManual.addDir(dir) };
  });
  handle('fork:recomp:removeDir', o => recompManual.removeDir(str(obj(o).dir, 1000)).then(dirs => ({ dirs })));
  // "Extrair e trocar" / "Desfazer": the game by id and the swap by index; every path comes from main's own scan
  handle('fork:recomp:applyManual', o => (recompUpdater || { updateOne: recompManual.apply }).updateOne(str(obj(o).id, 200)));
  handle('fork:recomp:undoManual', o => recompManual.undo(Number(obj(o).index)));
  // [FORK] Quiex Launcher: biblioteca dos jogos em desenvolvimento
  handle('fork:quiex:state', async () => {
    if (!quiex) return { ok: false, enabled: false, found: false, games: 0, titles: [] };
    await quiex.refresh();
    return quiex.getState();
  });
  handle('fork:quiex:pickDir', async () => {
    if (!quiex) return { ok: false, canceled: true };
    const dir = await pickFolder(t('Escolha a pasta do Quiex Launcher'));
    if (!dir) return { canceled: true };
    return quiex.setDir(dir);
  });
  handle('fork:quiex:removeDir', () => (quiex ? quiex.removeDir() : { ok: false }));
  handle('fork:quiex:refresh', async () => {
    if (!quiex) return { ok: false };
    await quiex.refresh();
    return quiex.getState();
  });
  // [FORK] Multi conta: accounts and switching (slice 1). Ids and names are checked again in profiles.js.
  handle('fork:profiles:list', () => profiles.list());
  handle('fork:profiles:add', o => profiles.add({ name: str(obj(o).name, 60), avatar: str(obj(o).avatar, 500) }));
  handle('fork:profiles:update', o => {
    const p = obj(o), ids = v => (Array.isArray(v) ? v.slice(0, 5000).map(x => str(x, 1024)) : undefined);
    return profiles.update(str(p.id, 12), { ...(p.name != null ? { name: str(p.name, 60) } : {}), ...(p.avatar != null ? { avatar: str(p.avatar, 500) } : {}), favorites: ids(p.favorites), hidden: ids(p.hidden), showNotInstalled: p.showNotInstalled, newSeen: p.newSeen, ringColor: p.ringColor }); // os três últimos: profiles.js limpa
  });
  handle('fork:profiles:switch', async o => {
    // the session being played belongs to whoever started it: no switching with a game open
    if (sessionActive || (deps.isGameRunning && deps.isGameRunning())) throw new Error(t('Feche o jogo antes de trocar de conta.'));
    const res = await profiles.switchTo(str(obj(o).id, 12));
    if (bootCoord) bootCoord.markProfileReady('switch');
    return res;
  });
  handle('fork:profiles:setAutoLogin', o => profiles.setAutoLogin(str(obj(o).id, 12)));
  handle('fork:boot:profileReady', () => {
    if (bootCoord) bootCoord.markProfileReady('picker');
    return { ok: true };
  });
  // [FORK] Onboarding (docs/ONBOARDING-PLAN.md): whether to show it, the step it is on, and the end
  handle('fork:onboarding:status', () => { const cfg = deps.getCfg && deps.getCfg(); return onboarding.status({ setupDone: !!(cfg && cfg.setupDone) }); });
  handle('fork:onboarding:step', o => onboarding.setStep(str(obj(o).step, 20)));
  handle('fork:onboarding:finish', async () => {
    const r = await onboarding.finish();
    if (bootCoord) bootCoord.markProfileReady('onboarding');
    return r;
  });
  handle('fork:onboarding:restart', () => onboarding.restart());
  handle('fork:onboarding:dismissChecklist', () => onboarding.dismissChecklist());
  handle('fork:onboarding:skipItem', o => onboarding.skipChecklistItem(str(obj(o).id, 32)));
  handle('fork:onboarding:markTip', o => onboarding.markTipSeen(str(obj(o).area, 24)));
  // D6: "Baixar" opens RecompLauncher's official page (a fixed address); "Já tenho" points to its program, which is checked here
  handle('fork:recomp:downloadPage', async () => { await deps.shell.openExternal(RECOMP_PAGE); return { ok: true }; });
  handle('fork:recomp:pickLauncher', async () => {
    const r = await deps.openDialog(deps.getWin() || undefined, { title: t('Onde está o RecompLauncher? (recomplauncher.exe)'), properties: ['openFile'], filters: [{ name: 'RecompLauncher', extensions: ['exe'] }] });
    const exe = r && !r.canceled && r.filePaths && r.filePaths[0];
    if (!exe) return { canceled: true };
    if (!/^recomplauncher\.exe$/i.test(path.basename(exe)) || !(await fsx.isFile(exe))) throw new Error(t('Escolha o recomplauncher.exe.'));
    recompExe = path.resolve(exe);
    await fsx.writeJsonAtomic(path.join(deps.app.getPath('userData'), 'recomp-launcher-path.json'), { exe: recompExe });
    return { ok: true, exe: recompExe };
  });
  // [FORK] Onboarding slice 3: download an emulator (the renderer only names its id; the folder is asked for here)
  handle('fork:emudl:list', () => emuDl().list());
  handle('fork:emudl:chooseRoot', () => emuDl().chooseRoot());
  handle('fork:emudl:get', o => emuDl().get(str(obj(o).id, 16)));
  handle('fork:local:relink', o => localLib.relinkGames(Array.isArray(obj(o).items) ? o.items : []));
  // D5 e D3 (JOGOS-LOCAIS-SAUDE-PLAN): marcar como desinstalado e conferir o .exe antes de jogar
  handle('fork:local:markUninstalled', o => localLib.markUninstalled(Array.isArray(obj(o).ids) ? o.ids.slice(0, 2000).map(x => str(x, 64)) : []));
  handle('fork:local:checkGame', o => localLib.checkGame(str(obj(o).id, 64)));
  handle('fork:local:addFanFolder', async () => {
    const dir = await pickFolder(t('Adicionar pasta monitorada de Fan Games'));
    if (!dir) return { ok: false, canceled: true };
    const r = await localLib.addFanGameFolder(dir);
    if (r.ok && localWatch) localWatch.refresh();
    return r;
  });
  handle('fork:local:removeFanFolder', async o => {
    const r = await localLib.removeFanGameFolder(str(obj(o).folderPath, 1000));
    if (localWatch) localWatch.refresh();
    return r;
  });
  handle('fork:local:setPlatform', async o => {
    const p = obj(o), r = await localLib.setGamePlatform(str(p.id, 64), str(p.platform, 24));
    if (r.ok && r.platform === 'fangames') await fanGames.link(r.id);
    return r;
  });
  const idsOf = o => (Array.isArray(obj(o).ids) ? o.ids.slice(0, 500).map(x => str(x, 64)) : []);
  handle('fork:fan:suggestions', o => fanGames.suggestions({ deep: true, all: obj(o).deep === true }));
  handle('fork:fan:accept', o => fanGames.accept(idsOf(o)));
  handle('fork:fan:dismiss', o => fanGames.dismiss(idsOf(o)));
  handle('fork:fan:downloads', async o => { if (obj(o).check) await fanGames.check({ force: true }); return { pending: fanGames.pending(), status: fanGames.getStatus() }; });
  handle('fork:fan:cancel', o => fanGames.cancel(str(obj(o).id, 64)));
  handle('fork:local:pickUpdater', async o => {
    const id = str(obj(o).id, 64);
    if (!id) return { ok: false };
    const w = deps.getWin();
    const startDir = await localLib.pickStartDir(id);
    const pick = await deps.openDialog(w && !w.isDestroyed() ? w : undefined, {
      title: t('Selecionar arquivo de atualização do jogo'),
      defaultPath: startDir || undefined,
      properties: ['openFile'],
      filters: [{ name: t('Atualizadores'), extensions: ['exe', 'bat', 'cmd', 'lnk'] }]
    });
    if (pick.canceled || !pick.filePaths || !pick.filePaths[0]) return { ok: false, canceled: true };
    return localLib.setGameUpdater(id, pick.filePaths[0]);
  });
  handle('fork:local:clearUpdater', o => localLib.setGameUpdater(str(obj(o).id, 64), ''));
  handle('fork:local:runUpdater', async o => {
    const id = str(obj(o).id, 64);
    if (!id) return { ok: false, error: t('Jogo inválido.') };
    const info = localLib.getGameUpdater(id);
    if (!info || !info.updaterPath) return { ok: false, error: t('Nenhum arquivo de atualização configurado para este jogo.') };
    const target = path.resolve(info.updaterPath);
    if (!/\.(exe|bat|cmd|lnk)$/i.test(target) || !(await fsx.isFile(target))) {
      return { ok: false, error: t('Arquivo de atualização não encontrado.') };
    }
    if (fanGames && await fanGames.isGuided(target)) { fanGames.update(id).catch(e => logf('fan-games:', e.message)); return { ok: true, guided: true }; }
    // como um duplo clique: o Windows pede administrador quando o atualizador precisa e o .bat ganha a própria janela.
    // O caminho veio do seletor de arquivos e está gravado aqui; a tela só manda o id do jogo.
    const err = await deps.shell.openPath(target);
    if (err) { logf('local:runUpdater falhou:', err); return { ok: false, error: t('Não foi possível abrir o atualizador') }; }
    const mk = await localLib.markUpdaterRun(id);
    return { ok: true, lastUpdatedAt: mk.lastUpdatedAt || Date.now() };
  });
  // "Apontar o .exe" de um jogo que mudou de lugar: o caminho vem do diálogo, a página só manda o id (D4)
  handle('fork:local:pickExeForGame', async o => {
    const id = str(obj(o).id, 64);
    if (!id) return { ok: false };
    const w = deps.getWin();
    const startDir = await localLib.pickStartDir(id);
    const pick = await deps.openDialog(w && !w.isDestroyed() ? w : undefined, {
      title: t('Onde está o executável deste jogo agora? (.exe)'),
      defaultPath: startDir || undefined,
      properties: ['openFile'],
      filters: [{ name: t('Executáveis do Windows'), extensions: ['exe'] }]
    });
    if (pick.canceled || !pick.filePaths || !pick.filePaths.length) return { ok: false, canceled: true };
    return localLib.relinkFromPicked(id, pick.filePaths[0]);
  });
  handle('fork:local:openFolder', async o => {
    const g = deps.pcgames.byId(str(obj(o).id));
    if (!g || (!g.exe && !g.dir)) return { ok: false };
    if (g.exe && (await fsx.isFile(g.exe))) { shell.showItemInFolder(g.exe); return { ok: true }; }
    if (g.dir && (await fsx.isDir(g.dir))) { await shell.openPath(g.dir); return { ok: true }; }
    return { ok: false };
  });
  handle('fork:game:openFolder', async o => {
    const a = obj(o);
    const hit = await require('./game-folder').findGameFolder({ id: str(a.id, 1200), systemId: str(a.systemId, 40), file: str(a.file, 1024) },
      { byId: deps.pcgames.byId, getInstallDir: gameInstallDir, getCfg: deps.getCfg });
    if (!hit) { logf('open game folder: not found for', str(a.systemId, 40), str(a.id, 200)); return { ok: false, error: t('Pasta local deste jogo não encontrada.') }; }
    if (hit.select) { shell.showItemInFolder(hit.select); return { ok: true }; }
    const err = await shell.openPath(hit.open);
    if (err) { logf('open game folder:', err); return { ok: false, error: t('Não foi possível abrir a pasta.') }; }
    return { ok: true };
  });

  // store
  handle('fork:store:get', o => store.getStoreData(obj(o)));
  handle('fork:store:setConfig', patch => ({ ok: true, config: store.setConfig(obj(patch)) }));
  handle('fork:store:detail', o => store.getAppDetails(obj(o)));

  // hub cloud sync & cloud save mirror (Playnite Hub port)
  handle('fork:hub:state', () => hubSync.getState());
  handle('fork:hub:saveConfig', patch => {
    const state = hubSync.saveConfig(obj(patch));
    if (!hubSync.hasKey()) esquecerSteamIdDaConta(); // saiu da conta: o Steam ID volta a ser o do aparelho
    return { ok: true, state };
  });
  handle('fork:hub:test', () => hubSync.testConnection());
  handle('fork:hub:push', o => hubSync.pushNow({ full: !!obj(o).full, origin: 'manual' }));
  handle('fork:hub:pull', () => hubSync.pullNow({ origin: 'manual' }));
  handle('fork:hub:sync', async o => { const r = await hubSync.syncNow({ full: !!obj(o).full, origin: 'manual' }); lerSteamIdDaConta(); return r; });
  handle('fork:hub:loginCodeStart', () => hubSync.requestLoginCode());
  handle('fork:hub:loginCodePoll', o => {
    const a = obj(o);
    return Promise.resolve(hubSync.pollLoginCode({ codigo: str(a.codigo, 32), espera: str(a.espera, 256) })).then(r => { if (hubSync.hasKey() && !steamIdDaConta) lerSteamIdDaConta(); return r; });
  });
  handle('fork:hub:loginEmailStart', o => {
    const a = obj(o);
    return hubSync.startEmailLogin({ email: str(a.email, 200), password: str(a.password, 256) });
  });
  handle('fork:hub:loginEmailConfirm', o => {
    const a = obj(o);
    const novo = a.novo && typeof a.novo === 'object' ? { nome: str(a.novo.nome, 80), tipo: str(a.novo.tipo, 24) } : null;
    // [FORK] logo depois do login, o Steam ID da conta passa a valer neste aparelho
    return Promise.resolve(hubSync.confirmEmailLogin({ aparelhoId: str(a.aparelhoId, 128), novo })).then(r => { lerSteamIdDaConta(); return r; });
  });
  handle('fork:hub:loginCancel', () => hubSync.cancelPendingLogin());
  handle('fork:hub:mirrorSaves', () => hubSync.mirrorSavesNow({ origin: 'manual' }));
  handle('fork:hub:pickSavesFolder', async () => {
    const dir = await pickFolder('Selecionar pasta raiz de backups (Ludusavi / SaveVault)');
    if (!dir) return { ok: false, canceled: true };
    return { ok: true, path: dir, state: hubSync.saveConfig({ savesFolder: dir }) };
  });
  handle('fork:hub:importPlaynite', async o => {
    o = obj(o);
    let customDir = '';
    if (o.pickFolder) {
      customDir = await pickFolder(t('Selecionar pasta do Playnite para importar o vínculo do Hub Cloud'));
      if (!customDir) return { ok: false, canceled: true };
    }
    const res = hubSync.importFromPlaynite({ customDir });
    return { ...res, state: hubSync.getState() };
  });
  handle('fork:hub:logs', () => ({ ok: true, lines: hubSync.readRecentLogs(80) }));

  // repack hub (FitGirl + SkidRow + qBittorrent — exclusivo da conta principal p1)
  const isOwnerProfile = async () => {
    if (!profiles) return true;
    if (profiles.load) await profiles.load();
    const id = profiles.activeId();
    return !id || id === 'p1';
  };
  const repackAccessState = async () => {
    const isOwner = await isOwnerProfile();
    const showTab = !!(repackHub && repackHub.getConfig().showTab !== false);
    return { ok: true, isOwner, showTab, visible: isOwner && showTab };
  };
  const requireOwnerProfile = async () => {
    if (!(await isOwnerProfile())) throw new Error(t('Recurso disponível apenas para a conta principal.'));
  };
  repackAccessStateRef = repackAccessState;
  const emitRepackAccess = () => repackAccessState()
    .then(st => send('fork:repackAccessChanged', st))
    .catch(e => logf('repackAccess emit failed:', e.message));

  handle('fork:repack:access', () => repackAccessState());
  handle('fork:repack:feed', async o => { await requireOwnerProfile(); return repackHub.getFeed(obj(o)); });
  handle('fork:repack:loadMore', async o => { await requireOwnerProfile(); return repackHub.loadMore(obj(o)); });
  handle('fork:repack:detail', async o => { await requireOwnerProfile(); return repackHub.getItemDetail(obj(o)); });
  handle('fork:repack:cover', async o => { await requireOwnerProfile(); const url = str(obj(o).url, 2048); return url ? repackHub.cacheImage(url) : { ok: false }; });
  handle('fork:repack:getConfig', async () => { await requireOwnerProfile(); return { ok: true, config: repackHub.getConfig() }; });
  handle('fork:repack:saveConfig', async patch => {
    await requireOwnerProfile();
    const config = repackHub.saveConfig(obj(patch));
    await emitRepackAccess();
    return { ok: true, config };
  });
  handle('fork:repack:testQbt', async o => { await requireOwnerProfile(); return repackHub.testQbt(obj(o)); });
  handle('fork:repack:magnet', async o => { await requireOwnerProfile(); return repackHub.startMagnet(obj(o)); });

  // auto-updater (exclusively mayccoisa/meu-hub releases)
  handle('fork:updater:state', () => updater.getState());
  handle('fork:updater:check', o => updater.checkForUpdates({ force: !!obj(o).force }));
  handle('fork:updater:install', () => updater.downloadAndInstall());
  handle('fork:updater:cancel', () => updater.cancelDownload());
  handle('fork:updater:saveConfig', async patch => ({ ok: true, config: await updater.saveConfig(obj(patch)) }));
  handle('fork:updater:consumeResult', () => updater.consumeLastUpdateResult());
  handle('fork:updater:changelog', () => updater.getChangelog());

  // [FORK] atalhos do app (docs/APP-INSTALADO-PLAN.md): sem argumento da tela, o alvo é sempre o exe do próprio app
  const shortcutEnv = () => ({ isPackaged: !!(deps && deps.app && deps.app.isPackaged), desktopDir: deps && deps.app ? deps.app.getPath('desktop') : '' });
  handle('fork:shortcuts:state', () => require('./desktop-shortcut').shortcutsState(shortcutEnv()));
  handle('fork:shortcuts:create', () => require('./desktop-shortcut').createShortcuts({
    ...shortcutEnv(),
    writeShortcutLink: deps && deps.shell && deps.shell.writeShortcutLink ? (p, op, o) => deps.shell.writeShortcutLink(p, op, o) : null,
    log: logf
  }));

  // in-game Guide
  const { homemenu, padwatch } = deps;
  async function enrichMediaArtwork(media) {
    if (!media || !media.active || media.thumbnail || !musicHub) return media;
    try {
      const ov = await raceTimeout(musicHub.ytLocalOverview(), 450);
      const img = (ov && ov.playback && ov.playback.cover) || (ov && ov.song && ov.song.imageSrc) || '';
      if (img) return { ...media, thumbnail: img };
    } catch (e) { logf('media artwork enrich failed:', e.message); }
    return media;
  }
  handle('guide:state', async o => {
    const st = await guide.getState(obj(o));
    if (st && st.media) st.media = await enrichMediaArtwork(st.media);
    const ov = perfOverlay ? perfOverlay.getState() : { enabled: false, level: 0, levelLabel: 'Desligado', shortLabel: 'OFF', position: 'top-left', positionLabel: 'Superior esquerdo' };
    const dcBase = discordHub ? discordHub.getState() : null;
    const dc = dcBase ? {
      ...dcBase,
      installed: companionInstaller ? companionInstaller.getDiscordStatus().installed : false
    } : null;
    const capCfg = captures ? captures.getConfig() : {};
    const videoRec = videoRecorder ? videoRecorder.getState() : { available: false, recording: false, replayEnabled: false, replayActive: false };
    const achCfg = achievements ? await achievements.getSettings() : {};
    return {
      ...st,
      fpsEnabled: ov.enabled,
      fpsOverlay: ov,
      discord: dc,
      videoRec,
      achCapture: {
        screenshot: !!achCfg.screenshotOnAchievement,
        clip: !!achCfg.clipOnAchievement
      },
      autoCapture: {
        enabled: !!capCfg.autoCaptureEnabled,
        intervalMinutes: Number(capCfg.screenshotIntervalMinutes) || 30
      },
      repackAccess: await repackAccessState(),
      ...(await guideHubContext())
    };
  });
  handle('guide:perf', () => guide.getPerf());
  handle('guide:setVolume', o => { if (volumeOsd) volumeOsd.quiet(); return guide.setVolume(Number(obj(o).volume)); });
  handle('guide:setMute', o => guide.setMute(!!obj(o).muted, !!obj(o).isMic));
  handle('guide:setAudioOutput', o => guide.setAudioOutput(str(obj(o).deviceId, 512)));
  handle('guide:media', async o => {
    const res = await guide.getMedia(obj(o));
    if (res && res.media) res.media = await enrichMediaArtwork(res.media);
    return res;
  });
  handle('guide:mediaControl', async o => {
    const res = await guide.mediaControl(str(obj(o).action, 24));
    if (res && res.media) res.media = await enrichMediaArtwork(res.media);
    return res;
  });
  handle('guide:audioSessions', () => guide.getAudioSessions());
  handle('guide:setAppVolume', o => guide.setAppVolume(Number(obj(o).pid), Number(obj(o).volume)));
  handle('guide:setAppMute', o => guide.setAppMute(Number(obj(o).pid), !!obj(o).muted));
  handle('guide:setBluetooth', o => guide.setBluetoothEnabled(!!obj(o).enabled));
  handle('guide:btConnect', o => guide.connectBluetoothDevice(obj(o)));
  handle('guide:btScan', () => guide.scanBluetoothDevices());
  handle('guide:btPair', o => guide.pairBluetoothDevice(str(obj(o).deviceId, 512)));
  handle('guide:setWifi', o => guide.setWifiEnabled(!!obj(o).enabled));
  handle('guide:setAirplane', o => guide.setAirplaneMode(!!obj(o).enabled));
  handle('guide:toggleFps', () => (perfOverlay ? perfOverlay.toggle() : { enabled: false, level: 0 }));
  handle('guide:fpsCycleLevel', () => (perfOverlay ? perfOverlay.cycleLevel() : { enabled: false, level: 0 }));
  handle('guide:fpsCyclePosition', () => {
    if (!perfOverlay) return { enabled: false, level: 0, position: 'top-left' };
    const st = perfOverlay.cyclePosition();
    guide.setConfig({ fpsOverlayPosition: st.position });
    return st;
  });
  handle('guide:fpsToggleBg', () => (perfOverlay ? perfOverlay.toggleBg() : { enabled: false, opaqueBg: true }));
  handle('guide:windows', () => windowsDisplay.listOpenWindows());
  handle('guide:focusWindow', o => windowsDisplay.focusWindow(str(obj(o).hwnd, 32)));
  handle('guide:closeWindow', o => windowsDisplay.closeWindow(str(obj(o).hwnd, 32)));
  handle('guide:displayPower', () => windowsDisplay.getDisplayPowerState());
  handle('guide:setBrightness', o => windowsDisplay.setBrightness(Number(obj(o).level)));
  handle('guide:setRefreshRate', o => windowsDisplay.setRefreshRate(Number(obj(o).hz)));
  handle('guide:setHdr', o => windowsDisplay.setHdr(!!obj(o).enabled));
  handle('guide:setPowerPlan', o => windowsDisplay.setPowerPlan(str(obj(o).plan, 24)));
  handle('guide:toggleLossless', () => windowsDisplay.toggleLosslessScaling());
  handle('guide:aiStatus', () => ollamaAi.getStatus());
  handle('guide:aiAsk', o => ollamaAi.ask({ prompt: str(obj(o).prompt, 1500), context: obj(o).context && typeof obj(o).context === 'object' ? obj(o).context : null, scopeKey: str(obj(o).scopeKey, 120), reset: obj(o).reset === true, requestId: str(obj(o).requestId, 64) }));
  handle('guide:aiClear', o => ollamaAi.clearHistory(str(obj(o).scopeKey, 120)));
  handle('guide:aiUnload', o => ollamaAi.unloadModel(str(obj(o).model, 120)));
  handle('guide:aiStartServer', () => ollamaAi.startServer());
  handle('guide:aiVoice', () => ollamaAi.triggerVoiceDictation());
  handle('fork:ai:status', () => ollamaAi.getStatus());
  handle('fork:ai:config', o => ollamaAi.saveConfig(obj(o)));
  handle('fork:ai:ask', o => ollamaAi.ask({ prompt: str(obj(o).prompt, 1500), context: obj(o).context && typeof obj(o).context === 'object' ? obj(o).context : null, scopeKey: str(obj(o).scopeKey, 120), reset: obj(o).reset === true, requestId: str(obj(o).requestId, 64) }));
  handle('fork:ai:clear', o => ollamaAi.clearHistory(str(obj(o).scopeKey, 120)));
  handle('fork:ai:pull', o => ollamaAi.pullModel(str(obj(o).model, 120)));
  handle('fork:ai:cancelPull', () => ollamaAi.cancelPull());
  handle('fork:ai:unload', o => ollamaAi.unloadModel(str(obj(o).model, 120)));
  handle('fork:ai:startServer', () => ollamaAi.startServer());
  handle('fork:ai:voice', () => ollamaAi.triggerVoiceDictation());
  handle('fork:ai:addMemory', o => ollamaAi.addMemory(str(obj(o).text, 180)));
  handle('fork:ai:removeMemory', o => ollamaAi.removeMemory(str(obj(o).id, 64)));
  handle('fork:ai:clearMemories', () => ollamaAi.clearMemories());
  handle('guide:fpsLegacyHotkey', () => homemenu.pulseGameForAction(() => guide.triggerFpsHotkey()));
  handle('guide:discordToggle', async () => {
    if (!discordHub) return { enabled: false };
    const cur = discordHub.getState();
    return discordHub.setConfig({ enabled: !cur.enabled });
  });
  handle('guide:discordReconnect', () => (discordHub ? discordHub.connect() : { connected: false }));
  handle('guide:discordOpenPortal', () => (discordHub ? discordHub.openDevPortal() : { ok: false }));
  handle('guide:discordSetConfig', o => (discordHub ? discordHub.setConfig(obj(o)) : { enabled: false }));
  handle('guide:musicData', () => musicHub.getGuideMusicData({
    pearInstalled: companionInstaller ? companionInstaller.getPearStatus().installed : false
  }));
  // quem mexe na música pela tela encerra a vigia que pausa o YouTube Music recém-aberto
  const musicByUser = () => { musicUserAt = Date.now(); return musicHub; };
  handle('guide:musicControl', o => musicByUser().ytLocalControl({ action: str(obj(o).action, 20) }));
  handle('guide:musicPlayIndex', o => musicByUser().ytLocalPlayIndex(Number(obj(o).index)));
  handle('guide:musicPlayVideo', o => musicByUser().ytLocalPlayVideo(str(obj(o).videoId, 32)));
  handle('guide:musicPair', () => musicHub.ytLocalPair());
  async function launchPearPaused() {
    if (!companionInstaller) return { ok: false };
    let wasConnected = false;
    if (musicHub) {
      try {
        const ov = await musicHub.ytLocalOverview();
        wasConnected = !!(ov && (ov.connected || ov.needsAuth));
      } catch (e) {
        logf('pear pre-launch probe failed:', e.message);
      }
    }
    const res = await companionInstaller.launchPear();
    if (!wasConnected && musicHub && res && res.ok) {
      pauseAfterBackgroundLaunch({
        probeFn: () => musicHub.ytLocalOverview(),
        pauseFn: () => musicHub.ytLocalControl({ action: 'pause' }),
        userActed: since => musicUserAt >= since,
        log: logf
      }).catch(e => logf('pear post-launch pause failed:', e.message));
    }
    return res;
  }
  handle('guide:musicLaunch', () => launchPearPaused());
  handle('guide:discordLaunch', async () => {
    if (!companionInstaller) return { ok: false };
    const r = companionInstaller.launchDiscord();
    if (discordHub) {
      setTimeout(() => { discordHub.connect().catch(err => logf('discord launch connect failed:', err.message)); }, 3500);
    }
    return r;
  });
  handle('guide:showKeyboard', async () => {
    const r = await guide.showTouchKeyboard();
    if (diagnostics) diagnostics.info('guide.keyboard', { ok: !!(r && r.ok), method: r && r.method || '' });
    return r;
  });
  handle('guide:recordFps', async o => {
    const recordFps = obj(o).fps;
    if (!videoRecorder || ![30, 60].includes(recordFps)) throw new Error('Taxa de quadros inválida.');
    await videoRecorder.saveConfig({ recordFps });
    return videoRecorder.getState();
  });
  // O Guia recebe apenas os nomes. A raiz é resolvida novamente antes de abrir.
  handle('guide:captureFolders', async o => {
    const roots = [...new Set(captures.getAllowedRoots())];
    if (o == null) return roots.map(dir => path.basename(dir));
    const index = obj(o).index;
    const dir = Number.isInteger(index) && roots[index];
    if (!dir || !(await fsx.statOrNull(dir))?.isDirectory()) throw new Error('Pasta de capturas indisponível.');
    await openSafely(dir);
    return { ok: true };
  });
  handle('guide:toggleRecord', () => triggerToggleRecord({ viaHotkey: false }));
  handle('guide:openFfmpegDownload', () => (videoRecorder ? videoRecorder.openDownloadPage() : { ok: false }));
  handle('guide:saveReplayClip', () => triggerSaveReplayClip({ viaHotkey: false }));
  handle('guide:toggleReplayBuffer', async o => {
    if (!videoRecorder) return { ok: false, error: t('Gravador indisponível.') };
    const sess = homemenu.getSession && homemenu.getSession();
    const gameName = (sess && sess.meta && sess.meta.title) || '';
    const raw = obj(o).enabled;
    const enabled = typeof raw === 'boolean' ? raw : undefined;
    return videoRecorder.toggleReplayBuffer({ enabled, gameName, active: !!(sess && sess.active) || true });
  });
  handle('guide:toggleAchCapture', async o => {
    if (!achievements) return { ok: false, screenshot: false, clip: false };
    const kind = str(obj(o).kind, 20);
    const cur = await achievements.getSettings();
    const patch = kind === 'clip'
      ? { clipOnAchievement: !cur.clipOnAchievement }
      : { screenshotOnAchievement: !cur.screenshotOnAchievement };
    if (kind === 'clip' && patch.clipOnAchievement && videoRecorder && !videoRecorder.getState().replayEnabled) {
      const sess = homemenu.getSession && homemenu.getSession();
      const gameName = (sess && sess.meta && sess.meta.title) || '';
      videoRecorder.toggleReplayBuffer({ enabled: true, gameName, active: !!(sess && sess.active) }).catch(e => logf('auto enable replay failed:', e.message));
    }
    const next = await achievements.saveSettings(patch);
    return {
      ok: true,
      screenshot: !!next.screenshotOnAchievement,
      clip: !!next.clipOnAchievement
    };
  });
  handle('guide:toggleAutoCapture', async () => {
    if (!captures) return { ok: false, enabled: false };
    const cur = captures.getConfig();
    const saved = await captures.saveConfig({ autoCaptureEnabled: !cur.autoCaptureEnabled });
    if (diagnostics) diagnostics.info('capture.auto.toggle', { enabled: !!saved.autoCaptureEnabled, intervalMinutes: saved.screenshotIntervalMinutes });
    return { ok: true, enabled: !!saved.autoCaptureEnabled, intervalMinutes: saved.screenshotIntervalMinutes };
  });
  // [FORK] Amigos da Steam no Guia (fatia B): o bloco "Amigos jogando" já vem pronto (até 3, "No seu jogo" primeiro).
  handle('guide:steamFriends', async o => {
    const st = steamFriends ? await steamFriends.getState() : null;
    return require('./steam-friends').guideBlock(st, obj(o));
  });
  handle('guide:openFriends', async () => {
    const w = deps.getWin && deps.getWin();
    if (w && !w.isDestroyed()) {
      try { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } catch { /* janela fechando */ }
      send('fork:openFriendsPanel', {});
    }
    return true;
  });
  handle('guide:openLogsFolder', async () => {
    if (!diagnostics) return { ok: false };
    const p = diagnostics.getPaths();
    const target = p.projectLogsDir || p.userLogsDir;
    if (target) await deps.shell.openPath(target);
    return { ok: !!target, dir: target };
  });
  // (ALLY-MODO-CONTROLE fatia 1) modo dos analógicos do ROG Ally: Controle, Desktop ou Automático
  handle('fork:ally:getState', async () => {
    if (!ally) return { supported: false, available: false };
    if (!ally.getState().detected) await ally.detect();
    return ally.getState();
  });
  handle('fork:ally:setMode', o => (ally ? ally.setMode(str(obj(o).mode, 20)) : { ok: false, reason: 'unsupported' }));
  handle('guide:getConfig', () => guide.getConfig());
  handle('guide:setConfig', async patch => {
    patch = obj(patch);
    let access = null;
    if (Object.prototype.hasOwnProperty.call(patch, 'repackShowTab')) {
      if (await isOwnerProfile() && repackHub) {
        repackHub.saveConfig({ showTab: !!patch.repackShowTab });
        access = await repackAccessState();
        send('fork:repackAccessChanged', access);
      }
      const rest = { ...patch };
      delete rest.repackShowTab;
      patch = rest;
    }
    const next = guide.setConfig(patch);
    if (ally && Object.prototype.hasOwnProperty.call(patch, 'guideHotkey')) ally.setGuideKeys(usaBotoesDoAlly(next.guideHotkey)).catch(e => logf('ally keys failed:', e.message));
    if (Object.prototype.hasOwnProperty.call(patch, 'gamepadCursor')) padwatch.setMouseMode(!!next.gamepadCursor);
    if ((Object.prototype.hasOwnProperty.call(patch, 'guidePadHold') || Object.prototype.hasOwnProperty.call(patch, 'holdR3ToOpen')) && padwatch.setR3Home) {
      const { guidePadMask } = require('./system-guide');
      const mask = guidePadMask(next.guidePadHold);
      padwatch.setR3Home(mask ? ((deps.isGameRunning && deps.isGameRunning()) ? 1500 : 800) : 0, mask);
    }
    return { ok: true, config: next, ...(access ? { repackAccess: access } : {}) };
  });
  handle('guide:captureNow', async () => {
    const sess = homemenu.getSession && homemenu.getSession();
    const gameName = (sess && sess.meta && sess.meta.title) || '';
    const r = await homemenu.temporarilyHide(() => captures.captureNow({ reason: 'guia', gameName }));
    return { ...r, recentCaptures: await captures.recentForGuide(24) };
  });
  handle('guide:organizeCaptures', async () => {
    const r = await captures.organizeNow();
    return { ...r, recentCaptures: await captures.recentForGuide(24) };
  });
  handle('guide:padSample', o => homemenu.isOpen() ? padwatch.guideSample(obj(o).slot) : null);
  handle('guide:rumble', o => {
    const slot = Number.isInteger(obj(o).slot) ? obj(o).slot : -1;
    return { ok: padwatch.rumblePad(Math.max(-1, Math.min(5, slot)), 320) };
  });
  handle('guide:togglePause', () => homemenu.togglePause());
  handle('guide:openWinSettings', o => {
    const kind = str(obj(o).kind, 16);
    const uri = kind === 'network' ? 'ms-settings:network' : kind === 'sound' ? 'ms-settings:sound' : 'ms-settings:bluetooth';
    shell.openExternal(uri).catch(e => logf('open Windows settings failed:', e.message));
    return { ok: true };
  });
  handle('guide:openAchSearch', o => {
    const gameTitle = str(obj(o).gameTitle, 120).trim();
    const achTitle = str(obj(o).achTitle, 120).trim();
    const query = [gameTitle, achTitle, 'achievement guide'].filter(Boolean).join(' ').slice(0, 220);
    if (!query) return { ok: false, error: 'Consulta vazia.' };
    const url = 'https://www.google.com/search?q=' + encodeURIComponent(query);
    shell.openExternal(url).catch(e => logf('openAchSearch failed:', e.message));
    return { ok: true };
  });

  // [FORK] Remapeamento e combos de controle (por perfil) de atalhos de emuladores
  const syncLivePadChords = () => {
    if (!deps || !deps.padwatch || typeof deps.padwatch.setPadChords !== 'function') return;
    const activeEmu = typeof deps.getRunningEmuKind === 'function' ? deps.getRunningEmuKind() : '';
    if (activeEmu) deps.padwatch.setPadChords(emuHotkeys.resolvePadChords(activeEmu));
  };
  handle('fork:emuHotkeys:get', () => emuHotkeys.getState());
  handle('fork:emuHotkeys:save', async o => {
    const payload = obj(o);
    const res = await emuHotkeys.saveEmulator(str(payload.emuId, 32), payload.hotkeys, payload.padCombos);
    if (homemenu && typeof homemenu.refreshHotkeys === 'function') homemenu.refreshHotkeys();
    syncLivePadChords();
    return res;
  });
  handle('fork:emuHotkeys:reset', async o => {
    const res = await emuHotkeys.resetEmulator(str(obj(o).emuId, 32));
    if (homemenu && typeof homemenu.refreshHotkeys === 'function') homemenu.refreshHotkeys();
    syncLivePadChords();
    return res;
  });
  handle('fork:emu:validate', async () => {
    const { validateSystems } = require('./emu-hotkeys-sync');
    const { detectInstalledVersion } = require('./emu-download');
    const { CONSOLES } = require('../systems');
    const cfg = typeof deps.getCfg === 'function' ? deps.getCfg() : {};
    const res = validateSystems(cfg, CONSOLES);
    const systems = (cfg && cfg.systems) || {};
    await Promise.all(Object.keys(res).map(async id => {
      const exe = systems[id] && typeof systems[id].emulator === 'string' ? systems[id].emulator.trim() : '';
      if (exe && !res[id].emuVersion && res[id].emuStatus === 'ok') {
        res[id].emuVersion = await detectInstalledVersion(exe);
      }
      // um emulador recém-adicionado já aparece com o ícone dele, sem esperar a varredura da biblioteca
      const mais = EMULADORES.lista(systems[id]);
      if (mais.length > 1) res[id].emuIcons = Object.fromEntries(await Promise.all(mais.map(async x => [EMULADORES.chave(x.exe), deps.fileUrl(await require('../icons').iconFor(x.exe))])));
    }));
    return res;
  });
  handle('fork:emu:checkUpdate', async o => {
    const sysId = str(obj(o).systemId, 32);
    const emuId = str(obj(o).emuId, 32);
    const cfg = typeof deps.getCfg === 'function' ? deps.getCfg() : {};
    const exe = (cfg.systems && cfg.systems[sysId] && cfg.systems[sysId].emulator) || '';
    return emuDl().checkUpdate(emuId, exe);
  });
  handle('fork:emu:update', async o => {
    if (deps && typeof deps.isGameRunning === 'function' && deps.isGameRunning()) {
      throw new Error('Feche o jogo atual antes de atualizar o emulador.');
    }
    const sysId = str(obj(o).systemId, 32);
    const emuId = str(obj(o).emuId, 32);
    const cfg = typeof deps.getCfg === 'function' ? deps.getCfg() : {};
    const exe = (cfg.systems && cfg.systems[sysId] && cfg.systems[sysId].emulator) || '';
    return emuDl().updateInPlace(emuId, exe);
  });

  // Console Boot & Game Boost (Playhub-inspired Windows Gaming Mode)
  handle('fork:console:state', () => consoleBoot.getState());
  handle('fork:console:saveConfig', o => consoleBoot.updateConfig(obj(o)));
  handle('fork:console:pickStartupApp', async () => {
    const r = await deps.openDialog(deps.getWin() || undefined, {
      title: t('Selecionar aplicativo para iniciar junto com o Meu Hub'),
      properties: ['openFile'],
      filters: [{ name: t('Executáveis e Scripts'), extensions: ['exe', 'bat', 'cmd'] }]
    });
    const picked = r && !r.canceled && r.filePaths && r.filePaths[0] ? r.filePaths[0] : '';
    if (!picked) return { canceled: true, ...(await consoleBoot.getState()) };
    consoleBoot.addCustomStartupApp({ path: picked });
    const st = await consoleBoot.getState();
    send('fork:consoleBootState', st);
    return st;
  });
  handle('fork:console:removeStartupApp', async o => {
    consoleBoot.removeCustomStartupApp(str(obj(o).id, 120));
    const st = await consoleBoot.getState();
    send('fork:consoleBootState', st);
    return st;
  });
  handle('fork:console:runStartupApps', () => consoleBoot.startCustomGamingApps());
  handle('fork:console:goDesktop', async o => {
    const res = await consoleBoot.enterDesktopMode(obj(o));
    if (deps && typeof deps.goDesktop === 'function') {
      try { deps.goDesktop(); } catch (e) { logf('goDesktop failed:', e.message); }
    }
    return res;
  });

  // Notifications Center
  handle('fork:notifications:list', o => notifications.list(obj(o)));
  handle('fork:notifications:summary', () => notifications.getSummary());
  handle('fork:notifications:markRead', o => notifications.markRead(obj(o)));
  handle('fork:notifications:dismiss', o => notifications.dismiss(obj(o)));
  handle('fork:notifications:setDnd', o => notifications.setDnd(obj(o)));

  // Steam Downloads & Updates
  handle('fork:steamFriends:state', o => (steamFriends ? steamFriends.getState({ force: !!obj(o).force }) : { status: 'sem-chave', friends: [], online: 0, total: 0 }));
  handle('fork:steamDownloads:state', o => steamDownloads.getState({ force: !!obj(o).force }));
  handle('fork:steamDownloads:refreshOwned', o => steamDownloads.refreshOwned({ force: !!obj(o).force }));
  handle('fork:steamDownloads:setConfig', o => {
    const p = obj(o);
    const patch = {};
    if (Object.prototype.hasOwnProperty.call(p, 'steamId')) patch.steamId = str(p.steamId, 32);
    if (Object.prototype.hasOwnProperty.call(p, 'apiKey')) patch.apiKey = str(p.apiKey, 128);
    if (Object.prototype.hasOwnProperty.call(p, 'keepAwake')) patch.keepAwake = p.keepAwake !== false;
    return steamDownloads.setConfig(patch);
  });
  handle('fork:steamDownloads:action', o => {
    const p = obj(o);
    return steamDownloads.triggerAction({ action: str(p.action, 24), appid: str(p.appid, 16) });
  });

  // Contas da Epic e da GOG: a loja vale só se existir em lojas-contas, e o jogo só se for da conta
  handle('fork:lojas:state', () => lojasContas.estado());
  handle('fork:lojas:login', id => lojasContas.login(str(id, 12)));
  handle('fork:lojas:refresh', id => lojasContas.atualizar(str(id, 12)));
  handle('fork:lojas:logout', id => lojasContas.desconectar(str(id, 12)));
  handle('fork:lojas:install', id => lojasContas.instalar(str(id, 120)));

  handle('fork:steam:uninstall', id => steamUninstall.uninstall(str(id, 16))); // só pede à Steam; quem apaga é ela

  // Music Hub (YouTube Music WebContentsView + Spotify PKCE/Web API)
  handle('fork:music:state', () => musicHub.getState());
  handle('fork:music:ytShow', o => musicHub.ytShow(obj(o)));
  handle('fork:music:ytBounds', o => musicHub.ytBounds(obj(o)));
  handle('fork:music:ytHide', () => musicHub.ytHide());
  handle('fork:music:ytNav', o => musicHub.ytNav(str(obj(o).action, 16)));
  handle('fork:music:ytDestroy', () => musicHub.ytDestroy());
  handle('fork:music:ytLocalOverview', () => musicHub.ytLocalOverview());
  handle('fork:music:ytLocalPair', () => musicHub.ytLocalPair());
  handle('fork:music:ytLocalSearch', o => musicHub.ytLocalSearch(str(obj(o).query, 120)));
  handle('fork:music:ytLocalRecommendations', o => musicHub.ytLocalRecommendations({ mood: str(obj(o).mood, 24) }));
  handle('fork:music:ytLocalSavePlaylist', o => musicHub.ytLocalSavePlaylist({
    playlistId: str(obj(o).playlistId, 96),
    url: str(obj(o).url, 320),
    title: str(obj(o).title, 120),
    author: str(obj(o).author, 80),
    cover: str(obj(o).cover, 400),
    videoId: str(obj(o).videoId, 32)
  }));
  handle('fork:music:ytLocalRemovePlaylist', o => musicHub.ytLocalRemovePlaylist(str(obj(o).playlistId, 96)));
  handle('fork:music:ytLocalPlayPlaylist', o => musicHub.ytLocalPlayPlaylist({
    playlistId: str(obj(o).playlistId, 96),
    title: str(obj(o).title, 120),
    videoId: str(obj(o).videoId, 32)
  }));
  handle('fork:music:ytLocalControl', o => musicByUser().ytLocalControl({
    action: str(obj(o).action, 20),
    volume: obj(o).volume
  }));
  handle('fork:music:ytLocalPlayIndex', o => musicByUser().ytLocalPlayIndex(Number(obj(o).index)));
  handle('fork:music:ytLocalPlayVideo', o => musicByUser().ytLocalPlayVideo(str(obj(o).videoId, 32)));
  handle('fork:music:ytLocalSetConfig', o => musicHub.setYtLocalConfig({
    url: obj(o).url,
    provider: obj(o).provider,
    clearToken: !!obj(o).clearToken
  }));
  handle('fork:music:openClientSite', o => musicHub.openYtClientSite(str(obj(o).kind, 16)));
  handle('fork:music:companionStatus', () => (companionInstaller ? companionInstaller.getPearStatus() : { installed: false }));
  handle('fork:music:companionInstall', () => (companionInstaller ? companionInstaller.installPear() : { ok: false }));
  handle('fork:music:companionLaunch', () => launchPearPaused());
  // [FORK] Apps do Console (docs/APPS-CONSOLE-PLAN.md): os caminhos são conferidos dentro do file-manager.js
  handle('fork:files:places', () => files.places());
  handle('fork:files:list', o => files.list({ dir: str(obj(o).dir, 2000) }));
  handle('fork:files:thumb', o => files.thumb({ path: str(obj(o).path, 2000), size: Number(obj(o).size) || 0 }));
  handle('fork:files:open', o => files.open({ path: str(obj(o).path, 2000), confirmed: obj(o).confirmed === true }));
  handle('fork:files:favorite', o => files.favorite({ path: str(obj(o).path, 2000), on: obj(o).on === true }));
  handle('fork:files:mkdir', o => files.mkdir({ dir: str(obj(o).dir, 2000), name: str(obj(o).name, 300) }));
  handle('fork:files:rename', o => files.rename({ path: str(obj(o).path, 2000), name: str(obj(o).name, 300) }));
  handle('fork:files:trash', o => files.trash({ paths: obj(o).paths }));
  handle('fork:files:transfer', o => files.transfer({ op: str(obj(o).op, 8), paths: obj(o).paths, dir: str(obj(o).dir, 2000), conflict: str(obj(o).conflict, 8) }));
  handle('fork:files:extract', o => files.extract({ path: str(obj(o).path, 2000) }));
  handle('fork:files:cancel', o => files.cancel({ id: Number(obj(o).id) || 0 }));
  handle('fork:files:status', () => files.status());
  // jogos Web: o endereço só entra aqui, e a tela nunca o recebe de volta na Biblioteca
  handle('fork:webgames:add', o => webGames.add({ url: str(obj(o).url, 2001), title: str(obj(o).title, 200) }));
  handle('fork:webgames:get', o => { const g = webGames.find(str(obj(o).id, 24)); return g ? { ok: true, id: g.id, title: g.title, url: g.url } : { ok: false }; });
  handle('fork:webgames:update', o => webGames.update({ id: str(obj(o).id, 24), ...(typeof obj(o).title === 'string' ? { title: str(o.title, 200) } : {}), ...(typeof obj(o).url === 'string' ? { url: str(o.url, 2001) } : {}) }));
  handle('fork:webgames:paste', o => webGames.paste(str(obj(o).id, 24)));
  handle('fork:webgames:remove', o => webGames.remove(str(obj(o).id, 24)));
  handle('fork:web:open', o => webApps.open({ id: str(obj(o).id, 24), force: obj(o).force === true, url: str(obj(o).url, 2000), ...(obj(o).desktop === true ? { desktop: true } : {}) }));
  handle('fork:web:corner', () => webApps.toCorner());
  handle('guide:corner', o => { // sem página aberta, só carrega o módulo quando pedem para abrir direto no canto
    const { action, value } = obj(o);
    const act = str(action, 12);
    if (act !== 'open' && !vivo(webApps)) return { on: false };
    return webApps.cornerDo({ action: act, value: typeof value === 'number' ? value : str(value, 16) });
  });
  handle('fork:web:visible', o => webApps.visible({ on: obj(o).on === true }));
  handle('fork:web:key', o => webApps.key({ key: str(obj(o).key, 12) }));
  handle('fork:web:text', o => webApps.text({ text: str(obj(o).text, 200), submit: obj(o).submit === true }));
  handle('fork:web:point', o => webApps.point({ dx: Number(obj(o).dx), dy: Number(obj(o).dy), sy: Number(obj(o).sy), on: obj(o).on }));
  handle('fork:web:answer', o => webApps.answer({ n: str(obj(o).n, 12), yes: obj(o).yes === true }));
  handle('fork:web:go', o => webApps.go({ to: str(obj(o).to, 12) }));
  handle('fork:web:browser', () => webApps.browserState());
  handle('fork:web:favorite', o => webApps.favorite({ url: str(obj(o).url, 2000), on: obj(o).on === true }));
  handle('fork:web:clear', () => webApps.clear());
  handle('fork:web:close', () => webApps.close());
  handle('fork:discord:state', () => discordHub.getState());
  handle('fork:discord:setConfig', o => discordHub.setConfig(obj(o)));
  handle('fork:discord:reconnect', () => discordHub.connect());
  handle('fork:discord:openDevPortal', () => discordHub.openDevPortal());
  handle('fork:discord:webShow', o => discordHub.webShow(obj(o)));
  handle('fork:discord:webBounds', o => discordHub.webBounds(obj(o)));
  handle('fork:discord:webHide', () => discordHub.webHide());
  handle('fork:discord:webNav', o => discordHub.webNav(str(obj(o).action, 16)));
  handle('fork:discord:webDestroy', () => discordHub.webDestroy());
  handle('fork:discord:companionStatus', () => (companionInstaller ? companionInstaller.getDiscordStatus() : { installed: false }));
  handle('fork:discord:companionInstall', () => (companionInstaller ? companionInstaller.installDiscord() : { ok: false }));
  handle('fork:discord:companionLaunch', async () => {
    if (!companionInstaller) return { ok: false };
    const r = companionInstaller.launchDiscord();
    if (discordHub) {
      setTimeout(() => { discordHub.connect().catch(err => logf('discord launch connect failed:', err.message)); }, 3500);
    }
    return r;
  });
  handle('fork:diagnostics:recent', o => ({
    events: diagnostics ? diagnostics.getRecent(Number(obj(o).limit) || 80, !!obj(o).onlyErrors) : [],
    paths: diagnostics ? diagnostics.getPaths() : null
  }));
  handle('fork:diagnostics:openFolder', async () => {
    if (!diagnostics) return { ok: false };
    const p = diagnostics.getPaths();
    const target = p.projectLogsDir || p.userLogsDir;
    if (target) await deps.shell.openPath(target);
    return { ok: !!target, dir: target };
  });
  handle('fork:music:spotifySetConfig', o => musicHub.setSpotifyConfig({ clientId: str(obj(o).clientId, 80) }));
  handle('fork:music:spotifyConnect', () => musicHub.spotifyConnect());
  handle('fork:music:spotifyDisconnect', () => musicHub.spotifyDisconnect());
  handle('fork:music:spotifyOverview', () => musicHub.spotifyOverview());
  handle('fork:music:spotifySearch', o => musicHub.spotifySearch(str(obj(o).query, 120)));
  handle('fork:music:spotifyPlay', o => {
    const p = obj(o);
    return musicHub.spotifyPlay({ uri: str(p.uri, 80), contextUri: str(p.contextUri, 80), deviceId: str(p.deviceId, 80) });
  });
  handle('fork:music:spotifyControl', o => {
    const p = obj(o);
    return musicHub.spotifyControl({ action: str(p.action, 24), deviceId: str(p.deviceId, 80), volume: p.volume });
  });
  handle('fork:manuals:get', o => gameManuals.get(str(obj(o).gameId, 256)));
  handle('fork:manuals:setProgress', o => {
    const p = obj(o);
    return gameManuals.setProgress({ gameId: str(p.gameId, 256), page: p.page, total: p.total });
  });
  handle('fork:manuals:import', o => {
    const p = obj(o);
    return gameManuals.importLocal({ gameId: str(p.gameId, 256), mode: str(p.mode, 16) });
  });
  handle('fork:manuals:remove', o => gameManuals.removeLocal(str(obj(o).gameId, 256)));
  handle('fork:mods:state', o => mods.getState(str(obj(o).gameId, 256)));
  handle('fork:mods:config', () => mods.getConfig());
  handle('fork:mods:setConfig', o => mods.setConfig({ stagingDir: str(obj(o).stagingDir, 1000) }));
  handle('fork:mods:pickStaging', () => mods.pickStagingDir());
  handle('fork:mods:pickGameDir', o => mods.pickGameDir({ gameId: str(obj(o).gameId, 256) }));
  handle('fork:mods:add', o => {
    const p = obj(o);
    return mods.addMod({ gameId: str(p.gameId, 256), mode: str(p.mode, 16), name: str(p.name, 80), targetSubdir: str(p.targetSubdir, 120) });
  });
  handle('fork:mods:toggle', o => {
    const p = obj(o);
    return mods.toggleMod({ gameId: str(p.gameId, 256), modId: str(p.modId, 80), enabled: typeof p.enabled === 'boolean' ? p.enabled : undefined });
  });
  handle('fork:mods:reorder', o => {
    const p = obj(o);
    return mods.reorderMod({ gameId: str(p.gameId, 256), modId: str(p.modId, 80), direction: str(p.direction, 12) });
  });
  handle('fork:mods:remove', o => {
    const p = obj(o);
    return mods.removeMod({ gameId: str(p.gameId, 256), modId: str(p.modId, 80) });
  });
  handle('fork:cloudStorage:get', () => cloudStorage().get());
  handle('fork:mods:cloudState', o => modsCloud().getState({ gameId: str(obj(o).gameId, 256) }));
  handle('fork:mods:cloudUpload', o => {
    const p = obj(o);
    return modsCloud().upload({ gameId: str(p.gameId, 256), force: p.force === true, revisao: str(p.revisao, 100) });
  });
  handle('fork:mods:cloudDownload', o => modsCloud().download({ gameId: str(obj(o).gameId, 256) }));
  handle('fork:mods:cloudRemove', o => modsCloud().remove({ gameId: str(obj(o).gameId, 256) }));
  handle('fork:mods:cloudCancel', o => {
    const gameId = str(obj(o).gameId, 256);
    const cloud = modsCloud().cancel({ gameId });
    return cloud.ok ? cloud : modsImport().cancel({ gameId });
  });
  handle('fork:mods:importScan', o => modsImport().scan({ gameId: str(obj(o).gameId, 256) }));
  handle('fork:mods:importPickRoot', o => modsImport().pickRoot({ gameId: str(obj(o).gameId, 256) }));
  handle('fork:mods:importRun', o => {
    const p = obj(o);
    return modsImport().run({ gameId: str(p.gameId, 256), perfis: (Array.isArray(p.perfis) ? p.perfis : []).slice(0, 50).map(x => str(x, 64)) });
  });
}

// folders open in Explorer; a file is shown selected (never launched)
async function openSafely(target) {
  const st = await fsx.statOrNull(target);
  if (!st) throw new Error(t('Caminho não encontrado.'));
  if (st.isDirectory()) {
    const err = await deps.shell.openPath(target);
    if (err) throw new Error(err);
  } else {
    deps.shell.showItemInFolder(target);
  }
}

// ---------- life cycle ----------

// [FORK] capas automáticas (docs/CAPAS-AUTO-PLAN.md). steamgrid/covers usam o net do Electron: carregados aqui,
// e fora do Electron (testes) a passada fica desligada com um log
function createAutoArtFor(d, dataDir) {
  let steamgrid = null, covers = null, fetchFn = null;
  try { steamgrid = require('../steamgrid'); covers = require('../covers'); fetchFn = require('electron').net.fetch; }
  catch (e) { logf('auto-art desligado (fora do Electron?):', e.message); return null; }
  const mgr = createAutoArt({
    dataDir, log: d.log, steamgrid, match: covers.sgMatch, lookupNames: covers.lookupNames,
    fetch: fetchFn, isImageBuf: require('../imgcheck').isImageBuf,
    isGameRunning: () => !!(d.isGameRunning && d.isGameRunning()),
    autoEnabled: () => { const c = d.getCfg ? d.getCfg() : null; return !(c && c.ui && c.ui.autoCovers === false); },
    hasManualArt: (id, kind) => kind === 'hero' && !!gameArt(id, 'hero'),
    steamGate: createSteamGate({ dataDir, cleanTitle: d.cleanArtTitle, log: d.log }),
    onLoaded: () => { if (d.onLocalLibraryChanged) d.onLocalLibraryChanged(); send('library:changed', { covers: 1 }); },
    onProgress: info => send('fork:autoArtProgress', info),
    onFound: rep => {
      if (rep.got) { if (d.onLocalLibraryChanged) d.onLocalLibraryChanged(); send('library:changed', { covers: rep.got }); }
      if (!rep.got || !notifications) return;
      notifications.push({
        category: 'system', icon: 'system', showToast: false,
        title: rep.got === 1 ? '1 capa nova' : `${rep.got} capas novas`,
        body: rep.missed ? `Do SteamGridDB · ${rep.missed} jogo(s) sem capa para escolher` : 'Do SteamGridDB'
      });
    }
  });
  mgr.load().catch(e => logf('auto-art load:', e.message));
  return mgr;
}

/**
 * deps: { app, handle, shell, openDialog, log, getWin, getCfg, getLastLib, loadHistory, fileUrl,
 *         padwatch, homemenu, pcgames, invalidateRoots, onLocalLibraryChanged }
 */
function init(d) {
  deps = d;
  setLogSobDemanda(logf); // [FORK] fatia 3
  if (global.FORK_COMPILE_CACHE) { const c = global.FORK_COMPILE_CACHE; logf(`[fork:entrada] cache de compilação ${c.ligado ? 'ligado em ' + c.pasta : 'desligado' + (c.msg ? ': ' + c.msg : '')}`); } // [FORK] fatia 2
  achievementsAutoSynced = false;
  achievementsPopulatePromise = null;
  clearTimeout(achievementsSyncTimer);
  achievementsSyncTimer = null;
  const dataDir = d.app.getPath('userData');
  emuHotkeys.init(dataDir, logf, d.getCfg, null, () => {
    if (!profiles) return { id: 'default', name: '' };
    const id = profiles.activeId() || 'default';
    const found = (profiles.list() || []).find(p => p && p.id === id);
    return { id, name: (found && found.name) || '' };
  });
  const appRootDir = typeof d.appRoot === 'function' ? d.appRoot() : path.resolve(__dirname, '..', '..');
  const appVer = typeof d.app.getVersion === 'function' ? d.app.getVersion() : '';
  diagnostics = createDiagnosticsLogger({ dataDir, projectRoot: appRootDir, appVersion: appVer });
  diagnostics.info('app.init', { isPackaged: !!d.app.isPackaged, platform: process.platform });
  if (freezeTracker) freezeTracker.stop();
  freezeTracker = createFreezeTracker({ record: (level, event, meta) => { if (diagnostics) diagnostics.record(level, event, meta); } });
  freezeTracker.start();
  if (lifecycle) lifecycle.dispose();
  lifecycle = createLifecycleTrace({ app: d.app, diagnostics, dataDir, log: logf,
    beforeForceExit: () => { if (d.padwatch && d.padwatch.taskbarSync) d.padwatch.taskbarSync(true); } }); // the watchdog gives the taskbar back
  lifecycle.install();
  if (bootCoord) bootCoord.dispose();
  bootCoord = createBootCoordinator({
    idleMs: 15000,
    bgQuietMs: 4000,
    stepGapMs: 350,
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    log: d.log
  });
  if (startupFocus) startupFocus.dispose();
  startupFocus = createStartupFocusGuard({
    getWin: d.getWin,
    padwatch: d.padwatch,
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    isGuideOpen: () => !!(d.homemenu && d.homemenu.isOpen && d.homemenu.isOpen()),
    ensurePadwatch: () => { if (typeof d.ensurePadwatch === 'function') d.ensurePadwatch(); },
    getFocusedWindow: () => {
      try { const { BrowserWindow } = require('electron'); return BrowserWindow && BrowserWindow.getFocusedWindow ? BrowserWindow.getFocusedWindow() : null; }
      catch { return null; }
    },
    log: d.log
  });
  achievementToast = createAchievementToast({ getWindow: d.getWin, log: d.log, onShown: event => { if (event.live) achievementEffects(d, event); } });
  notifications = createNotificationsManager({
    dataDir,
    log: d.log,
    onChanged: summary => send('fork:notificationsChanged', summary),
    onToast: payload => achievementToast && achievementToast.push(payload)
  });
  autoArt = createAutoArtFor(d, dataDir);
  createRa(d, dataDir);
  achievements = createAchievementsManager({ dataDir, enrichDelayMs: process.env.ORBITALS_DATA_DIR ? Number(process.env.ORBITALS_ENRICH_MS) || 0 : 30000, getShelves: () => lastShelves.length ? lastShelves : (d.getLastLib ? d.getLastLib() : []),
    getSteamPath: () => { if (d.getSteamPath) return d.getSteamPath() || ''; const cfg = d.getCfg(); return cfg && cfg.steam && cfg.steam.path || ''; },
    getSteamCredentials: () => credenciaisSteam(),
    getEmulatorProgress: d.getAchievements,
    getRaShelfProgress: d.getRaShelfProgress, getRaConta: raUsuario,
    fileUrl: d.fileUrl, getCoverOptions: d.getCoverOptions, diagnostics, log: d.log, onEvent: event => {
      if (event.type === 'sync-progress') {
        send('fork:achievementsSyncProgress', { done: event.done || 0, total: event.total || 0, foundNew: event.foundNew || 0, active: !!event.active });
        return;
      }
      send('fork:achievementsChanged', { type: event.type });
      if (event.type === 'unlock' || event.type === 'complete') {
        const achName = event.achievement && event.achievement.name || 'Conquista';
        const gameTitle = event.game && event.game.title || '';
        const achSettings = event.settings || {};
        const achGameId = event.game && (event.game.id || event.game.libraryId) || '';
        const avisar = () => {
          notifications.push({
            category: 'achievement',
            title: event.type === 'complete' ? t('Jogo 100% concluído') : t('Conquista desbloqueada'),
            body: gameTitle ? `${achName} · ${gameTitle}` : achName,
            gameId: achGameId,
            icon: 'achievement',
            thumb: event.achievement && event.achievement.icon || '',
            showToast: true,
            toastPayload: { ...event, live: true },
            action: achGameId ? { type: 'open-game-tab', gameId: achGameId, tab: 'achievements' } : null
          });
          if (!achSettings.toastEnabled) achievementEffects(d, event);
        };
        // print limpo: o aviso espera a foto; vibração e print com o aviso esperam ele aparecer (onShown)
        if (achSettings.screenshotKind === 'clean') achievementShot.antes(event, avisar);
        else avisar();
        if (achSettings.clipOnAchievement && videoRecorder) {
          setTimeout(() => {
            if (!videoRecorder) return;
            videoRecorder.saveReplayClip({ gameName: gameTitle })
              .then(r => {
                if (r && r.ok && r.file && captures) {
                  return captures.organizeNow({ onlyFiles: [r.file], suppressEvent: true });
                }
              })
              .catch(e => logf('achievement clip failed:', e.message));
          }, 2500).unref();
        }
      }
    } });
  activeSessionFile = path.join(dataDir, 'active-session.json');
  clearActiveSession();
  coverDir = path.join(dataDir, 'local-covers');
  achSoundsDir = path.join(dataDir, 'achievement-sounds');
  platformMeta.init(dataDir);
  news.init({ userDataDir: dataDir, log: d.log, fileUrl: d.fileUrl });
  // matéria completa dentro do app (CONSOLE-AJUSTES-PLAN 2b): imagens numa pasta temporária, limpa agora e ao sair
  newsReader = createNewsReader({ dataDir, lookupUrl: news.urlOf, localizeImage: news.localizeImage, readCapped: news.readCapped, strip: news.stripMarkup, log: d.log });
  newsReader.clear().catch(e => d.log('[fork:news-reader] limpeza inicial:', e.message));
  artDataDir = dataDir;
  // índice dos ícones e fundos escolhidos: lido uma vez, assíncrono; se a biblioteca já montou sem ele, refaz uma vez
  loadGameArtIndex(dataDir, d.log)
    .then(n => { if (n && d.gameArtChanged) d.gameArtChanged('', 'hero'); })
    .catch(e => d.log('[fork:image-search] índice de arte:', e.message));
  imageSearch = d.setCoverFile ? createImageSearch({ dataDir, log: d.log, saveCover: d.setCoverFile, onArt: d.gameArtChanged }) : null;
  saveVault.init({ userDataDir: dataDir, log: d.log });
  scheduleSaveVaultAuto({ runInitial: true });
  collections = createCollectionsManager({
    dataDir,
    fileUrl: d.fileUrl,
    openDialog: d.openDialog,
    getWin: d.getWin,
    invalidateRoots: d.invalidateRoots,
    log: d.log
  });
  gameManuals = createGameManualsManager({
    dataDir,
    fileUrl: d.fileUrl,
    openDialog: d.openDialog,
    getWin: d.getWin,
    invalidateRoots: d.invalidateRoots,
    log: d.log
  });
  gameNotes = createGameNotesManager({
    dataDir,
    fileUrl: d.fileUrl,
    openDialog: d.openDialog,
    getWin: d.getWin,
    invalidateRoots: d.invalidateRoots,
    log: d.log
  });
  deviceIdentity = createDeviceIdentity({
    dataDir,
    getHubDeviceName: () => (hubSync ? hubSync.getDeviceName() : ''),
    probe: () => hubSyncMod().probeHardwareSpecs(typeof d.app.getVersion === 'function' ? d.app.getVersion() : '1.0.0'),
    log: d.log
  });
  activity.init({ userDataDir: dataDir, log: d.log, metaLookup, getDeviceId: () => deviceIdentity.deviceId(), describeDevice: id => deviceIdentity.describe(id),
    getProfileId: () => (profiles ? profiles.activeId() : ''), profileAt: ts => (profiles ? profiles.whoAt(ts) : '') }); // [FORK] Multi conta fatia 3
  activity.load(d.loadHistory());

  captures = createCapturesManager({
    // Win+PrtSc e (guia da ASUS) o Ally gravam aqui, fora das pastas da galeria: só avisa
    watchFolders: () => { try { return process.env.ORBITALS_DATA_DIR ? [] : [path.join(d.app.getPath('pictures'), 'Screenshots'), path.join(d.app.getPath('videos'), 'Capture')]; } catch (e) { logf('pictures folder unknown:', e.message); return []; } },
    dataDir,
    log: d.log,
    diagnostics,
    getShelves: () => lastShelves,
    // [FORK] Multi conta fatia 3: a capture is whoever was active when it was taken (the timeline, D4 before it)
    isMine: ms => { const me = profiles ? profiles.activeId() : ''; return !me || profiles.whoAt(ms) === me; },
    getSessions: () => { try { const s = activity.load(); return (s && s.sessions) || []; } catch (e) { logf('sessions read failed:', e.message); return []; } },
    fileUrl: d.fileUrl,
    trashItem: p => d.shell.trashItem(p),
    onShotFailed: () => { if (notifications) notifications.push({ category: 'capture', icon: 'capture', title: t('Não deu para salvar o print'), showToast: true, forceToast: true }); },
    onChanged: info => {
      send('fork:capturesChanged', info || {});
      if (info && info.captured && notifications) {
        if (sessionActive) {
          if (info.file) sessionCaptures.files.add(path.resolve(String(info.file)).toLowerCase());
          sessionCaptures.count += Number(info.captured) || 1;
          if (info.thumb) {
            sessionCaptures.lastThumb = info.thumb;
            sessionCaptures.thumbs = [info.thumb, ...sessionCaptures.thumbs.filter(u => u !== info.thumb)].slice(0, 3);
          }
        }
        const capThumb = info.thumb || (info.gameId ? coverLookup(info.gameId) : '') || '';
        notifications.push({
          category: 'capture',
          title: t('Captura salva'),
          body: info.folder ? t('Print salvo na pasta {pasta}', { pasta: info.folder }) : info.gameTitle ? t('Nova captura em {jogo}', { jogo: info.gameTitle }) : t('Nova captura adicionada à galeria'),
          gameId: info.gameId || '',
          icon: 'capture',
          thumb: capThumb,
          showToast: true,
          forceToast: info.reason === 'atalho' || info.reason === 'externo', // a pessoa apertou o botão: a resposta sai mesmo com "Silenciar em jogo"
          toastPayload: {
            type: 'notification',
            title: t('Captura salva'),
            name: info.gameTitle || t('Galeria de Capturas'),
            description: info.folder ? t('Print salvo na pasta {pasta}', { pasta: info.folder }) : 'Nova captura registrada com sucesso.',
            icon: capThumb,
            settings: { toastPosition: 'bottom-right', toastStyle: 'compact', toastScale: 100, toastSeconds: 3, toastSound: false }
          },
          action: { type: 'open-section', section: 'captures' }
        });
      }
    }
  });
  libChecks = createLibraryChecks({ dataDir, log: d.log });
  localLib = createLocalLibraryManager({
    dataDir,
    log: d.log,
    onLibraryChanged: () => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1 }); },
    onProgress: info => send('fork:localProgress', info)
  });
  exeIcons = createExeIconManager({
    dataDir,
    getFileIcon: (d && d.app && typeof d.app.getFileIcon === 'function')
      ? (p, opts2) => d.app.getFileIcon(p, opts2)
      : null,
    waitIdle: () => (bootCoord ? bootCoord.waitBackgroundIdle() : null),
    onExtracted: n => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1, icons: n }); send('fork:local:iconsUpdated', {}); },
    log: d.log
  });
  if (localWatch) localWatch.stop();
  localWatch = createLocalWatcher({
    // a folder saved before D4 (a whole disk, Program Files...) is not watched: a recursive watch would see the whole drive
    getFolders: safeFolders({ list: () => localLib.getFolders(), reason: p => dangerousRootReason(p, { appDataDir: dataDir, kind: 'save' }), log: logf }),
    scan: () => localLib.scanNow(),
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    log: d.log,
    onNewGames: list => {
      if (!notifications) return;
      const n = list.length;
      const names = list.slice(0, 3).map(g => g.nome).join(', ') + (n > 3 ? ` e mais ${n - 3}` : '');
      notifications.push({
        category: 'system', icon: 'new-game', showToast: true,
        title: t({ one: 'Jogo novo nas suas pastas', other: '{n} jogos novos nas suas pastas' }, { n }),
        body: `${names}. ` + t('Abra para escolher o que entra na biblioteca.'),
        dedupeKey: `local-new:${list.map(g => g.pastaRaiz).sort().join('|').slice(0, 180)}`, dedupeWindowMs: 7 * 86400000,
        action: { type: 'open-tool', tool: 'local-scan' }
      });
    }
  });
  // JOGOS-LOCAIS-SAUDE fatia 4: uma vez por semana confere os jogos locais, corrige sozinho o que é certo (D6) e avisa
  // do resto com o atalho [Corrigir] (D7). Nunca com jogo aberto; nada no boot (o timer espera e é unref).
  // VARREDURA-BIBLIOTECA: relê consoles, lojas, a conta da Steam e as pastas locais, e grava o saldo no histórico
  const bootAt = Date.now();
  libScan = createLibraryScan({
    systems: () => (d.scanSystems ? d.scanSystems() : []),
    hasSteam: () => !!(d.getCfg && d.getCfg() && d.getCfg().steam && d.getCfg().steam.enabled),
    hasLocal: () => localLib.getFolders().length > 0 || localLib.getShelfEntries().length > 0,
    scanLibrary: async () => {
      // as recompilações só são lidas alguns segundos depois do boot: sem isto, a primeira varredura não as contaria
      if (recomp) await recomp.refresh().catch(e => logf('library scan, recomp:', e.message));
      if (quiver) await quiver.refresh().catch(e => logf('library scan, quiver:', e.message));
      if (quiex) await quiex.refresh().catch(e => logf('library scan, quiex:', e.message));
      if (recompManual) await recompManual.scan().catch(e => logf('library scan, recomp folders:', e.message));
      return d.scanLibrary ? d.scanLibrary() : lastShelves;
    },
    steamAccount: async () => {
      if (!steamDownloads) return null;
      const r = await steamDownloads.refreshOwned({ force: true });
      if (!r || !r.ok) return r && /^missing_/.test(r.reason) ? null : { erro: true };
      return { steamId: (r.state.config || {}).steamId, notInstalled: r.state.notInstalled };
    },
    localCheck: async () => {
      const r = await localLib.autoCheck();
      const s = await localLib.scanNow();
      r.achados = ((s && s.found) || []).filter(x => !x.jaExiste && !x.mudouDeLugar).map(x => x.nome); // D3: só conta, quem escolhe é a pessoa
      r.novos = r.achados.length;
      return r;
    },
    checks: libChecks,
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    onProgress: v => send('fork:libraryScan', v),
    onChanged: () => { send('library:changed', { localLib: 1 }); fanGames.suggest(true).catch(e => logf('fan-games:', e.message)); }, // relê as estantes sem fechar a tela aberta
    log: d.log
  });
  const lastScan = () => Math.max(localLib.lastCheckAt() || 0, libScan.lastAt());
  if (localCheck) localCheck.stop();
  localCheck = createWeeklyCheck({
    getLast: lastScan,
    intervalMs: () => everyMs(profiles ? profiles.scanEvery() : '', lastScan(), bootAt),
    run: async () => {
      const r = await libScan.start({ tipo: 'auto' });
      if (!r.ok) throw new Error('jogo aberto');
      return { ...(r.local || { totalChecked: 0, fixed: [], moved: 0, gone: 0 }), log: r.entry };
    },
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    log: d.log,
    onResult: r => {
      if (!notifications || !r) return;
      const nFix = (r.fixed || []).length;
      const nAtt = (r.moved || 0) + (r.gone || 0);
      // jogo aberto durante a conferência: o aviso espera na central, sem toast (skill notificacoes)
      const quiet = sessionActive || !!(d.isGameRunning && d.isGameRunning());
      logf('local-check: checked', r.totalChecked, 'fixed', nFix, 'moved', r.moved, 'missing', r.gone);
      // emuladores e Steam (D9): só informam; o detalhe fica nos Logs da biblioteca
      const others = ((r.log && r.log.fontes) || []).filter(f => f.tipo !== 'local' && !f.naoLida && !f.suspeita && f.sumidos > 0);
      const nOther = others.reduce((a, f) => a + f.sumidos, 0);
      if (nAtt) {
        const parts = [];
        if (r.moved) parts.push(t({ one: '1 mudou de lugar', other: '{n} mudaram de lugar' }, { n: r.moved }));
        if (r.gone) parts.push(t({ one: '1 sumiu', other: '{n} sumiram' }, { n: r.gone }));
        if (nFix) parts.push(t({ one: '1 corrigido sozinho', other: '{n} corrigidos sozinhos' }, { n: nFix }));
        notifications.push({
          category: 'system', showToast: !quiet,
          title: t({ one: '1 jogo local precisa de atenção', other: '{n} jogos locais precisam de atenção' }, { n: nAtt }),
          body: parts.join(' · ') + '. ' + t('Abra para corrigir.'),
          dedupeKey: `local-attn:${(r.attentionIds || []).join('|').slice(0, 180)}`, dedupeWindowMs: 7 * 86400000,
          action: { type: 'open-tool', tool: 'local-fix' }
        });
      } else if (nFix) {
        const names = r.fixed.slice(0, 3).map(g => g.nome).join(', ') + (nFix > 3 ? ' ' + t('e mais {n}', { n: nFix - 3 }) : '');
        notifications.push({
          category: 'system', showToast: !quiet,
          title: t({ one: 'Caminho de 1 jogo corrigido', other: 'Caminhos de {n} jogos corrigidos' }, { n: nFix }),
          body: `${names}. ` + t('Eles tinham mudado de lugar; tempo jogado e capa continuam.'),
          dedupeKey: `local-fixed:${r.fixed.map(g => g.id).sort().join('|').slice(0, 180)}`, dedupeWindowMs: 7 * 86400000,
          action: { type: 'open-tool', tool: 'local' }
        });
      }
      // o resto da varredura: aviso próprio (dedupe próprio), para não sumir atrás do de Jogos Locais
      const sum = (r.log && r.log.resumo) || {};
      const news = [];
      if (sum.novos) news.push(t({ one: '1 jogo novo', other: '{n} jogos novos' }, { n: sum.novos }));
      if (sum.novosConta) news.push(t({ one: '1 novo na Steam sem instalar', other: '{n} novos na Steam sem instalar' }, { n: sum.novosConta }));
      if (nOther) news.push(t({ one: '1 não encontrado', other: '{n} não encontrados' }, { n: nOther }));
      if (news.length) {
        notifications.push({
          category: 'system', showToast: !quiet,
          title: t('A biblioteca mudou'), body: news.join(' · '),
          dedupeKey: `lib-scan:${r.log.at}`, dedupeWindowMs: 86400000,
          action: { type: 'open-tool', tool: 'library-scan' }
        });
      }
    }
  });
  if (recomp) recomp.stop();
  recomp = createRecompLauncher({
    root: recompRoot(d.app.getPath('appData')),
    dataDir,
    extraExe: () => recompExe,
    log: d.log,
    fetchFn: (() => { try { return require('electron').net.fetch; } catch (e) { return typeof fetch === 'function' ? fetch : null; } })(),
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    launch: exe => {
      const p = require('child_process').spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' });
      p.on('error', e => logf('RecompLauncher não abriu:', e.message));
      p.unref();
    },
    onChanged: () => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1, recomp: 1 }); },
    // P3: RecompLauncher's own sessions join the activity history; one that overlaps a session Orbitals already has
    // for the same game (the same play, seen twice) is left out
    onSessions: list => {
      const incoming = [];
      for (const g of list) {
        if (!g.sessions.length) continue;
        const mine = activity.byGame(g.id, 100000, { all: true }).recentSessions || []; // every account: a session is imported once
        for (const [startedAt, durationSec] of g.sessions) {
          if (durationSec < activity.MIN_SESSION_SEC) continue;
          const endedAt = startedAt + durationSec * 1000;
          if (mine.some(x => x.startedAt < endedAt + 120000 && x.endedAt > startedAt - 120000)) continue;
          incoming.push({ id: g.id, systemId: 'recomp', title: g.title, startedAt, durationSec, source: 'recomplauncher' });
        }
      }
      if (!incoming.length) return;
      const merged = activity.mergeSessions(incoming);
      if (merged.added) { logf('RecompLauncher: sessões importadas', merged.added); send('fork:activityChanged', { imported: merged.added }); }
    },
    notify: recompNotify
  });
  if (quiver) quiver.stop();
  quiver = createQuiverLauncher({
    root: quiverRoot(d.app.getPath('appData')),
    dataDir,
    log: d.log,
    fetchFn: (() => { try { return require('electron').net.fetch; } catch (e) { return typeof fetch === 'function' ? fetch : null; } })(),
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    launch: exe => {
      const p = require('child_process').spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' });
      p.on('error', e => logf('Quiver Launcher não abriu:', e.message));
      p.unref();
    },
    onChanged: () => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1, recomp: 1 }); },
    notify: recompNotify
  });
  if (quiex) quiex.stop();
  quiex = createQuiexLauncher({
    dataDir,
    appDataDir: d.app.getPath('appData'),
    log: d.log,
    onChanged: () => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1, quiex: 1 }); }
  });
  let perfilVisto = '', escaneioVisto = ''; // onChanged vem a cada favorito e jogo aberto, não só na troca de conta
  profiles = createProfiles({
    dataDir,
    log: d.log,
    initial: () => { const ui = (d.getCfg && d.getCfg() && d.getCfg().ui) || {}; return { name: ui.profileName, avatar: ui.profileAvatar }; },
    // another account: hours, sessions and Jogados recentemente are read again (slice 3)
    onChanged: (v, info) => {
      send('fork:profiles:changed', v);
      if (info && info.soCor) return;
      send('fork:activityChanged', { profile: v.active });
      const trocou = v.active !== perfilVisto, freq = `${v.active}|${profiles.scanEvery()}`;
      perfilVisto = v.active;
      if (trocou && raContas) raContas.trocarPerfil().catch(e => logf('[fork:ra] troca de perfil:', e.message));
      if (trocou && lojasContas) lojasContas.conferir().catch(e => logf('lojasContas', 'troca de perfil:', e.message)); // a conta da loja é por perfil (D11)
      if (freq !== escaneioVisto && localCheck) localCheck.reschedule(); // a frequência da varredura é por conta
      escaneioVisto = freq;
      if (repackAccessStateRef) repackAccessStateRef().then(st => send('fork:repackAccessChanged', st)).catch(e => logf('repackAccess onChanged:', e.message));
    }
  });
  profiles.load().then(async () => {
    if (raContas) raContas.iniciar().catch(e => logf('[fork:ra] início:', e.message));
    const list = await profiles.list();
    const required = !!(list && Array.isArray(list.accounts) && list.accounts.length >= 2 && !list.autoLogin);
    if (bootCoord) bootCoord.setProfileGate({ required });
    send('fork:activityChanged', { profile: profiles.activeId() });
  }).catch(e => {
    if (bootCoord) bootCoord.setProfileGate({ required: false });
    logf('profiles', 'falhou:', e.message);
  });
  if (!resumeHooked) {
    resumeHooked = true;
    try { require('electron').powerMonitor.on('resume', () => askWhoPlays('resume')); }
    catch (e) { logf('profiles', 'aviso de volta da suspensão indisponível:', e.message); }
  }
  onboarding = createOnboarding({ dataDir, log: d.log });
  emuStatus = require('./emu-status').createEmuStatus({ log: d.log });
  pcScan = sobDemanda('pc-scan', () => require('./pc-scan').createPcScan({ dataDir, log: d.log, changed: () => { deps.onLocalLibraryChanged(); send('library:changed', { pcStores: 1 }); } }));
  fsx.readJson(path.join(dataDir, 'recomp-launcher-path.json'), null)
    .then(j => { if (j && typeof j.exe === 'string' && /recomplauncher\.exe$/i.test(j.exe)) recompExe = j.exe; })
    .catch(e => logf('recomp: caminho do RecompLauncher ilegível:', e.message));
  recompManual = sobDemanda('recomp-manual', () => require('./recomp-manual').createRecompManual({
    dataDir,
    log: d.log,
    extract: require('./auto-updater').extractZipSafe,
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    onChanged: () => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1, recomp: 1 }); },
    notify: recompNotify
  }));
  const webTeste = !(d.app && d.app.isPackaged); // as variáveis do roteiro de teste não valem na versão instalada
  webGames = require('./web-games').createWebGames({
    dataDir,
    exe: process.execPath,
    exeArgs: process.defaultApp ? [path.resolve(__dirname, '..', '..')] : [], // rodando pelo código: o Electron precisa da pasta do app
    profileId: () => (profiles ? profiles.activeId() : ''),
    local: webTeste && !!process.env.ORBITALS_WEB_LOCAL,
    readClipboard: () => (webTeste && process.env.ORBITALS_WEB_COPIADO) || require('electron').clipboard.readText(),
    cloud: { hasKey: () => !!(hubSync && hubSync.hasKey()), exchange: games => hubSync.webGamesExchange(games) },
    log: d.log,
    onChanged: info => {
      d.onLocalLibraryChanged();
      send('library:changed', { localLib: 1 });
      const added = info && Array.isArray(info.added) ? info.added : [];
      if (added.length && notifications) {
        const title = added.length === 1
          ? t('Novo jogo Web disponível')
          : t('{n} novos jogos Web disponíveis', { n: added.length });
        const body = added.length === 1 ? added[0].title : added.slice(0, 3).map(g => g.title).join(', ');
        notifications.push({ category: 'library', icon: 'library', title, body, showToast: !sessionActive });
      }
    }
  });
  webGames.load().then(n => {
    if (n) { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1 }); }
    setTimeout(() => { if (webGames) webGames.syncCloud().catch(e => logf('jogos Web nuvem:', e.message)); }, 6000).unref();
  }).catch(e => logf('jogos Web: lista ilegível:', e.message));
  fanGames = createFanGamesModule(d, dataDir);
  recompUpdater = require('./recomp-updater').createRecompUpdater({
    recomp,
    recompManual,
    quiver,
    dataDir,
    fetchFn: typeof fetch === 'function' ? fetch : null,
    extract: require('./auto-updater').extractZipSafe,
    isGameRunning: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    processPaths: require('./recomp-updater').windowsProcessPaths,
    onProgress: st => {
      if (downloadPower) downloadPower.setBusy('recomp', !!(st && st.running));
      send('fork:recomp:updateProgress', st);
    },
    onDone: summary => {
      if (!notifications || !summary || (!summary.updated && !summary.compiled && !summary.failed)) return;
      const quiet = sessionActive || !!(d.isGameRunning && d.isGameRunning());
      const parts = [];
      if (summary.updated) parts.push(t({ one: '1 recompilação atualizada', other: '{n} recompilações atualizadas' }, { n: summary.updated }));
      if (summary.compiled) parts.push(t({ one: '1 compilada', other: '{n} compiladas' }, { n: summary.compiled }));
      if (summary.failed) parts.push(t({ one: '1 com erro', other: '{n} com erro' }, { n: summary.failed }));
      notifications.push({
        category: 'system', icon: 'system', showToast: !quiet,
        title: summary.updated || summary.failed ? t('Atualização de recompilações concluída') : t('Recompilação concluída'),
        body: summary.results && summary.results.length === 1 ? [summary.results[0].title, summary.results[0].error || summary.results[0].skippedCompile || parts.join(' · ')].join(': ') : parts.join(' · '),
        dedupeKey: `recomp:done:${Date.now()}`,
        dedupeWindowMs: 60000,
        action: { type: 'open-section', section: 'library' }
      });
    },
    log: d.log
  });
  const resolveGameInstallDir = async gameId => {
    const id = String(gameId || '').trim();
    const rawId = id.replace(/^pc:/i, '');
    if (localLib) {
      const loc = localLib.getShelfEntries().find(g => g.id === id || g.id === rawId);
      if (loc && loc.dir) return loc.dir;
    }
    const rList = [...(recomp ? recomp.entries() : []), ...(quiver ? quiver.entries() : []), ...(recompManual ? recompManual.entries() : []), ...(quiex ? quiex.entries() : [])];
    const rc = rList.find(g => g.id === id || g.id === rawId);
    if (rc && (rc.dir || rc.exe)) return rc.dir || path.dirname(rc.exe);
    if (d.pcgames && d.pcgames.byId) {
      const pg = d.pcgames.byId(rawId) || d.pcgames.byId(id);
      if (pg && (pg.dir || pg.exe)) return pg.dir || path.dirname(pg.exe);
    }
    const sm = /^steam[-_:](\d+)$/i.exec(rawId);
    if (sm) {
      const appid = sm[1];
      const cfg = d.getCfg ? d.getCfg() : null;
      const sp = (d.getSteamPath && d.getSteamPath()) || (cfg && cfg.steam && cfg.steam.path) || '';
      const steam = require('../steam');
      const vdf = require('../vdf');
      const rootDir = steam.steamRoot(sp);
      if (rootDir) {
        const libs = await steam.probeLibraries(rootDir, { log: d.log, timeout: 4000 });
        for (const lib of libs) {
          const acf = path.join(lib, 'steamapps', `appmanifest_${appid}.acf`);
          try {
            const txt = await fsp.readFile(acf, 'utf8');
            const parsed = vdf.parse(txt.replace(/^\uFEFF/, ''));
            const installdir = parsed && vdf.get(parsed, 'AppState', 'installdir');
            if (installdir) return path.join(lib, 'steamapps', 'common', String(installdir));
          } catch (e) { logf('mods acf read:', e.message); }
        }
      }
    }
    return '';
  };
  gameInstallDir = resolveGameInstallDir;
  mods = sobDemanda('mods', () => require('./mods').createModsManager({
    dataDir,
    getGameDir: resolveGameInstallDir,
    isGameRunning: () => !!(sessionActive || (d.isGameRunning && d.isGameRunning())),
    isOwner: async () => {
      if (!profiles) return true;
      if (profiles.load) await profiles.load();
      const aid = profiles.activeId();
      return !aid || aid === 'p1';
    },
    openDialog: d.openDialog,
    getWin: d.getWin,
    trashItem: p => d.shell.trashItem(p),
    extractZip: require('./auto-updater').extractZipSafe,
    log: d.log
  }));
  const modsGameTitle = require('./mods-titulo').createGameTitle({
    getShelves: () => (lastShelves.length ? lastShelves : (d.getLastLib ? d.getLastLib() : [])) || [],
    cacheFile: path.join(dataDir, 'library-cache.json'), // o mesmo arquivo que a tela mostra ao abrir (main.js, libCacheFile)
    log: d.log
  });
  const modsShared = { mods, getTitle: modsGameTitle, emit: ev => send('fork:modsProgress', ev), log: d.log };
  // fora do sobDemanda de propósito: não têm timer nem vigia, então o aquecimento do boot não precisa carregá-los
  const once = make => { let made = null; return () => made || (made = make()); };
  modsCloud = once(() => require('./mods-cloud').createModsCloud({
    ...modsShared,
    request: (apiPath, opts) => hubSync.modsRequest(apiPath, opts),
    hasAccount: () => hubSync.hasKey()
  }));
  cloudStorage = once(() => require('./cloud-storage').createCloudStorage({
    request: (apiPath, opts) => hubSync.modsRequest(apiPath, opts), hasAccount: () => hubSync.hasKey(),
    readMirror: () => hubSync.readSaveMirror(), getDeviceName: () => hubSync.getDeviceName(), log: d.log
  }));
  modsImport = once(() => require('./mods-import').createModsImport({ ...modsShared, dataDir, openDialog: d.openDialog, getWin: d.getWin }));
  store = sobDemanda('store', () => require('./store').createStoreManager({ dataDir, log: d.log, getSteamPath: () => { const c = d.getCfg(); return (c && c.steam && c.steam.path) || ''; } }));
  guide = createSystemGuideManager({ dataDir, log: d.log });
  ally = ligarAllyAoGuia({ // M1/M2 do Ally: skill ally-botoes antes de mexer
    guide,
    dataDir,
    log: d.log,
    // a suíte de regressão rodada no próprio Ally não grava no controle que a pessoa está usando
    ...(process.env.ORBITALS_DATA_DIR && process.env.ORBITALS_SEM_CHIP ? { platform: 'isolado' } : {}),
    // (fatia 3, D6) aviso discreto a cada troca; o modo controle de todo boot não avisa (não é troca que a pessoa fez)
    onModeChanged: ({ hw, source, why }) => {
      if (source === 'boot' || !notifications) return;
      notifications.push({
        category: 'system',
        icon: 'pads',
        title: hw === 'desktop' ? t('Analógico: modo desktop') : t('Analógico: modo controle'),
        // (21/12) escolhido à mão, o Desktop avisa o que para de funcionar no Orbitals (o chip manda LB como Tab, RB como clique)
        body: source === 'auto' ? t('Automático · {motivo}', { motivo: String(why || '').replace(/^Automático: /, '') })
          : (hw === 'desktop' ? t('LB, RB e o Guia não funcionam no Orbitals neste modo') : t('Escolhido por você')),
        read: true, // (não acumula selo de não lidas a cada jogo aberto)
        dedupeKey: 'ally:mode:' + hw,
        dedupeWindowMs: 3000,
        showToast: true,
        forceToast: source === 'user'
      });
    }
  });
  perfOverlay = createPerfOverlay({ dataDir, getMainWindow: d.getWin, diagnostics, log: d.log });
  try {
    const savedPos = guide.getConfig().fpsOverlayPosition;
    if (savedPos) perfOverlay.setPosition(savedPos);
  } catch { /* ignore */ }
  updater = sobDemanda('auto-updater', () => require('./auto-updater').createAutoUpdaterManager({
    dataDir,
    appRoot: typeof d.appRoot === 'function' ? d.appRoot() : path.resolve(__dirname, '..', '..'),
    currentVersion: typeof d.app.getVersion === 'function' ? d.app.getVersion() : '1.0.0',
    isPackaged: !!d.app.isPackaged,
    installKind: process.platform === 'win32' && d.app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE ? 'pasta' : '', // [FORK] APP-INSTALADO-PLAN
    isGameRunning: () => !!(d.isGameRunning && d.isGameRunning()),
    flushConfig: () => { if (d.flushConfig) d.flushConfig(); },
    quitApp: () => {
      try { markUpdaterRestart(); } catch (e) { logf('markUpdaterRestart failed:', e && e.message); }
      if (d.app && typeof d.app.quit === 'function') d.app.quit();
    },
    onStateChanged: st => {
      send('fork:updaterState', st);
      if (st && st.hasUpdate && st.latestVersion && notifications) {
        notifications.push({
          category: 'system',
          title: t('Orbitals v{versao} disponível', { versao: st.latestVersion }),
          body: st.readyToInstall ? t('Atualização pronta para instalar ao reiniciar.') : t('Nova versão encontrada.'),
          icon: 'system',
          dedupeKey: `updater:${st.latestVersion}:${st.readyToInstall ? 'ready' : 'avail'}`,
          action: { type: 'open-settings', page: 'updates' }
        });
      }
    },
    log: d.log
  }));
  hubSync = sobDemanda('hub-sync', () => require('./hub-sync').createHubSyncManager({
    dataDir,
    // test environment (ORBITALS_DATA_DIR: medir.mjs, nao-regressao, dev-tema): never pick up the real Hub key from
    // Playnite and never send anything, or every test run pushes fake libraries to the owner's real Hub as "PC"
    // (seen 28/11/2026; dev-*.bat also copy data\hub-config.json with the real key)
    autoImportPlaynite: !process.env.ORBITALS_DATA_DIR,
    offline: !!process.env.ORBITALS_DATA_DIR,
    testHub: require('./hub-sync').testHubFromEnv(process.env), // só com ORBITALS_DATA_DIR e só 127.0.0.1
    currentVersion: typeof d.app.getVersion === 'function' ? d.app.getVersion() : '1.0.0',
    getShelves: () => (lastShelves.length ? lastShelves : (d.getLastLib ? d.getLastLib() : [])),
    getCfg: () => (d.getCfg ? d.getCfg() : {}),
    getSessions: () => { try { const s = activity.load(); return (s && s.sessions) || []; } catch { return []; } },
    isLocalSession: s => deviceIdentity.isLocal(s),
    getDevice: () => deviceIdentity.get(),
    onDeviceLinked: info => deviceIdentity.linkSiteDevice(info),
    onHubDeviceUpdated: info => deviceIdentity.updateFromHub(info),
    onKnownDevices: list => deviceIdentity.upsertKnown(list),
    onCloudSessions: list => activity.mergeCloudSessions(list),
    onSessionsPushed: ts => {
      const n = activity.markSessionsSynced(ts);
      if (n > 0) send('fork:activityChanged', { synced: n });
    },
    onNewDevices: added => {
      if (!notifications || !Array.isArray(added) || !added.length) return;
      const names = added.map(a => a.name).filter(Boolean).slice(0, 3).join(', ');
      notifications.push({
        category: 'system', icon: 'system', showToast: true,
        title: added.length === 1 ? 'Novo aparelho conectado' : `${added.length} novos aparelhos conectados`,
        body: names ? t('Sessões recebidas de {nomes}.', { nomes: names }) : t('Sessões recebidas de outro aparelho da sua conta.'),
        dedupeKey: `device:new:${added.map(a => a.deviceId).join(',')}`,
        dedupeWindowMs: 30 * 86400000
      });
    },
    getHistory: () => (d.loadHistory ? d.loadHistory() : {}),
    isGameRunning: () => !!(d.isGameRunning && d.isGameRunning()),
    onStateChanged: st => send('fork:hubState', st),
    log: d.log
  }));
  repackHub = sobDemanda('repack-hub', () => require('./repack-hub').createRepackHubManager({
    dataDir,
    openExternal: url => d.shell.openExternal(url),
    log: d.log
  }));
  volumeOsd = createVolumeOsd({ getWindow: d.getWin, log: d.log });
  consoleBoot = createConsoleBootManager({
    dataDir,
    onVolume: v => { volumeOsd.show(v).catch(e => logf('volume bar failed:', e.message)); },
    ...ganchosArmoury(() => ally, logf), // o Armoury Crate mexe no controle ao subir: o M1/M2 do Guia vai de novo
    // test data (ORBITALS_DATA_DIR, dev-*.bat and the scripts' isolated apps) never reads or writes the real Windows
    // sign-in (HKCU Winlogon Shell): an isolated test once turned off the owner's "Iniciar como console" (01/12/2026)
    ...(process.env.ORBITALS_DATA_DIR ? { registryAdapter: memoryShellRegistry() } : {}),
    // test data never auto-adds (and so never launches) Armoury Crate / Lossless Scaling on the owner's PC
    ...(process.env.ORBITALS_DATA_DIR ? { startupDetector: async () => [] } : {}),
    getSteamPath: () => { const c = d.getCfg && d.getCfg(); return (d.getSteamPath && d.getSteamPath()) || (c && c.steam && c.steam.path) || ''; },
    appRoot: typeof d.appRoot === 'function' ? d.appRoot() : path.resolve(__dirname, '..', '..'),
    execPath: process.execPath,
    portableExePath: process.env.PORTABLE_EXECUTABLE_FILE || '',
    appVersion: typeof d.app.getVersion === 'function' ? d.app.getVersion() : '',
    isPackaged: !!d.app.isPackaged,
    getRepackConfig: () => (repackHub ? repackHub.getConfig() : null),
    suppressFocusReclaim: ms => {
      if (d.padwatch && typeof d.padwatch.suppressFocusReclaim === 'function') {
        d.padwatch.suppressFocusReclaim(ms);
      }
    },
    releaseWindowFocus: () => {
      const w = d.getWin && d.getWin();
      if (w && !w.isDestroyed()) {
        try { if (w.isAlwaysOnTop()) w.setAlwaysOnTop(false); } catch {}
        try { w.blur(); } catch {}
      }
    },
    onStateChanged: st => send('fork:consoleBootState', st),
    log: d.log
  });
  let safeStorage = null;
  try { safeStorage = require('electron').safeStorage || null; } catch { /* fora do Electron (testes) */ }
  lojasContas = sobDemanda('lojas-contas', () => require('./lojas-contas').createLojasContas({
    dataDir,
    safeStorage,
    log: d.log,
    profileId: () => profiles.activeId(),
    enabled: id => { const pc = (d.getCfg && d.getCfg() && d.getCfg().pc) || {}; return pc[id] !== false; },
    abrirLogin: loja => require('./lojas/janela').abrirLogin({ BrowserWindow: require('electron').BrowserWindow, loja, parent: d.getWin && d.getWin(), titulo: t('Entrar na {loja}', { loja: loja.nome }), log: d.log }),
    openExternal: url => d.shell.openExternal(url),
    temProtocolo: p => !!require('electron').app.getApplicationNameForProtocol(p + '://'),
    onChanged: st => send('fork:lojasChanged', st)
  }));
  downloadPower = require('./download-power').createDownloadPowerLease({ powerSaveBlocker: require('electron').powerSaveBlocker, log: d.log });
  windowsDisplay = sobDemanda('windows-display', () => require('./windows-display').createWindowsDisplayManager({
    log: d.log,
    captureWindows: async () => {
      const { desktopCapturer } = require('electron');
      if (!desktopCapturer || typeof desktopCapturer.getSources !== 'function') return [];
      const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 640, height: 360 }, fetchWindowIcons: false });
      return (sources || []).map(s => {
        if (!s || !s.thumbnail || s.thumbnail.isEmpty()) return null;
        const sz = s.thumbnail.getSize();
        if (!sz || sz.width < 16 || sz.height < 16) return null;
        const buf = typeof s.thumbnail.toJPEG === 'function' ? s.thumbnail.toJPEG(78) : null;
        return buf && buf.length ? { id: s.id, name: s.name, thumbnail: 'data:image/jpeg;base64,' + buf.toString('base64') } : null;
      }).filter(Boolean);
    }
  }));
  ollamaAi = sobDemanda('ollama-ai', () => require('./ollama-ai').createOllamaAssistant({
    dataDir,
    getLang: () => ((d.getCfg && d.getCfg().ui && d.getCfg().ui.lang) || 'pt'),
    runAction: async (name, args = {}) => {
      const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      if (name === 'recomp_list_updates') {
        if (!recompUpdater) return { ok: false, error: 'Atualizador de Recomp indisponível.' };
        if (recomp) await recomp.refresh().catch(() => {});
        if (quiver) await quiver.refresh().catch(() => {});
        const pending = recompUpdater.pending().map(g => ({ id: g.id, title: g.title, version: g.version || g.tag || '', latest: g.latest || '' }));
        return { ok: true, count: pending.length, pending };
      }
      if (name === 'recomp_update') {
        if (!recompUpdater) return { ok: false, error: 'Atualizador de Recomp indisponível.' };
        if (recomp) await recomp.refresh().catch(() => {});
        if (quiver) await quiver.refresh().catch(() => {});
        const pending = recompUpdater.pending();
        if (!pending.length) return { ok: true, updated: false, message: 'Todos os jogos de Recomp já estão atualizados.' };
        const q = norm(args.query);
        const chosen = q
          ? (pending.find(g => norm(g.id) === q || norm(g.title).includes(q) || q.includes(norm(g.title))) || pending[0])
          : pending[0];
        const res = await recompUpdater.updateOne(chosen.id, {});
        return { ok: true, updated: true, game: { id: chosen.id, title: chosen.title, from: chosen.version || chosen.tag || '', to: chosen.latest || '' }, result: res };
      }
      if (name === 'recomp_update_all') {
        if (!recompUpdater) return { ok: false, error: 'Atualizador de Recomp indisponível.' };
        if (recomp) await recomp.refresh().catch(() => {});
        if (quiver) await quiver.refresh().catch(() => {});
        const pending = recompUpdater.pending();
        if (!pending.length) return { ok: true, updated: 0, message: 'Nenhum jogo de Recomp tem atualização pendente.' };
        const res = await recompUpdater.updateAll({});
        return { ok: true, count: pending.length, games: pending.map(g => g.title), result: res };
      }
      if (name === 'launch_game') {
        const q = norm(args.query);
        if (!q) return { ok: false, error: 'Informe o nome do jogo para abrir.' };
        const shelves = lastShelves.length ? lastShelves : (d.getLastLib ? d.getLastLib() : []);
        const games = [];
        for (const sh of shelves || []) {
          if (!sh || sh.id === 'home') continue;
          for (const g of (sh.games || [])) {
            if (g && g.id && g.title && !g.uninstalled) games.push(g);
          }
        }
        const match = games.find(g => norm(g.title) === q)
          || games.find(g => norm(g.title).startsWith(q))
          || games.find(g => norm(g.title).includes(q))
          || games.find(g => q.includes(norm(g.title)) && norm(g.title).length >= 3);
        if (!match) return { ok: false, error: `Não encontrei "${args.query}" instalado na biblioteca.` };
        send('fork:aiAction', { type: 'launchGame', gameId: match.id, title: match.title });
        return { ok: true, launched: true, game: { id: match.id, title: match.title } };
      }
      if (name === 'set_volume') {
        const out = { ok: true };
        if (typeof args.muted === 'boolean') {
          await guide.setMute(args.muted, false);
          out.muted = args.muted;
        }
        if (args.level != null && Number.isFinite(Number(args.level))) {
          const level = Math.max(0, Math.min(100, Math.round(Number(args.level))));
          if (volumeOsd) volumeOsd.quiet();
          await guide.setVolume(level);
          out.volume = level;
        }
        return out;
      }
      if (name === 'capture_media') {
        const kind = String(args.kind || 'screenshot').toLowerCase() === 'clip' ? 'clip' : 'screenshot';
        if (kind === 'clip') {
          const r = await triggerSaveReplayClip({ viaHotkey: false });
          return { ok: !!(r && r.ok !== false), kind: 'clip', file: (r && r.file) || '', error: (r && r.error) || '' };
        }
        if (!captures) return { ok: false, kind: 'screenshot', error: 'Capturas indisponíveis.' };
        const r = await captures.captureNow('manual');
        return { ok: !!(r && r.ok !== false), kind: 'screenshot', file: (r && r.file) || '', error: (r && r.error) || '' };
      }
      if (name === 'game_achievements') {
        if (!achievements) return { ok: false, error: 'Sistema de conquistas indisponível.' };
        const q = norm(args.query);
        const sess = d.homemenu && d.homemenu.getSession ? d.homemenu.getSession() : null;
        let gameId = !q && sess && sess.meta ? sess.meta.id : '';
        if (!gameId && q) {
          const shelves = lastShelves.length ? lastShelves : (d.getLastLib ? d.getLastLib() : []);
          for (const sh of shelves || []) {
            const g = ((sh && sh.games) || []).find(x => x && x.title && (norm(x.title).includes(q) || q.includes(norm(x.title))));
            if (g) { gameId = g.id; break; }
          }
        }
        if (gameId) {
          const g = await achievements.game(gameId);
          if (g && g.total) {
            const locked = (g.achievements || []).filter(a => !a.unlocked).slice(0, 6).map(a => a.name || a.id);
            return { ok: true, gameId, title: g.title || gameId, earned: g.earned, total: g.total, percent: Math.round((g.earned / g.total) * 100), lockedSample: locked };
          }
        }
        const all = await achievements.list().catch(() => null);
        const list = Array.isArray(all && all.games) ? all.games : [];
        if (q) {
          const hit = list.find(g => norm(g.title).includes(q));
          if (hit) return { ok: true, title: hit.title, earned: hit.earned, total: hit.total, percent: hit.total ? Math.round((hit.earned / hit.total) * 100) : 0 };
        }
        const top = list.slice(0, 5).map(g => ({ title: g.title, earned: g.earned, total: g.total }));
        return { ok: true, totalGames: list.length, summary: top };
      }
      if (name === 'switch_mode') {
        const mode = String(args.mode || '').toLowerCase() === 'console' ? 'console' : 'desktop';
        send('fork:aiAction', { type: 'switchMode', mode });
        return { ok: true, mode };
      }
      return { ok: false, error: `Ação desconhecida: ${name}` };
    },
    getContext: async reqCtx => {
      const ctxOut = {};
      if (reqCtx && reqCtx.inGame) {
        ctxOut.inGame = true;
        if (achievements && reqCtx.gameId) {
          try {
            const g = await achievements.game(reqCtx.gameId);
            if (g && g.total) {
              ctxOut.achievementsSummary = `${g.earned} / ${g.total}`;
              ctxOut.lockedAchievements = (g.achievements || []).filter(a => !a.unlocked).slice(0, 8).map(a => a.name || a.id);
            }
          } catch {}
        }
        return ctxOut;
      }
      const names = [];
      for (const sh of lastShelves || []) {
        if (!sh || sh.id === 'home') continue;
        for (const it of (sh.games || [])) {
          if (it && it.title && !it.uninstalled) names.push(it.title);
          if (names.length >= 35) break;
        }
        if (names.length >= 35) break;
      }
      ctxOut.librarySample = names;
      return ctxOut;
    },
    onChunk: chunk => {
      try {
        const w = d.getWin && d.getWin();
        if (w && !w.isDestroyed()) w.webContents.send('fork:aiChunk', chunk);
        const { BrowserWindow } = require('electron');
        if (BrowserWindow && BrowserWindow.getAllWindows) {
          for (const bw of BrowserWindow.getAllWindows()) {
            if (bw && !bw.isDestroyed() && bw.webContents && /home\.html/i.test(bw.webContents.getURL())) {
              bw.webContents.send('guide:aiChunk', chunk);
            }
          }
        }
      } catch {}
    },
    onPullProgress: prog => {
      try {
        const w = d.getWin && d.getWin();
        if (w && !w.isDestroyed()) w.webContents.send('fork:aiPullProgress', prog);
      } catch {}
    },
    log: d.log
  }));
  steamDownloads = sobDemanda('steam-downloads', () => require('./steam-downloads').createSteamDownloadsManager({
    dataDir,
    safeStorage,
    fileUrl: d.fileUrl,
    getSteamPath: () => {
      const c = d.getCfg ? d.getCfg() : {};
      return (c && c.steam && (c.steam.path || c.steam.dir)) || (c && c.steamPath) || '';
    },
    openExternal: url => d.shell.openExternal(url),
    holdFront: () => require('./keep-front').keepFront(d.getWin && d.getWin(), { log: d.log, busy: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()) }),
    modsReplaceFiles: id => mods.replacesFiles(id),
    createLive: o => require('./steam-live').createSteamLive({ ...o, binDir: path.join(dataDir, 'fork-bin'), log: d.log }),
    setAwake: ligar => { // o PC não dorme no meio do download; a tela pode apagar
      if (downloadPower) downloadPower.setBusy('steam', !!ligar);
    },
    onChanged: st => send('fork:steamDownloadsChanged', st),
    onCompleted: item => {
      if (notifications && item) {
        notifications.push({
          category: 'system',
          title: t('Download concluído · {jogo}', { jogo: item.title }),
          body: t('Jogo da Steam pronto para jogar.'),
          gameId: item.gameId,
          thumb: item.coverUrl || '',
          icon: 'system',
          dedupeKey: `steam-dl-done:${item.appid}:${Math.floor(Date.now() / 60000)}`
        });
      }
    },
    onUpdates: updates => {
      if (!notifications || !Array.isArray(updates) || !updates.length) return;
      const n = updates.length;
      const quiet = sessionActive || !!(d && d.isGameRunning && d.isGameRunning());
      notifications.push({
        category: 'system',
        icon: 'system',
        showToast: !quiet,
        title: t({ one: '1 jogo da Steam tem atualização disponível', other: '{n} jogos da Steam têm atualização disponível' }, { n }),
        body: updates.slice(0, 4).map(u => u.title).join(', ') + (n > 4 ? ' ' + t('e mais {n}', { n: n - 4 }) : ''),
        gameId: n === 1 ? updates[0].gameId : '',
        thumb: n === 1 ? (updates[0].coverUrl || '') : '',
        dedupeKey: `steam-updates:${updates.map(u => u.appid).sort().join('|').slice(0, 150)}`,
        dedupeWindowMs: 86400000,
        action: n === 1 ? { type: 'open-game', gameId: updates[0].gameId } : { type: 'open-tool', tool: 'steam-downloads' }
      });
    },
    log: d.log
  }));
  steamUninstall = sobDemanda('steam-uninstall', () => require('./steam-uninstall').createSteamUninstall({
    getSteamPath: () => { const c = d.getCfg ? d.getCfg() : {}; return (c && c.steam && (c.steam.path || c.steam.dir)) || (c && c.steamPath) || ''; },
    openExternal: url => d.shell.openExternal(url),
    onDone: p => send('fork:steamUninstalled', p),
    log: d.log
  }));
  companionInstaller = sobDemanda('companion-apps', () => require('./companion-apps').createCompanionInstaller({
    onProgress: p => send('fork:companionProgress', p),
    log: d.log
  }));
  musicHub = sobDemanda('music-hub', () => require('./music-hub').createMusicHubManager({
    dataDir,
    safeStorage,
    getWin: d.getWin,
    openExternal: url => d.shell.openExternal(url),
    onChanged: st => send('fork:musicChanged', st),
    log: d.log
  }));
  thumbHelper = process.platform === 'win32' ? require('./thumb-helper').createThumbHelper({ log: d.log }) : null; // a janela só abre no primeiro pedido
  files = sobDemanda('file-manager', () => require('./file-manager').createFileManager({
    dataDir,
    ownDirs: [appRootDir],
    knownFolder: k => d.app.getPath(k),
    openPath: p => d.shell.openPath(p),
    trashItem: p => d.shell.trashItem(p),
    makeThumb: thumbHelper ? thumbHelper.make : null,
    onProgress: p => send('fork:filesProgress', p),
    log: d.log
  }));
  appUsage = require('./app-usage').createAppUsage({ dataDir, log: d.log, getProfileId: () => (profiles ? profiles.activeId() : '') });
  webApps = sobDemanda('web-apps', () => {
    const { powerSaveBlocker } = require('electron');
    let awake = null;
    return require('./web-apps').createWebApps({
      getWin: d.getWin,
      onChanged: st => send('fork:webChanged', st),
      server: process.platform === 'win32' ? require('./stremio-server').createStremioServer({
        getExe: () => { const c = d.getCfg(); return (c && c.apps && c.apps.stremio && c.apps.stremio.path) || ''; }, log: d.log
      }) : null,
      keepAwake: on => { // vídeo tocando: a tela não apaga
        if (on && awake == null) awake = powerSaveBlocker.start('prevent-display-sleep');
        else if (!on && awake != null) { powerSaveBlocker.stop(awake); awake = null; }
      },
      edge: process.platform === 'win32' ? require('./web-edge').createEdge({
        binDir: path.join(dataDir, 'fork-bin'), userDir: path.join(dataDir, 'fork-web-edge'), log: d.log,
        lang: () => { const c = d.getCfg(); return (c && c.ui && c.ui.language) || 'pt'; },
        onDownload: r => notifications && notifications.push({
          category: 'system', icon: 'system', showToast: !sessionActive,
          title: r.ok ? t('Download concluído') : t('O download não terminou'), body: r.name
        })
      }) : null,
      browser: require('./web-browser').createBrowserStore({ dataDir, log: d.log }),
      corner: require('./web-corner').createCorner({ dataDir, log: d.log }),
      onUse: (id, on) => (on ? appUsage.start(id) : appUsage.stop(id)),
      log: d.log
    });
  });
  discordHub = sobDemanda('discord-hub', () => require('./discord-hub').createDiscordHubManager({
    dataDir,
    getWin: d.getWin,
    openExternal: url => d.shell.openExternal(url),
    onChanged: st => send('fork:discordChanged', st),
    log: d.log
  }));
  videoRecorder = sobDemanda('video-recorder', () => require('./video-recorder').createVideoRecorder({
    dataDir,
    appRoot: appRootDir,
    getOutputDir: () => {
      const c = captures ? captures.getConfig() : {};
      const src = String(c.sourceFolders || '').split(/[;\r\n]+/).map(s => s.trim()).find(Boolean);
      return src || path.join(require('os').homedir(), 'Videos', 'Captures');
    },
    openExternal: url => d.shell.openExternal(url),
    onAutoReplaySaved: r => {
      if (r && r.file && captures) {
        return captures.organizeNow({ onlyFiles: [r.file], suppressEvent: true });
      }
    },
    onStateChange: st => sendGuideVideoState(st),
    diagnostics,
    log: d.log
  }));
  steamFriends = sobDemanda('steam-friends', () => require('./steam-friends').createSteamFriendsManager({
    getCredentials: () => credenciaisSteam(),
    viaConta: async () => {
      if (!hubSync || !hubSync.hasKey()) return null;
      const r = await hubSync.steamExchange(true);
      if (r && r.steamId) adotarSteamIdDaConta(r.steamId);
      return r && Array.isArray(r.amigos) ? { players: r.amigos } : { motivo: (r && r.motivo) || 'erro' };
    },
    findLocalCover: appid => findLocalSteamCover(appid, d),
    onChanged: st => send('fork:steamFriendsChanged', st),
    // [FORK] Fatia B: aviso quando um amigo fica online ou começa a jogar, na fila dos troféus.
    onEvents: async events => {
      if (!notifications) return;
      const cfg = achievements ? await achievements.getSettings().catch(() => ({})) : {};
      const { filterFriendEvents } = require('./steam-friends');
      for (const ev of filterFriendEvents(events, cfg)) {
        const f = ev.friend || {};
        const playing = ev.type === 'jogando';
        notifications.push({
          category: 'system',
          title: playing ? t('Amigo começou a jogar') : t('Amigo ficou online'),
          body: playing ? `${f.nome} · ${(f.jogo && f.jogo.nome) || t('Jogando')}` : `${f.nome} · ${t('Online na Steam')}`,
          icon: 'system',
          thumb: f.avatar || '',
          showToast: true,
          toastPayload: {
            type: 'friend', kind: ev.type, friend: f,
            settings: { toastPosition: cfg.toastPosition || 'bottom-right', toastStyle: cfg.toastStyle || 'card', toastScale: cfg.toastScale || 100, toastSeconds: Math.min(Number(cfg.toastSeconds) || 5, 6), toastSound: false, toastTimeBar: cfg.toastTimeBar, toastMaxVisible: 1 }
          }
        });
      }
    },
    log: d.log
  }));
  d.invalidateRoots();
  for (const [name, mgr] of [['achievements', achievements], ['captures', captures], ['store', store], ['guide', guide],
    ['hubSync', hubSync], ['collections', collections], ['gameManuals', gameManuals], ['mods', mods], ['localLib', localLib], ['steamDownloads', steamDownloads], ['steamFriends', steamFriends],
    ['musicHub', musicHub], ['discordHub', discordHub], ['files', files], ['webApps', webApps], ['notifications', notifications], ['autoArt', autoArt]]) trackManager(name, mgr);
  registerIpc();
}

function scheduleLibraryBgJobs(jobs = {}) {
  if (!bootCoord) {
    if (jobs.autoCovers) setTimeout(jobs.autoCovers, 1500);
    if (jobs.steamFill) setTimeout(jobs.steamFill, 2500);
    if (jobs.wiiuManuals) setTimeout(jobs.wiiuManuals, 3500);
    if (jobs.autoManuals) setTimeout(jobs.autoManuals, 6000);
    if (jobs.moreShotsBg) setTimeout(jobs.moreShotsBg, 12000);
    return;
  }
  if (jobs.steamFill) bootCoord.enqueue('lib-steamFill', () => Promise.resolve(jobs.steamFill()));
  if (jobs.autoCovers) bootCoord.enqueue('lib-autoCovers', () => Promise.resolve(jobs.autoCovers()));
  if (jobs.wiiuManuals) bootCoord.enqueue('lib-wiiuManuals', () => Promise.resolve(jobs.wiiuManuals()));
  if (jobs.autoManuals) bootCoord.enqueue('lib-autoManuals', () => Promise.resolve(jobs.autoManuals()));
  if (jobs.moreShotsBg) bootCoord.enqueue('lib-moreShotsBg', () => Promise.resolve(jobs.moreShotsBg()));
}

function startup(globalShortcut) {
  if (localWatch) localWatch.start(); // [FORK] first scan only a minute later (unref'd timer)
  if (localCheck) localCheck.start(); // [FORK] conferência semanal: primeiro olhar 3 min depois (unref'd timer)
  if (consoleBoot) {
    if (startupFocus) startupFocus.guardBackgroundLaunch({ tag: 'console-boot', durationMs: 6000 });
    consoleBoot.startup().catch(e => logf('consoleBoot startup failed:', e.message));
  }
  // atalhos antes do controle: quando ele responde, o M1/M2 já tem quem atenda
  if (guide && globalShortcut) {
    guide.applyHotkey(globalShortcut, () => {
      if (deps && typeof deps.toggleGuide === 'function') deps.toggleGuide();
    });
  }
  // (ALLY-MODO-CONTROLE D2) fora da fila do estágio 3: em modo desktop o analógico não navega no Orbitals
  if (ally) {
    const c = deps && deps.getCfg ? deps.getCfg() : null;
    allyCtx({ theme: c && c.ui && c.ui.forkTheme === 'console' ? 'console' : 'padrao' }, 'tema ao abrir');
    ally.startup().catch(e => logf('ally startup failed:', e.message));
    // na volta da suspensão o chip do controle recomeça do zero; 4 s para o Windows achar o aparelho de novo
    try { require('electron').powerMonitor.on('resume', () => { setTimeout(() => ally.reapply('volta da suspensão').catch(e => logf('ally resume failed:', e.message)), 4000).unref(); }); }
    catch (e) { logf('ally: aviso de volta da suspensão indisponível:', e.message); }
  }
  if (captures) {
    captures.applyHotkey(globalShortcut);
    captures.watchShots();
  }
  if (videoRecorder && globalShortcut) {
    videoRecorder.applyHotkeys(globalShortcut, {
      onToggleRecord: () => triggerToggleRecord({ viaHotkey: true }).catch(e => logf('record hotkey failed:', e.message)),
      onSaveReplayClip: () => triggerSaveReplayClip({ viaHotkey: true }).catch(e => logf('replay hotkey failed:', e.message))
    });
  }
  const runStage3 = (name, fn) => {
    if (bootCoord) bootCoord.enqueue(name, fn);
    else Promise.resolve().then(fn).catch(e => logf(name, 'failed:', e.message));
  };
  if (recomp || quiver || quiex) {
    runStage3('recomp-start', async () => {
      if (recomp) await recomp.start().catch(e => logf('recomp start failed:', e.message));
      if (quiver) await quiver.start().catch(e => logf('quiver start failed:', e.message));
      if (quiex) await quiex.start().catch(e => logf('quiex start failed:', e.message));
      if (recompManual) {
        await recompManual.scan().catch(e => logf('recomp manual scan failed:', e.message));
        if (!recompManualTimer) recompManualTimer = setInterval(() => { recompManual.scan().catch(e => logf('recomp manual scan failed:', e.message)); }, 30 * 60 * 1000);
        if (recompManualTimer.unref) recompManualTimer.unref();
      }
    });
  }
  runStage3('fan-games', () => {
    require('./fan-games').limparSobras().catch(e => logf('fan-games, sobras:', e.message)); // app fechado no meio de uma atualização
    fanGames.suggest(false).catch(e => logf('fan-games:', e.message)); // só pelo nome: não acorda os HDs
    const look = () => fanGames.check().catch(e => logf('fan-games:', e.message)); // ela mesma espera as 12 h e o jogo aberto
    startupTimers.push(setTimeout(look, 3 * 60000));
    clearInterval(fanTimer);
    fanTimer = setInterval(look, 30 * 60000);
    if (fanTimer.unref) fanTimer.unref();
  });
  if (lojasContas) runStage3('lojas-contas', () => lojasContas.conferir().catch(e => logf('lojasContas', 'lista do dia falhou:', e.message)));
  if (steamDownloads) {
    if (steamFriends) runStage3('steam-friends', () => steamFriends.start());
    runStage3('steam-downloads', () => steamDownloads.startWatching().catch(e => logf('steamDownloads watch failed:', e.message)));
  }
  if (updater) { // [FORK] fatia 3: a config é lida no estágio 3, para o updater não nascer antes da janela
    runStage3('updater-check', () => (updater.getConfig().checkOnStartup !== false ? updater.checkForUpdates({ force: false }).catch(e => logf('startup update check failed:', e.message)) : null));
  }
  if (discordHub) {
    runStage3('discord-startup', () => { try { discordHub.startup(); } catch (e) { logf('discord startup failed:', e.message); } });
  }
  if (companionInstaller && musicHub) {
    runStage3('pear-autostart', () => companionInstaller.ensurePearRunning({
      probeFn: () => musicHub.ytLocalOverview(),
      onBeforeLaunch: () => {
        if (startupFocus) startupFocus.guardBackgroundLaunch({ tag: 'pear', procNames: ['pear desktop', 'youtube music'], durationMs: 10000 });
      }
    })
      .then(r => {
        if (!(r && r.launched)) return null; // the user opened Pear: what it plays is theirs
        return pauseAfterBackgroundLaunch({ probeFn: () => musicHub.ytLocalOverview(), pauseFn: () => musicHub.ytLocalControl({ action: 'pause' }), userActed: since => musicUserAt >= since, log: logf });
      })
      .catch(e => logf('pear background autostart failed:', e.message)));
  }
  if (guide) {
    runStage3('guide-prewarm', () => { try { guide.prewarm(); } catch (e) { logf('guide prewarm failed:', e.message); } });
  }
  if (hubSync) {
    runStage3('hub-sync', () => { hubSync.scheduleStartup(); setTimeout(() => { lerSteamIdDaConta(); }, 12000).unref(); });
  }
  if (captures && captures.getConfig().organizeOnStartup) {
    runStage3('captures-organize', () => captures.organizeNow().catch(e => logf('startup organize failed:', e.message)));
  }
  if (deviceIdentity) {
    runStage3('device-kind', () => {
      if (deps && deps.isGameRunning && deps.isGameRunning()) return null;
      return deviceIdentity.ensureKind().catch(e => logf('device kind failed:', e.message));
    });
  }
  // (APP-INSTALADO-PLAN) só o portátil ganha o atalho sozinho na primeira abertura; o app em pasta usa o botão Criar
  // atalhos (rodar o exe de dentro do dist\ deixaria um atalho apontando para o build)
  if (deps && deps.app && deps.shell && deps.shell.writeShortcutLink && process.env.PORTABLE_EXECUTABLE_FILE) {
    runStage3('desktop-shortcut', () => {
      const { ensureDesktopShortcut } = require('./desktop-shortcut');
      return ensureDesktopShortcut({
        dataDir: deps.app.getPath('userData'), // (APP-INSTALADO-PLAN: "dataDir is not defined" aqui desde a 1.21)
        desktopDir: typeof deps.app.getPath === 'function' ? deps.app.getPath('desktop') : '',
        isPackaged: !!deps.app.isPackaged,
        writeShortcutLink: (p, op, opts) => deps.shell.writeShortcutLink(p, op, opts),
        log: logf
      }).catch(e => logf('desktop shortcut failed:', e.message));
    });
  }
  // app em pasta: o portátil de uma versão anterior, ao lado, sai de cena (atalhos primeiro, depois a Lixeira)
  if (process.platform === 'win32' && deps && deps.app && deps.app.isPackaged && deps.shell && !process.env.PORTABLE_EXECUTABLE_FILE) {
    runStage3('old-version', () => {
      const { retireOldPortable, moveRefs, shortcutPaths } = require('./old-version');
      const app = deps.app;
      const refs = {
        shortcuts: shortcutPaths({ desktopDir: app.getPath('desktop') }),
        readShortcutLink: p => deps.shell.readShortcutLink(p),
        writeShortcutLink: (p, op, o) => deps.shell.writeShortcutLink(p, op, o),
        loginItem: {
          pointsTo: exe => !!app.getLoginItemSettings({ path: exe, args: [] }).openAtLogin,
          moveTo: exe => app.setLoginItemSettings({ openAtLogin: true, path: exe, args: [] })
        },
        log: logf
      };
      // portátil que virou este app instalado: o que ainda chamava o portátil passa para cá
      const finish = process.env.ORBITALS_DATA_DIR ? Promise.resolve() : require('./migrar-portatil').finishMigration({
        dataDir: app.getPath('userData'),
        moveRefs: (from, to) => moveRefs({ from, to, ...refs }),
        createShortcuts: () => require('./desktop-shortcut').createShortcuts({
          isPackaged: true, desktopDir: app.getPath('desktop'), writeShortcutLink: refs.writeShortcutLink, log: logf
        }),
        rebindBoot: async () => { if (consoleBoot) await consoleBoot.adoptShellBoot(); },
        log: logf
      });
      return finish.catch(e => logf('portable migration finish failed:', e.message))
        .then(() => retireOldPortable({ isPackaged: true, currentVersion: app.getVersion(), ...refs, trashItem: p => deps.shell.trashItem(p) }))
        .catch(e => logf('old version cleanup failed:', e.message));
    });
  }
  if (exeIcons && localLib) {
    runStage3('local-exe-icons', () => {
      if (deps && deps.isGameRunning && deps.isGameRunning()) return null;
      return exeIcons.ensureIconsForGames(localLib.getShelfEntries())
        .then(res => { if (res && res.extracted) send('fork:local:iconsUpdated', {}); })
        .catch(e => logf('startup local icons failed:', e.message));
    });
  }
  // [FORK] fatia 3: cria por último os gerenciadores sob demanda que ninguém pediu, para os timers que eles ligam ao nascer
  runStage3('sob-demanda', () => aquecerSobDemanda());
  // Por último: na primeira abertura isto baixa o ffmpeg, e a fila é uma tarefa por vez. No meio dela, internet lenta
  // segurava os ícones dos jogos locais e o resto do boot por minutos (22/12/2026).
  // Ambiente de teste não baixa: cada caso da suíte deixava um zip pela metade na pasta temporária (152, 4,3 GB, em 24/12/2026)
  if (videoRecorder && !process.env.ORBITALS_DATA_DIR) {
    runStage3('ffmpeg-ensure', () => {
      if (!videoRecorder.getState().available) {
        return videoRecorder.ensureFfmpeg().catch(e => logf('ffmpeg background ensure failed:', e.message));
      }
      return null;
    });
  }
}

// One step of the shutdown: timed in the diagnostics log (quit.step), and a failing step never stops the next one.
function quitStep(name, fn) {
  if (lifecycle) return lifecycle.timeStep(name, fn);
  try { fn(); return true; } catch (e) { logf(name, 'failed:', e.message); return false; }
}
// Fan Games: a central avisa de jogo reconhecido, versão nova e fim da atualização; com jogo aberto, sem toast
const raUsuario = () => { const c = deps && deps.getCfg && deps.getCfg(); return (deps && deps.ra && deps.ra.ligado() && c && c.ra && c.ra.user) || ''; };
// Chamado por applyCfg a cada configuração salva: nada aqui pode falhar nem esperar
function raDaConfig(next) {
  if (!raContas || !next || !next.ra) return next;
  try { const ra = raContas.daConfig(next.ra); return ra === next.ra ? next : { ...next, ra }; } catch (e) { logf('[fork:ra] configuração:', e.message); return next; }
}
function createRa(d, dataDir) {
  if (!d.ra) return;
  let safeStorage = null;
  try { safeStorage = require('electron').safeStorage || null; } catch (e) { logf('[fork:ra] fora do Electron:', e.message); }
  const contaMudou = () => { send('fork:ra:changed', {}); send('fork:achievementsChanged', { type: 'conta' }); raListas.agendar(4000); };
  raContas = require('./ra-contas').createRaContas({
    dataDir, safeStorage, log: d.log, testar: d.ra.testar, aplicar: d.ra.aplicar, onChanged: contaMudou,
    getRa: () => (d.getCfg() || {}).ra,
    perfil: () => { const v = profiles && profiles.atual(); return { id: (v && v.id) || 'p1', nome: (v && v.name) || '', unico: !v || v.unico }; },
    nuvem: { temChave: () => !!(hubSync && hubSync.hasKey()), trocar: o => hubSync.raExchange(o) }
  });
  raListas = require('./ra-listas').createRaListas({
    prateleiras: () => lastShelves, progresso: d.getRaShelfProgress, temConsole: d.ra.temConsole, conta: raUsuario, log: d.log,
    falta: (id, p) => achievements.faltaRa(id, p), buscar: id => achievements.refreshGame(id, { batch: 60000 }), gravar: () => achievements.gravarPendente(),
    ocupado: () => sessionActive || !!(d.isGameRunning && d.isGameRunning()),
    aviso: a => send('fork:ra:listas', a)
  });
}
function createFanGamesModule(d, dataDir) {
  const busy = () => sessionActive || !!(d.isGameRunning && d.isGameRunning());
  const say = n => { if (notifications) notifications.push({ category: 'system', icon: 'system', showToast: !busy(), ...n }); };
  const mod = require('./fan-games').createFanGames({
    dataDir, localLib, isGameRunning: busy, log: d.log,
    onProgress: st => send('fork:fan:progress', st),
    onChanged: () => { d.onLocalLibraryChanged(); send('library:changed', { localLib: 1, fan: 1 }); },
    onUpdates: list => say({
      title: t({ one: 'Atualização de fan game disponível', other: '{n} fan games com atualização' }, { n: list.length }),
      body: list.map(g => `${g.title} · ${g.latest}`).join(', ').slice(0, 200),
      dedupeKey: `fan-upd:${list.map(g => g.id + g.latest).sort().join('|').slice(0, 180)}`, dedupeWindowMs: 7 * 86400000,
      action: { type: 'open-tool', tool: 'steam-downloads' }
    }),
    onDone: r => say({
      title: r.ok ? t('Fan game atualizado') : t('O fan game não atualizou'), body: r.ok ? t('{jogo} está na versão {v}.', { jogo: r.title, v: r.version }) : `${r.title}: ${r.error}`,
      dedupeKey: `fan-done:${Date.now()}`, action: { type: 'open-tool', tool: 'steam-downloads' }
    })
  });
  mod.suggest = async deep => {
    const list = await mod.suggestions({ deep });
    if (list.length) say({
      title: t({ one: '1 jogo parece ser Fan Game', other: '{n} jogos parecem ser Fan Games' }, { n: list.length }),
      body: list.slice(0, 3).map(g => g.title).join(', ') + '. ' + t('Abra para mover.'),
      dedupeKey: `fan-sug:${list.map(g => g.id).sort().join('|').slice(0, 180)}`, dedupeWindowMs: 7 * 86400000,
      action: { type: 'open-tool', tool: 'fan-games' }
    });
  };
  return mod;
}
function stop() {
  if (newsReader) newsReader.clear().catch(e => logf('news-reader ao sair:', e.message));
  quitStep('stop.bootCoord', () => { if (bootCoord) bootCoord.dispose(); });
  quitStep('stop.achievements', () => { if (achievements) achievements.stop(); });
  quitStep('stop.ra', () => { if (raContas) raContas.parar(); if (raListas) raListas.parar(); });
  quitStep('stop.autoArt', () => { if (autoArt) autoArt.stop(); });
  clearTimeout(achievementsSyncTimer);
  achievementsSyncTimer = null;
  quitStep('stop.activeSession', () => clearActiveSession());
  for (const t of startupTimers) clearTimeout(t);
  startupTimers = [];
  quitStep('stop.consoleBoot', () => { if (consoleBoot) consoleBoot.onGameEnd().catch(e => logf('consoleBoot end failed:', e.message)); });
  quitStep('stop.hubSync', () => { if (vivo(hubSync)) hubSync.stop(); });
  quitStep('stop.steamFriends', () => { if (vivo(steamFriends)) steamFriends.stop(); });
  quitStep('stop.steamDownloads', () => { if (vivo(steamDownloads)) steamDownloads.stopWatching(); });
  quitStep('stop.perfOverlay', () => { if (perfOverlay) perfOverlay.dispose(); });
  quitStep('stop.volumeOsd', () => { if (volumeOsd) volumeOsd.dispose(); });
  quitStep('stop.discordHub', () => { if (vivo(discordHub)) discordHub.dispose(); });
  quitStep('stop.guide', () => { if (guide) guide.stop(); });
  quitStep('stop.fanGames', () => { clearInterval(fanTimer); if (fanGames) fanGames.cancel(); });
  quitStep('stop.recomp', () => { if (recompUpdater) recompUpdater.cancel(); if (recomp) recomp.stop(); if (quiver) quiver.stop(); if (quiex) quiex.stop(); if (downloadPower) downloadPower.dispose(); if (vivo(windowsDisplay)) windowsDisplay.stop(); if (vivo(ollamaAi)) ollamaAi.dispose(); if (recompManualTimer) { clearInterval(recompManualTimer); recompManualTimer = null; } });
  quitStep('stop.saveVault', () => {
    if (saveVaultTimer) { clearInterval(saveVaultTimer); saveVaultTimer = null; }
    if (saveVaultInitTimer) { clearTimeout(saveVaultInitTimer); saveVaultInitTimer = null; }
  });
}
function dispose() {
  quitStep('dispose.bootCoord', () => { if (bootCoord) bootCoord.dispose(); });
  quitStep('dispose.startupFocus', () => { if (startupFocus) startupFocus.dispose(); });
  quitStep('dispose.freezeTracker', () => { if (freezeTracker) freezeTracker.stop(); });
  quitStep('dispose.achievementToast', () => { if (achievementToast) achievementToast.dispose(); });
  quitStep('dispose.perfOverlay', () => { if (perfOverlay) perfOverlay.dispose(); });
  quitStep('dispose.volumeOsd', () => { if (volumeOsd) volumeOsd.dispose(); });
  quitStep('dispose.videoRecorder', () => { if (vivo(videoRecorder)) videoRecorder.dispose(); });
  quitStep('dispose.files', () => { if (vivo(files)) files.dispose().catch(e => logf('files dispose', e.message)); });
  quitStep('dispose.thumbHelper', () => { if (thumbHelper) thumbHelper.dispose(); });
  quitStep('dispose.webApps', () => { if (vivo(webApps)) webApps.dispose(); });
  quitStep('dispose.appUsage', () => { if (appUsage) appUsage.dispose(); });
  quitStep('dispose.discordHub', () => { if (vivo(discordHub)) discordHub.dispose(); });
  quitStep('dispose.steamUninstall', () => { if (vivo(steamUninstall)) steamUninstall.dispose(); });
  quitStep('dispose.steamDownloads', () => { if (vivo(steamDownloads)) steamDownloads.dispose(); });
  quitStep('dispose.musicHub', () => { if (vivo(musicHub)) musicHub.dispose(); });
  quitStep('dispose.guideHotkey', () => { if (guide) guide.disposeHotkey(); });
  quitStep('dispose.captures', () => { if (captures) captures.dispose(); });
  quitStep('dispose.wiimoteGate', () => { if (wiimoteGate) wiimoteGate.dispose(); });
  quitStep('dispose.localWatch', () => { if (localWatch) localWatch.stop(); });
  quitStep('dispose.localCheck', () => { if (localCheck) localCheck.stop(); });
}

function enterDesktopMode(opts) {
  suppressProfileAsk(30000);
  return consoleBoot ? consoleBoot.enterDesktopMode(opts) : Promise.resolve({ ok: true });
}
// "Fechar Orbitals" no Modo Console: área de trabalho de pé antes de fechar, e o guardião não reabre o Orbitals
function ensureDesktopBeforeQuit(opts) {
  return consoleBoot ? consoleBoot.ensureDesktopBeforeQuit(opts) : Promise.resolve({ ok: true, skipped: true, explorerStarted: false });
}
function markUpdaterRestart() {
  return consoleBoot ? consoleBoot.markUpdaterRestart() : false;
}
function ensureDesktopDetachedIfNeeded(opts) {
  try { return consoleBoot ? consoleBoot.ensureDesktopDetachedIfNeeded(opts) : false; } catch { return false; }
}

// The upstream wmStart() asks this first: true = the Wii remote helper must wait until Windows has seen a remote
// (the gate starts it by itself then). docs/PERF-PARADO-PLAN.md, D2.
let wiimoteGate = null;
function wiimoteShouldWait(start) {
  try {
    if (!wiimoteGate) wiimoteGate = createWiimoteGate({ log: logf });
    return wiimoteGate.shouldWait(start);
  } catch (e) { logf('wiimote gate failed, helper allowed:', e.message); return false; }
}

module.exports = {
  init,
  onReopen: () => askWhoPlays('reopen'), // [FORK] Multi conta
  onWindowShown: w => {
    // (ALLY fatia 2) área de trabalho do Windows = a janela do Orbitals minimizada (Ir para a área de trabalho, Win+D,
    // barra de tarefas); de volta ao foco = saiu dela. Pela janela, e não pelo pedido, para não virar mouse se a ida falhar
    if (w && !allyFocusWins.has(w) && typeof w.on === 'function') {
      allyFocusWins.add(w);
      w.on('minimize', () => allyCtx({ onDesktop: true }, 'área de trabalho do Windows'));
      w.on('restore', () => allyCtx({ onDesktop: false }, 'Orbitals de volta'));
      w.on('focus', () => { allyCtx({ onDesktop: false }, 'Orbitals em foco'); healAllyKeys('Orbitals em foco'); if (recomp) recomp.refresh().catch(e => logf('recomp ao voltar ao Orbitals:', e.message)); if (quiex) quiex.refresh().catch(e => logf('quiex ao voltar ao Orbitals:', e.message)); });
    }
    return startupFocus ? startupFocus.onWindowShown(w) : false;
  },
  onDidFinishLoad: w => (startupFocus ? startupFocus.onDidFinishLoad(w) : false),
  onPadsChanged: (m, p) => (startupFocus ? startupFocus.onPadsChanged(m, p) : false),
  onUserActivity: () => { if (bootCoord) bootCoord.onUserActivity(); },
  waitStage3: () => (bootCoord ? bootCoord.waitStage3() : Promise.resolve()),
  waitBackgroundIdle: () => (bootCoord ? bootCoord.waitBackgroundIdle() : Promise.resolve()),
  scheduleLibraryBgJobs,
  wrapShotSources: sources => (bootCoord ? bootCoord.wrapShotSources(sources) : sources),
  withManualShotLookup: fn => (bootCoord ? bootCoord.withManualShotLookup(fn) : fn()),
  startup,
  stop,
  dispose,
  onLibraryBuilt,
  raDaConfig,
  guideAchievements: g => (achievements ? achievements.guideList(g) : null),
  onGameStart,
  onGuideCorner: on => { if (vivo(webApps)) webApps.cornerInteractive(on); if (perfOverlay) perfOverlay.setGuideOpen(on); },
  onGuideClosed: () => { if (ally) ally.guideClosed(); },
  onGameTrack,
  onAppStart, onPadMouse,
  onAppEnd,
  onTray,
  onGamePid,
  onGamePlaying,
  playStartAfterFullscreen: o => activity.playStartAfterFullscreen(o),
  onGameUndo,
  onGameEnd,
  enterDesktopMode,
  ensureDesktopBeforeQuit,
  markUpdaterRestart,
  ensureDesktopDetachedIfNeeded,
  extraRoots,
  localShelfEntries,
  localShelfIcon,
  emulatorLabel: exe => EMULADORES.conhecido(exe), playWith, // vários emuladores por plataforma
  emulatorIcons: async (sc, icon) => Object.fromEntries(await Promise.all(EMULADORES.lista(sc).filter(x => !x.padrao).map(async x => [EMULADORES.chave(x.exe), await icon(x.exe)]))),
  emuStatus: job => emuStatus(job), isFile: p => fsx.isFile(p), // emuladores: numa thread e sem travar
  coverIndex: (pccovers, steamart) => require('./capas-em-pasta').coverIndex({ dataDir: artDataDir, pccovers, steamart, log: deps.log }),
  steamScan: (p, o) => pcScan.steam(p, o), // jogos da Steam, na mesma thread das lojas
  pcScan: pc => pcScan.scan(pc), pcStores: pc => pcScan.status(pc), pcFindQuiver: () => pcScan.findQuiver(), // jogos das lojas, numa thread
  libraryScanStep,
  recompShelfEntries,
  quiexShelfEntries,
  webShelfEntries,
  webArgs: id => (webGames ? webGames.argsFor(id) : ''),
  recompCover,
  fanInfo: (id, exe) => (fanGames ? fanGames.info(id, exe) : null),
  recompBusyCheck: id => { if ((recompUpdater && recompUpdater.isWorkingOn(id)) || (fanGames && fanGames.isWorkingOn(id))) throw new Error(t('Este jogo está sendo atualizado ou recompilado. Espere terminar para jogar.')); },
  localFolderCover,
  autoCover,
  autoHero,
  gameArt,
  localGamesCount,
  guideConfig,
  getEmuPadChords: kind => emuHotkeys.resolvePadChords(kind),
  wiimoteShouldWait,
  // (exposed for tests only)
  _internal: { metaLookup }
};
