'use strict';
// Bug do dono em 25/12/2026: o Leafy Corner aparecia 26/26 fora do jogo e 25/26 dentro. O catálogo tinha dois registros do
// mesmo jogo (o importado, parado em 25, e o da Steam, com 26) e cada tela escolhia um.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createAchievementsManager } = require('../../main/fork/achievements');

const conquistas = (total, ganhas) => Array.from({ length: total }, (_, i) => ({ id: 'A' + i, name: 'Conquista ' + i, unlocked: i < ganhas, unlockedAt: i < ganhas ? 1787705287000 + i : null, rarity: 50 }));
const reg = (provider, n, title, total, ganhas, mais = {}) => ({ key: `${provider}:${n}`, provider, providerGameId: String(n), title, total, updatedAt: 1, achievements: conquistas(total, ganhas), ...mais });

async function criar(t, games, shelves, op = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orb-ach-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'achievements.json'), JSON.stringify({ version: 1, games }));
  return createAchievementsManager({ dataDir: dir, getShelves: () => shelves, ...op });
}
const PC = games => [{ id: 'pc', games }];

for (const [nome, vira] of [['importado primeiro', x => x], ['Steam primeiro', x => [...x].reverse()]]) {
  test(`o mesmo jogo na Steam e no histórico importado dá a mesma contagem em toda tela (${nome})`, async t => {
    const games = vira([reg('Local', 3558600, 'Folhas da Esquina', 26, 25), reg('Steam', 3558600, 'Folhas da Esquina', 26, 26, { libraryId: 'pc:steam-3558600' })]);
    const m = await criar(t, games, PC([{ id: 'pc:steam-3558600', appid: '3558600', source: 'steam', title: 'Folhas da Esquina' }]));
    const pagina = await m.game('pc:steam-3558600'), mapa = await m.summaryMap(), lista = await m.list();
    assert.equal(lista.items.length, 1);
    const todas = { lista: lista.items[0], pagina, id: mapa.byId['pc:steam-3558600'], app: mapa.byAppId['3558600'], titulo: Object.values(mapa.byTitle)[0] };
    for (const [onde, x] of Object.entries(todas)) assert.equal(`${x.earned}/${x.total}`, '26/26', onde);
    assert.equal(pagina.tiers.platinum, 1);
  });
}

test('empate de conquistas ganhas fica com o registro da Steam, que tem a lista inteira', async t => {
  const m = await criar(t, [reg('Local', 206, 'Bola e Poço', 63, 38), reg('Steam', 206, 'Bola e Poço', 82, 38)], PC([{ id: 'pc:steam-206', appid: '206', source: 'steam', title: 'Bola e Poço' }]));
  assert.equal((await m.game('pc:steam-206')).total, 82);
  assert.deepEqual((await m.summaryMap()).byId['pc:steam-206'], { earned: 38, total: 82 });
});

test('jogo sem par continua achado pelo vínculo, pelo título com arte e pela loja', async t => {
  const m = await criar(t, [reg('GOG', 77, 'Outra Loja', 4, 1), reg('Local', 5, 'Só no Título', 3, 2), reg('Xbox', 9, 'Com Vínculo', 2, 1, { libraryId: 'local:abc' })], [
    { id: 'local', games: [{ id: 'local:sem-arte', title: 'Só no Título' }, { id: 'local:abc', title: 'Nome diferente' }] },
    { id: 'pc', games: [{ id: 'gog-77', source: 'gog', title: 'Outra' }, { id: 'pc:com-arte', title: 'só no título', art: { front: 'x' } }] }]);
  assert.equal((await m.game('gog-77')).title, 'Outra Loja');
  assert.equal((await m.game('local:abc')).title, 'Com Vínculo');
  assert.equal((await m.game('pc:com-arte')).title, 'Só no Título');
  assert.equal(await m.game('local:sem-arte'), null);
  assert.deepEqual(Object.keys((await m.summaryMap()).byId).sort(), ['gog-77', 'local:abc', 'pc:com-arte']);
});

// Revisão da 1.41.0: o registro ligado só pelo título não pode tomar o lugar do que é do próprio jogo
for (const [nome, vira] of [['emulador primeiro', x => x], ['Steam primeiro', x => [...x].reverse()]]) {
  test(`jogo de PS3 com o mesmo nome de um da Steam fica com as conquistas dele (${nome})`, async t => {
    const estante = [{ id: 'ps3', games: [{ id: 'ps3:almas', title: 'Almas Escuras' }, { id: 'ps3:zerado', title: 'Zerado' }] }];
    const m = await criar(t, vira([reg('RPCS3', 'BLUS1', 'Almas Escuras', 41, 5, { libraryId: 'ps3:almas' }), reg('Steam', 211420, 'Almas Escuras', 41, 30),
      reg('RPCS3', 'BLUS2', 'Zerado', 41, 0, { libraryId: 'ps3:zerado' }), reg('Steam', 5, 'Zerado', 0, 0)]), estante);
    const g = await m.game('ps3:almas'), z = await m.game('ps3:zerado'), mapa = await m.summaryMap();
    assert.equal(`${g.provider} ${g.earned}/${g.total}`, 'RPCS3 5/41');
    assert.equal(`${z.provider} ${z.earned}/${z.total}`, 'RPCS3 0/41');
    assert.deepEqual(mapa.byId, { 'ps3:almas': { earned: 5, total: 41 }, 'ps3:zerado': { earned: 0, total: 41 } });
  });
}

test('registro da Steam ainda sem lista não esconde o importado que tem', async t => {
  const m = await criar(t, [reg('Steam', 7, 'Vazio na Steam', 0, 0), reg('Local', 7, 'Vazio na Steam', 12, 0)], PC([{ id: 'pc:steam-7', appid: '7', source: 'steam', title: 'Vazio na Steam' }]));
  assert.equal((await m.game('pc:steam-7')).total, 12);
  assert.deepEqual((await m.summaryMap()).byId['pc:steam-7'], { earned: 0, total: 12 });
});

test('casar o catálogo com a Biblioteca lê cada jogo da Biblioteca uma vez, não uma por registro', async t => {
  let lidos = 0;
  const N = 400;
  const jogos = Array.from({ length: N }, (_, i) => ({ id: 'pc:x' + i, source: 'pc', get title() { lidos++; return 'Jogo ' + i; } }));
  const m = await criar(t, Array.from({ length: N }, (_, i) => reg('Xbox', i, 'Jogo ' + i, 2, 1)), PC(jogos));
  const mapa = await m.summaryMap();
  assert.equal(Object.keys(mapa.byId).length, N);
  assert.ok(lidos <= N * 4, `leu ${lidos} títulos para ${N} jogos`);
});

test('sessão: o vigia segue a Steam mesmo quando o histórico importado tem mais conquistas', async t => {
  const avisos = [];
  const m = await criar(t, [reg('Local', 2114740, 'Dois Sinos', 60, 1), reg('Steam', 2114740, 'Dois Sinos', 60, 0)], PC([{ id: 'pc:dois-sinos', title: 'Dois Sinos' }]),
    { diagnostics: { warn: (codigo, d) => avisos.push(codigo + ' ' + d.provider), info() {}, error() {} } });
  await m.startSession('pc:dois-sinos'); m.stop();
  assert.deepEqual(avisos.filter(x => /no_steam_game/.test(x)), []);
});
