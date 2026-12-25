'use strict';
// [FORK] manager.js checkMissingBios: abrir um jogo não fica preso à conferência da BIOS (emulador num HD ocupado).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'layouts', 'manager.js'), 'utf8');
const corpo = src.slice(src.indexOf('  const biosCache = new Map();'), src.indexOf('  function launchById(gameId)'));
const JOGO = { kind: 'rom' }, PS2 = { id: 'ps2' };
function tela(responde) {
  let pedidos = 0;
  const modais = [];
  const ctx = { Promise, console, clearTimeout, setTimeout: (f, ms) => setTimeout(f, ms / 60), t: s => s, bridge: () => null,
    window: { boxshelf: { emuSetupStatus: () => { pedidos++; return responde(); } }, FORK_MODAL: { open: o => { modais.push(o); return { querySelector: () => ({ addEventListener() {} }) }; } } } };
  return { checa: vm.runInNewContext(corpo + ';checkMissingBios', ctx), pedidos: () => pedidos, modais };
}

test('BIOS: disco que não responde não segura o jogo, dois toques abrem um só, e a próxima vez confere de novo', async () => {
  const s = tela(() => new Promise(() => {}));
  let abriu = 0;
  await Promise.all([s.checa(JOGO, PS2, () => abriu++), s.checa(JOGO, PS2, () => abriu++)]);
  assert.deepEqual([abriu, s.pedidos()], [1, 1]);
  await s.checa(JOGO, PS2, () => abriu++);
  assert.deepEqual([abriu, s.pedidos()], [2, 2]);
});

test('BIOS: faltando avisa em vez de abrir; presente abre direto e a resposta fica guardada', async () => {
  let abriu = 0;
  const falta = tela(async () => ({ supported: true, name: 'PCSX2', bios: { ok: false, need: 'any' } }));
  await falta.checa(JOGO, PS2, () => abriu++);
  assert.deepEqual([abriu, falta.modais.length], [0, 1]);
  const tem = tela(async () => ({ supported: true, name: 'PCSX2', bios: { ok: true, need: 'any' } }));
  await tem.checa(JOGO, PS2, () => abriu++); await tem.checa(JOGO, PS2, () => abriu++);
  assert.deepEqual([abriu, tem.pedidos()], [2, 1]);
});
