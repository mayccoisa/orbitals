'use strict';
// [FORK] Capas 3D na Biblioteca (docs/BIBLIOTECA-3D-PLAN.md): quando a vista 3D vale, as teclas que ela usa e o que fica
// para a Biblioteca, e o Y que volta a buscar com a opção desligada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L3 = require('../../renderer/fork/theme/console-lib3d.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
const focused = cls => ({ classList: { contains: c => c === cls }, hasAttribute: () => false });

test('lib3d: só vale nos jogos (grade ou favoritos), com a opção ligada e depois do primeiro Y', () => {
  const st = { view: 'grid', ctx: { lib3dOn: () => true } };
  assert.equal(L3.active(st), false, 'antes do primeiro Y');
  assert.equal(L3.active({ ...st, view: 'spines' }), false);
  assert.equal(L3.active({ ...st, ctx: { lib3dOn: () => false } }), false);
});

test('lib3d: com a fileira em foco, setas andam e A abre; cima, X e B seguem para a Biblioteca', () => {
  const opened = [];
  const st = { view: 'grid', flowIdx: 2, games: [{}, {}, {}, {}], host: { querySelector: () => null }, ctx: { lib3dOn: () => true }, engine: { focused: () => focused('fkl-flow'), focus() {}, enterGroup() {} } };
  // toggle grava os ajudantes; sem DOM, a vista não desenha, mas o estado anda
  global.document = { getElementById: () => ({}), createElement: () => ({}), head: { appendChild() {} } };
  try {
    L3.toggle(st, { render() {}, openPlatform() {}, openGame: i => opened.push(i), realArtOf: () => '', fmtHours: () => '' });
  } finally { delete global.document; }
  st.flowIdx = 2;
  assert.equal(L3.handle(st, 'right'), true);
  assert.equal(st.flowIdx, 3);
  assert.equal(L3.handle(st, 'right'), true);
  assert.equal(st.flowIdx, 3, 'para no último');
  assert.equal(L3.handle(st, 'ok'), true);
  assert.deepEqual(opened, [3]);
  assert.equal(L3.handle(st, 'down'), true);
  // X abre a caixa da frente (disco à mostra); X ou B fecham; com ela fechada, B segue para a Biblioteca
  assert.equal(L3.handle(st, 'x'), true);
  assert.equal(st.flowOpen, true);
  assert.equal(L3.handle(st, 'back'), true);
  assert.equal(st.flowOpen, false);
  for (const a of ['up', 'back', 'lt']) assert.equal(L3.handle(st, a), false, a);
  assert.equal(L3.handle({ ...st, engine: { focused: () => focused('fkl-tile') } }, 'right'), false, 'fora da fileira, nada');
});

test('lib3d: o título do jogo entra escapado e o B diz para onde volta', () => {
  const html = L3.html({}, 'Plataformas', '<b>PS2</b>');
  assert.ok(html.includes('&lt;b&gt;PS2&lt;/b&gt;'));
  assert.ok(html.includes('x:Abrir caixa;rs:Girar;y:Ver em grade;back:Plataformas'));
});

test('lib3d: o Y da Biblioteca só vira 3D com a opção ligada; fora dela, busca', () => {
  const con = read('renderer/fork/theme/console.js');
  assert.match(con, /act === 'y' && section === 'library' && lib\(\) && lib\(\)\.toggle3d && lib\(\)\.toggle3d\(\)\) return true;\r?\n\s+if \(act === 'y' \|\| act === 'search'\)/);
  const lib = read('renderer/fork/theme/console-library.js');
  assert.match(lib, /toggle3d: \(\) => \{[\s\S]{0,200}!st\.ctx\.lib3dOn \|\| !st\.ctx\.lib3dOn\(\) \|\| !st\.groups\.length\) return false;/);
  assert.match(read('renderer/settings.js'), /T\((?:t\()?"Capas 3D na Biblioteca"\)?,"ui\.lib3d",true,/);
  assert.ok(!/fork\/theme\/console-lib3d\.js/.test(read('renderer/index.html')) && !/console-lib3d/.test(read('renderer/fork/layouts/manager.js')), 'carregado só no primeiro Y');
});

test('grade grande: só as linhas na tela existem (console-vgrid.js), carregado antes da Biblioteca', () => {
  const VG = require('../../renderer/fork/theme/console-vgrid.js');
  assert.equal(typeof VG.attach, 'function');
  assert.ok(VG.MIN >= 60 && VG.MIN <= 300, 'plataformas pequenas continuam montando tudo');
  const man = read('renderer/fork/layouts/manager.js');
  assert.ok(man.indexOf("fork/theme/console-vgrid.js") > 0 && man.indexOf("fork/theme/console-vgrid.js") < man.indexOf("fork/theme/console-library.js"));
  const lib = read('renderer/fork/theme/console-library.js');
  assert.match(lib, /st\.vgNeed = !fl && !!VG\(\) && entries\.length >= VG\(\)\.MIN;/);
  assert.match(lib, /if \(st\.vg\) st\.vg\.sync\(\);/, 'cada passo do D-pad acerta a janela antes da rolagem');
  assert.match(read('renderer/fork/theme/console-lib3d.js'), /h\.tile \? h\.tile\(i\)/, 'voltar da 3D desenha o jogo antes de focar');
});

test('Coleções e Cofre de saves usam a grade sob demanda com muitos itens (skill listas-grandes)', () => {
  const col = read('renderer/fork/theme/console-collections.js');
  assert.match(col, /st\.cvgNeed = !!VG && entries\.length >= VG\.MIN;/);
  assert.match(col, /attr: 'data-cgi'/);
  assert.match(col, /if \(st\.cvg\) st\.cvg\.sync\(\);/);
  const sv = read('renderer/fork/theme/console-saves.js');
  assert.match(sv, /st\.mvgNeed = !!VG && visible\.length >= VG\.MIN/);
  assert.match(sv, /attr: 'data-mi'/);
  assert.match(sv, /if \(engine\.handle\(act\)\) \{ if \(st\.mvg\) st\.mvg\.sync\(\); return true; \}/);
  assert.match(read('renderer/fork/theme/console-b.css'), /\.fkc \.fkl-tile\.fx-focus \.fkl-cover \{ outline: var\(--fk-anel-linha\)/, 'o anel fica só na capa');
});

test('auditoria de listas: Loja com todos os itens, Conquistas com Mostrar mais, Capturas com cache, Perfil desce para o conteúdo', () => {
  const store = require('../../renderer/fork/theme/console-store.js');
  const many = Array.from({ length: 250 }, (_, i) => i);
  assert.equal(store.splitFeaturedAndGrid(many, false).grid.length, 247, 'nada some depois de 123');
  assert.match(read('renderer/fork/theme/console-store.js'), /attr: 'data-gv'/);
  assert.match(read('renderer/fork/theme/console-achievements.js'), /api\.achievementsGame\(item\.key, \{ page: page \+ 1 \}\)/);
  assert.match(read('main/fork/captures.js'), /const GALLERY_TTL_MS = 5 \* 60e3;/);
  assert.ok(!read('renderer/fork/theme/console.js').includes("enterGroup('tabs')"), 'baixo numa aba do Perfil entra no conteúdo');
});
