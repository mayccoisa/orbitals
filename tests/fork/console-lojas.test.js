'use strict';
// [FORK] Lojas no Console (IMPORTAR-LOJAS-PLAN D1, D2, D16, D17, D18; rascunho orbitals-lojas, telas 4, 5 e 10)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../../renderer/fork/theme');
globalThis.FORK_LOJAS_RULES = require('../../renderer/fork/util/lojas-rules.js');
if (!globalThis.CSS) globalThis.CSS = { escape: s => String(s) };
const lib = require(path.join(DIR, 'console-library.js'));
const game = require(path.join(DIR, 'console-game.js'));

const own = (id, extra) => Object.assign({ id, title: 'Jogo ' + id, kind: 'steam' }, extra);
function plats() {
  const steam = [own('steam-1'), own('steam-2', { installed: false }), own('steam-3', { installed: false })];
  const ps2 = [{ id: 'r1', title: 'ROM 1' }, { id: 'r2', title: 'ROM 2' }];
  return [
    { id: 'steam', name: 'Steam', games: steam },
    { id: 'ps2', name: 'PS2', games: ps2 },
    { id: 'all', isVirtualAll: true, name: 'Todos os jogos', games: steam.concat(ps2) }
  ];
}
function fakeCtx(news) {
  const prefs = {};
  const calls = [];
  return {
    prefs, calls,
    getStorePlatformsFull: plats,
    getStorePlatforms: () => plats().map(p => ({ ...p, games: p.games.filter(g => g.installed !== false) })),
    getConfig: () => ({ ui: {} }),
    getGameStats: () => ({}),
    getPlatformStats: () => ({}),
    getShelves: () => [],
    isNewGame: g => (news || []).includes(g.id),
    getShowNotInstalled: id => !!prefs[id],
    setShowNotInstalled: (id, on) => { calls.push([id, on]); prefs[id] = on; }
  };
}
// DOM mínimo: a biblioteca só escreve o HTML no .fkl e procura elementos que aqui não existem
function fakeHost() {
  const wrap = { innerHTML: "", classList: { toggle() {} }, querySelector: () => null, querySelectorAll: () => [] };
  return { wrap, innerHTML: '', querySelector: sel => (sel === '.fkl' ? wrap : null), querySelectorAll: () => [], contains: () => true };
}
const engine = { focused: () => null, enterGroup() {}, focus() {}, handle: () => true };

test('Menu na grade da Steam grava o controle e redesenha com os não instalados', () => {
  const ctx = fakeCtx(['steam-2']);
  const host = fakeHost();
  lib.mount(host, ctx, engine);
  try {
    lib.openPlatform('steam');
    let html = host.wrap.innerHTML;
    assert.equal((html.match(/class="fkl-tile[ "]/g) || []).length, 1, 'desligado: só o instalado');
    assert.match(html, /class="fkc-btn fkl-ni-btn" data-lib-ni="steam" aria-pressed="false"/);
    assert.match(html, /fkl-sort-btn[^>]*>[^<]*<\/button><button type="button" class="fkc-btn fkl-ni-btn/, 'ao lado de Ordenar');
    assert.match(html, /<span class="fkl-ni-n">2<\/span>/);
    assert.match(html, /data-fx-hints="ok:Ver detalhes;x:Ordenar;menu:Não instalados;back:Plataformas/);
    assert.equal(lib.handleAction('menu', engine), true);
    assert.deepEqual(ctx.calls, [['steam', true]]);
    html = host.wrap.innerHTML;
    assert.equal((html.match(/class="fkl-tile[ "]/g) || []).length, 3, 'ligado: os três');
    assert.match(html, /fkl-ni-btn on" data-lib-ni="steam" aria-pressed="true"/);
    assert.match(html, /class="fkl-tile is-ni"[^>]*aria-label="Jogo steam-2, não instalado, novo"/);
    assert.match(html, /<span class="fkl-ni-chip">[\s\S]*?Não instalado<\/span><span class="fkl-new">Novo<\/span>/);
    assert.match(html, /<span class="fkl-hours">[\s\S]*?Não instalado<\/span>/);
    lib.handleAction('menu', engine);
    assert.deepEqual(ctx.calls[1], ['steam', false]);
  } finally { lib.unmount(); }
});

test('Todos os jogos: o controle fica no fim da linha de abas e grava em "all"', () => {
  const ctx = fakeCtx();
  const host = fakeHost();
  lib.mount(host, ctx, engine);
  try {
    lib.openPlatform('all');
    const html = host.wrap.innerHTML;
    // H12: sem glifo RT na linha de abas; o controle fica logo depois da última aba
    assert.match(html, /<\/button><button type="button" class="fkc-btn fkl-ni-btn" data-lib-ni="all"[^>]*data-fx-group="lib-tabs"[\s\S]*?<\/nav>/);
    assert.doesNotMatch(html.slice(0, html.indexOf('</nav>')), /data-fkc-glyph/);
    lib.handleAction('menu', engine);
    assert.deepEqual(ctx.calls, [['all', true]]);
  } finally { lib.unmount(); }
});

test('biblioteca sem não instalados não mostra o controle e o Menu não grava nada', () => {
  const ctx = fakeCtx();
  const host = fakeHost();
  lib.mount(host, ctx, engine);
  try {
    lib.openPlatform('ps2');
    assert.doesNotMatch(host.wrap.innerHTML, /fkl-ni-btn|menu:Não instalados/);
    lib.handleAction('menu', engine);
    assert.deepEqual(ctx.calls, []);
  } finally { lib.unmount(); }
});

test('lombadas: instalados de total na loja; total e novos no console de ROM (D16, D17)', () => {
  const ctx = fakeCtx(['r2']);
  const [steam, ps2] = plats();
  assert.equal(lib.spineCount(steam, ctx).txt, '1 de 3 instalados');
  assert.equal(lib.spineCount(ps2, ctx).txt, '2 jogos · 1 novo');
  assert.equal(lib.menuToggle(ctx, 'steam'), true);
  assert.equal(lib.menuToggle(ctx, 'steam'), false);
  assert.equal(lib.menuToggle(null, 'steam'), null);
});

test('página do jogo não instalado: Instalar chama installGame, sem Saves e Mods', () => {
  const calls = [];
  const ctx = { installGame: g => { calls.push(g.id); return Promise.resolve(true); }, launchGame: () => { throw new Error('não pode lançar'); } };
  const g = own('steam-2', { installed: false });
  game.installAction(ctx, g);
  assert.deepEqual(calls, ['steam-2']);
  assert.equal(game.installAction({}, g), false);
  assert.deepEqual(game.tabsOf(g).map(t => t.id), ['overview', 'achievements', 'activity', 'captures', 'about', 'manual']);
  assert.equal(game.tabsOf(own('steam-1')).length, game.TABS.length);
  assert.deepEqual(game.sectionsOf(g).map(t => t.id), ['achievements', 'activity', 'captures', 'about', 'manual'], 'Palco: sem cartão Saves nem Mods (P1)');
  assert.equal(game.cycleTab('captures', 1, game.sectionsOf(g)), 'about');
  assert.equal(game.cycleTab('manual', 1, game.sectionsOf(g)), 'achievements', 'na seção, LB/RB não passa pelo Palco (P3)');
});

test('página do jogo não instalado: botão Instalar sem glifo (D18), nota da loja, Nunca jogado e Na conta desde', () => {
  const ov = fs.readFileSync(path.join(DIR, 'console-game-overview.js'), 'utf8');
  const niBtn = ov.match(/if \(ni \|\| id === 'play'\) return ([^\n]*)/);
  assert.ok(niBtn, 'ramo do não instalado');
  assert.doesNotMatch(niBtn[1], /glyphOf|fkc-g/, 'D18: sem o glifo A dentro do Instalar');
  assert.match(ov, /lbl = ni \? t\('Instalar'\) : t\('Jogar'\)/, 'o rodapé começa com A Instalar');
  assert.match(ov, /data-fx-hints="\$\{HINT_ACT\(ok\)\}"/);
  assert.match(ov, /const HINT_ACT = \(ok\) => `ok:\$\{ok\};/);
  assert.match(fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8'), /t\('Você tem este jogo na \{loja\}\.', \{ loja: esc\(store\) \}\)\}<br>\$\{t\('Instalar abre a \{loja\}\.', \{ loja: esc\(store\) \}\)/, 'nota da loja em Sobre o jogo');
  assert.match(ov, /\[l\(t\('Nunca jogado'\)\), since \? `\$\{l\(t\('Na conta desde'\)\)\}/, 'linha de tempo do não instalado');
  const gs = fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8');
  assert.match(gs, /if \(isNi\(game\)\) \{ installAction\(ctx, game\); return; \}[\s\S]{0,260}close\(\); if \(ctx\.launchGame\)/, 'Instalar não lança');
  assert.match(gs, /ctx\.markGameOpened\(game\);[\s\S]{0,200}querySelector\('\.fkl-new'\)[\s\S]{0,40}nv\.remove\(\)/, 'abrir a página tira o Novo, também do cartaz de origem');
});
