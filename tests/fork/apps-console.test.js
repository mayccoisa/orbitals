'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const apps = require('../../renderer/fork/theme/apps-rules');
const files = require('../../renderer/fork/theme/files-rules');
const web = require('../../main/fork/web-apps');

test('quadros: os da casa primeiro, depois os programas achados, sem o Stremio repetido', () => {
  const shelves = [{ id: 'pc', games: [{ kind: 'pc', id: 'x' }] }, { id: 'media', games: [{ kind: 'app', appId: 'stremio', title: 'Stremio' }, { kind: 'app', appId: 'nuvio', title: 'Nuvio', art: { icon: 'bsfile:i' } }] }, { id: 'home', games: [{ kind: 'app', appId: 'nuvio', title: 'Nuvio' }] }, null];
  const t = apps.tiles(shelves);
  assert.deepEqual(t.map(a => a.id), ['youtube', 'ytmusic', 'netflix', 'prime', 'disney', 'crunchyroll', 'stremio', 'browser', 'music', 'discord', 'files', 'app-nuvio']);
  assert.equal(t.at(-1).shelf.id, 'media');
  assert.deepEqual(apps.tiles(undefined).length, 11);
  assert.deepEqual(apps.tiles(undefined, 'linux').map(a => a.id), ['youtube', 'ytmusic', 'stremio', 'music', 'discord', 'files'], 'sem o motor do Edge, streaming e Navegador não aparecem');
  assert.deepEqual(apps.BUILT_IN.filter(a => a.kind === 'web' || a.kind === 'browser').map(a => a.id).sort(), Object.keys(web.APPS).sort(), 'todo quadro de site existe no processo principal');
});

test('botões com a página aberta: View fecha, X pausa, os outros comandos existem no processo principal', () => {
  assert.deepEqual(apps.webAction('view'), { close: true });
  assert.deepEqual([apps.webAction('x', { kind: 'browser' }), apps.webAction('rt', {}), apps.webAction('lt', {}), apps.webAction('rt', { tv: true })], [{ menu: true }, { key: 'pgdn' }, { key: 'pgup' }, {}]);
  const st = (...axes) => apps.mouseSticks({ mapping: 'standard', axes }), nada = { x: 0, y: 0, scroll: 0 };
  assert.deepEqual([st(0.1, 0.1, 1, 0.1), apps.mouseSticks(null), apps.mouseSticks({ mapping: '', axes: [1, 1, 1, 1] })], [nada, nada, nada]);
  assert.ok(st(1, 0).x > 1 && st(0.4, 0).x < 0.2 && st(-1, 0).x < 0, 'devagar perto do centro, rápido na ponta');
  assert.ok(Math.abs(st(0, 1).y / st(1, 0).x - 16 / 9) < 0.01, 'a mesma velocidade em pixels para os lados e para baixo');
  assert.ok(st(0, 0, 0, 1).scroll > 1 && st(0, 0, 0, -1).scroll < -1 && st(0, 0, 0, 1).x === 0, 'o direito só rola');
  for (const a of apps.BUILT_IN.filter(x => x.kind === 'web' || x.kind === 'browser')) assert.equal(!!web.APPS[a.id].edge, !!a.win, a.id + ': o motor e a plataforma combinam');
  for (const a of ['up', 'down', 'left', 'right', 'ok', 'back', 'x']) assert.ok(web.KEYS[apps.webAction(a).key], a);
  for (const a of ['lb', 'menu', 'y', '']) assert.deepEqual(apps.webAction(a), {});
});

test('toque curto em L3 + R3 liga e desliga; segurar ou apertar um só não conta', () => {
  const pad = (...on) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) });
  const roda = passos => { const st = {}; return passos.map(([ms, ...b]) => apps.mouseTap(pad(...b), st, ms)); };
  assert.deepEqual(roda([[100, 10], [120, 10, 11], [250, 11], [280]]), [false, false, false, true]);
  assert.deepEqual(roda([[100, 10, 11], [900], [950]]), [false, false, false], 'segurado');
  assert.deepEqual(roda([[100, 10], [200], [300, 11], [400]]), [false, false, false, false], 'um de cada vez');
  assert.equal(apps.mouseTap(null, {}, 5), false);
});

test('arquivos: pasta sempre antes, nome com número na ordem natural, tamanho, data e filtro', () => {
  const l = [{ name: 'item 10', size: 5, mtime: 1 }, { name: 'item 2', size: 9, mtime: 3 }, { name: 'Zebra', dir: true, kind: 'folder', size: 0, mtime: 0 }].map(e => ({ dir: false, kind: 'image', ...e }));
  const n = s => files.sortEntries(l, s).map(e => e.name);
  assert.deepEqual(n('name'), ['Zebra', 'item 2', 'item 10']); assert.deepEqual(n('size'), ['Zebra', 'item 2', 'item 10']); assert.deepEqual(n('date'), ['Zebra', 'item 2', 'item 10']);
  assert.equal(l[0].name, 'item 10', 'a lista de fora não muda');
  assert.deepEqual(files.filterEntries(l, 'folder').map(e => e.name), ['Zebra']); assert.equal(files.filterEntries(l, 'all').length, 3);
});

test('arquivos: tamanho legível e caminho em partes', () => {
  assert.deepEqual([0, 1023, 1536, 5 * 1024 ** 3 / 2, NaN].map(files.fmtSize), ['0 B', '1.023 B', '2 KB', '2,5 GB', '0 B']);
  assert.deepEqual(files.crumbs('C:\\Jogos\\Mods'), [{ name: 'C:', path: 'C:\\' }, { name: 'Jogos', path: 'C:\\Jogos' }, { name: 'Mods', path: 'C:\\Jogos\\Mods' }]);
  assert.deepEqual(files.crumbs('/home/u').map(c => c.path), ['/home', '/home/u']);
});

test('arquivos: as opções só mostram o que dá para fazer', () => {
  const ids = o => files.menuFor(o).map(m => m.id);
  const zip = { name: 'mod.ZIP', path: 'C:\\mod.ZIP' }, clip = { op: 'copy', names: ['a.txt'], paths: ['C:\\a.txt'] };
  assert.deepEqual(ids({ entry: zip, writable: true, inDir: true, clip }), ['open', 'copy', 'cut', 'paste', 'extract', 'rename', 'favorite', 'mkdir', 'sort', 'view', 'trash']);
  assert.deepEqual(ids({ entry: zip, writable: false, inDir: true, clip }), ['open', 'copy', 'favorite', 'sort', 'view'], 'pasta do Windows: só ver e copiar');
  assert.deepEqual(ids({ entry: zip, writable: true, inDir: true, clip, job: true }).filter(i => ['paste', 'extract', 'rename', 'trash'].includes(i)), [], 'com uma cópia rodando');
  assert.equal(ids({ job: true })[0], 'cancel');
  assert.deepEqual(ids({ entry: { drive: true, name: 'C:' } }), []);
  assert.deepEqual(ids({ entry: { name: 'atalho', link: true, dir: true }, writable: true, inDir: true }).filter(i => i === 'copy' || i === 'cut'), []);
});
