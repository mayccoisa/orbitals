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
  assert.deepEqual(R.stateTags({ status: 'finished', fav: true, vault: true, manual: true, modsActive: 2 }).map(t => t.label),
    ['Zerado', 'Favorito', 'Save no Cofre', 'Manual', '2 mods ativos']);
  assert.equal(R.stateTags({ modsActive: 1 })[0].label, '1 mod ativo');
});

test('copyChecks: emulador só para ROM; techFacts lê a ficha sem inventar', () => {
  assert.equal(R.copyChecks({ isRom: false }).length, 3);
  const rom = R.copyChecks({ isRom: true, hasEmulator: true, emulatorName: 'PCSX2', hasCover: true });
  assert.equal(rom.length, 4);
  assert.deepEqual(rom.map(c => c.ok), [true, false, false, true]);
  assert.equal(rom[3].sub, 'PCSX2');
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

test('carga: página do Desktop só sob demanda pelo manager, nunca na abertura nem no Console', () => {
  const html = read('renderer/index.html');
  assert.doesNotMatch(html, /fork\/desktop\//, 'nada do Desktop no index.html');
  const mgr = read('renderer/fork/layouts/manager.js');
  assert.match(mgr, /function loadDesktopGame\(\)/);
  assert.match(mgr, /href: 'fork\/desktop\/desktop-game\.css'/);
  assert.match(mgr, /activeTheme !== 'console' && activeMode === 'recomp-hub'[^\n]*FORK_LAYOUT_RECOMP_HUB\.openGame/, 'só no Desktop (menu lateral) a página substitui a modal');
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
});
