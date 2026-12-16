'use strict';
// [FORK] Testes da iniciativa Aba privada Repacks na Biblioteca (docs/REPACKS-BIBLIOTECA-PLAN.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const consoleRepack = require('../../renderer/fork/theme/console-repack');
const consoleLibrary = require('../../renderer/fork/theme/console-library');
const repackHub = require('../../main/fork/repack-hub');

test('repacks: visibilidade exclusiva da conta principal (p1) e bloqueio no backend', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-repacks-priv-'));
  const handlers = new Map();
  const events = [];
  const fork = require('../../main/fork');

  try {
    fork.init({
      app: { getPath: () => dir },
      handle: (name, fn) => { handlers.set(name, fn); },
      shell: { openPath: async () => '', showItemInFolder: () => {}, openExternal: async () => {}, trashItem: async () => {} },
      openDialog: async () => ({ canceled: true }),
      log: () => {},
      fileUrl: p => 'bsfile://local/' + encodeURIComponent(p),
      loadHistory: () => ({}),
      padwatch: { getConnectedPads: () => [], setMouseMode() {}, rumblePad: () => true },
      homemenu: { getSession: () => null, temporarilyHide: fn => fn(), pulseGameForAction: fn => fn(), togglePause: async () => ({}) },
      pcgames: { byId: () => null },
      getWin: () => ({ isDestroyed: () => false, webContents: { send: (ch, data) => events.push({ ch, data }) } }),
      getCfg: () => ({ ui: {}, systems: {} }),
      getLastLib: () => [],
      invalidateRoots: () => {},
      onLocalLibraryChanged: () => {}
    });

    // Conta principal p1 -> visível e permitido
    const acc1 = await handlers.get('fork:repack:access')();
    assert.deepEqual(acc1, { ok: true, isOwner: true, showTab: true, visible: true });

    const cfg1 = await handlers.get('fork:repack:getConfig')();
    assert.equal(cfg1.ok, true);
    assert.equal(cfg1.config.showTab, true);

    // Interruptor desliga a aba sem trocar de conta
    const savedOff = await handlers.get('fork:repack:saveConfig')({ showTab: false });
    assert.equal(savedOff.config.showTab, false);
    const accHidden = await handlers.get('fork:repack:access')();
    assert.deepEqual(accHidden, { ok: true, isOwner: true, showTab: false, visible: false });

    // Religa a aba
    await handlers.get('fork:repack:saveConfig')({ showTab: true });

    // Cria e troca para conta secundária p2 -> invisível e bloqueado no backend
    const p2 = await handlers.get('fork:profiles:add')({ name: 'Visita' });
    await handlers.get('fork:profiles:switch')({ id: p2.id });

    const acc2 = await handlers.get('fork:repack:access')();
    assert.deepEqual(acc2, { ok: true, isOwner: false, showTab: true, visible: false });

    await assert.rejects(() => handlers.get('fork:repack:getConfig')(), /conta principal/);
    await assert.rejects(() => handlers.get('fork:repack:saveConfig')({ showTab: false }), /conta principal/);
    await assert.rejects(() => handlers.get('fork:repack:feed')({}), /conta principal/);
    await assert.rejects(() => handlers.get('fork:repack:magnet')({ magnet: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567' }), /conta principal/);

    // Volta para p1 -> acesso restaurado
    await handlers.get('fork:profiles:switch')({ id: 'p1' });
    const accBack = await handlers.get('fork:repack:access')();
    assert.deepEqual(accBack, { ok: true, isOwner: true, showTab: true, visible: true });
    assert.ok(events.some(e => e.ch === 'fork:repackAccessChanged' && e.data && e.data.visible === false));
  } finally {
    fork.stop();
    fork.dispose();
    await new Promise(r => setTimeout(r, 300));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('console-repack: filtros, ordenação e correspondência "Na biblioteca"', () => {
  const libSet = consoleRepack.indexLibraryTitles([
    { id: 'pc', games: [{ id: 'g1', title: '007 First Light' }, { id: 'g2', title: 'Hades II' }] }
  ]);
  assert.equal(consoleRepack.matchLibraryTitle('007 First Light – v1.02 + Bonus', libSet), true);
  assert.equal(consoleRepack.matchLibraryTitle('Hades 2', libSet), false);
  assert.equal(consoleRepack.matchLibraryTitle('METAL EDEN v1.2-P2P', libSet), false);

  const items = [
    { id: 'd1', kind: 'digest', title: 'Digest', source: 'fitgirl' },
    { id: 'fg1', kind: 'game', title: 'Zelda Fan', source: 'fitgirl', magnet: 'magnet:?x', repackBytes: 300, date: '2026-10-01T00:00:00Z', genres: 'Action' },
    { id: 'sr1', kind: 'game', title: 'Alpha Game', source: 'skidrow', magnet: '', repackBytes: 100, date: '2026-11-01T00:00:00Z', genres: 'RPG' },
    { id: 'sr2', kind: 'game', title: 'Beta Game', source: 'skidrow', magnet: 'magnet:?y', repackBytes: 200, date: '2026-09-01T00:00:00Z', companies: 'StudioX' }
  ];

  assert.equal(consoleRepack.filterAndSortRepacks(items, {}).length, 3);
  assert.deepEqual(consoleRepack.filterAndSortRepacks(items, { source: 'skidrow', onlyTorrent: true }).map(x => x.id), ['sr2']);
  assert.deepEqual(consoleRepack.filterAndSortRepacks(items, { query: 'studiox' }).map(x => x.id), ['sr2']);
  assert.deepEqual(consoleRepack.filterAndSortRepacks(items, { sort: 'size' }).map(x => x.id), ['sr1', 'sr2', 'fg1']);
  assert.deepEqual(consoleRepack.filterAndSortRepacks(items, { sort: 'date' }).map(x => x.id), ['sr1', 'fg1', 'sr2']);
  assert.deepEqual(consoleRepack.filterAndSortRepacks(items, { sort: 'name' }).map(x => x.id), ['sr1', 'sr2', 'fg1']);
});

test('console-library: visibleLibTabs inclui Repacks só quando permitido, Downloads e Apps', () => {
  const base = consoleLibrary.visibleLibTabs(false).map(t => t.id);
  const withRepacks = consoleLibrary.visibleLibTabs(true).map(t => t.id);
  assert.deepEqual(base, ['spines', 'collections', 'favorites', 'all', 'downloads', 'apps']);
  assert.deepEqual(withRepacks, ['spines', 'collections', 'favorites', 'all', 'repacks', 'downloads', 'apps']);
});

test('repack-hub: isSafePublicImageUrl bloqueia endereços locais/SSRF e detectImageExt identifica formatos', () => {
  assert.equal(repackHub.isSafePublicImageUrl('https://i1.imageban.ru/out/2026/11/cover.jpg'), true);
  assert.equal(repackHub.isSafePublicImageUrl('https://www.skidrowreloaded.com/wp-content/uploads/game.webp'), true);
  assert.equal(repackHub.isSafePublicImageUrl('http://127.0.0.1/secret.png'), false);
  assert.equal(repackHub.isSafePublicImageUrl('http://localhost:8080/a.jpg'), false);
  assert.equal(repackHub.isSafePublicImageUrl('http://192.168.0.1/a.jpg'), false);
  assert.equal(repackHub.isSafePublicImageUrl('file:///C:/Windows/win.ini'), false);
  assert.equal(repackHub.detectImageExt(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]), ''), '.jpg');
  assert.equal(repackHub.detectImageExt(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]), ''), '.png');
  assert.equal(repackHub.detectImageExt(Buffer.from('not-an-image'), 'text/html'), '');
});

test('steam-downloads-ui: preserva draft de Steam Web API Key e não re-renderiza aba config no polling', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'downloads', 'steam-downloads-ui.js'), 'utf8');
  assert.match(src, /draftApiKey/);
  assert.match(src, /activeTab === 'config'/);
  assert.match(src, /Cole sua Steam Web API Key para sincronizar/);
});
