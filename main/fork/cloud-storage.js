'use strict';
// [FORK] Tela Nuvem (docs/CONQUISTAS-NUVEM-PLAN.md, fatia 3): o que a conta guarda, mods e saves, só para consulta.
// Nada aqui baixa, envia ou apaga. A resposta do servidor é entrada de fora: sai daqui conferida e com teto.
const { t } = require('./i18n');
const { titleKey } = require('./util/game-identity');

const MODS_API = '/api/device/mods';
const SAVES_API = '/api/device/cofre';
const MAX_ITEMS = 12000;
const MEMORY_CARD = '_MemoryCard';

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const size = v => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
const when = v => { const ms = typeof v === 'number' ? v : Date.parse(text(v, 40)); return Number.isFinite(ms) && ms > 0 ? ms : 0; };
const list = v => (Array.isArray(v) ? v.slice(0, MAX_ITEMS).filter(x => x && typeof x === 'object') : []);

/** Mods da conta: um item por jogo, do envio mais recente para o mais antigo. */
function parseMods(raw) {
  const items = list(raw && raw.jogos).map(j => {
    const title = text(j.titulo, 300) || text(j.jogo, 96);
    return { key: titleKey(title) || title, title, mods: size(j.mods), bytes: size(j.bytes), at: when(j.enviadoEm), devices: [{ name: text(j.aparelhoNome, 100), bytes: size(j.bytes), at: when(j.enviadoEm) }] };
  }).filter(j => j.title).sort((a, b) => b.at - a.at);
  return { items, used: size(raw && raw.usados), limit: size(raw && raw.limiteTotal) };
}

/** Saves por jogo: a mesma pasta em dois aparelhos vira um jogo com dois aparelhos. */
function groupSaves(folders) {
  const games = new Map();
  for (const f of folders) {
    const title = f.folder === MEMORY_CARD ? 'Memory Card' : f.folder;
    const key = f.folder === MEMORY_CARD ? MEMORY_CARD : titleKey(title) || title;
    let g = games.get(key);
    if (!g) games.set(key, g = { key, title, memoryCard: f.folder === MEMORY_CARD, files: 0, bytes: 0, at: 0, devices: [] });
    g.files += f.files; g.bytes += f.bytes; g.at = Math.max(g.at, f.at);
    let d = g.devices.find(x => x.id === f.deviceId);
    if (!d) g.devices.push(d = { id: f.deviceId, name: f.device, here: f.here, files: 0, bytes: 0, at: 0 });
    d.files += f.files; d.bytes += f.bytes; d.at = Math.max(d.at, f.at);
  }
  const items = [...games.values()].sort((a, b) => b.at - a.at || a.title.localeCompare(b.title));
  for (const g of items) g.devices.sort((a, b) => b.at - a.at);
  return items;
}

const parseSaves = raw => list(raw && raw.itens).map(i => ({ folder: text(i.pasta, 255), deviceId: text(i.aparelhoId, 100), device: text(i.aparelhoNome, 100), here: i.esteAparelho === true, files: size(i.arquivos), bytes: size(i.bytes), at: when(i.atualizadoEm) })).filter(i => i.folder);

/** O que este aparelho já enviou, pelo registro do espelho: { "<Jogo>/<arquivo>": "<bytes>:<segundos>" }. */
function parseMirror(state, device) {
  const folders = new Map();
  for (const [rel, digest] of Object.entries(state && typeof state === 'object' ? state : {})) {
    const cut = rel.indexOf('/');
    const m = /^(\d{1,15}):(\d{1,12})$/.exec(String(digest));
    if (cut < 1 || !m) continue;
    const folder = text(rel.slice(0, cut), 255);
    let f = folders.get(folder);
    if (!f) folders.set(folder, f = { folder, deviceId: 'here', device, here: true, files: 0, bytes: 0, at: 0 });
    f.files++; f.bytes += Number(m[1]); f.at = Math.max(f.at, Number(m[2]) * 1000);
  }
  return [...folders.values()];
}

function createCloudStorage({ request, hasAccount, readMirror = async () => ({}), getDeviceName = () => '', log = () => {} }) {
  async function getJson(apiPath) {
    let res;
    try { res = await request(apiPath, { timeoutMs: 30000, maxBytes: 8 << 20 }); } catch (e) {
      log('[fork:cloud-storage]', apiPath, e.code || e.statusCode || '', e.message);
      throw new Error(typeof e.code === 'string' && e.code !== 'RESPONSE_TOO_LARGE' ? t('Sem conexão com a nuvem. Confira a internet e tente de novo.') : e.message);
    }
    if (res.status === 200) {
      try { return JSON.parse(res.body.toString('utf8')); } catch (e) { log('[fork:cloud-storage] bad answer:', apiPath, e.message); throw new Error(t('A nuvem está com problema agora. Tente de novo em alguns minutos.')); }
    }
    const error = new Error(res.status === 401 ? t('Este aparelho não está mais ligado à sua conta. Entre de novo no Orbitals Cloud, em Configurações, e tente outra vez.') : t('A nuvem está com problema agora. Tente de novo em alguns minutos.'));
    error.status = res.status;
    throw error;
  }

  async function mods() {
    try { return { ...parseMods(await getJson(MODS_API)), error: '' }; } catch (e) {
      // 402 e 403: a conta não tem mods na nuvem. Não é falha, é uma lista vazia.
      const off = e.status === 402 || e.status === 403;
      return { items: [], used: 0, limit: 0, error: off ? '' : e.message, unavailable: off };
    }
  }

  async function saves() {
    let folders;
    let onlyHere = false;
    let truncated = false;
    try {
      const raw = await getJson(SAVES_API);
      folders = parseSaves(raw);
      truncated = raw.truncado === true;
    } catch (e) {
      if (e.status !== 404) return { items: [], bytes: 0, error: e.message, onlyHere, truncated };
      onlyHere = true; // servidor sem a rota: mostra o que este aparelho enviou
      folders = parseMirror(await readMirror(), text(getDeviceName(), 100));
    }
    const items = groupSaves(folders);
    return { items, bytes: items.reduce((n, g) => n + g.bytes, 0), error: '', onlyHere, truncated };
  }

  let running = null;
  function get() {
    if (!hasAccount()) return Promise.resolve({ account: false });
    if (!running) running = Promise.all([mods(), saves()]).then(([m, s]) => ({ account: true, mods: m, saves: s })).finally(() => { running = null; });
    return running;
  }
  return { get };
}

module.exports = { createCloudStorage, parseMods, parseSaves, parseMirror, groupSaves };
