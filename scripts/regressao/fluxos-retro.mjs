// RetroAchievements por perfil (docs/RETROACHIEVEMENTS-PLAN.md) de ponta a ponta nos dois modos, com o site e o Playnite falsos
// (gancho-main.cjs): traz a conta pelas Configurações, baixa a lista de um jogo nunca jogado, mostra na página dele e troca de
// perfil. O motor é testado em tests/fork/ra-contas.test.js; a rota da nuvem, no repositório do site.
import fs from 'node:fs';
import path from 'node:path';
import { ate, clicar, inicio, nav } from './fluxos.mjs';

const CHAVE = 'chave-de-mentira-e2e', NOVO = 'Kart de Papel', JOGADO = 'Torre dos Ventos'; // fora da semente: a dela já vem com conquistas
const jogo = t => `(BS_FORK_BRIDGE.getShelves() || []).filter(s => s.id === 'psp').flatMap(s => s.games).find(g => g.title === '${t}')`;

async function rodar(page, h, tema) {
  const con = tema === 'console', dados = process.env.ORBITALS_E2E_DADOS;
  const print = async nome => { if (h.telas) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(h.telas, `retro-${tema}-${nome}.png`) }); } };
  for (const t of [NOVO, JOGADO]) fs.writeFileSync(path.join(dados, 'semente-jogos', 'psp', t + '.iso'), '');
  await page.evaluate(`FORK_HUB.scanLibrary()`);
  if (!(await ate(page, `!!${jogo(NOVO)} && !!${jogo(JOGADO)}`, 20000))) return 'os jogos novos não entraram na Biblioteca';
  const pn = path.join(dados, 'playnite-falso');
  fs.mkdirSync(path.join(pn, 'ExtensionsData', 'x'), { recursive: true });
  fs.writeFileSync(path.join(pn, 'ExtensionsData', 'x', 'config.json'), JSON.stringify({ RetroAchievementsUser: 'jogador_e2e', RetroAchievementsKey: CHAVE }));
  await h.app.evaluate((_, { pn, NOVO, JOGADO, CHAVE }) => {
    const pedidos = [];
    const lista = [{ ID: 71, Title: NOVO, NumAchievements: 24, Points: 240 }, { ID: 72, Title: JOGADO, NumAchievements: 24, Points: 240 }];
    global.__e2eRa = { playnite: [pn], pedidos, responde: (rota, q) => {
      pedidos.push(rota + (q.g ? ':' + q.g : ''));
      if (q.y !== CHAVE) return [401, {}];
      if (rota === 'API_GetUserProfile') return [200, { User: 'jogador_e2e', TotalPoints: 50 }];
      if (rota === 'API_GetGameList') return [200, q.i === '41' ? lista : []];
      if (rota === 'API_GetUserCompletionProgress') return [200, { Results: [{ GameID: 72, NumAwarded: 5, NumAwardedHardcore: 0 }] }];
      if (rota === 'API_GetGameInfoAndUserProgress') return [200, { ID: +q.g, Title: q.g === '71' ? NOVO : JOGADO, NumDistinctPlayers: 100, Achievements: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, { ID: +q.g * 100 + i, Title: `Curva perfeita ${i + 1}`, Description: 'Termine a pista sem encostar na borda.', Points: 10, BadgeName: '00136', DisplayOrder: i, NumAwarded: 90 - i * 3, ...(q.g === '72' && i < 5 ? { DateEarned: '2026-12-01 10:00:00' } : {}) }])) }];
      return [404, {}];
    } };
  }, { pn, NOVO, JOGADO, CHAVE });
  const pedidos = () => h.app.evaluate(() => global.__e2eRa.pedidos.slice());
  const antes = await page.evaluate(`boxshelf.fork.profilesList()`);
  try {
    // 1. a conta vem do Playnite pelas Configurações
    if (con) {
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'achievements' }); })()`);
    } else { const m = await inicio(page, 'recomp-hub') || await nav(page, 'settings') || await clicar(page, '[data-ds-sec="achievements"]'); if (m) return m; }
    const traz = con ? '.fkcs-row[data-cfg="ra.playnite"]' : '[data-dn-act="raPlaynite"]';
    if (!(await ate(page, `!!document.querySelector('${traz}')`, 8000))) return 'as Configurações não têm o Trazer do Playnite';
    await page.waitForTimeout(700);
    await page.evaluate(`document.querySelector('${traz}').click()`);
    if (!(await ate(page, `document.body.innerText.includes('Conta jogador_e2e conectada')`, 8000))) return 'a tela não disse que a conta conectou';
    await page.evaluate(`document.querySelector('${traz}').scrollIntoView({ block: 'center' })`);
    await print('config');
    if (await page.evaluate(`document.documentElement.innerHTML.includes('${CHAVE}')`)) return 'a chave apareceu na tela';
    if (fs.readdirSync(dados).filter(f => /\.(json|txt|log)$/.test(f)).some(f => fs.readFileSync(path.join(dados, f), 'utf8').includes(CHAVE))) return 'a chave ficou legível num arquivo do app';
    // 2. a página de um jogo nunca jogado mostra a lista inteira
    const abre = async t => { await page.evaluate(`(() => { FORK_MODAL.closeAll(); if (window.FORK_CONSOLE_GAME && FORK_CONSOLE_GAME.isOpen()) FORK_CONSOLE_GAME.close(); FORK_HUB.openGameById(${jogo(t)}.id); })()`); return (await ate(page, `!!document.querySelector('${aba}:not([disabled])')`, 10000)) ? clicar(page, aba) : 'a página do jogo não ofereceu a aba Conquistas'; };
    const aba = con ? '.fkg [data-gtab="achievements"]' : '.fkd-game [data-dtab="achievements"]';
    const pagina = con ? '.fkg' : '.fkd-game';
    const erro = await abre(NOVO); if (erro) return erro;
    if (!(await ate(page, `(document.querySelector('${pagina}') || {}).innerText && document.querySelector('${pagina}').innerText.includes('Curva perfeita 1')`, 10000))) return `a página não mostrou a lista completa: ${await page.evaluate(`((document.querySelector('${pagina}') || {}).innerText || '').slice(0, 400)`)}`;
    await print('pagina');
    const n = await page.evaluate(`boxshelf.fork.achievementsGame(${jogo(NOVO)}.id).then(g => [g.earned, g.total, g.achievements.length].join())`);
    if (n !== '0,24,24') return `lista errada no jogo novo: ${n}`;
    // 3. a varredura, sozinha, baixa a do outro jogo, e só uma vez cada
    if (!(await ate(page, `boxshelf.fork.achievementsGame(${jogo(JOGADO)}.id).then(g => !!g && g.total === 24 && g.earned === 5)`, 20000))) return `a varredura não baixou o jogo já jogado: ${(await pedidos()).join(' ')}`;
    // 4. outro perfil não vê a conta nem as conquistas; voltando, tudo volta
    await page.evaluate(`boxshelf.fork.profilesAdd({ name: 'Visita e2e' })`);
    const perfilNovo = await page.evaluate(`boxshelf.fork.profilesList().then(l => l.accounts.find(a => a.name === 'Visita e2e').id)`);
    await page.evaluate(`boxshelf.fork.profilesSwitch('${perfilNovo}')`);
    if (!(await ate(page, `!((BS_FORK_BRIDGE.getConfig() || {}).ra || {}).user`, 5000))) return 'o outro perfil ficou com a conta do primeiro';
    if (await page.evaluate(`boxshelf.fork.achievementsGame(${jogo(JOGADO)}.id).then(g => !!(g && g.total))`)) return 'o outro perfil viu as conquistas do primeiro';
    await page.evaluate(`boxshelf.fork.profilesSwitch('${antes.active}')`);
    if (!(await ate(page, `((BS_FORK_BRIDGE.getConfig() || {}).ra || {}).user === 'jogador_e2e'`, 5000))) return 'a conta não voltou com o perfil';
    if (!(await page.evaluate(`boxshelf.fork.achievementsGame(${jogo(JOGADO)}.id).then(g => g.earned === 5)`))) return 'as conquistas não voltaram com o perfil';
    return null;
  } finally {
    await page.evaluate(`(async () => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); await boxshelf.fork.profilesSwitch('${antes.active}').catch(() => {}); const c = BS_FORK_BRIDGE.getConfig(); c.ra = { ...c.ra, user: '', key: '' }; await boxshelf.saveConfig(c); })()`).catch(() => {});
    for (const t of [NOVO, JOGADO]) fs.rmSync(path.join(dados, 'semente-jogos', 'psp', t + '.iso'), { force: true });
    await h.app.evaluate(() => { global.__e2eRa = null; });
  }
}

export const FLUXOS_RETRO = ['console', 'padrao'].map(tema => ({
  id: (tema === 'console' ? 'fluxo-con' : 'fluxo-desk') + '-retroachievements', tema,
  toca: ['main/fork/ra-contas', 'main/fork/ra-listas', 'main/ra.js', 'renderer/fork/achievements/ra-conta-ui', 'main/fork/achievements.js'],
  descricao: 'RetroAchievements: traz a conta do Playnite, mostra a lista completa de jogo nunca jogado e separa conta e conquistas por perfil',
  rodar: (page, h) => rodar(page, h, tema)
}));
