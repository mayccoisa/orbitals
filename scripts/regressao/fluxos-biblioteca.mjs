// Core 1 da suíte: Biblioteca nos dois temas (plataformas, Toda a Biblioteca, Jogos Locais, busca e filtros, favoritos).
// Roda dentro do rodar.mjs junto dos fluxos.mjs. Os Jogos Locais vêm de semente-local.mjs (local-library.json falso).
import fs from 'node:fs';
import path from 'node:path';
import { ate, clicar, inicio, nav } from './fluxos.mjs';
import { LOCAIS } from './semente-local.mjs';

const DESK = ['renderer/fork/layouts/recomp-hub', 'renderer/fork/util/lazy-covers', 'renderer/fork/hub', 'main/fork/local-library', 'main.js'];
const CON = ['renderer/fork/theme/console-library', 'renderer/fork/theme/console', 'main/fork/local-library', 'main.js'];
// 16/12/2026: os casos da Biblioteca do Desktop falhavam desde a nightling.13 porque a Biblioteca ganhou abas e a gaveta
// Filtrar e ordenar; o roteiro foi refeito para a interface nova (aba Plataformas, Todos os jogos, filtros na gaveta).
const nomesLocais = LOCAIS.map(g => g.title);
const cartas = `[...document.querySelectorAll('#forkHub .rc-card')].filter(e => e.getClientRects().length)`;
const titulosCartas = `${cartas}.map(e => (e.querySelector('.rc-card-body') || e).textContent.trim())`;

// Desktop: Biblioteca na grade de plataformas. Desde a nightling.13 a Biblioteca tem abas (Plataformas, Coleções,
// Favoritos, Todos os jogos...) e lembra a última: o roteiro volta para a aba Plataformas antes de procurar a grade.
async function plataformasDesk(page) {
  const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'platforms')); if (m) return m;
  return (await ate(page, `(() => { if (document.querySelector('#forkHub [data-rcplat="all"]')) return true; const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]'); if (b) b.click(); return false; })()`)) ? null : 'grade de plataformas não montou';
}
// gaveta Filtrar e ordenar (nightling.13): abre se estiver fechada
async function gavetaDesk(page) {
  return (await ate(page, `(() => { if (document.querySelector('#forkHub [data-fkdl-sort]')) return true; const b = document.querySelector('#forkHub [data-fkdl-drawer-toggle]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); return false; })()`, 5000)) ? null : 'a gaveta Filtrar e ordenar não abriu';
}
async function abrirPlatDesk(page, id) {
  const m = await clicar(page, `#forkHub [data-rcplat="${id}"]`); if (m) return m;
  return (await ate(page, `${cartas}.length > 0`)) ? null : `a plataforma ${id} abriu sem jogos`;
}
// favorito no config em memória do app (o que a estrela grava)
const ehFav = id => `(((BS_FORK_BRIDGE.getConfig() || {}).ui || {}).favorites || []).includes(${JSON.stringify(id)})`;

// estrela da página do jogo: no Desktop é o [data-dg=fav]; no Console é o [data-fav] do topo (o mesmo do Y)
const estrela = (page, tema) => tema === 'console' ? page.locator('[data-fav]').filter({ visible: true }).first() : page.locator('[data-dg="fav"]').filter({ visible: true }).first();
async function clicarEstrela(page, tema) { try { await estrela(page, tema).click({ timeout: 5000 }); return null; } catch (e) { return 'clique na estrela: ' + String(e.message).split(String.fromCharCode(10))[0]; } }
async function alternarFav(page, id, tema = 'padrao') {
  const antes = await page.evaluate(ehFav(id));
  const m = await clicarEstrela(page, tema); if (m) return m;
  if (!(await ate(page, `${ehFav(id)} === ${!antes}`))) return `a estrela não ${antes ? 'desmarcou' : 'marcou'} o favorito`;
  const m2 = await clicarEstrela(page, tema); if (m2) return m2;
  return (await ate(page, `${ehFav(id)} === ${antes}`)) ? null : `a segunda estrela não voltou o favorito para ${antes}`;
}

// Console: Biblioteca numa aba pelo nome do botão
export async function bibConsole(page, aba) {
  await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
  if (!(await ate(page, `FORK_CONSOLE.getSection() === 'library' && FORK_CONSOLE_LIBRARY.isMounted()`))) return 'Biblioteca do Console não montou';
  // a barra de abas pode redesenhar logo depois do clique (contagens chegando, tema trocando): confere que a aba ficou ativa e tenta de novo
  for (let i = 0; i < 3; i++) {
    const alvo = page.locator('button, [role=tab]', { hasText: aba }).filter({ visible: true }).first();
    try { await alvo.click({ timeout: 5000 }); }
    catch { return `não achei a aba ${aba}`; }
    const ehAbaDaBarra = await alvo.evaluate(e => e.classList.contains('fkl-tab')).catch(() => false);
    if (!ehAbaDaBarra) return null;
    if (await ate(page, `[...document.querySelectorAll('.fkl-tab.sel')].some(e => ${aba}.test(e.textContent.trim()))`, 1500)) return null;
  }
  return `a aba ${aba} não ficou ativa depois do clique`;
}
const tiles = `[...document.querySelectorAll('.fkl-tile')].filter(e => e.getClientRects().length)`;
const nomesTiles = `${tiles}.map(e => (e.querySelector('.fkl-name') || e).textContent.trim())`;

// ---------- varredura da biblioteca (docs/VARREDURA-BIBLIOTECA-PLAN.md) ----------
const VAR = ['main/fork/library-scan', 'main/fork/library-checks', 'renderer/fork/library/library-scan', 'renderer/fork/activity/bg-activity', 'main.js'];
const PRINTS = process.env.VARREDURA_PRINTS || ''; // pasta para guardar os prints, quando pedidos
const VB = '#fkLibraryScan .fkvb';
async function printVarredura(page, tema, nome) {
  const tela = await page.evaluate('({ width: innerWidth, height: innerHeight })');
  let erro = null;
  for (const [w, h] of [[1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(350);
    if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.screenshot({ path: path.join(PRINTS, `${tema === 'console' ? 'console' : 'desktop'}-${nome}-${w}.png`) }); }
    const ruim = await page.evaluate(`(() => { const b = document.querySelector('${VB}'); if (!b) return ['fechou']; const r = b.getBoundingClientRect(), body = b.querySelector('.fkvb-body'), out = [];
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('janela fora da tela');
      if (body.scrollWidth > body.clientWidth + 1) out.push('corpo com rolagem lateral');
      for (const e of b.querySelectorAll('button, span, b, h2, p')) { const x = e.getBoundingClientRect(); if (x.width && (x.left < r.left - 1 || x.right > r.right + 1)) out.push('fora: ' + e.textContent.trim().slice(0, 30)); if (x.width && e.textContent.trim() && !e.children.length && parseFloat(getComputedStyle(e).fontSize) < 12) out.push('letra miúda: ' + e.textContent.slice(0, 20)); }
      for (const e of b.querySelectorAll('button')) if (e.getBoundingClientRect().height < 32) out.push('alvo baixo: ' + e.textContent.trim().slice(0, 20));
      return out; })()`);
    if (ruim.length && !erro) erro = `${nome} ${w}x${h}: ${ruim.slice(0, 4).join('; ')}`;
  }
  await page.setViewportSize(tela);
  return erro;
}
// a frequência trocada na tela fica na conta ativa (D1)
const gravou = (page, v) => ate(page, `boxshelf.fork.libraryScanState().then(s => s.every === '${v}')`);
async function frequencia(page, tema) {
  const print = async () => { if (PRINTS) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(PRINTS, `${tema === 'console' ? 'console' : 'desktop'}-configuracoes.png`) }); } };
  if (tema === 'console') {
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
    if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'library' }); })()`);
    const linha = page.locator('.fkcs-row[data-cfg="lojas.scanEvery"]');
    try { await linha.waitFor({ timeout: 8000 }); } catch { return 'sem a frequência da varredura nas Configurações do Console'; }
    await print();
    if (!/Uma vez por dia/.test(await linha.innerText())) return 'a frequência não começou em uma vez por dia';
    await linha.click({ timeout: 5000 });
    await page.getByText('Uma vez por semana', { exact: true }).filter({ visible: true }).first().click({ timeout: 5000 });
    if (!(await gravou(page, 'semana'))) return 'o clique não gravou a frequência';
  } else {
    const m = await nav(page, 'settings'); if (m) return m;
    const c = await clicar(page, '.fkds-nav-btn[data-ds-sec=library]'); if (c) return c;
    const campo = page.locator('[data-dn-sel="scan.every"]');
    try { await campo.waitFor({ timeout: 8000 }); } catch { return 'sem a frequência da varredura nas Configurações do Desktop'; }
    await print();
    if ((await campo.inputValue()) !== 'dia') return 'a frequência não começou em uma vez por dia';
    await campo.selectOption('semana');
    if (!(await gravou(page, 'semana'))) return 'a escolha não gravou a frequência';
  }
  await page.evaluate(`boxshelf.fork.libraryScanSetEvery('dia').then(() => { FORK_MODAL.closeAll(); })`);
  return null;
}
async function varredura(page, h, tema, botao) {
  // um jogo novo de verdade na pasta monitorada: a varredura tem que achar sem pôr na biblioteca (D3)
  const pasta = path.join(h.dados, 'jogos-teste'), novo = path.join(pasta, 'Jogo Recém Chegado');
  fs.mkdirSync(novo, { recursive: true });
  fs.copyFileSync(path.join(pasta, 'E2E-Alfa', 'JogoFalso.exe'), path.join(novo, 'JogoRecem.exe'));
  try {
    const antes = await page.evaluate('boxshelf.fork.localChecksList().then(l => l.length)');
    const c = await clicar(page, botao); if (c) return c;
    const pill = page.locator('.fk-bg-pill.is-click');
    try { await pill.waitFor({ timeout: 15000 }); } catch { return 'o aviso da varredura não apareceu'; }
    if (PRINTS) await page.screenshot({ path: path.join(PRINTS, `${tema === 'console' ? 'console' : 'desktop'}-aviso.png`) });
    if (tema === 'padrao') {
      await page.evaluate(`FORK_LAYOUT_RECOMP_HUB.render()`); // o menu lateral redesenhado não pode levar o aviso embora
      if (!(await page.evaluate(`!!document.querySelector('.rc-side .fk-bg-pill.is-click.on')`))) return 'o aviso sumiu quando o menu lateral redesenhou';
    }
    // com poucos jogos a varredura pode acabar antes do clique, e aí a janela já abriu sozinha com o resultado
    const aberta = () => page.evaluate(`!!document.querySelector('${VB} .fkvb-body')`);
    if (!(await aberta())) try { await pill.click({ timeout: 5000 }); } catch (e) { if (!(await aberta())) throw e; }
    if (!(await ate(page, `!!document.querySelector('${VB} .fkvb-body')`))) return 'clicar no aviso não abriu a janela';
    if (!(await ate(page, `!!document.querySelector('${VB} .fkvb-tiles')`, 60000))) return 'a janela não virou resultado';
    const r = await page.evaluate(`boxshelf.fork.localChecksList().then(l => ({ n: l.length, e: l[0], tiles: [...document.querySelectorAll('${VB} .fkvb-tile b')].map(x => +x.textContent), locais: BS_FORK_BRIDGE.getShelves().find(s => s.id === 'local').games.length }))`);
    if (r.n !== antes + 1) return `o histórico foi de ${antes} para ${r.n}`;
    if (r.e.resumo.paraEscolher !== 1 || r.tiles[2] !== 1) return `jogo novo da pasta não contou: ${JSON.stringify([r.e.resumo, r.tiles])}`;
    // tudo o que a biblioteca mostra foi contado, inclusive as recompilações que chegam depois do boot
    if (!(await ate(page, `BS_FORK_BRIDGE.getShelves().reduce((n, s) => n + s.games.length, 0) === ${r.e.total}`, 12000))) return `total ${r.e.total}, na tela ${await page.evaluate('BS_FORK_BRIDGE.getShelves().map(s => s.id + ":" + s.games.length).join(" ")')}`;
    if (r.locais !== LOCAIS.length) return `o jogo entrou sem perguntar (${r.locais} locais)`;
    if (!r.e.fontes.some(f => f.tipo === 'local') || r.e.total < LOCAIS.length) return `registro incompleto: ${JSON.stringify(r.e).slice(0, 200)}`;
    // segunda, de dentro da janela: o saldo compara com a primeira
    const s = await clicar(page, `${VB} [data-vb="scan"]`); if (s) return s;
    if (!(await ate(page, `boxshelf.fork.localChecksList().then(l => l.length === ${antes + 2} && l[0].saldo === 0)`, 60000))) return 'a segunda varredura não gravou o saldo';
    if (!(await ate(page, `!!document.querySelector('${VB} [data-vb="pick"]')`))) return 'faltou Escolher jogos';
    // histórico: abre um registro e volta só um nível
    const hi = await clicar(page, `${VB} [data-vb="tab:hist"]`); if (hi) return hi;
    if (!(await ate(page, `document.querySelectorAll('${VB} .is-hist').length >= 2`))) return 'o histórico não listou as varreduras';
    if (!(await ate(page, `document.querySelector('${VB} .fk-pad-focus').dataset.vb === 'tab:hist'`))) return 'o foco não acompanhou o clique';
    const p1 = await printVarredura(page, tema, 'historico-real'); if (p1) return p1;
    await page.locator(`${VB} .is-hist`).first().click({ timeout: 5000 });
    if (!(await ate(page, `!!document.querySelector('${VB} [data-vb="back"]')`))) return 'clicar no histórico não abriu o registro';
    await clicar(page, `${VB} [data-vb="back"]`);
    if (!(await ate(page, `document.querySelectorAll('${VB} .is-hist').length >= 2`))) return 'Voltar não devolveu o histórico';
    // estados com números cheios (Steam com conta ligada, HD fora), mandados pelo mesmo canal do app
    const manda = v => h.app.evaluate(({ BrowserWindow }, d) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('fork:libraryScan', d); }, v);
    await clicar(page, `${VB} [data-vb="tab:now"]`);
    const F = [
      { id: 'emu:ps2', nome: 'PlayStation 2', tipo: 'emulador', conferidos: 212, novos: 2, movidos: 0, sumidos: 1, nomes: { novos: ['Ico', 'Okami'], sumidos: ['Rez'] } },
      { id: 'emu:switch', nome: 'Nintendo Switch', tipo: 'emulador', conferidos: 48, novos: 0, movidos: 3, sumidos: 0, nomes: {} },
      { id: 'emu:ps3', nome: 'PlayStation 3', tipo: 'emulador', conferidos: 0, novos: 0, naoLida: true, nomes: {} },
      { id: 'loja:epic', nome: 'Epic Games', tipo: 'loja', conferidos: 12, novos: 1, sumidos: 0, nomes: { novos: ['Rocket League'] } },
      { id: 'steam', nome: 'Steam', tipo: 'steam', conferidos: 86, naoInstalados: 218, novosConta: 4, novos: 0, sumidos: 0, nomes: { novosConta: ['Hades II', 'Celeste', 'Balatro', 'Hollow Knight: Silksong'] } },
      { id: 'local', nome: 'Jogos Locais', tipo: 'local', conferidos: 194, novos: 2, corrigidos: 17, sumidos: 6, nomes: { novos: ['Jogo A', 'Jogo B'] } }];
    const lendo = F.map((f, i) => (i < 3 ? { ...f, estado: 'pronta' } : i === 3 ? { id: f.id, nome: f.nome, tipo: f.tipo, estado: 'lendo' } : { id: f.id, nome: f.nome, tipo: f.tipo, estado: 'espera' }));
    await manda({ running: true, done: 3, total: 6, fontes: lendo, result: null, error: '' });
    if (!(await ate(page, `document.querySelectorAll('${VB} .is-done').length === 2 && document.querySelectorAll('${VB} .is-skip').length === 1 && document.querySelectorAll('${VB} .is-now').length === 1 && document.querySelector('${VB} .fkvb-go').disabled`))) return 'o andamento não mostrou 2 prontas, 1 não lida e 1 lendo';
    const p2 = await printVarredura(page, tema, 'andamento'); if (p2) return p2;
    await manda({ running: false, done: 6, total: 6, fontes: F, error: '', result: { at: Date.now(), tipo: 'manual', fontes: F, total: 1008, saldo: 2, resumo: { novos: 3, naoEncontrados: 7, novosConta: 4, paraEscolher: 2, movidos: 3 } } });
    if (!(await ate(page, `[...document.querySelectorAll('${VB} .fkvb-tile b')].map(x => x.textContent).join() === '3,4,2,7'`))) return 'os totais do resultado não bateram';
    await page.locator(`${VB} [data-vb="src:steam"]`).click({ timeout: 5000 });
    if (!(await ate(page, `/Balatro/.test((document.querySelector('${VB} .fkvb-names') || {}).textContent || '')`))) return 'abrir a Steam não listou os novos';
    const p3 = await printVarredura(page, tema, 'resultado'); if (p3) return p3;
    await page.keyboard.press('Escape');
    if (!(await ate(page, `!document.querySelector('#fkLibraryScan')`))) return 'Voltar não fechou a janela';
    await page.waitForTimeout(500); // o escudo de clique de quem acabou de fechar a janela
    return null;
  } finally { fs.rmSync(novo, { recursive: true, force: true }); }
}

// Aviso "12 jogos novos" (dono, 25/12/2026): abria uma tela procurando tudo de novo, com os botões amontoados no meio.
// A busca de fundo fica presa de propósito: a lista guardada tem de aparecer antes dela, já com espaço e largura certos.
async function jogosNovos(page, h, tema) {
  const { app } = h, antes = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
  const canais = ['fork:local:found', 'fork:local:scan', 'fork:local:checkIntegrity', 'fork:local:state', 'fork:local:import'];
  await app.evaluate(({ ipcMain }, lista) => {
    const mapa = ipcMain._invokeHandlers, g = global.__e2eNovos = { orig: lista.map(c => [c, mapa.get(c)]), importados: [] };
    const jogos = () => Array.from({ length: 12 }, (_, i) => ({ nome: 'Jogo novo ' + (i + 1), caminhoExe: 'C:\\J' + (i % 2) + '\\Jogo novo ' + (i + 1) + '\\jogo.exe', pastaRaiz: 'C:\\J' + (i % 2) + '\\Jogo novo ' + (i + 1), pastaMonitoradaPai: 'C:\\J' + (i % 2), jaExiste: false, selecionado: true }));
    const estado = { pastas: ['C:\\J0', 'C:\\J1'], pastasFanGames: [], gamesCount: 0, games: [], historicoImportacoes: [], stats: [] };
    mapa.set('fork:local:found', async () => ({ ok: true, data: jogos() }));
    mapa.set('fork:local:state', async () => ({ ok: true, data: estado }));
    mapa.set('fork:local:checkIntegrity', async () => ({ ok: true, data: { totalChecked: 0, broken: [] } }));
    mapa.set('fork:local:scan', () => new Promise(r => { g.soltar = () => r({ ok: true, data: { ok: true, found: jogos(), stats: [] } }); }));
    mapa.set('fork:local:import', async (_e, o) => { g.importados.push(...((o && o.items) || []).map(x => x.nome)); return { ok: true, data: { ok: true, imported: g.importados.length, state: estado } }; });
  }, canais);
  const T = '#fkLocalLibModal', medida = `(() => { const t = document.querySelector('${T}'), v = e => e.getClientRects().length, r = e => e.getBoundingClientRect();
    const c = r(t.querySelector('.fk-loc-body')), l = r(t.querySelector('.fk-loc-rows')); if (l.width < Math.min(1480, t.querySelector('.fk-loc-body').clientWidth - 56) - 2) return 'o painel encolheu: ' + Math.round(l.width) + ' de ' + Math.round(c.width);
    const b = [...t.querySelectorAll('#fkLocModalTabHost .fk-loc-panel-head button, #fkLocModalTabHost .fk-loc-actions button, #fkLocModalTabHost .fk-loc-actions select')].filter(v);
    for (const x of b) { const a = r(x); if (a.height < 40) return 'botão baixo: ' + x.textContent.trim(); if (a.right > innerWidth || x.scrollWidth > x.clientWidth + 1) return 'cortado: ' + x.textContent.trim();
      for (const y of b) { if (x === y) continue; const d = r(y), dx = Math.max(a.left - d.right, d.left - a.right), dy = Math.max(a.top - d.bottom, d.top - a.bottom); if (Math.max(dx, dy) < 8) return 'grudados: ' + x.textContent.trim() + ' e ' + y.textContent.trim(); } }
    return null; })()`;
  const marcados = `document.querySelectorAll('${T} [data-scan-idx]:checked').length`;
  try {
    const m = tema === 'console' ? await bibConsole(page, /^(Plataformas|Platforms)/) : await inicio(page, 'recomp-hub'); if (m) return m;
    await page.evaluate("FORK_HUB.openTool('local-scan')");
    if (!(await ate(page, `document.querySelectorAll('${T} [data-scan-idx]').length === 12`, 3000))) return 'os 12 jogos do aviso não apareceram antes da busca terminar';
    if (!(await ate(page, `!!document.querySelector('${T} [data-loc="importSel"].fk-pad-focus')`, 2000))) return 'o foco não foi para Importar';
    for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
      const e = await page.evaluate(medida); if (e) return `${width}×${height}: ${e}`;
      if (h.telas) await page.screenshot({ path: path.join(h.telas, `jogos-novos-${tema}-${width}.png`) });
    }
    let e = await clicar(page, `${T} [data-loc="selAllNew"]`); if (e) return e;
    if (await page.evaluate(marcados)) return 'Desmarcar todos deixou jogo marcado';
    e = await clicar(page, `${T} [data-scan-idx="3"]`); if (e) return e;
    await app.evaluate(() => global.__e2eNovos.soltar());
    if (!(await ate(page, `!document.querySelector('${T} [data-loc="scan"]').disabled`, 4000))) return 'a busca de fundo não terminou';
    if ((await page.evaluate(marcados)) !== 1) return 'a busca de fundo mudou o que a pessoa marcou';
    e = await clicar(page, `${T} [data-loc="importSel"]`); if (e) return e;
    if (!(await ate(page, `!document.querySelector('${T} [data-scan-idx]')`, 4000))) return 'a importação não voltou para a biblioteca';
    const imp = await app.evaluate(() => global.__e2eNovos.importados);
    return imp.length === 1 && imp[0] === 'Jogo novo 4' ? null : 'importou ' + JSON.stringify(imp);
  } finally {
    await app.evaluate(({ ipcMain }) => { const g = global.__e2eNovos; if (g.soltar) g.soltar(); for (const [c, fn] of g.orig) ipcMain._invokeHandlers.set(c, fn); });
    await page.evaluate(`(() => { const t = document.querySelector('${T}'); if (t && t._fkClose) t._fkClose(); })()`); await page.setViewportSize(antes);
  }
}

export const FLUXOS_BIBLIOTECA = [
  {
    id: 'fluxo-console-config-escanear', tema: 'console', toca: [...VAR, 'renderer/fork/theme/console-settings', 'renderer/fork/layouts/manager'],
    descricao: 'Console: Escanear agora nas Configurações abre a janela na frente, mostra o andamento e abre o resultado no fim; o aviso das opções fica embaixo e some sozinho',
    rodar: async (page, h) => {
      const print = async n => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(PRINTS, `console-config-${n}.png`) }); } };
      const manda = v => h.app.evaluate(({ BrowserWindow }, d) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('fork:libraryScan', d); }, v);
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'library' }); })()`);
      try { await page.locator('.fkcs-row[data-cfg="scanNow"]').waitFor({ timeout: 8000 }); } catch { return 'sem Escanear agora nas Configurações'; }
      const texto = await page.evaluate(`document.querySelector('.fkcs-shell').innerText`);
      if (/varr(er|edura)/i.test(texto)) return 'ainda aparece Varrer nas Configurações';
      // pelo controle: desce até a linha e aperta A
      const foco = `document.querySelector('.fkcs-row.fk-pad-focus')?.dataset.cfg`;
      for (let i = 0; i < 40 && (await page.evaluate(foco)) !== 'scanNow'; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120); }
      if ((await page.evaluate(foco)) !== 'scanNow') return 'a seta não chegou em Escanear agora';
      await page.keyboard.press('Enter');
      const naFrente = `(e => !!e && !!e.closest('#fkLibraryScan'))(document.elementFromPoint(innerWidth / 2, innerHeight / 2))`;
      if (!(await ate(page, naFrente, 8000))) return 'a janela do escaneamento abriu atrás das Configurações';
      await print('janela');
      if (!(await ate(page, `!!document.querySelector('${VB} .fkvb-tiles')`, 60000))) return 'a janela não virou resultado';
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('#fkLibraryScan') && !!document.querySelector('.fkcs-backdrop')`, 3000))) return 'B não fechou só a janela';
      // fechada no meio do caminho: o andamento fica à vista e a janela volta sozinha com o resultado
      const F = [{ id: 'emu:ps2', nome: 'PlayStation 2', tipo: 'emulador', conferidos: 12, novos: 1, nomes: { novos: ['Ico'] }, estado: 'pronta' }, { id: 'steam', nome: 'Steam', tipo: 'steam', estado: 'lendo' }];
      const fim = tipo => ({ running: false, tipo, done: 2, total: 2, fontes: F, error: '', result: { at: Date.now(), tipo, fontes: [F[0]], total: 12, saldo: 1, resumo: { novos: 1, naoEncontrados: 0, novosConta: 0, paraEscolher: 0, movidos: 0 } } });
      await manda({ running: true, tipo: 'manual', done: 1, total: 2, fontes: F, result: null, error: '' });
      const pilula = `(() => { const p = document.querySelector('.fk-bg-pill.on'); if (!p || +getComputedStyle(p).opacity < .9) return false; const r = p.getBoundingClientRect(), b = document.querySelector('.fkcs-backdrop'); return /Escaneando Steam/.test(p.textContent) && r.left >= 0 && r.bottom <= innerHeight && +getComputedStyle(p).zIndex > +getComputedStyle(b).zIndex; })()`;
      if (!(await ate(page, pilula, 5000))) return 'o andamento não aparece com as Configurações abertas';
      await print('andamento');
      await manda(fim('manual'));
      if (!(await ate(page, `${naFrente} && !!document.querySelector('${VB} .fkvb-tiles')`, 6000))) return 'a janela do resultado não abriu no fim';
      if (!(await ate(page, `document.querySelector('${VB} .fk-pad-focus')?.dataset.vb === 'close'`, 2000))) return 'o foco do resultado não ficou no Fechar';
      await print('resultado');
      await page.keyboard.press('Escape');
      // com um App aberto (vídeo) a janela do resultado espera ele fechar
      await page.evaluate(`document.body.insertAdjacentHTML('beforeend', '<div class="fkap-web" id="e2eApp" style="pointer-events:none;opacity:0"></div>')`);
      await manda({ running: true, tipo: 'manual', done: 1, total: 2, fontes: F, result: null, error: '' });
      await manda(fim('manual'));
      await page.waitForTimeout(1800);
      const porCima = await page.evaluate(`!!document.querySelector('#fkLibraryScan')`);
      await page.evaluate(`document.getElementById('e2eApp').remove()`);
      if (porCima) return 'o resultado do escaneamento abriu por cima do vídeo';
      if (!(await ate(page, naFrente, 4000))) return 'fechado o App, o resultado do escaneamento não abriu';
      await page.keyboard.press('Escape');
      // o automático não abre janela
      await manda({ running: true, tipo: 'auto', done: 1, total: 2, fontes: F, result: null, error: '' });
      await manda(fim('auto'));
      await page.waitForTimeout(1200);
      if (await page.evaluate(`!!document.querySelector('#fkLibraryScan')`)) return 'o escaneamento automático abriu janela sozinho';
      // o aviso de uma opção: embaixo, acima das dicas, e some sozinho
      await page.locator('.fkcs-row[data-cfg="lojas.scanEvery"]').click({ timeout: 5000 });
      await page.getByText('Uma vez por semana', { exact: true }).filter({ visible: true }).first().click({ timeout: 5000 });
      if (!(await ate(page, `/escaneamento salva/.test(document.querySelector('.fkcs-status').textContent)`, 3000))) return 'a troca não mostrou aviso';
      await print('aviso');
      const pos = await page.evaluate(`(() => { const s = document.querySelector('.fkcs-status').getBoundingClientRect(), f = document.querySelector('.fkcs-foot').getBoundingClientRect(); return { topo: s.top / innerHeight, sobra: f.top - s.bottom, dentro: s.left >= 0 && s.right <= innerWidth }; })()`);
      if (pos.topo < 0.7 || pos.sobra < 0 || !pos.dentro) return `o aviso não está embaixo: ${JSON.stringify(pos)}`;
      if (!(await ate(page, `!document.querySelector('.fkcs-status').getClientRects().length`, 7000))) return 'o aviso não sumiu sozinho';
      await page.evaluate(`boxshelf.fork.libraryScanSetEvery('dia').then(() => { FORK_MODAL.closeAll(); })`);
      return null;
    }
  },
  {
    // Bug do ROG Ally (12/12/2026): jogo local sem capa, com ícone do .exe, saía com o cartão maior que os vizinhos
    // e o nome mais baixo. Os Jogos Locais da semente ganham o ícone do .exe no boot, como no app real.
    id: 'fluxo-desk-capa-sem-capa-alinhada', tema: 'padrao', toca: [...DESK, 'renderer/fork/fork.css'],
    descricao: 'Desktop: na fileira Adicionados recentemente o cartão do jogo sem capa tem o tamanho dos com capa e o nome na mesma linha',
    rodar: async page => {
      const m = await inicio(page, 'recomp-hub'); if (m) return m;
      // Os ícones do .exe dos Jogos Locais da semente saem no estágio 3 do boot, como no app real. A fileira do Início
      // não lista os locais da semente, então o preparo troca a arte de um cartão pela que o próprio renderGameRowHtml
      // emite para um jogo sem capa com ícone (FORK_LAZY_COVERS.fallbackHtml com o ícone real do E2E Gama).
      if (!(await ate(page, `!!FORK_LAZY_COVERS.iconOf(${JSON.stringify(LOCAIS[2].id)})`, 20000))) return "o ícone do .exe do jogo local não chegou";
      const sec = `document.querySelector('#forkHub .rc-row-sec[data-row="recent"]')`;
      if (!(await ate(page, `!!${sec}`))) return "a fileira Adicionados recentemente não montou";
      await page.evaluate(`${sec}.scrollIntoView({ block: 'center' })`);
      if (!(await ate(page, `${sec}.querySelectorAll('.rc-card-art > img').length >= 3`, 10000))) return "as capas da fileira não carregaram";
      await page.evaluate(`(() => { const art = ${sec}.querySelectorAll('.rc-card-art')[1]; art.firstElementChild.outerHTML = FORK_LAZY_COVERS.fallbackHtml(${JSON.stringify(LOCAIS[2].title)}, { id: ${JSON.stringify(LOCAIS[2].id)} }); art.closest('.rc-card').querySelector('.rc-card-title').textContent = ${JSON.stringify(LOCAIS[2].title)}; })()`);
      if (!(await ate(page, `!!${sec}.querySelector('.rc-card-art > .fk-cover-icon-card')`))) return "o cartão sem capa com ícone não montou";
      await page.waitForTimeout(300);
      const med = await page.evaluate(`(() => {
        const r = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: +b.width.toFixed(1), h: +b.height.toFixed(1), top: +b.top.toFixed(1) }; };
        return [...${sec}.querySelectorAll('.rc-card')].filter(c => c.getClientRects().length).map(c => ({
          semCapa: !!c.querySelector('.rc-card-art > .fk-cover-icon-card'),
          titulo: c.querySelector('.rc-card-title').textContent.trim(),
          card: r(c), arte: r(c.querySelector('.rc-card-art')), nome: r(c.querySelector('.rc-card-title'))
        }));
      })()`);
      console.log('  [capa-sem-capa] ' + JSON.stringify(med));
      const com = med.find(x => !x.semCapa), sem = med.filter(x => x.semCapa);
      const fora = (a, b) => Math.abs(a - b) > 1;
      for (const s of sem) {
        if (fora(s.arte.w, com.arte.w) || fora(s.arte.h, com.arte.h)) return `capa de "${s.titulo}" ${s.arte.w}x${s.arte.h} contra ${com.arte.w}x${com.arte.h} de "${com.titulo}"`;
        if (fora(s.card.h, com.card.h)) return `cartão de "${s.titulo}" com ${s.card.h} px de altura contra ${com.card.h} px`;
        if (fora(s.nome.top, com.nome.top)) return `nome de "${s.titulo}" em y=${s.nome.top} contra y=${com.nome.top} do vizinho com capa`;
      }
      return null;
    }
  },
  {
    id: 'fluxo-desk-bib-plataformas', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: grade de plataformas com Toda a Biblioteca e Jogos Locais; uma plataforma abre com a contagem do cartão',
    rodar: async page => {
      const m = await plataformasDesk(page); if (m) return m;
      const plats = await page.evaluate(`[...document.querySelectorAll('#forkHub [data-rcplat]')].map(e => ({ id: e.dataset.rcplat, n: parseInt((e.querySelector('.rcd-plat-count') || {}).textContent, 10) }))`);
      if (plats.length < 3) return `só ${plats.length} plataformas na grade`;
      if (!plats.some(p => p.id === 'local')) return 'Jogos Locais não aparece na grade';
      const alvo = plats.find(p => p.id !== 'all' && p.id !== 'local' && p.n > 0);
      if (!alvo) return 'nenhuma plataforma com jogos';
      const m2 = await abrirPlatDesk(page, alvo.id); if (m2) return m2;
      const n = await page.evaluate(`${cartas}.length`);
      if (n !== Math.min(alvo.n, 240)) return `${alvo.id} abriu ${n} jogos, o cartão dizia ${alvo.n}`;
      const m3 = await clicar(page, '#forkHub [data-rcback="platforms"]'); if (m3) return m3;
      return (await ate(page, `!!document.querySelector('#forkHub [data-rcplat="all"]')`)) ? null : 'Voltar não devolveu a grade';
    }
  },
  {
    id: 'fluxo-desk-bib-horas', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: cada plataforma mostra as horas do ano somadas das sessões gravadas; a Steam soma as sessões de PC dela',
    rodar: async (page, h) => {
      const m = await plataformasDesk(page); if (m) return m;
      // A semente não joga nada da Steam: grava 2 h num jogo da estante, com o sistema 'pc', como o app faz
      const jogo = await page.evaluate(`(() => { const g = (BS_FORK_BRIDGE.getShelves().find(s => s.id === 'pc') || { games: [] }).games.find(x => /^steam-/.test(x.id)); return g && { id: g.id, title: g.title }; })()`);
      if (!jogo) return 'nenhum jogo da Steam na estante';
      await h.app.evaluate((_e, g) => {
        const mod = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]activity\.js$/.test(m.id));
        mod.exports.mergeSessions([{ ...g, systemId: 'pc', startedAt: new Date(new Date().getFullYear(), 0, 1).getTime(), durationSec: 7200, source: 'watched' }]);
      }, jogo);
      await page.evaluate('FORK_HUB.onLibraryUpdated()');
      if (!(await ate(page, `/^2,0 h/.test((document.querySelector('#forkHub [data-rcplat="steam"] .fkdl-spine-sub') || {}).textContent.trim())`))) return 'a Steam não somou a sessão gravada como pc';
      const r = await page.evaluate(async () => {
        const jogos = Object.values(await boxshelf.fork.activityAllGames());
        const dono = g => (g.systemId === 'pc' ? String(g.id).split(/[-:]/)[0] : g.systemId);
        const soma = {};
        for (const g of jogos) { soma[dono(g)] = (soma[dono(g)] || 0) + g.yearSec; soma.all = (soma.all || 0) + g.yearSec; }
        return [...document.querySelectorAll('#forkHub .fkdl-spine[data-rcplat]')].map(e => ({
          id: e.dataset.rcplat, tela: e.querySelector('.fkdl-spine-sub').textContent.trim(),
          certo: `${FORK_DESKTOP_LIBRARY.fmtYearHours(soma[e.dataset.rcplat] || 0)} no ano`
        }));
      });
      const errado = r.filter(x => x.tela !== x.certo);
      if (errado.length) return `horas diferentes das sessões: ${JSON.stringify(errado)}`;
      return r.filter(x => !x.tela.startsWith('0 h')).length >= 2 ? null : `quase nenhuma plataforma com horas: ${JSON.stringify(r)}`;
    }
  },
  {
    id: 'fluxo-desk-bib-toda', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: Todos os jogos lista a biblioteca inteira, filtra por plataforma na gaveta e ordena',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'all')); if (m) return m;
      const total = await page.evaluate(`parseInt((document.querySelector('#forkHub [data-fkdl-tab="all"]') || {}).textContent.replace(/\\D+/g, ''), 10)`);
      // a partir de 120 jogos a grade só monta o que está na tela (console-vgrid.js): rola até o fim e conta os jogos diferentes.
      // A biblioteca da semente soma os jogos reais do PC, então o total muda de um PC para outro.
      const vistos = await page.evaluate(`(async () => {
        const ids = new Set(), sc = document.querySelector('#forkHub .rc-main');
        const junta = () => { for (const e of document.querySelectorAll('#forkHub .fkdl-grid .rc-card[data-gid]')) if (e.getClientRects().length) ids.add(e.dataset.gid); };
        const fim = Date.now() + 15000;
        junta();
        while (ids.size < ${total || 0} && Date.now() < fim) {
          if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) sc.scrollTop = 0; else sc.scrollTop += Math.round(sc.clientHeight * 0.7);
          await new Promise(r => setTimeout(r, 80));
          junta();
        }
        sc.scrollTop = 0;
        return ids.size;
      })()`);
      if (!total || vistos !== total) return `Todos os jogos mostrou ${vistos} de ${total}`;
      const g = await gavetaDesk(page); if (g) return g;
      const loc = `document.querySelector('#forkHub [data-fkdl-fgroup="platforms"][value="local"]')`;
      const n = await page.evaluate(`(() => { const c = ${loc}; const l = c && c.closest('label'); return l ? parseInt((l.querySelector('.fkdl-chk-n') || {}).textContent, 10) : null; })()`);
      if (n !== LOCAIS.length) return `filtro Jogos Locais com ${n}, esperava ${LOCAIS.length}`;
      // clique pelo DOM até o filtro valer: a gaveta redesenha quando as capas chegam
      if (!(await ate(page, `(() => { if (${cartas}.length === ${LOCAIS.length}) return true; const c = ${loc}; if (c && !c.checked) c.click(); return false; })()`, 8000))) return `filtro Jogos Locais deixou ${await page.evaluate(`${cartas}.length`)} jogos`;
      const ok = await ate(page, `(() => { const b = document.querySelector('#forkHub [data-fkdl-sort="played"]'); if (!b) return false; if (b.checked) return true; b.click(); return false; })()`, 8000);
      await page.evaluate(`(() => { const b = document.querySelector('#forkHub [data-fkdl-clear-all]'); if (b) b.click(); const c = document.querySelector('#forkHub [data-fkdl-drawer-close]'); if (c) c.click(); })()`);
      return ok ? null : 'Mais jogados não marcou';
    }
  },
  {
    // 22/12/2026: o menu só funcionava para jogo local; console e Steam falhavam calados. O shell é trocado para não abrir janela.
    id: 'fluxo-desk-abrir-pasta', tema: 'padrao', toca: [...DESK, 'renderer/fork/desktop/desktop-context-menu', 'main/fork/game-folder', 'main/fork/index.js'],
    descricao: 'Desktop: clique direito, Abrir pasta local, mostra o arquivo do jogo de console, do local e da Steam; sem pasta, o aviso aparece',
    rodar: async (page, h) => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'all')); if (m) return m;
      await h.app.evaluate(({ shell }) => {
        global.__e2ePasta = { orig: [shell.showItemInFolder, shell.openPath], aberto: [] };
        shell.showItemInFolder = p => { global.__e2ePasta.aberto.push(p); };
        shell.openPath = async p => { global.__e2ePasta.aberto.push(p); return ''; };
      });
      const abrir = async gid => {
        await h.app.evaluate(() => { global.__e2ePasta.aberto.length = 0; });
        const achou = await ate(page, `(() => { const g = document.querySelector('#forkHub .rc-main'); const c = [...document.querySelectorAll('#forkHub .rc-card[data-gid]')].find(e => e.dataset.gid === ${JSON.stringify(gid)});
          if (c) { c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 20 })); return true; }
          g.scrollTop = g.scrollTop + g.clientHeight >= g.scrollHeight - 2 ? 0 : g.scrollTop + g.clientHeight * 0.7; return false; })()`, 15000);
        if (!achou) return 'sem cartão';
        const c = await clicar(page, '.fkd-ctx-menu [data-ctx-act="folder"]'); if (c) return c;
        await page.waitForTimeout(900);
        return (await h.app.evaluate(() => global.__e2ePasta.aberto.slice())).join('|');
      };
      try {
        const alvos = await page.evaluate(`(() => { const s = BS_FORK_BRIDGE.getShelves(); const g = id => ((s.find(x => x.id === id) || {}).games || []); const st = g('pc').find(x => /^steam-\\d+$/.test(x.id)); return { sw: g('sw')[0], steam: st && st.id }; })()`);
        const sw = await abrir(alvos.sw.id);
        if (sw !== alvos.sw.file) return `console abriu "${sw}", esperava ${alvos.sw.file}`;
        const loc = await abrir(LOCAIS[1].id);
        if (!/E2E-Beta[\\/]JogoFalso\.exe$/.test(loc)) return `local abriu "${loc}"`;
        if (alvos.steam) { const s = await abrir(alvos.steam); if (!/steamapps[\\/]common[\\/][^|]+$/i.test(s)) return `Steam (${alvos.steam}) abriu "${s}"`; } // só em PC com Steam
        await h.app.evaluate(({ shell }) => { shell.openPath = async () => 'negado'; shell.showItemInFolder = () => { throw new Error('negado'); }; });
        await abrir(alvos.sw.id);
        return (await ate(page, `!!document.querySelector('.fk-bg-toast.is-err')`, 3000)) ? null : 'a falha não mostrou aviso';
      } finally {
        await h.app.evaluate(({ shell }) => { [shell.showItemInFolder, shell.openPath] = global.__e2ePasta.orig; });
      }
    }
  },
  {
    id: 'fluxo-desk-bib-locais', tema: 'padrao', toca: [...DESK, 'main/fork/local-library'],
    descricao: 'Desktop: Jogos Locais lista os três jogos da local-library.json semeada',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'local')); if (m) return m;
      const t = await page.evaluate(titulosCartas);
      const falta = nomesLocais.filter(x => !t.some(y => y.includes(x)));
      return falta.length || t.length !== LOCAIS.length ? `Jogos Locais mostrou ${JSON.stringify(t)}` : null;
    }
  },
  {
    id: 'fluxo-desk-bib-busca', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: busca da Biblioteca filtra sem acento, zera com termo sem jogo e volta ao limpar',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'all')); if (m) return m;
      const total = await page.evaluate(`${cartas}.length`);
      const busca = page.locator('#rcLibSearch');
      await busca.fill('e2e gama', { timeout: 5000 });
      const valor = await page.evaluate(`(document.getElementById('rcLibSearch') || {}).value`);
      if (valor !== 'e2e gama') return `a caixa de busca perdeu o texto digitado (ficou ${JSON.stringify(valor)}): a tela redesenhou por cima`;
      if (!(await ate(page, `${titulosCartas}.length === 1 && ${titulosCartas}[0].includes('E2E Gama')`, 10000))) return `busca E2E Gama deixou ${JSON.stringify(await page.evaluate(titulosCartas))}`;
      await busca.fill('lamina'); // o título semeado tem acento (Lâmina): a busca ignora acento e caixa
      if (!(await ate(page, `${cartas}.length >= 1 && ${titulosCartas}.every(x => /lâmina/i.test(x))`))) return `busca sem acento falhou: ${JSON.stringify(await page.evaluate(titulosCartas))}`;
      await busca.fill('zzzsemjogo');
      if (!(await ate(page, `${cartas}.length === 0`))) return 'termo sem jogo ainda mostra jogos';
      await busca.fill('');
      return (await ate(page, `${cartas}.length === ${total}`)) ? null : 'limpar a busca não devolveu a lista';
    }
  },
  {
    id: 'fluxo-desk-bib-busca-plataformas', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: a busca em Plataformas (Grade e Vitrine) e Coleções acha o jogo, abre a página dele e devolve a tela ao limpar',
    rodar: async page => {
      const m = await plataformasDesk(page); if (m) return m;
      const busca = page.locator('#rcLibSearch');
      const grade = `document.querySelectorAll('#forkHub [data-rcplat]').length > 2`;
      const achou = `${titulosCartas}.length === 1 && ${titulosCartas}[0].includes('E2E Gama')`;
      for (const v of ['grid', 'showcase']) {
        const c = await clicar(page, `[data-fkdl-pview="${v}"]`); if (c) return c;
        const antes = v === 'grid' ? grade : `!!document.querySelector('.fkdl-wrap.is-showcase')`;
        if (!(await ate(page, antes))) return `${v}: a aba Plataformas não montou`;
        await busca.click({ timeout: 5000 });
        await page.keyboard.type('e2e ', { delay: 60 });
        await page.evaluate(`FORK_LAYOUT_RECOMP_HUB.render()`); // dado chegando no meio da digitação
        await page.keyboard.type('gama', { delay: 60 });
        if (!(await ate(page, achou, 8000))) return `${v}: digitar deixou ${JSON.stringify(await page.evaluate(titulosCartas))}`;
        if (!(await page.evaluate(`document.activeElement.id === 'rcLibSearch' && document.activeElement.value === 'e2e gama'`))) return `${v}: o campo perdeu o foco ou o texto`;
        await busca.fill('');
        if (!(await ate(page, antes))) return `${v}: limpar não devolveu as plataformas`;
      }
      const tela = await page.evaluate('({ width: innerWidth, height: innerHeight })');
      for (const w of [1280, 1366, 1920]) {
        await page.setViewportSize({ width: w, height: w === 1920 ? 1080 : 720 });
        await page.waitForTimeout(300);
        const r = await page.evaluate(`(() => { const b = document.querySelector('.fkdl-tabs-bar').getBoundingClientRect(), i = document.querySelector('.fkdl-search-pill').getBoundingClientRect(), n = document.querySelector('.fkdl-tabs'); return { dentro: i.width >= 140 && i.right <= b.right + 1, abas: n.scrollWidth - n.clientWidth }; })()`);
        if (!r.dentro || r.abas > 1) return `${w}px: a barra não cabe ${JSON.stringify(r)}`;
      }
      await page.setViewportSize(tela);
      const g = await clicar(page, '[data-fkdl-pview="grid"]'); if (g) return g;
      const co = await clicar(page, '[data-fkdl-tab="collections"]'); if (co) return co;
      await busca.fill('lamina');
      if (!(await ate(page, `${cartas}.length >= 1 && ${titulosCartas}.every(x => /lâmina/i.test(x))`, 8000))) return 'Coleções: a busca não trouxe jogos';
      await page.locator('#forkHub .rc-card').first().click({ timeout: 5000 });
      if (!(await ate(page, `!!document.querySelector('.fkd-game')`, 8000))) return 'o jogo achado não abriu a página';
      await page.evaluate(`document.querySelector('.fkd-back').click()`);
      return null;
    }
  },
  {
    id: 'fluxo-desk-bib-favorito', tema: 'padrao', toca: [...DESK, 'renderer/fork/desktop/desktop-game'],
    descricao: 'Desktop: a estrela da página do jogo marca e desmarca o favorito',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'local')); if (m) return m;
      await page.locator(`#forkHub .rc-card[data-gid="${LOCAIS[1].id}"]`).first().click({ timeout: 5000 });
      try { await page.locator('[data-dg="fav"]').filter({ visible: true }).first().waitFor({ timeout: 8000 }); } catch { return 'página do jogo sem a estrela'; }
      const r = await alternarFav(page, LOCAIS[1].id);
      await page.evaluate(`document.querySelector('.fkd-back') && document.querySelector('.fkd-back').click()`);
      return r;
    }
  },
  {
    id: 'fluxo-console-bib-plataformas', tema: 'console', toca: CON,
    descricao: 'Console: Plataformas lista Jogos Locais e abre a grade com os três jogos semeados',
    rodar: async page => {
      const m = await bibConsole(page, /^(Plataformas|Platforms)/); if (m) return m;
      if (!(await ate(page, `document.querySelectorAll('[data-plat]').length >= 3`))) return 'menos de 3 plataformas';
      try { await page.locator('[data-plat="local"]').first().click({ timeout: 5000 }); } catch { return 'Jogos Locais não aparece em Plataformas'; }
      if (!(await ate(page, `${tiles}.length === ${LOCAIS.length}`))) return `Jogos Locais abriu ${JSON.stringify(await page.evaluate(nomesTiles))}`;
      const t = await page.evaluate(nomesTiles);
      const falta = nomesLocais.filter(x => !t.includes(x));
      return falta.length ? `faltou ${falta.join(', ')}` : null;
    }
  },
  {
    id: 'fluxo-console-bib-todos', tema: 'console', toca: CON,
    descricao: 'Console: Todos os jogos mostra a biblioteca inteira, Jogos Locais incluídos',
    rodar: async page => {
      const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
      if (!(await ate(page, `FORK_CONSOLE_LIBRARY.getTab() === 'all' && ${tiles}.length > ${LOCAIS.length}`))) return `Todos os jogos com ${await page.evaluate(`${tiles}.length`)} jogos`;
      // a grade pode ser virtual: confere pelos dados da estante em vez de contar o DOM
      const temLocal = await page.evaluate(`(BS_FORK_BRIDGE.getShelves() || []).some(s => s.id === 'local' && s.games.length === ${LOCAIS.length})`);
      return temLocal ? null : 'a estante local não chegou com os jogos semeados';
    }
  },
  {
    id: 'fluxo-console-bib-favoritos', tema: 'console', toca: CON,
    descricao: 'Console: Favoritos mostra exatamente os favoritos do config',
    rodar: async page => {
      const m = await bibConsole(page, /^(Favoritos|Favorites)/); if (m) return m;
      const favs = await page.evaluate(`(((BS_FORK_BRIDGE.getConfig() || {}).ui || {}).favorites || []).length`);
      if (!favs) return 'a semente não trouxe favoritos';
      return (await ate(page, `FORK_CONSOLE_LIBRARY.getTab() === 'favorites' && ${tiles}.length === ${favs}`)) ? null : `Favoritos com ${await page.evaluate(`${tiles}.length`)} jogos, config tem ${favs}`;
    }
  },
  {
    id: 'fluxo-console-bib-favorito', tema: 'console', toca: [...CON, 'renderer/fork/desktop/desktop-game'],
    descricao: 'Console: a estrela da página do jogo marca e desmarca o favorito',
    rodar: async page => {
      const m = await bibConsole(page, /^(Plataformas|Platforms)/); if (m) return m;
      try { await page.locator('[data-plat="local"]').first().click({ timeout: 5000 }); } catch { return 'Jogos Locais não aparece em Plataformas'; }
      try { await page.locator('.fkl-tile', { hasText: LOCAIS[2].title }).first().click({ timeout: 5000 }); } catch { return `não achei ${LOCAIS[2].title}`; }
      try { await estrela(page, 'console').waitFor({ timeout: 8000 }); } catch { return 'página do jogo sem Favoritar'; }
      const r = await alternarFav(page, LOCAIS[2].id, 'console');
      await page.keyboard.press('Escape');
      return r;
    }
  },
  {
    id: 'fluxo-desk-varredura', tema: 'padrao', toca: [...DESK, ...VAR],
    descricao: 'Desktop: Varrer agora mostra o aviso, a janela com o andamento, o resultado e o histórico com o saldo; jogo novo de pasta só entra se a pessoa escolher',
    rodar: async (page, h) => (await plataformasDesk(page)) || (await varredura(page, h, 'padrao', '#forkHub [data-rc-rescan]')) || frequencia(page, 'padrao')
  },
  {
    id: 'fluxo-console-varredura', tema: 'console', toca: [...CON, ...VAR],
    descricao: 'Console: Varrer agora mostra o aviso, a janela com o andamento, o resultado e o histórico com o saldo; jogo novo de pasta só entra se a pessoa escolher',
    rodar: async (page, h) => (await bibConsole(page, /^(Plataformas|Platforms)/)) || (await varredura(page, h, 'console', '[data-lib-rescan]')) || frequencia(page, 'console')
  },
  {
    id: 'fluxo-desk-jogos-novos', tema: 'padrao', toca: ['renderer/fork/local/', 'renderer/fork/fork.css', 'main/fork/local-library'],
    descricao: 'Desktop: o aviso de jogos novos abre a lista pronta, com os botões espaçados em três tamanhos; a busca de fundo não desfaz as marcas e Importar leva só o marcado',
    rodar: (page, h) => jogosNovos(page, h, 'padrao')
  },
  {
    id: 'fluxo-console-jogos-novos', tema: 'console', toca: ['renderer/fork/local/', 'renderer/fork/fork.css', 'main/fork/local-library'],
    descricao: 'Console: o aviso de jogos novos abre a lista pronta, com os botões espaçados em três tamanhos; a busca de fundo não desfaz as marcas e Importar leva só o marcado',
    rodar: (page, h) => jogosNovos(page, h, 'console')
  },
];
