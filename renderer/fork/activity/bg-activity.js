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
  let toastRoot = null;
  let prevHubSyncing = false;
  let prevHubErr = '';
  let prevUpdStatus = '';
  let staleTimer = null;
  let domObserver = null;

  const STALE_MS = 45000;
  const TOAST_DEDUPE_MS = 8000;

  function setTask(key, label) {
    if (!key) return;
    if (!label) {
      tasks.delete(key);
    } else {
      tasks.set(key, { key, label: String(label).slice(0, 120), updatedAt: Date.now() });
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
      pillEl.hidden = true;
      pillEl.innerHTML = '<span class="fk-bg-spin" aria-hidden="true"></span><span class="fk-bg-text"></span><span class="fk-bg-count" hidden></span>';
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
    const head = list[0];
    const txt = pillEl.querySelector('.fk-bg-text');
    const cnt = pillEl.querySelector('.fk-bg-count');
    if (txt) txt.textContent = head.label;
    if (cnt) {
      if (list.length > 1) {
        cnt.textContent = `+${list.length - 1}`;
        cnt.hidden = false;
      } else {
        cnt.hidden = true;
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

  function onLocal(info) {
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
      toast(t('Erro ao varrer jogos locais'), String(info.message || info.error || ''), { kind: 'err', dedupeKey: 'local:err' });
      return;
    }
    setTask('localScan', info.message || t('Varrendo jogos locais…'));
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
    if (info.running) {
      setTask('saveVault', t('Fazendo backup de {jogo}…', { jogo: title }));
      return;
    }
    clearTask('saveVault');
    if (info.ok === false) {
      toast(t('Falha no backup de save'), String(info.error || title), { kind: 'err', dedupeKey: `sv:err:${title}` });
    } else if (info.backedUp) {
      toast(t('Backup de save concluído'), title, { dedupeKey: `sv:ok:${title}` });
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
        toast(t('Atualização pronta'), st.latestVersion ? t('Versão {v} pronta para instalar.', { v: st.latestVersion }) : t('Abra Configurações para instalar.'), { dedupeKey: 'upd:ready' });
      }
    }
    prevUpdStatus = status;
  }

  function onSteamDownloads(st) {
    if (!st || typeof st !== 'object') return;
    const active = Array.isArray(st.active) ? st.active : (Array.isArray(st.downloads) ? st.downloads.filter(d => d && d.downloading) : []);
    if (active.length > 0) {
      const first = active[0];
      const name = String(first.title || first.name || 'Steam').slice(0, 36);
      const pct = Number.isFinite(Number(first.pct)) ? Math.round(Number(first.pct)) : null;
      setTask('steamDl', pct != null ? t('Steam: {jogo} ({pct}%)', { jogo: name, pct }) : t('Steam: baixando {jogo}…', { jogo: name }));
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
      if (k === 'steamDl') continue; // downloads podem demorar
      if (now - v.updatedAt > STALE_MS) {
        tasks.delete(k);
        changed = true;
      }
    }
    if (changed) renderPill();
  }

  function init() {
    if (started) return;
    started = true;
    const f = root.boxshelf && root.boxshelf.fork;
    if (f) {
      if (typeof f.onAutoArtProgress === 'function') unsubs.push(f.onAutoArtProgress(onAutoArt));
      if (typeof f.onLocalProgress === 'function') unsubs.push(f.onLocalProgress(onLocal));
      if (typeof f.onAchievementsSyncProgress === 'function') unsubs.push(f.onAchievementsSyncProgress(onAchievements));
      if (typeof f.onHubState === 'function') unsubs.push(f.onHubState(onHub));
      if (typeof f.onSaveVaultProgress === 'function') unsubs.push(f.onSaveVaultProgress(onSaveVault));
      if (typeof f.onUpdaterState === 'function') unsubs.push(f.onUpdaterState(onUpdater));
      if (typeof f.onSteamDownloadsChanged === 'function') unsubs.push(f.onSteamDownloadsChanged(onSteamDownloads));
      if (typeof f.onCompanionProgress === 'function') unsubs.push(f.onCompanionProgress(onCompanion));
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
    toast,
    _handlers: { onAutoArt, onLocal, onAchievements, onHub, onSaveVault, onUpdater, onSteamDownloads, onCompanion }
  };

  root.FORK_BG_ACTIVITY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
