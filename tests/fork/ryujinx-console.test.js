'use strict';
// O Ryujinx é programa de console: aberto solto (detached), sem console, ele cai antes de criar a janela
// ("Identificador inválido" ao pôr o título). Bug pego pelo dono em 25/12/2026, com o Mario Party na 1.40.0.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { EventEmitter } = require('node:events');
const Module = require('node:module');

const so = { skip: process.platform !== 'win32' && 'só no Windows' };
const LAUNCHER = require.resolve('../../main/launcher.js');

function abrir(exe, args) {
  const chamadas = [], spawn = cp.spawn, load = Module._load;
  cp.spawn = (bin, a, o) => { const c = new EventEmitter(); c.pid = 1; c.kill = () => {}; chamadas.push({ bin, a, o, c }); return c; };
  Module._load = function (req) { return req === 'electron' ? { shell: {} } : load.apply(this, arguments); };
  delete require.cache[LAUNCHER];
  try { require(LAUNCHER).launchApp(exe, () => {}, args); } finally { cp.spawn = spawn; Module._load = load; delete require.cache[LAUNCHER]; }
  return chamadas[0];
}

test('Ryujinx: abre pelo cmd, que dá um console a ele; o Eden continua direto', so, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ryu-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rom = 'G:\\Jogos & cia\\Super Mario Party Jamboree [v0].nsp';
  for (const nome of ['Ryujinx.exe', 'Ryujinx.Ava.exe', 'ryubing-1.4.exe']) {
    const exe = path.join(dir, nome); fs.writeFileSync(exe, '');
    const { bin, a, o, c } = abrir(exe, ['--fullscreen', rom]);
    assert.match(bin, /cmd\.exe$/i, nome);
    assert.equal(a.at(-1), `""${exe}" "--fullscreen" "${rom}""`);
    assert.ok(o.windowsVerbatimArguments && o.detached);
    assert.equal(c.closeKids, true, 'Sair pede para o Ryujinx fechar, não para o cmd');
  }
  // pasta com barra no fim (--root-data-dir): a barra não pode prender a aspa e engolir a ROM
  const ryu = path.join(dir, 'Ryujinx.exe');
  assert.equal(abrir(ryu, ['-r', 'D:\\ryu\\', rom]).a.at(-1), `""${ryu}" "-r" "D:\\ryu\\\\" "${rom}""`);
  const eden = path.join(dir, 'eden.exe'); fs.writeFileSync(eden, '');
  const direto = abrir(eden, ['-f', '-g', rom]);
  assert.equal(direto.bin, eden);
  assert.ok(!direto.c.closeKids);
});
