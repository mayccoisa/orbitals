'use strict';
// [FORK] Wii remote gate (docs/PERF-PARADO-PLAN.md, D2).
// The upstream Wii remote helper (main/wiimote.js + wiimote.cs) is a PowerShell that looks for a remote every
// 2 s forever: ~20% of a CPU core all the time, games included, on PCs that never had one. It now only starts
// once Windows has seen a Wii remote (a DolphinBar slot or the RVL-CNT-01 ids the helper uses: 057E:0306/0330).
// Windows keeps every device it ever enumerated under HKLM\SYSTEM\CurrentControlSet\Enum, so that is the
// "remember it" too. No device yet: look again every minute (reg.exe, ~10 ms, async), and start the helper on
// the first sighting.

const { execFile } = require('child_process');

const ENUM_KEYS = ['HKLM\\SYSTEM\\CurrentControlSet\\Enum\\HID', 'HKLM\\SYSTEM\\CurrentControlSet\\Enum\\USB'];
const WIIMOTE_RE = /VID_057E&PID_03(06|30)/i; // not 0337: that one is the GameCube controller adapter
const RECHECK_MS = 60000;

function createWiimoteGate({ log = () => {}, platform = process.platform, execFileFn = execFile,
  recheckMs = RECHECK_MS, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout } = {}) {
  let state = 'unknown';           // unknown | absent | present
  let waiting = null;              // the upstream start to run on the first sighting
  let inflight = null, timer = null, disposed = false;

  function queryKey(key) {
    return new Promise(resolve => {
      try {
        // exit code 1 when nothing matches (an error for execFile): the output is what counts
        execFileFn('reg.exe', ['query', key, '/k', '/f', 'VID_057E'], { windowsHide: true, timeout: 5000 },
          (err, stdout) => resolve(WIIMOTE_RE.test(String(stdout || ''))));
      } catch (e) { log('[fork:wiimote-gate] reg query failed:', e.message); resolve(false); }
    });
  }

  function check() {
    if (inflight || disposed) return inflight;
    inflight = Promise.all(ENUM_KEYS.map(queryKey)).then(found => {
      inflight = null;
      if (disposed) return state;
      const seen = found.some(Boolean);
      if (seen && state !== 'present') {
        state = 'present';
        log('[fork:wiimote-gate] a Wii remote was seen on this PC: the Wii remote helper may run');
        const start = waiting; waiting = null;
        if (start) { try { start(); } catch (e) { log('[fork:wiimote-gate] helper start failed:', e.message); } }
      } else if (!seen) {
        if (state === 'unknown') log('[fork:wiimote-gate] no Wii remote ever seen: helper stays off, checking every', Math.round(recheckMs / 1000), 's');
        state = 'absent';
        schedule();
      }
      return state;
    });
    return inflight;
  }

  function schedule() {
    if (disposed || timer) return;
    timer = setTimeoutFn(() => { timer = null; check(); }, recheckMs);
    if (timer && timer.unref) timer.unref();
  }

  // Called by the upstream wmStart(): true = do not start now (the gate starts it later, by itself).
  function shouldWait(start) {
    if (platform !== 'win32' || state === 'present') return false;
    waiting = typeof start === 'function' ? start : null;
    if (state === 'unknown') check();
    return true;
  }

  function dispose() { disposed = true; waiting = null; if (timer) { clearTimeoutFn(timer); timer = null; } }

  return { shouldWait, check, dispose, getState: () => state };
}

module.exports = { createWiimoteGate, WIIMOTE_RE };
