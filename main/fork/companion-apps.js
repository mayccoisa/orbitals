'use strict';
const { t } = require('./i18n');
// [FORK] Detecção, configuração automática e instalador 1-clique para apps companheiros (Pear Desktop / YouTube Music e Discord Desktop).

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Readable } = require('stream');

const PEAR_LATEST_API = 'https://api.github.com/repos/pear-devs/pear-desktop/releases/latest';
const DISCORD_WIN_INSTALLER_URL = 'https://discord.com/api/downloads/distributions/app/installers/latest?channel=stable&platform=win&arch=x64';

function isAllowedDownloadUrl(rawUrl, kind) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (kind === 'pear') {
      if (host === 'github.com') return u.pathname.toLowerCase().startsWith('/pear-devs/pear-desktop/');
      return host === 'objects.githubusercontent.com' || host === 'release-assets.githubusercontent.com';
    }
    if (kind === 'discord') {
      return host === 'discord.com' || host === 'dl.discordapp.net' || host === 'stable.dl2.discordapp.net';
    }
    return false;
  } catch {
    return false;
  }
}

function pickPearWindowsAsset(releaseJson) {
  const assets = Array.isArray(releaseJson && releaseJson.assets) ? releaseJson.assets : [];
  const exeAssets = assets.filter(a => {
    const name = String((a && a.name) || '');
    const low = name.toLowerCase();
    if (!low.endsWith('.exe')) return false;
    if (low.includes('arm64')) return false;
    return isAllowedDownloadUrl(a && a.browser_download_url, 'pear');
  });
  if (!exeAssets.length) return null;

  const preferred = exeAssets.find(a => /setup/i.test(a.name) && !/web-setup/i.test(a.name))
    || exeAssets.find(a => /setup/i.test(a.name))
    || exeAssets.find(a => /^(?:youtube-music|pear)/i.test(a.name))
    || exeAssets[0];

  return {
    name: String(preferred.name || 'pear-desktop-setup.exe'),
    url: String(preferred.browser_download_url || ''),
    size: Number(preferred.size) || 0,
    version: String((releaseJson && releaseJson.tag_name) || '')
  };
}

function existsSafe(fsMod, targetPath) {
  try {
    return !!(targetPath && fsMod.existsSync(targetPath));
  } catch {
    return false;
  }
}

function resolvePearConfigPath({ env = process.env, fsMod = fs } = {}) {
  const appData = String(env.APPDATA || '');
  if (!appData) return '';
  const ytConfig = path.join(appData, 'YouTube Music', 'config.json');
  const pearDir = path.join(appData, 'Pear Desktop');
  const pearConfig = path.join(pearDir, 'config.json');
  if (!existsSafe(fsMod, ytConfig) && existsSafe(fsMod, pearDir)) {
    return pearConfig;
  }
  return ytConfig;
}

function detectPearDesktop({ env = process.env, fsMod = fs, log = () => {} } = {}) {
  const localAppData = String(env.LOCALAPPDATA || '');
  const programFiles = String(env.PROGRAMFILES || '');
  const programFilesX86 = String(env['PROGRAMFILES(X86)'] || '');

  const pearCandidates = [];
  if (localAppData) {
    pearCandidates.push(
      path.join(localAppData, 'Programs', 'youtube-music', 'YouTube Music.exe'),
      path.join(localAppData, 'Programs', 'pear-desktop', 'Pear Desktop.exe'),
      path.join(localAppData, 'Programs', 'YouTube Music', 'YouTube Music.exe')
    );
  }
  if (programFiles) {
    pearCandidates.push(
      path.join(programFiles, 'YouTube Music', 'YouTube Music.exe'),
      path.join(programFiles, 'Pear Desktop', 'Pear Desktop.exe')
    );
  }
  if (programFilesX86) {
    pearCandidates.push(
      path.join(programFilesX86, 'YouTube Music', 'YouTube Music.exe')
    );
  }

  let exePath = pearCandidates.find(p => existsSafe(fsMod, p)) || '';
  let kind = exePath ? 'pear' : 'none';

  if (!exePath && localAppData) {
    const ytmdPath = path.join(localAppData, 'youtube-music-desktop-app', 'YouTube Music Desktop App.exe');
    if (existsSafe(fsMod, ytmdPath)) {
      exePath = ytmdPath;
      kind = 'ytmd';
    }
  }

  const configPath = resolvePearConfigPath({ env, fsMod });
  let apiPluginEnabled = false;
  if (configPath && existsSafe(fsMod, configPath)) {
    try {
      const parsed = JSON.parse(fsMod.readFileSync(configPath, 'utf8'));
      apiPluginEnabled = !!(parsed && parsed.plugins && parsed.plugins['api-server'] && parsed.plugins['api-server'].enabled === true);
    } catch (e) {
      log('[fork:companion] failed to read Pear config:', e.message);
    }
  }

  return {
    installed: !!exePath,
    exePath,
    kind,
    configPath,
    apiPluginEnabled
  };
}

async function configurePearApiServer({ env = process.env, fsMod = fs, fspMod = fsp, log = () => {} } = {}) {
  const configPath = resolvePearConfigPath({ env, fsMod });
  if (!configPath) throw new Error('Pasta APPDATA indisponível para configurar o YouTube Music.');

  let cfg = {};
  try {
    const raw = await fspMod.readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') cfg = parsed;
  } catch (e) {
    if (e && e.code !== 'ENOENT') log('[fork:companion] read Pear config warning:', e.message);
  }

  cfg.plugins = (cfg.plugins && typeof cfg.plugins === 'object') ? cfg.plugins : {};
  const curApi = (cfg.plugins['api-server'] && typeof cfg.plugins['api-server'] === 'object') ? cfg.plugins['api-server'] : {};
  cfg.plugins['api-server'] = {
    ...curApi,
    enabled: true,
    hostname: curApi.hostname || '127.0.0.1',
    port: Number(curApi.port) || 26538,
    authStrategy: curApi.authStrategy || 'NONE'
  };
  // Pear volta tocando a última música ao abrir. O plugin dele mesmo faz a primeira carregar pausada, sem o som sair
  // antes da pausa; quem já mexeu nessa opção fica com a escolha que fez. Só quando há música para retomar: sem ela, a
  // primeira seria a que a pessoa acabou de escolher.
  const resumes = /\/watch\b/.test(String(cfg.url || '')) && !(cfg.options && cfg.options.resumeOnStart === false);
  if (resumes && !cfg.plugins['disable-autoplay']) cfg.plugins['disable-autoplay'] = { enabled: true, applyOnce: true };

  await fspMod.mkdir(path.dirname(configPath), { recursive: true });
  const tmpPath = `${configPath}.tmp`;
  await fspMod.writeFile(tmpPath, JSON.stringify(cfg, null, 2), 'utf8');
  await fspMod.rename(tmpPath, configPath);

  return { ok: true, configPath };
}

function detectDiscordDesktop({ env = process.env, fsMod = fs } = {}) {
  const localAppData = String(env.LOCALAPPDATA || '');
  if (!localAppData) return { installed: false, updateExe: '', processName: '' };

  const variants = [
    { dir: 'Discord', processName: 'Discord.exe' },
    { dir: 'DiscordPTB', processName: 'DiscordPTB.exe' },
    { dir: 'DiscordCanary', processName: 'DiscordCanary.exe' }
  ];
  for (const v of variants) {
    const updateExe = path.join(localAppData, v.dir, 'Update.exe');
    if (existsSafe(fsMod, updateExe)) {
      return { installed: true, updateExe, processName: v.processName };
    }
  }
  return { installed: false, updateExe: '', processName: '' };
}

async function launchPearDesktop({ env = process.env, fsMod = fs, fspMod = fsp, spawnFn = spawn, log = () => {}, background = false } = {}) {
  const info = detectPearDesktop({ env, fsMod, log });
  if (!info.installed) {
    throw new Error('YouTube Music Desktop (Pear) não está instalado.');
  }
  if (info.kind === 'pear') {
    await configurePearApiServer({ env, fsMod, fspMod, log });
  }
  const args = (background && info.kind === 'pear') ? ['--start-in-tray'] : [];
  const child = spawnFn(info.exePath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: !!background
  });
  if (child && typeof child.unref === 'function') child.unref();
  return { ok: true, exePath: info.exePath, kind: info.kind, background: !!background };
}

function launchDiscordDesktop({ env = process.env, fsMod = fs, spawnFn = spawn, log = () => {} } = {}) {
  const info = detectDiscordDesktop({ env, fsMod });
  if (!info.installed) {
    throw new Error('Discord não está instalado neste PC.');
  }
  const child = spawnFn(info.updateExe, ['--processStart', info.processName], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  });
  if (child && typeof child.unref === 'function') child.unref();
  return { ok: true, updateExe: info.updateExe, processName: info.processName };
}

async function downloadFileWithProgress({ url, destPath, kind, fetchFn, fspMod = fsp, fsMod = fs, onProgress = () => {}, log = () => {} }) {
  if (!isAllowedDownloadUrl(url, kind)) {
    throw new Error('URL de download não permitida.');
  }
  if (!fetchFn) throw new Error('Cliente HTTP indisponível.');

  const res = await fetchFn(url, {
    headers: { 'User-Agent': 'Orbitals-Game' },
    redirect: 'follow',
    signal: AbortSignal.timeout(120000)
  });
  if (res.url && !isAllowedDownloadUrl(res.url, kind)) {
    throw new Error('Redirecionamento para domínio não permitido.');
  }
  if (!res.ok) {
    throw new Error(`Falha ao baixar instalador (HTTP ${res.status}).`);
  }

  const totalBytes = Number(res.headers && typeof res.headers.get === 'function' ? res.headers.get('content-length') : 0) || 0;
  await fspMod.mkdir(path.dirname(destPath), { recursive: true });
  const partPath = `${destPath}.part`;

  let receivedBytes = 0;
  let lastEmitAt = 0;
  const emitProgress = force => {
    const now = Date.now();
    if (!force && now - lastEmitAt < 150) return;
    lastEmitAt = now;
    const pct = totalBytes > 0 ? Math.max(0, Math.min(99, Math.round((receivedBytes / totalBytes) * 100))) : 0;
    try { onProgress({ stage: 'downloading', pct, receivedBytes, totalBytes }); } catch (e) { log('[fork:companion] progress callback error:', e.message); }
  };

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const out = fsMod.createWriteStream(partPath);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        receivedBytes += buf.length;
        if (!out.write(buf)) {
          await new Promise(resolve => out.once('drain', resolve));
        }
        emitProgress(false);
      }
      await new Promise((resolve, reject) => {
        out.once('error', reject);
        out.end(resolve);
      });
    } catch (e) {
      try { out.destroy(); } catch (err) { log('[fork:companion] stream destroy error:', err.message); }
      throw e;
    }
  } else if (res.body && typeof res.body[Symbol.asyncIterator] === 'function') {
    const out = fsMod.createWriteStream(partPath);
    const src = Readable.from(res.body);
    await new Promise((resolve, reject) => {
      src.on('data', chunk => {
        receivedBytes += chunk.length;
        emitProgress(false);
      });
      src.on('error', reject);
      out.on('error', reject);
      out.on('finish', resolve);
      src.pipe(out);
    });
  } else if (typeof res.arrayBuffer === 'function') {
    const buf = Buffer.from(await res.arrayBuffer());
    receivedBytes = buf.length;
    await fspMod.writeFile(partPath, buf);
  } else {
    throw new Error('Corpo de download inválido.');
  }

  emitProgress(true);
  await fspMod.rename(partPath, destPath);
  return { destPath, receivedBytes };
}

function runSilentInstaller(spawnFn, installerPath, args, timeoutMs = 60000) {
  return new Promise(resolve => {
    let settled = false;
    let timer = null;
    try {
      const child = spawnFn(installerPath, args, { detached: false, stdio: 'ignore', windowsHide: true });
      const finish = code => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(code === 0);
      };
      if (child && typeof child.once === 'function') {
        child.once('exit', code => finish(code));
        child.once('error', () => finish(-1));
      } else {
        finish(-1);
      }
      timer = setTimeout(() => finish(-1), timeoutMs);
      if (timer.unref) timer.unref();
    } catch {
      resolve(false);
    }
  });
}

function createCompanionInstaller(opts = {}) {
  const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (typeof fetch === 'function' ? fetch : null);
  const spawnFn = typeof opts.spawn === 'function' ? opts.spawn : spawn;
  const fsMod = opts.fs || fs;
  const fspMod = opts.fsp || fsp;
  const env = opts.env || process.env;
  const tmpDir = opts.tmpDir || path.join(os.tmpdir(), 'orbitals-companions');
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
  const log = typeof opts.log === 'function' ? opts.log : () => {};

  const state = {
    pear: { installing: false, stage: 'idle', pct: 0, message: '', error: '' },
    discord: { installing: false, stage: 'idle', pct: 0, message: '', error: '' }
  };

  function emit(appKey, patch) {
    state[appKey] = { ...state[appKey], ...patch };
    const payload = { app: appKey, ...state[appKey] };
    try { onProgress(payload); } catch (e) { log('[fork:companion] emit failed:', e.message); }
    return payload;
  }

  function getPearStatus() {
    return {
      ...detectPearDesktop({ env, fsMod, log }),
      ...state.pear
    };
  }

  function getDiscordStatus() {
    return {
      ...detectDiscordDesktop({ env, fsMod }),
      ...state.discord
    };
  }

  async function installPear() {
    if (state.pear.installing) return { ok: true, alreadyRunning: true, status: getPearStatus() };
    emit('pear', { installing: true, stage: 'checking', pct: 0, message: t('Buscando versão mais recente do YouTube Music Desktop…'), error: '' });
    try {
      if (!fetchFn) throw new Error('Cliente HTTP indisponível.');
      const relRes = await fetchFn(PEAR_LATEST_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Orbitals-Game'
        },
        signal: AbortSignal.timeout(20000)
      });
      if (!relRes.ok) throw new Error(`Falha ao consultar GitHub Releases (HTTP ${relRes.status}).`);
      const relJson = await relRes.json();
      const asset = pickPearWindowsAsset(relJson);
      if (!asset) throw new Error('Instalador Windows do Pear Desktop não encontrado no release.');

      const installerPath = path.join(tmpDir, 'orbitals-pear-setup.exe');
      emit('pear', { stage: 'downloading', pct: 2, message: `Baixando ${asset.name}…` });
      await downloadFileWithProgress({
        url: asset.url,
        destPath: installerPath,
        kind: 'pear',
        fetchFn,
        fspMod,
        fsMod,
        log,
        onProgress: p => emit('pear', { stage: 'downloading', pct: p.pct, message: `Baixando YouTube Music Desktop (${p.pct}%)…` })
      });

      await configurePearApiServer({ env, fsMod, fspMod, log });
      emit('pear', { stage: 'installing', pct: 100, message: 'Instalando YouTube Music Desktop…' });

      const silentOk = await runSilentInstaller(spawnFn, installerPath, ['/S']);
      const detected = detectPearDesktop({ env, fsMod, log });

      if (!silentOk || !detected.installed) {
        const manualChild = spawnFn(installerPath, [], { detached: true, stdio: 'ignore', windowsHide: false });
        if (manualChild && typeof manualChild.unref === 'function') manualChild.unref();
        emit('pear', { installing: false, stage: 'done', pct: 100, message: t('Instalador aberto na tela para concluir a instalação.') });
        return { ok: true, manualInstall: true, status: getPearStatus() };
      }

      await launchPearDesktop({ env, fsMod, fspMod, spawnFn, log });
      emit('pear', { installing: false, stage: 'done', pct: 100, message: 'YouTube Music instalado e aberto!' });
      return { ok: true, installed: true, status: getPearStatus() };
    } catch (e) {
      log('[fork:companion] installPear failed:', e.message);
      emit('pear', { installing: false, stage: 'error', error: e.message || String(e), message: e.message || 'Erro ao instalar YouTube Music.' });
      throw e;
    }
  }

  async function installDiscord() {
    if (state.discord.installing) return { ok: true, alreadyRunning: true, status: getDiscordStatus() };
    emit('discord', { installing: true, stage: 'downloading', pct: 0, message: 'Baixando instalador oficial do Discord…', error: '' });
    try {
      const installerPath = path.join(tmpDir, 'orbitals-discord-setup.exe');
      await downloadFileWithProgress({
        url: DISCORD_WIN_INSTALLER_URL,
        destPath: installerPath,
        kind: 'discord',
        fetchFn,
        fspMod,
        fsMod,
        log,
        onProgress: p => emit('discord', { stage: 'downloading', pct: p.pct, message: `Baixando instalador oficial do Discord (${p.pct}%)…` })
      });

      emit('discord', { stage: 'installing', pct: 100, message: 'Iniciando instalador do Discord…' });
      const child = spawnFn(installerPath, [], { detached: true, stdio: 'ignore', windowsHide: false });
      if (child && typeof child.unref === 'function') child.unref();

      emit('discord', { installing: false, stage: 'done', pct: 100, message: 'Instalador do Discord iniciado!' });
      return { ok: true, status: getDiscordStatus() };
    } catch (e) {
      log('[fork:companion] installDiscord failed:', e.message);
      emit('discord', { installing: false, stage: 'error', error: e.message || String(e), message: e.message || 'Erro ao baixar Discord.' });
      throw e;
    }
  }

  async function ensurePearRunning({ probeFn, onBeforeLaunch } = {}) {
    const info = detectPearDesktop({ env, fsMod, log });
    if (!info.installed || info.kind !== 'pear') {
      return { ok: false, reason: 'not-installed' };
    }
    if (typeof probeFn === 'function') {
      try {
        const ov = await probeFn();
        if (ov && (ov.connected || ov.needsAuth)) {
          return { ok: true, alreadyRunning: true };
        }
      } catch (e) {
        log('[fork:companion] ensurePearRunning probe warning:', e.message);
      }
    }
    if (typeof onBeforeLaunch === 'function') {
      try { onBeforeLaunch(); } catch (e) { log('[fork:companion] onBeforeLaunch warning:', e.message); }
    }
    await launchPearDesktop({ env, fsMod, fspMod, spawnFn, log, background: true });
    return { ok: true, launched: true };
  }

  return {
    getPearStatus,
    installPear,
    launchPear: opts2 => launchPearDesktop({ env, fsMod, fspMod, spawnFn, log, ...(opts2 || {}) }),
    ensurePearRunning,
    getDiscordStatus,
    installDiscord,
    launchDiscord: () => launchDiscordDesktop({ env, fsMod, spawnFn, log })
  };
}

// Pear resumes the last song when it starts (its own "resumeOnStart" option). When the Orbitals opened it in the
// background at boot, the music must stay paused: watch the local API for a while and pause it the first time it
// reports playing. Only called for a launch made by the Orbitals itself, never when the user had Pear open already.
// The safety net for whoever turned Pear's own start-paused plugin off: maxMs counts from the first answer, so a slow
// start is still covered, and connectMs bounds the wait for that answer. A loaded song that sits paused for settledMs, or
// the person using the music controls (userActed), ends the watch: what plays after that is theirs.
async function pauseAfterBackgroundLaunch({ probeFn, pauseFn, log = () => {}, intervalMs = 300, maxMs = 15000, connectMs = 90000, settledMs = 2000, userActed = () => false,
  now = Date.now, sleep = ms => new Promise(r => { const t = setTimeout(r, ms); if (t.unref) t.unref(); }) } = {}) {
  const start = now();
  let polls = 0, connectedAt = null, quietAt = null;
  while (connectedAt === null ? now() - start < connectMs : now() - connectedAt < maxMs) {
    polls++;
    try {
      const ov = await probeFn();
      if (ov && ov.connected && connectedAt === null) connectedAt = now();
      if (userActed(start)) return { paused: false, polls };
      if (!(ov && ov.connected && ov.playback && ov.playback.title && !ov.playback.playing)) quietAt = null;
      else if (quietAt === null) quietAt = now();
      else if (now() - quietAt >= settledMs) return { paused: false, polls };
      if (ov && ov.connected && ov.playback && ov.playback.playing) {
        await pauseFn();
        log('[fork:companion] YouTube Music resumed on start: paused after', now() - start, 'ms');
        return { paused: true, polls };
      }
    } catch (e) { log('[fork:companion] pause-after-launch probe:', e.message); }
    await sleep(intervalMs);
  }
  return { paused: false, polls };
}

module.exports = {
  PEAR_LATEST_API,
  pauseAfterBackgroundLaunch,
  DISCORD_WIN_INSTALLER_URL,
  isAllowedDownloadUrl,
  pickPearWindowsAsset,
  detectPearDesktop,
  configurePearApiServer,
  detectDiscordDesktop,
  launchPearDesktop,
  launchDiscordDesktop,
  downloadFileWithProgress,
  createCompanionInstaller
};
