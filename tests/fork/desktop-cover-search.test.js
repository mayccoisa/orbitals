'use strict';
// [FORK] Busca de capa na web no Modo Desktop (pedido de 06/12/2026): o "Trocar capa" do menu "…" abre a modal de
// busca (sob demanda), a busca vai por id, termo e kind, a aba troca o kind, aplicar chama imageSearchChoose e
// atualiza a arte do jogo, e escolher um arquivo do PC continua funcionando como ação secundária.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const S = require('../../renderer/fork/desktop/desktop-cover-search.js');

function fakeFork(over = {}) {
  const calls = [];
  const fork = {
    calls,
    imageSearch: async (id, term, kind) => { calls.push(['search', id, term, kind]); return { ok: true, total: 3, source: 'google' }; },
    imageSearchPage: async page => { calls.push(['page', page]); return page === 0 ? { ok: true, items: [{ id: 'a', thumb: 't1', w: 600, h: 900 }, { id: 'b', thumb: 't2', w: 300, h: 450 }], more: true } : { ok: true, items: [{ id: 'c', thumb: 't3', w: 920, h: 430 }], more: false }; },
    imageSearchChoose: async id => { calls.push(['choose', id]); return { ok: true, kind: 'cover' }; },
    ...over
  };
  return fork;
}

test('menu "…" > Trocar capa abre a busca de imagens', async () => {
  const M = require('../../renderer/fork/desktop/desktop-game-menu.js');
  let opened = null;
  globalThis.FORK_DESKTOP_COVER_SEARCH = { open: h => { opened = h; } };
  const h = { st: { game: { id: 'g1', title: 'Hollow Knight' } }, forkApi: () => ({}) };
  await M.run(h, 'cover');
  assert.equal(opened, h, 'a ação cover vai para a modal de busca');
  delete globalThis.FORK_DESKTOP_COVER_SEARCH;
  const src = read('renderer/fork/desktop/desktop-game-menu.js');
  assert.match(src, /fork\/desktop\/desktop-cover-search\.js/, 'o módulo carrega sob demanda, pelo menu');
  assert.doesNotMatch(read('renderer/index.html'), /desktop-cover-search/, 'nada na abertura');
});

test('busca chama imageSearch com id, termo e kind, e lê a primeira página', async () => {
  const fork = fakeFork();
  const s = S.createSession({ fork, gameId: 'g1', term: 'Hollow Knight' });
  await s.search();
  assert.deepEqual(fork.calls[0], ['search', 'g1', 'Hollow Knight', 'cover']);
  assert.deepEqual(fork.calls[1], ['page', 0]);
  assert.equal(s.state.status, 'ready');
  assert.equal(s.state.items.length, 2);
  assert.equal(s.state.more, true);
  await s.search('Hollow Knight Silksong');
  assert.equal(fork.calls[2][2], 'Hollow Knight Silksong', 'termo novo do campo');
});

test('troca de aba muda o kind e busca de novo', async () => {
  const fork = fakeFork();
  const s = S.createSession({ fork, gameId: 'g1', term: 'Celeste' });
  await s.search();
  await s.setKind('icon');
  assert.equal(s.state.kind, 'icon');
  assert.deepEqual(fork.calls.filter(c => c[0] === 'search').map(c => c[3]), ['cover', 'icon']);
  await s.setKind('hero');
  assert.equal(fork.calls.filter(c => c[0] === 'search').pop()[3], 'hero');
  await s.setKind('nada');
  assert.equal(s.state.kind, 'hero', 'kind desconhecido não muda nada');
});

test('carregar mais acrescenta a próxima página', async () => {
  const fork = fakeFork();
  const s = S.createSession({ fork, gameId: 'g1', term: 'x' });
  await s.search();
  await s.loadMore();
  assert.deepEqual(s.state.items.map(i => i.id), ['a', 'b', 'c']);
  assert.equal(s.state.more, false);
});

test('estados: sem resultado e erro de rede instruem o próximo passo', async () => {
  const vazio = S.createSession({ fork: fakeFork({ imageSearchPage: async () => ({ ok: true, items: [], more: false }) }), gameId: 'g1', term: 'zzz' });
  await vazio.search();
  assert.equal(vazio.state.status, 'empty');
  const falha = S.createSession({ fork: fakeFork({ imageSearch: async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); } }), gameId: 'g1', term: 'x' });
  await falha.search();
  assert.equal(falha.state.status, 'error');
  assert.match(falha.state.error, /internet/i);
  const recusa = S.createSession({ fork: fakeFork({ imageSearch: async () => ({ ok: false, error: 'Digite um termo.' }) }), gameId: 'g1', term: '' });
  await recusa.search();
  assert.equal(recusa.state.status, 'error');
  assert.equal(recusa.state.error, 'Digite um termo.');
});

test('aplicar chama imageSearchChoose com o id escolhido e avisa o kind salvo', async () => {
  const fork = fakeFork();
  let applied = null;
  const s = S.createSession({ fork, gameId: 'g1', term: 'x', onApplied: k => { applied = k; } });
  await s.search();
  s.select(1);
  const ok = await s.apply();
  assert.equal(ok, true);
  assert.deepEqual(fork.calls.pop(), ['choose', 'b']);
  assert.equal(applied, 'cover');
});

test('depois de aplicar, a página do jogo recebe a arte nova da biblioteca relida (cache-buster novo)', async () => {
  // boxshelf.library é a biblioteca de manuais (library:list), não a de jogos: a arte nova vem da prateleira relida
  let rescans = 0, draws = 0, shelves = [{ id: 'local', games: [{ id: 'g1', art: { front: 'bsfile://c/g1.jpg?v=1', hero: 'h.png' } }] }];
  globalThis.boxshelf = { library: async () => [{ id: 'm1', kind: 'pdf', type: 'manual', title: 'Manual' }] };
  globalThis.BS_FORK_BRIDGE = {
    rescanLibrary: async () => { rescans++; shelves = [{ id: 'local', games: [{ id: 'g1', art: { front: 'bsfile://c/g1.jpg?v=' + (rescans + 1), hero: 'h.png' } }] }]; },
    getShelves: () => shelves
  };
  const h = { st: { seq: 1, game: { id: 'g1', art: { front: 'bsfile://c/g1.jpg?v=1', madeFromIcon: true } }, ui: {} }, live: () => true, scheduleDraw: () => { draws++; } };
  await S.refreshArt(h, 'cover');
  assert.equal(h.st.game.art.front, 'bsfile://c/g1.jpg?v=2', 'a página mostra a capa nova sem reabrir');
  assert.equal(h.st.game.art.madeFromIcon, false);
  assert.equal(rescans, 1);
  assert.equal(draws, 1);
  assert.ok(h.st.ui.msg);
  await S.refreshArt(h, 'cover');
  assert.equal(h.st.game.art.front, 'bsfile://c/g1.jpg?v=3', 'segunda troca: cache-buster muda de novo');
  delete globalThis.boxshelf; delete globalThis.BS_FORK_BRIDGE;
});

test('jogo de emulador: Trocar capa vai ao arquivo do PC, sem busca na web (o Console só busca para jogo de PC)', async () => {
  const fork = fakeFork();
  let modal = 0, rescans = 0;
  globalThis.FORK_MODAL = { open: () => { modal++; throw new Error('não devia abrir a busca'); } };
  // art:choose responde só { ok: true }: o endereço novo vem da prateleira relida
  globalThis.boxshelf = { fork, chooseArt: async () => ({ ok: true }) };
  let front = null;
  globalThis.BS_FORK_BRIDGE = { rescanLibrary: async () => { rescans++; front = 'bsfile://psp/Arena.png?v=7'; }, getShelves: () => [{ id: 'psp', games: [{ id: 'psp:Arena.iso', art: { front } }] }] };
  const h = { st: { seq: 1, game: { id: 'psp:Arena.iso', kind: 'rom', title: 'Arena Portátil', art: {} }, ui: {} }, live: () => true, scheduleDraw: () => {}, drawPanel: () => {} };
  const r = await S.open(h);
  assert.equal(r, true);
  assert.equal(modal, 0);
  assert.equal(fork.calls.length, 0, 'imageSearch não roda para jogo de emulador');
  assert.equal(h.st.game.art.front, 'bsfile://psp/Arena.png?v=7', 'a página mostra a capa nova sem reabrir');
  assert.equal(rescans, 1);
  assert.equal(S.webSearchFor({ kind: 'steam' }), true);
  assert.equal(S.webSearchFor({ kind: 'rom' }), false);
  delete globalThis.FORK_MODAL; delete globalThis.boxshelf; delete globalThis.BS_FORK_BRIDGE;
});

test('erro que vem do main passa pelo t() antes de ir para a tela', async () => {
  globalThis.FORK_I18N = { t: k => 'EN:' + k };
  const fork = fakeFork({ imageSearchChoose: async () => ({ ok: false, error: 'Não foi possível baixar esta imagem. Escolha outra.' }) });
  const s = S.createSession({ fork, gameId: 'g1', term: 'x' });
  await s.search();
  assert.equal(await s.apply(), false);
  assert.equal(s.state.error, 'EN:Não foi possível baixar esta imagem. Escolha outra.');
  delete globalThis.FORK_I18N;
});

test('escolher arquivo do PC continua funcionando (ação secundária da modal)', async () => {
  let rescans = 0;
  globalThis.boxshelf = { chooseArt: async id => ({ ok: true, front: 'meu-' + id + '.png' }) };
  globalThis.BS_FORK_BRIDGE = { rescanLibrary: async () => { rescans++; } };
  const h = { st: { seq: 1, game: { id: 'g1', kind: 'rom', art: {} }, ui: {} }, live: () => true, scheduleDraw: () => {}, drawPanel: () => {} };
  const ok = await S.chooseFile(h);
  assert.equal(ok, true);
  assert.equal(h.st.game.art.front, 'meu-g1.png');
  assert.equal(rescans, 1);
  delete globalThis.boxshelf; delete globalThis.BS_FORK_BRIDGE;
  assert.ok(read('renderer/fork/desktop/desktop-game-tabs.js').includes('menu.openCoverSearch(h)'), 'o botão de capa da aba Manual abre a mesma busca');
});

test('escolher fundo do computador usa fork.chooseLocalArt e atualiza a ficha', async () => {
  let called = null;
  globalThis.boxshelf = {
    fork: {
      chooseLocalArt: async (id, kind) => { called = [id, kind]; return { ok: true, kind }; }
    }
  };
  globalThis.BS_FORK_BRIDGE = {
    rescanLibrary: async () => {},
    getShelves: () => [{ games: [{ id: 'steam-10', art: { hero: 'bsfile://fork-game-art/hero/steam-10.png?v=1' } }] }]
  };
  const h = { st: { seq: 1, game: { id: 'steam-10', kind: 'steam', art: {} }, ui: {} }, live: () => true, scheduleDraw: () => {}, drawPanel: () => {} };
  const ok = await S.chooseFile(h, 'hero');
  assert.equal(ok, true);
  assert.deepEqual(called, ['steam-10', 'hero']);
  assert.equal(h.st.game.art.hero, 'bsfile://fork-game-art/hero/steam-10.png?v=1');
  delete globalThis.boxshelf; delete globalThis.BS_FORK_BRIDGE;
});

test('padrão visual do Desktop: sem glifo de controle em botão, sem travessão, peso até 600, texto pelo t()', () => {
  const src = read('renderer/fork/desktop/desktop-cover-search.js');
  assert.doesNotMatch(src, /glyph\(|fkc-g|FORK_CONSOLE\.glyph/, 'glifo A, X, Y só no rodapé do Console');
  assert.doesNotMatch(src, /font-weight:\s*(700|800|900|bold)/);
  assert.doesNotMatch(src, /box-shadow:[^;]*rgba\((?!0,\s*0,\s*0)/, 'sem sombra colorida');
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ''), / — /, 'sem travessão como conectivo');
  assert.ok(Buffer.byteLength(src) < 30000, 'módulo sob demanda pequeno');
});
