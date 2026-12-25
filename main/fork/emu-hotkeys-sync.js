'use strict';
// [FORK] Leitura e escrita bidirecional nos arquivos reais de configuração dos emuladores
// (RetroArch, PCSX2, DuckStation, Dolphin, Azahar/Citra e Eden/Yuzu).
// Mantém todas as outras linhas intactas, cria backup único (.orbitals.bak) na primeira escrita
// e grava de forma atômica (.tmp -> rename).

const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');

const RETROARCH_MAP = {
  save: 'input_save_state',
  load: 'input_load_state',
  slotPrev: 'input_state_slot_decrease',
  slotNext: 'input_state_slot_increase',
  fastForward: 'input_toggle_fast_forward',
  pause: 'input_pause_toggle',
  shot: 'input_screenshot'
};

const PCSX2_MAP = {
  save: 'SaveStateToSlot',
  load: 'LoadStateFromSlot',
  slotPrev: 'PreviousSaveStateSlot',
  slotNext: 'NextSaveStateSlot',
  fastForward: 'ToggleTurbo',
  pause: 'TogglePause',
  shot: 'Screenshot'
};

const DUCKSTATION_MAP = {
  save: 'SaveSelectedSaveState',
  load: 'LoadSelectedSaveState',
  slotPrev: 'SelectPreviousSaveStateSlot',
  slotNext: 'SelectNextSaveStateSlot',
  fastForward: 'ToggleFastForward',
  pause: 'TogglePause',
  shot: 'Screenshot'
};

const DOLPHIN_MAP = {
  save: 'States/Save State to Selected Slot',
  load: 'States/Load State from Selected Slot',
  fastForward: 'General/Toggle Speed Limit',
  pause: 'General/Toggle Pause',
  shot: 'General/Take Screenshot'
};

const AZAHAR_MAP = {
  save: 'Main%20Window\\Save%20State\\KeySeq',
  load: 'Main%20Window\\Load%20State\\KeySeq',
  fastForward: 'Main%20Window\\Toggle%20Speed%20Limit\\KeySeq',
  pause: 'Main%20Window\\Continue%2FPause%20Emulation\\KeySeq',
  shot: 'Main%20Window\\Capture%20Screenshot\\KeySeq'
};

const EDEN_MAP = {
  fastForward: 'Main%20Window\\Toggle%20Framerate%20Limit\\KeySeq',
  pause: 'Main%20Window\\Continue%2FPause%20Emulation\\KeySeq',
  shot: 'Main%20Window\\Capture%20Screenshot\\KeySeq'
};

// ---------- Key format converters ----------

function canonicalToRetroArch(combo) {
  if (!combo) return 'nul';
  // RetroArch hotkeys aceitam uma tecla simples (se houver modificador, usa a tecla principal)
  const last = String(combo).toLowerCase().split('+').pop() || '';
  const map = { escape: 'escape', enter: 'enter', space: 'space', tab: 'tab', backspace: 'backspace', plus: 'add', minus: 'subtract' };
  return map[last] || last || 'nul';
}

function retroArchToCanonical(raw) {
  const s = String(raw || '').trim().replace(/^"(.*)"$/, '$1').trim().toLowerCase();
  if (!s || s === 'nul' || s === 'null') return '';
  const map = { add: 'plus', subtract: 'minus', return: 'enter' };
  return map[s] || s;
}

function qtPartToCanonical(part) {
  const s = String(part || '').trim().replace(/^Keyboard\//i, '').toLowerCase();
  if (!s) return '';
  if (s === 'control' || s === 'ctrl') return 'ctrl';
  if (s === 'shift') return 'shift';
  if (s === 'alt') return 'alt';
  if (s === 'return') return 'enter';
  if (s === 'esc') return 'escape';
  if (s === 'pgup') return 'pageup';
  if (s === 'pgdown') return 'pagedown';
  return s;
}

function canonicalPartToQt(part) {
  const p = String(part || '').toLowerCase();
  if (p === 'ctrl') return 'Control';
  if (p === 'shift') return 'Shift';
  if (p === 'alt') return 'Alt';
  if (p === 'space') return 'Space';
  if (p === 'tab') return 'Tab';
  if (p === 'enter') return 'Return';
  if (p === 'escape') return 'Escape';
  if (p === 'backspace') return 'Backspace';
  if (p === 'insert') return 'Insert';
  if (p === 'delete') return 'Delete';
  if (p === 'home') return 'Home';
  if (p === 'end') return 'End';
  if (p === 'pageup') return 'PageUp';
  if (p === 'pagedown') return 'PageDown';
  if (p === 'up') return 'Up';
  if (p === 'down') return 'Down';
  if (p === 'left') return 'Left';
  if (p === 'right') return 'Right';
  if (p === 'plus') return 'Plus';
  if (p === 'minus') return 'Minus';
  return p.toUpperCase();
}

function canonicalToKeyboardSlash(combo) {
  if (!combo) return '';
  return String(combo).toLowerCase().split('+').filter(Boolean)
    .map(p => 'Keyboard/' + canonicalPartToQt(p))
    .join('&');
}

function keyboardSlashToCanonical(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Aceita múltiplos bindings separados por vírgula; pega o primeiro de teclado
  const first = s.split(',').map(x => x.trim()).find(x => /^Keyboard\//i.test(x)) || '';
  if (!first) return '';
  return first.split('&').map(qtPartToCanonical).filter(Boolean).join('+');
}

function canonicalToDolphin(combo) {
  if (!combo) return '';
  return String(combo).toLowerCase().split('+').filter(Boolean)
    .map(p => {
      const m = { ctrl: 'LCONTROL', shift: 'LSHIFT', alt: 'LMENU', space: 'SPACE', tab: 'TAB', enter: 'RETURN', escape: 'ESCAPE' };
      return '`' + (m[p] || p.toUpperCase()) + '`';
    })
    .join(' & ');
}

function dolphinToCanonical(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const parts = s.split('&').map(x => x.replace(/`/g, '').trim().toLowerCase()).filter(Boolean);
  const map = { lcontrol: 'ctrl', rcontrol: 'ctrl', ctrl: 'ctrl', lshift: 'shift', rshift: 'shift', shift: 'shift', lmenu: 'alt', rmenu: 'alt', alt: 'alt', return: 'enter' };
  const mapped = parts.map(p => map[p] || p).filter(p => /^[a-z0-9]+$/.test(p));
  return mapped.join('+');
}

function canonicalToQtSeq(combo) {
  if (!combo) return '';
  return String(combo).toLowerCase().split('+').filter(Boolean)
    .map(p => (p === 'ctrl' ? 'Ctrl' : canonicalPartToQt(p)))
    .join('+');
}

function qtSeqToCanonical(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.split('+').map(p => qtPartToCanonical(p)).filter(Boolean).join('+');
}

// ---------- INI / CFG helpers ----------

function parseIniSection(text, sectionName) {
  const out = {};
  const lines = String(text || '').split(/\r?\n/);
  let inSec = false;
  const target = `[${sectionName}]`.toLowerCase();
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith(';')) continue;
    if (t.startsWith('[') && t.endsWith(']')) {
      inSec = t.toLowerCase() === target;
      continue;
    }
    if (!inSec) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim();
    out[k] = v;
  }
  return out;
}

function updateIniSection(text, sectionName, updates) {
  const eol = String(text || '').includes('\r\n') ? '\r\n' : '\n';
  const lines = String(text || '').split(/\r?\n/);
  const target = `[${sectionName}]`.toLowerCase();
  const remaining = new Map(Object.entries(updates));
  let inSec = false;
  let foundSec = false;
  let insertAt = -1;

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t.startsWith('[') && t.endsWith(']')) {
      if (inSec && insertAt < 0) insertAt = i;
      inSec = t.toLowerCase() === target;
      if (inSec) foundSec = true;
      continue;
    }
    if (!inSec || !t || t.startsWith('#') || t.startsWith(';')) continue;
    const eq = lines[i].indexOf('=');
    if (eq < 0) continue;
    const k = lines[i].slice(0, eq).trim();
    if (remaining.has(k)) {
      const val = remaining.get(k);
      lines[i] = `${k} = ${val}`;
      remaining.delete(k);
    }
  }

  if (remaining.size > 0) {
    const added = [...remaining.entries()].map(([k, v]) => `${k} = ${v}`);
    if (foundSec) {
      const idx = insertAt >= 0 ? insertAt : lines.length;
      lines.splice(idx, 0, ...added);
    } else {
      if (lines.length && lines[lines.length - 1].trim() !== '') lines.push('');
      lines.push(`[${sectionName}]`, ...added);
    }
  }
  return lines.join(eol);
}

function parseRetroArchCfg(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    out[k] = v;
  }
  return out;
}

function updateRetroArchCfg(text, updates) {
  const eol = String(text || '').includes('\r\n') ? '\r\n' : '\n';
  const lines = String(text || '').split(/\r?\n/);
  const remaining = new Map(Object.entries(updates));
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t || t.startsWith('#')) continue;
    const eq = lines[i].indexOf('=');
    if (eq < 0) continue;
    const k = lines[i].slice(0, eq).trim();
    if (remaining.has(k)) {
      lines[i] = `${k} = "${remaining.get(k)}"`;
      remaining.delete(k);
    }
  }
  for (const [k, v] of remaining.entries()) {
    lines.push(`${k} = "${v}"`);
  }
  return lines.join(eol);
}

// ---------- Emulator config file discovery ----------

function collectExeDirs(cfg, emuId) {
  const dirs = [];
  const systems = (cfg && cfg.systems) || {};
  const patterns = {
    retroarch: /retroarch/i,
    pcsx2: /pcsx2/i,
    dolphin: /dolphin/i,
    duckstation: /duckstation/i,
    azahar: /azahar|citra|lime3ds/i,
    eden: /eden|yuzu|suyu|sudachi/i
  };
  const re = patterns[emuId];
  if (!re) return dirs;
  for (const sys of Object.values(systems)) {
    const exe = sys && (sys.emulator || sys.exe || sys.emuPath);
    if (typeof exe === 'string' && exe.trim() && re.test(exe)) {
      const dir = path.dirname(exe.trim());
      if (dir && !dirs.includes(dir)) dirs.push(dir);
    }
  }
  return dirs;
}

function candidateConfigPaths(emuId, cfg, envOverride) {
  if (envOverride && envOverride[emuId]) return [envOverride[emuId]];
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const docs = path.join(home, 'Documents');
  const oneDriveDocs = path.join(home, 'OneDrive', 'Documents');
  const exeDirs = collectExeDirs(cfg, emuId);
  const out = [];

  if (emuId === 'retroarch') {
    for (const d of exeDirs) out.push(path.join(d, 'retroarch.cfg'));
    out.push(path.join(appData, 'RetroArch', 'retroarch.cfg'));
  } else if (emuId === 'pcsx2') {
    for (const d of exeDirs) out.push(path.join(d, 'inis', 'PCSX2.ini'));
    out.push(path.join(docs, 'PCSX2', 'inis', 'PCSX2.ini'));
    out.push(path.join(oneDriveDocs, 'PCSX2', 'inis', 'PCSX2.ini'));
    out.push(path.join(appData, 'PCSX2', 'inis', 'PCSX2.ini'));
  } else if (emuId === 'duckstation') {
    for (const d of exeDirs) out.push(path.join(d, 'settings.ini'));
    out.push(path.join(docs, 'DuckStation', 'settings.ini'));
    out.push(path.join(oneDriveDocs, 'DuckStation', 'settings.ini'));
    out.push(path.join(appData, 'DuckStation', 'settings.ini'));
  } else if (emuId === 'dolphin') {
    for (const d of exeDirs) out.push(path.join(d, 'User', 'Config', 'Hotkeys.ini'));
    out.push(path.join(docs, 'Dolphin Emulator', 'Config', 'Hotkeys.ini'));
    out.push(path.join(oneDriveDocs, 'Dolphin Emulator', 'Config', 'Hotkeys.ini'));
    out.push(path.join(appData, 'Dolphin Emulator', 'Config', 'Hotkeys.ini'));
  } else if (emuId === 'azahar') {
    for (const d of exeDirs) out.push(path.join(d, 'user', 'config', 'qt-config.ini'));
    out.push(path.join(appData, 'Azahar', 'config', 'qt-config.ini'));
    out.push(path.join(appData, 'Citra', 'config', 'qt-config.ini'));
  } else if (emuId === 'eden') {
    for (const d of exeDirs) out.push(path.join(d, 'user', 'config', 'qt-config.ini'));
    out.push(path.join(appData, 'eden', 'config', 'qt-config.ini'));
    out.push(path.join(appData, 'yuzu', 'config', 'qt-config.ini'));
  }
  return out;
}

const ADAPTERS = {
  retroarch: {
    map: RETROARCH_MAP,
    read(text) {
      const kv = parseRetroArchCfg(text);
      const out = {};
      for (const [act, key] of Object.entries(RETROARCH_MAP)) {
        if (key in kv) out[act] = retroArchToCanonical(kv[key]);
      }
      return out;
    },
    write(text, hotkeys) {
      const updates = {};
      for (const [act, key] of Object.entries(RETROARCH_MAP)) {
        if (act in hotkeys) updates[key] = canonicalToRetroArch(hotkeys[act]);
      }
      return updateRetroArchCfg(text, updates);
    }
  },
  pcsx2: {
    map: PCSX2_MAP,
    read(text) {
      const kv = parseIniSection(text, 'Hotkeys');
      const out = {};
      for (const [act, key] of Object.entries(PCSX2_MAP)) {
        if (key in kv) out[act] = keyboardSlashToCanonical(kv[key]);
      }
      return out;
    },
    write(text, hotkeys) {
      const updates = {};
      for (const [act, key] of Object.entries(PCSX2_MAP)) {
        if (act in hotkeys) updates[key] = canonicalToKeyboardSlash(hotkeys[act]);
      }
      return updateIniSection(text, 'Hotkeys', updates);
    }
  },
  duckstation: {
    map: DUCKSTATION_MAP,
    read(text) {
      const kv = parseIniSection(text, 'Hotkeys');
      const out = {};
      for (const [act, key] of Object.entries(DUCKSTATION_MAP)) {
        if (key in kv) out[act] = keyboardSlashToCanonical(kv[key]);
      }
      return out;
    },
    write(text, hotkeys) {
      const updates = {};
      for (const [act, key] of Object.entries(DUCKSTATION_MAP)) {
        if (act in hotkeys) updates[key] = canonicalToKeyboardSlash(hotkeys[act]);
      }
      return updateIniSection(text, 'Hotkeys', updates);
    }
  },
  dolphin: {
    map: DOLPHIN_MAP,
    read(text) {
      const kv = parseIniSection(text, 'Hotkeys');
      const out = {};
      for (const [act, key] of Object.entries(DOLPHIN_MAP)) {
        if (key in kv) out[act] = dolphinToCanonical(kv[key]);
      }
      return out;
    },
    write(text, hotkeys) {
      const updates = {};
      for (const [act, key] of Object.entries(DOLPHIN_MAP)) {
        if (act in hotkeys) updates[key] = canonicalToDolphin(hotkeys[act]);
      }
      return updateIniSection(text, 'Hotkeys', updates);
    }
  },
  azahar: {
    map: AZAHAR_MAP,
    read(text) {
      const kv = parseIniSection(text, 'Shortcuts');
      const out = {};
      for (const [act, key] of Object.entries(AZAHAR_MAP)) {
        if (key in kv) out[act] = qtSeqToCanonical(kv[key]);
      }
      return out;
    },
    write(text, hotkeys) {
      const updates = {};
      for (const [act, key] of Object.entries(AZAHAR_MAP)) {
        if (act in hotkeys) updates[key] = canonicalToQtSeq(hotkeys[act]);
      }
      return updateIniSection(text, 'Shortcuts', updates);
    }
  },
  eden: {
    map: EDEN_MAP,
    read(text) {
      const kv = parseIniSection(text, 'Shortcuts');
      const out = {};
      for (const [act, key] of Object.entries(EDEN_MAP)) {
        if (key in kv) out[act] = qtSeqToCanonical(kv[key]);
      }
      return out;
    },
    write(text, hotkeys) {
      const updates = {};
      for (const [act, key] of Object.entries(EDEN_MAP)) {
        if (act in hotkeys) updates[key] = canonicalToQtSeq(hotkeys[act]);
      }
      return updateIniSection(text, 'Shortcuts', updates);
    }
  }
};

function findConfigFile(emuId, cfg, pathOverrides) {
  if (!ADAPTERS[emuId]) return null;
  const candidates = candidateConfigPaths(emuId, cfg, pathOverrides);
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch (e) { /* skip unreadable candidate */ }
  }
  return null;
}

function readEmulatorHotkeys(emuId, cfg, pathOverrides) {
  const adapter = ADAPTERS[emuId];
  if (!adapter) {
    return { supported: false, found: false, configPath: '', fileName: '', values: {} };
  }
  const configPath = findConfigFile(emuId, cfg, pathOverrides);
  if (!configPath) {
    return { supported: true, found: false, configPath: '', fileName: '', values: {} };
  }
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const values = adapter.read(raw);
    return {
      supported: true,
      found: true,
      configPath,
      fileName: path.basename(configPath),
      values
    };
  } catch (e) {
    return { supported: true, found: false, configPath, fileName: path.basename(configPath), values: {}, error: e.message };
  }
}

async function writeEmulatorHotkeys(emuId, hotkeys, cfg, pathOverrides) {
  const adapter = ADAPTERS[emuId];
  if (!adapter) return { synced: false, reason: 'unsupported' };
  const configPath = findConfigFile(emuId, cfg, pathOverrides);
  if (!configPath) return { synced: false, reason: 'not-found' };
  try {
    const raw = await fsp.readFile(configPath, 'utf8');
    const bakPath = configPath + '.orbitals.bak';
    if (!fs.existsSync(bakPath)) {
      await fsp.writeFile(bakPath, raw, 'utf8');
    }
    const next = adapter.write(raw, hotkeys);
    const tmp = configPath + '.orbitals.tmp';
    await fsp.writeFile(tmp, next, 'utf8');
    await fsp.rename(tmp, configPath);
    return { synced: true, configPath, fileName: path.basename(configPath) };
  } catch (e) {
    return { synced: false, reason: 'error', error: e.message };
  }
}

const EXTRA_EXE_PATTERNS = {
  n64: [/project64/i, /mupen64/i, /simple64/i, /rmg/i, /ares/i],
  ps4: [/shadps4/i],
  sw2: [/lichii/i, /eden/i, /ryujinx/i, /citron/i]
};

function matchesExeName(exePath, exeNames, sysId) {
  if (!exePath) return false;
  const base = path.basename(exePath).toLowerCase();
  if (/retroarch/.test(base)) return true;
  if (sysId && EXTRA_EXE_PATTERNS[sysId] && EXTRA_EXE_PATTERNS[sysId].some(re => re.test(base))) return true;
  if (!Array.isArray(exeNames) || !exeNames.length) return base.endsWith('.exe');
  for (const pat of exeNames) {
    if (typeof pat !== 'string') continue;
    if (pat.startsWith('re:')) {
      try { if (new RegExp(pat.slice(3), 'i').test(base)) return true; } catch (e) { /* invalid regex */ }
    } else if (base === pat.toLowerCase()) {
      return true;
    }
  }
  return false;
}

function inferEmuKind(sysId, exePath, emuName) {
  const exe = String(exePath || '').trim().toLowerCase();
  const exeBase = exe ? path.basename(exe) : '';
  // Quando há um executável configurado, identifica pelo executável real primeiro (evita que Project64 vire retroarch).
  if (exeBase) {
    if (/retroarch/.test(exeBase)) return 'retroarch';
    if (/pcsx2/.test(exeBase)) return 'pcsx2';
    if (/dolphin/.test(exeBase)) return 'dolphin';
    if (/ppsspp/.test(exeBase)) return 'ppsspp';
    if (/duckstation/.test(exeBase)) return 'duckstation';
    if (/azahar|citra|lime3ds/.test(exeBase)) return 'azahar';
    if (/eden|yuzu|suyu|sudachi/.test(exeBase)) return 'eden'; // o Ryujinx não: Atualizar poria o Eden na pasta dele
    if (/cemu/.test(exeBase)) return 'cemu';
    if (/rpcs3/.test(exeBase)) return 'rpcs3';
    return '';
  }
  const s = String(emuName || '').toLowerCase();
  if (/retroarch/.test(s)) return 'retroarch';
  if (/pcsx2/.test(s) || sysId === 'ps2') return 'pcsx2';
  if (/dolphin/.test(s) || sysId === 'gc' || sysId === 'wii') return 'dolphin';
  if (/ppsspp/.test(s) || sysId === 'psp') return 'ppsspp';
  if (/duckstation/.test(s) || sysId === 'psx' || sysId === 'ps1') return 'duckstation';
  if (/azahar|citra|lime3ds/.test(s) || sysId === 'n3ds') return 'azahar';
  if (/eden|yuzu|suyu|sudachi|ryujinx/.test(s) || sysId === 'sw') return 'eden';
  if (/cemu/.test(s) || sysId === 'wiiu') return 'cemu';
  if (/rpcs3/.test(s) || sysId === 'ps3') return 'rpcs3';
  return '';
}

function inferVersionFromPath(exePath) {
  if (!exePath) return '';
  const dirName = path.basename(path.dirname(String(exePath)));
  const semver = dirName.match(/v?(\d+\.\d+(?:\.\d+)?)/i);
  if (semver) return 'v' + semver[1];
  const dateVer = dirName.match(/(20\d{2}-\d{2}-\d{2}|20\d{6})/);
  if (dateVer) return dateVer[1];
  return '';
}

function countValidRomsQuick(dirPath, extensions, maxDepth = 2, maxItems = 250) {
  const extSet = new Set((extensions || []).map(x => '.' + String(x).replace(/^\./, '').toLowerCase()));
  let count = 0;
  let visited = 0;
  function walk(dir, depth) {
    if (visited >= maxItems) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const ent of entries) {
      if (visited >= maxItems) return;
      visited += 1;
      if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!extSet.size || extSet.has(ext)) count += 1;
      } else if (ent.isDirectory() && depth < maxDepth) {
        walk(path.join(dir, ent.name), depth + 1);
      }
    }
  }
  walk(dirPath, 0);
  return count;
}

function validateSystems(cfg, consolesList, pathOverrides) {
  const out = {};
  const systems = (cfg && cfg.systems) || {};
  const list = Array.isArray(consolesList) ? consolesList : [];
  const byId = new Map(list.filter(c => c && c.id).map(c => [c.id, c]));
  const ids = new Set([...byId.keys(), ...Object.keys(systems)]);

  for (const id of ids) {
    const def = byId.get(id) || { id, extensions: [], exeNames: [], emulatorName: '' };
    const sc = systems[id] || {};
    const exe = typeof sc.emulator === 'string' ? sc.emulator.trim() : '';
    const emuKind = inferEmuKind(id, exe, def.emulatorName);
    const syncInfo = emuKind ? readEmulatorHotkeys(emuKind, cfg, pathOverrides) : { found: false, fileName: '' };

    // 1. Validação do emulador
    let emuStatus = 'auto';
    let emuMsg = def.emulatorName ? `${def.emulatorName} (automático)` : 'Automático';
    if (exe) {
      let exists = false;
      try { exists = fs.existsSync(exe) && fs.statSync(exe).isFile(); } catch (e) { exists = false; }
      if (!exists) {
        emuStatus = 'missing';
        emuMsg = 'Executável não encontrado';
      } else if (!matchesExeName(exe, def.exeNames, id)) {
        emuStatus = 'warn';
        emuMsg = 'Arquivo incomum para este console';
      } else {
        emuStatus = 'ok';
        emuMsg = syncInfo.found ? `Válido · sync (${syncInfo.fileName})` : 'Emulador válido';
      }
    } else if (syncInfo.found) {
      emuStatus = 'ok';
      emuMsg = `Detectado · sync (${syncInfo.fileName})`;
    }

    // 2. Validação da pasta de jogos (ROMs)
    const romDirs = Array.isArray(sc.romDirs) ? sc.romDirs.filter(d => typeof d === 'string' && d.trim()) : [];
    let romStatus = 'unset';
    let romMsg = 'Pasta não definida';
    let romCount = 0;
    if (romDirs.length) {
      let existingDirs = 0;
      for (const d of romDirs) {
        try {
          if (fs.existsSync(d) && fs.statSync(d).isDirectory()) {
            existingDirs += 1;
            romCount += countValidRomsQuick(d, def.extensions);
          }
        } catch (e) { /* unreadable dir */ }
      }
      if (existingDirs === 0) {
        romStatus = 'missing';
        romMsg = 'Pasta não encontrada';
      } else if (romCount === 0) {
        romStatus = 'empty';
        romMsg = 'Pasta sem jogos compatíveis';
      } else {
        romStatus = 'ok';
        romMsg = romCount === 1 ? 'Válida · 1 jogo' : `Válida · ${romCount} jogos`;
      }
    }

    const { readMetaVersion, sourceById } = require('./emu-download');
    const metaVersion = exe ? (readMetaVersion(exe) || inferVersionFromPath(exe)) : '';
    const canAutoUpdate = !!(emuKind && sourceById(emuKind));
    out[id] = {
      emuKind,
      emuStatus,
      emuMsg,
      emuVersion: metaVersion,
      canAutoUpdate,
      synced: !!syncInfo.found,
      syncFile: syncInfo.fileName || '',
      romStatus,
      romMsg,
      romCount
    };
  }
  return out;
}

module.exports = {
  ADAPTERS,
  findConfigFile,
  readEmulatorHotkeys,
  writeEmulatorHotkeys,
  validateSystems
};
