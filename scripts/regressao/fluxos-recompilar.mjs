// Recompilar sem abrir o RecompLauncher, nos dois modos: a escolha jogo por jogo e o arquivo que falta nas
// Configurações, o botão Recompilar na página do jogo e as duas opções no menu do jogo. O RecompLauncher falso conta como
// aberto (gancho-main.cjs) e o library.json dele não pode mudar.
import fs from 'node:fs';
import path from 'node:path';
import { ate, clicar, inicio, nav, platDesk } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';
import { RECOMP, pastaRecomp, provaRecomp } from './semente-recomp.mjs';

const PRINTS = process.env.ATUALIZAR_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.screenshot({ path: path.join(PRINTS, nome + '.png') }); } };
const escolha = id => `boxshelf.fork.recompState().then(s => (s.rebuild.find(g => g.id === '${id}') || {}).on)`;
const cabe = sel => `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find(x => x.getClientRects().length); if (!e) return 'não apareceu: ' + ${JSON.stringify(sel)};
  const r = e.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1) return 'fora da tela: ' + ${JSON.stringify(sel)};
  return e.scrollWidth > e.clientWidth + 1 ? 'texto cortado: ' + ${JSON.stringify(sel)} : null; })()`;
async function ateLido(page, expr, quero) { for (let i = 0; i < 40; i++) { if ((await page.evaluate(expr)) === quero) return true; await page.waitForTimeout(150); } return false; }

async function config(page, app, con) {
  const { pronto, falta } = RECOMP;
  if (con) {
    if (!(await ate(page, '!!(window.FORK_CONSOLE && FORK_CONSOLE.goSection)', 5000))) return 'o Console não montou';
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
    if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'library' }); })()`);
  } else { const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')) || (await clicar(page, '[data-ds-sec="library"]')); if (m) return m; }
  const linha = t => `[...document.querySelectorAll('${con ? '.fkcs-row' : '.fkds-row'}')].find(e => e.textContent.includes('${t}'))`;
  if (!(await ate(page, `!!(${linha(pronto.title)}) && !!(${linha(falta.title)})`, 8000))) return 'os jogos não estão em Recompilar depois de atualizar';
  if (con) { // o controle chega nas duas linhas
    for (let i = 0; i < 80 && !(await page.evaluate(`(${linha(falta.title)}).classList.contains('fk-pad-focus')`)); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(80); }
    if (!(await page.evaluate(`(${linha(falta.title)}).classList.contains('fk-pad-focus')`))) return 'a seta não chegou no jogo sem arquivo';
  }
  await page.waitForTimeout(600);
  const naTela = await page.evaluate(`(() => { const e = ${linha(falta.title)}; ${con ? '' : "e.scrollIntoView({ block: 'center' });"} const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && r.height > 20; })()`);
  if (!naTela) return 'a linha do jogo ficou fora da tela';
  if (!(await page.evaluate(`(${linha(falta.title)}).textContent.includes('Falta: Seu jogo original')`))) return 'a linha não diz qual arquivo falta';
  await print(page, `recompilar-config-${con ? 'console' : 'desktop'}`);
  const chave = `[data-dn-sw="recomp.${pronto.id}"]`;
  const alvo = page.locator(con ? '.fkcs-row' : '.fkds-row', { hasText: pronto.title }).first();
  for (const quero of [false, true]) {
    if (con) await alvo.click(); else await page.locator(chave).click();
    if (!(await ateLido(page, escolha(pronto.id), quero))) return `a escolha do jogo não gravou (${quero})`;
    await page.waitForTimeout(300);
  }
  await app.evaluate(({ dialog }, f) => { globalThis.__dlg = dialog.showOpenDialog; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, path.join(pastaRecomp(process.env.ORBITALS_E2E_DADOS), 'jogo.iso'));
  try {
    const l = page.locator(con ? '.fkcs-row' : '.fkds-row', { hasText: falta.title }).first();
    if (con) await l.click(); else await l.locator('button').click();
    if (!(await ate(page, `(e => !!e && !e.textContent.includes('Falta:'))(${linha(falta.title)})`, 6000))) return 'escolher o arquivo não resolveu a falta';
  } finally { await app.evaluate(({ dialog }) => { dialog.showOpenDialog = globalThis.__dlg; }); }
  return null;
}

async function abrir(page, con) {
  if (!(await ate(page, `(BS_FORK_BRIDGE.getShelves() || []).some(s => s.id === 'recomp' && s.games.length)`, 20000))) return 'a estante Recompilações não chegou';
  if (con) {
    const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
    try { await page.locator('.fkl-tile', { hasText: RECOMP.pronto.title }).filter({ visible: true }).first().click({ timeout: 15000 }); } catch { return 'não achei o jogo recompilado em Todos os jogos'; }
    return (await ate(page, `!!document.querySelector('.fkg [data-play]')`, 5000)) ? null : 'a página do jogo do Console não abriu';
  }
  const m = (await inicio(page, 'recomp-hub')) || (await platDesk(page, 'recomp')) || (await clicar(page, `#forkHub [data-gid="${RECOMP.pronto.id}"]`)); if (m) return m;
  return (await ate(page, `!!document.querySelector('.fkd-game [data-dg="play"]')`, 5000)) ? null : 'a página do jogo do Desktop não abriu';
}

async function pagina(page, con) {
  const dados = process.env.ORBITALS_E2E_DADOS, lib = path.join(pastaRecomp(dados), 'library.json'), antes = fs.readFileSync(lib, 'utf8');
  let m = await abrir(page, con); if (m) return m;
  const btn = con ? '.fkg [data-recomp-update="rebuild"]' : '.fkd-game [data-recomp-update="rebuild"]', modo = con ? 'console' : 'desktop';
  m = await page.evaluate(cabe(btn)); if (m) return m;
  if (con) {
    await page.evaluate(`document.querySelector('.fkg [data-play]').focus()`); await page.keyboard.press('ArrowRight');
    if (!(await ate(page, `!!document.querySelector('${btn}.fx-focus')`, 2000))) return 'a seta para o lado não chegou no Recompilar';
  }
  await print(page, `recompilar-pagina-${modo}`);
  m = await clicar(page, con ? '.fkg [data-gmenu]' : '.fkd-game [data-dg="more"]'); if (m) return m;
  await page.waitForTimeout(400);
  const op = a => (con ? `.fkgm [data-gm-act="${a}"]` : `.fkd-menu [data-act="${a}"]`);
  await page.evaluate(`document.querySelector('${op('recomp-auto')}')?.scrollIntoView({ block: 'nearest' })`);
  m = (await page.evaluate(cabe(op('recomp-now')))) || (await page.evaluate(cabe(op('recomp-auto')))); if (m) return m;
  await print(page, `recompilar-menu-${modo}`);
  m = await clicar(page, op('recomp-auto')); if (m) return m;
  if (!(await ateLido(page, escolha(RECOMP.pronto.id), false))) return 'a escolha pelo menu do jogo não gravou';
  for (let i = 0; i < 2 && (await page.evaluate(`!!document.querySelector('.fkgm, .fkd-menu-back')`)); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  await page.waitForTimeout(2500); // a escolha faz a biblioteca se reler e a página se redesenhar: clicar no meio cai no botão que saiu
  m = await clicar(page, btn); if (m) return m;
  for (let i = 0; i < 40 && !fs.existsSync(provaRecomp(dados)); i++) await page.waitForTimeout(250);
  if (!fs.existsSync(provaRecomp(dados))) return `o compilador não rodou: ${await page.evaluate(`(document.querySelector('${btn}') || {}).textContent || ''`)} ${await page.evaluate('boxshelf.fork.recompUpdateStatus().then(JSON.stringify)')}`;
  if (!/--game\W.*jogo\.iso/.test(fs.readFileSync(provaRecomp(dados), 'utf8'))) return 'o compilador não recebeu o arquivo original';
  if (!(await ateLido(page, `boxshelf.fork.recompState().then(s => s.rebuild.find(g => g.id === '${RECOMP.pronto.id}').stale)`, false))) return 'o jogo continuou marcado como velho';
  if (fs.readFileSync(lib, 'utf8') !== antes) return 'mexeu no library.json com o RecompLauncher aberto';
  return null;
}

const TOCA = ['main/fork/recomp-', 'renderer/fork/recomp/', 'main.js'];
export const FLUXOS_RECOMPILAR = [
  { id: 'fluxo-console-config-recomp', tema: 'console', titulo: 'Recompilar depois de atualizar, jogo por jogo, nas Configurações (Console)', toca: [...TOCA, 'renderer/fork/theme/console-settings'], rodar: (page, h) => config(page, h.app, true) },
  { id: 'fluxo-console-recompilar', tema: 'console', titulo: 'Recompilar pela página e pelo menu do jogo (Console)', toca: [...TOCA, 'renderer/fork/theme/console-game'], rodar: page => pagina(page, true) },
  { id: 'fluxo-desk-config-recomp', tema: 'padrao', titulo: 'Recompilar depois de atualizar, jogo por jogo, nas Configurações (Desktop)', toca: [...TOCA, 'renderer/fork/desktop/desktop-settings'], rodar: (page, h) => config(page, h.app, false) },
  { id: 'fluxo-desk-recompilar', tema: 'padrao', titulo: 'Recompilar pela página e pelo menu do jogo (Desktop)', toca: [...TOCA, 'renderer/fork/desktop/desktop-game'], rodar: page => pagina(page, false) }
];
