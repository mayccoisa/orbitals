#!/usr/bin/env node
// [FORK] Data health audit (read-only): finds the "migrated but not linked" problems before the owner does.
// Born from 28/11/2026: REANIMAL's 6 h sat under Playnite ids, its prints in a folder with another name, and 111
// Steam backups showed up as generic PC. Nothing here writes anything.
//
//   node scripts/auditoria/saude-dados.mjs [pasta-de-dados]     (default: ORBITALS_DATA_DIR or <repo>/data)
//   --json   prints the report as JSON
//
// Sections: sessions without a library game, capture folders that match no game, Save Vault backups without a
// Steam id, Hub entries that are no longer in the library, and how the previous session ended.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { titleKey, fileGameKey } = require('../../main/fork/util/game-identity.js');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const dataDir = path.resolve(args.find(a => !a.startsWith('--')) || process.env.ORBITALS_DATA_DIR || path.join(REPO, 'data'));

async function readJson(file, fallback) {
  try { return JSON.parse((await fs.readFile(path.join(dataDir, file), 'utf8')).replace(/^﻿/, '')); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`aviso: ${file} ilegível (${e.message})`); return fallback; }
}
const fmtH = sec => `${Math.floor(sec / 3600)} h ${String(Math.round((sec % 3600) / 60)).padStart(2, '0')} min`;

async function countFiles(dir, depth = 3) {
  let n = 0;
  let ents = [];
  try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return { n: 0, names: [] }; }
  const names = [];
  for (const e of ents) {
    if (e.isFile()) { n++; if (names.length < 50) names.push(e.name); }
    else if (e.isDirectory() && depth > 0) { const r = await countFiles(path.join(dir, e.name), depth - 1); n += r.n; names.push(...r.names.slice(0, 50 - names.length)); }
  }
  return { n, names };
}

const report = { dataDir, at: new Date().toISOString(), sections: {} };

// library
const shelves = await readJson('library-cache.json', []);
const libIds = new Set();
const libKeys = new Set();
for (const sh of Array.isArray(shelves) ? shelves : []) {
  for (const g of (sh && sh.games) || []) { if (g && g.id) { libIds.add(String(g.id)); libKeys.add(titleKey(g.title)); } }
}
report.libraryGames = libIds.size;

// 1) sessions whose game is not in the library
{
  const store = await readJson('activity-sessions.json', { sessions: [] });
  const byTitle = new Map();
  let orphan = 0, orphanSec = 0, linkable = 0;
  for (const s of store.sessions || []) {
    if (libIds.has(s.id)) continue;
    // ids that never are library ids (emulator paths, steam-<appid> for uninstalled games) count by title
    orphan++; orphanSec += s.durationSec || 0;
    const k = titleKey(s.title);
    if (libKeys.has(k)) linkable++;
    const cur = byTitle.get(s.title) || { title: s.title, sessions: 0, sec: 0, inLibraryByName: libKeys.has(k), id: s.id };
    cur.sessions++; cur.sec += s.durationSec || 0; byTitle.set(s.title, cur);
  }
  report.sections.sessions = {
    total: (store.sessions || []).length, orphan, orphanTime: fmtH(orphanSec),
    linkableByName: linkable,
    top: [...byTitle.values()].sort((a, b) => b.sec - a.sec).slice(0, 15).map(x => ({ ...x, time: fmtH(x.sec) }))
  };
}

// 2) capture folders that match no library game (by folder name or by the files' game prefix)
{
  const cfg = await readJson('captures-config.json', {});
  const root = cfg.destinationFolder || '';
  const unmatched = [];
  let folders = 0;
  if (root) {
    let ents = [];
    try { ents = await fs.readdir(root, { withFileTypes: true }); } catch (e) { report.sections.captures = { error: `pasta de capturas ilegível: ${e.message}` }; }
    for (const e of ents) {
      if (!e.isDirectory()) continue;
      folders++;
      if (libKeys.has(titleKey(e.name))) continue;
      const { n, names } = await countFiles(path.join(root, e.name));
      if (names.some(f => libKeys.has(fileGameKey(f)))) continue;
      unmatched.push({ folder: e.name, files: n });
    }
  }
  if (!report.sections.captures) {
    report.sections.captures = { root: root ? '(configurada)' : '(não configurada)', folders, unmatched: unmatched.length, top: unmatched.sort((a, b) => b.files - a.files).slice(0, 20) };
  }
}

// 3) Save Vault: Ludusavi backups for which the manifest gave no Steam id (may be fine for non-Steam games)
{
  const c = await readJson('ludusavi-steam-ids.json', null);
  if (c) {
    const ids = c.ids || {};
    const missing = (c.asked || []).filter(n => !ids[n]);
    report.sections.saveVault = { backups: (c.asked || []).length, withSteamId: Object.keys(ids).length, withoutSteamId: missing.length, examples: missing.slice(0, 20) };
  } else {
    report.sections.saveVault = { note: 'cache do manifesto do Ludusavi ainda não existe (o Cofre não leu os backups)' };
  }
}

// 4) Hub: entries pushed for games no longer in the library
{
  const hashes = await readJson('hub-hashes.json', null);
  if (hashes) {
    const map = hashes.games || hashes.hashes || hashes;
    const keys = Object.keys(map || {}).filter(k => !/^(version|at|device|updatedAt)$/.test(k));
    const gone = keys.filter(k => !libIds.has(k));
    report.sections.hub = { pushed: keys.length, notInLibrary: gone.length, examples: gone.slice(0, 15) };
  }
}

// 5) how the previous session ended (lifecycle trace)
{
  let text = '';
  try { text = await fs.readFile(path.join(dataDir, 'logs', 'orbitals-events.jsonl'), 'utf8'); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`aviso: log de eventos ilegível (${e.message})`); }
  const outcomes = [];
  for (const line of text.split('\n')) {
    if (!line.includes('"app.previous_session"')) continue;
    try { const ev = JSON.parse(line); outcomes.push({ at: ev.ts, outcome: ev.outcome, ver: ev.ver }); } catch { /* partial line at the end of the file */ }
  }
  const last = outcomes.slice(-20);
  const count = last.reduce((m, o) => (m[o.outcome] = (m[o.outcome] || 0) + 1, m), {});
  report.sections.previousSession = { last: last[last.length - 1] || null, lastTwenty: count };
}

if (asJson) { console.log(JSON.stringify(report, null, 2)); process.exit(0); }

const s = report.sections;
console.log(`Saúde dos dados · ${dataDir}\n${report.libraryGames} jogos na biblioteca\n`);
console.log(`1) Sessões sem jogo na biblioteca: ${s.sessions.orphan} de ${s.sessions.total} (${s.sessions.orphanTime}); ${s.sessions.linkableByName} têm um jogo de mesmo nome na biblioteca${s.sessions.linkableByName ? '  << deveriam ter sido religadas' : ''}`);
for (const x of s.sessions.top) console.log(`   ${x.inLibraryByName ? '!!' : '  '} ${x.time.padStart(11)}  ${x.sessions}x  ${x.title}`);
if (s.captures.error) console.log(`\n2) Capturas: ${s.captures.error}`);
else {
  console.log(`\n2) Pastas de capturas sem jogo na biblioteca: ${s.captures.unmatched} de ${s.captures.folders}`);
  for (const x of s.captures.top) console.log(`   ${String(x.files).padStart(5)} arquivos  ${x.folder}`);
}
if (s.saveVault.note) console.log(`\n3) Cofre: ${s.saveVault.note}`);
else {
  console.log(`\n3) Cofre: ${s.saveVault.withSteamId} de ${s.saveVault.backups} backups reconhecidos como Steam; ${s.saveVault.withoutSteamId} sem id (normal para jogos fora da Steam)`);
  if (s.saveVault.examples.length) console.log(`   ex.: ${s.saveVault.examples.join(' | ')}`);
}
if (s.hub) console.log(`\n4) Hub: ${s.hub.notInLibrary} de ${s.hub.pushed} jogos enviados não estão mais na biblioteca${s.hub.examples.length ? `\n   ex.: ${s.hub.examples.join(' | ')}` : ''}`);
if (s.previousSession && s.previousSession.last) {
  const c = Object.entries(s.previousSession.lastTwenty).map(([k, v]) => `${v} ${k}`).join(', ');
  console.log(`\n5) Fechamento do app: último "${s.previousSession.last.outcome}" (${s.previousSession.last.at}); nas últimas aberturas: ${c}`);
} else console.log('\n5) Fechamento do app: sem registro no log de eventos');
