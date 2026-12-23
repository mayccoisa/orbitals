'use strict';
// [FORK] IMPORTAR-LOJAS-PLAN D9 (fatia 2): a regra pura do card único por jogo.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../renderer/fork/util/mesmo-jogo.js');
const { titleKey } = require('../../main/fork/util/game-identity.js');

const g = (id, title, installed) => ({ id, title, ...(installed === false ? { installed: false } : {}) });
const P = (id, ...games) => ({ id, name: id, games });
const ids = l => l.map(x => x.id);

test('titleKey da tela é igual ao do game-identity (uma regra só de "mesmo jogo")', () => {
  for (const s of ['Batman™: Arkham Knight', 'Ōkami HD', '原神', '', null, 'Tom Clancy’s The Division® 2', 'NieR:Automata™']) assert.equal(M.titleKey(s), titleKey(s));
});

test('storeKey: tira só o que a loja acrescenta; edição diferente é outro jogo', () => {
  const same = (a, b) => assert.equal(M.storeKey(a), M.storeKey(b), `${a} = ${b}`);
  const diff = (a, b) => assert.notEqual(M.storeKey(a), M.storeKey(b), `${a} ≠ ${b}`);
  same('Hades', 'HADES™'); same('Forza Horizon 5', 'Forza Horizon 5 Standard Edition'); same('Grounded', 'Grounded (Windows)');
  same('Halo Infinite', 'Halo Infinite - Windows 10 Edition'); same('Ori', 'Ori for Windows 11');
  diff('Control', 'Control Ultimate Edition'); diff('Portal', 'Portal 2'); diff('Resident Evil 4', 'Resident Evil 4 Remastered');
  assert.equal(M.storeKey('Windows Edition') !== '', true, 'o nome inteiro nunca some');
  assert.equal(M.storeKey('原神'), '', 'sem letra latina não casa');
});

test('grupos: só entre lojas de PC, instalada na frente, a mais jogada por último vence', () => {
  const gr = M.groupStores([
    P('snes', g('snes:h', 'Hades')), P('local', g('local:h', 'Hades')),
    P('epic', g('epic-h', 'Hades'), g('epic-u', '原神')), P('steam', g('steam-1', 'Hades', false), g('steam-2', '原神'))
  ]);
  assert.deepEqual(ids(gr.get('steam-1')), ['epic-h', 'steam-1']);
  assert.equal(gr.has('snes:h') || gr.has('local:h') || gr.has('epic-u'), false);
  const two = [P('steam', g('steam-1', 'Hades')), P('epic', g('epic-h', 'Hades'))];
  assert.deepEqual(ids(M.groupStores(two).get('epic-h')), ['steam-1', 'epic-h']);
  assert.deepEqual(ids(M.groupStores(two, id => (id === 'epic-h' ? 9 : 1)).get('epic-h')), ['epic-h', 'steam-1']);
});

test('grupos: dois jogos de mesmo nome na mesma loja não são juntados com ninguém', () => {
  assert.equal(M.groupStores([P('steam', g('a', 'Prey'), g('b', 'Prey')), P('epic', g('c', 'Prey'))]).size, 0);
});

test('oneCard: fica a melhor cópia que está na lista; sem repetido devolve a mesma lista', () => {
  const steam = g('steam-1', 'Hades', false), epic = g('epic-h', 'Hades'), x = g('x', 'X');
  const gr = M.groupStores([P('steam', steam), P('epic', epic)]);
  assert.deepEqual(ids(M.oneCard([steam, x, epic], gr)), ['x', 'epic-h']);
  assert.deepEqual(ids(M.oneCard([steam, x], gr)), ['steam-1', 'x'], 'filtrada por loja, a cópia de lá aparece');
  const l = [x]; assert.equal(M.oneCard(l, gr), l);
  assert.deepEqual(M.oneCard([{ g: steam }, { g: epic }], gr, e => e.g), [{ g: epic }]);
});

test('choose: uma instalada abre direto; duas perguntam; nenhuma pergunta onde instalar', () => {
  const pick = (a, b) => M.choose(M.groupStores([P('steam', g('s', 'H', a)), P('epic', g('e', 'H', b))]), { id: 's' });
  assert.equal(pick(false).go.id, 'e');
  assert.deepEqual([ids(pick().ask), pick().install], [['s', 'e'], false]);
  assert.deepEqual([ids(pick(false, false).ask), pick(false, false).install], [['s', 'e'], true]);
  assert.deepEqual(M.choose(new Map(), { id: 's' }), { go: null });
});
