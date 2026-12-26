'use strict';
// [FORK] Freeze tracker (docs/TRAVADAS-PLAN.md, slice 1). main.js's freeze watch names a freeze after the last step
// marked, and the fork marks nothing: 258 freezes in two days were called "bringBack" while fork calls ran after it
// (28/11/2026). Here every fork IPC handler and background job is wrapped:
// - the synchronous part of each call is timed; over `slowMs` it goes to the event log as `perf.slow`;
// - a lag detector of its own sees the freezes and logs `perf.freeze` with the fork tasks that were running when the
//   thread stopped (the culprit, or the one waiting behind it) and the slowest synchronous call in that window.
// Cost: two clock reads per call and a 100 ms timer. Nothing is written unless something is slow.

// `cpu` is how much of the freeze the process spent computing: close to `ms`, the app's own work; close to zero, it was
// waiting (a slow disk, or a PC busy with something else), so the last step marked is not to blame (26/12/2026).
// It counts every thread of the process, so a store or Steam search running in its worker adds to it.

const DEFAULTS = { slowMs: 100, freezeMs: 250, tickMs: 100, maxInflight: 200 };

function createFreezeTracker({ record = () => {}, now = () => Date.now(), cpuUs = () => { const c = process.cpuUsage(); return c.user + c.system; }, setTimer = setInterval, clearTimer = clearInterval, ...opts } = {}) {
  const cfg = { ...DEFAULTS, ...opts };
  const inflight = new Map(); // id -> { name, startedAt }
  let seq = 0;
  let recentSlow = []; // [{ name, ms, at }] since the last tick
  let lastTick = now();
  let lastCpu = cpuUs();
  let timer = null;

  function noteSync(name, ms, extra) {
    if (ms < cfg.slowMs) return;
    recentSlow.push({ name, ms, at: now() });
    record('warn', 'perf.slow', { name, ms: Math.round(ms), ...(extra || {}) });
  }

  // Runs fn and times it. A promise result keeps the task "in flight" until it settles.
  function run(name, fn, args) {
    const id = ++seq;
    const startedAt = now();
    if (inflight.size < cfg.maxInflight) inflight.set(id, { name, startedAt });
    let result;
    try {
      result = fn(...args);
    } catch (e) {
      inflight.delete(id);
      noteSync(name, now() - startedAt);
      throw e;
    }
    noteSync(name, now() - startedAt);
    if (result && typeof result.then === 'function') {
      return result.then(
        v => { inflight.delete(id); return v; },
        e => { inflight.delete(id); throw e; }
      );
    }
    inflight.delete(id);
    return result;
  }

  const wrap = (name, fn) => (...args) => run(name, fn, args);
  const track = (name, fn) => run(name, fn, []);

  function tick() {
    const t = now();
    const lag = t - lastTick - cfg.tickMs;
    lastTick = t;
    const cpu = cpuUs(), cpuMs = Math.round((cpu - lastCpu) / 1000);
    lastCpu = cpu;
    if (lag >= cfg.freezeMs) {
      const from = t - lag;
      const running = [...inflight.values()]
        .filter(x => x.startedAt <= t)
        .map(x => `${x.name} (${Math.round((t - x.startedAt) / 100) / 10} s)`)
        .slice(0, 8);
      const slow = recentSlow.filter(x => x.at >= from - cfg.tickMs).sort((a, b) => b.ms - a.ms)[0];
      record('warn', 'perf.freeze', { ms: Math.round(lag), cpu: cpuMs, running, slowest: slow ? `${slow.name} ${Math.round(slow.ms)} ms` : '' });
    }
    recentSlow = recentSlow.filter(x => x.at >= t - 2000);
  }

  function start() {
    if (timer) return;
    lastTick = now(); lastCpu = cpuUs();
    timer = setTimer(tick, cfg.tickMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }
  function stop() { if (timer) clearTimer(timer); timer = null; }

  return { wrap, track, tick, start, stop, inflightNames: () => [...inflight.values()].map(x => x.name) };
}

module.exports = { createFreezeTracker };
