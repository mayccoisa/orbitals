'use strict';
// [FORK] Fatia 1 do IMPORTAR-LOJAS-PLAN: regras puras de jogos não instalados, contagens e selo Novo.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../../renderer/fork/util/lojas-rules.js');

const inst = (id, source) => ({ id, title: id, source });
const steamNI = [
  { gameId: 'steam-10', appid: '10', title: 'Hades', coverUrl: 'c10' },
  { gameId: 'steam-20', appid: '20', title: 'Celeste', coverUrl: 'c20' }
];

test('mesclar: não instalados da Steam entram na estante da Steam com installed:false', () => {
  const plats = [{ id: 'steam', name: 'Steam', games: [inst('steam-1', 'steam')] }, { id: 'snes', games: [inst('snes:a')] }];
  const out = R.mergeNotInstalled(plats, steamNI);
  const st = out.find(p => p.id === 'steam');
  assert.strictEqual(st.games.length, 3);
  const g = st.games.find(x => x.id === 'steam-10');
  assert.strictEqual(g.installed, false);
  assert.strictEqual(g.appid, '10');
  assert.strictEqual(g.source, 'steam');
  // nenhum outro jogo muda: ausência do campo = instalado
  assert.strictEqual('installed' in st.games[0], false);
  assert.strictEqual(out.find(p => p.id === 'snes').games.length, 1);
  // a entrada original não é alterada
  assert.strictEqual(plats[0].games.length, 1);
});

test('mesclar: jogo que já aparece instalado não duplica; estante da Steam nasce se faltar', () => {
  const plats = [{ id: 'snes', games: [inst('snes:a')] }];
  const out = R.mergeNotInstalled(plats, steamNI);
  assert.strictEqual(out[0].id, 'steam');
  assert.strictEqual(out[0].games.length, 2);
  const out2 = R.mergeNotInstalled([{ id: 'steam', games: [inst('steam-10', 'steam')] }], steamNI);
  assert.strictEqual(out2[0].games.length, 2);
  assert.strictEqual(out2[0].games.find(g => g.id === 'steam-10').installed, undefined);
  assert.deepStrictEqual(R.mergeNotInstalled(plats, []), plats);
});

test('isInstalled e visíveis: filtro por biblioteca desligado por padrão', () => {
  const games = [inst('a'), { id: 'b', installed: false }];
  assert.strictEqual(R.isInstalled(games[0]), true);
  assert.strictEqual(R.isInstalled(games[1]), false);
  assert.strictEqual(R.showNotInstalled({}, 'steam'), false);
  assert.strictEqual(R.showNotInstalled({ steam: true }, 'steam'), true);
  assert.strictEqual(R.showNotInstalled({ steam: true }, 'all'), false);
  assert.deepStrictEqual(R.visibleGames(games, false).map(g => g.id), ['a']);
  assert.strictEqual(R.visibleGames(games, true).length, 2);
  assert.deepStrictEqual(R.setShowNotInstalled({ steam: true }, 'all', true), { steam: true, all: true });
  assert.deepStrictEqual(R.setShowNotInstalled({ steam: true }, 'steam', false), {});
});

test('contagem do card: instalados de total; sem não instalados só o total', () => {
  const games = [inst('a'), inst('b'), { id: 'c', installed: false }];
  assert.deepStrictEqual(R.countLibrary(games), { installed: 2, total: 3, hidden: 1 });
  assert.strictEqual(R.countLabel(R.countLibrary(games)), '2 de 3 instalados');
  assert.strictEqual(R.countLabel(R.countLibrary([inst('a')])), '1 jogo');
  assert.strictEqual(R.countLabel(R.countLibrary([inst('a'), inst('b')])), '2 jogos');
  assert.strictEqual(R.hiddenLabel(1), '1 não instalado escondido');
  assert.strictEqual(R.hiddenLabel(12), '12 não instalados escondidos');
  assert.strictEqual(R.newLabel(0), '');
  assert.strictEqual(R.newLabel(3), '3 novos');
});

test('bibliotecas na Configuração: só as de loja de PC com conta e a Toda a Biblioteca', () => {
  const plats = [{ id: 'all' }, { id: 'steam' }, { id: 'epic' }, { id: 'snes' }];
  assert.deepStrictEqual(R.settingsLibraries(plats, ['steam']).map(l => l.id), ['all', 'steam']);
  assert.strictEqual(R.settingsLibraries(plats, ['steam'])[0].name, 'Toda a Biblioteca');
  assert.deepStrictEqual(R.settingsLibraries(plats, []), []);
});

test('selo Novo: primeira varredura não marca ninguém; depois, novo por 14 dias ou até abrir', () => {
  const DIA = 86400000;
  const t0 = 1_000_000_000_000;
  let st = R.recordSeen(null, ['a', 'b'], t0);
  assert.strictEqual(R.isNew(st, 'a', t0), false);
  st = R.recordSeen(st, ['a', 'b', 'c'], t0 + DIA);
  assert.strictEqual(R.isNew(st, 'c', t0 + DIA), true);
  assert.strictEqual(R.isNew(st, 'a', t0 + DIA), false);
  assert.strictEqual(R.isNew(st, 'c', t0 + 15 * DIA), false);
  const aberto = R.markOpened(st, 'c');
  assert.strictEqual(R.isNew(aberto, 'c', t0 + 2 * DIA), false);
  // gravar de novo não muda a primeira vez
  const st2 = R.recordSeen(st, ['c'], t0 + 5 * DIA);
  assert.strictEqual(st2.seen.c, st.seen.c);
  assert.strictEqual(R.recordSeen(st2, ['c'], t0 + 6 * DIA), st2, 'sem id novo devolve o mesmo objeto (nada a gravar)');
  assert.strictEqual(R.countNew(st, ['a', 'c'], t0 + DIA), 1);
});
