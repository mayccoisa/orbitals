'use strict';
// [FORK] Downloads, atualizações e não instalados da Steam, nos temas Console e Padrão; barras atualizam in-place
(function (root) {
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  // [FORK] empty state do Console; o Padrão mantém o seu
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState && hostEl && hostEl.closest && hostEl.closest('.fkc-root') ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const ICON_DL = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';

  const TABS = [
    { id: 'queue', label: t('Fila e atualizações') },
    { id: 'notInstalled', label: t('Não instalados') },
    { id: 'config', label: t('Configurações') }
  ];

  let state = {
    steamDetected: false,
    librariesCount: 0,
    speed: { mbps: 0, mbPerSec: 0 },
    active: [],
    paused: [],
    updates: [],
    totalAttention: 0,
    badgesByGameId: {},
    notInstalled: [],
    ownedCount: 0,
    ownedFetchedAt: 0,
    config: { steamDetected: false, steamId: '', detectedSteamId: '', accountName: '', hasApiKey: false, carregando: true }
  };

  let hostEl = null;
  let pageEngine = null;
  let isConsoleMode = false;
  let activeTab = 'queue';
  let searchQuery = '';
  let ownedFilter = 'all'; // 'all' | 'new' | 'alpha'
  let busyMsg = '';
  let statusMsg = '';
  let lastStructureSig = '';
  let draftSteamId = null;
  let draftApiKey = '';
  let pollTimer = null;
  let listeners = new Set();
  let initialized = false;

  const api = () => (root.boxshelf && root.boxshelf.fork) || null;

  function fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '0 MB';
    const gb = n / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(gb >= 10 ? 1 : 2) + ' GB';
    const mb = n / (1024 * 1024);
    return Math.max(1, Math.round(mb)) + ' MB';
  }

  function fmtPlaytime(min) {
    const m = Math.max(0, Number(min) || 0);
    if (!m) return t('Nunca jogado');
    if (m < 60) return t('{m} min', { m });
    const h = (m / 60).toFixed(m >= 600 ? 0 : 1);
    return t('{h} h jogadas', { h });
  }

  function stateLabel(st) {
    if (st === 'downloading') return t('Baixando');
    if (st === 'staging') return t('Gravando em disco');
    if (st === 'starting') return t('Iniciando');
    if (st === 'verifying') return t('Verificando arquivos');
    if (st === 'queued') return t('Na fila para baixar');
    if (st === 'paused') return t('Pausado');
    if (st === 'update_required') return t('Atualização pendente');
    return 'Instalado';
  }

  // Por que a Steam parou este download (steam-content-log.js)
  function reasonText(g) {
    return { disco: t('sem espaço no disco'), rede: t('sem conexão com a Steam'), corrompido: t('arquivos corrompidos'), permissao: t('sem permissão na pasta do jogo'), nao_lancado: t('ainda não lançado') }[g.reason] || '';
  }

  function progressText(g) {
    const why = reasonText(g);
    const base = `${stateLabel(g.state)}${why ? `: ${why}` : ''} · ${g.progressPct || 0}%`;
    if (g.liveTotal > 0) return `${base} · ${fmtBytes(g.liveDone)} / ${fmtBytes(g.liveTotal)}`;
    if (g.state === 'staging' && g.bytesToStage > 0) {
      return `${base} · ${fmtBytes(g.bytesStaged)} / ${fmtBytes(g.bytesToStage)}`;
    }
    if (g.bytesToDownload > 0) {
      return `${base} · ${fmtBytes(g.bytesDownloaded)} / ${fmtBytes(g.bytesToDownload)}`;
    }
    return base;
  }

  function fmtEta(s) {
    const min = Math.round(s / 60);
    if (s < 60) return t('falta menos de 1 min');
    if (min < 60) return t({ one: 'falta {n} min', other: 'faltam {n} min' }, { n: min });
    return t('faltam {h} h {m} min', { h: Math.floor(min / 60), m: min % 60 });
  }

  // Segunda linha: velocidade, tempo restante e espaço no disco do jogo (docs/DOWNLOADS-AO-VIVO-PLAN.md)
  function liveText(g) {
    const parts = [];
    if (g.bytesPerSec > 0) parts.push(`${(g.bytesPerSec / 1048576).toFixed(1)} MB/s`);
    if (g.bytesPerSec > 0 && g.etaSec > 0) parts.push(fmtEta(g.etaSec));
    if (g.drive && g.freeBytes != null) parts.push(t('{b} livres em {disco}', { b: fmtBytes(g.freeBytes), disco: g.drive }));
    return parts.join(' · ');
  }
  const liveHtml = g => { const x = liveText(g); return `<div class="fkdl-meta" data-dl-live${x ? '' : ' hidden'}>${esc(x)}</div>`; };

  // [FORK] "Atualização disponível · 3.24 GB · agendada ..."
  function updateText(g) {
    const parts = [t('Atualização disponível')];
    parts.push(g.bytesToDownload > 0 ? t('{b} para baixar', { b: fmtBytes(g.bytesToDownload) }) : t('Em disco: {b}', { b: fmtBytes(g.sizeOnDisk) }));
    const when = Number(g.scheduledAutoUpdate) * 1000;
    if (when > Date.now()) {
      const d = new Date(when);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 86400000);
      const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const day = days === 0 ? t('hoje') : days === 1 ? t('amanhã') : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      parts.push(t('agendada pela Steam para {day}, {hm}', { day, hm }));
    }
    return parts.join(' · ');
  }

  function structureSig() {
    return JSON.stringify({
      tab: activeTab,
      det: !!state.steamDetected,
      a: (state.active || []).map(x => x.appid),
      p: (state.paused || []).map(x => x.appid),
      w: (state.queued || []).map(x => x.appid),
      f: (state.finished || []).map(x => x.appid),
      u: (state.updates || []).map(x => x.appid),
      ni: activeTab === 'notInstalled' ? (state.notInstalled || []).length : 0,
      q: activeTab === 'notInstalled' ? searchQuery : '',
      k: !!(state.config && state.config.hasApiKey)
    });
  }

  function syncToolbarButtons() {
    const count = Number(state && state.totalAttention) || 0;
    const isDownloading = !!(state && state.active && state.active.length);
    document.querySelectorAll('[data-fk-steam-dl-btn]').forEach(btn => {
      btn.classList.toggle('has-active-dl', isDownloading);
      const badge = btn.querySelector('[data-fk-steam-dl-badge]');
      if (badge) {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.hidden = count <= 0;
      }
      btn.title = isDownloading
        ? t({ one: 'Downloads da Steam · {n} ativo', other: 'Downloads da Steam · {n} ativos' }, { n: state.active.length })
        : count > 0
          ? t({ one: 'Downloads da Steam · {n} pendente', other: 'Downloads da Steam · {n} pendentes' }, { n: count })
          : t('Downloads da Steam');
    });
  }

  function patchProgressInPlace() {
    if (!hostEl) return false;
    const spdEl = hostEl.querySelector('[data-dl-speed]');
    const spd = state.speed || { mbps: 0, mbPerSec: 0 };
    if (spdEl) {
      spdEl.textContent = spd.mbPerSec > 0 ? `${spd.mbPerSec} MB/s · ${spd.mbps} Mbps` : '';
      spdEl.hidden = spd.mbPerSec <= 0;
    }

    const byId = new Map();
    for (const g of [...(state.active || []), ...(state.queued || []), ...(state.paused || [])]) {
      byId.set(g.appid, g);
    }

    let allMatched = true;
    for (const [appid, g] of byId) {
      const row = hostEl.querySelector(`.fkdl-row[data-dl-row="${appid}"]`);
      if (!row) { allMatched = false; break; }
      const pct = Math.max(0, Math.min(100, Number(g.progressPct) || 0));
      const meta = row.querySelector('[data-dl-meta]');
      const fill = row.querySelector('[data-dl-fill]');
      const pctEl = row.querySelector('[data-dl-pct]');
      if (meta) meta.textContent = progressText(g);
      const vivo = row.querySelector('[data-dl-live]');
      if (vivo) { vivo.textContent = liveText(g); vivo.hidden = !vivo.textContent; }
      if (fill) fill.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;
    }
    return allMatched;
  }

  function applyState(next) {
    if (!next || typeof next !== 'object') return;
    state = { ...state, ...next };
    syncToolbarButtons();
    for (const fn of listeners) {
      try { fn(state); } catch {}
    }
    if (!hostEl) return;
    const sig = structureSig();
    if (sig === lastStructureSig && activeTab === 'queue' && patchProgressInPlace()) {
      updateBannerDom();
      return;
    }
    // Na aba Configurações (ou com input focado), o polling de 2s nunca pode recriar o DOM e apagar o que o usuário colou/digitou.
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const typingInHost = !!(activeEl && hostEl.contains(activeEl) && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA'));
    if (sig === lastStructureSig && (activeTab === 'config' || activeTab === 'notInstalled' || typingInHost)) {
      updateBannerDom();
      return;
    }
    if (typingInHost && activeTab === 'config') {
      updateBannerDom();
      return;
    }
    renderPage();
  }

  async function refresh(force = false) {
    const a = api();
    if (!a || !a.steamDownloadsState) return state;
    try {
      const next = await a.steamDownloadsState({ force: !!force });
      applyState(next);
    } catch (e) {
      statusMsg = t('Não foi possível ler o estado da Steam: {e}', { e: e.message || e });
      updateBannerDom();
    }
    return state;
  }

  // Steam na conta do Orbitals (util/steam-conta.js): a pergunta, o interruptor e o aviso de Steam ausente
  const conta = () => root.FORK_HUB.steamConta();
  const semSteam = () => conta().then(m => m.semSteam());

  async function trigger(action, appid, feedback) {
    const a = api();
    if (!a || !a.steamDownloadsAction) return;
    try {
      const r = await a.steamDownloadsAction({ action, appid });
      if (r && r.code === 'sem-app') { statusMsg = await semSteam(); updateBannerDom(); return; }
      statusMsg = feedback || t('Comando enviado para a Steam.');
      updateBannerDom();
      setTimeout(() => { refresh(true); }, 1200);
    } catch (e) {
      statusMsg = t('Falha ao acionar a Steam: {e}', { e: e.message || e });
      updateBannerDom();
    }
  }

  // Botão Atualizar da página do jogo: a Steam baixa por trás e o andamento aparece no próprio botão
  const START_MS = 25000;
  async function startUpdate(appid, btn) {
    const a = api(), label = btn && btn.querySelector('span');
    if (!a || !a.steamDownloadsAction || !label || btn.getAttribute('aria-busy') === 'true' || btn.dataset.done) return;
    if (btn.dataset.steamQueue) { trigger('openDownloads', appid); return; }
    const say = x => { label.textContent = x; };
    let off = () => {}, late = 0, began = false;
    const stop = (txt, k) => { off(); clearTimeout(late); btn.removeAttribute('aria-busy'); if (k) btn.dataset[k] = '1'; say(txt); };
    btn.setAttribute('aria-busy', 'true');
    say(t('Iniciando…'));
    try {
      const r = await a.steamDownloadsAction({ action: 'update', appid });
      if (r && r.code === 'sem-app') { stop(t('Atualizar')); await semSteam(); return; }
      if (r && r.mods) { stop(t('Jogo com mods: atualize pela Steam'), 'steamQueue'); return; }
      const has = (list, s) => (s[list] || []).find(x => String(x.appid) === String(appid));
      const look = s => {
        if (!btn.isConnected) { off(); clearTimeout(late); return; }
        const g = has('active', s) || has('queued', s) || has('paused', s);
        if (g) { began = true; clearTimeout(late); say(`${stateLabel(g.state)} ${g.progressPct || 0}%`); } else if (!has('updates', s)) stop(t('Atualizado'), 'done');
      };
      off = onChange(look);
      late = setTimeout(() => { if (!began) stop(t('A Steam não começou: abrir a fila'), 'steamQueue'); }, START_MS);
      setTimeout(() => refresh(true), 1500);
    } catch (e) {
      stop(t('Falha ao acionar a Steam: {e}', { e: e.message || e }));
    }
  }

  async function syncOwned(force = true) {
    const a = api();
    if (!a || !a.steamDownloadsRefreshOwned) return false;
    let deu = false;
    busyMsg = t('Sincronizando biblioteca da conta Steam…');
    statusMsg = '';
    updateBannerDom();
    try {
      const r = await a.steamDownloadsRefreshOwned({ force });
      busyMsg = '';
      if (r && r.ok) {
        deu = true;
        if (r.state) applyState(r.state);
        statusMsg = t('Biblioteca sincronizada · {n} jogos na conta · {ni} não instalados.', { n: r.count, ni: (state.notInstalled || []).length });
        if (window.FORK_BG_ACTIVITY && window.FORK_BG_ACTIVITY.toast) {
          window.FORK_BG_ACTIVITY.toast(t('Conta Steam sincronizada'), statusMsg, { dedupeKey: 'steam:sync:ok' });
        }
      } else {
        statusMsg = (r && r.error) || t('Não foi possível sincronizar a biblioteca Steam.');
        if (window.FORK_BG_ACTIVITY && window.FORK_BG_ACTIVITY.toast) {
          window.FORK_BG_ACTIVITY.toast(t('Falha ao sincronizar Steam'), statusMsg, { kind: 'err', dedupeKey: 'steam:sync:err' });
        }
      }
    } catch (e) {
      busyMsg = '';
      statusMsg = t('Erro na Steam Web API: {e}', { e: e.message || e });
    }
    renderPage();
    return deu;
  }

  function updateBannerDom() {
    if (!hostEl) return;
    const banner = hostEl.querySelector('#fkdlBanner');
    if (!banner) return;
    const msg = busyMsg || statusMsg;
    banner.textContent = msg;
    banner.hidden = !msg;
  }

  function coverImgHtml(g) {
    const fb = g.fallbackCoverUrl || (g.appid ? `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${g.appid}/header.jpg` : '');
    return `<img class="fkdl-cover" src="${esc(g.coverUrl)}" data-fb="${esc(fb)}" alt="" loading="lazy" decoding="async">`;
  }

  function onCoverError(e) {
    const img = e.target;
    if (!img || !img.classList || !img.classList.contains('fkdl-cover')) return;
    const fb = img.getAttribute('data-fb') || '';
    if (fb && img.src !== fb) {
      img.removeAttribute('data-fb');
      img.src = fb;
      return;
    }
    const ph = document.createElement('div');
    ph.className = 'fkdl-cover fkdl-cover-fallback';
    ph.innerHTML = ICON_DL;
    img.replaceWith(ph);
  }

  function renderQueueTab() {
    const active = state.active || [];
    const paused = state.paused || [];
    const queued = state.queued || [];
    const finished = state.finished || [];
    const updates = state.updates || [];
    const spd = state.speed || { mbps: 0, mbPerSec: 0 };

    if (!state.steamDetected) {
      return `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">${t('Pasta da Steam não encontrada')}</h3>
          <p>${t('Verifique se a Steam está instalada ou configure o caminho da Steam em Configurações.')}</p>
          <div class="fkdl-empty-acts">
            <button type="button" class="fkc-btn" data-dl-act="getSteam" data-fx data-fx-group="content" data-fx-id="dl-get-steam" data-fx-hints="ok:${t('Baixar a Steam')}">${t('Baixar a Steam')}</button>
            <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-refresh="1" data-fx data-fx-group="content" data-fx-id="dl-retry" data-fx-default data-fx-hints="ok:${t('Verificar')}">${t('Verificar novamente')}</button>
          </div>
        </div>`;
    }

    const parts = [];
    let firstAssigned = false;
    const defAttr = () => { if (firstAssigned) return ''; firstAssigned = true; return ' data-fx-default'; };

    if (active.length) {
      parts.push(`
        <div class="fkdl-sec-head">
          <h2>Baixando agora · ${active.length}</h2>
          <span class="fkdl-speed" data-dl-speed${spd.mbPerSec > 0 ? '' : ' hidden'}>${spd.mbPerSec > 0 ? `${esc(spd.mbPerSec)} MB/s · ${esc(spd.mbps)} Mbps` : ''}</span>
        </div>
      `);
      for (const g of active) {
        const pct = Math.max(0, Math.min(100, Number(g.progressPct) || 0));
        parts.push(`
          <div class="fkdl-row fkdl-row-active" data-dl-row="${esc(g.appid)}">
            ${coverImgHtml(g)}
            <div class="fkdl-info">
              <div class="fkdl-title-line">
                <span class="fkdl-title">${esc(g.title)}</span>
                <span class="fkdl-pct" data-dl-pct>${pct}%</span>
              </div>
              <div class="fkdl-meta" data-dl-meta>${esc(progressText(g))}</div>
              ${liveHtml(g)}
              <div class="fkdl-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i data-dl-fill style="width:${pct}%"></i></div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn" data-dl-act="openDownloads" data-fx data-fx-group="content" data-fx-id="dl-open-${esc(g.appid)}"${defAttr()} data-fx-hints="ok:${t('Abrir na Steam')}">${t('Ver na Steam')}</button>
            </div>
          </div>
        `);
      }
    }

    const parados = [
      { lista: queued, titulo: t('Na fila para baixar · {n}', { n: queued.length }), id: 'dl-queue-', botao: t('Ver na Steam'), primario: '' },
      { lista: paused, titulo: t('Pausados · {n}', { n: paused.length }), id: 'dl-resume-', botao: t('Retomar na Steam'), primario: ' fkdl-btn-primary' }
    ];
    for (const { lista, titulo, id, botao, primario } of parados) {
      if (!lista.length) continue;
      parts.push(`<div class="fkdl-sec-head"><h2>${titulo}</h2></div>`);
      for (const g of lista) {
        const pct = Math.max(0, Math.min(100, Number(g.progressPct) || 0));
        parts.push(`
          <div class="fkdl-row" data-dl-row="${esc(g.appid)}">
            ${coverImgHtml(g)}
            <div class="fkdl-info">
              <div class="fkdl-title-line">
                <span class="fkdl-title">${esc(g.title)}</span>
                <span class="fkdl-pct" data-dl-pct>${pct}%</span>
              </div>
              <div class="fkdl-meta" data-dl-meta>${esc(progressText(g))}</div>
              ${liveHtml(g)}
              <div class="fkdl-bar"><i data-dl-fill style="width:${pct}%"></i></div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn${primario}" data-dl-act="openDownloads" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="${id}${esc(g.appid)}"${defAttr()} data-fx-hints="ok:${t('Abrir fila na Steam')}">${botao}</button>
            </div>
          </div>
        `);
      }
    }

    if (finished.length) {
      parts.push(`<div class="fkdl-sec-head"><h2>${t('Terminados agora · {n}', { n: finished.length })}</h2></div>`);
      for (const g of finished) {
        parts.push(`
          <div class="fkdl-row" data-dl-row="${esc(g.appid)}">
            ${coverImgHtml(g)}
            <div class="fkdl-info">
              <div class="fkdl-title">${esc(g.title)}</div>
              <div class="fkdl-meta">${esc(t('Pronto para jogar · {b} em disco', { b: fmtBytes(g.sizeOnDisk) }))}</div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-play="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-play-${esc(g.appid)}"${defAttr()} data-fx-hints="ok:${t('Jogar')}">${t('Jogar')}</button>
            </div>
          </div>
        `);
      }
    }

    if (updates.length) {
      parts.push(`<div class="fkdl-sec-head"><h2>${t('Atualizações pendentes · {n}', { n: updates.length })}</h2></div>`);
      for (const g of updates) {
        parts.push(`
          <div class="fkdl-row" data-dl-row="${esc(g.appid)}">
            ${coverImgHtml(g)}
            <div class="fkdl-info">
              <div class="fkdl-title">${esc(g.title)}</div>
              <div class="fkdl-meta">${esc(updateText(g))}</div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-act="update" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-upd-${esc(g.appid)}"${defAttr()} data-fx-hints="ok:${t('Atualizar')}">${t('Atualizar')}</button>
              <button type="button" class="fkc-btn" data-dl-act="validate" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-val-${esc(g.appid)}" data-fx-hints="ok:${t('Validar')}">${t('Validar')}</button>
            </div>
          </div>
        `);
      }
    }

    if (!active.length && !queued.length && !paused.length && !finished.length && !updates.length) {
      const libs = state.librariesCount || 1, libsTxt = t({ one: 'Nenhum download ativo ou atualização pendente na {n} biblioteca monitorada.', other: 'Nenhum download ativo ou atualização pendente nas {n} bibliotecas monitoradas.' }, { n: libs });
      const acts = `<div class="fkdl-empty-acts">
            <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-refresh="1" data-fx data-fx-group="content" data-fx-id="dl-check-now" data-fx-default data-fx-hints="ok:${t('Verificar')}">${t('Verificar agora')}</button>
            <button type="button" class="fkc-btn" data-dl-act="openDownloads" data-fx data-fx-group="content" data-fx-id="dl-open-steam" data-fx-hints="ok:${t('Abrir Steam')}">${t('Abrir fila na Steam')}</button>
          </div>`;
      parts.push(emptyUi({ icon: 'download', title: t('Tudo atualizado na Steam'), text: libsTxt, action: acts }, `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">${t('Tudo atualizado na Steam')}</h3>
          <p>${libsTxt}</p>
          ${acts}
        </div>
      `));
    }

    return parts.join('');
  }

  function renderNotInstalledTab() {
    const cfg = state.config || {};
    const falta = root.FORK_STEAM_CONTA ? root.FORK_STEAM_CONTA.falta(cfg) : '';
    if (!cfg.hasApiKey || falta) {
      return `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">${t('Veja todos os jogos da sua conta Steam')}</h3>
          <p>${esc(falta || t('Configure uma Steam Web API Key opcional para listar aqui os jogos que não estão instalados e disparar a instalação direto do Orbitals.'))}</p>
          <div class="fkdl-empty-acts">
            <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-tab="config" data-fx data-fx-group="content" data-fx-id="dl-go-cfg" data-fx-default data-fx-hints="ok:${t('Configurar')}">${t('Configurar API Key')}</button>
          </div>
        </div>`;
    }

    const all = state.notInstalled || [];
    const newCount = all.filter(g => g.isNew || !g.playtimeMinutes).length;
    const q = searchQuery.trim().toLowerCase();
    let list = q ? all.filter(g => g.title.toLowerCase().includes(q)) : all.slice();
    if (ownedFilter === 'new') {
      list = list.filter(g => g.isNew || !g.playtimeMinutes).sort((a, b) => a.title.localeCompare(b.title));
    } else if (ownedFilter === 'alpha') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    const head = `
      <div class="fkdl-toolbar">
        <input type="search" class="fkdl-search" id="fkdlSearch" placeholder="${t('Filtrar jogos não instalados…')}" value="${esc(searchQuery)}">
        <button type="button" class="fkc-btn${ownedFilter === 'all' ? ' fkdl-btn-primary' : ''}" data-dl-filter="all" data-fx data-fx-group="content" data-fx-id="dl-flt-all" data-fx-hints="ok:${t('Todos')}">${t('Todos · {n}', { n: all.length })}</button>
        <button type="button" class="fkc-btn${ownedFilter === 'new' ? ' fkdl-btn-primary' : ''}" data-dl-filter="new" data-fx data-fx-group="content" data-fx-id="dl-flt-new" data-fx-hints="ok:${t('Jogos novos')}">${t('Novos · {n}', { n: newCount })}</button>
        <button type="button" class="fkc-btn${ownedFilter === 'alpha' ? ' fkdl-btn-primary' : ''}" data-dl-filter="alpha" data-fx data-fx-group="content" data-fx-id="dl-flt-alpha" data-fx-hints="ok:A-Z">A–Z</button>
        <button type="button" class="fkc-btn" data-dl-sync-owned="1" data-fx data-fx-group="content" data-fx-id="dl-sync-owned" data-fx-hints="ok:Sincronizar">Sincronizar</button>
      </div>
    `;

    if (!all.length) {
      const ti = t('Nenhum jogo não instalado em cache'), tx = t('Acione Sincronizar para buscar sua biblioteca completa da Steam (incluindo jogos recém-comprados).');
      return head + emptyUi({ icon: 'library', title: ti, text: tx }, `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">${ti}</h3>
          <p>${tx}</p>
        </div>`);
    }

    if (!list.length) {
      return head + emptyUi({ icon: 'search', title: t('Nenhum jogo encontrado'), text: t('Nenhum jogo corresponde a este filtro.'), compact: true }, `<div class="fkdl-empty"><p>${t('Nenhum jogo encontrado para este filtro.')}</p></div>`);
    }

    const rows = list.slice(0, 80).map((g, i) => `
      <div class="fkdl-row">
        ${coverImgHtml(g)}
        <div class="fkdl-info">
          <div class="fkdl-title">${esc(g.title)}</div>
          <div class="fkdl-meta">${(g.isNew || !g.playtimeMinutes) ? t('Novo · Nunca jogado') : esc(fmtPlaytime(g.playtimeMinutes))} · ${t('Não instalado')}</div>
        </div>
        <div class="fkdl-acts">
          <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-act="install" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-inst-${esc(g.appid)}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Instalar')}">${t('Instalar')}</button>
        </div>
      </div>
    `).join('');

    const extra = list.length > 80 ? `<div class="fkdl-foot-note">${t('Mostrando 80 de {n} jogos. Use a busca acima para refinar.', { n: list.length })}</div>` : '';
    return head + rows + extra;
  }

  function contaHtml() {
    if (!root.FORK_STEAM_CONTA) return '';
    const v = root.FORK_STEAM_CONTA.view();
    return `<div class="fkdl-cfg-card"><div class="fkdl-cfg-row">
        <span><span id="fkdlConta">${esc(v.title)}</span><span class="fkdl-cfg-sub" aria-live="polite">${esc(v.sub)}</span></span>
        <button type="button" class="fkc-btn" role="switch" aria-labelledby="fkdlConta" aria-checked="${v.on}" data-cfg="steam.conta" data-dl-conta="1" data-fx data-fx-group="content" data-fx-id="dl-conta" data-fx-hints="ok:${t('Alternar')}">${v.on ? t('Ligado') : t('Desligado')}</button>
      </div></div>`;
  }

  function renderConfigTab() {
    const cfg = state.config || {};
    return `
      <div class="fkdl-cfg">
        <div class="fkdl-cfg-card">
          <div class="fkdl-cfg-row">
            <span>${t('Status da Steam local')}</span>
            <strong>${state.steamDetected ? t({ one: 'Detectada · {n} biblioteca', other: 'Detectada · {n} bibliotecas' }, { n: state.librariesCount || 1 }) : t('Não detectada')}</strong>
          </div>
          <div class="fkdl-cfg-row">
            <span>${t('Conta detectada')}</span>
            <strong>${esc(cfg.accountName || t('Nenhuma'))}${cfg.detectedSteamId ? ` · ${esc(cfg.detectedSteamId)}` : ''}</strong>
          </div>
          <div class="fkdl-cfg-row">
            <span id="fkdlAwake">${t('Não deixar o PC dormir enquanto a Steam baixa')}</span>
            <button type="button" class="fkc-btn" role="switch" aria-labelledby="fkdlAwake" aria-checked="${cfg.keepAwake !== false}" data-dl-awake="1" data-fx data-fx-group="content" data-fx-id="dl-awake" data-fx-hints="ok:${t('Alternar')}">${cfg.keepAwake !== false ? t('Ligado') : t('Desligado')}</button>
          </div>
        </div>

        <label class="fkdl-field">
          <span>${t('SteamID64 (preenchido automaticamente quando detectado)')}</span>
          <input type="text" id="fkdlSteamId" value="${esc(draftSteamId != null ? draftSteamId : (cfg.steamId || ''))}" placeholder="${t('Ex.: 76561198000000000')}">
        </label>

        <label class="fkdl-field">
          <span>${t('Steam Web API Key · {s}', { s: cfg.hasApiKey ? t('Configurada e criptografada') : t('Opcional para listar jogos não instalados') })}</span>
          <input type="password" id="fkdlApiKey" value="${esc(draftApiKey)}" placeholder="${cfg.hasApiKey ? t('Deixe vazio para manter a chave salva') : t('Cole sua Steam Web API Key')}">
        </label>

        <div class="fkdl-cfg-acts">
          <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-save-cfg="1" data-fx data-fx-group="content" data-fx-id="dl-save-cfg" data-fx-default data-fx-hints="ok:${t('Salvar')}">${t('Salvar e sincronizar')}</button>
          ${cfg.hasApiKey ? '<button type="button" class="fkc-btn" data-dl-clear-key="1" data-fx data-fx-group="content" data-fx-id="dl-clear-key" data-fx-hints="ok:' + t('Remover chave') + '">' + t('Remover API Key') + '</button>' : ''}
        </div>
        ${contaHtml()}
        <p class="fkdl-help">${t('A chave fica criptografada neste aparelho e serve para consultar sua lista de jogos na Steam. Com Usar em todos os meus aparelhos ligado, ela também fica cifrada na sua conta do Orbitals.')}</p>
      </div>
    `;
  }

  function renderPage() {
    if (!hostEl) return;
    lastStructureSig = structureSig();
    const focused = pageEngine && pageEngine.focused ? pageEngine.focused() : null;
    const focusedId = focused ? focused.getAttribute('data-fx-id') : '';
    const focusedRow = focused && focused.closest('[data-dl-row]') ? focused.closest('[data-dl-row]').getAttribute('data-dl-row') : '';

    const qCount = Number(state.totalAttention) || 0;
    const niCount = (state.notInstalled || []).length;
    const tabLabels = {
      queue: `${t('Fila e atualizações')}${qCount ? ` · ${qCount}` : ''}`,
      notInstalled: `${t('Não instalados')}${niCount ? ` · ${niCount}` : ''}`,
      config: t('Configurações')
    };

    const tabsInner = TABS.map(t => `<button type="button" class="fkl-tab${activeTab === t.id ? ' sel' : ''}" data-dl-tab="${t.id}">${esc(tabLabels[t.id])}</button>`).join('');
    const tabsBar = isConsoleMode
      ? `<nav class="fkl-tabs fkdl-tabs" aria-label="${t('Downloads da Steam')}">${tabsInner}</nav>`
      : `<nav class="fkdl-tabs-std" aria-label="${t('Downloads da Steam')}">${tabsInner}</nav>`;

    const bodyHtml = activeTab === 'queue'
      ? renderQueueTab()
      : activeTab === 'notInstalled'
        ? renderNotInstalledTab()
        : renderConfigTab();

    hostEl.innerHTML = `
      <section class="fkdl-page${isConsoleMode ? ' is-console' : ' is-std'}" aria-label="${t('Downloads da Steam')}">
        <header class="fkdl-page-head">
          ${tabsBar}
          <div class="fkdl-page-acts">
            <button type="button" class="fkc-btn" data-dl-refresh="1" data-fx data-fx-group="content" data-fx-id="dl-top-refresh" data-fx-hints="ok:Atualizar">Atualizar</button>
            <button type="button" class="fkc-btn" data-dl-act="openDownloads" data-fx data-fx-group="content" data-fx-id="dl-top-steam" data-fx-hints="ok:${t('Abrir na Steam')}">${t('Abrir na Steam')}</button>
          </div>
        </header>
        <div class="fkdl-banner" id="fkdlBanner"${(busyMsg || statusMsg) ? '' : ' hidden'}>${esc(busyMsg || statusMsg)}</div>
        <div class="fkdl-list" id="fkdlBody">${bodyHtml}</div>
      </section>
    `;

    const searchInput = hostEl.querySelector('#fkdlSearch');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        searchQuery = e.target.value || '';
        renderPage();
        const again = hostEl && hostEl.querySelector('#fkdlSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    const steamIdInput = hostEl.querySelector('#fkdlSteamId');
    if (steamIdInput) steamIdInput.addEventListener('input', e => { draftSteamId = e.target.value || ''; });
    const apiKeyInput = hostEl.querySelector('#fkdlApiKey');
    if (apiKeyInput) apiKeyInput.addEventListener('input', e => { draftApiKey = e.target.value || ''; });

    if (pageEngine && focusedId) {
      // o botão muda de nome quando o jogo troca de seção (baixando, fila, terminado): o foco segue o jogo
      const target = hostEl.querySelector(`[data-fx-id="${CSS.escape(focusedId)}"]`) || (focusedRow && hostEl.querySelector(`[data-dl-row="${CSS.escape(focusedRow)}"] [data-fx]`));
      if (target) pageEngine.focus(target, 'restore');
      else if (focusedRow) pageEngine.enterGroup('content');
    }
  }

  let salvando = false; // dois toques em Salvar não disparam dois envios
  async function onPageClick(e) {
    if (!hostEl) return;
    const tabBtn = e.target.closest('[data-dl-tab]');
    if (tabBtn) {
      activeTab = tabBtn.getAttribute('data-dl-tab') || 'queue';
      statusMsg = '';
      renderPage();
      if (pageEngine) pageEngine.enterGroup('content');
      return;
    }

    if (e.target.closest('[data-dl-refresh]')) {
      statusMsg = t('Verificando arquivos da Steam…');
      updateBannerDom();
      await refresh(true);
      statusMsg = t('Lista atualizada.');
      updateBannerDom();
      return;
    }

    const fltBtn = e.target.closest('[data-dl-filter]');
    if (fltBtn) {
      ownedFilter = fltBtn.getAttribute('data-dl-filter') || 'all';
      renderPage();
      return;
    }

    if (e.target.closest('[data-dl-sync-owned]')) {
      await syncOwned(true);
      return;
    }

    const playBtn = e.target.closest('[data-dl-play]');
    if (playBtn) {
      const appid = playBtn.getAttribute('data-dl-play') || '', b = root.BS_FORK_BRIDGE;
      const shelf = b && b.getShelves().find(s => s && s.kind !== 'home' && (s.games || []).some(g => g && g.id === 'steam-' + appid));
      // recém-instalado pode ainda não estar na Biblioteca: aí quem abre é a Steam
      if (shelf) b.launchGame(shelf.games.find(g => g && g.id === 'steam-' + appid), shelf);
      else await trigger('run', appid, t('Iniciando jogo pela Steam.'));
      return;
    }

    const awakeBtn = e.target.closest('[data-dl-awake]');
    if (awakeBtn) {
      const a = api();
      if (!a || !a.steamDownloadsSetConfig) return;
      const on = awakeBtn.getAttribute('aria-checked') !== 'true';
      try { await a.steamDownloadsSetConfig({ keepAwake: on }); } catch (err) { statusMsg = t('Não foi possível salvar: {s}', { s: (err && err.message) || err }); updateBannerDom(); return; }
      awakeBtn.setAttribute('aria-checked', String(on));
      awakeBtn.textContent = on ? t('Ligado') : t('Desligado');
      await refresh(true);
      return;
    }

    const actBtn = e.target.closest('[data-dl-act]');
    if (actBtn) {
      const action = actBtn.getAttribute('data-dl-act');
      const appid = actBtn.getAttribute('data-appid') || '';
      const msgMap = {
        install: t('Solicitação de instalação enviada à Steam.'),
        run: t('Iniciando jogo pela Steam.'),
        validate: t('Verificação de integridade solicitada à Steam.'),
        openDownloads: t('Abrindo fila de downloads na Steam (sem iniciar o jogo).'),
        getSteam: t('Página da Steam aberta no navegador.')
      };
      await trigger(action, appid, msgMap[action]);
      return;
    }

    if (e.target.closest('[data-dl-conta]')) {
      if (salvando) return;
      salvando = true;
      try { statusMsg = (await (await conta()).alternar()) || statusMsg; }
      catch (err) { statusMsg = t('Não foi possível salvar: {s}', { s: (err && err.message) || err }); }
      finally { salvando = false; }
      updateBannerDom();
      return;
    }

    if (e.target.closest('[data-dl-save-cfg]')) {
      const a = api();
      if (!a || !a.steamDownloadsSetConfig || salvando) return;
      salvando = true;
      const steamIdEl = hostEl.querySelector('#fkdlSteamId');
      const apiKeyEl = hostEl.querySelector('#fkdlApiKey');
      const steamId = steamIdEl ? steamIdEl.value : (draftSteamId != null ? draftSteamId : '');
      const apiKeyVal = (apiKeyEl ? apiKeyEl.value : '') || draftApiKey || '';
      const patch = { steamId: String(steamId || '').trim() };
      if (apiKeyVal.trim()) patch.apiKey = apiKeyVal.trim();
      busyMsg = t('Salvando configurações…');
      statusMsg = '';
      updateBannerDom();
      try {
        await a.steamDownloadsSetConfig(patch);
        draftApiKey = '';
        draftSteamId = null;
        await refresh(true);
        busyMsg = '';
        if (state.config && state.config.hasApiKey) {
          // chave recusada, sem internet ou a pessoa já saiu daqui: a pergunta fica para o aviso da central
          const msg = await syncOwned(true) && hostEl ? await (await conta()).perguntar() : '';
          if (msg) { statusMsg = msg; updateBannerDom(); }
        } else {
          statusMsg = t('Configurações salvas. Cole sua Steam Web API Key para sincronizar os jogos não instalados.');
          renderPage();
        }
      } catch (err) {
        busyMsg = '';
        statusMsg = t('Não foi possível salvar: {s}', { s: (err && err.message) || err });
        updateBannerDom();
      } finally { salvando = false; }
      return;
    }

    if (e.target.closest('[data-dl-clear-key]')) {
      const a = api();
      if (!a || !a.steamDownloadsSetConfig) return;
      draftApiKey = '';
      await a.steamDownloadsSetConfig({ apiKey: '' });
      await refresh(true);
      statusMsg = t('API Key removida.');
      renderPage();
    }
  }

  function mount(host, opts = {}) {
    unmount();
    hostEl = host;
    pageEngine = opts.engine || null;
    isConsoleMode = !!opts.consoleMode;
    if (opts.tab && TABS.some(t => t.id === opts.tab)) activeTab = opts.tab;
    else activeTab = 'queue';
    statusMsg = '';
    busyMsg = '';
    draftSteamId = null;
    draftApiKey = '';

    hostEl.addEventListener('click', onPageClick);
    hostEl.addEventListener('error', onCoverError, true);
    renderPage();
    refresh(true);
    conta().then(() => { if (hostEl === host) renderPage(); }).catch(e => console.warn('[fork:steam-dl] conta da Steam:', e.message));

    pollTimer = setInterval(() => {
      if (hostEl && !(state.active || []).some(g => g.liveTotal > 0)) refresh(true); // ao vivo, a novidade chega sozinha
    }, 2000);
  }

  function unmount() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (hostEl) {
      hostEl.removeEventListener('click', onPageClick);
      hostEl.removeEventListener('error', onCoverError, true);
      hostEl = null;
    }
    pageEngine = null;
    lastStructureSig = '';
  }

  function handleAction(act, engine) {
    if (act === 'lt' || act === 'rt') {
      const order = TABS.map(t => t.id);
      const i = order.indexOf(activeTab);
      activeTab = order[(i + (act === 'rt' ? 1 : -1) + order.length) % order.length];
      statusMsg = '';
      renderPage();
      if (engine) engine.enterGroup('content');
      return true;
    }
    if (act === 'back') return 'bar';
    if (engine) {
      engine.handle(act);
      return true;
    }
    return false;
  }

  let modalHostBack = null;
  let libraryRefreshBusy = false;

  async function refreshLibraryAndDownloads() {
    if (libraryRefreshBusy) return { ok: false, busy: true };
    libraryRefreshBusy = true;
    const bridge = root.BS_FORK_BRIDGE || null;
    try {
      const tasks = [refresh(true).catch(e => console.warn('[fork:steam-dl] refresh failed:', e && e.message))];
      if (bridge && typeof bridge.rescanLibrary === 'function') {
        tasks.push(bridge.rescanLibrary().catch(e => console.warn('[fork:steam-dl] rescanLibrary failed:', e && e.message)));
      }
      if (state && state.config && state.config.hasApiKey) {
        tasks.push(syncOwned(true).catch(e => console.warn('[fork:steam-dl] syncOwned failed:', e && e.message)));
      }
      await Promise.all(tasks);
      if (bridge && typeof bridge.toast === 'function') {
        bridge.toast(t('Biblioteca Steam atualizada'));
      }
      return { ok: true };
    } finally {
      libraryRefreshBusy = false;
    }
  }

  function openPage(opts = {}) {
    if (root.FORK_CONSOLE && typeof root.FORK_CONSOLE.openDownloads === 'function' && document.querySelector('#forkHub.fkc-root')) {
      root.FORK_CONSOLE.openDownloads(opts);
      return;
    }
    if (root.FORK_LAYOUT_PLATFORM_HUB && typeof root.FORK_LAYOUT_PLATFORM_HUB.openDownloads === 'function' && root.FORK_HUB && root.FORK_HUB.getLayout && root.FORK_HUB.getLayout() === 'platform-hub') {
      root.FORK_LAYOUT_PLATFORM_HUB.openDownloads(opts);
      return;
    }
    if (root.FORK_MODAL && typeof root.FORK_MODAL.open === 'function') {
      if (modalHostBack && modalHostBack.isConnected) return;
      modalHostBack = root.FORK_MODAL.open({
        ariaLabel: t('Downloads e atualizações da Steam'),
        className: 'fkdl-modal-back',
        html: `<div class="fk-modal" style="width:min(1240px,94vw);height:88vh;display:flex;flex-direction:column">
          <div class="fk-modal-head">
            <h2 style="margin:0;font-size:18px;font-weight:600">${t('Downloads Steam')}</h2>
            <button type="button" class="fk-btn small" data-fkdl-close="1">${t('Fechar')}</button>
          </div>
          <div class="fk-modal-body" data-fkdl-host="1" style="flex:1;min-height:0;overflow-y:auto"></div>
        </div>`,
        onClose: () => {
          unmount();
          modalHostBack = null;
        }
      });
      const closeBtn = modalHostBack.querySelector('[data-fkdl-close]');
      if (closeBtn) closeBtn.addEventListener('click', () => modalHostBack && modalHostBack._fkClose());
      const bodyHost = modalHostBack.querySelector('[data-fkdl-host]');
      if (bodyHost) mount(bodyHost, { tab: opts && opts.tab });
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    const a = api();
    if (!a) return;
    if (a.onSteamDownloadsChanged) {
      a.onSteamDownloadsChanged(applyState);
    }
    refresh(false);
  }

  function getBadge(gameId) {
    return (state && state.badgesByGameId && state.badgesByGameId[gameId]) || null;
  }

  function badgeHtml(gameId) {
    const b = getBadge(gameId);
    if (!b) return '';
    if (b.state === 'downloading' || b.state === 'staging' || b.state === 'starting' || b.state === 'verifying') {
      return `<span class="fkdl-card-badge is-dl">${b.progressPct || 0}%</span>`;
    }
    if (b.state === 'queued') return `<span class="fkdl-card-badge is-paused">${t('Na fila {n}%', { n: b.progressPct || 0 })}</span>`;
    if (b.state === 'paused') {
      return `<span class="fkdl-card-badge is-paused">${t('Pausado {n}%', { n: b.progressPct || 0 })}</span>`;
    }
    if (b.state === 'update_required') {
      return '<span class="fkdl-card-badge is-upd">' + t('Atualizar') + '</span>';
    }
    return '';
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  root.FORK_STEAM_DOWNLOADS = {
    mount,
    unmount,
    handleAction,
    openPage,
    openModal: openPage,
    refresh,
    refreshLibraryAndDownloads,
    isLibraryRefreshing: () => libraryRefreshBusy,
    syncOwned,
    trigger,
    startUpdate,
    getState: () => state,
    getBadge,
    badgeHtml,
    getNotInstalled: () => (state && state.notInstalled) || [],
    syncToolbarButtons,
    onChange,
    ICON_DL
  };
})(window);
