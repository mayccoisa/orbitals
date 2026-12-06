'use strict';
// Páginas custom de Configurações (BS_SETPAGES) dividem um contêiner só, o E.cp do settings.js.
// Ao trocar de uma página custom direto para outra, o settings.js não limpava o contêiner nem o
// estado que cada página guarda nele (_on, _oaView): Conquistas abria em branco e Memory Card ou
// Modo Console podiam mostrar o conteúdo da página anterior. Aqui rodam as funções reais do
// settings.js (cpClear e cpSwap), Conquistas e Nuvem reais, e Memory Card e Modo Console com a
// mesma guarda de repintura que os módulos deles usam (`hostEl !== container || !container._on`).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const settingsSrc = read('renderer/settings.js');
const linha = nome => {
  const m = settingsSrc.match(new RegExp('^function ' + nome + '\\(.*$', 'm'));
  assert.ok(m, `settings.js precisa da função ${nome}`);
  return m[0];
};
const espera = () => new Promise(r => setTimeout(r, 15));

function montar() {
  let html = '';
  const tem = sel => sel.split(',').some(s => {
    s = s.trim();
    if (s.startsWith('[')) return html.includes(s.slice(1, -1));
    if (s.startsWith('.')) return new RegExp('class="[^"]*\\b' + s.slice(1) + '\\b').test(html);
    return false;
  });
  const cp = {
    isConnected: true,
    get innerHTML() { return html; },
    set innerHTML(v) { html = String(v || ''); },
    querySelector: sel => (tem(sel) ? { dataset: {}, remove() {} } : null),
    querySelectorAll: () => [],
    contains: () => false
  };
  const nunca = () => new Promise(() => {});
  const sandbox = {
    console, setTimeout, clearTimeout, E: { cp },
    addEventListener() {},
    document: { body: { contains: () => true }, head: { appendChild() {} }, createElement: () => ({}), addEventListener() {}, querySelector: () => null, activeElement: null },
    boxshelf: {
      fork: {
        hubState: async () => ({ hubEnabled: true, hasKey: false, maskedKey: '', deviceName: '', savesPreview: { games: 0, files: 0, totalMb: 0 } }),
        hubLogs: async () => ({ lines: [] }),
        onHubState: () => () => {},
        achievementsList: nunca,
        onAchievementsChanged: () => () => {},
        onAchievementsSyncProgress: () => () => {}
      }
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('renderer/fork/util/esc.js'), sandbox);
  vm.runInNewContext(read('renderer/fork/cloud/cloud-ui.js'), sandbox);
  vm.runInNewContext(read('renderer/fork/achievements/achievements-ui.js'), sandbox);
  // mesma guarda de memory-card-ui.js e console-boot-ui.js
  const fake = (marca) => {
    let hostEl = null;
    return { render(c) { if (hostEl !== c || !c._on) { hostEl = c; c._on = true; c.innerHTML = `<div ${marca}>${marca}</div>`; } }, hide() {} };
  };
  const P = sandbox.BS_SETPAGES;
  P.memorycard = fake('data-mc');
  P.consoleboot = fake('data-cb');
  return { sandbox, cp, P, html: () => html };
}

const MARCA = { achievements: 'Carregando conquistas', memorycard: 'data-mc', consoleboot: 'data-cb', hubcloud: 'data-hcroot' };

function ligarSettings(m) {
  vm.runInNewContext(linha('cpClear') + '\n' + linha('cpSwap'), m.sandbox);
  const { sandbox, cp, P } = m;
  return {
    // caminho do render() quando a seção atual é página custom
    abrir: async k => { sandbox.cpSwap(P[k]); P[k].render(cp, { play() {} }, false); await espera(); },
    // fechar Configurações
    fechar: () => sandbox.cpClear()
  };
}

function soDela(m, k) {
  const html = m.html();
  assert.ok(html.includes(MARCA[k]), `${k} deveria estar na tela, veio: ${html.slice(0, 80) || '(em branco)'}`);
  for (const outra in MARCA) if (outra !== k) assert.ok(!html.includes(MARCA[outra]), `${k} com conteúdo velho de ${outra}`);
}

test('settings.js troca de página custom e fecha pelo mesmo cpClear', () => {
  assert.match(settingsSrc, /cpSwap\(cp\);try\{cp\.render\(E\.cp/, 'render passa pelo cpSwap antes de desenhar');
  assert.match(settingsSrc, /else if\(E\.cp&&E\.cp\._cpk\)cpClear\(\)/, 'sair para seção comum limpa');
  assert.match(settingsSrc, /closing=true;[^\n]*\n\s*cpClear\(\);/, 'fechar Configurações limpa');
});

test('reabrir Configurações caindo em Conquistas mostra a página', async () => {
  const m = montar();
  const s = ligarSettings(m);
  await s.abrir('achievements');
  soDela(m, 'achievements');
  for (let i = 0; i < 3; i++) { s.fechar(); assert.equal(m.html(), ''); await s.abrir('achievements'); soDela(m, 'achievements'); }
});

test('Memory Card direto para Conquistas, Modo Console e Nuvem, e de volta', async () => {
  const m = montar();
  const s = ligarSettings(m);
  const ordem = ['memorycard', 'achievements', 'memorycard', 'consoleboot', 'memorycard', 'hubcloud', 'memorycard',
    'achievements', 'consoleboot', 'hubcloud', 'achievements', 'hubcloud', 'consoleboot', 'achievements'];
  for (const k of ordem) { await s.abrir(k); soDela(m, k); }
  s.fechar();
  await s.abrir('consoleboot');
  soDela(m, 'consoleboot');
});

test('Conquistas recria a vista quando o contêiner foi limpo por fora', async () => {
  const m = montar();
  await m.P.achievements.render(m.cp);
  soDela(m, 'achievements');
  // limpeza antiga do settings.js: zera o HTML sem passar pelo hide()
  m.cp._on = false; m.cp.innerHTML = '';
  m.P.achievements.render(m.cp);
  soDela(m, 'achievements');
});
