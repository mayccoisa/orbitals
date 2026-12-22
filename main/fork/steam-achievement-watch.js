'use strict';
// [FORK] Conquistas da Steam em tempo real. Comportamento estudado no Steam Achievement Notifier (sem copiar código:
// o repositório não declara licença): olhar só a data do arquivo de estatísticas da Steam, várias vezes por segundo,
// e ler o conteúdo apenas quando ela muda. Uma consulta de data é barata; o worker só sobe quando há o que ler.
const path = require('path');
const fsp = require('fs/promises');
const fsx = require('./util/fsx');

const WATCH_MS = 250;
const RETRY_MS = 1000;

function statsFiles(root, accountId, appId) {
  if (!root || !/^\d{1,10}$/.test(String(appId || ''))) return null;
  const dir = path.join(root, 'appcache', 'stats');
  return {
    schema: path.join(dir, `UserGameStatsSchema_${appId}.bin`),
    stats: /^\d{1,10}$/.test(String(accountId || '')) ? path.join(dir, `UserGameStats_${accountId}_${appId}.bin`) : ''
  };
}

// getFile() diz qual arquivo vigiar agora ('' para nenhum). onChange(file) lê o arquivo e devolve true quando a leitura
// valeu; em falha (a Steam ainda escrevendo) a data não é aceita e a leitura se repete em seguida.
function createFileWatcher({ getFile, onChange, everyMs = WATCH_MS, retryMs = RETRY_MS, log = () => {} }) {
  let timer = null, running = false, busy = null, seen = '';
  async function look() {
    const file = getFile();
    if (!file) return true;
    const st = await fsx.statOrNull(file);
    if (!st) return true;
    const stamp = `${file}|${st.mtimeMs}|${st.size}`;
    if (stamp === seen) return true;
    if (await onChange(file) !== true) return false;
    seen = stamp; // a data de antes da leitura: se o arquivo mudou no meio, a próxima volta lê de novo
    return true;
  }
  function check() {
    if (!busy) busy = look().catch(error => { log('[fork:steam-achievement-watch]', error.message); return false; }).finally(() => { busy = null; });
    return busy;
  }
  function schedule(ms) {
    timer = setTimeout(async () => { const ok = await check(); if (running) schedule(ok ? everyMs : retryMs); }, ms);
    if (timer.unref) timer.unref();
  }
  return {
    check,
    start() { if (!running) { running = true; schedule(everyMs); } },
    stop() { running = false; clearTimeout(timer); timer = null; }
  };
}

// Porcentagem global de cada conquista (API pública da Steam, sem chave). Só o número do jogo sai do computador.
async function fetchRarity(appId, fetchImpl) {
  if (typeof fetchImpl !== 'function' || !/^\d{1,10}$/.test(String(appId || ''))) return null;
  const res = await fetchImpl(`https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/?gameid=${appId}&format=json`, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const json = await res.json();
  const list = json && json.achievementpercentages && json.achievementpercentages.achievements;
  if (!Array.isArray(list)) return null;
  const out = new Map();
  for (const item of list.slice(0, 20000)) {
    const percent = item && item.name ? parseFloat(item.percent) : NaN;
    if (Number.isFinite(percent)) out.set(String(item.name).toLowerCase(), Math.max(0, Math.min(100, percent)));
  }
  return out;
}

// Ícones no disco, baixados quando o jogo abre: o aviso já nasce com a imagem, sem esperar a rede.
// O segundo é o antigo: não tem os jogos novos (404 no Dressmaker, 22/12/2026).
const ICON_HOSTS = ['https://shared.fastly.steamstatic.com/community_assets', 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public'];
const ICON_MAX = 2 * 1024 * 1024;
const isImage = b => (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47);

function createIconCache({ dir, fetchImpl, log = () => {} }) {
  const once = fsx.singleFlight();
  let seq = 0;
  // só endereço de ícone da Steam vira arquivo; o nome sai do número do jogo e do hash, nunca do texto recebido
  function parse(url) {
    const m = /^https:\/\/[a-z0-9.-]+\.steamstatic\.com\/(?:[a-z_]+\/)+apps\/(\d{1,10})\/([a-f0-9]{8,64}\.(?:jpg|jpeg|png))$/i.exec(url || '');
    return m && { rel: `/images/apps/${m[1]}/${m[2]}`, file: path.join(dir, `steam-${m[1]}-${m[2].toLowerCase()}`) };
  }
  // endereço que a tela pode mostrar enquanto o arquivo não desceu, sempre no servidor que tem todos os jogos
  const online = url => { const p = parse(url); return p ? ICON_HOSTS[0] + p.rel : ''; };
  async function cached(url) { const p = parse(url); return p && await fsx.isFile(p.file) ? p.file : ''; }
  async function download(p) {
    if (await fsx.isFile(p.file)) return p.file;
    for (const host of ICON_HOSTS) {
      try {
        const res = await fetchImpl(host + p.rel, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) continue;
        const bytes = await fsx.readCapped(res, ICON_MAX);
        if (!bytes || !isImage(bytes)) continue;
        await fsp.mkdir(dir, { recursive: true });
        const tmp = `${p.file}.${process.pid}.${++seq}.tmp`;
        await fsp.writeFile(tmp, bytes);
        await fsp.rename(tmp, p.file);
        return p.file;
      } catch (error) { log('[fork:steam-achievement-watch] Icon:', error.message); }
    }
    return '';
  }
  async function get(url) {
    const p = typeof fetchImpl === 'function' && parse(url);
    return p ? once(p.file, () => download(p)) : '';
  }
  return { cached, get, online, preload: urls => fsx.mapLimit([...new Set(urls)], 5, get) };
}

module.exports = { createIconCache, createFileWatcher, fetchRarity, statsFiles, WATCH_MS };
