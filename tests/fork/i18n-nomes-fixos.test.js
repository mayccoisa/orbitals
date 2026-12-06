// [FORK] Nomes que aparecem na tela não podem nascer fixos em português (achado da conferência em inglês, 06/12/2026):
// a prateleira "Jogos Locais" vinha do main.js sem t(), e os selos "JOGOS LOCAIS" e "TODA A BIBLIOTECA" eram texto cru.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('a prateleira local nasce no idioma da tela', () => {
  assert.match(read('main.js'), /id: 'local', kind: 'steam', name: t\('Jogos Locais'\)/);
});

test('nenhum selo de plataforma fica em português fixo', () => {
  const achados = [];
  for (const f of ['renderer/fork/layouts/platform-hub.js', 'renderer/fork/theme/console-library.js']) {
    const src = read(f);
    for (const m of src.matchAll(/subbadge">([^<$]*[a-zà-úA-ZÀ-Ú][^<$]*)</g)) {
      if (!/^(SWITCH 2)$/.test(m[1].trim())) achados.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepStrictEqual(achados, []);
});
