'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const saveVault = require('../../main/fork/savevault');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('Memory Card: agendamento recorrente persiste intervalo e ativo/pausado', async () => {
  const userDataDir = makeTempDir('orbitals-mc-sched-');
  try {
    saveVault.init({ userDataDir, ludusaviDir: '', ludusaviManifest: '' });
    const def = await saveVault.getSchedule();
    assert.equal(def.enabled, true);
    assert.equal(def.intervalMin, 60);

    const updated = await saveVault.setSchedule({ enabled: false, intervalMin: 30 });
    assert.equal(updated.enabled, false);
    assert.equal(updated.intervalMin, 30);

    const invalid = await saveVault.setSchedule({ intervalMin: 999 });
    assert.equal(invalid.intervalMin, 60, 'intervalo inválido volta para o padrão 60 min');
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('Memory Card: backup automático em lote detecta mudanças, emite progresso 0..100 e pula saves sem alteração', async () => {
  const userDataDir = makeTempDir('orbitals-mc-batch-');
  const gamesRoot = makeTempDir('orbitals-mc-saves-');
  const saveDirA = path.join(gamesRoot, 'zelda-save');
  const saveDirB = path.join(gamesRoot, 'metroid-save');
  fs.mkdirSync(saveDirA, { recursive: true });
  fs.mkdirSync(saveDirB, { recursive: true });
  fs.writeFileSync(path.join(saveDirA, 'slot1.sav'), 'zelda-progress-1');
  fs.writeFileSync(path.join(saveDirB, 'slot1.sav'), 'metroid-progress-1');

  try {
    saveVault.init({ userDataDir, ludusaviDir: '', ludusaviManifest: '' });
    await saveVault.setSchedule({ enabled: true, intervalMin: 30, includeDetected: false });
    await saveVault.registerEntry({ id: 'n64:zelda', systemId: 'n64', title: 'Zelda OOT', savePath: saveDirA, autoBackup: true });
    await saveVault.registerEntry({ id: 'gc:metroid', systemId: 'gc', title: 'Metroid Prime', savePath: saveDirB, autoBackup: true });

    const events = [];
    const r1 = await saveVault.runAutoBackupBatch({
      reason: 'scheduled',
      onProgress: ev => events.push(ev)
    });

    assert.equal(r1.ok, true);
    assert.equal(r1.backedUp, 2);
    assert.equal(r1.failed, 0);
    assert.equal(events[0].phase, 'start');
    assert.equal(events[0].pct, 0);
    assert.equal(events[events.length - 1].phase, 'done');
    assert.equal(events[events.length - 1].pct, 100);
    assert.equal(events[events.length - 1].backedUpCount, 2);

    // Segunda execução imediata sem alteração: pula ambos
    const events2 = [];
    const r2 = await saveVault.runAutoBackupBatch({
      reason: 'scheduled',
      onProgress: ev => events2.push(ev)
    });
    assert.equal(r2.ok, true);
    assert.equal(r2.backedUp, 0);
    assert.equal(r2.skipped, 2);
    assert.equal(events2.length, 0, 'sem saves alterados não emite spam de eventos');

    // Altera apenas o save A com mtime futuro (+5s)
    const fileA = path.join(saveDirA, 'slot1.sav');
    fs.writeFileSync(fileA, 'zelda-progress-2-updated');
    const future = new Date(Date.now() + 5000);
    fs.utimesSync(fileA, future, future);

    const r3 = await saveVault.runAutoBackupBatch({ reason: 'scheduled' });
    assert.equal(r3.ok, true);
    assert.equal(r3.backedUp, 1, 'somente o jogo alterado deve gerar novo backup');
    assert.equal(r3.skipped, 1);

    const sched = await saveVault.getSchedule();
    assert.ok(sched.lastRunAt > 0);
    assert.equal(sched.lastResult.backedUp, 1);
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.rmSync(gamesRoot, { recursive: true, force: true });
  }
});

test('Memory Card: auto-backup por plataforma, comentário curto, fixar (protege exclusão), lixeira 30 dias e cálculo de espaço', async () => {
  const userDataDir = makeTempDir('orbitals-mc-feat-');
  const gamesRoot = makeTempDir('orbitals-mc-feat-saves-');
  const saveDir = path.join(gamesRoot, 'psp-yugioh');
  fs.mkdirSync(saveDir, { recursive: true });
  fs.writeFileSync(path.join(saveDir, 'SAVE.BIN'), Buffer.alloc(16 * 1024, 0x5a));

  try {
    saveVault.init({ userDataDir, ludusaviDir: '', ludusaviManifest: '' });
    // Registro sem passar autoBackup deve nascer true por padrão
    const reg = await saveVault.registerEntry({ id: 'psp:yugioh', systemId: 'psp', title: 'Yu-Gi-Oh! GX', savePath: saveDir });
    assert.equal(reg.autoBackup, true, 'autoBackup deve ser true por padrão');

    // Desabilitar por plataforma desliga entradas da plataforma
    await saveVault.togglePlatformAuto('psp', false);
    let lst = await saveVault.listAll(null, [], { force: true });
    assert.equal(lst.platformAuto.psp, false);
    assert.equal(lst.entries.find(e => e.id === 'psp:yugioh').autoBackup, false);

    // Reabilitar por plataforma religa
    await saveVault.togglePlatformAuto('psp', true);
    lst = await saveVault.listAll(null, [], { force: true });
    assert.equal(lst.platformAuto.psp, true);
    assert.equal(lst.entries.find(e => e.id === 'psp:yugioh').autoBackup, true);

    // Criar backup, adicionar comentário curto e fixar
    const bk = await saveVault.backupNow({ id: 'psp:yugioh', note: 'Início' });
    const zipPath = bk.snapshot.path;
    await saveVault.updateSnapshotMeta({ zipPath, note: 'Antes do duelo final', pinned: true });
    lst = await saveVault.listAll(null, [], { force: true });
    const snap = lst.entries.find(e => e.id === 'psp:yugioh').snapshots[0];
    assert.equal(snap.note, 'Antes do duelo final');
    assert.equal(snap.pinned, true);
    assert.ok(lst.storage.activeBytes > 0);

    // Tentar excluir backup fixado deve falhar
    await assert.rejects(
      () => saveVault.deleteSnapshot({ zipPath, entryId: 'psp:yugioh', title: 'Yu-Gi-Oh! GX', systemId: 'psp' }),
      /fixado/i
    );

    // Desfixar e excluir -> vai para a lixeira (30 dias)
    await saveVault.updateSnapshotMeta({ zipPath, pinned: false });
    const del = await saveVault.deleteSnapshot({ zipPath, entryId: 'psp:yugioh', title: 'Yu-Gi-Oh! GX', systemId: 'psp' });
    assert.equal(del.ok, true);
    assert.ok(del.trashed && del.trashed.id);

    lst = await saveVault.listAll(null, [], { force: true });
    assert.equal(lst.entries.find(e => e.id === 'psp:yugioh').snapshots.length, 0);
    assert.equal(lst.trash.length, 1);
    assert.equal(lst.trash[0].daysLeft, 30);
    assert.ok(lst.storage.trashBytes > 0);

    // Recuperar da lixeira -> volta para o Memory Card com o comentário preservado
    const rec = await saveVault.restoreFromTrash({ trashId: del.trashed.id });
    assert.equal(rec.ok, true);
    lst = await saveVault.listAll(null, [], { force: true });
    assert.equal(lst.trash.length, 0);
    assert.equal(lst.entries.find(e => e.id === 'psp:yugioh').snapshots.length, 1);
    assert.equal(lst.entries.find(e => e.id === 'psp:yugioh').snapshots[0].note, 'Antes do duelo final');
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.rmSync(gamesRoot, { recursive: true, force: true });
  }
});

test('Memory Card: save com muitos arquivos ou pasta funda também dispara o backup, e o lote para quando um jogo abre', async () => {
  const userDataDir = makeTempDir('orbitals-mc-fundo-'), root = makeTempDir('orbitals-mc-saves-');
  try {
    const muitos = path.join(root, 'muitos'), fundo = path.join(root, 'fundo');
    fs.mkdirSync(muitos); fs.mkdirSync(path.join(fundo, 'a', 'b', 'c', 'd', 'e'), { recursive: true });
    for (let i = 0; i < 300; i++) fs.writeFileSync(path.join(muitos, `f${String(i).padStart(3, '0')}.sav`), 'x');
    fs.writeFileSync(path.join(fundo, 'a', 'b', 'c', 'd', 'e', 'save'), 'x');
    saveVault.init({ userDataDir, ludusaviDir: '', ludusaviManifest: '' });
    await saveVault.setSchedule({ enabled: true, includeDetected: false });
    for (const [id, p] of [['pc:muitos', muitos], ['pc:fundo', fundo]]) await saveVault.registerEntry({ id, systemId: 'pc', title: id, savePath: p, autoBackup: true });
    const parado = await saveVault.runAutoBackupBatch({ reason: 'scheduled', shouldStop: () => true });
    assert.equal(parado.backedUp, 0);
    assert.equal((await saveVault.runAutoBackupBatch({ reason: 'scheduled' })).backedUp, 2, 'o que ficou para trás entra no próximo ciclo');
    assert.equal((await saveVault.runAutoBackupBatch({ reason: 'scheduled' })).backedUp, 0);
    const depois = new Date(Date.now() + 60000);
    fs.utimesSync(path.join(muitos, 'f299.sav'), depois, depois);
    fs.utimesSync(path.join(fundo, 'a', 'b', 'c', 'd', 'e', 'save'), depois, depois);
    assert.equal((await saveVault.runAutoBackupBatch({ reason: 'scheduled' })).backedUp, 2);
  } finally { for (const d of [userDataDir, root]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('Memory Card: exclusões ao mesmo tempo ficam todas na lixeira, que acompanha a pasta de dados', async () => {
  const userDataDir = makeTempDir('orbitals-mc-lixo-'), root = makeTempDir('orbitals-mc-saves-');
  const outra = userDataDir + '-movida';
  try {
    fs.writeFileSync(path.join(root, 'a.sav'), 'x');
    saveVault.init({ userDataDir, ludusaviDir: '', ludusaviManifest: '' });
    await saveVault.registerEntry({ id: 'pc:x', systemId: 'pc', title: 'X', savePath: root });
    const r = await saveVault.backupNow({ id: 'pc:x' });
    const dir = path.dirname(r.snapshot.path), zips = [1, 2, 3, 4].map(i => path.join(dir, `c${i}.zip`));
    for (const z of zips) fs.copyFileSync(r.snapshot.path, z);
    await Promise.all(zips.map(zipPath => saveVault.deleteSnapshot({ zipPath, entryId: 'pc:x' })));
    assert.equal((await saveVault.listTrash()).length, 4);
    fs.renameSync(userDataDir, outra);
    saveVault.init({ userDataDir: outra, ludusaviDir: '', ludusaviManifest: '' });
    assert.equal((await saveVault.listTrash()).length, 4);
    assert.deepEqual(await saveVault.emptyTrash(), { ok: true, removed: 4 });
  } finally { for (const d of [userDataDir, outra, root]) fs.rmSync(d, { recursive: true, force: true }); }
});
