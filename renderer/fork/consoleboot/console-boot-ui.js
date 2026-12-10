'use strict';
// [FORK] Modo Console & Game Boost UI + Runtime Cursor/Idle Controller
// Integrated inside Configurações -> Modo Console & Boost (window.BS_SETPAGES.consoleboot)
// and callable via window.FORK_CONSOLE_BOOT.

(() => {
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const esc = window.FORK_ESC;
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;

  const ICO = {
    bolt: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    desktop: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16" x2="12" y2="20"/></svg>',
    shield: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>',
    plus: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    play: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    trash: '<svg class="fgd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>'
  };

  let state = {
    tab: 'boot', // 'boot' | 'apps'
    data: null,
    busy: false,
    banner: '',
    bannerTone: 'info', // 'info' | 'ok' | 'err'
    focusKey: ''
  };

  let hostEl = null;
  let pageFocused = false;
  let unsub = null;

  // ---------- Runtime Cursor Auto-Hide & Background Freeze ----------
  let cursorHideTimer = 0;
  let runtimeCfg = { autoHideCursor: true, autoHideCursorMs: 1500 };

  function scheduleCursorHide() {
    clearTimeout(cursorHideTimer);
    if (document.documentElement) {
      document.documentElement.classList.remove('fk-cursor-hidden');
    }
    if (!runtimeCfg.autoHideCursor) return;
    cursorHideTimer = setTimeout(() => {
      const ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      if (document.documentElement) {
        document.documentElement.classList.add('fk-cursor-hidden');
      }
    }, Math.max(400, Number(runtimeCfg.autoHideCursorMs) || 1500));
  }

  function applyRuntimeState(st) {
    if (!st || typeof st !== 'object') return;
    if (st.config) {
      runtimeCfg.autoHideCursor = st.config.autoHideCursor !== false;
      runtimeCfg.autoHideCursorMs = Number(st.config.autoHideCursorMs) || 1500;
      scheduleCursorHide();
    }
    if (st.session && document.body) {
      document.body.classList.toggle('fk-game-running', !!st.session.gameRunning);
    }
  }

  function initRuntimeHooks() {
    if (typeof document === 'undefined' || typeof addEventListener !== 'function') return;
    addEventListener('mousemove', scheduleCursorHide, { passive: true });
    addEventListener('mousedown', scheduleCursorHide, { passive: true });
    const f = forkApi();
    if (f && f.consoleBootState) {
      f.consoleBootState().then(st => {
        state.data = st;
        applyRuntimeState(st);
      }).catch(() => {});
    }
    if (f && f.onConsoleBootState && !unsub) {
      unsub = f.onConsoleBootState(st => {
        if (st && typeof st === 'object') {
          state.data = st;
          applyRuntimeState(st);
          if (hostEl && document.body.contains(hostEl)) paint();
        }
      });
    }
  }

  async function refresh() {
    const f = forkApi();
    if (!f || !f.consoleBootState) return;
    state.busy = true;
    paint();
    try {
      const st = await f.consoleBootState();
      state.data = st;
      applyRuntimeState(st);
    } catch (err) {
      state.banner = t('Erro ao ler estado do Modo Console: {e}', { e: err.message || err });
      state.bannerTone = 'err';
    }
    state.busy = false;
    paint();
  }

  async function savePatch(patch, okMsg = '') {
    const f = forkApi();
    if (!f || !f.consoleBootSaveConfig) return;
    state.busy = true;
    paint();
    try {
      const st = await f.consoleBootSaveConfig(patch);
      state.data = st;
      applyRuntimeState(st);
      if (okMsg) {
        state.banner = okMsg;
        state.bannerTone = 'ok';
      }
    } catch (err) {
      state.banner = t('Não foi possível aplicar: {e}', { e: err.message || err });
      state.bannerTone = 'err';
    }
    state.busy = false;
    paint();
  }

  function getFocusableEls() {
    if (!hostEl) return [];
    return [...hostEl.querySelectorAll('[data-fkey]')].filter(el => !el.disabled && el.offsetParent !== null);
  }

  function applyFocusHighlight(scrollIntoView = false) {
    const items = getFocusableEls();
    if (!items.length) return;
    if (!state.focusKey || !items.some(el => el.dataset.fkey === state.focusKey)) {
      state.focusKey = items[0].dataset.fkey;
    }
    for (const el of items) {
      const on = pageFocused && el.dataset.fkey === state.focusKey;
      el.classList.toggle('fk-pad-focus', on);
      if (on && scrollIntoView) {
        try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* noop */ }
      }
    }
  }

  function moveSpatial(dir) {
    const items = getFocusableEls();
    if (!items.length) return false;
    const cur = items.find(el => el.dataset.fkey === state.focusKey) || items[0];
    const r0 = cur.getBoundingClientRect();
    const cx = r0.left + r0.width / 2;
    const cy = r0.top + r0.height / 2;
    let best = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const dx = x - cx;
      const dy = y - cy;
      if (dir === 'left' && dx >= -8) continue;
      if (dir === 'right' && dx <= 8) continue;
      if (dir === 'up' && dy >= -8) continue;
      if (dir === 'down' && dy <= 8) continue;
      const primary = (dir === 'left' || dir === 'right') ? Math.abs(dx) : Math.abs(dy);
      const cross = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      const score = primary + cross * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (!best) return false;
    state.focusKey = best.dataset.fkey;
    applyFocusHighlight(true);
    return 'moved';
  }

  function renderToggleRow(fkey, title, sub, checked, attrName, disabled = false) {
    return `
      <button type="button" class="cb-row ${disabled ? 'dim' : ''}" data-fkey="${esc(fkey)}" data-cb-toggle="${esc(attrName)}" ${disabled ? 'disabled' : ''}>
        <div class="cb-row-txt">
          <b>${esc(title)}</b>
          <span>${esc(sub)}</span>
        </div>
        <span class="cb-pill ${checked ? 'on' : 'off'}">${checked ? t('Ativado') : t('Desativado')}</span>
      </button>
    `;
  }

  function paint() {
    if (!hostEl) return;
    const d = state.data || {};
    const c = d.config || {
      shellBootEnabled: false,
      restoreStartupAppsOnDesktop: true,
      gameBoostEnabled: true,
      highPerfPowerPlan: true,
      disableEcoQos: true,
      ensureGamingServices: true,
      pauseQbtOnGame: false,
      autoHideCursor: true,
      autoHideCursorMs: 1500,
      customStartupApps: []
    };
    const sess = d.session || {
      bootedAsConsoleShell: false,
      explorerRunning: true,
      activePowerPlan: t('Padrão do Sistema')
    };
    const apps = Array.isArray(c.customStartupApps) ? c.customStartupApps : [];
    const cursorLabel = !c.autoHideCursor
      ? t('Desativado')
      : c.autoHideCursorMs <= 800
        ? t('Após 0,6s parado')
        : c.autoHideCursorMs <= 1600
          ? t('Após 1,5s parado')
          : t('Após 3,0s parado');

    hostEl.innerHTML = `
      <div class="cb-wrap">
        <div class="cb-tabs">
          <button type="button" class="fk-sort-pill ${state.tab === 'boot' ? 'active' : ''}" data-fkey="tab:boot" data-cb-tab="boot">
            ${ICO.bolt}<span>${t('Modo Console & Game Boost')}</span>
          </button>
          <button type="button" class="fk-sort-pill ${state.tab === 'apps' ? 'active' : ''}" data-fkey="tab:apps" data-cb-tab="apps">
            ${ICO.play}<span>${t('Apps do Modo Jogo ({n})', { n: apps.length })}</span>
          </button>
          <button type="button" class="fk-btn small fgd-icon-btn" style="margin-left:auto" data-fkey="act:desktop" data-cb-act="desktop">
            ${ICO.desktop}<span>${t('Ir para a Área de Trabalho')}</span>
          </button>
        </div>

        ${state.banner ? `<div class="cb-banner ${esc(state.bannerTone)}">${esc(state.banner)}</div>` : ''}

        <div class="cb-status-grid">
          <div class="cb-stat-card">
            <small>${t('Próximo Login do Windows')}</small>
            <b class="${c.shellBootEnabled ? 'ok' : ''}">${c.shellBootEnabled ? t('Direto no Orbitals Game (Modo Console)') : t('Área de Trabalho Padrão')}</b>
          </div>
          <div class="cb-stat-card">
            <small>${t('Shell Atual da Sessão')}</small>
            <b>${sess.bootedAsConsoleShell && !sess.explorerRunning ? t('Console Puro (Sem Explorer)') : (sess.explorerRunning ? t('Explorer Ativo') : t('Modo Console'))}</b>
          </div>
          <div class="cb-stat-card">
            <small>${t('Plano de Energia Ativo')}</small>
            <b>${esc(sess.activePowerPlan || t('Padrão do Windows'))}</b>
          </div>
          <div class="cb-stat-card">
            <small>${t('Game Boost Automático')}</small>
            <b class="${c.gameBoostEnabled ? 'ok' : ''}">${c.gameBoostEnabled ? t('Pronto para Jogos') : t('Desativado')}</b>
          </div>
        </div>

        ${state.tab === 'boot' ? `
          <div class="cb-section">
            <div class="cb-sec-head">${t('Inicialização Direta Tipo Console (Estilo Playhub)')}</div>
            ${renderToggleRow(
              'tg:shellBoot',
              t('Iniciar o Windows direto no Orbitals Game (Winlogon Shell)'),
              t('Pula o carregamento da Área de Trabalho e dos programas pesados da bandeja ao ligar o PC, abrindo o Orbitals Game instantaneamente com economia máxima de RAM e CPU.'),
              !!c.shellBootEnabled,
              'shellBootEnabled',
              state.busy
            )}
            ${renderToggleRow(
              'tg:restoreApps',
              t('Restaurar apps comuns do Windows ao ir para a Área de Trabalho'),
              t('Quando o PC inicia em Modo Console, seus apps normais de inicialização só são abertos se você escolher "Ir para a Área de Trabalho".'),
              !!c.restoreStartupAppsOnDesktop,
              'restoreStartupAppsOnDesktop',
              state.busy
            )}
            <div class="cb-safe-note">
              ${ICO.shield}
              <div>
                ${t('<b>Proteção tripla anti-travamento ativa:</b> segurar a tecla <b>Shift</b> durante o login abre o Windows normal na hora; fechar o Orbitals Game sem o Explorer inicia a Área de Trabalho automaticamente; e você pode alternar para o Desktop pelo Guia Rápido (<b>Home</b>) a qualquer momento.')}
              </div>
            </div>
          </div>

          <div class="cb-section">
            <div class="cb-sec-head">${t('Game Boost Automático Durante a Partida')}</div>
            ${renderToggleRow(
              'tg:gameBoost',
              t('Ativar Game Boost automaticamente ao abrir qualquer jogo'),
              t('Otimiza o Windows no instante em que um jogo da Steam, Local ou Emulador inicia, restaurando tudo ao fechar o jogo.'),
              !!c.gameBoostEnabled,
              'gameBoostEnabled',
              state.busy
            )}
            ${renderToggleRow(
              'tg:ecoQos',
              t('Desativar EcoQoS / Power Throttling no processo do jogo'),
              t('Impede que o Windows 11 jogue threads do jogo em núcleos lentos de eficiência (E-cores) ou reduza clock na tomada.'),
              !!c.disableEcoQos,
              'disableEcoQos',
              state.busy || !c.gameBoostEnabled
            )}
            ${renderToggleRow(
              'tg:powerPlan',
              t('Alternar Plano de Energia para Alto Desempenho / Ultimate em jogo'),
              t('Ativa o perfil máximo de energia do processador enquanto o jogo roda e devolve ao plano anterior ao sair.'),
              !!c.highPerfPowerPlan,
              'highPerfPowerPlan',
              state.busy || !c.gameBoostEnabled
            )}
            ${renderToggleRow(
              'tg:services',
              t('Garantir serviços críticos de Controle, Bluetooth e Áudio (MMCSS)'),
              t('Verifica GameInput, Xbox Accessories, HID, Bluetooth e agendador multimídia de baixa latência.'),
              !!c.ensureGamingServices,
              'ensureGamingServices',
              state.busy || !c.gameBoostEnabled
            )}
            ${renderToggleRow(
              'tg:qbt',
              t('Pausar downloads do qBittorrent enquanto um jogo estiver aberto'),
              t('Evita uso de disco e picos de ping pausando torrents via Web UI ao iniciar um jogo e retomando ao fechar.'),
              !!c.pauseQbtOnGame,
              'pauseQbtOnGame',
              state.busy || !c.gameBoostEnabled
            )}
          </div>

          <div class="cb-section">
            <div class="cb-sec-head">${t('Experiência de Sofá / TV')}</div>
            <button type="button" class="cb-row" data-fkey="act:cursor" data-cb-act="cycle-cursor">
              <div class="cb-row-txt">
                <b>${t('Ocultar ponteiro do mouse automaticamente')}</b>
                <span>${t('Esconde o cursor quando parado para nunca ficar no meio da arte ou dos vídeos; reaparece assim que o mouse mexe.')}</span>
              </div>
              <span class="cb-pill ${c.autoHideCursor ? 'on' : 'off'}">${esc(cursorLabel)}</span>
            </button>
          </div>
        ` : `
          <div class="cb-section">
            <div class="cb-sec-head" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <span>${t('Utilitários que Sobem Junto com o Orbitals Game')}</span>
              <div style="display:flex;gap:8px">
                <button type="button" class="fk-btn small primary fgd-icon-btn" data-fkey="app:add" data-cb-act="add-app">
                  ${ICO.plus}<span>${t('Adicionar Aplicativo (.exe)')}</span>
                </button>
                ${apps.length ? `
                  <button type="button" class="fk-btn small fgd-icon-btn" data-fkey="app:runall" data-cb-act="run-apps">
                    ${ICO.play}<span>${t('Iniciar Ativos Agora')}</span>
                  </button>
                ` : ''}
              </div>
            </div>
            <div style="font-size:13.5px;color:#94a3b8;margin-bottom:6px">
              ${t('Em vez de carregar dezenas de apps na bandeja do Windows, adicione aqui somente o que você usa para jogar (ex.: <b>Lossless Scaling</b>, <b>Sunshine / Apollo</b>, <b>DS4Windows</b>, <b>RTSS</b>). O Orbitals Game verifica se já estão abertos antes de iniciar.')}
            </div>

            ${apps.length ? apps.map((a, idx) => `
              <div class="cb-app-card">
                <div class="cb-row-txt">
                  <b>${esc(a.name)}</b>
                  <span>${esc(a.path || (a.aumid ? t('App da Microsoft Store') : ''))}${a.autoKey ? ' · ' + esc(t('detectado automaticamente')) : ''}</span>
                </div>
                <div class="cb-app-actions">
                  <button type="button" class="fk-btn small" data-fkey="app:min:${idx}" data-cb-appmin="${esc(a.id)}">
                    ${a.startMinimized ? t('Minimizado: SIM') : t('Minimizado: NÃO')}
                  </button>
                  <button type="button" class="fk-btn small ${a.enabled ? 'primary' : ''}" data-fkey="app:on:${idx}" data-cb-appon="${esc(a.id)}">
                    ${a.enabled ? t('Ativo') : t('Pausado')}
                  </button>
                  <button type="button" class="fk-btn small fgd-icon-btn" data-fkey="app:del:${idx}" data-cb-appdel="${esc(a.id)}" title="${t('Remover da lista')}">
                    ${ICO.trash}
                  </button>
                </div>
              </div>
            `).join('') : `
              <div class="fgd-empty">${t('Nenhum aplicativo extra cadastrado ainda. Clique em <b>Adicionar Aplicativo (.exe)</b> acima se quiser subir algum utilitário junto com o Orbitals Game.')}</div>
            `}
          </div>
        `}
      </div>
    `;

    hostEl.querySelectorAll('[data-cb-tab]').forEach(b => {
      b.addEventListener('click', () => {
        state.tab = b.dataset.cbTab;
        paint();
      });
    });

    hostEl.querySelectorAll('[data-cb-toggle]').forEach(b => {
      b.addEventListener('click', () => {
        const key = b.dataset.cbToggle;
        const nextVal = !c[key];
        const msg = key === 'shellBootEnabled'
          ? (nextVal
            ? t('Modo Console ativado para o próximo login do Windows! (Segure Shift no login se quiser entrar direto no Desktop).')
            : t('Modo Console no login desativado — o Windows iniciará na Área de Trabalho padrão.'))
          : '';
        savePatch({ [key]: nextVal }, msg);
      });
    });

    hostEl.querySelectorAll('[data-cb-act]').forEach(b => {
      b.addEventListener('click', async () => {
        const act = b.dataset.cbAct;
        const f = forkApi();
        if (!f) return;
        if (act === 'desktop') {
          state.banner = t('Preparando Área de Trabalho do Windows…');
          state.bannerTone = 'info';
          paint();
          try {
            await f.consoleBootGoDesktop({});
            state.banner = t('Área de Trabalho pronta!');
            state.bannerTone = 'ok';
          } catch (e) {
            state.banner = t('Erro ao abrir Área de Trabalho: {e}', { e: e.message || e });
            state.bannerTone = 'err';
          }
          paint();
          return;
        }
        if (act === 'cycle-cursor') {
          const steps = [
            { autoHideCursor: true, autoHideCursorMs: 1500 },
            { autoHideCursor: true, autoHideCursorMs: 600 },
            { autoHideCursor: true, autoHideCursorMs: 3000 },
            { autoHideCursor: false, autoHideCursorMs: 1500 }
          ];
          const curIdx = !c.autoHideCursor ? 3 : c.autoHideCursorMs <= 800 ? 1 : c.autoHideCursorMs <= 1600 ? 0 : 2;
          const next = steps[(curIdx + 1) % steps.length];
          savePatch(next);
          return;
        }
        if (act === 'add-app' && f.consoleBootPickApp) {
          const st = await f.consoleBootPickApp();
          if (st && !st.canceled) {
            state.data = st;
            state.banner = t('Aplicativo adicionado à inicialização do Modo Jogo.');
            state.bannerTone = 'ok';
            paint();
          }
          return;
        }
        if (act === 'run-apps' && f.consoleBootRunApps) {
          const r = await f.consoleBootRunApps();
          state.banner = r && r.started ? t({ one: '{n} aplicativo iniciado em segundo plano.', other: '{n} aplicativos iniciados em segundo plano.' }, { n: r.started }) : t('Todos os aplicativos ativos já estão em execução.');
          state.bannerTone = 'ok';
          paint();
        }
      });
    });

    hostEl.querySelectorAll('[data-cb-appon]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.cbAppon;
        const nextApps = apps.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a);
        savePatch({ customStartupApps: nextApps });
      });
    });

    hostEl.querySelectorAll('[data-cb-appmin]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.cbAppmin;
        const nextApps = apps.map(a => a.id === id ? { ...a, startMinimized: !a.startMinimized } : a);
        savePatch({ customStartupApps: nextApps });
      });
    });

    hostEl.querySelectorAll('[data-cb-appdel]').forEach(b => {
      b.addEventListener('click', async () => {
        const f = forkApi();
        if (!f || !f.consoleBootRemoveApp) return;
        const st = await f.consoleBootRemoveApp(b.dataset.cbAppdel);
        state.data = st;
        paint();
      });
    });

    applyFocusHighlight(false);
  }

  function settingsRender(container, _ctx, focused) {
    hostEl = container;
    pageFocused = !!focused;
    if (!container._on) {
      container._on = true;
      paint();
      refresh();
    } else {
      applyFocusHighlight(false);
    }
  }

  function settingsInput(a, rep, ctx) {
    if (a === 'b') return 'out';
    if (a === 'y') {
      state.tab = state.tab === 'boot' ? 'apps' : 'boot';
      if (ctx && ctx.play) ctx.play('tick', 1);
      paint();
      return;
    }
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') {
      const res = moveSpatial(a);
      if (res === 'moved') {
        if (ctx && ctx.play) ctx.play('tick', (a === 'right' || a === 'down') ? 1 : -1);
        return;
      }
      if (a === 'left' && !rep) return 'out';
      return;
    }
    if (a === 'a') {
      const items = getFocusableEls();
      const cur = state.focusKey ? items.find(el => el.dataset.fkey === state.focusKey) : items[0];
      if (cur) cur.click();
    }
  }

  function settingsHints() {
    return [
      ['lr', '← → ↑ ↓', t('Navegar')],
      ['a', 'Enter', t('Alternar / Selecionar'), 'a'],
      ['y', 'Del', t('Alternar Aba'), 'y']
    ];
  }

  function settingsHide() {
    pageFocused = false;
  }

  window.BS_SETPAGES = window.BS_SETPAGES || {};
  window.BS_SETPAGES.consoleboot = {
    render: settingsRender,
    input: settingsInput,
    hints: settingsHints,
    hide: settingsHide
  };

  window.FORK_CONSOLE_BOOT = {
    renderInto: container => { hostEl = container; paint(); refresh(); },
    refresh
  };

  initRuntimeHooks();
})();
