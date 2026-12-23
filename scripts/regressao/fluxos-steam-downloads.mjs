// Estados dos downloads da Steam (23/12/2026): pausado aparecia como "Baixando" e jogo na fila sumia. Aponta o app para uma
// pasta falsa da Steam (appmanifest + content_log no formato real) e confere o que a tela mostra. Não fala com a Steam.
import fs from 'node:fs';
import path from 'node:path';
import { ate, inicio } from './fluxos.mjs';

const hora = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `[${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}]`; };
const JOGOS = [
  [99990101, 'Baixando E2E', 1042, 3e9, 1e10], [99990102, 'Sem Espaço E2E', 518, 2e9, 8e9],
  [99990103, 'Na Fila E2E', 14, 0, 5e9], [99990104, 'Agendado E2E', 6, 0, 2e9]
];
const LOG = [
  'AppID 99990102 state changed : Update Required,Fully Installed,Update Queued, (Not enough disk space)',
  'AppID 99990102 state changed : Update Required,Fully Installed,Update Paused,',
  'AppID 99990103 state changed : Update Required,Fully Installed,Update Queued,',
  'AppID 99990101 state changed : Update Required,Update Queued,Update Running,Update Started,',
  'AppID 99990101 App update changed : Running Update,Downloading,Staging,',
  'Current download rate: 240.000 Mbps'
];
const SUSPENSO = ['AppID 99990101 App update changed : None', 'AppID 99990101 state changed : Update Required,Update Queued,Update Started, (Suspended)'];

const LER = `(() => { const o = {}; let s = ''; for (const e of document.querySelectorAll('.fkdl-sec-head, .fkdl-row')) { if (e.matches('.fkdl-sec-head')) { s = e.querySelector('h2').innerText.split(' · ')[0]; continue; }
  const m = e.querySelector('.fkdl-meta'), r = m.getBoundingClientRect(); o[e.querySelector('.fkdl-title').innerText] = { s, m: m.innerText, visivel: r.width > 0 && r.height > 0 && m.scrollWidth <= m.clientWidth + 1 }; } return o; })()`;

async function estados(page, h, tema) {
  const raiz = path.join(h.dados, 'steam-falsa-' + tema), apps = path.join(raiz, 'steamapps'), log = path.join(raiz, 'logs', 'content_log.txt');
  fs.mkdirSync(apps, { recursive: true }); fs.mkdirSync(path.dirname(log), { recursive: true });
  for (const [id, nome, f, b, t] of JOGOS) fs.writeFileSync(path.join(apps, `appmanifest_${id}.acf`), `"AppState"\n{\n\t"appid"\t\t"${id}"\n\t"name"\t\t"${nome}"\n\t"StateFlags"\t\t"${f}"\n\t"installdir"\t\t"${id}"\n\t"SizeOnDisk"\t\t"9000000000"\n\t"BytesToDownload"\t\t"${t}"\n\t"BytesDownloaded"\t\t"${b}"\n}\n`);
  fs.writeFileSync(log, LOG.map(l => `${hora()} ${l}\r\n`).join(''));
  const antes = await page.evaluate(`boxshelf.getConfig().then(r => r.config.steam || null)`);
  const apontar = s => page.evaluate(`boxshelf.getConfig().then(r => boxshelf.saveConfig({ ...r.config, steam: ${JSON.stringify(s)} }))`);
  try {
    await apontar({ ...(antes || {}), enabled: true, path: raiz });
    if (tema !== 'console') { const m = await inicio(page, 'recomp-hub'); if (m) return m; }
    if (!(await ate(page, `!!(window.FORK_STEAM_DOWNLOADS && FORK_STEAM_DOWNLOADS.openPage)`, 8000))) return 'a tela de Downloads não carregou';
    await page.waitForTimeout(1500); // salvar a configuração revarre a Biblioteca, e no Console a varredura fecha Downloads
    await page.evaluate(`FORK_STEAM_DOWNLOADS.openPage({ tab: 'queue' })`);
    const espera = async (jogo, secao, texto) => (await ate(page, `(x => !!x && x.s === ${JSON.stringify(secao)} && x.m.includes(${JSON.stringify(texto)}) && x.visivel)((${LER})[${JSON.stringify(jogo)}])`, 8000)) ? null
      : `${jogo} devia estar em "${secao}" com "${texto}": ${JSON.stringify(await page.evaluate(LER))}`;
    const m = (await espera('Baixando E2E', 'Baixando agora', 'Baixando · 30%')) || (await espera('Sem Espaço E2E', 'Pausados', 'Pausado: sem espaço no disco · 25%'))
      || (await espera('Na Fila E2E', 'Na fila para baixar', 'Na fila para baixar · 0%')) || (await espera('Agendado E2E', 'Atualizações pendentes', 'Atualização disponível'));
    if (h.telas) for (const parte of ['topo', 'fim']) {
      if (parte === 'fim') await page.evaluate(`document.querySelector('[data-dl-row="99990104"]').scrollIntoView({ block: 'end' })`);
      await page.waitForTimeout(400); await page.screenshot({ path: path.join(h.telas, `downloads-estados-${tema}-${parte}.png`) });
    }
    if (m) return m;
    const vel = await page.evaluate(`document.querySelector('[data-dl-speed]').innerText`);
    if (!vel.startsWith('30 MB/s')) return 'velocidade errada: ' + vel;
    // a Steam interrompe: só o log muda, e a tela acompanha sozinha
    fs.appendFileSync(log, SUSPENSO.map(l => `${hora()} ${l}\r\n`).join(''));
    return await espera('Baixando E2E', 'Na fila para baixar', 'Na fila para baixar · 30%');
  } finally {
    await apontar(antes || { enabled: false, path: '' }).catch(() => {});
    fs.rmSync(raiz, { recursive: true, force: true });
  }
}

// Ao vivo (docs/DOWNLOADS-AO-VIVO-PLAN.md): o arquivo da Steam fica parado em 0% e a leitura ao vivo é mandada pelo canal
// de verdade do processo principal. Mede a linha nova, o aviso de espaço, o terminado com Jogar e o interruptor.
const BASE = { gameId: 'steam-99990201', appid: '99990201', coverUrl: '', fallbackCoverUrl: '', libraryPath: 'D:\\Steam', sizeOnDisk: 32e9, reason: '' };
const VIVO = {
  active: [{ ...BASE, title: 'Ao Vivo E2E', state: 'downloading', progressPct: 47, liveDone: 15e9, liveTotal: 32e9, bytesPerSec: 106 * 1048576, etaSec: 190, drive: 'D:', freeBytes: 210e9 }],
  queued: [], updates: [], paused: [{ ...BASE, appid: '99990202', gameId: 'steam-99990202', title: 'Sem Espaço Vivo E2E', state: 'paused', reason: 'disco', progressPct: 25, bytesDownloaded: 2e9, bytesToDownload: 8e9, drive: 'J:', freeBytes: 3e8 }],
  finished: [{ ...BASE, appid: '99990203', gameId: 'steam-99990203', title: 'Terminado E2E', at: 1 }],
  speed: { mbPerSec: 106, mbps: 889 }, totalAttention: 2, badgesByGameId: {}, steamDetected: true, librariesCount: 1, notInstalled: [], config: {}
};

async function aoVivo(page, h, tema) {
  // a tela pergunta o estado ao abrir: durante o caso, quem responde é este
  await h.app.evaluate(({ ipcMain }, v) => { const m = ipcMain._invokeHandlers, k = 'fork:steamDownloads:state'; global.__e2eDl = { v, antes: m.get(k) }; m.set(k, async () => { const x = global.__e2eDl.v; return { ok: true, data: x }; }); }, VIVO);
  // a leitura de verdade também manda estado pela mesma porta: enquanto o caso roda, só passa o que ele manda
  await h.app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) { const c = w.webContents, f = c.send; c.__e2eSend = f; c.send = function (canal, v) { if (canal === 'fork:steamDownloadsChanged' && !(v && v.__e2e)) return; return f.apply(c, arguments); }; } });
  try {
    if (tema !== 'console') { const m = await inicio(page, 'recomp-hub'); if (m) return m; }
    if (!(await ate(page, `!!(window.FORK_STEAM_DOWNLOADS && FORK_STEAM_DOWNLOADS.openPage)`, 8000))) return 'a tela de Downloads não carregou';
    await page.waitForTimeout(1500); // a releitura da Biblioteca do caso anterior fecha Downloads no Console
    await page.evaluate(`FORK_STEAM_DOWNLOADS.openPage({ tab: 'queue' })`);
    const linha = id => `(document.querySelector('[data-dl-row="${id}"] [data-dl-live]') || { innerText: '' }).innerText`;
    if (!(await ate(page, `${linha(99990201)}.includes('106.0 MB/s · faltam 3 min · 195.6 GB livres em D:')`, 8000))) return 'linha ao vivo: ' + await page.evaluate(linha(99990201)) + ' | ' + await page.evaluate(`(document.querySelector('.fkdl-row') || document.body).innerText.slice(0, 300)`);
    if (!(await page.evaluate(`${linha(99990202)}.includes('livres em J:')`))) return 'o pausado não mostrou o espaço do disco';
    for (const [w, a] of [[1280, 720], [1366, 768]]) {
      await page.setViewportSize({ width: w, height: a }); await page.waitForTimeout(300);
      const ruim = await page.evaluate(`[...document.querySelectorAll('.fkdl-row')].flatMap(r => { const c = r.getBoundingClientRect(); return [...r.querySelectorAll('.fkdl-meta:not([hidden]), .fkc-btn, .fkdl-title')].filter(e => { const x = e.getBoundingClientRect(); return !x.width || x.left < c.left || x.right > c.right + 1 || x.bottom > c.bottom + 1 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.innerText); })`);
      if (ruim.length) return `texto cortado em ${w}x${a}: ${ruim.join(' | ')}`;
      if (h.telas && w === 1280) for (const parte of ['topo', 'fim']) {
        if (parte === 'fim') await page.evaluate(`document.querySelector('[data-dl-row="99990203"]').scrollIntoView({ block: 'end' })`);
        await page.waitForTimeout(300); await page.screenshot({ path: path.join(h.telas, `downloads-vivo-${tema}-${parte}.png`) });
      }
    }
    // atualização pelo canal: troca o texto sem redesenhar a linha (o foco do controle não pode cair)
    await page.evaluate(`document.querySelector('[data-dl-row="99990201"]').__mesma = 1`);
    const novo = { __e2e: true, ...VIVO, active: [{ ...VIVO.active[0], progressPct: 48, bytesPerSec: 90 * 1048576, etaSec: 30 }] };
    await h.app.evaluate(({ BrowserWindow }, v) => { global.__e2eDl.v = v; for (const w of BrowserWindow.getAllWindows()) w.webContents.send('fork:steamDownloadsChanged', v); }, novo);
    if (!(await ate(page, `${linha(99990201)}.includes('90.0 MB/s · falta menos de 1 min')`, 3000))) return 'não atualizou ao vivo: ' + await page.evaluate(linha(99990201));
    const jogar = await page.evaluate(`(b => b && { t: b.innerText, igual: Math.abs(b.getBoundingClientRect().height - document.querySelector('[data-dl-row="99990201"] .fkc-btn').getBoundingClientRect().height) <= 2 })(document.querySelector('[data-dl-play="99990203"]'))`);
    if (!jogar || jogar.t !== 'Jogar' || !jogar.igual) return 'o terminado não tem o botão Jogar: ' + JSON.stringify(jogar);
    if (!(await page.evaluate(`!!document.querySelector('[data-dl-row="99990201"]').__mesma`))) return 'a linha foi redesenhada a cada atualização';
    await page.evaluate(`document.querySelector('[data-dl-tab="config"]').click()`);
    if (!(await ate(page, `(() => { if (document.querySelector('[data-dl-awake][aria-checked="true"]')) return true; const b = document.querySelector('[data-dl-tab="config"]:not(.sel)'); if (b) b.click(); return false; })()`, 8000))) return 'faltou o interruptor de não dormir';
    await page.evaluate(`document.querySelector('[data-dl-awake]').click()`);
    if (!(await ate(page, `!!document.querySelector('[data-dl-awake][aria-checked="false"]')`, 3000))) return 'o interruptor não desligou';
    const salvo = JSON.parse(fs.readFileSync(path.join(h.dados, 'steam-downloads.json'), 'utf8'));
    return salvo.keepAwake === false ? null : 'a escolha de não dormir não foi salva';
  } finally {
    await h.app.evaluate(({ ipcMain }) => { const m = ipcMain._invokeHandlers, k = 'fork:steamDownloads:state'; if (global.__e2eDl) m.set(k, global.__e2eDl.antes); }).catch(() => {});
    await h.app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.webContents.__e2eSend) { w.webContents.send = w.webContents.__e2eSend; delete w.webContents.__e2eSend; } }).catch(() => {});
    await page.evaluate(`boxshelf.fork.steamDownloadsSetConfig({ keepAwake: true })`).catch(() => {});
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.evaluate(`window.FORK_MODAL && FORK_MODAL.closeAll()`).catch(() => {});
  }
}

const TOCA = ['main/fork/steam-downloads', 'main/fork/steam-content-log', 'main/fork/steam-live', 'renderer/fork/downloads/'];
export const FLUXOS_STEAM_DOWNLOADS = ['console', 'padrao'].flatMap(tema => {
  const pre = tema === 'console' ? 'fluxo-con' : 'fluxo-desk';
  return [
    { id: pre + '-steam-estados', tema, toca: TOCA, descricao: 'Downloads da Steam: baixando, pausado com motivo, na fila e agendado, cada um na sua seção', rodar: (page, h) => estados(page, h, tema) },
    { id: pre + '-steam-ao-vivo', tema, toca: TOCA, descricao: 'Downloads da Steam ao vivo: velocidade, tempo restante, espaço no disco, terminado com Jogar e PC acordado', rodar: (page, h) => aoVivo(page, h, tema) }
  ];
});
