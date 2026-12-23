'use strict';
// [FORK] Recompilações, slice 2 (docs/RECOMP-LAUNCHER-PLAN.md): which release is newer than the installed one, the
// GitHub check for repositories whose RecompLauncher cache is old, and the catalog covers. Network goes through the
// injected fetch only; every address is built here from a validated repo name or checked against an allowlist.

const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const COVER_RE = /^https:\/\/([a-z0-9-]+\.)*(recompstore\.com|recomplauncher\.com|githubusercontent\.com|github\.com)\/[^\s"<>]{1,500}$/i;
const STALE_MS = 6 * 3600 * 1000; // P2: GitHub directly at most every 6 h per repository
const MAX_COVER_BYTES = 6 * 1024 * 1024;

const validRepo = r => typeof r === 'string' && REPO_RE.test(r) && !r.includes('..');
const cacheName = repo => repo.replace('/', '__'); // RecompLauncher's cache\releases\<owner>__<repo>.json

// GitHub release objects (newest first, as the API and RecompLauncher's cache list them) -> the few fields kept
function trimReleases(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(r => r && typeof r.tag_name === 'string' && r.tag_name && !r.draft).slice(0, 30).map(r => ({
    tag: String(r.tag_name).slice(0, 80),
    pre: !!r.prerelease,
    at: Date.parse(r.published_at || r.created_at || '') || 0,
    assets: (Array.isArray(r.assets) ? r.assets : []).slice(0, 20).map(a => ({
      name: String((a && a.name) || '').slice(0, 200),
      size: Number(a && a.size) || 0,
      digest: String((a && a.digest) || '').slice(0, 80),
      ...(a && a.browser_download_url ? { url: String(a.browser_download_url).slice(0, 600) } : {})
    }))
  }));
}

// installed tag + releases -> { latest, update }. Pre-releases count only when the game is on one already or the
// project publishes nothing else (many recomps only ship pre-releases).
// O RecompLauncher às vezes grava a versão nova e deixa a tag antiga: vale a mais nova das duas.
const bare = v => String(v || '').trim().replace(/^v/i, '').toLowerCase();
function compare(tag, installedAtMs, releases, version) {
  const list = Array.isArray(releases) ? releases : [];
  if (!list.length || !tag) return { latest: '', update: false };
  const byTag = list.findIndex(r => r.tag === tag), byVer = bare(version) ? list.findIndex(r => bare(r.tag) === bare(version)) : -1;
  const idx = byTag < 0 || byVer < 0 ? Math.max(byTag, byVer) : Math.min(byTag, byVer);
  const installedTag = idx >= 0 ? list[idx].tag : tag;
  const onPre = idx >= 0 && list[idx].pre;
  const stable = list.filter(r => !r.pre);
  const pool = onPre || !stable.length ? list : stable;
  const latest = pool[0];
  if (!latest || latest.tag === installedTag) return { latest: latest ? latest.tag : '', update: false };
  const newer = idx >= 0 ? list.indexOf(latest) < idx : latest.at > (installedAtMs || 0);
  return { latest: latest.tag, update: newer };
}

// The 60-an-hour limit is per internet connection, shared with the app's own updater and the other PCs of the house: with
// dozens of recomps this check ate all of it and the updater found GitHub closed (23/12/2026). It stops here, leaving a reserve.
const QUOTA_RESERVE = 25;
function quotaLow(res) {
  const left = res.headers && res.headers.get ? res.headers.get('x-ratelimit-remaining') : null;
  return left != null && left !== '' && Number(left) <= QUOTA_RESERVE;
}

// GET /repos/{repo}/releases with the ETag from last time (a 304 doesn't spend the 60-an-hour limit)
async function fetchReleases(fetchFn, repo, etag) {
  if (!validRepo(repo)) return { r: 'bad' };
  const headers = { 'User-Agent': 'Orbitals', Accept: 'application/vnd.github+json' };
  if (etag) headers['If-None-Match'] = etag;
  let res;
  try { res = await fetchFn(`https://api.github.com/repos/${repo}/releases?per_page=15`, { headers, signal: AbortSignal.timeout(15000) }); }
  catch (e) { return { r: 'net', err: e.message }; }
  const low = quotaLow(res) ? { low: true } : {};
  if (res.status === 304) return { r: 'same', ...low };
  if (res.status === 403 || res.status === 429) return { r: 'rate' };
  if (!res.ok) return { r: 'bad', status: res.status, ...low };
  let data;
  try { data = await res.json(); } catch (e) { return { r: 'bad', err: e.message }; }
  return { r: 'ok', releases: trimReleases(data), etag: (res.headers && res.headers.get && res.headers.get('etag')) || '', ...low };
}

function imageExt(buf) {
  if (!buf || buf.length < 12) return '';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return '';
}

// a catalog cover -> { r: 'ok', buf, ext } | 'bad' | 'net'. Only allowlisted https hosts, redirects included.
async function fetchCover(fetchFn, url) {
  if (typeof url !== 'string' || !COVER_RE.test(url)) return { r: 'bad' };
  let res;
  try { res = await fetchFn(url, { headers: { 'User-Agent': 'Orbitals' }, signal: AbortSignal.timeout(20000) }); }
  catch (e) { return { r: 'net', err: e.message }; }
  if (!res.ok) return { r: res.status >= 500 || res.status === 429 ? 'net' : 'bad' };
  if (res.url && !COVER_RE.test(res.url)) return { r: 'bad' };
  if ((+(res.headers && res.headers.get && res.headers.get('content-length')) || 0) > MAX_COVER_BYTES) return { r: 'bad' };
  let buf;
  try { buf = Buffer.from(await res.arrayBuffer()); } catch (e) { return { r: 'net', err: e.message }; }
  const ext = imageExt(buf);
  if (!ext || buf.length < 1024 || buf.length > MAX_COVER_BYTES) return { r: 'bad' };
  // the real size, not the header's promise: a 30000 px "cover" would freeze the screen while decoding
  const dims = require('./auto-art')._imageSize(buf, ext);
  if (!dims || dims.w > 4096 || dims.h > 4096) return { r: 'bad' };
  return { r: 'ok', buf, ext };
}

module.exports = { validRepo, cacheName, trimReleases, compare, fetchReleases, fetchCover, imageExt, STALE_MS, COVER_RE };
