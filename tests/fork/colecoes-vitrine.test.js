'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const show = require('../../renderer/fork/theme/console-col-show.js');
const cols = require('../../renderer/fork/theme/console-collections.js');
const { PRESETS } = require('../../main/fork/collections');

const presets = PRESETS || cols.DEFAULT_PRESETS;
const jogo = (id, genres, extra) => ({ game: { id, title: id, info: { genres }, ...extra }, shelf: { id: 'pc' } });

test('vitrine: coleção pronta usa a letra do próprio tema', () => {
  assert.equal(show.themeOf({ presetKey: 'racing' }, [], presets), 'racing');
  assert.equal(show.THEMES.racing[0], 'Racing Sans One');
});

test('vitrine: franquia usa o gênero da maioria dos jogos; sem maioria fica na letra padrão', () => {
  const p = [{ key: 'shooter', matchGenres: ['shooter', 'fps'] }, { key: 'fighting', matchGenres: ['fighting', 'luta'] }];
  assert.equal(show.themeOf({ presetKey: '' }, [jogo('a', ['Shooter']), jogo('b', 'FPS; Action'), jogo('c', ['Puzzle'])], p), 'shooter');
  assert.equal(show.themeOf({ presetKey: '' }, [jogo('a', ['Shooter']), jogo('b', []), jogo('c', undefined)], p), '');
  assert.equal(show.themeOf({ presetKey: '' }, [], p), '');
});

test('vitrine: capas na ordem do que foi jogado há menos tempo, com teto e sem mexer na lista original', () => {
  const lista = Array.from({ length: 30 }, (_, i) => jogo('g' + i));
  const out = show.orderCovers(lista, { g5: { lastMs: 10 }, g20: { lastMs: 99 } });
  assert.deepEqual(out.slice(0, 4).map(e => e.game.id), ['g20', 'g5', 'g0', 'g1']);
  assert.equal(out.length, show.MAX_COVERS);
  assert.equal(lista[0].game.id, 'g0');
});

test('vitrine: o fundo prefere a imagem que já está no disco à da internet', () => {
  const url = { a: 'https://exemplo.test/a.jpg', b: 'bsfile://local/b.jpg' };
  const covers = [jogo('a'), jogo('b')];
  assert.equal(show.bgUrlOf({ coverUrl: '' }, covers, g => url[g.id]), url.b);
  assert.equal(show.bgUrlOf({ coverUrl: '' }, covers.slice(0, 1), g => url[g.id]), url.a);
  assert.equal(show.bgUrlOf({ coverUrl: 'capa.jpg' }, covers, g => url[g.id]), 'capa.jpg');
  assert.equal(show.bgUrlOf({}, [], () => ''), '');
});

test('vitrine: nome de coleção e de jogo nunca viram HTML', () => {
  const ruim = '<img src=x onerror=alert(1)>';
  const html = show.html({
    cols: [{ id: 'x"y', name: ruim, description: ruim, presetKey: '', gameIds: ['a'] }, { id: 'b', name: ruim }], presets: [], showId: '', stats: {},
    entriesOf: () => [{ game: { id: 'a"b', title: ruim }, shelf: {} }], coverOf: () => 'x" onload="alert(1)'
  });
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /" onload="/);
  assert.match(html, /data-cs-go="x&quot;y"/);
});

test('vitrine: toda letra vem no app com a licença, e só o nome da coleção usa', () => {
  const raiz = path.join(__dirname, '../../renderer');
  const css = fs.readFileSync(path.join(raiz, 'fork/theme/console-col-show.css'), 'utf8');
  const fonts = fs.readFileSync(path.join(raiz, 'fonts/fonts.css'), 'utf8') + css.replace(/font-family: /g, 'font-family:');
  const usadas = new Set([...Object.values(show.THEMES).map(x => x[0]), ...show.FRANCHISES.map(x => x[1])]);
  for (const f of usadas) {
    assert.ok(fonts.includes(`font-family:'${f}'`), f);
    assert.ok(!css.replace(/@font-face \{[^}]*\}/g, '').includes(f), `${f} só entra pelo nome`);
    assert.ok(fs.existsSync(path.join(raiz, 'fonts/LICENSES', f.toLowerCase().replace(/ /g, '-') + '-OFL.txt')), `licença de ${f}`);
  }
  for (const [, u] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(raiz, 'fork/theme', u)), u);
});

test('vitrine: cada tema e franquia tem letra e ícone; franquia conhecida ganha do gênero, e o resto fica no padrão', () => {
  for (const ic of [...Object.values(show.THEMES).map(x => x[1]), ...show.FRANCHISES.map(x => x[2])]) assert.ok(show.ICONS[ic], ic);
  const de = (name, theme = '', kind = 'franchise') => Object.values(show.styleOf({ name, kind }, theme)).join(' / ');
  assert.equal(de('Jogos de luta', 'fighting', 'genre'), 'Bangers / glove');
  assert.equal(de('Mortal Kombat', 'fighting'), 'Black Ops One / flame');
  assert.equal(de('Spider Man'), 'Bangers / web');
  assert.equal(de('Homem-Aranha e amigos'), 'Bangers / web');
  assert.equal(de('Dragon Ball Z'), 'Bangers / orb');
  assert.equal(de('Meus preferidos', 'racing'), 'Racing Sans One / flag');
  assert.equal(de('Meus preferidos'), ' / ');
});
