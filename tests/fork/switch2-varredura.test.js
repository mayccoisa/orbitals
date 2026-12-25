'use strict';
// Log do dono em 25/12/2026: 20 s depois de abrir, a procura pelos emuladores do Switch 2 parava a janela por até 7 s (disco frio).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const nx2 = require('../../main/nx2');

test('Switch 2: acha os emuladores nas mesmas pastas, sem leitura de disco que segura o app', { skip: process.platform !== 'win32' }, async t => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-sw2-')); t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const pasta = (rel, arquivos) => { const d = path.join(raiz, rel); fs.mkdirSync(d, { recursive: true }); for (const [n, c] of Object.entries(arquivos)) fs.writeFileSync(path.join(d, n), c); };
  pasta('Mario tennis forks/eglantine-v0.6.0', { 'eglantine.exe': 'abre .nup' });
  pasta('lichii pgo', { 'eden-cli.exe': 'x', 'vc_redist.x64.exe': 'muito maior que os outros', 'lichii.exe': 'programa' });
  pasta('jogo/romfs/fundo', { 'eglantine.exe': 'dado de jogo, não emulador' });
  pasta('so ferramenta', { 'outro.exe': 'x' });
  const bloqueantes = [], antes = {};
  for (const n of ['readdirSync', 'statSync', 'existsSync']) { antes[n] = fs[n]; fs[n] = (...a) => { if (String(a[0]).startsWith(raiz)) bloqueantes.push(n); return antes[n](...a); }; }
  let l; try { l = await nx2.builds([raiz, path.join(raiz, 'nao-existe')]); } finally { Object.assign(fs, antes); }
  assert.deepEqual(l.map(b => [path.relative(raiz, b.exe).replace(/\\/g, '/'), b.nup]), [['lichii pgo/lichii.exe', false], ['Mario tennis forks/eglantine-v0.6.0/eglantine.exe', true]]);
  assert.deepEqual(bloqueantes, []);
});
