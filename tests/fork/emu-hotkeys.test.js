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

function isolatedPaths(dir) {
  return {
    retroarch: path.join(dir, 'none', 'retroarch.cfg'),
    pcsx2: path.join(dir, 'none', 'PCSX2.ini'),
    duckstation: path.join(dir, 'none', 'settings.ini'),
    dolphin: path.join(dir, 'none', 'Hotkeys.ini'),
    azahar: path.join(dir, 'none', 'azahar-qt-config.ini'),
    eden: path.join(dir, 'none', 'eden-qt-config.ini')
  };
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
  emuHotkeys.init(dir, null, null, isolatedPaths(dir));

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
  const iso = isolatedPaths(dir);
  emuHotkeys.init(dir, null, null, iso);

  await emuHotkeys.saveEmulator('pcsx2', {
    save: 'f5',
    load: 'f9',
    fastForward: 'ctrl+f',
    slotPrev: ''
  });

  // Recarrega do disco para garantir persistência real
  emuHotkeys.init(dir, null, null, iso);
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

test('sync bidirecional: le e grava retroarch.cfg e PCSX2.ini preservando outras configuracoes e criando backup', async () => {
  const dir = mkTemp();
  const raCfg = path.join(dir, 'retroarch.cfg');
  const pcsx2Ini = path.join(dir, 'PCSX2.ini');

  fs.writeFileSync(raCfg, [
    'video_driver = "vulkan"',
    'input_save_state = "f5"',
    'input_load_state = "f9"',
    'input_toggle_fast_forward = "l"',
    'audio_volume = "0.000000"'
  ].join('\n'), 'utf8');

  fs.writeFileSync(pcsx2Ini, [
    '[EmuCore]',
    'EnableWideScreenPatches = true',
    '',
    '[Hotkeys]',
    'SaveStateToSlot = Keyboard/F5',
    'LoadStateFromSlot = Keyboard/F7',
    'ToggleTurbo = Keyboard/Tab'
  ].join('\n'), 'utf8');

  const paths = Object.assign(isolatedPaths(dir), { retroarch: raCfg, pcsx2: pcsx2Ini });
  emuHotkeys.init(dir, null, null, paths);

  const st0 = emuHotkeys.getState();
  assert.equal(st0.sync.retroarch.found, true);
  assert.equal(st0.sync.retroarch.fileName, 'retroarch.cfg');
  assert.equal(st0.effective.retroarch.save, 'f5', 'deve ler tecla real do retroarch.cfg');
  assert.equal(st0.effective.retroarch.load, 'f9');
  assert.equal(st0.effective.retroarch.fastForward, 'l');

  assert.equal(st0.sync.pcsx2.found, true);
  assert.equal(st0.effective.pcsx2.save, 'f5', 'deve ler tecla real do PCSX2.ini');
  assert.equal(st0.effective.pcsx2.load, 'f7');

  // Altera pelo Orbitals e confere gravação real + backup
  const st1 = await emuHotkeys.saveEmulator('retroarch', { save: 'f3', load: 'f4', fastForward: 'space' });
  assert.equal(st1.lastSync.synced, true);
  assert.ok(fs.existsSync(raCfg + '.orbitals.bak'), 'deve criar backup único na primeira escrita');
  const raAfter = fs.readFileSync(raCfg, 'utf8');
  assert.match(raAfter, /video_driver = "vulkan"/, 'preserva outras linhas do retroarch.cfg');
  assert.match(raAfter, /input_save_state = "f3"/);
  assert.match(raAfter, /input_load_state = "f4"/);
  assert.match(raAfter, /input_toggle_fast_forward = "space"/);

  const st2 = await emuHotkeys.saveEmulator('pcsx2', { save: 'shift+f1', load: 'f8' });
  assert.equal(st2.lastSync.synced, true);
  const pcsx2After = fs.readFileSync(pcsx2Ini, 'utf8');
  assert.match(pcsx2After, /EnableWideScreenPatches = true/, 'preserva outras seções do PCSX2.ini');
  assert.match(pcsx2After, /SaveStateToSlot = Keyboard\/Shift&Keyboard\/F1/);
  assert.match(pcsx2After, /LoadStateFromSlot = Keyboard\/F8/);
});

test('combos de controle sao salvos por perfil, convertem mascara XInput (LT+Y) e serializam para padwatch', async () => {
  const dir = mkTemp();
  const iso = isolatedPaths(dir);
  let activeProf = { id: 'p-maycon', name: 'Maycon' };
  emuHotkeys.init(dir, null, null, iso, () => activeProf);

  assert.equal(emuHotkeys.sanitizePadCombo('y + LT'), 'lt+y');
  assert.equal(emuHotkeys.padComboToMask('lt+y'), 0x10000 | 0x8000);
  assert.equal(emuHotkeys.sanitizePadCombo('lb+rb+view+menu'), '', 'não permite sobrescrever combo de pânico');

  // Perfil Maycon configura LT+X (save) e LT+Y (load) no PCSX2
  await emuHotkeys.saveEmulator('pcsx2', undefined, { save: 'lt+x', load: 'lt+y' });
  const chordsMaycon = emuHotkeys.resolvePadChords('pcsx2');
  assert.equal(chordsMaycon.length, 2);
  assert.deepEqual(
    chordsMaycon.map(c => ({ action: c.action, padCombo: c.padCombo, mask: c.mask, key: c.key })),
    [
      { action: 'save', padCombo: 'lt+x', mask: 0x14000, key: 'f1' },
      { action: 'load', padCombo: 'lt+y', mask: 0x18000, key: 'f3' }
    ]
  );

  // Troca de perfil: outro usuário começa limpo e tem seu próprio mapeamento independente
  activeProf = { id: 'p-convidado', name: 'Convidado' };
  assert.deepEqual(emuHotkeys.resolvePadChords('pcsx2'), []);
  await emuHotkeys.saveEmulator('pcsx2', undefined, { load: 'rt+y' });
  const chordsGuest = emuHotkeys.resolvePadChords('pcsx2');
  assert.equal(chordsGuest.length, 1);
  assert.equal(chordsGuest[0].padCombo, 'rt+y');
  assert.equal(chordsGuest[0].mask, 0x28000);

  // Serialização segura para padwatch.js
  const padwatch = require(path.join(root, 'main', 'padwatch.js'));
  const serialized = padwatch.serializePadChords(chordsMaycon);
  assert.equal(serialized, `${0x14000}:f1:save;${0x18000}:f3:load`);
});
