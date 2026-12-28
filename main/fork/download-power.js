'use strict';
// [FORK] Impede o Windows de suspender enquanto houver qualquer download ativo
// (Steam, Recomp, Fan Games, Repacks) e libera assim que todos terminarem.

function createDownloadPowerLease({ powerSaveBlocker, log = () => {} } = {}) {
  const active = new Set();
  let blockerId = null;

  function sync() {
    if (!powerSaveBlocker) return;
    const need = active.size > 0;
    if (need && blockerId === null) {
      try {
        blockerId = powerSaveBlocker.start('prevent-app-suspension');
        log('[fork:power] mantendo PC acordado durante downloads:', [...active].join(', '));
      } catch (e) {
        log('[fork:power] falha ao ativar powerSaveBlocker:', e.message);
      }
    } else if (!need && blockerId !== null) {
      try {
        if (typeof powerSaveBlocker.isStarted !== 'function' || powerSaveBlocker.isStarted(blockerId)) {
          powerSaveBlocker.stop(blockerId);
        }
        log('[fork:power] downloads encerrados: suspensão liberada');
      } catch (e) {
        log('[fork:power] falha ao liberar powerSaveBlocker:', e.message);
      }
      blockerId = null;
    }
  }

  function setBusy(source, busy) {
    const key = String(source || '').trim();
    if (!key) return false;
    if (busy) active.add(key);
    else active.delete(key);
    sync();
    return active.size > 0;
  }

  function dispose() {
    active.clear();
    sync();
  }

  return {
    setBusy,
    dispose,
    isActive: () => blockerId !== null,
    sources: () => [...active]
  };
}

module.exports = { createDownloadPowerLease };
