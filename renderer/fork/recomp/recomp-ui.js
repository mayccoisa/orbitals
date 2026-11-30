'use strict';
// [FORK] Recompilações (docs/RECOMP-LAUNCHER-PLAN.md, slice 2): the "Atualizar" badge on a recomp's card, the version
// facts and the "Atualizar no RecompLauncher" button on its page. Main sends each recomp with `recomp`
// ({ version, latest, update, platforms, genres, released, blurb }); the button asks main to open RecompLauncher
// (never a path from here).
window.FORK_RECOMP = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const info = g => (g && g.recomp && typeof g.recomp === 'object' ? g.recomp : null);
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;

  // the same badge the Steam downloads use for "update required" (fkdl-card-badge is-upd)
  function badgeHtml(g) {
    const r = info(g);
    return r && r.update ? `<span class="fkdl-card-badge is-upd" title="Versão ${esc(r.latest)} disponível">Atualizar</span>` : '';
  }

  // extra lines for the page's fact sheet, plus a description and genres when the library has none
  function facts(g) {
    const r = info(g);
    if (!r) return null;
    const out = [];
    if (r.version) out.push(['Versão', r.update && r.latest ? `${r.version} → ${r.latest} disponível` : r.version]);
    if (r.platforms && r.platforms.length) out.push(['Plataforma original', r.platforms.join(', ')]);
    return { facts: out, blurb: r.blurb || '', genres: Array.isArray(r.genres) ? r.genres : [], released: r.released || '' };
  }

  function actionHtml(g) {
    const r = info(g);
    if (!r || !r.update) return '';
    return `<button type="button" class="fkc-btn fkg-recomp-update" data-recomp-update data-fx data-fx-group="game-actions" data-fx-id="game-recomp-update" data-fx-hints="ok:Abrir o RecompLauncher;lbrb:Trocar de aba;back:Fechar"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg><span>Atualizar para ${esc(r.latest)}</span></button>`;
  }

  // -> the text the button shows afterwards (the result is said where the user is looking)
  async function openLauncher() {
    const a = api();
    if (!a || !a.recompOpenLauncher) return 'Indisponível nesta versão';
    try {
      const res = await a.recompOpenLauncher();
      return res && res.ok === false ? (res.error || 'Não deu para abrir o RecompLauncher') : 'RecompLauncher aberto: atualize por lá';
    } catch (e) {
      console.warn('[fork:recomp] abrir o RecompLauncher falhou:', e.message);
      return 'Não deu para abrir o RecompLauncher';
    }
  }

  function wire(el) {
    const btn = el && el.querySelector('[data-recomp-update]');
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = '1';
    btn.addEventListener('click', async () => {
      if (btn.getAttribute('aria-busy') === 'true') return;
      const label = btn.querySelector('span');
      btn.setAttribute('aria-busy', 'true');
      if (label) label.textContent = 'Abrindo o RecompLauncher…';
      const msg = await openLauncher();
      btn.removeAttribute('aria-busy');
      if (label) label.textContent = msg;
    });
  }

  return { badgeHtml, facts, actionHtml, wire, openLauncher };
})();
