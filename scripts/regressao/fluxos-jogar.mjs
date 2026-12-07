// Core 2 da suíte: abrir e jogar um jogo, nos dois temas. O jogo é o E2E Alfa da semente-local.mjs, um executável
// falso que o teste compila na pasta isolada: abre sem janela, espera SEGUNDOS e sai.
// O que o caso prova: Jogar chama launch:pc, a tela de lançamento (#launch) sobe, o processo roda e sai, a sessão
// entra em activity-sessions.json, o tempo soma em history.json e a Atividade mostra o jogo.
// O que ele NÃO prova (vai para a lista do dono): tela cheia (GAMEFS) e o desconto do preparo, o padwatch com controle
// real, o menu Home dentro do jogo e a captura; o exe falso não abre janela nenhuma.
import fs from 'node:fs';
import path from 'node:path';
import { ate, inicio, nav, clicar } from './fluxos.mjs';
import { JOGAVEL, SEGUNDOS } from './semente-local.mjs';

const TOCA = ['main.js', 'main/launcher', 'main/fork/index', 'main/fork/activity', 'main/fork/local-library', 'renderer/app.js', 'preload.js'];
const lerJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const sessoes = dados => ((lerJson(path.join(dados, 'activity-sessions.json')) || {}).sessions || []).filter(s => s.id === JOGAVEL.id);
const historico = dados => (lerJson(path.join(dados, 'history.json')) || {})[JOGAVEL.id] || null;

// registra as classes que a tela de lançamento recebe a partir daqui (ela some sozinha quando o jogo começa)
const VIGIAR_LANCAMENTO = `(() => { const el = document.getElementById('launch'); window.__e2eLaunch = [];
  if (el) new MutationObserver(() => window.__e2eLaunch.push(el.className)).observe(el, { attributes: true, attributeFilter: ['class'] });
  return !!el; })()`;

// clica Jogar e espera o ciclo inteiro: lançamento, sessão gravada e tempo somado
async function jogar(page, dados, botao) {
  const antes = sessoes(dados).length;
  if (!(await page.evaluate(VIGIAR_LANCAMENTO))) return 'a página não tem a tela de lançamento (#launch)';
  const m = await clicar(page, botao); if (m) return m;
  const t0 = Date.now();
  while (Date.now() - t0 < 40000 && sessoes(dados).length === antes) await new Promise(r => setTimeout(r, 300));
  const s = sessoes(dados);
  const lanc = await page.evaluate(`window.__e2eLaunch || []`);
  if (!lanc.some(c => /\b(on|show|ready|in)\b/.test(c) || c.trim() !== 'launch')) return `a tela de lançamento não apareceu (classes vistas ${JSON.stringify(lanc)})`;
  if (s.length === antes) return `nenhuma sessão gravada em 40 s (classes do lançamento ${JSON.stringify(lanc)})`;
  const ult = s[s.length - 1];
  if (!(ult.durationSec >= SEGUNDOS - 1 && ult.durationSec <= SEGUNDOS + 20)) return `sessão com ${ult.durationSec} s, o exe dura ${SEGUNDOS} s`;
  const h = historico(dados);
  if (!h || h.count < 1 || h.ms < (SEGUNDOS - 1) * 1000) return `tempo jogado não somou no history.json: ${JSON.stringify(h)}`;
  return null;
}

export const FLUXOS_JOGAR = [
  {
    id: 'fluxo-desk-jogar-local', tema: 'padrao', toca: [...TOCA, 'renderer/fork/desktop/desktop-game', 'renderer/fork/desktop/desktop-activity', 'renderer/fork/layouts/recomp-hub'],
    descricao: 'Desktop: Jogar num jogo local abre a tela de lançamento, grava a sessão, soma o tempo e a Atividade mostra o jogo',
    rodar: async (page, h) => {
      const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'platforms')) || (await clicar(page, '#forkHub [data-rcplat="local"]'))
        || (await clicar(page, `#forkHub .rc-card[data-gid="${JOGAVEL.id}"]`)); if (m) return m;
      const r = await jogar(page, h.dados, '[data-dg="play"]'); if (r) return r;
      // de volta ao app: a Atividade lista a sessão do jogo
      if (!(await ate(page, `!!(window.FORK_HUB && document.querySelector('#forkHub [data-nav="activity"]'))`, 15000))) return 'o app não voltou depois do jogo';
      await page.evaluate(`document.querySelector('.fkd-back') && document.querySelector('.fkd-back').click()`);
      const m2 = await nav(page, 'activity'); if (m2) return m2;
      return (await ate(page, `document.getElementById('forkHub').innerText.includes(${JSON.stringify(JOGAVEL.title)})`, 8000)) ? null : 'a Atividade não mostra a sessão do jogo';
    }
  },
  {
    id: 'fluxo-console-jogar-local', tema: 'console', toca: [...TOCA, 'renderer/fork/theme/console-game', 'renderer/fork/theme/console-library'],
    descricao: 'Console: Jogar num jogo local abre a tela de lançamento, grava a sessão, soma o tempo e a página do jogo mostra a última sessão',
    rodar: async (page, h) => {
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
      try {
        await page.locator('button, [role=tab]', { hasText: /^(Plataformas|Platforms)/ }).filter({ visible: true }).first().click({ timeout: 5000 });
        await page.locator('[data-plat="local"]').first().click({ timeout: 5000 });
        await page.locator('.fkl-tile', { hasText: JOGAVEL.title }).first().click({ timeout: 5000 });
      } catch (e) { return 'não cheguei na página do jogo: ' + String(e.message).split(String.fromCharCode(10))[0]; }
      const r = await jogar(page, h.dados, '[data-play]'); if (r) return r;
      // fim de sessão: o resumo Sessão encerrada sobe com o jogo; Ver jogo reabre a página, que deixa de dizer Nunca jogado
      if (!(await ate(page, `document.body.innerText.includes('Sessão encerrada') && document.body.innerText.includes(${JSON.stringify(JOGAVEL.title)})`, 15000))) return 'o resumo Sessão encerrada não apareceu';
      try { await page.locator('button', { hasText: /^\s*Ver jogo/ }).filter({ visible: true }).first().click({ timeout: 5000 }); } catch { return 'o resumo da sessão não tem Ver jogo'; }
      if (!(await ate(page, `!!document.querySelector('[data-play]') && !document.querySelector('.fkg-hero, [data-play]').closest('body').innerText.includes('Nunca jogado')`, 8000))) return 'a página do jogo ainda diz Nunca jogado';
      try { await page.locator('button, [role=tab]', { hasText: /^\s*Atividade/ }).filter({ visible: true }).first().click({ timeout: 5000 }); } catch { return 'sem a aba Atividade na página do jogo'; }
      return (await ate(page, `!document.body.innerText.includes('Nenhuma sessão')`, 3000)) ? null : 'a aba Atividade não mostra a sessão';
    }
  },
  {
    // PR #3 (docs/TELAS-ANTIGAS-PLAN.md): o #fkCover fica por cima da estante 3D e da sala do upstream o tempo todo no
    // Console, inclusive enquanto o hub segura até #app.launching e some; um quadro sem ele mostra a estante por trás
    id: 'fluxo-console-jogar-capa', tema: 'console', toca: [...TOCA, 'renderer/fork/layouts/manager', 'renderer/fork/fork.css', 'renderer/fork/theme/console-game'],
    descricao: 'Console: abrir e jogar um jogo nunca deixa a estante do upstream aparecer por trás (#fkCover em todos os quadros)',
    rodar: async (page, h) => {
      // roda depois do fluxo-console-jogar-local, que termina na página do jogo (.fkg): B até sair, como o paginaCon
      for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg')`)); i++) { await page.keyboard.press('Escape'); await ate(page, `!document.querySelector('.fkg')`, 1500); }
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
      try {
        await page.locator('button, [role=tab]', { hasText: /^(Plataformas|Platforms)/ }).filter({ visible: true }).first().click({ timeout: 5000 });
        await page.locator('[data-plat="local"]').first().click({ timeout: 5000 });
        await page.locator('.fkl-tile', { hasText: JOGAVEL.title }).first().click({ timeout: 5000 });
      } catch (e) {
        const onde = await page.evaluate(`({ secao: FORK_CONSOLE.getSection(), abas: [...document.querySelectorAll('button, [role=tab]')].filter(b => b.getClientRects().length).map(b => b.textContent.trim()).filter(Boolean).slice(0, 12) })`);
        return 'não cheguei na página do jogo: ' + String(e.message).split(String.fromCharCode(10))[0] + ' ' + JSON.stringify(onde);
      }
      // amostra a cada 20 ms: a capa existe, não está .off e o CSS não a esconde
      await page.evaluate(`(() => { const v = window.__e2eCapa = { amostras: 0, lancando: 0, falhas: [] };
        v.timer = setInterval(() => { const c = document.getElementById('fkCover'); const a = document.getElementById('app');
          const ok = !!c && !c.classList.contains('off') && getComputedStyle(c).display !== 'none';
          v.amostras++; if (a && a.classList.contains('launching')) v.lancando++;
          if (!ok && v.falhas.length < 4) v.falhas.push({ capa: !!c, off: !!c && c.classList.contains('off'), app: a ? a.className : '' }); }, 20); })()`);
      const r = await jogar(page, h.dados, '[data-play]');
      await ate(page, `document.body.innerText.includes('Sessão encerrada')`, 15000);
      const v = await page.evaluate(`(() => { const v = window.__e2eCapa; clearInterval(v.timer); return { amostras: v.amostras, lancando: v.lancando, falhas: v.falhas }; })()`);
      // sai como o fluxo-console-jogar-local: Ver jogo fecha o resumo da sessão e deixa a página do jogo, que o próximo caso já trata
      await page.locator('button', { hasText: /^\s*Ver jogo/ }).filter({ visible: true }).first().click({ timeout: 5000 }).catch(() => {});
      if (r) return r;
      if (v.amostras < 50) return `poucas amostras da capa (${v.amostras}); o vigia não rodou`;
      if (!v.lancando) return 'o #app nunca ficou .launching: a amostra não cobriu a abertura';
      return v.falhas.length ? `a capa sumiu em ${v.falhas.length}+ amostra(s): ${JSON.stringify(v.falhas)}` : null;
    }
  },
];
