'use strict';
// [FORK] Garante que a janela principal receba e mantenha foco na abertura (e não o perca
// para apps iniciados em segundo plano como Pear Desktop / apps de gaming), e o recupere
// automaticamente quando um controle é ligado com o Orbitals visível e sem jogo rodando.

/**
 * Converte o handle nativo de uma BrowserWindow em string decimal para comandos do padwatch.
 */
function hwndString(win) {
  try {
    if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) return '';
    if (typeof win.getNativeWindowHandle !== 'function') return '';
    const buf = win.getNativeWindowHandle();
    if (!buf || typeof buf.length !== 'number') return '';
    if (buf.length >= 8 && typeof buf.readBigUInt64LE === 'function') {
      return buf.readBigUInt64LE(0).toString();
    }
    if (buf.length >= 4 && typeof buf.readUInt32LE === 'function') {
      return String(buf.readUInt32LE(0));
    }
  } catch { /* handle inválido fora do Electron */ }
  return '';
}

/**
 * Cria o guardião de foco de abertura e de conexão de controle da janela principal.
 */
function createStartupFocusGuard(opts = {}) {
  const {
    getWin = () => null,
    padwatch = null,
    isGameRunning = () => false,
    isGuideOpen = () => false,
    ensurePadwatch = () => {},
    getFocusedWindow = null,
    log = () => {},
    platform = process.platform,
    now = Date.now
  } = opts;

  let initialAcquired = false;
  let shownAt = 0;
  let topOwned = false;
  let topTimer = null;
  let blurTimer = null;
  let bgGuardUntil = 0;
  let lastPadWakeAt = 0;
  const bgProcNames = new Set(['pear desktop', 'youtube music', 'meuhubshellhost']);
  const initTimers = [];
  const bgTimers = [];
  const attached = new WeakSet();
  const listenerCleanups = [];

  function trackTimer(list, ms, fn) {
    const t = setTimeout(() => {
      const idx = list.indexOf(t);
      if (idx >= 0) list.splice(idx, 1);
      fn();
    }, ms);
    if (t && typeof t.unref === 'function') t.unref();
    list.push(t);
    return t;
  }

  function clearTimerList(list) {
    while (list.length) {
      clearTimeout(list.pop());
    }
  }

  function canFocus(w) {
    if (!w) return false;
    try {
      if (typeof w.isDestroyed === 'function' && w.isDestroyed()) return false;
      if (typeof w.isVisible === 'function' && !w.isVisible()) return false;
      if (typeof w.isMinimized === 'function' && w.isMinimized()) return false;
      if (isGameRunning() || isGuideOpen()) return false;
      return true;
    } catch (e) {
      log('[fork:focus] window state check failed:', e.message);
      return false;
    }
  }

  function isFocusedWin(w) {
    try { return !!(w && typeof w.isFocused === 'function' && w.isFocused()); }
    catch { return false; }
  }

  function focusPage(w) {
    try {
      const wc = w && w.webContents;
      if (wc && (!wc.isDestroyed || !wc.isDestroyed()) && typeof wc.focus === 'function') {
        wc.focus();
      }
    } catch (e) {
      log('[fork:focus] webContents.focus failed:', e.message);
    }
  }

  function releaseTop(w) {
    if (topTimer) {
      clearTimeout(topTimer);
      topTimer = null;
    }
    if (!topOwned) return;
    topOwned = false;
    try {
      const target = w || (typeof getWin === 'function' ? getWin() : null);
      if (target && (!target.isDestroyed || !target.isDestroyed()) && typeof target.setAlwaysOnTop === 'function') {
        target.setAlwaysOnTop(false);
      }
    } catch (e) {
      log('[fork:focus] releaseTop failed:', e.message);
    }
  }

  function otherOwnWindowFocused(w) {
    if (typeof getFocusedWindow !== 'function') return false;
    try {
      const focused = getFocusedWindow();
      return !!(focused && focused !== w && (!focused.isDestroyed || !focused.isDestroyed()));
    } catch (e) {
      log('[fork:focus] getFocusedWindow check failed:', e.message);
      return false;
    }
  }

  function startPadwatchIfNeeded() {
    if (!padwatch || (typeof padwatch.isRunning === 'function' && padwatch.isRunning())) return;
    try { ensurePadwatch(); }
    catch (e) { log('[fork:focus] ensurePadwatch failed:', e.message); }
  }

  function reclaimFromBackground(w) {
    if (!canFocus(w) || isFocusedWin(w) || otherOwnWindowFocused(w)) return false;
    if (platform !== 'win32') return false;
    const h = hwndString(w);
    if (!h || !padwatch) return false;
    if (typeof padwatch.focusWindowIf === 'function') {
      padwatch.focusWindowIf(h, [...bgProcNames]);
    } else if (typeof padwatch.focusWindow === 'function') {
      padwatch.focusWindow(h);
    } else {
      return false;
    }
    startPadwatchIfNeeded();
    log('[fork:focus] reclaiming focus after background launch');
    return true;
  }

  function attemptInitialFocus(w, allowOsHandoff, reason = 'startup') {
    if (!canFocus(w) || otherOwnWindowFocused(w)) return false;
    try {
      if (typeof w.moveTop === 'function') w.moveTop();
      if (typeof w.focus === 'function') w.focus();
    } catch (e) {
      log('[fork:focus] window focus attempt failed:', e.message);
    }
    focusPage(w);

    if (isFocusedWin(w)) {
      releaseTop(w);
      initialAcquired = true;
      clearTimerList(initTimers);
      return true;
    }

    if (allowOsHandoff && platform === 'win32') {
      try {
        if (!topOwned && typeof w.setAlwaysOnTop === 'function') {
          w.setAlwaysOnTop(true);
          topOwned = true;
          clearTimeout(topTimer);
          topTimer = setTimeout(() => releaseTop(w), 1800);
          if (topTimer && typeof topTimer.unref === 'function') topTimer.unref();
        }
        if (typeof w.moveTop === 'function') w.moveTop();
        if (typeof w.focus === 'function') w.focus();
        focusPage(w);
      } catch (e) {
        log('[fork:focus] temporary alwaysOnTop focus failed:', e.message);
      }

      const h = hwndString(w);
      if (h && padwatch && typeof padwatch.focusWindow === 'function') {
        padwatch.focusWindow(h);
        startPadwatchIfNeeded();
      }
      log('[fork:focus] window unfocused (' + reason + '); requested OS foreground handoff');
    }
    return false;
  }

  function attachWindowListeners(w) {
    if (!w || typeof w.on !== 'function' || attached.has(w)) return;
    attached.add(w);

    const onFocus = () => {
      focusPage(w);
      releaseTop(w);
      initialAcquired = true;
      clearTimerList(initTimers);
      clearTimeout(blurTimer);
      blurTimer = null;
    };

    const onBlur = () => {
      if (bgGuardUntil <= now() || !canFocus(w)) return;
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        blurTimer = null;
        if (bgGuardUntil <= now() || !canFocus(w) || isFocusedWin(w) || otherOwnWindowFocused(w)) return;
        reclaimFromBackground(w);
      }, 120);
      if (blurTimer && typeof blurTimer.unref === 'function') blurTimer.unref();
    };

    w.on('focus', onFocus);
    w.on('blur', onBlur);
    listenerCleanups.push(() => {
      try {
        if (typeof w.removeListener === 'function' && (!w.isDestroyed || !w.isDestroyed())) {
          w.removeListener('focus', onFocus);
          w.removeListener('blur', onBlur);
        }
      } catch (e) {
        log('[fork:focus] listener cleanup failed:', e.message);
      }
    });
  }

  function onWindowShown(winArg) {
    const w = winArg || (typeof getWin === 'function' ? getWin() : null);
    if (!w) return false;
    shownAt = now();
    attachWindowListeners(w);
    clearTimerList(initTimers);

    const ok = attemptInitialFocus(w, true, 'startup');
    if (!ok) {
      for (const delay of [200, 650, 1500, 3000]) {
        trackTimer(initTimers, delay, () => {
          if (initialAcquired || !canFocus(w)) return;
          attemptInitialFocus(w, true, 'startup-retry');
        });
      }
    }
    return ok;
  }

  function onDidFinishLoad(winArg) {
    const w = winArg || (typeof getWin === 'function' ? getWin() : null);
    if (!canFocus(w)) return false;
    if (isFocusedWin(w)) {
      focusPage(w);
      initialAcquired = true;
      return true;
    }
    if (!initialAcquired && (!shownAt || now() - shownAt < 8000)) {
      return attemptInitialFocus(w, true, 'did-finish-load');
    }
    return false;
  }

  /**
   * Chamado quando o padwatch detecta um novo controle conectado (ou acordado) no XInput/HID.
   * Se o Orbitals estiver visível na tela (ex.: "Quem vai jogar?"), sem jogo rodando e sem foco,
   * devolve o foco do Windows imediatamente para o controle navegar no primeiro toque.
   */
  function onPadsChanged(newMask, prevMask) {
    const added = (Number(newMask) | 0) & ~(Number(prevMask) | 0);
    if (!added) return false;
    return onControllerWake('pad-connected');
  }

  function onControllerWake(reason = 'pad-wake') {
    const w = typeof getWin === 'function' ? getWin() : null;
    if (!canFocus(w) || otherOwnWindowFocused(w)) return false;
    if (isFocusedWin(w)) {
      focusPage(w);
      return true;
    }
    const t = now();
    if (lastPadWakeAt && t - lastPadWakeAt < 1200) return false;
    lastPadWakeAt = t;
    attemptInitialFocus(w, true, reason);
    return true;
  }

  function guardBackgroundLaunch({ tag = 'bg', procNames = [], durationMs = 8000 } = {}) {
    const w = typeof getWin === 'function' ? getWin() : null;
    if (!canFocus(w)) return false;

    for (const p of ['pear desktop', 'youtube music', 'meuhubshellhost']) bgProcNames.add(p);
    if (Array.isArray(procNames)) {
      for (const p of procNames) {
        const clean = String(p || '').trim().toLowerCase();
        if (clean) bgProcNames.add(clean);
      }
    }

    const dur = Math.max(500, Math.min(20000, Number(durationMs) || 8000));
    bgGuardUntil = Math.max(bgGuardUntil, now() + dur);
    log('[fork:focus] armed background launch guard (' + tag + ', ' + dur + 'ms)');

    clearTimerList(bgTimers);
    for (const delay of [600, 1600, 3200, 5500]) {
      if (delay > dur) continue;
      trackTimer(bgTimers, delay, () => {
        if (bgGuardUntil <= now() || !canFocus(w) || isFocusedWin(w) || otherOwnWindowFocused(w)) return;
        reclaimFromBackground(w);
      });
    }
    return true;
  }

  function dispose() {
    clearTimerList(initTimers);
    clearTimerList(bgTimers);
    clearTimeout(blurTimer);
    blurTimer = null;
    releaseTop();
    while (listenerCleanups.length) {
      listenerCleanups.pop()();
    }
  }

  return {
    onWindowShown,
    onDidFinishLoad,
    onPadsChanged,
    onControllerWake,
    guardBackgroundLaunch,
    dispose,
    _state: () => ({
      initialAcquired,
      topOwned,
      bgGuardUntil,
      bgProcNames: [...bgProcNames]
    })
  };
}

module.exports = {
  createStartupFocusGuard,
  hwndString
};
