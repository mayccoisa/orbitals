'use strict';
// Novidades em tópicos: o item do CHANGELOG vira título + explicação + tipo (renderer/fork/updater/release-notes.js).
const test = require('node:test');
const assert = require('node:assert');
const RN = require('../../renderer/fork/updater/release-notes.js');

test('item novo e curto: título sem os dois pontos e explicação em uma frase', () => {
  const it = RN.parseNoteItem('**Teclado novo:** cursor visível, LB e RB movem o cursor.');
  assert.strictEqual(it.title, 'Teclado novo');
  assert.strictEqual(it.body, 'Cursor visível, LB e RB movem o cursor.');
  assert.strictEqual(it.kind, 'new');
});

test('item antigo com parágrafo longo mantém a explicação inteira e o negrito do meio', () => {
  const raw = '**Buscar capa, ícone e fundo pelo nome do jogo:** em **Opções do jogo**, escolha **Buscar capa** e o Orbitals procura imagens na internet. Nada é buscado sem você pedir.';
  const it = RN.parseNoteItem(raw);
  assert.strictEqual(it.title, 'Buscar capa, ícone e fundo pelo nome do jogo');
  assert.ok(it.body.startsWith('Em **Opções do jogo**'));
  assert.ok(it.body.endsWith('sem você pedir.'));
});

test('dois pontos fora do negrito também saem da explicação', () => {
  const it = RN.parseNoteItem('**Som da interface**: o som padrão passa a ser o do Xbox.');
  assert.strictEqual(it.title, 'Som da interface');
  assert.strictEqual(it.body, 'O som padrão passa a ser o do Xbox.');
});

test('item sem negrito no começo fica só com a explicação', () => {
  const it = RN.parseNoteItem('Melhorias gerais de desempenho.');
  assert.strictEqual(it.title, '');
  assert.strictEqual(it.body, 'Melhorias gerais de desempenho.');
});

test('tipo inferido: correção, melhoria e cabeçalho da seção', () => {
  assert.strictEqual(RN.parseNoteItem('**Controle na modal:** corrigido o bug em que o direcional era engolido.').kind, 'fix');
  assert.strictEqual(RN.parseNoteItem('**Capas 3D:** a caixa volta a girar e a abrir.').kind, 'fix');
  assert.strictEqual(RN.parseNoteItem('**Configurações reorganizadas:** seis categorias trocadas com LB e RB.').kind, 'improve');
  assert.strictEqual(RN.parseNoteItem('**Lista:** mais rápida.', 'Correções').kind, 'fix');
});

test('HTML: título 600 em span próprio, explicação escapada e cabeçalho igual ao topo escondido', () => {
  const html = RN.buildSectionsHtml([
    { heading: 'Tema da versão', items: ['**Novo:** <b>x</b> e `código`.', '**Só título**'] }
  ], { hideHeading: 'Tema da versão' });
  assert.ok(html.includes('<span class="fk-rn-title">Novo</span>'));
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(html.includes('<code class="fk-rn-code">código</code>'));
  assert.ok(!html.includes('fk-rn-head'));
  assert.strictEqual((html.match(/data-rn-toggle/g) || []).length, 1, 'item sem explicação não vira botão');
  const withHead = RN.buildSectionsHtml([{ heading: 'Correções', items: ['**A:** b.'] }]);
  assert.ok(withHead.includes('<h4 class="fk-rn-head">Correções</h4>'));
});
