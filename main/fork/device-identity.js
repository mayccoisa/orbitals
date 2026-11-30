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

function cleanRecord(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    deviceId: cleanDeviceId(r.deviceId),
    name: String(r.name || '').trim().slice(0, 80),
    kind: KINDS.includes(r.kind) ? r.kind : '',
    siteDeviceId: String(r.siteDeviceId || '').trim().slice(0, 128),
    createdAt: String(r.createdAt || '').slice(0, 40)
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
      name: r.name || hubName || os.hostname(),
      kind: r.kind || '',
      linked: !!(r.siteDeviceId || hubName)
    };
  }

  function isLocal(session) {
    if (!session) return false;
    const id = session.deviceId;
    return !id || id === deviceId();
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

  return { load, deviceId, get, isLocal, ensureKind, flush: () => writing };
}

module.exports = { createDeviceIdentity, cleanDeviceId, KINDS };
