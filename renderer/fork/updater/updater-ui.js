'use strict';
// [FORK] Orbitals Game Auto-Updater UI (renderer/fork/updater/updater-ui.js)
// Console-grade update notification modal ("O que há de novo" + "Atualizar agora" / "Depois"),
// live download/verification progress bar, and post-update welcome toast across all 3 layouts.

window.FORK_UPDATER = (() => {
  const esc = window.FORK_ESC;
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

  function fmtSizeMb(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / 1048576).toFixed(1)} MB`;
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

  function buildNotesHtml(st) {
    const secs = Array.isArray(st.sections) ? st.sections : [];
    if (secs.length) {
      return secs.map(sec => `
        <div class="fk-upd-sec">
          <h4>${esc(sec.heading || 'Novidades')}</h4>
          <ul>
            ${(sec.items || []).map(item => `<li>${fmtNoteLine(item)}</li>`).join('')}
          </ul>
        </div>
      `).join('');
    }
    const hl = Array.isArray(st.highlights) ? st.highlights : [];
    if (hl.length) {
      return `
        <div class="fk-upd-sec">
          <h4>O que há de novo</h4>
          <ul>${hl.map(item => `<li>${fmtNoteLine(item)}</li>`).join('')}</ul>
        </div>
      `;
    }
    return `
      <div class="fk-upd-sec">
        <h4>O que há de novo</h4>
        <p style="margin:0;color:#cbd5e1;font-size:13.5px">Melhorias gerais de desempenho, correções e novos recursos no Orbitals Game.</p>
      </div>
    `;
  }

  function buildModalInnerHtml(st) {
    const dateStr = fmtDateBr(st.publishedAt);
    const sizeStr = fmtSizeMb(st.assetSize);
    const isDownloading = st.state === 'downloading';
    const isUnpacking = st.state === 'unpacking';
    const isBackingUp = st.state === 'backing-up';
    const isRestarting = st.state === 'restarting';
    const inProgress = isDownloading || isUnpacking || isBackingUp || isRestarting;

    let stageLabel = '';
    if (isDownloading) {
      const dl = fmtSizeMb(st.downloadedBytes);
      stageLabel = `Baixando nova versão… ${st.pct || 0}%${dl && sizeStr ? ` (${dl} de ${sizeStr})` : ''}`;
    } else if (isUnpacking) {
      stageLabel = 'Verificando integridade SHA-256 e preparando arquivos…';
    } else if (isBackingUp) {
      stageLabel = 'Salvando cópia de segurança das suas configurações…';
    } else if (isRestarting) {
      stageLabel = 'Instalando e reabrindo o Orbitals Game automaticamente…';
    }

    const barPct = isDownloading ? Math.max(3, Number(st.pct) || 0) : 100;

    if (st.state === 'checking') {
      return `
        <div class="fk-modal fk-upd-modal">
          <div class="fk-modal-head">
            <div>
              <div class="fk-upd-kicker">ATUALIZAÇÕES DO ORBITALS GAME</div>
              <h2>Verificando novas versões…</h2>
            </div>
            <button type="button" class="fk-btn" data-upd="close">Fechar (Esc / B)</button>
          </div>
          <div class="fk-modal-body" style="padding:32px 24px;text-align:center">
            <div class="fk-upd-progress-wrap">
              <div class="fk-upd-bar indeterminate"><i></i></div>
              <div class="fk-upd-stage">Consultando releases oficiais do Orbitals Game no GitHub…</div>
            </div>
          </div>
        </div>
      `;
    }

    if (!st.hasUpdate && st.state !== 'error' && !inProgress) {
      return `
        <div class="fk-modal fk-upd-modal">
          <div class="fk-modal-head">
            <div>
              <div class="fk-upd-kicker">ATUALIZAÇÕES DO ORBITALS GAME</div>
              <h2>Você já está atualizado!</h2>
            </div>
            <button type="button" class="fk-btn" data-upd="close">Fechar (Esc / B)</button>
          </div>
          <div class="fk-modal-body" style="gap:16px">
            <div class="fk-upd-ver-banner up-to-date">
              <div>
                <div style="font-size:12px;color:#94a3b8">Versão instalada</div>
                <div style="font-size:20px;font-weight:800;color:#f8fafc">Orbitals Game v${esc(st.currentVersion || '1.0.0')}</div>
              </div>
              <span class="fk-upd-pill ok">✓ Versão mais recente</span>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px">
              <button type="button" class="fk-btn" data-upd="recheck">Verificar novamente</button>
              <button type="button" class="rc-cta-primary" data-upd="close">Concluir</button>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="fk-modal fk-upd-modal">
        <div class="fk-modal-head">
          <div>
            <div class="fk-upd-kicker">${inProgress ? 'ATUALIZAÇÃO AUTOMÁTICA EM ANDAMENTO' : 'NOVA VERSÃO DISPONÍVEL'}</div>
            <h2>${esc(st.releaseTitle || `Orbitals Game v${st.latestVersion}`)}</h2>
          </div>
          ${!isBusyInstalling(st) ? `<button type="button" class="fk-btn" data-upd="later">${isDownloading ? 'Ocultar' : 'Depois (Esc / B)'}</button>` : ''}
        </div>

        <div class="fk-modal-body" style="gap:16px">
          <div class="fk-upd-ver-banner">
            <div class="fk-upd-ver-flow">
              <span class="ver-old">v${esc(st.currentVersion || '1.0.0')}</span>
              <span class="ver-arrow">→</span>
              <span class="ver-new">v${esc(st.latestVersion || '')}</span>
            </div>
            <div class="fk-upd-ver-meta">
              ${dateStr ? `<span>Publicado em ${esc(dateStr)}</span>` : ''}
              ${sizeStr ? `<span>Pacote: ${esc(sizeStr)}</span>` : ''}
              <span>Suas configurações e biblioteca são mantidas</span>
            </div>
          </div>

          ${st.error ? `<div class="fk-upd-err">${esc(st.error)}</div>` : ''}

          ${inProgress ? `
            <div class="fk-upd-progress-card">
              <div class="fk-upd-stage">${esc(stageLabel)}</div>
              <div class="fk-upd-bar ${isDownloading ? '' : 'indeterminate'}">
                <i style="${isDownloading ? `width:${barPct}%` : ''}"></i>
              </div>
              <div class="fk-upd-subnote">O Orbitals Game irá se atualizar e abrir novamente sozinho assim que concluir.</div>
            </div>
          ` : ''}

          <div class="fk-upd-notes-box">
            ${buildNotesHtml(st)}
          </div>

          <div class="fk-upd-actions">
            ${isDownloading ? `
              <button type="button" class="fk-btn" data-upd="cancel">Cancelar download</button>
            ` : isBusyInstalling(st) ? `
              <button type="button" class="rc-cta-primary" disabled>Atualizando e reiniciando…</button>
            ` : `
              <button type="button" class="fk-btn" data-upd="later">Depois</button>
              <button type="button" class="rc-cta-primary fk-upd-primary" data-upd="install">Atualizar agora</button>
            `}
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
          lastState = { ...lastState, state: 'error', error: String((err && err.message) || err || 'Falha ao iniciar atualização.') };
          refreshModalDom();
        }
      });
    }

    if (window.FORK_HUB && window.FORK_HUB.ensureInitialFocus) {
      const prefer = back.querySelector('[data-upd="install"]') || back.querySelector('.rc-cta-primary:not(:disabled)') || back.querySelector('button:not(:disabled)');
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
    // Fast-path: during download ticks, update only bar width & label without rebuilding buttons/focus!
    if (lastState.state === 'downloading' && modalBack.dataset.renderedState === 'downloading') {
      const stageEl = modalBack.querySelector('.fk-upd-stage');
      const barFill = modalBack.querySelector('.fk-upd-bar i');
      const sizeStr = fmtSizeMb(lastState.assetSize);
      const dl = fmtSizeMb(lastState.downloadedBytes);
      if (stageEl) stageEl.textContent = `Baixando nova versão… ${lastState.pct || 0}%${dl && sizeStr ? ` (${dl} de ${sizeStr})` : ''}`;
      if (barFill) barFill.style.width = `${Math.max(3, Number(lastState.pct) || 0)}%`;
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
      ariaLabel: 'Atualização do Orbitals Game',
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
      }
    });
    modalBack.dataset.renderedState = lastState.state;
    wireModalButtons(modalBack);
    if (bridge() && bridge().playSfx) bridge().playSfx('open');

    if (checkNow && api() && api().updaterCheck) {
      api().updaterCheck({ force: true }).catch(() => { /* check error emitted via state */ });
    }
    return modalBack;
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

  function handleIncomingState(st) {
    if (!st) return;
    lastState = { ...lastState, ...st };
    listeners.forEach(fn => { try { fn(lastState); } catch { /* isolate external listener error */ } });

    if (modalBack && modalBack.isConnected) {
      refreshModalDom();
      return;
    }

    if (lastState.hasUpdate && lastState.state === 'available' && lastState.latestVersion !== dismissedSessionVersion) {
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
          showUpdateBannerToast(`✓ Orbitals Game atualizado com sucesso para a versão v${res.to}!`, false);
        } else if (res && res.ok === false) {
          showUpdateBannerToast(`Não foi possível concluir a atualização (${res.error || 'arquivos restaurados com segurança'}).`, true);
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    setTimeout(init, 0);
  }

  return {
    openModal,
    getState: () => ({ ...lastState }),
    onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); }
  };
})();
