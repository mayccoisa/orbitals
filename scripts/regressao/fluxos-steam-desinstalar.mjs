// Desinstalar jogo da Steam (23/12/2026). Usa uma pasta falsa da Steam e troca o shell.openExternal ANTES de clicar: a
// Steam de verdade nunca é chamada. "Desinstalar" aqui é apagar o appmanifest falso, como a Steam faz no fim.
import fs from 'node:fs';
import path from 'node:path';
import { ate, inicio, nav, clicar } from './fluxos.mjs';

const ID = '9999301', GID = 'steam-' + ID, NOME = 'Jogo Falso E2E';
const DLG = '#fkConfirm .fkcf';

async function desinstalar(page, h, tema) {
  const raiz = path.join(h.dados, 'steam-falsa-des-' + tema), apps = path.join(raiz, 'steamapps'), man = path.join(apps, `appmanifest_${ID}.acf`);
  fs.mkdirSync(path.join(apps, 'common', ID), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'steam.exe'), '');
  fs.writeFileSync(man, `"AppState"\n{\n\t"appid"\t\t"${ID}"\n\t"name"\t\t"${NOME}"\n\t"StateFlags"\t\t"4"\n\t"installdir"\t\t"${ID}"\n\t"SizeOnDisk"\t\t"67108864000"\n}\n`);
  const antes = await page.evaluate(`boxshelf.getConfig().then(r => r.config.steam || null)`);
  const apontar = s => page.evaluate(`boxshelf.getConfig().then(r => boxshelf.saveConfig({ ...r.config, steam: ${JSON.stringify(s)} }))`);
  const naBiblioteca = `BS_FORK_BRIDGE.getShelves().some(s => (s.games || []).some(g => g && g.id === '${GID}'))`;
  await h.app.evaluate(({ shell }) => { global.__e2eDes = { orig: shell.openExternal, abertos: [] }; shell.openExternal = async u => { global.__e2eDes.abertos.push(String(u)); }; });
  const abertos = () => h.app.evaluate(() => global.__e2eDes.abertos.slice());
  const foto = async n => { if (h.telas) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(h.telas, `desinstalar-${tema}-${n}.png`) }); } };
  try {
    if (!(await h.app.evaluate(({ shell }) => shell.openExternal !== global.__e2eDes.orig))) return 'não consegui isolar a Steam; parei antes de clicar';
    await apontar({ ...(antes || {}), enabled: true, path: raiz });
    await page.evaluate(`BS_FORK_BRIDGE.rescanLibrary()`);
    if (!(await ate(page, naBiblioteca, 15000)) && (await page.evaluate(`BS_FORK_BRIDGE.rescanLibrary()`), !(await ate(page, naBiblioteca, 15000)))) return 'o jogo falso da Steam não entrou na Biblioteca';
    const achar = `(() => { const s = BS_FORK_BRIDGE.getShelves().find(s => s.kind !== 'home' && (s.games || []).some(g => g && g.id === '${GID}')); return [s.games.find(g => g.id === '${GID}'), s]; })()`;
    if (tema === 'console') {
      if (!(await ate(page, `!!(window.FORK_CONSOLE && document.querySelector('#forkHub.fkc-root'))`, 8000))) return 'o Console não abriu';
      await page.waitForTimeout(1200);
      await page.evaluate(`(() => { const [g, s] = ${achar}; FORK_CONSOLE.openGame(g, s); })()`);
      if (!(await ate(page, `FORK_CONSOLE_GAME.currentGameId() === '${GID}'`, 8000))) return 'o perfil do jogo não abriu';
      await page.waitForTimeout(700); await page.keyboard.press('x');
      if (!(await ate(page, `!!document.querySelector('.fkgm [data-gm-act="uninstall"]')`, 4000))) return 'as Opções não têm Desinstalar';
      // pelo controle até a última linha: ela tem de aparecer inteira, acima do rodapé do painel (na 1ª versão ficava atrás dele)
      for (const [w, a] of [[1280, 720], [1920, 1080], [1366, 768]]) {
        await page.setViewportSize({ width: w, height: a }); await page.waitForTimeout(400);
        for (const k of ['ArrowUp', 'ArrowDown']) for (let i = 0; i < 9; i++) { await page.keyboard.press(k); await page.waitForTimeout(90); }
        await page.waitForTimeout(300);
        const v = await page.evaluate(`(() => { const e = document.querySelector('.fkgm [data-gm-act="uninstall"]'), r = e.getBoundingClientRect(), f = document.querySelector('.fkgm-foot').getBoundingClientRect(), n = document.elementFromPoint(r.left + r.width / 2, r.bottom - 6); return { foco: e.classList.contains('fx-focus'), base: r.bottom, rodape: f.top, porCima: !!n && e.contains(n), emCima: n ? n.tagName + '#' + n.id + '.' + n.className : '' }; })()`);
        if (!v.foco || v.base > v.rodape || !v.porCima) await foto('0-escondido-' + w);
        if (!v.foco || v.base > v.rodape || !v.porCima) return `Desinstalar escondido em ${w}x${a}: ${JSON.stringify(v)}`;
      }
      await foto('1-menu');
      await page.keyboard.press('Enter');
    } else {
      const m = await inicio(page, 'recomp-hub'); if (m) return m;
      const n = await nav(page, 'platforms'); if (n) return n;
      await ate(page, `(() => { if (document.querySelector('#forkHub [data-rcplat="all"]')) return true; const b = document.querySelector('#forkHub [data-fkdl-tab="spines"]'); if (b) b.click(); return false; })()`, 8000);
      const c = await clicar(page, '#forkHub [data-rcplat="all"]'); if (c) return c;
      const achou = await ate(page, `(() => { const g = document.querySelector('#forkHub .rc-main'), c = document.querySelector('#forkHub .rc-card[data-gid="${GID}"]');
        if (c) { c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 20 })); return true; }
        if (g) g.scrollTop = g.scrollTop + g.clientHeight >= g.scrollHeight - 2 ? 0 : g.scrollTop + g.clientHeight * 0.7; return false; })()`, 15000);
      if (!achou) return 'o jogo falso não tem cartão na Biblioteca do Desktop';
      if (!(await ate(page, `!!document.querySelector('[data-ctx-act="uninstall"]')`, 4000))) return 'o menu não tem Desinstalar';
      await foto('1-menu');
      await page.evaluate(`document.querySelector('[data-ctx-act="uninstall"]').click()`);
    }
    if (!(await ate(page, `!!document.querySelector('${DLG}')`, 3000))) return 'a confirmação não abriu';
    await page.waitForTimeout(600); await foto('2-confirmar');
    const r = await page.evaluate(`(() => { const d = document.querySelector('${DLG}'), c = d.getBoundingClientRect(); return { t: d.innerText, foco: (document.querySelector('.fk-pad-focus') || document.activeElement).innerText, dentro: c.top >= 0 && c.bottom <= innerHeight && [...d.querySelectorAll('h2, p:not([hidden]), button')].every(e => { const x = e.getBoundingClientRect(); return x.left >= c.left && x.right <= c.right && x.bottom <= c.bottom && e.scrollWidth <= e.clientWidth + 1; }) }; })()`);
    if (!r.t.includes('62.5 GB') || !r.t.includes(NOME)) return 'texto da confirmação: ' + r.t;
    if (!r.dentro) return 'a confirmação passa da tela ou corta texto';
    if (r.foco !== 'Cancelar') return `o foco nasce em "${r.foco}", devia nascer em Cancelar`;
    if (tema === 'console') for (const [w, a] of [[1280, 720], [1920, 1080], [3840, 2160], [1366, 768]]) { // na TV ela cresce com a tela
      await page.setViewportSize({ width: w, height: a }); await page.waitForTimeout(400);
      const m = await page.evaluate(`(() => { const d = document.querySelector('${DLG}'), c = d.getBoundingClientRect(); return { larg: c.width / innerWidth, letra: parseFloat(getComputedStyle(d.querySelector('p')).fontSize) / innerWidth * 1920, cabe: c.top >= 0 && c.bottom <= innerHeight }; })()`);
      if (m.larg < 0.42 || m.letra < 20 || !m.cabe) return `confirmação pequena em ${w}x${a}: ${JSON.stringify(m)}`;
      if (w === 1920) await foto('2-confirmar-1080p');
    }
    // Enter no foco cancela: nada chega à Steam
    await page.keyboard.press('Enter');
    if (!(await ate(page, `!document.querySelector('${DLG}')`, 3000))) return 'Cancelar não fechou';
    if ((await abertos()).length) return 'cancelar chamou a Steam: ' + (await abertos()).join();
    if (tema === 'console' && !(await page.evaluate(`!!document.querySelector('.fkgm')`))) return 'cancelar fechou também as Opções';
    if (tema !== 'console') { // com a página do jogo aberta: ela tem de fechar quando ele sair
      await page.evaluate(`(() => { const [g, s] = ${achar}; BS_FORK_BRIDGE.openDetails(g, s); })()`);
      if (!(await ate(page, `!!window.FORK_DESKTOP_GAME && FORK_DESKTOP_GAME.currentGameId() === '${GID}'`, 8000))) return 'a página do jogo no Desktop não abriu';
      await page.waitForTimeout(500);
    }
    // agora confirma pelo teclado: seta e Enter
    await page.evaluate(`(() => { const [g] = ${achar}; FORK_STEAM_UNINSTALL.open(g); })()`);
    await page.waitForTimeout(700); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); await page.keyboard.press('Enter');
    if (!(await ate(page, `!document.querySelector('${DLG}')`, 5000))) return 'confirmar não fechou: ' + await page.evaluate(`document.querySelector('${DLG}').innerText`);
    if ((await abertos()).join() !== 'steam://uninstall/' + ID) return 'pedido errado à Steam: ' + (await abertos()).join();
    if (!fs.existsSync(man) || !(await page.evaluate(naBiblioteca))) return 'o jogo sumiu antes de a Steam confirmar';
    fs.rmSync(man);
    if (!(await ate(page, `!(${naBiblioteca})`, 12000))) return 'a Biblioteca não tirou o jogo depois de desinstalado';
    if (tema === 'console' && !(await ate(page, `FORK_CONSOLE_GAME.currentGameId() !== '${GID}'`, 8000))) return 'o perfil do jogo desinstalado ficou aberto';
    if (tema !== 'console' && !(await ate(page, `FORK_DESKTOP_GAME.currentGameId() !== '${GID}'`, 8000))) return 'a página do jogo desinstalado ficou aberta';
    await foto('3-depois');
    return null;
  } finally {
    await page.evaluate(`window.FORK_MODAL && FORK_MODAL.closeAll()`).catch(() => {});
    await page.evaluate(`window.FORK_CONSOLE_GAME && FORK_CONSOLE_GAME.close(true)`).catch(() => {});
    await page.setViewportSize({ width: 1366, height: 768 });
    await apontar(antes || { enabled: false, path: '' }).catch(() => {});
    await h.app.evaluate(({ shell }) => { shell.openExternal = global.__e2eDes.orig; }).catch(() => {});
    fs.rmSync(raiz, { recursive: true, force: true });
  }
}

const TOCA = ['main/fork/steam-uninstall', 'renderer/fork/downloads/steam-uninstall', 'renderer/fork/theme/console-game-menu', 'renderer/fork/desktop/desktop-context-menu', 'renderer/fork/desktop/desktop-game-menu'];
export const FLUXOS_STEAM_DESINSTALAR = ['console', 'padrao'].map(tema => ({
  id: tema === 'console' ? 'fluxo-con-steam-desinstalar' : 'fluxo-desk-steam-desinstalar', tema, toca: TOCA,
  descricao: 'Desinstalar jogo da Steam: menu, confirmação com foco em Cancelar, pedido à Steam e Biblioteca atualizada',
  rodar: (page, h) => desinstalar(page, h, tema)
}));
