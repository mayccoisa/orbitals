'use strict';
// [FORK] HOME-FOCO-NO-JOGO (docs/HOME-FOCO-NO-JOGO-PLAN.md): regras do destaque do Início e do header novo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const home = require(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-home.js'));
const SHELL = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console.js'), 'utf8');
const DAY = 86400000;

test('lastDays soma por dia e ignora o que é mais antigo que a janela', () => {
  const now = new Date(2026, 11, 14, 20, 0).getTime();
  const days = home.lastDays([
    { endedAt: now - 1000, durationSec: 600 },
    { endedAt: now - 2000, durationSec: 300 },
    { endedAt: now - 3 * DAY, durationSec: 120 },
    { endedAt: now - 40 * DAY, durationSec: 999 }
  ], now, 14);
  assert.equal(days.length, 14);
  assert.equal(days[13], 900);
  assert.equal(days[10], 120);
  assert.equal(days.reduce((a, b) => a + b, 0), 1020);
});

test('latestSave pega o backup mais recente do jogo ou null', () => {
  const vault = { entries: [
    { id: 'a', autoBackup: true, snapshots: [{ createdAt: 10, sizeBytes: 5 }, { createdAt: 30, sizeBytes: 7 }] },
    { id: 'b', snapshots: [], liveBytes: 42 }
  ] };
  assert.deepEqual(home.latestSave(vault, 'a'), { auto: true, atMs: 30, bytes: 7, count: 2 });
  assert.deepEqual(home.latestSave(vault, 'b'), { auto: false, atMs: 0, bytes: 42, count: 0 });
  assert.equal(home.latestSave(vault, 'z'), null);
  assert.equal(home.latestSave(null, 'a'), null);
});

test('H11: o Perfil sai do ciclo LB/RB e LB/RB troca as abas dentro dele', () => {
  assert.match(SHELL, /LB_STOPS = STOPS\.filter\(s => s !== 'profile'\)/);
  assert.match(SHELL, /\(act === 'lb' \|\| act === 'rb'\) && section === 'profile'/);
});

test('o Início antigo saiu: nenhuma tela lê mais a chave ui.homeFoco (dono, 22/12/2026)', () => {
  const dir = path.join(__dirname, '..', '..', 'renderer', 'fork');
  const bad = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name))
    : /\.(js|css)$/.test(e.name) && /homeFoco|fkc-bar-left|\.fkc-hf[ .]|fkh-hf|Início novo \(beta\)/.test(fs.readFileSync(path.join(d, e.name), 'utf8')) && bad.push(e.name));
  walk(dir);
  assert.deepEqual(bad, []);
});

test('toda aba do Console é marcada como aba, e a seta não para nela (dono, 22/12/2026)', () => {
  const dir = path.join(__dirname, '..', '..', 'renderer', 'fork');
  const ler = f => fs.readFileSync(path.join(dir, f), 'utf8');
  const abas = [['theme/console.js', 'data-sec="${s.id}"'], ['theme/console.js', 'data-tab="${pt.id}"'], ['theme/console-library.js', 'data-ltab="${tb.id}"'],
    ['theme/console-news.js', 'data-ntab="${f.id}"'], ['theme/console-store.js', 'data-stab="${tb.id}"'], ['theme/console-notifications.js', 'data-cfilter="${fl.id}"']];
  for (const [f, aba] of abas) assert.ok(ler(f).includes(aba + ' data-fx data-fx-tab '), `${f}: ${aba} sem data-fx-tab`);
  assert.match(ler('music/music-ui.js'), /data-fx data-fx-tab data-fx-group/);
  assert.match(ler('theme/focus-engine.js'), /hasAttribute\('data-fx-tab'\)\) continue/);
});

test('H12: o header não desenha glifo de botão', () => {
  const bar = SHELL.slice(SHELL.indexOf('function barHtml()'), SHELL.indexOf('function tick'));
  assert.doesNotMatch(bar, /glyph\(/);
  const tabs = SHELL.slice(SHELL.indexOf('function tabsHtml'), SHELL.indexOf('function barHtml()'));
  assert.doesNotMatch(tabs, /glyph\(/);
});

test('H12: nenhuma tela do Console desenha glifo de botão fora do rodapé de dicas', () => {
  const dir = path.join(__dirname, '..', '..', 'renderer', 'fork');
  const files = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? (e.name !== 'i18n' && walk(path.join(d, e.name))) : /\.js$/.test(e.name) && files.push(path.join(d, e.name)));
  walk(dir);
  // permitidos: o próprio console.js (rodapé e a função), o rodapé do menu do jogo e o rodapé da tela de avisos de conquista
  const ok = new Set(['console.js', 'console-game-menu.js', 'console-ach-notify.js']);
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    if (ok.has(path.basename(f))) continue;
    if (/glyph\(\s*['"](lt|rt|lb|rb|a|b|x|y|menu|view)['"]\s*\)/.test(src)) bad.push(path.basename(f));
  }
  assert.deepEqual(bad, []);
  const ach = fs.readFileSync(path.join(dir, 'theme', 'console-ach-notify.js'), 'utf8');
  assert.doesNotMatch(ach, /fkan-chips">\$\{glyph/);
});

test('achOf acha as conquistas pelo id da biblioteca e, sem id, pelo título normalizado', () => {
  const map = { byId: { g1: { earned: 3, total: 10 } }, byTitle: { pequenosgolems: { earned: 12, total: 20 } } };
  assert.deepEqual(home.achOf(map, 'g1', 'X'), { earned: 3, total: 10 });
  assert.deepEqual(home.achOf(map, 'g2', 'Pequenos Golems'), { earned: 12, total: 20 });
  assert.equal(home.achOf(map, 'g3', 'Outro'), null);
  assert.equal(home.achOf(null, 'g1', 'X'), null);
});
