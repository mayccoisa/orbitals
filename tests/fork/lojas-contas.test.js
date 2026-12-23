'use strict';
// IMPORTAR-LOJAS-PLAN, fatias 3 e 4: conta da Epic e da GOG com a rede falsa. O que precisa valer: token cifrado e fora
// da tela, uma conta por perfil, lista mantida sem rede ou com a sessão vencida, e Instalar só do que é da conta.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLojasContas } = require('../../main/fork/lojas-contas');
const epic = require('../../main/fork/lojas/epic');
const gog = require('../../main/fork/lojas/gog');

const COD = 'a'.repeat(32);
const cofre = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from([...Buffer.from(s)].map(b => b ^ 90)), decryptString: b => Buffer.from([...b].map(x => x ^ 90)).toString() };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status });

// Epic e GOG falsas. r.token / r.lib trocam a resposta no meio do teste.
function rede() {
  const r = { pedidos: [], token: null, lib: null, conta: 'conta1' };
  let n = 0;
  r.fetchFn = async (url, o) => {
    r.pedidos.push(url);
    if (url.includes('/oauth/token')) return r.token ? r.token() : json({ access_token: 'ACESSO' + ++n, refresh_token: 'RENOVA' + n, expires_at: new Date(Date.now() + 8 * 36e5).toISOString(), account_id: r.conta, displayName: 'Jogadora' });
    if (url.includes('/library/api/public/items')) {
      if (r.lib) return r.lib(o);
      return url.includes('cursor=') ? json({ records: [{ namespace: 'ns2', catalogItemId: 'it2', appName: 'Zebra' }, { namespace: 'ns3', catalogItemId: 'it3', appName: 'Extra' }, { namespace: 'ue', catalogItemId: 'it9', appName: 'UE_5' }] })
        : json({ records: [{ namespace: 'ns1', catalogItemId: 'it1', appName: 'Fortuna' }], responseMetadata: { nextCursor: 'pag2' } });
    }
    if (url.includes('/catalog/')) {
      const id = /id=(\w+)/.exec(url)[1], cats = [{ path: 'games' }, { path: 'applications' }];
      return json({ [id]: { it1: { title: 'Fortuna', categories: cats, keyImages: [{ type: 'DieselGameBoxTall', url: 'https://cdn1.epicgames.com/f.jpg' }] },
        it2: { title: 'A Zebra', categories: cats, keyImages: [{ type: 'DieselGameBoxTall', url: 'https://malvado.example/x.jpg' }] },
        it3: { title: 'Trajes', categories: [{ path: 'addons' }, { path: 'games' }] } }[id] });
    }
    if (url.includes('/playtime/')) return json([{ artifactId: 'Fortuna', totalTime: 7200 }]);
    if (url.startsWith('https://auth.gog.com/token')) return json({ access_token: 'GA', refresh_token: 'GR', expires_in: 3600, user_id: '55' });
    if (url.includes('userData.json')) return json({ username: 'gogueira' });
    if (url.includes('getFilteredProducts')) return r.gogLogin ? new Response(null, { status: 302, headers: { location: '/login' } }) : json({ totalPages: 1, products: [{ id: 123, title: 'Bruxo', isGame: true, worksOn: { Windows: true } }, { id: 9, title: 'Filme', isGame: false }] });
    if (url.includes('gamesdb.gog.com')) return json({ game: { vertical_cover: { url_format: 'https://images.gog.com/abc{formatter}.{ext}?namespace=gamesdb' } } });
    throw new Error('endereço inesperado ' + url);
  };
  return r;
}
function monta(extra = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-lojas-'));
  const r = rede(), st = { perfil: 'p1', abertos: [], logs: [], hora: Date.now(), avisos: [] };
  const cria = () => createLojasContas({ dataDir, safeStorage: cofre, fetchFn: r.fetchFn, now: () => st.hora, profileId: () => st.perfil, abrirLogin: async l => (l.id === 'gog' ? 'g'.repeat(30) : COD),
    openExternal: async u => { st.abertos.push(u); }, log: (...a) => st.logs.push(a.join(' ')), onChanged: e => st.avisos.push(e), ...extra });
  test.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  return { m: cria(), cria, r, st, dataDir };
}

test('Epic: entrar traz os jogos das duas páginas, sem DLC nem motor, com horas e só capa da própria Epic', async () => {
  const { m } = monta();
  const r = await m.login('epic');
  assert.deepStrictEqual(r, { ok: true, count: 2, lista: true });
  const e = await m.estado();
  assert.deepStrictEqual(e.owned.epic.map(g => [g.gameId, g.title, g.minutes]), [['epic-zebra', 'A Zebra', 0], ['epic-fortuna', 'Fortuna', 120]]);
  assert.match(e.owned.epic[1].coverUrl, /^https:\/\/cdn1\.epicgames\.com\/f\.jpg\?/);
  assert.strictEqual(e.owned.epic[0].coverUrl, '', 'capa de outro site não entra');
  assert.strictEqual(e.stores.epic.user, 'Jogadora');
});

test('GOG: entra no mesmo molde, com capa vertical, e filme não vira jogo', async () => {
  const { m } = monta();
  await m.login('gog');
  const e = await m.estado();
  assert.deepStrictEqual(e.owned.gog, [{ gameId: 'gog-123', title: 'Bruxo', minutes: 0, coverUrl: 'https://images.gog.com/abc_glx_vertical_cover.webp?namespace=gamesdb' }]);
  assert.strictEqual(e.stores.gog.user, 'gogueira');
});

test('token: cifrado no disco, fora do estado que vai para a tela e fora do log', async () => {
  const { m, r, st, dataDir } = monta();
  await m.login('epic');
  r.lib = () => json({}, 500);
  await m.atualizar('epic');
  const disco = fs.readdirSync(dataDir).map(f => fs.readFileSync(path.join(dataDir, f), 'latin1')).join('\n');
  for (const [onde, texto] of [['disco', disco], ['tela', JSON.stringify([st.avisos, await m.estado()])], ['log', st.logs.join('\n')]]) assert.doesNotMatch(texto, /ACESSO|RENOVA|aaaaaaaa/, onde);
});

test('sem a cifra do Windows: não abre login e não grava nada', async () => {
  let abriu = 0;
  const { m, dataDir } = monta({ safeStorage: { isEncryptionAvailable: () => false }, abrirLogin: async () => { abriu++; return COD; } });
  assert.deepStrictEqual(await m.login('epic'), { ok: false, code: 'sem-cifra' });
  assert.strictEqual(abriu, 0);
  assert.deepStrictEqual(fs.readdirSync(dataDir), []);
});

test('conta é por perfil do Orbitals (D11), e continua lá depois de reabrir o app', async () => {
  const { m, cria, st } = monta();
  await m.login('epic');
  st.perfil = 'p2';
  assert.strictEqual((await m.estado()).stores.epic.connected, false);
  assert.deepStrictEqual((await m.estado()).owned.epic, []);
  st.perfil = 'p1';
  const e = await cria().estado();
  assert.strictEqual(e.stores.epic.connected, true);
  assert.strictEqual(e.owned.epic.length, 2);
});

test('cache do dia (D8): a segunda abertura não vai à rede; no dia seguinte vai, e a ficha conhecida não é pedida de novo', async () => {
  const { m, r, st } = monta();
  await m.login('epic');
  r.pedidos.length = 0;
  await m.conferir();
  assert.strictEqual(r.pedidos.length, 0);
  st.hora += 26 * 36e5;
  await m.conferir();
  assert.ok(r.pedidos.some(u => u.includes('/items')));
  assert.ok(!r.pedidos.some(u => u.includes('/catalog/')));
});

test('sessão vencida (D12): avisa, mantém a última lista e entrar de novo resolve', async () => {
  const { m, r, st } = monta();
  await m.login('epic');
  st.hora += 26 * 36e5;
  r.token = () => json({ errorCode: 'invalid_refresh' }, 400);
  assert.strictEqual((await m.atualizar('epic')).code, 'expirou');
  let e = await m.estado();
  assert.deepStrictEqual([e.stores.epic.connected, e.stores.epic.expired, e.owned.epic.length], [true, true, 2]);
  r.pedidos.length = 0;
  await m.conferir();
  assert.strictEqual(r.pedidos.length, 0, 'vencida não insiste sozinha');
  r.token = null; st.hora = Date.now();
  await m.login('epic');
  e = await m.estado();
  assert.strictEqual(e.stores.epic.expired, false);
});

test('GOG que manda para a página de login conta como sessão vencida, não como falha de rede', async () => {
  const { m, r } = monta();
  await m.login('gog');
  r.gogLogin = true;
  assert.strictEqual((await m.atualizar('gog')).code, 'expirou');
});

test('sem rede: não derruba a conta nem a lista, e a outra loja segue', async () => {
  const { m, r } = monta();
  await m.login('epic'); await m.login('gog');
  r.lib = () => { throw new Error('sem rede'); };
  assert.strictEqual((await m.atualizar('epic')).code, 'rede');
  const e = await m.estado();
  assert.deepStrictEqual([e.stores.epic.expired, e.stores.epic.error, e.owned.epic.length], [false, 'rede', 2]);
  assert.strictEqual((await m.atualizar('gog')).ok, true);
});

test('Desconectar (D13): some a sessão e a lista; se havia atualização no meio, ela não traz de volta', async () => {
  const { m, r, dataDir } = monta();
  await m.login('epic');
  let solta;
  r.lib = () => new Promise(ok => { solta = () => ok(json({ records: [{ namespace: 'ns1', catalogItemId: 'it1', appName: 'Fortuna' }] })); });
  const meio = m.atualizar('epic');
  while (!solta) await new Promise(ok => setImmediate(ok));
  await m.desconectar('epic');
  solta();
  assert.strictEqual((await meio).code, 'cancelado');
  const e = await m.estado();
  assert.deepStrictEqual([e.stores.epic.connected, e.owned.epic.length], [false, 0]);
  assert.doesNotMatch(fs.readFileSync(path.join(dataDir, 'lojas-contas.json'), 'utf8'), /enc/);
});

test('outra conta da Epic no mesmo perfil: a lista da conta anterior não fica', async () => {
  const { m, r } = monta();
  await m.login('epic');
  r.conta = 'conta2'; r.lib = () => json({}, 500);
  assert.deepStrictEqual(await m.login('epic'), { ok: true, count: 0, lista: false });
  assert.strictEqual((await m.estado()).owned.epic.length, 0);
});

test('Instalar: só jogo da conta, com o endereço montado aqui; sem o launcher, diz qual falta', async () => {
  const { m, st } = monta();
  await m.login('epic'); await m.login('gog');
  assert.deepStrictEqual(await m.instalar('epic-fortuna'), { ok: true, store: 'epic' });
  assert.deepStrictEqual(await m.instalar('gog-123'), { ok: true, store: 'gog' });
  assert.deepStrictEqual(st.abertos, ['com.epicgames.launcher://apps/ns1%3Ait1%3AFortuna?action=install', 'goggalaxy://openGameView/123']);
  for (const x of ['epic-outro', 'https://malvado.example', 'steam-10', undefined]) assert.deepStrictEqual(await m.instalar(x), { ok: false, code: 'jogo' });
  assert.strictEqual(st.abertos.length, 2);
  const sem = monta({ temProtocolo: () => false });
  await sem.m.login('gog');
  assert.deepStrictEqual(await sem.m.instalar('gog-123'), { ok: false, code: 'sem-app', store: 'gog' });
});

test('loja desligada em Lojas de PC não manda os jogos da conta para a Biblioteca', async () => {
  const { m } = monta({ enabled: id => id !== 'epic' });
  await m.login('epic');
  const e = await m.estado();
  assert.deepStrictEqual([e.stores.epic.count, e.owned.epic.length], [2, 0]);
});

test('loja que não existe é recusada, inclusive nome herdado de objeto', async () => {
  const { m } = monta();
  for (const x of ['steam', '__proto__', 'constructor', '']) await assert.rejects(async () => m.login(x), /Loja desconhecida/);
});

test('código do login só vale na página de volta da própria loja', () => {
  const corpo = JSON.stringify({ authorizationCode: COD });
  assert.strictEqual(epic.codigo('https://www.epicgames.com/id/api/redirect?clientId=x', corpo), COD);
  assert.strictEqual(epic.codigo('https://www.epicgames.com.malvado.example/id/api/redirect', corpo), '');
  assert.strictEqual(epic.codigo('https://www.epicgames.com/id/login', corpo), '');
  const g = 'g'.repeat(30);
  assert.strictEqual(gog.codigo('https://embed.gog.com/on_login_success?origin=client&code=' + g), g);
  assert.strictEqual(gog.codigo('https://malvado.example/on_login_success?code=' + g), '');
});
