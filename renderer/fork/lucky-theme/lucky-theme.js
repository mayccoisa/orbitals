'use strict';
// [FORK] Tema Raro de sessão ("Lucky Day") inspirado no Aniki ReMake.
// Variantes:
//   - 'aureum' (Aureum Rift — dourado/obsidiana + Montserrat)
//   - 'matrix' (Matrix Terminal — verde terminal + Monofonto)
// Carregado sob demanda pelo manager.js (0 KB no startup). O CSS e as fontes só são injetados
// no documento quando o tema raro é ativado. Dura apenas nesta sessão (nunca sobrescreve o tema salvo).
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)));

  const VARIANTS = {
    aureum: { id: 'aureum', name: 'Aureum Rift', weight: 0.70 },
    matrix: { id: 'matrix', name: 'Matrix Terminal', weight: 0.30 }
  };
  const DEFAULT_CHANCE = 0.08; // 8% por sessão (raro, mas alcançável)
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'];

  let activeVariant = null;
  let rolledThisSession = false;
  let cssLoaded = false;
  let badgeEl = null;
  let bannerEl = null;
  let bannerTimer = null;
  let konamiIdx = 0;
  let keyBound = false;
  let listeners = new Set();

  function getCfg() {
    const br = root.BS_FORK_BRIDGE;
    return (br && br.getConfig && br.getConfig()) || {};
  }

  function isEnabledByCfg() {
    const cfg = getCfg();
    return !(cfg && cfg.ui && cfg.ui.luckyThemeEnabled === false);
  }

  function ensureCss() {
    if (cssLoaded || typeof document === 'undefined' || !document.head) return;
    if (document.querySelector('link[data-fk-lucky-css]')) { cssLoaded = true; return; }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'fork/lucky-theme/lucky-theme.css';
    link.setAttribute('data-fk-lucky-css', '1');
    document.head.appendChild(link);
    cssLoaded = true;
  }

  function playChime(variant) {
    try {
      const cfg = getCfg();
      if (cfg && cfg.ui && cfg.ui.mute) return;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const now = ctx.currentTime;
      const notes = variant === 'matrix' ? [330, 440, 659.25, 880] : [293.66, 440, 554.37, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = variant === 'matrix' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.075);
        gain.gain.setValueAtTime(0.0001, now + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.075 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.52);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.56);
      });
      setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 1200);
    } catch { /* áudio indisponível */ }
  }

  function removeBanner() {
    clearTimeout(bannerTimer);
    bannerTimer = null;
    if (!bannerEl) return;
    const el = bannerEl;
    bannerEl = null;
    el.classList.add('is-out');
    setTimeout(() => { try { el.remove(); } catch { /* ignore */ } }, 250);
  }

  function showBanner(variant) {
    if (typeof document === 'undefined' || !document.body) return;
    removeBanner();
    const info = VARIANTS[variant];
    if (!info) return;
    const el = document.createElement('div');
    el.className = 'fk-lucky-banner';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div class="fk-lucky-ico" aria-hidden="true">✦</div>
      <div style="flex:1;min-width:0">
        <div class="fk-lucky-kicker">${esc(t('VOCÊ DEU SORTE'))}</div>
        <div class="fk-lucky-title">${esc(t('Tema oculto {nome} ativado', { nome: info.name }))}</div>
        <div class="fk-lucky-desc">${esc(t('Você ativou um evento raro de sorte. Este tema oculto fica ativo apenas nesta sessão.'))}</div>
      </div>
      <button type="button" class="fk-lucky-close" aria-label="${esc(t('Fechar'))}">✕</button>
    `;
    const btn = el.querySelector('.fk-lucky-close');
    if (btn) btn.addEventListener('click', removeBanner);
    document.body.appendChild(el);
    bannerEl = el;
    bannerTimer = setTimeout(removeBanner, 6500);
  }

  function confirmDeactivate() {
    if (!activeVariant || typeof document === 'undefined') return;
    if (document.querySelector('.fk-lucky-confirm')) return;
    const info = VARIANTS[activeVariant] || { name: '' };
    const back = document.createElement('div');
    back.className = 'fk-modal-backdrop fk-lucky-confirm';
    const close = () => {
      document.removeEventListener('keydown', onKey);
      back.remove();
    };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    back._fkClose = close;
    back.addEventListener('click', e => { if (e.target === back) close(); });
    back.innerHTML = `
      <div class="fk-modal narrow fk-lucky-modal" role="dialog" aria-modal="true" aria-label="${esc(t('Sair do tema oculto?'))}">
        <div class="fk-modal-head">
          <h2>${esc(t('Sair do tema oculto?'))}</h2>
        </div>
        <p class="fk-lucky-modal-txt">${esc(t('O tema {nome} fica ativo apenas nesta sessão. Se sair agora, o Orbitals volta para o tema padrão.', { nome: info.name }))}</p>
        <div class="fk-lucky-modal-acts">
          <button type="button" class="fk-btn" data-lk-stay="1">${esc(t('Continuar com o tema'))}</button>
          <button type="button" class="fk-btn primary" data-lk-leave="1">${esc(t('Voltar ao tema padrão'))}</button>
        </div>
      </div>
    `;
    back.querySelector('[data-lk-stay]').addEventListener('click', close);
    back.querySelector('[data-lk-leave]').addEventListener('click', () => { close(); deactivate(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
  }

  function syncBadge() {
    if (typeof document === 'undefined' || !document.body) return;
    if (!activeVariant) {
      if (badgeEl) { badgeEl.remove(); badgeEl = null; }
      return;
    }
    const info = VARIANTS[activeVariant];
    if (!badgeEl) {
      badgeEl = document.createElement('button');
      badgeEl.type = 'button';
      badgeEl.className = 'fk-lucky-badge';
      badgeEl.addEventListener('click', () => confirmDeactivate());
    }
    const slot = !document.body.classList.contains('fkc-console-theme') && document.querySelector('[data-lucky-slot]');
    if (slot) {
      badgeEl.classList.add('is-docked');
      if (badgeEl.parentNode !== slot) slot.appendChild(badgeEl);
    } else {
      badgeEl.classList.remove('is-docked');
      if (badgeEl.parentNode !== document.body) document.body.appendChild(badgeEl);
    }
    badgeEl.title = t('Sessão de sorte ativada · clique para voltar ao tema padrão');
    badgeEl.innerHTML = `<span aria-hidden="true">✦</span><span>${esc(t('TEMA OCULTO · {nome}', { nome: info.name }))}</span>`;
  }

  function notify() {
    const snap = state();
    for (const fn of listeners) {
      try { fn(snap); } catch { /* listener error */ }
    }
  }

  function activate(variant, opts = {}) {
    const key = VARIANTS[variant] ? variant : 'aureum';
    activeVariant = key;
    ensureCss();
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.luckyTheme = key;
    }
    syncBadge();
    if (opts.banner !== false) showBanner(key);
    if (opts.sound !== false) playChime(key);
    notify();
    return state();
  }

  function deactivate() {
    if (!activeVariant) return state();
    activeVariant = null;
    removeBanner();
    if (typeof document !== 'undefined' && document.documentElement) {
      delete document.documentElement.dataset.luckyTheme;
    }
    syncBadge();
    notify();
    return state();
  }

  // Sorteio raro de sessão (não altera config salva; roda uma vez por sessão salvo forceRoll)
  function roll(opts = {}) {
    if (rolledThisSession && !opts.forceRoll) return state();
    if (!opts.ignoreConfig && !isEnabledByCfg()) return state();
    rolledThisSession = true;
    const rng = typeof opts.random === 'function' ? opts.random : Math.random;
    const chance = Number.isFinite(Number(opts.chance)) ? Number(opts.chance) : DEFAULT_CHANCE;
    if (rng() >= chance) return state();
    const pick = rng() < VARIANTS.aureum.weight ? 'aureum' : 'matrix';
    return activate(pick, { banner: opts.banner !== false, sound: opts.sound !== false });
  }

  function onKeyDown(e) {
    if (!e || !e.key) return;
    if (e.key === KONAMI[konamiIdx]) {
      konamiIdx++;
      if (konamiIdx >= KONAMI.length) {
        konamiIdx = 0;
        const next = activeVariant === 'aureum' ? 'matrix' : 'aureum';
        activate(next, { banner: true, sound: true });
      }
    } else {
      konamiIdx = e.key === KONAMI[0] ? 1 : 0;
    }
  }

  function init() {
    if (!keyBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', onKeyDown, true);
      keyBound = true;
    }
    roll();
  }

  function state() {
    return {
      active: !!activeVariant,
      variant: activeVariant,
      name: activeVariant && VARIANTS[activeVariant] ? VARIANTS[activeVariant].name : '',
      enabled: isEnabledByCfg()
    };
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function _resetForTests() {
    deactivate();
    rolledThisSession = false;
    konamiIdx = 0;
  }

  const api = {
    VARIANTS,
    init,
    roll,
    activate,
    deactivate,
    syncBadge,
    state,
    onChange,
    _resetForTests
  };

  root.FORK_LUCKY_THEME = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
