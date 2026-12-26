'use strict';
// [FORK] Indicador unificado de atividades em segundo plano (Console e Desktop).
// Carregado sob demanda pelo manager.js (0 KB na abertura).
// Agrega tarefas silenciosas (auto-art, scan local, conquistas, sync Hub, backup de saves,
// updater, downloads Steam e apps companheiros) numa pílula discreta + toasts de conclusão/erro.
(function (root) {
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)));

  const tasks = new Map(); // key -> { key, label, updatedAt }
  const lastToasts = new Map(); // dedupeKey -> ts
  let unsubs = [];
  let started = false;
  let pillEl = null;
  let pillClick = null; // tarefa que abre uma janela ao clicar
  let scanEnd = null;
  let scanManual = false; // escaneamento pedido pela pessoa: no fim a janela abre com o resultado
  let toastRoot = null;
  let prevHubSyncing = false;
  let prevHubErr = '';
  let prevUpdStatus = '';
  let staleTimer = null;
  let domObserver = null;

  const STALE_MS = 45000;
  const TOAST_DEDUPE_MS = 8000;

  function setTask(key, label, opts = {}) {
    if (!key) return;
    if (!label) {
      tasks.delete(key);
    } else {
      const pct = opts && Number.isFinite(Number(opts.pct)) ? Math.max(0, Math.min(100, Math.round(Number(opts.pct)))) : null;
      tasks.set(key, { key, label: String(label).slice(0, 120), pct, onClick: opts.onClick || null, updatedAt: Date.now() });
    }
    renderPill();
  }

  function clearTask(key) {
    if (tasks.delete(key)) renderPill();
  }

  function listTasks() {
    return Array.from(tasks.values());
  }

  function ensureDom() {
    if (typeof document === 'undefined' || !document.body) return;
    if (!pillEl || !pillEl.isConnected) {
      pillEl = document.createElement('div');
      pillEl.className = 'fk-bg-pill';
      pillEl.setAttribute('role', 'status');
      pillEl.setAttribute('aria-live', 'polite');
      pillEl.addEventListener('click', () => { if (pillClick) pillClick(); });
      pillEl.addEventListener('keydown', e => { if (pillClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); pillClick(); } });
      pillEl.hidden = true;
      pillEl.innerHTML = '<div class="fk-bg-row"><span class="fk-bg-spin" aria-hidden="true"></span><span class="fk-bg-text"></span><span class="fk-bg-count" hidden></span></div><div class="fk-bg-bar" hidden><span class="fk-bg-bar-fill"></span></div>';
    }
    const sideFoot = document.querySelector('.rc-side .rc-side-foot');
    if (sideFoot && !document.body.classList.contains('fk-theme-console')) {
      if (pillEl.parentNode !== sideFoot) {
        pillEl.classList.add('is-docked');
        sideFoot.insertBefore(pillEl, sideFoot.firstChild);
      }
    } else if (pillEl.parentNode !== document.body) {
      pillEl.classList.remove('is-docked');
      document.body.appendChild(pillEl);
    }
    if (!toastRoot || !toastRoot.isConnected) {
      toastRoot = document.createElement('div');
      toastRoot.className = 'fk-bg-toasts';
      toastRoot.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastRoot);
    }
  }

  function renderPill() {
    if (typeof document === 'undefined' || !document.body) return;
    ensureDom();
    if (!pillEl) return;
    const list = listTasks();
    if (!list.length) {
      pillEl.classList.remove('on');
      pillEl.hidden = true;
      return;
    }
    const head = list.find(x => x.onClick) || list[0];
    pillEl.classList.toggle('is-click', !!head.onClick);
    pillEl.setAttribute('role', head.onClick ? 'button' : 'status');
    if (head.onClick) pillEl.tabIndex = 0; else pillEl.removeAttribute('tabindex');
    pillClick = head.onClick;
    const txt = pillEl.querySelector('.fk-bg-text');
    const cnt = pillEl.querySelector('.fk-bg-count');
    const bar = pillEl.querySelector('.fk-bg-bar');
    const fill = pillEl.querySelector('.fk-bg-bar-fill');
    if (txt) txt.textContent = head.label;
    if (cnt) {
      if (list.length > 1) {
        cnt.textContent = `+${list.length - 1}`;
        cnt.hidden = false;
      } else {
        cnt.hidden = true;
      }
    }
    if (bar && fill) {
      if (head.pct != null) {
        bar.hidden = false;
        fill.style.width = `${head.pct}%`;
        pillEl.classList.add('has-bar');
      } else {
        bar.hidden = true;
        pillEl.classList.remove('has-bar');
      }
    }
    pillEl.hidden = false;
    pillEl.classList.add('on');
  }

  function toast(title, body, opts = {}) {
    if (typeof document === 'undefined' || !document.body) return false;
    const key = opts.dedupeKey || `${title}|${body || ''}`;
    const now = Date.now();
    const prev = lastToasts.get(key) || 0;
    if (now - prev < (opts.dedupeMs || TOAST_DEDUPE_MS)) return false;
    lastToasts.set(key, now);
    ensureDom();
    if (!toastRoot) return false;
    const el = document.createElement('div');
    el.className = `fk-bg-toast${opts.kind === 'err' ? ' is-err' : ''}`;
    el.innerHTML = `<span class="fk-bg-toast-dot" aria-hidden="true"></span><div><div class="fk-bg-toast-title">${esc(title)}</div>${body ? `<div class="fk-bg-toast-body">${esc(body)}</div>` : ''}</div>`;
    toastRoot.appendChild(el);
    while (toastRoot.children.length > 3) toastRoot.firstChild.remove();
    const ms = opts.durationMs || 4200;
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => { try { el.remove(); } catch { /* already detached */ } }, 220);
    }, ms);
    return true;
  }

  function onAutoArt(info) {
    if (!info || typeof info !== 'object') return;
    if (info.running) {
      const done = Number(info.done) || 0;
      const total = Number(info.total) || 0;
      const label = total > 0
        ? t('Buscando capas ({done}/{total})…', { done, total })
        : t('Buscando capas automáticas…');
      setTask('autoArt', label);
      return;
    }
    clearTask('autoArt');
    const found = Number(info.found) || 0;
    if (found > 0) {
      toast(
        t('Capas atualizadas'),
        t({ one: '1 capa nova baixada em segundo plano.', other: '{n} capas novas baixadas em segundo plano.' }, { n: found }),
        { dedupeKey: 'autoArt:done' }
      );
    }
  }

  // Varredura da biblioteca (VARREDURA-BIBLIOTECA D2): o aviso abre a janela; no fim ele mostra o saldo por alguns segundos
  function onLibraryScan(v) {
    if (!v || !root.FORK_HUB || !root.FORK_HUB.loadLibraryScan) return;
    clearTimeout(scanEnd);
    if (v.running) { clearTask('localScan'); scanManual = v.tipo === 'manual'; }
    else if (scanManual) { scanManual = false; showScanResult(40); }
    root.FORK_HUB.loadLibraryScan().then(m => {
      const text = m && m.pillText(v);
      if (!text) return;
      const pct = v.running && v.total ? v.done / v.total * 100 : null;
      setTask('libraryScan', text, { pct, onClick: () => root.FORK_HUB.openTool('library-scan') });
      if (!v.running) scanEnd = setTimeout(() => clearTask('libraryScan'), 12000);
    });
  }

  // Fim do escaneamento pedido (dono, 23/12/2026): a janela abre com o resultado. O automático nunca abre janela, e com um
  // jogo rodando, um App aberto (vídeo) ou outra janela na frente ela espera a vez (até 1 min), para não tomar o controle da mão da pessoa.
  function showScanResult(left) {
    if (document.getElementById('fkLibraryScan')) return; // já está aberta e virou resultado
    const top = root.FORK_MODAL && root.FORK_MODAL.top();
    const busy = document.hidden || document.body.classList.contains('fk-game-running') || (top && !top.classList.contains('fkcs-backdrop'))
      || !!document.querySelector('.fkf-layer, .fkg-lightbox, .fkcs-picker-backdrop, .fkcs-osk, .fkap-web');
    if (!busy) root.FORK_HUB.openTool('library-scan', { auto: true });
    else if (left > 0) setTimeout(() => showScanResult(left - 1), 1500);
  }

  function onLocal(info) {
    if (tasks.has('libraryScan')) return; // faz parte da varredura: um aviso só
    if (!info || typeof info !== 'object') return;
    const phase = String(info.phase || '').toLowerCase();
    if (phase === 'done' || phase === 'idle' || phase === 'cancelled' || info.done === true) {
      clearTask('localScan');
      const added = Number(info.added || info.foundNew || 0);
      if (added > 0) {
        toast(
          t('Biblioteca local atualizada'),
          t({ one: '1 jogo novo encontrado.', other: '{n} jogos novos encontrados.' }, { n: added }),
          { dedupeKey: 'local:done' }
        );
      }
      return;
    }
    if (phase === 'error') {
      clearTask('localScan');
      toast(t('Erro ao escanear jogos locais'), String(info.message || info.error || ''), { kind: 'err', dedupeKey: 'local:err' });
      return;
    }
    setTask('localScan', info.message || t('Escaneando jogos locais…'));
  }

  function onAchievements(info) {
    if (!info || typeof info !== 'object') return;
    const done = Number(info.done) || 0;
    const total = Number(info.total) || 0;
    if (total > 0 && done < total) {
      setTask('achievements', t('Sincronizando conquistas ({done}/{total})…', { done, total }));
    } else {
      clearTask('achievements');
      const foundNew = Number(info.foundNew) || 0;
      if (foundNew > 0) {
        toast(
          t('Conquistas sincronizadas'),
          t({ one: '1 nova conquista registrada.', other: '{n} novas conquistas registradas.' }, { n: foundNew }),
          { dedupeKey: 'ach:done' }
        );
      }
    }
  }

  function onHub(st) {
    if (!st || typeof st !== 'object') return;
    const syncing = !!(st.syncing || st.status === 'syncing');
    if (syncing) {
      prevHubSyncing = true;
      setTask('hubSync', t('Sincronizando com o Orbitals Hub…'));
      return;
    }
    clearTask('hubSync');
    const err = String(st.lastError || st.error || '').trim();
    if (prevHubSyncing) {
      prevHubSyncing = false;
      if (err && err !== prevHubErr) {
        prevHubErr = err;
        toast(t('Falha ao sincronizar com o Hub'), err, { kind: 'err', dedupeKey: 'hub:err' });
      } else if (!err) {
        prevHubErr = '';
        toast(t('Orbitals Hub sincronizado'), t('Seu progresso e perfil estão atualizados na nuvem.'), { dedupeKey: 'hub:ok' });
      }
    }
  }

  function onSaveVault(info) {
    if (!info || typeof info !== 'object') return;
    const title = String(info.title || t('jogo')).slice(0, 50);
    if (info.mode === 'batch') {
      const done = Number(info.current) || 0;
      const total = Number(info.total) || 0;
      const pct = Number.isFinite(Number(info.pct)) ? Math.round(Number(info.pct)) : 0;
      if (info.running) {
        if (info.phase === 'start') {
          toast(
            t('Memory Card · backup iniciado'),
            t({ one: 'Fazendo backup automático de 1 jogo em segundo plano…', other: 'Fazendo backup automático de {n} jogos em segundo plano…' }, { n: total || 1 }),
            { dedupeKey: 'sv:batch:start', dedupeMs: 4000 }
          );
        }
        const label = total > 0
          ? t('Memory Card ({done}/{total}) · {jogo}', { done, total, jogo: title })
          : t('Memory Card · fazendo backup…');
        setTask('saveVault', label, { pct });
        return;
      }
      clearTask('saveVault');
      const backed = Number(info.backedUpCount) || 0;
      const failed = Number(info.failedCount) || 0;
      if (failed > 0 && backed === 0) {
        toast(t('Falha no backup do Memory Card'), String(info.error || t('Não foi possível salvar alguns jogos.')), { kind: 'err', dedupeKey: 'sv:batch:err', dedupeMs: 4000 });
      } else if (backed > 0) {
        toast(
          t('Memory Card · backup concluído'),
          t({ one: '1 jogo salvo com segurança no Memory Card.', other: '{n} jogos salvos com segurança no Memory Card.' }, { n: backed }),
          { dedupeKey: 'sv:batch:done', dedupeMs: 4000 }
        );
      }
      return;
    }
    if (info.running) {
      setTask('saveVault', t('Memory Card · backup de {jogo}…', { jogo: title }));
      return;
    }
    clearTask('saveVault');
    if (info.ok === false) {
      toast(t('Falha no backup do Memory Card'), String(info.error || title), { kind: 'err', dedupeKey: `sv:err:${title}` });
    } else if (info.backedUp) {
      toast(t('Memory Card · backup concluído'), title, { dedupeKey: `sv:ok:${title}` });
    }
  }

  function onUpdater(st) {
    if (!st || typeof st !== 'object') return;
    const status = String(st.status || st.state || '').toLowerCase();
    if (status === 'checking') {
      setTask('updater', t('Verificando atualizações…'));
    } else if (status === 'downloading') {
      const pct = Number.isFinite(Number(st.pct)) ? Math.round(Number(st.pct)) : null;
      setTask('updater', pct != null ? t('Baixando atualização ({pct}%)…', { pct }) : t('Baixando atualização…'));
    } else {
      clearTask('updater');
      if (status === 'ready' && prevUpdStatus !== 'ready') {
        toast(t('Atualização pronta · reinício rápido'), st.latestVersion ? t('Versão {v} já baixada em segundo plano. Reinicie quando quiser.', { v: st.latestVersion }) : t('Abra Configurações para reiniciar e aplicar.'), { dedupeKey: 'upd:ready' });
      }
    }
    prevUpdStatus = status;
  }

  function onSteamDownloads(st) {
    if (!st || typeof st !== 'object') return;
    const active = Array.isArray(st.active) ? st.active : (Array.isArray(st.downloads) ? st.downloads.filter(d => d && d.downloading) : []);
    if (active.length > 0) {
      const first = active[0];
      const name = String(first.title || first.name || 'Steam').slice(0, 24);
      const pct = Number.isFinite(Number(first.progressPct)) ? Math.round(Number(first.progressPct)) : null;
      setTask('steamDl', pct != null ? t('Baixando {jogo} ({pct}%)', { jogo: name, pct }) : t('Baixando {jogo}…', { jogo: name }));
    } else {
      clearTask('steamDl');
    }
  }

  function onCompanion(p) {
    if (!p || typeof p !== 'object') return;
    if (p.stage === 'downloading' || p.stage === 'installing') {
      const pct = Number.isFinite(Number(p.pct)) ? Math.round(Number(p.pct)) : null;
      setTask('companion', p.message || (pct != null ? t('Instalando aplicativo ({pct}%)…', { pct }) : t('Instalando aplicativo…')));
    } else {
      clearTask('companion');
    }
  }

  function pruneStale() {
    const now = Date.now();
    let changed = false;
    for (const [k, v] of tasks.entries()) {
      if (k === 'steamDl' || k === 'libraryScan') continue; // downloads podem demorar
      if (now - v.updatedAt > STALE_MS) {
        tasks.delete(k);
        changed = true;
      }
    }
    if (changed) renderPill();
  }

  function openClosePromptModal() {
    if (typeof document === 'undefined' || !document.body) return;
    if (document.getElementById('fkClosePromptModal')) return;
    const f = root.boxshelf && root.boxshelf.fork;
    const back = document.createElement('div');
    back.className = 'fk-close-backdrop';
    back.id = 'fkClosePromptModal';
    back.innerHTML = `
      <div class="fk-close-modal" role="dialog" aria-modal="true" aria-labelledby="fkCloseTitle">
        <div class="fk-close-head">
          <span class="fk-close-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/><path d="M9 11l3 3 3-3"/></svg>
          </span>
          <div>
            <h2 id="fkCloseTitle">${esc(t('Ao fechar a janela do Orbitals'))}</h2>
            <p>${esc(t('Minimizar para a bandeja mantém o Orbitals ativo em segundo plano para backups automáticos do Memory Card e abertura rápida. Para encerrar de vez, use Sair no ícone da bandeja.'))}</p>
          </div>
        </div>
        <label class="fk-close-rem">
          <input type="checkbox" id="fkCloseRemember" checked>
          <span>${esc(t('Lembrar minha escolha (pode alterar depois em Configurações)'))}</span>
        </label>
        <div class="fk-close-acts">
          <button type="button" class="fk-close-btn" data-cl="cancel">${esc(t('Cancelar'))}</button>
          <button type="button" class="fk-close-btn danger" data-cl="quit">${esc(t('Sair do Orbitals'))}</button>
          <button type="button" class="fk-close-btn pri" data-cl="tray">${esc(t('Minimizar para a bandeja'))}</button>
        </div>
      </div>
    `;
    const close = action => {
      const remember = !!(back.querySelector('#fkCloseRemember') && back.querySelector('#fkCloseRemember').checked);
      document.removeEventListener('keydown', onKey, true);
      back.remove();
      if (f && typeof f.respondClosePrompt === 'function') {
        f.respondClosePrompt({ action, remember }).catch(() => {});
      }
    };
    const onKey = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close('cancel');
      }
    };
    back.addEventListener('click', e => { if (e.target === back) close('cancel'); });
    back.querySelectorAll('[data-cl]').forEach(b => b.addEventListener('click', () => close(b.dataset.cl)));
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(back);
    const pri = back.querySelector('[data-cl="tray"]');
    if (pri) pri.focus();
  }

  function init() {
    if (started) return;
    started = true;
    const f = root.boxshelf && root.boxshelf.fork;
    if (f) {
      if (typeof f.onAutoArtProgress === 'function') unsubs.push(f.onAutoArtProgress(onAutoArt));
      if (typeof f.onLibraryScan === 'function') unsubs.push(f.onLibraryScan(onLibraryScan));
      if (typeof f.onLocalProgress === 'function') unsubs.push(f.onLocalProgress(onLocal));
      if (typeof f.onAchievementsSyncProgress === 'function') unsubs.push(f.onAchievementsSyncProgress(onAchievements));
      if (typeof f.onHubState === 'function') unsubs.push(f.onHubState(onHub));
      if (typeof f.onSaveVaultProgress === 'function') unsubs.push(f.onSaveVaultProgress(onSaveVault));
      if (typeof f.onUpdaterState === 'function') unsubs.push(f.onUpdaterState(onUpdater));
      if (typeof f.onSteamDownloadsChanged === 'function') unsubs.push(f.onSteamDownloadsChanged(onSteamDownloads));
      if (typeof f.onCompanionProgress === 'function') unsubs.push(f.onCompanionProgress(onCompanion));
      if (typeof f.onClosePrompt === 'function') unsubs.push(f.onClosePrompt(openClosePromptModal));
    }
    if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body) {
      domObserver = new MutationObserver(() => {
        if (tasks.size > 0) renderPill();
      });
      domObserver.observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['class'] });
    }
    staleTimer = setInterval(pruneStale, 10000);
    if (staleTimer && staleTimer.unref) staleTimer.unref();
  }

  function stop() {
    for (const u of unsubs) { try { if (typeof u === 'function') u(); } catch { /* ignore */ } }
    unsubs = [];
    if (domObserver) { try { domObserver.disconnect(); } catch { /* ignore */ } domObserver = null; }
    if (staleTimer) { clearInterval(staleTimer); staleTimer = null; }
    tasks.clear();
    started = false;
  }

  const api = {
    init,
    stop,
    setTask,
    clearTask,
    listTasks,
    redraw: renderPill, // o menu lateral do Desktop redesenha inteiro e leva o aviso junto
    toast,
    _handlers: { onAutoArt, onLocal, onAchievements, onHub, onSaveVault, onUpdater, onSteamDownloads, onCompanion }
  };

  root.FORK_BG_ACTIVITY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
