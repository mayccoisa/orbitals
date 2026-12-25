'use strict';
// [FORK] Tempo de uso dos Apps (docs/YOUTUBE-NO-CANTO-PLAN.md, D4 e D9): segundos por dia, perfil e app, num arquivo
// pequeno só deste aparelho. Fica longe do activity.js de propósito: vídeo não é hora de jogo, nem nível, nem sequência.
const path = require('path');
const { writeJsonAtomic } = require('./util/fsx');
const fsp = require('fs').promises;

const STEP = 30000;      // soma por passos: com o PC dormindo não há passo, então a noite não entra na conta
const SAVE_EVERY = 2;    // grava a cada minuto; fechar o Orbitals perde no máximo isso
const ID = /^[a-z0-9_-]{1,24}$/;
const pad = n => String(n).padStart(2, '0');
const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

function clean(raw) {
  const days = Object.create(null);
  for (const [day, people] of Object.entries((raw && raw.days) || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !people || typeof people !== 'object') continue;
    for (const [who, apps] of Object.entries(people)) {
      if (!/^(p\d{1,4}|-)$/.test(who) || !apps || typeof apps !== 'object') continue;
      for (const [id, sec] of Object.entries(apps)) {
        if (!ID.test(id) || !(Number(sec) > 0)) continue;
        const d = days[day] = days[day] || Object.create(null), p = d[who] = d[who] || Object.create(null);
        p[id] = Math.min(86400, Math.round(Number(sec)));
      }
    }
  }
  return days;
}

function createAppUsage({ dataDir, getProfileId = () => '', log = () => {}, now = Date.now, every = setInterval, stopEvery = clearInterval }) {
  const file = path.join(dataDir, 'app-usage.json');
  const open = new Map(); // app → { at: momento da última soma, by: quem o mantém aberto }
  let days = null, loading = null, timer = null, steps = 0, dirty = false, saving = Promise.resolve();
  const early = []; // somas de antes de o arquivo ser lido

  const who = () => { const p = getProfileId(); return /^p\d{1,4}$/.test(p) ? p : '-'; };
  function put({ day, me, id, sec }) {
    const d = days[day] = days[day] || Object.create(null), p = d[me] = d[me] || Object.create(null);
    p[id] = Math.min(86400, (p[id] || 0) + sec);
    dirty = true;
  }
  let locked = false; // arquivo ilegível por outro motivo que não "não existe": soma na memória e não grava por cima
  function load() {
    if (!loading) loading = fsp.readFile(file, 'utf8').then(JSON.parse).catch(async e => {
      if (e.code === 'ENOENT') return null;
      log('[fork:app-usage] não lido:', e.message);
      if (e instanceof SyntaxError) await fsp.rename(file, `${file}.corrupt-${now()}`).catch(err => { locked = true; log('[fork:app-usage] cópia:', err.message); });
      else locked = true;
      return null;
    }).then(raw => { days = clean(raw); early.splice(0).forEach(put); });
    return loading;
  }
  function save() {
    saving = saving.then(load).then(async () => {
      if (!dirty || locked) return;
      dirty = false;
      await writeJsonAtomic(file, { version: 1, days });
    }).catch(e => { dirty = true; log('[fork:app-usage] não gravado:', e.message); });
    return saving;
  }
  function add(id) {
    const o = open.get(id), at = now(), ms = at - o.at;
    o.at = at;
    const sec = Math.round(Math.max(0, Math.min(ms, STEP + 5000)) / 1000);
    if (!sec) return;
    const one = { day: dayOf(at), me: who(), id, sec };
    if (days) put(one); else { early.push(one); load(); }
  }
  function step() {
    for (const id of open.keys()) add(id);
    if (++steps % SAVE_EVERY === 0) save();
  }

  /** by: o Stremio pode estar aberto como site e como programa. Conta uma vez só, até o último fechar. */
  function start(id, by = 'site') {
    if (typeof id !== 'string' || !ID.test(id)) return;
    if (open.has(id)) { open.get(id).by.add(by); return; }
    open.set(id, { at: now(), by: new Set([by]) });
    if (!timer) { timer = every(step, STEP); if (timer && timer.unref) timer.unref(); }
  }
  function stop(id, by = 'site') {
    const o = open.get(id);
    if (!o || !o.by.delete(by) || o.by.size) return;
    add(id);
    open.delete(id);
    if (!open.size && timer) { stopEvery(timer); timer = null; }
    save();
  }
  /** Do mais usado para o menos usado, só do perfil ativo. */
  async function summary() {
    await load();
    for (const id of open.keys()) add(id);
    const me = who(), from = dayOf(now() - 13 * 86400e3), apps = new Map();
    for (const [day, people] of Object.entries(days)) {
      for (const [id, sec] of Object.entries(people[me] || {})) {
        const a = apps.get(id) || { id, totalSec: 0, recentSec: 0, days: 0, lastDay: '' };
        a.totalSec += sec; a.days++;
        if (day >= from) a.recentSec += sec;
        if (day > a.lastDay) a.lastDay = day;
        apps.set(id, a);
      }
    }
    const list = [...apps.values()].sort((a, b) => b.totalSec - a.totalSec);
    return { apps: list, totalSec: list.reduce((n, a) => n + a.totalSec, 0) };
  }
  return { start, stop, summary, flush: save, dispose() { for (const [id, o] of [...open]) for (const by of [...o.by]) stop(id, by); return saving; } };
}

module.exports = { createAppUsage, STEP };
