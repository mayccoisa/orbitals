// Ajustes pedidos pelo dono em 23/12/2026 no Console, na tela do Ally: Notícias, cabeçalho da coleção e Loja.
// Notícias e ofertas vêm de dados fixos (o caso não depende da internet); sem internet só as imagens faltam.
import fs from 'node:fs';
import { ate } from './fluxos.mjs';

const PRINTS = process.env.VARREDURA_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(900); await page.screenshot({ path: `${PRINTS}/telas-${nome}.png` }); } };
const foco = `(e => e ? e.getAttribute('data-fx-id') || '' : '')(document.querySelector('.fkc .fx-focus'))`;
const dicas = `document.querySelector('.fkc-foot').innerText`;
// O contorno do foco vai 5px além do item: devolve quem o corta (rolagem, moldura) ou cobre (barra de rolagem)
const contornoCortado = `(() => { const el = document.querySelector('.fkc .fx-focus'); if (!el) return 'sem foco'; const r = el.getBoundingClientRect(), F = 5;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
    const b = p.getBoundingClientRect(), x = b.left + p.clientLeft, y = b.top + p.clientTop; const falta = [['esquerda', r.left - F - x], ['cima', r.top - F - y], ['direita', x + p.clientWidth - r.right - F], ['baixo', y + p.clientHeight - r.bottom - F]].filter(f => f[1] < -0.6);
    if (falta.length) return p.className + ': ' + falta.map(f => f[0] + ' ' + f[1].toFixed(1)).join(', '); }
  return ''; })()`;
const TELAS = [[1280, 720], [1920, 1080]];

async function naTelaDoAlly(page, fn) {
  const antes = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
  await page.setViewportSize({ width: 1280, height: 720 });
  try { return await fn(); } finally {
    await page.setViewportSize(antes);
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); })()`).catch(() => {});
  }
}
const responder = (app, dados) => app.evaluate(({ ipcMain }, d) => {
  for (const [canal, data] of Object.entries(d)) { ipcMain.removeHandler(canal); ipcMain.handle(canal, () => ({ ok: true, data })); }
}, dados);

const AGORA = Date.UTC(2026, 11, 22, 21, 0);
const NOTICIAS = Array.from({ length: 14 }, (_, i) => ({ id: `e2e-n${i}`, kind: 'rss', source: 'Portal de teste', title: `Notícia de teste número ${i + 1} com um título que ocupa duas linhas na lista`, dateMs: AGORA - i * 3600e3, url: `https://example.com/${i}`, image: '', body: Array.from({ length: i ? 2 : 14 }, (_x, k) => `Parágrafo ${k + 1} do resumo da notícia, com texto suficiente para passar de uma linha na tela do portátil.`).join('\n\n') }));

const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/';
const CAPA = id => `${CDN}${id}/header.jpg`;
const JOGOS = [[620, 'Portal 2'], [220, 'Half-Life 2'], [400, 'Portal'], [550, 'Left 4 Dead 2'], [413150, 'Stardew Valley'], [367520, 'Hollow Knight'], [504230, 'Celeste'], [1145360, 'Hades'], [292030, 'The Witcher 3'], [271590, 'Grand Theft Auto V'], [105600, 'Terraria'], [632470, 'Disco Elysium']];
const OFERTAS = JOGOS.map(([appid, name], i) => ({ appid, name, image: CAPA(appid), discountPct: 90 - i * 5, originalPriceText: 'R$ 99,90', priceText: 'R$ 24,99', price: 2499, url: `https://store.steampowered.com/app/${appid}/` }));
const TALAKA = `${CDN}3815370/`;
const SS = ['1f3683c254f3daa76277ab0aa495f1af39eb33e8', '1f729f20a4e4ef7b701c8fdcc4eb4ba7725ac3e3', '77098dcc612b799930390e42965dd71623d45d3a'];
const FOTOS = [0, 1, 2, 0, 1, 2, 0].map((n, i) => ({ id: i + 1, thumb: `${TALAKA}${SS[n]}/ss_${SS[n]}.600x338.jpg?i=${i}`, full: `${TALAKA}${SS[n]}/ss_${SS[n]}.1920x1080.jpg?i=${i}` }));
const LANCAMENTO = { appid: 3815370, name: 'Talaka', image: `${TALAKA}db4be2a0153394f0c463e5508d4a1fee44fe679a/header.jpg`, isComingSoon: true, releaseDateText: '20/jan./2027', releaseCountdown: 'Em 29 dias', url: 'https://store.steampowered.com/app/3815370/' };
const DETALHE = { appid: 3815370, name: 'Talaka', headerImage: LANCAMENTO.image, shortDescription: 'Destrua, atire e restaure mitos e criaturas em um combate roguelite fluido e veloz, em um deslumbrante mundo desenhado à mão em aquarela, onde lendas e até mesmo os Orixás estão enlouquecendo com medo de serem esquecidos.', developers: ['Potato Kid'], genres: ['Ação', 'Aventura'], controllerLabel: 'Compatibilidade total com controle', releaseDateText: '20/jan./2027', screenshots: FOTOS };
const LOJA = { ok: true, steamId: '', updatedAt: AGORA, wishlist: [], wishlistDeals: [], featuredDeals: OFERTAS, wishlistUpcoming: [LANCAMENTO], featuredUpcoming: [] };

export const FLUXOS_CONSOLE_TELAS = [
  {
    id: 'fluxo-console-noticias-foco', tema: 'console', toca: ['renderer/fork/theme/console-news', 'renderer/fork/theme/console.css', 'renderer/fork/theme/focus-engine'],
    descricao: 'Console: em Notícias o contorno aparece inteiro, A entra em Ler matéria completa, as setas só andam entre os botões e B volta à lista',
    rodar: (page, h) => naTelaDoAlly(page, async () => {
      await responder(h.app, { 'fork:news:get': { items: NOTICIAS }, 'fork:news:article': { ok: true, site: 'example.com', blocks: Array.from({ length: 30 }, (_, i) => ({ t: 'p', text: `Parágrafo ${i + 1} da matéria completa.` })) } });
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); FORK_CONSOLE.openNews(''); })()`);
      if (!(await ate(page, `document.querySelectorAll('.fkn-item').length === ${NOTICIAS.length}`, 8000))) return 'as notícias não carregaram';
      await page.evaluate(`document.querySelector('.fkn-item').focus()`);
      for (let i = 0; i < 8 && (await page.evaluate(foco)) !== 'news-0'; i++) { await page.keyboard.press(i % 2 ? 'ArrowUp' : 'ArrowDown'); await page.waitForTimeout(80); }
      for (const [width, height] of TELAS) {
        await page.setViewportSize({ width, height });
        for (let i = 0; i < 6; i++) {
          const corte = await page.evaluate(contornoCortado);
          if (corte) return `${width}: contorno cortado na notícia ${i}: ${corte}`;
          await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120);
        }
        for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(80); }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      if ((await page.evaluate(foco)) !== 'news-0') return `não voltou à primeira notícia: ${await page.evaluate(foco)}`;
      await print(page, 'noticias-lista');
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
      if ((await page.evaluate(foco)) !== 'news-0') return 'a seta direita saiu da lista';
      await page.keyboard.press('Enter');
      if (!(await ate(page, `${foco} === 'n-read'`, 2000))) return `A não levou ao Ler matéria completa: ${await page.evaluate(foco)}`;
      if (await page.evaluate(contornoCortado)) return `contorno do botão cortado: ${await page.evaluate(contornoCortado)}`;
      const visivel = `(r => r.top >= 0 && r.bottom <= document.querySelector('.fkc-foot').getBoundingClientRect().top)(document.querySelector('.fkn-detail-actions').getBoundingClientRect())`;
      if (!(await page.evaluate(visivel))) return 'os botões não ficam à vista com texto longo';
      await print(page, 'noticias-dentro');
      for (const [tecla, quer] of [['ArrowRight', 'n-open'], ['ArrowRight', 'n-open'], ['ArrowLeft', 'n-read'], ['ArrowLeft', 'n-read'], ['ArrowUp', 'n-read']]) {
        await page.keyboard.press(tecla); await page.waitForTimeout(120);
        if ((await page.evaluate(foco)) !== quer) return `${tecla} foi para ${await page.evaluate(foco)}, esperado ${quer}`;
      }
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120);
      if (!(await page.evaluate(`document.querySelector('.fkn-read').scrollTop > 0`))) return 'a seta para baixo não rolou o texto';
      await page.keyboard.press('Enter');
      if (!(await ate(page, `/matéria completa\\./.test(document.querySelector('.fkn-body').innerText) && ${foco} === 'n-open'`, 5000))) return 'A em Ler matéria completa não abriu a matéria';
      await page.keyboard.press('Escape');
      if (!(await ate(page, `${foco} === 'news-0'`, 2000))) return 'B não voltou à notícia da lista';
      return null;
    })
  },
  {
    id: 'fluxo-console-colecao-cabecalho', tema: 'console', toca: ['renderer/fork/theme/console-collections', 'renderer/fork/theme/console-library'],
    descricao: 'Console: o cabeçalho da coleção não tem Voltar, Editar e Gerenciar ficam no canto direito do cartão e B volta às coleções',
    rodar: (page) => naTelaDoAlly(page, async () => {
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
      await page.locator('button, [role=tab]', { hasText: /^(Coleções|Collections)/ }).first().click({ timeout: 5000 });
      try { await page.locator('.fkcol-card[data-col-id]').first().click({ timeout: 10000 }); } catch { return 'nenhuma coleção na semente'; }
      if (!(await ate(page, `!!document.querySelector('.fkcol-hero')`, 5000))) return 'a coleção não abriu';
      for (const [width, height] of TELAS) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(250);
        const ruim = await page.evaluate(`(() => { const h = document.querySelector('.fkcol-hero'), r = e => e.getBoundingClientRect(), H = r(h), b = [...h.querySelectorAll('button')];
          if (b.length !== 2 || /Voltar/.test(h.innerText)) return 'botões errados: ' + b.map(x => x.innerText).join(', ');
          const u = r(b[1]), copy = r(h.querySelector('.fkcol-hero-copy')), a = r(b[0]);
          if (H.right - u.right > 60) return 'os botões não estão no canto do cartão';
          if (H.height > innerHeight * 0.13) return 'o cabeçalho voltou a ficar alto: ' + H.height;
          if ([...h.querySelectorAll('h1, p, .fkcol-hero-badge')].some(e => r(e).top < H.top || r(e).bottom > H.bottom)) return 'texto cortado no cabeçalho';
          if (Math.abs(a.top - u.top) > 2 || a.left < copy.right - 1) return 'os botões quebraram linha ou cobrem o texto';
          return ''; })()`);
        if (ruim) return `${width}: ${ruim}`;
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await print(page, 'colecao');
      for (let i = 0; i < 4 && !/^col-(edit|manage)$/.test(await page.evaluate(foco)); i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150); }
      if (!/^col-(edit|manage)$/.test(await page.evaluate(foco))) return `o controle não chega aos botões do cartão: ${await page.evaluate(foco)}`;
      const corte = await page.evaluate(contornoCortado); if (corte) return `contorno cortado: ${corte}`;
      await page.keyboard.press('Escape');
      return (await ate(page, `!document.querySelector('.fkcol-hero') && !!document.querySelector('.fkcol-card')`, 3000)) ? null : 'B não voltou às coleções';
    })
  },
  {
    id: 'fluxo-console-loja-pagina', tema: 'console', toca: ['renderer/fork/theme/console-store', 'renderer/fork/theme/console-store-page', 'main/fork/store', 'renderer/fork/theme/focus-engine'],
    descricao: 'Console: na Loja o contorno do cartão aparece inteiro; o jogo que vai lançar abre em tela cheia, sem Jogar, e o controle passa por todas as imagens',
    rodar: (page, h) => naTelaDoAlly(page, async () => {
      await responder(h.app, { 'fork:store:get': LOJA, 'fork:store:detail': { ok: true, detail: DETALHE } });
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); FORK_CONSOLE.openStore({ tab: 'deals' }); })()`);
      if (!(await ate(page, `document.querySelectorAll('.fks-feat-card').length === 3`, 8000))) return 'as ofertas não carregaram';
      for (const [width, height] of TELAS) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(200);
        for (const id of ['sfeat-620', 'sfeat-220', 'sfeat-400', 'sitem-550', 'sitem-632470']) {
          await page.evaluate(`(() => { const g = document.querySelector('[data-fx-id="${id}"]'); g.scrollIntoView({ block: 'nearest' }); document.querySelectorAll('.fkc .fx-focus').forEach(e => e.classList.remove('fx-focus')); g.classList.add('fx-focus'); })()`);
          const corte = await page.evaluate(contornoCortado); if (corte) return `${width}: contorno de ${id} cortado: ${corte}`;
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.evaluate(`FORK_CONSOLE.goSection('home'); FORK_CONSOLE.openStore({ tab: 'deals' })`);
      await ate(page, `document.querySelectorAll('.fks-feat-card').length === 3`, 8000);
      for (let i = 0; i < 4 && (await page.evaluate(foco)) !== 'sfeat-220'; i++) { await page.keyboard.press(i ? 'ArrowRight' : 'ArrowDown'); await page.waitForTimeout(150); }
      await print(page, 'loja-cartoes');
      await page.evaluate(`FORK_CONSOLE.openStore({ tab: 'upcoming' })`);
      const cartao = page.locator('[data-fx-id="sfeat-3815370"]');
      try { await cartao.waitFor({ timeout: 8000 }); } catch { return 'o lançamento não apareceu em Em breve'; }
      await cartao.click({ timeout: 5000 });
      if (!(await ate(page, `document.querySelectorAll('.fks-page [data-sshot]').length === ${FOTOS.length}`, 6000))) return 'a página do lançamento não abriu com todas as imagens';
      for (const [width, height] of TELAS) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(250);
        const ruim = await page.evaluate(`(() => { const p = document.querySelector('.fks-page'), r = e => e.getBoundingClientRect(), P = r(p), foot = r(document.querySelector('.fkc-foot')), strip = r(p.querySelector('.fks-page-strip')), copy = r(p.querySelector('.fks-page-copy')), acts = r(p.querySelector('.fks-page-actions'));
          if (P.width < innerWidth - 1 || P.height < innerHeight - 1) return 'a página não ocupa a tela: ' + P.width + 'x' + P.height;
          if (/Jogar/.test(p.innerText)) return 'apareceu Jogar num jogo que não saiu';
          if (strip.bottom > foot.top + 9) return 'as imagens ficam atrás da legenda';
          if (acts.bottom > strip.top + 9 || copy.top < 0) return 'texto e imagens se sobrepõem';
          return ''; })()`);
        if (ruim) return `${width}: ${ruim}`;
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await print(page, 'loja-lancamento');
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
      const conta = `document.querySelector('.fks-page-count').textContent`;
      for (let i = 1; i < FOTOS.length; i++) {
        await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
        if ((await page.evaluate(conta)) !== `Imagem ${i + 1} de ${FOTOS.length}`) return `a seta não passou para a imagem ${i + 1}: ${await page.evaluate(conta)} (${await page.evaluate(foco)})`;
        const corte = await page.evaluate(contornoCortado); if (corte) return `contorno da miniatura ${i + 1} cortado: ${corte}`;
      }
      await page.keyboard.press('q'); await page.waitForTimeout(150);
      if ((await page.evaluate(conta)) !== `Imagem ${FOTOS.length - 1} de ${FOTOS.length}`) return 'LB não voltou uma imagem';
      await print(page, 'loja-imagens');
      await page.keyboard.press('Enter');
      if (!(await ate(page, `!!document.querySelector('.fks-viewer .fkg-lb-stage.fx-focus')`, 3000))) return 'A na miniatura não abriu a imagem em tela cheia';
      if (!/Outra imagem/.test(await page.evaluate(dicas))) return `a legenda não explica: ${await page.evaluate(dicas)}`;
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
      if (!/^Imagem 5 /.test(await page.evaluate(`document.querySelector('.fks-viewer .fkg-lb-count').textContent`))) return 'a seta não trocou a imagem em tela cheia';
      await print(page, 'loja-tela-cheia');
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('.fks-viewer') && ${foco} === 'so-shot-4'`, 3000))) return `B não voltou à miniatura certa: ${await page.evaluate(foco)}`;
      await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150);
      if ((await page.evaluate(foco)) !== 'so-open') return `cima não voltou a Abrir na Steam: ${await page.evaluate(foco)}`;
      await page.keyboard.press('Escape');
      return (await ate(page, `!document.querySelector('.fks-page') && ${foco} === 'sfeat-3815370'`, 3000)) ? null : `B não voltou ao cartão da Loja: ${await page.evaluate(foco)}`;
    })
  }
];
