'use strict';
// [FORK] Capas automáticas para jogos de PC que a Steam não cobre (docs/CAPAS-AUTO-PLAN.md).
// Fonte desta versão: SteamGridDB, só com a chave do próprio usuário (main/steamgrid.js, mesma fila e mesma pausa por 429).
// A capa é a opção mais fraca da estante: escolha do usuário > cover.jpg da pasta > Steam > esta.
// Nunca troca capa existente. Grava em <userData>/pc-auto-art/<hash>.<ext> (+ index.json); responde da memória
// (coverFor é síncrono e não toca o disco), então o buildLibrary do upstream pode chamá-lo jogo a jogo.

const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const fsx = require('./util/fsx');

// fontes que já têm título de loja (as mesmas do STORE_SRC do upstream) + a própria Steam pelo appid.
// Adicionados à mão e Quiver ficam de fora (nomes genéricos pegam capa de outro jogo: decisão P2 do plano)
const ELIGIBLE = new Set(['steam', 'epic', 'gog', 'ubisoft', 'ea', 'xbox', 'local']);
const MISS_TTL = 7 * 864e5;
const DL_MS = 45000;
const MAX_BYTES = 8 * 1024 * 1024; // uma capa 600x900 tem centenas de KB; 8 MB já é folga
const MAX_SIDE = 4096, MAX_PIXELS = 16e6;
const MAX_PER_RUN = 60;
const MAX_ITEMS = 5000;
const CONCURRENCY = 2;
const FILE_RE = /^[a-f0-9]{24}\.(jpg|png|webp)$/;
const SGDB_URL = /^https:\/\/([a-z0-9-]+\.)*steamgriddb\.com\/[^\s"<>]+$/i;
const ABORT_CODES = new Set(['rate', 'net', 'auth', 'nokey']);

const hashId = id => crypto.createHash('sha1').update(String(id)).digest('hex').slice(0, 24);
const sleep = ms => new Promise(r => setTimeout(r, ms));
function extOf(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  return null; // GIF, BMP, AVIF: não são guardados como capa
}

// largura x altura pelo cabeçalho (PNG IHDR, JPEG SOFn, WebP VP8/VP8L/VP8X); null se não der para ler
function imageSize(buf, ext) {
  try {
    if (ext === 'png') return buf.length >= 24 && buf.toString('latin1', 12, 16) === 'IHDR' ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } : null;
    if (ext === 'webp') {
      const kind = buf.toString('latin1', 12, 16);
      if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
      if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
      if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
      return null;
    }
    if (ext === 'jpg') {
      let o = 2;
      while (o + 9 < buf.length) {
        if (buf[o] !== 0xff) return null;
        const m = buf[o + 1];
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { o += 2; continue; }
        const segLen = buf.readUInt16BE(o + 2);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: buf.readUInt16BE(o + 7), h: buf.readUInt16BE(o + 5) };
        if (segLen < 2) return null;
        o += 2 + segLen;
      }
    }
  } catch (e) { return null; } // cabeçalho cortado: tratado como "não é imagem"
  return null;
}
// lê o corpo em pedaços e desiste ao passar do teto (sem Content-Length, arrayBuffer() leria tudo para a memória)
async function readCapped(res, max) {
  if (!res.body || typeof res.body.getReader !== 'function') { const b = Buffer.from(await res.arrayBuffer()); return b.length > max ? null : b; }
  const reader = res.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel().catch(() => { /* conexão já encerrada */ }); return null; }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts, n);
}
function cancelBody(res) { try { if (res.body && res.body.cancel) res.body.cancel().catch(() => { /* já encerrado */ }); } catch (e) { /* corpo já consumido */ } }

// jogos da estante que ainda não têm arte nenhuma (capa ou fundo) e podem ganhar uma automática
function pickCandidates(shelves, items, now, { kind = 'cover', hasManual = null } = {}) {
  const out = [], seen = new Set();
  const isHero = kind === 'hero';
  for (const sh of Array.isArray(shelves) ? shelves : []) {
    if (!sh || sh.kind !== 'steam' || !Array.isArray(sh.games)) continue;
    for (const g of sh.games) {
      if (!g || !g.id || seen.has(g.id)) continue;
      seen.add(g.id);
      const source = String(g.source || 'steam');
      if (!ELIGIBLE.has(source)) continue;
      if (isHero) {
        if ((g.art && g.art.hero) || (hasManual && hasManual(g.id, 'hero'))) continue;
      } else if (g.art && g.art.front) continue;
      const id = String(g.id).slice(0, 200);
      const key = isHero ? 'hero:' + id : id;
      const it = items[key];
      if (it && it.f) continue;
      if (it && it.miss && now - it.miss < MISS_TTL) continue;
      const appid = source === 'steam' && /^\d{1,10}$/.test(String(g.appid || '')) ? String(g.appid) : '';
      const title = String(g.title || '').trim().slice(0, 160);
      if (!appid && !title) continue;
      out.push({ id, key, kind: isHero ? 'hero' : 'cover', title, appid, source });
    }
  }
  return out;
}

// A ordem é Steam -> SteamGridDB. A passada da Steam do upstream (steamFill/steamart.fill) só busca capa/fundo para jogo
// sem arte, então uma arte automática chegando antes a bloquearia para sempre. Este filtro deixa passar só o jogo que
// a Steam já deu por perdido, lendo os mesmos marcadores que ela grava:
//  - jogo da Steam (appid): <userData>/steam-art/<appid>.missing (ou <appid>_hero.missing para fundo);
//  - outros: <userData>/pc-steam.json diz { id: 0 } (a Steam não tem o jogo), ou o id casado tem o .missing.
//    Sem entrada nenhuma, a Steam ainda não foi perguntada: espera a próxima rodada.
function createSteamGate({ dataDir, cleanTitle = t => t, log = () => {} } = {}) {
  return async function steamGate(cands, kind = 'cover') {
    const suffix = kind === 'hero' ? '_hero' : '';
    const map = (await fsx.readJson(path.join(dataDir, 'pc-steam.json'), null)) || {};
    let missing = new Set();
    try { missing = new Set((await fsp.readdir(path.join(dataDir, 'steam-art'))).filter(n => n.endsWith('.missing')).map(n => n.slice(0, -8))); }
    catch (e) { if (e.code !== 'ENOENT') log('[fork:auto-art] steam-art ilegível:', e.message); }
    return cands.filter(c => {
      if (c.appid) return missing.has(c.appid + suffix);
      let clean = c.title;
      try { clean = (typeof cleanTitle === 'function' && cleanTitle(c.title)) || c.title; } catch (e) { log('[fork:auto-art] cleanTitle falhou:', e.message); }
      const ents = [c.title, clean].map(t => map[String(t || '').toLowerCase()]).filter(e => e && typeof e === 'object');
      if (!ents.length) return false;
      const hit = ents.find(e => e.id);
      return hit ? missing.has(String(hit.id) + suffix) : true;
    });
  };
}

function createAutoArt({
  dataDir, log = () => {}, steamgrid, match, lookupNames = t => [t], fetch, isImageBuf,
  isGameRunning = () => false, autoEnabled = () => true, hasManualArt = null,
  onFound = () => {}, onLoaded = () => {}, onProgress = () => {},
  steamGate = null, now = () => Date.now(), delayMs = 90000, pausePollMs = 2000
} = {}) {
  const dir = dataDir ? path.join(dataDir, 'pc-auto-art') : null;
  const indexFile = dir ? path.join(dir, 'index.json') : null;
  let items = Object.create(null);
  let loaded = false, loading = null, running = null, stopped = false, inGame = false;
  let timer = null, lastShelves = null, saveTimer = null;
  const L = (...a) => { try { log('[fork:auto-art]', ...a); } catch (e) { /* o próprio logger falhou */ } };

  function load() {
    if (loading) return loading;
    loading = (async () => {
      if (!dir) { loaded = true; return; }
      const raw = await fsx.readJson(indexFile, null);
      let names = new Set();
      try { names = new Set(await fsp.readdir(dir)); } catch (e) { if (e.code !== 'ENOENT') L('pasta ilegível:', e.message); }
      const next = Object.create(null);
      const src = raw && raw.items && typeof raw.items === 'object' ? raw.items : {};
      for (const [k, v] of Object.entries(src)) {
        if (!v || typeof v !== 'object' || typeof k !== 'string' || !k || k.length > 200) continue;
        if (typeof v.f === 'string' && FILE_RE.test(v.f) && names.has(v.f)) next[k] = { f: v.f, src: 'steamgriddb', at: +v.at || 0 };
        else if (Number.isFinite(+v.miss) && +v.miss > 0) next[k] = { miss: +v.miss };
      }
      // restos de gravação interrompida (só os nossos)
      for (const n of names) if (/\.tmp-[a-f0-9]+$/.test(n)) fsp.unlink(path.join(dir, n)).catch(e => L('tmp não removido:', e.message));
      items = next; loaded = true;
      // a estante pode ter sido montada antes do índice: se algum jogo dela tem capa ou fundo aqui, pede para remontar
      const late = (lastShelves || []).some(sh => sh && Array.isArray(sh.games) && sh.games.some(g => g && g.id && ((!(g.art && g.art.front) && coverFor(g.id)) || (!(g.art && g.art.hero) && heroFor(g.id)))));
      if (late) { try { onLoaded(); } catch (e) { L('onLoaded falhou:', e.message); } }
    })().catch(e => { L('índice não carregado:', e.message); loaded = true; });
    return loading;
  }

  // capa nova: grava já (o app pode fechar em seguida); "não achou": junta vários numa gravação
  function saveSoon(ms = 1500) {
    if (!indexFile) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const keys = Object.keys(items);
      if (keys.length > MAX_ITEMS) { // sai primeiro o "não achou" mais antigo
        keys.filter(k => items[k].miss).sort((a, b) => items[a].miss - items[b].miss).slice(0, keys.length - MAX_ITEMS).forEach(k => delete items[k]);
      }
      fsx.writeJsonAtomic(indexFile, { v: 1, items }).catch(e => L('índice não gravado:', e.message));
    }, ms);
    if (saveTimer.unref) saveTimer.unref();
  }

  function coverFor(id) {
    if (!loaded || !dir || !id) return null;
    const it = items[String(id).slice(0, 200)];
    return it && it.f ? path.join(dir, it.f) : null;
  }

  function heroFor(id) {
    if (!loaded || !dir || !id) return null;
    const it = items['hero:' + String(id).slice(0, 200)];
    return it && it.f ? path.join(dir, it.f) : null;
  }

  // → 'ok' (Buffer em .buf) | 'bad' (404, não é imagem, grande demais) | 'net'
  async function download(url) {
    if (!SGDB_URL.test(url) || url.length > 600) return { r: 'bad' };
    for (let i = 0; ; i++) {
      let res;
      try { res = await fetch(url, { headers: { 'User-Agent': 'Orbitals' }, signal: AbortSignal.timeout(DL_MS), cache: 'no-store' }); }
      catch (e) { if (i === 0) { await sleep(1200); continue; } return { r: 'net' }; }
      if (res.status >= 500 || res.status === 429) { if (i === 0) { await sleep(1200); continue; } return { r: 'net' }; }
      if (!res.ok) return { r: 'bad' };
      // redirect para fora do SteamGridDB: o conteúdo não é baixado
      if (res.url && !SGDB_URL.test(res.url)) { cancelBody(res); return { r: 'bad' }; }
      const len = +(res.headers && res.headers.get && res.headers.get('content-length')) || 0;
      if (len > MAX_BYTES) { cancelBody(res); return { r: 'bad' }; }
      let buf;
      try { buf = await readCapped(res, MAX_BYTES); }
      catch (e) { if (i === 0) { await sleep(1200); continue; } return { r: 'net' }; }
      if (!buf || buf.length < 1024 || !isImageBuf(buf)) return { r: 'bad' };
      const ext = extOf(buf), dims = ext ? imageSize(buf, ext) : null;
      // dimensões reais (não as que a API declara): uma "capa" de 30000 px travaria a tela ao decodificar
      if (!dims || dims.w > MAX_SIDE || dims.h > MAX_SIDE || dims.w * dims.h > MAX_PIXELS) return { r: 'bad' };
      return { r: 'ok', buf, ext };
    }
  }

  async function writeCover(id, buf, ext) {
    const name = hashId(id) + '.' + ext, dest = path.join(dir, name);
    const tmp = dest + '.tmp-' + crypto.randomBytes(4).toString('hex');
    await fsp.mkdir(dir, { recursive: true });
    try { await fsp.writeFile(tmp, buf); await fsp.rename(tmp, dest); }
    catch (e) { await fsp.unlink(tmp).catch(e2 => L('tmp não removido:', e2.message)); throw e; }
    return name;
  }

  async function posterList(c) {
    const fn = c.kind === 'hero' ? steamgrid.heroes : steamgrid.grids;
    if (typeof fn !== 'function') return [];
    if (c.appid) return fn(0, c.appid);
    const names = (lookupNames(c.title) || [c.title]).filter(Boolean);
    const gid = await steamgrid.gameId({ title: c.title, names: names.length ? names : [c.title] }, match);
    return gid ? fn(gid) : [];
  }

  // jogo aberto: espera, sem rede nem disco (checado antes de cada jogo, de cada download e de cada gravação)
  async function waitIdle() { while ((inGame || isGameRunning()) && !stopped) await sleep(pausePollMs); }

  // uma rodada sobre a lista dada; devolve { got, missed, aborted }
  async function runOnce(shelves) {
    const rep = { got: 0, missed: 0, aborted: '' };
    if (!dir || !steamgrid || typeof fetch !== 'function') return rep;
    await load();
    if (!autoEnabled() || !steamgrid.enabled()) return rep;
    let coversList = pickCandidates(shelves, items, now(), { kind: 'cover' });
    if (coversList.length && steamGate) coversList = await steamGate(coversList, 'cover');
    let heroesList = typeof steamgrid.heroes === 'function'
      ? pickCandidates(shelves, items, now(), { kind: 'hero', hasManual: hasManualArt })
      : [];
    if (heroesList.length && steamGate) heroesList = await steamGate(heroesList, 'hero');
    const list = coversList.concat(heroesList).slice(0, MAX_PER_RUN);
    if (!list.length) return rep;
    L('procurando arte automática para', list.length, 'item(ns)');
    let done = 0;
    const emitProgress = (runningNow, title = '') => {
      try {
        onProgress({
          running: !!runningNow,
          done,
          total: list.length,
          found: rep.got,
          missed: rep.missed,
          aborted: rep.aborted || '',
          title: String(title || '').slice(0, 80)
        });
      } catch (e) { L('onProgress falhou:', e.message); }
    };
    emitProgress(true);
    try {
      await fsx.mapLimit(list, CONCURRENCY, async c => {
        if (stopped || rep.aborted) return;
        await waitIdle();
        if (stopped || rep.aborted) return;
        if (hasManualArt && hasManualArt(c.id, c.kind)) return;
        try {
          const posters = (await posterList(c)).filter(p => p && typeof p.url === 'string').slice(0, 3);
          for (const p of posters) {
            await waitIdle();
            if (stopped || rep.aborted) return;
            if (hasManualArt && hasManualArt(c.id, c.kind)) return;
            const d = await download(p.url);
            if (d.r === 'net') { rep.aborted = 'net'; return; }
            if (d.r !== 'ok') continue;
            await waitIdle();
            const key = c.key || c.id;
            if (stopped || (items[key] && items[key].f) || (hasManualArt && hasManualArt(c.id, c.kind))) return;
            const f = await writeCover(key, d.buf, d.ext);
            items[key] = { f, src: 'steamgriddb', at: now() };
            rep.got++; done++; saveSoon(0);
            emitProgress(true, c.title);
            return;
          }
          const key = c.key || c.id;
          items[key] = { miss: now() }; rep.missed++; done++; saveSoon();
          emitProgress(true, c.title);
        } catch (e) {
          if (e && ABORT_CODES.has(e.code)) { rep.aborted = e.code; return; } // rede, limite ou chave: para sem marcar nada
          done++;
          emitProgress(true, c.title);
          L('falhou para', c.title, '-', e && e.message);
        }
      });
    } finally {
      emitProgress(false);
    }
    L('rodada:', rep.got, 'arte(s),', rep.missed, 'sem correspondência', rep.aborted ? '(parou: ' + rep.aborted + ')' : '');
    if (rep.got || rep.missed) {
      try { onFound(rep); } catch (e) { L('onFound falhou:', e.message); }
    }
    return rep;
  }

  function schedule(shelves) {
    if (stopped) return;
    lastShelves = shelves;
    if (timer) return; // já marcada: só a estante mais nova vale (não adia a rodada a cada remontagem)
    timer = setTimeout(() => {
      timer = null;
      if (running) { running.then(() => schedule(lastShelves)); return; } // uma rodada por vez
      running = runOnce(lastShelves)
        .catch(e => { L('rodada falhou:', e.message); })
        .finally(() => { running = null; });
    }, delayMs);
    if (timer.unref) timer.unref();
  }

  function setInGame(v) { inGame = !!v; }
  function stop() {
    stopped = true; clearTimeout(timer); timer = null;
    if (saveTimer) { // índice pendente: grava agora, senão as capas baixadas ficam sem registro
      clearTimeout(saveTimer); saveTimer = null;
      return fsx.writeJsonAtomic(indexFile, { v: 1, items }).catch(e => L('índice não gravado ao parar:', e.message));
    }
    return Promise.resolve();
  }

  return { dir, load, coverFor, heroFor, schedule, runOnce, setInGame, stop, _t: { items: () => items } };
}

module.exports = { createAutoArt, createSteamGate, pickCandidates, ELIGIBLE, _imageSize: imageSize };
