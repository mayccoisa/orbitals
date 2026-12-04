'use strict';
// [FORK] Leitura da matéria completa dentro do app (docs/CONSOLE-AJUSTES-PLAN.md, ajuste 2b).
// A tela pede por id de notícia que o main já conhece (nunca uma URL vinda da tela). A página é baixada aqui:
// só https (redirect também), timeout, limite de tamanho, só text/html, sem executar nada: o HTML vira uma lista de
// blocos de texto e imagens por expressão regular (estilo modo leitura). As imagens vão para <userData>/news-leitura,
// servida por bsfile:, apagada na abertura e no fechamento do app; o texto fica só em memória por 1 hora. Nada disso
// entra no cache de notícias nem no histórico.

const fsp = require('fs/promises');
const path = require('path');

const MAX_HTML = 2.5 * 1024 * 1024;
const TTL_MS = 60 * 60 * 1000;
const MAX_IMAGES = 12;
const MAX_BLOCKS = 200;
const MIN_TEXT = 400;

const DROP = /<(script|style|noscript|template|svg|iframe|form|button|nav|header|footer|aside|select|object|video|audio|canvas)\b[\s\S]*?<\/\1\s*>/gi;
const BLOCK = /<(p|h[1-4]|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1\s*>|<img\b([^>]*)>/gi;
const JUNK_IMG = /(logo|avatar|icon|sprite|pixel|badge|emoji|gravatar|spacer|tracking|\.svg(\?|$))/i;

function attr(attrs, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs || '');
  return m ? (m[2] != null ? m[2] : m[3] != null ? m[3] : m[4] || '') : '';
}
function meta(html, prop) {
  const re = new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${prop}["'][^>]*>`, 'i');
  const m = re.exec(html);
  return m ? attr(m[0], 'content') : '';
}

// a região com mais texto de parágrafo: <article>, senão <main>, senão o <body>
function pickRegion(html) {
  const score = s => (s.match(/<p\b[^>]*>[\s\S]*?<\/p\s*>/gi) || []).reduce((n, p) => n + p.length, 0);
  let best = '', bestScore = 0;
  for (const tag of ['article', 'main']) {
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, 'gi');
    let m;
    while ((m = re.exec(html))) { const sc = score(m[1]); if (sc > bestScore) { best = m[1]; bestScore = sc; } }
    if (bestScore > MIN_TEXT) return best;
  }
  const body = /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(html);
  return body ? body[1] : html;
}

// Puro: HTML + URL final -> { title, site, blocks: [{ t: 'h'|'p'|'li'|'quote'|'img', text?, src? }] }
function extractArticle(html, baseUrl, strip) {
  const raw = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ');
  let host = '';
  try { host = new URL(baseUrl).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
  const title = strip(meta(raw, 'og:title') || ((/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(raw) || [])[1] || '')).slice(0, 220);
  const site = strip(meta(raw, 'og:site_name')).slice(0, 80) || host;
  const region = pickRegion(raw.replace(DROP, ' '));
  const blocks = [];
  const seen = new Set();
  let imgs = 0, m;
  BLOCK.lastIndex = 0;
  while ((m = BLOCK.exec(region)) && blocks.length < MAX_BLOCKS) {
    if (m[1]) {
      const tag = m[1].toLowerCase();
      const text = strip(m[2]).slice(0, 4000);
      const t = tag[0] === 'h' ? 'h' : tag === 'li' ? 'li' : tag === 'blockquote' ? 'quote' : 'p';
      if (!text || (t === 'p' && text.length < 25) || (t === 'li' && text.length < 15) || seen.has(text) || text === title) continue;
      seen.add(text);
      blocks.push({ t, text });
    } else if (imgs < MAX_IMAGES) {
      const a = m[3] || '';
      const src = attr(a, 'data-src') || attr(a, 'data-lazy-src') || attr(a, 'src');
      const w = Number(attr(a, 'width')) || 0;
      if (!src || /^data:/i.test(src) || JUNK_IMG.test(src) || (w && w < 200)) continue;
      let abs = '';
      try { abs = new URL(src, baseUrl).href; } catch (e) { continue; }
      if (!/^https:\/\//i.test(abs) || seen.has(abs)) continue;
      seen.add(abs);
      imgs++;
      blocks.push({ t: 'img', src: abs, alt: strip(attr(a, 'alt')).slice(0, 200) });
    }
  }
  return { title, site, blocks };
}

function textLength(blocks) { return blocks.reduce((n, b) => n + (b.text ? b.text.length : 0), 0); }

function charsetOf(contentType, buf) {
  const h = /charset=([\w-]+)/i.exec(contentType || '');
  if (h) return h[1].toLowerCase();
  const m = /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString('latin1'));
  return m ? m[1].toLowerCase() : 'utf-8';
}

function createNewsReader({ dataDir, lookupUrl, localizeImage, readCapped, strip, log = () => {}, fetchImpl = (...a) => fetch(...a), now = () => Date.now() }) {
  const dir = dataDir ? path.join(dataDir, 'news-leitura') : null;
  const cache = new Map(); // id -> { at, result }
  const L = (...a) => { try { log('[fork:news-reader]', ...a); } catch (e) { /* o próprio logger falhou */ } };

  async function clear() {
    cache.clear();
    if (dir) await fsp.rm(dir, { recursive: true, force: true }).catch(e => L('limpeza falhou:', e.message));
  }

  async function read(id) {
    const key = String(id || '').slice(0, 600);
    const url = key ? lookupUrl(key) : '';
    if (!url) return { ok: false, reason: 'unknown', error: 'Esta notícia não está mais na lista. Atualize as notícias.' };
    if (!/^https:\/\//i.test(url)) return { ok: false, reason: 'scheme', url: '', error: 'Endereço da matéria não é seguro (só https).' };
    for (const [k, v] of cache) if (now() - v.at > TTL_MS) cache.delete(k);
    const hit = cache.get(key);
    if (hit) return hit.result;
    let res, buf;
    try {
      res = await fetchImpl(url, { signal: AbortSignal.timeout(9000), redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 OrbitalsReader/1.0', Accept: 'text/html,application/xhtml+xml' } });
      if (!res.ok) return { ok: false, reason: 'http', url, error: `O site respondeu com erro ${res.status}.` };
      if (!/^https:\/\//i.test(res.url || url)) return { ok: false, reason: 'scheme', url, error: 'O site redirecionou para um endereço inseguro.' };
      const type = String(res.headers.get('content-type') || '').toLowerCase();
      if (type && !/text\/html|application\/xhtml/.test(type)) return { ok: false, reason: 'type', url, error: 'O endereço não é uma página de texto.' };
      if (Number(res.headers.get('content-length') || 0) > MAX_HTML) return { ok: false, reason: 'size', url, error: 'A página é grande demais para ler no app.' };
      buf = await readCapped(res, MAX_HTML);
      if (!buf) return { ok: false, reason: 'size', url, error: 'A página é grande demais para ler no app.' };
    } catch (e) {
      L('download falhou:', url.slice(0, 120), e.message);
      return { ok: false, reason: 'net', url, error: 'Não foi possível baixar a matéria. Confira a internet.' };
    }
    let html;
    try { html = new TextDecoder(charsetOf(res.headers.get('content-type'), buf)).decode(buf); } catch (e) { html = buf.toString('utf8'); }
    const art = extractArticle(html, res.url || url, strip);
    if (textLength(art.blocks) < MIN_TEXT) return { ok: false, reason: 'extract', url, error: 'Não deu para separar o texto desta matéria.' };
    if (dir) {
      await fsp.mkdir(dir, { recursive: true }).catch(e => L('pasta:', e.message));
      for (const b of art.blocks) {
        if (b.t !== 'img') continue;
        const loc = await localizeImage(b.src, dir).catch(e => { L('imagem:', e.message); return { url: '' }; });
        b.src = loc && loc.url ? loc.url : '';
      }
    }
    const result = { ok: true, url, title: art.title, site: art.site, blocks: art.blocks.filter(b => b.t !== 'img' || b.src) };
    cache.set(key, { at: now(), result });
    return result;
  }

  return { dir, read, clear, _t: { cache } };
}

module.exports = { createNewsReader, extractArticle, pickRegion, charsetOf };
