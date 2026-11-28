'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createVideoRecorder, findFfmpegExecutable, isAllowedFfmpegUrl, buildReplayBufferArgs, selectReplaySegments } = require('../../main/fork/video-recorder.js');
const { cleanSettings } = require('../../main/fork/achievements.js');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('video-recorder: buildReplayBufferArgs gera argumentos de segmento rotativo 30s (NVENC e libx264)', () => {
  const dir = 'C:\\temp\\replay';
  const nvenc = buildReplayBufferArgs({ dir, fps: 30, encoder: 'h264_nvenc', segmentSec: 5, wrap: 8 });
  assert.ok(nvenc.includes('-f') && nvenc.includes('segment'));
  assert.ok(nvenc.includes('-segment_time') && nvenc.includes('5'));
  assert.ok(nvenc.includes('-segment_wrap') && nvenc.includes('8'));
  assert.ok(nvenc.includes('h264_nvenc'));
  assert.ok(nvenc.includes(path.join(dir, 'seg_%03d.ts')));

  const x264 = buildReplayBufferArgs({ dir, fps: 10, encoder: 'libx264', segmentSec: 1, wrap: 2 });
  assert.ok(x264.includes('libx264'));
  assert.ok(x264.includes('20'), 'fps mínimo deve ser 20');
  assert.ok(x264.includes('4'), 'wrap mínimo deve ser 4');
});

test('video-recorder: selectReplaySegments filtra .ts válidos, ordena por tempo e aplica janela de 30s', () => {
  const now = 100000;
  const entries = [
    { path: 'bad.txt', mtimeMs: 99000, size: 50000 },
    { path: 'tiny.ts', mtimeMs: 99500, size: 512 },
    { path: 'old.ts', mtimeMs: 40000, size: 40000 },
    { path: 'seg_002.ts', mtimeMs: 95000, size: 45000 },
    { path: 'seg_000.ts', mtimeMs: 85000, size: 42000 },
    { path: 'seg_001.ts', mtimeMs: 90000, size: 43000 }
  ];
  assert.deepEqual(selectReplaySegments(entries, 36000, now, 1), ['seg_000.ts', 'seg_001.ts', 'seg_002.ts']);

  const staleOnly = [
    { path: 'seg_000.ts', mtimeMs: 10000, size: 40000 },
    { path: 'seg_001.ts', mtimeMs: 20000, size: 41000 }
  ];
  assert.deepEqual(selectReplaySegments(staleOnly, 5000, now, 1), ['seg_001.ts']);
});

test('video-recorder: saveReplayClip falha graciosamente quando buffer está vazio e estado expõe replayEnabled/replayActive', async () => {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'orbitals-replay-'));
  try {
    const rec = createVideoRecorder({ dataDir: tmp, getOutputDir: () => path.join(tmp, 'out') });
    const st = rec.getState();
    assert.equal(st.replayEnabled, false);
    assert.equal(st.replayActive, false);

    const res = await rec.saveReplayClip({ gameName: 'Halo' });
    assert.equal(res.ok, false);
    assert.ok(typeof res.error === 'string' && res.error.length > 0);

    await rec.toggleReplayBuffer({ enabled: false });
    rec.dispose();
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
});

test('achievements: cleanSettings valida toastSoundPack, capturas automáticas e tierStyles por raridade', () => {
  const def = cleanSettings({});
  assert.equal(def.toastSoundPack, 'xbox');
  assert.equal(def.screenshotOnAchievement, false);
  assert.equal(def.clipOnAchievement, false);
  assert.deepEqual(def.tierStyles, {});

  const cleaned = cleanSettings({
    toastStyle: 'glass',
    toastSoundPack: 'orbital',
    screenshotOnAchievement: true,
    clipOnAchievement: true,
    tierStyles: {
      rare: { accent: '#38BDF8', style: 'xbox', customSound: 'bsfile:///C:/sounds/rare.wav' },
      ultra: { accent: 'invalid', style: 'neon', customSound: 'https://evil.test/a.mp3' },
      unknownTier: { accent: '#ffffff' }
    }
  });

  assert.equal(cleaned.toastStyle, 'glass');
  assert.equal(cleaned.toastSoundPack, 'orbital');
  assert.equal(cleaned.screenshotOnAchievement, true);
  assert.equal(cleaned.clipOnAchievement, true);
  assert.deepEqual(cleaned.tierStyles.rare, {
    accent: '#38BDF8',
    style: 'xbox',
    customSound: 'bsfile:///C:/sounds/rare.wav'
  });
  assert.equal(cleaned.tierStyles.ultra, undefined);
  assert.equal(cleaned.tierStyles.unknownTier, undefined);
});

test('toast AlwaysOnTop & Xbox navigation voice wiring', () => {
  const toastMain = read('main/fork/achievement-toast.js');
  assert.ok(toastMain.includes('visibleOnFullScreen: true'));
  assert.ok(toastMain.includes('isMinimized'));
  assert.ok(toastMain.includes('moveTop'));

  const soundSrc = read('renderer/sound.js');
  assert.match(soundSrc, /\bxbox:\s*\{/);

  const settingsSrc = read('renderer/settings.js');
  assert.ok(settingsSrc.includes('["xbox","Console (Xbox)"]'));

  const homeSrc = read('renderer/home.js');
  assert.ok(homeSrc.includes('Salvar últimos 30s'));
  assert.ok(homeSrc.includes('Buffer 30s'));
  assert.ok(!homeSrc.includes('cap-ach-shot'), 'toggles de configuração não devem poluir a aba Capturas do Guia');
  assert.ok(!homeSrc.includes('cap-ach-clip'), 'toggles de configuração não devem poluir a aba Capturas do Guia');
  assert.ok(!homeSrc.includes('Instalar FFmpeg'), 'Guia não deve pedir ao usuário para instalar FFmpeg');
  assert.ok(!homeSrc.includes("activeTab === 'appearance'"), 'aba Visual e Tema deve ter sido removida');
  assert.ok(homeSrc.includes("addSharedTopControls('vol-home', true)"));
  assert.ok(homeSrc.includes("addSharedTopControls('vol-home-shelf', true)"));
  assert.ok(homeSrc.includes("id: 'fs-settings-btn'"));
});

test('video-recorder: isAllowedFfmpegUrl e findFfmpegExecutable suportam binário embutido em appRoot/tools', async () => {
  assert.equal(isAllowedFfmpegUrl('https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'), true);
  assert.equal(isAllowedFfmpegUrl('https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg.zip'), true);
  assert.equal(isAllowedFfmpegUrl('http://www.gyan.dev/ffmpeg.zip'), false);
  assert.equal(isAllowedFfmpegUrl('https://evil.example/ffmpeg.zip'), false);

  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'orbitals-ffmpeg-root-'));
  try {
    const toolsDir = path.join(tmp, 'tools');
    await fsp.mkdir(toolsDir, { recursive: true });
    const fakeExe = path.join(toolsDir, 'ffmpeg.exe');
    await fsp.writeFile(fakeExe, 'MZ');
    assert.equal(findFfmpegExecutable('', tmp), fakeExe);
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
});
