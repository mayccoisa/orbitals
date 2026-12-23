// Estados dos downloads da Steam (23/12/2026): pausado aparecia como "Baixando" e jogo na fila sumia. Aponta o app para uma
// pasta falsa da Steam (appmanifest + content_log no formato real) e confere o que a tela mostra. Não fala com a Steam.
import fs from 'node:fs';
import path from 'node:path';
import { ate, inicio } from './fluxos.mjs';

const hora = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `[${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}]`; };
const JOGOS = [
  [990101, 'Baixando E2E', 1042, 3e9, 1e10], [990102, 'Sem Espaço E2E', 518, 2e9, 8e9],
  [990103, 'Na Fila E2E', 14, 0, 5e9], [990104, 'Agendado E2E', 6, 0, 2e9]
];
const LOG = [
  'AppID 990102 state changed : Update Required,Fully Installed,Update Queued, (Not enough disk space)',
  'AppID 990102 state changed : Update Required,Fully Installed,Update Paused,',
  'AppID 990103 state changed : Update Required,Fully Installed,Update Queued,',
  'AppID 990101 state changed : Update Required,Update Queued,Update Running,Update Started,',
  'AppID 990101 App update changed : Running Update,Downloading,Staging,',
  'Current download rate: 240.000 Mbps'
];
const SUSPENSO = ['AppID 990101 App update changed : None', 'AppID 990101 state changed : Update Required,Update Queued,Update Started, (Suspended)'];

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
      if (parte === 'fim') await page.evaluate(`document.querySelector('[data-dl-row="990104"]').scrollIntoView({ block: 'end' })`);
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

const TOCA = ['main/fork/steam-downloads', 'main/fork/steam-content-log', 'renderer/fork/downloads/'];
export const FLUXOS_STEAM_DOWNLOADS = ['console', 'padrao'].map(tema => ({
  id: tema === 'console' ? 'fluxo-con-steam-estados' : 'fluxo-desk-steam-estados', tema, toca: TOCA,
  descricao: 'Downloads da Steam: baixando, pausado com motivo, na fila e agendado, cada um na sua seção',
  rodar: (page, h) => estados(page, h, tema)
}));
