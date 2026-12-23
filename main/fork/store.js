'use strict';
// [FORK] Loja & Wishlist (Steam Specials, Coming Soon & User's Real Steam Wishlist in BRL)
// Auto-detects SteamID64 from Steam's loginusers.vdf and caches results to disk for 20 minutes.

const fs = require('fs');
const path = require('path');

const CACHE_TTL_MS = 20 * 60 * 1000;
const DEFAULT_LOGIN_USERS = [
  'C:\\Program Files (x86)\\Steam\\config\\loginusers.vdf',
  'C:\\Program Files\\Steam\\config\\loginusers.vdf'
];

function readJsonSafe(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function detectSteamAccount(steamRootHint) {
  const candidates = [];
  if (steamRootHint) candidates.push(path.join(steamRootHint, 'config', 'loginusers.vdf'));
  candidates.push(...DEFAULT_LOGIN_USERS);

  for (const vdfPath of candidates) {
    if (!vdfPath || !fs.existsSync(vdfPath)) continue;
    try {
      const txt = fs.readFileSync(vdfPath, 'utf8');
      const userRe = /"(\d{17})"\s*\{([^}]*)\}/g;
      let best = null;
      let m;
      while ((m = userRe.exec(txt)) !== null) {
        const steamId = m[1];
        const body = m[2];
        const persona = (body.match(/"PersonaName"\s*"([^"]+)"/) || [])[1] || '';
        const account = (body.match(/"AccountName"\s*"([^"]+)"/) || [])[1] || '';
        const ts = Number((body.match(/"Timestamp"\s*"(\d+)"/i) || [])[1] || 0);
        const auto = /"MostRecent"\s*"1"|"AutoLogin"\s*"1"/i.test(body);
        if (!best || (auto && !best.auto) || ts > best.ts) {
          best = { steamId, accountName: persona || account || steamId, ts, auto };
        }
      }
      if (best) return best;
    } catch { /* unreadable loginusers.vdf: try the next one */ }
  }
  return { steamId: '', accountName: '' };
}

const DETAIL_CACHE_TTL_MS = 30 * 60 * 1000;
const DETAIL_CACHE_MAX = 120;
const STEAM_IMG_RE = /^https:\/\/(?:shared|cdn|store)\.(?:cloudflare|akamai|fastly)\.steamstatic\.com\//i;

function parseSteamIdInput(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  const profileMatch = txt.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
  if (profileMatch) return profileMatch[1];
  const idMatch = txt.match(/\b(7656119\d{10})\b/);
  if (idMatch) return idMatch[1];
  return txt.replace(/\D+/g, '').slice(0, 20);
}

function stripHtml(html, maxLen = 650) {
  let txt = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (txt.length > maxLen) txt = txt.slice(0, maxLen - 1).trimEnd() + '…';
  return txt;
}

function safeSteamAssetUrl(u) {
  const s = String(u || '').trim();
  return STEAM_IMG_RE.test(s) ? s : '';
}

function fmtBrlCents(cents) {
  const n = Number(cents);
  if (!Number.isFinite(n) || n <= 0) return '';
  return 'R$ ' + (n / 100).toFixed(2).replace('.', ',');
}

function fmtRelativeRelease(unixSec, textFallback) {
  if (!unixSec || !Number.isFinite(unixSec)) return textFallback || 'Em breve';
  const nowSec = Math.floor(Date.now() / 1000);
  const diffDays = Math.ceil((unixSec - nowSec) / 86400);
  if (diffDays <= 0) return 'Lançado';
  if (diffDays === 1) return 'Amanhã';
  if (diffDays < 7) return `Em ${diffDays} dias`;
  if (diffDays < 30) {
    const w = Math.max(1, Math.round(diffDays / 7));
    return `Em ${w} sem.`;
  }
  const m = Math.max(1, Math.round(diffDays / 30));
  return `Em ${m} ${m === 1 ? 'mês' : 'meses'}`;
}

function fmtShortDate(unixSec) {
  if (!unixSec || !Number.isFinite(unixSec)) return '';
  try {
    return new Date(unixSec * 1000).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

function assetUrlOf(appid, assets) {
  if (assets && assets.asset_url_format && assets.header) {
    const fmt = assets.asset_url_format.replace('${FILENAME}', assets.header);
    return `https://shared.fastly.steamstatic.com/store_item_assets/${fmt}`;
  }
  return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;
}

async function fetchJson(url, timeoutMs = 12000) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'MeuHub/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchWishlistIds(steamId) {
  if (!steamId) return [];
  const data = await fetchJson(`https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${encodeURIComponent(steamId)}`);
  const items = (data && data.response && data.response.items) || [];
  return items
    .map(it => ({ appid: Number(it.appid), priority: Number(it.priority) || 999999, addedAt: Number(it.date_added) || 0 }))
    .filter(it => it.appid > 0);
}

async function hydrateSteamApps(entries, log) {
  const out = [];
  const chunkSize = 80;
  const metaMap = new Map(entries.map(e => [e.appid, e]));
  for (let i = 0; i < entries.length; i += chunkSize) {
    const slice = entries.slice(i, i + chunkSize);
    const input = JSON.stringify({
      ids: slice.map(x => ({ appid: x.appid })),
      context: { language: 'brazilian', country_code: 'BR' },
      data_request: { include_assets: true, include_release: true }
    });
    try {
      const data = await fetchJson('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + encodeURIComponent(input), 15000);
      const list = (data && data.response && data.response.store_items) || [];
      for (const it of list) {
        if (!it || !it.appid || !it.name) continue;
        const opt = it.best_purchase_option || {};
        const rel = it.release || {};
        const meta = metaMap.get(it.appid) || {};
        const finalCents = Number(opt.final_price_in_cents) || 0;
        const origCents = Number(opt.original_price_in_cents) || finalCents;
        const discountPct = Number(opt.discount_pct) || 0;
        const relUnix = Number(rel.steam_release_date) || 0;
        const isComingSoon = !!rel.is_coming_soon || (relUnix > Math.floor(Date.now() / 1000));
        out.push({
          appid: it.appid,
          name: it.name,
          image: assetUrlOf(it.appid, it.assets),
          url: `https://store.steampowered.com/app/${it.appid}/`,
          priceText: opt.formatted_final_price || fmtBrlCents(finalCents) || (it.is_free ? 'Gratuito' : ''),
          originalPriceText: opt.formatted_original_price || fmtBrlCents(origCents) || '',
          finalCents,
          originalCents: origCents,
          discountPct,
          isFree: !!it.is_free,
          isComingSoon,
          releaseUnix: relUnix,
          releaseDateText: rel.custom_release_date_message || fmtShortDate(relUnix) || 'Em breve',
          releaseCountdown: fmtRelativeRelease(relUnix, rel.custom_release_date_message),
          priority: meta.priority || 999999,
          addedAt: meta.addedAt || 0,
          inWishlist: true
        });
      }
    } catch (e) { log && log('[fork:store] store items chunk failed:', e.message); }
  }
  return out;
}

async function fetchFeaturedCategories() {
  const data = await fetchJson('https://store.steampowered.com/api/featuredcategories?cc=br&l=brazilian', 12000);
  const mapItem = (x, upcoming = false) => ({
    appid: Number(x.id),
    name: x.name || '',
    image: x.large_capsule_image || x.header_image || x.small_capsule_image || `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${x.id}/header.jpg`,
    url: `https://store.steampowered.com/app/${x.id}/`,
    priceText: x.final_price ? fmtBrlCents(x.final_price) : (upcoming ? '' : 'Gratuito'),
    originalPriceText: x.original_price && x.original_price > x.final_price ? fmtBrlCents(x.original_price) : '',
    finalCents: Number(x.final_price) || 0,
    originalCents: Number(x.original_price) || 0,
    discountPct: Number(x.discount_percent) || 0,
    isComingSoon: upcoming,
    releaseUnix: Number(x.discount_expiration) || 0,
    releaseDateText: upcoming ? 'Em breve na Steam' : '',
    releaseCountdown: upcoming ? 'Em breve' : '',
    inWishlist: false
  });

  const specials = ((data && data.specials && data.specials.items) || []).map(x => mapItem(x, false));
  const topSellers = ((data && data.top_sellers && data.top_sellers.items) || []).filter(x => x.discount_percent > 0).map(x => mapItem(x, false));
  const comingSoon = ((data && data.coming_soon && data.coming_soon.items) || []).map(x => mapItem(x, true));

  const seenDeals = new Set();
  const featuredDeals = [];
  for (const item of [...specials, ...topSellers]) {
    if (!item.appid || seenDeals.has(item.appid)) continue;
    seenDeals.add(item.appid);
    featuredDeals.push(item);
  }
  return { featuredDeals, featuredUpcoming: comingSoon };
}

function createStoreManager({ dataDir, log, getSteamPath }) {
  const cfgPath = path.join(dataDir, 'store-config.json');
  const cachePath = path.join(dataDir, 'store-cache.json');

  let cfg = null;
  let memCache = null;
  const detailCache = new Map();

  function loadConfig() {
    if (fs.existsSync(cfgPath)) {
      cfg = readJsonSafe(cfgPath, {});
    } else {
      cfg = {};
    }
    if (!cfg.steamId) {
      const det = detectSteamAccount(getSteamPath ? getSteamPath() : '');
      if (det.steamId) {
        cfg.steamId = det.steamId;
        cfg.accountName = det.accountName;
        try { writeJsonAtomic(cfgPath, cfg); } catch (e) { log && log('[fork:store] config write failed:', e.message); }
      }
    }
    return cfg;
  }

  function getConfig() {
    return cfg || loadConfig();
  }

  function setConfig(patch) {
    const prev = getConfig();
    const p = patch || {};
    if (p.autoDetect === true) {
      const det = detectSteamAccount(getSteamPath ? getSteamPath() : '');
      if (!det.steamId) return { ...prev, detected: false };
      cfg = { ...prev, steamId: det.steamId, accountName: det.accountName || '' };
      writeJsonAtomic(cfgPath, cfg);
      memCache = null;
      try { if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath); } catch { /* no cache to drop */ }
      return { ...cfg, detected: true };
    }
    const next = { ...prev, ...p };
    delete next.autoDetect;
    if (Object.prototype.hasOwnProperty.call(p, 'steamId')) {
      next.steamId = parseSteamIdInput(p.steamId);
      if (next.steamId !== (prev.steamId || '') && !Object.prototype.hasOwnProperty.call(p, 'accountName')) {
        next.accountName = '';
      }
    } else {
      next.steamId = parseSteamIdInput(next.steamId);
    }
    cfg = next;
    writeJsonAtomic(cfgPath, cfg);
    memCache = null;
    try { if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath); } catch { /* no cache to drop */ }
    return cfg;
  }

  async function getAppDetails({ appid } = {}) {
    const id = Number(appid);
    if (!Number.isInteger(id) || id <= 0 || id > 999999999) {
      return { ok: false, error: 'AppID inválido.' };
    }
    const cached = detailCache.get(id);
    if (cached && (Date.now() - cached.ts) < DETAIL_CACHE_TTL_MS) {
      return { ok: true, detail: cached.detail };
    }
    try {
      const data = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${id}&cc=br&l=brazilian`, 9000);
      const entry = data && data[String(id)];
      if (!entry || !entry.success || !entry.data) {
        return { ok: false, error: 'Detalhes indisponíveis na Steam.' };
      }
      const d = entry.data;
      const po = d.price_overview || null;
      const cats = Array.isArray(d.categories) ? d.categories.map(c => c && c.description).filter(Boolean) : [];
      let controllerLabel = '';
      const fullCtrl = cats.find(c => /compatibilidade total/i.test(c) || /full controller/i.test(c));
      const partCtrl = cats.find(c => /compatibilidade parcial/i.test(c) || /partial controller/i.test(c));
      if (fullCtrl) controllerLabel = 'Compatibilidade total com controle';
      else if (partCtrl) controllerLabel = 'Compatibilidade parcial com controle';
      const shots = (Array.isArray(d.screenshots) ? d.screenshots : [])
        .map(s => ({
          id: Number(s && s.id) || 0,
          thumb: safeSteamAssetUrl(s && s.path_thumbnail),
          full: safeSteamAssetUrl((s && s.path_full) || (s && s.path_thumbnail))
        }))
        .filter(s => s.thumb || s.full)
        .slice(0, 12);
      const detail = {
        appid: id,
        name: String(d.name || '').slice(0, 200),
        headerImage: safeSteamAssetUrl(d.header_image),
        shortDescription: stripHtml(d.short_description || d.about_the_game || ''),
        developers: Array.isArray(d.developers) ? d.developers.filter(Boolean).slice(0, 4) : [],
        publishers: Array.isArray(d.publishers) ? d.publishers.filter(Boolean).slice(0, 4) : [],
        genres: Array.isArray(d.genres) ? d.genres.map(g => g && g.description).filter(Boolean).slice(0, 5) : [],
        categories: cats.slice(0, 6),
        controllerLabel,
        metacritic: d.metacritic && Number.isFinite(Number(d.metacritic.score)) ? Number(d.metacritic.score) : null,
        releaseDateText: d.release_date && d.release_date.date ? String(d.release_date.date).slice(0, 80) : '',
        priceText: po && po.final_formatted ? String(po.final_formatted) : (d.is_free ? 'Gratuito' : ''),
        originalPriceText: po && po.discount_percent > 0 && po.initial_formatted ? String(po.initial_formatted) : '',
        discountPct: po && Number.isFinite(Number(po.discount_percent)) ? Number(po.discount_percent) : 0,
        isFree: !!d.is_free,
        screenshots: shots
      };
      if (detailCache.size >= DETAIL_CACHE_MAX) {
        const oldestKey = detailCache.keys().next().value;
        if (oldestKey !== undefined) detailCache.delete(oldestKey);
      }
      detailCache.set(id, { ts: Date.now(), detail });
      return { ok: true, detail };
    } catch (err) {
      log && log('[fork:store] appdetails failed:', err && err.message);
      return { ok: false, error: (err && err.message) || 'Erro ao buscar detalhes.' };
    }
  }

  async function getStoreData({ force = false } = {}) {
    const c = getConfig();
    if (!force && memCache && memCache.steamId === c.steamId && (Date.now() - memCache.updatedAt) < CACHE_TTL_MS) {
      return memCache;
    }
    if (!force && fs.existsSync(cachePath)) {
      const disk = readJsonSafe(cachePath, null);
      if (disk && disk.steamId === c.steamId && (Date.now() - (disk.updatedAt || 0)) < CACHE_TTL_MS) {
        memCache = disk;
        return disk;
      }
    }

    let wishlist = [];
    let wishlistError = '';
    if (c.steamId) {
      try {
        const ids = await fetchWishlistIds(c.steamId);
        wishlist = await hydrateSteamApps(ids.slice(0, 240), log);
      } catch (err) {
        wishlistError = err.message || String(err);
        log && log('[fork:store] wishlist fetch failed:', wishlistError);
      }
    }

    let featuredDeals = [];
    let featuredUpcoming = [];
    try {
      const feat = await fetchFeaturedCategories();
      featuredDeals = feat.featuredDeals;
      featuredUpcoming = feat.featuredUpcoming;
    } catch (err) {
      log && log('[fork:store] featured fetch failed:', err.message);
    }

    const wishlistDeals = wishlist
      .filter(x => x.discountPct > 0)
      .sort((a, b) => b.discountPct - a.discountPct || a.finalCents - b.finalCents);

    const nowSec = Math.floor(Date.now() / 1000);
    const wishlistUpcoming = wishlist
      .filter(x => x.isComingSoon)
      .sort((a, b) => {
        const ar = a.releaseUnix > nowSec ? a.releaseUnix : 9e12;
        const br = b.releaseUnix > nowSec ? b.releaseUnix : 9e12;
        return ar - br || a.name.localeCompare(b.name);
      });

    const payload = {
      ok: true,
      steamId: c.steamId || '',
      accountName: c.accountName || '',
      wishlistError,
      updatedAt: Date.now(),
      wishlist,
      wishlistDeals,
      wishlistUpcoming,
      featuredDeals,
      featuredUpcoming
    };
    memCache = payload;
    try { writeJsonAtomic(cachePath, payload); } catch (e) { log && log('[fork:store] cache write failed:', e.message); }
    return payload;
  }

  return { getConfig, setConfig, getStoreData, getAppDetails, _internal: { fmtBrlCents, fmtRelativeRelease, parseSteamIdInput, stripHtml, safeSteamAssetUrl } };
}

module.exports = { createStoreManager };
