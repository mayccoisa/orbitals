// Core 4 da suíte: navegação por controle simulado e isolamento de input em cada camada do fork, nos dois temas.
// Controle por tecla (mapa.json, "teclas"): Enter=A, Esc=B, setas=D-pad; Console Q/E=LB/RB e H=Guia; Padrão PageUp/PageDown=LB/RB e Home=Guia.
// Isolamento (skill modal-input-isolation): setas e A agem só na camada do topo e a tela de baixo não muda de foco nem de
// estado; B fecha só a camada do topo; com duas camadas, B fecha uma por vez.
// Cada caso compara um retrato da tela de baixo antes e depois do input; o retrato é JSON para comparar por igualdade.
import { ABRE_GRADE_COLECOES, ate, inicio, clicar } from './fluxos.mjs';
import { paginaDesk, paginaCon } from './fluxos-pagina.mjs';
import fs from 'node:fs';
import path from 'node:path';

const espera = ms => new Promise(r => setTimeout(r, ms));
async function aperta(page, k, ms = 450) { await page.keyboard.press(k); await espera(ms); }
const ler = (page, expr) => page.evaluate(`(() => { try { return JSON.stringify(${expr}); } catch (e) { return 'erro: ' + e.message; } })()`);
const conta = sel => `document.querySelectorAll('${sel}').length`;
const MODAL = '.fk-modal-backdrop';
// camada de teste com um botão que marca window.__fkA quando A o aciona
// (o handler entra por addEventListener: a CSP do app barra onclick inline)
const ABRE_TESTE = `(b => { b.querySelector('[data-e2e-a]').addEventListener('click', () => { window.__fkA = (window.__fkA || 0) + 1; }); return true; })(FORK_MODAL.open({ html: '<div class="fk-modal"><button type="button" data-e2e-a>ok</button></div>', ariaLabel: 'teste' }))`;
const FOCO_C = `(document.querySelector('.fx-focus') || { getAttribute: () => null }).getAttribute('data-fx-id')`;

// confere que o retrato da tela de baixo não mudou depois das teclas, com a camada do topo ainda aberta
async function setasIsoladas(page, { baixo, topo, teclas = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'] }) {
  const antes = await ler(page, baixo);
  for (const k of teclas) await aperta(page, k, 300);
  if (!(await page.evaluate(topo))) return `a camada do topo fechou com as setas (${teclas.join(', ')})`;
  const depois = await ler(page, baixo);
  return depois === antes ? null : `as setas mexeram na tela de baixo: ${antes.slice(0, 120)} -> ${depois.slice(0, 120)}`;
}
// B fecha uma camada por vez: depois de cada B, a contagem cai um e a tela de baixo segue igual
async function bUmaPorVez(page, { baixo, contagem, n }) {
  const antes = await ler(page, baixo);
  for (let i = n; i > 0; i--) {
    await page.keyboard.press('Escape');
    if (!(await ate(page, `(${contagem}) === ${i - 1}`, 2500))) return `B ${n - i + 1}: esperava ${i - 1} camada(s), veio ${await page.evaluate(contagem)}`;
    await espera(350);
    if ((await page.evaluate(contagem)) !== i - 1) return `B ${n - i + 1} fechou mais de uma camada`;
  }
  const depois = await ler(page, baixo);
  return depois === antes ? null : `fechar as camadas mexeu na tela de baixo: ${antes.slice(0, 120)} -> ${depois.slice(0, 120)}`;
}
// A na camada de teste aciona o botão dela e nada fora dela recebe clique
async function aIsolado(page, baixo) {
  await page.evaluate(`(() => { window.__fkA = 0; window.__fkFora = []; if (!window.__fkEsc) { window.__fkEsc = true;
    document.addEventListener('click', e => { if (!e.target.closest || !e.target.closest('${MODAL}')) window.__fkFora.push((e.target.className || e.target.tagName) + ''); }, true); } })()`);
  const m = await page.evaluate(`(() => { ${ABRE_TESTE}; return null; })()`); if (m) return m;
  await espera(500); // a camada arma na soltura: o A precisa vir depois de ela assentar
  const antes = await ler(page, baixo);
  await aperta(page, 'Enter', 500);
  const r = await page.evaluate(`({ a: window.__fkA, fora: window.__fkFora, n: ${conta(MODAL)} })`);
  if (r.a !== 1) return `A não acionou o botão da camada do topo (cliques: ${r.a})`;
  if (r.fora.length) return `A chegou à tela de baixo: ${r.fora.join(', ')}`;
  if ((await ler(page, baixo)) !== antes) return 'A mexeu na tela de baixo';
  return bUmaPorVez(page, { baixo, contagem: conta(MODAL), n: 1 });
}

// O Guia é a janela home.html (as teclas chegam a ela pelo shelf:menuKey): B fecha só ele e a tela de baixo fica igual.
// Guia por cima de uma camada do fork não entra: com FORK_MODAL no topo, H/Home são do topo e não abrem o Guia.
async function guiaB(page, baixo) {
  const antes = await ler(page, baixo);
  await aperta(page, 'Escape', 900);
  if (await page.evaluate(`BS_FORK_BRIDGE.isGuideBlocked()`)) return 'B não fechou o Guia';
  const depois = await ler(page, baixo);
  return depois === antes ? null : `B no Guia mexeu na tela de baixo: ${antes.slice(0, 100)} -> ${depois.slice(0, 100)}`;
}

const R3_TOCA = ['main/padwatch', 'main/homemenu', 'renderer/app', 'renderer/fork/layouts/manager', 'renderer/home'];
// ---------- Console ----------
const SECAO = `FORK_CONSOLE.getSection()`;
async function homeCon(page) {
  await page.evaluate(`(() => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); })()`);
  for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg, .fkcol-layer:not([hidden]), .fkgm, .fkc-session-layer:not([hidden])')`)); i++) await aperta(page, 'Escape', 500);
  for (const k of ['Escape', 'Escape', 'e', 'q']) await aperta(page, k, 380);
  return (await ate(page, `${SECAO} === 'home' && !!document.querySelector('.fkc-host .fx-focus')`, 3000)) ? null : `não voltei ao Início (${await ler(page, `[${SECAO}, ${FOCO_C}]`)})`;
}
// página do jogo: a aba aberta (data-game-tab) e o cartão da Visão geral em foco
const TABS_C = `[(document.querySelector('.fkg') || { dataset: {} }).dataset.gameTab, ...[...document.querySelectorAll('.fkg [data-gcard].fx-focus')].map(b => b.dataset.gcard)]`;
const PAINEL_C = `[${TABS_C}, !!document.querySelector('.fkg'), ${SECAO}]`;
const COL = '.fkcol-layer:not([hidden])';
async function sugestoes(page) {
  const m = await homeCon(page); if (m) return m;
  await page.evaluate(`FORK_CONSOLE.goSection('library')`);
  try { await page.locator('button, [role=tab]', { hasText: /^(Coleções|Collections)/ }).first().click({ timeout: 5000 }); } catch { return 'não achei a aba Coleções'; }
  await page.evaluate(ABRE_GRADE_COLECOES);
  try { await page.locator('[data-col-sugs]').filter({ visible: true }).first().click({ timeout: 15000 }); } catch { return 'Coleções sem o botão Ver sugestões depois de 15 s'; }
  if (!(await ate(page, `!!document.querySelector('${COL}')`))) return 'Sugestões não abriu a camada';
  await espera(500);
  return null;
}
const BAIXO_COL = `[${SECAO}, [...document.querySelectorAll('[data-col-sugs]')].length, (document.querySelector('.fkl-tabs .active, [role=tab][aria-selected=true]') || {}).textContent]`;
async function opcoesCon(page) {
  const m = await paginaCon(page); if (m) return m;
  const c = await clicar(page, '.fkg [data-gmenu]'); if (c) return c;
  if (!(await ate(page, `!!document.querySelector('.fkgm')`, 3000))) return 'Opções não abriu a camada .fkgm';
  await espera(500);
  return null;
}

const TOCA_C = ['renderer/fork/theme/console', 'renderer/fork/layouts/manager', 'renderer/fork/util/modal', 'renderer/fork/console/', 'renderer/app.js'];
const TOCA_D = ['renderer/fork/layouts/', 'renderer/fork/util/modal', 'renderer/fork/desktop/', 'renderer/fork/hub', 'renderer/app.js'];

export const FLUXOS_INPUT = [
  // ----- navegação -----
  {
    id: 'fluxo-console-nav-a-secao', tema: 'console', toca: TOCA_C,
    descricao: 'Console: seta não troca de seção nem para na aba, RB entra na Biblioteca já no conteúdo e B volta ao Início',
    rodar: async page => {
      const m = await homeCon(page); if (m) return m;
      for (const k of ['ArrowRight', 'ArrowUp', 'ArrowUp']) await aperta(page, k);
      if (!(await page.evaluate(`${SECAO} === 'home' && !!document.querySelector('.fkc-host .fx-focus')`))) return `seta: ${await ler(page, `[${SECAO}, ${FOCO_C}]`)}`;
      await aperta(page, 'e', 700);
      if ((await page.evaluate(SECAO)) !== 'library') return `RB não entrou na Biblioteca: ${await page.evaluate(SECAO)}`;
      if (!(await ate(page, `!!document.querySelector('.fkc-host .fx-focus:not([data-fx-tab])')`, 3000))) return 'a Biblioteca não abriu com o foco abaixo das abas';
      await aperta(page, 'Escape');
      return (await ate(page, `${SECAO} === 'home' && !!document.querySelector('.fkc-host .fx-focus')`, 2000)) ? null : `B não voltou ao Início: ${await ler(page, `[${SECAO}, ${FOCO_C}]`)}`;
    }
  },
  {
    id: 'fluxo-console-abre-no-primeiro-jogo', tema: 'console', toca: [...TOCA_C, 'renderer/fork/theme/console-home'],
    descricao: 'Console: aberto antes de a varredura terminar, o foco vai para o primeiro jogo quando a biblioteca chega',
    rodar: async page => {
      const m = await homeCon(page); if (m) return m;
      const r = await page.evaluate(`(() => { const B = BS_FORK_BRIDGE, C = FORK_CONSOLE, ctx = C.getCtx(), real = ctx.getShelves;
        const ler = () => ({ jogos: document.querySelectorAll('.fkh-tile[data-row]').length, foco: ${FOCO_C} });
        try { ctx.getShelves = () => []; C.unmount(); C.mount(document.getElementById('forkHub'), ctx); const antes = ler(); ctx.getShelves = real; C.refreshLibrary(); return { antes, depois: ler() }; }
        finally { ctx.getShelves = real; } })()`);
      if (r.antes.jogos) return 'a biblioteca vazia não foi simulada: ' + JSON.stringify(r);
      return r.depois.jogos && /^row-/.test(r.depois.foco) && r.depois.foco !== 'row-library' ? null : 'foco errado: ' + JSON.stringify(r);
    }
  },
  {
    // dono, 22/12/2026: "os botões de trocar de aba não devem mais aceitar seta. Deve só ser no RB e LB. Ou no clique."
    id: 'fluxo-console-abas-sem-seta', tema: 'console', toca: [...TOCA_C, 'renderer/fork/theme/focus-engine', 'renderer/fork/music/', 'renderer/fork/downloads/', 'renderer/fork/activity/'],
    descricao: 'Console: em toda seção e aba, nenhuma seta chega a um botão de aba; LB/RB, LT/RT e o clique trocam, e o foco cai no conteúdo',
    rodar: async page => {
      const m = await homeCon(page); if (m) return m;
      // a ação do controle, pelo mesmo ponto que o manager usa: a tecla do teclado seria escrita nos campos de busca
      const ACAO = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', e: 'rb', c: 'rt', m: 'menu', Escape: 'back' };
      const aperta = async (pg, k, ms = 450) => { await pg.evaluate(`FORK_CONSOLE.handle('${ACAO[k]}')`); await espera(ms); };
      const ESTADO = `(() => { const f = document.querySelector('.fkc .fx-focus'), p = document.querySelector('.fkc-host .fk-pad-focus'); const naAba = [f, p].find(x => x && x.matches('[data-fx-tab], [data-atab], [data-dl-tab], [data-m-tab], [data-sec]:not(.fkc-avatar)'));
        return { onde: [FORK_CONSOLE.getSection(), FORK_CONSOLE.getTab(), ...[...document.querySelectorAll('.fkc-host [data-fx-tab].sel, .fkc-host [data-atab].active')].map(b => b.textContent.trim())].join(' › '), aba: naAba ? naAba.textContent.trim() : '', foco: !!(f && f.isConnected) || !!p, itens: document.querySelectorAll('.fkc-host [data-fx]:not([data-fx-tab])').length, topo: !!(f && f.closest('.fkc-bar')) }; })()`;
      const confere = async rotulo => {
        await ate(page, `(e => e.foco || !e.itens)(${ESTADO})`, 4000);
        const antes = await page.evaluate(ESTADO);
        if (antes.aba) return `${rotulo}: a tela abriu com o foco na aba ${antes.aba}`;
        if (!antes.foco && antes.itens) return `${rotulo}: a tela abriu sem foco no conteúdo`;
        for (const k of ['ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowLeft']) {
          await aperta(page, k, 70);
          const e = await page.evaluate(ESTADO);
          if (e.aba) return `${rotulo}: ${k} parou na aba ${e.aba}`;
          if (e.topo) return `${rotulo}: ${k} subiu para a barra do topo`;
          if (e.onde !== antes.onde) return `${rotulo}: ${k} trocou de aba (${antes.onde} para ${e.onde})`;
        }
        return null;
      };
      let r = await confere('Início'); if (r) return r;
      const vistos = [];
      for (const [secao, abas] of [['library', 5], ['apps', 0], ['news', 2], ['store', 3]]) {
        await aperta(page, 'e', 700);
        if ((await page.evaluate(SECAO)) !== secao) return `RB não chegou em ${secao}: ${await page.evaluate(SECAO)}`;
        for (let i = 0; i < abas; i++) {
          r = await confere(`${secao}, aba ${i + 1}`); if (r) return r;
          const antes = (await page.evaluate(ESTADO)).onde; vistos.push(antes);
          await aperta(page, 'c', 600);
          if ((await page.evaluate(ESTADO)).onde === antes) return `${secao}: RT não trocou de aba (${antes})`;
        }
      }
      for (const s of ['downloads', 'music']) {
        await page.evaluate(`FORK_CONSOLE.${s === 'music' ? 'openMusic' : 'openDownloads'}()`); await espera(700);
        r = await confere(s); if (r) return r;
      }
      await aperta(page, 'm', 700);
      if ((await page.evaluate(SECAO)) !== 'profile') return 'Start não abriu o Perfil';
      const n = await page.evaluate(`document.querySelectorAll('.fkc-tabs [data-tab]').length`);
      for (let i = 0; i < n; i++) {
        const tab = await page.evaluate(`FORK_CONSOLE.getTab()`);
        r = await confere(`Perfil, ${tab}`); if (r) return r;
        if (tab === 'activity') {
          if (!(await ate(page, `!!document.querySelector('[data-atab="retro"]')`, 6000))) return 'a Atividade não abriu';
          await aperta(page, 'c', 900);
          if (!(await page.evaluate(`document.querySelector('[data-atab="retro"]').classList.contains('active')`))) return 'RT não abriu a Retrospectiva';
          r = await confere('Atividade, Retrospectiva'); if (r) return r;
        }
        await aperta(page, 'e', 600);
        if ((await page.evaluate(`FORK_CONSOLE.getTab()`)) === tab) return `RB não trocou a aba do Perfil (${tab})`;
      }
      // o clique do mouse continua trocando
      const c = await clicar(page, '.fkc-tabs [data-tab="achievements"]'); if (c) return c;
      await espera(500);
      if ((await page.evaluate(`FORK_CONSOLE.getTab()`)) !== 'achievements') return 'o clique não trocou a aba do Perfil';
      await aperta(page, 'Escape', 600);
      if ((await page.evaluate(SECAO)) !== 'home') return 'B no Perfil não voltou ao Início';
      // no Início, B alcança os ícones do topo; a seta anda só neles e desce para os jogos
      await aperta(page, 'Escape', 400);
      for (let i = 0; i < 6; i++) { await aperta(page, i < 3 ? 'ArrowLeft' : 'ArrowRight', 80); const e = await page.evaluate(ESTADO); if (e.aba || !e.topo) return `barra do Início: a seta foi para ${e.aba || 'fora dela'}`; }
      await aperta(page, 'ArrowDown', 300);
      return (await page.evaluate(`!!document.querySelector('.fkc-host .fx-focus')`)) ? null : 'a seta para baixo não voltou para os jogos';
    }
  },
  {
    id: 'fluxo-console-login-email', tema: 'console', toca: ['renderer/fork/cloud/cloud-login', 'main/fork/hub-sync', 'main/fork/index'],
    descricao: 'Console: a tela Entrar na conta abre, a aba E-mail envia e o erro aparece na tela (o ambiente de teste não sai para a rede)',
    rodar: async page => {
      const m = await homeCon(page); if (m) return m;
      await page.evaluate(`(() => { const s = document.createElement('script'); s.src = 'fork/cloud/cloud-login.js'; s.onload = () => window.FORK_HUB_LOGIN.open({}); if (window.FORK_HUB_LOGIN) window.FORK_HUB_LOGIN.open({}); else document.head.appendChild(s); })()`);
      if (!(await ate(page, `!!document.querySelector('[data-cl-tab="email"]')`, 6000))) return 'a tela de login não abriu';
      await page.click('[data-cl-tab="email"]');
      if (!(await ate(page, `!!document.querySelector('#clEmail') && !!document.querySelector('#clPass')`, 3000))) return 'a aba E-mail não mostrou os campos';
      await page.fill('#clEmail', 'teste@example.invalid');
      await page.fill('#clPass', 'senha-de-teste');
      await page.click('[data-cl-email-next]');
      const ok = await ate(page, `/Ambiente de teste|não envia|Não foi possível/i.test((document.querySelector('[data-cl-body]') || {}).innerText || '')`, 8000);
      const senhaLimpa = await page.evaluate(`(document.querySelector('#clPass') || { value: '' }).value === ''`);
      await page.evaluate(`document.querySelector('[data-cl-close]') && document.querySelector('[data-cl-close]').click()`);
      if (!ok) return 'o envio não mostrou erro na tela';
      return senhaLimpa ? null : 'a senha ficou no campo depois do envio';
    }
  },
  {
    id: 'fluxo-console-inicio-x-notificacoes', tema: 'console', toca: [...TOCA_C, 'renderer/fork/theme/console-home', 'renderer/fork/theme/console-notifications'],
    descricao: 'Console: no Início, X abre a central de notificações (não o jogo, que é o A) e B fecha voltando ao sino',
    rodar: async page => {
      const m = await homeCon(page); if (m) return m;
      await aperta(page, 'ArrowDown', 600);
      const NOTIF = `!!document.querySelector('.fkc-notif-layer:not([hidden])')`;
      await aperta(page, 'x', 700);
      if (await page.evaluate(`!!document.querySelector('.fkg')`)) return 'X abriu a página do jogo';
      if (!(await ate(page, NOTIF, 2000))) return `X não abriu as notificações (foco ${await page.evaluate(FOCO_C)})`;
      await aperta(page, 'Escape', 600);
      if (await page.evaluate(NOTIF)) return 'B não fechou as notificações';
      return (await ate(page, `${FOCO_C} === 'tool-notif' && ${SECAO} === 'home'`, 2000)) ? null : `B não voltou ao sino: ${await ler(page, `[${SECAO}, ${FOCO_C}]`)}`;
    }
  },
  {
    id: 'fluxo-console-nav-jogo-lb-rb', tema: 'console', toca: [...TOCA_C, 'renderer/fork/theme/console-game'],
    descricao: 'Console: no Palco da página do jogo RB pula para o painel ou atalho seguinte e LB volta, sem sair da página',
    rodar: async page => {
      const m = await paginaCon(page); if (m) return m;
      await aperta(page, 'e', 600); // da Visão geral à primeira aba
      const a0 = await ler(page, TABS_C);
      await aperta(page, 'e', 600);
      const a1 = await ler(page, TABS_C);
      if (a1 === a0) return `RB não trocou de aba (${a0})`;
      await aperta(page, 'q', 600);
      const a2 = await ler(page, TABS_C);
      if (a2 !== a0) return `LB não voltou à aba de antes: ${a0} -> ${a1} -> ${a2}`;
      return (await page.evaluate(`!!document.querySelector('.fkg') && ${SECAO} === 'library'`)) ? null : 'LB/RB saíram da página do jogo';
    }
  },
  {
    id: 'fluxo-console-nav-jogo-setas', tema: 'console', toca: [...TOCA_C, 'renderer/fork/theme/console-game', 'renderer/fork/theme/focus-engine'],
    descricao: 'Console: na página do jogo o D-pad desce das ações aos cartões e sobe de volta sem parar nas abas, ← → percorrem os cartões, e numa aba com lista o conteúdo sobe para a tela',
    rodar: async page => {
      const m = await paginaCon(page); if (m) return m;
      const G = "(document.querySelector('.fkg .fx-focus') || { dataset: {} }).dataset.fxGroup";
      if (!(await ate(page, "!!document.querySelector('.fkg .fkg-pn-s')", 6000))) return 'os cartões ficaram sem dado no jogo da semente';
      if ((await page.evaluate(G)) !== 'game-actions') return `o foco inicial não está nas ações: ${await page.evaluate(G)}`;
      const passos = [['ArrowDown', 'game-panels'], ['ArrowDown', 'game-panels'], ['ArrowUp', 'game-actions']];
      for (const [k, g] of passos) { await aperta(page, k, 450); const at = await page.evaluate(G); if (at !== g) return `${k} foi a ${at}, esperado ${g}`; }
      // ← → percorrem cada fileira na ordem e param na ponta (D7)
      const ID = "(document.querySelector('.fkg .fx-focus') || { dataset: {} }).dataset.gcard";
      for (const [desce, sel] of [[1, '.fkg-pns .fkg-pn']]) {
        const ordem = await page.evaluate(`[...document.querySelectorAll('.fkg ${sel}')].map(b => b.dataset.gcard)`);
        for (let i = 0; i < desce; i++) await aperta(page, 'ArrowDown', 450);
        while ((await page.evaluate(ID)) !== ordem[0]) { const antes = await page.evaluate(ID); await aperta(page, 'ArrowLeft', 350); if ((await page.evaluate(ID)) === antes) return `← não chegou ao começo da fileira ${sel}: parou em ${antes}`; }
        for (const [k, seq] of [['ArrowRight', ordem.slice(1).concat(ordem[ordem.length - 1])], ['ArrowLeft', ordem.slice(0, -1).reverse().concat(ordem[0])]]) {
          for (const esperado of seq) { await aperta(page, k, 350); const at = await page.evaluate(ID); if (at !== esperado) return `${k} na fileira ${sel} foi a ${at}, esperado ${esperado}`; }
        }
        for (let i = 0; i < desce; i++) await aperta(page, 'ArrowUp', 450);
      }
      if ((await page.evaluate(G)) !== 'game-actions') return `depois dos cartões o foco não voltou às ações: ${await page.evaluate(G)}`;
      // Conquistas pelo RB: o foco fica no Jogar; ↓ entra na lista e as abas vão para o topo; ↑ volta e a página desce de novo
      await aperta(page, 'e', 700);
      if ((await page.evaluate(G)) !== 'game-actions') return 'RB tirou o foco das ações';
      if (!(await ate(page, "!!document.querySelector('.fkg-panel .fkg-ach')", 5000))) return 'Conquistas não carregou';
      await aperta(page, 'ArrowDown', 500);
      const T = "Math.round(document.querySelector('.fkg-tabs').getBoundingClientRect().top - document.querySelector('.fkg').getBoundingClientRect().top)";
      if ((await page.evaluate(G)) !== 'game-panel' || (await page.evaluate(T)) > 1) return `↓ não levou o conteúdo ao topo: ${await page.evaluate(G)}, abas a ${await page.evaluate(T)} px`;
      for (let i = 0; i < 6; i++) await aperta(page, 'ArrowDown', 120);
      const coberto = await page.evaluate("(() => { const f = document.querySelector('.fkg .fx-focus').getBoundingClientRect(), a = document.querySelector('.fkg-tabs').getBoundingClientRect(); return f.top < a.bottom - 1; })()");
      if (coberto) return 'o item em foco ficou atrás das abas';
      for (let i = 0; i < 12 && (await page.evaluate(G)) !== 'game-actions'; i++) await aperta(page, 'ArrowUp', 160);
      await espera(200);
      if ((await page.evaluate(G)) !== 'game-actions' || (await page.evaluate("document.querySelector('.fkg-scroll').scrollTop")) > 0) return '↑ não voltou ao alto da página';
      await aperta(page, 'q', 400);
      return null;
    }
  },
  // ----- isolamento: FORK_MODAL -----
  {
    id: 'fluxo-console-isola-modal-a', tema: 'console', toca: TOCA_C,
    descricao: 'Console: A numa camada FORK_MODAL aciona só o botão dela; B fecha só ela',
    rodar: async page => (await homeCon(page)) || aIsolado(page, `[${SECAO}, ${FOCO_C}]`)
  },
  // ----- isolamento: Sugestões de coleção -----
  {
    id: 'fluxo-console-isola-colecoes', tema: 'console', toca: [...TOCA_C, 'renderer/fork/collections'],
    descricao: 'Console: setas em Sugestões de coleção ficam na camada; B fecha só ela; com um FORK_MODAL por cima, B fecha um por vez',
    rodar: async page => {
      let m = await sugestoes(page); if (m) return m;
      if (!(await page.evaluate(`!!document.querySelector('${COL} .fx-focus') || !!(document.activeElement && document.activeElement.closest('${COL}'))`))) return 'o foco não entrou na camada de Sugestões';
      m = await setasIsoladas(page, { baixo: BAIXO_COL, topo: `!!document.querySelector('${COL}')`, teclas: ['ArrowDown', 'ArrowUp'] }); if (m) return m;
      m = await bUmaPorVez(page, { baixo: BAIXO_COL, contagem: conta(COL), n: 1 }); if (m) return m;
      m = await sugestoes(page); if (m) return m;
      await page.evaluate(ABRE_TESTE); await espera(500);
      return bUmaPorVez(page, { baixo: BAIXO_COL, contagem: `${conta(COL)} + ${conta(MODAL)}`, n: 2 });
    }
  },
  // ----- isolamento: Opções do jogo (.fkgm) -----
  {
    id: 'fluxo-console-isola-opcoes-jogo', tema: 'console', toca: [...TOCA_C, 'renderer/fork/theme/console-game'],
    descricao: 'Console: setas nas Opções do jogo (.fkgm) não mexem na página; B fecha só o menu; com FORK_MODAL por cima, B fecha um por vez',
    rodar: async page => {
      let m = await opcoesCon(page); if (m) return m;
      m = await setasIsoladas(page, { baixo: PAINEL_C, topo: `!!document.querySelector('.fkgm')`, teclas: ['ArrowDown', 'ArrowDown', 'ArrowUp'] }); if (m) return m;
      if (!(await page.evaluate(`!!document.querySelector('.fkgm .fx-focus') || !!(document.activeElement && document.activeElement.closest('.fkgm'))`))) return 'o foco não está dentro das Opções';
      m = await bUmaPorVez(page, { baixo: PAINEL_C, contagem: conta('.fkgm'), n: 1 }); if (m) return m;
      const c = await clicar(page, '.fkg [data-gmenu]'); if (c) return c;
      if (!(await ate(page, `!!document.querySelector('.fkgm')`, 3000))) return 'Opções não reabriu';
      await espera(400); await page.evaluate(ABRE_TESTE); await espera(500);
      return bUmaPorVez(page, { baixo: PAINEL_C, contagem: `${conta('.fkgm')} + ${conta(MODAL)}`, n: 2 });
    }
  },
  // ----- isolamento: Guia -----
  {
    id: 'fluxo-console-isola-guia', tema: 'console', toca: [...TOCA_C, 'renderer/home', 'main/homemenu'],
    descricao: 'Console: com o Guia aberto, setas não mexem na tela de baixo e B fecha só o Guia',
    rodar: async page => {
      let m = await homeCon(page); if (m) return m;
      await aperta(page, 'h', 900);
      if (!(await page.evaluate(`BS_FORK_BRIDGE.isGuideBlocked()`))) return 'H não abriu o Guia';
      const baixo = `[${SECAO}, ${FOCO_C}]`;
      m = await setasIsoladas(page, { baixo, topo: `BS_FORK_BRIDGE.isGuideBlocked()`, teclas: ['ArrowRight', 'ArrowDown'] }); if (m) return m;
      return guiaB(page, baixo);
    }
  },
  // ----- Padrão -----
  {
    id: 'fluxo-desk-nav-jogo-lb-rb', tema: 'padrao', toca: [...TOCA_D, 'renderer/fork/desktop/desktop-game'],
    descricao: 'Desktop: na página do jogo RB vai para a aba seguinte e LB volta',
    rodar: async page => {
      const m = await paginaDesk(page); if (m) return m;
      const P = `(document.querySelector('.fkd-panel') || { dataset: {} }).dataset.panel`;
      const p0 = await page.evaluate(P);
      await aperta(page, 'PageDown', 600);
      const p1 = await page.evaluate(P);
      if (p1 === p0) return `RB não trocou a aba (${p0})`;
      await aperta(page, 'PageUp', 600);
      const p2 = await page.evaluate(P);
      if (p2 !== p0) return `LB não voltou: ${p0} -> ${p1} -> ${p2}`;
      return (await page.evaluate(`!!document.querySelector('#rcMain > .fkd-game')`)) ? null : 'LB/RB saíram da página do jogo';
    }
  },
  {
    id: 'fluxo-desk-isola-modal-a', tema: 'padrao', toca: TOCA_D,
    descricao: 'Desktop: A numa camada FORK_MODAL aciona só o botão dela; B fecha só ela e o hub segue aberto',
    rodar: async page => (await inicio(page, 'recomp-hub')) || aIsolado(page, `[FORK_HUB.isOpen(), (document.querySelector('#forkHub .active[data-nav]') || {}).dataset, (document.activeElement || {}).id]`)
  },
  {
    id: 'fluxo-desk-isola-capa', tema: 'padrao', toca: [...TOCA_D, 'renderer/fork/desktop/desktop-cover-search', 'renderer/fork/desktop/desktop-game-menu'],
    descricao: 'Desktop: menu "…" com a busca de capa por cima; setas e A ficam na busca, a página não muda; B fecha uma camada por vez',
    rodar: async page => {
      let m = await paginaDesk(page); if (m) return m;
      m = await clicar(page, '.fkd-game [data-dg="more"]'); if (m) return m;
      if (!(await ate(page, `${conta(MODAL)} === 1`, 3000))) return 'o menu "…" não abriu';
      // a semente não tem jogo Steam e só jogo Steam abre a busca pela interface (emulador cai no seletor de arquivo
      // nativo): carrega o módulo como o menu faz e abre a busca com um jogo Steam fictício
      const ok = await page.evaluate(`new Promise(res => { if (window.FORK_DESKTOP_COVER_SEARCH) return res(true);
        const n = document.createElement('script'); n.src = 'fork/desktop/desktop-cover-search.js'; n.onload = () => res(true); n.onerror = () => res(false); document.head.appendChild(n); })`);
      if (!ok) return 'não carreguei desktop-cover-search.js';
      await page.evaluate(`FORK_DESKTOP_COVER_SEARCH.open({ st: { game: { id: 'e2e-steam-0', kind: 'steam', title: 'Jogo E2E' } } })`);
      if (!(await ate(page, `${conta(MODAL)} === 2 && !!document.querySelector('.dcs-back')`, 3000))) return 'a busca de capa não abriu por cima do menu';
      await espera(600);
      const baixo = `[(document.querySelector('.fkd-panel') || { dataset: {} }).dataset.panel, !!document.querySelector('#rcMain > .fkd-game'), document.querySelectorAll('.fkd-game .fkd-tab').length]`;
      m = await setasIsoladas(page, { baixo, topo: `!!document.querySelector('.dcs-back')`, teclas: ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'Enter'] }); if (m) return m;
      if (!(await page.evaluate(`!!(document.activeElement && document.activeElement.closest('.dcs-back'))`))) return 'o foco saiu da busca de capa';
      // no teclado, o primeiro Esc com o foco no campo de busca só sai do campo (manager.key, typing); o B do controle não digita
      await aperta(page, 'Escape', 400);
      if ((await page.evaluate(conta(MODAL))) !== 2) return 'Esc no campo de busca fechou camada em vez de só sair do campo';
      const r = await bUmaPorVez(page, { baixo, contagem: conta(MODAL), n: 2 });
      if (r) return r;
      return (await page.evaluate(`!!document.querySelector('.dcs-back')`)) ? 'a busca de capa ficou aberta' : null;
    }
  },
  {
    id: 'fluxo-desk-isola-menu-rapido', tema: 'padrao', toca: [...TOCA_D, 'renderer/shelf', 'renderer/fork/shelf'],
    descricao: 'Desktop: setas no menu rápido da Prateleira não mexem na estante; B fecha só o menu e a Prateleira segue navegável',
    rodar: async page => {
      const m0 = await inicio(page, 'shelf3d'); if (m0) return m0;
      await ate(page, `!(window.Shelf && Shelf._qs) || Shelf._qs().mode === 'browse'`, 8000);
      await espera(800);
      const baixo = `(q => q && [q.mode, q.shelfIndex, q.gameIndex, q.index, q.sel])(window.Shelf && Shelf._qs && Shelf._qs())`;
      const antes = await ler(page, `(window.Shelf && Shelf._qs && Shelf._qs())`);
      await page.evaluate(`Shelf.quickMenu()`);
      const MENU = `!!document.querySelector('#quickMenu') && [...document.querySelectorAll('#quickMenu')].some(e => e.getClientRects().length && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && !e.hidden && !e.classList.contains('hidden'))`;
      if (!(await ate(page, MENU, 3000))) return 'o menu rápido não abriu';
      await espera(700);
      const m = await setasIsoladas(page, { baixo, topo: MENU, teclas: ['ArrowLeft', 'ArrowRight'] }); if (m) return m;
      await aperta(page, 'Escape', 900);
      if (await page.evaluate(MENU)) return 'B não fechou o menu rápido: ' + await ler(page, `[...document.querySelectorAll('#quickMenu')].map(e => [e.className, e.hidden, getComputedStyle(e).display, getComputedStyle(e).opacity, getComputedStyle(e).visibility]), Shelf._qs().mode`);
      const r = await page.evaluate(`({ layout: FORK_HUB.getLayout(), modo: window.Shelf && Shelf._qs ? Shelf._qs().mode : null })`);
      return r.layout === 'shelf3d' && r.modo === 'browse' ? null : `B saiu da Prateleira junto: ${JSON.stringify(r)} (antes ${antes.slice(0, 80)})`;
    }
  },
  {
    id: 'fluxo-desk-isola-guia', tema: 'padrao', toca: [...TOCA_D, 'renderer/home', 'main/homemenu'],
    descricao: 'Desktop: com o Guia aberto, setas não mexem na tela de baixo e B fecha só o Guia',
    rodar: async page => {
      let m = await inicio(page, 'recomp-hub'); if (m) return m;
      await aperta(page, 'Home', 900);
      if (!(await page.evaluate(`BS_FORK_BRIDGE.isGuideBlocked()`))) return 'Home não abriu o Guia';
      const baixo = `[FORK_HUB.isOpen(), (document.querySelector('#forkHub .active[data-nav]') || {}).dataset]`;
      m = await setasIsoladas(page, { baixo, topo: `BS_FORK_BRIDGE.isGuideBlocked()`, teclas: ['ArrowRight', 'ArrowDown'] }); if (m) return m;
      return guiaB(page, baixo);
    }
  },
  // ----- Guia segurando R3, nos dois modos (paridade, regra 11 da modos-de-interface) -----
  { id: 'fluxo-console-r3-guia', tema: 'console', toca: R3_TOCA, descricao: 'Console: segurar R3 na tela inicial abre o Guia; B fecha', rodar: (page, ctx) => r3Guia(page, ctx, homeCon, 'console') },
  { id: 'fluxo-desk-r3-guia', tema: 'padrao', toca: R3_TOCA, descricao: 'Desktop: segurar R3 no menu lateral abre o Guia; B fecha', rodar: (page, ctx) => r3Guia(page, ctx, p => inicio(p, 'recomp-hub'), 'desktop') },
];

// R3 segurado: o ajudante XInput (main/padwatch.js) conta o tempo e emite HOME; o watchShelf leva isso ao openShelfMenu.
// O Playwright não alcança o XInput, então o caso entra logo depois: o mesmo pedido que o ajudante faria (shelf:menuRequest,
// pela janela da estante) e confere no DOM que o Guia abriu e que B o fecha.
async function r3Guia(page, { app }, voltar, tema) {
  // prints do Guia aberto em dev-data/provas-r3 da worktree (o rodar.mjs sobe com cwd na raiz do repositório)
  const provaR3 = path.join(process.cwd(), 'dev-data', 'provas-r3');
  let m = await voltar(page); if (m) return m;
  await espera(500);
  // controle virtual na Gamepad API: R3 (índice 11 no mapeamento padrão) afundado, como a tela o vê enquanto a pessoa segura
  await page.evaluate(`(() => { const orig = navigator.getGamepads.bind(navigator);
    const mk = r3 => ({ id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD) e2e', index: 3, connected: true, mapping: 'standard', timestamp: performance.now(),
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: r3 && i === 11, touched: r3 && i === 11, value: r3 && i === 11 ? 1 : 0 })) });
    window.__e2eR3 = true; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => { const L = [...(orig() || [])]; L[3] = mk(window.__e2eR3); return L; } }); })()`);
  await espera(800); // guideR3HoldMs(false): 800 ms segurando na estante
  const env = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find(x => /renderer[\\/]index\.html/.test(x.webContents.getURL()));
    if (!w) return 'janela da estante não encontrada';
    w.webContents.send('shelf:menuRequest'); return null;
  });
  if (env) return env;
  await espera(150); await page.evaluate(`window.__e2eR3 = false`); // solta o R3
  if (!(await ate(page, `BS_FORK_BRIDGE.isGuideBlocked()`, 3000))) return 'R3 (HOME do ajudante) não abriu o Guia: ' + await ler(page, `[window.FORK_HUB && FORK_HUB.isOpen(), window.FORK_HUB && FORK_HUB.getLayout && FORK_HUB.getLayout(), document.body.className]`);
  // print da janela do Guia (home.html é outra janela; o PNG do roteiro é da estante) e B no próprio Guia fecha
  // a janela do Guia pode surgir um instante depois de o bloqueio ligar: espera até 5 s
  let guia = null;
  for (let i = 0; i < 25 && !guia; i++) { guia = app.windows().find(w => /home\.html/.test(w.url())); if (!guia) await espera(200); }
  if (!guia) return 'o Guia abriu mas a janela home.html não apareceu';
  await espera(700);
  if (provaR3) { fs.mkdirSync(provaR3, { recursive: true }); await guia.screenshot({ path: path.join(provaR3, `${tema}-guia-aberto.png`) }).catch(() => {}); }
  await guia.keyboard.press('Escape');
  return (await ate(page, `!BS_FORK_BRIDGE.isGuideBlocked()`, 3000)) ? null : 'B no Guia não fechou';
}
