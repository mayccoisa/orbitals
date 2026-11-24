'use strict';
// [FORK] Tema Console: tela de carregamento e inicialização do jogo adaptada à TV (capa plana 3:4,
// barra de progressão, etapas e feedback em PT-BR). Não registra keydown nem lê getGamepads.
(function (root) {
  const esc = s => (root.FORK_ESC
    ? root.FORK_ESC(s)
    : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return a.front || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || a.icon || '';
  }

  function fmtHours(sec) {
    if (root.FORK_CONSOLE_LIBRARY && root.FORK_CONSOLE_LIBRARY.fmtHours) return root.FORK_CONSOLE_LIBRARY.fmtHours(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    const h = s / 3600;
    return `${h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)} h`;
  }

  function translateLaunchStatus(rawText, platName) {
    const raw = String(rawText || '').trim();
    const via = platName || 'plataforma';
    if (!raw) return `Preparando ${via}...`;

    let m = raw.match(/^Starting through\s+(.+)$/i);
    if (m) return `Acionando ${m[1].trim()} e aguardando janela...`;

    m = raw.match(/^Starting from\s+(.+)$/i);
    if (m) return `Iniciando via ${m[1].trim()}...`;

    m = raw.match(/^Starting\s+(.+)$/i);
    if (m) return `Iniciando ${m[1].trim()}...`;

    if (/^Starting$/i.test(raw)) return 'Iniciando jogo...';
    if (/^Opening app$/i.test(raw)) return 'Abrindo aplicativo...';

    m = raw.match(/^Opening\s+(.+)$/i);
    if (m) return `Abrindo ${m[1].trim()}...`;

    m = raw.match(/^Running through\s+([^\.\n]+)/i);
    if (m) return `Em execução via ${m[1].trim()}. Pressione B ou Esc para voltar.`;

    if (/^Playing/i.test(raw)) {
      return 'Jogo em execução. Use o botão Guia para acessar o menu rápido.';
    }
    if (/^Couldn't start:/i.test(raw)) {
      return raw.replace(/^Couldn't start:/i, 'Não foi possível iniciar:');
    }
    if (/closed right away/i.test(raw)) {
      return 'O emulador fechou logo após iniciar. Confira a configuração ou BIOS.';
    }
    if (/^(Press |Close the game)/i.test(raw)) {
      return 'Pressione B ou Esc para voltar para a biblioteca.';
    }
    return raw;
  }

  function computeStepState(phase, customPct) {
    const table = {
      prep: {
        pct: 24,
        badge: 'Iniciando jogo',
        statusDefault: 'Preparando ambiente do jogo...',
        steps: ['active', 'pending', 'pending']
      },
      platform: {
        pct: 62,
        badge: 'Iniciando jogo',
        statusDefault: 'Acionando plataforma e carregando dados...',
        steps: ['done', 'active', 'pending']
      },
      window: {
        pct: 86,
        badge: 'Abrindo janela',
        statusDefault: 'Aguardando janela do jogo assumir a tela...',
        steps: ['done', 'done', 'active']
      },
      ready: {
        pct: 100,
        badge: 'Janela pronta',
        statusDefault: 'Tudo pronto, iniciando jogo...',
        steps: ['done', 'done', 'done']
      },
      external: {
        pct: 100,
        badge: 'Em execução',
        statusDefault: 'Jogo iniciado em janela externa.',
        steps: ['done', 'done', 'done']
      },
      error: {
        pct: 100,
        badge: 'Não iniciou',
        statusDefault: 'Não foi possível iniciar este jogo.',
        steps: ['done', 'done', 'err']
      }
    };
    const row = table[phase] || table.prep;
    const pct = (typeof customPct === 'number' && Number.isFinite(customPct))
      ? Math.max(0, Math.min(100, Math.round(customPct)))
      : row.pct;
    const labels = ['Ambiente pronto', 'Plataforma acionada', 'Janela do jogo'];
    return {
      pct,
      badge: row.badge,
      statusDefault: row.statusDefault,
      steps: labels.map((label, i) => ({ label, state: row.steps[i] }))
    };
  }

  function buildLaunchModel(game, shelf, stats) {
    const g = game || {};
    const sh = (g._realShelf || shelf) || {};
    const platName = sh.name || sh.title || (sh.id ? String(sh.id).toUpperCase() : '') || (g.source ? String(g.source).toUpperCase() : 'PC');
    const platLogo = (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo) ? root.FORK_CONSOLE.platLogo(sh, g) : '';
    const posterUrl = realArtOf(g);
    const a = g.art || {};
    const inf = g.info || {};
    const backdropUrl = a.hero || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || posterUrl || '';
    const sec = stats && g.id && stats[g.id] ? stats[g.id].totalSec : 0;
    const h = fmtHours(sec);
    return {
      title: g.title || 'Jogo',
      platName,
      platLogo,
      posterUrl,
      backdropUrl,
      hoursLabel: h ? `${h} jogadas` : ''
    };
  }

  let stageEl = null;
  let bound = false;
  let inRender = false;
  let timers = [];
  let observer = null;
  let state = {
    model: buildLaunchModel(null, null, null),
    phase: 'prep',
    pct: 24,
    status: 'Preparando ambiente do jogo...',
    note: '',
    cmd: '',
    error: false
  };

  function clearTimers() {
    while (timers.length) clearTimeout(timers.pop());
  }

  function ensureStage() {
    if (typeof document === 'undefined') return null;
    const host = document.getElementById('launch');
    if (!host) return null;
    if (!stageEl || !stageEl.isConnected) {
      stageEl = host.querySelector('.fkcl-stage');
      if (!stageEl) {
        stageEl = document.createElement('div');
        stageEl.className = 'fkcl-stage';
        stageEl.setAttribute('aria-live', 'polite');
        host.appendChild(stageEl);
      }
    }
    return stageEl;
  }

  function renderStage() {
    const el = ensureStage();
    if (!el || inRender) return;
    inRender = true;
    try {
      const stepInfo = computeStepState(state.phase, state.pct);
      const m = state.model;
      const errCls = state.error ? ' is-err' : '';
      const doneCls = stepInfo.pct >= 100 && !state.error ? ' is-done' : '';
      const stepsHtml = stepInfo.steps.map(s => `<div class="fkcl-step is-${s.state}"><span class="fkcl-step-dot" aria-hidden="true"></span><span>${esc(s.label)}</span></div>`).join('');

      el.innerHTML = `
      <div class="fkcl-backdrop" aria-hidden="true">
        ${m.backdropUrl ? `<img class="fkcl-backdrop-img" src="${esc(m.backdropUrl)}" alt="" onerror="this.remove()">` : ''}
      </div>
      <div class="fkcl-body">
        <div class="fkcl-main">
          <div class="fkcl-poster">
            <span class="fkcl-poster-fallback">${esc(m.title)}</span>
            ${m.posterUrl ? `<img class="fkcl-poster-img" src="${esc(m.posterUrl)}" alt="" onerror="this.remove()">` : ''}
          </div>
          <div class="fkcl-info">
            <div class="fkcl-head-row">
              <span class="fkcl-plat-pill">${m.platLogo ? `<img src="${esc(m.platLogo)}" alt="" onerror="this.remove()">` : ''}<span>${esc(m.platName)}</span></span>
              <span class="fkcl-state-pill${errCls}">${esc(stepInfo.badge)}</span>
              ${m.hoursLabel ? `<span class="fkcl-hours-pill">${esc(m.hoursLabel)}</span>` : ''}
            </div>
            <h1 class="fkcl-title">${esc(m.title)}</h1>
            <div class="fkcl-panel">
              <div class="fkcl-status-row">
                <p class="fkcl-status">${esc(state.status || stepInfo.statusDefault)}</p>
                <span class="fkcl-pct">${stepInfo.pct}%</span>
              </div>
              <div class="fkcl-bar" role="progressbar" aria-valuenow="${stepInfo.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Inicialização do jogo">
                <div class="fkcl-bar-fill${errCls}${doneCls}" style="width:${stepInfo.pct}%"></div>
              </div>
              <div class="fkcl-steps">${stepsHtml}</div>
              <p class="fkcl-note${errCls}"${state.note ? '' : ' hidden'}>${esc(state.note)}</p>
              <p class="fkcl-cmd"${state.error && state.cmd ? '' : ' hidden'}>${esc(state.cmd)}</p>
            </div>
          </div>
        </div>
      </div>
      <footer class="fkcl-foot" aria-label="Comandos da tela de carregamento">
        <div class="fkcl-foot-hints">
          <button type="button" class="fkcl-cancel-btn" data-fkcl-cancel>
            <span class="fkc-g fkc-g-face fkc-g-b" aria-hidden="true">B</span>
            <span>${state.error ? 'Voltar para o hub' : 'Cancelar ou voltar'}</span>
          </button>
          <span class="fkcl-hint">
            <span class="fkc-g fkc-g-ico fkc-g-home" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/></svg></span>
            <span>Guia disponível durante o jogo</span>
          </span>
        </div>
      </footer>
    `;

      const cancelBtn = el.querySelector('[data-fkcl-cancel]');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
          if (state.error) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            return;
          }
          const api = root.boxshelf;
          if (api && typeof api.watchCancel === 'function') {
            Promise.resolve(api.watchCancel()).then(r => {
              if (r && r.cancelled) return;
              state.note = 'Feche a janela do jogo ou pressione B / Esc para voltar ao hub.';
              renderStage();
            }).catch(() => {});
          }
        });
      }
    } finally {
      inRender = false;
    }
  }

  function syncFromUpstreamDom() {
    if (typeof document === 'undefined' || !document.body.classList.contains('fkc-console-theme')) return;
    const launchEl = document.getElementById('launch');
    if (!launchEl) return;
    const lTitle = document.getElementById('lTitle');
    const lEmu = document.getElementById('lEmu');
    const lNote = document.getElementById('lNote');
    const lCmd = document.getElementById('lCmd');
    const lCover = document.getElementById('lCover');
    const lBg = document.getElementById('lBg');
    const lWord = document.getElementById('lWord');

    if (lTitle && lTitle.textContent && (!state.model.title || state.model.title === 'Jogo')) {
      state.model.title = lTitle.textContent.trim();
    }
    if (lWord && lWord.textContent && state.model.platName === 'PC') {
      state.model.platName = lWord.textContent.trim();
    }
    if (lCover && lCover.getAttribute('src') && !state.model.posterUrl) {
      state.model.posterUrl = lCover.getAttribute('src');
    }
    if (lBg && lBg.getAttribute('src') && !state.model.backdropUrl) {
      state.model.backdropUrl = lBg.getAttribute('src');
    }
    if (lEmu && lEmu.textContent.trim()) {
      state.status = translateLaunchStatus(lEmu.textContent, state.model.platName);
    }
    const hasErr = launchEl.classList.contains('err');
    if (hasErr) {
      clearTimers();
      state.error = true;
      state.phase = 'error';
      state.pct = 100;
      if (lNote && lNote.textContent.trim()) state.note = translateLaunchStatus(lNote.textContent, state.model.platName);
      if (lCmd && lCmd.textContent.trim()) state.cmd = lCmd.textContent.trim();
    } else if (lNote && lNote.classList.contains('on') && lNote.textContent.trim()) {
      state.note = translateLaunchStatus(lNote.textContent, state.model.platName);
    }
    renderStage();
  }

  function bindUpstreamOnce() {
    if (bound || typeof document === 'undefined') return;
    bound = true;
    const api = root.boxshelf;
    if (api) {
      if (typeof api.onLaunchStatus === 'function') {
        api.onLaunchStatus(msg => {
          state.status = translateLaunchStatus(msg, state.model.platName);
          if (state.phase === 'prep') { state.phase = 'platform'; state.pct = Math.max(state.pct, 58); }
          renderStage();
        });
      }
      if (typeof api.onRunReady === 'function') {
        api.onRunReady(() => {
          clearTimers();
          state.phase = 'ready';
          state.pct = 100;
          state.status = 'Tudo pronto, iniciando jogo...';
          renderStage();
        });
      }
      if (typeof api.onWatchGaveUp === 'function') {
        api.onWatchGaveUp(() => {
          clearTimers();
          state.phase = 'external';
          state.pct = 100;
          state.status = `Em execução via ${state.model.platName}.`;
          state.note = 'Pressione B ou Esc se desejar voltar ao hub.';
          renderStage();
        });
      }
      if (typeof api.onExited === 'function') {
        api.onExited(info => {
          clearTimers();
          if (info && (info.code === -1 || info.quick)) {
            state.error = true;
            state.phase = 'error';
            state.pct = 100;
            state.status = translateLaunchStatus(info.error || 'O jogo fechou logo após iniciar.', state.model.platName);
            state.note = 'Pressione B ou Esc para voltar.';
            renderStage();
          }
        });
      }
    }

    const launchEl = document.getElementById('launch');
    if (launchEl && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(records => {
        if (inRender) return;
        const fromUpstream = records.some(r => !stageEl || (r.target !== stageEl && !stageEl.contains(r.target)));
        if (fromUpstream) syncFromUpstreamDom();
      });
      observer.observe(launchEl, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true, characterData: true });
    }
  }

  function setThemeActive(on) {
    if (typeof document === 'undefined' || !document.body) return;
    document.body.classList.toggle('fkc-console-theme', !!on);
    if (on) {
      ensureStage();
      bindUpstreamOnce();
    }
  }

  function begin(game, shelf, ctx) {
    clearTimers();
    const stats = (ctx && ctx.getGameStats && ctx.getGameStats()) || {};
    const m = buildLaunchModel(game, shelf, stats);
    if (!m.posterUrl && ctx && typeof ctx.getCoverUrl === 'function') {
      m.posterUrl = ctx.getCoverUrl(game) || '';
      if (!m.backdropUrl) m.backdropUrl = m.posterUrl;
    }
    state = {
      model: m,
      phase: 'prep',
      pct: 24,
      status: 'Preparando ambiente do jogo...',
      note: '',
      cmd: '',
      error: false
    };
    setThemeActive(true);
    renderStage();

    timers.push(setTimeout(() => {
      if (state.error || state.phase !== 'prep') return;
      state.phase = 'platform';
      state.pct = 62;
      state.status = `Acionando ${m.platName}...`;
      renderStage();
    }, 420));

    timers.push(setTimeout(() => {
      if (state.error || (state.phase !== 'prep' && state.phase !== 'platform')) return;
      state.phase = 'window';
      state.pct = 86;
      state.status = 'Aguardando janela do jogo assumir a tela...';
      renderStage();
    }, 1450));
  }

  function renderPreview(opts) {
    const o = opts || {};
    clearTimers();
    state = {
      model: buildLaunchModel(o.game, o.shelf, o.stats),
      phase: o.phase || 'window',
      pct: o.pct != null ? o.pct : 74,
      status: o.status || 'Acionando Steam e preparando tela cheia...',
      note: o.note || '',
      cmd: o.cmd || '',
      error: !!o.error
    };
    setThemeActive(true);
    renderStage();
  }

  const api = {
    setThemeActive,
    begin,
    renderPreview,
    translateLaunchStatus,
    computeStepState,
    buildLaunchModel
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_LAUNCH = api;
})(typeof window !== 'undefined' ? window : globalThis);
