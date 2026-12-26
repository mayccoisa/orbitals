// Seção Apps do Console (docs/APPS-CONSOLE-PLAN.md): quadros, Arquivos numa pasta temporária de verdade e a camada dos
// sites com respostas falsas (o caso não abre o YouTube nem depende da internet).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ate } from './fluxos.mjs';

const PRINTS = process.env.VARREDURA_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(700); await page.screenshot({ path: `${PRINTS}/apps-${nome}.png` }); } };
const foco = `(e => e ? e.getAttribute('data-fx-id') || '' : '')(document.querySelector('.fkc .fx-focus'))`;
const aperta = async (page, k, ms = 160) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
const secao = `FORK_CONSOLE.getSection()`;
// dentro da tela, sem ficar atrás da barra de cima nem do rodapé
const naTela = sel => `(() => { const e = document.querySelector('${sel}'); if (!e) return 'não existe'; const r = e.getBoundingClientRect(), b = document.querySelector('.fkc-bar').getBoundingClientRect(), f = document.querySelector('.fkc-foot').getBoundingClientRect();
  return r.left < 0 || r.right > innerWidth ? 'fora dos lados' : r.top < b.bottom - 1 ? 'atrás da barra' : r.bottom > f.top + 1 ? 'atrás do rodapé' : ''; })()`;
const limpar = page => page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); })()`).catch(() => {});
const escolher = async (page, texto) => { // opção da janela aberta pelo X, pelo controle
  if (!(await ate(page, `!!document.querySelector('.fkcf-pick [data-cfo]')`, 3000))) return `a janela com "${texto}" não abriu`;
  for (let i = 0; i < 14; i++) {
    const at = await page.evaluate(`(e => e ? e.innerText : '')(document.querySelector('.fkcf-pick .fk-pad-focus'))`);
    if (at.startsWith(texto)) { // a janela recém-aberta ignora o botão que ainda vinha da anterior: aperta de novo se ela continuar
      await page.evaluate(`document.querySelector('.fkcf-pick').dataset.e2e = '1'`);
      for (let k = 0; k < 4; k++) { await aperta(page, 'Enter', 350); if (!(await page.evaluate(`!!document.querySelector('.fkcf-pick[data-e2e]')`))) return ''; }
      return `A não escolheu "${texto}"`;
    }
    await aperta(page, 'ArrowDown', 60);
  }
  return `"${texto}" não está nas opções`;
};

// respostas falsas dos sites: o caso não abre a internet, e cada pedido da tela fica anotado
async function semInternet(h) {
  await h.app.evaluate(({ ipcMain }) => {
    const g = global.__e2eWeb = [], d = global.__e2eNav = { favorites: [], recent: [{ url: 'https://exemplo.com/a', title: 'Exemplo' }], page: null };
    global.__e2eWebAntes = {}; global.__e2eCampo = false;
    for (const c of ['open', 'visible', 'key', 'text', 'close', 'point', 'answer', 'go', 'browser', 'favorite', 'clear']) {
      const canal = 'fork:web:' + c;
      global.__e2eWebAntes[canal] = ipcMain._invokeHandlers && ipcMain._invokeHandlers.get(canal);
      ipcMain.removeHandler(canal);
      ipcMain.handle(canal, async (_e, o) => {
        g.push([c, o || null]);
        if (c === 'key' && global.__e2eCampo) return { ok: true, data: { ok: true, edit: { label: 'Buscar', value: '', submit: true } } };
        if (c === 'favorite') { const p = { url: o.url || d.page.url, title: 'Exemplo' }; d.favorites = o.on ? [p] : []; if (d.page) d.page.favorite = !!o.on; }
        if (c === 'clear') d.recent = [];
        if (c === 'browser' && global.__e2eDemora) await new Promise(r => setTimeout(r, global.__e2eDemora));
        return { ok: true, data: ['browser', 'favorite', 'clear'].includes(c) ? { ok: true, ...d } : { ok: true } };
      });
    }
  });
  return {
    manda: p => h.app.evaluate(({ BrowserWindow }, d) => BrowserWindow.getAllWindows().find(w => /index\.html/.test(w.webContents.getURL())).webContents.send('fork:webChanged', d), p),
    pedidos: () => h.app.evaluate(() => global.__e2eWeb.splice(0)),
    volta: () => h.app.evaluate(({ ipcMain }) => { for (const [c, fn] of Object.entries(global.__e2eWebAntes)) if (fn) { ipcMain.removeHandler(c); ipcMain.handle(c, fn); } })
  };
}

export const FLUXOS_APPS = [
  {
    id: 'fluxo-apps-secao', tema: 'console', soEstavel: true, toca: ['renderer/fork/theme/console-apps', 'renderer/fork/theme/apps-rules', 'renderer/fork/theme/console.js', 'renderer/fork/theme/console-library'],
    descricao: 'Console: RB leva da Biblioteca aos Apps, o nome e o fundo seguem o quadro em foco, Discord abre na central e B volta ao quadro dele e depois ao Início',
    rodar: async page => {
      const antes = page.viewportSize() || await page.evaluate('({ width: innerWidth, height: innerHeight })');
      try {
        await limpar(page);
        await aperta(page, 'e', 500);
        if (await page.evaluate(`[...document.querySelectorAll('.fkl-tabs [data-ltab]')].some(b => b.dataset.ltab === 'apps')`)) return 'a aba Apps continua na Biblioteca';
        await aperta(page, 'e', 500);
        if ((await page.evaluate(secao)) !== 'apps') return 'RB não chegou nos Apps';
        const ids = await page.evaluate(`[...document.querySelectorAll('.fkap-tile')].map(e => e.dataset.app)`);
        for (const id of ['youtube', 'ytmusic', 'netflix', 'prime', 'disney', 'crunchyroll', 'stremio', 'browser', 'music', 'discord', 'files']) if (!ids.includes(id)) return `falta o quadro ${id}`;
        if ((await page.evaluate(foco)) !== 'app-youtube') return `foco inicial em ${await page.evaluate(foco)}`;
        for (const [width, height] of [[1366, 768], [1280, 720], [1920, 1080]]) {
          await page.setViewportSize({ width, height }); await page.waitForTimeout(250);
          for (const sel of ['.fkap-text h2', '.fkap-text p', '.fkap-tile.fx-focus']) { const r = await page.evaluate(naTela(sel)); if (r) return `${width}: ${sel} ${r}`; }
          await print(page, `secao-${width}`);
        }
        await aperta(page, 'ArrowRight', 350);
        const v = await page.evaluate(`({ nome: document.querySelector('.fkap-text h2').textContent, fundo: getComputedStyle(document.querySelector('.fkap-bg-l.on')).backgroundImage, luzes: document.querySelectorAll('.fkap-bg-l.on').length, foco: ${foco} })`);
        if (v.foco !== 'app-ytmusic' || v.nome !== 'YouTube Music') return `o nome não acompanhou o foco: ${JSON.stringify(v)}`;
        if (!v.fundo.includes('158, 44, 104') || v.luzes !== 1) return `o fundo não acompanhou o foco: ${v.fundo}`;
        for (let i = 0; i < 12 && (await page.evaluate(foco)) !== 'app-discord'; i++) await aperta(page, 'ArrowRight');
        await aperta(page, 'Enter', 700);
        if (!(await page.evaluate(`!!document.querySelector('.fkl-apps-host [data-m-tab="discord"].sel')`))) return 'A no Discord não abriu a central de música no Discord';
        await aperta(page, 'Escape', 400);
        if ((await page.evaluate(foco)) !== 'app-discord') return `B não voltou ao quadro do Discord: ${await page.evaluate(foco)}`;
        await aperta(page, 'Escape', 400);
        if ((await page.evaluate(secao)) !== 'home') return 'B nos quadros não foi ao Início';
        if (await page.evaluate(`!!document.querySelector('.fkap-bg')`)) return 'o fundo dos Apps ficou no Início';
        return '';
      } finally { await page.setViewportSize(antes); await limpar(page); }
    }
  },
  {
    id: 'fluxo-apps-arquivos', tema: 'console', soEstavel: true, toca: ['renderer/fork/theme/console-files', 'renderer/fork/theme/files-rules', 'main/fork/file-manager', 'renderer/fork/theme/console-vgrid'],
    descricao: 'Console: nos Arquivos dá para entrar na pasta, copiar e colar com nome repetido, criar pasta, filtrar com RT e voltar pasta a pasta com B; pasta grande só desenha o que aparece',
    rodar: async page => {
      const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-arquivos-'));
      const de = p => path.join(raiz, p);
      try {
        fs.mkdirSync(de('Origem')); fs.mkdirSync(de('Destino')); fs.mkdirSync(de('Grande'));
        fs.writeFileSync(de('Origem/nota.txt'), 'novo'); fs.writeFileSync(de('Destino/nota.txt'), 'antigo');
        fs.writeFileSync(de('Origem/ponto.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
        for (let i = 0; i < 600; i++) fs.writeFileSync(de(`Grande/item ${i}.txt`), 'x');
        await limpar(page);
        await page.evaluate(`FORK_CONSOLE.openApps({ app: 'files' })`);
        if (!(await ate(page, `!!document.querySelector('.fkfm-drive')`, 9000))) return 'os discos não apareceram';
        await print(page, 'arquivos-inicio');
        const abre = async (d, sel) => { await page.evaluate(`FORK_CONSOLE_FILES.openDir(${JSON.stringify(d)})`); return ate(page, sel, 6000); };
        if (!(await abre(raiz, `document.querySelectorAll('.fkfm-item').length === 3`))) return 'a pasta de teste não abriu';
        for (let i = 0; i < 4 && (await page.evaluate(foco)) !== 'f-Origem'; i++) await aperta(page, 'ArrowRight');
        await aperta(page, 'Enter');
        if (!(await ate(page, `document.querySelector('.fkfm-head h2').textContent === 'Origem'`, 4000))) return 'A não entrou na pasta';
        if ((await page.evaluate(foco)) !== 'f-nota.txt') return `foco na pasta: ${await page.evaluate(foco)}`;
        await aperta(page, 'x'); let r = await escolher(page, 'Copiar'); if (r) return r;
        await page.waitForTimeout(400); await aperta(page, 'Escape');
        if (!(await ate(page, `${foco} === 'f-Origem'`, 4000))) return `B não voltou para a pasta de onde saiu: ${await page.evaluate(foco)}`;
        if (!(await abre(de('Destino'), `document.querySelector('.fkfm-head h2').textContent === 'Destino'`))) return 'o destino não abriu';
        if (!(await page.evaluate(`document.querySelector('.fkfm-clip').textContent.includes('nota.txt')`))) return 'o aviso do item copiado sumiu';
        await aperta(page, 'x'); r = await escolher(page, 'Colar aqui'); if (r) return r;
        r = await escolher(page, 'Manter os dois'); if (r) return r;
        if (!(await ate(page, `document.querySelectorAll('.fkfm-item').length === 2`, 6000))) return `a cópia não apareceu: ${await page.evaluate(`[document.querySelector('.fkfm-say').textContent, document.querySelector('.fkfm-clip').textContent, document.querySelectorAll('.fkfm-item').length, !!document.querySelector('.fk-modal-backdrop'), document.querySelector('.fkfm-head h2').textContent].join(' | ')`)} ${fs.readdirSync(de('Destino'))}`;
        if (fs.readFileSync(de('Destino/nota.txt'), 'utf8') !== 'antigo' || fs.readFileSync(de('Destino/nota (2).txt'), 'utf8') !== 'novo') return 'a cópia trocou os arquivos';
        await aperta(page, 'x'); r = await escolher(page, 'Nova pasta'); if (r) return r;
        if (!(await ate(page, `!!document.querySelector('.fkcs-osk [data-osk]')`, 3000))) return 'o teclado não abriu para a pasta nova';
        await page.evaluate(`FORK_MODAL.closeAll()`);
        await page.waitForTimeout(450); await aperta(page, 'y', 500); // Busca aberta: a lista que chega depois não rouba o foco dela
        if (!(await page.evaluate(`!!document.querySelector('.fkc-search-layer')`))) return 'Y não abriu a Busca';
        await page.evaluate(`void FORK_CONSOLE_FILES.openDir(${JSON.stringify(de('Origem'))})`); await page.waitForTimeout(500);
        if (await page.evaluate(`!!document.querySelector('.fkfm .fx-focus')`)) return 'a lista de arquivos roubou o foco da Busca';
        for (let i = 0; i < 4 && (await page.evaluate(`!!document.querySelector('.fkc-search-layer')`)); i++) await aperta(page, 'Escape', 450);
        if (!(await ate(page, `document.querySelector('.fkfm-head h2').textContent === 'Origem'`, 4000))) return 'a pasta pedida durante a Busca não abriu depois';
        if (!(await abre(de('Grande'), `document.querySelectorAll('.fkfm-item').length > 10`))) return 'a pasta grande não abriu';
        const n = await page.evaluate(`document.querySelectorAll('.fkfm-item').length`);
        if (n > 160) return `a pasta grande desenhou ${n} itens`;
        for (let i = 0; i < 25; i++) await aperta(page, 'ArrowDown', 40);
        if (!(await page.evaluate(`(r => !!r && r.top > 0 && r.bottom < innerHeight)(document.querySelector('.fkfm-item.fx-focus')?.getBoundingClientRect())`))) return 'o foco saiu da tela na pasta grande';
        const anel = await page.evaluate(`((e, m) => Math.round(Math.min(e.top - m.top, m.bottom - e.bottom)))(document.querySelector('.fkfm-item.fx-focus').getBoundingClientRect(), document.querySelector('.fkfm-main').getBoundingClientRect())`);
        if (anel < 5) return `o anel do foco sai cortado: ${anel} px de folga, precisa de 5`;
        await print(page, 'arquivos-pasta');
        await aperta(page, 'c', 400);
        if (!(await page.evaluate(`document.querySelector('[data-filter="folder"]').classList.contains('sel') && !document.querySelector('.fkfm-item') && !!document.querySelector('.fkc-empty')`))) return 'RT não filtrou por pastas';
        await aperta(page, 'Escape', 500); await aperta(page, 'Escape', 500);
        if ((await page.evaluate(secao)) !== 'apps') return 'B saiu dos Apps no meio das pastas';
        return '';
      } finally { await limpar(page); fs.rmSync(raiz, { recursive: true, force: true }); }
    }
  },
  {
    id: 'fluxo-apps-site', tema: 'console', soEstavel: true, toca: ['renderer/fork/theme/console-apps', 'renderer/fork/theme/apps-rules', 'main/fork/web-apps'],
    descricao: 'Console: aberto o YouTube, só ele recebe o controle; uma janela por cima o esconde, campo de texto abre o teclado, erro deixa tentar de novo e View fecha voltando ao quadro',
    rodar: async (page, h) => {
      const { manda, pedidos, volta } = await semInternet(h);
      try {
        await limpar(page);
        await page.evaluate(`FORK_CONSOLE.openApps()`);
        for (let i = 0; i < 6 && !(await ate(page, `!!document.querySelector('.fkap-tile')`, 700)); i++) await aperta(page, 'Escape', 450); // a seção reabre em Arquivos se foi lá que parou
        for (let i = 0; i < 14 && (await page.evaluate(foco)) !== 'app-youtube'; i++) await aperta(page, 'ArrowLeft');
        await aperta(page, 'Enter', 300);
        const cobre = await page.evaluate(`(e => { if (!e) return ''; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width - innerWidth, r.height - innerHeight].map(Math.round).join() })(document.querySelector('.fkap-web'))`);
        if (cobre !== '0,0,0,0') return `a espera do YouTube não cobre a tela: ${cobre}`;
        await print(page, 'espera');
        await manda({ id: 'youtube', state: 'ready' });
        await page.waitForTimeout(150); await pedidos();
        await aperta(page, 'ArrowDown'); await aperta(page, 'Enter'); await aperta(page, 'x');
        const teclas = (await pedidos()).filter(p => p[0] === 'key').map(p => p[1].key).join();
        if (teclas !== 'down,ok,playpause') return `os botões não chegaram à página: ${teclas}`;
        if ((await page.evaluate(secao)) !== 'apps') return 'o controle mexeu na tela de trás';
        await page.evaluate(`void FORK_CONFIRM.ask({ title: 'Aviso por cima', text: 'x', action: 'Ok' })`); await page.waitForTimeout(200);
        if (!(await pedidos()).some(p => p[0] === 'visible' && p[1].on === false)) return 'a página ficou na frente do aviso';
        await aperta(page, 'Escape', 450);
        if (!(await pedidos()).some(p => p[0] === 'visible' && p[1].on === true)) return 'a página não voltou depois do aviso';
        await h.app.evaluate(() => { global.__e2eCampo = true; });
        await aperta(page, 'Enter');
        if (!(await ate(page, `!!document.querySelector('.fkcs-osk [data-osk]')`, 3000))) return 'o campo de texto não abriu o teclado';
        await h.app.evaluate(() => { global.__e2eCampo = false; });
        await aperta(page, 'Escape', 450);
        await manda({ id: 'youtube', state: 'ready', edit: { label: 'Campo tocado', value: '', submit: true } });
        if (!(await ate(page, `(document.querySelector('.fkcs-osk') || {}).innerText?.includes('Campo tocado')`, 3000))) return 'tocar num campo da página não abriu o teclado';
        await aperta(page, 'Escape', 450);
        await manda({ id: 'youtube', state: 'note', message: 'Falta o programa' }); await page.waitForTimeout(200);
        if ((await page.evaluate(foco)) !== 'web-force') return `aviso antes de abrir: foco em "${await page.evaluate(foco)}"`;
        await aperta(page, 'ArrowRight'); if ((await page.evaluate(foco)) !== 'web-back') return 'a seta não anda pelos botões do aviso';
        await aperta(page, 'ArrowLeft'); await pedidos(); await aperta(page, 'Enter');
        if (!(await pedidos()).some(p => p[0] === 'open' && p[1].force === true)) return 'Abrir assim mesmo não abriu';
        await manda({ id: 'youtube', state: 'error', message: 'Sem internet' }); await page.waitForTimeout(150);
        if (!(await page.evaluate(`document.querySelector('.fkap-web').innerText.includes('Sem internet')`))) return 'o erro não apareceu';
        await pedidos(); await aperta(page, 'Enter');
        if (!(await pedidos()).some(p => p[0] === 'open')) return 'A não tentou de novo';
        await manda({ id: 'youtube', state: 'ready' }); await page.waitForTimeout(150);
        await aperta(page, 'v', 300);
        if (!(await pedidos()).some(p => p[0] === 'close')) return 'View não fechou a página';
        if (await page.evaluate(`!!document.querySelector('.fkap-web')`)) return 'a camada ficou na tela';
        if ((await page.evaluate(foco)) !== 'app-youtube') return `o foco não voltou ao quadro: ${await page.evaluate(foco)}`;
        return '';
      } finally {
        await limpar(page);
        await volta();
      }
    }
  },
  {
    id: 'fluxo-apps-navegador', tema: 'console', soEstavel: true, toca: ['renderer/fork/theme/console-browser', 'renderer/fork/theme/console-apps', 'renderer/fork/theme/apps-rules', 'main/fork/web-apps', 'main/fork/web-edge', 'main/fork/web-page', 'main/fork/web-browser'],
    descricao: 'Console: o Navegador abre a página escolhida, X guarda nos favoritos, o analógico esquerdo move o ponteiro, o direito rola, L3 + R3 liga e desliga, download só com um sim, View fecha e Limpar dados pergunta antes',
    rodar: async (page, h) => {
      const { manda, pedidos, volta } = await semInternet(h);
      const tem = async (c, f = () => true) => { for (let i = 0; i < 12; i++) { const l = await pedidos(); if (l.some(p => p[0] === c && f(p[1] || {}))) return true; await page.waitForTimeout(120); } return false; };
      const janela = `(document.querySelector('body > .fk-modal-backdrop') || {}).innerText || ''`;
      try {
        await limpar(page);
        // a lista que chega com o teclado aberto espera ele fechar
        await h.app.evaluate(() => { global.__e2eDemora = 900; });
        await page.evaluate(`FORK_CONSOLE.openApps({ app: 'browser' })`);
        if (!(await ate(page, `${foco} === 'br-type'`, 4000))) return `foco inicial no Navegador: ${await page.evaluate(foco)}`;
        await aperta(page, 'Enter');
        if (!(await ate(page, `!!document.querySelector('.fkcs-osk [data-osk]')`, 3000))) return 'A no endereço não abriu o teclado';
        await page.waitForTimeout(1100);
        if (await page.evaluate(`!!document.querySelector('.fkbr-card')`)) return 'a lista desenhou por baixo do teclado e tirou o foco dele';
        await h.app.evaluate(() => { global.__e2eDemora = 0; });
        await aperta(page, 'Escape', 500);
        if (!(await ate(page, `!!document.querySelector('[data-br="rec:0"]')`, 3000))) return 'as últimas páginas não apareceram depois do teclado';
        for (const sel of ['.fkbr h2', '.fkbr-bar', '.fkbr-card', '.fkbr-clear']) { const r = await page.evaluate(naTela(sel)); if (r) return `${sel} ${r}`; }
        await print(page, 'navegador');
        await aperta(page, 'ArrowDown'); if ((await page.evaluate(foco)) !== 'br-rec-0') return `seta para baixo foi para ${await page.evaluate(foco)}`;
        await pedidos(); await aperta(page, 'Enter', 300);
        if (!(await tem('open', o => o.id === 'browser' && o.url === 'https://exemplo.com/a'))) return 'A não abriu a página escolhida';
        await h.app.evaluate(() => { global.__e2eNav.page = { url: 'https://exemplo.com/a', title: 'Exemplo', favorite: false, forward: false }; });
        await manda({ id: 'browser', state: 'ready' }); await page.waitForTimeout(200); await pedidos();
        // controle como mouse: esquerdo move, direito rola, L3 + R3 desliga e liga, e o esquerdo não anda pelos itens
        const pad = (axes, on = []) => page.evaluate(`(() => { window.__e2ePad = window.__e2ePad || window.BS_activePad; window.BS_activePad = () => ({ mapping: 'standard', axes: ${JSON.stringify(axes)}, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: ${JSON.stringify(on)}.includes(i) })) }); })()`);
        const toque = async () => { await pad([0, 0, 0, 0], [10, 11]); await page.waitForTimeout(150); await pad([0, 0, 0, 0]); };
        if (!(await page.evaluate('FORK_CONSOLE_APPS.mouseOn()'))) return 'o site não abriu com o mouse ligado';
        await pad([1, 0, 0, 0]); if (!(await tem('point', o => o.dx > 0 && o.dy === 0 && !o.sy))) return 'o analógico esquerdo não moveu o ponteiro';
        await pad([0, 0, 0, 1]); if (!(await tem('point', o => !o.dx && o.sy > 0))) return 'o analógico direito não rolou';
        await toque(); if (!(await tem('point', o => o.on === false))) return 'L3 + R3 não desligou o mouse';
        await pad([1, 0, 0, 0]); await page.waitForTimeout(150); if ((await pedidos()).some(p => p[0] === 'point')) return 'desligado, o analógico ainda moveu o ponteiro';
        await toque(); if (!(await tem('point', o => o.on === true))) return 'L3 + R3 não ligou de novo';
        await page.evaluate('window.BS_activePad = window.__e2ePad');
        await page.waitForTimeout(150); await pedidos();
        await aperta(page, 'c'); if (!(await tem('key', o => o.key === 'pgdn'))) return 'RT não rolou a página';
        await aperta(page, 'x'); let r = await escolher(page, 'Pôr nos favoritos'); if (r) return r;
        if (!(await tem('favorite', o => o.on === true))) return 'X não guardou o favorito';
        await page.waitForTimeout(450);
        await aperta(page, 'x'); r = await escolher(page, 'Tocar ou pausar'); if (r) return r;
        await page.waitForTimeout(300);
        const ordem = await pedidos(), pausa = ordem.findIndex(p => p[0] === 'key' && p[1].key === 'playpause');
        if (pausa < 0 || (ordem.slice(0, pausa).filter(p => p[0] === 'visible').at(-1) || [])[1]?.on !== true) return `pausar pelo menu foi pedido com a página escondida: ${JSON.stringify(ordem)}`;
        await page.waitForTimeout(450);
        for (const [tecla, sim] of [['Escape', false], ['Enter', true]]) {
          await manda({ id: 'browser', state: 'ask', ask: { n: '7', kind: 'baixar', text: 'jogo.zip', from: 'exemplo.com', bytes: 2048 } });
          if (!(await ate(page, `(${janela}).includes('jogo.zip')`, 3000))) return 'a pergunta do download não apareceu';
          if (!(await page.evaluate(janela)).includes('2 KB')) return 'a pergunta não mostra o tamanho do arquivo';
          if ((await page.evaluate(`(document.querySelector('body > .fk-modal-backdrop .fk-pad-focus') || {}).innerText`)) !== 'Cancelar') return 'a pergunta do download não começa no Cancelar';
          await page.waitForTimeout(350); await pedidos();
          if (sim) await aperta(page, 'ArrowRight', 200);
          await aperta(page, tecla, 300);
          if (!(await tem('answer', o => o.n === '7' && o.yes === sim))) return `a resposta ${sim ? 'sim' : 'não'} do download não chegou`;
          await page.waitForTimeout(450);
        }
        await aperta(page, 'v', 400);
        if (await page.evaluate(`!!document.querySelector('.fkap-web')`)) return 'View não fechou a página';
        if (!(await ate(page, `!!document.querySelector('[data-br="fav:0"]')`, 3000))) return 'o favorito não apareceu no início do Navegador';
        await print(page, 'navegador-favorito');
        await pedidos();
        for (let i = 0; i < 5 && (await page.evaluate(foco)) !== 'br-clear'; i++) await aperta(page, 'ArrowDown');
        await aperta(page, 'Enter', 400);
        if (!(await page.evaluate(janela)).includes('Limpar dados')) return 'Limpar dados não perguntou antes';
        if ((await pedidos()).some(p => p[0] === 'clear')) return 'Limpar dados apagou sem esperar a resposta';
        await page.waitForTimeout(350); await aperta(page, 'ArrowRight', 200); await aperta(page, 'Enter', 300);
        if (!(await tem('clear'))) return 'Limpar não chegou ao processo principal';
        if (!(await ate(page, `!document.querySelector('[data-br="rec:0"]') && !!document.querySelector('[data-br="fav:0"]')`, 3000))) return 'depois de limpar, as últimas páginas ficaram ou o favorito sumiu';
        await page.waitForTimeout(400); await aperta(page, 'Escape', 400);
        if ((await page.evaluate(foco)) !== 'app-browser') return `B não voltou ao quadro do Navegador: ${await page.evaluate(foco)}`;
        return '';
      } finally { await limpar(page); await volta(); }
    }
  },
  {
    id: 'fluxo-apps-pagina', tema: 'console', soEstavel: true, toca: ['main/fork/web-nav'],
    descricao: 'Sites nos Apps: as setas andam para o item ao lado, ignoram o que está atrás de um aviso ou só aparece com o mouse, rolam até o item de baixo e respeitam o vídeo cheio',
    rodar: async page => {
      const nav = createRequire(import.meta.url)('../../main/fork/web-nav.js');
      const roda = (f, a) => page.evaluate(nav.call(nav[f], a));
      const onde = () => page.evaluate(`(e => e ? e.id : '')(document.querySelector('[data-orbitals-focus]'))`);
      const passos = async lista => { for (const [dir, id] of lista) { await roda('pageMove', dir); if ((await onde()) !== id) return `${dir} foi para "${await onde()}", era "${id}"`; } return ''; };
      try {
        await page.evaluate(`(() => { const d = document.createElement('div'); d.id = 'e2ePagina'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#222;overflow:auto';
          const it = (id, x, y, w, h, extra = '') => '<a id="' + id + '" href="#" style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px;background:#555;' + extra + '">' + id + '</a>';
          d.innerHTML = it('menu', 20, 20, 60, 40) + it('a', 120, 100, 150, 150) + it('b', 300, 100, 150, 150) + '<button id="solto" style="position:absolute;left:230px;top:210px;width:30px;height:30px">.</button>'
            + it('oculto', 480, 100, 150, 150, 'opacity:0') + it('c', 660, 100, 150, 150) + it('longe', 120, innerHeight + 300, 150, 60) + '<input id="campo" placeholder="Buscar" value="oi" style="position:absolute;left:300px;top:20px;width:200px;height:40px">';
          document.body.appendChild(d); window.e2eClique = 0; document.getElementById('b').addEventListener('click', e => { e.preventDefault(); window.e2eClique++; }); })()`);
        let r = await passos([['down', 'menu'], ['down', 'a'], ['right', 'b'], ['left', 'a'], ['right', 'b'], ['right', 'c'], ['left', 'b']]); if (r) return r;
        await roda('pageClick'); if ((await page.evaluate('window.e2eClique')) !== 1) return 'A não clicou no item em foco';
        r = await passos([['up', 'campo']]); if (r) return r;
        const campo = await roda('pageField'); if (!campo || campo.label !== 'Buscar' || campo.value !== 'oi' || campo.password) return `campo lido errado: ${JSON.stringify(campo)}`;
        await page.evaluate(`document.getElementById('campo').type = 'password'`);
        const senha = await roda('pageField'); if (!senha.password || senha.value) return 'a senha saiu da página';
        r = await passos([['down', 'b'], ['left', 'a'], ['down', 'longe']]); if (r) return r;
        if (!(await page.evaluate(`(b => b.top >= 0 && b.bottom <= innerHeight)(document.getElementById('longe').getBoundingClientRect())`))) return 'o item de baixo não rolou para a tela';
        await page.evaluate(`document.getElementById('e2ePagina').insertAdjacentHTML('beforeend', '<div id="aviso" tabindex="0" style="position:fixed;inset:0;background:rgba(0,0,0,.8)"><button id="fechar" style="position:absolute;left:400px;top:300px;width:90px;height:40px">x</button></div>')`);
        r = await passos([['right', 'fechar'], ['down', 'fechar'], ['left', 'fechar']]); if (r) return 'com um aviso aberto, ' + r;
        await page.evaluate(`document.getElementById('aviso').remove()`);
        // aviso largo de cookies: o foco vai para o botão dele, nunca para a caixa inteira
        await page.evaluate(`document.getElementById('e2ePagina').scrollTop = 0; document.getElementById('e2ePagina').insertAdjacentHTML('beforeend', '<div id="cookies" tabindex="0" style="position:absolute;left:20px;top:300px;width:' + (innerWidth - 80) + 'px;height:120px;background:#eee"><button id="aceitar" style="position:absolute;left:30px;top:40px;width:120px;height:40px">ok</button></div>')`);
        const vistos = []; for (const dir of ['up', 'up', 'left', 'down', 'down', 'right']) { await roda('pageMove', dir); vistos.push(await onde()); }
        if (vistos.includes('cookies')) return `o foco parou na caixa inteira do aviso: ${vistos.join()}`;
        // cursor: nasce na tela, anda, para na borda e some
        const c1 = await roda('pageCursor', { dx: 0, dy: 0 }), c2 = await roda('pageCursor', { dx: 0.1, dy: 0 }), c3 = await roda('pageCursor', { dx: 9, dy: 0 });
        const largura = await page.evaluate('innerWidth');
        if (!(c1 && c2.x > c1.x && c3.x <= largura && c3.x >= largura - 4)) return `o cursor não andou direito: ${JSON.stringify([c1, c2, c3])}`;
        if (!(await page.evaluate(`!!document.querySelector('orbitals-cursor')`))) return 'o cursor não aparece na página';
        await roda('pageCursor');
        if (await page.evaluate(`!!document.querySelector('orbitals-cursor')`)) return 'o cursor ficou na página';
        return '';
      } finally { await page.evaluate(`document.getElementById('e2ePagina')?.remove()`); await limpar(page); }
    }
  },
  {
    id: 'fluxo-apps-pagina-real', tema: 'console', soEstavel: true, toca: ['main/fork/web-nav'],
    descricao: 'Sites nos Apps, como nos serviços de verdade: página que se redesenha, campo já em foco, item fora do prumo antes do rodapé, mesma linha primeiro e aviso que prende o foco',
    rodar: async page => {
      const nav = createRequire(import.meta.url)('../../main/fork/web-nav.js');
      const anda = async (dir, id, caso) => {
        await page.evaluate(nav.call(nav.pageMove, dir));
        const foi = await page.evaluate(`(e => e ? e.id : '')(document.querySelector('[data-orbitals-focus]'))`);
        return foi === id ? '' : `${caso}: ${dir} foi para "${foi}", era "${id}"`;
      };
      const monta = (html, js = '') => page.evaluate(`(() => { document.getElementById('e2ePagina')?.remove(); delete document.documentElement.dataset.orbitalsAt;
        const d = document.createElement('div'); d.id = 'e2ePagina'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#222;overflow:auto';
        const it = (id, x, y, w, h, tag = 'a href="#"') => '<' + tag + ' id="' + id + '" style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px;background:#555"></' + tag.split(' ')[0] + '>';
        d.innerHTML = ${html}; document.body.appendChild(d); ${js} })()`);
      const seq = async (caso, lista) => { for (const [dir, id] of lista) { const r = await anda(dir, id, caso); if (r) return r; } return ''; };
      try {
        const filtros = `[1, 2, 3].map(n => it('f' + n, 100 * n + 100, 100, 80, 30)).join('')`;
        await monta(`it('menu', 10, 10, 40, 40) + '<div id="fs">' + ${filtros} + '</div>' + it('c1', 200, 180, 90, 90) + it('c2', 300, 180, 90, 90)`);
        let r = await seq('página redesenhada', [['down', 'menu'], ['down', 'f1'], ['right', 'f2']]); if (r) return r;
        await page.evaluate(`document.getElementById('fs').innerHTML = document.getElementById('fs').innerHTML.replaceAll('data-orbitals-focus=""', '')`);
        r = await seq('página redesenhada', [['down', 'c2'], ['up', 'f2']]); if (r) return r;
        // a página troca o botão em foco por outro igual, um pouco mais abaixo: o foco segue o botão
        await page.evaluate(nav.call(nav.pageKeep));
        await monta(`it('email2', 100, 100, 200, 40, 'input') + '<div id="bs"><button id="ir" style="position:absolute;left:100px;top:160px;width:200px;height:40px">Continuar</button></div>'`);
        r = await seq('botão trocado', [['down', 'email2'], ['down', 'ir']]); if (r) return r;
        await page.waitForTimeout(450);
        await page.evaluate(`document.getElementById('bs').innerHTML = '<button id="ir2" style="position:absolute;left:100px;top:180px;width:200px;height:40px">Continuar</button>'`);
        if (!(await ate(page, `document.querySelector('[data-orbitals-focus]')?.id === 'ir2'`, 1500))) return 'botão trocado: o foco sumiu com o botão antigo';
        // o mesmo, trocado no instante em que o foco sai do campo (é o que a Netflix faz)
        await monta(`it('email3', 100, 100, 200, 40, 'input') + '<div id="bs"><button id="ir" style="position:absolute;left:100px;top:160px;width:200px;height:40px">Continuar</button></div>'`,
          `document.getElementById('email3').addEventListener('blur', () => { document.getElementById('bs').innerHTML = '<button id="ir3" style="position:absolute;left:100px;top:180px;width:200px;height:40px">Continuar</button>'; }, { once: true });`);
        r = await seq('botão trocado na hora', [['down', 'email3']]); if (r) return r;
        await page.waitForTimeout(450); await page.evaluate(nav.call(nav.pageMove, 'down'));
        if (!(await ate(page, `document.querySelector('[data-orbitals-focus]')?.id === 'ir3'`, 1500))) return 'botão trocado na hora: o foco sumiu';
        await monta(`it('menu', 10, 10, 40, 40) + it('campo', 300, 200, 300, 40, 'input') + it('avancar', 300, 260, 300, 40)`, `document.getElementById('campo').focus();`);
        r = await seq('campo já em foco', [['down', 'avancar'], ['up', 'campo']]); if (r) return r;
        await monta(`it('saiba', 60, 150, 120, 40) + it('email', 400, 210, 300, 40, 'input') + it('rodape', 60, innerHeight + 120, 100, 20) + it('fone', 140, innerHeight + 95, 100, 20) + it('central', 320, innerHeight + 120, 100, 20)`);
        r = await seq('fora do prumo', [['down', 'saiba'], ['down', 'email'], ['down', 'central'], ['left', 'rodape'], ['right', 'central']]); if (r) return r;
        // login da Netflix: rodapé também na tela, e um campo de senha escondido numa caixa recolhida entre o e-mail e o botão
        await monta(`it('saiba', 60, 100, 120, 40) + it('email', 500, 200, 300, 40, 'input') + '<div style="position:absolute;left:500px;top:250px;width:300px;height:0;overflow:hidden"><input id="senha" style="display:block;width:300px;height:40px;margin-top:-10px"></div>' + it('continuar', 500, 270, 300, 40, 'button') + it('perguntas', 60, Math.max(420, innerHeight - 60), 120, 20)`);
        r = await seq('campo recolhido', [['down', 'saiba'], ['down', 'email'], ['down', 'continuar'], ['up', 'email'], ['down', 'continuar'], ['down', 'perguntas']]); if (r) return r;
        await monta(`Array.from({ length: 30 }, (_, n) => it('atras' + n, 600 + (n % 3) * 60, 160 + Math.floor(n / 3) * 45, 50, 35)).join('') + it('cartao', 340, 330, 220, 260) + '<div id="capa" style="position:fixed;inset:0;background:rgba(0,0,0,.8)">' + it('fechar', 660, 100, 40, 40, 'button') + it('instalar', 380, 380, 90, 40, 'button') + '</div>'`);
        r = await seq('aviso por cima', [['down', 'fechar'], ['down', 'instalar'], ['up', 'fechar']]); if (r) return r;
        return (await page.evaluate(`document.getElementById('e2ePagina').scrollTop`)) ? 'o que está atrás do aviso rolou' : '';
      } finally { await page.evaluate(`document.getElementById('e2ePagina')?.remove(); delete document.documentElement.dataset.orbitalsAt`); await limpar(page); }
    }
  }
];
