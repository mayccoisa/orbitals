// Ajustes pedidos pelo dono em 23/12/2026 no Console, na tela do Ally: Notícias, cabeçalho da coleção e Loja.
// Notícias e ofertas vêm de dados fixos (o caso não depende da internet); sem internet só as imagens faltam.
import fs from 'node:fs';
import { ABRE_GRADE_COLECOES, ate, inicio, nav } from './fluxos.mjs';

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
      await page.evaluate(ABRE_GRADE_COLECOES);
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
  },
  {
    id: 'fluxo-console-config-lista', tema: 'console', toca: ['renderer/fork/theme/console-settings', 'renderer/fork/desktop/desktop-settings', 'renderer/fork/updater/'],
    descricao: 'Console: as Configurações têm a mesma lista do Desktop, cada categoria abre pelo controle e as opções novas funcionam',
    rodar: (page, h) => naTelaDoAlly(page, async () => {
      const cat = `document.querySelector('.fkcs-title').textContent`;
      const linha = `document.querySelector('.fkcs-row.fk-pad-focus')?.dataset.cfg`;
      const ate2 = async cfg => { for (let i = 0; i < 60 && (await page.evaluate(linha)) !== cfg; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); } return (await page.evaluate(linha)) === cfg; };
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_HUB.openSettings({}); })()`); // o mesmo caminho do ícone e do Select
      if (!(await ate(page, `document.querySelectorAll('.fkcs-l1-item').length > 0`, 8000))) return 'as Configurações não abriram';
      const nomes = await page.evaluate(`[...document.querySelectorAll('.fkcs-l1-name')].map(e => e.textContent)`);
      const esperado = ['Geral', 'Biblioteca', 'Conquistas', 'Perfis e conta', 'Aparência e som', 'Controle', 'Enquanto joga', 'Saves e capturas', 'Atualizações e downloads', 'Registro de alterações', 'Sobre'];
      if (JSON.stringify(nomes) !== JSON.stringify(esperado)) return `a lista não é a do Desktop: ${nomes.join(', ')}`;
      await page.waitForTimeout(600);
      await print(page, 'config-lista');
      for (let i = 0; i < esperado.length - 1; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); }
      const visivel = sel => `(e => { if (!e) return false; const r = e.getBoundingClientRect(), f = document.querySelector('.fkcs-foot').getBoundingClientRect(); return r.top >= 0 && r.bottom <= f.top + 1; })(document.querySelector('${sel}'))`;
      if (!(await page.evaluate(visivel('.fkcs-l1-item.fk-pad-focus')))) return 'a última categoria ficou fora da tela';
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(80);
      await page.keyboard.press('Enter');
      for (let i = 0; i < esperado.length; i++) {
        if (!(await ate(page, `${cat} === ${JSON.stringify(esperado[i])} && document.querySelectorAll('.fkcs-row').length > 0`, 3000))) return `RB não abriu ${esperado[i]}: ${await page.evaluate(cat)}`;
        await page.waitForTimeout(i < 3 || i === 9 ? 1500 : 200);
        const ruim = await page.evaluate(`(() => {
          if (/undefined|NaN|object Object/.test(document.querySelector('.fkcs-list').innerText)) return 'texto quebrado';
          const nav = document.querySelector('.fkcs-cats').getBoundingClientRect(), foot = document.querySelector('.fkcs-foot').getBoundingClientRect();
          if (nav.bottom > foot.top + 1) return 'a coluna de categorias passa do rodapé (' + Math.round(nav.bottom - foot.top) + 'px)';
          for (const el of document.querySelectorAll('.fkcs-cat-name')) if (el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().height > 30) return 'nome da categoria não cabe: ' + el.textContent;
          for (const r of document.querySelectorAll('.fkcs-row')) { const b = r.getBoundingClientRect(), t = r.querySelector('.fkcs-row-title').getBoundingClientRect(), c = r.querySelector('.fkcs-ctl'); if (b.right > innerWidth) return 'linha passa da tela'; if (c && t.width > 0 && t.right > c.getBoundingClientRect().left + 1) return 'título em cima do controle: ' + r.innerText; }
          return ''; })()`);
        if (ruim) return `${esperado[i]}: ${ruim}`;
        await print(page, `config-${i}`);
        await page.keyboard.press('PageDown'); await page.waitForTimeout(120);
      }
      // aviso de conquista: a troca vai para a mesma configuração que o Desktop lê
      const abrir = id => page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: '${id}' }); })()`);
      const lerAch = () => page.evaluate(`boxshelf.fork.achievementsList({ page: 0 }).then(r => r.settings.toastEnabled !== false)`);
      await abrir('achievements'); await page.waitForTimeout(1200);
      const antes = await lerAch();
      for (const quer of [!antes, antes]) {
        if (!(await ate2('ach:toastEnabled'))) return 'a seta não chegou em Avisar ao desbloquear';
        await page.keyboard.press('Enter'); await page.waitForTimeout(500);
        if ((await lerAch()) !== quer) return 'Avisar ao desbloquear não gravou';
      }
      // Ao fechar a janela (X)
      await abrir('general'); await page.waitForTimeout(800);
      if (!(await ate2('app.closeAction'))) return 'a seta não chegou em Ao fechar a janela';
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
      const gravou = await page.evaluate(`boxshelf.getConfig().then(r => (r.config || r).ui.closeAction)`);
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(500);
      if (gravou !== 'tray') return `Ao fechar a janela não gravou: ${gravou}`;
      // Registro: a versão abre na frente e B volta para a mesma linha
      await abrir('changelog');
      if (!(await ate(page, `document.querySelectorAll('.fkcs-row[data-cfg^="rel:"]').length >= 10`, 6000))) return 'o registro não listou as versões';
      // das primeiras versões, a de notas mais longas: numa curta não há o que rolar
      const lidas = fs.readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8').split(/^## \[/m);
      const itens = c => ((lidas.find(x => x.startsWith(`${c.slice(4)}]`)) || '').match(/^- /gm) || []).length;
      const v = (await page.evaluate(`[...document.querySelectorAll('.fkcs-row[data-cfg^="rel:"]')].slice(1, 6).map(e => e.dataset.cfg)`)).sort((x, y) => itens(y) - itens(x))[0];
      if (itens(v) < 8) return `nenhuma versão com notas longas para testar: ${v}`;
      if (!(await ate2(v))) return `a seta não chegou na versão escolhida: ${await page.evaluate(linha)}, na frente ${await page.evaluate(`(m => m ? m.id + '.' + m.className : '')(FORK_MODAL.top())`)}`;
      await page.keyboard.press('Enter');
      if (!(await ate(page, `(e => !!e && !!e.closest('.fk-upd-notes-modal'))(document.elementFromPoint(innerWidth / 2, innerHeight / 2))`, 4000))) return 'as notas da versão não abriram na frente';
      if ((await page.evaluate(`document.querySelector('.fk-upd-notes-title').textContent`)).trim() !== (v.includes('-nightling.') ? `Nightling ${v.split('.').pop()}` : `Versão ${v.slice(4).replace(/\.0$/, '')}`)) return `abriu as notas de outra versão: esperava ${v}, veio ${await page.evaluate(`document.querySelector('.fk-upd-notes-title').textContent`)}`;
      await print(page, 'config-notas');
      const notas = await page.evaluate(`(() => {
        const m = document.querySelector('.fk-upd-notes-modal'), b = m.querySelector('.fk-upd-body');
        const px = s => parseFloat(getComputedStyle(m.querySelector(s)).fontSize), x = s => Math.round(m.querySelector(s).getBoundingClientRect().left);
        return { cortado: [...m.querySelectorAll('.fk-rn-title, .fk-rn-desc')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
          niveis: px('.fk-upd-notes-title') > px('.fk-rn-head') && px('.fk-rn-head') > px('.fk-rn-title') && px('.fk-rn-title') > px('.fk-rn-desc'),
          margem: new Set(['.fk-upd-notes-title', '.fk-rn-head', '.fk-rn-ico'].map(x)).size + new Set(['.fk-rn-title', '.fk-rn-desc'].map(x)).size, resumo: [...m.querySelectorAll('.fk-rn-more')].every(e => !e.offsetParent) };
      })()`);
      if (notas.cortado || !notas.niveis || notas.margem !== 2 || !notas.resumo) return `notas da versão: ${JSON.stringify(notas)}`;
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
      await page.keyboard.press('Enter'); await page.waitForTimeout(250);
      if (!(await page.evaluate(`!!document.querySelector('.fk-rn-more').offsetParent`))) return 'Ver detalhes não abriu o texto inteiro';
      await print(page, 'config-notas-detalhes');
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
      if (!(await ate(page, `document.querySelector('.fk-upd-body').scrollTop > 20`, 2000))) return 'a seta para baixo não rolou as notas';
      if (!(await page.evaluate(`!!document.querySelector('.fk-upd-btn-ok.fk-pad-focus')`))) return 'o Entendi perdeu o foco ao rolar';
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('.fk-upd-notes-modal') && ${linha} === ${JSON.stringify(v)}`, 3000))) return `B não voltou para a versão escolhida: notas ${await page.evaluate(`!!document.querySelector('.fk-upd-notes-modal')`)}, linha ${await page.evaluate(linha)}`;
      // Testar Guia
      await abrir('ingame'); await page.waitForTimeout(400);
      await page.keyboard.press('Enter');
      let guia = null;
      for (let i = 0; i < 25 && !guia; i++) { guia = h.app.windows().find(w => /home\.html/.test(w.url())); if (!guia) await page.waitForTimeout(200); }
      if (!guia) return 'Testar Guia não abriu o Guia';
      await page.waitForTimeout(900);
      await guia.keyboard.press('Escape');
      await page.waitForTimeout(900);
      // Prateleira 3D passa pela pergunta de ir para o Desktop; ficar no Console não muda nada
      await abrir('appearance'); await page.waitForTimeout(400);
      if (!(await ate2('openShelf3d'))) return 'a seta não chegou na Prateleira 3D';
      await page.keyboard.press('Enter');
      if (!(await ate(page, `!!document.querySelector('.fk-mode-confirm')`, 3000))) return 'Prateleira 3D não perguntou antes de sair do Console';
      await page.waitForTimeout(500); // a pergunta ignora teclas nos primeiros 300 ms
      await page.keyboard.press('Escape');
      return (await ate(page, `!document.querySelector('.fk-mode-confirm') && FORK_HUB.getTheme() === 'console'`, 3000)) ? null : 'cancelar a Prateleira 3D saiu do Console';
    })
  },
  ...['console', 'padrao'].map(tema => ({
    id: `fluxo-aviso-atualizacao-${tema}`, tema, toca: ['renderer/fork/updater/'],
    descricao: 'Aviso de atualização: notas inteiras, setas rolam o texto e trocam de botão, B fecha',
    rodar: (page, h) => naTelaDoAlly(page, async () => {
      if (!(await ate(page, `!!(window.FORK_UPDATER && window.FORK_MODAL && !FORK_MODAL.top())`, 15000))) await page.evaluate(`FORK_MODAL.closeAll()`);
      await h.app.evaluate(({ BrowserWindow }) => {
        const itens = n => Array.from({ length: n }, (_, i) => `**Item ${i + 1}:** a lista de opções das Configurações do Console agora é igual à do Desktop, com as mesmas categorias. Vale para o controle e para o mouse, na mesma ordem e com os mesmos nomes.`);
        const st = { state: 'available', hasUpdate: true, currentVersion: '1.38.0', latestVersion: '9.9.0-nightling.7', publishedAt: '2026-12-23T12:00:00Z', assetSize: 190000000, sections: [{ heading: 'Novidades', items: itens(6) }, { heading: 'Melhorias e Correções', items: itens(3) }] };
        BrowserWindow.getAllWindows().forEach(w => w.webContents.send('fork:updaterState', st));
      });
      if (!(await ate(page, `!!document.querySelector('.fk-upd-modal .fk-rn-item')`, 15000))) return 'o aviso não abriu';
      await print(page, `aviso-atualizacao-${tema}`);
      const m = await page.evaluate(`(() => {
        const b = document.querySelector('.fk-upd-body'), r = document.querySelector('.fk-upd-modal').getBoundingClientRect();
        return { cortado: [...document.querySelectorAll('.fk-upd-modal .fk-rn-desc, .fk-upd-foot-sub, .fk-upd-notes-title')].filter(e => e.scrollWidth > e.clientWidth + 1).length, largo: b.scrollWidth > b.clientWidth + 1, dentro: r.top >= 0 && r.bottom <= innerHeight, margem: new Set(['.fk-upd-notes-title', '.fk-rn-head', '.fk-rn-ico', '.fk-upd-foot-sub'].map(q => Math.round(document.querySelector('.fk-upd-modal ' + q).getBoundingClientRect().left))).size };
      })()`);
      if (m.cortado || m.largo || !m.dentro || m.margem !== 1) return `aviso fora do lugar: ${JSON.stringify(m)}`;
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
      if (!(await ate(page, `document.querySelector('.fk-upd-body').scrollTop > 20`, 2000))) return 'a seta para baixo não rolou as notas';
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(250);
      if (!(await page.evaluate(`!!document.querySelector('.fk-upd-btn-later.fk-pad-focus')`))) return 'a seta para o lado não chegou em Mais tarde';
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('.fk-upd-modal')`, 3000))) return 'B não fechou o aviso';
      if (tema === 'console') return null;
      // Registro de alterações do Desktop: a mesma lista, com o texto inteiro
      await page.waitForTimeout(500);
      const erro = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')); if (erro) return erro;
      if (!(await ate(page, `!!document.querySelector('.fkds-nav-btn[data-ds-sec=changelog]')`, 6000))) return 'as Configurações do Desktop não abriram';
      await page.evaluate(`document.querySelector('.fkds-nav-btn[data-ds-sec=changelog]').click()`);
      if (await ate(page, `!!document.querySelector('.fkds-cl-head[aria-expanded="false"]') && !document.querySelector('.fkds-cl-item.open')`, 3000)) await page.evaluate(`document.querySelector('.fkds-cl-head').click()`);
      if (!(await ate(page, `!!document.querySelector('.fk-rn-host .fk-rn-ico')`, 6000))) return 'o Registro do Desktop não mostrou os ícones';
      await print(page, 'registro-desktop');
      return page.evaluate(`[...document.querySelectorAll('.fk-rn-host .fk-rn-more')].every(e => e.offsetParent) ? null : 'o Registro do Desktop escondeu parte do texto'`);
    }).finally(() => h.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(w => w.webContents.send('fork:updaterState', { state: 'idle', hasUpdate: false, latestVersion: '' }))))
  }))
];
