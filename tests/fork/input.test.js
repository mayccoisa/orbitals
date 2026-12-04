'use strict';
// [FORK] Modal input isolation (see .claude/skills/modal-input-isolation): only the top layer gets input.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = rel => fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', rel), 'utf8');

// a tiny DOM: enough for FORK_MODAL and the manager's routing
function makeDom() {
  const body = { children: [], tagName: 'BODY' };
  const mk = (tag, cls = '') => {
    const el = {
      tagName: tag, className: cls, dataset: {}, inert: false, parentElement: null, _clicks: 0,
      classList: { contains: c => el.className.split(/\s+/).includes(c), add() {}, remove() {} },
      get isConnected() { return body.children.includes(el); },
      remove() { const i = body.children.indexOf(el); if (i >= 0) body.children.splice(i, 1); el.parentElement = null; },
      contains: n => n === el || (el._kids || []).includes(n),
      querySelector: () => (el._kids || [])[0] || null,
      querySelectorAll: () => el._kids || [],
      addEventListener() {}, setAttribute() {}
    };
    return el;
  };
  const document = {
    body,
    activeElement: null,
    querySelectorAll: sel => (sel === '.fk-modal-backdrop' ? body.children.filter(e => e.classList.contains('fk-modal-backdrop')) : []),
    getElementById: () => null,
    addEventListener() {},
    createElement: tag => mk(tag.toUpperCase())
  };
  body.appendChild = el => { body.children.push(el); el.parentElement = body; return el; };
  body.contains = el => body.children.includes(el);
  return { document, body, mk };
}

function load(files, extra = {}) {
  const dom = makeDom();
  const sandbox = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, document: dom.document, performance: { now: () => extra.now() }, MutationObserver: class { observe() {} }, ...extra.globals };
  sandbox.window = sandbox;
  for (const f of files) vm.runInNewContext(read(f), sandbox);
  return { sandbox, ...dom };
}

test('FORK_MODAL: everything below the top layer is inert, and only our own inert flags are cleared', () => {
  const { sandbox, body, mk } = load(['util/modal.js'], { now: () => 0 });
  const app = body.appendChild(mk('DIV'));
  const upstreamInert = body.appendChild(mk('DIV'));
  upstreamInert.inert = true; // something the upstream made inert on purpose
  const m1 = body.appendChild(mk('DIV', 'fk-modal-backdrop'));
  const m2 = body.appendChild(mk('DIV', 'fk-modal-backdrop'));
  const M = sandbox.FORK_MODAL;
  assert.equal(M.top(), m2);
  M.syncInert();
  assert.equal(app.inert, true);
  assert.equal(m1.inert, true, 'the modal under the top one is inert too');
  assert.equal(m2.inert, false);
  m2.remove(); M.syncInert();
  assert.equal(m1.inert, false);
  assert.equal(app.inert, true);
  m1.remove(); M.syncInert();
  assert.equal(app.inert, false);
  assert.equal(upstreamInert.inert, true, 'an inert flag we did not set stays');
});

test('FORK_MODAL: closeAll goes through each _fkClose; hand-offs to the shelf close every layer first', () => {
  const { sandbox, body, mk } = load(['util/modal.js'], { now: () => 0 });
  const M = sandbox.FORK_MODAL;
  const state = { a: true, b: true };
  const a = body.appendChild(mk('DIV', 'fk-modal-backdrop')); a._fkClose = () => { state.a = false; a.remove(); };
  const b = body.appendChild(mk('DIV', 'fk-modal-backdrop')); b._fkClose = () => { state.b = false; b.remove(); };
  let openAtLaunch = -1;
  const bridge = { launchGame: () => { openAtLaunch = M.all().length; return 'launched'; } };
  M.guardHandoffs(bridge, ['launchGame', 'missing']);
  assert.equal(bridge.launchGame(), 'launched');
  assert.equal(openAtLaunch, 0, 'no fork modal is left when the shelf takes over');
  assert.deepEqual(state, { a: false, b: false }, 'module state was cleared by their own close functions');
});

test('manager: a modal opened while A is still held (from the 3D shelf) is not clicked by that A', () => {
  let now = 10000;
  const hub = { classList: { contains: () => false, add() {}, remove() {} }, setAttribute() {}, querySelector: () => null };
  const { sandbox, body, mk } = load(['util/modal.js', 'layouts/manager.js'], {
    now: () => now,
    globals: { BS_FORK_BRIDGE: { getShelves: () => [], playSfx() {} } }
  });
  sandbox.document.getElementById = id => (id === 'forkHub' ? hub : null);
  const H = sandbox.FORK_HUB;
  const pad = a => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 && a })), axes: [0, 0, 0, 0] });

  // the hub was closed (3D shelf): the manager has not been polled for a long time
  const btn = mk('BUTTON');
  btn.offsetParent = {}; btn.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 });
  btn.scrollIntoView = () => {}; btn.click = () => { btn._clicks++; };
  const modal = body.appendChild(mk('DIV', 'fk-modal-backdrop'));
  modal._kids = [btn];
  modal.querySelector = sel => (sel === '.fk-pad-focus' ? null : btn);
  modal.querySelectorAll = () => [btn];

  assert.equal(H.isOpen(), true, 'a fork modal over the shelf owns the input');
  // A still held from the Quick Menu, frame after frame (past any cooldown)
  for (let i = 0; i < 40; i++) { now += 16; H.pad(pad(true), now); }
  assert.equal(btn._clicks, 0, 'the held A that opened the modal must not click inside it');
  now += 16; H.pad(pad(false), now);
  now += 16; H.pad(pad(true), now);
  assert.equal(btn._clicks, 1, 'a new press after releasing works');

  // the Escape key goes to the layer's own handler first
  const acts = [];
  modal._fkHandleAction = a => { acts.push(a); return a === 'back'; };
  now += 500;
  H.key({ key: 'Escape', repeat: false, preventDefault() {} });
  assert.deepEqual(acts, ['back']);
  assert.equal(modal.isConnected, true, 'the layer consumed back, so it was not force-closed');
  // up/down reach a layer with its own handler
  now += 500; H.pad({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 13 })), axes: [0, 0, 0, 0] }, now);
  assert.ok(acts.includes('down'), 'd-pad down is forwarded to _fkHandleAction');
  // when _fkHandleAction returns false (e.g. updater modal only handles back), gamepad falls back to default focus/click
  now += 500; H.pad(pad(false), now);
  now += 16; H.pad(pad(true), now);
  assert.ok(acts.includes('ok'), 'A is forwarded to _fkHandleAction first');
  assert.equal(btn._clicks, 2, 'when _fkHandleAction returns false for ok, A clicks the focused button');
});

test('manager: modal with back-only _fkHandleAction (like updater) navigates buttons and clicks with gamepad', () => {
  let now = 20000;
  const hub = { classList: { contains: () => true, add() {}, remove() {} }, setAttribute() {}, querySelector: () => null };
  const { sandbox, body, mk } = load(['util/modal.js', 'layouts/manager.js'], {
    now: () => now,
    globals: { BS_FORK_BRIDGE: { getShelves: () => [], playSfx() {} } }
  });
  sandbox.document.getElementById = id => (id === 'forkHub' ? hub : null);
  const H = sandbox.FORK_HUB;
  const padBtns = (pressedIdx = -1) => ({
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === pressedIdx })),
    axes: [0, 0, 0, 0]
  });

  const makeBtn = (left, top) => {
    const b = mk('BUTTON');
    b.offsetParent = {};
    b.getBoundingClientRect = () => ({ left, top, width: 120, height: 40 });
    b.scrollIntoView = () => {};
    b.click = () => { b._clicks++; };
    b.classList = {
      _set: new Set(),
      contains: c => b.classList._set.has(c),
      add: c => b.classList._set.add(c),
      remove: c => b.classList._set.delete(c)
    };
    return b;
  };
  const laterBtn = makeBtn(100, 400);
  const installBtn = makeBtn(260, 400);
  installBtn.classList.add('fk-pad-focus');

  let backCalls = 0;
  const modal = body.appendChild(mk('DIV', 'fk-modal-backdrop'));
  modal._kids = [laterBtn, installBtn];
  modal.querySelector = sel => (sel === '.fk-pad-focus' ? modal._kids.find(k => k.classList.contains('fk-pad-focus')) || null : null);
  modal.querySelectorAll = sel => (sel === '.fk-pad-focus' ? modal._kids.filter(k => k.classList.contains('fk-pad-focus')) : modal._kids);
  modal._fkHandleAction = act => {
    if (act === 'back') { backCalls++; return true; }
    return false;
  };

  // prime gamepad with idle frame
  H.pad(padBtns(-1), now);
  now += 400;
  // D-pad left moves focus from installBtn -> laterBtn
  H.pad(padBtns(14), now);
  assert.equal(laterBtn.classList.contains('fk-pad-focus'), true, 'left moves focus to Later button');
  assert.equal(installBtn.classList.contains('fk-pad-focus'), false);
  // Release & press A clicks laterBtn
  now += 50; H.pad(padBtns(-1), now);
  now += 50; H.pad(padBtns(0), now);
  assert.equal(laterBtn._clicks, 1, 'A activates the focused button via fallback');
  assert.equal(installBtn._clicks, 0);
  // B is consumed by _fkHandleAction('back')
  now += 50; H.pad(padBtns(-1), now);
  now += 50; H.pad(padBtns(1), now);
  assert.equal(backCalls, 1);
  assert.equal(modal.isConnected, true);
});
