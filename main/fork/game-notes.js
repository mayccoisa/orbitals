'use strict';
// [FORK] Anotações de jogos (compatível com o schema de src/lib/notas.ts do Orbitals Web).
// Armazenamento local em <dataDir>/game-notes.json e imagens em <dataDir>/game-notes-media/.

const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const fsx = require('./util/fsx');
const { isInside } = require('./util/safe-path');

const LIMITE_DO_TITULO = 80;
const LIMITE_DO_TEXTO = 2000;
const MAXIMO_DE_NOTAS = 50;
const MAXIMO_DE_IMAGENS = 4;
const ALLOWED_IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const slugify = s => String(s || 'game').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'game';

function novoId() {
  return crypto.randomBytes(6).toString('hex');
}

function normalizarLink(raw) {
  const cru = String(raw || '').trim();
  if (!cru) return '';
  const temEsquema = /^[a-z][a-z0-9+.-]*:/i.test(cru);
  const comEsquema = temEsquema ? cru : `https://${cru}`;
  try {
    const u = new URL(comEsquema);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

function prepararNota(entrada) {
  if (!entrada || typeof entrada !== 'object') return null;
  const titulo = String(entrada.titulo || '').trim().slice(0, LIMITE_DO_TITULO);
  const texto = String(entrada.texto || '').trim().slice(0, LIMITE_DO_TEXTO);
  const link = normalizarLink(entrada.link);
  const imagens = Array.isArray(entrada.imagens)
    ? entrada.imagens.map(x => String(x || '').trim()).filter(Boolean).slice(0, MAXIMO_DE_IMAGENS)
    : [];
  if (!titulo && !texto && !link && imagens.length === 0) return null;
  return {
    id: String(entrada.id || '').trim().slice(0, 32) || novoId(),
    titulo,
    texto,
    link,
    imagens,
    em: new Date().toISOString()
  };
}

function createGameNotesManager({ dataDir, fileUrl, openDialog, getWin, invalidateRoots, log = () => {} } = {}) {
  const notesFile = dataDir ? path.join(dataDir, 'game-notes.json') : '';
  const mediaDir = dataDir ? path.join(dataDir, 'game-notes-media') : '';
  let chain = Promise.resolve();

  const toUrl = p => {
    if (!p) return '';
    if (/^https?:\/\//i.test(p)) return p;
    return typeof fileUrl === 'function' ? (fileUrl(p) || '') : p;
  };

  const hydrateNote = n => ({
    ...n,
    imagens: (Array.isArray(n.imagens) ? n.imagens : []).map(p => ({ path: p, url: toUrl(p) })).filter(x => x.url)
  });

  async function loadStore() {
    const empty = { version: 1, byGame: {} };
    if (!notesFile) return empty;
    const raw = await fsx.readJson(notesFile, null);
    if (raw && typeof raw === 'object' && raw.byGame && typeof raw.byGame === 'object') return raw;
    return empty;
  }

  function updateStore(fn) {
    const run = chain.then(async () => {
      const st = await loadStore();
      const out = await fn(st);
      if (notesFile) await fsx.writeJsonAtomic(notesFile, st, true);
      return out;
    });
    chain = run.catch(() => {});
    return run;
  }

  async function listAll() {
    const st = await loadStore();
    const games = Object.values(st.byGame || {})
      .filter(g => g && Array.isArray(g.notes) && g.notes.length > 0)
      .map(g => ({
        gameId: g.gameId,
        title: g.title || g.gameId,
        systemId: g.systemId || '',
        updatedAt: g.updatedAt || (g.notes[0] && g.notes[0].em) || '',
        notes: g.notes.map(hydrateNote)
      }))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const totalNotes = games.reduce((acc, g) => acc + g.notes.length, 0);
    return { games, totalNotes };
  }

  async function listByGame(gameId) {
    const gid = String(gameId || '').trim();
    if (!gid) return { gameId: '', notes: [] };
    const st = await loadStore();
    const g = st.byGame && st.byGame[gid];
    return {
      gameId: gid,
      title: (g && g.title) || '',
      systemId: (g && g.systemId) || '',
      notes: g && Array.isArray(g.notes) ? g.notes.map(hydrateNote) : []
    };
  }

  async function saveNote({ gameId, title = '', systemId = '', note }) {
    const gid = String(gameId || '').trim().slice(0, 512);
    if (!gid) throw new Error('Jogo não informado.');
    const prepared = prepararNota(note);
    if (!prepared) throw new Error('Escreva um título, uma anotação, um link ou anexe uma imagem.');

    // Keep only safe image paths (http/https or inside mediaDir)
    prepared.imagens = prepared.imagens.filter(p => /^https?:\/\//i.test(p) || (mediaDir && isInside(p, mediaDir)));

    const saved = await updateStore(st => {
      st.byGame = st.byGame || {};
      const cur = st.byGame[gid] || { gameId: gid, title: String(title || gid).slice(0, 160), systemId: String(systemId || '').slice(0, 32), notes: [] };
      if (title) cur.title = String(title).slice(0, 160);
      if (systemId) cur.systemId = String(systemId).slice(0, 32);
      const list = Array.isArray(cur.notes) ? cur.notes : [];
      const idx = list.findIndex(x => x && x.id === prepared.id);
      if (idx >= 0) {
        list.splice(idx, 1);
        list.unshift(prepared);
      } else {
        if (list.length >= MAXIMO_DE_NOTAS) {
          throw new Error(`Limite de ${MAXIMO_DE_NOTAS} anotações por jogo atingido.`);
        }
        list.unshift(prepared);
      }
      cur.notes = list;
      cur.updatedAt = prepared.em;
      st.byGame[gid] = cur;
      return cur;
    });
    return { ok: true, note: hydrateNote(prepared), notes: saved.notes.map(hydrateNote) };
  }

  async function deleteNote({ gameId, noteId }) {
    const gid = String(gameId || '').trim();
    const nid = String(noteId || '').trim();
    if (!gid || !nid) return { ok: false, notes: [] };
    let removedImgs = [];
    const remaining = await updateStore(st => {
      const g = st.byGame && st.byGame[gid];
      if (!g || !Array.isArray(g.notes)) return [];
      const idx = g.notes.findIndex(x => x && x.id === nid);
      if (idx < 0) return g.notes;
      const [removed] = g.notes.splice(idx, 1);
      if (removed && Array.isArray(removed.imagens)) removedImgs = removed.imagens;
      if (g.notes.length === 0) delete st.byGame[gid];
      else g.updatedAt = new Date().toISOString();
      return g.notes;
    });

    // Clean up local images no longer referenced
    for (const imgPath of removedImgs) {
      if (mediaDir && isInside(imgPath, mediaDir)) {
        await fsp.unlink(imgPath).catch(e => log('[fork:notes] unlink image warning:', e.message));
      }
    }
    return { ok: true, notes: remaining.map(hydrateNote) };
  }

  async function pickImages({ gameId, currentCount = 0 }) {
    const slotsLeft = Math.max(0, MAXIMO_DE_IMAGENS - (Number(currentCount) || 0));
    if (!slotsLeft) return { ok: true, canceled: false, images: [] };
    if (typeof openDialog !== 'function' || !mediaDir) return { ok: false, canceled: true, images: [] };
    const win = typeof getWin === 'function' ? getWin() : undefined;
    const r = await openDialog(win, {
      title: 'Selecionar imagens para a anotação',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
    });
    if (!r || r.canceled || !Array.isArray(r.filePaths) || !r.filePaths.length) {
      return { ok: true, canceled: true, images: [] };
    }
    const destDir = path.join(mediaDir, slugify(gameId));
    await fsp.mkdir(destDir, { recursive: true });
    const added = [];
    for (const src of r.filePaths.slice(0, slotsLeft)) {
      const ext = path.extname(String(src || '')).toLowerCase();
      if (!ALLOWED_IMG_EXT.has(ext)) continue;
      const dest = path.join(destDir, `${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`);
      await fsp.copyFile(src, dest);
      added.push({ path: dest, url: toUrl(dest) });
    }
    if (added.length && typeof invalidateRoots === 'function') invalidateRoots();
    return { ok: true, canceled: false, images: added };
  }

  return {
    mediaDir,
    listAll,
    listByGame,
    saveNote,
    deleteNote,
    pickImages
  };
}

module.exports = {
  createGameNotesManager,
  prepararNota,
  normalizarLink,
  LIMITE_DO_TITULO,
  LIMITE_DO_TEXTO,
  MAXIMO_DE_NOTAS,
  MAXIMO_DE_IMAGENS
};
