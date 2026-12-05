'use strict';

// [FORK] Amigos da Steam, fatia B: transições que viram aviso, filtro de favoritos e bloco do Guia.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSteamFriendsManager, diffFriends, filterFriendEvents, guideBlock, buildState } = require('../../main/fork/steam-friends');
const { cleanSettings } = require('../../main/fork/achievements');
const { buildToastPayload } = require('../../main/fork/achievement-toast');

const fr = (steamid, estado, jogo) => ({ steamid, nome: 'Amigo ' + steamid, avatar: '', estado, jogo: jogo || null });
const game = (nome, appid) => ({ nome, appid: appid || '', capa: '' });

test('primeira leitura não gera aviso', () => {
  assert.deepEqual(diffFriends({ status: 'carregando', friends: [] }, buildState([fr('1', 'online')])), []);
  assert.deepEqual(diffFriends(null, buildState([fr('1', 'jogando', game('Hades', '1145360'))])), []);
});

test('offline para online gera "online"; online para jogando gera "jogando"', () => {
  const a = buildState([fr('1', 'offline'), fr('2', 'online'), fr('3', 'jogando', game('X', '10'))]);
  const b = buildState([fr('1', 'online'), fr('2', 'jogando', game('Hades', '1145360')), fr('3', 'jogando', game('X', '10'))]);
  const ev = diffFriends(a, b).map(e => [e.type, e.friend.steamid]).sort();
  assert.deepEqual(ev, [['jogando', '2'], ['online', '1']]);
});

test('offline direto para jogando gera só "jogando"; ausente para online não gera nada', () => {
  const a = buildState([fr('1', 'offline'), fr('2', 'ausente')]);
  const b = buildState([fr('1', 'jogando', game('Hades')), fr('2', 'online')]);
  assert.deepEqual(diffFriends(a, b).map(e => e.type + ':' + e.friend.steamid), ['jogando:1']);
});

test('amigo novo na lista conta como vindo de offline', () => {
  const a = buildState([fr('1', 'online')]);
  const b = buildState([fr('1', 'online'), fr('9', 'online')]);
  assert.deepEqual(diffFriends(a, b).map(e => e.type + ':' + e.friend.steamid), ['online:9']);
});

test('manager: a primeira consulta só preenche; a segunda avisa a mudança', async () => {
  let round = 0;
  const players = [
    [{ steamid: '1', personaname: 'Lia', personastate: 0 }],
    [{ steamid: '1', personaname: 'Lia', personastate: 1, gameid: '1145360', gameextrainfo: 'Hades II' }]
  ];
  const fetch = async url => ({ ok: true, json: async () => (url.includes('GetFriendList') ? { friendslist: { friends: [{ steamid: '1' }] } } : { response: { players: players[round] } }) });
  const got = [];
  const mgr = createSteamFriendsManager({ fetch, getCredentials: async () => ({ apiKey: 'k', steamId: '7' }), onEvents: ev => got.push(...ev) });
  await mgr.refresh();
  assert.equal(got.length, 0);
  round = 1;
  await mgr.refresh();
  assert.deepEqual(got.map(e => e.type + ':' + e.friend.nome), ['jogando:Lia']);
});

test('filtro: cada tipo desliga sozinho e "só favoritos" restringe', () => {
  const ev = [{ type: 'online', friend: fr('1', 'online') }, { type: 'jogando', friend: fr('2', 'jogando', game('X')) }];
  assert.equal(filterFriendEvents(ev, cleanSettings({})).length, 2, 'padrão: os dois ligados, para todos');
  assert.deepEqual(filterFriendEvents(ev, { friendsOnline: false }).map(e => e.type), ['jogando']);
  assert.deepEqual(filterFriendEvents(ev, { friendsPlaying: false }).map(e => e.type), ['online']);
  assert.deepEqual(filterFriendEvents(ev, { friendsFavoritesOnly: true, friendsFavorites: ['2'] }).map(e => e.friend.steamid), ['2']);
  assert.equal(filterFriendEvents(ev, { friendsFavoritesOnly: true, friendsFavorites: [] }).length, 0);
});

test('config: padrões e limpeza dos favoritos', () => {
  const c = cleanSettings({});
  assert.equal(c.friendsOnline, true);
  assert.equal(c.friendsPlaying, true);
  assert.equal(c.friendsFavoritesOnly, false);
  assert.deepEqual(c.friendsFavorites, []);
  assert.deepEqual(cleanSettings({ friendsFavorites: ['765', 'x', 765, ''] }).friendsFavorites, ['765']);
});

test('Guia: "No seu jogo" primeiro, até 3, rótulo N de M online', () => {
  const st = buildState([
    fr('1', 'jogando', game('Baldur’s Gate 3', '1086940')), fr('2', 'jogando', game('Hades II', '1145350')),
    fr('3', 'jogando', game('Celeste', '504230')), fr('4', 'jogando', game('Cardaire Eternal Aces')),
    fr('5', 'online'), fr('6', 'offline')
  ]);
  const b = guideBlock(st, { title: 'Cardaire  Eternal Aces' });
  assert.equal(b.show, true);
  assert.equal(b.label, '5 de 6 online');
  assert.equal(b.friends.length, 3);
  assert.equal(b.friends[0].steamid, '4');
  assert.equal(b.friends[0].noSeuJogo, true);
  assert.ok(b.friends.slice(1).every(f => !f.noSeuJogo));
  const byApp = guideBlock(st, { gameId: 'steam-504230' });
  assert.equal(byApp.friends[0].steamid, '3');
});

test('Guia: some sem ninguém jogando ou sem chave', () => {
  assert.equal(guideBlock(buildState([fr('1', 'online'), fr('2', 'offline')]), {}).show, false);
  assert.equal(guideBlock({ status: 'sem-chave', friends: [] }, {}).show, false);
  assert.equal(guideBlock(null, {}).show, false);
});

test('toast do amigo: avatar, jogo e capa no payload', () => {
  const p = buildToastPayload({ type: 'friend', kind: 'jogando', friend: { nome: 'Lia', avatar: 'https://avatars.steamstatic.com/a.jpg', jogo: { nome: 'Hades II', capa: 'https://cdn.cloudflare.steamstatic.com/x.jpg' } }, settings: {} });
  assert.deepEqual([p.friend, p.name, p.game, p.cover], ['jogando', 'Lia', 'Hades II', 'https://cdn.cloudflare.steamstatic.com/x.jpg']);
  assert.equal(buildToastPayload({ type: 'friend', kind: 'online', friend: { nome: 'Rafa' } }).friend, 'online');
});
