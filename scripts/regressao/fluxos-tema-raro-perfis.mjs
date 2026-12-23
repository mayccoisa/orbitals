// Fluxos Playwright para Tema Raro (Aureum Rift / Matrix Terminal), 3 Modelos de Perfil,
// Feedback de Atividades em Segundo Plano e Reduzir Animações — garantindo que a troca de tema
// não quebra navegação, abertura de jogos, Configurações nem Perfil (Console e Desktop).
import { ate, inicio, clicar } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';

// Abre a aba Perfil do Console. goSection('profile') reabre a última aba do Perfil (um caso anterior deixava
// Capturas), e o Console pode remontar depois de troca de tema: pede a aba certa e confere (20/12/2026).
async function perfilConsole(page) {
  for (let i = 0; i < 3; i++) {
    await page.evaluate(`window.FORK_CONSOLE && window.FORK_CONSOLE.openProfile && window.FORK_CONSOLE.openProfile('overview')`);
    if (await ate(page, `!!document.querySelector('.fkp[data-profile-style]')`, 2500)) return;
  }
}

// Fecha o Museu pelo B, como a pessoa, e confere que o Console voltou: sem isso os casos seguintes rodavam sem tela
async function voltouAoConsole(page) {
  const aberto = `document.getElementById('museum')?.classList.contains('on')`;
  for (let i = 0; i < 5 && await page.evaluate(aberto); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(900); }
  if (await page.evaluate(aberto)) return 'B não fechou o Museu';
  return (await ate(page, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && document.querySelector('.fkc'))`, 8000)) ? null : 'o Console não voltou depois do Museu: ' + JSON.stringify(await page.evaluate(`({ tema: FORK_HUB.getTheme && FORK_HUB.getTheme(), montado: FORK_CONSOLE.isMounted(), hub: document.getElementById('forkHub').className, filhos: document.getElementById('forkHub').children.length, app: document.getElementById('app') && document.getElementById('app').className, camadas: [...document.querySelectorAll('.fk-modal-backdrop')].map(e => e.className) })`));
}

export const FLUXOS_POLIMENTO = [
  {
    id: 'padrao-home-destaques-6-icones',
    tema: 'padrao',
    toca: ['renderer/fork/layouts/recomp-hub', 'renderer/fork/layouts/desktop-shell'],
    async rodar(page) {
      const mIni = await inicio(page, 'recomp-hub');
      if (mIni) return mIni;
      if (!(await ate(page, `document.querySelectorAll('.rc-featured-grid .rc-card').length >= 5`, 5000))) {
        return 'Grade .rc-featured-grid não renderizou os destaques na Home do Desktop';
      }
      // Efeito real no DOM: mesma largura de capa da fileira "Voltar a jogar", no máximo 6, plataforma como ícone
      const r = await page.evaluate(`(() => {
        const g = document.querySelector('.rc-featured-grid');
        const cards = [...document.querySelectorAll('.rc-featured-grid .rc-card')].filter(c => c.offsetParent);
        const strip = document.querySelector('.rc-shelf-strip .rc-card');
        const tops = cards.map(c => Math.round(c.getBoundingClientRect().top));
        const chips = [...document.querySelectorAll('.rc-featured-grid .rc-card-plat-chip, .rc-shelf-strip .rc-card-plat-chip')].filter(c => c.offsetParent); // o que não cabe na linha fica escondido
        return {
          cols: g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0,
          n: cards.length,
          mesmaLinha: tops.every(t => Math.abs(t - tops[0]) <= 2),
          wDestaque: cards[0] ? Math.round(cards[0].getBoundingClientRect().width) : 0,
          wFileira: strip ? Math.round(strip.getBoundingClientRect().width) : 0,
          chips: chips.length,
          chipsComIcone: chips.filter(c => { const i = c.querySelector('.rc-card-plat-ico'); return i && i.getBoundingClientRect().width > 8 && !c.textContent.trim(); }).length,
          tagsDeTexto: document.querySelectorAll('#rcHero .rc-card-plat, .rc-shelf-strip .rc-card-plat').length
        };
      })()`);
      console.log('[prova-real] destaques:', JSON.stringify(r));
      if (process.env.TMP_PRINT_HOME) await page.screenshot({ path: process.env.TMP_PRINT_HOME });
      if (!r.n || r.n > 6 || !r.mesmaLinha || Math.abs(r.wDestaque - r.wFileira) > 2) return `Destaques fora do padrão da fileira: ${JSON.stringify(r)}`;
      if (!r.chips || r.chips !== r.chipsComIcone || r.tagsDeTexto) return `Plataforma dos cards não é ícone: ${JSON.stringify(r)}`;
      // Biblioteca (aba "Todas"): mesma regra
      await page.evaluate(`document.querySelector('.rc-side [data-nav="platforms"]').click()`);
      await page.evaluate(`(() => { const b = document.querySelector('[data-lsys="all"]'); if (b) b.click(); })()`);
      if (!(await ate(page, `document.querySelectorAll('.rcd-lib-grid .rc-card, .rcd-plat').length > 0`, 5000))) return 'Biblioteca não montou';
      await page.evaluate(`(() => { const p = document.querySelector('.rcd-plat'); if (p) p.click(); })()`);
      await page.evaluate(`(() => { const b = document.querySelector('[data-lsys="all"]'); if (b) b.click(); })()`);
      if (!(await ate(page, `document.querySelectorAll('.rcd-lib-grid .rc-card').length > 0`, 5000))) return 'Grade da Biblioteca não montou';
      const lib = await page.evaluate(`(() => {
        const cards = [...document.querySelectorAll('.rcd-lib-grid .rc-card')];
        const chips = [...document.querySelectorAll('.rcd-lib-grid .rc-card-plat-chip')];
        return { cards: cards.length, chips: chips.length, comIcone: chips.filter(c => { const i = c.querySelector('.rc-card-plat-ico'); return i && i.getBoundingClientRect().width > 8 && !c.textContent.trim(); }).length, tagsDeTexto: document.querySelectorAll('.rcd-lib-grid .rc-card-plat').length };
      })()`);
      console.log('[prova-real] biblioteca:', JSON.stringify(lib));
      if (process.env.TMP_PRINT_HOME) await page.screenshot({ path: process.env.TMP_PRINT_HOME.replace('.png', '-lib.png') });
      if (!lib.chips || lib.chips !== lib.comIcone || lib.tagsDeTexto) return `Biblioteca sem ícone de plataforma: ${JSON.stringify(lib)}`;
      return null;
    }
  },
  {
    id: 'console-tema-raro-integridade',
    tema: 'console',
    toca: ['renderer/fork/lucky-theme/lucky-theme', 'renderer/fork/theme/console-settings', 'renderer/fork/layouts/manager'],
    async rodar(page) {
      // Aguarda carregamento diferido do módulo de tema raro (0 KB na abertura)
      if (!(await ate(page, `!!window.FORK_LUCKY_THEME`, 5000))) return 'FORK_LUCKY_THEME não carregou após o boot';

      // 1. Ativa Aureum Rift e valida DOM + banner + selo + CSS + EFEITO COMPUTADO REAL (Trava 1)
      await page.evaluate(`window.FORK_LUCKY_THEME.activate('aureum', { banner: true, sound: false })`);
      if (!(await ate(page, `document.documentElement.dataset.luckyTheme === 'aureum' && !!document.querySelector('link[data-fk-lucky-css]')`, 3000))) {
        return 'Aureum Rift não aplicou data-lucky-theme ou não injetou lucky-theme.css';
      }
      if (!(await ate(page, `(() => { const el = document.querySelector('#forkHub.fkc-root'); if (!el) return false; const cs = getComputedStyle(el); return /OrbitalsMontserrat/i.test(cs.fontFamily) && cs.getPropertyValue('--fkc-ink-2').trim().toUpperCase() === '#E5C878'; })()`, 4000))) {
        const diag = await page.evaluate(`(() => { const el = document.querySelector('#forkHub.fkc-root'); const cs = el ? getComputedStyle(el) : null; return cs ? { font: cs.fontFamily, ink2: cs.getPropertyValue('--fkc-ink-2') } : null; })()`);
        return `Aureum Rift não aplicou fonte/cores reais no #forkHub.fkc-root: ${JSON.stringify(diag)}`;
      }
      if (!(await ate(page, `!!document.querySelector('.fk-lucky-banner') && !!document.querySelector('.fk-lucky-badge')`, 3000))) {
        return 'Banner VOCÊ DEU SORTE ou selo TEMA OCULTO não apareceu';
      }

      // 2. Garante que a Biblioteca e a Página do Jogo continuam funcionando 100% com o tema raro ativo
      const mBib = await bibConsole(page, /^(Todos os jogos|All games)/);
      if (mBib) return `Biblioteca quebrou com Aureum Rift ativo: ${mBib}`;
      try {
        await page.locator('.fkl-tile', { hasNotText: 'E2E' }).filter({ visible: true }).first().click({ timeout: 5000 });
      } catch {
        return 'Não consegui abrir um jogo com Aureum Rift ativo';
      }
      if (!(await ate(page, `!!document.querySelector('.fkg [data-gcard]')`, 5000))) {
        return 'Página do jogo não abriu com Aureum Rift ativo';
      }
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('.fkg')`, 3000))) {
        return 'Escape não fechou a página do jogo com Aureum Rift ativo';
      }

      // 3. Troca para Matrix Terminal e valida que fonte/cor real mudam no DOM (Trava 1)
      await page.evaluate(`window.FORK_LUCKY_THEME.activate('matrix', { banner: true, sound: false })`);
      if (!(await ate(page, `document.documentElement.dataset.luckyTheme === 'matrix'`, 3000))) {
        return 'Matrix Terminal não ativou';
      }
      if (!(await ate(page, `(() => { const el = document.querySelector('#forkHub.fkc-root'); if (!el) return false; const cs = getComputedStyle(el); return /OrbitalsMonofonto/i.test(cs.fontFamily) && cs.getPropertyValue('--fkc-ink').trim().toUpperCase() === '#8EF0A5'; })()`, 4000))) {
        const diag = await page.evaluate(`(() => { const el = document.querySelector('#forkHub.fkc-root'); const cs = el ? getComputedStyle(el) : null; return cs ? { font: cs.fontFamily, ink: cs.getPropertyValue('--fkc-ink') } : null; })()`);
        return `Matrix Terminal não aplicou fonte/cores reais no #forkHub.fkc-root: ${JSON.stringify(diag)}`;
      }

      // 4. Abre Configurações do Console com Matrix ativo e garante que abre e fecha normalmente
      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.openSettings && window.FORK_HUB.openSettings()`);
      if (!(await ate(page, `!!document.querySelector('.fkcs-panel')`, 4000))) {
        return 'Configurações do Console não abriu com Matrix Terminal ativo';
      }
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('.fkcs-panel')`, 3000))) {
        return 'Escape não fechou Configurações do Console com Matrix Terminal ativo';
      }

      // 5. Clica no selo para desativar e voltar ao tema padrão
      // fechar as Configurações liga a proteção de ponteiro do manager (200 ms sem clique, contra clique que atravessa a
      // camada); clique nesse intervalo some. Confere que a confirmação abriu e clica de novo, como faria uma pessoa.
      let mBadge = null;
      for (let i = 0; i < 3; i++) {
        mBadge = await clicar(page, '.fk-lucky-badge');
        if (mBadge) break;
        if (await ate(page, "!!document.querySelector('.fk-lucky-confirm')", 1000)) break;
      }
      if (mBadge) return `Falha ao clicar no selo de tema oculto: ${mBadge}`;
      // o selo pede confirmação antes de sair do tema (Sair do tema oculto?)
      const mSair = await clicar(page, '.fk-lucky-confirm [data-lk-leave]');
      if (mSair) {
        const diag = await page.evaluate(`(() => { const b = document.querySelector('.fk-lucky-badge'); const r = b && b.getBoundingClientRect(); const topo = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { badge: !!b, inerte: !!(b && b.closest('[inert]')), topo: topo ? topo.className || topo.tagName : null, confirm: !!document.querySelector('.fk-lucky-confirm'), camadas: [...document.querySelectorAll('.fk-modal-backdrop')].map(e => e.id || e.className) }; })()`);
        return `Confirmação de sair do tema oculto não apareceu: ${mSair} · ${JSON.stringify(diag)}`;
      }
      if (!(await ate(page, `!document.documentElement.dataset.luckyTheme && !document.querySelector('.fk-lucky-badge')`, 3000))) {
        return 'Desativar tema raro não restaurou o tema padrão';
      }
      return null;
    }
  },
  {
    id: 'console-modelos-perfil',
    tema: 'console',
    toca: ['renderer/fork/theme/console-profile', 'renderer/fork/theme/ui-polish', 'main/fork/profiles'],
    async rodar(page) {
      await perfilConsole(page);
      if (!(await ate(page, `!!document.querySelector('.fkp[data-profile-style]') && !!document.querySelector('[data-p-style]')`, 5000))) {
        return 'Tela de Perfil do Console ou botão de modelo não montou';
      }

      // Alterna classic -> showcase -> collector -> classic
      const ordem = ['showcase', 'collector', 'classic'];
      for (const esperado of ordem) {
        const m = await clicar(page, '[data-p-style]');
        if (m) return `Falha ao clicar no botão de modelo (${esperado}): ${m}`;
        if (!(await ate(page, `document.querySelector('.fkp')?.dataset.profileStyle === '${esperado}'`, 4000))) {
          const atual = await page.evaluate(`document.querySelector('.fkp')?.dataset.profileStyle`);
          return `Esperava modelo ${esperado}, mas ficou ${atual}`;
        }
        if (esperado === 'collector') {
          const temRibbon = await page.evaluate(`!!document.querySelector('.fkp-collector-ribbon')`);
          if (!temRibbon) return 'Modelo Colecionador no Console não renderizou a faixa de troféus';
        }
      }
      return null;
    }
  },
  {
    // A galeria ficou sem botão de 08/12 a 20/12/2026 e o teste de texto do código não viu: este caso abre de verdade.
    id: 'console-perfil-avatar',
    tema: 'console',
    toca: ['renderer/fork/theme/console-profile'],
    async rodar(page) {
      await perfilConsole(page);
      if (!(await ate(page, `!!document.querySelector('[data-p-avatar-btn]') && !!document.querySelector('[data-p-avatar]')`, 5000))) {
        return 'Perfil do Console sem o botão Trocar avatar ou sem o avatar clicável';
      }
      for (const sel of ['[data-p-avatar-btn]', '[data-p-avatar]']) {
        const m = await clicar(page, sel);
        if (m) return `Falha ao clicar em ${sel}: ${m}`;
        if (!(await ate(page, `document.querySelectorAll('.fkp-av-modal .fkp-av-grid [data-av-src]').length > 1 && !!document.querySelector('.fkp-av-modal [data-av-prev-img]')`, 4000))) {
          return `${sel} não abriu a galeria de avatares com a prévia`;
        }
        await page.keyboard.press('Escape');
        if (!(await ate(page, `!document.querySelector('.fkp-av-modal')`, 3000))) return 'Escape não fechou a galeria de avatares';
      }
      return null;
    }
  },
  {
    id: 'console-bg-activity-e-animacoes',
    tema: 'console',
    toca: ['renderer/fork/activity/bg-activity', 'renderer/fork/theme/ui-polish'],
    async rodar(page) {
      if (!(await ate(page, `!!window.FORK_BG_ACTIVITY`, 5000))) return 'FORK_BG_ACTIVITY não carregou após o boot';

      // Simula 2 tarefas simultâneas em segundo plano
      await page.evaluate(`(() => {
        const h = window.FORK_BG_ACTIVITY._handlers;
        h.onAutoArt({ running: true, done: 3, total: 10, found: 1 });
        h.onHub({ syncing: true });
      })()`);
      if (!(await ate(page, `document.querySelector('.fk-bg-pill.on') && !document.querySelector('.fk-bg-pill').hidden && document.querySelector('.fk-bg-count')?.textContent === '+1'`, 3000))) {
        return 'Pílula de segundo plano não exibiu tarefas simultâneas (+1)';
      }

      // Encerra tarefas e valida toast de conclusão
      await page.evaluate(`(() => {
        const h = window.FORK_BG_ACTIVITY._handlers;
        h.onAutoArt({ running: false, done: 10, total: 10, found: 3 });
        h.onHub({ syncing: false });
      })()`);
      if (!(await ate(page, `document.querySelector('.fk-bg-pill')?.hidden === true && !!document.querySelector('.fk-bg-toast')`, 3000))) {
        return 'Pílula não ocultou ou toast de conclusão não apareceu';
      }

      // Valida Reduzir animações
      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.applyReducedMotion(true)`);
      if ((await page.evaluate(`document.documentElement.dataset.reducedMotion`)) !== '1') {
        return 'applyReducedMotion(true) não marcou data-reduced-motion="1"';
      }
      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.applyReducedMotion(false)`);

      // Valida troca ao vivo do estilo de botões na tela (Xbox / PlayStation / Nintendo Switch)
      const estilos = [['ps', '✕'], ['nintendo', 'B'], ['xbox', 'A']];
      for (const [st, okGlyph] of estilos) {
        await page.evaluate(`window.FORK_CONSOLE && window.FORK_CONSOLE.setPadStyle('${st}')`);
        const gOk = await page.evaluate(`window.FORK_CONSOLE.glyph('ok')`);
        if (!String(gOk).includes(okGlyph)) return `setPadStyle('${st}') não mudou glifo ok para ${okGlyph}: ${gOk}`;
      }
      return null;
    }
  },
  {
    id: 'padrao-tema-raro-e-modelos-perfil',
    tema: 'padrao',
    toca: ['renderer/fork/lucky-theme/lucky-theme', 'renderer/fork/desktop/desktop-profile', 'renderer/fork/desktop/desktop-settings-native'],
    async rodar(page) {
      const mIni = await inicio(page, 'recomp-hub');
      if (mIni) return mIni;
      if (!(await ate(page, `!!window.FORK_LUCKY_THEME`, 5000))) return 'FORK_LUCKY_THEME não carregou no Desktop';

      // 1. Ativa Aureum Rift no Desktop
      await page.evaluate(`window.FORK_LUCKY_THEME.activate('aureum', { banner: false, sound: false })`);
      if (!(await ate(page, `document.documentElement.dataset.luckyTheme === 'aureum'`, 3000))) {
        return 'Aureum Rift não aplicou no Desktop';
      }

      // 2. Abre Perfil no Desktop e alterna os 3 modelos
      const mProf = await clicar(page, '.rc-side [data-nav="profile"]');
      if (mProf) return `Não consegui abrir Perfil no Desktop com Aureum Rift: ${mProf}`;
      if (!(await ate(page, `!!document.querySelector('.dpf[data-profile-style]') && document.querySelectorAll('[data-dpf-style]').length === 3`, 5000))) {
        return 'Perfil do Desktop não montou os 3 seletores de modelo';
      }

      for (const esperado of ['showcase', 'collector', 'classic']) {
        const m = await clicar(page, `[data-dpf-style="${esperado}"]`);
        if (m) return `Falha ao escolher modelo ${esperado} no Desktop: ${m}`;
        if (!(await ate(page, `document.querySelector('.dpf')?.dataset.profileStyle === '${esperado}'`, 4000))) {
          return `Desktop Perfil não mudou para ${esperado}`;
        }
        if (esperado === 'collector') {
          const temBar = await page.evaluate(`!!document.querySelector('.dpf-collector-bar')`);
          if (!temBar) return 'Modelo Colecionador no Desktop não renderizou .dpf-collector-bar';
        }
      }

      // 3. Ativa Matrix Terminal e valida navegação entre Biblioteca e Início
      await page.evaluate(`window.FORK_LUCKY_THEME.activate('matrix', { banner: false, sound: false })`);
      const mLib = await clicar(page, '.rc-side [data-nav="platforms"]');
      if (mLib) return `Não consegui abrir Biblioteca com Matrix Terminal: ${mLib}`;
      if (!(await ate(page, `document.querySelectorAll('#rcMain .rc-card, #rcMain button').length > 0`, 4000))) {
        return 'Biblioteca do Desktop ficou vazia com Matrix Terminal';
      }

      // 4. Restaura tema padrão
      await page.evaluate(`window.FORK_LUCKY_THEME.deactivate()`);
      if (!(await ate(page, `!document.documentElement.dataset.luckyTheme`, 3000))) {
        return 'Não restaurou o tema padrão no Desktop';
      }
      return null;
    }
  },
  {
    id: 'padrao-v1351-destaques-perfil-locais',
    tema: 'padrao',
    toca: ['renderer/fork/layouts/recomp-hub', 'renderer/fork/desktop/desktop-settings-native', 'renderer/fork/local/local-ui', 'main/fork/profiles'],
    async rodar(page) {
      const mIni = await inicio(page, 'recomp-hub');
      if (mIni) return mIni;

      // 1. Grade de destaques na Home do Desktop (até 6 desde a v1.35: mesma quantidade da fileira Voltar a jogar)
      if (!(await ate(page, `document.querySelectorAll('.rc-featured-grid .rc-card').length >= 5`, 5000))) {
        return 'Grade .rc-featured-grid não renderizou os destaques na Home do Desktop';
      }
      const gridCheck = await page.evaluate(`(() => {
        const g = document.querySelector('.rc-featured-grid');
        const cards = [...document.querySelectorAll('.rc-featured-grid .rc-card')].filter(c => c.offsetParent); // o que não cabe na linha fica escondido
        const cols = g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0;
        const tops = cards.map(c => Math.round(c.getBoundingClientRect().top));
        return { cols, n: cards.length, sameRow: tops.length >= 5 && tops.every(t => Math.abs(t - tops[0]) <= 2) };
      })()`);
      if (gridCheck.cols !== gridCheck.n || !gridCheck.sameRow) {
        return `Grade de destaques desalinhada no Desktop: ${JSON.stringify(gridCheck)}`;
      }

      // 2. Configurações do Desktop -> Perfis e conta -> seletor Perfil ao iniciar (autoLogin)
      const mCfg = await clicar(page, '.rc-side [data-nav="settings"]');
      if (mCfg) return `Não abriu Configurações no Desktop: ${mCfg}`;
      if (!(await ate(page, `!!document.querySelector('[data-ds-sec="profiles"]')`, 5000))) {
        return 'Aba Perfis e conta não apareceu em Configurações do Desktop';
      }
      await clicar(page, '[data-ds-sec="profiles"]');
      if (!(await ate(page, `!!document.querySelector('[data-dn-sel="profiles.autoLogin"]')`, 4000))) {
        return 'Seletor Perfil ao iniciar (profiles.autoLogin) não apareceu no Desktop';
      }
      const firstId = await page.evaluate(`(() => {
        const sel = document.querySelector('[data-dn-sel="profiles.autoLogin"]');
        return sel && sel.options && sel.options.length > 1 ? sel.options[1].value : '';
      })()`);
      if (!firstId) return 'Seletor Perfil ao iniciar não listou nenhum perfil';
      await page.selectOption('[data-dn-sel="profiles.autoLogin"]', firstId);
      if (!(await ate(page, `window.boxshelf.fork.profilesList().then(l => l.autoLogin === '${firstId}')`, 3000))) {
        return 'profiles.autoLogin não persistiu o perfil escolhido';
      }
      // Volta para "Perguntar toda vez"
      await page.selectOption('[data-dn-sel="profiles.autoLogin"]', '');
      if (!(await ate(page, `window.boxshelf.fork.profilesList().then(l => l.autoLogin === '')`, 3000))) {
        return 'profiles.autoLogin não voltou para Perguntar toda vez';
      }

      // 3. Jogos Locais: barra lateral estilo Console + dropdown + Adicionar + navegação de teclado/controle
      await page.evaluate(`window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal('library')`);
      if (!(await ate(page, `!!document.querySelector('#fkLocalLibModal .fk-loc-side') && !!document.querySelector('#fkLocalLibModal [data-loc="toggleAddMenu"]')`, 5000))) {
        return 'Modal de Jogos Locais não montou a barra lateral ou o botão + Adicionar';
      }
      await clicar(page, '#fkLocalLibModal [data-loc="toggleAddMenu"]');
      if (!(await ate(page, `document.querySelectorAll('#fkLocalLibModal .fk-loc-add-opt').length === 2`, 3000))) {
        return 'Menu + Adicionar não abriu as 2 opções (.exe e Escanear pasta)';
      }
      // Escape fecha o menu + Adicionar sem fechar a modal
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('#fkLocalLibModal .fk-loc-add-menu') && !!document.querySelector('#fkLocalLibModal .fk-loc-side')`, 3000))) {
        return 'Escape fechou a modal inteira em vez de fechar apenas o menu + Adicionar';
      }
      // Escape novamente fecha a modal de Jogos Locais
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.querySelector('#fkLocalLibModal')`, 3000))) {
        return 'Segundo Escape não fechou a modal de Jogos Locais';
      }
      return null;
    }
  },
  {
    id: 'console-v1351-troca-modo-perfil-e-museu',
    tema: 'console',
    toca: ['main/fork/profiles', 'main/fork/index', 'renderer/fork/layouts/manager', 'renderer/fork/theme/console-settings', 'renderer/museum'],
    async rodar(page) {
      // 1. Cria um 2º perfil e troca para ele, depois alterna Console -> Desktop e valida que mantém perfil sem abrir "Quem vai jogar?"
      const p2Id = await page.evaluate(`(async () => {
        const f = window.boxshelf.fork;
        const l0 = await f.profilesList();
        let p2 = l0.accounts.find(a => a.id !== l0.active);
        if (!p2) p2 = await f.profilesAdd({ name: 'Teste Modo' });
        window.__perfilAntes = l0.active;
        await f.profilesSwitch(p2.id);
        return p2.id;
      })()`);
      if (!p2Id) return 'Não foi possível preparar o 2º perfil';

      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.setTheme('padrao', true)`);
      if (!(await ate(page, `!!document.querySelector('#rcMain')`, 6000))) {
        return 'Troca Console -> Desktop não montou o Modo Desktop';
      }
      const afterSwitch = await page.evaluate(`(async () => {
        const l = await window.boxshelf.fork.profilesList();
        return { active: l.active, pickerOpen: !!document.querySelector('.fk-acc-backdrop'), chosen: !!window.FORK_ACCOUNT_CHOSEN };
      })()`);
      if (afterSwitch.active !== p2Id || afterSwitch.pickerOpen || !afterSwitch.chosen) {
        return `Troca Console -> Desktop não manteve o perfil sem perguntar: ${JSON.stringify(afterSwitch)}`;
      }

      // Volta para o Modo Console e garante que também não reabre "Quem vai jogar?"
      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.setTheme('console', true)`);
      if (!(await ate(page, `!!document.querySelector('#forkHub.fkc-root')`, 6000))) {
        return 'Volta Desktop -> Console não remontou o Modo Console';
      }
      const pickerAgain = await page.evaluate(`!!document.querySelector('.fk-acc-backdrop')`);
      if (pickerAgain) return 'Volta Desktop -> Console reabriu Quem vai jogar? indevidamente';

      // 2. Museu 3D: abre pelo Console, entra na visão geral e verifica navegação entre consoles emparelhados
      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.openMuseum && window.FORK_HUB.openMuseum()`);
      if (!(await ate(page, `document.getElementById('museum')?.classList.contains('on') && window.Museum && !!window.Museum.current()`, 8000))) {
        return 'Museu 3D não abriu a partir do Modo Console';
      }
      await page.evaluate(`window.Museum.back && window.Museum.back()`);
      await ate(page, `window.Museum.current() && !!window.Museum.current().wide`, 3000);
      const navMus = await page.evaluate(`(() => {
        const m = window.Museum;
        const c0 = m.current();
        m.move(1, 0);
        const c1 = m.current();
        return { a: c0 && c0.wide && c0.wide.label, b: c1 && c1.wide && c1.wide.label };
      })()`);
      if (!navMus.a || !navMus.b || navMus.a === navMus.b) {
        return `Navegação horizontal entre consoles emparelhados no Museu falhou: ${JSON.stringify(navMus)}`;
      }
      await page.keyboard.press('Escape');
      if (!(await ate(page, `!document.getElementById('museum')?.classList.contains('on')`, 5000))) {
        return 'Escape não fechou o Museu 3D de volta para o Console';
      }
      // devolve o perfil de antes: o novo não tem jogo jogado, e os casos seguintes precisam da fileira do Início
      await page.evaluate(`window.boxshelf.fork.profilesSwitch(window.__perfilAntes)`);
      return voltouAoConsole(page);
    }
  },
  {
    id: 'console-museu-colecao-grande-visivel',
    tema: 'console',
    toca: ['renderer/museum'],
    // 16/12/2026: deixou de ser falha conhecida; a iluminação do Museu (nightling.14) resolveu o acervo escuro.
    async rodar(page) {
      const errs = [];
      const onErr = e => errs.push(String(e && e.message || e));
      const onCon = m => { if (m.type() === 'error') errs.push(m.text()); };
      page.on('pageerror', onErr);
      page.on('console', onCon);
      // Regressão real (09/12/2026): biblioteca grande no Museu 3D ficava toda preta
      // porque a câmera em overview() recuava além de scene.fog.far (46) com a parede
      // estreita demais (MAX_LINE_W fixo em 10.8 criando dezenas de fileiras verticais).
      // Abre pelo fluxo real (esconde o #forkHub via closeVisualOnly) e então carrega uma coleção grande no Museu
      await page.evaluate(`window.FORK_HUB && window.FORK_HUB.openMuseum && window.FORK_HUB.openMuseum()`);
      if (!(await ate(page, `document.getElementById('museum')?.classList.contains('on') && window.Museum && !!window.Museum.current()`, 10000))) {
        page.off('pageerror', onErr); page.off('console', onCon);
        return 'Museu 3D não abriu pelo FORK_HUB.openMuseum() | errs=' + JSON.stringify(errs);
      }
      await page.evaluate(`(() => {
        const el = document.getElementById('museum');
        if (el) { el.classList.add('on'); el.classList.remove('filling'); el.setAttribute('aria-hidden', 'false'); }
        const style = {
          ratio: 0.72, depth: 0.14, h: 1, caseColor: '#263448', glow: '#58a6ff', rc: 0.04,
          spineBand: { bg: '#28364e', fg: '#ffffff', label: 'SYS' },
          spine: { bg: '#1c2434', fg: '#f0f4ff', accent: '#58a6ff', band: '#28364e', tag: 'GAME' }
        };
        const mkGames = (sys, n) => Array.from({ length: n }, (_, i) => ({
          id: sys + '-' + i,
          title: sys.toUpperCase() + ' Game ' + (i + 1),
          group: String.fromCharCode(65 + (i % 26))
        }));
        const systems = [
          ['pc', 'PC', 62], ['ps2', 'PlayStation 2', 140], ['ps1', 'PlayStation', 120],
          ['snes', 'Super Nintendo', 160], ['nes', 'NES', 110], ['gba', 'Game Boy Advance', 130],
          ['nds', 'Nintendo DS', 95], ['n64', 'Nintendo 64', 80], ['gc', 'GameCube', 70],
          ['wii', 'Wii', 65], ['switch', 'Nintendo Switch', 90], ['psp', 'PSP', 105],
          ['md', 'Mega Drive', 115], ['dc', 'Dreamcast', 55], ['xbox', 'Xbox 360', 60]
        ];
        const data = systems.map(([id, name, n]) => ({ id, name, style, games: mkGames(id, n) }));
        window.Museum.setShadows(true);
        window.Museum.setLighting('gallery');
        window.Museum.open(Object.assign(data, { mail: false, walkIn: false, tv: false, lib: [] }), {
          onSelect: c => {
            if (c && c.wide) {
              const r = document.getElementById('musRow'), ti = document.getElementById('musTitle'), me = document.getElementById('musMeta');
              if (r) r.textContent = 'Shelf';
              if (ti) ti.textContent = c.wide.label;
              if (me) me.textContent = c.wide.sub + ' · Enter to zoom in';
            }
          }
        });
      })()`);
      if (!(await ate(page, `!!document.querySelector('#museum canvas.on')`, 8000))) {
        const cvInfo = await page.evaluate(`(() => { const c = document.querySelector('#museum canvas'); return c ? { cls: c.className, w: c.width, h: c.height } : null; })()`);
        page.off('pageerror', onErr); page.off('console', onCon);
        return 'Canvas WebGL do Museu 3D não ficou visível (.on) | cv=' + JSON.stringify(cvInfo) + ' | errs=' + JSON.stringify(errs);
      }
      await page.waitForTimeout(800);
      // Amostra pixels reais da tela via screenshot + canvas (WebGL sem preserveDrawingBuffer pode virar 0 em drawImage)
      const buf = await page.screenshot();
      const stats = await page.evaluate(`(async b64 => {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
        const c = document.createElement('canvas'); c.width = 160; c.height = 90;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 160, 90);
        // Área central da parede (exclui HUD inferior esquerdo e barra de dicas embaixo)
        const d = ctx.getImageData(16, 4, 128, 70).data;
        let sum = 0, maxL = 0, vis = 0, tot = 128 * 70;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          sum += lum;
          if (lum > maxL) maxL = lum;
          if (lum > 18) vis++;
        }
        return { avgLuma: +(sum / tot).toFixed(2), maxLuma: +maxL.toFixed(1), visPct: +((vis / tot) * 100).toFixed(2) };
      })(${JSON.stringify(buf.toString('base64'))})`);
      page.off('pageerror', onErr); page.off('console', onCon);
      if (stats.visPct < 15 || stats.maxLuma < 60) {
        return 'Museu 3D com biblioteca grande ficou escuro/engolido pelo fog: ' + JSON.stringify(stats);
      }
      return voltouAoConsole(page);
    }
  }
];
