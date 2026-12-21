'use strict';
// [FORK] Padrão visual (skill padrao-visual): texto de interface usa só os pesos 400, 500 e 600.
// Origem: revisão técnica de 20/12/2026 achou 86 pesos acima de 600 em renderer/fork, e o Desktop os
// derrubava de volta com uma varredura de ~60 classes e um remendo !important em estilo inline.
// Esta régua olha o fork inteiro (CSS e estilo inline no JS) para o peso não voltar pela origem.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const FORK = path.join(ROOT, 'renderer', 'fork');

// Arquivos liberados, com o motivo. Só arte, nunca texto de interface.
const LIBERADOS = {
  'renderer/fork/theme/console-boot-anim.css': 'marca estilizada da animação de abertura (arte, não texto de interface)',
};

function andar(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
    if (e.isDirectory()) return e.name === 'vendor' ? [] : andar(path.join(d, e.name));
    return /\.(css|js)$/.test(e.name) ? [path.join(d, e.name)] : [];
  });
}

const PESADO = /font-weight\s*:\s*(?:[7-9]00|bold|bolder)\b|\bfont\s*:\s*(?:italic\s+)?[7-9]00\b|fontWeight\s*=\s*['"]?(?:[7-9]00|bold)/g;

test('nenhum peso de fonte acima de 600 em renderer/fork', () => {
  const achados = [];
  for (const f of andar(FORK)) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (LIBERADOS[rel]) continue;
    const linhas = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    linhas.forEach((l, i) => { for (const m of l.matchAll(PESADO)) achados.push(`${rel}:${i + 1}: ${m[0]}`); });
  }
  assert.deepStrictEqual(achados, [], 'use 600 no máximo (400 corpo, 500 rótulo, 600 título e destaque)');
});

test('a régua pega as formas que já apareceram no código', () => {
  for (const s of ['font-weight: 700', 'font-weight:800', 'font-weight: bold', 'font: 800 12px x', 'el.style.fontWeight = "700"']) {
    assert.ok(s.match(PESADO), s);
  }
  for (const s of ['font-weight: 600', 'font-weight:500', 'font: 600 12px x']) assert.ok(!s.match(PESADO), s);
});
