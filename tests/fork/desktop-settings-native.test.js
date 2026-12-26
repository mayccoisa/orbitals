'use strict';
// [FORK] Configurações nativas do Desktop (rascunho-2, telas 3 a 5): seções na ordem do rascunho,
// carga sob demanda, e gravação pelas MESMAS chaves que o Console e o painel antigo usam.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function loadNative(cfg, fork = {}) {
  const saved = [];
  const window = {
    BS_FORK_BRIDGE: { getConfig: () => cfg, getShelves: () => [{ id: 'gc', name: 'GameCube', games: [{}, {}, { kind: 'app' }] }, { id: 'ps2', name: 'PlayStation 2', games: [{}] }, { id: 'n64', name: 'N64', games: [] }] },
    boxshelf: { saveConfig: c => { saved.push(JSON.parse(JSON.stringify(c))); return Promise.resolve(c); }, pick: () => Promise.resolve('D:\\ROMs\\PS2'), scan: () => Promise.resolve(), fork }
  };
  vm.runInNewContext(read('renderer/fork/recomp/recomp-setrows.js'), { window, console });
  vm.runInNewContext(read('renderer/fork/local/fan-games-ui.js'), { window, console });
  vm.runInNewContext(read('renderer/fork/util/emuladores.js'), { window, console });
  vm.runInNewContext(read('renderer/fork/desktop/desktop-settings-native.js'), { window, console });
  return { N: window.FORK_DESKTOP_SETTINGS_NATIVE, saved };
}

const baseCfg = () => ({
  systems: { n64: { enabled: true, romDirs: [] }, gc: { enabled: true, romDirs: ['E:\\Jogos\\GameCube'], emulator: 'C:\\Emus\\Dolphin\\Dolphin.exe' }, ps2: { enabled: true, romDirs: [], emulator: '' }, off: { enabled: false, romDirs: [] } },
  steam: { enabled: true, path: '', hideTools: true },
  pc: { epic: true, gog: false, xbox: true },
  ra: { user: '', key: '', enabled: true },
  ui: { lib3d: true, repackTab: true, buttons: 'auto' }
});

test('seções na ordem do rascunho, com divisor antes do Registro de alterações', () => {
  const src = read('renderer/fork/desktop/desktop-settings.js');
  const ids = [...src.matchAll(/\{ id: '(\w+)', label: (?:t\()?'([^']+)'/g)].map(m => m[2]);
  assert.deepEqual(ids, ['Geral', 'Biblioteca', 'Conquistas', 'Perfis e conta', 'Aparência e som', 'Controle', 'Enquanto joga', 'Saves e capturas', 'Atualizações e downloads', 'Registro de alterações', 'Sobre']);
  assert.match(src, /id: 'changelog'[^}]*divider: true/);
  assert.doesNotMatch(src, /Configurar emuladores|Ajustar no sistema/);
  assert.equal((src.match(/data-ds-act="openUpstream"/g) || []).length, 1, 'um só link para o painel completo');
});

test('módulo nativo carrega sob demanda, nunca pelo index.html', () => {
  assert.doesNotMatch(read('renderer/index.html'), /desktop-settings-native/);
  assert.match(read('renderer/fork/desktop/desktop-settings.js'), /js\.src = 'fork\/desktop\/desktop-settings-native\.js'/);
});

test('Biblioteca: tabela de consoles ativos, console sem pasta pede Escolher pasta', () => {
  const { N } = loadNative(baseCfg());
  const html = N.render('library', { local: { pastas: ['D:\\Jogos PC'] } });
  assert.match(html, /GameCube/);
  assert.match(html, /2 jogos/);
  assert.match(html, /Dolphin\.exe/);
  assert.match(html, /class="fkdn-warn" data-dn-rom="ps2">Escolher pasta/);
  assert.doesNotMatch(html, /data-dn-rom="off"/);
  assert.match(html, /<option value="n64">/, 'console sem jogo nem pasta vai para Adicionar console');
  assert.match(html, /Mostra a aba de repacks na Biblioteca/);
  assert.doesNotMatch(html, /Plataformas/);
});

test('Biblioteca grava pasta de ROMs e toggle de loja em cfg via saveConfig', async () => {
  const cfg = baseCfg();
  const { N, saved } = loadNative(cfg);
  await N._onRom('ps2');
  assert.deepEqual(saved.at(-1).systems.ps2.romDirs, ['D:\\ROMs\\PS2']);
  await N._onSwitch('pc.gog', true, {});
  assert.equal(saved.at(-1).pc.gog, true);
  await N._onSwitch('ui.repackTab', false, {});
  assert.equal(saved.at(-1).ui.repackTab, false);
});

test('Conquistas e Controle gravam pelas APIs do Console', async () => {
  const calls = [];
  const fork = {
    achievementsSaveSettings: p => { calls.push(['ach', p]); return Promise.resolve({}); },
    guideSetConfig: p => { calls.push(['guide', p]); return Promise.resolve({ config: p }); }
  };
  const cfg = baseCfg();
  const { N, saved } = loadNative(cfg, fork);
  await N._onSwitch('ach.toastSound', false, {});
  await N._onSelect('ach.toastPosition', 'top-right');
  await N._onSwitch('guide.holdR3ToOpen', false, {});
  await N._onSelect('ui.buttons', 'ps');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['ach', { toastSound: false }], ['ach', { toastPosition: 'top-right' }], ['guide', { holdR3ToOpen: false }]]);
  assert.equal(saved.at(-1).ui.buttons, 'ps');
  const html = N.render('achievements', { steamDl: { config: { hasApiKey: true, steamId: '7656' } } });
  assert.match(html, /type="password" data-dn-in="steam\.key" value=""/, 'chave nunca volta para a tela');
});

test('CSS nativo: sem travessão, peso até 600, sem sombra nem borda colorida', () => {
  const css = read('renderer/fork/desktop/desktop-settings.css');
  const tail = css.slice(css.indexOf('Configurações nativas'));
  assert.doesNotMatch(tail.replace(/box-shadow: var\(--fk-anel-faixa\)/g, ''), /box-shadow|border-left|font-weight: ?[7-9]00/);
  const js = read('renderer/fork/desktop/desktop-settings-native.js');
  assert.doesNotMatch(js.replace(/\/\/.*$/gm, ''), / — | – /);
});
