'use strict';
// [FORK] Barra de volume sem o Explorer: o vigia das teclas conta o nível, o Orbitals desenha (volume-osd.js).
// Nada aqui aperta tecla nem muda o volume do PC. As teclas em si: ally-botoes-contrato.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { createConsoleBootManager, SHELL_HOST_CS } = require('../../main/fork/console-boot');
const { testarNivelVolume } = require('../../scripts/regressao/teclas-volume.cjs');

async function vigia(t, onVolume, falhas = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-barra-')), bin = path.join(dir, 'bin'), filhos = [], logs = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  fs.mkdirSync(bin);
  const exe = path.join(bin, 'MeuHubShellHost.exe');
  fs.writeFileSync(exe, 'x');
  fs.writeFileSync(path.join(bin, 'MeuHubShellHost.cs'), '\ufeff' + SHELL_HOST_CS);
  const m = createConsoleBootManager({
    dataDir: dir, platform: 'win32', argv: ['Orbitals.exe', '--console-shell-boot'], startupAppsDelayMs: 3600000, onVolume,
    log: (...a) => logs.push(a.join(' ')), keeperTimer: fn => { setImmediate(fn); return { unref() {} }; }, compilerAdapter: () => exe,
    registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => true },
    explorerAdapter: { isShellRunning: async () => false },
    spawnFn: (_f, args, opts) => { if (falhas-- > 0) throw Object.assign(new Error('spawn EBUSY'), { code: 'EBUSY' }); const c = new EventEmitter(); c.unref = () => {}; c.stdout = new EventEmitter(); c.stdout.setEncoding = () => {}; c.args = args; c.opts = opts; filhos.push(c); return c; }
  });
  await m.startup();
  for (let i = 0; i < 200 && !filhos.length; i++) await new Promise(r => setTimeout(r, 10));
  assert.ok(filhos.length, 'o vigia do volume não subiu');
  return { c: filhos[0], logs };
}

test('barra: cada mudança chega ao Orbitals; linha estranha ou partida ao meio não vira nível', async t => {
  const vistos = [], { c } = await vigia(t, v => vistos.push(v));
  assert.deepEqual(c.opts.stdio, ['ignore', 'pipe', 'ignore']);
  c.stdout.emit('data', 'volume 34 0\r\nvolume 3');
  c.stdout.emit('data', '6 1\r\nlixo\r\nvolume 999 0\r\n');
  assert.deepEqual(vistos, [{ level: 34, muted: false }, { level: 36, muted: true }, { level: 100, muted: false }]);
});

test('barra: o vigia que o antivírus não deixa abrir tenta de novo sozinho', async t => {
  const vistos = [], { c, logs } = await vigia(t, v => vistos.push(v), 2);
  c.stdout.emit('data', 'volume 50 0\n');
  assert.deepEqual(vistos, [{ level: 50, muted: false }]);
  assert.equal(logs.filter(l => /did not start.*EBUSY/.test(l)).length, 2);
});

test('barra: erro ao desenhar fica no log e não sobe para o processo principal', async t => {
  const { c, logs } = await vigia(t, () => { throw new Error('janela sumiu'); });
  c.stdout.emit('data', 'volume 34 0\r\n');
  assert.ok(logs.some(l => /volume bar failed.*janela sumiu/.test(l)));
});

test('barra: o vigia de verdade avisa uma vez por mudança, avisa no limite, sobrevive a uma falha e cala com o Explorer', { skip: process.platform !== 'win32' }, () => {
  const r = testarNivelVolume(SHELL_HOST_CS);
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.linhas, ['volume 22 0', 'volume 22 1', 'volume 22 1', 'volume 30 0']);
  assert.match(r.real, /^real( \d{1,3} [01])?/, 'a leitura do Windows não pode estourar');
});

test('barra: o vigia conta o nível numa linha à parte das teclas, e só sem o Explorer', () => {
  assert.match(SHELL_HOST_CS, /ReportVolume\(delegate\(\) \{ return !explorerUp\(\); \}\); \}\);\s+report\.IsBackground = true;\s+report\.Start\(\);\s+VolumeKeysLoop\(/);
});

test('barra: o app liga o nível ao desenho e o Guia, que tem a própria barra, cala esta', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../main/fork/index.js'), 'utf8');
  assert.match(src, /onVolume: v => \{ volumeOsd\.show\(v\)/);
  assert.match(src, /'guide:setVolume', o => \{ if \(volumeOsd\) volumeOsd\.quiet\(\);/);
});
