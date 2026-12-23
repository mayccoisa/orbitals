'use strict';
// [FORK] Redesign estilo PS5 das Configurações do Modo Console:
// Nível 1 (lista centralizada), Nível 2 (duas colunas Master-Detail), seletor centralizado unificado
// com bandeiras SVG / ícones / amostras e respeito às regras de padrao-visual (peso <= 600, zero emojis).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const JS = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'theme', 'console-settings.js'), 'utf8');
const ROWS = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'theme', 'console-settings-rows.js'), 'utf8');
const PS5 = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'theme', 'console-settings-ps5.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'theme', 'console-settings.css'), 'utf8');

test('console-settings PS5: possui Nível 1 (.fkcs-l1), Nível 2 (.fkcs-body) e seletor centralizado (.fkcs-picker)', () => {
  assert.match(JS + PS5, /class="fkcs-l1"/, 'Nível 1 de categorias presente');
  assert.match(JS, /class="fkcs-body"/, 'Nível 2 em duas colunas presente');
  assert.match(JS + PS5, /class="fkcs-picker"/, 'seletor centralizado estilo PS5 presente');
  assert.match(JS, /class="fkcs-shell fkcs-panel"/, 'mantém .fkcs-shell e .fkcs-panel para regressão');
});

test('console-settings PS5: todo select em buildRows tem especificação em selectSpec para abrir no seletor unificado', () => {
  const buildMatch = ROWS.match(/function buildRows\(catId, [^\n]*[\s\S]*?return \[\];\s*\}/);
  assert.ok(buildMatch, 'buildRows encontrado');
  const selectIds = [...buildMatch[0].matchAll(/id:\s*'([a-zA-Z0-9_]+)'[^}]*type:\s*'select'/g)].map(m => m[1]);
  assert.ok(selectIds.length >= 10, `esperado ao menos 10 seletores, achou ${selectIds.length}`);
  const specMatch = JS.match(/function selectSpec\(rowId\)[\s\S]*?return null;\s*\}/);
  assert.ok(specMatch, 'selectSpec encontrado');
  const missing = selectIds.filter(id => !specMatch[0].includes(`rowId === '${id}'`));
  assert.deepEqual(missing, [], 'todo select de buildRows precisa abrir no seletor unificado');
});

test('console-settings PS5: bandeiras do seletor de idioma são SVG vetoriais (zero emojis)', () => {
  assert.match(PS5, /const FLAGS = \{/, 'mapa de bandeiras SVG presente');
  assert.match(PS5, /class="fkcs-flag/, 'renderiza bandeira SVG na linha e no seletor');
  assert.doesNotMatch(JS + PS5, /[\u{1F1E6}-\u{1F1FF}]/u, 'zero emojis de bandeira no código');
});

test('console-settings PS5 CSS: teto de peso de fonte 600 e respeito a perf-low / reduce-motion', () => {
  const weights = [...CSS.matchAll(/font-weight:\s*(\d+)/g)].map(m => Number(m[1]));
  assert.ok(weights.length > 0, 'pesos declarados');
  assert.ok(weights.every(w => w <= 600), `nenhum peso pode passar de 600: ${weights.join(', ')}`);
  assert.match(CSS, /body\.perf-low[\s\S]*transition:\s*none/, 'desliga transições em perf-low');
  assert.match(CSS, /body\.reduce-motion[\s\S]*transition:\s*none/, 'desliga transições em reduce-motion');
});

test('console-settings PS5: toda chave ICONS.* usada em console-settings e ps5 existe como SVG válido (nunca undefined)', () => {
  const vm = require('node:vm');
  const sandbox = { window: {} };
  vm.runInNewContext(PS5, sandbox);
  const icons = sandbox.window.FORK_CONSOLE_SETTINGS_PS5 && sandbox.window.FORK_CONSOLE_SETTINGS_PS5.ICONS;
  assert.ok(icons && typeof icons === 'object', 'FORK_CONSOLE_SETTINGS_PS5.ICONS exportado');
  const used = new Set([
    ...[...JS.matchAll(/\bICONS\.([a-zA-Z0-9_]+)/g)].map(m => m[1]),
    ...[...ROWS.matchAll(/\bicon: '([a-zA-Z0-9_]+)'/g)].map(m => m[1]),
    ...[...PS5.matchAll(/\b(?:ICONS|icons)\.([a-zA-Z0-9_]+)/g)].map(m => m[1])
  ]);
  const missing = [...used].filter(k => typeof icons[k] !== 'string' || !icons[k].includes('<svg'));
  assert.deepEqual(missing, [], `ícones ausentes ou inválidos em FORK_CONSOLE_SETTINGS_PS5.ICONS: ${missing.join(', ')}`);
});
