'use strict';
// [FORK] Semente do ambiente de teste de Dispositivos (dev-dispositivos.bat, docs/DISPOSITIVOS-PLAN.md).
// Roda depois do dev-seed.js na mesma pasta: acrescenta sessões de um "ROG Ally X" fictício aos 3 jogos mais
// jogados, registra esse aparelho como conhecido no device.json e desliga a atualização automática.
// Nada aqui toca o data\ real. Uso: node scripts/dev-seed-dispositivos.js <pasta de dados de teste>
const fs = require('fs');
const path = require('path');

const dataDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || /[\/]data$/i.test(dataDir)) { console.error('dev-seed-dispositivos: pasta de teste inválida:', dataDir); process.exit(1); }

const ALLY = 'ally-ficticio';
const DAY = 86400e3;
function readJson(f, fallback) {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.warn('dev-seed-dispositivos: sem', path.basename(f), e.message); return fallback; }
}
function writeJson(f, v) { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2)); fs.renameSync(f + '.tmp', f); }

// a atualização automática nunca roda num app de teste (um se atualizou por cima de um worktree em 30/11/2026)
writeJson(path.join(dataDir, 'updater-config.json'), { checkOnStartup: false });
// identidade nova para o teste (o id deste aparelho é criado na abertura) + o Ally fictício conhecido
writeJson(path.join(dataDir, 'device.json'), { known: { [ALLY]: { name: 'ROG Ally X', kind: 'handheld' } } });

const file = path.join(dataDir, 'activity-sessions.json');
const store = readJson(file, { version: 1, sessions: [] });
const totals = new Map();
for (const s of store.sessions) totals.set(s.id, (totals.get(s.id) || { s, sec: 0 }));
for (const s of store.sessions) totals.get(s.id).sec += s.durationSec || 0;
const top = [...totals.values()].sort((a, b) => b.sec - a.sec).slice(0, 3);
const now = Date.now();
let added = 0;
top.forEach(({ s }, gi) => {
  for (let i = 0; i < 3 + gi; i++) {
    const start = new Date(now - (1 + i * 2 + gi) * DAY); start.setHours(14, 30, 0, 0);
    const dur = 2400 + i * 900;
    store.sessions.push({ id: s.id, systemId: s.systemId, title: s.title, startedAt: start.getTime(), endedAt: start.getTime() + dur * 1000, durationSec: dur, source: 'dev-seed', deviceId: ALLY });
    added++;
  }
});
store.sessions.sort((a, b) => a.startedAt - b.startedAt);
writeJson(file, store);
console.log(`dev-seed-dispositivos: ${added} sessões do "ROG Ally X" em ${top.map(t => t.s.title).join(', ')}`);
