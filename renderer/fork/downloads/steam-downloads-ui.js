'use strict';
// [FORK] Central de Downloads, Atualizações e Jogos Não Instalados da Steam.
// Usa FORK_MODAL.open (modal-input-isolation), FORK_ESC e os canais fork:steamDownloads:*.
(function (root) {
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const ICON_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';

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

  let modalEl = null;
  let activeTab = 'queue'; // 'queue' | 'notInstalled' | 'config'
  let searchQuery = '';
  let busyMsg = '';
  let statusMsg = '';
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
        ? `Downloads da Steam (${state.active.length} ativo${state.active.length > 1 ? 's' : ''})`
        : count > 0
          ? `Downloads da Steam (${count} atualização/pendente)`
          : 'Downloads e atualizações da Steam';
    });
  }

  function applyState(next) {
    if (!next || typeof next !== 'object') return;
    state = { ...state, ...next };
    syncToolbarButtons();
    for (const fn of listeners) {
      try { fn(state); } catch {}
    }
    if (modalEl) renderModalBody();
  }

  async function refresh(force = false) {
    const a = api();
    if (!a || !a.steamDownloadsState) return state;
    try {
      const next = await a.steamDownloadsState({ force: !!force });
      applyState(next);
    } catch (e) {
      statusMsg = 'Não foi possível ler o estado da Steam: ' + (e.message || e);
      if (modalEl) renderModalBody();
    }
    return state;
  }

  async function trigger(action, appid, feedback) {
    const a = api();
    if (!a || !a.steamDownloadsAction) return;
    try {
      await a.steamDownloadsAction({ action, appid });
      statusMsg = feedback || 'Comando enviado para a Steam.';
      if (modalEl) renderModalBody();
    } catch (e) {
      statusMsg = 'Falha ao acionar a Steam: ' + (e.message || e);
      if (modalEl) renderModalBody();
    }
  }

  async function syncOwned(force = true) {
    const a = api();
    if (!a || !a.steamDownloadsRefreshOwned) return;
    busyMsg = 'Sincronizando biblioteca da conta Steam…';
    statusMsg = '';
    if (modalEl) renderModalBody();
    try {
      const r = await a.steamDownloadsRefreshOwned({ force });
      busyMsg = '';
      if (r && r.ok) {
        if (r.state) applyState(r.state);
        statusMsg = `Biblioteca sincronizada: ${r.count} jogos na conta (${(state.notInstalled || []).length} não instalados).`;
      } else {
        statusMsg = (r && r.error) || 'Não foi possível sincronizar a biblioteca Steam.';
      }
    } catch (e) {
      busyMsg = '';
      statusMsg = 'Erro na Steam Web API: ' + (e.message || e);
    }
    if (modalEl) renderModalBody();
  }

  function renderQueueTab() {
    const active = state.active || [];
    const paused = state.paused || [];
    const updates = state.updates || [];
    const spd = state.speed || { mbps: 0, mbPerSec: 0 };

    if (!state.steamDetected) {
      return `
        <div class="fkdl-empty">
          <div class="fkdl-empty-title">Pasta da Steam não encontrada</div>
          <p>Verifique se a Steam está instalada ou configure o caminho da Steam em Configurações.</p>
        </div>`;
    }

    const parts = [];

    if (active.length) {
      parts.push(`
        <div class="fkdl-sec-head">
          <span>Baixando agora (${active.length})</span>
          ${spd.mbPerSec > 0 ? `<span class="fkdl-speed">${esc(spd.mbPerSec)} MB/s (${esc(spd.mbps)} Mbps)</span>` : ''}
        </div>
      `);
      for (const g of active) {
        parts.push(`
          <div class="fkdl-row fkdl-row-active">
            <img class="fkdl-cover" src="${esc(g.coverUrl)}" alt="" loading="lazy">
            <div class="fkdl-info">
              <div class="fkdl-title">${esc(g.title)}</div>
              <div class="fkdl-meta">${esc(stateLabel(g.state))} · ${g.progressPct}% ${g.bytesToDownload > 0 ? `(${esc(fmtBytes(g.bytesDownloaded))} / ${esc(fmtBytes(g.bytesToDownload))})` : ''}</div>
              <div class="fkdl-bar"><i style="width:${Math.max(0, Math.min(100, g.progressPct || 0))}%"></i></div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fk-btn" data-dl-act="openDownloads">Ver na Steam</button>
            </div>
          </div>
        `);
      }
    }

    if (paused.length) {
      parts.push(`<div class="fkdl-sec-head"><span>Pausados (${paused.length})</span></div>`);
      for (const g of paused) {
        parts.push(`
          <div class="fkdl-row">
            <img class="fkdl-cover" src="${esc(g.coverUrl)}" alt="" loading="lazy">
            <div class="fkdl-info">
              <div class="fkdl-title">${esc(g.title)}</div>
              <div class="fkdl-meta">Pausado em ${g.progressPct}%</div>
              <div class="fkdl-bar"><i style="width:${Math.max(0, Math.min(100, g.progressPct || 0))}%"></i></div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fk-btn primary" data-dl-act="run" data-appid="${esc(g.appid)}">Retomar</button>
            </div>
          </div>
        `);
      }
    }

    if (updates.length) {
      parts.push(`<div class="fkdl-sec-head"><span>Atualizações pendentes (${updates.length})</span></div>`);
      for (const g of updates) {
        parts.push(`
          <div class="fkdl-row">
            <img class="fkdl-cover" src="${esc(g.coverUrl)}" alt="" loading="lazy">
            <div class="fkdl-info">
              <div class="fkdl-title">${esc(g.title)}</div>
              <div class="fkdl-meta">Atualização disponível · Em disco: ${esc(fmtBytes(g.sizeOnDisk))}</div>
            </div>
            <div class="fkdl-acts">
              <button type="button" class="fk-btn primary" data-dl-act="run" data-appid="${esc(g.appid)}">Atualizar</button>
              <button type="button" class="fk-btn" data-dl-act="validate" data-appid="${esc(g.appid)}">Validar</button>
            </div>
          </div>
        `);
      }
    }

    if (!active.length && !paused.length && !updates.length) {
      parts.push(`
        <div class="fkdl-empty">
          <div class="fkdl-empty-title">Tudo atualizado na Steam</div>
          <p>Nenhum download ativo ou atualização pendente encontrada nas ${state.librariesCount || 1} biblioteca(s) monitorada(s).</p>
          <div class="fkdl-empty-acts">
            <button type="button" class="fk-btn primary" data-dl-refresh="1">Verificar agora</button>
            <button type="button" class="fk-btn" data-dl-act="openDownloads">Abrir fila na Steam</button>
          </div>
        </div>
      `);
    }

    return parts.join('');
  }

  function renderNotInstalledTab() {
    const cfg = state.config || {};
    if (!cfg.hasApiKey) {
      return `
        <div class="fkdl-empty">
          <div class="fkdl-empty-title">Veja todos os jogos da sua conta Steam</div>
          <p>Configure uma Steam Web API Key opcional para listar aqui os jogos da sua conta que não estão instalados e disparar a instalação direto do Orbitals.</p>
          <div class="fkdl-empty-acts">
            <button type="button" class="fk-btn primary" data-dl-tab="config">Configurar API Key</button>
          </div>
        </div>`;
    }

    const all = state.notInstalled || [];
    const q = searchQuery.trim().toLowerCase();
    const list = q ? all.filter(g => g.title.toLowerCase().includes(q)) : all;

    const head = `
      <div class="fkdl-toolbar">
        <input type="search" class="fkdl-search" id="fkdlSearch" placeholder="Filtrar jogos não instalados…" value="${esc(searchQuery)}">
        <button type="button" class="fk-btn" data-dl-sync-owned="1">Sincronizar</button>
      </div>
    `;

    if (!all.length) {
      return head + `
        <div class="fkdl-empty">
          <div class="fkdl-empty-title">Nenhum jogo não instalado em cache</div>
          <p>Clique em Sincronizar para buscar sua biblioteca completa da Steam.</p>
        </div>`;
    }

    if (!list.length) {
      return head + `<div class="fkdl-empty"><p>Nenhum jogo encontrado para "${esc(searchQuery)}".</p></div>`;
    }

    const rows = list.slice(0, 80).map(g => `
      <div class="fkdl-row">
        <img class="fkdl-cover" src="${esc(g.coverUrl)}" alt="" loading="lazy">
        <div class="fkdl-info">
          <div class="fkdl-title">${esc(g.title)}</div>
          <div class="fkdl-meta">${esc(fmtPlaytime(g.playtimeMinutes))} · Não instalado</div>
        </div>
        <div class="fkdl-acts">
          <button type="button" class="fk-btn primary" data-dl-act="install" data-appid="${esc(g.appid)}">Instalar</button>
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
            <strong>Status da Steam local</strong>
            <span>${state.steamDetected ? `Detectada (${state.librariesCount || 1} biblioteca${(state.librariesCount || 1) > 1 ? 's' : ''})` : 'Não detectada'}</span>
          </div>
          <div class="fkdl-cfg-row">
            <strong>Conta detectada</strong>
            <span>${esc(cfg.accountName || '—')} ${cfg.detectedSteamId ? `(${esc(cfg.detectedSteamId)})` : ''}</span>
          </div>
        </div>

        <label class="fkdl-field">
          <span>SteamID64 (opcional — preenchido automaticamente)</span>
          <input type="text" id="fkdlSteamId" value="${esc(cfg.steamId || '')}" placeholder="Ex.: 76561198000000000">
        </label>

        <label class="fkdl-field">
          <span>Steam Web API Key (${cfg.hasApiKey ? 'Configurada e criptografada' : 'Opcional, para listar jogos não instalados'})</span>
          <input type="password" id="fkdlApiKey" value="" placeholder="${cfg.hasApiKey ? '•••••••••••••••• (deixe vazio para manter)' : 'Cole sua Steam Web API Key'}">
        </label>

        <div class="fkdl-cfg-acts">
          <button type="button" class="fk-btn primary" data-dl-save-cfg="1">Salvar e sincronizar</button>
          ${cfg.hasApiKey ? '<button type="button" class="fk-btn" data-dl-clear-key="1">Remover API Key</button>' : ''}
        </div>
        <p class="fkdl-help">A chave é guardada criptografada no Windows (safeStorage) e usada apenas para consultar sua lista de jogos em api.steampowered.com. Ações de instalar/atualizar usam o protocolo steam:// sem exigir login extra.</p>
      </div>
    `;
  }

  function renderModalBody() {
    if (!modalEl) return;
    const body = modalEl.querySelector('#fkdlBody');
    const tabs = modalEl.querySelector('#fkdlTabs');
    const banner = modalEl.querySelector('#fkdlBanner');
    if (!body || !tabs) return;

    const qCount = Number(state.totalAttention) || 0;
    const niCount = (state.notInstalled || []).length;

    tabs.innerHTML = `
      <button type="button" class="fkdl-tab${activeTab === 'queue' ? ' on' : ''}" data-dl-tab="queue">Fila e Atualizações${qCount ? ` (${qCount})` : ''}</button>
      <button type="button" class="fkdl-tab${activeTab === 'notInstalled' ? ' on' : ''}" data-dl-tab="notInstalled">Não instalados${niCount ? ` (${niCount})` : ''}</button>
      <button type="button" class="fkdl-tab${activeTab === 'config' ? ' on' : ''}" data-dl-tab="config">Configurações</button>
    `;

    if (banner) {
      const msg = busyMsg || statusMsg;
      banner.textContent = msg;
      banner.hidden = !msg;
    }

    if (activeTab === 'queue') body.innerHTML = renderQueueTab();
    else if (activeTab === 'notInstalled') body.innerHTML = renderNotInstalledTab();
    else body.innerHTML = renderConfigTab();

    const searchInput = body.querySelector('#fkdlSearch');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        searchQuery = e.target.value || '';
        renderModalBody();
        const again = modalEl && modalEl.querySelector('#fkdlSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
  }

  function openModal(opts = {}) {
    if (modalEl && modalEl._fkClose) {
      if (opts.tab) { activeTab = opts.tab; renderModalBody(); }
      return;
    }
    if (opts.tab) activeTab = opts.tab;
    else activeTab = 'queue';
    statusMsg = '';
    busyMsg = '';

    const html = `
      <div class="fk-modal fkdl-modal">
        <div class="fkdl-head">
          <div class="fkdl-head-left">
            <span class="fkdl-head-ico">${ICON_DL}</span>
            <div>
              <h2>Downloads da Steam</h2>
              <small>Acompanhe atualizações, progresso e jogos da sua conta</small>
            </div>
          </div>
          <div class="fkdl-head-right">
            <button type="button" class="fk-btn" data-dl-refresh="1">Atualizar</button>
            <button type="button" class="fk-btn" data-dl-close="1">Fechar</button>
          </div>
        </div>
        <div class="fkdl-tabs" id="fkdlTabs"></div>
        <div class="fkdl-banner" id="fkdlBanner" hidden></div>
        <div class="fk-modal-body fkdl-body" id="fkdlBody"></div>
      </div>
    `;

    const tabOrder = ['queue', 'notInstalled', 'config'];
    modalEl = root.FORK_MODAL.open({
      ariaLabel: 'Downloads da Steam',
      html,
      onAction: act => {
        if (act === 'lb' || act === 'rb') {
          const i = tabOrder.indexOf(activeTab);
          activeTab = tabOrder[(i + (act === 'rb' ? 1 : -1) + tabOrder.length) % tabOrder.length];
          renderModalBody();
          return true;
        }
        return false;
      },
      onClose: () => {
        modalEl = null;
      }
    });

    modalEl.addEventListener('click', async e => {
      const closeBtn = e.target.closest('[data-dl-close]');
      if (closeBtn) { modalEl && modalEl._fkClose && modalEl._fkClose(); return; }

      const tabBtn = e.target.closest('[data-dl-tab]');
      if (tabBtn) {
        activeTab = tabBtn.getAttribute('data-dl-tab') || 'queue';
        statusMsg = '';
        renderModalBody();
        return;
      }

      if (e.target.closest('[data-dl-refresh]')) {
        statusMsg = 'Verificando arquivos da Steam…';
        renderModalBody();
        await refresh(true);
        statusMsg = 'Lista atualizada.';
        if (modalEl) renderModalBody();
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
          run: 'Atualização/execução solicitada à Steam.',
          validate: 'Verificação de integridade solicitada à Steam.',
          uninstall: 'Solicitação de desinstalação enviada à Steam.',
          openDownloads: 'Abrindo fila de downloads na Steam.'
        };
        await trigger(action, appid, msgMap[action]);
        return;
      }

      if (e.target.closest('[data-dl-save-cfg]')) {
        const a = api();
        if (!a || !a.steamDownloadsSetConfig) return;
        const steamId = (modalEl.querySelector('#fkdlSteamId') || {}).value || '';
        const apiKeyVal = (modalEl.querySelector('#fkdlApiKey') || {}).value || '';
        const patch = { steamId };
        if (apiKeyVal.trim()) patch.apiKey = apiKeyVal.trim();
        await a.steamDownloadsSetConfig(patch);
        await refresh(true);
        if (state.config && state.config.hasApiKey) {
          await syncOwned(true);
        } else {
          statusMsg = 'Configurações salvas.';
          if (modalEl) renderModalBody();
        }
        return;
      }

      if (e.target.closest('[data-dl-clear-key]')) {
        const a = api();
        if (!a || !a.steamDownloadsSetConfig) return;
        await a.steamDownloadsSetConfig({ apiKey: '' });
        await refresh(true);
        statusMsg = 'API Key removida.';
        if (modalEl) renderModalBody();
      }
    });

    renderModalBody();
    refresh(true);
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
      return `<span class="fkdl-card-badge is-dl">↓ ${b.progressPct || 0}%</span>`;
    }
    if (b.state === 'paused') {
      return `<span class="fkdl-card-badge is-paused">⏸ ${b.progressPct || 0}%</span>`;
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
    openModal,
    refresh,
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
