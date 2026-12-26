'use strict';
// A Biblioteca não pode perguntar ao disco capa por capa na thread principal: isso parava a tela a cada varredura.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { coverIndex } = require('../../main/fork/capas-em-pasta');
const { createPcScan } = require('../../main/fork/pc-scan');
const pccovers = require('../../main/pccovers');
const steam = require('../../main/steam');

const pasta = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-capas-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
const grava = (...p) => { const f = path.join(...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); return f; };
/** Conta as leituras síncronas feitas enquanto `fn` roda nesta thread. */
async function sincronas(t, fn) {
  let n = 0; const antes = {};
  for (const m of ['statSync', 'readdirSync', 'readFileSync', 'existsSync']) { antes[m] = fs[m]; fs[m] = (...a) => { n++; return antes[m].apply(fs, a); }; }
  try { return [await fn(), n]; } finally { Object.assign(fs, antes); }
}

test('a resposta de cada capa é a mesma do upstream, sem nenhuma leitura que pare a tela', async t => {
  const dataDir = pasta(t); pccovers.init({ dataDir, log: () => {} });
  grava(dataDir, 'pc-covers', 'steam-10.png'); grava(dataDir, 'pc-covers', 'steam-20.webp'); grava(dataDir, 'pc-covers', 'steam-20.jpg');
  fs.mkdirSync(path.join(dataDir, 'pc-covers', 'pasta.jpg')); const hero = grava(dataDir, 'steam-art', '10_hero.jpg'); grava(dataDir, 'steam-art', '10.missing');
  const ids = ['steam-10', 'STEAM-20', 'steam-30', 'pasta', '', null], certo = ids.map(pccovers.cover);
  const [r, n] = await sincronas(t, async () => { const c = await coverIndex({ dataDir, pccovers, steamart: {} }); return { capas: ids.map(c.cover), a: c.local('10'), b: c.local(20) }; });
  assert.deepEqual(r.capas, certo); assert.ok(certo[0] && certo[1].endsWith('.jpg') && !certo[3]);
  assert.deepEqual([r.a, r.b], [{ front: null, hero }, { front: null, hero: null }]);
  assert.equal(n, 0);
});

test('sem as pastas não há capa; pasta que não deixa ler volta a conferir uma a uma', async t => {
  const dataDir = pasta(t), c = await coverIndex({ dataDir, pccovers, steamart: {} });
  assert.equal(c.cover('steam-10'), null);
  grava(dataDir, 'pc-covers'); // um arquivo no lugar da pasta
  const local = () => 'l', cover = () => 'c', avisos = [];
  const d = await coverIndex({ dataDir, pccovers: { cover }, steamart: { local }, log: (...a) => avisos.push(a.join(' ')) });
  assert.deepEqual([d.cover, d.local, avisos.length], [cover, local, 1]);
});

/** Uma pasta da Steam com dois jogos, um deles com capa. */
function steamFalsa(t) {
  const raiz = pasta(t); fs.mkdirSync(path.join(raiz, 'userdata'));
  for (const [id, nome] of [['10', 'Zelda'], ['20', 'Abzu']]) {
    fs.mkdirSync(path.join(raiz, 'steamapps', 'common', nome), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'steamapps', `appmanifest_${id}.acf`), `"AppState"\n{\n"appid" "${id}"\n"name" "${nome}"\n"StateFlags" "4"\n"installdir" "${nome}"\n"SizeOnDisk" "5"\n}\n`);
  }
  grava(raiz, 'appcache', 'librarycache', '10', 'abc', 'library_600x900.jpg');
  return raiz;
}

test('os jogos da Steam vêm iguais lendo na outra thread, e a contagem só entra no registro quando muda', async t => {
  const raiz = steamFalsa(t), avisos = [], log = (...a) => avisos.push(a.join(' ')), s = createPcScan({ dataDir: raiz, log });
  const direto = await steam.scanSteamSafe(raiz, {}), fora = await steam.scanSteamSafe(raiz, { log, scan: s.steam });
  assert.deepEqual(direto.map(g => g.title), ['Abzu', 'Zelda']); assert.deepEqual(fora, direto);
  await steam.scanSteamSafe(raiz, { log, scan: s.steam });
  assert.equal(avisos.filter(a => /2 games/.test(a)).length, 1, avisos.join('\n'));
});

test('se a thread falhar, a Steam é lida do jeito antigo em vez de sumir da Biblioteca', async t => {
  const raiz = steamFalsa(t), s = createPcScan({ dataDir: raiz, file: grava(raiz, 'quebrada.js') });
  assert.equal(await s.steam(raiz, {}), null);
  assert.equal((await steam.scanSteamSafe(raiz, { scan: s.steam })).length, 2);
});

test('disco da Steam preso: vale a última lista boa, nunca a leitura que para a tela', async t => {
  const raiz = steamFalsa(t), marca = path.join(raiz, 'presa'), real = path.join(__dirname, '../../main/fork/pc-scan-worker.js');
  const file = path.join(raiz, 'as-vezes.js'); fs.writeFileSync(file, `if (!require('fs').existsSync(${JSON.stringify(marca)})) require(${JSON.stringify(real)}); else setInterval(() => {}, 1000);`);
  const novo = () => createPcScan({ dataDir: raiz, file, limitMs: 1500 }), s = novo();
  assert.equal((await steam.scanSteamSafe(raiz, { scan: s.steam })).length, 2);
  fs.writeFileSync(marca, 'x');
  const [a, b] = await Promise.all([steam.scanSteamSafe(raiz, { scan: s.steam }), steam.scanSteamSafe(raiz, { scan: novo().steam })]);
  assert.equal(a.length, 2); assert.deepEqual(b, [], 'sem lista anterior, fica vazia até o disco responder');
});

test('a arte das plataformas sai de uma leitura só da pasta', async t => {
  const meta = require('../../main/fork/platform-meta'), dir = pasta(t); meta.init(dir); grava(dir, 'platform-art', 'gc-card.png'); grava(dir, 'platform-art', 'gc-bg.JPG');
  const conta = fs.statSync; let n = 0; fs.statSync = (...a) => { n++; return conta.apply(fs, a); };
  const r = await meta.getAll().finally(() => { fs.statSync = conta; });
  assert.match(r.meta.gc.cardArt, /gc-card\.png\?v=\d+$/); assert.match(r.meta.gc.bgArt, /gc-bg\.JPG\?v=\d+$/); assert.equal(r.meta.gc.hardwareArt, null);
  assert.equal(n, 0);
});
