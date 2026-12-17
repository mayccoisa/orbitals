'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSteamFriendsManager, normalizeFriend, sortFriends } = require('../../main/fork/steam-friends');

const raw = (id, name, personastate, extra = {}) => ({ steamid: id, personaname: name, personastate, avatarfull: `https://a/${id}.jpg`, ...extra });

test('normaliza amigo jogando com jogo, appid e capa da Steam', () => {
  const f = normalizeFriend(raw('1', 'Lia', 1, { gameid: '1145350', gameextrainfo: 'Hades II' }));
  assert.equal(f.steamid, '1');
  assert.equal(f.nome, 'Lia');
  assert.equal(f.avatar, 'https://a/1.jpg');
  assert.equal(f.estado, 'jogando');
  assert.deepEqual(f.jogo, { nome: 'Hades II', appid: '1145350', capa: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1145350/library_600x900.jpg' });
});

test('normaliza estados pelo personastate e prefere a capa local', () => {
  assert.equal(normalizeFriend(raw('1', 'a', 0)).estado, 'offline');
  assert.equal(normalizeFriend(raw('1', 'a', 1)).estado, 'online');
  assert.equal(normalizeFriend(raw('1', 'a', 2)).estado, 'ocupado');
  assert.equal(normalizeFriend(raw('1', 'a', 3)).estado, 'ausente');
  assert.equal(normalizeFriend(raw('1', 'a', 4)).estado, 'ausente');
  assert.equal(normalizeFriend(raw('1', 'a', 6)).estado, 'online');
  assert.equal(normalizeFriend(raw('1', 'a', 1)).jogo, null);
  const local = normalizeFriend(raw('1', 'a', 1, { gameid: '10' }), { findLocalCover: id => `file:///capa-${id}.jpg` });
  assert.equal(local.jogo.capa, 'file:///capa-10.jpg');
  assert.equal(normalizeFriend({ personaname: 'sem id' }), null);
  assert.equal(normalizeFriend(raw('9', '', 1)).nome, 'Amigo da Steam');
});

test('ordena jogando, online, ausente e offline, com nome dentro do grupo', () => {
  const list = [
    raw('1', 'Zé', 0), raw('2', 'Ana', 3), raw('3', 'Bia', 1), raw('4', 'Caio', 1, { gameextrainfo: 'Jogo' }),
    raw('5', 'Abel', 2), raw('6', 'Duda', 1, { gameid: '7' })
  ].map(r => normalizeFriend(r));
  assert.deepEqual(sortFriends(list).map(f => f.nome), ['Caio', 'Duda', 'Abel', 'Bia', 'Ana', 'Zé']);
});

test('sem chave ou sem SteamID devolve sem-chave e não chama a rede', async () => {
  let calls = 0;
  const fetch = async () => { calls++; return { ok: true, json: async () => ({}) }; };
  for (const creds of [null, { apiKey: '', steamId: '1' }, { apiKey: 'k', steamId: '' }]) {
    const m = createSteamFriendsManager({ getCredentials: async () => creds, fetch });
    const st = await m.getState({ force: true });
    assert.equal(st.status, 'sem-chave');
    assert.equal(st.online, 0);
  }
  assert.equal(calls, 0);
});

test('consulta em lotes de 100, conta online e mantém o último estado bom quando a rede falha', async () => {
  const ids = Array.from({ length: 150 }, (_, i) => String(1000 + i));
  const urls = [];
  let fail = false;
  const fetch = async url => {
    urls.push(url);
    if (fail) throw new Error('rede fora');
    if (url.includes('GetFriendList')) return { ok: true, json: async () => ({ friendslist: { friends: ids.map(steamid => ({ steamid })) } }) };
    const chunk = decodeURIComponent(url.split('steamids=')[1]).split(',');
    return { ok: true, json: async () => ({ response: { players: chunk.map((id, i) => raw(id, `P${id}`, i % 2)) } }) };
  };
  const changes = [];
  const m = createSteamFriendsManager({ getCredentials: async () => ({ apiKey: 'segredo', steamId: '42' }), fetch, onChanged: st => changes.push(st.status) });
  const st = await m.getState({ force: true });
  assert.equal(st.status, 'ok');
  assert.equal(st.total, 150);
  assert.equal(st.online, 75);
  assert.equal(urls.filter(u => u.includes('GetPlayerSummaries')).length, 2);
  fail = true;
  const after = await m.refresh();
  assert.equal(after.status, 'ok');
  assert.equal(after.total, 150);
  assert.deepEqual(changes, ['ok']);
});

test('erro na primeira consulta vira estado de erro sem lançar', async () => {
  const m = createSteamFriendsManager({ getCredentials: async () => ({ apiKey: 'k', steamId: '1' }), fetch: async () => ({ ok: false, status: 401 }), log: () => {} });
  const st = await m.getState({ force: true });
  assert.equal(st.status, 'erro');
});

// [FORK] Sem chave neste aparelho, os amigos chegam pela conta do Orbitals.
test('steam-friends: sem chave local, usa os amigos da conta', async () => {
  const { createSteamFriendsManager } = require('../../main/fork/steam-friends');
  const m = createSteamFriendsManager({
    getCredentials: async () => ({ apiKey: '', steamId: '76561199566185013' }),
    viaConta: async () => ({ players: [{ steamid: '76561190000000001', personaname: 'Ana', personastate: 1, gameid: '620', gameextrainfo: 'Portal 2' }] })
  });
  const st = await m.refresh();
  assert.equal(st.status, 'ok');
  assert.equal(st.friends.length, 1);
  assert.equal(st.friends[0].nome, 'Ana');
});

test('steam-friends: perfil privado pela conta vira estado privado; sem conta continua sem-chave', async () => {
  const { createSteamFriendsManager } = require('../../main/fork/steam-friends');
  const priv = createSteamFriendsManager({ getCredentials: async () => null, viaConta: async () => ({ motivo: 'perfil-privado' }) });
  assert.equal((await priv.refresh()).status, 'privado');
  const sem = createSteamFriendsManager({ getCredentials: async () => null, viaConta: async () => null });
  assert.equal((await sem.refresh()).status, 'sem-chave');
});
