'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

test('sound.js: voz Xbox completa (inclui go e toast) e ambientStart retoma AudioContext suspenso', () => {
  const src = read('renderer/sound.js');
  assert.match(src, /const XB = \{[\s\S]*?go\(\) \{[\s\S]*?toast\(\) \{/);
  assert.match(src, /function ambientStart\(opts\) \{\s*const c = ensure\(\); if \(!c \|\| !enabled\) return;\s*if \(c\.state === 'suspended' && c\.resume\) c\.resume\(\)\.catch/);
});

test('app.js: padrão soundTheme é xbox, BS_FORK_BRIDGE expõe applySound e openMuseum com guardHandoffs', () => {
  const src = read('renderer/app.js');
  assert.match(src, /theme:cfgInfo\.config\.ui\.soundTheme\|\|"xbox"/);
  assert.match(src, /const qsSndNow=ui=>ui\.sound===false\?"off":ui\.soundTheme\|\|"xbox"/);
  assert.match(src, /applySound:patch=>/);
  assert.match(src, /openMuseum:at=>/);
  assert.match(src, /guardHandoffs\(window\.BS_FORK_BRIDGE,\["launchGame","openDetails","openSettings","openMuseum","focusShelfGame"\]\)/);
  assert.match(src, /if\(!mmWant\)ambient\(true\)/);
});

test('Configurações do Console: a seção Som existe em Aparência e som com controles ao vivo sem abrir tela antiga', () => {
  const src = read('renderer/fork/theme/console-settings.js') + read('renderer/fork/theme/console-settings-rows.js');
  assert.match(src, /section: t\('Som'\), id: 'toggleSound'/);
  assert.match(src, /ALIAS = \{[^}]*sound: 'appearance', audio: 'appearance'/);
  for (const id of ['toggleSound', 'soundTheme', 'soundVolume', 'bootSound', 'musicTrack', 'musicVolume', 'toggleMuseumRoom', 'audioOut']) {
    assert.match(src, new RegExp(`id:\\s*'${id}'`), `esperava opção nativa ${id} em Som`);
  }
  assert.doesNotMatch(src, /openUpstreamPage\('sound'\)/, 'não deve mais jogar para a tela antiga de som');
});

test('Museu 3D resgatado na Biblioteca do Console, no Desktop e no manager.js', () => {
  const mgr = read('renderer/fork/layouts/manager.js');
  const lib = read('renderer/fork/theme/console-library.js');
  const desk = read('renderer/fork/layouts/recomp-hub.js');
  assert.match(mgr, /openMuseum:\s*at\s*=>/);
  assert.match(lib, /data-lib-museum="1"/);
  assert.match(lib, /st\.ctx\.openMuseum/);
  assert.match(desk, /data-nav="museum"/);
  assert.match(desk, /ctx\.openMuseum/);
});

test('Menu de clique direito Desktop: buildItems inclui Editar jogo e Abrir pasta local + IPC seguro', () => {
  const ctxMenu = require('../../renderer/fork/desktop/desktop-context-menu.js');
  const installed = ctxMenu.buildItems({ id: 'g1', title: 'Reanimal', installed: true }, { id: 'local' }, { isFav: false });
  assert.deepEqual(installed.filter(x => !x.sep).map(x => x.id), ['play', 'details', 'favorite', 'edit', 'folder', 'hide']);
  const notInst = ctxMenu.buildItems({ id: 'g2', title: 'Hades', installed: false }, { id: 'steam' }, { isFav: true });
  assert.deepEqual(notInst.filter(x => !x.sep).map(x => x.id), ['details', 'favorite', 'edit', 'hide']);
  assert.match(notInst.find(x => x.id === 'favorite').label, /Remover dos favoritos/);

  const idx = read('main/fork/index.js');
  const pre = read('preload.js');
  const desk = read('renderer/fork/layouts/recomp-hub.js');
  assert.match(idx, /handle\('fork:game:openFolder'/);
  assert.match(pre, /openGameFolder:\s*o\s*=>\s*call\('fork:game:openFolder'/);
  assert.match(desk, /card\.addEventListener\('contextmenu'/);
  assert.match(desk, /fork\/desktop\/desktop-context-menu\.js/);
});
