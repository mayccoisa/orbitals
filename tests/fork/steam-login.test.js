'use strict';
// [FORK] Entrar na Steam por QR (docs/STEAM-QR-PLAN.md, fatia 1): espera do código, cifra, renovação, saída e a lista por
// perfil. A Steam é falsa: nenhum teste sai para a rede.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createSteamLogin, lerAcesso, limparContas } = require('../../main/fork/steam-login');
const { createSteamDownloadsManager } = require('../../main/fork/steam-downloads');
const { modelo, linha, maisNovo } = require('../../renderer/fork/accounts/steam-qr');

const A = '76561198000000001', B = '76561198000000002';
const DIA = 86400e3;
const jwt = (sub, expMs, extra = '') => `x.${Buffer.from(JSON.stringify({ sub, exp: Math.floor(expMs / 1000), extra })).toString('base64url')}.y`;
const cifra = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from('cifrado:' + Buffer.from(s).toString('hex')), decryptString: b => { const s = b.toString(); if (!s.startsWith('cifrado:')) throw new Error('outra máquina'); return Buffer.from(s.slice(8), 'hex').toString(); } };
const resposta = (json, { status = 200, er = 1, cookies = [] } = {}) => new Response(JSON.stringify(json), { status, headers: [['x-eresult', String(er)], ...cookies.map(c => ['set-cookie', c])] });

// Steam falsa: polls = fila de respostas da espera; o resto tem padrão bom
function steamFalsa(over = {}) {
  const s = { pedidos: [], inicios: 0, revogados: [], polls: [], renovacoes: 0, ...over };
  s.fetch = async (url, init = {}) => {
    const u = new URL(url), corpo = init.body, rota = u.pathname;
    s.pedidos.push({ url, redirect: init.redirect });
    if (s.semRede) throw new TypeError(`fetch failed ${url}`);
    if (rota.includes('BeginAuthSessionViaQR')) { s.inicios++; return resposta({ response: { client_id: String(s.inicios), request_id: 'r', challenge_url: `https://s.team/q/1/${s.inicios}`, interval: 5 } }); }
    if (rota.includes('PollAuthSessionStatus')) { const p = s.polls.length ? s.polls.shift() : {}; if (typeof p === 'function') return p(); return resposta({ response: p }); }
    if (rota.includes('RevokeToken')) { s.revogados.push(corpo.get('token')); return resposta({ response: {} }); }
    if (rota.includes('finalizelogin')) { s.renovacoes++; return s.renovar ? s.renovar(corpo) : resposta({ transfer_info: [{ url: 'https://store.steampowered.com/login/settoken', params: { nonce: 'n', auth: 'a' } }] }); }
    if (rota.includes('settoken')) return resposta({}, { cookies: [`steamLoginSecure=${encodeURIComponent(`${corpo.get('steamID')}||${jwt(corpo.get('steamID'), Date.now() + DIA, 'r' + s.renovacoes)}`)}; Path=/`] });
    if (rota.includes('GetOwnedGames')) return s.jogos(u);
    throw new Error('rota inesperada: ' + rota);
  };
  return s;
}
const aprovado = (id, extra = 'L') => ({ refresh_token: jwt(id, Date.now() + 200 * DIA, extra), access_token: jwt(id, Date.now() + DIA, 'c' + extra) });

function montar(t, { steam = steamFalsa(), safeStorage = cifra, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-steam-qr-')), ...opts } = {}) {
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ctx = { steam, dir, perfil: 'p1', logs: [], estados: [], arquivo: path.join(dir, 'steam-login.json') };
  ctx.login = createSteamLogin({
    dataDir: dir, safeStorage, fetch: steam.fetch, qrSvg: x => `<svg data-u="${x}"/>`, perfilAtivo: async () => ctx.perfil,
    esperar: async () => { await new Promise(r => setImmediate(r)); }, log: (...a) => ctx.logs.push(a.join(' ')), onChanged: s => ctx.estados.push(s), ...opts
  });
  ctx.entrar = async () => { await ctx.login.start(); await ctx.login._fim(); return ctx.login.getState(); };
  ctx.disco = () => JSON.parse(fs.readFileSync(ctx.arquivo, 'utf8'));
  return ctx;
}

test('entrar: escaneia, aprova, grava cifrado e não entrega o acesso à tela nem ao log', async t => {
  const c = montar(t, { aoEntrar: async () => 226 });
  const ok = aprovado(A);
  c.steam.polls = [{}, { had_remote_interaction: true }, ok];
  const st = await c.entrar();
  assert.deepEqual({ con: st.conectada, exp: st.expirada, fim: st.fimSteamId, fase: st.qr.fase, jogos: st.qr.jogos }, { con: true, exp: false, fim: '0001', fase: 'ok', jogos: 226 });
  const tudo = JSON.stringify([c.estados, st, c.logs, c.disco()]);
  for (const s of [ok.refresh_token, ok.access_token]) assert.ok(!tudo.includes(s), 'acesso vazou');
  assert.ok(!JSON.stringify(c.estados).includes(A), 'o Steam ID inteiro não vai para a tela');
  assert.deepEqual(Object.keys(c.disco().contas), ['p1']);
  assert.ok(c.steam.pedidos.every(p => p.redirect === 'error' && /^https:\/\/(api|login|store)\.steampowered\.com\//.test(p.url)));
  assert.ok(c.estados.some(s => s.qr.fase === 'aprove'), 'passou por "aprove no celular"');
});

test('código recusado gera outro com aviso; sem ninguém escanear, vence depois do limite', async t => {
  const c = montar(t);
  c.steam.polls = [{ had_remote_interaction: true }, () => resposta({}, { er: 9 }), {}, aprovado(A)];
  await c.entrar();
  assert.equal(c.steam.inicios, 2);
  assert.ok(c.estados.some(s => s.qr.fase === 'escaneie' && s.qr.aviso === 'nao-aprovado'));
  let hora = Date.now();
  const v = montar(t, { now: () => (hora += 60e3) });
  assert.equal((await v.entrar()).qr.fase, 'vencido');
  assert.ok(v.steam.inicios <= 6);
});

test('fechar a janela cancela; aprovado no mesmo instante, o acesso é revogado e nada é gravado', async t => {
  const c = montar(t);
  const ok = aprovado(A);
  c.steam.polls = [() => { c.login.cancel(); return resposta({ response: ok }); }];
  await c.login.start();
  const fim = c.login._fim();
  await fim;
  for (let i = 0; i < 20 && !c.steam.revogados.length; i++) await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(c.steam.revogados, [ok.refresh_token]);
  assert.equal(fs.existsSync(c.arquivo), false);
  assert.equal((await c.login.getState()).qr.fase, 'parado');
});

test('trocar de perfil no meio cancela a espera, e cada perfil tem a sua conta', async t => {
  const c = montar(t);
  c.steam.polls = [aprovado(A)];
  await c.entrar();
  c.perfil = 'p2';
  assert.equal((await c.login.getState()).conectada, false);
  c.steam.polls = [aprovado(B)];
  await c.entrar();
  assert.deepEqual([(await c.login.conta('p1')).steamId, (await c.login.conta('p2')).steamId], [A, B]);
  await c.login.start();
  c.perfil = 'p1';
  await c.login.perfilMudou();
  assert.equal((await c.login.getState()).qr.fase, 'parado');
});

test('sem cifra não grava nada; vale até fechar e a tela sabe', async t => {
  const c = montar(t, { safeStorage: { isEncryptionAvailable: () => false } });
  c.steam.polls = [aprovado(A)];
  const st = await c.entrar();
  assert.deepEqual([st.conectada, st.temporaria], [true, true]);
  assert.equal(fs.existsSync(c.arquivo), false);
});

test('acesso curto: usa o do login, renova uma vez só para pedidos juntos e repete uma vez no 401', async t => {
  const c = montar(t);
  c.steam.polls = [aprovado(A)];
  await c.entrar();
  await c.login.comAcesso('p1', async () => ({ status: 200 }));
  assert.equal(c.steam.renovacoes, 0);
  const usados = [];
  await c.login.comAcesso('p1', async a => { usados.push(a); return { status: usados.length === 1 ? 401 : 200 }; });
  assert.equal(usados.length, 2);
  assert.notEqual(usados[0], usados[1]);
  // app reaberto: o acesso curto não está em disco
  const d = montar(t, { steam: c.steam, dir: c.dir });
  c.steam.renovacoes = 0;
  await Promise.all([1, 2, 3].map(() => d.login.comAcesso('p1', async () => ({ status: 200 }))));
  assert.equal(c.steam.renovacoes, 1);
});

test('recusa definitiva marca vencida; falha de rede não; e o erro não leva o endereço', async t => {
  const c = montar(t);
  c.steam.polls = [aprovado(A)];
  await c.entrar();
  const d = montar(t, { steam: c.steam, dir: c.dir });
  c.steam.semRede = true;
  await assert.rejects(d.login.comAcesso('p1', async () => ({ status: 200 })), e => e.codigo === 'rede' && !/https?:/.test(e.message));
  assert.equal((await d.login.getState()).expirada, false);
  c.steam.semRede = false;
  c.steam.renovar = () => resposta({ error: 15 });
  await assert.rejects(d.login.comAcesso('p1', async () => ({ status: 200 })), e => e.codigo === 'expirada');
  assert.equal((await d.login.getState()).expirada, true);
  assert.equal(c.disco().contas.p1.expirada, true);
});

test('arquivo ilegível é guardado ao lado; outro Windows pede para entrar de novo sem apagar', async t => {
  const c = montar(t);
  fs.writeFileSync(c.arquivo, '{quebrado');
  assert.equal((await c.login.getState()).conectada, false);
  assert.equal(fs.readdirSync(c.dir).filter(n => n.includes('.ilegivel-')).length, 1);
  const d = montar(t);
  fs.writeFileSync(d.arquivo, JSON.stringify({ version: 1, contas: { p1: { steamId: A, acesso: Buffer.from('de outro pc').toString('base64'), expira: Date.now() + DIA } } }));
  const st = await d.login.getState();
  assert.deepEqual([st.conectada, st.expirada], [true, true]);
  assert.equal(d.disco().contas.p1.steamId, A);
});

test('sair apaga daqui e revoga na Steam; sem rede apaga do mesmo jeito e avisa', async t => {
  const saiu = [];
  const c = montar(t, { aoSair: async p => saiu.push(p) });
  const ok = aprovado(A);
  c.steam.polls = [ok];
  await c.entrar();
  const r = await c.login.logout();
  assert.deepEqual([r.revogada, r.state.conectada, saiu, c.steam.revogados], [true, false, ['p1'], [ok.refresh_token]]);
  assert.deepEqual(c.disco().contas, {});
  c.steam.polls = [aprovado(A)];
  await c.entrar();
  c.steam.semRede = true;
  assert.equal((await c.login.logout()).revogada, false);
  assert.deepEqual(c.disco().contas, {});
});

test('entrar com outra conta revoga o acesso anterior', async t => {
  const c = montar(t);
  const um = aprovado(A, 'um');
  c.steam.polls = [um]; await c.entrar();
  c.steam.polls = [aprovado(B, 'dois')]; await c.entrar();
  for (let i = 0; i < 20 && !c.steam.revogados.length; i++) await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(c.steam.revogados, [um.refresh_token]);
  assert.equal((await c.login.conta('p1')).steamId, B);
});

test('lerAcesso e limparContas recusam o que não reconhecem', () => {
  assert.deepEqual(lerAcesso('lixo'), { steamId: '', expira: 0 });
  assert.equal(lerAcesso(jwt('abc', Date.now())).steamId, '');
  assert.deepEqual(limparContas({ contas: { '../x': { steamId: A, acesso: 'a' }, p1: { steamId: '1', acesso: 'a' }, p2: { steamId: A } } }), {});
});

/* ---------- a lista de jogos por perfil ---------- */
const lista = (...js) => resposta({ response: { game_count: js.length, games: js.map(([appid, name]) => ({ appid, name })) } });
function montarLista(t, { contas = {}, jogos, semPossuidos } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-steam-lista-'));
  fs.mkdirSync(path.join(dir, 'Steam', 'steamapps'), { recursive: true });
  if (!semPossuidos) fs.writeFileSync(path.join(dir, 'steam-owned-cache.json'), JSON.stringify({ fetchedAt: Date.now(), steamId: A, games: [{ appid: '10', title: 'Da casa' }] }));
  const x = { dir, perfil: 'p1', contas, pedidos: [], emitidos: 0 };
  x.mgr = createSteamDownloadsManager({
    dataDir: dir, getSteamPath: () => path.join(dir, 'Steam'), openExternal: async () => {}, onChanged: () => { x.emitidos++; },
    getPerfil: async id => ({ id: id || x.perfil, primeiro: (id || x.perfil) === 'p1' }),
    login: { conta: async p => x.contas[p] || null, comAcesso: async (p, fn) => fn('ACESSO-' + p) },
    fetch: async url => { x.pedidos.push(new URL(url)); return jogos(new URL(url), x); }
  });
  t.after(() => { x.mgr.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
  x.titulos = async () => (await x.mgr.refresh({ notify: false })).notInstalled.map(g => g.title);
  return x;
}

test('lista: o que já existia é do primeiro perfil; outro perfil sem login vê só os instalados', async t => {
  const x = montarLista(t, { jogos: () => lista() });
  assert.deepEqual(await x.titulos(), ['Da casa']);
  x.perfil = 'p2';
  assert.deepEqual(await x.titulos(), []);
  assert.equal((await x.mgr.refreshOwned({ force: true })).reason, 'missing_account');
  assert.equal(x.pedidos.length, 0);
  assert.equal((await x.mgr.getConfig()).lista.via, '');
});

test('lista: o login de cada perfil busca e guarda a sua, e trocar de perfil emite', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: A }, p2: { steamId: B } }, jogos: u => (u.searchParams.get('steamid') === B ? lista([20, 'Do p2']) : lista([10, 'Do p1'])) });
  x.perfil = 'p2';
  const r = await x.mgr.refreshOwned({ force: true });
  assert.deepEqual([r.count, r.steamId, x.pedidos[0].searchParams.get('access_token'), x.pedidos[0].searchParams.has('key')], [1, B, 'ACESSO-p2', false]);
  assert.ok(fs.existsSync(path.join(x.dir, 'steam-owned-cache.p2.json')));
  assert.deepEqual(await x.titulos(), ['Do p2']);
  const antes = x.emitidos;
  x.perfil = 'p1';
  await x.mgr.refresh({ emit: true });
  assert.ok(x.emitidos > antes, 'mesmo tamanho de lista, outra conta: a tela precisa saber');
  assert.deepEqual(await x.titulos(), ['Da casa']);
});

test('lista: entrar com outra conta esconde a lista antiga; vencida mantém a última', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: B } }, jogos: () => lista([30, 'Nova']) });
  assert.deepEqual(await x.titulos(), []);
  await x.mgr.refreshOwned({});
  assert.deepEqual(await x.titulos(), ['Nova']);
  x.contas.p1 = { steamId: B, expirada: true };
  assert.equal((await x.mgr.refreshOwned({ force: true })).reason, 'login_expired');
  assert.deepEqual(await x.titulos(), ['Nova']);
});

test('lista: login vencido usa a chave da mesma conta; a chave nunca atende outro perfil', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: A, expirada: true } }, jogos: () => lista([40, 'Pela chave']) });
  await x.mgr.setConfig({ apiKey: 'CHAVE', steamId: A });
  assert.equal((await x.mgr.refreshOwned({ force: true })).ok, true);
  assert.equal(x.pedidos.at(-1).searchParams.get('key'), 'CHAVE');
  x.perfil = 'p2';
  const n = x.pedidos.length;
  assert.equal((await x.mgr.refreshOwned({ force: true })).reason, 'missing_account');
  assert.equal(x.pedidos.length, n);
});

test('lista: sair ou trocar de conta durante a busca descarta a resposta; resposta vazia estranha não apaga', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: A } }, jogos: (u, y) => { y.contas.p1 = { steamId: B }; return lista([50, 'Atrasada']); } });
  assert.equal((await x.mgr.refreshOwned({ force: true })).reason, 'account_changed');
  const y = montarLista(t, { contas: { p1: { steamId: A } }, jogos: () => resposta({ response: {} }) });
  await assert.rejects(y.mgr.refreshOwned({ force: true }), /não devolveu a lista/);
  assert.deepEqual(await y.titulos(), ['Da casa']);
  const z = montarLista(t, { contas: { p1: { steamId: A } }, jogos: () => { throw new TypeError('falhou https://api.steampowered.com/?access_token=SEGREDO'); } });
  await assert.rejects(z.mgr.refreshOwned({ force: true }), e => !/SEGREDO|https/.test(e.message));
});

test('lista: sair esvazia a do perfil certo', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: A } }, jogos: () => lista() });
  await x.mgr.esquecerLista('p1');
  assert.deepEqual(await x.titulos(), []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(x.dir, 'steam-owned-cache.json'), 'utf8')).games, []);
});

/* ---------- achados das revisões de 22/12/2026 ---------- */
const { createStore } = require('../../renderer/fork/util/lojas-rules');

test('lista: trocar de perfil no meio da busca não entrega os jogos de um na conta do outro', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: A }, p2: { steamId: B } }, jogos: (u, y) => { y.perfil = 'p2'; return lista([10, 'Do p1']); } });
  fs.writeFileSync(path.join(x.dir, 'steam-owned-cache.p2.json'), JSON.stringify({ fetchedAt: 1, steamId: B, games: [{ appid: '99', title: 'Segredo do p2' }] }));
  const r = await x.mgr.refreshOwned({ force: true });
  assert.deepEqual([r.steamId, r.notInstalled.map(g => g.title), r.state.notInstalled.map(g => g.title)], [A, ['Do p1'], ['Segredo do p2']]);
});

test('lista: uma leitura sem emitir não engole o aviso da troca de perfil', async t => {
  const x = montarLista(t, { jogos: () => lista() });
  await x.mgr.refresh({ emit: true });
  x.perfil = 'p2';
  await x.mgr.getState({ force: true });
  const antes = x.emitidos;
  await x.mgr.refresh({ emit: true });
  assert.equal(x.emitidos, antes + 1);
  x.perfil = 'p1';
  assert.deepEqual((await x.mgr.getState()).notInstalled.map(g => g.title), ['Da casa'], 'o retrato guardado do p2 não serve ao p1');
});

test('lista: arquivo de contas ilegível não derruba downloads nem credenciais, e não apaga a lista', async t => {
  const x = montarLista(t, { jogos: () => lista() });
  await x.mgr.setConfig({ apiKey: 'CHAVE', steamId: A });
  Object.defineProperty(x.contas, 'p1', { get() { throw new Error('EBUSY'); } });
  assert.deepEqual(await x.titulos(), ['Da casa'], 'fica a última lista do perfil');
  assert.deepEqual(await x.mgr.getCredentials(), { apiKey: 'CHAVE', steamId: A });
  assert.equal((await x.mgr.refreshOwned({ force: true })).reason, 'account_unreadable');
  assert.equal(x.pedidos.length, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(x.dir, 'steam-owned-cache.json'), 'utf8')).games.length, 1);
});

test('testar a chave testa a chave, com QR ativo ou em outro perfil, sem mexer na lista', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: A } }, jogos: u => (u.searchParams.get('key') === 'BOA' ? lista([1, 'x']) : resposta({}, { status: 403 })) });
  assert.equal((await x.mgr.refreshOwned({ force: true, chave: true })).reason, 'missing_api_key');
  await x.mgr.setConfig({ apiKey: 'RUIM', steamId: A });
  await assert.rejects(x.mgr.refreshOwned({ force: true, chave: true }), /HTTP 403/);
  await x.mgr.setConfig({ apiKey: 'BOA' });
  x.perfil = 'p2';
  assert.equal((await x.mgr.refreshOwned({ force: true, chave: true })).ok, true);
  x.perfil = 'p1';
  assert.deepEqual(await x.titulos(), ['Da casa']);
});

test('lista e marca da conta saem da mesma leitura, mesmo com login no meio', async t => {
  const x = montarLista(t, { jogos: () => lista() });
  let leituras = 0;
  Object.defineProperty(x.contas, 'p1', { get: () => ({ steamId: leituras++ ? B : A }) });
  const s = await x.mgr.refresh({});
  const marcaA = require('crypto').createHash('sha256').update(A).digest('hex').slice(0, 10);
  assert.deepEqual([s.notInstalled.map(g => g.title), s.config.lista.conta], [['Da casa'], marcaA]);
});

test('a tela recebe uma marca da conta, nunca o Steam ID do login', async t => {
  const x = montarLista(t, { contas: { p1: { steamId: B } }, jogos: () => lista() });
  const { lista: l } = await x.mgr.getConfig();
  assert.deepEqual([l.via, l.perfil, /^[0-9a-f]{10}$/.test(l.conta)], ['qr', 'p1', true]);
  assert.ok(!JSON.stringify(await x.mgr.refresh({})).includes(B));
});

test('selo Novo: a lista de outro perfil não conta, e cada conta da Steam tem a sua base', async () => {
  let avisar = null, hora = 1000;
  const fork = { profilesList: async () => ({ active: 'p1', accounts: [{ id: 'p1' }, { id: 'p2' }] }), onProfilesChanged: f => { avisar = f; }, profilesUpdate: async () => ({}) };
  const st = createStore(fork, () => {}, () => hora);
  await new Promise(r => setImmediate(r));
  const ni = (...ids) => [{ isVirtualAll: true, games: [{ id: 'local', installed: true, _platId: 'pc' }, ...ids.map(id => ({ id, installed: false, _platId: 'steam' }))] }];
  st.scan(ni('a'), { perfil: 'p1', conta: 'x' });
  hora = 2000; avisar({ active: 'p2', accounts: [{ id: 'p1' }, { id: 'p2' }] });
  assert.equal(st.daConta({ perfil: 'p1' }), false);
  st.scan(ni('a'), { perfil: 'p1', conta: 'x' });       // a lista do p1 ainda na tela
  hora = 3000; st.scan(ni('b', 'c'), { perfil: 'p2', conta: 'y' });
  assert.deepEqual(['a', 'b', 'c'].map(id => st.isNew({ id })), [false, false, false], 'a coleção do p2 não vira Novo');
  hora = 4000; st.scan(ni('b', 'c', 'd'), { perfil: 'p2', conta: 'y' });
  assert.equal(st.isNew({ id: 'd' }), true, 'jogo comprado depois vira Novo');
  hora = 5000; st.scan(ni('e', 'f'), { perfil: 'p2', conta: 'z' });
  assert.deepEqual([st.isNew({ id: 'e' }), st.isNew({ id: 'f' })], [false, false], 'outra conta da Steam: base própria');
});

test('sair limpa a lista antes de esperar a rede; trocar de conta sem revogar avisa', async t => {
  const ordem = [];
  const c = montar(t, { aoSair: async () => ordem.push('lista') });
  c.steam.polls = [aprovado(A)]; await c.entrar();
  const real = c.steam.fetch;
  c.steam.fetch = null;
  const d = montar(t, { dir: c.dir, steam: { ...c.steam, fetch: async (u, i) => { ordem.push('rede'); return real(u, i); } }, aoSair: async () => ordem.push('lista') });
  await d.login.logout();
  assert.deepEqual(ordem, ['lista', 'rede']);
  const e = montar(t);
  e.steam.polls = [aprovado(A, 'um')]; await e.entrar();
  e.steam.polls = [() => { e.steam.semRede = true; return resposta({ response: aprovado(B, 'dois') }); }];
  assert.equal((await e.entrar()).qr.aviso, 'acesso-antigo');
});

/* ---------- a janela ---------- */
test('janela: resposta atrasada não apaga o QR que já chegou', async t => {
  const c = montar(t);
  const resp = await c.login.start();
  for (let i = 0; i < 50 && !c.estados.some(s => s.qr.fase === 'escaneie'); i++) await new Promise(r => setImmediate(r));
  const comQr = c.estados.find(s => s.qr.fase === 'escaneie');
  assert.ok(comQr.seq > resp.seq);
  assert.deepEqual([maisNovo(comQr, resp), maisNovo(resp, comQr), maisNovo(null, resp)], [false, true, true]);
  c.login.cancel();
});

test('janela: cada estado tem saída, e a linha das Configurações segue a conta', () => {
  for (const fase of ['parado', 'preparando', 'escaneie', 'aprove', 'entrando', 'ok', 'vencido', 'erro']) {
    const m = modelo({ fimSteamId: '0001', qr: { fase, jogos: 2 } });
    assert.ok(m.titulo && m.botoes.some(b => b[0] === 'fechar'), fase);
  }
  assert.equal(modelo({ qr: { fase: 'ok', jogos: 1 } }).texto, '1 jogo na sua conta.');
  assert.equal(modelo({ fimSteamId: '0001' }, 'sair').botoes.find(b => b[2] === 'primary')[0], 'voltar', 'o foco cai em Cancelar');
  assert.deepEqual([linha(null).btn, linha({ conectada: true, expirada: true }).btn, linha({ conectada: true, fimSteamId: '0001' }).sub], ['Entrar', 'Entrar de novo', 'Conta terminada em 0001']);
});
