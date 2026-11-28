'use strict';
// [FORK] One way to tell "the same game" by its name, for every module that matches games across sources (library,
// Playnite sessions, capture folders, Hub, Save Vault). Each module had its own normalizer and they disagreed: the Hub
// showed REANIMAL's 6 h while the game page showed none, and its prints were not found (28/11/2026).
// New matching code uses this file; the older normalizers (hub-sync normalizeName, playnite-import norm,
// activity normKey for de-duplication) move here one at a time, each with its own test.

/** "Batman™: Arkham Knight" -> "batmanarkhamknight"; "Ōkami" -> "okami". Case, accents, symbols and spaces ignored. */
function titleKey(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * The game part of a capture file name: "REANIMAL_2026-02-14 11_02_37.png" -> "reanimal".
 * Everything from the date on (YYYY-MM-DD with -, _ or .) and the extension are dropped.
 */
function fileGameKey(fileName) {
  return titleKey(String(fileName == null ? '' : fileName)
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[ _-]+\d{4}[-_.]\d{2}[-_.]\d{2}.*$/, ''));
}

module.exports = { titleKey, fileGameKey };
