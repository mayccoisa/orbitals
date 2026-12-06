'use strict';
// [FORK] Testes do backend de Coleções (presets prontos, matching, seed idempotente,
// criação/edição/exclusão, seleção de capa customizada e proteção de caminho).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  COLLECTION_PRESETS,
  suggestGamesForPreset,
  extractFranchiseRoot,
  discoverSuggestedCollections,
  createCollectionsManager
} = require('../../main/fork/collections');
const consoleCollections = require('../../renderer/fork/theme/console-collections');

function sampleShelves() {
  return [
    {
      id: 'all',
      isVirtualAll: true,
      name: 'Todos os jogos',
      games: []
    },
    {
      id: 'pc',
      name: 'PC',
      games: [
        { id: 'pc:sf6', title: 'Street Fighter 6', info: { genres: 'Fighting; Action' } },
        { id: 'pc:tekken8', title: 'Tekken 8', info: { genres: 'Fighting' } },
        { id: 'pc:elden', title: 'Elden Ring', info: { genres: 'Action RPG' } },
        { id: 'pc:forza', title: 'Forza Horizon 5', info: { genres: 'Racing' } },
        { id: 'pc:re4', title: 'Resident Evil 4', info: { genres: 'Survival Horror' } },
        { id: 'pc:bio7', title: 'BIOHAZARD 7 biohazard', info: { genres: 'Horror' } }
      ]
    },
    {
      id: 'ps2',
      name: 'PS2',
      games: [
        { id: 'ps2:persona4', title: 'Persona 4', info: { genres: 'JRPG' } },
        { id: 'ps2:gt4', title: 'Gran Turismo 4', info: { genres: 'Simulador de Corrida' } },
        { id: 'ps2:kof', title: 'The King of Fighters XI', info: { genres: 'Luta' } },
        { id: 'ps2:dirt', title: 'DiRT Rally', info: { genres: 'Racing' } },
        { id: 'ps2:dirty', title: 'Dirty Pair', info: { genres: 'Puzzle' } }
      ]
    }
  ];
}

test('collections: presets obrigatórios e sugestão automática por gênero e franquia', () => {
  assert.deepEqual(
    COLLECTION_PRESETS.map(p => p.name),
    ['Jogos de luta', 'RPGs', 'Corridas', 'Resident Evil', 'Ação e Aventura', 'Plataforma', 'Terror', 'Tiro e Ação Tática']
  );
  const shelves = sampleShelves();
  assert.deepEqual(suggestGamesForPreset('fighting', shelves), ['pc:sf6', 'pc:tekken8', 'ps2:kof']);
  assert.deepEqual(suggestGamesForPreset('rpg', shelves), ['pc:elden', 'ps2:persona4']);
  assert.deepEqual(suggestGamesForPreset('racing', shelves), ['pc:forza', 'ps2:gt4', 'ps2:dirt']);
  assert.deepEqual(suggestGamesForPreset('resident-evil', shelves), ['pc:re4', 'pc:bio7']);
});

test('collections: seed automático na primeira leitura e não recria coleção excluída', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-col-seed-'));
  try {
    const mgr = createCollectionsManager({
      dataDir: dir,
      fileUrl: p => 'bsfile://local/' + encodeURIComponent(p),
      invalidateRoots: () => {},
      log: () => {}
    });
    const shelves = sampleShelves();
    const first = await mgr.list({ shelves });
    assert.equal(first.collections.length, 4);
    assert.deepEqual(first.collections.find(c => c.id === 'resident-evil').gameIds, ['pc:re4', 'pc:bio7']);

    await mgr.remove({ id: 'racing', shelves });
    const afterDelete = await mgr.list({ shelves });
    assert.equal(afterDelete.collections.length, 3);
    assert.ok(!afterDelete.collections.some(c => c.id === 'racing'));

    // Reabre em nova instância: não pode recriar o preset excluído pelo usuário
    const mgr2 = createCollectionsManager({ dataDir: dir, fileUrl: p => 'bsfile://local/' + encodeURIComponent(p), invalidateRoots: () => {}, log: () => {} });
    const reopened = await mgr2.list({ shelves });
    assert.equal(reopened.collections.length, 3);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('collections: salvar, alternar jogos, copiar capa customizada para artDir e bloquear caminho fora da raiz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-col-edit-'));
  const outsideImg = path.join(dir, 'capa-fora.png');
  fs.writeFileSync(outsideImg, Buffer.from('PNG_FAKE_BYTES'));
  let rootInvalidations = 0;

  try {
    const mgr = createCollectionsManager({
      dataDir: dir,
      fileUrl: p => 'bsfile://local/' + encodeURIComponent(p),
      openDialog: async () => ({ canceled: false, filePaths: [outsideImg] }),
      getWin: () => null,
      invalidateRoots: () => { rootInvalidations++; },
      log: () => {}
    });
    const shelves = sampleShelves();
    await mgr.list({ shelves });

    // Pick para coleção nova devolve draftCoverFile em artDir
    const draft = await mgr.pickCover({ id: '', shelves });
    assert.equal(draft.ok, true);
    assert.ok(draft.draftCoverFile.endsWith('.png'));
    assert.match(draft.coverUrl, /^bsfile:\/\/local\//);
    assert.ok(rootInvalidations >= 1);

    // Tentativa de passar draftCoverFile fora de artDir é ignorada com segurança
    const evilSave = await mgr.save({
      name: 'Metroidvanias',
      kind: 'genre',
      draftCoverFile: '../capa-fora.png',
      gameIds: ['pc:elden']
    }, { shelves });
    assert.equal(evilSave.collection.hasCustomCover, false);

    // Salva coleção nova usando draftCoverFile legítimo em artDir
    const created = await mgr.save({
      name: 'Indie Favoritos',
      kind: 'custom',
      coverFit: 'contain',
      draftCoverFile: draft.draftCoverFile,
      gameIds: ['pc:sf6']
    }, { shelves });
    assert.equal(created.collection.name, 'Indie Favoritos');
    assert.equal(created.collection.coverFit, 'contain');
    assert.equal(created.collection.hasCustomCover, true);
    assert.match(created.collection.coverUrl, /^bsfile:\/\/local\//);

    const toggled = await mgr.toggleGame({ id: created.collection.id, gameId: 'pc:re4', shelves });
    assert.equal(toggled.added, true);
    assert.deepEqual(toggled.collection.gameIds, ['pc:sf6', 'pc:re4']);

    const cleared = await mgr.clearCover({ id: created.collection.id, shelves });
    assert.equal(cleared.collection.hasCustomCover, false);
    assert.equal(cleared.collection.coverUrl, '');
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('collections: extractFranchiseRoot e discoverSuggestedCollections agrupam franquias (2+) e gêneros (3+) e respeitam ignoradas', async () => {
  assert.equal(extractFranchiseRoot('Resident Evil 4 Remake (USA)'), 'Resident Evil');
  assert.equal(extractFranchiseRoot('Final Fantasy VII: Rebirth'), 'Final Fantasy');
  assert.equal(extractFranchiseRoot('Dark'), '');

  const shelves = [
    {
      id: 'pc',
      name: 'PC',
      games: [
        { id: 'pc:ff7', title: 'Final Fantasy VII Remake', art: { front: 'bsfile://ff7.jpg' }, info: { genres: 'RPG' } },
        { id: 'pc:ff16', title: 'Final Fantasy XVI', art: { front: 'bsfile://ff16.jpg' }, info: { genres: 'RPG' } },
        { id: 'pc:re2', title: 'Resident Evil 2 Remake', art: { front: 'bsfile://re2.jpg' }, info: { genres: 'Survival Horror' } },
        { id: 'pc:re4', title: 'Resident Evil 4', art: { front: 'bsfile://re4.jpg' }, info: { genres: 'Survival Horror' } },
        { id: 'pc:sh2', title: 'Silent Hill 2', info: { genres: 'Horror' } },
        { id: 'pc:halo1', title: 'Halo Infinite', info: { genres: 'Shooter' } },
        { id: 'pc:doom', title: 'DOOM Eternal', info: { genres: 'FPS' } },
        { id: 'pc:cod', title: 'Call of Duty: Black Ops 6', info: { genres: 'FPS' } }
      ]
    }
  ];

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-col-sug-'));
  try {
    const mgr = createCollectionsManager({ dataDir: dir, fileUrl: p => p, invalidateRoots: () => {}, log: () => {} });
    const list1 = await mgr.list({ shelves });
    const sugKeys = list1.suggestions.map(s => s.key);
    assert.ok(sugKeys.includes('franchise:final-fantasy'), 'deve sugerir franquia Final Fantasy (2 jogos)');
    assert.ok(sugKeys.includes('preset:shooter'), 'deve sugerir gênero Tiro e Ação Tática (3 jogos)');
    assert.ok(!sugKeys.includes('preset:resident-evil'), 'não sugere Resident Evil pois já veio no seed');

    // Dispensar Final Fantasy persiste entre instâncias
    const dis = await mgr.dismissSuggestion({ key: 'franchise:final-fantasy', shelves });
    assert.equal(dis.ok, true);
    assert.ok(!dis.suggestions.some(s => s.key === 'franchise:final-fantasy'));

    const mgr2 = createCollectionsManager({ dataDir: dir, fileUrl: p => p, invalidateRoots: () => {}, log: () => {} });
    const list2 = await mgr2.list({ shelves });
    assert.ok(!list2.suggestions.some(s => s.key === 'franchise:final-fantasy'));

    // Standalone discoverSuggestedCollections quando todas estão vazias
    const freshSugs = discoverSuggestedCollections(shelves, [], []);
    assert.ok(freshSugs.some(s => s.key === 'preset:resident-evil' && s.gameIds.length === 2));
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('console-collections: setup é preguiçoso, renderHtml gera leque (.fkcol-fan) e isola sugestões em botão dedicado', () => {
  const platforms = [
    {
      id: 'pc',
      name: 'PC',
      games: [
        { id: 'g1', title: 'Resident Evil 2', art: { front: 'bsfile://re2.jpg' } },
        { id: 'g2', title: 'Resident Evil 4', art: { front: 'bsfile://re4.jpg' } }
      ]
    }
  ];
  const st = consoleCollections.setup({
    host: null,
    ctx: { getGameStats: () => ({}) },
    engine: null,
    platforms,
    onRender: () => {}
  });
  assert.equal(st.gameMap, null, 'setup não pode indexar nem ordenar a biblioteca antes da aba abrir');
  assert.equal(st.gameList, null);

  st.collections = [
    { id: 're', name: 'Resident Evil', kind: 'franchise', kindLabel: 'Franquia', cardBg: '#111', coverUrl: '', gameIds: ['g1', 'g2'] }
  ];
  st.suggestions = [
    { key: 'preset:horror', name: 'Terror', kind: 'genre', kindLabel: 'Gênero', description: 'Jogos sombrios.', cardBg: '#211', coverUrl: '', gameIds: ['g1', 'g2'] }
  ];
  const html = consoleCollections.renderHtml('<nav></nav>');
  assert.ok(st.gameMap instanceof Map, 'renderHtml dispara lookup sob demanda');
  assert.match(html, /fkcol-fan/, 'coleção sem capa dedicada exibe colagem em leque');
  assert.match(html, /data-col-sugs/, 'botão dedicado de sugestões aparece no topo');
  assert.match(html, /fkcol-sug-badge">1</, 'badge exibe a contagem de sugestões');
  assert.doesNotMatch(html, /data-col-apply="preset:horror"/, 'cards de sugestão não dividem atenção na grade principal');
  assert.equal(typeof consoleCollections.openSuggestionsModal, 'function');
  consoleCollections.unmount();
});
