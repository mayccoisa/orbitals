'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('performance: trace soma avaliações completas do renderer em microssegundos', async () => {
  const { resumirTrace } = await import('../../scripts/perf/trace.mjs');
  const evento = (url, dur, ph = 'X') => ({ name: 'EvaluateScript', ph, dur, args: { data: { url } } });
  const resumo = resumirTrace(JSON.stringify({ traceEvents: [
    evento('file:///app/renderer/app.js', 12000), evento('file:///app/renderer/app.js', 8000),
    evento('C:\\app\\renderer\\fork\\theme\\console.js', 5000),
    evento('file:///app/main.js', 900000), evento('file:///app/renderer/app.js', 500000, 'B')
  ] }));
  assert.equal(resumo.total, 25);
  assert.deepEqual(resumo.maiores, ['app.js 20 ms', 'fork/theme/console.js 5 ms']);
});

test('performance: trace incompleto ou sem avaliações nunca vira aprovação de zero ms', async () => {
  const { resumirTrace } = await import('../../scripts/perf/trace.mjs');
  assert.throws(() => resumirTrace('{"traceEvents":['));
  assert.throws(() => resumirTrace('{}'), /lista de eventos/);
  assert.throws(() => resumirTrace('{"traceEvents":[]}'), /Nenhuma avaliação/);
});
