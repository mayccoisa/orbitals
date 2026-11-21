'use strict';
// [FORK] HTML escaping for every fork screen. Loaded before the other fork scripts, so no module ever
// falls back to "no escaping" (see .claude/skills/ipc-security §6).
window.FORK_ESC = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

// a URL from outside data may only be https:, bsfile: or a data: image
window.FORK_SAFE_URL = u => {
  const s = String(u || '').trim();
  return /^(https:|bsfile:|data:image\/)/i.test(s) ? s : '';
};

// one call after the user stops typing
window.FORK_DEBOUNCE = (fn, ms = 200) => {
  let t = null;
  const d = (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  d.cancel = () => clearTimeout(t);
  return d;
};
