'use strict';
// Vários emuladores por plataforma (docs/VARIOS-EMULADORES-PLAN.md): lista, padrão, escolha ao jogar e conferência no main.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const E = require('../../renderer/fork/util/emuladores.js');
const EDEN = 'G:\\Emus\\Eden\\eden.exe', RYU = 'G:\\Emus\\ryujinx-1.3.3-win_x64\\publish\\Ryujinx.exe', VELHO = 'G:\\Emus\\Eden (Antigo)\\eden.exe';

test('a lista começa pelo padrão, tira repetido e ignora lixo do arquivo', () => {
  assert.deepEqual(E.lista({ emulator: EDEN, emulators: [RYU, EDEN.toUpperCase(), '', null, 7] }), [{ exe: EDEN, nome: 'Eden', padrao: true }, { exe: RYU, nome: 'Ryujinx', padrao: false }]);
  assert.deepEqual(E.lista({ emulator: '', emulators: 'x' }), []);
  assert.deepEqual(E.lista(null), []);
});

test('nome na estante: só o de programa conhecido, senão fica o que já aparecia', () => {
  assert.equal(E.conhecido(RYU), 'Ryujinx');
  assert.equal(E.conhecido('C:\\x\\snes9x-x64.exe'), '');
  assert.equal(E.nome('C:\\x\\snes9x-x64.exe'), 'snes9x-x64');
});

test('dois programas iguais mostram a pasta, sem o "publish" no meio', () => {
  assert.deepEqual(E.lista({ emulator: EDEN, emulators: [VELHO, RYU, RYU.replace('1.3.3', '1.4.0')] }).map(x => x.nome),
    ['Eden · Eden', 'Eden · Eden (Antigo)', 'Ryujinx · ryujinx-1.3.3-win_x64', 'Ryujinx · ryujinx-1.4.0-win_x64']);
});

test('adicionar, trocar o padrão e tirar nunca perdem um emulador nem deixam a plataforma vazia', () => {
  const sc = { emulator: '', emulators: [] };
  assert.equal(E.adicionar(sc, EDEN), true);
  assert.equal(sc.emulator, EDEN); // o primeiro vira o padrão
  assert.equal(E.adicionar(sc, RYU), true);
  assert.equal(E.adicionar(sc, RYU.toLowerCase()), false);
  assert.equal(E.tornarPadrao(sc, RYU), true);
  assert.deepEqual(sc, { emulator: RYU, emulators: [EDEN] });
  assert.equal(E.tornarPadrao(sc, VELHO), false);
  assert.equal(E.tirar(sc, RYU), true);
  assert.deepEqual(sc, { emulator: EDEN, emulators: [] });
  assert.equal(E.tirar(sc, EDEN), false);
});

test('a setinha só aparece com dois ou mais, em jogo de console instalado, e não no Switch 2', () => {
  const cfg = { systems: { sw: { emulator: EDEN, emulators: [RYU] }, sw2: { emulator: EDEN, emulators: [RYU] }, ps2: { emulator: 'pcsx2-qt.exe', emulators: [] } } };
  const n = (g, id) => E.escolhas(cfg, g, { id }).length;
  assert.equal(n({ kind: 'rom' }, 'sw'), 2);
  assert.equal(n({ kind: 'rom' }, 'ps2'), 0);
  assert.equal(n({ kind: 'rom' }, 'sw2'), 0);
  assert.equal(n({ kind: 'steam' }, 'sw'), 0);
  assert.equal(n({ kind: 'rom', installed: false }, 'sw'), 0);
  assert.equal(E.escolhas(null, { kind: 'rom' }, { id: 'sw' }).length, 0);
});

test('ao jogar, o main só aceita emulador da lista e usa a linha de comando certa', () => {
  const { playWith } = require('../../main/fork/index.js');
  const def = { gameArgs: '-f -g "{rom}"' }, sc = { emulator: EDEN, emulators: [RYU, VELHO], gameArgs: '-f -g "{rom}" -extra' };
  assert.throws(() => playWith(sc, 'C:\\Windows\\System32\\cmd.exe', x => x, def), /lista/);
  assert.throws(() => playWith(sc, { toString: () => RYU }, x => x, def), /lista/);
  const r = playWith(sc, RYU, x => x, def);
  assert.equal(r.emulator, RYU);
  assert.equal(r.gameArgs, def.gameArgs); // a linha editada era do Eden; o Ryujinx recebe a dele a partir da padrão
  assert.equal(playWith(sc, VELHO, x => x, def).gameArgs, sc.gameArgs);
  assert.equal(sc.emulator, EDEN); // a configuração não muda: vale só para esta partida
});

test('Ryujinx: teclas próprias no Guia e sem o Atualizar do Eden', () => {
  const home = require('../../main/homemenu.js'), sync = require('../../main/fork/emu-hotkeys-sync.js');
  assert.equal(home.emulatorKind('sw', RYU), 'ryujinx');
  assert.equal(home.emulatorKind('sw', EDEN), 'eden');
  assert.equal(home.hotkeysFor('sw', RYU).pause, 'f5');
  assert.equal(home.hotkeysFor('sw', EDEN).pause, 'f4');
  const v = sync.validateSystems({ systems: { sw: { emulator: RYU } } }, [{ id: 'sw', exeNames: ['eden.exe', 'Ryujinx.exe'], emulatorName: 'Eden' }]);
  assert.equal(v.sw.canAutoUpdate, false);
});

test('Memory Card: com Eden e Ryujinx no PC, os dois saves entram; só com o Ryujinx, uma entrada', async t => {
  const fs = require('node:fs'), os = require('node:os'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-emus-')), antes = process.env.APPDATA;
  t.after(() => { process.env.APPDATA = antes; fs.rmSync(base, { recursive: true, force: true }); });
  process.env.APPDATA = base;
  const sv = require('../../main/fork/savevault.js'), ryu = path.join(base, 'Ryujinx', 'bis', 'user', 'save'), eden = path.join(base, 'eden', 'nand', 'user', 'save');
  const ids = async () => (await sv.detectEmulatorSaveRoots({ systems: {} })).filter(x => x.systemId === 'sw').map(x => [x.id, x.savePath]);
  fs.mkdirSync(ryu, { recursive: true });
  assert.deepEqual(await ids(), [['emu:eden', ryu]]);
  fs.mkdirSync(eden, { recursive: true });
  assert.deepEqual(await ids(), [['emu:eden', eden], ['emu:ryujinx', ryu]]);
});

test('Memory Card: com o Ryujinx como padrão, os saves do Eden portátil continuam sendo os do Eden', async t => {
  const fs = require('node:fs'), os = require('node:os'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'emus-'));
  const antes = process.env.APPDATA; process.env.APPDATA = path.join(base, 'appdata');
  t.after(() => { process.env.APPDATA = antes; fs.rmSync(base, { recursive: true, force: true }); });
  const sv = require('../../main/fork/savevault.js'), ryu = path.join(base, 'appdata', 'Ryujinx', 'bis', 'user', 'save'), eden = path.join(base, 'Eden', 'user', 'nand', 'user', 'save');
  const cfg = { systems: { sw: { emulator: path.join(base, 'ryujinx', 'Ryujinx.exe'), emulators: [path.join(base, 'Eden', 'eden.exe')] } } };
  const ids = async () => (await sv.detectEmulatorSaveRoots(cfg)).filter(x => x.systemId === 'sw').map(x => [x.id, x.savePath]);
  fs.mkdirSync(ryu, { recursive: true });
  assert.deepEqual(await ids(), [['emu:ryujinx', ryu]]); // o Eden ainda sem saves não toma os do Ryujinx
  fs.mkdirSync(eden, { recursive: true });
  assert.deepEqual(await ids(), [['emu:eden', eden], ['emu:ryujinx', ryu]]);
});

test('Memory Card: ao fechar um jogo, o save do segundo emulador do console também é copiado', async t => {
  const fs = require('node:fs'), os = require('node:os'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'emus-pos-'));
  const antes = process.env.APPDATA; process.env.APPDATA = path.join(base, 'appdata');
  t.after(() => { process.env.APPDATA = antes; fs.rmSync(base, { recursive: true, force: true }); });
  const sv = require('../../main/fork/savevault.js'), dados = path.join(base, 'dados');
  const ryu = path.join(base, 'appdata', 'Ryujinx', 'bis', 'user', 'save'), eden = path.join(base, 'appdata', 'eden', 'nand', 'user', 'save');
  for (const d of [dados, ryu, eden]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(ryu, 'a.sav'), 'ryujinx'); fs.writeFileSync(path.join(eden, 'a.sav'), 'eden');
  sv.init({ userDataDir: dados, ludusaviDir: '', ludusaviManifest: '' });
  const copias = () => fs.readdirSync(path.join(dados, 'save-vault'), { recursive: true }).map(String).filter(f => /\.zip$/.test(f)).map(f => path.dirname(f)).sort();
  await sv.maybeAutoBackupGame('sw:jogo', 'sw', { systems: {} });
  assert.deepEqual(copias(), [], 'sem cópia automática ligada no console, nada é copiado');
  await sv.registerEntry({ id: 'emu:eden', systemId: 'sw', title: 'Eden / Switch · Saves', savePath: eden, autoBackup: true });
  await sv.maybeAutoBackupGame('sw:jogo', 'sw', { systems: {} });
  assert.deepEqual(copias(), ['sw-eden-switch-saves', 'sw-ryujinx-switch-saves']);
  await sv.toggleAutoBackup('emu:ryujinx', false);
  await sv.maybeAutoBackupGame('sw:jogo', 'sw', { systems: {} });
  assert.equal(copias().filter(c => /ryujinx/.test(c)).length, 1, 'desligada pela pessoa, continua desligada');
});

test('a lista vinda do arquivo tem limite', () => {
  assert.equal(E.lista({ emulator: EDEN, emulators: Array.from({ length: 500 }, (_, i) => `C:\\e\\${i}.exe`) }).length, 12);
});

test('trocar o padrão não entrega a linha de comando do Eden ao Ryujinx, e ela volta junto com o Eden', () => {
  const { playWith } = require('../../main/fork/index.js'), def = { gameArgs: '-f -g "{rom}"' };
  const sc = { emulator: EDEN, emulators: [RYU], gameArgs: '-f -g "{rom}" -x' };
  E.tornarPadrao(sc, RYU);
  assert.equal('gameArgs' in sc, false); // o main completa com a normal do console ao salvar
  sc.gameArgs = def.gameArgs;
  assert.equal(playWith(sc, EDEN, x => x, def).gameArgs, '-f -g "{rom}" -x');
  E.tornarPadrao(sc, EDEN);
  assert.equal(sc.gameArgs, '-f -g "{rom}" -x');
  E.trocar(sc, EDEN, VELHO); // outra versão do mesmo programa: a linha fica
  assert.equal(sc.gameArgs, '-f -g "{rom}" -x');
  const n = require('../../main/config.js').normalize({ systems: { sw: { emulator: RYU, emulators: [EDEN], emuArgs: { Eden: 'x' } } }, ui: {} }).systems.sw;
  assert.equal(n.gameArgs, require('../../main/systems').CONSOLES.find(c => c.id === 'sw').gameArgs);
  assert.deepEqual(n.emuArgs, { Eden: 'x' });
});
