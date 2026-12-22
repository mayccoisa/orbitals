// Troféus, detalhe da conquista e tela Nuvem, nos dois modos (docs/CONQUISTAS-NUVEM-PLAN.md).
// Uso: node scripts/regressao/conquistas-nuvem.mjs [console|padrao] [--parte conquistas|saves|nuvem] [--prints pasta] [--dados achievements.json]
// Tudo mora em os.tmpdir() e o servidor é de mentira, dentro deste processo. --dados troca as conquistas inventadas por um arquivo.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { ate, clicar, inicio, nav, platDesk } from './fluxos.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
assert.ok(fs.readFileSync(path.join(REPO, 'main.js'), 'utf8').includes('process.env.ORBITALS_DATA_DIR'), 'sem o hook de dados isolados');
const arg = nome => { const i = process.argv.indexOf(nome); return i > 0 ? path.resolve(process.argv[i + 1]) : ''; };
const PRINTS = arg('--prints');
const DADOS = arg('--dados');
if (PRINTS) fs.mkdirSync(PRINTS, { recursive: true });
const TEMAS = ['console', 'padrao'].filter(x => !process.argv.some(a => a === 'console' || a === 'padrao') || process.argv.includes(x));
const parte = process.argv.includes('--parte') ? process.argv[process.argv.indexOf('--parte') + 1] : '';
const faz = p => !parte || parte === p;
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-conquistas-nuvem-'));
const ok = (v, msg) => { assert.ok(v, msg); console.log('  ok ', msg); };
const nada = async p => { const e = await p; assert.equal(e, null, e || ''); };
const DIA = 86400000;
const TITULO = 'Ateliê de Teste'; // nome que não existe: com um jogo real, o Cofre acharia o save de verdade deste PC

// ---------- dados ----------
const ICONE = 'https://shared.fastly.steamstatic.com/community_assets/images/apps/4019220/04004f7daff640294637cac81da5403224b0d6a9.jpg';
function conquistas() {
  if (DADOS) return fs.readFileSync(DADOS, 'utf8');
  const jogo = (provider, id, title, n, ganhas, raro) => ({ key: `${provider}:${id}`, provider, providerGameId: id, title, libraryId: title === TITULO ? 'local-0e2e0000c001' : null, total: n, updatedAt: Date.now(),
    achievements: Array.from({ length: n }, (_, i) => ({ id: `A${i}`, name: i ? `Conquista ${i} de ${title}` : 'Fazendeira Raiz', description: 'Complete todos os vestidos para a feira.', unlocked: i < ganhas, unlockedAt: i < ganhas ? Date.now() - i * DIA : null, rarity: raro(i), points: null, progress: null, target: null, icon: id === '4019220' ? ICONE : '', category: '', categoryType: '', provider })) });
  return JSON.stringify({ games: [jogo('Steam', '4019220', TITULO, 50, 6, i => 38.8 - i * 5), jogo('Steam', '50', 'Celeste', 8, 8, () => 5), jogo('Local', '50', 'Celeste', 8, 3, () => 5), jogo('RPCS3', 'BLES1', 'Demon Souls', 12, 4, () => 60)] });
}
const iso = d => new Date(Date.now() - d * DIA).toISOString();
const respostas = { cofre: 200 };
const MODS = { jogos: [['dressmaker', TITULO, 2, 310e6, 1, 'PC da sala'], ['silksong', 'Hollow Knight: Silksong', 6, 890e6, 3, 'ROG Ally']].map(([jogo, titulo, mods, bytes, d, aparelhoNome]) => ({ jogo, titulo, revisao: 'r', mods, bytes, enviadoEm: iso(d), aparelhoId: 'x', aparelhoNome })), usados: 1200e6, limiteTotal: 8 * 2 ** 30, limiteJogo: 2 * 2 ** 30 };
const COFRE = { truncado: false, itens: [
  { pasta: TITULO, aparelhoId: 'pc', aparelhoNome: 'PC da sala', esteAparelho: true, arquivos: 12, bytes: 4.2e6, atualizadoEm: iso(1) },
  { pasta: TITULO, aparelhoId: 'ally', aparelhoNome: 'ROG Ally', esteAparelho: false, arquivos: 11, bytes: 4.1e6, atualizadoEm: iso(4) },
  { pasta: '_MemoryCard', aparelhoId: 'pc', aparelhoNome: 'PC da sala', esteAparelho: true, arquivos: 144, bytes: 61e6, atualizadoEm: iso(2) },
  ...Array.from({ length: 60 }, (_, i) => ({ pasta: i ? `Jogo guardado número ${i}` : 'Lost Records_ Bloom & Rage, edição com um nome comprido que não cabe inteiro na linha da tela pequena', aparelhoId: i % 2 ? 'pc' : 'ally', aparelhoNome: i % 2 ? 'PC da sala' : 'ROG Ally', esteAparelho: !!(i % 2), arquivos: i + 1, bytes: (i + 1) * 3e5, atualizadoEm: iso(5 + i) }))] };

async function nuvem() {
  const srv = http.createServer((req, res) => {
    req.resume();
    const rota = req.url.split('?')[0];
    const [status, dado] = req.headers['x-device-key'] !== 'pnh_teste_local_pc_0000000000000000' ? [401, { erro: 'chave' }]
      : rota === '/api/device/mods' && req.method === 'GET' ? [200, MODS]
        : rota === '/api/device/cofre' && req.method === 'GET' ? [respostas.cofre, respostas.cofre === 200 ? COFRE : { erro: 'rota desconhecida' }]
          : /\/(push|pull)$/.test(rota) ? [200, { ok: true, jogos: 0, sessoes: [], aparelhos: [], cursor: '', temMais: false }] : [404, { erro: 'rota desconhecida' }];
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(dado));
  });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  return { url: `http://127.0.0.1:${srv.address().port}`, fechar: () => { srv.closeAllConnections(); srv.close(); } };
}

// ---------- app ----------
let app = null;
async function abrir(tema, hub) {
  const dir = path.join(raiz, tema);
  const jogo = path.join(dir, 'Jogos', TITULO);
  const caps = path.join(dir, 'dados', 'semente-capturas', TITULO);
  fs.mkdirSync(path.join(dir, 'save'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'save', 'slot1.sav'), 'x'.repeat(5000));
  for (const d of [jogo, caps, path.join(dir, 'dados'), path.join(dir, 'Roaming')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(jogo, 'Dressmaker.exe'), 'MZ');
  const png = fs.readFileSync(path.join(REPO, 'renderer', 'fork', 'logos', 'steam.png'));
  fs.writeFileSync(path.join(caps, 'Fazendeira Raiz.png'), png);
  const w = (n, d) => fs.writeFileSync(path.join(dir, 'dados', n), typeof d === 'string' ? d : JSON.stringify(d));
  w('config.json', { setupDone: true, ui: { bootAnim: false, luckyThemeEnabled: false, updateCheck: false, forkTheme: tema, startModeFromDesktop: tema === 'console' ? 'console' : 'desktop', startFullscreen: false, clipHint: true, previewHint: true, deckHint: true, leaveHint: true, autoCovers: false, autoManuals: false, language: 'pt', lastSeenVersion: JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).version } });
  w('local-library.json', { pastas: [path.dirname(jogo)], tagDriveAsFeature: false, historicoImportacoes: [], games: [{ id: 'local-0e2e0000c001', title: TITULO, exePath: path.join(jogo, 'Dressmaker.exe'), installDir: jogo, monitoredParent: path.dirname(jogo), driveTag: '', addedAt: Date.now() }] });
  w('achievements.json', conquistas());
  w('save-vault.json', { version: 1, entries: { 'local-0e2e0000c001': { id: 'local-0e2e0000c001', systemId: 'local', title: TITULO, savePath: path.join(dir, 'save'), autoBackup: false, slug: 'atelie-de-teste' } } });
  w('achievements-auto-sync.json', { v: 99, version: 99, at: Date.now(), done: true }); // a biblioteca real da Steam deste PC fica fora do teste
  w('captures-config.json', { sourceFolders: [], destinationFolder: path.dirname(caps), organizeOnStartup: false, organizeAfterGame: false, autoCaptureEnabled: false });
  w('hub-save-mirror.json', { 'Celeste/0.celeste': '1500:1766000000' });
  const env = { ...process.env, ORBITALS_DATA_DIR: path.join(dir, 'dados'), ORBITALS_TEST_HUB: hub, ORBITALS_TEST_HUB_KEY: 'pnh_teste_local_pc_0000000000000000', APPDATA: path.join(dir, 'Roaming') };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await _electron.launch({ args: ['.', '--windowed', '--mute-audio'], cwd: REPO, env, timeout: 45000 });
  let page = null;
  for (const fim = Date.now() + 45000; !page && Date.now() < fim;) { page = app.windows().find(x => /index\.html/.test(x.url())) || null; if (!page) await new Promise(f => setTimeout(f, 200)); }
  assert.ok(page, 'a janela não abriu');
  page.erros = [];
  page.on('pageerror', e => page.erros.push(e.message));
  page.on('console', m => { if (/fork:(cloud-storage|ach-detail|console-ach)/.test(m.text())) console.warn('  [tela]', m.text()); });
  ok(await ate(page, `!!(window.FORK_HUB && FORK_HUB.getTheme() === '${tema}' && window.BS_FORK_BRIDGE && (BS_FORK_BRIDGE.getShelves() || []).some(s => (s.games || []).some(g => g.id === 'local-0e2e0000c001')))`, 45000), 'o app abriu com o jogo na biblioteca');
  await page.setViewportSize({ width: 1366, height: 768 });
  return page;
}
async function fechar(page) {
  assert.deepEqual(page.erros, [], 'erro de código na tela');
  const proc = app.process();
  await Promise.race([app.close().catch(e => console.warn('close:', e.message)), new Promise(f => setTimeout(f, 10000))]);
  if (proc.exitCode === null) proc.kill();
  app = null;
}
// nada para fora da caixa, cortado sem reticências ou com letra miúda
async function telas(page, tema, sel, nome) {
  for (const [w, h] of tema === 'console' ? [[1366, 768], [1920, 1080]] : [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(450);
    if (PRINTS) await page.screenshot({ path: path.join(PRINTS, `${tema === 'console' ? 'console' : 'desktop'}-${nome}-${w}.png`) });
    assert.ok(await ate(page, `!!document.querySelector('${sel}')`, 5000), `${nome}: sumiu da tela`);
    const ruim = await page.evaluate(`(() => { const box = document.querySelector('${sel}'), b = box.getBoundingClientRect(), out = [];
      if (b.left < -1 || b.right > innerWidth + 1 || box.scrollWidth > box.clientWidth + 1) out.push('area');
      for (const e of box.querySelectorAll('button, strong, small, b, h1, h2, p, span')) { const r = e.getBoundingClientRect(); if (!r.width || e.closest('.fknv-search')) continue;
        if (e.textContent.trim() && !e.children.length && parseFloat(getComputedStyle(e).fontSize) < 11.5) out.push('letra ' + getComputedStyle(e).fontSize + ' ' + e.textContent.slice(0, 20));
        if (r.left < b.left - 1 || r.right > b.right + 1) out.push('fora ' + e.textContent.slice(0, 30)); }
      for (const e of box.querySelectorAll('.fkt-copy > *')) if (e.scrollWidth > e.clientWidth + 1) out.push('corta ' + e.textContent);
      return out; })()`);
    assert.deepEqual(ruim, [], `${nome} ${w}x${h}`);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(300);
  ok(true, `${nome}: cabe nas duas telas`);
}
const perfil = async (page, aba) => { await page.evaluate(`FORK_CONSOLE.openProfile('${aba}')`); await page.waitForTimeout(500); };

async function detalhe(page, tema, abrirLinha) {
  await abrirLinha();
  ok(await ate(page, `!!document.querySelector('#fkAchDetail .fkad h2')`, 4000), 'clicar na conquista abre o detalhe');
  ok(await page.evaluate(`getComputedStyle(document.querySelector('.fkad')).display !== 'none' && document.querySelector('.fkad-copy h2').textContent.length > 2`), 'o detalhe mostra o nome');
  ok(await ate(page, `(i => i && i.complete && i.naturalWidth > 10)(document.querySelector('.fkad-ico img'))`, 8000), 'o detalhe mostra o ícone da conquista');
  if (!DADOS) ok(await ate(page, `!document.querySelector('[data-ad-shot]').hidden && document.querySelector('[data-ad-shot] img').naturalWidth > 0`, 8000), 'a captura do momento aparece');
  await telas(page, tema, '.fkad', 'detalhe');
  const nome = await page.evaluate(`document.querySelector('.fkad-copy h2').textContent`);
  await page.keyboard.press(tema === 'console' ? 'PageDown' : 'Tab');
  if (tema === 'padrao') await nada(clicar(page, '[data-ad="next"]'));
  ok(await ate(page, `document.querySelector('.fkad-copy h2').textContent !== ${JSON.stringify(nome)}`, 2000), 'dá para passar para a próxima');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  ok(await ate(page, `!document.querySelector('#fkAchDetail')`, 2000), 'Voltar fecha só o detalhe');
}

// excluir e restaurar save: ícone, janela que explica, e só o sim apaga
async function saves(page, tema) {
  const con = tema === 'console';
  const janela = `!!document.querySelector('#fkConfirm .fkcf-yes')`;
  if (con) await perfil(page, 'saves'); else { await nada(clicar(page, '[data-dtab="overview"]')); await nada(clicar(page, '[data-dtab="saves"]')); }
  if (con) await page.evaluate(`(b => b && b.click())([...document.querySelectorAll('.fkmc-block, [data-mc-card], [data-card-id]')].find(b => /${TITULO}/.test(b.innerText + (b.getAttribute('aria-label') || ''))))`);
  const DEL = con ? '[data-det-del]' : '[data-sv="delete"]';
  ok(await ate(page, `!!document.querySelector('${DEL} .fk-ico-trash') && !document.querySelector('${DEL}').textContent.trim() && !!document.querySelector('${DEL}').getAttribute('aria-label')`, 12000), 'saves: o excluir é um ícone com nome para leitor de tela');
  if (PRINTS) await page.screenshot({ path: path.join(PRINTS, `${con ? 'console' : 'desktop'}-saves-1366.png`) });
  await nada(clicar(page, DEL));
  ok(await ate(page, janela + ` && /30 dias/.test(document.querySelector('.fkcf').innerText)`, 3000), 'saves: a janela avisa o que acontece com a cópia');
  ok(await page.evaluate(`document.querySelector('#fkConfirm .fk-pad-focus').dataset.cf === 'no'`), 'saves: o foco começa em Cancelar');
  await telas(page, tema, '.fkcf', 'saves-excluir');
  await page.keyboard.press('Escape');
  ok(await ate(page, `!document.querySelector('#fkConfirm') && !!document.querySelector('${DEL}')`, 2000), 'saves: Voltar fecha só a janela e nada é apagado');
  await page.waitForTimeout(400);
  await nada(clicar(page, DEL));
  await ate(page, janela, 2000);
  await page.waitForTimeout(300);
  await nada(clicar(page, '#fkConfirm .fkcf-yes'));
  ok(await ate(page, `!document.querySelector('${DEL}')`, 8000), 'saves: o sim manda a cópia para a Lixeira');
  if (con) { for (let i = 0; i < 6 && await page.locator('.fkg').filter({ visible: true }).count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); } await abrirJogoConsole(page); await ate(page, `(c => c && !c.closest('[hidden]'))(document.querySelector('.fkg [data-gcard="achievements"]'))`, 15000); }
}

async function telaNuvem(page, tema) {
  ok(await ate(page, `document.querySelectorAll('.fknv-row').length === 40`, 8000), 'Nuvem: saves de todos os aparelhos, 40 por vez');
  ok(await page.evaluate(`document.querySelectorAll('.fknv-row')[0].querySelectorAll('.fknv-dev').length === 2 && /este aparelho/.test(document.querySelectorAll('.fknv-row')[0].innerText)`), 'Nuvem: o mesmo jogo em dois aparelhos é uma linha só');
  await telas(page, tema, '.fknv', 'nuvem-saves');
  if (tema === 'console') {
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
    for (let i = 0; i < 4 && !(await page.evaluate(`!!document.querySelector('.fknv-row.fx-focus')`)); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); }
    ok(await page.evaluate(`!!document.querySelector('.fknv-row.fx-focus')`), 'Console: o direcional chega na lista');
  }
  await nada(clicar(page, '[data-cst-more]'));
  ok(await ate(page, `document.querySelectorAll('.fknv-row').length > 60`, 2000), 'Nuvem: Mostrar mais traz o resto');
  await page.locator('[data-cst-search]').fill('ally');
  ok(await ate(page, `(r => r.length > 5 && r.length < 40 && [...r].every(x => /Ally/.test(x.innerText)))(document.querySelectorAll('.fknv-row'))`, 2000), 'Nuvem: a busca acha pelo aparelho');
  await page.locator('[data-cst-search]').fill('');
  await page.waitForTimeout(300);
  await nada(clicar(page, '[data-cst-view="mods"]'));
  ok(await ate(page, `document.querySelectorAll('.fknv-row').length === 2 && document.querySelector('.fknv-bar > span').getBoundingClientRect().width > 10`, 2000), 'Nuvem: os mods e o espaço usado');
  await telas(page, tema, '.fknv', 'nuvem-mods');
  respostas.cofre = 404;
  await nada(clicar(page, '[data-cst-refresh]'));
  await page.waitForTimeout(600);
  await nada(clicar(page, '[data-cst-view="saves"]'));
  ok(await ate(page, `/enviados por este aparelho/.test(document.querySelector('.fknv-note')?.innerText || '') && /Celeste/.test(document.querySelector('.fknv-list').innerText)`, 3000), 'Nuvem: servidor antigo mostra só este aparelho e avisa');
  respostas.cofre = 200;
  await nada(clicar(page, '[data-cst-refresh]'));
  await page.waitForTimeout(600);
  await nada(clicar(page, 'button.fknv-row'));
  ok(await ate(page, tema === 'console' ? `!!document.querySelector('.fkg')` : `!!document.querySelector('.fkd-game')`, 5000), 'Nuvem: a linha de um jogo da biblioteca abre a página dele');
}

async function abrirJogoConsole(page) {
  await page.evaluate(`FORK_CONSOLE.goSection('library')`);
  await page.locator('button, [role=tab]', { hasText: /^Plataformas/ }).filter({ visible: true }).first().click({ timeout: 8000 });
  await page.locator('[data-plat="local"]').first().click({ timeout: 8000 });
  await page.locator('.fkl-tile', { hasText: TITULO }).first().click({ timeout: 8000 });
  await page.waitForTimeout(900);
  if (await page.evaluate(`!!document.querySelector('[data-mc-oferta] [data-mcd="depois"]')`)) { await nada(clicar(page, '[data-mc-oferta] [data-mcd="depois"]')); await page.waitForTimeout(800); }
}

async function rodar(tema) {
  console.log(`\n[${tema}]`);
  respostas.cofre = 200;
  const hub = await nuvem();
  try {
    const page = await abrir(tema, hub.url);
    const con = tema === 'console';
    if (faz('saves')) {
    await page.evaluate(`boxshelf.fork.saveVaultBackup({ id: 'local-0e2e0000c001', systemId: 'local', title: '${TITULO}', savePath: ${JSON.stringify(path.join(raiz, tema, 'save'))}, note: '' })`);
    }
    if (con) { assert.ok(await ate(page, `FORK_CONSOLE.isMounted() && !!document.querySelector('.fx-focus')`, 20000), 'o Console não montou'); await page.waitForTimeout(1200); await perfil(page, 'achievements'); } else { await nada(inicio(page, 'recomp-hub')); await nada(nav(page, 'achievements')); }
    if (faz('conquistas')) {
    ok(await ate(page, `document.querySelectorAll('.fkt-card').length === 4 && !!document.querySelector('.fkt-level')`, 8000), 'Conquistas: os quatro troféus e o nível');
    const [plat, ouro] = await page.evaluate(`['platinum', 'gold'].map(k => document.querySelector('[data-trophy="' + k + '"]').getBoundingClientRect().width)`);
    ok(plat > ouro * 1.5, 'a Platina é a peça maior');
    if (!DADOS) ok(await page.evaluate(`[...document.querySelectorAll('.fka-row, .oa-game')].filter(r => /Celeste/.test(r.innerText)).length === 1 && document.querySelector('[data-trophy="platinum"] strong').textContent === '1'`), 'o jogo repetido aparece e conta uma vez');
    await telas(page, tema, '.fkt-cabinet', 'conquistas');
    }
    // página do jogo
    if (parte !== 'nuvem') {
    if (con) {
      await abrirJogoConsole(page);
      ok(await ate(page, `(c => c && !c.closest('[hidden]'))(document.querySelector('.fkg [data-gcard="achievements"]'))`, 15000), 'página do jogo: o cartão Conquistas aparece');
      if (faz('saves')) await saves(page, tema);
      await nada(clicar(page, '.fkg [data-gcard="achievements"]'));
    } else {
      await nada(nav(page, 'achievements'));
      const linha = page.locator('.oa-game', { hasText: TITULO }).first();
      ok(await linha.locator('img.fkt-plat').evaluate(i => /steam\.png/.test(i.src) && i.naturalWidth > 0 && i.alt === 'Steam'), 'a plataforma é o ícone, não o nome escrito');
      await linha.click();
      ok(await ate(page, `!!document.querySelector('.oa-game-hero img.fkt-plat')`, 5000), 'tela de conquistas do jogo: ícone da plataforma no topo');
      if (PRINTS) { await page.waitForTimeout(1500); await page.screenshot({ path: path.join(PRINTS, 'desktop-conquistas-jogo-1366.png') }); }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      await nada(platDesk(page, 'local'));
      await nada(clicar(page, '#forkHub .rc-card[data-gid="local-0e2e0000c001"]'));
      await page.waitForTimeout(1500);
      if (await page.evaluate(`!!document.querySelector('[data-mc-oferta] [data-mcd="depois"]')`)) { await nada(clicar(page, '[data-mc-oferta] [data-mcd="depois"]')); await page.waitForTimeout(800); }
      if (faz('saves')) await saves(page, tema);
      await nada(clicar(page, '[data-dtab="achievements"]'));
    }
    }
    if (faz('conquistas')) {
    const LINHA = con ? '.fkg-ach' : '.fkd-ach';
    ok(await ate(page, `(i => i && i.complete && i.naturalWidth > 10)(document.querySelector('${LINHA} img'))`, 10000), 'página do jogo: cada conquista com o ícone dela');
    if (PRINTS) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(PRINTS, `${con ? 'console' : 'desktop'}-pagina-jogo-1366.png`) }); }
    await detalhe(page, tema, async () => {
      if (!con) return nada(clicar(page, LINHA));
      for (let i = 0; i < 5 && !(await page.evaluate(`!!document.querySelector('.fkg-ach.fx-focus')`)); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); }
      ok(await page.evaluate(`!!document.querySelector('.fkg-ach.fx-focus')`), 'Console: o direcional chega na conquista');
      await page.keyboard.press('Enter');
    });
    if (con) { ok(await page.evaluate(`!!document.querySelector('.fkg-ach.fx-focus')`), 'o foco volta para a conquista'); }
    }
    if (!faz('nuvem')) return await fechar(page);
    if (con) { for (let i = 0; i < 3 && await page.evaluate(`!!document.querySelector('.fkg')`); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); } await perfil(page, 'cloud'); } else await nada(nav(page, 'cloud'));
    await telaNuvem(page, tema);
    await fechar(page);
  } catch (e) {
    const w = app && app.windows().find(x => /index\.html/.test(x.url()));
    if (w) await w.screenshot({ path: path.join(PRINTS || raiz, `falha-${tema}.png`) }).then(() => console.error('print da falha em', PRINTS || raiz), () => {});
    throw e;
  } finally {
    if (app) { const p = app.process(); await app.close().catch(() => {}); if (p.exitCode === null) p.kill(); app = null; }
    hub.fechar();
  }
}

try {
  for (const tema of TEMAS) await rodar(tema);
  console.log('\nconquistas-nuvem: passou');
} catch (e) {
  console.error(e.message, e.stack.split('\n').find(l => /conquistas-nuvem\.mjs/.test(l)) || '');
  process.exitCode = 1;
}
if (!process.exitCode) fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
