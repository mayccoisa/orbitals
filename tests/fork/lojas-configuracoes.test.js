'use strict';
// IMPORTAR-LOJAS-PLAN D15: Configurações › Biblioteca ganha "Jogos não instalados" nos dois modos, com o mesmo
// valor do controle de dentro da biblioteca (ctx.getShowNotInstalled / setShowNotInstalled).
const test = require('node:test');
const assert = require('node:assert');

globalThis.window = globalThis;
const LR = require('../../renderer/fork/util/lojas-rules.js');
globalThis.FORK_LOJAS_RULES = LR;

const g = (id, installed) => ({ id, installed });
function fakeCtx(prefs = {}) {
  const calls = [];
  const plats = [
    { id: 'steam', name: 'Steam', games: [g('a', true), g('b', false), g('c', false)] },
    { id: 'epic', name: 'Epic Games', games: [g('d', true)] },
    { id: 'snes', name: 'SNES', games: [g('e', true)] }
  ];
  return {
    calls, prefs,
    getStorePlatformsFull: () => plats,
    getShowNotInstalled: id => !!prefs[id],
    setShowNotInstalled: (id, on) => { calls.push([id, on]); if (on) prefs[id] = true; else delete prefs[id]; }
  };
}
const CONTA = { steamId: '76561190000000001', hasApiKey: true };

test('regras: só Steam com SteamID e chave conta como loja com conta', () => {
  assert.deepStrictEqual(LR.accountStores(CONTA), ['steam']);
  assert.deepStrictEqual(LR.accountStores({ steamId: '1' }), []);
  assert.deepStrictEqual(LR.accountStores({}), []);
  const rows = LR.settingsRows(fakeCtx({ steam: true }), ['steam']);
  assert.deepStrictEqual(rows.map(r => [r.id, r.on, r.sub]), [['all', false, '3 de 5 instalados'], ['steam', true, '1 de 3 instalados']]);
  assert.deepStrictEqual(LR.settingsRows(fakeCtx(), []), []);
  // O manager já entrega a plataforma "all" pronta: a contagem usa ela e não soma tudo de novo.
  const comAll = fakeCtx();
  const plats = comAll.getStorePlatformsFull();
  comAll.getStorePlatformsFull = () => [{ id: 'all', games: [].concat(...plats.map(p => p.games)) }].concat(plats);
  assert.strictEqual(LR.settingsRows(comAll, ['steam'])[0].sub, '3 de 5 instalados');
  assert.deepStrictEqual(LR.settingsRows(null, ['steam']), []);
});

test('Desktop: linhas certas, contagem e interruptor chama setShowNotInstalled com o id', async () => {
  require('../../renderer/fork/recomp/recomp-setrows.js');
  require('../../renderer/fork/local/fan-games-ui.js');
  require('../../renderer/fork/desktop/desktop-settings-native.js');
  const nat = globalThis.FORK_DESKTOP_SETTINGS_NATIVE;
  const ctx = fakeCtx();
  const html = nat.render('library', { lojas: ctx, steamDl: { config: CONTA } });
  assert.match(html, /Jogos não instalados/);
  assert.match(html, /data-cfg="lojas\.notInstalled"[^>]*data-dn-sw="ni:all"/);
  assert.match(html, /data-dn-sw="ni:steam"/);
  assert.ok(!/data-dn-sw="ni:(epic|snes)"/.test(html), 'Epic sem conta e console de ROM ficam de fora');
  assert.match(html, /3 de 5 instalados/);
  assert.match(html, /1 de 3 instalados/);
  const msg = await nat._onSwitch('ni:steam', true, { lojas: ctx });
  assert.deepStrictEqual(ctx.calls, [['steam', true]]);
  assert.ok(msg);
  assert.match(nat.render('library', { lojas: ctx, steamDl: { config: CONTA } }), /aria-checked="true"[^>]*data-dn-sw="ni:steam"/);
  const vazio = nat.render('library', { lojas: ctx, steamDl: { config: {} } });
  assert.match(vazio, /Nenhuma loja com conta ainda/);
  assert.ok(!/data-dn-sw="ni:/.test(vazio));
});

test('Console: linhas certas, contagem e ação alterna o mesmo valor', async () => {
  const ctx = fakeCtx({ all: true });
  globalThis.FORK_CONSOLE = { getCtx: () => ctx };
  globalThis.boxshelf = { fork: { steamDownloadsState: async () => ({ config: CONTA }) } };
  const nat = require('../../renderer/fork/theme/console-settings-native.js');
  await nat.load();
  const ni = nat.rows('stores').filter(r => r.cfg === 'lojas.notInstalled');
  assert.deepStrictEqual(ni.map(r => [r.id, r.type, r.on]), [['ni:all', 'toggle', true], ['ni:steam', 'toggle', false]]);
  assert.strictEqual(ni[0].section, 'Jogos não instalados');
  assert.match(ni[0].sub, /3 de 5 instalados/);
  assert.match(ni[1].sub, /1 de 3 instalados/);
  await nat.act('stores', 'ni:steam', () => {});
  await nat.act('stores', 'ni:all', () => {});
  assert.deepStrictEqual(ctx.calls, [['steam', true], ['all', false]]);
  globalThis.boxshelf = { fork: { steamDownloadsState: async () => ({ config: {} }) } };
  await nat.load();
  const vazio = nat.rows('stores').filter(r => r.cfg === 'lojas.notInstalled');
  assert.deepStrictEqual(vazio.map(r => [r.type, r.title]), [['note', 'Nenhuma loja com conta ainda']]);
});

// ---- Contas das lojas (fatias 3 e 4) ----
const CONTAS = {
  stores: { epic: { connected: true, user: 'Jogadora <b>', count: 3, fetchedAt: Date.now() }, gog: { connected: false } },
  owned: { epic: [{ gameId: 'd', title: 'Já instalado' }, { gameId: 'epic-novo', title: 'Novo', coverUrl: 'https://cdn1.epicgames.com/n.jpg', minutes: 30 }], gog: [{ gameId: 'gog-1', title: 'Bruxo' }] }
};

test('mesclagem: conta da Epic entra na estante dela sem duplicar o instalado, e a GOG sem nada instalado ganha estante no lugar certo', () => {
  const antes = fakeCtx().getStorePlatformsFull();
  const out = LR.mergeOwned(antes, CONTAS.owned);
  assert.deepStrictEqual(out.map(p => p.id), ['steam', 'epic', 'gog', 'snes']);
  assert.deepStrictEqual(out[1].games.map(x => [x.id, x.installed !== false]), [['d', true], ['epic-novo', false]]);
  assert.deepStrictEqual([out[1].games[1].source, out[1].games[1].minutes, out[1].games[1].art.front], ['epic', 30, 'https://cdn1.epicgames.com/n.jpg']);
  assert.strictEqual(antes[1].games.length, 1, 'a estante original não muda');
  assert.strictEqual(LR.mergeOwned(antes, null), antes);
});

test('nome da loja vem da origem do jogo, não da estante nem do kind (todo jogo de loja tem kind steam)', () => {
  const todos = { id: 'all', name: 'Toda a Biblioteca' };
  assert.deepStrictEqual([['epic', 'epic-x'], ['gog', 'gog-1'], ['xbox', 'xbox-y'], ['steam', 'steam-10'], [undefined, 'steam-10']].map(([source, id]) => LR.storeName({ kind: 'steam', source, id }, todos)),
    ['Epic Games', 'GOG Galaxy', 'Xbox / Game Pass', 'Steam', 'Steam']);
  assert.strictEqual(LR.storeName({ source: 'ubisoft', id: 'u' }, { name: 'Ubisoft Connect' }), 'Ubisoft Connect');
});

test('instalar jogo da Epic ou da GOG pede ao processo principal pelo id, nunca pela Steam', async () => {
  const pedidos = [];
  const f = { lojasInstall: async id => { pedidos.push(['loja', id]); return { ok: true }; }, steamDownloadsAction: async o => { pedidos.push(['steam', o.appid]); return { ok: true }; } };
  await LR.installGame(f, { id: 'gog-1207658924', source: 'gog', installed: false });
  await LR.installGame(f, { id: 'steam-10', source: 'steam', appid: '10', installed: false });
  assert.deepStrictEqual(pedidos, [['loja', 'gog-1207658924'], ['steam', '10']]);
});

test('Contas das lojas: Desktop e Console têm Entrar, Atualizar e Desconectar, e o interruptor da Epic aparece com conta', async () => {
  require('../../renderer/fork/util/lojas-contas.js');
  const ctx = fakeCtx(), pedidos = [];
  globalThis.FORK_CONSOLE = { getCtx: () => ctx };
  globalThis.boxshelf = { fork: { steamDownloadsState: async () => ({ config: {} }), lojasState: async () => CONTAS, lojasLogin: async id => { pedidos.push('login ' + id); return { ok: false, code: 'cancelado' }; }, lojasRefresh: async id => { pedidos.push('lista ' + id); return { ok: true, count: 3 }; }, lojasLogout: async id => { pedidos.push('sair ' + id); return { ok: true }; } } };
  const desk = globalThis.FORK_DESKTOP_SETTINGS_NATIVE;
  await desk.load();
  const html = desk.render('library', { lojas: ctx, steamDl: { config: {} } });
  for (const a of ['lc:atualizar:epic', 'lc:sair:epic', 'lc:entrar:gog']) assert.ok(html.includes(`data-dn-act="${a}"`), a);
  assert.ok(!html.includes('lc:sair:gog'));
  assert.ok(html.includes('Jogadora &lt;b&gt;') && !html.includes('Jogadora <b>'), 'o nome da conta vem de fora e sai escapado');
  assert.match(html, /data-dn-sw="ni:epic"/);

  const nat = require('../../renderer/fork/theme/console-settings-native.js');
  await nat.load();
  const ids = nat.rows('stores').filter(r => /^lojas\.(conta|sair)$/.test(r.cfg || '')).map(r => [r.id, r.btn]);
  assert.deepStrictEqual(ids, [['lc:atualizar:epic', 'Atualizar'], ['lc:sair:epic', 'Desconectar'], ['lc:entrar:gog', 'Entrar']]);
  assert.strictEqual(await nat.act('stores', 'lc:atualizar:epic', () => {}), 'Epic Games: 3 jogos na conta.');
  assert.strictEqual(await nat.act('stores', 'lc:entrar:gog', () => {}), '', 'fechar a janela não é erro');
  globalThis.FORK_CONFIRM = { ask: async () => false };
  await nat.act('stores', 'lc:sair:epic', () => {});
  globalThis.FORK_CONFIRM = { ask: async () => true };
  assert.strictEqual(await nat.act('stores', 'lc:sair:epic', () => {}), 'Epic Games desconectada.');
  assert.deepStrictEqual(pedidos, ['lista epic', 'login gog', 'sair epic'], 'só desconecta depois do sim');
});

test('linha da loja: sessão vencida oferece Entrar de novo e mantém o Desconectar', () => {
  const C = globalThis.FORK_LOJAS_CONTAS;
  const v = C.view({ stores: { epic: { connected: true, expired: true, count: 9 } } }, 'epic');
  assert.deepStrictEqual([v.act, v.btn, v.warn, v.sair], ['entrar', 'Entrar de novo', true, true]);
  assert.match(C.falha('sem-app', 'GOG Galaxy'), /GOG Galaxy/);
  assert.match(C.falha('qualquer', 'GOG'), /Não deu para falar com a GOG/);
});
