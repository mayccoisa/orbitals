'use strict';
// [FORK] Central de Downloads, Atualizações e Biblioteca Completa da Steam.
// Lê appmanifest_*.acf (StateFlags, BytesDownloaded/BytesToDownload, BytesStaged/BytesToStage)
// e logs/content_log.txt de forma 100% assíncrona, busca jogos não instalados via Steam Web API
// (quando API Key estiver configurada) e dispara gatilhos steam:// com allowlist estrita.

const fs = require('fs');
const fsp = require('fs/promises');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const vdf = require('../vdf');
const { isTool, steamRoot, probeLibraries } = require('../steam');
const fsx = require('./util/fsx');
const { mapLimit } = fsx;

const OWNED_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutos (para jogos recém-comprados aparecerem rápido)
const APPID_RE = /^\d{1,10}$/;
const ALLOWED_ACTIONS = new Set(['install', 'uninstall', 'validate', 'run', 'openDownloads']);

const DEFAULT_STEAM_PATHS = process.platform === 'win32'
  ? ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']
  : [path.join(os.homedir(), '.local', 'share', 'Steam'), path.join(os.homedir(), '.steam', 'steam')];

function classifyStateFlags(flags, bytesDownloaded, bytesToDownload, bytesStaged, bytesToStage, hasDownloadingDir = false) {
  const f = Number(flags) || 0;
  const bDown = Math.max(0, Number(bytesDownloaded) || 0);
  const bTot = Math.max(0, Number(bytesToDownload) || 0);
  const bStg = Math.max(0, Number(bytesStaged) || 0);
  const bStgTot = Math.max(0, Number(bytesToStage) || 0);

  const isRunning = !!(f & 1024);
  const isStarting = !!(f & 512);
  const isPaused = !!((f & 256) || (f & 2048));
  const isUpdateReq = !!(f & 2);
  const isFullyInstalled = !!(f & 4);
  const downloadDone = bTot > 0 && bDown >= bTot;
  const stagingDone = bStgTot === 0 || bStg >= bStgTot;

  let state = 'installed';
  if (f & 1) state = 'uninstalled';
  else if (isFullyInstalled && !isRunning && !isStarting && !isUpdateReq && !isPaused) {
    // Fully installed: ignora pasta residual em steamapps/downloading/<appid>
    state = 'installed';
  } else if (isRunning && downloadDone && stagingDone && isFullyInstalled) {
    state = 'installed';
  // Bytes pending with nothing received and no running flag is an update the Steam only queued or scheduled
  // (StateFlags 6 + ScheduledAutoUpdate): not a download yet (Phantom Blade Zero, 28/11/2026).
  } else if (isRunning || (bTot > 0 && bDown < bTot && !isPaused && (bDown > 0 || hasDownloadingDir))) {
    state = (downloadDone && bStgTot > 0 && bStg < bStgTot) ? 'staging' : 'downloading';
  } else if (bStgTot > 0 && bStg < bStgTot && !isPaused) {
    state = 'staging';
  } else if (isStarting) state = 'starting';
  else if (isPaused) state = 'paused';
  else if (hasDownloadingDir && isUpdateReq) state = 'downloading';
  else if (isUpdateReq) state = 'update_required';
  else if (hasDownloadingDir && !isFullyInstalled && !(downloadDone && stagingDone)) state = 'downloading';
  else if (isFullyInstalled) state = 'installed';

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

function parseContentLogSpeed(tailText) {
  const txt = String(tailText || '');
  const matches = [...txt.matchAll(/Current download rate:\s*([0-9]+(?:\.[0-9]+)?)\s*Mbps/gi)];
  if (!matches.length) return { mbps: 0, mbPerSec: 0 };
  const last = matches[matches.length - 1];
  const mbps = Number(last[1]) || 0;
  return {
    mbps: Math.round(mbps * 10) / 10,
    mbPerSec: Math.round((mbps / 8) * 10) / 10
  };
}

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
  const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (typeof fetch === 'function' ? (...a) => globalThis.fetch(...a) : null);
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const onChanged = typeof opts.onChanged === 'function' ? opts.onChanged : () => {};
  const onCompleted = typeof opts.onCompleted === 'function' ? opts.onCompleted : () => {};

  // STEAM-QR-PLAN D2 e D7: a lista de jogos é de cada perfil. O Steam ID e a chave deste arquivo, e a lista que já
  // existia, são do primeiro perfil; os outros têm lista só com login próprio (steam-login.js).
  const getPerfil = typeof opts.getPerfil === 'function' ? opts.getPerfil : async () => ({ id: '', primeiro: true });
  const login = opts.login || null; // { conta(perfil), comAcesso(perfil, fn) }

  const configFile = path.join(dataDir, 'steam-downloads.json');
  const ownedCacheFile = path.join(dataDir, 'steam-owned-cache.json');

  let config = { steamId: '', apiKeyEnc: '', apiKeyPlain: '' };
  const semLista = () => ({ fetchedAt: 0, steamId: '', games: [] });
  let ownedCache = semLista();   // do primeiro perfil
  const outrasListas = new Map(); // id do perfil -> lista
  let lastSnapshot = null;
  let ultimaEmitida = '';        // assinatura do último estado que a tela recebeu
  let instalados = new Set();    // appids com manifesto, da última leitura
  let gravandoLista = Promise.resolve();
  let prevStates = new Map(); // appid -> state
  let lastKnownByAppId = new Map(); // appid -> último item válido (evita sumir durante escrita atômica da Steam)
  let watchers = [];
  let debounceTimer = null;
  let activePollTimer = null;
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
    return String(cfg.apiKeyPlain || '').trim();
  }

  function loadConfigSync() {
    try {
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        config = {
          steamId: String(raw.steamId || '').replace(/\D+/g, '').slice(0, 20),
          apiKeyEnc: String(raw.apiKeyEnc || ''),
          apiKeyPlain: String(raw.apiKeyPlain || '')
        };
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:steam-downloads] config load failed:', e.message);
    }
    try {
      const rawOwned = JSON.parse(fs.readFileSync(ownedCacheFile, 'utf8'));
      ownedCache = lerLista(rawOwned);
    } catch { /* sem cache ainda */ }
  }
  function lerLista(raw) {
    if (!raw || !Array.isArray(raw.games)) return semLista();
    return { fetchedAt: Number(raw.fetchedAt) || 0, steamId: String(raw.steamId || ''), games: raw.games };
  }
  loadConfigSync();

  const arquivoDaLista = perfil => (perfil.primeiro ? ownedCacheFile : path.join(dataDir, `steam-owned-cache.${perfil.id}.json`));
  // A conta que vale para o perfil: o login por QR na frente; sem ele, a chave, que é só do primeiro perfil.
  async function contaDoPerfil(perfil) {
    let c = null;
    try { c = login ? await login.conta(perfil.id) : null; }
    catch (e) { log('[fork:steam-downloads] conta do perfil não lida:', e.message); return { via: 'erro', steamId: '', expirada: false }; }
    if (c) return { via: 'qr', steamId: c.steamId, expirada: c.expirada };
    return { via: '', steamId: '', expirada: false };
  }
  async function listaDe(perfil, conta) {
    let l = ownedCache;
    if (!perfil.primeiro) {
      if (!outrasListas.has(perfil.id)) outrasListas.set(perfil.id, lerLista(await fsx.readJson(arquivoDaLista(perfil), null)));
      l = outrasListas.get(perfil.id);
      if (!conta.via) return semLista(); // perfil sem login vê só os instalados
    }
    if (conta.via === 'erro') return l; // arquivo preso por um instante: fica a última lista deste perfil
    // a lista guardada é de outra conta da Steam: não vale para quem entrou agora
    return conta.via === 'qr' && l.steamId !== conta.steamId ? semLista() : l;
  }
  async function guardarLista(perfil, lista) {
    if (perfil.primeiro) ownedCache = lista; else outrasListas.set(perfil.id, lista);
    // em fila: uma busca e um Desconectar próximos terminam no disco na ordem em que aconteceram
    gravandoLista = gravandoLista.then(() => fsx.writeJsonAtomic(arquivoDaLista(perfil), lista))
      .catch(e => log('[fork:steam-downloads] owned cache write failed:', e.message));
    await gravandoLista;
  }
  const marcaDaConta = id => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 10); // distingue contas sem mostrar o Steam ID
  const naoInstalados = lista => (lista.games || []).filter(g => g && APPID_RE.test(String(g.appid)) && !instalados.has(String(g.appid)));
  async function perfilPorId(id) {
    const p = await getPerfil(id);
    return { id: String(p.id || ''), primeiro: p.primeiro !== false };
  }

  async function saveConfigAsync(patch = {}) {
    const next = { ...config };
    if (Object.prototype.hasOwnProperty.call(patch, 'steamId')) {
      next.steamId = String(patch.steamId || '').replace(/\D+/g, '').slice(0, 20);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'apiKey')) {
      const enc = encryptKey(patch.apiKey);
      next.apiKeyEnc = enc.apiKeyEnc;
      next.apiKeyPlain = enc.apiKeyPlain;
    }
    config = next;
    await fsp.mkdir(path.dirname(configFile), { recursive: true });
    const tmp = configFile + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(config, null, 2), 'utf8');
    await fsp.rename(tmp, configFile);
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

  async function readSpeedFromContentLog(rootDir) {
    if (!rootDir) return { mbps: 0, mbPerSec: 0 };
    const logPath = path.join(rootDir, 'logs', 'content_log.txt');
    let fh = null;
    try {
      const st = await fsp.stat(logPath);
      if (!st.isFile() || st.size <= 0) return { mbps: 0, mbPerSec: 0 };
      const readLen = Math.min(32768, st.size);
      const startPos = Math.max(0, st.size - readLen);
      fh = await fsp.open(logPath, 'r');
      const buf = Buffer.alloc(readLen);
      await fh.read(buf, 0, readLen, startPos);
      return parseContentLogSpeed(buf.toString('utf8'));
    } catch {
      return { mbps: 0, mbPerSec: 0 };
    } finally {
      if (fh) { try { await fh.close(); } catch {} }
    }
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
          const isActive = it.state === 'downloading' || it.state === 'staging' || it.state === 'starting';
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
            if (prevSt === 'downloading' || prevSt === 'staging' || prevSt === 'starting') {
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

    const hasActive = items.some(it => it.state === 'downloading' || it.state === 'staging' || it.state === 'starting');
    const speed = hasActive ? await readSpeedFromContentLog(rootDir) : { mbps: 0, mbPerSec: 0 };
    return { rootDir, libs, items, speed };
  }

  function syncActivePoller(hasActive) {
    if (disposed) return;
    if (hasActive && !activePollTimer) {
      activePollTimer = setInterval(() => {
        refresh({ notify: true }).catch(e => log('[fork:steam-downloads] poll failed:', e.message));
      }, 1500);
      if (activePollTimer.unref) activePollTimer.unref();
    } else if (!hasActive && activePollTimer) {
      clearInterval(activePollTimer);
      activePollTimer = null;
    }
  }

  // de: o perfil e a conta já lidos por quem monta o retrato, para a lista e a marca da conta saírem da mesma leitura
  async function getPublicConfig(de) {
    const rootDir = await resolveSteamRoot();
    const detected = await detectSteamIdAsync(rootDir);
    const hasApiKey = !!decryptKey(config);
    const steamId = config.steamId || detected.steamId || '';
    const perfil = de ? de.perfil : await perfilPorId();
    const conta = de ? de.conta : await contaDoPerfil(perfil);
    return {
      steamDetected: !!rootDir,
      steamId,
      detectedSteamId: detected.steamId || '',
      accountName: detected.accountName || '',
      hasApiKey,
      // de onde vem a lista do perfil ativo: 'qr', 'chave' ou '' (nenhuma conta). perfil e conta dizem à tela de quem ela é
      lista: { via: conta.via === 'qr' ? 'qr' : (!conta.via && perfil.primeiro && hasApiKey && steamId ? 'chave' : ''), perfil: perfil.id, conta: conta.via === 'qr' ? marcaDaConta(conta.steamId) : '' }
    };
  }

  async function refresh(options = {}) {
    const { rootDir, libs, items, speed } = await scanManifests();
    const active = [];
    const paused = [];
    const updates = [];
    const installedIds = new Set();
    const badgesByGameId = {};

    for (const it of items) {
      if (it.state !== 'uninstalled') installedIds.add(it.appid);
      if (it.state === 'downloading' || it.state === 'staging' || it.state === 'starting') {
        active.push(it);
        badgesByGameId[it.gameId] = { state: it.state, progressPct: it.progressPct };
      } else if (it.state === 'paused') {
        paused.push(it);
        badgesByGameId[it.gameId] = { state: 'paused', progressPct: it.progressPct };
      } else if (it.state === 'update_required') {
        updates.push(it);
        badgesByGameId[it.gameId] = { state: 'update_required', progressPct: 0 };
      }

      if (options.notify && prevStates.size > 0) {
        const prev = prevStates.get(it.appid);
        if ((prev === 'downloading' || prev === 'staging' || prev === 'starting') && it.state === 'installed') {
          try { onCompleted(it); } catch (e) { log('[fork:steam-downloads] onCompleted failed:', e.message); }
        }
      }
    }

    prevStates = new Map(items.map(it => [it.appid, it.state]));
    syncActivePoller(active.length > 0);
    instalados = installedIds;

    const perfil = await perfilPorId();
    const conta = await contaDoPerfil(perfil);
    const lista = await listaDe(perfil, conta);
    const notInstalled = naoInstalados(lista)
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

    const pubCfg = await getPublicConfig({ perfil, conta });
    const snapshot = {
      steamDetected: !!rootDir,
      librariesCount: libs.length,
      speed,
      active,
      paused,
      updates,
      totalAttention: active.length + paused.length + updates.length,
      badgesByGameId,
      notInstalled,
      newNotInstalledCount,
      ownedCount: (lista.games || []).length,
      ownedFetchedAt: lista.fetchedAt || 0,
      config: pubCfg,
      updatedAt: Date.now()
    };

    const sig = JSON.stringify({
      a: active.map(x => [x.appid, x.state, x.progressPct, x.bytesDownloaded]),
      p: paused.map(x => [x.appid, x.progressPct]),
      u: updates.map(x => x.appid),
      s: speed.mbPerSec,
      n: notInstalled.length,
      o: [perfil.id, lista.steamId, lista.fetchedAt] // trocar de perfil troca a lista, mesmo com o mesmo tamanho
    });
    snapshot._perfil = perfil.id;
    lastSnapshot = snapshot;

    // compara com o que a tela já recebeu, não com a última leitura: uma leitura sem emitir engoliria o aviso
    if (ultimaEmitida !== sig && options.emit !== false) {
      ultimaEmitida = sig;
      try { onChanged(stripInternal(snapshot)); } catch (e) { log('[fork:steam-downloads] onChanged failed:', e.message); }
    }
    return stripInternal(snapshot);
  }

  function stripInternal(snap) {
    if (!snap) return null;
    const { _perfil, ...rest } = snap;
    return rest;
  }

  const pedirJogos = (campo, valor, steamId) => fetchFn(`https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?${campo}=${encodeURIComponent(valor)}&steamid=${encodeURIComponent(steamId)}&include_appinfo=1&include_played_free_games=1&include_free_sub=1&format=json`,
    { redirect: 'error', signal: AbortSignal.timeout(12000) });

  // "Testar conexão" da chave, que é da casa (amigos e conquistas) mesmo quando a lista do perfil vem do login por QR.
  async function testarChave() {
    const { apiKey, steamId } = await getCredentials();
    if (!apiKey) return { ok: false, reason: 'missing_api_key', error: 'Cole a chave da Web API da Steam para testar.' };
    if (!steamId) return { ok: false, reason: 'missing_steam_id', error: 'SteamID64 não detectado. Informe seu SteamID nas configurações.' };
    if (!fetchFn) return { ok: false, reason: 'no_fetch', error: 'Cliente HTTP indisponível.' };
    let res;
    try { res = await pedirJogos('key', apiKey, steamId); }
    catch (e) { throw new Error(`Sem resposta da Steam (${(e && e.name) || 'rede'}).`); } // e.message pode citar o endereço com a chave
    if (!res.ok) throw new Error(`Steam Web API respondeu HTTP ${res.status}`);
    return { ok: true, chave: true };
  }

  // Busca os jogos da conta. O perfil é fixado no começo: trocar de perfil no meio não mistura as listas.
  async function refreshOwned(options = {}) {
    const perfil = await perfilPorId(options.perfil);
    const conta = await contaDoPerfil(perfil);
    if (options.chave && (conta.via || !perfil.primeiro || !decryptKey(config))) return testarChave();
    const apiKey = decryptKey(config);
    const daCasa = perfil.primeiro ? (await getPublicConfig()).steamId : '';
    const steamId = conta.via === 'qr' ? conta.steamId : (perfil.primeiro ? daCasa : '');
    // login vencido: a chave ainda serve quando é da mesma conta (só o primeiro perfil tem chave)
    const porChave = perfil.primeiro && !!apiKey && (conta.via !== 'qr' || (conta.expirada && daCasa === conta.steamId));
    if (conta.via === 'erro') return { ok: false, reason: 'account_unreadable', error: 'Não deu para ler a conta da Steam neste PC. Tente de novo.' };
    if (conta.via === 'qr' && conta.expirada && !porChave) {
      return { ok: false, reason: 'login_expired', error: 'O acesso à Steam venceu. Entre de novo.' };
    }
    if (conta.via !== 'qr') {
      if (!perfil.primeiro) return { ok: false, reason: 'missing_account', error: 'Entre na Steam para listar os jogos não instalados.' };
      if (!apiKey) return { ok: false, reason: 'missing_api_key', error: 'Entre na Steam para listar os jogos não instalados.' };
      if (!steamId) return { ok: false, reason: 'missing_steam_id', error: 'SteamID64 não detectado. Informe seu SteamID nas configurações.' };
    }
    const atual = await listaDe(perfil, conta);
    const fresh = !options.force && atual.steamId === steamId && (Date.now() - atual.fetchedAt) < OWNED_CACHE_TTL_MS && atual.games.length > 0;
    if (fresh) {
      const snap = await refresh({ emit: true });
      return { ok: true, cached: true, steamId, count: atual.games.length, notInstalled: naoInstalados(atual), state: snap };
    }
    if (!fetchFn) {
      return { ok: false, reason: 'no_fetch', error: 'Cliente HTTP indisponível.' };
    }
    const pedir = (campo, valor) => pedirJogos(campo, valor, steamId);
    let res;
    try { res = porChave ? await pedir('key', apiKey) : await login.comAcesso(perfil.id, acesso => pedir('access_token', acesso)); }
    catch (e) {
      if (e && e.codigo === 'expirada') return { ok: false, reason: 'login_expired', error: 'O acesso à Steam venceu. Entre de novo.' };
      // a mensagem do fetch pode citar o endereço, que leva a chave ou o acesso
      throw new Error(`Sem resposta da Steam (${(e && (e.codigo || e.name)) || 'rede'}).`);
    }
    if (!res.ok) {
      throw new Error(`Steam Web API respondeu HTTP ${res.status}`);
    }
    const json = await res.json();
    // conta sem nenhum jogo vem com game_count 0; sem os dois campos, a Steam não respondeu a lista e a última boa fica
    const r = json && json.response;
    if (!r || (!Array.isArray(r.games) && r.game_count !== 0)) {
      if (atual.games.length) throw new Error('A Steam não devolveu a lista de jogos.');
    }
    const rawGames = r && Array.isArray(r.games) ? r.games : [];
    const games = rawGames
      .filter(g => g && APPID_RE.test(String(g.appid)) && g.name && !isTool(String(g.appid), g.name))
      .map(g => ({
        appid: String(g.appid),
        title: String(g.name).trim(),
        playtimeMinutes: Number(g.playtime_forever) || 0,
        lastPlayed: Number(g.rtime_last_played) || 0
      }))
      .sort((a, b) => (b.playtimeMinutes - a.playtimeMinutes) || a.title.localeCompare(b.title));

    // saiu ou trocou de conta enquanto a Steam respondia: esta lista não é mais de ninguém
    const depois = await contaDoPerfil(perfil);
    if (depois.via !== conta.via || depois.steamId !== conta.steamId) return { ok: false, reason: 'account_changed', error: 'A conta da Steam mudou durante a busca.' };
    const nova = { fetchedAt: Date.now(), steamId, games };
    await guardarLista(perfil, nova);

    const snap = await refresh({ emit: true });
    // notInstalled é do perfil desta busca; state é do perfil ativo agora, que pode já ser outro
    return { ok: true, cached: false, steamId, count: games.length, notInstalled: naoInstalados(nova), state: snap };
  }

  // Desconectar: os jogos daquela conta saem da Biblioteca do perfil.
  async function esquecerLista(id) {
    await guardarLista(await perfilPorId(id), semLista());
    return refresh({ emit: true });
  }

  async function triggerAction({ action, appid } = {}) {
    const uri = buildSteamUri(action, appid);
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
    for (const w of watchers) {
      try { w.close(); } catch {}
    }
    watchers = [];
  }

  function dispose() {
    disposed = true;
    stopWatching();
  }

  async function getCredentials() {
    const pub = await getPublicConfig();
    return { apiKey: decryptKey(config), steamId: pub.steamId || '' };
  }

  return {
    getState: async (o = {}) => (lastSnapshot && !o.force && lastSnapshot._perfil === (await perfilPorId()).id ? stripInternal(lastSnapshot) : refresh({ emit: false })),
    refresh,
    refreshOwned,
    esquecerLista,
    getConfig: () => getPublicConfig(),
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
  parseContentLogSpeed,
  buildSteamUri
};
