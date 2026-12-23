'use strict';
// [FORK] t() é a tradução. Um .map(t => ...) que chama t('...') por dentro quebra a tela ("t is not a function"):
// aconteceu na Música, nas recomendações do YouTube e nas músicas do Spotify (22/12/2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..', '..', 'renderer', 'fork');

// corpo da função até fechar o parêntese do .map( que a recebeu
function corpo(src, i) { let n = 1; for (let k = i; k < src.length; k++) { if (src[k] === '(') n++; else if (src[k] === ')' && --n === 0) return src.slice(i, k); } return src.slice(i); }

test('nenhuma lista usa t como item e também como tradução', () => {
  const ruins = [];
  const anda = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return anda(p);
    if (!/\.js$/.test(e.name) || e.name.includes('.bundle')) return;
    const src = fs.readFileSync(p, 'utf8');
    for (const m of src.matchAll(/\.(?:map|forEach|filter|find|some|flatMap)\((?:t|\(t(?:, *\w+)*\)) *=>/g)) {
      if (/(?<![\w.$])t\((?:'|"|`|\{)/.test(corpo(src, m.index + m[0].length))) ruins.push(path.relative(RAIZ, p) + ':' + src.slice(0, m.index).split('\n').length);
    }
  });
  anda(RAIZ);
  assert.deepEqual(ruins, []);
});
