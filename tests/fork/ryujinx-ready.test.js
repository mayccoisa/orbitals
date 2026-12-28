'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isRyujinxExe, classifyLogChunk, watchRyujinxBoot } = require('../../main/fork/ryujinx-ready');

test('ryujinx-ready: reconhece executável do Ryujinx/Ryubing e classifica eventos do log', () => {
  assert.equal(isRyujinxExe('G:\\Switch\\Ryujinx.cmd'), true);
  assert.equal(isRyujinxExe('G:\\Switch\\Ryujinx.exe'), true);
  assert.equal(isRyujinxExe('C:\\Emus\\Ryubing.exe'), true);
  assert.equal(isRyujinxExe('G:\\Switch\\Eden\\eden.exe'), false);
  assert.equal(isRyujinxExe('G:\\GC\\Dolphin.exe'), false);

  const evs = classifyLogChunk([
    '00:00:14.732 |I| GPU.MainThread Gpu LoadShaders: Loading 2960 shaders from the cache...',
    '00:00:42.225 |I| GPU.MainThread Gpu LoadShaders: Shader cache loaded.',
    '00:00:45.163 |I| AudioRendererManager.Worker AudioRenderer SendCommands: Starting audio renderer'
  ].join('\n'));
  assert.deepEqual(evs, [
    { kind: 'shaders-loading', count: 2960 },
    { kind: 'shaders-loaded' },
    { kind: 'game-ready' }
  ]);
});

test('ryujinx-ready: envia feedback de preparo e só libera a tela quando o jogo inicia', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ryu-'));
  try {
    const logsDir = path.join(dir, 'Logs');
    fs.mkdirSync(logsDir, { recursive: true });
    const statuses = [];
    let readyReason = '';

    const w = watchRyujinxBoot({
      logsDir,
      startedAt: Date.now(),
      pollMs: 25,
      maxWaitMs: 3000,
      shaderGraceMs: 400,
      onStatus: msg => statuses.push(msg),
      onReady: r => { readyReason = r; }
    });

    assert.equal(statuses[0], 'Preparando o jogo no Ryujinx…');
    const logFile = path.join(logsDir, 'Ryujinx_test.log');
    fs.writeFileSync(logFile, '00:00:14.732 |I| GPU.MainThread Gpu LoadShaders: Loading 2960 shaders from the cache...\n');
    await new Promise(r => setTimeout(r, 70));
    assert.equal(readyReason, '', 'ainda carregando shaders: não pode liberar a capa');
    assert.ok(statuses.some(s => s.includes('2960 shaders')));

    fs.appendFileSync(logFile, '00:00:42.225 |I| GPU.MainThread Gpu LoadShaders: Shader cache loaded.\n');
    await new Promise(r => setTimeout(r, 70));
    assert.ok(statuses.some(s => s.includes('Shaders prontos')));

    fs.appendFileSync(logFile, '00:00:45.163 |I| AudioRendererManager.Worker AudioRenderer SendCommands: Starting audio renderer\n');
    await new Promise(r => setTimeout(r, 80));
    assert.equal(readyReason, 'audio-renderer');
    w.stop();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ryujinx-ready: timeout de segurança libera a capa se não houver log', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ryu-to-'));
  try {
    let reason = '';
    const w = watchRyujinxBoot({
      logsDir: dir,
      pollMs: 20,
      maxWaitMs: 80,
      onReady: r => { reason = r; }
    });
    await new Promise(r => setTimeout(r, 140));
    assert.equal(reason, 'timeout');
    w.stop();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
