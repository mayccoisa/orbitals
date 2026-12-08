'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const emuHotkeys = require(path.join(root, 'main', 'fork', 'emu-hotkeys.js'));
const homemenu = require(path.join(root, 'main', 'homemenu.js'));

function mkTemp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-emuhk-'));
}

test('sanitizeKey aceita combos validos e recusa entradas inseguras', () => {
  assert.equal(emuHotkeys.sanitizeKey('Shift + F1'), 'shift+f1');
  assert.equal(emuHotkeys.sanitizeKey('TAB'), 'tab');
  assert.equal(emuHotkeys.sanitizeKey('ctrl+z'), 'ctrl+z');
  assert.equal(emuHotkeys.sanitizeKey('f1; calc.exe'), '');
  assert.equal(emuHotkeys.sanitizeKey('javascript:alert(1)'), '');
  assert.equal(emuHotkeys.sanitizeKey(''), '');
});

test('resolveFor devolve defaults de emuladores (save, load, slot, fastForward) e vazio para PC', () => {
  const dir = mkTemp();
  emuHotkeys.init(dir);

  const pcsx2 = emuHotkeys.resolveFor('pcsx2');
  assert.equal(pcsx2.save, 'f1');
  assert.equal(pcsx2.load, 'f3');
  assert.equal(pcsx2.slotNext, 'f2');
  assert.equal(pcsx2.fastForward, 'tab');

  const retro = emuHotkeys.resolveFor('retroarch');
  assert.equal(retro.save, 'f2');
  assert.equal(retro.slotPrev, 'f6');
  assert.equal(retro.slotNext, 'f7');
  assert.equal(retro.fastForward, 'space');

  const pc = emuHotkeys.resolveFor('other');
  assert.deepEqual(pc, {});
});

test('saveEmulator persiste remapeamento, permite desativar acao e resetEmulator restaura padrao', async () => {
  const dir = mkTemp();
  emuHotkeys.init(dir);

  await emuHotkeys.saveEmulator('pcsx2', {
    save: 'f5',
    load: 'f9',
    fastForward: 'ctrl+f',
    slotPrev: ''
  });

  // Recarrega do disco para garantir persistência real
  emuHotkeys.init(dir);
  const resolved = homemenu.hotkeysFor('ps2', 'pcsx2-qt.exe');
  assert.equal(resolved.save, 'f5');
  assert.equal(resolved.load, 'f9');
  assert.equal(resolved.fastForward, 'ctrl+f');
  assert.equal(resolved.slotPrev, undefined);

  await emuHotkeys.resetEmulator('pcsx2');
  const afterReset = homemenu.hotkeysFor('ps2', 'pcsx2-qt.exe');
  assert.equal(afterReset.save, 'f1');
  assert.equal(afterReset.fastForward, 'tab');
  assert.equal(afterReset.slotPrev, 'shift+f2');
});
