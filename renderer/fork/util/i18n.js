'use strict';
// [FORK] Idioma (M4). Chave = texto pt: t('{n} de {total}', { n, total }); plural t({ one, other }, { n }), cada forma é chave.
// Outro idioma: fork/i18n/<id>.js + linha em LANGS + main/fork/idioma.js. Sem dicionário, pt.
window.FORK_I18N = (() => {
  const LANGS = [{ id: 'pt', name: 'Português (Brasil)' }, { id: 'en', name: 'English' }];
  const D = window.FORK_I18N_DICT = window.FORK_I18N_DICT || {}, w = window.boxshelf && window.boxshelf.lang;
  const lang = LANGS.some(l => l.id === w) ? w : 'pt';
  if (lang !== 'pt' && !D[lang] && document.readyState === 'loading') document.write(`<script src="fork/i18n/${lang}.js"><\/script>`);
  const t = (k, p) => {
    if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other;
    const s = D[lang] && D[lang][k] || k;
    return p ? String(s).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : s;
  };
  const current = () => D[lang] ? lang : 'pt';
  // grava uma cópia e só aplica na config da tela depois de salvar; erro vira log e devolve false
  async function set(id) {
    const b = window.BS_FORK_BRIDGE, c = b && b.getConfig && b.getConfig();
    if (!LANGS.some(l => l.id === id) || id === current() || !c || !c.ui) return false;
    try {
      await window.boxshelf.saveConfig({ ...c, ui: { ...c.ui, language: id } });
    } catch (e) {
      console.warn('[fork:i18n] não salvou o idioma:', e && e.message);
      return false;
    }
    c.ui.language = id;
    window.boxshelf.langReload(); return true;
  }
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
  return { t, set, current, langs: () => LANGS.slice() };
})();
