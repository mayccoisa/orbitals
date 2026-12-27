'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ensureWasapiHelper, startWasapiLoopback } = require('../../main/fork/wasapi-loopback.js');

test('wasapi-loopback: exporta ensureWasapiHelper e startWasapiLoopback', () => {
  assert.equal(typeof ensureWasapiHelper, 'function');
  assert.equal(typeof startWasapiLoopback, 'function');
});
