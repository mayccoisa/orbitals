'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function controller(theme = 'padrao') {
  const window = {
    document: { readyState: 'loading', addEventListener() {} },
    FORK_HUB: { getTheme: () => theme }
  };
  const file = path.join(__dirname, '../../renderer/fork/theme/console-boot-anim.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window });
  return window.FORK_BOOT_ANIM;
}

test('a origem do jogo de PC prevalece em Favoritos e em prateleiras mistas', () => {
  const boot = controller();
  const g = { kind: 'steam', appid: 42, title: 'Teste', art: { front: 'capa', hero: 'fundo' } };
  assert.equal(boot._model(g, { id: 'pc' }).pc, 'steam');
  for (const source of ['steam', 'local', 'recomp']) {
    const model = boot._model({ ...g, source }, { id: 'home' });
    assert.equal(model.pc, source);
    assert.equal(model.cover, 'capa');
  }
  assert.equal(boot._model({ ...g, art: { madeFromIcon: true, front: 'icone' } }, {}).cover, '');
});

test('não confunde lojas, itens não instalados, jogos de console ou entradas inválidas', () => {
  const boot = controller();
  for (const source of ['gog', 'epic', 'quiver', 'custom']) {
    assert.equal(boot._model({ kind: 'steam', source, appid: 123 }, { id: 'ps2' }).known, false);
  }
  assert.equal(boot.pcSource({ kind: 'steam', appid: 12, installed: false }), '');
  assert.equal(boot.pcSource(null), '');
  assert.equal(boot._model({ kind: 'rom' }, { id: 'ps2' }).skin, 'ps2');
});

test('o Desktop não inicia uma segunda cena no Console nem com a preferência desligada', () => {
  const game = { kind: 'steam', appid: 12 };
  for (const theme of ['console', 'padrao']) {
    assert.equal(controller(theme).playDesktop(game, {}, {}), false);
  }
});
