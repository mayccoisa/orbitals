'use strict';
// DESKTOP-LANCAMENTO (D1 a D3): a tela de início do Console vale também no Modo Desktop, por um gancho só no launchNow.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const R = p => fs.readFileSync(path.join(__dirname, '..', '..', p), 'utf8');

test('o visual da tela de início não depende mais do tema Console', () => {
  const css = R('renderer/fork/theme/console-launch.css');
  assert.ok(!/body\.fkc-console-theme/.test(css), 'console-launch.css ainda preso em fkc-console-theme');
  assert.ok(/body\.fkcl-launch-on \.launch/.test(css));
  const js = R('renderer/fork/theme/console-launch.js');
  assert.ok(/function setLaunchActive\(on\)/.test(js));
  assert.ok(/classList\.contains\('fkcl-launch-on'\)/.test(js), 'sync do DOM do upstream precisa valer no Desktop');
});

test('o begin sai de um ponto só (launchNow) e não exige o tema Console', () => {
  const m = R('renderer/fork/layouts/manager.js');
  assert.ok(!/activeTheme === 'console' && window\.FORK_CONSOLE_LAUNCH\) window\.FORK_CONSOLE_LAUNCH\.begin/.test(m));
  assert.ok(/function onLaunchStart\(game, shelf\)/.test(m));
  assert.ok(/function ensureLaunchUi\(\)/.test(m));
  assert.ok(/setThemeActive\(false\);\r?\n\s+ensureLaunchUi\(\);/.test(m), 'Desktop liga a tela de início ao entrar');
  const app = R('renderer/app.js');
  assert.ok(/launchCtx=\{g,s\};if\(window\.FORK_HUB&&FORK_HUB\.onLaunchStart\)FORK_HUB\.onLaunchStart\(g,s\);/.test(app));
});

test('ensureLaunchUi carrega só os dois arquivos da tela de início', () => {
  const m = R('renderer/fork/layouts/manager.js');
  const body = m.slice(m.indexOf('function ensureLaunchUi()'), m.indexOf('function onLaunchStart('));
  assert.ok(body.includes("'fork/theme/console-launch.css'") && body.includes("'fork/theme/console-launch.js'"));
  assert.ok(!/console\.js'|console-b\.css/.test(body));
});

// D4: "Jogando agora". Estado num lugar só, limpo nas três saídas, sem polling, e os cartões dos dois modos com data-gid.
test('Jogando agora: estado marcado no início e limpo em onExited, onWatchGaveUp e endLaunch', () => {
  const m = R('renderer/fork/layouts/manager.js');
  assert.ok(/setNowPlaying\(game\.id\)/.test(m), 'onLaunchStart precisa marcar o jogo');
  assert.ok(/onExited\(\(\) => setNowPlaying\(null\)\)/.test(m));
  assert.ok(/onWatchGaveUp\(\(\) => setNowPlaying\(null\)\)/.test(m));
  assert.ok(/function onLaunchEnd\(\) \{ setNowPlaying\(null\); \}/.test(m));
  assert.ok(/new CustomEvent\('fk:now-playing'/.test(m));
  assert.ok(!/setInterval/.test(m.slice(m.indexOf('DESKTOP-LANCAMENTO D4'), m.indexOf('function onLaunchStart'))), 'sem polling');
  const app = R('renderer/app.js');
  assert.ok(/function endLaunch\(\)\{if\(window\.FORK_HUB&&FORK_HUB\.onLaunchEnd\)FORK_HUB\.onLaunchEnd\(\);/.test(app));
});

test('Jogando agora: cartões da Home e da Biblioteca nos dois modos carregam data-gid', () => {
  assert.ok(/class="rc-card" data-gid=/.test(R('renderer/fork/layouts/recomp-hub.js')));
  assert.ok(/class="fk-game-card" data-gidx="\$\{idx\}" data-gid=/.test(R('renderer/fork/layouts/platform-hub.js')));
  assert.ok(/class="fkh-tile" data-row="\$\{i\}" data-gid=/.test(R('renderer/fork/theme/console-home.js')));
  assert.ok(/data-gi="\$\{i\}" data-gid=/.test(R('renderer/fork/theme/console-library.js')));
});

test('Jogando agora: pulso só em opacity, parado com movimento reduzido, sem sombra colorida e com tradução', () => {
  const css = R('renderer/fork/fork.css');
  const bloco = css.slice(css.indexOf('DESKTOP-LANCAMENTO D4'));
  const frames = bloco.match(/@keyframes fk-np-[\s\S]*?\}\s*\}/g) || [];
  assert.strictEqual(frames.length, 2);
  frames.forEach(k => assert.ok(!/transform|width|height|box-shadow/.test(k.replace(/@keyframes \S+/, '')), k));
  assert.ok(/prefers-reduced-motion: reduce[\s\S]*animation: none/.test(bloco));
  assert.ok(!/box-shadow/.test(bloco));
  assert.ok(!/font-weight: ?[7-9]00/.test(bloco));
  assert.ok(/"Jogando agora": "Now playing"/.test(R('renderer/fork/i18n/en/v1351.js')));
});

// D6: voltar ao Orbitals com o jogo aberto mostra o menu com o cartão marcado; Jogar no mesmo jogo não relança
test('D6: a volta da janela com o jogo aberto chama o fork, sem endLaunch, e Jogar no jogo em sessão é barrado', () => {
  const app = R('renderer/app.js');
  const aside = app.slice(app.indexOf('api.onRunAside&&api.onRunAside('), app.indexOf('api.onRunAside&&api.onRunAside(') + 600);
  assert.match(aside, /wasAside[\s\S]*!on&&wasAside&&mode==="launch"[\s\S]*FORK_HUB\.onWindowBackWhilePlaying\(\)/);
  assert.match(app, /async function launchNow\(g,underInsert\)\{if\(window\.FORK_HUB&&FORK_HUB\.blockRelaunch&&FORK_HUB\.blockRelaunch\(g\)\)return;/);
  const mgr = R('renderer/fork/layouts/manager.js');
  const fn = mgr.slice(mgr.indexOf('function onWindowBackWhilePlaying'), mgr.indexOf('function blockRelaunch'));
  assert.ok(fn.length > 0, 'onWindowBackWhilePlaying existe');
  assert.doesNotMatch(fn, /endLaunch|onLaunchEnd|setNowPlaying\(null\)/, 'a volta não encerra a sessão');
  assert.match(fn, /FORK_NOW_PLAYING/);
  assert.match(fn, /FORK_CONSOLE_LAUNCH\.hide\(\)/);
  assert.match(fn, /onReturnFromGameOrPanel\(\)/);
  assert.match(fn, /applyNowPlaying\(\)/);
  assert.match(mgr, /onWindowBackWhilePlaying,\s*\r?\n\s*blockRelaunch,/);
  assert.equal((mgr.match(/if \(blockRelaunch\((g|game)\)\) return;/g) || []).length, 2, 'launchById e launchGame do contexto barram antes de fechar o hub');
  const cl = R('renderer/fork/theme/console-launch.js');
  assert.match(cl, /function hide\(\)/);
  assert.match(cl, /^\s+hide,$/m);
  assert.match(R('renderer/fork/i18n/en/v1351.js'), /"Já está em execução": "Already running"/);
  assert.match(R('renderer/fork/theme/console-home.js'), /FORK_NOW_PLAYING/);
});

test('D1: begin e renderPreview ligam só a tela de início, nunca o tema Console inteiro', () => {
  const js = R('renderer/fork/theme/console-launch.js');
  const corpo = nome => {
    const i = js.indexOf(`function ${nome}(`);
    const j = js.indexOf('\n  function ', i + 1);
    return js.slice(i, j < 0 ? undefined : j);
  };
  for (const nome of ['begin', 'renderPreview']) {
    const b = corpo(nome);
    assert.ok(/setLaunchActive\(true\)/.test(b), `${nome} precisa ligar fkcl-launch-on`);
    assert.ok(!/setThemeActive\(/.test(b), `${nome} não pode ligar fkc-console-theme (D1)`);
  }
});

test('Jogando agora no Console: o selo de plataforma sai do tile marcado (mesmo canto do rótulo)', () => {
  assert.match(R('renderer/fork/fork.css'), /\[data-fk-playing\] \.fkc-plat-chip \{ visibility: hidden; \}/);
});
