'use strict';
// [FORK] Recomps e fan games dentro da aba Downloads (docs/DOWNLOADS-RECOMPS-PLAN.md e docs/FAN-GAMES-PLAN.md): as linhas, o
// andamento e os botões. Quem monta a página é steam-downloads-ui.js, que carrega este arquivo depois da abertura.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k;
  const esc = root.FORK_ESC;
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const EMPTY = { running: false, held: false, phase: 'idle', current: null, pct: 0, waiting: [], finished: [] };

  // Cada fonte tem a própria fila no processo principal e a mesma cara na página
  function source(S) {
    let pending = [];
    let status = EMPTY;
    let canceling = '';
    let changed = () => {};
    let doneSig = '';

    const busyIds = () => new Set([status.current && status.current.id, ...status.waiting.map(x => x.id)].filter(Boolean));
    const failedOf = id => status.finished.find(x => x.id === id && !x.ok);

    // As linhas de cada seção da página
    function lists() {
      const busy = busyIds(), pend = pending.filter(g => !busy.has(g.id)), ids = new Set(pend.map(g => g.id));
      return {
        active: status.current ? [status.current] : [],
        queued: status.waiting,
        finished: status.finished.filter(x => x.ok && !busy.has(x.id) && !ids.has(x.id)),
        updates: [...status.finished.filter(x => !x.ok && (x.rebuilt || S.key === 'fan') && !busy.has(x.id) && !ids.has(x.id)), ...pend]
      };
    }
    const count = () => { const l = lists(); return l.active.length + l.queued.length + l.updates.length; };
    const sig = () => { const l = lists(); return [...Object.values(l).map(a => a.map(x => x.id + (failedOf(x.id) ? '!' : '')).join()), status.held, canceling, canCancel()].join('|'); };

    const canCancel = () => S.canCancel(status);

    const mb = n => (n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : Math.max(1, Math.round(n / 1048576)) + ' MB');
    function phaseText() {
      const s = status, pct = s.pct || 0;
      if (s.phase === 'downloading') {
        const parts = [`${t('Baixando')} · ${pct}%`];
        if (s.bytesTotal > 0) parts.push(`${mb(s.bytesDone)} / ${mb(s.bytesTotal)}`);
        if (s.bytesPerSec > 0) parts.push(`${(s.bytesPerSec / 1048576).toFixed(1)} MB/s`);
        return parts.join(' · ');
      }
      if (s.phase === 'checking') return pct ? `${t('Conferindo os arquivos')} · ${pct}%` : t('Conferindo os arquivos');
      if (s.phase === 'applying') return t('Trocando os arquivos');
      if (s.phase === 'extracting') return t('Extraindo e trocando os arquivos');
      if (s.phase === 'compiling') return pct ? `${t('Compilando')} · ${pct}%` : t('Compilando, pode levar alguns minutos');
      return t('Preparando');
    }

    function gameOf(id) {
      const b = root.BS_FORK_BRIDGE;
      for (const s of (b && b.getShelves()) || []) {
        if (!s || s.kind === 'home') continue;
        const g = (s.games || []).find(x => x && x.id === id);
        if (g) return { g, s };
      }
      return null;
    }
    function cover(id) {
      const hit = gameOf(id), src = hit && hit.g.art && hit.g.art.front;
      return src ? `<img class="fkdl-cover" src="${esc(src)}" alt="" loading="lazy" decoding="async">`
        : `<div class="fkdl-cover fkdl-cover-fallback">${root.FORK_STEAM_DOWNLOADS.ICON_DL}</div>`;
    }

    const btn = (act, id, label, def, primary) => `<button type="button" class="fkc-btn${primary ? ' fkdl-btn-primary' : ''}" data-rcdl="${act}" data-src="${S.key}" data-id="${esc(id)}" data-fx data-fx-group="content" data-fx-id="rcdl-${act}-${esc(id)}"${def()} data-fx-hints="ok:${esc(label)}">${esc(label)}</button>`;
    const row = (x, meta, acts, live) => `
      <div class="fkdl-row${live ? ' fkdl-row-active' : ''}" data-dl-row="${esc(x.id)}">
        ${cover(x.id)}
        <div class="fkdl-info">
          <div class="fkdl-title-line"><span class="fkdl-title">${esc(x.title)}</span><span class="fkdl-src">${S.label()}</span>${live ? `<span class="fkdl-pct" data-dl-pct>${status.pct ? status.pct + '%' : ''}</span>` : ''}</div>
          <div class="fkdl-meta" data-dl-meta>${esc(meta)}</div>
          ${live ? `<div class="fkdl-bar"><i data-dl-fill style="width:${status.pct || 0}%"></i></div>` : ''}
        </div>
        <div class="fkdl-acts">${acts}</div>
      </div>`;

    function pendingText(g) {
      const bad = failedOf(g.id);
      if (bad) return t('Não deu certo: {motivo}', { motivo: bad.error });
      const parts = [g.version ? t('{v} → {nova}', { v: g.version, nova: g.latest }) : t('Versão {v} disponível', { v: g.latest })];
      if (g.manual) parts.push(t('já baixada, falta extrair e trocar'));
      else if (g.missing) parts.push(t('Falta: {arquivo}', { arquivo: g.missing }));
      else if (g.compiles) parts.push(t('compila depois de baixar'));
      return parts.join(' · ');
    }

    // def() marca o primeiro botão da página como o do foco inicial
    function rows(section, def) {
      const l = lists()[section];
      if (section === 'active') return l.map(x => row(x, phaseText(), !canCancel() ? '' : canceling === x.id ? `<span class="fkdl-meta">${t('Cancelando…')}</span>` : btn('cancel', x.id, t('Cancelar'), def), true)).join('');
      if (section === 'queued') return l.map(x => row(x, status.held ? t('Espera o jogo aberto fechar') : t('Na fila'), btn('cancel', x.id, t('Tirar da fila'), def))).join('');
      if (section === 'finished') {
        return l.map(x => row(x, [x.rebuilt ? t('Recompilado ({v})', { v: x.version }) : x.compiled ? t('Atualizado e compilado ({v})', { v: x.version }) : t('Atualizado para {v}', { v: x.version }), x.note].filter(Boolean).join(' · '),
          gameOf(x.id) ? btn('play', x.id, t('Jogar'), def, true) : '')).join('');
      }
      return l.map(x => row(x, pendingText(x), x.rebuilt ? btn('rebuild', x.id, t('Tentar de novo'), def, true) : btn('update', x.id, failedOf(x.id) ? t('Tentar de novo') : t('Atualizar'), def, true))).join('');
    }
    const allButton = def => (pending.length > 1 && lists().updates.length > 1 ? btn('all', S.key, S.allLabel(), def) : '');

    // Só os números mudaram: troca o texto no lugar, para o foco do controle não cair
    function patch(host) {
      if (!status.current) return true;
      const el = host.querySelector(`[data-dl-row="${CSS.escape(status.current.id)}"]`), fill = el && el.querySelector('[data-dl-fill]');
      if (!fill) return false;
      el.querySelector('[data-dl-meta]').textContent = phaseText();
      el.querySelector('[data-dl-pct]').textContent = status.pct ? status.pct + '%' : '';
      fill.style.width = `${status.pct || 0}%`;
      return true;
    }

    function take(st) {
      status = { ...EMPTY, ...st, current: st.running ? st.current : null };
      if (canceling && !busyIds().has(canceling)) canceling = '';
    }
    async function refresh(check) {
      const a = api();
      if (!a || !S.has(a)) return;
      try {
        const r = await S.list(a, !!check);
        pending = r.pending || [];
        take(r.status || EMPTY);
        changed();
      } catch (e) { console.warn('[fork:recomp-dl] lista falhou:', S.key, e.message); }
    }

    // Devolve true quando o clique era de uma linha desta fonte. O resultado chega pelo andamento, nunca por esta promessa.
    function click(e) {
      const b = e.target.closest(`[data-rcdl][data-src="${S.key}"]`), a = api();
      if (!b) return false;
      const act = b.dataset.rcdl, id = b.dataset.id, quiet = p => p.catch(err => console.warn('[fork:recomp-dl]', act, err.message));
      if (act === 'update') quiet(S.update(a, id));
      else if (act === 'rebuild') quiet(a.recompRebuild(id));
      else if (act === 'all') quiet(S.all(a, pending.map(g => g.id)));
      else if (act === 'cancel') { if (status.current && status.current.id === id) canceling = id; quiet(S.cancel(a, id)); changed(); }
      else if (act === 'play') { const hit = gameOf(id); if (hit) root.BS_FORK_BRIDGE.launchGame(hit.g, hit.s); }
      return true;
    }

    function init(onChange) {
      changed = onChange;
      const a = api();
      if (a && S.has(a)) S.onProgress(a, st => {
        take(st);
        changed();
        const now = status.finished.map(x => x.id + x.version + x.ok).join() + status.running;
        if (now !== doneSig) { doneSig = now; refresh(); } // terminou um: a lista do que falta mudou
      });
      if (root.boxshelf && root.boxshelf.onLibraryChanged) root.boxshelf.onLibraryChanged(i => { if (i && i[S.key]) refresh(); });
      return refresh();
    }

    return { init, refresh, rows, allButton, lists, count, sig, patch, click, speed: () => status.bytesPerSec || 0 };
  }

  const recomp = source({
    key: 'recomp', label: () => t('Recompilação'), allLabel: () => t('Atualizar todas as recompilações'), has: a => !!a.recompDownloads,
    list: (a, check) => a.recompDownloads(check), onProgress: (a, fn) => a.onRecompUpdateProgress(fn),
    update: (a, id) => a.recompUpdateOne(id), all: a => a.recompUpdateAll(), cancel: (a, id) => a.recompUpdateCancel(id),
    canCancel: s => !(s.current && s.current.id.startsWith('rm-')) // a troca de uma pasta manual não para no meio
  });
  const fan = source({
    key: 'fan', label: () => t('Fan Game'), allLabel: () => t('Atualizar todos os fan games'), has: a => !!a.fanDownloads,
    list: (a, check) => a.fanDownloads(check), onProgress: (a, fn) => a.onFanProgress(fn),
    update: (a, id) => a.localRunUpdater(id), all: (a, ids) => Promise.all(ids.map(id => a.localRunUpdater(id))), cancel: (a, id) => a.fanCancel(id),
    canCancel: s => s.phase !== 'applying' && !(s.phase === 'downloading' && s.pct >= 100) // baixou tudo: já está trocando
  });
  const both = [recomp, fan], join = fn => (...a) => both.map(s => fn(s, ...a)).join('');
  root.FORK_RECOMP_DOWNLOADS = {
    init: fn => Promise.all(both.map(s => s.init(fn))),
    refresh: check => Promise.all(both.map(s => s.refresh(check))),
    opened: () => { recomp.refresh(); fan.refresh().then(() => fan.refresh(true)); }, // o motor não pergunta de novo antes de 10 minutos
    rows: join((s, section, def) => s.rows(section, def)),
    allButton: join((s, def) => s.allButton(def)),
    lists() { const a = recomp.lists(), b = fan.lists(); return Object.fromEntries(Object.keys(a).map(k => [k, [...a[k], ...b[k]]])); },
    count: () => recomp.count() + fan.count(),
    sig: () => recomp.sig() + '#' + fan.sig(),
    patch: host => both.map(s => s.patch(host)).every(Boolean),
    click: e => both.some(s => s.click(e)),
    speed: () => recomp.speed() + fan.speed()
  };
})(window);
