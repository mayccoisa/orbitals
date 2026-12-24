'use strict';
// A trava "toda interação tem teste" (scripts/cobertura-interacoes.mjs) precisa reprovar quando deve.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const ferramenta = import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', 'cobertura-interacoes.mjs')).href);

test('interação nova sem teste aparece; a dívida só pode diminuir', async () => {
  const { comparar } = await ferramenta;
  const lista = [{ canal: 'a', ok: true }, { canal: 'b', ok: false }, { canal: 'c', ok: false }];
  assert.deepEqual(comparar(lista, ['b', 'a']), { sem: ['b', 'c'], novas: ['c'], pagas: ['a'] });
});

test('só conta função que rodou, com nome ou pela posição', async t => {
  const { executadas } = await ferramenta;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-cob-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const alvo = path.join(dir, 'x.js'), fn = (functionName, count, startOffset = 0) => ({ functionName, ranges: [{ count, startOffset }] });
  fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify({ result: [{ url: pathToFileURL(alvo).href, functions: [fn('rodou', 2), fn('parada', 0), fn('', 1, 40), fn('', 0, 90)] }] }));
  fs.writeFileSync(path.join(dir, 'cortado.json'), '{"result":');
  assert.deepEqual([...executadas(dir).get(alvo.toLowerCase())], ['rodou', '@40']);
});
