// Core 3 da suíte: a página do jogo nos dois temas. Abre cada aba num jogo da semente (conquistas, capturas, saves e
// sessões vêm de scripts/dev-seed-assets.js) e confere que o painel mostra conteúdo, não um estado vazio. Cobre também
// as ações do topo: Jogar (presença; o lançamento de verdade é do core 2, fluxos-jogar.mjs), Favoritar (marca e
// desmarca) e o menu de Opções (abre numa camada e B fecha).
import path from 'node:path';
import { ate, inicio, clicar } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';

// resumo do painel aberto: tamanho do texto, itens com cara de lista e se há um estado vazio visível
const painel = sel => `(() => { const p = document.querySelector('${sel}'); if (!p) return null;
  const vis = e => e.getClientRects().length > 0;
  const vazio = [...p.querySelectorAll('[class*="empty"], [class*="vazio"]')].filter(vis).map(e => (e.textContent || '').trim().slice(0, 60)).filter(Boolean);
  const itens = [...p.querySelectorAll('li, [class*="item"], [class*="card"], [class*="row"], [class*="tile"], img')].filter(vis).length;
  return { txt: p.innerText.trim().length, itens, imgs: [...p.querySelectorAll('img, canvas, [style*="background-image"]')].filter(vis).length, vazio, amostra: p.innerText.trim().replace(/\\s+/g, ' ').slice(0, 90) }; })()`;
// a camada do menu de Opções: FORK_MODAL no Desktop, camada própria do motor de foco (.fkgm) no Console
const camadas = sel => `document.querySelectorAll('${sel}').length`;
// capturas é grade de imagens com pouco texto: vale texto ou imagem
const cheio = r => !!r && r.itens > 0 && !r.vazio.length && (r.txt > 30 || r.imgs > 0);

// abre cada aba e confere conteúdo; devolve a primeira aba que falhar com o resumo do painel
export async function abas(page, lista, sel, alvo) {
  for (const [aba, nome] of lista) {
    const m = await clicar(page, sel(aba)); if (m) return m;
    await ate(page, `(r => !!r && r.itens > 0 && !r.vazio.length && (r.txt > 30 || r.imgs > 0))(${painel(alvo)})`, 4000);
    const r = await page.evaluate(painel(alvo));
    if (!cheio(r)) return `aba ${nome} sem conteúdo: ${JSON.stringify(r)}`;
  }
  return null;
}
// Favoritar marca e desmarca (o rótulo do botão muda e volta); Opções abre uma camada que B fecha
async function acoes(page, { fav, menu, play, camada }) {
  const vis = await page.evaluate(`[${JSON.stringify(play)}, ${JSON.stringify(fav)}, ${JSON.stringify(menu)}].map(s => [...document.querySelectorAll(s)].some(b => b.getClientRects().length > 0 && !b.disabled))`);
  if (vis.includes(false)) return `ação do topo ausente ou desligada (Jogar, Favoritar, Opções): ${JSON.stringify(vis)}`;
  const rotulo = `(b => [b.innerText.trim(), b.title, b.getAttribute('aria-label'), b.getAttribute('aria-pressed'), b.className].join('|'))(document.querySelector(${JSON.stringify(fav)}))`;
  const antes = await page.evaluate(rotulo);
  let m = await clicar(page, fav); if (m) return m;
  if (!(await ate(page, `${rotulo} !== ${JSON.stringify(antes)}`, 3000))) return `Favoritar não mudou o estado (${antes})`;
  m = await clicar(page, fav); if (m) return m;
  if (!(await ate(page, `${rotulo} === ${JSON.stringify(antes)}`, 3000))) return 'Favoritar de novo não desfez';
  const c0 = await page.evaluate(camadas(camada));
  m = await clicar(page, menu); if (m) return m;
  if (!(await ate(page, `${camadas(camada)} > ${c0}`, 3000))) return `Opções não abriu camada (${camada})`;
  // o painel do menu monta logo depois da camada: espera os itens chegarem
  const itens = `[...[...document.querySelectorAll('${camada}')].pop().querySelectorAll('button, [role=menuitem]')].filter(b => b.getClientRects().length).length`;
  if (!(await ate(page, `${itens} >= 1`, 3000))) return `menu de Opções com ${await page.evaluate(itens)} itens`;
  await page.keyboard.press('Escape');
  if (!(await ate(page, `${camadas(camada)} === ${c0}`, 3000))) return 'B não fechou o menu de Opções';
  return null;
}

const D_ABAS = ['Visão geral', 'Conquistas', 'Capturas', 'Memory Card', 'Mods', 'Manual & encartes']; // 'Dados salvos' virou Memory Card na nightling.14
// Console: Palco no alto e abas embaixo, as mesmas em todo jogo (docs/PERFIL-CONSOLE-PALCO-PLAN.md, D11)
const C_ABAS = [['achievements', 'Conquistas'], ['activity', 'Atividade'], ['captures', 'Capturas'], ['saves', 'Saves'], ['mods', 'Mods'], ['about', 'Sobre o jogo'], ['manual', 'Manual']];
const VISTA = `document.querySelector('.fkg')?.dataset.view`;
// clica em cada aba e confere o conteúdo; B volta à Visão geral. Pelo cartão, B volta com o foco no cartão.
async function abasCon(page, lista) {
  for (const [id, nome] of lista) {
    const m = await clicar(page, `.fkg [data-gtab="${id}"]`); if (m) return m;
    await ate(page, `(r => !!r && r.itens > 0 && !r.vazio.length && (r.txt > 30 || r.imgs > 0))(${painel('.fkg .fkg-panel')})`, 4000);
    const r = await page.evaluate(painel('.fkg .fkg-panel'));
    if (!cheio(r)) return `seção ${nome} sem conteúdo: ${JSON.stringify(r)}`;
    if (!(await page.evaluate(`document.querySelector('.fkg-tab.sel')?.dataset.gtab === '${id}'`))) return `a aba ${nome} não ficou marcada`;
    await page.keyboard.press('Escape');
    if (!(await ate(page, `${VISTA} === 'stage'`, 3000))) return `B na aba ${nome} não voltou à Visão geral`;
  }
  const c = await clicar(page, '.fkg [data-gcard="achievements"]'); if (c) return c;
  if (!(await ate(page, `!!document.querySelector('.fkg-panel .fx-focus')`, 5000))) return 'o cartão Conquistas não levou o foco para dentro da aba';
  await page.keyboard.press('Escape');
  return (await ate(page, `${VISTA} === 'stage' && !!document.querySelector('[data-gcard="achievements"].fx-focus')`, 3000)) ? null : 'B não devolveu o foco ao cartão';
}
// Mede a página como está na tela: abas embaixo das ações, todas à vista, e a Visão geral (ou o aviso de vazio) sem ficar
// atrás do rodapé nem precisar rolar.
const MEDIDA = `(() => { const r = s => { const e = document.querySelector(s); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; };
  const abas = [...document.querySelectorAll('.fkg-tab')].map(b => b.getBoundingClientRect()), acoes = r('.fkg-actions'), pe = r('.fkc-foot'), corpo = r('.fkg-pns') || r('.fkg-panel');
  if (abas.length !== 8) return abas.length + ' abas';
  if (abas.some(b => b.left < 0 || b.right > innerWidth)) return 'aba fora da tela';
  if (abas[0].top < acoes.bottom) return 'abas por cima das ações';
  if (!corpo || corpo.top < abas[0].bottom) return 'conteúdo por cima das abas';
  if (corpo.bottom > (pe ? pe.top : innerHeight) + 1) return 'conteúdo atrás do rodapé: ' + Math.round(corpo.bottom) + ' de ' + Math.round(pe ? pe.top : innerHeight);
  return null; })()`;
const TELAS = [[1280, 720], [1366, 768], [1920, 1080]];
async function semDados(page, h) {
  const foto = async n => { if (h && h.telas) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(h.telas, `pagina-${n}.png`) }); } };
  const antes = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
  try {
    let m = await paginaCon(page); if (m) return m;
    if (!(await ate(page, `/\\d+\\/\\d+/.test(document.querySelector('[data-gtab="achievements"] small').textContent)`, 6000))) return 'a aba Conquistas ficou sem o número';
    for (const [width, height] of TELAS) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(400);
      const e = await page.evaluate(MEDIDA); if (e) return `com dados, ${width}×${height}: ${e}`;
      await foto(`com-dados-${width}`);
    }
    m = await clicar(page, '.fkg [data-gcard="achievements"]'); if (m) return m;
    if (!(await ate(page, `!!document.querySelector('.fkg-panel .fkg-ach')`, 5000))) return 'a lista de conquistas não abriu';
    const lados = await page.evaluate(`['.fkg-ach-wrap', '.fkg-actions'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().left)).join()`);
    if (lados.split(',')[0] !== lados.split(',')[1]) return 'a lista não alinha com o resto da página: ' + lados;
    await foto('conquistas-dentro');
    // um jogo sem nada: as mesmas abas, marcadas
    for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg')`)); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
    m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
    const gid = await page.evaluate(`(() => { const s = BS_FORK_BRIDGE.getShelves().find(x => x.id === 'local'), g = s.games[0]; FORK_CONSOLE.openGame(g, s); return g.id; })()`);
    if (!(await ate(page, `FORK_CONSOLE_GAME.currentGameId() === '${gid}'`, 5000))) return 'o jogo local não abriu';
    const vazias = `[...document.querySelectorAll('.fkg-tab.is-empty')].map(b => b.dataset.gtab).join()`;
    if (!(await ate(page, `['achievements', 'captures', 'mods', 'manual'].every(id => (${vazias}).split(',').includes(id))`, 6000))) return `abas marcadas como vazias: ${await page.evaluate(vazias)}`;
    if (!(await page.evaluate(`document.querySelectorAll('.fkg-pn').length === 3 && !!document.querySelector('[data-gcard="captures"].is-empty .fkg-pn-v').textContent.trim()`))) return 'cartão sem dado sumiu da Visão geral';
    for (const [width, height] of TELAS) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(400);
      const e = await page.evaluate(MEDIDA); if (e) return `sem dados, ${width}×${height}: ${e}`;
      await foto(`sem-dados-${width}`);
    }
    for (const id of ['achievements', 'captures', 'manual']) {
      m = await clicar(page, `.fkg [data-gtab="${id}"]`); if (m) return m;
      if (!(await ate(page, `!!document.querySelector('.fkg-panel .fkc-empty')`, 5000))) return `a aba vazia ${id} não diz que está vazia`;
      for (const [width, height] of TELAS) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
        const e = await page.evaluate(MEDIDA); if (e) return `aba vazia ${id}, ${width}×${height}: ${e}`;
      }
      await foto(`vazia-${id}`);
    }
    return null;
  } finally { await page.setViewportSize(antes); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }
}

// Bug do dono (25/12/2026): 26/26 fora do jogo e 25/26 dentro, sem atualizar. O main responde 25 e depois 26 pelo mesmo canal.
async function conquistaChega(page, h) {
  const { app } = h, canal = 'fork:achievements:game', antes = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
  const responder = n => app.evaluate(({ ipcMain, BrowserWindow }, { canal: c, n: ganhas }) => {
    const mapa = ipcMain._invokeHandlers;
    if (!global.__e2eAchOrig) global.__e2eAchOrig = mapa.get(c);
    if (!ganhas) { mapa.set(c, global.__e2eAchOrig); global.__e2eAchOrig = null; return; }
    const achievements = Array.from({ length: 26 }, (_, i) => ({ id: 'A' + i, name: 'Conquista ' + i, description: '', unlocked: i < ganhas, unlockedAt: i < ganhas ? 1787705287000 + i : null, rarity: i < 2 ? 5 : i < 7 ? 20 : 60, icon: '' }));
    mapa.set(c, async () => ({ ok: true, data: { key: 'x', title: 'x', earned: ganhas, total: 26, count: 26, tiers: { platinum: ganhas === 26 ? 1 : 0, gold: 2, silver: 5, bronze: ganhas - 7, totalGold: 2, totalSilver: 5, totalBronze: 19 }, achievements } }));
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('fork:achievementsChanged', { type: 'changed' });
  }, { canal, n });
  const mostra = `(q => [((v => v ? v.firstChild.textContent.trim() : '')(document.querySelector('[data-gcard="achievements"] .fkg-pn-v'))), q('[data-gtab="achievements"] small'), [...document.querySelectorAll('[data-gcard="achievements"] [data-tier]')].map(e => e.textContent.trim()).join(' ')].join(' | '))(s => (document.querySelector(s) || { textContent: '' }).textContent.trim())`;
  const esperar = async (certo, onde) => ((await ate(page, `${mostra} === ${JSON.stringify(certo)}`, 5000)) ? null : `${onde}: mostra "${await page.evaluate(mostra)}", esperado "${certo}"`);
  try {
    await responder(25);
    let e = (await paginaCon(page)) || (await esperar('25 de 26 | 25/26 | 0 2 5 18', 'antes')); if (e) return e;
    await responder(26);
    e = await esperar('26 de 26 | 26/26 | 1 2 5 19', 'página aberta quando a conquista chega'); if (e) return e;
    for (const [width, height] of TELAS) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(400);
      e = (await page.evaluate(MEDIDA)) || (await page.evaluate(`(c => { const b = c.getBoundingClientRect(), n = [...c.querySelectorAll('.fkg-pn-t, .fkg-pn-v, .fkg-pn-tiers > span, .fkg-pn-s')].filter(x => x.getClientRects().length);
        const fora = n.find(x => { const r = x.getBoundingClientRect(); return r.right > b.right + 1 || r.bottom > b.bottom + 1 || x.matches('.fkg-pn-t') && x.scrollWidth > x.clientWidth + 1; }); return fora ? 'não cabe no cartão: ' + fora.className + ' ' + fora.textContent.trim() : null; })(document.querySelector('[data-gcard="achievements"]'))`));
      if (e) return `${width}×${height}: ${e}`;
      if (h.telas) await page.screenshot({ path: path.join(h.telas, `conquistas-cartao-${width}.png`) });
    }
    await responder(25);
    e = (await esperar('25 de 26 | 25/26 | 0 2 5 18', 'volta a 25')) || (await clicar(page, '.fkg [data-gcard="achievements"]')); if (e) return e;
    if (!(await ate(page, `!!document.querySelector('.fkg-panel .fx-focus') && document.querySelectorAll('.fkg-ach.is-locked').length === 1`, 5000))) return 'a lista não abriu com uma bloqueada';
    const foco = `(f => f ? f.dataset.fxId : '')(document.querySelector('.fkg-panel .fx-focus'))`, onde = await page.evaluate(foco);
    await responder(26);
    if (!(await ate(page, `document.querySelectorAll('.fkg-ach').length > 0 && !document.querySelector('.fkg-ach.is-locked')`, 5000))) return 'a lista aberta não se atualizou';
    return (await ate(page, `${foco} === ${JSON.stringify(onde)}`, 2000)) ? null : `a atualização tirou o foco da lista: ${onde} virou "${await page.evaluate(foco)}"`;
  } finally { await responder(0); await page.setViewportSize(antes); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }
}

// um jogo da semente, nunca um dos Jogos Locais E2E (que sobem para o topo depois do core 2 e não têm conquistas)
const SEMEADO = `(() => { const locais = new Set(((BS_FORK_BRIDGE.getShelves() || []).find(x => x.id === 'local') || { games: [] }).games.map(g => g.id));
  const c = [...document.querySelectorAll('#rcMain .rc-card[data-gid]')].find(e => !locais.has(e.dataset.gid)); if (!c) return 'nenhum jogo da semente no Início'; c.click(); return null; })()`;
export async function paginaDesk(page) {
  const m = (await inicio(page, 'recomp-hub')) || (await page.evaluate(SEMEADO)); if (m) return m;
  return (await ate(page, `!!document.querySelector('#rcMain > .fkd-game .fkd-tab')`, 5000)) ? null : 'a página .fkd-game não abriu';
}
export async function paginaCon(page) {
  // a página do jogo do caso anterior pode estar aberta por cima da Biblioteca: B até sair
  for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg')`)); i++) { await page.keyboard.press('Escape'); await ate(page, `!document.querySelector('.fkg')`, 1500); }
  const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
  // um jogo da semente, com conquistas (troféu x/y no card): a Steam real do PC também entra na biblioteca isolada, e um
  // jogo dela sem conquistas na frente deixava a aba Conquistas vazia de verdade (09/12/2026)
  try { await page.locator('.fkl-tile:has(.fkl-ach-mini span)', { hasNotText: 'E2E' }).filter({ visible: true }).first().click({ timeout: 5000 }); }
  catch { return 'não achei um jogo da semente em Todos os jogos'; }
  return (await ate(page, `!!document.querySelector('.fkg [data-gcard]')`, 5000)) ? null : 'a página do jogo do Console não abriu';
}
const TOCA_D = ['renderer/fork/desktop/desktop-game', 'renderer/fork/layouts/recomp-hub', 'scripts/dev-seed'];
const TOCA_C = ['renderer/fork/theme/console-game', 'renderer/fork/theme/console-library', 'scripts/dev-seed'];

export const FLUXOS_PAGINA = [



  {
    id: 'fluxo-console-trailer-explicito', tema: 'console', toca: ['main', 'renderer/fork/theme/console-game-overview'],
    descricao: 'Console: com a prévia automática desligada (padrão), Assistir trailer ainda encontra o trailer do YouTube',
    rodar: async page => {
      const q = o => page.evaluate(`boxshelf.previewFind(${JSON.stringify(o)}).then(r => JSON.stringify(r))`);
      const base = { id: 'e2e-trailer', title: 'E2E Trailer', youtube: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' };
      // desliga a prévia automática e a do YouTube como vêm numa instalação nova; devolve como estava no fim
      const antes = await page.evaluate(`boxshelf.getConfig().then(({ config: c }) => JSON.stringify({ previews: c.ui.previews, previewYoutube: c.ui.previewYoutube }))`);
      const poe = v => page.evaluate(`boxshelf.getConfig().then(({ config: c }) => boxshelf.saveConfig({ ...c, ui: { ...c.ui, ...${v} } }))`);
      await poe(JSON.stringify({ previews: 'off', previewYoutube: false }));
      try {
        const auto = await q(base);
        if (auto !== 'null') return `a prévia automática desligada não devia buscar: ${auto}`;
        const r = JSON.parse(await q({ ...base, explicit: true }));
        return r && r.type === 'youtube' && r.id === 'aqz-KE-bpKQ' ? null : `o clique explícito não achou o trailer: ${JSON.stringify(r)}`;
      } finally { await poe(antes); }
    }
  },
  {
    id: 'fluxo-desk-jogo-abas', tema: 'padrao', toca: TOCA_D,
    descricao: 'Desktop: cada aba da página do jogo (Visão geral com a atividade, Conquistas, Capturas, Memory Card, Mods, Manual) mostra conteúdo',
    rodar: async page => {
      const m = await paginaDesk(page); if (m) return m;
      // no Desktop a atividade do jogo mora na Visão geral (lista de sessões), não numa aba própria
      if (!(await ate(page, `document.querySelectorAll('.fkd-game .fkd-sess-item').length > 0`, 3000))) return 'Visão geral sem a lista de sessões (atividade)';
      const original = page.viewportSize();
      try {
        for (const width of [1280, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          const erro = await page.evaluate(() => {
            const rect = sel => document.querySelector(sel).getBoundingClientRect();
            const titulo = rect('.fkd-title');
            const fundo = rect('.fkd-hero-media');
            if (Math.abs(fundo.bottom - rect('.fkd-tabs').top) > 1 ||
                Math.abs(fundo.width - rect('.fkd-game').width) > 1) return 'fundo fora do cabeçalho';
            const jogar = rect('.fkd-play');
            if (Math.abs(jogar.left - titulo.left) > 1 || jogar.top < titulo.bottom ||
                jogar.left < rect('.fkd-cover').right) return 'Jogar desalinhado do título';
            if (document.querySelector('.fkd-act-top')) return 'histórico duplicado no cabeçalho';
            for (const sel of ['[data-dg="fav"]', '[data-dg="more"]']) {
              const r = rect(sel);
              if (r.top !== jogar.top || r.right > innerWidth) return 'ações fora da linha';
            }
            const dias = [...document.querySelectorAll('.fkd-bar')];
            if (dias.length !== 14 || dias.some(d => d.title.includes('não jogou') &&
                d.querySelector('i').getBoundingClientRect().height > 0)) return 'gráfico incorreto';
            return null;
          });
          if (erro) return width + ' px: ' + erro;
        }
      } finally {
        if (original) await page.setViewportSize(original);
      }
      // o .fkd-tab não carrega data-tab: confere a ordem pelo texto e abre pelo índice
      const nomes = await page.evaluate(`[...document.querySelectorAll('.fkd-game .fkd-tab')].map(b => b.innerText.trim())`);
      if (nomes.join('|') !== D_ABAS.join('|')) return `abas diferentes do esperado: ${nomes.join(', ')}`;
      return abas(page, D_ABAS.map((n, i) => [i, n]), i => `.fkd-game .fkd-tab >> nth=${i}`, '.fkd-game .fkd-panel');
    }
  },
  {
    id: 'fluxo-desk-jogo-acoes', tema: 'padrao', toca: TOCA_D,
    descricao: 'Desktop: Jogar presente, Favoritar marca e desmarca, Mais opções abre o menu numa camada e B fecha',
    rodar: async page => (await paginaDesk(page)) || acoes(page, { play: '.fkd-game [data-dg="play"]', fav: '.fkd-game [data-dg="fav"]', menu: '.fkd-game [data-dg="more"]', camada: '.fk-modal-backdrop' })
  },
  {
    id: 'fluxo-console-jogo-abas', tema: 'console', toca: TOCA_C,
    descricao: 'Console: cada aba da página do jogo (Conquistas, Atividade, Capturas, Saves, Mods, Sobre o jogo, Manual) mostra conteúdo e B volta à Visão geral',
    rodar: async page => (await paginaCon(page)) || abasCon(page, C_ABAS)
  },
  {
    id: 'fluxo-console-jogo-vazio', tema: 'console', toca: TOCA_C,
    descricao: 'Console: jogo sem dados mantém as mesmas oito abas marcadas como vazias; abas, cartões e avisos cabem em 1280×720, 1366×768 e 1920×1080',
    rodar: semDados
  },
  {
    id: 'fluxo-console-jogo-conquista-chega', tema: 'console', toca: TOCA_C,
    descricao: 'Console: com a página do jogo aberta, a conquista que chega muda junto o cartão, o número da aba e a lista, sem tirar o foco; o cartão separa por platina, ouro, prata e bronze e cabe em três tamanhos',
    rodar: conquistaChega
  },
  {
    id: 'fluxo-console-jogo-captura-setas', tema: 'console', toca: TOCA_C,
    descricao: 'Console: a captura ampliada do jogo tem uma seta de cada lado e nenhum botão embaixo; LB/RB e setas trocam e B fecha',
    rodar: async page => {
      const m = (await paginaCon(page)) || (await clicar(page, '.fkg [data-gcard="captures"]')); if (m) return m;
      if (!(await ate(page, `document.querySelectorAll('.fkg-shot').length >= 2`, 6000))) return 'o jogo da semente precisa de duas capturas';
      await page.locator('.fkg-shot').first().click({ timeout: 5000 });
      if (!(await ate(page, `(i => !!i && i.complete && i.naturalWidth > 0)(document.querySelector('.fkg-lb-img'))`, 6000))) return 'a captura não abriu';
      const tela = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
      try {
        for (const [width, height] of [[1280, 720], [1920, 1080]]) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(300);
          if (process.env.VARREDURA_PRINTS) await page.screenshot({ path: `${process.env.VARREDURA_PRINTS}/console-captura-${width}.png` });
          const ruim = await page.evaluate(`(() => { const q = s => document.querySelector('.fkg-lightbox ' + s), r = e => e.getBoundingClientRect(), img = r(q('.fkg-lb-img')), p = r(q('[data-lb-prev]')), n = r(q('[data-lb-next]')), foot = document.querySelector('.fkc-foot');
            if (document.querySelectorAll('.fkg-lightbox button').length !== 2) return 'sobrou botão além das duas setas';
            if (q('.fkg-lb-dialog').innerText.match(/Anterior|Próxima|Fechar/)) return 'sobrou texto de botão';
            if (p.right > img.left + 1 || n.left < img.right - 1) return 'as setas estão em cima da imagem';
            if (Math.abs((p.top + p.bottom) / 2 - (img.top + img.bottom) / 2) > 40) return 'as setas não estão no meio da altura';
            if (img.top < 0 || (foot && foot.getClientRects().length && img.bottom > r(foot).top)) return 'a imagem invade a legenda';
            return ''; })()`);
          if (ruim) return `${width}x${height}: ${ruim}`;
        }
      } finally { await page.setViewportSize(tela); }
      const conta = `document.querySelector('.fkg-lb-count').textContent.trim()`;
      const c1 = await page.evaluate(conta);
      await page.keyboard.press('ArrowRight');
      if (!(await ate(page, `${conta} !== ${JSON.stringify(c1)}`, 2000))) return 'a seta direita não trocou a captura';
      await page.locator('[data-lb-prev]').click({ timeout: 5000 });
      if (!(await ate(page, `${conta} === ${JSON.stringify(c1)}`, 2000))) return 'clicar na seta esquerda não voltou a captura';
      const dicas = await page.evaluate(`document.querySelector('.fkc-foot').innerText`);
      if (!/Outra captura/.test(dicas) || !/Fechar/.test(dicas)) return `a legenda não explica os botões: ${dicas}`;
      await page.keyboard.press('Enter'); // A não faz nada numa imagem
      if (!(await page.evaluate(`!!document.querySelector('.fkg-lightbox')`))) return 'A fechou a captura';
      await page.keyboard.press('Escape');
      return (await ate(page, `!document.querySelector('.fkg-lightbox') && !!document.querySelector('.fkg-shot.fx-focus')`, 3000)) ? null : 'B não fechou a captura ou o foco não voltou para ela';
    }
  },
  {
    id: 'fluxo-console-jogo-acoes', tema: 'console', toca: TOCA_C,
    descricao: 'Console: Jogar presente, Favoritar marca e desmarca, Opções abre o menu numa camada e B fecha',
    rodar: async page => (await paginaCon(page)) || acoes(page, { play: '.fkg [data-play]', fav: '.fkg [data-fav]', menu: '.fkg [data-gmenu]', camada: '.fkgm' })
  },
];
