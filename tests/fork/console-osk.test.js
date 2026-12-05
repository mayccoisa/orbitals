'use strict';
// Teclado na tela do Console (console-osk.js), nome limpo do arquivo (game-title-clean.js) e proporção da prévia
// da busca de imagens (console-image-search.js).
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const osk = require('../../renderer/fork/theme/console-osk');
const { cleanTitle } = require('../../renderer/fork/theme/game-title-clean');
const { ratio } = require('../../renderer/fork/theme/console-image-search');

const run = (s, ...ops) => ops.reduce((st, o) => (Array.isArray(o) ? osk.apply(st, o[0], o[1]) : osk.apply(st, o)), s);

describe('cleanTitle', () => {
  const cases = [
    ['Cardaire.Eternal.Aces.Build.26909838', 'Cardaire Eternal Aces'],
    ['Cardaire Eternal Aces Build 123456', 'Cardaire Eternal Aces'],
    ['Hollow_Knight_v1.5.78.11833', 'Hollow Knight'],
    ['Celeste-GOG', 'Celeste'],
    ['Dead Cells [FitGirl Repack]', 'Dead Cells'],
    ['Hades.v1.38290.Repack', 'Hades'],
    ['Stardew Valley (v1.6.8) [DODI]', 'Stardew Valley'],
    ['Portal 2', 'Portal 2'],
    ['Game.exe', 'Game'],
    ['', ''],
    [null, ''],
  ];
  for (const [inp, out] of cases) it(`${inp} vira ${out || 'vazio'}`, () => assert.equal(cleanTitle(inp), out));
});

describe('teclado na tela: cursor', () => {
  it('cursor começa no fim e LB/RB movem dentro dos limites', () => {
    let s = osk.create('abc');
    assert.equal(s.caret, 3);
    s = run(s, 'left', 'left', 'left', 'left');
    assert.equal(s.caret, 0);
    s = run(s, 'right', 'right', 'right', 'right');
    assert.equal(s.caret, 3);
  });
  it('digitar insere na posição do cursor', () => {
    const s = run(osk.create('Cardaire Aces'), 'left', 'left', 'left', 'left', ['type', 'X']);
    assert.equal(s.value, 'Cardaire xAces');
    assert.equal(s.caret, 10);
  });
  it('Apagar remove o caractere antes do cursor e não faz nada no início', () => {
    let s = run(osk.create('abcd'), 'left', 'left', 'back');
    assert.equal(s.value, 'acd');
    assert.equal(s.caret, 1);
    s = run(s, 'left', 'back');
    assert.equal(s.value, 'acd');
    assert.equal(s.caret, 0);
  });
  it('Limpar zera texto e cursor', () => {
    const s = run(osk.create('abc'), 'clear');
    assert.deepEqual([s.value, s.caret], ['', 0]);
  });
  it('respeita o máximo de caracteres', () => {
    const s = run(osk.create('x'.repeat(osk.MAX)), ['type', 'y']);
    assert.equal(s.value.length, osk.MAX);
  });
  it('set troca o texto (sugestão) e põe o cursor no fim', () => {
    const s = run(osk.create('a.b'), 'left', ['set', 'Cardaire Eternal Aces']);
    assert.deepEqual([s.value, s.caret], ['Cardaire Eternal Aces', 21]);
  });
});

describe('teclado na tela: maiúsculas', () => {
  it('campo vazio começa em maiúscula e depois volta ao minúsculo', () => {
    let s = osk.create('');
    assert.equal(osk.upper(s), true);
    s = run(s, ['type', 'C'], ['type', 'A']);
    assert.equal(s.value, 'Ca');
    assert.equal(osk.upper(s), false);
  });
  it('depois de espaço só sobe se não há texto antes', () => {
    assert.equal(osk.upper(run(osk.create(''), 'space')), true);
    assert.equal(osk.upper(run(osk.create('abc'), 'space')), false);
  });
  it('Maiúsculas trava e destrava', () => {
    let s = run(osk.create('abc'), 'shift');
    assert.equal(osk.upper(s), true);
    s = run(s, ['type', 'd'], ['type', 'e']);
    assert.equal(s.value, 'abcDE');
    s = run(s, 'shift', ['type', 'F']);
    assert.equal(s.value, 'abcDEf');
  });
  it('desligar no campo vazio vence a maiúscula automática', () => {
    const s = run(osk.create(''), 'shift', ['type', 'A']);
    assert.equal(s.value, 'a');
  });
  it('não mexe em número e pontuação', () => {
    const s = run(osk.create('x'), 'shift', ['type', '1'], ['type', '.'], ['type', 'ç']);
    assert.equal(s.value, 'x1.Ç');
  });
  it('contador no singular e no plural', () => {
    assert.equal(osk.count(1), '1 caractere');
    assert.equal(osk.count(36), '36 caracteres');
  });
});

describe('proporção da prévia', () => {
  it('nomeia as comuns e mostra as outras em decimal', () => {
    assert.equal(ratio(1920, 1080), '16:9');
    assert.equal(ratio(600, 900), '2:3');
    assert.equal(ratio(512, 512), '1:1');
    assert.equal(ratio(1000, 300), '3,33:1');
    assert.equal(ratio(0, 0), '');
  });
});

describe('teclado físico no teclado na tela', () => {
  it('keyOp: caractere imprimível insere como veio, sem olhar o Shift', () => {
    assert.deepEqual(osk.keyOp('a'), ['insert', 'a']);
    assert.deepEqual(osk.keyOp('A'), ['insert', 'A']);
    assert.deepEqual(osk.keyOp('!'), ['insert', '!']);
    assert.deepEqual(osk.keyOp(' '), ['insert', ' ']);
    assert.deepEqual(osk.keyOp('ç'), ['insert', 'ç']);
    assert.deepEqual(osk.keyOp('@', { ctrl: true, alt: true }), ['insert', '@']); // AltGr
  });
  it('keyOp: edição, cursor e Enter; Esc, setas verticais e atalhos seguem para a navegação', () => {
    assert.deepEqual(osk.keyOp('Backspace'), ['back']);
    assert.deepEqual(osk.keyOp('Delete'), ['del']);
    assert.deepEqual(osk.keyOp('ArrowLeft'), ['left']);
    assert.deepEqual(osk.keyOp('ArrowRight'), ['right']);
    assert.deepEqual(osk.keyOp('Home'), ['home']);
    assert.deepEqual(osk.keyOp('End'), ['end']);
    assert.deepEqual(osk.keyOp('Enter'), ['submit']);
    for (const k of ['Escape', 'ArrowUp', 'ArrowDown', 'F11', 'Tab', 'Shift', 'Dead']) assert.equal(osk.keyOp(k), null, k);
    assert.equal(osk.keyOp('g', { ctrl: true }), null);
  });
  it('insert respeita o caractere digitado mesmo com maiúscula automática', () => {
    const s = run(osk.create(''), ['insert', 'h'], ['insert', 'K']);
    assert.equal(s.value, 'hK');
    assert.equal(s.caret, 2);
  });
  it('Delete apaga o caractere depois do cursor e não faz nada no fim', () => {
    let s = run(osk.create('abc'), 'home', 'del');
    assert.equal(s.value, 'bc');
    assert.equal(s.caret, 0);
    s = run(osk.create('abc'), 'del');
    assert.equal(s.value, 'abc');
  });
  it('insert respeita o limite de caracteres', () => {
    const s = osk.create('x'.repeat(osk.MAX));
    assert.equal(osk.apply(s, 'insert', 'y'), s);
  });
});
