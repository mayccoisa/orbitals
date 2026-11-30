'use strict';
// [FORK] Recompilações (docs/RECOMP-LAUNCHER-PLAN.md): badge, page facts and the update button. Main sends `recomp`.
window.FORK_RECOMP = (() => {
  const esc = window.FORK_ESC; // util/esc.js, loaded first
  const info = g => (g && g.recomp && typeof g.recomp === 'object' ? g.recomp : null);
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

  // same badge as Steam's "update required"
  function badgeHtml(g) {
    const r = info(g);
    return r && r.update ? `<span class="fkdl-card-badge is-upd" title="Versão ${esc(r.latest)} disponível">Atualizar</span>` : '';
  }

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
    const hint = r.manual ? 'ok:Extrair e trocar' : 'ok:Abrir o RecompLauncher';
    const label = r.manual ? `Extrair e trocar para ${esc(r.latest)}` : `Atualizar para ${esc(r.latest)}`;
    return `<button type="button" class="fkc-btn fkg-recomp-update" data-recomp-update="${r.manual ? 'manual' : 'launcher'}" data-recomp-id="${esc(g.id)}" data-fx data-fx-group="game-actions" data-fx-id="game-recomp-update" data-fx-hints="${hint};lbrb:Trocar de aba;back:Fechar">${ICON}<span>${label}</span></button>`;
  }

  // -> the button's text afterwards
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
  async function applyManual(id) {
    const a = api();
    if (!a || !a.recompApplyManual) return 'Indisponível nesta versão';
    try {
      const r = await a.recompApplyManual(id);
      return `Versão ${r.version} instalada; a pasta antiga ficou guardada`;
    } catch (e) {
      console.warn('[fork:recomp] extrair e trocar falhou:', e.message);
      return e.message || 'Não deu para trocar a versão';
    }
  }

  function wire(el) {
    const btn = el && el.querySelector('[data-recomp-update]');
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = '1';
    btn.addEventListener('click', async () => {
      if (btn.getAttribute('aria-busy') === 'true' || btn.dataset.done) return;
      const manual = btn.dataset.recompUpdate === 'manual';
      const label = btn.querySelector('span');
      btn.setAttribute('aria-busy', 'true');
      if (label) label.textContent = manual ? 'Extraindo a versão nova…' : 'Abrindo o RecompLauncher…';
      const msg = manual ? await applyManual(btn.dataset.recompId) : await openLauncher();
      btn.removeAttribute('aria-busy');
      if (manual && /^Versão /.test(msg)) btn.dataset.done = '1'; // done: a second press would find no newer zip
      if (label) label.textContent = msg;
    });
  }

  // the settings page loads on first open, not at boot (abertura_kb)
  let settingsLoading = null;
  function openSettingsPage(open) {
    if (window.BS_SETPAGES && window.BS_SETPAGES.recomp) { open(); return; }
    if (!settingsLoading) {
      settingsLoading = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'fork/recomp/recomp-settings.js';
        sc.onload = resolve;
        sc.onerror = () => { settingsLoading = null; reject(new Error('recomp-settings.js não carregou')); };
        document.head.appendChild(sc);
      });
    }
    settingsLoading.then(open, e => console.warn('[fork:recomp]', e.message));
  }

  return { badgeHtml, facts, actionHtml, wire, openLauncher, applyManual, openSettingsPage };
})();
