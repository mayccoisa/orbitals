'use strict';
// [FORK] Instalação do app em pasta (docs/APP-INSTALADO-PLAN.md, fatia 3): copia app e dados, confere, nunca
// mexe na origem e nunca sobrescreve dados que já existem no destino.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = process.versions.electron ? require('original-fs') : require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { install, parseArgs } = require('../../scripts/instalar-pasta');

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-inst-'));
  const app = path.join(root, 'win-unpacked');
  const dados = path.join(root, 'projeto-data');
  const destino = path.join(root, 'Programs', 'Orbitals Game');
  const w = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
  w(path.join(app, 'Orbitals Game.exe'), 'exe');
  w(path.join(app, 'resources', 'app.asar'), 'asar-bytes');
  w(path.join(app, 'locales', 'pt-BR.pak'), 'pak');
  w(path.join(dados, 'config.json'), '{"ui":{}}');
  w(path.join(dados, 'boxart-cache', 'launchbox-GBA.json'), '{}');
  w(path.join(dados, 'Cache', 'data_0'), 'x'.repeat(50));
  w(path.join(dados, 'lockfile'), '');
  const quiet = { log: () => {}, running: () => [] };
  return { root, app, dados, destino, quiet, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('instalar: copia app e dados, pula caches e travas, e deixa a origem intacta', () => {
  const s = sandbox();
  try {
    const before = fs.readFileSync(path.join(s.dados, 'config.json'), 'utf8');
    const r = install({ app: s.app, dados: s.dados, destino: s.destino }, s.quiet);
    assert.equal(r.ok, true);
    assert.equal(fs.readFileSync(path.join(s.destino, 'Orbitals Game.exe'), 'utf8'), 'exe');
    assert.equal(fs.readFileSync(path.join(s.destino, 'resources', 'app.asar'), 'utf8'), 'asar-bytes');
    assert.equal(fs.readFileSync(path.join(s.destino, 'data', 'config.json'), 'utf8'), before);
    assert.ok(fs.existsSync(path.join(s.destino, 'data', 'boxart-cache', 'launchbox-GBA.json')));
    assert.ok(!fs.existsSync(path.join(s.destino, 'data', 'Cache')), 'cache do Chromium fica de fora');
    assert.ok(!fs.existsSync(path.join(s.destino, 'data', 'lockfile')), 'trava de sessão fica de fora');
    assert.ok(!fs.existsSync(path.join(s.destino, 'data.copiando')));
    assert.equal(fs.readFileSync(path.join(s.dados, 'config.json'), 'utf8'), before, 'origem intacta');
    assert.ok(fs.existsSync(path.join(s.dados, 'Cache', 'data_0')), 'origem intacta');
  } finally { s.done(); }
});

test('instalar: dados que já existem no destino não são sobrescritos; --sem-dados só atualiza o app', () => {
  const s = sandbox();
  try {
    install({ app: s.app, dados: s.dados, destino: s.destino }, s.quiet);
    fs.writeFileSync(path.join(s.destino, 'data', 'config.json'), '{"usado":true}');
    fs.writeFileSync(path.join(s.app, 'Orbitals Game.exe'), 'exe-novo');
    assert.throws(() => install({ app: s.app, dados: s.dados, destino: s.destino }, s.quiet), /Já existem dados/);
    assert.equal(fs.readFileSync(path.join(s.destino, 'Orbitals Game.exe'), 'utf8'), 'exe', 'nada foi copiado ao recusar');
    install({ app: s.app, dados: s.dados, destino: s.destino, semDados: true }, s.quiet);
    assert.equal(fs.readFileSync(path.join(s.destino, 'Orbitals Game.exe'), 'utf8'), 'exe-novo');
    assert.equal(fs.readFileSync(path.join(s.destino, 'data', 'config.json'), 'utf8'), '{"usado":true}');
  } finally { s.done(); }
});

test('instalar: recusa com o Orbitals aberto, sem build, ou destino dentro do build', () => {
  const s = sandbox();
  try {
    assert.throws(() => install({ app: s.app, dados: s.dados, destino: s.destino }, { log: () => {}, running: () => ['electron.exe'] }), /Feche o Orbitals/);
    assert.throws(() => install({ app: path.join(s.root, 'nada'), dados: s.dados, destino: s.destino }, s.quiet), /build-exe/);
    assert.throws(() => install({ app: s.app, dados: s.dados, destino: path.join(s.app, 'x') }, s.quiet), /dentro da pasta do build/);
    assert.ok(!fs.existsSync(s.destino), 'nada foi criado');
  } finally { s.done(); }
});

test('instalar: ensaio só conta e não copia nada', () => {
  const s = sandbox();
  try {
    const r = install({ app: s.app, dados: s.dados, destino: s.destino, ensaio: true }, s.quiet);
    assert.equal(r.ensaio, true);
    assert.equal(r.appFiles, 3);
    assert.equal(r.dataFiles, 2);
    assert.ok(!fs.existsSync(s.destino));
  } finally { s.done(); }
});

test('instalar: opções da linha de comando', () => {
  assert.deepEqual(parseArgs(['--sem-dados', '--ensaio']), { semDados: true, ensaio: true });
  assert.equal(parseArgs(['--destino', 'C:\\X']).destino, path.resolve('C:\\X'));
  assert.throws(() => parseArgs(['--apagar']), /desconhecida/);
});

test('instalar: o próprio script (electron.exe do projeto) não conta como Orbitals aberto', () => {
  const { tasklistPids } = require('../../scripts/instalar-pasta');
  const csv = '"electron.exe","1234","Console","1","50.000 K"\r\n"electron.exe","99","Console","1","10.000 K"\r\n';
  assert.deepEqual(tasklistPids(csv, 'electron.exe'), [1234, 99]);
  assert.deepEqual(tasklistPids('INFO: Nenhuma tarefa em execução corresponde aos critérios especificados.', 'electron.exe'), []);
  assert.ok(!tasklistPids('"electron.exe","1234","Console","1","1 K"', 'electron.exe').some(p => p !== 1234), 'só o próprio pid: nada aberto');
});
