'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createGameTitle } = require('../../main/fork/mods-titulo');

const lib = title => [{ id: 'steam', games: [null, { id: 'pc:steam-1030300', title }] }];
const setup = (t, { cached, shelves = [], ...o }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-titulo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cacheFile = path.join(dir, 'library-cache.json');
  if (cached !== undefined) fs.writeFileSync(cacheFile, cached);
  const box = { shelves, logs: [] };
  box.title = createGameTitle({ getShelves: () => box.shelves, cacheFile, log: (...a) => box.logs.push(a.join(' ')), everyMs: 5, tries: 40, ...o });
  return box;
};

test('app recém-aberto: o nome vem da biblioteca guardada, sem esperar a varredura', async t => {
  const b = setup(t, { cached: JSON.stringify(lib('Silksong')), everyMs: 60000 });
  assert.equal(await b.title('steam-1030300'), 'Silksong');
});

test('com a varredura pronta, vale ela', async t => {
  const b = setup(t, { cached: JSON.stringify(lib('Velho')), shelves: lib('Novo') });
  assert.equal(await b.title('pc:steam-1030300'), 'Novo');
  assert.equal(await b.title('steam-1'), '');
});

test('sem o jogo no arquivo, ou com arquivo estragado, espera a varredura', async t => {
  for (const cached of [undefined, '{', '[]']) {
    const b = setup(t, { cached });
    setTimeout(() => { b.shelves = lib('Silksong'); }, 20);
    assert.equal(await b.title('steam-1030300'), 'Silksong');
    assert.equal(b.logs.length, cached === '{' ? 1 : 0);
  }
});
