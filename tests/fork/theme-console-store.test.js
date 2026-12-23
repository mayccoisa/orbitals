'use strict';
// [FORK] Tema Console: regras puras da Loja (abas, deduplicação, ordenação, SteamID e detalhes).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const storeMod = require('../../renderer/fork/theme/console-store.js');
const { createStoreManager } = require('../../main/fork/store.js');

test('Loja Console: buildTabItems combina promoções e próximos lançamentos sem duplicar appid', () => {
  const data = {
    wishlist: [
      { appid: 10, name: 'Hades II', discountPct: 25, finalCents: 6674 },
      { appid: 20, name: 'Silksong', discountPct: 0, finalCents: 0, isComingSoon: true }
    ],
    wishlistDeals: [{ appid: 10, name: 'Hades II', discountPct: 25, finalCents: 6674 }],
    featuredDeals: [
      { appid: 10, name: 'Hades II (Destaque)', discountPct: 25, finalCents: 6674 },
      { appid: 30, name: 'Cyberpunk 2077', discountPct: 50, finalCents: 9995 },
      { appid: 40, name: 'Sem desconto', discountPct: 0, finalCents: 5000 }
    ],
    wishlistUpcoming: [{ appid: 20, name: 'Silksong', isComingSoon: true }],
    featuredUpcoming: [
      { appid: 20, name: 'Silksong', isComingSoon: true },
      { appid: 50, name: 'GTA VI', isComingSoon: true }
    ]
  };

  const deals = storeMod.buildTabItems(data, 'deals');
  assert.deepEqual(deals.map(x => x.appid), [10, 30]);
  assert.equal(deals[0].inWishlist, true, 'item da Wishlist fica marcado na aba Promoções');
  assert.equal(deals[1].inWishlist, undefined);

  const upcoming = storeMod.buildTabItems(data, 'upcoming');
  assert.deepEqual(upcoming.map(x => x.appid), [20, 50]);
  assert.equal(upcoming[0].inWishlist, true);
});

test('Loja Console: sortStoreItems ordena por desconto, menor preço e A-Z', () => {
  const list = [
    { appid: 1, name: 'Zelda-like', discountPct: 20, finalCents: 8000 },
    { appid: 2, name: 'Alan Wake 2', discountPct: 50, finalCents: 11000 },
    { appid: 3, name: 'Celeste', discountPct: 75, finalCents: 1499 }
  ];
  assert.deepEqual(storeMod.sortStoreItems(list, 'discount', 'deals').map(x => x.appid), [3, 2, 1]);
  assert.deepEqual(storeMod.sortStoreItems(list, 'price', 'deals').map(x => x.appid), [3, 1, 2]);
  assert.deepEqual(storeMod.sortStoreItems(list, 'name', 'deals').map(x => x.appid), [2, 3, 1]);
  assert.deepEqual(storeMod.sortStoreItems(list, 'discount', 'upcoming').map(x => x.appid), [1, 2, 3], 'Em breve preserva ordem cronológica fora de A-Z');

  const spNoQuery = storeMod.splitFeaturedAndGrid([1, 2, 3, 4, 5], false);
  assert.deepEqual(spNoQuery.featured, [1, 2, 3]);
  assert.deepEqual(spNoQuery.grid, [4, 5]);
  const spWithQuery = storeMod.splitFeaturedAndGrid([1, 2, 3, 4, 5], true);
  assert.deepEqual(spWithQuery.featured, []);
  assert.deepEqual(spWithQuery.grid, [1, 2, 3, 4, 5]);
});

test('Loja Console: matchLibraryByApp encontra por steam-appid ou título normalizado', () => {
  const libIdx = {
    byId: new Map([['pc:steam-1245620', { game: { id: 'pc:steam-1245620', title: 'Elden Ring' }, shelf: { id: 'steam' } }]]),
    byTitle: new Map([['eldenring', { game: { id: 'pc:steam-1245620' }, shelf: { id: 'steam' } }], ['hadesii', { game: { id: 'pc:hades2' }, shelf: { id: 'epic' } }]])
  };
  assert.equal(storeMod.matchLibraryByApp({ appid: 1245620, name: 'ELDEN RING™' }, libIdx).game.id, 'pc:steam-1245620');
  assert.equal(storeMod.matchLibraryByApp({ appid: 999, name: 'Hades II' }, libIdx).game.id, 'pc:hades2');
  assert.equal(storeMod.matchLibraryByApp({ appid: 888, name: 'Desconhecido' }, libIdx), null);
});

test('Loja Main: parseSteamIdInput, stripHtml, safeSteamAssetUrl e setConfig autoDetect', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-store-test-'));
  const steamDir = path.join(tmp, 'steam');
  fs.mkdirSync(path.join(steamDir, 'config'), { recursive: true });
  fs.writeFileSync(path.join(steamDir, 'config', 'loginusers.vdf'), `"users"\n{\n  "76561198012345678"\n  {\n    "AccountName" "maycon"\n    "PersonaName" "Maycon"\n    "MostRecent" "1"\n  }\n}\n`, 'utf8');

  try {
    const mgr = createStoreManager({ dataDir: tmp, log: () => {}, getSteamPath: () => steamDir });
    const { parseSteamIdInput, stripHtml, safeSteamAssetUrl } = mgr._internal;

    assert.equal(parseSteamIdInput('https://steamcommunity.com/profiles/76561198099999999/wishlist'), '76561198099999999');
    assert.equal(parseSteamIdInput('abc 76561198000000001 xyz'), '76561198000000001');
    assert.equal(stripHtml('<p>Ação &amp; RPG<br>Em promoção!</p>'), 'Ação & RPG\nEm promoção!');
    assert.equal(safeSteamAssetUrl('https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/10/header.jpg'), 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/10/header.jpg');
    assert.equal(safeSteamAssetUrl('https://evil.example.com/a.jpg'), '');

    const cleared = mgr.setConfig({ steamId: '' });
    assert.equal(cleared.steamId, '');
    const det = mgr.setConfig({ autoDetect: true });
    assert.equal(det.detected, true);
    assert.equal(det.steamId, '76561198012345678');
    assert.equal(det.accountName, 'Maycon');

    const bad = await mgr.getAppDetails({ appid: -5 });
    assert.equal(bad.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Loja Em breve omite símbolo da Steam e telas Console exibem só o símbolo quando há logo da plataforma', () => {
  const read = rel => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
  const storeSrc = read('renderer/fork/theme/console-store.js');
  assert.match(storeSrc, /st\.tab === 'upcoming' \? ''/, 'aba Em breve não exibe pill/símbolo da Steam');
  assert.doesNotMatch(storeSrc, /fkc-plat-inline"[^>]*>Steam/, 'pill da Loja não repete texto Steam ao lado do símbolo');
  assert.match(read('renderer/fork/theme/console-store-page.js'), /const soon = !!item\.isComingSoon \|\| !!\(st && st\.tab === 'upcoming'\);[\s\S]*\$\{soon \? '' : `<span class=\"fks-pill\">/, 'modal de oferta em Em breve não exibe pill da Steam');

  const gameSrc = read('renderer/fork/theme/console-game.js');
  assert.doesNotMatch(gameSrc, /fkc-plat-inline"[^>]*>'\s*:\s*''\}\$\{esc\(platName/, 'página do jogo exibe só o símbolo quando há logo');

  const libSrc = read('renderer/fork/theme/console-library.js');
  assert.match(libSrc, /const headTitle = platLogo\s*\?\s*`<h1 class="fkl-title"[^>]*><img class="fkl-head-logo"/, 'cabeçalho da plataforma na Biblioteca exibe só o símbolo quando há logo');

  const launchSrc = read('renderer/fork/theme/console-launch.js');
  assert.match(launchSrc, /dom\.platLogo\.hidden = false;\s*dom\.platName\.hidden = true;/, 'tela de carregamento oculta o nome quando há símbolo da plataforma');

  const profSrc = read('renderer/fork/theme/console-profile.js');
  assert.doesNotMatch(profSrc, /favPlatLogo \? `<img class="fkc-plat-inline"[^>]*>` : ''\}<span>\$\{esc\(favPlatName\)\}<\/span>/, 'KPI Plataforma favorita exibe só o símbolo quando há logo');

  const notifSrc = read('renderer/fork/theme/console-notifications.js');
  assert.match(notifSrc, /const eyebrow = \(!platLogoSrc && plat\)/, 'resumo de sessão não repete o nome da plataforma quando há símbolo');
});
