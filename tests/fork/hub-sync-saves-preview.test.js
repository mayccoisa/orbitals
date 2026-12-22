'use strict';
// A prévia de saves do Hub não pode varrer a pasta no meio do getState(): a versão síncrona travava o
// processo principal a cada mudança de estado (revisão técnica de 20/12/2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHubSyncManager, scanSaveMirrorFiles, measureSavesPreview } = require('../../main/fork/hub-sync');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-hubprev-')); }
function rm(dir) { fs.rmSync(dir, { recursive: true, force: true }); }
function salvar(root, game, files) {
  const dir = path.join(root, game);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'mapping.yaml'), 'x');
  for (const [rel, bytes] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), Buffer.alloc(bytes));
  }
}

test('hub-sync: varredura assíncrona mantém a ordem e o caminho relativo do espelho', async () => {
  const dir = tmp();
  try {
    const saves = path.join(dir, 'saves');
    salvar(saves, 'Hades', { 'b/save2.sav': 10, 'a.sav': 5 });
    salvar(saves, 'celeste', { 'slot.sav': 1 });
    fs.mkdirSync(path.join(saves, 'SemMapping'), { recursive: true }); // pasta sem mapping.yaml fica de fora
    fs.writeFileSync(path.join(saves, 'SemMapping', 'x.sav'), 'x');
    const out = await scanSaveMirrorFiles(saves, '', false);
    assert.deepEqual(out.map(f => f.relPath), ['celeste/mapping.yaml', 'celeste/slot.sav', 'Hades/a.sav', 'Hades/b/save2.sav', 'Hades/mapping.yaml']);
    assert.deepEqual(await scanSaveMirrorFiles(path.join(dir, 'nao-existe'), '', false), []);
  } finally { rm(dir); }
});

test('hub-sync: Memory Card entra com o título do registro', async () => {
  const dir = tmp();
  try {
    const vault = path.join(dir, 'save-vault');
    fs.mkdirSync(path.join(vault, 'pc_steam_1'), { recursive: true });
    fs.writeFileSync(path.join(vault, 'pc_steam_1', 'snap1.zip'), 'z');
    fs.writeFileSync(path.join(vault, 'pc_steam_1', 'notas.txt'), 'n');
    fs.mkdirSync(path.join(vault, '_trash')); fs.writeFileSync(path.join(vault, '_trash', 'excluido.zip'), 'x');
    fs.writeFileSync(path.join(vault, 'registry.json'), JSON.stringify({ entries: { a: { id: 'pc_steam_1', title: 'Hades: Edição?' } } }));
    const out = await scanSaveMirrorFiles('', vault, true);
    assert.deepEqual(out.map(f => f.relPath), ['_MemoryCard/Hades_ Edição_/snap1.zip']);
    assert.deepEqual(await scanSaveMirrorFiles('', vault, false), []);
  } finally { rm(dir); }
});

test('hub-sync: getState devolve na hora e a prévia chega depois, sem varrer de novo enquanto vale', async () => {
  const dir = tmp();
  try {
    const saves = path.join(dir, 'saves');
    salvar(saves, 'Hades', { 'a.sav': 1048576 });
    const estados = [];
    const mgr = createHubSyncManager({ dataDir: dir, autoImportPlaynite: false, offline: true, onStateChanged: s => estados.push(s) });
    mgr.saveConfig({ savesFolder: saves });
    const antes = mgr.getState().savesPreview;
    assert.equal(antes.calculando, true);
    for (let i = 0; i < 50 && !estados.some(s => s.savesPreview && s.savesPreview.files === 2); i++) await new Promise(r => setTimeout(r, 20));
    const depois = mgr.getState().savesPreview;
    assert.equal(depois.calculando, false);
    assert.equal(depois.games, 1);
    assert.equal(depois.files, 2);
    assert.equal(depois.totalMb, 1);
    assert.deepEqual(await measureSavesPreview(saves, '', false), { games: 1, files: 2, totalMb: 1, savesDir: saves });
  } finally { rm(dir); }
});
