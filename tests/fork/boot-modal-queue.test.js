'use strict';
// [FORK] Tests for D5 (uma interação por vez no boot): updater-ui must not stack on top of
// "Quem vai jogar?" or any other active modal, and opens after fk:profile-ready.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const UPDATER_SRC = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'updater', 'updater-ui.js'), 'utf8');

function makeEnv({ theme = 'console', initialTopModal = null } = {}) {
  const winListeners = new Map();
  let topModal = initialTopModal;
  const openCalls = [];
  let updaterStateCb = null;
  let nowMs = 100;
  const timers = [];
  let nextTid = 1;

  const win = {
    FORK_ESC: s => String(s == null ? '' : s),
    FORK_BOOT_PROFILE_READY: false,
    FORK_HUB: {
      getTheme: () => theme,
      ensureInitialFocus: () => {}
    },
    FORK_MODAL: {
      top: () => topModal,
      open: opts => {
        const back = {
          isConnected: true,
          dataset: {},
          innerHTML: opts.html || '',
          querySelector: () => null,
          querySelectorAll: () => [],
          _fkClose: () => {
            back.isConnected = false;
            if (topModal === back) topModal = null;
            if (opts.onClose) opts.onClose();
          }
        };
        topModal = back;
        openCalls.push({ opts, back });
        return back;
      }
    },
    BS_FORK_BRIDGE: {
      getConfig: () => ({ ui: { forkTheme: theme } }),
      isGuideBlocked: () => false,
      playSfx: () => {}
    },
    boxshelf: {
      fork: {
        onUpdaterState: cb => { updaterStateCb = cb; },
        updaterConsumeResult: async () => null,
        updaterState: async () => null
      }
    },
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    dispatchEvent: ev => {
      const fns = winListeners.get(ev.type) || [];
      fns.forEach(fn => fn(ev));
    }
  };
  win.window = win;

  const doc = {
    readyState: 'complete',
    body: { appendChild: () => {} },
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({ classList: { toggle: () => {}, add: () => {}, remove: () => {} } }),
    addEventListener: () => {}
  };

  const sandbox = {
    window: win,
    document: doc,
    performance: { now: () => nowMs },
    setTimeout: (fn, ms) => {
      const id = nextTid++;
      timers.push({ id, at: nowMs + (Number(ms) || 0), fn, cleared: false });
      return id;
    },
    clearTimeout: id => {
      const t = timers.find(x => x.id === id);
      if (t) t.cleared = true;
    },
    console
  };

  vm.runInNewContext(UPDATER_SRC, sandbox, { filename: 'updater-ui.js' });

  const advance = async ms => {
    const target = nowMs + ms;
    while (true) {
      const due = timers.filter(t => !t.cleared && t.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      due.cleared = true;
      nowMs = due.at;
      due.fn();
      await Promise.resolve();
    }
    nowMs = target;
  };

  return {
    win,
    openCalls,
    advance,
    setTopModal: m => { topModal = m; },
    emitUpdaterState: st => { if (updaterStateCb) updaterStateCb(st); },
    emitProfileReady: () => {
      win.FORK_BOOT_PROFILE_READY = true;
      win.dispatchEvent({ type: 'fk:profile-ready' });
    }
  };
}

test('boot-modal-queue: updater-ui waits for fk:profile-ready on Console boot', async () => {
  const env = makeEnv({ theme: 'console' });
  await env.advance(10); // run init()

  env.emitUpdaterState({
    state: 'available',
    hasUpdate: true,
    currentVersion: '1.17.1',
    latestVersion: '1.18.0',
    releaseTitle: 'Orbitals v1.18.0'
  });

  // Even after several seconds while "Quem vai jogar?" is still pending, updater modal must NOT open
  await env.advance(8000);
  assert.strictEqual(env.openCalls.length, 0, 'updater modal should wait until profile is confirmed');

  // Once the user picks a profile, fk:profile-ready fires and updater opens after short grace delay
  env.emitProfileReady();
  await env.advance(700);
  assert.strictEqual(env.openCalls.length, 1, 'updater modal should open after fk:profile-ready');
});

test('boot-modal-queue: updater-ui does not stack when another modal is on top', async () => {
  const fakeModal = { isConnected: true };
  const env = makeEnv({ theme: 'console', initialTopModal: fakeModal });
  await env.advance(10);

  env.emitProfileReady();
  env.emitUpdaterState({
    state: 'available',
    hasUpdate: true,
    currentVersion: '1.17.1',
    latestVersion: '1.18.0'
  });

  await env.advance(3000);
  assert.strictEqual(env.openCalls.length, 0, 'must not open while another modal is active');

  // Close the active modal -> next retry opens the updater modal
  env.setTopModal(null);
  await env.advance(3500);
  assert.strictEqual(env.openCalls.length, 1, 'opens once the blocking modal closes');
});
