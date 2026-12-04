'use strict';
// [FORK] Identity of this device (main/fork/device-identity.js) · DISPOSITIVOS-PLAN, slice 1.
// Every session is stamped with a local deviceId created once and kept in <dataDir>/device.json. The official name and
// kind come from the Hub registration (D1): until the login exists (slice 4), the name is the one the Hub returns on
// push (hub-config.json deviceName) or the machine name, and the kind is the measured suggestion.
// A session without deviceId belongs to this device (D2): read that way, the sessions file is never rewritten.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const KINDS = ['desktop', 'laptop', 'handheld'];
const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

function cleanDeviceId(v) {
  const s = String(v == null ? '' : v).trim();
  return ID_RE.test(s) ? s : '';
}

// Other devices of the account (name and kind), filled by the cloud sync (slice 6) or by the test seed.
function cleanKnown(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw).slice(0, 32)) {
    const key = cleanDeviceId(id);
    if (!key || !v || typeof v !== 'object') continue;
    out[key] = { name: String(v.name || '').trim().slice(0, 80), kind: KINDS.includes(v.kind) ? v.kind : '' };
  }
  return out;
}

function cleanRecord(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    deviceId: cleanDeviceId(r.deviceId),
    name: String(r.name || '').trim().slice(0, 80),
    kind: KINDS.includes(r.kind) ? r.kind : '',
    siteDeviceId: String(r.siteDeviceId || '').trim().slice(0, 128),
    createdAt: String(r.createdAt || '').slice(0, 40),
    known: cleanKnown(r.known)
  };
}

function createDeviceIdentity({
  dataDir,
  getHubDeviceName = () => '',
  probe = null, // async () => ({ tipoSugerido }) — hub-sync's probeHardwareSpecs
  log = () => {}
} = {}) {
  const file = path.join(dataDir, 'device.json');
  let rec = null;
  let writing = Promise.resolve();
  let probing = null;

  function persist() {
    const snapshot = JSON.stringify(rec, null, 2);
    writing = writing.then(async () => {
      const tmp = `${file}.${process.pid}.tmp`;
      try {
        await fsp.mkdir(path.dirname(file), { recursive: true });
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, file);
      } catch (e) {
        log('[fork:device] save failed:', e.message);
      }
    });
    return writing;
  }

  // Small file read once at start-up (the allowed exception to the no-sync-I/O rule).
  function load() {
    if (rec) return rec;
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') log('[fork:device] device.json unreadable, creating a new identity:', e.message);
    }
    rec = cleanRecord(raw);
    if (!rec.deviceId) {
      rec.deviceId = crypto.randomUUID();
      rec.createdAt = new Date().toISOString();
      persist();
    }
    return rec;
  }

  function deviceId() {
    return load().deviceId;
  }

  function get() {
    const r = load();
    let hubName = '';
    try { hubName = String(getHubDeviceName() || '').trim(); } catch (e) { log('[fork:device] hub name read failed:', e.message); }
    return {
      deviceId: r.deviceId,
      siteDeviceId: r.siteDeviceId || '',
      name: r.name || hubName || os.hostname(),
      kind: r.kind || '',
      linked: !!(r.siteDeviceId || hubName)
    };
  }

  // Updates official identity from the site login (D1). Never changes local deviceId.
  function linkSiteDevice({ siteDeviceId = '', name = '', kind = '' } = {}) {
    const r = load();
    const sid = String(siteDeviceId || '').trim().slice(0, 128);
    const nm = String(name || '').trim().slice(0, 80);
    const kd = KINDS.includes(kind) ? kind : '';
    let changed = false;
    if (sid && r.siteDeviceId !== sid) { r.siteDeviceId = sid; changed = true; }
    if (nm && r.name !== nm) { r.name = nm; changed = true; }
    if (kd && r.kind !== kd) { r.kind = kd; changed = true; }
    if (sid && r.known[sid]) { delete r.known[sid]; changed = true; }
    if (changed) persist();
    return get();
  }

  // Keeps local name/kind synced when Hub push/test returns an updated device name.
  function updateFromHub({ name = '', kind = '' } = {}) {
    const r = load();
    const nm = String(name || '').trim().slice(0, 80);
    const kd = KINDS.includes(kind) ? kind : '';
    let changed = false;
    if (nm && r.name !== nm) { r.name = nm; changed = true; }
    if (kd && r.kind !== kd) { r.kind = kd; changed = true; }
    if (changed) persist();
    return get();
  }

  // Registers other devices returned by cloud pull; returns newly discovered ones.
  function upsertKnown(devices = []) {
    const r = load();
    const added = [];
    let changed = false;
    for (const d of Array.isArray(devices) ? devices : []) {
      if (!d || typeof d !== 'object') continue;
      const key = cleanDeviceId(d.id || d.aparelhoId || d.deviceId);
      if (!key || key === r.deviceId || (r.siteDeviceId && key === r.siteDeviceId)) continue;
      const name = String(d.nome || d.name || '').trim().slice(0, 80);
      const kind = KINDS.includes(d.tipo || d.kind) ? (d.tipo || d.kind) : '';
      const prev = r.known[key];
      if (!prev) {
        if (Object.keys(r.known).length >= 32) continue;
        r.known[key] = { name: name || 'Outro aparelho', kind };
        added.push({ deviceId: key, name: r.known[key].name, kind });
        changed = true;
      } else if ((name && prev.name !== name) || (kind && prev.kind !== kind)) {
        r.known[key] = { name: name || prev.name, kind: kind || prev.kind };
        changed = true;
      }
    }
    if (changed) persist();
    return { added, known: { ...r.known } };
  }

  // Label of any device id: this one, a known one of the account, or a generic name.
  function describe(id) {
    const key = cleanDeviceId(id);
    const r = load();
    if (!key || key === r.deviceId || (r.siteDeviceId && key === r.siteDeviceId)) {
      const me = get();
      return { deviceId: me.deviceId, name: me.name, kind: me.kind, local: true };
    }
    const k = r.known[key];
    return { deviceId: key, name: (k && k.name) || 'Outro aparelho', kind: (k && k.kind) || '', local: false };
  }

  function isLocal(session) {
    if (!session) return false;
    if (session.origin === 'cloud') return false;
    const id = session.deviceId;
    const r = load();
    return !id || id === r.deviceId || (!!r.siteDeviceId && id === r.siteDeviceId);
  }

  // Measures the kind once (PowerShell, up to ~4.5 s): called after the boot, never while a game runs.
  function ensureKind() {
    const r = load();
    if (r.kind || !probe) return Promise.resolve(r.kind);
    if (probing) return probing;
    probing = (async () => {
      try {
        const specs = await probe();
        const kind = specs && KINDS.includes(specs.tipoSugerido) ? specs.tipoSugerido : '';
        if (kind) {
          r.kind = kind;
          await persist();
        }
        return r.kind;
      } catch (e) {
        log('[fork:device] kind probe failed:', e.message);
        return '';
      } finally {
        probing = null;
      }
    })();
    return probing;
  }

  return {
    load,
    deviceId,
    get,
    describe,
    isLocal,
    ensureKind,
    linkSiteDevice,
    updateFromHub,
    upsertKnown,
    flush: () => writing
  };
}

module.exports = { createDeviceIdentity, cleanDeviceId, KINDS };
