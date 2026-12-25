// Vitrine das coleções no Console (docs/COLECOES-DESTAQUE-PLAN.md, fatia 1): uma letra por tema, tudo dentro da tela em
// 720p, 768p e 1080p, controle sem beco sem saída e as capas sempre da coleção que está com o nome na tela.
import fs from 'node:fs';
import { ate, inicio } from './fluxos.mjs';

const PRINTS = process.env.VARREDURA_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(900); await page.screenshot({ path: `${PRINTS}/colecoes-${nome}.png` }); } };
const foco = `(e => e ? e.getAttribute('data-fx-id') || '' : '')(document.querySelector('.fkc .fx-focus'))`;
const nome = `document.querySelector('.fkcv-name').textContent`;
const TELAS = [[1280, 720], [1366, 768], [1920, 1080]];
// jogos de verdade da semente
const JOGOS = `[...new Set((BS_FORK_BRIDGE.getShelves() || []).filter(p => p.id !== 'all' && !p.isVirtualAll).flatMap(p => (p.games || []).filter(g => g.id && g.kind !== 'random').map(g => g.id)))]`;
const CANAL = 'fork:collections:list';

const NOMES = [['fighting', 'Jogos de luta'], ['rpg', 'RPGs'], ['racing', 'Corridas'], ['resident-evil', 'Resident Evil'], ['', 'Medal of Honor'], ['', 'Homem-Aranha e amigos do bairro'],
  ['horror', 'Terror'], ['', 'Dragon Ball Z'], ['', 'Grand Theft Auto'], ['platformer', 'Plataforma'], ['shooter', 'Tiro e Ação Tática'], ['action-adventure', 'Ação e Aventura'], ['', 'Vazia']];
const COLS = ids => NOMES.map(([presetKey, name], i) => ({
  id: `e2e-col-${i}`, name, kind: presetKey ? 'genre' : 'franchise', presetKey, cardBg: 'linear-gradient(155deg, #312e81 0%, #1e1b4b 60%, #0d0e11 100%)', coverUrl: /^(fighting|rpg|racing|resident-evil|action-adventure)$/.test(presetKey) ? `fork/collections/presets/${presetKey}.jpg` : '', coverFit: 'cover',
  description: i === 5 ? 'Uma descrição comprida de propósito, para ver se o texto cabe na coluna sem empurrar o botão para fora da tela do aparelho.' : 'Combates arcade, torneios 2D e arenas 3D mano a mano.',
  gameIds: name === 'Vazia' ? [] : ids.slice(i, i + 9)
}));

// A lista do processo principal volta ao que era no fim: os outros casos usam as coleções da semente
const trocarLista = (app, dados) => app.evaluate(({ ipcMain }, { canal, d }) => {
  const mapa = ipcMain._invokeHandlers;
  if (d) { if (!global.__e2eCols) global.__e2eCols = mapa.get(canal); mapa.set(canal, async () => ({ ok: true, data: d })); }
  else if (global.__e2eCols) { mapa.set(canal, global.__e2eCols); global.__e2eCols = null; }
}, { canal: CANAL, d: dados });

const abrirAba = `(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); FORK_CONSOLE.goSection('library'); document.querySelector('[data-ltab="collections"]').click(); })()`;
const recarregar = `(async () => { for (let i = 0; i < 40; i++) { await FORK_CONSOLE_COLLECTIONS.refresh(); if (document.querySelector('.fkcv')) return; await new Promise(r => setTimeout(r, 100)); } })()`;

// Tudo o que a pessoa lê está inteiro e dentro da tela
const cortado = `(() => { const r = e => e.getBoundingClientRect(), q = s => document.querySelector(s), fora = [];
  const abas = r(q('.fkl-tabs')), texto = r(q('.fkcv-copy')), capa = q('.fkcv-cover'), pe = r(q('.fkc-hint')).top;
  if (texto.top < abas.bottom) fora.push('o texto sobe nas abas');
  if (texto.bottom > pe - 4) fora.push('os botões descem no rodapé');
  if (capa && (r(capa).top < abas.bottom || r(capa).bottom > pe - 4)) fora.push('a capa invade as abas ou o rodapé');
  if (capa && r(capa).left < texto.right) fora.push('a capa cobre o texto');
  const b = [...document.querySelectorAll('.fkcv-btn')].map(r); if (Math.abs(b[0].top - b[1].top) > 2) fora.push('os botões quebraram em duas linhas');
  if (b.some(x => x.height < 44)) fora.push('botão baixo demais');
  const [vt, tc] = [...document.querySelectorAll('.fkcv-btn')].map(e => getComputedStyle(e)); // Ver tudo é o botão claro, com o mesmo canto do outro
  const claro = c => { const m = c.match(/[\\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3 > 180 && (m[3] === undefined || m[3] > .9); };
  if (!claro(vt.backgroundColor)) fora.push('Ver tudo perdeu o fundo claro: ' + vt.backgroundColor);
  if (vt.borderRadius !== tc.borderRadius) fora.push('cantos diferentes: ' + vt.borderRadius + ' e ' + tc.borderRadius);
  const n = q('.fkcv-name'); if (n.scrollWidth > n.clientWidth + 1) fora.push('o nome passa da coluna');
  if (n.offsetHeight > parseFloat(getComputedStyle(n).fontSize) * 2.4) fora.push('o nome tem mais de duas linhas');
  const tx = n.firstChild, rg = document.createRange();
  for (const m of tx.data.matchAll(/[^\\s-]+/g)) { rg.setStart(tx, m.index); rg.setEnd(tx, m.index + m[0].length); if (new Set([...rg.getClientRects()].map(r => Math.round(r.top))).size > 1) fora.push('palavra quebrada no meio: ' + m[0]); }
  if (document.querySelector('.fkcv-tile')) fora.push('a fileira de nomes voltou'); // o dono não quis (25/12/2026)
  return fora.join('; '); })()`;
const anel = `(() => { const el = document.querySelector('.fkc .fx-focus'); if (!el) return 'sem foco'; const r = el.getBoundingClientRect(), F = 6;
  if (r.left < F || r.right > innerWidth - F) return 'fora da tela: ' + r.left + ' a ' + r.right;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
    const b = p.getBoundingClientRect(); if (r.left - F < b.left - .5 || r.top - F < b.top - .5 || r.right + F > b.right + .5 || r.bottom + F > b.bottom + .5) return 'cortado por ' + p.className; }
  return ''; })()`;

async function naVitrine(page, h, fn) {
  const antes = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
  await inicio(page, 'console');
  const ids = await page.evaluate(JOGOS);
  if (ids.length < 20) return `a semente trouxe só ${ids.length} jogos`;
  try {
    await trocarLista(h.app, { collections: COLS(ids), suggestions: [], presets: [] });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(`window.FORK_LUCKY_THEME && FORK_LUCKY_THEME.deactivate()`); // o tema raro sorteado troca a letra de tudo
    await page.evaluate(abrirAba);
    await page.evaluate(recarregar);
    if (!(await ate(page, `!!document.querySelector('.fkcv') && document.querySelectorAll('.fkcv-dot').length === ${NOMES.length}`, 5000))) return 'a vitrine não abriu';
    await page.evaluate(`document.querySelector('[data-cs-open]').focus()`);
    await page.evaluate(`document.fonts.ready`);
    return await fn();
  } finally {
    await trocarLista(h.app, null);
    await page.setViewportSize(antes);
    await page.evaluate(`(async () => { await FORK_CONSOLE_COLLECTIONS.refresh(); FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); })()`).catch(() => {});
  }
}
const tecla = async (page, k, ms = 160) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
async function naColecao(page, i) {
  for (let n = 0; n < 40; n++) {
    const em = NOMES.map(c => c[1]).indexOf(await page.evaluate(nome));
    if (em === i) return '';
    await tecla(page, em < i ? 'ArrowDown' : 'ArrowUp', 90);
  }
  return `não cheguei a ${NOMES[i][1]}: ${await page.evaluate(nome)}`;
}
const TOCA = ['renderer/fork/theme/console-col-show', 'renderer/fork/theme/console-collections', 'renderer/fork/theme/console-library', 'renderer/fork/theme/focus-engine'];

export const FLUXOS_COLECOES = [
  {
    id: 'fluxo-console-vitrine-colecoes', tema: 'console', toca: TOCA,
    descricao: 'Console: a vitrine das coleções cabe inteira em 720p, 768p e 1080p, sem a fileira de nomes, cada tema com a sua letra e o contorno sempre inteiro',
    rodar: (page, h) => naVitrine(page, h, async () => {
      const fontes = {};
      for (const [width, height] of TELAS) {
        await page.setViewportSize({ width, height });
        // em 720p (a tela do Ally) todas; nas outras, a letra mais larga, o nome e o texto mais longos e a vazia
        for (const i of NOMES.map((_, k) => k).filter(k => height === 720 || [0, 2, 3, 5, 12].includes(k))) {
          const e = await naColecao(page, i); if (e) return `${height}: ${e}`;
          await page.waitForTimeout(140);
          if ((await page.evaluate(foco)) !== 'cs-open') return `${height}: trocar de coleção tirou o foco de Ver tudo: ${await page.evaluate(foco)}`;
          const c = (await page.evaluate(cortado)) || (await page.evaluate(anel));
          if (c) { await print(page, `falha-${height}-${i}`); return `${height}, ${NOMES[i][1]}: ${c}`; }
          const ic = await page.evaluate(`(r => r ? Math.min(r.width, r.height) : 0)((e => e && e.getBoundingClientRect())(document.querySelector('.fkcv-text .fkcv-ico, .fkcv .fkcv-ico')))`);
          if (ic < 40) return `${height}, ${NOMES[i][1]}: ícone sem tamanho (${ic})`;
          fontes[NOMES[i][1]] = await page.evaluate(`(f => [f, document.fonts.check('24px "' + f + '"')])(getComputedStyle(document.querySelector('.fkcv-name')).fontFamily.split(',')[0].replace(/"/g, ''))`);
          if ([0, 2, 5].includes(i) || height === 720) await print(page, `${height}-${NOMES[i][1]}`);
        }
      }
      for (const [n, f] of [['Jogos de luta', 'Bangers'], ['RPGs', 'Cinzel Decorative'], ['Corridas', 'Racing Sans One'], ['Terror', 'Creepster'], ['Tiro e Ação Tática', 'Black Ops One'], ['Plataforma', 'Press Start 2P'], ['Medal of Honor', 'Black Ops One']]) if (fontes[n][0] !== f) return `letra errada em ${n}: ${fontes[n][0]}`;
      const sem = Object.entries(fontes).filter(([, f]) => !f[1]); if (sem.length) return `letra não carregou: ${JSON.stringify(sem)}`;
      return (await page.evaluate(`!!document.querySelector('.fkcv-bg-l.on')`)) ? null : 'a vitrine ficou sem fundo';
    })
  },
  {
    id: 'fluxo-console-vitrine-controle', tema: 'console', toca: TOCA,
    descricao: 'Console: na vitrine, cima e baixo trocam a coleção, esquerda e direita andam nos botões e nas capas, A abre, B volta à mesma coleção, X edita e a grade continua em Todas as coleções',
    rodar: (page, h) => naVitrine(page, h, async () => {
      let e = await naColecao(page, 0); if (e) return e;
      await tecla(page, 'ArrowLeft');
      if ((await page.evaluate(foco)) !== 'cs-open') return `esquerda em Ver tudo saiu da linha: ${await page.evaluate(foco)}`;
      if (!/Trocar coleção/.test(await page.evaluate(`document.querySelector('.fkc-foot').innerText`))) return 'o rodapé não diz como trocar de coleção';
      // direcional segurado: o nome acompanha e, ao parar, as capas são as da coleção na tela
      for (let i = 0; i < 7; i++) await tecla(page, 'ArrowDown', 25);
      const esperado = NOMES[7][1];
      if (!(await ate(page, `${nome} === '${esperado}' && ${foco} === 'cs-open'`, 2000))) return `segurar para baixo parou em ${await page.evaluate(nome)} com foco em ${await page.evaluate(foco)}`;
      const capas = `[...document.querySelectorAll('.fkcv-cover')].map(b => b.getAttribute('data-fx-id')).sort().join('|')`;
      const certas = COLS(await page.evaluate(JOGOS))[7].gameIds.map(id => `cs-${id}`).sort().join('|');
      if (!(await ate(page, `${capas} === ${JSON.stringify(certas)} && !document.querySelector('.fkcv-covers.is-wait')`, 2000))) return 'as capas não são as da coleção que está na tela';
      if ((await page.evaluate(`[...document.querySelectorAll('.fkcv-dot')].findIndex(b => b.classList.contains('is-on'))`)) !== 7) return 'a marca da posição não acompanhou';
      await tecla(page, 'ArrowRight');
      if ((await page.evaluate(foco)) !== 'cs-all') return `a direita de Ver tudo não é Todas as coleções: ${await page.evaluate(foco)}`;
      for (let i = 0; i < 11; i++) { await tecla(page, 'ArrowRight', 90); const a = await page.evaluate(anel); if (a) { await print(page, 'falha-capa'); return `contorno da capa ${i}: ${a}`; } }
      if (!(await page.evaluate(`document.querySelector('.fkc .fx-focus').matches('.fkcv-cover:last-child')`))) return 'a direita não foi até a última capa, ou passou dela';
      await print(page, 'capas');
      await tecla(page, 'ArrowDown');
      if ((await page.evaluate(nome)) !== NOMES[8][1] || (await page.evaluate(foco)) !== 'cs-open') return `baixo numa capa não foi para a próxima coleção: ${await page.evaluate(nome)}, ${await page.evaluate(foco)}`;
      await tecla(page, 'ArrowUp');
      await tecla(page, 'Enter', 400);
      if (!(await page.evaluate(`(document.querySelector('.fkcol-hero h1') || {}).textContent === '${esperado}'`))) return 'A não abriu a coleção';
      await tecla(page, 'Escape', 400);
      if (!(await ate(page, `!!document.querySelector('.fkcv') && ${nome} === '${esperado}' && ${foco} === 'cs-open'`, 2000))) return `B não voltou à mesma coleção: ${await page.evaluate(foco)}`;
      await tecla(page, 'ArrowRight'); await tecla(page, 'Enter', 400);
      if ((await page.evaluate(`document.querySelectorAll('.fkcol-card').length`)) !== NOMES.length || !(await page.evaluate(`!!document.querySelector('[data-col-new]')`))) return 'a grade não mostra todas as coleções e o botão Nova coleção';
      await tecla(page, 'Escape', 400);
      if ((await page.evaluate(foco)) !== 'cs-all') return `B na grade não voltou à vitrine: ${await page.evaluate(foco)}`;
      // limite do plano: a tela responde ao direcional em até 50 ms (mediana, contando o desenho do texto)
      e = await naColecao(page, 0); if (e) return e;
      const ms = await page.evaluate(`(async () => { const v = []; for (let i = 0; i < 10; i++) { const a = performance.now(); FORK_CONSOLE_COLLECTIONS.handleAction('down'); document.querySelector('.fkcv-name').offsetHeight; v.push(performance.now() - a); await new Promise(r => setTimeout(r, 300)); } return v.sort((x, y) => x - y)[5]; })()`);
      if (process.env.VARREDURA_PRINTS) console.log(`troca de coleção: ${ms.toFixed(1)} ms`);
      if (ms > 50) return `trocar de coleção levou ${ms.toFixed(1)} ms (limite 50)`;
      e = await naColecao(page, NOMES.length - 1); if (e) return e;
      await tecla(page, 'ArrowDown');
      if ((await page.evaluate(nome)) !== 'Vazia' || (await page.evaluate(foco)) !== 'cs-open') return 'baixo na última coleção saiu dela';
      if (!/Nenhum jogo/.test(await page.evaluate(`document.querySelector('.fkcv-covers').innerText`))) return 'a coleção vazia não avisa';
      e = await naColecao(page, 1); if (e) return e;
      await page.evaluate(`FORK_CONSOLE_COLLECTIONS.handleAction('x')`);
      if (!(await ate(page, `[...document.querySelectorAll('.fkcol-layer:not([hidden]) input')].some(i => i.value === 'RPGs')`, 3000))) return 'X não abriu o editor da coleção na tela';
      await tecla(page, 'Escape', 400);
      if (!(await page.evaluate(`!!document.querySelector('.fkcv') && ${nome} === 'RPGs'`))) return 'fechar o editor não voltou à vitrine';
      await naColecao(page, 0); await tecla(page, 'ArrowUp');
      if (!(await page.evaluate(`document.querySelector('.fkc .fx-focus').getAttribute('data-fx-group') === 'lib-tabs'`))) return `cima na primeira coleção não foi às ferramentas da aba: ${await page.evaluate(foco)}`;
      await tecla(page, 'ArrowDown');
      if (!(await page.evaluate(`!!document.querySelector('.fkcv .fx-focus')`))) return 'baixo nas ferramentas não voltou à vitrine';
      await page.mouse.move(300, 300); await page.mouse.wheel(0, 120);
      if (!(await ate(page, `${nome} === 'RPGs'`, 1500))) return 'a roda do mouse não troca a coleção';
      const meio = await page.evaluate(`(r => [r.left + 80, r.top + 80])(document.querySelector('.fkcv-covers').getBoundingClientRect())`);
      await page.waitForTimeout(300); await page.mouse.move(...meio); await page.mouse.wheel(0, 200);
      if (!(await ate(page, `document.querySelector('.fkcv-covers').scrollLeft > 20 && ${nome} === 'RPGs'`, 1500))) return 'a roda sobre as capas não anda nelas';
      // clique num ponto com o foco numa capa: o foco não some junto com ela
      await page.evaluate(`document.querySelector('.fkcv .fx-focus') || FORK_CONSOLE_COLLECTIONS.handleAction('down')`);
      await tecla(page, 'ArrowRight'); await tecla(page, 'ArrowRight');
      await page.evaluate(`document.querySelectorAll('.fkcv-dot')[4].click()`); await page.waitForTimeout(400);
      if ((await page.evaluate(foco)) !== 'cs-open') return `clicar num ponto com o foco numa capa perdeu o foco: ${await page.evaluate(foco) || 'nenhum'}`;
      // entrar na aba antes de a lista chegar: a grade vazia vira vitrine com o foco ainda na tela
      const semFoco = await page.evaluate(`(async () => { FORK_CONSOLE.goSection('home'); FORK_CONSOLE_COLLECTIONS.esquecer(); FORK_CONSOLE.goSection('library'); document.querySelector('[data-ltab="collections"]').click(); if (document.querySelector('.fkcv')) return 'a vitrine já estava na tela, o caso não testou nada'; FORK_CONSOLE_COLLECTIONS.handleAction('down');
        const antes = (document.querySelector('.fkc .fx-focus') || { getAttribute: () => '' }).getAttribute('data-fx-id');
        for (let i = 0; i < 50 && !document.querySelector('.fkcv'); i++) await new Promise(r => setTimeout(r, 100));
        const f = document.querySelector('.fkcv .fx-focus'); return f ? '' : 'antes ' + antes + ', depois nenhum'; })()`);
      return semFoco ? `a vitrine entrou sem foco: ${semFoco}` : null;
    })
  }
];
