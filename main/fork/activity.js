'use strict';
const { t } = require('./i18n');
// [FORK] Unlimited GameActivity-style session store & analytics engine.
// Persists sessions in <userData>/activity-sessions.json using atomic temp+rename writes.

const fs = require('fs');
const path = require('path');
const { cleanDeviceId } = require('./device-identity');
const { titleKey } = require('./util/game-identity');

let dataDir = null;
let sessionsFile = null;
let log = () => {};
let store = null; // { version: 1, sessions: [...] }
let activeSession = null; // { id, systemId, title, startedAt, source }
let metaLookup = () => ({ systemId: 'unknown', title: '' });
// [FORK] DISPOSITIVOS-PLAN slice 1: id of this device, stamped on every new session (none = this device, D2)
let getDeviceId = () => '';
let describeDevice = id => ({ deviceId: id, name: '', kind: '', local: true });
// [FORK] MULTI-CONTA-PLAN slice 3: the account active now (stamped on new sessions) and whose a moment was (for
// sessions without a stamp: before the accounts existed everything is the first account's, D4)
let getProfileId = () => '';
let profileAt = () => '';
const cleanProfileId = v => (typeof v === 'string' && /^p\d{1,4}$/.test(v) ? v : '');

function init(opts = {}) {
  dataDir = opts.userDataDir || dataDir;
  if (dataDir) sessionsFile = path.join(dataDir, 'activity-sessions.json');
  if (opts.log) log = opts.log;
  if (opts.metaLookup) metaLookup = opts.metaLookup;
  if (typeof opts.getDeviceId === 'function') getDeviceId = opts.getDeviceId;
  if (typeof opts.describeDevice === 'function') describeDevice = opts.describeDevice;
  if (typeof opts.getProfileId === 'function') getProfileId = opts.getProfileId;
  if (typeof opts.profileAt === 'function') profileAt = opts.profileAt;
  store = null;
}

function inferSystemFromId(id) {
  const s = String(id || '');
  if (!s) return 'unknown';
  if (/^steam-\d+$/i.test(s) || /^pc:/i.test(s) || /^(epic|gog|uplay|ubisoft|ea|xboxpc|quiver|custom)[-:]/i.test(s)) return 'pc';
  const m = /^([a-z0-9_-]{2,16}):/i.exec(s);
  if (m) return m[1].toLowerCase();
  return 'pc';
}

function inferTitleFromId(id) {
  const s = String(id || '');
  const idx = s.indexOf(':');
  const tail = idx >= 0 ? s.slice(idx + 1) : s;
  if (/[\\/]/.test(tail)) {
    const base = path.win32.basename(tail);
    if (/^eboot\.bin$/i.test(base) || /^default\.xex$/i.test(base)) {
      const parent = path.win32.basename(path.win32.dirname(tail));
      return parent || base;
    }
    return base.replace(/\.[a-z0-9]{1,5}$/i, '').trim() || tail;
  }
  return tail || 'Jogo';
}

function resolveMeta(id, explicit = {}) {
  let looked = {};
  try { looked = metaLookup(id) || {}; } catch (e) { log('activity: meta lookup failed:', e.message); }
  const systemId = String(explicit.systemId || looked.systemId || inferSystemFromId(id) || 'pc').toLowerCase();
  const title = String(explicit.title || looked.title || inferTitleFromId(id) || 'Jogo').trim();
  const source = String(explicit.source || looked.source || (systemId === 'pc' ? 'pc' : 'emulator'));
  return { systemId, title, source };
}

function sanitizeSummary(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out = {};
  let hasAny = false;
  for (const key of ['achUnlockedSession', 'achEarned', 'achTotal']) {
    if (raw[key] === null) {
      out[key] = null;
    } else if (raw[key] !== undefined && Number.isFinite(Number(raw[key]))) {
      out[key] = Math.max(0, Math.round(Number(raw[key])));
      hasAny = true;
    }
  }
  if (raw.capturesCount !== undefined && Number.isFinite(Number(raw.capturesCount))) {
    out.capturesCount = Math.max(0, Math.round(Number(raw.capturesCount)));
    hasAny = true;
  }
  if (Array.isArray(raw.captureThumbs)) {
    const thumbs = raw.captureThumbs
      .map(u => String(u || '').trim().slice(0, 512))
      .filter(Boolean)
      .slice(0, 3);
    if (thumbs.length) {
      out.captureThumbs = thumbs;
      hasAny = true;
    }
  }
  if (typeof raw.saveSynced === 'boolean') {
    out.saveSynced = raw.saveSynced;
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

function activeProfile() {
  try { return cleanProfileId(getProfileId()); } catch (e) { log('activity: active account read failed:', e.message); return ''; }
}
function ownerOf(x) {
  if (x.profileId) return x.profileId;
  try { return cleanProfileId(profileAt(x.startedAt)); } catch (e) { log('activity: account lookup failed:', e.message); return ''; }
}
// the sessions the active account sees; with no accounts module every session is shown
function visible() {
  const all = load().sessions;
  const me = activeProfile();
  if (!me) return all;
  return all.filter(x => (ownerOf(x) || me) === me);
}

function localDeviceId() {
  try { return cleanDeviceId(getDeviceId()); } catch (e) { log('activity: device id read failed:', e.message); return ''; }
}

function normalizeSession(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim().slice(0, 1024);
  const startedAt = Number(raw.startedAt);
  const durationSec = Math.max(0, Math.round(Number(raw.durationSec) || 0));
  if (!id || !Number.isFinite(startedAt) || startedAt <= 0) return null;
  const endedAt = Number.isFinite(Number(raw.endedAt)) && Number(raw.endedAt) >= startedAt
    ? Math.round(Number(raw.endedAt))
    : Math.round(startedAt + durationSec * 1000);
  const systemId = String(raw.systemId || inferSystemFromId(id)).toLowerCase().slice(0, 32);
  const title = String(raw.title || inferTitleFromId(id)).trim().slice(0, 200);
  const source = String(raw.source || 'boxshelf').slice(0, 32);
  const summary = sanitizeSummary(raw.summary);
  const out = { id, systemId, title, startedAt: Math.round(startedAt), endedAt, durationSec, source };
  const deviceId = cleanDeviceId(raw.deviceId);
  if (deviceId) out.deviceId = deviceId;
  const profileId = cleanProfileId(raw.profileId);
  if (profileId) out.profileId = profileId;
  if (raw.origin === 'cloud') out.origin = 'cloud';
  const remoteId = String(raw.remoteId || '').trim().slice(0, 128);
  if (remoteId) out.remoteId = remoteId;
  const syncedAt = Number(raw.syncedAt);
  if (Number.isFinite(syncedAt) && syncedAt > 0) out.syncedAt = Math.round(syncedAt);
  if (raw.includeInCloud === true) out.includeInCloud = true;
  if (summary) out.summary = summary;
  return out;
}

function load(legacyHistory = null) {
  if (store) return store;
  store = { version: 1, sessions: [] };
  if (sessionsFile) {
    let raw = null;
    try { raw = fs.readFileSync(sessionsFile, 'utf8'); } catch { /* no file yet: first run */ }
    if (raw != null) {
      try {
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed && parsed.sessions) ? parsed.sessions : [];
        store.sessions = list.map(normalizeSession).filter(Boolean);
        return store;
      } catch (e) {
        try { fs.copyFileSync(sessionsFile, `${sessionsFile}.corrupt-${Date.now()}`); } catch (e) { log('activity: could not keep the unreadable copy:', e.message); }
        log('activity: unreadable file backed up:', e.message);
      }
    }
  }
  if (legacyHistory && typeof legacyHistory === 'object') {
    seedFromLegacyHistory(legacyHistory);
  }
  return store;
}

function save() {
  if (!sessionsFile || !store) return;
  try {
    fs.mkdirSync(path.dirname(sessionsFile), { recursive: true });
    const tmp = `${sessionsFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store));
    fs.renameSync(tmp, sessionsFile);
  } catch (e) {
    log('activity: save failed:', e.message);
  }
}

function seedFromLegacyHistory(legacyHistory) {
  const s = store || (store = { version: 1, sessions: [] });
  let added = 0;
  for (const [id, entry] of Object.entries(legacyHistory || {})) {
    if (!entry || typeof entry !== 'object') continue;
    const meta = resolveMeta(id);
    if (Array.isArray(entry.s) && entry.s.length) {
      for (const pair of entry.s) {
        if (!Array.isArray(pair) || !pair[0]) continue;
        const startedAt = Math.round(Number(pair[0]) * 1000);
        const durationSec = Math.max(0, Math.round(Number(pair[1]) || 0));
        const norm = normalizeSession({ id, ...meta, startedAt, durationSec, source: 'boxshelf-legacy' });
        if (norm) { s.sessions.push(norm); added++; }
      }
    } else if (Number(entry.ms) > 0 && Number(entry.last) > 0) {
      const durationSec = Math.round(Number(entry.ms) / 1000);
      const startedAt = Math.max(1000, Math.round(Number(entry.last) - Number(entry.ms)));
      const norm = normalizeSession({ id, ...meta, startedAt, endedAt: Number(entry.last), durationSec, source: 'boxshelf-legacy' });
      if (norm) { s.sessions.push(norm); added++; }
    }
  }
  if (added > 0) {
    s.sessions.sort((a, b) => a.startedAt - b.startedAt);
    save();
    log('activity: seeded', added, 'sessions from history.json');
  }
  return added;
}

// ---------- Lifecycle hooks called from main.js ----------

function onStart(id, meta = {}, nowMs = Date.now()) {
  load();
  const resolved = resolveMeta(id, meta);
  activeSession = {
    id: String(id).slice(0, 1024),
    systemId: resolved.systemId,
    title: resolved.title,
    source: resolved.source,
    startedAt: Math.round(nowMs),
    deviceId: localDeviceId(),
    profileId: activeProfile()
  };
  return activeSession;
}

function onTrack(id, meta = {}, nowMs = Date.now()) {
  // Watched games (Steam / Epic / Ubisoft / EA / Xbox) via gamewatch.js
  return onStart(id, { ...meta, source: meta.source || 'watched' }, nowMs);
}

function onUndo() {
  activeSession = null;
}

// O jogo apareceu de fato (a janela dele ficou em tela cheia pela primeira vez). O que veio antes, desde o clique em
// Jogar, era o emulador ou o launcher preparando: atualização, instalação, loader. Esse tempo não é tempo jogado, então
// a sessão passa a começar aqui. Só o primeiro aviso conta; sem aviso nenhum, a sessão segue contando do lançamento.
// keepStart: o jogador já jogava em janela antes da tela cheia (playStartAfterFullscreen), e o início fica no lançamento.
function onPlaying(nowMs = Date.now(), { keepStart = false } = {}) {
  if (!activeSession) return null;
  if (activeSession.playingAt) return activeSession;
  activeSession.playingAt = keepStart ? activeSession.startedAt : Math.max(activeSession.startedAt, Math.round(nowMs));
  return activeSession;
}

// [FORK] Quanto o primeiro GAMEFS pode tirar do início (revisão de 06/12/2026). O padwatch espera a tela cheia por até
// 30 min, então deslocar sempre apagava o tempo de quem jogou em janela e só depois foi para tela cheia. O sinal é a
// contagem do padwatch: segundos com botão apertado no controle (windowPlaySec) somados aos segundos com entrada de
// teclado ou mouse (windowInputSec, B1 da revisão da 1.28.0), sempre com a janela do jogo na frente e a capa baixa. Com
// WINDOW_PLAY_MIN_SEC ou mais, o jogador já jogava e o início fica; abaixo disso, o que veio antes era preparo e sai.
const WINDOW_PLAY_MIN_SEC = 20;
function playStartAfterFullscreen({ startedAt, fsAt, windowPlaySec = 0, windowInputSec = 0 } = {}) {
  const start = Math.round(+startedAt || 0), fs = Math.max(start, Math.round(+fsAt || start));
  const active = Math.max(0, +windowPlaySec || 0) + Math.max(0, +windowInputSec || 0);
  if (active >= WINDOW_PLAY_MIN_SEC) return { at: start, discardedMs: 0, keepStart: true };
  return { at: fs, discardedMs: fs - start, keepStart: false };
}

const MIN_SESSION_SEC = 300; // [FORK] < 5 min = teste ou crash, não conta como sessão
function defaultMinSessionSec() {
  const v = Number(process.env.ORBITALS_MIN_SESSION_SEC);
  return process.env.ORBITALS_MIN_SESSION_SEC != null && process.env.ORBITALS_MIN_SESSION_SEC !== '' && Number.isFinite(v) && v >= 0 ? v : MIN_SESSION_SEC;
}

function onEnd(nowMs = Date.now(), minDurationSec = defaultMinSessionSec()) {
  if (!activeSession) return null;
  const s = load();
  const cur = activeSession;
  activeSession = null;
  if (cur.playingAt) cur.startedAt = cur.playingAt;
  const endedAt = Math.max(cur.startedAt, Math.round(nowMs));
  const durationSec = Math.max(0, Math.round((endedAt - cur.startedAt) / 1000));
  if (durationSec < minDurationSec) return null;
  const rec = normalizeSession({
    id: cur.id,
    systemId: cur.systemId,
    title: cur.title,
    startedAt: cur.startedAt,
    endedAt,
    durationSec,
    source: cur.source,
    deviceId: cur.deviceId || localDeviceId(),
    profileId: cur.profileId || activeProfile()
  });
  if (!rec) return null;
  s.sessions.push(rec);
  save();
  return rec;
}

// ---------- Bulk merge (Playnite importer, backup restore) ----------

const normKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

function mergeSessions(incoming = [], { minDurationSec = MIN_SESSION_SEC } = {}) {
  const s = load();
  const minSec = Math.max(0, Number(minDurationSec) || 0);
  const seen = new Set();
  for (const x of s.sessions) {
    // 60s bucket prevents duplicates across minor timestamp rounding
    const bucket = Math.floor(x.startedAt / 60000);
    seen.add(`${x.id}|${bucket}`);
    seen.add(`${x.systemId}|${normKey(x.title)}|${bucket}`);
  }
  let added = 0;
  let skipped = 0;
  const here = localDeviceId();
  for (const raw of incoming) {
    const rec = normalizeSession(raw && !raw.deviceId && here ? { ...raw, deviceId: here } : raw);
    if (!rec || rec.durationSec <= 0 || rec.durationSec < minSec) { skipped++; continue; }
    const bucket = Math.floor(rec.startedAt / 60000);
    const k1 = `${rec.id}|${bucket}`;
    const k2 = `${rec.systemId}|${normKey(rec.title)}|${bucket}`;
    if (seen.has(k1) || seen.has(k2)) { skipped++; continue; }
    seen.add(k1);
    seen.add(k2);
    s.sessions.push(rec);
    added++;
  }
  if (added > 0) {
    s.sessions.sort((a, b) => a.startedAt - b.startedAt);
    save();
  }
  return { added, skipped, total: s.sessions.length };
}

// Cloud-pulled sessions from other devices (DISPOSITIVOS-PLAN slice 6, D3/D12).
// Always stamped origin: 'cloud' and requires a non-local deviceId so it is never re-pushed.
function mergeCloudSessions(incoming = [], { minDurationSec = MIN_SESSION_SEC } = {}) {
  const s = load();
  const minSec = Math.max(0, Number(minDurationSec) || 0);
  const seenRemote = new Set();
  const seenSlot = new Set();
  for (const x of s.sessions) {
    if (x.remoteId) seenRemote.add(x.remoteId);
    const bucket = Math.floor(x.startedAt / 60000);
    const tk = titleKey(x.title);
    seenSlot.add(`${x.id}|${bucket}`);
    if (tk) seenSlot.add(`${x.deviceId || ''}|${tk}|${bucket}`);
    if (tk) seenSlot.add(`${tk}|${bucket}|${x.durationSec}`);
  }
  let added = 0;
  let skipped = 0;
  const here = localDeviceId();
  for (const raw of Array.isArray(incoming) ? incoming : []) {
    if (!raw || typeof raw !== 'object') { skipped++; continue; }
    const devId = cleanDeviceId(raw.deviceId);
    if (!devId || (here && devId === here)) { skipped++; continue; }
    const rec = normalizeSession({
      ...raw,
      deviceId: devId,
      origin: 'cloud',
      source: 'hub-cloud'
    });
    if (!rec || rec.durationSec <= 0 || rec.durationSec < minSec) { skipped++; continue; }
    const bucket = Math.floor(rec.startedAt / 60000);
    const tk = titleKey(rec.title);
    const k1 = `${rec.id}|${bucket}`;
    const k2 = tk ? `${rec.deviceId}|${tk}|${bucket}` : '';
    const k3 = tk ? `${tk}|${bucket}|${rec.durationSec}` : '';
    if ((rec.remoteId && seenRemote.has(rec.remoteId)) || seenSlot.has(k1) || (k2 && seenSlot.has(k2)) || (k3 && seenSlot.has(k3))) {
      skipped++;
      continue;
    }
    if (rec.remoteId) seenRemote.add(rec.remoteId);
    seenSlot.add(k1);
    if (k2) seenSlot.add(k2);
    if (k3) seenSlot.add(k3);
    s.sessions.push(rec);
    added++;
  }
  if (added > 0) {
    s.sessions.sort((a, b) => a.startedAt - b.startedAt);
    save();
  }
  return { added, skipped, total: s.sessions.length };
}

function isRecompSession(session) {
  if (!session) return false;
  const sys = String(session.system || session.platform || '').trim().toLowerCase();
  if (sys === 'recomp') return true;
  const gid = String(session.id || '').trim().toLowerCase();
  return gid.startsWith('recomp:') || gid.startsWith('recomp-') || gid.startsWith('recomp_');
}

function markSessionsSynced(upToMs = Date.now(), minDurationSec = 300) {
  const s = load();
  const limit = Number(upToMs) || Date.now();
  const minSec = Math.max(0, Number(minDurationSec) || 0);
  let marked = 0;
  for (const x of s.sessions) {
    if (!x || x.origin === 'cloud' || x.syncedAt) continue;
    if (((x.durationSec || 0) < minSec || isRecompSession(x)) && !x.includeInCloud) continue;
    if (x.startedAt <= limit) {
      x.syncedAt = limit;
      marked++;
    }
  }
  if (marked > 0) save();
  return marked;
}

function cloudSyncStatus(session, { hubLinked = false, minDurationSec = 300 } = {}) {
  if (!session) return { status: 'local', label: 'Apenas local' };
  if (session.origin === 'cloud' || (Number(session.syncedAt) || 0) > 0) {
    return { status: 'synced', label: 'Sincronizada na conta' };
  }
  if (isRecompSession(session) && !session.includeInCloud) {
    return { status: 'short', manualOnly: true, label: t('Apenas local (RECOMP manual)') };
  }
  if ((Number(session.durationSec) || 0) < minDurationSec && !session.includeInCloud) {
    return { status: 'short', label: t('Apenas local (< 5 min)') };
  }
  if (hubLinked) {
    return { status: 'pending', label: t('Aguardando sincronização') };
  }
  return { status: 'local', label: t('Conta não vinculada') };
}

function setSessionCloudInclude(gameId, startedAt, include = true) {
  const s = load();
  const gid = String(gameId || '').trim();
  const st = Math.round(Number(startedAt) || 0);
  if (!gid || st <= 0) return null;
  let match = s.sessions.find(x => x.id === gid && x.startedAt === st);
  if (!match) {
    let bestDiff = 60001;
    for (const x of s.sessions) {
      if (x.id !== gid) continue;
      const diff = Math.abs(x.startedAt - st);
      if (diff < bestDiff) { bestDiff = diff; match = x; }
    }
  }
  if (!match) return null;
  if (include) {
    match.includeInCloud = true;
  } else if (!match.syncedAt && match.origin !== 'cloud') {
    delete match.includeInCloud;
  }
  save();
  return { ...match };
}

function updateSessionSummary(gameId, startedAt, summaryPatch) {
  const s = load();
  const gid = String(gameId || '').trim();
  const st = Math.round(Number(startedAt) || 0);
  if (!gid || st <= 0) return null;
  let match = s.sessions.find(x => x.id === gid && x.startedAt === st);
  if (!match) {
    let bestDiff = 60001;
    for (const x of s.sessions) {
      if (x.id !== gid) continue;
      const diff = Math.abs(x.startedAt - st);
      if (diff < bestDiff) { bestDiff = diff; match = x; }
    }
  }
  if (!match) return null;
  const clean = sanitizeSummary(summaryPatch);
  if (clean) match.summary = clean;
  save();
  return match;
}

function findSession({ gameId, startedAt, endedAt } = {}) {
  const s = load();
  const gid = String(gameId || '').trim();
  const st = Math.round(Number(startedAt) || 0);
  const en = Math.round(Number(endedAt) || 0);
  let match = null;

  if (gid && st > 0) {
    match = s.sessions.find(x => x.id === gid && x.startedAt === st) || null;
  }
  if (!match && gid && (st > 0 || en > 0)) {
    let bestDiff = 90001;
    for (const x of s.sessions) {
      if (x.id !== gid) continue;
      const d1 = st > 0 ? Math.abs(x.startedAt - st) : Infinity;
      const d2 = en > 0 ? Math.abs((x.endedAt || x.startedAt) - en) : Infinity;
      const d = Math.min(d1, d2);
      if (d < bestDiff) { bestDiff = d; match = x; }
    }
  }
  if (!match && (st > 0 || en > 0)) {
    let bestDiff = st > 0 ? 5001 : 15001;
    for (const x of s.sessions) {
      const d1 = st > 0 ? Math.abs(x.startedAt - st) : Infinity;
      const d2 = en > 0 ? Math.abs((x.endedAt || x.startedAt) - en) : Infinity;
      const d = Math.min(d1, d2);
      if (d < bestDiff) { bestDiff = d; match = x; }
    }
  }
  if (!match) return null;

  const sameGame = s.sessions.filter(x => x.id === match.id);
  const ordered = sameGame.slice().sort((a, b) => a.startedAt - b.startedAt);
  const idx = ordered.indexOf(match);
  const sessionNumber = idx >= 0 ? idx + 1 : ordered.length;
  const totalSec = ordered.reduce((acc, x) => acc + (Number(x.durationSec) || 0), 0);
  return {
    session: match,
    sessionNumber,
    totalSessions: ordered.length,
    totalSec
  };
}

function clearAll() {
  store = { version: 1, sessions: [] };
  activeSession = null;
  save();
  return { ok: true };
}

// ---------- Queries & Aggregations ----------

function localDayKey(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localMonthKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function computeGamesMap(sessions, filterSystemId = null) {
  const map = new Map();
  const yearFrom = new Date(new Date().getFullYear(), 0, 1).getTime();
  for (const x of sessions) {
    if (filterSystemId && x.systemId !== filterSystemId) continue;
    let g = map.get(x.id);
    if (!g) {
      g = {
        id: x.id,
        systemId: x.systemId,
        title: x.title,
        totalSec: 0,
        yearSec: 0, // só as sessões do ano corrente
        sessions: 0,
        longestSec: 0,
        firstMs: x.startedAt,
        lastMs: x.endedAt
      };
      map.set(x.id, g);
    }
    g.totalSec += x.durationSec;
    if (x.startedAt >= yearFrom) g.yearSec += x.durationSec;
    g.sessions += 1;
    if (x.durationSec > g.longestSec) g.longestSec = x.durationSec;
    if (x.startedAt < g.firstMs) g.firstMs = x.startedAt;
    if (x.endedAt > g.lastMs) g.lastMs = x.endedAt;
    if (x.title && x.title.length > g.title.length) g.title = x.title;
  }
  return map;
}

function mostPlayed(systemId = null) {
  const sessions = visible(); // [FORK] the active account's
  const map = computeGamesMap(sessions, systemId ? String(systemId).toLowerCase() : null);
  let best = null;
  for (const g of map.values()) {
    if (!best || g.totalSec > best.totalSec || (g.totalSec === best.totalSec && g.lastMs > best.lastMs)) {
      best = g;
    }
  }
  return best;
}

function byPlatform() {
  const sessions = visible(); // [FORK] the active account's
  const out = {};
  const perPlatGames = new Map();
  for (const x of sessions) {
    const sys = x.systemId || 'pc';
    if (!out[sys]) {
      out[sys] = { systemId: sys, totalSec: 0, sessions: 0, gamesPlayed: 0, lastMs: 0, mostPlayed: null };
      perPlatGames.set(sys, new Map());
    }
    const p = out[sys];
    p.totalSec += x.durationSec;
    p.sessions += 1;
    if (x.endedAt > p.lastMs) p.lastMs = x.endedAt;

    const gm = perPlatGames.get(sys);
    let g = gm.get(x.id);
    if (!g) {
      g = { id: x.id, systemId: sys, title: x.title, totalSec: 0, sessions: 0, lastMs: 0 };
      gm.set(x.id, g);
    }
    g.totalSec += x.durationSec;
    g.sessions += 1;
    if (x.endedAt > g.lastMs) g.lastMs = x.endedAt;
  }
  for (const [sys, gm] of perPlatGames.entries()) {
    out[sys].gamesPlayed = gm.size;
    let best = null;
    for (const g of gm.values()) {
      if (!best || g.totalSec > best.totalSec) best = g;
    }
    out[sys].mostPlayed = best;
  }
  return out;
}

// [FORK] Sessions imported from Playnite before their game was in the library kept the Playnite id
// ("playnite:<guid>"), so the game page (which counts by id) showed no time for them: 156 sessions of 34 games
// on the owner's PC, REANIMAL among them (28/11/2026). Once the library is known, each one is moved to the library
// game with the same title, preferring the same system, then a store shelf over "Jogos Locais". A title that
// still matches two different games is left alone.
// (1.13) Also a session whose game moved (a ROM put into a subfolder: its id is the old path, 8 sessions of Mario
// Party Superstars on 30/11/2026): when its id is no longer in the library, it goes to the one game of the same title
// on the same system. Stricter than the Playnite case: never across systems.
// (1.38) Same for a session pulled from another device before its game was here ("cloud:<name>", system "cloud"): Palworld had 35.
const PC_SHELF = id => id === 'pc' || id === 'local' || id === 'fangames' || id === 'custom' || id === 'recomp' || id === 'web' || /^pc-/.test(id);

function relinkOrphans(shelves = []) {
  const byKey = new Map();
  const known = new Set();
  for (const sh of shelves || []) {
    const shelfId = String((sh && sh.id) || '');
    if (!shelfId || shelfId === 'home' || shelfId === 'all') continue;
    const systemId = PC_SHELF(shelfId) ? 'pc' : shelfId.toLowerCase();
    for (const g of (sh && sh.games) || []) {
      if (g && g.id) known.add(String(g.id));
      const key = g && g.id && titleKey(g.title);
      if (!key) continue;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({ id: String(g.id), title: String(g.title || '').trim(), systemId, local: shelfId === 'local' || shelfId === 'fangames' });
    }
  }
  if (!byKey.size) return { relinked: 0 };

  const s = load();
  let relinked = 0;
  for (const x of s.sessions) {
    const fromPlaynite = x.id.startsWith('playnite:') || x.id.startsWith('cloud:'); // neither knows the system of the library game
    if (!fromPlaynite && known.has(x.id)) continue; // its game is in the library: nothing to do
    let cands = byKey.get(titleKey(x.title)) || [];
    const sameSys = cands.filter(c => c.systemId === x.systemId);
    if (sameSys.length || !fromPlaynite) cands = sameSys;
    if (new Set(cands.map(c => c.id)).size > 1) cands = cands.filter(c => !c.local);
    const ids = new Set(cands.map(c => c.id));
    if (ids.size !== 1) continue;
    const c = cands[0];
    x.id = c.id;
    x.systemId = c.systemId;
    if (c.title) x.title = c.title;
    relinked++;
  }
  if (relinked) {
    log('activity: re-linked', relinked, 'orphan sessions to library games');
    save();
  }
  return { relinked };
}

// ---------- Hours per device (DISPOSITIVOS-PLAN D4) ----------
// A session without deviceId is from this device (D2).
function deviceKeyOf(x) {
  return (x && x.deviceId) || localDeviceId() || 'local';
}

function labelDevice(key) {
  try {
    const d = describeDevice(key === 'local' ? '' : key) || {};
    return { deviceId: key, name: String(d.name || ''), kind: String(d.kind || ''), local: !!d.local };
  } catch (e) {
    log('activity: device label failed:', e.message);
    return { deviceId: key, name: '', kind: '', local: key === (localDeviceId() || 'local') };
  }
}

// [{ deviceId, name, kind, local, totalSec, sessions }], most played first.
function devicesOf(list) {
  const map = new Map();
  for (const x of list) {
    const key = deviceKeyOf(x);
    let d = map.get(key);
    if (!d) { d = { totalSec: 0, sessions: 0 }; map.set(key, d); }
    d.totalSec += Number(x.durationSec) || 0;
    d.sessions += 1;
  }
  return [...map.entries()]
    .map(([key, v]) => ({ ...labelDevice(key), ...v }))
    .sort((a, b) => b.totalSec - a.totalSec);
}

// Name of the device a session was played on, only when the store has more than one device (else '').
function deviceNameFor(session) {
  const { sessions } = load();
  const keys = new Set();
  for (const x of sessions) { keys.add(deviceKeyOf(x)); if (keys.size > 1) break; }
  if (keys.size < 2) return '';
  return labelDevice(deviceKeyOf(session)).name;
}

function withDeviceNames(list, devices) {
  if (devices.length < 2) return list;
  const names = new Map(devices.map(d => [d.deviceId, d.name]));
  return list.map(x => ({ ...x, deviceName: names.get(deviceKeyOf(x)) || '' }));
}

function byGame(gameId, limit = 50, { all = false } = {}) {
  const sessions = all ? load().sessions : visible(); // [FORK] all: every account (importers)
  const target = String(gameId || '');
  const list = sessions.filter(x => x.id === target);
  if (!list.length) {
    return { id: target, totalSec: 0, sessions: 0, longestSec: 0, avgSec: 0, firstMs: 0, lastMs: 0, recentSessions: [], byDevice: [] };
  }
  let totalSec = 0;
  let longestSec = 0;
  let firstMs = list[0].startedAt;
  let lastMs = list[0].endedAt;
  for (const x of list) {
    totalSec += x.durationSec;
    if (x.durationSec > longestSec) longestSec = x.durationSec;
    if (x.startedAt < firstMs) firstMs = x.startedAt;
    if (x.endedAt > lastMs) lastMs = x.endedAt;
  }
  const byDevice = devicesOf(list);
  const recentSessions = withDeviceNames(list.slice(-limit).reverse(), byDevice);
  return {
    id: target,
    systemId: list[list.length - 1].systemId,
    title: list[list.length - 1].title,
    totalSec,
    sessions: list.length,
    longestSec,
    avgSec: Math.round(totalSec / list.length),
    firstMs,
    lastMs,
    recentSessions,
    byDevice
  };
}

function allGamesStats() {
  const sessions = visible(); // [FORK] the active account's
  const map = computeGamesMap(sessions, null);
  const out = {};
  for (const [k, v] of map.entries()) out[k] = v;
  return out;
}

function computeStreakDays(daySet, nowMs = Date.now()) {
  if (!daySet.size) return 0;
  let streak = 0;
  const cursor = new Date(nowMs);
  cursor.setHours(12, 0, 0, 0);
  // If user hasn't played today yet, still count consecutive days ending yesterday
  if (!daySet.has(localDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySet.has(localDayKey(cursor.getTime()))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function summary(nowMs = Date.now()) {
  const sessions = visible(); // [FORK] the active account's
  const day7 = nowMs - 7 * 86400e3;
  const day30 = nowMs - 30 * 86400e3;
  let totalSec = 0;
  let last7Sec = 0;
  let last30Sec = 0;
  const days = new Set();
  for (const x of sessions) {
    totalSec += x.durationSec;
    if (x.endedAt >= day7) last7Sec += x.durationSec;
    if (x.endedAt >= day30) last30Sec += x.durationSec;
    days.add(localDayKey(x.startedAt));
  }
  const gamesMap = computeGamesMap(sessions, null);
  const topGames = [...gamesMap.values()]
    .sort((a, b) => b.totalSec - a.totalSec || b.lastMs - a.lastMs)
    .slice(0, 20);
  const recentSessions = sessions.slice(-40).reverse();
  return {
    totalSec,
    totalSessions: sessions.length,
    uniqueGames: gamesMap.size,
    activeDays: days.size,
    streakDays: computeStreakDays(days, nowMs),
    last7Sec,
    last30Sec,
    mostPlayed: topGames[0] || null,
    topGames,
    platforms: byPlatform(),
    recentSessions
  };
}

function timeline(opts = {}) {
  const range = opts.range || '30d';
  const systemId = opts.systemId ? String(opts.systemId).toLowerCase() : null;
  const gameId = opts.gameId ? String(opts.gameId) : null;
  const nowMs = opts.nowMs || Date.now();
  const sessions = visible(); // [FORK] the active account's

  const filtered = sessions.filter(x => {
    if (systemId && x.systemId !== systemId) return false;
    if (gameId && x.id !== gameId) return false;
    return true;
  });

  const buckets = [];
  const byKey = new Map();

  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30;
    const base = new Date(nowMs);
    base.setHours(12, 0, 0, 0);
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(base.getTime() - i * 86400e3);
      const key = localDayKey(d.getTime());
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const b = { key, label, totalSec: 0, sessions: 0 };
      buckets.push(b);
      byKey.set(key, b);
    }
    for (const x of filtered) {
      const b = byKey.get(localDayKey(x.startedAt));
      if (b) { b.totalSec += x.durationSec; b.sessions += 1; }
    }
  } else {
    // 12 months
    const base = new Date(nowMs);
    const monthsPt = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 15);
      const key = localMonthKey(d.getTime());
      const label = `${monthsPt[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;
      const b = { key, label, totalSec: 0, sessions: 0 };
      buckets.push(b);
      byKey.set(key, b);
    }
    for (const x of filtered) {
      const b = byKey.get(localMonthKey(x.startedAt));
      if (b) { b.totalSec += x.durationSec; b.sessions += 1; }
    }
  }

  return {
    range,
    buckets,
    recent: filtered.slice(-60).reverse()
  };
}

const PC_SYSTEM_IDS = new Set(['pc', 'steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'battlenet', 'local', 'fangames', 'custom', 'recomp', 'web']);

function richOverview({ days = 30, deviceId = '' } = {}) {
  const allSessions = visible(); // [FORK] the active account's
  const devices = devicesOf(allSessions);
  const wantDev = String(deviceId || '').trim();
  const s = {
    sessions: wantDev ? allSessions.filter(x => deviceKeyOf(x) === wantDev) : allSessions
  };
  const nowMs = Date.now();
  const winDays = days === 90 ? 90 : 30;
  const cut30 = nowMs - 30 * 86400e3;
  const cut14 = nowMs - 14 * 86400e3;
  const cutWin = nowMs - winDays * 86400e3;
  const currentYear = new Date(nowMs).getFullYear();
  const cutYear = new Date(currentYear, 0, 1, 0, 0, 0, 0).getTime();

  let monthSec = 0;
  let twoWeeksSec = 0;
  let totalSec = 0;
  const byGame30 = new Map();
  const byGameYear = new Map();
  const byGameAll = new Map();
  const byPlat = new Map();

  const buckets = [];
  const byDayKey = new Map();
  const base = new Date(nowMs);
  base.setHours(12, 0, 0, 0);
  for (let i = winDays - 1; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86400e3);
    const key = localDayKey(d.getTime());
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const b = { key, label, pcSec: 0, consoleSec: 0, totalSec: 0, sessions: 0, byPlat: {} };
    buckets.push(b);
    byDayKey.set(key, b);
  }

  for (const x of s.sessions) {
    const dur = Number(x.durationSec) || 0;
    const st = Number(x.startedAt) || 0;
    const sys = x.systemId || inferSystemFromId(x.id);
    const isPc = PC_SYSTEM_IDS.has(sys);
    totalSec += dur;
    if (st >= cut30) monthSec += dur;
    if (st >= cut14) twoWeeksSec += dur;

    const addGame = (map) => {
      let g = map.get(x.id);
      if (!g) {
        g = { id: x.id, title: x.title || inferTitleFromId(x.id), systemId: sys, totalSec: 0, sessions: 0, lastMs: 0 };
        map.set(x.id, g);
      }
      g.totalSec += dur;
      g.sessions += 1;
      if (st > g.lastMs) { g.lastMs = st; if (x.title) g.title = x.title; }
    };
    addGame(byGameAll);
    if (st >= cutYear) addGame(byGameYear);
    if (st >= cutWin) addGame(byGame30);

    let p = byPlat.get(sys);
    if (!p) { p = { systemId: sys, totalSec: 0, sessions: 0 }; byPlat.set(sys, p); }
    p.totalSec += dur;
    p.sessions += 1;

    const b = byDayKey.get(localDayKey(st));
    if (b) {
      if (isPc) b.pcSec += dur;
      else b.consoleSec += dur;
      b.totalSec += dur;
      b.sessions += 1;
      b.byPlat[sys] = (b.byPlat[sys] || 0) + dur;
    }
  }

  const periodTotalSec = buckets.reduce((a, b) => a + b.totalSec, 0);
  const avgSecPerDay = Math.round(periodTotalSec / Math.max(1, buckets.length));
  const sortGames = map => [...map.values()].sort((a, b) => b.totalSec - a.totalSec).slice(0, 16);

  const deviceNames = new Map(devices.map(d => [d.deviceId, d.name || (d.local ? 'Este aparelho' : d.deviceId)]));
  const recentSessions = s.sessions
    .slice()
    .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
    .slice(0, 40)
    .map(x => {
      const sys = x.systemId || inferSystemFromId(x.id);
      const dKey = deviceKeyOf(x);
      return {
        id: x.id,
        title: x.title || inferTitleFromId(x.id),
        systemId: sys,
        isPc: PC_SYSTEM_IDS.has(sys),
        startedAt: x.startedAt,
        endedAt: x.endedAt || (x.startedAt + (x.durationSec || 0) * 1000),
        durationSec: x.durationSec || 0,
        source: x.source || '',
        origin: x.origin || '',
        syncedAt: Number(x.syncedAt) || 0,
        includeInCloud: !!x.includeInCloud,
        deviceId: dKey,
        deviceName: deviceNames.get(dKey) || ''
      };
    });

  return {
    days: winDays,
    deviceId: wantDev,
    year: currentYear,
    totalSec,
    totalSessions: s.sessions.length,
    uniqueGames: byGameAll.size,
    monthSec,
    twoWeeksSec,
    avgSecPerDay,
    buckets,
    topGamesPeriod: sortGames(byGame30),
    topGamesYear: sortGames(byGameYear),
    topGamesAll: sortGames(byGameAll),
    platforms: [...byPlat.values()].sort((a, b) => b.totalSec - a.totalSec),
    devices,
    recentSessions
  };
}

function retrospective({ year = 0, deviceId = '' } = {}) {
  const allSessions = visible();
  const devices = devicesOf(allSessions);
  const wantDev = String(deviceId || '').trim();
  const scoped = wantDev ? allSessions.filter(x => deviceKeyOf(x) === wantDev) : allSessions;

  const yearsSet = new Set();
  const firstPlayByGame = new Map();
  for (const x of scoped) {
    const st = Number(x.startedAt) || 0;
    if (!st) continue;
    yearsSet.add(new Date(st).getFullYear());
    const prev = firstPlayByGame.get(x.id);
    if (prev === undefined || st < prev) firstPlayByGame.set(x.id, st);
  }
  const now = new Date();
  const curYear = now.getFullYear();
  const years = [...yearsSet].sort((a, b) => b - a);
  if (!years.length) years.push(curYear);
  const targetYear = (Number(year) && yearsSet.has(Number(year))) ? Number(year) : years[0];

  const yearSessions = scoped.filter(x => {
    const st = Number(x.startedAt) || 0;
    return st && new Date(st).getFullYear() === targetYear;
  });

  const porMes = Array(12).fill(0);
  const porMesPlat = Array.from({ length: 12 }, () => ({}));
  const byPlatYear = new Map();
  const byHour = Array(24).fill(0);
  const byGame = new Map();
  const byMonthGames = Array.from({ length: 12 }, () => new Map());
  const byDevice = new Map();
  const activeDays = new Set();
  let totalSec = 0;

  for (const x of yearSessions) {
    const dur = Number(x.durationSec) || 0;
    const st = Number(x.startedAt) || 0;
    if (!st || dur <= 0) continue;
    const d = new Date(st);
    const m = d.getMonth();
    const h = d.getHours();
    const sys = x.systemId || inferSystemFromId(x.id);
    const title = x.title || inferTitleFromId(x.id);

    totalSec += dur;
    porMes[m] += dur;
    porMesPlat[m][sys] = (porMesPlat[m][sys] || 0) + dur;
    byPlatYear.set(sys, (byPlatYear.get(sys) || 0) + dur);
    byHour[h] += dur;
    activeDays.add(localDayKey(st));

    let g = byGame.get(x.id);
    if (!g) {
      g = { id: x.id, title, systemId: sys, totalSec: 0, sessions: 0, firstMs: firstPlayByGame.get(x.id) || st };
      byGame.set(x.id, g);
    }
    g.totalSec += dur;
    g.sessions += 1;

    const mm = byMonthGames[m];
    let mg = mm.get(x.id);
    if (!mg) {
      const firstMs = firstPlayByGame.get(x.id) || st;
      const fd = new Date(firstMs);
      const estreou = fd.getFullYear() === targetYear && fd.getMonth() === m;
      mg = { id: x.id, title, systemId: sys, totalSec: 0, estreou };
      mm.set(x.id, mg);
    }
    mg.totalSec += dur;

    const dKey = deviceKeyOf(x);
    let dev = byDevice.get(dKey);
    if (!dev) {
      const info = labelDevice(dKey);
      dev = { deviceId: dKey, name: info.name || (info.local ? 'Este aparelho' : dKey), kind: info.kind || '', totalSec: 0, gamesMap: new Map() };
      byDevice.set(dKey, dev);
    }
    dev.totalSec += dur;
    let dg = dev.gamesMap.get(x.id);
    if (!dg) { dg = { id: x.id, title, systemId: sys, totalSec: 0 }; dev.gamesMap.set(x.id, dg); }
    dg.totalSec += dur;
  }

  let peakHour = 20;
  let peakVal = -1;
  for (let h = 0; h < 24; h++) {
    if (byHour[h] > peakVal) { peakVal = byHour[h]; peakHour = h; }
  }
  const personaId = peakHour < 5 ? 'DAWN' : peakHour < 12 ? 'MORNING' : peakHour < 18 ? 'DAY' : 'NIGHT';

  const topGames = [...byGame.values()].sort((a, b) => b.totalSec - a.totalSec);
  const meses = byMonthGames.map((map, mes) => {
    const jogos = [...map.values()].sort((a, b) => b.totalSec - a.totalSec);
    return {
      mes,
      totalSec: porMes[mes],
      estreias: jogos.filter(j => j.estreou).length,
      jogos
    };
  });

  const porAparelho = [...byDevice.values()]
    .sort((a, b) => b.totalSec - a.totalSec)
    .map(d => ({
      deviceId: d.deviceId,
      name: d.name,
      kind: d.kind,
      totalSec: d.totalSec,
      gamesCount: d.gamesMap.size,
      jogos: [...d.gamesMap.values()].sort((a, b) => b.totalSec - a.totalSec).slice(0, 5)
    }));

  const currentMonthIdx = targetYear === curYear ? now.getMonth() : null;
  const closedMonths = porMes.filter((sec, i) => sec > 0 && (currentMonthIdx === null || i < currentMonthIdx));
  const avgMonthSec = closedMonths.length
    ? Math.round(closedMonths.reduce((a, b) => a + b, 0) / closedMonths.length)
    : (porMes.some(x => x > 0) ? Math.round(totalSec / porMes.filter(x => x > 0).length) : 0);

  return {
    year: targetYear,
    years,
    deviceId: wantDev,
    devices,
    totalSec,
    totalSessions: yearSessions.length,
    uniqueGames: byGame.size,
    activeDays: activeDays.size,
    peakHour,
    personaId,
    byHour,
    porMes,
    porMesPlat,
    platforms: [...byPlatYear.entries()].map(([systemId, sec]) => ({ systemId, totalSec: sec })).sort((a, b) => b.totalSec - a.totalSec),
    currentMonthIdx,
    avgMonthSec,
    topGames,
    meses,
    porAparelho
  };
}

function pruneShortSessions(minDurationSec = MIN_SESSION_SEC) {
  const s = load();
  const minSec = Math.max(0, Number(minDurationSec) || 0);
  const before = s.sessions.length;
  s.sessions = s.sessions.filter(x => (Number(x && x.durationSec) || 0) >= minSec);
  const removed = before - s.sessions.length;
  if (removed > 0) save();
  return { removed, remaining: s.sessions.length };
}

module.exports = {
  MIN_SESSION_SEC,
  init,
  load,
  save,
  seedFromLegacyHistory,
  onStart,
  onTrack,
  onUndo,
  onPlaying,
  playStartAfterFullscreen,
  onEnd,
  mergeSessions,
  mergeCloudSessions,
  pruneShortSessions,
  markSessionsSynced,
  cloudSyncStatus,
  isRecompSession,
  setSessionCloudInclude,
  updateSessionSummary,
  findSession,
  relinkOrphans,
  clearAll,
  mostPlayed,
  byPlatform,
  byGame,
  allGamesStats,
  summary,
  timeline,
  richOverview,
  retrospective,
  deviceNameFor,
  inferSystemFromId,
  inferTitleFromId
};
