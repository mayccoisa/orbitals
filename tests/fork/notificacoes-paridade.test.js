'use strict';

// Regra 11 (modos-de-interface): toda opção da central de notificações existe nos dois modos e grava pelo mesmo
// caminho. "Silenciar em jogo" só existia no popover do Desktop.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const R = p => fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', p), 'utf8');
const desktop = R('notifications/notifications-popover.js');
const consoleSrc = R('theme/console-notifications.js');

test('Não perturbe e Silenciar em jogo existem nos dois modos e gravam pelo mesmo IPC', () => {
  for (const [nome, src] of [['Desktop', desktop], ['Console', consoleSrc]]) {
    assert.match(src, /t\('Não perturbe'\)/, `${nome} sem "Não perturbe"`);
    assert.match(src, /t\('Silenciar em jogo'\)/, `${nome} sem "Silenciar em jogo"`);
    assert.match(src, /notificationsSetDnd\(\{\s*dnd:/, `${nome} não grava dnd pelo notificationsSetDnd`);
    assert.match(src, /notificationsSetDnd\(\{\s*dndInGame:/, `${nome} não grava dndInGame pelo notificationsSetDnd`);
  }
});

test('no Console o Silenciar em jogo é alcançável pelo controle e não desenha glifo no botão', () => {
  const m = consoleSrc.match(/<button[^>]*data-cdnd-game[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(m, 'botão data-cdnd-game ausente');
  assert.match(m[0], /data-fx\b/);
  assert.match(m[0], /data-fx-group="notif-head"/);
  assert.match(m[0], /data-fx-hints="ok:/);
  assert.doesNotMatch(m[1], /glyph|fkc-g\b/);
});

test('as strings novas do Console têm tradução em inglês', () => {
  const en = R('i18n/en/console.js');
  for (const k of ['Silenciar em jogo', 'Silenciar em jogo: Ativo', 'Alternar Silenciar em jogo']) assert.ok(en.includes(`"${k}":`), k);
});
