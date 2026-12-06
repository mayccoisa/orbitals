'use strict';
// [FORK] t() do processo principal (docs/MEGA-ATUALIZACAO-PLAN.md M4 e M8). Mesma regra do renderer
// (renderer/fork/util/i18n.js): o texto em português é a chave, e o dicionário de cada idioma mora em
// main/fork/i18n/<idioma>.js. Serve notificação do Windows, diálogo, menu e erro que chega à tela.
// Log fica em português, sem t(). O idioma vem de ui.language da config atual, lido a cada chamada, então
// trocar o idioma nas Configurações vale para o próximo texto sem reiniciar. Texto sem tradução cai no pt.
// t('Texto'), t('{n} de {total}', { n, total }), plural t({ one: '1 jogo', other: '{n} jogos' }, { n }).

const DICTS = Object.create(null);
let getCfg = null;

function configurar(fn) { getCfg = typeof fn === 'function' ? fn : null; }

function atual() {
  let lang = 'pt';
  try { const c = getCfg && getCfg(); lang = (c && c.ui && c.ui.language) || 'pt'; } catch { /* config ainda não carregou */ }
  return String(lang).toLowerCase().slice(0, 2) === 'en' ? 'en' : 'pt';
}

function dicionario(lang) {
  if (lang === 'pt') return null;
  if (!(lang in DICTS)) {
    try { DICTS[lang] = require(`./i18n/${lang}.js`); } catch { DICTS[lang] = null; }
  }
  return DICTS[lang];
}

function preencher(s, params) {
  if (!params) return s;
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m));
}

function t(chave, params) {
  let k = chave;
  if (chave && typeof chave === 'object') k = params && Number(params.n) === 1 ? chave.one : chave.other;
  const d = dicionario(atual());
  const txt = d && Object.prototype.hasOwnProperty.call(d, k) ? d[k] : k;
  return preencher(txt, params);
}

module.exports = { t, atual, configurar };
