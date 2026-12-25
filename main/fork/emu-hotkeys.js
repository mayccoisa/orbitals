'use strict';
// [FORK] Catálogo, sincronização e combos de controle (por perfil) de atalhos de emuladores.
// Permite mapear tanto a tecla do emulador (sincronizada com retroarch.cfg / PCSX2.ini / etc.)
// quanto um combo no controle por perfil (ex.: LT + Y -> F3 para carregar Save State em jogo).
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const emuSync = require('./emu-hotkeys-sync');

const EMULATORS = [
  { id: 'retroarch', name: 'RetroArch', tag: 'Multi' },
  { id: 'pcsx2', name: 'PCSX2', tag: 'PS2' },
  { id: 'dolphin', name: 'Dolphin', tag: 'GC / Wii' },
  { id: 'ppsspp', name: 'PPSSPP', tag: 'PSP' },
  { id: 'duckstation', name: 'DuckStation', tag: 'PS1' },
  { id: 'azahar', name: 'Azahar / Citra', tag: '3DS' },
  { id: 'eden', name: 'Eden / Yuzu', tag: 'Switch' },
  { id: 'cemu', name: 'Cemu', tag: 'Wii U' },
  { id: 'rpcs3', name: 'RPCS3', tag: 'PS3' }
];

const ACTIONS = [
  { id: 'save', label: 'Salvar estado (Save State)' },
  { id: 'load', label: 'Carregar estado (Load State)' },
  { id: 'slotPrev', label: 'Slot anterior' },
  { id: 'slotNext', label: 'Próximo slot' },
  { id: 'fastForward', label: 'Acelerar (Fast-Forward)' },
  { id: 'pause', label: 'Pausar emulador' },
  { id: 'shot', label: 'Captura do emulador' }
];

const ALLOWED_ACTION_IDS = new Set(ACTIONS.map(a => a.id));
const ALLOWED_EMU_IDS = new Set(EMULATORS.map(e => e.id));

const PAD_BUTTON_MASKS = {
  lt: 0x10000,
  rt: 0x20000,
  lb: 0x0100,
  rb: 0x0200,
  view: 0x0020,
  menu: 0x0010,
  l3: 0x0040,
  r3: 0x0080,
  up: 0x0001,
  down: 0x0002,
  left: 0x0004,
  right: 0x0008,
  a: 0x1000,
  b: 0x2000,
  x: 0x4000,
  y: 0x8000
};

const PAD_ORDER = ['lt', 'rt', 'lb', 'rb', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right', 'a', 'b', 'x', 'y'];
const PAD_ALIASES = { select: 'view', back: 'view', start: 'menu', l1: 'lb', r1: 'rb', l2: 'lt', r2: 'rt', ls: 'l3', rs: 'r3' };

const DEFAULTS = {
  retroarch: { save: 'f2', load: 'f4', slotPrev: 'f6', slotNext: 'f7', fastForward: 'space', shot: 'f8' },
  pcsx2: { pause: 'space', save: 'f1', load: 'f3', slotPrev: 'shift+f2', slotNext: 'f2', fastForward: 'tab', shot: 'f8' },
  dolphin: { pause: 'f10', save: 'shift+f1', load: 'f1', slotPrev: 'f11', slotNext: 'f12', fastForward: 'tab', shot: 'f9', slot: 1 },
  ppsspp: { save: 'f2', load: 'f4', slotNext: 'f3', fastForward: 'tab', shot: 'f12' },
  duckstation: { pause: 'space', save: 'f2', load: 'f1', slotPrev: 'f3', slotNext: 'f4', fastForward: 'tab', shot: 'f10' },
  azahar: { pause: 'f4', save: 'ctrl+c', load: 'ctrl+v', fastForward: 'ctrl+z', shot: 'ctrl+p' },
  eden: { pause: 'f4', fastForward: 'ctrl+u', shot: 'ctrl+p' },
  ryujinx: { pause: 'f5', shot: 'f8' },
  cemu: { shot: 'f12' },
  rpcs3: { shot: 'f12' },
  xenia: {},
  shadps4: {},
  other: {}
};

const KEY_RE = /^(?:(?:ctrl|alt|shift)\+)*(?:f(?:[1-9]|1[0-2])|[a-z0-9]|space|tab|enter|escape|backspace|insert|delete|home|end|pageup|pagedown|up|down|left|right|plus|minus)$/i;

let filePath = '';
let log = () => {};
let getCfg = () => null;
let getProfile = () => ({ id: 'default', name: '' });
let pathOverrides = null;
let overrides = {};
let padCombosByProfile = {};

function sanitizeKey(raw) {
  if (raw == null) return '';
  const cleaned = String(raw).trim().toLowerCase().replace(/\s+/g, '').slice(0, 32);
  if (!cleaned) return '';
  return KEY_RE.test(cleaned) ? cleaned : '';
}

function sanitizePadCombo(raw) {
  if (raw == null) return '';
  const tokens = String(raw).trim().toLowerCase().split('+').map(t => {
    const k = t.trim();
    return PAD_ALIASES[k] || k;
  }).filter(Boolean);
  if (!tokens.length || tokens.length > 3) return '';
  const uniq = [];
  for (const tok of tokens) {
    if (!(tok in PAD_BUTTON_MASKS)) return '';
    if (!uniq.includes(tok)) uniq.push(tok);
  }
  uniq.sort((a, b) => PAD_ORDER.indexOf(a) - PAD_ORDER.indexOf(b));
  const combo = uniq.join('+');
  // Nunca sobrescreve o combo de emergência (LB+RB+View+Menu)
  if (padComboToMask(combo) === 0x0330) return '';
  return combo;
}

function padComboToMask(combo) {
  const s = typeof combo === 'string' ? combo : '';
  if (!s) return 0;
  let mask = 0;
  for (const part of s.toLowerCase().split('+')) {
    const tok = PAD_ALIASES[part.trim()] || part.trim();
    if (PAD_BUTTON_MASKS[tok]) mask |= PAD_BUTTON_MASKS[tok];
  }
  return mask;
}

function sanitizeMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_ACTION_IDS.has(k)) continue;
    if (v === '' || v === null) {
      out[k] = ''; // explicitamente desativado pelo usuário
    } else {
      const s = sanitizeKey(v);
      if (s) out[k] = s;
    }
  }
  return out;
}

function sanitizePadMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_ACTION_IDS.has(k)) continue;
    if (v === '' || v === null) {
      out[k] = '';
    } else {
      const s = sanitizePadCombo(v);
      if (s) out[k] = s;
    }
  }
  return out;
}

function activeProfile() {
  try {
    const info = typeof getProfile === 'function' ? getProfile() : null;
    if (info && info.id) return { id: String(info.id), name: String(info.name || '') };
  } catch (e) { /* fallback */ }
  return { id: 'default', name: '' };
}

function init(dataDir, logger, cfgGetter, configPathOverrides, profileGetter) {
  log = typeof logger === 'function' ? logger : () => {};
  getCfg = typeof cfgGetter === 'function' ? cfgGetter : () => null;
  getProfile = typeof profileGetter === 'function' ? profileGetter : () => ({ id: 'default', name: '' });
  pathOverrides = configPathOverrides || null;
  filePath = dataDir ? path.join(dataDir, 'emu-hotkeys.json') : '';
  overrides = {};
  padCombosByProfile = {};
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (raw && typeof raw === 'object') {
        const srcOv = (raw.version >= 2 && raw.overrides && typeof raw.overrides === 'object') ? raw.overrides : raw;
        for (const [emuId, map] of Object.entries(srcOv)) {
          if (!ALLOWED_EMU_IDS.has(emuId)) continue;
          const clean = sanitizeMap(map);
          if (Object.keys(clean).length) overrides[emuId] = clean;
        }
        if (raw.padCombos && typeof raw.padCombos === 'object') {
          for (const [profId, byEmu] of Object.entries(raw.padCombos)) {
            if (!profId || !byEmu || typeof byEmu !== 'object') continue;
            const cleanByEmu = {};
            for (const [emuId, pMap] of Object.entries(byEmu)) {
              if (!ALLOWED_EMU_IDS.has(emuId)) continue;
              const clean = sanitizePadMap(pMap);
              const nonEmpty = {};
              for (const [ak, av] of Object.entries(clean)) { if (av) nonEmpty[ak] = av; }
              if (Object.keys(nonEmpty).length) cleanByEmu[emuId] = nonEmpty;
            }
            if (Object.keys(cleanByEmu).length) padCombosByProfile[profId] = cleanByEmu;
          }
        }
      }
    }
  } catch (e) {
    log('[fork:emu-hotkeys] load failed:', e.message);
  }
}

async function persist() {
  if (!filePath) return;
  const tmp = filePath + '.tmp';
  const payload = { version: 2, overrides, padCombos: padCombosByProfile };
  try {
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), 'utf8');
    await fsp.rename(tmp, filePath);
  } catch (e) {
    log('[fork:emu-hotkeys] save failed:', e.message);
    try { await fsp.unlink(tmp); } catch (err) { log('[fork:emu-hotkeys] cleanup tmp:', err.message); }
    throw e;
  }
}

function labelOf(kind) {
  if (kind === 'ryujinx') return 'Ryujinx'; // fora da lista da tela: as teclas dele não são gravadas daqui
  const found = EMULATORS.find(e => e.id === kind);
  return found ? found.name : (kind && kind !== 'other' ? String(kind) : '');
}

function safeCfg() {
  try { return typeof getCfg === 'function' ? getCfg() : null; } catch (e) { return null; }
}

function resolveFor(kind, systemOverrides) {
  const base = Object.assign({}, DEFAULTS[kind] || {});
  const syncInfo = emuSync.readEmulatorHotkeys(kind, safeCfg(), pathOverrides);
  if (syncInfo && syncInfo.found && syncInfo.values) {
    for (const [k, v] of Object.entries(syncInfo.values)) {
      if (!ALLOWED_ACTION_IDS.has(k)) continue;
      if (v === '') delete base[k];
      else {
        const s = sanitizeKey(v);
        if (s) base[k] = s;
      }
    }
  } else {
    const userMap = overrides[kind] || {};
    for (const [k, v] of Object.entries(userMap)) {
      if (v === '') delete base[k];
      else if (v) base[k] = v;
    }
  }
  if (systemOverrides && typeof systemOverrides === 'object') {
    for (const [k, v] of Object.entries(systemOverrides)) {
      if (k === 'slot') { base.slot = v; continue; }
      const s = sanitizeKey(v);
      if (s) base[k] = s;
    }
  }
  return base;
}

function padCombosForProfile(profileId) {
  const pid = profileId || activeProfile().id;
  const byEmu = padCombosByProfile[pid] || {};
  const out = {};
  for (const e of EMULATORS) out[e.id] = Object.assign({}, byEmu[e.id] || {});
  return out;
}

function resolvePadChords(kind, systemOverrides) {
  if (!ALLOWED_EMU_IDS.has(kind)) return [];
  const keys = resolveFor(kind, systemOverrides);
  const pid = activeProfile().id;
  const padMap = (padCombosByProfile[pid] && padCombosByProfile[pid][kind]) || {};
  const chords = [];
  for (const act of ACTIONS) {
    const padCombo = padMap[act.id];
    const key = keys[act.id];
    if (!padCombo || !key) continue;
    const mask = padComboToMask(padCombo);
    if (mask > 0) chords.push({ action: act.id, padCombo, mask, key });
  }
  return chords;
}

function getState(lastSync) {
  const effective = {};
  const sync = {};
  const cfg = safeCfg();
  const prof = activeProfile();
  for (const e of EMULATORS) {
    const info = emuSync.readEmulatorHotkeys(e.id, cfg, pathOverrides);
    sync[e.id] = {
      supported: !!info.supported,
      found: !!info.found,
      fileName: info.fileName || '',
      configPath: info.configPath || ''
    };
    effective[e.id] = resolveFor(e.id);
  }
  return {
    emulators: EMULATORS,
    actions: ACTIONS,
    defaults: DEFAULTS,
    overrides: JSON.parse(JSON.stringify(overrides)),
    effective,
    padCombos: padCombosForProfile(prof.id),
    profileId: prof.id,
    profileName: prof.name,
    sync,
    lastSync: lastSync || null
  };
}

async function saveEmulator(emuId, hotkeys, padMap) {
  const id = String(emuId || '').trim().toLowerCase();
  if (!ALLOWED_EMU_IDS.has(id)) throw new Error('Emulador inválido.');
  let syncRes = null;
  if (hotkeys && typeof hotkeys === 'object') {
    const clean = sanitizeMap(hotkeys);
    const def = DEFAULTS[id] || {};
    const diff = {};
    for (const act of ACTIONS) {
      const k = act.id;
      if (!(k in clean)) continue;
      const defVal = def[k] || '';
      if (clean[k] !== defVal) diff[k] = clean[k];
    }
    if (Object.keys(diff).length) overrides[id] = diff;
    else delete overrides[id];
    syncRes = await emuSync.writeEmulatorHotkeys(id, clean, safeCfg(), pathOverrides);
    if (syncRes.synced) log(`[fork:emu-hotkeys] synced ${id} -> ${syncRes.fileName}`);
  }
  if (padMap && typeof padMap === 'object') {
    const pid = activeProfile().id;
    const cleanPad = sanitizePadMap(padMap);
    const curProf = Object.assign({}, padCombosByProfile[pid] || {});
    const curEmu = Object.assign({}, curProf[id] || {});
    for (const [k, v] of Object.entries(cleanPad)) {
      if (!v) delete curEmu[k];
      else curEmu[k] = v;
    }
    if (Object.keys(curEmu).length) curProf[id] = curEmu;
    else delete curProf[id];
    if (Object.keys(curProf).length) padCombosByProfile[pid] = curProf;
    else delete padCombosByProfile[pid];
  }
  await persist();
  return getState(syncRes);
}

async function resetEmulator(emuId) {
  const id = String(emuId || '').trim().toLowerCase();
  if (!ALLOWED_EMU_IDS.has(id)) throw new Error('Emulador inválido.');
  delete overrides[id];
  const pid = activeProfile().id;
  if (padCombosByProfile[pid]) {
    delete padCombosByProfile[pid][id];
    if (!Object.keys(padCombosByProfile[pid]).length) delete padCombosByProfile[pid];
  }
  await persist();
  const def = DEFAULTS[id] || {};
  const fullDefaults = {};
  for (const act of ACTIONS) fullDefaults[act.id] = def[act.id] || '';
  const syncRes = await emuSync.writeEmulatorHotkeys(id, fullDefaults, safeCfg(), pathOverrides);
  if (syncRes.synced) log(`[fork:emu-hotkeys] reset & synced ${id} -> ${syncRes.fileName}`);
  return getState(syncRes);
}

module.exports = {
  EMULATORS,
  ACTIONS,
  DEFAULTS,
  PAD_BUTTON_MASKS,
  sanitizeKey,
  sanitizePadCombo,
  padComboToMask,
  labelOf,
  init,
  resolveFor,
  resolvePadChords,
  getState,
  saveEmulator,
  resetEmulator
};
