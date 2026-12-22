'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { createAchievementsManager } = require('../../main/fork/achievements');
const { createIconCache, createFileWatcher, fetchRarity } = require('../../main/fork/steam-achievement-watch');
const { steamIcon } = require('../../main/fork/achievements-worker');
const { enqueueToast, pickSound, toastSeconds } = require('../../main/fork/achievement-toast');

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(20); } return false; }
function binary(object) {
  const parts = [];
  for (const [key, value] of Object.entries(object)) {
    const type = typeof value === 'object' ? 0 : typeof value === 'number' ? 2 : 1;
    parts.push(Buffer.from([type]), Buffer.from(key + '\0'));
    if (type === 0) parts.push(binary(value));
    else if (type === 1) parts.push(Buffer.from(value + '\0'));
    else { const n = Buffer.alloc(4); n.writeInt32LE(value); parts.push(n); }
  }
  parts.push(Buffer.from([8])); return Buffer.concat(parts);
}
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const ICON = 'e8c90b021cb85cc9ffa64b28bbd7b3849b0b7e22.jpg';
const now = () => Math.floor(Date.now() / 1000);

async function steamFixture(t, { schema = true, web = null, steamId = '76561197960265729' } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-ach-watch-'));
  const steam = path.join(dir, 'steam'), statsDir = path.join(steam, 'appcache', 'stats');
  await fs.mkdir(path.join(steam, 'config'), { recursive: true });
  await fs.mkdir(statsDir, { recursive: true });
  await fs.writeFile(path.join(steam, 'config', 'loginusers.vdf'), '"users" { "76561197960265729" { "MostRecent" "1" } }');
  const bit = name => ({ name, display: { name: { english: name }, desc: { english: 'd' }, icon: ICON } });
  const writeSchema = () => fs.writeFile(path.join(statsDir, 'UserGameStatsSchema_101.bin'), binary({ stats: { 1: { bits: { 0: bit('A'), 1: bit('B'), 2: bit('C') } } } }));
  const statsFile = path.join(statsDir, 'UserGameStats_1_101.bin');
  // times: { bit: segundos }
  const writeStats = times => fs.writeFile(statsFile, binary({ cache: { 1: { data: Object.keys(times).reduce((n, b) => n | (1 << b), 0), AchievementTimes: times } } }));
  if (schema) await writeSchema();
  const events = [];
  const manager = createAchievementsManager({
    dataDir: path.join(dir, 'data'), getSteamPath: () => steam, watchMs: 40, onEvent: e => events.push(e),
    getSteamCredentials: web ? () => ({ apiKey: 'k', steamId }) : null,
    fileUrl: f => 'bsfile:' + f,
    fetchImpl: async url => /steamstatic/.test(url) ? { ok: true, arrayBuffer: async () => JPG } : /GlobalAchievement/.test(url)
      ? { ok: true, json: async () => ({ achievementpercentages: { achievements: [{ name: 'a', percent: '74.0' }, { name: 'B', percent: '4.2' }] } }) }
      : { ok: !!web, json: async () => ({ playerstats: { achievements: web() } }) }
  });
  t.after(async () => { manager.stop(); await sleep(150); await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const names = type => events.filter(e => e.type === type).map(e => e.achievement ? e.achievement.id : type);
  return { manager, events, names, writeStats, writeSchema, statsFile };
}

test('sessão Steam: antigas entram caladas, a nova avisa logo, com ícone e raridade, uma vez só', async t => {
  const f = await steamFixture(t);
  await f.writeStats({ 0: 1795200000 });
  await f.manager.startSession('pc:steam-101');
  assert.deepEqual(f.names('unlock'), []);
  await sleep(200); // a raridade chega em segundo plano
  const t0 = Date.now();
  await f.writeStats({ 0: 1795200000, 1: now() });
  assert.ok(await until(() => f.names('unlock').length));
  assert.ok(Date.now() - t0 < 3000, 'o intervalo antigo era de 10 s');
  const { achievement } = f.events.find(e => e.type === 'unlock');
  assert.equal(achievement.id, 'B');
  assert.equal(achievement.rarity, 4.2);
  assert.ok(/^bsfile:.*steam-101-/.test(achievement.icon) && achievement.icon.endsWith(ICON), 'imagem do disco, não da rede');
  await f.writeStats({ 0: 1795200000, 1: now() });
  await sleep(300);
  assert.deepEqual(f.names('unlock'), ['B']);
  assert.equal((await f.manager.endSession()).unlocked, 1);
});

test('leva que fecha o jogo: avisa na ordem do desbloqueio e o 100% por último', async t => {
  const f = await steamFixture(t);
  await f.writeStats({});
  await f.manager.startSession('pc:steam-101');
  await f.writeStats({ 0: now() + 2, 1: now(), 2: now() + 1 });
  assert.ok(await until(() => f.names('complete').length));
  assert.deepEqual(f.events.filter(e => ['unlock', 'complete'].includes(e.type)).map(e => e.achievement ? e.achievement.id : 'complete'), ['B', 'C', 'A', 'complete']);
});

test('arquivo que só nasce com o jogo aberto: avisa a de agora e cala a antiga', async t => {
  const f = await steamFixture(t);
  await f.manager.startSession('pc:steam-101');
  await f.writeStats({ 0: 1795200000, 1: now() });
  assert.ok(await until(() => f.names('unlock').length));
  assert.deepEqual(f.names('unlock'), ['B']);
});

test('primeira vez que o jogo abre: a lista de conquistas chega depois e a sessão passa a acompanhar', async t => {
  const f = await steamFixture(t, { schema: false });
  await f.manager.startSession('pc:steam-101');
  await f.writeSchema();
  await f.writeStats({});
  await sleep(400);
  await f.writeStats({ 2: now() });
  assert.ok(await until(() => f.names('unlock').length));
  assert.deepEqual(f.names('unlock'), ['C']);
});

test('leitura no meio da escrita da Steam não perde a conquista', async t => {
  const f = await steamFixture(t);
  await f.writeStats({});
  await f.manager.startSession('pc:steam-101');
  await fs.writeFile(f.statsFile, Buffer.from([0, 99, 97]));
  await sleep(200);
  await f.writeStats({ 0: now() });
  assert.ok(await until(() => f.names('unlock').length));
});

test('abrir a página do jogo no meio da sessão não engole o aviso', async t => {
  const f = await steamFixture(t);
  await f.writeStats({});
  await f.manager.startSession('pc:steam-101');
  await f.writeStats({ 1: now() });
  await f.manager.refreshGame('pc:steam-101');
  assert.ok(await until(() => f.names('unlock').length));
  await sleep(200);
  assert.deepEqual(f.names('unlock'), ['B']);
});

test('sem arquivo local, a consulta online faz a base calada e o fim da sessão pega a nova', async t => {
  let list = [{ apiname: 'A', achieved: 1, unlocktime: 0 }];
  const f = await steamFixture(t, { web: () => list });
  await f.manager.startSession('pc:steam-101');
  assert.deepEqual(f.names('unlock'), []);
  list = [...list, { apiname: 'B', achieved: 1, unlocktime: now() }];
  const end = await f.manager.endSession();
  assert.deepEqual(f.names('unlock'), ['B']);
  assert.equal(end.unlocked, 1);
});

test('vigia: só lê quando o arquivo muda e tenta de novo quando a leitura falha', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-watch-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'x.bin');
  let reads = 0, ok = false;
  const w = createFileWatcher({ getFile: () => file, onChange: async () => { reads++; return ok; } });
  await w.check(); assert.equal(reads, 0, 'arquivo ausente');
  await fs.writeFile(file, 'a');
  assert.equal(await w.check(), false);
  ok = true;
  await w.check(); await w.check(); await w.check();
  assert.equal(reads, 2);
});

test('raridade: jogo inválido, resposta ruim e lista vazia não quebram', async () => {
  const res = body => async () => ({ ok: true, json: async () => body });
  assert.equal(await fetchRarity('../1', res({})), null);
  assert.equal(await fetchRarity('10', res({})), null);
  assert.equal(await fetchRarity('10', async () => ({ ok: false })), null);
  assert.equal((await fetchRarity('10', res({ achievementpercentages: { achievements: [{ name: 'X', percent: 'abc' }, null] } }))).size, 0);
});

test('ícones: tenta o segundo endereço, baixa uma vez só e recusa o que não é imagem da Steam', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-icons-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const calls = [];
  const c = createIconCache({ dir, fetchImpl: async url => { calls.push(url); return { ok: /cloudflare/.test(url), arrayBuffer: async () => JPG }; } });
  const url = steamIcon('440', ICON);
  assert.equal(await c.cached(url), '');
  const [a, b] = await Promise.all([c.get(url), c.get(url)]);
  assert.equal(a, b);
  assert.equal(await c.cached(url), a);
  await c.get(url);
  assert.equal(calls.length, 2);
  assert.equal(await c.get('https://mal.example/images/apps/1/' + ICON), '');
  assert.equal(await c.get('https://cdn.cloudflare.steamstatic.com/x/apps/1/../../a.jpg'), '');
  assert.equal(calls.length, 2);
  const html = createIconCache({ dir, fetchImpl: async () => ({ ok: true, arrayBuffer: async () => Buffer.from('<html>') }) });
  assert.equal(await html.get(steamIcon('441', ICON)), '');
});

test('ícone da Steam: aceita com e sem extensão, recusa o resto', () => {
  assert.ok(steamIcon('440', ICON).endsWith('/440/' + ICON));
  assert.ok(steamIcon('440', ICON.slice(0, -4)).endsWith('/440/' + ICON));
  for (const bad of ['../x.jpg', 'abc.svg', '', null, 'https://x/y.jpg']) assert.equal(steamIcon('440', bad), '');
});

test('fila do aviso: conquista antes de aviso comum, platina depois das conquistas e nunca descartada', () => {
  const q = [];
  for (const type of ['notification', 'unlock', 'complete', 'friend', 'unlock']) enqueueToast(q, { type });
  assert.deepEqual(q.map(e => e.type), ['unlock', 'unlock', 'complete', 'notification', 'friend']);
  const full = [];
  for (let i = 0; i < 25; i++) enqueueToast(full, { type: 'unlock' });
  enqueueToast(full, { type: 'complete' });
  assert.equal(full.length, 20);
  assert.equal(full[19].type, 'complete');
});

test('som: um por leva, o do mais raro; a platina ignora o intervalo', () => {
  const u = rarity => ({ type: 'unlock', achievement: { rarity } });
  assert.equal(pickSound([u(60), u(3), u(8)], 9999), 1);
  assert.equal(pickSound([u(60)], 200), -1);
  assert.equal(pickSound([u(60), { type: 'complete' }], 200), 1);
  assert.equal(pickSound([{ type: 'friend' }], 9999), -1);
});

test('duração: a página e a janela usam o mesmo número', () => {
  assert.equal(toastSeconds({ type: 'unlock', settings: { toastSeconds: 4 } }), 4);
  assert.equal(toastSeconds({ type: 'session-summary', settings: { toastSeconds: 4 } }), 6);
  assert.equal(toastSeconds({ type: 'unlock' }), 6);
});

test('a chave da Web API é de outra conta: as conquistas dela não viram aviso nem ficam gravadas', async t => {
  let list = [];
  const f = await steamFixture(t, { web: () => list, steamId: '76561197960265999' });
  await f.manager.startSession('pc:steam-101');
  list = [{ apiname: 'A', achieved: 1, unlocktime: now() }];
  await f.manager.endSession();
  assert.deepEqual(f.names('unlock'), []);
});
