'use strict';
// [FORK] Hub Cloud UI (renderer/fork/cloud/cloud-ui.js)
// Integrated inside Configurações -> Hub Cloud (window.BS_SETPAGES.hubcloud) and callable via window.FORK_HUB_CLOUD.
// Manages cloud sync of library & sessions (POST /api/device/push) and additive save vault mirroring (PUT /dav/...).

(() => {
  const esc = window.FORK_ESC;
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;

  let state = {
    tab: 'overview', // 'overview' | 'config' | 'logs'
    hub: null,
    logs: [],
    loading: false,
    editingKey: false,
    statusMsg: '',
    statusTone: 'info', // 'info' | 'ok' | 'err'
    focusKey: ''
  };

  let hostEl = null;
  let pageFocused = false;
  let unsub = null;

  function fmtDt(iso) {
    if (!iso) return 'Nunca sincronizado';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch {
      return String(iso);
    }
  }

  // [FORK] dispositivos
  const deviceLine = h => { const d = h && h.device, k = { desktop: 'PC', laptop: 'Notebook', handheld: 'Portátil' }[d && d.kind]; return d && d.name ? `<div>Este aparelho: <b>${esc(d.name)}</b>${k ? ' · ' + k : ''}${h.hasKey ? '' : ' · Entre na sua conta para escolher o nome'}</div>` : ''; };

  function setBanner(msg, tone = 'info') {
    state.statusMsg = msg;
    state.statusTone = tone;
    paint();
  }

  async function refresh(loadLogsToo = false) {
    const f = forkApi();
    if (!f || !f.hubState) return;
    state.loading = true;
    paint();
    try {
      state.hub = await f.hubState();
      if (loadLogsToo || state.tab === 'logs') {
        const lg = await f.hubLogs();
        state.logs = (lg && lg.lines) || [];
      }
    } catch (err) {
      state.statusMsg = `Erro ao ler estado do Hub Cloud: ${err.message || err}`;
      state.statusTone = 'err';
    }
    state.loading = false;
    paint();
  }

  function ensureSubscribed() {
    if (unsub) return;
    const f = forkApi();
    if (f && f.onHubState) {
      unsub = f.onHubState(st => {
        if (st && typeof st === 'object') {
          state.hub = st;
          if (hostEl && document.body.contains(hostEl)) paint();
        }
      });
    }
  }

  function getFocusableEls() {
    if (!hostEl) return [];
    return [...hostEl.querySelectorAll('[data-fkey]')].filter(el => !el.disabled && el.offsetParent !== null);
  }

  function applyFocusHighlight(scrollIntoView = false) {
    const items = getFocusableEls();
    if (!items.length) return;
    let target = state.focusKey ? items.find(el => el.dataset.fkey === state.focusKey) : null;
    if (!target) {
      target = items[0];
      state.focusKey = target.dataset.fkey || '';
    }
    for (const el of items) {
      const on = pageFocused && el === target;
      el.classList.toggle('mc-pad-focus', on);
    }
    if (scrollIntoView && target) {
      try { target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* ignore */ }
    }
  }

  function paint() {
    if (!hostEl) return;
    const h = state.hub || {
      hubEnabled: true,
      hubUrl: 'https://playnite-hub.mayconvsrocha.workers.dev',
      hasKey: false,
      maskedKey: '',
      deviceName: '',
      hubOnStartup: true,
      hubOnGameStopped: true,
      hubOnShutdown: true,
      savesEnabled: true,
      savesFolder: '',
      resolvedSavesFolder: '',
      mirrorMemoryCard: true,
      savesOnStartup: false,
      savesOnGameStopped: true,
      savesOnShutdown: true,
      savesPreview: { games: 0, files: 0, totalMb: 0 }
    };
    const ps = h.lastPushSummary || null;
    const pl = h.lastPullSummary || null;
    const ss = h.lastSavesSummary || null;
    const prev = h.savesPreview || { games: 0, files: 0, totalMb: 0 };

    const connectedBadge = h.hasKey
      ? `<span class="fk-wl-badge" style="position:static;background:rgba(16,185,129,0.2);border:1px solid rgba(16,185,129,0.5);color:#6ee7b7">Vinculado${h.deviceName ? ` · "${esc(h.deviceName)}"` : ''}</span>`
      : `<span class="fk-wl-badge" style="position:static;background:rgba(245,158,11,0.2);border:1px solid rgba(245,158,11,0.45);color:#fcd34d">Chave pendente</span>`;

    hostEl.innerHTML = `
      <div class="mc-shell ${pageFocused ? 'mc-focused' : ''}" style="display:flex;flex-direction:column;gap:14px;padding:6px 4px">
        <div class="fk-card" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;background:linear-gradient(135deg,rgba(15,23,42,0.92),rgba(13,38,56,0.72));border:1px solid rgba(45,212,191,0.28)">
          <div style="display:flex;align-items:center;gap:14px">
            <div style="width:48px;height:48px;border-radius:14px;background:rgba(45,212,191,0.14);border:1px solid rgba(45,212,191,0.38);display:flex;align-items:center;justify-content:center;color:#2dd4bf">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
            </div>
            <div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <h2 style="margin:0;font-size:21px;color:#f8fafc">Hub Cloud · Biblioteca, Sessões & Cofre</h2>
                ${connectedBadge}
              </div>
              <div style="font-size:12.5px;color:#94a3b8;margin-top:3px">
                Sincroniza sua biblioteca, tags, conquistas de tempo e saves do Memory Card direto com seu portal na nuvem.
              </div>
              ${deviceLine(h)}
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="fk-sort-pill ${state.tab === 'overview' ? 'active' : ''}" data-fkey="tab:overview" data-hctab="overview">Visão Geral</button>
            <button type="button" class="fk-sort-pill ${state.tab === 'config' ? 'active' : ''}" data-fkey="tab:config" data-hctab="config">Vínculo & Opções</button>
            <button type="button" class="fk-sort-pill ${state.tab === 'logs' ? 'active' : ''}" data-fkey="tab:logs" data-hctab="logs">Histórico / Logs</button>
          </div>
        </div>

        ${state.statusMsg ? `
          <div class="fk-info-banner" style="border-color:${state.statusTone === 'err' ? 'rgba(248,113,113,0.5)' : state.statusTone === 'ok' ? 'rgba(52,211,153,0.5)' : 'rgba(56,189,248,0.4)'};color:${state.statusTone === 'err' ? '#fecaca' : state.statusTone === 'ok' ? '#a7f3d0' : '#e0f2fe'}">
            ${esc(state.statusMsg)}
          </div>
        ` : ''}

        ${state.tab === 'overview' ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px">
            <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b style="font-size:15.5px;color:#f1f5f9">Biblioteca & Sessões de Jogo</b>
                <span style="font-size:12px;color:${h.hubEnabled ? '#34d399' : '#94a3b8'}">${h.hubEnabled ? 'Ativo' : 'Pausado'}</span>
              </div>
              <div style="font-size:12.5px;color:#94a3b8;line-height:1.5">
                Último envio: <b style="color:#e2e8f0">${esc(fmtDt(h.lastPushAt))}</b><br>
                ${ps ? ` Biblioteca: <b>${ps.libraryTotal || 0}</b> jogos · <b>${ps.sentGames || 0}</b> enviados · <b>${ps.skipped || 0}</b> sem mudança · <b>${ps.sentSessions || 0}</b> sessões` : 'Envio incremental por impressão digital (poupa a cota diária do banco).'}
                ${pl ? `<br>Outros aparelhos: <b>${pl.added || 0}</b> novas sessões (${pl.devices || 0} aparelhos)` : ''}
              </div>
              ${h.lastPushError ? `<div style="font-size:12px;color:#fca5a5;background:rgba(127,29,29,0.28);padding:8px 10px;border-radius:8px">Último erro: ${esc(h.lastPushError)}</div>` : ''}
              ${h.lastPullError ? `<div style="font-size:12px;color:#fca5a5;background:rgba(127,29,29,0.28);padding:8px 10px;border-radius:8px">Erro ao baixar sessões: ${esc(h.lastPullError)}</div>` : ''}
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto">
                ${!h.hasKey ? `<button type="button" class="rc-cta-primary" style="padding:9px 15px;font-size:13px" data-fkey="act:login" data-hcact="openLogin">Entrar na conta</button>` : ''}
                <button type="button" class="${h.hasKey ? 'rc-cta-primary' : 'fk-btn'}" style="${h.hasKey ? 'padding:9px 15px;font-size:13px' : ''}" data-fkey="act:pushInc" data-hcact="pushInc" ${h.busyPush || h.busyPull ? 'disabled' : ''}>
                  ${h.busyPush || h.busyPull ? 'Sincronizando…' : 'Sincronizar Agora'}
                </button>
                <button type="button" class="fk-btn" data-fkey="act:pushFull" data-hcact="pushFull" ${h.busyPush ? 'disabled' : ''}>
                  Enviar Tudo de Novo
                </button>
                ${!h.hasKey ? `<button type="button" class="fk-btn" data-fkey="act:importPn" data-hcact="importPlaynite">Importar do Playnite</button>` : ''}
              </div>
            </div>

            <div class="fk-card" style="display:flex;flex-direction:column;gap:12px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b style="font-size:15.5px;color:#f1f5f9">Cofre de Saves na Nuvem (WebDAV)</b>
                <span style="font-size:12px;color:${h.savesEnabled ? '#38bdf8' : '#94a3b8'}">${h.savesEnabled ? 'Espelho Ativo' : 'Desativado'}</span>
              </div>
              <div style="font-size:12.5px;color:#94a3b8;line-height:1.5">
                Último espelho: <b style="color:#e2e8f0">${esc(fmtDt(h.lastSavesAt))}</b><br>
                Acervo local pronto: <b>${prev.games || 0}</b> jogos · <b>${prev.files || 0}</b> arquivos (<b>${prev.totalMb || 0} MB</b>)
                ${ss ? `<br>Última rodada: <b>${ss.sent || 0}</b> enviados (${ss.mb || 0} MB), <b>${ss.unchanged || 0}</b> sem mudança` : ''}
              </div>
              ${h.lastSavesError ? `<div style="font-size:12px;color:#fca5a5;background:rgba(127,29,29,0.28);padding:8px 10px;border-radius:8px">Último aviso: ${esc(h.lastSavesError)}</div>` : ''}
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto">
                <button type="button" class="rc-cta-primary" style="padding:9px 15px;font-size:13px" data-fkey="act:mirrorSaves" data-hcact="mirrorSaves" ${h.busySaves ? 'disabled' : ''}>
                  ${h.busySaves ? 'Espelhando Saves…' : 'Espelhar Saves Agora'}
                </button>
                <button type="button" class="fk-btn" data-fkey="act:goCfg" data-hctab="config">Ajustar Pastas</button>
              </div>
            </div>
          </div>
        ` : ''}

        ${state.tab === 'config' ? `
          <div class="fk-card" style="display:flex;flex-direction:column;gap:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <b style="font-size:15.5px;color:#f1f5f9">Conexão com o Servidor do Hub</b>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="fk-btn small" data-fkey="cfg:login" data-hcact="openLogin">Entrar na conta</button>
                <button type="button" class="fk-btn small" data-fkey="cfg:importPn" data-hcact="importPlaynite">Importar Vínculo do Playnite</button>
                <button type="button" class="fk-btn small" data-fkey="cfg:test" data-hcact="testKey">Testar Chave</button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
              <div class="fk-field">
                <label>URL da API (Worker Cloudflare)</label>
                <input id="hcInputUrl" type="text" data-fkey="cfg:url" value="${esc(h.hubUrl || '')}" placeholder="https://playnite-hub.mayconvsrocha.workers.dev">
              </div>
              <div class="fk-field">
                <label>Chave deste Aparelho (x-device-key)</label>
                <input id="hcInputKey" type="password" data-fkey="cfg:key" value="" placeholder="${h.hasKey ? `Configurada (${esc(h.maskedKey)}) — digite para substituir` : 'Cole a chave gerada em Dispositivos no site'}">
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="rc-cta-primary" style="padding:8px 16px;font-size:13px" data-fkey="cfg:saveConn" data-hcact="saveConn">Salvar Endereço & Chave</button>
            </div>

            <hr style="border:none;border-top:1px solid rgba(148,163,184,0.15);margin:2px 0">

            <b style="font-size:15px;color:#f1f5f9">Gatilhos Automáticos (Silenciosos em Tela Cheia)</b>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px">
              ${[
                ['hubEnabled', 'Ativar envio para o Hub Cloud', h.hubEnabled],
                ['hubOnStartup', 'Enviar biblioteca ao abrir o Orbitals Game', h.hubOnStartup],
                ['hubOnGameStopped', 'Enviar sessão 15s após fechar um jogo', h.hubOnGameStopped],
                ['savesEnabled', 'Ativar espelho aditivo do Cofre de Saves', h.savesEnabled],
                ['mirrorMemoryCard', 'Espelhar blocos do Memory Card (.zip)', h.mirrorMemoryCard],
                ['savesOnGameStopped', 'Espelhar saves após fechar um jogo', h.savesOnGameStopped]
              ].map(([k, lbl, val]) => `
                <button type="button" class="fk-btn" style="display:flex;justify-content:space-between;align-items:center;text-align:left;padding:10px 12px" data-fkey="tog:${k}" data-hctoggle="${k}">
                  <span>${esc(lbl)}</span>
                  <b style="color:${val ? '#2dd4bf' : '#64748b'}">${val ? 'LIGADO' : 'DESLIGADO'}</b>
                </button>
              `).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:4px">
              <div style="font-size:12.5px;color:#94a3b8">
                Pasta SaveVault / Ludusavi: <b style="color:#e2e8f0">${esc(h.resolvedSavesFolder || 'Não configurada')}</b>
              </div>
              <button type="button" class="fk-btn small" data-fkey="cfg:pickSaves" data-hcact="pickSaves">Escolher Pasta Ludusavi</button>
            </div>
          </div>
        ` : ''}

        ${state.tab === 'logs' ? `
          <div class="fk-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <b style="font-size:15px;color:#f1f5f9">Registro de Operações (hub-operations.log)</b>
              <button type="button" class="fk-btn small" data-fkey="logs:refresh" data-hcact="refreshLogs">Atualizar Log</button>
            </div>
            <pre style="margin:0;padding:12px;border-radius:10px;background:rgba(2,6,23,0.75);border:1px solid rgba(148,163,184,0.16);color:#cbd5e1;font-size:12px;max-height:320px;overflow:auto;white-space:pre-wrap">${state.logs.length ? esc(state.logs.join('\n')) : 'Nenhuma operação registrada ainda.'}</pre>
          </div>
        ` : ''}
      </div>
    `;

    hostEl.querySelectorAll('[data-hctab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.hctab;
        if (state.tab === 'logs') refresh(true);
        else paint();
      });
    });

    hostEl.querySelectorAll('[data-hctoggle]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const k = btn.dataset.hctoggle;
        const cur = !!(state.hub && state.hub[k]);
        const res = await forkApi().hubSaveConfig({ [k]: !cur });
        if (res && res.state) state.hub = res.state;
        paint();
      });
    });

    hostEl.querySelectorAll('[data-hcact]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.hcact;
        const f = forkApi();
        if (!f) return;

        try {
          if (act === 'openLogin') {
            openLogin();
          } else if (act === 'pushInc' || act === 'pushFull') {
            setBanner(act === 'pushFull' ? 'Enviando biblioteca completa ao Hub Cloud…' : 'Sincronizando com o Hub Cloud…', 'info');
            const r = act === 'pushFull' ? await f.hubPush({ full: true }) : await f.hubSync({ full: false });
            await refresh(false);
            if (act === 'pushFull') {
              if (r && r.ok) setBanner(`Enviado como "${r.deviceName}": ${r.sentGames} jogos enviados, ${r.skipped} sem mudança e ${r.sentSessions} sessões.`, 'ok');
              else setBanner((r && r.error) || 'Falha ao enviar ao Hub Cloud.', 'err');
            } else {
              const p = r && r.push, l = r && r.pull;
              if (r && r.ok) {
                const pTxt = p && p.ok ? `${p.sentGames} jogos e ${p.sentSessions} sessões enviadas` : ((p && p.error) || 'envio adiado');
                const lTxt = l && l.ok ? `${l.added} novas sessões recebidas` : ((l && l.error) || 'sem retorno');
                setBanner(`Sincronizado: ${pTxt}; ${lTxt}.`, 'ok');
              } else {
                setBanner((p && p.error) || (l && l.error) || 'Falha ao sincronizar com o Hub Cloud.', 'err');
              }
            }
          } else if (act === 'mirrorSaves') {
            setBanner('Espelhando saves para o Cofre na nuvem…', 'info');
            const r = await f.hubMirrorSaves();
            await refresh(false);
            if (r && r.ok) {
              setBanner(`Cofre atualizado: ${r.sent} arquivos enviados, ${r.unchanged} sem mudança${r.partial ? ' (continua na próxima rodada)' : ''}.`, 'ok');
            } else {
              setBanner((r && r.error) || 'Falha ao espelhar saves.', 'err');
            }
          } else if (act === 'testKey') {
            await saveInputsIfPresent();
            setBanner('Verificando chave do aparelho no servidor…', 'info');
            const r = await f.hubTest();
            await refresh(false);
            setBanner((r && r.message) || 'Chave válida!', 'ok');
          } else if (act === 'saveConn') {
            await saveInputsIfPresent();
            setBanner('Configurações de conexão salvas!', 'ok');
          } else if (act === 'importPlaynite') {
            const r = await f.hubImportPlaynite({});
            if (r && r.ok) {
              state.hub = r.state;
              setBanner(`Vínculo importado do Playnite com sucesso (${r.hubUrl})!`, 'ok');
            } else {
              const r2 = await f.hubImportPlaynite({ pickFolder: true });
              if (r2 && r2.ok) {
                state.hub = r2.state;
                setBanner('Vínculo importado da pasta selecionada!', 'ok');
              } else if (!r2 || !r2.canceled) {
                setBanner((r2 && r2.error) || (r && r.error) || 'Não encontrei dados do Playnite Hub.', 'err');
              }
            }
          } else if (act === 'pickSaves') {
            const r = await f.hubPickSavesFolder();
            if (r && r.ok && r.state) {
              state.hub = r.state;
              setBanner(`Pasta de saves atualizada: ${r.path}`, 'ok');
            }
          } else if (act === 'refreshLogs') {
            await refresh(true);
          }
        } catch (err) {
          setBanner(err.message || String(err), 'err');
        }
      });
    });

    applyFocusHighlight(false);
  }

  let loginLoadPromise = null;
  function openLogin() {
    const launch = () => {
      if (!window.FORK_HUB_LOGIN || !window.FORK_HUB_LOGIN.open) return;
      window.FORK_HUB_LOGIN.open({
        onLinked: async res => {
          await refresh(false);
          const nome = (res && res.nome) || (state.hub && state.hub.deviceName) || 'este aparelho';
          const tip = res && res.playniteDetected ? ' Dica: se o Playnite também estiver enviando neste aparelho, desligue o envio lá para evitar duplicidade.' : '';
          setBanner(`Aparelho vinculado como "${nome}"!${tip}`, 'ok');
        }
      });
    };
    if (window.FORK_HUB_LOGIN) { launch(); return; }
    if (!loginLoadPromise) {
      loginLoadPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'fork/cloud/cloud-login.js';
        s.onload = resolve;
        s.onerror = () => reject(new Error('Não foi possível carregar a tela de login.'));
        document.head.appendChild(s);
      });
    }
    loginLoadPromise.then(launch).catch(e => { loginLoadPromise = null; setBanner(e.message, 'err'); });
  }

  async function saveInputsIfPresent() {
    if (!hostEl) return;
    const urlInp = hostEl.querySelector('#hcInputUrl');
    const keyInp = hostEl.querySelector('#hcInputKey');
    const patch = {};
    if (urlInp) patch.hubUrl = urlInp.value.trim();
    if (keyInp && keyInp.value.trim()) patch.hubKey = keyInp.value.trim();
    if (Object.keys(patch).length) {
      const res = await forkApi().hubSaveConfig(patch);
      if (res && res.state) state.hub = res.state;
    }
  }

  function moveSpatial(dir) {
    const items = getFocusableEls();
    if (!items.length) return 'none';
    const cur = state.focusKey ? items.find(el => el.dataset.fkey === state.focusKey) : null;
    if (!cur) {
      applyFocusHighlight(true);
      return 'moved';
    }
    const cr = cur.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;
    let best = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const dx = (r.left + r.width / 2) - cx;
      const dy = (r.top + r.height / 2) - cy;
      let primary = 0;
      let perp = 0;
      if (dir === 'right') { if (dx <= 8) continue; primary = dx; perp = Math.abs(dy); }
      else if (dir === 'left') { if (dx >= -8) continue; primary = -dx; perp = Math.abs(dy); }
      else if (dir === 'down') { if (dy <= 8) continue; primary = dy; perp = Math.abs(dx); }
      else if (dir === 'up') { if (dy >= -8) continue; primary = -dy; perp = Math.abs(dx); }
      const score = primary + perp * 2.3;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (!best) return 'edge';
    state.focusKey = best.dataset.fkey || '';
    applyFocusHighlight(true);
    return 'moved';
  }

  function settingsRender(container, _ctx, hasFocus) {
    if (!container) return;
    ensureSubscribed();
    const focusChanged = pageFocused !== !!hasFocus;
    pageFocused = !!hasFocus;
    if (hostEl !== container || !container._hcMounted) {
      hostEl = container;
      container._hcMounted = true;
      paint();
      refresh(false);
      return;
    }
    const shell = container.querySelector('.mc-shell');
    if (shell) shell.classList.toggle('mc-focused', pageFocused);
    if (focusChanged) applyFocusHighlight(true);
  }

  function settingsInput(a, rep, ctx) {
    if (a === 'b') return 'out';
    if (a === 'y') {
      const order = ['overview', 'config', 'logs'];
      state.tab = order[(order.indexOf(state.tab) + 1) % order.length];
      if (ctx && ctx.play) ctx.play('tick', 1);
      if (state.tab === 'logs') refresh(true);
      else paint();
      return;
    }
    if (a === 'x') {
      const syncBtn = hostEl && hostEl.querySelector('[data-hcact="pushInc"]');
      if (syncBtn) syncBtn.click();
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
      if (!cur) return;
      if (cur.tagName === 'INPUT') { cur.focus(); return; }
      cur.click();
    }
  }

  function settingsHints() {
    return [
      ['lr', '← → ↑ ↓', 'Navegar'],
      ['a', 'Enter', 'Selecionar', 'a'],
      ['x', 'F1', 'Sincronizar Agora', 'x'],
      ['y', 'Tab', 'Alternar Aba', 'y']
    ];
  }

  function settingsHide() {
    pageFocused = false;
  }

  window.BS_SETPAGES = window.BS_SETPAGES || {};
  window.BS_SETPAGES.hubcloud = {
    render: settingsRender,
    input: settingsInput,
    hints: settingsHints,
    hide: settingsHide
  };

  window.FORK_HUB_CLOUD = {
    renderInto: container => { hostEl = container; ensureSubscribed(); paint(); refresh(false); },
    refresh
  };
})();
