'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createSteamUninstall } = require('../../main/fork/steam-uninstall');
const pausa = ms => new Promise(r => setTimeout(r, ms));

function montar(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-desinstalar-'));
  const lib = path.join(dir, 'Steam'), apps = path.join(lib, 'steamapps'), man = path.join(apps, 'appmanifest_570.acf');
  fs.mkdirSync(apps, { recursive: true }); fs.writeFileSync(path.join(lib, 'steam.exe'), ''); fs.writeFileSync(man, 'x');
  const abertos = [], prontos = [];
  const u = createSteamUninstall({ getSteamPath: () => lib, libraries: async () => [lib], openExternal: async x => { abertos.push(x); }, onDone: p => prontos.push(p.gameId), cadaMs: 10, ...extra });
  return { dir, apps, man, abertos, prontos, u, fim() { u.dispose(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test('desinstalar: só pede à Steam, e avisa uma vez quando o jogo some', async () => {
  const c = montar();
  try {
    assert.deepEqual(await c.u.uninstall('570'), { ok: true });
    assert.deepEqual(c.abertos, ['steam://uninstall/570']);
    await pausa(60);
    assert.deepEqual(c.prontos, []); // ainda na confirmação da Steam
    assert.ok(fs.existsSync(c.man), 'o Orbitals não apaga nada');
    fs.rmSync(c.man);
    await pausa(120);
    assert.deepEqual(c.prontos, ['steam-570']);
  } finally { c.fim(); }
});

test('desinstalar: número inválido e jogo que não está instalado não chegam à Steam', async () => {
  const c = montar();
  try {
    for (const ruim of ['', '570/../1', '570 & calc', 'abc', '12345678901', null]) await assert.rejects(() => c.u.uninstall(ruim), /inválido/);
    assert.deepEqual(await c.u.uninstall('999'), { ok: false, reason: 'nao_instalado' });
    assert.deepEqual(c.abertos, []);
  } finally { c.fim(); }
});

test('desinstalar: HD que sumiu não é jogo desinstalado, e confirmação cancelada para de ser esperada', async () => {
  const c = montar(), d = montar({ esperaMs: 20 });
  try {
    await c.u.uninstall('570'); await d.u.uninstall('570');
    fs.rmSync(c.apps, { recursive: true });
    await pausa(120);
    assert.deepEqual(c.prontos, []);
    fs.rmSync(d.man); await pausa(60);
    assert.deepEqual(d.prontos, []);
  } finally { c.fim(); d.fim(); }
});

test('desinstalar: cancelar e mover o jogo de biblioteca não é desinstalar', async () => {
  const outra = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-outra-lib-'));
  fs.mkdirSync(path.join(outra, 'steamapps'));
  const c = montar(); c.u.dispose();
  const u = createSteamUninstall({ getSteamPath: () => path.dirname(c.apps), libraries: async () => [path.dirname(c.apps), outra], openExternal: async () => {}, onDone: p => c.prontos.push(p.gameId), cadaMs: 10 });
  try {
    await u.uninstall('570');
    fs.renameSync(c.man, path.join(outra, 'steamapps', path.basename(c.man)));
    await pausa(150);
    assert.deepEqual(c.prontos, []);
  } finally { u.dispose(); c.fim(); fs.rmSync(outra, { recursive: true, force: true }); }
});

test('menus: a opção só aparece em jogo instalado da Steam', () => {

  global.boxshelf = { fork: { steamUninstall() {} } };
  try {
    const { can, size } = require('../../renderer/fork/downloads/steam-uninstall');
    const g = { id: 'steam-570', kind: 'steam', title: 'Dota 2' };
    assert.equal(can(g), true);
    for (const x of [{ ...g, installed: false }, { ...g, id: 'local:570' }, { ...g, kind: 'rom' }, { ...g, id: 'steam-570x' }, null]) assert.equal(can(x), false);
    assert.equal(size(62.5 * 1073741824), '62.5 GB'); assert.equal(size(300 * 1048576), '300 MB');
    const desk = require('../../renderer/fork/desktop/desktop-game-menu').actionsFor, ctx = require('../../renderer/fork/desktop/desktop-context-menu').buildItems, con = require('../../renderer/fork/theme/console-game-menu').actionsFor;
    assert.ok(desk(g, null, { uninstall: true }).some(a => a.id === 'uninstall')); assert.ok(!desk(g, null, {}).some(a => a.id === 'uninstall'));
    assert.ok(ctx(g, null, { canUninstall: true }).some(a => a.id === 'uninstall')); assert.ok(!ctx(g, null, {}).some(a => a.id === 'uninstall'));
    assert.ok(con(g, { uninstall: true }).includes('uninstall')); assert.ok(!con(g, {}).includes('uninstall'));
  } finally { delete global.boxshelf; }
});

test('biblioteca: relê de novo quando a varredura em curso ainda devolve o jogo', async () => {
  const { reread } = require('../../renderer/fork/downloads/steam-uninstall');
  let n = 0;
  await reread({ rescanLibrary: async () => { n++; }, getShelves: () => [{ games: n < 2 ? [{ id: 'steam-570' }] : [] }] }, 'steam-570', 3);
  assert.equal(n, 2);
});
