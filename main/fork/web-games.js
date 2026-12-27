'use strict';
// [FORK] Jogos Web (docs/PLATAFORMA-WEB-PLAN.md): a lista global de jogos que rodam no navegador e a linha de comando
// que abre cada um. A janela do jogo é outro processo do Orbitals (web-game-host.js), então o resto do app a trata como
// um jogo de PC, com login separado por perfil e sincronização global na nuvem (POST /api/device/web-games).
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
const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };

function cleanGame(g, opts) {
  if (!g || !ID.test(g.id)) return null;
  const url = cleanUrl(g.url, opts);
  if (!url) return null;
  const addedAt = num(g.addedAt);
  const updatedAt = Math.max(num(g.updatedAt), addedAt);
  return { id: g.id, title: cleanTitle(g.title) || nameFromUrl(url), url, addedAt, updatedAt };
}

function cleanDeleted(d) {
  if (!d || !ID.test(d.id)) return null;
  const deletedAt = num(d.deletedAt);
  return deletedAt > 0 ? { id: d.id, deletedAt } : null;
}

function createWebGames({ dataDir, exe, exeArgs = [], profileId = () => '', local = false, readClipboard = () => '', cloud = null, log = () => {}, onChanged = () => {} }) {
  const file = path.join(dataDir, FILE), opts = { local };
  let games = [], deleted = [], saving = Promise.resolve(), unread = false, syncing = null;

  function load() { const run = saving.then(read); saving = run.catch(e => log('[fork:web-jogos] lista ilegível:', e.code || e.name)); return run; } // na fila: adicionar espera a leitura
  async function read() {
    const d = await fsx.readJson(file, null);
    const good = !!d && Array.isArray(d.games);
    // arquivo estragado: guarda uma cópia antes que a próxima gravação passe por cima dos endereços. Sem a cópia, não grava
    unread = !good && (await fsx.exists(file));
    if (unread) { const bad = `${file}.corrupt-${Date.now()}`; await fsp.rename(file, bad); unread = false; log('[fork:web-jogos] lista estragada guardada em', path.basename(bad)); }
    const seen = new Set();
    games = (good ? d.games : []).map(g => cleanGame(g, opts)).filter(g => g && !seen.has(g.id) && seen.add(g.id)).slice(0, MAX);
    const delSeen = new Set();
    deleted = (good && Array.isArray(d.deleted) ? d.deleted : []).map(cleanDeleted).filter(x => x && !seen.has(x.id) && !delSeen.has(x.id) && delSeen.add(x.id)).slice(0, MAX);
    return games.length;
  }
  // a memória só muda depois que o disco aceitou: um erro ao gravar não deixa um jogo que some na próxima abertura
  function commit(next, meta = null) {
    const run = saving.then(async () => {
      if (unread) await read();
      const res = next(games, deleted);
      const list = Array.isArray(res) ? res : res.games;
      const del = Array.isArray(res) ? deleted : res.deleted;
      await fsx.writeJsonAtomic(file, { v: 1, games: list, deleted: del });
      games = list;
      deleted = del;
      onChanged(meta || {});
    });
    saving = run.catch(e => log('[fork:web-jogos] não gravou:', e.code || e.name));
    return run;
  }
  const find = id => games.find(g => g.id === String(id || '')) || null;

  function exportSync() {
    return [
      ...games.map(g => ({ id: g.id, title: g.title, url: g.url, addedAt: g.addedAt, updatedAt: Math.max(g.updatedAt || 0, g.addedAt || 0), deletedAt: 0 })),
      ...deleted.map(d => ({ id: d.id, title: '', url: '', addedAt: 0, updatedAt: d.deletedAt, deletedAt: d.deletedAt }))
    ].slice(0, MAX);
  }

  async function mergeCloud(remoteList) {
    if (!Array.isArray(remoteList) || !remoteList.length) return { changed: false, added: [] };
    let result = { changed: false, added: [] };
    await commit((curGames, curDeleted) => {
      const byId = new Map();
      for (const g of curGames) byId.set(g.id, { ...g, deletedAt: 0 });
      for (const d of curDeleted) byId.set(d.id, { id: d.id, title: '', url: '', addedAt: 0, updatedAt: d.deletedAt, deletedAt: d.deletedAt });

      const added = [];
      let changed = false;
      for (const raw of remoteList) {
        if (!raw || !ID.test(String(raw.id || ''))) continue;
        const delAt = num(raw.deletedAt);
        const cleaned = delAt > 0
          ? { id: String(raw.id), title: '', url: '', addedAt: num(raw.addedAt), updatedAt: Math.max(num(raw.updatedAt), delAt), deletedAt: delAt }
          : cleanGame(raw, opts);
        if (!cleaned) continue;
        const item = delAt > 0 ? cleaned : { ...cleaned, deletedAt: 0 };
        const prev = byId.get(item.id);
        if (!prev) {
          byId.set(item.id, item);
          changed = true;
          if (!item.deletedAt) added.push({ id: item.id, title: item.title });
          continue;
        }
        const prevTs = Math.max(prev.updatedAt || 0, prev.deletedAt || 0);
        const nextTs = Math.max(item.updatedAt || 0, item.deletedAt || 0);
        if (nextTs > prevTs || (nextTs === prevTs && item.deletedAt > (prev.deletedAt || 0))) {
          const wasActive = !(prev.deletedAt > 0);
          byId.set(item.id, item);
          changed = true;
          if (!wasActive && !(item.deletedAt > 0)) added.push({ id: item.id, title: item.title });
        }
      }
      if (!changed) { result = { changed: false, added: [] }; return { games: curGames, deleted: curDeleted }; }
      const nextGames = [];
      const nextDeleted = [];
      const seenUrls = new Set();
      const sorted = [...byId.values()].sort((a, b) => Math.max(b.updatedAt || 0, b.deletedAt || 0) - Math.max(a.updatedAt || 0, a.deletedAt || 0));
      for (const it of sorted) {
        if (it.deletedAt > 0) {
          nextDeleted.push({ id: it.id, deletedAt: it.deletedAt });
        } else if (!seenUrls.has(it.url)) {
          seenUrls.add(it.url);
          nextGames.push({ id: it.id, title: it.title, url: it.url, addedAt: it.addedAt, updatedAt: it.updatedAt });
        }
      }
      result = { changed: true, added };
      return { games: nextGames.slice(0, MAX), deleted: nextDeleted.slice(0, MAX) };
    }, { synced: true });
    if (result.changed && result.added.length) onChanged({ synced: true, added: result.added });
    return result;
  }

  function syncCloud() {
    if (!cloud || typeof cloud.hasKey !== 'function' || !cloud.hasKey() || typeof cloud.exchange !== 'function') {
      return Promise.resolve({ ok: false, offline: true });
    }
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        await saving;
        const res = await cloud.exchange(exportSync());
        const remote = res && Array.isArray(res.games) ? res.games : [];
        const merged = await mergeCloud(remote);
        return { ok: true, ...merged };
      } catch (e) {
        log('[fork:web-jogos] sync nuvem falhou:', e.message);
        return { ok: false, error: e.message };
      }
    })().finally(() => { syncing = null; });
    return syncing;
  }

  function scheduleSync() {
    if (cloud && typeof cloud.hasKey === 'function' && cloud.hasKey()) {
      syncCloud().catch(e => log('[fork:web-jogos] sync:', e.message));
    }
  }

  async function add({ url, title } = {}) {
    const u = cleanUrl(url, opts);
    if (!u) return { ok: false, error: 'url' };
    const same = games.find(g => g.url === u);
    if (same) return { ok: false, error: 'dup', id: same.id, title: same.title };
    if (games.length >= MAX) return { ok: false, error: 'max' };
    const now = Date.now();
    const g = cleanGame({ id: 'web-' + crypto.randomBytes(8).toString('hex'), title, url: u, addedAt: now, updatedAt: now }, opts);
    await commit((list, del) => ({ games: [...list, g], deleted: del.filter(d => d.id !== g.id) }));
    scheduleSync();
    return { ok: true, id: g.id, title: g.title };
  }
  async function update({ id, title, url } = {}) {
    const g = find(id);
    if (!g) return { ok: false, error: 'id' };
    const u = url === undefined ? g.url : cleanUrl(url, opts);
    if (!u) return { ok: false, error: 'url' };
    const same = games.find(x => x.url === u && x.id !== g.id);
    if (same) return { ok: false, error: 'dup', id: same.id, title: same.title };
    const n = { ...g, url: u, title: title === undefined ? g.title : cleanTitle(title) || g.title, updatedAt: Date.now() };
    await commit((list, del) => ({ games: list.map(x => (x.id === g.id ? n : x)), deleted: del }));
    scheduleSync();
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
    const now = Date.now();
    await commit((list, del) => ({
      games: list.filter(x => x.id !== id),
      deleted: [...del.filter(d => d.id !== id), { id, deletedAt: now }].slice(-MAX)
    }));
    scheduleSync();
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
  return { load, add, update, paste, remove, entries, argsFor, find, site, exportSync, mergeCloud, syncCloud, count: () => games.length };
}

module.exports = { createWebGames, cleanUrl, nameFromUrl, cleanGame, FILE, ID, PROFILE };
