'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const showcase = require('../../renderer/fork/theme/console-plat-showcase.js');

test('console-plat-showcase: flattenPlatforms preserva apenas as plataformas existentes sem criar novas', () => {
  const groups = [
    { id: 'all', items: [{ id: 'all', name: 'Todos os jogos', isVirtualAll: true, games: [{ id: 'g1' }] }] },
    { id: 'pc', items: [{ id: 'steam', name: 'Steam', games: [{ id: 'g1' }] }, { id: 'local', name: 'Jogos Locais', games: [] }] },
    { id: 'emu', items: [{ id: 'ps2', name: 'PlayStation 2', games: [{ id: 'g2' }] }] }
  ];
  const flat = showcase.flattenPlatforms(groups);
  assert.deepEqual(flat.map(p => p.id), ['steam', 'ps2', 'local', 'all']);
});

test('console-plat-showcase: platformSummary calcula total, horas, mais jogado e últimos jogos', () => {
  const now = Date.UTC(2026, 11, 6, 18, 0, 0);
  const twoDaysAgo = now - 2 * 86400000;
  const fiveDaysAgo = now - 5 * 86400000;
  const plat = {
    id: 'ps2',
    name: 'PlayStation 2',
    games: [
      { id: 'g1', title: 'Shadow of the Colossus' },
      { id: 'g2', title: 'Resident Evil 4' },
      { id: 'g3', title: 'God of War', installed: false },
      { id: 'rnd', title: 'Aleatório', kind: 'random' }
    ]
  };
  const stats = {
    g1: { totalSec: 36000, lastMs: fiveDaysAgo },
    g2: { totalSec: 18000, lastMs: twoDaysAgo }
  };
  const sum = showcase.platformSummary(plat, stats, sec => sec ? `${Math.round(sec / 3600)} h` : '', now);
  assert.equal(sum.totalGames, 3);
  assert.equal(sum.installedCount, 2);
  assert.equal(sum.playedCount, 2);
  assert.equal(sum.totalSec, 54000);
  assert.equal(sum.totalHoursLabel, '15 h');
  assert.equal(sum.lastGame.id, 'g2');
  assert.equal(sum.mostPlayedGame.id, 'g1');
  assert.equal(sum.mostPlayedLabel, 'Shadow of the Colossus (10 h)');
  assert.deepEqual(sum.recentGames.map(g => g.id), ['g2', 'g1', 'g3']);
});

test('console-plat-showcase: backdropUrlOf prioriza hero do último jogo jogado', () => {
  const recent = [
    { id: 'g2', title: 'RE4', art: { hero: 'bsfile://re4-hero.jpg', front: 'bsfile://re4-front.jpg' } },
    { id: 'g1', title: 'SotC', art: { front: 'bsfile://sotc.jpg' } }
  ];
  assert.equal(showcase.backdropUrlOf({ id: 'ps2' }, recent, g => g.art.front, {}), 'bsfile://re4-hero.jpg');
  assert.equal(showcase.backdropUrlOf({ id: 'ps2' }, [], null, { cardArt: 'bsfile://ps2.jpg' }), 'bsfile://ps2.jpg');
});

test('console-plat-showcase: renderHtml gera fita esquerda->direita, métricas com ícones, Mais jogado e mini-capas sem ação paralela', () => {
  const groups = [
    {
      id: 'emu',
      items: [
        {
          id: 'ps2',
          name: 'PlayStation 2',
          games: [
            { id: 'g2', title: 'Resident Evil 4', art: { hero: 'bsfile://re4-hero.jpg', front: 'bsfile://re4.jpg' } },
            { id: 'g1', title: 'Shadow of the Colossus', art: { front: 'bsfile://sotc.jpg' } }
          ]
        }
      ]
    }
  ];
  const html = showcase.renderHtml({
    groups,
    firstId: 'ps2',
    activeId: 'ps2',
    stats: { g2: { totalSec: 36000, lastMs: Date.now() - 3600000 } },
    sec30: { ps2: 7200 },
    ctx: {},
    metaOf: () => ({ cardBg: '#12151c' }),
    nameOf: p => p.name,
    fmtHours: sec => (sec ? `${Math.round(sec / 3600)} h` : ''),
    coverOf: g => g.art && g.art.front,
    realArtOf: g => g.art && g.art.front,
    platCardVisual: p => `<span>${p.name}</span>`,
    spineCount: p => ({ c: { installed: p.games.length }, txt: `${p.games.length} jogos` }),
    platLogoOf: () => '',
    ico: name => `<svg data-ico="${name}"></svg>`
  });
  assert.match(html, /class="fkps"/);
  assert.match(html, /data-plat="ps2"/);
  assert.match(html, /fkps-open-bar[^>]*>Abrir</);
  assert.match(html, /data-ico="game"/);
  assert.match(html, /data-ico="clock"/);
  assert.match(html, /data-ico="trophy"/);
  assert.match(html, /Mais jogado/);
  assert.match(html, /Resident Evil 4 \(10 h\)/);
  assert.match(html, /Últimos jogados/);
  assert.match(html, /class="fkps-mini-cover"/);
  assert.doesNotMatch(html, /data-ps-gi=/);
  assert.doesNotMatch(html, /data-plat-open=/);
});
