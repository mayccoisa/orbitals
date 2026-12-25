'use strict';
// [FORK] accounts-ui.js: a conta ativa (profiles.json) e o espelho dela na configuração (nome, avatar, favoritos e jogos
// escondidos) não podem discordar. Em 25/12/2026 a tela mostrava uma conta e a ativa era outra, e trocar de
// conta gravaria os favoritos de uma por cima dos da outra.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'accounts', 'accounts-ui.js'), 'utf8');
const copia = v => JSON.parse(JSON.stringify(v));

// A tela guarda uma cópia da configuração (cfgInfo no app.js) e grava essa cópia inteira a cada ajuste.
function casa({ ativa, autoLogin = 'p1', ui, favA = ['a', 'b', 'c'], favB = ['x'] }) {
  const contas = { active: ativa, autoLogin, accounts: [
    { id: 'p1', name: 'Conta A', avatar: 'fork/avatars/avatar-02.png', favorites: favA, hidden: ['h1'] },
    { id: 'p2', name: 'Conta B', avatar: 'fork/avatars/avatar-40.png', favorites: favB }] };
  let disco = { ui: copia(ui) }, gravou = 0;
  const memoria = copia(disco);
  const win = {
    FORK_ESC: String, dispatchEvent() {}, CustomEvent: function C(n) { this.type = n; },
    FORK_MODAL: { top: () => null, open: () => ({ isConnected: true, _fkClose() {}, querySelector: () => null, querySelectorAll: () => [] }) },
    BS_FORK_BRIDGE: { getConfig: () => memoria, reapplyLibrary: async () => {} },
    boxshelf: {
      getConfig: async () => ({ config: copia(disco) }), saveConfig: async c => { gravou++; disco = copia(c); },
      fork: {
        profilesList: async () => copia(contas),
        profilesUpdate: async p => { const a = contas.accounts.find(x => x.id === p.id); for (const k of ['favorites', 'hidden']) if (p[k]) a[k] = copia(p[k]); return copia(a); },
        profilesSwitch: async id => { contas.active = id; return copia(contas); }
      }
    }
  };
  const ctx = vm.createContext({ window: win, console, setTimeout, document: { getElementById: () => ({}), head: { appendChild() {} }, createElement: () => ({}) } });
  vm.runInContext(src, ctx);
  const conta = id => contas.accounts.find(a => a.id === id);
  return { win, contas, conta, memoria, disco: () => disco, gravou: () => gravou, telaGravaAjuste: () => win.boxshelf.saveConfig(memoria) };
}
const UI_B = { profileName: 'Conta B', profileAvatar: 'fork/avatars/avatar-40.png', favorites: ['x', 'novo'], hidden: [], volume: 7 };
const UI_A = { profileName: 'Conta A', profileAvatar: 'fork/avatars/avatar-02.png', favorites: ['a', 'b', 'c', 'novo'], hidden: ['h1'], volume: 7 };
const quem = ui => [ui.profileName, ui.profileAvatar, ui.favorites, ui.hidden];

test('contas: a entrada automática do Desktop atualiza também a cópia da tela, e o próximo ajuste não traz a outra conta de volta', async () => {
  const c = casa({ ativa: 'p2', ui: UI_B });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin(); // o Desktop chama sem getConfig
  assert.equal(c.contas.active, 'p1');
  await c.telaGravaAjuste();
  assert.deepEqual(quem(c.disco().ui), ['Conta A', 'fork/avatars/avatar-02.png', ['a', 'b', 'c'], ['h1']]);
  assert.deepEqual(c.conta('p2').favorites, ['x', 'novo'], 'a conta que saiu guardou a lista dela');
});

test('contas: espelho com a outra conta é corrigido ao abrir, sem perder favorito de ninguém', async () => {
  const c = casa({ ativa: 'p1', ui: UI_B });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  for (const ui of [c.disco().ui, c.memoria.ui]) assert.deepEqual(quem(ui), ['Conta A', 'fork/avatars/avatar-02.png', ['a', 'b', 'c'], ['h1']]);
  assert.equal(c.disco().ui.volume, 7);
  assert.deepEqual(c.conta('p2').favorites, ['x', 'novo'], 'o que estava na tela era da Conta B e volta para ela');
  assert.deepEqual(c.conta('p1').favorites, ['a', 'b', 'c']);
});

test('contas: trocar com o espelho errado não grava os favoritos de uma conta por cima da outra', async () => {
  const c = casa({ ativa: 'p1', autoLogin: 'p2', ui: UI_B });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.equal(c.contas.active, 'p2');
  assert.deepEqual(c.conta('p1').favorites, ['a', 'b', 'c']);
  assert.deepEqual(quem(c.disco().ui), ['Conta B', 'fork/avatars/avatar-40.png', ['x', 'novo'], []]);
});

test('contas: tudo certo ao abrir não grava nada, e a lista nova da tela não é trocada pela antiga da conta', async () => {
  const c = casa({ ativa: 'p1', ui: UI_A });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.equal(c.gravou(), 0);
  assert.deepEqual(c.memoria.ui.favorites, ['a', 'b', 'c', 'novo']);
});

test('contas: nome que não é de conta nenhuma recebe o nome da conta ativa e mantém os favoritos da tela', async () => {
  const c = casa({ ativa: 'p1', ui: { ...UI_A, profileName: 'Nome antigo' } });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.deepEqual(quem(c.disco().ui), ['Conta A', 'fork/avatars/avatar-02.png', ['a', 'b', 'c', 'novo'], ['h1']]);
});

test('contas: quem nunca escolheu nome continua sem nome na configuração', async () => {
  const c = casa({ ativa: 'p1', ui: { favorites: ['a'], hidden: [] } });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.equal(c.gravou(), 0);
});

test('contas: só o nome igual ao de outra conta não prova dono; as listas se juntam e a outra conta não muda', async () => {
  for (const autoLogin of ['p1', 'p2']) { // corrigindo o espelho e trocando de conta
    const c = casa({ ativa: 'p1', autoLogin, ui: { ...UI_A, profileName: 'Conta B', favorites: ['novo'] } });
    await c.win.FORK_ACCOUNTS.ensureAutoLogin();
    const dele = autoLogin === 'p1' ? c.disco().ui.favorites : c.conta('p1').favorites;
    assert.deepEqual(dele, ['a', 'b', 'c', 'novo']);
    assert.deepEqual(c.conta('p2').favorites, ['x']);
    assert.equal(c.disco().ui.profileName, autoLogin === 'p1' ? 'Conta A' : 'Conta B');
  }
});

test('contas: nome comprido, que a conta guarda cortado, ainda é a mesma conta', async () => {
  const c = casa({ ativa: 'p1', ui: { ...UI_B, profileName: 'Conta  B' } });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.deepEqual([c.disco().ui.favorites, c.conta('p2').favorites], [['a', 'b', 'c'], ['x', 'novo']]);
});

test('contas: dono incerto soma as listas, nunca apaga favorito de ninguém', async () => {
  // nome que não é de conta nenhuma, com o avatar da outra
  let c = casa({ ativa: 'p1', ui: { ...UI_B, profileName: 'Sem dono' } });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.deepEqual(c.disco().ui.favorites, ['a', 'b', 'c', 'x', 'novo']);
  // a conta A se chamou "Conta B" (recusado na conta) usando o mesmo avatar: a lista da B continua lá
  c = casa({ ativa: 'p1', autoLogin: 'p2', favB: ['x', 'y'], ui: { ...UI_B, favorites: ['a', 'b', 'c'] } });
  await c.win.FORK_ACCOUNTS.ensureAutoLogin();
  assert.deepEqual([c.conta('p1').favorites, c.conta('p2').favorites], [['a', 'b', 'c'], ['x', 'y', 'a', 'b', 'c']]);
});
