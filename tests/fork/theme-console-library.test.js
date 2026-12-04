'use strict';
// [FORK] Tema Console, par B: ordem das lombadas (D5), janela de 30 dias, abas do perfil do jogo
// (D10) e a regra de que só o perfil do jogo inicia jogo (D11).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme');
const lib = require(path.join(DIR, 'console-library.js'));
const colsMod = require(path.join(DIR, 'console-collections.js'));
const gameMod = require(path.join(DIR, 'console-game.js'));
const overview = require(path.join(DIR, 'console-game-overview.js'));

const DAY = 86400000;
const NOW = Date.UTC(2026, 10, 23, 12);
const g = id => ({ id, title: 'Jogo ' + id });
const pcShelf = { id: 'pc', name: 'PC' };

function platforms() {
  return [
    { id: 'all', isVirtualAll: true, name: 'Toda a Biblioteca', games: [g('a'), g('b'), g('c'), g('d'), g('e'), g('f')] },
    { id: 'steam', kind: 'steam', name: 'Steam', games: [g('a')], _realShelf: pcShelf },
    { id: 'epic', kind: 'steam', name: 'Epic Games', games: [g('b')], _realShelf: pcShelf },
    { id: 'ps2', name: 'PS2', games: [g('c')] },
    { id: 'psp', name: 'PSP', games: [g('d')] },
    { id: 'switch', name: 'Switch', games: [g('e'), g('f')] },
    { id: 'n64', name: 'N64', games: [] }
  ];
}

test('D5: Todos os jogos primeiro, depois No PC e Emuladores, cada grupo por horas em 30 dias', () => {
  const sec30 = lib.platformSeconds(platforms(), { a: 60, b: 600, c: 10, d: 0, e: 300, f: 300 });
  assert.deepEqual(sec30, { all: 1270, steam: 60, epic: 600, ps2: 10, psp: 0, switch: 600, n64: 0 });
  const groups = lib.orderSpines(platforms(), sec30, { psp: 9000, ps2: 1 });
  assert.deepEqual(groups.map(x => x.label), ['', 'No PC', 'Emuladores']);
  assert.deepEqual(groups.map(x => x.items.map(p => p.id)), [['all'], ['epic', 'steam'], ['switch', 'ps2', 'psp']]);
});

test('D5: empate em 30 dias desempata por horas totais e depois pelo nome; plataforma vazia some', () => {
  const groups = lib.orderSpines(platforms(), {}, { psp: 50 });
  assert.deepEqual(groups[2].items.map(p => p.id), ['psp', 'ps2', 'switch']);
  assert.ok(!groups.some(gr => gr.items.some(p => p.id === 'n64')));
});

test('grupos: lojas e jogos locais ficam em No PC', () => {
  assert.equal(lib.groupOf({ id: 'local' }), 'pc');
  assert.equal(lib.groupOf({ id: 'gog', kind: 'steam', _realShelf: pcShelf }), 'pc');
  assert.equal(lib.groupOf({ id: 'snes' }), 'emu');
});

test('30 dias: só os jogados dentro da janela pedem a linha do tempo, sem repetir', () => {
  const stats = { a: { lastMs: NOW - 2 * DAY }, b: { lastMs: NOW - 31 * DAY }, c: { lastMs: NOW - 29 * DAY } };
  assert.deepEqual(lib.recentlyPlayed([g('a'), g('b'), g('c'), g('a'), g('z')], stats, NOW), ['a', 'c']);
});

test('horas na lombada e na grade', () => {
  assert.equal(lib.fmtHours(0), '');
  assert.equal(lib.fmtHours(600), '10 min');
  assert.equal(lib.fmtHours(5400), '1,5 h');
  assert.equal(lib.fmtHours(36000 * 2), '20 h');
});

test('D10: LB/RB percorre as abas do perfil do jogo em ciclo', () => {
  assert.deepEqual(gameMod.TABS.map(t => t.label), ['Visão geral', 'Conquistas', 'Atividade', 'Capturas', 'Saves', 'Mods', 'Manual']);
  assert.equal(gameMod.cycleTab('overview', 1), 'achievements');
  assert.equal(gameMod.cycleTab('achievements', 1), 'activity');
  assert.equal(gameMod.cycleTab('overview', -1), 'manual');
  assert.equal(gameMod.cycleTab('manual', 1), 'overview');
});

test('Cofre: acha o jogo pelo id ou pelo título sem acento e caixa', () => {
  const res = { entries: [{ id: 'x1', title: 'Outro' }], external: [{ id: 'ext', title: 'Pokémon Platina' }] };
  assert.equal(gameMod.findVaultEntry(res, { id: 'x1', title: '?' }).id, 'x1');
  assert.equal(gameMod.findVaultEntry(res, { id: 'zz', title: 'pokemon platina' }).id, 'ext');
  assert.equal(gameMod.findVaultEntry(res, { id: 'zz', title: 'Nada' }), null);
});

test('perfil: usa overview, normaliza gêneros e omite ficha ausente sem inventar dados', () => {
  const info = gameMod.gameInfo({ info: { overview: 'Sinopse da biblioteca', description: 'Outra', genres: 'Aventura; RPG;Aventura', tags: ['Exploração', 'Exploração'], release: '2021-09-18', rating: '4.2' } }, { name: 'Switch' });
  assert.equal(info.description, 'Sinopse da biblioteca');
  assert.deepEqual(info.genres, ['Aventura', 'RPG']);
  assert.deepEqual(info.tags, ['Exploração']);
  assert.ok(info.facts.some(([k, v]) => k === 'Lançamento' && v === '18/09/2021'));
  assert.ok(info.facts.some(([k, v]) => k === 'Avaliação' && v === '4,2 / 5'));
  assert.ok(!info.facts.some(([k]) => k === 'Desenvolvedora'));
  assert.deepEqual(gameMod.gameInfo({}, {}).facts, []);
});

test('trailer: apenas IDs válidos do YouTube chegam ao player existente', () => {
  assert.equal(overview.trailerLink({ type: 'youtube', id: 'abc123_xyz' }), 'https://www.youtube.com/watch?v=abc123_xyz');
  assert.equal(overview.trailerLink(null, 'https://youtu.be/abc123_xyz'), 'https://www.youtube.com/watch?v=abc123_xyz');
  for (const value of ['javascript:alert(1)', 'https://youtube.com.exemplo.com/?v=abc123_xyz', 'https://outro.com/watch?v=abc123_xyz', 'https://youtu.be/invalido/extra']) assert.equal(overview.trailerLink(null, value), '');
  assert.equal(overview.trailerLink({ type: 'pending', id: 'abc123_xyz' }), '');
});

test('D11: a Biblioteca e Coleções nunca iniciam jogo; só o perfil do jogo chama launchGame', () => {
  const libSrc = fs.readFileSync(path.join(DIR, 'console-library.js'), 'utf8');
  assert.ok(!/launchGame|launchById/.test(libSrc), 'a Biblioteca abre o perfil, não inicia');
  const colSrc = fs.readFileSync(path.join(DIR, 'console-collections.js'), 'utf8');
  assert.ok(!/launchGame|launchById/.test(colSrc), 'Coleções abre o perfil, não inicia');
  const gameSrc = fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8');
  assert.ok(/ctx\.launchGame\(game, shelf\)/.test(gameSrc));
  const shell = fs.readFileSync(path.join(DIR, 'console.js'), 'utf8');
  assert.ok(/w\.openDetails\s*=/.test(shell), 'a casca troca openDetails pelo perfil novo');
});

test('par B sem travessão conectivo e sem peso acima de 600', () => {
  for (const f of ['console-library.js', 'console-collections.js', 'console-collections.css', 'console-launch.js', 'console-launch.css', 'console-game.js', 'console-b.css', 'console-game-overview.js', 'console-game-overview.css']) {
    const src = fs.readFileSync(path.join(DIR, f), 'utf8');
    assert.ok(!src.includes('—'), f + ' tem travessão');
    assert.ok(!/font-weight:\s*(7|8|9)00|<strong>|<b>/.test(src), f + ' tem peso acima de 600');
  }
});

test('Biblioteca: abas incluem Coleções e Favoritos filtram jogos favoritos na ordem marcada sem repetir', () => {
  const favs = lib.favoriteGames(platforms(), ['e', 'a', 'inexistente', 'e']);
  assert.deepEqual(favs.map(x => x.game.id), ['e', 'a']);
  assert.equal(favs[0].shelf.id, 'switch');
  assert.deepEqual(lib.LIB_TABS.map(t => t.id), ['spines', 'collections', 'favorites', 'all']);

  const entries = [
    { game: { id: 'pc:sf6', title: 'Street Fighter 6', info: { genres: 'Fighting' } }, shelf: pcShelf },
    { game: { id: 'pc:re2', title: 'Resident Evil 2', info: { genres: 'Horror' } }, shelf: pcShelf },
    { game: { id: 'ps2:gt4', title: 'Gran Turismo 4', info: { genres: 'Racing' } }, shelf: { id: 'ps2', name: 'PS2' } }
  ];
  assert.deepEqual(colsMod.DEFAULT_PRESETS.map(p => p.name), ['Jogos de luta', 'RPGs', 'Corridas', 'Resident Evil', 'Ação e Aventura', 'Plataforma', 'Terror', 'Tiro e Ação Tática']);
  assert.deepEqual(colsMod.suggestByPresetOrName(entries, '', 'Resident Evil'), ['pc:re2']);
  const gameMap = new Map(entries.map(e => [e.game.id, e]));
  assert.equal(colsMod.resolveCollectionGames({ gameIds: ['ps2:gt4', 'pc:sf6', 'ausente'] }, gameMap).length, 2);
});

test('Biblioteca: capas de jogos e capas/logos de plataformas respeitam a arte da máquina', () => {
  const libSrc = fs.readFileSync(path.join(DIR, 'console-library.js'), 'utf8');
  assert.match(libSrc, /box\.querySelector\('\.fkl-cover-img'\)/, 'watchCovers não deve colidir com o img do selo da plataforma');
  assert.match(libSrc, /m\.cardArt/, 'plataformas devem exibir cardArt configurado na máquina');
  const cssMain = fs.readFileSync(path.join(DIR, 'console.css'), 'utf8');
  const cssB = fs.readFileSync(path.join(DIR, 'console-b.css'), 'utf8');
  assert.ok(!cssMain.includes('brightness(0) invert(1)'), 'console.css não deve inverter logos detalhadas em bloco sólido');
  assert.ok(!cssB.includes('brightness(0) invert(1)'), 'console-b.css não deve inverter logos detalhadas em bloco sólido');
});

test('Perfil: preview de prints prioriza capturas, remove duplicadas e não fica oculto', () => {
  const list = overview.buildPreviewMedia(
    { info: { shots: ['bsfile://shot1.jpg', 'bsfile://dup.png'] } },
    [
      { url: 'bsfile://dup.png', thumbUrl: 'bsfile://dup_t.png', fileName: 'dup.png' },
      { url: 'bsfile://cap2.png', thumbUrl: 'bsfile://cap2_t.png', fileName: 'cap2.png' }
    ]
  );
  assert.deepEqual(list.map(x => x.url), ['bsfile://dup.png', 'bsfile://cap2.png', 'bsfile://shot1.jpg']);
  const ovCss = fs.readFileSync(path.join(DIR, 'console-game-overview.css'), 'utf8');
  assert.ok(!/\.fkg-preview-shots\s*\{\s*display:\s*none/i.test(ovCss), 'tira de preview não deve começar oculta');
  const gameSrc = fs.readFileSync(path.join(DIR, 'console-game.js'), 'utf8');
  assert.match(gameSrc, /openLightbox/);
  assert.match(gameSrc, /act === 'lt' \|\| act === 'rt'/);
  const libSrc = fs.readFileSync(path.join(DIR, 'console-library.js'), 'utf8');
  assert.match(libSrc, /getTab:\s*\(\)\s*=>\s*currentLibTab\(\)/);
});

test('Perfil: Visão geral tem progresso estático e ficha na coluna esquerda; Conquistas filtra/ordena; Atividade gera gráfico de sessões', () => {
  const ovSrc = fs.readFileSync(path.join(DIR, 'console-game-overview.js'), 'utf8');
  assert.ok(!ovSrc.includes("item('ov-total'"), 'tempo de jogo não deve ser botão focável');
  assert.ok(!ovSrc.includes("item('ov-last'"), 'última sessão não deve ser botão focável');
  assert.ok(ovSrc.indexOf('fkg-facts') < ovSrc.indexOf('</aside>'), 'ficha técnica deve ficar na coluna esquerda abaixo da última sessão');

  const achs = [
    { name: 'Zebra', unlocked: false, rarity: 5 },
    { name: 'Alfa', unlocked: true, unlockedAt: 1000, rarity: 40 },
    { name: 'Beta', unlocked: true, unlockedAt: 2000, rarity: 8 }
  ];
  assert.deepEqual(gameMod.filterAndSortAchievements(achs, 'all', 'default').map(a => a.name), ['Beta', 'Alfa', 'Zebra']);
  assert.deepEqual(gameMod.filterAndSortAchievements(achs, 'unlocked', 'default').map(a => a.name), ['Beta', 'Alfa']);
  assert.deepEqual(gameMod.filterAndSortAchievements(achs, 'locked', 'default').map(a => a.name), ['Zebra']);
  assert.deepEqual(gameMod.filterAndSortAchievements(achs, 'all', 'rarity').map(a => a.name), ['Zebra', 'Beta', 'Alfa']);
  assert.deepEqual(gameMod.filterAndSortAchievements(achs, 'all', 'name').map(a => a.name), ['Alfa', 'Beta', 'Zebra']);

  const chart = gameMod.buildSessionChart([
    { startedAt: Date.UTC(2026, 10, 25, 20), endedAt: Date.UTC(2026, 10, 25, 21), durationSec: 3600 },
    { startedAt: Date.UTC(2026, 10, 24, 18), endedAt: Date.UTC(2026, 10, 24, 18, 30), durationSec: 1800 }
  ], 14);
  assert.equal(chart.maxSec, 3600);
  assert.equal(chart.items.length, 2);
  assert.equal(chart.items[0].durationSec, 1800);
  assert.equal(chart.items[0].pct, 50);
  assert.equal(chart.items[1].durationSec, 3600);
  assert.equal(chart.items[1].pct, 100);

  const libSrc = fs.readFileSync(path.join(DIR, 'console-library.js'), 'utf8');
  assert.ok(libSrc.includes("'- h'") && !libSrc.includes("'Sem horas'"), 'cards sem horas devem exibir ícone + - h');
  assert.ok(libSrc.includes('fkl-ach-mini') && libSrc.includes('achievementsSummaryMap'), 'cards devem exibir contador de conquistas ao lado das horas');
});
