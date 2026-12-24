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
  assert.match(read('renderer/settings.js'), /C\((?:t\()?"Modo"\)?,"ui\.forkTheme",\[\["padrao","Desktop"\],\["console","Console"\]\]/);
  assert.match(read('renderer/settings.js'), /const rows=\[take\("shelf",(?:t\()?"Modo"\)?\),\.\.\.all\("display"/, 'o seletor fica diretamente em Exibição & Visual');
  assert.match(read('renderer/app.js'), /saveForkTheme:m=>\{[^\n]*cfgInfo\.config\.ui\.forkTheme=m;api\.saveConfig/);
  assert.match(read('renderer/app.js'), /a==="theme-toggle"/);
  assert.match(read('main.js'), /'theme-toggle', 'profile', 'profile-captures', 'switch-account'\]/);
  const home = read('renderer/home.js');
  for (const id of ["close('profile')", "close('profile-captures')", "label: 'Ver perfil'", "label: 'Meu perfil'"]) assert.ok(home.includes(id), id);
});

test('LB/RB: seis paradas em ciclo, com o Perfil por último', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('renderer/fork/theme/console.js'), sandbox);
  const stops = sandbox.window.FORK_CONSOLE.STOPS;
  assert.deepEqual([...stops], ['home', 'library', 'apps', 'news', 'store', 'profile']);
  let cur = 'home';
  const seen = [];
  for (let i = 0; i < 6; i++) { cur = cycle(stops, cur, 1); seen.push(cur); }
  assert.deepEqual(seen, ['library', 'apps', 'news', 'store', 'profile', 'home']);
  assert.equal(cycle(stops, 'home', -1), 'profile');
  const tabs = sandbox.window.FORK_CONSOLE.PROFILE_TABS.map(t => t.label);
  assert.deepEqual([...tabs], ['Perfil', 'Conquistas', 'Capturas', 'Atividade', 'Cofre de saves', 'Nuvem']);
  assert.equal(sandbox.window.FORK_CONSOLE.getTab(), 'overview', 'Perfil começa na aba dedicada antes de Conquistas');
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
  assert.deepEqual(c.created, ['fork/util/arte-fundo.css', 'fork/util/arte-fundo.js', 'fork/theme/console.css', 'fork/theme/console-b.css', 'fork/theme/console-collections.css', 'fork/theme/console-repack.css', 'fork/theme/console-launch.css', 'fork/theme/console-game-overview.css', 'fork/theme/console-manual.css', 'fork/theme/console-mods.css', 'fork/mods/mods-cloud.css', 'fork/theme/console-store.css', 'fork/theme/console-captures.css', 'fork/theme/console-saves.css', 'fork/cloud/cloud-storage.css', 'fork/theme/console-settings.css', 'fork/theme/console-friends.css', 'fork/theme/console-apps.css', 'fork/theme/focus-engine.js', 'fork/util/mesmo-jogo.js', 'fork/util/lojas-rules.js', 'fork/theme/console-home.js', 'fork/theme/console-collections.js', 'fork/theme/console-repack.js', 'fork/theme/console-vgrid.js', 'fork/theme/default-covers.js', 'fork/theme/console-library.js', 'fork/theme/game-status.js', 'fork/theme/console-game.js', 'fork/theme/console-game-trailer.js', 'fork/theme/console-game-overview.js', 'fork/theme/console-status-menu.js', 'fork/theme/game-title-clean.js', 'fork/theme/console-osk.js', 'fork/theme/console-game-menu.js', 'fork/theme/console-image-search.js', 'fork/theme/console-manual.js', 'fork/mods/mods-cloud-view.js', 'fork/mods/mods-cloud-ui.js', 'fork/theme/console-mods.js', 'fork/theme/console-notifications.js', 'fork/theme/console-friends.js', 'fork/theme/console-search.js', 'fork/theme/console-profile.js', 'fork/theme/console-achievements.js', 'fork/theme/console-captures.js', 'fork/theme/console-saves.js', 'fork/cloud/cloud-storage.js', 'fork/theme/console-news.js', 'fork/theme/console-store-page.js', 'fork/theme/console-store.js', 'fork/theme/console-launch.js', 'fork/recomp/recomp-setrows.js', 'fork/util/lojas-contas.js', 'fork/theme/console-settings-paginas.js', 'fork/theme/console-settings-native.js', 'fork/theme/console-settings-ps5.js', 'fork/theme/console-settings-rows.js', 'fork/theme/console-settings.js', 'fork/accounts/accounts-ui.js', 'fork/theme/apps-rules.js', 'fork/theme/files-rules.js', 'fork/theme/console-files.js', 'fork/theme/console-browser.js', 'fork/theme/console-apps.js', 'fork/theme/console.js']);
});

test('Console: nenhum módulo do tema lê o controle ou o teclado por fora do roteador', () => {
  for (const f of ['renderer/fork/theme/console.js', 'renderer/fork/theme/focus-engine.js', 'renderer/fork/theme/console-home.js', 'renderer/fork/theme/console-collections.js', 'renderer/fork/theme/console-repack.js', 'renderer/fork/theme/console-vgrid.js', 'renderer/fork/theme/console-lib3d.js', 'renderer/fork/theme/console-library.js', 'renderer/fork/theme/console-game.js', 'renderer/fork/theme/console-game-overview.js', 'renderer/fork/theme/console-manual.js', 'renderer/fork/theme/console-mods.js', 'renderer/fork/mods/mods-cloud-ui.js', 'renderer/fork/theme/console-notifications.js', 'renderer/fork/theme/console-search.js', 'renderer/fork/theme/console-profile.js', 'renderer/fork/theme/console-achievements.js', 'renderer/fork/theme/console-captures.js', 'renderer/fork/theme/console-saves.js', 'renderer/fork/theme/console-news.js', 'renderer/fork/theme/console-store.js', 'renderer/fork/theme/console-launch.js', 'renderer/fork/theme/console-settings.js', 'renderer/fork/theme/console-apps.js', 'renderer/fork/theme/console-files.js']) {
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
  // do conteúdo, subir pelo direcional não pula para a barra (seções via LB/RB, barra via B)
  assert.equal(pickMove(rects[3], rects, groups, 'up', 'row-recent', lock), -1);
});

test('teclado Console e notificações: Home/F1/G acionam o Guia e camadas de topo recebem Voltar', async () => {
  let guideCalls = 0;
  let lastAction = '';
  const mounts = [];
  const hubEl = { classList: { _s: new Set(['open']), contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } }, innerHTML: '', setAttribute() {}, querySelector() { return null; } };
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    performance: { now: () => 0 },
    MutationObserver: class { observe() {} disconnect() {} },
    document: { body: { contains: () => true, appendChild() {} }, activeElement: null, getElementById: id => (id === 'forkHub' ? hubEl : null), querySelectorAll: () => [], addEventListener: () => {} }
  };
  sandbox.window = sandbox;
  sandbox.window.BS_FORK_BRIDGE = { getShelves: () => [], playSfx: () => {}, openGuide: () => { guideCalls++; } };
  sandbox.window.FORK_FOCUS = {};
  sandbox.window.FORK_CONSOLE = { isMounted: () => true, mount: () => mounts.push('mount'), unmount() {}, handle: act => { lastAction = act; } };
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  await sandbox.window.FORK_HUB.setTheme('console', false);
  for (const keyName of ['Home', 'F1', 'g', 'h', 'p']) {
    lastAction = '';
    const ev = { key: keyName, repeat: false, ctrlKey: false, preventDefault() {} };
    sandbox.window.FORK_HUB.key(ev);
    assert.equal(lastAction, 'home', `${keyName} deve mapear para home`);
  }
  const ctrlG = { key: 'G', repeat: false, ctrlKey: true, preventDefault() {} };
  lastAction = '';
  sandbox.window.FORK_HUB.key(ctrlG);
  assert.equal(lastAction, 'home', 'Ctrl+G deve mapear para home');

  const conSrc = read('renderer/fork/theme/console.js');
  assert.match(conSrc, /if \(layerOpen\(\)\)/, 'camadas de topo (game e notifications) devem receber back antes da barra');
  assert.ok(!conSrc.includes('data-tool="guide"'), 'barra superior não deve duplicar o botão Guia quando a legenda está no rodapé');
  assert.equal(guideCalls, 0);
});

test('Busca global (Y / Ctrl+F / /): ranqueia resultados e isola digitação no manager', async () => {
  const searchMod = require('../../renderer/fork/theme/console-search');
  const entries = [
    { game: { id: 'pc:gow', title: 'God of War', lastPlayed: 1700 }, shelf: { id: 'pc', name: 'Steam' } },
    { game: { id: 'pc:cp', title: 'Cyberpunk 2077', lastPlayed: 0 }, shelf: { id: 'pc', name: 'Steam' } },
    { game: { id: 'ps2:gow2', title: 'God of War II', lastPlayed: 2500 }, shelf: { id: 'ps2', name: 'PS2' } },
    { game: { id: 'sw:zelda', title: 'The Legend of Zelda: Breath of the Wild', lastPlayed: 0 }, shelf: { id: 'sw', name: 'Switch' } }
  ];
  const emptyRes = searchMod.searchGames(entries, '', {}, ['pc:cp']);
  assert.equal(emptyRes.emptyQuery, true);
  assert.deepEqual(emptyRes.items.map(x => x.game.id), ['ps2:gow2', 'pc:gow', 'pc:cp']);

  const qRes = searchMod.searchGames(entries, 'god of war');
  assert.equal(qRes.emptyQuery, false);
  assert.equal(qRes.items[0].game.id, 'pc:gow', 'match exato ranqueia antes de prefixo');
  assert.equal(qRes.items[1].game.id, 'ps2:gow2');

  const qPartial = searchMod.searchGames(entries, 'zelda breath');
  assert.equal(qPartial.items.length, 1);
  assert.equal(qPartial.items[0].game.id, 'sw:zelda');

  // Manager roteia Y / Ctrl+F / / e protege digitação com busca aberta
  const actions = [];
  const typed = [];
  let backs = 0;
  let focusedInp = 0;
  let searchIsOpen = false;
  const hubEl = { classList: { _s: new Set(['open']), contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } }, innerHTML: '', setAttribute() {}, querySelector() { return null; } };
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    performance: { now: () => 0 },
    MutationObserver: class { observe() {} disconnect() {} },
    document: { body: { contains: () => true, appendChild() {} }, activeElement: null, getElementById: id => (id === 'forkHub' ? hubEl : null), querySelectorAll: () => [], addEventListener: () => {} }
  };
  sandbox.window = sandbox;
  sandbox.window.BS_FORK_BRIDGE = { getShelves: () => [], playSfx: () => {}, openGuide: () => {} };
  sandbox.window.FORK_FOCUS = {};
  sandbox.window.FORK_CONSOLE = {
    isMounted: () => true,
    mount() {},
    unmount() {},
    handle: act => { actions.push(act); return true; },
    refreshLibrary: () => {}
  };
  sandbox.window.FORK_CONSOLE_SEARCH = {
    isOpen: () => searchIsOpen,
    typeChar: ch => { typed.push(ch); return true; },
    backspace: () => { backs++; return true; },
    focusInput: () => { focusedInp++; return true; }
  };
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  await sandbox.window.FORK_HUB.setTheme('console', false);

  const keyEvt = (key, extra = {}) => ({ key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, ...extra });

  sandbox.window.FORK_HUB.key(keyEvt('y'));
  sandbox.window.FORK_HUB.key(keyEvt('/'));
  sandbox.window.FORK_HUB.key(keyEvt('f', { ctrlKey: true }));
  assert.deepEqual(actions, ['y', 'search', 'search']);

  actions.length = 0;
  searchIsOpen = true;
  sandbox.window.FORK_HUB.key(keyEvt('g'));
  sandbox.window.FORK_HUB.key(keyEvt('q'));
  sandbox.window.FORK_HUB.key(keyEvt(' '));
  sandbox.window.FORK_HUB.key(keyEvt('Backspace'));
  sandbox.window.FORK_HUB.key(keyEvt('/'));
  sandbox.window.FORK_HUB.key(keyEvt('F1'));
  sandbox.window.FORK_HUB.key(keyEvt('Escape'));
  assert.deepEqual(typed, ['g', 'q', ' '], 'com busca aberta, g/q/Espaço digitam em vez de trocar aba ou abrir Guia');
  assert.equal(backs, 1);
  assert.equal(focusedInp, 1);
  assert.deepEqual(actions, ['home', 'back'], 'F1 ainda abre o Guia e Escape fecha a busca');
});

test('Perfil dedicado, Notícias Master-Detail e atalho de plataforma expostos corretamente', () => {
  const profileMod = require('../../renderer/fork/theme/console-profile');
  const starter = profileMod.computeRank(0, 0);
  const explorer = profileMod.computeRank(360000, 120);
  assert.equal(starter.level, 1);
  assert.equal(starter.title, 'Iniciante');
  assert.ok(explorer.level >= 8 && explorer.title === 'Explorador');

  const newsMod = require('../../renderer/fork/theme/console-news');
  const libIdx = {
    byId: new Map([['pc:steam-1091500', { game: { id: 'pc:steam-1091500', title: 'Cyberpunk 2077' }, shelf: { id: 'pc' } }]]),
    byTitle: new Map([['hades', { game: { id: 'pc:hades', title: 'Hades' }, shelf: { id: 'pc' } }]])
  };
  const items = [
    { id: '1', kind: 'rss', title: 'Patch de Cyberpunk', appid: '1091500', dateMs: 1000 },
    { id: '2', kind: 'rss', title: 'Notícia geral', dateMs: 3000 },
    { id: '3', kind: 'game', title: 'Update do Hades', gameTitle: 'Hades', dateMs: 2000 }
  ];
  assert.deepEqual(newsMod.filterItems(items, 'all', libIdx).map(x => x.id), ['2', '3', '1']);
  assert.deepEqual(newsMod.filterItems(items, 'mine', libIdx).map(x => x.id), ['3', '1']);
  assert.deepEqual(newsMod.filterItems(items, 'rss', libIdx).map(x => x.id), ['2', '1']);

  const libMod = require('../../renderer/fork/theme/console-library');
  assert.equal(typeof libMod.openPlatform, 'function');

  const homeSrc = read('renderer/fork/theme/console-home.js');
  assert.match(homeSrc, /openLibraryPlatform/);
  assert.match(homeSrc, /openNews/);
  assert.match(homeSrc, /openSearch/);
});

test('Console Launch: tradução PT-BR, etapas de progresso e modelo do jogo', () => {
  const launchMod = require('../../renderer/fork/theme/console-launch');
  assert.equal(launchMod.translateLaunchStatus('Starting through Steam'), 'Acionando Steam e aguardando janela...');
  assert.equal(launchMod.translateLaunchStatus('Starting PCSX2'), 'Iniciando PCSX2...');
  assert.equal(launchMod.translateLaunchStatus("Couldn't start: missing exe"), 'Não foi possível iniciar: missing exe');

  const prep = launchMod.computeStepState('prep');
  assert.equal(prep.pct, 24);
  assert.equal(prep.steps[0].state, 'active');

  const winState = launchMod.computeStepState('window');
  assert.equal(winState.pct, 86);
  assert.deepEqual(winState.steps.map(s => s.state), ['done', 'done', 'active']);

  const model = launchMod.buildLaunchModel(
    { id: 'pc:re4', title: 'Resident Evil 4', art: { front: 'bsfile://re4.jpg', hero: 'bsfile://re4-hero.jpg' } },
    { id: 'steam', name: 'Steam' },
    { 'pc:re4': { totalSec: 7200 } }
  );
  assert.equal(model.title, 'Resident Evil 4');
  assert.equal(model.platName, 'Steam');
  assert.equal(model.posterUrl, 'bsfile://re4.jpg');
  assert.equal(model.backdropUrl, 'bsfile://re4-hero.jpg');
  assert.equal(model.hoursLabel, '2,0 h jogadas');
});

test('Modal pós-sessão Console e chips na gaveta de Notificações', async () => {
  function makeEl(tag) {
    const attrs = new Map();
    const listeners = new Map();
    let htmlStr = '';
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      className: '',
      hidden: false,
      isConnected: true,
      parentElement: null,
      children: [],
      classList: {
        _s: new Set(),
        add(...c) { c.forEach(x => this._s.add(x)); },
        remove(...c) { c.forEach(x => this._s.delete(x)); },
        toggle(c, f) { if (f === undefined ? !this._s.has(c) : f) this._s.add(c); else this._s.delete(c); },
        contains(c) { return this._s.has(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
      click() { (listeners.get('click') || []).forEach(fn => fn({ target: node })); },
      focus() {},
      scrollIntoView() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 40 }),
      appendChild(ch) { ch.parentElement = node; ch.isConnected = true; node.children.push(ch); return ch; },
      querySelector(sel) {
        if (sel === '.fkc') return shell;
        const m = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i.exec(sel);
        if (!m) return null;
        return node.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const m = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i.exec(sel);
        if (!m) return [];
        const attr = m[1], val = m[2];
        const found = [];
        const re = new RegExp(`<[a-z0-9]+\\b[^>]*\\b${attr}(?:="([^"]*)")?[^>]*>`, 'gi');
        let hit;
        while ((hit = re.exec(htmlStr)) !== null) {
          if (val === undefined || hit[1] === val) {
            const btn = makeEl('button');
            btn.setAttribute(attr, hit[1] || '');
            found.push(btn);
          }
        }
        return found;
      },
      get innerHTML() { return htmlStr; },
      set innerHTML(v) { htmlStr = String(v || ''); this._buttons = {}; }
    };
    return node;
  }

  // Usa DOM leve para exercitar abertura, foco, ações A/B e render da gaveta sem navegador
  const pushed = [];
  const popped = [];
  const focusedTargets = [];
  const openedGames = [];
  const openerEl = makeEl('button');
  openerEl.setAttribute('data-fx-id', 'tile-0');
  const prevSec = makeEl('button');
  prevSec.setAttribute('data-sec', 'home');
  const shell = makeEl('div');
  shell.className = 'fkc';
  const rootEl = makeEl('div');
  rootEl.appendChild(shell);

  let fakeSessionLayer = null;
  let fakeDrawerLayer = null;
  const createdNodes = [];
  const customDoc = {
    createElement(tag) {
      const listeners = new Map();
      let markup = '';
      const elsByAttr = new Map();
      const el = {
        tagName: tag.toUpperCase(),
        className: '',
        hidden: false,
        isConnected: false,
        parentElement: null,
        setAttribute() {},
        getAttribute: () => '',
        appendChild() {},
        addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
        querySelector(sel) {
          if (sel === '[data-session-ok]' || sel === '[data-session-game]' || sel === '[data-session-close]' || sel === '[data-close-notif]' || sel === '[data-cdnd]' || sel === '[data-cdnd-game]') {
            if (!elsByAttr.has(sel)) {
              const btn = makeEl('button');
              btn.setAttribute('data-fx-id', sel);
              elsByAttr.set(sel, btn);
            }
            if (sel === '[data-session-game]' && !markup.includes('data-session-game')) return null;
            return elsByAttr.get(sel);
          }
          return null;
        },
        querySelectorAll(sel) {
          if (sel === '[data-cfilter]' || sel === '[data-cnid]') return [];
          return [];
        },
        get innerHTML() { return markup; },
        set innerHTML(v) {
          markup = String(v || '');
          elsByAttr.clear();
        }
      };
      createdNodes.push(el);
      return el;
    }
  };
  rootEl.querySelector = sel => (sel === '.fkc' ? shell : null);
  shell.querySelector = sel => (sel === '[data-sec].sel' ? prevSec : null);

  const sandbox = {
    document: customDoc,
    window: {}
  };
  sandbox.window = sandbox;
  sandbox.window.FORK_HUB = { openGameById: gid => openedGames.push(gid) };
  sandbox.window.FORK_NOTIFICATIONS = {
    ICONS: { session: '<svg/>' },
    updateBadges() {},
    relativeTime: () => 'agora',
    runAction() {}
  };
  sandbox.window.boxshelf = {
    fork: {
      notificationsList: async () => ({
        unreadCount: 1,
        dnd: false,
        items: [{
          id: 'n1',
          category: 'session',
          title: 'Sessão encerrada · Elden Ring',
          createdAt: Date.now(),
          read: false,
          meta: { durationText: '1h 15m', achievementsText: '2', capturesText: '3', saveSynced: true }
        }]
      })
    }
  };
  vm.runInNewContext(read('renderer/fork/theme/console-notifications.js'), sandbox);
  const mod = sandbox.window.FORK_CONSOLE_NOTIFICATIONS;

  const fakeEngine = {
    focused: () => openerEl,
    focus: el => focusedTargets.push(el),
    pushLayer: (el, onAction, id) => pushed.push({ el, onAction, id }),
    popLayer: el => popped.push(el),
    top: () => (pushed.length ? pushed[pushed.length - 1] : null)
  };

  mod.openSessionSummary(rootEl, fakeEngine, {
    gameId: 'pc:steam-1245620',
    title: 'Elden Ring',
    platformLabel: 'Steam',
    cover: 'https://evil.example.com/bad.jpg',
    durationText: '1h 15m',
    achievementsText: '2',
    capturesText: '3',
    capturesCount: 3,
    lastCaptureThumb: 'bsfile://local/cap1.png',
    saveSynced: true
  });

  fakeSessionLayer = createdNodes[0];
  assert.equal(mod.isSessionSummaryOpen(), true);
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0].id, 'session-summary');
  assert.ok(!fakeSessionLayer.innerHTML.includes('https://evil.example.com'), 'recusa URL de capa fora da allowlist');
  assert.ok(fakeSessionLayer.innerHTML.includes('bsfile://local/cap1.png'), 'aceita miniatura bsfile://');
  assert.ok(fakeSessionLayer.innerHTML.includes('Save sincronizado'), 'exibe pílula de save sincronizado');
  assert.ok(fakeSessionLayer.innerHTML.includes('Sessão encerrada · Steam'));
  assert.equal(focusedTargets[0].getAttribute('data-fx-id'), '[data-session-ok]', 'foco inicial vai para Continuar');

  // B fecha a modal e devolve o foco ao item anterior
  assert.equal(pushed[0].onAction('back'), true);
  assert.equal(mod.isSessionSummaryOpen(), false);
  assert.equal(popped.length, 1);
  assert.equal(focusedTargets[focusedTargets.length - 1], openerEl);

  // Sem saveSynced, pílula não aparece e botão Ver jogo navega para o jogo
  mod.openSessionSummary(rootEl, fakeEngine, {
    gameId: 'pc:steam-1245620',
    title: 'Elden Ring',
    durationText: '25m',
    achievementsText: '—',
    capturesText: '0',
    capturesCount: 0,
    saveSynced: false
  });
  assert.ok(!fakeSessionLayer.innerHTML.includes('Save sincronizado'));
  assert.ok(!fakeSessionLayer.innerHTML.includes('fkc-session-cap-thumb'));
  fakeSessionLayer.querySelector('[data-session-game]').click();
  assert.deepEqual(openedGames, ['pc:steam-1245620']);
  assert.equal(mod.isSessionSummaryOpen(), false);

  // Gaveta de notificações renderiza chips para categoria session com meta
  mod.open(rootEl, fakeEngine);
  await new Promise(r => setTimeout(r, 10));
  fakeDrawerLayer = createdNodes[1];
  assert.ok(fakeDrawerLayer.innerHTML.includes('fkc-notif-kpis'));
  assert.ok(fakeDrawerLayer.innerHTML.includes('1h 15m'));
  mod.close();
});

test('Guia: atalho global no Windows configurável e Layout/Tema na última aba fora de jogo', () => {
  const fsSync = require('node:fs');
  const os = require('node:os');
  const tmpDir = fsSync.mkdtempSync(path.join(os.tmpdir(), 'orb-guide-'));
  try {
    const sysGuide = require('../../main/fork/system-guide.js');
    assert.equal(sysGuide.DEFAULT_CONFIG.guideHotkey, 'Alt+G');
    const mgr = sysGuide.createSystemGuideManager({ dataDir: tmpDir, log: () => {} });
    assert.equal(mgr.getConfig().guideHotkey, 'Alt+G');

    const registered = [];
    const unregistered = [];
    const fakeGs = {
      register(accel, fn) { registered.push({ accel, fn }); return true; },
      unregister(accel) { unregistered.push(accel); }
    };
    let triggers = 0;
    const res1 = mgr.applyHotkey(fakeGs, () => { triggers++; });
    assert.equal(res1.registered, true);
    assert.equal(registered[0].accel, 'Alt+G');
    registered[0].fn();
    assert.equal(triggers, 1);

    mgr.setConfig({ guideHotkey: 'Ctrl+Shift+G' });
    assert.deepEqual(unregistered, ['Alt+G']);
    // (22/12/2026) Ctrl+Shift+G também liga o M1/M2 gravado no controle do Ally: F17 e F18 entram junto
    assert.deepEqual(registered.slice(1).map(r => r.accel), ['F17', 'F18', 'CommandOrControl+Shift+G']);

    mgr.setConfig({ guideHotkey: 'off' });
    assert.ok(unregistered.includes('CommandOrControl+Shift+G'), 'desligado solta o atalho');
    mgr.setAllyKeys(false); // o controlador avisa que o M1/M2 voltou ao padrão
    assert.deepEqual([...new Set(unregistered)].sort(), ['Alt+G', 'CommandOrControl+Shift+G', 'F17', 'F18']);
    assert.equal(mgr.getConfig().guideHotkey, 'off');
    mgr.stop();
  } finally {
    fsSync.rmSync(tmpDir, { recursive: true, force: true });
  }

  const homeSrc = read('renderer/home.js');
  assert.ok(!homeSrc.includes("APPEARANCE_TAB"), 'aba Visual e Tema deve ter sido removida');
  assert.ok(!homeSrc.includes("activeTab === 'appearance'"), 'aba appearance não deve existir');
  assert.ok(homeSrc.includes("id: 'fs-settings-btn'"), 'atalho de Modo Janela / Tela Cheia deve ficar em Configurações');
  assert.ok(homeSrc.includes("fullscreen-toggle"));
  const homeTabSlice = homeSrc.slice(homeSrc.indexOf("else if (activeTab === 'home')"), homeSrc.indexOf("else if (activeTab === 'settings')"));
  assert.ok(!homeTabSlice.includes("id: 'layouts-jump'"), 'Trocar Layout Visual não deve ficar na aba Início');
  assert.ok(!homeTabSlice.includes("id: 'theme-jump'"), 'Trocar tema não deve ficar na aba Início');

  const conSrc = read('renderer/fork/theme/console.js');
  assert.match(conSrc, /if \(section === 'library' && lib\(\)\)/);
  assert.match(conSrc, /if \(section === 'news' && news\(\)\)/);
});

test('Glifos dinâmicos: alterna entre controle (Xbox/PS/Nintendo) e teclado (Enter/Esc/Q/E/Z/C/Alt+G)', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('renderer/fork/theme/console.js'), sandbox);
  const con = sandbox.window.FORK_CONSOLE;

  assert.equal(con.getInputMode(), 'gamepad');
  assert.match(con.glyph('ok'), />A</);
  assert.match(con.glyph('ltrt'), />LT<.*>RT</);

  con.setInputMode('keyboard');
  assert.equal(con.getInputMode(), 'keyboard');
  assert.match(con.glyph('ok'), /fkc-g-key[^>]*>Enter</);
  assert.match(con.glyph('back'), /fkc-g-key[^>]*>Esc</);
  assert.match(con.glyph('lbrb'), />Q<.*>E</);
  assert.match(con.glyph('ltrt'), />Z<.*>C</);
  assert.match(con.glyph('home'), /fkc-g-key[^>]*>Alt\+G</);

  con.setInputMode('gamepad', 'DualSense Wireless Controller (054c)');
  assert.equal(con.getInputMode(), 'gamepad');
  assert.match(con.glyph('ok'), />✕</);
  assert.match(con.glyph('back'), />○</);
  assert.match(con.glyph('lbrb'), />L1<.*>R1</);
  assert.match(con.glyph('ltrt'), />L2<.*>R2</);
});

test('Guia FPS: botão compacto com logo/estado e SendGlobalCombo usando teclas esquerda sequenciais', () => {
  const homeSrc = read('renderer/home.js');
  assert.ok(homeSrc.includes('addTileGrid') && homeSrc.includes('moveGridHorizontal') && homeSrc.includes('g-tile-grid'));
  assert.ok(homeSrc.includes('sys.fpsEnabled') && homeSrc.includes('kbd-shelf') && homeSrc.includes('desktop-jump'));
  const sgSrc = read('main/fork/system-guide.js');
  assert.ok(sgSrc.includes("'ctrl' = [uint16]0xA2") && sgSrc.includes('SendOneKey'));
  assert.ok(!sgSrc.includes('vk == 0xA4 ||'), 'VK_LMENU (0xA4) não deve receber KEYEVENTF_EXTENDEDKEY');
});

test('Motor de foco: voltar à primeira linha da grade detecta topo para não cortar cabeçalho', () => {
  const focusMod = require(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'focus-engine.js'));
  const row1a = { top: 120, bottom: 320, left: 0, width: 180, height: 200 };
  const row1b = { top: 120, bottom: 320, left: 200, width: 180, height: 200 };
  const row2a = { top: 344, bottom: 544, left: 0, width: 180, height: 200 };
  assert.equal(focusMod.isTopRowInContainer(row1a, [row1a, row1b, row2a]), true);
  assert.equal(focusMod.isTopRowInContainer(row1b, [row1a, row1b, row2a]), true);
  assert.equal(focusMod.isTopRowInContainer(row2a, [row1a, row1b, row2a]), false);

  const feSrc = read('renderer/fork/theme/focus-engine.js');
  assert.ok(feSrc.includes('sc.scrollTop = 0'), 'revealElement deve zerar scrollTop ao voltar à 1ª linha');
  const guiaSrc = read('guia.md');
  assert.ok(guiaSrc.includes('Rolagem, Cabeçalhos e Grades no Modo Console'), 'guia.md deve documentar o aviso de rolagem/cabeçalho');
});

test('Perfil: avatares (64), Mais jogados do ano, Últimas sessões e filtro Todos os tempos em Atividade', () => {
  const profMod = require(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-profile.js'));
  assert.equal(profMod.AVATAR_COUNT, 64);
  assert.equal(profMod.avatarList().length, 64);
  assert.equal(profMod.resolveAvatar({}, null), 'fork/avatars/avatar-01.png');
  assert.equal(profMod.resolveAvatar({ ui: { profileAvatar: 'fork/avatars/avatar-12.png' } }, { pic: 'https://x/y.png' }), 'fork/avatars/avatar-12.png');
  assert.equal(profMod.resolveDisplayName({}, null), 'Seu Perfil');
  assert.equal(profMod.resolveDisplayName({ ui: { profileName: 'Maycon' } }, { user: 'RAUser' }), 'Maycon');

  const avatarsDir = path.join(__dirname, '..', '..', 'renderer', 'fork', 'avatars');
  assert.ok(fs.existsSync(path.join(avatarsDir, 'avatar-01.png')));
  assert.ok(fs.existsSync(path.join(avatarsDir, 'avatar-64.png')));

  const profSrc = read('renderer/fork/theme/console-profile.js');
  assert.ok(profSrc.includes('Mais jogados em {ano}') && profSrc.includes('Últimas sessões') && profSrc.includes('openAvatarPicker'));
  assert.ok(profSrc.includes('fkp-trophy-row') && !profSrc.includes('fkp-progress'), 'card de conquistas deve mostrar troféus por tipo sem barra de progresso');
  const actSrc = read('main/fork/activity.js');
  assert.ok(actSrc.includes('topGamesYear'));
  const dashSrc = read('renderer/fork/activity/dashboard.js');
  assert.ok(dashSrc.includes('Todos os tempos') && dashSrc.includes('data-atop="year"'));
  assert.ok(!dashSrc.includes('Próximos lançamentos') && !dashSrc.includes('Em promoção'), 'Atividade não deve exibir blocos de Loja');
  const conSrc = read('renderer/fork/theme/console.js');
  assert.ok(conSrc.includes('fkc-hf-left') && conSrc.includes('secs.hidden = section === \'profile\''), 'abas do Perfil devem ficar integradas na barra superior');
  const updSrc = read('renderer/fork/updater/updater-ui.js');
  assert.ok(updSrc.includes('fmtNoteLine') && !updSrc.includes('ATUALIZAÇÕES DO MEU HUB'), 'modal de atualização deve formatar markdown e usar nome Orbitals Game');
  const mainSrc = read('main.js');
  assert.ok(mainSrc.includes('constelacao-aurora.ico') && mainSrc.includes("'Orbitals Game.lnk'"), 'main.js deve usar ícone e nome Orbitals Game');
});

test('Correções v1.9.1: badge de Downloads isolado de Notificações, teclado virtual no Guia e resumo pós-sessão enriquecido', () => {
  // 1. Badge de downloads não recebe a contagem de notificações
  const dlBadge = { textContent: '0', hidden: true, hasAttr: a => a === 'data-fk-steam-dl-badge' };
  const notifBadge = { textContent: '0', hidden: true, hasAttr: () => false };
  const notifDoc = {
    querySelectorAll(sel) {
      assert.ok(sel.includes(':not([data-fk-steam-dl-badge])'), 'seletor de notificações deve excluir explicitamente o badge de Downloads');
      return [notifBadge];
    }
  };
  const notifSandbox = {
    window: {},
    document: notifDoc
  };
  notifSandbox.window = notifSandbox;
  vm.runInNewContext(read('renderer/fork/notifications/notifications-popover.js'), notifSandbox);
  notifSandbox.window.FORK_NOTIFICATIONS.updateBadges({ unreadCount: 7 });
  assert.equal(notifBadge.textContent, '7');
  assert.equal(notifBadge.hidden, false);
  assert.equal(dlBadge.textContent, '0', 'badge de Downloads permanece intocado pelas notificações');
  assert.equal(dlBadge.hidden, true);

  const conSrc = read('renderer/fork/theme/console.js');
  assert.ok(!conSrc.includes('class="fkc-notif-badge" data-fk-steam-dl-badge'), 'notificações e downloads nunca compartilham badge');
  assert.ok(!conSrc.includes('data-tool="search"'), 'busca fica apenas no botão Y/Ctrl+F, sem ícone no topo');
  assert.ok(!conSrc.includes('data-tool="downloads"'), 'Downloads movido para aba dentro da Biblioteca');

  // 2. Teclado virtual no Guia usa showKeyboard (preload) e callWorker (system-guide)
  const homeSrc = read('renderer/home.js');
  assert.ok(!homeSrc.includes('showTouchKeyboard'), 'home.js deve usar guideApi.showKeyboard(), nunca showTouchKeyboard');
  assert.ok(homeSrc.includes('guideApi.showKeyboard()'));
  const sgSrc = read('main/fork/system-guide.js');
  assert.ok(!sgSrc.includes('sendCmd('), 'system-guide.js deve usar callWorker(), nunca sendCmd');
  assert.ok(sgSrc.includes("callWorker('touchKbd'"));

  // 3. Modal pós-sessão enriquecida renderiza tempo total, barra de conquistas e até 3 miniaturas
  let markup = '';
  const richDoc = {
    createElement() {
      return {
        className: '',
        hidden: false,
        isConnected: false,
        parentElement: null,
        setAttribute() {},
        appendChild() {},
        querySelector() {
          return { addEventListener() {}, getAttribute: () => 'sess-ok' };
        },
        get innerHTML() { return markup; },
        set innerHTML(v) { markup = String(v || ''); }
      };
    }
  };
  const shellEl = { appendChild() {}, querySelector: () => null };
  const rootRich = { querySelector: sel => (sel === '.fkc' ? shellEl : null) };
  const sSandbox = { document: richDoc, window: {} };
  sSandbox.window = sSandbox;
  sSandbox.window.FORK_CONSOLE = { platLogo: id => `fork/logos/${id}.png` };
  vm.runInNewContext(read('renderer/fork/theme/console-notifications.js'), sSandbox);
  sSandbox.window.FORK_CONSOLE_NOTIFICATIONS.openSessionSummary(rootRich, {
    focused: () => null, focus() {}, pushLayer() {}, popLayer() {}, top: () => null
  }, {
    gameId: 'steam-100',
    title: 'Sonic Racing: CrossWorlds',
    platformLabel: 'Steam',
    platformId: 'steam',
    cover: 'bsfile://covers/sonic.jpg',
    hero: 'bsfile://covers/sonic-hero.jpg',
    durationText: '48m',
    totalPlaytimeText: '12h 30m',
    sessionsCount: 9,
    achUnlockedSession: 2,
    achEarned: 22,
    achTotal: 44,
    capturesCount: 3,
    capturesText: '3',
    captureThumbs: ['bsfile://caps/1.png', 'bsfile://caps/2.png', 'bsfile://caps/3.png'],
    saveSynced: true
  });
  assert.ok(markup.includes('Total acumulado · 12h 30m'));
  assert.ok(markup.includes('Sessão #9'));
  assert.ok(markup.includes('+2 novas'));
  assert.ok(markup.includes('22/44 · 50%'));
  assert.ok(markup.includes('fork/logos/steam.png'));
  assert.ok(markup.includes('bsfile://caps/3.png'));
  assert.ok(markup.includes('data-session-caps'));
});

test('Atividade: clicar em sessão na notificação, no histórico/perfil ou dentro do jogo abre a modal unificada de resumo', () => {
  // 1. notifications-popover: runAction trata categoria 'session' (nova e legada) e monta modal unificada
  const openedSummaryReqs = [];
  const modalCreated = [];
  const popDoc = {
    body: { appendChild() {}, children: [] },
    addEventListener() {},
    querySelectorAll: () => [],
    createElement() {
      let html = '';
      const btns = {
        '[data-session-ok]': { addEventListener() {} },
        '[data-session-caps]': null,
        '[data-session-game]': null
      };
      return {
        className: '',
        setAttribute() {},
        addEventListener() {},
        querySelector: s => btns[s] || null,
        set innerHTML(v) { html = String(v || ''); },
        get innerHTML() { return html; }
      };
    }
  };
  const popSandbox = { window: {}, document: popDoc };
  popSandbox.window = popSandbox;
  popSandbox.window.FORK_HUB = {
    openSessionSummary: req => openedSummaryReqs.push(req),
    ensureInitialFocus() {}
  };
  popSandbox.window.FORK_MODAL = {
    open: o => {
      const m = {
        ...o,
        querySelector: s => (s === '[data-session-ok]' ? { addEventListener() {} } : null),
        addEventListener() {}
      };
      modalCreated.push(m);
      return m;
    },
    close() {},
    closeAll() {}
  };
  popDoc.documentElement = {};
  vm.runInNewContext(read('renderer/fork/util/i18n.js'), popSandbox); // t() troca {n} em 'Sessão #{n}'
  vm.runInNewContext(read('renderer/fork/notifications/notifications-popover.js'), popSandbox);
  // Notificação antiga com action: { type: 'open-game' } mas category: 'session'
  popSandbox.window.FORK_NOTIFICATIONS.runAction(
    { type: 'open-game', gameId: 'steam-500' },
    { id: 'n_old', category: 'session', title: 'Sessão encerrada · Hades', gameId: 'steam-500', createdAt: 1795801800000, meta: { durationText: '45m' } }
  );
  assert.equal(openedSummaryReqs.length, 1);
  assert.equal(openedSummaryReqs[0].gameId, 'steam-500');
  assert.equal(openedSummaryReqs[0].title, 'Hades');
  assert.equal(openedSummaryReqs[0].endedAt, 1795801800000);

  assert.equal(popSandbox.window.FORK_NOTIFICATIONS.openSessionModal({
    gameId: 'steam-500',
    title: 'Hades',
    durationText: '45m',
    sessionNumber: 4,
    startedAt: 1795800000000,
    endedAt: 1795802700000,
    hideOpenGame: true
  }), true);
  assert.equal(modalCreated.length, 1);
  assert.ok(modalCreated[0].html.includes('Sessão #4'));
  assert.ok(!modalCreated[0].html.includes('data-session-game'), 'hideOpenGame oculta botão Ver jogo');

  // 2. console-notifications: exibe sessionNumber + horário e respeita hideOpenGame
  let cMarkup = '';
  const cShell = { appendChild() {}, querySelector: () => null };
  const cRoot = { querySelector: sel => (sel === '.fkc' ? cShell : null) };
  const cDoc = {
    createElement: () => ({
      className: '', hidden: false, isConnected: true, parentElement: null,
      setAttribute() {},
      querySelector: () => ({ addEventListener() {}, getAttribute: () => 'sess-ok' }),
      set innerHTML(v) { cMarkup = String(v || ''); },
      get innerHTML() { return cMarkup; }
    })
  };
  const cSandbox = { document: cDoc, window: {} };
  cSandbox.window = cSandbox;
  vm.runInNewContext(read('renderer/fork/theme/console-notifications.js'), cSandbox);
  cSandbox.window.FORK_CONSOLE_NOTIFICATIONS.openSessionSummary(cRoot, {
    focused: () => null, focus() {}, pushLayer() {}, popLayer() {}, top: () => null
  }, {
    gameId: 'steam-500',
    title: 'Hades',
    durationText: '45m',
    sessionNumber: 7,
    startedAt: 1795800000000,
    endedAt: 1795802700000,
    hideOpenGame: true
  });
  assert.ok(cMarkup.includes('Sessão #7'));
  assert.ok(!cMarkup.includes('data-session-game'));

  // 3. Presença dos gatilhos nos dashboards e telas de jogo
  assert.match(read('renderer/fork/activity/dashboard.js'), /data-open-sess=[\s\S]*openSessionSummary/);
  assert.match(read('renderer/fork/theme/console-profile.js'), /data-psess[\s\S]*openSessionSummary/);
  assert.match(read('renderer/fork/theme/console-game.js'), /data-act-sess=[\s\S]*openSessionSummary[\s\S]*fromGamePage:\s*true/);
  assert.match(read('renderer/fork/desktop/desktop-game.js'), /data-dsess=[\s\S]*openSessionSummary[\s\S]*fromGamePage:\s*true/); // página do jogo do Desktop (a modal antiga saiu)
});

test('Guia: Ver perfil e Trocar conta ficam na aba Perfil, não no Início (dono, 01/12/2026)', () => {
  const home = read('renderer/home.js');
  const tabs = home.slice(home.indexOf('const TABS = ['), home.indexOf('];', home.indexOf('const TABS = [')));
  assert.deepEqual(Array.from(tabs.matchAll(/id: '([^']+)'/g), m => m[1]),
    ['home', 'music', 'captures', 'pads', 'perf', 'profile', 'settings']);
  const inicio = home.slice(home.indexOf("} else if (activeTab === 'home') {"), home.indexOf("} else if (activeTab === 'profile') {"));
  assert.ok(inicio.length > 0 && !inicio.includes("close('profile')") && !inicio.includes("close('switch-account')"), 'o Início não tem mais perfil nem troca de conta');
  const perfil = home.slice(home.indexOf("} else if (activeTab === 'profile') {"), home.indexOf("} else if (activeTab === 'music') {"));
  assert.ok(perfil.includes("close('profile')") && perfil.includes("close('switch-account')"));
});

test('tema Console: abre #forkHub sincronamente antes de loadConsole terminar e fecha em falha/cancelamento', async () => {
  function deferredLoader() {
    const pending = [];
    const hubEl = {
      classList: { _s: new Set(), contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } },
      innerHTML: '<p>anterior</p>',
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      querySelector() { return null; }
    };
    const sandbox = {
      console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
      performance: { now: () => 0 },
      MutationObserver: class { observe() {} disconnect() {} },
      document: {
        body: { contains: () => true, appendChild() {} },
        activeElement: null,
        head: { appendChild: n => pending.push(n) },
        createElement: () => ({}),
        getElementById: id => (id === 'forkHub' ? hubEl : null),
        querySelectorAll: () => [],
        addEventListener: () => {}
      }
    };
    sandbox.window = sandbox;
    sandbox.window.BS_FORK_BRIDGE = { getShelves: () => [], playSfx: () => {} };
    vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
    return { hub: sandbox.window.FORK_HUB, hubEl, pending, sandbox };
  }

  // 1. Véu escuro abre sincronamente (sem flash da prateleira 3D) e fecha se loadConsole rejeitar
  const a = deferredLoader();
  const pErr = a.hub.setTheme('console', false);
  assert.equal(a.hubEl.classList.contains('open'), true, '#forkHub precisa abrir sincronamente durante loadConsole');
  assert.equal(a.hubEl.innerHTML, '');
  assert.equal(a.hubEl.attrs['aria-hidden'], 'false');
  assert.equal(a.pending.length, 1);
  a.pending[0].onerror();
  const resErr = await pErr;
  assert.equal(resErr, 'padrao');
  // TELAS-ANTIGAS-PLAN (decisão 3): a falha não cai mais na estante 3D; sem a camada de aviso, vai ao Desktop
  assert.equal(a.hubEl.classList.contains('open'), true, 'em falha de carga o véu fica: nada da estante antiga');
  assert.equal(a.hub.getLayout(), 'recomp-hub', 'sem o aviso disponível, segue no menu lateral do Desktop');

  // 2. Troca para Padrão durante carregamento cancela e fecha o véu; completar a carga depois não reabre
  const b = deferredLoader();
  const pCancel = b.hub.setTheme('console', false);
  assert.equal(b.hubEl.classList.contains('open'), true);
  await b.hub.setTheme('padrao', false);
  assert.equal(b.hubEl.classList.contains('open'), false);
  b.sandbox.window.FORK_FOCUS = {};
  let mounted = false;
  b.sandbox.window.FORK_CONSOLE = { isMounted: () => mounted, mount: () => { mounted = true; }, unmount: () => { mounted = false; } };
  while (b.pending.length) {
    b.pending.shift().onload();
    await new Promise(r => setImmediate(r));
  }
  await pCancel;
  assert.equal(b.hub.getTheme(), 'padrao');
  assert.equal(b.hubEl.classList.contains('open'), false);
  assert.equal(mounted, false);
});

test('Console header: primeiro RB ao iniciar troca de Início para Biblioteca de primeira (sem precisar apertar duas vezes)', async () => {
  const actions = [];
  let nowMs = 1000;
  const hubEl = { classList: { _s: new Set(['open']), contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } }, innerHTML: '', setAttribute() {}, querySelector() { return null; } };
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    performance: { now: () => nowMs },
    navigator: { getGamepads: () => [] },
    MutationObserver: class { observe() {} disconnect() {} },
    document: { body: { contains: () => true, appendChild() {} }, activeElement: null, getElementById: id => (id === 'forkHub' ? hubEl : null), querySelectorAll: () => [], addEventListener: () => {} }
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.BS_FORK_BRIDGE = { getShelves: () => [], playSfx: () => {}, openGuide: () => {} };
  sandbox.window.FORK_FOCUS = {};
  sandbox.window.FORK_CONSOLE = {
    isMounted: () => true,
    mount() {},
    unmount() {},
    setInputMode() {},
    handle: act => { actions.push(act); return true; },
    refreshLibrary: () => {}
  };
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  await sandbox.window.FORK_HUB.setTheme('console', false);

  const mkPad = pressedIdx => ({
    index: 0,
    id: 'Xbox Wireless Controller',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressedIdx.includes(i) }))
  });

  // Passa do cooldown inicial de setTheme (300 ms); controle acorda no 1º aperto de RB sem gamepadconnected prévio
  nowMs = 1500;
  sandbox.window.FORK_HUB.pad(mkPad([5]), nowMs);
  assert.deepEqual(actions, ['rb'], 'primeiro RB no pad recém-acordado deve trocar direto de Início para Biblioteca');

  // Solta RB e simula engasgo de 1500 ms no boot antes do próximo aperto de RB
  nowMs = 1550;
  sandbox.window.FORK_HUB.pad(mkPad([]), nowMs);
  nowMs = 3050;
  sandbox.window.FORK_HUB.pad(mkPad([5]), nowMs);
  assert.deepEqual(actions, ['rb', 'rb'], 'engasgo de 1,5 s no boot não deve engolir o aperto seguinte de RB');
});

test('Abertura por plataforma: encadeia passos sem pular toda a cena num único tick e aquece o 1º quadro 3D', () => {
  const boot3dSrc = read('renderer/fork/theme/console-boot-3d.js');
  assert.match(boot3dSrc, /draw\(1,\s*1\);\s*renderer\.render\(scene,\s*camera\);\s*setStep\(1\);/, 'console-boot-3d deve renderizar o 1º quadro antes da linha do tempo começar');

  const scheduled = [];
  let nextId = 1;
  const fakeStage = {
    className: '',
    dataset: {},
    style: { setProperty() {} },
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, f) { if (f === undefined ? !this._s.has(c) : f) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); }
    },
    setAttribute() {},
    querySelector(sel) {
      if (sel === '.fkba-room canvas') return { width: 1600, height: 900, getContext: () => ({ clearRect() {}, fillRect() {}, beginPath() {}, lineTo() {}, closePath() {}, fill() {}, createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) }) };
      if (sel === '.fkba-canvas') return { cloneNode: () => ({}), replaceWith() {} };
      return { style: {}, textContent: '', getBoundingClientRect: () => ({ left: 0, right: 200, top: 0, width: 200, height: 300 }) };
    },
    getBoundingClientRect: () => ({ left: 0, width: 1280, top: 0, height: 720 })
  };
  const fakeRoot = {
    id: 'fkba-root',
    isConnected: true,
    parentNode: null,
    style: {},
    offsetWidth: 1280,
    classList: { add() {}, remove() {} },
    setAttribute() {},
    appendChild() {},
    querySelector: sel => (sel === '.fkba' ? fakeStage : null)
  };
  const stepsSeen = [];
  const sandbox = {
    console,
    setTimeout: (fn, ms) => { const id = nextId++; scheduled.push({ id, fn, ms }); return id; },
    clearTimeout: id => { const i = scheduled.findIndex(x => x.id === id); if (i >= 0) scheduled.splice(i, 1); },
    document: {
      readyState: 'complete',
      body: { classList: { contains: () => false }, matches: () => false, appendChild(n) { n.parentNode = this; } },
      documentElement: { dataset: {} },
      getElementById: () => fakeRoot,
      createElement: () => fakeStage
    }
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.BS_FORK_BRIDGE = { getConfig: () => ({ ui: { bootAnim: true } }) };
  sandbox.window.FORK_BOOT_3D = {
    available: () => true,
    create: () => ({ setStep: (n, d) => stepsSeen.push([n, d]), resize() {}, dispose() {} })
  };
  vm.runInNewContext(read('renderer/fork/theme/console-boot-anim.js'), sandbox);

  const ok = sandbox.window.FORK_BOOT_ANIM.play({ id: 'g1', title: 'Teste' }, { id: 'ps2', name: 'PS2' });
  assert.equal(ok, true);
  // Ao iniciar: apenas step 1 executou e apenas o timer de abertura (step 2) está agendado
  assert.deepEqual(stepsSeen, [[1, 0]]);
  assert.equal(scheduled.length, 1, 'somente o próximo passo deve ficar pendente por vez (impede empilhar 2->5 após um engasgo)');

  // Avança passo a passo e garante a ordem completa 1 -> 2 -> 3 -> 4 -> 5
  scheduled.shift().fn();
  assert.equal(stepsSeen[stepsSeen.length - 1][0], 2);
  scheduled.shift().fn();
  assert.equal(stepsSeen[stepsSeen.length - 1][0], 3);
  scheduled.shift().fn();
  assert.equal(stepsSeen[stepsSeen.length - 1][0], 4);
  scheduled.shift().fn();
  assert.equal(stepsSeen[stepsSeen.length - 1][0], 5);
});


