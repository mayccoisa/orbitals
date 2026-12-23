'use strict';
// [FORK] Testes dos ajustes da v1.35.1:
// 1. Perfil ao iniciar (entrar direto vs perguntar) + manter perfil na troca Console <-> Desktop
// 2. Grade de 5 destaques na Home do Desktop (recomp-hub.js)
// 3. Museu 3D: otimizações de performance + até 2 consoles por fileira + quebra pela largura física
// 4. Jogos Locais: cabeçalho enxuto, botão + Adicionar com dropdown e barra lateral navegável no controle
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

test('perfis: main/fork/index.js suprime askWhoPlays na troca de modo e registra fork:profiles:setAutoLogin', () => {
  const idx = read('main', 'fork', 'index.js');
  const preload = read('preload.js');
  const mgr = read('renderer', 'fork', 'layouts', 'manager.js');
  const con = read('renderer', 'fork', 'theme', 'console.js');
  const dprof = read('renderer', 'fork', 'desktop', 'desktop-profile.js');

  assert.match(idx, /handle\('fork:profiles:setAutoLogin'/);
  assert.match(idx, /suppressProfileAsk\(30000\)/);
  assert.match(idx, /profiles\.autoLoginId && profiles\.autoLoginId\(\)/);
  assert.match(idx, /const list = await profiles\.list\(\);/);
  assert.match(preload, /profilesSetAutoLogin:\s*id\s*=>\s*call\('fork:profiles:setAutoLogin'/);
  assert.match(mgr, /if \(persist\) window\.FORK_ACCOUNT_CHOSEN = true;/);
  assert.match(con, /if \(offProfilesAsk\) \{ offProfilesAsk\(\); offProfilesAsk = null; \}/);
  assert.match(dprof, /ensureAutoLogin/);
  assert.match(dprof, /onProfilesChanged/);
});

test('perfis: Configurações Console e Desktop expõem seletor Perfil ao iniciar e corrigem leitura/abertura', () => {
  const cs = read('renderer', 'fork', 'theme', 'console-settings.js') + read('renderer', 'fork', 'theme', 'console-settings-rows.js');
  const ds = read('renderer', 'fork', 'desktop', 'desktop-settings-native.js');

  assert.match(cs, /id:\s*'autoLoginProfile'/);
  assert.match(cs, /profilesSetAutoLogin/);
  assert.match(cs, /FORK_ACCOUNTS_OPEN/);
  assert.match(ds, /profiles\.autoLogin/);
  assert.match(ds, /profilesSetAutoLogin/);
  assert.match(ds, /snap\.profiles\.active \|\| snap\.profiles\.activeId/);
});

test('Desktop Home: destaques em grade .rc-featured-grid, uma linha no tamanho padrão de capa, sem slideshow automático', () => {
  const hub = read('renderer', 'fork', 'layouts', 'recomp-hub.js');
  const css = read('renderer', 'fork', 'layouts', 'desktop-shell.css');

  assert.match(hub, /class="rc-row-sec rc-featured-sec" id="rcHero"/);
  assert.match(hub, /class="rc-featured-grid"/);
  assert.doesNotMatch(hub, /startHeroAutoRotate\(currentHeroList\.length\)/);
  assert.match(hub, /return scored\.slice\(0, 16\)/); // o que passa da linha o CSS esconde (guia.md, 3.10)
  assert.match(css, /\.rc-featured-grid[\s\S]*?repeat\(var\(--rcd-cover-cols[^;]*minmax\(0,\s*1fr\)\)/);
  // plataforma do card é ícone (chip com máscara), não tag de texto
  assert.match(hub, /function platChipHtml/);
  assert.doesNotMatch(hub, /rc-card-plat">\$\{esc\(libPlatTag\(x\.platId/);
});

test('Museu 3D: otimizações de performance (pool de luzes, culling, segments 2/1, prCap 1.0, raceOk)', () => {
  const mus = read('renderer', 'museum.js');

  assert.match(mus, /const prCap = Math\.min\(1, perf\(\)\.pr\)/);
  assert.match(mus, /new RB\(d, ch, w, 2, cr\)/);
  assert.match(mus, /new RB\(d \+ \.006, ch \+ \.006, w \+ \.006, 1, cr \+ \.003\)/);
  assert.match(mus, /if \(poolOk === null\) poolOk = true;/);
  assert.match(mus, /if \(raceOk === null\) raceOk = true;/);
  assert.match(mus, /if \(rw === r\) shadowDirty = true;/);
  assert.match(mus, /function cullScene\(\)/);
  assert.match(mus, /rw\.boxes\.forEach\(b => \{ b\.castShadow = want; \}\)/);
});

test('Museu 3D: até 2 consoles por fileira, largura adaptativa lineW + fog/câmera dinâmicos e navegação contínua', () => {
  const mus = read('renderer', 'museum.js');

  assert.match(mus, /const MAX_LINE_W = 10\.8;/);
  assert.match(mus, /const PAIR_GAP = \.85;/);
  assert.match(mus, /const lineW = Math\.max\(MAX_LINE_W,/);
  assert.match(mus, /dm\.totalW <= lineW/);
  assert.match(mus, /da\.totalW \+ PAIR_GAP \+ db\.totalW <= lineW/);
  assert.match(mus, /function syncViewRange\(\)/);
  assert.match(mus, /const AMB_LIFT = \(\) => \(lampPooled\(\) \? 1\.45 : 1\);/);
  assert.match(mus, /const focusRow = \(wide && wideSel < rows\.length\) \? wideSel : rowI;/);
  assert.match(mus, /function rowAtLine\(targetLine, wantSlot\)/);
  assert.match(mus, /r\.partCount > 1 && r\.partIdx < r\.partCount - 1/);
  assert.match(mus, /r\.slot === 0 && r\.pairWith >= 0/);
});

test('Jogos Locais: cabeçalho enxuto, dropdown + Adicionar, barra lateral e navegação de controle', () => {
  const loc = read('renderer', 'fork', 'local', 'local-ui.js');
  const css = read('renderer', 'fork', 'fork.css');

  // JOGOS-LOCAIS-SAUDE D1 (09/12/2026): três abas; Procurar e Reparar moram dentro da Biblioteca
  assert.match(loc, /const MODAL_TABS = \['library', 'folders', 'history'\]/);
  assert.match(loc, /data-loc="toggleAddMenu"/);
  assert.match(loc, /class="fk-loc-add-menu"/);
  assert.match(loc, /data-loc="addManualExe"/);
  assert.match(loc, /data-loc="scanFolderManual"/);
  assert.match(loc, /class="fk-loc-side"/);
  assert.match(loc, /if \(state\.addMenuOpen\)/);
  assert.match(loc, /cur\.closest\('\.fk-loc-side'\)/);
  assert.match(loc, /cur\.closest\('\.fk-loc-body'\)/);
  assert.match(css, /\.fk-loc-side\s*\{/);
  assert.match(css, /\.fk-loc-add-menu\s*\{/);
  assert.match(css, /\.fk-loc-nav-item\.fk-pad-focus/);
});
