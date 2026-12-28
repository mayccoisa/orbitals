'use strict';
// [FORK] Gravador de vídeo nativo baseado em FFmpeg (github.com/FFmpeg/FFmpeg · BtbN/FFmpeg-Builds).
// Detecta automaticamente o melhor codificador da GPU (NVENC → AMF → QSV → libx264)
// e captura a tela via ddagrab (Desktop Duplication) com fallback para gdigrab.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { startWasapiLoopback } = require('./wasapi-loopback');

const FFMPEG_DOWNLOAD_URL = 'https://github.com/BtbN/FFmpeg-Builds/releases/latest';
const FFMPEG_AUTO_URLS = [
  'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip',
  'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip'
];

const ENCODER_ORDER = ['h264_nvenc', 'h264_amf', 'h264_qsv', 'libx264'];
const CAPTURE_SOURCES = ['ddagrab', 'gdigrab'];
const VALID_HOTKEY_RE = /^(F([1-9]|1[0-9]|2[0-4])|[A-Z0-9])$/i;

function defaultConfig() {
  return {
    recordFps: 60,
    replayEnabled: false,
    autoReplayEnabled: false,
    autoReplayIntervalMinutes: 30,
    preferredEncoder: '',
    preferredSource: '',
    recordHotkeyEnabled: true,
    recordHotkeyCtrl: true,
    recordHotkeyAlt: false,
    recordHotkeyShift: true,
    recordHotkeyKey: 'F11',
    replayHotkeyEnabled: true,
    replayHotkeyCtrl: true,
    replayHotkeyAlt: false,
    replayHotkeyShift: true,
    replayHotkeyKey: 'F10'
  };
}

function normalizeHotkeyKey(raw, fallback) {
  const k = String(raw == null ? '' : raw).trim().toUpperCase();
  return VALID_HOTKEY_RE.test(k) ? k : fallback;
}

function buildAccelerator({ enabled, ctrl, alt, shift, key } = {}) {
  if (!enabled || !key) return '';
  const cleanKey = String(key).trim().toUpperCase();
  if (!VALID_HOTKEY_RE.test(cleanKey)) return '';
  const parts = [];
  if (ctrl) parts.push('CommandOrControl');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(cleanKey);
  return parts.join('+');
}

function buildRecordAccelerator(cfg = {}) {
  return buildAccelerator({
    enabled: cfg.recordHotkeyEnabled !== false,
    ctrl: cfg.recordHotkeyCtrl !== false,
    alt: !!cfg.recordHotkeyAlt,
    shift: cfg.recordHotkeyShift !== false,
    key: cfg.recordHotkeyKey || 'F11'
  });
}

function buildReplayAccelerator(cfg = {}) {
  return buildAccelerator({
    enabled: cfg.replayHotkeyEnabled !== false,
    ctrl: cfg.replayHotkeyCtrl !== false,
    alt: !!cfg.replayHotkeyAlt,
    shift: cfg.replayHotkeyShift !== false,
    key: cfg.replayHotkeyKey || 'F10'
  });
}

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

function buildAudioInputArgs(audio) {
  if (!audio || !audio.pipePath) return [];
  const rate = Math.max(8000, Math.min(192000, Number(audio.sampleRate) || 48000));
  const ch = Math.max(1, Math.min(2, Number(audio.channels) || 2));
  return ['-f', 's16le', '-ar', String(rate), '-ac', String(ch), '-i', String(audio.pipePath)];
}

function buildAudioEncoderArgs(audio) {
  if (!audio || !audio.pipePath) return [];
  const rate = Math.max(8000, Math.min(192000, Number(audio.sampleRate) || 48000));
  return ['-c:a', 'aac', '-b:a', '192k', '-ar', String(rate), '-ac', '2'];
}

function buildInputArgs(source, safeFps, audio = null) {
  const hasAudio = !!(audio && audio.pipePath);
  const audioIn = buildAudioInputArgs(audio);
  if (source === 'gdigrab') {
    if (!hasAudio) {
      return [
        '-y',
        '-f', 'gdigrab',
        '-framerate', String(safeFps),
        '-draw_mouse', '0',
        '-i', 'desktop'
      ];
    }
    return [
      '-y',
      '-f', 'gdigrab',
      '-framerate', String(safeFps),
      '-draw_mouse', '0',
      '-i', 'desktop',
      ...audioIn,
      '-map', '0:v',
      '-map', '1:a'
    ];
  }
  // ddagrab com hwdownload + format=bgra (nunca zero-copy: no Ally X h264_amf falha com error 18)
  if (!hasAudio) {
    return [
      '-y',
      '-filter_complex',
      `ddagrab=output_idx=0:framerate=${safeFps}:draw_mouse=0,hwdownload,format=bgra`
    ];
  }
  return [
    '-y',
    ...audioIn,
    '-filter_complex',
    `ddagrab=output_idx=0:framerate=${safeFps}:draw_mouse=0,hwdownload,format=bgra[v]`,
    '-map', '[v]',
    '-map', '0:a'
  ];
}

function buildEncoderArgs(encoder, { replay = false, fps = 60 } = {}) {
  const gop = replay ? ['-g', String(fps)] : [];
  if (encoder === 'h264_nvenc') {
    return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', replay ? '23' : '21', '-b:v', '0', ...gop, '-pix_fmt', 'yuv420p'];
  }
  if (encoder === 'h264_amf') {
    return ['-c:v', 'h264_amf', '-usage', 'transcoding', '-quality', 'speed', '-rc', 'cqp', '-qp_i', '22', '-qp_p', '24', ...gop, '-pix_fmt', 'yuv420p'];
  }
  if (encoder === 'h264_qsv') {
    return ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', replay ? '23' : '22', ...gop, '-pix_fmt', 'yuv420p'];
  }
  return ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', replay ? '24' : '22', ...gop, '-pix_fmt', 'yuv420p'];
}

function buildFfmpegArgs({ outputPath, fps = 60, encoder = 'h264_nvenc', source = 'ddagrab', audio = null }) {
  const safeFps = Math.max(24, Math.min(60, Number(fps) || 60));
  const safeSource = CAPTURE_SOURCES.includes(source) ? source : 'ddagrab';
  const commonIn = buildInputArgs(safeSource, safeFps, audio);
  const encArgs = buildEncoderArgs(encoder, { replay: false, fps: safeFps });
  const audioEnc = buildAudioEncoderArgs(audio);
  return [...commonIn, ...encArgs, ...audioEnc, '-movflags', '+faststart', outputPath];
}

function buildReplayBufferArgs({ dir, fps = 30, encoder = 'h264_nvenc', source = 'ddagrab', segmentSec = 5, wrap = 8, audio = null }) {
  const safeFps = Math.max(20, Math.min(60, Number(fps) || 30));
  const safeSeg = Math.max(2, Math.min(15, Number(segmentSec) || 5));
  const safeWrap = Math.max(4, Math.min(20, Number(wrap) || 8));
  const safeSource = CAPTURE_SOURCES.includes(source) ? source : 'ddagrab';
  const commonIn = buildInputArgs(safeSource, safeFps, audio);
  const encArgs = buildEncoderArgs(encoder, { replay: true, fps: safeFps });
  const audioEnc = buildAudioEncoderArgs(audio);
  return [
    ...commonIn,
    ...encArgs,
    ...audioEnc,
    '-f', 'segment',
    '-segment_format', 'mpegts',
    '-segment_time', String(safeSeg),
    '-segment_wrap', String(safeWrap),
    '-reset_timestamps', '1',
    path.join(dir, 'seg_%03d.ts')
  ];
}

function nextEncoderAfter(encoder) {
  const idx = ENCODER_ORDER.indexOf(encoder);
  if (idx < 0 || idx + 1 >= ENCODER_ORDER.length) return '';
  return ENCODER_ORDER[idx + 1];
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

function createVideoRecorder({ dataDir, appRoot = '', getOutputDir, openExternal = async () => {}, diagnostics = null, log = () => {}, onStateChange = null, onAutoReplaySaved = null, startAudioCapture = startWasapiLoopback } = {}) {
  const logf = (...a) => { try { log('[fork:video-rec]', ...a); } catch {} };
  const cfgPath = dataDir ? path.join(dataDir, 'video-recorder.json') : '';
  const replayDir = path.join(dataDir || os.tmpdir(), 'replay-buffer');
  const audioBinDir = path.join(dataDir || os.tmpdir(), 'bin');

  let cfg = defaultConfig();
  let proc = null;
  let procAudio = null;
  let recording = false;
  let startedAt = 0;
  let currentFile = '';
  let currentGame = '';
  let currentEncoder = '';
  let currentSource = '';
  let lastError = '';
  let ffmpegPath = '';
  let downloading = false;
  let ensurePromise = null;
  let detectPromise = null;

  let replayProc = null;
  let replayAudio = null;
  let replayActive = false;
  let replayStartedAt = 0;
  let replayGame = '';
  let autoReplayTimer = null;

  function stopAudioHandle(handle) {
    if (handle && typeof handle.stop === 'function') {
      try { return Promise.resolve(handle.stop()).catch(e => logf('audio stop failed:', e.message)); }
      catch (e) { logf('audio stop failed:', e.message); }
    }
    return Promise.resolve();
  }

  async function tryStartAudio() {
    if (typeof startAudioCapture !== 'function') return null;
    try {
      return await startAudioCapture({ binDir: audioBinDir, log: logf });
    } catch (e) {
      logf('audio capture unavailable (recording video only):', e.message);
      return null;
    }
  }

  let globalShortcutRef = null;
  let recordAccel = '';
  let replayAccel = '';
  let hotkeyHandlers = { onToggleRecord: null, onSaveReplayClip: null };

  function emitState() {
    if (typeof onStateChange === 'function') {
      try { onStateChange(getState()); } catch (e) { logf('onStateChange failed:', e.message); }
    }
  }

  function loadConfigSync() {
    if (!cfgPath) return;
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (raw && typeof raw === 'object') {
          const def = defaultConfig();
          cfg = {
            recordFps: raw.recordFps === 30 ? 30 : 60,
            replayEnabled: !!raw.replayEnabled,
            autoReplayEnabled: !!raw.autoReplayEnabled,
            autoReplayIntervalMinutes: Math.max(5, Math.min(240, Math.round(Number(raw.autoReplayIntervalMinutes) || def.autoReplayIntervalMinutes))),
            preferredEncoder: ENCODER_ORDER.includes(raw.preferredEncoder) ? raw.preferredEncoder : '',
            preferredSource: CAPTURE_SOURCES.includes(raw.preferredSource) ? raw.preferredSource : '',
            recordHotkeyEnabled: raw.recordHotkeyEnabled !== undefined ? !!raw.recordHotkeyEnabled : def.recordHotkeyEnabled,
            recordHotkeyCtrl: raw.recordHotkeyCtrl !== undefined ? !!raw.recordHotkeyCtrl : def.recordHotkeyCtrl,
            recordHotkeyAlt: raw.recordHotkeyAlt !== undefined ? !!raw.recordHotkeyAlt : def.recordHotkeyAlt,
            recordHotkeyShift: raw.recordHotkeyShift !== undefined ? !!raw.recordHotkeyShift : def.recordHotkeyShift,
            recordHotkeyKey: normalizeHotkeyKey(raw.recordHotkeyKey, def.recordHotkeyKey),
            replayHotkeyEnabled: raw.replayHotkeyEnabled !== undefined ? !!raw.replayHotkeyEnabled : def.replayHotkeyEnabled,
            replayHotkeyCtrl: raw.replayHotkeyCtrl !== undefined ? !!raw.replayHotkeyCtrl : def.replayHotkeyCtrl,
            replayHotkeyAlt: raw.replayHotkeyAlt !== undefined ? !!raw.replayHotkeyAlt : def.replayHotkeyAlt,
            replayHotkeyShift: raw.replayHotkeyShift !== undefined ? !!raw.replayHotkeyShift : def.replayHotkeyShift,
            replayHotkeyKey: normalizeHotkeyKey(raw.replayHotkeyKey, def.replayHotkeyKey)
          };
        }
      }
    } catch (e) {
      logf('config load failed:', e.message);
    }
  }
  loadConfigSync();

  function persistConfig() {
    if (!cfgPath) return Promise.resolve();
    const snapshot = JSON.stringify(cfg, null, 2);
    return fsp.mkdir(path.dirname(cfgPath), { recursive: true })
      .then(() => fsp.writeFile(cfgPath, snapshot, 'utf8'))
      .catch(e => logf('config save failed:', e.message));
  }

  function getConfig() {
    return { ...cfg };
  }

  async function saveConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return getConfig();
    const def = defaultConfig();
    const next = { ...cfg };
    if ([30, 60].includes(patch.recordFps)) next.recordFps = patch.recordFps;
    if ('replayEnabled' in patch) next.replayEnabled = !!patch.replayEnabled;
    if ('autoReplayEnabled' in patch) next.autoReplayEnabled = !!patch.autoReplayEnabled;
    if ('autoReplayIntervalMinutes' in patch) {
      const m = Math.round(Number(patch.autoReplayIntervalMinutes));
      if (Number.isFinite(m) && m >= 5 && m <= 240) next.autoReplayIntervalMinutes = m;
    }
    if ('preferredEncoder' in patch) next.preferredEncoder = ENCODER_ORDER.includes(patch.preferredEncoder) ? patch.preferredEncoder : '';
    if ('preferredSource' in patch) next.preferredSource = CAPTURE_SOURCES.includes(patch.preferredSource) ? patch.preferredSource : '';
    if ('recordHotkeyEnabled' in patch) next.recordHotkeyEnabled = !!patch.recordHotkeyEnabled;
    if ('recordHotkeyCtrl' in patch) next.recordHotkeyCtrl = !!patch.recordHotkeyCtrl;
    if ('recordHotkeyAlt' in patch) next.recordHotkeyAlt = !!patch.recordHotkeyAlt;
    if ('recordHotkeyShift' in patch) next.recordHotkeyShift = !!patch.recordHotkeyShift;
    if ('recordHotkeyKey' in patch) next.recordHotkeyKey = normalizeHotkeyKey(patch.recordHotkeyKey, def.recordHotkeyKey);
    if ('replayHotkeyEnabled' in patch) next.replayHotkeyEnabled = !!patch.replayHotkeyEnabled;
    if ('replayHotkeyCtrl' in patch) next.replayHotkeyCtrl = !!patch.replayHotkeyCtrl;
    if ('replayHotkeyAlt' in patch) next.replayHotkeyAlt = !!patch.replayHotkeyAlt;
    if ('replayHotkeyShift' in patch) next.replayHotkeyShift = !!patch.replayHotkeyShift;
    if ('replayHotkeyKey' in patch) next.replayHotkeyKey = normalizeHotkeyKey(patch.replayHotkeyKey, def.replayHotkeyKey);
    cfg = next;
    await persistConfig();
    if (globalShortcutRef) applyHotkeys(globalShortcutRef);
    rearmAutoReplayTimer();
    return getConfig();
  }

  function clearAutoReplayTimer() {
    if (autoReplayTimer) {
      clearInterval(autoReplayTimer);
      autoReplayTimer = null;
    }
  }

  function rearmAutoReplayTimer() {
    clearAutoReplayTimer();
    if (!replayActive || !cfg.replayEnabled || !cfg.autoReplayEnabled) return;
    const mins = Math.max(5, Math.min(240, Number(cfg.autoReplayIntervalMinutes) || 30));
    const ms = mins * 60000;
    autoReplayTimer = setInterval(() => {
      if (!replayActive || !cfg.replayEnabled || !cfg.autoReplayEnabled) return;
      saveReplayClip({ gameName: replayGame })
        .then(r => {
          if (r && r.ok && typeof onAutoReplaySaved === 'function') {
            Promise.resolve(onAutoReplaySaved(r)).catch(e => logf('onAutoReplaySaved failed:', e.message));
          }
        })
        .catch(e => logf('auto replay clip failed:', e.message));
    }, ms);
    if (autoReplayTimer.unref) autoReplayTimer.unref();
  }

  function unregisterHotkeys() {
    if (!globalShortcutRef) return;
    if (recordAccel) {
      try { globalShortcutRef.unregister(recordAccel); } catch (e) { logf('record hotkey unregister failed:', e.message); }
      recordAccel = '';
    }
    if (replayAccel) {
      try { globalShortcutRef.unregister(replayAccel); } catch (e) { logf('replay hotkey unregister failed:', e.message); }
      replayAccel = '';
    }
  }

  function applyHotkeys(globalShortcut, handlers = null) {
    globalShortcutRef = globalShortcut;
    if (handlers && typeof handlers === 'object') {
      if (typeof handlers.onToggleRecord === 'function') hotkeyHandlers.onToggleRecord = handlers.onToggleRecord;
      if (typeof handlers.onSaveReplayClip === 'function') hotkeyHandlers.onSaveReplayClip = handlers.onSaveReplayClip;
    }
    unregisterHotkeys();
    if (!globalShortcut) return { recordOk: false, replayOk: false };

    let recordOk = false;
    let replayOk = false;
    const recAcc = buildRecordAccelerator(cfg);
    if (recAcc && typeof hotkeyHandlers.onToggleRecord === 'function') {
      try {
        recordOk = !!globalShortcut.register(recAcc, () => {
          Promise.resolve(hotkeyHandlers.onToggleRecord()).catch(e => logf('record hotkey failed:', e.message));
        });
        if (recordOk) recordAccel = recAcc;
        else logf('record hotkey already taken by another program:', recAcc);
      } catch (err) {
        logf('record hotkey register failed:', err.message);
      }
    }

    const repAcc = buildReplayAccelerator(cfg);
    if (repAcc && repAcc !== recAcc && typeof hotkeyHandlers.onSaveReplayClip === 'function') {
      try {
        replayOk = !!globalShortcut.register(repAcc, () => {
          Promise.resolve(hotkeyHandlers.onSaveReplayClip()).catch(e => logf('replay hotkey failed:', e.message));
        });
        if (replayOk) replayAccel = repAcc;
        else logf('replay hotkey already taken by another program:', repAcc);
      } catch (err) {
        logf('replay hotkey register failed:', err.message);
      }
    } else if (repAcc && repAcc === recAcc) {
      logf('replay hotkey skipped because it matches record hotkey:', repAcc);
    }

    return { recordOk, replayOk, recordAccel, replayAccel };
  }

  function detectFfmpeg() {
    ffmpegPath = findFfmpegExecutable(dataDir, appRoot);
    return ffmpegPath;
  }

  function listListedEncoders(exe) {
    return new Promise(resolve => {
      execFile(exe, ['-hide_banner', '-encoders'], { windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
        if (err || !stdout) {
          resolve(ENCODER_ORDER.slice());
          return;
        }
        const out = String(stdout);
        const found = ENCODER_ORDER.filter(enc => new RegExp(`\\b${enc}\\b`).test(out));
        resolve(found.length ? found : ['libx264']);
      });
    });
  }

  async function probeEncoder(exe, encoder, source) {
    const tmpFile = path.join(os.tmpdir(), `orbitals-probe-${encoder}-${source}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.mp4`);
    const fps = encoder === 'libx264' ? 30 : 60;
    const args = [
      ...buildInputArgs(source, fps),
      '-t', '1',
      ...buildEncoderArgs(encoder, { replay: false, fps }),
      '-movflags', '+faststart',
      tmpFile
    ];
    try {
      const ok = await new Promise(resolve => {
        const child = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        let settled = false;
        const done = val => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(val);
        };
        const timer = setTimeout(() => {
          try { child.kill('SIGKILL'); } catch {}
          done(false);
        }, 8000);
        if (timer.unref) timer.unref();
        child.once('exit', code => done(code === 0));
        child.once('error', () => done(false));
      });
      if (!ok) return false;
      const st = await fsp.stat(tmpFile).catch(() => null);
      return !!(st && st.isFile() && st.size > 1024);
    } finally {
      await fsp.rm(tmpFile, { force: true }).catch(() => {});
    }
  }

  async function detectBestEncoder({ force = false, exe = '' } = {}) {
    if (!force && cfg.preferredEncoder && ENCODER_ORDER.includes(cfg.preferredEncoder)) {
      return {
        encoder: cfg.preferredEncoder,
        source: CAPTURE_SOURCES.includes(cfg.preferredSource) ? cfg.preferredSource : 'ddagrab'
      };
    }
    const bin = exe || detectFfmpeg();
    if (!bin) return { encoder: 'libx264', source: 'gdigrab' };
    if (detectPromise) return detectPromise;

    detectPromise = (async () => {
      const candidates = await listListedEncoders(bin);
      for (const source of CAPTURE_SOURCES) {
        for (const encoder of candidates) {
          const ok = await probeEncoder(bin, encoder, source);
          if (ok) {
            cfg.preferredEncoder = encoder;
            cfg.preferredSource = source;
            await persistConfig();
            logf(`codificador detectado: ${encoder} (${source})`);
            if (diagnostics) diagnostics.info('capture.encoder.detected', { encoder, source });
            return { encoder, source };
          }
        }
      }
      cfg.preferredEncoder = 'libx264';
      cfg.preferredSource = 'gdigrab';
      await persistConfig();
      logf('nenhum codificador acelerado passou no teste; usando libx264 (gdigrab)');
      return { encoder: 'libx264', source: 'gdigrab' };
    })().finally(() => {
      detectPromise = null;
    });

    return detectPromise;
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
    if (existing) {
      if (!cfg.preferredEncoder) detectBestEncoder({ exe: existing }).catch(e => logf('encoder probe failed:', e.message));
      return { ok: true, ffmpegPath: existing };
    }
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
          detectBestEncoder({ exe: targetExe }).catch(e => logf('encoder probe after install failed:', e.message));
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
      recordFps: cfg.recordFps,
      recording: !!recording,
      startedAt: recording ? startedAt : 0,
      elapsedSec: recording ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0,
      currentFile: recording ? currentFile : '',
      currentGame: recording ? currentGame : '',
      encoder: currentEncoder || cfg.preferredEncoder || '',
      source: currentSource || cfg.preferredSource || 'ddagrab',
      lastError: lastError || '',
      replayEnabled: !!cfg.replayEnabled,
      autoReplayEnabled: !!cfg.autoReplayEnabled,
      autoReplayIntervalMinutes: cfg.autoReplayIntervalMinutes,
      replayStartedAt: replayActive ? replayStartedAt : 0,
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

  async function start({ gameName = '', fps = cfg.recordFps, encoder = '', source = '', withAudio = true } = {}) {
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

    let chosenEncoder = encoder;
    let chosenSource = source;
    if (!chosenEncoder) {
      const detected = await detectBestEncoder({ exe });
      chosenEncoder = detected.encoder;
      if (!chosenSource) chosenSource = detected.source;
    }
    if (!chosenSource) chosenSource = cfg.preferredSource || 'ddagrab';
    const effectiveFps = chosenEncoder === 'libx264' ? Math.min(30, fps) : fps;

    const outBase = typeof getOutputDir === 'function' ? getOutputDir(gameName) : path.join(os.homedir(), 'Videos', 'Captures');
    await fsp.mkdir(outBase, { recursive: true });
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const outFile = path.join(outBase, `${sanitizeVideoName(gameName || 'Orbitals')}_${stamp}.mp4`);

    const audio = withAudio ? await tryStartAudio() : null;

    const launchWith = (enc, src, aud) => {
      const args = buildFfmpegArgs({ outputPath: outFile, fps: effectiveFps, encoder: enc, source: src, audio: aud });
      const child = spawn(exe, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
      let stderrTail = '';
      child.stderr.on('data', d => { stderrTail = (stderrTail + d.toString('utf8')).slice(-600); });
      return { child, getStderr: () => stderrTail };
    };

    lastError = '';
    currentEncoder = chosenEncoder;
    currentSource = chosenSource;
    const { child, getStderr } = launchWith(chosenEncoder, chosenSource, audio);
    proc = child;
    procAudio = audio;
    recording = true;
    startedAt = Date.now();
    currentFile = outFile;
    currentGame = gameName || '';

    if (diagnostics) diagnostics.info('capture.record.start', { gameName: currentGame, encoder: chosenEncoder, source: chosenSource, audio: !!audio, outFile });
    emitState();

    child.once('exit', code => {
      const wasActive = proc === child;
      stopAudioHandle(audio);
      if (procAudio === audio) procAudio = null;
      if (wasActive) {
        const durSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        proc = null;
        recording = false;
        if (code && code !== 0 && code !== 255 && durSec < 2) {
          if (chosenSource === 'ddagrab') {
            logf(`ddagrab falhou cedo (${chosenEncoder}), tentando gdigrab...`);
            if (diagnostics) diagnostics.warn('capture.record.source_fallback', { encoder: chosenEncoder, from: 'ddagrab', to: 'gdigrab', code, stderr: getStderr() });
            start({ gameName, fps, encoder: chosenEncoder, source: 'gdigrab', withAudio }).catch(e => logf('source fallback failed:', e.message));
            return;
          }
          const nextEnc = nextEncoderAfter(chosenEncoder);
          if (cfg.preferredEncoder === chosenEncoder) {
            cfg.preferredEncoder = '';
            cfg.preferredSource = '';
            persistConfig();
          }
          if (nextEnc) {
            logf(`${chosenEncoder} falhou cedo, tentando próximo codificador: ${nextEnc}...`);
            if (diagnostics) diagnostics.warn('capture.record.encoder_fallback', { from: chosenEncoder, to: nextEnc, code, stderr: getStderr() });
            start({ gameName, fps: nextEnc === 'libx264' ? Math.min(30, fps) : fps, encoder: nextEnc, source: 'ddagrab', withAudio }).catch(e => logf('encoder fallback failed:', e.message));
            return;
          }
          if (withAudio && audio) {
            logf('gravação com áudio falhou cedo, tentando só vídeo...');
            start({ gameName, fps, encoder: chosenEncoder, source: 'ddagrab', withAudio: false }).catch(e => logf('video-only fallback failed:', e.message));
            return;
          }
        }
        if (code && code !== 0 && code !== 255) {
          lastError = `FFmpeg encerrou com código ${code}`;
          if (diagnostics) diagnostics.error('capture.record.exit_error', { code, encoder: chosenEncoder, source: chosenSource, stderr: getStderr() });
        } else {
          if (diagnostics) diagnostics.info('capture.record.stop', { gameName: currentGame, durSec, encoder: chosenEncoder, source: chosenSource, audio: !!audio, outFile });
        }
        emitState();
      }
    });

    child.once('error', err => {
      stopAudioHandle(audio);
      if (procAudio === audio) procAudio = null;
      if (proc === child) {
        proc = null;
        recording = false;
        lastError = err.message || 'Erro ao iniciar FFmpeg.';
        if (diagnostics) diagnostics.error('capture.record.error', err);
        emitState();
      }
    });

    return { ok: true, file: outFile, state: getState() };
  }

  async function stop() {
    if (!recording || !proc) return { ok: true, wasRecording: false, state: getState() };
    const child = proc;
    const audio = procAudio;
    const file = currentFile;
    const durSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    return new Promise(resolve => {
      let done = false;
      const finish = async () => {
        if (done) return;
        done = true;
        recording = false;
        proc = null;
        await stopAudioHandle(audio);
        if (procAudio === audio) procAudio = null;
        emitState();
        resolve({ ok: true, wasRecording: true, file, durationSec: durSec, state: getState() });
      };
      child.once('exit', finish);
      // Envia 'q' para o FFmpeg finalizar o container MP4 (moov atom) limpo sem corromper o vídeo!
      try { child.stdin.write('q\n'); } catch {}
      const audioTimer = setTimeout(() => { stopAudioHandle(audio); }, 1200);
      if (audioTimer.unref) audioTimer.unref();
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

  async function startReplayBuffer({ gameName = '', fps = 30, encoder = '', source = '', withAudio = true } = {}) {
    if (!cfg.replayEnabled) return { ok: false, disabled: true, state: getState() };
    if (replayActive && replayProc) return { ok: true, alreadyActive: true, state: getState() };
    const exe = detectFfmpeg();
    if (!exe) {
      lastError = 'FFmpeg não encontrado no PC para Buffer 30s.';
      return { ok: false, missingFfmpeg: true, error: lastError, state: getState() };
    }

    let chosenEncoder = encoder;
    let chosenSource = source;
    if (!chosenEncoder) {
      const detected = await detectBestEncoder({ exe });
      chosenEncoder = detected.encoder;
      if (!chosenSource) chosenSource = detected.source;
    }
    if (!chosenSource) chosenSource = cfg.preferredSource || 'ddagrab';

    await fsp.mkdir(replayDir, { recursive: true });
    await clearReplaySegments();

    const audio = withAudio ? await tryStartAudio() : null;

    const args = buildReplayBufferArgs({ dir: replayDir, fps, encoder: chosenEncoder, source: chosenSource, segmentSec: 5, wrap: 8, audio });
    const child = spawn(exe, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderrTail = '';
    child.stderr.on('data', d => { stderrTail = (stderrTail + d.toString('utf8')).slice(-600); });

    replayProc = child;
    replayAudio = audio;
    replayActive = true;
    replayStartedAt = Date.now();
    replayGame = gameName || '';

    if (diagnostics) diagnostics.info('capture.replay.start', { gameName: replayGame, encoder: chosenEncoder, source: chosenSource, audio: !!audio });
    rearmAutoReplayTimer();
    emitState();

    child.once('exit', code => {
      stopAudioHandle(audio);
      if (replayAudio === audio) replayAudio = null;
      if (replayProc !== child) return;
      clearAutoReplayTimer();
      const durSec = Math.max(0, Math.floor((Date.now() - replayStartedAt) / 1000));
      replayProc = null;
      replayActive = false;
      if (code && code !== 0 && code !== 255 && durSec < 2 && cfg.replayEnabled) {
        if (chosenSource === 'ddagrab') {
          logf(`ddagrab falhou cedo no buffer 30s (${chosenEncoder}), tentando gdigrab...`);
          startReplayBuffer({ gameName, fps, encoder: chosenEncoder, source: 'gdigrab', withAudio }).catch(e => logf('replay source fallback failed:', e.message));
          return;
        }
        const nextEnc = nextEncoderAfter(chosenEncoder);
        if (cfg.preferredEncoder === chosenEncoder) {
          cfg.preferredEncoder = '';
          cfg.preferredSource = '';
          persistConfig();
        }
        if (nextEnc) {
          logf(`${chosenEncoder} falhou cedo no buffer 30s, tentando ${nextEnc}...`);
          startReplayBuffer({ gameName, fps: Math.min(30, fps), encoder: nextEnc, source: 'ddagrab', withAudio }).catch(e => logf('replay encoder fallback failed:', e.message));
          return;
        }
        if (withAudio && audio) {
          logf('buffer 30s com áudio falhou cedo, tentando só vídeo...');
          startReplayBuffer({ gameName, fps, encoder: chosenEncoder, source: 'ddagrab', withAudio: false }).catch(e => logf('replay video-only fallback failed:', e.message));
          return;
        }
      }
      if (code && code !== 0 && code !== 255) {
        logf('Replay buffer encerrou com código', code, stderrTail);
      }
      emitState();
    });

    child.once('error', err => {
      stopAudioHandle(audio);
      if (replayAudio === audio) replayAudio = null;
      if (replayProc === child) {
        replayProc = null;
        replayActive = false;
        logf('Replay buffer error:', err.message);
        emitState();
      }
    });

    return { ok: true, state: getState() };
  }

  async function stopReplayBuffer() {
    clearAutoReplayTimer();
    if (!replayProc) {
      stopAudioHandle(replayAudio);
      replayAudio = null;
      replayActive = false;
      await clearReplaySegments();
      emitState();
      return { ok: true, wasActive: false, state: getState() };
    }
    const child = replayProc;
    const audio = replayAudio;
    return new Promise(resolve => {
      let done = false;
      const finish = async () => {
        if (done) return;
        done = true;
        replayActive = false;
        replayProc = null;
        await stopAudioHandle(audio);
        if (replayAudio === audio) replayAudio = null;
        await clearReplaySegments();
        emitState();
        resolve({ ok: true, wasActive: true, state: getState() });
      };
      child.once('exit', () => { finish(); });
      try { child.stdin.write('q\n'); } catch {}
      const audioTimer = setTimeout(() => { stopAudioHandle(audio); }, 1000);
      if (audioTimer.unref) audioTimer.unref();
      const killer = setTimeout(() => {
        try { child.kill('SIGTERM'); } catch {}
        setTimeout(() => { finish(); }, 700);
      }, 2500);
      if (killer.unref) killer.unref();
    });
  }

  async function toggleReplayBuffer({ enabled, gameName = '', active = false } = {}) {
    cfg.replayEnabled = typeof enabled === 'boolean' ? enabled : !cfg.replayEnabled;
    persistConfig();
    if (!cfg.replayEnabled) {
      return stopReplayBuffer();
    }
    let exe = detectFfmpeg();
    if (!exe) {
      const prep = await ensureFfmpeg();
      exe = (prep && prep.ok && prep.ffmpegPath) || detectFfmpeg();
    }
    if (!exe) {
      cfg.replayEnabled = false;
      persistConfig();
      return { ok: false, error: 'Não foi possível preparar o gravador automático sem internet.', state: getState() };
    }
    if (gameName || active) {
      return startReplayBuffer({ gameName });
    }
    emitState();
    return { ok: true, state: getState() };
  }

  async function saveReplayClip({ gameName = '', seconds = 30 } = {}) {
    if (!cfg.replayEnabled) {
      return { ok: false, disabled: true, error: 'Buffer de replay desligado.', state: getState() };
    }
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
      } catch { /* segment removed mid-read */ }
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
    clearAutoReplayTimer();
    unregisterHotkeys();
    stopAudioHandle(procAudio);
    procAudio = null;
    stopAudioHandle(replayAudio);
    replayAudio = null;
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
    getConfig,
    saveConfig,
    applyHotkeys,
    ensureFfmpeg,
    detectBestEncoder,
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
  buildAccelerator,
  buildRecordAccelerator,
  buildReplayAccelerator,
  defaultConfig,
  selectReplaySegments,
  ENCODER_ORDER,
  CAPTURE_SOURCES,
  VALID_HOTKEY_RE,
  FFMPEG_DOWNLOAD_URL
};
