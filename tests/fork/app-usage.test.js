'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAppUsage, STEP } = require('../../main/fork/app-usage');
const { html, name } = require('../../renderer/fork/activity/apps-usage');

function bancada(t, inicio = new Date(2026, 11, 25, 12).getTime()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-uso-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const b = { dir, agora: inicio, perfil: 'p1', log: [], passo: null, arquivo: path.join(dir, 'app-usage.json') };
  b.novo = () => (b.uso = createAppUsage({ dataDir: dir, now: () => b.agora, getProfileId: () => b.perfil, log: (...a) => b.log.push(a.join(' ')), every: f => { b.passo = f; return 1; }, stopEvery: () => { b.passo = null; } }));
  b.anda = ms => { for (let r = ms; r > 0; r -= STEP) { b.agora += Math.min(r, STEP); if (r >= STEP && b.passo) b.passo(); } };
  b.novo();
  return b;
}
const tempos = s => Object.fromEntries(s.apps.map(a => [a.id, a.totalSec]));

test('soma o tempo com o app aberto, grava e continua de onde parou depois de reabrir', async t => {
  const b = bancada(t);
  b.uso.start('youtube'); b.uso.start('youtube');
  b.anda(10 * 60000);
  b.uso.stop('youtube');
  b.anda(5 * 60000); // fechado: não conta
  await b.uso.flush();
  assert.equal(b.passo, null, 'sem app aberto não fica relógio ligado');
  b.novo();
  b.uso.start('youtube'); b.anda(60000); b.uso.stop('youtube');
  assert.deepEqual(tempos(await b.uso.summary()), { youtube: 660 });
  await b.uso.flush();
  assert.equal(JSON.parse(fs.readFileSync(b.arquivo, 'utf8')).days['2026-12-25'].p1.youtube, 660);
});

test('o mesmo app aberto como site e como programa conta uma vez, até o último fechar', async t => {
  const b = bancada(t);
  b.uso.start('stremio', 'site'); b.uso.start('stremio', 'programa');
  b.anda(60000); b.uso.stop('stremio', 'programa');
  b.anda(60000); b.uso.stop('stremio', 'programa'); // de novo: não derruba a contagem do site
  b.anda(60000); b.uso.stop('stremio', 'site');
  b.anda(60000);
  assert.deepEqual(tempos(await b.uso.summary()), { stremio: 180 });
});

test('o PC dormindo não vira tempo de uso', async t => {
  const b = bancada(t);
  b.uso.start('stremio'); b.anda(60000);
  b.agora += 8 * 3600e3; b.passo();
  b.uso.stop('stremio');
  assert.ok(tempos(await b.uso.summary()).stremio <= 60 + 35);
});

test('cada perfil vê só o próprio tempo, e as duas semanas são separadas do total', async t => {
  const b = bancada(t);
  b.uso.start('youtube'); b.anda(120000); b.uso.stop('youtube');
  b.perfil = 'p2';
  b.uso.start('netflix'); b.anda(60000); b.uso.stop('netflix');
  assert.deepEqual(tempos(await b.uso.summary()), { netflix: 60 });
  b.perfil = 'p1';
  b.agora += 20 * 86400e3;
  b.uso.start('youtube'); b.anda(60000); b.uso.stop('youtube');
  const [a] = (await b.uso.summary()).apps;
  assert.deepEqual([a.totalSec, a.recentSec, a.days], [180, 60, 2]);
});

test('arquivo estragado é guardado de lado, e id de fora da lista não entra', async t => {
  const b = bancada(t);
  fs.writeFileSync(b.arquivo, '{quebrado');
  b.novo();
  for (const id of ['', '../x', '__proto__!', null]) b.uso.start(id);
  assert.equal(b.passo, null);
  b.uso.start('youtube'); b.anda(60000); await b.uso.dispose();
  assert.deepEqual(tempos(await b.uso.summary()), { youtube: 60 });
  assert.equal(fs.readdirSync(b.dir).filter(f => f.includes('corrupt')).length, 1);
});

test('o bloco some sem uso, mostra o nome do app e não deixa passar html', () => {
  const o = { fmtDuration: s => s + 's', esc: v => String(v).replace(/</g, '&lt;') };
  assert.equal(html(null, o), ''); assert.equal(html({ apps: [] }, o), '');
  const h = html({ apps: [{ id: 'youtube', totalSec: 100, recentSec: 40 }, { id: '<b>', totalSec: 1, recentSec: 1 }] }, o);
  assert.match(h, /YouTube/); assert.match(h, /width:100%/); assert.ok(!h.includes('<b>'.repeat(1) + '"')); assert.match(h, /&lt;b>/);
  assert.equal(name('__proto__'), '__proto__');
});
