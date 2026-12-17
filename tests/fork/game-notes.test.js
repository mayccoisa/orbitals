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
