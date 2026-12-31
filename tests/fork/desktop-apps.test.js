'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('desktop-apps: menu lateral tem Apps fora da Biblioteca e desktop-library redireciona openApps', () => {
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  assert.ok(hub.includes("navBtn('apps', t('Apps')"), 'barra lateral do Desktop deve ter o botão Apps');
  assert.ok(hub.includes("if (tabName === 'apps')"), 'recomp-hub deve montar a seção Apps');
  assert.ok(hub.includes('ensureDesktopApps'), 'recomp-hub deve carregar desktop-apps sob demanda');

  const lib = read('renderer/fork/desktop/desktop-library.js');
  assert.ok(!lib.includes("{ id: 'apps', label: 'Apps'"), 'Apps não deve mais ficar escondido dentro das sub-abas da Biblioteca');
  assert.ok(lib.includes('.rc-side [data-nav="apps"]'), 'openApps deve redirecionar para o item Apps da barra lateral');
});

test('desktop-apps: preload e main expõem fork:activity:appTrack só para apps internos', () => {
  const preload = read('preload.js');
  assert.ok(preload.includes("activityAppTrack: (id, on) => call('fork:activity:appTrack'"));

  const idx = read('main/fork/index.js');
  assert.ok(idx.includes("handle('fork:activity:appTrack'"));
  assert.ok(idx.includes("['music', 'discord', 'files'].includes(id)"));
});

test('desktop-apps: categoryOf e fmtDur classificam apps e formatam tempos de sessão', () => {
  const ctx = { window: {}, document: {}, console };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(read('renderer/fork/theme/apps-rules.js'), ctx);
  vm.runInNewContext(read('renderer/fork/desktop/desktop-apps.js'), ctx);

  const mod = ctx.FORK_DESKTOP_APPS;
  assert.equal(mod.categoryOf({ id: 'youtube', kind: 'web' }), 'streaming');
  assert.equal(mod.categoryOf({ id: 'stremio', kind: 'web' }), 'streaming');
  assert.equal(mod.categoryOf({ id: 'discord', kind: 'music' }), 'social');
  assert.equal(mod.categoryOf({ id: 'browser', kind: 'browser' }), 'tools');
  assert.equal(mod.categoryOf({ id: 'app-vlc', kind: 'program' }), 'programs');

  assert.equal(mod.fmtDur(0), '');
  assert.equal(mod.fmtDur(45), '45s');
  assert.equal(mod.fmtDur(300), '5 min');
  assert.equal(mod.fmtDur(7500), '2h 05m');
});

test('desktop-apps: abre web app em modo desktop interativo e preserva sessão aberta em redraws', () => {
  const src = read('renderer/fork/desktop/desktop-apps.js');
  assert.ok(src.includes('f.webOpen(me.app.id, !!force, me.url, true)'), 'desktop-apps deve pedir modo desktop interativo no webOpen');
  assert.ok(src.includes('if (!keep) closeWeb();'), 'unmount(true) não deve fechar o app web aberto');
  assert.ok(src.includes('hasActiveWeb'), 'desktop-apps deve expor hasActiveWeb para proteger contra redraw em segundo plano');
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  assert.ok(hub.includes('FORK_DESKTOP_APPS.hasActiveWeb'), 'recomp-hub não deve destruir a tela enquanto um app web estiver aberto no Desktop');
});
