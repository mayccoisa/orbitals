'use strict';

const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const fsx = require('./util/fsx');
const { t } = require('./i18n');
const { isInside } = require('./util/safe-path');
const { createCoverResolver } = require('./achievement-covers');
const { createIconCache, createFileWatcher, fetchRarity, statsFiles } = require('./steam-achievement-watch');
const { hunterLevel, uniqueGames, betterGame, steamTwinId, createEnricher } = require('./achievement-extras');
const localAch = require('./local-achievements');

const text = (v, max = 512) => String(v == null ? '' : v).slice(0, max);
const normKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const timestamp = value => { const n = typeof value === 'number' ? value : Date.parse(value); return Number.isFinite(n) && n > 0 ? n : null; };
// [FORK] Aviso de conquista (docs/GUIA-NOTIFICACOES-PLAN.md): estilos e troféus. 'playnite' e as cinco faixas antigas
// (comum, incomum, rara, ultrarrara, completo) só existem para migrar configurações salvas.
const TOAST_STYLES = ['card', 'xbox', 'glass', 'compact'];
const TROPHIES = ['bronze', 'silver', 'gold', 'platinum'];
const LEGACY_TIER_TROPHY = { common: 'bronze', uncommon: 'silver', rare: 'gold', ultra: 'gold', complete: 'platinum' };
const defaults = () => ({
  revealSecrets: false, highlightCompleted: true, tracking: true, toastEnabled: true, toastSound: true,
  toastPosition: 'bottom-right', toastSeconds: 6, pollSeconds: 10, providers: [], toastStyle: 'card',
  toastSoundPack: 'xbox', toastVolume: 70, toastScale: 100, toastDescription: true, toastGameName: true,
  toastHeader: true, toastTierColor: true, toastTimeBar: true, toastRarityPos: 'right',
  toastAccent: '#35d4b0', screenshotOnAchievement: false, clipOnAchievement: false, trophySounds: {},
  toastVibrate: true, toastVibrateStrength: 60, toastMaxVisible: 1, toastSecretSound: '',
  screenshotKind: 'toast', screenshotTrophies: 'all',
  // [FORK] Amigos da Steam (docs/AMIGOS-STEAM-PLAN.md): avisos e favoritos
  friendsOnline: true, friendsPlaying: true, friendsFavoritesOnly: false, friendsFavorites: []
});
// Sons que vêm com o app (renderer/fork/achievements/sounds): escolhidos pelo controle, sem abrir arquivo.
const BUILTIN_SOUNDS = ['Common', 'Uncommon', 'Rare', 'Ultra-Rare', 'Capstone'];
const soundUrl = v => {
  if (typeof v !== 'string') return '';
  const t = v.trim();
  if (/^builtin:/.test(t)) return BUILTIN_SOUNDS.includes(t.slice(8)) ? t : '';
  return /^bsfile:\/\/[^\s"<>]+$/i.test(t) ? t.slice(0, 512) : '';
};
function cleanTrophySounds(raw, legacyTiers) {
  const out = {};
  if (raw && typeof raw === 'object') for (const t of TROPHIES) { const u = soundUrl(raw[t]); if (u) out[t] = u; }
  if (legacyTiers && typeof legacyTiers === 'object') {
    for (const [tier, trophy] of Object.entries(LEGACY_TIER_TROPHY)) {
      const u = legacyTiers[tier] && soundUrl(legacyTiers[tier].customSound);
      if (u && !out[trophy]) out[trophy] = u;
    }
  }
  return out;
}
function cleanSettings(raw = {}) {
  const out = defaults();
  for (const key of ['revealSecrets', 'highlightCompleted', 'tracking', 'toastEnabled', 'toastSound', 'toastDescription', 'toastGameName', 'toastHeader', 'toastTierColor', 'toastTimeBar', 'toastVibrate', 'screenshotOnAchievement', 'clipOnAchievement']) {
    if (typeof raw[key] === 'boolean') out[key] = raw[key];
  }
  const style = raw.toastStyle === 'playnite' ? 'card' : raw.toastStyle;
  if (TOAST_STYLES.includes(style)) out.toastStyle = style;
  if (['xbox', 'orbital'].includes(raw.toastSoundPack)) out.toastSoundPack = raw.toastSoundPack;
  if (['right', 'under', 'hidden'].includes(raw.toastRarityPos)) out.toastRarityPos = raw.toastRarityPos;
  else if (raw.toastRarity === false) out.toastRarityPos = 'hidden';
  out.toastVolume = Math.max(0, Math.min(100, Number.isFinite(Number(raw.toastVolume)) ? Number(raw.toastVolume) : 70));
  out.toastScale = Math.max(75, Math.min(150, Number(raw.toastScale) || 100));
  if (/^#[0-9a-f]{6}$/i.test(raw.toastAccent || '')) out.toastAccent = raw.toastAccent;
  if (['bottom-right', 'bottom-left', 'bottom-center', 'top-right', 'top-left', 'top-center'].includes(raw.toastPosition)) out.toastPosition = raw.toastPosition;
  out.toastSeconds = Math.max(3, Math.min(15, Number(raw.toastSeconds) || 6));
  out.pollSeconds = Math.max(6, Math.min(120, Number(raw.pollSeconds) || 10));
  out.providers = Array.isArray(raw.providers) ? [...new Set(raw.providers.map(v => text(v, 40)))].slice(0, 32) : [];
  out.trophySounds = cleanTrophySounds(raw.trophySounds, raw.tierStyles);
  out.toastSecretSound = soundUrl(raw.toastSecretSound);
  const strength = Number(raw.toastVibrateStrength);
  out.toastVibrateStrength = Number.isFinite(strength) ? Math.max(10, Math.min(100, Math.round(strength / 10) * 10)) : 60;
  out.toastMaxVisible = Math.max(1, Math.min(3, Math.round(Number(raw.toastMaxVisible)) || 1));
  if (['clean', 'toast'].includes(raw.screenshotKind)) out.screenshotKind = raw.screenshotKind;
  if (['all', 'silver', 'gold', 'platinum'].includes(raw.screenshotTrophies)) out.screenshotTrophies = raw.screenshotTrophies;
  for (const key of ['friendsOnline', 'friendsPlaying', 'friendsFavoritesOnly']) if (typeof raw[key] === 'boolean') out[key] = raw[key];
  out.friendsFavorites = Array.isArray(raw.friendsFavorites) ? [...new Set(raw.friendsFavorites.map(v => String(v || '').replace(/\D+/g, '')).filter(Boolean))].slice(0, 500) : [];
  return out;
}
// Print ao desbloquear: só a partir do troféu escolhido; a platina sempre gera.
function shouldScreenshot(settings, trophy) {
  if (!settings || !settings.screenshotOnAchievement) return false;
  if (trophy === 'platinum') return true;
  const min = TROPHIES.indexOf(settings.screenshotTrophies === 'all' ? 'bronze' : settings.screenshotTrophies);
  return TROPHIES.indexOf(trophy) >= Math.max(0, min);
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
  let earned = 0;
  let lastUnlockedAt = 0;
  for (const a of game.achievements) {
    if (a.unlocked) {
      earned++;
      if (a.unlockedAt && a.unlockedAt > lastUnlockedAt) lastUnlockedAt = a.unlockedAt;
    }
  }
  const complete = total > 0 && earned === total && game.achievements.length >= total;
  return { total, earned, complete, lastUnlockedAt, percent: total ? Math.min(100, Math.floor(earned / total * 100)) : 0 };
}
function classifyRarity(a) {
  if (!a) return 'bronze';
  const r = a.rarity == null ? null : Number(a.rarity);
  if (r != null && Number.isFinite(r)) {
    if (r < 10) return 'gold';
    if (r < 30) return 'silver';
    return 'bronze';
  }
  const pts = Number(a.points) || 0;
  if (pts >= 50) return 'gold';
  if (pts >= 20) return 'silver';
  return 'bronze';
}
function rarityCounts(game) {
  const list = Array.isArray(game && game.achievements) ? game.achievements : [];
  const out = { platinum: stats(game).complete ? 1 : 0, gold: 0, silver: 0, bronze: 0, totalGold: 0, totalSilver: 0, totalBronze: 0 };
  for (const a of list) {
    const t = classifyRarity(a);
    if (t === 'gold') { out.totalGold++; if (a.unlocked) out.gold++; }
    else if (t === 'silver') { out.totalSilver++; if (a.unlocked) out.silver++; }
    else { out.totalBronze++; if (a.unlocked) out.bronze++; }
  }
  return out;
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

function createAchievementsManager({ dataDir, getShelves = () => [], getSteamPath = () => '', getSteamCredentials = null, getEmulatorProgress = null, getRaShelfProgress = null, getRaConta = () => '', getCoverOptions = null, fileUrl = p => p, syncSaveMs = 5000, diagnostics = null, log = () => {}, onEvent = () => {}, fetchImpl = globalThis.fetch, watchMs = undefined, enrichDelayMs = 0, localPlaces = localAch.systemPlaces() }) {
  const stateFile = path.join(dataDir, 'achievements.json');
  // [FORK] As do RetroAchievements têm arquivo próprio: são centenas de jogos, e a conquista da Steam no meio da partida não os regrava.
  const raFile = path.join(dataDir, 'achievements-ra.json');
  const settingsFile = path.join(dataDir, 'achievements-settings.json');
  const artDir = path.join(dataDir, 'achievement-art');
  const icons = createIconCache({ dir: artDir, fetchImpl, log });
  const covers = createCoverResolver({ dataDir, getSteamPath, fileUrl, getCoverOptions, log, onChanged: () => onEvent({ type: 'covers' }) });
  let settings = defaults(), games = new Map(), loaded = false, loading = null, importing = null, serial = Promise.resolve();
  let session = null, pollTimer = null, applyChain = Promise.resolve();
  let syncing = null;
  async function load() {
    if (loaded) return;
    if (!loading) loading = (async () => {
      settings = cleanSettings(await fsx.readJson(settingsFile, {}));
      const saved = await Promise.all([stateFile, raFile].map(f => fsx.readJson(f, { games: [] })));
      for (const g of saved.flatMap(x => (x && Array.isArray(x.games) ? x.games : []).slice(0, 10000))) {
        if (!g || !g.key || !Array.isArray(g.achievements)) continue;
        games.set(text(g.key, 300), { ...g, achievements: g.achievements.slice(0, 20000).map(normalizeAchievement) });
      }
      raMudou = (saved[0] && Array.isArray(saved[0].games) ? saved[0].games : []).some(g => g && eRa(g)); // de antes do arquivo próprio
      loaded = true;
      scheduleEnrich();
    })();
    await loading;
  }
  // [FORK] CONQUISTAS-NUVEM-PLAN: completa ícones e raridade depois que o app assentou, e nunca durante um jogo.
  let enrichTimer = null;
  const enricher = createEnricher({
    getGames: () => [...games.values()],
    readIcons: async appIds => { const root = getSteamPath(); return root ? worker({ task: 'icons', root, appIds }) : {}; },
    fetchRarity: appId => fetchRarity(appId, fetchImpl),
    isBusy: () => !!session || !!syncing || !!importing,
    save: async () => { await persist(); onEvent({ type: 'changed' }); },
    log
  });
  function scheduleEnrich(delay = enrichDelayMs) {
    clearTimeout(enrichTimer);
    if (!(delay > 0)) return;
    enrichTimer = setTimeout(() => enricher.run().catch(error => log('[fork:achievements] Enrich:', error.message)), delay);
    if (enrichTimer.unref) enrichTimer.unref();
  }
  const eRa = g => g.provider === 'RetroAchievements';
  let raMudou = false;
  function persist() {
    serial = serial.catch(error => log('[fork:achievements] Previous write:', error.message)).then(async () => {
      if (raMudou) { raMudou = false; try { await fsx.writeJsonAtomic(raFile, { version: 1, games: [...games.values()].filter(eRa) }); } catch (error) { raMudou = true; throw error; } }
      await fsx.writeJsonAtomic(stateFile, { version: 1, games: [...games.values()].filter(g => !eRa(g)) });
    });
    return serial;
  }
  // A conta do RetroAchievements é de cada perfil: o que é de outra conta fica guardado e não aparece.
  const raConta = () => { const u = String(getRaConta() || '').trim().toLowerCase(); return u ? crypto.createHash('sha1').update(u).digest('hex').slice(0, 10) : ''; };
  const visiveis = () => { const c = raConta(); return [...games.values()].filter(g => !g.raConta || g.raConta === c); };
  // Na sincronização, o arquivo inteiro (9 MB com 560 jogos) não é regravado a cada jogo, nem a tela refeita: de tempos em
  // tempos e no fim. Se o app fechar no meio, a próxima sincronização lê tudo de novo das mesmas fontes.
  let unsaved = false, savedAt = 0;
  async function commit(batch) {
    if (batch && Date.now() - savedAt < (batch > 1 ? batch : syncSaveMs)) { unsaved = true; return; }
    unsaved = false;
    savedAt = Date.now();
    try { await persist(); } catch (error) { unsaved = true; throw error; } // o fim da sincronização tenta de novo
    onEvent({ type: 'changed' });
  }
  // A Biblioteca indexada numa passada só: casar cada registro percorrendo tudo travava o app por até 0,9 s. Vale até o fim
  // do mesmo giro do Node, então nunca fica velha.
  let index = null;
  function libraryIndex() {
    if (index) return index;
    const ix = { steam: new Map(), store: new Map(), id: new Map(), title: new Map() };
    const first = (map, key, value) => { if (key && !map.has(key)) map.set(key, value); };
    let order = 0;
    for (const shelf of getShelves() || []) for (const item of shelf.games || []) {
      const hit = { item, shelf, order: order++ };
      first(ix.steam, String(item.appid || ((item.id || '').match(/steam[-_:](\d+)/i) || [])[1] || ''), hit);
      first(ix.store, `${String(item.source).toLowerCase()}|${String(item.id || '').replace(/^(?:pc:)?(?:steam|epic|gog)[-_:]/i, '')}`, hit);
      first(ix.id, item.id, hit);
      const title = normKey(item.title);
      hit.hasArt = !!(item.art && (item.art.front || item.art.hero) || (item.info && item.info.bg));
      const same = title && ix.title.get(title);
      if (title && (!same || (!same.hasArt && hit.hasArt))) ix.title.set(title, hit);
    }
    setImmediate(() => { index = null; });
    return index = ix;
  }
  function libraryMatch(game) {
    if (!game) return null;
    const ix = libraryIndex();
    const exact = [game.provider === 'Steam' && ix.steam.get(String(game.providerGameId)), ix.store.get(`${game.provider.toLowerCase()}|${game.providerGameId}`), game.libraryId && ix.id.get(game.libraryId)]
      .filter(Boolean).sort((a, b) => a.order - b.order)[0];
    const hit = exact || ix.title.get(normKey(game.title));
    return hit ? { item: hit.item, shelf: hit.shelf, exact: !!exact } : null;
  }
  // O registro de um jogo da Biblioteca, igual em toda tela: o ligado ao próprio jogo vence o que só tem o mesmo título (a ROM
  // de PS3 não mostra as conquistas da Steam), e quem tem lista vence quem não tem. O mesmo jogo da Steam pode ter dois
  // registros (o da Steam e o importado): entre esses vale betterGame.
  const rank = (g, exact) => (g.achievements.length ? 2 : 0) + (exact ? 1 : 0);
  const sameSteam = (a, b) => { const id = steamTwinId(a); return !!id && id === steamTwinId(b); };
  function pick(cur, g, exact) {
    const level = rank(g, exact);
    if (!cur) return { g, level };
    if (sameSteam(g, cur.g)) return { g: betterGame(g, cur.g) ? g : cur.g, level: Math.max(level, cur.level) };
    return level > cur.level ? { g, level } : cur;
  }
  function findGame(id) {
    if (games.has(id)) return games.get(id);
    let best = null;
    for (const g of visiveis()) {
      // O vínculo persistido já é suficiente, mesmo durante a primeira varredura da biblioteca.
      let exact = g.libraryId === id;
      if (!exact) { const match = libraryMatch(g); if (!match || match.item.id !== id) continue; exact = match.exact; }
      best = pick(best, g, exact);
    }
    return best ? best.g : undefined;
  }
  async function publicGame(g) {
    const match = libraryMatch(g);
    const cover = await covers.resolve(g, match && match.item);
    return { key: g.key, libraryId: match ? match.item.id : null, shelfId: match ? match.shelf.id : '', title: g.title, provider: g.provider, ...stats(g), tiers: rarityCounts(g),
      updatedAt: g.updatedAt, cover: cover || '',
      tracking: g.provider === 'Steam' && g.accountId ? 'local-steam' : 'imported' };
  }
  async function iconUrl(g, icon) {
    if (!icon) return '';
    if (/^bsfile:\/\//i.test(icon)) return icon;
    const local = await icons.cached(icon);
    if (local) return fileUrl(local);
    const online = icons.online(icon);
    if (online) return online;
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
    let items = visiveis().filter(g => (!settings.providers.length || settings.providers.includes(g.provider)) && (!options.provider || options.provider === g.provider));
    items = uniqueGames(items); // o mesmo jogo na Steam e no histórico importado conta uma vez
    const summary = { games: items.length, earned: 0, total: 0, completed: 0, inProgress: 0, tiers: { platinum: 0, gold: 0, silver: 0, bronze: 0 } };
    for (const g of items) {
      const s = stats(g); const rc = rarityCounts(g);
      summary.earned += s.earned; summary.total += s.total; summary.completed += Number(s.complete);
      if (!s.complete && s.earned > 0) summary.inProgress++;
      summary.tiers.platinum += rc.platinum; summary.tiers.gold += rc.gold; summary.tiers.silver += rc.silver; summary.tiers.bronze += rc.bronze;
    }
    summary.level = hunterLevel(summary.tiers);
    const queryFiltered = query ? items.filter(g => g.title.toLocaleLowerCase('pt-BR').includes(query)) : items;
    const counts = {
      all: queryFiltered.length,
      progress: queryFiltered.filter(g => { const s = stats(g); return !s.complete && s.earned > 0; }).length,
      completed: queryFiltered.filter(g => stats(g).complete).length
    };
    items = queryFiltered.filter(g => (options.status !== 'completed' || stats(g).complete) && (options.status !== 'progress' || (!stats(g).complete && stats(g).earned > 0)));
    items.sort((a, b) => {
      if (options.sort === 'name') return a.title.localeCompare(b.title, 'pt-BR');
      if (options.sort === 'progress') return stats(b).percent - stats(a).percent;
      if (options.sort === 'recent') return (b.updatedAt || 0) - (a.updatedAt || 0);
      const la = stats(a).lastUnlockedAt || 0;
      const lb = stats(b).lastUnlockedAt || 0;
      if (lb !== la) return lb - la;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    const page = Math.max(0, Math.floor(Number(options.page) || 0));
    return { items: await fsx.mapLimit(items.slice(page * 18, page * 18 + 18), 6, publicGame), count: items.length, counts, page, summary, providers: [...new Set([...games.values()].map(g => g.provider))].sort(), settings, importing: !!importing };
  }
  async function game(id, options = {}) {
    await load();
    const g = findGame(text(id, 300));
    if (!g) return null;
    const query = text(options.search, 200).toLocaleLowerCase('pt-BR');
    let items = g.achievements.map(a => a.hidden && !a.unlocked && !settings.revealSecrets ? { ...a, name: t('Conquista secreta'), description: t('Continue jogando para descobrir.'), icon: '', category: '', categoryType: '' } : a);
    items = items.filter(a => (!query || `${a.name} ${a.description}`.toLocaleLowerCase('pt-BR').includes(query)) &&
      (options.status !== 'unlocked' || a.unlocked) && (options.status !== 'locked' || !a.unlocked) &&
      (options.status !== 'secret' || a.hidden) && (!options.category || a.category === options.category) &&
      (!options.rareOnly || (a.rarity != null && a.rarity < 10)) &&
      (!options.tier || classifyRarity(a) === options.tier));
    items.sort((a, b) => options.sort === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : options.sort === 'rarity' ? (a.rarity ?? 101) - (b.rarity ?? 101) : (b.unlockedAt || 0) - (a.unlockedAt || 0));
    const page = Math.max(0, Math.floor(Number(options.page) || 0));
    const selected = items.slice(page * 40, page * 40 + 40);
    return { ...await publicGame(g), count: items.length, page, settings,
      categories: [...new Set(g.achievements.filter(a => !a.hidden || a.unlocked || settings.revealSecrets).map(a => a.category).filter(Boolean))].sort(),
      achievements: await fsx.mapLimit(selected, 8, async a => ({ ...a, icon: await iconUrl(g, a.icon) })) };
  }
  /** Conquistas do jogo aberto para o Guia rápido, no formato de main/homeach.js. O jogo é o da sessão; sem ela, o do título. */
  async function guideList({ title = '' } = {}) {
    await load();
    const name = text(title, 300).toLocaleLowerCase('pt-BR');
    const g = (session && (games.get(session.key) || findGame(session.id))) || (name && uniqueGames(visiveis()).find(x => x.title.toLocaleLowerCase('pt-BR') === name));
    if (!g || !g.achievements.length) return null;
    const s = stats(g);
    return { title: g.title, total: s.total, earned: s.earned,
      achievements: await fsx.mapLimit(g.achievements, 8, async a => {
        const secret = a.hidden && !a.unlocked && !settings.revealSecrets;
        return { id: a.id, title: secret ? t('Conquista secreta') : a.name, desc: secret ? t('Continue jogando para descobrir.') : a.description, badge: secret ? '' : await iconUrl(g, a.icon),
          points: a.points || 0, rarity: a.rarity, earned: !!a.unlocked, date: a.unlockedAt ? new Date(a.unlockedAt).toISOString() : null };
      }) };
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
      raMudou = true;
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
  const steamAppIdOf = id => ((String(id || '').match(/^(?:Steam:|(?:pc:)?steam[-_:]?)(\d+)$/i) || [])[1]) || '';
  async function refreshGame(id, { batch = false } = {}) {
    await load();
    const rawId = text(id, 300);
    let g = findGame(rawId) || games.get(`Steam:${steamAppIdOf(rawId)}`); // jogo da Steam fora da biblioteca
    let match = g && libraryMatch(g);
    const rom = libraryIndex().id.get(rawId);
    if (rom && rom.item.kind === 'rom') { match = rom; if (g && g.provider === 'Steam') g = undefined; } // [FORK] a ROM com o nome de um jogo da Steam não é ele
    if (!match) for (const shelf of getShelves() || []) { const item = (shelf.games || []).find(item => item.id === rawId); if (item) { match = { item, shelf }; break; } }
    const directAppId = steamAppIdOf(rawId);
    const appId = g && g.provider === 'Steam' ? g.providerGameId : (match && (match.item.appid || ((match.item.id || '').match(/steam[-_:](\d+)/i) || [])[1])) || directAppId;
    if (appId && /^\d+$/.test(String(appId))) {
      const native = await worker({ task: 'catalog', root: getSteamPath(), appId: String(appId) });
      const key = `Steam:${appId}`;
      g = games.get(key) || g; // o vigia da sessão pode ter trocado o registro durante a leitura
      const previous = new Map((g && g.achievements || []).map(a => [a.id, a]));
      const achievements = native.achievements.map(normalizeAchievement);
      const active = session;
      const inSession = !!active && settings.tracking && (active.id === rawId || active.key === key);
      const held = [];
      for (const achievement of achievements) {
        const old = previous.get(achievement.id);
        if (old && old.rarity != null && achievement.rarity == null) achievement.rarity = old.rarity; // o catálogo local não traz raridade
        if (old && old.icon && !achievement.icon) achievement.icon = old.icon;
        if (old && old.unlocked) { achievement.unlocked = true; achievement.unlockedAt = old.unlockedAt || achievement.unlockedAt; }
        // abrir a página do jogo no meio da sessão não pode engolir o aviso de uma conquista recém-liberada
        else if (inSession && achievement.unlocked && (active.ready ? !!old : isRecent(active, achievement.unlockedAt))) {
          held.push({ id: achievement.id, unlockedAt: achievement.unlockedAt });
          achievement.unlocked = false; achievement.unlockedAt = null;
        }
      }
      if (!match && !g && !achievements.length) return null;
      const resolvedTitle = (match && match.item.title) || (g && g.title) || native.gameName || `Steam ${appId}`;
      games.set(key, { ...(g || {}), key, provider: 'Steam', providerGameId: String(appId), libraryId: match ? match.item.id : (g && g.libraryId) || null, title: resolvedTitle, accountId: native.accountId, achievements, total: achievements.length, updatedAt: Date.now() });
      if (held.length) await enqueueUnlocks(active, held, 'catalog', { held: true });
      await commit(batch); return game(key);
    }
    // [FORK] Conquistas locais de jogos PC / DRM-free (GSE Saves, Goldberg, OnlineFix, RUNE, CODEX, steam_settings)
    if (match && match.item && match.item.exe && match.item.kind !== 'rom') {
      const gameDir = path.dirname(String(match.item.exe));
      const found = localAch.findLocalAchievements(gameDir, localPlaces);
      if (found.found) {
        let schema = localAch.readLocalSchema(found);
        if (!schema.length && found.appId && getSteamPath()) {
          try {
            const cat = await worker({ task: 'catalog', root: getSteamPath(), appId: found.appId });
            if (cat && Array.isArray(cat.achievements) && cat.achievements.length) {
              schema = cat.achievements.map(a => ({ ...normalizeAchievement(a), unlocked: false, unlockedAt: null }));
            }
          } catch {}
        }
        const unlocks = await localAch.readLocalUnlocks(found);
        const merged = localAch.mergeLocalAchievements(schema, unlocks).map(normalizeAchievement);
        const key = `Local:${found.appId || match.item.id}`;
        g = games.get(key) || (g && g.provider === 'Local' ? g : null);
        const previous = new Map((g && g.achievements || []).map(a => [a.id, a]));
        const active = session;
        const inSession = !!active && settings.tracking && (active.id === rawId || active.key === key);
        const held = [];
        for (const achievement of merged) {
          const old = previous.get(achievement.id);
          if (old && old.rarity != null && achievement.rarity == null) achievement.rarity = old.rarity;
          if (old && old.icon && !achievement.icon) achievement.icon = old.icon;
          if (old && old.unlocked) { achievement.unlocked = true; achievement.unlockedAt = old.unlockedAt || achievement.unlockedAt; }
          else if (inSession && achievement.unlocked && (active.ready ? !!old : isRecent(active, achievement.unlockedAt))) {
            held.push({ id: achievement.id, unlockedAt: achievement.unlockedAt });
            achievement.unlocked = false; achievement.unlockedAt = null;
          }
        }
        games.set(key, {
          ...(g || {}),
          key,
          provider: 'Local',
          providerGameId: String(found.appId || match.item.id),
          libraryId: match.item.id,
          title: match.item.title || (g && g.title) || key,
          localStateFile: found.stateFile || '',
          localFormat: found.format || 'json',
          achievements: merged,
          total: merged.length,
          updatedAt: Date.now()
        });
        if (held.length) await enqueueUnlocks(active, held, 'local-drmfree', { held: true });
        await commit(batch);
        return game(key);
      }
    }
    if (!match || match.item.kind !== 'rom' || !getEmulatorProgress) return game(rawId);
    const daConta = raConta(); // de quem é a pergunta: o perfil pode trocar enquanto o site responde
    const raw = await getEmulatorProgress({ systemId: match.shelf.id, title: match.item.title, titleId: match.item.titleId, file: match.item.file, force: true });
    if (!raw || !Array.isArray(raw.achievements) || daConta !== raConta()) return game(rawId);
    const provider = match.shelf.id === 'x360' ? 'Xenia' : match.shelf.id === 'ps3' ? 'RPCS3' : 'RetroAchievements';
    // [FORK] o registro do RetroAchievements é só dele: o achado pelo título pode ser o do mesmo jogo na Steam
    const porConta = provider === 'RetroAchievements' && !!daConta;
    if (porConta) {
      games.delete(`${provider}:${match.item.id}`); // de antes da conta por perfil, sem dono: o site acabou de dizer o que é de quem
      g = games.get(`${provider}:${daConta}:${match.item.id}`) || null;
      raMudou = true;
    }
    const key = porConta ? `${provider}:${daConta}:${match.item.id}` : g ? g.key : `${provider}:${rawId}`;
    const previous = new Map((g && g.achievements || []).map(a => [a.id, a]));
    const gradeRarity = { platinum: 1, gold: 5, silver: 20, bronze: 60 };
    const achievements = raw.achievements.map(a => {
      const rarity = a.rarity != null ? a.rarity : (a.type && gradeRarity[String(a.type).toLowerCase()] != null ? gradeRarity[String(a.type).toLowerCase()] : null);
      return normalizeAchievement({ id: a.id || a.title, name: a.title, description: a.desc, unlocked: a.earned, unlockedAt: a.date || a.earnedAt, points: a.points, rarity, icon: a.badge });
    });
    for (const a of achievements) { const old = previous.get(a.id); if (old && old.unlocked) { a.unlocked = true; a.unlockedAt = old.unlockedAt || a.unlockedAt; } }
    g = { ...(g || {}), key, ...(porConta ? { raConta: daConta } : {}), libraryId: porConta ? match.item.id : rawId, provider, providerGameId: String(raw.gameId || rawId), title: match.item.title, total: Number(raw.total) || achievements.length, updatedAt: Date.now(), achievements };
    games.set(key, g); await commit(batch); return game(key);
  }
  /** O que uma varredura (refreshGame com batch) deixou por gravar. */
  const gravarPendente = () => (unsaved ? commit() : Promise.resolve());
  /** O jogo retrô ainda não tem a lista completa da conta de agora, ou ganhou conquista por lá. p: { total, earned } da prateleira. */
  async function faltaRa(id, p) {
    await load();
    const g = games.get(`RetroAchievements:${raConta()}:${id}`);
    return !g || !g.achievements.length || stats(g).earned < (Number(p && p.earned) || 0);
  }
  async function syncLibrary() {
    await load();
    if (syncing) return syncing;
    syncing = (async () => {
      const targets = new Set();
      const seenSteamAppIds = new Set();
      const shelves = getShelves() || [];
      for (const shelf of shelves) {
        if (!shelf || shelf.id === 'home') continue;
        for (const item of shelf.games || []) {
          if (!item || !item.id) continue;
          const steamApp = item.appid || ((item.id || '').match(/steam[-_:](\d+)/i) || [])[1];
          if (item.source === 'steam' || item.appid || steamApp) {
            targets.add(item.id);
            if (steamApp) seenSteamAppIds.add(String(steamApp));
          } else if (item.kind === 'rom' && (shelf.id === 'ps3' || shelf.id === 'x360')) {
            targets.add(item.id);
          } else if (item.exe && item.kind !== 'rom') {
            if (localAch.findLocalAchievements(path.dirname(String(item.exe)), localPlaces).found) {
              targets.add(item.id);
            }
          }
        }
      }
      const steamRoot = getSteamPath();
      if (steamRoot) {
        try {
          const scan = await worker({ task: 'steamScan', root: steamRoot });
          for (const appId of (scan && scan.appIds) || []) {
            if (!seenSteamAppIds.has(String(appId))) targets.add(`Steam:${appId}`);
          }
        } catch (error) { log('[fork:achievements] Steam scan:', error.message); }
      }
      if (typeof getRaShelfProgress === 'function') {
        for (const shelf of shelves) {
          if (!shelf || shelf.id === 'home' || shelf.id === 'pc' || shelf.id === 'ps3' || shelf.id === 'x360') continue;
          const roms = (shelf.games || []).filter(item => item && item.kind === 'rom' && item.title);
          if (!roms.length) continue;
          try {
            const prog = await getRaShelfProgress(shelf.id, roms.map(r => r.title));
            if (prog && typeof prog === 'object') {
              for (const item of roms) {
                const p = prog[item.title];
                if (p && Number(p.earned) > 0) targets.add(item.id);
              }
            }
          } catch (error) { log('[fork:achievements] RA shelf sync:', error.message); }
        }
      }
      let updated = 0;
      let done = 0;
      let foundNew = 0;
      const totalTargets = targets.size;
      onEvent({ type: 'sync-progress', done: 0, total: totalTargets, foundNew: 0, active: true });
      savedAt = Date.now();
      await fsx.mapLimit([...targets], 2, async targetId => {
        try {
          const beforeGame = findGame(targetId);
          const beforeEarned = beforeGame ? stats(beforeGame).earned : 0;
          const res = await refreshGame(targetId, { batch: true });
          if (res) {
            updated++;
            const afterGame = findGame(targetId);
            const afterEarned = afterGame ? stats(afterGame).earned : beforeEarned;
            if (afterEarned > beforeEarned) foundNew += (afterEarned - beforeEarned);
          }
        } catch (error) { log('[fork:achievements] Library source:', error.message); }
        done++;
        onEvent({ type: 'sync-progress', done, total: totalTargets, foundNew, active: done < totalTargets });
      });
      if (unsaved) await commit().catch(error => log('[fork:achievements] Library save:', error.message));
      onEvent({ type: 'sync-progress', done: totalTargets, total: totalTargets, foundNew, active: false });
      if (enrichDelayMs > 0) scheduleEnrich(2000);
      return { updated, requested: totalTargets, foundNew };
    })().finally(() => { syncing = null; });
    return syncing;
  }
  async function pollWebApiSteam(appId, accountId) {
    if (typeof getSteamCredentials !== 'function' || typeof fetchImpl !== 'function') return null;
    try {
      const creds = await getSteamCredentials();
      if (!creds || !creds.apiKey || !creds.steamId) return null;
      // a chave é de outra conta que não a logada neste PC: as conquistas dela não são desta sessão
      if (accountId && BigInt(creds.steamId) - 76561197960265728n !== BigInt(accountId)) return null;
      const url = `https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?key=${encodeURIComponent(creds.apiKey)}&steamid=${encodeURIComponent(creds.steamId)}&appid=${encodeURIComponent(appId)}`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) return null;
      const json = await res.json();
      const list = json && json.playerstats && Array.isArray(json.playerstats.achievements) ? json.playerstats.achievements : null;
      if (!list) return null;
      return list
        .filter(x => x && Number(x.achieved) === 1 && x.apiname)
        .map(x => ({ id: String(x.apiname), unlockedAt: Number(x.unlocktime) > 0 ? Number(x.unlocktime) * 1000 : null }));
    } catch {
      return null;
    }
  }

  // Uma leva por vez: o arquivo local e a consulta online podem trazer a mesma conquista juntos.
  function enqueueUnlocks(active, unlocks, source, options) {
    const run = applyChain.then(() => applyUnlocks(active, unlocks, source, options));
    applyChain = run.catch(error => log('[fork:achievements] Unlock:', error.message));
    return run;
  }
  // A primeira leitura da sessão é a base: o que já estava liberado entra calado, e só avisa o que a Steam datou
  // depois do início do jogo. held: conquistas que o refreshGame achou primeiro e deixou para cá.
  async function applyUnlocks(active, unlocks, source, { held = false } = {}) {
    if (session !== active) return;
    const g = sessionGame(active) || findGame(active.id);
    if (!g) return;
    const baseline = !held && !active.ready;
    if (!held) { active.ready = true; active.available = true; }
    if (baseline && diagnostics) diagnostics.info('achievement.session.ready', { appId: g.providerGameId, title: g.title, source, unlockedCount: unlocks.length, total: g.achievements.length });
    const wasComplete = stats(g).complete;
    const byId = new Map(g.achievements.map(a => [a.id.toLowerCase(), a]));
    const fresh = [];
    let changed = false;
    for (const unlock of unlocks) {
      const a = byId.get(unlock.id.toLowerCase());
      if (!a || a.unlocked) continue;
      const announce = !baseline || isRecent(active, unlock.unlockedAt);
      a.unlocked = true; a.unlockedAt = unlock.unlockedAt || (announce ? Date.now() : null); changed = true;
      if (announce) { fresh.push(a); active.unlocks.add(a.id); }
    }
    if (!changed) return;
    g.updatedAt = Date.now();
    if (fresh.length) {
      fresh.sort((a, b) => a.unlockedAt - b.unlockedAt);
      // se o ícone ainda não desceu, espera pouco por ele: o aviso não atrasa por causa da imagem
      const [pub, art] = await Promise.all([publicGame(g), Promise.all(fresh.map(async a => {
        await Promise.race([icons.get(a.icon), new Promise(resolve => setTimeout(resolve, 800))]);
        return iconUrl(g, a.icon);
      }))]);
      // o aviso sai antes de gravar no disco, e tudo de uma vez: o aviso escolhe um som só para a leva
      fresh.forEach((a, i) => {
        if (diagnostics) diagnostics.info('achievement.unlock', { appId: g.providerGameId, game: g.title, achievement: a.name || a.id, source, delayMs: Date.now() - a.unlockedAt, toastEnabled: !!settings.toastEnabled });
        try { onEvent({ type: 'unlock', game: pub, achievement: { ...a, icon: art[i] }, settings }); }
        catch (error) { log('[fork:achievements] Notice:', error.message); }
      });
      if (!wasComplete && stats(g).complete) {
        if (diagnostics) diagnostics.info('achievement.complete', { appId: g.providerGameId, game: g.title });
        onEvent({ type: 'complete', game: pub, settings });
      }
    }
    await persist();
    onEvent({ type: 'changed' });
  }
  // O jogo da sessão pela chave, resolvida uma vez: findGame percorre a biblioteca e o vigia roda 4 vezes por segundo.
  const sessionGame = active => games.get(active.key) || null;
  const isRecent = (active, at) => !!at && at >= active.startedAt - 2000; // a Steam grava em segundos inteiros
  // Sem a lista de conquistas (primeira vez que o jogo abre), vigia o esquema; com ela, as estatísticas da conta.
  function watchedFile(active) {
    if (session !== active || !settings.tracking) return '';
    if (active.isLocal) return (active.localFound && active.localFound.stateFile) || '';
    const g = sessionGame(active);
    const files = statsFiles(getSteamPath(), g && g.accountId, g ? g.providerGameId : steamAppIdOf(active.id));
    if (!files) return '';
    return g && g.accountId && g.achievements.length ? files.stats : files.schema;
  }
  // só as que ainda podem gerar aviso nesta sessão
  function preloadIcons(active) {
    const g = sessionGame(active);
    if (g) icons.preload(g.achievements.filter(a => !a.unlocked && a.icon).map(a => a.icon)).catch(error => log('[fork:achievements] Icons:', error.message));
  }
  async function readWatched(active, file) {
    if (active.isLocal) {
      const unlocks = await localAch.readLocalUnlocks(active.localFound);
      await enqueueUnlocks(active, unlocks.filter(u => u.unlocked), 'local-drmfree');
      return true;
    }
    const g = sessionGame(active);
    if (!g || /Schema_\d+\.bin$/i.test(file)) { await refreshGame(active.id); preloadIcons(active); return true; }
    let unlocks;
    try { unlocks = await worker({ task: 'steam', root: getSteamPath(), accountId: g.accountId, appId: g.providerGameId }); }
    catch (error) {
      if (!active.readFailed && diagnostics) diagnostics.warn('achievement.poll.local_unavailable', { appId: g.providerGameId, error: error.message });
      active.readFailed = true;
      return false;
    }
    active.readFailed = false;
    await enqueueUnlocks(active, unlocks, 'local');
    return true;
  }
  // Complemento online, para quando a Steam ainda não gravou o arquivo local.
  async function pollWeb(active) {
    if (active.webBusy || session !== active || !settings.tracking) return;
    const g = sessionGame(active);
    if (!g) return;
    active.webBusy = true;
    try {
      const unlocks = await pollWebApiSteam(g.providerGameId, g.accountId);
      if (unlocks) await enqueueUnlocks(active, unlocks, 'webapi');
    } finally { active.webBusy = false; }
  }
  // Raridade global: define o troféu e a porcentagem do aviso. Chega em segundo plano, sem segurar a sessão.
  async function loadRarity(active) {
    const g = sessionGame(active);
    const rarity = await fetchRarity(g ? g.providerGameId : steamAppIdOf(active.id), fetchImpl);
    const current = rarity && sessionGame(active);
    if (!current) return;
    let changed = false;
    for (const a of current.achievements) {
      const percent = rarity.get(a.id.toLowerCase());
      if (percent != null && percent !== a.rarity) { a.rarity = percent; changed = true; }
    }
    if (changed) { await persist(); onEvent({ type: 'changed' }); }
  }
  async function startSession(id) {
    stop();
    const active = { id, key: '', startedAt: Date.now(), unlocks: new Set(), available: false, ready: false, watcher: null };
    session = active;
    await load();
    try { await refreshGame(id); } catch (error) { log('[fork:achievements] Native source:', error.message); }
    if (session !== active || !settings.tracking) return;
    const shown = findGame(id);
    const g = (shown && games.get(`Steam:${steamTwinId(shown)}`)) || shown; // o vigia lê a Steam, mesmo se o importado tem mais conquistas
    if (g && g.provider === 'Local' && g.localStateFile) {
      active.key = g.key;
      active.isLocal = true;
      active.localFound = { format: g.localFormat || 'json', stateFile: g.localStateFile };
      active.watcher = createFileWatcher({ getFile: () => watchedFile(active), onChange: file => readWatched(active, file), everyMs: watchMs, log });
      await active.watcher.check();
      if (session !== active) return;
      active.watcher.start();
      return;
    }
    active.key = g ? (g.provider === 'Steam' ? g.key : '') : (steamAppIdOf(id) ? `Steam:${steamAppIdOf(id)}` : '');
    if (!active.key) {
      if (diagnostics) diagnostics.warn('achievement.session.no_steam_game', { id, found: !!g, provider: g && g.provider });
      return;
    }
    preloadIcons(active);
    loadRarity(active).catch(error => log('[fork:achievements] Rarity:', error.message));
    active.watcher = createFileWatcher({ getFile: () => watchedFile(active), onChange: file => readWatched(active, file), everyMs: watchMs, log });
    await active.watcher.check();
    if (!active.ready) await pollWeb(active);
    if (session !== active) return;
    active.watcher.start();
    pollTimer = setInterval(() => pollWeb(active).catch(error => log('[fork:achievements] Poll:', error.message)), settings.pollSeconds * 1000);
    if (pollTimer.unref) pollTimer.unref();
  }
  async function endSession() {
    clearInterval(pollTimer); pollTimer = null;
    const active = session;
    if (active && active.watcher) {
      active.watcher.stop();
      await active.watcher.check(); // a que já estava no meio
      await active.watcher.check(); // e o que foi gravado depois dela
      if (!active.isLocal) await pollWeb(active);
    }
    const g = active ? findGame(active.id) : null;
    const st = g ? stats(g) : null;
    const result = active
      ? {
          available: active.available,
          unlocked: active.available ? active.unlocks.size : null,
          earned: st ? st.earned : null,
          total: st ? st.total : null
        }
      : { available: false, unlocked: null, earned: null, total: null };
    if (session === active) session = null;
    scheduleEnrich(); // a sessão interrompeu o preenchimento
    return result;
  }
  async function summaryMap() {
    await load();
    const best = { byId: new Map(), byAppId: new Map(), byTitle: new Map() };
    // jogos diferentes na mesma chave: no id da Biblioteca vale pick; no número da loja, a Steam; no título, a lista maior
    const put = (map, key, g, wins) => { const cur = key && map.get(key); if (key && (!cur || (sameSteam(g, cur) ? betterGame(g, cur) : wins(cur)))) map.set(key, g); };
    const byId = new Map();
    for (const g of visiveis()) {
      if (!stats(g).total) continue;
      const match = libraryMatch(g);
      const id = match && match.item && match.item.id;
      if (id) byId.set(id, pick(byId.get(id), g, match.exact));
      put(best.byAppId, g.providerGameId && String(g.providerGameId), g, () => g.provider === 'Steam');
      put(best.byTitle, normKey(g.title), g, cur => g.achievements.length > cur.achievements.length);
    }
    for (const [id, x] of byId) best.byId.set(id, x.g);
    const plain = map => Object.fromEntries([...map].map(([key, g]) => { const s = stats(g); return [key, { earned: s.earned, total: s.total }]; }));
    return { byId: plain(best.byId), byAppId: plain(best.byAppId), byTitle: plain(best.byTitle) };
  }
  async function getSettings() { await load(); return cleanSettings(settings); }
  function stop() { enricher.stop(); clearInterval(pollTimer); pollTimer = null; if (session && session.watcher) session.watcher.stop(); session = null; }
  return { list, game, guideList, summaryMap, refreshGame, syncLibrary, importPlaynite, faltaRa, gravarPendente, saveSettings, getSettings, startSession, endSession, stop, artDir, load, enrich: () => load().then(() => enricher.run()) };
}

module.exports = { createAchievementsManager, stats, cleanSettings, TROPHIES, BUILTIN_SOUNDS, shouldScreenshot, normalizeAchievement, classifyRarity, rarityCounts };
