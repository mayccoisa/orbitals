'use strict';
// [FORK] Multi conta (docs/MULTI-CONTA-PLAN.md, slice 1): the household's accounts, the active one and the timeline of
// who was active when. <userData>/profiles.json:
//   { version: 1, active: 'p1', accounts: [{ id, name, avatar, createdAt }], timeline: [{ id, from, to? }] }
// The timeline answers "whose is this?" for anything with a time (a capture at 21:10 belongs to whoever was active at
// 21:10, slice 3). Before the first entry, everything is the first account's (D4: what exists today is the owner's).
const fsp = require('fs/promises');
const path = require('path');
const fsx = require('./util/fsx');
const { cleanEvery, DEFAULT_EVERY } = require('./library-scan');

const MAX_ACCOUNTS = 8;
const MAX_TIMELINE = 5000; // a switch a day for over ten years
const NAME_MAX = 24;
const DEFAULT_AVATAR = 'fork/avatars/avatar-01.png';
// the bundled avatars, or the RetroAchievements picture the profile may already use
const AVATAR_RE = /^(fork\/avatars\/[\w-]{1,40}\.png|https:\/\/[^\s"'<>\\]{1,400})$/;
const VALID_STYLES = new Set(['classic', 'showcase', 'collector']);
const cleanStyle = v => (typeof v === 'string' && VALID_STYLES.has(v.trim()) ? v.trim() : undefined);

// [FORK] cor do seletor (COR-DO-SELETOR-PLAN D4): os mesmos ids de renderer/fork/util/anel.js
const RING_COLORS = new Set(['branco', 'vermelho', 'laranja', 'dourado', 'lima', 'verde', 'turquesa', 'azul-claro', 'azul', 'roxo', 'rosa']);
const cleanRing = v => (typeof v === 'string' && RING_COLORS.has(v) ? v : undefined);

const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
const cleanAvatar = (a, fallback = DEFAULT_AVATAR) => (typeof a === 'string' && AVATAR_RE.test(a.trim()) ? a.trim() : fallback);
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);
// slice 2: each account keeps its own favorites and hidden games (game ids); undefined = never saved yet
const MAX_IDS = 5000;
const cleanIds = v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && x && x.length <= 1024))].slice(0, MAX_IDS) : undefined);
// Lojas sem instalar (IMPORTAR-LOJAS-PLAN D2, D11, D17): "Mostrar não instalados" por biblioteca ({ id: true })
// e o estado do selo Novo ({ first, seen: { id: data }, opened: { id: 1 } }), também por conta
const LIB_RE = /^[\w-]{1,40}$/;
const cleanShow = v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {};
  for (const k of Object.keys(v).slice(0, 100)) if (LIB_RE.test(k) && v[k] === true) o[k] = true;
  return o;
};
const cleanStamps = (v, one) => {
  const o = {};
  if (!v || typeof v !== 'object') return o;
  for (const k of Object.keys(v).slice(0, MAX_IDS)) if (k && k.length <= 1024 && num(v[k])) o[k] = one ? 1 : num(v[k]);
  return o;
};
const cleanSeen = v => (v && typeof v === 'object' && num(v.first) ? { first: num(v.first), seen: cleanStamps(v.seen), opened: cleanStamps(v.opened, true), bases: cleanStamps(v.bases, true) } : undefined);
// Frequência da varredura da biblioteca (VARREDURA-BIBLIOTECA D1)
const withLists = (acc, a) => {
  const ev = cleanEvery(a.scanEvery); if (ev) acc.scanEvery = ev;
  const f = cleanIds(a.favorites), h = cleanIds(a.hidden), sh = cleanShow(a.showNotInstalled), ns = cleanSeen(a.newSeen), ps = cleanStyle(a.profileStyle), rc = cleanRing(a.ringColor);
  if (f) acc.favorites = f; if (h) acc.hidden = h; if (sh) acc.showNotInstalled = sh; if (ns) acc.newSeen = ns; if (ps) acc.profileStyle = ps; if (rc) acc.ringColor = rc;
  return acc;
};
const copyAcc = a => (a ? JSON.parse(JSON.stringify(a)) : {});

// whatever is on disk -> a valid state, or null when nothing usable is there
function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.accounts)) return null;
  const seen = new Set();
  const accounts = [];
  for (const a of raw.accounts) {
    if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !/^p\d{1,4}$/.test(a.id) || seen.has(a.id)) continue;
    const name = cleanName(a.name);
    if (!name) continue;
    seen.add(a.id);
    accounts.push(withLists({ id: a.id, name, avatar: cleanAvatar(a.avatar), createdAt: num(a.createdAt) }, a));
    if (accounts.length >= MAX_ACCOUNTS) break;
  }
  if (!accounts.length) return null;
  const timeline = (Array.isArray(raw.timeline) ? raw.timeline : [])
    .filter(t => t && seen.has(t.id) && num(t.from))
    .map(t => ({ id: t.id, from: num(t.from), ...(num(t.to) ? { to: num(t.to) } : {}) }))
    .slice(-MAX_TIMELINE);
  const active = seen.has(raw.active) ? raw.active : accounts[0].id;
  const autoLogin = seen.has(raw.autoLogin) ? raw.autoLogin : '';
  return { version: 1, active, autoLogin, accounts, timeline };
}

function createProfiles({ dataDir, log = () => {}, now = Date.now, initial = () => ({}), onChanged = () => {} } = {}) {
  const file = path.join(dataDir, 'profiles.json');
  let state = null;
  let loading = null;
  let writing = Promise.resolve();

  const view = () => ({ active: state.active, autoLogin: state.autoLogin || '', accounts: state.accounts.map(copyAcc) });
  const save = () => {
    const snap = JSON.parse(JSON.stringify(state));
    writing = writing.then(() => fsx.writeJsonAtomic(file, snap, true)).then(() => true, e => { log('[fork:profiles] profiles.json não gravado:', e.message); return false; });
    return writing;
  };
  const changed = info => { try { onChanged(view(), info || {}); } catch (e) { log('[fork:profiles] aviso de troca falhou:', e.message); } };

  // D4: the first time, today's name and avatar become account 1
  function firstState() {
    let init = {};
    try { init = initial() || {}; } catch (e) { log('[fork:profiles] perfil atual não lido:', e.message); }
    const t = now();
    return { version: 1, active: 'p1', autoLogin: '', accounts: [{ id: 'p1', name: cleanName(init.name) || 'Jogador 1', avatar: cleanAvatar(init.avatar), createdAt: t }], timeline: [{ id: 'p1', from: t }] };
  }

  function load() {
    if (state) return Promise.resolve(state);
    if (!loading) {
      loading = (async () => {
        let text = null;
        try { text = await fsp.readFile(file, 'utf8'); }
        catch (e) { if (e.code !== 'ENOENT') log('[fork:profiles] profiles.json não lido:', e.message); }
        let parsed = null;
        if (text != null) {
          try { parsed = normalize(JSON.parse(text)); } catch (e) { log('[fork:profiles] profiles.json ilegível:', e.message); }
          // a broken file is kept aside, never overwritten in place: the accounts can be recovered by hand
          if (!parsed) {
            const aside = `${file}.ilegivel-${now()}`;
            try { await fsp.rename(file, aside); log('[fork:profiles] arquivo ilegível guardado em', aside); }
            catch (e) { log('[fork:profiles] não deu para guardar o arquivo ilegível:', e.message); }
          }
        }
        state = parsed || firstState();
        if (!parsed) await save();
        return state;
      })().finally(() => { loading = null; });
    }
    return loading;
  }

  async function list() { await load(); return view(); }
  async function active() { await load(); return copyAcc(state.accounts.find(a => a.id === state.active)); }

  async function add({ name, avatar } = {}) {
    await load();
    if (state.accounts.length >= MAX_ACCOUNTS) throw new Error(`No máximo ${MAX_ACCOUNTS} contas.`);
    const taken = new Set(state.accounts.map(a => a.name.toLowerCase()));
    let n = cleanName(name);
    // no name given: "Jogador 2", "Jogador 3"... the person renames it in Personalizar perfil
    if (!n) { let i = state.accounts.length + 1; while (taken.has(`jogador ${i}`)) i++; n = `Jogador ${i}`; }
    if (taken.has(n.toLowerCase())) throw new Error('Já existe uma conta com esse nome.');
    const next = Math.max(...state.accounts.map(a => Number(a.id.slice(1)))) + 1;
    // a different avatar from the others, so the cards don't look alike
    const used = new Set(state.accounts.map(a => a.avatar));
    let av = cleanAvatar(avatar, '');
    for (let i = 2; !av && i <= 62; i++) { const c = `fork/avatars/avatar-${String(i).padStart(2, '0')}.png`; if (!used.has(c)) av = c; }
    const acc = { id: `p${next}`, name: n, avatar: av || DEFAULT_AVATAR, createdAt: now() };
    state.accounts.push(acc);
    await save();
    changed();
    return copyAcc(acc);
  }

  async function update(id, patch = {}) {
    await load();
    const acc = state.accounts.find(a => a.id === id);
    if (!acc) throw new Error('Conta não encontrada.');
    if (patch.name != null) {
      const n = cleanName(patch.name);
      if (!n) throw new Error('O nome não pode ficar vazio.');
      if (state.accounts.some(a => a !== acc && a.name.toLowerCase() === n.toLowerCase())) throw new Error('Já existe uma conta com esse nome.');
      acc.name = n;
    }
    if (patch.avatar != null) acc.avatar = cleanAvatar(patch.avatar, acc.avatar);
    const soCor = Object.keys(patch).every(k => k === 'ringColor' || patch[k] == null), corAntes = acc.ringColor;
    withLists(acc, patch);
    if (!(await save()) && soCor) { // a tela mostra a cor antes de gravar: precisa saber que ela não ficou
      acc.ringColor = corAntes;
      throw new Error('A cor do seletor não foi gravada.');
    }
    // a cor do seletor não mexe em jogo nem em horas: quem ouve não precisa reler a atividade e remontar a tela
    changed({ soCor });
    return copyAcc(acc);
  }

  async function switchTo(id) {
    await load();
    if (!state.accounts.some(a => a.id === id)) throw new Error('Conta não encontrada.');
    if (state.active === id) return view();
    const t = now();
    const open = state.timeline.length ? state.timeline[state.timeline.length - 1] : null;
    if (open && !open.to) open.to = t;
    state.timeline.push({ id, from: t });
    if (state.timeline.length > MAX_TIMELINE) state.timeline.splice(0, state.timeline.length - MAX_TIMELINE);
    state.active = id;
    await save();
    log('[fork:profiles] conta ativa:', id);
    changed();
    return view();
  }

  async function setAutoLogin(id) {
    await load();
    const next = typeof id === 'string' ? id.trim() : '';
    if (next && !state.accounts.some(a => a.id === next)) throw new Error('Conta não encontrada.');
    if ((state.autoLogin || '') === next) return view();
    state.autoLogin = next;
    await save();
    log('[fork:profiles] perfil ao iniciar:', next || 'perguntar');
    changed();
    return view();
  }

  // whose was the moment ts (ms): synchronous, from memory, for slice 3; before load() it's the first account's
  function whoAt(ts) {
    if (!state) return 'p1';
    // the last switch at or before ts; a gap with the app closed stays with whoever was active last
    const t = Number(ts) || 0;
    for (let i = state.timeline.length - 1; i >= 0; i--) if (t >= state.timeline[i].from) return state.timeline[i].id;
    return state.accounts[0].id;
  }

  // the active account, synchronous, from memory ('' until load() finished)
  const activeId = () => (state ? state.active : '');
  // the active account's focus ring color ('' = the default), for the Guide window
  const ringColor = () => { const a = state && state.accounts.find(x => x.id === state.active); return (a && a.ringColor) || ''; };
  const scanEvery = () => { const a = state && state.accounts.find(x => x.id === state.active); return (a && a.scanEvery) || DEFAULT_EVERY; };
  const autoLoginId = () => (state && state.autoLogin ? state.autoLogin : '');

  return { load, list, active, activeId, ringColor, scanEvery, autoLoginId, add, update, switchTo, setAutoLogin, whoAt, flush: () => writing, file };
}

module.exports = { createProfiles, normalize, cleanName, cleanStyle, VALID_STYLES, RING_COLORS, MAX_ACCOUNTS };
