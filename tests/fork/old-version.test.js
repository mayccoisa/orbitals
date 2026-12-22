'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { retireOldPortable, shortcutPaths, readExeInfo } = require('../../main/fork/old-version');
const { createConsoleBootManager } = require('../../main/fork/console-boot');

const NEW = '1.38.0-nightling.20';

function setup(t, { version = '1.38.0-nightling.16', product = 'Orbitals Game', portable = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-old-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const exe = path.join(root, 'Orbitals Game.exe');
  const old = path.join(root, 'OrbitalsGame.exe');
  fs.writeFileSync(exe, 'novo');
  if (portable) fs.writeFileSync(old, 'velho');
  const links = {};
  const lnk = (name, target) => { const p = path.join(root, name); fs.writeFileSync(p, 'lnk'); links[p] = target; return p; };
  const trashed = [];
  const run = extra => retireOldPortable({
    execPath: exe, currentVersion: NEW, isPackaged: true, platform: 'win32', portableExe: '', isolatedTest: false,
    shortcuts: Object.keys(links),
    readShortcutLink: p => ({ target: links[p] }),
    writeShortcutLink: (p, op, o) => { assert.equal(op, 'update'); links[p] = o.target; return true; },
    trashItem: async p => { trashed.push(p); },
    exeInfo: async () => ({ product, version }),
    ...extra
  });
  return { root, exe, old, links, lnk, trashed, run };
}

test('portátil velho: atalhos passam para o exe atual e só depois ele vai para a Lixeira', async t => {
  const s = setup(t);
  const a = s.lnk('a.lnk', s.old.toUpperCase());
  const outro = s.lnk('b.lnk', 'C:\\Outro\\App.exe');
  const r = await s.run();
  assert.deepEqual(r, { moved: 1, failed: 0, trashed: true });
  assert.equal(s.links[a], s.exe);
  assert.equal(s.links[outro], 'C:\\Outro\\App.exe', 'atalho de outro programa não é tocado');
  assert.deepEqual(s.trashed, [s.old]);
});

test('app aberto por outro nome da mesma pasta (nome curto do Windows): o atalho ainda é reconhecido', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  const apelido = `${s.root}-curto`; // uma junção faz o papel do NOMECO~1: dois caminhos, a mesma pasta
  fs.symlinkSync(s.root, apelido, 'junction');
  t.after(() => fs.rmSync(apelido, { force: true }));
  const a = s.lnk('a.lnk', s.old);
  const pelaCurta = path.join(apelido, path.relative(s.root, s.exe));
  const r = await s.run({ execPath: pelaCurta });
  assert.equal(r.moved, 1);
  assert.equal(s.links[a], pelaCurta);
});

test('portátil mais novo, de outro produto ou de versão ilegível fica, com os atalhos dele', async t => {
  for (const o of [{ version: '1.38.0-nightling.21' }, { version: '1.38.0' }, { version: '' }, { product: 'Outro' }]) {
    const s = setup(t, o);
    const a = s.lnk('a.lnk', s.old);
    assert.equal((await s.run()).skipped, 'not-older', JSON.stringify(o));
    assert.equal(s.links[a], s.old);
    assert.deepEqual(s.trashed, []);
  }
  const s = setup(t);
  assert.equal((await s.run({ exeInfo: async () => { throw new Error('x'); } })).skipped, 'unreadable');
  assert.deepEqual(s.trashed, []);
});

test('atalho que não deu para corrigir segura o portátil', async t => {
  const s = setup(t);
  s.lnk('a.lnk', s.old);
  const r = await s.run({ writeShortcutLink: () => false });
  assert.deepEqual(r, { moved: 0, failed: 1, trashed: false });
  assert.deepEqual(s.trashed, []);
});

test('portátil já apagado: o atalho quebrado é corrigido; atalho apagado não volta', async t => {
  const s = setup(t, { portable: false });
  const a = s.lnk('a.lnk', s.old);
  const gone = s.lnk('b.lnk', s.old);
  fs.rmSync(gone);
  assert.deepEqual(await s.run(), { moved: 1, failed: 0, trashed: false });
  assert.equal(s.links[a], s.exe);
  assert.equal(fs.existsSync(gone), false);
});

test('início com o Windows que chamava o portátil passa para o exe atual', async t => {
  const s = setup(t);
  let login = s.old;
  await s.run({ loginItem: { pointsTo: p => p === login, moveTo: p => { login = p; } } });
  assert.equal(login, s.exe);
});

test('o próprio portátil, o código solto e os dados de teste não mexem em nada', async t => {
  const s = setup(t);
  for (const o of [{ portableExe: s.old }, { isPackaged: false }, { isolatedTest: true }, { platform: 'linux' }]) {
    assert.equal((await s.run(o)).skipped, 'env');
  }
  assert.deepEqual(s.trashed, []);
});

test('shortcutPaths cobre Área de Trabalho, Menu Iniciar e barra de tarefas', () => {
  const l = shortcutPaths({ desktopDir: 'D:\\Desk', env: { APPDATA: 'D:\\Roam' } });
  assert.equal(l.length, 3);
  assert.ok(l.some(p => /TaskBar/.test(p)));
});

test('readExeInfo lê produto e versão de um exe de verdade', { skip: process.platform !== 'win32' }, async () => {
  const r = await readExeInfo(path.join(process.env.WINDIR, 'System32', 'notepad.exe'));
  assert.ok(r.product && /^\d+\.\d+/.test(r.version), JSON.stringify(r));
});

// ---- alvo do boot console
async function bootTarget(t, { recorded, version, sameExe = false, removeRecorded = false }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-boot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const mine = path.join(dir, 'mine.exe');
  const other = sameExe ? mine : path.join(dir, 'other.exe');
  fs.writeFileSync(mine, 'MZ'); fs.writeFileSync(other, 'MZ');
  const json = path.join(dir, 'shell-host-target.json');
  fs.writeFileSync(json, JSON.stringify({ exe: other, args: '', cwd: dir, ...(recorded ? { version: recorded } : {}) }));
  if (removeRecorded) fs.rmSync(other);
  const host = path.join(dir, 'host.exe'); fs.writeFileSync(host, 'MZ');
  const m = createConsoleBootManager({
    dataDir: dir, appRoot: dir, execPath: mine, isPackaged: true, platform: 'win32', argv: [], appVersion: version,
    compilerAdapter: () => host,
    registryAdapter: { getShellValue: () => `"${path.join(dir, 'MeuHubShellHost.exe')}" shell`, setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null },
    explorerAdapter: { isShellRunning: async () => true }
  });
  await m.startup();
  await new Promise(r => setTimeout(r, 60));
  const got = JSON.parse(fs.readFileSync(json, 'utf8'));
  return { mine: got.exe === mine, version: got.version };
}

test('boot console: versão mais velha aberta não toma o lugar da mais nova', async t => {
  assert.deepEqual(await bootTarget(t, { recorded: NEW, version: '1.38.0-nightling.16' }), { mine: false, version: NEW });
});

test('boot console: a versão nova assume, inclusive de um alvo antigo sem versão', async t => {
  assert.deepEqual(await bootTarget(t, { recorded: '1.38.0-nightling.16', version: NEW }), { mine: true, version: NEW });
  assert.deepEqual(await bootTarget(t, { recorded: '', version: NEW }), { mine: true, version: NEW });
});

test('boot console: mesma pasta com versão menor (volta de versão) ou alvo que sumiu: grava o exe atual', async t => {
  const old = '1.38.0-nightling.16';
  assert.deepEqual(await bootTarget(t, { recorded: NEW, version: old, sameExe: true }), { mine: true, version: old });
  assert.deepEqual(await bootTarget(t, { recorded: NEW, version: old, removeRecorded: true }), { mine: true, version: old });
});

test('index.js liga a limpeza só no app em pasta e passa a versão para o alvo do boot', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../main/fork/index.js'), 'utf8');
  const at = src.indexOf("runStage3('old-version'");
  assert.ok(at > 0, 'a limpeza roda na 3ª etapa do boot');
  const guard = src.slice(src.lastIndexOf('\n  if (', at), at);
  assert.match(guard, /isPackaged/);
  assert.match(guard, /!process\.env\.PORTABLE_EXECUTABLE_FILE/);
  assert.match(src.slice(at, src.indexOf('runStage3(', at + 10)), /trashItem: p => deps\.shell\.trashItem\(p\)/, 'vai para a Lixeira, não apaga direto');
  const boot = src.slice(src.indexOf('createConsoleBootManager({'));
  assert.match(boot.slice(0, 2500), /appVersion: .*getVersion\(\)/, 'sem a versão, a trava do boot não vale');
});
