// Fan Games (docs/FAN-GAMES-PLAN.md) de ponta a ponta nos dois modos, com um Updater.exe de mentira que fala como o de verdade
// (as mesmas ordens e linhas @): a janela sugere, a pessoa confirma, a página do jogo avisa a versão nova, o botão atualiza
// por trás, a aba Downloads acompanha e o .exe roda mesmo. O motor é testado em tests/fork/fan-games-atualizar.test.js.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, clicar, inicio, nav } from './fluxos.mjs';
import { abrirJogo } from './fluxos-atualizar-jogo.mjs';
import { CSC, LOCAIS } from './semente-local.mjs';

const JOGO = LOCAIS[2], OUTRO = LOCAIS[1];
const FONTE = `using System; using System.IO; using System.Threading;
class P { static int Main(string[] a) {
  string d = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "updater"); Directory.CreateDirectory(d);
  string st = Path.Combine(d, "status.txt"); string all = string.Join(" ", a);
  bool novo = File.Exists(st) && File.ReadAllText(st).Contains("installed=1.1");
  Action<string> fim = v => File.WriteAllText(st, "installed=" + v + "\\ninstalledSeq=1\\nlatest=1.1\\nlatestSeq=2\\navailable=" + (v == "1.1" ? "0" : "1") + "\\nchecked=2026-12-26 10:00:00\\n");
  if (all == "--check --no-pause") { fim(novo ? "1.1" : "1.0"); return novo ? 0 : 2; }
  if (all != "--yes --machine --no-pause") return 9;
  Console.WriteLine("@phase check"); Console.WriteLine("@check 3 3 300 300"); Console.WriteLine("@phase download 3 104857600"); Console.Out.Flush();
  for (int i = 1; i <= 20; i++) { Console.WriteLine("@dl " + (i * 5242880) + " 104857600 26214400"); Console.Out.Flush(); Thread.Sleep(200); }
  Console.WriteLine("@phase apply"); Console.Out.Flush(); Thread.Sleep(700); fim("1.1"); Console.WriteLine("@done 1.1"); return 0;
} }`;
const prateleira = id => `((BS_FORK_BRIDGE.getShelves() || []).filter(s => s.kind !== 'home').find(s => (s.games || []).some(g => g.id === '${id}')) || {}).id`;
const oJogo = `(BS_FORK_BRIDGE.getShelves() || []).flatMap(s => s.games || []).find(g => g.id === '${JOGO.id}')`;

async function rodar(page, h, tema) {
  const con = tema === 'console';
  const dir = await page.evaluate(`boxshelf.fork.localState().then(s => s.games.find(g => g.id === '${JOGO.id}').installDir)`);
  const src = path.join(dir, 'u.cs'), exe = path.join(dir, 'Updater.exe');
  const print = async nome => { if (h.telas) { await page.waitForTimeout(350); await page.screenshot({ path: path.join(h.telas, `fan-games-${tema}-${nome}.png`) }); } };
  fs.writeFileSync(src, FONTE);
  execFileSync(CSC, ['/nologo', `/out:${exe}`, src], { stdio: 'ignore' });
  fs.writeFileSync(path.join(dir, 'updater.json'), JSON.stringify({ game: 'e2e', title: 'E2E', url: 'http://127.0.0.1:9/', publicKey: 'a'.repeat(64) }));
  try {
    // 0. pelas Configurações, como a pessoa faz
    if (con) {
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE_SETTINGS.open({ category: 'library' }); })()`);
    } else {
      const m = await inicio(page, 'recomp-hub') || await nav(page, 'settings') || await clicar(page, '[data-ds-sec="library"]'); if (m) return m;
    }
    const achar = con ? '.fkcs-row[data-cfg="local.findFan"]' : '[data-dn-act="fanFind"]', pasta = con ? '.fkcs-row[data-cfg="local.addFanFolder"]' : '[data-dn-act="fanAdd"]';
    if (!(await ate(page, `!!document.querySelector('${achar}') && !!document.querySelector('${pasta}')`, 8000))) return 'as Configurações não têm a pasta e a procura de Fan Games';
    await page.waitForTimeout(900);
    await page.evaluate(`document.querySelector('${pasta}').scrollIntoView({ block: 'center' })`);
    await print('config');
    await page.evaluate(`document.querySelector('${achar}').click()`);
    // 1. a janela: tudo marcado, dá para desmarcar, e o foco do controle é visível
    const linha = `#fkFanGames [data-fg="g:${JOGO.id}"]`;
    if (!(await ate(page, `!!document.querySelector('${linha}')`, 6000))) return `a janela não sugeriu o jogo: ${await page.evaluate(`(document.querySelector('.fkfg') || {}).innerText || 'sem janela'`)}`;
    if (await page.evaluate(`!!document.querySelector('#fkFanGames [data-fg="g:${OUTRO.id}"]')`)) return 'sugeriu jogo que não tem nada de fan game';
    if (!(await page.evaluate(`document.querySelector('#fkFanGames .fk-pad-focus').dataset.fg === 'ok'`))) return 'o foco abriu fora do Mover';
    await print('janela');
    const caixa = await page.evaluate(`(() => { const m = document.querySelector('.fkfg').getBoundingClientRect(), b = document.querySelector('#fkFanGames [data-fg="ok"]').getBoundingClientRect(); return m.top < 0 || m.bottom > innerHeight || b.bottom > m.bottom || b.height < 32 ? 'a janela não coube na tela' : ''; })()`);
    if (caixa) return caixa;
    await page.evaluate(`document.querySelector('${linha}').click()`);
    if (!(await page.evaluate(`document.querySelector('${linha}').getAttribute('aria-checked') === 'false' && document.querySelector('#fkFanGames [data-fg="ok"]').disabled`))) return 'desmarcar não desligou o Mover';
    await page.evaluate(`document.querySelector('${linha}').click()`);
    await page.evaluate(`document.querySelector('#fkFanGames [data-fg="ok"]').click()`);
    if (!(await ate(page, `${prateleira(JOGO.id)} === 'fangames' && !document.querySelector('#fkFanGames')`, 8000))) return 'o jogo confirmado não foi para Fan Games';
    if ((await page.evaluate(prateleira(OUTRO.id))) === 'fangames') return 'moveu jogo que ninguém confirmou';
    await page.evaluate(`window.FORK_MODAL && FORK_MODAL.closeAll()`);
    // 2. a página do jogo avisa
    if (!(await ate(page, `!!((${oJogo} || {}).fan || {}).update`, 10000))) return `a versão nova não chegou na página: ${await page.evaluate(`JSON.stringify((${oJogo} || {}).fan)`)}`;
    let m = await abrirJogo(page, con, 'fangames'); if (m) return m;
    const btn = con ? '.fkg [data-local-updater]' : '.fkd-game [data-dg="local-updater"]';
    if (!(await ate(page, `(document.querySelector('${btn}') || {}).innerText === 'Atualizar para 1.1'`, 4000))) return `o botão não diz a versão nova: ${await page.evaluate(`(document.querySelector('${btn}') || {}).innerText`)}`;
    await print('pagina');
    // 3. atualiza por trás, com o andamento no botão
    await page.evaluate(`document.querySelector('${btn}').click()`);
    if (!(await ate(page, `/^Baixando \\d+%$/.test((document.querySelector('${btn}') || {}).innerText || '')`, 8000))) return `o botão não mostrou o andamento: ${await page.evaluate(`(document.querySelector('${btn}') || {}).innerText`)}`;
    const trava = await page.evaluate(`boxshelf.launchPc('${JOGO.id}').then(() => '', e => e.message)`);
    if (!/atualizado/.test(trava)) return `o jogo abriu durante a atualização: ${trava}`;
    // 4. a aba Downloads, aberta como o aviso abre, acompanha e termina
    await page.evaluate(`FORK_HUB.openTool('steam-downloads')`);
    if (con && !(await ate(page, `!document.querySelector('.fkg')`, 3000))) return 'a página do jogo ficou por cima da aba Downloads';
    const row = `document.querySelector('[data-dl-row="${JOGO.id}"]')`;
    if (!(await ate(page, `!!${row} && ${row}.innerText.includes('Fan Game') && ${row}.innerText.includes('Baixando')`, 6000))) return `a aba Downloads não mostrou o fan game: ${await page.evaluate(`(document.querySelector('.fkdl-row') || {}).innerText`)}`;
    await print('downloads');
    if (!(await ate(page, `!!${row} && ${row}.innerText.includes('Atualizado para 1.1')`, 12000))) return `não terminou na aba: ${await page.evaluate(`(${row} || {}).innerText`)}`;
    await print('terminou');
    if (!fs.readFileSync(path.join(dir, 'updater', 'status.txt'), 'utf8').includes('installed=1.1')) return 'o atualizador não rodou de verdade';
    return null;
  } finally {
    await page.evaluate(`(async () => { if (window.FORK_MODAL) FORK_MODAL.closeAll(); await boxshelf.fork.fanCancel(''); await boxshelf.fork.localClearUpdater('${JOGO.id}'); await boxshelf.fork.localSetPlatform('${JOGO.id}', 'local'); })()`).catch(e => console.warn('[fan-games] limpeza:', e.message));
    for (const f of ['Updater.exe', 'updater.json', 'u.cs', 'updater']) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
  }
}

export const FLUXOS_FAN = ['console', 'padrao'].map(tema => ({
  id: (tema === 'console' ? 'fluxo-con' : 'fluxo-desk') + '-fan-games', tema,
  toca: ['main/fork/fan-games', 'renderer/fork/local/fan-games-ui', 'renderer/fork/downloads/'],
  descricao: 'Fan Games: a janela sugere e só move o confirmado, a página avisa a versão nova, o atualizador do jogo roda por trás e a aba Downloads acompanha',
  rodar: (page, h) => rodar(page, h, tema)
}));
