'use strict';
// O crumb das páginas custom (Nuvem, Memory Card, Modo Console) caía em s.g, que é a chave do
// separador da barra lateral (g1, g2, g3) e não um nome: a Nuvem mostrava "G1" no crumb, e a busca
// mostrava "g1 › Nuvem". grpName descarta a chave e o crumb volta para "Configurações".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'settings.js'), 'utf8');
const linha = src.match(/^function grpName\(.*$/m);

test('grpName existe e descarta a chave do separador', () => {
  assert.ok(linha, 'settings.js precisa da função grpName');
  const grpName = new Function(linha[0] + '\nreturn grpName;')();
  for (const g of ['g1', 'g2', 'g3', 'g10', '', undefined]) assert.equal(grpName(g), '', String(g));
  assert.equal(grpName('Sistema'), 'Sistema');
});

test('crumb da página custom e local da busca passam por grpName', () => {
  assert.match(src, /E\.crumb\.textContent=sub\?crumbOf\(sub\):grpName\(s\.g\)\|\|t\("Configurações"\)/);
  assert.doesNotMatch(src, /crumbOf\(sub\):s\.g\b/);
  assert.doesNotMatch(src, /where:`\$\{s\.g\?s\.g/);
});
