// Capa de jogo do Desktop: um tamanho só em todas as telas, 2:3, em qualquer largura, e o ajuste de tamanho vale para todas.
import path from 'node:path';
import { inicio, nav, ate, clicar } from './fluxos.mjs';

const LARGURAS = [[1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440]];
const PRINTS = process.env.ORBITALS_CAPAS_PRINTS || '';

export const FLUXOS_CAPAS = [
  {
    id: 'fluxo-desk-capas-mesmo-tamanho', tema: 'padrao', toca: ['renderer/fork/layouts/', 'renderer/fork/desktop/', 'renderer/fork/local', 'renderer/fork/activity/'],
    descricao: 'Desktop: Início, Biblioteca, plataforma, Atividade e Jogos Locais com a mesma capa 2:3 em cinco larguras e nos três tamanhos',
    rodar: async page => {
      const antes = page.viewportSize() || await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      const erros = [];
      const medir = sel => page.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.width, r.height]; }, sel);
      const print = nome => (PRINTS ? page.screenshot({ path: path.join(PRINTS, `${nome}.png`) }) : null);
      const aba = async (nome, sel) => { await page.evaluate(n => document.querySelector(`#forkHub [data-fkdl-tab="${n}"]`)?.click(), nome); await ate(page, `!!document.querySelector('${sel}')`); await page.waitForTimeout(150); };
      const conferir = async (w, tam) => {
        const m = {};
        const onde = `${tam} ${w}`;
        await nav(page, 'home');
        await ate(page, `!!document.querySelector('.rc-featured-grid .rc-card-art')`);
        await page.waitForTimeout(200);
        m.destaque = await medir('.rc-featured-grid .rc-card-art');
        for (const id of ['continue', 'favs', 'recent']) { const r = await medir(`#rcStrip-${id} .rc-card-art`); if (r) m[id] = r; }
        const linhas = await page.evaluate(`new Set([...document.querySelectorAll('.rc-featured-grid > .rc-card')].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().top))).size`);
        if (linhas !== 1) erros.push(`${onde}: Em destaque com ${linhas} linhas`);
        await print(`inicio-${tam}-${w}`);
        await nav(page, 'platforms');
        await aba('all', '.fkdl-grid .rc-card-art');
        m.biblioteca = await medir('.fkdl-grid .rc-card-art');
        await print(`biblioteca-${tam}-${w}`);
        await aba('spines', '[data-rcplat]');
        await page.evaluate(`document.querySelector('[data-rcplat]').click()`);
        await ate(page, `!!document.querySelector('.fkdl-grid .rc-card-art')`);
        await page.waitForTimeout(150);
        m.plataforma = await medir('.fkdl-grid .rc-card-art');
        await nav(page, 'activity');
        if (await ate(page, `!!document.querySelector('.fk-top5-art')`, 3000)) { await page.waitForTimeout(150); const r = await medir('.fk-top5-art'); if (w >= 1600 && tam !== 'g') m.top5 = r; } // cinco capas grandes não cabem na janela estreita: ali elas encolhem
        await print(`atividade-${tam}-${w}`);
        await page.evaluate(`window.FORK_LOCAL_LIB && FORK_LOCAL_LIB.openModal && FORK_LOCAL_LIB.openModal()`);
        if (await ate(page, `!!document.querySelector('.fk-loc-poster')`, 3000)) { await page.waitForTimeout(200); m.locais = await medir('.fk-loc-poster'); await print(`locais-${tam}-${w}`); }
        else erros.push(`${onde}: Jogos Locais não mostrou capas`);
        await page.evaluate(`FORK_MODAL.closeAll()`);
        await page.waitForTimeout(150);
        const ref = m.destaque;
        for (const [tela, r] of Object.entries(m)) {
          if (!r) erros.push(`${onde}: ${tela} sem capa`);
          else if (Math.abs(r[0] - ref[0]) > 1.5 || Math.abs(r[1] - ref[1]) > 2) erros.push(`${onde}: ${tela} ${r.map(Math.round).join('x')}, Início ${ref.map(Math.round).join('x')}`);
          else if (Math.abs(r[1] / r[0] - 1.5) > 0.02) erros.push(`${onde}: ${tela} fora de 2:3`);
        }
        const sobra = await page.evaluate(`(() => { const e = document.querySelector('.rc-main'); return e.scrollWidth - e.clientWidth; })()`);
        if (sobra > 1) erros.push(`${onde}: rolagem lateral de ${sobra}px`);
        if (PRINTS) console.log(onde, JSON.stringify(m));
        return ref;
      };
      try {
        const m0 = await inicio(page, 'recomp-hub'); if (m0) return m0;
        for (const [width, height] of LARGURAS) { await page.setViewportSize({ width, height }); await page.waitForTimeout(150); await conferir(width, 'm'); }
        await page.setViewportSize({ width: 1920, height: 1080 });
        const larguras = {};
        for (const tam of ['p', 'g']) {
          await nav(page, 'platforms');
          await aba('all', '[data-fkdl-pop="view"]');
          await clicar(page, '[data-fkdl-pop="view"]');
          if (!(await ate(page, `!!document.querySelector('[data-fkdl-csize="${tam}"]')`, 3000))) return 'o menu de visualização não tem Tamanho das capas';
          await clicar(page, `[data-fkdl-csize="${tam}"]`);
          if (!(await ate(page, `document.querySelector('[data-fkdl-csize="${tam}"]')?.getAttribute('aria-pressed') === 'true'`, 3000))) erros.push(`tamanho ${tam} não ficou marcado`);
          await print(`menu-${tam}`);
          await page.keyboard.press('Escape');
          larguras[tam] = (await conferir(1920, tam))[0];
        }
        if (!(larguras.p < larguras.g - 40)) erros.push(`Pequenas (${larguras.p}) e Grandes (${larguras.g}) quase iguais`);
      } finally {
        await page.evaluate(`window.FORK_COVER_SIZE && FORK_COVER_SIZE.set('m')`);
        await page.setViewportSize(antes);
      }
      return erros.length ? erros.slice(0, 6).join('; ') : null;
    }
  }
];
