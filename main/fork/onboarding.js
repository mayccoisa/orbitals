'use strict';
// [FORK] Onboarding v2 (docs/ONBOARDING-V2-PLAN.md): where the first setup stopped, so a restart comes back to the same step,
// plus post-setup checklist & first-visit tips state for new installs.
// onboarding.json = { step, done, startedAt, doneAt, redo?, checklistEligible?, checklistDismissed?, checklistSkipped?, tipsEligible?, tipsSeen? }.
const path = require('path');
const fsx = require('./util/fsx');

const STEPS = ['welcome', 'you', 'pc', 'consoles', 'accounts', 'extras', 'tour', 'done'];
const LEGACY_STEP = { games: 'consoles', stores: 'pc', recomp: 'pc', features: 'extras' };
const TIP_AREAS = ['guide', 'library', 'memorycard', 'captures', 'achievements'];

function normalizeStep(raw) {
  if (STEPS.includes(raw)) return raw;
  if (raw && Object.prototype.hasOwnProperty.call(LEGACY_STEP, raw)) return LEGACY_STEP[raw];
  return 'welcome';
}

function clean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const skipped = Array.isArray(raw.checklistSkipped)
    ? [...new Set(raw.checklistSkipped.filter(x => typeof x === 'string' && x.length <= 32))]
    : [];
  const tipsSeen = {};
  if (raw.tipsSeen && typeof raw.tipsSeen === 'object') {
    for (const k of TIP_AREAS) if (raw.tipsSeen[k] === true) tipsSeen[k] = true;
  }
  return {
    step: normalizeStep(raw.step),
    done: raw.done === true,
    startedAt: Number.isFinite(raw.startedAt) ? raw.startedAt : 0,
    ...(raw.redo === true ? { redo: true } : {}),
    ...(Number.isFinite(raw.doneAt) ? { doneAt: raw.doneAt } : {}),
    ...(raw.checklistEligible === true ? { checklistEligible: true } : {}),
    ...(raw.checklistDismissed === true ? { checklistDismissed: true } : {}),
    ...(skipped.length ? { checklistSkipped: skipped } : {}),
    ...(raw.tipsEligible === true ? { tipsEligible: true } : {}),
    ...(Object.keys(tipsSeen).length ? { tipsSeen } : {})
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
    return {
      show,
      setupDone: !!setupDone,
      redo: !!(s && s.redo && show),
      step: s ? s.step : 'welcome',
      steps: STEPS.slice(),
      checklistEligible: !!(s && s.checklistEligible),
      checklistDismissed: !!(s && s.checklistDismissed),
      checklistSkipped: (s && s.checklistSkipped ? s.checklistSkipped.slice() : []),
      tipsEligible: !!(s && s.tipsEligible),
      tipsSeen: Object.assign({}, (s && s.tipsSeen) || {})
    };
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
    const wasRedo = !!(state && state.redo);
    const { redo, ...rest } = state || { startedAt: now() };
    state = {
      ...rest,
      step: 'done',
      done: true,
      doneAt: now(),
      ...(!wasRedo ? { checklistEligible: true, tipsEligible: true } : {})
    };
    await save();
    return { done: true };
  }
  // Settings → Refazer configuração inicial: back to the first step; nothing is deleted
  async function restart() {
    await load();
    state = { ...(state || { startedAt: now() }), step: 'welcome', done: false, redo: true };
    await save();
    return { step: 'welcome' };
  }
  async function dismissChecklist() {
    await load();
    state = { ...(state || { step: 'done', done: true, startedAt: now() }), checklistDismissed: true };
    await save();
    return { checklistDismissed: true };
  }
  async function skipChecklistItem(id) {
    const cleanId = String(id || '').trim().slice(0, 32);
    if (!cleanId) throw new Error('Item inválido.');
    await load();
    const cur = (state && Array.isArray(state.checklistSkipped)) ? state.checklistSkipped : [];
    const next = cur.includes(cleanId) ? cur : cur.concat(cleanId);
    state = { ...(state || { step: 'done', done: true, startedAt: now() }), checklistSkipped: next };
    await save();
    return { checklistSkipped: next };
  }
  async function markTipSeen(area) {
    if (!TIP_AREAS.includes(area)) throw new Error('Área desconhecida.');
    await load();
    const seen = Object.assign({}, (state && state.tipsSeen) || {}, { [area]: true });
    state = { ...(state || { step: 'done', done: true, startedAt: now() }), tipsSeen: seen };
    await save();
    return { tipsSeen: seen };
  }
  return { status, setStep, finish, restart, dismissChecklist, skipChecklistItem, markTipSeen, file, STEPS, TIP_AREAS };
}

module.exports = { createOnboarding, STEPS, TIP_AREAS, clean };
