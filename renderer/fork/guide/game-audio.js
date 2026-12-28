'use strict';
// [FORK] Localiza automaticamente a sessão de áudio do jogo em execução para
// exibir o slider "Volume do jogo" direto no Guia (sem caçar na lista de apps).
(function (root) {
  const SELF_RE = /^(orbitals|boxshelf|electron|system|audiodg|svchost)/i;
  const norm = s => String(s || '').toLowerCase().replace(/\.exe$/i, '').replace(/[^a-z0-9]+/g, '');

  function findGameAudioSession(sessions, info = {}) {
    if (!Array.isArray(sessions) || !sessions.length || !info || !info.inGame) return null;
    const pid = Number(info.gamePid || info.pid || 0);
    if (pid > 0) {
      const byPid = sessions.find(s => s && Number(s.pid) === pid);
      if (byPid) return byPid;
    }
    const candidates = [info.emuName, info.emuKind, info.exe, info.title]
      .map(norm)
      .filter(s => s.length >= 3);
    if (candidates.length) {
      for (const s of sessions) {
        if (!s || SELF_RE.test(String(s.name || ''))) continue;
        const sn = norm(s.name);
        if (!sn) continue;
        if (candidates.some(c => sn === c || sn.includes(c) || c.includes(sn))) return s;
      }
    }
    // Fallback: se só há 1 sessão ativa não-Orbitals enquanto um jogo está aberto, é muito provavelmente o jogo
    const nonSelf = sessions.filter(s => s && !SELF_RE.test(String(s.name || '')));
    const activeNonSelf = nonSelf.filter(s => s.active);
    if (activeNonSelf.length === 1) return activeNonSelf[0];
    return null;
  }

  const api = { findGameAudioSession };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GUIDE_GAME_AUDIO = api;
})(typeof window !== 'undefined' ? window : globalThis);
