'use strict';
// [FORK] escape de HTML do fork; carrega antes de tudo (ipc-security §6).
window.FORK_ESC = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

// URL externa: só https:, bsfile: ou data: imagem
window.FORK_SAFE_URL = u => {
  const s = String(u || '').trim();
  return /^(https:|bsfile:|data:image\/)/i.test(s) ? s : '';
};

// 1 chamada ao parar de digitar
window.FORK_DEBOUNCE = (fn, ms = 200) => {
  let t = null;
  const d = (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  d.cancel = () => clearTimeout(t);
  return d;
};
