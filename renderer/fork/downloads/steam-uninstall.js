'use strict';
// [FORK] Desinstalar jogo da Steam, nos dois modos: confirma aqui, a Steam confirma de novo e apaga. Quando o jogo some
// da Steam, a Biblioteca é relida e o perfil aberto dele fecha. Janela: util/confirm.js, na versão larga.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : (p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k);
  const fork = () => (root.boxshelf && root.boxshelf.fork) || {};
  const appidOf = g => { const m = /^steam-(\d{1,10})$/.exec(String((g && g.id) || '')); return m ? m[1] : ''; };
  const can = g => !!(g && g.kind === 'steam' && g.installed !== false && appidOf(g) && fork().steamUninstall);

  function size(b) {
    const gb = Number(b) / 1073741824;
    return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round(Number(b) / 1048576))} MB`;
  }

  async function open(game) {
    if (!can(game) || !root.FORK_CONFIRM) return;
    const yes = await root.FORK_CONFIRM.ask({
      title: t('Desinstalar {jogo}?', { jogo: game.title || '' }), action: t('Desinstalar'), wide: true,
      text: game.sizeBytes > 0 ? t('A Steam apaga os arquivos do jogo deste PC e libera {b}. Ele continua na sua conta e pode ser instalado de novo.', { b: size(game.sizeBytes) }) : t('A Steam apaga os arquivos do jogo deste PC. Ele continua na sua conta e pode ser instalado de novo.'),
      note: t('Saves que ficam dentro da pasta do jogo podem ser apagados junto. A Steam pede a confirmação final.')
    });
    if (!yes) return;
    const say = x => { if (root.BS_FORK_BRIDGE && root.BS_FORK_BRIDGE.toast) root.BS_FORK_BRIDGE.toast(x); };
    try {
      const r = await fork().steamUninstall(appidOf(game));
      say(r && r.ok ? t('Confirme na janela da Steam.') : t('A Steam não tem este jogo instalado neste PC.'));
    } catch (err) {
      console.warn('[fork:steam-uninstall]', err && err.message);
      say(t('Não foi possível abrir a Steam. Tente de novo.'));
    }
  }

  function onDone(p) {
    const id = p && p.gameId, b = root.BS_FORK_BRIDGE;
    if (!id) return;
    const C = root.FORK_CONSOLE_GAME;
    if (C && C.currentGameId && C.currentGameId() === id) { if (root.FORK_MODAL) root.FORK_MODAL.closeAll(); C.close(true); }
    const D = root.FORK_DESKTOP_GAME, hub = root.FORK_LAYOUT_RECOMP_HUB;
    if (D && D.currentGameId && D.currentGameId() === id && hub && hub.closeGame) { if (root.FORK_MODAL) root.FORK_MODAL.closeAll(); hub.closeGame(); }
    if (b && b.rescanLibrary) reread(b, id, 3).catch(e => console.warn('[fork:steam-uninstall] reler biblioteca:', e && e.message));
  }

  // uma varredura que começou antes de o jogo sumir ainda o devolve: confere e relê
  async function reread(b, id, left) {
    await b.rescanLibrary();
    if (left > 1 && b.getShelves().some(s => s && (s.games || []).some(g => g && g.id === id))) {
      await new Promise(r => setTimeout(r, 1500));
      return reread(b, id, left - 1);
    }
    return null;
  }

  const api = { can, open, size, reread };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.FORK_STEAM_UNINSTALL = api;
  if (fork().onSteamUninstalled) fork().onSteamUninstalled(onDone);
})(typeof window !== 'undefined' ? window : globalThis);
