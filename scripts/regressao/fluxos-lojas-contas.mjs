// Contas da Epic e da GOG (IMPORTAR-LOJAS-PLAN, fatias 2 a 4). As lojas são falsas: o gancho-main.cjs troca a rede, a
// janela de login e o openExternal ANTES de clicar, então nenhuma conta nem launcher de verdade é tocado.
import path from 'node:path';
import { ate, inicio, nav, clicar } from './fluxos.mjs';

const NOME = { epic: 'Epic Games', gog: 'GOG' };
const capa = cor => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="${cor}"/></svg>`);
const EPIC = [['Fortuna Falsa', '#7a3cff'], ['Repetido Falso E2E', '#0a8f6a'], ['Zebra Falsa', '#c2410c']], GOG = [['Bruxo Falso', '#1d4ed8'], ['Repetido Falso E2E', '#0f766e']];

const ligar = app => app.evaluate(({ shell }, dados) => {
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const lista = (id, xs) => ({ id, nome: id, protocolo: id, entrar: async () => ({ access: 'a', refresh: 'r', until: Date.now() + 9e6, account: 'c-' + id, user: 'jogador_e2e' }), renovar: async s => s,
    listar: async () => ({ catalogo: {}, games: xs.map(([title, coverUrl]) => ({ gameId: id + '-' + slug(title), title, coverUrl, minutes: 0, ref: title })) }), instalar: ref => `e2e-${id}://instalar/${slug(ref)}` });
  global.__e2eLojas = { abertos: [], orig: shell.openExternal, lojas: { epic: () => lista('epic', dados.epic), gog: () => lista('gog', dados.gog) } };
  shell.openExternal = async u => { global.__e2eLojas.abertos.push(String(u)); };
  return !!global.__e2eLojasGancho;
}, { epic: EPIC.map(([n, c]) => [n, capa(c)]), gog: GOG.map(([n, c]) => [n, capa(c)]) });

async function contas(page, h, tema) {
  const con = tema === 'console', foto = async n => { if (h.telas) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(h.telas, `lojas-${tema}-${n}.png`) }); } };
  const st = s => `boxshelf.fork.lojasState().then(s => ${s})`;
  const abertos = () => h.app.evaluate(() => global.__e2eLojas.abertos.splice(0));
  try {
    if (!(await ligar(h.app))) return 'o gancho das lojas falsas não entrou; parei antes de clicar';
    // ---- Configurações: Entrar nas duas lojas
    if (con) {
      if (!(await ate(page, `!!(window.FORK_CONSOLE && document.querySelector('#forkHub.fkc-root'))`, 8000))) return 'o Console não abriu';
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'library' }); })()`);
    } else {
      const m = await inicio(page, 'recomp-hub') || await nav(page, 'platforms'); if (m) return m;
      // o contexto da Biblioteca que o próprio app passa para o desenho das lojas
      await page.evaluate(`(() => { const L = FORK_DESKTOP_LOJAS; if (!L.__e2e) { const o = L.fullFlat; L.fullFlat = c => { window.__e2eCtx = c; return o(c); }; L.__e2e = 1; } })()`);
      const v = await nav(page, 'settings') || await nav(page, 'platforms') || await nav(page, 'settings'); if (v) return v;
      if (!(await page.evaluate(`!!window.__e2eCtx`))) return 'não achei o contexto da Biblioteca do Desktop';
      const c = await clicar(page, '[data-ds-sec="library"]'); if (c) return c;
    }
    const botao = (act, id) => (con ? page.locator('.fkcs-row[data-cfg="lojas.conta"]').filter({ hasText: NOME[id] }).filter({ hasText: act === 'entrar' ? 'Entrar' : 'Atualizar' }) : page.locator(`[data-dn-act="lc:${act}:${id}"]`));
    for (const id of ['epic', 'gog']) {
      try { await botao('entrar', id).waitFor({ timeout: 8000 }); await page.waitForTimeout(1200); await botao('entrar', id).scrollIntoViewIfNeeded({ timeout: 8000 }); } catch (e) { return `sem o Entrar da loja ${id} nas Configurações: ${String(e.message).split('\n')[0]} ${await page.evaluate(`JSON.stringify({ C: !!window.FORK_LOJAS_CONTAS, linhas: [...document.querySelectorAll('[data-cfg^="lojas."]')].map(b => b.dataset.dnAct || b.dataset.cfg) })`)}`; }
      if (id === 'epic') await foto('1-entrar');
      await botao('entrar', id).click({ timeout: 5000 });
      if (!(await ate(page, st(`s.stores.${id}.connected && !s.stores.${id}.busy`), 8000))) return `entrar na ${id} não ligou a conta`;
      try { await botao('atualizar', id).waitFor({ timeout: 6000 }); } catch { return `a linha da ${id} não virou conta conectada`; }
    }
    await page.waitForTimeout(900); await botao('atualizar', 'epic').scrollIntoViewIfNeeded();
    const txt = await page.evaluate(`document.body.innerText`);
    if (!/jogador_e2e · 3 jogos na conta · atualizada hoje/.test(txt)) return 'a linha não mostra a conta, os jogos e a data';
    await foto('2-conectada');

    // ---- Biblioteca: não instalados com capa; o repetido nas duas lojas é um card só em Toda a Biblioteca
    await page.evaluate(`window.FORK_MODAL && FORK_MODAL.closeAll()`);
    const ctx = con ? 'FORK_CONSOLE.getCtx()' : '__e2eCtx';
    await page.evaluate(`(() => { for (const l of ['all', 'epic', 'gog']) ${ctx}.setShowNotInstalled(l, true); })()`);
    const plats = await page.evaluate(`${ctx}.getStorePlatformsFull().filter(p => ['all', 'epic', 'gog'].includes(p.id)).map(p => p.id + ':' + p.games.filter(g => g.title.includes('Fals')).length).join()`);
    if (plats !== 'all:4,epic:3,gog:2') return 'contas na Biblioteca: ' + plats;
    if (con) {
      await page.evaluate(`FORK_CONSOLE.goSection('library')`);
    } else {
      const n = await nav(page, 'platforms'); if (n) return n;
      await ate(page, `(() => { if (document.querySelector('#forkHub [data-rcplat="epic"]')) return true; const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]'); if (b) b.click(); return false; })()`, 6000);
      const c = await clicar(page, '#forkHub [data-rcplat="epic"]'); if (c) return c;
      if (!(await ate(page, `[...document.querySelectorAll('#forkHub .rc-card.is-ni')].filter(c => /Fals/.test(c.textContent)).length === 3`, 8000))) return 'os 3 jogos da Epic não aparecem apagados na grade';
      const selo = await page.evaluate(`document.querySelector('#forkHub .rc-card.is-ni .dkl-badge').title`);
      if (!(await ate(page, `[...document.querySelectorAll('#forkHub .rc-card.is-ni img')].filter(i => i.src.startsWith('data:image/svg') && i.naturalWidth).length === 3`, 5000))) return 'a capa que veio da loja não é a que aparece no cartão';
      if (selo !== 'Instalar pela Epic Games') return 'o selo fala de outra loja: ' + selo;
    }
    await page.waitForTimeout(800); await foto('3-biblioteca');

    // ---- Instalar: jogo de uma loja vai direto; o repetido pergunta por qual
    const abrir = t => page.evaluate(`(() => { const p = ${ctx}.getStorePlatformsFull().find(p => p.id === 'all'), g = p.games.find(g => g.title === '${t}'); ${con ? 'FORK_CONSOLE.openGame(g, p)' : 'BS_FORK_BRIDGE.openDetails(g, p)'}; return g.id; })()`);
    await abrir('Fortuna Falsa');
    if (!(await ate(page, con ? `FORK_CONSOLE_GAME.currentGameId() === 'epic-fortuna-falsa'` : `!!window.FORK_DESKTOP_GAME && FORK_DESKTOP_GAME.currentGameId() === 'epic-fortuna-falsa'`, 8000))) return 'a página do jogo não instalado não abriu';
    await page.waitForTimeout(900);
    await foto('4-jogo');
    if (con) await page.evaluate(`document.querySelector('.fkg [data-gtab="about"]')?.click()`);
    if (!(await ate(page, `/Instalar abre a Epic Games/.test(document.body.innerText)`, 5000))) return 'a página não diz que abre a Epic Games';
    if (con) await foto('4-sobre');
    await page.evaluate(`${ctx}.installGame(${ctx}.getStorePlatformsFull().find(p => p.id === 'epic').games.find(g => g.title === 'Fortuna Falsa'))`);
    let a = await abertos();
    if (a.join() !== 'e2e-epic://instalar/fortuna-falsa') return 'Instalar pediu outra coisa: ' + a.join();
    page.evaluate(`void ${ctx}.installGame(${ctx}.getStorePlatformsFull().find(p => p.id === 'all').games.find(g => g.title === 'Repetido Falso E2E'))`);
    if (!(await ate(page, `document.querySelectorAll('#fkConfirm [data-cfo]').length === 2`, 5000))) return 'o jogo em duas lojas não perguntou por qual instalar';
    await page.waitForTimeout(500);
    const q = await page.evaluate(`(() => { const d = document.querySelector('#fkConfirm .fkcf'), r = d.getBoundingClientRect(); return { t: d.innerText, foco: document.querySelector('#fkConfirm .fk-pad-focus').innerText.trim(), cabe: r.top >= 0 && r.bottom <= innerHeight && d.scrollWidth <= d.clientWidth + 1 }; })()`);
    if (!/Instalar por qual loja\?/.test(q.t) || !q.cabe || !/Epic/.test(q.foco)) return 'pergunta da loja: ' + JSON.stringify(q);
    await foto('5-qual-loja');
    if ((await abertos()).length) return 'chamou a loja antes da escolha';
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); await page.keyboard.press('Enter');
    if (!(await ate(page, `!document.querySelector('#fkConfirm')`, 4000))) return 'a escolha não fechou a pergunta';
    await page.waitForTimeout(300);
    a = await abertos();
    if (a.join() !== 'e2e-gog://instalar/repetido-falso-e2e') return 'a escolha da segunda loja abriu: ' + a.join();

    // ---- Desconectar tira os não instalados da loja e deixa a outra
    await page.evaluate(`boxshelf.fork.lojasLogout('epic')`);
    if (!(await ate(page, `!${ctx}.getStorePlatformsFull().some(p => p.id === 'epic' && p.games.some(g => /Fals/.test(g.title)))`, 5000))) return 'desconectar deixou os jogos da Epic na Biblioteca';
    if (!(await page.evaluate(`${ctx}.getStorePlatformsFull().some(p => p.id === 'gog')`))) return 'desconectar a Epic levou a GOG junto';
    return null;
  } finally {
    await page.evaluate(`Promise.all([boxshelf.fork.lojasLogout('epic'), boxshelf.fork.lojasLogout('gog')])`).catch(() => {});
    await page.evaluate(`(() => { window.FORK_MODAL && FORK_MODAL.closeAll(); window.FORK_CONSOLE_GAME && FORK_CONSOLE_GAME.close(true); })()`).catch(() => {});
    await h.app.evaluate(({ shell }) => { if (global.__e2eLojas) { shell.openExternal = global.__e2eLojas.orig; delete global.__e2eLojas; } }).catch(() => {});
  }
}

// Primeiro uso, passo Jogos de PC: a linha de cada loja com o liga/desliga e o Entrar
async function primeiroUso(page, h) {
  try {
    if (!(await ligar(h.app))) return 'o gancho das lojas falsas não entrou; parei antes de clicar';
    await page.evaluate(`(async () => {
      for (const s of ['fork/util/lojas-contas.js', 'fork/onboarding/onboarding-ui.js']) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => no(new Error(s)); document.head.appendChild(e); });
      await FORK_ONBOARDING.open({ show: true, step: 'pc', redo: true });
    })()`);
    if (!(await ate(page, `document.querySelectorAll('.fko [data-store]').length >= 3`, 15000))) return 'o passo Jogos de PC não mostrou as lojas';
    const antes = await page.evaluate(`document.querySelector('.fko [data-store="gog"]').getAttribute('aria-checked')`);
    await page.locator('.fko [data-store="gog"]').click({ timeout: 5000 });
    if (await page.evaluate(`document.querySelector('.fko [data-store="gog"]').getAttribute('aria-checked')`) === antes) return 'ligar e desligar a loja não mudou o botão';
    await page.locator('.fko [data-store="gog"]').click({ timeout: 5000 });
    if (await page.locator('.fko [data-conta]').count() !== 2) return 'Entrar deveria aparecer só na Epic e na GOG';
    await page.locator('.fko [data-conta="entrar:epic"]').click({ timeout: 5000 });
    if (!(await ate(page, `/jogador_e2e · 3 jogos na conta/.test((document.querySelector('.fko') || {}).innerText || '') && !!document.querySelector('.fko [data-conta="atualizar:epic"]')`, 8000))) return 'Entrar na Epic não virou conta conectada';
    const fora = await page.evaluate(`[...document.querySelectorAll('.fko .fko-cons li')].filter(l => [...l.children].some(c => c.getBoundingClientRect().right > l.getBoundingClientRect().right + 1)).length`);
    if (fora) return fora + ' linha(s) com botão para fora';
    if (h.telas) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(h.telas, 'lojas-primeiro-uso.png') }); }
    return null;
  } finally {
    await page.evaluate(`Promise.all([boxshelf.fork.lojasLogout('epic'), boxshelf.fork.lojasLogout('gog')])`).catch(() => {});
    await page.evaluate(`window.FORK_ONBOARDING && FORK_ONBOARDING.close()`).catch(() => {});
    await h.app.evaluate(({ shell }) => { if (global.__e2eLojas) { shell.openExternal = global.__e2eLojas.orig; delete global.__e2eLojas; } }).catch(() => {});
  }
}

const TOCA = ['main/fork/lojas', 'renderer/fork/util/lojas', 'renderer/fork/util/mesmo-jogo', 'renderer/fork/util/confirm', 'renderer/fork/desktop/desktop-lojas', 'renderer/fork/layouts/manager', 'renderer/fork/theme/console-settings', 'renderer/fork/desktop/desktop-settings'];
export const FLUXOS_LOJAS_CONTAS = ['console', 'padrao'].map(tema => ({
  id: con(tema), tema, toca: TOCA,
  descricao: 'Contas da Epic e da GOG: entrar, não instalados na Biblioteca, card único, Instalar por qual loja e Desconectar',
  rodar: (page, h) => contas(page, h, tema)
})).concat({
  id: 'fluxo-con-lojas-primeiro-uso', tema: 'console', toca: ['renderer/fork/onboarding/onboarding-ui', 'renderer/fork/util/lojas-contas'],
  descricao: 'Primeiro uso, Jogos de PC: ligar e desligar a loja e entrar na conta da Epic',
  rodar: primeiroUso
});
function con(tema) { return tema === 'console' ? 'fluxo-con-lojas-contas' : 'fluxo-desk-lojas-contas'; }
