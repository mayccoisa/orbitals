'use strict';
// [FORK] Steam ids from Ludusavi's own manifest (%APPDATA%\ludusavi\manifest.yaml).
// The Save Vault only knew a backup was a Steam game when a saved file sat under Steam\userdata\<id>, or when the
// game was installed with the very same name. Most Steam games save in AppData/Documents, so 111 of 142 Steam
// backups on the owner's PC showed up as generic "PC" (28/11/2026). Ludusavi names each backup after its manifest
// key, and the manifest says the Steam id of that key: the same name, no guessing.
//
// The manifest is ~17 MB: it is streamed (never read in one go on the main process) and only the names present in
// the vault are kept, cached in <data>/ludusavi-steam-ids.json until the manifest changes or a new backup appears.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const readline = require('readline');

function defaultManifestPath() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'ludusavi', 'manifest.yaml');
}

// A top-level manifest key: Name:, "Name with: colon":, 'Name':
function topLevelKey(line) {
  // unquoted keys may hold ": " too (everything up to the colon that ends the line)
  const m = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^"'#\s].*?)):\s*$/.exec(line);
  if (!m) return null;
  if (m[1] !== undefined) return m[1].replace(/\\(["\\])/g, '$1');
  if (m[2] !== undefined) return m[2].replace(/''/g, "'");
  return m[3].trim();
}

// Streams the manifest and returns { name: steamId } for the wanted names only.
async function parseSteamIds(manifestPath, wanted) {
  const out = {};
  let cur = null, keep = false, inSteam = false;
  const rl = readline.createInterface({ input: fs.createReadStream(manifestPath, 'utf8'), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    if (line[0] !== ' ') {
      cur = line[0] === '#' ? null : topLevelKey(line);
      keep = !!(cur && wanted.has(cur));
      inSteam = false;
      continue;
    }
    if (!keep) continue;
    if (/^ {2}steam:\s*$/.test(line)) { inSteam = true; continue; }
    if (/^ {2}\S/.test(line)) { inSteam = false; continue; }
    const id = inSteam && /^ {4}id:\s*(\d+)/.exec(line);
    if (id) { out[cur] = id[1]; inSteam = false; keep = false; }
  }
  return out;
}

/**
 * Steam id for each backup name, from Ludusavi's manifest. Never throws: no manifest (Ludusavi never ran its
 * update, or a portable install somewhere else) just means no ids, and the vault keeps its old matching.
 * @returns {Promise<Map<string,string>>}
 */
async function steamIdsForNames(names, { manifestPath = defaultManifestPath(), cacheFile = '', log = () => {} } = {}) {
  const wanted = new Set((names || []).map(n => String(n || '')).filter(Boolean));
  if (!wanted.size) return new Map();
  let st;
  try { st = await fsp.stat(manifestPath); } catch (e) { if (e.code !== 'ENOENT') log('[fork:ludusavi] manifest unreadable:', e.message); return new Map(); }
  const sig = `${st.size}:${Math.round(st.mtimeMs)}`;

  if (cacheFile) {
    try {
      const c = JSON.parse(await fsp.readFile(cacheFile, 'utf8'));
      const known = new Set(c.asked || []);
      if (c.sig === sig && [...wanted].every(n => known.has(n))) return new Map(Object.entries(c.ids || {}).filter(([n]) => wanted.has(n)));
    } catch (e) { if (e.code !== 'ENOENT') log('[fork:ludusavi] steam id cache ignored:', e.message); }
  }

  let ids = {};
  const t0 = Date.now();
  try { ids = await parseSteamIds(manifestPath, wanted); }
  catch (e) { log('[fork:ludusavi] manifest parse failed:', e.message); return new Map(); }
  log('[fork:ludusavi] steam ids from the Ludusavi manifest:', Object.keys(ids).length, 'of', wanted.size, 'backups in', Date.now() - t0, 'ms');

  if (cacheFile) {
    try {
      const tmp = cacheFile + '.tmp';
      await fsp.writeFile(tmp, JSON.stringify({ sig, asked: [...wanted], ids }), 'utf8');
      await fsp.rename(tmp, cacheFile);
    } catch (e) { log('[fork:ludusavi] steam id cache not written:', e.message); }
  }
  return new Map(Object.entries(ids));
}

module.exports = { steamIdsForNames, parseSteamIds, topLevelKey, defaultManifestPath };
