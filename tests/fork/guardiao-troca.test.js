'use strict';
// [FORK] O Shell do Windows aponta para o MeuHubShellHost.exe no boot em modo Console. Se a troca pela versão nova
// falha no meio (antivírus segurando o exe recém-compilado), o antigo tem que voltar: sem ele o login abre sem nada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { swapShellHost } = require('../../main/fork/console-boot');

function pasta(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-guardiao-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const p = { exePath: path.join(dir, 'g.exe'), csPath: path.join(dir, 'g.cs'), newExe: path.join(dir, 'g.new.exe'), newCs: path.join(dir, 'g.new.cs') };
  fs.writeFileSync(p.exePath, 'antigo'); fs.writeFileSync(p.csPath, 'fonte antiga');
  fs.writeFileSync(p.newExe, 'novo'); fs.writeFileSync(p.newCs, 'fonte nova');
  return p;
}
const falhar = (t, quando) => { const orig = fs.renameSync; fs.renameSync = (a, b) => { if (quando(a, b)) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return orig(a, b); }; t.after(() => { fs.renameSync = orig; }); };

test('guardião: a troca normal deixa o novo no lugar', t => {
  const p = pasta(t);
  assert.equal(swapShellHost(p), p.exePath);
  assert.equal(fs.readFileSync(p.exePath, 'utf8'), 'novo');
  assert.equal(fs.readFileSync(p.csPath, 'utf8'), 'fonte nova');
});

test('guardião: se o novo não entra, o antigo volta e a fonte continua a antiga, para tentar de novo', t => {
  const p = pasta(t);
  falhar(t, a => a === p.newExe);
  assert.throws(() => swapShellHost(p), /EBUSY/);
  assert.equal(fs.readFileSync(p.exePath, 'utf8'), 'antigo');
  assert.equal(fs.readFileSync(p.csPath, 'utf8'), 'fonte antiga');
});

test('guardião: se o antigo não sai do lugar, ele nunca é apagado', t => {
  const p = pasta(t);
  falhar(t, a => a === p.exePath);
  assert.throws(() => swapShellHost(p), /EBUSY/);
  assert.equal(fs.readFileSync(p.exePath, 'utf8'), 'antigo');
});
