'use strict';
// [FORK] Gravador de vídeo nativo baseado em FFmpeg (github.com/FFmpeg/FFmpeg · BtbN/FFmpeg-Builds).
// Usa NVIDIA NVENC (h264_nvenc) para gravação leve em 60fps com fallback automático para libx264.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn, execFile, execFileSync } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const FFMPEG_DOWNLOAD_URL = 'https://github.com/BtbN/FFmpeg-Builds/releases/latest';
const FFMPEG_AUTO_URLS = [
  'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip',
  'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip'
];

function isAllowedFfmpegUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return h === 'gyan.dev' ||
      h === 'www.gyan.dev' ||
      h === 'github.com' ||
      h === 'objects.githubusercontent.com' ||
      h === 'release-assets.githubusercontent.com';
  } catch {
    return false;
  }
}

function findFfmpegExecutable(dataDir = '', appRoot = '') {
  const candidates = [];
  if (typeof process !== 'undefined' && process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'tools', 'ffmpeg.exe'));
  }
  if (appRoot) {
    candidates.push(path.join(appRoot, 'tools', 'ffmpeg.exe'));
    candidates.push(path.join(appRoot, 'tools', 'ffmpeg', 'bin', 'ffmpeg.exe'));
  }
  if (dataDir) {
    candidates.push(path.join(dataDir, 'tools', 'ffmpeg.exe'));
    candidates.push(path.join(dataDir, 'tools', 'ffmpeg', 'bin', 'ffmpeg.exe'));
  }
  candidates.push(
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
    path.join(os.homedir(), 'scoop', 'shims', 'ffmpeg.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
    path.join(process.env.PROGRAMDATA || '', 'chocolatey', 'bin', 'ffmpeg.exe'),
    path.join(os.homedir(), 'Documents', 'ShareX', 'Tools', 'ffmpeg.exe')
  );
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  const pathDirs = String(process.env.PATH || '').split(path.delimiter);
  const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  for (const rawDir of pathDirs) {
    const d = rawDir.trim().replace(/^"+|"+$/g, '');
    if (!d) continue;
    const full = path.join(d, exeName);
    try { if (fs.existsSync(full)) return full; } catch { /* pasta inacessível no PATH */ }
  }
  return '';
}

function buildFfmpegArgs({ outputPath, fps = 60, encoder = 'h264_nvenc' }) {
  const safeFps = Math.max(24, Math.min(60, Number(fps) || 60));
  const commonIn = [
    '-y',
    '-f', 'gdigrab',
    '-framerate', String(safeFps),
    '-draw_mouse', '0',
    '-i', 'desktop'
  ];
  const encArgs = encoder === 'h264_nvenc'
    ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', '21', '-b:v', '0', '-pix_fmt', 'yuv420p']
    : ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-pix_fmt', 'yuv420p'];
  return [...commonIn, ...encArgs, '-movflags', '+faststart', outputPath];
}

function buildReplayBufferArgs({ dir, fps = 30, encoder = 'h264_nvenc', segmentSec = 5, wrap = 8 }) {
  const safeFps = Math.max(20, Math.min(60, Number(fps) || 30));
  const safeSeg = Math.max(2, Math.min(15, Number(segmentSec) || 5));
  const safeWrap = Math.max(4, Math.min(20, Number(wrap) || 8));
  const commonIn = [
    '-y',
    '-f', 'gdigrab',
    '-framerate', String(safeFps),
    '-draw_mouse', '0',
    '-i', 'desktop'
  ];
  const encArgs = encoder === 'h264_nvenc'
    ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', '23', '-b:v', '0', '-g', String(safeFps), '-pix_fmt', 'yuv420p']
    : ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24', '-g', String(safeFps), '-pix_fmt', 'yuv420p'];
  return [
    ...commonIn,
    ...encArgs,
    '-f', 'segment',
    '-segment_format', 'mpegts',
    '-segment_time', String(safeSeg),
    '-segment_wrap', String(safeWrap),
    '-reset_timestamps', '1',
    path.join(dir, 'seg_%03d.ts')
  ];
}

function selectReplaySegments(entries, maxAgeMs = 36000, nowMs = Date.now(), minCount = 1) {
  const valid = (Array.isArray(entries) ? entries : [])
    .filter(e => e && typeof e.path === 'string' && /\.ts$/i.test(e.path) && Number(e.size) > 1024)
    .sort((a, b) => (Number(a.mtimeMs) || 0) - (Number(b.mtimeMs) || 0));
  if (!valid.length) return [];
  const recent = valid.filter(e => (nowMs - (Number(e.mtimeMs) || 0)) <= maxAgeMs);
  const picked = recent.length >= minCount ? recent : valid.slice(-Math.max(1, Math.min(minCount, valid.length)));
  return picked.map(e => e.path);
}

function sanitizeVideoName(name) {
  return String(name || 'Captura')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Captura';
}

function createVideoRecorder({ dataDir, appRoot = '', getOutputDir, openExternal = async () => {}, diagnostics = null, log = () => {} } = {}) {
  const logf = (...a) => { try { log('[fork:video-rec]', ...a); } catch {} };
  const cfgPath = dataDir ? path.join(dataDir, 'video-recorder.json') : '';
  const replayDir = path.join(dataDir || os.tmpdir(), 'replay-buffer');

  let proc = null;
  let recording = false;
  let startedAt = 0;
  let currentFile = '';
  let currentGame = '';
  let currentEncoder = '';
  let lastError = '';
  let ffmpegPath = '';
  let downloading = false;
  let ensurePromise = null;

  let replayEnabled = false;
  let replayProc = null;
  let replayActive = false;
  let replayStartedAt = 0;
  let replayGame = '';
  let replayEncoder = '';

  if (cfgPath) {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        replayEnabled = !!(raw && raw.replayEnabled);
      }
    } catch (e) {
      logf('config load failed:', e.message);
    }
  }

  function saveConfig() {
    if (!cfgPath) return;
    fsp.mkdir(path.dirname(cfgPath), { recursive: true })
      .then(() => fsp.writeFile(cfgPath, JSON.stringify({ replayEnabled: !!replayEnabled }, null, 2), 'utf8'))
      .catch(e => logf('config save failed:', e.message));
  }

  function detectFfmpeg() {
    ffmpegPath = findFfmpegExecutable(dataDir, appRoot);
    return ffmpegPath;
  }

  function extractFfmpegFromZip(zipFile, destExe) {
    return new Promise((resolve, reject) => {
      const psScript = [
        'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
        '$zip = [System.IO.Compression.ZipFile]::OpenRead($env:ORBITALS_FFMPEG_ZIP);',
        'try {',
        '  $entry = $zip.Entries | Where-Object { $_.FullName -match "(^|/)ffmpeg\\.exe$" } | Select-Object -First 1;',
        '  if (-not $entry) { throw "ffmpeg.exe not found inside zip"; }',
        '  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $env:ORBITALS_FFMPEG_OUT, $true);',
        '} finally { $zip.Dispose(); }'
      ].join(' ');
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
        windowsHide: true,
        timeout: 90000,
        env: { ...process.env, ORBITALS_FFMPEG_ZIP: zipFile, ORBITALS_FFMPEG_OUT: destExe }
      }, err => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  async function ensureFfmpeg() {
    const existing = detectFfmpeg();
    if (existing) return { ok: true, ffmpegPath: existing };
    if (!dataDir) return { ok: false, error: 'Pasta de dados indisponível para baixar FFmpeg.' };
    if (ensurePromise) return ensurePromise;

    ensurePromise = (async () => {
      downloading = true;
      const toolsDir = path.join(dataDir, 'tools');
      const targetExe = path.join(toolsDir, 'ffmpeg.exe');
      const partExe = targetExe + '.part';
      await fsp.mkdir(toolsDir, { recursive: true });
      let lastErr = '';

      for (const url of FFMPEG_AUTO_URLS) {
        if (!isAllowedFfmpegUrl(url)) continue;
        const tmpZip = path.join(os.tmpdir(), `orbitals-ffmpeg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.zip`);
        try {
          logf('Baixando FFmpeg automaticamente de', url);
          const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(180000) });
          if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
          if (res.url && !isAllowedFfmpegUrl(res.url)) throw new Error('Origem de redirecionamento não permitida.');

          await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpZip));
          await extractFfmpegFromZip(tmpZip, partExe);
          const st = await fsp.stat(partExe);
          if (!st.isFile() || st.size < 5 * 1024 * 1024) throw new Error('Executável FFmpeg extraído inválido.');
          await fsp.rename(partExe, targetExe);
          ffmpegPath = targetExe;
          lastError = '';
          if (diagnostics) diagnostics.info('capture.ffmpeg.installed', { targetExe, url });
          return { ok: true, ffmpegPath: targetExe, downloaded: true };
        } catch (err) {
          lastErr = (err && err.message) || String(err);
          logf('Auto-download FFmpeg falhou nesta fonte:', lastErr);
          await fsp.rm(partExe, { force: true }).catch(() => {});
        } finally {
          await fsp.rm(tmpZip, { force: true }).catch(() => {});
        }
      }
      lastError = `Não foi possível preparar o gravador automaticamente (${lastErr || 'sem conexão'}).`;
      if (diagnostics) diagnostics.warn('capture.ffmpeg.auto_failed', { error: lastErr });
      return { ok: false, error: lastError };
    })().finally(() => {
      downloading = false;
      ensurePromise = null;
    });

    return ensurePromise;
  }

  function getState() {
    const exe = ffmpegPath || detectFfmpeg();
    return {
      available: !!exe,
      downloading: !!downloading,
      ffmpegPath: exe,
      recording: !!recording,
      startedAt: recording ? startedAt : 0,
      elapsedSec: recording ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0,
      currentFile: recording ? currentFile : '',
      currentGame: recording ? currentGame : '',
      encoder: currentEncoder || '',
      lastError: lastError || '',
      replayEnabled: !!replayEnabled,
      replayActive: !!replayActive,
      replayGame: replayActive ? replayGame : ''
    };
  }

  async function clearReplaySegments() {
    try {
      const names = await fsp.readdir(replayDir);
      await Promise.all(names.map(n => fsp.rm(path.join(replayDir, n), { force: true }).catch(() => {})));
    } catch { /* directory may not exist yet */ }
  }

  async function start({ gameName = '', fps = 60, encoder = 'h264_nvenc' } = {}) {
    if (recording && proc) return { ok: true, alreadyRecording: true, state: getState() };
    let exe = detectFfmpeg();
    if (!exe) {
      const prep = await ensureFfmpeg();
      exe = (prep && prep.ok && prep.ffmpegPath) || detectFfmpeg();
    }
    if (!exe) {
      lastError = 'Não foi possível baixar o gravador automático sem internet. Tente novamente conectado.';
      if (diagnostics) diagnostics.warn('capture.record.missing_ffmpeg', { dataDir });
      return { ok: false, error: lastError, state: getState() };
    }

    const outBase = typeof getOutputDir === 'function' ? getOutputDir(gameName) : path.join(os.homedir(), 'Videos', 'Captures');
    await fsp.mkdir(outBase, { recursive: true });
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const outFile = path.join(outBase, `${sanitizeVideoName(gameName || 'Orbitals')}_${stamp}.mp4`);

    const launchWith = enc => {
      const args = buildFfmpegArgs({ outputPath: outFile, fps, encoder: enc });
      const child = spawn(exe, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
      let stderrTail = '';
      child.stderr.on('data', d => { stderrTail = (stderrTail + d.toString('utf8')).slice(-600); });
      return { child, getStderr: () => stderrTail };
    };

    lastError = '';
    currentEncoder = encoder;
    const { child, getStderr } = launchWith(encoder);
    proc = child;
    recording = true;
    startedAt = Date.now();
    currentFile = outFile;
    currentGame = gameName || '';

    if (diagnostics) diagnostics.info('capture.record.start', { gameName: currentGame, encoder, outFile });

    child.once('exit', code => {
      const wasActive = proc === child;
      if (wasActive) {
        const durSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        proc = null;
        recording = false;
        if (code && code !== 0 && code !== 255 && durSec < 2 && encoder === 'h264_nvenc') {
          // Fallback automático para libx264 se NVENC não estiver disponível nesta GPU/driver
          logf('NVENC falhou cedo, tentando fallback libx264...');
          if (diagnostics) diagnostics.warn('capture.record.nvenc_fallback', { code, stderr: getStderr() });
          start({ gameName, fps: Math.min(30, fps), encoder: 'libx264' }).catch(() => {});
          return;
        }
        if (code && code !== 0 && code !== 255) {
          lastError = `FFmpeg encerrou com código ${code}`;
          if (diagnostics) diagnostics.error('capture.record.exit_error', { code, stderr: getStderr() });
        } else {
          if (diagnostics) diagnostics.info('capture.record.stop', { gameName: currentGame, durSec, outFile });
        }
      }
    });

    child.once('error', err => {
      if (proc === child) {
        proc = null;
        recording = false;
        lastError = err.message || 'Erro ao iniciar FFmpeg.';
        if (diagnostics) diagnostics.error('capture.record.error', err);
      }
    });

    return { ok: true, file: outFile, state: getState() };
  }

  async function stop() {
    if (!recording || !proc) return { ok: true, wasRecording: false, state: getState() };
    const child = proc;
    const file = currentFile;
    return new Promise(resolve => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        recording = false;
        proc = null;
        resolve({ ok: true, wasRecording: true, file, state: getState() });
      };
      child.once('exit', finish);
      // Envia 'q' para o FFmpeg finalizar o container MP4 (moov atom) limpo sem corromper o vídeo!
      try { child.stdin.write('q\n'); } catch {}
      const killer = setTimeout(() => {
        try { child.kill('SIGTERM'); } catch {}
        setTimeout(finish, 800);
      }, 4000);
      if (killer.unref) killer.unref();
    });
  }

  async function toggle(opts = {}) {
    return recording ? stop() : start(opts);
  }

  async function openDownloadPage() {
    await openExternal(FFMPEG_DOWNLOAD_URL);
    return { ok: true };
  }

  async function startReplayBuffer({ gameName = '', fps = 30, encoder = 'h264_nvenc' } = {}) {
    if (!replayEnabled) return { ok: false, disabled: true, state: getState() };
    if (replayActive && replayProc) return { ok: true, alreadyActive: true, state: getState() };
    const exe = detectFfmpeg();
    if (!exe) {
      lastError = 'FFmpeg não encontrado no PC para Buffer 30s.';
      return { ok: false, missingFfmpeg: true, error: lastError, state: getState() };
    }

    await fsp.mkdir(replayDir, { recursive: true });
    await clearReplaySegments();

    const args = buildReplayBufferArgs({ dir: replayDir, fps, encoder, segmentSec: 5, wrap: 8 });
    const child = spawn(exe, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderrTail = '';
    child.stderr.on('data', d => { stderrTail = (stderrTail + d.toString('utf8')).slice(-600); });

    replayProc = child;
    replayActive = true;
    replayStartedAt = Date.now();
    replayGame = gameName || '';
    replayEncoder = encoder;

    if (diagnostics) diagnostics.info('capture.replay.start', { gameName: replayGame, encoder });

    child.once('exit', code => {
      if (replayProc !== child) return;
      const durSec = Math.max(0, Math.floor((Date.now() - replayStartedAt) / 1000));
      replayProc = null;
      replayActive = false;
      if (code && code !== 0 && code !== 255 && durSec < 2 && encoder === 'h264_nvenc' && replayEnabled) {
        logf('NVENC falhou no buffer 30s, tentando libx264...');
        startReplayBuffer({ gameName, fps: Math.min(30, fps), encoder: 'libx264' }).catch(() => {});
        return;
      }
      if (code && code !== 0 && code !== 255) {
        logf('Replay buffer encerrou com código', code, stderrTail);
      }
    });

    child.once('error', err => {
      if (replayProc === child) {
        replayProc = null;
        replayActive = false;
        logf('Replay buffer error:', err.message);
      }
    });

    return { ok: true, state: getState() };
  }

  async function stopReplayBuffer() {
    if (!replayProc) {
      replayActive = false;
      await clearReplaySegments();
      return { ok: true, wasActive: false, state: getState() };
    }
    const child = replayProc;
    return new Promise(resolve => {
      let done = false;
      const finish = async () => {
        if (done) return;
        done = true;
        replayActive = false;
        replayProc = null;
        await clearReplaySegments();
        resolve({ ok: true, wasActive: true, state: getState() });
      };
      child.once('exit', () => { finish(); });
      try { child.stdin.write('q\n'); } catch {}
      const killer = setTimeout(() => {
        try { child.kill('SIGTERM'); } catch {}
        setTimeout(() => { finish(); }, 700);
      }, 2500);
      if (killer.unref) killer.unref();
    });
  }

  async function toggleReplayBuffer({ enabled, gameName = '', active = false } = {}) {
    replayEnabled = typeof enabled === 'boolean' ? enabled : !replayEnabled;
    saveConfig();
    if (!replayEnabled) {
      return stopReplayBuffer();
    }
    let exe = detectFfmpeg();
    if (!exe) {
      const prep = await ensureFfmpeg();
      exe = (prep && prep.ok && prep.ffmpegPath) || detectFfmpeg();
    }
    if (!exe) {
      replayEnabled = false;
      saveConfig();
      return { ok: false, error: 'Não foi possível preparar o gravador automático sem internet.', state: getState() };
    }
    if (gameName || active) {
      return startReplayBuffer({ gameName });
    }
    return { ok: true, state: getState() };
  }

  async function saveReplayClip({ gameName = '', seconds = 30 } = {}) {
    const exe = detectFfmpeg();
    if (!exe) {
      return { ok: false, missingFfmpeg: true, error: 'FFmpeg não encontrado.', state: getState() };
    }
    let names = [];
    try { names = await fsp.readdir(replayDir); } catch { names = []; }
    const entries = [];
    for (const n of names) {
      if (!/\.ts$/i.test(n)) continue;
      const full = path.join(replayDir, n);
      try {
        const st = await fsp.stat(full);
        if (st.isFile()) entries.push({ path: full, mtimeMs: st.mtimeMs, size: st.size });
      } catch {}
    }
    const windowMs = Math.max(10000, Math.min(90000, (Number(seconds) || 30) * 1000 + 6000));
    const segments = selectReplaySegments(entries, windowMs, Date.now(), 1);
    if (!segments.length) {
      return { ok: false, empty: true, error: 'Buffer de replay vazio ou inativo. Ative "Buffer 30s" primeiro.', state: getState() };
    }

    const outBase = typeof getOutputDir === 'function' ? getOutputDir(gameName) : path.join(os.homedir(), 'Videos', 'Captures');
    await fsp.mkdir(outBase, { recursive: true });
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const resolvedGame = gameName || replayGame || 'Orbitals';
    const outFile = path.join(outBase, `${sanitizeVideoName(resolvedGame)}_Replay_${stamp}.mp4`);
    const listFile = path.join(replayDir, `concat_${Date.now()}.txt`);
    const listBody = segments.map(seg => `file '${seg.replace(/'/g, "'\\''")}'`).join('\n');
    await fsp.writeFile(listFile, listBody, 'utf8');

    try {
      const ok = await new Promise(resolve => {
        const child = spawn(exe, [
          '-y',
          '-f', 'concat',
          '-safe', '0',
          '-i', listFile,
          '-c', 'copy',
          '-movflags', '+faststart',
          outFile
        ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        child.stderr.on('data', d => { stderr = (stderr + d.toString('utf8')).slice(-500); });
        child.once('exit', code => {
          if (code === 0 && fs.existsSync(outFile)) resolve(true);
          else {
            logf('concat replay failed:', code, stderr);
            resolve(false);
          }
        });
        child.once('error', err => {
          logf('concat spawn failed:', err.message);
          resolve(false);
        });
      });
      if (!ok) return { ok: false, error: 'Falha ao montar o clipe de 30s.', state: getState() };
      if (diagnostics) diagnostics.info('capture.replay.saved', { gameName: resolvedGame, outFile, segments: segments.length });
      return { ok: true, file: outFile, segments: segments.length, state: getState() };
    } finally {
      fsp.rm(listFile, { force: true }).catch(() => {});
    }
  }

  function dispose() {
    if (proc) {
      try { proc.stdin.write('q\n'); } catch {}
      try { proc.kill(); } catch {}
      proc = null;
    }
    if (replayProc) {
      try { replayProc.stdin.write('q\n'); } catch {}
      try { replayProc.kill(); } catch {}
      replayProc = null;
    }
    recording = false;
    replayActive = false;
  }

  return {
    getState,
    ensureFfmpeg,
    start,
    stop,
    toggle,
    startReplayBuffer,
    stopReplayBuffer,
    toggleReplayBuffer,
    saveReplayClip,
    openDownloadPage,
    dispose
  };
}

module.exports = {
  createVideoRecorder,
  findFfmpegExecutable,
  isAllowedFfmpegUrl,
  buildFfmpegArgs,
  buildReplayBufferArgs,
  selectReplaySegments,
  FFMPEG_DOWNLOAD_URL
};
