'use strict';
// [FORK] freeze-tracker.js (docs/TRAVADAS-PLAN.md slice 1): slow synchronous calls and freezes are logged with the
// fork task that caused them or was running when the thread stopped.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createFreezeTracker } = require('../../main/fork/freeze-tracker');

function setup(opts = {}) {
  let t = 1000;
  const events = [];
  const tr = createFreezeTracker({ now: () => t, record: (level, event, meta) => events.push({ level, event, meta }), setTimer: () => null, clearTimer: () => {}, ...opts });
  return { tr, events, advance: ms => { t += ms; }, at: () => t };
}

test('freeze-tracker: a slow synchronous call is logged with its name; a fast one is not', () => {
  const { tr, events, advance } = setup();
  const fast = tr.wrap('fork:fast', () => { advance(20); return 1; });
  const slow = tr.wrap('fork:platformMeta:get', x => { advance(340); return x * 2; });
  assert.equal(fast(), 1);
  assert.equal(slow(21), 42);
  assert.deepEqual(events.map(e => [e.event, e.meta.name, e.meta.ms]), [['perf.slow', 'fork:platformMeta:get', 340]]);
});

test('freeze-tracker: a freeze names the fork tasks still running and the slowest call in that window', async () => {
  const { tr, events, advance } = setup();
  tr.tick(); // first tick sets the clock
  let finish;
  const pending = tr.track('achievements.poll', () => new Promise(r => { finish = r; }));
  tr.wrap('achievements.persist', () => advance(600))();
  advance(100); // the timer tick that should have come 100 ms later came 700 ms later
  tr.tick();
  const freeze = events.find(e => e.event === 'perf.freeze');
  assert.ok(freeze, JSON.stringify(events));
  assert.equal(freeze.meta.ms, 600);
  assert.ok(freeze.meta.running.some(x => x.startsWith('achievements.poll')), freeze.meta.running.join());
  assert.equal(freeze.meta.slowest, 'achievements.persist 600 ms');
  finish('ok');
  assert.equal(await pending, 'ok');
  assert.deepEqual(tr.inflightNames(), []);
});

test('freeze-tracker: errors pass through untouched and leave nothing in flight', async () => {
  const { tr } = setup();
  assert.throws(() => tr.wrap('x', () => { throw new Error('boom'); })(), /boom/);
  await assert.rejects(tr.wrap('y', async () => { throw new Error('later'); })(), /later/);
  assert.deepEqual(tr.inflightNames(), []);
});

test('freeze-tracker: a short lag is not a freeze', () => {
  const { tr, events, advance } = setup();
  tr.tick();
  advance(100 + 200);
  tr.tick();
  assert.equal(events.length, 0);
});

test('freeze-tracker: a freeze says how much of it the process spent working, so waiting is not blamed on it', () => {
  let cpu = 5000;
  const { tr, events, advance } = setup({ cpuUs: () => cpu });
  tr.tick();
  advance(700); cpu += 20000; tr.tick(); // 20 ms de trabalho em 600 ms parados: estava esperando
  advance(700); cpu += 590000; tr.tick();
  assert.deepEqual(events.map(e => [e.meta.ms, e.meta.cpu]), [[600, 20], [600, 590]]);
});
