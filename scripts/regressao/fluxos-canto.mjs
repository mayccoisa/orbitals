// Vídeo no canto durante o jogo e tempo de uso dos Apps (docs/YOUTUBE-NO-CANTO-PLAN.md).
// A página é de verdade (WebContentsView, vídeo tocando), mas o endereço do YouTube responde com uma página local: o caso
// não abre a internet. O "jogo" é o emulador falso do fluxos-emuladores.mjs.
// O que NÃO prova: o YouTube e o Stremio reais, controle físico e jogo em tela cheia exclusiva.
import fs from 'node:fs';
import path from 'node:path';
import { ate, inicio, nav } from './fluxos.mjs';
import { FLUXOS_EMULADORES, aberturas, abrirPagina, abriuCom, configurar, emuladores } from './fluxos-emuladores.mjs';

const PRINTS = process.env.CANTO_PRINTS || '';
const salvar = (nome, buf) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); fs.writeFileSync(path.join(PRINTS, nome + '.png'), buf); } };
const print = async (page, nome) => { if (PRINTS) { await page.waitForTimeout(500); salvar(nome, await page.screenshot()); } };
const foco = `(e => e ? e.getAttribute('data-fx-id') || '' : '')(document.querySelector('.fkc .fx-focus'))`;
const PAGINA = `<!doctype html><meta charset="utf-8"><title>TV</title><style>html,body{margin:0;height:100%;background:#0f0f0f;color:#fff;font:600 4vw sans-serif}#l{display:grid;place-items:center;height:100%}video{position:fixed;inset:0;width:100%;height:100%;object-fit:cover}</style>
<div id="l">Lista de vídeos (teste)</div><canvas width="640" height="360" hidden></canvas><script>
addEventListener('keydown', e => { if (e.key !== 'Enter' || document.querySelector('video')) return;
  const c = document.querySelector('canvas'), x = c.getContext('2d'); let n = 0;
  setInterval(() => { n++; const g = x.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, '#7c2d12'); g.addColorStop(1, '#0e7490'); x.fillStyle = g; x.fillRect(0, 0, 640, 360); x.fillStyle = '#fff'; x.font = '600 44px sans-serif'; x.fillText('Vídeo de teste', 170, 170); x.fillRect(60, 300, (n * 4) % 520, 10); }, 33);
  const v = document.createElement('video'); v.muted = true; v.srcObject = c.captureStream(30); document.body.append(v); v.play(); location.hash = '#/watch?v=teste'; });
</script>`;

// a página do site e a janela em que ela está agora
const situacao = app => app.evaluate(async ({ BrowserWindow, webContents }) => {
  const wc = webContents.getAllWebContents().find(w => !w.isDestroyed() && /www\.youtube\.com/.test(w.getURL()));
  if (!wc) return null;
  const w = BrowserWindow.getAllWindows().find(x => x.contentView.children.some(c => c.webContents === wc));
  const v = await wc.executeJavaScript(`(v => v ? { t: v.currentTime, pausado: v.paused, volume: +v.volume.toFixed(2), largura: v.clientWidth } : null)(document.querySelector('video'))`);
  return { canto: !!w && !/index\.html/.test(w.webContents.getURL()), visivel: !!w && w.isVisible(), foco: !!w && w.isFocusable(), tam: w ? w.getContentSize() : null, cargas: global.__e2eCargas, video: v };
});
const guiaAberto = app => app.windows().find(w => /home\.html/.test(w.url()));
const TOCA = ['main/fork/web-corner', 'main/fork/web-apps', 'main/fork/web-page', 'main/fork/web-nav', 'main/fork/app-usage', 'main/fork/index', 'main/homemenu', 'renderer/home', 'renderer/fork/guide/corner', 'renderer/fork/theme/console-apps', 'renderer/fork/theme/apps-rules', 'renderer/fork/activity/'];

async function canto(page, { app, dados, sleep }) {
  const { eden } = emuladores(dados);
  const quando = async (f, ms = 6000) => { for (let i = 0; i < ms / 150; i++) { const s = await situacao(app); if (f(s)) return s; await sleep(150); } return null; };
  const aperta = async (k, ms = 200) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
  await configurar(page, eden, []);
  await app.evaluate(({ session }, html) => {
    global.__e2eCargas = 0;
    session.fromPartition('persist:orbitals-youtube').protocol.handle('https', () => { global.__e2eCargas++; return new Response(html, { headers: { 'content-type': 'text/html' } }); });
  }, PAGINA);
  try {
    await page.evaluate(`(() => { window.FORK_LUCKY_THEME && FORK_LUCKY_THEME.deactivate(); FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('home'); FORK_CONSOLE.openApps(); })()`);
    for (let i = 0; i < 6 && !(await ate(page, `!!document.querySelector('.fkap-tile')`, 700)); i++) await aperta('Escape', 450);
    for (let i = 0; i < 14 && (await page.evaluate(foco)) !== 'app-youtube'; i++) await aperta('ArrowLeft');
    await aperta('Enter');
    if (!(await quando(s => s && !s.canto && s.visivel))) return 'a página não abriu';
    await page.waitForTimeout(700);
    // sem vídeo: o Y explica, e a página volta depois
    await aperta('y', 500);
    if (!(await page.evaluate(`(document.querySelector('.fkcf-pick') || {}).innerText?.includes('Nenhum vídeo aberto')`))) return 'Y sem vídeo não explicou o que fazer';
    await aperta('Escape', 700);
    await aperta('Enter', 900);
    let s = await quando(x => x && x.video && x.video.t > 0.3); if (!s) return 'o vídeo de teste não começou';
    const antes = s.video.t;
    await aperta('y', 300);
    s = await quando(x => x && x.canto && x.visivel); if (!s) return 'Y não levou o vídeo para o canto';
    if (s.foco || s.cargas !== 1 || s.video.t < antes || s.video.pausado) return `o vídeo não passou inteiro para o canto: ${JSON.stringify(s)}`;
    if (!(s = await quando(x => x.video.volume === 0.5))) return 'o vídeo não ficou com o volume dele em 50%';
    if (Math.abs(s.tam[0] / s.tam[1] - 16 / 9) > 0.03 || Math.abs(s.video.largura - s.tam[0]) > 1) return `tamanho errado no canto: ${JSON.stringify(s)}`;
    if (await page.evaluate(`!!document.querySelector('.fkap-web')`)) return 'a tela do Orbitals não voltou';
    if ((await page.evaluate(foco)) !== 'app-youtube') return `o foco não voltou ao quadro: ${await page.evaluate(foco)}`;
    await print(page, '1-apps-com-video-no-canto');
    if (PRINTS) salvar('2-janela-do-canto', Buffer.from(await app.evaluate(async ({ webContents }) => (await webContents.getAllWebContents().find(w => /www\.youtube\.com/.test(w.getURL())).capturePage()).toPNG().toString('base64')), 'base64'));

    // jogo de verdade abrindo: o vídeo continua
    let m = await abrirPagina(page, true); if (m) return m;
    const n = aberturas(eden).length; s = await situacao(app);
    await page.locator('.fkg [data-play]').first().click();
    for (let i = 0; i < 60 && aberturas(eden).length === n; i++) await sleep(250);
    if (aberturas(eden).length === n) return 'o jogo de teste não abriu';
    await sleep(1200);
    const jogo = await situacao(app);
    if (!jogo || !jogo.canto || !jogo.visivel || jogo.video.t <= s.video.t || jogo.cargas !== 1) return `o vídeo parou quando o jogo abriu: ${JSON.stringify(jogo)}`;
    m = await abriuCom(page, eden, n); if (m) return m;
    if (!(await situacao(app))) return 'o vídeo fechou junto com o jogo';

    // Guia
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /index\.html/.test(w.webContents.getURL())).webContents.send('shelf:menuRequest'));
    let guia = null; for (let i = 0; i < 40 && !guia; i++) { guia = guiaAberto(app); if (!guia) await sleep(200); }
    if (!guia) return 'o Guia não abriu';
    const item = async texto => { // anda com a seta até a linha
      for (let i = 0; i < 24; i++) { if (await guia.evaluate(`!!document.querySelector('.g-item.sel')?.innerText.includes(${JSON.stringify(texto)})`)) return true; await guia.keyboard.press('ArrowDown'); await guia.waitForTimeout(90); }
      return false;
    };
    if (!(await ate(guia, `document.body.innerText.includes('Vídeo no canto')`, 5000))) return 'o Guia não mostra o Vídeo no canto';
    if (!(await item('Vídeo no canto'))) return 'a seta não chega no Vídeo no canto';
    await print(guia, '3-guia-inicio');
    await guia.keyboard.press('Enter');
    if (!(await ate(guia, `document.querySelector('#bladeTitle').textContent === 'Vídeo no canto'`, 3000))) return 'a tela do vídeo não abriu no Guia';
    await print(guia, '4-guia-video');
    if (!(await item('Volume do vídeo'))) return 'sem a barra de volume';
    for (let i = 0; i < 2; i++) { await guia.keyboard.press('ArrowLeft'); await guia.waitForTimeout(150); }
    if (!(await quando(x => x.video.volume === 0.4))) return `a seta não baixou o volume do vídeo: ${JSON.stringify(await situacao(app))}`;
    await item('Tamanho'); await guia.keyboard.press('Enter');
    if (!(await quando(x => x.tam[0] > s.tam[0] * 1.2))) return 'Tamanho não aumentou o vídeo';
    await item('Esconder'); await guia.keyboard.press('Enter');
    if (!(await quando(x => !x.visivel && x.video.pausado))) return 'Esconder não escondeu e pausou';
    if (!(await ate(guia, `document.body.innerText.includes('Mostrar vídeo')`, 3000)) || !(await guia.evaluate(`document.querySelector('.g-item.sel')?.innerText.includes('Mostrar vídeo')`))) return 'depois de Esconder, a seleção não ficou em Mostrar';
    await guia.keyboard.press('Enter');
    if (!(await quando(x => x.visivel && !x.video.pausado))) return 'Mostrar não voltou a tocar';
    await guia.keyboard.press('Escape'); await guia.waitForTimeout(400); await guia.keyboard.press('Escape');
    if (!(await ate(page, `!BS_FORK_BRIDGE.isGuideBlocked()`, 4000))) return 'B não fechou o Guia';

    // reabrir o app traz o vídeo de volta para a tela cheia
    await page.waitForTimeout(500);
    await page.evaluate(`FORK_CONSOLE.openApps({ app: 'youtube' })`);
    s = await quando(x => x && !x.canto && x.visivel); if (!s) return 'reabrir o YouTube não trouxe o vídeo de volta';
    if (s.cargas !== 1 || s.video.pausado || s.video.volume !== 1) return `o vídeo não voltou como estava: ${JSON.stringify(s)}`;
    await page.waitForTimeout(500); await aperta('v', 600);
    if (await situacao(app)) return 'View não fechou o vídeo';

    // o tempo aparece em Atividade, fora das horas de jogo
    const uso = await page.evaluate(`boxshelf.fork.activityApps()`);
    if (!uso.apps.length || uso.apps[0].id !== 'youtube' || uso.apps[0].totalSec < 10) return `o tempo do YouTube não foi contado: ${JSON.stringify(uso)}`;
    if (JSON.stringify(await page.evaluate(`boxshelf.fork.activitySummary()`)).toLowerCase().includes('youtube')) return 'o YouTube entrou nas horas de jogo';
    await page.evaluate(`(FORK_CONSOLE.goSection('profile'), FORK_CONSOLE.setTab ? FORK_CONSOLE.setTab('activity') : 0)`);
    for (let i = 0; i < 8 && !(await ate(page, `!!document.querySelector('[data-app-use="youtube"]')`, 900)); i++) await page.evaluate(`document.querySelector('[data-ptab="activity"], [data-tab="activity"]')?.click()`);
    return conferirBloco(page, '5-atividade-console');
  } finally {
    await app.evaluate(({ session }) => { try { session.fromPartition('persist:orbitals-youtube').protocol.unhandle('https'); } catch (e) { console.warn(e.message); } });
  }
}
/** O bloco Apps aparece inteiro, com o ícone no tamanho certo e o texto legível. */
async function conferirBloco(page, nome) {
  if (!(await ate(page, `!!document.querySelector('[data-app-use="youtube"]')`, 8000))) return 'o bloco Apps não apareceu em Atividade';
  await page.evaluate(`document.querySelector('.fk-apps-use').scrollIntoView({ block: 'center' })`);
  await print(page, nome);
  const v = await page.evaluate(`(() => { const l = document.querySelector('[data-app-use="youtube"]'), r = l.getBoundingClientRect(), i = l.querySelector('svg').getBoundingClientRect(), n = l.querySelector('.fk-apps-name'), b = l.querySelector('.fk-apps-bar').getBoundingClientRect();
    return { nome: n.innerText.split('\\n')[0], tempo: l.querySelector('.fk-apps-time').innerText, ico: Math.round(i.width), fora: r.left < 0 || r.right > innerWidth, cor: getComputedStyle(n).color, barra: Math.round(b.width), corta: n.scrollWidth > n.clientWidth + 1 }; })()`);
  return v.nome === 'YouTube' && /\d/.test(v.tempo) && v.ico >= 16 && v.ico <= 28 && !v.fora && !v.corta && v.barra > 100 && v.cor === 'rgb(248, 250, 252)' ? '' : `bloco Apps errado: ${JSON.stringify(v)}`;
}
async function atividadeDesktop(page, { app }) {
  await app.evaluate(() => {
    const ind = Object.values(global.__e2eCache).find(m => /app-usage\.js$/.test(m.id));
    if (!ind) throw new Error('app-usage não carregou');
  });
  const id = 'youtube';
  await app.evaluate(({ ipcMain }, id) => { ipcMain.removeHandler('fork:activity:apps'); ipcMain.handle('fork:activity:apps', () => ({ ok: true, data: { totalSec: 9000, apps: [{ id, totalSec: 7500, recentSec: 4200 }, { id: 'stremio', totalSec: 1500, recentSec: 1500 }] } })); }, id);
  const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'activity')); if (m) return m;
  return conferirBloco(page, '6-atividade-desktop');
}

export const FLUXOS_CANTO = FLUXOS_EMULADORES.length ? [
  { id: 'fluxo-console-video-canto', tema: 'console', toca: TOCA, descricao: 'Console: Y leva o vídeo aberto para o canto sem recarregar, ele continua quando o jogo abre, o Guia controla e reabrir o app volta à tela cheia; o tempo aparece em Atividade', rodar: canto },
  { id: 'fluxo-desk-apps-uso', tema: 'padrao', toca: ['renderer/fork/activity/', 'main/fork/app-usage'], descricao: 'Desktop: Atividade mostra o tempo de cada app num bloco separado', rodar: atividadeDesktop }
] : [];
