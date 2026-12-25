'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 1 do PAGINA-JOGO-DESKTOP-PLAN): regras puras da Visão geral,
// carregamento sob demanda (custo zero na abertura e no Console) e regras visuais do CSS.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const R = require('../../renderer/fork/desktop/desktop-game-rules.js');

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime();

test('playStats: 14 barras terminando hoje, sessão conta no dia em que começou', () => {
  const now = at(2026, 12, 2, 20); // quarta-feira
  const sessions = [
    { startedAt: at(2026, 12, 2, 10), durationSec: 3600 },
    { startedAt: at(2026, 12, 1, 23), endedAt: at(2026, 12, 2, 1), durationSec: 7200 }, // passa da meia-noite: conta na terça
    { startedAt: at(2026, 11, 19, 10), durationSec: 600 }, // dia 1 das 14 barras
    { startedAt: at(2026, 11, 18, 10), durationSec: 999 } // fora da janela
  ];
  const s = R.playStats(sessions, now);
  assert.equal(s.days.length, 14);
  assert.equal(s.days[13].isToday, true);
  assert.equal(s.days[13].sec, 3600);
  assert.equal(s.days[12].sec, 7200);
  assert.equal(s.days[0].sec, 600);
  assert.equal(s.days[0].dayMs, new Date(2026, 10, 19).getTime());
  assert.equal(s.days[12].pct, 100, 'o maior dia é a barra cheia');
  assert.equal(s.days.reduce((a, d) => a + d.sec, 0), 3600 + 7200 + 600);
});

test('playStats: semana começa no domingo, mês no dia 1', () => {
  const now = at(2026, 12, 2, 20); // quarta; domingo = 29/11
  const s = R.playStats([
    { startedAt: at(2026, 11, 29), durationSec: 100 }, // domingo: semana sim, mês não
    { startedAt: at(2026, 11, 28), durationSec: 200 }, // sábado: nenhum
    { startedAt: at(2026, 12, 1), durationSec: 300 } // semana e mês
  ], now);
  assert.equal(s.weekSec, 400);
  assert.equal(s.monthSec, 300);
});

test('playStats: só dias com atividade recebem altura mínima no gráfico', () => {
  const { days } = R.playStats([
    { startedAt: at(2026, 12, 1), durationSec: 3600 },
    { startedAt: at(2026, 12, 3), durationSec: 1 }
  ], at(2026, 12, 3, 20));
  assert.deepEqual(days.slice(-3).map(d => d.pct), [100, 0, 4]);
});

test('playStats: entrada vazia ou estranha não quebra e não desenha barra', () => {
  for (const bad of [null, undefined, [], [null, {}, { durationSec: 'x' }, { startedAt: 5, durationSec: -3 }]]) {
    const s = R.playStats(bad, at(2026, 12, 2));
    assert.equal(s.days.length, 14);
    assert.equal(s.weekSec, 0);
    assert.ok(s.days.every(d => d.pct === 0));
  }
});

test('statStrip: sempre 4 cartões; sem dado fica com texto curto e muted (D9)', () => {
  const fmt = s => `${Math.round(s / 60)}m`;
  const none = R.statStrip({}, fmt, at(2026, 12, 2));
  assert.deepEqual(none.map(x => x.id), ['time', 'last', 'ach', 'disk']);
  assert.ok(none.every(x => x.muted));
  assert.deepEqual(none.map(x => x.value), ['Nunca jogado', 'Nunca jogado', 'Sem conquistas', 'Sem tamanho']);
  const full = R.statStrip({ totalSec: 1800, sessions: 3, lastMs: at(2026, 12, 1), ach: { total: 40, earned: 10 }, sizeBytes: 73.6 * 1073741824 }, fmt, at(2026, 12, 2));
  assert.ok(full.every(x => !x.muted));
  assert.equal(full[0].value, '30m');
  assert.equal(full[0].sub, '3 sessões');
  assert.equal(full[1].value, 'Ontem');
  assert.equal(full[2].value, '10 de 40');
  assert.equal(full[2].sub, '25%');
  assert.equal(full[3].value, '73,6 GB');
});

test('stateTags: só a etiqueta que for verdade, na ordem do plano (D8)', () => {
  assert.deepEqual(R.stateTags({}), []);
  assert.deepEqual(R.stateTags({ status: 'nada' }), []);
  assert.deepEqual(R.stateTags({ status: 'Beaten', fav: true, vault: true, manual: true, modsActive: 2 }).map(t => t.label),
    ['Zerado', 'Favorito', 'Save no Cofre', 'Manual', '2 mods ativos']);
  assert.equal(R.stateTags({ modsActive: 1 })[0].label, '1 mod ativo');
});

test('copyChecks: emulador só para ROM; techFacts lê a ficha sem inventar', () => {
  assert.equal(R.copyChecks({ isRom: false }).length, 3);
  const rom = R.copyChecks({ isRom: true, hasEmulator: true, emulatorName: 'PCSX2', hasCover: true });
  assert.equal(rom.length, 4);
  assert.deepEqual(rom.map(c => c.ok), [true, false, false, true]);
  assert.equal(rom[3].sub, 'PCSX2');
  const pend = R.copyChecks({ vault: null })[1];
  assert.equal(pend.ok, false);
  assert.equal(pend.pending, true);
  assert.equal(pend.sub, 'Verificando…');
  assert.deepEqual(R.techFacts({}, null), []);
  const facts = R.techFacts({ kind: 'rom', info: { dev: 'Nintendo', pub: 'Nintendo', release: '2025-06-05', genres: 'Corrida; Ação' } }, { emulatorName: 'Ryujinx' });
  assert.deepEqual(facts, [['Desenvolvedora', 'Nintendo'], ['Lançamento', '2025'], ['Gêneros', 'Corrida, Ação'], ['Emulador', 'Ryujinx']]);
});

test('findVaultEntry: pelo id, senão pelo título sem acento; nada quando não acha', () => {
  const res = { entries: [{ id: 'a', title: 'Outro' }], external: [{ id: 'z', title: 'Pokémon Ruby' }] };
  assert.equal(R.findVaultEntry(res, { id: 'a', title: 'x' }).id, 'a');
  assert.equal(R.findVaultEntry(res, { id: 'q', title: 'pokemon ruby' }).id, 'z');
  assert.equal(R.findVaultEntry(res, { id: 'q', title: 'nada' }), null);
  assert.equal(R.findVaultEntry(null, { id: 'a' }), null);
});

test('jogo Web: sem Mods, sem Saves, sem disco, sem Cofre nem pasta', () => {
  const M = require('../../renderer/fork/desktop/desktop-game-menu.js');
  const g = { kind: 'steam', source: 'web' }, abas = R.tabsOf(g).map(x => x.id);
  assert.ok(!abas.includes('mods') && !abas.includes('saves') && abas.includes('captures'));
  assert.equal(R.tabsOf({ kind: 'steam', source: 'steam' }).length, R.TABS.length);
  let t = 'overview'; const vistas = []; do { vistas.push(t); t = R.cycleTab(t, 1, g); } while (t !== 'overview');
  assert.deepEqual(vistas, abas);
  assert.equal(R.statStrip({ web: true }, () => '', at(2026, 12, 2)).find(x => x.id === 'disk').value, 'No navegador');
  assert.ok(!R.copyChecks({ web: true, vault: null }).some(x => x.id === 'vault'));
  const todas = { rename: true, coverSearch: true, coverOwn: true, openGameFolder: true, web: true };
  assert.deepEqual(M.actionsFor(g, null, todas).map(a => a.id).slice(-2), ['web-url', 'web-remove']);
  assert.ok(!M.actionsFor(g, null, todas).some(a => a.id === 'folder'));
});

test('cycleTab: LB/RB dão a volta nas seis abas (D5), todas prontas desde a fatia 3', () => {
  const ready = R.TABS.filter(t => t.ready).map(t => t.id);
  assert.deepEqual(ready, ['overview', 'achievements', 'captures', 'saves', 'mods', 'manual']);
  assert.equal(R.cycleTab('overview', 1), 'achievements');
  assert.equal(R.cycleTab('manual', 1), 'overview');
  assert.equal(R.cycleTab('overview', -1), 'manual');
  assert.equal(R.cycleTab('nada', 1), 'achievements', 'aba desconhecida conta como a primeira');
});

test('groupCapturesByDay: Hoje, Ontem e data por extenso, sem quebrar a ordem do visualizador', () => {
  const now = at(2026, 12, 2, 20);
  const items = [
    { url: 'a', mtimeMs: at(2026, 12, 2, 9) },
    { url: 'b', mtimeMs: at(2026, 12, 2, 8) },
    { url: 'c', mtimeMs: at(2026, 12, 1, 22) },
    { thumbUrl: 'd', mtimeMs: at(2026, 11, 12) },
    { url: 'e', mtimeMs: at(2025, 3, 4) },
    { name: 'sem url' },
    { url: 'f' }
  ];
  const g = R.groupCapturesByDay(items, now);
  assert.deepEqual(g.map(x => x.items.map(i => i.idx)), [[0, 1], [2], [3], [4], [6]]);
  assert.equal(g[0].label, 'Hoje');
  assert.equal(g[1].label, 'Ontem');
  assert.match(g[2].label, /^12 de novembro$/);
  assert.match(g[3].label, /2025/, 'ano aparece quando não é o atual');
  assert.equal(g[4].label, 'Sem data');
  assert.deepEqual(R.groupCapturesByDay(null, now), []);
});

test('achievement-rules: categoria e resumo (tiers do main valem sobre a página)', () => {
  const AR = require('../../renderer/fork/util/achievement-rules.js');
  assert.equal(AR.tierOf({ rarity: 5 }), 'gold');
  assert.equal(AR.tierOf({ rarity: 20 }), 'silver');
  assert.equal(AR.tierOf({ rarity: 70 }), 'bronze');
  assert.equal(AR.tierOf({ points: 50 }), 'gold');
  assert.equal(AR.tierOf({ categoryType: 'Platinum', rarity: 90 }), 'bronze', 'como o classifyRarity do main');
  assert.equal(AR.tierOf(null), 'bronze');
  const achs = [
    { name: 'Zebra', unlocked: false, rarity: 2 },
    { name: 'Alfa', unlocked: true, unlockedAt: 100, rarity: 50 },
    { name: 'Beta', unlocked: true, unlockedAt: 200, rarity: 15 }
  ];
  const sum = AR.summary({ total: 3, earned: 2, achievements: achs });
  assert.deepEqual(sum, { total: 3, earned: 2, pct: 66, platinum: false, tiers: { gold: 0, silver: 1, bronze: 1 } });
  assert.equal(AR.summary({ total: 2, earned: 2, achievements: [] }).platinum, true);
  assert.equal(AR.summary(null).pct, 0);
  const fromMain = AR.summary({ total: 100, earned: 50, achievements: achs, tiers: { gold: 7, silver: 20, bronze: 23, platinum: 0 } });
  assert.deepEqual(fromMain.tiers, { gold: 7, silver: 20, bronze: 23 }, 'conta a lista inteira, não só as 40 da página');
});

test('menu "…": as ações da modal antiga, só as que valem para o jogo (D7)', () => {
  const M = require('../../renderer/fork/desktop/desktop-game-menu.js');
  const all = { localOpenFolder: true, launchEmulator: true, artStudio: true };
  assert.deepEqual(M.actionsFor({ kind: 'steam', source: 'steam' }, null, all).map(a => a.id), ['rename', 'cover']);
  assert.deepEqual(M.actionsFor({ kind: 'steam', source: 'local' }, null, all).map(a => a.id), ['rename', 'cover', 'folder']);
  const rom = M.actionsFor({ kind: 'rom', file: 'x.iso' }, { hasEmulator: true, emulatorName: 'PCSX2' }, all);
  assert.deepEqual(rom.map(a => a.id), ['rename', 'cover', 'emu', 'studio']);
  assert.equal(rom[2].label, 'Abrir PCSX2');
  assert.deepEqual(M.actionsFor({ kind: 'rom', file: 'x.iso' }, { hasEmulator: false }, {}).map(a => a.id), ['rename', 'cover'], 'sem a ponte, sem a ação');
  assert.deepEqual(M.STATUS.map(x => x[0]), ['', 'Not Played', 'Plan to Play', 'Playing', 'On Hold', 'Played', 'Beaten', 'Completed', 'Abandoned'], 'os 8 status do Playnite, em inglês');
  const src = read('renderer/fork/desktop/desktop-game-menu.js');
  assert.match(src, /FORK_MODAL\.closeAll\(\); \/\/ camadas fora antes do upstream/, 'Art Studio fecha as camadas antes das Configurações');
  assert.doesNotMatch(src, /addEventListener\(['"]key(down|up)/);
  assert.doesNotMatch(src, /catch\s*\{\s*\}/);
});

test('carga: página do Desktop só sob demanda pelo manager, nunca na abertura nem no Console', () => {
  const html = read('renderer/index.html');
  assert.doesNotMatch(html, /fork\/desktop\//, 'nada do Desktop no index.html');
  const mgr = read('renderer/fork/layouts/manager.js');
  assert.match(mgr, /function loadDesktopGame\(\)/);
  assert.match(mgr, /href: 'fork\/desktop\/desktop-game\.css'/);
  assert.match(mgr, /src: 'fork\/util\/achievement-rules\.js'/);
  assert.doesNotMatch(html, /achievement-rules\.js/, 'regras de conquista também só sob demanda');
  assert.match(mgr, /src: 'fork\/desktop\/desktop-game-tabs\.js'/);
  assert.match(mgr, /src: 'fork\/desktop\/desktop-game-menu\.js'/);
  assert.doesNotMatch(read('renderer/fork/local/local-ui.js'), /FORK_GAME_DETAILS/, 'Jogos Locais abre a página pelo ctx.openDetails');
  assert.match(mgr, /window\.FORK_CONSOLE_MANUAL \? null : add\('script', \{ src: 'fork\/theme\/console-manual\.js' \}\)/, 'não recarrega o módulo do Console se ele já está na página');
  assert.match(read('renderer/fork/theme/console-manual.js'), /openPdfDocument, \/\/ \[FORK\]/, 'o Desktop abre PDF pelo mesmo código do Console');
  assert.match(mgr, /if \(activeTheme !== 'console' && window\.FORK_LAYOUT_RECOMP_HUB && window\.FORK_LAYOUT_RECOMP_HUB\.openGame\)/, 'fora do Console todo jogo aberto vira a página (D11)');
  assert.match(mgr, /openGameById: \(gameId, _tab\) => \{\s*const shelves = \(bridge\(\) && bridge\(\)\.getShelves/, 'notificação abre o jogo sem ReferenceError');
  const hub = read('renderer/fork/layouts/recomp-hub.js');
  assert.match(hub, /function openGame\(g, sh\)/);
  assert.match(hub, /state\.tab === 'game' && window\.FORK_DESKTOP_GAME[^\n]*handleAction\(action\)/, 'Esc e B chegam primeiro à página');
});

test('visual: peso de fonte até 600, sem keydown nem leitura de controle no módulo', () => {
  const css = read('renderer/fork/desktop/desktop-game.css');
  for (const m of css.matchAll(/font-weight:\s*(\d+)/g)) assert.ok(Number(m[1]) <= 600, `font-weight ${m[1]}`);
  assert.doesNotMatch(css, /box-shadow:[^;]*rgba\((?!0, 0, 0)/, 'sem sombra colorida');
  const js = read('renderer/fork/desktop/desktop-game.js');
  assert.doesNotMatch(js, /addEventListener\(['"]key(down|up)/);
  assert.doesNotMatch(js, /getGamepads/);
  assert.doesNotMatch(js, /catch\s*\{\s*\}/);
  assert.doesNotMatch(js, /(back|modal\w*)\.remove\(\)/i, 'camada fecha por _fkClose, nunca remove() direto');
  assert.match(js, /FORK_MODAL\.open\(\{[\s\S]*?className: 'fkd-viewer-back'/, 'visualizador é camada do FORK_MODAL');
  const tabs = read('renderer/fork/desktop/desktop-game-tabs.js');
  assert.doesNotMatch(tabs, /addEventListener\(['"]key(down|up)/);
  assert.doesNotMatch(tabs, /getGamepads/);
  assert.doesNotMatch(tabs, /catch\s*\{\s*\}/);
  assert.doesNotMatch(tabs, /readFileSync|statSync|execSync/);
  // ações destrutivas em dois toques: o primeiro só arma a confirmação
  assert.match(tabs, /act === 'restore' \? root\.FORK_CONFIRM\.restoreSave\(.+\) : root\.FORK_CONFIRM\.deleteSave\(/);
  assert.match(tabs, /await root\.FORK_CONFIRM\.removeMod\(mod\)/);
  assert.match(tabs, /await root\.FORK_CONFIRM\.ask\(\{ title: t\('Remover o manual importado\?'\)/);
  assert.ok(!/st\.ui\.confirm\b/.test(tabs), 'nada mais se apaga no segundo toque do mesmo botão');
});

test('histórico de sessões na ficha desktop fica em coluna com tempo, conquistas e prints', () => {
  const css = read('renderer/fork/desktop/desktop-game.css');
  const js = read('renderer/fork/desktop/desktop-game.js');
  assert.match(css, /\.fkd-sess-list\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column/);
  assert.match(js, /sessionCounts\(x\)/);
  assert.match(js, /fkd-sess-kpis/);
  assert.match(js, /\{n\} conquistas/);
  assert.match(js, /\{n\} prints/);
});
