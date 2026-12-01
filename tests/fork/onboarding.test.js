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
    assert.deepEqual(await o.status({ setupDone: false }), { show: true, setupDone: false, redo: false, step: 'welcome', steps: ['welcome', 'you', 'accounts', 'games', 'stores', 'recomp', 'features', 'done'] });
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
    assert.deepEqual(await again.status({ setupDone: true }), { show: true, setupDone: true, redo: false, step: 'games', steps: ['welcome', 'you', 'accounts', 'games', 'stores', 'recomp', 'features', 'done'] });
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

test('onboarding: Refazer configuração inicial volta ao começo para quem já usa, e terminar apaga o "refazer"', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir, now: () => 9 });
    assert.equal((await o.status({ setupDone: true })).show, false);
    await o.restart();
    assert.deepEqual(await o.status({ setupDone: true }), { show: true, setupDone: true, redo: true, step: 'welcome', steps: o.STEPS });
    await o.setStep('features');
    const again = createOnboarding({ dataDir: s.dir });
    const st = await again.status({ setupDone: true });
    assert.equal(st.redo, true);
    assert.equal(st.step, 'features', 'a restart in the middle comes back to the same step');
    await again.finish();
    const disk = JSON.parse(fs.readFileSync(o.file, 'utf8'));
    assert.equal(disk.done, true);
    assert.equal('redo' in disk, false);
    assert.equal((await createOnboarding({ dataDir: s.dir }).status({ setupDone: true })).redo, false);
  } finally { s.cleanup(); }
});

test('dados de teste nunca leem nem gravam o Iniciar como console do Windows (HKCU Winlogon Shell)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main', 'fork', 'index.js'), 'utf8');
  assert.match(src, /\.\.\.\(process\.env\.ORBITALS_DATA_DIR \? \{ registryAdapter: memoryShellRegistry\(\) \} : \{\}\)/);
  const ui = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'onboarding', 'onboarding-ui.js'), 'utf8');
  assert.match(ui, /if \(feats\.boot !== feats\.bootWas\) cb\.shellBootEnabled = !!feats\.boot;/, 'só uma mudança de verdade mexe no início do Windows');
});
