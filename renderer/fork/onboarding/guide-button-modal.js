'use strict';
// [FORK] Tela dedicada "Botão do Guia" (docs/ONBOARDING-V2-PLAN.md): permite escolher qual botão/combo
// do controle e qual atalho do teclado abrem o Menu do Guia, com detecção ao vivo do controle conectado.
// Carregado sob demanda (0 KB na abertura). Input isolado via FORK_MODAL.open.
window.FORK_GUIDE_BUTTON_MODAL = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;

  const PAD_OPTS = () => [
    ['r3', t('Segurar R3 (analógico direito)'), t('Padrão recomendado para portáteis e controles sem botão Xbox.')],
    ['l3', t('Segurar L3 (analógico esquerdo)'), t('Boa opção se você usa muito o R3 nos jogos.')],
    ['back', t('Segurar View / Select'), t('Segure por menos de 1 segundo para abrir o Guia.')],
    ['start+back', t('Segurar Start + View / Select'), t('Combinação difícil de apertar sem querer durante uma partida.')],
    ['lb+rb', t('Segurar LB + RB'), t('Dois botões de ombro ao mesmo tempo.')],
    ['off', t('Só o botão Guia / Xbox'), t('Desliga o atalho extra e usa apenas o botão central do controle.')]
  ];
  const KEY_OPTS = () => [
    ['Alt+G', 'Alt + G'],
    ['Ctrl+Shift+G', 'Ctrl + Shift + G'],
    ['Ctrl+Alt+G', 'Ctrl + Alt + G'],
    ['F9', 'F9'],
    // ROG Ally: o Orbitals grava M1 e M2 no próprio controle (main/fork/ally-controller.js) e os dois abrem o Guia
    ['F13', t('M1 e M2 do ROG Ally (F13)')],
    ['off', t('Desligado')]
  ];

  function padLabel(id) {
    const hit = PAD_OPTS().find(x => x[0] === id) || PAD_OPTS()[0];
    return hit[1];
  }

  function ensureCss() {
    if (document.getElementById('fkOnbCss')) return;
    const lk = document.createElement('link');
    lk.id = 'fkOnbCss';
    lk.rel = 'stylesheet';
    lk.href = 'fork/onboarding/onboarding.css';
    document.head.appendChild(lk);
  }

  async function open({ onSaved } = {}) {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) return null;
    ensureCss();
    const f = api();
    const cur = (f && f.guideGetConfig ? await f.guideGetConfig().catch(() => null) : null) || {};
    let padSel = cur.guidePadHold || 'r3';
    let keySel = cur.guideHotkey || 'Alt+G';
    let listening = false;
    let listenRaf = 0;
    let listenTimer = 0;
    let statusMsg = '';

    const back = window.FORK_MODAL.open({
      className: 'fko-tour-backdrop',
      ariaLabel: t('Configurar botão do Guia'),
      html: `<div class="fk-modal fko-tour-modal" role="document" style="max-width:680px">
        <div class="fko-tour-head">
          <div>
            <h2>${esc(t('Botão que abre o Guia'))}</h2>
            <p>${esc(t('Escolha qual botão do controle e qual tecla abrem o Menu do Guia durante os jogos e nos menus.'))}</p>
          </div>
          <button type="button" class="fko-btn" data-gb-close data-fx data-fx-group="gb-m" data-fx-id="gb-close">${esc(t('Fechar'))}</button>
        </div>
        <div class="fk-modal-body fko-tour-scroll" data-gb-body></div>
      </div>`,
      onClose: () => { stopListen(); }
    });

    const body = back.querySelector('[data-gb-body]');
    const closeBtn = back.querySelector('[data-gb-close]');
    if (closeBtn) closeBtn.addEventListener('click', () => back._fkClose());

    function stopListen() {
      listening = false;
      cancelAnimationFrame(listenRaf);
      clearTimeout(listenTimer);
    }

    function startListen() {
      stopListen();
      listening = true;
      statusMsg = t('Aperte no controle agora: R3, L3, View/Select, Start+View ou LB+RB…');
      paint();
      listenTimer = setTimeout(() => {
        if (!listening) return;
        stopListen();
        statusMsg = t('Nenhum botão reconhecido em 5 segundos. Escolha na lista abaixo.');
        paint();
      }, 5000);
      const poll = () => {
        if (!listening || !back.isConnected) return;
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (const gp of pads) {
          if (!gp || !gp.buttons) continue;
          const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
          let hit = '';
          if (b(4) && b(5)) hit = 'lb+rb';
          else if (b(8) && b(9)) hit = 'start+back';
          else if (b(11)) hit = 'r3';
          else if (b(10)) hit = 'l3';
          else if (b(8)) hit = 'back';
          if (hit) {
            padSel = hit;
            stopListen();
            statusMsg = t('Botão detectado: {x}', { x: padLabel(hit) });
            paint();
            return;
          }
        }
        listenRaf = requestAnimationFrame(poll);
      };
      listenRaf = requestAnimationFrame(poll);
    }

    function paint() {
      body.innerHTML = `
        <div class="fko-card">
          <div class="fko-card-head">
            <b>${esc(t('Atalho no controle'))}</b>
            <button type="button" class="fko-btn" data-gb-detect data-fx data-fx-group="gb-m" data-fx-id="gb-detect">${esc(listening ? t('Ouvindo controle…') : t('Detectar do controle'))}</button>
          </div>
          <p class="fko-sub">${esc(t('O botão central Xbox/Guia sempre funciona quando o controle envia esse sinal. Escolha também um atalho extra:'))}</p>
          <ul class="fko-cons">${PAD_OPTS().map(([id, title, sub]) => `
            <li>
              <button type="button" class="fko-btn${padSel === id ? ' primary' : ''}" data-gb-pad="${esc(id)}" aria-pressed="${padSel === id}" data-fx data-fx-group="gb-m" data-fx-id="gb-pad-${esc(id)}">${esc(padSel === id ? t('Escolhido') : t('Escolher'))}</button>
              <div style="min-width:0"><div class="nm">${esc(title)}</div><div class="st wrap">${esc(sub)}</div></div>
              <span></span>
            </li>`).join('')}
          </ul>
        </div>
        <div class="fko-card">
          <div class="fko-card-head"><b>${esc(t('Atalho no teclado'))}</b></div>
          <div class="fko-row">${KEY_OPTS().map(([id, label]) => `
            <button type="button" class="fko-btn${keySel === id ? ' primary' : ''}" data-gb-key="${esc(id)}" aria-pressed="${keySel === id}" data-fx data-fx-group="gb-m" data-fx-id="gb-key-${esc(id)}">${esc(label)}</button>`).join('')}
          </div>
        </div>
        ${statusMsg ? `<p class="fko-sub" style="color:#9fe3c4;margin:6px 0 12px">${esc(statusMsg)}</p>` : ''}
        <div class="fko-row" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="fko-btn" data-gb-test data-fx data-fx-group="gb-m" data-fx-id="gb-test">${esc(t('Testar Guia'))}</button>
          <button type="button" class="fko-btn primary" data-gb-save data-fx data-fx-group="gb-m" data-fx-id="gb-save" data-fx-default>${esc(t('Salvar'))}</button>
        </div>`;
      body.querySelectorAll('[data-gb-pad]').forEach(btn => btn.addEventListener('click', () => {
        stopListen();
        padSel = btn.getAttribute('data-gb-pad');
        statusMsg = '';
        paint();
      }));
      body.querySelectorAll('[data-gb-key]').forEach(btn => btn.addEventListener('click', () => {
        keySel = btn.getAttribute('data-gb-key');
        paint();
      }));
      const det = body.querySelector('[data-gb-detect]');
      if (det) det.addEventListener('click', () => startListen());
      const tst = body.querySelector('[data-gb-test]');
      if (tst) tst.addEventListener('click', () => {
        if (window.FORK_HUB && window.FORK_HUB.openGuide) window.FORK_HUB.openGuide();
      });
      const sv = body.querySelector('[data-gb-save]');
      if (sv) sv.addEventListener('click', async () => {
        stopListen();
        if (f && f.guideSetConfig) await f.guideSetConfig({ guidePadHold: padSel, guideHotkey: keySel }).catch(e => console.warn('[fork:guide-btn]', e && e.message));
        if (typeof onSaved === 'function') onSaved({ guidePadHold: padSel, guideHotkey: keySel });
        back._fkClose();
      });
    }

    paint();
    return back;
  }

  return { open, padLabel };
})();
