'use strict';
// [FORK] Filtro de idioma das Notícias (docs/CONSOLE-AJUSTES-PLAN.md, ajuste 2a): só português, inglês e espanhol.
// Puro e síncrono, roda na coleta (news.js), nunca no render. Duas regras:
// 1) o campo de idioma da fonte, quando existe, manda (pt, en, es passam; outro idioma sai);
// 2) o texto: letras de alfabeto não latino (cirílico, grego, árabe, hebraico, CJK, coreano, tailandês, devanágari)
//    acima de 15% das letras derrubam a notícia, e um texto latino com cara clara de alemão, francês, italiano ou
//    polonês (palavras funcionais) também sai.

const ALLOWED = new Set(['pt', 'en', 'es']);
const NON_LATIN = /[Ͱ-ϿЀ-ԯ֐-׿؀-ۿݐ-ݿऀ-ॿ฀-๿ᄀ-ᇿ぀-ヿ㐀-䶿一-鿿가-힯ｦ-ﾟ]/g;
const LATIN = /[A-Za-zÀ-ɏ]/g;
const OK_WORDS = new Set(('the and of to in is for with on that this are was you from new game games update ' +
  'o a os as de do da dos das em no na que para com um uma por mais jogo jogos não é ' +
  'el la los las del en que por con un una para es más juego juegos y se lo al').split(' '));
const OTHER_WORDS = new Set(('der die das und ist nicht mit für auf ein eine den dem des sich auch wird ' +
  'le les et est une pour dans qui sur pas avec du au ce sont ' +
  'il di che non per una sono della gli nel alla ' +
  'i w na z się nie jest do że od jak').split(' '));

function langOfField(lang) {
  const l = String(lang || '').trim().toLowerCase();
  return l ? l.split(/[-_]/)[0] : '';
}

function textLooksAllowed(text) {
  const t = String(text || '');
  const non = (t.match(NON_LATIN) || []).length;
  const lat = (t.match(LATIN) || []).length;
  if (non + lat === 0) return true;
  if (non / (non + lat) > 0.15) return false;
  const words = t.toLowerCase().split(/[^a-zÀ-ɏ]+/).filter(Boolean);
  if (words.length < 12) return true;
  let ok = 0, other = 0;
  for (const w of words) { if (OK_WORDS.has(w)) ok++; else if (OTHER_WORDS.has(w)) other++; }
  return !(other >= 4 && other > ok * 1.5);
}

// item: { lang, title, summary, body }
function isAllowedNews(item) {
  if (!item) return false;
  const l = langOfField(item.lang);
  if (l && !ALLOWED.has(l)) return false;
  return textLooksAllowed(`${item.title || ''} ${String(item.summary || item.body || '').slice(0, 600)}`);
}

module.exports = { isAllowedNews, textLooksAllowed, langOfField, ALLOWED };
