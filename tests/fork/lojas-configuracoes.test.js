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
