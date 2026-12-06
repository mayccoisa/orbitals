'use strict';
// [FORK] Bug 06/12/2026: no Modo Desktop, abrir um jogo às vezes mostrava o Details antigo do upstream.
// Causa: a ponte (BS_FORK_BRIDGE.openDetails) e o próprio upstream (teclado I, controle, menu rápido, toque)
// abriam o Details direto, sem passar pelo ctx.openDetails do manager. Conserto de raiz: no Desktop, o
// openDetails da ponte e o do upstream perguntam ao FORK_HUB.routeDetails, que leva à página nova; o Details
// antigo fica só como último recurso, com log de erro. O Console não muda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tick = (ms = 10) => new Promise(r => setTimeout(r, ms));

function makeClassEl(set = new Set()) {
  return {
    classList: { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, v) => (v ? set.add(c) : set.delete(c)) },
    setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}
  };
}

// Manager real numa sandbox; o app.js do upstream é simulado só no que importa: a ponte chama o openDetails
// do upstream, que pergunta ao FORK_HUB.routeDetails antes de abrir o Details antigo (como os ganchos [FORK]).
function setup({ loadFails = false, openGameReturns = true } = {}) {
  const errors = [];
  const upstreamOpened = [];
  const pageOpened = [];
  const hubClasses = new Set(['open']);
  const hubEl = makeClassEl(hubClasses);
  const diskConfig = { setupDone: true, ui: { layoutMode: 'recomp-hub' }, systems: {}, apps: {} };
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) },
    setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}, addEventListener() {}, removeEventListener() {},
    performance: { now: () => 1 }, MutationObserver: class { observe() {} },
    document: {
      activeElement: null,
      head: { appendChild(n) { setTimeout(() => (loadFails ? n.onerror && n.onerror() : n.onload && n.onload()), 0); return n; } },
      body: { children: [], classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, appendChild(el) { return el; }, contains: () => false },
      getElementById: id => (id === 'forkHub' ? hubEl : makeClassEl()),
      querySelector: () => null, querySelectorAll: () => [], createElement: () => makeClassEl(), addEventListener() {}
    },
    boxshelf: {
      getConfig: async () => ({ config: diskConfig, apps: [] }), saveConfig: async c => c,
      fork: { activitySummary: async () => ({}), activityByPlatform: async () => ({}), activityAllGames: async () => ({}), platformMetaGet: async () => ({}) }
    },
    FORK_LAYOUT_RECOMP_HUB: { mount() {}, unmount() {}, handleAction: () => false, openGame: (g, sh) => { pageOpened.push([g.id, sh && sh.id]); return openGameReturns; } }
  };
  sandbox.window = sandbox;
  if (!loadFails) Object.assign(sandbox, { FORK_DESKTOP_GAME: {}, FORK_DESKTOP_GAME_RULES: {}, FORK_ACHIEVEMENT_RULES: {}, FORK_DESKTOP_GAME_TABS: {}, FORK_DESKTOP_GAME_MENU: {} });
  const shelf = { id: 'sw', name: 'Switch', games: [{ id: 'sw:1', title: 'Mario' }] };
  // upstream simulado: openDetails() do app.js com o gancho [FORK]
  const upstreamOpenDetails = (g, s) => {
    if (sandbox.FORK_HUB && sandbox.FORK_HUB.routeDetails && sandbox.FORK_HUB.routeDetails(g, s)) return;
    upstreamOpened.push(g.id);
  };
  sandbox.BS_FORK_BRIDGE = {
    getShelves: () => [shelf], getConfig: () => diskConfig, saveLayoutMode() {}, playSfx() {}, isGuideBlocked: () => false,
    openDetails: (g, s) => {
      if (sandbox.FORK_HUB && sandbox.FORK_HUB.routeDetails && sandbox.FORK_HUB.routeDetails(g, s)) return;
      upstreamOpenDetails(g, s);
    }
  };
  vm.runInNewContext(read('renderer/fork/util/esc.js'), sandbox);
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  return { sandbox, shelf, game: shelf.games[0], errors, upstreamOpened, pageOpened, upstreamOpenDetails };
}

test('Desktop: openDetails vindo da ponte abre a página nova, não o Details antigo', async () => {
  const t = setup();
  t.sandbox.FORK_HUB.setLayout('recomp-hub', false);
  await tick();
  t.sandbox.BS_FORK_BRIDGE.openDetails(t.game, t.shelf);
  await tick();
  assert.deepEqual(t.pageOpened, [['sw:1', 'sw']]);
  assert.deepEqual(t.upstreamOpened, []);
});

test('Desktop: openDetails do próprio upstream (teclado, controle, menu rápido) abre a página nova', async () => {
  const t = setup();
  t.sandbox.FORK_HUB.setLayout('recomp-hub', false);
  await tick();
  t.upstreamOpenDetails(t.game, t.shelf);
  await tick();
  assert.deepEqual(t.pageOpened, [['sw:1', 'sw']]);
  assert.deepEqual(t.upstreamOpened, []);
});

test('Desktop: página nova que não carrega gera log de erro e cai no Details antigo, sem laço', async () => {
  const t = setup({ loadFails: true });
  t.sandbox.FORK_HUB.setLayout('recomp-hub', false);
  await tick();
  t.sandbox.BS_FORK_BRIDGE.openDetails(t.game, t.shelf);
  await tick(30);
  assert.deepEqual(t.pageOpened, []);
  assert.deepEqual(t.upstreamOpened, ['sw:1'], 'o Details antigo abre uma vez, como último recurso');
  assert.ok(t.errors.some(e => /\[fork:desktop\].*Details antigo/.test(e)), 'log de erro claro: ' + t.errors.join(' | '));
});

test('Desktop: menu lateral que recusa abrir o jogo também cai no Details antigo com log', async () => {
  const t = setup({ openGameReturns: false });
  t.sandbox.FORK_HUB.setLayout('recomp-hub', false);
  await tick();
  t.sandbox.BS_FORK_BRIDGE.openDetails(t.game, t.shelf);
  await tick(30);
  assert.deepEqual(t.upstreamOpened, ['sw:1']);
  assert.ok(t.errors.some(e => /\[fork:desktop\].*Details antigo/.test(e)));
});

test('Console: o routeDetails não toma o openDetails do upstream', () => {
  const mgr = read('renderer/fork/layouts/manager.js');
  assert.match(mgr, /routeDetails: \(game, shelf\) => \{\s*if \(upstreamDetailsBypass \|\| !game \|\| !desktopOwnsDetails\(\)\) return false;/);
  assert.match(mgr, /function desktopOwnsDetails\(\) \{\s*return activeTheme !== 'console'/);
});

test('app.js: ponte e openDetails do upstream passam pelo gancho [FORK] antes de abrir o Details', () => {
  const app = read('renderer/app.js');
  assert.ok(/function openDetails\(\)\{if\(mode!=="browse"\|\|!curGame\(\)\|\|emptyShelf\(\)\)return;if\(window\.FORK_HUB&&FORK_HUB\.routeDetails&&FORK_HUB\.routeDetails\(curGame\(\),pickShelf\(\)\)\)return;/.test(app), 'openDetails() do upstream pergunta ao FORK_HUB.routeDetails');
  assert.ok(/openDetails:\(g,s\)=>\{if\(!g\|\|!s\)return;if\(window\.FORK_HUB&&FORK_HUB\.routeDetails&&FORK_HUB\.routeDetails\(g,s\)\)return;/.test(app), 'BS_FORK_BRIDGE.openDetails pergunta ao FORK_HUB.routeDetails');
});

// [FORK] R1 da revisão da 1.28.0: o tour do Modo Desktop chama T().openDetails(), que o roteamento desviava para a página
// nova; o passo Details esperava mode()==='details' e os passos seguintes apontavam para a prateleira coberta. O manager
// expõe se o Desktop é dono dos detalhes e um desvio (withUpstreamDetails) para o tour abrir o Details do upstream.
test('Desktop: o tour abre o Details do upstream pelo desvio, e o desvio não vaza para o próximo clique', async () => {
  const t = setup();
  t.sandbox.FORK_HUB.setLayout('recomp-hub', false);
  await tick();
  assert.equal(t.sandbox.FORK_HUB.desktopOwnsDetails(), true);
  t.sandbox.FORK_HUB.withUpstreamDetails(() => t.upstreamOpenDetails(t.game, t.shelf));
  await tick();
  assert.deepEqual(t.upstreamOpened, ['sw:1']);
  assert.deepEqual(t.pageOpened, []);
  t.upstreamOpenDetails(t.game, t.shelf);
  await tick();
  assert.deepEqual(t.pageOpened, [['sw:1', 'sw']], 'fora do tour o roteamento volta');
  assert.throws(() => t.sandbox.FORK_HUB.withUpstreamDetails(() => { throw new Error('x'); }));
  t.upstreamOpenDetails(t.game, t.shelf);
  await tick();
  assert.equal(t.pageOpened.length, 2, 'erro dentro do desvio não deixa o desvio ligado');
});

test('tour.js: o passo Details usa o desvio do FORK_HUB quando o Desktop é dono dos detalhes', () => {
  const src = read('renderer/tour.js');
  const i = src.indexOf("k: 'Details'"); const step = src.slice(i, src.indexOf('keys:', i));
  assert.ok(/\[FORK\]/.test(src.slice(src.lastIndexOf('\n', i - 2) - 400, i + step.length)), 'gancho marcado com [FORK]');
  assert.ok(/desktopOwnsDetails\(\)/.test(step) && /withUpstreamDetails\(/.test(step), 'o passo pergunta e usa o desvio');
});
