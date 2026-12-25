'use strict';
// [FORK] IMPORTAR-LOJAS-PLAN rodada B (Desktop): grade com não instalados, controle, selos e carga sob demanda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const L = require('../../renderer/fork/desktop/desktop-lojas.js');
const R = require('../../renderer/fork/desktop/desktop-game-rules.js');

const steam = {
  id: 'steam', name: 'Steam', games: [
    { id: 'steam-1', title: 'Hades' },
    { id: 'steam-2', title: 'Hollow Knight', installed: false },
    { id: 'steam-3', title: 'Terraria', installed: false }
  ]
};
const ps2 = { id: 'ps2', name: 'PlayStation 2', games: [{ id: 'r1', title: 'Okami', kind: 'rom' }] };
const allShelf = { id: 'all', isVirtualAll: true, games: steam.games.concat(ps2.games) };

function fakeCtx(prefs = {}, news = []) {
  return {
    getStorePlatformsFull: () => [allShelf, steam, ps2],
    getPlatformMeta: () => ({ steam: { name: 'Steam', short: 'Steam' } }),
    getShowNotInstalled: id => !!prefs[id],
    isNewGame: g => news.includes(g.id)
  };
}

test('flatten ignora estantes virtuais e repete a forma do allGamesFlat', () => {
  const out = L.flatten([allShelf, steam, ps2], {});
  assert.deepEqual(out.map(x => x.g.id), ['steam-1', 'steam-2', 'steam-3', 'r1']);
  assert.equal(out[0].platId, 'steam');
  assert.equal(out[3].sysName, 'PlayStation 2');
});

test('libAll: não instalados só entram com a preferência da biblioteca ligada', () => {
  assert.deepEqual(L.libAll(fakeCtx(), 'steam', null).map(x => x.g.id), ['steam-1', 'r1']);
  assert.deepEqual(L.libAll(fakeCtx({ steam: true }), 'steam', null).map(x => x.g.id), ['steam-1', 'steam-2', 'steam-3', 'r1']);
  // cada biblioteca tem a sua preferência: ligar na Steam não liga na Toda a Biblioteca
  assert.equal(L.libAll(fakeCtx({ steam: true }), 'all', null).length, 2);
  // sem a API nova, devolve a lista de sempre
  const fallback = [{ g: { id: 'x' } }];
  assert.equal(L.libAll({}, 'steam', fallback), fallback);
});

test('subtítulo da biblioteca (telas 1, 2 e 9)', () => {
  const c = { total: 412, installed: 128, hidden: 284, nNew: 0 };
  assert.equal(L.subLabel(c, true), '412 jogos · 128 instalados · 284 não instalados');
  assert.equal(L.subLabel(c, false), '128 jogos instalados');
  assert.equal(L.subLabel({ total: 460, installed: 164, hidden: 296, nNew: 4 }, true), '460 jogos · 164 instalados · 4 novos');
  assert.equal(L.subLabel({ total: 36, installed: 36, hidden: 0, nNew: 2 }, false), '36 jogos · 2 novos');
  assert.equal(L.subLabel({ total: 1, installed: 1, hidden: 0, nNew: 0 }, false), '1 jogo');
});

test('contagem dos cards da tela Biblioteca (tela 6)', () => {
  assert.equal(L.platCountHtml({ total: 412, installed: 128, hidden: 284, nNew: 3 }), '<em>128</em> de 412 instalados');
  assert.equal(L.platCountHtml({ total: 36, installed: 36, hidden: 0, nNew: 2 }), '36 jogos · <em>2 novos</em>');
  assert.equal(L.platCountHtml({ total: 7, installed: 7, hidden: 0, nNew: 0 }), '7 jogos');
});

test('counts usa o selo Novo do ctx', () => {
  const items = L.flatten([steam], {});
  assert.deepEqual(L.counts(items, g => g.id === 'steam-2'), { total: 3, installed: 1, hidden: 2, nNew: 1 });
});

test('controle "Mostrar não instalados": estado ligado em creme e o clique pede o oposto', () => {
  const off = L.toggleHtml(false, 284);
  assert.match(off, /class="dkl-tg"/);
  assert.match(off, /data-dkl-show="1"/);
  assert.match(off, /aria-pressed="false"/);
  assert.match(off, /Mostrar não instalados<span class="dkl-n">284<\/span>/);
  const on = L.toggleHtml(true, 284);
  assert.match(on, /class="dkl-tg on"/);
  assert.match(on, /data-dkl-show="0"/);
  const css = read('renderer/fork/desktop/desktop-lojas.css');
  assert.match(css, /\.dkl-tg\.on, \.dkl-tg\.on:hover \{ background: #f3efe8; color: #14151a; \}/);
});

test('CSS: capa apagada, hover, selos e regras visuais', () => {
  const css = read('renderer/fork/desktop/desktop-lojas.css');
  assert.match(css, /filter: grayscale\(\.85\) brightness\(\.5\)/);
  assert.match(css, /:hover[^{]*\{ filter: grayscale\(\.3\) brightness\(\.8\); \}/);
  assert.match(css, /\.dkl-badge \{ position: absolute; left: 10px; bottom: 10px;/);
  assert.match(css, /\.dkl-nv \{ position: absolute; top: 10px; right: 10px;/);
  // o selo Novo fica fora do filtro da capa (o filtro só pega o que não é span nem botão)
  assert.match(css, /\.rc-card-art > :not\(span\):not\(button\) \{ filter/);
  for (const m of css.matchAll(/font-weight:\s*(\d+)/g)) assert.ok(Number(m[1]) <= 600, 'peso acima de 600');
  assert.doesNotMatch(css.replace(/box-shadow: var\(--fk-anel-faixa\)/g, ''), /box-shadow/); // a faixa do anel de foco não é sombra
  assert.doesNotMatch(css, /border-left/);
});

test('carga sob demanda: fora da abertura, junto com o CSS do Desktop', () => {
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  assert.match(hub, /'fork\/desktop\/desktop-lojas\.css', 'fork\/desktop\/desktop-lojas\.js'[,\]]/);
  assert.match(hub, /FORK_DESKTOP_LOJAS\.ensure\(ctx\)/);
  assert.match(hub, /LJ\.libAll\(ctx, state\.libFilterSys, allGamesFlat\(\)\)/);
  assert.match(hub, /LJ\.decorate\(mainEl, tabName, ctx, state\)/);
  const html = read('renderer/index.html');
  assert.doesNotMatch(html, /desktop-lojas/);
  const js = read('renderer/fork/desktop/desktop-lojas.js');
  assert.match(js, /fork\/util\/lojas-rules\.js/);
  assert.ok(Buffer.byteLength(js) + Buffer.byteLength(read('renderer/fork/desktop/desktop-lojas.css')) < 60 * 1024);
});

test('página do jogo não instalado: faixa e "Sua cópia" (tela 3)', () => {
  const strip = R.statStrip({ notInstalled: true });
  assert.equal(strip.find(x => x.id === 'time').value, 'Nunca jogado');
  assert.equal(strip.find(x => x.id === 'disk').value, 'Não instalado');
  assert.equal(R.statStrip({ sizeBytes: 0 }).find(x => x.id === 'disk').value, 'Sem tamanho');
  const checks = R.copyChecks({ notInstalled: true, store: 'Steam' });
  assert.deepEqual(checks.map(c => [c.label, c.ok]), [['Na conta', true], ['Instalação', false], ['Save no Cofre', false]]);
  assert.equal(checks[1].sub, 'Abre a Steam para instalar');
  assert.equal(checks[2].sub, 'Depois de instalar');
});

test('página do jogo: Instalar no lugar de Jogar, sem glifo do controle (D18), e marca como aberto', () => {
  const g = read('renderer/fork/desktop/desktop-game.js');
  assert.match(g, /data-dg="install">\$\{ICONS\.dl\}<span>\$\{t\('Instalar'\)\}<\/span>/);
  assert.match(g, /ctx\.installGame\(game\)/);
  assert.match(g, /t\('Você tem este jogo na \{loja\}\.<br>Instalar abre a \{loja\}\.', \{ loja: esc\(store\) \}\)/);
  assert.match(g, /ctx\.markGameOpened\(opts\.game\)/);
  assert.match(g, /rules\.tabsOf\(game\)/);
  const abas = require('../../renderer/fork/desktop/desktop-game-rules.js').tabsOf({ kind: 'steam', source: 'steam', installed: false }).map(x => x.id);
  assert.ok(!abas.includes('mods') && !abas.includes('saves') && abas.includes('overview'), 'fora do disco: sem Mods e sem Saves');
});
