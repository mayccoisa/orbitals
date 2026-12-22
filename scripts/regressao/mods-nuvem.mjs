// Mods na nuvem com dois aparelhos simulados, nos dois modos (docs/MODS-NUVEM-PLAN.md, fatias 4 e 5).
// Uso: node scripts/regressao/mods-nuvem.mjs [console|padrao] [--prints [pasta]]
// Servidor: ORBITALS_MODS_SERVIDOR_ARQUIVO=<...>/orbitals-hub/worker/dev/servidor-mods.mjs (a rota real do Worker, balde em memória).
// Sem ele o caso é pulado com aviso. Tudo mora em os.tmpdir(): dados, pasta do jogo, APPDATA e perfil do r2modman são falsos.
// Entre o app e o servidor fica um repasse local que atrasa o download (para ver o progresso e cancelar) e alonga nomes.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { ate, clicar, inicio, platDesk } from './fluxos.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVIDOR = process.env.ORBITALS_MODS_SERVIDOR_ARQUIVO || '';
if (!SERVIDOR || !fs.existsSync(SERVIDOR)) { console.warn('PULADO mods-nuvem: defina ORBITALS_MODS_SERVIDOR_ARQUIVO com o caminho do servidor-mods.mjs do orbitals-hub.'); process.exit(0); }
assert.ok(fs.readFileSync(path.join(REPO, 'main.js'), 'utf8').includes('process.env.ORBITALS_DATA_DIR'), 'sem o hook de dados isolados');

const PASTA = process.argv[process.argv.indexOf('--prints') + 1];
const PRINTS = process.argv.includes('--prints') ? (PASTA && path.isAbsolute(PASTA) ? PASTA : path.join(REPO, 'docs', 'evidencias', 'mods-nuvem')) : '';
if (PRINTS) fs.mkdirSync(PRINTS, { recursive: true });
const TEMAS = ['console', 'padrao'].filter(x => !process.argv.some(a => a === 'console' || a === 'padrao') || process.argv.includes(x));
const TITULO = 'Hollow Knight: Silksong';
const TELAS = [[1280, 720], [1366, 768], [1920, 1080]];
const LONGO = 'Mapa completo com marcadores de bancos, atalhos, missões e colecionáveis de Pharloom';
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-mods-nuvem-'));
const passo = msg => console.log('  ok ', msg);
const ok = (valor, msg) => { assert.ok(valor, msg); passo(msg); };
const nada = async p => { const erro = await p; assert.equal(erro, null, erro || ''); };

function gravar(dir, arquivos) {
  for (const [rel, dado] of Object.entries(arquivos)) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), dado); }
}
function arvore(dir) {
  const out = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) if (e.isFile()) {
    const f = path.join(e.parentPath, e.name);
    out[path.relative(dir, f).replace(/\\/g, '/')] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  }
  return out;
}

// ---------- repasse e servidor ----------
const ctl = { atraso: 0, nomeLongo: false };
async function nuvem() {
  const porta = 20000 + crypto.randomInt(20000);
  const srv = spawn(process.execPath, [SERVIDOR, String(porta)], { stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', d => console.warn('[servidor]', String(d).trim()));
  await new Promise((resolve, reject) => { srv.stdout.once('data', resolve); srv.once('exit', c => reject(new Error('o servidor de mods saiu com ' + c))); });
  const repasse = http.createServer((req, res) => {
    const up = http.request({ host: '127.0.0.1', port: porta, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${porta}` } }, r => {
      const partes = [];
      r.on('data', d => partes.push(d));
      r.on('end', async () => {
        let corpo = Buffer.concat(partes);
        const peca = /\/pecas\//.test(req.url);
        if (ctl.atraso && peca && req.method === 'GET') await new Promise(f => setTimeout(f, ctl.atraso));
        if (ctl.nomeLongo && !peca && req.method === 'GET') corpo = Buffer.from(corpo.toString('utf8').replace(/"aparelhoNome":"[^"]*"/g, '"aparelhoNome":"Computador principal do escritório no andar de cima"'));
        const h = { ...r.headers, 'content-length': req.method === 'HEAD' ? r.headers['content-length'] || 0 : corpo.length };
        delete h['transfer-encoding'];
        res.writeHead(r.statusCode, h);
        res.end(corpo);
      });
    });
    up.on('error', e => { res.writeHead(502); res.end(e.message); });
    req.pipe(up);
  });
  await new Promise(f => repasse.listen(0, '127.0.0.1', f));
  return { url: `http://127.0.0.1:${repasse.address().port}`, fechar: () => { repasse.closeAllConnections(); repasse.close(); srv.kill(); } };
}

// ---------- aparelhos ----------
const yml = list => list.map(([pacote, nome, ativo]) => `- manifestVersion: 1\n  name: ${pacote}\n  displayName: ${nome}\n  versionNumber:\n    major: 1\n    minor: 2\n    patch: 0\n  enabled: ${ativo}\n`).join('');
function aparelho(base, nome, chave, idJogo, tema) {
  const dir = path.join(base, nome);
  const a = { nome, chave, idJogo, tema, dados: path.join(dir, 'dados'), appdata: path.join(dir, 'Roaming'), jogo: path.join(dir, nome === 'PC' ? 'Jogos' : 'SD', 'Silksong') };
  gravar(a.jogo, { 'Hollow Knight Silksong.exe': 'MZ', 'winhttp.dll': `original ${nome}` });
  fs.mkdirSync(a.appdata, { recursive: true });
  const ui = { bootAnim: false, luckyThemeEnabled: false, updateCheck: false, forkTheme: tema, startModeFromDesktop: tema === 'console' ? 'console' : 'desktop', startFullscreen: false, clipHint: true, previewHint: true, deckHint: true, leaveHint: true,
    autoCovers: false, autoManuals: false, language: 'pt', lastSeenVersion: JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).version };
  gravar(a.dados, {
    'config.json': JSON.stringify({ setupDone: true, ui }),
    'local-library.json': JSON.stringify({ pastas: [path.dirname(a.jogo)], tagDriveAsFeature: false, historicoImportacoes: [],
      games: [{ id: idJogo, title: TITULO, exePath: path.join(a.jogo, 'Hollow Knight Silksong.exe'), installDir: a.jogo, monitoredParent: path.dirname(a.jogo), driveTag: '', addedAt: Date.now() }] })
  });
  return a;
}
const perfilR2 = a => path.join(a.appdata, 'r2modmanPlus-local', 'HollowKnightSilksong', 'profiles');
const INI = '[General]\r\nenabled = true\r\ntarget_assembly=BepInEx\\core\\BepInEx.Preloader.dll\r\n';
function semearGerenciador(a) {
  gravar(path.join(perfilR2(a), 'Default'), {
    'mods.yml': yml([['BepInEx-BepInExPack_Silksong', 'BepInExPack', true], ['Autor-Mapa', LONGO, true], ['Autor-Som', 'Trilha nova', true], ['Autor-Cor', 'Cores vivas', false]]),
    'winhttp.dll': 'doorstop', 'doorstop_config.ini': INI, 'BepInEx/core/BepInEx.Preloader.dll': 'pre', 'BepInEx/config/autor.mapa.cfg': 'zoom=1',
    'BepInEx/plugins/Autor-Mapa/Mapa.dll': crypto.randomBytes(900000), 'BepInEx/plugins/Autor-Som/Som.dll': crypto.randomBytes(600000), 'BepInEx/plugins/Autor-Cor/Cor.dll.old': 'cor'
  });
  gravar(path.join(perfilR2(a), 'Sem carregador'), { 'mods.yml': yml([['Autor-Outro', 'Outro', true]]) });
}

let app = null;
// a pergunta ao abrir a página do jogo: some só quando a pessoa responde
const OFERTA = '.fkmc-dialog';
async function agoraNao(page, a, nome) {
  ok(await ate(page, `!!document.querySelector('[data-mc-oferta] ${OFERTA}')`, 12000), `${a.nome}: abrir a página do jogo pergunta se baixa os mods da conta`);
  if (nome) await telas(page, a, OFERTA, nome);
  await page.waitForTimeout(400);
  await nada(clicar(page, '[data-mc-oferta] [data-mcd="depois"]'));
  ok(await ate(page, `!document.querySelector('[data-mc-oferta]')`, 3000), `${a.nome}: Agora não fecha sem baixar nada`);
  await page.waitForTimeout(700); // o roteador ignora o clique que vem colado no fechamento da janela
}

async function abrir(a, hub, oferta) {
  const env = { ...process.env, ORBITALS_DATA_DIR: a.dados, ORBITALS_TEST_HUB: hub, ORBITALS_TEST_HUB_KEY: a.chave, APPDATA: a.appdata };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await _electron.launch({ args: ['.', '--windowed', '--mute-audio'], cwd: REPO, env, timeout: 45000 });
  let page = null;
  for (const fim = Date.now() + 45000; !page && Date.now() < fim;) { page = app.windows().find(w => /index\.html/.test(w.url())) || null; if (!page) await new Promise(f => setTimeout(f, 200)); }
  assert.ok(page, 'a janela não abriu');
  page.erros = [];
  page.on('pageerror', e => page.erros.push(e.message));
  page.on('console', m => { if (/fork:mods-cloud/.test(m.text())) console.warn('  [tela]', m.text()); });
  ok(await ate(page, `!!(window.FORK_HUB && FORK_HUB.getTheme() === '${a.tema}' && window.BS_FORK_BRIDGE && (BS_FORK_BRIDGE.getShelves() || []).some(s => (s.games || []).some(g => g.id === '${a.idJogo}')))`, 45000), `${a.nome}: o app abriu com o jogo na biblioteca`);
  await page.setViewportSize({ width: 1366, height: 768 });
  if (a.tema === 'console') {
    assert.ok(await ate(page, `FORK_CONSOLE.isMounted() && !!document.querySelector('.fx-focus')`, 20000), 'o Console não montou');
    await page.waitForTimeout(1500);
    await page.evaluate(`FORK_CONSOLE.goSection('library')`);
    await page.locator('button, [role=tab]', { hasText: /^Plataformas/ }).filter({ visible: true }).first().click({ timeout: 8000 });
    await page.locator('[data-plat="local"]').first().click({ timeout: 8000 });
    await page.locator('.fkl-tile', { hasText: 'Silksong' }).first().click({ timeout: 8000 });
  } else {
    await nada(inicio(page, 'recomp-hub'));
    await nada(platDesk(page, 'local'));
    await nada(clicar(page, `#forkHub .rc-card[data-gid="${a.idJogo}"]`));
  }
  if (oferta) { await oferta(page); if (oferta.aceita) return page; }
  else {
    await page.waitForTimeout(2500);
    ok(await page.evaluate(`!document.querySelector('[data-mc-oferta]')`), `${a.nome}: sem novidade de outro aparelho, não pergunta`);
  }
  await abaMods(page, a);
  return page;
}
async function abaMods(page, a) {
  await nada(clicar(page, a.tema === 'console' ? '.fkg [data-gcard="mods"]' : '[data-dtab="mods"]'));
  assert.ok(await ate(page, `!!document.querySelector('[data-mc-slot]')`, 8000), 'a área Na nuvem não apareceu');
}
async function fechar(page) {
  assert.deepEqual(page.erros, [], 'erro de código na tela');
  const proc = app.process();
  await Promise.race([app.close().catch(e => console.warn('close:', e.message)), new Promise(f => setTimeout(f, 10000))]);
  if (proc.exitCode === null) proc.kill();
  app = null;
}

const estado = (page, nome, ms = 15000) => ate(page, `document.querySelector('[data-mc-slot]')?.dataset.estado === '${nome}'`, ms);
const dito = page => page.evaluate(`document.querySelector('[data-mc-slot]')?.innerText || ''`);
const aviso = (page, re, ms = 20000) => ate(page, `${re}.test(document.querySelector('.fkmc-aviso')?.innerText || '')`, ms);
async function exigir(page, cond, msg) { if (!(await cond)) assert.fail(`${msg}. Na tela: ${JSON.stringify(await dito(page))}`); passo(msg); }
const mc = (page, act) => clicar(page, `[data-mc="${act}"]`);
const alternar = (page, nome) => page.locator('li', { hasText: nome }).locator('[data-md="toggle"]').click();

async function print(page, a, nome) {
  if (!PRINTS) return;
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(PRINTS, `${a.tema === 'console' ? 'console' : 'desktop'}-${nome}.png`) });
}
// nada cortado nem para fora da área ou da janela
async function cabe(page, sel, nome) {
  const ruim = await page.evaluate(`(() => { const box = document.querySelector('${sel}'), b = box.getBoundingClientRect(), out = [];
    if (parseFloat(getComputedStyle(box).paddingLeft) < 8) out.push('sem respiro');
    if (b.left < -1 || b.right > innerWidth + 1 || box.scrollWidth > box.clientWidth + 1) out.push('area ' + Math.round(b.left) + '..' + Math.round(b.right));
    for (const e of box.querySelectorAll('button, b, span, small, p, h2')) { const r = e.getBoundingClientRect(); if (!r.width) continue;
      if (parseFloat(getComputedStyle(e).fontSize) < 11) out.push('letra ' + e.textContent.slice(0, 20));
      if (e.tagName === 'BUTTON' && r.height < 30) out.push('alvo ' + e.textContent.slice(0, 20));
      if (r.left < b.left - 1 || r.right > b.right + 1 || (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1)) out.push(e.textContent.slice(0, 30)); }
    return out; })()`);
  assert.deepEqual(ruim, [], `${nome}: transbordou`);
}
async function telas(page, a, sel, nome) {
  for (const [w, h] of TELAS) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(350);
    await cabe(page, sel, `${nome} ${w}x${h}`);
    await print(page, a, `${nome}-${w}`);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  passo(`${nome}: cabe em 1280, 1366 e 1920`);
}

async function rodar(tema) {
  console.log(`\n[${tema}]`);
  const base = path.join(raiz, tema);
  const hub = await nuvem();
  Object.assign(ctl, { atraso: 0, nomeLongo: false });
  const pc = aparelho(base, 'PC', 'pnh_teste_local_pc_0000000000000000', 'local-0e2e0000a001', tema);
  const ally = aparelho(base, 'ROG Ally', 'pnh_teste_local_ally_00000000000000', 'local-0e2e0000b002', tema);
  semearGerenciador(pc);
  const origem = arvore(pc.appdata);
  try {
    // 1. PC: importa do r2modman e envia
    let page = await abrir(pc, hub.url);
    await exigir(page, estado(page, 'vazio'), 'PC: nada na nuvem e nada aqui');
    await nada(clicar(page, '[data-md="import"]'));
    ok(await ate(page, `document.querySelectorAll('.fkmc-dialog .fkmc-perfil').length === 2`, 8000), 'importar: os dois perfis aparecem');
    ok(await page.evaluate(`/BepInEx/.test(document.querySelector('.fkmc-perfil.is-off').innerText)`), 'importar: o perfil que não serve mostra o motivo');
    await telas(page, pc, '.fkmc-dialog', 'importar');
    await nada(clicar(page, '.fkmc-dialog [data-mcd="ok"]'));
    await exigir(page, aviso(page, /mods? importados?/), 'importar: avisa o que entrou');
    await exigir(page, estado(page, 'so-aqui'), 'PC: oferece enviar');
    for (const rel of Object.keys(origem)) assert.equal(arvore(pc.appdata)[rel], origem[rel], `o gerenciador mudou: ${rel}`);
    passo('a pasta do gerenciador ficou igual, byte a byte');
    await print(page, pc, 'so-aqui');
    await nada(mc(page, 'enviar'));
    await exigir(page, estado(page, 'igual'), 'PC: depois do envio, igual à nuvem');
    if (tema === 'console') ok(await page.evaluate(`!!document.querySelector('.fx-focus[data-md]')`), 'Console: terminado o envio, o foco vai para a lista, não para Tirar da nuvem');
    await print(page, pc, 'igual');
    await fechar(page);
    const noPc = arvore(pc.jogo);

    // 2. Ally: outro id e outra pasta; cancela uma vez, sai da aba no meio e depois baixa
    const antes = arvore(ally.jogo);
    ctl.nomeLongo = true;
    page = await abrir(ally, hub.url, p => agoraNao(p, ally, 'oferta'));
    assert.deepEqual(arvore(ally.jogo), antes);
    await exigir(page, estado(page, 'so-nuvem'), 'Ally: a nuvem tem mods que não estão aqui');
    ok(await page.evaluate(`[...document.querySelectorAll('.fkmc-vazio')].every(e => !e.getClientRects().length)`), 'Ally: a lista vazia não compete com a ação');
    await telas(page, ally, '[data-mc-slot]', 'so-nuvem');
    ctl.atraso = 1200;
    if (tema === 'console') {
      ok(await page.evaluate(`!!document.querySelector('[data-mc="baixar"].fx-focus')`), 'Console: a aba abre com o foco em Baixar e ativar');
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
      ok(await page.evaluate(`!!document.querySelector('[data-mc="baixar"].fx-focus')`), 'Console: o direcional chega em Baixar e ativar');
      await page.keyboard.press('Enter');
    } else await nada(mc(page, 'baixar'));
    await exigir(page, ate(page, `/^\\d+%/.test(document.querySelector('[data-mc-num]')?.textContent || '') && parseInt(document.querySelector('[data-mc-num]').textContent, 10) > 0`, 15000), 'progresso: fase e porcentagem');
    if (tema === 'console') ok(await page.evaluate(`document.querySelector('.fx-focus')?.dataset.mc === 'cancelar'`), 'Console: o foco fica em Cancelar');
    ok(await page.evaluate(`[...document.querySelectorAll('[data-md]')].every(b => b.disabled)`), 'os botões que conflitam ficam desligados');
    await print(page, ally, 'progresso');
    if (tema === 'console') { await page.keyboard.press('Escape'); await ate(page, `document.querySelector('.fkg')?.dataset.view === 'stage'`, 3000); } else await nada(clicar(page, '[data-dtab="overview"]'));
    await abaMods(page, ally);
    await exigir(page, ate(page, `!!document.querySelector('[data-mc="cancelar"]')`, 1500), 'sair e voltar retoma o progresso');
    await nada(mc(page, 'cancelar'));
    await exigir(page, aviso(page, /Cancelado/), 'cancelar: avisa que nada mudou');
    assert.deepEqual(arvore(ally.jogo), antes);
    passo('cancelar: a pasta do jogo ficou igual');
    ctl.atraso = 0;
    await exigir(page, estado(page, 'so-nuvem'), 'depois de cancelar, a ação volta');
    await nada(mc(page, 'baixar'));
    await exigir(page, aviso(page, /mods baixados/), 'baixar: avisa quantos');
    await exigir(page, estado(page, 'igual'), 'Ally: igual à nuvem');
    const noAlly = arvore(ally.jogo);
    assert.deepEqual(noAlly, noPc);
    ok(noAlly['BepInEx/plugins/Autor-Mapa/Mapa.dll'] && !noAlly['BepInEx/plugins/Autor-Cor/Cor.dll'], 'os arquivos do jogo são os do PC, byte a byte, e o mod desligado ficou desligado');
    await telas(page, ally, '[data-mc-slot]', 'baixado');

    // 3. Ally muda e envia: o PC passa a estar atrasado
    await alternar(page, 'Trilha nova');
    await exigir(page, estado(page, 'diferente'), 'Ally: mudou aqui, diferente da nuvem');
    ok(!/baixados/.test(await dito(page)), 'o aviso da operação anterior sai quando a lista muda');
    if (tema === 'console') ok(await page.evaluate(`/^md-tog-/.test(document.querySelector('.fx-focus')?.dataset.fxId || '')`), 'Console: a resposta da nuvem não tira o foco da lista');
    await telas(page, ally, '[data-mc-slot]', 'diferente');
    await nada(mc(page, 'enviar'));
    await exigir(page, estado(page, 'igual'), 'Ally: enviou a mudança');
    // desliga tudo: o original volta
    for (let i = 0; i < 8; i++) {
      const b = page.locator('li:has(.fkmd-row-acts), li.fkd-row').locator('[data-md="toggle"]', { hasText: /^(Desativar|Desligar)$/ }).first();
      if (!(await b.count())) break;
      const n = await page.locator('[data-md="toggle"]', { hasText: /^(Ativar|Ligar)$/ }).count();
      await b.click();
      await ate(page, `[...document.querySelectorAll('[data-md="toggle"]')].filter(x => /^(Ativar|Ligar)$/.test(x.textContent.trim())).length > ${n}`, 8000);
    }
    assert.deepEqual(arvore(ally.jogo), antes);
    ok(fs.readFileSync(path.join(ally.jogo, 'winhttp.dll'), 'utf8') === 'original ROG Ally', 'desativar devolve o arquivo original do jogo');
    await fechar(page);

    // 4. PC: conflito, primeiro cancela e depois substitui
    page = await abrir(pc, hub.url, p => agoraNao(p, pc, 'oferta-mudou'));
    await exigir(page, estado(page, 'diferente'), 'PC: a nuvem mudou em outro aparelho');
    await nada(mc(page, 'enviar'));
    ok(await ate(page, `/enviou mods deste jogo/.test(document.querySelector('.fkmc-dialog')?.innerText || '')`, 10000), 'conflito: a janela diz quem enviou e quando');
    ok(await ate(page, `document.querySelector('.fkmc-dialog .fk-pad-focus')?.dataset.mcd === 'nao'`, 2000), 'conflito: o foco começa em Cancelar');
    ok(await page.evaluate(() => { const [r, g, b] = getComputedStyle(document.querySelector('.fkmc-dialog [data-mcd="sim"]')).color.match(/\d+/g).map(Number); return r > g + 60 && r > b + 60; }), 'conflito: Substituir na nuvem sai em vermelho nos dois modos');
    await telas(page, pc, '.fkmc-dialog', 'conflito');
    await page.keyboard.press('Enter');
    await exigir(page, aviso(page, /A nuvem não mudou/), 'conflito: cancelar mantém a nuvem');
    await exigir(page, estado(page, 'diferente'), 'conflito cancelado continua diferente');
    await page.waitForTimeout(500);
    await nada(mc(page, 'enviar'));
    await ate(page, `!!document.querySelector('.fkmc-dialog [data-mcd="sim"]')`, 10000);
    await page.waitForTimeout(300);
    await nada(clicar(page, '.fkmc-dialog [data-mcd="sim"]'));
    await exigir(page, estado(page, 'igual'), 'conflito: substituir troca a nuvem');

    // 5. terceiro aparelho aceita direto na pergunta: vai para a aba Mods e termina com os mesmos arquivos
    await fechar(page);
    ctl.nomeLongo = false;
    const note = aparelho(base, 'Ally novo', 'pnh_teste_local_ally_00000000000000', 'local-0e2e0000c003', tema);
    const aceitar = async p => {
      ok(await ate(p, `document.querySelector('[data-mc-oferta] .fk-pad-focus')?.dataset.mcd === 'baixar'`, 12000), 'pergunta: o foco começa em Baixar e ativar');
      await p.waitForTimeout(900); // nos primeiros 0,7 s a janela ignora o aceite, para um A que era de Jogar não baixar nada
      if (tema === 'console') await p.keyboard.press('Enter'); else await nada(clicar(p, '[data-mc-oferta] [data-mcd="baixar"]'));
    };
    aceitar.aceita = true;
    page = await abrir(note, hub.url, aceitar);
    ok(await ate(page, `!!document.querySelector('[data-mc-slot]')`, 5000), 'aceitar abre a aba Mods com o andamento');
    await exigir(page, estado(page, 'igual', 30000), 'Ally novo: igual à nuvem');
    assert.deepEqual(arvore(note.jogo), noPc);
    passo('Ally novo: os arquivos do jogo são os do PC, byte a byte');
    await fechar(page);
    page = await abrir(pc, hub.url);
    await exigir(page, estado(page, 'igual'), 'PC: continua igual à nuvem');

    // remover um mod: ícone, janela que explica, Cancelar não mexe em nada; Ativo em verde
    ok(await page.evaluate(() => { const b = document.querySelector('[data-md="remove"]'); return !!b.querySelector('.fk-ico-trash') && !b.textContent.trim() && !!b.getAttribute('aria-label'); }), 'remover: é um ícone com nome para leitor de tela');
    ok(await page.evaluate(() => { const [r, g, b] = getComputedStyle(document.querySelector('.fkd-tag.ok, .fkmd-badge.is-on')).color.match(/\d+/g).map(Number); return g > r + 40 && g > b + 40; }), 'Ativo aparece em verde');
    await page.evaluate(() => document.querySelector('[data-md="remove"]').scrollIntoView({ block: 'center' }));
    await print(page, pc, 'lista-mods');
    await page.locator('[data-md="remove"]').first().click();
    await exigir(page, ate(page, `/arquivos originais voltam/.test(document.querySelector('#fkConfirm')?.innerText || '')`, 2000), 'remover: a janela avisa o que acontece');
    await telas(page, pc, '.fkcf', 'remover-mod');
    const linhas = await page.locator('[data-md="remove"]').count();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    ok(await page.evaluate(`!document.querySelector('#fkConfirm') && document.querySelectorAll('[data-md="remove"]').length === ${linhas}`), 'remover: cancelar mantém o mod');

    // 6. tirar da nuvem pede confirmação e não mexe nos mods daqui
    await page.waitForTimeout(500);
    await nada(mc(page, 'tirar'));
    await exigir(page, ate(page, `!!document.querySelector('#fkConfirm [data-cf="yes"]')`, 2000), 'tirar: pede confirmação');
    await print(page, pc, 'tirar');
    await page.locator('#fkConfirm [data-cf="yes"]').click();
    await exigir(page, estado(page, 'so-aqui'), 'tirar: saiu da nuvem e continua aqui');
    assert.deepEqual(arvore(pc.jogo), noPc);
    await fechar(page);
  } catch (e) {
    const page = app && app.windows().find(w => /index\.html/.test(w.url()));
    if (page) { const f = path.join(os.tmpdir(), `mods-nuvem-falha-${tema}.png`); await page.screenshot({ path: f }).catch(() => {}); console.error('print da falha:', f); }
    throw e;
  } finally {
    if (app) { const p = app.process(); await Promise.race([app.close().catch(() => {}), new Promise(f => setTimeout(f, 8000))]); if (p.exitCode === null) p.kill(); app = null; }
    hub.fechar();
  }
}

let falhas = 0;
for (const tema of TEMAS) {
  try { await rodar(tema); console.log(`PASSOU ${tema}`); }
  catch (e) { falhas += 1; console.error(`FALHOU ${tema}: ${e.message}`); }
}
fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(falhas ? 1 : 0);
