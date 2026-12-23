'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');

const {
  createModsManager,
  gameFolderKey,
  detectWrapperPrefix,
  computeDeploymentPlan
} = require('../../main/fork/mods');
const consoleMods = require('../../renderer/fork/theme/console-mods');

async function makeTempEnv() {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'boxshelf-mods-'));
  const dataDir = path.join(root, 'data');
  const gameDir = path.join(root, 'game');
  const srcRoot = path.join(root, 'sources');
  await Promise.all([
    fsp.mkdir(dataDir, { recursive: true }),
    fsp.mkdir(gameDir, { recursive: true }),
    fsp.mkdir(srcRoot, { recursive: true })
  ]);
  return {
    root,
    dataDir,
    gameDir,
    srcRoot,
    cleanup: () => fsp.rm(root, { recursive: true, force: true })
  };
}

test('gameFolderKey gera chave determinística e segura por ID de jogo', () => {
  const k1 = gameFolderKey('steam:12345');
  const k2 = gameFolderKey('steam:12345');
  const k3 = gameFolderKey('steam:99999');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.match(k1, /^steam-12345-[0-9a-f]{10}$/);
  assert.throws(() => gameFolderKey('   '), /inválido/i);
});

test('detectWrapperPrefix remove pasta única de embrulho mas preserva pastas padrão de jogo', () => {
  assert.equal(
    detectWrapperPrefix(['MeuModPack/Data/tex.pak', 'MeuModPack/Data/config.ini']),
    'MeuModPack/'
  );
  assert.equal(detectWrapperPrefix(['Data/tex.pak', 'Data/config.ini']), '');
  assert.equal(detectWrapperPrefix(['BepInEx/plugins/foo.dll']), '');
  assert.equal(detectWrapperPrefix(['readme.txt', 'MeuModPack/a.bin']), '');
});

test('computeDeploymentPlan resolve prioridade por ordem crescente (maior vence) e reporta conflitos', () => {
  const { winners, conflictsByMod } = computeDeploymentPlan([
    { id: 'm1', name: 'Mod Base', enabled: true, order: 1, files: ['Data/a.pak', 'Data/shared.pak'] },
    { id: 'm2', name: 'Mod Override', enabled: true, order: 2, files: ['Data/shared.pak', 'Data/b.pak'] },
    { id: 'm3', name: 'Mod Inativo', enabled: false, order: 3, files: ['Data/shared.pak'] }
  ]);
  assert.equal(winners.get('Data/a.pak').modId, 'm1');
  assert.equal(winners.get('Data/b.pak').modId, 'm2');
  assert.equal(winners.get('Data/shared.pak').modId, 'm2');
  assert.equal(conflictsByMod.m1[0].isWinner, false);
  assert.equal(conflictsByMod.m1[0].winnerModId, 'm2');
  assert.equal(conflictsByMod.m2[0].isWinner, true);
  assert.equal(conflictsByMod.m3, undefined);
});

test('createModsManager: importa pasta/zip, cria hardlink no jogo, faz backup ao sobrescrever e restaura ao desativar/remover', async () => {
  const env = await makeTempEnv();
  try {
    // Arquivo original do jogo que será sobrescrito pelo mod
    const origRel = path.join('Data', 'config.ini');
    const origFile = path.join(env.gameDir, origRel);
    await fsp.mkdir(path.dirname(origFile), { recursive: true });
    await fsp.writeFile(origFile, 'ORIGINAL_CONFIG_BYTES', 'utf8');

    // Mod em pasta com pasta de embrulho
    const folderMod = path.join(env.srcRoot, 'hd-mod-folder');
    await fsp.mkdir(path.join(folderMod, 'PacoteHD', 'Data'), { recursive: true });
    await fsp.writeFile(path.join(folderMod, 'PacoteHD', 'Data', 'config.ini'), 'MOD_CONFIG_BYTES', 'utf8');
    await fsp.writeFile(path.join(folderMod, 'PacoteHD', 'Data', 'extra.pak'), 'EXTRA_PAK', 'utf8');

    // Mock de extractZip para pacote .zip
    const fakeZip = path.join(env.srcRoot, 'patch.zip');
    await fsp.writeFile(fakeZip, 'PK-MOCK', 'utf8');

    const mgr = createModsManager({
      dataDir: env.dataDir,
      getGameDir: async () => env.gameDir,
      extractZip: async (_zipPath, destDir) => {
        await fsp.mkdir(path.join(destDir, 'BepInEx', 'plugins'), { recursive: true });
        await fsp.writeFile(path.join(destDir, 'BepInEx', 'plugins', 'fix.dll'), 'DLL_V1', 'utf8');
      }
    });

    // Importa pasta (remove wrapper PacoteHD/)
    let st = await mgr.addMod({ gameId: 'steam:100', mode: 'folder', sourcePath: folderMod, name: 'HD Pack' });
    assert.equal(st.mods.length, 1);
    assert.equal(st.mods[0].enabled, false);
    assert.equal(st.mods[0].fileCount, 2);

    // Importa .zip via extractZip
    st = await mgr.addMod({ gameId: 'steam:100', mode: 'archive', sourcePath: fakeZip, name: 'Patch ZIP' });
    assert.equal(st.mods.length, 2);

    // Rejeita arquivo e pasta inválidos
    await assert.rejects(
      () => mgr.addMod({ gameId: 'steam:100', mode: 'archive', sourcePath: path.join(env.srcRoot, 'missing.zip') }),
      /não encontrada/i
    );
    const badTxt = path.join(env.srcRoot, 'not-archive.txt');
    await fsp.writeFile(badTxt, 'x', 'utf8');
    await assert.rejects(
      () => mgr.addMod({ gameId: 'steam:100', mode: 'archive', sourcePath: badTxt }),
      /\.zip, \.7z ou \.rar/i
    );

    const modId = st.mods[0].id;
    // Ativa mod 1: deve fazer hardlink e backup do original
    st = await mgr.toggleMod({ gameId: 'steam:100', modId, enabled: true });
    assert.equal(st.mods[0].enabled, true);
    assert.equal(await fsp.readFile(origFile, 'utf8'), 'MOD_CONFIG_BYTES');
    assert.deepEqual([await mgr.replacesFiles('steam:100'), await mgr.replacesFiles('steam:999')], [true, false]); // a Steam não pode validar este jogo por trás
    assert.equal(await fsp.readFile(path.join(env.gameDir, 'Data', 'extra.pak'), 'utf8'), 'EXTRA_PAK');

    // Verifica hardlink (quando o volume/OS permite link) ou fallback explícito para cópia
    const stateJson = JSON.parse(
      await fsp.readFile(path.join(env.dataDir, 'mods-staging', gameFolderKey('steam:100'), 'mods-state.json'), 'utf8')
    );
    const dep = stateJson.deployed['Data/config.ini'];
    assert.ok(dep && (dep.method === 'hardlink' || dep.method === 'copy'), `método inesperado: ${dep && dep.method}`);
    if (dep.method === 'hardlink') {
      const stagedConfig = path.join(env.dataDir, 'mods-staging', gameFolderKey('steam:100'), 'mods', modId, 'Data', 'config.ini');
      const [gameStat, stageStat] = await Promise.all([fsp.stat(origFile), fsp.stat(stagedConfig)]);
      assert.equal(gameStat.ino, stageStat.ino, 'hardlink deve compartilhar o mesmo inode no volume');
    }

    // Desativa mod 1: deve restaurar bytes originais e apagar arquivo extra
    st = await mgr.toggleMod({ gameId: 'steam:100', modId, enabled: false });
    assert.equal(st.mods[0].enabled, false);
    assert.equal(await fsp.readFile(origFile, 'utf8'), 'ORIGINAL_CONFIG_BYTES');
    assert.equal(fs.existsSync(path.join(env.gameDir, 'Data', 'extra.pak')), false);

    // Ativa novamente e remove diretamente: restaura original e apaga staging do mod
    await mgr.toggleMod({ gameId: 'steam:100', modId, enabled: true });
    st = await mgr.removeMod({ gameId: 'steam:100', modId });
    assert.equal(st.mods.length, 1);
    assert.equal(await fsp.readFile(origFile, 'utf8'), 'ORIGINAL_CONFIG_BYTES');
    const stagedRemoved = path.join(env.dataDir, 'mods-staging', gameFolderKey('steam:100'), 'mods', modId, 'Data', 'config.ini');
    assert.equal(fs.existsSync(stagedRemoved), false);
  } finally {
    await env.cleanup();
  }
});

test('createModsManager: conflito de prioridade entre mods e reordenação com Up/Down', async () => {
  const env = await makeTempEnv();
  try {
    const dirA = path.join(env.srcRoot, 'modA');
    const dirB = path.join(env.srcRoot, 'modB');
    await fsp.mkdir(path.join(dirA, 'Data'), { recursive: true });
    await fsp.mkdir(path.join(dirB, 'Data'), { recursive: true });
    await fsp.writeFile(path.join(dirA, 'Data', 'shared.txt'), 'FROM_A', 'utf8');
    await fsp.writeFile(path.join(dirB, 'Data', 'shared.txt'), 'FROM_B', 'utf8');

    const mgr = createModsManager({
      dataDir: env.dataDir,
      getGameDir: async () => env.gameDir
    });
    let st = await mgr.addMod({ gameId: 'steam:200', mode: 'folder', sourcePath: dirA, name: 'Mod A' });
    st = await mgr.addMod({ gameId: 'steam:200', mode: 'folder', sourcePath: dirB, name: 'Mod B' });
    const [modA, modB] = st.mods;

    await mgr.toggleMod({ gameId: 'steam:200', modId: modA.id, enabled: true });
    st = await mgr.toggleMod({ gameId: 'steam:200', modId: modB.id, enabled: true });

    const sharedGameFile = path.join(env.gameDir, 'Data', 'shared.txt');
    // Ordem: Mod A (#1), Mod B (#2) -> Mod B vence
    assert.equal(await fsp.readFile(sharedGameFile, 'utf8'), 'FROM_B');
    assert.equal(st.mods[0].conflicts[0].isWinner, false);
    assert.equal(st.mods[1].conflicts[0].isWinner, true);

    // Sobe Mod B para #1 -> Mod A vira #2 e passa a vencer
    st = await mgr.reorderMod({ gameId: 'steam:200', modId: modB.id, direction: 'up' });
    assert.equal(st.mods[0].id, modB.id);
    assert.equal(st.mods[1].id, modA.id);
    assert.equal(await fsp.readFile(sharedGameFile, 'utf8'), 'FROM_A');
  } finally {
    await env.cleanup();
  }
});

test('createModsManager: falha de backup aborta ativação e mantém arquivo original intocado', async () => {
  const env = await makeTempEnv();
  try {
    const targetFile = path.join(env.gameDir, 'Data', 'savecritical.bin');
    await fsp.mkdir(path.dirname(targetFile), { recursive: true });
    await fsp.writeFile(targetFile, 'SACRED_ORIGINAL', 'utf8');

    const modDir = path.join(env.srcRoot, 'mod-fail-backup');
    await fsp.mkdir(path.join(modDir, 'Data'), { recursive: true });
    await fsp.writeFile(path.join(modDir, 'Data', 'savecritical.bin'), 'CORRUPT_MOD', 'utf8');

    const mgr = createModsManager({
      dataDir: env.dataDir,
      getGameDir: async () => env.gameDir,
      backupCopy: async () => { throw new Error('Disco cheio simulado no backup'); }
    });
    const st = await mgr.addMod({ gameId: 'steam:300', mode: 'folder', sourcePath: modDir, name: 'Risky' });
    await assert.rejects(
      () => mgr.toggleMod({ gameId: 'steam:300', modId: st.mods[0].id, enabled: true }),
      /Disco cheio simulado/
    );
    assert.equal(await fsp.readFile(targetFile, 'utf8'), 'SACRED_ORIGINAL');
    const after = await mgr.getState('steam:300');
    assert.equal(after.mods[0].enabled, false);
  } finally {
    await env.cleanup();
  }
});

test('createModsManager: bloqueia mutações quando jogo está rodando, em perfil não principal ou caminhos perigosos', async () => {
  const env = await makeTempEnv();
  try {
    let running = true;
    let owner = true;
    const modDir = path.join(env.srcRoot, 'mod-lock');
    await fsp.mkdir(path.join(modDir, 'Data'), { recursive: true });
    await fsp.writeFile(path.join(modDir, 'Data', 'a.txt'), 'A', 'utf8');

    const mgr = createModsManager({
      dataDir: env.dataDir,
      getGameDir: async () => env.gameDir,
      isGameRunning: () => running,
      isOwner: async () => owner
    });

    await assert.rejects(
      () => mgr.addMod({ gameId: 'steam:400', mode: 'folder', sourcePath: modDir, name: 'Locked' }),
      /Feche o jogo/i
    );

    running = false;
    const st = await mgr.addMod({ gameId: 'steam:400', mode: 'folder', sourcePath: modDir, name: 'Allowed' });
    assert.equal(st.mods.length, 1);

    owner = false;
    const readOnly = await mgr.getState('steam:400');
    assert.equal(readOnly.isOwner, false);
    assert.equal(readOnly.mods.length, 1);
    await assert.rejects(
      () => mgr.toggleMod({ gameId: 'steam:400', modId: st.mods[0].id, enabled: true }),
      /conta principal/i
    );
    await assert.rejects(
      () => mgr.setGameDir({ gameId: 'steam:400', dir: env.gameDir }),
      /conta principal/i
    );

    owner = true;
    await assert.rejects(
      () => mgr.setGameDir({ gameId: 'steam:400', dir: 'C:\\Windows' }),
      /sistema|perigosa|raiz/i
    );
    await assert.rejects(
      () => mgr.setConfig({ stagingDir: path.parse(env.root).root }),
      /raiz|disco/i
    );
  } finally {
    await env.cleanup();
  }
});

test('console-mods e console-game: conflictSummary resume conflitos e aba Mods está incluída em TABS', () => {
  assert.equal(consoleMods.conflictSummary({ conflicts: [] }), '');
  assert.match(
    consoleMods.conflictSummary({ conflicts: [{ isWinner: false, winnerName: 'Texture Pack' }] }),
    /1 arquivo sobrescrito por "Texture Pack"/
  );
  assert.match(
    consoleMods.conflictSummary({ conflicts: [{ isWinner: true }, { isWinner: true }] }),
    /Vence conflito em 2 arquivos/
  );

  const consoleGameSrc = fs.readFileSync(
    path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-game.js'),
    'utf8'
  );
  const idxSaves = consoleGameSrc.indexOf("id: 'saves'");
  const idxMods = consoleGameSrc.indexOf("id: 'mods'");
  assert.ok(idxMods > idxSaves && idxSaves > 0, 'aba Mods deve aparecer depois de Saves');
});
