'use strict';
// [FORK] Onboarding (docs/ONBOARDING-PLAN.md): where the first setup stopped, so a restart comes back to the same step.
// onboarding.json = { step, done, startedAt, doneAt }. It only exists for a new install (D7): someone who already uses
// Orbitals has setupDone and no file, and is never shown the onboarding.
const path = require('path');
const fsx = require('./util/fsx');

const STEPS = ['welcome', 'you', 'accounts', 'games', 'stores', 'done'];

function clean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    step: STEPS.includes(raw.step) ? raw.step : 'welcome',
    done: raw.done === true,
    startedAt: Number.isFinite(raw.startedAt) ? raw.startedAt : 0,
    ...(Number.isFinite(raw.doneAt) ? { doneAt: raw.doneAt } : {})
  };
}

function createOnboarding({ dataDir, log = () => {}, now = Date.now } = {}) {
  const file = path.join(dataDir, 'onboarding.json');
  let state, loading = null;

  async function load() {
    if (state !== undefined) return state;
    if (!loading) loading = fsx.readJson(file, null)
      .catch(e => { log('[fork:onboarding] onboarding.json ilegível:', e.message); return null; })
      .then(raw => { state = clean(raw); return state; });
    return loading;
  }
  const save = () => fsx.writeJsonAtomic(file, state, true);

  // show it when nothing is set up yet, or when an onboarding started and did not finish (the app closed midway)
  async function status({ setupDone }) {
    const s = await load();
    const show = s ? !s.done : !setupDone;
    return { show, setupDone: !!setupDone, step: s ? s.step : 'welcome', steps: STEPS.slice() };
  }
  async function setStep(step) {
    if (!STEPS.includes(step)) throw new Error('Etapa desconhecida.');
    await load();
    state = { ...(state || { done: false, startedAt: now() }), step };
    await save();
    return { step };
  }
  async function finish() {
    await load();
    state = { ...(state || { startedAt: now() }), step: 'done', done: true, doneAt: now() };
    await save();
    return { done: true };
  }
  return { status, setStep, finish, file, STEPS };
}

module.exports = { createOnboarding, STEPS, clean };
