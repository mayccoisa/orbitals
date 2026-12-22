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

// Anotação que chega da nuvem: os mesmos limites de quem escreve aqui, com o id e a data de lá
function limparRemota(n) {
  const id = String((n && n.id) || '').trim();
  const p = id && prepararNota(n);
  return p ? { ...p, imagens: p.imagens.filter(x => /^https:\/\//i.test(x)), em: String(n.em || '').slice(0, 40) } : null;
}
const NOME_PROIBIDO = new Set(['__proto__', 'constructor', 'prototype']);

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

// A mesma normalização do Worker (worker/src/texto.js): é ela que decide "mesmo jogo" na nuvem.
function chaveDoNome(nome) {
  return String(nome || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

// O que viaja: o formato do site, com imagem só https (a do disco fica no aparelho).
function paraNuvem(n) {
  return {
    id: String(n.id || ''),
    titulo: String(n.titulo || ''),
    texto: String(n.texto || ''),
    link: String(n.link || ''),
    imagens: (Array.isArray(n.imagens) ? n.imagens : []).filter(p => /^https:\/\//i.test(p)),
    em: String(n.em || '')
  };
}
const ordenada = lista => [...lista].sort((a, b) => a.id.localeCompare(b.id));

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
    let txt;
    try { txt = await fsp.readFile(notesFile, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return empty;
      throw e; // preso por outro programa: tratar como vazio apagaria tudo na próxima gravação
    }
    try {
      const raw = JSON.parse(txt);
      if (raw && typeof raw === 'object' && raw.byGame && typeof raw.byGame === 'object') return raw;
    } catch (e) { log('[fork:game-notes] arquivo ilegível:', e.message); }
    return { ...empty, ilegivel: true };
  }

  function updateStore(fn) {
    const run = chain.then(async () => {
      const st = await loadStore();
      if (st.ilegivel) {
        delete st.ilegivel;
        const guardado = `${notesFile}.corrompido-${Date.now()}`;
        await fsp.copyFile(notesFile, guardado); // falhou a cópia, não grava por cima
        log('[fork:game-notes] arquivo ilegível guardado em', guardado);
      }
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
    if (!gid || NOME_PROIBIDO.has(gid)) throw new Error('Jogo não informado.');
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
      // [FORK] a nuvem só sabe que sumiu se o aparelho contar: a lápide segue até a próxima sincronização
      st.apagadas = st.apagadas && typeof st.apagadas === 'object' ? st.apagadas : {};
      st.apagadas[nid] = new Date().toISOString();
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

  // [FORK] Anotações do Guia: as do jogo aberto, achadas pelo id local ou pelo nome (as que vieram da nuvem
  // ficam sob "nuvem:<chave>" até o jogo ganhar anotação local com o id da biblioteca).
  async function listForGame({ gameId = '', title = '' } = {}) {
    const st = await loadStore();
    const gid = String(gameId || '').trim();
    const k = chaveDoNome(title);
    const out = [];
    for (const g of Object.values(st.byGame || {})) {
      if (!g || !Array.isArray(g.notes)) continue;
      if ((gid && g.gameId === gid) || (k && chaveDoNome(g.title) === k)) out.push(...g.notes);
    }
    out.sort((a, b) => String(b.em || '').localeCompare(String(a.em || '')));
    return { gameId: gid, title: String(title || ''), notes: out.map(hydrateNote), lastSync: (st.cloud && st.cloud.at) || '' };
  }

  // [FORK] Sincronização com o Orbitals Web (users/{uid}/notas). exchange(gravar) é o POST /api/device/notas.
  // Por anotação (id): nos dois lados vale a edição mais nova; só aqui e já sincronizada = apagada no site;
  // só na nuvem e com lápide local = apagada aqui. Imagem do disco fica no aparelho; da nuvem só https.
  // uma sincronização por vez: duas cruzadas marcariam como enviada uma anotação que só uma delas viu
  let sincronizando = null;
  function syncWithCloud(exchange, o) {
    if (!sincronizando) sincronizando = syncWithCloudAgora(exchange, o).finally(() => { sincronizando = null; });
    return sincronizando;
  }
  async function syncWithCloudAgora(exchange, { conta = '' } = {}) {
    if (typeof exchange !== 'function') throw new Error('Sincronização indisponível.');
    const inicio = new Date().toISOString();
    const remoto = await exchange([]);
    // resposta sem a lista não é nuvem vazia: seguir apagaria daqui tudo o que já foi sincronizado
    if (!remoto || !Array.isArray(remoto.jogos)) throw new Error('A nuvem não devolveu as anotações. Tente de novo mais tarde.');
    const jogosRemotos = remoto.jogos.filter(r => r && typeof r === 'object').map(r => ({ ...r, itens: (Array.isArray(r.itens) ? r.itens : []).map(limparRemota).filter(Boolean) }));
    let recebidas = 0;
    let naNuvem = new Set();
    const plano = await updateStore(st => {
      st.byGame = st.byGame || {};
      st.apagadas = st.apagadas && typeof st.apagadas === 'object' ? st.apagadas : {};
      // por nome (a chave da nuvem): um grupo pode ter mais de um jogo da biblioteca com o mesmo título (Tetris no NES e
      // no Game Boy). Eles mesclam juntos para a nuvem, mas cada anotação volta para o jogo de onde veio. Só o grupo
      // "nuvem:<chave>" (anotação que veio do site antes do jogo existir aqui) se funde ao da biblioteca.
      // "já sincronizada" só vale na conta em que foi: em outra conta, a falta dela na nuvem não é exclusão
      if (conta && st.conta !== conta) {
        for (const g of Object.values(st.byGame)) if (g) delete g.syncedIds;
        st.conta = conta;
      }
      const porChave = new Map();
      for (const g of Object.values(st.byGame)) {
        const k = chaveDoNome(g && g.title);
        if (!k || !Array.isArray(g.notes)) continue;
        if (!porChave.has(k)) porChave.set(k, []);
        porChave.get(k).push(g);
      }
      for (const grupo of porChave.values()) {
        const nuvemG = grupo.find(g => String(g.gameId).startsWith('nuvem:'));
        const fica = grupo.find(g => !String(g.gameId).startsWith('nuvem:'));
        if (!nuvemG || !fica) continue;
        const ids = new Set(fica.notes.map(n => n.id));
        fica.notes = [...fica.notes, ...nuvemG.notes.filter(n => !ids.has(n.id))];
        fica.syncedIds = [...new Set([...(fica.syncedIds || []), ...(nuvemG.syncedIds || [])])];
        delete st.byGame[nuvemG.gameId];
        grupo.splice(grupo.indexOf(nuvemG), 1);
      }
      const remPorChave = new Map(jogosRemotos.map(r => [String(r.chave || chaveDoNome(r.nome)), r]).filter(([k]) => k));
      // jogo que mudou de nome aqui: a anotação está na nuvem com o nome antigo e acompanha o jogo, não vira exclusão nem cópia
      const daqui = new Map();
      for (const [k, grupo] of porChave) for (const x of grupo) for (const n of x.notes) daqui.set(n.id, k);
      // jogo que saiu da biblioteca da nuvem volta sem nome, mas a anotação continua lá: não é exclusão
      naNuvem = new Set(jogosRemotos.flatMap(r => r.itens.map(n => n.id)));
      const deOutroNome = new Map();
      for (const [k, r] of remPorChave) for (const n of r.itens) if (daqui.has(n.id) && daqui.get(n.id) !== k) deOutroNome.set(n.id, n);
      const gravar = [];
      for (const k of new Set([...porChave.keys(), ...remPorChave.keys()])) {
        const grupo = porChave.get(k) || [];
        let g = grupo[0];
        const r = remPorChave.get(k);
        const dono = new Map();
        for (const x of grupo) for (const n of x.notes) if (!dono.has(n.id)) dono.set(n.id, x);
        const L = new Map(grupo.flatMap(x => x.notes).map(n => [n.id, n]));
        const R = new Map((r ? r.itens || [] : []).map(n => [n.id, n]));
        const ja = new Set(grupo.flatMap(x => x.syncedIds || []));
        const merged = [];
        for (const id of new Set([...L.keys(), ...R.keys()])) {
          const l = L.get(id), rr = R.get(id) || (l && deOutroNome.get(id));
          if (!l && daqui.has(id)) continue;
          if (l && rr) {
            if (String(l.em || '') > String(rr.em || '')) merged.push(l);
            else merged.push({ ...rr, imagens: [...(rr.imagens || []).filter(p => /^https:\/\//i.test(p)), ...(l.imagens || []).filter(p => !/^https?:\/\//i.test(p))].slice(0, MAXIMO_DE_IMAGENS) });
          } else if (l) {
            if (!ja.has(id) || naNuvem.has(id)) merged.push(l);
          } else if (rr && !st.apagadas[id]) {
            merged.push({ ...rr, imagens: (rr.imagens || []).filter(p => /^https:\/\//i.test(p)) });
            recebidas++;
          }
        }
        merged.sort((a, b) => String(b.em || '').localeCompare(String(a.em || '')));
        if (merged.length > MAXIMO_DE_NOTAS) log('[fork:game-notes] mais de', MAXIMO_DE_NOTAS, 'anotações em', k, '; as mais antigas não sobem para a nuvem');
        const lista = merged.slice(0, MAXIMO_DE_NOTAS);
        const fora = merged.slice(MAXIMO_DE_NOTAS); // passaram do teto da nuvem: ficam no aparelho, nunca são apagadas aqui
        const nuvem = lista.map(paraNuvem);
        const mudouNaNuvem = JSON.stringify(ordenada(nuvem)) !== JSON.stringify(ordenada((r && r.itens || []).map(paraNuvem)));
        if (!g && lista.length) {
          g = { gameId: `nuvem:${k}`, title: String((r && r.nome) || k).slice(0, 160), systemId: '', notes: [] };
          st.byGame[g.gameId] = g;
          grupo.push(g);
        }
        const enviados = lista.map(n => n.id);
        for (const x of grupo) {
          x.notes = [...lista, ...fora].filter(n => (dono.get(n.id) || g) === x);
          if (x.notes.length) x.updatedAt = x.notes[0].em;
          else delete st.byGame[x.gameId];
          if (!mudouNaNuvem) x.syncedIds = enviados;
        }
        if (mudouNaNuvem) gravar.push({ chave: k, gameIds: grupo.map(x => x.gameId), nome: (g && g.title) || (r && r.nome) || k, itens: nuvem,
          mudaram: (r ? r.itens : []).filter(n => daqui.has(n.id) && daqui.get(n.id) !== k).map(n => ({ para: daqui.get(n.id), nota: paraNuvem(n) })) });
      }
      return gravar;
    });

    const recusados = [];
    const fora = new Set();
    const enviar = async lista => {
      if (!lista.length) return;
      const resp = await exchange(lista.map(p => ({ nome: p.nome, itens: p.itens })));
      for (const x of (Array.isArray(resp && resp.recusados) ? resp.recusados : [])) { recusados.push(x); fora.add(chaveDoNome(x && x.nome)); }
    };
    // o nome antigo só perde a anotação depois que a nuvem aceitou o novo; recusado, ela continua onde está
    await enviar(plano.filter(p => !p.mudaram.length));
    const antigos = plano.filter(p => p.mudaram.length);
    for (const p of antigos) p.itens = [...p.itens, ...p.mudaram.filter(m => fora.has(m.para)).map(m => m.nota)];
    await enviar(antigos);
    await updateStore(st => {
      // marca só o que foi enviado: anotação criada durante a troca continua pendente para a próxima
      for (const p of plano) {
        for (const id of p.gameIds) {
          const g = st.byGame && st.byGame[id];
          if (g) g.syncedIds = fora.has(p.chave) ? (g.syncedIds || []).filter(n => naNuvem.has(n)) : p.itens.map(n => n.id);
        }
      }
      // lápides cumpridas: só as anteriores a esta sincronização (a nuvem já recebeu a lista sem elas)
      if (!fora.size) for (const [id, em] of Object.entries(st.apagadas || {})) if (String(em) < inicio) delete st.apagadas[id];
      st.cloud = { at: new Date().toISOString() };
    });
    return { ok: true, recebidas, enviadas: plano.length - fora.size, recusados: recusados.map(x => String((x && x.nome) || '')).filter(Boolean), at: new Date().toISOString() };
  }

  return {
    mediaDir,
    listAll,
    listByGame,
    listForGame,
    syncWithCloud,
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
