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

// The fork's freeze tracker (main/fork/freeze-tracker.js) logs the real culprits in the event log:
// perf.slow = a fork call that held the thread; perf.freeze = what fork work was running when it froze.
const slowBy = new Map();
const runningBy = new Map();
let freezes = 0, freezesNoFork = 0;
{
  let text = '';
  try { text = await fs.readFile(path.join(dataDir, 'logs', 'orbitals-events.jsonl'), 'utf8'); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`aviso: log de eventos ilegível (${e.message})`); }
  for (const line of text.split('\n')) {
    if (!line.includes('"perf.')) continue;
    let ev; try { ev = JSON.parse(line); } catch { continue; } // partial line at the end of the file
    if (since && String(ev.ts || '') < since) continue;
    if (ev.event === 'perf.slow') {
      const g = slowBy.get(ev.name) || { name: ev.name, count: 0, totalMs: 0, maxMs: 0 };
      g.count++; g.totalMs += ev.ms || 0; g.maxMs = Math.max(g.maxMs, ev.ms || 0); slowBy.set(ev.name, g);
    } else if (ev.event === 'perf.freeze') {
      freezes++;
      const names = (ev.running || []).map(x => String(x).replace(/ \([\d.]+ s\)$/, ''));
      if (!names.length && !ev.slowest) freezesNoFork++;
      for (const n of new Set(names)) {
        const g = runningBy.get(n) || { name: n, count: 0, totalMs: 0, maxMs: 0 };
        g.count++; g.totalMs += ev.ms || 0; g.maxMs = Math.max(g.maxMs, ev.ms || 0); runningBy.set(n, g);
      }
    }
  }
}
const rank = m => [...m.values()].sort((a, b) => b.totalMs - a.totalMs);

if (asJson) { console.log(JSON.stringify({ dataDir, from: first, to: last, total, rows, fork: { freezes, freezesNoFork, slow: rank(slowBy), running: rank(runningBy) } }, null, 2)); process.exit(0); }
console.log(`Travadas do processo principal · ${dataDir}\n${total} travadas de ${first || '-'} a ${last || '-'}${since ? ` (desde ${since})` : ''}\n`);
console.log('vezes  >=1 s   pior     mediana  soma     etapa');
for (const r of rows.slice(0, 15)) {
  console.log(`${String(r.count).padStart(5)}  ${String(r.over1s).padStart(5)}  ${(r.maxMs / 1000).toFixed(1).padStart(5)} s  ${String(r.medianMs).padStart(5)} ms  ${(r.totalMs / 1000).toFixed(0).padStart(5)} s  ${r.step}`);
}

if (freezes || slowBy.size) {
  console.log(`\nRastreador do fork (perf.freeze / perf.slow): ${freezes} travadas vistas, ${freezesNoFork} sem trabalho do fork rodando (upstream ou fora do fork)`);
  console.log('\nChamadas do fork que seguraram a thread (perf.slow):');
  console.log('vezes   pior     soma     chamada');
  for (const r of rank(slowBy).slice(0, 12)) console.log(`${String(r.count).padStart(5)}  ${(r.maxMs / 1000).toFixed(1).padStart(5)} s  ${(r.totalMs / 1000).toFixed(1).padStart(6)} s  ${r.name}`);
  console.log('\nTrabalho do fork rodando durante as travadas (perf.freeze):');
  for (const r of rank(runningBy).slice(0, 12)) console.log(`${String(r.count).padStart(5)}  ${(r.maxMs / 1000).toFixed(1).padStart(5)} s  ${(r.totalMs / 1000).toFixed(1).padStart(6)} s  ${r.name}`);
} else {
  console.log('\nRastreador do fork: nenhum registro ainda (entra com a fatia 1 do docs/TRAVADAS-PLAN.md; use o app e rode de novo).');
}
