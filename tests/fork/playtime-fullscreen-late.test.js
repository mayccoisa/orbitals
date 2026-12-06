'use strict';
// Tempo jogado quando o jogo só vai para tela cheia tarde (revisão de 06/12/2026, R2). A espera do GAMEFS subiu para
// 30 min por causa do emulador que aplica atualização antes do jogo; deslocar o início sempre que o GAMEFS chegava
// apagava os 25 min de quem jogou em janela e só depois foi para tela cheia. O padwatch agora conta os segundos com
// botão apertado no controle enquanto a janela do jogo está na frente e a capa de carregamento está baixa.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const activity = require(path.join(ROOT, 'main/fork/activity.js'));
const MIN = 60 * 1000;
const t0 = Date.UTC(2026, 11, 6, 20, 0, 0);

test('vira tela cheia tarde, já jogando em janela: o início fica no lançamento', () => {
  const r = activity.playStartAfterFullscreen({ startedAt: t0, fsAt: t0 + 25 * MIN, windowPlaySec: 600 });
  assert.equal(r.at, t0);
  assert.equal(r.discardedMs, 0);
});

test('loader antes do jogo (sem jogar na janela): o início vai para a tela cheia e o descarte é medido', () => {
  const r = activity.playStartAfterFullscreen({ startedAt: t0, fsAt: t0 + 5 * MIN, windowPlaySec: 0 });
  assert.equal(r.at, t0 + 5 * MIN);
  assert.equal(r.discardedMs, 5 * MIN);
  // alguns toques no controle durante a tela de atualização não viram tempo jogado
  const r2 = activity.playStartAfterFullscreen({ startedAt: t0, fsAt: t0 + 5 * MIN, windowPlaySec: 6 });
  assert.equal(r2.at, t0 + 5 * MIN);
  // sem contagem (padwatch antigo), vale o comportamento do loader
  assert.equal(activity.playStartAfterFullscreen({ startedAt: t0, fsAt: t0 + MIN }).at, t0 + MIN);
});

test('activity.onPlaying respeita o início decidido', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-play-'));
  try {
    activity.init({ userDataDir: dir, metaLookup: () => ({ systemId: 'ps2', title: 'Jogo', source: 'emulator' }) });
    activity.onStart('ps2:a.iso', {}, t0);
    assert.equal(activity.onPlaying(t0 + 25 * MIN, { keepStart: true }).playingAt, t0);
    activity.onUndo();
    activity.onStart('ps2:a.iso', {}, t0);
    assert.equal(activity.onPlaying(t0 + 5 * MIN).playingAt, t0 + 5 * MIN);
    activity.onUndo();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('padwatch manda a contagem junto do GAMEFS e o main.js usa a decisão, com log do descarte', () => {
  const pw = fs.readFileSync(path.join(ROOT, 'main/padwatch.js'), 'utf8');
  assert.ok(/Write-Output \("GAMEFS " \+ \$winPlay\)/.test(pw), 'GAMEFS leva os segundos jogados na janela');
  assert.ok(/\$winPlay \+= 1/.test(pw), 'conta os segundos com botão apertado');
  assert.ok(/\/\^GAMEFS\(\?: \(\\d\+\)\)\?\$\//.test(pw), 'o leitor aceita GAMEFS com e sem número');
  const main = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const i = main.indexOf('function gameOnScreen('); const body = main.slice(i, main.indexOf('\n}', i));
  assert.ok(body.includes('playStartAfterFullscreen'), 'gameOnScreen decide pelo sinal');
  assert.ok(/log\([^)]*descart/.test(body), 'registra o tempo descartado');
  assert.ok(!/histOpen\.at = Date\.now\(\)/.test(body), 'não pula mais o início para o GAMEFS sem olhar o sinal');
});
