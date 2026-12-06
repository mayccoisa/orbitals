'use strict';
// [FORK] Página Perfil do Modo Desktop: topo do menu, carga sob demanda e o modelo comum com o Console.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const profile = require(path.join(ROOT, 'renderer/fork/theme/console-profile.js'));

const DATA = {
  summary: { totalSec: 100 * 3600, totalSessions: 12, activeDays: 5, streakDays: 3 },
  ach: { summary: { earned: 40, tiers: { platinum: 1, gold: 2, silver: 3, bronze: 4 } }, items: [] },
  rich: { year: 2026, platforms: [{ systemId: 'ps2', totalSec: 7200 }], topGamesAll: [{ id: 'g1', title: 'Jogo Um', totalSec: 3600 }], topGamesYear: [], recentSessions: [] },
  vault: { entries: [{ snapshots: [1, 2] }], external: [{ snapshots: [1] }] },
  timeline: { buckets: [{ key: '2026-12-05', totalSec: 60 }, { key: '2026-12-06', totalSec: 120 }] }
};
const CFG = { ui: { profileName: 'Ana', profileAvatar: 'fork/avatars/avatar-07.png' } };

test('modelo do perfil: Console e Desktop leem os mesmos números', () => {
  const ctx = { getConfig: () => CFG, getShelves: () => [{ id: 'ps2', name: 'PlayStation 2', games: [{ id: 'g1', title: 'Jogo Um' }] }] };
  const m = profile.profileModel(DATA, ctx, profile.indexEntries(ctx));
  assert.deepEqual(m.rank, profile.computeRank(100 * 3600, 40));
  assert.equal(m.displayName, 'Ana');
  assert.equal(m.avatarSrc, 'fork/avatars/avatar-07.png');
  assert.equal(m.favPlatName, 'PlayStation 2');
  assert.equal(m.favGameName, 'Jogo Um');
  assert.equal(m.vaultCount, 2);
  assert.equal(m.vaultSnaps, 3);
  assert.equal(m.weekTotal, 180);
  assert.equal(m.platCount + m.goldCount + m.silverCount + m.bronzeCount, 10);
  assert.match(read('renderer/fork/theme/console-profile.js'), /= profileModel\(data, ctx, idx\);/, 'o Console usa o mesmo modelo');
});

test('carga: página Perfil só sob demanda, fora do index.html', () => {
  assert.doesNotMatch(read('renderer/index.html'), /desktop-profile/);
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  assert.match(hub, /n\.src = 'fork\/desktop\/desktop-profile\.js'/);
  assert.match(hub, /if \(tabName === 'profile'\) \{/);
  const js = read('renderer/fork/desktop/desktop-profile.js');
  assert.match(js, /href: 'fork\/desktop\/desktop-profile\.css'/);
  assert.match(js, /if \(!window\.FORK_CONSOLE_PROFILE\) deps\.push/, 'não recarrega o módulo do Console');
});

test('menu: topo abre o Perfil e a versão com atualização fica no rodapé', () => {
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  const side = hub.slice(hub.indexOf('function renderSidebar'), hub.indexOf('let currentHeroList'));
  assert.match(side, /class="rc-brand" data-me>[\s\S]*FORK_DESKTOP_PROFILE\.topHtml\(state\.tab === 'profile'\)[\s\S]*FORK_NOTIFICATIONS/);
  const foot = side.slice(side.indexOf('rc-side-foot'));
  assert.match(foot, /<span>\$\{t\('Configurações'\)\}<\/span>[\s\S]*class="rc-side-ver"[\s\S]*ORBITALS_BRAND\.mark\(\)[\s\S]*rc-ver-badge \$\{hasUpd \? 'has-upd' : ''\}" data-nav="update"/);
  assert.match(side, /navBtn\('platforms', t\('Biblioteca'\)/);
  assert.doesNotMatch(side, /Fixados/);
});

test('topo do menu: nome e nível do perfil atual, creme quando a página está aberta', async () => {
  const win = {
    FORK_ESC: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
    FORK_CONSOLE_PROFILE: profile,
    boxshelf: {
      getConfig: async () => ({ config: CFG }),
      fork: { activitySummary: async () => DATA.summary, achievementsList: async () => DATA.ach }
    }
  };
  vm.runInNewContext(read('renderer/fork/desktop/desktop-profile.js'), { window: win, document: {}, console, Promise, Symbol, Object, Number, String, Math, Date, Array, isNaN, setTimeout });
  const dp = win.FORK_DESKTOP_PROFILE;
  assert.match(dp.topHtml(false), /data-nav="profile"[\s\S]*Perfil/);
  await dp.refreshTop();
  const lvl = profile.computeRank(100 * 3600, 40);
  const html = dp.topHtml(true);
  assert.match(html, /class="rc-me active" data-nav="profile"/);
  assert.match(html, /avatar-07\.png/);
  assert.match(html, />Ana</);
  assert.ok(html.includes(`Nível ${lvl.level} · ${lvl.title}`));
  assert.doesNotMatch(dp.topHtml(false), /rc-me active/);
});

test('Perfil: capa e sessão abrem a página do jogo pelo ctx.openDetails, e o Voltar retorna ao Perfil', () => {
  const js = read('renderer/fork/desktop/desktop-profile.js');
  assert.match(js, /class="dpf-top" data-dpf-game=/);
  assert.match(js, /button type="button" data-dpf-game=/);
  assert.match(js, /ctx\.openDetails\(e\.game, e\.shelf\)/);
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  assert.match(hub, /if \(state\.tab !== 'game'\) state\.gameFrom = \{ tab: state\.tab/, 'openGame guarda a aba de origem (profile)');
  assert.match(hub, /state\.tab = from\.tab \|\| 'home';/, 'closeGame volta para ela');
  assert.match(read('renderer/fork/desktop/desktop-profile.css'), /\.dpf-top:focus-visible, button\.dpf-sess:focus-visible,[^{]*\{\s*outline: 0; background: var\(--rcd-ink\); color: var\(--rcd-on-ink\);/);
});
