'use strict';
// [FORK] Tema Console (fatia 1): persistência do tema, ciclo LB/RB das cinco paradas, foco espacial
// e a regra de que no tema Padrão nenhum arquivo do motor entra na página.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const { pickSpatial, cycle } = require('../../renderer/fork/theme/focus-engine.js');

test('tema: config novo e atualização começam no Padrão; Console persiste; valor estranho volta ao Padrão', () => {
  const config = require('../../main/config.js');
  assert.equal(config.defaults().ui.forkTheme, 'padrao');
  assert.equal(config.normalize({ ui: {} }).ui.forkTheme, 'padrao', 'config antigo sem a chave');
  assert.equal(config.normalize({ ui: { forkTheme: 'console' } }).ui.forkTheme, 'console');
  assert.equal(config.normalize({ ui: { forkTheme: 'neon' } }).ui.forkTheme, 'padrao');
  // ui.theme é do upstream (tema de cor) e não pode ser tocado pelo tema do fork
  assert.equal(config.normalize({ ui: { forkTheme: 'console' } }).ui.theme, config.defaults().ui.theme);
});

test('tema: Configurações, Guia e ponte gravam ui.forkTheme pelo mesmo caminho do layout', () => {
  assert.match(read('renderer/settings.js'), /C\("Tema","ui\.forkTheme",\[\["padrao","Padrão"\],\["console","Console"\]\]/);
  assert.match(read('renderer/settings.js'), /const rows=\[take\("shelf","Tema"\),\.\.\.all\("display"/, 'o seletor fica diretamente em Exibição & Visual');
  assert.match(read('renderer/app.js'), /saveForkTheme:m=>\{[^\n]*cfgInfo\.config\.ui\.forkTheme=m;api\.saveConfig/);
  assert.match(read('renderer/app.js'), /a==="theme-toggle"/);
  assert.match(read('main.js'), /'theme-toggle', 'profile', 'profile-captures'\]/);
  const home = read('renderer/home.js');
  for (const id of ["close('theme-toggle')", "close('profile')", "close('profile-captures')", "label: 'Ver perfil'", "label: 'Ver capturas'"]) assert.ok(home.includes(id), id);
});

test('LB/RB: cinco paradas em ciclo, com o Perfil por último', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('renderer/fork/theme/console.js'), sandbox);
  const stops = sandbox.window.FORK_CONSOLE.STOPS;
  assert.deepEqual([...stops], ['home', 'library', 'news', 'store', 'profile']);
  let cur = 'home';
  const seen = [];
  for (let i = 0; i < 5; i++) { cur = cycle(stops, cur, 1); seen.push(cur); }
  assert.deepEqual(seen, ['library', 'news', 'store', 'profile', 'home']);
  assert.equal(cycle(stops, 'home', -1), 'profile');
  const tabs = sandbox.window.FORK_CONSOLE.PROFILE_TABS.map(t => t.label);
  assert.deepEqual([...tabs], ['Conquistas', 'Capturas', 'Atividade', 'Cofre de saves']);
});

test('foco espacial: escolhe o vizinho à frente e mais alinhado', () => {
  const r = (left, top) => ({ left, top, width: 100, height: 50 });
  const from = r(0, 0);
  const rects = [from, r(200, 0), r(120, 300), r(0, 100), r(-200, 0)];
  assert.equal(pickSpatial(from, rects, 'right'), 1);
  assert.equal(pickSpatial(from, rects, 'down'), 3);
  assert.equal(pickSpatial(from, rects, 'left'), 4);
  assert.equal(pickSpatial(from, rects, 'up'), -1);
});

function loadManager() {
  const created = [];
  const el = () => ({ classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
  const document = {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    body: el(),
    head: { appendChild: n => { created.push(n.src || n.href); if (n.onload) n.onload(); } },
    createElement: () => ({})
  };
  const window = { addEventListener() {}, document };
  const sandbox = { window, document, performance: { now: () => 0 }, console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, MutationObserver: function () { this.observe = () => {}; }, Promise };
  window.window = window;
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  return { hub: window.FORK_HUB, created, window };
}

test('partida fria: varredura concluída atualiza o Console já montado', async () => {
  const m = loadManager();
  await m.hub.setTheme('console', false);
  let updates = 0;
  m.window.FORK_CONSOLE = { isMounted: () => true, refreshLibrary: () => updates++, unmount() {} };
  m.hub.onLibraryUpdated();
  await Promise.resolve();
  assert.equal(updates, 1);
  await m.hub.setTheme('padrao', false);
  m.hub.onLibraryUpdated();
  await Promise.resolve();
  assert.equal(updates, 1, 'Padrão não atualiza a tela Console');
});

test('Padrão: nada do motor de foco é carregado; Console carrega só os arquivos do tema', async () => {
  assert.ok(!read('renderer/index.html').includes('fork/theme/'), 'index.html não pode carregar o tema Console');
  const m = loadManager();
  m.hub.init('shelf3d', 'padrao');
  await m.hub.setTheme('padrao', false);
  assert.equal(m.hub.getTheme(), 'padrao');
  assert.deepEqual(m.created, [], 'no Padrão nenhum script ou estilo do tema entra');

  const c = loadManager();
  await c.hub.setTheme('console', false);
  assert.deepEqual(c.created, ['fork/theme/console.css', 'fork/theme/focus-engine.js', 'fork/theme/console-b.css', 'fork/theme/console-game-overview.css', 'fork/theme/console-home.js', 'fork/theme/console-library.js', 'fork/theme/console-game.js', 'fork/theme/console-game-overview.js', 'fork/theme/console-notifications.js', 'fork/theme/console.js']);
});

test('Console: nenhum módulo do tema lê o controle ou o teclado por fora do roteador', () => {
  for (const f of ['renderer/fork/theme/console.js', 'renderer/fork/theme/focus-engine.js', 'renderer/fork/theme/console-home.js', 'renderer/fork/theme/console-library.js', 'renderer/fork/theme/console-game.js', 'renderer/fork/theme/console-game-overview.js', 'renderer/fork/theme/console-notifications.js']) {
    const src = read(f).replace(/\/\/[^\n]*/g, '');
    assert.ok(!/getGamepads|addEventListener\(\s*['"](keydown|keyup|gamepadconnected)/.test(src), f);
  }
  // o manager desvia teclado e controle para o tema Console antes de qualquer outra regra
  const mgr = read('renderer/fork/layouts/manager.js');
  assert.match(mgr, /if \(consoleOwnsInput\(\)\) return consoleKey\(e\);/);
  assert.match(mgr, /if \(consoleOwnsInput\(\)\) \{ consolePad\(gp, wasDown, cooling, t\); return; \}/);
});

// Carrega o manager.js num sandbox com o motor do Console já presente (loadConsole resolve no próximo tique).
function managerSandbox() {
  const mounts = [];
  const hubEl = {
    classList: { _s: new Set(), contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } },
    innerHTML: '',
    setAttribute() {},
    querySelector() { return null; }
  };
  let mounted = false;
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    performance: { now: () => 0 },
    MutationObserver: class { observe() {} disconnect() {} },
    document: {
      body: { contains: () => true, appendChild() {} },
      activeElement: null,
      getElementById: id => (id === 'forkHub' ? hubEl : null),
      querySelectorAll: () => [],
      addEventListener: () => {}
    }
  };
  sandbox.window = sandbox;
  sandbox.window.BS_FORK_BRIDGE = { getShelves: () => [], playSfx: () => {} };
  sandbox.window.FORK_FOCUS = {};
  sandbox.window.FORK_CONSOLE = {
    isMounted: () => mounted,
    mount: () => { mounted = true; mounts.push('mount'); },
    unmount: () => { mounted = false; mounts.push('unmount'); }
  };
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  return { hub: sandbox.window.FORK_HUB, isMounted: () => mounted, mounts };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test('tema: dois pedidos seguidos, vale o último (Console e logo Padrão fica no Padrão)', async () => {
  const { hub, isMounted } = managerSandbox();
  hub.setTheme('console', false);
  hub.setTheme('padrao', false);
  await settle();
  assert.equal(hub.getTheme(), 'padrao');
  assert.equal(isMounted(), false, 'a casca do Console não pode montar por cima do Padrão');
});

test('tema: Console, Padrão, Console monta a casca uma vez só', async () => {
  const { hub, isMounted, mounts } = managerSandbox();
  hub.setTheme('console', false);
  hub.setTheme('padrao', false);
  hub.setTheme('console', false);
  await settle();
  assert.equal(hub.getTheme(), 'console');
  assert.equal(isMounted(), true);
  assert.deepEqual(mounts, ['mount']);
});

test('foco: na barra, esquerda e direita ficam na barra; só baixo desce ao conteúdo', () => {
  const { pickMove } = require('../../renderer/fork/theme/focus-engine.js');
  // geometria do Início: seções à esquerda, ícones no canto direito, linha de jogos logo abaixo
  const R = (left, top, width, height) => ({ left, top, width, height });
  const rects = [
    R(500, 20, 80, 40),    // 0 sec-store (foco)
    R(1700, 20, 40, 40),   // 1 tool-search
    R(1760, 20, 40, 40),   // 2 tool-notif
    R(700, 140, 300, 170), // 3 linha de jogo, mais perto pela geometria
    R(100, 20, 80, 40)     // 4 sec-home
  ];
  const groups = ['bar', 'bar', 'bar', 'row-recent', 'bar'];
  const lock = ['bar'];
  assert.equal(pickMove(rects[0], rects, groups, 'right', 'bar', lock), 1, 'direita vai para Buscar');
  assert.equal(pickMove(rects[1], rects, groups, 'left', 'bar', lock), 0, 'esquerda volta para a Loja');
  assert.equal(pickMove(rects[0], rects, groups, 'down', 'bar', lock), 3, 'baixo desce ao conteúdo');
  assert.equal(pickMove(rects[2], rects, groups, 'right', 'bar', lock), -1, 'fim da barra não sai dela');
  // fora da barra segue só a geometria
  assert.equal(pickMove(rects[3], rects, groups, 'up', 'row-recent', lock), 0);
});
