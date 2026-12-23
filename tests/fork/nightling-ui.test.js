'use strict';
// [FORK] Canal Nightling (NIGHTLING-PLAN, fatia 3): o interruptor existe nos dois modos, nasce desligado
// (a config sem `nightling` conta como desligada) e grava pelo mesmo caminho do atualizador.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const desktop = read('renderer/fork/desktop/desktop-settings.js');
const consolePanel = read('renderer/fork/theme/console-settings.js') + read('renderer/fork/theme/console-settings-rows.js');

test('Desktop: interruptor Nightling nasce desligado e grava { nightling } pelo atualizador', () => {
  assert.match(desktop, /swHtml\('nightling', uCfg\.nightling === true/, 'desligado quando a config não tem o campo');
  assert.match(desktop, /id === 'nightling' && f\.updaterSaveConfig/);
  assert.match(desktop, /updaterSaveConfig\(\{ nightling: next \}\)/);
});

test('Console: interruptor Nightling nasce desligado e grava { nightling } pelo atualizador', () => {
  assert.match(consolePanel, /id: 'nightling', type: 'toggle'[^\n]*on: updCfg\.nightling === true/);
  assert.match(consolePanel, /rowId === 'nightling' && f && f\.updaterSaveConfig/);
  assert.match(consolePanel, /updaterSaveConfig\(\{ nightling: updCfg\.nightling !== true \}\)/);
});

test('os dois modos avisam quando a versão instalada já é uma Nightling', () => {
  assert.match(desktop, /\/-nightling\/i\.test\(curVer\)/);
  assert.match(consolePanel, /\/-nightling\/i\.test\(ver\)/);
});

test('o texto novo tem tradução em inglês', () => {
  const en = read('renderer/fork/i18n/en/desktop.js') + read('renderer/fork/i18n/en.js');
  for (const k of [
    'Participar das versões Nightling',
    'Você está em uma versão Nightling.',
    'Preferência das versões Nightling salva.',
    'Receba melhorias antes, com mais risco de falhas'
  ]) assert.ok(en.includes(k), 'falta a tradução: ' + k);
});
