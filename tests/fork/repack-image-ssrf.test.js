'use strict';
// [FORK] R2 da revisão da 1.28.0: a capa do Repack Hub baixa URL que vem de página de terceiro. O filtro só olhava o texto
// do hostname: IPv6 entre colchetes ([fd00::1]) passava, e um nome público que resolvia para 127.0.0.1 (ou que
// redirecionava para um) também. Agora o hostname perde os colchetes antes de comparar e o lookup recusa o endereço
// privado já resolvido, em cada salto.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const rh = require(path.join(__dirname, '..', '..', 'main/fork/repack-hub.js'));

test('isSafePublicImageUrl tira os colchetes do IPv6 e recusa loopback, privado e link-local', () => {
  for (const u of ['http://[::1]/a.png', 'http://[fd00::1]/a.png', 'http://[fc00::5]/a.png', 'http://[fe80::1]/a.png',
    'http://[::ffff:127.0.0.1]/a.png', 'http://[::ffff:10.0.0.1]/a.png', 'http://[::]/a.png', 'http://127.0.0.1/a.png',
    'http://2130706433/a.png', 'http://169.254.169.254/latest', 'http://172.20.1.1/a.png', 'http://localhost./a.png']) {
    assert.equal(rh.isSafePublicImageUrl(u), false, u);
  }
  for (const u of ['https://[2606:4700::6810:84e5]/a.png', 'https://8.8.8.8/a.png', 'https://fdcdn.example.com/a.png', 'https://img.example.com/a.png']) {
    assert.equal(rh.isSafePublicImageUrl(u), true, u);
  }
});

test('o lookup da imagem recusa nome que resolve para endereço privado', async () => {
  assert.equal(typeof rh.makePublicLookup, 'function');
  const dnsFake = { 'pub.example': [{ address: '93.184.216.34', family: 4 }], 'evil.example': [{ address: '127.0.0.1', family: 4 }],
    'mix.example': [{ address: '93.184.216.34', family: 4 }, { address: '::1', family: 6 }] };
  const look = rh.makePublicLookup(async h => dnsFake[h] || []);
  const call = (h, o) => new Promise(res => look(h, o, (err, a, f) => res({ err, a, f })));
  assert.equal((await call('pub.example', {})).a, '93.184.216.34');
  assert.equal((await call('evil.example', {})).err.code, 'EPRIVATEADDR');
  assert.equal((await call('mix.example', { all: true })).err.code, 'EPRIVATEADDR');
});

test('fetchImageWithDoh usa o lookup que recusa privado (o mesmo em cada redirecionamento)', async () => {
  const look = rh.makePublicLookup(async () => [{ address: '127.0.0.1', family: 4 }]);
  await assert.rejects(rh.fetchImageWithDoh('http://pub.example/a.png', { lookup: look, timeoutMs: 3000 }), /não público|EPRIVATEADDR/);
  const src = require('node:fs').readFileSync(path.join(__dirname, '..', '..', 'main/fork/repack-hub.js'), 'utf8');
  const i = src.indexOf('async function fetchImageWithDoh('); const body = src.slice(i, src.indexOf('\n}', i));
  assert.ok(/for \(let hop = 0;/.test(body) && /isSafePublicImageUrl\(current\)/.test(body), 'cada salto passa pelo filtro');
  assert.ok(/lookup = publicLookup/.test(body) && !/lookupWithDoh/.test(body), 'o lookup padrão da imagem é o público');
});
