'use strict';
// [FORK] Multi conta slice 3 (docs/MULTI-CONTA-PLAN.md): sessions belong to the account active when they started;
// hours, sessions and recent games are read per account; old sessions are the first account's (D4).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const activity = require('../../main/fork/activity');
const { createProfiles } = require('../../main/fork/profiles');

test('multi conta: each account sees its own sessions; unstamped ones follow the timeline', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-prof-act-'));
  try {
    let t = 1000;
    const profiles = createProfiles({ dataDir: dir, now: () => t, initial: () => ({ name: 'Maycon' }) });
    await profiles.load();
    await profiles.add({ name: 'Mari' });
    // a session from before the accounts existed (Playnite, history.json, RecompLauncher import)
    fs.writeFileSync(path.join(dir, 'activity-sessions.json'), JSON.stringify({ version: 1, sessions: [
      { id: 'steam-1', systemId: 'pc', title: 'Antigo', startedAt: 500, durationSec: 100 }
    ] }));
    activity.init({ userDataDir: dir, log: () => {}, getProfileId: () => profiles.activeId(), profileAt: ts => profiles.whoAt(ts) });

    activity.onStart('steam-1', { systemId: 'pc', title: 'Jogo A' }, 2000);
    activity.onEnd(2000 + 600e3);
    t = 1_000_000;
    await profiles.switchTo('p2');
    activity.onStart('steam-2', { systemId: 'pc', title: 'Jogo B' }, 1_100_000);
    activity.onEnd(1_100_000 + 300e3);
    // imported later without a stamp, played while Mari was active
    activity.mergeSessions([{ id: 'rl-x', systemId: 'recomp', title: 'Recomp', startedAt: 1_500_000, durationSec: 360 }]);

    const all = activity.load().sessions;
    assert.deepEqual(all.filter(x => x.profileId).map(x => [x.id, x.profileId]), [['steam-1', 'p1'], ['steam-2', 'p2']]);

    const mari = activity.allGamesStats();
    assert.deepEqual(Object.keys(mari).sort(), ['rl-x', 'steam-2']);
    assert.equal(activity.byGame('steam-1').recentSessions.length, 0);
    assert.equal(activity.byGame('steam-1', 50, { all: true }).recentSessions.length, 2, 'importers see every account');

    t = 2_000_000;
    await profiles.switchTo('p1');
    const maycon = activity.allGamesStats();
    assert.deepEqual(Object.keys(maycon), ['steam-1']);
    assert.equal(maycon['steam-1'].totalSec, 700, 'the old session and the new one are the first account\'s');
    assert.equal(activity.byGame('steam-1').recentSessions.length, 2);
  } finally {
    activity.init({ userDataDir: os.tmpdir(), getProfileId: () => '', profileAt: () => '' });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
