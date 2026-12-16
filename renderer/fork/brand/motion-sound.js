'use strict';
// [FORK] Subtle synthesized console sound cues for Orbitals boot & game launch.
// A assinatura de abertura é local. Os demais sons são sintetizados.
(function (root) {
  const STORAGE_KEY = 'orbitalsMotionSound';
  let ctx = null;
  let suspendTimer = 0;

  function isEnabled() {
    try {
      if (root.localStorage && root.localStorage.getItem(STORAGE_KEY) === 'off') return false;
    } catch (e) {
      console.warn('[fork:motion-sound] localStorage read failed:', e.message);
    }
    if (typeof document !== 'undefined') {
      const vol = document.getElementById('vol');
      if (vol && vol.classList.contains('muted')) return false;
      const range = document.getElementById('volRange');
      if (range && Number(range.value) === 0) return false;
    }
    return true;
  }

  function setEnabled(on) {
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
      }
    } catch (e) {
      console.warn('[fork:motion-sound] localStorage write failed:', e.message);
    }
  }

  function currentGainScale() {
    if (typeof document !== 'undefined') {
      const range = document.getElementById('volRange');
      if (range && range.value !== '') {
        const v = Number(range.value);
        if (Number.isFinite(v)) return Math.max(0, Math.min(1, v));
      }
    }
    return 0.7;
  }

  function ensureCtx() {
    if (!isEnabled()) return null;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      if (!ctx) ctx = new AC({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch (e) {
      console.warn('[fork:motion-sound] AudioContext unavailable:', e.message);
      return null;
    }
  }

  function scheduleSuspend(afterMs) {
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => {
      if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
        ctx.suspend().catch(() => {});
      }
    }, afterMs);
  }

  function tone(c, scale, freq, startOffset, duration, gainPeak, type, attack=0.024) {
    const peak = gainPeak * scale;
    if (peak <= 0.0005) return;
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  // A trilha começa junto com a animação. Nunca bloquear a entrada por causa do áudio.
  const bootUrl = root.document?.currentScript?.src
    ? new URL('eclipse.ogg', root.document.currentScript.src).href : null;
  let music = null;
  function prepareBoot() {
    if (!music && bootUrl && root.Audio && isEnabled()) {
      music = new root.Audio(bootUrl);
      music.preload = 'auto';
    }
  }

  function playBoot() {
    if (!isEnabled()) return;
    try {
      prepareBoot();
      if (!music) return;
      const track = music;
      music = null;
      const volume = currentGainScale();
      track.volume = volume;
      track.play().catch(error => {
        if (error.name !== 'AbortError') console.warn('[fork:motion-sound] abertura:', error.message);
      });
      let stopped = false;
      return () => {
        if (stopped || track.ended) return;
        stopped = true;
        const start = root.performance.now();
        function fade() {
          const remaining = Math.max(0, 1 - (root.performance.now() - start) / 65);
          track.volume = volume * remaining * remaining;
          if (remaining > 0 && !track.paused) setTimeout(fade, 10);
          else track.pause();
        }
        fade();
      };
    } catch (error) {
      console.warn('[fork:motion-sound] abertura:', error.message);
    }
  }

  function playLaunchStart() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 220.00, 0.00, 0.24, 0.055, 'sine');
      tone(c, scale, 329.63, 0.05, 0.34, 0.048, 'triangle');
      scheduleSuspend(650);
    } catch (e) {
      console.warn('[fork:motion-sound] playLaunchStart failed:', e.message);
    }
  }

  function playLaunchReady() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 440.00, 0.00, 0.26, 0.045, 'sine');
      tone(c, scale, 659.25, 0.06, 0.40, 0.050, 'sine');
      scheduleSuspend(600);
    } catch (e) {
      console.warn('[fork:motion-sound] playLaunchReady failed:', e.message);
    }
  }

  function playLaunchError() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 220.00, 0.00, 0.22, 0.052, 'triangle');
      tone(c, scale, 174.61, 0.12, 0.30, 0.052, 'triangle');
      scheduleSuspend(600);
    } catch (e) {
      console.warn('[fork:motion-sound] playLaunchError failed:', e.message);
    }
  }

  // [FORK] Abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md): o drive abrindo, a mídia saindo da caixa
  // e o assentamento. Sintetizado, sem arquivo de áudio, com o mesmo volume e o mesmo mudo do resto.
  function playDriveOpen() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 1240, 0.00, 0.040, 0.026, 'triangle'); // a trava soltando
      tone(c, scale, 146.83, 0.035, 0.22, 0.048, 'sine');   // o peso do mecanismo
      scheduleSuspend(700);
    } catch (e) {
      console.warn('[fork:motion-sound] playDriveOpen failed:', e.message);
    }
  }

  function playMediaRise() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 392.00, 0.00, 0.20, 0.034, 'triangle');
      tone(c, scale, 523.25, 0.09, 0.26, 0.030, 'triangle');
      tone(c, scale, 783.99, 0.18, 0.30, 0.022, 'sine');
      scheduleSuspend(650);
    } catch (e) {
      console.warn('[fork:motion-sound] playMediaRise failed:', e.message);
    }
  }

  function playMediaSeat() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 92.50, 0.00, 0.26, 0.060, 'sine');      // o corpo do console recebendo a mídia
      tone(c, scale, 1046.50, 0.00, 0.030, 0.030, 'triangle'); // o encaixe
      tone(c, scale, 196.00, 0.05, 0.30, 0.036, 'triangle');
      scheduleSuspend(750);
    } catch (e) {
      console.warn('[fork:motion-sound] playMediaSeat failed:', e.message);
    }
  }

  function playPowerClick() {
    const c = ensureCtx();
    if (!c) return;
    const scale = currentGainScale();
    if (scale <= 0) return;
    try {
      tone(c, scale, 1580, 0, 0.018, 0.038, 'triangle', 0.002);
      tone(c, scale, 310, 0.008, 0.055, 0.048, 'triangle', 0.004);
      scheduleSuspend(360);
    } catch (e) {
      console.warn('[fork:motion-sound] playPowerClick failed:', e.message);
    }
  }

  const api = Object.freeze({
    isEnabled,
    setEnabled,
    prepareBoot,
    playBoot,
    playLaunchStart,
    playLaunchReady,
    playLaunchError,
    playDriveOpen,
    playMediaRise,
    playMediaSeat,
    playPowerClick
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ORBITALS_MOTION_SOUND = api;
})(typeof window !== 'undefined' ? window : globalThis);
