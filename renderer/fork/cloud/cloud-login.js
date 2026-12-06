'use strict';
// [FORK] Device login modal (renderer/fork/cloud/cloud-login.js) · DISPOSITIVOS-PLAN slice 4.
// Loaded on demand when clicking "Entrar na conta" (0 KB on app startup).
// Uses FORK_MODAL.open for full gamepad/keyboard input isolation.

(() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const forkApi = () => (window.boxshelf && window.boxshelf.fork) || null;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const KIND_LABEL = () => ({ desktop: 'PC', laptop: t('Notebook'), handheld: t('Portátil') });

  function fmtCode(raw) {
    const clean = String(raw || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return clean.length === 6 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : String(raw || '').toUpperCase();
  }

  function openLoginModal({ onLinked = () => {} } = {}) {
    const f = forkApi();
    if (!f || !window.FORK_MODAL || !window.FORK_MODAL.open) return null;

    let tab = 'code'; // 'code' | 'email'
    let codeData = null; // { codigo, espera, expiraEm, intervalo, enterUrl }
    let codeStatus = t('Gerando código do aparelho…');
    let codeTone = 'info'; // 'info' | 'ok' | 'err'
    let codeBusy = true;
    let pollTimer = null;
    let closed = false;

    let emailStep = 'creds'; // 'creds' | 'choose'
    let emailBusy = false;
    let emailErr = '';
    let emailDevices = [];
    let emailParecido = '';
    let selectedChoice = ''; // deviceId or '__new__'

    function stopPoll() {
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
    }

    const back = window.FORK_MODAL.open({
      ariaLabel: t('Entrar na conta'),
      html: `<div class="fk-modal" style="max-width:520px;width:92vw">
        <div class="fk-modal-head" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid rgba(148,163,184,0.16)">
          <h3 style="margin:0;font-size:18px;color:#f8fafc">${t('Entrar na conta')}</h3>
          <button type="button" class="fk-btn small" data-cl-close>${t('Fechar')}</button>
        </div>
        <div class="fk-modal-body" data-cl-body style="padding:18px 20px;display:flex;flex-direction:column;gap:14px"></div>
      </div>`,
      onClose: () => {
        closed = true;
        stopPoll();
        if (f.hubLoginCancel) f.hubLoginCancel().catch(e => console.warn('[fork:cloud-login] cancel failed:', e && e.message));
      }
    });

    const bodyEl = back.querySelector('[data-cl-body]');
    const closeBtn = back.querySelector('[data-cl-close]');
    if (closeBtn) closeBtn.addEventListener('click', () => back._fkClose());

    function finishLinked(res) {
      if (closed) return;
      stopPoll();
      back._fkClose();
      try { onLinked(res); } catch (e) { console.warn('[fork:cloud-login] onLinked failed:', e && e.message); }
    }

    async function startCode() {
      stopPoll();
      codeBusy = true;
      codeData = null;
      codeTone = 'info';
      codeStatus = t('Gerando código do aparelho…');
      paint();
      try {
        const res = await f.hubLoginCodeStart();
        if (closed) return;
        if (!res || !res.ok || !res.codigo) {
          throw new Error((res && res.error) || t('Não foi possível gerar o código.'));
        }
        codeData = res;
        codeBusy = false;
        codeTone = 'info';
        codeStatus = t('Aguardando confirmação no site…');
        paint();
        schedulePoll();
      } catch (err) {
        if (closed) return;
        codeBusy = false;
        codeTone = 'err';
        codeStatus = (err && err.message) || t('Falha ao gerar código do aparelho.');
        paint();
      }
    }

    function schedulePoll() {
      stopPoll();
      if (closed || !codeData || tab !== 'code') return;
      const ms = Math.max(2000, (Number(codeData.intervalo) || 3) * 1000);
      pollTimer = setTimeout(async () => {
        if (closed || !codeData || tab !== 'code') return;
        try {
          const res = await f.hubLoginCodePoll({ codigo: codeData.codigo, espera: codeData.espera });
          if (closed) return;
          if (res && res.status === 'pronto') {
            finishLinked(res);
            return;
          }
          if (res && res.status === 'vencido') {
            codeTone = 'err';
            codeStatus = t('Este código venceu. Gere um novo código para continuar.');
            codeData = null;
            paint();
            return;
          }
          schedulePoll();
        } catch (err) {
          if (closed) return;
          codeTone = 'err';
          codeStatus = (err && err.message) || t('Erro ao verificar confirmação.');
          paint();
        }
      }, ms);
    }

    function paint() {
      if (closed || !bodyEl) return;
      const toneColor = codeTone === 'err' ? '#fca5a5' : (codeTone === 'ok' ? '#6ee7b7' : '#94a3b8');
      const expText = codeData && codeData.expiraEm
        ? t('Válido até {hora}', { hora: new Date(codeData.expiraEm).toLocaleTimeString(window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { hour: '2-digit', minute: '2-digit' }) })
        : '';

      bodyEl.innerHTML = `
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="fk-sort-pill ${tab === 'code' ? 'active' : ''}" data-cl-tab="code">${t('Código do aparelho')}</button>
          <button type="button" class="fk-sort-pill ${tab === 'email' ? 'active' : ''}" data-cl-tab="email">${t('E-mail e senha')}</button>
        </div>

        ${tab === 'code' ? `
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:13px;color:#cbd5e1;line-height:1.5">
              ${t('Abra seu site no celular ou PC (já logado), vá em <b>Entrar aparelho</b>{url} e digite o código abaixo:', { url: codeData && codeData.enterUrl ? ` (<span style="color:#38bdf8">${esc(codeData.enterUrl)}</span>)` : '' })}
            </div>

            <div style="padding:20px 14px;border-radius:14px;background:rgba(15,23,42,0.9);border:1px solid rgba(45,212,191,0.35);text-align:center">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#94a3b8;margin-bottom:6px">${t('Código do aparelho')}</div>
              <div style="font-size:34px;font-weight:800;letter-spacing:0.18em;color:#f8fafc;font-family:monospace">
                ${codeBusy ? '···-···' : (codeData ? esc(fmtCode(codeData.codigo)) : '---')}
              </div>
              ${expText ? `<div style="font-size:12px;color:#64748b;margin-top:6px">${esc(expText)}</div>` : ''}
            </div>

            <div style="font-size:13px;color:${toneColor};text-align:center">${esc(codeStatus)}</div>

            <div style="display:flex;justify-content:center;gap:8px">
              <button type="button" class="fk-btn" data-cl-newcode ${codeBusy ? 'disabled' : ''}>${t('Gerar novo código')}</button>
            </div>
          </div>
        ` : ''}

        ${tab === 'email' && emailStep === 'creds' ? `
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:13px;color:#94a3b8;line-height:1.45">
              ${t('Sua senha é usada só para autenticar e nunca é salva nem registrada em log.')}
            </div>
            ${emailErr ? `<div style="font-size:12.5px;color:#fecaca;background:rgba(127,29,29,0.3);padding:8px 10px;border-radius:8px">${esc(emailErr)}</div>` : ''}
            <div class="fk-field">
              <label>${t('E-mail')}</label>
              <input id="clEmail" type="email" autocomplete="username" placeholder="${t('voce@exemplo.com')}">
            </div>
            <div class="fk-field">
              <label>${t('Senha')}</label>
              <input id="clPass" type="password" autocomplete="current-password" placeholder="${t('Sua senha')}">
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button type="button" class="rc-cta-primary" style="padding:9px 18px" data-cl-email-next ${emailBusy ? 'disabled' : ''}>
                ${emailBusy ? t('Entrando…') : t('Continuar')}
              </button>
            </div>
          </div>
        ` : ''}

        ${tab === 'email' && emailStep === 'choose' ? `
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:13px;color:#cbd5e1">${t('Escolha qual aparelho da sua conta é este, ou cadastre um novo:')}</div>
            ${emailErr ? `<div style="font-size:12.5px;color:#fecaca;background:rgba(127,29,29,0.3);padding:8px 10px;border-radius:8px">${esc(emailErr)}</div>` : ''}
            <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow:auto">
              ${emailDevices.map(d => {
                const id = String(d.id || '');
                const active = selectedChoice === id;
                const isMatch = emailParecido && emailParecido === id;
                return `<button type="button" class="fk-btn" data-cl-pick="${esc(id)}" style="display:flex;justify-content:space-between;align-items:center;text-align:left;padding:10px 12px;border-color:${active ? 'rgba(45,212,191,0.85)' : ''}">
                  <span><b>${esc(d.nome || t('Aparelho'))}</b>${d.tipo ? ` · ${esc(KIND_LABEL()[d.tipo] || d.tipo)}` : ''}</span>
                  <span style="font-size:11.5px;color:${active ? '#2dd4bf' : '#94a3b8'}">${isMatch ? t('Sugerido') + ' · ' : ''}${active ? t('Selecionado') : t('É este')}</span>
                </button>`;
              }).join('')}
              <button type="button" class="fk-btn" data-cl-pick="__new__" style="display:flex;justify-content:space-between;align-items:center;text-align:left;padding:10px 12px;border-color:${selectedChoice === '__new__' ? 'rgba(45,212,191,0.85)' : ''}">
                <span><b>${t('Aparelho novo')}</b></span>
                <span style="font-size:11.5px;color:${selectedChoice === '__new__' ? '#2dd4bf' : '#94a3b8'}">${selectedChoice === '__new__' ? t('Selecionado') : t('Cadastrar')}</span>
              </button>
            </div>
            ${selectedChoice === '__new__' ? `
              <div style="display:grid;grid-template-columns:1fr 140px;gap:10px">
                <div class="fk-field">
                  <label>${t('Nome do aparelho')}</label>
                  <input id="clNewName" type="text" maxlength="80" placeholder="${t('Ex.: ROG Ally X')}">
                </div>
                <div class="fk-field">
                  <label>${t('Tipo')}</label>
                  <select id="clNewKind">
                    <option value="handheld">${t('Portátil')}</option>
                    <option value="desktop">PC</option>
                    <option value="laptop">${t('Notebook')}</option>
                  </select>
                </div>
              </div>
            ` : ''}
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button type="button" class="rc-cta-primary" style="padding:9px 18px" data-cl-email-confirm ${emailBusy ? 'disabled' : ''}>
                ${emailBusy ? 'Confirmando…' : t('Confirmar aparelho')}
              </button>
            </div>
          </div>
        ` : ''}
      `;

      bodyEl.querySelectorAll('[data-cl-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.clTab;
          if (next === tab) return;
          tab = next;
          emailErr = '';
          if (tab === 'code') {
            if (!codeData) startCode();
            else { paint(); schedulePoll(); }
          } else {
            stopPoll();
            paint();
          }
        });
      });

      const newCodeBtn = bodyEl.querySelector('[data-cl-newcode]');
      if (newCodeBtn) newCodeBtn.addEventListener('click', () => startCode());

      const nextBtn = bodyEl.querySelector('[data-cl-email-next]');
      if (nextBtn) {
        nextBtn.addEventListener('click', async () => {
          const em = (bodyEl.querySelector('#clEmail') || {}).value || '';
          const pwEl = bodyEl.querySelector('#clPass');
          const pw = pwEl ? pwEl.value : '';
          if (pwEl) pwEl.value = '';
          emailBusy = true;
          emailErr = '';
          paint();
          try {
            const res = await f.hubLoginEmailStart({ email: em, password: pw });
            if (closed) return;
            emailBusy = false;
            if (!res || !res.ok) {
              emailErr = (res && res.error) || t('Não foi possível entrar.');
              paint();
              return;
            }
            if (res.linked) {
              finishLinked(res);
              return;
            }
            emailDevices = Array.isArray(res.aparelhos) ? res.aparelhos : [];
            emailParecido = res.parecido || '';
            selectedChoice = emailParecido || (emailDevices[0] ? String(emailDevices[0].id) : '__new__');
            emailStep = 'choose';
            paint();
          } catch (err) {
            if (closed) return;
            emailBusy = false;
            emailErr = (err && err.message) || t('Erro ao autenticar.');
            paint();
          }
        });
      }

      bodyEl.querySelectorAll('[data-cl-pick]').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedChoice = btn.dataset.clPick;
          emailErr = '';
          paint();
        });
      });

      const confirmBtn = bodyEl.querySelector('[data-cl-email-confirm]');
      if (confirmBtn) {
        confirmBtn.addEventListener('click', async () => {
          let payload;
          if (selectedChoice === '__new__') {
            const nome = ((bodyEl.querySelector('#clNewName') || {}).value || '').trim();
            const tipo = (bodyEl.querySelector('#clNewKind') || {}).value || 'desktop';
            if (!nome) {
              emailErr = t('Digite um nome para o novo aparelho.');
              paint();
              return;
            }
            payload = { novo: { nome, tipo } };
          } else {
            payload = { aparelhoId: selectedChoice };
          }
          emailBusy = true;
          emailErr = '';
          paint();
          try {
            const res = await f.hubLoginEmailConfirm(payload);
            if (closed) return;
            emailBusy = false;
            if (!res || !res.ok) {
              emailErr = (res && res.error) || t('Não foi possível confirmar o aparelho.');
              paint();
              return;
            }
            finishLinked(res);
          } catch (err) {
            if (closed) return;
            emailBusy = false;
            emailErr = (err && err.message) || t('Erro ao confirmar aparelho.');
            paint();
          }
        });
      }
    }

    startCode();
    return back;
  }

  window.FORK_HUB_LOGIN = { open: openLoginModal };
})();
