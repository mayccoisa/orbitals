'use strict';
// [FORK] Central de Downloads, Atualizações e Biblioteca Completa da Steam.
// Lê appmanifest_*.acf (StateFlags, BytesDownloaded/BytesToDownload, BytesStaged/BytesToStage)
// e logs/content_log.txt de forma 100% assíncrona, busca jogos não instalados via Steam Web API
// (quando API Key estiver configurada) e dispara gatilhos steam:// com allowlist estrita.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const vdf = require('../vdf');
const { t } = require('./i18n');
const { isTool, steamRoot, probeLibraries } = require('../steam');
const { mapLimit } = require('./util/fsx');
const { createContentLog, aplicarLog } = require('./steam-content-log');

const OWNED_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutos (para jogos recém-comprados aparecerem rápido)
const ATIVOS = new Set(['downloading', 'staging', 'starting', 'verifying']);
const DISCO_MS = 10000, TERMINADOS_MAX = 8;
const APPID_RE = /^\d{1,10}$/;
const ALLOWED_ACTIONS = new Set(['install', 'validate', 'run', 'openDownloads', 'update']);

const DEFAULT_STEAM_PATHS = process.platform === 'win32'
  ? ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']
  : [path.join(os.homedir(), '.local', 'share', 'Steam'), path.join(os.homedir(), '.steam', 'steam')];

function classifyStateFlags(flags, bytesDownloaded, bytesToDownload, bytesStaged, bytesToStage, hasDownloadingDir = false) {
  const f = Number(flags) || 0;
  const bDown = Math.max(0, Number(bytesDownloaded) || 0);
  const bTot = Math.max(0, Number(bytesToDownload) || 0);
  const bStg = Math.max(0, Number(bytesStaged) || 0);
  const bStgTot = Math.max(0, Number(bytesToStage) || 0);

  // Códigos conferidos com o content_log da Steam, que traz número e nome juntos (23/12/2026)
  const isQueued = !!(f & 8);
  const isPaused = !!(f & 512);
  const isRunning = !!((f & 256) || (f & 1024)); // rodando ou já iniciado; o log separa os dois (steam-content-log.js)
  const isUpdateReq = !!(f & 2);
  const isFullyInstalled = !!(f & 4);
  const downloadDone = bTot > 0 && bDown >= bTot;
  const stagingDone = bStgTot === 0 || bStg >= bStgTot;
  const gravando = bStgTot > 0 && bStg < bStgTot && (downloadDone || !bTot);

  let state = 'installed';
  if ((f & 1) || (f & 2048)) state = 'uninstalled'; // 2048: desinstalando
  else if (isPaused) state = 'paused';
  else if (f & 131072) state = 'verifying';
  else if (f & (2097152 | 4194304)) state = 'staging';
  else if (f & 1048576) state = 'downloading';
  else if (isRunning) {
    if (downloadDone && stagingDone && isFullyInstalled && !isUpdateReq) state = 'installed';
    else state = gravando ? 'staging' : bTot > 0 ? 'downloading' : 'starting';
  } else if (isFullyInstalled && !isUpdateReq) state = 'installed'; // ignora pasta residual em steamapps/downloading/<appid>
  else if (isQueued) state = 'queued';
  // Bytes pending with nothing received and no running flag is an update the Steam only queued or scheduled
  // (StateFlags 6 + ScheduledAutoUpdate): not a download yet (Phantom Blade Zero, 28/11/2026).
  else if (bTot > 0 && bDown < bTot && (bDown > 0 || hasDownloadingDir)) state = 'downloading';
  else if (gravando && (bStg > 0 || downloadDone || hasDownloadingDir)) state = 'staging';
  else if (isUpdateReq) state = hasDownloadingDir ? 'downloading' : 'update_required';
  else if (hasDownloadingDir && !(downloadDone && stagingDone)) state = 'downloading';

  let progressPct = 0;
  if (state === 'installed') {
    progressPct = 100;
  } else if (state === 'staging' && bStgTot > 0) {
    progressPct = Math.max(0, Math.min(100, Math.round((bStg / bStgTot) * 100)));
  } else if (bTot > 0) {
    progressPct = Math.max(0, Math.min(100, Math.round((bDown / bTot) * 100)));
  } else if (bStgTot > 0) {
    progressPct = Math.max(0, Math.min(100, Math.round((bStg / bStgTot) * 100)));
  }

  return { state, progressPct };
}

function parseManifestText(text, libraryPath, hasDownloadingDir = false) {
  let parsed = null;
  try {
    parsed = vdf.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
  const st = parsed && vdf.get(parsed, 'AppState');
  if (!st || typeof st !== 'object') return null;

  const appid = String(vdf.get(st, 'appid') || '').trim();
  const title = String(vdf.get(st, 'name') || '').trim();
  if (!APPID_RE.test(appid) || !title) return null;
  if (isTool(appid, title) || /soundtrack|dedicated server|\bsdk\b|benchmark/i.test(title)) return null;

  const stateFlags = Number(vdf.get(st, 'StateFlags') || 0);
  const bytesDownloaded = Number(vdf.get(st, 'BytesDownloaded') || 0);
  const bytesToDownload = Number(vdf.get(st, 'BytesToDownload') || 0);
  const bytesStaged = Number(vdf.get(st, 'BytesStaged') || 0);
  const bytesToStage = Number(vdf.get(st, 'BytesToStage') || 0);
  const sizeOnDisk = Number(vdf.get(st, 'SizeOnDisk') || 0);
  const scheduledAutoUpdate = Number(vdf.get(st, 'ScheduledAutoUpdate') || 0);
  const lastUpdated = Number(vdf.get(st, 'LastUpdated') || 0);
  const { state, progressPct } = classifyStateFlags(stateFlags, bytesDownloaded, bytesToDownload, bytesStaged, bytesToStage, hasDownloadingDir);

  return {
    appid,
    gameId: 'steam-' + appid,
    title,
    state,
    stateFlags,
    bytesDownloaded,
    bytesToDownload,
    bytesStaged,
    bytesToStage,
    sizeOnDisk,
    progressPct,
    scheduledAutoUpdate,
    lastUpdated,
    libraryPath: String(libraryPath || ''),
    coverUrl: `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appid}/library_600x900.jpg`,
    fallbackCoverUrl: `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`
  };
}

async function resolveLocalSteamCover(rootDir, appid, fileUrl) {
  if (!rootDir || !appid || typeof fileUrl !== 'function') return '';
  const cacheDir = path.join(rootDir, 'appcache', 'librarycache');
  const direct = [
    `${appid}_library_600x900_2x.jpg`,
    `${appid}_library_600x900.jpg`,
    `${appid}_header.jpg`,
    `${appid}_library_capsule.jpg`
  ];
  for (const name of direct) {
    const p = path.join(cacheDir, name);
    try {
      const st = await fsp.stat(p);
      if (st.isFile() && st.size > 0) return fileUrl(p);
    } catch {}
  }
  const subDir = path.join(cacheDir, String(appid));
  try {
    const ents = await fsp.readdir(subDir, { withFileTypes: true });
    const pref = ['library_600x900_2x.jpg', 'library_600x900.jpg', 'library_capsule.jpg', 'header.jpg'];
    for (const want of pref) {
      const hit = ents.find(e => e.isFile() && e.name.toLowerCase() === want);
      if (hit) return fileUrl(path.join(subDir, hit.name));
    }
    const anyJpg = ents.find(e => e.isFile() && /\.(?:jpg|jpeg|png|webp)$/i.test(e.name));
    if (anyJpg) return fileUrl(path.join(subDir, anyJpg.name));
  } catch {}
  return '';
}

const BAIXAR_STEAM = 'https://store.steampowered.com/about/';

function buildSteamUri(action, appid) {
  const act = String(action || '').trim();
  if (!ALLOWED_ACTIONS.has(act)) {
    throw new Error('Ação Steam não permitida.');
  }
  if (act === 'openDownloads') return 'steam://open/downloads';
  const id = String(appid || '').trim();
  if (!APPID_RE.test(id)) {
    throw new Error('AppID Steam inválido.');
  }
  // Não existe steam://update, e o install não faz nada num jogo instalado. O validate de um jogo com atualização pendente
  // tira ela do agendamento e baixa na hora (content_log de 23/12/2026).
  if (act === 'update') return `steam://validate/${id}`;
  return `steam://${act}/${id}`;
}

async function detectSteamIdAsync(steamRootDir) {
  const candidates = [];
  if (steamRootDir) candidates.push(path.join(steamRootDir, 'config', 'loginusers.vdf'));
  for (const d of DEFAULT_STEAM_PATHS) candidates.push(path.join(d, 'config', 'loginusers.vdf'));

  for (const file of candidates) {
    try {
      const txt = await fsp.readFile(file, 'utf8');
      const userRe = /"(\d{17})"\s*\{([^}]*)\}/g;
      let best = null;
      let m;
      while ((m = userRe.exec(txt)) !== null) {
        const steamId = m[1];
        const body = m[2];
        const persona = (body.match(/"PersonaName"\s*"([^"]+)"/) || [])[1] || '';
        const account = (body.match(/"AccountName"\s*"([^"]+)"/) || [])[1] || '';
        const ts = Number((body.match(/"Timestamp"\s*"(\d+)"/i) || [])[1] || 0);
        const auto = /"MostRecent"\s*"1"|"AutoLogin"\s*"1"/i.test(body);
        if (!best || (auto && !best.auto) || ts > best.ts) {
          best = { steamId, accountName: persona || account || steamId, ts, auto };
        }
      }
      if (best) return { steamId: best.steamId, accountName: best.accountName };
    } catch { /* tenta próximo */ }
  }
  return { steamId: '', accountName: '' };
}

function createSteamDownloadsManager(opts = {}) {
  const dataDir = opts.dataDir || os.tmpdir();
  const getSteamPath = typeof opts.getSteamPath === 'function' ? opts.getSteamPath : () => '';
  const openExternal = typeof opts.openExternal === 'function' ? opts.openExternal : async () => {};
  const fileUrl = typeof opts.fileUrl === 'function' ? opts.fileUrl : null;
  const safeStorage = opts.safeStorage || null;
  const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (typeof fetch === 'function' ? fetch : null);
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const onChanged = typeof opts.onChanged === 'function' ? opts.onChanged : () => {};
  const onCompleted = typeof opts.onCompleted === 'function' ? opts.onCompleted : () => {};
  const onUpdates = typeof opts.onUpdates === 'function' ? opts.onUpdates : () => {};
  const holdFront = typeof opts.holdFront === 'function' ? opts.holdFront : () => {}; // keep-front.js
  const modsReplaceFiles = typeof opts.modsReplaceFiles === 'function' ? opts.modsReplaceFiles : async () => false;
  const temSteam = typeof opts.temSteam === 'function' ? opts.temSteam : () => true;

  const configFile = path.join(dataDir, 'steam-downloads.json');
  const ownedCacheFile = path.join(dataDir, 'steam-owned-cache.json');

  let config = { steamId: '', apiKeyEnc: '', apiKeyPlain: '', keepAwake: true };
  let chaveSoNaMemoria = ''; // chave que veio da nuvem num Windows sem cifra: vale até fechar o app
  let ownedCache = { fetchedAt: 0, steamId: '', games: [] };
  // Progresso ao vivo (steam-live.js), PC acordado e terminados: docs/DOWNLOADS-AO-VIVO-PLAN.md
  const live = typeof opts.createLive === 'function' ? opts.createLive({ onSample: aoVivo }) : null;
  const setAwake = typeof opts.setAwake === 'function' ? opts.setAwake : () => {};
  const discos = new Map(); // biblioteca -> { em, livre }
  let terminados = [];
  const contentLog = createContentLog({ log, ...(opts.steamAberta ? { steamAberta: opts.steamAberta } : {}) });
  let lastSnapshot = null;
  let gravando = Promise.resolve();
  let prevStates = new Map(); // appid -> state
  let announcedUpdates = new Set(); // appids já avisados em atualização pendente
  let lastKnownByAppId = new Map(); // appid -> último item válido (evita sumir durante escrita atômica da Steam)
  let watchers = [];
  let debounceTimer = null;
  let activePollTimer = null, activePollMs = 0;
  let disposed = false;

  function encryptKey(plain) {
    const s = String(plain || '').trim();
    if (!s) return { apiKeyEnc: '', apiKeyPlain: '' };
    try {
      if (safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable()) {
        return { apiKeyEnc: safeStorage.encryptString(s).toString('base64'), apiKeyPlain: '' };
      }
    } catch (e) {
      log('[fork:steam-downloads] safeStorage encrypt failed:', e.message);
    }
    return { apiKeyEnc: '', apiKeyPlain: s };
  }

  function decryptKey(cfg) {
    if (!cfg) return '';
    if (cfg.apiKeyEnc) {
      try {
        if (safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable()) {
          return safeStorage.decryptString(Buffer.from(cfg.apiKeyEnc, 'base64')).trim();
        }
      } catch (e) {
        log('[fork:steam-downloads] safeStorage decrypt failed:', e.message);
      }
    }
    return String(cfg.apiKeyPlain || '').trim() || chaveSoNaMemoria;
  }

  function loadConfigSync() {
    try {
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        config = {
          steamId: String(raw.steamId || '').replace(/\D+/g, '').slice(0, 20),
          apiKeyEnc: String(raw.apiKeyEnc || ''),
          apiKeyPlain: String(raw.apiKeyPlain || ''),
          keepAwake: raw.keepAwake !== false
        };
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:steam-downloads] config load failed:', e.message);
    }
    try {
      const rawOwned = JSON.parse(fs.readFileSync(ownedCacheFile, 'utf8'));
      if (rawOwned && Array.isArray(rawOwned.games)) {
        ownedCache = {
          fetchedAt: Number(rawOwned.fetchedAt) || 0,
          steamId: String(rawOwned.steamId || ''),
          games: rawOwned.games
        };
      }
    } catch { /* sem cache ainda */ }
  }
  loadConfigSync();

  async function saveConfigAsync(patch = {}) {
    const next = { ...config };
    if (Object.prototype.hasOwnProperty.call(patch, 'steamId')) {
      next.steamId = String(patch.steamId || '').replace(/\D+/g, '').slice(0, 20);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'apiKey')) {
      const enc = encryptKey(patch.apiKey);
      next.apiKeyEnc = enc.apiKeyEnc;
      next.apiKeyPlain = patch.daConta ? '' : enc.apiKeyPlain;
      chaveSoNaMemoria = patch.daConta ? enc.apiKeyPlain : '';
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'keepAwake')) next.keepAwake = patch.keepAwake !== false;
    config = next;
    acordar();
    // uma gravação por vez: a pessoa pode salvar bem na hora em que chega algo da conta
    const vez = gravando.then(async () => {
      await fsp.mkdir(path.dirname(configFile), { recursive: true });
      const tmp = configFile + '.tmp';
      await fsp.writeFile(tmp, JSON.stringify(config, null, 2), 'utf8');
      await fsp.rename(tmp, configFile);
    });
    gravando = vez.catch(() => {}); // quem chamou recebe o erro pelo await abaixo
    await vez;
    return getPublicConfig();
  }

  async function resolveSteamRoot() {
    const hinted = steamRoot(getSteamPath());
    if (hinted) return hinted;
    for (const d of DEFAULT_STEAM_PATHS) {
      const r = steamRoot(d);
      if (r) return r;
    }
    return null;
  }

  async function scanManifests() {
    const rootDir = await resolveSteamRoot();
    if (!rootDir) {
      return { rootDir: null, libs: [], items: [], speed: { mbps: 0, mbPerSec: 0 } };
    }
    const libs = await probeLibraries(rootDir, { log, timeout: 4000 });
    const files = [];
    const downloadingDirs = new Set();

    for (const lib of libs) {
      const appsDir = path.join(lib, 'steamapps');
      try {
        const dlEnts = await fsp.readdir(path.join(appsDir, 'downloading'), { withFileTypes: true });
        for (const de of dlEnts) {
          if (de.isDirectory() && APPID_RE.test(de.name)) downloadingDirs.add(de.name);
        }
      } catch { /* pasta downloading opcional */ }

      try {
        const ents = await fsp.readdir(appsDir, { withFileTypes: true });
        for (const ent of ents) {
          const m = /^appmanifest_(\d+)\.acf$/i.exec(ent.name);
          if (ent.isFile() && m) {
            files.push({ file: path.join(appsDir, ent.name), lib, appidHint: m[1] });
          }
        }
      } catch { /* pasta indisponível */ }
    }

    const parsed = await mapLimit(files, 12, async ({ file, lib, appidHint }) => {
      const hasDlDir = downloadingDirs.has(appidHint);
      try {
        const txt = await fsp.readFile(file, 'utf8');
        const it = parseManifestText(txt, lib, hasDlDir);
        if (it) {
          // Preserva progresso se o manifest oscilar momentaneamente com 0 bytes durante transição de chunk/staging
          const prev = lastKnownByAppId.get(it.appid);
          const isActive = ATIVOS.has(it.state);
          if (isActive && prev && it.bytesToDownload === 0 && it.bytesToStage === 0 && prev.progressPct > 0 && prev.progressPct < 100) {
            it.progressPct = prev.progressPct;
            it.bytesDownloaded = prev.bytesDownloaded;
            it.bytesToDownload = prev.bytesToDownload;
          }
          if (it.state !== 'installed' && fileUrl) {
            const localCov = await resolveLocalSteamCover(rootDir, it.appid, fileUrl);
            if (localCov) it.coverUrl = localCov;
          } else if (it.state === 'installed' && prevStates.size > 0 && fileUrl) {
            const prevSt = prevStates.get(it.appid);
            if (ATIVOS.has(prevSt) || prevSt === 'queued') {
              const localCov = await resolveLocalSteamCover(rootDir, it.appid, fileUrl);
              if (localCov) it.coverUrl = localCov;
            }
          }
          return it;
        }
      } catch { /* escrita atômica em andamento */ }
      // Fallback: se o arquivo existe mas veio vazio/truncado no meio do save da Steam, mantém o último estado válido
      return lastKnownByAppId.get(appidHint) || null;
    });

    const seen = new Set();
    const items = [];
    for (const it of parsed) {
      if (!it || seen.has(it.appid)) continue;
      seen.add(it.appid);
      items.push(it);
      lastKnownByAppId.set(it.appid, it);
    }

    let speed = { mbps: 0, mbPerSec: 0 };
    if (items.some(it => it.state !== 'installed' && it.state !== 'uninstalled')) {
      const doLog = await contentLog.read(rootDir);
      for (const it of items) {
        const app = doLog.apps.get(it.appid);
        aplicarLog(it, app, doLog.existe);
        it.rodando = !!app && app.estado === 'rodando';
      }
      if (items.some(it => ATIVOS.has(it.state))) speed = doLog.speed;
    }
    return { rootDir, libs, items, speed };
  }

  // O que a Steam aberta diz agora vale mais que os arquivos. true quando o jogo trocou de seção (fila, baixando).
  function porAoVivo(it, s) {
    const a = s && s.apps.get(it.appid), antes = it.state;
    if (!a) return false;
    if (!a.rodando) {
      it.rodando = false;
      if (ATIVOS.has(it.state)) Object.assign(it, { state: 'queued', bytesPerSec: 0, etaSec: 0 });
      return it.state !== antes;
    }
    Object.assign(it, { state: a.fase, reason: '', rodando: true, bytesPerSec: 0, etaSec: 0 });
    if (a.total) Object.assign(it, { liveDone: a.feito, liveTotal: a.total, progressPct: Math.min(99, Math.floor(a.feito * 100 / a.total)), bytesPerSec: a.bytesPerSec || 0, etaSec: a.etaSec || 0 });
    return ATIVOS.has(antes) !== ATIVOS.has(it.state);
  }

  let relendo = false, sigVivo = '';
  function aoVivo(s) {
    if (disposed || !lastSnapshot) return;
    const itens = [...lastSnapshot.active, ...lastSnapshot.queued];
    let mudou = !s;
    if (s) for (const it of itens) if (porAoVivo(it, s)) mudou = true;
    if (mudou) { // começou, parou ou o auxiliar saiu: a leitura completa refaz as seções
      if (relendo) return;
      relendo = true;
      refresh({ notify: true }).catch(e => log('[fork:steam-downloads] live refresh failed:', e.message)).finally(() => { relendo = false; });
      return;
    }
    if (!itens.length) return;
    lastSnapshot.speed = velocidadeDe(lastSnapshot.active, lastSnapshot.speed);
    for (const it of lastSnapshot.active) lastSnapshot.badgesByGameId[it.gameId] = { state: it.state, progressPct: it.progressPct };
    // a cada segundo só vai o que muda, e só quando muda: a lista de não instalados passa de mil jogos
    const sig = JSON.stringify(itens.map(it => [it.appid, it.state, it.progressPct, it.liveDone, it.bytesPerSec, it.etaSec]));
    if (sig === sigVivo) return;
    sigVivo = sig;
    const { active, queued, speed, badgesByGameId } = lastSnapshot;
    try { onChanged({ active, queued, speed, badgesByGameId }); } catch (e) { log('[fork:steam-downloads] onChanged failed:', e.message); }
  }

  function velocidadeDe(ativos, doLog) {
    if (!ativos.some(it => it.liveTotal)) return doLog;
    const b = ativos.reduce((n, it) => n + (it.bytesPerSec || 0), 0);
    return { mbPerSec: Math.round(b / 1048576 * 10) / 10, mbps: Math.round(b * 8 / 1e6 * 10) / 10 };
  }

  async function porDisco(itens) {
    const agora = Date.now();
    for (const it of itens) {
      const raiz = path.parse(it.libraryPath).root;
      if (!raiz) continue;
      let d = discos.get(it.libraryPath); // a biblioteca, não a raiz: no Linux a raiz é uma só
      if (!d || agora - d.em > DISCO_MS) {
        try { const s = await fsp.statfs(it.libraryPath); d = { em: agora, livre: s.bavail * s.bsize }; } catch (e) { d = { em: agora, livre: null }; log('[fork:steam-downloads] espaço em disco:', e.message); }
        discos.set(it.libraryPath, d);
      }
      Object.assign(it, { drive: raiz.replace(/[\\/]+$/, '') || raiz, freeBytes: d.livre });
    }
  }

  let baixando = false;
  function acordar() { setAwake(!disposed && baixando && config.keepAwake !== false); }

  // Baixando lê a cada 1,5 s. Só com fila, a cada 5 s: a Steam retoma sem regravar o appmanifest, e só o log avisa.
  function syncActivePoller(ms) {
    if (disposed || ms === activePollMs) return;
    clearInterval(activePollTimer);
    activePollTimer = null;
    activePollMs = ms;
    if (ms) {
      activePollTimer = setInterval(() => {
        refresh({ notify: true }).catch(e => log('[fork:steam-downloads] poll failed:', e.message));
      }, ms);
      if (activePollTimer.unref) activePollTimer.unref();
    }
  }

  async function getPublicConfig() {
    const rootDir = await resolveSteamRoot();
    const detected = await detectSteamIdAsync(rootDir);
    const hasApiKey = !!decryptKey(config);
    return {
      steamDetected: !!rootDir,
      steamId: config.steamId || detected.steamId || '',
      detectedSteamId: detected.steamId || '',
      accountName: detected.accountName || '',
      hasApiKey,
      keepAwake: config.keepAwake !== false
    };
  }

  // Uma leitura por vez: uma atrasada gravaria "baixando" por cima da que já viu o jogo pronto. Quem chega no meio espera a
  // seguinte, que começa depois e por isso enxerga o que mudou.
  let lendo = null, seguinte = null;
  function refresh(options = {}) {
    if (!lendo) { lendo = lerTudo(options).finally(() => { lendo = null; }); return lendo; }
    if (seguinte) {
      seguinte.o.notify = seguinte.o.notify || options.notify;
      if (options.emit !== false) seguinte.o.emit = true;
      return seguinte.p;
    }
    const o = { ...options };
    seguinte = { o, p: lendo.catch(() => null).then(() => { seguinte = null; return refresh(o); }) };
    return seguinte.p;
  }

  async function lerTudo(options) {
    const { rootDir, libs, items, speed: doLog } = await scanManifests();
    const vivo = live && live.last();
    if (vivo) for (const it of items) if (ATIVOS.has(it.state) || it.state === 'queued') porAoVivo(it, vivo);
    const active = [];
    const paused = [];
    const queued = [];
    const updates = [];
    const installedIds = new Set();
    const badgesByGameId = {};

    for (const it of items) {
      if (it.state !== 'uninstalled') installedIds.add(it.appid);
      if (ATIVOS.has(it.state)) {
        active.push(it);
        badgesByGameId[it.gameId] = { state: it.state, progressPct: it.progressPct };
      } else if (it.state === 'paused') {
        paused.push(it);
        badgesByGameId[it.gameId] = { state: 'paused', progressPct: it.progressPct };
      } else if (it.state === 'queued') {
        queued.push(it);
        badgesByGameId[it.gameId] = { state: 'queued', progressPct: it.progressPct };
      } else if (it.state === 'update_required') {
        updates.push(it);
        badgesByGameId[it.gameId] = { state: 'update_required', progressPct: 0 };
      }

      if (options.notify && prevStates.size > 0) {
        const prev = prevStates.get(it.appid);
        if ((ATIVOS.has(prev) || prev === 'queued') && it.state === 'installed') {
          terminados = [{ appid: it.appid, gameId: it.gameId, title: it.title, coverUrl: it.coverUrl, fallbackCoverUrl: it.fallbackCoverUrl, sizeOnDisk: it.sizeOnDisk, at: Date.now() }, ...terminados.filter(x => x.appid !== it.appid)];
          try { onCompleted(it); } catch (e) { log('[fork:steam-downloads] onCompleted failed:', e.message); }
        }
      }
    }

    prevStates = new Map(items.map(it => [it.appid, it.state]));
    if (live) live.setApps([...active, ...queued].map(it => it.appid));
    syncActivePoller(active.length ? (vivo ? 5000 : 1500) : queued.length ? 5000 : 0); // ao vivo, os arquivos só confirmam
    baixando = active.some(it => it.rodando); // só o appmanifest não basta: download largado pela metade prenderia o PC acordado
    acordar();
    terminados = terminados.filter(x => items.some(it => it.appid === x.appid && it.state === 'installed')).slice(0, TERMINADOS_MAX);
    await porDisco([...active, ...queued, ...paused]);

    // Notificação agrupada de atualizações pendentes da Steam (uma única notificação com a contagem, nunca uma por jogo)
    const curUpdateIds = new Set(updates.map(u => u.appid));
    for (const id of [...announcedUpdates]) {
      if (!curUpdateIds.has(id)) announcedUpdates.delete(id);
    }
    if (options.notifyUpdates !== false && updates.length > 0) {
      const hasFresh = updates.some(u => !announcedUpdates.has(u.appid));
      if (hasFresh) {
        for (const u of updates) announcedUpdates.add(u.appid);
        try { onUpdates(updates.slice()); } catch (e) { log('[fork:steam-downloads] onUpdates failed:', e.message); }
      }
    }

    const notInstalled = (ownedCache.games || [])
      .filter(g => g && APPID_RE.test(String(g.appid)) && !installedIds.has(String(g.appid)))
      .map(g => ({
        appid: String(g.appid),
        gameId: 'steam-' + g.appid,
        title: String(g.title || ''),
        playtimeMinutes: Number(g.playtimeMinutes) || 0,
        lastPlayed: Number(g.lastPlayed) || 0,
        isNew: (Number(g.playtimeMinutes) || 0) === 0,
        installed: false,
        coverUrl: `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${g.appid}/library_600x900.jpg`
      }));
    const newNotInstalledCount = notInstalled.filter(g => g.isNew).length;

    const pubCfg = await getPublicConfig();
    const speed = velocidadeDe(active, doLog);
    const snapshot = {
      steamDetected: !!rootDir,
      librariesCount: libs.length,
      speed,
      active,
      paused,
      queued,
      updates,
      finished: terminados,
      totalAttention: active.length + paused.length + queued.length + updates.length,
      badgesByGameId,
      notInstalled,
      newNotInstalledCount,
      ownedCount: (ownedCache.games || []).length,
      ownedFetchedAt: ownedCache.fetchedAt || 0,
      config: pubCfg,
      updatedAt: Date.now()
    };

    const sig = JSON.stringify({
      a: active.map(x => [x.appid, x.state, x.progressPct, x.bytesDownloaded]),
      p: paused.map(x => [x.appid, x.progressPct, x.reason]),
      q: queued.map(x => [x.appid, x.progressPct, x.reason]),
      u: updates.map(x => x.appid),
      f: terminados.map(x => x.appid + x.at),
      s: speed.mbPerSec,
      n: notInstalled.length,
      c: [pubCfg.hasApiKey, pubCfg.steamId] // salvar ou receber a chave também avisa a tela
    });
    const changed = !lastSnapshot || lastSnapshot._sig !== sig;
    snapshot._sig = sig;
    lastSnapshot = snapshot;

    if (changed && options.emit !== false) {
      try { onChanged(stripInternal(snapshot)); } catch (e) { log('[fork:steam-downloads] onChanged failed:', e.message); }
    }
    return stripInternal(snapshot);
  }

  function stripInternal(snap) {
    if (!snap) return null;
    const { _sig, ...rest } = snap;
    return rest;
  }

  async function refreshOwned(options = {}) {
    const pubCfg = await getPublicConfig();
    const apiKey = decryptKey(config);
    const steamId = pubCfg.steamId;
    if (!apiKey) {
      return { ok: false, reason: 'missing_api_key', error: 'Configure sua Steam Web API Key para listar jogos não instalados.' };
    }
    if (!steamId) {
      return { ok: false, reason: 'missing_steam_id', error: 'SteamID64 não detectado. Informe seu SteamID nas configurações.' };
    }
    const fresh = !options.force && ownedCache.steamId === steamId && (Date.now() - ownedCache.fetchedAt) < OWNED_CACHE_TTL_MS && ownedCache.games.length > 0;
    if (fresh) {
      const snap = await refresh({ notify: true, emit: true });
      return { ok: true, cached: true, count: ownedCache.games.length, state: snap };
    }
    if (!fetchFn) {
      return { ok: false, reason: 'no_fetch', error: 'Cliente HTTP indisponível.' };
    }
    const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(steamId)}&include_appinfo=1&include_played_free_games=1&include_free_sub=1&format=json`;
    const res = await fetchFn(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) {
      throw new Error(`Steam Web API respondeu HTTP ${res.status}`);
    }
    const json = await res.json();
    if (decryptKey(config) !== apiKey) return { ok: false, reason: 'conta_mudou', error: t('A chave da Steam mudou durante a busca.') };
    const rawGames = (json && json.response && Array.isArray(json.response.games)) ? json.response.games : [];
    const games = rawGames
      .filter(g => g && APPID_RE.test(String(g.appid)) && g.name && !isTool(String(g.appid), g.name))
      .map(g => ({
        appid: String(g.appid),
        title: String(g.name).trim(),
        playtimeMinutes: Number(g.playtime_forever) || 0,
        lastPlayed: Number(g.rtime_last_played) || 0
      }))
      .sort((a, b) => (b.playtimeMinutes - a.playtimeMinutes) || a.title.localeCompare(b.title));

    ownedCache = { fetchedAt: Date.now(), steamId, games };
    try {
      await fsp.mkdir(path.dirname(ownedCacheFile), { recursive: true });
      const tmp = ownedCacheFile + '.tmp';
      await fsp.writeFile(tmp, JSON.stringify(ownedCache), 'utf8');
      await fsp.rename(tmp, ownedCacheFile);
    } catch (e) {
      log('[fork:steam-downloads] owned cache write failed:', e.message);
    }

    const snap = await refresh({ notify: true, emit: true });
    return { ok: true, cached: false, count: games.length, state: snap };
  }

  async function triggerAction({ action, appid } = {}) {
    if (action === 'getSteam') { await openExternal(BAIXAR_STEAM); return { ok: true, action }; } // D8: a página oficial, fixa aqui
    const uri = buildSteamUri(action, appid);
    if (!temSteam()) return { ok: false, code: 'sem-app', store: 'steam' };
    if (action === 'update') {
      // o validate devolve os originais: num jogo com mod trocando arquivo ele desfaria o mod, então quem decide é a pessoa
      if (await modsReplaceFiles(`steam-${appid}`)) {
        await openExternal(buildSteamUri('openDownloads'));
        return { ok: true, action: 'openDownloads', appid: String(appid), mods: true };
      }
      holdFront();
    }
    await openExternal(uri);
    return { ok: true, action: String(action), appid: appid ? String(appid) : '', uri };
  }

  async function startWatching() {
    stopWatching();
    if (disposed) return;
    const rootDir = await resolveSteamRoot();
    if (!rootDir) return;
    const libs = await probeLibraries(rootDir, { log, timeout: 4000 });
    for (const lib of libs) {
      const appsDir = path.join(lib, 'steamapps');
      try {
        const w = fs.watch(appsDir, { persistent: false }, (_ev, fname) => {
          if (fname && !/^appmanifest_\d+\.acf$/i.test(String(fname))) return;
          clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            refresh({ notify: true, emit: true }).catch(e => log('[fork:steam-downloads] watch refresh failed:', e.message));
          }, 500);
          if (debounceTimer.unref) debounceTimer.unref();
        });
        w.on('error', e => log('[fork:steam-downloads] watcher error:', e.message));
        watchers.push(w);
      } catch (e) {
        log('[fork:steam-downloads] watch failed:', e.message);
      }
    }
    await refresh({ notify: false, emit: true });
  }

  function stopWatching() {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    clearInterval(activePollTimer);
    activePollTimer = null;
    activePollMs = 0;
    for (const w of watchers) {
      try { w.close(); } catch {}
    }
    watchers = [];
  }

  function dispose() {
    disposed = true;
    if (live) live.dispose();
    acordar();
    stopWatching();
  }

  async function getCredentials() {
    const pub = await getPublicConfig();
    return { apiKey: decryptKey(config), steamId: pub.steamId || '', steamIdSalvo: config.steamId };
  }

  // a chave que trouxe a lista saiu do aparelho: os jogos não instalados dela saem junto
  async function esquecerLista() {
    ownedCache = { fetchedAt: 0, steamId: '', games: [] };
    await fsp.rm(ownedCacheFile, { force: true }).catch(e => log('[fork:steam-downloads] owned cache remove failed:', e.message));
    return refresh({ notify: false, emit: true });
  }

  return {
    getState: async (o = {}) => (lastSnapshot && !o.force ? stripInternal(lastSnapshot) : refresh({ notify: true })), // a tela aberta não pode engolir a conclusão
    refresh,
    refreshOwned,
    esquecerLista,
    getConfig: getPublicConfig,
    getCredentials,
    setConfig: saveConfigAsync,
    triggerAction,
    startWatching,
    stopWatching,
    dispose
  };
}

module.exports = {
  createSteamDownloadsManager,
  classifyStateFlags,
  parseManifestText,
  buildSteamUri
};
