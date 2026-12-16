'use strict';
// [FORK] Orbitals Game Auto-Updater UI (renderer/fork/updater/updater-ui.js)
// Console-grade update notification modal ("O que há de novo" + "Atualizar agora" / "Depois"),
// live download/verification progress bar, and post-update welcome toast across all 3 layouts.

window.FORK_UPDATER = (() => {
  const esc = window.FORK_ESC;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

  let modalBack = null;
  let dismissedSessionVersion = '';
  let lastState = {
    state: 'idle',
    currentVersion: '',
    latestVersion: '',
    hasUpdate: false,
    releaseTitle: '',
    publishedAt: '',
    releaseUrl: '',
    highlights: [],
    sections: [],
    assetName: '',
    assetSize: 0,
    downloadedBytes: 0,
    pct: 0,
    error: ''
  };
  const listeners = new Set();

  const ICO_DOWNLOAD = '<svg class="fk-upd-btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M5 19h14"/></svg>';
  const ICO_CHECK = '<svg class="fk-upd-btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  function fmtSizeMb(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
  }

  function countChanges(st) {
    const secs = Array.isArray(st.sections) ? st.sections : [];
    if (secs.length) {
      return secs.reduce((acc, s) => acc + (Array.isArray(s.items) ? s.items.length : 0), 0);
    }
    const hl = Array.isArray(st.highlights) ? st.highlights : [];
    return hl.length;
  }

  function brandMarkHtml() {
    if (window.FORK_MARK && typeof window.FORK_MARK.markSVG === 'function') {
      return window.FORK_MARK.markSVG({ idPrefix: 'fkupd', attrs: 'class="fk-upd-brand-svg" aria-hidden="true"' });
    }
    return '<img class="fk-upd-brand-svg" src="fork/brand/constelacao-aurora.svg" alt="" aria-hidden="true">';
  }

  function fmtDateBr(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function showUpdateBannerToast(msg, isError = false) {
    let el = document.getElementById('fkUpdaterToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fkUpdaterToast';
      el.className = 'fk-upd-toast';
      document.body.appendChild(el);
    }
    el.classList.toggle('err', !!isError);
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('on'), 6500);
  }

  function isBusyInstalling(st = lastState) {
    return st && ['unpacking', 'backing-up', 'restarting'].includes(st.state);
  }

  function fmtNoteLine(raw) {
    let s = esc(String(raw || ''));
    s = s.replace(/\*\*([^*]+)\*\*/g, '<span class="fk-upd-b">$1</span>');
    s = s.replace(/`([^`]+)`/g, '<code class="fk-upd-code">$1</code>');
    return s;
  }

  // Só no Modo Console: o glifo A diz que o tópico abre a explicação inteira.
  function expandHintHtml() {
    const cl = document.body && document.body.classList;
    if (!cl || !cl.contains('fkc-console-theme')) return '';
    return '<div class="fk-rn-hint"><span class="fkc-g fkc-g-face fkc-g-a" aria-hidden="true">A</span><span>Expandir</span></div>';
  }

  // O botão principal começa focado: os tópicos são botões dentro do corpo e roubariam o foco inicial.
  function focusPrimary(back) {
    if (!back || back.querySelector('.fk-pad-focus')) return;
    const btn = back.querySelector('[data-upd="install"]:not(:disabled), [data-upd="close"]');
    if (btn) btn.classList.add('fk-pad-focus');
  }

  function buildNotesHtml(st, hideHeading = '', version = '') {
    const RN = window.FORK_RELEASE_NOTES;
    const secs = Array.isArray(st.sections) ? st.sections : [];
    const hl = Array.isArray(st.highlights) ? st.highlights : [];
    if (RN && (secs.length || hl.length)) {
      return RN.buildSectionsHtml(secs.length ? secs : [{ heading: '', items: hl }], { esc, hideHeading, version });
    }
    if (secs.length) {
      return secs.map(sec => `
        <div class="fk-upd-sec">
          <h4>${esc(sec.heading || t('Novidades'))}</h4>
          <ul>
            ${(sec.items || []).map(item => `<li>${fmtNoteLine(item)}</li>`).join('')}
          </ul>
        </div>
      `).join('');
    }
    if (hl.length) {
      return `
        <div class="fk-upd-sec">
          <h4>${t('O que há de novo')}</h4>
          <ul>${hl.map(item => `<li>${fmtNoteLine(item)}</li>`).join('')}</ul>
        </div>
      `;
    }
    return `
      <div class="fk-upd-sec">
        <h4>${t('O que há de novo')}</h4>
        <p style="margin:0;color:#cbd5e1;font-size:13.5px">${t('Melhorias gerais de desempenho, correções e novos recursos no Orbitals Game.')}</p>
      </div>
    `;
  }

  function buildModalInnerHtml(st) {
    const dateStr = fmtDateBr(st.publishedAt);
    const sizeStr = fmtSizeMb(st.assetSize);
    const isReady = st.state === 'ready';
    const isDownloading = st.state === 'downloading';
    const isUnpacking = st.state === 'unpacking';
    const isBackingUp = st.state === 'backing-up';
    const isRestarting = st.state === 'restarting';
    const inProgress = isDownloading || isUnpacking || isBackingUp || isRestarting;
    const curVer = st.currentVersion || '1.0.0';
    const nextVer = st.latestVersion || '';
    const changes = countChanges(st);
    const barPct = isDownloading ? Math.max(2, Math.min(100, Number(st.pct) || 0)) : 100;

    if (st.state === 'checking') {
      return `
        <div class="fk-modal fk-upd-modal">
          <div class="fk-upd-hero">
            <div class="fk-upd-hero-main">
              <div class="fk-upd-ver-row">
                <span class="fk-upd-ver-old">v${esc(curVer)}</span>
                <span class="fk-upd-ver-meta-txt">${t('Verificando atualizações')}</span>
              </div>
              <h2 class="fk-upd-title">${t('Procurando novas versões…')}</h2>
            </div>
            <div class="fk-upd-brand" aria-hidden="true">${brandMarkHtml()}</div>
          </div>
          <div class="fk-modal-body fk-upd-body fk-upd-body-center">
            <p class="fk-upd-checking-txt">${t('Consultando releases oficiais do Orbitals Game no GitHub…')}</p>
          </div>
          <div class="fk-upd-footer is-progress">
            <div class="fk-upd-foot-bar indeterminate"><i class="fk-upd-bar-fill"></i></div>
            <div class="fk-upd-foot-row">
              <div class="fk-upd-foot-info">
                <div class="fk-upd-foot-title">${t('Verificando atualizações…')}</div>
                <div class="fk-upd-foot-sub">Orbitals Game v${esc(curVer)}</div>
              </div>
              <div class="fk-upd-foot-actions">
                <button type="button" class="fk-upd-btn-later" data-upd="close">${t('Fechar')}</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (!st.hasUpdate && st.state !== 'error' && !inProgress) {
      return `
        <div class="fk-modal fk-upd-modal">
          <div class="fk-upd-hero">
            <div class="fk-upd-hero-main">
              <div class="fk-upd-ver-row">
                <span class="fk-upd-ver-new">${ICO_CHECK} v${esc(curVer)}</span>
                <span class="fk-upd-ver-meta-txt">${t('Versão mais recente')}</span>
              </div>
              <h2 class="fk-upd-title">${t('Você já está atualizado')}</h2>
            </div>
            <div class="fk-upd-brand" aria-hidden="true">${brandMarkHtml()}</div>
          </div>
          <div class="fk-modal-body fk-upd-body">
            <div class="fk-upd-notice">
              <div class="fk-upd-notice-label">${t('TUDO EM DIA')}</div>
              <p>${t('O Orbitals Game v{v} já é a versão mais recente disponível. Nenhuma ação necessária.', { v: esc(curVer) })}</p>
            </div>
          </div>
          <div class="fk-upd-footer">
            <div class="fk-upd-foot-row">
              <div class="fk-upd-foot-info">
                <div class="fk-upd-foot-title">Orbitals Game v${esc(curVer)}</div>
                <div class="fk-upd-foot-sub">${t('Suas configurações e biblioteca estão atualizadas')}</div>
              </div>
              <div class="fk-upd-foot-actions">
                <button type="button" class="fk-upd-btn-later" data-upd="recheck">${t('Verificar novamente')}</button>
                <button type="button" class="fk-upd-btn-install" data-upd="close">${t('Concluir')}</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    let footTitle = nextVer ? t('Atualizar para v{v}', { v: nextVer }) : t('Atualizar Orbitals Game');
    let footSubParts = [];
    if (isReady) {
      footTitle = nextVer ? t('v{v} pronta para aplicar', { v: nextVer }) : t('Atualização pronta');
      footSubParts.push(t('Já baixada em segundo plano · reinício rápido'));
    } else if (isDownloading) {
      const dl = fmtSizeMb(st.downloadedBytes);
      footTitle = `Baixando v${nextVer || ''}… ${st.pct || 0}%`;
      if (dl && sizeStr) footSubParts.push(`${dl} de ${sizeStr}`);
      else if (sizeStr) footSubParts.push(sizeStr);
      footSubParts.push('O Orbitals Game abre de novo sozinho');
    } else if (isUnpacking) {
      footTitle = 'Verificando integridade e extraindo…';
      footSubParts.push('Conferindo SHA-256 do pacote');
    } else if (isBackingUp) {
      footTitle = t('Salvando cópia de segurança…');
      footSubParts.push(t('Suas configurações e biblioteca estão protegidas'));
    } else if (isRestarting) {
      footTitle = 'Instalando e reiniciando…';
      footSubParts.push('O Orbitals Game abre de novo sozinho');
    } else {
      if (sizeStr) footSubParts.push(sizeStr);
      footSubParts.push('O Orbitals Game abre de novo sozinho');
    }
    const footSub = footSubParts.join(' · ');

    const metaBits = [];
    if (changes > 0) metaBits.push(t({ one: '{n} novidade', other: '{n} novidades' }, { n: changes }));
    if (dateStr) metaBits.push(dateStr);

    // O título da release no GitHub só repete o número ("Orbitals Game v1.23.0"): o tema da versão
    // vem do cabeçalho da seção no CHANGELOG e sai da lista para não aparecer duas vezes.
    const secHeading = Array.isArray(st.sections) && st.sections[0] && st.sections[0].heading;
    const genericTitle = !st.releaseTitle || /^(orbitals game|meu hub)\s+v?\d/i.test(st.releaseTitle);
    const heroTitle = genericTitle && secHeading && !/^novidades desta vers/i.test(secHeading)
      ? secHeading
      : st.releaseTitle
        ? st.releaseTitle
        : (nextVer ? t('O Orbitals Game v{v} está pronto', { v: nextVer }) : t('Nova versão do Orbitals Game'));

    return `
      <div class="fk-modal fk-upd-modal">
        <div class="fk-upd-hero">
          <div class="fk-upd-hero-main">
            <div class="fk-upd-ver-row">
              <span class="fk-upd-ver-old">v${esc(curVer)}</span>
              <span class="fk-upd-ver-arrow" aria-hidden="true">→</span>
              <span class="fk-upd-ver-new">v${esc(nextVer)}</span>
              ${metaBits.length ? `<span class="fk-upd-ver-meta-txt">${esc(metaBits.join(' · '))}</span>` : ''}
            </div>
            <h2 class="fk-upd-title">${esc(heroTitle)}</h2>
          </div>
          <div class="fk-upd-brand" aria-hidden="true">${brandMarkHtml()}</div>
        </div>

        <div class="fk-modal-body fk-upd-body">
          ${st.error ? `
            <div class="fk-upd-notice is-err">
              <div class="fk-upd-notice-label">${t('FALHA NA ATUALIZAÇÃO')}</div>
              <p>${esc(st.error)}</p>
            </div>
          ` : `
            <div class="fk-upd-notice">
              <div class="fk-upd-notice-label">${t('OBSERVAÇÃO')}</div>
              <p>${t('Suas configurações, biblioteca e saves são mantidos automaticamente durante a atualização.')}</p>
            </div>
          `}

          <div class="fk-upd-notes">
            ${buildNotesHtml(st, heroTitle)}
          </div>
        </div>

        <div class="fk-upd-footer${inProgress ? ' is-progress' : ''}">
          ${inProgress ? `
            <div class="fk-upd-foot-bar${isDownloading ? '' : ' indeterminate'}">
              <i class="fk-upd-bar-fill" style="${isDownloading ? `width:${barPct}%` : ''}"></i>
            </div>
          ` : ''}
          <div class="fk-upd-foot-row">
            <div class="fk-upd-foot-info">
              <div class="fk-upd-foot-title">${esc(footTitle)}</div>
              <div class="fk-upd-foot-sub">${esc(footSub)}</div>
              ${inProgress ? "" : expandHintHtml()}
            </div>
            <div class="fk-upd-foot-actions">
              ${isDownloading ? `
                <button type="button" class="fk-upd-btn-later" data-upd="later">${t('Ocultar')}</button>
                <button type="button" class="fk-upd-btn-cancel" data-upd="cancel">${t('Cancelar')}</button>
              ` : isBusyInstalling(st) ? `
                <button type="button" class="fk-upd-btn-install" disabled>${t('Instalando…')}</button>
              ` : `
                <button type="button" class="fk-upd-btn-later" data-upd="later">${t('Mais tarde')}</button>
                <button type="button" class="fk-upd-btn-install" data-upd="install">${ICO_DOWNLOAD} ${t('Atualizar agora')}</button>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function wireModalButtons(back) {
    if (!back) return;
    const closeLater = () => {
      if (isBusyInstalling()) return;
      if (lastState.hasUpdate && lastState.latestVersion) {
        dismissedSessionVersion = lastState.latestVersion;
      }
      back._fkClose();
    };

    back.querySelectorAll('[data-upd="close"], [data-upd="later"]').forEach(b => {
      b.addEventListener('click', closeLater);
    });

    const recheckBtn = back.querySelector('[data-upd="recheck"]');
    if (recheckBtn) {
      recheckBtn.addEventListener('click', () => {
        if (api() && api().updaterCheck) api().updaterCheck({ force: true }).catch(() => {});
      });
    }

    const cancelBtn = back.querySelector('[data-upd="cancel"]');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        if (api() && api().updaterCancel) api().updaterCancel().catch(() => { /* ignore transient cancel error */ });
      });
    }

    const installBtn = back.querySelector('[data-upd="install"]');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!api() || !api().updaterInstall) return;
        try {
          await api().updaterInstall();
        } catch (err) {
          lastState = { ...lastState, state: 'error', error: String((err && err.message) || err || t('Falha ao iniciar atualização.')) };
          refreshModalDom();
        }
      });
    }

    if (window.FORK_RELEASE_NOTES) window.FORK_RELEASE_NOTES.wire(back);

    if (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) {
      const prefer = back.querySelector('[data-upd="install"]') || back.querySelector('.fk-upd-btn-install:not(:disabled)') || back.querySelector('.fk-upd-footer button:not(:disabled)') || back.querySelector('button:not(:disabled)');
      if (prefer) {
        back.querySelectorAll('.fk-pad-focus').forEach(n => n.classList.remove('fk-pad-focus'));
        prefer.classList.add('fk-pad-focus');
      } else {
        window.FORK_HUB.ensureInitialFocus(back);
      }
    }
  }

  function refreshModalDom() {
    if (!modalBack || !modalBack.isConnected) return;
    // Fast-path: during download ticks, update only bar width & labels without rebuilding buttons/focus!
    if (lastState.state === 'downloading' && modalBack.dataset.renderedState === 'downloading') {
      const titleEl = modalBack.querySelector('.fk-upd-foot-title');
      const subEl = modalBack.querySelector('.fk-upd-foot-sub');
      const barFill = modalBack.querySelector('.fk-upd-bar-fill');
      const sizeStr = fmtSizeMb(lastState.assetSize);
      const dl = fmtSizeMb(lastState.downloadedBytes);
      const pct = Math.max(2, Math.min(100, Number(lastState.pct) || 0));
      if (titleEl) titleEl.textContent = `Baixando v${lastState.latestVersion || ''}… ${lastState.pct || 0}%`;
      if (subEl) {
        const parts = [];
        if (dl && sizeStr) parts.push(`${dl} de ${sizeStr}`);
        else if (sizeStr) parts.push(sizeStr);
        parts.push('O Orbitals Game abre de novo sozinho');
        subEl.textContent = parts.join(' · ');
      }
      if (barFill) barFill.style.width = `${pct}%`;
      return;
    }

    modalBack.dataset.renderedState = lastState.state;
    modalBack.innerHTML = buildModalInnerHtml(lastState);
    wireModalButtons(modalBack);
  }

  function openModal({ checkNow = false } = {}) {
    if (modalBack && modalBack.isConnected) {
      if (checkNow && api() && api().updaterCheck) api().updaterCheck({ force: true }).catch(() => { /* check error emitted via state */ });
      refreshModalDom();
      return modalBack;
    }

    if (checkNow && api() && api().updaterCheck) {
      lastState = { ...lastState, state: 'checking', error: '' };
    }

    modalBack = window.FORK_MODAL.open({
      ariaLabel: t('Atualização do Orbitals Game'),
      html: buildModalInnerHtml(lastState),
      onAction: act => {
        if (act === 'back') {
          if (isBusyInstalling()) return true; // Prevent closing mid-swap
          if (lastState.hasUpdate && lastState.latestVersion) {
            dismissedSessionVersion = lastState.latestVersion;
          }
          modalBack._fkClose();
          return true;
        }
        return false;
      },
      onClose: () => {
        modalBack = null;
        syncFloatingProgressPill();
      }
    });
    modalBack.dataset.renderedState = lastState.state;
    wireModalButtons(modalBack);
    syncFloatingProgressPill();
    if (bridge() && bridge().playSfx) bridge().playSfx('open');

    if (checkNow && api() && api().updaterCheck) {
      api().updaterCheck({ force: true }).catch(() => { /* check error emitted via state */ });
    }
    return modalBack;
  }

  // ---------- Novidades depois de atualizar: uma vez por versão, quando ui.lastSeenVersion ficou para trás ----------
  function buildInstalledNotesHtml(entry, curVer) {
    // "2026-12-05" do CHANGELOG é data local: lida como ISO viraria o dia anterior no fuso do Brasil
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(entry.date || ''));
    const dateStr = ymd ? `${ymd[3]}/${ymd[2]}/${ymd[1]}` : fmtDateBr(entry.date);
    const secs = Array.isArray(entry.sections) ? entry.sections : [];
    const count = secs.reduce((a, s) => a + (Array.isArray(s.items) ? s.items.length : 0), 0);
    const meta = [];
    if (count) meta.push(`${count} ${count === 1 ? 'novidade' : 'novidades'}`);
    if (dateStr) meta.push(dateStr);
    return `
      <div class="fk-modal fk-upd-modal fk-upd-notes-modal">
        <div class="fk-upd-notes-head">
          <h2 class="fk-upd-notes-title">Orbitals Game v${esc(curVer)}</h2>
          ${meta.length ? `<div class="fk-upd-notes-meta">${esc(meta.join(' · '))}</div>` : ''}
        </div>
        <div class="fk-modal-body fk-upd-body">
          <div class="fk-upd-notes">${buildNotesHtml({ sections: secs }, '', curVer)}</div>
        </div>
        <div class="fk-upd-footer">
          <div class="fk-upd-foot-row">
            <div class="fk-upd-foot-info">
              <div class="fk-upd-foot-title">Orbitals Game atualizado para a v${esc(curVer)}</div>
              ${expandHintHtml()}
            </div>
            <div class="fk-upd-foot-actions">
              <button type="button" class="fk-upd-btn-ok" data-upd="close">${t('Entendi')}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function maybeShowInstalledNotes(tries = 0) {
    const f = api();
    const cfg = bridge() && bridge().getConfig && bridge().getConfig();
    if (!f || !f.updaterChangelog) return;
    if (!cfg || !cfg.ui) { if (tries < 20) setTimeout(() => maybeShowInstalledNotes(tries + 1), 1500); return; }
    if (!cfg.setupDone) return;
    let cl = null;
    try { cl = await f.updaterChangelog(); } catch { return; }
    const curVer = (cl && cl.currentVersion) || lastState.currentVersion || '';
    if (!curVer || cfg.ui.lastSeenVersion === curVer) return;
    const entry = cl && Array.isArray(cl.entries) ? cl.entries.find(e => e && e.version === curVer) : null;
    const markSeen = () => {
      cfg.ui.lastSeenVersion = curVer;
      try { if (window.boxshelf && window.boxshelf.saveConfig) window.boxshelf.saveConfig(cfg).catch(() => {}); } catch { /* config save unavailable */ }
    };
    if (!entry || !(entry.sections || []).length) { markSeen(); return; }
    if (!canAutoPromptNow() || (lastState.hasUpdate && lastState.state === 'available')) {
      if (tries < 40) setTimeout(() => maybeShowInstalledNotes(tries + 1), 3000);
      return;
    }
    openInstalledNotes(entry, curVer, markSeen);
  }

  function openInstalledNotes(entry, curVer, onClose = null) {
    const back = window.FORK_MODAL.open({
      ariaLabel: t('Novidades da versão {v}', { v: curVer }),
      html: buildInstalledNotesHtml(entry, curVer),
      onAction: act => { if (act === 'back') { back._fkClose(); return true; } return false; },
      onClose
    });
    back.querySelectorAll('[data-upd="close"]').forEach(b => b.addEventListener('click', () => back._fkClose()));
    focusPrimary(back);
    if (bridge() && bridge().playSfx) bridge().playSfx('open');
    return back;
  }

  // Abre as novidades de uma versão do CHANGELOG (a instalada, sem argumento).
  async function showReleaseNotes(version = '') {
    const f = api();
    if (!f || !f.updaterChangelog) return null;
    const cl = await f.updaterChangelog();
    const ver = version || (cl && cl.currentVersion) || '';
    const entry = cl && Array.isArray(cl.entries) ? cl.entries.find(e => e && e.version === ver) : null;
    return entry ? openInstalledNotes(entry, ver) : null;
  }

  let autoPromptTimer = null;
  const bootStartedAt = performance.now();

  function waitingForBootProfile() {
    if (window.FORK_BOOT_PROFILE_READY === true) return false;
    const cfg = bridge() && bridge().getConfig && bridge().getConfig();
    const consoleBoot = (cfg && cfg.ui && cfg.ui.forkTheme === 'console')
      || (window.FORK_HUB && window.FORK_HUB.getTheme && window.FORK_HUB.getTheme() === 'console')
      || (!cfg && (performance.now() - bootStartedAt < 4000));
    return !!consoleBoot;
  }

  function canAutoPromptNow() {
    if (modalBack && modalBack.isConnected) return false;
    if (waitingForBootProfile()) return false; // D5: uma interação por vez — perfil primeiro
    if (bridge() && bridge().isGuideBlocked && bridge().isGuideBlocked()) return false;
    if (window.FORK_MODAL && window.FORK_MODAL.top()) return false;
    if (document.querySelector('#setup.on, #settings.on, #launch.on')) return false;
    return true;
  }

  function scheduleAutoPrompt(delayMs = 1200) {
    clearTimeout(autoPromptTimer);
    autoPromptTimer = setTimeout(() => {
      autoPromptTimer = null;
      if (!(lastState.hasUpdate && lastState.state === 'available' && lastState.latestVersion !== dismissedSessionVersion)) return;
      if (canAutoPromptNow()) {
        openModal({ checkNow: false });
      } else {
        scheduleAutoPrompt(3000);
      }
    }, delayMs);
  }

  window.addEventListener('fk:profile-ready', () => {
    if (lastState.hasUpdate && lastState.state === 'available' && lastState.latestVersion !== dismissedSessionVersion) {
      scheduleAutoPrompt(600);
    }
  });

  function syncFloatingProgressPill() {
    const inProgress = ['downloading', 'unpacking', 'backing-up', 'restarting'].includes(lastState.state);
    const modalOpen = !!(modalBack && modalBack.isConnected);
    let el = document.getElementById('fkUpdaterProgressPill');
    if (!inProgress || modalOpen) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.id = 'fkUpdaterProgressPill';
      el.className = 'fk-upd-float-pill';
      el.setAttribute('aria-label', t('Abrir progresso da atualização'));
      el.innerHTML = `
        <span class="fk-upd-fp-ico" aria-hidden="true">${brandMarkHtml()}</span>
        <span class="fk-upd-fp-txt">
          <span class="fk-upd-fp-title"></span>
          <span class="fk-upd-fp-sub"></span>
        </span>
        <span class="fk-upd-fp-bar"><i class="fk-upd-fp-fill"></i></span>
      `;
      el.addEventListener('click', () => openModal({ checkNow: false }));
      document.body.appendChild(el);
    }
    const isDl = lastState.state === 'downloading';
    const ver = lastState.latestVersion ? ` v${lastState.latestVersion}` : '';
    const title = `Atualizando Orbitals Game${ver}`;
    let sub = 'Preparando…';
    if (isDl) {
      const pct = Math.max(0, Math.min(100, Number(lastState.pct) || 0));
      sub = `Baixando · ${pct}%`;
    } else if (lastState.state === 'unpacking') {
      sub = 'Extraindo e verificando';
    } else if (lastState.state === 'backing-up') {
      sub = t('Salvando cópia de segurança');
    } else if (lastState.state === 'restarting') {
      sub = 'Reiniciando…';
    }
    const tEl = el.querySelector('.fk-upd-fp-title');
    const sEl = el.querySelector('.fk-upd-fp-sub');
    const bar = el.querySelector('.fk-upd-fp-bar');
    const fill = el.querySelector('.fk-upd-fp-fill');
    if (tEl) tEl.textContent = title;
    if (sEl) sEl.textContent = sub;
    if (bar) bar.classList.toggle('indeterminate', !isDl);
    if (fill) fill.style.width = isDl ? `${Math.max(2, Math.min(100, Number(lastState.pct) || 0))}%` : '';
  }

  function syncConsoleStageOverlay(st) {
    if (typeof document === 'undefined' || !document.body) return;
    const active = st && (st.state === 'backing-up' || st.state === 'restarting' || (st.state === 'unpacking' && !st.background));
    let el = document.getElementById('fkUpdStageOverlay');
    if (!active) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'fkUpdStageOverlay';
      el.className = 'fk-upd-stage-overlay';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    const ver = st.latestVersion ? `v${st.latestVersion}` : '';
    const step = Number(st.stageStep) || (st.state === 'restarting' ? 3 : st.state === 'backing-up' ? 2 : 1);
    const total = Number(st.stageTotal) || 3;
    const pct = st.state === 'restarting' ? 100 : st.state === 'backing-up' ? 80 : 45;
    const label = st.stageLabel || (
      st.state === 'restarting'
        ? t('Aplicando atualização e reabrindo o Orbitals…')
        : st.state === 'backing-up'
          ? t('Protegendo suas configurações…')
          : t('Preparando arquivos da nova versão…')
    );
    el.innerHTML = `
      <div class="fk-upd-stage-card">
        <div class="fk-upd-stage-brand" aria-hidden="true">${brandMarkHtml()}</div>
        <div class="fk-upd-stage-pill">${esc(t('Etapa {step} de {total}', { step, total }))}</div>
        <h2 class="fk-upd-stage-title">${esc(ver ? t('Atualizando o Orbitals para {v}', { v: ver }) : t('Atualizando o Orbitals'))}</h2>
        <p class="fk-upd-stage-step">${esc(label)}</p>
        <div class="fk-upd-stage-bar"><span style="width:${pct}%"></span></div>
        <p class="fk-upd-stage-note">${esc(t('Estamos finalizando esta etapa · em instantes você já volta ao Orbitals.'))}</p>
      </div>
    `;
  }

  function handleIncomingState(st) {
    if (!st) return;
    lastState = { ...lastState, ...st };
    listeners.forEach(fn => { try { fn(lastState); } catch { /* isolate external listener error */ } });
    syncConsoleStageOverlay(lastState);

    if (modalBack && modalBack.isConnected) {
      refreshModalDom();
      syncFloatingProgressPill();
      return;
    }

    syncFloatingProgressPill();

    if (lastState.hasUpdate && (lastState.state === 'available' || lastState.state === 'ready') && lastState.latestVersion !== dismissedSessionVersion) {
      if (canAutoPromptNow()) {
        openModal({ checkNow: false });
      } else {
        // D5: aguarda o perfil / modal atual fechar antes de abrir o aviso de atualização
        scheduleAutoPrompt(2500);
      }
    }
  }

  async function init() {
    const f = api();
    if (!f) return;

    if (f.onUpdaterState) {
      f.onUpdaterState(st => handleIncomingState(st));
    }

    if (f.updaterConsumeResult) {
      try {
        const res = await f.updaterConsumeResult();
        if (res && res.ok && res.to) {
          showUpdateBannerToast(t('✓ Orbitals Game atualizado com sucesso para a versão v{v}!', { v: res.to }), false);
        } else if (res && res.ok === false) {
          showUpdateBannerToast(t('Não foi possível concluir a atualização ({e}).', { e: res.error || t('arquivos restaurados com segurança') }), true);
        }
      } catch {
        /* post-update result unavailable on boot */
      }
    }

    if (f.updaterState) {
      try {
        const cur = await f.updaterState();
        if (cur) handleIncomingState(cur);
      } catch {
        /* initial updater state unavailable */
      }
    }

    setTimeout(() => maybeShowInstalledNotes(), 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    setTimeout(init, 0);
  }

  return {
    openModal,
    showReleaseNotes,
    showStageOverlay: st => syncConsoleStageOverlay(st),
    getState: () => ({ ...lastState }),
    onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); }
  };
})();
