'use strict';
// [FORK] Testes das telas dedicadas de Capturas e Cofre de saves (Memory Card) no Tema Console.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const capturesMod = require('../../renderer/fork/theme/console-captures.js');
const savesMod = require('../../renderer/fork/theme/console-saves.js');

test('Capturas Console: fmtBytes e fmtDateTime formatam em pt-BR sem quebrar em valores extremos', () => {
  assert.equal(capturesMod.fmtBytes(512), '512 B');
  assert.equal(capturesMod.fmtBytes(2048), '2,0 KB');
  assert.equal(capturesMod.fmtBytes(5.4 * 1048576), '5,4 MB');
  assert.equal(capturesMod.fmtDateTime(0), '');
  const dt = capturesMod.fmtDateTime(new Date(2026, 10, 24, 20, 30).getTime());
  assert.equal(dt, '24/11/26 · 20:30');
});

test('Capturas Console: sortItems ordena por mais recentes, mais antigos, maior tamanho e nome', () => {
  const list = [
    { game: 'Phantom Blade Zero', mtimeMs: 200, sizeBytes: 500 },
    { game: 'Dressmaker', mtimeMs: 300, sizeBytes: 100 },
    { game: 'Alan Wake 2', mtimeMs: 100, sizeBytes: 900 }
  ];
  assert.deepEqual(capturesMod.sortItems(list, 'newest').map(x => x.game), ['Dressmaker', 'Phantom Blade Zero', 'Alan Wake 2']);
  assert.deepEqual(capturesMod.sortItems(list, 'oldest').map(x => x.game), ['Alan Wake 2', 'Phantom Blade Zero', 'Dressmaker']);
  assert.deepEqual(capturesMod.sortItems(list, 'size').map(x => x.game), ['Alan Wake 2', 'Phantom Blade Zero', 'Dressmaker']);
  assert.deepEqual(capturesMod.sortItems(list, 'name').map(x => x.game), ['Alan Wake 2', 'Dressmaker', 'Phantom Blade Zero']);
});

test('Capturas Console: resolvePlatformId encontra match exato e por prefixo/inclusão', () => {
  const map = new Map([
    ['phantom blade zero', { id: 'ps5' }],
    ['dressmaker', { id: 'steam' }]
  ]);
  assert.equal(capturesMod.resolvePlatformId(map, 'Phantom Blade Zero'), 'ps5');
  assert.equal(capturesMod.resolvePlatformId(map, 'Dressmaker Demo'), 'steam');
  assert.equal(capturesMod.resolvePlatformId(map, 'Desconhecido'), 'pc');
});

test('Cofre de saves Console: classifyCardKind, filterCards e computeSegments', () => {
  assert.equal(savesMod.classifyCardKind({ id: 'pc:steam_123', systemId: 'pc' }), 'steam');
  assert.equal(savesMod.classifyCardKind({ id: 'emu:ps2', systemId: 'ps2' }), 'emulator');
  assert.equal(savesMod.classifyCardKind({ id: 'local:hollow', systemId: 'local' }), 'nonsteam');

  const cards = [
    { id: '1', title: 'Shadow of the Colossus', cardKind: 'emulator' },
    { id: '2', title: 'Elden Ring', cardKind: 'steam' },
    { id: '3', title: 'Hollow Knight', cardKind: 'nonsteam' }
  ];
  assert.equal(savesMod.filterCards(cards, 'all', '').length, 3);
  assert.deepEqual(savesMod.filterCards(cards, 'emulator', '').map(x => x.id), ['1']);
  assert.deepEqual(savesMod.filterCards(cards, 'all', 'elden').map(x => x.id), ['2']);

  assert.equal(savesMod.computeSegments(0, 12), 0);
  const segs = savesMod.computeSegments(24 * 1024 * 1024, 12);
  assert.ok(segs >= 1 && segs <= 12);
});

test('Wiring Console: manager.js e console.js registram console-captures e console-saves sem quebrar o Tema Padrão', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const managerSrc = fs.readFileSync(path.join(rootDir, 'renderer/fork/layouts/manager.js'), 'utf8');
  const consoleSrc = fs.readFileSync(path.join(rootDir, 'renderer/fork/theme/console.js'), 'utf8');

  assert.match(managerSrc, /console-captures\.css/);
  assert.match(managerSrc, /console-captures\.js/);
  assert.match(managerSrc, /console-saves\.css/);
  assert.match(managerSrc, /console-saves\.js/);

  assert.match(consoleSrc, /FORK_CONSOLE_CAPTURES/);
  assert.match(consoleSrc, /FORK_CONSOLE_SAVES/);
});
