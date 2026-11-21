'use strict';
// [FORK] Game News aggregator (Playnite-style):
// 1) Official Steam News API for games in the user's Steam library (no API key needed)
// 2) PT-BR & global gaming RSS feeds
// Cached to <userData>/news-cache.json (30 min TTL) so UI stays instant.

const fs = require('fs');
const path = require('path');

let cacheFile = null;
let log = () => {};
const CACHE_TTL_MS = 30 * 60 * 1000;

const RSS_FEEDS = [
  { id: 'ign-br', name: 'IGN Brasil', url: 'https://br.ign.com/feed.xml', lang: 'pt-BR' },
  { id: 'eurogamer-pt', name: 'Eurogamer PT', url: 'https://www.eurogamer.pt/feed/news', lang: 'pt-BR' },
  { id: 'gematsu', name: 'Gematsu', url: 'https://www.gematsu.com/feed', lang: 'en' }
];

function init(opts = {}) {
  if (opts.userDataDir) cacheFile = path.join(opts.userDataDir, 'news-cache.json');
  if (opts.log) log = opts.log;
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
    const desc = stripMarkup(tag('description') || tag('summary') || tag('content:encoded') || tag('content'));
    const image = extractImageFromItem(block);
    if (!title || !/^https?:\/\//i.test(link)) continue;
    items.push({
      id: `${feedMeta.id}:${link}`,
      kind: 'rss',
      source: feedMeta.name,
      lang: feedMeta.lang,
      title: title.slice(0, 180),
      summary: desc.slice(0, 420),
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
    return await res.text();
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
    const url = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appid}&count=2&maxlength=420&format=json`;
    const txt = await fetchWithTimeout(url, 6000);
    const json = JSON.parse(txt);
    const list = (json && json.appnews && json.appnews.newsitems) || [];
    for (const it of list) {
      if (!it || !it.title || !it.url) continue;
      out.push({
        id: `steam:${appid}:${it.gid || it.url}`,
        kind: 'game',
        source: it.feedlabel || 'Steam News',
        lang: 'en',
        title: stripMarkup(it.title).slice(0, 180),
        summary: stripMarkup(it.contents || '').slice(0, 420),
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

function readCache() {
  if (!cacheFile) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (parsed && Array.isArray(parsed.items)) return parsed;
  } catch {}
  return null;
}

function writeCache(payload) {
  if (!cacheFile) return;
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    const tmp = `${cacheFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload));
    fs.renameSync(tmp, cacheFile);
  } catch {}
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

async function getNews(opts = {}) {
  const force = !!opts.force;
  const cached = readCache();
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
      if (!x || !x.url || seen.has(x.url)) return false;
      seen.add(x.url);
      return true;
    })
    .sort((a, b) => (b.dateMs || 0) - (a.dateMs || 0))
    .slice(0, 48);

  if (merged.length > 0) {
    const payload = { fetchedAt: Date.now(), items: merged };
    writeCache(payload);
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
  parseRssXml,
  stripMarkup
};
