'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createWebGames } = require('../../main/fork/web-games.js');

test('web-games: sincroniza globalmente com a nuvem, notifica novos e respeita exclusões', async () => {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'orb-web-cloud-'));
  const events = [];
  const sent = [];
  let remote = [
    { id: 'web-aaaaaaaaaaaaaaaa', title: 'Jogo do Outro PC', url: 'https://outro.example.com/', addedAt: 1000, updatedAt: 2000, deletedAt: 0 }
  ];
  try {
    const wg = createWebGames({
      dataDir: tmp,
      exe: 'orbitals.exe',
      cloud: {
        hasKey: () => true,
        exchange: async list => {
          sent.push(list);
          return { games: [...remote, ...list] };
        }
      },
      onChanged: info => events.push(info)
    });
    await wg.load();
    const r1 = await wg.syncCloud();
    assert.equal(r1.ok, true);
    assert.equal(r1.changed, true);
    assert.equal(r1.added.length, 1);
    assert.equal(r1.added[0].title, 'Jogo do Outro PC');
    assert.equal(wg.count(), 1);
    assert.ok(events.some(e => e && Array.isArray(e.added) && e.added.length === 1));

    // Adiciona local e remove -> tombstone vai no exportSync
    const added = await wg.add({ url: 'https://local.example.com/', title: 'Local' });
    assert.equal(added.ok, true);
    assert.equal(wg.count(), 2);
    await wg.remove(added.id);
    assert.equal(wg.count(), 1);
    const exported = wg.exportSync();
    const tomb = exported.find(x => x.id === added.id);
    assert.ok(tomb && tomb.deletedAt > 0, 'exclusão deve gerar tombstone para sincronizar na nuvem');

    // Merge com tombstone mais recente remove jogo da nuvem
    remote = [{ id: 'web-aaaaaaaaaaaaaaaa', title: '', url: '', addedAt: 1000, updatedAt: 5000, deletedAt: 5000 }];
    const r2 = await wg.mergeCloud(remote);
    assert.equal(r2.changed, true);
    assert.equal(wg.count(), 0);
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
});
