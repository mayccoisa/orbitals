'use strict';
const { t } = require('./i18n');
// [FORK] Repack Hub Backend (main/fork/repack-hub.js)
// Zero-dependency Node/Electron port of Repack Hub (FitGirl + SkidRow + DNS-over-HTTPS + qBittorrent Web UI):
//   - Pure-Node HTML parsers (no cheerio dependency needed -> 100% compatible with Meu Hub source.zip self-updater)
//   - Stale-while-revalidate disk cache + pagination ("Carregar mais") + on-demand post detail & screenshots
//   - DNS-over-HTTPS (Cloudflare 1.1.1.1 + Google 8.8.8.8) to resolve domains blocked by ISP DNS
//   - Optional qBittorrent Web UI integration (/api/v2/auth/login + /api/v2/torrents/add) with system magnet fallback

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const dns = require('dns');
const net = require('net');
const http = require('http');
const https = require('https');
const zlib = require('zlib');
const fsx = require('./util/fsx');
const { isInside } = require('./util/safe-path');

const PLAYNITE_REPACKHUB_ID = '482d4fda-1507-46f5-a304-c300b1924f86';
const FITGIRL_BASE = 'https://fitgirl-repacks.site/';
const SKIDROW_BASE = 'https://www.skidrowreloaded.com/';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX_BODY_BYTES = 12 * 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const DNS_TTL_MS = 10 * 60 * 1000;

// [FORK] R2 da revisão da 1.28.0: endereço que não é da internet pública (loopback, rede privada, link-local, CGNAT,
// multicast, não especificado), em IPv4, IPv6 ou IPv4 dentro de IPv6 (::ffff:a.b.c.d e ::ffff:7f00:1)
function isPrivateIp(addr) {
  const a = String(addr || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const v = net.isIP(a);
  if (v === 4) {
    const p = a.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 || (p[0] === 169 && p[1] === 254)
      || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
  }
  if (v !== 6) return true; // não é IP: quem chama já devia ter resolvido
  const mapped = /^(?:0{0,4}:){0,5}:?ffff:(.+)$/.exec(a) || /^::(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (mapped) {
    const t = mapped[1];
    if (net.isIP(t) === 4) return isPrivateIp(t);
    const hx = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(t);
    if (hx) { const x = parseInt(hx[1], 16), y = parseInt(hx[2], 16); return isPrivateIp([x >> 8, x & 255, y >> 8, y & 255].join('.')); }
    return true;
  }
  if (a === '::' || a === '::1') return true;
  const first = parseInt(a.split(':')[0] || '0', 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
}

function isSafePublicImageUrl(urlStr) {
  try {
    const u = new URL(String(urlStr || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    // (o hostname de IPv6 vem entre colchetes, [fd00::1]: sem tirar, nenhuma comparação de IPv6 casava)
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (net.isIP(h)) return !isPrivateIp(h);
    return true;
  } catch {
    return false;
  }
}

// [FORK] R2: o nome passa no texto, mas o DNS pode apontar para dentro da rede (ou mudar entre a checagem e a conexão).
// O lookup da imagem recusa o endereço já resolvido; vale em cada salto de redirecionamento, que passa pelo mesmo lookup.
function makePublicLookup(resolve) {
  return (hostname, options, callback) => {
    if (typeof options === 'function') { callback = options; options = {}; }
    Promise.resolve().then(() => resolve(hostname)).then(
      records => {
        const list = Array.isArray(records) ? records : [];
        const bad = list.find(r => isPrivateIp(r && r.address));
        if (!list.length || bad) {
          const err = new Error(`Endereço não público para ${hostname}${bad ? ': ' + bad.address : ''}`);
          err.code = 'EPRIVATEADDR';
          return callback(err);
        }
        if (options && options.all) callback(null, list);
        else callback(null, list[0].address, list[0].family);
      },
      err => callback(err)
    );
  };
}

function detectImageExt(buf, contentType) {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('image/webp')) return '.webp';
  if (ct.includes('image/png')) return '.png';
  if (ct.includes('image/gif')) return '.gif';
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return '.jpg';
  if (buf && buf.length >= 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
    if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return '.webp';
    if (buf.slice(0, 3).toString('ascii') === 'GIF') return '.gif';
  }
  return '';
}

async function fetchImageWithDoh(urlStr, { timeoutMs = 10000, maxRedirects = 4, lookup = publicLookup } = {}) {
  let current = String(urlStr || '').trim();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isSafePublicImageUrl(current)) throw new Error('URL de imagem não permitida.');
    const res = await new Promise((resolve, reject) => {
      const parsed = new URL(current);
      const isHttps = parsed.protocol === 'https:';
      const lib = isHttps ? https : http;
      const req = lib.request({
        method: 'GET',
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        lookup,
        timeout: timeoutMs,
        headers: {
          host: parsed.host,
          'user-agent': USER_AGENT,
          accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          referer: `${parsed.protocol}//${parsed.host}/`,
          connection: 'close'
        }
      }, resp => {
        const status = resp.statusCode || 0;
        const loc = resp.headers.location;
        if (status >= 300 && status < 400 && loc) {
          resp.resume();
          try { return resolve({ redirect: new URL(loc, current).href }); } catch { return reject(new Error('Redirect inválido')); }
        }
        if (status >= 400) {
          resp.resume();
          return reject(new Error(`HTTP ${status}`));
        }
        const chunks = [];
        let received = 0;
        resp.on('data', c => {
          received += c.length;
          if (received > MAX_IMAGE_BYTES) {
            resp.destroy(new Error('Imagem muito grande.'));
            return;
          }
          chunks.push(c);
        });
        resp.on('end', () => resolve({ buf: Buffer.concat(chunks), contentType: resp.headers['content-type'] || '' }));
        resp.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new Error('Tempo esgotado ao baixar imagem.')));
      req.on('error', reject);
      req.end();
    });
    if (!res.redirect) {
      const ext = detectImageExt(res.buf, res.contentType);
      if (!ext) throw new Error('Conteúdo não é uma imagem válida.');
      return { buf: res.buf, ext };
    }
    current = res.redirect;
  }
  throw new Error('Muitos redirecionamentos na imagem.');
}

const DOH_ENDPOINTS = [
  { host: '1.1.1.1', servername: 'cloudflare-dns.com', path: '/dns-query' },
  { host: '8.8.8.8', servername: 'dns.google', path: '/resolve' }
];

const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11
};

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  hellip: '…', copy: '©', reg: '®', trade: '™'
};

// ---------- Pure-Node HTML & Text Helpers ----------

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function decodeHtmlEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => {
      const low = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, low) ? NAMED_ENTITIES[low] : full;
    });
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' '));
}

function cleanText(text) {
  return decodeHtmlEntities(String(text == null ? '' : text))
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function blockTextFromHtml(html) {
  if (!html) return '';
  const withBreaks = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(withBreaks)
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map(l => l.replace(/[ \t\r]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function getAttr(tagHtml, attrName) {
  if (!tagHtml || !attrName) return '';
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const m = re.exec(tagHtml);
  if (!m) return '';
  return decodeHtmlEntities(m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]));
}

function absoluteUrl(href, base) {
  if (!href) return null;
  const raw = decodeHtmlEntities(String(href)).trim();
  if (!raw || raw.startsWith('#') || /^(javascript|data|mailto):/i.test(raw)) return null;
  try {
    return new URL(raw.startsWith('//') ? `https:${raw}` : raw, base).href;
  } catch {
    return null;
  }
}

function slugFromUrl(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function numericPostId(rawHtml) {
  const m = /post-(\d{3,})/.exec(rawHtml || '');
  return m ? Number(m[1]) : null;
}

function isoDate(value) {
  if (!value) return null;
  const text = cleanText(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const d = new Date(text);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const named = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(text);
  if (named) {
    const month = MONTHS[named[1].toLowerCase()];
    if (month != null) return new Date(Date.UTC(Number(named[3]), month, Number(named[2]), 12)).toISOString();
  }
  const numeric = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text);
  if (numeric) {
    return new Date(Date.UTC(Number(numeric[3]), Number(numeric[2]) - 1, Number(numeric[1]), 12)).toISOString();
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function sizeToBytes(value) {
  const m = /([\d.,]+)\s*(TB|GB|MB|KB|B)\b/i.exec(String(value || ''));
  if (!m) return null;
  const amount = Number(m[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  if (!Number.isFinite(amount)) return null;
  const unit = m[2].toUpperCase();
  const factor = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }[unit];
  return Math.round(amount * factor);
}

function normalizeMagnet(raw) {
  if (!raw) return null;
  const magnet = decodeHtmlEntities(String(raw))
    .trim()
    .replace(/^magnet:\/*\?/i, 'magnet:?')
    .replace(/\s+/g, '%20');
  if (!/^magnet:\?/i.test(magnet)) return null;
  if (!/[?&]xt=urn:btih:[a-z0-9]{32,40}/i.test(magnet)) return null;
  return magnet;
}

function infoHash(magnet) {
  const m = /xt=urn:btih:([a-z0-9]{32,40})/i.exec(magnet || '');
  return m ? m[1].toUpperCase() : null;
}

function magnetName(magnet) {
  const m = /[?&]dn=([^&]+)/i.exec(magnet || '');
  if (!m) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' '));
  } catch {
    return m[1];
  }
}

function extractBalancedBlocks(html, tagName, openPredicate) {
  const src = String(html || '');
  const blocks = [];
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, 'gi');
  const tokenRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi');

  let openMatch;
  while ((openMatch = openRe.exec(src)) !== null) {
    const openTag = openMatch[0];
    if (openPredicate && !openPredicate(openTag)) continue;

    let depth = 1;
    tokenRe.lastIndex = openMatch.index + openTag.length;
    let tok;
    while ((tok = tokenRe.exec(src)) !== null) {
      const isClose = tok[1] === '/';
      depth += isClose ? -1 : 1;
      if (depth === 0) {
        const endIdx = tok.index + tok[0].length;
        blocks.push(src.slice(openMatch.index, endIdx));
        openRe.lastIndex = endIdx;
        break;
      }
    }
  }
  return blocks;
}

function extractImageUrlFromTag(imgTag, base = FITGIRL_BASE) {
  const candidates = [
    getAttr(imgTag, 'src'),
    getAttr(imgTag, 'data-src'),
    getAttr(imgTag, 'data-lazy-src'),
    getAttr(imgTag, 'data-original')
  ];
  const srcset = getAttr(imgTag, 'srcset') || getAttr(imgTag, 'data-srcset');
  if (srcset) {
    const last = srcset.split(',').map(s => s.trim()).filter(Boolean).pop();
    if (last) candidates.push(last.split(/\s+/)[0]);
  }
  for (const cand of candidates) {
    let url = absoluteUrl(cand, base);
    if (url && /^http:\/\//i.test(url)) url = url.replace(/^http:/i, 'https:');
    if (url && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url)) return url;
  }
  return null;
}

function extractCoverFromHtml(containerHtml, base = FITGIRL_BASE) {
  const imgRe = /<img\b[^>]*>/gi;
  let fallback = null;
  let m;
  while ((m = imgRe.exec(containerHtml || '')) !== null) {
    const tag = m[0];
    const src = extractImageUrlFromTag(tag, base);
    if (!src) continue;
    if (!fallback) fallback = src;
    const width = Number(getAttr(tag, 'width') || 0);
    const cls = getAttr(tag, 'class') || '';
    if (width >= 120 || /alignleft|aligncenter|cover|poster|thumb/i.test(cls)) return src;
  }
  return fallback;
}

// ---------- FitGirl Parser ----------

function labelValue(text, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const lineRe = new RegExp(`^${escaped}\\s*:\\s*(.+)$`, 'i');
  for (const line of String(text || '').split('\n')) {
    const m = lineRe.exec(line.trim());
    if (m) return cleanText(m[1]);
  }
  const inlineRe = new RegExp(`${escaped}\\s*:\\s*([^\\n]+)`, 'i');
  const inl = inlineRe.exec(text || '');
  return inl ? cleanText(inl[1]) : null;
}

function extractSectionAfterHeading(html, headingPattern) {
  const hRe = /<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = hRe.exec(html || '')) !== null) {
    const headingText = cleanText(stripTags(m[2]));
    if (!headingPattern.test(headingText)) continue;
    const start = m.index + m[0].length;
    const rest = html.slice(start);
    const nextHeading = /<h[1-4]\b[^>]*>/i.exec(rest);
    return nextHeading ? rest.slice(0, nextHeading.index) : rest;
  }
  return '';
}

function extractFitGirlMagnet(contentHtml) {
  const torrentSection = extractSectionAfterHeading(contentHtml, /download mirrors\s*\(torrent\)/i);
  const searchPool = torrentSection ? [torrentSection, contentHtml] : [contentHtml];
  for (const chunk of searchPool) {
    const linkRe = /<a\b[^>]*href\s*=\s*(?:"(magnet:[^"]+)"|'(magnet:[^']+)')[^>]*>/gi;
    let m;
    while ((m = linkRe.exec(chunk || '')) !== null) {
      const mag = normalizeMagnet(m[1] || m[2]);
      if (mag) return mag;
    }
  }
  return null;
}

function extractFitGirlTorrentPage(contentHtml) {
  const torrentSection = extractSectionAfterHeading(contentHtml, /download mirrors\s*\(torrent\)/i);
  if (!torrentSection) return null;
  const m = /<a\b[^>]*href\s*=\s*(?:"([^"]*1337x\.to[^"]*)"|'([^']*1337x\.to[^']*)')[^>]*>/i.exec(torrentSection);
  return m ? absoluteUrl(m[1] || m[2], FITGIRL_BASE) : null;
}

function classifyFitGirl(title, slug, categories) {
  const cats = (categories || []).map(c => c.toLowerCase());
  if (/^updates?\s+digest/i.test(title) || cats.includes('updates digest')) return 'digest';
  if (/^upcoming repacks/i.test(title) || String(slug || '').startsWith('upcoming-repacks')) return 'upcoming';
  return 'game';
}

function parseFitGirlArticle(articleHtml, pageUrl = FITGIRL_BASE) {
  const hMatch = /<(h[12])\b[^>]*class\s*=\s*["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/\1>/i.exec(articleHtml);
  if (!hMatch) return null;
  const headingInner = hMatch[2];
  const aMatch = /<a\b([^>]*)>([\s\S]*?)<\/a>/i.exec(headingInner);
  const href = aMatch ? getAttr(`<a ${aMatch[1]}>`, 'href') : '';
  const url = absoluteUrl(href, pageUrl) || pageUrl;
  const title = cleanText(stripTags(aMatch ? aMatch[2] : headingInner));
  if (!url || !title) return null;

  const contentBlocks = extractBalancedBlocks(articleHtml, 'div', tag => /\bentry-content\b/i.test(getAttr(tag, 'class')));
  const contentHtml = contentBlocks[0] || articleHtml;

  const categories = [];
  const catSpanMatch = /<span\b[^>]*class\s*=\s*["'][^"']*cat-links[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(articleHtml);
  if (catSpanMatch) {
    const catLinkRe = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = catLinkRe.exec(catSpanMatch[1])) !== null) {
      const c = cleanText(stripTags(cm[1]));
      if (c) categories.push(c);
    }
  }

  const slug = slugFromUrl(url);
  const text = blockTextFromHtml(contentHtml);
  const repackSize = labelValue(text, 'Repack Size');
  const originalSize = labelValue(text, 'Original Size');
  const genres = labelValue(text, 'Genres/Tags');
  const companies = labelValue(text, 'Companies');
  const languages = labelValue(text, 'Languages');
  const repackNumber = (/#(\d{2,6})/.exec(text) || [])[1] || null;
  const magnet = extractFitGirlMagnet(contentHtml);

  const timeMatch = /<time\b([^>]*)>([\s\S]*?)<\/time>/i.exec(articleHtml);
  const dateRaw = timeMatch ? (getAttr(`<time ${timeMatch[1]}>`, 'datetime') || stripTags(timeMatch[2])) : '';
  const date = isoDate(dateRaw);

  return {
    id: `fitgirl:${slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    source: 'fitgirl',
    title,
    slug,
    url,
    cover: extractCoverFromHtml(contentHtml, FITGIRL_BASE),
    date,
    kind: classifyFitGirl(title, slug, categories),
    lossless: categories.some(c => /lossless/i.test(c)),
    categories,
    genres: genres || null,
    companies: companies || null,
    languages: languages || null,
    repackSize: repackSize || null,
    originalSize: originalSize || null,
    repackBytes: sizeToBytes(repackSize),
    repackNumber: repackNumber ? Number(repackNumber) : null,
    magnet,
    magnetName: magnetName(magnet),
    infoHash: infoHash(magnet),
    magnetSource: magnet ? 'list' : null,
    torrentPage: extractFitGirlTorrentPage(contentHtml),
    screenshots: []
  };
}

function parseFitGirlList(html, pageUrl = FITGIRL_BASE) {
  const articles = extractBalancedBlocks(html, 'article');
  const items = [];
  for (const art of articles) {
    const item = parseFitGirlArticle(art, pageUrl);
    if (item) items.push(item);
  }
  return items;
}

function parseFitGirlScreenshots(html) {
  const sec = extractSectionAfterHeading(html, /screenshots/i);
  if (!sec) return [];
  const urls = [];
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(sec)) !== null) {
    const href = absoluteUrl(getAttr(`<a ${m[1]}>`, 'href'), FITGIRL_BASE);
    if (href && /\.(jpe?g|png|webp)(\?|$)/i.test(href)) {
      urls.push(href);
    } else {
      // Sometimes screenshot links point to an image host wrapper and the thumb <img> inside is direct
      const imgMatch = /<img\b[^>]*>/i.exec(m[2]);
      if (imgMatch) {
        const thumb = extractImageUrlFromTag(imgMatch[0], FITGIRL_BASE);
        if (thumb) urls.push(thumb);
      }
    }
  }
  return [...new Set(urls)].slice(0, 12);
}

function parseFitGirlPost(html, url) {
  const articles = extractBalancedBlocks(html, 'article');
  if (!articles.length) return null;
  const wanted = String(url || '').replace(/\/+$/, '');
  let chosen = articles[0];
  for (const art of articles) {
    const parsed = parseFitGirlArticle(art, url);
    if (parsed && parsed.url && parsed.url.replace(/\/+$/, '') === wanted) {
      chosen = art;
      break;
    }
  }
  const item = parseFitGirlArticle(chosen, url);
  if (!item) return null;

  const ogMatch = /<meta\b[^>]*property\s*=\s*["']og:image["'][^>]*>/i.exec(html || '');
  if (!item.cover && ogMatch) {
    item.cover = absoluteUrl(getAttr(ogMatch[0], 'content'), url);
  }
  if (!item.magnet) {
    const mag = extractFitGirlMagnet(html);
    if (mag) {
      item.magnet = mag;
      item.magnetName = magnetName(mag);
      item.infoHash = infoHash(mag);
      item.magnetSource = 'detail';
    }
  }
  item.screenshots = parseFitGirlScreenshots(chosen || html);
  return item;
}

// ---------- SkidRow Parser ----------

function parseSkidrowList(html, pageUrl = SKIDROW_BASE) {
  // SkidRow posts sometimes have malformed nested quotes in class attributes (<div class="post class="post-643812 ...">)
  const postDivs = extractBalancedBlocks(html, 'div', tag => /\bclass\s*=\s*["'][^"']*\bpost\b/i.test(tag) && !/\bpost-(excerpt|content|meta|info|nav)/i.test(tag));
  const items = [];

  for (const block of postDivs) {
    const h2Match = /<h2\b[^>]*>[\s\S]*?<a\b([^>]*)>([\s\S]*?)<\/a>[\s\S]*?<\/h2>/i.exec(block);
    if (!h2Match) continue;
    const url = absoluteUrl(getAttr(`<a ${h2Match[1]}>`, 'href'), pageUrl);
    const title = cleanText(stripTags(h2Match[2]));
    if (!url || !title) continue;

    const slug = slugFromUrl(url);
    const numericId = numericPostId(block);

    const metaBlocks = extractBalancedBlocks(block, 'div', tag => /\bmeta\b/i.test(getAttr(tag, 'class')));
    const metaHtml = metaBlocks[0] || '';
    const metaText = cleanText(stripTags(metaHtml));
    const postedMatch = /Posted\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})/i.exec(metaText);
    const date = postedMatch ? isoDate(postedMatch[1]) : isoDate(metaText);

    const categories = [];
    const aRe = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
    let am;
    while ((am = aRe.exec(metaHtml)) !== null) {
      const c = cleanText(stripTags(am[1]));
      if (c && !/comments?/i.test(c)) categories.push(c);
    }

    const excerptBlocks = extractBalancedBlocks(block, 'div', tag => /\bpost-excerpt\b/i.test(getAttr(tag, 'class')));
    const excerptHtml = excerptBlocks[0] || block;
    const cover = extractCoverFromHtml(excerptHtml, SKIDROW_BASE);

    let summary = null;
    const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRe.exec(excerptHtml)) !== null) {
      const pTxt = cleanText(stripTags(pm[1]));
      if (pTxt.length > 45 && !/one ftp link|torrent|download|install|password/i.test(pTxt)) {
        summary = pTxt;
        break;
      }
    }

    items.push({
      id: `skidrow:${slug || numericId || title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      source: 'skidrow',
      title,
      slug,
      url,
      cover,
      date,
      kind: 'game',
      categories,
      summary,
      numericId,
      magnet: null,
      magnetName: null,
      infoHash: null,
      magnetSource: null
    });
  }

  return items;
}

// ---------- Sources Registry ----------

const SOURCES = {
  fitgirl: {
    id: 'fitgirl',
    name: 'FitGirl Repacks',
    short: 'FitGirl',
    accent: '#ff3d81',
    supportsTorrent: true,
    base: FITGIRL_BASE,
    pageUrl: page => (page <= 1 ? FITGIRL_BASE : `${FITGIRL_BASE}page/${page}/`),
    parseList: parseFitGirlList,
    parsePost: parseFitGirlPost
  },
  skidrow: {
    id: 'skidrow',
    name: 'SkidRow Reloaded',
    short: 'SkidRow',
    accent: '#7ed957',
    supportsTorrent: false,
    base: SKIDROW_BASE,
    pageUrl: page => (page <= 1 ? SKIDROW_BASE : `${SKIDROW_BASE}page/${page}/`),
    parseList: parseSkidrowList,
    parsePost: null
  }
};

// ---------- DNS-over-HTTPS + HTTP Fetcher ----------

const dnsCache = new Map();

function dohQuery(endpoint, hostname, rrType) {
  return new Promise((resolve, reject) => {
    const reqPath = `${endpoint.path}?name=${encodeURIComponent(hostname)}&type=${rrType}`;
    const req = https.request({
      method: 'GET',
      host: endpoint.host,
      servername: endpoint.servername,
      path: reqPath,
      timeout: 4500,
      headers: { accept: 'application/dns-json', host: endpoint.servername }
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const code = rrType === 'AAAA' ? 28 : 1;
          const family = rrType === 'AAAA' ? 6 : 4;
          const records = (data.Answer || [])
            .filter(a => a && a.type === code && typeof a.data === 'string')
            .map(a => ({ address: a.data, family }));
          resolve(records);
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('DoH timeout')));
    req.on('error', reject);
    req.end();
  });
}

async function resolveWithDoh(hostname) {
  const cached = dnsCache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) return cached.records;

  for (const ep of DOH_ENDPOINTS) {
    try {
      const [v4, v6] = await Promise.all([
        dohQuery(ep, hostname, 'A').catch(() => []),
        dohQuery(ep, hostname, 'AAAA').catch(() => [])
      ]);
      const records = [...v4, ...v6];
      if (records.length) {
        dnsCache.set(hostname, { records, expiresAt: Date.now() + DNS_TTL_MS });
        return records;
      }
    } catch { /* try next DoH provider */ }
  }

  const fallback = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return fallback.map(e => ({ address: e.address, family: e.family }));
}

function lookupWithDoh(hostname, options, callback) {
  resolveWithDoh(hostname).then(
    records => {
      if (options && options.all) callback(null, records);
      else callback(null, records[0].address, records[0].family);
    },
    err => callback(err)
  );
}

const publicLookup = makePublicLookup(resolveWithDoh);

function decompressBody(buf, encoding) {
  const enc = String(encoding || '').toLowerCase();
  if (enc.includes('br')) return zlib.brotliDecompressSync(buf);
  if (enc.includes('gzip')) return zlib.gunzipSync(buf);
  if (enc.includes('deflate')) return zlib.inflateSync(buf);
  return buf;
}

function isCloudflareGate(status, headers, html) {
  if (status !== 403 && status !== 503) return false;
  const cfMitigated = String((headers && headers['cf-mitigated']) || '').toLowerCase();
  if (cfMitigated.includes('challenge')) return true;
  return /<title>\s*(Just a moment|Um momento|Attention Required)/i.test(html || '') || /cf-turnstile|__cf_chl_opt/i.test(html || '');
}

async function fetchHtmlWithDoh(urlStr, { cookieMap = {}, timeoutMs = 22000, maxRedirects = 5 } = {}) {
  let current = urlStr;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await new Promise((resolve, reject) => {
      let parsed;
      try { parsed = new URL(current); } catch { return reject(new Error(`URL inválida: ${current}`)); }
      const isHttps = parsed.protocol === 'https:';
      const lib = isHttps ? https : http;
      const hostCookies = cookieMap[parsed.hostname] || {};
      const cookieHdr = Object.entries(hostCookies).map(([k, v]) => `${k}=${v}`).join('; ');

      const req = lib.request({
        method: 'GET',
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        lookup: lookupWithDoh,
        timeout: timeoutMs,
        headers: {
          host: parsed.host,
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9,pt-BR;q=0.8',
          'accept-encoding': 'gzip, deflate, br',
          connection: 'close',
          ...(cookieHdr ? { cookie: cookieHdr } : {}),
          ...(hop > 0 ? { referer: urlStr } : {})
        }
      }, resp => {
        const setCookie = resp.headers['set-cookie'];
        if (setCookie) {
          const list = Array.isArray(setCookie) ? setCookie : [setCookie];
          if (!cookieMap[parsed.hostname]) cookieMap[parsed.hostname] = {};
          for (const raw of list) {
            const pair = String(raw).split(';')[0];
            const eq = pair.indexOf('=');
            if (eq > 0) cookieMap[parsed.hostname][pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
          }
        }

        const status = resp.statusCode || 0;
        const loc = resp.headers.location;
        if (status >= 300 && status < 400 && loc) {
          resp.resume();
          return resolve({ redirect: new URL(loc, current).href });
        }

        const chunks = [];
        let received = 0;
        resp.on('data', c => {
          received += c.length;
          if (received > MAX_BODY_BYTES) {
            resp.destroy(new Error('Página muito grande.'));
            return;
          }
          chunks.push(c);
        });
        resp.on('end', () => {
          try {
            const html = decompressBody(Buffer.concat(chunks), resp.headers['content-encoding']).toString('utf8');
            resolve({ status, headers: resp.headers, html, finalUrl: current });
          } catch (e) {
            reject(e);
          }
        });
        resp.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new Error('Tempo esgotado ao carregar site.')));
      req.on('error', reject);
      req.end();
    });

    if (!res.redirect) {
      if (isCloudflareGate(res.status, res.headers, res.html)) {
        const err = new Error('O site solicitou verificação anti-bot no navegador (Cloudflare). Use "Abrir no Navegador" para acessar diretamente.');
        err.code = 'CLOUDFLARE_CHALLENGE';
        err.url = current;
        throw err;
      }
      if (res.status >= 400) {
        const err = new Error(`O site respondeu HTTP ${res.status}.`);
        err.code = 'HTTP_ERROR';
        throw err;
      }
      return res;
    }
    current = res.redirect;
  }
  throw new Error('Muitos redirecionamentos.');
}

// ---------- qBittorrent Web UI Client ----------

function qbtRequest(baseUrl, apiPath, { method = 'GET', form = null, cookie = '', timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(`${String(baseUrl || '').trim().replace(/\/+$/, '')}/api/v2${apiPath}`);
    } catch {
      return reject(new Error('Endereço do qBittorrent inválido. Use algo como http://127.0.0.1:8080'));
    }
    const isHttps = parsed.protocol === 'https:';
    const lib = isHttps ? https : http;
    const bodyBuf = form ? Buffer.from(new URLSearchParams(form).toString(), 'utf8') : null;
    const headers = {
      Origin: `${parsed.protocol}//${parsed.host}`,
      Referer: `${parsed.protocol}//${parsed.host}/`,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(bodyBuf ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': bodyBuf.length } : {})
    };

    const req = lib.request({
      method,
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      headers,
      timeout: timeoutMs
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          headers: res.headers || {},
          text: Buffer.concat(chunks).toString('utf8')
        });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error(`O qBittorrent não respondeu em ${baseUrl} (tempo esgotado).`)));
    req.on('error', () => reject(new Error(`Não consegui conectar em ${baseUrl}. Confira se o qBittorrent está aberto e com Web UI ativado.`)));
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

async function qbtLogin(qbtCfg) {
  const url = String((qbtCfg && qbtCfg.url) || 'http://127.0.0.1:8080').trim().replace(/\/+$/, '');
  const res = await qbtRequest(url, '/auth/login', {
    method: 'POST',
    form: {
      username: String((qbtCfg && qbtCfg.username) || 'admin'),
      password: String((qbtCfg && qbtCfg.password) || '')
    }
  });
  if (res.status === 403) throw new Error('O qBittorrent recusou o login (IP bloqueado por tentativas erradas).');
  if (res.status >= 400) throw new Error(`O qBittorrent respondeu HTTP ${res.status} no login.`);
  const cookies = Array.isArray(res.headers['set-cookie']) ? res.headers['set-cookie'] : (res.headers['set-cookie'] ? [res.headers['set-cookie']] : []);
  const sid = cookies.map(c => String(c).split(';')[0].trim()).find(c => c.startsWith('SID='));
  if (!sid) throw new Error('Login recusado pelo qBittorrent. Verifique usuário e senha do Web UI.');
  return { baseUrl: url, sid };
}

async function testQbtConnection(qbtCfg) {
  const { baseUrl, sid } = await qbtLogin(qbtCfg);
  const ver = await qbtRequest(baseUrl, '/app/version', { cookie: sid });
  const apiVer = await qbtRequest(baseUrl, '/app/webapiVersion', { cookie: sid });
  return `Conectado ao qBittorrent ${ver.text.trim()} (Web API ${apiVer.text.trim()}).`;
}

async function addTorrentToQbt(qbtCfg, magnet) {
  const cleanMag = normalizeMagnet(magnet);
  if (!cleanMag) throw new Error('Link magnet inválido.');
  const { baseUrl, sid } = await qbtLogin(qbtCfg);
  const res = await qbtRequest(baseUrl, '/torrents/add', {
    method: 'POST',
    cookie: sid,
    form: {
      urls: cleanMag,
      paused: 'false',
      stopped: 'false',
      autoTMM: 'true'
    }
  });
  if (res.status >= 400 || /fails/i.test(res.text || '')) {
    throw new Error('O qBittorrent recusou este magnet (link inválido ou já na fila).');
  }
  return { ok: true, method: 'qbittorrent' };
}

// ---------- Feed Merge Logic ----------

function overlayItem(oldItem, incoming) {
  const merged = { ...oldItem, ...incoming };
  if (!merged.magnet && oldItem.magnet) {
    merged.magnet = oldItem.magnet;
    merged.magnetName = oldItem.magnetName;
    merged.infoHash = oldItem.infoHash;
    merged.magnetSource = oldItem.magnetSource;
  }
  merged.detailLoadedAt = incoming.detailLoadedAt || oldItem.detailLoadedAt || null;
  merged.cover = incoming.cover || oldItem.cover || null;
  merged.torrentPage = incoming.torrentPage || oldItem.torrentPage || null;
  merged.screenshots = (incoming.screenshots && incoming.screenshots.length) ? incoming.screenshots : (oldItem.screenshots || []);
  return merged;
}

function mergeFeedItems(previous = [], incoming = [], page = 1) {
  const prev = Array.isArray(previous) ? previous : [];
  const inc = Array.isArray(incoming) ? incoming : [];

  if (page <= 1) {
    const prevById = new Map(prev.map(i => [i.id, i]));
    const top = inc.map(i => (prevById.has(i.id) ? overlayItem(prevById.get(i.id), i) : i));
    const topIds = new Set(top.map(i => i.id));
    return [...top, ...prev.filter(i => !topIds.has(i.id))];
  }

  const order = [];
  const byId = new Map();
  for (const item of prev) {
    if (!item || byId.has(item.id)) continue;
    order.push(item.id);
    byId.set(item.id, item);
  }
  for (const item of inc) {
    if (!item) continue;
    if (byId.has(item.id)) byId.set(item.id, overlayItem(byId.get(item.id), item));
    else { order.push(item.id); byId.set(item.id, item); }
  }
  return order.map(id => byId.get(id));
}

// ---------- Manager Factory ----------

function createRepackHubManager({
  dataDir,
  autoSeedPlaynite = true,
  openExternal = () => {},
  fetcher = fetchHtmlWithDoh,
  log = () => {}
}) {
  const rootDir = path.join(dataDir, 'repack-hub');
  const cacheDir = path.join(rootDir, 'cache');
  const cfgPath = path.join(rootDir, 'config.json');
  const cookiePath = path.join(rootDir, 'cookies.json');

  const defaultConfig = {
    autoRefreshMinutes: 20,
    showTab: true,
    qbtEnabled: false,
    qbtUrl: 'http://127.0.0.1:8080',
    qbtUsername: 'admin',
    qbtPassword: ''
  };

  let config = { ...defaultConfig, ...readJsonSafe(cfgPath, {}) };
  let cookieMap = readJsonSafe(cookiePath, {});
  const inFlight = new Map();
  const cacheMemo = new Map();
  let writing = Promise.resolve();

  function queueWrite(filePath, data) {
    const snap = JSON.parse(JSON.stringify(data));
    writing = writing
      .then(() => fsx.writeJsonAtomic(filePath, snap, true))
      .catch(e => log('[fork:repack-hub] escrita falhou:', e.message));
    return writing;
  }

  // Seed cache & qBittorrent settings from Playnite RepackHub if available on first run
  if (autoSeedPlaynite && !fs.existsSync(cfgPath)) {
    seedFromPlayniteRepackHub();
  }

  function seedFromPlayniteRepackHub() {
    try {
      const home = os.homedir();
      const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
      const roots = [
        path.join(home, 'Downloads', 'Playnite'),
        path.join(appData, 'Playnite')
      ];
      for (const r of roots) {
        const extDir = path.join(r, 'ExtensionsData', PLAYNITE_REPACKHUB_ID);
        if (!fs.existsSync(extDir)) continue;
        const pCfg = readJsonSafe(path.join(extDir, 'config.json'), null);
        if (pCfg) {
          if (typeof pCfg.QbtEnabled === 'boolean') config.qbtEnabled = pCfg.QbtEnabled;
          if (pCfg.QbtUrl) config.qbtUrl = String(pCfg.QbtUrl);
          if (pCfg.QbtUsername) config.qbtUsername = String(pCfg.QbtUsername);
          if (pCfg.QbtPassword) config.qbtPassword = String(pCfg.QbtPassword);
          queueWrite(cfgPath, config);
        }
        for (const srcId of ['fitgirl', 'skidrow']) {
          const pCache = path.join(extDir, 'cache', `${srcId}.json`);
          const destCache = path.join(cacheDir, `${srcId}.json`);
          if (fs.existsSync(pCache) && !fs.existsSync(destCache)) {
            const raw = readJsonSafe(pCache, null);
            if (raw && Array.isArray(raw.Items || raw.items)) {
              const items = (raw.Items || raw.items).map(normalizeImportedItem).filter(Boolean);
              if (items.length) {
                const payload = {
                  items,
                  fetchedAt: raw.FetchedAt || raw.fetchedAt || new Date().toISOString(),
                  pages: raw.Pages || raw.pages || [1]
                };
                cacheMemo.set(srcId, payload);
                queueWrite(destCache, payload);
              }
            }
          }
        }
        break;
      }
    } catch (e) {
      log('[fork:repack-hub] seed failed:', e.message);
    }
  }

  function normalizeImportedItem(x) {
    if (!x) return null;
    const title = x.title || x.Title;
    const url = x.url || x.Url;
    const source = String(x.source || x.Source || 'fitgirl').toLowerCase();
    if (!title || !url) return null;
    return {
      id: x.id || x.Id || `${source}:${slugFromUrl(url) || title}`,
      source,
      title,
      slug: x.slug || x.Slug || slugFromUrl(url),
      url,
      cover: x.cover || x.Cover || null,
      date: x.date || x.Date || null,
      kind: x.kind || x.Kind || 'game',
      lossless: !!(x.lossless || x.Lossless),
      categories: x.categories || x.Categories || [],
      genres: x.genres || x.Genres || null,
      companies: x.companies || x.Companies || null,
      languages: x.languages || x.Languages || null,
      repackSize: x.repackSize || x.RepackSize || null,
      originalSize: x.originalSize || x.OriginalSize || null,
      repackBytes: x.repackBytes || x.RepackBytes || sizeToBytes(x.repackSize || x.RepackSize),
      summary: x.summary || x.Summary || null,
      magnet: x.magnet || x.Magnet || null,
      magnetName: x.magnetName || x.MagnetName || null,
      infoHash: x.infoHash || x.InfoHash || null,
      torrentPage: x.torrentPage || x.TorrentPage || null,
      screenshots: x.screenshots || []
    };
  }

  async function readSourceCache(sourceId) {
    if (cacheMemo.has(sourceId)) return cacheMemo.get(sourceId);
    const data = await fsx.readJson(path.join(cacheDir, `${sourceId}.json`), null);
    if (data) cacheMemo.set(sourceId, data);
    return data;
  }

  async function writeSourceCache(sourceId, data) {
    cacheMemo.set(sourceId, data);
    await queueWrite(path.join(cacheDir, `${sourceId}.json`), data);
    await queueWrite(cookiePath, cookieMap);
    return data;
  }

  async function refreshSourcePage(sourceId, page = 1) {
    const src = SOURCES[sourceId];
    if (!src) throw new Error(`Fonte desconhecida: ${sourceId}`);
    const key = `${sourceId}:${page}`;
    if (inFlight.has(key)) return inFlight.get(key);

    const p = (async () => {
      try {
        const url = src.pageUrl(page);
        const resp = await fetcher(url, { cookieMap });
        const parsed = src.parseList(resp.html, url).filter(i => i && i.title && i.url);
        if (!parsed.length) {
          const err = new Error(`Nenhum lançamento encontrado em ${src.short}. O site pode ter mudado o layout.`);
          err.code = 'LAYOUT_CHANGED';
          throw err;
        }
        const prev = await readSourceCache(sourceId);
        const merged = mergeFeedItems(prev ? prev.items : [], parsed, page);
        const pages = [...new Set([...(prev && Array.isArray(prev.pages) ? prev.pages : []), page])].sort((a, b) => a - b);
        return await writeSourceCache(sourceId, {
          items: merged,
          fetchedAt: new Date().toISOString(),
          pages
        });
      } finally {
        inFlight.delete(key);
      }
    })();

    inFlight.set(key, p);
    return p;
  }

  async function getFeed({ source = 'all', force = false } = {}) {
    const targetSources = source === 'all' ? ['fitgirl', 'skidrow'] : (SOURCES[source] ? [source] : ['fitgirl', 'skidrow']);
    const results = {};
    const errors = {};
    const ttlMs = Math.max(0, Number(config.autoRefreshMinutes || 20)) * 60 * 1000;

    await Promise.all(targetSources.map(async srcId => {
      const cached = await readSourceCache(srcId);
      const fetchedMs = cached && cached.fetchedAt ? new Date(cached.fetchedAt).getTime() : 0;
      const isFresh = cached && cached.items && cached.items.length > 0 && ttlMs > 0 && (Date.now() - fetchedMs < ttlMs);

      if (!force && isFresh) {
        results[srcId] = { ...cached, fromCache: true, stale: false };
        return;
      }

      if (!force && cached && cached.items && cached.items.length > 0) {
        // Stale-while-revalidate: return cached immediately and refresh in background
        refreshSourcePage(srcId, 1).catch(e => log('[fork:repack-hub] bg refresh failed:', srcId, e.message));
        results[srcId] = { ...cached, fromCache: true, stale: true };
        return;
      }

      try {
        const fresh = await refreshSourcePage(srcId, 1);
        results[srcId] = { ...fresh, fromCache: false, stale: false };
      } catch (err) {
        errors[srcId] = { message: err.message || String(err), code: err.code || 'ERROR', url: SOURCES[srcId].base };
        if (cached && cached.items) {
          results[srcId] = { ...cached, fromCache: true, stale: true };
        } else {
          results[srcId] = { items: [], fetchedAt: null, pages: [] };
        }
      }
    }));

    return buildFeedResponse(results, errors);
  }

  async function loadMore({ source = 'all' } = {}) {
    const targetSources = source === 'all' ? ['fitgirl', 'skidrow'] : (SOURCES[source] ? [source] : ['fitgirl', 'skidrow']);
    const results = {};
    const errors = {};
    let addedCount = 0;

    await Promise.all(targetSources.map(async srcId => {
      const prev = (await readSourceCache(srcId)) || { items: [], pages: [1] };
      const prevLen = (prev.items || []).length;
      const maxPage = Math.max(1, ...(prev.pages || [1]));
      try {
        await refreshSourcePage(srcId, maxPage + 1);
        const afterSecond = await refreshSourcePage(srcId, maxPage + 2);
        addedCount += Math.max(0, (afterSecond.items || []).length - prevLen);
        results[srcId] = { ...afterSecond, fromCache: false };
      } catch (err) {
        errors[srcId] = { message: err.message || String(err), code: err.code || 'ERROR', url: SOURCES[srcId].base };
        results[srcId] = (await readSourceCache(srcId)) || prev;
      }
    }));

    return { ...buildFeedResponse(results, errors), addedCount };
  }

  async function buildFeedResponse(resultsBySource, errors) {
    const fgCache = resultsBySource.fitgirl || (await readSourceCache('fitgirl')) || {};
    const srCache = resultsBySource.skidrow || (await readSourceCache('skidrow')) || {};
    const fg = fgCache.items || [];
    const sr = srCache.items || [];

    // Interleave FitGirl & SkidRow preserving each site's editorial order for "all"
    const combined = [];
    const maxLen = Math.max(fg.length, sr.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < fg.length) combined.push(fg[i]);
      if (i < sr.length) combined.push(sr[i]);
    }

    return {
      ok: true,
      items: combined,
      counts: { all: combined.length, fitgirl: fg.length, skidrow: sr.length },
      fetchedAt: {
        fitgirl: fgCache.fetchedAt || null,
        skidrow: srCache.fetchedAt || null
      },
      errors,
      config: getPublicConfig()
    };
  }

  async function getItemDetail({ id, url, source } = {}) {
    const srcId = String(source || (String(id || '').startsWith('skidrow:') ? 'skidrow' : 'fitgirl')).toLowerCase();
    const src = SOURCES[srcId];
    const cached = await readSourceCache(srcId);
    const existing = (cached && cached.items || []).find(i => i.id === id || i.url === url) || { id, url, source: srcId, title: '' };

    if (!src || !src.parsePost || !existing.url) {
      return { ok: true, item: existing };
    }

    const resp = await fetcher(existing.url, { cookieMap });
    const parsed = src.parsePost(resp.html, existing.url);
    if (!parsed) throw new Error('Não consegui ler os detalhes desta página.');

    const merged = overlayItem(existing, {
      ...parsed,
      id: existing.id || parsed.id,
      source: srcId,
      detailLoadedAt: new Date().toISOString()
    });

    if (cached && Array.isArray(cached.items)) {
      cached.items = cached.items.map(it => (it.id === merged.id ? merged : it));
      await writeSourceCache(srcId, cached);
    }
    return { ok: true, item: merged };
  }

  function getPublicConfig() {
    return {
      autoRefreshMinutes: Number(config.autoRefreshMinutes || 20),
      showTab: config.showTab !== false,
      qbtEnabled: !!config.qbtEnabled,
      qbtUrl: config.qbtUrl || 'http://127.0.0.1:8080',
      qbtUsername: config.qbtUsername || 'admin',
      hasQbtPassword: Boolean(config.qbtPassword)
    };
  }

  function saveConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return getPublicConfig();
    if (patch.autoRefreshMinutes !== undefined) config.autoRefreshMinutes = Math.max(0, Math.min(240, Number(patch.autoRefreshMinutes) || 20));
    if (typeof patch.showTab === 'boolean') config.showTab = patch.showTab;
    if (typeof patch.qbtEnabled === 'boolean') config.qbtEnabled = patch.qbtEnabled;
    if (typeof patch.qbtUrl === 'string') config.qbtUrl = patch.qbtUrl.trim();
    if (typeof patch.qbtUsername === 'string') config.qbtUsername = patch.qbtUsername.trim();
    if (typeof patch.qbtPassword === 'string' && !patch.qbtPassword.includes('••••')) {
      config.qbtPassword = patch.qbtPassword;
    }
    queueWrite(cfgPath, config);
    return getPublicConfig();
  }

  async function testQbt(override = null) {
    const cfg = {
      url: (override && override.qbtUrl) || config.qbtUrl,
      username: (override && override.qbtUsername) || config.qbtUsername,
      password: (override && override.qbtPassword !== undefined && !String(override.qbtPassword).includes('••••'))
        ? override.qbtPassword
        : config.qbtPassword
    };
    const msg = await testQbtConnection(cfg);
    return { ok: true, message: msg };
  }

  async function startMagnet({ magnet, fallbackToSystem = true } = {}) {
    const cleanMag = normalizeMagnet(magnet);
    if (!cleanMag) throw new Error('Este lançamento não possui link magnet válido.');

    if (config.qbtEnabled) {
      try {
        await addTorrentToQbt({
          url: config.qbtUrl,
          username: config.qbtUsername,
          password: config.qbtPassword
        }, cleanMag);
        return { ok: true, via: 'qbittorrent', message: 'Torrent enviado direto para a fila do qBittorrent!' };
      } catch (err) {
        if (!fallbackToSystem) throw err;
        await openExternal(cleanMag);
        return {
          ok: true,
          via: 'magnet-fallback',
          warning: err.message,
          message: t('qBittorrent indisponível ({erro}). O link magnet foi aberto no cliente padrão do Windows.', { erro: err.message })
        };
      }
    }

    await openExternal(cleanMag);
    return { ok: true, via: 'magnet', message: t('Link magnet aberto no seu cliente de torrent padrão.') };
  }

  const imgCacheDir = path.join(dataDir, 'repack-images');
  const inFlightImages = new Map();
  const resolvedImages = new Map();
  const bsUrl = filePath => 'bsfile://local/' + encodeURIComponent(filePath);

  async function cacheImage(urlStr) {
    const clean = String(urlStr || '').trim();
    if (!clean || !isSafePublicImageUrl(clean)) return { ok: false, error: 'URL inválida' };
    if (resolvedImages.has(clean)) return { ok: true, localUrl: resolvedImages.get(clean) };
    if (inFlightImages.has(clean)) return inFlightImages.get(clean);

    const hash = crypto.createHash('sha1').update(clean).digest('hex');
    const task = (async () => {
      try {
        await fsp.mkdir(imgCacheDir, { recursive: true });
        for (const ext of ['.jpg', '.webp', '.png', '.gif']) {
          const cand = path.join(imgCacheDir, `${hash}${ext}`);
          if (!isInside(cand, imgCacheDir)) continue;
          try {
            const st = await fsp.stat(cand);
            if (st && st.size > 0) {
              const u = bsUrl(cand);
              resolvedImages.set(clean, u);
              return { ok: true, localUrl: u };
            }
          } catch { /* cache miss */ }
        }
        const { buf, ext } = await fetchImageWithDoh(clean);
        const dest = path.join(imgCacheDir, `${hash}${ext}`);
        if (!isInside(dest, imgCacheDir)) return { ok: false, error: 'Caminho inválido' };
        const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
        await fsp.writeFile(tmp, buf);
        await fsp.rename(tmp, dest);
        const u = bsUrl(dest);
        resolvedImages.set(clean, u);
        return { ok: true, localUrl: u };
      } catch (err) {
        log('[fork:repack] falha ao cachear capa:', clean, err && err.message);
        return { ok: false, error: (err && err.message) || 'Falha ao baixar imagem' };
      } finally {
        inFlightImages.delete(clean);
      }
    })();

    inFlightImages.set(clean, task);
    return task;
  }

  return {
    getFeed,
    loadMore,
    getItemDetail,
    cacheImage,
    imageDir: imgCacheDir,
    getConfig: getPublicConfig,
    saveConfig,
    testQbt,
    startMagnet,
    flush: () => writing
  };
}

module.exports = {
  createRepackHubManager,
  parseFitGirlList,
  parseFitGirlPost,
  parseFitGirlScreenshots,
  parseSkidrowList,
  mergeFeedItems,
  normalizeMagnet,
  infoHash,
  sizeToBytes,
  isSafePublicImageUrl,
  isPrivateIp,
  makePublicLookup,
  fetchImageWithDoh,
  detectImageExt,
  testQbtConnection,
  addTorrentToQbt
};
