'use strict';
// Perfil do jogo no Console · Palco (docs/PERFIL-CONSOLE-PALCO-PLAN.md, fatias 1 e 2): HTML do Palco, ordem das
// ações, cartões do trilho No jogo por caso, números dos cartões e a navegação de B e LB/RB.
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
  gameInfo: x => game.gameInfo(x, { name: 'Super Nintendo' }), sections: game.sectionsOf(g)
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

test('formato A: painéis de Conquistas, Atividade e Capturas e atalhos para as outras seções (D5, P1)', () => {
  const h = html(mkGame());
  assert.deepEqual(cardIds(h), ['achievements', 'activity', 'captures', 'saves', 'mods', 'about', 'manual']);
  const pns = h.match(/<div class="fkg-pns"[\s\S]*?<\/div>/)[0], scs = h.match(/<div class="fkg-scs">[\s\S]*?<\/div>/)[0];
  assert.deepEqual(cardIds(pns), ['achievements', 'activity', 'captures']);
  assert.deepEqual(cardIds(scs), ['saves', 'mods', 'about', 'manual']);
  assert.match(pns, /^<div class="fkg-pns" data-panels hidden>/, 'sem dado ainda, a linha de painéis começa escondida');
  assert.equal((pns.match(/ hidden>/g) || []).length, 4, 'cada painel começa escondido até ter dado');
  assert.match(scs, /data-card-sub/, 'contagem curta do atalho');
  assert.doesNotMatch(scs, / hidden>/, 'atalho aparece sempre que a seção existe');
  assert.match(h, /<h2 class="fkg-rail-title" id="fkg-rail-title">No jogo<\/h2>/);
});

test('atalho só quando a seção existe: jogo não instalado fica sem Saves e Mods (P1)', () => {
  const h = html(mkGame({ installed: false }));
  assert.deepEqual(cardIds(h.match(/<div class="fkg-scs">[\s\S]*?<\/div>/)[0]), ['about', 'manual']);
  assert.match(h, /fkg-play fkg-install" data-play/);
  assert.doesNotMatch(h, />Jogar</);
  assert.match(h, /data-stage-stats>Nunca jogado</);
});

test('foco desce em três fileiras: ações, painéis, atalhos (D7)', () => {
  const h = html(mkGame({ info: { video: 'https://youtu.be/abcdefghijk' } }));
  const pos = ['data-fx-group="game-actions"', 'data-fx-group="game-panels"', 'data-fx-group="game-shortcuts"'].map(x => h.indexOf(x));
  assert.ok(pos.every(p => p > 0) && pos[0] < pos[1] && pos[1] < pos[2], 'ordem das fileiras no DOM');
  assert.equal((h.match(/data-fx-group="game-panels"/g) || []).length, 3);
  assert.equal((h.match(/data-fx-group="game-shortcuts"/g) || []).length, 4);
  assert.ok(h.match(/<button[^>]*data-fx-group="game-(panels|shortcuts)"[^>]*>/g).every(b => /data-fx-hints="ok:Abrir;/.test(b)), 'com foco em painel ou atalho, A Abrir');
  const src = fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8');
  assert.match(src, /querySelectorAll\('\[data-gcard\]'\)\]\.filter\(c => !c\.closest\('\[hidden\]'\)\)/, 'LB/RB pulam só itens visíveis');
});

test('painel some sem dado e mostra o número só quando há (D5)', () => {
  for (const id of ['achievements', 'activity', 'captures']) assert.equal(ov.panelData(id, {}), null, id + ' sem dado some');
  assert.equal(ov.panelData('captures', { captures: { totalFiltered: 0, items: [] } }), null);
  const ach = ov.panelData('achievements', { achievements: { earned: 19, total: 20, achievements: [{ name: 'Antiga', unlocked: true, unlockedAt: 1000 }, { name: 'Mestre da arena', unlocked: true, unlockedAt: 2000 }, { name: 'Bloqueada', unlocked: false }] }, when: () => 'há 4 dias' });
  assert.deepEqual(ach, { value: '19 de 20', small: '95%', bar: 95, sub: 'Última: Mestre da arena · há 4 dias' });
  const act = ov.panelData('activity', { activity: { sessions: 11, totalSec: 67980 }, chart: [{ sec: 3600 }, { sec: 7200 }], dur: s => `${s / 3600} h` });
  assert.equal(act.value, '18.883333333333333 h');
  assert.equal(act.sub, '11 sessões · esta semana 3 h');
  const cap = ov.panelData('captures', { captures: { totalFiltered: 2, items: [{ thumbUrl: 'a.jpg', mtimeMs: 5 }, { url: 'b.png' }, { url: 'c.png' }] }, when: () => 'há 4 dias' });
  assert.deepEqual(cap, { value: '2', sub: 'última há 4 dias', thumbs: ['a.jpg', 'b.png'] });
  assert.equal(ov.panelData('saves', { activity: { sessions: 3 } }), null, 'Saves é atalho, não painel');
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

test('B e LB/RB: seção volta ao Palco, Palco fecha, trailer em tela cheia segura o controle (D5, D6, P3)', () => {
  const sections = game.sectionsOf(mkGame());
  const nav = (view, act, extra) => game.palcoNav(Object.assign({ view, tab: view === 'stage' ? 'overview' : 'captures', sections }, extra), act);
  assert.deepEqual(nav('section', 'back'), { do: 'open', id: 'overview' });
  assert.deepEqual(nav('stage', 'back'), { do: 'close' });
  assert.deepEqual(nav('stage', 'rb'), { do: 'card', delta: 1 });
  assert.deepEqual(nav('stage', 'lb'), { do: 'card', delta: -1 });
  assert.deepEqual(nav('section', 'rb'), { do: 'open', id: 'saves' });
  assert.deepEqual(nav('section', 'lb'), { do: 'open', id: 'activity' });
  assert.deepEqual(nav('stage', 'back', { trailerFull: true }), { do: 'exit-trailer' });
  assert.deepEqual(nav('stage', 'y', { trailerFull: true }), { do: 'none' });
  assert.equal(nav('stage', 'y'), null, 'Y segue favoritando');
  assert.equal(nav('stage', 'x'), null, 'X segue abrindo Opções');
  assert.equal(nav('stage', 'ok'), null);
});

test('B na seção devolve o foco ao cartão de onde veio; Y e X continuam ligados', () => {
  const src = fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8');
  assert.match(src, /st\.lastCard = st\.tab;/);
  assert.match(src, /const card = st\.lastCard && st\.el\.querySelector\(`\[data-gcard="\$\{st\.lastCard\}"\]`\);\s*if \(!keepFocus\) st\.engine\.focus\(card \|\| st\.el\.querySelector\('\[data-play\]'\)\);/);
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
  const ov = fs.readFileSync(path.join(root, 'renderer/fork/theme/console-game-overview.js'), 'utf8');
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

test('D-pad no Palco 1366×768: Jogar ↓ painel, painel ↓ atalho, atalho ↑ painel, painel ↑ ações (D7)', () => {
  const { pickMove } = require(path.join(DIR, 'focus-engine.js'));
  const R = (left, top, right, bottom) => ({ left, top, width: right - left, height: bottom - top });
  // retângulos medidos na conferência do Arena Portátil (dev-data/palco-conferencia-5)
  const els = [
    ['play', 'game-actions', R(68, 321, 225, 369)], ['trailer', 'game-actions', R(237, 321, 348, 369)],
    ['fav', 'game-actions', R(355, 317, 411, 373)], ['menu', 'game-actions', R(418, 321, 467, 369)],
    ['achievements', 'game-panels', R(68, 506, 468, 628)], ['activity', 'game-panels', R(483, 506, 882, 628)],
    ['captures', 'game-panels', R(897, 506, 1297, 628)],
    ['saves', 'game-shortcuts', R(68, 641, 217, 683)], ['mods', 'game-shortcuts', R(228, 641, 327, 683)],
    ['about', 'game-shortcuts', R(337, 641, 483, 683)], ['manual', 'game-shortcuts', R(494, 641, 605, 683)]
  ];
  const rects = els.map(e => e[2]), groups = els.map(e => e[1]);
  // a trava horizontal real do Console (console.js), não uma lista do teste
  const LOCKX = JSON.parse(fs.readFileSync(path.join(DIR, 'console.js'), 'utf8').match(/lockX: (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const go = (id, dir) => { const i = els.findIndex(e => e[0] === id), j = pickMove(rects[i], rects, groups, dir, groups[i], LOCKX); return j < 0 ? null : els[j][0]; };
  assert.equal(go('play', 'down'), 'achievements');
  assert.equal(go('fav', 'down'), 'achievements');
  assert.equal(go('saves', 'up'), 'achievements');
  assert.ok(['play', 'trailer'].includes(go('achievements', 'up')), 'volta às ações (o motor ainda devolve o item lembrado do grupo)');
  assert.equal(go('achievements', 'down'), 'mods', 'o atalho mais próximo na horizontal');
  assert.equal(go('activity', 'down'), 'manual');
  assert.equal(go('achievements', 'right'), 'activity');
  assert.equal(go('saves', 'right'), 'mods');
  // ← → percorrem a fileira inteira e param na ponta, sem pular para a outra fileira
  const walk = (id, dir, n) => { const out = []; for (let k = 0; k < n; k++) { id = go(id, dir) || id; out.push(id); } return out; };
  assert.deepEqual(walk('achievements', 'right', 3), ['activity', 'captures', 'captures']);
  assert.deepEqual(walk('captures', 'left', 3), ['activity', 'achievements', 'achievements']);
  assert.deepEqual(walk('mods', 'right', 4), ['about', 'manual', 'manual', 'manual']);
  assert.deepEqual(walk('manual', 'left', 4), ['about', 'mods', 'saves', 'saves']);
  assert.equal(go('saves', 'down'), null);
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
