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
