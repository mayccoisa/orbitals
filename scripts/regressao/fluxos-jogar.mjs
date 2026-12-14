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
import { fileURLToPath } from 'node:url';

// DESKTOP-LANCAMENTO (docs/DESKTOP-LANCAMENTO-JOGANDO-PLAN.md): prints da prova em dev-data/provas-lancamento da worktree
const PROVAS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dev-data', 'provas-lancamento');
const pausa = ms => new Promise(r => setTimeout(r, ms));
// o mesmo overlay do Console (.fkcl-stage) e não a tela antiga: classe no body, palco visível
const OVERLAY_NOVO = `(() => { const st = document.querySelector('.fkcl-stage'); return document.body.classList.contains('fkcl-launch-on')
  && !!st && st.getClientRects().length > 0 && getComputedStyle(st).visibility !== 'hidden'; })()`;
// estado do cartão do jogo em sessão contra os vizinhos do mesmo tipo
const CARTAO = sel => `(() => { const c = document.querySelector('${sel}[data-gid="${JOGAVEL.id}"]'); if (!c) return { existe: false };
  const r = c.getBoundingClientRect(); const viz = [...document.querySelectorAll('${sel}[data-gid]')].filter(v => v !== c && v.getClientRects().length).slice(0, 3)
    .map(v => { const q = v.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; });
  const l = c.querySelector('.fk-np-label');
  return { existe: true, playing: c.hasAttribute('data-fk-playing'), rotulo: l ? l.textContent : '', tam: [Math.round(r.width), Math.round(r.height)], viz,
    estado: window.FORK_NOW_PLAYING, outros: document.querySelectorAll('[data-fk-playing]').length }; })()`;
// D6: simula a volta ao Orbitals com o jogo aberto pelo mesmo IPC do main (stepAside/stepIn mandam run:aside) e exige o
// MENU à mostra: #app sem .launching, overlay apagado, o menu do modo montado. Nada é escondido à força para o print.
async function voltarComJogoAberto(page, app, menu) {
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('run:aside', true); });
  await pausa(120);
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('run:aside', false); });
  const VISTO = `(() => { const a = document.getElementById('app'); const l = document.getElementById('launch'); const st = document.querySelector('.fkcl-stage');
    const apagado = el => !el || !el.getClientRects().length || Number(getComputedStyle(el).opacity) < 0.05 || getComputedStyle(el).visibility === 'hidden';
    return !!window.FORK_NOW_PLAYING && !a.classList.contains('launching') && apagado(l) && (!st || apagado(st) || apagado(l)) && (${menu}); })()`;
  if (await ate(page, VISTO, 4000)) return null;
  return 'a volta com o jogo aberto não mostrou o menu (' + JSON.stringify(await page.evaluate(`({ app: document.getElementById('app').className, np: window.FORK_NOW_PLAYING,
    launchOp: getComputedStyle(document.getElementById('launch')).opacity, aside: document.body.classList.contains('aside'), fn: typeof (window.FORK_HUB && FORK_HUB.onWindowBackWhilePlaying), menu: (${menu}) })`)) + ')';
}
// D6: Jogar no jogo em sessão não lança de novo: aviso e nada de overlay
async function provarSemRelancar(page, disparo, nome) {
  const m = await disparo(); if (m) return `${nome}: ${m}`;
  if (!(await ate(page, `/Já está em execução|Already running/.test(document.body.innerText)`, 2500))) return `${nome}: Jogar no jogo em sessão não mostrou o aviso Já está em execução`;
  const v = await page.evaluate(`({ launching: document.getElementById('app').classList.contains('launching'), np: window.FORK_NOW_PLAYING })`);
  if (v.launching || v.np !== String(JOGAVEL.id)) return `${nome}: Jogar no jogo em sessão relançou (${JSON.stringify(v)})`;
  return null;
}
// confere o cartão durante a sessão (o menu à mostra, sem esconder nada) e depois que o jogo fecha
async function provarCartao(page, sel, nome) {
  if (!(await ate(page, `!!document.querySelector('${sel}[data-gid="${JOGAVEL.id}"][data-fk-playing]')`, 3000))) return `${nome}: o cartão não ganhou data-fk-playing (${JSON.stringify(await page.evaluate(CARTAO(sel)))})`;
  const v = await page.evaluate(CARTAO(sel));
  if (!/Jogando agora|Now playing/.test(v.rotulo)) return `${nome}: sem o rótulo Jogando agora (${JSON.stringify(v)})`;
  if (v.outros !== 1) return `${nome}: ${v.outros} cartões marcados, devia ser 1`;
  if (v.viz.some(t => t[0] !== v.tam[0] || t[1] !== v.tam[1])) return `${nome}: o cartão mudou de tamanho ${JSON.stringify(v.tam)} contra ${JSON.stringify(v.viz)}`;
  fs.mkdirSync(PROVAS, { recursive: true });
  await page.evaluate(`document.querySelector('${sel}[data-gid="${JOGAVEL.id}"]').scrollIntoView({ block: 'center' })`);
  await pausa(250);
  if (!(await page.evaluate(`(() => { const r = document.querySelector('${sel}[data-gid="${JOGAVEL.id}"]').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!e && !!e.closest('${sel}[data-gid="${JOGAVEL.id}"]'); })()`))) return `${nome}: o cartão está no DOM mas coberto (não é o que a pessoa vê)`;
  await page.screenshot({ path: path.join(PROVAS, `${nome}-cartao-jogando.png`) });
  if (!(await ate(page, `!document.querySelector('[data-fk-playing]') && window.FORK_NOW_PLAYING === null`, SEGUNDOS * 1000 + 20000))) return `${nome}: o cartão não perdeu o estado depois que o jogo fechou`;
  return null;
}
// dispara a entrada e prova o overlay novo em até 6 s; print do overlay
async function provarOverlay(page, disparo, nome) {
  const m = await disparo(); if (m) return m;
  if (!(await ate(page, OVERLAY_NOVO, 6000))) return `${nome}: o overlay .fkcl-stage não apareceu (${JSON.stringify(await page.evaluate(`({ body: document.body.className, cl: !!window.FORK_CONSOLE_LAUNCH, np: window.FORK_NOW_PLAYING, launch: (document.getElementById('launch') || {}).className, app: (document.getElementById('app') || {}).className })`))})`;
  fs.mkdirSync(PROVAS, { recursive: true });
  await page.screenshot({ path: path.join(PROVAS, `${nome}-overlay.png`) });
  return null;
}
const TEMA_CONSOLE_NO_BODY = `document.body.classList.contains('fkc-console-theme')`;
const esperarFim = page => ate(page, `window.FORK_NOW_PLAYING === null && !document.body.classList.contains('fkcl-launch-on') || window.FORK_NOW_PLAYING === null`, SEGUNDOS * 1000 + 20000);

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
  {
    id: 'fluxo-desk-lancamento-jogando', tema: 'padrao', toca: ['renderer/app.js', 'renderer/fork/layouts/manager', 'renderer/fork/theme/console-launch', 'renderer/fork/fork.css', 'renderer/fork/layouts/recomp-hub', 'renderer/fork/desktop/desktop-context-menu'],
    descricao: 'Desktop: Jogar e o menu de contexto abrem o overlay .fkcl-stage do Console; o cartão do jogo marca Jogando agora sem mudar de tamanho e desmarca ao fechar',
    rodar: async (page, { app }) => {
      const ir = async () => (await inicio(page, 'recomp-hub')) || (await nav(page, 'platforms')) || (await clicar(page, '#forkHub [data-rcplat="local"]'));
      let m = await ir(); if (m) return m;
      // entrada 1: menu de contexto do cartão (a grade fica no DOM, então o cartão é conferido aqui)
      m = await provarOverlay(page, async () => {
        await page.locator(`#forkHub .rc-card[data-gid="${JOGAVEL.id}"]`).first().click({ button: 'right', timeout: 5000 });
        return clicar(page, '[data-ctx-act="play"]');
      }, 'desktop-menu-contexto'); if (m) return m;
      // D1: no Desktop a sessão liga só fkcl-launch-on; o tema Console inteiro nunca entra no body
      if (await page.evaluate(TEMA_CONSOLE_NO_BODY)) return 'desktop: body com fkc-console-theme durante a sessão (D1)';
      m = await voltarComJogoAberto(page, app, `(() => { const h = document.getElementById('forkHub'); return !!h && h.classList.contains('open') && getComputedStyle(h).visibility !== 'hidden' && Number(getComputedStyle(h).opacity) > 0.95; })()`);
      if (m) return 'desktop: ' + m;
      m = await provarSemRelancar(page, async () => {
        await page.locator(`#forkHub .rc-card[data-gid="${JOGAVEL.id}"]`).first().click({ button: 'right', timeout: 5000 });
        return clicar(page, '[data-ctx-act="play"]');
      }, 'desktop'); if (m) return m;
      m = await provarCartao(page, '#forkHub .rc-card', 'desktop'); if (m) return m;
      await pausa(1500);
      // entrada 2: botão Jogar da página do jogo
      m = (await ir()) || (await clicar(page, `#forkHub .rc-card[data-gid="${JOGAVEL.id}"]`)); if (m) return m;
      m = await provarOverlay(page, () => clicar(page, '[data-dg="play"]'), 'desktop-jogar'); if (m) return m;
      if (!(await ate(page, `window.FORK_NOW_PLAYING === ${JSON.stringify(JOGAVEL.id)}`, 2000))) return 'desktop-jogar: FORK_NOW_PLAYING não marcou o jogo';
      if (await page.evaluate(TEMA_CONSOLE_NO_BODY)) return 'desktop-jogar: body com fkc-console-theme durante a sessão (D1)';
      if (!(await esperarFim(page))) return 'desktop-jogar: o estado não limpou depois que o jogo fechou';
      return (await page.evaluate(TEMA_CONSOLE_NO_BODY)) ? 'desktop: sobrou fkc-console-theme no body depois da sessão (D1)' : null;
    }
  },
  {
    id: 'fluxo-console-lancamento-jogando', tema: 'console', toca: ['renderer/app.js', 'renderer/fork/layouts/manager', 'renderer/fork/theme/console-launch', 'renderer/fork/fork.css', 'renderer/fork/theme/console-library', 'renderer/fork/theme/console-home'],
    descricao: 'Console: Jogar abre o overlay .fkcl-stage; o cartão da Biblioteca marca Jogando agora sem mudar de tamanho e desmarca ao fechar',
    rodar: async (page, { app }) => {
      for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg')`)); i++) { await page.keyboard.press('Escape'); await ate(page, `!document.querySelector('.fkg')`, 1500); }
      await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('library'); })()`);
      try {
        await page.locator('button, [role=tab]', { hasText: /^(Plataformas|Platforms)/ }).filter({ visible: true }).first().click({ timeout: 5000 });
        await page.locator('[data-plat="local"]').first().click({ timeout: 5000 });
        await page.locator('.fkl-tile', { hasText: JOGAVEL.title }).first().click({ timeout: 5000 });
      } catch (e) { return 'não cheguei na página do jogo: ' + String(e.message).split(String.fromCharCode(10))[0]; }
      const m = await provarOverlay(page, () => clicar(page, '[data-play]'), 'console-jogar'); if (m) return m;
      if (!(await ate(page, `window.FORK_NOW_PLAYING === ${JSON.stringify(JOGAVEL.id)}`, 2000))) return 'console: FORK_NOW_PLAYING não marcou o jogo';
      // D6: voltar ao Orbitals com o jogo aberto mostra o Console montado na Home com o cartão marcado
      let r = await voltarComJogoAberto(page, app, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted && FORK_CONSOLE.isMounted()) && !!document.querySelector('.fkh-tile[data-gid], .fkl-tile[data-gid]')`);
      if (r) return 'console: ' + r;
      const sel = (await page.evaluate(`!!document.querySelector('.fkh-tile[data-gid="${JOGAVEL.id}"]')`)) ? '.fkh-tile' : '.fkl-tile';
      if (!(await ate(page, `!!document.querySelector('.fkh-tile[data-gid="${JOGAVEL.id}"], .fkl-tile[data-gid="${JOGAVEL.id}"]')`, 3000))) return 'console: cartão do jogo fora do menu (' + JSON.stringify(await page.evaluate(`({ secao: document.querySelector('.fkc-root, #forkHub') && (document.querySelector('[data-section].is-active, .fkc-nav [aria-current]') || {}).textContent, gids: [...document.querySelectorAll('[data-gid]')].map(e => e.className.split(' ')[0] + ':' + e.getAttribute('data-gid')).slice(0, 12) })`)) + ')';
      r = await provarCartao(page, sel, 'console');
      if (r) return r;
      await ate(page, `document.body.innerText.includes('Sessão encerrada')`, 15000);
      await page.locator('button', { hasText: /^\s*Ver jogo/ }).filter({ visible: true }).first().click({ timeout: 5000 }).catch(() => {});
      if (await page.evaluate(`document.querySelectorAll('[data-fk-playing]').length`)) return 'console: sobrou cartão marcado depois da sessão';
      return null;
    }
  },
];
