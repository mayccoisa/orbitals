// Recomps na aba Downloads (docs/DOWNLOADS-RECOMPS-PLAN.md): a mesma lista da Steam. O motor é testado em
// tests/fork/recomp-*.test.js; aqui as respostas são mandadas pelos canais de verdade e o caso mede a tela.
import path from 'node:path';
import { ate, inicio } from './fluxos.mjs';

const P = [
  { id: 'rl-e2e-a', title: 'Mario Kart Wii Recomp E2E', version: '0.4.1', latest: 'v0.5.0', manual: false, compiles: true, missing: '' },
  { id: 'rm-e2e-b', title: 'Donkey Kong Country Returns com um nome comprido de propósito E2E', version: '1.0', latest: '1.2', manual: true, compiles: false, missing: '' }
];
const ST = { running: false, held: false, phase: 'idle', current: null, pct: 0, waiting: [], finished: [], bytesDone: 0, bytesTotal: 0, bytesPerSec: 0 };
const atual = { id: P[0].id, title: P[0].title }, espera = { id: P[1].id, title: P[1].title };
const steam = det => ({ steamDetected: det, librariesCount: 1, active: [], queued: [], paused: [], finished: [], totalAttention: det ? 1 : 0, badgesByGameId: {}, notInstalled: [], config: {}, speed: { mbps: 0, mbPerSec: 0 },
  updates: det ? [{ gameId: 'steam-99990301', appid: '99990301', title: 'Jogo da Steam E2E', coverUrl: '', state: 'update_required', bytesToDownload: 3e9, sizeOnDisk: 9e9 }] : [] });
const LER = `[...document.querySelectorAll('.fkdl-row')].map(r => { let s = r; while (s && !s.matches('.fkdl-sec-head')) s = s.previousElementSibling; const q = c => (r.querySelector(c) || { innerText: '' }).innerText;
  return { id: r.dataset.dlRow, s: s ? s.querySelector('h2').innerText : '', de: q('.fkdl-src'), m: q('.fkdl-meta'), b: [...r.querySelectorAll('.fkc-btn')].map(x => x.innerText).join() }; })`;
const CORTADO = `[...document.querySelectorAll('.fkdl-row')].flatMap(r => { const c = r.getBoundingClientRect(); return [...r.querySelectorAll('.fkdl-meta, .fkdl-src, .fkdl-pct, .fkc-btn')].filter(e => { const x = e.getBoundingClientRect(); return e.innerText && (x.right > c.right + 1 || x.left < c.left - 1 || e.scrollWidth > e.clientWidth + 1); }).map(e => e.innerText); })`;

async function lista(page, h, tema) {
  await h.app.evaluate(({ ipcMain, BrowserWindow }, v) => {
    const m = ipcMain._invokeHandlers, g = global.__e2eRcDl = { antes: {}, pedidos: [], ...v }, ok = data => ({ ok: true, data });
    const troca = (k, fn) => { g.antes[k] = m.get(k); m.set(k, async (_e, o) => fn(o)); };
    troca('fork:steamDownloads:state', () => ok(g.steam));
    troca('fork:recomp:downloads', () => ok({ pending: g.pending, status: g.st }));
    for (const k of ['updateOne', 'updateAll', 'updateCancel', 'rebuild']) troca('fork:recomp:' + k, o => { g.pedidos.push(k + ':' + ((o && o.id) || '')); return ok({ ok: true }); });
    // a leitura de verdade da Steam manda estado pela mesma porta: durante o caso, só passa o daqui
    for (const w of BrowserWindow.getAllWindows()) { const c = w.webContents, f = c.send; c.__e2eSend = f; c.send = function (canal, ...a) { return canal === 'fork:steamDownloadsChanged' ? undefined : f.call(c, canal, ...a); }; }
  }, { steam: steam(true), pending: P, st: ST });
  const anda = (st, pending) => h.app.evaluate(({ BrowserWindow }, x) => { const g = global.__e2eRcDl; g.st = x.st; if (x.pending) g.pending = x.pending; for (const w of BrowserWindow.getAllWindows()) w.webContents.send('fork:recomp:updateProgress', x.st); }, { st: { ...ST, ...st }, pending });
  const pedidos = () => h.app.evaluate(() => global.__e2eRcDl.pedidos.join(' '));
  const linha = async (id, secao, texto) => (await ate(page, `(x => !!x && x.s.startsWith(${JSON.stringify(secao)}) && (x.m + '|' + x.b).includes(${JSON.stringify(texto)}))((${LER}).find(x => x.id === ${JSON.stringify(id)}))`, 5000)) ? null
    : `${id} devia estar em "${secao}" com "${texto}": ${JSON.stringify(await page.evaluate(LER))}`;
  const print = async nome => { if (h.telas) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(h.telas, `downloads-recomps-${tema}-${nome}.png`) }); } };
  const clica = async sel => { if (!(await ate(page, `!!document.querySelector('${sel}')`, 4000))) return false; await page.evaluate(`document.querySelector('${sel}').click()`); return true; };
  try {
    if (tema !== 'console') { const m = await inicio(page, 'recomp-hub'); if (m) return m; }
    if (!(await ate(page, `!!(window.FORK_STEAM_DOWNLOADS && FORK_STEAM_DOWNLOADS.openPage)`, 8000))) return 'a tela de Downloads não carregou';
    await page.waitForTimeout(1500);
    await page.evaluate(`FORK_STEAM_DOWNLOADS.openPage({ tab: 'queue' })`);
    await ate(page, `!!window.FORK_RECOMP_DOWNLOADS`, 5000);
    await page.evaluate(`Promise.all([FORK_STEAM_DOWNLOADS.refresh(true), FORK_RECOMP_DOWNLOADS.refresh()])`);
    let m = (await linha(P[0].id, 'Atualizações pendentes · 3', '0.4.1 → v0.5.0 · compila depois de baixar')) || (await linha(P[1].id, 'Atualizações pendentes · 3', 'já baixada')) || (await linha('99990301', 'Atualizações pendentes · 3', 'para baixar'));
    if (m) return m;
    const de = await page.evaluate(`(${LER}).map(x => x.de).join()`);
    if (de !== 'Steam,Recompilação,Recompilação') return 'etiquetas de origem: ' + de;
    await print('pendentes');
    if (!(await clica('[data-rcdl="update"][data-id="rl-e2e-a"]')) || !(await clica('[data-rcdl="all"]'))) return 'faltou Atualizar ou Atualizar todas';
    await page.waitForTimeout(300);
    if ((await pedidos()) !== 'updateOne:rl-e2e-a updateAll:') return 'pedidos errados: ' + (await pedidos());
    // baixando, com o segundo na fila; o número muda sem redesenhar a linha
    const baixando = { running: true, phase: 'downloading', current: atual, waiting: [espera], pct: 42, bytesDone: 440401920, bytesTotal: 1048576000, bytesPerSec: 25 * 1048576 };
    await anda(baixando);
    m = (await linha(P[0].id, 'Baixando agora · 1', 'Baixando · 42% · 420 MB / 1000 MB · 25.0 MB/s')) || (await linha(P[1].id, 'Na fila para baixar · 1', 'Tirar da fila'));
    if (m) return m;
    await page.evaluate(`document.querySelector('[data-dl-row="rl-e2e-a"]').__mesma = 1`);
    await anda({ ...baixando, pct: 43 });
    if ((m = await linha(P[0].id, 'Baixando agora', '43%'))) return m;
    if (!(await page.evaluate(`!!document.querySelector('[data-dl-row="rl-e2e-a"]').__mesma`))) return 'a linha foi redesenhada a cada andamento';
    for (const [w, a] of [[1280, 720], [1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: a }); await page.waitForTimeout(300);
      const ruim = await page.evaluate(CORTADO);
      if (ruim.length) return `texto cortado em ${w}x${a}: ${ruim.join(' | ')}`;
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await print('baixando');
    await anda({ running: true, phase: 'compiling', current: atual, waiting: [espera], pct: 61 });
    if ((m = await linha(P[0].id, 'Baixando agora', 'Compilando · 61%'))) return m;
    await clica('[data-rcdl="cancel"][data-id="rl-e2e-a"]');
    if (!(await ate(page, `document.querySelector('[data-dl-row="rl-e2e-a"]').innerText.includes('Cancelando…')`, 3000))) return 'Cancelar não avisou que está cancelando';
    if (!(await pedidos()).endsWith('updateCancel:rl-e2e-a')) return 'cancelar parou a fila inteira: ' + (await pedidos());
    // jogo aberto: o primeiro terminou por trás e o segundo espera
    const feito = { id: P[0].id, title: P[0].title, ok: true, version: 'v0.5.0', compiled: true, rebuilt: false, note: '' };
    await anda({ running: true, held: true, phase: 'waiting', waiting: [espera], finished: [feito] }, [P[1]]);
    m = (await linha(P[0].id, 'Terminados agora · 1', 'Atualizado e compilado (v0.5.0)')) || (await linha(P[1].id, 'Na fila para baixar', 'Espera o jogo aberto fechar'));
    if (m) return m;
    await print('espera-jogo');
    // deu errado: continua pendente, com o motivo e Tentar de novo
    await anda({ phase: 'error', finished: [{ id: P[1].id, title: P[1].title, ok: false, error: 'Pouco espaço livre no disco.' }, feito] });
    m = (await linha(P[1].id, 'Atualizações pendentes', 'Não deu certo: Pouco espaço livre no disco.')) || (await linha(P[1].id, 'Atualizações pendentes', 'Tentar de novo'));
    if (m) return m;
    // sem a Steam no PC, os recomps continuam aparecendo
    await h.app.evaluate((_e, s) => { global.__e2eRcDl.steam = s; }, steam(false));
    await page.evaluate(`FORK_STEAM_DOWNLOADS.refresh(true)`);
    if ((m = await linha(P[1].id, 'Atualizações pendentes · 1', 'Tentar de novo'))) return 'sem Steam: ' + m;
    await anda({}, []);
    return (await ate(page, `!document.querySelector('.fkdl-row') && !!document.querySelector('[data-dl-refresh]')`, 5000)) ? null : 'a lista não ficou vazia';
  } finally {
    await h.app.evaluate(({ ipcMain, BrowserWindow }) => {
      const m = ipcMain._invokeHandlers, g = global.__e2eRcDl;
      if (g) for (const k of Object.keys(g.antes)) m.set(k, g.antes[k]);
      delete global.__e2eRcDl;
      for (const w of BrowserWindow.getAllWindows()) if (w.webContents.__e2eSend) { w.webContents.send = w.webContents.__e2eSend; delete w.webContents.__e2eSend; }
    }).catch(() => {});
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.evaluate(`(async () => { if (window.FORK_RECOMP_DOWNLOADS) await FORK_RECOMP_DOWNLOADS.refresh(); await FORK_STEAM_DOWNLOADS.refresh(true); if (window.FORK_MODAL) FORK_MODAL.closeAll(); })()`).catch(() => {});
  }
}

export const FLUXOS_RECOMP_DOWNLOADS = ['console', 'padrao'].map(tema => ({
  id: (tema === 'console' ? 'fluxo-con' : 'fluxo-desk') + '-recomp-downloads', tema,
  toca: ['renderer/fork/downloads/', 'main/fork/recomp-updater'],
  descricao: 'Recomps na aba Downloads: na mesma lista da Steam, com origem, fila, andamento, cancelar por jogo, espera do jogo aberto e sem a Steam no PC',
  rodar: (page, h) => lista(page, h, tema)
}));
