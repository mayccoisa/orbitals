'use strict';
// [FORK] Game News aggregator (Playnite-style):
// 1) Official Steam News API for games in the user's Steam library (no API key needed)
// 2) PT-BR & global gaming RSS feeds
// Cached to <userData>/news-cache.json (30 min TTL) so UI stays instant.
// Article images come from any site, so they are downloaded here (size/type checked) and served to the
// page from <userData>/news-img through bsfile:// — the page's CSP never has to allow arbitrary hosts.

const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const fsx = require('./util/fsx');
const { isAllowedNews } = require('./news-lang'); // [FORK] CONSOLE-AJUSTES-PLAN 2a: só pt, en, es

let cacheFile = null;
let imgDir = null;
let fileUrl = null;
let log = () => {};
const IMG_MAX_BYTES = 3 * 1024 * 1024;
const IMG_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const CACHE_TTL_MS = 30 * 60 * 1000;

const RSS_FEEDS = [
  { id: 'ign-br', name: 'IGN Brasil', url: 'https://br.ign.com/feed.xml', lang: 'pt-BR' },
  { id: 'eurogamer-pt', name: 'Eurogamer PT', url: 'https://www.eurogamer.pt/feed/news', lang: 'pt-BR' },
  { id: 'gematsu', name: 'Gematsu', url: 'https://www.gematsu.com/feed', lang: 'en' }
];

function init(opts = {}) {
  if (opts.userDataDir) {
    cacheFile = path.join(opts.userDataDir, 'news-cache.json');
    imgDir = path.join(opts.userDataDir, 'news-img');
  }
  if (opts.fileUrl) fileUrl = opts.fileUrl;
  if (opts.log) log = opts.log;
}

const imageDir = () => imgDir;

// The body is read as a stream and dropped as soon as it passes `max` bytes: a server that sends no
// Content-Length can't fill the main process' memory.
async function readCapped(res, max) {
  if (!res.body) return null;
  const reader = res.body.getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel().catch(() => {}); return null; }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts, total);
}

// https image -> { url: bsfile url, name: file name } (url '' when it can't be fetched safely)
async function localizeImage(url, dir = imgDir) { // (dir: the article reader keeps its images apart)
  const u = String(url || '');
  const none = { url: '', name: '' };
  if (!/^https:\/\//i.test(u) || !dir || !fileUrl) return none;
  const key = crypto.createHash('sha1').update(u).digest('hex').slice(0, 24);
  for (const ext of Object.values(IMG_TYPES)) {
    const p = path.join(dir, key + ext);
    if (await fsx.exists(p)) return { url: fileUrl(p), name: key + ext };
  }
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'BoxshelfFork-News/1.0' } });
    // a redirect may only land on another https address (never http://192.168.x.x on the local network)
    if (!res.ok || !/^https:\/\//i.test(res.url || u)) return none;
    const type = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const ext = IMG_TYPES[type];
    const len = Number(res.headers.get('content-length') || 0);
    if (!ext || len > IMG_MAX_BYTES) return none;
    const buf = await readCapped(res, IMG_MAX_BYTES);
    if (!buf || !buf.length) return none;
    await fsp.mkdir(dir, { recursive: true });
    const out = path.join(dir, key + ext);
    const tmp = `${out}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    await fsp.writeFile(tmp, buf);
    await fsp.rename(tmp, out).catch(async e => { await fsp.unlink(tmp).catch(() => {}); if (!(await fsx.exists(out))) throw e; });
    return { url: fileUrl(out), name: key + ext };
  } catch (e) {
    log('[fork:news] image skipped:', u.slice(0, 120), e.message);
    return none;
  }
}

// keep only the images the current list uses
async function pruneImages(keepNames) {
  if (!imgDir) return;
  const keep = new Set(keepNames);
  let names = [];
  try { names = await fsp.readdir(imgDir); } catch { return; }
  await fsx.mapLimit(names.filter(n => !keep.has(n)), 8, n => fsp.unlink(path.join(imgDir, n)).catch(() => {}));
}

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  hellip: '…', bull: '•', middot: '·', ordm: 'º', ordf: 'ª', copy: '©', reg: '®', trade: '™', euro: '€',
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', auml: 'ä',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë',
  iacute: 'í', igrave: 'ì', icirc: 'î', iuml: 'ï',
  oacute: 'ó', ograve: 'ò', ocirc: 'ô', otilde: 'õ', ouml: 'ö',
  uacute: 'ú', ugrave: 'ù', ucirc: 'û', uuml: 'ü',
  ccedil: 'ç', ntilde: 'ñ',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã', Auml: 'Ä',
  Eacute: 'É', Egrave: 'È', Ecirc: 'Ê', Euml: 'Ë',
  Iacute: 'Í', Igrave: 'Ì', Icirc: 'Î', Iuml: 'Ï',
  Oacute: 'Ó', Ograve: 'Ò', Ocirc: 'Ô', Otilde: 'Õ', Ouml: 'Ö',
  Uacute: 'Ú', Ugrave: 'Ù', Ucirc: 'Û', Uuml: 'Ü',
  Ccedil: 'Ç', Ntilde: 'Ñ'
};

function decodeOnePass(s) {
  return s
    .replace(/&#(\d+);/g, (_m, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ''; } })
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ''; } })
    .replace(/&([a-zA-Z0-9]+);/g, (m, name) => (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : m));
}

function decodeEntities(str) {
  const clean = String(str || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Run two passes for double-encoded RSS descriptions (e.g. &amp;ccedil; -> &ccedil; -> ç)
  return decodeOnePass(decodeOnePass(clean));
}

function stripMarkup(str) {
  return decodeEntities(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[(?:img|url|b|i|u|h[1-6]|list|\*|quote|code|spoiler|previewyoutube|table|tr|td|th)[^\]]*\]/gi, ' ')
    .replace(/\[\/[a-z0-9*]+\]/gi, ' ')
    .replace(/\{STEAM_CLAN_IMAGE\}\/[^\s]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatArticleBody(str) {
  return decodeEntities(str)
    .replace(/\{STEAM_CLAN_IMAGE\}\/[^\s"'<>\]]+/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, '\n\n')
    .replace(/\[\/?(?:h[1-6]|list|quote|p)[^\]]*\]/gi, '\n\n')
    .replace(/\[\*\]/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[[^\]]+\]/g, ' ')
    .split(/\r?\n/)
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractImageFromItem(block) {
  const m1 = /<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i.exec(block);
  if (m1) return decodeEntities(m1[1]);
  const m2 = /<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i.exec(block);
  if (m2) return decodeEntities(m2[1]);
  const m3 = /<img[^>]+src=["']([^"']+)["']/i.exec(decodeEntities(block));
  if (m3 && /^https?:\/\//i.test(m3[1])) return m3[1];
  return '';
}

function parseRssXml(xml, feedMeta) {
  const items = [];
  const raw = String(xml || '');
  const tagRe = /<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi;
  let m;
  while ((m = tagRe.exec(raw)) && items.length < 10) {
    const block = m[0];
    const tag = name => {
      const r = new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
      return r ? r[1].trim() : '';
    };
    const title = stripMarkup(tag('title'));
    let link = decodeEntities(tag('link'));
    if (!link) {
      const lm = /<link[^>]+href=["']([^"']+)["']/i.exec(block);
      if (lm) link = decodeEntities(lm[1]);
    }
    const pubRaw = tag('pubDate') || tag('published') || tag('updated') || tag('dc:date');
    const dateMs = Date.parse(pubRaw) || Date.now();
    const rawBody = tag('content:encoded') || tag('content') || tag('description') || tag('summary');
    const desc = stripMarkup(tag('description') || tag('summary') || tag('content:encoded') || tag('content'));
    const body = formatArticleBody(rawBody);
    const image = extractImageFromItem(block);
    if (!title || !/^https?:\/\//i.test(link)) continue;
    items.push({
      id: `${feedMeta.id}:${link}`,
      kind: 'rss',
      source: feedMeta.name,
      lang: feedMeta.lang,
      title: title.slice(0, 180),
      summary: desc.slice(0, 420),
      body: (body || desc).slice(0, 15000),
      url: link,
      image,
      dateMs,
      gameTitle: '',
      appid: ''
    });
  }
  return items;
}

async function fetchWithTimeout(url, timeoutMs = 6500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      headers: { 'User-Agent': 'MeuHub-BoxshelfFork/1.0 (+https://github.com/sassiestrhihno/boxshelf-source)' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await readCapped(res, 4 * 1024 * 1024); // a feed or API answer is never this big
    if (!buf) throw new Error('resposta grande demais');
    return buf.toString('utf8');
  } finally {
    clearTimeout(t);
  }
}

async function fetchSteamGameNews(steamGames = []) {
  const picked = steamGames.slice(0, 8);
  const out = [];
  await Promise.allSettled(picked.map(async g => {
    const appid = String(g.appid || '');
    if (!/^\d+$/.test(appid)) return;
    const url = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appid}&count=2&maxlength=0&format=json`;
    const txt = await fetchWithTimeout(url, 6000);
    const json = JSON.parse(txt);
    const list = (json && json.appnews && json.appnews.newsitems) || [];
    for (const it of list) {
      if (!it || !it.title || !it.url) continue;
      const cleanSummary = stripMarkup(it.contents || '').slice(0, 420);
      const fullBody = formatArticleBody(it.contents || '') || cleanSummary;
      out.push({
        id: `steam:${appid}:${it.gid || it.url}`,
        kind: 'game',
        source: it.feedlabel || 'Steam News',
        lang: 'en',
        title: stripMarkup(it.title).slice(0, 180),
        summary: cleanSummary,
        body: fullBody.slice(0, 15000),
        url: String(it.url),
        image: (g.art && (g.art.hero || g.art.front)) || '',
        dateMs: Number(it.date || 0) * 1000,
        gameId: g.id || `steam-${appid}`,
        gameTitle: g.title || '',
        appid
      });
    }
  }));
  return out;
}

async function fetchRssNews() {
  const out = [];
  await Promise.allSettled(RSS_FEEDS.map(async feed => {
    try {
      const xml = await fetchWithTimeout(feed.url, 6500);
      out.push(...parseRssXml(xml, feed));
    } catch (e) {
      log('news RSS skip', feed.id, e.message);
    }
  }));
  return out;
}

async function readCache() {
  if (!cacheFile) return null;
  const parsed = await fsx.readJson(cacheFile, null);
  return parsed && Array.isArray(parsed.items) ? parsed : null;
}

async function writeCache(payload) {
  if (!cacheFile) return;
  try { await fsx.writeJsonAtomic(cacheFile, payload); } catch (e) { log('[fork:news] cache write failed:', e.message); }
}

function pickRelevantSteamGames(shelves = [], activityStats = {}, favorites = []) {
  const favSet = new Set(favorites || []);
  const candidates = [];
  for (const sh of shelves || []) {
    for (const g of sh.games || []) {
      if (!g || !g.appid) continue;
      const st = activityStats[g.id] || {};
      const score = (favSet.has(g.id) ? 1e9 : 0) + (st.lastMs || 0) / 1000 + (st.totalSec || 0) * 10;
      candidates.push({ g, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.map(x => x.g);
}

// id -> url of every item the page was given: the reader only opens what the main already listed
const knownUrls = new Map();
function remember(items) { for (const it of items || []) if (it && it.id && it.url) knownUrls.set(String(it.id), String(it.url)); if (knownUrls.size > 400) { const keys = [...knownUrls.keys()]; for (const k of keys.slice(0, keys.length - 400)) knownUrls.delete(k); } }
const urlOf = id => knownUrls.get(String(id)) || '';

async function getNews(opts = {}) {
  const force = !!opts.force;
  const cached = await readCache();
  // (a cache written before images were served locally: remote images would be blocked by the CSP)
  if (cached) for (const it of cached.items) if (it && it.image && !/^bsfile:/i.test(it.image)) it.image = '';
  if (cached) cached.items = cached.items.filter(isAllowedNews); // (a cache from before the language filter)
  if (cached) remember(cached.items);
  if (!force && cached && (Date.now() - Number(cached.fetchedAt || 0)) < CACHE_TTL_MS && cached.items.length > 0) {
    return { ok: true, cached: true, fetchedAt: cached.fetchedAt, items: cached.items };
  }

  const steamGames = pickRelevantSteamGames(opts.shelves, opts.activityStats, opts.favorites);
  const [gameNews, rssNews] = await Promise.all([
    fetchSteamGameNews(steamGames),
    fetchRssNews()
  ]);

  const seen = new Set();
  const merged = [...gameNews, ...rssNews]
    .filter(x => {
      if (!x || !x.url || seen.has(x.url) || !isAllowedNews(x)) return false;
      seen.add(x.url);
      return true;
    })
    .sort((a, b) => (b.dateMs || 0) - (a.dateMs || 0))
    .slice(0, 48);

  // images: library art (bsfile:) stays; anything from the web is downloaded and served locally
  const usedImages = [];
  await fsx.mapLimit(merged, 6, async it => {
    if (/^bsfile:/i.test(it.image || '')) return;
    const loc = await localizeImage(it.image);
    it.image = loc.url;
    if (loc.name) usedImages.push(loc.name);
  });

  remember(merged);
  if (merged.length > 0) {
    const payload = { fetchedAt: Date.now(), items: merged };
    await writeCache(payload);
    pruneImages(usedImages).catch(e => log('[fork:news] prune failed:', e.message));
    return { ok: true, cached: false, ...payload };
  }

  if (cached && cached.items.length > 0) {
    return { ok: true, cached: true, stale: true, fetchedAt: cached.fetchedAt, items: cached.items };
  }
  return { ok: true, cached: false, fetchedAt: Date.now(), items: [] };
}

module.exports = {
  init,
  getNews,
  imageDir,
  urlOf,
  localizeImage,
  readCapped,
  parseRssXml,
  stripMarkup,
  formatArticleBody
};
