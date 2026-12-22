'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
// no Node do Electron o fs comum trata .asar como pasta; o módulo usa o original-fs pelo mesmo motivo
const fs = process.versions.electron ? require('original-fs') : require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const M = require('../../main/fork/migrar-portatil');
const { createConsoleBootManager } = require('../../main/fork/console-boot');

const V = '1.38.0-nightling.22';
const EXE = 'Orbitals Game.exe';
const write = (f, txt) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); };
const read = f => fs.readFileSync(f, 'utf8');
const json = f => JSON.parse(read(f));

function setup(t, { config = { setupDone: true, ui: { language: 'pt' } } } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-mig-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const src = path.join(root, 'temp', 'app'), pdir = path.join(root, 'Jogos é'), local = path.join(root, 'local');
  write(path.join(src, EXE), 'exe novo');
  write(path.join(src, 'resources', 'app.asar'), 'asar novo');
  write(path.join(pdir, 'OrbitalsGame.exe'), 'portátil');
  if (config) write(path.join(pdir, 'data', 'config.json'), JSON.stringify(config));
  const env = { LOCALAPPDATA: local, PORTABLE_EXECUTABLE_FILE: path.join(pdir, 'OrbitalsGame.exe'), PORTABLE_EXECUTABLE_DIR: pdir };
  const dest = path.join(local, 'Programs', 'Orbitals Game');
  const decide = (o = {}) => M.decide({ platform: 'win32', isPackaged: true, env, argv: [EXE], execPath: path.join(src, EXE), version: V, readVersion: () => '', ...o });
  const putInstalled = () => { write(path.join(dest, EXE), 'exe velho'); write(path.join(dest, 'resources', 'app.asar'), 'asar velho'); };
  return { root, src, pdir, env, dest, decide, putInstalled };
}

test('decide: só o portátil empacotado migra, e as saídas são respeitadas', t => {
  const s = setup(t);
  assert.equal(s.decide().action, 'install');
  assert.equal(s.decide({ platform: 'linux' }).reason, 'platform');
  assert.equal(s.decide({ isPackaged: false }).reason, 'dev');
  assert.equal(s.decide({ env: { LOCALAPPDATA: s.env.LOCALAPPDATA } }).reason, 'not-portable');
  assert.equal(s.decide({ env: { ...s.env, ORBITALS_DATA_DIR: 'x' } }).reason, 'isolated-data');
  assert.equal(s.decide({ argv: [EXE, '--no-migrate'] }).reason, 'opt-out');
  assert.equal(s.decide({ env: { ...s.env, LOCALAPPDATA: '' } }).reason, 'no-localappdata');
});

test('o instalado que herdou as variáveis do portátil nunca abre a si mesmo', t => {
  const s = setup(t);
  s.putInstalled();
  assert.equal(s.decide({ execPath: path.join(s.dest, EXE), readVersion: () => V }).reason, 'inside-dest');
  const calls = [];
  const child = Object.assign(new EventEmitter(), { pid: 7, unref() {} });
  M.launchInstalled(s.decide(), { argv: [EXE, '--windowed'], env: { ...s.env, OUTRA: '1' }, spawn: (exe, args, o) => { calls.push({ exe, args, o }); return child; } });
  assert.deepEqual(calls[0].args, ['--windowed']);
  assert.deepEqual(Object.keys(calls[0].o.env).filter(k => /^PORTABLE_/i.test(k)), []);
  assert.equal(calls[0].o.env.OUTRA, '1');
});

test('instala: copia app, dados e pastas da pessoa; a origem fica intacta', async t => {
  const s = setup(t);
  write(path.join(s.pdir, 'data', 'config.json'), JSON.stringify({ a: '{app}\\PCSX2\\pcsx2.exe', b: path.join(s.pdir, 'data', 'capa.png'), c: path.join(s.pdir, 'data2', 'x') }));
  write(path.join(s.pdir, 'data', 'saves', 'x.sav'), 'save');
  write(path.join(s.pdir, 'data', 'Cache', 'lixo'), 'x');
  write(path.join(s.pdir, 'data', 'shell-host-target.json'), '{}');
  write(path.join(s.pdir, 'data', 'ldb', 'LOCK'), '');
  write(path.join(s.pdir, 'Songs', 'a.mp3'), 'som');
  write(path.join(s.pdir, 'PCSX2', 'pcsx2.exe'), 'emu');
  const before = read(path.join(s.pdir, 'data', 'config.json'));
  const steps = [];
  await M.install(s.decide(), { onProgress: f => steps.push(f) });
  assert.equal(read(path.join(s.dest, EXE)), 'exe novo');
  assert.equal(read(path.join(s.dest, 'data', 'saves', 'x.sav')), 'save');
  assert.equal(read(path.join(s.dest, 'Songs', 'a.mp3')), 'som');
  assert.ok(!fs.existsSync(path.join(s.dest, 'PCSX2')), 'emulador fica onde está');
  for (const f of ['Cache', 'shell-host-target.json', 'ldb']) assert.ok(!fs.existsSync(path.join(s.dest, 'data', f)), f);
  assert.deepEqual(json(path.join(s.dest, 'data', 'config.json')), {
    a: path.join(s.pdir, 'PCSX2', 'pcsx2.exe'), b: path.join(s.dest, 'data', 'capa.png'), c: path.join(s.pdir, 'data2', 'x')
  });
  assert.equal(json(path.join(s.dest, 'data', M.MARKER)).pendente, true);
  assert.equal(read(path.join(s.pdir, 'data', 'config.json')), before);
  assert.equal(steps.at(-1), 1);
  assert.deepEqual(fs.readdirSync(path.dirname(s.dest)), ['Orbitals Game'], 'sem sobra de montagem');
  assert.equal(s.decide({ readVersion: () => V }).action, 'redirect');
  assert.equal(s.decide({ readVersion: () => '1.39.0' }).action, 'redirect', 'instalado mais novo não é rebaixado');
});

test('portátil mais novo atualiza só o app: os dados do instalado não são tocados', async t => {
  const s = setup(t);
  await M.install(s.decide());
  write(path.join(s.dest, 'data', 'config.json'), '{"novo":1}');
  write(path.join(s.src, EXE), 'exe 23');
  const plan = s.decide({ version: '1.38.0-nightling.23', readVersion: () => V });
  assert.deepEqual([plan.action, plan.copyApp, plan.copyData], ['install', true, false]);
  await M.install(plan);
  assert.equal(read(path.join(s.dest, EXE)), 'exe 23');
  assert.equal(read(path.join(s.dest, 'data', 'config.json')), '{"novo":1}');
});

test('instalado com outra biblioteca: o portátil segue no portátil', t => {
  const s = setup(t);
  s.putInstalled();
  write(path.join(s.dest, 'data', 'config.json'), '{}');
  assert.equal(s.decide({ readVersion: () => V }).reason, 'other-setup');
  write(path.join(s.dest, 'data', M.MARKER), JSON.stringify({ portableDir: 'D:\\outro' }));
  assert.equal(s.decide({ readVersion: () => V }).reason, 'other-setup');
  const novo = setup(t, { config: null });
  novo.putInstalled();
  write(path.join(novo.dest, 'data', 'config.json'), '{}');
  assert.equal(novo.decide({ readVersion: () => V }).action, 'redirect', 'portátil sem dados usa o instalado');
});

test('falha na cópia ou na troca devolve tudo como estava', async t => {
  const s = setup(t);
  s.putInstalled();
  const plan = s.decide({ readVersion: () => '1.37.0' });
  const broken = over => ({ ...fs, promises: { ...fs.promises, ...over } });
  await assert.rejects(M.install(plan, { fsx: broken({ copyFile: async (a, b) => fs.promises.writeFile(b, 'x') }) }), /não confere/);
  let n = 0;
  const rename = async (a, b) => { if (++n === 4) throw new Error('em uso'); return fs.promises.rename(a, b); };
  await assert.rejects(M.install(plan, { fsx: broken({ rename }) }), /em uso/);
  assert.equal(read(path.join(s.dest, EXE)), 'exe velho');
  assert.equal(read(path.join(s.dest, 'resources', 'app.asar')), 'asar velho');
  assert.ok(!fs.existsSync(path.join(s.dest, 'data')));
  await assert.rejects(M.install(plan, { fsx: broken({ statfs: async () => ({ bavail: 1, bsize: 1 }) }) }), /espaço insuficiente/);
  await M.install(plan);
  assert.equal(read(path.join(s.dest, EXE)), 'exe novo', 'a tentativa seguinte conclui');
});

test('troca interrompida no meio volta a parte antiga antes de copiar de novo', async t => {
  const s = setup(t);
  write(path.join(s.dest, EXE), 'exe velho');
  write(path.join(s.dest + '.anterior', 'resources', 'app.asar'), 'asar velho');
  await M.install(s.decide());
  assert.equal(read(path.join(s.dest, 'resources', 'app.asar')), 'asar novo');
  assert.ok(!fs.existsSync(s.dest + '.anterior'));
  fs.mkdirSync(s.dest + '.anterior');
  assert.equal(s.decide({ readVersion: () => V }).copyApp, true, 'troca interrompida não redireciona para app misturado');
});

test('dados que já estavam no destino sem config vão para o lado, nunca para o lixo', async t => {
  const s = setup(t);
  s.putInstalled();
  write(path.join(s.dest, 'data', 'history.json'), 'meu histórico');
  await M.install(s.decide({ readVersion: () => V }));
  const kept = fs.readdirSync(path.dirname(s.dest)).find(n => n.includes('data antes da migração'));
  assert.equal(read(path.join(path.dirname(s.dest), kept, 'history.json')), 'meu histórico');
  assert.ok(fs.existsSync(path.join(s.dest, 'data', 'config.json')));
});

test('portátil renomeado depois de migrar ainda é reconhecido', async t => {
  const s = setup(t);
  await M.install(s.decide());
  const novo = s.pdir + ' 2';
  fs.renameSync(s.pdir, novo);
  const env = { ...s.env, PORTABLE_EXECUTABLE_FILE: path.join(novo, 'OrbitalsGame.exe'), PORTABLE_EXECUTABLE_DIR: novo };
  assert.equal(s.decide({ env, readVersion: () => V }).action, 'redirect');
});

test('readInstalledVersion lê o asar sem deixá-lo aberto: a pasta pode ser trocada em seguida', t => {
  const s = setup(t);
  const pkg = Buffer.from(JSON.stringify({ version: '1.2.3' })), hdr = JSON.stringify({ files: { 'package.json': { size: pkg.length, offset: '0' } } });
  const pad = (4 - (hdr.length % 4)) % 4, head = Buffer.alloc(16);
  head.writeUInt32LE(4, 0); head.writeUInt32LE(8 + hdr.length + pad, 4); head.writeUInt32LE(4 + hdr.length + pad, 8); head.writeUInt32LE(hdr.length, 12);
  write(path.join(s.dest, 'resources', 'app.asar'), Buffer.concat([head, Buffer.from(hdr), Buffer.alloc(pad), pkg]));
  assert.equal(M.readInstalledVersion(s.dest), '1.2.3');
  fs.renameSync(path.join(s.dest, 'resources'), path.join(s.dest, 'r2'));
  assert.equal(M.readInstalledVersion(s.dest), '');
});

test('duas falhas na mesma versão param as tentativas; versão nova tenta de novo', t => {
  const s = setup(t);
  write(path.join(s.pdir, 'data', M.FAIL_FILE), JSON.stringify({ version: V, count: 2 }));
  assert.equal(s.decide().reason, 'failed-before');
  assert.equal(s.decide({ version: '1.38.0' }).action, 'install');
  s.putInstalled();
  write(path.join(s.dest, 'data', 'config.json'), '{}');
  write(path.join(s.dest, 'data', M.MARKER), JSON.stringify({ portableDir: s.pdir }));
  assert.equal(s.decide({ readVersion: () => '1.37.0' }).action, 'redirect', 'com o app instalado, abre ele em vez de copiar sempre');
});

const fakeApp = () => { const exits = []; return { exits, isPackaged: true, getVersion: () => V, getLocale: () => 'pt-BR', exit: c => exits.push(c) }; };
class FakeWindow {
  constructor() { this.webContents = { executeJavaScript: async () => {} }; }
  loadURL() { return Promise.resolve(); }
  isDestroyed() { return false; }
  hide() {}
  destroy() {}
}

test('migrateOnReady: instala e abre; unidade removível e app que não abre seguem no portátil', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  const real = process.execPath;
  process.execPath = path.join(s.src, EXE);
  t.after(() => { process.execPath = real; });
  const child = Object.assign(new EventEmitter(), { pid: 9, unref() {} });
  const app = fakeApp();
  const run = o => M.migrateOnReady({ app, BrowserWindow: FakeWindow, env: s.env, argv: [EXE], spawn: () => child, removable: async () => false, waitMs: 20, ...o });
  assert.equal(await run({ removable: async () => true }), false);
  fs.rmSync(path.join(s.pdir, 'data', 'migracao-portatil-unidade.json')); // a resposta fica guardada
  assert.ok(!fs.existsSync(s.dest));
  const mute = Object.assign(new EventEmitter(), { unref() {} });
  assert.equal(await run({ spawn: () => mute }), false);
  assert.deepEqual(app.exits, []);
  fs.rmSync(s.dest, { recursive: true });
  assert.equal(await run(), true);
  assert.deepEqual(app.exits, [0]);
});

test('instalado que fecha com erro ao abrir: o portátil assume', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  const real = process.execPath;
  process.execPath = path.join(s.src, EXE);
  t.after(() => { process.execPath = real; });
  const app = fakeApp();
  const spawn = code => () => { const c = Object.assign(new EventEmitter(), { pid: 9, unref() {} }); setImmediate(() => c.emit('exit', code)); return c; };
  assert.equal(await M.migrateOnReady({ app, BrowserWindow: FakeWindow, env: s.env, argv: [EXE], spawn: spawn(1), removable: async () => false }), false);
  assert.deepEqual(app.exits, []);
});

test('boot console: o portátil só sai quando o instalado fechar', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  const real = process.execPath;
  process.execPath = path.join(s.src, EXE);
  t.after(() => { process.execPath = real; });
  const child = Object.assign(new EventEmitter(), { pid: 9, unref() {} });
  const app = fakeApp();
  assert.equal(await M.migrateOnReady({ app, BrowserWindow: FakeWindow, env: s.env, argv: [EXE, '--console-shell-boot'], spawn: () => child, removable: async () => false, waitMs: 20 }), true);
  assert.deepEqual(app.exits, []);
  child.emit('exit', 0);
  assert.deepEqual(app.exits, [0]);
});

test('finishMigration: passa atalhos uma vez, tenta de novo o que falhou e respeita atalho apagado', async t => {
  const s = setup(t);
  await M.install(s.decide());
  const dataDir = path.join(s.dest, 'data');
  const calls = [];
  const run = o => M.finishMigration({ dataDir, execPath: 'novo.exe', moveRefs: async (a, b) => { calls.push([a, b]); return { moved: 0, failed: 0 }; }, createShortcuts: async () => { calls.push('cria'); return { ok: true }; }, rebindBoot: async () => {}, ...o });
  assert.equal((await run({ rebindBoot: async () => { throw new Error('registro'); } })).failed, 1);
  assert.equal(json(path.join(dataDir, M.MARKER)).pendente, true);
  await run();
  assert.deepEqual(calls, [[s.env.PORTABLE_EXECUTABLE_FILE, 'novo.exe'], 'cria', [s.env.PORTABLE_EXECUTABLE_FILE, 'novo.exe']]);
  assert.equal((await run()).skipped, true);
  const s2 = setup(t);
  write(path.join(s2.pdir, 'data', 'desktop-shortcut.json'), '{"done":true}');
  await M.install(s2.decide());
  await run({ dataDir: path.join(s2.dest, 'data') });
  assert.equal(calls.filter(c => c === 'cria').length, 1);
});

test('adoptShellBoot: troca o guardião do portátil pelo do instalado e não liga o que estava desligado', async t => {
  const s = setup(t);
  let shell = `"${path.join(s.pdir, 'data', 'bin', 'MeuHubShellHost.exe')}" shell`;
  const host = path.join(s.dest, 'data', 'bin', 'MeuHubShellHost.exe');
  write(host, 'host');
  const make = () => createConsoleBootManager({
    dataDir: path.join(s.dest, 'data'), execPath: path.join(s.dest, EXE), isPackaged: true, platform: 'win32', appVersion: V, argv: [],
    compilerAdapter: () => host, registryAdapter: { getShellValue: () => shell, setShellValue: v => { shell = v; }, clearShellValue: () => { shell = ''; } }
  });
  assert.equal(await make().adoptShellBoot(), true);
  assert.equal(shell, `"${host}" shell`);
  assert.equal(json(path.join(s.dest, 'data', 'shell-host-target.json')).exe, path.join(s.dest, EXE));
  assert.equal(await make().adoptShellBoot(), false);
  shell = 'explorer.exe';
  assert.equal(await make().adoptShellBoot(), false);
  assert.equal(shell, 'explorer.exe');
});

// Portátil já migrado, com um "instalado" que se comporta como o teste mandar
async function migrado(t) {
  const s = setup(t);
  await M.install(s.decide());
  const real = process.execPath;
  process.execPath = path.join(s.src, EXE);
  t.after(() => { process.execPath = real; });
  // o asar de mentira não tem versão: grava um de verdade com a versão do portátil
  const pkg = Buffer.from(JSON.stringify({ version: V })), hdr = JSON.stringify({ files: { 'package.json': { size: pkg.length, offset: '0' } } });
  const pad = (4 - (hdr.length % 4)) % 4, head = Buffer.alloc(16);
  head.writeUInt32LE(4, 0); head.writeUInt32LE(8 + hdr.length + pad, 4); head.writeUInt32LE(4 + hdr.length + pad, 8); head.writeUInt32LE(hdr.length, 12);
  const asar = Buffer.concat([head, Buffer.from(hdr), Buffer.alloc(pad), pkg]);
  for (const d of [s.src, s.dest]) write(path.join(d, 'resources', 'app.asar'), asar);
  const avisos = [], abertos = [];
  const abrir = (code, o = {}) => M.migrateOnReady({ app: fakeApp(), BrowserWindow: FakeWindow, dialog: { showMessageBox: async x => { avisos.push(x); } }, env: s.env, argv: [EXE], removable: async () => false, waitMs: 20,
    spawn: exe => { abertos.push(exe); const c = Object.assign(new EventEmitter(), { pid: 9, exitCode: null, unref() {} }); if (code !== null) setImmediate(() => { c.exitCode = code; c.emit('exit', code); }); return c; }, ...o });
  return { ...s, abrir, avisos, abertos, dataDir: path.join(s.dest, 'data') };
}

test('cópia nova que não abre não fica valendo: a próxima abertura leva os dados de hoje', { skip: process.platform !== 'win32' }, async t => {
  const s = await migrado(t);
  fs.rmSync(s.dest, { recursive: true });
  assert.equal(await s.abrir(1), false);
  assert.ok(!fs.existsSync(path.join(s.dataDir, 'config.json')));
  write(path.join(s.pdir, 'data', 'config.json'), '{"v":2}');
  assert.equal(await s.abrir(null), true);
  assert.deepEqual(json(path.join(s.dataDir, 'config.json')), { v: 2 });
});

test('instalado que abre sem janela: refaz a cópia do app uma vez e depois fica no portátil, com aviso', { skip: process.platform !== 'win32' }, async t => {
  const s = await migrado(t);
  M.confirmOpen(s.dataDir); // já abriu um dia
  write(path.join(s.dataDir, 'config.json'), '{"novo":1}');
  assert.equal(await s.abrir(null), true);
  assert.equal(await s.abrir(0), true, 'saiu com 0 porque o travado segura a trava: continua contando');
  write(path.join(s.dest, EXE), 'exe estragado');
  assert.equal(await s.abrir(null), true);
  assert.equal(read(path.join(s.dest, EXE)), 'exe novo', 'app refeito');
  assert.equal(await s.abrir(null), false);
  assert.equal(s.avisos.length, 1);
  assert.equal(s.abertos.length, 3);
  assert.equal(read(path.join(s.dataDir, 'config.json')), '{"novo":1}');
  // a janela apareceu numa abertura direta: volta a valer o instalado
  M.confirmOpen(s.dataDir);
  assert.equal(await s.abrir(null), true);
});

test('instalado em uso ou que mostra a janela nunca conta como falha', { skip: process.platform !== 'win32' }, async t => {
  const s = await migrado(t);
  for (let i = 0; i < 4; i++) { assert.equal(await s.abrir(0), true); M.confirmOpen(s.dataDir); }
  assert.ok(!fs.existsSync(path.join(s.dataDir, M.OPEN_FILE)));
  assert.equal(await s.abrir(1), false, 'fechou com erro: portátil assume');
  assert.equal(s.avisos.length, 1, 'e avisa onde estão os dados do dia a dia');
});

test('junção dentro do data: o conteúdo vai junto e o laço não trava; alvo sumido aborta', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  write(path.join(s.root, 'outro disco', 'jogo.sav'), 'save');
  fs.symlinkSync(path.join(s.root, 'outro disco'), path.join(s.pdir, 'data', 'saves'), 'junction');
  fs.symlinkSync(path.join(s.pdir, 'data'), path.join(s.pdir, 'data', 'volta'), 'junction');
  await M.install(s.decide());
  assert.equal(read(path.join(s.dest, 'data', 'saves', 'jogo.sav')), 'save');
  const s2 = setup(t);
  fs.symlinkSync(path.join(s2.root, 'sumiu'), path.join(s2.pdir, 'data', 'saves'), 'junction');
  await assert.rejects(M.install(s2.decide()));
  assert.ok(!fs.existsSync(s2.dest));
});

test('disco cheio ao anotar a falha não muda o caminho; pen drive só é perguntado uma vez', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  const real = process.execPath;
  process.execPath = path.join(s.src, EXE);
  t.after(() => { process.execPath = real; });
  let n = 0;
  const run = o => M.migrateOnReady({ app: fakeApp(), BrowserWindow: FakeWindow, env: s.env, argv: [EXE], removable: async () => { n++; return true; }, ...o });
  assert.equal(await run(), false);
  assert.equal(await run(), false);
  assert.equal(n, 1);
  fs.rmSync(path.join(s.pdir, 'data', 'migracao-portatil-unidade.json'));
  const cheio = { ...fs, writeFileSync: () => { throw new Error('ENOSPC'); }, promises: { ...fs.promises, copyFile: async () => { throw new Error('ENOSPC'); } } };
  assert.equal(await run({ fsx: cheio, removable: async () => false }), false);
});

test('instalado que nunca mostrou a janela não volta a valer com dados velhos na versão seguinte', { skip: process.platform !== 'win32' }, async t => {
  const s = await migrado(t);
  for (let i = 0; i < 3; i++) assert.equal(await s.abrir(null), true);
  assert.equal(await s.abrir(null), false);
  assert.equal(s.avisos.length, 0, 'nada ficou lá: sem aviso');
  assert.ok(!fs.existsSync(path.join(s.dataDir, 'config.json')));
  write(path.join(s.pdir, 'data', 'config.json'), '{"v":2}');
  assert.equal(await s.abrir(null), false, 'mesma versão: não fica tentando');
  assert.equal(s.abertos.length, 3);
  assert.equal(await s.abrir(null, { app: { ...fakeApp(), isPackaged: true, getVersion: () => '9.0.0' } }), true);
  assert.deepEqual(json(path.join(s.dataDir, 'config.json')), { v: 2 });
});

test('instalado por fora da migração: quedas nunca tiram nem apagam a biblioteca dele', { skip: process.platform !== 'win32' }, async t => {
  const s = await migrado(t);
  fs.rmSync(s.dataDir, { recursive: true });
  fs.rmSync(path.join(s.pdir, 'data'), { recursive: true });
  write(path.join(s.dataDir, 'config.json'), '{"meses":1}');
  for (const code of [1, 1, null, null, null, null, 1]) await s.abrir(code);
  write(path.join(s.pdir, 'data', 'config.json'), '{"portatil":1}');
  await s.abrir(1);
  // portátil mais novo atualiza o app dele e a primeira abertura cai
  fs.rmSync(path.join(s.pdir, 'data'), { recursive: true });
  await s.abrir(1, { app: { ...fakeApp(), getVersion: () => '9.0.0' } });
  assert.equal(read(path.join(s.dataDir, 'config.json')), '{"meses":1}');
  assert.ok(s.avisos.length >= 3);
  assert.ok(!fs.readdirSync(path.dirname(s.dest)).some(n => n.includes('tentativa')));
});

// (22/12/2026, ensaio com o app empacotado) o data\ copiado é o do próprio portátil aberto: arquivos mudam no meio da cópia
test('arquivo que cresce, some ou fica preso durante a cópia não cancela a migração', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  const d = path.join(s.pdir, 'data');
  for (const f of ['Network/Trust Tokens', 'Network/Cookies', 'logs/eventos.jsonl', 'temp.tmp', 'achievements.json']) write(path.join(d, f), '');
  let tokens = 0;
  const copyFile = async (a, b) => {
    const n = path.basename(a);
    if (n === 'Cookies') throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
    if (n === 'temp.tmp') fs.rmSync(a);
    if (n === 'eventos.jsonl') fs.appendFileSync(a, 'linha\n'); // nunca fica quieto
    if (n === 'Trust Tokens' && tokens++ < 2) fs.appendFileSync(a, 'x'.repeat(4096));
    return fs.promises.copyFile(a, b);
  };
  const logs = [];
  await M.install(s.decide(), { fsx: { ...fs, promises: { ...fs.promises, copyFile } }, log: (...x) => logs.push(x.join(' ')) });
  const out = path.join(s.dest, 'data');
  assert.equal(fs.statSync(path.join(out, 'Network', 'Trust Tokens')).size, 8192);
  assert.ok(fs.existsSync(path.join(out, 'logs', 'eventos.jsonl')));
  assert.ok(!fs.existsSync(path.join(out, 'temp.tmp')) && !fs.existsSync(path.join(out, 'Network', 'Cookies')));
  assert.ok(logs.some(l => l.includes('Cookies')));
});

test('dado da pessoa preso ou que sai com tamanho errado continua cancelando a migração', { skip: process.platform !== 'win32' }, async t => {
  for (const falha of [async () => { throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); }, async (a, b) => fs.promises.writeFile(b, 'curto')]) {
    const s = setup(t);
    write(path.join(s.pdir, 'data', 'save-vault', 'x.zip'), 'conteudo inteiro');
    const copyFile = (a, b) => (a.endsWith('x.zip') ? falha(a, b) : fs.promises.copyFile(a, b));
    await assert.rejects(M.install(s.decide(), { fsx: { ...fs, promises: { ...fs.promises, copyFile } } }), /x\.zip/);
    assert.ok(!fs.existsSync(s.dest));
  }
});

test('arquivo do app que some no meio da cópia cancela: nunca instala um programa pela metade', { skip: process.platform !== 'win32' }, async t => {
  const s = setup(t);
  write(path.join(s.src, 'icudtl.dat'), 'dados');
  const copyFile = (a, b) => { if (a.endsWith('icudtl.dat')) fs.rmSync(a, { force: true }); return fs.promises.copyFile(a, b); };
  await assert.rejects(M.install(s.decide(), { fsx: { ...fs, promises: { ...fs.promises, copyFile } } }), /ENOENT/);
  assert.ok(!fs.existsSync(s.dest));
});
