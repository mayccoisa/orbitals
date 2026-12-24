'use strict';
// [FORK] O que o Navegador guarda (docs/APPS-CONSOLE-PLAN.md, fatia 5): favoritos e as últimas páginas, num arquivo
// pequeno na pasta de dados. Sem rede e sem página: quem abre é o web-apps.js.
const fsp = require('fs').promises;
const path = require('path');

const MAX_FAV = 60, MAX_RECENT = 8;

/** O que foi digitado vira endereço, ou uma busca quando não parece um. */
function toUrl(text) {
  const s = String(text || '').trim().slice(0, 2000);
  if (!s) return '';
  const local = /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]|$)/i.test(s);
  const site = /^[^\s/?#:@]+\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(s);
  const full = /^https?:\/\//i.test(s) ? s : local ? 'http://' + s : site ? 'https://' + s : '';
  try {
    const u = new URL(full);
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password) return u.href;
  } catch { /* não é endereço: vira busca */ }
  return 'https://www.google.com/search?q=' + encodeURIComponent(s);
}
const clean = p => {
  const url = p && typeof p.url === 'string' && /^https?:\/\//i.test(p.url) && p.url.length <= 2000 ? toUrl(p.url) : '';
  return url ? { url, title: String(p.title || '').trim().slice(0, 120) || new URL(url).hostname } : null;
};

function createBrowserStore({ dataDir, log = () => {} }) {
  const file = path.join(dataDir, 'browser.json');
  let data = null, saving = Promise.resolve();

  async function load() {
    if (data) return data;
    let raw = {};
    try { raw = JSON.parse(await fsp.readFile(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') log('[fork:web] favoritos não lidos', e.message); }
    const list = (l, max) => (Array.isArray(l) ? l : []).map(clean).filter(Boolean).slice(0, max);
    if (!data) data = { favorites: list(raw && raw.favorites, MAX_FAV), recent: list(raw && raw.recent, MAX_RECENT) };
    return data;
  }
  function save() {
    const text = JSON.stringify(data, null, 1);
    saving = saving.then(async () => {
      const tmp = file + '.tmp';
      await fsp.writeFile(tmp, text, 'utf8');
      await fsp.rename(tmp, file);
    }).catch(e => log('[fork:web] favoritos não gravados', e.message));
    return saving;
  }

  return {
    async state() { const d = await load(); return { favorites: d.favorites.map(x => ({ ...x })), recent: d.recent.map(x => ({ ...x })) }; },
    async favorite(page, on) {
      const d = await load(), p = clean(page);
      if (!p) return false;
      const rest = d.favorites.filter(x => x.url !== p.url);
      if (on && rest.length >= MAX_FAV) return false;
      d.favorites = on ? [...rest, p] : rest;
      await save();
      return true;
    },
    /** A última página de cada site: a lista serve para voltar, não para vigiar. */
    async visited(page) {
      const d = await load(), p = clean(page);
      if (!p) return;
      const host = new URL(p.url).hostname;
      if (d.recent[0] && d.recent[0].url === p.url && d.recent[0].title === p.title) return;
      d.recent = [p, ...d.recent.filter(x => new URL(x.url).hostname !== host)].slice(0, MAX_RECENT);
      await save();
    },
    async forget() { const d = await load(); d.recent = []; await save(); }
  };
}

module.exports = { createBrowserStore, toUrl };
