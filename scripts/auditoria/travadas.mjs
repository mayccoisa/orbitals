#!/usr/bin/env node
// [FORK] Main-process freezes in real use, read from the app's own log (boxshelf.log + boxshelf.log.old).
// The perf gauge (scripts/perf/medir.mjs) runs on isolated test data and never saw these: 709 freezes in a week,
// the worst 9.7 s (28/11/2026). Read-only.
//
//   node scripts/auditoria/travadas.mjs [pasta-de-dados] [--desde AAAA-MM-DD] [--json]
//
// Groups the "freeze watch: main process blocked N ms (last: <step> ...)" lines by step and ranks them by total time.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : ''; };
const asJson = args.includes('--json');
const since = opt('desde');
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--desde');
const dataDir = path.resolve(positional[0] || process.env.ORBITALS_DATA_DIR || path.join(REPO, 'data'));

const LINE = /^\[(\d{4}-\d{2}-\d{2})T([\d:.]+)Z\] freeze watch: main process blocked (\d+) ms \(last: (.*?)(?: @[\d:]+)?(?:, last call: ([^@)]+?)(?: @[\d:]+)?)?\)/;
const groups = new Map();
let first = '', last = '', total = 0;
for (const file of ['boxshelf.log.old', 'boxshelf.log']) {
  let text = '';
  try { text = await fs.readFile(path.join(dataDir, file), 'utf8'); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`aviso: ${file} ilegível (${e.message})`); continue; }
  for (const line of text.split('\n')) {
    const m = LINE.exec(line);
    if (!m || (since && m[1] < since)) continue;
    const [, day, , msRaw, step, call] = m;
    const ms = Number(msRaw);
    // "scan ps2" / "scan psp" -> "scan <plataforma>"; the boot step is told apart by the IPC call that was running
    let key = step.replace(/\d+/g, '#');
    if (/^start$/.test(key) && call) key = `abertura (${call.trim()})`;
    const g = groups.get(key) || { step: key, count: 0, totalMs: 0, maxMs: 0, list: [] };
    g.count++; g.totalMs += ms; g.maxMs = Math.max(g.maxMs, ms); g.list.push(ms);
    groups.set(key, g);
    total++; if (!first) first = day; last = day;
  }
}
const rows = [...groups.values()].map(g => {
  const s = g.list.sort((a, b) => a - b);
  return { step: g.step, count: g.count, totalMs: g.totalMs, maxMs: g.maxMs, medianMs: s[Math.floor(s.length / 2)], over1s: s.filter(x => x >= 1000).length };
}).sort((a, b) => b.totalMs - a.totalMs);

if (asJson) { console.log(JSON.stringify({ dataDir, from: first, to: last, total, rows }, null, 2)); process.exit(0); }
console.log(`Travadas do processo principal · ${dataDir}\n${total} travadas de ${first || '-'} a ${last || '-'}${since ? ` (desde ${since})` : ''}\n`);
console.log('vezes  >=1 s   pior     mediana  soma     etapa');
for (const r of rows.slice(0, 15)) {
  console.log(`${String(r.count).padStart(5)}  ${String(r.over1s).padStart(5)}  ${(r.maxMs / 1000).toFixed(1).padStart(5)} s  ${String(r.medianMs).padStart(5)} ms  ${(r.totalMs / 1000).toFixed(0).padStart(5)} s  ${r.step}`);
}
