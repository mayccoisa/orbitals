'use strict';
// Desfazer (ou setup trazido) logo depois de atualizar no Modo Console: o restart() também passa pelo auxiliar, e o
// guardião lê data/update/result.json para saber se ele terminou. Um result.json velho, da atualização de minutos antes,
// fazia o guardião abrir a própria cópia enquanto o auxiliar ainda copiava o Local State (revisão de 06/12/2026, R1).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const updateflow = require(path.join(ROOT, 'main/updateflow.js'));

test('freshHelperPaths apaga o result.json antigo e devolve os caminhos do auxiliar', () => {
  assert.equal(typeof updateflow.freshHelperPaths, 'function');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-upd-'));
  const rf = path.join(dir, 'result.json');
  fs.writeFileSync(rf, '{"ok":true}');
  const hp = updateflow.freshHelperPaths(dir);
  assert.equal(hp.resultFile, rf);
  assert.equal(hp.logFile, path.join(dir, 'helper.log'));
  assert.equal(fs.existsSync(rf), false, 'o result.json velho saiu');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('install() e restart() limpam o result.json pelo mesmo caminho antes de chamar o auxiliar', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main/updateflow.js'), 'utf8');
  const body = name => { const i = src.indexOf('function ' + name + '('); return src.slice(i, src.indexOf('\n}', i)); };
  for (const fn of ['install', 'restart']) {
    const b = body(fn);
    assert.ok(/freshHelperPaths\(\)/.test(b), fn + ' usa freshHelperPaths');
    assert.ok(!/[^h]helperPaths\(\)/.test(b.replace(/freshHelperPaths/g, 'x')), fn + ' não usa os caminhos sem limpar');
  }
});

// [FORK] R3 da revisão da 1.28.0: o catch vazio seguia em frente com o result.json velho no lugar, e o guardião do Modo
// Console o lia como o resultado do auxiliar novo. Agora a falha fica no log e, com o arquivo ainda lá, nada continua.
test('freshHelperPaths não segue como limpo quando o result.json velho não sai', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-upd-'));
  const rf = path.join(dir, 'result.json');
  fs.mkdirSync(rf); fs.writeFileSync(path.join(rf, 'x'), '1'); // um diretório no lugar: o rmSync sem recursive falha
  try {
    assert.throws(() => updateflow.freshHelperPaths(dir), /previous update result/);
    assert.equal(fs.existsSync(rf), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
