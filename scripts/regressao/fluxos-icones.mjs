// Ícones no tamanho certo em todas as telas do Console, na tela de um ROG Ally (dono, 22/12/2026): a Atividade usava um
// estilo que só o Desktop carrega, e os ícones abriram gigantes. Mede o que está na tela, não o texto do código.
import { ate, inicio, clicar } from './fluxos.mjs';

const MAX = 44; // px na tela de 1280x720; o maior ícone de interface do Console tem uns 30
// ícones desenhados em viewBox de 24 maiores que o limite, fora de figura de destaque (vazio, capa sem imagem, troféu)
const GRANDES = `[...document.querySelectorAll('svg[viewBox="0 0 24 24"]')].filter(e => e.getClientRects().length && !e.closest('[class*="empty"], [class*="cover"], [class*="tier"], [class*="trophy"], [class*="hero"]'))
  .map(e => ({ r: e.getBoundingClientRect(), e })).filter(x => Math.max(x.r.width, x.r.height) > ${MAX})
  .map(x => Math.round(x.r.width) + 'x' + Math.round(x.r.height) + ' em ' + String((x.e.parentElement || {}).className).slice(0, 60))`;

// lista que rola com a barra cinza do Windows (com setas), fora do padrão
const BARRAS = `[...document.querySelectorAll('.rc-shell *, .fkc *')].filter(e => e.getClientRects().length && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1 && e.offsetWidth - e.clientWidth > 13).map(e => String(e.className).slice(0, 60) + ' ' + (e.offsetWidth - e.clientWidth) + 'px')`;

const telaDoAlly = (page, on) => page.setViewportSize(on ? { width: 1280, height: 720 } : { width: 1366, height: 768 }); // 1366x768 é a do rodar.mjs

const estiloDesktop = fora => `[...document.querySelectorAll('link[href*="desktop-extras"]')].forEach(l => { l.disabled = ${fora}; })`;

export const FLUXOS_ICONES = [
  {
    id: 'fluxo-con-icones-tamanho', tema: 'console',
    toca: ['renderer/fork/activity/', 'renderer/fork/theme/', 'renderer/fork/fork.css', 'renderer/fork/util/modulos-sob-demanda', 'renderer/fork/desktop/desktop-extras.css'],
    descricao: 'Console na tela do ROG Ally: nenhum ícone gigante em nenhuma aba do Perfil nem na Retrospectiva, e a Atividade com o estilo dela',
    rodar: async (page, { telas }) => {
      await telaDoAlly(page, true);
      try {
        // outro caso pode ter aberto o Desktop nesta sessão, e o estilo dele esconderia a falha: sai enquanto este mede
        await page.evaluate(estiloDesktop(true));
        // o caso anterior pode ter acabado de remontar o Console
        const montado = `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && document.querySelector('.fkc'))`;
        if (!(await ate(page, montado, 15000))) return 'o Console não montou: ' + JSON.stringify(await page.evaluate(`({ tema: window.FORK_HUB && FORK_HUB.getTheme(), layout: window.FORK_HUB && FORK_HUB.getLayout(), casca: !!document.querySelector('.fkc'), carregado: !!window.FORK_CONSOLE })`));
        await page.evaluate(`FORK_CONSOLE.openProfile('overview')`);
        if (!(await ate(page, `document.querySelectorAll('.fkc [data-tab]').length > 3`, 6000))) return 'o Perfil do Console não abriu';
        const abas = await page.evaluate(`[...document.querySelectorAll('.fkc [data-tab]')].map(b => b.dataset.tab)`);
        for (const aba of abas) {
          await page.evaluate(`document.querySelector('.fkc [data-tab="${aba}"]').click()`);
          if (aba === 'activity' && !(await ate(page, `!!document.querySelector('.fk-act-layout .fk-act-ico')`, 8000))) return 'a Atividade não abriu no Console';
          await new Promise(r => setTimeout(r, 900));
          if (telas) await page.screenshot({ path: `${telas}/icones-console-${aba}.png` });
          const g = await page.evaluate(GRANDES);
          if (g.length) return `ícone gigante na aba ${aba}: ${g.slice(0, 5).join('; ')}`;
          const b = await page.evaluate(BARRAS);
          if (b.length) return `barra de rolagem do Windows na aba ${aba}: ${b.join('; ')}`;
          if (aba !== 'activity') continue;
          const s = await page.evaluate(`(e => ({ bar: getComputedStyle(document.querySelector('.fk-act-btn-ico')).display, w: e.getBoundingClientRect().width }))(document.querySelector('.fk-act-h .fk-act-ico'))`);
          if (s.bar !== 'inline-flex' && s.bar !== 'flex') return 'a Atividade abriu sem o estilo dela: ' + JSON.stringify(s);
          if (s.w < 12 || s.w > 28) return `ícone do título da Atividade com ${s.w}px`;
          const m = await clicar(page, '[data-atab="retro"]'); if (m) return m;
          if (!(await ate(page, `!!document.querySelector('[class*="fk-retro"]')`, 6000))) return 'a Retrospectiva não abriu';
          await new Promise(r => setTimeout(r, 600));
          if (telas) await page.screenshot({ path: `${telas}/icones-console-retro.png` });
          const gr = await page.evaluate(GRANDES);
          if (gr.length) return `ícone gigante na Retrospectiva: ${gr.slice(0, 5).join('; ')}`;
        }
        return null;
      } finally { await page.evaluate(estiloDesktop(false)); await telaDoAlly(page, false); }
    }
  },
  {
    id: 'fluxo-desk-icones-tamanho', tema: 'padrao',
    toca: ['renderer/fork/activity/', 'renderer/fork/desktop/', 'renderer/fork/layouts/', 'renderer/fork/fork.css'],
    descricao: 'Desktop na tela do ROG Ally: nenhum ícone gigante nem barra de rolagem do Windows em nenhuma página do menu lateral',
    rodar: async (page, { telas }) => {
      const m = await inicio(page, 'recomp-hub'); if (m) return m;
      await telaDoAlly(page, true);
      try {
        const navs = await page.evaluate(`[...new Set([...document.querySelectorAll('#forkHub [data-nav]')].filter(b => b.getClientRects().length).map(b => b.dataset.nav))]`);
        if (navs.length < 5) return 'menu lateral quase vazio: ' + navs;
        for (const n of navs) {
          await page.evaluate(`(b => b && b.click())(document.querySelector('#forkHub [data-nav="${n}"]'))`);
          await new Promise(r => setTimeout(r, 900));
          if (telas) await page.screenshot({ path: `${telas}/icones-desk-${n}.png` });
          const g = await page.evaluate(GRANDES);
          if (g.length) return `ícone gigante em ${n}: ${g.slice(0, 5).join('; ')}`;
          const b = await page.evaluate(BARRAS);
          if (b.length) return `barra de rolagem do Windows em ${n}: ${b.join('; ')}`;
          await page.evaluate(`document.querySelectorAll('.fk-modal-backdrop').forEach(b => b._fkClose && b._fkClose())`);
          if (await page.evaluate(`BS_FORK_BRIDGE.isGuideBlocked()`)) { // Guia rápido também mora no menu: aberto, ele segura todo clique dos casos seguintes
            await page.keyboard.press('Escape');
            if (!(await ate(page, `!BS_FORK_BRIDGE.isGuideBlocked()`, 4000))) return 'B não fechou o Guia rápido';
          }
        }
        return null;
      } finally { await telaDoAlly(page, false); }
    }
  }
];
