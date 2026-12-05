'use strict';
// [FORK] Nome limpo a partir do nome do arquivo ou da pasta do jogo (sugestão do teclado na tela, Renomear e busca de
// imagens). Função pura: troca ponto e sublinhado por espaço e tira o que é marca de distribuição, não nome do jogo
// (Build.123456, v1.2.3, -GOG, Repack, [FitGirl], extensão). Ex.: Cardaire.Eternal.Aces.Build.26909838 vira
// "Cardaire Eternal Aces". Devolve '' quando não sobra nada.
(function (root) {
  const TAGS = 'GOG|Repack|FitGirl|DODI|ElAmigos|CODEX|PLAZA|SKIDROW|EMPRESS|RUNE|TENOKE|FLT|DARKSIDERS|RELOADED|PROPHET|CPY|Portable|DRM[\\s._-]*Free|MULTi\\d*|x64|x86|Steam[\\s._-]*Rip';
  const SEP = '[\\s._-]';
  const START = '(?<![A-Za-z0-9])'; // começo de palavra que aceita sublinhado antes (Hollow_Knight_v1.5)
  const RULES = [
    /\[[^\]]*\]|\{[^}]*\}/g,                                                     // [FitGirl], {DODI}
    /\.(exe|iso|zip|rar|7z|lnk|bat|cmd)$/i,                                     // extensão
    new RegExp(`\\((?:[^)]*(?:${TAGS}|build|v\\d)[^)]*)\\)`, 'gi'),              // (FitGirl Repack), (v1.0)
    new RegExp(`${SEP}*${START}build${SEP}*\\d+\\b`, 'gi'),                      // Build.26909838, Build 123456
    new RegExp(`${SEP}*${START}v\\d+(?:[._]\\d+)*[a-z]?(?![A-Za-z0-9])`, 'gi'),  // v1.2.3, _v1.5
    new RegExp(`${SEP}*${START}(?:${TAGS})(?![A-Za-z0-9])`, 'gi'),               // -GOG, Repack
  ];

  function cleanTitle(raw) {
    let s = String(raw == null ? '' : raw);
    for (const re of RULES) s = s.replace(re, ' ');
    s = s.replace(/[._]+/g, ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
    return s.replace(/^[-–:,\s]+|[-–:,\s]+$/g, '').trim();
  }

  const api = { cleanTitle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GAME_TITLE = api;
})(typeof window !== 'undefined' ? window : globalThis);
