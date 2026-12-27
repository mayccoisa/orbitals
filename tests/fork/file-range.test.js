'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { parseRangeHeader, buildRangeResponse } = require('../../main/fork/file-range.js');

test('file-range: parseRangeHeader calcula trechos abertos, fechados, sufixo e rejeita inválidos', () => {
  assert.deepEqual(parseRangeHeader('bytes=0-', 1000), { invalid: false, start: 0, end: 999, length: 1000 });
  assert.deepEqual(parseRangeHeader('bytes=100-199', 1000), { invalid: false, start: 100, end: 199, length: 100 });
  assert.deepEqual(parseRangeHeader('bytes=900-5000', 1000), { invalid: false, start: 900, end: 999, length: 100 });
  assert.deepEqual(parseRangeHeader('bytes=-250', 1000), { invalid: false, start: 750, end: 999, length: 250 });

  assert.equal(parseRangeHeader('bytes=1000-', 1000).invalid, true);
  assert.equal(parseRangeHeader('bytes=500-400', 1000).invalid, true);
  assert.equal(parseRangeHeader('bytes=-', 1000).invalid, true);
  assert.equal(parseRangeHeader('items=0-10', 1000).invalid, true);
  assert.equal(parseRangeHeader('bytes=0-10', 0).invalid, true);
});

test('file-range: buildRangeResponse devolve 206 Partial Content com Content-Range e bytes exatos', async () => {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'orbitals-range-'));
  const file = path.join(tmp, 'clip.mp4');
  try {
    const payload = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    await fsp.writeFile(file, payload);
    const stat = await fsp.stat(file);

    const res = buildRangeResponse(file, stat, 'bytes=10-19', { 'Content-Type': 'video/mp4' });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get('accept-ranges'), 'bytes');
    assert.equal(res.headers.get('content-range'), `bytes 10-19/${payload.length}`);
    assert.equal(res.headers.get('content-length'), '10');
    assert.equal(res.headers.get('content-type'), 'video/mp4');
    assert.equal(await res.text(), 'ABCDEFGHIJ');

    // Range aberto (como o Chromium pede ao clicar na barra de progresso)
    const openRes = buildRangeResponse(file, stat, 'bytes=30-', { 'Content-Type': 'video/mp4' });
    assert.equal(openRes.status, 206);
    assert.equal(openRes.headers.get('content-range'), `bytes 30-35/${payload.length}`);
    assert.equal(await openRes.text(), 'UVWXYZ');

    // Range fora do tamanho -> 416
    const badRes = buildRangeResponse(file, stat, 'bytes=999-', { 'Content-Type': 'video/mp4' });
    assert.equal(badRes.status, 416);
    assert.equal(badRes.headers.get('content-range'), `bytes */${payload.length}`);
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
});

test('main.js: serveFile usa file-range para responder Range com 206', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main.js'), 'utf8');
  assert.ok(src.includes("require('./main/fork/file-range').buildRangeResponse"), 'main.js deve delegar Range para file-range.js');
});
