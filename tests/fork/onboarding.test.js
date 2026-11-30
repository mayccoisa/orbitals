'use strict';
// [FORK] onboarding.js (docs/ONBOARDING-PLAN.md slice 1): who sees it (D7), the step a restart comes back to, the end.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createOnboarding, clean } = require('../../main/fork/onboarding');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-onb-'));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('onboarding: a new install sees it; someone who already uses Orbitals does not (D7)', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir });
    assert.deepEqual(await o.status({ setupDone: false }), { show: true, setupDone: false, step: 'welcome', steps: ['welcome', 'you', 'accounts', 'games', 'stores', 'done'] });
    const old = createOnboarding({ dataDir: s.dir });
    assert.equal((await old.status({ setupDone: true })).show, false);
    assert.equal(fs.existsSync(o.file), false, 'only reading never writes the file');
  } finally { s.cleanup(); }
});

test('onboarding: the step survives a restart, even after the classic wizard set setupDone', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir, now: () => 7 });
    await o.setStep('accounts');
    await o.setStep('games');
    await assert.rejects(o.setStep('../x'), /desconhecida/);
    const again = createOnboarding({ dataDir: s.dir });
    assert.deepEqual(await again.status({ setupDone: true }), { show: true, setupDone: true, step: 'games', steps: ['welcome', 'you', 'accounts', 'games', 'stores', 'done'] });
    await again.finish();
    const third = createOnboarding({ dataDir: s.dir });
    assert.equal((await third.status({ setupDone: true })).show, false);
    const disk = JSON.parse(fs.readFileSync(o.file, 'utf8'));
    assert.equal(disk.done, true);
    assert.equal(disk.startedAt, 7);
  } finally { s.cleanup(); }
});

test('onboarding: a broken or odd onboarding.json falls back safely', async () => {
  const s = sandbox();
  try {
    fs.writeFileSync(path.join(s.dir, 'onboarding.json'), '{"step": "you", "do');
    const o = createOnboarding({ dataDir: s.dir });
    assert.equal((await o.status({ setupDone: false })).show, true);
    assert.equal((await o.status({ setupDone: true })).show, false);
    assert.deepEqual(clean({ step: 'nope', done: 'yes', startedAt: 'x' }), { step: 'welcome', done: false, startedAt: 0 });
    assert.equal(clean(null), null);
  } finally { s.cleanup(); }
});
