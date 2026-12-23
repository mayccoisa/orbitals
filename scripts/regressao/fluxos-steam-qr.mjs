// Entrar na Steam por QR nos dois modos (docs/STEAM-QR-PLAN.md, fatia 1), com a Steam falsa no processo principal: nada
// sai para a rede. Prova o caminho da tela (linha das Configurações, QR legível, aprovar, conta conectada, desconectar) e
// que fechar a janela encerra a espera. NÃO prova o servidor da Steam: isso é o teste com a conta do dono.
import fs from 'node:fs';
import path from 'node:path';
import { ate, clicar, inicio, nav } from './fluxos.mjs';

const PRINTS = process.env.STEAM_QR_PRINTS || ''; // pasta para guardar os prints, quando pedidos
const TOCA = ['main/fork/steam-login', 'main/fork/steam-downloads', 'main/fork/profiles', 'renderer/fork/accounts/steam-qr', 'renderer/fork/desktop/desktop-settings', 'renderer/fork/theme/console-settings', 'renderer/fork/util/modal', 'preload.js'];
const J = '#fkSteamQr .fksq';

async function steamFalsa(app) {
  await app.evaluate(() => {
    if (!global.__e2eFetchReal) global.__e2eFetchReal = globalThis.fetch;
    const s = global.__e2eSteam = { fase: '', consultas: 0, revogados: 0 };
    const jwt = dias => 'x.' + Buffer.from(JSON.stringify({ sub: '76561198000004321', exp: Math.floor(Date.now() / 1000) + dias * 86400 })).toString('base64url') + '.y';
    const ok = r => new Response(JSON.stringify({ response: r }), { status: 200, headers: { 'x-eresult': '1' } });
    globalThis.fetch = async (url, init) => {
      const u = String((url && url.url) || url);
      if (u.includes('BeginAuthSessionViaQR')) return ok({ client_id: '1234567890123456789', request_id: 'cGVkaWRv', challenge_url: 'https://s.team/q/1/1234567890123456789', interval: 1 });
      if (u.includes('PollAuthSessionStatus')) { s.consultas++; return ok(s.fase === 'ok' ? { refresh_token: jwt(200), access_token: jwt(1) } : s.fase === 'leu' ? { had_remote_interaction: true } : {}); }
      if (u.includes('RevokeToken')) { s.revogados++; return ok({}); }
      if (u.includes('GetOwnedGames')) return ok({ game_count: 3, games: [1, 2, 3].map(n => ({ appid: 990000 + n, name: 'Jogo Steam E2E ' + n })) });
      return global.__e2eFetchReal(url, init);
    };
  });
}
const fase = (app, f) => app.evaluate((_, v) => { global.__e2eSteam.fase = v; }, f);
const consultas = app => app.evaluate(() => global.__e2eSteam.consultas);

// efeito real no DOM, nos três tamanhos: dentro da tela, sem corte, alvo clicável e QR grande com fundo branco
async function medir(page, nome) {
  const tela = await page.evaluate('({ width: innerWidth, height: innerHeight })');
  let erro = null;
  for (const [w, h] of [[1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.screenshot({ path: path.join(PRINTS, `${nome}-${w}.png`) }); }
    const ruim = await page.evaluate(`(() => { const b = document.querySelector('${J}'); if (!b) return ['fechou']; const r = b.getBoundingClientRect(), c = b.querySelector('.fksq-body'), out = [];
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('janela fora da tela');
      // na frente de verdade: existir no DOM não basta (as Configurações do Console já cobriram esta janela). A camada de
      // baixo fica inert, e elementFromPoint ignora inert: por isso ele sai durante a leitura.
      const inertes = [...document.querySelectorAll('[inert]')]; inertes.forEach(e => e.removeAttribute('inert'));
      for (const e of [b, ...b.querySelectorAll('button, h2, .fksq-qr')]) { const x = e.getBoundingClientRect(), no = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); if (!no || !b.contains(no)) { out.push('coberta por ' + (no && (no.className || no.tagName))); break; } }
      inertes.forEach(e => e.setAttribute('inert', ''));
      if (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1) out.push('conteúdo com rolagem');
      for (const e of b.querySelectorAll('button')) if (e.getBoundingClientRect().height < 36) out.push('alvo baixo: ' + e.textContent);
      const q = b.querySelector('.fksq-qr'); if (q) { const x = q.getBoundingClientRect(), s = q.querySelector('svg').getBoundingClientRect();
        if (x.width < 280 || Math.abs(x.width - x.height) > 1) out.push('QR ' + Math.round(x.width) + 'x' + Math.round(x.height));
        if (Math.abs(s.width - x.width) > 2 || s.height > x.height + 1) out.push('desenho do QR ' + Math.round(s.width) + 'x' + Math.round(s.height));
        if (getComputedStyle(q).backgroundColor !== 'rgb(255, 255, 255)') out.push('QR sem fundo branco'); }
      if (!b.querySelector('.fk-pad-focus')) out.push('sem foco do controle');
      return out; })()`);
    if (ruim.length && !erro) erro = `${nome} ${w}x${h}: ${ruim.join('; ')}`;
  }
  await page.setViewportSize(tela);
  return erro;
}

async function abrirContas(page, tema) {
  if (tema === 'console') {
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
    if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
    await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'cloud' }); })()`);
    return clicar(page, '.fkcs-row[data-cfg="openAchievements"]');
  }
  return (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')) || (await clicar(page, '.fkds-nav-btn[data-ds-sec=achievements]'));
}

async function entrarPorQr(page, h, tema) {
  const { app } = h, pre = tema === 'console' ? 'console' : 'desktop';
  const botao = tema === 'console' ? '.fkcs-row[data-cfg="steam.login"]' : '[data-dn-act="steamLogin"]';
  const linha = tema === 'console' ? botao : '.fkds-row:has([data-dn-act="steamLogin"])';
  const diz = (sel, txt, ms = 6000) => ate(page, `(document.querySelector('${sel}') || { innerText: '' }).innerText.includes(${JSON.stringify(txt)})`, ms);
  await steamFalsa(app);
  try {
    let m = await abrirContas(page, tema); if (m) return m;
    if (!(await diz(linha, 'Escaneie um QR'))) return 'a linha da Steam não apareceu nas Contas';
    if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(PRINTS, `${pre}-0-linha.png`) }); }
    m = await clicar(page, botao); if (m) return m;
    if (!(await ate(page, `!!document.querySelector('${J} .fksq-qr svg')`, 8000))) return 'o QR não apareceu';
    m = await medir(page, `${pre}-1-escaneie`); if (m) return m;

    // fechar encerra a espera: a Steam para de ser consultada
    await page.keyboard.press('Escape');
    if (!(await ate(page, `!document.querySelector('#fkSteamQr')`, 3000))) return 'Esc não fechou a janela';
    if (!(await page.evaluate(`!!document.querySelector('${botao.replace(/"/g, '\\"')}')`))) return 'Esc fechou também as Configurações';
    await page.waitForTimeout(400);
    const n = await consultas(app);
    await page.waitForTimeout(2200);
    if ((await consultas(app)) !== n) return 'a espera continuou depois de fechar a janela';

    m = await clicar(page, botao); if (m) return m;
    if (!(await ate(page, `!!document.querySelector('${J} .fksq-qr svg')`, 8000))) return `o QR não voltou na segunda vez (janela: ${await page.evaluate(`(document.querySelector('#fkSteamQr') || { innerText: 'não abriu' }).innerText.slice(0, 60)`)})`;
    await fase(app, 'leu');
    if (!(await diz(J, 'Agora aprove no celular'))) return 'não avisou que o código foi lido';
    m = await medir(page, `${pre}-2-aprove`); if (m) return m;
    await fase(app, 'ok');
    if (!(await diz(J, '3 jogos na sua conta', 10000))) return 'não mostrou os jogos depois de aprovar';
    m = await medir(page, `${pre}-3-conectada`); if (m) return m;
    const st = await page.evaluate(`Promise.all([boxshelf.fork.steamLoginState(), boxshelf.fork.steamDownloadsState({ force: true })]).then(([l, d]) => ({ l: JSON.stringify(l), via: d.config.lista.via, inteiro: JSON.stringify(d.config.lista).includes('7656119'), n: d.notInstalled.filter(g => /Jogo Steam E2E/.test(g.title)).length }))`);
    if (st.via !== 'qr' || st.n !== 3) return `a lista não veio pelo login (via ${st.via}, ${st.n} jogos)`;
    if (st.inteiro || /x\.ey|7656119/.test(st.l)) return 'o acesso ou o Steam ID inteiro chegou à tela';

    m = await clicar(page, `${J} [data-sq="fechar"]`); if (m) return m;
    if (!(await diz(linha, 'Conta terminada em 4321'))) return 'a linha não mostrou a conta conectada';
    if (PRINTS) await page.screenshot({ path: path.join(PRINTS, `${pre}-4-linha-conectada.png`) });
    await page.waitForTimeout(300); // fechar janela liga 200 ms de proteção contra clique que atravessa (manager.js)
    m = (await clicar(page, botao)) || (await clicar(page, `${J} [data-sq="sair"]`)); if (m) return m;
    if (!(await diz(J, 'Desconectar a Steam?'))) return 'desconectar não pediu confirmação';
    if ((await page.evaluate(`document.querySelector('${J} .fk-pad-focus').dataset.sq`)) !== 'voltar') return 'o foco da confirmação não caiu em Cancelar';
    m = await medir(page, `${pre}-5-desconectar`); if (m) return m;
    m = await clicar(page, `${J} [data-sq="sim-sair"]`); if (m) return m;
    if (!(await diz(linha, 'Escaneie um QR'))) return 'a linha não voltou depois de desconectar';
    if ((await app.evaluate(() => global.__e2eSteam.revogados)) !== 1) return 'desconectar não revogou o acesso na Steam';
    const resto = await page.evaluate(`boxshelf.fork.steamDownloadsState({ force: true }).then(d => d.notInstalled.filter(g => /Jogo Steam E2E/.test(g.title)).length)`);
    return resto ? 'os jogos da conta continuaram depois de desconectar' : null;
  } finally {
    await app.evaluate(() => { if (global.__e2eFetchReal) globalThis.fetch = global.__e2eFetchReal; }).catch(() => {});
    await page.evaluate(`FORK_MODAL.closeAll()`).catch(() => {});
  }
}

// Downloads da Steam: sem conta, a aba Não instalados oferece o QR; entrou sem chave da API, mostra os jogos
async function downloadsPorQr(page, h, tema) {
  const { app } = h, pre = tema === 'console' ? 'console' : 'desktop';
  const foto = async n => { if (PRINTS) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(PRINTS, `${pre}-${n}.png`) }); } };
  await steamFalsa(app);
  try {
    if (tema !== 'console') { const m = await inicio(page, 'recomp-hub'); if (m) return m; }
    if (!(await ate(page, `!!(window.FORK_STEAM_DOWNLOADS && FORK_STEAM_DOWNLOADS.openPage)`, 8000))) return 'a tela de Downloads não carregou';
    // no Console, uma varredura que termina com Downloads aberto volta a Biblioteca para Plataformas (já era assim)
    await page.evaluate(`BS_FORK_BRIDGE.rescanLibrary()`);
    await page.waitForTimeout(500);
    await page.evaluate(`FORK_STEAM_DOWNLOADS.openPage({ tab: 'notInstalled' })`);
    let m = await clicar(page, '[data-dl-tab="notInstalled"]'); if (m) return m;
    if (!(await ate(page, `!!document.querySelector('[data-dl-steam-login]')`))) return 'sem conta, a aba não ofereceu entrar com o celular';
    await foto('6-downloads-sem-conta');
    m = await clicar(page, '[data-dl-steam-login]'); if (m) return m;
    if (!(await ate(page, `!!document.querySelector('${J} .fksq-qr svg')`, 8000))) return 'o QR não apareceu';
    m = await medir(page, `${pre}-7-downloads-qr`); if (m) return m;
    await fase(app, 'ok');
    if (!(await ate(page, `(document.querySelector('${J}') || { innerText: '' }).innerText.includes('3 jogos na sua conta')`, 10000))) return 'não entrou';
    m = await clicar(page, `${J} [data-sq="fechar"]`); if (m) return m;
    if (!(await ate(page, `document.body.innerText.includes('Jogo Steam E2E 1') && !document.querySelector('[data-dl-steam-login]')`))) return 'entrou sem chave e a aba não mostrou os jogos';
    await foto('8-downloads-com-conta');
    return null;
  } finally {
    await page.evaluate(`boxshelf.fork.steamLoginLogout()`).catch(() => {});
    await app.evaluate(() => { if (global.__e2eFetchReal) globalThis.fetch = global.__e2eFetchReal; }).catch(() => {});
    await page.evaluate(`FORK_MODAL.closeAll()`).catch(() => {});
  }
}

const TOCA_DL = [...TOCA, 'renderer/fork/downloads/steam-downloads'];
export const FLUXOS_STEAM_QR = [
  { id: 'fluxo-desk-steam-qr', tema: 'padrao', toca: TOCA, descricao: 'Desktop: entrar na Steam por QR, ver a conta e desconectar; fechar a janela encerra a espera', rodar: (p, h) => entrarPorQr(p, h, 'padrao') },
  { id: 'fluxo-console-steam-qr', tema: 'console', toca: TOCA, descricao: 'Console: entrar na Steam por QR, ver a conta e desconectar; fechar a janela encerra a espera', rodar: (p, h) => entrarPorQr(p, h, 'console') },
  { id: 'fluxo-desk-steam-qr-downloads', tema: 'padrao', toca: TOCA_DL, descricao: 'Desktop: Downloads da Steam oferece o QR sem conta e mostra os não instalados depois de entrar, sem chave', rodar: (p, h) => downloadsPorQr(p, h, 'padrao') },
  { id: 'fluxo-console-steam-qr-downloads', tema: 'console', toca: TOCA_DL, descricao: 'Console: Downloads da Steam oferece o QR sem conta e mostra os não instalados depois de entrar, sem chave', rodar: (p, h) => downloadsPorQr(p, h, 'console') }
];
