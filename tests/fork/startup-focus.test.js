'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const ROOT = path.resolve(__dirname, '..', '..');
const { createStartupFocusGuard, hwndString } = require(path.join(ROOT, 'main/fork/startup-focus.js'));

function fakeWin({ focused = false } = {}) {
  const w = new EventEmitter();
  const buf = Buffer.alloc(8); buf.writeBigUInt64LE(4242n);
  Object.assign(w, {
    _focused: focused, _top: false, pageFocus: 0, focusCalls: 0,
    isDestroyed: () => false, isVisible: () => true, isMinimized: () => false,
    isFocused: () => w._focused, focus() { w.focusCalls++; }, moveTop() {},
    setAlwaysOnTop(v) { w._top = !!v; }, getNativeWindowHandle: () => buf,
    webContents: { isDestroyed: () => false, focus() { w.pageFocus++; } }
  });
  return w;
}
function fakePad(running = true) {
  return { calls: [], safe: [], isRunning: () => running,
    focusWindow(h) { this.calls.push(h); return true; },
    focusWindowIf(h, procs) { this.safe.push({ h, procs }); return true; } };
}

test('startup-focus: hwndString reads the native handle', () => {
  assert.equal(hwndString(fakeWin()), '4242');
  assert.equal(hwndString(null), '');
});

test('startup-focus: already-focused window just focuses the page, no OS handoff', () => {
  const w = fakeWin({ focused: true }), pad = fakePad();
  const g = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32' });
  assert.equal(g.onWindowShown(w), true);
  assert.ok(w.pageFocus >= 1);
  assert.equal(pad.calls.length, 0);
  assert.equal(w._top, false);
  g.dispose();
});

test('startup-focus: unfocused window asks padwatch for handoff, starts it, and releases alwaysOnTop on focus', () => {
  const w = fakeWin(), pad = fakePad(false); let ensured = 0;
  const g = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32', ensurePadwatch: () => { ensured++; } });
  assert.equal(g.onWindowShown(w), false);
  assert.deepEqual(pad.calls, ['4242']);
  assert.equal(ensured, 1);
  assert.equal(w._top, true, 'temporarily on top');
  w._focused = true; w.emit('focus');
  assert.equal(w._top, false, 'released once focused');
  assert.equal(g._state().initialAcquired, true);
  g.dispose();
});

test('startup-focus: no focus attempts while a game runs or the Guide is open', () => {
  const w = fakeWin(), pad = fakePad();
  const g1 = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32', isGameRunning: () => true });
  assert.equal(g1.onWindowShown(w), false);
  assert.equal(g1.onPadsChanged(1, 0), false);
  const g2 = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32', isGuideOpen: () => true });
  assert.equal(g2.guardBackgroundLaunch({ tag: 't' }), false);
  assert.equal(pad.calls.length + pad.safe.length, 0);
  assert.equal(w.focusCalls, 0);
  g1.dispose(); g2.dispose();
});

test('startup-focus: background launch guard reclaims focus safely on blur', async () => {
  const w = fakeWin({ focused: true }), pad = fakePad();
  const g = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32', getFocusedWindow: () => null });
  g.onWindowShown(w);
  assert.equal(g.guardBackgroundLaunch({ tag: 'pear', procNames: ['Pear Desktop'], durationMs: 3000 }), true);
  w._focused = false; w.emit('blur');
  await new Promise(r => setTimeout(r, 180));
  assert.equal(pad.safe.length, 1);
  assert.equal(pad.safe[0].h, '4242');
  assert.ok(pad.safe[0].procs.includes('pear desktop'));
  g.dispose();
});

test('startup-focus: blur to another Orbitals window (trailer/guide) is not reclaimed', async () => {
  const w = fakeWin({ focused: true }), pad = fakePad(), other = fakeWin();
  const g = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32', getFocusedWindow: () => other });
  g.onWindowShown(w);
  g.guardBackgroundLaunch({ tag: 'pear', durationMs: 3000 });
  w._focused = false; w.emit('blur');
  await new Promise(r => setTimeout(r, 180));
  assert.equal(pad.safe.length, 0);
  g.dispose();
});

test('startup-focus: did-finish-load focuses the page of a focused window', () => {
  const w = fakeWin({ focused: true });
  const g = createStartupFocusGuard({ getWin: () => w, padwatch: fakePad(), platform: 'win32' });
  assert.equal(g.onDidFinishLoad(w), true);
  assert.ok(w.pageFocus >= 1);
  g.dispose();
});

test('startup-focus: turning on a controller while window is unfocused reclaims OS focus (D2)', () => {
  let t = 10000;
  const w = fakeWin({ focused: false }), pad = fakePad(true);
  const g = createStartupFocusGuard({ getWin: () => w, padwatch: pad, platform: 'win32', now: () => t });
  // No new pad added (disconnect or unchanged) -> no-op
  assert.equal(g.onPadsChanged(0, 1), false);
  assert.equal(pad.calls.length, 0);
  // New pad connects (0 -> 1) -> requests OS foreground handoff
  assert.equal(g.onPadsChanged(1, 0), true);
  assert.deepEqual(pad.calls, ['4242']);
  // Cooldown prevents rapid flapping within 1200ms
  t += 300;
  assert.equal(g.onPadsChanged(3, 1), false);
  assert.equal(pad.calls.length, 1);
  // After cooldown, another pad wake works
  t += 1500;
  assert.equal(g.onPadsChanged(7, 3), true);
  assert.equal(pad.calls.length, 2);
  g.dispose();
});
