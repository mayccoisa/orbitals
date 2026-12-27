'use strict';
// [FORK] Hub Cloud Sync & Cloud Save Mirror (main/fork/hub-sync.js)
// Native Meu Hub port of Playnite Hub (CrossActivity):
//   1. Incremental library & session push to Cloudflare Worker + Firestore (POST /api/device/push)
//   2. Additive cloud save mirror via WebDAV (PUT /dav/<game>/<file> with X-Cofre-Origem & X-OC-Mtime)
//   3. Console-safe silent triggers on startup, 15s after game stop, and on shutdown

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const { execFile } = require('child_process');
const { titleKey } = require('./util/game-identity');
const { t } = require('./i18n');

const CROSS_ACTIVITY_EXT_ID = 'e2fa5575-d92f-4faf-bc31-7dc37cc99f42';
const GAMES_PER_BATCH = 120;
const MIN_SESSION_SECONDS = 300; // < 5 min = quick launch check, filtered on export just like Playnite Hub
const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB Worker body limit
const BYTES_PER_ROUND = 300 * 1024 * 1024; // 300 MB per mirror round
const MAX_PULL_PAGES = 20;
const FIREBASE_SIGN_IN_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword';
const VALID_DEVICE_KINDS = ['desktop', 'laptop', 'handheld'];
// [FORK] public site where the person confirms the device code (the Worker URL serves no pages: /entrar-aparelho there is 404)
const DEFAULT_SITE_URL = 'https://orbitals.maykcoisa.com.br';
// [FORK] Firebase Web API key of the Orbitals Hub site. Not a secret: it only identifies the Firebase project and
// is already public in the site bundle (playnite-hub README, "Login por e-mail"). Without it the e-mail login never worked.
const DEFAULT_FIREBASE_API_KEY = 'AIzaSyAplKJAg9fliXqZPTrswGcpWM1BuR1pAyo';

const SOURCE_LABELS = {
  steam: 'Steam',
  epic: 'Epic',
  gog: 'GOG',
  ubisoft: 'Ubisoft Connect',
  uplay: 'Ubisoft Connect',
  ea: 'EA App',
  origin: 'EA App',
  xbox: 'Xbox',
  battlenet: 'Battle.net',
  quiver: 'Quiver',
  local: 'Jogos Locais',
  custom: 'PC'
};

// Status vai ao Worker em inglês (os nomes que a web aceita em statusConhecido), com a mesma normalização do app.
const GAME_STATUS = require('../../renderer/fork/theme/game-status.js');

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function normalizeName(name) {
  if (!name) return '';
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^\p{L}\p{Nd}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sortedDistinct(list, max = 30) {
  if (!Array.isArray(list)) return [];
  const seen = new Map();
  for (const raw of list) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) continue;
    const low = s.toLowerCase();
    if (!seen.has(low)) seen.set(low, s);
  }
  return [...seen.values()]
    .sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }))
    .slice(0, max);
}

function toUtcIsoSeconds(ts) {
  const d = ts instanceof Date ? ts : new Date(Number(ts) || ts);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function maskSecret(key) {
  const s = String(key || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

function fingerprintGame(g) {
  const lastInicio = g.sessoes && g.sessoes.length ? g.sessoes[g.sessoes.length - 1].inicio : '';
  return [
    g.nome || '',
    g.fonte || '',
    g.plataforma || '',
    g.status || '',
    g.favorito ? '1' : '0',
    g.instalado ? '1' : '0',
    String(g.segundosPlaynite || 0),
    (g.generos || []).join(','),
    (g.publicadoras || []).join(','),
    (g.desenvolvedoras || []).join(','),
    (g.etiquetas || []).join(','),
    (g.recursos || []).join(','),
    (g.categorias || []).join(','),
    String((g.sessoes || []).length),
    lastInicio
  ].join('|');
}

function fileDigital(st) {
  const mtimeSec = Math.floor(st.mtimeMs / 1000);
  return `${st.size}:${mtimeSec}`;
}

function buildDavUrl(baseUrl, relPath) {
  const encoded = String(relPath || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map(seg => encodeURIComponent(seg))
    .join('/');
  return `${String(baseUrl || '').replace(/\/+$/, '')}/dav/${encoded}`;
}

function parseLudusaviConfigPath() {
  try {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const cfgFile = path.join(appData, 'ludusavi', 'config.yaml');
    if (!fs.existsSync(cfgFile)) return '';
    let inBackup = false;
    for (const line of fs.readFileSync(cfgFile, 'utf8').split(/\r?\n/)) {
      if (line.startsWith('backup:')) { inBackup = true; continue; }
      if (inBackup && line.length > 0 && !/^\s/.test(line)) break;
      if (!inBackup) continue;
      const trimmed = line.trim();
      if (trimmed.startsWith('path:')) {
        const val = trimmed.slice('path:'.length).trim().replace(/^['"]|['"]$/g, '');
        if (val) return val;
      }
    }
  } catch { /* ignore */ }
  const fallback = path.join(os.homedir(), 'ludusavi-backup');
  return fs.existsSync(fallback) ? fallback : '';
}

function findPlayniteCrossActivityDirs() {
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const roots = [
    path.join(home, 'Downloads', 'Playnite'),
    path.join(appData, 'Playnite'),
    path.join(localAppData, 'Playnite'),
    'C:\\Playnite',
    'D:\\Playnite',
    'F:\\Playnite'
  ];
  const found = [];
  for (const r of roots) {
    const extData = path.join(r, 'ExtensionsData', CROSS_ACTIVITY_EXT_ID);
    if (fs.existsSync(path.join(extData, 'config.json'))) {
      found.push(extData);
    }
  }
  return found;
}

function suggestDeviceKind(model = '', manufacturer = '', hasBattery = false) {
  const text = `${manufacturer} ${model}`.toLowerCase();
  if (/rog ally|rc71|rc72|steam deck|jupiter|galileo|legion go|claw|ayaneo|gpd |onexplayer|aokzoe/.test(text)) {
    return 'handheld';
  }
  return hasBattery ? 'laptop' : 'desktop';
}

function probeHardwareSpecs(version = '1.0.0') {
  return new Promise(resolve => {
    const cpus = os.cpus() || [];
    const base = {
      maquina: os.hostname(),
      versao: String(version || '1.0.0'),
      cpu: cpus[0] && cpus[0].model ? String(cpus[0].model).trim() : '',
      ram: os.totalmem() > 0 ? `${Math.round(os.totalmem() / (1024 ** 3))} GB` : ''
    };

    if (process.platform !== 'win32') {
      base.so = `${os.type()} ${os.release()}`;
      base.tipoSugerido = 'desktop';
      return resolve(cleanSpecs(base));
    }

    const ps = `
      $out = @{}
      try {
        $vids = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object {
          $_.Name -and ($_.Name -notmatch 'Basic Display|Parsec|Virtual|Meta ')
        } | Sort-Object -Property AdapterRAM -Descending
        if ($vids -and $vids[0].Name) { $out.gpu = [string]$vids[0].Name.Trim() }
      } catch {}
      try {
        $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($os -and $os.Caption) { $out.so = [string]$os.Caption.Trim() }
      } catch {}
      try {
        $cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($cs) {
          if ($cs.Model) { $out.modelo = [string]$cs.Model.Trim() }
          if ($cs.Manufacturer) { $out.fabricante = [string]$cs.Manufacturer.Trim() }
        }
      } catch {}
      try {
        $bat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
        $out.hasBattery = [bool]($null -ne $bat)
      } catch { $out.hasBattery = $false }
      $out | ConvertTo-Json -Compress
    `;

    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { timeout: 4500, windowsHide: true }, (err, stdout) => {
      if (!err && stdout) {
        try {
          const parsed = JSON.parse(String(stdout).trim());
          if (parsed.gpu) base.gpu = parsed.gpu;
          if (parsed.so) base.so = parsed.so;
          if (parsed.modelo) base.modelo = parsed.modelo;
          if (parsed.fabricante) base.fabricante = parsed.fabricante;
          base.tipoSugerido = suggestDeviceKind(base.modelo, base.fabricante, !!parsed.hasBattery);
          return resolve(cleanSpecs(base));
        } catch { /* fallback below */ }
      }
      base.tipoSugerido = suggestDeviceKind(base.modelo, base.fabricante, false);
      resolve(cleanSpecs(base));
    });
  });
}

function cleanSpecs(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      out[k] = String(v).trim();
    }
  }
  return out;
}

function httpRequestRaw(urlStr, { method = 'POST', headers = {}, bodyBuffer = null, timeoutMs = 90000, binary = false, maxBytes = 0, signal = null } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch {
      return reject(new Error(`URL inválida: ${urlStr}`));
    }
    const isHttps = parsed.protocol === 'https:';
    const lib = isHttps ? https : http;
    const reqHeaders = { ...headers };
    if (bodyBuffer) {
      reqHeaders['Content-Length'] = Buffer.byteLength(bodyBuffer);
    }
    const req = lib.request({
      method,
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      headers: reqHeaders,
      timeout: timeoutMs,
      ...(signal ? { signal } : {})
    }, res => {
      const chunks = [];
      let received = 0;
      res.on('data', c => {
        received += c.length;
        // [FORK] teto de resposta (mods na nuvem): corta na hora, sem juntar o excesso na memória
        if (maxBytes && received > maxBytes) {
          res.destroy(Object.assign(new Error(t('A resposta da nuvem passou do tamanho esperado.')), { code: 'RESPONSE_TOO_LARGE' }));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve({
          status: res.statusCode || 0,
          headers: res.headers || {},
          ...(binary ? { body } : { text: body.toString('utf8') })
        });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error(t('Tempo esgotado ao comunicar com o Hub Cloud.')), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    if (bodyBuffer && bodyBuffer.length) req.write(bodyBuffer);
    req.end();
  });
}

function parseServerError(text, status) {
  try {
    const obj = JSON.parse(text);
    if (obj && obj.erro) return String(obj.erro);
    if (obj && obj.error) return String(obj.error);
  } catch { /* plain text */ }
  const trimmed = String(text || '').trim();
  return trimmed || t('O servidor respondeu HTTP {status}.', { status });
}

// Fora da thread principal: a pasta de saves e o Memory Card passam de milhares de arquivos, e a
// versão síncrona travava o app a cada mudança de estado do Hub (revisão técnica de 20/12/2026).
const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });
async function isFileAsync(p) { try { return (await fsp.stat(p)).isFile(); } catch { return false; } }
async function readDirSafe(dir) { try { return await fsp.readdir(dir, { withFileTypes: true }); } catch { return null; } }

async function scanSaveMirrorFiles(ludusaviRoot, memoryCardVaultDir, includeMemoryCard) {
  const pending = [];

  // 1. SaveVault / Ludusavi folders containing mapping.yaml (1:1 with SaveMirrorUtils.Varrer)
  const rootEntries = ludusaviRoot ? await readDirSafe(ludusaviRoot) : null;
  if (rootEntries) {
    const gameDirs = rootEntries.filter(d => d.isDirectory()).map(d => d.name).sort(byName);
    for (const gameFolder of gameDirs) {
      const fullGameDir = path.join(ludusaviRoot, gameFolder);
      if (!(await isFileAsync(path.join(fullGameDir, 'mapping.yaml')))) continue;
      const walkFiles = async dir => {
        const entries = ((await readDirSafe(dir)) || []).sort((a, b) => byName(a.name, b.name));
        for (const ent of entries) {
          const full = path.join(dir, ent.name);
          if (ent.isDirectory()) await walkFiles(full);
          else if (ent.isFile()) {
            const inside = path.relative(fullGameDir, full).replace(/\\/g, '/');
            pending.push({ fullPath: full, relPath: `${gameFolder}/${inside}` });
          }
        }
      };
      await walkFiles(fullGameDir);
    }
  }

  // 2. Optional: Meu Hub Memory Card snapshots (<userData>/save-vault/registry.json + *.zip)
  const vaultEntries = includeMemoryCard && memoryCardVaultDir ? await readDirSafe(memoryCardVaultDir) : null;
  if (vaultEntries) {
    let reg = { entries: {} };
    try { reg = JSON.parse(await fsp.readFile(path.join(memoryCardVaultDir, 'registry.json'), 'utf8')); } catch { /* sem registro: usa o nome da pasta */ }
    const bySafeDir = new Map();
    for (const e of Object.values((reg && reg.entries) || {})) {
      if (!e || !e.id) continue;
      const safeId = String(e.id).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 100);
      const cleanTitle = String(e.title || e.id).replace(/[<>:"/\\|?*]+/g, '_').trim() || safeId;
      bySafeDir.set(safeId, cleanTitle);
    }
    const subDirs = vaultEntries.filter(d => d.isDirectory() && d.name !== '_trash').map(d => d.name).sort(byName);
    for (const sub of subDirs) {
      const folderPath = path.join(memoryCardVaultDir, sub);
      const label = bySafeDir.get(sub) || sub;
      const zips = ((await readDirSafe(folderPath)) || [])
        .filter(x => x.isFile() && /\.zip$/i.test(x.name)).map(x => x.name).sort(byName);
      for (const z of zips) pending.push({ fullPath: path.join(folderPath, z), relPath: `_MemoryCard/${label}/${z}` });
    }
  }

  return pending;
}

// Prévia de "quanto vai para a nuvem": soma em lotes, sem prender o processo principal.
async function measureSavesPreview(savesDir, memoryCardVaultDir, includeMemoryCard) {
  const files = await scanSaveMirrorFiles(savesDir, memoryCardVaultDir, includeMemoryCard);
  let bytes = 0;
  for (let i = 0; i < files.length; i += 32) {
    const sizes = await Promise.all(files.slice(i, i + 32).map(x => fsp.stat(x.fullPath).then(st => st.size, () => 0)));
    for (const n of sizes) bytes += n;
  }
  const games = new Set(files.map(x => x.relPath.split('/')[0])).size;
  return { games, files: files.length, totalMb: Math.round((bytes / 1048576) * 10) / 10, savesDir };
}

const HUB_OFICIAL = 'https://playnite-hub.mayconvsrocha.workers.dev';

function assertAllowedHubUrl(urlStr) {
  let parsed;
  try { parsed = new URL(urlStr); } catch { throw new Error(t('Endereço do Hub inválido.')); }
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error(t('O endereço do Hub precisa usar HTTPS.'));
  }
  return parsed.toString().replace(/\/+$/, '');
}

// [FORK] Servidor de teste: só com ORBITALS_DATA_DIR e só http://127.0.0.1:porta. Fora disso, null (e o hub fica offline).
function testHubFromEnv(env = process.env) {
  if (!env.ORBITALS_DATA_DIR || !env.ORBITALS_TEST_HUB) return null;
  const m = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/?$/.exec(String(env.ORBITALS_TEST_HUB).trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 65535) return null;
  return { url: `http://127.0.0.1:${Number(m[1])}`, key: String(env.ORBITALS_TEST_HUB_KEY || '').trim() || 'aparelho-de-teste' };
}

function mapFirebaseAuthError(code) {
  const map = {
    INVALID_LOGIN_CREDENTIALS: t('E-mail ou senha incorretos.'),
    EMAIL_NOT_FOUND: t('E-mail ou senha incorretos.'),
    INVALID_PASSWORD: t('E-mail ou senha incorretos.'),
    INVALID_EMAIL: t('E-mail inválido.'),
    USER_DISABLED: t('Esta conta está desativada.'),
    TOO_MANY_ATTEMPTS_TRY_LATER: t('Muitas tentativas. Aguarde alguns minutos e tente novamente.')
  };
  return map[code] || t('Não foi possível entrar com e-mail e senha.');
}

function createHubSyncManager({
  dataDir,
  currentVersion = '1.2.0',
  autoImportPlaynite = true,
  firebaseApiKey = DEFAULT_FIREBASE_API_KEY,
  getShelves = () => [],
  getCfg = () => ({}),
  getSessions = () => [],
  isLocalSession = () => true, // [FORK] DISPOSITIVOS-PLAN: only this device's sessions are pushed (D3)
  getDevice = () => null,
  onDeviceLinked = () => {},
  onHubDeviceUpdated = () => {},
  onKnownDevices = () => ({ added: [] }),
  onCloudSessions = () => ({ added: 0, skipped: 0 }),
  onSessionsPushed = () => {},
  onNewDevices = () => {},
  getHistory = () => ({}),
  isGameRunning = () => false,
  hardwareProbe = null,
  httpClient: rawHttpClient = httpRequestRaw,
  offline = false,
  testHub = null, // [FORK] { url, key } de testHubFromEnv: a nuvem inteira aponta para um servidor local
  onStateChanged = () => {},
  log = () => {}
}) {
  // [FORK] offline (test environment, ORBITALS_DATA_DIR): nothing ever leaves this PC, whatever key the config holds
  // (dev-tema.bat / dev-capas.bat copy data\hub-config.json with the real key). Every request of this
  // module (the push, pull, login and the WebDAV save mirror) goes through httpClient, so this is the one gate. (28/11/2026)
  // Com testHub, a única saída é o servidor local, sempre com a chave de teste: a real nem é lida do disco (cfgPath abaixo).
  const testHubClient = testHub && (async (url, opts = {}) => {
    if (new URL(url).origin !== testHub.url) throw new Error(t('Ambiente de teste: o Orbitals Cloud não envia nada (ORBITALS_DATA_DIR).'));
    const headers = { ...(opts.headers || {}) };
    if (headers['x-device-key']) headers['x-device-key'] = testHub.key;
    return rawHttpClient(url, { ...opts, headers });
  });
  const httpClient = testHubClient || (offline
    ? async () => { throw new Error(t('Ambiente de teste: o Orbitals Cloud não envia nada (ORBITALS_DATA_DIR).')); }
    : rawHttpClient);
  const cfgPath = path.join(dataDir, testHub ? 'hub-config.teste.json' : 'hub-config.json');
  const hashesPath = path.join(dataDir, 'hub-hashes.json');
  const mirrorStatePath = path.join(dataDir, 'hub-save-mirror.json');
  const opsLogPath = path.join(dataDir, 'hub-operations.log');
  const memoryCardVaultDir = path.join(dataDir, 'save-vault');

  let specsCache = null;
  let busyPush = false;
  let busyPull = false;
  let busySaves = false;
  let pushGeneration = 0;
  let savesGeneration = 0;
  let pendingTimers = [];
  let pendingEmailLogin = null; // in-memory only (idToken + info + expiresAt); never written to disk

  const defaultConfig = {
    hubEnabled: true,
    hubUrl: HUB_OFICIAL,
    siteUrl: '',
    firebaseApiKey: '',
    hubKey: '',
    deviceName: '',
    hubOnStartup: true,
    hubOnGameStopped: true,
    hubOnShutdown: true,
    gameStoppedDelaySeconds: 15,
    savesEnabled: true,
    savesFolder: '',
    mirrorMemoryCard: true,
    savesOnStartup: false,
    savesOnGameStopped: true,
    savesOnShutdown: true,
    lastPushAt: '',
    lastPushSummary: null,
    lastPushError: '',
    pullCursor: '',
    lastPullAt: '',
    lastPullSummary: null,
    lastPullError: '',
    lastSavesAt: '',
    lastSavesSummary: null,
    lastSavesError: '',
    importedFromPlaynite: false
  };

  let config = { ...defaultConfig, ...readJsonSafe(cfgPath, {}) };

  if (testHub) Object.assign(config, { hubUrl: testHub.url, hubKey: testHub.key });

  // Auto-import from Playnite CrossActivity on first boot if no HubKey is configured yet
  if (autoImportPlaynite && !testHub && !config.hubKey && !fs.existsSync(cfgPath)) {
    importFromPlayniteInternal({ silent: true });
  }

  function appendOpLog(tag, lines) {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const arr = Array.isArray(lines) ? lines : [String(lines)];
      const formatted = arr.map(l => `[${stamp}] ${String(tag).padEnd(10, ' ')} | ${l}`).join('\n') + '\n';
      fs.appendFileSync(opsLogPath, formatted, 'utf8');
    } catch { /* ignore log write error */ }
  }

  function readRecentLogs(maxLines = 60) {
    try {
      if (!fs.existsSync(opsLogPath)) return [];
      const all = fs.readFileSync(opsLogPath, 'utf8').split(/\r?\n/).filter(Boolean);
      return all.slice(-maxLines).reverse();
    } catch {
      return [];
    }
  }

  function persistConfig() {
    try {
      writeJsonAtomic(cfgPath, config);
    } catch (e) {
      log('[hub-sync] persistConfig failed:', e.message);
    }
  }

  function importFromPlayniteInternal({ customDir = '', silent = false } = {}) {
    const candidates = testHub ? [] : customDir
      ? [
          path.join(customDir, 'ExtensionsData', CROSS_ACTIVITY_EXT_ID),
          customDir
        ]
      : findPlayniteCrossActivityDirs();

    for (const extDir of candidates) {
      const pCfgFile = path.join(extDir, 'config.json');
      if (!fs.existsSync(pCfgFile)) continue;
      const pCfg = readJsonSafe(pCfgFile, null);
      if (!pCfg || (!pCfg.HubKey && !pCfg.HubUrl)) continue;

      if (pCfg.HubUrl) config.hubUrl = String(pCfg.HubUrl).trim();
      if (pCfg.HubKey) config.hubKey = String(pCfg.HubKey).trim();
      if (typeof pCfg.HubEnabled === 'boolean') config.hubEnabled = pCfg.HubEnabled;
      if (typeof pCfg.HubOnStartup === 'boolean') config.hubOnStartup = pCfg.HubOnStartup;
      if (typeof pCfg.HubOnGameStopped === 'boolean') config.hubOnGameStopped = pCfg.HubOnGameStopped;
      if (typeof pCfg.HubOnShutdown === 'boolean') config.hubOnShutdown = pCfg.HubOnShutdown;
      if (typeof pCfg.SavesEnabled === 'boolean') config.savesEnabled = pCfg.SavesEnabled;
      if (pCfg.SavesFolder) config.savesFolder = String(pCfg.SavesFolder).trim();
      config.importedFromPlaynite = true;

      // Also seed hashes and save-mirror state if we don't have local ones yet (avoids redundant re-uploads)
      const pHashes = path.join(extDir, 'hub-hashes.json');
      if (!fs.existsSync(hashesPath) && fs.existsSync(pHashes)) {
        try { fs.mkdirSync(dataDir, { recursive: true }); fs.copyFileSync(pHashes, hashesPath); } catch { /* optional */ }
      }
      const pMirror = path.join(extDir, 'save-mirror.json');
      if (!fs.existsSync(mirrorStatePath) && fs.existsSync(pMirror)) {
        try { fs.mkdirSync(dataDir, { recursive: true }); fs.copyFileSync(pMirror, mirrorStatePath); } catch { /* optional */ }
      }
      const pDevices = readJsonSafe(path.join(extDir, 'devices.json'), []);
      if (Array.isArray(pDevices) && pDevices[0] && pDevices[0].DisplayName && !config.deviceName) {
        config.deviceName = String(pDevices[0].DisplayName);
      }

      persistConfig();
      if (!silent) {
        appendOpLog('IMPORT', `Configuração importada do Playnite (${config.hubUrl}).`);
        emitState();
      }
      return { ok: true, imported: true, hubUrl: config.hubUrl, hasKey: !!config.hubKey, savesFolder: resolvedSavesFolder() };
    }

    return { ok: false, imported: false, error: t('Nenhuma configuração do Playnite Hub encontrada.') };
  }

  function resolvedSavesFolder() {
    if (config.savesFolder && String(config.savesFolder).trim()) return String(config.savesFolder).trim();
    return parseLudusaviConfigPath();
  }

  // A prévia dos saves sai de um cache: getState() só devolve o último número e, se ele ficou velho
  // (outra pasta, Memory Card ligado ou mais de um minuto), pede uma medição em segundo plano que
  // avisa o estado de novo ao terminar.
  const PREVIEW_TTL_MS = 60 * 1000;
  let previewCache = null; // { key, at, value }
  let previewRun = null;
  function refreshSavesPreview() {
    if (previewRun) return previewRun;
    const savesDir = resolvedSavesFolder();
    const key = `${savesDir}|${!!config.mirrorMemoryCard}`;
    previewRun = measureSavesPreview(savesDir, memoryCardVaultDir, !!config.mirrorMemoryCard)
      .catch(e => { log('[fork:hub] saves preview failed:', e.message); return { games: 0, files: 0, totalMb: 0, savesDir }; })
      .then(value => { previewCache = { key, at: Date.now(), value }; })
      .finally(() => { previewRun = null; emitState(); });
    return previewRun;
  }
  function savesPreviewNow(savesDir) {
    const key = `${savesDir}|${!!config.mirrorMemoryCard}`;
    const fresh = previewCache && previewCache.key === key && Date.now() - previewCache.at < PREVIEW_TTL_MS;
    if (!fresh) refreshSavesPreview();
    if (previewCache && previewCache.key === key) return { ...previewCache.value, calculando: !fresh };
    return { games: 0, files: 0, totalMb: 0, savesDir, calculando: true };
  }

  function getState() {
    const savesDir = resolvedSavesFolder();
    const savesPreview = savesPreviewNow(savesDir);

    return {
      hubEnabled: !!config.hubEnabled,
      hubUrl: config.hubUrl || '',
      siteUrl: config.siteUrl || '',
      hasFirebaseApiKey: Boolean(String(config.firebaseApiKey || firebaseApiKey || '').trim()),
      hasKey: Boolean(config.hubKey && String(config.hubKey).trim()),
      maskedKey: maskSecret(config.hubKey),
      deviceName: config.deviceName || '',
      hubOnStartup: config.hubOnStartup !== false,
      hubOnGameStopped: config.hubOnGameStopped !== false,
      hubOnShutdown: config.hubOnShutdown !== false,
      gameStoppedDelaySeconds: Number(config.gameStoppedDelaySeconds) || 15,
      savesEnabled: !!config.savesEnabled,
      savesFolder: config.savesFolder || '',
      resolvedSavesFolder: savesDir || '',
      mirrorMemoryCard: config.mirrorMemoryCard !== false,
      savesOnStartup: !!config.savesOnStartup,
      savesOnGameStopped: config.savesOnGameStopped !== false,
      savesOnShutdown: config.savesOnShutdown !== false,
      lastPushAt: config.lastPushAt || '',
      lastPushSummary: config.lastPushSummary || null,
      lastPushError: config.lastPushError || '',
      lastPullAt: config.lastPullAt || '',
      lastPullSummary: config.lastPullSummary || null,
      lastPullError: config.lastPullError || '',
      lastSavesAt: config.lastSavesAt || '',
      lastSavesSummary: config.lastSavesSummary || null,
      lastSavesError: config.lastSavesError || '',
      importedFromPlaynite: !!config.importedFromPlaynite,
      device: safeDevice(),
      busyPush,
      busyPull,
      busySaves,
      savesPreview
    };
  }

  function safeDevice() {
    try { return getDevice() || null; } catch (e) { log('[fork:hub] device read failed:', e.message); return null; }
  }

  function emitState() {
    try { onStateChanged(getState()); } catch { /* ignore */ }
  }

  function saveConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return getState();
    if (typeof patch.hubEnabled === 'boolean') config.hubEnabled = patch.hubEnabled;
    if (typeof patch.hubUrl === 'string' && !testHub) config.hubUrl = patch.hubUrl.trim().replace(/\/+$/, '');
    if (typeof patch.siteUrl === 'string') config.siteUrl = patch.siteUrl.trim().replace(/\/+$/, '');
    if (typeof patch.firebaseApiKey === 'string') config.firebaseApiKey = patch.firebaseApiKey.trim().slice(0, 128);
    if (typeof patch.hubKey === 'string' && !testHub && !patch.hubKey.includes('••••')) {
      config.hubKey = patch.hubKey.trim();
    }
    if (typeof patch.hubOnStartup === 'boolean') config.hubOnStartup = patch.hubOnStartup;
    if (typeof patch.hubOnGameStopped === 'boolean') config.hubOnGameStopped = patch.hubOnGameStopped;
    if (typeof patch.hubOnShutdown === 'boolean') config.hubOnShutdown = patch.hubOnShutdown;
    if (patch.gameStoppedDelaySeconds !== undefined) {
      config.gameStoppedDelaySeconds = Math.max(0, Math.min(120, Number(patch.gameStoppedDelaySeconds) || 15));
    }
    if (typeof patch.savesEnabled === 'boolean') config.savesEnabled = patch.savesEnabled;
    if (typeof patch.savesFolder === 'string') config.savesFolder = patch.savesFolder.trim();
    if (typeof patch.mirrorMemoryCard === 'boolean') config.mirrorMemoryCard = patch.mirrorMemoryCard;
    if (typeof patch.savesOnStartup === 'boolean') config.savesOnStartup = patch.savesOnStartup;
    if (typeof patch.savesOnGameStopped === 'boolean') config.savesOnGameStopped = patch.savesOnGameStopped;
    if (typeof patch.savesOnShutdown === 'boolean') config.savesOnShutdown = patch.savesOnShutdown;
    persistConfig();
    emitState();
    return getState();
  }

  async function postJsonUnauth(apiPath, bodyObj, { extraHeaders = {}, timeoutMs = 20000 } = {}) {
    const baseUrl = assertAllowedHubUrl(String(config.hubUrl || '').trim());
    const payload = Buffer.from(JSON.stringify(bodyObj || {}), 'utf8');
    const res = await httpClient(`${baseUrl}${apiPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'User-Agent': `MeuHub/${currentVersion}`,
        ...extraHeaders
      },
      bodyBuffer: payload,
      timeoutMs
    });
    if (res.status < 200 || res.status >= 300) {
      const err = new Error(parseServerError(res.text, res.status));
      err.statusCode = res.status;
      throw err;
    }
    return res.text;
  }

  async function postJson(apiPath, bodyObj) {
    const baseUrl = assertAllowedHubUrl(String(config.hubUrl || '').trim());
    const key = String(config.hubKey || '').trim();
    if (!baseUrl || !key) throw new Error(t('Cole a chave do aparelho e a URL do Hub antes de sincronizar.'));

    const payload = Buffer.from(JSON.stringify(bodyObj), 'utf8');
    const res = await httpClient(`${baseUrl}${apiPath}`, {
      method: 'POST',
      headers: {
        'x-device-key': key,
        'Content-Type': 'application/json; charset=utf-8',
        'User-Agent': `MeuHub/${currentVersion}`
      },
      bodyBuffer: payload,
      timeoutMs: 90000
    });

    if (res.status < 200 || res.status >= 300) {
      const err = new Error(parseServerError(res.text, res.status));
      err.statusCode = res.status;
      throw err;
    }
    return res.text;
  }

  // [FORK] Mods na nuvem (docs/MODS-NUVEM-PLAN.md): requisição autenticada só para /api/device/mods. A chave fica aqui
  // dentro; quem chama recebe { status, headers, body: Buffer } e decide o que fazer com cada status.
  async function modsRequest(apiPath, { method = 'GET', body = null, contentType = '', timeoutMs = 120000, maxBytes = 1 << 20, signal = null } = {}) {
    // [FORK] Tela Nuvem: o cofre entra aqui só para leitura, com as mesmas travas de servidor e de chave
    const cofre = apiPath === '/api/device/cofre' && method === 'GET';
    if (!cofre && !/^\/api\/device\/mods(\/[a-z0-9]{1,96}(\/pecas\/[a-f0-9]{64})?)?$/.test(String(apiPath))) throw new Error('Rota de mods inválida.');
    const baseUrl = assertAllowedHubUrl(String(config.hubUrl || '').trim());
    // mod é código que roda dentro do jogo: só vem do servidor do Orbitals
    if (!testHub && !offline && new URL(baseUrl).origin !== HUB_OFICIAL) throw new Error(t('Mods na nuvem só funcionam com o servidor oficial do Orbitals.'));
    const key = String(config.hubKey || '').trim();
    if (!key) throw Object.assign(new Error(t('Entre na sua conta do Orbitals Cloud neste aparelho para usar os mods na nuvem.')), { statusCode: 401 });
    return httpClient(`${baseUrl}${apiPath}`, {
      method,
      headers: {
        'x-device-key': key,
        ...(contentType ? { 'Content-Type': contentType } : {}),
        'User-Agent': `MeuHub/${currentVersion}`
      },
      bodyBuffer: body,
      timeoutMs,
      binary: true,
      maxBytes,
      signal
    });
  }

  function buildLibraryPayload() {
    const shelves = getShelves() || [];
    const cfg = getCfg() || {};
    const ui = (cfg && cfg.ui) || {};
    const hiddenSet = new Set(Array.isArray(ui.hidden) ? ui.hidden : []);
    const favSet = new Set(Array.isArray(ui.favorites) ? ui.favorites : []);
    const statusMap = (ui.gameStatus && typeof ui.gameStatus === 'object') ? ui.gameStatus : {};
    const history = getHistory() || {};

    // Index all valid (>= 5 min) sessions by gameId AND normalized game title
    const rawSessions = getSessions() || [];
    const sessionsById = new Map();
    const sessionsByNormName = new Map();
    const totalSecById = new Map();

    const isRecompSess = s => {
      if (!s) return false;
      const sys = String(s.system || s.platform || '').trim().toLowerCase();
      if (sys === 'recomp') return true;
      const gid = String(s.id || '').trim().toLowerCase();
      return gid.startsWith('recomp:') || gid.startsWith('recomp-') || gid.startsWith('recomp_');
    };

    for (const s of rawSessions) {
      if (!s || !isLocalSession(s)) continue;
      const secs = Math.round(Number(s.durationSec || s.seconds || 0));
      if (secs <= 0) continue;
      const recompBlocked = isRecompSess(s) && !s.includeInCloud;
      if (s.id && !recompBlocked) totalSecById.set(s.id, (totalSecById.get(s.id) || 0) + secs);
      if (recompBlocked) continue;
      if (secs < MIN_SESSION_SECONDS && !s.includeInCloud) continue;

      const inicio = toUtcIsoSeconds(s.startedAt || s.date);
      if (!inicio) continue;
      const item = { inicio, segundos: secs };

      if (s.id) {
        if (!sessionsById.has(s.id)) sessionsById.set(s.id, []);
        sessionsById.get(s.id).push(item);
      }
      const norm = normalizeName(s.title || s.gameName || '');
      if (norm) {
        if (!sessionsByNormName.has(norm)) sessionsByNormName.set(norm, []);
        sessionsByNormName.get(norm).push(item);
      }
    }

    const seenIds = new Set();
    const games = [];

    for (const sh of shelves) {
      if (!sh || sh.id === 'home' || sh.id === 'all') continue;
      for (const g of sh.games || []) {
        if (!g || !g.id) continue;
        if (seenIds.has(g.id)) continue;
        seenIds.add(g.id);
        if (g.hidden || hiddenSet.has(g.id)) continue;

        const title = String(g.title || g.name || '').trim();
        if (!title) continue;

        const normTitle = normalizeName(title);
        const byId = sessionsById.get(g.id) || [];
        const byName = sessionsByNormName.get(normTitle) || [];
        // Merge sessions deduplicating by inicio + segundos
        const sessMap = new Map();
        for (const sp of [...byId, ...byName]) {
          const k = `${sp.inicio}|${sp.segundos}`;
          if (!sessMap.has(k)) sessMap.set(k, sp);
        }
        const sessoes = [...sessMap.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));

        const srcRaw = String(g.source || g.store || g.kind || '').toLowerCase();
        const isPcShelf = sh.id === 'pc' || sh.id === 'web' || sh.id === 'custom' || sh.id === 'recomp' || sh.id.startsWith('pc-') || sh.id === 'local' || sh.id === 'fangames';
        const fonte = SOURCE_LABELS[srcRaw] || (sh.id === 'local' ? 'Jogos Locais' : (isPcShelf ? (sh.name || 'PC') : (sh.name || sh.id)));
        const plataforma = isPcShelf ? 'PC (Windows)' : (sh.name || g.platform || sh.id);

        let lojaId = g.appid ? String(g.appid) : (g.storeId ? String(g.storeId) : null);
        if (!lojaId && /^pc:steam_(\d+)$/i.test(g.id)) {
          lojaId = RegExp.$1;
        }

        const rawGenres = Array.isArray(g.genres)
          ? g.genres
          : (g.genre ? String(g.genre).split(/[,;/]/).map(x => x.trim()).filter(Boolean) : []);
        const rawPubs = Array.isArray(g.publishers)
          ? g.publishers
          : (g.publisher ? [String(g.publisher).trim()].filter(Boolean) : []);
        const rawDevs = Array.isArray(g.developers)
          ? g.developers
          : (g.developer ? [String(g.developer).trim()].filter(Boolean) : []);

        // fonte única: cfg.games[id].status (IPC game:status); ui.gameStatus e g.status (importação) ficam de reserva
        const own = cfg.games && cfg.games[g.id] && cfg.games[g.id].status;
        const status = GAME_STATUS.normalize(own || statusMap[g.id] || g.status || '') || null;

        const isRecompGame = sh.id === 'recomp' || String(g.kind || '').toLowerCase() === 'recomp' || /^recomp[:_-]/i.test(String(g.id || ''));
        const histEntry = history[g.id] || {};
        const histSecs = isRecompGame ? 0 : Math.round(Number(histEntry.seconds || histEntry.playtimeSec || (histEntry.ms ? histEntry.ms / 1000 : 0) || 0));
        const propSecs = isRecompGame ? 0 : Math.round(Number(g.playtimeSec || (g.playtimeMinutes ? g.playtimeMinutes * 60 : 0) || 0));
        const sessSecs = totalSecById.get(g.id) || sessoes.reduce((acc, x) => acc + x.segundos, 0);
        const segundosPlaynite = isRecompGame ? sessoes.reduce((acc, x) => acc + x.segundos, 0) : Math.max(histSecs, propSecs, sessSecs);

        games.push({
          pid: String(g.id),
          nome: title,
          fonte: fonte || null,
          lojaId: lojaId || null,
          plataforma: plataforma || null,
          generos: rawGenres.slice(0, 8),
          publicadoras: rawPubs.slice(0, 4),
          desenvolvedoras: rawDevs.slice(0, 4),
          etiquetas: sortedDistinct(g.tags || [], 30),
          recursos: sortedDistinct(g.features || [], 30),
          categorias: sortedDistinct(g.categories || g.collections || [], 30),
          status,
          favorito: Boolean(favSet.has(g.id) || g.favorite),
          instalado: g.installed !== false,
          segundosPlaynite,
          sessoes
        });
      }
    }

    return games;
  }

  async function getHardwareInfo() {
    if (!specsCache) {
      specsCache = hardwareProbe
        ? await hardwareProbe(currentVersion)
        : await probeHardwareSpecs(currentVersion);
    }
    return specsCache;
  }

  async function testConnection() {
    const raw = await postJson('/api/device/push', { jogos: [] });
    let deviceName = '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.aparelho) deviceName = String(parsed.aparelho);
    } catch { /* ignore */ }
    if (deviceName) {
      config.deviceName = deviceName;
      persistConfig();
      try { onHubDeviceUpdated({ name: deviceName }); } catch (e) { log('[fork:hub] device name sync failed:', e.message); }
      emitState();
    }
    const msg = deviceName
      ? t('Chave válida! Este aparelho aparece no Hub como "{nome}".', { nome: deviceName })
      : t('Chave válida! Conexão estabelecida com o Hub Cloud.');
    appendOpLog('TEST', msg);
    return { ok: true, deviceName, message: msg };
  }

  async function pushNow({ full = false, origin = 'manual' } = {}) {
    if (busyPush) return { ok: false, busy: true, error: t('Já existe um envio em andamento.') };
    if (!config.hubUrl || !config.hubKey) {
      return { ok: false, error: t('Cole a chave do aparelho antes de sincronizar.') };
    }

    // [FORK] the library is not loaded yet (start-up push before the first scan): an empty push says
    // "this PC has 0 games" in the final packet and forgets every hash, so the next start re-sends everything
    // (seen every other start in hub-operations.log, 27-28/11/2026). Nothing is sent until there is a library.
    const all = buildLibraryPayload();
    if (!all.length) {
      appendOpLog('HUB', `Envio (${origin}) adiado: a biblioteca ainda não carregou.`);
      return { ok: false, skipped: true, error: t('A biblioteca ainda não carregou; o envio fica para depois.') };
    }

    busyPush = true;
    emitState();

    try {
      const prevHashes = full ? {} : readJsonSafe(hashesPath, {});
      const nextHashes = {};
      const pending = [];

      for (const g of all) {
        const fp = fingerprintGame(g);
        nextHashes[g.pid] = fp;
        if (!full && prevHashes[g.pid] === fp) continue;
        pending.push(g);
      }

      const skipped = all.length - pending.length;
      const distinctCats = new Set();
      const distinctTags = new Set();
      let withCategories = 0;
      let withTags = 0;

      for (const g of pending) {
        if (g.categorias && g.categorias.length) {
          withCategories++;
          for (const c of g.categorias) distinctCats.add(c.toLowerCase());
        }
        if (g.etiquetas && g.etiquetas.length) {
          withTags++;
          for (const t of g.etiquetas) distinctTags.add(t.toLowerCase());
        }
      }

      let sentGames = 0;
      let sentSessions = 0;

      for (let i = 0; i < pending.length; i += GAMES_PER_BATCH) {
        const batch = pending.slice(i, i + GAMES_PER_BATCH);
        await postJson('/api/device/push', { jogos: batch });
        sentGames += batch.length;
        for (const g of batch) sentSessions += g.sessoes.length;
      }

      const info = await getHardwareInfo();
      const closeBody = {
        jogos: [],
        final: true,
        total: {
          jogos: all.length,
          sessoes: sentSessions,
          comCategoria: withCategories,
          categoriasDistintas: distinctCats.size
        },
        info
      };
      const closeRes = await postJson('/api/device/push', closeBody);

      // Save hashes ONLY after receiving HTTP 200 on final packet
      writeJsonAtomic(hashesPath, nextHashes);
      try { onSessionsPushed(Date.now()); } catch (e) { log('[fork:hub] onSessionsPushed failed:', e.message); }

      let deviceName = config.deviceName || '';
      try {
        const parsed = JSON.parse(closeRes);
        if (parsed && parsed.aparelho) deviceName = String(parsed.aparelho);
      } catch { /* ignore */ }

      const summary = {
        full: !!full,
        origin,
        deviceName: deviceName || os.hostname(),
        sentGames,
        skipped,
        libraryTotal: all.length,
        sentSessions,
        withCategories,
        distinctCategories: distinctCats.size,
        withTags,
        distinctTags: distinctTags.size
      };

      config.deviceName = deviceName || config.deviceName;
      config.lastPushAt = new Date().toISOString();
      config.lastPushSummary = summary;
      config.lastPushError = '';
      persistConfig();
      if (deviceName) {
        try { onHubDeviceUpdated({ name: deviceName }); } catch (e) { log('[fork:hub] device name sync failed:', e.message); }
      }

      appendOpLog('HUB', [
        `Envio ${full ? 'cheio' : 'incremental'} (${origin}) como "${summary.deviceName}".`,
        `Jogos: ${sentGames} enviados, ${skipped} sem mudança, ${all.length} na biblioteca.`,
        `Sessões: ${sentSessions}.`,
        `Categorias: ${withCategories} jogos com categoria, ${distinctCats.size} distintas.`,
        `Etiquetas: ${withTags} jogos com etiqueta, ${distinctTags.size} distintas.`
      ]);

      busyPush = false;
      emitState();
      return { ok: true, ...summary };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      config.lastPushError = msg;
      persistConfig();
      appendOpLog('HUB', `FALHOU (${origin}): ${msg}`);
      busyPush = false;
      emitState();
      return { ok: false, error: msg };
    }
  }

  async function mirrorSavesNow({ origin = 'manual' } = {}) {
    if (busySaves) return { ok: false, busy: true, error: t('Já existe um espelhamento de saves em andamento.') };
    if (!config.hubUrl || !config.hubKey) {
      return { ok: false, error: t('Cole a chave do aparelho antes de espelhar os saves.') };
    }

    const ludusaviDir = resolvedSavesFolder();
    const hasLudusavi = Boolean(ludusaviDir && fs.existsSync(ludusaviDir));
    const hasMemCard = Boolean(config.mirrorMemoryCard && fs.existsSync(memoryCardVaultDir));

    if (!hasLudusavi && !hasMemCard) {
      return { ok: false, error: t('Nenhuma pasta de backup encontrada (SaveVault/Ludusavi ou Memory Card).') };
    }

    busySaves = true;
    emitState();

    const state = readJsonSafe(mirrorStatePath, {});
    const result = {
      ok: false,
      sent: 0,
      unchanged: 0,
      refused: 0,
      bytes: 0,
      partial: false,
      error: ''
    };

    try {
      const allFiles = await scanSaveMirrorFiles(ludusaviDir, memoryCardVaultDir, !!config.mirrorMemoryCard);
      const pending = [];

      for (const item of allFiles) {
        let st;
        try { st = await fsp.stat(item.fullPath); } catch { continue; }
        const dig = fileDigital(st);
        if (state[item.relPath] === dig) {
          result.unchanged++;
          continue;
        }
        pending.push({ ...item, st, dig });
      }

      const baseUrl = String(config.hubUrl).trim().replace(/\/+$/, '');
      const key = String(config.hubKey).trim();

      for (const p of pending) {
        if (result.bytes >= BYTES_PER_ROUND) {
          result.partial = true;
          break;
        }
        if (p.st.size > MAX_FILE_BYTES) {
          result.refused++;
          continue;
        }

        const rawBytes = await fsp.readFile(p.fullPath);
        const mtimeSec = Math.floor(p.st.mtimeMs / 1000);
        const res = await httpClient(buildDavUrl(baseUrl, p.relPath), {
          method: 'PUT',
          headers: {
            'x-device-key': key,
            'X-Cofre-Origem': 'playnite',
            'X-OC-Mtime': String(mtimeSec),
            'User-Agent': `MeuHub-SaveMirror/${currentVersion}`
          },
          bodyBuffer: rawBytes,
          timeoutMs: 300000
        });

        if (res.status < 200 || res.status >= 300) {
          writeJsonAtomic(mirrorStatePath, state);
          throw new Error(t('Falha ao enviar {arquivo}: {erro}', { arquivo: p.relPath, erro: parseServerError(res.text, res.status) }));
        }

        state[p.relPath] = p.dig;
        result.sent++;
        result.bytes += p.st.size;
      }

      writeJsonAtomic(mirrorStatePath, state);
      result.ok = true;
      config.lastSavesAt = new Date().toISOString();
      config.lastSavesSummary = {
        sent: result.sent,
        unchanged: result.unchanged,
        refused: result.refused,
        mb: Math.round((result.bytes / 1048576) * 10) / 10,
        partial: result.partial
      };
      config.lastSavesError = '';
      persistConfig();

      appendOpLog('SAVES', `Espelhados (${origin}): ${result.sent} arquivos (${result.unchanged} sem mudança, ${result.refused} recusados)${result.partial ? ', continua na próxima rodada' : ''}.`);
      busySaves = false;
      emitState();
      return result;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      config.lastSavesError = msg;
      persistConfig();
      appendOpLog('SAVES', `FALHOU (${origin}): ${msg}`);
      busySaves = false;
      emitState();
      return { ...result, ok: false, error: msg };
    }
  }

  function shortDeviceInfo(specs) {
    const s = specs || {};
    const out = {};
    for (const k of ['maquina', 'modelo', 'fabricante', 'tipoSugerido', 'versao']) {
      if (s[k]) out[k] = String(s[k]).trim().slice(0, 120);
    }
    if (!out.maquina) out.maquina = String(os.hostname() || '').slice(0, 120);
    if (!out.versao) out.versao = String(currentVersion || '1.0.0').slice(0, 32);
    return out;
  }

  function applyLinkedDevice({ chave, aparelhoId = '', nome = '', tipo = '', method = 'código' }) {
    const cleanKey = String(chave || '').trim();
    if (!cleanKey) throw new Error(t('O servidor não devolveu a chave do aparelho.'));
    const cleanName = String(nome || '').trim().slice(0, 80);
    const cleanId = String(aparelhoId || '').trim().slice(0, 128);
    const cleanKind = VALID_DEVICE_KINDS.includes(tipo) ? tipo : '';

    config.hubKey = cleanKey;
    config.hubEnabled = true;
    if (cleanName) config.deviceName = cleanName;
    config.lastPushError = '';
    config.lastPullError = '';
    persistConfig();

    try {
      onDeviceLinked({ siteDeviceId: cleanId, name: cleanName, kind: cleanKind });
    } catch (e) {
      log('[fork:hub] onDeviceLinked failed:', e.message);
    }

    let playniteDetected = false;
    try { playniteDetected = findPlayniteCrossActivityDirs().length > 0; } catch (e) { log('[fork:hub] playnite detect failed:', e.message); }

    appendOpLog('LOGIN', `Aparelho vinculado via ${method}${cleanName ? ` como "${cleanName}"` : ''}.`);
    emitState();
    return {
      aparelhoId: cleanId,
      nome: cleanName || config.deviceName || os.hostname(),
      tipo: cleanKind,
      playniteDetected,
      state: getState()
    };
  }

  // [FORK] DISPOSITIVOS-PLAN slice 4 (D6): short code device login
  async function requestLoginCode() {
    const specs = await getHardwareInfo();
    const info = shortDeviceInfo(specs);
    const raw = await postJsonUnauth('/api/device/code', info, { timeoutMs: 20000 });
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error(t('Resposta inválida do servidor ao gerar código.')); }
    const codigo = String(parsed && parsed.codigo || '').trim().slice(0, 32);
    const espera = String(parsed && parsed.espera || '').trim().slice(0, 256);
    if (!codigo || !espera) throw new Error(t('O servidor não retornou um código válido.'));
    const intervalo = Math.max(2, Math.min(30, Number(parsed.intervalo) || 3));
    const expiraEm = String(parsed.expiraEm || '').slice(0, 40);
    const baseSite = String(parsed.siteUrl || config.siteUrl || DEFAULT_SITE_URL).trim().replace(/\/+$/, '');
    const enterUrl = baseSite ? `${baseSite}/entrar-aparelho` : '';
    appendOpLog('LOGIN', 'Código do aparelho gerado para vínculo.');
    return { ok: true, codigo, espera, expiraEm, intervalo, enterUrl };
  }

  async function pollLoginCode({ codigo = '', espera = '' } = {}) {
    const cleanCode = String(codigo || '').trim().slice(0, 32);
    const cleanWait = String(espera || '').trim().slice(0, 256);
    if (!cleanCode || !cleanWait) return { ok: false, error: t('Código de espera inválido.') };
    const raw = await postJsonUnauth('/api/device/code/poll', { codigo: cleanCode, espera: cleanWait }, { timeoutMs: 20000 });
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error(t('Resposta inválida ao consultar confirmação.')); }
    const status = String(parsed && parsed.status || 'aguardando');
    if (status === 'pronto' && parsed.chave) {
      const linked = applyLinkedDevice({
        chave: parsed.chave,
        aparelhoId: parsed.aparelhoId,
        nome: parsed.nome,
        tipo: parsed.tipo,
        method: 'código'
      });
      return { ok: true, status: 'pronto', ...linked };
    }
    return { ok: true, status };
  }

  // [FORK] DISPOSITIVOS-PLAN slice 4 (D6): email/password fallback via Firebase REST Auth.
  // Password is NEVER logged, persisted or retained after the Firebase sign-in call.
  async function startEmailLogin({ email = '', password = '', firebaseApiKey: overrideKey = '' } = {}) {
    const cleanEmail = String(email || '').trim().slice(0, 200);
    const rawPassword = String(password || '');
    if (!cleanEmail || !rawPassword) {
      return { ok: false, error: t('Informe e-mail e senha.') };
    }
    const apiKey = String(overrideKey || config.firebaseApiKey || firebaseApiKey || '').trim();
    if (!apiKey) {
      return { ok: false, error: t('Login por e-mail ainda não está configurado neste app (use o Código do aparelho).') };
    }

    const authBody = Buffer.from(JSON.stringify({
      email: cleanEmail,
      password: rawPassword,
      returnSecureToken: true
    }), 'utf8');
    const authRes = await httpClient(`${FIREBASE_SIGN_IN_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      bodyBuffer: authBody,
      timeoutMs: 20000
    });

    let authJson = null;
    try { authJson = JSON.parse(authRes.text); } catch { /* handled below */ }
    if (authRes.status < 200 || authRes.status >= 300 || !authJson || !authJson.idToken) {
      const code = authJson && authJson.error && authJson.error.message ? String(authJson.error.message).split(':')[0].trim() : '';
      return { ok: false, error: mapFirebaseAuthError(code) };
    }

    const idToken = String(authJson.idToken);
    const specs = await getHardwareInfo();
    const info = shortDeviceInfo(specs);

    const raw = await postJsonUnauth('/api/device/login', { info }, {
      extraHeaders: { Authorization: `Bearer ${idToken}` },
      timeoutMs: 20000
    });
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error(t('Resposta inválida do servidor no login.')); }

    if (parsed && parsed.chave) {
      pendingEmailLogin = null;
      const linked = applyLinkedDevice({
        chave: parsed.chave,
        aparelhoId: parsed.aparelhoId,
        nome: parsed.nome,
        tipo: parsed.tipo,
        method: 'e-mail'
      });
      return { ok: true, linked: true, ...linked };
    }

    pendingEmailLogin = { idToken, info, expiresAt: Date.now() + 10 * 60 * 1000 };
    const aparelhos = Array.isArray(parsed && parsed.aparelhos) ? parsed.aparelhos.slice(0, 32) : [];
    // the Worker marks the likely device per item ({ id, parecido: true }); a top-level id is still accepted
    const marcado = aparelhos.find(a => a && a.parecido === true);
    const parecido = marcado ? String(marcado.id) : (parsed && typeof parsed.parecido === 'string' ? parsed.parecido : '');
    return { ok: true, needsChoice: true, aparelhos, parecido };
  }

  async function confirmEmailLogin({ aparelhoId = '', novo = null } = {}) {
    if (!pendingEmailLogin || Date.now() > pendingEmailLogin.expiresAt) {
      pendingEmailLogin = null;
      return { ok: false, error: t('Sessão de login expirada. Entre novamente.') };
    }
    const body = { info: pendingEmailLogin.info };
    if (novo && typeof novo === 'object') {
      const nome = String(novo.nome || '').trim().slice(0, 80);
      const tipo = VALID_DEVICE_KINDS.includes(novo.tipo) ? novo.tipo : 'desktop';
      if (!nome) return { ok: false, error: t('Informe um nome para o novo aparelho.') };
      body.novo = { nome, tipo };
    } else {
      const aid = String(aparelhoId || '').trim().slice(0, 128);
      if (!aid) return { ok: false, error: t('Escolha um aparelho ou crie um novo.') };
      body.aparelhoId = aid;
    }

    const { idToken } = pendingEmailLogin;
    try {
      const raw = await postJsonUnauth('/api/device/login', body, {
        extraHeaders: { Authorization: `Bearer ${idToken}` },
        timeoutMs: 20000
      });
      let parsed;
      try { parsed = JSON.parse(raw); } catch { throw new Error(t('Resposta inválida ao confirmar aparelho.')); }
      const linked = applyLinkedDevice({
        chave: parsed && parsed.chave,
        aparelhoId: parsed && parsed.aparelhoId,
        nome: parsed && parsed.nome,
        tipo: parsed && parsed.tipo,
        method: 'e-mail'
      });
      pendingEmailLogin = null;
      return { ok: true, linked: true, ...linked };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  function cancelPendingLogin() {
    pendingEmailLogin = null;
    return { ok: true };
  }

  // [FORK] DISPOSITIVOS-PLAN slice 6 (D3, D9, D12): pull sessions from other devices of the same account.
  function buildLocalLibraryIndex() {
    const byKey = new Map();
    const shelves = getShelves() || [];
    for (const sh of shelves) {
      if (!sh || sh.id === 'home' || sh.id === 'all') continue;
      for (const g of sh.games || []) {
        if (!g || !g.id) continue;
        const title = String(g.title || g.name || '').trim();
        if (!title) continue;
        const k = titleKey(title);
        if (k && !byKey.has(k)) {
          byKey.set(k, { id: String(g.id), systemId: String(sh.id || 'pc'), title });
        }
      }
    }
    return byKey;
  }

  async function pullNow({ origin = 'manual' } = {}) {
    if (busyPull) return { ok: false, busy: true, error: t('Já existe uma sincronização de entrada em andamento.') };
    if (!config.hubUrl || !config.hubKey) {
      return { ok: false, error: t('Conecte este aparelho à sua conta antes de baixar sessões.') };
    }

    busyPull = true;
    emitState();

    try {
      let cursor = String(config.pullCursor || '');
      let pages = 0;
      let temMais = true;
      const allRemote = [];
      const deviceMap = new Map();

      while (temMais && pages < MAX_PULL_PAGES) {
        pages++;
        const raw = await postJson('/api/device/pull', { desde: cursor, limite: 500 });
        let parsed;
        try { parsed = JSON.parse(raw); } catch { throw new Error(t('Resposta inválida do Hub ao baixar sessões.')); }
        const sessoes = Array.isArray(parsed && parsed.sessoes) ? parsed.sessoes : [];
        const aparelhos = Array.isArray(parsed && parsed.aparelhos) ? parsed.aparelhos : [];
        for (const a of aparelhos) {
          if (a && a.id) deviceMap.set(String(a.id), a);
        }
        for (const s of sessoes) {
          if (!s || typeof s !== 'object') continue;
          allRemote.push(s);
          if (s.aparelhoId && !deviceMap.has(String(s.aparelhoId))) {
            deviceMap.set(String(s.aparelhoId), {
              id: String(s.aparelhoId),
              nome: String(s.aparelhoNome || '').trim(),
              tipo: String(s.aparelhoTipo || '').trim()
            });
          }
        }
        const nextCursor = typeof (parsed && parsed.cursor) === 'string' ? parsed.cursor : cursor;
        temMais = Boolean(parsed && parsed.temMais && nextCursor && nextCursor !== cursor);
        if (nextCursor) cursor = nextCursor;
      }

      const me = safeDevice() || {};
      const myIds = new Set([me.deviceId, me.siteDeviceId].filter(Boolean));
      const libIndex = buildLocalLibraryIndex();
      const mapped = [];

      for (const s of allRemote) {
        const devId = String(s.aparelhoId || '').trim();
        if (!devId || myIds.has(devId)) continue;
        const startedAt = Date.parse(s.inicio);
        const durationSec = Math.round(Number(s.segundos) || 0);
        if (!Number.isFinite(startedAt) || startedAt <= 0 || durationSec <= 0) continue;

        const rawTitle = String(s.jogo || s.chaveJogo || '').trim();
        const k = titleKey(rawTitle) || titleKey(s.chaveJogo || '');
        const match = k ? libIndex.get(k) : null;
        const id = match ? match.id : `cloud:${k || 'desconhecido'}`;
        const systemId = match ? match.systemId : 'cloud';
        const title = match ? match.title : (rawTitle || 'Jogo na nuvem');

        mapped.push({
          id,
          systemId,
          title,
          startedAt,
          endedAt: startedAt + durationSec * 1000,
          durationSec,
          deviceId: devId,
          origin: 'cloud',
          source: 'hub-cloud',
          remoteId: s.id ? String(s.id).slice(0, 128) : ''
        });
      }

      let newDevices = [];
      try {
        const knownRes = onKnownDevices([...deviceMap.values()]);
        if (knownRes && Array.isArray(knownRes.added)) newDevices = knownRes.added;
      } catch (e) {
        log('[fork:hub] onKnownDevices failed:', e.message);
      }

      let mergeRes = { added: 0, skipped: 0 };
      try {
        mergeRes = onCloudSessions(mapped) || mergeRes;
      } catch (e) {
        log('[fork:hub] onCloudSessions failed:', e.message);
      }

      if (newDevices.length > 0) {
        try { onNewDevices(newDevices); } catch (e) { log('[fork:hub] onNewDevices failed:', e.message); }
      }

      const summary = {
        origin,
        received: allRemote.length,
        added: Number(mergeRes.added) || 0,
        skipped: Number(mergeRes.skipped) || 0,
        devices: deviceMap.size,
        newDevices: newDevices.length,
        pages
      };

      config.pullCursor = cursor;
      config.lastPullAt = new Date().toISOString();
      config.lastPullSummary = summary;
      config.lastPullError = '';
      persistConfig();

      appendOpLog('PULL', `Recebidas (${origin}): ${summary.added} novas sessões, ${summary.skipped} já existentes (${summary.devices} aparelhos).`);
      busyPull = false;
      emitState();
      return { ok: true, ...summary };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      config.lastPullError = msg;
      persistConfig();
      appendOpLog('PULL', `FALHOU (${origin}): ${msg}`);
      busyPull = false;
      emitState();
      return { ok: false, error: msg };
    }
  }

  async function syncNow({ full = false, origin = 'manual' } = {}) {
    const push = await pushNow({ full, origin });
    const pull = await pullNow({ origin });
    return { ok: Boolean((push && push.ok) || (pull && pull.ok)), push, pull };
  }

  function scheduleStartup() {
    if (config.hubEnabled && config.hubOnStartup && config.hubKey) {
      const t1 = setTimeout(() => {
        if (isGameRunning()) return;
        pushNow({ full: false, origin: 'abertura' })
          .catch(e => log('[fork:hub] startup push failed:', e.message))
          .finally(() => {
            if (!isGameRunning()) pullNow({ origin: 'abertura' }).catch(e => log('[fork:hub] startup pull failed:', e.message));
          });
      }, 9000);
      if (t1.unref) t1.unref();
      pendingTimers.push(t1);
    }
    if (config.savesEnabled && config.savesOnStartup && config.hubKey) {
      const t2 = setTimeout(() => {
        if (!isGameRunning()) mirrorSavesNow({ origin: 'abertura' }).catch(() => {});
      }, 14000);
      if (t2.unref) t2.unref();
      pendingTimers.push(t2);
    }
  }

  function onGameStopped() {
    const delayMs = Math.max(1000, (Number(config.gameStoppedDelaySeconds) || 15) * 1000);

    if (config.hubEnabled && config.hubOnGameStopped && config.hubKey) {
      const gen = ++pushGeneration;
      const t = setTimeout(() => {
        if (gen !== pushGeneration || isGameRunning()) return;
        pushNow({ full: false, origin: 'pós-jogo' })
          .catch(e => log('[fork:hub] post-game push failed:', e.message))
          .finally(() => {
            if (gen === pushGeneration && !isGameRunning()) {
              pullNow({ origin: 'pós-jogo' }).catch(e => log('[fork:hub] post-game pull failed:', e.message));
            }
          });
      }, delayMs);
      if (t.unref) t.unref();
      pendingTimers.push(t);
    }

    if (config.savesEnabled && config.savesOnGameStopped && config.hubKey) {
      const genS = ++savesGeneration;
      // Wait an extra 2s after local Memory Card auto-backup completes
      const tS = setTimeout(() => {
        if (genS !== savesGeneration || isGameRunning()) return;
        mirrorSavesNow({ origin: 'pós-jogo' }).catch(() => {});
      }, delayMs + 2000);
      if (tS.unref) tS.unref();
      pendingTimers.push(tS);
    }
  }

  function stop() {
    for (const t of pendingTimers) clearTimeout(t);
    pendingTimers = [];
    pendingEmailLogin = null;
  }

  return {
    getState,
    hasKey: () => Boolean(config.hubKey && String(config.hubKey).trim()),
    getDeviceName: () => String(config.deviceName || ''),
    saveConfig,
    testConnection,
    pushNow,
    pullNow,
    syncNow,
    requestLoginCode,
    pollLoginCode,
    startEmailLogin,
    confirmEmailLogin,
    cancelPendingLogin,
    mirrorSavesNow,
    modsRequest,
    readSaveMirror: async () => { try { return JSON.parse(await fsp.readFile(mirrorStatePath, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') log('[fork:hub-sync] save mirror state:', e.message); return {}; } },
    // [FORK] Anotações: troca a lista inteira por jogo com /api/device/notas (o aparelho mescla, o Worker só lê e grava)
    // identifica a conta nas anotações sem gravar a chave em outro arquivo
    contaId: () => config.hubKey ? require('crypto').createHash('sha256').update(String(config.hubKey).trim()).digest('hex').slice(0, 16) : '',
    notasExchange: async (gravar = []) => JSON.parse(await postJson('/api/device/notas', { gravar: Array.isArray(gravar) ? gravar : [] })),
    // [FORK] Jogos Web globais da conta na nuvem (POST /api/device/web-games)
    webGamesExchange: async (games = []) => JSON.parse(await postJson('/api/device/web-games', { games: Array.isArray(games) ? games : [] })),
    // [FORK] A conta Steam da conta (users/{uid}.steamId) e, com amigos: true, os amigos pela chave do servidor
    // [FORK] A conta do RetroAchievements de cada perfil (docs/RETROACHIEVEMENTS-PLAN.md): {} lê, { gravar } manda uma
    raExchange: async (o = {}) => JSON.parse(await postJson('/api/device/retro', o)),
    steamExchange: async (amigos = false) => JSON.parse(await postJson('/api/device/steam', { amigos: !!amigos })),
    readRecentLogs,
    importFromPlaynite: opts => importFromPlayniteInternal({ ...(opts || {}), silent: false }),
    scheduleStartup,
    onGameStopped,
    stop
  };
}

module.exports = {
  createHubSyncManager,
  testHubFromEnv,
  scanSaveMirrorFiles,
  measureSavesPreview,
  probeHardwareSpecs,
  normalizeName,
  fingerprintGame,
  buildDavUrl,
  MIN_SESSION_SECONDS,
  GAMES_PER_BATCH
};
