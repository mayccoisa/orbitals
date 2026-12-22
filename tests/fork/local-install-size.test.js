'use strict';
// [FORK] Instalações fictícias em pasta temporária, sem acesso à biblioteca pessoal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createLocalLibraryManager } = require('../../main/fork/local-library');

test('tamanho local soma pasta e subpastas, ignora junções e recusa raízes compartilhadas', async t => {
  const tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'orbitals-size-')));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const dataDir = path.join(tmp, 'dados');
  const installDir = path.join(tmp, 'jogos', 'Teste');
  const exePath = path.join(installDir, 'jogo.exe');
  await fs.mkdir(dataDir);
  await fs.mkdir(path.join(installDir, 'assets'), { recursive: true });
  await fs.writeFile(exePath, Buffer.alloc(123));
  await fs.writeFile(path.join(installDir, 'assets', 'som.wav'), Buffer.alloc(2000));
  await fs.symlink(dataDir, path.join(installDir, 'atalho'), 'junction');
  const game = { id: 'local-teste', exePath, installDir };
  async function library(games, pastas = [path.dirname(installDir)]) {
    await fs.writeFile(path.join(dataDir, 'local-library.json'), JSON.stringify({ games, pastas }));
    return createLocalLibraryManager({ dataDir });
  }
  const lib = await library([game]);
  assert.equal(await lib.installBytes(game.id), 2123);
  assert.equal(await lib.installBytes({ id: game.id }), null);
  assert.equal(await lib.installBytes(installDir), null);
  const shared = await library([game, { ...game, id: 'outro', exePath: path.join(installDir, 'outro.exe') }]);
  assert.equal(await shared.installBytes(game.id), null);
  assert.equal(await (await library([game], [installDir])).installBytes(game.id), null);
  assert.equal(await (await library([{ ...game, uninstalled: true }])).installBytes(game.id), null);
  await fs.unlink(exePath);
  assert.equal(await lib.installBytes(game.id), null);
});
