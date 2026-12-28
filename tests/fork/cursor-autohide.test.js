'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCursorAutoHide, BODY_CLASS } = require('../../renderer/fork/cursor-autohide');

function makeEnv(consoleMode = true) {
  const listeners = new Map();
  const classes = new Set();
  const styles = [];
  const doc = {
    head: { appendChild: el => styles.push(el) },
    body: { classList: { toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); } } },
    getElementById: id => styles.find(s => s.id === id) || null,
    createElement: tag => ({ tag, id: '', textContent: '' })
  };
  const win = {
    addEventListener: (ev, fn) => { listeners.set(ev, fn); },
    removeEventListener: (ev, fn) => { if (listeners.get(ev) === fn) listeners.delete(ev); }
  };
  let isConsole = consoleMode;
  const ctrl = createCursorAutoHide({ doc, win, idleMs: 40, isConsoleMode: () => isConsole });
  return { ctrl, classes, listeners, setConsole: v => { isConsole = v; } };
}

test('cursor-autohide: esconde no controle/setas, volta ao mexer o mouse e respeita modo Desktop', async () => {
  const { ctrl, classes, listeners, setConsole } = makeEnv(true);
  ctrl.start();
  assert.equal(ctrl.isHidden(), false);

  // Esconde imediatamente ao navegar pelo controle
  ctrl.notifyPadInput();
  assert.equal(ctrl.isHidden(), true);
  assert.equal(classes.has(BODY_CLASS), true);

  // Movimento real do mouse restaura o cursor
  listeners.get('mousemove')({ clientX: 100, clientY: 100 });
  assert.equal(ctrl.isHidden(), false);
  assert.equal(classes.has(BODY_CLASS), false);

  // Tremor pequeno (< 4px) não reseta
  listeners.get('keydown')({ key: 'ArrowDown' });
  assert.equal(ctrl.isHidden(), true);
  listeners.get('mousemove')({ clientX: 101, clientY: 101 });
  assert.equal(ctrl.isHidden(), true);

  // Movimento maior (>= 4px) volta o cursor e depois o timer de ociosidade esconde
  listeners.get('mousemove')({ clientX: 140, clientY: 100 });
  assert.equal(ctrl.isHidden(), false);
  await new Promise(r => setTimeout(r, 70));
  assert.equal(ctrl.isHidden(), true);

  // Em modo Desktop não esconde o cursor
  setConsole(false);
  listeners.get('mousedown')();
  assert.equal(ctrl.isHidden(), false);
  await new Promise(r => setTimeout(r, 70));
  assert.equal(ctrl.isHidden(), false);

  ctrl.stop();
  assert.equal(listeners.size, 0);
});
