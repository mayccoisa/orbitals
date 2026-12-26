// Fan Games e botão Atualizar na página do jogo, nos dois modos: move um jogo local para a prateleira Fan Games pelo menu
// de opções, vincula um atualizador .bat numa pasta com espaço, parêntese e &, aperta Atualizar e confere que o .bat rodou
// de verdade. Depois confere o botão de uma recompilação com versão nova: aparece, cabe na tela e o controle chega nele.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ate, clicar, inicio } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';
import { LOCAIS } from './semente-local.mjs';

const JOGO = LOCAIS[2];
const PRINTS = process.env.ATUALIZAR_PRINTS || '';
const jogo = `(BS_FORK_BRIDGE.getShelves() || []).flatMap(s => (s.games || []).map(g => ({ s: s.id, g }))).filter(x => x.g.id === '${JOGO.id}')`;
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.screenshot({ path: path.join(PRINTS, nome + '.png') }); } };

export async function abrirJogo(page, con, plat = 'local') {
  if (con) {
    for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg')`)); i++) { await page.keyboard.press('Escape'); await ate(page, `!document.querySelector('.fkg')`, 1500); }
    const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
    try { await page.locator('.fkl-tile', { hasText: JOGO.title }).filter({ visible: true }).first().click({ timeout: 5000 }); } catch { return `não achei ${JOGO.title} em Todos os jogos`; }
    return (await ate(page, `!!document.querySelector('.fkg [data-play]')`, 5000)) ? null : 'a página do jogo do Console não abriu';
  }
  const m = await inicio(page, 'recomp-hub'); if (m) return m;
  if (!(await ate(page, `(() => { const c = document.querySelector('#forkHub [data-gid="${JOGO.id}"]'); if (c) { c.click(); return true; } const a = document.querySelector('#forkHub [data-rcplat="${plat}"]'); if (a) { a.click(); return false; } const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]') || document.querySelector('[data-nav="platforms"]'); if (b) b.click(); return false; })()`, 8000))) return `não achei ${JOGO.title} na Biblioteca`;
  return (await ate(page, `!!document.querySelector('.fkd-game [data-dg="play"]')`, 5000)) ? null : 'a página do jogo do Desktop não abriu';
}
// o menu inteiro tem de ser alcançável: com seta até a última linha, e ela inteira dentro da tela (a do Ally é 1280x720)
async function menuCabe(page) {
  const tela = await page.evaluate('({ width: innerWidth, height: innerHeight })');
  await page.setViewportSize({ width: 1280, height: 720 });
  let m = await clicar(page, '.fkg [data-gmenu]'); if (m) return m;
  await page.waitForTimeout(500);
  const n = await page.evaluate(`document.querySelectorAll('.fkgm-oi').length`);
  for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(90); }
  await page.waitForTimeout(350);
  await print(page, 'console-menu-1280');
  m = await page.evaluate(`(() => { const l = [...document.querySelectorAll('.fkgm-oi')].pop(), r = l.getBoundingClientRect(), f = document.querySelector('.fkgm-foot').getBoundingClientRect();
    if (!l.classList.contains('fx-focus')) return 'a seta não chegou na última opção do menu';
    return r.top < 0 || r.bottom > f.top + 1 ? 'a última opção do menu ficou fora da tela: ' + JSON.stringify({ topo: Math.round(r.top), base: Math.round(r.bottom), rodape: Math.round(f.top), alt: innerHeight }) : null; })()`);
  await page.setViewportSize(tela);
  await fechar(page);
  return m;
}
async function menu(page, con, texto) {
  const m = await clicar(page, con ? '.fkg [data-gmenu]' : '.fkd-game [data-dg="more"]'); if (m) return m;
  await page.waitForTimeout(400);
  try { await page.locator(con ? '.fkgm button' : '.fkd-menu-back button', { hasText: texto }).filter({ visible: true }).first().click({ timeout: 5000 }); } catch { return `o menu não tem "${texto}": ${await page.evaluate(`JSON.stringify([...document.querySelectorAll('.fkgm button, .fkd-menu-back button')].map(b => b.textContent.trim().slice(0, 40)))`)}`; }
  return null;
}
const fechar = async page => { for (let i = 0; i < 2; i++) { if (!(await page.evaluate(`!!document.querySelector('.fkgm, .fkd-menu-back')`))) break; await page.keyboard.press('Escape'); await page.waitForTimeout(300); } };
// o botão aparece, inteiro na tela e sem cobrir o vizinho
const cabe = sel => `(() => { const b = [...document.querySelectorAll('${sel}')].filter(e => e.getClientRects().length)[0]; if (!b) return 'o botão Atualizar não apareceu';
  const r = b.getBoundingClientRect(), fila = [...b.parentElement.children].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
  if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) return 'o botão Atualizar saiu da tela';
  if (Math.max(...fila.map(x => x.top)) - Math.min(...fila.map(x => x.top)) > 4) return 'os botões da página do jogo quebraram em mais de uma linha';
  if (fila.some(x => x.height > 90) || fila[0].width < 120) return 'botão espremido: ' + JSON.stringify(fila.map(x => [Math.round(x.width), Math.round(x.height)]));
  if (b.scrollWidth > b.clientWidth + 1) return 'texto do botão Atualizar cortado';
  for (let i = 1; i < fila.length; i++) if (fila[i].left < fila[i - 1].right - 1 && Math.abs(fila[i].top - fila[i - 1].top) < 4) return 'botões da página do jogo se cobrem';
  return null; })()`;

async function rodar(page, app, con) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-atualizador-')), 'Jogo (Fan) & cia');
  const bat = path.join(dir, 'Atualizar.bat'), prova = path.join(dir, 'rodou.txt'), m0 = con ? 'console' : 'desktop';
  fs.mkdirSync(dir); fs.writeFileSync(bat, '@>"%~dp0rodou.txt" echo ok\r\n@exit\r\n');
  await app.evaluate(({ dialog }, f) => { globalThis.__dlg = dialog.showOpenDialog; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, bat);
  try {
    let m = (await abrirJogo(page, con)) || (await menu(page, con, 'Selecionar arquivo de atualização')); if (m) return m;
    if (!(await ate(page, `${jogo}.some(x => x.g.hasUpdater)`, 6000))) return 'o atualizador não ficou vinculado';
    await fechar(page);
    if (con) { m = await menuCabe(page); if (m) return m; }
    m = await menu(page, con, 'Mover para Fan Games'); if (m) return m;
    if (!(await ate(page, `(l => l.length === 1 && l[0].s === 'fangames')(${jogo})`, 6000))) return `o jogo não foi (só) para Fan Games: ${await page.evaluate(`JSON.stringify(${jogo}.map(x => x.s))`)}`;
    await fechar(page);
    m = await abrirJogo(page, con, 'fangames'); if (m) return m;
    const btn = con ? '.fkg [data-local-updater]' : '.fkd-game [data-dg="local-updater"]';
    m = await page.evaluate(cabe(btn)); if (m) return m;
    m = await clicar(page, btn); if (m) return m;
    for (let i = 0; i < 40 && !fs.existsSync(prova); i++) await page.waitForTimeout(250);
    if (!fs.existsSync(prova)) return 'o atualizador .bat não rodou';
    if (!(await ate(page, `/\\d{2}\\/\\d{2}\\/\\d{4}/.test((document.querySelector('${btn}') || {}).textContent || '')`, 6000))) return 'a data da última atualização não apareceu no botão';
    m = await page.evaluate(cabe(btn)); if (m) return m;
    await print(page, `fangames-${m0}`);
    // recompilação com versão nova: mesmo lugar
    await page.waitForTimeout(2500); // a biblioteca se refaz depois do atualizador: espera antes de mexer no jogo
    await page.evaluate(`${jogo}.forEach(x => { x.g.hasUpdater = false; x.g.recomp = { update: true, latest: 'v1.2.0', version: 'v1.1.0', manual: false }; })`);
    m = await abrirJogo(page, con, 'fangames'); if (m) return m;
    const rc = con ? '.fkg [data-recomp-update]' : '.fkd-game [data-recomp-update]';
    m = await page.evaluate(cabe(rc)); if (m) return m;
    if (con) {
      await page.evaluate(`document.querySelector('.fkg [data-play]').focus()`); await page.keyboard.press('ArrowRight');
      if (!(await ate(page, `!!document.querySelector('.fkg [data-recomp-update].fx-focus')`, 2000))) return 'a seta para o lado não chegou no Atualizar';
    }
    await print(page, `recomp-${m0}`);
    return null;
  } finally {
    await app.evaluate(({ dialog }) => { dialog.showOpenDialog = globalThis.__dlg; });
    await fechar(page);
    await page.evaluate(`(async () => { ${jogo}.forEach(x => { delete x.g.recomp; }); await boxshelf.fork.localClearUpdater('${JOGO.id}'); await boxshelf.fork.localSetPlatform('${JOGO.id}', 'local'); })()`);
    fs.rmSync(path.dirname(dir), { recursive: true, force: true });
  }
}

const TOCA = ['main/fork/local-library', 'main/fork/recomp-updater', 'renderer/fork/recomp/recomp-ui', 'main.js'];
export const FLUXOS_ATUALIZAR = [
  { id: 'fluxo-console-atualizar-jogo', janela: true /* o .bat abre janela */, tema: 'console', titulo: 'Fan Games e botão Atualizar na página do jogo (Console)', toca: [...TOCA, 'renderer/fork/theme/console-game'], rodar: (page, h) => rodar(page, h.app, true) },
  { id: 'fluxo-desk-atualizar-jogo', janela: true, tema: 'padrao', titulo: 'Fan Games e botão Atualizar na página do jogo (Desktop)', toca: [...TOCA, 'renderer/fork/desktop/desktop-game'], rodar: (page, h) => rodar(page, h.app, false) }
];
