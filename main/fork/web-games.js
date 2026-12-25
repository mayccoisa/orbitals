'use strict';
// [FORK] Jogos Web (docs/PLATAFORMA-WEB-PLAN.md): a lista de jogos que rodam no navegador e a linha de comando que abre cada
// um. A janela do jogo é outro processo do Orbitals (web-game-host.js), então o resto do app a trata como um jogo de PC.
// O endereço pode ser um convite pessoal: nunca vai para o log nem para a linha de comando, que leva só o id.
const path = require('path');
const crypto = require('crypto');
const fsp = require('fs').promises;
const fsx = require('./util/fsx');

const FILE = 'fork-web-games.json', MAX = 200, MAX_URL = 2000;
const ID = /^web-[a-f0-9]{16}$/;
const PROFILE = /^[\w-]{1,40}$/;

/** Só https, sem usuário e senha no endereço. Sem o https:// na frente, completa. '' = não serve. */
function cleanUrl(text, { local = false } = {}) {
  const s = String(text || '').trim();
  if (!s || s.length > MAX_URL || /[\s\u0000-\u001f]/.test(s)) return '';
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) && !/^[^/:]+:\d+([/?#]|$)/.test(s) ? s : 'https://' + s);
    if (u.username || u.password) return '';
    if (local && u.protocol === 'http:' && u.hostname === '127.0.0.1') return u.href; // página de teste do roteiro
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : '';
  } catch { return ''; }
}

/** Nome provisório, só do endereço do site: "play.meu-jogo.com" vira "Meu Jogo". */
function nameFromUrl(url) {
  const parts = new URL(url).hostname.split('.').filter((p, i, all) => i >= all.length - 2 || !/^(www|play|app|game|games|beta|web)$/i.test(p));
  const base = (parts.length > 1 ? parts[parts.length - 2] : parts[0]) || 'web';
  const word = parts.length > 2 && /^(com|co|net|org|gov)$/i.test(base) ? parts[parts.length - 3] : base;
  return word.split(/[-_]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

const cleanTitle = v => String(v || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
function cleanGame(g, opts) {
  if (!g || !ID.test(g.id)) return null;
  const url = cleanUrl(g.url, opts);
  return url ? { id: g.id, title: cleanTitle(g.title) || nameFromUrl(url), url, addedAt: Number(g.addedAt) || 0 } : null;
}

function createWebGames({ dataDir, exe, exeArgs = [], profileId = () => '', local = false, readClipboard = () => '', log = () => {}, onChanged = () => {} }) {
  const file = path.join(dataDir, FILE), opts = { local };
  let games = [], saving = Promise.resolve(), unread = false;

  function load() { const run = saving.then(read); saving = run.catch(e => log('[fork:web-jogos] lista ilegível:', e.code || e.name)); return run; } // na fila: adicionar espera a leitura
  async function read() {
    const d = await fsx.readJson(file, null);
    const good = !!d && Array.isArray(d.games);
    // arquivo estragado: guarda uma cópia antes que a próxima gravação passe por cima dos endereços. Sem a cópia, não grava
    unread = !good && (await fsx.exists(file));
    if (unread) { const bad = `${file}.corrupt-${Date.now()}`; await fsp.rename(file, bad); unread = false; log('[fork:web-jogos] lista estragada guardada em', path.basename(bad)); }
    const seen = new Set();
    games = (good ? d.games : []).map(g => cleanGame(g, opts)).filter(g => g && !seen.has(g.id) && seen.add(g.id)).slice(0, MAX);
    return games.length;
  }
  // a memória só muda depois que o disco aceitou: um erro ao gravar não deixa um jogo que some na próxima abertura
  function commit(next) {
    const run = saving.then(async () => { if (unread) await read(); const list = next(games); await fsx.writeJsonAtomic(file, { v: 1, games: list }); games = list; onChanged(); });
    saving = run.catch(e => log('[fork:web-jogos] não gravou:', e.code || e.name));
    return run;
  }
  const find = id => games.find(g => g.id === String(id || '')) || null;

  async function add({ url, title } = {}) {
    const u = cleanUrl(url, opts);
    if (!u) return { ok: false, error: 'url' };
    const same = games.find(g => g.url === u);
    if (same) return { ok: false, error: 'dup', id: same.id, title: same.title };
    if (games.length >= MAX) return { ok: false, error: 'max' };
    const g = cleanGame({ id: 'web-' + crypto.randomBytes(8).toString('hex'), title, url: u, addedAt: Date.now() }, opts);
    await commit(list => [...list, g]);
    return { ok: true, id: g.id, title: g.title };
  }
  async function update({ id, title, url } = {}) {
    const g = find(id);
    if (!g) return { ok: false, error: 'id' };
    const u = url === undefined ? g.url : cleanUrl(url, opts);
    if (!u) return { ok: false, error: 'url' };
    const same = games.find(x => x.url === u && x.id !== g.id);
    if (same) return { ok: false, error: 'dup', id: same.id, title: same.title };
    const n = { ...g, url: u, title: title === undefined ? g.title : cleanTitle(title) || g.title };
    await commit(list => list.map(x => (x.id === g.id ? n : x)));
    return { ok: true, id: n.id, title: n.title };
  }
  /** Colar pelo controle: o texto copiado é lido e conferido aqui, sem passar pela tela. Com id, troca o endereço dele. */
  async function paste(id) {
    const url = String(readClipboard() || '').trim();
    if (!url) return { ok: false, error: 'empty' };
    return id ? update({ id, url }) : add({ url });
  }
  async function remove(id) {
    if (!find(id)) return { ok: false, error: 'id' };
    await commit(list => list.filter(x => x.id !== id));
    return { ok: true };
  }

  /** Os argumentos levam o perfil ativo agora: o login de um perfil nunca abre no de outro. '' = fora da lista. */
  function argsFor(id) {
    const g = find(id), p = profileId();
    return g ? [...exeArgs.map(a => '"' + a + '"'), `--web-game=${g.id}`, `--web-profile=${PROFILE.test(p) ? p : 'default'}`].join(' ') : '';
  }
  /** Para a lista de jogos de PC: abrir um jogo Web é abrir o próprio Orbitals com o id dele. */
  function entries() {
    return games.map(g => ({ id: g.id, title: g.title, source: 'web', platform: 'web', exe, dir: '', added: g.addedAt, args: argsFor(g.id) }));
  }
  const site = id => { const g = find(id); return g ? new URL(g.url).hostname : ''; };
  return { load, add, update, paste, remove, entries, argsFor, find, site, count: () => games.length };
}

module.exports = { createWebGames, cleanUrl, nameFromUrl, cleanGame, FILE, ID, PROFILE };
