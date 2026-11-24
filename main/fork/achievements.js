'use strict';

const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const fsx = require('./util/fsx');
const { isInside } = require('./util/safe-path');
const { createCoverResolver } = require('./achievement-covers');

const text = (v, max = 512) => String(v == null ? '' : v).slice(0, max);
const timestamp = value => { const n = typeof value === 'number' ? value : Date.parse(value); return Number.isFinite(n) && n > 0 ? n : null; };
const defaults = () => ({ revealSecrets: false, highlightCompleted: true, tracking: true, toastEnabled: true, toastSound: true, toastPosition: 'bottom-right', toastSeconds: 6, pollSeconds: 15, providers: [], toastStyle: 'playnite', toastVolume: 70, toastScale: 100, toastDescription: true, toastGameName: true, toastRarity: true, toastAccent: '#35d4b0' });
function cleanSettings(raw = {}) {
  const out = defaults();
  for (const key of ['revealSecrets', 'highlightCompleted', 'tracking', 'toastEnabled', 'toastSound', 'toastDescription', 'toastGameName', 'toastRarity']) if (typeof raw[key] === 'boolean') out[key] = raw[key];
  if (['playnite', 'xbox', 'compact'].includes(raw.toastStyle)) out.toastStyle = raw.toastStyle;
  out.toastVolume = Math.max(0, Math.min(100, Number.isFinite(Number(raw.toastVolume)) ? Number(raw.toastVolume) : 70));
  out.toastScale = Math.max(75, Math.min(150, Number(raw.toastScale) || 100));
  if (/^#[0-9a-f]{6}$/i.test(raw.toastAccent || '')) out.toastAccent = raw.toastAccent;
  if (['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(raw.toastPosition)) out.toastPosition = raw.toastPosition;
  out.toastSeconds = Math.max(3, Math.min(15, Number(raw.toastSeconds) || 6));
  out.pollSeconds = Math.max(10, Math.min(120, Number(raw.pollSeconds) || 15));
  out.providers = Array.isArray(raw.providers) ? [...new Set(raw.providers.map(v => text(v, 40)))].slice(0, 32) : [];
  return out;
}
function normalizeAchievement(raw) {
  const percent = raw.rarity == null ? null : Number(raw.rarity);
  return { id: text(raw.id, 256), name: text(raw.name), description: text(raw.description, 4000), hidden: !!raw.hidden,
    unlocked: !!raw.unlocked, unlockedAt: timestamp(raw.unlockedAt), points: Number.isFinite(raw.points) ? Math.max(0, raw.points) : null,
    rarity: Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null,
    progress: Math.max(0, Number(raw.progress) || 0), target: Math.max(0, Number(raw.target) || 0),
    category: text(raw.category, 120), categoryType: text(raw.categoryType, 120), icon: text(raw.icon, 2048) };
}
function stats(game) {
  const total = Math.max(game.total || 0, game.achievements.length);
  const earned = game.achievements.filter(a => a.unlocked).length;
  const complete = total > 0 && earned === total && game.achievements.length >= total;
  return { total, earned, complete, percent: total ? Math.min(100, Math.floor(earned / total * 100)) : 0 };
}
function worker(task) {
  return new Promise((resolve, reject) => {
    const thread = new Worker(path.join(__dirname, 'achievements-worker.js'), { workerData: task });
    const timer = setTimeout(() => { thread.terminate(); reject(new Error('A consulta de conquistas excedeu o tempo limite.')); }, 45000);
    thread.once('message', data => { clearTimeout(timer); if (data.error) reject(new Error(data.error)); else resolve(data.result); });
    thread.once('error', error => { clearTimeout(timer); reject(error); });
    thread.once('exit', code => { clearTimeout(timer); if (code) reject(new Error(`A consulta de conquistas foi interrompida (${code}).`)); });
  });
}

function createAchievementsManager({ dataDir, getShelves = () => [], getSteamPath = () => '', getEmulatorProgress = null, getCoverOptions = null, fileUrl = p => p, log = () => {}, onEvent = () => {} }) {
  const stateFile = path.join(dataDir, 'achievements.json');
  const settingsFile = path.join(dataDir, 'achievements-settings.json');
  const artDir = path.join(dataDir, 'achievement-art');
  const covers = createCoverResolver({ dataDir, fileUrl, getCoverOptions, log, onChanged: () => onEvent({ type: 'covers' }) });
  let settings = defaults(), games = new Map(), loaded = false, loading = null, importing = null, serial = Promise.resolve();
  let session = null, pollTimer = null, pollBusy = null;
  let syncing = null;
  async function load() {
    if (loaded) return;
    if (!loading) loading = (async () => {
      settings = cleanSettings(await fsx.readJson(settingsFile, {}));
      const saved = await fsx.readJson(stateFile, { games: [] });
      for (const g of (Array.isArray(saved.games) ? saved.games : []).slice(0, 10000)) {
        if (!g || !g.key || !Array.isArray(g.achievements)) continue;
        games.set(text(g.key, 300), { ...g, achievements: g.achievements.slice(0, 20000).map(normalizeAchievement) });
      }
      loaded = true;
    })();
    await loading;
  }
  function persist() {
    serial = serial.catch(error => log('[fork:achievements] Previous write:', error.message)).then(() => fsx.writeJsonAtomic(stateFile, { version: 1, games: [...games.values()] }));
    return serial;
  }
  function libraryMatch(game) {
    for (const shelf of getShelves() || []) for (const item of shelf.games || []) {
      const steamId = String(item.appid || ((item.id || '').match(/steam[-_:](\d+)/i) || [])[1] || '');
      const providerId = String(item.id || '').replace(/^(?:pc:)?(?:steam|epic|gog)[-_:]/i, '');
      if ((game.provider === 'Steam' && steamId === game.providerGameId) ||
        (game.provider.toLowerCase() === String(item.source).toLowerCase() && providerId === game.providerGameId) || item.id === game.libraryId) return { item, shelf };
    }
    return null;
  }
  function findGame(id) { return games.get(id) || [...games.values()].find(g => {
    // O vínculo persistido já é suficiente, mesmo durante a primeira varredura da biblioteca.
    if (g.libraryId === id) return true;
    const match = libraryMatch(g); return match && match.item.id === id;
  }); }
  async function publicGame(g) {
    const match = libraryMatch(g);
    const cover = await covers.resolve(g, match && match.item);
    return { key: g.key, libraryId: match ? match.item.id : null, title: g.title, provider: g.provider, ...stats(g),
      updatedAt: g.updatedAt, cover: cover || '',
      tracking: g.provider === 'Steam' && g.accountId ? 'local-steam' : 'imported' };
  }
  async function iconUrl(g, icon) {
    if (!icon) return '';
    if (/^https:\/\/(?:[a-z0-9-]+\.)*(?:steamstatic\.com|steamcommunity\.com|retroachievements\.org)\//i.test(icon)) return icon;
    if (!g.iconRoot) return '';
    const source = path.resolve(g.iconRoot, icon);
    const allowed = path.join(g.iconRoot, 'icon_cache');
    if (!isInside(source, allowed) || !/\.(png|jpg|jpeg|webp)$/i.test(source)) return '';
    const cached = path.join(artDir, crypto.createHash('sha256').update(source).digest('hex') + path.extname(source).toLowerCase());
    if (await fsx.exists(cached)) return fileUrl(cached);
    try {
      const [realSource, realRoot] = await Promise.all([fs.realpath(source), fs.realpath(allowed)]);
      if (!isInside(realSource, realRoot)) return '';
      const st = await fs.stat(realSource);
      if (!st.isFile() || st.size > 2 * 1024 * 1024) return '';
      const dest = cached;
      await fs.mkdir(artDir, { recursive: true });
      if (!await fsx.exists(dest)) await fs.copyFile(realSource, dest);
      return fileUrl(dest);
    } catch (error) { if (error.code !== 'ENOENT') log('[fork:achievements] Icon:', error.message); return ''; }
  }
  async function list(options = {}) {
    await load();
    const query = text(options.search, 200).toLocaleLowerCase('pt-BR');
    let items = [...games.values()].filter(g => (!settings.providers.length || settings.providers.includes(g.provider)) && (!options.provider || options.provider === g.provider));
    const summary = { games: items.length, earned: 0, total: 0, completed: 0 };
    for (const g of items) { const s = stats(g); summary.earned += s.earned; summary.total += s.total; summary.completed += Number(s.complete); }
    items = items.filter(g => (!query || g.title.toLocaleLowerCase('pt-BR').includes(query)) && (options.status !== 'completed' || stats(g).complete) && (options.status !== 'progress' || !stats(g).complete && stats(g).earned > 0));
    items.sort((a, b) => options.sort === 'name' ? a.title.localeCompare(b.title, 'pt-BR') : options.sort === 'progress' ? stats(b).percent - stats(a).percent : (b.updatedAt || 0) - (a.updatedAt || 0));
    const page = Math.max(0, Math.floor(Number(options.page) || 0));
    return { items: await fsx.mapLimit(items.slice(page * 18, page * 18 + 18), 6, publicGame), count: items.length, page, summary, providers: [...new Set([...games.values()].map(g => g.provider))].sort(), settings, importing: !!importing };
  }
  async function game(id, options = {}) {
    await load();
    const g = findGame(text(id, 300));
    if (!g) return null;
    const query = text(options.search, 200).toLocaleLowerCase('pt-BR');
    let items = g.achievements.map(a => a.hidden && !a.unlocked && !settings.revealSecrets ? { ...a, name: 'Conquista secreta', description: 'Continue jogando para descobrir.', icon: '', category: '', categoryType: '' } : a);
    items = items.filter(a => (!query || `${a.name} ${a.description}`.toLocaleLowerCase('pt-BR').includes(query)) &&
      (options.status !== 'unlocked' || a.unlocked) && (options.status !== 'locked' || !a.unlocked) &&
      (options.status !== 'secret' || a.hidden) && (!options.category || a.category === options.category) &&
      (!options.rareOnly || (a.rarity != null && a.rarity < 10)));
    items.sort((a, b) => options.sort === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : options.sort === 'rarity' ? (a.rarity ?? 101) - (b.rarity ?? 101) : (b.unlockedAt || 0) - (a.unlockedAt || 0));
    const page = Math.max(0, Math.floor(Number(options.page) || 0));
    const selected = items.slice(page * 40, page * 40 + 40);
    return { ...await publicGame(g), count: items.length, page, settings,
      categories: [...new Set(g.achievements.filter(a => !a.hidden || a.unlocked || settings.revealSecrets).map(a => a.category).filter(Boolean))].sort(),
      achievements: await fsx.mapLimit(selected, 8, async a => ({ ...a, icon: await iconUrl(g, a.icon) })) };
  }
  async function importPlaynite(file = '') {
    await load();
    if (importing) return importing;
    importing = (async () => {
      const data = await worker({ task: 'import', file });
      const byProgress = new Map();
      for (const a of data.definitions) {
        if (!byProgress.has(a.UserGameProgressId)) byProgress.set(a.UserGameProgressId, []);
        byProgress.get(a.UserGameProgressId).push(normalizeAchievement({ id: a.ApiName, name: a.DisplayName, description: a.Description, hidden: a.Hidden, unlocked: a.Unlocked, unlockedAt: a.UnlockTimeUtc, points: a.Points, rarity: a.GlobalPercentUnlocked, progress: a.ProgressNum, target: a.ProgressDenom || a.ProgressMax, category: a.Category, categoryType: a.CategoryType, icon: a.Unlocked ? a.UnlockedIconPath : a.LockedIconPath || a.UnlockedIconPath }));
      }
      for (const row of data.games) {
        const providerGameId = row.ProviderGameId || row.ProviderGameKey || row.PlayniteGameId || String(row.Id);
        const key = `${text(row.ProviderKey, 40)}:${text(providerGameId, 200)}`;
        const prev = games.get(key);
        const old = new Map((prev && prev.achievements || []).map(a => [a.id, a]));
        const achievements = byProgress.get(row.ProgressId) || [];
        for (const a of achievements) { const before = old.get(a.id); if (before && before.unlocked) { a.unlocked = true; a.unlockedAt = before.unlockedAt || a.unlockedAt; } old.delete(a.id); }
        achievements.push(...old.values());
        let accountId = '';
        if (row.ProviderKey === 'Steam' && /^\d{17}$/.test(row.ExternalUserId || '')) accountId = String(BigInt(row.ExternalUserId) - 76561197960265728n);
        games.set(key, { key, provider: text(row.ProviderKey, 40), providerGameId: text(providerGameId, 200), playniteId: text(row.PlayniteGameId), title: text(row.GameName), total: Math.max(Number(row.TotalAchievements) || 0, achievements.length), updatedAt: timestamp(row.LastUpdatedUtc), iconRoot: path.dirname(data.file), accountId, achievements });
      }
      for (const [key, g] of games) if (!g.providerGameId) games.delete(key);
      await persist();
      onEvent({ type: 'import', games: data.games.length });
      return { imported: data.games.length, achievements: data.definitions.length };
    })().finally(() => { importing = null; });
    return importing;
  }
  async function saveSettings(patch) {
    await load();
    settings = cleanSettings({ ...settings, ...patch });
    await fsx.writeJsonAtomic(settingsFile, settings, true);
    onEvent({ type: 'settings' });
    return settings;
  }
  async function refreshGame(id) {
    await load();
    let g = findGame(text(id, 300));
    let match = g && libraryMatch(g);
    if (!match) for (const shelf of getShelves() || []) { const item = (shelf.games || []).find(item => item.id === id); if (item) { match = { item, shelf }; break; } }
    const appId = g && g.provider === 'Steam' ? g.providerGameId : match && (match.item.appid || ((match.item.id || '').match(/steam[-_:](\d+)/i) || [])[1]);
    if (appId && /^\d+$/.test(String(appId))) {
      const native = await worker({ task: 'catalog', root: getSteamPath(), appId: String(appId) });
      const key = `Steam:${appId}`;
      const previous = new Map((g && g.achievements || []).map(a => [a.id, a]));
      const achievements = native.achievements.map(normalizeAchievement);
      for (const achievement of achievements) { const old = previous.get(achievement.id); if (old && old.unlocked) { achievement.unlocked = true; achievement.unlockedAt = old.unlockedAt || achievement.unlockedAt; } }
      games.set(key, { ...(g || {}), key, provider: 'Steam', providerGameId: String(appId), libraryId: match ? match.item.id : null, title: match ? match.item.title : g.title, accountId: native.accountId, achievements, total: achievements.length, updatedAt: Date.now() });
      await persist(); onEvent({ type: 'changed' }); return game(key);
    }
    if (!match || match.item.kind !== 'rom' || !getEmulatorProgress) return game(id);
    const raw = await getEmulatorProgress({ systemId: match.shelf.id, title: match.item.title, titleId: match.item.titleId, file: match.item.file, force: true });
    if (!raw || !Array.isArray(raw.achievements)) return game(id);
    const provider = match.shelf.id === 'x360' ? 'Xenia' : match.shelf.id === 'ps3' ? 'RPCS3' : 'RetroAchievements';
    const key = g ? g.key : `${provider}:${id}`;
    const previous = new Map((g && g.achievements || []).map(a => [a.id, a]));
    const achievements = raw.achievements.map(a => normalizeAchievement({ id: a.id || a.title, name: a.title, description: a.desc, unlocked: a.earned, unlockedAt: a.date || a.earnedAt, points: a.points, icon: a.badge }));
    for (const a of achievements) { const old = previous.get(a.id); if (old && old.unlocked) { a.unlocked = true; a.unlockedAt = old.unlockedAt || a.unlockedAt; } }
    g = { ...(g || {}), key, libraryId: id, provider, providerGameId: String(raw.gameId || id), title: match.item.title, total: Number(raw.total) || achievements.length, updatedAt: Date.now(), achievements };
    games.set(key, g); await persist(); onEvent({ type: 'changed' }); return game(key);
  }
  async function syncLibrary() {
    await load();
    if (syncing) return syncing;
    syncing = (async () => {
      const ids = new Set();
      for (const shelf of getShelves() || []) for (const item of shelf.games || []) if (item.source === 'steam' || item.appid || /steam[-_:]\d+/i.test(item.id || '')) ids.add(item.id);
      let updated = 0;
      await fsx.mapLimit([...ids], 2, async id => { try { if (await refreshGame(id)) updated++; } catch (error) { log('[fork:achievements] Library source:', error.message); } });
      return { updated, requested: ids.size };
    })().finally(() => { syncing = null; });
    return syncing;
  }
  async function poll(baseline = false) {
    if (pollBusy) return pollBusy;
    const active = session;
    if (!active || !settings.tracking) return;
    pollBusy = (async () => {
      const g = findGame(active.id);
      if (!g || g.provider !== 'Steam' || !g.accountId) { active.available = false; return; }
      try {
        const unlocks = await worker({ task: 'steam', root: getSteamPath(), accountId: g.accountId, appId: g.providerGameId });
        if (session !== active) return;
        active.available = true;
        const wasComplete = stats(g).complete;
        let changed = false;
        for (const unlock of unlocks) {
          const a = g.achievements.find(item => item.id.toLowerCase() === unlock.id.toLowerCase());
          if (!a || a.unlocked) continue;
          a.unlocked = true; a.unlockedAt = unlock.unlockedAt; changed = true;
          if (!baseline) { active.unlocks.add(a.id); onEvent({ type: 'unlock', game: await publicGame(g), achievement: { ...a, icon: await iconUrl(g, a.icon) }, settings }); }
        }
        if (changed) {
          g.updatedAt = Date.now(); await persist();
          if (!baseline && !wasComplete && stats(g).complete) onEvent({ type: 'complete', game: await publicGame(g), settings });
          onEvent({ type: 'changed' });
        }
      } catch (error) { active.available = false; log('[fork:achievements] Tracking unavailable:', error.message); }
    })().finally(() => { pollBusy = null; });
    return pollBusy;
  }
  async function startSession(id) {
    stop(); await load();
    try { await refreshGame(id); } catch (error) { log('[fork:achievements] Native source:', error.message); }
    const active = { id, unlocks: new Set(), available: false };
    session = active;
    await poll(true);
    if (session === active) { pollTimer = setInterval(() => poll().catch(error => log('[fork:achievements] Poll:', error.message)), settings.pollSeconds * 1000); if (pollTimer.unref) pollTimer.unref(); }
  }
  async function endSession() {
    clearInterval(pollTimer); pollTimer = null;
    await poll();
    const result = session ? { available: session.available, unlocked: session.available ? session.unlocks.size : null } : { available: false, unlocked: null };
    session = null; return result;
  }
  function stop() { clearInterval(pollTimer); pollTimer = null; session = null; }
  return { list, game, refreshGame, syncLibrary, importPlaynite, saveSettings, startSession, endSession, stop, artDir, load };
}

module.exports = { createAchievementsManager, stats, cleanSettings, normalizeAchievement };
