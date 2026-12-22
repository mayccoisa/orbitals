'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGameNotesManager, prepararNota, normalizarLink } = require('../../main/fork/game-notes');

test('game-notes: normalizarLink completa https e bloqueia esquemas inseguros', () => {
  assert.equal(normalizarLink('steamcommunity.com/sharedfiles/123'), 'https://steamcommunity.com/sharedfiles/123');
  assert.equal(normalizarLink('https://example.com/guia'), 'https://example.com/guia');
  assert.equal(normalizarLink('javascript:alert(1)'), '');
  assert.equal(normalizarLink('file:///C:/Windows/win.ini'), '');
});

test('game-notes: prepararNota rejeita nota vazia e aceita título sozinho', () => {
  assert.equal(prepararNota({ titulo: '  ', texto: '', link: '' }), null);
  const n = prepararNota({ titulo: 'Build de gelo', texto: '', link: '' });
  assert.equal(n.titulo, 'Build de gelo');
  assert.ok(n.id);
});

test('game-notes: salvar, editar, listar e apagar anotações persiste em disco', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-notes-test-'));
  try {
    const mgr = createGameNotesManager({ dataDir: dir, fileUrl: p => `bsfile://${p}` });
    const s1 = await mgr.saveNote({
      gameId: 'ps2:shadow',
      title: 'Shadow of the Colossus',
      systemId: 'ps2',
      note: { titulo: 'Colosso 3', texto: 'Fazer ele bater a espada na pedra central.', link: 'steamcommunity.com/guide' }
    });
    assert.equal(s1.ok, true);
    assert.equal(s1.notes.length, 1);
    assert.equal(s1.notes[0].link, 'https://steamcommunity.com/guide');

    const all = await mgr.listAll();
    assert.equal(all.totalNotes, 1);
    assert.equal(all.games[0].gameId, 'ps2:shadow');

    // Editar
    const s2 = await mgr.saveNote({
      gameId: 'ps2:shadow',
      title: 'Shadow of the Colossus',
      systemId: 'ps2',
      note: { id: s1.note.id, titulo: 'Colosso 3 (atualizado)', texto: 'Subir pelo braço direito.', link: '' }
    });
    assert.equal(s2.notes.length, 1);
    assert.equal(s2.notes[0].titulo, 'Colosso 3 (atualizado)');

    // Apagar
    const del = await mgr.deleteNote({ gameId: 'ps2:shadow', noteId: s1.note.id });
    assert.equal(del.ok, true);
    assert.equal(del.notes.length, 0);
    const after = await mgr.listAll();
    assert.equal(after.totalNotes, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// [FORK] Sincronização com o Orbitals Web: uma nuvem falsa que guarda a lista por chave, como o Worker.
function nuvemFalsa(inicial = []) {
  const docs = new Map(inicial.map(j => [j.chave, j]));
  const chamadas = [];
  const chave = n => String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const exchange = async (gravar = []) => {
    chamadas.push(gravar);
    const recusados = [];
    for (const g of gravar) {
      const k = chave(g.nome);
      if (k === 'jogo fora') { recusados.push({ nome: g.nome }); continue; }
      if (g.itens.length) docs.set(k, { chave: k, nome: g.nome, itens: g.itens });
      else docs.delete(k);
    }
    return { jogos: [...docs.values()], recusados };
  };
  return { docs, chamadas, exchange };
}

test('game-notes: sincronizar traz as do Web, envia as daqui e respeita a edição mais nova', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:1', title: 'Pokémon Emerald', note: { titulo: 'Daqui', texto: 'feita no PC' } });
  const nuvem = nuvemFalsa([{ chave: 'pokemon emerald', nome: 'Pokémon Emerald', itens: [{ id: 'web1', titulo: 'Do site', texto: 'feita no celular', link: '', imagens: ['https://cdn/x.png'], em: '2026-12-16T10:00:00.000Z' }] },
    { chave: 'hollow knight', nome: 'Hollow Knight', itens: [{ id: 'web2', titulo: 'Mapa', texto: 'banco', link: '', imagens: [], em: '2026-12-15T10:00:00.000Z' }] }]);
  const r = await m.syncWithCloud(nuvem.exchange);
  assert.equal(r.recebidas, 2);
  const pk = await m.listForGame({ gameId: 'lib:1', title: 'Pokémon Emerald' });
  assert.deepEqual(pk.notes.map(n => n.titulo).sort(), ['Daqui', 'Do site']);
  assert.equal(nuvem.docs.get('pokemon emerald').itens.length, 2, 'a anotação do PC subiu');
  const hk = await m.listForGame({ title: 'Hollow Knight' });
  assert.equal(hk.notes.length, 1, 'jogo só da nuvem aparece pelo nome');
  // segunda rodada sem mudança não grava nada
  const antes = nuvem.chamadas.length;
  await m.syncWithCloud(nuvem.exchange);
  assert.equal(nuvem.chamadas.length, antes + 1, 'só a leitura');
});

test('game-notes: apagar aqui apaga no Web, e o que sumiu do Web some daqui', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  const nuvem = nuvemFalsa([{ chave: 'celeste', nome: 'Celeste', itens: [
    { id: 'a', titulo: 'A', texto: '', link: '', imagens: [], em: '2026-12-16T10:00:00.000Z' },
    { id: 'b', titulo: 'B', texto: '', link: '', imagens: [], em: '2026-12-16T10:00:00.000Z' }] }]);
  await m.syncWithCloud(nuvem.exchange);
  const g = await m.listForGame({ title: 'Celeste' });
  await m.deleteNote({ gameId: g.notes.length && (await m.listAll()).games[0].gameId, noteId: 'a' });
  nuvem.docs.get('celeste').itens = nuvem.docs.get('celeste').itens.filter(n => n.id !== 'b'); // apagada no site
  nuvem.docs.get('celeste').itens.push({ id: 'a', titulo: 'A', texto: '', link: '', imagens: [], em: '2026-12-16T10:00:00.000Z' });
  await m.syncWithCloud(nuvem.exchange);
  assert.equal((await m.listForGame({ title: 'Celeste' })).notes.length, 0);
  assert.equal(nuvem.docs.has('celeste'), false, 'lista vazia apaga o documento');
});

test('game-notes: jogo fora da biblioteca da nuvem continua local e tenta de novo depois', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:9', title: 'Jogo Fora', note: { titulo: 'Só aqui', texto: 'x' } });
  const nuvem = nuvemFalsa();
  const r = await m.syncWithCloud(nuvem.exchange);
  assert.deepEqual(r.recusados, ['Jogo Fora']);
  await m.syncWithCloud(nuvem.exchange);
  assert.equal((await m.listByGame('lib:9')).notes.length, 1, 'não foi tratada como apagada no site');
});

test('game-notes: anotação criada durante a troca não é dada como enviada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:1', title: 'Celeste', note: { titulo: 'A', texto: 'a' } });
  const nuvem = nuvemFalsa();
  let criou = false;
  const lenta = async gravar => {
    const r = await nuvem.exchange(gravar);
    if (gravar.length && !criou) { criou = true; await m.saveNote({ gameId: 'lib:1', title: 'Celeste', note: { titulo: 'B', texto: 'feita no meio' } }); }
    return r;
  };
  await m.syncWithCloud(lenta);
  await m.syncWithCloud(nuvem.exchange);
  assert.deepEqual((await m.listByGame('lib:1')).notes.map(n => n.titulo).sort(), ['A', 'B'], 'a do meio continua aqui');
  assert.equal(nuvem.docs.get('celeste').itens.length, 2, 'e subiu na rodada seguinte');
});

test('game-notes: jogos diferentes com o mesmo nome não se fundem', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'nes:tetris', title: 'Tetris', note: { titulo: 'NES', texto: 'x' } });
  await m.saveNote({ gameId: 'gb:tetris', title: 'Tetris', note: { titulo: 'GB', texto: 'y' } });
  const nuvem = nuvemFalsa();
  await m.syncWithCloud(nuvem.exchange);
  await m.syncWithCloud(nuvem.exchange);
  assert.deepEqual((await m.listByGame('nes:tetris')).notes.map(n => n.titulo), ['NES']);
  assert.deepEqual((await m.listByGame('gb:tetris')).notes.map(n => n.titulo), ['GB']);
  assert.equal(nuvem.docs.get('tetris').itens.length, 2);
});

test('game-notes: outra conta ou resposta sem a lista nunca apaga o que está no aparelho', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:1', title: 'Celeste', note: { titulo: 'A', texto: 'a' } });
  const a = nuvemFalsa(), b = nuvemFalsa();
  await m.syncWithCloud(a.exchange, { conta: 'A' });
  await assert.rejects(m.syncWithCloud(async () => ({}), { conta: 'A' }), /não devolveu/);
  await m.syncWithCloud(b.exchange, { conta: 'B' });
  assert.equal((await m.listByGame('lib:1')).notes.length, 1);
  assert.equal(b.docs.get('celeste').itens.length, 1);
  b.docs.clear(); // apagada no site, na mesma conta: aí sim sai daqui
  await m.syncWithCloud(b.exchange, { conta: 'B' });
  assert.equal((await m.listByGame('lib:1')).notes.length, 0);
});

test('game-notes: jogo que muda de nome leva as anotações e as imagens do disco', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  const img = path.join(m.mediaDir, 'x.png');
  await m.saveNote({ gameId: 'lib:1', title: 'Celeste', note: { id: 'n1', titulo: 'A', texto: 'a', imagens: [img] } });
  const nuvem = nuvemFalsa();
  await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  await m.saveNote({ gameId: 'lib:1', title: 'Celeste Deluxe', note: { id: 'n2', titulo: 'B', texto: 'b' } });
  await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  const { games } = await m.listAll();
  assert.equal(games.length, 1);
  assert.deepEqual(games[0].notes.map(n => n.id).sort(), ['n1', 'n2']);
  assert.equal(games[0].notes.find(n => n.id === 'n1').imagens[0].path, img);
  assert.deepEqual([...nuvem.docs.keys()], ['celeste deluxe']);
});

test('game-notes: arquivo ilegível fica guardado antes da próxima gravação; nome proibido é recusado', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  fs.writeFileSync(path.join(dir, 'game-notes.json'), '{"byGame":{"lib:1":{"no');
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:2', title: 'X', note: { titulo: 'nova' } });
  const copia = fs.readdirSync(dir).find(n => n.includes('corrompido'));
  assert.match(fs.readFileSync(path.join(dir, copia), 'utf8'), /lib:1/);
  await assert.rejects(m.saveNote({ gameId: '__proto__', note: { titulo: 'x' } }), /não informado/);
  assert.equal({}.title, undefined);
});

test('game-notes: anotação da nuvem entra com os mesmos limites', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  const nuvem = nuvemFalsa([{ chave: 'x', nome: 'X', itens: [{ id: 'w', titulo: 'T'.repeat(500), texto: 'a', link: 'javascript:alert(1)', imagens: [], em: '2026-12-16T10:00:00.000Z' }, null] }]);
  await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  const n = (await m.listForGame({ title: 'X' })).notes[0];
  assert.equal(n.titulo.length, 80);
  assert.equal(n.link, '');
  assert.equal(n.em, '2026-12-16T10:00:00.000Z');
});

test('game-notes: nome novo que a nuvem recusa nunca faz a anotação sumir, em nenhuma rodada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:1', title: 'Hades', note: { id: 'n1', titulo: 'A', texto: 'a' } });
  const nuvem = nuvemFalsa();
  await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  await m.saveNote({ gameId: 'lib:1', title: 'Jogo Fora', note: { id: 'n2', titulo: 'B', texto: 'b' } });
  for (let i = 0; i < 3; i++) await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  assert.deepEqual((await m.listByGame('lib:1')).notes.map(n => n.id).sort(), ['n1', 'n2']);
  assert.deepEqual(nuvem.docs.get('hades').itens.map(n => n.id), ['n1'], 'a nuvem fica com a dela até aceitar o nome novo');
});

test('game-notes: jogo que saiu da biblioteca da nuvem (volta sem nome) mantém a anotação aqui', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
  const m = createGameNotesManager({ dataDir: dir });
  await m.saveNote({ gameId: 'lib:1', title: 'Celeste', note: { id: 'n1', titulo: 'A', texto: 'a' } });
  const nuvem = nuvemFalsa();
  await m.syncWithCloud(nuvem.exchange, { conta: 'A' });
  const semNome = async (gravar = []) => ({ jogos: [{ id: 'x', chave: '', nome: '', itens: [...nuvem.docs.values()][0].itens }], recusados: gravar.map(g => ({ nome: g.nome })) });
  for (let i = 0; i < 3; i++) await m.syncWithCloud(semNome, { conta: 'A' });
  assert.equal((await m.listByGame('lib:1')).notes.length, 1);
});
