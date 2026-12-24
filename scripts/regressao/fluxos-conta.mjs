// Tela Nuvem, conquistas (nível de caçador, troféus e detalhe) e janela de novidades, nos dois modos (v1.39.0).
// A nuvem é falsa: o canal fork:cloudStorage:get responde com dados montados aqui e volta ao de verdade no fim,
// então nenhuma conta é lida. As conquistas são as da semente e as novidades são as do CHANGELOG do próprio app.
import path from 'node:path';
import { ate, inicio, nav, clicar } from './fluxos.mjs';

const CANAL = 'fork:cloudStorage:get';
const foto = async (page, h, n) => { if (h.telas) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(h.telas, `${n}.png`) }); } };

// O Map de handlers do ipcMain guarda o de verdade, para devolver no fim.
const nuvemFalsa = (app, titulo) => app.evaluate(({ ipcMain }, [canal, jogo]) => {
  const mapa = ipcMain._invokeHandlers;
  if (!mapa || !mapa.get(canal)) return 'o canal da nuvem não está registrado';
  global.__e2eNuvem = { orig: mapa.get(canal), pedidos: 0 };
  const at = Date.UTC(2026, 11, 20, 12), PC = { name: 'PC Falso', here: true, at }, ALLY = { name: 'Portátil Falso', here: false, at: at + 864e5 };
  const data = { account: true,
    saves: { bytes: 3 * 1048576, error: '', onlyHere: false, truncated: false, items: [
      { title: jogo, files: 3, bytes: 2 * 1048576, at, devices: [ALLY, PC], memoryCard: false },
      { title: 'Só Na Nuvem Falso', files: 1, bytes: 1048576, at, devices: [ALLY], memoryCard: false }] },
    mods: { used: 512 * 1048576, limit: 1024 * 1048576, error: '', items: [{ title: jogo, mods: 2, bytes: 512 * 1048576, at, devices: [PC] }] } };
  ipcMain.removeHandler(canal);
  ipcMain.handle(canal, () => { global.__e2eNuvem.pedidos++; return { ok: true, data }; });
  return null;
}, [CANAL, titulo]);
const nuvemReal = app => app.evaluate(({ ipcMain }, canal) => {
  if (!global.__e2eNuvem) return;
  ipcMain.removeHandler(canal);
  ipcMain._invokeHandlers.set(canal, global.__e2eNuvem.orig);
  delete global.__e2eNuvem;
}, CANAL);

async function consolePronto(page) {
  if (!(await ate(page, `!!(window.FORK_CONSOLE && document.querySelector('#forkHub.fkc-root'))`, 8000))) return 'o Console não abriu';
  await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); })()`);
  return null;
}

async function nuvem(page, h, con) {
  let m = con ? await consolePronto(page) : await inicio(page, 'recomp-hub'); if (m) return m;
  const titulo = await page.evaluate(`(BS_FORK_BRIDGE.getShelves() || []).filter(s => !s.isVirtualAll && s.id !== 'home').flatMap(s => s.games || []).map(g => g.title).find(t => /^E2E/.test(t)) || ''`);
  if (!titulo) return 'a semente não tem o jogo E2E';
  try {
    m = await nuvemFalsa(h.app, titulo); if (m) return m;
    if (con) await page.evaluate(`FORK_CONSOLE.openProfile('cloud')`); else { m = await nav(page, 'cloud'); if (m) return m; }
    if (!(await ate(page, `document.querySelectorAll('.fknv .fknv-row').length === 2`, 8000))) return 'a lista de saves não mostrou os dois jogos';
    const tela = await page.evaluate(`(() => { const s = document.querySelector('.fknv'); return { txt: s.innerText, estilo: getComputedStyle(s.querySelector('.fknv-cards')).display, sobra: document.documentElement.scrollWidth - innerWidth,
      abre: [...s.querySelectorAll('.fknv-row')].map(r => r.tagName) }; })()`);
    if (!/PC Falso \(este aparelho\)/.test(tela.txt) || !/Portátil Falso/.test(tela.txt)) return 'a linha não diz em quais aparelhos o save está';
    if (tela.estilo === 'block' || tela.sobra > 0) return `a tela Nuvem saiu sem o estilo dela ou passa da largura: ${JSON.stringify([tela.estilo, tela.sobra])}`;
    if (tela.abre.join() !== 'BUTTON,DIV') return `só o jogo que está na biblioteca pode abrir: ${tela.abre}`;
    await foto(page, h, `nuvem-${con ? 'console' : 'padrao'}`);
    // busca por aparelho e por nome, sem acento
    await page.locator('[data-cst-search]').fill('so na nuvem');
    if (!(await ate(page, `document.querySelectorAll('.fknv-row').length === 1`, 3000))) return 'a busca não filtrou pelo nome';
    await page.locator('[data-cst-search]').fill('');
    if (!(await ate(page, `document.querySelectorAll('.fknv-row').length === 2`, 3000))) return 'limpar a busca não devolveu a lista';
    // mods, com a barra do espaço usado na metade
    m = await clicar(page, '[data-cst-view="mods"]'); if (m) return m;
    if (!(await ate(page, `document.querySelectorAll('.fknv-row').length === 1 && document.querySelector('.fknv-bar').getAttribute('aria-valuenow') === '50'`, 3000))) return 'a aba Mods não mostrou o mod e o espaço usado';
    const antes = await h.app.evaluate(() => global.__e2eNuvem.pedidos);
    m = await clicar(page, '[data-cst-refresh]'); if (m) return m;
    for (let i = 0; i < 20 && (await h.app.evaluate(() => global.__e2eNuvem.pedidos)) === antes; i++) await h.sleep(100);
    if ((await h.app.evaluate(() => global.__e2eNuvem.pedidos)) !== antes + 1) return 'Atualizar não leu a nuvem de novo';
    if (!(await ate(page, `!document.querySelector('.fknv-refresh.is-busy') && !!document.querySelector('button.fknv-row')`, 3000))) return 'a lista não voltou depois de Atualizar';
    m = await clicar(page, 'button.fknv-row'); if (m) return m;
    return (await ate(page, `!!document.querySelector('${con ? '.fkg' : '.fkd-game'}') && document.body.innerText.includes(${JSON.stringify(titulo)})`, 5000)) ? null : 'clicar no jogo não abriu a página dele';
  } finally {
    await nuvemReal(h.app);
    await page.evaluate(`(() => { if (window.FORK_CONSOLE_GAME && FORK_CONSOLE_GAME.isOpen()) FORK_CONSOLE_GAME.close(); })()`);
  }
}

async function conquistas(page, h, con) {
  let m = con ? await consolePronto(page) : await inicio(page, 'recomp-hub'); if (m) return m;
  if (con) await page.evaluate(`FORK_CONSOLE.openProfile('achievements')`); else { m = await nav(page, 'achievements'); if (m) return m; }
  if (!(await ate(page, `!!document.querySelector('.fkt-level') && document.querySelectorAll('.fkt-card').length === 4`, 8000))) return 'sem o nível de caçador e os quatro troféus: ' + await page.evaluate(`JSON.stringify([!!document.querySelector('.fkt-level'), document.querySelectorAll('.fkt-card').length])`);
  const n = await page.evaluate(`(() => { const r = document.querySelector('.fkt-level').getBoundingClientRect(), c = [...document.querySelectorAll('.fkt-cup')].map(x => x.getBoundingClientRect().height);
    return { nivel: Number(document.querySelector('.fkt-badge b').textContent), larg: r.width, taca: Math.max(...c), alto: innerHeight }; })()`);
  if (!(n.nivel >= 1) || n.larg < 120 || n.taca < 12 || n.taca > n.alto / 3) return `nível ou troféu fora de tamanho: ${JSON.stringify(n)}`;
  await foto(page, h, `conquistas-${con ? 'console' : 'padrao'}`);
  // o detalhe: abre pela lista do jogo, anda para a próxima, mostra a ajuda só na bloqueada e fecha uma camada só
  m = await clicar(page, con ? '.fka-row[data-ach-i]' : '.oa-game'); if (m) return m;
  const linha = con ? '.fkg-ach' : '[data-ach-row]'; // no Console o jogo da biblioteca abre na página dele
  if (!(await ate(page, `document.querySelectorAll('${linha}').length > 1`, 6000))) return 'a lista de conquistas do jogo não abriu';
  m = await clicar(page, `${linha}.is-unlocked`); if (m) return m;
  const D = `document.querySelector('#fkAchDetail')`;
  if (!(await ate(page, `!!${D} && !!${D}.querySelector('h2')`, 3000))) return 'clicar na conquista não abriu o detalhe';
  const nome = await page.evaluate(`${D}.querySelector('h2').textContent`);
  if (!(await page.evaluate(`/Desbloqueada/.test(${D}.innerText) && /Conquistada em/.test(${D}.innerText) && !${D}.querySelector('[data-ad="help"]')`))) return 'o detalhe da desbloqueada não diz quando saiu';
  await foto(page, h, `conquista-detalhe-${con ? 'console' : 'padrao'}`);
  m = await clicar(page, '#fkAchDetail [data-ad="next"]'); if (m) return m;
  if ((await page.evaluate(`${D}.querySelector('h2').textContent`)) === nome) return 'a seta não foi para a próxima conquista';
  let ajuda = false;
  for (let i = 0; i < 24 && !ajuda; i++) { ajuda = await page.evaluate(`/Bloqueada/.test(${D}.innerText) && !!${D}.querySelector('[data-ad="help"]')`); if (!ajuda) await page.evaluate(`${D}.querySelector('[data-ad="next"]').click()`); }
  if (!ajuda) return 'nenhuma bloqueada mostrou Buscar ajuda';
  await page.keyboard.press('Escape');
  if (!(await ate(page, `!${D}`, 3000))) return 'B não fechou o detalhe';
  return (await page.evaluate(`document.querySelectorAll('${linha}').length > 1`)) ? null : 'B fechou também a lista de baixo';
}

async function novidades(page, h, con) {
  const m = con ? await consolePronto(page) : await inicio(page, 'recomp-hub'); if (m) return m;
  const ver = await page.evaluate(`boxshelf.fork.updaterChangelog().then(c => ((c && c.entries || []).find(e => (e.sections || []).length) || {}).version || '')`);
  if (!ver) return 'o CHANGELOG não tem nenhuma versão com notas';
  await page.evaluate(`FORK_UPDATER.showReleaseNotes(${JSON.stringify(ver)})`);
  const T = `FORK_MODAL.top()`;
  if (!(await ate(page, `!!${T} && !!${T}.querySelector('.fk-rn-item')`, 5000))) return `as novidades da ${ver} não abriram`;
  const mede = `(() => { const b = ${T}, i = b.querySelector('.fk-rn-ico svg'), mais = b.querySelector('.fk-rn-more'), c = b.querySelector('.fk-modal').getBoundingClientRect(), t = b.querySelector('.fk-rn-title');
    return { icone: i ? Math.round(i.getBoundingClientRect().height) : 0, titulo: !!(t && t.textContent.trim()), mais: mais ? getComputedStyle(mais).display : 'sem', cabe: c.top >= 0 && c.bottom <= innerHeight + 1 && c.right <= innerWidth + 1 }; })()`;
  const r = await page.evaluate(mede);
  if (!r.titulo || r.icone < 10 || r.icone > 48 || !r.cabe) return `janela de novidades fora do padrão: ${JSON.stringify(r)}`;
  await foto(page, h, `novidades-${con ? 'console' : 'padrao'}`);
  if (r.mais !== 'sem') {
    if (r.mais !== 'none') return 'o texto inteiro aparece sem pedir Ver detalhes';
    const c = await clicar(page, '[data-upd="details"]'); if (c) return c;
    if ((await page.evaluate(mede)).mais === 'none') return 'Ver detalhes não mostrou a explicação inteira';
  }
  await page.keyboard.press('Escape');
  return (await ate(page, `!${T}`, 3000)) ? null : 'B não fechou as novidades';
}

const T_NUVEM = ['renderer/fork/cloud/cloud-storage', 'main/fork/cloud-storage', 'renderer/fork/layouts/recomp-hub', 'renderer/fork/theme/console.js'];
const T_CONQ = ['renderer/fork/achievements/', 'renderer/fork/theme/console-achievements', 'main/fork/achievements'];
const T_NOTAS = ['renderer/fork/updater/', 'main/fork/auto-updater', 'CHANGELOG'];
const par = (nome, toca, texto, fn) => [
  { id: `fluxo-console-${nome}`, tema: 'console', toca, descricao: `Console: ${texto}`, rodar: (page, h) => fn(page, h, true) },
  { id: `fluxo-desk-${nome}`, tema: 'padrao', toca, descricao: `Desktop: ${texto}`, rodar: (page, h) => fn(page, h, false) }
];
export const FLUXOS_CONTA = [
  ...par('nuvem', T_NUVEM, 'a tela Nuvem mostra saves e mods por aparelho, busca, atualiza e abre a página do jogo', nuvem),
  ...par('conquista-detalhe', T_CONQ, 'Conquistas mostra o nível de caçador e os troféus; a conquista abre o detalhe, anda entre elas e B fecha só ele', conquistas),
  ...par('novidades', T_NOTAS, 'as novidades da versão abrem curtas, com ícone, e Ver detalhes mostra o texto inteiro', novidades)
];
