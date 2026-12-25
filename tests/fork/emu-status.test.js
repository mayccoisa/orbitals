'use strict';
// [FORK] emu-status.js: o estado dos emuladores é lido numa thread, com a mesma resposta que o upstream dava na janela.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createEmuStatus } = require('../../main/fork/emu-status');

const pasta = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-emu-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
const mk = (p, b = 'x') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); return p; };
const pedido = (dir, o) => ({ systemId: 'snes', raCore: '', romDirs: [], dataDir: dir, appRoot: dir, documents: path.join(dir, 'Documentos'), ...o });

test('emulador num disco que não responde: a janela segue viva e os pedidos vão um por vez', async t => {
  const dir = pasta(t), conta = path.join(dir, 'conta');
  const file = mk(path.join(dir, 'lenta.js'), `const { parentPort, workerData } = require('worker_threads'); const fs = require('fs');
    fs.appendFileSync(${JSON.stringify(conta)}, '['); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400); fs.appendFileSync(${JSON.stringify(conta)}, ']');
    parentPort.postMessage({ out: { status: { id: workerData.systemId } } });`);
  const s = createEmuStatus({ file });
  let maior = 0, antes = Date.now();
  const vigia = setInterval(() => { maior = Math.max(maior, Date.now() - antes); antes = Date.now(); }, 10);
  const r = await Promise.all(['snes', 'snes', 'gba'].map(systemId => s(pedido(dir, { systemId, exe: 'x' }))));
  clearInterval(vigia);
  assert.deepEqual(r.map(x => x.status.id), ['snes', 'snes', 'gba']);
  assert.equal(fs.readFileSync(conta, 'utf8'), '[][]', 'pedido repetido divide a consulta, e nunca duas ao mesmo tempo');
  assert.ok(maior < 300, `parou ${maior} ms`);
});

test('o pedido mais novo passa na frente: é o do jogo que a pessoa abriu', async t => {
  const dir = pasta(t);
  const file = mk(path.join(dir, 'passo.js'), `const { parentPort } = require('worker_threads'); setTimeout(() => parentPort.postMessage({ out: {} }), 60);`);
  const s = createEmuStatus({ file }), ordem = [], pede = systemId => s(pedido(dir, { systemId, exe: 'x' })).then(() => ordem.push(systemId));
  await Promise.all([pede('a'), pede('b'), pede('c'), pede('b'), pede('jogo')]);
  assert.deepEqual(ordem, ['a', 'jogo', 'b', 'b', 'c']);
});

test('disco que não responde a tempo falha só aquele pedido; o próximo roda', async t => {
  const dir = pasta(t), linhas = [];
  const file = mk(path.join(dir, 'presa.js'), `const { parentPort, workerData } = require('worker_threads'); if (workerData.systemId === 'gc') setInterval(() => {}, 1000); else parentPort.postMessage({ out: { status: {} } });`);
  const s = createEmuStatus({ file, limitMs: 1500, log: (...a) => linhas.push(a.join(' ')) });
  const preso = assert.rejects(s(pedido(dir, { systemId: 'gc', exe: 'x' })), /não respondeu a tempo/);
  assert.deepEqual(await s(pedido(dir, { systemId: 'psx', exe: 'x' })), { status: {} });
  await preso;
  assert.match(linhas.join('\n'), /gc .*não respondeu/);
});

// sem `file`, roda o main/fork/emu-status-worker.js de verdade
test('a consulta de verdade responde núcleo, BIOS e pasta, inclusive com Documentos em outro lugar', async t => {
  const dir = pasta(t), s = createEmuStatus();
  const ra = mk(path.join(dir, 'RA', 'retroarch.exe'));
  mk(path.join(dir, 'RA', 'retroarch.cfg'), 'libretro_directory = ":\\meus"\n');
  let r = await s(pedido(dir, { exe: ra, raCore: 'snes9x' }));
  assert.deepEqual([r.status.kind, r.core, r.bios, r.sharedBios], ['retroarch', false, null, path.join(dir, 'BIOS')]);
  mk(path.join(dir, 'RA', 'cores', 'snes9x_libretro.dll'));
  assert.equal((await s(pedido(dir, { exe: ra, raCore: 'snes9x' }))).core, true);
  const ps2 = mk(path.join(dir, 'PCSX2', 'pcsx2-qt.exe'));
  mk(path.join(dir, 'Documentos', 'PCSX2', 'inis', 'PCSX2.ini'), '[Folders]\nBios = bios\n');
  const bios = path.join(dir, 'Documentos', 'PCSX2', 'bios');
  r = await s(pedido(dir, { systemId: 'ps2', exe: ps2 }));
  assert.deepEqual([r.core, r.bios], [null, { need: 'any', ok: false, files: [], dir: bios }]);
  mk(path.join(bios, 'SCPH-70012.bin'));
  assert.equal((await s(pedido(dir, { systemId: 'ps2', exe: ps2 }))).bios.ok, true);
  r = await s(pedido(dir, { systemId: 'sw', exe: mk(path.join(dir, 'eden.exe')) }));
  assert.deepEqual([r.status, r.core, r.bios], [{ supported: false }, null, null]);
});
