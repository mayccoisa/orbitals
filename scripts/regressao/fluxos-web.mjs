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
setTimeout(() => window.close(), 7000);</script>`;

async function site() {
  const visitas = [];
  const s = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); if (u.pathname === '/pronto') visitas.push(Object.fromEntries(u.searchParams)); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(u.pathname === '/pronto' ? 'ok' : PAGINA); });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return { visitas, url: `http://127.0.0.1:${s.address().port}/p/convite-secreto?lang=pt`, fechar: () => { s.closeAllConnections(); s.close(); } };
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
    const [a, b] = s.visitas;
    if (a.pads !== 'function' || a.node !== 'undefinedundefined' || a.app !== 'undefined' || a.ua !== 'false') return 'a página do jogo recebeu o que não devia, ou ficou sem o controle: ' + JSON.stringify(a);
    if (a.login !== 'novo' || b.login !== 'entrou') return `o login não ficou salvo entre as partidas (${a.login}, ${b.login})`;
    const log = fs.readdirSync(path.join(dados), { recursive: true }).filter(f => /\.log$/.test(String(f))).map(f => { try { return fs.readFileSync(path.join(dados, String(f)), 'utf8'); } catch { return ''; } }).join('');
    if (log.includes('convite-secreto')) return 'o endereço do convite foi para o log';
    if (!(await page.evaluate(`boxshelf.fork.webGameRemove('${novo.id}')`)).ok) return 'não removeu';
    return (await ate(page, `!(BS_FORK_BRIDGE.getShelves() || []).some(x => x.id === 'web')`, 15000)) ? null : 'a estante Web vazia continuou na Biblioteca';
  } finally { s.fechar(); }
}

const TOCA = ['main.js', 'main/fork/index', 'main/fork/web-games', 'main/fork/web-game-host', 'main/fork/entrada', 'main/fork/platform-meta'];
export const FLUXOS_WEB = [
  { id: 'fluxo-desk-web-jogar', tema: 'padrao', toca: TOCA, descricao: 'Desktop: um jogo Web entra na estante, abre numa janela isolada, guarda o login e o Orbitals volta quando ela fecha', rodar: (p, h) => jogar(p, h, false) },
  { id: 'fluxo-console-web-jogar', tema: 'console', toca: TOCA, descricao: 'Console: um jogo Web entra na estante, abre numa janela isolada, guarda o login e o Orbitals volta quando ela fecha', rodar: (p, h) => jogar(p, h, true) }
];
