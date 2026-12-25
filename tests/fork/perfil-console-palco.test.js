'use strict';
// Perfil do jogo no Console · Palco (docs/PERFIL-CONSOLE-PALCO-PLAN.md, fatias 1 e 2): HTML do Palco, ordem das
// ações, abas embaixo do Palco (as mesmas em todo jogo, vazias marcadas), cartões da Visão geral e a navegação de B e LB/RB.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../../renderer/fork/theme');
// i18n mínimo: troca {chave} e escolhe o plural, como o util/i18n.js
globalThis.FORK_I18N = { current: () => 'pt', t: (k, p) => String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)) };
const game = require(path.join(DIR, 'console-game.js'));
const ov = require(path.join(DIR, 'console-game-overview.js'));

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mkGame = extra => Object.assign({ id: 'g1', title: 'Chrono Trigger', kind: 'rom', info: { genres: 'RPG; Aventura; Fantasia', release: '1995-03-11', overview: 'Uma viagem no tempo.', dev: 'Square' } }, extra);
const helpers = g => ({
  esc, platName: sh => (sh && sh.name) || '', isFavorite: () => false, hasMenu: true,
  gameInfo: x => game.gameInfo(x, { name: 'Super Nintendo' }), tabs: game.TABS
});
const html = g => ov.stageHtml({ game: g, shelf: { name: 'Super Nintendo' }, ctx: {} }, helpers(g));
const order = (h, list) => list.map(s => h.indexOf(s));
const cardIds = h => [...h.matchAll(/data-gcard="([^"]+)"/g)].map(m => m[1]);

test('Palco: sem capa, kicker com plataforma, dois gêneros e ano, título, descrição e linha de tempo (D1, D2)', () => {
  const h = html(mkGame());
  assert.match(h, /<p class="fkg-kicker"><span>Super Nintendo<\/span><span aria-hidden="true"> · <\/span><span>RPG, Aventura<\/span><span aria-hidden="true"> · <\/span><span>1995<\/span><\/p>/);
  assert.match(h, /<h1 class="fkg-title" id="fkg-title">Chrono Trigger<\/h1>/);
  assert.match(h, /class="fkg-stage-desc">Uma viagem no tempo\./);
  assert.match(h, /data-stage-stats/);
  assert.doesNotMatch(h, /fkg-cover|Capa de/, 'D2: a arte aparece uma vez só, sem capa');
  assert.doesNotMatch(h, /data-gstatus/, 'D4: Status saiu do topo e mora em Opções');
  assert.deepEqual(ov.kickerParts({ info: { year: 2004 } }, '', []), ['2004']);
});

test('ações na ordem Jogar, Trailer, Favoritar, Opções; Jogar é o foco inicial e as duas últimas são ícone (D4, D7)', () => {
  const h = html(mkGame({ info: { video: 'https://youtu.be/abcdefghijk' } }));
  const pos = order(h, ['data-play', 'data-trailer-full', 'data-fav', 'data-gmenu']);
  assert.ok(pos.every(p => p > 0) && pos.every((p, i) => i === 0 || p > pos[i - 1]), 'ordem das ações');
  assert.match(h, /data-play data-fx-default data-fx data-fx-group="game-actions"/);
  assert.doesNotMatch(h.match(/<button[^>]*data-trailer-full[^>]*>/)[0], / hidden/, 'com trailer, o botão aparece');
  for (const sel of ['data-fav', 'data-gmenu']) {
    const btn = h.match(new RegExp(`<button[^>]*${sel}[^>]*>[\\s\\S]*?</button>`))[0];
    assert.match(btn, /fkg-icon-btn/);
    assert.match(btn, /aria-label="/);
    assert.doesNotMatch(btn, /<span>/, `${sel} sem texto visível`);
  }
  assert.equal((h.match(/data-fx-group="game-actions"/g) || []).length, 4, 'primeira fileira com até 4 ações');
  assert.deepEqual(ov.actionIds({ installed: false }, false, true), ['install', 'fav', 'menu']);
  assert.deepEqual(ov.actionIds({}, true, false), ['play', 'trailer', 'fav']);
});

test('glifo do controle nunca dentro de botão do Palco', () => {
  const h = html(mkGame());
  for (const btn of h.match(/<button[\s\S]*?<\/button>/g)) assert.doesNotMatch(btn, /fkc-g|glyphOf/);
});

const TODAS = ['overview', 'achievements', 'activity', 'captures', 'saves', 'mods', 'about', 'manual'];
const tabIds = h => [...h.matchAll(/data-gtab="([^"]+)"/g)].map(m => m[1]);

test('as mesmas oito abas em todo jogo, instalado ou não; seta nunca para numa aba (D11)', () => {
  for (const g of [mkGame(), mkGame({ installed: false }), mkGame({ info: {} })]) {
    const h = html(g);
    assert.deepEqual(tabIds(h), TODAS);
    assert.deepEqual(cardIds(h), ['achievements', 'activity', 'captures'], 'os três cartões da Visão geral ficam sempre');
  }
  const h = html(mkGame());
  for (const b of h.match(/<button[^>]*data-gtab[^>]*>/g)) assert.match(b, /role="tab"[\s\S]*data-fx-tab/, 'data-fx-tab tira a aba do caminho das setas');
  assert.ok(h.indexOf('data-fx-group="game-actions"') < h.indexOf('class="fkg-tabs"') && h.indexOf('class="fkg-tabs"') < h.indexOf('class="fkg-pns"'), 'ações, abas, conteúdo');
  assert.ok(h.match(/<button[^>]*data-gcard[^>]*>/g).every(b => /data-fx-hints="ok:Abrir;/.test(b) && !/ hidden/.test(b)));
  assert.match(html(mkGame({ installed: false })), /fkg-play fkg-install" data-play/);
  assert.match(html(mkGame({ installed: false })), /data-stage-stats>Nunca jogado</);
});

test('markTab: número na aba, vazio marcado e a marca que sai quando a aba tem conteúdo', () => {
  const cls = new Set(), num = { textContent: '' };
  const tab = { classList: { contains: c => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, querySelector: () => num };
  const owner = { el: { querySelector: s => (s === '[data-gtab="mods"]' ? tab : null) } };
  const agora = () => [num.textContent, cls.has('is-empty')];
  ov.markTab(owner, 'mods', 3); assert.deepEqual(agora(), ['3', false]);
  ov.markTab(owner, 'mods', null); assert.deepEqual(agora(), ['3', false], 'null não apaga o número');
  ov.markTab(owner, 'mods', 0); assert.deepEqual(agora(), ['vazio', true]);
  ov.markTab(owner, 'mods', null); assert.deepEqual(agora(), ['', false]);
  ov.markTab(owner, 'nao-existe', 0);
});

test('cartão sem dado continua na tela e diz que está vazio; com dado mostra o número', () => {
  for (const id of ['achievements', 'activity', 'captures']) {
    const p = ov.panelData(id, {});
    assert.ok(p.empty && p.value && p.sub, id + ' vazio precisa dizer o que falta');
  }
  assert.equal(ov.panelData('captures', { captures: { totalFiltered: 0, items: [] } }).empty, true);
  const ach = ov.panelData('achievements', { achievements: { earned: 19, total: 20, achievements: [{ name: 'Antiga', unlocked: true, unlockedAt: 1000 }, { name: 'Mestre da arena', unlocked: true, unlockedAt: 2000 }, { name: 'Bloqueada', unlocked: false }] }, when: () => 'há 4 dias' });
  assert.deepEqual(ach, { value: '19 de 20', small: '95%', bar: 95, sub: 'Última: Mestre da arena · há 4 dias' });
  // o cartão separa por nível (dono, 25/12/2026); fonte sem nível continua só com o total
  assert.deepEqual(ov.panelData('achievements', { achievements: { earned: 26, total: 26, tiers: { platinum: 1, gold: 2, silver: 5, bronze: 19, totalGold: 2 } } }).tiers, [['platinum', 1], ['gold', 2], ['silver', 5], ['bronze', 19]]);
  const act = ov.panelData('activity', { activity: { sessions: 11, totalSec: 67980 }, chart: [{ sec: 3600 }, { sec: 7200 }], dur: s => `${s / 3600} h` });
  assert.equal(act.value, '18.883333333333333 h');
  assert.equal(act.sub, '11 sessões · esta semana 3 h');
  const cap = ov.panelData('captures', { captures: { totalFiltered: 2, items: [{ thumbUrl: 'a.jpg', mtimeMs: 5 }, { url: 'b.png' }, { url: 'c.png' }] }, when: () => 'há 4 dias' });
  assert.deepEqual(cap, { value: '2', sub: 'última há 4 dias', thumbs: ['a.jpg', 'b.png'] });
});

test('jogo sem trailer: botão Trailer escondido e janela fechada até achar o arquivo (D3)', () => {
  const h = html(mkGame());
  assert.match(h.match(/<button[^>]*data-trailer-full[^>]*>/)[0], / hidden/);
  assert.match(h, /class="fkg-trailer" data-trailer-win hidden aria-hidden="true"/);
  assert.doesNotMatch(h.match(/<div class="fkg-trailer"[\s\S]*?data-trailer-dur><\/span><\/div><\/div>/)[0], /data-fx/, 'a janela não recebe foco');
  assert.match(h, /fkg-trailer-pill">Sem som<\/span><div class="fkg-trailer-bar"><span data-trailer-time>0:00<\/span>[\s\S]*<span data-trailer-dur><\/span>/, 'pílula fora do pé; pé com tempo, barra e duração');
  assert.match(h, /fkg-trailer-pill">Sem som</);
  assert.equal(ov.PREVIEW_DELAY_MS, 3000, 'P2: começa 3 s depois de abrir');
  assert.equal(ov.fmtClock(75), '1:15');
});

test('Sobre o jogo: descrição inteira, ficha e nota da loja do não instalado (D6)', () => {
  const g = mkGame({ installed: false, kind: 'steam', id: 'steam-9' });
  const h = game.aboutHtml({ game: g, shelf: { name: 'Steam' }, ctx: {} });
  assert.match(h, /class="fkg-about"[^>]*data-fx-default/);
  assert.match(h, /<dt>Desenvolvedora<\/dt><dd>Square<\/dd>/);
  assert.match(h, /Você tem este jogo na Steam\./);
});

test('B e LB/RB: LB/RB trocam de aba em ciclo, B volta à Visão geral e nela fecha; trailer em tela cheia segura o controle', () => {
  const nav = (tab, act, extra) => game.palcoNav(Object.assign({ view: tab === 'overview' ? 'stage' : 'section', tab }, extra), act);
  assert.deepEqual(nav('captures', 'back'), { do: 'open', id: 'overview' });
  assert.deepEqual(nav('overview', 'back'), { do: 'close' });
  assert.deepEqual(nav('overview', 'rb'), { do: 'open', id: 'achievements' });
  assert.deepEqual(nav('overview', 'lb'), { do: 'open', id: 'manual' });
  assert.deepEqual(nav('captures', 'rb'), { do: 'open', id: 'saves' });
  assert.deepEqual(nav('achievements', 'lb'), { do: 'open', id: 'overview' });
  assert.deepEqual(nav('overview', 'back', { trailerFull: true }), { do: 'exit-trailer' });
  assert.deepEqual(nav('overview', 'y', { trailerFull: true }), { do: 'none' });
  for (const act of ['y', 'x', 'ok', 'down']) assert.equal(nav('overview', act), null, act);
  // jogo Web: o ciclo pula Saves e Mods nos dois sentidos e passa por todas as outras
  const web = { game: { source: 'web' } }, vistas = []; let aba = 'overview';
  do { vistas.push(aba); aba = nav(aba, 'rb', web).id; } while (aba !== 'overview' && vistas.length < 9);
  assert.deepEqual(vistas, game.TABS.map(x => x.id).filter(x => x !== 'saves' && x !== 'mods'));
  assert.deepEqual(nav('about', 'lb', web), { do: 'open', id: vistas[vistas.indexOf('about') - 1] });
});

test('Y e X continuam ligados e o trailer para fora da Visão geral', () => {
  const src = fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8');
  assert.match(src, /if \(act === 'y'\) \{ toggleFav\(\); return true; \}/);
  assert.match(src, /if \(act === 'x'\) \{ openMenu\(\); return true; \}/);
  assert.match(src, /ov\(\)\.stopPreview\(st\);/, 'o trailer para quando a página fecha ou a seção abre (P2)');
});

// Achado na conferência do app (20/12): o Palco procurava previewFind e openTrailer em boxshelf.fork, mas o preload
// expõe os dois direto em boxshelf. O trailer nunca aparecia e nenhum teste pegava.
test('o trailer do Palco usa previewFind e openTrailer onde o preload expõe', () => {
  const fs = require('fs'), path = require('path');
  const root = path.join(__dirname, '..', '..');
  const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
  const forkIni = preload.search(/\n  fork: \{/);
  for (const fn of ['previewFind', 'openTrailer']) {
    const at = preload.indexOf(fn + ':');
    assert.ok(at > 0 && (forkIni < 0 || at < forkIni), `${fn} saiu do nível de cima do boxshelf no preload`);
  }
  const ov = fs.readFileSync(path.join(root, 'renderer/fork/theme/console-game-trailer.js'), 'utf8');
  for (const m of ov.matchAll(/const api = ([^;\n]+)[\s\S]{0,400}?api\.(previewFind|openTrailer)/g)) {
    assert.doesNotMatch(m[1], /\.fork\b/, `${m[2]} é buscado em boxshelf.fork, onde não existe`);
  }
});

test('Atividade: o mini gráfico soma as sessões por dia e normaliza pelo maior dia (D5)', () => {
  // causa das barras iguais: o gráfico tinha uma barra por sessão e a semente grava todas com a mesma duração
  const day = (n, h) => new Date(2026, 11, n, h || 20).getTime();
  const s = (n, sec, h) => ({ startedAt: day(n, h), endedAt: day(n, h) + sec * 1000, durationSec: sec });
  const bars = game.buildDayChart([s(20, 3600), s(20, 3600, 14), s(18, 3600), s(15, 1800)]);
  assert.equal(bars.length, 7, 'sete dias, do sexto antes da última sessão até ela');
  assert.deepEqual(bars.map(b => b.sec), [0, 1800, 0, 0, 3600, 0, 7200]);
  assert.deepEqual(bars.map(b => b.pct), [4, 25, 4, 4, 50, 4, 100]);
  assert.ok(new Set(bars.map(b => b.pct)).size > 1, 'sessões iguais em dias diferentes não dão barras iguais');
  assert.deepEqual(game.buildDayChart([]), []);
  assert.deepEqual(game.buildDayChart([s(20, 3600)], 7, day(22)).map(b => b.sec), [0, 0, 0, 0, 3600, 0, 0], 'formato A: a semana termina hoje');
});

test('D-pad na página 1366×768: Jogar ↓ cartão, cartão ↑ ações, ← → percorrem os cartões', () => {
  const { pickMove } = require(path.join(DIR, 'focus-engine.js'));
  const R = (left, top, right, bottom) => ({ left, top, width: right - left, height: bottom - top });
  // retângulos medidos na conferência do Arena Portátil (dev-data/palco-conferencia-5)
  const els = [
    ['play', 'game-actions', R(68, 321, 225, 369)], ['trailer', 'game-actions', R(237, 321, 348, 369)],
    ['fav', 'game-actions', R(355, 317, 411, 373)], ['menu', 'game-actions', R(418, 321, 467, 369)],
    ['achievements', 'game-panels', R(68, 506, 468, 628)], ['activity', 'game-panels', R(483, 506, 882, 628)],
    ['captures', 'game-panels', R(897, 506, 1297, 628)]
  ];
  const rects = els.map(e => e[2]), groups = els.map(e => e[1]);
  // a trava horizontal real do Console (console.js), não uma lista do teste
  const LOCKX = JSON.parse(fs.readFileSync(path.join(DIR, 'console.js'), 'utf8').match(/lockX: (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const go = (id, dir) => { const i = els.findIndex(e => e[0] === id), j = pickMove(rects[i], rects, groups, dir, groups[i], LOCKX); return j < 0 ? null : els[j][0]; };
  assert.equal(go('play', 'down'), 'achievements');
  assert.equal(go('fav', 'down'), 'achievements');
  assert.ok(['play', 'trailer'].includes(go('achievements', 'up')), 'volta às ações (o motor ainda devolve o item lembrado do grupo)');
  assert.equal(go('achievements', 'down'), null);
  assert.equal(go('achievements', 'right'), 'activity');
  // ← → percorrem a fileira inteira e param na ponta, sem pular para a outra fileira
  const walk = (id, dir, n) => { const out = []; for (let k = 0; k < n; k++) { id = go(id, dir) || id; out.push(id); } return out; };
  assert.deepEqual(walk('achievements', 'right', 3), ['activity', 'captures', 'captures']);
  assert.deepEqual(walk('captures', 'left', 3), ['activity', 'achievements', 'achievements']);
});

test('Palco mostra o botão Atualizar nas ações principais para Recomp e Steam com atualização pendente', () => {
  globalThis.FORK_RECOMP = {
    facts: () => null,
    actionHtml: g => (g && g.recomp && g.recomp.update ? `<button type="button" data-recomp-update="launcher" data-recomp-id="${g.id}" data-fx-group="game-actions">Atualizar para ${g.recomp.latest}</button>` : '')
  };
  globalThis.FORK_STEAM_DOWNLOADS = {
    getBadge: id => (id === 'steam-1091500' ? { state: 'update_required', progressPct: 0 } : null)
  };
  try {
    const hRecomp = html(mkGame({ id: 'rl-mkw', recomp: { update: true, latest: 'v0.2.0' } }));
    assert.match(hRecomp, /data-recomp-update="launcher"/);
    assert.ok(hRecomp.indexOf('data-play') < hRecomp.indexOf('data-recomp-update'));

    const hSteam = html(mkGame({ id: 'steam-1091500', kind: 'steam' }));
    assert.match(hSteam, /data-steam-update="1091500"/);
    assert.ok(hSteam.indexOf('data-play') < hSteam.indexOf('data-steam-update'));
  } finally {
    delete globalThis.FORK_RECOMP;
    delete globalThis.FORK_STEAM_DOWNLOADS;
  }
});
