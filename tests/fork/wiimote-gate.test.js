'use strict';
// [FORK] wiimote-gate.js: the Wii remote helper waits until Windows has seen a remote.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createWiimoteGate, WIIMOTE_RE } = require('../../main/fork/wiimote-gate');

const flush = () => new Promise(r => setImmediate(r));
function fakeReg(outputs) { // outputs: function(key) -> stdout
  const calls = [];
  const fn = (cmd, args, opts, cb) => { calls.push({ cmd, key: args[1] }); const out = outputs(args[1]); setImmediate(() => cb(out ? null : Object.assign(new Error('exit 1'), { code: 1 }), out || '')); };
  return { fn, calls };
}
function fakeTimers() {
  const t = { pending: [] };
  t.set = (fn, ms) => { const h = { fn, ms, unref() {} }; t.pending.push(h); return h; };
  t.clear = h => { t.pending = t.pending.filter(x => x !== h); };
  t.fire = () => { const p = t.pending; t.pending = []; for (const h of p) h.fn(); };
  return t;
}

test('the ids: Wii remote yes, GameCube adapter no', () => {
  assert.ok(WIIMOTE_RE.test('HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\HID\\VID_057E&PID_0306&MI_00'));
  assert.ok(WIIMOTE_RE.test('...\\USB\\VID_057E&PID_0330'));
  assert.ok(!WIIMOTE_RE.test('...\\USB\\VID_057E&PID_0337'));
});

test('never seen: the helper waits, reg.exe is asked again every minute, and the first sighting starts it once', async () => {
  let seen = false;
  const reg = fakeReg(key => (seen && key.endsWith('HID') ? 'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Enum\\HID\\VID_057E&PID_0306&MI_00\r\n' : ''));
  const timers = fakeTimers();
  const gate = createWiimoteGate({ platform: 'win32', execFileFn: reg.fn, setTimeoutFn: timers.set, clearTimeoutFn: timers.clear });
  let starts = 0;
  assert.equal(gate.shouldWait(() => starts++), true);
  await flush(); await flush();
  assert.equal(gate.getState(), 'absent');
  assert.equal(reg.calls.length, 2);                 // Enum\HID and Enum\USB
  assert.equal(timers.pending.length, 1);
  assert.equal(timers.pending[0].ms, 60000);
  timers.fire(); await flush(); await flush();       // a minute later: still nothing
  assert.equal(starts, 0);
  seen = true;                                       // a DolphinBar gets plugged in
  timers.fire(); await flush(); await flush();
  assert.equal(gate.getState(), 'present');
  assert.equal(starts, 1);
  assert.equal(timers.pending.length, 0);            // no more checks
  assert.equal(gate.shouldWait(() => starts++), false); // and from now on the upstream starts it right away
  gate.dispose();
});

test('a remote seen before: the first wmStart waits only for the ~10 ms query, then starts', async () => {
  const reg = fakeReg(key => (key.endsWith('USB') ? 'x\\VID_057E&PID_0330\r\n' : ''));
  const gate = createWiimoteGate({ platform: 'win32', execFileFn: reg.fn, setTimeoutFn: fakeTimers().set });
  let starts = 0;
  assert.equal(gate.shouldWait(() => starts++), true);
  await flush(); await flush();
  assert.equal(starts, 1);
  gate.dispose();
});

test('not Windows: never in the way; a throwing reg.exe counts as "not seen"; dispose stops the rechecks', async () => {
  assert.equal(createWiimoteGate({ platform: 'linux' }).shouldWait(() => {}), false);
  const timers = fakeTimers();
  const gate = createWiimoteGate({ platform: 'win32', execFileFn: () => { throw new Error('ENOENT reg.exe'); }, setTimeoutFn: timers.set, clearTimeoutFn: timers.clear, log: () => {} });
  assert.equal(gate.shouldWait(() => {}), true);
  await flush();
  assert.equal(gate.getState(), 'absent');
  assert.equal(timers.pending.length, 1);
  gate.dispose();
  assert.equal(timers.pending.length, 0);
});
