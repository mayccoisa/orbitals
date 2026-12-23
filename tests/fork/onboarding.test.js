'use strict';
// [FORK] onboarding.js (docs/ONBOARDING-V2-PLAN.md): who sees it (D11), step resume + legacy migration, checklist/tips eligibility.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createOnboarding, STEPS, clean } = require('../../main/fork/onboarding');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-onb-'));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('onboarding: a new install sees it; someone who already uses Orbitals does not (D11)', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir });
    const st = await o.status({ setupDone: false });
    assert.equal(st.show, true);
    assert.equal(st.setupDone, false);
    assert.equal(st.redo, false);
    assert.equal(st.step, 'welcome');
    assert.deepEqual(st.steps, STEPS);
    assert.equal(st.checklistEligible, false);
    assert.equal(st.tipsEligible, false);
    const old = createOnboarding({ dataDir: s.dir });
    const oldSt = await old.status({ setupDone: true });
    assert.equal(oldSt.show, false);
    assert.equal(oldSt.checklistEligible, false);
    assert.equal(oldSt.tipsEligible, false);
    assert.equal(fs.existsSync(o.file), false, 'only reading never writes the file');
  } finally { s.cleanup(); }
});

test('onboarding: the step survives a restart and finish marks new installs eligible for checklist & tips', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir, now: () => 7 });
    await o.setStep('pc');
    await o.setStep('consoles');
    await assert.rejects(o.setStep('../x'), /desconhecida/);
    const again = createOnboarding({ dataDir: s.dir });
    const st = await again.status({ setupDone: true });
    assert.equal(st.show, true);
    assert.equal(st.step, 'consoles');
    await again.finish();
    const third = createOnboarding({ dataDir: s.dir });
    const doneSt = await third.status({ setupDone: true });
    assert.equal(doneSt.show, false);
    assert.equal(doneSt.checklistEligible, true);
    assert.equal(doneSt.tipsEligible, true);
    const disk = JSON.parse(fs.readFileSync(o.file, 'utf8'));
    assert.equal(disk.done, true);
    assert.equal(disk.startedAt, 7);
    assert.equal(disk.checklistEligible, true);
    assert.equal(disk.tipsEligible, true);
  } finally { s.cleanup(); }
});

test('onboarding: legacy step names migrate cleanly and broken json falls back safely', async () => {
  const s = sandbox();
  try {
    fs.writeFileSync(path.join(s.dir, 'onboarding.json'), '{"step": "you", "do');
    const o = createOnboarding({ dataDir: s.dir });
    assert.equal((await o.status({ setupDone: false })).show, true);
    assert.equal((await o.status({ setupDone: true })).show, false);
    assert.equal(clean({ step: 'games', done: false, startedAt: 1 }).step, 'consoles');
    assert.equal(clean({ step: 'stores', done: false, startedAt: 1 }).step, 'pc');
    assert.equal(clean({ step: 'recomp', done: false, startedAt: 1 }).step, 'pc');
    assert.equal(clean({ step: 'features', done: false, startedAt: 1 }).step, 'extras');
    assert.deepEqual(clean({ step: 'nope', done: 'yes', startedAt: 'x' }), { step: 'welcome', done: false, startedAt: 0 });
    assert.equal(clean(null), null);
  } finally { s.cleanup(); }
});

test('onboarding: Refazer configuração inicial volta ao começo sem ligar checklist/dicas em conta antiga', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir, now: () => 9 });
    assert.equal((await o.status({ setupDone: true })).show, false);
    await o.restart();
    const st0 = await o.status({ setupDone: true });
    assert.equal(st0.show, true);
    assert.equal(st0.redo, true);
    assert.equal(st0.step, 'welcome');
    await o.setStep('extras');
    const again = createOnboarding({ dataDir: s.dir });
    const st = await again.status({ setupDone: true });
    assert.equal(st.redo, true);
    assert.equal(st.step, 'extras', 'a restart in the middle comes back to the same step');
    await again.finish();
    const disk = JSON.parse(fs.readFileSync(o.file, 'utf8'));
    assert.equal(disk.done, true);
    assert.equal('redo' in disk, false);
    assert.equal(disk.checklistEligible, undefined, 'redo em conta existente não ativa checklist automático');
    assert.equal((await createOnboarding({ dataDir: s.dir }).status({ setupDone: true })).redo, false);
  } finally { s.cleanup(); }
});

test('dados de teste nunca leem nem gravam o Iniciar como console do Windows (HKCU Winlogon Shell)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main', 'fork', 'index.js'), 'utf8');
  assert.match(src, /\.\.\.\(process\.env\.ORBITALS_DATA_DIR \? \{ registryAdapter: memoryShellRegistry\(\) \} : \{\}\)/);
  const ui = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'onboarding', 'onboarding-ui.js'), 'utf8');
  assert.match(ui, /if \(feats\.boot !== feats\.bootWas\) cb\.shellBootEnabled = !!feats\.boot;/, 'só uma mudança de verdade mexe no início do Windows');
});

test('onboarding: checklist (dismiss + skip) e dicas (markTipSeen) persistem e validam área', async () => {
  const s = sandbox();
  try {
    const o = createOnboarding({ dataDir: s.dir, now: () => 42 });
    await o.setStep('tour');
    await o.finish();
    await o.skipChecklistItem('local');
    await o.skipChecklistItem('local'); // idempotente
    await o.dismissChecklist();
    await o.markTipSeen('library');
    await o.markTipSeen('guide');
    await assert.rejects(o.markTipSeen('inexistente'), /desconhecida/);
    const again = createOnboarding({ dataDir: s.dir });
    const st = await again.status({ setupDone: true });
    assert.equal(st.checklistEligible, true);
    assert.equal(st.checklistDismissed, true);
    assert.deepEqual(st.checklistSkipped, ['local']);
    assert.equal(st.tipsEligible, true);
    assert.deepEqual(st.tipsSeen, { library: true, guide: true });
  } finally { s.cleanup(); }
});

test('pedidos do dono: guidePadHold aceita todos os presets e devolve máscara XInput correta', () => {
  const { normalizeGuidePadHold, guidePadMask, GUIDE_PAD_PRESETS } = require('../../main/fork/system-guide');
  assert.deepEqual(GUIDE_PAD_PRESETS, ['r3', 'l3', 'back', 'start+back', 'lb+rb', 'off']);
  assert.equal(normalizeGuidePadHold('LB+RB'), 'lb+rb');
  assert.equal(normalizeGuidePadHold('invalido'), 'r3');
  assert.equal(guidePadMask('r3'), 0x0080);
  assert.equal(guidePadMask('l3'), 0x0040);
  assert.equal(guidePadMask('back'), 0x0020);
  assert.equal(guidePadMask('start+back'), 0x0030);
  assert.equal(guidePadMask('lb+rb'), 0x0300);
  assert.equal(guidePadMask('off'), 0);
});

test('pedidos do dono: som Xbox tem perfil XB próprio no voiceFor e padrão inicial xbox', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'sound.js'), 'utf8');
  assert.match(src, /theme\s*=\s*'xbox'/);
  assert.match(src, /let\s+mainId\s*=\s*'xbox'/);
  assert.match(src, /const\s+XB\s*=\s*\{/);
  assert.match(src, /if\s*\(theme\s*===\s*'xbox'\)\s*return\s*XB\[name\]/);
});

test('pedidos do dono: favorito distinto, fechar no Console e botão do Guia ligados', () => {
  const cg = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-game.js'), 'utf8');
  const cc = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console.css'), 'utf8');
  const cs = ['console-settings.js', 'console-settings-rows.js'].map(f => fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', f), 'utf8')).join('\n');
  assert.match(cg, /svg\.setAttribute\('fill', fav \? 'currentColor' : 'none'\)/);
  assert.match(cc, /\.fkc-btn\[data-fav\]\.sel/);
  assert.match(cs, /id:\s*'quitOrbitals'/);
  assert.match(cs, /id:\s*'configGuideBtn'/);
});
