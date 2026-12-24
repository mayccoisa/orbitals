// A Steam na conta do Orbitals, nos dois modos (docs/STEAM-CONTAS-NUVEM-PLAN.md, fatia 2), com dois aparelhos de mentira:
// o "pc" salva a chave e responde à pergunta; o "ally" abre depois, sem nada, e recebe. Confere o efeito na tela.
// Uso: node scripts/regressao/steam-conta.mjs [console|padrao] [--prints pasta] [--na-tela]
// Tudo mora em os.tmpdir(); o servidor é deste processo e a Steam é a do gancho-steam-conta.cjs. A chave é inventada.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { HUB, servidor } from '../dev-steam-contas-hub.mjs';
import { ate, clicar, inicio, nav } from './fluxos.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(AQUI, '..', '..');
assert.ok(fs.readFileSync(path.join(REPO, 'main.js'), 'utf8').includes('process.env.ORBITALS_DATA_DIR'), 'sem o hook de dados isolados');
const iP = process.argv.indexOf('--prints'), PRINTS = iP > 0 ? path.resolve(process.argv[iP + 1]) : '';
if (PRINTS) fs.mkdirSync(PRINTS, { recursive: true });
const TEMAS = ['console', 'padrao'].filter(x => !process.argv.some(a => a === 'console' || a === 'padrao') || process.argv.includes(x));
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-steam-conta-'));
const ok = (v, msg) => { assert.ok(v, msg); console.log('  ok ', msg); };
const nada = async p => { const e = await p; assert.equal(e, null, e || ''); };
const VERSAO = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).version;
const ID = '76561190000000001', CHAVE = '0123456789abcdef'.repeat(2), CHAVE2 = 'fedcba9876543210'.repeat(2), RUIM = 'f'.repeat(32);

// ---------- app ----------
let app = null;
const iS = process.argv.indexOf('--so'), SO = iS > 0 ? process.argv[iS + 1] : ''; // pc, ally ou outros
async function abrir(tema, nome, hub) {
  const dir = path.join(raiz, tema + '-' + nome), dados = path.join(dir, 'dados'), steam = path.join(dir, 'Steam');
  fs.mkdirSync(path.join(steam, 'steamapps', 'common', '99990300'), { recursive: true }); fs.mkdirSync(path.join(steam, 'config'), { recursive: true }); fs.mkdirSync(dados, { recursive: true });
  execFileSync(process.execPath, [path.join(REPO, 'scripts', 'dev-seed.js'), dados], { stdio: 'ignore' });
  fs.writeFileSync(path.join(steam, 'steam.exe'), ''); fs.mkdirSync(path.join(steam, 'userdata'), { recursive: true });
  fs.writeFileSync(path.join(steam, 'config', 'loginusers.vdf'), `"users"\n{\n\t"${ID}"\n\t{\n\t\t"AccountName"\t\t"conta-falsa"\n\t\t"PersonaName"\t\t"Conta Falsa"\n\t\t"MostRecent"\t\t"1"\n\t}\n}\n`);
  fs.writeFileSync(path.join(steam, 'steamapps', 'appmanifest_99990300.acf'), '"AppState"\n{\n\t"appid"\t\t"99990300"\n\t"name"\t\t"Já Instalado Falso"\n\t"StateFlags"\t\t"4"\n\t"installdir"\t\t"99990300"\n\t"SizeOnDisk"\t\t"9000000"\n}\n');
  const f = path.join(dados, 'config.json'), cfg = JSON.parse(fs.readFileSync(f, 'utf8'));
  cfg.setupDone = true; cfg.steam = { enabled: true, path: steam, hideTools: true };
  cfg.ui = { ...cfg.ui, bootAnim: false, luckyThemeEnabled: false, updateCheck: false, autoCovers: false, autoManuals: false, language: 'pt', lastSeenVersion: VERSAO, forkTheme: tema, startMode: tema === 'console' ? 'console' : 'desktop', startModeFromDesktop: tema === 'console' ? 'console' : 'desktop', startFullscreen: false, clipHint: true, previewHint: true, deckHint: true, leaveHint: true };
  fs.writeFileSync(f, JSON.stringify(cfg));
  const env = { ...process.env, ORBITALS_DATA_DIR: dados, ORBITALS_SEM_CHIP: '1', ORBITALS_TEST_HUB: hub, ORBITALS_TEST_HUB_KEY: HUB, ProgramFiles: dir, 'ProgramFiles(x86)': dir };
  delete env.ELECTRON_RUN_AS_NODE;
  const quieto = process.argv.includes('--na-tela') ? [] : ['-r', path.join(AQUI, 'gancho-quieto.cjs')];
  app = await _electron.launch({ args: ['-r', path.join(AQUI, 'gancho-steam-conta.cjs'), ...quieto, '.', '--windowed', '--mute-audio', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion'], cwd: REPO, env, timeout: 45000 });
  let page = null;
  for (const fim = Date.now() + 45000; !page && Date.now() < fim;) { page = app.windows().find(x => /index\.html/.test(x.url())) || null; if (!page) await new Promise(r => setTimeout(r, 200)); }
  assert.ok(page, 'a janela não abriu');
  page.erros = [];
  page.on('pageerror', e => page.erros.push(e.message));
  page.on('console', m => { if (/is not defined|is not a function|Cannot read prop/.test(m.text())) page.erros.push(m.text()); });
  ok(await ate(page, `!!(window.FORK_HUB && FORK_HUB.getTheme() === '${tema}' && window.BS_FORK_BRIDGE && (BS_FORK_BRIDGE.getShelves() || []).some(s => (s.games || []).some(g => g && g.id === 'steam-99990300')))`, 45000), `${nome}: abriu com o jogo instalado da Steam falsa`);
  const deste = await page.evaluate(`(BS_FORK_BRIDGE.getShelves() || []).flatMap(s => s.games || []).filter(g => g && /^steam-/.test(g.id) && !/^steam-999903/.test(g.id)).length`);
  assert.equal(deste, 0, 'a biblioteca da Steam verdadeira deste PC entrou no teste');
  assert.ok(await ate(page, `(s => !s || s.classList.contains('out') || getComputedStyle(s).display === 'none')(document.getElementById('splash'))`, 20000), 'a abertura não terminou');
  await page.waitForTimeout(700);
  await page.setViewportSize({ width: 1366, height: 768 });
  if (tema === 'console') assert.ok(await ate(page, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && window.FORK_CONSOLE_SETTINGS)`, 15000), 'o Console não montou'); else await nada(inicio(page, 'recomp-hub'));
  return page;
}
async function fechar(page) {
  assert.deepEqual(page.erros, [], 'erro de código na tela');
  const proc = app.process();
  await Promise.race([app.close().catch(e => console.warn('close:', e.message)), new Promise(r => setTimeout(r, 10000))]);
  if (proc.exitCode === null) proc.kill();
  app = null;
}
const abertos = () => app.evaluate(() => global.__abertos.splice(0));
const TAM = { console: [[1366, 768], [1920, 1080]], padrao: [[1280, 720], [1920, 1080]] };
// foto nas duas telas do modo; sel tem de estar por cima, caber inteiro, sem texto cortado nem letra miúda
async function telas(page, tema, nome, sel) {
  assert.ok(await ate(page, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), p = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!p && (e === p || e.contains(p)); })()`, 12000), nome + ': algo cobre');
  for (const [w, h] of TAM[tema]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
    const ruim = await page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return ['sumiu']; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(), out = [];
      if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) out.push('fora da tela ' + JSON.stringify(b));
      for (const x of [e, ...e.querySelectorAll('*')]) { if (x.children.length || !x.textContent.trim() || !x.getClientRects().length) continue; const s = getComputedStyle(x);
        if (parseFloat(s.fontSize) < 11.5) out.push('letra ' + s.fontSize + ' ' + x.textContent.slice(0, 30)); if (s.overflow === 'hidden' && x.scrollWidth > x.clientWidth + 1) out.push('corta ' + x.textContent.slice(0, 60)); }
      return out; })()`);
    if (PRINTS) await page.screenshot({ path: path.join(PRINTS, `${tema === 'console' ? 'console' : 'desktop'}-${nome}-${w}.png`) });
    assert.deepEqual(ruim, [], `${nome} ${w}x${h}`);
  }
  await page.setViewportSize({ width: 1366, height: 768 }); await page.waitForTimeout(400);
  ok(true, `${nome}: cabe nas duas telas`);
}

const FALTA = { console: '[data-steam-act="conta"]', padrao: '[data-sc-falta]' };
async function bibliotecaSteam(page, tema) {
  await page.evaluate(`FORK_MODAL.closeAll()`);
  if (tema === 'console') { await page.evaluate(`FORK_CONSOLE.openLibraryPlatform('steam')`); return; }
  await nada(nav(page, 'platforms'));
  await ate(page, `(() => { if (document.querySelector('#forkHub [data-rcplat="steam"]')) return true; const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]'); if (b) b.click(); return false; })()`, 8000);
  await nada(clicar(page, '#forkHub [data-rcplat="steam"]'));
}
const LINHA = { console: '.fkcs-row[data-cfg="steam.conta"]', padrao: '.fkds-row:has([data-cfg="steam.conta"])' };
const LIGA = { console: LINHA.console, padrao: '.fkds-switch[data-cfg="steam.conta"]' };
const FOCO = { console: `document.querySelector('.fkcs-row.sel, .fkcs-row.fk-pad-focus, .fkcs-row.fx-focus, .fkcs-row.is-focus')` };
async function ajustes(page, tema) {
  await page.evaluate(`FORK_MODAL.closeAll()`);
  if (tema === 'console') await page.evaluate(`FORK_CONSOLE_SETTINGS.open({ category: 'achievements' })`);
  else { await nada((async () => (await nav(page, 'settings')) && ((await nav(page, 'platforms')) || nav(page, 'settings')))()); await nada(clicar(page, '[data-ds-sec="achievements"]')); }
  assert.ok(await ate(page, `!!document.querySelector('${LINHA[tema]}')`, 8000), 'a linha da conta não apareceu nas Configurações');
  await page.waitForTimeout(700);
}
const linha = (page, tema) => page.evaluate(`(() => { const l = document.querySelector('${LINHA[tema]}'), s = document.querySelector('${LIGA[tema]}'), k = l.querySelector('.fkcs-switch') || s; return { on: s.getAttribute('aria-checked') === 'true', sub: l.querySelector('.fkcs-row-sub, .fkds-row-sub').textContent, cor: getComputedStyle(k).backgroundColor }; })()`);
const PERGUNTA = '#fkConfirm .fkcf';

async function pc(tema, srv) {
  const page = await abrir(tema, 'pc', srv.url);
  // sem chave: a Biblioteca diz o que falta e leva ao lugar de salvar
  await bibliotecaSteam(page, tema);
  ok(await ate(page, `!!document.querySelector('${FALTA[tema]}')`, 10000), 'sem chave, a biblioteca da Steam diz que faltam os não instalados');
  await telas(page, tema, '1-biblioteca-sem-chave', FALTA[tema]);
  if (tema !== 'console') ok(await page.evaluate(`document.querySelector('.fkdl-grid').getBoundingClientRect().top - document.querySelector('[data-sc-falta]').getBoundingClientRect().bottom >= 10`), 'a dica não encosta nas capas');
  if (tema === 'console') { // pelo controle
    assert.ok(await ate(page, `(() => { const f = document.querySelector('.fx-focus'); return !!f; })()`, 3000), 'sem foco na biblioteca');
    await page.keyboard.press('ArrowUp'); await page.waitForTimeout(250);
    for (let i = 0; i < 8 && !(await page.evaluate(`!!document.querySelector('.fx-focus[data-steam-act="conta"]')`)); i++) { await page.keyboard.press(i < 4 ? 'ArrowRight' : 'ArrowLeft'); await page.waitForTimeout(250); }
    ok(await page.evaluate(`!!document.querySelector('.fx-focus[data-steam-act="conta"]')`), 'o controle chega ao botão');
    await page.keyboard.press('Enter');
  } else await nada(clicar(page, '[data-sc-falta] button'));
  ok(await ate(page, `!!document.querySelector('#fkdlApiKey') && !!document.querySelector('[data-dl-conta]')`, 6000), 'o botão abre Downloads, Configurações, com a chave e o interruptor');

  // salvar e responder
  const salvar = async () => { await page.locator('#fkdlSteamId').fill(ID); await page.locator('#fkdlApiKey').fill(CHAVE); await page.locator('[data-dl-save-cfg]').click(); };
  await salvar();
  ok(await ate(page, `!!document.querySelector('${PERGUNTA} [data-cfo="0"].fk-pad-focus')`, 8000), 'salvar a chave abre a pergunta, com o foco na primeira opção');
  await telas(page, tema, '2-pergunta', PERGUNTA);
  await page.keyboard.press('Escape');
  ok(await ate(page, `!document.querySelector('${PERGUNTA}')`, 3000), 'Voltar fecha a pergunta');
  await page.waitForTimeout(600);
  assert.ok(!srv.c.puts.some(p => p.includes('chave')) && !srv.c.chave, 'fechar sem responder mandou a chave');
  ok(await page.evaluate(`!!document.querySelector('[data-dl-conta][aria-checked="false"]')`), 'sem resposta, nada sobe e o interruptor fica desligado');
  await salvar();
  assert.ok(await ate(page, `!!document.querySelector('${PERGUNTA} [data-cfo="0"]')`, 8000), 'a pergunta não voltou');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  ok(await ate(page, `!!document.querySelector('[data-dl-conta][aria-checked="true"]') && document.querySelector('[data-dl-conta]').textContent === 'Ligado'`, 8000), 'Usar em todos liga o interruptor');
  ok(srv.c.chave === CHAVE && srv.c.steamId === ID, 'a conta recebeu a chave e o SteamID');
  await telas(page, tema, '3-downloads-ligado', '.fkdl-cfg-card:has([data-dl-conta])');
  assert.ok(!(await page.evaluate(`document.documentElement.outerHTML.includes('${CHAVE}')`)), 'a chave ficou escrita na tela');

  // Configurações: a mesma linha, desligar pergunta antes e apaga da conta
  await ajustes(page, tema);
  const lig = await linha(page, tema);
  ok(lig.on && /cifrada/.test(lig.sub), 'Configurações, Conquistas mostra a mesma linha ligada');
  await telas(page, tema, '4-ajustes-ligado', LINHA[tema]);
  await page.locator(LIGA[tema]).click();
  assert.ok(await ate(page, `!!document.querySelector('${PERGUNTA} [data-cf="yes"]')`, 5000), 'desligar não perguntou');
  await telas(page, tema, '5-desligar', PERGUNTA);
  await page.keyboard.press('Enter'); // o foco nasce em Cancelar
  await page.waitForTimeout(600);
  ok(srv.c.chave === CHAVE && (await linha(page, tema)).on, 'Cancelar não muda nada');
  await page.locator(LIGA[tema]).click();
  assert.ok(await ate(page, `!!document.querySelector('${PERGUNTA} [data-cf="yes"]')`, 5000), 'desligar não perguntou de novo');
  await page.waitForTimeout(500); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); await page.keyboard.press('Enter');
  ok(await ate(page, `document.querySelector('${LIGA[tema]}').getAttribute('aria-checked') === 'false'`, 6000), 'Desligar, pelo teclado, desliga o interruptor');
  await page.waitForTimeout(500); // a tela se redesenha no fim da ação
  const des = await linha(page, tema);
  ok(!srv.c.chave && des.cor !== lig.cor, 'a chave saiu da conta e a cor do interruptor mudou');
  await page.locator(LIGA[tema]).click();
  ok(await ate(page, `document.querySelector('${LIGA[tema]}').getAttribute('aria-checked') === 'true'`, 6000) && srv.c.chave === CHAVE && !(await page.evaluate(`!!document.querySelector('${PERGUNTA}')`)), 'ligar de novo vai direto');

  // chave recusada: fica só aqui, com aviso
  srv.c.recusar = true;
  await page.locator(LIGA[tema]).click(); await ate(page, `!!document.querySelector('${PERGUNTA} [data-cf="yes"]')`, 5000); await page.waitForTimeout(500);
  await page.locator(`${PERGUNTA} [data-cf="yes"]`).click(); await ate(page, `document.querySelector('${LIGA[tema]}').getAttribute('aria-checked') === 'false'`, 6000);
  await page.waitForTimeout(400); await page.locator(LIGA[tema]).click();
  ok(await ate(page, `/não aceitou a chave/.test(document.querySelector('${LINHA[tema]}').textContent)`, 8000) && !(await linha(page, tema)).on, 'chave recusada: a linha avisa e o interruptor não liga');
  await telas(page, tema, '6-recusada', LINHA[tema]);
  srv.c.recusar = false;

  // Steam ausente
  await page.evaluate(`FORK_MODAL.closeAll()`);
  await bibliotecaSteam(page, tema);
  ok(await ate(page, `!document.querySelector('${FALTA[tema]}')`, 6000), 'com a chave salva, o aviso da biblioteca sai');
  const instalar = `(window.FORK_LOJAS_RULES.installGame ? FORK_STEAM_DOWNLOADS.trigger('install', '99990301') : null)`;
  await abertos();
  await app.evaluate(() => { global.__temSteam = false; });
  await page.evaluate(`void ${instalar}`);
  ok(await ate(page, `/A Steam não está neste PC/.test((document.querySelector('${PERGUNTA}') || {}).innerText || '')`, 5000), 'sem a Steam, Instalar avisa');
  await telas(page, tema, '7-sem-steam', PERGUNTA);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  assert.deepEqual(await abertos(), [], 'Cancelar abriu alguma coisa');
  await page.evaluate(`void ${instalar}`);
  await ate(page, `!!document.querySelector('${PERGUNTA} [data-cf="yes"]')`, 5000); await page.waitForTimeout(500);
  await page.locator(`${PERGUNTA} [data-cf="yes"]`).click(); await page.waitForTimeout(500);
  assert.deepEqual(await abertos(), ['https://store.steampowered.com/about/']);
  ok(true, 'Baixar a Steam abre só a página oficial');
  await app.evaluate(() => { global.__temSteam = true; });
  await fechar(page);
}

async function ally(tema, srv) {
  Object.assign(srv.c, { steamId: ID, chave: CHAVE, chaveEm: new Date().toISOString() });
  const page = await abrir(tema, 'ally', srv.url);
  await bibliotecaSteam(page, tema);
  const falsos = `BS_FORK_BRIDGE.getShelves && document.querySelectorAll('${tema === 'console' ? '.fkl-tile.is-ni' : '#forkHub .rc-card.is-ni'}').length`;
  ok(await ate(page, `${falsos} === 6`, 40000), 'aparelho novo: os 6 não instalados aparecem sozinhos na biblioteca da Steam');
  ok(!(await page.evaluate(`!!document.querySelector('${FALTA[tema]}')`)), 'nenhum aviso de chave faltando');
  if (PRINTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(PRINTS, `${tema === 'console' ? 'console' : 'desktop'}-8-aparelho-novo.png`) }); }
  // Instalar um jogo da própria Biblioteca, com e sem o programa da Steam
  await abertos();
  const instalar = async () => {
    if (tema !== 'console') { await page.locator('#forkHub .rc-card.is-ni').first().hover(); await page.waitForTimeout(400); return nada(clicar(page, '#forkHub .rc-card.is-ni [data-fkdl-play]')); }
    await page.locator('.fkl-tile.is-ni').first().click();
    assert.ok(await ate(page, `FORK_CONSOLE_GAME.isOpen()`, 6000), 'a página do jogo não abriu');
    await page.waitForTimeout(900); await page.keyboard.press('Enter'); // o foco nasce em Instalar
    return null;
  };
  const fecharJogo = async () => { await page.evaluate(`FORK_MODAL.closeAll(); window.FORK_CONSOLE_GAME && FORK_CONSOLE_GAME.isOpen() && FORK_CONSOLE_GAME.close(true)`); await page.waitForTimeout(700); };
  await app.evaluate(() => { global.__temSteam = false; });
  await instalar();
  ok(await ate(page, `/A Steam não está neste PC/.test((document.querySelector('${PERGUNTA}') || {}).innerText || '')`, 5000), 'Instalar na Biblioteca, sem a Steam: avisa');
  await page.waitForTimeout(500); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  assert.deepEqual(await abertos(), [], 'Cancelar abriu alguma coisa');
  await fecharJogo();
  await app.evaluate(() => { global.__temSteam = true; });
  await instalar(); await page.waitForTimeout(1200);
  const pedidos = await abertos();
  ok(pedidos.length === 1 && /^steam:\/\/install\/999903\d\d$/.test(pedidos[0]), 'Instalar na Biblioteca, com a Steam: pede à Steam para baixar o jogo');
  await fecharJogo();
  await ajustes(page, tema);
  const l = await linha(page, tema);
  ok(l.on && /veio da sua conta/.test(l.sub), 'a linha diz que a chave veio da conta');
  await telas(page, tema, '9-veio-da-conta', LINHA[tema]);
  assert.ok(!srv.c.puts.some(p => p.includes('chave')), 'o aparelho novo mandou a chave de volta');
  await page.evaluate(`void FORK_HUB.openTool('steam-conta')`);
  ok(await ate(page, `!!document.querySelector('#fkdlApiKey')`, 6000) && !(await page.evaluate(`!!document.querySelector('${PERGUNTA}')`)), 'quem recebeu não é perguntado');
  await fechar(page);
}

// os outros lugares que salvam a chave: onboarding (a pergunta tem de ficar por cima dele) e Configurações
async function outros(tema, srv) {
  const page = await abrir(tema, 'outros', srv.url);
  await page.evaluate(`(async () => { if (!window.FORK_ONBOARDING) await new Promise((r, x) => { const s = document.createElement('script'); s.src = 'fork/onboarding/onboarding-ui.js'; s.onload = r; s.onerror = x; document.head.appendChild(s); }); await FORK_ONBOARDING.open({ show: true, step: 'accounts', redo: true }); })()`);
  const noOnb = async chave => { await page.locator('#fkoSteamId').fill(ID); await page.locator('#fkoSteamKey').fill(chave); await page.locator('[data-onb="steam-save"]').click(); };
  assert.ok(await ate(page, `!!document.querySelector('#fkoSteamKey')`, 8000), 'o onboarding não abriu nas contas');
  await page.waitForTimeout(600);
  await noOnb(RUIM);
  ok(await ate(page, `/Não conectou/.test(document.querySelector('.fko').innerText)`, 8000) && !(await page.evaluate(`!!document.querySelector('${PERGUNTA}')`)), 'onboarding: chave que a Steam recusa mostra o erro e não pergunta');
  await noOnb(CHAVE);
  assert.ok(await ate(page, `!!document.querySelector('${PERGUNTA}')`, 8000), 'onboarding: a pergunta não abriu');
  await telas(page, tema, '10-onboarding', PERGUNTA); // confere que nada a cobre
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok(await page.evaluate(`!document.querySelector('${PERGUNTA}') && !!document.querySelector('#fkoSteamKey')`) && !srv.c.chave, 'onboarding: Voltar fecha só a pergunta, e nada subiu');
  await page.evaluate(`FORK_ONBOARDING.close()`); await page.waitForTimeout(500);

  // Configurações, com o servidor recusando a primeira chave
  const naConfig = async chave => {
    await ajustes(page, tema);
    if (tema === 'console') { await page.locator('[data-cfg="steam.key"]').click(); await page.waitForTimeout(700); await page.keyboard.type(chave, { delay: 25 }); await page.getByText('Salvar', { exact: true }).last().click(); }
    else { await page.locator('[data-dn-in="steam.key"]').fill(chave); await page.locator('[data-cfg="steam.save"], [data-dn-act="steamSave"]').first().click(); }
  };
  srv.c.recusar = true;
  await naConfig(CHAVE);
  assert.ok(await ate(page, `!!document.querySelector('${PERGUNTA} [data-cfo="0"]')`, 8000), 'Configurações: a pergunta não abriu');
  await page.waitForTimeout(500); await page.keyboard.press('Enter');
  ok(await ate(page, `/não aceitou a chave/.test(document.querySelector('${LINHA[tema]}').textContent)`, 8000), 'Configurações: recusada, a linha avisa');
  srv.c.recusar = false;
  await naConfig(CHAVE2);
  ok(await ate(page, `document.querySelector('${LIGA[tema]}').getAttribute('aria-checked') === 'true'`, 8000) && srv.c.chave === CHAVE2, 'Configurações: a chave certa sobe sem perguntar de novo');
  await bibliotecaSteam(page, tema);
  await page.waitForTimeout(800);
  ok(await page.evaluate(`!document.querySelector('${FALTA[tema]}')`), 'salva em Configurações, a Biblioteca já não diz que falta');
  await fechar(page);
}

let falhou = false;
try {
  for (const tema of TEMAS) {
    console.log(`\n== ${tema}`);
    const srv = await servidor();
    try {
      for (const [nome, fn] of Object.entries({ pc, ally, outros })) if (!SO || SO === nome) { Object.assign(srv.c, { steamId: '', chave: '', chaveEm: '', recusar: false, puts: [] }); await fn(tema, srv); }
    } finally { srv.fechar(); }
  }
  console.log('\nsteam-conta: passou');
} catch (e) {
  falhou = true;
  console.error('\nFALHOU:', e.message, e.stack.split('\n').find(l => /steam-conta\.mjs/.test(l)) || '');
  const p = app && app.windows().find(x => /index\.html/.test(x.url()));
  if (p) console.error('estado:', JSON.stringify(await p.evaluate(`Promise.all([boxshelf.fork.steamContaState(), boxshelf.fork.steamDownloadsState()]).then(([c, s]) => ({ c, cfg: s.config, falhas: [s.lastError, s.ownedError], fora: (s.notInstalled || []).length }))`).catch(x => x.message)));
  if (p && PRINTS) await p.screenshot({ path: path.join(PRINTS, 'falha.png') }).catch(() => {});
} finally {
  if (app) { const proc = app.process(); await Promise.race([app.close().catch(() => {}), new Promise(r => setTimeout(r, 8000))]); if (proc.exitCode === null) proc.kill(); }
  fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(falhou ? 1 : 0);
