'use strict';
// Na Nightling, a seção Apps fica só com os testes de unidade (pedido do dono, 24/12/2026). Os roteiros dela rodam na estável.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFile } = require('node:child_process');

const RODAR = path.join(__dirname, '..', '..', 'scripts', 'regressao', 'rodar.mjs');
const lista = (...args) => new Promise((ok, no) => execFile(process.execPath, [RODAR, '--listar', ...args], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true },
  (e, out) => (e ? no(e) : ok(out.trim().split(/\r?\n/).map(l => l.split('\t')[1])))));

test('roteiro da Nightling: sai só a seção Apps; a estável e o pedido por nome continuam com ela', async () => {
  const [estavel, nightling, pedido] = await Promise.all([lista(), lista('--nightling'), lista('--nightling', '--caso', 'fluxo-apps-secao')]);
  const apps = estavel.filter(id => id.startsWith('fluxo-apps-'));
  assert.ok(apps.length >= 6, 'a estável roda Apps');
  assert.deepEqual(nightling, estavel.filter(id => !apps.includes(id)));
  assert.deepEqual(pedido, ['fluxo-apps-secao']);
});
