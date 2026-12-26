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

  // o que o botão da página do jogo faz agora: trocar a versão, atualizar, ou recompilar o que ficou velho
  function actionOf(g) {
    const r = info(g), v = r && r.latest;
    if (r && r.update) return r.manual ? { kind: 'manual', label: t('Extrair e trocar para {v}', { v }), hint: t('Extrair e trocar') } : { kind: 'launcher', label: t('Atualizar para {v}', { v }), hint: t('Atualizar') };
    return r && r.rebuild && r.rebuild.stale ? { kind: 'rebuild', label: t('Recompilar'), hint: t('Recompilar') } : null;
  }
  function actionHtml(g) {
    const a = actionOf(g);
    return a ? `<button type="button" class="fkc-btn fkg-recomp-update" data-recomp-update="${a.kind}" data-recomp-id="${esc(g.id)}" data-fx data-fx-group="game-actions" data-fx-id="game-recomp-update" data-fx-hints="ok:${a.hint};lbrb:${t('Trocar de aba')};back:${t('Voltar')}">${ICON}<span>${esc(a.label)}</span></button>` : '';
  }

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
  // devolve o texto do botão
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

  // a página se redesenha quando a biblioteca muda: o botão novo continua contando o trabalho que o antigo começou
  const running = new Map(); // id -> { text, btn }
  function tell(id, text) {
    const r = running.get(id);
    if (!r) return;
    r.text = text;
    const s = r.btn.querySelector('span');
    if (s) s.textContent = text;
  }

  async function updateGame(id, rebuild) {
    const a = api();
    if (a && a.recompUpdateOne) {
      let unsub = null;
      if (a.onRecompUpdateProgress) {
        unsub = a.onRecompUpdateProgress(st => {
          if (st && (st.waiting || []).some(x => x.id === id)) { tell(id, st.held ? t('Espera o jogo aberto fechar') : t('Na fila')); return; }
          if (!st || !st.current || st.current.id !== id) return;
          if (st.phase === 'downloading') tell(id, t('Baixando {pct}%…', { pct: st.pct || 0 }));
          else if (st.phase === 'extracting') tell(id, t('Extraindo atualização…'));
          else if (st.phase === 'compiling') tell(id, t('Compilando {pct}%…', { pct: st.pct || 0 }));
        });
      }
      try {
        const r = rebuild ? await a.recompRebuild(id) : await a.recompUpdateOne(id);
        manualOk = true;
        if (rebuild) return t('Recompilado ({v})', { v: (r && r.version) || '' });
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
    return t('Indisponível nesta versão');
  }

  // Opções do jogo: "Recompilar agora" e a escolha deste jogo. Sem receita, sem opção.
  function menu(g) {
    const b = (info(g) || {}).rebuild;
    if (!b) return null;
    return {
      now: { title: t('Recompilar agora'), sub: t('Em segundo plano; um aviso chega quando terminar') },
      auto: { title: t('Recompilar depois de atualizar'), sub: b.on ? t('Ativado') : t('Desativado') }
    };
  }
  async function menuRun(g, act) {
    const a = api(), b = info(g).rebuild;
    try {
      if (act === 'recomp-auto') { b.on = (await a.recompSetRebuild(g.id, !b.on)).on; return b.on ? t('Este jogo recompila sozinho depois de atualizar.') : t('Este jogo só atualiza os arquivos.'); }
      // a compilação leva minutos: só espera para contar o que impediu de começar
      const fail = a.recompRebuild(g.id).then(() => '', e => e.message);
      return (await Promise.race([fail, new Promise(r => setTimeout(r, 3500, ''))])) || t('Recompilando em segundo plano.');
    } catch (e) {
      console.warn('[fork:recomp] opção do jogo falhou:', e.message);
      return e.message;
    }
  }

  // o RecompLauncher pode ter atualizado o jogo depois do último escaneamento: o botão que perdeu a razão sai da tela
  async function recheck(btn, g) {
    const a = api();
    if (!a || !a.recompCheck || btn.dataset.recompUpdate !== 'launcher') return;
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
      const id = btn.dataset.recompId, going = running.get(id);
      if (going) { going.btn = btn; btn.setAttribute('aria-busy', 'true'); tell(id, going.text); } else recheck(btn, g);
      btn.addEventListener('click', async () => {
        if (btn.getAttribute('aria-busy') === 'true' || btn.dataset.done) return;
        const manual = btn.dataset.recompUpdate === 'manual', rebuild = btn.dataset.recompUpdate === 'rebuild';
        running.set(id, { btn, text: '' });
        btn.setAttribute('aria-busy', 'true');
        tell(id, manual ? t('Extraindo a versão nova…') : rebuild ? t('Recompilando…') : t('Atualizando…'));
        manualOk = false;
        const msg = manual ? await applyManual(id) : await updateGame(id, rebuild);
        const last = running.get(id).btn;
        last.removeAttribute('aria-busy');
        if (manualOk) last.dataset.done = '1';
        tell(id, msg);
        running.delete(id);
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

  return { badgeHtml, facts, actionOf, actionHtml, menu, menuRun, wire, openLauncher, applyManual, openSettingsPage };
})();
