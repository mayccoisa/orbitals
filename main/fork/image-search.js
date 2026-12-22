'use strict';
// [FORK] Busca de imagens pelo nome do jogo (CONSOLE-AJUSTES-PLAN D10 a D14), no molde do Playnite
// (GoogleImageDownloader): janela invisível no Google Imagens, DuckDuckGo de reserva. Só roda quando a pessoa pede.
// A tela nunca passa URL nem caminho: o main guarda os resultados por id e a escolha volta pelo id.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const KINDS = { cover: 'capa', icon: 'ícone', hero: 'fundo' };
const PAGE = 20, MAX_RESULTS = 120, TIMEOUT = 10000, MAX_BYTES = 15e6, THUMB_BYTES = 600e3;

// termo e URL de busca por tipo: capa em pé, ícone transparente, fundo largo
function googleUrl(term, kind) {
  const t = String(term || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (kind === 'icon') return 'https://www.google.com/search?tbm=isch&tbs=ic:trans&q=' + encodeURIComponent(t + ' icon');
  if (kind === 'hero') return 'https://www.google.com/search?tbm=isch&tbs=isz:l&q=' + encodeURIComponent(t + ' wallpaper imagesize:1920x1080');
  return 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(t + ' cover imagesize:600x900');
}
function ddgTerm(term, kind) {
  const t = String(term || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return t + (kind === 'icon' ? ' icon' : kind === 'hero' ? ' wallpaper' : ' cover');
}
const isHttps = u => { try { return new URL(u).protocol === 'https:'; } catch (e) { return false; } };
const unesc = s => String(s).replace(/\\u003d/g, '=').replace(/\\u0026/g, '&').replace(/\\\//g, '/');

// HTML do Google Imagens: ["miniatura",a,l],["original",altura,largura] (a mesma regex do Playnite)
function parseGoogle(html) {
  const out = [], seen = new Set(), re = /\["(https:\/\/encrypted-[^,]+?)",\d+,\d+\],\["(http.+?)",(\d+),(\d+)\]/g;
  let m; const src = String(html || '');
  while ((m = re.exec(src)) && out.length < MAX_RESULTS) {
    const thumb = unesc(m[1]), url = unesc(m[2]);
    if (!isHttps(thumb) || !isHttps(url) || seen.has(url)) continue;
    seen.add(url); out.push({ thumb, url, h: +m[3], w: +m[4] });
  }
  return out;
}
// JSON do duckduckgo.com/i.js: results[].thumbnail/image/width/height
function parseDdg(json) {
  let o = json; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { return []; } }
  const list = o && Array.isArray(o.results) ? o.results : [], out = [], seen = new Set();
  for (const r of list) {
    if (out.length >= MAX_RESULTS) break;
    const thumb = r && String(r.thumbnail || ''), url = r && String(r.image || '');
    if (!isHttps(thumb) || !isHttps(url) || seen.has(url)) continue;
    seen.add(url); out.push({ thumb, url, w: +r.width || 0, h: +r.height || 0 });
  }
  return out;
}
// tipo do arquivo pelos primeiros bytes; null quando não é imagem aceita
function sniff(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buf.toString('ascii', 0, 3) === 'GIF' || (buf[0] === 0x42 && buf[1] === 0x4d)) return 'convert';
  return null;
}
const validId = id => typeof id === 'string' && /^[a-f0-9]{16}$/.test(id);

// download só por https (redirect também), com teto de bytes e timeout
async function download(url, cap, ms) {
  let u = url;
  for (let hop = 0; hop < 4; hop++) {
    if (!isHttps(u)) throw new Error('endereço não é https');
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms || TIMEOUT);
    try {
      const r = await fetch(u, { redirect: 'manual', signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 Orbitals' } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), u).href; continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (+r.headers.get('content-length') > cap) throw new Error('imagem grande demais');
      const parts = []; let n = 0;
      for await (const c of r.body) { n += c.length; if (n > cap) { ac.abort(); throw new Error('imagem grande demais'); } parts.push(Buffer.from(c)); }
      return Buffer.concat(parts);
    } finally { clearTimeout(t); }
  }
  throw new Error('redirecionamentos demais');
}

function createImageSearch({ dataDir, log, saveCover, onArt, electron }) {
  const say = (...a) => { try { log('[fork:image-search]', ...a); } catch (e) { /* log indisponível */ } };
  let results = new Map(), order = [], busy = null, last = null;

  // uma janela oculta por busca, sessão em memória própria, sem preload do app; fecha ao fim
  async function withWindow(fn) {
    const { BrowserWindow, session } = electron || require('electron');
    const ses = session.fromPartition('fork-image-search-' + Date.now());
    const w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, nodeIntegration: false, contextIsolation: true, sandbox: true, javascript: true } });
    w.webContents.setAudioMuted(true);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const timer = new Promise((_, no) => setTimeout(() => no(new Error('tempo esgotado')), TIMEOUT));
    try { return await Promise.race([fn(w), timer]); }
    finally { try { if (!w.isDestroyed()) w.destroy(); } catch (e) { say('fechar janela:', e.message); } ses.clearStorageData().catch(e => say('limpar sessão:', e.message)); }
  }
  const html = w => w.webContents.executeJavaScript('document.documentElement.outerHTML', true);
  async function google(term, kind) {
    return withWindow(async w => {
      const url = googleUrl(term, kind);
      await w.loadURL(url);
      if (/consent\.google\./.test(w.webContents.getURL())) { // recusa o consentimento e volta para a busca
        await w.webContents.executeJavaScript(`(()=>{const f=[...document.forms].find(f=>/consent|save/.test(f.action||''));if(f)f.submit();return !!f})()`, true);
        await new Promise(r => setTimeout(r, 1200));
        await w.loadURL(url);
      }
      return parseGoogle(await html(w));
    });
  }
  async function ddg(term, kind) {
    return withWindow(async w => {
      const q = encodeURIComponent(ddgTerm(term, kind));
      await w.loadURL('https://duckduckgo.com/?ia=images&iax=images&q=' + q);
      const page = await html(w), vqd = (/vqd=["']?([\d-]+)/.exec(page) || [])[1];
      if (!vqd) return [];
      const f = kind === 'icon' ? ',,,,,' : kind === 'hero' ? 'size:Wallpaper,,,,,' : ',,,,,';
      const body = await w.webContents.executeJavaScript(`fetch('/i.js?l=wt-wt&o=json&p=1&f=${f}&q=${q}&vqd=${vqd}').then(r=>r.text())`, true);
      return parseDdg(body);
    });
  }

  // kind: cover|icon|hero; gameId fica guardado com os resultados (a escolha não confia na tela)
  async function search(gameId, term, kind) {
    if (!KINDS[kind]) return { ok: false, error: 'Tipo de imagem desconhecido.' };
    const t = String(term || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!t) return { ok: false, error: 'Escreva o nome do jogo para buscar.' };
    if (busy) return { ok: false, error: 'Já existe uma busca em andamento.' };
    busy = (async () => {
      let list = [], source = 'google';
      try { list = await google(t, kind); } catch (e) { say('google:', e.message); }
      if (!list.length) { source = 'duckduckgo'; try { list = await ddg(t, kind); } catch (e) { say('duckduckgo:', e.message); } }
      results = new Map(); order = [];
      for (const r of list) { const id = crypto.randomBytes(8).toString('hex'); results.set(id, { ...r, kind, gameId }); order.push(id); }
      last = { gameId, kind };
      return list.length ? { ok: true, total: order.length, source, pageSize: PAGE } : { ok: false, error: 'Nenhuma imagem encontrada. Tente outro termo.' };
    })();
    try { return await busy; } finally { busy = null; }
  }
  // uma página de 20, miniatura em data URI (a CSP da tela não abre para os servidores de busca)
  async function page(n) {
    const ids = order.slice(n * PAGE, n * PAGE + PAGE), out = [];
    let i = 0;
    const one = async () => { while (i < ids.length) { const id = ids[i++], r = results.get(id);
      try { const b = await download(r.thumb, THUMB_BYTES, 6000), k = sniff(b);
        if (k && k !== 'convert') out.push({ id, w: r.w, h: r.h, thumb: `data:image/${k === 'jpg' ? 'jpeg' : k};base64,` + b.toString('base64') });
      } catch (e) { say('miniatura:', e.message); } } };
    await Promise.all([one(), one(), one(), one()]);
    out.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return { ok: true, items: out, more: order.length > n * PAGE + PAGE };
  }
  async function toFile(buf) {
    let k = sniff(buf);
    if (k === 'convert') { const img = (electron || require('electron')).nativeImage.createFromBuffer(buf); if (img.isEmpty()) return null; buf = img.toPNG(); k = 'png'; }
    if (!k) return null;
    return { buf, ext: k };
  }
  // baixa o original; se falhar, a miniatura. Grava no store do tipo e devolve ok
  async function choose(id) {
    if (!validId(id) || !results.has(id)) return { ok: false, error: 'Essa imagem não está mais na lista. Busque de novo.' };
    const r = results.get(id);
    let img = null;
    for (const [u, cap] of [[r.url, MAX_BYTES], [r.thumb, THUMB_BYTES]]) {
      try { img = await toFile(await download(u, cap)); if (img) break; } catch (e) { say('baixar:', e.message); }
    }
    if (!img) return { ok: false, error: 'Não foi possível baixar esta imagem. Escolha outra.' };
    const tmpDir = path.join(dataDir, 'fork-image-search');
    await fs.promises.mkdir(tmpDir, { recursive: true });
    const tmp = path.join(tmpDir, 'escolha-' + id + '.' + img.ext);
    try {
      await fs.promises.writeFile(tmp, img.buf);
      if (r.kind === 'cover') await saveCover(r.gameId, tmp);
      else { await saveArt(r.gameId, r.kind, img); if (onArt) onArt(r.gameId, r.kind); }
      return { ok: true, kind: r.kind };
    } finally { fs.promises.unlink(tmp).catch(e => say('apagar temporário:', e.message)); }
  }
  // ícone e fundo: <userData>/fork-game-art/<tipo>/<id>.<ext>; o buildLibrary lê por gameArtFile
  async function saveArt(gameId, kind, img) {
    const dir = path.join(dataDir, 'fork-game-art', kind); await fs.promises.mkdir(dir, { recursive: true });
    const base = path.join(dir, safe(gameId));
    for (const e of ['jpg', 'png', 'webp']) if (e !== img.ext) await fs.promises.unlink(base + '.' + e).catch(x => { if (x.code !== 'ENOENT') say('trocar arte:', x.message); });
    await fs.promises.writeFile(base + '.' + img.ext + '.tmp', img.buf);
    await fs.promises.rename(base + '.' + img.ext + '.tmp', base + '.' + img.ext);
    artIndex.set(kind + '/' + safe(gameId), base + '.' + img.ext);
  }
  async function saveLocalArt(gameId, kind, filePath) {
    if (!gameId || (kind !== 'hero' && kind !== 'icon')) return { ok: false, error: 'Tipo de arte inválido.' };
    if (!filePath || typeof filePath !== 'string') return { ok: false, error: 'Arquivo inválido.' };
    let buf;
    try {
      const st = await fs.promises.stat(filePath);
      if (st.size > MAX_BYTES) return { ok: false, error: 'A imagem é grande demais.' };
      buf = await fs.promises.readFile(filePath);
    } catch (e) { return { ok: false, error: 'Não foi possível ler este arquivo.' }; }
    const img = await toFile(buf);
    if (!img) return { ok: false, error: 'Escolha uma imagem JPG, PNG ou WebP.' };
    await saveArt(gameId, kind, img);
    if (onArt) onArt(gameId, kind);
    return { ok: true, kind };
  }
  return { search, page, choose, saveLocalArt, lastSearch: () => last };
}

// [FORK] CONSOLE-AJUSTES 4: o ícone ou fundo escolhido para um jogo, ou null.
// O buildLibrary pergunta jogo a jogo, então a resposta vem de um índice em memória: nada de stat síncrono
// por jogo (AGENTS.md regra 1; custava ~200 ms na abertura, medido em 04/12/2026). O índice é lido uma vez,
// assíncrono, por loadGameArtIndex, e atualizado pelo saveArt.
const safe = id => String(id).replace(/[^a-z0-9_.-]/gi, '_').slice(0, 120);
const artIndex = new Map(); // 'icon/<id>' | 'hero/<id>' → caminho do arquivo
async function loadGameArtIndex(dataDir, log = () => {}) {
  if (!dataDir) return 0;
  for (const kind of ['icon', 'hero']) {
    const dir = path.join(dataDir, 'fork-game-art', kind);
    let names = [];
    try { names = await fs.promises.readdir(dir); } catch (e) { if (e.code !== 'ENOENT') log('[fork:image-search] índice de arte:', e.message); continue; }
    for (const n of names) {
      const m = /^(.+)\.(jpg|png|webp)$/i.exec(n);
      if (m) artIndex.set(kind + '/' + m[1], path.join(dir, n));
    }
  }
  return artIndex.size;
}
function gameArtFile(dataDir, gameId, kind) {
  if (!dataDir || !gameId || (kind !== 'icon' && kind !== 'hero')) return null;
  return artIndex.get(kind + '/' + safe(gameId)) || null;
}

module.exports = { createImageSearch, gameArtFile, loadGameArtIndex, parseGoogle, parseDdg, googleUrl, ddgTerm, sniff, validId, KINDS, PAGE };
