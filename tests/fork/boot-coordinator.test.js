'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const { createBootCoordinator } = require(path.join(ROOT, 'main/fork/boot-coordinator.js'));

test('boot-coordinator: Stage 3 waits for profile confirmation AND idle window (D1)', async () => {
  let clock = 1000;
  const ran = [];
  const bc = createBootCoordinator({
    idleMs: 120,
    bgQuietMs: 60,
    stepGapMs: 10,
    now: () => clock
  });
  try {
    bc.setProfileGate({ required: true });
    bc.enqueue('job-1', () => { ran.push('job-1'); });
    bc.enqueue('job-2', () => { ran.push('job-2'); });

    // Even after idleMs passes, profile is not chosen yet -> nothing runs
    clock += 500;
    await new Promise(r => setTimeout(r, 40));
    assert.deepEqual(ran, []);

    // Confirm profile -> resets idle timer, still waits idleMs
    bc.markProfileReady('user');
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(ran, []);

    // User activity resets idle window
    clock += 80;
    bc.onUserActivity();
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(ran, []);

    // Now idle passes -> queue drains in order
    clock += 200;
    await bc.waitStage3();
    await new Promise(r => setTimeout(r, 60));
    assert.deepEqual(ran, ['job-1', 'job-2']);
  } finally {
    bc.dispose();
  }
});

test('boot-coordinator: pauses during gameplay and resumes after game ends (D1)', async () => {
  let clock = 1000;
  let running = true;
  const ran = [];
  const bc = createBootCoordinator({
    idleMs: 60,
    stepGapMs: 5,
    isGameRunning: () => running,
    now: () => clock
  });
  try {
    bc.setProfileGate({ required: false });
    bc.enqueue('scan', () => { ran.push('scan'); });
    clock += 200;
    await new Promise(r => setTimeout(r, 40));
    assert.deepEqual(ran, [], 'must not run while game is running');

    running = false;
    bc.setInGame(false);
    clock += 200;
    await bc.waitStage3();
    await new Promise(r => setTimeout(r, 40));
    assert.deepEqual(ran, ['scan']);
  } finally {
    bc.dispose();
  }
});

test('boot-coordinator: moreShots circuit-breaker trips on 1st background failure, allows manual lookup (D4)', async () => {
  const logs = [];
  const bc = createBootCoordinator({ log: (...a) => logs.push(a.join(' ')) });
  let calls = 0;
  const raw = [{
    id: 'lr',
    ready: () => true,
    async find() {
      calls++;
      throw new Error('no list');
    }
  }];
  const [wrapped] = bc.wrapShotSources(raw);
  assert.equal(wrapped.ready(), true);

  await assert.rejects(() => wrapped.find('ps2', { title: 'Game 1' }), /no list/);
  assert.equal(calls, 1);
  assert.equal(wrapped.ready(), false, 'tripped for background after 1st failure');
  assert.ok(logs.some(l => l.includes('circuit-breaker') && l.includes('lr')));

  // Manual lookup (Details page) still sees ready() === true
  let manualReady = false;
  await bc.withManualShotLookup(async () => {
    manualReady = wrapped.ready();
  });
  assert.equal(manualReady, true);
  assert.equal(wrapped.ready(), false, 'remains paused for background after manual lookup');
  bc.dispose();
});
