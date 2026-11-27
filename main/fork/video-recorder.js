'use strict';
// [FORK] Gravador de vídeo nativo baseado em FFmpeg (github.com/FFmpeg/FFmpeg · BtbN/FFmpeg-Builds).
// Usa NVIDIA NVENC (h264_nvenc) para gravação leve em 60fps com fallback automático para libx264.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const FFMPEG_DOWNLOAD_URL = 'https://github.com/BtbN/FFmpeg-Builds/releases/latest';

function findFfmpegExecutable(dataDir = '') {
  const candidates = [];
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
  try {
    const out = execFileSync('where.exe', ['ffmpeg.exe'], { windowsHide: true, timeout: 2500, encoding: 'utf8' });
    const first = String(out || '').split(/\r?\n/).map(s => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  } catch {}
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

function sanitizeVideoName(name) {
  return String(name || 'Captura')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Captura';
}

function createVideoRecorder({ dataDir, getOutputDir, openExternal = async () => {}, diagnostics = null, log = () => {} } = {}) {
  const logf = (...a) => { try { log('[fork:video-rec]', ...a); } catch {} };

  let proc = null;
  let recording = false;
  let startedAt = 0;
  let currentFile = '';
  let currentGame = '';
  let currentEncoder = '';
  let lastError = '';
  let ffmpegPath = '';

  function detectFfmpeg() {
    ffmpegPath = findFfmpegExecutable(dataDir);
    return ffmpegPath;
  }

  function getState() {
    const exe = ffmpegPath || detectFfmpeg();
    return {
      available: !!exe,
      ffmpegPath: exe,
      recording: !!recording,
      startedAt: recording ? startedAt : 0,
      elapsedSec: recording ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0,
      currentFile: recording ? currentFile : '',
      currentGame: recording ? currentGame : '',
      encoder: currentEncoder || '',
      lastError: lastError || ''
    };
  }

  async function start({ gameName = '', fps = 60, encoder = 'h264_nvenc' } = {}) {
    if (recording && proc) return { ok: true, alreadyRecording: true, state: getState() };
    const exe = detectFfmpeg();
    if (!exe) {
      lastError = 'FFmpeg não encontrado no PC. Instale via Winget ou baixe o FFmpeg (BtbN) para gravar vídeos.';
      if (diagnostics) diagnostics.warn('capture.record.missing_ffmpeg', { dataDir });
      return { ok: false, missingFfmpeg: true, error: lastError, state: getState() };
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

  function dispose() {
    if (proc) {
      try { proc.stdin.write('q\n'); } catch {}
      try { proc.kill(); } catch {}
      proc = null;
    }
    recording = false;
  }

  return {
    getState,
    start,
    stop,
    toggle,
    openDownloadPage,
    dispose
  };
}

module.exports = {
  createVideoRecorder,
  findFfmpegExecutable,
  buildFfmpegArgs,
  FFMPEG_DOWNLOAD_URL
};
