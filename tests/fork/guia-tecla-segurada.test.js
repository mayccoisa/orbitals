'use strict';
// O Guia pausa e despausa o emulador por tecla. O Ryujinx lê o teclado de tempos em tempos e perdia o toque que
// apertava e soltava no mesmo instante: o Guia fechava e o jogo continuava pausado.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main', 'padwatch.js'), 'utf8');

// Roda a função do ajudante no PowerShell de verdade, com um teclado de mentira que só anota as teclas e a hora
function teclas(spec) {
  const ini = src.indexOf('function SendSpec('), fim = src.indexOf('# Put the game\'s own window in front', ini);
  assert.ok(ini > 0 && fim > ini, 'SendSpec não encontrada no padwatch.js');
  const ps = `
Add-Type -TypeDefinition 'using System; public static class XI { static System.Diagnostics.Stopwatch w = System.Diagnostics.Stopwatch.StartNew();
  public static void Key(byte vk, bool down) { Console.WriteLine(vk + " " + (down ? 1 : 0) + " " + w.ElapsedMilliseconds); }
  public static void Tap(byte vk) { Key(vk, true); Key(vk, false); } }'
$VKN = @{ 'shift'=0x10; 'f1'=0x70; 'f5'=0x74 }
${src.slice(ini, fim)}
SendSpec '${spec}'`;
  return new Promise((res, rej) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')],
    { windowsHide: true, timeout: 60000 }, (e, out) => e ? rej(e) : res(out.trim().split(/\r?\n/).map(l => l.split(' ').map(Number)))));
}

test('a tecla do Guia fica apertada tempo suficiente para o emulador ler', { skip: process.platform !== 'win32' }, async () => {
  const t = await teclas('f5');
  assert.deepStrictEqual(t.map(x => x.slice(0, 2)), [[0x74, 1], [0x74, 0]]);
  assert.ok(t[1][2] - t[0][2] >= 50, `apertada só ${t[1][2] - t[0][2]} ms`);
});

test('com shift, o shift entra antes e sai depois da tecla', { skip: process.platform !== 'win32' }, async () => {
  const t = await teclas('shift+f1');
  assert.deepStrictEqual(t.map(x => x.slice(0, 2)), [[0x10, 1], [0x70, 1], [0x70, 0], [0x10, 0]]);
  assert.ok(t[2][2] - t[1][2] >= 50);
});
