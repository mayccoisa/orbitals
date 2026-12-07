'use strict';
// [FORK] Guide from the controller on handhelds without a Guide button (ROG Ally, Legion Go): hold R3 alone.
// The helper's PowerShell reads XInput, so these tests check what reaches it: the hold time baked into the
// script, the live R3HOME command, and the Guide setting that drives both.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const childProcess = require('node:child_process');

const { createSystemGuideManager, DEFAULT_CONFIG } = require('../../main/fork/system-guide');

function loadPadwatchWithFakeSpawn() {
  const scripts = [];
  const realSpawn = childProcess.spawn;
  childProcess.spawn = (cmd, args) => {
    const ps1 = args[args.indexOf('-File') + 1];
    scripts.push(fs.readFileSync(ps1, 'utf8'));
    const p = new EventEmitter();
    p.stdout = new EventEmitter();
    p.stderr = new EventEmitter();
    p.kill = () => {};
    p.pid = 0;
    return p;
  };
  const modPath = require.resolve('../../main/padwatch');
  delete require.cache[modPath];
  const padwatch = require(modPath);
  childProcess.spawn = realSpawn;
  return { padwatch, scripts };
}

test('guide R3 hold: setting defaults to on, keeps "off", and anything else is on', () => {
  assert.equal(DEFAULT_CONFIG.guidePadHold, 'r3');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-guide-r3-'));
  try {
    const g = createSystemGuideManager({ dataDir: dir });
    assert.equal(g.getConfig().guidePadHold, 'r3');
    assert.equal(g.setConfig({ guidePadHold: 'off' }).guidePadHold, 'off');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'guide-config.json'), 'utf8')).guidePadHold, 'off');
    assert.equal(g.setConfig({ guidePadHold: 'qualquer' }).guidePadHold, 'r3');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('guide R3 hold: the helper gets the hold time only when it opens the Guide, and the live command reaches it', { skip: process.platform !== 'win32' }, () => {
  const { padwatch, scripts } = loadPadwatchWithFakeSpawn();
  const cmdFile = path.join(os.tmpdir(), `orb-r3-cmd-${process.pid}.txt`);
  try {
    padwatch.start('l3+r3', 900, () => {}, { home: true, r3Home: 800, cmdFile });
    padwatch.start('l3+r3', 900, () => {}, { home: false, r3Home: 800, cmdFile });
    padwatch.start('l3+r3', 900, () => {}, { home: true, r3Home: 99999, cmdFile });
    assert.equal(scripts.length, 3);
    assert.match(scripts[0], /\$r3Home = 800;/);
    assert.match(scripts[1], /\$r3Home = 0;/, 'a helper that never opens the Guide does not watch R3');
    assert.match(scripts[2], /\$r3Home = 3000;/, 'the hold time is capped');
    for (const s of scripts) assert.ok(!s.includes('__R3HOME__'), 'placeholder replaced');
    // R3 (or configured Guide button) counts only on its own: L3+R3 (the quit combo) must never reach the hold
    assert.match(scripts[0], /\$r3Mask = 128;/);
    assert.match(scripts[0], /\$r3Home -gt 0 -and \$r3Mask -gt 0 -and \$b -eq \$r3Mask/);

    assert.equal(padwatch.setR3Home(0), true);
    padwatch.setR3Home(800);
    const lines = fs.readFileSync(cmdFile, 'utf8').trim().split(/\r?\n/);
    assert.deepEqual(lines.slice(-2), ['R3HOME 0', 'R3HOME 800']);
  } finally {
    try { padwatch.stop(); } catch {}
    fs.rmSync(cmdFile, { force: true });
  }
});
