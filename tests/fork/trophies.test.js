'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../renderer/fork/achievements/trophies');

test('ícone da plataforma: lojas pelo nome, consoles pela estante e histórico sem par como PC local', () => {
  assert.equal(T.logoIdOf({ provider: 'Steam' }), 'steam');
  assert.equal(T.logoIdOf({ provider: 'Xbox' }), 'xboxpc');
  assert.equal(T.logoIdOf({ provider: 'RetroAchievements', shelfId: 'ps2' }), 'ps2');
  assert.equal(T.logoIdOf({ provider: 'RetroAchievements' }), 'pc');
  assert.equal(T.logoIdOf({ provider: 'Local', shelfId: 'epic' }), 'epic');
  assert.equal(T.logoIdOf({ provider: 'Local' }), 'local');
  assert.match(T.platformHtml({ provider: 'Steam' }, id => `fork/logos/${id}.png`), /src="fork\/logos\/steam\.png" alt="Steam"/);
  assert.equal(T.platformHtml({ provider: '<b>' }, () => ''), '&lt;b&gt;');
});

test('vitrine e nível: quatro troféus, zero apagado, números e barra', () => {
  const html = T.cabinetHtml({ platinum: 4, gold: 26, silver: 0, bronze: 1200 });
  assert.equal((html.match(/data-trophy=/g) || []).length, 4);
  assert.match(html, /is-silver is-zero/);
  assert.match(html, />1\.200</);
  const lv = T.levelHtml({ level: 220, points: 24285, into: 345, need: 450, percent: 76 });
  assert.match(lv, /<b>220<\/b>/);
  assert.match(lv, /width:76%/);
  assert.equal(T.levelHtml(null), '');
  assert.deepEqual([1, 100, 300, 600].map(T.levelTier), ['bronze', 'silver', 'gold', 'platinum']);
});
