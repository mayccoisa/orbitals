'use strict';

// [FORK] SQLite and binary Steam parsing stay off Electron's main thread.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs/promises');
const path = require('path');

async function importHistory(file) {
  if (!file) {
    const info = require('./playnite-import').detectPlaynite();
    if (!info.found) throw new Error('Playnite não encontrado. Selecione o banco da extensão.');
    const root = path.join(info.rootPath, 'ExtensionsData');
    const dirs = await fs.readdir(root, { withFileTypes: true });
    for (const dir of dirs.slice(0, 256)) {
      if (!dir.isDirectory()) continue;
      const candidate = path.join(root, dir.name, 'achievement_cache.db');
      try { if ((await fs.stat(candidate)).isFile()) { file = candidate; break; } }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
  if (!file || path.basename(file).toLowerCase() !== 'achievement_cache.db') throw new Error('Selecione achievement_cache.db do Playnite Achievements.');
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 3000; BEGIN;');
    const games = db.prepare(`SELECT g.Id, g.ProviderKey, g.ProviderGameId, g.ProviderGameKey, g.PlayniteGameId,
      g.GameName, p.Id AS ProgressId, p.TotalAchievements, p.LastUpdatedUtc, u.ExternalUserId
      FROM Games g JOIN UserGameProgress p ON p.GameId = g.Id JOIN Users u ON u.Id = p.UserId
      WHERE u.IsCurrentUser = 1 ORDER BY g.Id LIMIT 10001`).all();
    if (games.length > 10000) throw new Error('O histórico ultrapassa o limite de 10 mil jogos.');
    const definitions = db.prepare(`SELECT d.*, a.Unlocked, a.UnlockTimeUtc, a.ProgressNum, a.ProgressDenom,
      a.UserGameProgressId FROM AchievementDefinitions d
      JOIN UserAchievements a ON a.AchievementDefinitionId = d.Id
      JOIN UserGameProgress p ON p.Id = a.UserGameProgressId JOIN Users u ON u.Id = p.UserId
      WHERE u.IsCurrentUser = 1 LIMIT 200001`).all();
    if (definitions.length > 200000) throw new Error('O histórico ultrapassa o limite de 200 mil conquistas.');
    db.exec('COMMIT;');
    return { file, games, definitions };
  } finally { db.close(); }
}

function readBinaryKv(buffer) {
  if (!buffer.length || buffer.length > 16 * 1024 * 1024) throw new Error('Arquivo de estatísticas inválido.');
  let offset = 0, count = 0;
  function string() {
    const end = buffer.indexOf(0, offset);
    if (end < 0 || end - offset > 65536) throw new Error('Texto binário incompleto.');
    const value = buffer.toString('utf8', offset, end); offset = end + 1; return value;
  }
  function children(depth, nested) {
    if (depth > 32) throw new Error('Estatísticas com profundidade inválida.');
    const result = Object.create(null);
    while (offset < buffer.length) {
      const type = buffer[offset++];
      if (type === 8 || type === 11) return result;
      const key = string();
      if (++count > 250000) throw new Error('Estatísticas grandes demais.');
      let value;
      if (type === 0) value = children(depth + 1, true);
      else if (type === 1) value = string();
      else if ([2, 4, 6].includes(type)) { value = buffer.readInt32LE(offset); offset += 4; }
      else if (type === 3) { value = buffer.readFloatLE(offset); offset += 4; }
      else if ([7, 9].includes(type)) { value = Number(buffer.readBigInt64LE(offset)); offset += 8; }
      else if (type === 5) { const len = buffer.readUInt16LE(offset); offset += 2; if (len > 32768 || offset + len * 2 > buffer.length) throw new Error('Texto inválido.'); value = buffer.toString('utf16le', offset, offset + len * 2).replace(/\0+$/, ''); offset += len * 2; }
      else if (type === 10) value = 0;
      else throw new Error('Formato de estatísticas não reconhecido.');
      result[key] = value;
    }
    if (nested) throw new Error('Estatísticas incompletas.');
    return result;
  }
  return children(0, false);
}

function descendant(root, name) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    for (const [key, value] of Object.entries(node)) {
      if (key.toLowerCase() === name.toLowerCase()) return value;
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  return null;
}

async function steamStats({ root, accountId, appId }) {
  if (!root || !/^\d{1,10}$/.test(accountId) || !/^\d{1,10}$/.test(appId)) throw new Error('Steam: conta ou jogo não identificado.');
  const dir = path.join(root, 'appcache', 'stats');
  const [schemaBuffer, statsBuffer] = await Promise.all([
    fs.readFile(path.join(dir, `UserGameStatsSchema_${appId}.bin`)),
    fs.readFile(path.join(dir, `UserGameStats_${accountId}_${appId}.bin`))
  ]);
  const schema = descendant(readBinaryKv(schemaBuffer), 'stats');
  const stats = descendant(readBinaryKv(statsBuffer), 'cache');
  if (!schema || !stats) throw new Error('Steam: estatísticas locais ainda indisponíveis.');
  const unlocks = [];
  for (const [groupId, group] of Object.entries(stats)) {
    const bits = Number(group && group.data) >>> 0;
    for (let bit = 0; bit < 32; bit++) {
      if (!(bits & (1 << bit))) continue;
      const definition = schema[groupId] && schema[groupId].bits && schema[groupId].bits[String(bit)];
      if (!definition || !definition.name) continue;
      const timestamp = group.AchievementTimes && group.AchievementTimes[String(bit)];
      unlocks.push({ id: String(definition.name), unlockedAt: Number(timestamp) > 0 ? Number(timestamp) * 1000 : null });
    }
  }
  return unlocks;
}

async function activeSteamAccountId(root) {
  const users = require('../vdf').parse(await fs.readFile(path.join(root, 'config', 'loginusers.vdf'), 'utf8'));
  const accounts = Object.entries(users.users || {}).filter(([id]) => /^\d{17}$/.test(id));
  const current = accounts.find(([, value]) => String(value.MostRecent) === '1') || (accounts.length === 1 ? accounts[0] : null);
  if (!current) throw new Error('Não foi possível identificar a conta Steam ativa.');
  return String(BigInt(current[0]) - 76561197960265728n);
}

// O esquema traz o nome do arquivo já com a extensão (hash.jpg); jogos antigos podem trazer só o hash.
function steamIcon(appId, icon) {
  const m = /^([a-f0-9]{8,64})(\.(?:jpg|jpeg|png))?$/i.exec(typeof icon === 'string' ? icon : '');
  return m ? `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${appId}/${m[1]}${m[2] || '.jpg'}` : '';
}

async function steamCatalog({ root, appId }) {
  if (!root || !/^\d{1,10}$/.test(appId)) throw new Error('Configure a Steam na biblioteca do Orbitals.');
  const accountId = await activeSteamAccountId(root);
  const buffer = await fs.readFile(path.join(root, 'appcache', 'stats', `UserGameStatsSchema_${appId}.bin`));
  const parsed = readBinaryKv(buffer);
  const schema = descendant(parsed, 'stats');
  if (!schema) throw new Error('A Steam ainda não possui a lista de conquistas deste jogo.');
  const rawGameName = descendant(parsed, 'gamename');
  const gameName = typeof rawGameName === 'string' ? rawGameName.trim() : '';
  const language = value => typeof value === 'string' ? value : value && (value.brazilian || value.portuguese || value.english) || '';
  const achievements = [];
  for (const group of Object.values(schema)) for (const bit of Object.values(group && group.bits || {})) {
    if (!bit || !bit.name) continue;
    const display = bit.display || {};
    const icon = display.icon || bit.icon;
    achievements.push({ id: String(bit.name), name: language(display.name) || String(bit.name), description: language(display.desc), hidden: String(display.hidden || '0') === '1', unlocked: false,
      icon: steamIcon(appId, icon) });
  }
  const unlockedList = await steamStats({ root, appId, accountId }).catch(err => (err && err.code === 'ENOENT' ? [] : Promise.reject(err)));
  const unlocked = new Map(unlockedList.map(value => [value.id.toLowerCase(), value]));
  for (const achievement of achievements) { const value = unlocked.get(achievement.id.toLowerCase()); if (value) { achievement.unlocked = true; achievement.unlockedAt = value.unlockedAt; } }
  return { accountId, gameName, achievements };
}

// Só os ícones, de vários jogos numa leitura: completa o que foi gravado sem ícone por versões antigas.
async function steamIcons({ root, appIds }) {
  const out = {};
  for (const appId of (Array.isArray(appIds) ? appIds : []).filter(id => /^\d{1,10}$/.test(id)).slice(0, 5000)) {
    try {
      const schema = descendant(readBinaryKv(await fs.readFile(path.join(root, 'appcache', 'stats', `UserGameStatsSchema_${appId}.bin`))), 'stats');
      const icons = {};
      for (const group of Object.values(schema || {})) for (const bit of Object.values(group && group.bits || {})) {
        const url = bit && bit.name ? steamIcon(appId, (bit.display && bit.display.icon) || bit.icon) : '';
        if (url) icons[String(bit.name).toLowerCase()] = url;
      }
      out[appId] = icons;
    } catch { /* jogo sem esquema neste PC, ou arquivo ilegível: fica como está */ }
  }
  return out;
}

async function steamScan({ root }) {
  if (!root) return { accountId: '', appIds: [] };
  let accountId = '';
  try { accountId = await activeSteamAccountId(root); } catch { return { accountId: '', appIds: [] }; }
  const dir = path.join(root, 'appcache', 'stats');
  let entries = [];
  try { entries = await fs.readdir(dir); } catch { return { accountId, appIds: [] }; }
  const schemas = new Set();
  for (const name of entries) {
    const m = /^UserGameStatsSchema_(\d+)\.bin$/i.exec(name);
    if (m) schemas.add(m[1]);
  }
  const prefix = new RegExp(`^UserGameStats_${accountId}_(\\d+)\\.bin$`, 'i');
  const appIds = [];
  for (const name of entries) {
    const m = prefix.exec(name);
    if (m && schemas.has(m[1])) appIds.push(m[1]);
  }
  return { accountId, appIds };
}

if (parentPort) {
  Promise.resolve().then(() => workerData.task === 'import'
    ? importHistory(workerData.file)
    : workerData.task === 'catalog'
      ? steamCatalog(workerData)
      : workerData.task === 'steamScan'
        ? steamScan(workerData)
        : workerData.task === 'icons'
          ? steamIcons(workerData)
          : steamStats(workerData))
    .then(result => parentPort.postMessage({ result }))
    .catch(error => parentPort.postMessage({ error: error.message }));
}
module.exports = { readBinaryKv, steamStats, importHistory, steamIcon, steamIcons };
