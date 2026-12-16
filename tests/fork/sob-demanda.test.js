'use strict';
// [FORK] Boot em estágios, fatia 3 (docs/BOOT-ESTAGIOS-ANALISE.md): gerenciador criado no primeiro uso.

const test = require('node:test');
const assert = require('node:assert/strict');
const { sobDemanda, vivo, aoCriar, aquecer } = require('../../main/fork/util/sob-demanda');

test('só cria no primeiro acesso e repassa tudo ao objeto real', () => {
  let n = 0;
  const x = sobDemanda('t1', () => { n++; return { a: 1, soma(b) { return this.a + b; } }; });
  assert.equal(n, 0);
  assert.equal(vivo(x), false);
  assert.ok(x); // continua verdadeiro, como o objeto de antes
  assert.equal(x.soma(2), 3);
  x.a = 5;
  assert.equal(x.soma(2), 7);
  assert.equal(n, 1);
  assert.equal(vivo(x), true);
  assert.deepEqual(Object.keys(x).sort(), ['a', 'soma']);
});

test('vivo: objeto comum existe, nulo não', () => {
  assert.equal(vivo({}), true);
  assert.equal(vivo(null), false);
});

test('aoCriar embrulha na criação e recusa depois de criado', () => {
  const x = sobDemanda('t2', () => ({ f: () => 1 }));
  assert.equal(aoCriar(x, real => { const f = real.f; real.f = () => f() + 10; }), true);
  assert.equal(x.f(), 11);
  assert.equal(aoCriar(x, () => {}), false);
});

test('aquecer cria os pendentes e pula os já criados', async () => {
  let a = 0, b = 0;
  const x = sobDemanda('t3', () => { a++; return {}; });
  const y = sobDemanda('t4', () => { b++; return { k: 1 }; });
  void y.k;
  await aquecer();
  assert.equal(a, 1);
  assert.equal(b, 1);
  assert.equal(vivo(x), true);
});

test('fábrica que falha guarda o erro e não é refeita', () => {
  let n = 0;
  const x = sobDemanda('t5', () => { n++; throw new Error('sem disco'); });
  assert.throws(() => x.qualquer, /sem disco/);
  assert.throws(() => x.qualquer, /sem disco/);
  assert.equal(n, 1);
  assert.equal(vivo(x), false);
});

test('fábrica que toca o próprio gerenciador dá erro claro, sem recursão', () => {
  let x = null;
  x = sobDemanda('t6', () => { void x.algo; return {}; });
  assert.throws(() => x.algo, /tocou o próprio gerenciador/);
});
