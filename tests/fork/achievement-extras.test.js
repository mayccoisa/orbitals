'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { hunterLevel, uniqueGames, createEnricher } = require('../../main/fork/achievement-extras');
const { createAchievementsManager } = require('../../main/fork/achievements');

const ach = (id, unlocked, extra = {}) => ({ id, name: id, unlocked, unlockedAt: null, rarity: null, icon: '', ...extra });
const game = (provider, id, achievements, title = 'Jogo') => ({ key: `${provider}:${id}`, provider, providerGameId: id, title, total: achievements.length, achievements });

test('nível de caçador: soma os pontos, sobe no limite exato e aguenta entrada ruim', () => {
  assert.deepEqual(hunterLevel({}), { level: 1, points: 0, into: 0, need: 60, percent: 0 });
  assert.equal(hunterLevel({ bronze: 3 }).level, 1);
  assert.deepEqual(hunterLevel({ bronze: 4 }), { level: 2, points: 60, into: 0, need: 60, percent: 0 });
  assert.equal(hunterLevel({ platinum: 1, gold: 1, silver: 1, bronze: 1 }).points, 435);
  assert.equal(hunterLevel({ bronze: -5, gold: 'x' }).points, 0);
  const high = hunterLevel({ bronze: 396 }); // 5940 = 99 níveis de 60
  assert.deepEqual([high.level, high.into, high.need], [100, 0, 90]);
  assert.equal(hunterLevel({ bronze: 996 }).need, 450); // nível 200
  const top = hunterLevel({ platinum: 1e7 });
  assert.deepEqual([top.level, top.percent, top.need], [999, 100, 0]);
});

test('o mesmo jogo na Steam e no histórico conta uma vez, e jogos de outras fontes nunca se juntam', () => {
  const steam = game('Steam', '10', [ach('A', true), ach('B', false)]);
  const local = game('Local', '10', [ach('A', true), ach('B', true)]);
  const ps3 = game('RPCS3', '10', [ach('A', true)]);
  assert.deepEqual(uniqueGames([steam, local, ps3]), [local, ps3]);
  local.achievements[1].unlocked = false;
  assert.deepEqual(uniqueGames([local, steam, ps3]), [steam, ps3]);
});

test('preenchimento: ícone do esquema, raridade do irmão sem rede e o resto pela API', async () => {
  const list = [
    game('Steam', '10', [ach('A', true), ach('B', false, { icon: 'https://x/keep.jpg' })]),
    game('Local', '10', [ach('a', true, { rarity: 4 }), ach('B', false, { rarity: 50 })]),
    game('Steam', '20', [ach('C', true)]), game('RPCS3', '30', [ach('D', true)])
  ];
  const asked = []; let saves = 0;
  const e = createEnricher({ getGames: () => list, readIcons: async ids => ({ 10: { a: 'https://x/a.jpg', b: 'https://x/b.jpg' }, asked: ids }), gapMs: 0,
    fetchRarity: async id => { asked.push(id); return new Map([['c', 12.5]]); }, save: async () => { saves++; } });
  const r = await e.run();
  assert.equal(list[0].achievements[0].icon, 'https://x/a.jpg');
  assert.equal(list[0].achievements[1].icon, 'https://x/keep.jpg');
  assert.equal(list[0].achievements[0].rarity, 4);
  assert.equal(list[2].achievements[0].rarity, 12.5);
  assert.deepEqual(asked, ['20'], 'só o jogo sem raridade vai à rede');
  assert.equal(list[3].achievements[0].rarity, null);
  assert.deepEqual(r, { icons: 3, rarity: 3 });
  assert.equal(saves, 2);
  await e.run();
  assert.deepEqual(asked, ['20'], 'não pergunta de novo');
});

test('preenchimento: para com jogo aberto e desiste na terceira falha de rede, sem marcar como consultado', async () => {
  const list = ['1', '2', '3', '4', '5'].map(id => game('Steam', id, [ach('A', true, { icon: 'x' })]));
  let calls = 0, busy = false;
  const make = fetchRarity => createEnricher({ getGames: () => list, readIcons: async () => ({}), isBusy: () => busy, gapMs: 0, fetchRarity, save: async () => {} });
  await make(async () => { calls++; throw new Error('sem rede'); }).run();
  assert.equal(calls, 3);
  assert.ok(list.every(g => !g.rarityAt));
  calls = 0;
  await make(async () => { calls++; busy = true; return new Map(); }).run();
  assert.equal(calls, 1);
});

test('list(): o resumo traz o nível, soma o repetido uma vez e o filtro por fonte continua mostrando o histórico', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-extras-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify({ games: [
    game('Steam', '10', [ach('A', true), ach('B', false)]), game('Local', '10', [ach('A', true), ach('B', false)])] }));
  const m = createAchievementsManager({ dataDir: dir });
  const all = await m.list();
  assert.deepEqual([all.summary.games, all.summary.earned, all.count], [1, 1, 1]);
  assert.equal(all.items[0].provider, 'Steam');
  assert.equal(all.summary.level.points, 15);
  assert.equal((await m.list({ provider: 'Local' })).count, 1);
  assert.ok(await m.game('Local:10'), 'o registro do histórico continua acessível');
});

test('Guia rápido: jogo de PC usa as conquistas do app, com ícone, data e segredo guardado', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-guia-ach-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const icon = 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/7/' + 'a'.repeat(40) + '.jpg';
  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify({ games: [game('Steam', '7', [
    ach('A', true, { unlockedAt: 1766000000000, rarity: 4.5, icon }), ach('B', false, { hidden: true, description: 'final do jogo' })], 'Ateliê')] }));
  const m = createAchievementsManager({ dataDir: dir });
  const homeach = require('../../main/homeach');
  homeach.init({ fork: g => m.guideList(g) });
  const meta = { systemId: 'pc', title: 'Ateliê' };
  assert.equal((await homeach.available(meta, {})).on, true);
  const list = await homeach.list(meta, false, {});
  assert.deepEqual([list.total, list.earned, list.achievements.length], [2, 1, 2]);
  assert.match(list.achievements[0].badge, /^https:\/\/.*a{40}\.jpg$/);
  assert.match(list.achievements[0].date, /^2025-12-17T/);
  assert.equal(list.achievements[0].rarity, 4.5);
  assert.equal(list.achievements[1].title, 'Conquista secreta');
  assert.ok(!/final/.test(JSON.stringify(list.achievements[1])));
  assert.equal((await homeach.available({ systemId: 'pc', title: 'Outro' }, {})).on, false);
  assert.equal((await homeach.available({ systemId: 'media', title: 'Ateliê' }, {})).on, false);
});
