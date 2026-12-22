'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { findGameFolder } = require('../../main/fork/game-folder');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-pasta-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const mk = (...p) => { const f = path.join(tmp, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); return f; };
const a = path.join(tmp, 'a'), b = path.join(tmp, 'b');
mk('a', 'outro.nro');
const rom = mk('b', '_revisar', 'Events (1.1a)', 'switch-time.nro');
const fora = mk('fora.txt');
const getCfg = () => ({ systems: { sw: { romDirs: [a, b] } } });

test('jogo de console: destaca o arquivo, mesmo na segunda pasta do sistema', async () => {
  assert.deepEqual(await findGameFolder({ id: 'sw:' + rom, systemId: 'sw', file: rom }, { getCfg }), { select: rom });
});
test('arquivo fora das pastas do console nunca é mostrado; abre a pasta do console', async () => {
  for (const file of [fora, '..\\fora.txt', '../fora.txt']) assert.deepEqual(await findGameFolder({ systemId: 'sw', file }, { getCfg }), { open: a });
  assert.equal(await findGameFolder({ systemId: '__proto__', file: fora }, { getCfg }), null);
});
test('jogo de PC: executável, pasta e pasta de instalação da Steam', async () => {
  const deps = { getCfg, byId: id => ({ x: { exe: rom, dir: b }, y: { exe: path.join(b, 'sumiu.exe'), dir: b } })[id], getInstallDir: async id => (id === 'steam-1' ? a : '') };
  assert.deepEqual(await findGameFolder({ id: 'x' }, deps), { select: rom });
  assert.deepEqual(await findGameFolder({ id: 'y' }, deps), { open: b });
  assert.deepEqual(await findGameFolder({ id: 'steam-1', systemId: 'pc' }, deps), { open: a });
  assert.equal(await findGameFolder({ id: 'steam-2', systemId: 'pc' }, deps), null);
});
