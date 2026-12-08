'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const GA = require(path.join(root, 'renderer', 'fork', 'guide', 'guide-ach.js'));

test('tierOf classifica por raridade, grau explicito e fallback de pontos', () => {
  assert.equal(GA.tierOf({ grade: 'Platinum' }), 'platinum');
  assert.equal(GA.tierOf({ rarity: 4.5 }), 'gold');
  assert.equal(GA.tierOf({ rarity: 16.5 }), 'silver');
  assert.equal(GA.tierOf({ rarity: 48.5 }), 'bronze');
  assert.equal(GA.tierOf({ points: 50 }), 'gold');
  assert.equal(GA.tierOf({ points: 25 }), 'silver');
  assert.equal(GA.tierOf({ points: 10 }), 'bronze');
});

test('summarize calcula progresso, contagem por tier e platina em 100%', () => {
  const partial = GA.summarize({
    total: 4,
    achievements: [
      { earned: true, rarity: 5 },
      { earned: true, rarity: 20 },
      { earned: false, rarity: 50 },
      { earned: false, rarity: 80 }
    ]
  });
  assert.equal(partial.earned, 2);
  assert.equal(partial.total, 4);
  assert.equal(partial.percent, 50);
  assert.deepEqual(partial.tiers, { platinum: 0, gold: 1, silver: 1, bronze: 0 });

  const complete = GA.summarize({
    total: 2,
    achievements: [
      { earned: true, rarity: 5 },
      { earned: true, rarity: 45 }
    ]
  });
  assert.equal(complete.percent, 100);
  assert.equal(complete.tiers.platinum, 1);
});

test('filterAndSort filtra Todas/Conquistadas/Pendentes e ordena por raridade e pontos', () => {
  const list = [
    { title: 'A', earned: false, rarity: 40, points: 10 },
    { title: 'B', earned: true, rarity: 5, points: 50, date: '2026-11-10' },
    { title: 'C', earned: true, rarity: 25, points: 20, date: '2026-11-15' }
  ];

  assert.deepEqual(GA.filterAndSort(list, 'all', 'order').map(a => a.title), ['C', 'B', 'A']);
  assert.deepEqual(GA.filterAndSort(list, 'got', 'order').map(a => a.title), ['C', 'B']);
  assert.deepEqual(GA.filterAndSort(list, 'locked', 'order').map(a => a.title), ['A']);
  assert.deepEqual(GA.filterAndSort(list, 'all', 'rarity').map(a => a.title), ['B', 'C', 'A']);
  assert.deepEqual(GA.filterAndSort(list, 'all', 'points').map(a => a.title), ['B', 'C', 'A']);
});

test('findAchievementCapture casa print por nome ou janela de tempo e ignora bloqueadas', () => {
  const unlockedAt = Date.parse('2026-11-15T19:42:00Z');
  const captures = [
    { fileName: 'castlevania_narciso.png', gameName: 'Castlevania', type: 'image', thumbUrl: 'bsfile://a.png', at: unlockedAt - 500000 },
    { fileName: 'shot_1942.png', gameName: 'Castlevania', type: 'image', thumbUrl: 'bsfile://b.png', at: unlockedAt + 15000 },
    { fileName: 'clip.mp4', gameName: 'Castlevania', type: 'video', thumbUrl: 'bsfile://c.mp4', at: unlockedAt }
  ];

  assert.equal(
    GA.findAchievementCapture({ title: 'Narciso', earned: true, date: '2026-11-15T19:42:00Z' }, 'Castlevania', captures)?.thumbUrl,
    'bsfile://a.png'
  );
  assert.equal(
    GA.findAchievementCapture({ title: 'Madera de leyenda', earned: true, date: '2026-11-15T19:42:00Z' }, 'Castlevania', captures)?.thumbUrl,
    'bsfile://b.png'
  );
  assert.equal(
    GA.findAchievementCapture({ title: 'Narciso', earned: false }, 'Castlevania', captures),
    null
  );
});

test('home.html carrega guide-ach.js antes de home.js e preload-home expõe openAchSearch', () => {
  const html = fs.readFileSync(path.join(root, 'renderer', 'home.html'), 'utf8');
  const idxHelper = html.indexOf('fork/guide/guide-ach.js');
  const idxHome = html.indexOf('home.js');
  assert.ok(idxHelper > 0 && idxHome > idxHelper, 'guide-ach.js deve carregar antes de home.js');

  const preload = fs.readFileSync(path.join(root, 'preload-home.js'), 'utf8');
  assert.match(preload, /openAchSearch:.*guide:openAchSearch/);
});
