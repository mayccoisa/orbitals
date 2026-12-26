// Plataforma Web (docs/PLATAFORMA-WEB-PLAN.md): adicionar um jogo pelo endereço, vê-lo na estante Web, jogar e voltar.
// O "site" é uma página local servida pelo próprio caso, que conta o que a janela do jogo entregou a ela e se fecha sozinha.
// O que NÃO prova: controle físico, login de verdade e um jogo real da internet.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ate, inicio, platDesk } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';

const PRINTS = process.env.WEB_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(PRINTS, nome + '.png') }); } };
const JOGO = 'Órbita no Navegador';
const PAGINA = `<!doctype html><title>Outro nome</title><body style="background:#123">jogo<script>
const v = localStorage.getItem('login') || 'novo'; localStorage.setItem('login', 'entrou');
fetch('/pronto?' + new URLSearchParams({ login: v, pads: typeof navigator.getGamepads, node: typeof require + typeof process, app: typeof window.boxshelf, ua: /Electron|Orbitals/i.test(navigator.userAgent) }));
if (!location.search.includes('fica')) for (let i = 0; i < 5; i++) window.open('/popup?i=' + i, '_blank', 'titleBarStyle=hidden,frame=no,alwaysOnTop=yes,thickFrame=no,maxHeight=90,show=no,opacity=0.1,width=300,height=80');
if (location.search.includes('fica')) for (const e of ['focus', 'blur']) addEventListener(e, () => fetch('/foco?e=' + e)), setInterval(() => fetch('/pagina').catch(() => window.close()), 1000); /* o caso acabou: fecha */ else setTimeout(() => window.close(), 7000);</script>`;

// janela nova pedida por uma página hostil: tem de nascer com barra de título, no tamanho do app, e no máximo três
const POPUP = `<!doctype html><title>Entrar</title><body>login<script>setTimeout(() => fetch('/janela?' + new URLSearchParams({ barra: outerHeight - innerHeight, largura: outerWidth, altura: outerHeight, node: typeof require })), 800);</script>`;

async function site() {
  const visitas = [], foco = [], janelas = [];
  const s = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); if (u.pathname === '/foco') foco.push(u.searchParams.get('e')); if (u.pathname === '/pronto') visitas.push(Object.fromEntries(u.searchParams)); if (u.pathname === '/janela') janelas.push(Object.fromEntries(u.searchParams)); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(u.pathname === '/popup' ? POPUP : u.pathname === '/janela' || u.pathname === '/pronto' || u.pathname === '/foco' ? 'ok' : PAGINA); });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return { visitas, foco, janelas, url: `http://127.0.0.1:${s.address().port}/p/convite-secreto?lang=pt`, fechar: () => { s.closeAllConnections(); s.close(); } };
}

async function abrirJogo(page, con) {
  if (con) {
    if (!(await ate(page, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && window.FORK_NOW_PLAYING === null)`, 15000))) return 'o Console não voltou depois do jogo';
    await page.waitForTimeout(500);
    for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg, .fkc-session-layer:not([hidden])')`)); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(700); }
    const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
    try { await page.locator('.fkl-tile', { hasText: JOGO }).first().click({ timeout: 8000 }); } catch { return `não achei ${JOGO} na Biblioteca do Console`; }
    return (await ate(page, `!!document.querySelector('.fkg [data-play]')`, 5000)) ? null : 'a página do jogo não abriu no Console';
  }
  const m = (await inicio(page, 'recomp-hub')) || (await platDesk(page, 'web')); if (m) return m;
  try { await page.locator('#forkHub .rc-card', { hasText: JOGO }).first().click({ timeout: 6000 }); } catch { return `não achei ${JOGO} na estante Web do Desktop`; }
  return (await ate(page, `!!document.querySelector('[data-dg="play"]')`, 5000)) ? null : 'a página do jogo não abriu no Desktop';
}

async function jogar(page, { dados }, con) {
  const s = await site(), jogarSel = con ? '.fkg [data-play]' : '[data-dg="play"]';
  try {
    await page.evaluate(`window.FORK_LUCKY_THEME && FORK_LUCKY_THEME.deactivate()`);
    const ruim = await page.evaluate(`boxshelf.fork.webGameAdd({ url: 'file:///C:/Windows/System32/calc.exe' })`);
    if (ruim.ok) return 'aceitou um endereço que não é de site';
    const novo = await page.evaluate(`boxshelf.fork.webGameAdd(${JSON.stringify({ url: s.url, title: JOGO })})`);
    if (!novo.ok) return 'não adicionou: ' + JSON.stringify(novo);
    if (!(await ate(page, `(BS_FORK_BRIDGE.getShelves() || []).some(x => x.id === 'web' && x.games.some(g => g.id === '${novo.id}'))`, 15000))) return 'a estante Web não apareceu na Biblioteca';
    if (await page.evaluate(`JSON.stringify(BS_FORK_BRIDGE.getShelves()).includes('convite-secreto')`)) return 'o endereço do convite chegou à tela da Biblioteca';
    for (const vez of [1, 2]) {
      let m = await abrirJogo(page, con); if (m) return `vez ${vez}: ${m}`;
      if (vez === 1) { await page.waitForTimeout(700); await print(page, `${con ? 'console' : 'desktop'}-web-jogo`); }
      if (con) await page.locator(jogarSel).click(); else await page.locator(jogarSel).first().click();
      for (let i = 0; i < 60 && s.visitas.length < vez; i++) await page.waitForTimeout(250);
      if (s.visitas.length !== vez) return `vez ${vez}: o jogo não abriu`;
      if (!(await ate(page, `!!window.FORK_NOW_PLAYING || document.getElementById('app').classList.contains('launching')`, 3000))) return 'o Orbitals não percebeu que o jogo está aberto';
      if (!(await ate(page, `window.FORK_NOW_PLAYING === null && !document.getElementById('app').classList.contains('launching')`, 20000))) return 'o Orbitals não voltou quando o jogo fechou';
      await page.waitForTimeout(1200);
    }
    // o resumo da sessão sobe um pouco depois e cobriria o caso seguinte
    const resumo = `!!document.querySelector('.fkc-session-layer:not([hidden])')`;
    if (con && (await ate(page, resumo, 12000))) { await page.waitForTimeout(400); await page.keyboard.press('Escape'); if (!(await ate(page, `!(${resumo})`, 3000))) return 'B não fechou o resumo da sessão'; }
    const [a, b] = s.visitas;
    if (s.janelas.length !== 6) return `janelas novas abertas nas duas partidas: ${s.janelas.length}, o certo é 6 (três em cada)`;
    const falsa = s.janelas.find(j => +j.barra < 25 || +j.largura < 900 || +j.altura < 600 || j.node !== 'undefined');
    if (falsa) return 'a página conseguiu mudar a janela nova: ' + JSON.stringify(falsa);
    if (a.pads !== 'function' || a.node !== 'undefinedundefined' || a.app !== 'undefined' || a.ua !== 'false') return 'a página do jogo recebeu o que não devia, ou ficou sem o controle: ' + JSON.stringify(a);
    if (a.login !== 'novo' || b.login !== 'entrou') return `o login não ficou salvo entre as partidas (${a.login}, ${b.login})`;
    const log = fs.readdirSync(path.join(dados), { recursive: true }).filter(f => /\.log$/.test(String(f))).map(f => { try { return fs.readFileSync(path.join(dados, String(f)), 'utf8'); } catch { return ''; } }).join('');
    if (log.includes('convite-secreto')) return 'o endereço do convite foi para o log';
    if (!(await page.evaluate(`boxshelf.fork.webGameRemove('${novo.id}')`)).ok) return 'não removeu';
    return (await ate(page, `!(BS_FORK_BRIDGE.getShelves() || []).some(x => x.id === 'web')`, 15000)) ? null : 'a estante Web vazia continuou na Biblioteca';
  } finally { s.fechar(); }
}

// ---- Guia por cima do jogo Web: abre, B devolve o foco ao jogo, e Sair do jogo fecha só o jogo ----
async function guiaNoJogo(page, { app }) {
  const s = await site(), espera = async (f, ms) => { for (let i = 0; i < ms / 200; i++) { if (await f()) return true; await page.waitForTimeout(200); } return false; };
  const guia = () => app.windows().find(w => /home\.html/.test(w.url()));
  const abrir = async () => {
    await app.evaluate(() => { global.__e2eDeps.toggleGuide(); }); // o mesmo caminho do atalho e do botão do Ally
    return (await espera(guia, 8000)) && ate(guia(), `document.body.innerText.toLowerCase().includes('${JOGO.toLowerCase()}')`, 6000);
  };
  try {
    const novo = await page.evaluate(`boxshelf.fork.webGameAdd(${JSON.stringify({ url: s.url + '&fica=1', title: JOGO })})`);
    if (!novo.ok) return 'não adicionou';
    if (!(await ate(page, `(BS_FORK_BRIDGE.getShelves() || []).some(x => x.id === 'web')`, 15000))) return 'a estante Web não apareceu';
    const m = await abrirJogo(page, true); if (m) return m;
    await page.locator('.fkg [data-play]').click();
    if (!(await espera(() => s.visitas.length, 15000))) return 'o jogo não abriu';
    await page.waitForTimeout(1500);
    if (!(await abrir())) return 'o Guia não abriu por cima do jogo Web: ' + (guia() ? (await guia().evaluate(`document.body.innerText`)).slice(0, 200) : 'sem janela');
    await page.waitForTimeout(500);
    if (PRINTS) await guia().screenshot({ path: path.join(PRINTS, 'console-web-guia.png') });
    await guia().keyboard.press('Escape');
    if (!(await ate(page, `!BS_FORK_BRIDGE.isGuideBlocked()`, 5000))) return 'B não fechou o Guia';
    if (!(await espera(() => s.foco.at(-1) === 'focus', 5000))) return 'o jogo não voltou a receber as teclas depois do Guia: ' + s.foco;
    if (!(await page.evaluate(`!!window.FORK_NOW_PLAYING`))) return 'fechar o Guia derrubou o jogo';
    if (!(await abrir())) return 'o Guia não abriu pela segunda vez';
    await page.waitForTimeout(500);
    const g = guia();
    for (let i = 0; i < 30 && !/Sair do jogo|Fechar jogo/.test(await g.evaluate(`document.querySelector('.g-item.sel')?.innerText || ''`)); i++) { await g.keyboard.press('ArrowDown'); await page.waitForTimeout(90); }
    await g.keyboard.down('Enter'); await page.waitForTimeout(1800); if (guia()) await g.keyboard.up('Enter').catch(() => {}); // é de segurar
    if (!(await ate(page, `window.FORK_NOW_PLAYING === null`, 15000))) return 'Sair do jogo pelo Guia não fechou o jogo Web';
    await page.waitForTimeout(1000);
    if (!(await page.evaluate(`FORK_CONSOLE.isMounted()`))) return 'o Orbitals não voltou à tela depois de fechar o jogo';
    await page.evaluate(`boxshelf.fork.webGameRemove('${novo.id}')`);
    return null;
  } finally { s.fechar(); }
}

// ---- a pessoa adiciona, renomeia, troca o endereço e remove só pelas telas ----
const naLista = (page, titulo) => page.evaluate(`(((BS_FORK_BRIDGE.getShelves() || []).find(x => x.id === 'web') || {}).games || []).filter(g => g.title === ${JSON.stringify(titulo)}).map(g => g.id)[0] || ''`);
const esperaNaLista = async (page, titulo) => { for (let i = 0; i < 40; i++) { const id = await naLista(page, titulo); if (id) return id; await page.waitForTimeout(250); } return ''; };
const toque = (page, sel) => page.locator(sel).filter({ visible: true }).first().click({ timeout: 6000 }).then(() => null, () => `não achei ${sel}`);
const semCofre = page => page.evaluate(`(() => { const v = [...document.querySelectorAll('[data-gtab], [data-dtab]')].filter(e => e.getClientRects().length).map(e => e.dataset.gtab || e.dataset.dtab); return v.length && !v.includes('saves') && !v.includes('mods') ? '' : 'abas erradas: ' + v; })()`);
const vazou = page => page.evaluate(`document.body.innerHTML.includes('convite-secreto')`);

async function gerenciarDesk(page) {
  let m = (await inicio(page, 'recomp-hub')) || (await platDesk(page, 'web')); if (m) return m;
  await page.waitForTimeout(500);
  await print(page, 'desktop-web-vazia');
  m = await toque(page, '#forkHub [data-web-add]'); if (m) return 'a estante vazia não tem o botão de adicionar';
  const form = '[data-wg="form"]';
  if (!(await ate(page, `!!document.querySelector('${form}')`))) return 'a janela de adicionar não abriu';
  if (!(await ate(page, `document.activeElement === document.querySelector('[data-wg="url"]')`, 2000))) return 'o campo do endereço não ficou pronto para digitar';
  const cx = await page.evaluate(`(() => { const f = document.querySelector('${form}'), i = f.querySelector('input'); return { w: f.offsetWidth, pad: parseFloat(getComputedStyle(f).paddingLeft), alt: i.offsetHeight, sobra: f.scrollWidth - f.clientWidth }; })()`);
  if (cx.w > 560 || cx.pad < 16 || cx.alt < 36 || cx.sobra > 0) return 'a janela de adicionar ficou sem o visual do app: ' + JSON.stringify(cx);
  await page.keyboard.type('http://sem-seguranca.com'); await page.keyboard.press('Enter');
  if (!(await ate(page, `!document.querySelector('[data-wg="msg"]').hidden`, 3000))) return 'endereço ruim não mostrou o motivo';
  await print(page, 'desktop-web-erro');
  await page.locator('[data-wg="url"]').fill('desk.exemplo.com/p/convite-secreto'); await page.locator('[data-wg="name"]').fill('Jogo do Desktop');
  await print(page, 'desktop-web-adicionar');
  await toque(page, `${form} [type="submit"]`);
  const id = await esperaNaLista(page, 'Jogo do Desktop'); if (!id) return 'o jogo não entrou na Biblioteca';
  if (await page.evaluate(`!!document.querySelector('${form}')`)) return 'a janela continuou aberta depois de salvar';
  if (await vazou(page)) return 'o endereço ficou na tela';
  m = (await platDesk(page, 'web')); if (m) return m;
  await page.waitForTimeout(400); await print(page, 'desktop-web-estante');
  try { await page.locator('#forkHub .rc-card', { hasText: 'Jogo do Desktop' }).first().click({ timeout: 6000 }); } catch { return 'não achei o jogo na estante Web'; }
  if (!(await ate(page, `!!document.querySelector('[data-dg="play"]')`, 5000))) return 'a página do jogo não abriu';
  m = await semCofre(page); if (m) return m;
  await page.waitForTimeout(600); await print(page, 'desktop-web-pagina');
  const opcao = async txt => { const e = await toque(page, '[data-dg="more"]'); if (e) return e; await page.waitForTimeout(300); if (txt === 'Trocar endereço') await print(page, 'desktop-web-menu'); return page.getByText(txt, { exact: true }).filter({ visible: true }).first().click({ timeout: 5000 }).then(() => null, () => `não achei ${txt}`); };
  m = await opcao('Trocar endereço'); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('[data-wg="url"]')`, 4000))) return 'a janela de trocar não abriu';
  if (!(await page.locator('[data-wg="url"]').inputValue()).includes('desk.exemplo.com/p/convite-secreto')) return 'a janela de trocar não mostra o endereço atual';
  await page.locator('[data-wg="url"]').fill('https://novo.exemplo.com/jogar');
  await page.waitForTimeout(600); // a proteção contra clique duplo entre janelas (manager.js) ainda vale logo que a janela abre
  await toque(page, `${form} [type="submit"]`);
  let novo = ''; for (let i = 0; i < 20 && !novo.includes('novo.'); i++) { await page.waitForTimeout(200); novo = (await page.evaluate(`boxshelf.fork.webGameGet('${id}')`)).url || ''; }
  if (novo !== 'https://novo.exemplo.com/jogar') return 'o endereço não foi trocado';
  m = await opcao('Remover da Biblioteca'); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('#fkConfirm [data-cf="yes"]')`, 4000))) return 'remover não pediu confirmação';
  await page.waitForTimeout(250); await print(page, 'desktop-web-remover');
  await toque(page, '#fkConfirm [data-cf="yes"]');
  if (!(await ate(page, `!document.querySelector('.fkd-game')`, 6000))) return 'a página do jogo removido continuou aberta';
  return (await ate(page, `!(BS_FORK_BRIDGE.getShelves() || []).some(x => x.id === 'web')`, 10000)) ? null : 'o jogo removido continua na Biblioteca';
}

async function gerenciarConsole(page) {
  // o caso de jogar deixa o resumo da sessão e uma plataforma abertos: fecha e volta até as abas
  for (let i = 0; i < 6; i++) {
    const s = await page.evaluate(`document.querySelector('.fkc-session-layer:not([hidden])') ? 'resumo' : FORK_CONSOLE.getSection() !== 'library' ? 'fora' : [...document.querySelectorAll('.fkl-tab')].some(e => e.getClientRects().length) ? '' : 'plataforma'`);
    if (!s) break;
    if (s === 'fora') await page.evaluate(`FORK_CONSOLE.goSection('library')`); else await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
  }
  let m = await bibConsole(page, /^(Plataformas|Platforms)/); if (m) return m;
  await page.evaluate(`window.FORK_LUCKY_THEME && FORK_LUCKY_THEME.deactivate()`);
  m = await page.locator('.fkl-spine[data-plat="web"]').first().click({ timeout: 6000 }).then(() => null, () => 'não achei a plataforma Web vazia'); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('[data-web-add]')`, 5000))) return 'a estante vazia não tem o botão de adicionar';
  if (!(await ate(page, `!!document.querySelector('.fx-focus[data-web-add]')`, 3000))) return 'o foco não caiu no botão de adicionar';
  await print(page, 'console-web-vazia');
  await page.keyboard.press('Enter');
  const escolha = async i => { if (!(await ate(page, `!!document.querySelector('#fkConfirm [data-cfo]')`, 5000))) return 'a escolha entre colar e digitar não abriu'; await page.waitForTimeout(350); return toque(page, `#fkConfirm [data-cfo="${i}"]`); };
  if (await ate(page, `!!document.querySelector('#fkConfirm [data-cfo]')`, 5000)) await print(page, 'console-web-escolha');
  m = await escolha(0); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('#fkConsoleSettingsOsk [data-osk]')`, 6000))) return 'depois de colar não pediu o nome';
  if (!(await naLista(page, 'Colado')) && !(await esperaNaLista(page, 'Exemplo'))) return 'o endereço colado não entrou na Biblioteca';
  if (await vazou(page)) return 'o endereço colado apareceu na tela';
  await page.waitForTimeout(300); await print(page, 'console-web-nome');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Backspace');
  await page.keyboard.type('Jogo da TV'); await page.keyboard.press('Enter');
  const id = await esperaNaLista(page, 'Jogo da TV'); if (!id) return 'o nome escolhido não ficou na Biblioteca';
  await page.waitForTimeout(700); await print(page, 'console-web-estante');
  // o segundo, digitado; endereço repetido não entra duas vezes
  m = await toque(page, '[data-web-add]') || await escolha(1); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('#fkConsoleSettingsOsk [data-osk]')`, 5000))) return 'o teclado do endereço não abriu';
  if (!(await page.evaluate(`[...document.querySelectorAll('#fkConsoleSettingsOsk [data-osk-cap]')].some(e => e.textContent === '/')`))) return 'o teclado do endereço não tem a barra';
  await print(page, 'console-web-digitar');
  await page.keyboard.type('digitado.com/jogar'); await page.keyboard.press('Enter');
  if (!(await esperaNaLista(page, 'Digitado'))) return 'o endereço digitado não entrou';
  await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  m = await toque(page, '[data-web-add]') || await escolha(0); if (m) return m;
  await page.waitForTimeout(900);
  if (await page.evaluate(`!!document.querySelector('#fkConsoleSettingsOsk')`)) return 'um endereço repetido entrou de novo';
  await print(page, 'console-web-repetido');
  try { await page.locator('.fkl-tile', { hasText: 'Jogo da TV' }).first().click({ timeout: 6000 }); } catch { return 'não achei o jogo na estante'; }
  if (!(await ate(page, `!!document.querySelector('.fkg [data-play]')`, 5000))) return 'a página do jogo não abriu';
  m = await semCofre(page); if (m) return m;
  await page.waitForTimeout(700); await print(page, 'console-web-pagina');
  m = await toque(page, '.fkg [data-gmenu]'); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('[data-gm-act="web-url"]') && !document.querySelector('[data-gm-act="folder"]')`, 4000))) return 'o menu do jogo não tem as opções certas';
  await page.waitForTimeout(300); await print(page, 'console-web-menu');
  m = (await toque(page, '[data-gm-act="web-url"]')) || (await escolha(1)); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('#fkConsoleSettingsOsk [data-osk]')`, 5000))) return 'trocar endereço não abriu o teclado';
  await page.keyboard.type('trocado.com/x'); await page.keyboard.press('Enter');
  let novo = ''; for (let i = 0; i < 20 && !novo.includes('trocado'); i++) { await page.waitForTimeout(200); novo = (await page.evaluate(`boxshelf.fork.webGameGet('${id}')`)).url || ''; }
  if (novo !== 'https://trocado.com/x') return 'o endereço não foi trocado: ' + (novo ? 'ficou outro' : 'vazio');
  await page.waitForTimeout(400);
  m = await toque(page, '[data-gm-act="web-remove"]'); if (m) return m;
  if (!(await ate(page, `!!document.querySelector('#fkConfirm [data-cf="yes"]')`, 4000))) return 'remover não pediu confirmação';
  await page.waitForTimeout(300); await print(page, 'console-web-remover');
  await toque(page, '#fkConfirm [data-cf="yes"]');
  if (!(await ate(page, `!document.querySelector('.fkg')`, 6000))) return 'a página do jogo removido continuou aberta';
  if (await naLista(page, 'Jogo da TV')) { await page.waitForTimeout(3000); if (await naLista(page, 'Jogo da TV')) return 'o jogo removido continua na Biblioteca'; }
  await page.waitForTimeout(600); await print(page, 'console-web-depois');
  const pega = await page.evaluate(`[...document.querySelectorAll('.fx-focus')].some(e => e.getClientRects().length)`);
  return pega ? null : 'o controle ficou sem foco depois de remover';
}

const TELAS = ['renderer/fork/web/', 'renderer/fork/util/confirm', 'main/fork/web-games', 'main/fork/index'];
const TOCA = ['main.js', 'main/fork/index', 'main/fork/web-games', 'main/fork/web-game-host', 'main/fork/entrada', 'main/fork/platform-meta'];
export const FLUXOS_WEB = [
  { id: 'fluxo-desk-web-jogar', tema: 'padrao', toca: TOCA, descricao: 'Desktop: um jogo Web entra na estante, abre numa janela isolada, guarda o login e o Orbitals volta quando ela fecha', rodar: (p, h) => jogar(p, h, false) },
  { id: 'fluxo-console-web-jogar', tema: 'console', toca: TOCA, descricao: 'Console: um jogo Web entra na estante, abre numa janela isolada, guarda o login e o Orbitals volta quando ela fecha', rodar: (p, h) => jogar(p, h, true) },
  { id: 'fluxo-console-web-guia', tema: 'console', janela: true, // foco de verdade entre o Guia e o jogo
     toca: [...TOCA, 'main/homemenu', 'renderer/home'], descricao: 'Console: o Guia abre por cima de um jogo Web, B volta ao jogo e Sair do jogo fecha só o jogo', rodar: guiaNoJogo },
  { id: 'fluxo-desk-web-gerenciar', tema: 'padrao', toca: [...TELAS, 'renderer/fork/desktop/desktop-game', 'renderer/fork/desktop/desktop-library'], descricao: 'Desktop: adicionar um jogo Web pela estante vazia, ver o motivo de um endereço ruim, trocar o endereço e remover com confirmação', rodar: gerenciarDesk },
  { id: 'fluxo-console-web-gerenciar', tema: 'console', toca: [...TELAS, 'renderer/fork/theme/console-library', 'renderer/fork/theme/console-game', 'renderer/fork/theme/console-osk'], descricao: 'Console: colar e digitar o endereço de um jogo Web, dar o nome, não repetir, trocar o endereço e remover sem perder o foco', rodar: gerenciarConsole }
];
