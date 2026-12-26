'use strict';
// [FORK] Testes da plataforma Fan Games e do atualizador por jogo (local-library + console-game-overview).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLocalLibraryManager } = require('../../main/fork/local-library');
const platMeta = require('../../main/fork/platform-meta');

test('platform-meta registra a plataforma Fan Games', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-pm-'));
  try {
    if (typeof platMeta.init === 'function') platMeta.init(dir);
    const res = await platMeta.getAll();
    const fg = res && res.meta && res.meta.fangames;
    assert.ok(fg, 'fangames existe em platform-meta');
    assert.equal(fg.name, 'Fan Games');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('local-library: pasta de Fan Games importa na plataforma fangames, permite mover jogos e vincular atualizador', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-fangames-'));
  try {
    const dataDir = path.join(dir, 'data');
    const localRoot = path.join(dir, 'JogosLocais');
    const fanRoot = path.join(dir, 'FanGames');
    const digimonDir = path.join(fanRoot, 'Digimon Fan Game');
    const bjfDir = path.join(localRoot, 'Beyond Jump Force');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'local-library.json'), JSON.stringify({ pastas: [], pastasFanGames: [], games: [], historicoImportacoes: [] }));
    fs.mkdirSync(digimonDir, { recursive: true });
    fs.mkdirSync(bjfDir, { recursive: true });
    const digimonExe = path.join(digimonDir, 'Digimon.exe');
    const digimonUpdater = path.join(digimonDir, 'Updater.exe');
    const bjfExe = path.join(bjfDir, 'BeyondJumpForce.exe');
    const bjfUpdater = path.join(bjfDir, 'Patcher.bat');
    fs.writeFileSync(digimonExe, 'MZ');
    fs.writeFileSync(digimonUpdater, 'MZ');
    fs.writeFileSync(bjfExe, 'MZ');
    fs.writeFileSync(bjfUpdater, '@echo off');

    const mgr = createLocalLibraryManager({ dataDir });
    await mgr.addFolder(localRoot);
    const addFan = await mgr.addFanGameFolder(fanRoot);
    assert.equal(addFan.ok, true);
    assert.deepEqual(mgr.getFanGameFolders(), [fanRoot]);

    const scan = await mgr.scanNow();
    assert.equal(scan.ok, true);
    assert.equal(scan.found.length, 2);
    const digimonFound = scan.found.find(x => x.nome === 'Digimon Fan Game');
    const bjfFound = scan.found.find(x => x.nome === 'Beyond Jump Force');
    assert.equal(digimonFound.platform, 'fangames');
    assert.equal(bjfFound.platform, 'local');

    const imp = await mgr.importGames([digimonFound, bjfFound]);
    assert.equal(imp.imported, 2);

    let entries = mgr.getShelfEntries();
    const dEntry = entries.find(e => e.title === 'Digimon Fan Game');
    const bEntry = entries.find(e => e.title === 'Beyond Jump Force');
    assert.equal(dEntry.platform, 'fangames');
    assert.equal(bEntry.platform, 'local');

    // Mover Beyond Jump Force de Jogos Locais para Fan Games mantendo o mesmo id
    const moved = await mgr.setGamePlatform(bEntry.id, 'fangames');
    assert.equal(moved.ok, true);
    assert.equal(moved.platform, 'fangames');
    entries = mgr.getShelfEntries();
    assert.equal(entries.find(e => e.id === bEntry.id).platform, 'fangames');

    // Fan Game que mudou de pasta (versão nova numa pasta própria): a busca acha e aceitar o achado da varredura conserta
    const novaDir = path.join(fanRoot, 'Digimon Fan Game v2');
    fs.renameSync(digimonDir, novaDir);
    const mudou = (await mgr.scanNow()).found.find(x => x.mudouDeLugar);
    assert.ok(mudou, 'a varredura não disse que o jogo mudou de lugar');
    const aceito = await mgr.relinkGames([{ id: mudou.jogoId, novoCaminhoExe: mudou.caminhoExe, novoInstallDir: mudou.pastaRaiz }]);
    assert.equal(aceito.relinked, 1, 'aceitar o achado da varredura foi recusado');
    fs.renameSync(novaDir, digimonDir);
    const perdidos = await mgr.searchLostGames();
    assert.equal(perdidos.items.length, 1, 'a busca não olhou a pasta de Fan Games');
    assert.equal((await mgr.relinkGames(perdidos.items)).relinked, 1);

    // Vincular atualizador (.exe e .bat) e recusar extensão inválida
    const bad = await mgr.setGameUpdater(dEntry.id, path.join(digimonDir, 'readme.txt'));
    assert.equal(bad.ok, false);

    const u1 = await mgr.setGameUpdater(dEntry.id, digimonUpdater);
    assert.equal(u1.ok, true);
    assert.equal(mgr.getGameUpdater(dEntry.id).updaterPath, digimonUpdater);

    const u2 = await mgr.setGameUpdater(bEntry.id, bjfUpdater);
    assert.equal(u2.ok, true);
    assert.equal(mgr.getShelfEntries().find(e => e.id === bEntry.id).updaterPath, bjfUpdater);

    // Registrar data da última atualização ao executar o atualizador
    const ts = Date.parse('2026-12-23T13:00:00Z');
    const mk = await mgr.markUpdaterRun(bEntry.id, ts);
    assert.equal(mk.ok, true);
    assert.equal(mk.lastUpdatedAt, ts);
    assert.equal(mgr.getShelfEntries().find(e => e.id === bEntry.id).lastUpdatedAt, ts);

    // Remover atualizador
    const clr = await mgr.setGameUpdater(dEntry.id, '');
    assert.equal(clr.ok, true);
    assert.equal(mgr.getGameUpdater(dEntry.id).updaterPath, '');

    await mgr.flush();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// 23/12/2026: três seletores de arquivo chamavam deps.dialog, que o main.js nunca passou, e quebravam ao abrir
test('main/fork/index.js só usa dependências que o main.js entrega no fork.init', () => {
  const root = path.join(__dirname, '..', '..');
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  const i = main.indexOf('fork.init({');
  const init = main.slice(i, main.indexOf('\n});', i));
  const used = new Set([...fs.readFileSync(path.join(root, 'main', 'fork', 'index.js'), 'utf8').matchAll(/\bdeps\.([a-zA-Z]+)\s*[.(]/g)].map(m => m[1]));
  assert.ok(used.has('openDialog') && i > 0);
  assert.deepEqual([...used].filter(k => !new RegExp(`\\b${k}\\b\\s*[,:}\\n]`).test(init)), []);
});
