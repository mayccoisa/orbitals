// Fluxos de tela do Orbitals Game em Playwright: o roteiro que os agentes faziam à mão pelo CDP na conferência da 1.28.0.
// Roda dentro do scripts/regressao/rodar.mjs (mesmo app, mesmo perfil semeado, mesmo print por caso).
// Caso: { id, tema, toca: [prefixos de arquivo que o afetam], descricao, rodar(page, h) -> null (passou) | motivo }.
// O campo toca é o que o checar.mjs --versao usa para escolher os casos pelo diff desde a última tag.

const visivel = sel => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getClientRects().length)`;
const ESTADO_JOGO = `({ fkd: [...document.querySelectorAll('.fkd-game')].some(e => e.getClientRects().length), det: document.getElementById('app').classList.contains('details-open') })`;

// espera até a expressão ficar verdadeira no DOM do app
// laço próprio de page.evaluate a cada 100 ms: o waitForFunction deixou de reavaliar expressões que já eram verdadeiras
// no app (visto em 06/12/2026 na busca da Biblioteca); um erro de avaliação no meio de um redesenho conta como falso
export async function ate(page, expr, ms = 5000) {
  const fim = Date.now() + ms;
  for (;;) {
    try { if (await page.evaluate(expr)) return true; } catch { /* página redesenhando ou recarregando: tenta de novo */ }
    if (Date.now() >= fim) return false;
    await new Promise(r => setTimeout(r, 100));
  }
}
// A aba Coleções abre na vitrine; cartões, Sugestões e Nova coleção ficam na grade "Todas as coleções"
export const ABRE_GRADE_COLECOES = `(async () => { for (let i = 0; i < 60 && !document.querySelector('.fkcv'); i++) await new Promise(r => setTimeout(r, 100));
  const b = document.querySelector('[data-cs-all]'); if (b) b.click(); })()`;

export async function clicar(page, sel) {
  try { await page.locator(sel).filter({ visible: true }).first().click({ timeout: 5000 }); return null; }
  catch { return `não achei ${sel} visível`; }
}
// Pronto = tema Padrão montado e as estantes carregadas (chegam uns 3 s depois do resto do boot).
// O app recarrega a janela ao trocar idioma: depois da troca, espera tudo isso de novo.
async function pronto(page) {
  await page.waitForLoadState('domcontentloaded');
  return ate(page, `!!(window.FORK_HUB && FORK_HUB.getTheme() === 'padrao' && window.BS_FORK_BRIDGE && BS_FORK_BRIDGE.getConfig && BS_FORK_BRIDGE.getConfig() && document.readyState === 'complete' && (BS_FORK_BRIDGE.getShelves() || []).some(x => x.games && x.games.length))`, 20000);
}
// Estado conhecido no começo de todo fluxo do Desktop: sem camada, idioma pt (a semente já grava pt; trocar recarrega)
// e o layout pedido montado. No recomp-hub volta também para o Início.
export async function inicio(page, layout) {
  if (!(await pronto(page))) return 'o app não ficou pronto';
  const lang = await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); return FORK_I18N.current(); })()`);
  if (lang !== 'pt') {
    await Promise.all([page.waitForEvent('load', { timeout: 20000 }).catch(() => {}), page.evaluate(`FORK_I18N.set('pt')`).catch(() => {})]);
    if (!(await pronto(page))) return 'o app não voltou depois de trocar o idioma para pt';
  }
  // a promessa do setLayout às vezes se perde (página redesenhada no meio: 'Resulting promise was garbage collected'): tenta de novo
  for (let i = 0; ; i++) {
    try { await page.evaluate(`(async () => { if (FORK_HUB.getLayout() !== '${layout}' || '${layout}' === 'recomp-hub') await FORK_HUB.setLayout('${layout}', false); })()`); break; }
    catch (e) { if (i >= 2) throw e; if (!(await pronto(page))) return 'o app não ficou pronto ao trocar o layout'; }
  }
  if (layout !== 'recomp-hub') return null;
  if (!(await ate(page, `!!${visivel('#forkHub [data-nav="home"]')}`))) return 'menu lateral não montou';
  return clicar(page, '#forkHub [data-nav="home"]');
}
// Biblioteca do Desktop na aba Plataformas (a Biblioteca lembra a última aba desde a nightling.13) e abre uma plataforma
export async function platDesk(page, id) {
  const m = await nav(page, 'platforms'); if (m) return m;
  if (!(await ate(page, `(() => { if (document.querySelector('#forkHub [data-rcplat="${id}"]')) return true; const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]'); if (b) b.click(); return false; })()`))) return `a plataforma ${id} não apareceu na grade`;
  return clicar(page, `#forkHub [data-rcplat="${id}"]`);
}
export async function nav(page, n) {
  const m = await clicar(page, `#forkHub [data-nav="${n}"]`); if (m) return m;
  return (await ate(page, `!!document.querySelector('#forkHub [data-nav="${n}"].active, #forkHub .rc-nav-item.active[data-nav="${n}"]')`, 3000)) || n === 'profile' ? null : `a seção ${n} não acendeu`;
}
// toda entrada de jogo do Desktop termina na página .fkd-game, nunca no painel antigo (#app.details-open)
async function abriuPagina(page) {
  await ate(page, `${ESTADO_JOGO}.fkd || ${ESTADO_JOGO}.det`);
  const e = await page.evaluate(ESTADO_JOGO);
  const r = e.fkd && !e.det ? null : `esperava .fkd-game sem details-open, veio ${JSON.stringify(e)}`;
  await page.evaluate(`document.querySelector('.fkd-back') && document.querySelector('.fkd-back').click()`);
  await ate(page, `!${ESTADO_JOGO}.fkd`, 2000);
  return r;
}
function entrada(id, descricao, toca, layout, abrir) {
  return { id, tema: 'padrao', descricao, toca: ['renderer/fork/desktop/', 'renderer/fork/hub', ...toca],
    rodar: async page => (await inicio(page, layout)) || (await abrir(page)) || abriuPagina(page) };
}

const PT_SOLTO = /[ãõçáéíóúâêô]|\b(não|jogo|jogos|para|com|sem|mais|você|hoje|nenhum|nenhuma|abrir|salvar|voltar)\b/i;
// notícias e promoções vêm de feed externo (IGN, Mercado Livre...) na língua da fonte: são dado, não interface
const FORA = '[translate=no],[data-no-i18n],.rc-news-card,.rc-deal-card,.rc-promo-card';
// visível = tem caixa e não está coberto por outra camada (o HUD da Prateleira fica por baixo do menu lateral)
const textosVisiveis = `(() => { const out = [], FORA = ${JSON.stringify(FORA)};
  const visto = el => { if (!el.getClientRects().length) return false; const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true; const top = document.elementFromPoint(x, y); return !top || el.contains(top) || top.contains(el); };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); const el = n.parentElement; if (t && el && !el.closest(FORA) && visto(el)) out.push(t); }
  for (const el of document.querySelectorAll('[title],[aria-label],[placeholder]')) if (!el.closest(FORA) && visto(el)) for (const a of ['title', 'aria-label', 'placeholder']) { const v = el.getAttribute(a); if (v) out.push(v); }
  return out; })()`;
// títulos de jogo da semente são nomes próprios em português: não contam como texto solto; também não contam
// o provedor fictício das conquistas da semente (Demonstração) e o nome nativo do idioma no seletor
const TITULOS = ['Demonstração', 'Português (Brasil)', 'Lâmina', 'Corrida', 'Guardiões', 'Cidade', 'Ecos', 'Torneio', 'Pirata', 'Nevasca', 'Golems', 'Arena', 'Contos', 'Rally', 'Sombra', 'Jardim', 'Raposa', 'Fábrica', 'Ilha', 'Duelo', 'Monte', 'Correio', 'Aventura', 'Pescador', 'Labirinto', 'Feira'];

// Troca os dois IPC dos atalhos (main/fork/desktop-shortcut.js) por respostas fixas: o app pelo código diria
// "Disponível no app instalado" e o botão não apareceria; nada é escrito na Área de Trabalho nem no Menu Iniciar.
async function stubAtalhos(app) {
  await app.evaluate(({ ipcMain }) => {
    global.__e2eAtalhos = 0;
    const has = { desktop: false, startMenu: false };
    ipcMain.removeHandler('fork:shortcuts:state');
    ipcMain.removeHandler('fork:shortcuts:create');
    // o preload espera o envelope { ok, data } do handle do main/fork/index.js
    ipcMain.handle('fork:shortcuts:state', () => ({ ok: true, data: { available: true, reason: '', has: { ...has } } }));
    ipcMain.handle('fork:shortcuts:create', () => {
      global.__e2eAtalhos++;
      return { ok: true, data: { ok: true, reason: '', created: { desktop: true, startMenu: true }, errors: {}, msg: 'Atalhos criados (e2e)' } };
    });
  });
}

export const FLUXOS = [
  {
    // Loja, Capturas, Jogos Locais e Atividade saíram do boot (util/modulos-sob-demanda.js, 20/12/2026): o menu do Desktop tem de carregar e desenhar
    id: 'fluxo-desk-loja-capturas-sob-demanda', tema: 'padrao',
    toca: ['renderer/fork/util/modulos-sob-demanda', 'renderer/fork/store/', 'renderer/fork/captures/', 'renderer/fork/local/', 'renderer/fork/activity/', 'renderer/index.html'],
    descricao: 'Desktop: Capturas, Loja, Jogos Locais e Atividade, que carregam só quando abrem, chegam pelo menu lateral e desenham a tela',
    rodar: async page => {
      const m = await inicio(page, 'recomp-hub'); if (m) return m;
      for (const [secao, global, nome, marca] of [
        ['captures', 'FORK_CAPTURES', 'Capturas', '.fk-cap-toolbar'],
        ['store', 'FORK_STORE', 'Loja', '.rcd-store-bar'],
        ['activity', 'FORK_ACTIVITY', 'Atividade', '.fk-act-layout']
      ]) {
        const mNav = await nav(page, secao); if (mNav) return mNav;
        if (!(await ate(page, `!!window.${global} && !window.${global}.__esboco`, 6000))) return `${nome} não carregou ao abrir pelo menu`;
        if (!(await ate(page, `!!document.querySelector('#rcMain ${marca}')`, 6000))) return `${nome} carregou mas não desenhou a tela`;
      }
      const mPlat = await nav(page, 'platforms'); if (mPlat) return mPlat;
      const mLoc = await clicar(page, '#rcMain [data-open-local]'); if (mLoc) return mLoc;
      if (!(await ate(page, `!!window.FORK_LOCAL_LIB && !window.FORK_LOCAL_LIB.__esboco`, 6000))) return 'Jogos Locais não carregou ao abrir pela Biblioteca';
      if (!(await ate(page, `!!document.querySelector('.fk-loc-lib-wrap, .fk-loc-rows, .fk-loc-note')`, 6000))) return 'Jogos Locais carregou mas não desenhou o modal';
      await page.evaluate(`FORK_LOCAL_LIB.closeModal()`);
      return null;
    }
  },
  entrada('fluxo-desk-menu-rapido', 'Menu rápido da Prateleira abre a página do jogo', ['renderer/shelf', 'renderer/fork/shelf'], 'shelf3d', async page => {
    // Detalhes só abre com a Prateleira em navegação (mode browse); logo depois de trocar o layout ela ainda está entrando
    if (!(await ate(page, `!!(window.Shelf && Shelf._qs && Shelf._qs().g && Shelf._qs().mode === 'browse')`, 10000))) return 'Prateleira sem jogo em foco';
    await page.evaluate(`Shelf.quickMenu()`);
    if (!(await ate(page, `Shelf._qs().open`))) return 'menu rápido não abriu';
    // o menu entra animado e só arma os itens no fim da entrada: espera a animação acabar antes do clique
    await ate(page, `!!document.querySelector('#quickMenu [data-k=det]') && !document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity && a.effect.target && a.effect.target.closest && a.effect.target.closest('#quickMenu'))`);
    return clicar(page, '#quickMenu [data-k=det]');
  }),
  entrada('fluxo-desk-tecla-i', 'Tecla I na Prateleira 3D abre a página do jogo', ['renderer/shelf', 'renderer/fork/shelf', 'renderer/input'], 'shelf3d', async page => {
    if (!(await ate(page, `!!(window.Shelf && Shelf._qs && Shelf._qs().g && Shelf._qs().mode === 'browse') && !FORK_HUB.isOpen()`, 10000))) return 'Prateleira sem jogo em foco';
    await page.keyboard.press('i');
    return null;
  }),
  entrada('fluxo-desk-busca-biblioteca', 'Busca da Biblioteca abre a página do jogo', ['renderer/fork/desktop/desktop-library'], 'recomp-hub', async page => {
    // Biblioteca abre na grade de plataformas; a busca mora dentro de Toda a Biblioteca
    const m = (await platDesk(page, 'all')); if (m) return m;
    await page.locator('#rcLibSearch').fill('Duelo', { timeout: 5000 });
    await page.locator('#forkHub .rc-card', { hasText: 'Duelo' }).first().click({ timeout: 5000 });
    return null;
  }),
  entrada('fluxo-desk-atividade', 'Atividade abre a página do jogo', ['renderer/fork/desktop/desktop-activity', 'renderer/fork/activity'], 'recomp-hub', async page => {
    return (await nav(page, 'activity')) || clicar(page, '#forkHub [data-open-gid]');
  }),
  entrada('fluxo-desk-perfil', 'Perfil abre a página do jogo', ['renderer/fork/desktop/desktop-profile', 'renderer/fork/profile'], 'recomp-hub', async page => {
    return (await nav(page, 'profile')) || clicar(page, '#forkHub [data-dpf-game]');
  }),
  {
    id: 'fluxo-desk-config-secoes', tema: 'padrao', toca: ['renderer/fork/desktop/desktop-settings', 'renderer/fork/cloud/', 'renderer/fork/consoleboot/'],
    descricao: 'Configurações: nenhuma seção abre em branco nem lança erro (Nuvem, Conquistas, Memory Card, Modo Console...)',
    rodar: async page => {
      const erros = [];
      page.on('pageerror', e => erros.push(e.message));
      const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')); if (m) return m;
      if (!(await ate(page, `!!document.querySelector('.fkds-nav-btn')`))) return 'Configurações sem menu de seções';
      const secoes = await page.evaluate(`[...document.querySelectorAll('.fkds-nav-btn')].map(b => b.dataset.dsSec || b.textContent.trim())`);
      const vazias = [];
      for (let i = 0; i < secoes.length; i++) {
        await page.locator('.fkds-nav-btn').nth(i).click();
        await ate(page, `(() => { const b = document.querySelectorAll('.fkds-nav-btn')[${i}]; return !!b && b.classList.contains('active'); })()`, 3000);
        const n = await page.evaluate(`(() => { const p = document.querySelector('.fkds-body, .fkds-content, .fkds-main') || document.querySelector('#forkHub'); return p ? p.innerText.trim().length : 0; })()`);
        if (n < 40) vazias.push(secoes[i]);
      }
      if (vazias.length) return 'seção em branco: ' + vazias.join(', ');
      return erros.length ? 'erro na página: ' + erros[0] : null;
    }
  },
  {
    // PR #2 (docs/APP-INSTALADO-PLAN.md): o botão existe e chama o IPC; o IPC é um stub, nenhum atalho nasce na máquina
    id: 'fluxo-config-criar-atalhos', tema: 'padrao', toca: ['renderer/fork/desktop/desktop-settings', 'renderer/fork/theme/console-settings', 'main/fork/desktop-shortcut', 'preload.js'],
    descricao: 'Configurações dos dois modos: o botão Criar atalhos existe e chama o IPC (stub, sem criar atalho)',
    rodar: async (page, h) => {
      if (!h.app) return 'o roteiro não recebeu o app do Electron para o stub do IPC';
      await stubAtalhos(h.app);
      let m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')) || (await clicar(page, '[data-ds-sec="updates"]')); if (m) return m;
      const btn = '[data-ds-act="createShortcuts"]:not([disabled])';
      if (!(await ate(page, `!!document.querySelector('${btn}')`, 5000))) return 'Desktop: sem o botão Criar atalhos ativo em Atualizações';
      m = await clicar(page, btn); if (m) return m;
      if (!(await ate(page, `document.getElementById('forkHub').innerText.includes('Atalhos criados (e2e)')`, 5000))) return 'Desktop: o clique não mostrou a resposta do IPC';
      if ((await h.app.evaluate(() => global.__e2eAtalhos)) !== 1) return 'Desktop: o IPC fork:shortcuts:create não foi chamado uma vez';
      // Console: a mesma linha, como ação (a nota "Disponível no app instalado" é o caso sem o app empacotado)
      await page.evaluate(`FORK_HUB.setTheme('console', false)`);
      if (!(await ate(page, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted())`, 15000))) return 'o Console não montou';
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
      // as Configurações do Console são uma camada própria (console-settings.js), carregada sob demanda
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'Console: as Configurações não carregaram';
      await page.evaluate(`FORK_CONSOLE_SETTINGS.open({ category: 'updates' })`);
      const linha = '.fkcs-row[data-cfg="app.shortcuts"]';
      if (!(await ate(page, `!!document.querySelector('${linha}') && document.querySelector('${linha}').innerText.includes('Criar atalhos')`, 8000))) {
        const visto = await page.evaluate(`(() => { const r = document.querySelector('${linha}'); return r ? r.innerText.slice(0, 80) : 'sem a linha'; })()`);
        return 'Console: sem o botão Criar atalhos (' + visto + ')';
      }
      await page.locator(linha).first().click({ timeout: 5000 }).catch(() => {});
      if (!(await ate(page, `document.body.innerText.includes('Atalhos criados (e2e)')`, 5000))) return 'Console: o clique não mostrou a resposta do IPC';
      const n = await h.app.evaluate(() => global.__e2eAtalhos);
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_HUB.setTheme('padrao', false); })()`); // o próximo caso do tema padrao começa no Desktop
      await ate(page, `FORK_HUB.getTheme() === 'padrao'`, 8000);
      return n === 2 ? null : 'Console: o IPC fork:shortcuts:create não foi chamado';
    }
  },
  {
    id: 'fluxo-desk-idioma-en', tema: 'padrao', toca: ['renderer/fork/i18n', 'renderer/i18n', 'renderer/fork/desktop/', 'renderer/fork/hub'],
    descricao: 'Trocar o idioma pela tela em Configurações deixa o fork sem português solto',
    rodar: async page => {
      let m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')); if (m) return m;
      if (!(await ate(page, `!!document.querySelector('[data-ds-lang-toggle], [data-ds-lang="en"]')`, 2000))) await clicar(page, '.fkds-nav-btn[data-ds-sec=general]');
      // desde a nightling.13 o idioma é um menu suspenso: abre antes de escolher
      if (!(await page.evaluate(`!!document.querySelector('[data-ds-lang="en"]')`))) { m = await clicar(page, '[data-ds-lang-toggle]'); if (m) return m; }
      // trocar o idioma recarrega a janela; o layout volta ao da config, então o roteiro remonta o menu lateral
      // "Abrir o Orbitals em" no Console, o padrão de quem instala: a recarga do idioma não pode seguir essa opção
      await page.evaluate(`BS_FORK_BRIDGE.getConfig().ui.startModeFromDesktop = 'console'`);
      const recarregou = page.waitForEvent('load', { timeout: 20000 }).catch(() => null);
      m = await clicar(page, '[data-ds-lang="en"]'); if (m) return m;
      await recarregou;
      if (!(await pronto(page)) || !(await ate(page, `document.documentElement.lang.startsWith('en')`))) return 'html lang não virou en';
      await page.evaluate(`(async () => { if (FORK_HUB.getTheme() !== 'padrao') await FORK_HUB.setTheme('padrao', false); await FORK_HUB.setLayout('recomp-hub', false); })()`);
      const achados = [];
      for (const tela of ['home', 'platforms', 'activity', 'achievements', 'profile', 'settings']) {
        if (await nav(page, tela)) { achados.push(`${tela}: não abriu`); continue; }
        await page.waitForLoadState('domcontentloaded');
        for (const t of await page.evaluate(textosVisiveis.replace('out.push(t);', 'out.push(t + " <" + el.tagName + "." + el.className + ">");'))) if (PT_SOLTO.test(t) && !TITULOS.some(x => t.includes(x))) achados.push(`${tela}: "${t.slice(0, 40)}"`);
      }
      // devolve o idioma pt (recarrega de novo) para os casos seguintes
      await Promise.all([page.waitForEvent('load', { timeout: 20000 }).catch(() => null), page.evaluate(`FORK_I18N.set('pt')`).catch(() => null)]);
      await pronto(page);
      // recarregar não é abrir de novo: o Desktop continua no Desktop (o init roda ~4 s depois da recarga, no fim da abertura)
      await page.waitForTimeout(6000);
      const temaDepois = await page.evaluate('FORK_HUB.getTheme()').catch(e => 'erro: ' + e.message);
      await page.evaluate(`BS_FORK_BRIDGE.getConfig().ui.startModeFromDesktop = 'desktop'`).catch(() => {});
      if (temaDepois !== 'padrao') return `trocar o idioma no Desktop levou ao tema ${temaDepois}`;
      return achados.length ? `${achados.length} texto(s) em português: ${[...new Set(achados)].slice(0, 4).join(' | ')}` : null;
    }
  },
  {
    id: 'fluxo-console-glifos', tema: 'console', toca: ['renderer/fork/console/'],
    descricao: 'Console: nenhum glifo do controle (A, B, X, Y...) dentro de <button> fora do rodapé',
    rodar: async page => {
      const achados = [];
      for (const sec of ['home', 'library', 'settings']) {
        await page.evaluate(`FORK_CONSOLE.goSection('${sec}')`);
        await ate(page, `FORK_CONSOLE.getSection() === '${sec}' && !document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity)`, 3000);
        achados.push(...await page.evaluate(`[...document.querySelectorAll('button')].filter(b => b.getClientRects().length && !b.closest('.fkc-foot,[class*=hint],[class*=footer],[class*=legend]'))
          .filter(b => [...b.querySelectorAll('*')].some(e => !e.children.length && /^(A|B|X|Y|LB|RB|LT|RT)$/.test(e.textContent.trim())))
          .map(b => '${sec}: ' + b.textContent.trim().slice(0, 30))`));
      }
      return achados.length ? 'glifo em botão: ' + achados.slice(0, 4).join(' | ') : null;
    }
  },
  {
    id: 'fluxo-console-vitrine', tema: 'console', toca: ['renderer/fork/console/'],
    descricao: 'Console: o botão Visão alterna para Vitrine e volta',
    rodar: async page => {
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
      const botao = () => page.locator('button', { hasText: /^(Visão|View):/ }).first();
      const texto = async () => (await botao().textContent({ timeout: 4000 })).trim();
      const mudou = de => ate(page, `[...document.querySelectorAll('button')].some(b => /^(Visão|View):/.test(b.textContent.trim()) && b.textContent.trim() !== ${JSON.stringify(de)})`, 3000);
      if (!(await botao().count())) return 'sem o botão Visão na Biblioteca';
      const antes = await texto();
      await botao().click();
      await mudou(antes);
      const depois = await texto();
      if (depois === antes) return `o botão não alternou (${antes})`;
      if (!/Vitrine|Showcase/.test(antes + depois)) return `sem a opção Vitrine (${antes} / ${depois})`;
      // volta para a visão do começo (pode haver mais de duas), senão o caso seguinte acha outra Biblioteca
      for (let i = 0; i < 4; i++) {
        const agora = await texto();
        if (agora === antes) return null;
        await botao().click();
        await mudou(agora);
      }
      return `não voltou para a visão ${antes}`;
    }
  },
  {
    id: 'fluxo-console-colecoes-sugestoes', tema: 'console', toca: ['renderer/fork/console/', 'renderer/fork/collections', 'main/fork/collections'],
    descricao: 'Console: Coleções abre Sugestões com Aplicar e Ignorar',
    rodar: async page => {
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
      await page.locator('button, [role=tab]', { hasText: /^(Coleções|Collections)/ }).first().click({ timeout: 5000 });
      // o botão só nasce quando as sugestões chegam do processo principal (refresh assíncrono depois de abrir Coleções)
      await page.evaluate(ABRE_GRADE_COLECOES);
      try { await page.locator('[data-col-sugs]').filter({ visible: true }).first().click({ timeout: 15000 }); }
      catch { return 'Coleções sem o botão Ver sugestões depois de 15 s'; }
      // Sugestões abre como camada do motor de foco do Console (.fkcol-layer, pushLayer), não pelo FORK_MODAL
      const CAMADA = '.fkcol-layer:not([hidden])';
      if (!(await ate(page, `!!document.querySelector('${CAMADA}')`))) return 'Sugestões não abriu a camada';
      const botoes = await page.evaluate(`[...document.querySelectorAll('${CAMADA} button')].map(b => b.title || b.getAttribute('aria-label') || b.textContent.trim())`);
      const falta = ['Aplicar|Apply', 'Ignorar|Ignore|Dispensar'].filter(r => !botoes.some(t => new RegExp(r).test(t)));
      await page.keyboard.press('Escape'); // B fecha a camada
      if (!(await ate(page, `!document.querySelector('${CAMADA}')`, 3000))) return 'B não fechou Sugestões';
      return falta.length ? `faltou ${falta.join(' e ')} em ${JSON.stringify(botoes.slice(0, 8))}` : null;
    }
  },
];
