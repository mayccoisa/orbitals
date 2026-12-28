'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDownloadPowerLease } = require('../../main/fork/download-power');

test('download-power: mantém PC acordado enquanto qualquer fonte baixa e libera ao terminar', () => {
  let seq = 10;
  const started = new Set();
  const blocker = {
    start: mode => { assert.equal(mode, 'prevent-app-suspension'); const id = ++seq; started.add(id); return id; },
    stop: id => { started.delete(id); },
    isStarted: id => started.has(id)
  };
  const lease = createDownloadPowerLease({ powerSaveBlocker: blocker });
  assert.equal(lease.isActive(), false);

  lease.setBusy('steam', true);
  assert.equal(lease.isActive(), true);
  assert.equal(started.size, 1);

  // Segunda fonte simultânea reaproveita o mesmo bloqueio
  lease.setBusy('recomp', true);
  assert.equal(started.size, 1);
  assert.deepEqual(lease.sources().sort(), ['recomp', 'steam']);

  // Terminar só uma mantém acordado
  lease.setBusy('steam', false);
  assert.equal(lease.isActive(), true);
  assert.equal(started.size, 1);

  // Terminar a última libera o Windows
  lease.setBusy('recomp', false);
  assert.equal(lease.isActive(), false);
  assert.equal(started.size, 0);

  // dispose também limpa
  lease.setBusy('fan', true);
  assert.equal(started.size, 1);
  lease.dispose();
  assert.equal(started.size, 0);
  assert.equal(lease.isActive(), false);
});
