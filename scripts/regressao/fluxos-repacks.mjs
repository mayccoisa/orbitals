// Repacks no Console: "Carregar mais". Os lançamentos são fixos (nada de internet) e passam de 120, a lista que desenha só
// as linhas na tela: a grade nova começava do topo e o foco ficava fora da tela (24/12/2026).
import fs from 'node:fs';
import { ate, clicar } from './fluxos.mjs';

const PRINTS = process.env.VARREDURA_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(600); await page.screenshot({ path: `${PRINTS}/repacks-${nome}.png` }); } };
const ANTES = 148, DEPOIS = 188;

const responder = app => app.evaluate(({ ipcMain }, { antes, depois }) => {
  const itens = n => Array.from({ length: n }, (_, i) => ({ id: `${i % 2 ? 'skidrow' : 'fitgirl'}:e2e-${i + 1}`, source: i % 2 ? 'skidrow' : 'fitgirl', title: `Lançamento de teste ${i + 1}`, date: '2026-12-20', repackSize: '10 GB', url: `https://example.com/${i + 1}` }));
  const resp = n => ({ ok: true, items: itens(n), counts: { all: n, fitgirl: n / 2, skidrow: n / 2 }, fetchedAt: {}, errors: {}, config: {} });
  global.__e2eRepackMais = 0;
  const por = (canal, fn) => { ipcMain.removeHandler(canal); ipcMain.handle(canal, async () => ({ ok: true, data: await fn() })); };
  por('fork:repack:feed', () => resp(antes));
  por('fork:repack:loadMore', async () => { if (global.__e2eRepackMais === 2) await new Promise(r => { global.__e2eRepackSolta = r; }); global.__e2eRepackMais++; return { ...resp(depois), addedCount: global.__e2eRepackMais > 1 ? 0 : depois - antes }; });
}, { antes: ANTES, depois: DEPOIS });
const pedidos = app => app.evaluate(() => global.__e2eRepackMais);

export const FLUXOS_REPACKS = [
  {
    id: 'fluxo-console-repacks-mais', tema: 'console', toca: ['renderer/fork/theme/console-repack', 'renderer/fork/theme/console-vgrid', 'main/fork/repack-hub'],
    descricao: 'Console: na aba Repacks, Carregar mais traz os lançamentos novos para o fim da lista, avisa quantos vieram a tela não pula para o topo e o foco vai para o primeiro que chegou',
    rodar: async (page, h) => {
      await responder(h.app);
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); FORK_CONSOLE.goSection('library'); })()`);
      if (!(await ate(page, `!!document.querySelector('[data-ltab="repacks"]')`, 8000))) return 'a aba Repacks não apareceu';
      await page.evaluate(`document.querySelector('[data-ltab="repacks"]').click()`);
      if (!(await ate(page, `!!document.querySelector('.fkr-card') && !!document.querySelector('[data-fx-id="rp-more"]')`, 8000))) return 'os lançamentos não apareceram';
      const m = await clicar(page, '[data-fx-id="rp-more"]'); if (m) return m;
      if (!(await ate(page, `/\\+40 lançamentos/.test((document.querySelector('.fkr-status') || {}).textContent || '')`, 5000))) return 'não avisou que vieram 40 lançamentos';
      if ((await pedidos(h.app)) !== 1) return 'o botão não fez um pedido só';
      if (!(await ate(page, `/${DEPOIS}/.test(document.querySelector('[data-rpsrc="all"]').textContent)`, 2000))) return 'a contagem não mudou';
      const foco = `(e => { if (!e) return ''; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight ? e.textContent.replace(/\\s+/g, ' ') : 'fora da tela: ' + Math.round(r.top); })(document.querySelector('.fkc .fx-focus'))`;
      if (!(await ate(page, `/teste ${ANTES + 1}\\D/.test(${foco} + ' ')`, 4000))) return `o foco não foi para o primeiro lançamento novo: ${await page.evaluate(foco)}`;
      await print(page, 'console');
      await page.evaluate(`(e => { e.scrollTop = e.scrollHeight; })(document.querySelector('.fkl'))`);
      if (!(await ate(page, `[...document.querySelectorAll('.fkr-card')].some(c => /teste ${DEPOIS}$/.test(c.querySelector('.fkr-title').textContent))`, 4000))) return 'o último lançamento novo não está na lista';
      const n = await page.evaluate(`document.querySelectorAll('.fkr-card').length`);
      if (n >= DEPOIS) return `a lista desenhou os ${n} cartões de uma vez`;
      // sem nada novo: a resposta aparece ao lado do botão, e o foco fica nele
      const m2 = await clicar(page, '[data-fx-id="rp-more"]'); if (m2) return m2;
      const vis = s => `(e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })(document.querySelector('${s}'))`;
      if (!(await ate(page, `/Nenhum título inédito/.test((document.querySelector('.fkr-more .fkr-status') || {}).textContent || '') && ${vis('.fkr-more .fkr-status')} && ${vis('.fkc [data-fx-id="rp-more"].fx-focus')}`, 5000))) return 'sem nada novo, o aviso ou o botão ficou fora da tela';
      await print(page, 'console-nada-novo');
      // sair do botão enquanto carrega: o foco continua no mesmo cartão, aceso e na tela
      const m3 = await clicar(page, '[data-fx-id="rp-more"]'); if (m3) return m3;
      await page.waitForTimeout(200);
      await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
      const cartao = await page.evaluate(foco);
      if (!/teste 18\d/.test(cartao)) return `a seta para cima não foi para um cartão do fim: ${cartao}`;
      await h.app.evaluate(() => global.__e2eRepackSolta());
      if (!(await ate(page, `!document.querySelector('[data-fx-id="rp-more"]').disabled`, 4000))) return 'o terceiro pedido não terminou';
      const depois = await page.evaluate(foco);
      if (depois !== cartao) return `o foco saiu do cartão durante o carregamento: "${depois}" em vez de "${cartao}"`;
      return null;
    }
  }
];
