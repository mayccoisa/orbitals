'use strict';
// [FORK] Fatia 1 do IMPORTAR-LOJAS-PLAN, rodada A (só dados): o manager mescla os não instalados da Steam, a interface
// de hoje continua vendo só os instalados, Jogar num não instalado pede a instalação e o estado fica por conta.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const R = require('../../renderer/fork/util/lojas-rules.js');
const { createProfiles } = require('../../main/fork/profiles');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const tick = () => new Promise(r => setImmediate(r));
const plain = v => JSON.parse(JSON.stringify(v));
const same = (a, b, m) => assert.deepStrictEqual(plain(a), plain(b), m);

const NI = [
  { gameId: 'steam-10', appid: '10', title: 'Hades', installed: false, coverUrl: 'c10' },
  { gameId: 'steam-1', appid: '1', title: 'Já instalado', installed: false }
];

function boot({ extra = [], confirm = null, withRules = true, profile = { id: 'p1', name: 'A' }, gameStats = {} } = {}) {
  const calls = { actions: [], launches: [], updates: [], state: 0 };
  let steamListener = null, ctx = null;
  const hubEl = { classList: { contains: c => c === 'open', add() {}, remove() {} }, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [] };
  const shelves = [
    { id: 'pc', kind: 'steam', name: 'PC', games: [{ kind: 'steam', id: 'steam-1', appid: '1', title: 'Portal' }, { kind: 'steam', source: 'epic', id: 'epic-1', title: 'RL' }, ...extra] },
    { id: 'snes', kind: 'console', name: 'SNES', games: [{ kind: 'rom', id: 'snes:a', title: 'Mario' }] }
  ];
  const sb = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, performance: { now: () => 1 }, Promise,
    MutationObserver: class { observe() {} },
    document: {
      body: { children: [], classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, appendChild(e) { return e; }, contains: () => false },
      createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {} }),
      getElementById: id => (id === 'forkHub' ? hubEl : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}
    },
    boxshelf: { fork: {
      activitySummary: async () => ({}), activityByPlatform: async () => ({}), activityAllGames: async () => gameStats, platformMetaGet: async () => ({}),
      steamDownloadsState: async o => { calls.state++; calls.stateArg = o; return { notInstalled: NI }; },
      onSteamDownloadsChanged: fn => { steamListener = fn; },
      steamDownloadsAction: async o => { calls.actions.push(o); return { ok: true }; },
      profilesList: async () => ({ active: profile.id, accounts: [profile] }),
      onProfilesChanged() {},
      profilesUpdate: async o => { calls.updates.push(o); return o; }
    } },
    BS_FORK_BRIDGE: {
      getShelves: () => shelves, getConfig: () => ({ ui: { layoutMode: 'recomp-hub' } }), saveLayoutMode() {}, playSfx() {},
      isGuideBlocked: () => false, launchGame: g => { calls.launches.push(g.id); }
    },
    FORK_LAYOUT_RECOMP_HUB: { mount(_e, c) { ctx = c; }, unmount() {}, render() {}, handleAction: () => false }
  };
  sb.window = sb;
  if (confirm) sb.FORK_CONFIRM = confirm;
  if (withRules) vm.runInNewContext(read('renderer/fork/util/mesmo-jogo.js'), sb);
  if (withRules) vm.runInNewContext(read('renderer/fork/util/lojas-rules.js'), sb);
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sb);
  sb.FORK_HUB.init();
  sb.FORK_HUB.setLayout('recomp-hub', false);
  return { sb, calls, ctx: () => ctx, emit: s => steamListener && steamListener(s) };
}
const ids = p => p.games.map(g => g.id);

test('manager: com as regras carregadas, a lista completa traz os não instalados e a vista de hoje não', async () => {
  const h = boot();
  await tick(); await tick();
  const ctx = h.ctx();
  ctx.getStorePlatforms(); // primeira montagem: lê o estado da Steam uma vez, sem forçar a rede
  await tick(); await tick();
  assert.equal(h.calls.state, 1);
  assert.equal(h.calls.stateArg, undefined);
  const full = ctx.getStorePlatformsFull();
  const steam = full.find(p => p.id === 'steam');
  same(ids(steam), ['steam-1', 'steam-10'], 'o já instalado não duplica');
  assert.equal(steam.games[1].installed, false);
  assert.ok(ids(full.find(p => p.id === 'all')).includes('steam-10'));
  // a interface atual (Início, Continuar jogando, contagens, busca) só recebe os instalados
  for (const p of ctx.getStorePlatforms()) assert.ok(p.games.every(g => g.installed !== false), p.id);
  assert.equal(ctx.getStorePlatforms().find(p => p.id === 'all').games.length, 3);
  // evento da Steam com outra lista refaz a mescla; a mesma lista não refaz nada
  const before = ctx.getStorePlatformsFull();
  h.emit({ notInstalled: NI });
  assert.equal(ctx.getStorePlatformsFull(), before);
  h.emit({ notInstalled: [{ gameId: 'steam-30', appid: '30', title: 'Celeste' }] });
  same(ids(ctx.getStorePlatformsFull().find(p => p.id === 'steam')), ['steam-1', 'steam-30']);
});

test('manager: sem as regras carregadas (abertura) nada muda e Jogar segue igual', async () => {
  const h = boot({ withRules: false });
  await tick();
  const ctx = h.ctx();
  h.emit({ notInstalled: NI });
  assert.equal(ctx.getStorePlatformsFull(), ctx.getStorePlatforms());
  assert.ok(!ids(ctx.getStorePlatforms().find(p => p.id === 'all')).includes('steam-10'));
  assert.equal(h.calls.state, 0, 'não lê a Steam na abertura');
  await ctx.launchGame({ kind: 'steam', id: 'steam-1', appid: '1' }, null);
  same(h.calls.launches, ['steam-1']);
});

test('manager: Jogar num não instalado nunca lança, pede steam://install pela ação da Steam', async () => {
  const h = boot();
  await tick();
  const ctx = h.ctx();
  ctx.getStorePlatforms(); await tick(); await tick();
  const g = ctx.getStorePlatformsFull().find(p => p.id === 'all').games.find(x => x.id === 'steam-10');
  await ctx.launchGame(g, null);
  await ctx.installGame({ id: 'steam-77' });
  same(h.calls.launches, []);
  same(h.calls.actions, [{ action: 'install', appid: '10' }, { action: 'install', appid: '77' }]);
  same(await R.installGame({ steamDownloadsAction: async () => 'x' }, { id: 'epic-1' }), { ok: false }, 'só Steam com appid');
});

test('manager: preferência e selo Novo por conta, gravados pelo canal de perfil', async () => {
  const h = boot({ profile: { id: 'p2', name: 'B', showNotInstalled: { steam: true }, newSeen: { first: 1, seen: { 'steam-1': 1 }, opened: {}, bases: { 'i:steam': 1, 'o:steam': 1 } } } });
  await tick(); await tick();
  const ctx = h.ctx();
  ctx.getStorePlatforms(); await tick(); await tick();
  assert.equal(ctx.getShowNotInstalled('steam'), true);
  assert.equal(ctx.getShowNotInstalled('all'), false);
  ctx.setShowNotInstalled('all', true);
  assert.equal(ctx.getShowNotInstalled('all'), true);
  const showSave = h.calls.updates.find(u => u.showNotInstalled);
  same(showSave, { id: 'p2', showNotInstalled: { steam: true, all: true } });
  // a varredura gravou os jogos vistos depois da primeira: steam-10 é novo até abrir a página
  const seenSave = h.calls.updates.filter(u => u.newSeen).pop();
  assert.ok(seenSave && seenSave.newSeen.seen['steam-10']);
  assert.equal(ctx.isNewGame({ id: 'steam-10' }), true);
  assert.equal(ctx.isNewGame({ id: 'steam-1' }), false);
  ctx.markGameOpened({ id: 'steam-10' });
  assert.equal(ctx.isNewGame({ id: 'steam-10' }), false);
  assert.equal(h.calls.updates.pop().newSeen.opened['steam-10'], 1);
});

test('regras: a primeira varredura da conta não marca ninguém como novo', async () => {
  const saves = [];
  let changed = 0;
  const st = R.createStore({ profilesList: async () => ({ active: 'p1', accounts: [{ id: 'p1' }] }), profilesUpdate: async o => saves.push(o) }, () => changed++, () => 100);
  st.scan([{ isVirtualAll: true, games: [{ id: 'a' }] }]);
  assert.equal(saves.length, 0, 'antes de ler a conta não grava');
  await tick();
  assert.equal(changed, 1);
  st.scan([{ isVirtualAll: true, games: [{ id: 'a' }] }]);
  same(saves[0], { id: 'p1', newSeen: { first: 100, seen: { a: 100 }, opened: {}, bases: { 'i:': 1 } } });
  assert.equal(st.isNew({ id: 'a' }), false);
});

test('profiles: showNotInstalled e newSeen ficam por conta, limpos e no disco', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-lojas-'));
  try {
    const p = createProfiles({ dataDir: dir, now: () => 1000, initial: () => ({ name: 'A' }) });
    await p.add({ name: 'B' });
    await p.update('p1', { showNotInstalled: { steam: true, all: true, 'x y': true, epic: 'sim' }, newSeen: { first: 5, seen: { 'steam-10': 9, bad: 'x' }, opened: { 'steam-10': 7 } } });
    await p.flush();
    const disk = JSON.parse(fs.readFileSync(p.file, 'utf8'));
    const a = disk.accounts.find(x => x.id === 'p1'), b = disk.accounts.find(x => x.id === 'p2');
    same(a.showNotInstalled, { steam: true, all: true });
    same(a.newSeen, { first: 5, seen: { 'steam-10': 9 }, opened: { 'steam-10': 1 }, bases: {} });
    assert.equal(b.showNotInstalled, undefined, 'a outra conta não herda');
    // a leitura devolve cópia: mexer nela não muda o estado
    const l = await p.list();
    l.accounts[0].showNotInstalled.epic = true;
    same((await p.list()).accounts[0].showNotInstalled, { steam: true, all: true });
    // outro processo lê o mesmo arquivo
    const q = createProfiles({ dataDir: dir });
    same((await q.active()).showNotInstalled, { steam: true, all: true });
    // atualizar só o nome não apaga as preferências
    await p.update('p1', { name: 'A2' });
    same((await p.active()).newSeen.seen, { 'steam-10': 9 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('IPC e carga: o update de perfil repassa os campos novos e as regras não entram na abertura', () => {
  assert.match(read('main/fork/index.js'), /showNotInstalled: p\.showNotInstalled, newSeen: p\.newSeen/);
  const html = read('renderer/index.html');
  assert.doesNotMatch(html, /lojas-rules\.js/);
  const mgr = read('renderer/fork/layouts/manager.js');
  assert.match(mgr, /'fork\/util\/lojas-rules\.js',/, 'Console carrega sob demanda');
  assert.match(mgr, /add\('script', \{ src: 'fork\/util\/lojas-rules\.js' \}\)/, 'Desktop carrega sob demanda');
});

test('manager: horas por biblioteca saem das sessões; a de PC vai para a loja do jogo e nada conta duas vezes', async () => {
  const st = (systemId, yearSec, totalSec) => ({ systemId, yearSec, totalSec, sessions: 1, lastMs: 1, title: 'x' });
  const h = boot({ gameStats: {
    'steam-1': st('pc', 100, 150), 'steam-999': st('pc', 10, 10), // 999 já saiu da biblioteca
    'epic-1': st('pc', 7, 7), 'snes:a': st('snes', 5, 50), 'playnite:x': st('pc', 1000, 1000)
  } });
  await tick(); await tick(); await tick();
  const p = h.ctx().getPlatformStats();
  assert.equal(p.steam.yearSec, 110, 'a sessão gravada como pc soma na Steam');
  assert.equal(p.steam.totalSec, 160);
  assert.equal(p.epic.yearSec, 7);
  assert.equal(p.snes.yearSec, 5);
  assert.equal(p.all.yearSec, 1122, 'Toda a Biblioteca soma cada sessão uma vez');
  assert.equal(p.all.totalSec, 1217);
});

test('card único (D9): instalado em duas lojas vira um card, e Jogar pergunta a loja', async () => {
  const asked = [];
  const h = boot({
    extra: [{ kind: 'steam', source: 'epic', id: 'epic-p', title: 'Portal™' }],
    gameStats: { 'epic-p': { systemId: 'pc', totalSec: 9, sessions: 1, lastMs: 50 } },
    confirm: { pick: async o => { asked.push(plain(o)); return 'epic-p'; } }
  });
  await tick(); await tick(); await tick();
  const ctx = h.ctx(), full = ctx.getStorePlatformsFull();
  const all = ids(full.find(p => p.id === 'all'));
  assert.ok(all.includes('epic-p') && !all.includes('steam-1'), 'fica a cópia jogada por último');
  assert.ok(ids(full.find(p => p.id === 'steam')).includes('steam-1'), 'a loja continua com o dela');
  await ctx.launchGame({ id: 'steam-1', title: 'Portal' }, null);
  same(asked[0].options, [{ id: 'epic-p', label: 'Epic Games' }, { id: 'steam-1', label: 'Steam' }]);
  same(h.calls.launches, ['epic-p']);
});

test('card único (D9): com uma cópia só instalada, Jogar e abrir usam essa sem perguntar', async () => {
  const h = boot({ extra: [{ kind: 'steam', source: 'epic', id: 'epic-h', title: 'Hades' }], confirm: { pick: async () => { throw new Error('não devia perguntar'); } } });
  await tick();
  const ctx = h.ctx();
  ctx.getStorePlatforms(); await tick(); await tick();
  const ni = ctx.getStorePlatformsFull().find(p => p.id === 'steam').games.find(g => g.id === 'steam-10');
  assert.equal(ni.installed, false);
  assert.equal(ctx.installedCopy(ni).id, 'epic-h');
  await ctx.launchGame(ni, null);
  same(h.calls.launches, ['epic-h']);
  same(h.calls.actions, []);
  same(R.storesFact(ctx, ni), ['Lojas', 'Epic Games (instalado), Steam']);
});
