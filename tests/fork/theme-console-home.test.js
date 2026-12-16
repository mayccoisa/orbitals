'use strict';
// [FORK] Tema Console (fatia 2): ordem da fileira do Início (D4) e a regra de que nada no Início
// inicia jogo (D11).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const FILE = path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-home.js');
const home = require(FILE);

const DAY = 86400000;
const NOW = Date.UTC(2026, 10, 23, 12);
const game = (id, extra) => ({ id, title: 'Jogo ' + id, ...(extra || {}) });

function library(n) {
  const games = [];
  for (let i = 1; i <= n; i++) games.push(game('g' + i));
  return [{ id: 'home', games: games.slice(0, 3) }, { id: 'snes', name: 'SNES', games: games.slice(0, 8) }, { id: 'pc', name: 'PC', games: games.slice(6) }];
}

test('Início: lista os 10 jogados mais recentemente em ordem decrescente e sem selo Fixado', () => {
  const entries = home.flattenShelves(library(16));
  assert.equal(entries.length, 16, 'estante Início ignorada e jogo repetido entre estantes conta uma vez');
  const stats = {};
  for (let i = 1; i <= 15; i++) stats['g' + i] = { lastMs: NOW - i * DAY, totalSec: 60 };
  const row = home.buildRow(entries, stats, ['g14', 'sumiu', 'g3'], 10);
  assert.deepEqual(row.map(e => e.game.id), ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10']);
  assert.ok(row.every(e => e.pinned === false), 'Início não exibe selo Fixado; favoritos ficam na Biblioteca');
  assert.ok(!row.some(e => e.game.id === 'g16'), 'jogo nunca jogado não entra entre os recentes');
  const src = fs.readFileSync(FILE, 'utf8');
  assert.ok(!src.includes('fkh-pin'), 'selo Fixado removido da marcação do Início');
});

test('Início: sem estatística usa o lastPlayed do jogo; nunca jogado não entra nos recentes', () => {
  const entries = home.flattenShelves([{ id: 'pc', games: [game('a', { lastPlayed: 100 }), game('b', { lastPlayed: 300 }), game('c')] }]);
  assert.deepEqual(home.buildRow(entries, {}, [], 10).map(e => e.game.id), ['b', 'a']);
  assert.deepEqual(home.buildRow(home.flattenShelves([{ id: 'pc', games: [game('x'), game('y')] }]), {}, ['y'], 10).map(e => e.game.id), []);
});

test('D11: A em um jogo do Início abre o perfil e nunca inicia o jogo', () => {
  const calls = [];
  const ctx = { openDetails: (g, sh) => calls.push(['details', g.id, sh.id]), launchGame: g => calls.push(['launch', g.id]) };
  assert.equal(home.activate({ game: game('g1'), shelf: { id: 'snes' } }, ctx), true);
  assert.deepEqual(calls, [['details', 'g1', 'snes']]);
});

test('D11: o código do Início não chama nada que inicie jogo', () => {
  const src = fs.readFileSync(FILE, 'utf8').replace(/\/\/.*$/gm, '');
  for (const forbidden of ['launchGame', 'launch(', 'playGame', 'startGame', 'data-act="play"', 'Jogar']) {
    assert.ok(!src.includes(forbidden), `console-home.js não pode conter ${forbidden}`);
  }
});

test('Esta semana soma só os últimos 7 dias, cortando a sessão que atravessa o limite', () => {
  const s = [
    { startedAt: NOW - 2 * DAY, endedAt: NOW - 2 * DAY + 3600e3, durationSec: 3600 },
    { startedAt: NOW - 7 * DAY - 1800e3, endedAt: NOW - 7 * DAY + 1800e3, durationSec: 3600 },
    { startedAt: NOW - 9 * DAY, endedAt: NOW - 9 * DAY + 60e3, durationSec: 60 }
  ];
  assert.equal(home.weekSeconds(s, NOW), 3600 + 1800);
  assert.equal(home.fmtDuration(5400), '1 h 30 min');
  assert.equal(home.fmtDuration(0), '0 min');
});

test('Início: notícias dos seus jogos primeiro, completadas pelas mais recentes dos portais', () => {
  const items = [
    { id: 'a', title: 'Portal velho', source: 'IGN', dateMs: 1 },
    { id: 'b', title: 'Do seu jogo', gameTitle: 'Jogo Á', dateMs: 2 },
    { id: 'c', title: 'Portal novo', source: 'IGN', dateMs: 3 }
  ];
  const out = home.pickNews(items, new Set(), new Set(['jogoa']), 10);
  assert.deepEqual(out.map(n => n.id), ['b', 'c', 'a']);
  assert.equal(out[0].mine, true);
  assert.equal(home.pickNews(items, new Set(), new Set(), 2).length, 2, 'sem jogo seu na notícia o trilho não some');
});

test('Início: promoções da lista de desejos antes das ofertas em destaque, sem repetir jogo', () => {
  const store = {
    steamId: '7656', wishlist: [{ appid: 1 }, { appid: 2 }, { appid: 3 }],
    wishlistDeals: [{ appid: 2, name: 'Na lista', discountPct: 40 }],
    featuredDeals: [{ appid: 2, name: 'Repetido', discountPct: 40 }, { appid: 9, name: 'Destaque', discountPct: 50 }, { appid: 8, name: 'Sem desconto', discountPct: 0 }],
    wishlistUpcoming: [], featuredUpcoming: [{ appid: 5, name: 'Em breve' }]
  };
  const p = home.pickStore(store, 10);
  assert.deepEqual(p.deals.map(d => d.appid), [2, 9]);
  assert.equal(p.deals[0].inWishlist, true);
  assert.deepEqual(p.wish, { linked: true, total: 3, onSale: 1, error: '' });
  assert.match(home.wishCard(p.wish).t, /3 jogos/);
  assert.match(home.wishCard(home.pickStore({ featuredDeals: [] }, 10).wish).k, /Conecte sua conta Steam/);
  assert.equal(p.upcoming[0].name, 'Em breve');
});

test('Início: subir de Promoções passa por Notícias e para em Jogos recentes sem pular para a barra', () => {
  const mkEl = (grp, railSec) => ({
    getAttribute: k => (k === 'data-fx-group' ? grp : ''),
    closest: sel => (sel === '.fkh-rail' ? railSec : null),
    addEventListener: () => {}
  });
  const newsSec = { scrollIntoView: () => {}, querySelector: () => mkEl('rail-news', null) };
  const dealsSec = { scrollIntoView: () => {}, querySelector: () => mkEl('rail-deals', null) };
  let scrolledToTop = false;
  const scroller = {
    scrollTop: 420,
    addEventListener: () => {},
    removeEventListener: () => {},
    scrollTo: o => { if (o && o.top === 0) scrolledToTop = true; }
  };
  const host = {
    innerHTML: '',
    querySelector: sel => {
      if (sel === '.fkh-scroll') return scroller;
      if (sel === '[data-lib]') return mkEl('content', null);
      if (sel.includes('rail-news')) return mkEl('rail-news', newsSec);
      if (sel.includes('rail-deals')) return mkEl('rail-deals', dealsSec);
      return null;
    },
    querySelectorAll: sel => (sel === '.fkh-rails .fkh-rail' ? [newsSec, dealsSec] : [])
  };
  const prevRaf = global.requestAnimationFrame;
  const prevCss = global.CSS;
  global.requestAnimationFrame = () => 0;
  global.CSS = { escape: s => String(s) };
  try {
    home.mount(host, { getShelves: () => [], getGameStats: () => ({}), getConfig: () => ({}) }, { backdrop: () => null, setSolid: () => {} });
    let curGrp = 'rail-deals';
    const visited = [];
    const engine = {
      focused: () => mkEl(curGrp, null),
      enterGroup: g => { curGrp = g; visited.push(g); return true; },
      handle: () => false
    };
    assert.equal(home.handleAction('up', engine), true);
    assert.equal(curGrp, 'rail-news');
    assert.equal(home.handleAction('up', engine), true);
    assert.equal(curGrp, 'content');
    assert.equal(scrolledToTop, true);
    assert.equal(home.handleAction('up', engine), true);
    assert.equal(curGrp, 'content');
    assert.deepEqual(visited, ['rail-news', 'content']);
    home.unmount();
  } finally {
    global.requestAnimationFrame = prevRaf;
    global.CSS = prevCss;
  }
});
