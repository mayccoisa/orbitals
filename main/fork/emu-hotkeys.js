'use strict';
// [FORK] Catálogo e remapeamento de atalhos de emuladores (docs/EMULADOR-ACOES-PLAN.md).
// Permite configurar Salvar/Carregar estado, trocar slot e Acelerar (Fast-Forward)
// por emulador, persistido em data/emu-hotkeys.json.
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

const DEFAULTS = {
  retroarch: { save: 'f2', load: 'f4', slotPrev: 'f6', slotNext: 'f7', fastForward: 'space', shot: 'f8' },
  pcsx2: { pause: 'space', save: 'f1', load: 'f3', slotPrev: 'shift+f2', slotNext: 'f2', fastForward: 'tab', shot: 'f8' },
  dolphin: { pause: 'f10', save: 'shift+f1', load: 'f1', slotPrev: 'f11', slotNext: 'f12', fastForward: 'tab', shot: 'f9', slot: 1 },
  ppsspp: { save: 'f2', load: 'f4', slotNext: 'f3', fastForward: 'tab', shot: 'f12' },
  duckstation: { pause: 'space', save: 'f2', load: 'f1', slotPrev: 'f3', slotNext: 'f4', fastForward: 'tab', shot: 'f10' },
  azahar: { pause: 'f4', save: 'ctrl+c', load: 'ctrl+v', fastForward: 'ctrl+z', shot: 'ctrl+p' },
  eden: { pause: 'f4', fastForward: 'ctrl+u', shot: 'ctrl+p' },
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
let pathOverrides = null;
let overrides = {};

function sanitizeKey(raw) {
  if (raw == null) return '';
  const cleaned = String(raw).trim().toLowerCase().replace(/\s+/g, '').slice(0, 32);
  if (!cleaned) return '';
  return KEY_RE.test(cleaned) ? cleaned : '';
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

function init(dataDir, logger, cfgGetter, configPathOverrides) {
  log = typeof logger === 'function' ? logger : () => {};
  getCfg = typeof cfgGetter === 'function' ? cfgGetter : () => null;
  pathOverrides = configPathOverrides || null;
  filePath = dataDir ? path.join(dataDir, 'emu-hotkeys.json') : '';
  overrides = {};
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (raw && typeof raw === 'object') {
        for (const [emuId, map] of Object.entries(raw)) {
          if (!ALLOWED_EMU_IDS.has(emuId)) continue;
          const clean = sanitizeMap(map);
          if (Object.keys(clean).length) overrides[emuId] = clean;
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
  try {
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    await fsp.writeFile(tmp, JSON.stringify(overrides, null, 2), 'utf8');
    await fsp.rename(tmp, filePath);
  } catch (e) {
    log('[fork:emu-hotkeys] save failed:', e.message);
    try { await fsp.unlink(tmp); } catch {}
    throw e;
  }
}

function labelOf(kind) {
  const found = EMULATORS.find(e => e.id === kind);
  return found ? found.name : (kind && kind !== 'other' ? String(kind) : '');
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

function safeCfg() {
  try { return typeof getCfg === 'function' ? getCfg() : null; } catch (e) { return null; }
}

function getState(lastSync) {
  const effective = {};
  const sync = {};
  const cfg = safeCfg();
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
    sync,
    lastSync: lastSync || null
  };
}

async function saveEmulator(emuId, hotkeys) {
  const id = String(emuId || '').trim().toLowerCase();
  if (!ALLOWED_EMU_IDS.has(id)) throw new Error('Emulador inválido.');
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
  await persist();
  const syncRes = await emuSync.writeEmulatorHotkeys(id, clean, safeCfg(), pathOverrides);
  if (syncRes.synced) log(`[fork:emu-hotkeys] synced ${id} -> ${syncRes.fileName}`);
  return getState(syncRes);
}

async function resetEmulator(emuId) {
  const id = String(emuId || '').trim().toLowerCase();
  if (!ALLOWED_EMU_IDS.has(id)) throw new Error('Emulador inválido.');
  delete overrides[id];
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
  sanitizeKey,
  labelOf,
  init,
  resolveFor,
  getState,
  saveEmulator,
  resetEmulator
};
