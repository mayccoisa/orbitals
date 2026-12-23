'use strict';
// [FORK] O botão Atualizar da página do jogo (23/12/2026): na Steam começa por trás e mostra o andamento nele mesmo;
// na recompilação sai da tela quando o RecompLauncher já atualizou o jogo sozinho.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = f => fs.readFileSync(path.join(__dirname, '../../renderer/fork', f), 'utf8');
const vez = () => new Promise(r => setImmediate(r));
const I18N = { current: () => 'pt', t: (k, p) => String(typeof k === 'object' ? k.other : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)) };

function botao(data = {}) {
  const attrs = {}, span = { textContent: 'Atualizar' };
  return { dataset: data, isConnected: true, removido: false, span, querySelector: () => span, getAttribute: k => attrs[k] || null, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: k => { delete attrs[k]; }, remove() { this.removido = true; }, addEventListener() {} };
}
function steam(resposta) {
  const pedidos = [], timers = [], ouvintes = [];
  let estado = { active: [], queued: [], paused: [], updates: [{ appid: '10' }] };
  const win = { FORK_I18N: I18N, addEventListener() {}, boxshelf: { fork: { steamDownloadsAction: async o => { pedidos.push(o); return resposta; }, steamDownloadsState: async () => estado, onSteamDownloads: cb => { ouvintes.push(cb); } } } };
  win.window = win;
  const doc = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: null, hidden: false };
  vm.runInNewContext(ler('downloads/steam-downloads-ui.js'), { window: win, document: doc, console, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: i => { if (timers[i - 1]) timers[i - 1].fn = () => {}; }, setInterval: () => 0, clearInterval() {} });
  const ui = win.FORK_STEAM_DOWNLOADS;
  return { ui, pedidos, timers, async muda(e) { estado = { active: [], queued: [], paused: [], updates: [], ...e }; await ui.refresh(true); } };
}

test('Steam: um clique começa a atualização e o botão acompanha até o fim', async () => {
  const s = steam({ ok: true }), b = botao();
  await s.ui.startUpdate('10', b);
  assert.deepEqual(JSON.parse(JSON.stringify(s.pedidos)), [{ action: 'update', appid: '10' }]);
  assert.equal(b.span.textContent, 'Iniciando…');
  await s.ui.startUpdate('10', b);
  assert.equal(s.pedidos.length, 1, 'clique repetido não manda de novo');
  await s.muda({ active: [{ appid: '10', state: 'downloading', progressPct: 42 }] });
  assert.equal(b.span.textContent, 'Baixando 42%');
  await s.muda({});
  assert.equal(b.span.textContent, 'Atualizado');
  assert.equal(b.getAttribute('aria-busy'), null);
});

test('Steam: jogo com mods, ou Steam que não começa, passa a abrir a fila', async () => {
  const m = steam({ ok: true, mods: true }), b = botao();
  await m.ui.startUpdate('10', b);
  assert.equal(b.span.textContent, 'Jogo com mods: atualize pela Steam');
  const s = steam({ ok: true }), c = botao();
  await s.ui.startUpdate('10', c);
  s.timers.find(x => x.ms > 20000).fn();
  assert.equal(c.span.textContent, 'A Steam não começou: abrir a fila');
  await s.ui.startUpdate('10', c); await vez();
  assert.equal(s.pedidos[1].action, 'openDownloads');
});

test('Recompilação: o botão some se a versão nova já está instalada e fica se ainda falta', async () => {
  const abre = async (estado, foco) => {
    const b = botao({ recompUpdate: 'launcher', recompId: 'rl-mkw' });
    const win = { FORK_I18N: I18N, boxshelf: { fork: { recompCheck: async () => estado } } };
    win.window = win;
    vm.runInNewContext(ler('recomp/recomp-ui.js') + '\n;window.R = typeof FORK_RECOMP !== "undefined" ? FORK_RECOMP : window.FORK_RECOMP;', { window: win, document: { activeElement: foco ? b : null, querySelectorAll: () => [] }, console, setTimeout });
    win.R.wire({ querySelectorAll: s => (/recomp-update/.test(s) ? [b] : []), querySelector: () => null }, { id: 'rl-mkw', recomp: { update: true } });
    await vez(); await vez();
    return b;
  };
  assert.equal((await abre({ update: false, version: 'v0.1.27' })).removido, true);
  assert.equal((await abre({ update: true, version: 'v0.1.26' })).removido, false);
  const f = await abre({ update: false, version: 'v0.1.27' }, true);
  assert.deepEqual([f.removido, f.span.textContent], [false, 'Já está na versão v0.1.27'], 'com o foco nele, não some embaixo do dedo');
});
