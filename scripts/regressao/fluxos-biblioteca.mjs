// Core 1 da suíte: Biblioteca nos dois temas (plataformas, Toda a Biblioteca, Jogos Locais, busca e filtros, favoritos).
// Roda dentro do rodar.mjs junto dos fluxos.mjs. Os Jogos Locais vêm de semente-local.mjs (local-library.json falso).
import { ate, clicar, inicio, nav } from './fluxos.mjs';
import { LOCAIS } from './semente-local.mjs';

const DESK = ['renderer/fork/layouts/recomp-hub', 'renderer/fork/util/lazy-covers', 'renderer/fork/hub', 'main/fork/local-library', 'main.js'];
const CON = ['renderer/fork/theme/console-library', 'renderer/fork/theme/console', 'main/fork/local-library', 'main.js'];
// 16/12/2026: os casos da Biblioteca do Desktop falhavam desde a nightling.13 porque a Biblioteca ganhou abas e a gaveta
// Filtrar e ordenar; o roteiro foi refeito para a interface nova (aba Plataformas, Todos os jogos, filtros na gaveta).
const nomesLocais = LOCAIS.map(g => g.title);
const cartas = `[...document.querySelectorAll('#forkHub .rc-card')].filter(e => e.getClientRects().length)`;
const titulosCartas = `${cartas}.map(e => (e.querySelector('.rc-card-body') || e).textContent.trim())`;

// Desktop: Biblioteca na grade de plataformas. Desde a nightling.13 a Biblioteca tem abas (Plataformas, Coleções,
// Favoritos, Todos os jogos...) e lembra a última: o roteiro volta para a aba Plataformas antes de procurar a grade.
async function plataformasDesk(page) {
  const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'platforms')); if (m) return m;
  return (await ate(page, `(() => { if (document.querySelector('#forkHub [data-rcplat="all"]')) return true; const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]'); if (b) b.click(); return false; })()`)) ? null : 'grade de plataformas não montou';
}
// gaveta Filtrar e ordenar (nightling.13): abre se estiver fechada
async function gavetaDesk(page) {
  return (await ate(page, `(() => { if (document.querySelector('#forkHub [data-fkdl-sort]')) return true; const b = document.querySelector('#forkHub [data-fkdl-drawer-toggle]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); return false; })()`, 5000)) ? null : 'a gaveta Filtrar e ordenar não abriu';
}
async function abrirPlatDesk(page, id) {
  const m = await clicar(page, `#forkHub [data-rcplat="${id}"]`); if (m) return m;
  return (await ate(page, `${cartas}.length > 0`)) ? null : `a plataforma ${id} abriu sem jogos`;
}
// favorito no config em memória do app (o que a estrela grava)
const ehFav = id => `(((BS_FORK_BRIDGE.getConfig() || {}).ui || {}).favorites || []).includes(${JSON.stringify(id)})`;

// estrela da página do jogo: no Desktop é o [data-dg=fav]; no Console é o [data-fav] do topo (o mesmo do Y)
const estrela = (page, tema) => tema === 'console' ? page.locator('[data-fav]').filter({ visible: true }).first() : page.locator('[data-dg="fav"]').filter({ visible: true }).first();
async function clicarEstrela(page, tema) { try { await estrela(page, tema).click({ timeout: 5000 }); return null; } catch (e) { return 'clique na estrela: ' + String(e.message).split(String.fromCharCode(10))[0]; } }
async function alternarFav(page, id, tema = 'padrao') {
  const antes = await page.evaluate(ehFav(id));
  const m = await clicarEstrela(page, tema); if (m) return m;
  if (!(await ate(page, `${ehFav(id)} === ${!antes}`))) return `a estrela não ${antes ? 'desmarcou' : 'marcou'} o favorito`;
  const m2 = await clicarEstrela(page, tema); if (m2) return m2;
  return (await ate(page, `${ehFav(id)} === ${antes}`)) ? null : `a segunda estrela não voltou o favorito para ${antes}`;
}

// Console: Biblioteca numa aba pelo nome do botão
export async function bibConsole(page, aba) {
  await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
  if (!(await ate(page, `FORK_CONSOLE.getSection() === 'library' && FORK_CONSOLE_LIBRARY.isMounted()`))) return 'Biblioteca do Console não montou';
  // a barra de abas pode redesenhar logo depois do clique (contagens chegando, tema trocando): confere que a aba ficou ativa e tenta de novo
  for (let i = 0; i < 3; i++) {
    const alvo = page.locator('button, [role=tab]', { hasText: aba }).filter({ visible: true }).first();
    try { await alvo.click({ timeout: 5000 }); }
    catch { return `não achei a aba ${aba}`; }
    const ehAbaDaBarra = await alvo.evaluate(e => e.classList.contains('fkl-tab')).catch(() => false);
    if (!ehAbaDaBarra) return null;
    if (await ate(page, `[...document.querySelectorAll('.fkl-tab.sel')].some(e => ${aba}.test(e.textContent.trim()))`, 1500)) return null;
  }
  return `a aba ${aba} não ficou ativa depois do clique`;
}
const tiles = `[...document.querySelectorAll('.fkl-tile')].filter(e => e.getClientRects().length)`;
const nomesTiles = `${tiles}.map(e => (e.querySelector('.fkl-name') || e).textContent.trim())`;

export const FLUXOS_BIBLIOTECA = [
  {
    // Bug do ROG Ally (12/12/2026): jogo local sem capa, com ícone do .exe, saía com o cartão maior que os vizinhos
    // e o nome mais baixo. Os Jogos Locais da semente ganham o ícone do .exe no boot, como no app real.
    id: 'fluxo-desk-capa-sem-capa-alinhada', tema: 'padrao', toca: [...DESK, 'renderer/fork/fork.css'],
    descricao: 'Desktop: na fileira Adicionados recentemente o cartão do jogo sem capa tem o tamanho dos com capa e o nome na mesma linha',
    rodar: async page => {
      const m = await inicio(page, 'recomp-hub'); if (m) return m;
      // Os ícones do .exe dos Jogos Locais da semente saem no estágio 3 do boot, como no app real. A fileira do Início
      // não lista os locais da semente, então o preparo troca a arte de um cartão pela que o próprio renderGameRowHtml
      // emite para um jogo sem capa com ícone (FORK_LAZY_COVERS.fallbackHtml com o ícone real do E2E Gama).
      if (!(await ate(page, `!!FORK_LAZY_COVERS.iconOf(${JSON.stringify(LOCAIS[2].id)})`, 20000))) return "o ícone do .exe do jogo local não chegou";
      const sec = `document.querySelector('#forkHub .rc-row-sec[data-row="recent"]')`;
      if (!(await ate(page, `!!${sec}`))) return "a fileira Adicionados recentemente não montou";
      await page.evaluate(`${sec}.scrollIntoView({ block: 'center' })`);
      if (!(await ate(page, `${sec}.querySelectorAll('.rc-card-art > img').length >= 3`, 10000))) return "as capas da fileira não carregaram";
      await page.evaluate(`(() => { const art = ${sec}.querySelectorAll('.rc-card-art')[1]; art.firstElementChild.outerHTML = FORK_LAZY_COVERS.fallbackHtml(${JSON.stringify(LOCAIS[2].title)}, { id: ${JSON.stringify(LOCAIS[2].id)} }); art.closest('.rc-card').querySelector('.rc-card-title').textContent = ${JSON.stringify(LOCAIS[2].title)}; })()`);
      if (!(await ate(page, `!!${sec}.querySelector('.rc-card-art > .fk-cover-icon-card')`))) return "o cartão sem capa com ícone não montou";
      await page.waitForTimeout(300);
      const med = await page.evaluate(`(() => {
        const r = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: +b.width.toFixed(1), h: +b.height.toFixed(1), top: +b.top.toFixed(1) }; };
        return [...${sec}.querySelectorAll('.rc-card')].filter(c => c.getClientRects().length).map(c => ({
          semCapa: !!c.querySelector('.rc-card-art > .fk-cover-icon-card'),
          titulo: c.querySelector('.rc-card-title').textContent.trim(),
          card: r(c), arte: r(c.querySelector('.rc-card-art')), nome: r(c.querySelector('.rc-card-title'))
        }));
      })()`);
      console.log('  [capa-sem-capa] ' + JSON.stringify(med));
      const com = med.find(x => !x.semCapa), sem = med.filter(x => x.semCapa);
      const fora = (a, b) => Math.abs(a - b) > 1;
      for (const s of sem) {
        if (fora(s.arte.w, com.arte.w) || fora(s.arte.h, com.arte.h)) return `capa de "${s.titulo}" ${s.arte.w}x${s.arte.h} contra ${com.arte.w}x${com.arte.h} de "${com.titulo}"`;
        if (fora(s.card.h, com.card.h)) return `cartão de "${s.titulo}" com ${s.card.h} px de altura contra ${com.card.h} px`;
        if (fora(s.nome.top, com.nome.top)) return `nome de "${s.titulo}" em y=${s.nome.top} contra y=${com.nome.top} do vizinho com capa`;
      }
      return null;
    }
  },
  {
    id: 'fluxo-desk-bib-plataformas', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: grade de plataformas com Toda a Biblioteca e Jogos Locais; uma plataforma abre com a contagem do cartão',
    rodar: async page => {
      const m = await plataformasDesk(page); if (m) return m;
      const plats = await page.evaluate(`[...document.querySelectorAll('#forkHub [data-rcplat]')].map(e => ({ id: e.dataset.rcplat, n: parseInt((e.querySelector('.rcd-plat-count') || {}).textContent, 10) }))`);
      if (plats.length < 3) return `só ${plats.length} plataformas na grade`;
      if (!plats.some(p => p.id === 'local')) return 'Jogos Locais não aparece na grade';
      const alvo = plats.find(p => p.id !== 'all' && p.id !== 'local' && p.n > 0);
      if (!alvo) return 'nenhuma plataforma com jogos';
      const m2 = await abrirPlatDesk(page, alvo.id); if (m2) return m2;
      const n = await page.evaluate(`${cartas}.length`);
      if (n !== Math.min(alvo.n, 240)) return `${alvo.id} abriu ${n} jogos, o cartão dizia ${alvo.n}`;
      const m3 = await clicar(page, '#forkHub [data-rcback="platforms"]'); if (m3) return m3;
      return (await ate(page, `!!document.querySelector('#forkHub [data-rcplat="all"]')`)) ? null : 'Voltar não devolveu a grade';
    }
  },
  {
    id: 'fluxo-desk-bib-toda', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: Todos os jogos lista a biblioteca inteira, filtra por plataforma na gaveta e ordena',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'all')); if (m) return m;
      const total = await page.evaluate(`parseInt((document.querySelector('#forkHub [data-fkdl-tab="all"]') || {}).textContent.replace(/\\D+/g, ''), 10)`);
      if (!(await ate(page, `${cartas}.length === ${Math.min(total || 0, 240)}`, 8000))) return `Todos os jogos mostrou ${await page.evaluate(`${cartas}.length`)} de ${total}`;
      const g = await gavetaDesk(page); if (g) return g;
      const loc = `document.querySelector('#forkHub [data-fkdl-fgroup="platforms"][value="local"]')`;
      const n = await page.evaluate(`(() => { const c = ${loc}; const l = c && c.closest('label'); return l ? parseInt((l.querySelector('.fkdl-chk-n') || {}).textContent, 10) : null; })()`);
      if (n !== LOCAIS.length) return `filtro Jogos Locais com ${n}, esperava ${LOCAIS.length}`;
      // clique pelo DOM até o filtro valer: a gaveta redesenha quando as capas chegam
      if (!(await ate(page, `(() => { if (${cartas}.length === ${LOCAIS.length}) return true; const c = ${loc}; if (c && !c.checked) c.click(); return false; })()`, 8000))) return `filtro Jogos Locais deixou ${await page.evaluate(`${cartas}.length`)} jogos`;
      const ok = await ate(page, `(() => { const b = document.querySelector('#forkHub [data-fkdl-sort="played"]'); if (!b) return false; if (b.checked) return true; b.click(); return false; })()`, 8000);
      await page.evaluate(`(() => { const b = document.querySelector('#forkHub [data-fkdl-clear-all]'); if (b) b.click(); const c = document.querySelector('#forkHub [data-fkdl-drawer-close]'); if (c) c.click(); })()`);
      return ok ? null : 'Mais jogados não marcou';
    }
  },
  {
    id: 'fluxo-desk-bib-locais', tema: 'padrao', toca: [...DESK, 'main/fork/local-library'],
    descricao: 'Desktop: Jogos Locais lista os três jogos da local-library.json semeada',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'local')); if (m) return m;
      const t = await page.evaluate(titulosCartas);
      const falta = nomesLocais.filter(x => !t.some(y => y.includes(x)));
      return falta.length || t.length !== LOCAIS.length ? `Jogos Locais mostrou ${JSON.stringify(t)}` : null;
    }
  },
  {
    id: 'fluxo-desk-bib-busca', tema: 'padrao', toca: DESK,
    descricao: 'Desktop: busca da Biblioteca filtra sem acento, zera com termo sem jogo e volta ao limpar',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'all')); if (m) return m;
      const total = await page.evaluate(`${cartas}.length`);
      const busca = page.locator('#rcLibSearch');
      await busca.fill('e2e gama', { timeout: 5000 });
      const valor = await page.evaluate(`(document.getElementById('rcLibSearch') || {}).value`);
      if (valor !== 'e2e gama') return `a caixa de busca perdeu o texto digitado (ficou ${JSON.stringify(valor)}): a tela redesenhou por cima`;
      if (!(await ate(page, `${titulosCartas}.length === 1 && ${titulosCartas}[0].includes('E2E Gama')`, 10000))) return `busca E2E Gama deixou ${JSON.stringify(await page.evaluate(titulosCartas))}`;
      await busca.fill('lamina'); // o título semeado tem acento (Lâmina): a busca ignora acento e caixa
      if (!(await ate(page, `${cartas}.length >= 1 && ${titulosCartas}.every(x => /lâmina/i.test(x))`))) return `busca sem acento falhou: ${JSON.stringify(await page.evaluate(titulosCartas))}`;
      await busca.fill('zzzsemjogo');
      if (!(await ate(page, `${cartas}.length === 0`))) return 'termo sem jogo ainda mostra jogos';
      await busca.fill('');
      return (await ate(page, `${cartas}.length === ${total}`)) ? null : 'limpar a busca não devolveu a lista';
    }
  },
  {
    id: 'fluxo-desk-bib-favorito', tema: 'padrao', toca: [...DESK, 'renderer/fork/desktop/desktop-game'],
    descricao: 'Desktop: a estrela da página do jogo marca e desmarca o favorito',
    rodar: async page => {
      const m = (await plataformasDesk(page)) || (await abrirPlatDesk(page, 'local')); if (m) return m;
      await page.locator(`#forkHub .rc-card[data-gid="${LOCAIS[1].id}"]`).first().click({ timeout: 5000 });
      try { await page.locator('[data-dg="fav"]').filter({ visible: true }).first().waitFor({ timeout: 8000 }); } catch { return 'página do jogo sem a estrela'; }
      const r = await alternarFav(page, LOCAIS[1].id);
      await page.evaluate(`document.querySelector('.fkd-back') && document.querySelector('.fkd-back').click()`);
      return r;
    }
  },
  {
    id: 'fluxo-console-bib-plataformas', tema: 'console', toca: CON,
    descricao: 'Console: Plataformas lista Jogos Locais e abre a grade com os três jogos semeados',
    rodar: async page => {
      const m = await bibConsole(page, /^(Plataformas|Platforms)/); if (m) return m;
      if (!(await ate(page, `document.querySelectorAll('[data-plat]').length >= 3`))) return 'menos de 3 plataformas';
      try { await page.locator('[data-plat="local"]').first().click({ timeout: 5000 }); } catch { return 'Jogos Locais não aparece em Plataformas'; }
      if (!(await ate(page, `${tiles}.length === ${LOCAIS.length}`))) return `Jogos Locais abriu ${JSON.stringify(await page.evaluate(nomesTiles))}`;
      const t = await page.evaluate(nomesTiles);
      const falta = nomesLocais.filter(x => !t.includes(x));
      return falta.length ? `faltou ${falta.join(', ')}` : null;
    }
  },
  {
    id: 'fluxo-console-bib-todos', tema: 'console', toca: CON,
    descricao: 'Console: Todos os jogos mostra a biblioteca inteira, Jogos Locais incluídos',
    rodar: async page => {
      const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
      if (!(await ate(page, `FORK_CONSOLE_LIBRARY.getTab() === 'all' && ${tiles}.length > ${LOCAIS.length}`))) return `Todos os jogos com ${await page.evaluate(`${tiles}.length`)} jogos`;
      // a grade pode ser virtual: confere pelos dados da estante em vez de contar o DOM
      const temLocal = await page.evaluate(`(BS_FORK_BRIDGE.getShelves() || []).some(s => s.id === 'local' && s.games.length === ${LOCAIS.length})`);
      return temLocal ? null : 'a estante local não chegou com os jogos semeados';
    }
  },
  {
    id: 'fluxo-console-bib-favoritos', tema: 'console', toca: CON,
    descricao: 'Console: Favoritos mostra exatamente os favoritos do config',
    rodar: async page => {
      const m = await bibConsole(page, /^(Favoritos|Favorites)/); if (m) return m;
      const favs = await page.evaluate(`(((BS_FORK_BRIDGE.getConfig() || {}).ui || {}).favorites || []).length`);
      if (!favs) return 'a semente não trouxe favoritos';
      return (await ate(page, `FORK_CONSOLE_LIBRARY.getTab() === 'favorites' && ${tiles}.length === ${favs}`)) ? null : `Favoritos com ${await page.evaluate(`${tiles}.length`)} jogos, config tem ${favs}`;
    }
  },
  {
    id: 'fluxo-console-bib-favorito', tema: 'console', toca: [...CON, 'renderer/fork/desktop/desktop-game'],
    descricao: 'Console: a estrela da página do jogo marca e desmarca o favorito',
    rodar: async page => {
      const m = await bibConsole(page, /^(Plataformas|Platforms)/); if (m) return m;
      try { await page.locator('[data-plat="local"]').first().click({ timeout: 5000 }); } catch { return 'Jogos Locais não aparece em Plataformas'; }
      try { await page.locator('.fkl-tile', { hasText: LOCAIS[2].title }).first().click({ timeout: 5000 }); } catch { return `não achei ${LOCAIS[2].title}`; }
      try { await estrela(page, 'console').waitFor({ timeout: 8000 }); } catch { return 'página do jogo sem Favoritar'; }
      const r = await alternarFav(page, LOCAIS[2].id, 'console');
      await page.keyboard.press('Escape');
      return r;
    }
  },
];
