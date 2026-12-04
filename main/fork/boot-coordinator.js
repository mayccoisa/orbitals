'use strict';
// [FORK] Coordenador de boot em estágios e proteção contra tempestade de fundo (docs/BOOT-FLUIDEZ-PLAN.md, D1 & D4).
//   Estágio 1 (0 s): Janela + Contas + Home a partir do cache (nenhum trabalho pesado aqui).
//   Estágio 2: Foco da janela e leitor do botão Guia (padwatch).
//   Estágio 3: Só libera depois que o perfil estiver definido (ou imediatamente quando há < 2 contas)
//              E o usuário ficar `idleMs` (15 s) sem mexer no controle/teclado, nunca durante um jogo.
//              Executa 1 tarefa por vez com fôlego entre elas e pausa se o usuário voltar a navegar.
//   Circuit-breaker (D4): pausa na 1ª falha de lista/rede qualquer fonte do moreShotsBg pelo resto da sessão,
//                         evitando centenas de tentativas seguidas ("lr busy no list" a cada 1,7 s).

function createBootCoordinator(opts = {}) {
  const idleMs = Math.max(50, Number(opts.idleMs == null ? 15000 : opts.idleMs));
  const bgQuietMs = Math.max(50, Number(opts.bgQuietMs == null ? 4000 : opts.bgQuietMs));
  const stepGapMs = Math.max(0, Number(opts.stepGapMs == null ? 350 : opts.stepGapMs));
  const isGameRunning = typeof opts.isGameRunning === 'function' ? opts.isGameRunning : () => false;
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const setTimer = typeof opts.setTimer === 'function' ? opts.setTimer : (fn, ms) => {
    const t = setTimeout(fn, ms);
    if (t && typeof t.unref === 'function') t.unref();
    return t;
  };
  const clearTimer = typeof opts.clearTimer === 'function' ? opts.clearTimer : t => clearTimeout(t);

  let profileReady = false;
  let profileGateKnown = false;
  let inGame = false;
  let disposed = false;
  let lastActivityAt = now();
  let wakeTimer = null;
  let draining = false;
  let manualShotDepth = 0;

  const queue = [];
  const queuedNames = new Set();
  const stage3Waiters = [];
  const bgIdleWaiters = [];

  function gameBusy() {
    if (inGame) return true;
    try { return !!isGameRunning(); } catch { return false; }
  }

  function idleRemainingMs(targetMs) {
    const elapsed = Math.max(0, now() - lastActivityAt);
    return elapsed >= targetMs ? 0 : (targetMs - elapsed);
  }

  function isStage3Ready() {
    if (disposed) return true;
    if (!profileReady || gameBusy()) return false;
    return idleRemainingMs(idleMs) === 0;
  }

  function isBackgroundQuiet() {
    if (disposed) return true;
    if (!profileReady || gameBusy()) return false;
    return idleRemainingMs(bgQuietMs) === 0;
  }

  function flushWaiters() {
    if (isStage3Ready() && stage3Waiters.length) {
      const list = stage3Waiters.splice(0, stage3Waiters.length);
      for (const w of list) w();
    }
    if (isBackgroundQuiet() && bgIdleWaiters.length) {
      const list = bgIdleWaiters.splice(0, bgIdleWaiters.length);
      for (const w of list) w();
    }
  }

  function scheduleCheck() {
    if (wakeTimer) {
      clearTimer(wakeTimer);
      wakeTimer = null;
    }
    if (disposed) {
      flushWaiters();
      return;
    }
    flushWaiters();
    if (!profileReady || gameBusy()) return;

    const needStage3 = stage3Waiters.length > 0 || (queue.length > 0 && !draining);
    const needBg = bgIdleWaiters.length > 0;
    if (!needStage3 && !needBg) return;

    const rem3 = needStage3 ? idleRemainingMs(idleMs) : Infinity;
    const remBg = needBg ? idleRemainingMs(bgQuietMs) : Infinity;
    const wait = Math.min(rem3, remBg);

    if (wait <= 0) {
      flushWaiters();
      if (queue.length > 0 && !draining && isStage3Ready()) {
        drainQueue();
      }
      return;
    }

    wakeTimer = setTimer(() => {
      wakeTimer = null;
      scheduleCheck();
    }, Math.max(10, wait + 5));
  }

  async function drainQueue() {
    if (draining || disposed) return;
    draining = true;
    try {
      while (queue.length > 0 && !disposed) {
        if (!isStage3Ready()) break;
        const job = queue.shift();
        queuedNames.delete(job.name);
        try {
          await job.fn();
        } catch (e) {
          log('[fork:boot] tarefa de 3º estágio falhou (' + job.name + '):', (e && e.message) || e);
        }
        if (disposed || !queue.length) break;
        if (stepGapMs > 0) {
          await new Promise(resolve => {
            const t = setTimer(resolve, stepGapMs);
            if (!t) resolve();
          });
        }
      }
    } finally {
      draining = false;
      if (!disposed && queue.length > 0) scheduleCheck();
    }
  }

  function setProfileGate({ required } = {}) {
    profileGateKnown = true;
    if (!required && !profileReady) {
      profileReady = true;
      log('[fork:boot] 1 conta apenas: portão de perfil liberado, aguardando ociosidade (' + Math.round(idleMs / 1000) + ' s)');
    }
    scheduleCheck();
  }

  function markProfileReady(why = 'selected') {
    profileGateKnown = true;
    if (!profileReady) {
      profileReady = true;
      lastActivityAt = now();
      log('[fork:boot] perfil confirmado (' + why + '): fila de fundo aguarda ' + Math.round(idleMs / 1000) + ' s sem uso');
    }
    scheduleCheck();
  }

  function onUserActivity() {
    lastActivityAt = now();
    if (wakeTimer) scheduleCheck();
  }

  function setInGame(active) {
    const next = !!active;
    const was = inGame;
    inGame = next;
    if (was && !inGame) lastActivityAt = now();
    scheduleCheck();
  }

  function enqueue(name, fn) {
    if (disposed || typeof fn !== 'function') return false;
    const key = String(name || 'job-' + queue.length);
    if (queuedNames.has(key)) return false;
    queuedNames.add(key);
    queue.push({ name: key, fn });
    scheduleCheck();
    return true;
  }

  function waitStage3() {
    if (isStage3Ready()) {
      if (queue.length > 0 && !draining) drainQueue();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      stage3Waiters.push(resolve);
      scheduleCheck();
    });
  }

  function waitBackgroundIdle() {
    if (isBackgroundQuiet()) return Promise.resolve();
    return new Promise(resolve => {
      bgIdleWaiters.push(resolve);
      scheduleCheck();
    });
  }

  async function withManualShotLookup(fn) {
    manualShotDepth++;
    try {
      return await fn();
    } finally {
      manualShotDepth = Math.max(0, manualShotDepth - 1);
    }
  }

  /**
   * D4: envolve as fontes do moreShots (ss, lr, igdb) com circuit-breaker na sessão.
   * Na 1ª falha de lista/rede em execução de fundo, desliga aquela fonte pelo resto da sessão
   * de fundo (consultas manuais ao abrir Detalhes continuam tentando).
   */
  function wrapShotSources(sources) {
    if (!Array.isArray(sources)) return [];
    return sources.map(src => {
      if (!src || typeof src !== 'object') return src;
      let tripped = false;
      return {
        ...src,
        ready() {
          if (tripped && manualShotDepth === 0) return false;
          return typeof src.ready === 'function' ? !!src.ready() : true;
        },
        async find(sysId, game) {
          try {
            return await src.find(sysId, game);
          } catch (err) {
            if (manualShotDepth === 0 && !tripped) {
              tripped = true;
              log('[fork:boot] moreShots circuit-breaker: fonte "' + (src.id || '?') + '" pausada nesta sessão (' + ((err && err.message) || err) + ')');
            }
            throw err;
          }
        },
        _isTripped: () => tripped,
        _resetBreaker: () => { tripped = false; }
      };
    });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    queue.length = 0;
    queuedNames.clear();
    if (wakeTimer) {
      clearTimer(wakeTimer);
      wakeTimer = null;
    }
    flushWaiters();
  }

  return {
    setProfileGate,
    markProfileReady,
    onUserActivity,
    setInGame,
    enqueue,
    waitStage3,
    waitBackgroundIdle,
    withManualShotLookup,
    wrapShotSources,
    isStage3Ready,
    dispose,
    _state: () => ({
      profileReady,
      profileGateKnown,
      inGame: gameBusy(),
      queued: queue.map(q => q.name),
      idleElapsedMs: Math.max(0, now() - lastActivityAt)
    })
  };
}

module.exports = {
  createBootCoordinator
};
