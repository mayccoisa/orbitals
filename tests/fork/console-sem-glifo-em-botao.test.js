// [FORK] Modo Console: o glifo do controle (A, B, X, Y, ≡) aparece só no rodapé, nunca dentro de um botão.
// Pedido do dono duas vezes (D18 das lojas e 06/12/2026). A primeira varredura (87cec53) deixou o
// "Testar no jogo" das notificações de conquista com o Y dentro; este teste varre todas as telas do Console.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme');
const BOTAO_COM_GLIFO = /<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?\$\{\s*(?:glyph|glyphOf|gl)\(\s*['"](a|b|x|y|ok|back|menu|start|view)['"]/g;

test('nenhum botão do Console leva glifo de botão do controle dentro', () => {
  const achados = [];
  for (const f of fs.readdirSync(dir).filter(n => /^console.*\.js$/.test(n))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(BOTAO_COM_GLIFO)) achados.push(`${f}:${src.slice(0, m.index).split('\n').length} (${m[1]})`);
  }
  assert.deepStrictEqual(achados, [], 'glifo dentro de botão: ' + achados.join(', '));
});
