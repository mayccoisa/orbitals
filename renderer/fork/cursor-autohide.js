'use strict';
// [FORK] Auto-esconde o cursor do mouse no modo Console quando o usuário navega
// pelo controle/teclado ou deixa o mouse parado. Qualquer movimento real do
// mouse (> 4 px) ou clique devolve o cursor na hora.
(function (root) {
  const STYLE_ID = 'fork-cursor-autohide-style';
  const BODY_CLASS = 'fork-cursor-hidden';
  const DEFAULT_IDLE_MS = 2500;
  const MOVE_THRESHOLD_PX = 4;

  function createCursorAutoHide({ doc = root.document, win = root, idleMs = DEFAULT_IDLE_MS, isConsoleMode = () => true } = {}) {
    let timer = null;
    let hidden = false;
    let enabled = true;
    let lastX = null;
    let lastY = null;
    let started = false;

    function ensureStyle() {
      if (!doc || !doc.head || doc.getElementById(STYLE_ID)) return;
      const st = doc.createElement('style');
      st.id = STYLE_ID;
      st.textContent = `body.${BODY_CLASS}, body.${BODY_CLASS} * { cursor: none !important; }`;
      doc.head.appendChild(st);
    }

    function setHidden(on) {
      const next = !!(on && enabled && isConsoleMode());
      if (hidden === next) return;
      hidden = next;
      if (doc && doc.body && doc.body.classList) {
        doc.body.classList.toggle(BODY_CLASS, hidden);
      }
    }

    function armTimer() {
      clearTimeout(timer);
      if (!enabled || !isConsoleMode()) { setHidden(false); return; }
      timer = setTimeout(() => setHidden(true), idleMs);
      if (timer && timer.unref) timer.unref();
    }

    function onMouseMove(e) {
      if (!e) return;
      const x = Number(e.clientX), y = Number(e.clientY);
      if (lastX !== null && lastY !== null) {
        if (Math.abs(x - lastX) < MOVE_THRESHOLD_PX && Math.abs(y - lastY) < MOVE_THRESHOLD_PX) return;
      }
      lastX = x; lastY = y;
      setHidden(false);
      armTimer();
    }

    function onMouseDown() {
      setHidden(false);
      armTimer();
    }

    function onGamepadOrNav() {
      if (!enabled || !isConsoleMode()) return;
      clearTimeout(timer);
      setHidden(true);
    }

    function onKeyDown(e) {
      const k = e && e.key;
      if (k && /^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Enter|Escape|Tab)$/.test(k)) {
        onGamepadOrNav();
      }
    }

    function start() {
      if (started || !win || !win.addEventListener) return;
      started = true;
      ensureStyle();
      win.addEventListener('mousemove', onMouseMove, { passive: true });
      win.addEventListener('mousedown', onMouseDown, { passive: true });
      win.addEventListener('keydown', onKeyDown, { passive: true });
      win.addEventListener('fork:padNav', onGamepadOrNav);
      armTimer();
    }

    function stop() {
      if (!started) return;
      started = false;
      clearTimeout(timer);
      timer = null;
      setHidden(false);
      if (win && win.removeEventListener) {
        win.removeEventListener('mousemove', onMouseMove);
        win.removeEventListener('mousedown', onMouseDown);
        win.removeEventListener('keydown', onKeyDown);
        win.removeEventListener('fork:padNav', onGamepadOrNav);
      }
    }

    function setEnabled(v) {
      enabled = !!v;
      if (!enabled) { clearTimeout(timer); setHidden(false); }
      else armTimer();
    }

    return {
      start,
      stop,
      setEnabled,
      notifyPadInput: onGamepadOrNav,
      isHidden: () => hidden,
      isEnabled: () => enabled
    };
  }

  const api = { createCursorAutoHide, BODY_CLASS, DEFAULT_IDLE_MS };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FORK_CURSOR_AUTOHIDE = api;
    if (root.document && root.addEventListener) {
      const ctrl = createCursorAutoHide({
        isConsoleMode: () => !!(root.FORK_HUB && typeof root.FORK_HUB.getTheme === 'function' && root.FORK_HUB.getTheme() === 'console')
      });
      root.FORK_CURSOR_AUTOHIDE_CTRL = ctrl;
      if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', () => ctrl.start(), { once: true });
      else ctrl.start();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
