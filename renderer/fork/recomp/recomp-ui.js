'use strict';
// [FORK] Recompilações (docs/RECOMP-LAUNCHER-PLAN.md): selo, fatos e botão de atualizar.
window.FORK_RECOMP = (() => {
  const esc = window.FORK_ESC;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  let manualOk = false;
  const info = g => (g && g.recomp && typeof g.recomp === 'object' ? g.recomp : null);
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

  // selo igual ao da Steam
  function badgeHtml(g) {
    const r = info(g);
    return r && r.update ? `<span class="fkdl-card-badge is-upd" title="${t('Versão {v} disponível', { v: esc(r.latest) })}">${t('Atualizar')}</span>` : '';
  }

  function facts(g) {
    const r = info(g);
    if (!r) return null;
    const out = [];
    if (r.version) out.push([t('Versão'), r.update && r.latest ? t('{v} → {nova} disponível', { v: r.version, nova: r.latest }) : r.version]);
    if (r.platforms && r.platforms.length) out.push([t('Plataforma original'), r.platforms.join(', ')]);
    return { facts: out, blurb: r.blurb || '', genres: Array.isArray(r.genres) ? r.genres : [], released: r.released || '' };
  }

  function actionHtml(g) {
    const r = info(g);
    if (!r || !r.update) return '';
    const hint = 'ok:' + (r.manual ? t('Extrair e trocar') : t('Atualizar'));
    const v = esc(r.latest), label = r.manual ? t('Extrair e trocar para {v}', { v }) : t('Atualizar para {v}', { v });
    return `<button type="button" class="fkc-btn fkg-recomp-update" data-recomp-update="${r.manual ? 'manual' : 'launcher'}" data-recomp-id="${esc(g.id)}" data-fx data-fx-group="game-actions" data-fx-id="game-recomp-update" data-fx-hints="${hint};lbrb:${t('Trocar de seção')};back:${t('Voltar')}">${ICON}<span>${label}</span></button>`;
  }

  // devolve o texto do botão
  async function openLauncher() {
    const a = api();
    if (!a || !a.recompOpenLauncher) return t('Indisponível nesta versão');
    try {
      const res = await a.recompOpenLauncher();
      return res && res.ok === false ? (res.error || t('Não deu para abrir o RecompLauncher')) : t('RecompLauncher aberto: atualize por lá');
    } catch (e) {
      console.warn('[fork:recomp] abrir o RecompLauncher falhou:', e.message);
      return t('Não deu para abrir o RecompLauncher');
    }
  }
  async function applyManual(id) {
    const a = api();
    if (!a || !a.recompApplyManual) return t('Indisponível nesta versão');
    try {
      const r = await a.recompApplyManual(id);
      manualOk = true;
      return t('Versão {v} instalada; a pasta antiga ficou guardada', { v: r.version });
    } catch (e) {
      console.warn('[fork:recomp] extrair e trocar falhou:', e.message);
      return e.message || t('Não deu para trocar a versão');
    }
  }

  async function updateGame(id, labelEl) {
    const a = api();
    if (a && a.recompUpdateOne) {
      let unsub = null;
      if (a.onRecompUpdateProgress && labelEl) {
        unsub = a.onRecompUpdateProgress(st => {
          if (!st || !st.current || st.current.id !== id) return;
          if (st.phase === 'downloading') labelEl.textContent = t('Baixando {pct}%…', { pct: st.pct || 0 });
          else if (st.phase === 'extracting') labelEl.textContent = t('Extraindo atualização…');
          else if (st.phase === 'compiling') labelEl.textContent = t('Compilando {pct}%…', { pct: st.pct || 0 });
        });
      }
      try {
        const r = await a.recompUpdateOne(id);
        if (r && r.launcher) return t('RecompLauncher aberto: atualize por lá');
        manualOk = true;
        if (r && r.alreadyLatest) return t('Já está na versão {v}', { v: r.version || '' });
        if (r && r.skippedCompile) return t('Atualizado para {v}, sem compilar: {motivo}', { v: r.version || '', motivo: r.skippedCompile });
        return r && r.compiled
          ? t('Atualizado e compilado ({v})', { v: r.version || '' })
          : t('Atualizado para {v}', { v: (r && r.version) || '' });
      } catch (e) {
        console.warn('[fork:recomp] atualização pelo Orbitals falhou:', e.message);
        return e.message || t('Não deu para atualizar');
      } finally {
        if (typeof unsub === 'function') unsub();
      }
    }
    return openLauncher();
  }

  // o RecompLauncher pode ter atualizado o jogo depois do último escaneamento: o botão que perdeu a razão sai da tela
  async function recheck(btn, g) {
    const a = api();
    if (!a || !a.recompCheck || btn.dataset.recompUpdate === 'manual') return;
    try {
      const r = await a.recompCheck(btn.dataset.recompId);
      if (!r || r.update || btn.getAttribute('aria-busy') === 'true') return;
      if (info(g)) Object.assign(g.recomp, { update: false, version: r.version, latest: r.latest });
      if (document.activeElement !== btn) { btn.remove(); return; }
      btn.dataset.done = '1'; // com o foco nele, fica até a página fechar
      btn.querySelector('span').textContent = t('Já está na versão {v}', { v: r.version });
    } catch (e) { console.warn('[fork:recomp] conferir a versão falhou:', e.message); }
  }

  function wire(el, g) {
    if (!el || !el.querySelectorAll) return;
    el.querySelectorAll('[data-recomp-update]').forEach(btn => {
      if (btn.dataset.wired) return;
      btn.dataset.wired = '1';
      recheck(btn, g);
      btn.addEventListener('click', async () => {
        if (btn.getAttribute('aria-busy') === 'true' || btn.dataset.done) return;
        const manual = btn.dataset.recompUpdate === 'manual';
        const label = btn.querySelector('span');
        btn.setAttribute('aria-busy', 'true');
        if (label) label.textContent = manual ? t('Extraindo a versão nova…') : t('Atualizando…');
        manualOk = false;
        const msg = manual ? await applyManual(btn.dataset.recompId) : await updateGame(btn.dataset.recompId, label);
        btn.removeAttribute('aria-busy');
        if (manualOk) btn.dataset.done = '1';
        if (label) label.textContent = msg;
      });
    });
  }

  // ajustes carregam no 1º uso (abertura_kb)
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
