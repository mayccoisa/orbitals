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
    assert.equal(st.recordFps, 60);
    await rec.saveConfig({ recordFps: 30 });
    await rec.saveConfig({ recordFps: 120 });
    assert.equal(rec.getState().recordFps, 30);
    const reopened = createVideoRecorder({ dataDir: tmp });
    assert.equal(reopened.getState().recordFps, 30);
    reopened.dispose();

    const res = await rec.saveReplayClip({ gameName: 'Halo' });
    assert.equal(res.ok, false);
    assert.ok(typeof res.error === 'string' && res.error.length > 0);

    await rec.toggleReplayBuffer({ enabled: false });
    rec.dispose();
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
});

test('achievements: cleanSettings valida toastSoundPack, capturas automáticas e som por troféu', () => {
  const def = cleanSettings({});
  assert.equal(def.toastSoundPack, 'xbox');
  assert.equal(def.toastStyle, 'card');
  assert.equal(def.toastRarityPos, 'right');
  assert.equal(def.toastHeader, true);
  assert.equal(def.toastTimeBar, true);
  assert.equal(def.screenshotOnAchievement, false);
  assert.equal(def.clipOnAchievement, false);
  assert.deepEqual(def.trophySounds, {});
  assert.equal('tierStyles' in def, false);

  const cleaned = cleanSettings({
    toastStyle: 'glass',
    toastSoundPack: 'orbital',
    toastRarityPos: 'under',
    toastTimeBar: false,
    screenshotOnAchievement: true,
    clipOnAchievement: true,
    trophySounds: { gold: 'bsfile:///C:/sounds/ouro.wav', silver: 'https://evil.test/a.mp3', unknown: 'bsfile:///x.wav' }
  });
  assert.equal(cleaned.toastStyle, 'glass');
  assert.equal(cleaned.toastSoundPack, 'orbital');
  assert.equal(cleaned.toastRarityPos, 'under');
  assert.equal(cleaned.toastTimeBar, false);
  assert.equal(cleaned.screenshotOnAchievement, true);
  assert.equal(cleaned.clipOnAchievement, true);
  assert.deepEqual(cleaned.trophySounds, { gold: 'bsfile:///C:/sounds/ouro.wav' });
});

test('achievements: cleanSettings migra o estilo playnite, toastRarity e os sons das cinco faixas antigas', () => {
  const migrated = cleanSettings({
    toastStyle: 'playnite',
    toastRarity: false,
    tierStyles: {
      common: { customSound: 'bsfile:///C:/s/comum.wav' },
      uncommon: { accent: '#38BDF8', style: 'xbox', customSound: 'bsfile:///C:/s/incomum.wav' },
      rare: { customSound: 'bsfile:///C:/s/rara.wav' },
      ultra: { customSound: 'bsfile:///C:/s/ultra.wav' },
      complete: { customSound: 'https://evil.test/a.mp3' }
    }
  });
  assert.equal(migrated.toastStyle, 'card');
  assert.equal(migrated.toastRarityPos, 'hidden');
  assert.deepEqual(migrated.trophySounds, {
    bronze: 'bsfile:///C:/s/comum.wav',
    silver: 'bsfile:///C:/s/incomum.wav',
    gold: 'bsfile:///C:/s/rara.wav'
  });
  // O som novo ganha do migrado; e o salvo já limpo não volta a migrar.
  const both = cleanSettings({ trophySounds: { gold: 'bsfile:///C:/s/novo.wav' }, tierStyles: { rare: { customSound: 'bsfile:///C:/s/rara.wav' } } });
  assert.equal(both.trophySounds.gold, 'bsfile:///C:/s/novo.wav');
  assert.equal(cleanSettings({ ...migrated }).toastRarityPos, 'hidden');
});

test('achievement-toast: payload leva o troféu pela regra do app e a platina usa o jogo', () => {
  const { buildToastPayload, toastWindowSize } = require('../../main/fork/achievement-toast.js');
  const unlock = r => buildToastPayload({ type: 'unlock', game: { title: 'Jogo' }, achievement: { name: 'A', rarity: r }, settings: {} });
  assert.equal(unlock(61).trophy, 'bronze');
  assert.equal(unlock(24.7).trophy, 'silver');
  assert.equal(unlock(8.4).trophy, 'gold');
  assert.equal(buildToastPayload({ type: 'unlock', game: {}, achievement: { name: 'B', points: 50 }, settings: {} }).trophy, 'gold');
  const plat = buildToastPayload({ type: 'complete', game: { title: 'Jogo', total: 48, cover: 'bsfile:///c.jpg' }, settings: {} });
  assert.equal(plat.trophy, 'platinum');
  assert.equal(plat.total, 48);
  assert.equal(plat.icon, 'bsfile:///c.jpg');
  assert.ok(toastWindowSize('compact').width < toastWindowSize('card').width);
  // aviso do dia a dia é menor que o da conquista em qualquer estilo; a conquista não muda
  for (const s of ['card', 'xbox', 'glass']) for (const tipo of ['friend', 'notification', 'session-summary']) assert.ok(toastWindowSize(s, tipo).width < 430 && toastWindowSize(s, tipo).height < toastWindowSize(s).height, s + ' ' + tipo);
  assert.deepEqual(toastWindowSize('glass', 'unlock'), toastWindowSize('glass'));
  // empilhados: o de cima começa depois do fim do cartão de baixo, seja qual for a mistura (alturas medidas nos prints)
  const { stepOf, stackShift } = require('../../main/fork/achievement-toast.js');
  const cartao = { unlock: 124, friend: 80, notification: 100 }, margem = 12;
  for (const a of Object.keys(cartao)) for (const b of Object.keys(cartao)) {
    const slots = [a, b].map(tipo => ({ step: stepOf(toastWindowSize('glass', tipo).height) }));
    assert.ok(stackShift(slots, 1, 0) + margem >= margem + cartao[a] + 2, a + ' com ' + b + ' em cima');
  }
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
  assert.ok(homeSrc.includes('Salvar últimos 30 s'));
  assert.ok(homeSrc.includes('Buffer de 30 s'));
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
