'use strict';
// [FORK] STEAM-CONTAS-NUVEM-PLAN, fatia 1: dois aparelhos de mentira, com o steam-downloads real, e um servidor de mentira.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSteamContaNuvem } = require('../../main/fork/steam-conta-nuvem');
const { createSteamDownloadsManager } = require('../../main/fork/steam-downloads');
const fsx = require('../../main/fork/util/fsx');
const { createHubSyncManager } = require('../../main/fork/hub-sync');
const { montar } = require('./apoio/pedidos');
const tabela = require('./apoio/pedidos-da-tela.json');
const LR = require('../../renderer/fork/util/lojas-rules.js');

const K1 = 'A'.repeat(32), K2 = 'B'.repeat(32), RUIM = 'F'.repeat(32);
const ID1 = '76561190000000001', ID2 = '76561190000000002', DETECTADO = '76561190000000007';
const passar = () => new Promise(ok => setTimeout(ok, 4));

// O contrato do orbitals-hub (worker/src/contaSteamDoAparelho.js), sem rede
function nuvem() {
  const n = { steamId: '', chave: '', em: '', ultima: 0, segurar: null, pedidos: [], fora: false, antigo: false, revogada: false };
  n.salvarEm = () => new Date(n.ultima = Math.max(Date.now(), n.ultima + 1)).toISOString();
  n.request = async (rota, { method, body }) => {
    const corpo = body ? JSON.parse(body.toString()) : null;
    n.pedidos.push({ method, rota, corpo });
    const r = await n.responder(method, corpo);
    if (n.segurar) await n.segurar(method, corpo); // a resposta demora: o que acontece no aparelho enquanto isso
    return r;
  };
  n.responder = async (method, corpo) => {
    if (n.fora) throw Object.assign(new Error('sem rede'), { code: 'ENOTFOUND' });
    const r = (status, d = {}) => ({ status, body: Buffer.from(JSON.stringify(d)) });
    if (n.antigo) return { status: 404, body: Buffer.from('não achei') };
    if (n.revogada) return r(401);
    if (method === 'DELETE') { n.chave = n.em = ''; return r(200); }
    if (method === 'GET') return r(200, { steamId: n.steamId, chave: n.chave, chaveEm: n.em });
    if ('base' in corpo && n.steamId && n.steamId !== corpo.base && n.steamId !== corpo.steamId) return r(409, { steamId: n.steamId });
    if (corpo.chave === RUIM) return r(422);
    if (corpo.chave) { n.chave = corpo.chave; n.em = n.salvarEm(); }
    if (corpo.steamId) n.steamId = corpo.steamId;
    return r(200, { ok: true, chaveEm: corpo.chave ? n.em : undefined });
  };
  n.outro = d => n.responder('PUT', d); // outro aparelho salvou
  n.levouChave = (k = '') => n.pedidos.some(p => p.corpo && p.corpo.chave && (!k || p.corpo.chave === k));
  return n;
}
const cofre = ok => ({ isEncryptionAvailable: () => ok, encryptString: s => Buffer.from('x' + Buffer.from(s).toString('hex')), decryptString: b => Buffer.from(b.toString().slice(1), 'hex').toString() });

function aparelho(t, n, { cifra = true, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steam-conta-')) } = {}) {
  const a = { dir, conta: 'conta-1', logs: [], recebeu: [], lista: null };
  // Steam de mentira: sem ela o teste leria a conta da Steam de verdade deste PC
  fs.mkdirSync(path.join(dir, 'steam', 'steamapps'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'steam', 'config'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'steam', 'config', 'loginusers.vdf'), `"users" { "${DETECTADO}" { "AccountName" "teste" "MostRecent" "1" } }`);
  const abrir = () => {
    const log = (...x) => a.logs.push(x.join(' '));
    a.steam = createSteamDownloadsManager({ dataDir: dir, safeStorage: cofre(cifra), getSteamPath: () => path.join(dir, 'steam'), log,
      fetch: async () => (a.lista ? a.lista() : { ok: true, json: async () => ({ response: { games: [{ appid: 10, name: 'Jogo A' }, { appid: 20, name: 'Jogo B' }] } }) }) });
    a.nuvem = createSteamContaNuvem({ dataDir: dir, request: n.request, conta: () => a.conta, steam: a.steam, log,
      steamIdAntigo: async () => ID1, aoReceber: async r => { a.recebeu.push(r); await a.steam.refreshOwned({ force: true }); } });
  };
  a.reabrir = () => { a.steam.dispose(); abrir(); };
  a.salvar = async patch => { const c = await a.nuvem.salvar(patch); await a.nuvem.parada(); return c; };
  a.gravado = () => JSON.parse(fs.readFileSync(path.join(dir, 'steam-downloads.json'), 'utf8'));
  a.tem = async () => { const c = await a.steam.getCredentials(); return [c.steamId, c.apiKey]; };
  a.disco = () => fs.readdirSync(dir).filter(f => fs.statSync(path.join(dir, f)).isFile()).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  abrir();
  t.after(() => { a.steam.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
  return a;
}
// PC com tudo salvo e o envio autorizado
async function pcLigado(t, n) {
  const pc = aparelho(t, n);
  await pc.salvar({ steamId: ID1, apiKey: K1 });
  assert.equal((await pc.nuvem.definirEnvio(true)).ok, true);
  return pc;
}

test('aparelho novo recebe SteamID e chave e lista os não instalados', async t => {
  const n = nuvem();
  await pcLigado(t, n);
  const ally = aparelho(t, n);
  const semSteam = await ally.steam.refreshOwned({ force: true });
  assert.equal(semSteam.reason, 'missing_api_key');
  assert.equal((await ally.nuvem.buscar()).chegou, true);
  assert.deepEqual(await ally.tem(), [ID1, K1]);
  assert.deepEqual(ally.recebeu, [{ chave: true }]);
  assert.equal((await ally.steam.getState({})).notInstalled.length, 2);
  await ally.nuvem.buscar();
  assert.equal(ally.recebeu.length, 1, 'nada novo: não busca de novo');
  assert.equal((await ally.nuvem.estado()).perguntar, false, 'quem recebeu não é perguntado');
});

test('sem o sim da pessoa, nenhum pedido leva a chave', async t => {
  const n = nuvem(), pc = aparelho(t, n);
  await pc.salvar({ steamId: ID1, apiKey: K1 });
  await pc.nuvem.buscar();
  assert.equal((await pc.nuvem.estado()).perguntar, true);
  assert.equal(n.steamId, ID1, 'o SteamID sobe (P1)');
  await pc.nuvem.definirEnvio(false);
  await pc.salvar({ apiKey: K2 });
  await pc.nuvem.buscar();
  assert.equal(n.levouChave(), false);
  assert.equal((await pc.nuvem.estado()).perguntar, false, 'a pergunta é única');
});

test('vale a última salva em todos; chave recusada não troca a dos outros', async t => {
  const n = nuvem(), pc = await pcLigado(t, n), ally = aparelho(t, n);
  await ally.nuvem.buscar();
  await ally.nuvem.definirEnvio(true);
  await ally.salvar({ steamId: ID2, apiKey: K2 });
  await pc.nuvem.buscar();
  assert.deepEqual(await pc.tem(), [ID2, K2]);
  await ally.salvar({ apiKey: RUIM });
  assert.equal((await ally.nuvem.estado()).recusada, true);
  await pc.nuvem.buscar();
  assert.deepEqual(await pc.tem(), [ID2, K2]);
});

test('chave digitada e ainda sem resposta não é trocada pela da nuvem', async t => {
  const n = nuvem();
  await pcLigado(t, n);
  const ally = aparelho(t, n);
  await ally.salvar({ apiKey: K2 });
  await ally.nuvem.buscar();
  assert.equal((await ally.tem())[1], K2);
});

test('sem internet fica pendente e sobe depois', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  await pc.nuvem.buscar();
  n.fora = true;
  await pc.salvar({ steamId: ID2, apiKey: K2 });
  assert.equal((await pc.nuvem.estado()).pendente, true);
  n.fora = false;
  pc.reabrir();
  await pc.nuvem.buscar();
  assert.deepEqual([n.steamId, n.chave], [ID2, K2]);
  assert.deepEqual(await pc.tem(), [ID2, K2]);
  assert.equal((await pc.nuvem.estado()).pendente, false);
});

test('pendente perde para o que mudou na conta nesse meio-tempo', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  await pc.nuvem.buscar();
  n.fora = true;
  await pc.salvar({ steamId: '76561190000000009', apiKey: 'C'.repeat(32) });
  n.fora = false;
  await passar(); await n.outro({ steamId: ID2, chave: K2 });
  await pc.nuvem.buscar();
  assert.deepEqual(await pc.tem(), [ID2, K2]);
  assert.deepEqual([n.steamId, n.chave], [ID2, K2]);
});

test('desligar apaga da nuvem e não dos aparelhos que já receberam', async t => {
  const n = nuvem(), pc = await pcLigado(t, n), ally = aparelho(t, n);
  await ally.nuvem.buscar();
  n.fora = true;
  assert.equal((await pc.nuvem.definirEnvio(false)).code, 'pendente');
  n.fora = false;
  await pc.nuvem.buscar();
  assert.equal(n.chave, '');
  await ally.nuvem.buscar();
  assert.equal((await ally.tem())[1], K1);
  assert.equal((await pc.tem())[1], K1);
});

test('sair da conta tira o que veio da nuvem e mantém o digitado', async t => {
  const n = nuvem(), pc = await pcLigado(t, n), ally = aparelho(t, n);
  await pc.nuvem.buscar(); await ally.nuvem.buscar();
  await pc.nuvem.sair(); await ally.nuvem.sair();
  assert.deepEqual(await pc.tem(), [ID1, K1]);
  assert.deepEqual(await ally.tem(), [DETECTADO, ''], 'volta a ser a Steam deste aparelho');
  assert.equal((await ally.steam.getState({ force: true })).notInstalled.length, 0, 'a lista que veio com a chave sai junto');
  assert.equal(fs.existsSync(path.join(ally.dir, 'steam-owned-cache.json')), false);
  await ally.nuvem.buscar(); // entrou de novo
  assert.deepEqual(await ally.tem(), [ID1, K1]);
});

test('trocar de conta sem sair não leva a chave da anterior', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  await ally.nuvem.buscar();
  n.chave = n.em = ''; n.steamId = ID2; ally.conta = 'conta-2';
  await ally.nuvem.buscar();
  assert.deepEqual(await ally.tem(), [ID2, '']);
});

test('chave removida no aparelho não volta sozinha', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  await ally.nuvem.buscar();
  await ally.salvar({ apiKey: '' });
  ally.reabrir();
  await ally.nuvem.buscar();
  assert.equal((await ally.tem())[1], '');
  assert.equal(n.chave, K1);
});

test('sem cifra no Windows, a chave da nuvem não vai para o disco e volta na abertura seguinte', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n, { cifra: false });
  await ally.nuvem.buscar();
  assert.equal((await ally.tem())[1], K1);
  assert.doesNotMatch(ally.disco(), new RegExp(K1));
  ally.reabrir();
  assert.equal((await ally.tem())[1], '');
  await ally.nuvem.buscar();
  assert.equal((await ally.tem())[1], K1);
});

test('servidor antigo, aparelho revogado e rede fora mantêm o que há', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  n.antigo = true;
  assert.equal((await ally.nuvem.buscar()).steamId, ID1, 'o SteamID vem pela rota de antes');
  n.antigo = false; await ally.nuvem.buscar();
  for (const defeito of ['revogada', 'fora']) {
    n[defeito] = true;
    assert.equal((await ally.nuvem.buscar()).ok, false);
    n[defeito] = false;
    assert.deepEqual(await ally.tem(), [ID1, K1]);
  }
});

test('nenhuma chave em log, em steam-conta.json ou no estado para a tela', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  n.fora = true; await pc.salvar({ apiKey: K2 }); n.fora = false;
  await pc.salvar({ apiKey: RUIM }); await pc.nuvem.buscar();
  const tudo = pc.logs.join('\n') + fs.readFileSync(path.join(pc.dir, 'steam-conta.json'), 'utf8') + JSON.stringify(await pc.nuvem.estado());
  for (const k of [K1, K2, RUIM]) assert.equal(tudo.includes(k), false);
});

test('a chave nunca sobe sem o SteamID, mesmo o que ninguém digitou', async t => {
  const n = nuvem(), pc = aparelho(t, n);
  await pc.salvar({ apiKey: K1 });
  await pc.nuvem.buscar();
  assert.equal(n.steamId, '', 'o detectado só sobe com o sim');
  await pc.nuvem.definirEnvio(true);
  assert.deepEqual([n.steamId, n.chave], [DETECTADO, K1]);
  const n2 = nuvem(), pc2 = aparelho(t, n2); // digitado antes de entrar na conta
  pc2.conta = ''; await pc2.salvar({ steamId: ID1, apiKey: K1 });
  pc2.conta = 'conta-1'; await pc2.nuvem.buscar(); await pc2.nuvem.definirEnvio(true);
  assert.deepEqual([n2.steamId, n2.chave], [ID1, K1]);
});

test('chave nova salva sem internet logo depois de enviar outra não se perde', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  n.fora = true; await passar(); await pc.salvar({ apiKey: K2 }); n.fora = false;
  await pc.nuvem.buscar();
  assert.equal(n.chave, K2);
  assert.equal((await pc.tem())[1], K2);
});

test('salvar ou remover durante uma busca vale, em vez de ser desfeito por ela', async t => {
  for (const [patch, fica, naNuvem] of [[{ apiKey: K2, steamId: ID2 }, [ID2, K2], K2], [{ apiKey: '' }, [ID1, ''], K1]]) {
    const n = nuvem(), pc = await pcLigado(t, n), ally = aparelho(t, n);
    await ally.nuvem.buscar(); await ally.nuvem.definirEnvio(true);
    await passar(); await n.outro({ chave: K1 }); // versão nova a caminho
    let salvo; n.segurar = async m => { if (m === 'GET' && !salvo) { await passar(); salvo = await ally.nuvem.salvar(patch); } };
    await ally.nuvem.buscar(); await ally.nuvem.parada(); n.segurar = null;
    assert.ok(salvo, 'a tela não esperou a busca');
    assert.deepEqual(await ally.tem(), fica);
    assert.equal(n.chave, naNuvem);
    await pc.nuvem.buscar();
  }
});

// A mesma ação em todo instante de uma busca que traz chave nova: antes da resposta, entre as gravações e depois
// (rede e disco levam 3 ms, senão a ação nunca cairia no meio deles)
const passos = async ms => { const ate = performance.now() + ms; do await new Promise(setImmediate); while (performance.now() < ate); };
async function emTodoInstante(t, montarCaso, agir, conferir) {
  const gravarJson = fsx.writeJsonAtomic;
  fsx.writeJsonAtomic = async (...a) => { await passos(3); return gravarJson(...a); };
  t.after(() => { fsx.writeJsonAtomic = gravarJson; });
  let acabou = 0; // vai até a ação cair depois do fim da busca
  for (let espera = 0; acabou < 2; espera++) {
    assert.ok(espera < 400, 'a busca não termina');
    const caso = await montarCaso(t);
    for (const n of [caso.n, caso.a, caso.b]) if (n) n.segurar = () => passos(3);
    const busca = caso.ap.nuvem.buscar();
    let fim = false; busca.finally(() => { fim = true; });
    await passos(espera);
    if (fim) acabou++;
    const agindo = agir(caso);
    await Promise.all([busca, agindo]); await caso.ap.nuvem.parada();
    await conferir(caso, `ação ${espera} ms depois do começo da busca`);
    caso.ap.steam.dispose(); fs.rmSync(caso.ap.dir, { recursive: true, force: true });
  }
}
const chegandoNova = async t => {
  const n = nuvem(), ap = await pcLigado(t, n);
  await passar(); await n.outro({ steamId: ID2, chave: K2 }); await passar();
  return { n, ap };
};
const K3 = 'C'.repeat(32), ID3 = '76561190000000003';

test('salvar em qualquer instante da busca: vale o que a pessoa digitou, aqui e na conta', t => emTodoInstante(t, chegandoNova,
  ({ ap }) => ap.salvar({ steamId: ID3, apiKey: K3 }),
  async ({ n, ap }, quando) => { assert.deepEqual([...await ap.tem(), n.steamId, n.chave], [ID3, K3, ID3, K3], quando); }));

test('salvar só o SteamID em qualquer instante da busca: a chave nova da conta chega assim mesmo', t => emTodoInstante(t, chegandoNova,
  ({ ap }) => ap.salvar({ steamId: ID3 }),
  async ({ n, ap }, quando) => { assert.deepEqual([...await ap.tem(), n.steamId], [ID3, K2, ID3], quando); }));

test('trocar de conta com um "desligar" na fila não apaga a chave da outra conta', async t => {
  const a = nuvem(), b = nuvem(), pc = await pcLigado(t, a), pedirA = a.request;
  a.request = (r, o) => (pc.conta === 'conta-1' ? pedirA(r, o) : b.request(r, o));
  pc.reabrir(); await b.outro({ chave: K3 });
  let desligar; a.segurar = async m => { if (m === 'GET' && !desligar) { desligar = pc.nuvem.definirEnvio(false); await passos(8); pc.conta = 'conta-2'; } };
  await pc.nuvem.buscar(); await desligar; await pc.nuvem.parada();
  assert.deepEqual([b.chave, b.pedidos.length], [K3, 0]);
});

test('desligar o envio em qualquer instante da busca: continua desligado', t => emTodoInstante(t, chegandoNova,
  ({ ap }) => ap.nuvem.definirEnvio(false),
  async ({ n, ap }, quando) => { const e = await ap.nuvem.estado(); assert.deepEqual([e.envia, e.perguntar, n.chave], [false, false, ''], quando); }));

test('trocar de conta em qualquer instante da busca: nada de uma vai para a outra', async t => {
  await emTodoInstante(t, async () => {
    const a = nuvem(), b = nuvem(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steam-conta-'));
    const ap = aparelho(t, { request: (r, o) => (ap.conta === 'conta-1' ? a : b).request(r, o) }, { dir });
    await a.outro({ steamId: ID1, chave: K1 });
    return { a, b, ap };
  }, async ({ ap }) => { ap.conta = 'conta-2'; await ap.nuvem.buscar(); }, async ({ b, ap }, quando) => {
    assert.deepEqual([b.steamId, b.levouChave(), ...await ap.tem()], ['', false, DETECTADO, ''], quando);
  });
});

test('chave recusada fica só no aparelho, mesmo com uma mais nova na conta', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  await n.outro({ chave: K2 }); await passar();
  n.fora = true; await pc.salvar({ apiKey: RUIM }); n.fora = false;
  await pc.nuvem.buscar(); await pc.nuvem.buscar();
  assert.deepEqual([(await pc.tem())[1], n.chave, (await pc.nuvem.estado()).recusada], [RUIM, K2, true]);
});

test('disse "sim" com a chave errada: a certa, salva depois, sobe sozinha; se desligou no meio, não', async t => {
  for (const desligou of [false, true]) {
    const n = nuvem(), pc = aparelho(t, n);
    await pc.salvar({ steamId: ID1, apiKey: RUIM });
    assert.equal((await pc.nuvem.definirEnvio(true)).code, 'recusada');
    assert.equal((await pc.nuvem.estado()).envia, false);
    if (desligou) await pc.nuvem.definirEnvio(false);
    await pc.salvar({ apiKey: K1 });
    await pc.nuvem.buscar(); await pc.nuvem.parada();
    const e = await pc.nuvem.estado();
    assert.deepEqual([n.chave, e.envia, e.recusada], desligou ? ['', false, false] : [K1, true, false]);
  }
});

test('ligar o envio num aparelho com chave antiga não derruba a nova dos outros', async t => {
  const n = nuvem(), pc = await pcLigado(t, n), ally = aparelho(t, n);
  await ally.nuvem.buscar();
  await passar(); await pc.salvar({ apiKey: K2 });
  assert.equal((await ally.nuvem.definirEnvio(true)).ok, true);
  assert.equal(n.chave, K2);
  assert.equal((await ally.tem())[1], K2);
  assert.equal(n.levouChave(K1) && n.pedidos.filter(p => p.corpo && p.corpo.chave === K1).length, 1);
});

test('lista da Steam fora do ar na chegada: o resto é avisado na busca seguinte', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  ally.lista = () => { throw new Error('fora'); };
  await ally.nuvem.buscar();
  ally.lista = null; ally.reabrir();
  await ally.nuvem.buscar(); await ally.nuvem.buscar();
  assert.deepEqual(ally.recebeu, [{ chave: true }, { chave: true }], 'só até dar certo');
  assert.equal((await ally.steam.getState({})).notInstalled.length, 2);
});

test('o SteamID da conta passa na frente do detectado, mesmo iguais no começo', async t => {
  const n = nuvem(); n.steamId = DETECTADO;
  const pc = aparelho(t, n);
  await pc.nuvem.buscar();
  assert.equal(pc.gravado().steamId, DETECTADO);
  n.steamId = ID2;
  await pc.nuvem.buscar();
  assert.equal((await pc.tem())[0], ID2);
});

test('confirmar o SteamID detectado não troca o da conta; digitar outro troca', async t => {
  const n = nuvem(); n.steamId = ID1;
  const pc = aparelho(t, n);
  await pc.salvar({ steamId: DETECTADO });
  assert.equal(n.steamId, ID1);
  assert.equal((await pc.tem())[0], ID1);
  await pc.salvar({ steamId: ID2 });
  assert.equal(n.steamId, ID2);
});

test('a chave de uma conta não vai para outra, nem trocando no meio', async t => {
  const a = nuvem(), b = nuvem(), pc = await pcLigado(t, a);
  const pedirA = a.request;
  a.request = async (rota, o) => (pc.conta === 'conta-1' ? pedirA(rota, o) : b.request(rota, o));
  pc.reabrir();
  a.segurar = async m => { if (m === 'GET') pc.conta = 'conta-2'; }; // trocou enquanto a busca esperava
  await passar(); a.fora = true; await pc.salvar({ apiKey: K2 }); a.fora = false;
  await pc.nuvem.buscar();
  assert.equal(b.pedidos.length, 0);
  await pc.nuvem.buscar();
  assert.equal(b.levouChave(), false);
  assert.equal((await pc.nuvem.estado()).perguntar, true, 'conta nova, pergunta nova');
  assert.equal((await pc.tem())[1], K2, 'a digitada continua no aparelho');
});

test('trocar de conta e já salvar uma chave não apaga a que acabou de ser digitada', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  await ally.nuvem.buscar();
  ally.conta = 'conta-2'; await ally.salvar({ apiKey: K2 });
  assert.equal((await ally.tem())[1], K2);
});

test('apagar pendente sai antes de trocar de conta e não leva a chave mais nova de outro aparelho', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  n.fora = true; await pc.nuvem.definirEnvio(false);
  assert.equal(await pc.nuvem.antesDeSair(), false);
  n.fora = false;
  assert.equal(await pc.nuvem.antesDeSair(), true);
  assert.equal(n.chave, '');
  await pc.nuvem.definirEnvio(true);
  n.fora = true; await pc.nuvem.definirEnvio(false); n.fora = false;
  await passar(); await n.outro({ chave: K2 });
  await pc.nuvem.buscar();
  assert.equal(n.chave, K2);
  assert.equal((await pc.tem())[1], K1);
});

test('religar com chave recusada não esquece o que faltava apagar', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  n.fora = true; await pc.nuvem.definirEnvio(false); await pc.salvar({ apiKey: RUIM }); n.fora = false;
  assert.deepEqual(await pc.nuvem.definirEnvio(true), { ok: false, code: 'recusada' });
  await pc.nuvem.buscar();
  assert.equal(n.chave, '');
});

test('o primeiro "Não" não apaga a chave que outro aparelho guardou', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  await ally.salvar({ apiKey: K2 }); await ally.nuvem.buscar();
  assert.equal((await ally.nuvem.estado()).perguntar, true);
  assert.equal((await ally.nuvem.definirEnvio(false)).ok, true);
  assert.equal(n.chave, K1);
});

test('desligar num aparelho vale para a conta: nenhum outro manda a chave de volta', async t => {
  const n = nuvem(), pc = await pcLigado(t, n), ally = aparelho(t, n);
  await ally.nuvem.buscar(); await ally.nuvem.definirEnvio(false);
  assert.equal((await ally.nuvem.estado()).envia, false);
  n.fora = true; await pc.salvar({ apiKey: K2 }); n.fora = false;
  await pc.nuvem.buscar();
  assert.equal(n.chave, '');
  assert.equal((await pc.nuvem.estado()).envia, false);
  assert.equal((await pc.nuvem.definirEnvio(true)).ok, true, 'dizer sim de novo manda');
  assert.equal(n.chave, K2);
});

test('responder "Não" durante uma busca vale', async t => {
  const n = nuvem(), pc = aparelho(t, n);
  await pc.salvar({ steamId: ID1, apiKey: K1 }); await pc.nuvem.buscar();
  let r; n.segurar = async m => { if (m === 'GET' && !r) r = await pc.nuvem.salvar({ steamId: ID2 }).then(() => { pc.nuvem.definirEnvio(false); return 1; }); };
  await pc.nuvem.buscar(); await pc.nuvem.parada();
  assert.equal((await pc.nuvem.estado()).perguntar, false);
  assert.equal(n.levouChave(), false);
});

test('chave digitada por cima da que veio da conta pergunta antes de subir', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  await ally.nuvem.buscar(); await passar(); await ally.salvar({ apiKey: K2 });
  const e = await ally.nuvem.estado();
  assert.deepEqual([e.daConta, e.envia, e.perguntar], [false, false, true]);
  assert.equal(n.chave, K1);
  await ally.nuvem.definirEnvio(true);
  assert.equal(n.chave, K2);
});

test('chave fora do formato nem sai do aparelho', async t => {
  const n = nuvem(), pc = await pcLigado(t, n);
  await pc.salvar({ apiKey: 'minha senha' });
  assert.equal(n.levouChave('minha senha'), false);
  assert.deepEqual([(await pc.nuvem.estado()).recusada, (await pc.nuvem.estado()).pendente], [true, false]);
  await pc.nuvem.buscar();
  assert.equal((await pc.tem())[1], 'minha senha', 'a da conta não passa por cima');
});

test('salvar enquanto a lista de jogos demora não espera por ela', async t => {
  const n = nuvem(); await pcLigado(t, n);
  const ally = aparelho(t, n);
  let soltar; ally.lista = () => new Promise((_, erro) => { soltar = () => erro(new Error('fim')); });
  const busca = ally.nuvem.buscar();
  while (!soltar) await passar();
  await ally.salvar({ steamId: ID2 });
  assert.equal(n.steamId, ID2);
  soltar(); await busca;
});

test('duas gravações ao mesmo tempo no aparelho: as duas valem', async t => {
  const pc = aparelho(t, nuvem());
  await Promise.all([pc.steam.setConfig({ steamId: ID1 }), pc.steam.setConfig({ apiKey: K1 }), pc.steam.setConfig({ keepAwake: false })]);
  pc.reabrir();
  assert.deepEqual(await pc.tem(), [ID1, K1]);
});

test('com servidor próprio, a chave não sai e o SteamID segue pela rota de antes', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steam-conta-')), pedidos = [], real = globalThis.fetch;
  globalThis.fetch = async u => { pedidos.push(u); throw new Error('rede no teste'); };
  t.after(() => { globalThis.fetch = real; });
  const hub = createHubSyncManager({ dataDir: dir, autoImportPlaynite: false });
  hub.saveConfig({ hubUrl: 'https://outro.example', hubKey: 'chave-de-teste' });
  const pc = aparelho(t, { request: (r, o) => hub.modsRequest(r, o) }, { dir });
  await pc.salvar({ apiKey: K1 });
  const ligou = await pc.nuvem.definirEnvio(true);
  assert.deepEqual([ligou.code, (await pc.tem())[0], pedidos.length], ['pendente', ID1, 0]);
  await assert.rejects(hub.modsRequest('/api/device/steam/conta/outra'), /inválida/);
});

test('com jogo aberto a busca espera o jogo fechar', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const app = montar(tabela.padrao), buscou = () => app.chamadas.filter(c => c[0] === 'steamConta.buscar').length;
  app.responder({ ...tabela.padrao, 'deps.isGameRunning': true });
  await app.pedir('fork:hub:sync', {});
  assert.equal(buscou(), 0);
  app.responder(tabela.padrao);
  app.fork.onGameEnd();
  t.mock.timers.tick(5000);
  assert.equal(buscou(), 1);
  app.fork.onGameEnd(); t.mock.timers.tick(5000);
  assert.equal(buscou(), 1, 'uma vez só');
});

test('entrar na conta por qualquer caminho busca uma vez, e só de novo se o vínculo mudar', async () => {
  const app = montar(tabela.padrao), buscou = () => app.chamadas.some(c => c[0] === 'steamConta.buscar');
  const comConta = id => app.responder({ ...tabela.padrao, 'hubSync.contaId': id, 'hubSync.hasKey': !!id });
  comConta('a'); await app.pedir('fork:hub:loginCodePoll', {}); assert.equal(buscou(), true);
  await app.pedir('fork:hub:loginCodePoll', {}); assert.equal(buscou(), false, 'a tela pergunta de novo a cada poucos segundos');
  comConta('b'); await app.pedir('fork:hub:loginEmailStart', {}); assert.equal(buscou(), true);
  comConta(''); await app.pedir('fork:hub:saveConfig', { hubKey: '' });
  assert.deepEqual(app.chamadas.filter(c => c[0].startsWith('steamConta') && c[0] !== 'steamConta.convidar').map(c => c[0]), ['steamConta.antesDeSair', 'steamConta.sair']);
});

test('a tela liga "Mostrar não instalados" quando o main liga, e não desfaz quem já mexeu', async () => {
  const criar = showNotInstalled => {
    let avisar; const lista = s => ({ active: 'p1', accounts: [{ id: 'p1', showNotInstalled: s }] });
    const st = LR.createStore({ profilesList: async () => lista(showNotInstalled), profilesUpdate: async () => {}, onProfilesChanged: f => { avisar = s => f(lista(s)); } }, () => {});
    return { st, avisar: s => avisar(s) };
  };
  const novo = criar(undefined); await new Promise(setImmediate);
  novo.avisar({ steam: true });
  assert.equal(novo.st.getShow('steam'), true);
  const desligou = criar({}); await new Promise(setImmediate);
  desligou.avisar({ steam: true });
  assert.equal(desligou.st.getShow('steam'), false);
});

test('o aviso que leva à pergunta sai uma vez por conta, mesmo reabrindo, e nunca para quem recebeu a chave', async t => {
  const n = nuvem(), pc = aparelho(t, n);
  await pc.salvar({ steamId: ID1, apiKey: K1 });
  await pc.nuvem.buscar();
  assert.equal(await pc.nuvem.convidar(), true);
  assert.equal(await pc.nuvem.convidar(), false);
  await pc.nuvem.parada();
  pc.reabrir();
  assert.equal(await pc.nuvem.convidar(), false);
  await pc.nuvem.definirEnvio(true);
  const ally = aparelho(t, n);
  await ally.nuvem.buscar();
  assert.equal(await ally.nuvem.convidar(), false);
});
