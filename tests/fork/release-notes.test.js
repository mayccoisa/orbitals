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

test('HTML: ícone do tipo, título e explicação, sem etiqueta escrita', () => {
  const html = RN.buildSectionsHtml([
    { heading: 'Tema da versão', items: ['**Novo:** <b>x</b> e `código`.', '**Só título**'] }
  ], { hideHeading: 'Tema da versão' });
  assert.ok(html.includes('<div class="fk-rn-title">Novo</div>'));
  assert.ok(html.includes('<span class="fk-rn-sr">Novo: </span>'), 'tipo para o leitor de tela');
  assert.ok(html.includes('class="fk-rn-item tone-new"') && html.includes('<span class="fk-rn-ico" aria-hidden="true"><svg'), 'ícone do tipo');
  assert.ok(!/fk-rn-(kind|btn)/.test(html), 'sem etiqueta escrita');
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(html.includes('<code class="fk-rn-code">código</code>'));
  assert.ok(!html.includes('fk-rn-head'));
  assert.strictEqual((html.match(/fk-rn-desc/g) || []).length, 1, 'item sem explicação fica só com o título');
  const withHead = RN.buildSectionsHtml([{ heading: 'Correções', items: ['**A:** b.'] }]);
  assert.ok(withHead.includes('<h4 class="fk-rn-head">Correções</h4>'));
});

// Como funciona: o print do app liga ao tópico pelo título, pelo manifesto como-funciona/<versão>.json.
test('Como funciona: tópico com imagem ganha a figura; tópico sem imagem segue como antes', () => {
  const figures = RN.resolveFigures({ topicos: { 'Teclado novo:': { imagem: 'teclado.webp', legenda: 'Cursor visível.' } } }, '1.23.0');
  assert.deepStrictEqual(RN.figureForTitle(figures, 'TECLADO NOVO'), { src: 'fork/updater/como-funciona/1.23.0/teclado.webp', caption: 'Cursor visível.' });
  const html = RN.buildSectionsHtml([{ heading: '', items: ['**Teclado novo:** cursor visível.', '**Som da interface:** o padrão é o do Xbox.'] }], { figures });
  const [withFig, without] = html.split('</li>');
  assert.ok(withFig.includes('<figure class="fk-rn-fig"><img class="fk-rn-img" src="fork/updater/como-funciona/1.23.0/teclado.webp" alt="Cursor visível."'));
  assert.ok(withFig.includes('<figcaption class="fk-rn-cap">Cursor visível.</figcaption>'));
  assert.ok(!without.includes('fk-rn-fig'));
});

test('Como funciona: manifesto inválido, arquivo estranho ou versão estranha não viram imagem', () => {
  assert.deepStrictEqual(RN.resolveFigures(null, '1.23.0'), {});
  assert.deepStrictEqual(RN.resolveFigures({ topicos: { A: { imagem: '../x.webp' }, B: { imagem: 'x.exe' } } }, '1.23.0'), {});
  assert.deepStrictEqual(RN.resolveFigures({ topicos: { A: 'a.webp' } }, '../1'), {});
  const html = RN.buildSectionsHtml([{ heading: '', items: ['**A:** b.'] }], { figures: {} });
  assert.ok(!html.includes('fk-rn-fig'));
});

test('Como funciona: o manifesto da 1.23.0 aponta para títulos do CHANGELOG e imagens que existem e são leves', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '../../renderer/fork/updater/como-funciona');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, '1.23.0.json'), 'utf8'));
  const log = fs.readFileSync(path.join(__dirname, '../../CHANGELOG.md'), 'utf8');
  const sec = log.slice(log.indexOf('1.23.0'));
  const titles = [...sec.slice(0, sec.indexOf('\n## ') > 0 ? sec.indexOf('\n## ') : undefined).matchAll(/^- \*\*([^*]+)\*\*/gm)].map(m => RN.parseNoteItem(m[0].slice(2)).title.toLowerCase());
  const figs = RN.resolveFigures(manifest, '1.23.0');
  assert.ok(Object.keys(figs).length >= 5);
  for (const [key, fig] of Object.entries(figs)) {
    assert.ok(titles.includes(key), `título sem tópico no CHANGELOG: ${key}`);
    const file = path.join(dir, '1.23.0', path.basename(fig.src));
    assert.ok(fs.statSync(file).size <= 120 * 1024, `imagem pesada: ${file}`);
  }
});

// [FORK] Novidades bilíngues (M8): bloco "en" no manifesto do Como funciona e notas en no release e no CHANGELOG.en.md.
test('Como funciona bilíngue: em inglês usa o bloco en e mantém o pt; sem bloco en, fica o pt', () => {
  const m = {
    topicos: { 'Teclado novo': { imagem: 'teclado.webp', legenda: 'Cursor visível.' } },
    en: { topicos: { 'New keyboard': { imagem: 'teclado.webp', legenda: 'Visible cursor.' } } }
  };
  const en = RN.resolveFigures(m, '1.28.0', undefined, 'en');
  assert.strictEqual(en['new keyboard'].caption, 'Visible cursor.');
  assert.strictEqual(en['teclado novo'].caption, 'Cursor visível.', 'tópico que caiu no pt ainda acha o print');
  const pt = RN.resolveFigures(m, '1.28.0', undefined, 'pt');
  assert.strictEqual(pt['new keyboard'], undefined, 'pt não usa o bloco en');
  assert.strictEqual(pt['teclado novo'].caption, 'Cursor visível.');
  const semEn = RN.resolveFigures({ topicos: m.topicos }, '1.28.0', undefined, 'en');
  assert.deepStrictEqual(Object.keys(semEn), ['teclado novo'], 'sem en, inglês cai no pt');
  assert.strictEqual(RN.resolveFigures({ en: m.en }, '1.28.0', undefined, 'en')['new keyboard'].src, 'fork/updater/como-funciona/1.28.0/teclado.webp');
});

test('notas bilíngues: release escolhe a parte pelo idioma e o CHANGELOG.en.md cobre a versão que tem', () => {
  const AU = require('../../main/fork/auto-updater.js');
  const body = `## Orbitals Game v1.28.0\n\n- **Novo:** texto\n\n${AU.EN_MARKER}\n\n## Orbitals Game v1.28.0\n\n- **New:** text\n`;
  assert.match(AU.notesForLang(body, 'en'), /New:/);
  assert.doesNotMatch(AU.notesForLang(body, 'en'), /Novo:/);
  assert.match(AU.notesForLang(body, 'pt'), /Novo:/);
  assert.doesNotMatch(AU.notesForLang(body, 'pt'), /New:|<!--/);
  assert.match(AU.notesForLang('## v1.27.0\n\n- **Antigo:** só pt', 'en'), /Antigo/, 'release antigo sem en mostra o pt');
  const pt = AU.parseAllChangelogEntries('## [1.28.0] - 2026-12-06\n\n### Novidades\n- **Novo:** texto\n\n## [1.27.0] - 2026-12-01\n\n### Novidades\n- **Antigo:** só pt\n');
  const en = AU.parseAllChangelogEntries('## [1.28.0] - 2026-12-06\n\n### New\n- **New:** text\n');
  const out = AU.mergeChangelogEntries(pt, en);
  assert.strictEqual(out.length, 2);
  assert.match(JSON.stringify(out[0].sections), /New:|"New"/);
  assert.match(JSON.stringify(out[1].sections), /Antigo/, 'versão antiga fica em pt');
});

test('resumo: só a primeira frase fica na tela; o resto vai para Ver detalhes', () => {
  assert.deepStrictEqual(RN.splitLead('Abre na v1.39.0 sem travar. Vale para o Ally.'), { lead: 'Abre na v1.39.0 sem travar.', rest: 'Vale para o Ally.' });
  assert.deepStrictEqual(RN.splitLead('Uma frase só.'), { lead: 'Uma frase só.', rest: '' });
  const html = RN.buildSectionsHtml([{ heading: 'Novidades', items: ['**A:** um. Dois.'] }]);
  assert.ok(html.includes('<p class="fk-rn-desc">Um.<span class="fk-rn-more"> Dois.</span></p>'));
});

test('nome curto da versão', () => {
  assert.deepStrictEqual(RN.versionName('1.39.0-nightling.5'), { name: 'Nightling 5', base: 'Versão 1.39' });
  assert.deepStrictEqual(RN.versionName('1.38.0'), { name: 'Versão 1.38', base: '' });
  assert.deepStrictEqual(RN.versionName('v1.36.3'), { name: 'Versão 1.36.3', base: '' });
});

test('seção Melhorias e Correções separa melhoria de correção pelo texto', () => {
  const kind = t => RN.parseNoteItem(t, 'Melhorias e Correções').kind;
  assert.strictEqual(kind('**Volume:** corrigido o botão que parava.'), 'fix');
  assert.strictEqual(kind('**Coleções:** cabeçalho menor.'), 'improve');
});
