'use strict';
// [FORK] Página nativa de Downloads, Atualizações e Jogos Não Instalados da Steam.
// Montada diretamente dentro da casca do Tema Console (.fkc-host) e do Tema Padrão (#fkContent),
// seguindo guia.md (tokens --fkc-*, pesos até 600, tabular-nums, zero travessão conectivo)
// e atualizando barras de progresso in-place sem reconstruir o DOM nem perder foco.
(function (root) {
  // [FORK] standard empty state of the Console theme; the Padrão theme keeps its own markup
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState && hostEl && hostEl.closest && hostEl.closest('.fkc-root') ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const ICON_DL = '<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';

  const TABS = [
    { id: 'queue', label: 'Fila e atualizações' },
    { id: 'notInstalled', label: 'Não instalados' },
    { id: 'config', label: 'Configurações' }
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
    config: { steamDetected: false, steamId: '', detectedSteamId: '', accountName: '', hasApiKey: false }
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
  const glyph = btn => (root.FORK_CONSOLE && root.FORK_CONSOLE.glyph ? root.FORK_CONSOLE.glyph(btn) : '');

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
    if (!m) return 'Nunca jogado';
    if (m < 60) return `${m} min`;
    const h = (m / 60).toFixed(m >= 600 ? 0 : 1);
    return `${h} h jogadas`;
  }

  function stateLabel(st) {
    if (st === 'downloading') return 'Baixando';
    if (st === 'staging') return 'Gravando em disco';
    if (st === 'starting') return 'Iniciando';
    if (st === 'paused') return 'Pausado';
    if (st === 'update_required') return 'Atualização pendente';
    return 'Instalado';
  }

  function progressText(g) {
    const base = `${stateLabel(g.state)} · ${g.progressPct || 0}%`;
    if (g.state === 'staging' && g.bytesToStage > 0) {
      return `${base} · ${fmtBytes(g.bytesStaged)} / ${fmtBytes(g.bytesToStage)}`;
    }
    if (g.bytesToDownload > 0) {
      return `${base} · ${fmtBytes(g.bytesDownloaded)} / ${fmtBytes(g.bytesToDownload)}`;
    }
    return base;
  }

  // [FORK] "Atualização disponível · 3.24 GB · agendada pela Steam para amanhã, 03:33"
  function updateText(g) {
    const parts = ['Atualização disponível'];
    parts.push(g.bytesToDownload > 0 ? `${fmtBytes(g.bytesToDownload)} para baixar` : `Em disco: ${fmtBytes(g.sizeOnDisk)}`);
    const when = Number(g.scheduledAutoUpdate) * 1000;
    if (when > Date.now()) {
      const d = new Date(when);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 86400000);
      const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const day = days === 0 ? 'hoje' : days === 1 ? 'amanhã' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      parts.push(`agendada pela Steam para ${day}, ${hm}`);
    }
    return parts.join(' · ');
  }

  function structureSig() {
    return JSON.stringify({
      tab: activeTab,
      det: !!state.steamDetected,
      a: (state.active || []).map(x => x.appid),
      p: (state.paused || []).map(x => x.appid),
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
        ? `Downloads da Steam · ${state.active.length} ativo${state.active.length > 1 ? 's' : ''}`
        : count > 0
          ? `Downloads da Steam · ${count} pendente${count > 1 ? 's' : ''}`
          : 'Downloads da Steam';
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
    for (const g of [...(state.active || []), ...(state.paused || [])]) {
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
      statusMsg = 'Não foi possível ler o estado da Steam: ' + (e.message || e);
      updateBannerDom();
    }
    return state;
  }

  async function trigger(action, appid, feedback) {
    const a = api();
    if (!a || !a.steamDownloadsAction) return;
    try {
      await a.steamDownloadsAction({ action, appid });
      statusMsg = feedback || 'Comando enviado para a Steam.';
      updateBannerDom();
      setTimeout(() => { refresh(true); }, 1200);
    } catch (e) {
      statusMsg = 'Falha ao acionar a Steam: ' + (e.message || e);
      updateBannerDom();
    }
  }

  async function syncOwned(force = true) {
    const a = api();
    if (!a || !a.steamDownloadsRefreshOwned) return;
    busyMsg = 'Sincronizando biblioteca da conta Steam…';
    statusMsg = '';
    updateBannerDom();
    try {
      const r = await a.steamDownloadsRefreshOwned({ force });
      busyMsg = '';
      if (r && r.ok) {
        if (r.state) applyState(r.state);
        statusMsg = `Biblioteca sincronizada · ${r.count} jogos na conta · ${(state.notInstalled || []).length} não instalados.`;
      } else {
        statusMsg = (r && r.error) || 'Não foi possível sincronizar a biblioteca Steam.';
      }
    } catch (e) {
      busyMsg = '';
      statusMsg = 'Erro na Steam Web API: ' + (e.message || e);
    }
    renderPage();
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
    const updates = state.updates || [];
    const spd = state.speed || { mbps: 0, mbPerSec: 0 };

    if (!state.steamDetected) {
      return `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">Pasta da Steam não encontrada</h3>
          <p>Verifique se a Steam está instalada ou configure o caminho da Steam em Configurações.</p>
          <div class="fkdl-empty-acts">
            <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-refresh="1" data-fx data-fx-group="content" data-fx-id="dl-retry" data-fx-default data-fx-hints="ok:Verificar">Verificar novamente</button>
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
              <div class="fkdl-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i data-dl-fill style="width:${pct}%"></i></div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn" data-dl-act="openDownloads" data-fx data-fx-group="content" data-fx-id="dl-open-${esc(g.appid)}"${defAttr()} data-fx-hints="ok:Abrir na Steam">Ver na Steam</button>
            </div>
          </div>
        `);
      }
    }

    if (paused.length) {
      parts.push(`<div class="fkdl-sec-head"><h2>Pausados · ${paused.length}</h2></div>`);
      for (const g of paused) {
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
              <div class="fkdl-bar"><i data-dl-fill style="width:${pct}%"></i></div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-act="openDownloads" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-resume-${esc(g.appid)}"${defAttr()} data-fx-hints="ok:Abrir fila na Steam">Retomar na Steam</button>
            </div>
          </div>
        `);
      }
    }

    if (updates.length) {
      parts.push(`<div class="fkdl-sec-head"><h2>Atualizações pendentes · ${updates.length}</h2></div>`);
      for (const g of updates) {
        parts.push(`
          <div class="fkdl-row" data-dl-row="${esc(g.appid)}">
            ${coverImgHtml(g)}
            <div class="fkdl-info">
              <div class="fkdl-title">${esc(g.title)}</div>
              <div class="fkdl-meta">${esc(updateText(g))}</div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-act="openDownloads" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-upd-${esc(g.appid)}"${defAttr()} data-fx-hints="ok:Abrir fila na Steam">Atualizar na Steam</button>
              <button type="button" class="fkc-btn" data-dl-act="validate" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-val-${esc(g.appid)}" data-fx-hints="ok:Validar">Validar</button>
            </div>
          </div>
        `);
      }
    }

    if (!active.length && !paused.length && !updates.length) {
      const libs = state.librariesCount || 1;
      const acts = `<div class="fkdl-empty-acts">
            <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-refresh="1" data-fx data-fx-group="content" data-fx-id="dl-check-now" data-fx-default data-fx-hints="ok:Verificar">Verificar agora</button>
            <button type="button" class="fkc-btn" data-dl-act="openDownloads" data-fx data-fx-group="content" data-fx-id="dl-open-steam" data-fx-hints="ok:Abrir Steam">Abrir fila na Steam</button>
          </div>`;
      parts.push(emptyUi({ icon: 'download', title: 'Tudo atualizado na Steam', text: `Nenhum download ativo ou atualização pendente nas ${libs} biblioteca(s) monitorada(s).`, action: acts }, `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">Tudo atualizado na Steam</h3>
          <p>Nenhum download ativo ou atualização pendente nas ${libs} biblioteca(s) monitorada(s).</p>
          ${acts}
        </div>
      `));
    }

    return parts.join('');
  }

  function renderNotInstalledTab() {
    const cfg = state.config || {};
    if (!cfg.hasApiKey) {
      return `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">Veja todos os jogos da sua conta Steam</h3>
          <p>Configure uma Steam Web API Key opcional para listar aqui os jogos que não estão instalados e disparar a instalação direto do Orbitals.</p>
          <div class="fkdl-empty-acts">
            <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-tab="config" data-fx data-fx-group="content" data-fx-id="dl-go-cfg" data-fx-default data-fx-hints="ok:Configurar">Configurar API Key</button>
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
        <input type="search" class="fkdl-search" id="fkdlSearch" placeholder="Filtrar jogos não instalados…" value="${esc(searchQuery)}">
        <button type="button" class="fkc-btn${ownedFilter === 'all' ? ' fkdl-btn-primary' : ''}" data-dl-filter="all" data-fx data-fx-group="content" data-fx-id="dl-flt-all" data-fx-hints="ok:Todos">Todos · ${all.length}</button>
        <button type="button" class="fkc-btn${ownedFilter === 'new' ? ' fkdl-btn-primary' : ''}" data-dl-filter="new" data-fx data-fx-group="content" data-fx-id="dl-flt-new" data-fx-hints="ok:Jogos novos">Novos · ${newCount}</button>
        <button type="button" class="fkc-btn${ownedFilter === 'alpha' ? ' fkdl-btn-primary' : ''}" data-dl-filter="alpha" data-fx data-fx-group="content" data-fx-id="dl-flt-alpha" data-fx-hints="ok:A-Z">A–Z</button>
        <button type="button" class="fkc-btn" data-dl-sync-owned="1" data-fx data-fx-group="content" data-fx-id="dl-sync-owned" data-fx-hints="ok:Sincronizar">Sincronizar</button>
      </div>
    `;

    if (!all.length) {
      return head + emptyUi({ icon: 'library', title: 'Nenhum jogo não instalado em cache', text: 'Acione Sincronizar para buscar sua biblioteca completa da Steam (incluindo jogos recém-comprados).' }, `
        <div class="fkdl-empty">
          <h3 class="fkdl-empty-title">Nenhum jogo não instalado em cache</h3>
          <p>Acione Sincronizar para buscar sua biblioteca completa da Steam (incluindo jogos recém-comprados).</p>
        </div>`);
    }

    if (!list.length) {
      return head + emptyUi({ icon: 'search', title: 'Nenhum jogo encontrado', text: 'Nenhum jogo corresponde a este filtro.', compact: true }, `<div class="fkdl-empty"><p>Nenhum jogo encontrado para este filtro.</p></div>`);
    }

    const rows = list.slice(0, 80).map((g, i) => `
      <div class="fkdl-row">
        ${coverImgHtml(g)}
        <div class="fkdl-info">
          <div class="fkdl-title">${esc(g.title)}</div>
          <div class="fkdl-meta">${(g.isNew || !g.playtimeMinutes) ? 'Novo · Nunca jogado' : esc(fmtPlaytime(g.playtimeMinutes))} · Não instalado</div>
        </div>
        <div class="fkdl-acts">
          <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-act="install" data-appid="${esc(g.appid)}" data-fx data-fx-group="content" data-fx-id="dl-inst-${esc(g.appid)}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:Instalar">Instalar</button>
        </div>
      </div>
    `).join('');

    const extra = list.length > 80 ? `<div class="fkdl-foot-note">Mostrando 80 de ${list.length} jogos. Use a busca acima para refinar.</div>` : '';
    return head + rows + extra;
  }

  function renderConfigTab() {
    const cfg = state.config || {};
    return `
      <div class="fkdl-cfg">
        <div class="fkdl-cfg-card">
          <div class="fkdl-cfg-row">
            <span>Status da Steam local</span>
            <strong>${state.steamDetected ? `Detectada · ${state.librariesCount || 1} biblioteca${(state.librariesCount || 1) > 1 ? 's' : ''}` : 'Não detectada'}</strong>
          </div>
          <div class="fkdl-cfg-row">
            <span>Conta detectada</span>
            <strong>${esc(cfg.accountName || 'Nenhuma')}${cfg.detectedSteamId ? ` · ${esc(cfg.detectedSteamId)}` : ''}</strong>
          </div>
        </div>

        <label class="fkdl-field">
          <span>SteamID64 (preenchido automaticamente quando detectado)</span>
          <input type="text" id="fkdlSteamId" value="${esc(draftSteamId != null ? draftSteamId : (cfg.steamId || ''))}" placeholder="Ex.: 76561198000000000">
        </label>

        <label class="fkdl-field">
          <span>Steam Web API Key · ${cfg.hasApiKey ? 'Configurada e criptografada' : 'Opcional para listar jogos não instalados'}</span>
          <input type="password" id="fkdlApiKey" value="${esc(draftApiKey)}" placeholder="${cfg.hasApiKey ? 'Deixe vazio para manter a chave salva' : 'Cole sua Steam Web API Key'}">
        </label>

        <div class="fkdl-cfg-acts">
          <button type="button" class="fkc-btn fkdl-btn-primary" data-dl-save-cfg="1" data-fx data-fx-group="content" data-fx-id="dl-save-cfg" data-fx-default data-fx-hints="ok:Salvar">Salvar e sincronizar</button>
          ${cfg.hasApiKey ? '<button type="button" class="fkc-btn" data-dl-clear-key="1" data-fx data-fx-group="content" data-fx-id="dl-clear-key" data-fx-hints="ok:Remover chave">Remover API Key</button>' : ''}
        </div>
        <p class="fkdl-help">A chave é guardada criptografada no Windows (safeStorage) e usada apenas para consultar sua lista de jogos em api.steampowered.com. Ações de instalar e atualizar usam o protocolo steam:// sem exigir login extra.</p>
      </div>
    `;
  }

  function renderPage() {
    if (!hostEl) return;
    lastStructureSig = structureSig();
    const focusedId = pageEngine && pageEngine.focused && pageEngine.focused() ? pageEngine.focused().getAttribute('data-fx-id') : '';

    const qCount = Number(state.totalAttention) || 0;
    const niCount = (state.notInstalled || []).length;
    const tabLabels = {
      queue: `Fila e atualizações${qCount ? ` · ${qCount}` : ''}`,
      notInstalled: `Não instalados${niCount ? ` · ${niCount}` : ''}`,
      config: 'Configurações'
    };

    const tabsInner = TABS.map(t => `<button type="button" class="fkl-tab${activeTab === t.id ? ' sel' : ''}" data-dl-tab="${t.id}">${esc(tabLabels[t.id])}</button>`).join('');
    const tabsBar = isConsoleMode
      ? `<nav class="fkl-tabs fkdl-tabs" aria-label="Downloads da Steam">${glyph('lt')}${tabsInner}${glyph('rt')}</nav>`
      : `<nav class="fkdl-tabs-std" aria-label="Downloads da Steam">${tabsInner}</nav>`;

    const bodyHtml = activeTab === 'queue'
      ? renderQueueTab()
      : activeTab === 'notInstalled'
        ? renderNotInstalledTab()
        : renderConfigTab();

    hostEl.innerHTML = `
      <section class="fkdl-page${isConsoleMode ? ' is-console' : ' is-std'}" aria-label="Downloads da Steam">
        <header class="fkdl-page-head">
          <div class="fkdl-page-title-wrap">
            ${ICON_DL}
            <div>
              <h1 class="fkdl-page-title">Downloads da Steam</h1>
              <p class="fkdl-page-sub">Acompanhe downloads, atualizações pendentes e jogos da sua conta</p>
            </div>
          </div>
          <div class="fkdl-page-acts">
            <button type="button" class="fkc-btn" data-dl-refresh="1" data-fx data-fx-group="content" data-fx-id="dl-top-refresh" data-fx-hints="ok:Atualizar">Atualizar</button>
            <button type="button" class="fkc-btn" data-dl-act="openDownloads" data-fx data-fx-group="content" data-fx-id="dl-top-steam" data-fx-hints="ok:Abrir na Steam">Abrir na Steam</button>
          </div>
        </header>
        ${tabsBar}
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
      const target = hostEl.querySelector(`[data-fx-id="${CSS.escape(focusedId)}"]`);
      if (target) pageEngine.focus(target, 'restore');
    }
  }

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
      statusMsg = 'Verificando arquivos da Steam…';
      updateBannerDom();
      await refresh(true);
      statusMsg = 'Lista atualizada.';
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

    const actBtn = e.target.closest('[data-dl-act]');
    if (actBtn) {
      const action = actBtn.getAttribute('data-dl-act');
      const appid = actBtn.getAttribute('data-appid') || '';
      const msgMap = {
        install: 'Solicitação de instalação enviada à Steam.',
        run: 'Iniciando jogo pela Steam.',
        validate: 'Verificação de integridade solicitada à Steam.',
        uninstall: 'Solicitação de desinstalação enviada à Steam.',
        openDownloads: 'Abrindo fila de downloads na Steam (sem iniciar o jogo).'
      };
      await trigger(action, appid, msgMap[action]);
      return;
    }

    if (e.target.closest('[data-dl-save-cfg]')) {
      const a = api();
      if (!a || !a.steamDownloadsSetConfig) return;
      const steamIdEl = hostEl.querySelector('#fkdlSteamId');
      const apiKeyEl = hostEl.querySelector('#fkdlApiKey');
      const steamId = steamIdEl ? steamIdEl.value : (draftSteamId != null ? draftSteamId : '');
      const apiKeyVal = (apiKeyEl ? apiKeyEl.value : '') || draftApiKey || '';
      const patch = { steamId: String(steamId || '').trim() };
      if (apiKeyVal.trim()) patch.apiKey = apiKeyVal.trim();
      busyMsg = 'Salvando configurações…';
      statusMsg = '';
      updateBannerDom();
      try {
        await a.steamDownloadsSetConfig(patch);
        draftApiKey = '';
        draftSteamId = null;
        await refresh(true);
        busyMsg = '';
        if (state.config && state.config.hasApiKey) {
          await syncOwned(true);
        } else {
          statusMsg = 'Configurações salvas. Cole sua Steam Web API Key para sincronizar os jogos não instalados.';
          renderPage();
        }
      } catch (err) {
        busyMsg = '';
        statusMsg = 'Não foi possível salvar: ' + ((err && err.message) || err);
        updateBannerDom();
      }
      return;
    }

    if (e.target.closest('[data-dl-clear-key]')) {
      const a = api();
      if (!a || !a.steamDownloadsSetConfig) return;
      draftApiKey = '';
      await a.steamDownloadsSetConfig({ apiKey: '' });
      await refresh(true);
      statusMsg = 'API Key removida.';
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

    pollTimer = setInterval(() => {
      if (hostEl) refresh(true);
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
        bridge.toast('Biblioteca Steam atualizada');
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
        ariaLabel: 'Downloads e atualizações da Steam',
        className: 'fkdl-modal-back',
        html: `<div class="fk-modal" style="width:min(960px,94vw);max-height:88vh;display:flex;flex-direction:column">
          <div class="fk-modal-head">
            <h2 style="margin:0;font-size:18px;font-weight:600">Downloads Steam</h2>
            <button type="button" class="fk-btn small" data-fkdl-close="1">Fechar</button>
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
      if (bodyHost) mount(bodyHost, { isConsole: false, initialTab: opts && opts.tab });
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
    if (b.state === 'downloading' || b.state === 'staging' || b.state === 'starting') {
      return `<span class="fkdl-card-badge is-dl">${b.progressPct || 0}%</span>`;
    }
    if (b.state === 'paused') {
      return `<span class="fkdl-card-badge is-paused">Pausado ${b.progressPct || 0}%</span>`;
    }
    if (b.state === 'update_required') {
      return '<span class="fkdl-card-badge is-upd">Atualizar</span>';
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
    getState: () => state,
    getBadge,
    badgeHtml,
    getNotInstalled: () => (state && state.notInstalled) || [],
    syncToolbarButtons,
    onChange,
    ICON_DL
  };
})(window);
